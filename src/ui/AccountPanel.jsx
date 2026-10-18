import { useState } from 'react';
import { signIn, signOut, signUp, useAccount } from '../account/account.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { CoinIcon } from './icons.jsx';

// Account chip for the main menu's top bar: name and coins; opens the account panel.
export function AccountChip({ onOpen }) {
  const a = useAccount();
  const label = a.status === 'loading' ? '…' : a.status === 'guest' ? 'Sign in' : a.name;
  return (
    <button className="account-chip" onClick={onOpen} aria-label="Account">
      <span className="account-name">{label}</span>
      <span className="account-coins"><CoinIcon size={24} />{a.coins === null || a.status === 'guest' ? (a.status === 'playtest' ? '∞' : '–') : a.coins}</span>
    </button>
  );
}

// Sign in / create an account, or (signed in) a summary and sign out.
export default function AccountPanel({ onClose }) {
  const a = useAccount();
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

  let body;
  if (a.status === 'playtest') {
    body = <p className="account-note">Playtest server: everyone plays as <b>admin</b> and owns all {WEAPON_KEYS.length} weapons.</p>;
  } else if (a.status === 'signed-in') {
    body = (
      <>
        <div className="account-stats">
          <span><CoinIcon size={30} />{a.coins ?? '–'}</span>
          <span>{a.owned.size}/{WEAPON_KEYS.length} weapons</span>
        </div>
        {a.offline && <p className="account-note warn">Can’t reach the game server: playing offline, no coins until it’s back.</p>}
        <button className="tile tile-slate" onClick={signOut}><span className="tile-label">sign out</span></button>
      </>
    );
  } else {
    body = (
      <form className="account-form" onSubmit={submit}>
        <div className="chips account-tabs">
          <button type="button" className={`chip ${mode === 'login' ? 'on' : ''}`} onClick={() => { setMode('login'); setError(''); }}>sign in</button>
          <button type="button" className={`chip ${mode === 'signup' ? 'on' : ''}`} onClick={() => { setMode('signup'); setError(''); }}>create account</button>
        </div>
        <label className="field">Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={16} autoComplete="username" autoCapitalize="off" spellCheck={false} />
        </label>
        <label className="field">Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={128} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </label>
        {error && <p className="account-note warn">{error}</p>}
        <button className="tile tile-green" disabled={busy || !name.trim() || !password}>
          <span className="tile-label">{mode === 'login' ? 'sign in' : 'create account'}</span>
        </button>
        <p className="account-note">
          {a.offline ? 'Can’t reach the game server right now. ' : ''}
          Guests play with the 6 starter weapons. Sign in to earn coins in 1-player games and unlock more from weapons boxes.
        </p>
      </form>
    );
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="account-card" onClick={(e) => e.stopPropagation()}>
        <div className="account-head">
          <h2>{a.status === 'signed-in' || a.status === 'playtest' ? a.name : 'Account'}</h2>
          <button className="picker-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {body}
      </div>
    </div>
  );
}
