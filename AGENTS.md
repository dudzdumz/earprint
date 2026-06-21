# Earprint v0.3.1 — Codex Handoff

## Read this first

You are helping develop **Earprint**, a FastAPI + React music-analysis and discovery web app built around the mascot **Ear Boy**.

The active branch is:

```text
experimental/v0.3.1
```

`main` remains the stable Earprint v0.2 snapshot. Do not merge into or overwrite `main` unless the user explicitly asks.

This branch is the source of truth for the experimental build. The previous Mac workspace contained a separate `earprint-lab` directory, but all publishable v0.3.1 source has now been copied and committed here.

## Product identity

Earprint is a personal music-production and discovery tool. It should feel expressive, playful, tactile, polished, musical, and slightly strange—not like a generic SaaS dashboard.

The established visual identity is:

- Magenta Listener Mode
- Neon-orange Producer Mode
- Ear Boy as the central mascot
- Waveform, spectrogram, glow, pulse, record, and listening imagery
- Large expressive typography
- Physical interactions rather than sterile cards and filters

Preserve the user's frontend formatting and polish. Inspect the existing UI before making visual changes.

## Product philosophy

AI and machine learning should enhance taste and artistry, not replace them.

Good directions:

- Content-based similarity
- Taste profiling from user choices
- Album and playlist analysis
- Mood, texture, genre, tempo, energy, and timbral descriptions
- Producer-focused comparisons
- Explaining why music feels adjacent

Avoid:

- Pretending fake-precise heuristics are objective truth
- Automating away the pleasure of discovery
- Turning the record store into an optimized recommendation feed
- Reducing the UI to a generic grid of cards

The key principle for discovery is:

> The taste algorithm should quietly stock the store. It should never become the store.

## Current v0.3.1 experience

The app now has four main areas:

1. **Listen**
   - Upload and analyze a track.
   - Producer Mode enables project/folder analysis.
   - Uploaded audio is removed after analysis.

2. **Record Store**
   - Six physical wooden crates.
   - Sleeves overlap and flip forward/backward.
   - The user pulls an album because the cover attracts them.
   - Pulling resolves real artwork and preview tracks when possible.

3. **Turntable**
   - Albums placed in the vinyl bag can be carried into a listening booth.
   - The room has a platter, vinyl record, tonearm, and representative preview grooves.
   - The first-spin experience intentionally avoids recommendation scores.

4. **Ear Boy Remembers**
   - Local taste feedback and analyzed-track fingerprints.
   - Lightweight recommendations based on stored vectors.

## The Shushinga Megamix

The personal founding corpus is:

```text
backend/seeds/shushinga_megamix.csv
```

It contains 3,983 playlist rows from the user's personal playlist, **The Shushinga Megamix**.

At import time `backend/shushinga_catalog.py`:

- Deduplicates tracks by Spotify track ID
- Groups tracks by artist and album
- Creates stable album IDs
- Measures affinity from:
  - Unique tracks from an album
  - Repeated playlist appearances
  - Low-popularity/deep-cut weight
- Builds album profiles from:
  - Genres
  - Release era
  - Energy
  - Valence
  - Instrumentalness
  - Popularity
- Produces session-specific shuffled shelves

Current catalog profile:

- Roughly 1,019 artist/album combinations
- Roughly 243 deep-cut albums
- 28 albums represented by at least eight unique tracks

Current shelves:

- Shushinga Essentials
- Played Past Track Three
- Buried in the Megamix
- Beautiful Left Turns
- After Midnight
- Maximum Texture

Do not silently discard or regenerate this CSV. It is user-provided personal taste data and part of the v0.3.1 product design.

## Album enrichment

`backend/discovery.py` resolves playable pressings lazily.

Flow:

1. The Shushinga catalog decides which albums belong in the store.
2. When an album reaches the front or is pulled, Earprint searches Apple's public music catalog.
3. A fuzzy artist/album match supplies:
   - High-resolution artwork
   - Up to five preview tracks
   - Store and copyright metadata
4. If no match exists, the generated Earprint sleeve remains usable.

Do not revert this to track-first search. The store is album-first.

Known limitation: Apple sometimes resolves a different edition, remaster, or deluxe release.

## Audio analysis

`backend/audio_analyzer.py` contains the DSP analysis.

Current output includes:

- Duration
- Tempo
- RMS loudness
- Spectral centroid/brightness
- Zero-crossing roughness
- Chroma
- MFCC timbre vector
- Radar traits
- Mood and producer notes
- Waveform
- Mel spectrogram
- Timeline/section scan
- Spectral balance by frequency region
- Peak, crest factor, and RMS range
- Estimated key with coarse confidence
- Friendly analysis warnings

Short, silent, malformed, and partially decoded files were a known failure point. v0.3.1 pads short signals safely, validates decoded audio, repairs non-finite samples, and returns warnings or friendly errors rather than exposing NumPy/librosa internals.

Important behavior:

- Clips shorter than 0.1 seconds are rejected.
- Very short clips produce warnings.
- Silent clips produce partial fingerprints.
- One fragile feature should not kill the entire analysis.

Preserve and extend these safeguards when adding new features.

## Lightweight ML and taste memory

`backend/ml_engine.py` builds a transparent 35-dimensional vector from:

- Tempo
- Loudness
- Brightness
- Roughness
- Radar values
- 13 MFCC means
- 12 chroma means

It currently uses cosine similarity and taste centroids. This is intentionally lightweight enough for the user's Intel Mac.

This is not yet CLAP, OpenL3, or another pretrained neural music embedding. If adding one:

- Keep the DSP vector as a fallback
- Do not make the app impossible to run on an Intel Mac
- Pin dependency versions carefully
- Prefer optional/background model loading
- Document model size, download behavior, and fallback behavior

`backend/memory_store.py` persists local state to:

```text
data/earboy_memory.json
```

That file is gitignored. Do not commit personal runtime memory.

The frontend vinyl bag is stored in browser `localStorage` under:

```text
earprint-vinyl-bag
```

It is also intentionally machine-local right now.

## Important backend routes

Defined in `backend/main.py`:

- `GET /health`
- `GET /experience`
- `GET /memory`
- `GET /store`
- `GET /albums/{album_id}`
- `GET /crate` — compatibility route for the early Lab frontend
- `POST /crate/feedback`
- `GET /recommendations`
- `POST /analyze`
- `POST /analyze-batch`
- `POST /analyze-zip`

Heavy audio analysis is run through `asyncio.to_thread`, but a production release will eventually need a real background-job system with progress.

## Frontend structure

The frontend is intentionally compact and currently lives mostly in:

```text
frontend/src/main.jsx
frontend/src/styles.css
```

Main React components:

- `Mascot`
- `ModeToggle`
- `Nav`
- `Sleeve`
- `VinylBag`
- `CrateShelf`
- `PulledAlbum`
- `RecordStore`
- `TurntableRoom`
- `Radar`
- `Waveform`
- `Spectrogram`
- `Timeline`
- `AnalysisResult`
- `ListenLab`
- `MemoryRoom`

This file is now large. Future work may split it into focused components, but do so incrementally and preserve behavior. Do not perform a broad frontend rewrite merely for architectural purity.

## Physicality requirements

The record-store concept is central, not decoration.

Preserve these behaviors:

- Multiple crates rather than a single recommendation carousel
- Partially visible adjacent sleeves
- Forward/backward flipping
- Pulling an album out of a crate
- Enlarged sleeve and liner-note view
- Album movement into a limited-capacity vinyl bag
- Carrying the bag into a separate room
- Record placed on a platter
- Tonearm/needle interaction
- Representative album previews rather than one random song

The bag currently holds eight albums. The limit is intentional: choosing what to carry is part of the record-shopping experience.

## Current known issues and next priorities

Recommended order:

1. **MusicBrainz release-group normalization**
   - Normalize deluxe editions, remasters, compilations, and repeated album concepts.
   - Use MusicBrainz release groups as album identity.
   - Use Cover Art Archive for front/back/booklet/media imagery.
   - Keep Apple only as a preview source.

2. **Cross-device state**
   - The Mac and PC currently share source through Git but not Ear Boy memory or the vinyl bag.
   - Prefer an explicit export/import format or a local SQLite database.
   - Do not commit personal memory directly to Git.

3. **Spotify integration**
   - The Shushinga CSV importer should become the prototype for user playlist ingestion.
   - Future users should be able to authorize Spotify and create their own founding crates.
   - Document any required environment variables.
   - Never commit credentials.

4. **Record-store depth**
   - Crates by label, country, decade, scene, mood, and obscurity.
   - A “dust level” control from familiar to basement-find.
   - Mystery crates that hide metadata until the first spin.
   - Remember crate position and revisited albums.

5. **Analysis depth**
   - LUFS and true peak
   - Stereo width and phase correlation
   - Beat confidence and tempo stability
   - Onset/transient density
   - Repetition vs. variation
   - Better section-change detection
   - Vocal/instrumental likelihood
   - Full album/project result presentation rather than displaying only the first batch track

6. **Producer Mode**
   - Compare mixes against the user's own catalog
   - Project sequencing analysis
   - Catalog evolution over time
   - Relative, musical language rather than fake mastering verdicts

## Development rules

- Inspect relevant files before changing code.
- Preserve user changes and current style.
- Prefer focused patches over large rewrites.
- Keep existing features unless explicitly asked to remove them.
- Wire features end-to-end where practical.
- State reasonable assumptions briefly.
- Use Pydantic models for structured request/response data where appropriate.
- Validate uploads, decoded samples, and external API data.
- Avoid blocking FastAPI's event loop with heavy analysis.
- Keep dependency versions pinned.
- Do not add a large UI framework without explicit approval.
- Include clear loading, error, empty, and offline states.
- Keep controls keyboard-safe and accessible where practical.
- Never commit `.env`, API keys, uploaded audio, `node_modules`, virtual environments, build output, `data/earboy_memory.json`, or browser-local state.

## Running the app

### Windows PowerShell

Backend:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

Frontend in a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

### macOS/Linux

Backend:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

## Verification

Backend:

```bash
cd backend
python -m unittest discover -s tests -v
```

Frontend:

```bash
cd frontend
npm run build
```

Current expected result:

- 9 backend tests pass
- Vite production build succeeds

Also manually verify:

- Record-store crates render and flip
- Pulling a sleeve resolves artwork without blocking the UI
- An album can enter the vinyl bag
- The same album appears in the turntable room
- A preview can start and the tonearm/platter animate
- Short and silent audio produce warnings rather than empty-axis errors
- Producer Mode retains its orange theme

## Git workflow

Before working on the PC:

```bash
git fetch origin
git switch experimental/v0.3.1
git pull
```

Before switching computers:

```bash
git status
git add <intentional files>
git commit -m "Describe the change"
git push
```

Do not commit directly to `main` during experimental work.

## How to report completed work

Summarize:

1. What changed
2. Files changed
3. How to run and test
4. Caveats or recommended next step

Treat Earprint with both technical seriousness and artistic respect. It is a real application, but it is also a personal creative object.
