from __future__ import annotations

import hashlib
import math
import re
from statistics import mean
from typing import Any


EMBEDDING_VERSION = "earprint-dsp-1"
METADATA_EMBEDDING_VERSION = "earprint-meta-2"


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, float(value)))


def _scale(value: float, maximum: float) -> float:
    return _clamp(value / maximum) if maximum else 0.0


def fingerprint_embedding(fingerprint: dict[str, Any]) -> list[float]:
    """Build a compact, deterministic sonic embedding from Earprint DSP features."""
    radar = fingerprint.get("radar", {})
    mfcc = fingerprint.get("timbre_mfcc_mean", [])
    chroma = fingerprint.get("harmonic_chroma_mean", [])

    values = [
        _scale(fingerprint.get("tempo_bpm", 0), 220),
        _scale(fingerprint.get("loudness_rms", 0), 0.18),
        _scale(fingerprint.get("brightness_spectral_centroid", 0), 6000),
        _scale(fingerprint.get("roughness_zero_crossing_rate", 0), 0.2),
        *[_scale(radar.get(key, 0), 100) for key in (
            "energy", "brightness", "roughness", "rhythm", "harmony", "warmth"
        )],
        *[_clamp((float(value) + 300) / 600) for value in mfcc[:13]],
        *[_clamp(float(value)) for value in chroma[:12]],
    ]
    return [round(value, 6) for value in values]


def metadata_embedding(*parts: str, dimensions: int = 35) -> list[float]:
    """Feature-hashed metadata vector where shared words create shared gravity."""
    text = " ".join(part.strip().lower() for part in parts if part)
    tokens = re.findall(r"[a-z0-9]+", text)
    tokens.extend(f"{left}_{right}" for left, right in zip(tokens, tokens[1:]))
    output = [0.0] * dimensions
    for token in tokens:
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        bucket = int.from_bytes(digest[:2], "big") % dimensions
        output[bucket] += 1.0 if "_" not in token else 0.55
    peak = max(output, default=0.0) or 1.0
    return [round(value / peak, 6) for value in output]


def cosine_similarity(left: list[float], right: list[float]) -> float:
    if not left or not right:
        return 0.0
    size = min(len(left), len(right))
    a = left[:size]
    b = right[:size]
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if not norm_a or not norm_b:
        return 0.0
    return dot / (norm_a * norm_b)


def centroid(vectors: list[list[float]]) -> list[float]:
    vectors = [vector for vector in vectors if vector]
    if not vectors:
        return []
    width = min(len(vector) for vector in vectors)
    return [round(mean(vector[index] for vector in vectors), 6) for index in range(width)]


def taste_vector(liked: list[list[float]], disliked: list[list[float]]) -> list[float]:
    liked_center = centroid(liked)
    disliked_center = centroid(disliked)
    if not liked_center:
        return []
    if not disliked_center:
        return liked_center
    width = min(len(liked_center), len(disliked_center))
    return [
        round(_clamp(liked_center[index] + 0.35 * (liked_center[index] - disliked_center[index])), 6)
        for index in range(width)
    ]


def explain_match(item: dict[str, Any], score: float, has_taste: bool) -> str:
    fingerprint = item.get("fingerprint") or {}
    traits = fingerprint.get("traits") or {}
    if traits:
        texture = traits.get("texture", "textured")
        brightness = traits.get("brightness", "balanced")
        tempo = traits.get("tempo", "moving")
        return f"close sonic neighbor · {brightness}, {texture}, {tempo}"
    genre = item.get("genre") or "unknown territory"
    if has_taste:
        return f"taste-adjacent · a {genre} side-step"
    return f"fresh pull · filed under {genre}"
