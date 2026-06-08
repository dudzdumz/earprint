# Earprint

Earprint is a playful AI/audio-analysis web app built around Ear Boy. Upload music and generate a first-pass sonic fingerprint using real audio features from librosa.

## v0.2 features

- Magenta listener mode with Ear Boy pulse animation
- Neon orange Producer Mode toggle
- Single-track audio analysis
- Waveform visualization
- Mel spectrogram visualization
- Radar-style music DNA chart
- Timeline section scan
- Producer notes based on audio traits
- Batch/folder upload skeleton for albums and EPs
- ZIP album upload skeleton
- Spotify playlist intake skeleton

Spotify playlist links are accepted by the app, but real playlist fetching requires Spotify Web API credentials later. For now, you can paste tracks as `Artist - Title` into the optional textbox to test the metadata-analysis skeleton.

## Run backend

```bash
cd backend
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

On macOS/Linux, use `python3` and `source .venv/bin/activate` instead.

## Run frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.
