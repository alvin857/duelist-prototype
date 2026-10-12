import { useEffect, useRef, useState } from 'react';
import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { MAX_PLAYERS } from '../game/engine.js';
import { createInput } from '../game/input.js';
import { render, worldToScreen } from '../game/render.js';
import { WEAPONS } from '../game/weapons/index.js';
import { NetClient } from '../net/client.js';
import { MAX_NAME } from '../net/protocol.js';
import { MoveBanner, MoveDialog } from './AbilityBanner.jsx';
import { WeaponDetail } from './Catalog.jsx';
import Hud from './Hud.jsx';
import TouchControls from './Joystick.jsx';
import { ArrowIcon, HomeIcon } from './icons.jsx';
import { ArenaPreview, WeaponPreview } from './Previews.jsx';
import useMatchEvents from './useMatchEvents.js';
import WeaponPicker from './WeaponPicker.jsx';

const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];

// Online play: connect (create / join a room by code), lobby, then the networked match.
export default function Online({ onBack, touch }) {
  const [name, setName] = useState(() => load('netName', ''));
  const [weapon, setWeapon] = useState(() => load('netWeapon', 'sword'));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room') ?? '');
  const [room, setRoom] = useState(null);
  const [start, setStart] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const clientRef = useRef(null);
  const match = useMatchEvents();
  const touchRef = useRef([]);

  useEffect(() => () => clientRef.current?.close(), []);

  const connect = () => {
    clientRef.current?.close();
    setError('');
    setBusy(true);
    clientRef.current = new NetClient({
      onRoom: (m) => {
        setBusy(false);
        setRoom(m);
        if (m.state === 'lobby') setStart(null);
      },
      onStart: (m) => { match.reset(); touchRef.current = []; setStart(m); },
      onEvent: match.onEvent,
      onError: (msg) => { setBusy(false); setError(msg); },
      onClose: () => { setBusy(false); setRoom(null); setStart(null); setError('Disconnected from the server.'); },
    });
    return clientRef.current;
  };
  const who = () => {
    const n = name.trim() || 'Player';
    save('netName', n);
    return n;
  };
  const leave = () => {
    clientRef.current?.close();
    clientRef.current = null;
    setRoom(null);
    setStart(null);
  };
  const net = clientRef.current;

  if (room && start && room.state === 'game') {
    return (
      <NetGame
        client={net} start={start} room={room} match={match} touch={touch} touchRef={touchRef}
        onLeave={leave} onLobby={() => net.send({ t: 'lobby' })}
      />
    );
  }

  if (room) {
    return (
      <Lobby
        room={room} net={net} weapon={weapon}
        onWeapon={(k) => { setWeapon(k); save('netWeapon', k); net.send({ t: 'pick', weapon: k }); }}
        onLeave={leave} error={error}
      />
    );
  }

  return (
    <div className="screen online-screen">
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">online</div>
      </header>
      <div className="online-card">
        <label className="field">
          <span>Your name</span>
          <input value={name} maxLength={MAX_NAME} placeholder="Player" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="tile tile-blue" disabled={busy} onClick={() => connect().send({ t: 'create', name: who(), weapon })}>
          <span className="tile-label">create room</span>
        </button>
        <div className="join-row">
          <input
            className="code-input" value={code} maxLength={4} placeholder="CODE" aria-label="Room code"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
          <button className="tile tile-green" disabled={busy || code.length !== 4} onClick={() => connect().send({ t: 'join', code, name: who(), weapon })}>
            <span className="tile-label">join</span>
          </button>
        </div>
        {busy && <p className="online-note">Connecting…</p>}
        {error && <p className="online-error">{error}</p>}
        <p className="online-note">
          One person runs the server (<code>npm run host</code>) and shares its address; everyone opens it in a
          browser. Create a room, then send the 4-letter code to your friends.
        </p>
      </div>
    </div>
  );
}

function Lobby({ room, net, weapon, onWeapon, onLeave, error }) {
  const [picking, setPicking] = useState(null); // 'me' | slot index of a bot
  const [info, setInfo] = useState(null);
  const isHost = room.players[room.you]?.host;
  const { config } = room;
  const send = (m) => net.send(m);
  const setConfig = (patch) => send({ t: 'config', ...patch });
  const me = room.players[room.you];
  const share = `${location.origin}${location.pathname}?room=${room.code}`;

  return (
    <div className="screen lobby-screen">
      <header className="topbar">
        <button className="icon-btn home" onClick={onLeave} aria-label="Leave room"><HomeIcon /></button>
        <div className="screen-title">room <span className="room-code">{room.code}</span></div>
      </header>
      <div className="lobby-grid">
        <section className="lobby-col">
          <h3>Fighters {room.players.length}/{MAX_PLAYERS}</h3>
          <ul className="slot-list">
            {room.players.map((p) => (
              <li key={p.slot} className="slot" style={{ '--team': p.color }}>
                <span className="slot-dot" />
                <div className="slot-art"><WeaponPreview weaponKey={p.weapon} color={p.color} /></div>
                <div className="slot-text">
                  <div className="slot-name">
                    {p.name}{p.slot === room.you && ' (you)'}{p.host && <span className="badge">host</span>}{p.bot && <span className="badge">CPU</span>}
                  </div>
                  <div className="slot-weapon">{p.random ? 'Random each round' : WEAPONS[p.weapon]?.name}</div>
                </div>
                {p.bot && isHost && (
                  <span className="slot-actions">
                    <span className="chips">
                      {[1, 2, 3].map((l) => (
                        <button key={l} className={`chip ${p.level === l ? 'on' : ''}`} onClick={() => send({ t: 'bot', slot: p.slot, level: l })}>{['easy', 'normal', 'hard'][l - 1]}</button>
                      ))}
                    </span>
                    <button className="chip" onClick={() => setPicking(p.slot)}>weapon</button>
                    <button className="chip" onClick={() => send({ t: 'bot', remove: p.slot })} aria-label="Remove CPU">✕</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {isHost && room.players.length < MAX_PLAYERS && (
            <button className="chip add-bot" onClick={() => send({ t: 'bot', add: true, level: 2 })}>+ add CPU</button>
          )}
          <p className="online-note">
            Invite: share the code <b>{room.code}</b> or the link{' '}
            <button className="link-btn" onClick={() => navigator.clipboard?.writeText(share)}>copy link</button>
          </p>
        </section>

        <section className="lobby-col">
          <h3>Your weapon</h3>
          <button className="lobby-weapon" onClick={() => setPicking('me')} style={{ '--team': me?.color }}>
            <div className="slot-art big"><WeaponPreview weaponKey={me?.weapon ?? weapon} color={me?.color ?? '#2fb4ff'} /></div>
            <span>{me?.random ? 'Random' : WEAPONS[me?.weapon ?? weapon]?.name}</span>
            <span className="change-hint">tap to change</span>
          </button>
          <div className="chips">
            <button className="chip" onClick={() => setInfo(me?.weapon ?? weapon)}>moves</button>
            <button className={`chip ${me?.random ? 'on' : ''}`} onClick={() => send(me?.random ? { t: 'pick', weapon: me.weapon } : { t: 'pick', random: true })}>random each round</button>
          </div>
        </section>

        <section className="lobby-col">
          <h3>Match</h3>
          <div className="arena-pick">
            {isHost && <button className="icon-btn" onClick={() => setConfig({ arena: cycle(ARENA_KEYS, config.arena, -1) })} aria-label="Previous arena"><ArrowIcon dir={-1} size={34} /></button>}
            <div className="arena-thumb"><ArenaPreview arenaKey={config.arena} weapons={room.players.map((p) => p.weapon)} /><span>{config.randomArena ? 'Random arena' : ARENAS[config.arena].name}</span></div>
            {isHost && <button className="icon-btn" onClick={() => setConfig({ arena: cycle(ARENA_KEYS, config.arena, 1) })} aria-label="Next arena"><ArrowIcon dir={1} size={34} /></button>}
          </div>
          <div className="match-opts">
            <Opt label="Controls" value={config.controlMode === 'arcade' ? 'Arcade' : 'Classic'} disabled={!isHost} onClick={() => setConfig({ controlMode: config.controlMode === 'arcade' ? 'classic' : 'arcade' })} />
            <Opt label="Rounds to win" value={config.settings.winScore} disabled={!isHost} onClick={() => setConfig({ settings: { winScore: (config.settings.winScore % 10) + 1 } })} />
            <Opt label="Damage" value={`×${config.settings.DamageMultiplier}`} disabled={!isHost} onClick={() => setConfig({ settings: { DamageMultiplier: config.settings.DamageMultiplier >= 2 ? 0.5 : config.settings.DamageMultiplier + 0.25 } })} />
            <Opt label="Random arena" value={config.randomArena ? 'On' : 'Off'} disabled={!isHost} onClick={() => setConfig({ randomArena: !config.randomArena })} />
          </div>
          {isHost ? (
            <button className="go-btn" disabled={room.players.length < 2} onClick={() => send({ t: 'start' })}>START</button>
          ) : (
            <p className="online-note">Waiting for the host to start…</p>
          )}
          {isHost && room.players.length < 2 && <p className="online-note">Need at least 2 fighters: add a CPU or wait for a friend.</p>}
          {error && <p className="online-error">{error}</p>}
        </section>
      </div>
      {picking !== null && (
        <WeaponPicker
          title={picking === 'me' ? 'Your weapon' : `${room.players[picking]?.name} weapon`}
          current={picking === 'me' ? me?.weapon ?? weapon : room.players[picking]?.weapon}
          color={picking === 'me' ? me?.color : room.players[picking]?.color}
          onPick={(k) => { if (picking === 'me') onWeapon(k); else send({ t: 'bot', slot: picking, weapon: k }); setPicking(null); }}
          onRandom={() => { send(picking === 'me' ? { t: 'pick', random: true } : { t: 'bot', slot: picking, random: true }); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
      {info && <WeaponDetail weaponKey={info} onClose={() => setInfo(null)} />}
    </div>
  );
}

function Opt({ label, value, onClick, disabled }) {
  return (
    <button className="opt" onClick={onClick} disabled={disabled}>
      <span className="opt-label">{label}</span>
      <span className="opt-value">{value}</span>
    </button>
  );
}

// Networked match: draws the interpolated server world and streams this player's input.
function NetGame({ client, start, room, match, touch, touchRef, onLeave, onLobby }) {
  const canvasRef = useRef(null);
  const you = start.you;
  const { hud, moves } = match;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const screenPos = () => {
      const w = client.world;
      const p = w?.players[you];
      if (!p) return null;
      const s = worldToScreen(w, p.center);
      const r = canvas.getBoundingClientRect();
      return s && { x: s.x + r.left, y: s.y + r.top };
    };
    const input = createInput({ touch: touchRef, screenPos, target: canvas });
    const prev = { primary: false, special: false, jump: false };
    const counts = { primary: 0, special: 0, jump: 0 };
    let lastSend = 0;
    let lastMsg = '';
    let raf = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);

    const frame = (now) => {
      const i = input.read(1)[0];
      let edge = false;
      for (const k of ['primary', 'special', 'jump']) {
        if (i[k] && !prev[k]) { counts[k]++; edge = true; }
        prev[k] = i[k];
      }
      const msg = {
        t: 'input', x: i.x, y: i.y, j: i.jump, d: i.down, p: i.primary, s: i.special, aa: i.autoAim,
        pc: counts.primary, sc: counts.special, jc: counts.jump,
        ...(i.ax !== undefined ? { ax: Math.round(i.ax * 100) / 100, ay: Math.round(i.ay * 100) / 100 } : {}),
      };
      const body = JSON.stringify(msg);
      // ~30 Hz, immediately on a press, and not at all while nothing changes (beyond a 4 Hz heartbeat).
      if (edge || (now - lastSend > 33 && body !== lastMsg) || now - lastSend > 250) {
        client.send(msg);
        lastSend = now;
        lastMsg = body;
      }
      const w = client.world;
      if (w?.frame(now)) render(ctx, w, canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio || 1, { local: [you], names: true, panelTop: touch });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      input.dispose();
    };
  }, [client, start, you, touchRef, touch]);

  const isHost = room.players[room.you]?.host;
  const color = start.players[you]?.color;
  return (
    <div className="game">
      <canvas ref={canvasRef} className="game-canvas" />
      {moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} />)}
      {moves.dialog && <MoveDialog key={moves.dialog.key} event={moves.dialog} />}
      <Hud hud={hud} onHome={onLeave} online={{ code: room.code, isHost, onLobby }} />
      {isHost && !hud.gg && <button className="chip hud-lobby" onClick={onLobby}>lobby</button>}
      {touch && <TouchControls player={0} color={color} mode={start.controlMode} touchRef={touchRef} />}
    </div>
  );
}

