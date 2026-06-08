from __future__ import annotations

import os
import re
import shutil
import zipfile
from pathlib import Path
from statistics import mean
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from audio_analyzer import analyze_audio_file

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac"}

app = FastAPI(title="Earprint API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


def _summarize_album(items: list[dict]) -> dict:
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


def _producer_album_take(radar: dict, mood_counts: dict) -> str:
    if not radar:
        return "No album-level take generated yet."
    if radar.get("energy", 0) > 65 and radar.get("roughness", 0) > 45:
        return "This project leans intense and textured; it may read as abrasive, energetic, or percussion-forward."
    if radar.get("warmth", 0) > 65:
        return "This project leans warm/dark; expect softer highs, richer low-mids, and a more intimate profile."
    if radar.get("brightness", 0) > 65:
        return "This project leans bright; high-frequency detail and sharper textures are shaping the identity."
    dominant = max(mood_counts, key=mood_counts.get) if mood_counts else "balanced"
    return f"This project reads mostly {dominant}; the tracks share a fairly coherent sonic center."


def _spotify_playlist_stub(link: str, pasted_tracks: str = "") -> dict:
    track_lines = [line.strip() for line in pasted_tracks.splitlines() if line.strip()]
    parsed = []
    for line in track_lines:
        if " - " in line:
            artist, title = line.split(" - ", 1)
        elif " – " in line:
            artist, title = line.split(" – ", 1)
        else:
            artist, title = "Unknown artist", line
        parsed.append({"artist": artist.strip(), "title": title.strip()})

    has_spotify_url = "spotify.com/playlist" in link or "open.spotify.com" in link
    return {
        "mode": "spotify_playlist",
        "playlist_link": link,
        "status": "skeleton_ready",
        "message": "Spotify link intake is wired. Real playlist fetching needs Spotify API credentials later. For now, pasted tracklists are analyzed as metadata.",
        "spotify_url_detected": has_spotify_url,
        "track_count": len(parsed),
        "tracks": parsed[:80],
        "analytics": {
            "artists_detected": len(set(track["artist"] for track in parsed if track["artist"] != "Unknown artist")),
            "title_word_count": sum(len(track["title"].split()) for track in parsed),
            "probable_vibe": _playlist_vibe_guess(parsed),
        },
        "next_step": "Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET, then replace this stub with Spotify Web API playlist track fetching.",
    }


def _playlist_vibe_guess(tracks: list[dict]) -> str:
    if not tracks:
        return "waiting for playlist track metadata"
    text = " ".join([f"{t['artist']} {t['title']}" for t in tracks]).lower()
    if any(word in text for word in ["remix", "club", "dance", "edit"]):
        return "dance/electronic leaning"
    if any(word in text for word in ["love", "heart", "night", "moon"]):
        return "romantic/night-drive leaning"
    if any(word in text for word in ["live", "oud", "abdul", "mohammed", "abdo"]):
        return "arabic vocal/classic leaning"
    return "mixed playlist identity"


@app.get("/")
def root() -> dict[str, str]:
    return {"message": "Earprint API is listening."}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "creature": "ear boy"}


@app.post("/analyze")
async def analyze_audio(file: UploadFile = File(...)) -> dict:
    original_name = file.filename or "uploaded_audio"
    saved_path: Path | None = None
    try:
        saved_path = _save_upload(file)
        fingerprint = analyze_audio_file(str(saved_path))
        return {"filename": original_name, "earprint_id": saved_path.name, "fingerprint": fingerprint}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Audio analysis failed: {exc}") from exc
    finally:
        await file.close()
        if saved_path and saved_path.exists():
            os.remove(saved_path)


@app.post("/analyze-batch")
async def analyze_batch(files: list[UploadFile] = File(...)) -> dict:
    results = []
    cleanup_paths = []
    try:
        for file in files:
            original_name = file.filename or "uploaded_audio"
            extension = Path(original_name).suffix.lower()
            if extension not in ALLOWED_EXTENSIONS:
                await file.close()
                continue
            saved_path = _save_upload(file)
            cleanup_paths.append(saved_path)
            fingerprint = analyze_audio_file(str(saved_path))
            results.append({"filename": original_name, "earprint_id": saved_path.name, "fingerprint": fingerprint})
            await file.close()
        return {"mode": "batch", "tracks": results, "summary": _summarize_album(results)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Batch analysis failed: {exc}") from exc
    finally:
        for path in cleanup_paths:
            if path.exists():
                os.remove(path)


@app.post("/analyze-zip")
async def analyze_zip(file: UploadFile = File(...)) -> dict:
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
            archive.extractall(extract_dir)

        audio_paths = [path for path in extract_dir.rglob("*") if path.suffix.lower() in ALLOWED_EXTENSIONS]
        for path in sorted(audio_paths):
            fingerprint = analyze_audio_file(str(path))
            results.append({"filename": path.name, "earprint_id": path.name, "fingerprint": fingerprint})

        return {"mode": "zip", "zip_name": file.filename, "tracks": results, "summary": _summarize_album(results)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Zip analysis failed: {exc}") from exc
    finally:
        await file.close()
        if zip_path.exists():
            os.remove(zip_path)
        if extract_dir.exists():
            shutil.rmtree(extract_dir)


@app.post("/spotify-playlist")
async def spotify_playlist(link: str = Form(...), pasted_tracks: str = Form("")) -> dict:
    return _spotify_playlist_stub(link, pasted_tracks)
