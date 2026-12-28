import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, X } from 'lucide-react';
import { api } from '../../services/api.js';
import { errorMessage, formatWhen } from '../../utils/format.js';
import { RecordState, useToast } from '../common/ui.jsx';
import { refetchWhenVisible, useApiQuery } from '../../services/query.js';
import { uniqueNotifications } from '../../services/live.js';

export default function DoctorAlerts() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const user = useSelector((state) => state.auth.user);
  const role = user?.role;
  const userId = user?.id || user?._id || '';
  const [open, setOpen] = useState(false);
  const isDoctor = role === 'DOCTOR';
  const alerts = useApiQuery(['alerts', role], isDoctor ? '/doctor/notifications' : '/inbox', undefined, {
    enabled: Boolean(role),
    staleTime: 0,
    placeholderData: (previous) => previous,
    refetchInterval: refetchWhenVisible(60_000),
    refetchOnWindowFocus: true,
  });
  const items = uniqueNotifications(alerts.data?.data?.items || [], isDoctor);
  const unread = alerts.data?.data?.unread || 0;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    const incoming = alerts.data?.data?.items;
    if (!incoming || !userId) return;
    const storageKey = `cpms.notified:${userId}`;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    } catch {
      saved = null;
    }
    const known = new Set(Array.isArray(saved) ? saved : []);
    const fresh = [];
    for (const item of uniqueNotifications(incoming, isDoctor)) {
      const submissionKey = String(item.submissionId || item.id);
      const key = isDoctor && item.patientCode ? `patient:${item.patientCode}` : submissionKey;
      const alreadyKnown = known.has(key) || (isDoctor && known.has(submissionKey));
      known.add(key);
      if (alreadyKnown) continue;
      if (Array.isArray(saved) && !item.readAt) fresh.push(item);
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify([...known].slice(-1000)));
    } catch {
      // The notification list remains available if storage is blocked.
    }
    if (fresh.length === 1) {
      const item = fresh[0];
      toastRef.current.success(`New patient form: ${item.patientName} (${item.patientCode})`);
    } else if (fresh.length > 1) {
      toastRef.current.success(`${fresh.length} new patient forms received`);
    }
  }, [alerts.data, userId, isDoctor]);

  function refresh() {
    return queryClient.invalidateQueries({ queryKey: ['alerts', role] });
  }

  function recordPath(item) {
    if (isDoctor) return `/doctor/consultations/${item.submissionId}`;
    const base = role === 'ADMIN' ? '/admin/submissions' : '/manager/submissions';
    return `${base}/${item.submissionId}`;
  }

  function markLocallyRead(item = null) {
    queryClient.cancelQueries({ queryKey: ['alerts', role] });
    queryClient.setQueryData(['alerts', role], (current) => {
      if (!current?.data) return current;
      const now = new Date().toISOString();
      let changed = 0;
      const nextItems = (current.data.items || []).map((entry) => {
        if (entry.readAt || (item && String(entry.id) !== String(item.id))) return entry;
        changed += 1;
        return { ...entry, readAt: now };
      });
      return {
        ...current,
        data: {
          ...current.data,
          items: nextItems,
          unread: item ? Math.max(0, (current.data.unread || 0) - changed) : 0,
        },
      };
    });
  }

  async function openItem(item) {
    setOpen(false);
    navigate(recordPath(item));
    if (isDoctor) {
      markLocallyRead(item);
      await api.post('/doctor/notifications/read', { ids: [item.id] }).catch(() => {});
      refresh();
    }
  }

  async function markAll() {
    markLocallyRead();
    try {
      await api.post('/doctor/notifications/read', { all: true });
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      refresh();
    }
  }

  const title = isDoctor ? 'Assigned patients' : 'Unread records';

  return (
    <div className="relative">
      <button type="button" className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-white transition hover:bg-white/10" aria-label="Notifications" onClick={() => {
          if (!open) refresh();
          setOpen((value) => !value);
        }}>
        <Bell size={22} />
        {unread > 0 && <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-600 px-1 text-xs font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 max-h-[70vh] w-[min(100vw-1.5rem,24rem)] overflow-auto rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-xl">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-lg font-bold text-ink-900">{title}</p>
              <p className="text-sm font-bold text-slate-500">{unread > 0 ? `${unread} unread` : 'Nothing unread'}</p>
            </div>
            <div className="flex items-center gap-1">
              {isDoctor && unread > 0 && <button type="button" className="px-2 text-sm font-bold text-brand-700 hover:underline" onClick={markAll}>Mark all read</button>}
              <button type="button" className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-ink-900" aria-label="Close notifications" onClick={() => setOpen(false)}>
                <X size={20} />
              </button>
            </div>
          </div>
          <div className="no-scrollbar max-h-96 space-y-2 overflow-auto">
            {items.length === 0 && <p className="px-1 py-3 text-base font-bold text-slate-600">{isDoctor ? 'No patients have been assigned to you yet.' : 'Every record has been opened.'}</p>}
            {items.map((item) => (
              <button key={item.id} type="button" onClick={() => openItem(item)} className={`block w-full rounded-xl border px-3 py-3 text-left text-base transition hover:border-brand-600 ${item.readAt ? 'border-slate-200 text-slate-500' : 'border-rose-200 bg-rose-50/80 text-ink-900'}`}>
                <span className="flex items-start justify-between gap-3">
                  <span className="font-bold">{item.patientName}</span>
                  {!item.readAt && <RecordState unread />}
                </span>
                <span className="mt-1 block font-bold">{item.patientCode} · {item.departmentCode === 'SKIN' ? 'Skin' : 'Dental'}</span>
                <span className="mt-1 block text-sm font-bold text-slate-500">{item.readAt ? 'Opened' : 'Not opened yet'} · {formatWhen(item.createdAt)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
