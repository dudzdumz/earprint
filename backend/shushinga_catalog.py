from __future__ import annotations

import csv
import hashlib
import random
import re
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean, median
from typing import Any

from ml_engine import METADATA_EMBEDDING_VERSION, metadata_embedding


PALETTES = [
    ["#ff2f92", "#4b0035", "#ffd5e9"],
    ["#ff6a00", "#311300", "#ffe2b8"],
    ["#7c5cff", "#160b3d", "#73fbd3"],
    ["#00b8a9", "#003b46", "#f8e16c"],
    ["#d9ff36", "#242600", "#fb4b4e"],
    ["#58a6ff", "#071a33", "#e6f4ff"],
    ["#f02d3a", "#250006", "#ffd972"],
    ["#c8a2ff", "#271338", "#ffebf7"],
]


def _number(value: str, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _year(value: str) -> int | None:
    match = re.match(r"(\d{4})", value or "")
    if not match:
        return None
    year = int(match.group(1))
    return year if year > 0 else None


def _album_id(artist: str, album: str) -> str:
    digest = hashlib.sha1(f"{artist}|{album}".lower().encode("utf-8")).hexdigest()[:14]
    return f"shushinga-{digest}"


def _palette(album_id: str) -> list[str]:
    return PALETTES[int(album_id[-2:], 16) % len(PALETTES)]


class ShushingaCatalog:
    def __init__(self, csv_path: Path):
        self.csv_path = csv_path
        self.albums = self._load()
        self.by_id = {album["id"]: album for album in self.albums}

    def _load(self) -> list[dict[str, Any]]:
        with self.csv_path.open(encoding="utf-8-sig", newline="") as handle:
            rows = list(csv.DictReader(handle))

        track_occurrences = Counter(row.get("Spotify Track Id") or f"{row.get('Artist')}|{row.get('Song')}" for row in rows)
        unique_tracks: dict[str, dict[str, str]] = {}
        for row in rows:
            key = row.get("Spotify Track Id") or f"{row.get('Artist')}|{row.get('Song')}"
            unique_tracks.setdefault(key, row)

        grouped: dict[tuple[str, str], list[dict[str, str]]] = defaultdict(list)
        for row in unique_tracks.values():
            artist = (row.get("Artist") or "Unknown artist").strip()
            album = (row.get("Album") or "Unknown album").strip()
            if album:
                grouped[(artist, album)].append(row)

        albums = []
        for (artist, title), tracks in grouped.items():
            album_id = _album_id(artist, title)
            genres = Counter(
                genre.strip()
                for track in tracks
                for genre in (track.get("Genres") or "").split(",")
                if genre.strip()
            )
            popularity = [_number(track.get("Popularity", "")) for track in tracks]
            repeats = sum(
                track_occurrences[track.get("Spotify Track Id") or f"{artist}|{track.get('Song')}"]
                for track in tracks
            )
            years = [year for year in (_year(track.get("Album Date", "")) for track in tracks) if year]
            track_payload = [
                {
                    "title": track.get("Song", "").strip(),
                    "spotify_track_id": track.get("Spotify Track Id", "").strip(),
                    "duration": track.get("Duration", "").strip(),
                    "popularity": int(_number(track.get("Popularity", ""))),
                    "energy": int(_number(track.get("Energy", ""))),
                    "dance": int(_number(track.get("Dance", ""))),
                    "valence": int(_number(track.get("Valence", ""))),
                }
                for track in sorted(tracks, key=lambda item: _number(item.get("#", "")))
            ]
            median_popularity = median(popularity) if popularity else 50
            affinity = (
                len(tracks) * 4.5
                + max(0, repeats - len(tracks)) * 3
                + max(0, 50 - median_popularity) * 0.08
            )
            primary_genres = [genre for genre, _ in genres.most_common(5)]
            albums.append({
                "id": album_id,
                "title": title,
                "artist": artist,
                "genre": primary_genres[0] if primary_genres else "unfiled",
                "genres": primary_genres,
                "year": min(years) if years else None,
                "decade": (min(years) // 10) * 10 if years else None,
                "track_count_in_megamix": len(tracks),
                "repeat_weight": repeats,
                "median_popularity": round(float(median_popularity), 1),
                "average_energy": round(mean(_number(track.get("Energy", "")) for track in tracks), 1),
                "average_valence": round(mean(_number(track.get("Valence", "")) for track in tracks), 1),
                "average_instrumental": round(mean(_number(track.get("Instrumental", "")) for track in tracks), 1),
                "affinity_score": round(affinity, 2),
                "tracks": track_payload,
                "artwork_url": "",
                "preview_tracks": [],
                "source": "The Shushinga Megamix",
                "staff_note": self._staff_note(len(tracks), median_popularity, primary_genres),
                "palette": _palette(album_id),
                "pattern": ["rings", "bars", "sun", "noise", "type"][int(album_id[-1], 16) % 5],
                "embedding": metadata_embedding(
                    artist,
                    title,
                    " ".join(primary_genres),
                    str(round(mean(_number(track.get("Energy", "")) for track in tracks))),
                ),
                "embedding_version": METADATA_EMBEDDING_VERSION,
            })
        return sorted(albums, key=lambda album: album["affinity_score"], reverse=True)

    @staticmethod
    def _staff_note(track_count: int, popularity: float, genres: list[str]) -> str:
        if track_count >= 10 and popularity <= 30:
            return "A deep Shushinga favorite: lived-in, strange, and far from the front rack."
        if track_count >= 10:
            return "A whole-album pull from the founding Megamix."
        if popularity <= 20:
            return "Found down in the dustier end of the Shushinga crate."
        if genres:
            return f"A Shushinga route into {genres[0]}."
        return "Pulled from Earprint's founding playlist."

    def album(self, album_id: str) -> dict[str, Any] | None:
        return self.by_id.get(album_id)

    def shelves(self, seed: str, size: int = 18) -> list[dict[str, Any]]:
        rng = random.Random(seed)

        def shuffled(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
            output = list(items)
            rng.shuffle(output)
            return output[:size]

        essentials = sorted(self.albums, key=lambda album: album["affinity_score"], reverse=True)[:80]
        buried = [
            album for album in self.albums
            if album["median_popularity"] <= 25 and album["track_count_in_megamix"] >= 3
        ]
        full_album_love = [album for album in self.albums if album["track_count_in_megamix"] >= 8]
        after_midnight = [
            album for album in self.albums
            if album["average_valence"] <= 38 and album["average_energy"] <= 78
        ]
        maximum_texture = [
            album for album in self.albums
            if album["average_energy"] >= 82
            and any(genre in " ".join(album["genres"]) for genre in ("glitch", "noise", "idm", "metal", "punk", "plunder"))
        ]
        left_turns = sorted(
            self.albums,
            key=lambda album: (
                album["track_count_in_megamix"] >= 3,
                len(album["genres"]),
                100 - album["median_popularity"],
            ),
            reverse=True,
        )[:120]
        return [
            {
                "id": "shushinga-essentials",
                "title": "Shushinga Essentials",
                "subtitle": "Whole records that keep resurfacing in Earprint's founding crate.",
                "divider": "STAFF PICKS",
                "albums": shuffled(essentials),
            },
            {
                "id": "full-album-love",
                "title": "Played Past Track Three",
                "subtitle": "Albums represented deeply enough to feel like genuine front-to-back love.",
                "divider": "FULL ALBUMS",
                "albums": shuffled(full_album_love),
            },
            {
                "id": "buried-megamix",
                "title": "Buried in the Megamix",
                "subtitle": "Low-popularity records with unusually strong Shushinga gravity.",
                "divider": "DUSTY FINDS",
                "albums": shuffled(buried),
            },
            {
                "id": "beautiful-left-turns",
                "title": "Beautiful Left Turns",
                "subtitle": "Records that connect distant corners of the Megamix.",
                "divider": "ODD ROUTES",
                "albums": shuffled(left_turns),
            },
            {
                "id": "after-midnight",
                "title": "After Midnight",
                "subtitle": "Lower-valence, atmospheric records for when the store is almost empty.",
                "divider": "LATE NIGHT",
                "albums": shuffled(after_midnight),
            },
            {
                "id": "maximum-texture",
                "title": "Maximum Texture",
                "subtitle": "Dense, noisy, glitchy, distorted, or joyfully overstuffed.",
                "divider": "ROUGH EDGES",
                "albums": shuffled(maximum_texture),
            },
        ]

    def profile(self) -> dict[str, Any]:
        return {
            "playlist_name": "The Shushinga Megamix",
            "album_count": len(self.albums),
            "full_album_count": sum(album["track_count_in_megamix"] >= 8 for album in self.albums),
            "deep_cut_count": sum(album["median_popularity"] <= 25 for album in self.albums),
            "founding_genres": Counter(
                genre for album in self.albums for genre in album["genres"]
            ).most_common(12),
        }
