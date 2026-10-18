import { useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { canEarn, openBox, useAccount } from '../account/account.js';
import { BOX_COST, BOX_WEAPONS } from '../game/economy.js';
import { CATEGORY_COLORS, WEAPONS } from '../game/weapons/index.js';
import { BoxIcon, CoinIcon } from './icons.jsx';
import { WeaponPreview } from './Previews.jsx';
import { uiBurst } from './uiParticles.js';

// The weapons box (v11): BOX_COST coins for one classic weapon, every one equally likely. The
// server rolls it; the reel here just spins and stops on what came out.
const REEL = 44; // cards on the reel
const WIN_AT = 38; // the card the reel stops on
const CARD = 132; // card width + gap (px), matches .reel-card in style.css
const SPIN_MS = 3600;

const randomKey = () => BOX_WEAPONS[Math.floor(Math.random() * BOX_WEAPONS.length)];

export default function WeaponBox({ onClose }) {
  const a = useAccount();
  const [reel, setReel] = useState(() => Array.from({ length: REEL }, randomKey));
  const [phase, setPhase] = useState('idle'); // idle | spinning | done
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const stripRef = useRef(null);
  const winRef = useRef(null);

  const admin = a.status === 'playtest';
  const affordable = admin || (a.coins ?? 0) >= BOX_COST;
  const ready = canEarn(a) && affordable && phase !== 'spinning';

  const open = async () => {
    setError('');
    let res;
    try { res = await openBox(); } catch (e) { setError(e.message); return; }
    // Fresh reel with the prize at WIN_AT, then spin to it (with a little random overshoot).
    const next = Array.from({ length: REEL }, randomKey);
    next[WIN_AT] = res.weapon;
    setReel(next);
    setResult(res);
    setPhase('spinning');
    ui('ready');
  };

  useLayoutEffect(() => {
    if (phase !== 'spinning') return undefined;
    const strip = stripRef.current;
    const view = strip.parentElement.clientWidth;
    strip.style.transition = 'none';
    strip.style.transform = 'translateX(0)';
    void strip.offsetWidth; // restart the transition from 0
    const jitter = (Math.random() - 0.5) * CARD * 0.6;
    const to = WIN_AT * CARD + CARD / 2 - view / 2 + jitter;
    strip.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)`;
    strip.style.transform = `translateX(${-to}px)`;
    const id = setTimeout(() => {
      setPhase('done');
      ui(result?.duplicate ? 'round' : 'go');
      const r = winRef.current?.getBoundingClientRect();
      if (r && !result?.duplicate) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#ffe23c', '#ffffff', '#38f2ff'], n: 60, speed: 900, stars: 0.5 });
    }, SPIN_MS + 80);
    return () => clearTimeout(id);
  }, [phase]);

  const w = result && WEAPONS[result.weapon];
  return (
    <div className="overlay box-overlay" onClick={phase === 'spinning' ? undefined : onClose}>
      <div className="box-card" onClick={(e) => e.stopPropagation()}>
        <div className="account-head">
          <h2><BoxIcon size={40} /> Weapons box</h2>
          <button className="picker-close" onClick={onClose} disabled={phase === 'spinning'} aria-label="Close">✕</button>
        </div>
        <p className="box-sub">One of the {BOX_WEAPONS.length} classic weapons, each with the same chance. You might get one you already own.</p>
        <div className={`reel ${phase}`}>
          <div className="reel-strip" ref={stripRef}>
            {reel.map((k, i) => (
              <div key={`${i}-${k}`} ref={i === WIN_AT ? winRef : undefined}
                className={`reel-card ${phase === 'done' && i === WIN_AT ? 'won' : ''} ${a.owned.has(k) && phase !== 'done' ? 'have' : ''}`}
                style={{ '--cat': CATEGORY_COLORS[WEAPONS[k].category] }}>
                <WeaponPreview weaponKey={k} color="#2fb4ff" />
                <span>{WEAPONS[k].name}</span>
              </div>
            ))}
          </div>
          <div className="reel-marker" aria-hidden="true" />
        </div>
        <div className="box-result" aria-live="polite">
          {phase === 'done' && w && (result.duplicate
            ? <span className="dup">{w.name}: already yours{admin ? ' (admin owns everything)' : ''}</span>
            : <span className="new">NEW! {w.name} unlocked</span>)}
          {error && <span className="dup">{error}</span>}
        </div>
        <div className="box-actions">
          <span className="box-wallet"><CoinIcon size={28} />{admin ? '∞' : a.coins ?? '–'}</span>
          <button className="tile tile-orange box-open" disabled={!ready} onClick={open}>
            <span className="tile-label">{phase === 'done' ? 'open another' : 'open'}</span>
            <span className="box-price"><CoinIcon size={22} />{BOX_COST}</span>
          </button>
        </div>
        {!canEarn(a) && <p className="account-note">{a.offline ? 'Can’t reach the game server.' : 'Sign in to earn coins and open boxes.'}</p>}
        {canEarn(a) && !affordable && <p className="account-note">Earn coins in 1-player games: 1 per 5 s survived, 5 per K.O. (harder CPUs pay more).</p>}
      </div>
    </div>
  );
}
