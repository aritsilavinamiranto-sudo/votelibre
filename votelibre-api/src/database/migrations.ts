import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1700000000000 implements MigrationInterface {
  name = 'InitSchema1700000000000';
  async up(q: QueryRunner) {
    await q.query(`CREATE TABLE fonctionnaire (
      nui_hash CHAR(64) PRIMARY KEY, nom VARCHAR(120) NOT NULL, poste VARCHAR(120),
      role VARCHAR(10) NOT NULL DEFAULT 'votant' CHECK (role IN ('admin','votant')),
      email VARCHAR(160), username VARCHAR(60) UNIQUE, password_hash TEXT)`);
    await q.query(`CREATE TABLE session (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(), code VARCHAR(10) NOT NULL UNIQUE,
      nom VARCHAR(200) NOT NULL, question TEXT NOT NULL DEFAULT '',
      type VARCHAR(20) NOT NULL CHECK (type IN ('yes_no','qcm','election','rating','decision','other')),
      confid VARCHAR(12) NOT NULL CHECK (confid IN ('anonyme','nominatif')),
      participants INT NOT NULL CHECK (participants > 0),
      statut VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (statut IN ('active','closed')),
      organisateur_nui_hash CHAR(64) REFERENCES fonctionnaire(nui_hash),
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(), closed_at TIMESTAMPTZ)`);
    await q.query(`CREATE TABLE choix (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE,
      libelle VARCHAR(80) NOT NULL, ordre INT NOT NULL, UNIQUE (session_id, ordre))`);
    await q.query(`CREATE TABLE emargement (
      session_id UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE,
      nui_hash CHAR(64) NOT NULL, a_vote_le DATE NOT NULL DEFAULT CURRENT_DATE,
      PRIMARY KEY (session_id, nui_hash))`);
    await q.query(`CREATE TABLE bulletin (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      session_id UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE,
      choix_id UUID NOT NULL REFERENCES choix(id))`);
    await q.query(`CREATE INDEX idx_bulletin_session_choix ON bulletin (session_id, choix_id)`);
    await q.query(`CREATE TABLE vote_nominatif (
      session_id UUID NOT NULL REFERENCES session(id) ON DELETE CASCADE, nui_hash CHAR(64) NOT NULL,
      choix_id UUID NOT NULL REFERENCES choix(id), PRIMARY KEY (session_id, nui_hash))`);
    await q.query(`CREATE TABLE journal_audit (
      id BIGSERIAL PRIMARY KEY, acteur_nui_hash CHAR(64), action VARCHAR(40) NOT NULL,
      session_id UUID, detail TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  }
  async down(q: QueryRunner) {
    for (const t of ['journal_audit', 'vote_nominatif', 'bulletin', 'emargement', 'choix', 'session', 'fonctionnaire']) await q.query(`DROP TABLE IF EXISTS ${t} CASCADE`);
  }
}

export class AddSuperAdminRoleAndActiveStatus1795000000000 implements MigrationInterface {
  name = 'AddSuperAdminRoleAndActiveStatus1795000000000';

  async up(q: QueryRunner) {
    await q.query(`ALTER TABLE fonctionnaire DROP CONSTRAINT fonctionnaire_role_check`);
    await q.query(`ALTER TABLE fonctionnaire ALTER COLUMN role TYPE VARCHAR(20)`);
    await q.query(`ALTER TABLE fonctionnaire ADD CONSTRAINT fonctionnaire_role_check CHECK (role IN ('super_admin','admin','votant'))`);
    await q.query(`ALTER TABLE fonctionnaire ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE`);
    await q.query(`CREATE UNIQUE INDEX uq_fonctionnaire_single_super_admin ON fonctionnaire ((role)) WHERE role = 'super_admin'`);
  }

  async down(q: QueryRunner) {
    const result = await q.query(`SELECT COUNT(*)::int AS count FROM fonctionnaire WHERE role = 'super_admin'`);
    if (Number(result[0].count) > 0) {
      throw new Error('Impossible de revenir en arrière : un compte Super Admin existe.');
    }
    await q.query(`DROP INDEX IF EXISTS uq_fonctionnaire_single_super_admin`);
    await q.query(`ALTER TABLE fonctionnaire DROP COLUMN is_active`);
    await q.query(`ALTER TABLE fonctionnaire DROP CONSTRAINT fonctionnaire_role_check`);
    await q.query(`ALTER TABLE fonctionnaire ALTER COLUMN role TYPE VARCHAR(10)`);
    await q.query(`ALTER TABLE fonctionnaire ADD CONSTRAINT fonctionnaire_role_check CHECK (role IN ('admin','votant'))`);
  }
}
