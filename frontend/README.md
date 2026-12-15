# KONTA — frontend React

L'interface de KONTA est développée en React, JavaScript et Vite, avec React Router, Tailwind CSS et Framer Motion. Les composants `.js` peuvent contenir du JSX grâce à `vite.config.js`. Le frontend utilise l'API Laravel comme source de données.

## Démarrage et configuration

Suivre la [première installation](../README.md#première-installation-sur-un-nouvel-ordinateur) ou le [démarrage courant](../README.md#démarrage-dune-installation-existante). L'application normale utilise <http://localhost:5173> et son API <http://localhost:8000>. Le fichier [.env.example](.env.example) présente `VITE_API_URL`, qui désigne l'origine de l'API sans `/api`. Les variables `VITE_*` sont publiques et ne doivent contenir aucun secret. Conserver des origines cohérentes avec CORS et Sanctum.

Les scripts `dev`, `build`, `lint`, `test`, `test:e2e`, `format` et `preview` sont définis dans [package.json](package.json). Pour l'installation dans le conteneur, utiliser `npm ci` avec le lockfile existant comme indiqué dans le README principal.

## Architecture

- `src/routes/` et `src/context/` : navigation, session, période sélectionnée et données courantes.
- `src/pages/`, `src/components/` et `src/hooks/` : écrans, éléments réutilisables et interactions.
- `src/services/api/` : appels HTTP, cookies/CSRF, chargement, normalisation et erreurs.
- `src/domain/` et `src/utils/money.js` : calculs de consultation et conversion DH/centimes.
- `src/styles/` et les styles des pages : thèmes, présentation et impression.

Les [routes API](../backend/routes/api.php), [apiService.js](src/services/api/apiService.js), [mutationDtos.js](src/services/mutationDtos.js) et [normalize.js](src/services/api/normalize.js) décrivent le contrat courant. Les identifiants sont des chaînes décimales canoniques ; les montants JSON sont des entiers en centimes. Les mutations comptables sont validées par le backend. Le registre chargé par l'interface fournit comptes, journaux et écritures ; les rapports exploitent ces données sans modifier les écritures validées.

La page « Suivi de TVA » présente un calcul indicatif et permet d'enregistrer, consulter et imprimer des récapitulatifs historiques immuables. La génération demande une confirmation explicite ; en cas de conflit ou de réponse incertaine, l'interface recharge les données ou demande de vérifier l'historique avant toute nouvelle tentative. Les récapitulatifs ne constituent pas des déclarations fiscales officielles.

## Vérifications disponibles

`npm run lint`, `npm test` et `npm run build` utilisent les scripts actuels du projet. Les tests Vitest se trouvent dans `src/` ; les scénarios Playwright dans [e2e/](e2e/), dont [tva-history.spec.js](e2e/tva-history.spec.js). Ce dernier intercepte ses appels API ; d'autres scénarios utilisent la pile de test isolée et peuvent écrire dans sa base. `npm run test:e2e` charge [playwright.config.js](playwright.config.js), qui vérifie la cible isolée lors de l'importation ; il n'utilise pas de `globalSetup`. La procédure et les précautions sont détaillées dans [docs/TESTING.md](../docs/TESTING.md). La présence de ces tests n'implique pas qu'ils aient été exécutés pour cette mise à jour documentaire.
