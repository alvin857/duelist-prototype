// CrazyGames accounts (v36), in the CrazyGames build only (site.js onCrazyGames). Their SDK v3 is
// loaded and, when the player is logged in to CrazyGames, they're signed in to the game with it:
// the SDK gives a signed token (JWT) that the server checks (server/accounts.js, POST
// /api/crazygames) before signing them in to the game account linked to their CrazyGames account,
// linking the account already signed in here, or making one. Their progress is then saved on the
// game server under their CrazyGames login, with no sign-in screen.
import { useSyncExternalStore } from 'react';
import { onCrazyGames } from '../site.js';
import { setMuted } from '../audio/sound.js';
import { accountNow, accountReady, signInWithCrazyGames } from './account.js';

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
// Set when the player signs out of the game here, so they aren't signed straight back in until
// they reload or ask for it.
export const SIGNED_OUT = 'cgSignedOut';

let sdk = null;
let available = false; // CrazyGames accounts work here
const listeners = new Set();
const notify = () => { for (const l of listeners) l(); };

function loadScript() {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Couldn’t load the CrazyGames SDK'));
    document.head.append(s);
  });
}

// A fresh token for the logged-in CrazyGames player (asked for each time, as their docs say).
export function crazyGamesToken() {
  if (!available) return Promise.reject(new Error('CrazyGames accounts aren’t available here'));
  return sdk.user.getUserToken({ signingKeyType: 'IN_GAME_AUTH' });
}

const skipped = () => { try { return !!sessionStorage.getItem(SIGNED_OUT); } catch { return false; } };
const unskip = () => { try { sessionStorage.removeItem(SIGNED_OUT); } catch { /* fine */ } };

// Gameplay events (their QA checks these): gameplayStart whenever a match is being played,
// gameplayStop on every break (pause, match over, menus). Called with the state on every change;
// only real changes reach the SDK.
let ready = false;
let playing = false; // what the game says
let told = false; // what the SDK was last told
function tell() {
  if (!ready || playing === told) return;
  told = playing;
  try { if (playing) sdk.game.gameplayStart(); else sdk.game.gameplayStop(); } catch (e) { console.warn('CrazyGames gameplay:', e); }
}
export function setGameplay(on) {
  playing = !!on;
  tell();
}

// ---- Multiplayer (their multiplayer requirements) ----
// Chat off (game.settings.disableChat): no quick-chat sent or shown.
let chatOff = false;
export const chatDisabled = () => chatOff;
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
export const useChatDisabled = () => useSyncExternalStore(subscribe, () => chatOff);
function applySettings(s) {
  setMuted(s?.muteAudio);
  if (!!s?.disableChat !== chatOff) { chatOff = !!s?.disableChat; notify(); }
}

// Joining a room from CrazyGames: an invite link (inviteParams.room at startup), an invite while
// already playing (join room listener), or instant multiplayer (straight into a new private room).
// App.jsx handles it: { code } joins that room, { create: true } makes one.
let pendingJoin = null;
let joinHandler = null;
const ROOM_CODE = /^[A-Za-z0-9]{3,12}$/;
function deliverJoin(j) {
  if (joinHandler) joinHandler(j); else pendingJoin = j;
}
export function onCrazyGamesJoin(cb) {
  joinHandler = cb;
  if (pendingJoin) { const j = pendingJoin; pendingJoin = null; cb(j); }
  return () => { if (joinHandler === cb) joinHandler = null; };
}
const roomFrom = (params) => { const c = String(params?.room ?? '').trim(); return ROOM_CODE.test(c) ? c.toUpperCase() : null; };

// The room the player is in, for CrazyGames' friends/invite features (null: left it).
let roomNow = null; // { code, joinable }
let roomTold = null;
function tellRoom() {
  if (!ready) return;
  const key = roomNow ? `${roomNow.code}:${roomNow.joinable}` : null;
  if (key === roomTold) return;
  try {
    if (roomNow) sdk.game.updateRoom({ roomId: roomNow.code, isJoinable: roomNow.joinable, inviteParams: { room: roomNow.code } });
    else if (roomTold) sdk.game.leftRoom();
  } catch (e) { console.warn('CrazyGames room:', e); }
  roomTold = key;
}
export function reportRoom(room) {
  roomNow = room;
  tellRoom();
}
// A CrazyGames link that opens the game and joins this room (null outside CrazyGames).
export function crazyGamesInviteLink(code) {
  if (!ready) return null;
  try { return sdk.game.inviteLink({ room: code }); } catch { return null; }
}

let busy = null;
async function signInNow(force = false) {
  if (!available || (!force && skipped())) return;
  const user = await sdk.user.getUser().catch(() => null);
  if (!user) return;
  await accountReady();
  if (accountNow().status === 'playtest') return;
  await signInWithCrazyGames(await crazyGamesToken());
}
const signIn = (force) => (busy ??= signInNow(force).catch((e) => console.warn('CrazyGames sign-in:', e)).finally(() => { busy = null; }));

export async function startCrazyGames() {
  if (!onCrazyGames()) return;
  try {
    await loadScript();
    sdk = window.CrazyGames?.SDK;
    if (!sdk) return;
    await sdk.init();
    if (sdk.environment === 'disabled') return;
    // The game's files are loaded by now (the SDK loads after them).
    try { sdk.game.loadingStop(); } catch { /* fine */ }
    ready = true;
    tell();
    tellRoom();
    try {
      const invited = roomFrom(sdk.game.inviteParams);
      if (invited) deliverJoin({ code: invited });
      else if (sdk.game.isInstantMultiplayer) deliverJoin({ create: true });
      sdk.game.addJoinRoomListener((params) => { const c = roomFrom(params); if (c) deliverJoin({ code: c }); });
    } catch (e) { console.warn('CrazyGames invites:', e); }
    // CrazyGames can mute the game (game.settings.muteAudio); that wins over the volume settings.
    try {
      applySettings(sdk.game.settings);
      sdk.game.addSettingsChangeListener(applySettings);
    } catch (e) { console.warn('CrazyGames settings:', e); }
    available = !!sdk.user?.isUserAccountAvailable;
    notify();
    if (!available) return;
    // Logging in to CrazyGames while playing (logging out reloads the page).
    sdk.user.addAuthListener((user) => { if (user) { unskip(); signIn(true); } });
    await signIn();
  } catch (e) {
    console.warn('CrazyGames SDK:', e);
  }
}

// The "Sign in with CrazyGames" button: their login window if needed, then sign in (or link the
// CrazyGames account to the game account signed in here).
export async function crazyGamesLogin() {
  unskip();
  const user = await sdk.user.getUser().catch(() => null);
  if (!user) await sdk.user.showAuthPrompt(); // throws userCancelled when they close it
  await signInNow(true);
}

export const useCrazyGames = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => available);
