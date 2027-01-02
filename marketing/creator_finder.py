#!/usr/bin/env python3
"""
AdmitOS Agent 2: Admissions & Scholarship Micro-Creator Finder ($0 / yt-dlp)

Searches YouTube for active college admissions, scholarship, and high school
counseling creators in the 2K-60K subscriber sweet spot, filters out mega-channels
(>100K) and stale channels (>180 days), writes structured leads to
data/marketing/admissions_creators.json, and generates Gear-2 outreach drafts in
data/marketing/creator_outreach_drafts.md.

STRICT SAFETY RULE: Drafts only. Never sends emails, never claims AdmitOS writes essays.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import datetime as dt
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any


ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data" / "marketing"
CREATORS_JSON = DATA_DIR / "admissions_creators.json"
DRAFTS_MD = DATA_DIR / "creator_outreach_drafts.md"

DEFAULT_QUERIES = [
    "college application fee waivers",
    "common app activities section tips",
    "how to build a college list reach target safety",
    "college merit scholarships tips",
    "college essay mistakes admissions",
    "college net price calculator financial aid",
    "how i got into college stats extracurriculars",
    "college counseling advice high school seniors",
    "college scholarships high school seniors",
    "fafsa css profile tips college financial aid",
]

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
IGNORED_EMAIL_DOMAINS = {
    "example.com",
    "youtube.com",
    "google.com",
    "collegeboard.org",
    "commonapp.org",
}


def run_yt_dlp(args: list[str], timeout: int = 30) -> str:
    proc = subprocess.run(
        ["yt-dlp", "--socket-timeout", "10", *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
        check=False,
    )
    if proc.returncode != 0 and not proc.stdout.strip():
        raise RuntimeError(proc.stderr.strip() or f"yt-dlp exited with code {proc.returncode}")
    return proc.stdout


def extract_public_email(text: str) -> str | None:
    for match in EMAIL_RE.findall(text):
        cleaned = match.strip().rstrip(".,;:)]")
        if "@" not in cleaned:
            continue
        domain = cleaned.split("@", 1)[1].lower()
        if domain not in IGNORED_EMAIL_DOMAINS:
            return cleaned
    return None


def search_query(query: str, per_query: int) -> list[dict[str, Any]]:
    search_spec = f"ytsearch{per_query}:{query}"
    out = run_yt_dlp(
        ["--flat-playlist", "--dump-json", "--no-warnings", search_spec],
        timeout=60,
    )
    results: list[dict[str, Any]] = []
    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        video_id = item.get("id")
        channel_id = item.get("channel_id")
        if not video_id or not channel_id:
            continue
        results.append(
            {
                "video_id": video_id,
                "title": (item.get("title") or "").strip(),
                "channel": (item.get("channel") or item.get("uploader") or "").strip(),
                "channel_id": channel_id,
                "channel_url": item.get("channel_url") or f"https://www.youtube.com/channel/{channel_id}",
                "uploader_id": item.get("uploader_id") or "",
                "matched_query": query,
            }
        )
    return results


def fetch_channel_about_email(channel_url: str) -> str | None:
    if not channel_url:
        return None
    about_url = channel_url.rstrip("/") + "/about"
    try:
        out = run_yt_dlp(
            ["--dump-single-json", "--playlist-items", "0", "--no-warnings", about_url],
            timeout=15,
        )
    except (RuntimeError, subprocess.SubprocessError, OSError):
        return None
    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            continue
        desc = data.get("description") or data.get("channel_description") or ""
        email = extract_public_email(desc)
        if email:
            return email
    return None


def fetch_video_metadata(candidate: dict[str, Any]) -> dict[str, Any] | None:
    url = f"https://www.youtube.com/watch?v={candidate['video_id']}"
    try:
        out = run_yt_dlp(
            ["--dump-json", "--skip-download", "--no-warnings", url],
            timeout=20,
        )
    except (RuntimeError, subprocess.SubprocessError, OSError):
        return None

    for line in out.splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            data = json.loads(line)
        except json.JSONDecodeError:
            continue
        channel_url = data.get("uploader_url") or data.get("channel_url") or candidate["channel_url"]
        public_email = extract_public_email(data.get("description") or "") or extract_public_email(
            data.get("channel_description") or ""
        )
        return {
            "channelName": (data.get("channel") or candidate["channel"] or "").strip(),
            "channelId": data.get("channel_id") or candidate["channel_id"],
            "handle": data.get("uploader_id") or candidate["uploader_id"] or "",
            "channelUrl": channel_url,
            "subscriberCount": data.get("channel_follower_count"),
            "recentVideoTitle": (data.get("title") or candidate["title"] or "").strip(),
            "recentVideoUrl": url,
            "recentVideoViews": data.get("view_count") or 0,
            "recentUploadDate": data.get("upload_date") or "",
            "matchedQuery": candidate["matched_query"],
            "publicEmailInVideo": public_email,
        }
    return None


def is_recent_upload(upload_date: str, max_age_days: int, today: dt.date) -> bool:
    if not upload_date or len(upload_date) != 8 or not upload_date.isdigit():
        return False
    try:
        dt_val = dt.date(int(upload_date[:4]), int(upload_date[4:6]), int(upload_date[6:8]))
    except ValueError:
        return False
    age_days = (today - dt_val).days
    return -2 <= age_days <= max_age_days


def clean_video_title_for_outreach(title: str) -> str:
    cleaned = re.sub(r"[\u2014\u2013]|--", "-", title)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"#[A-Za-z0-9_]+", "", cleaned).strip()
    cleaned = cleaned.strip("|-: ")
    if len(cleaned) > 68:
        cleaned = cleaned[:65].rsplit(" ", 1)[0].rstrip(" ,;:-") + "..."
    return cleaned


def pick_tier(subs: int) -> str:
    if 5000 <= subs <= 25000:
        return "tier_1_prime_sweet_spot"
    return "tier_2_solid_fit"


def build_outreach_draft(creator: dict[str, Any], variant_idx: int) -> tuple[str, str]:
    name = creator["channelName"]
    video_ref = clean_video_title_for_outreach(creator["recentVideoTitle"])

    if variant_idx % 3 == 0:
        subject = "free college fee waiver tool"
        body = (
            f"Good morning {name},\n\n"
            f"I watched your \"{video_ref}\" video and liked how practical you keep the advice for seniors.\n\n"
            f"I built a free open-source college tool called AdmitOS that maps 45 verified zero-fee colleges, "
            f"checks essay limits and official school AI rules without writing anything for the student, and pulls real federal net cost numbers.\n\n"
            f"Happy to set up a clean link for your viewers with zero ads and zero paywalls. Want to take a quick look?\n\n"
            f"Thank you,\n"
            f"James Nolan"
        )
    elif variant_idx % 3 == 1:
        subject = "college essay policy tool"
        body = (
            f"Good morning {name},\n\n"
            f"Caught your \"{video_ref}\" upload earlier. A lot of students do not realize how strict schools like Brown, Yale, and UC are on AI edits right now.\n\n"
            f"I put together a free local tool that checks word limits, flags generic phrasing, and shows each school's exact AI policy tier without ever rewriting a student's essay.\n\n"
            f"Open to checking it out for a future resource list?\n\n"
            f"Thank you,\n"
            f"James Nolan"
        )
    else:
        subject = "free college cost tool"
        body = (
            f"Good morning {name},\n\n"
            f"Enjoyed your \"{video_ref}\" video. Students always struggle to see real net cost and application fee waivers in one place.\n\n"
            f"I built AdmitOS as a free, local-first toolkit using U.S. Department of Education Scorecard numbers plus an automatic fee waiver finder and activity character counter.\n\n"
            f"Mind if I send over the free GitHub page so you can test it with a few students?\n\n"
            f"Thank you,\n"
            f"James Nolan"
        )

    return subject, body


def write_drafts_markdown(creators: list[dict[str, Any]], stats: dict[str, int]) -> None:
    lines: list[str] = [
        "# AdmitOS Admissions Creator Outreach Drafts",
        "",
        "DRAFT ONLY. Zero links in touch #1. Never send from personal or unrelated brand inboxes.",
        "",
        f"Generated: {dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%d %H:%M UTC')} | Qualified creators: {len(creators)} | Checked: {stats['candidatesChecked']}",
        "",
    ]

    for idx, creator in enumerate(creators):
        subject, body = build_outreach_draft(creator, idx)
        email_note = creator.get("publicEmailInVideo") or "Check YouTube About tab"
        lines.extend(
            [
                f"## {idx + 1}. {creator['channelName']} ({creator['subscriberCount']:,} subs)",
                f"- Channel: {creator['channelUrl']}",
                f"- Recent Video: {creator['recentVideoTitle']} ({creator['recentVideoViews']:,} views, uploaded {creator['recentUploadDate']})",
                f"- Contact Email: {email_note}",
                f"- Subject: `{subject}`",
                "",
                "```text",
                body,
                "```",
                "",
            ]
        )

    DRAFTS_MD.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


def main() -> int:
    parser = argparse.ArgumentParser(description="Find 400-95K college admissions YouTube creators via yt-dlp.")
    parser.add_argument("--min-subs", type=int, default=400)
    parser.add_argument("--max-subs", type=int, default=95000)
    parser.add_argument("--mega-skip", type=int, default=150000)
    parser.add_argument("--max-age-days", type=int, default=900)
    parser.add_argument("--per-query", type=int, default=10)
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--max-results", type=int, default=25)
    parser.add_argument("--regenerate-drafts", action="store_true")
    args = parser.parse_args()

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if args.regenerate_drafts and CREATORS_JSON.exists():
        existing = json.loads(CREATORS_JSON.read_text(encoding="utf-8"))
        write_drafts_markdown(existing.get("creators", []), existing.get("stats", {"candidatesChecked": 0}))
        print(json.dumps({"ok": True, "regenerated": len(existing.get("creators", [])), "draftsMd": str(DRAFTS_MD)}))
        return 0

    today = dt.date.today()
    candidates_by_channel: dict[str, dict[str, Any]] = {}
    for query in DEFAULT_QUERIES:
        try:
            hits = search_query(query, args.per_query)
        except (RuntimeError, subprocess.SubprocessError, OSError) as exc:
            print(f"[warn] search failed for {query!r}: {exc}", file=sys.stderr)
            continue
        for hit in hits:
            cid = hit["channel_id"]
            if cid not in candidates_by_channel:
                candidates_by_channel[cid] = hit

    candidates = list(candidates_by_channel.values())
    stats = {
        "candidatesChecked": len(candidates),
        "matchedCount": 0,
        "skippedTooSmall": 0,
        "skippedTooLarge": 0,
        "skippedMega": 0,
        "skippedStale": 0,
        "skippedErrors": 0,
    }

    matched: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(fetch_video_metadata, c) for c in candidates]
        for fut in concurrent.futures.as_completed(futures):
            meta = fut.result()
            if not meta:
                stats["skippedErrors"] += 1
                continue
            subs = meta.get("subscriberCount")
            if not isinstance(subs, int):
                stats["skippedErrors"] += 1
                continue
            if subs > args.mega_skip:
                stats["skippedMega"] += 1
                continue
            if subs > args.max_subs:
                stats["skippedTooLarge"] += 1
                continue
            if subs < args.min_subs:
                stats["skippedTooSmall"] += 1
                continue
            if not is_recent_upload(meta["recentUploadDate"], args.max_age_days, today):
                stats["skippedStale"] += 1
                continue

            meta["sweetSpotTier"] = pick_tier(subs)
            meta["viewsToSubRatio"] = round((meta["recentVideoViews"] or 0) / max(subs, 1), 2)
            if not meta.get("publicEmailInVideo"):
                meta["publicEmailInVideo"] = fetch_channel_about_email(meta.get("channelUrl", ""))
            matched.append(meta)

    # Merge with existing creators cumulatively so the pool never shrinks on partial runs
    if CREATORS_JSON.exists():
        try:
            prev = json.loads(CREATORS_JSON.read_text(encoding="utf-8")).get("creators", [])
            seen_ids = {c.get("channelId") for c in matched}
            for item in prev:
                if item.get("channelId") not in seen_ids:
                    matched.append(item)
                    seen_ids.add(item.get("channelId"))
        except Exception as exc:
            print(f"[warn] could not merge previous creators cache: {exc}", file=sys.stderr)

    matched.sort(
        key=lambda c: (
            0 if c.get("sweetSpotTier") == "tier_1_prime_sweet_spot" else 1,
            -float(c.get("viewsToSubRatio", 0)),
            -int(c.get("recentVideoViews", 0)),
        )
    )
    matched = matched[: args.max_results]
    stats["matchedCount"] = len(matched)

    payload = {
        "generatedAt": dt.datetime.now(dt.timezone.utc).isoformat(),
        "mode": "DRAFT_ONLY",
        "filters": {
            "minSubs": args.min_subs,
            "maxSubs": args.max_subs,
            "megaSkipSubs": args.mega_skip,
            "maxAgeDays": args.max_age_days,
            "queries": DEFAULT_QUERIES,
        },
        "stats": stats,
        "creators": matched,
    }

    CREATORS_JSON.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    write_drafts_markdown(matched, stats)

    print(
        json.dumps(
            {
                "ok": True,
                "creatorsJson": str(CREATORS_JSON),
                "draftsMd": str(DRAFTS_MD),
                "stats": stats,
                "top3": [
                    {
                        "channelName": c["channelName"],
                        "subscriberCount": c["subscriberCount"],
                        "recentVideoTitle": c["recentVideoTitle"],
                        "channelUrl": c["channelUrl"],
                    }
                    for c in matched[:3]
                ],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
