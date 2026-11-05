import { useLayoutEffect, useRef, useState } from 'react';
import { useAccount } from '../account/account.js';
import { tickerLines } from '../news.js';

// The scrolling news bar along the top of the main menu. The lines repeat as enough copies to fill
// the bar plus one, and the track slides right by one copy on a loop, so it never shows a gap.

const SPEED = 40; // px per second

export default function NewsTicker() {
  const account = useAccount();
  const bar = useRef(null);
  const group = useRef(null);
  const [fit, setFit] = useState({ copies: 2, seconds: 20 });

  useLayoutEffect(() => {
    const measure = () => {
      const w = group.current.offsetWidth;
      if (w) setFit({ copies: Math.ceil(bar.current.offsetWidth / w) + 1, seconds: w / SPEED });
    };
    const watch = new ResizeObserver(measure); // the window, and the text (web font loading, signing in)
    watch.observe(bar.current);
    watch.observe(group.current);
    return () => watch.disconnect();
  }, []);

  const lines = tickerLines(account);
  return (
    <div ref={bar} className="news-ticker" role="marquee" aria-label="News">
      <div className="ticker-track" style={{ '--ticker-copies': fit.copies, '--ticker-time': `${fit.seconds}s` }}>
        {Array.from({ length: fit.copies }, (_, i) => (
          <div key={i} ref={i === 0 ? group : null} className="ticker-group" aria-hidden={i > 0}>
            {lines.map((line) => <span key={line}>{line}</span>)}
          </div>
        ))}
      </div>
    </div>
  );
}
