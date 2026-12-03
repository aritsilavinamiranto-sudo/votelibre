process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://votelibre:votelibre@localhost:5432/votelibre_test';
process.env.RATE_LIMIT_OFF = 'true';
process.env.SEED_DEMO = 'false';
process.env.NODE_ENV = 'test';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as http from 'http';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configure } from '../src/setup';

let app: INestApplication, ds: DataSource, token = '', code = '', sid = '';
const api = () => request(app.getHttpServer());
const auth = () => ({ Authorization: `Bearer ${token}` });
const body = { nom: 'Conseil de test', question: 'Approuvez-vous ?', type: 'yes_no', labels: ['Oui', 'Non', 'Abstention'], participants: 10, confid: 'anonyme' };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

beforeAll(async () => {
  const reset = new DataSource({ type: 'postgres', url: process.env.DATABASE_URL });
  await reset.initialize(); await reset.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await reset.destroy();
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  app = mod.createNestApplication(); configure(app); await app.init();
  ds = app.get(DataSource);
});
afterAll(async () => { await app.close(); });

describe('Authentification', () => {
  it('santé', async () => { const r = await api().get('/api/v1/health').expect(200); expect(r.body).toEqual({ status: 'ok', db: true }); });
  it('refuse un mauvais mot de passe (401 INVALID_CREDENTIALS)', async () => {
    const r = await api().post('/api/v1/auth/login').send({ username: 'admin', password: 'x' }).expect(401); expect(r.body.code).toBe('INVALID_CREDENTIALS');
  });
  it('accepte le bon mot de passe, renvoie jeton + cookie HttpOnly', async () => {
    const r = await api().post('/api/v1/auth/login').send({ username: 'admin', password: 'men2025' }).expect(200);
    token = r.body.token; expect(r.body.user.initials).toBe('RJ');
    expect(String(r.headers['set-cookie'])).toMatch(/vl_token=.*HttpOnly/);
  });
  it('protège les routes admin (401 sans jeton)', async () => { await api().get('/api/v1/sessions').expect(401); await api().post('/api/v1/sessions').send(body).expect(401); });
  it('rejette les champs inconnus et valeurs invalides (422 VALIDATION_ERROR)', async () => {
    const r = await api().post('/api/v1/sessions').set(auth()).send({ ...body, labels: ['Seul'] }).expect(422); expect(r.body.code).toBe('VALIDATION_ERROR');
    await api().post('/api/v1/sessions').set(auth()).send({ ...body, admin: true }).expect(422);
  });
});

describe('Sessions et vote', () => {
  it('crée une session (code MEN-xxxxx, votes à 0)', async () => {
    const r = await api().post('/api/v1/sessions').set(auth()).send(body).expect(201);
    code = r.body.code; sid = r.body.id;
    expect(code).toMatch(/^MEN-[A-Z2-9]{5}$/); expect(r.body.votes).toEqual([0, 0, 0]); expect(r.body.statut).toBe('active');
    const l = await api().get('/api/v1/sessions').set(auth()).expect(200); expect(l.body.map((s: any) => s.id)).toContain(sid);
  });
  it('infos publiques sans résultats ; code inconnu → 404', async () => {
    const r = await api().get(`/api/v1/public/sessions/${code.toLowerCase()}`).expect(200);
    expect(r.body.labels).toEqual(['Oui', 'Non', 'Abstention']); expect(r.body.votes).toBeUndefined();
    const n = await api().get('/api/v1/public/sessions/MEN-ZZZZZ').expect(404); expect(n.body.code).toBe('SESSION_NOT_FOUND');
  });
  it('vote valide → reçu ; second vote du même NUI → 409 ALREADY_VOTED', async () => {
    const r = await api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: 'MEN-2024-000001', choice: 0 }).expect(201);
    expect(r.body.receipt).toMatch(/^VL-[0-9A-F]{8}$/);
    const d = await api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: 'men-2024-000001 ', choice: 1 }).expect(409); expect(d.body.code).toBe('ALREADY_VOTED');
  });
  it('refuse un choix hors limites et un NUI mal formé', async () => {
    await api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: 'MEN-2024-000002', choice: 9 }).expect(422);
    const r = await api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: '!!!', choice: 0 }).expect(422); expect(['VALIDATION_ERROR', 'NUI_INVALID']).toContain(r.body.code);
  });
  it('CONCURRENCE : 50 votes simultanés du même NUI → exactement 1 accepté', async () => {
    const res = await Promise.all(Array.from({ length: 50 }, () => api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: 'MEN-2024-000777', choice: 1 })));
    expect(res.filter(r => r.status === 201)).toHaveLength(1);
    expect(res.filter(r => r.status === 409)).toHaveLength(49);
  });
  it('plusieurs votants différents → résultats cohérents', async () => {
    await Promise.all([3, 4, 5, 6].map(i => api().post(`/api/v1/public/sessions/${code}/votes`).send({ nui: `MEN-2024-00000${i}`, choice: 2 }).expect(201)));
    const r = await api().get(`/api/v1/sessions/${sid}/results`).set(auth()).expect(200);
    expect(r.body.votes).toEqual([1, 1, 4]); expect(r.body.participants).toBe(10); expect(r.body.history.length).toBeGreaterThan(1);
  });
  it("ANONYMAT : l'urne ne contient aucun NUI ; émargement et urne ont le même effectif", async () => {
    const cols = await ds.query(`SELECT column_name FROM information_schema.columns WHERE table_name = 'bulletin'`);
    expect(cols.map((c: any) => c.column_name).sort()).toEqual(['choix_id', 'id', 'session_id']);
    const [{ e }] = await ds.query('SELECT COUNT(*)::int e FROM emargement WHERE session_id = $1', [sid]);
    const [{ b }] = await ds.query('SELECT COUNT(*)::int b FROM bulletin WHERE session_id = $1', [sid]);
    expect(e).toBe(6); expect(b).toBe(6);
    const [{ n }] = await ds.query(`SELECT COUNT(*)::int n FROM emargement WHERE nui_hash LIKE 'MEN-%'`); expect(n).toBe(0); // NUI jamais en clair
    const [{ nom }] = await ds.query('SELECT COUNT(*)::int nom FROM vote_nominatif'); expect(nom).toBe(0); // mode anonyme : rien de nominatif
  });
  it('modification refusée une fois des votes enregistrés (409 SESSION_LOCKED)', async () => {
    const r = await api().patch(`/api/v1/sessions/${sid}`).set(auth()).send(body).expect(409); expect(r.body.code).toBe('SESSION_LOCKED');
  });
  it('mode NOMINATIF : le vote est tracé dans vote_nominatif', async () => {
    const s = await api().post('/api/v1/sessions').set(auth()).send({ ...body, confid: 'nominatif' }).expect(201);
    await api().post(`/api/v1/public/sessions/${s.body.code}/votes`).send({ nui: 'MEN-2024-000010', choice: 0 }).expect(201);
    const [{ n }] = await ds.query('SELECT COUNT(*)::int n FROM vote_nominatif WHERE session_id = $1', [s.body.id]); expect(n).toBe(1);
  });
  it('modification avant tout vote : OK ; puis clôture', async () => {
    const s = await api().post('/api/v1/sessions').set(auth()).send(body).expect(201);
    const u = await api().patch(`/api/v1/sessions/${s.body.id}`).set(auth()).send({ ...body, nom: 'Renommée', labels: ['A', 'B'] }).expect(200);
    expect(u.body.nom).toBe('Renommée'); expect(u.body.labels).toEqual(['A', 'B']);
    await api().post(`/api/v1/sessions/${s.body.id}/close`).set(auth()).expect(200);
    const c = await api().post(`/api/v1/public/sessions/${s.body.code}/votes`).send({ nui: 'MEN-2024-000011', choice: 0 }).expect(409); expect(c.body.code).toBe('SESSION_CLOSED');
    await api().get(`/api/v1/public/sessions/${s.body.code}`).expect(409);
  });
  it("journal d'audit : connexion, échec de connexion et actions tracés", async () => {
    const rows = await ds.query('SELECT DISTINCT action FROM journal_audit'); const a = rows.map((r: any) => r.action);
    expect(a).toEqual(expect.arrayContaining(['LOGIN', 'LOGIN_FAIL', 'SESSION_CREATE', 'SESSION_CLOSE', 'SESSION_UPDATE']));
  });
});

describe('Temps réel (SSE)', () => {
  it('pousse un événement « results » au branchement puis à chaque vote', async () => {
    await app.listen(0); const port = (app.getHttpServer().address() as any).port;
    const s = await api().post('/api/v1/sessions').set(auth()).send(body).expect(201);
    const events: any[] = []; let buf = '';
    const req = http.get({ port, path: `/api/v1/sessions/${s.body.id}/stream`, headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' } }, res => {
      expect(res.headers['content-type']).toMatch(/text\/event-stream/);
      res.on('data', d => {
        buf += d; let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const blk = buf.slice(0, i); buf = buf.slice(i + 2);
          const ev = /event: (\w+)/.exec(blk)?.[1]; const dt = /data: (.*)/.exec(blk)?.[1];
          if (ev === 'results' && dt) events.push(JSON.parse(dt));
        }
      });
    });
    await sleep(700);
    await api().post(`/api/v1/public/sessions/${s.body.code}/votes`).send({ nui: 'MEN-2024-000020', choice: 1 }).expect(201);
    await sleep(700); req.destroy();
    expect(events.length).toBeGreaterThanOrEqual(2);
    expect(events[0].votes).toEqual([0, 0, 0]); expect(events[events.length - 1].votes).toEqual([0, 1, 0]);
  });
  it('flux protégé : 401 sans jeton', async () => { await api().get(`/api/v1/sessions/${sid}/stream`).expect(401); });
});
