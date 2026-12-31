/** Client-side Google Identity Services (GSI) OAuth 2.0 token manager for Gmail outreach. */

export const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.send',
];

const DEFAULT_EXPIRY_S = 3599;
const EXPIRY_BUFFER_S = 300;
const AUTH_TIMEOUT_MS = 60_000;

let tokenClient = null;
let configuredClientId = '';
let inFlightRequest = null;
let authInitialized = false;

// In-memory only: NEVER localStorage, sessionStorage, or IndexedDB.
let cachedAccessToken = null;
let tokenExpiryTime = null;
let pendingResolve = null;
let pendingReject = null;
let runtimeClientIdOverride = '';
const authListeners = new Set();

function notifyAuthListeners() {
  const authed = hasValidAccessToken();
  authListeners.forEach((fn) => {
    try {
      fn(authed);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeGmailAuth(listener) {
  authListeners.add(listener);
  return () => authListeners.delete(listener);
}

export function setRuntimeGoogleClientId(id) {
  const cleaned = String(id || '').trim();
  if (cleaned !== runtimeClientIdOverride) {
    runtimeClientIdOverride = cleaned;
    authInitialized = false;
    tokenClient = null;
  }
}

export function resolveGoogleClientId() {
  return (
    runtimeClientIdOverride ||
    import.meta.env?.VITE_GOOGLE_CLIENT_ID ||
    ''
  ).trim();
}

export function setAccessToken(token, expiresInSeconds = DEFAULT_EXPIRY_S) {
  if (!token) return;
  cachedAccessToken = token;
  tokenExpiryTime = Date.now() + (expiresInSeconds - EXPIRY_BUFFER_S) * 1000;
  notifyAuthListeners();
}

export function initGoogleAuth(clientId = resolveGoogleClientId()) {
  if (typeof window === 'undefined' || !window.google?.accounts?.oauth2) return false;
  if (!clientId || clientId.startsWith('YOUR_CLIENT_ID')) {
    return false;
  }
  if (authInitialized && configuredClientId === clientId && tokenClient) return true;

  tokenClient = window.google.accounts.oauth2.initTokenClient({
    client_id: clientId,
    scope: SCOPES.join(' '),
    callback: (res) => {
      const [resolve, reject] = [pendingResolve, pendingReject];
      pendingResolve = null;
      pendingReject = null;
      if (res.error) {
        reject?.(new Error(res.error_description || res.error));
        return;
      }
      if (!res.access_token) {
        reject?.(new Error('No access_token returned by Google Identity Services.'));
        return;
      }
      if (!resolve) return;
      setAccessToken(res.access_token, res.expires_in || DEFAULT_EXPIRY_S);
      resolve(res.access_token);
    },
    error_callback: (err) => {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject?.(new Error(err?.message || err?.type || 'popup_closed_or_blocked'));
    },
  });
  configuredClientId = clientId;
  authInitialized = true;
  return true;
}

export function hasValidAccessToken() {
  return Boolean(cachedAccessToken && tokenExpiryTime && Date.now() < tokenExpiryTime);
}

export function clearAccessToken() {
  cachedAccessToken = null;
  tokenExpiryTime = null;
  const reject = pendingReject;
  pendingResolve = null;
  pendingReject = null;
  inFlightRequest = null;
  notifyAuthListeners();
  reject?.(new Error('Authentication cleared'));
}

export function revokeAccessToken() {
  const token = cachedAccessToken;
  clearAccessToken();
  if (token && typeof window !== 'undefined' && window.google?.accounts?.oauth2) {
    window.google.accounts.oauth2.revoke(token, () => {});
  }
}

export async function getAccessToken({ interactive = true, prompt } = {}) {
  if (hasValidAccessToken() && cachedAccessToken) return cachedAccessToken;
  if (!interactive) throw new Error('Not authenticated');
  if (!authInitialized) initGoogleAuth();
  if (!tokenClient) {
    throw new Error(
      'Google Sign-In library is still loading. Wait a moment and tap Connect Gmail again.'
    );
  }
  if (inFlightRequest) return inFlightRequest;

  const client = tokenClient;
  inFlightRequest = new Promise((resolve, reject) => {
    const tid = window.setTimeout(() => {
      if (!pendingReject) return;
      pendingResolve = null;
      pendingReject = null;
      inFlightRequest = null;
      reject(new Error('timeout: Google authorization popup timed out.'));
    }, AUTH_TIMEOUT_MS);

    pendingResolve = (t) => {
      window.clearTimeout(tid);
      inFlightRequest = null;
      resolve(t);
    };
    pendingReject = (e) => {
      window.clearTimeout(tid);
      inFlightRequest = null;
      reject(e);
    };
    try {
      client.requestAccessToken(prompt !== undefined ? { prompt } : {});
    } catch (err) {
      window.clearTimeout(tid);
      pendingResolve = null;
      pendingReject = null;
      inFlightRequest = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
  return inFlightRequest;
}

export async function fetchWorkspaceApi(url, init = {}, { interactive = true } = {}) {
  const token = await getAccessToken({ interactive });
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearAccessToken();
    throw new Error('401 Unauthorized: Gmail session expired. Tap Connect Gmail to sign in again.');
  }
  if (res.status === 403) {
    const errText = await res.text();
    if (/insufficient|scope|permission/i.test(errText)) {
      clearAccessToken();
      throw new Error(
        'Gmail inbox-read permission is needed to sync dealer replies. Tap Connect Gmail with Google once to approve.'
      );
    }
    throw new Error(`Gmail API Error (403): ${errText || res.statusText}`);
  }
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gmail API Error (${res.status}): ${errText || res.statusText}`);
  }
  return res.status === 204 ? undefined : await res.json();
}
