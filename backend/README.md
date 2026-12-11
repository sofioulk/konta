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

Le Compose normal sert l’application sans preflight de test ni migration automatique ; le Compose optionnel conserve le preflight isolé. Garder l’Artisan protégé et les gardes de test : les commandes de migration et de remise à zéro contre `konta_db` restent refusées. L’exception temporaire INT-4 et son traitement de reçu ont été retirés après vérification des dix migrations et du schéma ; la préservation historique de toutes les valeurs avant/après reste non démontrée. Toute évolution future exige une [opération de maintenance séparément autorisée](../V2_ISOLATION.md#future-migration-de-la-base-originale). Ne pas utiliser `composer setup` pour démarrer l’application existante. Le runner historique `frontend/scripts/live-api-flow.mjs` n'est plus supporté et ne constitue pas une validation V2.

## Initialisation et contrat

L'installation des dépendances utilise `composer install` depuis le lockfile, dans le conteneur PHP prévu et après autorisation. `composer setup` reste un raccourci vers cette seule installation ; il ne copie pas `.env`, ne génère pas de clé et n'applique aucune migration. Les hooks habituels d'autoload et de découverte des packages restent actifs.

L'initialisation d'une nouvelle installation est une opération distincte : préparer ses fichiers d'environnement privés, générer une clé uniquement si elle n'en possède pas, puis préparer son schéma après vérification de la cible et autorisation des migrations. Le hook `post-root-package-install` de `composer create-project` copie seulement le modèle backend si `.env` est absent ; aucune clé ni migration n'est exécutée automatiquement à la création du projet. L'installation existante conserve sa clé, ses credentials et son schéma ; ne pas contourner les gardes pour initialiser une nouvelle cible.

`InitialLedger::seed()` crée **10 comptes, 5 journaux et zéro écriture fictive** à l'inscription ; voir la liste exacte dans le [README principal](../README.md). Les espaces existants ne sont pas réinitialisés. La fixture synthétique historique conserve ses huit comptes et son ancien schéma.

Les contrats actuels sont définis par [les routes](routes/api.php), les contrôleurs, [apiService.js](../frontend/src/services/api/apiService.js) et [mutationDtos.js](../frontend/src/services/mutationDtos.js). Identités, ordre des lignes et état définitif sont gérés côté serveur. Conserver les révisions, transactions et protections d'appartenance. La TVA reste un suivi indicatif, pas un dépôt fiscal officiel.

## Authentification et profil

L'inscription crée atomiquement un utilisateur avec dix comptes, cinq journaux et aucune écriture fictive. Les nouveaux mots de passe utilisent Argon2id, avec confirmation distincte et 15 à 128 caractères Unicode ; le login conserve la vérification bcrypt historique sans rehash automatique. Les noms sont validés côté Laravel (2 à 255 caractères, entreprise facultative jusqu'à 255) : les champs React n'imposent pas de limites HTML comptant différemment les caractères hors BMP. L'e-mail du profil reste en lecture seule.

Les requêtes protégées du client portent l'identité attendue ; `GET /api/user` reste réservé à la découverte de session. Les générations locales bloquent les réponses obsolètes et, après le CSRF, empêchent de démarrer une mutation d'authentification devenue obsolète. Un logout non confirmé ferme l'accès local et conserve seulement l'identifiant attendu dans sessionStorage jusqu'à reprise ou confirmation explicite du compte courant. La sérialisation et ces contrôles ont des rôles distincts et restent nécessaires. `HasApiTokens` est conservé pour les tests existants utilisant `Sanctum::actingAs()` ; aucun endpoint de gestion de tokens n'est ajouté. Le trait de notifications inutilisé a été retiré.
