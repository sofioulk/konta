# KONTA — frontend React

Interface française React/JavaScript/Vite, React Router, Tailwind CSS et Framer Motion. Les composants `.js` peuvent contenir du JSX, pris en charge par `vite.config.js`. `jsconfig.json` fournit l'alias `@/` et les contrats sont décrits en JSDoc.

## Démarrage et configuration

Suivre [la procédure de référence](../V2_ISOLATION.md). L'application normale utilise `http://localhost:5173` et `http://localhost:8000` ; les tests optionnels utilisent `http://127.0.0.1:15173` et `http://127.0.0.1:18000`, même si les sources partagent un dossier. Les volumes et réseaux restent distincts. Le démarrage utilise les dépendances existantes, sans npm install.

`.env.example` décrit le développement normal : `VITE_API_URL` est l'origine de l'API sans `/api`. `VITE_COMPANY_NAME` alimente `configuration.entreprise` pour préserver le contrat exporté existant ; aucun écran ne consomme actuellement cette valeur. Les variables `VITE_*` sont publiques : aucun secret. Un autre port choisi automatiquement ou le mélange localhost/127.0.0.1 peut ne plus correspondre à CORS/Sanctum ; conserver les origines explicites de la procédure.

Les commandes npm existantes (`dev`, `lint`, `test`, `build`, `preview`, `format`) sont définies dans `package.json`. Leur présence ne demande ni installation, ni formatage, ni exécution automatique. Docker utilise Node 22 ; les vérifications navigateur locales nécessitent des dépendances déjà installées compatibles et Microsoft Edge.

## Architecture et contrat actuel

- `routes/`, `context/` : navigation, session, période et jeu de données courant.
- `components/`, `hooks/` : interface, interactions et rapports dérivés.
- `domain/` : calculs de consultation ; `test/fixtures/` : données fictives des tests.
- `services/api/` : normalisation, chargement cohérent, cookies/CSRF, erreurs et requêtes.
- `utils/money.js` : conversion DH/centimes ; `styles/` : thèmes et impression.

Laravel est la source des données. Voir [le backend](../backend/README.md), [les routes](../backend/routes/api.php), [apiService.js](src/services/api/apiService.js), [mutationDtos.js](src/services/mutationDtos.js), [normalize.js](src/services/api/normalize.js) et [les types](src/types/index.js).

Les identifiants sont des chaînes décimales canoniques ; les montants sont des entiers JSON en centimes. Le type d'un compte est dérivé côté serveur. Le profil expose `id`, `nom`, `email`, `nomEntreprise` ; PATCH modifie le nom et l'entreprise, pas l'email. L'inscription transmet une confirmation indépendante ; GET `/api/user` restaure la session au rechargement.

GET `/api/registre` fournit ensemble comptes, journaux et écritures/lignes au contexte. Le contrat actuel ne demande ni pagination des rapports ni alias Eloquent de remplacement. PUT/DELETE d'un brouillon et POST de validation transmettent la révision revue dans `If-Match`. Une contrepassation est un brouillon lié dont seules les métadonnées sont éditables. Le serveur attribue propriétaires, identifiants, ordre des lignes et numéros définitifs. La génération TVA compare les deux composantes attendues avant sauvegarde ; les instantanés historiques sont immuables.

La page TVA utilise les rapports existants pour présenter un mois civil complet, puis demande une confirmation explicite de la période et des composantes signées. Le verrou des mutations comptables est partagé avec la génération. Un conflit `TVA_PREVIEW_CHANGED` recharge le registre et demande une nouvelle confirmation, sans renvoi automatique. Une réponse incertaine bloque la génération, y compris après navigation ou rechargement, jusqu’à actualisation et examen explicite de l’historique. Un simple marqueur `sessionStorage` propre au propriétaire suit une génération en attente, sans montants ni secrets. Il n’existe pas de clé d’idempotence serveur : deux générations délibérées du même mois restent permises.

L’historique indique son chargement, son indisponibilité ou son absence d’actualisation. La consultation et l’impression native utilisent uniquement l’instantané enregistré (période complète historique, montants signés, date, MAD), indépendamment du mois sélectionné et du registre actuel. Les informations sont indicatives et ne constituent pas une déclaration fiscale officielle. `e2e-live/tva-history.spec.js` couvre ce parcours avec des API interceptées, sans écritures en base ; les tests backend TVA vérifient séparément le calcul autoritaire, les contraintes et la concurrence dans l’environnement isolé.

Conserver propriétaire attendu, générations de session et récupération explicite après conflit. Une mutation incertaine n'est pas rejouée automatiquement. Cette documentation ne change aucun comportement.

## Vérifications actuelles et archives

Utiliser les [commandes ciblées gardées](../V2_ISOLATION.md#verifications-ciblees). `playwright.live.config.js` utilise la pile isolée et la garde de cible ; il ne crée pas à lui seul un environnement sûr. Sa présence ne prouve pas que tous les anciens scénarios sont adaptés ou ont été exécutés.

`npm run test:e2e` utilise `playwright.config.js`, dont le globalSetup refuse actuellement les anciens tests mock. Ne pas le présenter comme une suite navigateur V2 opérationnelle. Conserver `scripts/verify-mock-mode.mjs`, `scripts/live-test-safety.mjs` et sa régression.

`scripts/live-api-flow.mjs` est un **runner historique non supporté** : huit comptes attendus et ancien contrat d'écritures/TVA. Il reste conservé sans réécriture jusqu'à comparaison finale de sa couverture avec les scénarios actuels. Aucun remplacement complet de cette couverture n'est attesté ici. Les anciennes observations de versions/captures/tests ne sont pas des résultats courants.
