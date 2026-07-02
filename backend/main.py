from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import zipfile
from pathlib import Path
from statistics import mean
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from audio_analyzer import analyze_audio_file
from discovery import GENRES, enrich_album
from discovery_catalog import DiscoveryCatalog
from genius import genius_context
from memory_store import EarBoyMemory
from ml_engine import (
    EMBEDDING_VERSION,
    cosine_similarity,
    explain_match,
    fingerprint_embedding,
)
from shushinga_catalog import ShushingaCatalog

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
DATA_DIR = BASE_DIR / "data"
UPLOAD_DIR.mkdir(exist_ok=True)
DATA_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac"}
memory = EarBoyMemory(DATA_DIR / "earboy_memory.json")
shushinga = ShushingaCatalog(BASE_DIR / "backend" / "seeds" / "shushinga_megamix.csv")
discovery = DiscoveryCatalog(DATA_DIR / "discovery_catalog.json")

app = FastAPI(
    title="Earprint Lab API",
    version="0.3.3-experimental",
    description="Local-first audio fingerprints, crate digging, taste learning, and producer comparisons.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:5174",
        "http://localhost:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class CrateFeedback(BaseModel):
    reaction: str = Field(pattern="^(push|reject|spin|keep|pass)$")
    item: dict[str, Any]


class AlbumBatch(BaseModel):
    ids: list[str] = Field(max_length=96)


def _safe_name(name: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_. -]", "_", name or "audio")


def _save_upload(file: UploadFile) -> Path:
    original_name = file.filename or "uploaded_audio"
    extension = Path(original_name).suffix.lower()
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{extension}'. Try WAV, MP3, FLAC, OGG, M4A, or AAC.",
        )
    saved_path = UPLOAD_DIR / f"{uuid4().hex}{extension}"
    with saved_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    return saved_path


def _catalog_item(
    original_name: str,
    fingerprint: dict[str, Any],
    title: str = "",
    artist: str = "",
    album: str = "",
    genre: str = "",
) -> dict[str, Any]:
    item_id = f"local-{uuid4().hex}"
    return {
        "id": item_id,
        "title": title.strip() or Path(original_name).stem,
        "artist": artist.strip() or "Your library",
        "album": album.strip(),
        "genre": genre.strip() or fingerprint.get("mood", {}).get("label", "unfiled"),
        "year": "",
        "source": "your Earprint library",
        "artwork_url": "",
        "preview_url": "",
        "palette": ["#ff2f92", "#580036", "#ffd8ec"],
        "pattern": "wave",
        "embedding": fingerprint_embedding(fingerprint),
        "embedding_version": EMBEDDING_VERSION,
        "fingerprint": fingerprint,
    }


def _summarize_album(items: list[dict[str, Any]]) -> dict[str, Any]:
    fingerprints = [item["fingerprint"] for item in items if item.get("fingerprint")]
    if not fingerprints:
        return {}

    def avg(key: str) -> float:
        values = [fp.get(key, 0) for fp in fingerprints]
        return round(float(mean(values)), 3) if values else 0.0

    radar_keys = ["energy", "brightness", "roughness", "rhythm", "harmony", "warmth"]
    radar = {
        key: round(float(mean([fp.get("radar", {}).get(key, 0) for fp in fingerprints])), 2)
        for key in radar_keys
    }
    moods = [fp.get("mood", {}).get("label", "balanced") for fp in fingerprints]
    mood_counts = {mood: moods.count(mood) for mood in sorted(set(moods))}
    return {
        "track_count": len(fingerprints),
        "average_duration_seconds": avg("duration_seconds"),
        "average_tempo_bpm": avg("tempo_bpm"),
        "average_loudness_rms": avg("loudness_rms"),
        "average_brightness": avg("brightness_spectral_centroid"),
        "average_roughness": avg("roughness_zero_crossing_rate"),
        "radar": radar,
        "mood_counts": mood_counts,
        "producer_take": _producer_album_take(radar, mood_counts),
    }


def _producer_album_take(radar: dict[str, float], mood_counts: dict[str, int]) -> str:
    if radar.get("energy", 0) > 65 and radar.get("roughness", 0) > 45:
        return "This project leans intense and textured; the percussion and edges are driving its identity."
    if radar.get("warmth", 0) > 65:
        return "This project lives in warm low-mids and softened highs. It feels intimate rather than hyped."
    if radar.get("brightness", 0) > 65:
        return "This project leans bright; upper detail and sharper textures are shaping the family resemblance."
    dominant = max(mood_counts, key=mood_counts.get) if mood_counts else "balanced"
    return f"The tracks share a mostly {dominant} center, with enough variation to avoid feeling flattened."


def _relative_producer_notes(fingerprint: dict[str, Any]) -> list[str]:
    catalog = memory.state()["catalog"]
    if not catalog:
        return ["Add a few of your tracks to Ear Boy's memory to unlock comparisons against your own sound."]
    references = [entry["fingerprint"] for entry in catalog if entry.get("fingerprint")]
    if not references:
        return []

    comparisons = [
        ("tempo_bpm", "faster", "slower"),
        ("loudness_rms", "more intense", "more restrained"),
        ("brightness_spectral_centroid", "brighter", "darker"),
        ("roughness_zero_crossing_rate", "more textured", "smoother"),
    ]
    notes = []
    for key, high_label, low_label in comparisons:
        baseline = mean(reference.get(key, 0) for reference in references)
        current = fingerprint.get(key, 0)
        if baseline and current > baseline * 1.18:
            notes.append(f"{high_label.capitalize()} than your remembered catalog.")
        elif baseline and current < baseline * 0.82:
            notes.append(f"{low_label.capitalize()} than your remembered catalog.")
    return notes or ["This sits close to the center of your remembered sonic habits."]


def _analyze_saved(
    path: Path,
    original_name: str,
    remember: bool,
    title: str = "",
    artist: str = "",
    album: str = "",
    genre: str = "",
) -> tuple[dict[str, Any], dict[str, Any] | None]:
    fingerprint = analyze_audio_file(str(path))
    fingerprint["embedding"] = fingerprint_embedding(fingerprint)
    fingerprint["embedding_version"] = EMBEDDING_VERSION
    fingerprint["relative_producer_notes"] = _relative_producer_notes(fingerprint)
    item = None
    if remember:
        item = _catalog_item(original_name, fingerprint, title, artist, album, genre)
        memory.add_catalog_item(item)
    return fingerprint, item


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Earprint Lab is listening.", "version": "0.3.3-experimental"}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "creature": "ear boy", "mode": "experimental"}


@app.get("/experience")
def experience() -> dict[str, Any]:
    return {
        "genres": GENRES,
        "memory": memory.summary(),
        "shushinga": shushinga.profile(),
        "embedding": EMBEDDING_VERSION,
        "features": [
            "sonic similarity",
            "taste learning",
            "crate digging",
            "producer catalog comparison",
            "local Ear Boy memory",
        ],
    }


@app.get("/memory")
def get_memory() -> dict[str, Any]:
    state = memory.state()
    return {
        "summary": memory.summary(state),
        "catalog": state["catalog"][-30:],
        "feedback": list(state["feedback"].values())[-80:],
        "history": state.get("history", [])[-80:],
    }


@app.get("/store")
async def record_store(seed: str = "", orders: str = "") -> dict[str, Any]:
    session_seed = seed.strip() or uuid4().hex
    memory.open_session()
    summary = memory.summary()
    discovery_shelves = await asyncio.to_thread(
        discovery.shelves,
        session_seed,
        summary.get("taste_vector", []),
        summary.get("favorite_genres", []),
    )
    shushinga_shelf = shushinga.shelves(session_seed, size=14)[0]
    shushinga_shelf = {
        **shushinga_shelf,
        "title": "The Shushinga Megamix",
        "subtitle": "One founding row. The rest of the shop is allowed to wander.",
        "divider": "FOUNDING CRATE",
    }
    ordered_shelves = []
    ordered_queries = [query.strip() for query in orders.split("||") if query.strip()][:3]
    for index, query_text in enumerate(ordered_queries, start=1):
        try:
            ordered = await asyncio.to_thread(discovery.order, query_text, session_seed, 8)
        except (OSError, TimeoutError, ValueError, json.JSONDecodeError):
            ordered = []
        if ordered:
            ordered_shelves.append({
                "id": f"special-order-{index}",
                "title": f"Special Order: {query_text}",
                "subtitle": "Ear Boy found a few copies after you asked the clerk.",
                "divider": "ORDERED IN",
                "discovery_tag": "special order",
                "albums": ordered,
            })
    return {
        "version": "0.3.3",
        "session_seed": session_seed,
        "store_name": "Ear Boy's Back Room",
        "shelves": [*ordered_shelves, shushinga_shelf, *discovery_shelves],
        "profile": shushinga.profile(),
        "memory": summary,
    }


@app.get("/albums/{album_id}")
async def album_detail(album_id: str) -> dict[str, Any]:
    album = shushinga.album(album_id) or discovery.album(album_id)
    if not album:
        raise HTTPException(status_code=404, detail="That record is no longer in this crate.")
    try:
        resolved = await asyncio.to_thread(enrich_album, album)
    except (OSError, TimeoutError, ValueError, json.JSONDecodeError):
        resolved = {**album, "catalog_status": "offline"}
    return {"album": resolved}


@app.get("/albums/{album_id}/context")
async def album_context(album_id: str) -> dict[str, Any]:
    album = shushinga.album(album_id) or discovery.album(album_id)
    if not album:
        raise HTTPException(status_code=404, detail="That record is no longer in this crate.")
    try:
        context = await asyncio.to_thread(genius_context, album)
    except (OSError, TimeoutError, ValueError, json.JSONDecodeError):
        context = {"enabled": False, "search_url": "", "note": "Genius context is unavailable right now."}
    return {"genius": context}


@app.post("/albums/enrich")
async def enrich_albums(batch: AlbumBatch) -> dict[str, Any]:
    albums = [
        album for album_id in batch.ids
        if (album := (shushinga.album(album_id) or discovery.album(album_id)))
    ]
    resolved = await asyncio.gather(
        *(asyncio.to_thread(enrich_album, album) for album in albums),
        return_exceptions=True,
    )
    return {
        "albums": [
            result if isinstance(result, dict) else album
            for album, result in zip(albums, resolved)
        ]
    }


@app.get("/crate")
def legacy_crate(genre: str = "experimental", limit: int = 18) -> dict[str, Any]:
    """Compatibility route for early Lab frontends; returns album records, never individual songs."""
    matching = [
        album for album in shushinga.albums
        if genre.lower() in " ".join(album.get("genres", [])).lower()
    ]
    return {
        "genre": genre,
        "records": matching[:max(6, min(limit, 30))],
        "live_catalog": False,
        "source_note": "Album crate drawn from The Shushinga Megamix.",
        "memory": memory.summary(),
    }


@app.post("/crate/feedback")
def crate_feedback(feedback: CrateFeedback) -> dict[str, Any]:
    item = dict(feedback.item)
    if not item.get("embedding"):
        raise HTTPException(status_code=400, detail="This sleeve is missing its taste vector.")
    summary = memory.record_feedback(item, feedback.reaction)
    return {"saved": True, "reaction": feedback.reaction, "memory": summary}


@app.delete("/memory/influences/{item_id}")
def forget_influence(item_id: str) -> dict[str, Any]:
    return {"forgotten": item_id, "memory": memory.forget_feedback(item_id)}


@app.get("/recommendations")
async def recommendations(limit: int = 12) -> dict[str, Any]:
    state = memory.state()
    summary = memory.summary(state)
    taste = summary["taste_vector"]
    if not discovery.candidates():
        await asyncio.to_thread(
            discovery.shelves,
            uuid4().hex,
            taste,
            summary.get("favorite_genres", []),
        )
    candidates = list(state["catalog"])
    candidates.extend(entry["item"] for entry in state["feedback"].values())
    candidates.extend(discovery.candidates())
    unique = {item["id"]: item for item in candidates}.values()
    ranked = []
    for item in unique:
        score = cosine_similarity(taste, item.get("embedding", [])) if taste else 0.5
        enriched = {**item, "match_score": round(score, 4)}
        enriched["match_reason"] = explain_match(enriched, score, bool(taste))
        ranked.append(enriched)
    ranked.sort(key=lambda item: item["match_score"], reverse=True)
    return {"recommendations": ranked[:max(1, min(limit, 30))], "memory": summary}


@app.post("/analyze")
async def analyze_audio(
    file: UploadFile = File(...),
    remember: bool = Form(True),
    title: str = Form(""),
    artist: str = Form(""),
    album: str = Form(""),
    genre: str = Form(""),
) -> dict[str, Any]:
    original_name = file.filename or "uploaded_audio"
    saved_path: Path | None = None
    try:
        saved_path = _save_upload(file)
        fingerprint, item = await asyncio.to_thread(
            _analyze_saved, saved_path, original_name, remember, title, artist, album, genre
        )
        return {
            "filename": original_name,
            "earprint_id": item["id"] if item else saved_path.name,
            "remembered": bool(item),
            "catalog_item": item,
            "fingerprint": fingerprint,
            "memory": memory.summary(),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Audio analysis failed: {exc}") from exc
    finally:
        await file.close()
        if saved_path and saved_path.exists():
            os.remove(saved_path)


@app.post("/analyze-batch")
async def analyze_batch(
    files: list[UploadFile] = File(...),
    remember: bool = Form(True),
    album: str = Form(""),
    artist: str = Form(""),
    genre: str = Form(""),
) -> dict[str, Any]:
    results = []
    cleanup_paths = []
    try:
        for file in files[:60]:
            original_name = file.filename or "uploaded_audio"
            if Path(original_name).suffix.lower() not in ALLOWED_EXTENSIONS:
                await file.close()
                continue
            saved_path = _save_upload(file)
            cleanup_paths.append(saved_path)
            fingerprint, item = await asyncio.to_thread(
                _analyze_saved, saved_path, original_name, remember,
                Path(original_name).stem, artist, album, genre,
            )
            results.append({
                "filename": original_name,
                "earprint_id": item["id"] if item else saved_path.name,
                "catalog_item": item,
                "fingerprint": fingerprint,
            })
            await file.close()
        return {"mode": "batch", "tracks": results, "summary": _summarize_album(results), "memory": memory.summary()}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Batch analysis failed: {exc}") from exc
    finally:
        for path in cleanup_paths:
            if path.exists():
                os.remove(path)


@app.post("/analyze-zip")
async def analyze_zip(
    file: UploadFile = File(...),
    remember: bool = Form(True),
    album: str = Form(""),
    artist: str = Form(""),
    genre: str = Form(""),
) -> dict[str, Any]:
    if not (file.filename or "").lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Upload a .zip file for zip album analysis.")
    zip_path = UPLOAD_DIR / f"{uuid4().hex}.zip"
    extract_dir = UPLOAD_DIR / f"zip_{uuid4().hex}"
    extract_dir.mkdir(exist_ok=True)
    results = []
    try:
        with zip_path.open("wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        with zipfile.ZipFile(zip_path, "r") as archive:
            safe_members = [
                member for member in archive.infolist()
                if not member.is_dir() and ".." not in Path(member.filename).parts
            ]
            for member in safe_members:
                archive.extract(member, extract_dir)
        audio_paths = [path for path in extract_dir.rglob("*") if path.suffix.lower() in ALLOWED_EXTENSIONS][:60]
        for path in sorted(audio_paths):
            fingerprint, item = await asyncio.to_thread(
                _analyze_saved, path, path.name, remember, path.stem, artist, album, genre
            )
            results.append({"filename": path.name, "earprint_id": item["id"] if item else path.name, "catalog_item": item, "fingerprint": fingerprint})
        return {"mode": "zip", "zip_name": file.filename, "tracks": results, "summary": _summarize_album(results), "memory": memory.summary()}
    except zipfile.BadZipFile as exc:
        raise HTTPException(status_code=400, detail="That file is not a readable ZIP archive.") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Zip analysis failed: {exc}") from exc
    finally:
        await file.close()
        if zip_path.exists():
            os.remove(zip_path)
        if extract_dir.exists():
            shutil.rmtree(extract_dir)
