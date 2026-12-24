'use client';
import { useEffect } from 'react';

/** The whole page failed (even the header): a plain notice that reloads by itself, a few times at most. */
export default function GlobalError() {
  useEffect(() => {
    let n = 0;
    try {
      n = Number(sessionStorage.getItem('sp_retry') ?? '0');
      sessionStorage.setItem('sp_retry', String(n + 1));
    } catch {
      /* storage blocked */
    }
    if (n < 3) {
      const t = setTimeout(() => location.reload(), 2500);
      return () => clearTimeout(t);
    }
  }, []);
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#F7F3E9', color: '#1d2533' }}>
        <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
          <p style={{ fontSize: 28, margin: 0 }}>Sahyadri Pearls</p>
          <p style={{ margin: 0, opacity: 0.75 }}>One moment, the shop is getting ready. This page reloads by itself.</p>
          <button type="button" onClick={() => location.reload()} style={{ marginTop: 8, padding: '10px 22px', border: '1px solid #1d2533', background: 'transparent', cursor: 'pointer' }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
