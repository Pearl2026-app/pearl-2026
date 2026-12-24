'use client';
import { useEffect } from 'react';

/**
 * A page that failed to load (usually the shop restarting for a moment): a calm notice that tries again by itself,
 * instead of the browser's bare "Application error".
 */
export default function PageError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const n = Number(sessionStorage.getItem('sp_retry') ?? '0');
        if (n < 3) {
          sessionStorage.setItem('sp_retry', String(n + 1));
          location.reload();
          return;
        }
      } catch {
        /* storage blocked: fall back to reset */
      }
      reset();
    }, 2500);
    return () => clearTimeout(t);
  }, [reset]);
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="font-serif text-3xl">One moment</p>
      <p className="max-w-sm text-muted">We are getting this page ready. It will load by itself in a few seconds.</p>
      <button type="button" onClick={() => location.reload()} className="lux-track mt-2 min-h-11 border border-ink/30 px-6 text-[11px]">
        Try again
      </button>
    </main>
  );
}
