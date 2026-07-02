import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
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

function listenLinks(album = {}) {
  const query = encodeURIComponent(`${album.artist || ''} ${album.title || ''}`.trim());
  return [
    ['Spotify', album.spotify_url || album.external_search_urls?.spotify || `https://open.spotify.com/search/${query}`],
    ['Bandcamp', album.bandcamp_url || album.external_search_urls?.bandcamp || `https://bandcamp.com/search?q=${query}`],
    ['Apple Music', album.apple_music_url || album.store_url || album.external_search_urls?.apple_music || `https://music.apple.com/us/search?term=${query}`],
  ];
}

function ListenElsewhere({ album }) {
  if (!album) return null;
  return (
    <div className="listen-elsewhere">
      <p className="eyebrow">play the whole thing elsewhere</p>
      <div>
        {listenLinks(album).map(([label, href]) => (
          <a key={label} href={href} target="_blank" rel="noreferrer">{label}</a>
        ))}
      </div>
    </div>
  );
}

function preloadImages(urls = []) {
  const unique = [...new Set(urls.filter(Boolean))];
  return Promise.all(unique.map((url) => new Promise((resolve) => {
    const image = new Image();
    image.onload = resolve;
    image.onerror = resolve;
    image.src = url;
  })));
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

function RecordBinShelf({ shelf, onPull }) {
  const albums = shelf.albums || [];
  const [activeIndex, setActiveIndex] = useState(0);
  const binRef = useRef(null);

  function updateActiveFromPointer(event) {
    if (!albums.length || !binRef.current) return;
    const rect = binRef.current.getBoundingClientRect();
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
    const index = Math.min(albums.length - 1, Math.floor((y / rect.height) * albums.length));
    setActiveIndex(index);
  }

  return (
    <article id={`shelf-${shelf.id}`} className={`physical-crate ${shelf.highlighted ? 'shelf-found' : ''}`}>
      <header>
        <div><span>{shelf.divider}</span><h2>{shelf.title}</h2><p>{shelf.subtitle}</p></div>
        <div className="crate-counter">{albums.length} sleeves</div>
      </header>
      <div ref={binRef} className="record-browser-bin" onPointerMove={updateActiveFromPointer} onPointerLeave={() => setActiveIndex(0)}>
        <div className="bin-label"><span>{shelf.divider}</span><b>{shelf.title}</b></div>
        <div className="record-slot-stack" role="list" aria-label={`${shelf.title} record bin`}>
          {albums.map((album, index) => (
            <button
              key={album.id}
              role="listitem"
              className={`record-slot ${activeIndex === index ? 'active' : ''}`}
              style={{
                '--slot-index': index,
                '--slot-color': album.palette?.[0] || '#ff2f92',
                '--slot-accent': album.palette?.[1] || '#381226',
              }}
              onPointerEnter={() => setActiveIndex(index)}
              onFocus={() => setActiveIndex(index)}
              onClick={() => onPull(album)}
              aria-label={`Pull ${album.title} by ${album.artist}`}
            >
              <span className="record-top-art">
                {(album.artwork_small_url || album.artwork_url) && (
                  <img src={album.artwork_small_url || album.artwork_url} alt="" loading="eager" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                )}
              </span>
              <span className="record-top-shadow" />
              <span className="record-slot-label"><b>{album.title}</b><small>{album.artist}</small></span>
            </button>
          ))}
        </div>
        <div className="bin-hint"><span>move up/down to dig - click to pull the sleeve</span></div>
      </div>
    </article>
  );
}

function AlbumSleeve3D({ album, index, shelfIndex, onPull, highlighted }) {
  const [hovered, setHovered] = useState(false);
  const palette = album.palette || ['#ff2f92', '#4b0035', '#ffd5e9'];
  const artwork = album.artwork_small_url || album.artwork_url;
  const x = (index - 4) * 0.72;
  const z = hovered || highlighted ? -0.32 : 0;
  const y = hovered || highlighted ? 0.54 : 0.2 + (index % 3) * 0.014;

  return (
    <group
      position={[x, y, z]}
      rotation={[hovered || highlighted ? -0.34 : -0.68, 0, (index % 5 - 2) * 0.012]}
      onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = ''; }}
      onClick={(event) => { event.stopPropagation(); onPull(album); }}
    >
      <mesh position={[-0.12, -0.03, -0.16]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.9, 0.9, 0.035, 96]} />
        <meshStandardMaterial color="#050505" roughness={0.44} metalness={0.2} />
      </mesh>
      <mesh position={[-0.12, -0.028, -0.156]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.66, 0.006, 8, 96]} />
        <meshStandardMaterial color="#2f2f2f" roughness={0.8} />
      </mesh>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.18, 1.92, 1.92]} />
        <meshStandardMaterial color={palette[1] || '#2a0835'} roughness={0.72} metalness={0.04} />
      </mesh>
      <Html transform position={[0, 0.018, 0.12]} rotation={[0, 0, 0]} center distanceFactor={6.8} zIndexRange={[4, 0]}>
        <button
          className={`scene-vinyl-sleeve ${hovered || highlighted ? 'active' : ''}`}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={(event) => { event.stopPropagation(); onPull(album); }}
        >
          <span className="scene-vinyl-peek" />
          {artwork ? <img src={artwork} alt={`${album.title} by ${album.artist}`} /> : <i style={{ background: `linear-gradient(135deg, ${palette[0]}, ${palette[1]})` }} />}
        </button>
      </Html>
      {(hovered || highlighted) && (
        <Html position={[0, 1.15, 0.28]} center distanceFactor={8} zIndexRange={[5, 0]}>
          <button className="scene-album-tag" onClick={(event) => { event.stopPropagation(); onPull(album); }}>
            <b>{album.title}</b><span>{album.artist}</span>
          </button>
        </Html>
      )}
    </group>
  );
}

function ShelfBay3D({ shelf, shelfIndex, onPull, highlighted }) {
  const row = Math.floor(shelfIndex / 2);
  const col = shelfIndex % 2;
  const x = (col - 0.5) * 7.1;
  const z = row * -4.25;
  return (
    <group position={[x, 0, z]}>
      <mesh receiveShadow position={[0, -0.26, 0]}>
        <boxGeometry args={[5.85, 0.3, 2.65]} />
        <meshStandardMaterial color={highlighted ? '#9a386f' : '#5b2b39'} roughness={0.7} metalness={0.04} emissive={highlighted ? '#2d001b' : '#14070b'} emissiveIntensity={0.08} />
      </mesh>
      <mesh position={[0, 0.42, 1.25]}>
        <boxGeometry args={[6.02, 1.0, 0.18]} />
        <meshStandardMaterial color={highlighted ? '#ff2f92' : '#7b3a4b'} roughness={0.52} metalness={0.06} emissive={highlighted ? '#a70065' : '#2b090f'} emissiveIntensity={highlighted ? 0.36 : 0.1} />
      </mesh>
      <mesh position={[-3.08, 0.32, 0]}>
        <boxGeometry args={[0.2, 1.2, 2.75]} />
        <meshStandardMaterial color="#2a1014" roughness={0.62} />
      </mesh>
      <mesh position={[3.08, 0.32, 0]}>
        <boxGeometry args={[0.2, 1.2, 2.75]} />
        <meshStandardMaterial color="#2a1014" roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.18, -1.32]}>
        <boxGeometry args={[5.9, 0.14, 0.16]} />
        <meshStandardMaterial color="#e0aa76" roughness={0.45} metalness={0.08} emissive="#3a1808" emissiveIntensity={0.12} />
      </mesh>
      <Html position={[0, 1.12, 1.18]} center distanceFactor={9} zIndexRange={[3, 0]}>
        <div className={`scene-shelf-label ${highlighted ? 'found' : ''}`}>
          <span>{shelf.divider}</span><b>{shelf.title}</b>
        </div>
      </Html>
      {(shelf.albums || []).slice(0, 9).map((album, index) => (
        <AlbumSleeve3D key={album.id} album={album} index={index} shelfIndex={shelfIndex} highlighted={highlighted && index < 2} onPull={onPull} />
      ))}
    </group>
  );
}

function RecordStoreScene({ shelves = [], onPull, highlightShelfId, expanded = false }) {
  const posterAlbums = shelves.flatMap((shelf) => shelf.albums || []).filter((album) => album.artwork_small_url || album.artwork_url).slice(0, 18);
  return (
    <div className={`store-3d-shell ${expanded ? 'expanded' : ''}`}>
      <Canvas shadows camera={{ position: [0, 4.7, 10.4], fov: 48 }}>
        <color attach="background" args={['#2a071f']} />
        <fog attach="fog" args={['#2a071f', 10, 24]} />
        <ambientLight intensity={1.08} />
        <spotLight position={[0, 7.5, 4.5]} angle={0.72} penumbra={0.72} intensity={2.4} castShadow />
        <pointLight position={[-5, 3, 1]} color="#ff2f92" intensity={1.2} />
        <pointLight position={[5, 2, -4]} color="#ffb86b" intensity={1.15} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.42, -4.6]} receiveShadow>
          <planeGeometry args={[18, 15]} />
          <meshStandardMaterial color="#321721" roughness={0.86} />
        </mesh>
        <mesh position={[0, 2.45, -9.3]} receiveShadow>
          <boxGeometry args={[18, 5.5, 0.18]} />
          <meshStandardMaterial color="#4a1830" roughness={0.8} emissive="#120009" emissiveIntensity={0.08} />
        </mesh>
        {posterAlbums.map((album, index) => (
          <Html key={`${album.id}-poster`} transform position={[-7.4 + (index % 9) * 1.85, 3.72 - Math.floor(index / 9) * 1.25, -9.16]} center distanceFactor={7.5} zIndexRange={[1, 0]}>
            <div className="scene-wall-poster"><img src={album.artwork_small_url || album.artwork_url} alt="" /></div>
          </Html>
        ))}
        {[0, 1, 2].map((index) => (
          <mesh key={index} position={[-5.8 + index * 5.8, 4.95, -3.1 - index * 1.1]} rotation={[0, 0, 0]}>
            <boxGeometry args={[2.6, 0.055, 0.07]} />
            <meshStandardMaterial color="#ffd5a3" emissive="#ffb15c" emissiveIntensity={1.4} />
          </mesh>
        ))}
        {shelves.map((shelf, index) => (
          <ShelfBay3D key={shelf.id} shelf={shelf} shelfIndex={index} highlighted={shelf.id === highlightShelfId} onPull={onPull} />
        ))}
        <OrbitControls enablePan={false} minDistance={7.2} maxDistance={15.5} minPolarAngle={0.42} maxPolarAngle={1.18} target={[0, 0.28, -4.4]} />
      </Canvas>
    </div>
  );
}

function PulledAlbum({ album, loading, inBag, onClose, onBag }) {
  const [side, setSide] = useState('front');
  const [context, setContext] = useState(null);
  useEffect(() => setSide('front'), [album?.id]);
  useEffect(() => {
    setContext(null);
    if (!album?.id) return;
    api(`/albums/${album.id}/context`).then((data) => setContext(data.genius)).catch(() => {});
  }, [album?.id]);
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
          {!loading && album.catalog_status === 'preview_adjacent' && <p className="catalog-search">Exact pressing audio was elusive, so Ear Boy found adjacent preview grooves for the turntable.</p>}
          {!loading && album.catalog_status === 'not_found' && <p className="catalog-search">No preview pressing found. The sleeve can still come home.</p>}
          <ListenElsewhere album={album} />
          {context && (
            <div className="genius-context">
              <p className="eyebrow">Genius context</p>
              {context.match ? <a href={context.match.song_url} target="_blank" rel="noreferrer">{context.match.title}</a> : <a href={context.search_url} target="_blank" rel="noreferrer">search this record on Genius</a>}
              <small>{context.note || 'Metadata links only; lyrics stay on Genius.'}</small>
            </div>
          )}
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
  const [query, setQuery] = useState('');
  const [highlightShelfId, setHighlightShelfId] = useState('');
  const [searchMessage, setSearchMessage] = useState('');
  const [stockingArt, setStockingArt] = useState(false);
  const [expandedScene, setExpandedScene] = useState(false);
  const [storeSeed, setStoreSeed] = useState(() => crypto.randomUUID?.() || `${Date.now()}`);
  const [orders, setOrders] = useState(() => {
    try { return JSON.parse(localStorage.getItem('earprint-special-orders') || '[]'); } catch { return []; }
  });

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ seed: storeSeed });
    if (orders.length) params.set('orders', orders.slice(-3).join('||'));
    setError('');
    setStore(null);
    setStockingArt(true);
    api(`/store?${params.toString()}`).then(async (data) => {
      setMemory(data.memory);
      const allAlbums = data.shelves.flatMap((shelf) => shelf.albums);
      const unresolved = allAlbums
        .filter((album) => !album.artwork_url || !album.artwork_small_url)
        .map((album) => album.id)
        .slice(0, 96);
      let nextStore = data;
      if (unresolved.length) {
        const result = await api('/albums/enrich', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: unresolved }),
        });
        const hydrated = Object.fromEntries((result.albums || []).map((album) => [album.id, album]));
        Object.assign(resolvedRef.current, hydrated);
        nextStore = {
          ...data,
          shelves: data.shelves.map((shelf) => ({
            ...shelf,
            albums: shelf.albums.map((album) => hydrated[album.id] || album),
          })),
        };
      }
      await preloadImages(nextStore.shelves.flatMap((shelf) => shelf.albums).map((album) => album.artwork_small_url || album.artwork_url));
      if (!cancelled) {
        setStore(nextStore);
        setStockingArt(false);
      }
    }).catch((err) => {
      if (!cancelled) {
        setError(err.message);
        setStockingArt(false);
      }
    });
    return () => { cancelled = true; };
  }, [setMemory, storeSeed, orders]);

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

  function refreshStock() {
    setSelected(null);
    setHighlightShelfId('');
    setSearchMessage(orders.length ? 'Ear Boy is restocking, including the special-order pile.' : 'Ear Boy is restocking the room.');
    setStoreSeed(crypto.randomUUID?.() || `${Date.now()}`);
  }

  function orderFromEarBoy() {
    const request = query.trim();
    if (!request) return;
    const nextOrders = [...orders.filter((item) => item.toLowerCase() !== request.toLowerCase()), request].slice(-3);
    setOrders(nextOrders);
    localStorage.setItem('earprint-special-orders', JSON.stringify(nextOrders));
    setSearchMessage(`Ear Boy scribbled “${request}” behind the counter. Hit refresh stock and check the special-order shelf.`);
  }

  function normalize(value = '') {
    return value.toString().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  }

  function guideSearch(event) {
    event.preventDefault();
    if (!store || !query.trim()) {
      setSearchMessage('');
      setHighlightShelfId('');
      return;
    }
    const needle = normalize(query);
    let best = null;
    store.shelves.forEach((shelf) => {
      const shelfText = normalize(`${shelf.title} ${shelf.subtitle} ${shelf.divider}`);
      const shelfScore = shelfText.includes(needle) ? 4 : 0;
      shelf.albums.forEach((album) => {
        const title = normalize(album.title);
        const artist = normalize(album.artist);
        const genres = normalize([album.genre, ...(album.genres || [])].join(' '));
        let score = shelfScore;
        if (title === needle || `${title} ${artist}`.includes(needle)) score += 12;
        else if (title.includes(needle)) score += 8;
        if (artist.includes(needle)) score += 5;
        if (genres.includes(needle)) score += 3;
        if (!best || score > best.score) best = { score, shelf, album };
      });
    });
    if (!best || best.score <= 0) {
      setSearchMessage(`Ear Boy couldn't find that in today's bins yet. Ask him to order it and it can show up on the next refresh.`);
      setHighlightShelfId('');
      return;
    }
    setHighlightShelfId(best.shelf.id);
    setSearchMessage(`Ear Boy points you toward ${best.shelf.title}. Pull around there for ${best.album.title} by ${best.album.artist}.`);
    window.requestAnimationFrame(() => {
      document.getElementById(`shelf-${best.shelf.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  return (
    <section className={`record-store ${selected ? 'inspecting-record' : ''}`}>
      <header className="store-marquee">
        <div><p className="eyebrow">earprint v0.3.3 · physical digging pass</p><h1>Ear Boy’s Back Room</h1><p>Move through packed purple bins from above. Search points you toward the right shelf; you still pull the record yourself.</p></div>
        <Mascot small />
      </header>
      <form className="store-search" onSubmit={guideSearch}>
        <label>
          <span>ask the clerk</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Crash Charli XCX, ambient dub, glossy pop..." />
        </label>
        <button type="submit">point me to the shelf</button>
        <button type="button" onClick={refreshStock}>refresh stock</button>
      </form>
      {searchMessage && <p className="store-search-message">{searchMessage} {searchMessage.includes("couldn't find") && <button onClick={orderFromEarBoy}>ask Ear Boy to order it</button>}</p>}
      {store && <div className="store-stats"><span>{store.profile.album_count} albums from the Megamix</span><span>{store.profile.deep_cut_count} dusty finds</span><span>{store.profile.full_album_count} whole-record favorites</span></div>}
      {error && <p className="error-message">{error}</p>}
      {!store && !error && <div className="crate-loading"><Mascot listening small /><b>{stockingArt ? 'Stocking sleeves and loading cover art…' : 'Unlocking the back room…'}</b></div>}
      {store && (
        <>
          <div className="scene-toolbar">
            <span>{expandedScene ? 'big room view' : 'counter view'}</span>
            <button type="button" onClick={() => setExpandedScene(!expandedScene)}>{expandedScene ? 'shrink the room' : 'expand the room'}</button>
          </div>
          <RecordStoreScene shelves={store.shelves} highlightShelfId={highlightShelfId} onPull={pull} expanded={expandedScene} />
        </>
      )}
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
  const [pushIntensity, setPushIntensity] = useState(72);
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
        body: JSON.stringify({ reaction, item: { ...selected, push_intensity: reaction === 'push' ? pushIntensity : undefined } }),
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
                <span>{track.track_number || index + 1}</span><b>{track.title}</b><i>{track.preview_source === 'adjacent' ? 'adjacent groove' : 'drop here'}</i>
              </button>
            )) : <p>This pressing has no preview grooves. You can still push it if the record already means something to you.</p>}
          </div>
          <ListenElsewhere album={selected} />
          <div className="earboy-feed">
            <div><Mascot small listening={pushing} /><span className="feed-slot">PUSH HERE</span></div>
            <div>
              <p className="eyebrow">teach the creature</p>
              <h3>Does this belong inside Ear Boy’s head?</h3>
              <p>Push is a strong yes. “Not for me” is a light negative. Returning it is neutral.</p>
              <div className="push-gauge" style={{ '--push-intensity': pushIntensity }}>
                <div className="gauge-face"><i /><b>{pushIntensity}</b><span>{pushIntensity > 88 ? 'identity record' : pushIntensity > 68 ? 'heavy yes' : pushIntensity > 42 ? 'curious yes' : 'tiny signal'}</span></div>
                <input type="range" min="1" max="100" value={pushIntensity} onChange={(event) => setPushIntensity(Number(event.target.value))} aria-label="Push intensity" />
              </div>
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
        <p className="eyebrow">v0.3.3 experimental listening room</p>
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
  const taste = memory?.taste_analysis || {};
  return (
    <section className="memory-room">
      <header><Mascot small listening={Boolean(memory?.pushed)} /><div><p className="eyebrow">inside the creature · editable memory</p><h1>What Ear Boy hears in you.</h1><p>{memory?.message}</p></div></header>
      <div className="memory-stats">
        {[['records pushed', memory?.pushed], ['avg push heat', memory?.average_push_intensity], ['curious spins', memory?.spun], ['your analyzed tracks', memory?.catalog_size]].map(([label, value]) => <div key={label}><b>{value || 0}</b><span>{label}</span></div>)}
      </div>
      <section className="taste-analysis">
        <p className="eyebrow">huge taste read</p>
        <h2>{taste.headline || 'Ear Boy is still forming the sentence.'}</h2>
        <p>{taste.story || 'Push a few records and this room will start talking back in more personal language.'}</p>
        {!!taste.texture_words?.length && <div className="texture-cloud">{taste.texture_words.map((word) => <span key={word}>{word}</span>)}</div>}
        <div className="taste-columns">
          <article><h3>Patterns he hears</h3>{(taste.patterns || []).map((item) => <p key={item}>{item}</p>)}</article>
          <article><h3>Contradictions / left turns</h3>{(taste.contrasts || ['The contradictions will appear once you push across a few different shelves.']).map((item) => <p key={item}>{item}</p>)}</article>
          <article><h3>Why future records may hit</h3>{(taste.because_you_like || []).map((item) => <p key={item}>{item}</p>)}</article>
        </div>
      </section>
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
      <footer>Earprint v0.3.3 · the taste algorithm quietly stocks the store · strange on purpose</footer>
    </main>
  );
}

createRoot(document.getElementById('root')).render(<App />);
