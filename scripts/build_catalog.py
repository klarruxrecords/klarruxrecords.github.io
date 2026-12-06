#!/usr/bin/env python3
"""Regenerate the homepage catalog and sitemap from catalog.json; no dependencies.
Run from any directory. --check reports drift and missing pages/assets without writes.
Artist/release pages remain curated HTML until the template migration is complete.
"""
import argparse
import html
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
def esc(s):
    return html.escape(str(s), quote=True)
def local(path):
    return ROOT / path.lstrip("/")
def safe_slug(value):
    return isinstance(value,str) and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",value)
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    data=json.loads((ROOT/"catalog.json").read_text(encoding="utf-8"))
    base=data["site"].rstrip("/")
    artists=data["artists"]
    errors=[]
    cards=[]
    genres=[]
    urls=["/","/about/","/contact/","/privacy/"]
    known=set()
    for a in artists:
        if not safe_slug(a["slug"]):
            raise ValueError("Invalid artist slug: "+str(a["slug"]))
        ap="/"+a["slug"]+"/"
        if ap in known:
            raise ValueError("Duplicate artist: "+ap)
        known.add(ap)
        urls.append(ap)
        if a["genre"] not in genres:
            genres.append(a["genre"])
        for item, path in [(a,ap)]+[(r,ap+r["slug"]+"/") for r in a["releases"]]:
            if item is not a:
                if not safe_slug(item["slug"]) or path in known:
                    raise ValueError("Invalid or duplicate release: "+path)
                known.add(path)
                urls.append(path)
            if not local(path+"index.html").is_file():
                errors.append("Missing page: "+path)
            cover=item["cover"]
            if not cover.startswith("/assets/covers/") or ".." in cover or not local(cover).is_file():
                errors.append("Missing or invalid cover: "+cover)
            for category, links in item["links"].items():
                for service,url in links.items():
                    if url is None:
                        continue
                    parsed=urlparse(url)
                    if parsed.scheme!="https" or not parsed.hostname:
                        errors.append("Invalid link: "+path+" "+service)
                    if category in {"buy","support"}:
                        errors.append("Payment links must remain placeholders in this release: "+path+" "+service)
            if item is a:
                continue
            r=item
            title=esc(r["title"])
            artist=esc(a["name"])
            genre=esc(a["genre"])
            tag=" · Explicit" if r.get("explicit") else ""
            cards.append(f'<a class="feature catalog-card" href="{path}" data-genre="{genre}" data-search="{esc(a["name"]+" "+r["title"]+" "+a["genre"])}"><img src="{esc(cover)}" alt="{artist} — {title}" width="800" height="800" loading="lazy" decoding="async"><span class="feature-info"><small>{artist}</small><strong>{title}</strong><span>{genre}{tag}</span><span>Explore release ↗</span></span></a>')
    for path in ["/","/about/","/contact/","/privacy/"]:
        if not local(path+"index.html").is_file():
            errors.append("Missing page: "+path)
    genre_options="".join(f'<option value="{esc(g)}">{esc(g)}</option>' for g in genres)
    section=f'<!-- CATALOG:START --><section id="catalog" aria-labelledby="catalog-title"><div class="section-title"><h2 id="catalog-title">Full music catalog</h2><span class="tag">{len(cards)} releases</span></div><div class="catalog-controls"><label>Search artists or music<input type="search" id="music-search" placeholder="Artist, title, genre" autocomplete="off"></label><label>Genre<select id="genre-filter"><option value="">All genres</option>{genre_options}</select></label><button type="button" id="catalog-reset">Reset</button></div><p id="catalog-results" role="status" aria-live="polite">All releases</p><div class="release-grid catalog-grid" id="catalog-grid">{"".join(cards)}</div></section><!-- CATALOG:END -->'
    # Sitemap order is stable and excludes the custom 404 page.
    sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+"\n".join(f"  <url><loc>{html.escape(base+u)}</loc></url>" for u in urls)+"\n</urlset>\n"
    home=(ROOT/"index.html").read_text(encoding="utf-8")
    expected,n=re.subn(r"<!-- CATALOG:START -->[\s\S]*?<!-- CATALOG:END -->",lambda m:section,home)
    if n!=1:
        raise ValueError("Exactly one catalog marker pair is required")
    expected=re.sub(r'<strong>\d+</strong> artists',f'<strong>{len(artists):02d}</strong> artists',expected)
    expected=re.sub(r'<strong>\d+</strong> releases',f'<strong>{len(cards):02d}</strong> releases',expected)
    for path,content in [(ROOT/"index.html",expected),(ROOT/"sitemap.xml",sitemap)]:
        if args.check:
            if not path.exists() or path.read_text(encoding="utf-8")!=content:
                errors.append("Generated file differs: "+path.name)
        elif not errors:
            path.write_text(content,encoding="utf-8")
    if errors:
        print("\n".join(errors),file=sys.stderr)
        return 1
    print(f"Catalog: {len(artists)} artists, {len(cards)} releases, {len(urls)} indexable pages")
    return 0
if __name__=="__main__":
    raise SystemExit(main())
