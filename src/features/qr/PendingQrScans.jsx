import { useEffect, useState } from 'react';
import { api } from '../../services/api.js';
import { formatWhen } from '../../utils/format.js';
import { departmentLabel } from '../../utils/departments.js';

export default function PendingQrScans({ departmentCode }) {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const payload = await api.get('/qr-opens', {
          ...(departmentCode ? { departmentCode } : {}),
          status: 'NOT_FILLED',
        });
        if (active) setItems(payload.data || []);
      } catch {
        if (active) setItems([]);
      }
    }
    refresh();
    const timer = setInterval(refresh, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [departmentCode]);

  return (
    <div className="w-full border-t border-slate-200 pt-4 text-left">
      <h3 className="mb-2 text-base font-bold text-ink-900">Scanned, not filled</h3>
      {items.length === 0 ? (
        <p className="text-sm font-bold text-slate-500">
          {departmentCode
            ? `No scanned ${departmentLabel(departmentCode)} forms are waiting.`
            : 'No scanned forms are waiting to be filled.'}
        </p>
      ) : (
        <div className="grid gap-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 font-bold">
              <span>{departmentLabel(item.departmentCode)} form scanned</span>
              <span className="text-sm text-slate-500">{item.statusLabel} · {formatWhen(item.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
