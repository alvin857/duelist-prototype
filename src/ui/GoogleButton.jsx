import { useEffect, useRef, useState } from 'react';
import { useAccount } from '../account/account.js';
import { onCrazyGames } from '../site.js';

// Google's own "Sign in with Google" button (Google Identity Services, loaded on first use).
// onCredential(idToken) runs when the player signs in; the server checks the token. Renders nothing
// when the server has no Google client ID, and never on CrazyGames.
const GIS = 'https://accounts.google.com/gsi/client';
let loading = null;
let initialized = null; // client ID GIS was initialized with
let handler = null; // the mounted button's callback (GIS takes one callback per page)

function loadGis() {
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS;
    s.async = true;
    s.onload = () => resolve(window.google.accounts.id);
    s.onerror = () => { loading = null; reject(new Error('Couldn’t load Google sign-in')); };
    document.head.appendChild(s);
  });
  return loading;
}

// Never on CrazyGames (their rules: no outside logins); their own login is used there.
export default function GoogleButton(props) {
  return onCrazyGames() ? null : <GisButton {...props} />;
}

function GisButton({ onCredential, text = 'continue_with' }) {
  const { googleClientId } = useAccount();
  const ref = useRef(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const [error, setError] = useState('');
  useEffect(() => {
    if (!googleClientId) return undefined;
    let alive = true;
    loadGis().then((id) => {
      if (!alive || !ref.current) return;
      if (initialized !== googleClientId) {
        id.initialize({ client_id: googleClientId, ux_mode: 'popup', callback: (r) => handler?.(r.credential) });
        initialized = googleClientId;
      }
      handler = (c) => cb.current(c);
      id.renderButton(ref.current, { theme: 'filled_blue', size: 'large', shape: 'pill', text, width: Math.min(360, ref.current.clientWidth || 300) });
    }, (e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [googleClientId, text]);
  if (!googleClientId) return null;
  return (
    <div className="io-google">
      <div ref={ref} className="io-google-btn" />
      {error && <p className="sl-note warn">{error}</p>}
    </div>
  );
}
