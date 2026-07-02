# Earprint v0.3.3 Experimental

The album-first Earprint experiment, built separately from the untouched v0.2 checkout.

## v0.3.3

- A Three.js / React Three Fiber record-store room with real 3D shelf bays and sleeve objects
- Purple/magenta store furniture that stays closer to Earprint's core visual identity
- Refreshable store stock with a charming special-order flow: ask Ear Boy to order a missing record, then refresh
- Search that points the room toward a shelf instead of becoming a generic results page
- Spotify, Bandcamp, and Apple Music external listen links for pulled/spun records
- Push intensity gauge: a speedometer-like radar you set before teaching Ear Boy how strongly a record matters
- Optional Genius metadata context through `GENIUS_ACCESS_TOKEN`; lyrics stay on Genius and are not stored or reproduced
- A larger "Inside Ear Boy's Head" taste read with texture words, contradictions, personal patterns, and "because you like..." explanations
- One founding **Shushinga Megamix** row plus five MusicBrainz-powered discovery rows
- Cover Art Archive front, back, booklet, tray, and media imagery where available
- Background artwork hydration so visible covers do not wait for selection
- An eight-record animated vinyl bag that represents curiosity, not automatic approval
- A tactile turntable room with drag-and-drop records, album-art labels, movable tonearm, and procedural needle crackle
- Deliberate “push into Ear Boy’s ears” and “not for me” taste signals
- Editable taste influences, musical insights, recommendation paths, and memory history
- Shared-language metadata embeddings so genre/era connections have meaningful gravity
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
5. Supplies one founding row while Ear Boy stocks the rest of the shop from external album discovery.

The original CSV is retained so the same importer can later accept users' Spotify playlist exports or Spotify API data.

## Discovery, artwork, and previews

MusicBrainz release groups provide album identity for discovery stock. Cover Art Archive provides real sleeve and pressing imagery when available. Apple remains a preview source rather than the authority deciding what belongs in the shop.

When an album is pulled, Earprint can add:

- High-resolution album artwork
- Back covers and pressing/media images
- Up to five representative 30-second previews
- Store/copyright metadata

External catalog responses are cached locally in `data/discovery_catalog.json`. Generated Earprint sleeves remain the fallback for missing artwork or offline use.

## Optional metadata integrations

Genius is optional. If you want Earprint to fetch Genius page metadata, set:

```text
GENIUS_ACCESS_TOKEN
```

Without that variable, Earprint still runs normally and shows a Genius search link.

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
- MusicBrainz and Cover Art Archive are public, rate-limited services. The first uncached restock can take several seconds.
- Apple does not have previews for every album, and catalog matching can occasionally choose a different edition.
- Three.js makes the frontend bundle larger than the earlier flat React prototype.
- The lightweight DSP embedding is transparent and Intel-Mac friendly, but it is not yet a pretrained CLAP/OpenL3 music embedding.
- Existing Shushinga rows still use their imported album grouping; full migration of every founding album to MusicBrainz release-group identity remains future work.
