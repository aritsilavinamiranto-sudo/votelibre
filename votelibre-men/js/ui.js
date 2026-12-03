/* ==========================================================================
   ui.js — petits composants : toasts, menus, FAQ, compteurs, scroll, utilitaires
   ========================================================================== */
(function () {
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];

  /** Échappe le HTML (à utiliser avant tout innerHTML avec des données utilisateur) */
  const esc = s => { const d = document.createElement('div'); d.textContent = s ?? ''; return d.innerHTML; };

  function toast(msg, type) {
    type = type || 'success';
    const icon = { success: 'fa-circle-check', error: 'fa-circle-xmark', warn: 'fa-triangle-exclamation' }[type];
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.innerHTML = '<i class="fas ' + icon + '"></i><div>' + esc(msg) + '</div>';
    $('#toasts').appendChild(el);
    setTimeout(() => { el.style.transition = 'all .3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 300); }, 3800);
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); }
    catch (e) { const i = document.createElement('input'); i.value = text; document.body.appendChild(i); i.select(); document.execCommand('copy'); i.remove(); }
    toast(VL.t('toast.copied'));
  }

  function download(name, content, mime) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([content], { type: mime || 'text/plain' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 500);
  }

  /** Bouton avec état de chargement */
  async function busy(btn, fn) {
    const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>';
    try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
  }

  function initDropdowns() {
    $$('.dropdown').forEach(dd => {
      const btn = $('.icon-btn', dd);
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const open = !dd.classList.contains('open');
        $$('.dropdown.open').forEach(d => { d.classList.remove('open'); $('.icon-btn', d).setAttribute('aria-expanded', false); });
        dd.classList.toggle('open', open); btn.setAttribute('aria-expanded', open);
      });
    });
    const closeAll = () => $$('.dropdown.open').forEach(d => d.classList.remove('open'));
    document.addEventListener('click', closeAll);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
    $$('[data-theme-choice]').forEach(b => b.addEventListener('click', () => VL.theme.set(b.dataset.themeChoice)));
    $$('[data-lang-choice]').forEach(b => b.addEventListener('click', () => VL.i18n.setLang(b.dataset.langChoice)));
  }

  function initFaq() {
    $$('.faq-item').forEach(item => {
      const q = $('.faq-q', item), a = $('.faq-a', item);
      q.addEventListener('click', () => {
        const open = item.classList.toggle('open');
        q.setAttribute('aria-expanded', open); a.style.maxHeight = open ? a.scrollHeight + 'px' : 0;
      });
    });
  }

  function animateCount(el) {
    const end = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '';
    const t0 = performance.now(), dur = 1400;
    (function step(t) {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = pre + Math.round(end * (1 - Math.pow(1 - p, 3))) + suf;
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }

  function initReveal() {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      $$('[data-count]', e.target).forEach(animateCount);
      io.unobserve(e.target);
    }), { threshold: .15 });
    $$('.reveal').forEach(el => io.observe(el));
  }

  function initScroll() {
    const bar = $('#scrollProgress'), top = $('#toTop');
    addEventListener('scroll', () => {
      const h = document.documentElement;
      bar.style.width = (h.scrollTop / (h.scrollHeight - h.clientHeight || 1) * 100) + '%';
      top.classList.toggle('show', h.scrollTop > 500);
    }, { passive: true });
    top.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
  }

  function initParticles() {
    const c = $('#particles');
    for (let i = 0; i < 26; i++) {
      const p = document.createElement('div'); p.className = 'particle';
      p.style.left = Math.random() * 100 + '%'; p.style.animationDelay = Math.random() * 15 + 's';
      p.style.animationDuration = (Math.random() * 10 + 10) + 's';
      if (Math.random() > .5) p.style.background = '#c41e3a';
      c.appendChild(p);
    }
  }

  function initBurger() {
    const b = $('#burger'), n = $('#headerNav');
    b.addEventListener('click', () => { const o = n.classList.toggle('open'); b.setAttribute('aria-expanded', o); });
    n.addEventListener('click', e => { if (e.target.closest('a')) n.classList.remove('open'); });
  }

  function initPasswordToggle() {
    $$('[data-toggle-pw]').forEach(b => b.addEventListener('click', () => {
      const i = document.getElementById(b.dataset.togglePw), show = i.type === 'password';
      i.type = show ? 'text' : 'password'; b.firstElementChild.className = 'fas ' + (show ? 'fa-eye-slash' : 'fa-eye');
    }));
  }

  VL.ui = { $, $$, esc, toast, copy, download, busy,
    init() { initDropdowns(); initFaq(); initReveal(); initScroll(); initParticles(); initBurger(); initPasswordToggle(); } };
})();
