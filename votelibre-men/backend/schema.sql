-- =============================================================================
-- VoteLibre MEN — schéma PostgreSQL
-- Miroir de js/mock-api.js + docs/API.md
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Types = valeurs déjà utilisées par le frontend (select #cs-type, badges, etc.)
DO $$ BEGIN
  CREATE TYPE session_type AS ENUM ('yes_no', 'qcm', 'election', 'rating', 'decision', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE session_statut AS ENUM ('active', 'closed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE session_confid AS ENUM ('anonyme', 'nominatif');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- Organisateurs (réponse login : name, role, initials)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  username      VARCHAR(80)  NOT NULL UNIQUE,
  password_hash TEXT         NOT NULL,
  name          VARCHAR(120) NOT NULL,
  role          VARCHAR(120) NOT NULL DEFAULT '',
  initials      VARCHAR(8)   NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- Sessions de vote = objet Session du frontend
-- id texte (S1, S2…) comme le mock ; code d’accès type MEN-8X72A
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  id            VARCHAR(32)    PRIMARY KEY,
  code          VARCHAR(16)    NOT NULL UNIQUE,
  nom           VARCHAR(200)   NOT NULL,
  question      TEXT           NOT NULL DEFAULT '',
  type          session_type   NOT NULL DEFAULT 'yes_no',
  participants  INTEGER        NOT NULL DEFAULT 1 CHECK (participants >= 1),
  statut        session_statut NOT NULL DEFAULT 'active',
  confid        session_confid NOT NULL DEFAULT 'anonyme',
  date          DATE           NOT NULL DEFAULT CURRENT_DATE,
  created_by    INTEGER        REFERENCES users (id),
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  closed_at     TIMESTAMPTZ
);

-- Choix de vote = session.labels[] (ordre = position, comme l’indice "choice")
CREATE TABLE IF NOT EXISTS choices (
  id           SERIAL PRIMARY KEY,
  session_id   VARCHAR(32) NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  position     SMALLINT    NOT NULL CHECK (position >= 0),
  label        VARCHAR(80) NOT NULL,
  UNIQUE (session_id, position)
);

-- -----------------------------------------------------------------------------
-- Émargement = mock.voters[sessionId] = [nui, …]
-- On stocke une empreinte du NUI, pas le NUI en clair.
-- Aucun lien avec le choix : c’est le cahier, pas l’urne.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roll (
  id          SERIAL PRIMARY KEY,
  session_id  VARCHAR(32)  NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  nui_hash    VARCHAR(64)  NOT NULL,
  voted_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, nui_hash)
);

-- -----------------------------------------------------------------------------
-- Bulletins = l’urne
-- choice_index = VoteWrite.choice (0 = premier label)
-- nui_hash rempli SEULEMENT si sessions.confid = 'nominatif'
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ballots (
  id            SERIAL PRIMARY KEY,
  session_id    VARCHAR(32) NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  choice_index  SMALLINT    NOT NULL CHECK (choice_index >= 0),
  receipt       VARCHAR(16) NOT NULL UNIQUE,
  nui_hash      VARCHAR(64),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ballots_session_idx ON ballots (session_id);

-- -----------------------------------------------------------------------------
-- Historique des scores = session.history (graphique tendance / cadence)
-- votes_json = [17, 15, 6] dans le même ordre que choices.position
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS result_snapshots (
  id          SERIAL PRIMARY KEY,
  session_id  VARCHAR(32) NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  votes_json  JSONB       NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS snapshots_session_time_idx
  ON result_snapshots (session_id, recorded_at DESC);

-- -----------------------------------------------------------------------------
-- Journal (qui a créé / clôturé une session) — pas les choix anonymes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users (id),
  action      VARCHAR(40)  NOT NULL,
  session_id  VARCHAR(32)  REFERENCES sessions (id) ON DELETE SET NULL,
  detail      TEXT,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- Vues : reconstituent exactement le JSON attendu par js/api.js
-- -----------------------------------------------------------------------------

-- Compteurs par session, dans l’ordre des labels
CREATE OR REPLACE VIEW session_vote_counts AS
SELECT
  s.id AS session_id,
  COALESCE(
    (
      SELECT jsonb_agg(cnt ORDER BY c.position)
      FROM choices c
      LEFT JOIN LATERAL (
        SELECT COUNT(*)::int AS cnt
        FROM ballots b
        WHERE b.session_id = s.id AND b.choice_index = c.position
      ) t ON TRUE
    ),
    '[]'::jsonb
  ) AS votes
FROM sessions s;

-- 8 derniers relevés → session.history
CREATE OR REPLACE VIEW session_history AS
SELECT
  s.id AS session_id,
  COALESCE(
    (
      SELECT jsonb_agg(x.votes_json ORDER BY x.recorded_at)
      FROM (
        SELECT votes_json, recorded_at
        FROM result_snapshots
        WHERE session_id = s.id
        ORDER BY recorded_at DESC
        LIMIT 8
      ) x
    ),
    '[]'::jsonb
  ) AS history
FROM sessions s;

-- Objet Session complet (admin)
CREATE OR REPLACE VIEW session_dto AS
SELECT
  s.id,
  s.code,
  s.nom,
  s.question,
  s.type::text AS type,
  (
    SELECT COALESCE(jsonb_agg(c.label ORDER BY c.position), '[]'::jsonb)
    FROM choices c WHERE c.session_id = s.id
  ) AS labels,
  v.votes,
  h.history,
  s.participants,
  s.statut::text AS statut,
  s.confid::text AS confid,
  to_char(s.date, 'YYYY-MM-DD') AS date
FROM sessions s
JOIN session_vote_counts v ON v.session_id = s.id
JOIN session_history h ON h.session_id = s.id;

-- Objet public votant (sans votes / history)
CREATE OR REPLACE VIEW session_public_dto AS
SELECT
  s.id,
  s.code,
  s.nom,
  s.question,
  (
    SELECT COALESCE(jsonb_agg(c.label ORDER BY c.position), '[]'::jsonb)
    FROM choices c WHERE c.session_id = s.id
  ) AS labels,
  s.confid::text AS confid,
  s.statut::text AS statut
FROM sessions s;
