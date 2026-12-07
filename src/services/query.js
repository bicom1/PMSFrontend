import { useEffect, useState } from 'react';
import { keepPreviousData, QueryClient, useQuery } from '@tanstack/react-query';
import { api } from './api.js';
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

export function readSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.savedAt || Date.now() - parsed.savedAt > 30 * 60_000) return null;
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
