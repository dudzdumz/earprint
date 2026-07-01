from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

from memory_store import EarBoyMemory
from ml_engine import cosine_similarity, fingerprint_embedding, metadata_embedding, taste_vector


class EmbeddingTests(unittest.TestCase):
    def test_fingerprint_embedding_has_stable_width(self) -> None:
        fingerprint = {
            "tempo_bpm": 120,
            "loudness_rms": 0.08,
            "brightness_spectral_centroid": 2500,
            "roughness_zero_crossing_rate": 0.05,
            "radar": {key: 50 for key in ("energy", "brightness", "roughness", "rhythm", "harmony", "warmth")},
            "timbre_mfcc_mean": [0] * 13,
            "harmonic_chroma_mean": [0.5] * 12,
        }
        vector = fingerprint_embedding(fingerprint)
        self.assertEqual(len(vector), 35)
        self.assertTrue(all(0 <= value <= 1 for value in vector))

    def test_similarity_and_taste_direction(self) -> None:
        bright = [1.0, 0.8, 0.2]
        nearby = [0.9, 0.7, 0.2]
        opposite = [0.1, 0.2, 1.0]
        self.assertGreater(cosine_similarity(bright, nearby), cosine_similarity(bright, opposite))
        learned = taste_vector([bright, nearby], [opposite])
        self.assertGreater(learned[0], learned[2])

    def test_metadata_embedding_rewards_shared_language(self) -> None:
        ambient = metadata_embedding("Alice", "Night Field", "ambient drone")
        nearby = metadata_embedding("Bob", "Quiet Static", "ambient drone")
        distant = metadata_embedding("Carol", "Fast Teeth", "hardcore punk")
        self.assertGreater(cosine_similarity(ambient, nearby), cosine_similarity(ambient, distant))

    def test_memory_persists_feedback(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            memory = EarBoyMemory(Path(directory) / "memory.json")
            item = {"id": "record-1", "genre": "ambient", "embedding": [0.2, 0.8]}
            summary = memory.record_feedback(item, "push")
            self.assertEqual(summary["kept"], 1)
            self.assertEqual(summary["pushed"], 1)
            self.assertEqual(summary["favorite_genres"], ["ambient"])
            summary = memory.record_feedback(item, "spin")
            self.assertEqual(summary["pushed"], 1)
            self.assertEqual(summary["spun"], 1)
            summary = memory.forget_feedback("record-1")
            self.assertEqual(summary["pushed"], 0)


if __name__ == "__main__":
    unittest.main()
