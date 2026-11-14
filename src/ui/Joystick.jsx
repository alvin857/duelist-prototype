import { useEffect, useRef, useState } from 'react';

// Translucent team-coloured joystick with arrow ticks (wiki in-game screenshot).
// onMove({ x, y }) while dragged (y up), onRelease({ x, y }) with the last direction.
function Stick({ color, label, onMove, onRelease }) {
  const baseRef = useRef(null);
  const last = useRef({ x: 0, y: 0 });
  const finger = useRef(null); // the one pointer driving this stick
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const move = (e) => {
    if (e.pointerId !== finger.current) return;
    const r = baseRef.current.getBoundingClientRect();
    const radius = r.width / 2;
    let dx = (e.clientX - (r.left + radius)) / radius;
    let dy = (e.clientY - (r.top + radius)) / radius;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    last.current = { x: dx, y: -dy };
    onMove(last.current);
    setKnob({ x: dx, y: dy });
  };
  const release = (e) => {
    if (e.pointerId !== finger.current) return;
    finger.current = null;
    onRelease(last.current);
    setKnob({ x: 0, y: 0 });
  };

  return (
    <div
      ref={baseRef}
      className="joystick"
      style={{ '--team': color }}
      onPointerDown={(e) => {
        if (finger.current !== null) return;
        finger.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      {['up', 'right', 'down', 'left'].map((d) => <span key={d} className={`tick ${d}`} />)}
      {label && <span className="stick-label">{label}</span>}
      <div className="knob" style={{ transform: `translate(${knob.x * 65}%, ${knob.y * 65}%)` }} />
    </div>
  );
}

function HoldButton({ className, label, onChange, aria }) {
  return (
    <button
      className={className}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); onChange(true); }}
      onPointerUp={() => onChange(false)}
      onPointerCancel={() => onChange(false)}
      onLostPointerCapture={() => onChange(false)}
      aria-label={aria}
    >
      {label}
    </button>
  );
}

// Arcade: move stick (up = jump) on the left, aim stick on the right (fires the primary while
// held and on release), ★ special. Classic: one stick per player that drags the weapon hand;
// releasing it fires the ability. Writes touchRef.current[player].
// Settings → Controls: size and opacity (CSS --touch-scale / --touch-opacity) and left-handed
// (html.lefty swaps the arcade sticks).
// v31: emote, the equipped emote's icon: a small button that shows it over your head.
export default function TouchControls({ player = 0, color, mode = 'arcade', side = 'left', touchRef, emote = null }) {
  const slot = () => (touchRef.current[player] ??= {});
  // Taken away mid-press (pausing with a thumb on a stick): nothing stays held down.
  useEffect(() => () => { touchRef.current[player] = {}; }, [touchRef, player]);

  if (mode === 'classic') {
    return (
      <div className={`touch-controls ${side}`} style={{ '--team': color }}>
        <Stick
          color={color}
          onMove={(v) => { slot().legacy = v; }}
          onRelease={(v) => { const s = slot(); s.legacy = { x: 0, y: 0 }; s.pulse = Math.hypot(v.x, v.y) > 0.5; }}
        />
        <HoldButton className="ability-btn" label="★" aria="Ability" onChange={(on) => { slot().special = on; }} />
      </div>
    );
  }

  return (
    <>
      <div className="touch-controls arcade left" style={{ '--team': color }}>
        <Stick color={color} label="move" onMove={(v) => { slot().move = v; }} onRelease={() => { slot().move = { x: 0, y: 0 }; }} />
      </div>
      <div className="touch-controls arcade right" style={{ '--team': color }}>
        <Stick
          color={color}
          label="aim"
          onMove={(v) => { slot().aim = { ...v, active: true }; }}
          // A tap (barely moved) attacks the nearest foe; a drag already fired while held.
          onRelease={(v) => { const s = slot(); s.aim = { ...v, active: false }; s.pulse = Math.hypot(v.x, v.y) < 0.35; }}
        />
        <HoldButton className="ability-btn" label="★" aria="Special" onChange={(on) => { slot().special = on; }} />
        {emote && <button className="emote-btn" onPointerDown={(e) => { e.preventDefault(); slot().emote = true; }} aria-label="Emote">💬</button>}
      </div>
    </>
  );
}
