import { useEffect, useState } from 'react';
import { equip, loadProfile, useAccount } from '../account/account.js';
import { REPORT_REASONS, friendAction, giftsSeen, relation, reportPlayer, sendTrade, statusText, tradeAction, tradeItems, useFriends } from '../account/friends.js';
import { COSMETIC, RARITIES, RARITY_ORDER, SLOT_SINGULAR } from '../game/cosmetics/catalog.js';
import { Avatar, LevelBadge, ProfileView, useProfile } from './Profile.jsx';
import { Modal, ModalHead, Seg } from './sleek.jsx';
import LookPreview from './LookPreview.jsx';

// Friends (v30): the friends list (with who's online and a Join button for friends waiting in an
// online lobby), friend requests both ways, and adding someone by name. A friend's row opens their
// profile. FriendButton is the add / accept / remove button on anyone's profile (leaderboard).
// v31: Block / Report on profiles, a Blocked tab, Watch for friends in a match, and gift cards.
// v35.4: trades: a Trade button on every friend opens the trade builder (your cosmetics for theirs),
// and the Trades tab lists offers you've received (accept / decline) and sent (cancel).

export function FriendButton({ name }) {
  const a = useAccount();
  const s = useFriends();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false); // confirming a block
  const [reporting, setReporting] = useState(false);
  if (a.status !== 'signed-in' || !s.loaded) return null;
  const rel = relation(s, name, a.name);
  if (rel === 'you') return null;
  const act = async (action) => {
    setBusy(true); setError(''); setSure(false);
    try { await friendAction(action, name); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const [label, action, cls] = {
    none: ['+ Add friend', 'add', 'primary'],
    incoming: ['Accept friend request', 'accept', 'primary'],
    outgoing: ['Request sent · Cancel', 'cancel', ''],
    friend: ['Friends ✓ · Remove', 'remove', ''],
    blocked: ['Blocked · Unblock', 'unblock', ''],
  }[rel];
  return (
    <div className="fr-btn">
      <button className={`sl-btn small ${cls}`} disabled={busy} onClick={() => act(action)}>{label}</button>
      {rel !== 'blocked' && (sure
        ? <><button className="sl-btn small danger" disabled={busy} onClick={() => act('block')}>Block {name}?</button><button className="sl-btn small" onClick={() => setSure(false)}>No</button></>
        : <button className="sl-btn small" onClick={() => setSure(true)}>Block</button>)}
      <button className="sl-btn small" onClick={() => setReporting(true)}>Report</button>
      {error && <span className="sl-note warn">{error}</span>}
      {reporting && <ReportForm name={name} onClose={() => setReporting(false)} />}
    </div>
  );
}

// v31: report a player to the developer.
function ReportForm({ name, onClose }) {
  const [reason, setReason] = useState('name');
  const [note, setNote] = useState('');
  const [state, setState] = useState(null); // null | 'busy' | 'sent' | error message
  const submit = async (e) => {
    e.preventDefault();
    setState('busy');
    try { await reportPlayer(name, reason, note.trim()); setState('sent'); } catch (err) { setState(err.message); }
  };
  return (
    <form className="fr-report" onSubmit={submit}>
      <span className="sl-label">Report {name}</span>
      {state === 'sent' ? (
        <>
          <p className="sl-note fr-ok">Thanks: the report was sent. You can also block {name} so they can’t contact you.</p>
          <button type="button" className="sl-btn small" onClick={onClose}>Done</button>
        </>
      ) : (
        <>
          <Seg label="Reason" value={reason} onChange={setReason} options={REPORT_REASONS} />
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder="What happened? (optional)" aria-label="Details" />
          <div className="fr-report-row">
            <button className="sl-btn small primary" disabled={state === 'busy'}>Send report</button>
            <button type="button" className="sl-btn small" onClick={onClose}>Cancel</button>
          </div>
          {state && state !== 'busy' && <p className="sl-note warn">{state}</p>}
        </>
      )}
    </form>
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

// ---- v35.4: trades --------------------------------------------------------------------------------

const byRarity = (keys) => keys.filter((k) => COSMETIC[k]).sort((x, y) => RARITY_ORDER.indexOf(COSMETIC[y].rarity) - RARITY_ORDER.indexOf(COSMETIC[x].rarity) || COSMETIC[x].name.localeCompare(COSMETIC[y].name));

// A cosmetic as a small card; pickable when onClick is given.
function TradeChip({ k, on = false, onClick, disabled = false, count = 1 }) {
  const c = COSMETIC[k];
  const body = (
    <>
      <span className="tr-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' ? 'full' : c.slot} /></span>
      <span className="tr-name">{c.name}</span>
      {count > 1 && <span className="mk-count">×{count}</span>}
      <small>{RARITIES[c.rarity].name} {SLOT_SINGULAR[c.slot].toLowerCase()}</small>
    </>
  );
  return onClick
    ? <button className={`tr-chip ${on ? 'on' : ''}`} style={{ '--rar': RARITIES[c.rarity].color }} onClick={onClick} disabled={disabled && !on} aria-pressed={on}>{body}</button>
    : <span className="tr-chip" style={{ '--rar': RARITIES[c.rarity].color }}>{body}</span>;
}

function TradeBuilder({ name, onDone }) {
  const [items, setItems] = useState(null);
  const [give, setGive] = useState([]);
  const [want, setWant] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { tradeItems(name).then(setItems, (e) => setError(e.message)); }, [name]);
  const toggle = (list, setList, k, max) => setList(list.includes(k) ? list.filter((x) => x !== k) : list.length < max ? [...list, k] : list);
  const send = async () => {
    setBusy(true); setError('');
    try { await sendTrade(name, give, want); onDone(true); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  if (!items) return <p className="sl-note">{error || 'Loading…'}</p>;
  const side = (title, keys, list, setList, empty, copies = {}) => (
    <section className="tr-side">
      <h3 className="fr-h">{title} <small>{list.length}/{items.max}</small></h3>
      {keys.length ? (
        <div className="tr-grid">
          {byRarity(keys).map((k) => <TradeChip key={k} k={k} count={1 + (copies[k] ?? 0)} on={list.includes(k)} disabled={list.length >= items.max} onClick={() => toggle(list, setList, k, items.max)} />)}
        </div>
      ) : <p className="sl-note">{empty}</p>}
    </section>
  );
  return (
    <div className="tr-builder">
      <p className="sl-note">Pick what you’ll give and what you’d like back. {name} gets to accept or decline. Only shop cosmetics can be traded.</p>
      {side('You give', items.mine, give, setGive, 'You have no shop cosmetics to trade yet.', items.mineCopies)}
      {side(`You get from ${name}`, items.theirs, want, setWant, `${name} has no shop cosmetics to trade yet.`, items.theirsCopies)}
      <div className="tr-send">
        <button className="sl-btn primary" disabled={busy || (!give.length && !want.length)} onClick={send}>
          {!give.length && !want.length ? 'Pick something' : !want.length ? 'Offer as a gift' : !give.length ? 'Ask for it' : 'Send offer'}
        </button>
        <button className="sl-btn" onClick={() => onDone(false)}>Cancel</button>
      </div>
      {error && <p className="sl-note warn">{error}</p>}
    </div>
  );
}

function TradeRow({ t, incoming }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const act = async (action) => {
    setBusy(true); setError('');
    try { await tradeAction(action, t.id); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const items = (keys) => (keys.length ? <div className="tr-grid small">{byRarity(keys).map((k) => <TradeChip key={k} k={k} />)}</div> : <p className="sl-note">Nothing</p>);
  return (
    <li className="tr-row">
      <div className="tr-row-head">
        <b>{incoming ? `${t.with} offers you` : `You offered ${t.with}`}</b>
        <span className="fr-actions">
          {incoming ? (
            <>
              <button className="sl-btn small primary" disabled={busy || !t.ok} onClick={() => act('accept')}>Accept</button>
              <button className="sl-btn small" disabled={busy} onClick={() => act('decline')}>Decline</button>
            </>
          ) : <button className="sl-btn small" disabled={busy} onClick={() => act('cancel')}>Cancel</button>}
        </span>
      </div>
      <div className="tr-swap">
        <div><span className="sl-label">You give</span>{items(t.give)}</div>
        <span className="tr-arrow" aria-hidden="true">⇄</span>
        <div><span className="sl-label">You get</span>{items(t.get)}</div>
      </div>
      {!t.ok && <p className="sl-note warn">This trade can’t go through any more (someone no longer has an item, or already has one).</p>}
      {error && <p className="sl-note warn">{error}</p>}
    </li>
  );
}

export default function Friends({ onClose, onJoin, onAccount, onWatch }) {
  const a = useAccount();
  const s = useFriends();
  const [tab, setTab] = useState('friends');
  const [viewing, setViewing] = useState(null);
  const [trading, setTrading] = useState(null); // friend's name: the trade builder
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

  if (trading) {
    return (
      <Modal onClose={onClose} className="fr-panel tr-panel" label={`Trade with ${trading}`}>
        <header className="sl-panel-head">
          <button className="sl-btn small" onClick={() => setTrading(null)}>‹ Friends</button>
          <button className="sl-x" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <h2 className="sl-title">Trade with {trading}</h2>
        <TradeBuilder name={trading} onDone={(sent) => { setTrading(null); if (sent) setTab('trades'); }} />
      </Modal>
    );
  }

  const online = s.friends.filter((f) => f.status !== 'offline').length;
  const trades = s.trades ?? { incoming: [], outgoing: [] };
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
            <button role="tab" aria-selected={tab === 'trades'} className={tab === 'trades' ? 'on' : ''} onClick={() => setTab('trades')}>
              Trades {trades.incoming.length > 0 && <i className="fr-count">{trades.incoming.length}</i>}
            </button>
            <button role="tab" aria-selected={tab === 'blocked'} className={tab === 'blocked' ? 'on' : ''} onClick={() => setTab('blocked')}>Blocked</button>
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
                      {!f.room && f.watch && onWatch && <button className="sl-btn small" onClick={() => onWatch(f.watch)}>Watch</button>}
                      <button className="sl-btn small" onClick={() => setTrading(f.name)}>Trade</button>
                    </Person>
                  ))}
                </ul>
              </>
            ) : <p className="sl-note fr-empty">{s.loaded ? 'No friends yet. Add someone by name, or tap a player on the leaderboard.' : 'Loading…'}</p>
          ) : tab === 'trades' ? (
            <>
              <h3 className="fr-h">Received</h3>
              {trades.incoming.length ? <ul className="tr-list">{trades.incoming.map((t) => <TradeRow key={t.id} t={t} incoming />)}</ul> : <p className="sl-note">No trade offers right now. Start one with the Trade button next to a friend.</p>}
              <h3 className="fr-h">Sent</h3>
              {trades.outgoing.length ? <ul className="tr-list">{trades.outgoing.map((t) => <TradeRow key={t.id} t={t} />)}</ul> : <p className="sl-note">Nothing waiting.</p>}
              <p className="sl-note">Offers last 7 days.</p>
            </>
          ) : tab === 'blocked' ? (
            <>
              <p className="sl-note">Blocked players can’t add you, invite you, join or watch your rooms, and you won’t see their quick-chat.</p>
              {s.blocked?.length ? (
                <ul className="fr-list">
                  {s.blocked.map((p) => (
                    <Person key={p.name} p={p} onOpen={() => setViewing(p.name)}>
                      <button className="sl-btn small" onClick={() => act('unblock', p.name)}>Unblock</button>
                    </Person>
                  ))}
                </ul>
              ) : <p className="sl-note fr-empty">Nobody blocked. Block someone from their profile.</p>}
            </>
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

// Gifts (v31): a friend bought you a cosmetic. Shown over the menus until dismissed.
export function Gifts({ onSkins }) {
  const s = useFriends();
  const [busy, setBusy] = useState(false);
  const list = (s.gifts ?? []).filter((g) => COSMETIC[g.key]);
  if (!list.length) return null;
  const g = list[list.length - 1];
  const c = COSMETIC[g.key];
  const done = async (then) => { setBusy(true); try { await giftsSeen(); } catch { /* try again next poll */ } setBusy(false); then?.(); };
  return (
    <div className="joinme-stack gift-stack" role="status" aria-live="polite">
      <div className="joinme gift-card">
        <div className="gift-art"><LookPreview looks={{ [c.slot]: c.key }} focus={c.slot === 'trail' ? 'full' : c.slot} /></div>
        <div className="joinme-text">
          <span className="sl-kicker">🎁 A gift!{list.length > 1 ? ` (+${list.length - 1} more)` : ''}</span>
          <b>{g.from} sent you {c.name}</b>
          <small>It’s in your skins now.</small>
        </div>
        <button className="sl-btn small primary" disabled={busy} onClick={() => done(() => { equip(c.slot, c.key).catch(() => {}); })}>Wear it</button>
        {onSkins && <button className="sl-btn small" disabled={busy} onClick={() => done(onSkins)}>Skins</button>}
        <button className="sl-x" disabled={busy} onClick={() => done()} aria-label="Dismiss">✕</button>
      </div>
    </div>
  );
}
