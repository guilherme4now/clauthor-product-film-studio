/**
 * Computes progressive polling delay to cut Supabase read load under high concurrency:
 * - Ticks 0..3 (first ~6s): 1500ms for snappy initial feedback
 * - Ticks 4..11 (~6s..30s): 3000ms
 * - Ticks 12+ (>30s): 5000ms
 */
export function nextAdaptivePollDelayMs(tickCount: number): number {
  if (tickCount < 4) return 1500;
  if (tickCount < 12) return 3000;
  return 5000;
}

/**
 * Runs an async poll callback with adaptive backoff and pauses automatically while the tab is hidden.
 * Return `true` from `fn` to stop polling immediately.
 */
export function startAdaptivePoll(fn: () => Promise<boolean | void>): () => void {
  let stopped = false;
  let tick = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const schedule = () => {
    if (stopped) return;
    const delay = nextAdaptivePollDelayMs(tick);
    timer = setTimeout(() => {
      void run();
    }, delay);
  };

  const run = async () => {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      schedule();
      return;
    }
    tick++;
    try {
      const done = await fn();
      if (done === true) {
        stopped = true;
        if (typeof document !== 'undefined') {
          document.removeEventListener('visibilitychange', onVisibilityChange);
        }
        return;
      }
    } catch {
      // keep polling with backoff on transient errors
    }
    schedule();
  };

  const onVisibilityChange = () => {
    if (stopped) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      if (timer) clearTimeout(timer);
      void run();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  void run();

  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
