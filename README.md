# KONTA V2

Application universitaire de comptabilité simplifiée : React/Vite, Laravel, MySQL et Docker. Montants en centimes entiers ; TVA indicative, sans déclaration fiscale officielle.

## Environnement actuel

Ce checkout est `C:\Users\thinkpad\konta-phase3-test`, branche `konta-v2`. **[V2_ISOLATION.md](V2_ISOLATION.md) est la procédure de référence unique pour configurer, démarrer et vérifier cet environnement.** Les identités techniques « phase3 » restent actives.

| | V2 isolé utilisé ici | Original à préserver |
|---|---|---|
| Compose / projet | `compose.v2.yaml` / `konta-phase3-test` | `compose.yaml` / `konta` |
| Interface / API | `http://127.0.0.1:15173` / `http://127.0.0.1:18000` | Ports 5173 / 8000 |
| Base | `konta_phase3_test`, serveur et volume distincts | `konta_db` |

Ne pas lancer le Compose normal depuis ce checkout : son démarrage prévoit des migrations vers la cible normale, refusées par l'Artisan protégé actuel. Ne pas modifier l'original `C:\Users\thinkpad\konta`, ses volumes ou fichiers privés. Ne pas exécuter `composer setup` ici : ce script génère notamment une clé et lance une migration.

Prérequis : Docker Desktop avec Compose. Le graphe verrouillé complet exige **PHP >= 8.4.1 et < 8.7**, avec les extensions requises ; l'image utilise PHP 8.4. Le PHP Windows observé en 4.2c-a est 8.2.12 et ne convient pas au backend. Utiliser PHP/Composer dans le conteneur isolé, avec `backend/composer.lock`.

Le Compose normal exige désormais `KONTA_MYSQL_PASSWORD` et `KONTA_MYSQL_ROOT_PASSWORD` dans un `.env` racine privé (modèle vide : [.env.example](.env.example)). Modifier ces variables ne change pas les comptes MySQL existants. Voir la [procédure de rotation, soumise à autorisation](V2_ISOLATION.md#rotation-des-identifiants-mysql--autorisation-requise) avant toute remise en service normale. La pile isolée conserve `.env.v2` et ses variables distinctes.

## Données initiales et repères

Une inscription crée **10 comptes** : 1111, 1117, 3421, 3455, 4411, 4455, 5141, 5161, 6111, 7111 ; **5 journaux** : AC, BQ, CA, OD, VE ; **aucune écriture fictive ni aucun solde initial**. Aucun rétablissement automatique des comptes supprimés. La fixture historique synthétique garde volontairement ses huit comptes.

- [Backend](backend/README.md) : API et persistance.
- [Frontend](frontend/README.md) : interface et contrats actuels.
- [Procédure isolée](V2_ISOLATION.md) : démarrage, contrôle de cible et vérifications ciblées SQLite/MySQL/navigateur.

Les audits sont des constats datés, pas des résultats de tests après chaque changement. `frontend/scripts/live-api-flow.mjs` est historique et non supporté pour V2 ; il est conservé jusqu'à vérification finale de sa couverture de remplacement. Ne pas l'utiliser comme validation actuelle.
