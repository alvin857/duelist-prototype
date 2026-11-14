import { useEffect, useState } from 'react';
import { api } from '../account/api.js';
import { authToken, loadProfile, useAccount } from '../account/account.js';
import { COSMETIC } from '../game/cosmetics/catalog.js';
import { SEASON_DAYS, SEASON_REWARDS, TIER, TIERS, seasonAt, tierOf } from '../game/seasons.js';
import LookPreview from './LookPreview.jsx';
import { Avatar, RankBadge } from './Profile.jsx';
import { ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// Season (v31): the ranked season in one place, from the main menu's Season tile.
//   banner    the season, your tier (big emblem on a light burst), RP and Play ranked
//   rank road every tier on one track: how far you've come, where you are, and the season
//             rewards pinned to the tiers that unlock them
//   rewards   the two season items on display
//   podium    the season's top three, then the rest of the top ten
//   rules     how RP works, at a glance

const DAY = 864e5;
function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
const fmtDay = (t) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }); // seasons run on UTC days

// Where an RP total sits on the road (0–1): tiers evenly spaced, linear within each.
function roadAt(rp) {
  const t = tierOf(rp);
  if (!t.next) return 1;
  return (t.index + t.progress) / (TIERS.length - 1);
}

function RankRoad({ rp, peak, rewards, signedIn, owned }) {
  const at = roadAt(rp);
  const best = roadAt(peak);
  const reached = tierOf(peak).index;
  return (
    <section className="sl-panel season-road">
      <header className="season-sec-head">
        <h2>Rank road</h2>
        <span className="sl-note">Climb by winning online. Rewards unlock at their tier.</span>
      </header>
      <div className="road" style={{ '--at': at, '--best': best }}>
        <div className="road-track"><i className="road-best" /><i className="road-fill" /></div>
        {signedIn && <span className="road-you" style={{ left: `${at * 100}%` }}><b>{rp.toLocaleString()} RP</b></span>}
        <ol className="road-tiers">
          {TIERS.map((x, i) => {
            const rw = rewards.find((r) => r.tier === x.key);
            const got = rw && owned.has(rw.c.key);
            return (
              <li key={x.key} className={`${i <= reached && signedIn ? 'reached' : ''} ${tierOf(rp).index === i && signedIn ? 'now' : ''}`} style={{ '--lv': x.color, left: `${(i / (TIERS.length - 1)) * 100}%` }}>
                {rw && (
                  <span className={`road-reward ${got ? 'got' : ''}`} title={`${rw.c.name}: reach ${x.name}`}>
                    <LookPreview looks={{ [rw.c.slot]: rw.c.key }} focus={rw.c.slot} />
                    <i>{got ? '✓' : '🔒'}</i>
                  </span>
                )}
                <span className="road-node"><RankBadge tier={x.key} size={46} /></span>
                <b>{x.name}</b>
                <small>{x.min.toLocaleString()}</small>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function Podium({ board, me }) {
  if (!board) return <p className="sl-note">Loading…</p>;
  if (!board.top.length) {
    return (
      <div className="podium-empty">
        <span aria-hidden="true">🏆</span>
        <p>Nobody has played a rated match yet this season.<br />Win one and you’re on top!</p>
      </div>
    );
  }
  const [first, second, third] = board.top;
  const step = (row, place) => (row ? (
    <div className={`podium-step p${place} ${row.name === me ? 'me' : ''}`}>
      <Avatar avatar={row.avatar} size={place === 1 ? 64 : 52} ring={TIER[row.tier]?.color} />
      <b>{row.name}</b>
      <span><RankBadge tier={row.tier} size={18} />{row.value.toLocaleString()} RP</span>
      <i className="podium-block">{place}</i>
    </div>
  ) : <div className={`podium-step p${place} vacant`}><i className="podium-block">{place}</i></div>);
  return (
    <>
      <div className="podium">{step(second, 2)}{step(first, 1)}{step(third, 3)}</div>
      {board.top.length > 3 && (
        <ol className="podium-rest" start={4}>
          {board.top.slice(3, 10).map((row) => (
            <li key={row.rank} className={row.name === me ? 'me' : ''}>
              <span className="podium-rank">{row.rank}</span>
              <Avatar avatar={row.avatar} size={26} />
              <b>{row.name}</b>
              <span className="podium-rp"><RankBadge tier={row.tier} size={18} />{row.value.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
      {board.you && board.you.rank > 10 && <p className="sl-note podium-you">You’re #{board.you.rank} with {board.you.value.toLocaleString()} RP</p>}
    </>
  );
}

export default function Season({ onBack, onPlay }) {
  const a = useAccount();
  const s = seasonAt();
  const [profile, setProfile] = useState(null);
  const [board, setBoard] = useState(null);
  const [now, setNow] = useState(Date.now());
  const signedIn = a.status === 'signed-in';
  useEffect(() => {
    if (signedIn) loadProfile(a.name).then(setProfile, () => {});
    api('leaderboard', { token: authToken() }).then((d) => setBoard(d.boards?.ranked ?? { top: [], you: null }), () => setBoard({ top: [], you: null }));
    const id = setInterval(() => setNow(Date.now()), 60e3);
    return () => clearInterval(id);
  }, [signedIn, a.name]);

  const r = profile?.ranked ?? a.profile?.ranked ?? { rp: 0, peak: 0, games: 0, wins: 0 };
  const t = tierOf(r.rp);
  const rewards = SEASON_REWARDS.map((rw) => ({ ...rw, c: COSMETIC[rw.key(s.n)] })).filter((x) => x.c);
  const past = profile?.seasons ?? [];
  const elapsed = Math.min(1, (now - s.start) / (SEASON_DAYS * DAY));
  const rate = r.games ? Math.round((r.wins / r.games) * 100) : null;

  return (
    <div className="screen sl-screen season-screen" style={{ '--lv': t.color }}>
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <div className="season-glow" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Ranked" title={`Season ${s.n}`} />
      <main className="season-main">
        <section className="season-banner">
          <div className="season-emblem" aria-hidden="true">
            <i className="season-rays" />
            <RankBadge tier={t.key} size={150} />
          </div>
          <div className="season-banner-text">
            <span className="season-chip">Season {s.n} · {fmtDay(s.start)} – {fmtDay(s.end - DAY)}</span>
            <span className="sl-kicker">{signedIn ? 'Your rank' : 'Ranked play'}</span>
            <h2>{signedIn ? t.name : 'Climb the ranks'}</h2>
            {signedIn ? (
              <>
                <div className="season-rp"><b>{r.rp.toLocaleString()}</b><span>RP</span></div>
                <div className="season-next">
                  <div className="season-bar"><i style={{ width: `${Math.round(t.progress * 100)}%` }} /></div>
                  <span>{t.next ? <>{(t.next.min - r.rp).toLocaleString()} RP to <b style={{ color: t.next.color }}>{t.next.name}</b></> : 'Top tier reached!'}</span>
                </div>
              </>
            ) : <p className="season-sub">Sign in, then win online matches against other players to earn RP.</p>}
          </div>
          <div className="season-banner-side">
            <button className="sl-ready season-play" onClick={onPlay}><span>Play ranked</span></button>
            <div className="season-clock">
              <div className="season-clock-top"><span>Season ends in</span><b>{countdown(s.end - now)}</b></div>
              <div className="season-clock-bar"><i style={{ width: `${Math.round(elapsed * 100)}%` }} /></div>
            </div>
            {signedIn && (
              <dl className="season-stats">
                <div><dt>Rated</dt><dd>{r.games}</dd></div>
                <div><dt>Win rate</dt><dd>{rate === null ? '–' : `${rate}%`}</dd></div>
                <div><dt>Best</dt><dd>{r.peak.toLocaleString()}</dd></div>
              </dl>
            )}
          </div>
        </section>

        <RankRoad rp={r.rp} peak={r.peak} rewards={rewards} signedIn={signedIn} owned={a.cosmetics} />

        <div className="season-cols">
          <section className="sl-panel season-rewards">
            <header className="season-sec-head">
              <h2>Season {s.n} rewards</h2>
              <span className="sl-note">Only this season</span>
            </header>
            <div className="season-reward-list">
              {rewards.map(({ tier, c }) => {
                const got = a.cosmetics.has(c.key);
                const need = TIER[tier];
                const pct = Math.min(100, (r.peak / need.min) * 100);
                return (
                  <article key={c.key} className={`season-reward ${got ? 'got' : ''}`} style={{ '--lv': need.color }}>
                    <div className="season-reward-art">
                      <LookPreview looks={{ [c.slot]: c.key }} focus="full" animate />
                      <span className="season-reward-tag"><RankBadge tier={tier} size={22} />{need.name}</span>
                    </div>
                    <h3>{c.name}</h3>
                    <small>{c.slot === 'cape' ? 'Cape' : 'Charm'}</small>
                    {got ? <span className="season-reward-done">Earned ✓</span> : (
                      <div className="season-reward-prog">
                        <div className="season-bar thin"><i style={{ width: `${pct}%` }} /></div>
                        <span>{Math.min(r.peak, need.min).toLocaleString()} / {need.min.toLocaleString()} RP</span>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="sl-panel season-top">
            <header className="season-sec-head">
              <h2>Top players</h2>
              <span className="sl-note">This season</span>
            </header>
            <Podium board={board} me={signedIn ? a.name : null} />
          </section>
        </div>

        <section className="season-rules">
          <div><b>+20</b><span>RP for a win against other players</span></div>
          <div><b>+5</b><span>more for each extra player you beat</span></div>
          <div><b>−5 to −18</b><span>for a loss (only −5 in Bronze)</span></div>
          <div><b>{SEASON_DAYS / 7} weeks</b><span>per season; RP starts again at 0</span></div>
          <p>Online matches with at least one other player count (in Teams 2v2, one on each side). Matches with Instant KO or only CPUs don’t.</p>
        </section>

        {past.length > 0 && (
          <section className="sl-panel season-past">
            <header className="season-sec-head"><h2>Past seasons</h2></header>
            <ul>
              {past.map((h) => (
                <li key={h.season} style={{ '--lv': TIER[h.tier].color }}>
                  <RankBadge tier={h.tier} size={40} />
                  <span><small>Season {h.season}</small><b>{TIER[h.tier].name}</b></span>
                  <em>best {h.peak.toLocaleString()} RP</em>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
