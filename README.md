# 🗳️ VoteLibre MEN — projet complet (frontend + backend)

```
votelibre/
├── votelibre-men/     Frontend (HTML/CSS/JS, FR/MG/EN, thème clair/sombre)
├── votelibre-api/     Backend (NestJS + PostgreSQL) — voir son README
├── docker-compose.yml PostgreSQL + API + Caddy (HTTPS, frontend, proxy /api, SSE)
├── Caddyfile
└── .env.example
```

## 🚀 Lancement avec Docker (recommandé)

```bash
cp .env.example .env          # puis modifier POSTGRES_PASSWORD, NUI_PEPPER, JWT_SECRET, ADMIN_PASSWORD
docker compose up -d --build
# → http://localhost  (administrateur : ADMIN_USER / ADMIN_PASSWORD)
```

Pour un nom de domaine avec **HTTPS automatique** : `SITE_ADDRESS=vote.exemple.mg` et `COOKIE_SECURE=true`.

## 🧪 Lancement sans Docker (développement)

1. PostgreSQL 16 avec une base `votelibre` (voir `votelibre-api/README.md`).
2. `cd votelibre-api && npm install && npm run start:dev` (API sur `:3000`).
3. Frontend : ouvrir `votelibre-men/index.html?api=http://localhost:3000/api/v1` via un serveur statique
   (`python3 -m http.server 8080` dans `votelibre-men`) et démarrer l'API avec `CORS_ORIGIN=http://localhost:8080`.
   Compte : `admin` / `men2025` · code de démonstration : `MEN-8X72A`.

Frontend **seul** (sans backend) : double-cliquer sur `votelibre-men/index.html` → mode simulé automatique.

## ✅ Ce qui a été testé

- 18 tests automatisés de l'API sur PostgreSQL 16 (dont 50 votes simultanés du même NUI → 1 seul accepté, anonymat de l'urne, flux SSE).
- Le vrai client `api.js` du frontend face à l'API en marche (login, création, accès votant, vote, double vote, résultats, clôture).
- Démarrage en mode production (secrets obligatoires, Swagger désactivé, en-têtes Helmet).
- **Non testé ici** : Docker / Caddy (voir les limites dans `votelibre-api/README.md`) et l'interface dans un navigateur réel connecté à l'API.
