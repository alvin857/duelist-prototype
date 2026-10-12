import { HomeIcon, PauseIcon } from './icons.jsx';

// In-game overlay after the wiki screenshots: home icon top-left, outlined pause button
// top-centre, big outlined numbers for the score (one per fighter, in their colour), "GG" in cyan
// block letters at match end. Online matches have no pause; the overlay offers leave / lobby.
export default function Hud({ hud, paused, onPause, onHome, onRestart, online = null }) {
  const { score, players, banner, gg, arena } = hud;
  const half = Math.ceil(score.length / 2);
  const scoreEl = (s, i) => (
    <span key={i} className="hud-score" style={{ color: players[i]?.color }} title={players[i]?.name}>{s}</span>
  );
  return (
    <div className="hud">
      <button className="icon-btn hud-home" onClick={onHome} aria-label={online ? 'Leave match' : 'Menu'}><HomeIcon /></button>
      <div className={`hud-center ${score.length > 2 ? 'many' : ''}`}>
        {score.slice(0, half).map((s, i) => scoreEl(s, i))}
        {onPause ? <button className="icon-btn" onClick={onPause} aria-label="Pause"><PauseIcon size={46} /></button> : <span className="hud-sep">·</span>}
        {score.slice(half).map((s, i) => scoreEl(s, i + half))}
      </div>
      {arena && <div className="hud-arena">{online?.code ? `Room ${online.code} · ` : ''}{arena}</div>}

      {banner && !gg && <div key={banner + score.join()} className="banner-pop">{banner}</div>}

      {gg && (
        <div className="overlay">
          <div className="gg">GG</div>
          <div className="gg-sub" style={{ color: gg.color }}>{gg.text}</div>
          <div className="overlay-tiles">
            {online ? (
              <>
                {online.isHost && <button className="tile tile-green" onClick={online.onLobby}><span className="tile-label">lobby</span></button>}
                <button className="tile tile-slate" onClick={onHome}><span className="tile-label">leave</span></button>
              </>
            ) : (
              <>
                <button className="tile tile-green" onClick={onRestart}><span className="tile-label">rematch</span></button>
                <button className="tile tile-slate" onClick={onHome}><span className="tile-label">menu</span></button>
              </>
            )}
          </div>
          {online && <p className="gg-note">Next match starts automatically…</p>}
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
