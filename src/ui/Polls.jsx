import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../account/account.js';
import { timeLeft, usePolls, votePoll } from '../account/polls.js';
import { ui } from '../audio/sound.js';
import { DISCORD_URL } from '../site.js';
import { DiscordLogo, PollIcon } from './icons.jsx';
import { ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { uiBurst } from './uiParticles.js';

// Polls (v32): limited-time community polls (src/game/polls.js). Current polls with their time
// left and a vote on each option (results show once you've voted; you can change your vote while
// it's open), past polls with their winners, and the Discord community.

const TABS = [['current', 'Current'], ['past', 'Past polls']];

// The options as vote buttons, then as result bars.
function Options({ poll, onVote, busy, canVote }) {
  const shown = !!poll.counts;
  const total = poll.total || 0;
  const top = shown ? Math.max(...poll.options.map((o) => poll.counts[o.id] ?? 0)) : 0;
  return (
    <ol className={`poll-options ${shown ? 'shown' : ''}`}>
      {poll.options.map((o, i) => {
        const n = poll.counts?.[o.id] ?? 0;
        const pct = total ? Math.round((n / total) * 100) : 0;
        const mine = poll.yours === o.id;
        const lead = shown && n === top && n > 0;
        return (
          <li key={o.id} style={{ '--i': i }}>
            <button
              className={`poll-option ${mine ? 'mine' : ''} ${lead ? 'lead' : ''}`}
              disabled={!poll.open || !canVote || busy || mine}
              onClick={(e) => onVote(poll, o, e.currentTarget)}
              aria-pressed={mine}
            >
              {shown && <i className="poll-fill" style={{ width: `${pct}%` }} />}
              <span className="poll-icon" aria-hidden="true">{o.icon}</span>
              <span className="poll-label">{o.label}</span>
              {shown ? (
                <span className="poll-pct"><b>{pct}%</b><small>{n} vote{n === 1 ? '' : 's'}</small></span>
              ) : poll.open && canVote && <span className="poll-vote">Vote</span>}
              {mine && <span className="poll-mine" aria-label="Your vote">✓</span>}
              {lead && !poll.open && <span className="poll-crown" aria-label="Winner">👑</span>}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function PollCard({ poll, now, canVote, onAccount }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const vote = async (p, o, el) => {
    setBusy(true); setError('');
    try {
      await votePoll(p.id, o.id);
      ui('go');
      const r = el?.getBoundingClientRect();
      if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#b57bff', '#ff7ac0', '#ffffff', '#ffd23f'], n: 36, speed: 650, stars: 0.5 });
    } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const span = poll.end - poll.start;
  const used = Math.min(1, Math.max(0, (now - poll.start) / span));
  const mine = poll.options.find((o) => o.id === poll.yours);
  const winner = !poll.open && poll.counts && poll.total ? poll.options.reduce((a, b) => ((poll.counts[b.id] ?? 0) > (poll.counts[a.id] ?? 0) ? b : a)) : null;
  return (
    <article className={`sl-panel poll-card ${poll.open ? 'open' : 'closed'}`}>
      <header className="poll-head">
        {poll.open ? <span className="poll-ribbon">⏳ Limited time</span> : <span className="poll-ribbon done">Closed</span>}
        <span className="poll-when">
          {poll.open ? <>Ends in <b>{timeLeft(poll.end - now)}</b></> : <>Ended {new Date(poll.end).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })}</>}
        </span>
      </header>
      {poll.open && <div className="poll-time" aria-hidden="true"><i style={{ width: `${used * 100}%` }} /></div>}
      <h2 className="poll-title">{poll.title}</h2>
      {poll.desc && <p className="poll-desc">{poll.desc}</p>}
      <Options poll={poll} onVote={vote} busy={busy} canVote={canVote} />
      <footer className="poll-foot">
        <span><b>{poll.total.toLocaleString()}</b> vote{poll.total === 1 ? '' : 's'}</span>
        {!poll.open && winner && <span className="poll-winner">Winner: <b>{winner.icon} {winner.label}</b></span>}
        {poll.open && mine && <span>You voted <b>{mine.label}</b> · tap another to change it</span>}
        {poll.open && !mine && canVote && <span>Pick one to see the results so far</span>}
        {poll.open && !canVote && <button className="sl-btn small primary" onClick={onAccount}>Sign in to vote</button>}
      </footer>
      {error && <p className="sl-note warn">{error}</p>}
    </article>
  );
}

function Discord() {
  return (
    <a className="poll-discord" href={DISCORD_URL} target="_blank" rel="noopener noreferrer">
      <span className="poll-discord-logo"><DiscordLogo size={44} /></span>
      <span className="poll-discord-text">
        <b>Join the Discord community to impact the game!</b>
        <small>Suggest ideas, vote on what’s next and hear about new polls first.</small>
      </span>
      <span className="poll-discord-go">Join</span>
    </a>
  );
}

export default function Polls({ onBack, onAccount }) {
  const a = useAccount();
  const s = usePolls();
  const [tab, setTab] = useState('current');
  const [now, setNow] = useState(Date.now());
  const opened = useRef(false);
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30e3); return () => clearInterval(id); }, []);
  // nothing open: start on Past polls
  useEffect(() => {
    if (opened.current || !s.loaded) return;
    opened.current = true;
    if (!s.polls.some((p) => p.open) && s.polls.length) setTab('past');
  }, [s.loaded, s.polls]);
  const canVote = a.status === 'signed-in';
  const current = s.polls.filter((p) => p.open);
  const past = s.polls.filter((p) => !p.open);
  const list = tab === 'current' ? current : past;

  return (
    <div className="screen sl-screen polls-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <div className="polls-glow" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Community" title="Polls" right={current.length > 0 && <span className="poll-ribbon big">⏳ Limited time</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>
            {label}
            {k === 'current' && current.some((p) => !p.yours) && canVote && <i className="tab-dot" aria-label="not voted yet" />}
          </button>
        ))}
      </nav>
      <main className="polls-main">
        <div className="polls-list">
          {!s.loaded && <p className="sl-note">Loading polls…</p>}
          {s.loaded && s.error && !s.polls.length && <p className="sl-note warn">{s.error}</p>}
          {s.loaded && !list.length && !s.error && (
            <div className="sl-panel polls-empty">
              <PollIcon size={56} />
              <h2>{tab === 'current' ? 'No polls right now' : 'No past polls yet'}</h2>
              <p className="sl-note">{tab === 'current' ? 'Polls come back from time to time. Join the Discord to hear about the next one first.' : 'Polls that have closed show up here with their results.'}</p>
            </div>
          )}
          {list.map((p) => <PollCard key={p.id} poll={p} now={now} canVote={canVote} onAccount={onAccount} />)}
        </div>
        <aside className="polls-side">
          <Discord />
          <section className="sl-panel polls-how">
            <h3>How polls work</h3>
            <ul>
              <li><span>🗳️</span>One vote per account. Change it any time before the poll ends.</li>
              <li><span>📊</span>Results show once you’ve voted, and to everyone when it closes.</li>
              <li><span>⏳</span>Polls are limited time, and new ones return later.</li>
              <li><span>🛠️</span>The winners shape what gets added to the game next.</li>
            </ul>
          </section>
        </aside>
      </main>
    </div>
  );
}
