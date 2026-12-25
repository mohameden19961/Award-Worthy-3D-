import { useCallback, useEffect, useState } from 'react';

export interface Notice {
  /** New for every message, so the same words can be shown and announced twice. */
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

let nextId = 1;

/** One short message at a time about something that just happened, cleared after a while. */
export function useNotice(seconds = 7) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const say = useCallback((text: string, action?: Notice['action']) => setNotice({ id: nextId++, text, action }), []);
  const clear = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(clear, seconds * 1000);
    return () => window.clearTimeout(id);
  }, [notice, seconds, clear]);
  return { notice, say, clear };
}
