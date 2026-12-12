#!/usr/bin/env python3
"""Audit KLARRUX release listening links offline.
Run from the repository root: python3 scripts/audit_music_links.py
No credentials, external requests, or changes to website files.
"""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlparse
from collections import Counter
import sys

ROOT = Path(__file__).resolve().parents[1]
SERVICES = {
    "open.spotify.com": "Spotify",
    "music.youtube.com": "YouTube Music",
    "music.amazon.com": "Amazon Music",
    "music.apple.com": "Apple Music",
    "www.iheart.com": "iHeartRadio",
    "pandora.com": "Pandora",
    "www.pandora.com": "Pandora",
    "audiomack.com": "Audiomack",
    "www.audiomack.com": "Audiomack",
}
class Links(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.anchors = []
        self.feed(path.read_text(encoding="utf-8"))
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.anchors.append(dict(attrs))

def main():
    index = Links(ROOT / "index.html")
    releases = list(dict.fromkeys(a["href"] for a in index.anchors
        if "catalog-card" in a.get("class", "").split() and a.get("href")))
    if not releases:
        print("ERROR: no catalog cards found")
        return 1
    counts = Counter()
    problems = 0
    for release in releases:
        path = ROOT / release.strip("/") / "listen" / "index.html"
        if not path.is_file():
            print("MISSING PAGE:", release)
            problems += 1
            continue
        direct, search = [], []
        for a in Links(path).anchors:
            if "platform" not in a.get("class", "").split():
                continue
            href = a.get("href", "")
            url = urlparse(href)
            if "service-search" in a.get("class", "").split():
                search.append(a.get("aria-label", href))
            elif url.scheme == "https" and url.hostname in SERVICES:
                direct.append(SERVICES[url.hostname])
            else:
                print("REVIEW:", release, href)
                problems += 1
        counts["direct"] += len(direct)
        counts["search"] += len(search)
        print(f"{release}: {len(direct)} direct, {len(search)} search")
        for item in search:
            print("  SEARCH:", item)
    print(f"TOTAL: {len(releases)} releases, {counts['direct']} direct, "
          f"{counts['search']} search, {problems} structural issues")
    print("Direct means a recognized destination URL, not verified playback.")
    return int(problems > 0)

if __name__ == "__main__":
    sys.exit(main())
