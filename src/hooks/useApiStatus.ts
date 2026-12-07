import { useEffect, useState } from 'react';

/**
 * Polls the OMNI Pulse API and reports reachability.
 * `null` = still checking, `true` = online, `false` = offline.
 *
 * A single module-level poller is shared by every consumer, so mounting
 * this hook in the layout header AND a dashboard card (etc.) still results
 * in just one request loop rather than one per component.
 */
const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';
const INTERVAL_MS = 30000;

let connected: boolean | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let inFlight: Promise<void> | null = null;
const listeners = new Set<(v: boolean | null) => void>();

async function check() {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const res = await fetch(`${BASE}/api/v1/health`, { cache: 'no-store' });
      setConnected(res.ok);
    } catch {
      setConnected(false);
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

function setConnected(v: boolean | null) {
  connected = v;
  for (const l of listeners) l(v);
}

export function useApiStatus(): boolean | null {
  const [value, setValue] = useState<boolean | null>(connected);

  useEffect(() => {
    listeners.add(setValue);
    setValue(connected);

    if (listeners.size === 1) {
      void check();
      timer = setInterval(() => void check(), INTERVAL_MS);
    }

    return () => {
      listeners.delete(setValue);
      if (listeners.size === 0 && timer) {
        clearInterval(timer);
        timer = null;
      }
    };
  }, []);

  return value;
}
