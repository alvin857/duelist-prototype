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

// Discord's mark.
export const DiscordLogo = ({ size = 26 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.1 13.1 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
  </svg>
);


// Polls (v32): a ballot card with result bars.
export const PollIcon = ({ size = 28 }) => svg(size, (
  <>
    <rect x="8" y="8" width="48" height="48" rx="10" fill="#efe6ff" stroke={O} strokeWidth="3.5" />
    <rect x="16" y="18" width="26" height="7" rx="3.5" fill="#b57bff" stroke={O} strokeWidth="2.5" />
    <rect x="16" y="29" width="34" height="7" rx="3.5" fill="#ff7ac0" stroke={O} strokeWidth="2.5" />
    <rect x="16" y="40" width="18" height="7" rx="3.5" fill="#38c8ff" stroke={O} strokeWidth="2.5" />
  </>
));
