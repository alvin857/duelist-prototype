import { useState } from 'react';
import { changePassword, deleteAccount, linkGoogle, signIn, signInWithGoogle, signOut, signOutEverywhere, signUp, useAccount } from '../account/account.js';
import GoogleButton from './GoogleButton.jsx';
import { privacyUrl } from '../account/api.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { CoinGlyph, Modal, ModalHead, Seg } from './sleek.jsx';

// A first-time Google sign-in: pick the player name (Google's name suggested), then create.
function GoogleName({ pending, onCancel }) {
  const [name, setName] = useState(pending.suggestion);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await signInWithGoogle(pending.credential, name.trim()); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <form className="sl-form" onSubmit={submit}>
      <p className="sl-note">Signed in with Google. Pick the name other players will see (3–16 letters, digits or _).</p>
      <label className="sl-field"><span className="sl-label">Player name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoCapitalize="off" spellCheck={false} autoFocus />
      </label>
      {error && <p className="sl-note warn">{error}</p>}
      <button className="sl-btn primary" disabled={busy || name.trim().length < 3}>Create account</button>
      <button type="button" className="sl-btn" onClick={onCancel}>Cancel</button>
    </form>
  );
}

// Sign in / create an account: Google, or a name and password.
function SignInForm({ offline }) {
  const [pending, setPending] = useState(null); // { credential, suggestion } for a new Google user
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
  const google = async (credential) => {
    setError('');
    try { const res = await signInWithGoogle(credential); if (res?.needName) setPending({ credential, suggestion: res.suggestion }); } catch (err) { setError(err.message); }
  };
  if (pending) return <GoogleName pending={pending} onCancel={() => setPending(null)} />;
  return (
    <form className="sl-form" onSubmit={submit}>
      <GoogleButton onCredential={google} />
      {!offline && <div className="io-or" aria-hidden="true"><span>or</span></div>}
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
        {' '}<a href={privacyUrl()} target="_blank" rel="noopener noreferrer">Privacy policy</a>
      </p>
    </form>
  );
}

// Change password / sign out everywhere / delete account: each confirmed with the current password.
const ACTIONS = {
  password: { label: 'Change password', button: 'Change password', note: 'Other devices are signed out.' },
  setPassword: { label: 'Set a password', button: 'Set password', note: 'Then you can also sign in with your name and password.' },
  everywhere: { label: 'Sign out everywhere', button: 'Sign out everywhere', note: 'Signs out every device, this one included.' },
  delete: { label: 'Delete account', button: 'Delete my account', note: 'Your coins, weapons and leaderboard place are gone for good. Type DELETE to confirm.' },
};

// Google: link it to the account (a password account), and show that it's linked.
function GoogleLink({ linked }) {
  const [msg, setMsg] = useState(null);
  if (linked) return <p className="sl-note">Google sign-in is linked to this account.</p>;
  const link = async (credential) => {
    setMsg(null);
    try { await linkGoogle(credential); } catch (err) { setMsg(err.message); }
  };
  return (
    <div className="io-google-link">
      <span className="sl-label">Sign in with Google too</span>
      <GoogleButton onCredential={link} text="signin_with" />
      {msg && <p className="sl-note warn">{msg}</p>}
    </div>
  );
}

function Manage() {
  const { hasPassword, google } = useAccount();
  const [open, setOpen] = useState(null);
  const [credential, setCredential] = useState(null); // a fresh Google sign-in confirming the action
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState(null); // { text, warn }
  const [busy, setBusy] = useState(false);
  const pick = (k) => { setOpen(open === k ? null : k); setPassword(''); setCredential(null); setNext(''); setConfirm(''); setMsg(null); };
  const setting = open === 'password' || open === 'setPassword';
  const proof = hasPassword ? { password } : { credential };
  const ready = (hasPassword ? password : credential) && (!setting || next.length >= 6) && (open !== 'delete' || confirm === 'DELETE');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (setting) { await changePassword(proof, next); setMsg({ text: hasPassword ? 'Password changed.' : 'Password set.' }); setOpen(null); }
      else if (open === 'everywhere') await signOutEverywhere(proof);
      else await deleteAccount(proof);
    } catch (err) { setMsg({ text: err.message, warn: true }); }
    setBusy(false);
  };
  const shownActions = Object.entries(ACTIONS).filter(([k]) => (k === 'password' ? hasPassword : k === 'setPassword' ? !hasPassword : true));
  const act = open && ACTIONS[open];
  return (
    <div className="io-manage">
      <div className="io-manage-row">
        {shownActions.map(([k, x]) => (
          <button key={k} className={`sl-btn small ${open === k ? 'toggle on' : ''} ${k === 'delete' ? 'danger' : ''}`} onClick={() => pick(k)}>{x.label}</button>
        ))}
      </div>
      {act && (
        <form className="sl-form" onSubmit={submit}>
          {hasPassword ? (
            <label className="sl-field"><span className="sl-label">Current password</span>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
          ) : credential ? <p className="sl-note">Confirmed with Google ✓</p> : (
            <div className="io-google-link"><span className="sl-label">Confirm it’s you</span><GoogleButton onCredential={setCredential} text="continue_with" /></div>
          )}
          {setting && (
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
      {!a.offline && a.googleClientId && <GoogleLink linked={a.google} />}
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
