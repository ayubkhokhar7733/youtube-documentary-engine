#!/usr/bin/env python3
"""
Multi-Source Public-Domain & CC Archival Photo Fetcher (v3 - Zero Blank Frames).
Cascades across free photo APIs and validates every downloaded image is a real,
non-blank photograph (pixel std-dev check via FFmpeg + numpy):
  1. Openverse API (zero API key - Flickr, Smithsonian, NASA, Library of Congress, Wikimedia)
  2. Wikipedia REST Summary API (zero API key - official article photo)
  3. Wikimedia Commons MediaWiki API (zero API key)
  4. NASA Images API (zero API key - great for space/aviation/science history)
  5. Optional Pexels / Pixabay / Unsplash APIs (when API key env vars are set)

Never silently writes a solid-color blank box. Fails loudly if no real photo can be verified.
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
import numpy as np
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php"
OPENVERSE_API = "https://api.openverse.org/v1/images/"
WIKIPEDIA_SEARCH_API = "https://en.wikipedia.org/w/api.php"
NASA_API = "https://images-api.nasa.gov/search"
USER_AGENT = "DocumentaryVideoEngine/3.0 (Educational Documentary Engine; https://github.com/ayubkhokhar7733/youtube-documentary-engine)"

MIN_FILE_BYTES = 15_000
MIN_PIXEL_STD = 10.0  # Rejects solid-color/blank dark frames (std ~ 0-3)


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


def is_valid_real_image(img_path: Path) -> tuple[bool, str]:
    """Verify image exists, is >= 15 KB, decodes cleanly, and is not a blank/solid frame."""
    if not img_path.exists():
        return False, "file missing"
    size = img_path.stat().st_size
    if size < MIN_FILE_BYTES:
        return False, f"file too small ({size} bytes)"
    try:
        # Downsample to 64x36 grayscale via FFmpeg and measure luminance variance
        res = subprocess.run(
            [
                "ffmpeg", "-v", "error", "-i", str(img_path),
                "-vf", "scale=64:36,format=gray",
                "-frames:v", "1", "-f", "rawvideo", "pipe:1",
            ],
            capture_output=True,
            check=True,
            timeout=15,
        )
        arr = np.frombuffer(res.stdout, dtype=np.uint8)
        if arr.size < 100:
            return False, "decoded empty frame"
        std_val = float(arr.std())
        if std_val < MIN_PIXEL_STD:
            return False, f"blank/solid image detected (luminance std={std_val:.2f})"
        return True, f"ok (std={std_val:.1f}, {size // 1024} KB)"
    except Exception as exc:
        return False, f"decode error: {exc}"


def download_and_convert_jpg(session: requests.Session, url: str, out_jpg: Path) -> bool:
    tmp_file = out_jpg.with_suffix(".raw_dl")
    try:
        for attempt in range(2):
            r = session.get(url, timeout=30, allow_redirects=True)
            ct = r.headers.get("Content-Type", "").lower()
            looks_like_img = "image" in ct or url.lower().split("?")[0].endswith((".jpg", ".jpeg", ".png", ".webp"))
            if r.status_code == 200 and len(r.content) >= 12_000 and looks_like_img:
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
                    timeout=20,
                )
                tmp_file.unlink(missing_ok=True)
                ok, reason = is_valid_real_image(out_jpg)
                if ok:
                    return True
                print(f"[Archival] Rejected candidate ({reason}): {url}")
                out_jpg.unlink(missing_ok=True)
                return False
            time.sleep(1.2 * (attempt + 1))
    except Exception:
        tmp_file.unlink(missing_ok=True)
    return False


def try_openverse(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    try:
        resp = session.get(
            OPENVERSE_API,
            params={"q": query, "page_size": 15, "extension": "jpg"},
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
            params={"action": "opensearch", "search": query, "limit": 5, "format": "json"},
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
                "gsrlimit": 15,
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


def try_nasa_images(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    try:
        resp = session.get(
            NASA_API,
            params={"q": query, "media_type": "image", "page_size": 8},
            timeout=15,
        )
        if resp.status_code != 200:
            return None
        items = resp.json().get("collection", {}).get("items", [])
        for item in items:
            links = item.get("links") or []
            url = next((lk.get("href") for lk in links if lk.get("href", "").lower().endswith((".jpg", ".jpeg", ".png"))), None)
            if url and download_and_convert_jpg(session, url, out_jpg):
                data = (item.get("data") or [{}])[0]
                return {
                    "source": "NASA Images",
                    "license": "Public Domain (NASA)",
                    "artist": str(data.get("center") or "NASA")[:140],
                    "sourcePageUrl": f"https://images.nasa.gov/details-{data.get('nasa_id', '')}",
                    "downloadUrl": url,
                }
    except Exception:
        return None
    return None


def try_stock_apis(session: requests.Session, query: str, out_jpg: Path) -> dict | None:
    pexels_key = os.environ.get("PEXELS_API_KEY", "").strip()
    if pexels_key:
        try:
            r = session.get(
                "https://api.pexels.com/v1/search",
                headers={"Authorization": pexels_key},
                params={"query": query, "per_page": 8, "orientation": "landscape"},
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
                params={"key": pixabay_key, "q": query, "image_type": "photo", "orientation": "horizontal", "per_page": 8},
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

    unsplash_key = os.environ.get("UNSPLASH_ACCESS_KEY", "").strip()
    if unsplash_key:
        try:
            r = session.get(
                "https://api.unsplash.com/search/photos",
                headers={"Authorization": f"Client-ID {unsplash_key}"},
                params={"query": query, "per_page": 8, "orientation": "landscape"},
                timeout=15,
            )
            if r.status_code == 200:
                for photo in r.json().get("results", []):
                    url = photo.get("urls", {}).get("regular") or photo.get("urls", {}).get("full")
                    if url and download_and_convert_jpg(session, url, out_jpg):
                        return {
                            "source": "Unsplash",
                            "license": "Unsplash License",
                            "artist": str(photo.get("user", {}).get("name") or "Unsplash")[:140],
                            "sourcePageUrl": photo.get("links", {}).get("html", ""),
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
    # Extra broad fallback if original terms are very specific
    if len(words) >= 2:
        candidate_queries.append(f"{words[0]} history")

    # Deduplicate while preserving order
    seen = set()
    candidate_queries = [q for q in candidate_queries if not (q.lower() in seen or seen.add(q.lower()))]

    base_slug = prefix or slugify(query)
    img_filename = f"{base_slug}.jpg"
    img_path = out_dir / img_filename

    meta = None
    used_query = query
    for q in candidate_queries:
        used_query = q
        for fetcher in (try_openverse, try_wikipedia_lead, try_wikimedia_commons, try_nasa_images, try_stock_apis):
            meta = fetcher(session, q, img_path)
            if meta:
                break
        if meta:
            break

    if not meta:
        raise RuntimeError(
            f"[Archival] FAILED to fetch a verified non-blank image for query '{query}' "
            f"(tried Openverse, Wikipedia, Wikimedia, NASA, and configured stock keys). "
            f"Refusing to insert a blank placeholder."
        )

    record = {
        "filename": img_filename,
        "localPath": str(img_path),
        "publicAssetPath": f"archival/{img_filename}",
        "query": used_query,
        **meta,
    }
    (out_dir / f"{base_slug}.meta.json").write_text(json.dumps(record, indent=2), encoding="utf-8")
    print(f"[Archival/{meta['source']}] Verified & saved {img_filename} ({meta['license']}) -> {img_path}")
    return [record]


def main():
    parser = argparse.ArgumentParser(description="Fetch verified non-blank archival photos across multiple free sources.")
    parser.add_argument("--query", help="Search keywords")
    parser.add_argument("--limit", type=int, default=1, help="Number of images")
    parser.add_argument("--name", default="", help="Deterministic filename prefix")
    parser.add_argument("--verify", help="Validate an existing image file is non-blank and exit 0/1")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parents[2] / "assets" / "archival"),
        help="Destination directory",
    )
    args = parser.parse_args()

    if args.verify:
        ok, reason = is_valid_real_image(Path(args.verify))
        print(f"[Verify] {args.verify}: {reason}")
        raise SystemExit(0 if ok else 1)

    if not args.query:
        parser.error("--query is required unless --verify is used")

    search_and_download(query=args.query, out_dir=Path(args.out_dir).resolve(), limit=args.limit, prefix=args.name)


if __name__ == "__main__":
    main()
