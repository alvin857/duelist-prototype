import { useState } from 'react';
import { changePassword, deleteAccount, equip, linkGoogle, pendingInvite, redeemInvite, signIn, signInWithGoogle, signOut, signOutEverywhere, signUp, coinText, useAccount } from '../account/account.js';
import GoogleButton from './GoogleButton.jsx';
import { crazyGamesLogin, crazyGamesToken, useCrazyGames } from '../account/crazygames.js';
import { privacyUrl } from '../account/api.js';
import { WEAPON_KEYS } from '../game/weapons/index.js';
import { CoinGlyph, Modal, ModalHead, Seg } from './sleek.jsx';
import { COSMETICS } from '../game/cosmetics/catalog.js';
import { levelColor } from '../game/levels.js';
import { INVITE_COINS, INVITE_LEVEL, inviteLink } from '../game/invites.js';
import { SITE_URL, onCrazyGames } from '../site.js';
import { PROFANE_NAME, isProfane } from '../game/profanity.js';
import LookPreview from './LookPreview.jsx';
import { Avatar, AvatarPicker, FriendsSection, Highlights, LevelCard, LoadoutCard, ProfileHeader, RewardsTrack, StatGrid } from './Profile.jsx';

// A first-time Google sign-in: pick the player name (Google's name suggested), then create.
function GoogleName({ pending, onCancel }) {
  const [name, setName] = useState(pending.suggestion);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    if (isProfane(name.trim())) { setError(PROFANE_NAME); setBusy(false); return; }
    try { await signInWithGoogle(pending.credential, name.trim()); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <form className="sl-form" onSubmit={submit}>
      <p className="sl-note">Signed in with Google. Pick the name other players will see (3–15 letters, digits or _).</p>
      <label className="sl-field"><span className="sl-label">Player name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={15} autoCapitalize="off" spellCheck={false} autoFocus />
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
    if (mode === 'signup' && isProfane(name.trim())) { setError(PROFANE_NAME); setBusy(false); return; }
    try { await (mode === 'login' ? signIn : signUp)(name.trim(), password); setPassword(''); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  const google = async (credential) => {
    setError('');
    try { const res = await signInWithGoogle(credential); if (res?.needName) setPending({ credential, suggestion: res.suggestion }); } catch (err) { setError(err.message); }
  };
  const cg = useCrazyGames();
  const crazy = async () => {
    setError('');
    try { await crazyGamesLogin(); } catch (err) { if (!/cancel/i.test(String(err?.code ?? err?.message ?? err))) setError(err.message ?? 'CrazyGames sign-in failed'); }
  };
  if (pending) return <GoogleName pending={pending} onCancel={() => setPending(null)} />;
  return (
    <form className="sl-form" onSubmit={submit}>
      {cg && !offline && <button type="button" className="sl-btn primary cg-signin" onClick={crazy}>Sign in with CrazyGames</button>}
      {!onCrazyGames() && <GoogleButton onCredential={google} />}
      {!offline && (cg || !onCrazyGames()) && <div className="io-or" aria-hidden="true"><span>or</span></div>}
      <Seg label="Sign in or create an account" value={mode} onChange={(m) => { setMode(m); setError(''); }} options={[['login', 'Sign in'], ['signup', 'Create account']]} />
      <label className="sl-field"><span className="sl-label">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={15} autoComplete="username" autoCapitalize="off" spellCheck={false} />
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

// CrazyGames build: link the CrazyGames account to this one (so it signs in by itself there).
function CrazyGamesLink({ linked }) {
  const cg = useCrazyGames();
  const [msg, setMsg] = useState(null);
  if (linked) return <p className="sl-note">Linked to your CrazyGames account: progress saves to it automatically.</p>;
  if (!cg) return null;
  const link = async () => {
    setMsg(null);
    try { await crazyGamesLogin(); } catch (err) { if (!/cancel/i.test(String(err?.code ?? err?.message ?? err))) setMsg(err.message ?? 'Couldn’t link CrazyGames'); }
  };
  return (
    <div className="io-google-link">
      <span className="sl-label">Save this account to your CrazyGames login</span>
      <button className="sl-btn" onClick={link}>Link CrazyGames account</button>
      {msg && <p className="sl-note warn">{msg}</p>}
    </div>
  );
}

function Manage() {
  const { hasPassword, google, crazygames } = useAccount();
  const [open, setOpen] = useState(null);
  const [credential, setCredential] = useState(null); // a fresh Google sign-in confirming the action
  const [password, setPassword] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState(null); // { text, warn }
  const [busy, setBusy] = useState(false);
  const pick = (k) => { setOpen(open === k ? null : k); setPassword(''); setCredential(null); setNext(''); setConfirm(''); setMsg(null); };
  const setting = open === 'password' || open === 'setPassword';
  // A CrazyGames-only account (no password, no Google) confirms with a fresh CrazyGames token, as
  // does any account without a password on CrazyGames (no Google sign-in there).
  const viaCg = !hasPassword && crazygames && (!google || onCrazyGames());
  const proof = hasPassword ? { password } : { credential };
  const ready = (hasPassword ? password : viaCg || credential) && (!setting || next.length >= 6) && (open !== 'delete' || confirm === 'DELETE');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      if (viaCg) proof.cgToken = await crazyGamesToken();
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
          ) : viaCg ? <p className="sl-note">Confirmed with your CrazyGames login.</p> : credential ? <p className="sl-note">Confirmed with Google ✓</p> : (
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
// out, and account management. Shown in the account panel's Account tab and Settings → Account.
export function AccountBody() {
  const a = useAccount();
  if (a.status === 'playtest') {
    return <p className="sl-note">Playtest server: everyone plays as <b>admin</b> and owns all {WEAPON_KEYS.length} weapons.</p>;
  }
  if (a.status !== 'signed-in') return <SignInForm offline={a.offline} />;
  return (
    <>
      <div className="sl-stats">
        <div><span className="sl-label">Coins</span><b><CoinGlyph size={22} />{coinText(a)}</b></div>
        <div><span className="sl-label">Weapons</span><b>{a.owned.size}<small>/{WEAPON_KEYS.length}</small></b></div>
      </div>
      {a.offline && <p className="sl-note warn">Can’t reach the game server: playing offline, no coins until it’s back.</p>}
      <button className="sl-btn" onClick={signOut}>Sign out</button>
      {!a.offline && a.googleClientId && !onCrazyGames() && <GoogleLink linked={a.google} />}
      {!a.offline && <CrazyGamesLink linked={a.crazygames} />}
      {!a.offline && <Manage />}
    </>
  );
}

// Account tab (v27): who you are and how you sign in, on the left; managing the account on the
// right.
// Invite a Friend (v29): your code and link, the friends who used it, and a box for a friend's code.
const REWARD_TEXT = `When you both reach level ${INVITE_LEVEL}, you each get ${INVITE_COINS.toLocaleString()} coins and the Friendship Charm.`;

function InviteProgress({ level }) {
  const k = Math.min(1, level / INVITE_LEVEL);
  return (
    <span className="inv-prog" title={`Level ${level} of ${INVITE_LEVEL}`}>
      <span className="xp-bar"><i style={{ width: `${Math.round(k * 100)}%` }} /></span>
      <small>{level >= INVITE_LEVEL ? `Lv ${INVITE_LEVEL} ✓` : `Lv ${level}/${INVITE_LEVEL}`}</small>
    </span>
  );
}

function CopyButton({ text, label }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch { window.prompt('Copy this:', text); }
  };
  return <button className="sl-btn small" onClick={copy}>{done ? 'Copied!' : label}</button>;
}

function RedeemBox() {
  const [code, setCode] = useState(() => pendingInvite() ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await redeemInvite(code.trim()); } catch (err) { setError(err.message); }
    setBusy(false);
  };
  return (
    <form className="inv-redeem" onSubmit={submit}>
      <span className="sl-label">Got a friend’s code?</span>
      <div className="inv-redeem-row">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} placeholder="ABC123" autoCapitalize="characters" spellCheck={false} aria-label="Friend’s invite code" />
        <button className="sl-btn primary small" disabled={busy || code.trim().length < 4}>Use code</button>
      </div>
      {error ? <p className="sl-note warn">{error}</p> : <p className="sl-note">One code per account, before level {INVITE_LEVEL}.</p>}
    </form>
  );
}

function InviteCard() {
  const a = useAccount();
  const inv = a.invite;
  if (!inv) return null;
  // CrazyGames: the code only (the link would lead to stickmen.party, which their rules don't allow).
  const link = onCrazyGames() ? null : inviteLink(SITE_URL, inv.code);
  const level = a.profile?.level.level ?? 1;
  const share = () => navigator.share?.({ title: 'Stickmen Party', text: `Play Stickmen Party with me! Use my invite code ${inv.code}.`, ...(link ? { url: link } : {}) }).catch(() => {});
  return (
    <section className="ac-card inv-card">
      <header className="pf-section-head">
        <h3 className="ac-h">Invite a Friend</h3>
        <span className="sl-note">{REWARD_TEXT}</span>
      </header>
      <div className="inv-main">
        <div className="inv-code-box">
          <span className="sl-label">Your invite code</span>
          <b className="inv-code">{inv.code}</b>
          <div className="inv-actions">
            <CopyButton text={inv.code} label="Copy code" />
            {link && <CopyButton text={link} label="Copy link" />}
            {typeof navigator !== 'undefined' && navigator.share && <button className="sl-btn small" onClick={share}>Share…</button>}
          </div>
          <span className="sl-note">Your level: <InviteProgress level={level} /></span>
        </div>
        <div className="inv-reward">
          <LookPreview looks={{ charm: 'friendshipCharm' }} focus="charm" locked={!a.cosmetics.has('friendshipCharm')} animate />
          <span><b>Friendship Charm</b><small>+ {INVITE_COINS.toLocaleString()} coins each</small></span>
        </div>
      </div>
      <div className="inv-lists">
        <div>
          <span className="sl-label">Friends you invited ({inv.friends.length})</span>
          {inv.friends.length ? (
            <ul className="inv-friends">
              {inv.friends.map((f) => (
                <li key={f.name} className={f.done ? 'done' : ''}>
                  <Avatar avatar={f.avatar} size={30} />
                  <b>{f.name}</b>
                  {f.done ? <span className="inv-paid">Reward paid</span> : <InviteProgress level={f.level} />}
                </li>
              ))}
            </ul>
          ) : <p className="sl-note">Nobody yet. Send a friend your code or link!</p>}
        </div>
        <div>
          {inv.invitedBy ? (
            <>
              <span className="sl-label">Invited by</span>
              <ul className="inv-friends">
                <li className={inv.invitedBy.done ? 'done' : ''}>
                  <b>{inv.invitedBy.name}</b>
                  {inv.invitedBy.done ? <span className="inv-paid">Reward paid</span> : <InviteProgress level={inv.invitedBy.level} />}
                </li>
              </ul>
            </>
          ) : inv.canRedeem ? <RedeemBox /> : <p className="sl-note">Invite codes are for new players below level {INVITE_LEVEL}.</p>}
        </div>
      </div>
    </section>
  );
}

function AccountTab() {
  const a = useAccount();
  if (a.status !== 'signed-in') {
    return (
      <div className="ac-narrow">
        {pendingInvite() && <p className="sl-note inv-welcome">You’ve been invited! Make an account and the invite is used automatically. {REWARD_TEXT}</p>}
        <AccountBody />
      </div>
    );
  }
  const p = a.profile;
  return (
    <div className="ac-grid">
      <section className="ac-card">
        <div className="ac-who">
          <Avatar avatar={a.looks.avatar} size={72} ring={p ? levelColor(p.level.level) : null} />
          <div>
            <span className="sl-kicker">Signed in as</span>
            <h3 className="ac-name">{a.name}</h3>
            {p && <span className="sl-note">Level {p.level.level}{p.created ? ` · member since ${new Date(p.created).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}` : ''}</span>}
          </div>
        </div>
        <div className="sl-stats">
          <div><span className="sl-label">Coins</span><b><CoinGlyph size={22} />{coinText(a)}</b></div>
          <div><span className="sl-label">Weapons</span><b>{a.owned.size}<small>/{WEAPON_KEYS.length}</small></b></div>
          <div><span className="sl-label">Skins</span><b>{a.cosmetics.size}<small>/{COSMETICS.length}</small></b></div>
          <div><span className="sl-label">Sign-in</span><b className="ac-signin">{[a.hasPassword && 'Password', a.google && 'Google', a.crazygames && 'CrazyGames'].filter(Boolean).join(' + ') || '–'}</b></div>
        </div>
        {a.offline && <p className="sl-note warn">Can’t reach the game server: playing offline, no coins until it’s back.</p>}
        <button className="sl-btn" onClick={signOut}>Sign out</button>
      </section>
      <section className="ac-card">
        <h3 className="ac-h">Security</h3>
        {!a.offline && a.googleClientId && !onCrazyGames() && <GoogleLink linked={a.google} />}
        {!a.offline ? <Manage /> : <p className="sl-note">Account settings need the game server.</p>}
        <p className="sl-note"><a href={privacyUrl()} target="_blank" rel="noopener noreferrer">Privacy policy</a></p>
      </section>
      <InviteCard />
    </div>
  );
}

// Profile tab (v27): your level and rewards track, profile picture, lifetime stats.
function ProfileTab({ onTab }) {
  const a = useAccount();
  if (a.status === 'playtest') return <p className="sl-note ac-narrow">Playtest server: the admin account has no profile. Sign in on the live game to level up.</p>;
  if (a.status !== 'signed-in' || !a.profile) {
    return (
      <div className="ac-narrow pf-guest">
        <Avatar avatar={null} size={96} />
        <h3>Your profile</h3>
        <p className="sl-note">Sign in to level up, pick a profile picture and keep your lifetime stats.</p>
        <button className="sl-btn primary" onClick={() => onTab('account')}>Sign in</button>
      </div>
    );
  }
  const p = { ...a.profile, avatar: a.looks.avatar ?? a.profile.avatar };
  return (
    <div className="pf-layout">
      <div className="pf-col">
        <ProfileHeader profile={p} you />
        <LevelCard level={p.level} />
        <LoadoutCard looks={a.looks} avatar={a.looks.avatar} />
        <RewardsTrack level={p.level.level} />
      </div>
      <div className="pf-col">
        <section className="pf-section">
          <header className="pf-section-head"><h3>Profile picture</h3><span className="sl-note">Shown in online lobbies and on your fighter plate in matches</span></header>
          <AvatarPicker value={a.looks.avatar} onPick={(k) => equip('avatar', k)} />
        </section>
        <section className="pf-section">
          <header className="pf-section-head"><h3>Lifetime stats</h3></header>
          <StatGrid profile={p} />
          <Highlights profile={p} />
          <FriendsSection profile={p} you />
        </section>
      </div>
    </div>
  );
}

const TABS = [['profile', 'Profile'], ['account', 'Account']];

export default function AccountPanel({ onClose, tab: startTab }) {
  const a = useAccount();
  const signedIn = a.status === 'signed-in' || a.status === 'playtest';
  const [tab, setTab] = useState(startTab ?? (a.status === 'signed-in' ? 'profile' : 'account'));
  return (
    <Modal onClose={onClose} className="account-modal" label="Account">
      <ModalHead kicker="Account" title={signedIn ? a.name : 'Welcome'} onClose={onClose} />
      <nav className="sl-seg ac-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <div className="ac-body">
        {tab === 'account' ? <AccountTab /> : <ProfileTab onTab={setTab} />}
      </div>
    </Modal>
  );
}
