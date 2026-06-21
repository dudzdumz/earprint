from __future__ import annotations

from dataclasses import dataclass, asdict
from typing import Any

import librosa
import numpy as np


@dataclass
class AudioFingerprint:
    duration_seconds: float
    tempo_bpm: float
    loudness_rms: float
    brightness_spectral_centroid: float
    roughness_zero_crossing_rate: float
    harmonic_chroma_mean: list[float]
    timbre_mfcc_mean: list[float]
    radar: dict[str, float]
    mood: dict[str, str]
    producer_notes: list[str]
    waveform: list[float]
    spectrogram: list[list[float]]
    timeline: list[dict[str, Any]]
    traits: dict[str, str]
    spectral_balance: dict[str, float]
    dynamics: dict[str, float]
    musical_key: dict[str, str]
    warnings: list[str]

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _safe_mean(values: np.ndarray) -> float:
    if values.size == 0:
        return 0.0
    return float(np.mean(values))


def _round_list(values: np.ndarray, digits: int = 4) -> list[float]:
    return [round(float(v), digits) for v in values.tolist()]


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, float(value)))


def _norm(value: float, max_value: float) -> float:
    if max_value <= 0:
        return 0.0
    return round(_clamp(value / max_value) * 100, 2)


def _label_tempo(tempo: float) -> str:
    if tempo < 80:
        return "slow / relaxed"
    if tempo < 120:
        return "mid-tempo"
    if tempo < 160:
        return "fast"
    return "very fast / frantic"


def _label_brightness(centroid: float) -> str:
    if centroid < 1500:
        return "warm / dark"
    if centroid < 3000:
        return "balanced"
    return "bright / sharp"


def _label_roughness(zcr: float) -> str:
    if zcr < 0.04:
        return "smooth"
    if zcr < 0.09:
        return "moderately textured"
    return "noisy / rough"


def _label_loudness(rms: float) -> str:
    if rms < 0.035:
        return "quiet / gentle"
    if rms < 0.09:
        return "moderate"
    return "loud / intense"


def _make_waveform(y: np.ndarray, points: int = 140) -> list[float]:
    if y.size == 0:
        return []
    chunks = np.array_split(y, points)
    values = np.array([float(np.max(np.abs(chunk))) if chunk.size else 0.0 for chunk in chunks])
    peak = float(np.max(values)) or 1.0
    return [round(float(v / peak), 4) for v in values]


def _make_spectrogram(y: np.ndarray, sr: int, bands: int = 32, frames: int = 72) -> list[list[float]]:
    if y.size == 0:
        return []
    safe_y = _pad_signal(y, 2048)
    mel = librosa.feature.melspectrogram(y=safe_y, sr=sr, n_mels=bands)
    db = librosa.power_to_db(mel, ref=np.max)
    db = (db - db.min()) / ((db.max() - db.min()) or 1.0)

    frame_indices = np.linspace(0, db.shape[1] - 1, frames).astype(int) if db.shape[1] else []
    sampled = db[:, frame_indices] if len(frame_indices) else db
    return [[round(float(v), 3) for v in row] for row in sampled.tolist()]


def _make_timeline(y: np.ndarray, sr: int, segments: int = 5) -> list[dict[str, Any]]:
    duration = librosa.get_duration(y=y, sr=sr)
    if duration <= 0:
        return []

    output = []
    samples_per_segment = max(1, len(y) // segments)
    for index in range(segments):
        start_sample = index * samples_per_segment
        end_sample = len(y) if index == segments - 1 else (index + 1) * samples_per_segment
        chunk = y[start_sample:end_sample]
        if chunk.size == 0:
            energy = 0.0
            brightness = 0.0
        else:
            safe_chunk = _pad_signal(chunk, 2048)
            energy = _safe_mean(librosa.feature.rms(y=safe_chunk))
            brightness = _safe_mean(librosa.feature.spectral_centroid(y=safe_chunk, sr=sr))

        start = (start_sample / sr)
        end = (end_sample / sr)
        label = "quiet passage"
        if energy > 0.09 and brightness > 3000:
            label = "bright peak"
        elif energy > 0.09:
            label = "high intensity"
        elif brightness > 3000:
            label = "bright texture"
        elif energy > 0.04:
            label = "steady movement"

        output.append({
            "start_seconds": round(float(start), 1),
            "end_seconds": round(float(end), 1),
            "energy": round(float(energy), 5),
            "brightness": round(float(brightness), 2),
            "label": label,
        })

    return output


def _pad_signal(y: np.ndarray, minimum_samples: int) -> np.ndarray:
    if y.size >= minimum_samples:
        return y
    return np.pad(y, (0, minimum_samples - y.size), mode="constant")


def _spectral_balance(y: np.ndarray, sr: int) -> dict[str, float]:
    spectrum = np.abs(librosa.stft(_pad_signal(y, 2048))) ** 2
    frequencies = librosa.fft_frequencies(sr=sr)
    total = float(np.sum(spectrum)) or 1.0

    def band(low: float, high: float) -> float:
        mask = (frequencies >= low) & (frequencies < high)
        return round(float(np.sum(spectrum[mask])) / total * 100, 2)

    return {
        "sub_bass": band(20, 80),
        "bass": band(80, 250),
        "low_mid": band(250, 500),
        "mid": band(500, 2000),
        "high_mid": band(2000, 6000),
        "air": band(6000, sr / 2 + 1),
    }


def _dynamics(y: np.ndarray) -> dict[str, float]:
    safe_y = _pad_signal(y, 2048)
    rms_frames = librosa.feature.rms(y=safe_y)[0]
    mean_rms = _safe_mean(rms_frames)
    peak = float(np.max(np.abs(y))) if y.size else 0.0
    crest = peak / mean_rms if mean_rms else 0.0
    p95 = float(np.percentile(rms_frames, 95)) if rms_frames.size else 0.0
    p10 = float(np.percentile(rms_frames, 10)) if rms_frames.size else 0.0
    return {
        "peak": round(peak, 5),
        "crest_factor": round(crest, 2),
        "rms_range": round(max(0.0, p95 - p10), 5),
    }


def _musical_key(chroma_mean: np.ndarray) -> dict[str, str]:
    names = ["C", "C♯/D♭", "D", "D♯/E♭", "E", "F", "F♯/G♭", "G", "G♯/A♭", "A", "A♯/B♭", "B"]
    if not chroma_mean.size or float(np.max(chroma_mean)) <= 0:
        return {"label": "unclear", "confidence": "low"}
    index = int(np.argmax(chroma_mean))
    ordered = np.sort(chroma_mean)
    separation = float(ordered[-1] - ordered[-2]) if ordered.size > 1 else 0.0
    confidence = "high" if separation > 0.2 else "medium" if separation > 0.08 else "low"
    return {"label": names[index], "confidence": confidence}


def _make_mood(tempo: float, rms: float, centroid: float, zcr: float) -> dict[str, str]:
    if tempo > 140 and rms > 0.08:
        primary = "charged"
    elif tempo < 90 and centroid < 1800:
        primary = "intimate"
    elif centroid > 3200 and zcr > 0.08:
        primary = "glitchy"
    elif rms < 0.035:
        primary = "soft"
    else:
        primary = "balanced"

    description_map = {
        "charged": "fast, loud, and built for movement",
        "intimate": "warm, slower, and vocal-or-mood focused",
        "glitchy": "bright, rough-edged, and texturally busy",
        "soft": "gentle, quiet, and spacious",
        "balanced": "sits between intensity, warmth, and motion",
    }
    return {"label": primary, "description": description_map[primary]}


def _producer_notes(tempo: float, rms: float, centroid: float, zcr: float) -> list[str]:
    notes = []
    if rms > 0.11:
        notes.append("Loudness is high; check headroom if this is an unfinished mix.")
    elif rms < 0.035:
        notes.append("The track reads quiet/gentle; dynamics may be part of the mood.")

    if centroid > 3500:
        notes.append("Bright spectral profile; hats, noise, vocals, or sharp synths are probably prominent.")
    elif centroid < 1400:
        notes.append("Warm/dark profile; low mids and softer high-end dominate the earprint.")

    if zcr > 0.09:
        notes.append("High roughness suggests noisy transients, distortion, percussion, or glitch texture.")

    if tempo > 155:
        notes.append("Very fast tempo zone; good candidate for breakbeat, footwork, DnB, punk, or frantic electronic material.")
    elif tempo < 80:
        notes.append("Slow tempo zone; likely suited to ballads, ambient, drone, or spacious arrangements.")

    if not notes:
        notes.append("The mix sits in a balanced range; no extreme audio trait dominates the current analysis.")
    return notes


def analyze_audio_file(file_path: str) -> dict[str, Any]:
    """Analyze an audio file and return a first-pass Earprint fingerprint."""
    warnings: list[str] = []
    try:
        y, sr = librosa.load(file_path, sr=None, mono=True)
    except Exception as exc:
        raise ValueError("Ear Boy could not decode this audio file. Try exporting it again as WAV, MP3, or FLAC.") from exc

    if not sr or y.size == 0:
        raise ValueError("The decoded file contains no audio samples.")
    if not np.all(np.isfinite(y)):
        warnings.append("Non-finite samples were repaired before analysis.")
        y = np.nan_to_num(y, nan=0.0, posinf=0.0, neginf=0.0)

    duration = librosa.get_duration(y=y, sr=sr)
    if duration < 0.1:
        raise ValueError("This clip is too short to analyze reliably. Use at least 0.1 seconds of audio.")
    if duration < 2:
        warnings.append("Very short clip: rhythm, key, and section estimates may be unstable.")
    if float(np.max(np.abs(y))) < 1e-7:
        warnings.append("The file is effectively silent, so most musical traits are unavailable.")

    analysis_y = _pad_signal(y, max(4096, int(sr * 0.25)))

    try:
        tempo_result = librosa.feature.rhythm.tempo(y=analysis_y, sr=sr, aggregate=np.median)
    except (AttributeError, ValueError, IndexError):
        try:
            tempo_result = librosa.beat.tempo(y=analysis_y, sr=sr, aggregate=np.median)
        except Exception:
            tempo_result = np.array([])
            warnings.append("Tempo could not be estimated for this file.")
    tempo = float(tempo_result[0]) if len(tempo_result) else 0.0

    rms = librosa.feature.rms(y=analysis_y)
    spectral_centroid = librosa.feature.spectral_centroid(y=analysis_y, sr=sr)
    zero_crossing_rate = librosa.feature.zero_crossing_rate(y=analysis_y)
    try:
        chroma = librosa.feature.chroma_stft(y=analysis_y, sr=sr)
    except (ValueError, IndexError):
        chroma = np.zeros((12, 1))
        warnings.append("Harmonic/key analysis was unavailable for this file.")
    try:
        mfcc = librosa.feature.mfcc(y=analysis_y, sr=sr, n_mfcc=13)
    except (ValueError, IndexError):
        mfcc = np.zeros((13, 1))
        warnings.append("Timbre coefficients were unavailable for this file.")

    loudness_mean = _safe_mean(rms)
    brightness_mean = _safe_mean(spectral_centroid)
    roughness_mean = _safe_mean(zero_crossing_rate)
    chroma_mean = np.mean(chroma, axis=1) if chroma.size else np.zeros(12)
    mfcc_mean = np.mean(mfcc, axis=1) if mfcc.size else np.zeros(13)

    traits = {
        "tempo": _label_tempo(tempo),
        "brightness": _label_brightness(brightness_mean),
        "texture": _label_roughness(roughness_mean),
        "intensity": _label_loudness(loudness_mean),
    }

    radar = {
        "energy": _norm(loudness_mean, 0.16),
        "brightness": _norm(brightness_mean, 5200),
        "roughness": _norm(roughness_mean, 0.18),
        "rhythm": _norm(tempo, 180),
        "harmony": _norm(float(np.std(chroma_mean)), 0.22),
        "warmth": round(100 - _norm(brightness_mean, 5200), 2),
    }

    fingerprint = AudioFingerprint(
        duration_seconds=round(float(duration), 2),
        tempo_bpm=round(float(tempo), 2),
        loudness_rms=round(loudness_mean, 5),
        brightness_spectral_centroid=round(brightness_mean, 2),
        roughness_zero_crossing_rate=round(roughness_mean, 5),
        harmonic_chroma_mean=_round_list(chroma_mean),
        timbre_mfcc_mean=_round_list(mfcc_mean),
        radar=radar,
        mood=_make_mood(tempo, loudness_mean, brightness_mean, roughness_mean),
        producer_notes=_producer_notes(tempo, loudness_mean, brightness_mean, roughness_mean),
        waveform=_make_waveform(y),
        spectrogram=_make_spectrogram(y, sr),
        timeline=_make_timeline(y, sr),
        traits=traits,
        spectral_balance=_spectral_balance(y, sr),
        dynamics=_dynamics(y),
        musical_key=_musical_key(chroma_mean),
        warnings=warnings,
    )

    return fingerprint.to_dict()
