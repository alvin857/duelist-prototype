import { useEffect, useMemo, useRef, useState } from 'react';
import { CoinIcon, HomeIcon, PauseIcon } from './icons.jsx';
import { uiBurst, uiConfetti, uiParticlesActive } from './uiParticles.js';
import { setResults, stageAnnounce } from './stage/stage.js';
import { useStageReady } from './stage/StageMount.jsx';
import { WeaponPreview } from './Previews.jsx';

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
export function RewardLine({ reward }) {
  if (!reward) return null;
  if (reward === 'pending') return <div className="reward-line pending"><CoinIcon size={30} /><span>counting coins…</span></div>;
  if (reward.note) return <div className="reward-line muted"><span>{reward.note}</span></div>;
  const detail = reward.parts.filter(([, c]) => c > 0).map(([l, c]) => `${l} ${c}`).join(' · ');
  return (
    <div className="reward-line">
      <CoinIcon size={34} /><b>+{reward.coins}</b>
      <span className="reward-detail">{detail || 'nothing this time'}{reward.mult > 1 ? ` · ×${reward.mult}` : ''}</span>
    </div>
  );
}

export default function Hud({ hud, paused, onPause, onHome, onRestart, online = null, reward = null }) {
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
      <button className="icon-btn hud-home" onClick={onHome} aria-label={online ? 'Leave match' : 'Menu'}><HomeIcon /></button>
      <div ref={centerRef} className={`hud-center ${score.length > 2 ? 'many' : ''}`}>
        {!stage && score.slice(0, half).map((s, i) => scoreEl(s, i))}
        {onPause ? <button className="icon-btn" onClick={onPause} aria-label="Pause"><PauseIcon size={46} /></button> : <span className="hud-sep">·</span>}
        {!stage && score.slice(half).map((s, i) => scoreEl(s, i + half))}
      </div>
      {arena && <div className="hud-arena">{online?.code ? `Room ${online.code} · ` : ''}{arena}</div>}

      {banner && !gg && !stage && <div ref={bannerRef} key={banner + score.join()} className={`banner-pop ${banner.length > 14 ? 'long' : ''}`}>{banner}</div>}

      {gg && ggOpen && <Confetti colors={[gg.color, '#ffe23c', '#38f2ff', '#ffffff', '#ff6bd8']} />}
      {gg && ggOpen && (
        <div className={`overlay results ${stage ? 'on-stage' : ''}`} style={{ '--win': gg.color }}>
          <div ref={ggRef} className="gg">GG</div>
          <div className="gg-sub" style={{ color: gg.color }}><span>{gg.text}</span></div>
          <RewardLine reward={reward} />
          <div className="overlay-tiles">
            {online ? (
              <>
                <button className={`tile tile-green ${voted ? 'voted' : ''}`} disabled={voted || !online.vote} onClick={online.onRematch}>
                  <span className="tile-label">{voted ? 'voted' : 'rematch'}{online.vote ? ` ${online.vote.yes.length}/${online.vote.need}` : ''}</span>
                </button>
                {online.isHost && <button className="tile tile-blue" onClick={online.onLobby}><span className="tile-label">lobby</span></button>}
                <button className="tile tile-slate" onClick={onHome}><span className="tile-label">leave</span></button>
              </>
            ) : (
              <>
                <button className="tile tile-green" onClick={onRestart}><span className="tile-label">rematch</span></button>
                <button className="tile tile-slate" onClick={onHome}><span className="tile-label">menu</span></button>
              </>
            )}
          </div>
          {online && <p className="gg-note">{online.vote ? `Rematch when everyone votes · back to the lobby in ${voteLeft ?? '…'} s` : 'Waiting for the server…'}</p>}
        </div>
      )}

      {paused && !gg && (
        <div className="overlay">
          <div className="pause-title">PAUSED</div>
          <div className="overlay-tiles">
            <button className="tile tile-blue" onClick={onPause}><span className="tile-label">resume</span></button>
            <button className="tile tile-green" onClick={onRestart}><span className="tile-label">restart</span></button>
            <button className="tile tile-slate" onClick={onHome}><span className="tile-label">menu</span></button>
          </div>
        </div>
      )}
    </div>
  );
}
