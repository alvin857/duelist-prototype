import { useState } from 'react';
import { changePassword, deleteAccount, signIn, signOut, signOutEverywhere, signUp, useAccount } from '../account/account.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { CoinGlyph, Modal, ModalHead, Seg } from './sleek.jsx';

// Sign in / create an account form.
function SignInForm({ offline }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await (mode === 'login' ? signIn : signUp)(name.trim(), password); setPassword(''); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <form className="sl-form" onSubmit={submit}>
      <Seg label="Sign in or create an account" value={mode} onChange={(m) => { setMode(m); setError(''); }} options={[['login', 'Sign in'], ['signup', 'Create account']]} />
      <label className="sl-field"><span className="sl-label">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="username" autoCapitalize="off" spellCheck={false} />
      </label>
      <label className="sl-field"><span className="sl-label">Password</span>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
      </label>
      {error && <p className="sl-note warn">{error}</p>}
      <button className="sl-btn primary" disabled={busy || !name.trim() || !password}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
      <p className="sl-note">
        {offline ? 'Can’t reach the game server right now. ' : ''}
        Guests play with the 6 starter weapons. Sign in to earn coins in 1-player games and unlock more in the shop.
      </p>
    </form>
  );
}

// Change password / sign out everywhere / delete account: each confirmed with the current password.
const ACTIONS = {
  password: { label: 'Change password', button: 'Change password', note: 'Other devices are signed out.' },
  everywhere: { label: 'Sign out everywhere', button: 'Sign out everywhere', note: 'Signs out every device, this one included.' },
  delete: { label: 'Delete account', button: 'Delete my account', note: 'Your coins, weapons and leaderboard place are gone for good. Type DELETE to confirm.' },
};

function Manage() {
  const [open, setOpen] = useState(null);
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState(null); // { text, warn }
  const [busy, setBusy] = useState(false);
  const pick = (k) => { setOpen(open === k ? null : k); setPassword(''); setNext(''); setConfirm(''); setMsg(null); };
  const ready = password && (open !== 'password' || next.length >= 6) && (open !== 'delete' || confirm === 'DELETE');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (open === 'password') { await changePassword(password, next); setMsg({ text: 'Password changed.' }); setOpen(null); }
      else if (open === 'everywhere') await signOutEverywhere(password);
      else await deleteAccount(password);
    } catch (err) { setMsg({ text: err.message, warn: true }); }
    setBusy(false);
  };
  const act = open && ACTIONS[open];
  return (
    <div className="io-manage">
      <div className="io-manage-row">
        {Object.entries(ACTIONS).map(([k, x]) => (
          <button key={k} className={`sl-btn small ${open === k ? 'toggle on' : ''} ${k === 'delete' ? 'danger' : ''}`} onClick={() => pick(k)}>{x.label}</button>
        ))}
      </div>
      {act && (
        <form className="sl-form" onSubmit={submit}>
          <label className="sl-field"><span className="sl-label">Current password</span>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          {open === 'password' && (
            <label className="sl-field"><span className="sl-label">New password</span>
              <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" maxLength={128} />
            </label>
          )}
          {open === 'delete' && (
            <label className="sl-field"><span className="sl-label">Type DELETE</span>
              <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoCapitalize="characters" spellCheck={false} />
            </label>
          )}
          <p className="sl-note">{act.note}</p>
          <button className={`sl-btn ${open === 'delete' ? 'danger' : 'primary'}`} disabled={busy || !ready}>{act.button}</button>
        </form>
      )}
      {msg && <p className={`sl-note ${msg.warn ? 'warn' : ''}`}>{msg.text}</p>}
    </div>
  );
}

// The account's contents: sign-in form for guests; for an account, its coins and weapons, sign
// out, and account management. Shown in the account panel and Settings → Account.
export function AccountBody() {
  const a = useAccount();
  if (a.status === 'playtest') {
    return <p className="sl-note">Playtest server: everyone plays as <b>admin</b> and owns all {WEAPON_KEYS.length} weapons.</p>;
  }
  if (a.status !== 'signed-in') return <SignInForm offline={a.offline} />;
  return (
    <>
      <div className="sl-stats">
        <div><span className="sl-label">Coins</span><b><CoinGlyph size={22} />{a.coins ?? '–'}</b></div>
        <div><span className="sl-label">Weapons</span><b>{a.owned.size}<small>/{WEAPON_KEYS.length}</small></b></div>
      </div>
      {a.offline && <p className="sl-note warn">Can’t reach the game server: playing offline, no coins until it’s back.</p>}
      <button className="sl-btn" onClick={signOut}>Sign out</button>
      {!a.offline && <Manage />}
    </>
  );
}

export default function AccountPanel({ onClose }) {
  const a = useAccount();
  const signedIn = a.status === 'signed-in' || a.status === 'playtest';
  return (
    <Modal onClose={onClose} className="account-modal" label="Account">
      <ModalHead kicker="Account" title={signedIn ? a.name : 'Welcome'} onClose={onClose} />
      <AccountBody />
    </Modal>
  );
}
