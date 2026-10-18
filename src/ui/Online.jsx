import { useEffect, useRef, useState } from 'react';
import { ARENAS, ARENA_KEYS } from '../game/arenas.js';
import { MAX_PLAYERS } from '../game/engine.js';
import { createInput } from '../game/input.js';
import { worldToScreen } from '../game/render.js';
import { GameView } from '../render/GameView.js';
import { drainSounds } from '../audio/play.js';
import { playMusic } from '../audio/sound.js';
import { WEAPONS } from '../game/weapons/index.js';
import { GAME_MODES } from '../game/modes.js';
import { NetClient } from '../net/client.js';
import { Predictor } from '../net/predict.js';
import { MAX_NAME, TICK } from '../net/protocol.js';
import { MoveBanner } from './AbilityBanner.jsx';
import { WeaponDetail } from './Catalog.jsx';
import Hud from './Hud.jsx';
import TouchControls from './Joystick.jsx';
import { ArrowIcon, HomeIcon } from './icons.jsx';
import { ArenaPreview, RandomPreview, WeaponPreview } from './Previews.jsx';
import useMatchEvents from './useMatchEvents.js';
import { setHudSource, stageReady } from './stage/stage.js';
import StageMount from './stage/StageMount.jsx';
import WeaponPicker from './WeaponPicker.jsx';
import { authToken, useAccount } from '../account/account.js';

const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];

// Online play: connect (create / join a room by code), lobby, then the networked match.
export default function Online({ onBack, touch }) {
  const [name, setName] = useState(() => load('netName', ''));
  const { owned } = useAccount();
  const [savedWeapon, setWeapon] = useState(() => load('netWeapon', 'sword'));
  // Online you fight with weapons your account owns (the server checks too).
  const weapon = owned.has(savedWeapon) ? savedWeapon : [...owned][0] ?? 'sword';
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('room') ?? '');
  const [room, setRoom] = useState(null);
  const [start, setStart] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ping, setPing] = useState(null);
  const clientRef = useRef(null);
  const match = useMatchEvents();
  const touchRef = useRef([]);

  useEffect(() => () => clientRef.current?.close(), []);
  const inGame = !!(room && start && room.state === 'game');
  useEffect(() => { if (!inGame) playMusic('select'); }, [inGame]);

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
      onPing: (ms) => setPing(Math.round(ms)),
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
        client={net} start={start} room={room} match={match} touch={touch} touchRef={touchRef} ping={ping}
        onLeave={leave} onLobby={() => net.send({ t: 'lobby' })} onRematch={() => net.send({ t: 'rematch' })}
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
      <StageMount backdrop={{ kind: 'select', accent: '#f2763a' }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onBack} aria-label="Back to menu"><HomeIcon /></button>
        <div className="screen-title">online</div>
      </header>
      <div className="online-card">
        <label className="field">
          <span>Your name</span>
          <input value={name} maxLength={MAX_NAME} placeholder="Player" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="tile tile-orange quick-btn" disabled={busy} onClick={() => connect().send({ t: 'quick', name: who(), weapon, token: authToken() })}>
          <span className="tile-label">quick match</span>
        </button>
        <p className="online-note center">Jump into an open public room; it starts by itself once a second player joins.</p>
        <button className="tile tile-blue" disabled={busy} onClick={() => connect().send({ t: 'create', name: who(), weapon, token: authToken() })}>
          <span className="tile-label">create room</span>
        </button>
        <div className="join-row">
          <input
            className="code-input" value={code} maxLength={4} placeholder="CODE" aria-label="Room code"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
          <button className="tile tile-green" disabled={busy || code.length !== 4} onClick={() => connect().send({ t: 'join', code, name: who(), weapon, token: authToken() })}>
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

// Re-render every `ms` while `on` (countdowns).
function useTicker(on, ms = 250) {
  const [, setT] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const id = setInterval(() => setT((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [on, ms]);
}

// Deadline (Date.now() based) for a "ms left" value that arrived with a message.
function useDeadline(msLeft, stamp) {
  const ref = useRef({ stamp: null, at: null });
  if (ref.current.stamp !== stamp) ref.current = { stamp, at: msLeft === null || msLeft === undefined ? null : Date.now() + msLeft };
  useTicker(ref.current.at !== null);
  return ref.current.at === null ? null : Math.max(0, Math.ceil((ref.current.at - Date.now()) / 1000));
}

const pingColor = (ms) => (ms === null || ms === undefined ? '#9fb6d9' : ms < 80 ? '#58d23a' : ms < 160 ? '#ffc23c' : '#ff5a5a');
export function PingTag({ ms }) {
  if (ms === null || ms === undefined) return null;
  return <span className="ping-tag" style={{ color: pingColor(ms) }}>{Math.round(ms)} ms</span>;
}

function Lobby({ room, net, weapon, onWeapon, onLeave, error }) {
  const [picking, setPicking] = useState(null); // 'me' | slot index of a bot
  const { owned } = useAccount();
  const [info, setInfo] = useState(null);
  const startsIn = useDeadline(room.countdown, room);
  const isHost = room.players[room.you]?.host;
  const { config } = room;
  const send = (m) => net.send(m);
  const setConfig = (patch) => send({ t: 'config', ...patch });
  const me = room.players[room.you];
  const share = `${location.origin}${location.pathname}?room=${room.code}`;

  return (
    <div className="screen lobby-screen">
      <StageMount backdrop={{ kind: 'select', accent: '#f2763a', slots: me ? [{ side: 'left', color: me.color, label: 'YOU' }] : [] }} />
      <header className="topbar">
        <button className="icon-btn home" onClick={onLeave} aria-label="Leave room"><HomeIcon /></button>
        <div className="screen-title">{room.public ? 'quick match' : 'room'} <span className="room-code">{room.code}</span></div>
      </header>
      <div className="lobby-grid">
        <section className="lobby-col">
          <h3>Fighters {room.players.length}/{MAX_PLAYERS}</h3>
          <ul className="slot-list">
            {room.players.map((p) => (
              <li key={p.slot} className="slot" style={{ '--team': p.color }}>
                <span className="slot-dot" />
                <div className="slot-art">{p.random ? <RandomPreview /> : <WeaponPreview weaponKey={p.weapon} color={p.color} />}</div>
                <div className="slot-text">
                  <div className="slot-name">
                    {p.name}{p.slot === room.you && ' (you)'}{p.host && <span className="badge">host</span>}{p.bot && <span className="badge">CPU</span>}<PingTag ms={p.ping} />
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
            <div className="slot-art big">{me?.random ? <RandomPreview /> : <WeaponPreview weaponKey={me?.weapon ?? weapon} color={me?.color ?? '#2fb4ff'} />}</div>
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
            <Opt label="Mode" value={GAME_MODES[config.gameMode ?? 'classic'].name} disabled={!isHost} onClick={() => setConfig({ gameMode: config.gameMode === 'gunGame' ? 'classic' : 'gunGame' })} />
            <Opt label="Controls" value={config.controlMode === 'arcade' ? 'Arcade' : 'Classic'} disabled={!isHost} onClick={() => setConfig({ controlMode: config.controlMode === 'arcade' ? 'classic' : 'arcade' })} />
            {config.gameMode !== 'gunGame' && <Opt label="Rounds to win" value={config.settings.winScore} disabled={!isHost} onClick={() => setConfig({ settings: { winScore: (config.settings.winScore % 10) + 1 } })} />}
            <Opt label="Damage" value={`×${config.settings.DamageMultiplier}`} disabled={!isHost} onClick={() => setConfig({ settings: { DamageMultiplier: config.settings.DamageMultiplier >= 2 ? 0.5 : config.settings.DamageMultiplier + 0.25 } })} />
            <Opt label="Random arena" value={config.randomArena ? 'On' : 'Off'} disabled={!isHost} onClick={() => setConfig({ randomArena: !config.randomArena })} />
            <Opt label="Shield (hold down)" value={config.settings.EnergyShield !== false ? 'On' : 'Off'} disabled={!isHost} onClick={() => setConfig({ settings: { EnergyShield: config.settings.EnergyShield === false } })} />
          </div>
          {startsIn !== null && <p className="countdown">Starting in {startsIn}…</p>}
          {room.public && startsIn === null && room.players.filter((p) => p.human).length < 2 && <p className="online-note">Waiting for another player to join… (or add a CPU and start)</p>}
          {isHost ? (
            <button className="go-btn" disabled={room.players.length < 2} onClick={() => send({ t: 'start' })}>START</button>
          ) : (
            !room.public && <p className="online-note">Waiting for the host to start…</p>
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
          randomOn={picking === 'me' ? !!me?.random : !!room.players[picking]?.random}
          owned={picking === 'me' ? owned : null}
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
function NetGame({ client, start, room, match, touch, touchRef, ping, onLeave, onLobby, onRematch }) {
  const hostRef = useRef(null);
  const you = start.you;
  const { hud, moves } = match;
  const goalRef = useRef(0);
  goalRef.current = hud.goal ?? start.settings?.winScore ?? 0;

  useEffect(() => {
    // The world is already interpolated between server snapshots (RemoteWorld.frame).
    const host = hostRef.current;
    const view = new GameView(host);
    const screenPos = () => {
      const w = client.world;
      const p = w?.players[you];
      if (!p) return null;
      const s = worldToScreen(w, p.center);
      const r = host.getBoundingClientRect();
      return s && { x: s.x + r.left, y: s.y + r.top, scale: w.screen?.scale };
    };
    const input = createInput({ touch: touchRef, screenPos, target: host });
    const prev = { primary: false, special: false, jump: false };
    const counts = { primary: 0, special: 0, jump: 0 };
    let lastSend = 0;
    let lastMsg = '';
    let raf = 0;

    // Client-side prediction of your own fighter (add ?nopredict to the URL to compare without).
    const predictOn = !new URLSearchParams(location.search).has('nopredict');
    let pred = null;
    const makePred = (arena, info, readyTime) => {
      if (!predictOn || !info) return;
      // Steps continue from the old predictor so input sequence numbers keep increasing.
      const seq = pred?.seq ?? 0;
      pred = new Predictor({ arena, controlMode: start.controlMode, settings: start.settings, info, readyTime });
      pred.seq = seq;
    };
    makePred(start.arena, start.players[you], 0);
    client.onSnap = (s) => {
      for (const e of s.ev ?? []) {
        // A round starts with everyone frozen for READY / GO (1.6 s on the server, which started
        // counting about half a round trip before this arrived).
        if (e.type === 'round') makePred(e.arena, e.players[you], 1.6 - (client.rtt ?? 0) / 2000);
        if (e.type === 'spawn' && e.player === you) makePred(client.world?.arena?.key ?? start.arena, e.info, 0);
      }
      const mine = s.p?.[you];
      if (pred && mine) { pred.syncArena(s, mine); pred.reconcile(mine); }
    };
    let acc = 0;
    let lastNow = null;
    let inputKey = '';
    let inputSq = 0;

    setHudSource({ world: () => (client.world?.ready ? client.world : null), goal: () => goalRef.current, local: [you], top: touch });

    const frame = (now) => {
      raf = requestAnimationFrame(frame); // first, so one failed frame can't stop the loop
      const i = input.read(1)[0];
      let edge = false;
      for (const k of ['primary', 'special', 'jump']) {
        if (i[k] && !prev[k]) { counts[k]++; edge = true; }
        prev[k] = i[k];
      }
      const fields = {
        x: i.x, y: i.y, j: i.jump, d: i.down, p: i.primary, s: i.special, aa: i.autoAim,
        ...(i.ax !== undefined ? { ax: Math.round(i.ax * 100) / 100, ay: Math.round(i.ay * 100) / 100 } : {}),
        ...(i.ad !== undefined ? { ad: Math.round(i.ad * 10) / 10 } : {}),
      };
      // sq: the prediction step this input first applies to (the next one).
      const key = JSON.stringify(fields);
      const seqBefore = pred?.seq ?? 0;
      if (key !== inputKey) { inputKey = key; inputSq = seqBefore + 1; }
      // Predict: fixed 50 Hz steps of your own fighter with this input.
      const dt = lastNow === null ? 0 : Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      acc += dt;
      while (acc >= TICK) { acc -= TICK; pred?.step(i); }
      const msg = { t: 'input', ...fields, pc: counts.primary, sc: counts.special, jc: counts.jump, ...(pred ? { sq: inputSq } : {}) };
      const body = JSON.stringify(msg);
      // Movement / button changes go out at once; aim-only changes at most ~30 Hz; a 4 Hz heartbeat.
      const moved = lastMsg && JSON.stringify({ ...JSON.parse(lastMsg), ax: 0, ay: 0, ad: 0 }) !== JSON.stringify({ ...msg, ax: 0, ay: 0, ad: 0 });
      if (edge || moved || (now - lastSend > 33 && body !== lastMsg) || now - lastSend > 250) {
        client.send(msg);
        lastSend = now;
        lastMsg = body;
      }
      const w = client.world;
      if (w?.frame(now)) drainSounds(w);
      if (w?.ready && pred && w.players[you]) pred.applyTo(w.players[you]);
      if (w?.ready) view.render(w, { local: [you], names: true, panelTop: touch, plates: stageReady() });
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      input.dispose();
      view.dispose();
      client.onSnap = null;
      setHudSource(null);
    };
  }, [client, start, you, touchRef, touch]);

  // Everyone else's ping (the server sends the list about once a second).
  const [pings, setPings] = useState([]);
  useEffect(() => {
    const id = setInterval(() => setPings(client.world?.pings ?? []), 1000);
    return () => clearInterval(id);
  }, [client]);
  const others = pings.map((ms, i) => [i, ms]).filter(([i, ms]) => i !== you && ms !== null && ms !== undefined);
  const isHost = room.players[room.you]?.host;
  const color = start.players[you]?.color;
  return (
    <div className="game">
      <div ref={hostRef} className="game-view" />
      <StageMount backdrop={{ kind: 'none' }} />
      {moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} />)}
      <Hud hud={hud} onHome={onLeave} online={{ code: room.code, isHost, onLobby, onRematch, vote: room.vote, voteStamp: room, you: room.you }} />
      {isHost && !hud.gg && <button className="chip hud-lobby" onClick={onLobby}>lobby</button>}
      <div className="hud-ping">
        <span className="ping-row">you<PingTag ms={ping} /></span>
        {others.map(([i, ms]) => <span key={i} className="ping-row" style={{ color: start.players[i]?.color }}>{start.players[i]?.name}<PingTag ms={ms} /></span>)}
      </div>
      {touch && <TouchControls player={0} color={color} mode={start.controlMode} touchRef={touchRef} />}
    </div>
  );
}

