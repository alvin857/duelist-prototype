import { useEffect, useState } from 'react';
import { api } from '../account/api.js';
import { authToken, loadProfile, useAccount } from '../account/account.js';
import { Avatar, LevelBadge, ProfileView, RankBadge, RoleTags, useProfile } from './Profile.jsx';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { Modal, ModalHead } from './sleek.jsx';
import { FriendButton } from './Friends.jsx';

// Leaderboard (v12): accounts ranked by K.O.s, weapons owned and coins (top 25 each, plus your
// own rank when you're further down). Ranks come from the account server.
// v27: a Level board, profile pictures on the rows, and a click on a player opens their profile.
// v31: Ranked: this season's RP (only players with rated games this season).
const TABS = [
  { key: 'ranked', label: 'Ranked', unit: (v, r) => <span className="lb-rank-val"><RankBadge tier={r.tier} size={24} />{v} RP</span> },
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
  const [circle, setCircle] = useState('all'); // v30: 'all' | 'friends' (you and your friends)
  useEffect(() => {
    api('leaderboard', { token: authToken() }).then(setData, (e) => setError(e.message));
  }, [account.status]);

  const t = TABS.find((x) => x.key === tab);
  const friendsOn = circle === 'friends' && !!data?.friendBoards;
  const board = friendsOn ? data.friendBoards[tab] : data?.boards[tab];
  const mine = (r) => account.status === 'signed-in' && r.name === account.name;
  const row = (r) => (
    <li key={r.rank} className={`lb-row ${r.rank <= 3 ? `lb-top lb-${r.rank}` : ''} ${mine(r) ? 'lb-me' : ''}`}>
      <button className="lb-row-btn" onClick={() => setViewing(r.name)} aria-label={`${r.name}'s profile`}>
        <span className="lb-rank">{r.rank}</span>
        <span className="lb-name"><Avatar avatar={r.avatar} size={30} />{r.name}<RoleTags roles={r.roles} />{mine(r) && <i>you</i>}</span>
        <span className="lb-value">{t.unit(r.value, r)}</span>
      </button>
    </li>
  );

  if (viewing) return <PlayerProfile name={viewing} you={account.status === 'signed-in' && viewing.toLowerCase() === account.name.toLowerCase()} onBack={() => setViewing(null)} onClose={onClose} onOpen={setViewing} />;

  return (
    <Modal onClose={onClose} className="lb-panel" label="Leaderboard">
      <ModalHead kicker="Rankings" title="Leaderboard" onClose={onClose} />
      <div className="sl-seg" role="tablist">
        {TABS.map((x) => (
          <button key={x.key} role="tab" aria-selected={x.key === tab} className={x.key === tab ? 'on' : ''} onClick={() => setTab(x.key)}>{x.label}</button>
        ))}
      </div>
      {data?.friendBoards && (
        <div className="sl-seg lb-circle" role="radiogroup" aria-label="Who to rank">
          {[['all', 'Everyone'], ['friends', 'Friends']].map(([k, label]) => (
            <button key={k} role="radio" aria-checked={circle === k} className={circle === k ? 'on' : ''} onClick={() => setCircle(k)}>{label}</button>
          ))}
        </div>
      )}
      {error && <p className="sl-note warn">{error}</p>}
      {!data && !error && <p className="sl-note">Loading…</p>}
      {board && (
        <>
          <ol className="lb-list">
            {board.top.length ? board.top.map(row) : <li className="sl-note">{tab === 'ranked' ? 'Nobody has played a rated match this season yet. Win online against other players to get on the board!' : 'No players yet. Be the first!'}</li>}
            {friendsOn && board.top.length < 2 && tab !== 'ranked' && <li className="sl-note">Add friends (main menu → Friends) to rank against them here.</li>}
          </ol>
          {board.you && board.you.rank > board.top.length && <ol className="lb-list lb-you">{row(board.you)}</ol>}
          <p className="sl-note">
            {friendsOn ? `You and ${board.top.length - 1} friend${board.top.length === 2 ? '' : 's'}` : `${data.players} player${data.players === 1 ? '' : 's'}`}
            {account.status !== 'signed-in' ? ' · sign in to get on the board' : ''}
            {tab === 'kills' ? ' · K.O.s from 1-player and online matches' : ''}
            {tab === 'ranked' && data.season ? ` · Season ${data.season.n}, ${Math.max(0, Math.ceil((data.season.ends - Date.now()) / 864e5))} days left · online matches with other players` : ''}
            {' · tap a player to see their profile'}
          </p>
        </>
      )}
    </Modal>
  );
}

// Someone's profile, opened from the board.
function PlayerProfile({ name, you, onBack, onClose, onOpen }) {
  const { profile, error } = useProfile(name, loadProfile);
  return (
    <Modal onClose={onClose} className="lb-panel lb-profile" label={`${name}'s profile`}>
      <header className="sl-panel-head">
        <button className="sl-btn small" onClick={onBack}>‹ Leaderboard</button>
        <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
      </header>
      {error && <p className="sl-note warn">{error}</p>}
      {!profile && !error && <p className="sl-note">Loading…</p>}
      {profile && <>{!you && <FriendButton name={profile.name} />}<ProfileView profile={profile} you={you} onOpen={onOpen} /></>}
    </Modal>
  );
}
