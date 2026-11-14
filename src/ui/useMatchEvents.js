import { useCallback, useRef, useState } from 'react';
import { playMusic, ui } from '../audio/sound.js';
import { SIDE_NAMES } from '../game/engine.js';

const EMPTY_HUD = { score: [], players: [], banner: '', gg: null, arena: '' };

// Turns engine events (local or from the server) into HUD state: scores, READY / GO / KO banners,
// the match-winner overlay, Pokémon-style move banners (one per fighter), and the kill feed
// (v17: one line per K.O., newest on top, fading after FEED_TIME).
const FEED_TIME = 5000;
const FEED_MAX = 5;
export default function useMatchEvents({ onMatchEnd, you } = {}) {
  const youRef = useRef(you); // online: the slot isn't known until after a client takes onEvent
  youRef.current = you;
  const [hud, setHud] = useState(EMPTY_HUD);
  const [moves, setMoves] = useState({ banners: [] });
  const [feed, setFeed] = useState([]); // { key, by: player info | null, victim, ringOut }
  const feedKey = useRef(0);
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
      return { ...m, banners };
    });
    const t = timers.current;
    clearTimeout(t[`out${e.player}`]);
    clearTimeout(t[`rm${e.player}`]);
    t[`out${e.player}`] = setTimeout(() => setBanner((b) => b && { ...b, leaving: true }), 1900);
    t[`rm${e.player}`] = setTimeout(() => setBanner(() => null), 2300);
  }, []);

  const onEvent = useCallback((e) => {
    if (e.type === 'ability') { announce(e); return; }
    if (e.type === 'elim') {
      const info = (i) => (i === null || i === undefined ? null : players.current[i] ?? { name: `Player ${i + 1}`, color: '#ffffff' });
      const key = ++feedKey.current;
      setFeed((f) => [{ key, by: info(e.by), victim: info(e.player), ringOut: !!e.ringOut }, ...f].slice(0, FEED_MAX));
      timers.current[`feed${key}`] = setTimeout(() => setFeed((f) => f.filter((x) => x.key !== key)), FEED_TIME);
      return;
    }
    if (e.type === 'round') {
      players.current = e.players;
      playMusic('battle');
      ui('ready');
      setHud((h) => ({ ...h, score: e.score, players: e.players, gunGame: e.gameMode === 'gunGame', goal: e.goal, arena: e.gameMode === 'gunGame' ? `Gun Game · ${e.arenaName}` : e.arenaName, banner: 'READY', gg: null }));
    }
    if (e.type === 'go') { ui('go'); setHud((h) => ({ ...h, banner: 'GO!' })); }
    if (e.type === 'sudden') { ui('ready'); setHud((h) => ({ ...h, banner: 'SUDDEN DEATH!' })); }
    // Gun Game: someone moved up the ladder.
    if (e.type === 'gun') {
      const last = e.level === e.of - 1;
      players.current = players.current.map((p, i) => (i === e.player ? { ...p, weaponKey: e.weaponKey, weapon: e.weapon } : p));
      setHud((h) => ({ ...h, score: e.score, players: players.current, bannerColor: e.color, banner: last ? `${e.name}: FINAL WEAPON!` : `${e.name} → ${e.weapon} (${e.level + 1}/${e.of})` }));
    }
    if (e.type === 'ko') {
      const name = (i) => players.current[i]?.name ?? `Player ${i + 1}`;
      const teams = e.team !== undefined; // v31: Teams rounds are won by a side
      const text = teams ? (e.team === null ? 'DRAW' : `${SIDE_NAMES[e.team]} wins!`)
        : e.winner === null ? 'DRAW' : name(e.winner) === 'You' ? 'You win!' : `${name(e.winner)} wins!`;
      if (e.matchWinner === null) {
        ui('round');
        setHud((h) => ({ ...h, score: e.score, banner: text, bannerColor: e.winner === null ? '#6c7585' : players.current[e.winner]?.color }));
        return;
      }
      // The fanfare is for winners: no one to cheer for when the CPU or another player beats you.
      const me = youRef.current ?? players.current.findIndex((p) => p.name === 'You');
      // the winning side: the winner, or everyone on their team
      const winners = teams ? players.current.map((p, i) => (p.team === e.matchTeam ? i : -1)).filter((i) => i >= 0) : [e.matchWinner];
      playMusic('menu');
      if (!(me >= 0 && !winners.includes(me))) ui('win');
      const text2 = teams ? `${SIDE_NAMES[e.matchTeam]} wins the match` : name(e.matchWinner) === 'You' ? 'You win the match' : `${name(e.matchWinner)} wins the match`;
      setHud((h) => ({
        ...h, score: e.score,
        gg: { winner: e.matchWinner, winners, color: players.current[e.matchWinner]?.color, text: text2, figures: winners.map((i) => ({ looks: players.current[i]?.looks ?? {}, color: players.current[i]?.color, name: name(i) })) },
      }));
      endRef.current?.(e);
    }
  }, [announce]);

  const reset = useCallback(() => {
    setHud(EMPTY_HUD);
    setMoves({ banners: [] });
    setFeed([]);
  }, []);

  // v31: joining mid-round (watching a match): the fighters from the start message, since that
  // round's event has already gone by.
  const seed = useCallback((list, score) => {
    players.current = list;
    setHud((h) => ({ ...h, players: list, score: score ?? list.map(() => 0) }));
  }, []);

  return { hud, setHud, moves, feed, onEvent, reset, seed };
}
