'use client';

/* Data-fetching hook with a small shared cache.
   Fetchers come from lib/client/queries.ts, so results stay typed
   end-to-end from the Elysia server. */

import { useCallback, useEffect, useRef, useState } from 'react';

const CACHE_TTL = 60_000;

interface CacheEntry {
  data: unknown;
  timestamp: number;
}

const cache = new Map<string, CacheEntry>();

export function clearApiCache(prefix?: string): void {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of cache.keys()) {
    if (key.startsWith(prefix)) cache.delete(key);
  }
}

interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Resolves when the request it started has landed — for the refresh button,
      which spins until then rather than claiming success on the click. */
  reload: () => Promise<void>;
}

/**
 * Runs `fetcher` when `enabled`, caching by `cacheKey`.
 *
 * The fetcher is held in a ref so callers can pass an inline arrow without
 * retriggering on every render; `cacheKey` is the real dependency.
 *
 * `enabled` lets a caller defer a request until its data is actually needed —
 * each one here is a Google Sheets round trip, so fetching every tab up front
 * costs real latency for data most visitors never look at.
 *
 * `reload()` is the refresh button: it drops this module's copy *and* tells the
 * fetcher it may ask the server to skip its caches too, which is the difference
 * between re-reading a 60-second-old answer and reading the sheet. The fetchers
 * in queries.ts take that flag; one that ignores it simply reloads from the
 * server's caches, which is what this hook could do before.
 */
export function useApi<T>(
  fetcher: (fresh?: boolean) => Promise<T>,
  cacheKey: string,
  enabled = true
): AsyncState<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [nonce, setNonce] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  /* Read inside the effect rather than held in state: it is a one-shot flag
     for the request the reload started, and putting it in state would make the
     effect's dependency list re-run it a second time. */
  const freshRef = useRef(false);

  /* Whoever asked for the reload in flight, so `reload()` can hand back a
     promise that settles when the data does. A second call releases the first
     rather than leaving it pending forever. */
  const waiterRef = useRef<(() => void) | null>(null);
  const settle = useCallback(() => {
    const waiter = waiterRef.current;
    waiterRef.current = null;
    waiter?.();
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let active = true;

    const hit = cache.get(cacheKey);
    const fresh = freshRef.current;
    freshRef.current = false;

    if (nonce === 0 && !fresh && hit && Date.now() - hit.timestamp < CACHE_TTL) {
      setData(hit.data as T);
      setLoading(false);
      settle();
      return;
    }

    setLoading(true);
    setError(null);

    fetcherRef
      .current(fresh)
      .then((result) => {
        if (!active) return;
        cache.set(cacheKey, { data: result, timestamp: Date.now() });
        setData(result);
        setLoading(false);
        settle();
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message);
        setLoading(false);
        settle();
      });

    return () => {
      active = false;
    };
  }, [cacheKey, nonce, enabled, settle]);

  const reload = useCallback(() => {
    cache.delete(cacheKey);
    freshRef.current = true;

    settle();
    const settled = new Promise<void>((resolve) => {
      waiterRef.current = resolve;
    });

    setNonce((n) => n + 1);
    return settled;
  }, [cacheKey, settle]);

  return { data, error, loading, reload };
}
