import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { accountNow } from '../account/account.js';
import { apiUrl } from '../account/api.js';
import { CHANGES } from '../news.js';
import { siteName } from '../site.js';

// Debug console (every version): Cmd+Shift+C (Ctrl+Shift+C on Windows / Linux) opens it, as does `
// (backquote) when the browser keeps Cmd/Ctrl+Shift+C for its own inspector. It shows the page's
// warnings and errors as they happen and runs commands (/help lists them). Other modules add
// commands with registerCommand (App.jsx: /tutorial, /fps).

// ---- Log capture: console.warn / console.error / uncaught errors, plus /logs for everything ----
const MAX_LOG = 300;
const log = []; // { t, level, text }
const listeners = new Set();
let version = 0;
const notify = () => { version += 1; for (const l of listeners) l(); };
const fmt = (a) => {
  if (a instanceof Error) return a.stack || `${a.name}: ${a.message}`;
  if (typeof a === 'string') return a;
  try { return JSON.stringify(a); } catch { return String(a); }
};
function push(level, text) {
  log.push({ t: new Date(), level, text });
  if (log.length > MAX_LOG) log.splice(0, log.length - MAX_LOG);
  notify();
}
for (const level of ['log', 'info', 'warn', 'error']) {
  const orig = console[level].bind(console);
  console[level] = (...args) => {
    orig(...args);
    try { push(level, args.map(fmt).join(' ')); } catch { /* never break logging */ }
  };
}
addEventListener('error', (e) => push('error', e.error ? fmt(e.error) : `${e.message} (${e.filename}:${e.lineno})`));
addEventListener('unhandledrejection', (e) => push('error', `Unhandled rejection: ${fmt(e.reason)}`));

// ---- Commands ----
const commands = new Map(); // name → { help, run(args, out) }
// run(args, out): out(text, level?) prints a line; return 'close' to close the console after.
export function registerCommand(name, { help, run }) {
  commands.set(name, { help, run });
  return () => { if (commands.get(name)?.run === run) commands.delete(name); };
}

const time = (d) => d.toTimeString().slice(0, 8);

registerCommand('help', {
  help: 'List the commands',
  run: (_, out) => {
    for (const [n, c] of [...commands].sort(([a], [b]) => a.localeCompare(b))) out(`/${n}  ${c.help}`);
  },
});
registerCommand('clear', { help: 'Clear the console', run: (_, out) => out.clear() });
registerCommand('logs', {
  help: 'Show the last log lines (all levels): /logs [count]',
  run: ([n], out) => {
    const k = Math.max(1, Math.min(MAX_LOG, Number(n) || 50));
    const rows = log.slice(-k);
    if (!rows.length) out('No logs yet.');
    for (const r of rows) out(`${time(r.t)} [${r.level}] ${r.text}`, r.level);
  },
});
registerCommand('info', {
  help: 'Version, site, screen and account details',
  run: (_, out) => {
    const a = accountNow();
    const root = getComputedStyle(document.documentElement);
    out(`Version ${CHANGES[0]?.[0] ?? '?'} · site ${siteName()} · server ${new URL(apiUrl(''), location.href).origin}`);
    out(`Window ${innerWidth}×${innerHeight} @${devicePixelRatio}x · UI scale ${(+root.getPropertyValue('--ui-scale') || 1).toFixed(2)}${document.documentElement.classList.contains('framed') ? ' · phone menu' : ''}`);
    out(`Account: ${a.status}${a.name ? ` · ${a.name}` : ''}${a.offline ? ' · offline' : ''}`);
    out(`Browser: ${navigator.userAgent}`);
  },
});
registerCommand('reload', { help: 'Reload the game', run: () => location.reload() });

// ---- The console ----
let openNow = false;
const openers = new Set();
const setOpen = (v) => { openNow = v; for (const l of openers) l(); };
const useOpen = () => useSyncExternalStore((l) => { openers.add(l); return () => openers.delete(l); }, () => openNow);
const typing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]');

addEventListener('keydown', (e) => {
  const combo = e.code === 'KeyC' && e.shiftKey && (e.metaKey || e.ctrlKey) && !e.altKey;
  const tick = e.code === 'Backquote' && !e.metaKey && !e.ctrlKey && !e.altKey && (openNow || !typing(e.target));
  if (!combo && !tick) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  setOpen(!openNow);
}, true);

export default function DevConsole() {
  const open = useOpen();
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => version);
  const [lines, setLines] = useState([]); // { text, level }
  const [since, setSince] = useState(0); // log entries before this are older than the console's lines
  const [text, setText] = useState('');
  const history = useRef([]);
  const hi = useRef(-1);
  const input = useRef(null);
  const end = useRef(null);

  // Warnings and errors show up as they happen.
  const fresh = log.filter((r) => r.t.getTime() >= since && (r.level === 'warn' || r.level === 'error'));
  const shown = [...lines, ...fresh.map((r) => ({ text: `${time(r.t)} ${r.text}`, level: r.level, at: r.t.getTime() }))]
    .sort((a, b) => (a.at ?? 0) - (b.at ?? 0));

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); });

  const run = (raw) => {
    const line = raw.trim();
    if (!line) return;
    history.current = [line, ...history.current.filter((h) => h !== line)].slice(0, 50);
    hi.current = -1;
    const added = [{ text: `> ${line}`, level: 'cmd', at: Date.now() }];
    const out = (t, level = 'out') => added.push({ text: String(t), level, at: Date.now() });
    let cleared = false;
    out.clear = () => { cleared = true; };
    const [name, ...args] = line.replace(/^\//, '').split(/\s+/);
    const cmd = commands.get(name.toLowerCase());
    let result;
    if (!cmd) out(`Unknown command: /${name}. Type /help for the list.`, 'warn');
    else {
      try { result = cmd.run(args, out); } catch (err) { out(`Error: ${err.message}`, 'error'); }
    }
    if (cleared) { setLines([]); setSince(Date.now()); } else setLines((l) => [...l, ...added].slice(-400));
    if (result === 'close') setOpen(false);
  };

  const onKey = (e) => {
    e.stopPropagation(); // keep typing out of the game's controls
    if (e.key === 'Enter') { run(text); setText(''); }
    else if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const h = history.current;
      if (!h.length) return;
      hi.current = e.key === 'ArrowUp' ? Math.min(h.length - 1, hi.current + 1) : Math.max(-1, hi.current - 1);
      setText(hi.current < 0 ? '' : h[hi.current]);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const p = text.replace(/^\//, '').toLowerCase();
      const m = [...commands.keys()].filter((n) => n.startsWith(p));
      if (m.length === 1) setText(`/${m[0]} `);
      else if (m.length > 1) setLines((l) => [...l, { text: m.map((n) => `/${n}`).join('   '), level: 'out', at: Date.now() }]);
    }
  };

  if (!open) return null;
  return (
    <div className="dev-console" role="dialog" aria-label="Console" onKeyUp={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
      <div className="dev-head">
        <b>Console</b>
        <span>/help for commands · Esc to close</span>
        <button onClick={() => setOpen(false)} aria-label="Close">×</button>
      </div>
      <div className="dev-out">
        {!shown.length && <div className="dev-line dev-out-hint">Warnings and errors show here. Type /help.</div>}
        {shown.map((l, i) => <div key={i} className={`dev-line dev-l-${l.level}`}>{l.text}</div>)}
        <div ref={end} />
      </div>
      <div className="dev-in">
        <span>›</span>
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey}
          spellCheck={false} autoCapitalize="off" autoComplete="off" placeholder="/help" aria-label="Command" />
      </div>
    </div>
  );
}
