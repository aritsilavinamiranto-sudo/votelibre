/* ==========================================================================
   models.js — formes de données = contrat du frontend (docs/API.md)
   Ce fichier n’est pas exécuté. Il documente ce que le backend doit
   renvoyer / recevoir, identique à js/mock-api.js.
   ========================================================================== */

/** Compte organisateur — réponse de POST /auth/login → user */
const User = {
  name: 'Rakoto Jean',
  role: 'NUI: MEN-2024-001234',
  initials: 'RJ'
};

/** Objet Session — GET /sessions, GET /sessions/:id, POST /sessions */
const Session = {
  id: 'S1',
  code: 'MEN-8X72A',
  nom: 'Comité Budgétaire Q3 2026',
  question: 'Validation du budget…',
  type: 'yes_no',           // yes_no | qcm | election | rating | decision | other
  labels: ["Oui, j'approuve", 'Non, je refuse', 'Abstention'],
  votes: [17, 15, 6],       // même ordre que labels — calculé depuis ballots
  history: [[6, 5, 2], [9, 8, 3]], // 8 derniers relevés — depuis result_snapshots
  participants: 45,
  statut: 'active',         // active | closed
  confid: 'anonyme',        // anonyme | nominatif
  date: '2026-07-30'
};

/** Corps de POST /sessions et PATCH /sessions/:id */
const SessionWrite = {
  nom: '',
  question: '',
  type: 'yes_no',
  labels: ['', ''],
  participants: 45,
  confid: 'anonyme'
};

/** GET /public/sessions/:code — jamais les résultats */
const SessionPublic = {
  id: 'S1',
  code: 'MEN-8X72A',
  nom: '',
  question: '',
  labels: [],
  confid: 'anonyme'
};

/** POST /public/sessions/:code/votes */
const VoteWrite = { nui: 'MEN-2024-009876', choice: 1 };
const VoteReceipt = { receipt: 'VL-AB12CD' };

/** GET /sessions/:id/results  (+ événement SSE "results") */
const Results = {
  labels: [],
  votes: [],
  history: [],
  participants: 45,
  statut: 'active'
};

/** Erreur JSON — clés err.* du frontend */
const ApiError = { code: 'ALREADY_VOTED', message: 'Ce NUI a déjà voté.' };

module.exports = { User, Session, SessionWrite, SessionPublic, VoteWrite, VoteReceipt, Results, ApiError };
