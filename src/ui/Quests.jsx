import { INVITE_COINS, INVITE_LEVEL } from '../game/invites.js';
import { useEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { canEarn, claimQuest, loadQuests, useAccount } from '../account/account.js';
import { COSMETIC, HALLOWEEN_KOS, RARITIES } from '../game/cosmetics/catalog.js';
import { QUESTS, QUEST_BY_ID, WIN_ROUNDS, questText } from '../game/quests.js';
import LookPreview from './LookPreview.jsx';
import { RarityTag } from './Skins.jsx';
import { CoinGlyph, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { uiBurst } from './uiParticles.js';

// Quests (v21): daily and weekly quests paying coins (the server tracks progress and pays on Claim),
// and the special events with their rewards.

const TABS = [['daily', 'Daily'], ['weekly', 'Weekly'], ['special', 'Special']];
const total = (kind) => QUESTS[kind].reduce((n, q) => n + q.coins, 0);

function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}

function Quest({ item, onClaim }) {
  const d = QUEST_BY_ID[item.id];
  const done = item.progress >= d.goal;
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  const claim = async () => {
    setBusy(true);
    try { await onClaim(item.id); ui('go'); const r = ref.current?.getBoundingClientRect(); if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#ffd23f', '#ffffff', '#ffe98a'], n: 40, speed: 700, stars: 0.5 }); } finally { setBusy(false); }
  };
  return (
    <div className={`quest ${item.claimed ? 'claimed' : done ? 'done' : ''}`}>
      <div className="quest-body">
        <b>{questText(d)}</b>
        <div className="shop-progress">
          <div className="shop-bar"><i style={{ width: `${(item.progress / d.goal) * 100}%` }} /></div>
          <span>{item.progress} / {d.goal}</span>
        </div>
      </div>
      <span className="quest-reward"><CoinGlyph size={18} />{d.coins.toLocaleString('en-US')}</span>
      {item.claimed
        ? <span className="quest-claimed">Claimed ✓</span>
        : <button ref={ref} className="sl-btn primary quest-claim" disabled={!done || busy} onClick={claim}>{done ? 'Claim' : 'In progress'}</button>}
    </div>
  );
}

// Special events and what they give.
const EVENTS = [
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
];

function Special({ data, a }) {
  return (
    <div className="quest-events">
      {EVENTS.map((ev) => {
        const c = COSMETIC[ev.key];
        const owned = a.cosmetics.has(ev.key);
        const p = owned ? null : ev.progress(data);
        return (
          <article key={ev.key} className="sl-panel quest-event" style={{ '--rar': RARITIES[c.rarity].color }}>
            <div className="quest-event-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot} /></div>
            <div className="quest-event-body">
              <span className="sl-kicker">{ev.title} · {owned ? 'Earned' : ev.status(data)}</span>
              <h2>{c.name}</h2>
              <RarityTag rarity={c.rarity} />
              <p>{ev.task}</p>
              {p && (
                <div className="shop-progress">
                  <div className="shop-bar"><i style={{ width: `${Math.min(100, (p.value / p.goal) * 100)}%` }} /></div>
                  <span>{p.value.toLocaleString('en-US')} / {p.goal.toLocaleString('en-US')}</span>
                </div>
              )}
              {owned && <span className="quest-claimed">Earned ✓</span>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export default function Quests({ onBack }) {
  const a = useAccount();
  const [tab, setTab] = useState('daily');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const signedIn = canEarn(a) && a.status === 'signed-in';
  useEffect(() => {
    if (!signedIn) return undefined;
    loadQuests().then(setData, (e) => setError(e.message));
    const id = setInterval(() => setNow(Date.now()), 30e3);
    return () => clearInterval(id);
  }, [signedIn]);
  // A new day / week: fetch the fresh quests.
  useEffect(() => {
    if (data && (now >= data.daily.resetsAt || now >= data.weekly.resetsAt)) loadQuests().then(setData, () => {});
  }, [now, data]);
  const claim = async (id) => {
    try { setData(await claimQuest(id)); } catch (e) { setError(e.message); }
  };

  let body;
  if (a.status === 'playtest') body = <p className="sl-note shop-empty">Playtest server: quests are off (the admin has everything).</p>;
  else if (!signedIn) body = <p className="sl-note shop-empty">{a.offline ? 'Can’t reach the game server right now.' : 'Sign in to do quests: every day and every week they pay coins for K.O.s and wins.'}</p>;
  else if (!data) body = <p className="sl-note shop-empty">{error || 'Loading quests…'}</p>;
  else if (tab === 'special') body = <Special data={data.special} a={a} />;
  else {
    const q = data[tab];
    body = (
      <section className="quests">
        <div className="offers-head">
          <div>
            <h2>{tab === 'daily' ? 'Daily quests' : 'Weekly quests'}</h2>
            <p className="sl-note">Worth <CoinGlyph />{total(tab).toLocaleString('en-US')} in all. Wins count in games of {WIN_ROUNDS} or more rounds; games with Instant KO don’t count.</p>
          </div>
          <span className="offers-timer">New quests in <b>{countdown(q.resetsAt - now)}</b></span>
        </div>
        <div className="quest-list">{q.items.map((item) => <Quest key={item.id} item={item} onClaim={claim} />)}</div>
        {error && <p className="sl-note warn">{error}</p>}
      </section>
    );
  }

  return (
    <div className="screen sl-screen quests-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Challenges" title="Quests"
        right={<span className="sl-wallet"><CoinGlyph size={20} />{a.status === 'playtest' ? '∞' : a.coins ?? '–'}</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => {
          const ready = data && k !== 'special' && data[k].items.some((it) => !it.claimed && it.progress >= QUEST_BY_ID[it.id].goal);
          return (
            <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
              {label}{ready && <i className="tab-dot" aria-label="ready to claim" />}
            </button>
          );
        })}
      </nav>
      <main className="shop-main">{body}</main>
    </div>
  );
}
