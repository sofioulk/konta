# KONTA — API Laravel

Backend Laravel/MySQL de KONTA V2. Le [README principal](../README.md#première-installation-sur-un-nouvel-ordinateur) fournit les commandes d’installation et de démarrage. La [procédure isolée](../V2_ISOLATION.md) décrit les tests et les protections de l’installation de développement.

## Organisation

- `routes/api.php` : routes d'authentification Sanctum et de comptabilité.
- `app/Http/Controllers/` : validation, autorisation, transactions et réponses JSON.
- `app/Models/` : Eloquent et relations.
- `app/Support/` : règles exactes, classification, intégrité, DTO/révisions et lectures cohérentes.
- `database/migrations/` : historique du schéma à conserver.
- `database/seeders/DatabaseSeeder.php` : point d'entrée volontairement sans réinitialisation des comptes existants.
- `tests/` : régressions API, contraintes et concurrence ; le TestCase vérifie la cible avant les traits de remise à zéro.

Pour l'analyse PHP, conserver le workspace Windows avec Intelephense et suivre [la configuration PHP et VS Code](../V2_ISOLATION.md#php-et-vs-code). Les commandes de l'application, Composer et les tests restent dans les conteneurs prévus.

## Runtime et vérification

Le graphe complet de `composer.lock` accepte PHP **>= 8.4.1 et < 8.7**. L'image utilise PHP 8.4 ; le runtime isolé vérifié en 4.2c-a est 8.4.28. L'installation Windows de PHP 8.4 sert à la validation dans VS Code ; l'ancien PHP 8.2.12 reste incompatible avec le projet. Préserver les versions verrouillées jusqu'à une mise à jour séparément autorisée.

SQLite en mémoire sert aux vérifications fonctionnelles compatibles. MySQL isolé sert aux contraintes/verrous spécifiques au moteur. Les variables héritées du conteneur peuvent prévaloir sur les valeurs par défaut de `phpunit.xml` : utiliser les [commandes ciblées explicites](../V2_ISOLATION.md#tests-optionnels-dans-le-même-dossier). Aucun test complet n'est nécessaire pour une correction documentaire.

Le Compose normal sert l’application sans preflight de test ni migration automatique ; le Compose optionnel conserve le preflight isolé. Garder l’Artisan protégé et les gardes de test : les commandes de migration et de remise à zéro contre `konta_db` restent refusées. L’exception temporaire INT-4 et son traitement de reçu ont été retirés après vérification des dix migrations et du schéma ; la préservation historique de toutes les valeurs avant/après reste non démontrée. Toute évolution future exige une [opération de maintenance séparément autorisée](../V2_ISOLATION.md#future-migration-de-la-base-originale). Ne pas utiliser `composer setup` pour démarrer l’application existante. Le runner historique `frontend/scripts/live-api-flow.mjs` n'est plus supporté et ne constitue pas une validation V2.

## Initialisation et contrat

L'installation des dépendances utilise `composer install` depuis le lockfile, dans le conteneur PHP prévu et après autorisation. `composer setup` reste un raccourci vers cette seule installation ; il ne copie pas `.env`, ne génère pas de clé et n'applique aucune migration. Les hooks habituels d'autoload et de découverte des packages restent actifs.

L’initialisation explicite utilise `php artisan app:install konta_db` dans le service backend, après installation des dépendances et disponibilité de MySQL. Le nom fourni doit correspondre exactement à la configuration et à la connexion réelle ; le principal doit être l’utilisateur applicatif et la base doit être entièrement vide. La commande conserve toute clé configurée, génère seulement une clé absente dans un nouveau fichier d’environnement prévu à cet effet, puis appelle le migrateur Laravel standard. Elle refuse une base existante ou partiellement préparée ; elle ne sert ni à mettre à jour ni à réparer une installation. Voir les [commandes complètes](../README.md#première-installation-sur-un-nouvel-ordinateur).

Le hook `post-root-package-install` de `composer create-project` copie seulement le modèle backend si `.env` est absent ; aucun hook Composer ni démarrage de conteneur ne génère de clé ou n’applique de migration. Les commandes Artisan d’information, d’aide et `migrate:status` restent utilisables. Les écritures ordinaires, y compris les commandes imbriquées, gardent la vérification du serveur de test et les refus d’overrides. L’installateur utilise directement le service de migration Laravel après sa vérification de base neuve, sans désactiver la garde des commandes.

`InitialLedger::seed()` crée **10 comptes, 5 journaux et zéro écriture fictive** à l'inscription ; voir la liste exacte dans le [README principal](../README.md). Les espaces existants ne sont pas réinitialisés. La fixture synthétique historique conserve ses huit comptes et son ancien schéma.

Les contrats actuels sont définis par [les routes](routes/api.php), les contrôleurs, [apiService.js](../frontend/src/services/api/apiService.js) et [mutationDtos.js](../frontend/src/services/mutationDtos.js). Identités, ordre des lignes et état définitif sont gérés côté serveur. Conserver les révisions, transactions et protections d'appartenance. La TVA reste un suivi indicatif, pas un dépôt fiscal officiel.

Les mutations de comptes et d’écritures refusent les champs inconnus. Une mise à jour de compte sans changement vérifie aussi la classification enregistrée, sans réparation silencieuse. Les identifiants des réponses JSON sont des chaînes décimales canoniques jusqu’à `9223372036854775807` ; les montants restent des entiers exacts en centimes jusqu’à `9007199254740991`. Les conflits comptables gardent leur message précis ; les réponses d’exception API n’exposent pas de diagnostics, même en mode debug. Les validations françaises se vérifient avec `APP_LOCALE=fr` et `APP_FALLBACK_LOCALE=fr`, comme dans le Compose normal (l’environnement hérité peut prévaloir dans l’isolé).

L’historique TVA reste immuable et limité au propriétaire connecté, avec vérification côté client de l’identité reçue. L’écran affiche les deux dates réellement stockées, y compris les périodes historiques de plusieurs mois, et conserve les montants signés. La génération React reste désactivée jusqu’à la phase dédiée.

## Authentification et profil

L'inscription crée atomiquement un utilisateur avec dix comptes, cinq journaux et aucune écriture fictive. Les nouveaux mots de passe utilisent Argon2id, avec confirmation distincte et 15 à 128 caractères Unicode ; le login conserve la vérification bcrypt historique sans rehash automatique. Les noms sont validés côté Laravel (2 à 255 caractères, entreprise facultative jusqu'à 255) : les champs React n'imposent pas de limites HTML comptant différemment les caractères hors BMP. L'e-mail du profil reste en lecture seule.

Les requêtes protégées du client portent l'identité attendue ; `GET /api/user` reste réservé à la découverte de session. Les générations locales bloquent les réponses obsolètes et, après le CSRF, empêchent de démarrer une mutation d'authentification devenue obsolète. Un logout non confirmé ferme l'accès local et conserve seulement l'identifiant attendu dans sessionStorage jusqu'à reprise ou confirmation explicite du compte courant. La sérialisation et ces contrôles ont des rôles distincts et restent nécessaires. `HasApiTokens` est conservé pour les tests existants utilisant `Sanctum::actingAs()` ; aucun endpoint de gestion de tokens n'est ajouté. Le trait de notifications inutilisé a été retiré.
