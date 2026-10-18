import { useEffect, useState } from 'react';
import { api } from '../account/api.js';
import { authToken, useAccount } from '../account/account.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';

// Leaderboard (v12): accounts ranked by K.O.s, weapons owned and coins (top 25 each, plus your
// own rank when you're further down). Ranks come from the account server.
const TABS = [
  { key: 'kills', label: 'K.O.s', unit: (v) => `${v}` },
  { key: 'weapons', label: 'Weapons', unit: (v) => `${v}/${WEAPON_KEYS.length}` },
  { key: 'coins', label: 'Coins', unit: (v) => `${v}` },
];

export default function Leaderboard({ onClose }) {
  const account = useAccount();
  const [tab, setTab] = useState('kills');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('leaderboard', { token: authToken() }).then(setData, (e) => setError(e.message));
  }, [account.status]);
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const t = TABS.find((x) => x.key === tab);
  const board = data?.boards[tab];
  const mine = (r) => account.status === 'signed-in' && r.name === account.name;
  const row = (r) => (
    <li key={r.rank} className={`lb-row ${r.rank <= 3 ? `lb-top lb-${r.rank}` : ''} ${mine(r) ? 'lb-me' : ''}`}>
      <span className="lb-rank">{r.rank}</span>
      <span className="lb-name">{r.name}{mine(r) && <i>you</i>}</span>
      <span className="lb-value">{t.unit(r.value)}</span>
    </li>
  );

  return (
    <div className="sl-overlay" onClick={onClose}>
      <div className="sl-panel lb-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Leaderboard">
        <header className="sl-panel-head">
          <div>
            <span className="sl-kicker">Rankings</span>
            <h2 className="sl-title">Leaderboard</h2>
          </div>
          <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <div className="sl-seg" role="tablist">
          {TABS.map((x) => (
            <button key={x.key} role="tab" aria-selected={x.key === tab} className={x.key === tab ? 'on' : ''} onClick={() => setTab(x.key)}>{x.label}</button>
          ))}
        </div>
        {error && <p className="sl-note warn">{error}</p>}
        {!data && !error && <p className="sl-note">Loading…</p>}
        {board && (
          <>
            <ol className="lb-list">
              {board.top.length ? board.top.map(row) : <li className="sl-note">No players yet. Be the first!</li>}
            </ol>
            {board.you && board.you.rank > board.top.length && <ol className="lb-list lb-you">{row(board.you)}</ol>}
            <p className="sl-note">
              {data.players} player{data.players === 1 ? '' : 's'}
              {account.status !== 'signed-in' ? ' · sign in to get on the board' : ''}
              {tab === 'kills' ? ' · K.O.s from 1-player and online matches' : ''}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
