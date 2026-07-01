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
            "passed": len(dislikes),
            "spun": len(spins),
            "favorite_genres": favorite_genres,
            "taste_vector": taste_vector(liked_vectors, disliked_vectors),
            "insights": self._insights(likes, spins),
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
