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
    ['memory', "inside ear boy's head"],
  ];
  return (
    <nav className="lab-nav" aria-label="Earprint Lab">
      {items.map(([id, label]) => (
        <button key={id} className={view === id ? 'active' : ''} onClick={() => setView(id)}>{label}</button>
      ))}
    </nav>
  );
}

function Sleeve({ record, active = false, compact = false, side = 'front' }) {
  const palette = record?.palette || ['#ff2f92', '#4b0035', '#ffd5e9'];
  const style = {
    '--cover-a': palette[0],
    '--cover-b': palette[1],
    '--cover-c': palette[2],
  };
  const imageUrl = side === 'back' ? record?.artwork_back_url : (record?.artwork_small_url || record?.artwork_url);
  return (
    <div className={`sleeve-stack ${active ? 'active' : ''} ${compact ? 'compact' : ''}`}>
      {active && <div className="vinyl"><span style={{ backgroundImage: (record?.label_artwork_url || record?.artwork_url) ? `url("${record?.label_artwork_url || record?.artwork_url}")` : undefined }} /></div>}
      <div className={`sleeve pattern-${record?.pattern || 'rings'} ${imageUrl ? 'has-art' : ''}`} style={style}>
        {imageUrl && <img src={imageUrl} alt={`${side} cover of ${record?.title} by ${record?.artist}`} loading="eager" onError={(event) => { event.currentTarget.style.display = 'none'; event.currentTarget.parentElement?.classList.remove('has-art'); }} />}
        {!imageUrl && (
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

function CrateShelf({ shelf, onPull }) {
  const albums = shelf.albums || [];

  return (
    <article className="physical-crate">
      <header>
        <div><span>{shelf.divider}</span><h2>{shelf.title}</h2><p>{shelf.subtitle}</p></div>
        <div className="crate-counter">{albums.length} sleeves</div>
      </header>
      <div className="topdown-bin">
        <div className="rack-divider"><span>{shelf.divider}</span></div>
        <div className="topdown-sleeves" role="list">
          {albums.map((album, index) => (
            <button
              key={album.id}
              role="listitem"
              className="topdown-sleeve"
              style={{ '--sleeve-index': index, '--sleeve-lean': `${(index % 5) - 2}deg` }}
              onClick={() => onPull(album)}
              aria-label={`Pull ${album.title} by ${album.artist}`}
            >
              <Sleeve record={album} compact />
              <span><b>{album.title}</b><small>{album.artist}</small></span>
            </button>
          ))}
        </div>
        <div className="bin-front"><span>drag sideways to dig · pull upward to inspect</span></div>
      </div>
    </article>
  );
}

function PulledAlbum({ album, loading, inBag, onClose, onBag }) {
  const [side, setSide] = useState('front');
  useEffect(() => setSide('front'), [album?.id]);
  if (!album) return null;
  return (
    <div className="pull-backdrop" onClick={onClose}>
      <section className="pulled-album" onClick={(event) => event.stopPropagation()}>
        <button className="close-pull" onClick={onClose}>put back ×</button>
        <div className="pulled-sleeve">
          <Sleeve record={album} active side={side} />
          {album.artwork_back_url && <button className="flip-sleeve" onClick={() => setSide(side === 'front' ? 'back' : 'front')}>show {side === 'front' ? 'back' : 'front'} sleeve</button>}
        </div>
        <div className="liner-notes">
          <p className="eyebrow">pulled from {album.source}</p>
          <h2>{album.title}</h2>
          <h3>{album.artist}</h3>
          <p>{album.year || 'year unknown'} · {album.genre}{album.track_count_in_megamix ? ` · ${album.track_count_in_megamix} tracks in the Megamix` : ''}</p>
          <blockquote>{album.staff_note}</blockquote>
          <div className="album-tags">{album.genres?.map((genre) => <span key={genre}>{genre}</span>)}</div>
          {!!album.media_images?.length && <div className="pressing-gallery">{album.media_images.map((image, index) => <img key={image} src={image} alt={`Pressing artwork ${index + 1} for ${album.title}`} />)}</div>}
          {loading && <p className="catalog-search">Ear Boy is checking the sleeve and finding a playable pressing…</p>}
          {!loading && album.catalog_status === 'not_found' && <p className="catalog-search">No preview pressing found. The sleeve can still come home.</p>}
          <button className={`bag-it ${inBag ? 'already-bagged' : ''}`} onClick={() => onBag(album)} disabled={inBag}>
            {inBag ? 'shortlisted in your vinyl bag' : 'slide into vinyl bag · no commitment yet'}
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
    api('/store').then((data) => {
      setStore(data);
      setMemory(data.memory);
      const unresolved = data.shelves
        .flatMap((shelf) => shelf.albums)
        .filter((album) => !album.artwork_url)
        .map((album) => album.id)
        .slice(0, 24);
      if (!unresolved.length) return;
      api('/albums/enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: unresolved }),
      }).then((result) => {
        const hydrated = Object.fromEntries((result.albums || []).map((album) => [album.id, album]));
        Object.assign(resolvedRef.current, hydrated);
        setStore((current) => current ? ({
          ...current,
          shelves: current.shelves.map((shelf) => ({
            ...shelf,
            albums: shelf.albums.map((album) => hydrated[album.id] || album),
          })),
        }) : current);
      }).catch(() => {});
    }).catch((err) => setError(err.message));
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
  }

  return (
    <section className="record-store">
      <header className="store-marquee">
        <div><p className="eyebrow">earprint v0.3.2 · the store is learning</p><h1>Ear Boy’s Back Room</h1><p>Dig from above. The Megamix gets one row; the rest of the shop wanders around what you deliberately teach Ear Boy.</p></div>
        <Mascot small />
      </header>
      {store && <div className="store-stats"><span>{store.profile.album_count} albums from the Megamix</span><span>{store.profile.deep_cut_count} dusty finds</span><span>{store.profile.full_album_count} whole-record favorites</span></div>}
      {error && <p className="error-message">{error}</p>}
      {!store && !error && <div className="crate-loading"><Mascot listening small /><b>Unlocking the back room…</b></div>}
      <div className="store-floor">
        {store?.shelves.map((shelf) => <CrateShelf key={shelf.id} shelf={shelf} onPull={pull} />)}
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

function TurntableRoom({ bag, setBag, setMemory }) {
  const [selectedId, setSelectedId] = useState(bag[0]?.id || '');
  const [playing, setPlaying] = useState(null);
  const [needlePosition, setNeedlePosition] = useState(22);
  const [pushing, setPushing] = useState(false);
  const [message, setMessage] = useState('');
  const audioRef = useRef(null);
  const selected = bag.find((album) => album.id === selectedId) || bag[0];

  useEffect(() => {
    if (!selectedId && bag[0]) setSelectedId(bag[0].id);
  }, [bag, selectedId]);

  function needleNoise(intensity = 1) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const context = new AudioContext();
    const duration = 0.8 + Math.random() * 0.85;
    const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < channel.length; index += 1) {
      const crackle = Math.random() < 0.004 + intensity * 0.004 ? (Math.random() * 2 - 1) * 0.9 : 0;
      const hiss = (Math.random() * 2 - 1) * 0.035;
      channel[index] = (hiss + crackle) * (1 - index / channel.length);
    }
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = 5200 + Math.random() * 2400;
    gain.gain.setValueAtTime(0.2 * intensity, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
    source.onended = () => context.close();
  }

  async function remember(reaction) {
    if (!selected) return;
    if (reaction === 'push') setPushing(true);
    try {
      const data = await api('/crate/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reaction, item: selected }),
      });
      setMemory(data.memory);
      setMessage(reaction === 'push' ? 'Ear Boy felt that. The shop will bend toward it.' : 'Noted gently. The shop will lean away, not slam the door.');
    } catch {
      setMessage('Ear Boy missed that signal. Try once more.');
    } finally {
      window.setTimeout(() => setPushing(false), 900);
    }
  }

  function spin(track) {
    audioRef.current?.pause();
    needleNoise(1);
    const player = new Audio(track.preview_url);
    player.volume = 0.94;
    player.onended = () => setPlaying(null);
    audioRef.current = player;
    setPlaying(track);
    player.play().catch(() => {});
    api('/crate/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reaction: 'spin', item: selected }),
    }).then((data) => setMemory(data.memory)).catch(() => {});
  }

  function chooseAlbum(albumId) {
    audioRef.current?.pause();
    setPlaying(null);
    setSelectedId(albumId);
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
    return <section className="empty-turntable"><Mascot small /><p className="eyebrow">turntable room</p><h1>Your bag is light.</h1><p>Pull a few records from the store first. Carrying means curiosity; only pushing one into Ear Boy’s ears teaches him.</p></section>;
  }

  return (
    <section className={`turntable-room ${pushing ? 'feeding-earboy' : ''}`}>
      <header><div><p className="eyebrow">the listening booth · taste laboratory</p><h1>Spin it. Then mean it.</h1><p>Your bag is a shortlist. Push only the records you truly want shaping the next restock.</p></div><Mascot small listening={Boolean(playing) || pushing} /></header>
      <div className="booth">
        <aside className="bag-rack">
          <h2>your vinyl bag</h2>
          <p className="bag-instruction">Drag a sleeve onto the platter, or click it.</p>
          {bag.map((album) => (
            <button
              key={album.id}
              draggable
              className={selected?.id === album.id ? 'active' : ''}
              onDragStart={(event) => event.dataTransfer.setData('text/earprint-album', album.id)}
              onClick={() => chooseAlbum(album.id)}
            >
              <Sleeve record={album} compact /><span><b>{album.title}</b><small>{album.artist}</small></span>
            </button>
          ))}
        </aside>
        <div className="turntable-console">
          <div
            className={`platter ${playing ? 'spinning' : ''}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => chooseAlbum(event.dataTransfer.getData('text/earprint-album'))}
          >
            <div className="record-disc" style={{ '--label': selected?.palette?.[0] || '#ff3b9d', '--label-art': `url("${selected?.label_artwork_url || selected?.artwork_url || ''}")` }}>
              <span>{selected?.title}</span>
            </div>
            <div className={`tonearm ${playing ? 'dropped' : ''}`} style={{ '--needle-position': needlePosition }}><i /></div>
          </div>
          <label className="needle-slider">
            move the tonearm
            <input type="range" min="8" max="72" value={needlePosition} onChange={(event) => { setNeedlePosition(Number(event.target.value)); needleNoise(.5); }} />
          </label>
          <div className="now-spinning">
            <p>{playing ? 'now spinning' : 'on the platter'}</p>
            <h2>{selected?.title}</h2><h3>{selected?.artist}</h3>
            {playing && <b>{playing.title}</b>}
          </div>
          {playing && <button className="stop-preview" onClick={() => { audioRef.current?.pause(); setPlaying(null); needleNoise(.35); }}>lift the needle</button>}
          <div className="needle-tracks">
            {(selected?.preview_tracks || []).length ? selected.preview_tracks.map((track, index) => (
              <button key={`${track.title}-${index}`} className={playing?.preview_url === track.preview_url ? 'active' : ''} onClick={() => spin(track)}>
                <span>{track.track_number || index + 1}</span><b>{track.title}</b><i>drop here</i>
              </button>
            )) : <p>This pressing has no preview grooves. You can still push it if the record already means something to you.</p>}
          </div>
          <div className="earboy-feed">
            <div><Mascot small listening={pushing} /><span className="feed-slot">PUSH HERE</span></div>
            <div>
              <p className="eyebrow">teach the creature</p>
              <h3>Does this belong inside Ear Boy’s head?</h3>
              <p>Push is a strong yes. “Not for me” is a light negative. Returning it is neutral.</p>
              <div className="taste-actions">
                <button className="push-record" onClick={() => remember('push')}>push into his ears</button>
                <button onClick={() => remember('reject')}>not for me</button>
              </div>
            </div>
          </div>
          {message && <p className="memory-message">{message}</p>}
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
        <p className="eyebrow">v0.3.2 experimental listening room</p>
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
  const load = useCallback(() => {
    Promise.all([api('/memory'), api('/recommendations?limit=12')]).then(([memoryData, recData]) => {
      setDetails(memoryData); setRecommendations(recData.recommendations || []); refreshMemory(memoryData.summary);
    }).catch(() => {});
  }, [refreshMemory]);

  useEffect(() => load(), [load]);

  function forget(itemId) {
    api(`/memory/influences/${itemId}`, { method: 'DELETE' }).then(load).catch(() => {});
  }

  const influences = (details?.feedback || []).filter((entry) => ['push', 'keep'].includes(entry.reaction)).reverse();
  const history = [...(details?.history || [])].reverse().slice(0, 12);
  return (
    <section className="memory-room">
      <header><Mascot small listening={Boolean(memory?.pushed)} /><div><p className="eyebrow">inside the creature · editable memory</p><h1>What Ear Boy hears in you.</h1><p>{memory?.message}</p></div></header>
      <div className="memory-stats">
        {[['records pushed', memory?.pushed], ['curious spins', memory?.spun], ['your analyzed tracks', memory?.catalog_size], ['store visits', memory?.sessions]].map(([label, value]) => <div key={label}><b>{value || 0}</b><span>{label}</span></div>)}
      </div>
      <div className="memory-grid">
        <article className="brain-card">
          <p className="eyebrow">current gravity</p>
          <h2>{memory?.favorite_genres?.length ? memory.favorite_genres.join(' · ') : 'A beautiful blank page'}</h2>
          <div className="insight-list">{(memory?.insights || []).map((insight) => <p key={insight}>{insight}</p>)}</div>
        </article>
        <article className="brain-card">
          <p className="eyebrow">how learning works</p>
          <h2>Attention is not approval.</h2>
          <p>Bagging is curiosity. Spinning is exploration. Only a deliberate push changes the store’s center of gravity.</p>
          <details><summary>show the nerdy 35-part taste signal</summary><div className="taste-lines">{(memory?.taste_vector || []).slice(0, 35).map((value, i) => <i key={i} style={{ height: `${12 + value * 88}%` }} />)}</div></details>
        </article>
      </div>
      <h2 className="room-title">The records shaping Ear Boy</h2>
      <div className="influence-rack">
        {influences.map((entry) => (
          <article key={entry.item.id}>
            <Sleeve record={entry.item} compact />
            <div><h3>{entry.item.title}</h3><p>{entry.item.artist}</p><small>{entry.item.genre || 'unfiled influence'}</small></div>
            <button onClick={() => forget(entry.item.id)}>let this influence fade</button>
          </article>
        ))}
        {!influences.length && <p>No pushed records yet. Carry freely; commit carefully.</p>}
      </div>
      <h2 className="room-title">How the shop is bending</h2>
      <div className="recommendation-rack">
        {recommendations.map((record) => <article key={record.id}><Sleeve record={record} /><h3>{record.title}</h3><p>{record.artist}</p><span>{record.match_reason}</span></article>)}
        {!recommendations.length && <p>Push a few records or analyze your own tracks. This path will begin to branch.</p>}
      </div>
      <h2 className="room-title">Recent signals</h2>
      <div className="memory-timeline">
        {history.map((entry, index) => <div key={`${entry.at}-${index}`}><i /><span>{entry.reaction}</span><b>{entry.title}</b><small>{entry.artist}</small></div>)}
        {!history.length && <p>Nothing recorded yet. Ear Boy is waiting without judgment.</p>}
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
      {view === 'turntable' && <TurntableRoom bag={bag} setBag={setBag} setMemory={setMemory} />}
      {view === 'memory' && <MemoryRoom memory={memory} refreshMemory={refreshMemory} />}
      <footer>Earprint v0.3.2 · the taste algorithm quietly stocks the store · strange on purpose</footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
