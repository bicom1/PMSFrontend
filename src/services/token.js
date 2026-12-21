const SESSION_KEY = 'cpms.session';

let accessToken = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

export function readPersistedSession() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
    if (parsed?.user && parsed?.accessToken) return parsed;
  } catch {
    // ignore
  }
  return null;
}

export function persistSession(user, token) {
  accessToken = token || null;
  try {
    if (user && token) sessionStorage.setItem(SESSION_KEY, JSON.stringify({ user, accessToken: token }));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // private mode
  }
}

export function clearPersistedSession() {
  accessToken = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
