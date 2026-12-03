/* ==========================================================================
   i18n.js — internationalisation FR / MG / EN
   Attributs HTML : data-i18n (texte) · data-i18n-ph (placeholder) · data-i18n-title (title)
   En JS : VL.t('cle', {var: valeur})
   ========================================================================== */
(function () {
  const LANGS = { fr: 'Français', mg: 'Malagasy', en: 'English' };
  const KEY = VL.config.STORAGE_PREFIX + 'lang';
  let lang = 'fr';

  function detect() {
    const saved = localStorage.getItem(KEY);
    if (saved && LANGS[saved]) return saved;
    const nav = (navigator.language || 'fr').slice(0, 2).toLowerCase();
    return LANGS[nav] ? nav : VL.config.DEFAULT_LANG;
  }

  function t(key, vars) {
    const dict = VL.locales[lang] || {};
    let s = dict[key] ?? VL.locales.fr[key] ?? key;
    if (vars) for (const k in vars) s = s.replace(new RegExp('\\{' + k + '\\}', 'g'), vars[k]);
    return s;
  }

  function apply(root) {
    root = root || document;
    root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
    root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', el.title); });
  }

  function setLang(l, silent) {
    if (!LANGS[l]) return;
    lang = l;
    localStorage.setItem(KEY, l);
    document.documentElement.lang = l === 'mg' ? 'mg' : l;
    document.title = t('meta.title');
    apply();
    document.getElementById('langCode').textContent = l.toUpperCase();
    document.querySelectorAll('[data-lang-choice]').forEach(b => {
      const on = b.dataset.langChoice === l;
      b.setAttribute('aria-checked', on); b.setAttribute('aria-pressed', on);
    });
    if (!silent) document.dispatchEvent(new CustomEvent('vl:langchange', { detail: l }));
  }

  /** Date localisée */
  function date(d) {
    const loc = { fr: 'fr-FR', mg: 'fr-MG', en: 'en-GB' }[lang];
    try { return new Date(d).toLocaleDateString(loc); } catch (e) { return new Date(d).toLocaleDateString(); }
  }

  VL.i18n = { t, apply, setLang, date, get lang() { return lang; }, init() { setLang(detect(), true); } };
  VL.t = t;
})();
