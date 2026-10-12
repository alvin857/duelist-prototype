import { useCallback, useRef, useState } from 'react';

const EMPTY_HUD = { score: [], players: [], banner: '', gg: null, arena: '' };

// Turns engine events (local or from the server) into HUD state: scores, READY / GO / KO banners,
// the match-winner overlay, and Pokémon-style move banners (one per fighter) plus a dialog line.
export default function useMatchEvents({ onMatchEnd } = {}) {
  const [hud, setHud] = useState(EMPTY_HUD);
  const [moves, setMoves] = useState({ banners: [], dialog: null });
  const timers = useRef({});
  const players = useRef([]);
  const endRef = useRef(onMatchEnd);
  endRef.current = onMatchEnd;

  const announce = useCallback((e) => {
    const key = `${e.player}-${e.ability.id}-${performance.now()}`;
    const setBanner = (fn) => setMoves((m) => {
      const banners = [...m.banners];
      banners[e.player] = fn(banners[e.player]);
      return { ...m, banners };
    });
    setMoves((m) => {
      const prev = m.banners[e.player];
      // Rapid repeats of the same move keep the banner up instead of restarting it.
      const same = prev && !prev.leaving && prev.ability.id === e.ability.id && prev.weaponKey === e.weaponKey;
      const banners = [...m.banners];
      banners[e.player] = same ? prev : { ...e, key };
      return { banners, dialog: same && m.dialog ? m.dialog : { ...e, key } };
    });
    const t = timers.current;
    clearTimeout(t[`out${e.player}`]);
    clearTimeout(t[`rm${e.player}`]);
    t[`out${e.player}`] = setTimeout(() => setBanner((b) => b && { ...b, leaving: true }), 1900);
    t[`rm${e.player}`] = setTimeout(() => setBanner(() => null), 2300);
    clearTimeout(t.dialog);
    t.dialog = setTimeout(() => setMoves((m) => ({ ...m, dialog: null })), 3600);
  }, []);

  const onEvent = useCallback((e) => {
    if (e.type === 'ability') { announce(e); return; }
    if (e.type === 'round') {
      players.current = e.players;
      setHud((h) => ({ ...h, score: e.score, players: e.players, arena: e.arenaName, banner: 'READY', gg: null }));
    }
    if (e.type === 'go') setHud((h) => ({ ...h, banner: 'GO!' }));
    if (e.type === 'ko') {
      const name = (i) => players.current[i]?.name ?? `Player ${i + 1}`;
      const text = e.winner === null ? 'DRAW' : `${name(e.winner)} wins!`;
      if (e.matchWinner === null) {
        setHud((h) => ({ ...h, score: e.score, banner: text }));
        return;
      }
      setHud((h) => ({ ...h, score: e.score, gg: { winner: e.matchWinner, color: players.current[e.matchWinner]?.color, text: `${name(e.matchWinner)} wins the match` } }));
      endRef.current?.(e);
    }
  }, [announce]);

  const reset = useCallback(() => {
    setHud(EMPTY_HUD);
    setMoves({ banners: [], dialog: null });
  }, []);

  return { hud, setHud, moves, onEvent, reset };
}
