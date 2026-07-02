from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any

from ml_engine import EMBEDDING_VERSION, METADATA_EMBEDDING_VERSION, metadata_embedding, taste_vector


DEFAULT_STATE = {
    "embedding_version": EMBEDDING_VERSION,
    "metadata_embedding_version": METADATA_EMBEDDING_VERSION,
    "catalog": [],
    "feedback": {},
    "spins": {},
    "history": [],
    "sessions": 0,
}


def _push_intensity(item: dict[str, Any], default: int = 72) -> int:
    try:
        return max(1, min(100, int(item.get("push_intensity", default) or default)))
    except (TypeError, ValueError):
        return default


class EarBoyMemory:
    def __init__(self, path: Path):
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = Lock()
        if not self.path.exists():
            self._write(DEFAULT_STATE.copy())

    def _read(self) -> dict[str, Any]:
        try:
            state = {**DEFAULT_STATE, **json.loads(self.path.read_text(encoding="utf-8"))}
            if state.get("metadata_embedding_version") != METADATA_EMBEDDING_VERSION:
                for collection in (state.get("feedback", {}), state.get("spins", {})):
                    for entry in collection.values():
                        item = entry.get("item", {})
                        if not item.get("fingerprint"):
                            item["embedding"] = metadata_embedding(
                                item.get("artist", ""),
                                item.get("title", ""),
                                " ".join(item.get("genres", [])),
                                str(item.get("year", "")),
                            )
                state["metadata_embedding_version"] = METADATA_EMBEDDING_VERSION
            return state
        except (json.JSONDecodeError, OSError):
            return DEFAULT_STATE.copy()

    def _write(self, state: dict[str, Any]) -> None:
        temporary = self.path.with_suffix(".tmp")
        temporary.write_text(json.dumps(state, indent=2), encoding="utf-8")
        temporary.replace(self.path)

    def add_catalog_item(self, item: dict[str, Any]) -> None:
        with self.lock:
            state = self._read()
            state["catalog"] = [entry for entry in state["catalog"] if entry["id"] != item["id"]]
            state["catalog"].append(item)
            self._write(state)

    def record_feedback(self, item: dict[str, Any], reaction: str) -> dict[str, Any]:
        with self.lock:
            state = self._read()
            if reaction == "spin":
                state["spins"][item["id"]] = {
                    "item": item,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            else:
                state["feedback"][item["id"]] = {
                    "reaction": reaction,
                    "item": item,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                }
            state["history"] = [
                *state.get("history", []),
                {
                    "item_id": item["id"],
                    "title": item.get("title", "Unknown record"),
                    "artist": item.get("artist", "Unknown artist"),
                    "reaction": reaction,
                    "at": datetime.now(timezone.utc).isoformat(),
                },
            ][-250:]
            self._write(state)
            return self.summary(state)

    def forget_feedback(self, item_id: str) -> dict[str, Any]:
        with self.lock:
            state = self._read()
            state["feedback"].pop(item_id, None)
            state["history"] = [
                entry for entry in state.get("history", [])
                if entry.get("item_id") != item_id
            ]
            self._write(state)
            return self.summary(state)

    def open_session(self) -> None:
        with self.lock:
            state = self._read()
            state["sessions"] += 1
            self._write(state)

    def state(self) -> dict[str, Any]:
        with self.lock:
            return self._read()

    def summary(self, state: dict[str, Any] | None = None) -> dict[str, Any]:
        state = state or self.state()
        entries = list(state["feedback"].values())
        likes = [entry for entry in entries if entry["reaction"] in {"push", "keep"}]
        dislikes = [entry for entry in entries if entry["reaction"] in {"reject", "pass"}]
        legacy_spins = [entry for entry in entries if entry["reaction"] == "spin"]
        spins = [*state.get("spins", {}).values(), *legacy_spins]
        liked_vectors = [entry["item"].get("embedding", []) for entry in likes]
        disliked_vectors = [entry["item"].get("embedding", []) for entry in dislikes]
        genres: dict[str, int] = {}
        for entry in likes + spins:
            genre = entry["item"].get("genre") or "unfiled"
            genres[genre] = genres.get(genre, 0) + 1
        favorite_genres = sorted(genres, key=genres.get, reverse=True)[:4]
        return {
            "sessions": state["sessions"],
            "catalog_size": len(state["catalog"]),
            "kept": len(likes),
            "pushed": len(likes),
            "average_push_intensity": self._average_push_intensity(likes),
            "passed": len(dislikes),
            "spun": len(spins),
            "favorite_genres": favorite_genres,
            "taste_vector": taste_vector(liked_vectors, disliked_vectors),
            "insights": self._insights(likes, spins),
            "taste_analysis": self._taste_analysis(likes, spins, dislikes),
            "message": self._message(len(likes), favorite_genres),
        }

    @staticmethod
    def _message(likes: int, genres: list[str]) -> str:
        if likes == 0:
            return "Ear Boy is all ears. Keep a few sleeves and your taste silhouette will appear."
        if likes < 4:
            return "A signal is forming. Ear Boy needs a few more gut reactions."
        if genres:
            return f"Your crate is bending toward {', '.join(genres[:2])}, with room for a left turn."
        return "Your taste profile is taking shape without becoming a cage."

    @staticmethod
    def _average_push_intensity(likes: list[dict[str, Any]]) -> int:
        values = [
            _push_intensity(entry["item"])
            for entry in likes
        ]
        return round(sum(values) / len(values)) if values else 0

    @staticmethod
    def _insights(likes: list[dict[str, Any]], spins: list[dict[str, Any]]) -> list[str]:
        if not likes:
            return ["Push a record into Ear Boy's ears when it genuinely feels like you."]
        years = [entry["item"].get("year") for entry in likes if entry["item"].get("year")]
        genres = [
            genre
            for entry in likes
            for genre in (entry["item"].get("genres") or [entry["item"].get("genre")])
            if genre
        ]
        insights = []
        if genres:
            counts = {genre: genres.count(genre) for genre in set(genres)}
            leaders = sorted(counts, key=counts.get, reverse=True)[:2]
            insights.append(f"Your strongest current gravity is toward {' and '.join(leaders)}.")
        if years:
            average_year = round(sum(years) / len(years))
            insights.append(f"Your pushed records currently orbit music from around {average_year}.")
        if spins and len(spins) > len(likes):
            insights.append("You explore more widely than you commit. Ear Boy is keeping that distinction intact.")
        insights.append("The store changes from deliberate pushes, never from merely carrying a sleeve.")
        return insights

    @staticmethod
    def _taste_analysis(
        likes: list[dict[str, Any]],
        spins: list[dict[str, Any]],
        dislikes: list[dict[str, Any]],
    ) -> dict[str, Any]:
        if not likes:
            return {
                "headline": "Ear Boy has not swallowed enough records yet.",
                "story": "Push albums that feel genuinely yours. The analysis gets strange and specific once there is a small constellation to compare.",
                "texture_words": [],
                "patterns": ["Curiosity lives in the bag and on the turntable; commitment only happens when you push."],
                "contrasts": [],
                "because_you_like": [],
            }

        liked_items = [entry["item"] for entry in likes]
        spun_items = [entry["item"] for entry in spins]
        disliked_items = [entry["item"] for entry in dislikes]
        genres = [
            genre
            for item in liked_items
            for genre in (item.get("genres") or [item.get("genre")])
            if genre
        ]
        artists = [item.get("artist") for item in liked_items if item.get("artist")]
        years = [item.get("year") for item in liked_items if isinstance(item.get("year"), int)]
        genre_counts = {genre: genres.count(genre) for genre in set(genres)}
        artist_counts = {artist: artists.count(artist) for artist in set(artists)}
        top_genres = sorted(genre_counts, key=genre_counts.get, reverse=True)[:5]
        top_artists = sorted(artist_counts, key=artist_counts.get, reverse=True)[:4]

        texture_map = {
            "pop": "glossy hooks",
            "dance": "body-first momentum",
            "house": "club pressure",
            "electronic": "synthetic color",
            "ambient": "foggy space",
            "metal": "compressed force",
            "rock": "guitar-shaped drama",
            "rap": "voice-forward rhythm",
            "hip hop": "voice-forward rhythm",
            "jazz": "loose harmonic movement",
            "experimental": "beautiful wrongness",
            "noise": "abrasive texture",
            "shoegaze": "blurred walls of sound",
            "soundtrack": "cinematic scale",
            "emo": "emotional overexposure",
        }
        texture_words: list[str] = []
        for genre in top_genres:
            lower = genre.lower()
            for key, label in texture_map.items():
                if key in lower and label not in texture_words:
                    texture_words.append(label)
        if not texture_words:
            texture_words = ["records with a private internal weather", "albums that feel chosen by instinct"]

        era_line = ""
        if years:
            low, high = min(years), max(years)
            era_line = f"Your pushed records currently stretch from {low} to {high}, so Ear Boy is reading taste as a timeline instead of a single era."

        patterns = []
        if top_genres:
            patterns.append(f"The loudest genre gravity is {', '.join(top_genres[:3])}.")
        if top_artists:
            patterns.append(f"Recurring artist gravity: {', '.join(top_artists)}.")
        intense = [item for item in liked_items if _push_intensity(item) >= 88]
        if intense:
            patterns.append(f"Identity-level pushes are making {', '.join(item.get('title', 'a record') for item in intense[:3])} unusually loud in Ear Boy's head.")
        if era_line:
            patterns.append(era_line)
        if len(spun_items) > len(liked_items):
            patterns.append("You audition more records than you endorse, which tells Ear Boy to keep discovery wide but recommendations selective.")
        if disliked_items:
            rejected_genres = [
                item.get("genre")
                for item in disliked_items
                if item.get("genre")
            ][:3]
            if rejected_genres:
                patterns.append(f"Recent no-signals are steering the store away from {', '.join(rejected_genres)}.")

        contrasts = []
        if len(set(top_genres)) >= 3:
            contrasts.append("Your taste is not one lane; it is a set of scenes that share a feeling.")
        if any("pop" in genre.lower() for genre in top_genres) and any(("metal" in genre.lower() or "noise" in genre.lower()) for genre in top_genres):
            contrasts.append("There is a shiny-vs-violent split: polished surfaces can coexist with harsh impact.")
        if any("ambient" in genre.lower() for genre in top_genres) and any(("dance" in genre.lower() or "house" in genre.lower()) for genre in top_genres):
            contrasts.append("You seem to like both room tone and body motion: atmosphere matters even when rhythm leads.")

        because_you_like = [
            f"Because you push {genre}, Ear Boy will look for records with {texture_words[min(index, len(texture_words) - 1)]}."
            for index, genre in enumerate(top_genres[:4])
        ]

        headline = f"Ear Boy hears {texture_words[0]} threaded through {top_genres[0] if top_genres else 'your chosen records'}."
        story = (
            "The current fingerprint is built only from deliberate pushes. "
            f"It suggests you are not just collecting genres; you are collecting {', '.join(texture_words[:3])}."
        )
        return {
            "headline": headline,
            "story": story,
            "texture_words": texture_words,
            "patterns": patterns,
            "contrasts": contrasts,
            "because_you_like": because_you_like,
        }
