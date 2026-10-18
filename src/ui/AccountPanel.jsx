import { useState } from 'react';
import { signIn, signOut, signUp, useAccount } from '../account/account.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { CoinGlyph, Modal, ModalHead, Seg } from './sleek.jsx';

// Account chip for the main menu: name and coins; opens the account panel.
export function AccountChip({ onOpen }) {
  const a = useAccount();
  const guest = a.status === 'guest';
  const label = a.status === 'loading' ? '…' : guest ? 'Sign in' : a.name;
  const coins = a.status === 'playtest' ? '∞' : guest || a.coins === null ? '–' : a.coins;
  return (
    <button className={`sl-account ${guest ? 'guest' : ''}`} onClick={onOpen} aria-label="Account">
      <span className="sl-account-name">{label}</span>
      <span className="sl-wallet"><CoinGlyph size={18} />{coins}</span>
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
  const signedIn = a.status === 'signed-in' || a.status === 'playtest';

  let body;
  if (a.status === 'playtest') {
    body = <p className="sl-note">Playtest server: everyone plays as <b>admin</b> and owns all {WEAPON_KEYS.length} weapons.</p>;
  } else if (a.status === 'signed-in') {
    body = (
      <>
        <div className="sl-stats">
          <div><span className="sl-label">Coins</span><b><CoinGlyph size={22} />{a.coins ?? '–'}</b></div>
          <div><span className="sl-label">Weapons</span><b>{a.owned.size}<small>/{WEAPON_KEYS.length}</small></b></div>
        </div>
        {a.offline && <p className="sl-note warn">Can’t reach the game server: playing offline, no coins until it’s back.</p>}
        <button className="sl-btn" onClick={signOut}>Sign out</button>
      </>
    );
  } else {
    body = (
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
          {a.offline ? 'Can’t reach the game server right now. ' : ''}
          Guests play with the 6 starter weapons. Sign in to earn coins in 1-player games and unlock more in the shop.
        </p>
      </form>
    );
  }

  return (
    <Modal onClose={onClose} className="account-modal" label="Account">
      <ModalHead kicker="Account" title={signedIn ? a.name : 'Welcome'} onClose={onClose} />
      {body}
    </Modal>
  );
}
