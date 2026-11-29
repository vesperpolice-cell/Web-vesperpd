'use client';

import { useEffect, useRef, useState } from 'react';

/* The one control that actually re-reads the sheet.
 *
 * Everything else in this app is happy to be minutes old: the browser's own
 * copy in api.ts, the instance's memory, the shared Data Cache, the CDN, and
 * finally Google's copy of the GViz export. That is what makes a page load
 * cheap, and it is also why editing a cell in Google Sheets and pressing
 * Ctrl+F5 shows nothing new — a hard refresh clears one of those five layers.
 *
 * This asks the API for `?fresh=1`, which skips all five. It is deliberately
 * visible to everyone rather than inside the admin badge: the people who edit
 * the sheet by hand are usually already signed in, but anyone checking whether
 * their payment went through has the same question.
 *
 * The server caps how often a client may do this (httpCache.ts), so the button
 * can occasionally come back with a 429 — that is the page's toast to show, not
 * this button's.
 */

type Phase = 'idle' | 'busy' | 'done';

export function RefreshButton({
  onRefresh,
  title = 'ดึงข้อมูลล่าสุดจากชีต (ข้ามแคชทั้งหมด)',
}: {
  /** Should send `fresh` and resolve once the new data is on screen. */
  onRefresh: () => Promise<unknown>;
  title?: string;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  async function run() {
    if (phase === 'busy') return;
    if (timer.current) clearTimeout(timer.current);

    setPhase('busy');
    try {
      await onRefresh();
    } catch {
      /* The page has already told the reader what went wrong; all this button
         owes them is that it has stopped waiting. */
    }

    if (!alive.current) return;
    setPhase('done');
    timer.current = setTimeout(() => {
      if (alive.current) setPhase('idle');
    }, 2500);
  }

  return (
    <button
      type="button"
      onClick={() => void run()}
      disabled={phase === 'busy'}
      aria-busy={phase === 'busy'}
      title={title}
      className={`flex cursor-pointer items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[0.55rem] font-bold tracking-[0.5px] whitespace-nowrap transition disabled:cursor-progress ${
        phase === 'done'
          ? 'border-success/40 bg-success/15 text-success'
          : 'border-accent/30 bg-accent/10 text-accent hover:bg-accent/20'
      }`}
    >
      <span aria-hidden className={phase === 'busy' ? 'inline-block animate-spin' : 'inline-block'}>
        {phase === 'done' ? '✓' : '↻'}
      </span>
      <span className="min-w-[3.1rem] text-left">
        {phase === 'busy' ? 'กำลังโหลด' : phase === 'done' ? 'อัปเดตแล้ว' : 'รีเฟรช'}
      </span>
    </button>
  );
}
