# KONTA — API Laravel

Le backend Laravel de KONTA expose l'API comptable, authentifie les utilisateurs avec Sanctum et conserve les données dans MySQL. Il applique les validations, l'appartenance des données, les transactions et les règles d'intégrité. Les commandes d'installation et de démarrage figurent dans le [README principal](../README.md) ; les vérifications isolées sont décrites dans [docs/TESTING.md](../docs/TESTING.md).

## Organisation et API

- [routes/api.php](routes/api.php) définit l'authentification, le profil, les comptes, les journaux, le registre, les écritures et les récapitulatifs de TVA.
- `app/Http/Controllers/` traite les requêtes et réponses JSON ; `app/Models/` définit les modèles et leurs relations.
- `app/Support/` porte les règles comptables, la classification, l'intégrité et les lectures cohérentes.
- `database/migrations/` conserve l'historique du schéma ; `tests/` contient les vérifications unitaires et fonctionnelles.

Les routes protégées exigent la session Sanctum et vérifient l'utilisateur attendu. L'inscription crée atomiquement un utilisateur, **10 comptes**, **5 journaux** et aucune écriture fictive. Le profil permet de modifier le nom et l'entreprise ; l'adresse e-mail reste en lecture seule.

Les écritures sont enregistrées comme brouillons, puis validées après contrôle des lignes et de l'équilibre débit/crédit. Une écriture validée ne se modifie pas directement : sa correction passe par une contrepassation liée. Les révisions `If-Match` protègent les modifications concurrentes des brouillons. Le serveur attribue les propriétaires, identifiants, ordres de lignes et numéros définitifs. Les identifiants JSON sont des chaînes décimales canoniques et les montants des entiers exacts en centimes.

La TVA est un **suivi indicatif**. L'API calcule les composantes à partir des écritures comptabilisées et enregistre des instantanés historiques immuables, limités à leur propriétaire. La page React permet actuellement de confirmer, enregistrer, consulter et imprimer ces récapitulatifs ; KONTA ne génère pas de déclaration fiscale officielle.

## Installation et protection des données

L'image Docker exécute PHP 8.4 ; [composer.json](composer.json) demande PHP `>=8.4.1 <8.7`. Installer les dépendances depuis `composer.lock` avec `composer install`, dans le conteneur prévu. Le script `composer setup` n'initialise ni la clé ni la base ; il ne remplace pas la [procédure de première installation](../README.md#première-installation-sur-un-nouvel-ordinateur).

Sur une **base neuve entièrement vide**, `php artisan app:install konta_db` vérifie la connexion, le principal et le nom de la base, conserve une clé existante ou génère la clé manquante, puis applique les migrations existantes. La commande refuse toute base déjà préparée, même partiellement. Le démarrage normal ne lance ni migration, ni seed, ni installation automatique.

Les commandes Artisan d'information, dont `migrate:status`, restent disponibles. Les migrations, seeds, wipes et rollbacks ordinaires contre `konta_db` sont refusés par les gardes ; ne pas les contourner. Une évolution d'une base existante requiert une sauvegarde restaurable, une vérification de cible et une opération de maintenance explicitement autorisée. MySQL peut valider implicitement des modifications DDL : après un échec, inspecter la base avant toute reprise. Ne jamais supprimer un volume ou réinitialiser des données pour contourner un refus.

Les tests compatibles utilisent SQLite en mémoire ; les tests nécessitant les contraintes ou verrous MySQL utilisent uniquement la base isolée vérifiée. Les variables héritées d'un conteneur peuvent prévaloir sur `phpunit.xml` : utiliser les commandes explicites et les gardes de [docs/TESTING.md](../docs/TESTING.md). Aucune exécution de test n'est affirmée par cette documentation.
