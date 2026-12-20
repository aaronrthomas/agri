'use client';

import { useEffect, useRef, useState } from 'react';

const CHANNEL_NAME = 'agritech-live-sync';
const EVENT_NAME = 'agritech:data-changed';

export function emitDataChanged(resource: string) {
  if (typeof window === 'undefined') return;
  const payload = { resource, timestamp: Date.now() };
  try {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: payload }));
  } catch {
    // Ignore event dispatch errors
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // BroadcastChannel unavailable
  }
}

/**
 * Triggers `onRefresh` automatically whenever:
 * 1) Any mutation completes in this tab or another open tab
 * 2) The polling interval fires while the browser tab is visible
 * 3) The user returns focus to the browser tab
 */
export function useLiveRefresh(
  onRefresh: () => void,
  options: { intervalMs?: number; enabled?: boolean } = {},
) {
  const { intervalMs = 15000, enabled = true } = options;
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const trigger = () => {
      if (document.visibilityState === 'visible') {
        setLastUpdated(new Date());
        callbackRef.current();
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') trigger();
    };

    const timer = window.setInterval(trigger, intervalMs);
    window.addEventListener(EVENT_NAME, trigger);
    document.addEventListener('visibilitychange', handleVisibility);

    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = () => trigger();
      }
    } catch {
      channel = null;
    }

    return () => {
      window.clearInterval(timer);
      window.removeEventListener(EVENT_NAME, trigger);
      document.removeEventListener('visibilitychange', handleVisibility);
      channel?.close();
    };
  }, [enabled, intervalMs]);

  return { lastUpdated };
}
