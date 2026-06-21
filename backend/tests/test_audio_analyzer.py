from __future__ import annotations

import math
import struct
import tempfile
import unittest
import wave
from pathlib import Path

from audio_analyzer import analyze_audio_file


def _write_wav(path: Path, seconds: float, amplitude: int = 9000) -> None:
    sample_rate = 22050
    frame_count = max(1, int(sample_rate * seconds))
    with wave.open(str(path), "w") as output:
        output.setparams((1, 2, sample_rate, frame_count, "NONE", "not compressed"))
        frames = b"".join(
            struct.pack("<h", int(amplitude * math.sin(2 * math.pi * 220 * index / sample_rate)))
            for index in range(frame_count)
        )
        output.writeframes(frames)


class AudioAnalyzerTests(unittest.TestCase):
    def test_short_clip_returns_warnings_instead_of_padding_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "short.wav"
            _write_wav(path, 0.2)
            result = analyze_audio_file(str(path))
            self.assertTrue(result["warnings"])
            self.assertEqual(len(result["timbre_mfcc_mean"]), 13)
            self.assertEqual(len(result["spectrogram"]), 32)

    def test_silent_audio_returns_partial_fingerprint(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "silence.wav"
            _write_wav(path, 1.0, amplitude=0)
            result = analyze_audio_file(str(path))
            self.assertTrue(any("silent" in warning for warning in result["warnings"]))
            self.assertEqual(result["loudness_rms"], 0)

    def test_tiny_clip_gets_friendly_error(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "tiny.wav"
            _write_wav(path, 0.02)
            with self.assertRaisesRegex(ValueError, "too short"):
                analyze_audio_file(str(path))


if __name__ == "__main__":
    unittest.main()
