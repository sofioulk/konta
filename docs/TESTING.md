# Tests et environnement isolé de KONTA

Cette procédure décrit les vérifications disponibles. Elle n'atteste aucun résultat d'exécution. Les tests qui écrivent en base ne doivent être lancés qu'avec une cible isolée explicitement autorisée et vérifiée. Pour installer ou démarrer l'application normale, voir le [README principal](../README.md).

## Environnements et prérequis

| Ressource | Application normale | Tests isolés |
|---|---|---|
| Compose / projet | `compose.yaml` / `konta` | `compose.v2.yaml` / `konta-phase3-test` |
| API / interface | `localhost:8000` / `localhost:5173` | `127.0.0.1:18000` / `127.0.0.1:15173` |
| Base / volume MySQL | `konta_db` / `konta_mysql_data` | `konta_phase3_test` / `konta-phase3-test_mysql_data` |
| Fichier privé Compose | `.env` | `.env.v2` |

Les deux piles peuvent monter les mêmes sources, mais leurs bases, volumes de dépendances et réseaux sont distincts. Les identifiants techniques ci-dessus, le namespace `Konta\V2` et les variables `KONTA_TEST_*` font partie des gardes et ne doivent pas être renommés. Les services locaux sont liés à l'interface de bouclage ; MySQL n'est pas publié.

Prérequis : Docker Compose, dépendances backend installées depuis `composer.lock`, dépendances frontend installées depuis `package-lock.json`, ainsi qu'une pile de test préparée séparément avec ses propres volumes, clé et identifiants. Le fichier privé `.env.v2` fournit notamment `KONTA_TEST_DB_PASSWORD`, `KONTA_TEST_ROOT_PASSWORD`, `KONTA_TEST_APP_KEY` et l'UUID MySQL attendu `KONTA_TEST_MYSQL_UUID`. Ne pas y recopier les secrets de l'application normale. Si la pile isolée n'existe pas ou si son identité n'est pas confirmée, ne pas lancer de test écrivant en base.

Le backend normal utilise le cache de configuration `bootstrap/cache/config-normal.php` et l'isolé `bootstrap/cache/config-isolated.php`. Les gardes refusent une configuration de test mise en cache ; ne pas pointer une commande vers le cache de l'autre pile. `optimize:clear` peut toucher d'autres caches et n'est pas une préparation de test sûre. Le backend isolé écrit ses journaux applicatifs sur `stderr`.

## Vérifications ciblées

Les commandes suivantes, depuis la racine du dépôt, inspectent la pile de test sans afficher les secrets résolus :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test config --services
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test ps -a
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
```

Le preflight est implémenté par [v2-preflight.php](../backend/scripts/v2-preflight.php) et [IsolatedDatabaseGuard.php](../backend/scripts/IsolatedDatabaseGuard.php) ; le démarrage isolé appelle [v2-backend-start.sh](../backend/scripts/v2-backend-start.sh). Ils vérifient la cible avant de servir l'API. Un refus doit être analysé, jamais contourné. Ne pas utiliser `docker compose config` sans `--services` dans une sortie partagée : la configuration résolue peut exposer des secrets.

Si la pile isolée existe déjà et que son conteneur MySQL et son volume ont été vérifiés, ses seuls serveurs peuvent être démarrés ainsi :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test up -d --no-deps --no-build --pull never backend frontend
```

Ce démarrage n'installe aucune dépendance et n'applique aucune migration. La préparation initiale du schéma isolé est une opération distincte ; ne pas la confondre avec le démarrage ni l'effectuer sur une base protégée.

Pour une vérification backend compatible avec SQLite **en mémoire**, après confirmation de l'identité du conteneur isolé :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL= -e SESSION_DRIVER=array -e CACHE_STORE=array -e KONTA_TEST_SQLITE_MEMORY=1 konta-phase3-test-backend-1 php vendor/bin/phpunit --filter IsolatedArtisanCommandGuardTest --no-progress
```

Pour des tests HTTP qui attendent explicitement `http://localhost:5173`, ajouter `-e SANCTUM_STATEFUL_DOMAINS=localhost:5173,localhost:8000` à cette commande SQLite ; ne pas modifier CORS/Sanctum de l'application normale pour ces tests. Les tests MySQL exigent `konta_phase3_test`, `KONTA_TEST_DB_WRITE=isolated`, le projet et l'UUID MySQL attendus. PHPUnit vérifie la cible avant `RefreshDatabase`. Ne pas lancer une suite complète contre une base non confirmée.

Dans `frontend/`, `npm run lint`, `npm test` et `npm run build` sont disponibles pour les vérifications statiques, unitaires et de compilation. Les scénarios Playwright résident dans [frontend/e2e/](../frontend/e2e/). Leur [configuration](../frontend/playwright.config.js) appelle [live-test-safety.mjs](../frontend/scripts/live-test-safety.mjs) **au chargement**, sans `globalSetup`. Certains scénarios créent des données : l'interception API d'un scénario ne dispense pas de la garde de configuration.

Avant tout test navigateur autorisé, définir explicitement les cibles depuis la racine du dépôt (exemple PowerShell portable) :

```powershell
$env:KONTA_LIVE_TEST_WRITE = 'isolated'
$env:KONTA_TEST_BACKEND_CONTAINER = 'konta-phase3-test-backend-1'
$env:KONTA_TEST_FRONTEND_CONTAINER = 'konta-phase3-test-frontend-1'
$env:KONTA_TEST_MYSQL_CONTAINER = 'konta-phase3-test-mysql-1'
$env:KONTA_TEST_DATABASE = 'konta_phase3_test'
$env:KONTA_NORMAL_SOURCE_ROOT = (Get-Location).Path
$env:API_URL = 'http://127.0.0.1:18000'
$env:FRONTEND_URL = 'http://127.0.0.1:15173'
Set-Location frontend
npm run test:e2e -- e2e/tva-history.spec.js
```

Cet exemple cible un scénario Playwright dont les appels API sont interceptés ; la garde exige néanmoins les conteneurs normaux et isolés attendus, les montages de sources, volumes, réseaux, ports, utilisateurs, base et origine réellement servie. Elle refuse les ports normaux et une configuration Laravel mise en cache. Le canal navigateur configuré est Microsoft Edge ; il doit être disponible si ce scénario est exécuté. Revenir à la racine avec `Set-Location ..` après la commande.

## Protection MySQL

Ne jamais utiliser `down -v`, `db:wipe`, une remise à zéro ou un remplacement de volume pour préparer les tests. Les commandes d'écriture Artisan contre `konta_db` sont refusées ; `app:install` n'accepte qu'une base neuve entièrement vide et vérifiée. Les bases de fixture protégées ne sont pas des cibles de test ordinaires. Après un échec de migration, arrêter et examiner le schéma et le registre : une opération DDL MySQL peut être déjà validée. Toute migration d'une base existante exige une sauvegarde restaurable et une maintenance distincte, explicitement autorisée.

Les variables d'initialisation MySQL ne changent pas les comptes d'un volume existant. Préserver les fichiers `.env`, les clés `APP_KEY`, les volumes et les lockfiles ; ne pas publier les sorties contenant des secrets.
