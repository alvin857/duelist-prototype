import { useEffect, useState } from 'react';
import { api } from '../account/api.js';
import { authToken, loadProfile, useAccount } from '../account/account.js';
import { Avatar, LevelBadge, ProfileView, useProfile } from './Profile.jsx';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { Modal, ModalHead } from './sleek.jsx';

// Leaderboard (v12): accounts ranked by K.O.s, weapons owned and coins (top 25 each, plus your
// own rank when you're further down). Ranks come from the account server.
// v27: a Level board, profile pictures on the rows, and a click on a player opens their profile.
const TABS = [
  { key: 'kills', label: 'K.O.s', unit: (v) => `${v}` },
  { key: 'level', label: 'Level', unit: (v) => <LevelBadge level={v} size={30} /> },
  { key: 'weapons', label: 'Weapons', unit: (v) => `${v}/${WEAPON_KEYS.length}` },
  { key: 'coins', label: 'Coins', unit: (v) => `${v}` },
];

export default function Leaderboard({ onClose }) {
  const account = useAccount();
  const [tab, setTab] = useState('kills');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [viewing, setViewing] = useState(null); // a player's name
  useEffect(() => {
    api('leaderboard', { token: authToken() }).then(setData, (e) => setError(e.message));
  }, [account.status]);

  const t = TABS.find((x) => x.key === tab);
  const board = data?.boards[tab];
  const mine = (r) => account.status === 'signed-in' && r.name === account.name;
  const row = (r) => (
    <li key={r.rank} className={`lb-row ${r.rank <= 3 ? `lb-top lb-${r.rank}` : ''} ${mine(r) ? 'lb-me' : ''}`}>
      <button className="lb-row-btn" onClick={() => setViewing(r.name)} aria-label={`${r.name}'s profile`}>
        <span className="lb-rank">{r.rank}</span>
        <span className="lb-name"><Avatar avatar={r.avatar} size={30} />{r.name}{mine(r) && <i>you</i>}</span>
        <span className="lb-value">{t.unit(r.value)}</span>
      </button>
    </li>
  );

  if (viewing) return <PlayerProfile name={viewing} you={account.status === 'signed-in' && viewing === account.name} onBack={() => setViewing(null)} onClose={onClose} />;

  return (
    <Modal onClose={onClose} className="lb-panel" label="Leaderboard">
      <ModalHead kicker="Rankings" title="Leaderboard" onClose={onClose} />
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
            {' · tap a player to see their profile'}
          </p>
        </>
      )}
    </Modal>
  );
}

// Someone's profile, opened from the board.
function PlayerProfile({ name, you, onBack, onClose }) {
  const { profile, error } = useProfile(name, loadProfile);
  return (
    <Modal onClose={onClose} className="lb-panel lb-profile" label={`${name}'s profile`}>
      <header className="sl-panel-head">
        <button className="sl-btn small" onClick={onBack}>‹ Leaderboard</button>
        <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
      </header>
      {error && <p className="sl-note warn">{error}</p>}
      {!profile && !error && <p className="sl-note">Loading…</p>}
      {profile && <ProfileView profile={profile} you={you} />}
    </Modal>
  );
}
