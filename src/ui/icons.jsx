// The dice drawn for "Random" weapon previews (Previews.jsx): a flat outlined die after the
// wiki's menu screenshots. (The other menu icons went with the old tile menus.)
const O = '#1b2033';
const svg = (size, children, vb = '0 0 64 64') => (
  <svg width={size} height={size} viewBox={vb} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">{children}</svg>
);

export const DiceIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M10 22 L32 10 L54 22 V44 L32 56 L10 44 Z" fill="#cfe7f5" stroke={O} strokeWidth="3.5" />
    <path d="M10 22 L32 34 L54 22 M32 34 V56" fill="none" stroke={O} strokeWidth="3" />
    <path d="M10 22 L32 10 L54 22 L32 34 Z" fill="#eef8ff" stroke={O} strokeWidth="3" />
    <ellipse cx="32" cy="22" rx="3.5" ry="2.2" fill={O} />
    {[[18, 36], [24, 46], [40, 40], [46, 34], [46, 46], [40, 52]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill={O} />)}
  </>
));
