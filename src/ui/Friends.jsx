import { useState } from 'react';
import { loadProfile, useAccount } from '../account/account.js';
import { friendAction, relation, statusText, useFriends } from '../account/friends.js';
import { Avatar, LevelBadge, ProfileView, useProfile } from './Profile.jsx';
import { Modal, ModalHead } from './sleek.jsx';

// Friends (v30): the friends list (with who's online and a Join button for friends waiting in an
// online lobby), friend requests both ways, and adding someone by name. A friend's row opens their
// profile. FriendButton is the add / accept / remove button on anyone's profile (leaderboard).

export function FriendButton({ name }) {
  const a = useAccount();
  const s = useFriends();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (a.status !== 'signed-in' || !s.loaded) return null;
  const rel = relation(s, name, a.name);
  if (rel === 'you') return null;
  const act = async (action) => {
    setBusy(true); setError('');
    try { await friendAction(action, name); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const [label, action, cls] = {
    none: ['+ Add friend', 'add', 'primary'],
    incoming: ['Accept friend request', 'accept', 'primary'],
    outgoing: ['Request sent · Cancel', 'cancel', ''],
    friend: ['Friends ✓ · Remove', 'remove', ''],
  }[rel];
  return (
    <div className="fr-btn">
      <button className={`sl-btn small ${cls}`} disabled={busy} onClick={() => act(action)}>{label}</button>
      {error && <span className="sl-note warn">{error}</span>}
    </div>
  );
}

function Person({ p, children, onOpen, status }) {
  return (
    <li className={`fr-row ${status ? `st-${status}` : ''}`}>
      <button className="fr-who" onClick={onOpen} aria-label={`${p.name}'s profile`}>
        <span className="fr-avatar"><Avatar avatar={p.avatar} size={40} />{status && <i className="fr-dot" />}</span>
        <span className="fr-text">
          <b>{p.name}</b>
          {status ? <small>{statusText(p)}</small> : <small>Level {p.level}</small>}
        </span>
        <LevelBadge level={p.level} size={28} />
      </button>
      <span className="fr-actions">{children}</span>
    </li>
  );
}

function AddFriend() {
  const [name, setName] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const n = name.trim();
    setBusy(true); setMsg(null);
    try { await friendAction('add', n); setMsg({ ok: true, text: `Friend request sent to ${n}!` }); setName(''); } catch (err) { setMsg({ ok: false, text: err.message }); }
    setBusy(false);
  };
  return (
    <form className="fr-add" onSubmit={submit}>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder="Player name" autoCapitalize="off" spellCheck={false} aria-label="Player name" />
      <button className="sl-btn primary" disabled={busy || name.trim().length < 3}>Add friend</button>
      {msg && <p className={`sl-note ${msg.ok ? 'fr-ok' : 'warn'}`}>{msg.text}</p>}
    </form>
  );
}

export default function Friends({ onClose, onJoin, onAccount }) {
  const a = useAccount();
  const s = useFriends();
  const [tab, setTab] = useState('friends');
  const [viewing, setViewing] = useState(null);
  const [error, setError] = useState('');
  const act = (action, name) => { setError(''); friendAction(action, name).catch((e) => setError(e.message)); };

  if (viewing) {
    return (
      <Modal onClose={onClose} className="lb-panel lb-profile" label={`${viewing}'s profile`}>
        <header className="sl-panel-head">
          <button className="sl-btn small" onClick={() => setViewing(null)}>‹ Friends</button>
          <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <FriendProfile name={viewing} onOpen={setViewing} />
      </Modal>
    );
  }

  const online = s.friends.filter((f) => f.status !== 'offline').length;
  return (
    <Modal onClose={onClose} className="fr-panel" label="Friends">
      <ModalHead kicker="Social" title="Friends" onClose={onClose} />
      {a.status !== 'signed-in' ? (
        <div className="fr-guest">
          <p className="sl-note">Sign in to add friends, see when they’re online and join their games.</p>
          <button className="sl-btn primary" onClick={onAccount}>Sign in</button>
        </div>
      ) : (
        <>
          <div className="sl-seg" role="tablist">
            <button role="tab" aria-selected={tab === 'friends'} className={tab === 'friends' ? 'on' : ''} onClick={() => setTab('friends')}>Friends {s.friends.length ? `(${s.friends.length})` : ''}</button>
            <button role="tab" aria-selected={tab === 'requests'} className={tab === 'requests' ? 'on' : ''} onClick={() => setTab('requests')}>
              Requests {s.incoming.length > 0 && <i className="fr-count">{s.incoming.length}</i>}
            </button>
          </div>
          <AddFriend />
          {error && <p className="sl-note warn">{error}</p>}
          {tab === 'friends' ? (
            s.friends.length ? (
              <>
                <p className="sl-note">{online} of {s.friends.length} online</p>
                <ul className="fr-list">
                  {s.friends.map((f) => (
                    <Person key={f.name} p={f} status={f.status} onOpen={() => setViewing(f.name)}>
                      {f.room && <button className="sl-btn small primary" onClick={() => onJoin(f.room)}>Join</button>}
                    </Person>
                  ))}
                </ul>
              </>
            ) : <p className="sl-note fr-empty">{s.loaded ? 'No friends yet. Add someone by name, or tap a player on the leaderboard.' : 'Loading…'}</p>
          ) : (
            <>
              <h3 className="fr-h">Received</h3>
              {s.incoming.length ? (
                <ul className="fr-list">
                  {s.incoming.map((p) => (
                    <Person key={p.name} p={p} onOpen={() => setViewing(p.name)}>
                      <button className="sl-btn small primary" onClick={() => act('accept', p.name)}>Accept</button>
                      <button className="sl-btn small" onClick={() => act('decline', p.name)}>Decline</button>
                    </Person>
                  ))}
                </ul>
              ) : <p className="sl-note">No requests right now.</p>}
              <h3 className="fr-h">Sent</h3>
              {s.outgoing.length ? (
                <ul className="fr-list">
                  {s.outgoing.map((p) => (
                    <Person key={p.name} p={p} onOpen={() => setViewing(p.name)}>
                      <button className="sl-btn small" onClick={() => act('cancel', p.name)}>Cancel</button>
                    </Person>
                  ))}
                </ul>
              ) : <p className="sl-note">Nothing waiting.</p>}
            </>
          )}
        </>
      )}
    </Modal>
  );
}

function FriendProfile({ name, onOpen }) {
  const { profile, error } = useProfile(name, loadProfile);
  return (
    <>
      {error && <p className="sl-note warn">{error}</p>}
      {!profile && !error && <p className="sl-note">Loading…</p>}
      {profile && <><FriendButton name={profile.name} /><ProfileView profile={profile} onOpen={onOpen} /></>}
    </>
  );
}

// "Join me" cards (v30): a friend invited you into their online room. Shown over every screen
// except matches; Join goes straight into the room, ✕ dismisses it. Invites last a few minutes
// and vanish when the room starts or closes.
export function JoinMe({ onJoin }) {
  const s = useFriends();
  const [busy, setBusy] = useState(null);
  if (!s.invites?.length) return null;
  const dismiss = (name) => friendAction('dismiss', name).catch(() => {});
  return (
    <div className="joinme-stack" role="status" aria-live="polite">
      {s.invites.slice(-3).map((i) => (
        <div key={`${i.name}-${i.code}`} className="joinme">
          <Avatar avatar={i.avatar} size={44} />
          <div className="joinme-text">
            <span className="sl-kicker">Join me!</span>
            <b>{i.name} invited you to their room</b>
            <small>Room {i.code}</small>
          </div>
          <button className="sl-btn small primary" disabled={busy === i.name} onClick={() => { setBusy(i.name); dismiss(i.name); onJoin(i.code); }}>Join</button>
          <button className="sl-x" onClick={() => dismiss(i.name)} aria-label="Dismiss">✕</button>
        </div>
      ))}
    </div>
  );
}
