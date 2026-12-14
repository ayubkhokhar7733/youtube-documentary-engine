#!/usr/bin/env python3
"""
YouTube Video Metadata & Thumbnail Updater.
Updates title, description, tags, category, and custom 1280x720 thumbnail
for an existing YouTube video ID via YouTube Data API v3.
"""

import argparse
import json
import os
import socket
import subprocess
from pathlib import Path
import urllib3.util.connection as urllib3_cn
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

urllib3_cn.allowed_gai_family = lambda: socket.AF_INET

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube",
]


def load_credentials(token_path: Path) -> Credentials:
    data = json.loads(token_path.read_text(encoding="utf-8"))
    creds = Credentials(
        token=data.get("token"),
        refresh_token=data.get("refresh_token"),
        token_uri=data.get("token_uri", "https://oauth2.googleapis.com/token"),
        client_id=data.get("client_id"),
        client_secret=data.get("client_secret"),
        scopes=data.get("scopes", SCOPES),
    )
    if not creds.valid or creds.expired:
        creds.refresh(Request())
        data["token"] = creds.token
        token_path.write_text(json.dumps(data, indent=2), encoding="utf-8")
    return creds


def prepare_youtube_thumbnail(src_path: Path, out_jpg: Path) -> Path:
    """Convert any image to exact 1280x720 JPEG under 2MB for YouTube thumbnails.set."""
    cmd = [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-i", str(src_path),
        "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720",
        "-q:v", "3",
        str(out_jpg),
    ]
    subprocess.run(cmd, check=True)
    return out_jpg


def main():
    parser = argparse.ArgumentParser(description="Update YouTube video description, title, tags, and thumbnail.")
    parser.add_argument("--video-id", required=True, help="YouTube video ID (e.g. dXtI5n2uvlo)")
    parser.add_argument("--title", required=True, help="Video title (max 100 chars)")
    parser.add_argument("--description-file", required=True, help="Path to text file containing full description")
    parser.add_argument("--tags", default="", help="Comma-separated tags")
    parser.add_argument("--category", default="27", help="Category ID (27 = Education)")
    parser.add_argument("--thumbnail", default="", help="Optional path to thumbnail image")
    parser.add_argument(
        "--token",
        default=str(Path(__file__).resolve().parents[2] / "secrets" / "youtube_token.json"),
        help="Path to secrets/youtube_token.json",
    )
    args = parser.parse_args()

    token_path = Path(args.token).resolve()
    creds = load_credentials(token_path)
    youtube = build("youtube", "v3", credentials=creds)

    description_text = Path(args.description_file).resolve().read_text(encoding="utf-8").strip()
    tag_list = [t.strip() for t in args.tags.split(",") if t.strip()]

    snippet = {
        "title": args.title[:100],
        "description": description_text,
        "categoryId": args.category,
    }
    if tag_list:
        snippet["tags"] = tag_list

    youtube.videos().update(
        part="snippet",
        body={
            "id": args.video_id,
            "snippet": snippet,
        },
    ).execute()
    print(f"[YouTube] Updated title, description, and tags for video {args.video_id}")

    if args.thumbnail:
        src_thumb = Path(args.thumbnail).resolve()
        ready_jpg = src_thumb.with_name("thumbnail_1280x720.jpg")
        prepare_youtube_thumbnail(src_thumb, ready_jpg)
        media = MediaFileUpload(str(ready_jpg), mimetype="image/jpeg")
        youtube.thumbnails().set(videoId=args.video_id, media_body=media).execute()
        size_kb = round(ready_jpg.stat().st_size / 1024)
        print(f"[YouTube] Uploaded custom 1280x720 thumbnail ({size_kb} KB) for video {args.video_id}")


if __name__ == "__main__":
    main()
