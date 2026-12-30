import { useEffect, useState } from 'react';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { api } from './api.js';
import { getAccessToken } from './token.js';
import { errorMessage } from '../utils/format.js';
import { useToast } from '../components/common/ui.jsx';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60_000,
      gcTime: 60 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: 'always',
      refetchOnMount: false,
      retry: 1,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      networkMode: 'offlineFirst',
      placeholderData: keepPreviousData,
    },
    mutations: {
      networkMode: 'offlineFirst',
      retry: 0,
    },
  },
});

/** Poll only while the tab is visible — saves battery and bandwidth on weak links. */
export function refetchWhenVisible(intervalMs) {
  return () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false;
    return intervalMs;
  };
}

export function refetchUnlessFresh(query) {
  const fresh = query.state.status === 'success'
    && !query.state.isInvalidated
    && Date.now() - query.state.dataUpdatedAt < 5000;
  return fresh ? false : 'always';
}

export function useDebouncedValue(value, delay = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function useQueryError(error) {
  const toast = useToast();
  useEffect(() => {
    if (error) toast.error(errorMessage(error));
  }, [error, toast]);
}

export function useApiQuery(queryKey, url, params, options = {}) {
  return useQuery({
    queryKey,
    queryFn: ({ signal }) => api.get(url, params, { signal }),
    placeholderData: keepPreviousData,
    ...options,
  });
}

export function usePagedQuery(queryKey, url, params, options = {}) {
  return useApiQuery(queryKey, url, params, { placeholderData: keepPreviousData, ...options });
}

export function prefetchApi(queryKey, url, params) {
  return queryClient.prefetchQuery({
    queryKey,
    queryFn: ({ signal }) => api.get(url, params, { signal }),
    staleTime: 10 * 60_000,
  });
}

let deferredPrefetchTimer = null;

export function landingQuery(role) {
  if (role === 'SALES_AGENT') {
    return { key: ['reports', { limit: 10, page: 1 }], path: '/reports', params: { limit: 10, page: 1 } };
  }
  const path = role === 'ADMIN' ? '/admin/dashboard'
    : role === 'DOCTOR' ? '/doctor/dashboard'
      : role === 'RECEPTIONIST' ? '/reception/dashboard'
        : '/manager/dashboard';
  return { key: ['dashboard', role], path };
}

/** Load the first page before starting background requests for other screens. */
export function prefetchAfterLogin(role) {
  const landing = landingQuery(role);
  const ready = queryClient.prefetchQuery({
    queryKey: landing.key,
    queryFn: ({ signal }) => api.get(landing.path, landing.params, { signal }),
    staleTime: 5000,
  });
  window.clearTimeout(deferredPrefetchTimer);
  ready.catch(() => {}).finally(() => {
    window.clearTimeout(deferredPrefetchTimer);
    deferredPrefetchTimer = window.setTimeout(() => {
      if (!getAccessToken()) return;
      if (role === 'DOCTOR') {
        prefetchApi(['submissions', '/doctor/patients', { page: 1, limit: 10 }], '/doctor/patients', { page: 1, limit: 10 });
      }
      if (role !== 'DOCTOR' && role !== 'SALES_AGENT') {
        prefetchIntake('SKIN');
        prefetchIntake('DENTAL');
      }
      prefetchAppRoutes();
    }, 1500);
  });
  return ready;
}

/** Warm intake catalogs so Skin/Dental forms open fully populated. */
export function prefetchIntake(departmentCode) {
  const code = String(departmentCode || '').toUpperCase();
  if (!code) return Promise.resolve();
  const jobs = [
    prefetchApi(['departments', 'active'], '/departments', { active: 'true' }),
    prefetchApi(['policy', 'current', code], '/policy/current', { departmentCode: code }),
    prefetchApi(['form-fields', code, 'active'], '/form-fields', { departmentCode: code, active: 'true' }),
    prefetchApi(['master-data', 'OCCUPATION'], '/master-data', { type: 'OCCUPATION', active: 'true' }),
    prefetchApi(['master-data', 'NATIONALITY'], '/master-data', { type: 'NATIONALITY', active: 'true' }),
    prefetchApi(['master-data', 'CITY'], '/master-data', { type: 'CITY', active: 'true' }),
    prefetchApi(['master-data', 'REFERRAL_SOURCE'], '/master-data', { type: 'REFERRAL_SOURCE', active: 'true' }),
    prefetchApi(['procedures', code], '/procedures', { departmentCode: code, active: 'true' }),
    prefetchApi(['directory-doctors', code], '/directory/doctors', { departmentCode: code, limit: '100' }),
  ];
  if (code === 'DENTAL') {
    ['ANESTHESIA_TYPE', 'DIET', 'BLOOD_TEST_STATUS', 'SURGERY_LOCATION', 'MRI_STATUS'].forEach((type) => {
      jobs.push(prefetchApi(['master-data', type], '/master-data', { type, active: 'true' }));
    });
  }
  return Promise.allSettled(jobs);
}

const SESSION_TTL_MS = 8 * 60 * 60_000;
const QUERY_CACHE_KEY = 'cpms.query-cache.v2';
const PERSIST_ROOTS = new Set([
  'dashboard',
  'departments',
  'procedures',
  'master-data',
  'form-fields',
  'policy',
  'directory-doctors',
  'submissions',
  'submission',
  'patients',
  'patient',
  'reports',
  'settings',
  'users',
  'audit',
  'alerts',
  'inbox',
]);

export function readSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > SESSION_TTL_MS) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeSessionCache(key, data) {
  try {
    sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch {
    // quota / private mode
  }
}

export function clearSessionCache(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function clearIntakeCaches() {
  ['SKIN', 'DENTAL'].forEach((code) => {
    clearSessionCache(`public-intake:v4:${code}`);
    clearSessionCache(`staff-intake:v4:${code}`);
    clearSessionCache(`public-intake:v3:${code}`);
    clearSessionCache(`staff-intake:v3:${code}`);
    clearSessionCache(`public-intake:v2:${code}`);
    clearSessionCache(`staff-intake:v2:${code}`);
    clearSessionCache(`form-management:${code}`);
  });
}

export function prefetchPublicIntake(departmentCode) {
  const code = String(departmentCode || '').toUpperCase() === 'SKIN' ? 'SKIN' : 'DENTAL';
  return api.get(`/public/intake/${code}`).then((body) => {
    writeSessionCache(`public-intake:v4:${code}`, body.data);
    return body.data;
  }).catch(() => null);
}

function persistableQuery(query) {
  const root = query.queryKey?.[0];
  return query.state.status === 'success' && PERSIST_ROOTS.has(root);
}

export function restoreQueryCache() {
  const entries = readSessionCache(QUERY_CACHE_KEY);
  if (!Array.isArray(entries)) return;
  entries.forEach((entry) => {
    if (!entry?.queryKey || entry.data === undefined) return;
    queryClient.setQueryData(entry.queryKey, entry.data, { updatedAt: entry.dataUpdatedAt || Date.now() });
  });
}

export function startQueryCachePersistence() {
  restoreQueryCache();
  let timer = 0;
  queryClient.getQueryCache().subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const entries = queryClient.getQueryCache().getAll()
        .filter(persistableQuery)
        .slice(0, 80)
        .map((query) => ({
          queryKey: query.queryKey,
          data: query.state.data,
          dataUpdatedAt: query.state.dataUpdatedAt,
        }));
      writeSessionCache(QUERY_CACHE_KEY, entries);
    }, 200);
  });
}

export function prefetchAppRoutes() {
  return Promise.allSettled([
    import('../features/submissions/SubmissionBrowser.jsx'),
    import('../features/submissions/SubmissionRecord.jsx'),
    import('../features/patients/PatientBrowser.jsx'),
    import('../pages/shared/PatientProfilePage.jsx'),
    import('../features/reports/ReportScreen.jsx'),
    import('../pages/shared/ProfilePage.jsx'),
    import('../features/forms/FormManagementHome.jsx'),
    import('../features/forms/FormManagementScreen.jsx'),
    import('../features/admin/AdminScreens.jsx'),
    import('../features/scanner/ScannerHome.jsx'),
    import('../features/qr/QrIntakeScreen.jsx'),
    import('../features/dashboard/DashboardCharts.jsx'),
  ]);
}

export function prefetchSubmission(id, role) {
  if (!id) return Promise.resolve();
  const detailPath = role === 'DOCTOR' ? `/doctor/patients/${id}` : `/submissions/${id}`;
  return prefetchApi(['submission', id, detailPath], detailPath);
}

export function prefetchPatient(id) {
  if (!id) return Promise.resolve();
  return prefetchApi(['patient', id], `/patients/${id}`);
}

export function startLiveKeepAlive() {
  const ping = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    api.get('/health').catch(() => {});
  };
  ping();
  return window.setInterval(ping, 4 * 60_000);
}
