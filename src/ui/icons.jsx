// Flat outlined icons drawn after the wiki's menu screenshots (sword tiles, dice, check, cross).
const O = '#1b2033';
const svg = (size, children, vb = '0 0 64 64') => (
  <svg width={size} height={size} viewBox={vb} aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">{children}</svg>
);

// A cartoon sword along the vertical axis of the 64 box (point up), optionally rotated.
const Blade = ({ rot = 0, w = 6 }) => (
  <g transform={`rotate(${rot} 32 32)`}>
    <path d={`M${32 - w} 40 V12 L32 3 L${32 + w} 12 V40 Z`} fill="#eef2f6" stroke={O} strokeWidth="3" />
    <path d="M32 10 V38" stroke="#b9c4cf" strokeWidth="2.5" />
    <rect x="19" y="39" width="26" height="7" rx="3.5" fill="#f2b632" stroke={O} strokeWidth="3" />
    <rect x="28" y="46" width="8" height="10" fill="#c97a1d" stroke={O} strokeWidth="3" />
    <circle cx="32" cy="58" r="4" fill="#f2b632" stroke={O} strokeWidth="2.5" />
  </g>
);

export const SwordIcon = ({ size = 40 }) => svg(size, <Blade rot={40} w={7} />);
export const CrossedSwordsIcon = ({ size = 40 }) => svg(size, <><Blade rot={-40} w={6} /><Blade rot={40} w={6} /></>);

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
    <rect x="3" y="14" width="58" height="38" rx="7" fill="#dfe4ec" stroke={O} strokeWidth="3.5" />
    {[0, 1].flatMap((r) => [0, 1, 2, 3, 4].map((c) => (
      <rect key={`${r}${c}`} x={9 + c * 10} y={20 + r * 10} width="7.5" height="7" rx="1.8" fill="#7d8798" />
    )))}
    <rect x="17" y="40" width="30" height="6.5" rx="2" fill="#7d8798" />
  </>
));

// Weapons: an open olive ammo box with brass rounds sticking out of it.
export const WeaponsIcon = ({ size = 40 }) => svg(size, (
  <>
    {[17, 27.5, 38].map((x, i) => (
      <g key={x} transform={`rotate(${(i - 1) * 8} ${x + 4.5} 30)`}>
        <rect x={x} y="12" width="9" height="20" rx="1.5" fill="#f2b632" stroke={O} strokeWidth="2.5" />
        <path d={`M${x} 13 Q${x + 4.5} 1 ${x + 9} 13 Z`} fill="#d9783a" stroke={O} strokeWidth="2.5" />
        <path d={`M${x + 2.5} 16 V29`} stroke="#ffe08a" strokeWidth="2" />
      </g>
    ))}
    <rect x="6" y="28" width="52" height="29" rx="4" fill="#6b8a3a" stroke={O} strokeWidth="3.5" />
    <rect x="3" y="25" width="58" height="8" rx="2.5" fill="#56702e" stroke={O} strokeWidth="3" />
    <path d="M10 37 H54" stroke="#8aa85a" strokeWidth="2" />
    <rect x="27" y="31" width="10" height="9" rx="1.5" fill="#c8ced8" stroke={O} strokeWidth="2.5" />
    <text x="32" y="53" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontSize="9.5" fill="#e8e2b0">AMMO</text>
  </>
));

// Online: a globe with simple filled continents and a meridian / equator grid.
export const GlobeIcon = ({ size = 40 }) => svg(size, (
  <>
    <circle cx="32" cy="32" r="26" fill="#5cc8ff" stroke={O} strokeWidth="3.5" />
    <path d="M14 20 Q22 14 30 18 Q32 26 24 28 Q26 36 20 40 Q14 36 12 28 Z" fill="#58c24a" stroke={O} strokeWidth="2" />
    <path d="M36 14 Q46 14 52 22 Q50 30 42 28 Q38 22 36 14 Z" fill="#58c24a" stroke={O} strokeWidth="2" />
    <path d="M34 36 Q44 34 50 40 Q46 52 36 54 Q38 46 34 36 Z" fill="#58c24a" stroke={O} strokeWidth="2" />
    <ellipse cx="32" cy="32" rx="12" ry="26" fill="none" stroke={O} strokeWidth="1.8" opacity="0.35" />
    <path d="M6 32 H58" stroke={O} strokeWidth="1.8" opacity="0.35" />
    <path d="M18 14 Q14 20 15 26" stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.6" />
  </>
));

// v11 economy: padlock (weapons not owned yet), coin, and the weapons box (a crate with a star).
export const LockIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M20 28 V20 a12 12 0 0 1 24 0 V28" fill="none" stroke={O} strokeWidth="9" />
    <path d="M20 28 V20 a12 12 0 0 1 24 0 V28" fill="none" stroke="#c8d0dc" strokeWidth="4" />
    <rect x="12" y="27" width="40" height="30" rx="6" fill="#ffd34d" stroke={O} strokeWidth="3.5" />
    <circle cx="32" cy="40" r="4.5" fill={O} />
    <path d="M32 42 V49" stroke={O} strokeWidth="4" />
  </>
));
export const CoinIcon = ({ size = 40 }) => svg(size, (
  <>
    <circle cx="32" cy="34" r="25" fill="#c98a12" stroke={O} strokeWidth="3.5" />
    <circle cx="32" cy="30" r="25" fill="#ffd34d" stroke={O} strokeWidth="3.5" />
    <circle cx="32" cy="30" r="17" fill="none" stroke="#e8a920" strokeWidth="3" />
    <path d="M32 19 L35 27 L43 27 L36.5 32 L39 40 L32 35 L25 40 L27.5 32 L21 27 L29 27 Z" fill="#fff3b8" stroke="#c98a12" strokeWidth="1.5" />
  </>
));
export const BoxIcon = ({ size = 40 }) => svg(size, (
  <>
    <path d="M8 24 L32 14 L56 24 V48 L32 58 L8 48 Z" fill="#c9762b" stroke={O} strokeWidth="3.5" />
    <path d="M8 24 L32 34 L56 24 M32 34 V58" fill="none" stroke={O} strokeWidth="3" />
    <path d="M8 24 L32 14 L56 24 L32 34 Z" fill="#e8964a" stroke={O} strokeWidth="3" />
    <path d="M20 19 L44 29 V37 L40 35.5 V29.8 L16 20.5 Z" fill="#ffd34d" stroke={O} strokeWidth="2" />
    <path d="M32 40 L34 45 L39 45 L35 48 L36.5 53 L32 50 L27.5 53 L29 48 L25 45 L30 45 Z" fill="#ffe23c" stroke={O} strokeWidth="1.8" transform="translate(12 -4) scale(0.9)" />
  </>
));
