import { useEffect, useRef } from 'react';
import './live/live.css';
import { CoinGlyph, Modal, ModalHead } from './sleek.jsx';

// The first time a 1-player match starts against a bot with a chosen weapon (v37): explain that it
// pays no coins, and offer to make the bot random. Shown once (either answer settles it; closing it
// doesn't start the match, so it comes back next time).
const SEEN = 'seenNoCoins';
export const noCoinsSeen = () => { try { return localStorage.getItem(SEEN) === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* private window */ } };

export default function NoCoins({ weapon, onRandom, onPlay, onClose }) {
  const first = useRef(null);
  useEffect(() => first.current?.focus(), []);
  return (
    <Modal onClose={onClose} className="nocoins" label="This match pays no coins">
      <ModalHead kicker="Heads up" title="This match pays no coins" onClose={onClose} />
      <div className="nocoins-art" aria-hidden="true"><CoinGlyph size={64} /></div>
      <p className="sl-note">You only earn coins when the bot has <b>random weapons</b>. You picked <b>{weapon}</b> for it. You’ll still get XP and quest progress either way.</p>
      <button ref={first} className="sl-btn primary" onClick={() => { markSeen(); onRandom(); }}>Make the bot random and play</button>
      <button className="sl-btn" onClick={() => { markSeen(); onPlay(); }}>Play for no coins</button>
      <p className="sl-note">You’ll only see this once. The setup screen always shows when a match pays no coins.</p>
    </Modal>
  );
}
