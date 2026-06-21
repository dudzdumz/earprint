# Earprint v0.3.1 Experimental

The album-first Earprint experiment, built separately from the untouched v0.2 checkout.

## v0.3.1

- A physical record store with six wooden crates and sleeve-by-sleeve browsing
- 1,019 albums derived from the 3,983-row **Shushinga Megamix** founding playlist
- Session-specific crate ordering, so visits do not repeat the same sequence
- Shushinga Essentials, Played Past Track Three, Buried in the Megamix, Beautiful Left Turns, After Midnight, and Maximum Texture shelves
- Album-first discovery with real artwork resolved when a sleeve reaches the front
- An eight-record animated vinyl bag
- A separate turntable room with platter, tonearm, and up to five representative preview grooves
- Local Ear Boy memory for kept albums and analyzed tracks
- Hardened short, silent, malformed, and partially decoded audio handling
- Restored waveform, spectrogram, timeline, traits, radar, timbre, producer notes, and project analysis
- New spectral balance, crest factor, RMS range, and estimated-key output
- Uploaded audio is deleted after analysis

## Run on macOS

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Frontend, in a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Run on Windows

Backend in PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

Frontend:

```powershell
cd frontend
npm install
npm run dev
```

## Shushinga import

The founding CSV lives at `backend/seeds/shushinga_megamix.csv`.

At startup Earprint:

1. Deduplicates tracks using Spotify track IDs.
2. Groups tracks by artist and album.
3. Measures album affinity from unique-track coverage, repeat appearances, and deep-cut weight.
4. Builds album-level taste metadata from genres, energy, valence, instrumentalness, release era, and popularity.
5. Generates differently shuffled store shelves for every visit.

The original CSV is retained so the same importer can later accept users' Spotify playlist exports or Spotify API data.

## Artwork and previews

Crates are usable offline with generated sleeve treatments. When an album reaches the front or is pulled, the backend attempts an exact album match through Apple's public Search API. A successful match supplies:

- High-resolution album artwork
- Up to five representative 30-second previews
- Store/copyright metadata

The Shushinga CSV remains the authority for whether an album belongs in the store. Apple supplies a playable pressing when available.

## Tests

```bash
cd backend
python -m unittest discover -s tests -v

cd ../frontend
npm run build
```

The backend tests cover embeddings, taste memory, very short audio, silent audio, and friendly rejection of unusably tiny clips.

## Current caveats

- This is still a single-person local build. Ear Boy memory and the vinyl bag are not synchronized between Mac and PC.
- Apple does not have previews for every Shushinga album, and catalog matching can occasionally choose a different edition.
- The lightweight DSP embedding is transparent and Intel-Mac friendly, but it is not yet a pretrained CLAP/OpenL3 music embedding.
- The CSV contains edition/remaster variation and compound artist names. v0.3.2 should add MusicBrainz release-group normalization.
