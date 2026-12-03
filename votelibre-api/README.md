# VoteLibre MEN — API (backend)

NestJS 11 · TypeScript · PostgreSQL 16 (TypeORM 0.3) · SSE · Argon2id · JWT. Respecte le contrat décrit dans `../votelibre-men/docs/API.md`.

## Lancer en développement (sans Docker)

```bash
# 1) PostgreSQL : créer l'utilisateur et la base
createuser -P votelibre        # mot de passe : votelibre
createdb -O votelibre votelibre

# 2) API
cd votelibre-api && npm install
npm run start:dev              # http://localhost:3000/api/v1  ·  documentation : /api/docs
```

Au premier démarrage : les **migrations** sont appliquées, le compte **`admin` / `men2025`** est créé et une session de démonstration **`MEN-8X72A`** est ajoutée (développement uniquement).

Frontend : servir `../votelibre-men` par un serveur web **sur le même domaine** (voir `../README.md`), ou l'ouvrir avec `?api=http://localhost:3000/api/v1` et lancer l'API avec `CORS_ORIGIN=http://localhost:8080`.

## Tests

```bash
npm test      # 18 tests de bout en bout sur une base PostgreSQL dédiée (votelibre_test)
```

Ils couvrent notamment : authentification, validation, **50 votes simultanés du même NUI → un seul accepté**, anonymat de l'urne (aucun NUI dans `bulletin`), verrouillage après vote, mode nominatif, clôture, journal d'audit et **flux SSE**.

## Variables d'environnement

| Variable | Rôle | Défaut dev |
|---|---|---|
| `DATABASE_URL` | Connexion PostgreSQL | `postgres://votelibre:votelibre@localhost:5432/votelibre` |
| `NUI_PEPPER` | Secret du HMAC-SHA256 du NUI. **Ne jamais le changer ni le perdre** (il fonde l'anti-doublon) | valeur de dev |
| `JWT_SECRET` | Signature de la session admin (8 h) | valeur de dev |
| `ADMIN_USER` / `ADMIN_PASSWORD` / `ADMIN_NUI` | Compte administrateur créé au démarrage | `admin` / `men2025` / `MEN-2024-001234` |
| `ELIGIBILITY_MODE` | `open` : tout NUI bien formé · `strict` : NUI présent dans la table `fonctionnaire` | `open` |
| `CORS_ORIGIN` | Origines autorisées (liste séparée par des virgules) ; vide = même domaine | vide |
| `COOKIE_SECURE` | Cookie `Secure` (obligatoire en HTTPS) | `true` en production |
| `PORT`, `NODE_ENV` | | `3000` |

**En production** (`NODE_ENV=production`) : `NUI_PEPPER`, `JWT_SECRET`, `DATABASE_URL` sont **obligatoires**, `ADMIN_PASSWORD` aussi (sinon aucun compte admin n'est créé), la documentation Swagger et la session de démonstration sont désactivées.

## Architecture

```
src/
├── main.ts · setup.ts       démarrage, Helmet, CORS, validation globale, Swagger (hors production)
├── config.ts                configuration (secrets obligatoires en production)
├── common/                  crypto (HMAC du NUI, codes, reçus) · erreurs { code, message }
├── database/                entités · migration SQL · seed (admin, démo)
├── auth/                    connexion Argon2id, JWT (en-tête Bearer ou cookie HttpOnly), garde d'accès
├── sessions/                CRUD + clôture (réservé aux administrateurs)
├── votes/                   accès public par code + vote transactionnel
├── results/                 résultats agrégés + flux SSE
└── audit/                   journal d'audit
```

### Le vote (une seule transaction)

1. verrou partagé sur la session (une clôture concurrente attend la fin du vote) ;
2. insertion dans **`emargement`** (clé primaire `session_id + nui_hash` → doublon = erreur 23505 → `409 ALREADY_VOTED`) ;
3. insertion dans **`bulletin`** : identifiant aléatoire, **aucun NUI, aucun horodatage** ;
4. `vote_nominatif` uniquement si la session est en mode nominatif.

Le NUI n'est **jamais** stocké en clair : seul son `HMAC-SHA256` (secret `NUI_PEPPER`) l'est.

## Sécurité mise en place

Argon2id · limitation de débit (connexion 10/min, code 30/min, vote 20/min, global 120/min) · Helmet (HSTS, nosniff…) · validation stricte (champs inconnus refusés) · requêtes paramétrées · erreurs uniformes · journal d'audit (connexion, échec, création, modification, clôture) · temps de réponse identique que l'utilisateur existe ou non.

## Limites connues (à traiter ensuite)

- L'**historique** des courbes de tendance est gardé **en mémoire** (perdu au redémarrage ; à partager via Redis si plusieurs instances).
- Le diffuseur SSE est local à une instance (Redis Pub/Sub en phase 2).
- `ELIGIBILITY_MODE=open` n'ajoute aucun contrôle d'éligibilité : brancher le référentiel NUI du MEN (import CSV ou SSO Keycloak) puis passer en `strict`.
- Le frontend conserve le jeton dans `sessionStorage` ; le cookie HttpOnly est aussi posé et suffit pour le flux SSE.
- Pas d'export PDF ni de consultation du journal d'audit par l'interface (phase 2).
- Versions figées sur NestJS 11 / TypeORM 0.3 (versions maîtrisées) ; des majeures plus récentes existent.
- L'image Docker et le `docker-compose.yml` n'ont **pas pu être exécutés** dans l'environnement de développement (pas de Docker) : le fichier compose est validé syntaxiquement, l'API a été testée en lançant directement Node + PostgreSQL.
