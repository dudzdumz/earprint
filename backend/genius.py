from __future__ import annotations

import json
import os
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen


def genius_context(album: dict[str, Any]) -> dict[str, Any]:
    """Optional Genius metadata lookup.

    Earprint never requires a Genius token to run. With GENIUS_ACCESS_TOKEN set,
    this returns the best public song/page match for the album/artist query.
    """
    query = f"{album.get('artist', '')} {album.get('title', '')}".strip()
    search_url = f"https://genius.com/search?q={urlencode({'': query})[1:]}"
    token = os.environ.get("GENIUS_ACCESS_TOKEN", "").strip()
    if not query:
        return {"enabled": False, "search_url": "https://genius.com"}
    if not token:
        return {
            "enabled": False,
            "search_url": search_url,
            "note": "Set GENIUS_ACCESS_TOKEN to let Ear Boy fetch Genius page context.",
        }

    params = urlencode({"q": query})
    request = Request(
        f"https://api.genius.com/search?{params}",
        headers={
            "Authorization": f"Bearer {token}",
            "User-Agent": "Earprint/0.3.3 local Genius context",
        },
    )
    with urlopen(request, timeout=8) as response:
        payload = json.load(response)
    hits = payload.get("response", {}).get("hits", [])
    best = next((hit.get("result", {}) for hit in hits if hit.get("result")), {})
    if not best:
        return {"enabled": True, "search_url": search_url, "match": None}
    artist = best.get("primary_artist", {}) or {}
    return {
        "enabled": True,
        "search_url": search_url,
        "match": {
            "title": best.get("full_title") or best.get("title"),
            "song_url": best.get("url"),
            "thumbnail_url": best.get("song_art_image_thumbnail_url"),
            "artist": artist.get("name"),
            "artist_url": artist.get("url"),
        },
        "note": "Genius context is page metadata and links; Earprint does not store or reproduce lyrics.",
    }
