import re
from typing import Any
from urllib.parse import parse_qs, urlparse

import httpx

from app.core.config import get_settings

YOUTUBE_PLAYLIST_URL_RE = re.compile(r"^[A-Za-z0-9_-]{10,64}$")
YOUTUBE_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
ISO_DURATION_RE = re.compile(r"^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$")


def extract_video_id(url: str) -> str | None:
    raw = url.strip()
    if not raw:
        return None
    if YOUTUBE_VIDEO_ID_RE.match(raw) and "http" not in raw:
        return raw

    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower()
    if host not in {"www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}:
        return None

    if host == "youtu.be":
        vid = parsed.path.lstrip("/").split("/")[0]
        return vid if YOUTUBE_VIDEO_ID_RE.match(vid) else None

    qs = parse_qs(parsed.query)
    if qs.get("v") and YOUTUBE_VIDEO_ID_RE.match(qs["v"][0]):
        return qs["v"][0]

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) >= 2 and parts[0] in {"shorts", "embed", "live"} and YOUTUBE_VIDEO_ID_RE.match(parts[1]):
        return parts[1]

    return None


def extract_playlist_id(url_or_id: str) -> str:
    raw = url_or_id.strip()
    if not raw:
        raise ValueError("Please enter a YouTube playlist or video URL.")

    if YOUTUBE_PLAYLIST_URL_RE.match(raw) and "http" not in raw:
        return raw

    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower()
    if host not in {"www.youtube.com", "youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"}:
        raise ValueError("Invalid URL. Please paste a valid YouTube playlist or video URL.")

    qs = parse_qs(parsed.query)
    playlist_ids = qs.get("list")
    if not playlist_ids or not playlist_ids[0]:
        raise ValueError("This YouTube URL does not contain a playlist 'list=' parameter.")

    playlist_id = playlist_ids[0].strip()
    if not YOUTUBE_PLAYLIST_URL_RE.match(playlist_id):
        raise ValueError("The playlist ID in the URL appears malformed.")
    return playlist_id


def parse_iso8601_duration(duration: str) -> int:
    match = ISO_DURATION_RE.match(duration or "")
    if not match:
        return 0
    hours = int(match.group(1) or 0)
    minutes = int(match.group(2) or 0)
    seconds = int(match.group(3) or 0)
    return hours * 3600 + minutes * 60 + seconds


SAMPLE_PLAYLISTS: dict[str, dict[str, Any]] = {
    "PL-learnflow-ds-algo": {
        "title": "Data Structures & Algorithms Foundations",
        "description": "Sample course (no YOUTUBE_API_KEY configured). Covers arrays, hash maps, trees, graphs, and dynamic programming with grounded lecture notes.",
        "channel_title": "CS Foundations Lab (Sample Data)",
        "category": "Algorithms & CS",
        "thumbnail_url": "https://i.ytimg.com/vi/RBSGKlAvoiM/hqdefault.jpg",
        "is_mock": True,
        "lectures": [
            {
                "youtube_video_id": "RBSGKlAvoiM",
                "title": "Big-O Notation & Asymptotic Analysis",
                "description": "Understanding time and space complexity, worst-case bounds, and growth rates.",
                "duration_seconds": 980,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "Big-O notation describes the upper bound of an algorithm's growth rate as input size n grows. "
                    "Constant time O(1) operations like array index lookup do not scale with n. "
                    "Linear time O(n) scans each element once, while O(n log n) appears in divide-and-conquer sorting like Merge Sort. "
                    "Quadratic O(n^2) arises from nested loops over the same collection. "
                    "Space complexity measures auxiliary memory allocated beyond the input."
                ),
            },
            {
                "youtube_video_id": "zg9ih6SVacE",
                "title": "Hash Tables, Collisions & Amortized O(1)",
                "description": "How hash functions, load factors, chaining, and open addressing power constant-time lookups.",
                "duration_seconds": 1140,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "A hash table maps keys to array buckets using a deterministic hash function. "
                    "When two keys map to the same bucket, a collision occurs. Separate chaining stores a linked list or dynamic array per bucket, "
                    "whereas open addressing probes for the next free slot. Keeping the load factor below 0.75 and resizing dynamically "
                    "preserves amortized O(1) average lookup, insertion, and deletion."
                ),
            },
            {
                "youtube_video_id": "tWVWeAqZ0WU",
                "title": "Graph Traversals: BFS vs DFS",
                "description": "Queue-based breadth-first search for shortest unweighted paths and stack/recursion-based depth-first search.",
                "duration_seconds": 1320,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "Breadth-First Search (BFS) explores a graph level by level using a FIFO queue and guarantees the shortest path in unweighted graphs. "
                    "Depth-First Search (DFS) explores as deep as possible along each branch using recursion or an explicit stack, making it ideal for cycle detection, "
                    "topological sorting, and connected components. Both run in O(V + E) time using adjacency lists and a visited set."
                ),
            },
            {
                "youtube_video_id": "oBt53YbR9Kk",
                "title": "Dynamic Programming: Memoization & Tabulation",
                "description": "Identifying overlapping subproblems and optimal substructure to turn exponential recursion into polynomial time.",
                "duration_seconds": 1460,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "Dynamic Programming solves problems with overlapping subproblems and optimal substructure. "
                    "Top-down memoization caches recursive subproblem results in a hash map or array, while bottom-up tabulation fills a DP table iteratively. "
                    "Defining the state, recurrence relation, and base cases clearly is the key to solving knapsack, coin change, and sequence alignment problems."
                ),
            },
        ],
    },
    "PL-learnflow-fastapi": {
        "title": "Production Backend Engineering with FastAPI",
        "description": "Sample course (no YOUTUBE_API_KEY configured). Covers Pydantic validation, dependency injection, SQLAlchemy, and JWT auth.",
        "channel_title": "Backend Architecture Studio (Sample Data)",
        "category": "Backend Engineering",
        "thumbnail_url": "https://i.ytimg.com/vi/7t2alSnE2-I/hqdefault.jpg",
        "is_mock": True,
        "lectures": [
            {
                "youtube_video_id": "7t2alSnE2-I",
                "title": "FastAPI Routing, Pydantic Schemas & Validation",
                "description": "Designing typed request/response contracts with automatic OpenAPI documentation.",
                "duration_seconds": 1020,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "FastAPI uses Python type hints and Pydantic v2 models to validate incoming JSON payloads, query parameters, and path parameters at runtime. "
                    "Defining explicit response models prevents accidentally leaking internal database fields such as password hashes."
                ),
            },
            {
                "youtube_video_id": "0sOvCWFmrtA",
                "title": "Dependency Injection & Database Sessions",
                "description": "Managing SQLAlchemy sessions cleanly per request using Depends and yield.",
                "duration_seconds": 1240,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "FastAPI's Depends system lets routes declare database sessions and authenticated user dependencies declaratively. "
                    "Using a generator dependency with try/finally ensures every SQLAlchemy session is closed after the request completes, even when exceptions occur."
                ),
            },
            {
                "youtube_video_id": "I118R2i14q0",
                "title": "JWT Authentication & User-Scoped Authorization",
                "description": "Hashing passwords with bcrypt, issuing signed bearer tokens, and isolating user data.",
                "duration_seconds": 1110,
                "transcript_source": "sample_transcript",
                "transcript_text": (
                    "Passwords must always be hashed with a slow salted algorithm like bcrypt rather than plain SHA-256. "
                    "After verifying credentials, the server issues a signed JWT with an expiration claim. "
                    "Every protected query must filter resources by current_user.id so one learner can never access another learner's notes or submissions."
                ),
            },
        ],
    },
}


async def fetch_single_video(video_id: str, custom_title: str | None = None) -> dict[str, Any]:
    settings = get_settings()
    source_url = f"https://www.youtube.com/watch?v={video_id}"

    if not settings.youtube_api_key:
        title = (custom_title or "").strip() or f"YouTube Video ({video_id})"
        return {
            "youtube_playlist_id": f"vid_{video_id}",
            "source_url": source_url,
            "title": title,
            "description": (
                "Single YouTube video imported without YOUTUBE_API_KEY. "
                "The embedded player plays this exact video; paste notes in the Lecture Room to enable grounded AI practice."
            ),
            "channel_title": "Single Video (No API Key)",
            "category": "Single Lecture",
            "thumbnail_url": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
            "is_mock": True,
            "lectures": [
                {
                    "youtube_video_id": video_id,
                    "title": title,
                    "description": "Single YouTube video lecture. Add timestamped notes or paste a transcript for AI practice.",
                    "thumbnail_url": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
                    "duration_seconds": 0,
                    "transcript_source": "unavailable",
                    "transcript_text": "",
                }
            ],
        }

    base = "https://www.googleapis.com/youtube/v3"
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.get(
            f"{base}/videos",
            params={"part": "snippet,contentDetails", "id": video_id, "key": settings.youtube_api_key},
        )
        if resp.status_code != 200:
            raise RuntimeError(f"YouTube API error ({resp.status_code}): {resp.text[:200]}")

        items = resp.json().get("items", [])
        if not items:
            raise ValueError("Video not found or it is private/restricted.")

        snippet = items[0]["snippet"]
        thumbs = snippet.get("thumbnails", {})
        thumb_url = (
            thumbs.get("high", {}).get("url")
            or thumbs.get("medium", {}).get("url")
            or f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"
        )
        duration_seconds = parse_iso8601_duration(items[0].get("contentDetails", {}).get("duration", ""))
        title = (custom_title or "").strip() or snippet.get("title", "YouTube Lecture")

        return {
            "youtube_playlist_id": f"vid_{video_id}",
            "source_url": source_url,
            "title": title,
            "description": snippet.get("description", ""),
            "channel_title": snippet.get("channelTitle", "YouTube"),
            "category": "Single Lecture",
            "thumbnail_url": thumb_url,
            "is_mock": False,
            "lectures": [
                {
                    "youtube_video_id": video_id,
                    "title": title,
                    "description": snippet.get("description", ""),
                    "thumbnail_url": thumb_url,
                    "duration_seconds": duration_seconds,
                    "transcript_source": "unavailable",
                    "transcript_text": "",
                }
            ],
        }


async def fetch_youtube_playlist(url_or_id: str, custom_title: str | None = None) -> dict[str, Any]:
    raw = url_or_id.strip()
    if not raw:
        raise ValueError("Please enter a YouTube playlist or video URL.")

    # Check if it's a playlist first (unless it's a single-video URL without list=)
    try:
        playlist_id = extract_playlist_id(raw)
    except ValueError as playlist_err:
        video_id = extract_video_id(raw)
        if video_id:
            return await fetch_single_video(video_id, custom_title=custom_title)
        raise playlist_err

    settings = get_settings()

    if playlist_id in SAMPLE_PLAYLISTS:
        sample = SAMPLE_PLAYLISTS[playlist_id]
        return {
            "youtube_playlist_id": playlist_id,
            "source_url": f"https://www.youtube.com/playlist?list={playlist_id}",
            **sample,
        }

    if not settings.youtube_api_key:
        # Clearly labeled fallback when YOUTUBE_API_KEY is not configured
        return {
            "youtube_playlist_id": playlist_id,
            "source_url": f"https://www.youtube.com/playlist?list={playlist_id}",
            "title": f"Imported Playlist ({playlist_id[:12]}) — Sample Preview",
            "description": (
                "YOUTUBE_API_KEY is not configured on the backend, so LearnFlow created this clearly labeled "
                "sample course structure. Add YOUTUBE_API_KEY in .env to fetch live playlist metadata."
            ),
            "channel_title": "Sample Preview (No API Key)",
            "category": "General",
            "thumbnail_url": "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
            "is_mock": True,
            "lectures": [
                {
                    "youtube_video_id": "RBSGKlAvoiM",
                    "title": "Lecture 1: Core Concepts & Mental Model",
                    "description": "Sample lecture placeholder. Paste your own lecture notes to enable grounded AI practice.",
                    "duration_seconds": 720,
                    "transcript_source": "unavailable",
                    "transcript_text": "",
                },
                {
                    "youtube_video_id": "zg9ih6SVacE",
                    "title": "Lecture 2: Practical Implementation Patterns",
                    "description": "Sample lecture placeholder. Paste your own lecture notes to enable grounded AI practice.",
                    "duration_seconds": 840,
                    "transcript_source": "unavailable",
                    "transcript_text": "",
                },
            ],
        }

    base = "https://www.googleapis.com/youtube/v3"
    async with httpx.AsyncClient(timeout=15.0) as client:
        pl_resp = await client.get(
            f"{base}/playlists",
            params={
                "part": "snippet",
                "id": playlist_id,
                "key": settings.youtube_api_key,
            },
        )
        if pl_resp.status_code != 200:
            raise RuntimeError(f"YouTube API error ({pl_resp.status_code}): {pl_resp.text[:200]}")

        pl_data = pl_resp.json()
        items = pl_data.get("items", [])
        if not items:
            raise ValueError("Playlist not found or it is private/restricted.")

        snippet = items[0]["snippet"]
        thumbs = snippet.get("thumbnails", {})
        thumb_url = (
            thumbs.get("high", {}).get("url")
            or thumbs.get("medium", {}).get("url")
            or thumbs.get("default", {}).get("url")
            or ""
        )

        raw_videos: list[dict[str, Any]] = []
        next_page_token = None
        while len(raw_videos) < 100:
            params: dict[str, Any] = {
                "part": "snippet,contentDetails",
                "playlistId": playlist_id,
                "maxResults": 50,
                "key": settings.youtube_api_key,
            }
            if next_page_token:
                params["pageToken"] = next_page_token

            items_resp = await client.get(f"{base}/playlistItems", params=params)
            if items_resp.status_code != 200:
                raise RuntimeError(f"YouTube playlistItems error ({items_resp.status_code})")

            items_json = items_resp.json()
            for entry in items_json.get("items", []):
                v_snip = entry.get("snippet", {})
                v_id = entry.get("contentDetails", {}).get("videoId")
                if not v_id or v_snip.get("title") in {"Deleted video", "Private video"}:
                    continue
                v_thumbs = v_snip.get("thumbnails", {})
                raw_videos.append(
                    {
                        "youtube_video_id": v_id,
                        "title": v_snip.get("title", "Untitled Lecture"),
                        "description": v_snip.get("description", ""),
                        "thumbnail_url": (
                            v_thumbs.get("medium", {}).get("url")
                            or v_thumbs.get("default", {}).get("url")
                            or ""
                        ),
                    }
                )
            next_page_token = items_json.get("nextPageToken")
            if not next_page_token:
                break

        # Fetch durations in batches of 50
        durations: dict[str, int] = {}
        for i in range(0, len(raw_videos), 50):
            batch_ids = ",".join(v["youtube_video_id"] for v in raw_videos[i : i + 50])
            vid_resp = await client.get(
                f"{base}/videos",
                params={"part": "contentDetails", "id": batch_ids, "key": settings.youtube_api_key},
            )
            if vid_resp.status_code == 200:
                for v_item in vid_resp.json().get("items", []):
                    durations[v_item["id"]] = parse_iso8601_duration(
                        v_item.get("contentDetails", {}).get("duration", "")
                    )

        lectures = []
        for v in raw_videos:
            lectures.append(
                {
                    **v,
                    "duration_seconds": durations.get(v["youtube_video_id"], 0),
                    "transcript_source": "unavailable",
                    "transcript_text": "",
                }
            )

        return {
            "youtube_playlist_id": playlist_id,
            "source_url": f"https://www.youtube.com/playlist?list={playlist_id}",
            "title": snippet.get("title", "Imported YouTube Course"),
            "description": snippet.get("description", ""),
            "channel_title": snippet.get("channelTitle", "YouTube"),
            "category": "YouTube Course",
            "thumbnail_url": thumb_url,
            "is_mock": False,
            "lectures": lectures,
        }
