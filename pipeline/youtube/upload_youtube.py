#!/usr/bin/env python3
"""
YouTube Data API v3 Resumable Video Uploader.
Supports both local secrets/youtube_token.json and GitHub Actions environment secrets:
  YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
"""

import argparse
import json
import os
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]


def load_credentials(token_path: Path) -> Credentials:
    env_cid = os.environ.get("YOUTUBE_CLIENT_ID", "").strip()
    env_csec = os.environ.get("YOUTUBE_CLIENT_SECRET", "").strip()
    env_ref = os.environ.get("YOUTUBE_REFRESH_TOKEN", "").strip()

    if env_cid and env_csec and env_ref:
        creds = Credentials(
            token=None,
            refresh_token=env_ref,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=env_cid,
            client_secret=env_csec,
            scopes=SCOPES,
        )
        creds.refresh(Request())
        return creds

    if not token_path.exists():
        raise FileNotFoundError(
            f"Missing {token_path} and YOUTUBE_* env secrets. Run pipeline/youtube/auth.py first."
        )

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


def main():
    parser = argparse.ArgumentParser(description="Upload a rendered documentary MP4 to YouTube.")
    parser.add_argument("--video", required=True, help="Path to final.mp4")
    parser.add_argument("--title", required=True, help="YouTube video title")
    parser.add_argument("--description", default="Generated with the 16:9 Documentary Video Engine.", help="Video description")
    parser.add_argument("--tags", default="documentary,history,explainer", help="Comma-separated tags")
    parser.add_argument("--privacy", default="unlisted", choices=["private", "unlisted", "public"], help="Privacy status")
    parser.add_argument("--category", default="27", help="YouTube category ID (27 = Education)")
    parser.add_argument(
        "--token",
        default=str(Path(__file__).resolve().parents[2] / "secrets" / "youtube_token.json"),
        help="Path to local youtube_token.json",
    )
    args = parser.parse_args()

    video_path = Path(args.video).resolve()
    if not video_path.exists():
        raise FileNotFoundError(f"Video file not found: {video_path}")

    creds = load_credentials(Path(args.token).resolve())
    youtube = build("youtube", "v3", credentials=creds)

    tag_list = [t.strip() for t in args.tags.split(",") if t.strip()]
    body = {
        "snippet": {
            "title": args.title[:100],
            "description": args.description,
            "tags": tag_list,
            "categoryId": args.category,
        },
        "status": {
            "privacyStatus": args.privacy,
            "selfDeclaredMadeForKids": False,
        },
    }

    media = MediaFileUpload(str(video_path), mimetype="video/mp4", chunksize=4 * 1024 * 1024, resumable=True)
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

    print(f"[YouTube] Uploading {video_path.name} ({args.privacy}) -> '{args.title}'...")
    response = None
    while response is None:
        status, response = request.next_chunk()
        if status:
            print(f"[YouTube] Upload progress: {int(status.progress() * 100)}%")

    video_id = response["id"]
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    print(f"[YouTube] Upload complete: {watch_url}")

    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(f"\n### YouTube Upload Complete\n- **Title:** {args.title}\n- **Privacy:** `{args.privacy}`\n- **URL:** {watch_url}\n")


if __name__ == "__main__":
    main()
