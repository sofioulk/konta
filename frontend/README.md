# KONTA — frontend React

Refactor du prototype Konta Flow : React, JavaScript, Vite, React Router, Tailwind CSS et Framer Motion. Interface française, montants en centimes entiers affichés en DH.

Les sources, composants et tests utilisent l’extension `.js`. Le JSX existant est conservé dans les composants et pris en charge par `vite.config.js`, en développement comme en production. `jsconfig.json` conserve l’alias `@/` pour l’éditeur ; les modèles et contrats sont documentés en JSDoc.

## Lancer et voir l’application

Pour le projet complet avec API Laravel et MySQL, suivre [le démarrage Docker à la racine](../README.md). La procédure ci-dessous lance seulement le frontend en mode démonstration par défaut.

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

Les variables `VITE_*` sont publiques : ne jamais y placer de secret. `VITE_DATA_SOURCE` absent vaut `mock` ; toute autre valeur que `mock` ou `api` arrête explicitement le démarrage.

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

Passer `VITE_DATA_SOURCE=api`, définir l’origine du backend et redémarrer Vite. Docker Compose le fait automatiquement. Les endpoints ci-dessous sont implémentés dans `backend/routes/api.php` et ont été vérifiés sur la pile Laravel/MySQL locale.

| Méthode | Chemin | Contrat |
| --- | --- | --- |
| GET | `/sanctum/csrf-cookie` | Initialisation CSRF |
| POST | `/api/login` | `{ email, password }` ; le corps de réponse est ignoré |
| POST | `/api/register` | `{ name, email, password, password_confirmation }` ; le corps de réponse est ignoré |
| POST | `/api/logout` | Fin de session |
| GET / PATCH | `/api/user` | Profil `{ id, name, email }` Eloquent ou `{ id, nom, email }` ; PATCH `{ nom, email }` |
| GET / POST | `/api/comptes` | Liste / création de Compte |
| PUT / DELETE | `/api/comptes/:id` | Modification / suppression |
| GET | `/api/journaux` | Liste de Journal |
| GET / POST | `/api/ecritures` | Historique paginé ou complet / création d’Ecriture |
| GET / PUT / DELETE | `/api/ecritures/:id` | Lecture / modification / suppression |
| GET / POST | `/api/declarations-tva` | Liste / instantané immuable |

Pour les quatre listes (`comptes`, `journaux`, `ecritures`, `declarations-tva`), le contrat est plus strict : renvoyer un tableau JSON brut s’il est complet, `{ "data": [...], "meta": { "complete": true } }` s’il est enveloppé mais complet, ou une pagination Laravel *length-aware* avec `data`, `meta.current_page`, `meta.last_page`, `meta.total` et `meta.per_page` (ces champs peuvent aussi être à la racine comme dans la réponse native du paginateur). Tous les éléments paginés doivent avoir un `id` stable. Après toute réponse réussie de connexion ou d’inscription (200, 201 ou 204), le client lit **toujours** `GET /api/user`. Ce GET doit renvoyer un profil `{ id, name, email }` ou `{ id, nom, email }` ; un simple message de succès de la mutation ne fait pas office de profil. Si le GET échoue ou renvoie un profil invalide, l’authentification n’est pas confirmée côté client et l’erreur reste affichable dans le formulaire.

L’adaptateur convertit les `id` numériques de Laravel en chaînes avant toute comparaison avec un paramètre d’URL ou une clé étrangère. Il accepte `name` ou `nom` pour l’utilisateur, ainsi que les clés camelCase du frontend ou snake_case Eloquent pour les comptes, journaux, écritures, lignes et instantanés TVA. Les champs obligatoires restent nécessaires : les numéros de compte sont des chaînes de 4 à 10 chiffres (pour conserver d’éventuels zéros initiaux), les montants sont des entiers JSON en centimes sûrs, et les dates d’écriture sont au format `AAAA-MM-JJ`, de 1900 à 2099. Un total hors de la plage sûre est une erreur. Une réponse manquante ou incompatible produit une erreur de contrat plutôt qu’un écran partiellement calculé. Des ressources Laravel qui émettent directement les champs camelCase canoniques restent préférables pour une API stable ; `frontend/src/services/api/normalize.js` définit précisément la compatibilité actuelle.

**Pagination et rapports :** les écrans calculent actuellement les rapports localement, également en mode API. L’adaptateur charge donc **toutes** les pages de chaque liste avant de la rendre au contexte, y compris les écritures antérieures à la période pour les soldes d’ouverture. Il demande d’abord l’URL de base, puis `?page=2`, `?page=3`, etc. ; une réponse enveloppée sans métadonnées, un total incomplet, des identifiants répétés ou des totaux qui changent entre pages provoquent une erreur au lieu d’un rapport partiel. Le backend doit fournir un ordre déterministe et une vue cohérente pendant ce parcours. Les endpoints de rapports serveur ne font pas partie du contrat frontend actuel.

### JSON et règles serveur

Les DTO de requête de création et de modification sont distincts des DTO de réponse. `POST /api/comptes` et `PUT /api/comptes/:id` reçoivent uniquement `{ "numeroCompte": "1234", "libelleCompte": "Compte", "typeCompte": "Actif" }`. Pour `PUT`, l’ID est uniquement dans l’URL. `POST /api/declarations-tva` reçoit uniquement `{ "periodeDebut": "2026-11-01", "periodeFin": "2026-11-30" }` ; le serveur recalcule et fige les montants à la création.

`POST /api/ecritures` et `PUT /api/ecritures/:id` reçoivent le même corps. `PUT` remplace la collection entière des lignes ; l’ID de l’écriture est uniquement dans l’URL. Exemple de requête :

```json
{
  "dateEcriture": "2026-11-05",
  "reference": "VE-2026-001",
  "libelleEcriture": "Vente de marchandises",
  "journalId": "jVE",
  "lignes": [
    { "compteId": "c3421", "debitCentimes": 120000, "creditCentimes": 0, "ordre": 1 },
    { "compteId": "c7111", "debitCentimes": 0, "creditCentimes": 100000, "ordre": 2 },
    { "compteId": "c4455", "debitCentimes": 0, "creditCentimes": 20000, "ordre": 3 }
  ]
}
```

Les réponses confirmées contiennent les IDs attribués par Laravel (`id` du compte, de l’écriture, de chaque ligne et de la déclaration), `utilisateurId` pour une écriture/déclaration, ainsi que `dateGeneration` et les montants calculés pour une déclaration TVA. Le frontend remplace ses brouillons par ces réponses. Les IDs temporaires des lignes utilisés comme clés React ne quittent jamais le navigateur. Les fonctions `src/services/mutationDtos.js` définissent les corps de requête ; `src/types/index.js` distingue brouillons et entités de réponse.

Laravel doit attribuer les IDs, déduire `utilisateurId` de l’utilisateur Sanctum authentifié et ignorer/refuser toute identité ou tout montant TVA envoyé par le client. Il doit vérifier que le compte et le journal référencés appartiennent au périmètre autorisé de cet utilisateur (et, si un dossier/tenant est ajouté, au même dossier), et que l’écriture modifiée lui appartient selon la règle d’autorisation retenue. Il doit valider `ordre` comme suite unique `1..n` des lignes reçues. Les montants sont des **entiers JSON** en centimes, jamais des chaînes décimales ni des montants en DH. Le serveur refait toutes les validations, l’unicité des références après suppression des espaces aux extrémités et comparaison sans distinction de casse, la protection des comptes utilisés et l’équilibre débit/crédit, puis écrit l’écriture et ses lignes dans une transaction. Une mise à jour invalide ne doit laisser aucune suppression partielle. Les déclarations sont immuables et calculées/validées à partir des écritures autorisées sur la période. La TVA simplifiée utilise exactement les comptes 4455 et 3455 ; leur absence est une erreur de configuration.

Les erreurs 401/403/404/409/422 ont un message français côté client. Pour 422, fournir `{ "message": "...", "errors": { "reference": ["..."] } }` avec des messages français ; les lignes utilisent notamment `lignes.N.compteId`, `lignes.N.debitCentimes` et `lignes.N.creditCentimes`. Le client conserve les champs d’un formulaire rejeté. La validation client ne constitue pas une protection serveur.

### CORS et Sanctum

Configurer l’origine exacte du frontend dans CORS, `supports_credentials=true`, les domaines stateful Sanctum (port compris en local), le middleware SPA et les cookies de session adaptés au domaine. Utiliser le même nom d’hôte en local : éviter de mélanger `localhost` et `127.0.0.1`. L’adaptateur active `withCredentials` et `withXSRFToken` et appelle CSRF avant connexion/inscription. Ces réglages doivent suivre la version Laravel installée : [documentation officielle Sanctum](https://laravel.com/docs/13.x/sanctum#spa-authentication).

## Vérifications et limites

Le bilan du refactor frontend, l’arborescence et la correspondance écran/animation → fichier sont dans [le rapport de vérification](../documentation/refactor-verification.md). Les tests unitaires HTTP utilisent un transport simulé ; `scripts/live-api-flow.mjs` et `e2e-live/live.spec.js` vérifient séparément la vraie API Laravel avec MySQL.

Ce frontend peut aussi fonctionner en démo sans backend ; pour la soutenance de l'application complète, utiliser le lancement Docker en mode API.
