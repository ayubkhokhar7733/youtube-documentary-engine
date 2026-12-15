#!/usr/bin/env python3
"""
YouTube Data API v3 Resumable Video Uploader.
Supports both local secrets/youtube_token.json and GitHub Actions environment secrets:
  YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
"""

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube",
    "https://www.googleapis.com/auth/youtube.readonly",
]


def compute_next_schedule_iso(youtube, target_utc_hour: int = 16, target_utc_minute: int = 0) -> str:
    """
    Inspect the channel's recent uploads and scheduled videos, then return
    the next available day at target_utc_hour:target_utc_minute UTC (16:00 UTC = 9:00 PM PKT).
    """
    now_utc = datetime.now(timezone.utc)
    latest_date = None

    try:
        ch = youtube.channels().list(part="contentDetails", mine=True).execute()
        items = ch.get("items") or []
        if items:
            uploads_id = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]
            pl = youtube.playlistItems().list(part="contentDetails", playlistId=uploads_id, maxResults=15).execute()
            vid_ids = [it["contentDetails"]["videoId"] for it in pl.get("items", [])]
            if vid_ids:
                vids = youtube.videos().list(part="status,snippet", id=",".join(vid_ids)).execute()
                for v in vids.get("items", []):
                    pub_at = v.get("status", {}).get("publishAt")
                    if pub_at:
                        dt = datetime.fromisoformat(pub_at.replace("Z", "+00:00"))
                        if latest_date is None or dt > latest_date:
                            latest_date = dt
    except Exception as exc:
        print(f"[YouTube] Warning checking existing schedule ({exc}); falling back to next 9 PM PKT slot.")

    if latest_date and latest_date > now_utc:
        next_day = latest_date.astimezone(timezone.utc) + timedelta(days=1)
        slot = next_day.replace(hour=target_utc_hour, minute=target_utc_minute, second=0, microsecond=0)
    else:
        today_slot = now_utc.replace(hour=target_utc_hour, minute=target_utc_minute, second=0, microsecond=0)
        slot = today_slot if today_slot > now_utc + timedelta(minutes=20) else today_slot + timedelta(days=1)

    return slot.strftime("%Y-%m-%dT%H:%M:%SZ")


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
    parser.add_argument("--description-file", default="", help="Optional path to text file with full description")
    parser.add_argument("--thumbnail", default="", help="Optional path to 1280x720 JPG thumbnail")
    parser.add_argument("--tags", default="documentary,history,explainer", help="Comma-separated tags")
    parser.add_argument("--privacy", default="unlisted", choices=["private", "unlisted", "public"], help="Privacy status")
    parser.add_argument("--auto-schedule", action="store_true", help="Automatically schedule for next available day at 9:00 PM PKT (16:00 UTC)")
    parser.add_argument("--publish-at", default="", help="Optional explicit ISO-8601 UTC publishAt timestamp")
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

    desc_text = args.description
    if args.description_file and Path(args.description_file).exists():
        desc_text = Path(args.description_file).read_text(encoding="utf-8").strip()

    tag_list = [t.strip() for t in args.tags.split(",") if t.strip()]
    publish_at = args.publish_at.strip()
    if args.auto_schedule and not publish_at:
        publish_at = compute_next_schedule_iso(youtube, target_utc_hour=16, target_utc_minute=0)
        print(f"[YouTube] Auto-scheduled next daily slot: {publish_at} (9:00 PM PKT)")

    status_block = {
        "privacyStatus": "private" if publish_at else args.privacy,
        "selfDeclaredMadeForKids": False,
    }
    if publish_at:
        status_block["publishAt"] = publish_at

    body = {
        "snippet": {
            "title": args.title[:100],
            "description": desc_text,
            "tags": tag_list,
            "categoryId": args.category,
        },
        "status": status_block,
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

    if args.thumbnail and Path(args.thumbnail).exists():
        thumb_media = MediaFileUpload(str(Path(args.thumbnail).resolve()), mimetype="image/jpeg")
        youtube.thumbnails().set(videoId=video_id, media_body=thumb_media).execute()
        print(f"[YouTube] Uploaded custom thumbnail: {args.thumbnail}")

    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(f"\n### YouTube Upload Complete\n- **Title:** {args.title}\n- **Privacy:** `{args.privacy}`\n- **URL:** {watch_url}\n")


if __name__ == "__main__":
    main()
