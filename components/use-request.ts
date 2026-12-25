"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface Request<T> {
  /** Kept while the same address reloads, dropped when the address changes. */
  data: T | null;
  /** The server's message, or an empty string when there was none. */
  error: string | null;
  loading: boolean;
  /** `query` applies to this one reload, for example "?refresh=1". */
  reload: (query?: string) => void;
}

/** Loads JSON from our own API. `refreshAfterMs` reloads old data when the page comes back into view. */
export function useRequest<T>(url: string | null, refreshAfterMs?: number): Request<T> {
  const [attempt, setAttempt] = useState({ count: 0, query: "" });
  const [settled, setSettled] = useState<{ url: string | null; count: number; data: T | null; error: string | null }>({
    url: null,
    count: 0,
    data: null,
    error: null,
  });
  const loadedAt = useRef(0);

  useEffect(() => {
    if (!url) {
      return;
    }
    let cancelled = false;

    async function load(address: string) {
      let data: T | null = null;
      let error: string | null = null;
      try {
        const response = await fetch(address);
        const payload = (await response.json()) as T & { error?: string };
        if (response.ok) {
          data = payload;
        } else {
          error = payload.error ?? "";
        }
      } catch {
        error = "";
      }
      if (cancelled) {
        return;
      }
      loadedAt.current = Date.now();
      setSettled((previous) => ({
        url,
        count: attempt.count,
        data: data ?? (previous.url === url ? previous.data : null),
        error,
      }));
    }

    void load(url + attempt.query);
    return () => {
      cancelled = true;
    };
  }, [url, attempt]);

  const reload = useCallback((query = "") => setAttempt((previous) => ({ count: previous.count + 1, query })), []);

  useEffect(() => {
    if (!refreshAfterMs) {
      return;
    }
    function onVisible() {
      if (document.visibilityState === "visible" && loadedAt.current > 0 && Date.now() - loadedAt.current > (refreshAfterMs ?? 0)) {
        reload();
      }
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshAfterMs, reload]);

  const current = settled.url === url;
  return {
    data: current ? settled.data : null,
    error: current ? settled.error : null,
    loading: url !== null && (!current || settled.count !== attempt.count),
    reload,
  };
}
