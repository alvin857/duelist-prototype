import { useEffect, useState } from 'react';
import { CHANGES, NEWS, markNewsRead, newsUnread } from '../news.js';
import { ScreenHeader } from './sleek.jsx';
import StageMount from './stage/StageMount.jsx';

// News (v21): two tabs, news posts (src/news.js NEWS) and the full changelog (CHANGES).

const TABS = [['news', 'News'], ['changelog', 'Changelog']];
const fmtDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

const Bullets = ({ items }) => <ul className="news-list">{items.map((t) => <li key={t}>{t}</li>)}</ul>;

export default function News({ onBack, tab: startTab = 'news' }) {
  const [tab, setTab] = useState(startTab);
  useEffect(() => { if (tab === 'news') markNewsRead(); }, [tab]);
  return (
    <div className="screen sl-screen news-screen">
      <StageMount />
      <div className="sl-bg" aria-hidden="true" />
      <ScreenHeader onBack={onBack} kicker="Stickmen Party" title="News" />
      <nav className="shop-tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`shop-tab ${tab === k ? 'on' : ''} ${k === 'news' && tab !== 'news' && newsUnread() ? 'news-unread' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      <main className="shop-main news-main">
        {tab === 'news' && (NEWS.length ? NEWS.map((n) => (
          <article key={`${n.date}-${n.title}`} className="sl-panel news-post">
            <span className="sl-kicker">{fmtDate(n.date)}{n.until && ` – ${fmtDate(n.until)}`}</span>
            <h2>{n.title}</h2>
            {[].concat(n.body ?? []).map((para, i) => <p key={i}>{para}</p>)}
            {n.list && <Bullets items={n.list} />}
          </article>
        )) : <p className="sl-note shop-empty">No news yet. Check back soon!</p>)}
        {tab === 'changelog' && (
          <ol className="sl-panel news-log">
            {CHANGES.map(([v, text, details]) => (
              <li key={v}><b>{v}</b>
                <div>
                  <p>{text}</p>
                  {details?.map(([title, items]) => <section key={title}><h3>{title}</h3><Bullets items={items} /></section>)}
                </div>
              </li>
            ))}
          </ol>
        )}
      </main>
    </div>
  );
}
