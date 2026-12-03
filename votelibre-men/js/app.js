/* ==========================================================================
   app.js — routeur, authentification, tableau de bord, assistant, vote, direct
   Toute communication serveur passe par VL.api (voir api.js / mock-api.js).
   ========================================================================== */
(function () {
  const { $, $$, esc, toast, busy } = VL.ui;
  const t = VL.t;
  const PUBLIC = ['landing', 'admin-login', 'voter-login'];
  const ADMIN = ['dashboard', 'create', 'live', 'history'];
  const SUPER = ['super-dashboard', 'super-admins', 'super-audit'];
  const S = { user: null, sessions: [], current: null, wizardId: null, confid: 'anonyme', unsub: null, filter: 'all', q: '', dirty: false, voter: null, choice: null, step: 1 };

  /* ---------------------------- Routage ---------------------------- */
  function go(v) { if (location.hash === '#/' + v) render(v); else location.hash = '#/' + v; }
  const parse = () => (location.hash.match(/^#\/([\w-]+)/) || [])[1] || 'landing';

  function render(v) {
    if ((ADMIN.includes(v) || SUPER.includes(v)) && !S.user) v = 'admin-login';
    if (ADMIN.includes(v) && S.user && S.user.role !== 'admin') v = 'super-dashboard';
    if (SUPER.includes(v) && S.user && S.user.role !== 'super_admin') v = 'dashboard';
    if (v === 'voter' && !S.voter) v = 'voter-login';
    if (v === 'live' && !S.current) { const a = S.sessions.find(s => s.statut === 'active'); if (a) S.current = a; else return go('dashboard'); }
    if (!$('#view-' + v)) v = 'landing';

    stopLive();
    $$('.view').forEach(x => x.classList.toggle('active', x.id === 'view-' + v));
    $$('.nav-tab[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === v));
    const pub = PUBLIC.includes(v);
    $('#siteFooter').classList.toggle('hidden', !pub);
    $('#platformBanner').classList.toggle('hidden', v !== 'landing');
    $('#headerNav').classList.remove('open');

    if (v === 'dashboard') loadDashboard();
    if (v === 'create') { S.wizardId = null; S.dirty = false; initChoices(); step(1); }
    if (v === 'live') startLive();
    if (v === 'history') loadHistory();
    if (v === 'super-dashboard') loadSuperDashboard();
    if (v === 'super-admins') loadSuperAdmins();
    if (v === 'super-audit') loadSuperAudit();
    if (v === 'admin-login') $('#demoHint').classList.toggle('hidden', !VL.config.USE_MOCK);
    scrollTo({ top: 0, behavior: 'smooth' });
    document.dispatchEvent(new CustomEvent('vl:viewchange', { detail: v }));
  }

  /* ---------------------------- Auth ---------------------------- */
  function setUser(u) {
    S.user = u; document.body.classList.toggle('is-auth', !!u);
    document.body.classList.toggle('is-super-admin', !!u && u.role === 'super_admin');
    if (u) { $('#userName').textContent = u.name; $('#userRole').textContent = u.role; $('#userAvatar').textContent = u.initials; sessionStorage.setItem('vl.user', JSON.stringify(u)); }
    else sessionStorage.removeItem('vl.user');
  }
  async function logout() { await VL.api.logout(); setUser(null); S.current = null; S.voter = null; go('landing'); }

  /* ---------------------------- Tableau de bord ---------------------------- */
  const isActive = s => s.statut === 'active';
  const badge = s => '<span class="badge ' + (isActive(s) ? 'badge-success' : 'badge-warning') + '">' + t(isActive(s) ? 'status.active' : 'status.closed') + '</span>';
  const meta = s => '<div class="session-meta"><span><i class="fas fa-calendar"></i> ' + VL.i18n.date(s.date) + '</span><span><i class="fas fa-users"></i> ' + s.participants + ' ' + t('common.participants') + '</span><span><i class="fas fa-key"></i> ' + esc(s.code) + '</span></div>';

  async function loadDashboard() {
    try { S.sessions = await VL.api.listSessions(); } catch (e) { toast(VL.apiError(e), 'error'); }
    renderDashboard();
  }
  function renderDashboard() {
    const all = S.sessions, act = all.filter(isActive);
    const votes = all.reduce((a, s) => a + s.votes.reduce((x, y) => x + y, 0), 0), cap = all.reduce((a, s) => a + s.participants, 0);
    $('#stActive').textContent = act.length; $('#stVotes').textContent = votes; $('#stTotal').textContent = all.length;
    $('#stRate').textContent = (cap ? Math.min(100, Math.round(votes / cap * 100)) : 0) + '%';
    const q = S.q.toLowerCase();
    const list = all.filter(s => (S.filter === 'all' || (S.filter === 'active') === isActive(s)) && (!q || (s.nom + s.code).toLowerCase().includes(q)));
    $('#dashSessions').innerHTML = list.length ? list.map(s =>
      '<div class="session-item clickable" data-open="' + esc(s.id) + '" tabindex="0"><div class="session-info"><h3>' + esc(s.nom) + '</h3>' + meta(s) + '</div>' + badge(s) + '</div>').join('')
      : '<div class="empty"><i class="fas fa-inbox"></i> ' + t('common.empty') + '</div>';
  }
  function openSession(id) { S.current = S.sessions.find(s => s.id === id); go('live'); }

  async function loadHistory() {
    try { S.sessions = await VL.api.listSessions(); } catch (e) { toast(VL.apiError(e), 'error'); }
    const list = S.sessions.filter(s => !isActive(s));
    $('#historyList').innerHTML = list.length ? list.map(s =>
      '<div class="session-item"><div class="session-info"><h3>' + esc(s.nom) + '</h3>' + meta(s) + '</div><div class="row" style="gap:.5rem">' +
      '<button class="btn btn-secondary btn-sm" data-csv="' + esc(s.id) + '"><i class="fas fa-download"></i> CSV</button>' +
      '<button class="btn btn-primary btn-sm" data-open="' + esc(s.id) + '"><i class="fas fa-eye"></i> ' + t('common.view') + '</button></div></div>').join('')
      : '<div class="empty">' + t('common.empty') + '</div>';
  }

  /* ---------------------------- Super Administration ---------------------------- */
  let superAdmins = [];

  async function loadSuperDashboard() {
    try {
      superAdmins = await VL.api.listAdmins();
      const audit = await VL.api.listAudit();
      $('#superAdminCount').textContent = superAdmins.length;
      $('#superAdminActive').textContent = superAdmins.filter(a => a.isActive).length;
      $('#superAuditCount').textContent = audit.length;
    } catch (e) { toast(VL.apiError(e), 'error'); }
  }

  async function loadSuperAdmins() {
    try {
      superAdmins = await VL.api.listAdmins();
      $('#superAdminsList').innerHTML = superAdmins.length ? superAdmins.map(a =>
        '<div class="session-item"><div class="session-info"><h3>' + esc(a.nom) + '</h3>' +
        '<div class="session-meta"><span>' + t('super.username_label') + ' : ' + esc(a.username) + '</span><span>' + esc(a.poste || t('super.no_position')) +
        '</span><span>' + (a.isActive ? t('super.active') : t('super.disabled')) + '</span></div></div>' +
        '<div class="row super-actions"><button class="btn btn-secondary btn-sm" data-admin-action="edit" data-username="' + esc(a.username) + '">' + t('super.edit') + '</button>' +
        '<button class="btn btn-secondary btn-sm" data-admin-action="toggle" data-username="' + esc(a.username) + '">' + (a.isActive ? t('super.deactivate') : t('super.activate')) + '</button>' +
        '<button class="btn btn-secondary btn-sm" data-admin-action="password" data-username="' + esc(a.username) + '">' + t('super.reset_password') + '</button></div></div>'
      ).join('') : '<div class="empty">' + t('super.empty_admins') + '</div>';
    } catch (e) { toast(VL.apiError(e), 'error'); }
  }

  async function loadSuperAudit() {
    try {
      const rows = await VL.api.listAudit();
      const locale = { fr: 'fr-FR', mg: 'fr-MG', en: 'en-GB' }[VL.i18n.lang];
      $('#superAuditList').innerHTML = rows.length ? rows.map(a =>
        '<div class="session-item"><div class="session-info"><h3>' + esc(a.action) + '</h3>' +
        '<div class="session-meta"><span>' + esc(a.createdAt ? new Date(a.createdAt).toLocaleString(locale) : '') +
        '</span><span>' + esc(a.detail || '') + '</span></div></div></div>'
      ).join('') : '<div class="empty">' + t('super.empty_audit') + '</div>';
    } catch (e) { toast(VL.apiError(e), 'error'); }
  }

  async function createSuperAdmin(e) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const data = Object.fromEntries(f.entries());
    if (!data.email) delete data.email;
    if (!data.poste) delete data.poste;
    try {
      await busy(e.submitter, () => VL.api.createAdmin(data));
      e.currentTarget.reset();
      toast(t('super.created'));
      loadSuperAdmins();
    } catch (err) { toast(VL.apiError(err), 'error'); }
  }

  async function manageSuperAdmin(action, username) {
    const admin = superAdmins.find(a => a.username === username);
    if (!admin) return;
    try {
      if (action === 'toggle') {
        await VL.api.updateAdmin(username, { isActive: !admin.isActive });
        toast(t('super.status_updated'));
      } else if (action === 'edit') {
        const nom = prompt(t('super.prompt_name'), admin.nom);
        if (nom === null) return;
        const poste = prompt(t('super.prompt_position'), admin.poste || '');
        if (poste === null) return;
        const email = prompt(t('super.prompt_email'), admin.email || '');
        if (email === null) return;
        await VL.api.updateAdmin(username, { nom, poste, email: email || null });
        toast(t('super.updated'));
      } else if (action === 'password') {
        const password = prompt(t('super.prompt_password'));
        if (password === null) return;
        if (password.length < 12) { toast(t('super.password_min'), 'warn'); return; }
        await VL.api.resetAdminPassword(username, password);
        toast(t('super.password_reset'));
      }
      await loadSuperAdmins();
    } catch (err) { toast(VL.apiError(err), 'error'); }
  }  /* ---------------------------- Assistant de création ---------------------------- */
  const PRESETS = { yes_no: ['preset.yes', 'preset.no', 'preset.abstain'], decision: ['preset.for', 'preset.against', 'preset.abstain'], rating: ['preset.r1', 'preset.r2', 'preset.r3'], qcm: ['preset.o1', 'preset.o2', 'preset.o3'], election: ['preset.c1', 'preset.c2', 'preset.blank'], other: ['preset.o1', 'preset.o2'] };

  function choiceRow(v) {
    const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:.5rem;margin-bottom:.5rem';
    d.innerHTML = '<input class="form-input" maxlength="80" data-i18n-ph="create.choice_placeholder" placeholder="' + esc(t('create.choice_placeholder')) + '" value="' + esc(v) + '"><button type="button" class="btn btn-secondary btn-sm" data-rm aria-label="Remove"><i class="fas fa-xmark"></i></button>';
    return d;
  }
  function initChoices() {
    const keys = PRESETS[$('#cs-type').value] || PRESETS.yes_no, box = $('#cs-choix'); box.innerHTML = '';
    keys.forEach(k => box.appendChild(choiceRow(t(k)))); S.dirty = false;
  }
  const getChoices = () => $$('#cs-choix input').map(i => i.value.trim()).filter(Boolean);

  function step(n) {
    if (n > 1 && !$('#cs-nom').value.trim()) { $('#cs-nom').classList.add('invalid'); toast(t('create.err_name'), 'error'); return; }
    if (n > 1 && !$('#cs-question').value.trim()) { $('#cs-question').classList.add('invalid'); toast(t('create.err_question'), 'error'); return; }
    if (n > 2 && getChoices().length < 2) { toast(t('create.err_choices'), 'error'); return; }
    S.step = n;
    $$('.wizard-panel').forEach(p => p.classList.toggle('active', p.id === 'wizard-step-' + n));
    for (let i = 1; i <= 4; i++) { const el = $('#step-indicator-' + i); el.classList.toggle('done', i < n); el.classList.toggle('active', i === n); }
    if (n === 3) {
      $('#simQuestion').textContent = $('#cs-question').value.trim();
      $('#simPreview').innerHTML = getChoices().map((l, i) => '<div class="vote-option' + (i === 1 ? ' selected' : '') + '"><div class="vote-option-radio"></div><div class="t">' + esc(l) + '</div></div>').join('');
    }
  }

  function setBadge(id, c) {
    const b = $('#' + id); if (!b) return;
    b.innerHTML = c === 'anonyme' ? '<i class="fas fa-user-secret"></i> ' + t('confid.anon') : '<i class="fas fa-id-badge"></i> ' + t('confid.nom');
    b.className = 'badge ' + (c === 'anonyme' ? 'badge-success' : 'badge-warning');
  }
  function applyConfid() {
    $$('#confid-anonyme, #confid-nominatif').forEach(e => { const on = e.dataset.confid === S.confid; e.classList.toggle('selected', on); e.setAttribute('aria-checked', on); });
    setBadge('confidBadgeQr', S.step === 4 && S.current ? S.current.confid : S.confid);
    setBadge('confidBadgeLive', S.current ? S.current.confid : S.confid);
  }
  const voteUrl = code => location.href.split('#')[0].split('?')[0] + '?vote=' + encodeURIComponent(code);

  async function generate() {
    const payload = { nom: $('#cs-nom').value.trim(), question: $('#cs-question').value.trim(), type: $('#cs-type').value, labels: getChoices(), participants: +$('#cs-participants').value || 45, confid: S.confid };
    try {
      const s = await busy($('#btnGenerate'), () => S.wizardId ? VL.api.updateSession(S.wizardId, payload) : VL.api.createSession(payload));
      S.wizardId = s.id; S.current = s;
      $('#qrSessionName').textContent = s.nom; $('#shareLink').textContent = voteUrl(s.code) + '  (' + s.code + ')';
      step(4); applyConfid();
      setTimeout(() => { const c = $('#qrcode'); c.innerHTML = ''; new QRCode(c, { text: voteUrl(s.code), width: 220, height: 220, colorDark: '#0d5c2f', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.H }); }, 50);
      toast(t('create.toast_ok'));
    } catch (e) { toast(VL.apiError(e), 'error'); }
  }

  /* ---------------------------- Résultats en direct ---------------------------- */
  function startLive() {
    const s = S.current; if (!s) return;
    $('#liveSessionName').textContent = s.nom; applyConfid();
    $('#btnClose').classList.toggle('hidden', !isActive(s));
    S.unsub = VL.api.subscribe(s.id, d => { if ($('#view-live').classList.contains('active')) { s.votes = d.votes; VL.charts.update(d); if (d.statut !== 'active') $('#btnClose').classList.add('hidden'); } });
  }
  function stopLive() { if (S.unsub) { S.unsub(); S.unsub = null; } }

  async function closeSession() {
    if (!S.current || !confirm(t('live.confirm_close'))) return;
    try { await VL.api.closeSession(S.current.id); toast(t('live.closed')); go('dashboard'); } catch (e) { toast(VL.apiError(e), 'error'); }
  }
  async function exportCsv(id) {
    try {
      const s = await VL.api.getSession(id), r = await VL.api.getResults(id), tot = r.votes.reduce((a, b) => a + b, 0) || 1;
      const q = x => '"' + String(x).replace(/"/g, '""') + '"';
      const rows = [[t('csv.choice'), t('csv.votes'), t('csv.percent')]].concat(r.labels.map((l, i) => [l, r.votes[i], Math.round(r.votes[i] / tot * 100) + '%']));
      VL.ui.download('votelibre-' + s.code + '.csv', '\ufeff' + rows.map(x => x.map(q).join(';')).join('\n'), 'text/csv;charset=utf-8');
    } catch (e) { toast(VL.apiError(e), 'error'); }
  }

  /* ---------------------------- Parcours votant ---------------------------- */
  async function voterLogin(e) {
    e.preventDefault();
    const code = $('#voter-code').value.trim().toUpperCase(), nui = $('#voter-nui').value.trim();
    if (!code || !nui) { toast(t('err.NUI_REQUIRED'), 'warn'); return; }
    try {
      const s = await busy(e.submitter || $('#voterForm button[type=submit]'), () => VL.api.lookupByCode(code));
      S.voter = { s, nui, code }; S.choice = null;
      $('#voterSessionName').textContent = t('voter.session') + ' : ' + s.nom;
      $('#voterQuestion').innerHTML = '<i class="fas fa-info-circle"></i> ' + esc(s.question || t('voter.default_q'));
      $('#voterOptions').innerHTML = s.labels.map((l, i) => '<div class="vote-option" role="radio" tabindex="0" data-idx="' + i + '"><div class="vote-option-radio"></div><div class="t">' + esc(l) + '</div></div>').join('');
      $('#voter-step-2').classList.remove('hidden'); $('#voter-step-3').classList.add('hidden');
      go('voter');
    } catch (err) { toast(VL.apiError(err), 'error'); }
  }
  async function submitVote() {
    if (S.choice === null) { toast(t('voter.pick'), 'warn'); return; }
    try {
      const r = await busy($('#btnSubmitVote'), () => VL.api.castVote(S.voter.code, S.voter.nui, S.choice));
      $('#voteReceipt').textContent = r.receipt || '—';
      $('#voter-step-2').classList.add('hidden'); $('#voter-step-3').classList.remove('hidden');
    } catch (err) { toast(VL.apiError(err), 'error'); }
  }

  /* ---------------------------- Événements ---------------------------- */
  function bind() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-nav],[data-action],[data-scroll],[data-step],[data-filter],[data-confid],[data-open],[data-csv],[data-rm],[data-admin-action],.vote-option[data-idx],.faq-q');
      if (!el) return;
      if (el.dataset.scroll) { e.preventDefault(); if (parse() !== 'landing') go('landing'); setTimeout(() => document.getElementById(el.dataset.scroll).scrollIntoView({ behavior: 'smooth' }), 80); }
      else if (el.dataset.nav) { e.preventDefault(); go(el.dataset.nav); }
      else if (el.dataset.action === 'logout') logout();
      else if (el.dataset.adminAction) manageSuperAdmin(el.dataset.adminAction, el.dataset.username);
      else if (el.dataset.step) step(+el.dataset.step);
      else if (el.dataset.filter) { S.filter = el.dataset.filter; $$('[data-filter]').forEach(c => c.classList.toggle('active', c === el)); renderDashboard(); }
      else if (el.dataset.confid) { S.confid = el.dataset.confid; applyConfid(); }
      else if (el.dataset.open) openSession(el.dataset.open);
      else if (el.dataset.csv) exportCsv(el.dataset.csv);
      else if ('rm' in el.dataset) { if ($$('#cs-choix input').length > 2) { el.parentElement.remove(); S.dirty = true; } }
      else if (el.dataset.idx !== undefined) { $$('#voterOptions .vote-option').forEach(o => o.classList.toggle('selected', o === el)); S.choice = +el.dataset.idx; }
    });
    document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.vote-option[tabindex],.session-item[tabindex]')) { e.preventDefault(); e.target.click(); } });

    $('#adminForm').addEventListener('submit', async e => {
      e.preventDefault();
      const u = $('#admin-user').value.trim(), p = $('#admin-pass').value;
      if (!u || !p) { toast(t('auth.required'), 'warn'); return; }
      try { const r = await busy(e.submitter || $('#adminForm button[type=submit]'), () => VL.api.adminLogin(u, p)); setUser(r.user); toast(t('auth.welcome', { name: r.user.name })); go(r.user.role === 'super_admin' ? 'super-dashboard' : 'dashboard'); }
      catch (err) { toast(VL.apiError(err), 'error'); }
    });
    $('#superCreateAdminForm').addEventListener('submit', createSuperAdmin);
    $('#voterForm').addEventListener('submit', voterLogin);
    $('#btnSubmitVote').addEventListener('click', submitVote);
    $('#btnGenerate').addEventListener('click', generate);
    $('#btnClose').addEventListener('click', closeSession);
    $('#btnCsv').addEventListener('click', () => S.current && exportCsv(S.current.id));
    $('#btnPrint').addEventListener('click', () => print());
    $('#copyLink').addEventListener('click', () => S.current && VL.ui.copy(voteUrl(S.current.code)));
    $('#shareBtn').addEventListener('click', () => { if (!S.current) return; const u = voteUrl(S.current.code); navigator.share ? navigator.share({ title: S.current.nom, url: u }).catch(() => {}) : VL.ui.copy(u); });
    $('#addChoice').addEventListener('click', () => { if ($$('#cs-choix input').length < 8) { $('#cs-choix').appendChild(choiceRow('')); S.dirty = true; } });
    $('#cs-type').addEventListener('change', initChoices);
    $('#cs-choix').addEventListener('input', () => { S.dirty = true; });
    $('#cs-nom').addEventListener('input', e => e.target.classList.remove('invalid'));
    $('#cs-question').addEventListener('input', e => e.target.classList.remove('invalid'));
    $('#sessSearch').addEventListener('input', e => { S.q = e.target.value; renderDashboard(); });
    addEventListener('hashchange', () => render(parse()));

    document.addEventListener('vl:langchange', () => {
      if (!S.dirty && parse() === 'create') { const k = $('#cs-type').value; $$('#cs-choix input').forEach((i, n) => { const key = (PRESETS[k] || [])[n]; if (key) i.value = t(key); }); }
      applyConfid();
      if (S.user) {
        if (S.user.role === 'super_admin') {
          const currentView = parse();
          if (currentView === 'super-dashboard') loadSuperDashboard();
          else if (currentView === 'super-admins') loadSuperAdmins();
          else if (currentView === 'super-audit') loadSuperAudit();
        } else {
          renderDashboard();
          if (parse() === 'history') loadHistory();
        }
      }
    });
  }

  /* ---------------------------- Démarrage ---------------------------- */
  document.addEventListener('DOMContentLoaded', () => {
    VL.i18n.init(); VL.theme.init(); VL.ui.init(); VL.charts.init(); bind();
    try { const u = JSON.parse(sessionStorage.getItem('vl.user')); if (u) setUser(u); } catch (e) {}
    if (VL.config.USE_MOCK) { $('#admin-user').value = 'admin'; $('#admin-pass').value = 'men2025'; }
    new QRCode($('#landing-qr-demo'), { text: voteUrl('MEN-8X72A'), width: 180, height: 180, colorDark: '#0d5c2f', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M });
    VL.i18n.setLang(VL.i18n.lang, true); initChoices();
    const code = new URLSearchParams(location.search).get('vote');
    if (code) { $('#voter-code').value = code.toUpperCase(); go('voter-login'); } else render(parse());
  });
})();

