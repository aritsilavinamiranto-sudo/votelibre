/* ==========================================================================
   theme.js — mode clair / sombre / automatique (façon Facebook)
   Le choix est mémorisé ; en "auto" il suit le thème du système en direct.
   ========================================================================== */
(function () {
  const KEY = VL.config.STORAGE_PREFIX + 'theme';
  const mq = matchMedia('(prefers-color-scheme: dark)');

  const choice = () => localStorage.getItem(KEY) || 'auto';
  const isDark = c => c === 'dark' || (c === 'auto' && mq.matches);

  function apply(c) {
    document.documentElement.setAttribute('data-theme', isDark(c) ? 'dark' : 'light');
    const icon = document.getElementById('themeIcon');
    if (icon) icon.className = 'fas ' + (isDark(c) ? 'fa-moon' : 'fa-sun');
    document.querySelector('meta[name=theme-color]').content = isDark(c) ? '#0f1511' : '#0d5c2f';
    document.querySelectorAll('[data-theme-choice]').forEach(b => b.setAttribute('aria-checked', b.dataset.themeChoice === c));
    document.dispatchEvent(new CustomEvent('vl:themechange', { detail: isDark(c) ? 'dark' : 'light' }));
  }
  function set(c) { localStorage.setItem(KEY, c); apply(c); }

  mq.addEventListener('change', () => { if (choice() === 'auto') apply('auto'); });
  VL.theme = { set, apply, choice, isDark: () => document.documentElement.dataset.theme === 'dark', init() { apply(choice()); } };
})();
