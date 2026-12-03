/* ==========================================================================
   api.js — client HTTP vers le backend (REST + temps réel)
   C'est LE SEUL fichier qui parle au serveur. Contrat détaillé : docs/API.md
   ========================================================================== */
(function () {
  const cfg = VL.config;
  const TOKEN = cfg.STORAGE_PREFIX + 'token';

  async function http(method, path, body) {
    const headers = { 'Accept': 'application/json' };
    const token = sessionStorage.getItem(TOKEN);
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try { res = await fetch(cfg.API_BASE_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined, credentials: 'include' }); }
    catch (e) { const err = new Error('NETWORK'); err.code = 'NETWORK'; throw err; }
    const data = res.status === 204 ? null : await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error((data && data.code) || 'HTTP_' + res.status); err.code = (data && data.code) || 'UNKNOWN'; err.status = res.status; throw err; }
    return data;
  }

  const real = {
    async adminLogin(username, password) { const r = await http('POST', '/auth/login', { username, password }); sessionStorage.setItem(TOKEN, r.token); return r; },
    async logout() { try { await http('POST', '/auth/logout'); } catch (e) {} sessionStorage.removeItem(TOKEN); },
    listAdmins: () => http('GET', '/admins'),
    createAdmin: data => http('POST', '/admins', data),
    updateAdmin: (username, data) => http('PATCH', '/admins/' + encodeURIComponent(username), data),
    resetAdminPassword: (username, password) => http('PATCH', '/admins/' + encodeURIComponent(username) + '/password', { password }),
    listAudit: () => http('GET', '/audit'),
    listSessions: () => http('GET', '/sessions'),
    getSession: id => http('GET', '/sessions/' + id),
    createSession: p => http('POST', '/sessions', p),
    updateSession: (id, p) => http('PATCH', '/sessions/' + id, p),
    closeSession: id => http('POST', '/sessions/' + id + '/close'),
    lookupByCode: code => http('GET', '/public/sessions/' + encodeURIComponent(code)),
    castVote: (code, nui, choice) => http('POST', '/public/sessions/' + encodeURIComponent(code) + '/votes', { nui, choice }),
    getResults: id => http('GET', '/sessions/' + id + '/results'),
    /** Temps réel : SSE si disponible, sinon polling */
    subscribe(id, cb) {
      const poll = () => { const h = setInterval(() => real.getResults(id).then(cb).catch(() => {}), cfg.POLL_MS); real.getResults(id).then(cb).catch(() => {}); return () => clearInterval(h); };
      if (cfg.REALTIME !== 'sse' || !window.EventSource) return poll();
      let stopPoll = null;
      const es = new EventSource(cfg.API_BASE_URL + '/sessions/' + id + '/stream', { withCredentials: true });
      es.addEventListener('results', e => cb(JSON.parse(e.data)));
      es.onerror = () => { if (!stopPoll) { es.close(); stopPoll = poll(); } };
      return () => { es.close(); if (stopPoll) stopPoll(); };
    }
  };

  VL.api = cfg.USE_MOCK ? VL.mockApi : real;
  VL.apiError = e => VL.t('err.' + (e && e.code ? e.code : 'UNKNOWN'));
})();
