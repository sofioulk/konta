# KONTA — API Laravel

Ce dossier contient l'API du mini-projet. Le lancement recommandé de la pile React + Laravel + MySQL est décrit dans le [README principal](../README.md).

## Organisation

- `routes/api.php` : routes d'authentification et de comptabilité.
- `app/Http/Controllers` : actions HTTP, validation et réponses JSON.
- `app/Models` : modèles Eloquent et relations.
- `app/Support/InitialLedger.php` : comptes et journaux initiaux d'un nouvel utilisateur.
- `database/migrations` : tables utilisateurs, sessions et comptabilité.
- `database/seeders/DatabaseSeeder.php` : ne modifie pas les comptes des utilisateurs existants ; les référentiels initiaux sont créés à l'inscription.
- `tests/Feature/AccountingApiTest.php` : règles API et isolation des utilisateurs, sur SQLite en mémoire.

## Vérification

Depuis la racine, avec Docker démarré :

```sh
docker compose exec -T backend php artisan migrate:status
docker compose exec -T backend php artisan route:list --path=api
docker compose exec -T backend php artisan test
node frontend/scripts/live-api-flow.mjs
```

Le dernier script vérifie les requêtes HTTP avec les cookies de session contre la vraie base MySQL. L'API n'a pas de données comptables fictives : chaque inscription reçoit seulement huit comptes et cinq journaux de référence, puis les écritures et instantanés sont créés par l'utilisateur.

Le calcul TVA est simplifié et indicatif. Ne pas utiliser cette application comme outil de dépôt fiscal officiel.
