-- =============================================================================
-- Données de démo = js/mock-api.js (seed)
-- Sessions S1 / S2, même codes, mêmes scores, même organisateur.
-- Compte : admin / men2025  (à changer hors démo)
-- =============================================================================

INSERT INTO users (username, password_hash, name, role, initials)
VALUES (
  'admin',
  crypt('men2025', gen_salt('bf')),
  'Rakoto Jean',
  'NUI: MEN-2024-001234',
  'RJ'
)
ON CONFLICT (username) DO NOTHING;

INSERT INTO sessions (id, code, nom, question, type, participants, statut, confid, date, created_by)
VALUES
  (
    'S1', 'MEN-8X72A',
    'Comité Budgétaire Q3 2026',
    'Validation du budget alloué aux formations des enseignants pour le semestre 2',
    'yes_no', 45, 'active', 'anonyme', '2026-07-30',
    (SELECT id FROM users WHERE username = 'admin')
  ),
  (
    'S2', 'MEN-4K19Z',
    'Évaluation Formation Directeurs',
    'Comment évaluez-vous la formation ?',
    'rating', 120, 'closed', 'anonyme', '2026-07-28',
    (SELECT id FROM users WHERE username = 'admin')
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO choices (session_id, position, label) VALUES
  ('S1', 0, 'Oui, j''approuve'),
  ('S1', 1, 'Non, je refuse'),
  ('S1', 2, 'Abstention'),
  ('S2', 0, 'Insuffisant'),
  ('S2', 1, 'Satisfaisant'),
  ('S2', 2, 'Excellent')
ON CONFLICT (session_id, position) DO NOTHING;

-- Bulletins S1 : 17 / 15 / 6  (anonymes : pas de nui_hash sur l’urne)
INSERT INTO ballots (session_id, choice_index, receipt)
SELECT 'S1', 0, 'VL-S1A' || lpad(g::text, 4, '0') FROM generate_series(1, 17) g
UNION ALL
SELECT 'S1', 1, 'VL-S1B' || lpad(g::text, 4, '0') FROM generate_series(1, 15) g
UNION ALL
SELECT 'S1', 2, 'VL-S1C' || lpad(g::text, 4, '0') FROM generate_series(1, 6) g;

-- Émargement S1 (38 NUI distincts, séparés des bulletins)
INSERT INTO roll (session_id, nui_hash)
SELECT 'S1', encode(digest('S1-nui-' || g::text, 'sha256'), 'hex')
FROM generate_series(1, 38) g;

-- Bulletins + émargement S2 : 8 / 61 / 51
INSERT INTO ballots (session_id, choice_index, receipt)
SELECT 'S2', 0, 'VL-S2A' || lpad(g::text, 4, '0') FROM generate_series(1, 8) g
UNION ALL
SELECT 'S2', 1, 'VL-S2B' || lpad(g::text, 4, '0') FROM generate_series(1, 61) g
UNION ALL
SELECT 'S2', 2, 'VL-S2C' || lpad(g::text, 4, '0') FROM generate_series(1, 51) g;

INSERT INTO roll (session_id, nui_hash)
SELECT 'S2', encode(digest('S2-nui-' || g::text, 'sha256'), 'hex')
FROM generate_series(1, 120) g;

-- Historique S1 (graphique tendance du mock)
INSERT INTO result_snapshots (session_id, votes_json, recorded_at) VALUES
  ('S1', '[6,5,2]'::jsonb,   '2026-07-30 08:00+03'),
  ('S1', '[9,8,3]'::jsonb,   '2026-07-30 09:00+03'),
  ('S1', '[12,11,4]'::jsonb, '2026-07-30 10:00+03'),
  ('S1', '[14,13,5]'::jsonb, '2026-07-30 11:00+03'),
  ('S1', '[16,14,6]'::jsonb, '2026-07-30 12:00+03'),
  ('S1', '[17,15,6]'::jsonb, '2026-07-30 13:00+03');

INSERT INTO result_snapshots (session_id, votes_json, recorded_at) VALUES
  ('S2', '[8,61,51]'::jsonb, '2026-07-28 18:00+03');
