// Flat outlined icons drawn after the wiki's menu screenshots (sword tiles, dice, check, cross).
const O = '#1b2033';
const svg = (size, children, vb = '0 0 64 64') => (
  <svg width={size} height={size} viewBox={vb} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">{children}</svg>
);

const Blade = ({ rot = 0, x = 32 }) => (
  <g transform={`rotate(${rot} 32 32)`}>
    <path d={`M${x - 5} 40 V12 L${x} 4 L${x + 5} 12 V40 Z`} fill="#eef2f6" stroke={O} strokeWidth="3" />
    <path d={`M${x} 10 V38`} stroke="#b9c4cf" strokeWidth="2" />
    <rect x={x - 11} y="39" width="22" height="6" rx="3" fill="#f2b632" stroke={O} strokeWidth="3" />
    <rect x={x - 3.5} y="45" width="7" height="11" fill="#c97a1d" stroke={O} strokeWidth="3" />
    <circle cx={x} cy="58" r="3.5" fill="#f2b632" stroke={O} strokeWidth="2.5" />
  </g>
);

export const SwordIcon = ({ size = 40 }) => svg(size, <Blade />);
export const CrossedSwordsIcon = ({ size = 40 }) => svg(size, <><Blade rot={-35} /><Blade rot={35} /></>);

export const DiceIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M10 22 L32 10 L54 22 V44 L32 56 L10 44 Z" fill="#cfe7f5" stroke={O} strokeWidth="3.5" />
    <path d="M10 22 L32 34 L54 22 M32 34 V56" fill="none" stroke={O} strokeWidth="3" />
    <path d="M10 22 L32 10 L54 22 L32 34 Z" fill="#eef8ff" stroke={O} strokeWidth="3" />
    <ellipse cx="32" cy="22" rx="3.5" ry="2.2" fill={O} />
    {[[18, 36], [24, 46], [40, 40], [46, 34], [46, 46], [40, 52]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.6" fill={O} />)}
  </>
));

export const CheckIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M8 34 L24 50 L56 14" fill="none" stroke={O} strokeWidth="15" />
    <path d="M8 34 L24 50 L56 14" fill="none" stroke="#58d23a" strokeWidth="9" />
  </>
));

export const CrossIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M14 14 L50 50 M50 14 L14 50" fill="none" stroke={O} strokeWidth="17" />
    <path d="M14 14 L50 50 M50 14 L14 50" fill="none" stroke="#e8343a" strokeWidth="11" />
  </>
));

export const ArrowIcon = ({ size = 44, dir = 1 }) => svg(size, (
  <path d={dir > 0 ? 'M14 8 L54 32 L14 56 Q22 32 14 8 Z' : 'M50 8 L10 32 L50 56 Q42 32 50 8 Z'} fill="#f2763a" stroke={O} strokeWidth="3.5" />
));

export const HomeIcon = ({ size = 34 }) => svg(size, (
  <path d="M8 30 L32 10 L56 30 H48 V54 H38 V40 H26 V54 H16 V30 Z" fill="#ffffff" stroke={O} strokeWidth="3" />
));

export const PauseIcon = ({ size = 40 }) => svg(size, (
  <>
    <rect x="6" y="6" width="52" height="52" rx="12" fill="none" stroke="#ffffff" strokeWidth="5" />
    <rect x="22" y="18" width="7" height="28" rx="2" fill="#ffffff" />
    <rect x="35" y="18" width="7" height="28" rx="2" fill="#ffffff" />
  </>
));

export const CrownIcon = ({ size = 56 }) => svg(size, (
  <>
    <path d="M10 46 L6 18 L20 30 L32 12 L44 30 L58 18 L54 46 Z" fill="#ffc928" stroke={O} strokeWidth="3" />
    <rect x="10" y="44" width="44" height="8" rx="2" fill="#f2a516" stroke={O} strokeWidth="3" />
    <path d="M2 50 Q8 40 4 30 M62 50 Q56 40 60 30" fill="none" stroke="#ffc928" strokeWidth="4" />
  </>
));

export const GearIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M28 4 H36 L38 12 L45 15 L52 10 L57 15 L52 22 L55 29 L62 30 V36 L55 38 L52 45 L57 52 L52 57 L45 52 L38 55 L36 62 H28 L26 55 L19 52 L12 57 L7 52 L12 45 L9 38 L2 36 V30 L9 28 L12 21 L7 14 L12 9 L19 14 L26 11 Z" fill="#c8ced8" stroke={O} strokeWidth="3" />
    <circle cx="32" cy="33" r="10" fill="#6c7585" stroke={O} strokeWidth="3" />
  </>
));

export const MapIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M6 14 L22 8 L42 14 L58 8 V50 L42 56 L22 50 L6 56 Z" fill="#69c46c" stroke={O} strokeWidth="3" />
    <path d="M22 8 V50 M42 14 V56" stroke={O} strokeWidth="2.5" />
    <path d="M26 22 Q34 34 46 26" fill="none" stroke="#3a8bd6" strokeWidth="3" strokeDasharray="3 3" />
    <path d="M46 36 L52 42 M52 36 L46 42" stroke="#e8343a" strokeWidth="3.5" />
  </>
));

export const KeyboardIcon = ({ size = 40 }) => svg(size, (
  <>
    <rect x="4" y="16" width="56" height="34" rx="6" fill="#dfe4ec" stroke={O} strokeWidth="3" />
    {[0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((c) => (
      <rect key={`${r}${c}`} x={10 + c * 9.5} y={21 + r * 9} width="7" height="6" rx="1.5" fill="#7d8798" />
    )))}
  </>
));

export const WeaponsIcon = ({ size = 40 }) => svg(size, (
  <>
    <g transform="rotate(-30 32 32)"><Blade /></g>
    <circle cx="44" cy="40" r="13" fill="#2fb4ff" stroke={O} strokeWidth="3" />
    <circle cx="44" cy="40" r="5" fill="#eef2f6" stroke={O} strokeWidth="2.5" />
  </>
));

export const GlobeIcon = ({ size = 40 }) => svg(size, (
  <>
    <circle cx="32" cy="32" r="24" fill="#5cc8ff" stroke={O} strokeWidth="3.5" />
    <path d="M18 18 Q26 22 24 30 Q20 36 26 42 L24 52 M40 12 Q36 20 42 24 Q50 26 54 34 M38 54 Q40 44 48 42" fill="none" stroke="#3a9a3a" strokeWidth="6" strokeLinecap="round" />
    <ellipse cx="32" cy="32" rx="11" ry="24" fill="none" stroke={O} strokeWidth="2" opacity="0.5" />
    <path d="M8 32 H56" stroke={O} strokeWidth="2" opacity="0.5" />
  </>
));
