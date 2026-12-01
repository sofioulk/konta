# KONTA — frontend React

Refactor du prototype Konta Flow : React, JavaScript, Vite, React Router, Tailwind CSS et Framer Motion. Interface française, montants en centimes entiers affichés en DH.

Les sources, composants et tests utilisent l’extension `.js`. Le JSX existant est conservé dans les composants et pris en charge par `vite.config.js`, en développement comme en production. `jsconfig.json` conserve l’alias `@/` pour l’éditeur ; les modèles et contrats sont documentés en JSDoc.

## Lancer et voir l’application

Depuis la racine du dépôt, dans le terminal de VS Code :

```powershell
cd frontend
npm install
npm run dev
```

Ouvrir l’adresse indiquée par Vite, habituellement **http://localhost:5173**. Garder le terminal ouvert ; `Ctrl+C` arrête le serveur. Si le port est occupé, Vite indique un autre port.

Le mode démo est activé par défaut : **aucun backend ni MySQL n’est nécessaire**. Sur la page de connexion, utiliser les identifiants préremplis : `karim.benali@konta.ma` / `demo1234`.

Version utilisée pour les vérifications : Node.js 24.13.0, npm 11.6.2, Windows et Microsoft Edge.

## Configuration

Pour personnaliser la configuration, copier `.env.example` vers `.env` (sans écraser un fichier existant), puis redémarrer Vite.

| Variable | Valeur | Rôle |
| --- | --- | --- |
| `VITE_DATA_SOURCE` | `mock` ou `api` | Implémentation du contrat de services |
| `VITE_API_URL` | `http://localhost:8000` | Origine du backend, sans suffixe `/api` |
| `VITE_COMPANY_NAME` | `Mon entreprise` | Nom d’affichage en mode API |

Les variables `VITE_*` sont publiques : ne jamais y placer de secret.

### Démonstration

Le badge « Mode démo » signale un service **en mémoire**. Les données et l’authentification sont réinitialisées au rechargement de la page. Seul le thème est conservé dans le navigateur. Les instantanés TVA restent figés pendant la session, mais ne sont pas persistés sur disque.

La période initiale est novembre 2026 : débit et crédit totalisent chacun 1 800,00 DH, AC représente 600,00 DH, VE 1 200,00 DH, TVA collectée 200,00 DH, déductible 100,00 DH et nette 100,00 DH. Ces valeurs sont calculées à partir des deux écritures de démonstration.

## Commandes

| Commande | Résultat attendu |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run lint` | Analyse Oxlint |
| `npm run test` | Tests Vitest du domaine et des services |
| `npm run test:e2e` | Parcours navigateur et captures Playwright |
| `npm run build` | Production dans `dist/` |
| `npm run preview` | Prévisualisation locale du build |
| `npm run format` | Formatage des sources avec Prettier |

Les tests navigateur utilisent **Microsoft Edge installé** (`channel: "msedge"`) et démarrent leur propre serveur Vite sur `127.0.0.1:5188`. Ils ouvrent aussi l’export local en lecture seule. Ne pas modifier les sources pendant leur exécution. Captures dans `test-results/`, rapport dans `playwright-report/`, affichable avec `npx playwright show-report`. Ces dossiers sont ignorés par Git.

## Architecture

- `routes/` : pages différées et protection d’accès.
- `context/` : authentification, thème, période et données de la session connectée.
- `hooks/` : rapports dérivés et préférence de mouvement ; `useData` est exposé par le contexte.
- `components/` : présentation, interactions clavier, effets et graphiques.
- `domain/` : fonctions pures de validation, grand livre, balance, TVA et sélecteurs.
- `services/contracts.js` : contrats JSDoc `AccountingService` et `AuthService`.
- `services/mock/` : seules données de démonstration et implémentation en mémoire.
- `services/api/` : adaptateur REST, cookies Sanctum et traduction des erreurs.
- `utils/money.js` : seul lieu de conversion DH ↔ centimes.
- `styles/` : tokens, styles du prototype, adaptations et impression.

Les six entités sont documentées dans `src/types/index.js`. Les rapports sont des résultats calculés, pas des entités stockées.

## Brancher Laravel

Passer `VITE_DATA_SOURCE=api`, définir l’origine du backend et redémarrer Vite. L’adaptateur attend les contrats suivants ; leur présence dans le backend n’a pas été vérifiée ni modifiée.

| Méthode | Chemin | Contrat |
| --- | --- | --- |
| GET | `/sanctum/csrf-cookie` | Initialisation CSRF |
| POST | `/api/login` | `{ email, password }` |
| POST | `/api/register` | `{ name, email, password, password_confirmation }` |
| POST | `/api/logout` | Fin de session |
| GET / PATCH | `/api/user` | Profil `{ id, nom, email }` ; PATCH `{ nom, email }` |
| GET / POST | `/api/comptes` | Liste / création de Compte |
| PUT / DELETE | `/api/comptes/:id` | Modification / suppression |
| GET | `/api/journaux` | Liste de Journal |
| GET / POST | `/api/ecritures` | Historique complet / création d’Ecriture |
| GET / PUT / DELETE | `/api/ecritures/:id` | Lecture / modification / suppression |
| GET | `/api/rapports/journal` | `Ecriture[]` |
| GET | `/api/rapports/grand-livre` | `GrandLivreCompte` |
| GET | `/api/rapports/balance` | `Balance` |
| GET | `/api/tva/resume` | `ResumeTva` |
| GET / POST | `/api/declarations-tva` | Liste / instantané immuable |

Paramètres des rapports : `debut=AAAA-MM-JJ&fin=AAAA-MM-JJ` ; le grand livre ajoute `compteId`. Les DTO des réponses sont dans `domain/ledger.js`, `domain/balance.js` et `domain/tva.js`.

Les réponses peuvent être directement l’objet/la liste ou `{ "data": ... }`. La connexion et l’inscription acceptent aussi HTTP 204 : le client demande ensuite `GET /api/user`. Les identifiants sont des chaînes ; fournir `nom` pour l’utilisateur, même si le modèle Laravel utilise `name`.

**Attention à la pagination :** les écrans calculent actuellement les rapports localement, également en mode API, depuis l’historique chargé. `GET /api/ecritures` doit donc renvoyer **toutes** les écritures accessibles, y compris celles antérieures à la période pour les soldes d’ouverture. Les méthodes des endpoints de rapports sont implémentées et testées, mais pas encore consommées par ces écrans. Pour un historique volumineux, adapter les hooks aux rapports serveur ou charger toutes les pages avant calcul.

### JSON et règles serveur

Exemple d’écriture (identifiants illustratifs à remplacer par ceux du serveur) :

```json
{
  "id": "e1",
  "dateEcriture": "2026-11-05",
  "reference": "VE-2026-001",
  "libelleEcriture": "Vente de marchandises",
  "journalId": "jVE",
  "utilisateurId": "u1",
  "lignes": [
    { "id": "l1", "compteId": "c3421", "debitCentimes": 120000, "creditCentimes": 0, "ordre": 1 },
    { "id": "l2", "compteId": "c7111", "debitCentimes": 0, "creditCentimes": 100000, "ordre": 2 },
    { "id": "l3", "compteId": "c4455", "debitCentimes": 0, "creditCentimes": 20000, "ordre": 3 }
  ]
}
```

Les montants sont des **entiers JSON**, jamais des chaînes décimales ni des montants en DH. Le serveur doit refaire toutes les validations, l’unicité des références, les contrôles d’accès et la protection des comptes utilisés, et enregistrer chaque écriture avec ses lignes dans une transaction. Les identifiants reçus sont remplacés dans l’UI par ceux de la réponse confirmée du service. Les déclarations doivent rester immuables et être calculées/validées par le serveur.

Les erreurs 401/403/404/409/422 ont un message français côté client. Pour 422, fournir `{ "message": "...", "errors": { "reference": ["..."] } }` avec des messages français. La validation client ne constitue pas une protection serveur.

### CORS et Sanctum

Configurer l’origine exacte du frontend dans CORS, `supports_credentials=true`, les domaines stateful Sanctum (port compris en local), le middleware SPA et les cookies de session adaptés au domaine. Utiliser le même nom d’hôte en local : éviter de mélanger `localhost` et `127.0.0.1`. L’adaptateur active `withCredentials` et `withXSRFToken` et appelle CSRF avant connexion/inscription. Ces réglages doivent suivre la version Laravel installée : [documentation officielle Sanctum](https://laravel.com/docs/13.x/sanctum#spa-authentication).

## Vérifications et limites

Le bilan exécuté, l’arborescence, la correspondance écran/animation → fichier et les écarts connus sont dans [le rapport de vérification](../documentation/refactor-verification.md). Les tests HTTP utilisent un transport simulé : ils ne certifient pas une intégration avec un serveur Laravel réel.

Aucun commit ni push n’est effectué. `backend/` et `design-export/` restent hors du périmètre des modifications.
