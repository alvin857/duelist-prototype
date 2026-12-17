import { useEffect, useMemo, useRef, useState } from 'react';
import { CoinGlyph } from './sleek.jsx';
import { uiBurst, uiConfetti, uiParticlesActive } from './uiParticles.js';
import { setResults, stageAnnounce } from './stage/stage.js';
import { useStageReady } from './stage/StageMount.jsx';
import { WeaponPreview } from './Previews.jsx';
import { LevelBadge, RankedLine } from './Profile.jsx';
import LookPreview from './LookPreview.jsx';
import { levelColor, levelInfo } from '../game/levels.js';

const HomeGlyph = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 11 L12 4 L20 11 M6.5 9.5 V20 H17.5 V9.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" /></svg>
);
const PauseGlyph = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="6.5" y="5" width="3.6" height="14" fill="currentColor" /><rect x="13.9" y="5" width="3.6" height="14" fill="currentColor" /></svg>
);

// Confetti for the match winner: PixiJS paper (uiParticles.js) that flutters and flips, or the
// pure CSS fallback (random layout per mount) when the Pixi overlay is off.
function Confetti({ colors }) {
  const pixi = useMemo(() => uiParticlesActive(), []);
  useEffect(() => (pixi ? uiConfetti(colors) : undefined), [pixi, colors.join()]);
  const bits = useMemo(() => (pixi ? [] : Array.from({ length: 60 }, (_, i) => ({
    '--x': `${Math.random() * 100}%`, '--c': colors[i % colors.length] ?? '#fff', '--d': `${2.2 + Math.random() * 2}s`,
    '--delay': `${-Math.random() * 4}s`, '--drift': `${(Math.random() - 0.5) * 200}px`, '--r': `${Math.random() * 1080 - 540}deg`,
  }))), [pixi, colors.join()]);
  if (pixi) return null;
  return <div className="confetti" aria-hidden="true">{bits.map((st, i) => <i key={i} style={st} />)}</div>;
}

const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

// Particle bursts on the HUD: a point scored, a round banner, the GG title.
function useHudBursts(hud, centerRef, bannerRef, ggRef, ggOpen) {
  const prev = useRef(hud.score);
  const scoreKey = hud.score.join();
  useEffect(() => {
    const old = prev.current;
    prev.current = hud.score;
    const els = centerRef.current?.querySelectorAll('.hud-score') ?? [];
    hud.score.forEach((s, i) => {
      if (old[i] === undefined || s <= old[i] || !els[i]) return;
      const [x, y] = centre(els[i]);
      const c = hud.players[i]?.color ?? '#ffffff';
      uiBurst(x, y, { colors: [c, '#ffffff', c], n: 22, speed: 520, stars: 0.35 });
    });
  }, [scoreKey]);
  useEffect(() => {
    if (!hud.banner || hud.gg || !bannerRef.current) return;
    const [x, y] = centre(bannerRef.current);
    uiBurst(x, y, { colors: ['#ffe23c', '#ffffff', '#38f2ff'], n: 34, speed: 760, stars: 0.4 });
  }, [hud.banner, scoreKey]);
  useEffect(() => {
    if (!hud.gg || !ggOpen || !ggRef.current) return;
    const [x, y] = centre(ggRef.current);
    uiBurst(x, y, { colors: [hud.gg.color, '#38f2ff', '#ffffff', '#ffe23c'], n: 60, speed: 950, stars: 0.45 });
  }, [!!hud.gg, ggOpen]);
}

// With the PixiJS stage: round calls go to its announcer (READY? / GO! / bands), and the match end
// plays "GAME!" before the results overlay comes up over a winner-coloured burst.
function useStageCalls(hud, stage) {
  const [ggOpen, setGgOpen] = useState(false);
  const scoreKey = hud.score.join();
  useEffect(() => {
    if (!stage || !hud.banner || hud.gg) return;
    const b = hud.banner;
    if (b === 'READY') stageAnnounce('ready', 'READY?');
    else if (b === 'GO!') stageAnnounce('go', 'GO!');
    else if (b === 'SUDDEN DEATH!') stageAnnounce('sudden', 'SUDDEN DEATH!');
    else stageAnnounce('band', b, hud.bannerColor ?? '#2f8fe0');
  }, [stage, hud.banner, scoreKey]);
  useEffect(() => {
    if (!hud.gg) { setGgOpen(false); setResults(null); return undefined; }
    if (!stage) { setGgOpen(true); return undefined; }
    stageAnnounce('game', 'GAME!', hud.gg.color);
    const id = setTimeout(() => { setGgOpen(true); setResults(hud.gg.color); }, 1700);
    return () => clearTimeout(id);
  }, [!!hud.gg, stage]);
  useEffect(() => () => setResults(null), []);
  return ggOpen;
}

// Seconds left in the rematch vote, ticking down locally between room updates.
function useVoteLeft(vote, stamp) {
  const ref = useRef({ stamp: null, at: null });
  const [, setT] = useState(0);
  if (ref.current.stamp !== stamp) ref.current = { stamp, at: vote ? Date.now() + vote.left : null };
  useEffect(() => {
    if (!vote) return undefined;
    const id = setInterval(() => setT((t) => t + 1), 500);
    return () => clearInterval(id);
  }, [vote]);
  return ref.current.at === null ? null : Math.max(0, Math.ceil((ref.current.at - Date.now()) / 1000));
}

// In-game overlay after the wiki screenshots: home icon top-left, outlined pause button
// top-centre, big outlined numbers for the score (one per fighter, in their colour), "GG" in cyan
// block letters at match end. Online matches have no pause; the overlay offers leave / lobby.
// reward (bot games, v11): the coins the match paid out ({ coins, parts, mult }), 'pending' while
// the server answers, or a { note } when nothing could be earned.
// Difficulty bonus and the rules that cut the pay (Instant KO or a bot with a chosen weapon: none, damage above ×1: half).
function rewardNote(r) {
  const rule = r.rule ?? 1;
  const diff = rule ? r.mult / rule : 1;
  return `${diff > 1 ? ` · ×${+diff.toFixed(2)}` : ''}${r.fixedBot ? ' · bot must have random weapons to earn coins' : rule === 0 ? ' · Instant KO pays no coins' : rule < 1 ? ' · halved: damage above ×1' : ''}`;
}

export function RewardLine({ reward }) {
  if (!reward) return null;
  if (reward === 'pending') return <div className="sl-reward muted"><span>Counting coins…</span></div>;
  if (reward.note) return <div className="sl-reward muted"><span>{reward.note}</span></div>;
  const detail = reward.parts.filter(([, c]) => c > 0).map(([l, c]) => `${l} ${+c.toFixed(1)}`).join(' · ');
  return (
    <>
      <div className="sl-reward">
        <CoinGlyph size={26} /><b>+{reward.coins}</b>
        <span>{detail || 'nothing this time'}{rewardNote(reward)}</span>
      </div>
      <XpLine reward={reward} />
    </>
  );
}

// The match's XP (v27): the level bar fills from where it was to where it is now, and flashes on a
// level up.
function XpLine({ reward }) {
  const lv = reward.account?.profile?.level;
  const [shown, setShown] = useState(null);
  const before = lv ? levelInfo(lv.xp - (reward.xp ?? 0)) : null;
  useEffect(() => {
    if (!lv) return undefined;
    const id = setTimeout(() => setShown(lv), 350);
    return () => clearTimeout(id);
  }, [lv]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lv || reward.xp == null) return null;
  const now = shown ?? before;
  const up = shown && reward.levelUp;
  const detail = (reward.xpParts ?? []).filter(([, v]) => v > 0).map(([l, v]) => `${l} ${v}`).join(' · ');
  return (
    <div className={`sl-reward xp-line ${up ? 'level-up' : ''}`} style={{ '--lv': levelColor(now.level) }}>
      <LevelBadge level={now.level} size={34} />
      <div className="xp-line-main">
        <div className="xp-line-top"><b>+{reward.xp} XP</b><span>{up ? `Level up! Level ${reward.levelUp}` : detail || 'no XP this time'}</span></div>
        <div className="xp-bar"><i style={{ width: `${Math.round(now.progress * 100)}%` }} /></div>
      </div>
    </div>
  );
}

// you: the local player's slot (Victory / Defeat on the results), or null with two local players.
export default function Hud({ hud, paused, onPause, onControls, onHome, onRestart, online = null, reward = null, you = null }) {
  const { score, players, banner, gg, arena } = hud;
  const voted = !!online?.vote?.yes.includes(online.you);
  const voteLeft = useVoteLeft(online?.vote, online?.voteStamp);
  const half = Math.ceil(score.length / 2);
  const centerRef = useRef(null);
  const bannerRef = useRef(null);
  const ggRef = useRef(null);
  const stage = useStageReady();
  const ggOpen = useStageCalls(hud, stage);
  useHudBursts(hud, centerRef, bannerRef, ggRef, ggOpen);
  // v31: Teams: every member of the winning side; spectators (you -1) just see who won
  const verdict = !gg ? '' : you === -1 ? 'GG' : you === null || (gg.winners ?? [gg.winner]).includes(you) ? 'Victory' : 'Defeat';
  // Gun Game: each score sits over that fighter's current ladder weapon and progress.
  const scoreEl = (s, i) => (hud.gunGame ? (
    <span key={i} className="hud-gun" title={`${players[i]?.name}: ${players[i]?.weapon}`}>
      <span key={s} className="hud-score" style={{ color: players[i]?.color }}>{s}</span>
      <span className="hud-gun-icon"><WeaponPreview key={players[i]?.weaponKey} weaponKey={players[i]?.weaponKey} color={players[i]?.color} /></span>
      <span className="hud-gun-step">{Math.min(s + 1, hud.goal)}/{hud.goal}</span>
    </span>
  ) : (
    <span key={`${i}-${s}`} className="hud-score" style={{ color: players[i]?.color }} title={players[i]?.name}>{s}</span>
  ));
  return (
    <div className="hud">
      <button className="sl-hud-btn hud-home" onClick={onHome} aria-label={online ? 'Leave match' : 'Menu'}><HomeGlyph /></button>
      <div ref={centerRef} className={`hud-center ${score.length > 2 ? 'many' : ''}`}>
        {!stage && score.slice(0, half).map((s, i) => scoreEl(s, i))}
        {onPause ? <button className="sl-hud-btn" onClick={onPause} aria-label="Pause"><PauseGlyph /></button> : <span className="hud-sep">·</span>}
        {!stage && score.slice(half).map((s, i) => scoreEl(s, i + half))}
      </div>
      {arena && <div className="hud-arena">{online?.code ? `Room ${online.code} · ` : ''}{arena}</div>}

      {banner && !gg && !stage && <div ref={bannerRef} key={banner + score.join()} className={`banner-pop ${banner.length > 14 ? 'long' : ''}`}>{banner}</div>}

      {gg && ggOpen && verdict !== 'Defeat' && <Confetti colors={[gg.color, '#ffe23c', '#38f2ff', '#ffffff', '#ff6bd8']} />}
      {gg && ggOpen && (
        <div className={`sl-overlay sl-results ${stage ? 'on-stage' : ''}`} style={{ '--win': gg.color }}>
          <span className="sl-kicker">Match over</span>
          {gg.figures?.length > 0 && (
            <div className="sl-results-figures" aria-hidden="true">
              {gg.figures.map((f, i) => <LookPreview key={i} looks={f.looks} color={f.color} animate className="sl-results-figure" />)}
            </div>
          )}
          <div ref={ggRef} className={`sl-verdict ${verdict.toLowerCase()}`}>{verdict}</div>
          <div className="sl-verdict-sub"><i style={{ background: gg.color }} />{gg.text}</div>
          <RewardLine reward={reward} />
          {online?.ranked && <RankedLine ranked={online.ranked} />}
          <div className="sl-results-actions">
            {online ? (
              <>
                <button className="sl-btn primary" disabled={voted || !online.vote || online.watching} onClick={online.onRematch}>
                  {voted ? 'Voted' : 'Rematch'}{online.vote ? ` ${online.vote.yes.length}/${online.vote.need}` : ''}
                </button>
                {online.isHost && <button className="sl-btn" onClick={online.onLobby}>Lobby</button>}
                <button className="sl-btn" onClick={onHome}>Leave</button>
              </>
            ) : (
              <>
                <button className="sl-btn primary" onClick={onRestart}>Rematch</button>
                <button className="sl-btn" onClick={onHome}>Menu</button>
              </>
            )}
          </div>
          {online && <p className="sl-note">{online.vote ? `Rematch when everyone votes · back to the lobby in ${voteLeft ?? '…'} s` : 'Waiting for the server…'}</p>}
          {online?.chat}
        </div>
      )}

      {paused && !gg && (
        <div className="sl-overlay">
          <div className="sl-panel sl-modal sl-pause">
            <span className="sl-kicker">Paused</span>
            <h2 className="sl-title">Take a breather</h2>
            <button className="sl-btn primary" onClick={onPause}>Resume</button>
            <button className="sl-btn" onClick={onRestart}>Restart</button>
            {onControls && <button className="sl-btn" onClick={onControls}>Controls</button>}
            <button className="sl-btn" onClick={onHome}>Menu</button>
          </div>
        </div>
      )}
    </div>
  );
}
