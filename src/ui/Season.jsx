import { useEffect, useState } from 'react';
import { api } from '../account/api.js';
import { authToken, loadProfile, useAccount } from '../account/account.js';
import { COSMETIC, RARITIES } from '../game/cosmetics/catalog.js';
import { SEASON_REWARDS, TIER, TIERS, seasonAt, tierOf } from '../game/seasons.js';
import LookPreview from './LookPreview.jsx';
import { Avatar, RankBadge } from './Profile.jsx';
import { ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// Season (v31): the ranked season in one place, from the main menu's Season tile. Your tier and
// RP, every tier, this season's rewards, how RP works, the top of the Ranked board and your past
// seasons. "Play ranked" goes to Online.

function countdown(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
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
    api('leaderboard', { token: authToken() }).then((d) => setBoard(d.boards?.ranked ?? null), () => setBoard({ top: [], you: null }));
    const id = setInterval(() => setNow(Date.now()), 60e3);
    return () => clearInterval(id);
  }, [signedIn, a.name]);

  const r = profile?.ranked ?? a.profile?.ranked ?? { season: s.n, rp: 0, peak: 0, games: 0, wins: 0 };
  const t = tierOf(r.rp);
  const peak = tierOf(r.peak).index;
  const rewards = SEASON_REWARDS.map((rw) => ({ ...rw, c: COSMETIC[rw.key(s.n)] })).filter((x) => x.c);
  const past = profile?.seasons ?? [];

  return (
    <div className="screen sl-screen season-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Ranked" title={`Season ${s.n}`}
        right={<span className="season-ends">Ends in <b>{countdown(s.end - now)}</b></span>} />
      <main className="season-main">
        <section className="sl-panel season-hero" style={{ '--lv': t.color }}>
          <RankBadge tier={t.key} size={120} />
          <div className="season-hero-text">
            <span className="sl-kicker">{signedIn ? 'Your rank' : 'Ranked'}</span>
            <h2>{t.name}</h2>
            <b className="season-rp">{r.rp.toLocaleString()} RP</b>
            <div className="xp-bar big"><i style={{ width: `${Math.round(t.progress * 100)}%` }} /></div>
            <span className="sl-note">
              {!signedIn ? 'Sign in to get a rank.'
                : t.next ? `${(t.next.min - r.rp).toLocaleString()} RP to ${t.next.name}` : 'You’re at the top tier!'}
              {signedIn && r.games > 0 ? ` · ${r.wins} won of ${r.games} rated matches · best ${r.peak.toLocaleString()} RP` : ''}
            </span>
          </div>
          <button className="sl-ready season-play" onClick={onPlay}><span>Play ranked</span></button>
        </section>

        <section className="sl-panel season-tiers">
          <span className="sl-label">Tiers</span>
          <ol>
            {TIERS.map((x, i) => (
              <li key={x.key} className={`${i === t.index ? 'now' : ''} ${i <= peak && signedIn ? 'reached' : ''}`} style={{ '--lv': x.color }}>
                <RankBadge tier={x.key} size={44} />
                <b>{x.name}</b>
                <small>{x.min.toLocaleString()} RP</small>
                {i === t.index && signedIn && <i className="season-you">you</i>}
              </li>
            ))}
          </ol>
        </section>

        <div className="season-cols">
          <section className="sl-panel season-rewards">
            <span className="sl-label">Season {s.n} rewards</span>
            <p className="sl-note">Only during this season. Once it ends, they can’t be earned any more.</p>
            <div className="season-reward-list">
              {rewards.map(({ tier, c }) => {
                const got = a.cosmetics.has(c.key);
                const need = TIER[tier];
                return (
                  <article key={c.key} className={`season-reward ${got ? 'got' : ''}`} style={{ '--rar': RARITIES[c.rarity].color, '--lv': need.color }}>
                    <div className="season-reward-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot} animate /></div>
                    <div>
                      <span className="season-reward-tier"><RankBadge tier={tier} size={20} />Reach {need.name}</span>
                      <h3>{c.name}</h3>
                      {got ? <span className="quest-claimed">Earned ✓</span> : (
                        <div className="shop-progress">
                          <div className="shop-bar"><i style={{ width: `${Math.min(100, (r.peak / need.min) * 100)}%` }} /></div>
                          <span>{Math.min(r.peak, need.min).toLocaleString()} / {need.min.toLocaleString()} RP</span>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <span className="sl-label">How it works</span>
            <ul className="season-how">
              <li>Online matches with at least one other player count. In Teams 2v2, there must be a player on each side.</li>
              <li>Win: <b>+20 RP</b>, and +5 for each extra player you beat.</li>
              <li>Lose: −5 RP in Bronze, −12 up to Gold, −18 from Platinum.</li>
              <li>Matches with Instant KO, or against CPUs only, don’t count.</li>
              <li>RP starts again at 0 each season. Your best tier stays on your profile.</li>
            </ul>
          </section>

          <section className="sl-panel season-board">
            <span className="sl-label">Top players</span>
            {!board ? <p className="sl-note">Loading…</p> : !board.top.length ? (
              <p className="sl-note">Nobody has played a rated match yet this season. Win one to top the board!</p>
            ) : (
              <ol className="lb-list">
                {board.top.slice(0, 10).map((row) => (
                  <li key={row.rank} className={`lb-row ${row.rank <= 3 ? `lb-top lb-${row.rank}` : ''} ${signedIn && row.name === a.name ? 'lb-me' : ''}`}>
                    <div className="lb-row-btn">
                      <span className="lb-rank">{row.rank}</span>
                      <span className="lb-name"><Avatar avatar={row.avatar} size={28} />{row.name}</span>
                      <span className="lb-value"><span className="lb-rank-val"><RankBadge tier={row.tier} size={22} />{row.value} RP</span></span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {board?.you && board.you.rank > 10 && <p className="sl-note">You’re #{board.you.rank} with {board.you.value} RP.</p>}
            {past.length > 0 && (
              <>
                <span className="sl-label">Your past seasons</span>
                <ul className="pf-seasons">
                  {past.map((h) => <li key={h.season}><RankBadge tier={h.tier} size={22} /> Season {h.season}: <b>{TIER[h.tier].name}</b> <small>best {h.peak} RP</small></li>)}
                </ul>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
