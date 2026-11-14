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
import { Chevron, ScreenHeader, Seg, Stepper } from './sleek.jsx';
import { ArenaPreview, RandomPreview, WeaponPreview } from './Previews.jsx';
import useMatchEvents from './useMatchEvents.js';
import { setHudSource, stageReady } from './stage/stage.js';
import StageMount from './stage/StageMount.jsx';
import WeaponPicker from './WeaponPicker.jsx';
import PerfMeter from './PerfMeter.jsx';
import KillFeed from './KillFeed.jsx';
import { accountNow, authToken, useAccount } from '../account/account.js';
import { apiUrl } from '../account/api.js';
import { inviteFriends, statusText, useFriends } from '../account/friends.js';
import { Avatar, LevelBadge } from './Profile.jsx';

const load = (k, fallback) => { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const cycle = (list, cur, d) => list[(list.indexOf(cur) + d + list.length) % list.length];

// Online play: connect (create / join a room by code), lobby, then the networked match.
export default function Online({ onBack, touch, settings = {}, joinCode = null }) {
  const [name, setName] = useState(() => load('netName', ''));
  const { owned, status: accountStatus, name: accountName } = useAccount();
  const [savedWeapon, setWeapon] = useState(() => load('netWeapon', 'sword'));
  // Online you fight with weapons your account owns (the server checks too).
  const weapon = owned.has(savedWeapon) ? savedWeapon : [...owned][0] ?? 'sword';
  const [code, setCode] = useState(() => joinCode ?? new URLSearchParams(location.search).get('room') ?? '');
  const [room, setRoom] = useState(null);
  const [start, setStart] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ping, setPing] = useState(null);
  const clientRef = useRef(null);
  const match = useMatchEvents({ you: start?.you });
  const touchRef = useRef([]);

  useEffect(() => () => clientRef.current?.close(), []);
  const inGame = !!(room && start && room.state === 'game');
  useEffect(() => { if (!inGame) playMusic('menu'); }, [inGame]);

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
    const n = name.trim() || (accountStatus === 'signed-in' ? accountName : '') || 'Player'; // v30: your account name by default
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
  const go = (m) => connect().send({ ...m, name: who(), weapon, token: authToken(), looks: accountNow().looks });
  // v30: opened from the Friends list's Join button: straight into the friend's room.
  const joined = useRef(false);
  useEffect(() => {
    if (joinCode && !joined.current) { joined.current = true; go({ t: 'join', code: joinCode }); }
  }, [joinCode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (room && start && room.state === 'game') {
    return (
      <NetGame
        client={net} start={start} room={room} match={match} touch={touch} touchRef={touchRef} ping={ping} settings={settings}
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
    <div className="screen sl-screen online-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Multiplayer" title="Online" />
      <main className="online-main">
        <section className="sl-panel online-panel">
          <label className="sl-field"><span className="sl-label">Your name</span>
            <input value={name} maxLength={MAX_NAME} placeholder="Player" onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="sl-big primary" disabled={busy} onClick={() => go({ t: 'quick' })}>
            <b>Quick match</b><small>Join an open public room; it starts once a second player is in</small>
          </button>
          <button className="sl-big" disabled={busy} onClick={() => go({ t: 'create' })}>
            <b>Create room</b><small>Get a 4-letter code to send your friends; make it public to list it in Open lobbies</small>
          </button>
          <div className="online-join">
            <span className="sl-label">Join with a code</span>
            <div className="online-join-row">
              <input className="online-code" value={code} maxLength={4} placeholder="ABCD" aria-label="Room code"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
              <button className="sl-btn primary" disabled={busy || code.length !== 4} onClick={() => go({ t: 'join', code })}>Join</button>
            </div>
          </div>
          {busy && <p className="sl-note">Connecting…</p>}
          {error && <p className="sl-note warn">{error}</p>}
        </section>
        <LobbyList busy={busy} onJoin={(c) => go({ t: 'join', code: c })} />
      </main>
    </div>
  );
}

// Open public lobbies (v21), refreshed every few seconds while shown.
// v30: signed in, it also gets `friends`: lobbies your friends are in (public or friends-only).
function useLobbies(on) {
  const [list, setList] = useState(null);
  const [friends, setFriends] = useState([]);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    const token = authToken();
    const load = () => fetch(apiUrl('lobbies'), token ? { headers: { authorization: `Bearer ${token}` } } : undefined).then((r) => r.json())
      .then((d) => { if (live) { setList(d.lobbies ?? []); setFriends(d.friends ?? []); } }, () => { if (live) setList((l) => l ?? []); });
    load();
    const id = setInterval(load, 4000);
    return () => { live = false; clearInterval(id); };
  }, [on]);
  return { list, friends };
}

function LobbyRow({ l, busy, onJoin }) {
  return (
    <li className="lobby-row">
      <div className="lobby-row-text">
        <b>{l.host}’s room <span className="lobby-row-code">{l.code}</span></b>
        <small>
          {l.friends?.length ? <span className="lobby-row-friends">{l.friends.join(', ')} · </span> : null}
          {l.quick ? 'Quick match' : 'Public room'} · {GAME_MODES[l.mode]?.name ?? 'Classic'}
          {l.mode !== 'gunGame' ? ` · first to ${l.rounds}` : ''} · {l.arena ? ARENAS[l.arena]?.name : 'random arena'}
        </small>
      </div>
      <span className="lobby-row-count">{l.players}/{l.max}</span>
      <button className="sl-btn primary" disabled={busy} onClick={() => onJoin(l.code)}>Join</button>
    </li>
  );
}

function LobbyList({ busy, onJoin }) {
  const { list, friends } = useLobbies(true);
  return (
    <section className="sl-panel online-panel online-lobbies">
      {friends.length > 0 && (
        <>
          <span className="sl-label">Friends’ lobbies</span>
          <ul className="lobby-list lobby-list-friends">{friends.map((l) => <LobbyRow key={l.code} l={l} busy={busy} onJoin={onJoin} />)}</ul>
        </>
      )}
      <span className="sl-label">Open lobbies</span>
      {list === null ? <p className="sl-note">Looking for lobbies…</p>
        : !list.length ? <p className="sl-note">No open lobbies right now. Start one with Quick match, or create a room and make it public.</p>
          : (
            <ul className="lobby-list">
              {list.map((l) => <LobbyRow key={l.code} l={l} busy={busy} onJoin={onJoin} />)}
            </ul>
          )}
    </section>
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

// v30: invite your friends into this room. Each gets a "join me" card in their game.
function InviteFriends({ room }) {
  const a = useAccount();
  const s = useFriends();
  const [sent, setSent] = useState(() => new Set());
  const [note, setNote] = useState('');
  if (a.status !== 'signed-in' || !s.loaded) return null;
  const here = new Set(room.players.map((p) => p.name.toLowerCase()));
  const list = s.friends.filter((f) => !here.has(f.name.toLowerCase()));
  const online = list.filter((f) => f.status !== 'offline');
  const invite = async (name) => {
    setNote('');
    try {
      const n = await inviteFriends(name ? { name } : { all: true });
      setSent((x) => new Set([...x, ...(name ? [name] : online.map((f) => f.name))]));
      if (!name) setNote(n ? `Invited ${n} friend${n === 1 ? '' : 's'}.` : 'No friends online right now.');
    } catch (e) { setNote(e.message); }
  };
  return (
    <div className="lobby-invite">
      <div className="sl-label-row">
        <span className="sl-label">Invite friends</span>
        {online.length > 1 && <button className="sl-btn small" onClick={() => invite(null)}>Invite all online</button>}
      </div>
      {!list.length ? <p className="sl-note">{s.friends.length ? 'All your friends are here!' : 'Add friends from the main menu to invite them here.'}</p> : (
        <ul className="lobby-invite-list">
          {list.slice(0, 12).map((f) => (
            <li key={f.name} className={`st-${f.status}`}>
              <span className="fr-avatar"><Avatar avatar={f.avatar} size={28} /><i className="fr-dot" /></span>
              <span className="lobby-invite-text"><b>{f.name}</b><small>{statusText(f)}</small></span>
              <button className="sl-btn small" disabled={sent.has(f.name) || f.status === 'offline'} onClick={() => invite(f.name)}>
                {sent.has(f.name) ? 'Invited ✓' : 'Invite'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="sl-note">{note}</p>}
    </div>
  );
}

function Lobby({ room, net, weapon, onWeapon, onLeave, error }) {
  const [picking, setPicking] = useState(null); // 'me' | slot index of a bot
  const { owned: mine } = useAccount();
  const [info, setInfo] = useState(null);
  const startsIn = useDeadline(room.countdown, room);
  const isHost = room.players[room.you]?.host;
  const { config } = room;
  const owned = config.allWeapons ? null : mine; // All weapons (set by an admin host): nothing locked
  const send = (m) => net.send(m);
  const setConfig = (patch) => send({ t: 'config', ...patch });
  const me = room.players[room.you];
  const share = `${location.origin}${location.pathname}?room=${room.code}`;

  const myWeapon = me?.weapon ?? weapon;
  const s0 = config.settings;
  const dmgSteps = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
  const di = Math.max(0, dmgSteps.indexOf(s0.DamageMultiplier));
  return (
    <div className="screen sl-screen lobby-screen" style={{ '--team': me?.color ?? '#2fb4ff' }}>
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onLeave} backLabel="Leave" kicker={room.quick ? 'Quick match' : room.public ? 'Public room' : room.friends ? 'Friends room' : 'Private room'} title={`Room ${room.code}`}
        right={!room.quick && <button className="sl-btn small" onClick={() => navigator.clipboard?.writeText(share)}>Copy invite link</button>} />
      <main className="lobby-main">
        <section className="sl-panel lobby-panel">
          <div className="sl-label-row"><span className="sl-label">Fighters {room.players.length}/{MAX_PLAYERS}</span>
            {isHost && room.players.length < MAX_PLAYERS && <button className="sl-btn small" onClick={() => send({ t: 'bot', add: true, level: 2 })}>+ Add CPU</button>}
          </div>
          <ul className="lobby-slots">
            {room.players.map((p) => (
              <li key={p.slot} className={`lobby-slot ${p.slot === room.you ? 'me' : ''}`} style={{ '--team': p.color }}>
                <Avatar avatar={p.avatar} size={44} className="lobby-avatar" ring={p.color} />
                <div className="lobby-slot-art">{p.random ? <RandomPreview /> : <WeaponPreview weaponKey={p.weapon} color={p.color} />}</div>
                <div className="lobby-slot-text">
                  <b>{p.name}{p.lv && <LevelBadge level={p.lv} size={22} />}{p.slot === room.you && <i>you</i>}{p.host && <i>host</i>}{p.bot && <i>CPU</i>}<PingTag ms={p.ping} /></b>
                  <small>{p.random ? 'Random each round' : WEAPONS[p.weapon]?.name}</small>
                </div>
                {p.bot && isHost && (
                  <div className="lobby-slot-bot">
                    <Seg label="CPU difficulty" value={p.level} onChange={(l) => send({ t: 'bot', slot: p.slot, level: l })} options={[[1, 'Easy'], [2, 'Normal'], [3, 'Hard']]} />
                    <button className="sl-btn small" onClick={() => setPicking(p.slot)}>Weapon</button>
                    <button className="sl-btn small icon" onClick={() => send({ t: 'bot', remove: p.slot })} aria-label="Remove CPU">✕</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="sl-note">Invite friends with the code <b className="lobby-code">{room.code}</b>.</p>
          <InviteFriends room={room} />
          {!room.quick && (
            <div className="sl-rule">
              <span>Lobby<i>{room.public ? 'listed in Open lobbies' : room.friends ? 'listed for your friends' : 'code or invite link only'}</i></span>
              <Seg label="Lobby visibility" disabled={!isHost} value={room.public ? 'public' : room.friends ? 'friends' : 'private'} onChange={(v) => setConfig({ visibility: v })} options={[['public', 'Public'], ['friends', 'Friends'], ['private', 'Private']]} />
            </div>
          )}
        </section>

        <section className="sl-panel lobby-panel lobby-me">
          <span className="sl-label">Your weapon</span>
          <button className="sl-art" onClick={() => setPicking('me')} aria-label="Change your weapon">
            {me?.random ? <RandomPreview /> : <WeaponPreview weaponKey={myWeapon} color={me?.color ?? '#2fb4ff'} />}
            <span className="sl-art-hint">Change weapon</span>
          </button>
          <div className="sl-weapon">
            <h3 className="sl-weapon-name">{me?.random ? 'Random' : WEAPONS[myWeapon]?.name}</h3>
            <span className="sl-weapon-sub">{me?.random ? 'a new weapon every round' : WEAPONS[myWeapon]?.category}</span>
          </div>
          <div className="sl-actions">
            <button className="sl-btn" onClick={() => setPicking('me')}>Change</button>
            <button className="sl-btn" onClick={() => setInfo(myWeapon)} disabled={me?.random}>Moves</button>
            <button className={`sl-btn toggle ${me?.random ? 'on' : ''}`} onClick={() => send(me?.random ? { t: 'pick', weapon: me.weapon } : { t: 'pick', random: true })}>Random</button>
          </div>
        </section>

        <section className="sl-panel lobby-panel">
          <div className="sl-label-row"><span className="sl-label">Arena</span>
            {isHost && <button className={`sl-btn small toggle ${config.randomArena ? 'on' : ''}`} onClick={() => setConfig({ randomArena: !config.randomArena })}>Random each round</button>}
          </div>
          <div className="sl-arena">
            <ArenaPreview arenaKey={config.arena} weapons={room.players.map((p) => p.weapon)} />
            {isHost && <button className="sl-nav prev" onClick={() => setConfig({ arena: cycle(ARENA_KEYS, config.arena, -1) })} aria-label="Previous arena"><Chevron dir={-1} /></button>}
            {isHost && <button className="sl-nav next" onClick={() => setConfig({ arena: cycle(ARENA_KEYS, config.arena, 1) })} aria-label="Next arena"><Chevron dir={1} /></button>}
            <div className="sl-arena-name"><h3>{config.randomArena ? 'Random arena' : ARENAS[config.arena].name}</h3></div>
          </div>
          <span className="sl-label">Mode</span>
          <Seg label="Game mode" disabled={!isHost} value={config.gameMode ?? 'classic'} onChange={(k) => setConfig({ gameMode: k })} options={Object.entries(GAME_MODES).map(([k, m]) => [k, m.name])} />
          <span className="sl-label">Rules</span>
          <div className="sl-rules one">
            <div className="sl-rule"><span>Controls</span>
              <Seg label="Controls" disabled={!isHost} value={config.controlMode} onChange={(m) => setConfig({ controlMode: m })} options={[['arcade', 'Arcade'], ['classic', 'Classic']]} />
            </div>
            {config.gameMode !== 'gunGame' && (
              <div className="sl-rule"><span>Rounds to win</span>
                <Stepper label="Rounds to win" value={s0.winScore} prevOff={!isHost || s0.winScore <= 1} nextOff={!isHost || s0.winScore >= 10}
                  onPrev={() => setConfig({ settings: { winScore: s0.winScore - 1 } })} onNext={() => setConfig({ settings: { winScore: s0.winScore + 1 } })} />
              </div>
            )}
            <div className="sl-rule"><span>Damage</span>
              <Stepper label="Damage" value={`×${s0.DamageMultiplier}`} prevOff={!isHost || di <= 0} nextOff={!isHost || di >= dmgSteps.length - 1}
                onPrev={() => setConfig({ settings: { DamageMultiplier: dmgSteps[di - 1] } })} onNext={() => setConfig({ settings: { DamageMultiplier: dmgSteps[di + 1] } })} />
            </div>
            <div className="sl-rule"><span>Shield (hold down)</span>
              <Seg label="Shield" disabled={!isHost} value={s0.EnergyShield !== false} onChange={(v) => setConfig({ settings: { EnergyShield: v } })} options={[[true, 'On'], [false, 'Off']]} />
            </div>
            <div className="sl-rule"><span>Gravity</span>
              <Seg label="Gravity" disabled={!isHost} value={s0.Gravity !== false} onChange={(v) => setConfig({ settings: { Gravity: v } })} options={[[true, 'On'], [false, 'Off']]} />
            </div>
            <div className="sl-rule"><span>Instant KO</span>
              <Seg label="Instant KO" disabled={!isHost} value={!!s0.InstantKO} onChange={(v) => setConfig({ settings: { InstantKO: v } })} options={[[true, 'On'], [false, 'Off']]} />
            </div>
            {(room.admin || config.allWeapons) && (
              <div className="sl-rule"><span>All weapons<i>admin: everyone can pick any weapon</i></span>
                <Seg label="All weapons" disabled={!isHost || (!room.admin && !config.allWeapons)} value={!!config.allWeapons} onChange={(v) => setConfig({ allWeapons: v })} options={[[true, 'On'], [false, 'Off']]} />
              </div>
            )}
          </div>
          {error && <p className="sl-note warn">{error}</p>}
        </section>
      </main>

      <footer className="sl-foot">
        <div className="lobby-status">
          {startsIn !== null ? <b>Starting in {startsIn}…</b>
            : room.quick && room.players.filter((p) => p.human).length < 2 ? 'Waiting for another player to join…'
              : isHost ? (room.players.length < 2 ? 'Need at least 2 fighters: add a CPU or wait for a friend.' : 'Everyone ready?')
                : 'Waiting for the host to start…'}
        </div>
        {isHost && (
          <button className="sl-ready" disabled={room.players.length < 2} onClick={() => send({ t: 'start' })}>
            <span>Start</span>
          </button>
        )}
      </footer>
      {picking !== null && (
        <WeaponPicker
          title={picking === 'me' ? 'Your weapon' : `${room.players[picking]?.name} weapon`}
          current={picking === 'me' ? myWeapon : room.players[picking]?.weapon}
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

// Networked match: draws the interpolated server world and streams this player's input.
function NetGame({ client, start, room, match, touch, touchRef, ping, settings, onLeave, onLobby, onRematch }) {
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
      <StageMount />
      {settings.Banners !== 'off' && moves.banners.map((b) => b && <MoveBanner key={b.key} event={b} small={settings.Banners === 'small'} />)}
      {settings.ShowStats && <PerfMeter ping={ping} />}
      <KillFeed feed={match.feed} low={touch} />
      <Hud hud={hud} onHome={onLeave} you={you} online={{ code: room.code, isHost, onLobby, onRematch, vote: room.vote, voteStamp: room, you: room.you }} />
      {isHost && !hud.gg && <button className="sl-btn small hud-lobby" onClick={onLobby}>Lobby</button>}
      <div className="hud-ping">
        <span className="ping-row">you<PingTag ms={ping} /></span>
        {others.map(([i, ms]) => <span key={i} className="ping-row" style={{ color: start.players[i]?.color }}>{start.players[i]?.name}<PingTag ms={ms} /></span>)}
      </div>
      {touch && <div className="rotate-hint" aria-hidden="true">Turn your phone sideways for a wider view</div>}
      {touch && <TouchControls player={0} color={color} mode={start.controlMode} touchRef={touchRef} />}
    </div>
  );
}

