import { useEffect, useMemo, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { canEarn, claimQuest, claimStreak, coinText, loadQuests, nextChapter, openChest, swapQuest, useAccount } from '../account/account.js';
import { COLORS } from '../game/engine.js';
import { COSMETIC, HALLOWEEN_KOS, RARITIES } from '../game/cosmetics/catalog.js';
import { cratePool } from '../game/economy.js';
import { INVITE_COINS, INVITE_LEVEL } from '../game/invites.js';
import { CHEST_CRATE, QUEST_BY_ID, TALE, TALE_CHARM, TALE_END, questTotal } from '../game/quests.js';
import { TIER, seasonAt } from '../game/seasons.js';
import { Tavern } from '../game/tavern.js';
import { onCrazyGames } from '../site.js';
import { Crowd } from './crowd.js';
import LookPreview, { mannequin } from './LookPreview.jsx';
import { WeaponPreview } from './Previews.jsx';
import RoomView from './RoomView.jsx';
import { Opening } from './Shop.jsx';
import { RarityTag } from './Skins.jsx';
import { CoinGlyph, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { tavernBits } from './tavernBits.js';
import { uiBurst } from './uiParticles.js';
import './lockers.css';
import './tavern.css';

// Quests (v21; v40: a tavern, laid out like the locker room and the shop).
//   the tavern   a live room (game/tavern.js) with four spots. What hangs there is yours: the notes,
//                the streak's lanterns, the chest and the posters
//   the bench    a tab per spot, and the barkeep's word on it
//   the wall     daily   your four notes for today, the lanterns and the chest (game/quests.js)
//                weekly  four bigger notes;   tale  the Barkeep's Tale;   wanted  the special events
// The server deals the notes, tracks the progress and pays.

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, calm() ? 0 : ms));
const fmt = (n) => n.toLocaleString('en-US');
function burst(el, colors = ['#ffd23f', '#ffffff', '#ffe98a']) {
  const r = el?.getBoundingClientRect();
  if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors, n: 44, speed: 720, stars: 0.5 });
}
function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
const finished = (it) => it.progress >= QUEST_BY_ID[it.id].goal;
const stateOf = (it) => (it.claimed ? 'claimed' : finished(it) ? 'done' : 'open');

// What a note's about, in ink (its weapon, if it's for one).
const DOODLES = {
  kos: 'M20 14l-6 -6M40 14l6 -6M30 10V3M18 34a12 13 0 1 1 24 0c0 5-3 6-3 10H21c0-4-3-5-3-10M24 44v7M30 44v7M36 44v7M25 31l3 4M28 31l-3 4M33 31l3 4M36 31l-3 4',
  'cat:melee': 'M14 46L42 12l5-2-1 5-28 35zM12 38l12 11M15 47l-6 7M46 46L33 31M27 23L18 12l-5-2 1 5 9 11M48 38L36 49M45 47l6 7',
  'cat:ranged': 'M18 8c22 6 22 38 0 44M18 8v44M8 30h42M44 24l7 6-7 6M8 30l-5-5M8 30l-5 5',
  airKos: 'M30 10a5 5 0 1 0 .1 0M30 20l-3 14M27 34l-12 4M27 34l8 8 8-6M29 24l12-8M29 24l-12-4M14 54h10M36 54h10M30 50v-4',
  ringOuts: 'M4 34h26v18M30 34v18M42 18a5 5 0 1 0 .1 0M43 28l5 12M48 40l8-5M48 40l3 10M44 31l-9 2M45 32l10-6M36 8c8-4 14-2 18 6',
  lowKos: 'M30 52C8 36 8 14 22 14c5 0 8 5 8 5s3-5 8-5c14 0 14 22-8 38M30 19l-5 9 9 6-6 9',
  flawless: 'M30 6l20 7v16c0 12-9 20-20 25C19 49 10 41 10 29V13zM21 30l7 7 12-14',
  trick: 'M30 5l6 16 17 1-13 11 4 17-14-9-14 9 4-17L7 22l17-1zM52 46v8M48 50h8M6 8v6M3 11h6',
  wins: 'M18 8h24v14c0 9-5 14-12 14s-12-5-12-14zM18 12H9c0 10 4 13 10 14M42 12h9c0 10-4 13-10 14M30 36v9M20 52h20M23 45h14',
  invites: 'M18 14a5 5 0 1 0 .1 0M18 24v15M18 39l-6 13M18 39l6 13M42 14a5 5 0 1 0 .1 0M42 24v15M42 39l-6 13M42 39l6 13M18 29l12 2 12-2M18 29l-9 6M42 29l9 6',
};
Object.assign(DOODLES, { partyWins: DOODLES.invites, freshWins: DOODLES.wins, withs: DOODLES['cat:melee'] });
const Doodle = ({ q }) => (
  <div className="tv-doodle" aria-hidden="true">
    {q.needs ? <WeaponPreview weaponKey={q.needs} color={COLORS[0]} /> : <svg viewBox="0 0 60 60"><path d={DOODLES[q.kind] ?? DOODLES.trick} /></svg>}
  </div>
);

const Bar = ({ value, goal, unit = '' }) => (
  <div className="tv-bar">
    <div><i style={{ width: `${Math.min(100, (value / goal) * 100)}%` }} /></div>
    <span>{fmt(value)} / {fmt(goal)}{unit && ` ${unit}`}</span>
  </div>
);

// A note on the board. Finished, it's stamped; claimed, it's torn off.
function Note({ item, i, canSwap, onClaim, onSwap }) {
  const d = QUEST_BY_ID[item.id], state = stateOf(item);
  const [busy, setBusy] = useState(null); // 'claim' | 'rip' | 'swap'
  const ref = useRef(null);
  const claim = async () => {
    setBusy('claim');
    await onClaim(item.id, async () => { setBusy('rip'); ui('go'); burst(ref.current); await wait(620); });
    setBusy(null);
  };
  const swap = async () => { setBusy('swap'); await onSwap(item.id); setBusy(null); };
  if (state === 'claimed') {
    return <article className="tv-slot paid"><div className="tv-scrap" style={{ '--i': i }}><i className="tv-pin" /><b><CoinGlyph size={15} />{fmt(d.coins)} paid</b><span>{d.text}</span></div></article>;
  }
  return (
    <article className="tv-slot">
      <div ref={ref} className={`tv-note ${state} ${busy === 'rip' ? 'rip' : ''}`} style={{ '--i': i, '--turn': `${[-1.2, 0.9, 1.1, -0.8][i % 4]}deg` }}>
        <i className="tv-pin" />
        <b className="tv-task">{d.text}</b>
        {d.hint && <small>{d.hint}</small>}
        <Doodle q={d} />
        <Bar value={item.progress} goal={d.goal} />
        <div className="tv-foot">
          <span className="tv-pay"><CoinGlyph size={18} />{fmt(d.coins)}</span>
          {state === 'done' ? <button className="sl-btn primary" onClick={claim} disabled={!!busy}>Claim</button>
            : canSwap && <button className="tv-swap" onClick={swap} disabled={!!busy}>Swap</button>}
        </div>
        {state === 'done' && <i className="tv-wax" aria-hidden="true">✓</i>}
      </div>
    </article>
  );
}

// v31: the login streak: a lantern for each day of the week it's in (1–7, 8–14, …).
function Lanterns({ streak, onClaim }) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const claim = async () => { setBusy(true); if (await onClaim()) { ui('go'); burst(ref.current, ['#ff8a3d', '#ffd23f', '#ffffff']); } setBusy(false); };
  const base = streakBase(streak);
  return (
    <section className="tv-streak" aria-label="Login streak">
      <ol>
        {streak.rewards.map((c, i) => {
          const day = base + i + 1, lit = day <= streak.days, next = day === streak.nextDay && !streak.claimed;
          return (
            <li key={day} className={`${lit ? 'lit' : ''} ${next ? 'next' : ''}`}>
              <i aria-hidden="true" /><span>Day {day}</span><b><CoinGlyph size={12} />{c}</b>
            </li>
          );
        })}
      </ol>
      <div className="tv-streak-foot">
        <p><b>{streak.days}-day streak.</b> Light a lantern every day{streak.charm ? '' : ': seven in a row and the Streak Flame charm is yours'}. Best: {streak.best}.</p>
        <button ref={ref} className="sl-btn primary" disabled={busy || streak.claimed} onClick={claim}>{streak.claimed ? 'Lit for today' : <>Light it <CoinGlyph size={16} />{streak.next}</>}</button>
      </div>
    </section>
  );
}
const streakBase = (s) => Math.floor((Math.max(1, s.claimed ? s.days : s.days + 1) - 1) / 7) * 7;

function Tale({ tale, onNext }) {
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const next = async () => { setBusy(true); if (await onNext()) { ui('go'); burst(ref.current); } setBusy(false); };
  const over = tale.at >= TALE.length, charm = COSMETIC[TALE_CHARM];
  return (
    <section className="tv-tale">
      <article className="tv-prize" style={{ '--rar': RARITIES[charm.rarity].color }}>
        <div className="tv-prize-art"><LookPreview looks={{ charm: TALE_CHARM }} focus="charm" /></div>
        <div><span>{over ? 'Yours' : 'At the end of the tale'}</span><h3>{charm.name}</h3><p>{charm.desc}</p></div>
      </article>
      <ol>
        {TALE.map((c, i) => {
          const state = i < tale.at ? 'past' : i === tale.at ? 'now' : 'later';
          return (
            <li key={c.title} className={state}>
              <h3><span>{i + 1}</span>{state === 'later' ? 'To be told…' : c.title}</h3>
              {state !== 'later' && <p className="tv-say">“{c.say}”</p>}
              {state === 'now' && (
                <>
                  <b className="tv-task">{c.text}</b>
                  {c.hint && <small>{c.hint}</small>}
                  <Bar value={tale.progress} goal={c.goal} />
                  <button ref={ref} className="sl-btn primary" disabled={busy || tale.progress < c.goal} onClick={next}>{i === TALE.length - 1 ? 'Finish the tale' : 'Turn the page'}</button>
                </>
              )}
            </li>
          );
        })}
        {over && <li className="now"><h3>The end</h3><p className="tv-say">“{TALE_END}”</p></li>}
      </ol>
    </section>
  );
}

// Special events and what they give.
const season = seasonAt().n;
const EVENTS = [
  {
    key: `season${season}Charm`, title: `Ranked Season ${season}`,
    task: `Reach ${TIER.silver.name} in ranked online matches this season (win against other players to earn RP).`,
    progress: (s) => (s.ranked ? { value: Math.min(s.ranked.peak, TIER.silver.min), goal: TIER.silver.min, unit: 'RP' } : null),
    status: (s) => (s.ranked ? `${Math.max(0, Math.ceil((s.ranked.ends - Date.now()) / 864e5))} days left this season` : 'This season'),
  },
  {
    key: `season${season}Cape`, title: `Ranked Season ${season}`,
    task: `Reach ${TIER.gold.name} in ranked online matches this season.`,
    progress: (s) => (s.ranked ? { value: Math.min(s.ranked.peak, TIER.gold.min), goal: TIER.gold.min, unit: 'RP' } : null),
    status: (s) => (s.ranked ? `${Math.max(0, Math.ceil((s.ranked.ends - Date.now()) / 864e5))} days left this season` : 'This season'),
  },
  {
    key: 'streakCharm', title: 'Login streak',
    task: 'Claim your daily login reward 7 days in a row.',
    progress: (s, all) => (all?.streak ? { value: Math.min(7, all.streak.best), goal: 7, unit: 'days' } : null),
    status: () => 'Always on',
  },
  {
    key: 'ghostCape', title: 'Halloween',
    task: `Score ${HALLOWEEN_KOS.toLocaleString('en-US')} K.O.s during October (1-player and online games both count).`,
    progress: (s) => (s.october ? { value: s.halloweenKos, goal: HALLOWEEN_KOS } : null),
    status: (s) => (s.october ? 'On now, until the end of October' : 'Comes back in October'),
  },
  {
    key: 'testerCape', title: 'Early tester',
    task: 'Connect a Google account to your Stickmen Party account (Settings → Account).',
    progress: () => null,
    status: () => 'Always on',
  },
  {
    key: 'friendshipCharm', title: 'Invite a Friend',
    task: `Give a friend your invite code (Account tab). When you both reach level ${INVITE_LEVEL}, you each get the charm and ${INVITE_COINS.toLocaleString('en-US')} coins.`,
    progress: () => null,
    status: () => 'Always on',
  },
  {
    key: 'boosterCape', title: 'Discord booster',
    task: 'Boost the Stickmen Party Discord server and post your player name there. The cape is yours while you boost.',
    progress: () => null,
    status: () => 'Always on',
  },
].filter((e) => !(onCrazyGames() && e.key === 'testerCape')); // no Google sign-in on CrazyGames

// What a poster still needs to know comes from the server (data); signed out, it just hangs there.
function Wanted({ data, a }) {
  return (
    <section className="tv-posters">
      {events(a).map((ev) => {
        const c = COSMETIC[ev.key], owned = a.cosmetics.has(ev.key), s = data?.special ?? {};
        const p = owned ? null : ev.progress(s, data);
        return (
          <article key={ev.key} className={`tv-poster ${owned ? 'won' : ''}`} style={{ '--rar': RARITIES[c.rarity].color }}>
            <i className="tv-pin" />
            <strong>{owned ? 'Caught' : 'Wanted'}</strong>
            <div className="tv-poster-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot} />{owned && <em>Yours</em>}</div>
            <h3>{c.name}</h3>
            <RarityTag rarity={c.rarity} />
            <p>{ev.task}</p>
            {p && <Bar value={p.value} goal={p.goal} unit={p.unit} />}
            <small>{ev.title} · {owned ? 'Earned' : ev.status(s)}</small>
          </article>
        );
      })}
    </section>
  );
}
// The ones still out there first.
const events = (a) => { const l = EVENTS.filter((e) => COSMETIC[e.key]); return [...l.filter((e) => !a.cosmetics.has(e.key)), ...l.filter((e) => a.cosmetics.has(e.key))]; };

const SPOTS = [
  { key: 'daily', name: 'Daily board', tab: 'Daily', tint: '#ffd23f', line: 'Four fresh notes every morning. Don’t fancy one? Swap it.' },
  { key: 'weekly', name: 'Weekly board', tab: 'Weekly', tint: '#7fd08a', line: 'Bigger jobs, bigger purses. You’ve got till Monday.' },
  { key: 'tale', name: 'The Barkeep’s Tale', tab: 'Tale', tint: '#f5a85c', line: 'Pull up a stool. My lantern’s gone missing, and I could use a hand.' },
  { key: 'wanted', name: 'Wanted', tint: '#ff7a6e', line: 'Rare things, these. You won’t find them in any shop.' },
];
const KEYS = SPOTS.map((s) => s.key);
const CAST = { tale: ['#e0a05a', { hat: 'chefHat', gloves: 'cuffGloves' }] };

export default function Quests({ onBack }) {
  const a = useAccount();
  const [at, setAt] = useState('daily');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [prize, setPrize] = useState(null); // the chest is open: { weapon, pool }
  const api = useRef(null), root = useRef(null), wall = useRef(null);
  const signedIn = canEarn(a) && a.status === 'signed-in';
  useEffect(() => {
    if (!signedIn) { setData(null); return undefined; }
    loadQuests().then(setData, (e) => setError(e.message));
    const id = setInterval(() => setNow(Date.now()), 30e3);
    return () => clearInterval(id);
  }, [signedIn]);
  // A new day / week: fetch the fresh notes.
  useEffect(() => {
    if (data && (now >= data.daily.resetsAt || now >= data.weekly.resetsAt)) loadQuests().then(setData, () => {});
  }, [now, data]);
  useEffect(() => { api.current?.wear(a.looks); }, [a.looks]);

  // The room shows how things stand.
  const bits = useMemo(() => tavernBits({
    daily: data?.daily.items.map(stateOf) ?? [], weekly: data?.weekly.items.map(stateOf) ?? [],
    lit: data?.streak ? data.streak.days - streakBase(data.streak) : 0,
    chest: !data ? 'shut' : data.chest.open ? 'open' : data.chest.claimed === data.chest.of ? 'ready' : 'shut',
    told: !!data && data.tale.at >= TALE.length,
    posters: events(a).slice(0, 3).map((e) => [COSMETIC[e.key], a.cosmetics.has(e.key)]),
  }), [data, a.cosmetics]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api.current?.show(bits); }, [bits]);

  const arrive = (key) => { setAt(key); setError(''); wall.current?.scrollTo(0, 0); };
  const live = useRef(arrive);
  live.current = arrive;
  const visit = (key) => { if (!key) return; if (key !== at) arrive(key); api.current?.goTo(key); };
  const make = () => {
    const room = new Tavern({ looks: a.looks, poser: mannequin, stalls: KEYS, at, onArrive: (k) => live.current(k) });
    room.crowd = new Crowd(KEYS.map((key) => ({ key, x: room.x(key) })), { keepers: CAST, people: 0.6, end: room.x('wanted') + 9 });
    room.calm = calm();
    room.show(bits);
    return room;
  };

  // Ask the server for something; `then` plays before the new state shows. Resolves to whether it worked.
  const ask = async (call, then) => {
    setError('');
    try {
      const res = await call();
      if (then) await then(res);
      setData(res);
      return true;
    } catch (e) { setError(e.message); return false; }
  };
  const claim = (id, rip) => ask(() => claimQuest(id), () => { api.current?.thanks(at); return rip(); });
  const [opening, setOpening] = useState(false);
  const chestRef = useRef(null);
  const chest = async () => {
    setOpening(true);
    const pool = cratePool(CHEST_CRATE, a.owned);
    await ask(openChest, (res) => {
      api.current?.thanks('daily');
      if (res.weapon) setPrize({ weapon: res.weapon, pool }); else { ui('go'); burst(chestRef.current); }
    });
    setOpening(false);
  };

  const here = SPOTS.find((s) => s.key === at);
  const ready = data && {
    daily: data.daily.items.some((it) => stateOf(it) === 'done') || !data.streak.claimed || (data.chest.claimed === data.chest.of && !data.chest.open),
    weekly: data.weekly.items.some((it) => stateOf(it) === 'done'),
    tale: data.tale.at < TALE.length && data.tale.progress >= TALE[data.tale.at].goal,
  };
  const left = (kind) => { const n = data[kind].items.filter((it) => !it.claimed).length; return n ? `${n} to do` : 'All done'; };
  const won = EVENTS.filter((e) => a.cosmetics.has(e.key)).length;
  const count = {
    daily: data ? left('daily') : 'Every day', weekly: data ? left('weekly') : 'Every week',
    tale: data ? (data.tale.at < TALE.length ? `Chapter ${data.tale.at + 1} of ${TALE.length}` : 'Finished') : `${TALE.length} chapters`,
    wanted: `${won} of ${EVENTS.length} caught`,
  };

  let body;
  const sign = (text) => <div className="tv-board"><div className="tv-slot wide"><div className="tv-note" style={{ '--i': 0, '--turn': '-0.8deg' }}><i className="tv-pin" /><p className="tv-task">{text}</p></div></div></div>;
  if (at === 'wanted') body = <Wanted data={data} a={a} />;
  else if (a.status === 'playtest') body = sign('Playtest server: quests are off (the admin has everything).');
  else if (!signedIn) body = sign(a.offline ? 'Can’t reach the game server right now.' : 'Sign in to take on quests. They pay coins for K.O.s, wins and weapon tricks, with new ones every day and every week.');
  else if (!data) body = sign(error || 'Pinning up your notes…');
  else if (at === 'tale') body = <Tale tale={data.tale} onNext={() => ask(nextChapter, () => api.current?.thanks('tale'))} />;
  else {
    const q = data[at];
    body = (
      <>
        {at === 'daily' && <Lanterns streak={data.streak} onClaim={() => ask(claimStreak)} />}
        <div className="tv-board">
          {q.items.map((it, i) => <Note key={it.id} item={it} i={i} canSwap={data.swap} onClaim={claim} onSwap={(id) => ask(() => swapQuest(id))} />)}
        </div>
        <p className="tv-rules">{data.swap ? 'You can swap one note a day, daily or weekly. ' : 'You’ve used today’s swap. '}Games with Instant KO don’t count, and weapon tricks need Arcade controls.</p>
      </>
    );
  }
  const c = data?.chest, full = c && c.claimed === c.of;

  return (
    <div className="screen sl-screen lr tv" ref={root}>
      <StageMount />
      <section className="lr-range" aria-label="The tavern">
        <RoomView api={api} make={make} opts={{ tags: 'emotes', plates: true }} paused={!!prize} onPoint={(room, x) => visit(room.stallAt(x))}
          label="The tavern. Walk with your game keys, or press something to go to it." />
        <ScreenHeader onBack={onBack} kicker="The Crooked Lantern" title="Quests" right={<span className="sl-wallet"><CoinGlyph size={20} />{coinText(a)}</span>} />
        <div className="lr-over">
          <div className="lr-name" key={at}>
            <span>{data && (at === 'daily' || at === 'weekly') ? `New notes in ${countdown(data[at].resetsAt - now)}` : 'The Crooked Lantern'}</span>
            <h2>{here.name}</h2>
          </div>
        </div>
      </section>

      <section className="lr-bench" aria-label="Around the tavern">
        <div className="lr-moves" role="tablist">
          {SPOTS.map((s) => (
            <button key={s.key} role="tab" data-spot={s.key} aria-selected={at === s.key} className={`lr-move ${at === s.key ? 'on' : ''}`} style={{ '--tint': s.tint }} onClick={() => visit(s.key)}>
              <b>{s.tab ?? s.name}</b><small>{count[s.key]}</small>
              {ready?.[s.key] && <u className="tv-dot" aria-label="Something to claim" />}
            </button>
          ))}
        </div>
        <div className="lr-info">
          <div className="lr-text">
            <p className="tv-line">“{at === 'tale' && data?.tale.at >= TALE.length ? 'There’s my hero. The usual?' : here.line}”</p>
            {error && data ? <p className="sl-note warn" role="alert">{error}</p>
              : (at === 'daily' || at === 'weekly') && <p><small>{fmt(questTotal(at))} coins in all{at === 'daily' && `, and a chest for doing all four`}.</small></p>}
          </div>
          {at === 'daily' && c && (
            <div className="lr-act">
              <button ref={chestRef} className={`sl-btn ${full && !c.open ? 'primary' : ''}`} disabled={!full || c.open || opening} onClick={chest}>{c.open ? 'Chest opened' : 'Open the chest'}</button>
              <p className="sl-note">{c.open ? 'Another one tomorrow.' : full ? (c.coins ? `${c.coins} coins inside` : 'A weapon you don’t own yet') : `${c.claimed} of ${c.of} notes claimed`}</p>
            </div>
          )}
        </div>
      </section>

      <section className={`lr-lockers tv-wall at-${at}`} aria-label={here.name} ref={wall}>{body}</section>
      {prize && <Opening crate={CHEST_CRATE} kicker="Today’s chest" result={prize} pool={prize.pool} onClose={() => setPrize(null)} />}
    </div>
  );
}
