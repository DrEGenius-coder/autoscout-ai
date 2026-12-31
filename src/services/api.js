import { auth } from '../firebase';

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${idToken}`;
    } catch {
      // continue without token for public stateless routes
    }
  }
  const res = await fetch(`/api${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || data.detail || `HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  scrapeListing: (payload) =>
    request('/scrape-listing', { method: 'POST', body: JSON.stringify(payload) }),
  checkNhtsa: (payload) =>
    request('/nhtsa/check', { method: 'POST', body: JSON.stringify(payload) }),
  recommend: (payload) =>
    request('/recommend', { method: 'POST', body: JSON.stringify(payload) }),
  parseModel: (payload) =>
    request('/parse-model', { method: 'POST', body: JSON.stringify(payload) }),
  findListings: (payload) =>
    request('/find-listings', { method: 'POST', body: JSON.stringify(payload) }),
  harvestDealers: (payload) =>
    request('/dealers/harvest', { method: 'POST', body: JSON.stringify(payload) }),
  auditQuote: (payload) =>
    request('/audit-quote', { method: 'POST', body: JSON.stringify(payload) }),
  getStateRules: (location = '') =>
    request(`/state-rules?location=${encodeURIComponent(location)}`),
  analyzeListing: (payload) =>
    request('/analyze', { method: 'POST', body: JSON.stringify(payload) }),
  compare: (payload) =>
    request('/compare', { method: 'POST', body: JSON.stringify(payload) }),
  calculateTco: (payload) =>
    request('/tco', { method: 'POST', body: JSON.stringify(payload) }),
  createPlan: (payload) =>
    request('/negotiate/plan', { method: 'POST', body: JSON.stringify(payload) }),
  runAutonomous: (payload) =>
    request('/negotiate/autonomous', { method: 'POST', body: JSON.stringify(payload) }),
  replyCopilot: (payload) =>
    request('/negotiate/reply', { method: 'POST', body: JSON.stringify(payload) }),
  sendSms: (payload) =>
    request('/outreach/sms', { method: 'POST', body: JSON.stringify(payload) }),
  sendChat: (payload) =>
    request('/chat', { method: 'POST', body: JSON.stringify(payload) }),
};

export function fmtMoney(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '$0';
  return '$' + Math.round(Number(n)).toLocaleString('en-US');
}
