# KONTA — API Laravel

Backend Laravel/MySQL de KONTA V2. Suivre uniquement [la procédure isolée](../V2_ISOLATION.md) pour configurer, démarrer ou vérifier les environnements normal et test depuis le dossier actif commun. Le [README principal](../README.md) distingue le normal de l'isolé et décrit les données initiales.

## Organisation

- `routes/api.php` : routes d'authentification Sanctum et de comptabilité.
- `app/Http/Controllers/` : validation, autorisation, transactions et réponses JSON.
- `app/Models/` : Eloquent et relations.
- `app/Support/` : règles exactes, classification, intégrité, DTO/révisions et lectures cohérentes.
- `database/migrations/` : historique du schéma à conserver.
- `database/seeders/DatabaseSeeder.php` : point d'entrée volontairement sans réinitialisation des comptes existants.
- `tests/` : régressions API, contraintes et concurrence ; le TestCase vérifie la cible avant les traits de remise à zéro.

Pour VS Code/PHP Tools et les commandes backend, suivre [la configuration du conteneur existant](../V2_ISOLATION.md#php-et-vs-code). Garder la fenêtre Windows pour le projet complet et React.

## Runtime et vérification

Le graphe complet de `composer.lock` accepte PHP **>= 8.4.1 et < 8.7**. L'image utilise PHP 8.4 ; le runtime isolé vérifié en 4.2c-a est 8.4.28. Le PHP hôte 8.2.12 ne convient pas. Préserver les versions verrouillées.

SQLite en mémoire sert aux vérifications fonctionnelles compatibles. MySQL isolé sert aux contraintes/verrous spécifiques au moteur. Les variables héritées du conteneur peuvent prévaloir sur les valeurs par défaut de `phpunit.xml` : utiliser les [commandes ciblées explicites](../V2_ISOLATION.md#tests-optionnels-dans-le-même-dossier). Aucun test complet n'est nécessaire pour une correction documentaire.

Le Compose normal sert l’application sans preflight de test ni migration automatique ; le Compose optionnel conserve le preflight isolé. Garder l’Artisan protégé et les gardes de test : les commandes de base contre `konta_db` restent refusées sans le reçu exceptionnel INT-4 à usage unique, désormais consommé. Les dix migrations sont appliquées ; toute évolution future exige une nouvelle approbation. Ne pas utiliser `composer setup` pour démarrer l’application existante. Le runner historique `frontend/scripts/live-api-flow.mjs` n'est plus supporté et ne constitue pas une validation V2.

## Initialisation et contrat

`InitialLedger::seed()` crée **10 comptes, 5 journaux et zéro écriture fictive** à l'inscription ; voir la liste exacte dans le [README principal](../README.md). Les espaces existants ne sont pas réinitialisés. La fixture synthétique historique conserve ses huit comptes et son ancien schéma.

Les contrats actuels sont définis par [les routes](routes/api.php), les contrôleurs, [apiService.js](../frontend/src/services/api/apiService.js) et [mutationDtos.js](../frontend/src/services/mutationDtos.js). Identités, ordre des lignes et état définitif sont gérés côté serveur. Conserver les révisions, transactions et protections d'appartenance. La TVA reste un suivi indicatif, pas un dépôt fiscal officiel.
