#!/usr/bin/env python3
"""
One-Time YouTube OAuth2 Authorization Script.
Opens the local browser to sign in to your YouTube channel, saves the refresh token
to secrets/youtube_token.json, and prints the connected channel title.
"""

import argparse
import json
import socket
from pathlib import Path
import urllib3.util.connection as urllib3_cn
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build

# Force IPv4 on Windows to prevent WinError 10060 IPv6 connect timeouts to googleapis.com
urllib3_cn.allowed_gai_family = lambda: socket.AF_INET

SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube",
    "https://www.googleapis.com/auth/youtube.readonly",
]


def main():
    parser = argparse.ArgumentParser(description="Authenticate a YouTube channel for automated uploads.")
    parser.add_argument(
        "--client-secret",
        default=str(Path(__file__).resolve().parents[2] / "secrets" / "client_secret.json"),
        help="Path to Google OAuth client_secret.json",
    )
    parser.add_argument(
        "--out-token",
        default="",
        help="Output path for saved OAuth token JSON (defaults based on --channel)",
    )
    parser.add_argument(
        "--channel",
        default="en",
        choices=["en", "es", "fr"],
        help="Channel slot: 'en' -> youtube_token.json, 'es' -> youtube_token_es.json, 'fr' -> youtube_token_fr.json",
    )
    args = parser.parse_args()

    token_names = {
        "en": "youtube_token.json",
        "es": "youtube_token_es.json",
        "fr": "youtube_token_fr.json",
    }
    default_token_name = token_names[args.channel]
    client_secret_path = Path(args.client_secret).resolve()
    token_path = Path(args.out_token or (Path(__file__).resolve().parents[2] / "secrets" / default_token_name)).resolve()
    token_path.parent.mkdir(parents=True, exist_ok=True)

    flow = InstalledAppFlow.from_client_secrets_file(str(client_secret_path), SCOPES)
    retry = Retry(total=4, connect=4, read=4, backoff_factor=1.0)
    adapter = HTTPAdapter(max_retries=retry)
    flow.oauth2session.mount("https://", adapter)
    creds = flow.run_local_server(
        port=8765,
        open_browser=False,
        access_type="offline",
        prompt="consent",
    )

    token_payload = {
        "token": creds.token,
        "refresh_token": creds.refresh_token,
        "token_uri": creds.token_uri,
        "client_id": creds.client_id,
        "client_secret": creds.client_secret,
        "scopes": list(creds.scopes or SCOPES),
    }
    token_path.write_text(json.dumps(token_payload, indent=2), encoding="utf-8")

    youtube = build("youtube", "v3", credentials=creds)
    resp = youtube.channels().list(part="snippet", mine=True).execute()
    items = resp.get("items", [])
    channel_name = items[0]["snippet"]["title"] if items else "Unknown Channel"
    channel_id = items[0]["id"] if items else ""

    print(f"[YouTube Auth] Connected channel: {channel_name} ({channel_id})")
    print(f"[YouTube Auth] Saved token -> {token_path}")


if __name__ == "__main__":
    main()
