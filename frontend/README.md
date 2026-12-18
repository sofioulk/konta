# KONTA — frontend React

L'interface utilise React, JavaScript, Vite, React Router, Tailwind CSS et Framer Motion. Les composants contenant du JSX utilisent l'extension `.jsx` ; les modules JavaScript sans JSX utilisent `.js`. Le frontend utilise l'API Laravel comme source de données.

## Installation et configuration

Suivre le [guide d'installation](../docs/INSTALLATION.md) pour installer les dépendances avec `npm ci` et démarrer Docker Compose. Le [README principal](../README.md) décrit les commandes de démarrage et d'arrêt.

L'interface normale utilise <http://localhost:5173> et l'API <http://localhost:8000>. Le fichier [.env.example](.env.example) présente `VITE_API_URL`, l'origine de l'API sans `/api`. Docker Compose fournit cette valeur au conteneur. Les variables `VITE_*` sont publiques et ne doivent contenir aucun secret. Les origines doivent correspondre à CORS et Sanctum.

## Organisation

- `src/routes/` et `src/context/` : navigation, session, période et données.
- `src/pages/`, `src/components/` et `src/hooks/` : écrans et interactions.
- `src/services/api/` : appels HTTP, cookies/CSRF, normalisation et erreurs.
- `src/domain/` et `src/utils/money.js` : calculs de consultation et conversion DH/centimes.
- `src/styles/` : thèmes et impression.

Les identifiants API sont des chaînes décimales canoniques ; les montants sont des entiers en centimes. Le registre fournit les comptes, journaux et écritures utilisés par les rapports. Le suivi de TVA permet de confirmer, enregistrer, consulter et imprimer des récapitulatifs indicatifs.

## Vérifications

Depuis la racine, sur une installation dont les dépendances sont présentes :

```powershell
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps frontend npm run lint
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps frontend npm test
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps frontend npm run build
```

`npm test` exécute Vitest puis les tests Node des protections de cible. `npm run test:safety` exécute ces dernières seules. Ces commandes n'accèdent pas à la base.

Les scénarios Playwright se trouvent dans [e2e/](e2e/). Leur configuration exige une pile isolée vérifiée, même lorsque les appels HTTP sont interceptés. Voir les [instructions navigateur](../docs/TESTING.md#vérifications-frontend-et-navigateur), notamment les prérequis Node et Microsoft Edge. Ne pas utiliser la pile normale pour ces scénarios.
