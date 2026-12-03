# Contrat d'API — VoteLibre MEN

Base : `API_BASE_URL` (ex. `https://votelibre.men.gov.mg/api/v1`) · JSON UTF-8 · HTTPS obligatoire.
Les routes **admin** exigent `Authorization: Bearer <token>` (ou cookie de session). Les routes **/public** n'en exigent pas.

## Format d'erreur

```json
{ "code": "ALREADY_VOTED", "message": "Ce NUI a déjà voté." }
```

| `code` | HTTP | Signification (traduit côté front : clés `err.*`) |
|---|---|---|
| `INVALID_CREDENTIALS` | 401 | Identifiant / mot de passe incorrect |
| `SESSION_NOT_FOUND` | 404 | Code ou id de session inconnu |
| `SESSION_CLOSED` | 409 | Session clôturée |
| `ALREADY_VOTED` | 409 | NUI déjà utilisé pour cette session |
| `VALIDATION_ERROR` | 422 | Données invalides (affiche « erreur inconnue » si non traduit) |

## Objet `Session`

```json
{
  "id": "S1", "code": "MEN-8X72A",
  "nom": "Comité Budgétaire Q3 2026", "question": "Validation du budget…",
  "type": "yes_no",                       // yes_no | qcm | election | rating | decision | other
  "labels": ["Oui, j'approuve", "Non, je refuse", "Abstention"],
  "votes": [17, 15, 6],                   // même ordre que labels
  "history": [[6,5,2],[9,8,3]],           // 8 derniers relevés (tendance / cadence)
  "participants": 45,                     // effectif attendu (quorum)
  "statut": "active",                     // active | closed
  "confid": "anonyme",                    // anonyme | nominatif
  "date": "2026-07-30"
}
```

## Authentification admin

| Méthode | Route | Corps | Réponse |
|---|---|---|---|
| POST | `/auth/login` | `{ "username", "password" }` | `{ "token": "…", "user": { "name": "Rakoto Jean", "role": "NUI: MEN-2024-001234", "initials": "RJ" } }` |
| POST | `/auth/logout` | — | `204` |

## Sessions (admin)

| Méthode | Route | Corps | Réponse |
|---|---|---|---|
| GET | `/sessions` | — | `Session[]` (triées de la plus récente à la plus ancienne) |
| POST | `/sessions` | `{ nom, question, type, labels[], participants, confid }` | `Session` (le serveur génère `id`, `code`, `statut:"active"`, `votes` à 0) |
| GET | `/sessions/:id` | — | `Session` |
| PATCH | `/sessions/:id` | mêmes champs que POST | `Session` (remise à zéro des votes si le nombre de choix change) |
| POST | `/sessions/:id/close` | — | `Session` avec `statut:"closed"` |
| GET | `/sessions/:id/results` | — | `{ labels, votes, history, participants, statut }` |
| GET | `/sessions/:id/stream` | — | **SSE** `text/event-stream` (voir ci-dessous) |

### Temps réel (SSE)
```
event: results
data: {"labels":[…],"votes":[18,15,6],"history":[…],"participants":45,"statut":"active"}
```
Émettre à chaque nouveau vote et à la clôture. Si SSE est indisponible, le front bascule automatiquement
sur `GET /sessions/:id/results` toutes les `POLL_MS` (`config.js`). Avec cookies : `Access-Control-Allow-Credentials: true`.

## Accès votant (public)

| Méthode | Route | Corps | Réponse |
|---|---|---|---|
| GET | `/public/sessions/:code` | — | `{ id, code, nom, question, labels, confid }` — **jamais** les résultats. `404 SESSION_NOT_FOUND`, `409 SESSION_CLOSED` |
| POST | `/public/sessions/:code/votes` | `{ "nui": "MEN-2024-009876", "choice": 1 }` | `{ "receipt": "VL-AB12CD" }` — `409 ALREADY_VOTED` |

`choice` = indice dans `labels`. Le NUI doit être vérifié (éligibilité) par le serveur ; en mode `anonyme`,
le reçu ne doit permettre aucun lien avec le choix.

## CORS & déploiement

- Même domaine (reverse proxy `/api` → backend) : aucune configuration CORS.
- Domaines distincts : autoriser uniquement l'origine du frontend, `credentials` si cookies, en-têtes `Authorization, Content-Type`.
