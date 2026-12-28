import { useEffect } from 'react';
import { api } from './api.js';
import { queryClient } from './query.js';

const LIVE_ROLES = ['ADMIN', 'CLINIC_MANAGER', 'DOCTOR', 'RECEPTIONIST'];

export function uniqueNotifications(items) {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(item.submissionId || item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function refreshLiveData() {
  const roots = ['dashboard', 'alerts', 'submissions', 'patients', 'patient', 'reports', 'inbox'];
  return Promise.all(roots.map((root) => queryClient.invalidateQueries({ queryKey: [root] })));
}

export function announceLiveChange() {
  refreshLiveData();
  try {
    const channel = new BroadcastChannel('cpms-live');
    channel.postMessage({ type: 'changed' });
    channel.close();
  } catch {
    // Other tabs still receive updates from the server.
  }
}

function wait(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
  });
}

export function useLiveUpdates(user) {
  const role = user?.role;
  const userId = user?.id || user?._id;

  useEffect(() => {
    if (!LIVE_ROLES.includes(role)) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let previous = null;
    let failures = 0;
    let lastBroadcast = 0;

    const refreshFromOtherTab = () => {
      const now = Date.now();
      if (now - lastBroadcast < 300) return;
      lastBroadcast = now;
      refreshLiveData();
    };

    let channel = null;
    try {
      channel = new BroadcastChannel('cpms-live');
      channel.onmessage = refreshFromOtherTab;
    } catch {
      channel = null;
    }

    const onVisible = () => {
      if (document.visibilityState === 'visible') refreshLiveData();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onVisible);

    (async () => {
      while (!signal.aborted) {
        const started = Date.now();
        try {
          const body = await api.get('/live', previous ? { version: previous.version } : undefined, { signal });
          if (signal.aborted) break;
          const next = body.data;
          failures = 0;
          if (!previous || next.data !== previous.data) {
            refreshLiveData();
          }
          if (previous && next.remarks !== previous.remarks) {
            window.dispatchEvent(new CustomEvent('cpms:remarks-changed'));
          }
          previous = next;
          // Guard against a proxy returning immediately without changes.
          if (Date.now() - started < 250 && previous) await wait(250, signal);
        } catch (error) {
          if (signal.aborted) break;
          failures += 1;
          if (error?.response?.status === 403) break;
          // Keep the dashboard current if the live connection is temporarily unavailable.
          if (document.visibilityState === 'visible' && (failures === 1 || failures % 3 === 0)) refreshLiveData();
          await wait(Math.min(30_000, 2000 * failures), signal);
        }
      }
    })();

    return () => {
      controller.abort();
      channel?.close();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onVisible);
    };
  }, [role, userId]);
}
