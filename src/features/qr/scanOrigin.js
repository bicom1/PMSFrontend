import { useEffect, useState } from 'react';
import { api } from '../../services/api.js';

function isLocalHost(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

export function useScanOrigin() {
  const [origin, setOrigin] = useState(window.location.origin);

  useEffect(() => {
    let active = true;
    async function resolveOrigin() {
      if (!isLocalHost(window.location.hostname)) {
        setOrigin(window.location.origin);
        return;
      }
      try {
        const payload = await api.get('/public/scan-bases', { port: window.location.port || '5173' });
        const lan = payload.data?.lanOrigins?.[0];
        if (active && lan) setOrigin(lan);
      } catch {
        if (active) setOrigin(window.location.origin);
      }
    }
    resolveOrigin();
    return () => { active = false; };
  }, []);

  return origin;
}
