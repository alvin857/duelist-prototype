import { useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../audio/sound.js';
import { canEarn, openBox, useAccount } from '../account/account.js';
import { BOX_COST, BOX_WEAPONS, boxPool } from '../game/economy.js';
import { CATEGORY_COLORS, WEAPONS } from '../game/weapons/index.js';
import { WeaponPreview } from './Previews.jsx';
import { CoinGlyph, Modal, ModalHead, ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';
import { uiBurst } from './uiParticles.js';

// Shop (v13). For now it sells one thing, the classic box: BOX_COST coins for a classic weapon
// you don't own yet, every one equally likely (the server rolls it). Sold out once you own them all.

// Classic box art: a crate in line work with a glowing seam.
function BoxArt() {
  return (
    <svg className="shop-box-art" viewBox="0 0 120 110" aria-hidden="true">
      <defs>
        <linearGradient id="boxSide" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#4a2aa8" /><stop offset="1" stopColor="#22105a" /></linearGradient>
        <linearGradient id="boxTop" x1="0" x2="1"><stop offset="0" stopColor="#6a3fd0" /><stop offset="1" stopColor="#3d2296" /></linearGradient>
      </defs>
      <path d="M60 8 L108 30 L60 52 L12 30 Z" fill="url(#boxTop)" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 30 L60 52 V102 L12 80 Z" fill="url(#boxSide)" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M108 30 L60 52 V102 L108 80 Z" fill="#2a1474" stroke="#ffd23f" strokeWidth="2" strokeLinejoin="round" />
      <path d="M36 19 L84 41 V62" fill="none" stroke="#fff2a8" strokeWidth="3" className="shop-box-seam" />
    </svg>
  );
}

const REEL = 44; // cards on the reel
const WIN_AT = 38; // the card the reel stops on
const CARD = 132; // card width + gap (px), matches .reel-card in style.css
const SPIN_MS = 3600;

// The opening: a reel of the weapons still to win that spins and stops on the prize.
function Opening({ result, pool, onClose, onAgain, canAgain }) {
  const [phase, setPhase] = useState('spinning');
  const [reel] = useState(() => {
    const list = pool.length ? pool : [result.weapon];
    const r = Array.from({ length: REEL }, () => list[Math.floor(Math.random() * list.length)]);
    r[WIN_AT] = result.weapon;
    return r;
  });
  const stripRef = useRef(null);
  const winRef = useRef(null);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    const view = strip.parentElement.clientWidth;
    const jitter = (Math.random() - 0.5) * CARD * 0.6;
    strip.style.transform = 'translateX(0)';
    void strip.offsetWidth;
    strip.style.transition = `transform ${SPIN_MS}ms cubic-bezier(0.12, 0.8, 0.18, 1)`;
    strip.style.transform = `translateX(${-(WIN_AT * CARD + CARD / 2 - view / 2 + jitter)}px)`;
    ui('ready');
    const id = setTimeout(() => {
      setPhase('done');
      ui('go');
      const r = winRef.current?.getBoundingClientRect();
      if (r) uiBurst(r.left + r.width / 2, r.top + r.height / 2, { colors: ['#ffd23f', '#ffffff', '#ff2e88', '#2ee6ff'], n: 60, speed: 900, stars: 0.5 });
    }, SPIN_MS + 80);
    return () => clearTimeout(id);
  }, []);
  const w = WEAPONS[result.weapon];
  const done = phase === 'done';
  return (
    <Modal onClose={onClose} closable={done} className="shop-open" label="Classic box">
      <ModalHead kicker="Opening" title="Classic box" onClose={onClose} closeDisabled={!done} />
      <div className={`reel ${phase}`}>
        <div className="reel-strip" ref={stripRef}>
          {reel.map((k, i) => (
            <div key={`${i}-${k}`} ref={i === WIN_AT ? winRef : undefined} className={`reel-card ${done && i === WIN_AT ? 'won' : ''}`} style={{ '--cat': CATEGORY_COLORS[WEAPONS[k].category] }}>
              <WeaponPreview weaponKey={k} color="#2fb4ff" />
              <span>{WEAPONS[k].name}</span>
            </div>
          ))}
        </div>
        <div className="reel-marker" aria-hidden="true" />
      </div>
      <div className="shop-result" aria-live="polite">
        {done ? <><span className="sl-kicker">Unlocked</span><b>{w.name}</b></> : <span className="sl-note">…</span>}
      </div>
      <div className="shop-actions">
        <button className="sl-btn" onClick={onClose} disabled={!done}>Done</button>
        <button className="sl-btn primary" onClick={onAgain} disabled={!done || !canAgain}>
          Open another <CoinGlyph />{BOX_COST}
        </button>
      </div>
    </Modal>
  );
}

export default function Shop({ onBack }) {
  const a = useAccount();
  const [opening, setOpening] = useState(null); // { result, pool }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pool = boxPool(a.owned);
  const owned = BOX_WEAPONS.length - pool.length;
  const soldOut = pool.length === 0;
  const admin = a.status === 'playtest';
  const affordable = admin || (a.coins ?? 0) >= BOX_COST;
  const canBuy = canEarn(a) && !soldOut && affordable && !busy;

  const buy = async () => {
    setError('');
    setBusy(true);
    const before = pool;
    try { setOpening({ result: await openBox(), pool: before }); } catch (e) { setError(e.message); }
    setBusy(false);
  };

  let note = null;
  if (soldOut) note = 'You own every classic weapon.';
  else if (!canEarn(a)) note = a.offline ? 'Can’t reach the game server.' : 'Sign in to earn coins and buy boxes.';
  else if (!affordable) note = `Earn ${BOX_COST - (a.coins ?? 0)} more coins in 1-player games: 1 per 5 s survived, 5 per K.O. (harder CPUs pay more).`;

  return (
    <div className="screen sl-screen shop-screen">
      <StageMount backdrop={{ kind: 'none' }} />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Store" title="Shop"
        right={<span className="sl-wallet"><CoinGlyph size={20} />{admin ? '∞' : a.coins ?? '–'}</span>} />
      <main className="shop-grid">
        <article className={`sl-panel shop-item ${soldOut ? 'sold-out' : ''}`}>
          <div className="shop-item-art"><BoxArt /></div>
          <div className="shop-item-body">
            <span className="sl-kicker">Box</span>
            <h2 className="shop-item-name">Classic box</h2>
            <p className="sl-note">One classic weapon you don’t own yet, each with the same chance.</p>
            <div className="shop-progress" aria-label={`${owned} of ${BOX_WEAPONS.length} classic weapons owned`}>
              <div className="shop-bar"><i style={{ width: `${(owned / BOX_WEAPONS.length) * 100}%` }} /></div>
              <span>{owned}/{BOX_WEAPONS.length} owned · {pool.length} left</span>
            </div>
            <button className="sl-btn primary shop-buy" onClick={buy} disabled={!canBuy}>
              {soldOut ? 'Sold out' : <>Buy <CoinGlyph />{BOX_COST}</>}
            </button>
            {note && <p className="sl-note">{note}</p>}
            {error && <p className="sl-note warn">{error}</p>}
          </div>
        </article>
      </main>
      {opening && (
        <Opening
          key={opening.result.weapon + opening.pool.length}
          result={opening.result}
          pool={opening.pool}
          canAgain={canBuy}
          onClose={() => setOpening(null)}
          onAgain={() => { setOpening(null); buy(); }}
        />
      )}
    </div>
  );
}
