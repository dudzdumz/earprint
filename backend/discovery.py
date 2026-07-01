from __future__ import annotations

import json
import re
import time
from difflib import SequenceMatcher
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


GENRES = [
    "experimental hip hop", "idm", "jazz rap", "shoegaze", "plunderphonics",
    "soundtrack", "vaporwave", "emo", "art rock", "french house",
    "noise rock", "japanese indie",
]

_album_cache: dict[str, tuple[float, dict[str, Any]]] = {}


def _clean(value: str) -> str:
    value = value.lower()
    value = re.sub(r"\([^)]*(deluxe|remaster|expanded|anniversary)[^)]*\)", "", value)
    value = re.sub(r"\[[^]]*\]", "", value)
    return re.sub(r"[^a-z0-9]+", " ", value).strip()


def _score_match(candidate: dict[str, Any], artist: str, album: str) -> float:
    artist_score = SequenceMatcher(None, _clean(candidate.get("artistName", "")), _clean(artist)).ratio()
    album_score = SequenceMatcher(None, _clean(candidate.get("collectionName", "")), _clean(album)).ratio()
    return artist_score * 0.4 + album_score * 0.6


def _request_json(url: str) -> dict[str, Any]:
    request = Request(
        url,
        headers={"User-Agent": "Earprint/0.3.1 (local album discovery experiment)"},
    )
    with urlopen(request, timeout=7) as response:
        return json.load(response)


def _cover_art(album: dict[str, Any]) -> dict[str, Any]:
    release_group_id = album.get("musicbrainz_release_group_id")
    if not release_group_id:
        return {}
    try:
        payload = _request_json(f"https://coverartarchive.org/release-group/{release_group_id}")
    except (HTTPError, OSError, TimeoutError, ValueError, json.JSONDecodeError):
        return {}
    images = payload.get("images", [])
    front = next((image for image in images if image.get("front")), None)
    back = next((image for image in images if image.get("back")), None)
    media = [
        image.get("thumbnails", {}).get("500") or image.get("image")
        for image in images
        if any(kind.lower() in {"medium", "disc", "tray", "booklet"} for kind in image.get("types", []))
    ]
    media = [image for image in media if image][:6]
    return {
        "artwork_url": (front or {}).get("thumbnails", {}).get("1200") or (front or {}).get("image") or album.get("artwork_url", ""),
        "artwork_small_url": (front or {}).get("thumbnails", {}).get("500") or album.get("artwork_small_url", ""),
        "artwork_back_url": (back or {}).get("thumbnails", {}).get("1200") or (back or {}).get("image") or "",
        "media_images": media,
    }


def enrich_album(album: dict[str, Any]) -> dict[str, Any]:
    """Resolve previews and richer pressing metadata for a stocked album."""
    album_id = album["id"]
    cached = _album_cache.get(album_id)
    if cached and time.time() - cached[0] < 86400:
        return {**album, **cached[1]}

    cover_art = _cover_art(album)
    query = urlencode({
        "term": f"{album['artist']} {album['title']}",
        "country": "US",
        "media": "music",
        "entity": "album",
        "limit": 12,
        "explicit": "Yes",
    })
    payload = _request_json(f"https://itunes.apple.com/search?{query}")
    candidates = payload.get("results", [])
    best = max(candidates, key=lambda item: _score_match(item, album["artist"], album["title"]), default=None)
    if not best or _score_match(best, album["artist"], album["title"]) < 0.58:
        result = {**cover_art, "catalog_status": "not_found"}
        _album_cache[album_id] = (time.time(), result)
        return {**album, **result}

    collection_id = best.get("collectionId")
    lookup_query = urlencode({
        "id": collection_id,
        "entity": "song",
        "limit": 200,
    })
    lookup = _request_json(f"https://itunes.apple.com/lookup?{lookup_query}")
    tracks = [
        item for item in lookup.get("results", [])
        if item.get("wrapperType") == "track" and item.get("previewUrl")
    ]
    playlist_titles = {_clean(track["title"]): track for track in album.get("tracks", [])}
    tracks.sort(
        key=lambda item: (
            _clean(item.get("trackName", "")) not in playlist_titles,
            -(item.get("trackNumber") or 999),
        )
    )
    previews = [
        {
            "title": item.get("trackName") or "Unknown track",
            "preview_url": item.get("previewUrl"),
            "track_number": item.get("trackNumber"),
            "duration_ms": item.get("trackTimeMillis"),
        }
        for item in tracks[:5]
    ]
    artwork = (best.get("artworkUrl100") or "").replace("100x100bb", "900x900bb")
    result = {
        **cover_art,
        "artwork_url": cover_art.get("artwork_url") or album.get("artwork_url") or artwork,
        "artwork_small_url": cover_art.get("artwork_small_url") or album.get("artwork_small_url") or artwork,
        "label_artwork_url": (cover_art.get("media_images") or [artwork or album.get("artwork_url", "")])[0],
        "preview_tracks": previews,
        "store_url": best.get("collectionViewUrl") or "",
        "catalog_status": "matched",
        "catalog_album": best.get("collectionName") or album["title"],
        "catalog_artist": best.get("artistName") or album["artist"],
        "track_count": best.get("trackCount") or len(album.get("tracks", [])),
        "copyright": best.get("copyright") or "",
    }
    _album_cache[album_id] = (time.time(), result)
    return {**album, **result}
