from __future__ import annotations

import json
import random
import time
from pathlib import Path
from threading import Lock
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from ml_engine import METADATA_EMBEDDING_VERSION, cosine_similarity, metadata_embedding


DISCOVERY_TAGS = [
    "ambient", "experimental", "art rock", "dub", "minimal", "industrial",
    "jazz", "electronic", "post-punk", "psychedelic", "folk", "noise",
    "shoegaze", "drone", "idm", "library music", "krautrock", "dream pop",
]

SHELF_BLUEPRINTS = [
    ("ear-boy-stocked", "Ear Boy Stocked These", "Strong echoes of what you deliberately pushed.", "EAR BOY"),
    ("basement-finds", "Basement Finds", "Low-light records from outside the obvious front rack.", "DUST LEVEL 8"),
    ("different-planet", "Same Weather, Different Planet", "A familiar emotional climate in a less familiar language.", "SIDEWAYS"),
    ("across-the-map", "Across the Map", "Scenes, countries, and eras with a route back to your bag.", "IMPORTS"),
    ("thirty-years-sideways", "Thirty Years Sideways", "Related musical instincts separated by time.", "TIME WARP"),
]


class DiscoveryCatalog:
    """Small, persistent MusicBrainz discovery cache.

    MusicBrainz is used for album identity and Cover Art Archive URLs. Apple is
    still queried lazily by discovery.enrich_album for playable previews.
    """

    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = Lock()
        self.albums: dict[str, dict[str, Any]] = {}
        self.queries: dict[str, dict[str, Any]] = {}
        self._load()

    def _load(self) -> None:
        try:
            payload = json.loads(self.path.read_text(encoding="utf-8"))
            self.albums = payload.get("albums", {})
            self.queries = payload.get("queries", {})
            for album in self.albums.values():
                if album.get("embedding_version") != METADATA_EMBEDDING_VERSION:
                    album["embedding"] = metadata_embedding(
                        album.get("artist", ""),
                        album.get("title", ""),
                        " ".join(album.get("genres", [])),
                        str(album.get("year", "")),
                    )
                    album["embedding_version"] = METADATA_EMBEDDING_VERSION
        except (OSError, json.JSONDecodeError):
            self.albums = {}
            self.queries = {}

    def _save(self) -> None:
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(
            json.dumps({"albums": self.albums, "queries": self.queries}, indent=2),
            encoding="utf-8",
        )
        temporary.replace(self.path)

    @staticmethod
    def _request_json(url: str) -> dict[str, Any]:
        request = Request(
            url,
            headers={
                "User-Agent": "Earprint/0.3.2 (https://github.com/dudzdumz/earprint)",
                "Accept": "application/json",
            },
        )
        with urlopen(request, timeout=10) as response:
            return json.load(response)

    @staticmethod
    def _album(item: dict[str, Any], tag: str) -> dict[str, Any] | None:
        mbid = item.get("id")
        artist_credit = item.get("artist-credit") or []
        artist = "".join(
            f"{credit.get('name', '')}{credit.get('joinphrase', '')}"
            for credit in artist_credit
        ).strip()
        title = (item.get("title") or "").strip()
        if not mbid or not artist or not title:
            return None
        first_release = item.get("first-release-date") or ""
        year = int(first_release[:4]) if first_release[:4].isdigit() else None
        genres = [
            genre.get("name", "")
            for genre in sorted(item.get("genres") or [], key=lambda entry: entry.get("count", 0), reverse=True)
            if genre.get("name")
        ][:5]
        if tag not in genres:
            genres.insert(0, tag)
        album_id = f"mb-{mbid}"
        return {
            "id": album_id,
            "musicbrainz_release_group_id": mbid,
            "title": title,
            "artist": artist,
            "genre": genres[0] if genres else tag,
            "genres": genres,
            "year": year,
            "decade": (year // 10) * 10 if year else None,
            "source": "Ear Boy's wandering stock",
            "staff_note": f"A {tag} route found beyond the founding Megamix.",
            "artwork_url": f"https://coverartarchive.org/release-group/{mbid}/front-500",
            "artwork_small_url": f"https://coverartarchive.org/release-group/{mbid}/front-250",
            "artwork_back_url": "",
            "media_images": [],
            "preview_tracks": [],
            "catalog_status": "musicbrainz",
            "palette": ["#ff2f92", "#250014", "#ffcfeb"],
            "pattern": "noise",
            "embedding": metadata_embedding(artist, title, " ".join(genres), str(year or "")),
            "embedding_version": METADATA_EMBEDDING_VERSION,
            "obscurity": max(0.0, min(1.0, 1 - float(item.get("score", 50)) / 100)),
        }

    def search(self, tag: str, seed: str, limit: int = 18) -> list[dict[str, Any]]:
        normalized = tag.strip().lower() or "experimental"
        cached = self.queries.get(normalized)
        if cached and time.time() - cached.get("saved_at", 0) < 604800:
            return [self.albums[item_id] for item_id in cached.get("ids", []) if item_id in self.albums][:limit]

        rng = random.Random(f"{seed}|{normalized}")
        offset = rng.choice([0, 20, 40, 60, 80, 100])
        query = f'tag:"{normalized}" AND primarytype:album'
        params = urlencode({"query": query, "fmt": "json", "limit": 40, "offset": offset})
        # MusicBrainz asks clients to stay at roughly one request per second.
        time.sleep(1.05)
        payload = self._request_json(f"https://musicbrainz.org/ws/2/release-group?{params}")
        albums = [
            album for album in (self._album(item, normalized) for item in payload.get("release-groups", []))
            if album
        ]
        rng.shuffle(albums)
        with self.lock:
            for album in albums:
                self.albums[album["id"]] = album
            self.queries[normalized] = {"saved_at": time.time(), "ids": [album["id"] for album in albums]}
            self._save()
        return albums[:limit]

    def order(self, query_text: str, seed: str, limit: int = 8) -> list[dict[str, Any]]:
        """Stock a tiny special-order shelf from a user search phrase."""
        normalized = " ".join(query_text.strip().lower().split())
        if not normalized:
            return []
        cache_key = f"order:{normalized}"
        cached = self.queries.get(cache_key)
        if cached and time.time() - cached.get("saved_at", 0) < 604800:
            return [self.albums[item_id] for item_id in cached.get("ids", []) if item_id in self.albums][:limit]

        params = urlencode({
            "query": f'primarytype:album AND ({normalized})',
            "fmt": "json",
            "limit": 20,
            "offset": 0,
        })
        time.sleep(1.05)
        payload = self._request_json(f"https://musicbrainz.org/ws/2/release-group?{params}")
        albums = [
            album for album in (self._album(item, "special order") for item in payload.get("release-groups", []))
            if album
        ]
        rng = random.Random(f"{seed}|order|{normalized}")
        rng.shuffle(albums)
        for album in albums:
            album["source"] = "Ear Boy's special order shelf"
            album["staff_note"] = f"Ordered after you asked the clerk for “{query_text.strip()}.”"
            album["palette"] = ["#ff4fc3", "#28104d", "#ffd7f5"]
        with self.lock:
            for album in albums:
                self.albums[album["id"]] = album
            self.queries[cache_key] = {"saved_at": time.time(), "ids": [album["id"] for album in albums]}
            self._save()
        return albums[:limit]

    def album(self, album_id: str) -> dict[str, Any] | None:
        return self.albums.get(album_id)

    def shelves(
        self,
        seed: str,
        taste_vector: list[float],
        favorite_genres: list[str],
        size: int = 14,
    ) -> list[dict[str, Any]]:
        rng = random.Random(seed)
        tags = []
        for genre in favorite_genres + DISCOVERY_TAGS:
            cleaned = (genre or "").strip().lower()
            if cleaned and cleaned not in tags:
                tags.append(cleaned)
        favorite_tags = [genre.strip().lower() for genre in favorite_genres if genre.strip()]
        wandering_tags = [tag for tag in tags if tag not in favorite_tags]
        rng.shuffle(wandering_tags)
        chosen = [*favorite_tags[:2], *wandering_tags][:len(SHELF_BLUEPRINTS)]
        shelves = []
        for blueprint, tag in zip(SHELF_BLUEPRINTS, chosen):
            shelf_id, title, subtitle, divider = blueprint
            try:
                albums = self.search(tag, seed, size * 2)
            except (OSError, TimeoutError, ValueError, json.JSONDecodeError):
                albums = list(self.albums.values())
                rng.shuffle(albums)
            if not albums:
                albums = list(self.albums.values())
                rng.shuffle(albums)
            if taste_vector:
                albums.sort(
                    key=lambda album: cosine_similarity(taste_vector, album.get("embedding", [])),
                    reverse=True,
                )
            shelves.append({
                "id": shelf_id,
                "title": title,
                "subtitle": subtitle,
                "divider": divider,
                "discovery_tag": tag,
                "albums": albums[:size],
            })
        stocked = {
            album["id"]: album
            for shelf in shelves
            for album in shelf["albums"]
        }
        if stocked:
            fallback = list(stocked.values())
            for shelf in shelves:
                if not shelf["albums"]:
                    rng.shuffle(fallback)
                    shelf["albums"] = fallback[:size]
        return shelves

    def candidates(self) -> list[dict[str, Any]]:
        return list(self.albums.values())
