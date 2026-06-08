import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import earboy from './assets/earboy.png';

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

function formatNumber(value, digits = 2) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—';
  return value.toFixed(digits);
}

function secondsToStamp(seconds) {
  if (typeof seconds !== 'number') return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

function Mascot({ listening }) {
  return (
    <div className={`mascot-shell ${listening ? 'listening' : ''}`} aria-label="Earprint mascot">
      <img src={earboy} alt="Ear Boy" className="earboy" />
      <div className="aura-ring one" />
      <div className="aura-ring two" />
    </div>
  );
}

function ModeToggle({ producerMode, setProducerMode }) {
  return (
    <button
      className={`mode-toggle ${producerMode ? 'on' : ''}`}
      onClick={() => setProducerMode(!producerMode)}
      type="button"
      aria-pressed={producerMode}
    >
      <span className="toggle-copy">
        <b>{producerMode ? 'producer' : 'listener'}</b>
        <small>mode</small>
      </span>
      <span className="switch-track"><span className="switch-dot" /></span>
    </button>
  );
}

function TraitCard({ label, value }) {
  return (
    <div className="trait-card">
      <span>{label}</span>
      <strong>{value || '—'}</strong>
    </div>
  );
}

function FeatureBar({ label, value, max, suffix = '', digits = 2 }) {
  const numeric = typeof value === 'number' ? value : 0;
  const percent = Math.max(0, Math.min(100, (numeric / max) * 100));
  return (
    <div className="feature-bar">
      <div className="feature-row">
        <span>{label}</span>
        <b>{formatNumber(value, digits)}{suffix}</b>
      </div>
      <div className="bar-shell">
        <div className="bar-fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Waveform({ values = [] }) {
  if (!values.length) return null;
  return (
    <div className="waveform" aria-label="Waveform visualization">
      {values.map((value, index) => (
        <span key={index} style={{ height: `${Math.max(5, value * 100)}%` }} />
      ))}
    </div>
  );
}

function Spectrogram({ matrix = [] }) {
  if (!matrix.length) return null;
  const rows = [...matrix].reverse();
  return (
    <div className="spectrogram" aria-label="Mel spectrogram visualization">
      {rows.map((row, rowIndex) => (
        <div className="spec-row" key={rowIndex}>
          {row.map((value, colIndex) => (
            <span key={`${rowIndex}-${colIndex}`} style={{ opacity: 0.16 + value * 0.84 }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Radar({ values = {} }) {
  const axes = [
    ['energy', values.energy || 0],
    ['brightness', values.brightness || 0],
    ['roughness', values.roughness || 0],
    ['rhythm', values.rhythm || 0],
    ['harmony', values.harmony || 0],
    ['warmth', values.warmth || 0],
  ];

  const points = axes.map(([, value], index) => {
    const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
    const radius = 18 + (value / 100) * 64;
    return [100 + Math.cos(angle) * radius, 100 + Math.sin(angle) * radius];
  });
  const polygon = points.map(([x, y]) => `${x},${y}`).join(' ');

  return (
    <div className="radar-wrap">
      <svg viewBox="0 0 200 200" role="img" aria-label="Earprint radar chart">
        <circle cx="100" cy="100" r="82" />
        <circle cx="100" cy="100" r="52" />
        <circle cx="100" cy="100" r="24" />
        {points.map(([x, y], index) => <line key={index} x1="100" y1="100" x2={x} y2={y} />)}
        <polygon points={polygon} />
      </svg>
      <div className="radar-labels">
        {axes.map(([label, value]) => <span key={label}>{label} <b>{Math.round(value)}</b></span>)}
      </div>
    </div>
  );
}

function Timeline({ segments = [] }) {
  if (!segments.length) return null;
  return (
    <div className="timeline">
      {segments.map((segment, index) => (
        <div className="timeline-item" key={index}>
          <div className="timeline-time">{secondsToStamp(segment.start_seconds)}–{secondsToStamp(segment.end_seconds)}</div>
          <strong>{segment.label}</strong>
          <span>energy {formatNumber(segment.energy, 3)} · brightness {formatNumber(segment.brightness, 0)}</span>
        </div>
      ))}
    </div>
  );
}

function SingleResults({ result, producerMode }) {
  const fp = result?.fingerprint;
  if (!fp) return null;

  return (
    <section className="results-panel fade-in">
      <div className="section-heading">
        <p>analysis complete</p>
        <h2>{result.filename}</h2>
      </div>

      <div className="traits-grid">
        <TraitCard label="Tempo" value={fp.traits?.tempo} />
        <TraitCard label="Brightness" value={fp.traits?.brightness} />
        <TraitCard label="Texture" value={fp.traits?.texture} />
        <TraitCard label="Intensity" value={fp.traits?.intensity} />
      </div>

      <div className="visual-grid">
        <div className="glass-card wide-card">
          <div className="card-title"><span>waveform</span><b>shape of the song</b></div>
          <Waveform values={fp.waveform} />
        </div>
        <div className="glass-card wide-card">
          <div className="card-title"><span>spectrogram</span><b>where the frequencies glow</b></div>
          <Spectrogram matrix={fp.spectrogram} />
        </div>
      </div>

      <div className="deep-grid">
        <div className="glass-card">
          <div className="card-title"><span>music dna</span><b>{fp.mood?.label || 'balanced'}</b></div>
          <Radar values={fp.radar} />
          <p className="mood-copy">{fp.mood?.description}</p>
        </div>

        <div className="glass-card">
          <div className="card-title"><span>raw earprint</span><b>DSP features</b></div>
          <FeatureBar label="Duration" value={fp.duration_seconds} max={420} suffix="s" />
          <FeatureBar label="Tempo" value={fp.tempo_bpm} max={220} suffix=" BPM" />
          <FeatureBar label="Loudness" value={fp.loudness_rms} max={0.18} digits={4} />
          <FeatureBar label="Brightness" value={fp.brightness_spectral_centroid} max={6000} />
          <FeatureBar label="Roughness" value={fp.roughness_zero_crossing_rate} max={0.2} digits={4} />
        </div>
      </div>

      <div className="deep-grid">
        <div className="glass-card">
          <div className="card-title"><span>song timeline</span><b>section scan</b></div>
          <Timeline segments={fp.timeline} />
        </div>
        <div className="glass-card">
          <div className="card-title"><span>{producerMode ? 'producer notes' : 'timbre fingerprint'}</span><b>{producerMode ? 'mix clues' : 'MFCC vector'}</b></div>
          {producerMode ? (
            <ul className="notes-list">{fp.producer_notes?.map((note, i) => <li key={i}>{note}</li>)}</ul>
          ) : (
            <p className="vector-line">{fp.timbre_mfcc_mean?.slice(0, 10).map((v) => formatNumber(v, 2)).join(' · ')}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function BatchResults({ batch }) {
  if (!batch?.tracks?.length) return null;
  const summary = batch.summary || {};
  return (
    <section className="results-panel fade-in producer-results">
      <div className="section-heading">
        <p>{batch.mode === 'zip' ? 'zip project scanned' : 'project scanned'}</p>
        <h2>{summary.track_count || batch.tracks.length} tracks listened to</h2>
      </div>

      <div className="deep-grid">
        <div className="glass-card">
          <div className="card-title"><span>album earprint</span><b>average sonic identity</b></div>
          <Radar values={summary.radar} />
          <p className="mood-copy">{summary.producer_take}</p>
        </div>
        <div className="glass-card">
          <div className="card-title"><span>album stats</span><b>batch summary</b></div>
          <FeatureBar label="Average Tempo" value={summary.average_tempo_bpm} max={220} suffix=" BPM" />
          <FeatureBar label="Average Loudness" value={summary.average_loudness_rms} max={0.18} digits={4} />
          <FeatureBar label="Average Brightness" value={summary.average_brightness} max={6000} />
          <FeatureBar label="Average Roughness" value={summary.average_roughness} max={0.2} digits={4} />
        </div>
      </div>

      <div className="track-table glass-card">
        <div className="card-title"><span>tracklist</span><b>individual fingerprints</b></div>
        {batch.tracks.map((track, index) => (
          <div className="track-row" key={`${track.filename}-${index}`}>
            <b>{index + 1}. {track.filename}</b>
            <span>{track.fingerprint?.tempo_bpm} BPM · {track.fingerprint?.traits?.brightness} · {track.fingerprint?.mood?.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function SpotifyResults({ spotify }) {
  if (!spotify) return null;
  return (
    <section className="results-panel fade-in spotify-panel">
      <div className="section-heading">
        <p>spotify playlist intake</p>
        <h2>{spotify.track_count ? `${spotify.track_count} tracks parsed` : 'playlist skeleton ready'}</h2>
      </div>
      <div className="deep-grid">
        <div className="glass-card">
          <div className="card-title"><span>status</span><b>{spotify.status}</b></div>
          <p className="mood-copy">{spotify.message}</p>
          <p className="tiny-copy">{spotify.next_step}</p>
        </div>
        <div className="glass-card">
          <div className="card-title"><span>metadata analytics</span><b>{spotify.analytics?.probable_vibe}</b></div>
          <TraitCard label="Artists detected" value={spotify.analytics?.artists_detected?.toString()} />
          <TraitCard label="Title words" value={spotify.analytics?.title_word_count?.toString()} />
        </div>
      </div>
      {!!spotify.tracks?.length && (
        <div className="track-table glass-card">
          <div className="card-title"><span>parsed tracks</span><b>preview</b></div>
          {spotify.tracks.slice(0, 20).map((track, index) => (
            <div className="track-row" key={`${track.artist}-${track.title}-${index}`}>
              <b>{track.title}</b>
              <span>{track.artist}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function App() {
  const [producerMode, setProducerMode] = useState(false);
  const [file, setFile] = useState(null);
  const [batchFiles, setBatchFiles] = useState([]);
  const [zipFile, setZipFile] = useState(null);
  const [spotifyLink, setSpotifyLink] = useState('');
  const [pastedTracks, setPastedTracks] = useState('');
  const [result, setResult] = useState(null);
  const [batchResult, setBatchResult] = useState(null);
  const [spotifyResult, setSpotifyResult] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  const isLoading = status === 'loading';
  const appClass = useMemo(() => `page ${producerMode ? 'producer-mode' : 'listener-mode'}`, [producerMode]);

  function clearResults() {
    setResult(null);
    setBatchResult(null);
    setSpotifyResult(null);
  }

  async function postForm(endpoint, formData) {
    setStatus('loading');
    setError('');
    try {
      const response = await fetch(`${API_URL}${endpoint}`, { method: 'POST', body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Analysis failed.');
      setStatus('done');
      return data;
    } catch (err) {
      setError(err.message || 'Something went wrong.');
      setStatus('idle');
      return null;
    }
  }

  async function handleAnalyze() {
    if (!file) {
      setError('Pick an audio file first. Earprint cannot listen to air yet.');
      return;
    }
    clearResults();
    const formData = new FormData();
    formData.append('file', file);
    const data = await postForm('/analyze', formData);
    if (data) setResult(data);
  }

  async function handleBatchAnalyze() {
    if (!batchFiles.length) {
      setError('Pick a folder or multiple audio files first.');
      return;
    }
    clearResults();
    const formData = new FormData();
    batchFiles.forEach((item) => formData.append('files', item));
    const data = await postForm('/analyze-batch', formData);
    if (data) setBatchResult(data);
  }

  async function handleZipAnalyze() {
    if (!zipFile) {
      setError('Choose a zip file first.');
      return;
    }
    clearResults();
    const formData = new FormData();
    formData.append('file', zipFile);
    const data = await postForm('/analyze-zip', formData);
    if (data) setBatchResult(data);
  }

  async function handleSpotifyAnalyze() {
    if (!spotifyLink.trim()) {
      setError('Paste a Spotify playlist link first.');
      return;
    }
    clearResults();
    const formData = new FormData();
    formData.append('link', spotifyLink.trim());
    formData.append('pasted_tracks', pastedTracks);
    const data = await postForm('/spotify-playlist', formData);
    if (data) setSpotifyResult(data);
  }

  return (
    <main className={appClass}>
      <ModeToggle producerMode={producerMode} setProducerMode={setProducerMode} />

      <section className="hero-card">
        <Mascot listening={isLoading} />
        <div className="title-block">
          <p className="eyebrow">v0.2 prototype</p>
          <h1>Earprint</h1>
          <p className="placeholder-copy"></p>
        </div>

        <div className="mode-pill">{producerMode ? 'producer mode: albums, zips, folders, mix clues' : 'listener mode: one song, one earprint'}</div>

        <div className="upload-box primary-upload">
          <input
            id="audio-upload"
            type="file"
            accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <label htmlFor="audio-upload">{file ? file.name : 'choose a song'}</label>
          <button onClick={handleAnalyze} disabled={isLoading}>{isLoading ? 'listening...' : 'analyze'}</button>
        </div>

        {producerMode && (
          <div className="producer-dock">
            <div className="dock-card">
              <h3>album / EP folder</h3>
              <p>Upload multiple tracks or select a whole folder. Ear Boy averages the project identity.</p>
              <input
                id="folder-upload"
                type="file"
                accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac"
                multiple
                webkitdirectory="true"
                directory="true"
                onChange={(event) => setBatchFiles(Array.from(event.target.files || []))}
              />
              <label htmlFor="folder-upload">{batchFiles.length ? `${batchFiles.length} files selected` : 'choose folder'}</label>
              <button onClick={handleBatchAnalyze} disabled={isLoading}>scan folder</button>
            </div>

            <div className="dock-card">
              <h3>zip upload</h3>
              <p>Drop an album zip. Useful for projects exported from your DAW or folders from your PC.</p>
              <input
                id="zip-upload"
                type="file"
                accept=".zip,application/zip"
                onChange={(event) => setZipFile(event.target.files?.[0] || null)}
              />
              <label htmlFor="zip-upload">{zipFile ? zipFile.name : 'choose zip'}</label>
              <button onClick={handleZipAnalyze} disabled={isLoading}>scan zip</button>
            </div>
          </div>
        )}

        <div className="spotify-card">
          <div>
            <h3>Spotify playlist analysis</h3>
            <p>Paste a playlist link now. Later we wire real Spotify API fetching; for v0.2 you can also paste tracks as Artist - Title.</p>
          </div>
          <input
            className="text-input"
            value={spotifyLink}
            placeholder="https://open.spotify.com/playlist/..."
            onChange={(event) => setSpotifyLink(event.target.value)}
          />
          <textarea
            value={pastedTracks}
            placeholder={'Optional tracklist for now:\nMohammed Abdo - Al Amaken\nSweet Trip - Dsco'}
            onChange={(event) => setPastedTracks(event.target.value)}
          />
          <button onClick={handleSpotifyAnalyze} disabled={isLoading}>analyze playlist</button>
        </div>

        {error && <p className="error-message">{error}</p>}
      </section>

      <SingleResults result={result} producerMode={producerMode} />
      <BatchResults batch={batchResult} />
      <SpotifyResults spotify={spotifyResult} />
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
