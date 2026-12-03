/* ==========================================================================
   mock-api.js — faux backend (localStorage). Même interface que api.js.
   Sert à développer le frontend sans serveur. Désactiver : config.USE_MOCK = false
   Les données persistent entre onglets : on peut scanner le QR dans un 2e onglet.
   ========================================================================== */
(function () {
  const DB = VL.config.STORAGE_PREFIX + 'mockdb';
  const wait = (ms) => new Promise(r => setTimeout(r, ms || 250));
  const fail = (code, status) => { const e = new Error(code); e.code = code; e.status = status || 400; throw e; };

  function seed() {
    return {
      sessions: [
        { id: 'S1', code: 'MEN-8X72A', nom: 'Comité Budgétaire Q3 2026', question: 'Validation du budget alloué aux formations des enseignants pour le semestre 2', type: 'yes_no',
          labels: ["Oui, j'approuve", 'Non, je refuse', 'Abstention'], votes: [17, 15, 6], history: [[6,5,2],[9,8,3],[12,11,4],[14,13,5],[16,14,6],[17,15,6]],
          participants: 45, statut: 'active', confid: 'anonyme', simulate: true, date: '2026-07-30' },
        { id: 'S2', code: 'MEN-4K19Z', nom: 'Évaluation Formation Directeurs', question: 'Comment évaluez-vous la formation ?', type: 'rating',
          labels: ['Insuffisant', 'Satisfaisant', 'Excellent'], votes: [8, 61, 51], history: [[8, 61, 51]],
          participants: 120, statut: 'closed', confid: 'anonyme', simulate: false, date: '2026-07-28' }
      ],
      voters: {}
    };
  }
  function load() { try { return JSON.parse(localStorage.getItem(DB)) || seed(); } catch (e) { return seed(); } }
  function save(db) { localStorage.setItem(DB, JSON.stringify(db)); }
  const pub = s => { const c = Object.assign({}, s); delete c.simulate; return c; };
  const genCode = () => { const c = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let r = 'MEN-'; for (let i = 0; i < 5; i++) r += c[Math.floor(Math.random() * c.length)]; return r; };

  VL.mockApi = {
    async adminLogin(username, password) {
      await wait(500);
      if (username !== 'admin' || password !== 'men2025') fail('INVALID_CREDENTIALS', 401);
      return { token: 'mock-token', user: { name: 'Rakoto Jean', role: 'NUI: MEN-2024-001234', initials: 'RJ' } };
    },
    async logout() { return true; },
    async listSessions() { await wait(150); return load().sessions.map(pub); },
    async getSession(id) { const s = load().sessions.find(x => x.id === id); if (!s) fail('SESSION_NOT_FOUND', 404); return pub(s); },
    async createSession(p) {
      await wait(400); const db = load();
      const s = Object.assign({ id: 'S' + (Date.now()), code: genCode(), statut: 'active', date: new Date().toISOString().slice(0, 10) }, p,
        { votes: p.labels.map(() => 0), history: [p.labels.map(() => 0)] });
      db.sessions.unshift(s); save(db); return pub(s);
    },
    async updateSession(id, p) {
      const db = load(), s = db.sessions.find(x => x.id === id); if (!s) fail('SESSION_NOT_FOUND', 404);
      if (p.labels.length !== s.labels.length) { s.votes = p.labels.map(() => 0); s.history = [p.labels.map(() => 0)]; }
      Object.assign(s, p); save(db); return pub(s);
    },
    async closeSession(id) {
      await wait(250); const db = load(), s = db.sessions.find(x => x.id === id); if (!s) fail('SESSION_NOT_FOUND', 404);
      s.statut = 'closed'; save(db); return pub(s);
    },
    /** Accès votant : retourne uniquement les infos publiques de la session */
    async lookupByCode(code) {
      await wait(350); const s = load().sessions.find(x => x.code === String(code).toUpperCase());
      if (!s) fail('SESSION_NOT_FOUND', 404);
      if (s.statut !== 'active') fail('SESSION_CLOSED', 409);
      return { id: s.id, code: s.code, nom: s.nom, question: s.question, labels: s.labels, confid: s.confid };
    },
    async castVote(code, nui, choice) {
      await wait(500); const db = load(), s = db.sessions.find(x => x.code === code);
      if (!s) fail('SESSION_NOT_FOUND', 404);
      if (s.statut !== 'active') fail('SESSION_CLOSED', 409);
      db.voters[s.id] = db.voters[s.id] || [];
      if (db.voters[s.id].includes(nui)) fail('ALREADY_VOTED', 409);
      db.voters[s.id].push(nui); s.votes[choice]++; s.history.push(s.votes.slice()); if (s.history.length > 8) s.history.shift();
      save(db); return { receipt: 'VL-' + Math.random().toString(36).slice(2, 8).toUpperCase() };
    },
    async getResults(id) { const s = load().sessions.find(x => x.id === id); if (!s) fail('SESSION_NOT_FOUND', 404); return { labels: s.labels, votes: s.votes, history: s.history, participants: s.participants, statut: s.statut }; },
    /** Temps réel simulé : relit la base toutes les 2 s + injecte des votes fictifs sur la session démo */
    subscribe(id, cb) {
      let n = 0;
      const tick = async () => {
        const db = load(), s = db.sessions.find(x => x.id === id);
        if (s && s.simulate && s.statut === 'active' && ++n % 2 === 0) {
          const i = Math.random() < .5 ? 0 : (Math.random() < .7 ? 1 : 2);
          s.votes[i]++; s.history.push(s.votes.slice()); if (s.history.length > 8) s.history.shift(); save(db);
        }
        if (s) cb({ labels: s.labels, votes: s.votes, history: s.history, participants: s.participants, statut: s.statut });
      };
      tick(); const h = setInterval(tick, 2000); return () => clearInterval(h);
    }
  };
})();
