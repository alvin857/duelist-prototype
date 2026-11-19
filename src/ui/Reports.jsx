import { useEffect, useState } from 'react';
import { loadReports, reviewReport } from '../account/account.js';
import { REPORT_REASONS } from '../account/friends.js';
import { RoleTags } from './Profile.jsx';
import { ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// v36: admins review player reports (server accounts.js reportsView). Each report can be marked
// resolved (acted on) or dismissed, and reopened. Tapping a reported name shows just their reports.
const TABS = [['open', 'Open'], ['resolved', 'Resolved'], ['dismissed', 'Dismissed'], ['all', 'All']];
const REASON = Object.fromEntries(REPORT_REASONS);
const statusOf = (r) => r.review?.status ?? 'open';
const when = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Reports({ onBack }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('open');
  const [who, setWho] = useState(null); // only this player's reports
  const [busy, setBusy] = useState(null);

  useEffect(() => {
    let live = true;
    loadReports().then((d) => live && setData(d), (e) => live && setError(e.message));
    return () => { live = false; };
  }, []);

  const review = async (id, status) => {
    setBusy(id);
    setError('');
    try { setData(await reviewReport(id, status)); } catch (e) { setError(e.message); }
    setBusy(null);
  };

  const list = (data?.reports ?? [])
    .filter((r) => tab === 'all' || statusOf(r) === tab)
    .filter((r) => !who || r.about.toLowerCase() === who.toLowerCase());

  return (
    <div className="screen sl-screen reports-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Admin" title="Reports"
        right={data && <span className="sl-wallet">{data.open} open · {data.total} total</span>} />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <main className="reports-main">
        {who && (
          <p className="sl-note reports-filter">Showing reports about <b>{who}</b> <button className="sl-btn small" onClick={() => setWho(null)}>Show everyone</button></p>
        )}
        {error && <p className="sl-note warn">{error}</p>}
        {!data && !error && <p className="sl-note">Loading reports…</p>}
        {data && !list.length && <p className="sl-note">{tab === 'open' ? 'No open reports. All caught up!' : 'Nothing here.'}</p>}
        <ul className="reports-list">
          {list.map((r) => {
            const st = statusOf(r);
            return (
              <li key={r.id} className={`sl-panel report-card st-${st}`}>
                <div className="report-head">
                  <button className="report-who" onClick={() => setWho(r.about)} title="Show only reports about this player">
                    <b>{r.about}</b><RoleTags roles={r.roles} />
                  </button>
                  <span className="report-reason">{REASON[r.reason] ?? r.reason}</span>
                  {r.total > 1 && <span className="report-count">{r.total} reports</span>}
                </div>
                {r.note ? <p className="report-note">“{r.note}”</p> : <p className="report-note dim">No note.</p>}
                <div className="report-foot">
                  <small>from <b>{r.from}</b> · {when(r.at)}{r.review && ` · ${r.review.status} by ${r.review.by}, ${when(r.review.at)}`}</small>
                  <span className="report-actions">
                    {st !== 'resolved' && <button className="sl-btn small primary" disabled={busy === r.id} onClick={() => review(r.id, 'resolved')}>Resolve</button>}
                    {st !== 'dismissed' && <button className="sl-btn small" disabled={busy === r.id} onClick={() => review(r.id, 'dismissed')}>Dismiss</button>}
                    {st !== 'open' && <button className="sl-btn small" disabled={busy === r.id} onClick={() => review(r.id, 'open')}>Reopen</button>}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </main>
    </div>
  );
}
