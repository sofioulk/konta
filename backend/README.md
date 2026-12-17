# KONTA — API Laravel

Le backend expose l'API comptable, authentifie les utilisateurs avec Sanctum et conserve les données dans MySQL. Il contrôle les validations, l'appartenance des données, les transactions et l'intégrité comptable.

## Organisation

- [routes/api.php](routes/api.php) : authentification, profil, comptes, journaux, registre, écritures et récapitulatifs de TVA.
- `app/Http/Controllers/` : traitement des opérations et réponses JSON.
- `app/Http/Requests/` : validation de l'authentification, du profil et des récapitulatifs de TVA.
- `app/Http/Middleware/` : vérification de l'utilisateur attendu.
- `app/Models/` : modèles et relations.
- `app/Support/` : règles comptables, classification, intégrité et lectures cohérentes.
- `database/migrations/` : historique du schéma ; `tests/` : tests unitaires et fonctionnels.

Les validations liées à l'état comptable restent dans les transactions, après les vérifications de propriété et les verrous nécessaires.

## Comportement de l'API

Les routes protégées exigent une session Sanctum et vérifient l'utilisateur attendu. L'inscription crée atomiquement un utilisateur, 10 comptes et 5 journaux. Le profil permet de modifier le nom et l'entreprise ; l'adresse e-mail reste en lecture seule.

Les écritures sont enregistrées comme brouillons, puis validées après contrôle des lignes et de l'équilibre débit/crédit. Une écriture validée se corrige par une contrepassation liée. Les révisions `If-Match` protègent les modifications concurrentes des brouillons. Le serveur attribue les propriétaires, identifiants, ordres de lignes et numéros définitifs. Les identifiants JSON sont des chaînes décimales canoniques et les montants des entiers exacts en centimes.

Le suivi de TVA utilise les écritures comptabilisées et conserve des récapitulatifs historiques immuables, propres à chaque utilisateur. Il ne produit aucune déclaration fiscale officielle.

## Installation et tests

Suivre le [guide d'installation](../docs/INSTALLATION.md) et le [guide des tests isolés](../docs/TESTING.md). L'image utilise PHP 8.4 ; [composer.json](composer.json) exige PHP `>=8.4.1 <8.7`. Installer les dépendances avec `composer install` depuis le lockfile, dans le conteneur prévu.

Sur une base neuve entièrement vide, `php artisan app:install konta_db` vérifie la cible, conserve ou génère la clé puis applique les migrations existantes. Le démarrage normal ne lance aucune installation, migration ou génération de clé. Une évolution d'une base existante exige une sauvegarde restaurable et une maintenance distincte.

Les gardes Artisan et PHPUnit refusent les opérations destructives contre la base normale. Ne jamais contourner un refus ni supprimer un volume pour résoudre un problème.
