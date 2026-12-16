#!/usr/bin/env python3
"""
Multi-Source Public-Domain & CC Archival Photo Fetcher.
Cascades cleanly across zero-API-key sources (plus optional Pexels/Pixabay keys):
  1. Openverse API (aggregates Flickr, Smithsonian, NASA, Library of Congress, Wikimedia - zero API key)
  2. Wikipedia REST Summary API (official article lead historical photo - zero API key)
  3. Wikimedia Commons MediaWiki API (zero API key)
  4. Optional Pexels / Pixabay API (when PEXELS_API_KEY or PIXABAY_API_KEY env var is set)
Always normalizes output to crisp 1920px-wide .jpg via FFmpeg so Remotion never hits 404 or blank boxes.
"""

import argparse
import html
import json
import os
import re
import subprocess
import time
from pathlib import Path
from urllib.parse import quote
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php"
OPENVERSE_API = "https://api.openverse.org/v1/images/"
WIKIPEDIA_SEARCH_API = "https://en.wikipedia.org/w/api.php"
USER_AGENT = "DocumentaryVideoEngine/2.0 (Educational Documentary Engine; https://github.com/ayubkhokhar7733/youtube-documentary-engine)"


def strip_html(raw: str) -> str:
    if not raw:
        return ""
    cleaned = re.sub(r"<[^>]+>", "", raw)
    return html.unescape(cleaned).strip()


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return s[:48] or "archival-image"


def make_session() -> requests.Session:
    session = requests.Session()
    retry_strategy = Retry(
        total=3,
        connect=3,
        read=3,
        backoff_factor=1.0,
        status_forcelist=[429, 500, 502, 503, 504],
    )
    adapter = HTTPAdapter(max_retries=retry_strategy)
    session.mount("https://", adapter)
    session.mount("http://", adapter)
    session.headers.update({"User-Agent": USER_AGENT})
    return session


def download_and_convert_jpg(session: requests.Session, url: str, out_jpg: Path) -> bool:
    tmp_file = out_jpg.with_suffix(".raw_dl")
    try:
        for attempt in range(2):
            r = session.get(url, timeout=30, allow_redirects=True)
            ct = r.headers.get("Content-Type", "").lower()
            if r.status_code == 200 and len(r.content) >= 12_000 and ("image" in ct or url.lower().endswith((".jpg", ".jpeg", ".png", ".webp"))):
                tmp_file.write_bytes(r.content)
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                        "-i", str(tmp_file),
                        "-vf", "scale='min(1920,iw)':-2",
                        "-frames:v", "1", "-q:v", "2",
                        str(out_jpg),
                    ],
                    check=True,
                )
                tmp_file.unlink(missing_ok=True)
                return out_jpg.exists() and out_jpg.stat().st_size >= 10_000
            time.sleep(1.5 * (attempt + 1))
    except Exception:
        tmp_file.unlink(missing_ok=True)
    return False


def try_openverse(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    try:
        resp = session.get(
            OPENVERSE_API,
            params={"q": query, "page_size": 12, "extension": "jpg"},
            timeout=20,
        )
        if resp.status_code != 200:
            return None
        for item in resp.json().get("results", []):
            w = int(item.get("width") or 0)
            h = int(item.get("height") or 0)
            if w < 640 or h < 360:
                continue
            url = item.get("url") or item.get("thumbnail")
            if url and download_and_convert_jpg(session, url, out_jpg):
                return {
                    "source": "Openverse",
                    "license": item.get("license", "CC / Public Domain"),
                    "artist": str(item.get("creator") or "Openverse Archive")[:140],
                    "sourcePageUrl": item.get("foreign_landing_url", ""),
                    "downloadUrl": url,
                }
    except Exception:
        return None
    return None


def try_wikipedia_lead(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    try:
        sr = session.get(
            WIKIPEDIA_SEARCH_API,
            params={"action": "opensearch", "search": query, "limit": 4, "format": "json"},
            timeout=15,
        )
        if sr.status_code != 200:
            return None
        titles = sr.json()[1] if isinstance(sr.json(), list) and len(sr.json()) > 1 else []
        for title in titles:
            sum_resp = session.get(
                f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(title.replace(' ', '_'))}",
                timeout=15,
            )
            if sum_resp.status_code != 200:
                continue
            sdata = sum_resp.json()
            orig = sdata.get("originalimage") or sdata.get("thumbnail") or {}
            url = orig.get("source")
            if url and download_and_convert_jpg(session, url, out_jpg):
                return {
                    "source": "Wikipedia",
                    "license": "Public Domain / CC",
                    "artist": title,
                    "sourcePageUrl": sdata.get("content_urls", {}).get("desktop", {}).get("page", ""),
                    "downloadUrl": url,
                }
    except Exception:
        return None
    return None


def try_wikimedia_commons(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    try:
        resp = session.get(
            WIKIMEDIA_API,
            params={
                "action": "query",
                "format": "json",
                "generator": "search",
                "gsrsearch": query,
                "gsrnamespace": 6,
                "gsrlimit": 12,
                "prop": "imageinfo",
                "iiprop": "url|size|mime|extmetadata",
                "iiurlwidth": 1920,
            },
            timeout=20,
        )
        if resp.status_code != 200:
            return None
        pages = sorted(
            list((resp.json().get("query", {}).get("pages", {})).values()),
            key=lambda p: p.get("index", 999),
        )
        for page in pages:
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            if info.get("mime") not in ("image/jpeg", "image/png"):
                continue
            if int(info.get("width", 0)) < 640 or int(info.get("height", 0)) < 360:
                continue
            url = info.get("thumburl") or info.get("url")
            if url and download_and_convert_jpg(session, url, out_jpg):
                extmeta = info.get("extmetadata", {})
                return {
                    "source": "Wikimedia Commons",
                    "license": strip_html(extmeta.get("LicenseShortName", {}).get("value", "Public Domain")),
                    "artist": strip_html(extmeta.get("Artist", {}).get("value", "Wikimedia Archive"))[:140],
                    "sourcePageUrl": info.get("descriptionurl", ""),
                    "downloadUrl": url,
                }
    except Exception:
        return None
    return None


def try_pexels_or_pixabay(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    if pexels_key:
        try:
            r = session.get(
                "https://api.pexels.com/v1/search",
                headers={"Authorization": pexels_key},
                params={"query": query, "per_page": 6, "orientation": "landscape"},
                timeout=15,
            )
            if r.status_code == 200:
                for photo in r.json().get("photos", []):
                    url = photo.get("src", {}).get("large2x") or photo.get("src", {}).get("large")
                    if url and download_and_convert_jpg(session, url, out_jpg):
                        return {
                            "source": "Pexels",
                            "license": "Pexels License",
                            "artist": photo.get("photographer", "Pexels"),
                            "sourcePageUrl": photo.get("url", ""),
                            "downloadUrl": url,
                        }
        except Exception:
            pass

    pixabay_key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if pixabay_key:
        try:
            r = session.get(
                "https://pixabay.com/api/",
                params={"key": pixabay_key, "q": query, "image_type": "photo", "orientation": "horizontal", "per_page": 6},
                timeout=15,
            )
            if r.status_code == 200:
                for hit in r.json().get("hits", []):
                    url = hit.get("largeImageURL")
                    if url and download_and_convert_jpg(session, url, out_jpg):
                        return {
                            "source": "Pixabay",
                            "license": "Pixabay License",
                            "artist": hit.get("user", "Pixabay"),
                            "sourcePageUrl": hit.get("pageURL", ""),
                            "downloadUrl": url,
                        }
        except Exception:
            pass
    return None


def search_and_download(query: str, out_dir: Path, limit: int = 1, prefix: str = "") -> list[dict]:
    out_dir.mkdir(parents=True, exist_ok=True)
    session = make_session()

    words = [w for w in query.split() if w]
    candidate_queries = [query]
    if len(words) > 2:
        candidate_queries.append(" ".join(words[:2]))
    if len(words) > 1:
        candidate_queries.append(words[0])

    base_slug = prefix or slugify(query)
    img_filename = f"{base_slug}.jpg"
    img_path = out_dir / img_filename

    meta = None
    used_query = query
    for q in candidate_queries:
        used_query = q
        for fetcher in (try_openverse, try_wikipedia_lead, try_wikimedia_commons, try_pexels_or_pixabay):
            meta = fetcher(session, q, img_path)
            if meta:
                break
        if meta:
            break

    if not meta:
        subprocess.run(
            [
                "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
                "-f", "lavfi", "-i", "color=c=#121a28:s=1920x1080:d=1",
                "-frames:v", "1", "-q:v", "2", str(img_path),
            ],
            check=True,
        )
        meta = {
            "source": "Fallback",
            "license": "Generated Fallback",
            "artist": "Documentary Engine",
            "sourcePageUrl": "",
            "downloadUrl": "",
        }

    record = {
        "filename": img_filename,
        "localPath": str(img_path),
        "publicAssetPath": f"archival/{img_filename}",
        "query": used_query,
        **meta,
    }
    (out_dir / f"{base_slug}.meta.json").write_text(json.dumps(record, indent=2), encoding="utf-8")
    print(f"[Archival/{meta['source']}] Downloaded {img_filename} ({meta['license']}) -> {img_path}")
    return [record]


def main():
    parser = argparse.ArgumentParser(description="Fetch public-domain / CC historical photos across multiple free sources.")
    parser.add_argument("--query", required=True, help="Search keywords")
    parser.add_argument("--limit", type=int, default=1, help="Number of images")
    parser.add_argument("--name", default="", help="Deterministic filename prefix")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parents[2] / "assets" / "archival"),
        help="Destination directory",
    )
    args = parser.parse_args()
    search_and_download(query=args.query, out_dir=Path(args.out_dir).resolve(), limit=args.limit, prefix=args.name)


if __name__ == "__main__":
    main()
