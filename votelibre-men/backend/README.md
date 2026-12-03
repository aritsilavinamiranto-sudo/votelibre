# VoteLibre MEN — structure de données backend

Ce dossier est le **pendant serveur** du faux backend `js/mock-api.js`.
Les tables reproduisent l’objet `Session` de `docs/API.md` et les données de démo du frontend.

Aucune API n’est branchée ici : seulement le **modèle de données**.

## Correspondance avec le frontend

| Frontend (`mock-api.js`) | Backend (PostgreSQL) |
|---|---|
| `sessions[]` | table `sessions` + table `choices` |
| `session.votes[]` | comptage des lignes `ballots` (même ordre que les choix) |
| `session.history[]` | table `result_snapshots` (8 derniers relevés) |
| `voters { sessionId: [nui, …] }` | table `roll` (émargement, **sans** le choix) |
| compte `admin` / user `{ name, role, initials }` | table `users` |
| reçu `VL-AB12CD` | colonne `ballots.receipt` |

## Pourquoi plusieurs tables (et pas un seul JSON) ?

Le mock mélange tout dans `localStorage`. En vrai :

- **roll** = « cette personne a voté » (cahier d’émargement)
- **ballots** = « un bulletin pour le choix n°2 » (urne)

En mode **anonyme**, le NUI n’est **jamais** écrit dans `ballots`.
En mode **nominatif**, `ballots.nui_hash` peut être rempli (vote engageant).

## Fichiers

```
backend/
├── README.md          # ce fichier
├── models.js          # formes JSON = ce que le front attend déjà
├── schema.sql         # création des tables
└── seed.sql           # mêmes sessions de démo que le mock (S1, S2)
```

## Lancer le schéma (quand PostgreSQL est installé)

```bash
psql -d votelibre -f backend/schema.sql
psql -d votelibre -f backend/seed.sql
```

Le mot de passe du compte démo n’est **pas** stocké en clair : voir le commentaire dans `seed.sql`.
