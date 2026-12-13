#!/usr/bin/env python3
"""Discover released label-owned albums via Apple's public iTunes lookup API.
Fail closed: never add a release without the registered artist ID and label credit.
No API keys, account credentials, or ChatGPT required.
"""
import argparse
import datetime as dt
import html
import json
import re
import time
import unicodedata
import urllib.parse as u
import urllib.request as req
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://klarruxrecords.github.io"
LABEL = "klarrux records"
ESC = lambda s: html.escape(str(s), quote=True)

def norm(s):
    return " ".join(unicodedata.normalize("NFKC", html.unescape(str(s))).casefold().replace("’", "'").split())

def title(s):
    return re.sub(r"\s*[-–—]\s*(Single|EP|Album)\s*$", "", str(s), flags=re.I).strip()

def slug(s, ident):
    result = re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()).strip("-")
    return result or f"release-{ident}"

def apple_url(s):
    p = u.urlparse(str(s))
    return p.scheme == "https" and p.hostname in ("music.apple.com", "itunes.apple.com") and "/album/" in p.path

def lookup(**params):
    url = "https://itunes.apple.com/lookup?" + u.urlencode({"country": "US", **params})
    for attempt in range(3):
        try:
            with req.urlopen(req.Request(url, headers={"User-Agent": "KLARRUX-ReleaseSync/1.0"}), timeout=30) as response:
                data = json.load(response)
            time.sleep(3.2)
            if not isinstance(data.get("results"), list):
                raise ValueError("Unexpected lookup response")
            return data["results"]
        except Exception:
            if attempt == 2:
                raise
            time.sleep(4 * (attempt + 1))

def owned(row):
    credit = norm(row.get("copyright", ""))
    return bool(re.search(r"(?:^|[^\w])klarrux records(?:$|[^\w])", credit))

def released(row):
    try:
        return dt.datetime.fromisoformat(row["releaseDate"].replace("Z", "+00:00")) <= dt.datetime.now(dt.timezone.utc)
    except (KeyError, ValueError, TypeError):
        return False

def discover(a):
    if not a["seed"]:
        print(f"SKIP {a['name']}: no verified Apple seed")
        return None
    anchors = lookup(id=a["seed"], entity="song")
    anchor = next((x for x in anchors if x.get("wrapperType") == "collection"
                   and x.get("collectionId") == a["seed"]
                   and norm(x.get("artistName","")) == norm(a["name"])
                   and norm(title(x.get("collectionName",""))) == norm(a["seed_title"])
                   and x.get("artistId")), None)
    if not anchor:
        raise ValueError("Existing release ID could not establish artist identity")
    aid = anchor["artistId"]
    rows = lookup(id=aid, entity="album", limit=200)
    found = []
    for row in rows:
        if row.get("wrapperType") != "collection" or row.get("collectionType") != "Album":
            continue
        if row.get("artistId") != aid or norm(row.get("artistName","")) != norm(a["name"]):
            continue
        if not released(row) or not apple_url(row.get("collectionViewUrl","")):
            continue
        if not owned(row):
            print(f"SKIP unconfirmed label: {a['name']} / {row.get('collectionName')}")
            continue
        if not isinstance(row.get("collectionId"), int) or not title(row.get("collectionName","")):
            continue
        found.append(row)
    return sorted(found, key=lambda r: r["releaseDate"], reverse=True)

def replace_once(s, pattern, value):
    result, n = re.subn(pattern, lambda _: value, s, count=1, flags=re.S)
    if n != 1:
        raise ValueError("Expected HTML structure not found: " + pattern)
    return result

def page(a, t, route, apple, date, kind, cover, category=""):
    name = ESC(a["name"]); t = ESC(t); apple = ESC(apple)
    url = BASE + route + (category + "/" if category else "")
    nav = "".join(f'<a href="{route}{c}/">{c.title()}</a>' for c in ("listen","buy","follow","support"))
    if category == "listen":
        body = f'<p>Verified store listing:</p><a class="primary" href="{apple}" rel="noopener noreferrer">Apple Music / iTunes ↗</a><p>Other platforms will appear when verified.</p>'
    elif category == "buy":
        body = f'<a class="primary" href="{apple}" rel="noopener noreferrer">View Apple store listing ↗</a><p>Purchase availability depends on your region.</p>'
    elif category in ("follow","support"):
        body = f'<p>Explore the official artist profile for available {category} options.</p><a class="primary" href="/{a["slug"]}/{category}/">Official artist links ↗</a>'
    else:
        body = f'<a class="primary" href="{route}listen/">Listen now ↗</a><p><a href="{apple}">Apple Music / iTunes</a></p><p><a href="{route}qr.svg" download>Download release QR code</a></p><button type="button" onclick="navigator.clipboard.writeText(location.href).then(()=>this.textContent=\'Link copied\')">Copy release link</button>'
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{t} | {name} | KLARRUX Records</title><meta name="description" content="Official release links for {t} by {name}."><link rel="canonical" href="{url}"><meta property="og:title" content="{t} — {name}"><meta property="og:url" content="{url}"><meta property="og:image" content="{BASE}{cover}"><link rel="icon" href="/assets/favicon.svg"><script defer src="/assets/analytics.js"></script><style>
*{{box-sizing:border-box}}body{{margin:0;background:#0b0d10;color:#f2f2f2;font:16px system-ui,sans-serif}}header,main,footer{{max-width:1000px;margin:auto;padding:24px}}header{{border-bottom:1px solid #ffffff24}}a{{color:inherit}}header img{{width:120px}}.hero{{display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:center;padding:24px 0}}.hero img{{width:100%;border-radius:12px}}h1{{font:clamp(28px,5vw,64px) Georgia,serif;overflow-wrap:anywhere}}p{{color:#b5bec8;line-height:1.6}}nav{{display:flex;flex-wrap:wrap;gap:12px;margin:24px 0}}nav a,.primary,button{{display:inline-block;padding:12px 18px;border:1px solid #dfc398;border-radius:8px;text-decoration:none;color:#dfc398;background:#171e27;cursor:pointer;font:inherit}}.primary{{background:#dfc398;color:#181510}}footer{{border-top:1px solid #ffffff24;color:#b5bec8}}@media(max-width:620px){{.hero{{grid-template-columns:1fr}}}}
</style></head><body><header><a href="/"><img src="/assets/klarrux-logo.svg" alt="KLARRUX Records"></a></header><main><a href="/{a['slug']}/">← All {name} releases</a><div class="hero"><img src="{cover}" alt="Release placeholder for {t}"><div><p>OFFICIAL RELEASE · {ESC(kind)} · {ESC(date)}</p><h1>{t}</h1><p>{name}</p>{body}</div></div><nav aria-label="Music actions">{nav}</nav><p>KLARRUX Records</p></main><footer><a href="/">Catalog</a> · <a href="/privacy/">Privacy</a> · <a href="/contact/">Contact</a></footer></body></html>
"""

def make_release(a, row, home, artist, sitemap):
    import qrcode
    import qrcode.image.svg
    t = title(row["collectionName"])
    ident = row["collectionId"]
    name = a["name"]
    artist_slug = a["slug"]
    genre = a["genre"]
    # Existing catalog entries are authoritative; normalize title for duplicates.
    cards = re.findall(r'<a class="feature catalog-card"[^>]*href="/'+re.escape(artist_slug)+r'/[^"]+"[^>]*>.*?</a>', home, re.S)
    if any(norm(title(re.sub("<[^>]+>", "", m))) == norm(t)
           for card in cards for m in re.findall(r"<strong>(.*?)</strong>", card, re.S)):
        return None
    s = slug(t, ident)
    route = f"/{artist_slug}/{s}/"
    folder = ROOT / artist_slug / s
    if folder.exists() or f'href="{route}"' in home or BASE+route in sitemap:
        return None
    cover = f"/assets/covers/auto-{artist_slug}-{ident}.svg"
    cover_file = ROOT / cover.lstrip("/")
    if cover_file.exists():
        raise ValueError("Cover file collision")
    kind = "Single" if row.get("trackCount") == 1 or row["collectionName"].lower().endswith(" - single") else ("EP" if row["collectionName"].lower().endswith(" - ep") else "Album")
    date = row["releaseDate"][:10]
    # Neutral label-owned placeholder, never copied artwork.
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><rect width="800" height="800" fill="#141a22"/><path d="M150 460 330 220 420 350 500 250 650 460Z" fill="none" stroke="#dfc398" stroke-width="8"/><text x="400" y="560" text-anchor="middle" fill="#f2f2f2" font-family="sans-serif" font-size="28">KLARRUX RECORDS</text><text x="400" y="615" text-anchor="middle" fill="#b5bec8" font-family="sans-serif" font-size="22">OFFICIAL RELEASE</text></svg>\n'
    card = f'<a class="feature catalog-card" href="{route}" data-genre="{ESC(genre)}" data-search="{ESC(name+" "+t+" "+genre)}"><img src="{cover}" alt="{ESC(name+" — "+t)}" width="800" height="800" loading="lazy" decoding="async"><span class="feature-info"><small>{ESC(name)}</small><strong>{ESC(t)}</strong><span>{ESC(genre)}</span><span>Explore release ↗</span></span></a>'
    home = replace_once(home, r'<div class="release-grid catalog-grid" id="catalog-grid">', '<div class="release-grid catalog-grid" id="catalog-grid">'+card)
    artist_card = f'<article class="card"><a href="{route}"><div class="art"><img src="{cover}" alt="{ESC(name+" — "+t)}" width="800" height="800" loading="lazy" decoding="async"></div></a><div class="card-body"><div class="card-top"><h3><a href="{route}">{ESC(t)}</a></h3><a class="go" href="{route}" aria-label="Open release">↗</a></div><div class="single">{kind} · {ESC(name)}</div><a class="release-listen-link" href="{route}">Explore release ↗</a></div></article>'
    artist = replace_once(artist, r'(<h2 id="releases-title">Discography</h2><span>[^<]+</span></div><div class="grid">)', re.search(r'(<h2 id="releases-title">Discography</h2><span>[^<]+</span></div><div class="grid">)',artist).group(1)+artist_card)
    total = len(re.findall(r'class="feature catalog-card"', home))
    count = len(cards)+1
    home = replace_once(home,r'<strong>\d+</strong> releases',f'<strong>{total:02d}</strong> releases')
    home = replace_once(home,r'(<h2 id="catalog-title">Full music catalog</h2><span class="tag">)\d+ releases</span>',f'<h2 id="catalog-title">Full music catalog</h2><span class="tag">{total} releases</span>')
    home = replace_once(home,r'<h3>'+re.escape(ESC(name))+r'</h3><p>[^<]+</p>',f'<h3>{ESC(name)}</h3><p>{ESC(genre)} / {count} releases</p>')
    artist = replace_once(artist,r'<h2 id="releases-title">Discography</h2><span>[^<]+</span>',f'<h2 id="releases-title">Discography</h2><span>{count:02d} RELEASES</span>')
    sitemap = replace_once(sitemap,r'</urlset>',f'  <url><loc>{BASE}{route}</loc></url>\n</urlset>')
    ET.fromstring(sitemap)
    pages = {folder / "index.html":page(a,t,route,row["collectionViewUrl"],date,kind,cover)}
    for category in ("listen","buy","follow","support"):
        pages[folder/category/"index.html"] = page(a,t,route,row["collectionViewUrl"],date,kind,cover,category)
    for path, content in pages.items():
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_text(content,encoding="utf-8")
    cover_file.parent.mkdir(parents=True,exist_ok=True)
    cover_file.write_text(svg,encoding="utf-8")
    qrcode.make(BASE+route, image_factory=qrcode.image.svg.SvgPathImage).save(str(folder/"qr.svg"))
    return home,artist,sitemap

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true",help="Discover only; never write")
    args = parser.parse_args()
    config = json.loads((ROOT/"automation/artists.json").read_text(encoding="utf-8"))
    hp,sp = ROOT/"index.html",ROOT/"sitemap.xml"
    home,sitemap = hp.read_text(encoding="utf-8"),sp.read_text(encoding="utf-8")
    errors=0; checked=0; added=0
    for a in config["artists"]:
        if not re.fullmatch(r"[a-z0-9-]+",a["slug"]):
            raise ValueError("Invalid artist slug")
        try:
            rows=discover(a)
        except Exception as e:
            print(f"ERROR {a['name']}: {e}")
            errors+=1
            continue
        if rows is None:
            continue
        checked+=1
        ap=ROOT/a["slug"]/"index.html"
        artist=ap.read_text(encoding="utf-8")
        for row in reversed(rows):
            print(f"Verified: {a['name']} / {title(row['collectionName'])}")
            if args.check:
                continue
            changed=make_release(a,row,home,artist,sitemap)
            if changed:
                home,artist,sitemap=changed
                added+=1
                print(f"ADDED {a['name']} / {title(row['collectionName'])}")
        if not args.check:
            ap.write_text(artist,encoding="utf-8")
    if not args.check and added:
        hp.write_text(home,encoding="utf-8")
        sp.write_text(sitemap,encoding="utf-8")
    print(f"Checked artists: {checked}; errors: {errors}; added: {added}")
    if not checked:
        raise SystemExit("No configured artist could be verified")
    if errors:
        raise SystemExit("Some artist lookups failed; abort publication and retry next run")

if __name__ == "__main__":
    main()
