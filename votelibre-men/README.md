# 🗳️ VoteLibre MEN — Frontend

Plateforme de vote numérique sécurisée et anonyme du **Ministère de l'Éducation Nationale — Madagascar**.
Ce dépôt contient **uniquement le frontend** (HTML / CSS / JavaScript pur, sans build). Il est conçu pour
fonctionner **seul** (faux backend intégré) et pour se **brancher sur un vrai backend** en changeant 2 lignes.

## ▶️ Lancer le projet

```bash
# Option 1 : double-clic sur index.html (fonctionne aussi en file://)
# Option 2 : petit serveur local
py -m http.server 8080      # puis http://localhost:8080
```

Compte de démonstration (mode simulé) : `admin` / `men2025`.
Code d'accès votant de démo : `MEN-8X72A` (n'importe quel NUI).

## 📁 Structure

```
votelibre-men/
├── index.html                # Structure de la page (aucun texte "en dur" à traduire : data-i18n)
├── manifest.webmanifest      # Installation en tant qu'application (PWA)
├── assets/
│   ├── img/                  # logo-men.png, building-bg.jpg (images extraites et optimisées)
│   └── icons/                # favicon + icônes 192 / 512
├── css/
│   ├── tokens.css            # Variables de design — thèmes clair / sombre
│   ├── base.css              # Reset, fond, accessibilité, animations
│   ├── layout.css            # Bannière, en-tête, menus déroulants, navigation, pied de page
│   ├── landing.css           # Accueil, sections, FAQ, pages de connexion
│   ├── components.css        # Boutons, cartes, formulaires, assistant, graphiques
│   └── responsive.css        # Tablette & mobile
├── js/
│   ├── config.js             # ⚙️ Configuration (URL de l'API, mode simulé…)
│   ├── i18n.js               # Moteur de traduction FR / MG / EN
│   ├── locales/fr.js en.js mg.js   # Dictionnaires
│   ├── theme.js              # Mode clair / sombre / automatique
│   ├── ui.js                 # Toasts, menus, FAQ, compteurs, scroll…
│   ├── api.js                # 🔌 Client HTTP + temps réel (SSE / polling)
│   ├── mock-api.js           # Faux backend (localStorage) — même interface que api.js
│   ├── charts.js             # Graphiques & statistiques (Chart.js)
│   └── app.js                # Routeur, authentification, assistant, vote
└── docs/API.md               # Contrat d'API que le backend doit respecter
```

## ✨ Nouveautés par rapport à la version d'origine

| Domaine | Ajout |
|---|---|
| **Langues** | Français, **Malagasy**, English — sélecteur 🌐 placé juste après le bouton thème, détection automatique de la langue du navigateur, choix mémorisé, pied de page avec FR/MG/EN |
| **Mode sombre** | Menu façon Facebook : **Clair / Sombre / Automatique** (suit le système en direct), appliqué avant l'affichage (pas de flash blanc), graphiques adaptés |
| **Design** | En-tête unique collant avec menu mobile (burger), barre de progression de lecture, apparition progressive au scroll, compteurs animés, bouton « retour en haut » |
| **Accueil** | Chiffres clés, 6 fonctionnalités, « Comment ça marche » en 4 étapes, FAQ accordéon |
| **UX** | Notifications (toasts), boutons avec indicateur de chargement, afficher/masquer le mot de passe, validation des formulaires, recherche et filtres dans le tableau de bord, ajout/suppression de choix de vote |
| **Résultats** | Export **CSV**, impression (CSS dédié), partage natif (Web Share) / copie du lien réellement fonctionnelle, reçu de vote |
| **Qualité** | Code séparé et commenté, accessibilité (lien d'évitement, focus visible, `aria-*`, `prefers-reduced-motion`), SEO/Open Graph, manifest PWA, impression |
| **Données** | Statistiques du tableau de bord calculées (plus de chiffres figés) ; sessions persistantes entre onglets (le QR Code fonctionne vraiment) |

## 🌍 Ajouter / corriger une langue

1. Copier `js/locales/en.js` vers `js/locales/xx.js` et traduire les valeurs (ne pas toucher aux clés).
2. Déclarer le fichier dans `index.html` et ajouter `xx` dans `LANGS` (`js/i18n.js`) + un bouton `data-lang-choice="xx"`.
3. Dans le HTML : `data-i18n="cle"` (texte), `data-i18n-ph` (placeholder), `data-i18n-title` (infobulle). En JS : `VL.t('cle', {variable: valeur})`.

> ⚠️ Les traductions **malagasy** ont été rédigées sans relecteur natif : à faire valider par un locuteur
> (vocabulaire institutionnel : *quorum*, *NUI*, *token*…) avant mise en production.

## 🔌 Brancher le backend

Dans `js/config.js` :

```js
API_BASE_URL: 'https://votre-serveur.mg/api/v1',
USE_MOCK: false,
```

C'est tout : `app.js` n'appelle **que** `VL.api.*` (voir `js/api.js`). Les endpoints, formats JSON,
codes d'erreur et le flux temps réel (SSE) sont décrits dans **`docs/API.md`**.

### Règles de sécurité à respecter côté serveur (le frontend ne peut pas les garantir)

- **Un NUI = un vote** par session, vérifié et appliqué par le serveur.
- En mode **anonyme**, ne **jamais** stocker le lien NUI ↔ choix (table d'émargement séparée de l'urne).
- Valider le code d'accès, l'état de la session (active/clôturée) et l'indice du choix à chaque vote.
- Authentification admin : mots de passe hachés (argon2/bcrypt), limitation de tentatives, HTTPS obligatoire,
  cookie `HttpOnly; Secure; SameSite` (ou jeton court) + CORS restreint à votre domaine.
- Le compte `admin / men2025` n'existe **que** dans le faux backend ; il n'est jamais envoyé ni affiché quand `USE_MOCK` est `false`.

## 🧰 Dépendances externes (CDN)

Chart.js 4 + datalabels, qrcodejs, Font Awesome 6, Google Fonts (Inter, Space Grotesk).
Tailwind n'est **plus** nécessaire : tout le style est dans `css/`.
Pour un usage hors-ligne ou en intranet, téléchargez ces fichiers dans `assets/vendor/` et mettez à jour les balises.

## 🚀 Pistes suivantes

- Service Worker (cache hors-ligne) pour rendre la PWA installable partout.
- Authentification SSO réelle (le champ NUI est prêt pour une redirection OIDC).
- Notifications temps réel côté admin (nouveau votant, quorum atteint).
- Export PDF du procès-verbal généré par le serveur.
