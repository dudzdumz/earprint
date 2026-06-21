import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import earboy from './assets/earboy.png';

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

function api(path, options) {
  return fetch(`${API_URL}${path}`, options).then(async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Ear Boy lost the signal.');
    return data;
  });
}

function formatNumber(value, digits = 2) {
  return typeof value === 'number' && !Number.isNaN(value) ? value.toFixed(digits) : '—';
}

function secondsToStamp(seconds) {
  const value = Number(seconds) || 0;
  return `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, '0')}`;
}

function Mascot({ listening, small = false }) {
  return (
    <div className={`mascot-shell ${listening ? 'listening' : ''} ${small ? 'small' : ''}`}>
      <img src={earboy} alt="Ear Boy" className="earboy" />
      <i className="aura-ring one" /><i className="aura-ring two" />
    </div>
  );
}

function ModeToggle({ producerMode, setProducerMode }) {
  return (
    <button className={`mode-toggle ${producerMode ? 'on' : ''}`} onClick={() => setProducerMode(!producerMode)} aria-pressed={producerMode}>
      <span><b>{producerMode ? 'producer' : 'listener'}</b><small>mode</small></span>
      <i><em /></i>
    </button>
  );
}

function Nav({ view, setView, bagCount }) {
  const items = [
    ['listen', 'listen'],
    ['store', 'record store'],
    ['turntable', `turntable${bagCount ? ` · ${bagCount}` : ''}`],
    ['memory', 'ear boy remembers'],
  ];
  return (
    <nav className="lab-nav" aria-label="Earprint Lab">
      {items.map(([id, label]) => (
        <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>{label}</button>
      ))}
    </nav>
  );
}

function Sleeve({ record, active = false, compact = false }) {
  const palette = record?.palette || ['#ff2f92', '#4b0035', '#ffd5e9'];
  const style = {
    '--cover-a': palette[0],
    '--cover-b': palette[1],
    '--cover-c': palette[2],
    backgroundImage: record?.artwork_url ? `url("${record.artwork_url}")` : undefined,
  };
  return (
    <div className={`sleeve-stack ${active ? 'active' : ''} ${compact ? 'compact' : ''}`}>
      <div className="vinyl"><span /></div>
      <div className={`sleeve pattern-${record?.pattern || 'rings'} ${record?.artwork_url ? 'has-art' : ''}`} style={style}>
        {!record?.artwork_url && (
          <>
            <div className="cover-mark" />
            <div className="cover-type"><b>{record?.title}</b><span>{record?.artist}</span></div>
          </>
        )}
      </div>
    </div>
  );
}

function VinylBag({ albums, onOpen }) {
  return (
    <button className={`vinyl-bag ${albums.length ? 'loaded' : ''}`} onClick={onOpen} aria-label={`Open vinyl bag with ${albums.length} albums`}>
      <span className="bag-handle" />
      <span className="bag-body"><b>EARPRINT</b><small>{albums.length}/8 records</small></span>
      <span className="bag-records">
        {albums.slice(-4).map((album, index) => <i key={album.id} style={{ '--bag-index': index, '--bag-color': album.palette?.[0] || '#ff3b9d' }} />)}
      </span>
    </button>
  );
}

function CrateShelf({ shelf, resolveAlbum, onPull }) {
  const [index, setIndex] = useState(0);
  const albums = shelf.albums || [];
  const current = albums[index];

  useEffect(() => {
    if (current) resolveAlbum(current);
  }, [current?.id, index, albums, resolveAlbum]);

  function move(direction) {
    setIndex((value) => (value + direction + albums.length) % albums.length);
  }

  return (
    <article className="physical-crate">
      <header>
        <div><span>{shelf.divider}</span><h2>{shelf.title}</h2><p>{shelf.subtitle}</p></div>
        <div className="crate-counter">{index + 1}/{albums.length}</div>
      </header>
      <div className="crate-lip">
        <button className="flip-arrow left" onClick={() => move(-1)} aria-label={`Previous album in ${shelf.title}`}>‹</button>
        <div className="crate-sleeves">
          {[-3, -2, -1, 0, 1, 2, 3].map((offset) => {
            const albumIndex = (index + offset + albums.length) % albums.length;
            const album = albums[albumIndex];
            return (
              <button
                key={`${album?.id}-${offset}`}
                className={`crate-sleeve ${offset === 0 ? 'front' : ''}`}
                style={{ '--offset': offset }}
                onClick={() => offset === 0 ? onPull(album) : setIndex(albumIndex)}
                aria-label={offset === 0 ? `Pull ${album?.title} by ${album?.artist}` : `Flip to ${album?.title}`}
              >
                <Sleeve record={album} compact />
              </button>
            );
          })}
        </div>
        <button className="flip-arrow right" onClick={() => move(1)} aria-label={`Next album in ${shelf.title}`}>›</button>
        <div className="wood-grain"><span>{shelf.divider}</span></div>
      </div>
      {current && <p className="now-facing"><b>{current.title}</b> · {current.artist}</p>}
    </article>
  );
}

function PulledAlbum({ album, loading, inBag, onClose, onBag }) {
  if (!album) return null;
  return (
    <div className="pull-backdrop" onClick={onClose}>
      <section className="pulled-album" onClick={(event) => event.stopPropagation()}>
        <button className="close-pull" onClick={onClose}>put back ×</button>
        <div className="pulled-sleeve"><Sleeve record={album} active /></div>
        <div className="liner-notes">
          <p className="eyebrow">pulled from {album.source}</p>
          <h2>{album.title}</h2>
          <h3>{album.artist}</h3>
          <p>{album.year || 'year unknown'} · {album.genre} · {album.track_count_in_megamix} tracks in the Megamix</p>
          <blockquote>{album.staff_note}</blockquote>
          <div className="album-tags">{album.genres?.map((genre) => <span key={genre}>{genre}</span>)}</div>
          {loading && <p className="catalog-search">Ear Boy is checking the sleeve and finding a playable pressing…</p>}
          {!loading && album.catalog_status === 'not_found' && <p className="catalog-search">No preview pressing found. The sleeve can still come home.</p>}
          <button className={`bag-it ${inBag ? 'already-bagged' : ''}`} onClick={() => onBag(album)} disabled={inBag}>
            {inBag ? 'already in your vinyl bag' : 'slide into vinyl bag'}
          </button>
        </div>
      </section>
    </div>
  );
}

function RecordStore({ bag, setBag, setView, setMemory }) {
  const [store, setStore] = useState(null);
  const [selected, setSelected] = useState(null);
  const resolvedRef = useRef({});
  const inFlightRef = useRef({});
  const [resolving, setResolving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/store').then((data) => { setStore(data); setMemory(data.memory); }).catch((err) => setError(err.message));
  }, [setMemory]);

  const resolveAlbum = useCallback(async (album) => {
    if (!album) return album;
    if (resolvedRef.current[album.id]) return resolvedRef.current[album.id];
    if (inFlightRef.current[album.id]) return inFlightRef.current[album.id];
    const request = api(`/albums/${album.id}`).then((data) => {
      resolvedRef.current[album.id] = data.album;
      setStore((current) => current ? ({
        ...current,
        shelves: current.shelves.map((shelf) => ({
          ...shelf,
          albums: shelf.albums.map((item) => item.id === album.id ? data.album : item),
        })),
      }) : current);
      return data.album;
    }).catch(() => album).finally(() => {
      delete inFlightRef.current[album.id];
    });
    inFlightRef.current[album.id] = request;
    return request;
  }, []);

  async function pull(album) {
    setSelected(resolvedRef.current[album.id] || album);
    setResolving(true);
    const detailed = await resolveAlbum(album);
    setSelected(detailed);
    setResolving(false);
  }

  function addToBag(album) {
    if (bag.some((item) => item.id === album.id) || bag.length >= 8) return;
    setBag([...bag, album]);
    api('/crate/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction: 'keep', item: album }),
    }).then((data) => setMemory(data.memory)).catch(() => {});
  }

  return (
    <section className="record-store">
      <header className="store-marquee">
        <div><p className="eyebrow">earprint v0.3.1 · founding collection</p><h1>Ear Boy’s Back Room</h1><p>Flip slowly. Pull a sleeve because it speaks first. Metadata can wait.</p></div>
        <Mascot small />
      </header>
      {store && <div className="store-stats"><span>{store.profile.album_count} albums from the Megamix</span><span>{store.profile.deep_cut_count} dusty finds</span><span>{store.profile.full_album_count} whole-record favorites</span></div>}
      {error && <p className="error-message">{error}</p>}
      {!store && !error && <div className="crate-loading"><Mascot listening small /><b>Unlocking the back room…</b></div>}
      <div className="store-floor">
        {store?.shelves.map((shelf) => <CrateShelf key={shelf.id} shelf={shelf} resolveAlbum={resolveAlbum} onPull={pull} />)}
      </div>
      <VinylBag albums={bag} onOpen={() => setView('turntable')} />
      <PulledAlbum
        album={selected}
        loading={resolving}
        inBag={selected && bag.some((item) => item.id === selected.id)}
        onClose={() => setSelected(null)}
        onBag={addToBag}
      />
    </section>
  );
}

function TurntableRoom({ bag, setBag }) {
  const [selectedId, setSelectedId] = useState(bag[0]?.id || '');
  const [playing, setPlaying] = useState(null);
  const audioRef = useRef(null);
  const selected = bag.find((album) => album.id === selectedId) || bag[0];

  useEffect(() => {
    if (!selectedId && bag[0]) setSelectedId(bag[0].id);
  }, [bag, selectedId]);

  function spin(track) {
    audioRef.current?.pause();
    const player = new Audio(track.preview_url);
    player.onended = () => setPlaying(null);
    audioRef.current = player;
    setPlaying(track);
    player.play().catch(() => {});
  }

  function removeSelected() {
    if (!selected) return;
    setBag(bag.filter((album) => album.id !== selected.id));
    setSelectedId('');
    setPlaying(null);
    audioRef.current?.pause();
  }

  useEffect(() => () => audioRef.current?.pause(), []);

  if (!bag.length) {
    return <section className="empty-turntable"><Mascot small /><p className="eyebrow">turntable room</p><h1>Your bag is light.</h1><p>Pull a few records from the store first. Half the magic is carrying them here.</p></section>;
  }

  return (
    <section className="turntable-room">
      <header><div><p className="eyebrow">the listening booth</p><h1>Drop the needle.</h1><p>No scores yet. Give the record a clean first spin.</p></div><Mascot small listening={Boolean(playing)} /></header>
      <div className="booth">
        <aside className="bag-rack">
          <h2>your vinyl bag</h2>
          {bag.map((album) => (
            <button key={album.id} className={selected?.id === album.id ? 'active' : ''} onClick={() => { setSelectedId(album.id); setPlaying(null); }}>
              <Sleeve record={album} compact /><span><b>{album.title}</b><small>{album.artist}</small></span>
            </button>
          ))}
        </aside>
        <div className="turntable-console">
          <div className={`platter ${playing ? 'spinning' : ''}`}>
            <div className="record-disc" style={{ '--label': selected?.palette?.[0] || '#ff3b9d' }}>
              <span>{selected?.title}</span>
            </div>
            <div className={`tonearm ${playing ? 'dropped' : ''}`}><i /></div>
          </div>
          <div className="now-spinning">
            <p>{playing ? 'now spinning' : 'on the platter'}</p>
            <h2>{selected?.title}</h2><h3>{selected?.artist}</h3>
            {playing && <b>{playing.title}</b>}
          </div>
          {playing && <button className="stop-preview" onClick={() => { audioRef.current?.pause(); setPlaying(null); }}>lift the needle</button>}
          <div className="needle-tracks">
            {(selected?.preview_tracks || []).length ? selected.preview_tracks.map((track, index) => (
              <button key={`${track.title}-${index}`} className={playing?.preview_url === track.preview_url ? 'active' : ''} onClick={() => spin(track)}>
                <span>{track.track_number || index + 1}</span><b>{track.title}</b><i>drop here</i>
              </button>
            )) : <p>This pressing has no preview grooves. The album remains in your bag for later.</p>}
          </div>
          <button className="return-record" onClick={removeSelected}>return this record to the store</button>
        </div>
      </div>
    </section>
  );
}

function Radar({ values = {} }) {
  const axes = ['energy', 'brightness', 'roughness', 'rhythm', 'harmony', 'warmth'];
  const points = axes.map((key, index) => {
    const angle = Math.PI * 2 * index / axes.length - Math.PI / 2;
    const radius = 18 + ((values[key] || 0) / 100) * 64;
    return [100 + Math.cos(angle) * radius, 100 + Math.sin(angle) * radius];
  });
  return (
    <div className="radar-wrap">
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="82" /><circle cx="100" cy="100" r="52" /><circle cx="100" cy="100" r="24" />
        {points.map(([x, y], i) => <line key={i} x1="100" y1="100" x2={x} y2={y} />)}
        <polygon points={points.map(([x, y]) => `${x},${y}`).join(' ')} />
      </svg>
      <div>{axes.map((key) => <span key={key}>{key}<b>{Math.round(values[key] || 0)}</b></span>)}</div>
    </div>
  );
}

function Waveform({ values = [] }) {
  return <div className="waveform">{values.map((value, index) => <i key={index} style={{ height: `${Math.max(4, value * 100)}%` }} />)}</div>;
}

function Spectrogram({ matrix = [] }) {
  return <div className="spectrogram">{[...matrix].reverse().map((row, rowIndex) => <div key={rowIndex}>{row.map((value, colIndex) => <i key={colIndex} style={{ opacity: .12 + value * .88 }} />)}</div>)}</div>;
}

function Timeline({ segments = [] }) {
  return <div className="timeline">{segments.map((segment, index) => <div key={index}><span>{secondsToStamp(segment.start_seconds)}–{secondsToStamp(segment.end_seconds)}</span><b>{segment.label}</b><small>energy {formatNumber(segment.energy, 3)} · brightness {formatNumber(segment.brightness, 0)}</small></div>)}</div>;
}

function AnalysisResult({ result, producerMode }) {
  const fp = result?.fingerprint;
  if (!fp) return null;
  return (
    <section className="analysis-result">
      <header><p className="eyebrow">new earprint remembered</p><h2>{result.filename}</h2><span>{fp.mood?.description}</span></header>
      {!!fp.warnings?.length && <div className="analysis-warnings">{fp.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div>}
      <div className="traits-grid">
        {Object.entries(fp.traits || {}).map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}
        <div><span>estimated key</span><b>{fp.musical_key?.label} · {fp.musical_key?.confidence}</b></div>
      </div>
      <div className="result-grid">
        <article className="lab-card wide"><label>shape of the song</label><Waveform values={fp.waveform} /></article>
        <article className="lab-card wide"><label>where the frequencies glow</label><Spectrogram matrix={fp.spectrogram} /></article>
        <article className="lab-card"><label>music DNA</label><Radar values={fp.radar} /></article>
        <article className="lab-card"><label>section scan</label><Timeline segments={fp.timeline} /></article>
        <article className="lab-card"><label>{producerMode ? 'producer lens' : 'Ear Boy says'}</label>
          <ul>{(producerMode ? [...(fp.producer_notes || []), ...(fp.relative_producer_notes || [])] : fp.producer_notes || []).map((note, i) => <li key={i}>{note}</li>)}</ul>
        </article>
        <article className="lab-card metrics"><label>signal facts</label>
          <b>{formatNumber(fp.tempo_bpm, 1)} <small>BPM</small></b>
          <b>{formatNumber(fp.brightness_spectral_centroid, 0)} <small>Hz brightness</small></b>
          <b>{formatNumber(fp.loudness_rms, 4)} <small>RMS</small></b>
          <b>{formatNumber(fp.dynamics?.crest_factor, 2)} <small>crest factor</small></b>
        </article>
        <article className="lab-card"><label>spectral balance</label><div className="frequency-bars">{Object.entries(fp.spectral_balance || {}).map(([band, value]) => <div key={band}><span>{band.replace('_', ' ')}</span><i><em style={{ width: `${value}%` }} /></i><b>{formatNumber(value, 1)}%</b></div>)}</div></article>
        <article className="lab-card"><label>timbre fingerprint</label><p className="vector-line">{fp.timbre_mfcc_mean?.map((value) => formatNumber(value, 1)).join(' · ')}</p></article>
      </div>
    </section>
  );
}

function ListenLab({ producerMode, setMemory }) {
  const [file, setFile] = useState(null);
  const [meta, setMeta] = useState({ title: '', artist: '', album: '', genre: '' });
  const [result, setResult] = useState(null);
  const [batchFiles, setBatchFiles] = useState([]);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');

  async function analyze(single = true) {
    if (single && !file) return setError('Choose a song first. Ear Boy cannot listen to air yet.');
    if (!single && !batchFiles.length) return setError('Choose an album folder or several tracks first.');
    const form = new FormData();
    if (single) form.append('file', file);
    else batchFiles.forEach((item) => form.append('files', item));
    Object.entries(meta).forEach(([key, value]) => form.append(key, value));
    form.append('remember', 'true');
    setStatus('loading'); setError('');
    try {
      const data = await api(single ? '/analyze' : '/analyze-batch', { method: 'POST', body: form });
      setResult(single ? data : data.tracks?.[0] ? { ...data.tracks[0], filename: `${data.summary.track_count} track project · ${data.summary.producer_take}` } : null);
      setMemory(data.memory);
      setStatus('done');
    } catch (err) {
      setError(err.message); setStatus('idle');
    }
  }

  return (
    <section className="listen-lab">
      <div className="listen-hero">
        <Mascot listening={status === 'loading'} />
        <br />
        <p className="eyebrow">v0.3.1 experimental listening room</p>
        <h1>Earprint</h1>
        <br />
        <p>Every track becomes a private sonic fingerprint. Audio is deleted after analysis; the musical shape stays local.</p>
        <div className="upload-panel">
          <input id="song" type="file" accept="audio/*,.mp3,.wav,.flac,.ogg,.m4a,.aac" onChange={(event) => setFile(event.target.files?.[0] || null)} />
          <label htmlFor="song">{file ? file.name : 'choose a song'}</label>
          <div className="metadata-grid">
            {Object.keys(meta).map((key) => <input key={key} value={meta[key]} placeholder={`${key} (optional)`} onChange={(event) => setMeta({ ...meta, [key]: event.target.value })} />)}
          </div>
          <button onClick={() => analyze(true)} disabled={status === 'loading'}>{status === 'loading' ? 'listening deeply…' : 'analyze + remember'}</button>
        </div>
        {producerMode && (
          <div className="batch-panel">
            <div><b>album / EP scan</b><span>Build your personal reference catalog and compare new mixes against yourself.</span></div>
            <input id="batch" type="file" multiple webkitdirectory="true" directory="true" accept="audio/*" onChange={(event) => setBatchFiles(Array.from(event.target.files || []))} />
            <label htmlFor="batch">{batchFiles.length ? `${batchFiles.length} tracks selected` : 'choose project folder'}</label>
            <button onClick={() => analyze(false)} disabled={status === 'loading'}>scan project</button>
          </div>
        )}
        {error && <p className="error-message">{error}</p>}
      </div>
      <AnalysisResult result={result} producerMode={producerMode} />
    </section>
  );
}

function MemoryRoom({ memory, refreshMemory }) {
  const [details, setDetails] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  useEffect(() => {
    Promise.all([api('/memory'), api('/recommendations?limit=12')]).then(([memoryData, recData]) => {
      setDetails(memoryData); setRecommendations(recData.recommendations || []); refreshMemory(memoryData.summary);
    }).catch(() => {});
  }, [refreshMemory]);
  return (
    <section className="memory-room">
      <header><Mascot small /><div><p className="eyebrow">Ear Boy’s little notebook</p><h1>Your taste has fingerprints.</h1><p>{memory?.message}</p></div></header>
      <div className="memory-stats">
        {[['keepers', memory?.kept], ['spins', memory?.spun], ['your tracks', memory?.catalog_size], ['store visits', memory?.sessions]].map(([label, value]) => <div key={label}><b>{value || 0}</b><span>{label}</span></div>)}
      </div>
      <div className="taste-map lab-card"><label>current taste silhouette</label><div className="taste-lines">{(memory?.taste_vector || []).slice(0, 24).map((value, i) => <i key={i} style={{ height: `${20 + value * 80}%` }} />)}</div><p>{memory?.favorite_genres?.length ? `Gravity: ${memory.favorite_genres.join(' · ')}` : 'No genre gravity yet. That is a beautiful blank page.'}</p></div>
      <h2 className="room-title">Pulled toward you</h2>
      <div className="recommendation-rack">
        {recommendations.map((record) => <article key={record.id}><Sleeve record={record} /><h3>{record.title}</h3><p>{record.artist}</p><span>{record.match_reason}</span></article>)}
        {!recommendations.length && <p>Take a few records home or analyze your own tracks. Recommendations will grow here.</p>}
      </div>
      {!!details?.catalog?.length && <p className="privacy-note">Stored locally: {details.catalog.length} fingerprints. Uploaded audio itself is not retained.</p>}
    </section>
  );
}

function App() {
  const [view, setView] = useState('listen');
  const [producerMode, setProducerMode] = useState(false);
  const [memory, setMemory] = useState(null);
  const [bag, setBagState] = useState(() => {
    try { return JSON.parse(localStorage.getItem('earprint-vinyl-bag') || '[]'); } catch { return []; }
  });
  const setBag = useCallback((next) => {
    const value = typeof next === 'function' ? next(bag) : next;
    setBagState(value);
    localStorage.setItem('earprint-vinyl-bag', JSON.stringify(value));
  }, [bag]);

  useEffect(() => { api('/experience').then((data) => setMemory(data.memory)).catch(() => {}); }, []);
  const pageClass = useMemo(() => `page ${producerMode ? 'producer-mode' : ''} view-${view}`, [producerMode, view]);
  const refreshMemory = useCallback((next) => setMemory(next), []);

  return (
    <main className={pageClass}>
      <ModeToggle producerMode={producerMode} setProducerMode={setProducerMode} />
      <Nav view={view} setView={setView} bagCount={bag.length} />
      {view === 'listen' && <ListenLab producerMode={producerMode} setMemory={setMemory} />}
      {view === 'store' && <RecordStore bag={bag} setBag={setBag} setView={setView} setMemory={setMemory} />}
      {view === 'turntable' && <TurntableRoom bag={bag} setBag={setBag} />}
      {view === 'memory' && <MemoryRoom memory={memory} refreshMemory={refreshMemory} />}
      <footer>Earprint v0.3.1 · local-first taste intelligence · strange on purpose</footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
