/* ==========================================================================
   config.js â€” configuration unique du frontend
   Pour brancher le vrai backend :  USE_MOCK = false  et  API_BASE_URL = "https://â€¦/api/v1"
   ========================================================================== */
window.VL = window.VL || {};
VL.config = {
  API_BASE_URL: '/api/v1',     // racine de l'API REST du backend
  USE_MOCK: false,              // true = donnÃ©es simulÃ©es (localStorage), false = vrai backend
  REALTIME: 'sse',             // 'sse' (EventSource) | 'poll' (interrogation pÃ©riodique)
  POLL_MS: 3000,
  DEFAULT_LANG: 'fr',
  STORAGE_PREFIX: 'vl.',
  QUORUM: 50                   // % de participation requis
};

