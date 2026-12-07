//  Abdulkader Alrezej
(() => {
  'use strict';
  const storageKey = 'sytm.local.session.v1';
  let token = sessionStorage.getItem(storageKey);

  async function request(path, method = 'GET', payload, signal) {
    const headers = {Accept: 'application/json'};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (payload) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/' + path, {
      method, headers, cache: 'no-store', credentials: 'omit',
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      body: payload ? JSON.stringify(payload) : undefined
    });
    const result = await response.json();
    if (response.status === 401) {
      token = null;
      sessionStorage.removeItem(storageKey);
    }
    if (!response.ok) throw new Error(result.error || 'router_unavailable');
    return result;
  }

  window.TrafficSource = {
    demo: false,
    async login(password) {
      const session = await request('login', 'POST', {password});
      token = session.token;
      sessionStorage.setItem(storageKey, token);
    },
    async resume() {
      const {username} = await request('settings');
      document.getElementById('loginName').defaultValue = username;
      if (!token) return false;
      try {
        await request('session');
        return true;
      } catch (error) {
        if (error.message === 'unauthorized') return false;
        throw error;
      }
    },
    async logout() {
      await request('logout', 'POST');
      token = null;
      sessionStorage.removeItem(storageKey);
    },
    snapshot() { return request('interfaces'); },
    alerts({signal} = {}) { return request('alerts', 'GET', undefined, signal); }
  };
})();
