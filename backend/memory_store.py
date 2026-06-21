from __future__ import annotations

import json
from pathlib import Path
from threading import Lock
from typing import Any

from ml_engine import EMBEDDING_VERSION, taste_vector


DEFAULT_STATE = {
    "embedding_version": EMBEDDING_VERSION,
    "catalog": [],
    "feedback": {},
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
            return {**DEFAULT_STATE, **json.loads(self.path.read_text(encoding="utf-8"))}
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
            state["feedback"][item["id"]] = {
                "reaction": reaction,
                "item": item,
            }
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
        likes = [entry for entry in entries if entry["reaction"] == "keep"]
        dislikes = [entry for entry in entries if entry["reaction"] == "pass"]
        spins = [entry for entry in entries if entry["reaction"] == "spin"]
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
            "passed": len(dislikes),
            "spun": len(spins),
            "favorite_genres": favorite_genres,
            "taste_vector": taste_vector(liked_vectors, disliked_vectors),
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
