# Tests et environnement isolé de KONTA

[README](../README.md) · [Installation](INSTALLATION.md)

Cette procédure décrit les commandes et les protections, sans attester une exécution. Les tests qui écrivent en base exigent une cible isolée autorisée et vérifiée. Les suites backend recréent le schéma de test et utilisent des données synthétiques : réserver leur base à une seule exécution, sans navigateur ni autre client concurrent.

## Environnements et prérequis

| Ressource | Application normale | Tests isolés |
|---|---|---|
| Compose / projet | `compose.yaml` / `konta` | `compose.isolated.yaml` / `konta-phase3-test` |
| Backend | `konta-backend-1` | `konta-phase3-test-backend-1` |
| MySQL | `konta-mysql-1` | `konta-phase3-test-mysql-1` |
| API / interface | `localhost:8000` / `localhost:5173` | `127.0.0.1:18000` / `127.0.0.1:15173` |
| Base / volume MySQL | `konta_db` / `konta_mysql_data` | `konta_phase3_test` / `konta-phase3-test_mysql_data` |
| Volume vendor | `konta_backend_vendor` | `konta-phase3-test_backend_vendor` |
| Réseau | `konta_default` | `konta-phase3-test_test_only` |
| Fichier privé Compose | `.env` | `.env.v2` |

Utiliser PHP et Composer dans le conteneur prévu, avec les dépendances déjà installées depuis `backend/composer.lock`. Le PHP hôte peut être incompatible. La pile isolée doit avoir été préparée séparément, avec son propre volume MySQL, sa clé et ses identifiants. `.env.v2` fournit notamment `KONTA_TEST_DB_PASSWORD`, `KONTA_TEST_ROOT_PASSWORD`, `KONTA_TEST_APP_KEY` et l'UUID attendu `KONTA_TEST_MYSQL_UUID`. Ne jamais y recopier les secrets de l'application normale ni remplacer une clé existante.

Le modèle [.env.isolated.example](../.env.isolated.example) énumère les variables privées nécessaires. Les sources peuvent être communes, mais pas les bases, réseaux ou volumes vendor. Les noms techniques ci-dessus, le namespace `Konta\V2` et les variables `KONTA_TEST_*` font partie des gardes : ne pas les renommer. Préparer une pile absente avec la section suivante ; arrêter avant tout test si son identité ne peut pas être confirmée.

## Préparer une nouvelle pile de test

Cette préparation concerne uniquement un nouvel environnement isolé, après l'installation normale. Ne pas la réutiliser pour réinitialiser une pile existante.

1. Copier `.env.isolated.example` dans `.env.v2`, sans écraser un fichier existant. Choisir deux mots de passe distincts de ceux de l'application normale. Générer une nouvelle clé avec la commande suivante, puis conserver sa sortie uniquement dans `KONTA_TEST_APP_KEY`. L'option `--show` ne remplace pas la clé normale.

```powershell
if (!(Test-Path .env.v2)) { Copy-Item .env.isolated.example .env.v2 }
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps backend php artisan key:generate --show
```

2. Construire l'image et installer les dépendances isolées depuis le lockfile, puis démarrer seulement MySQL. Ces commandes utilisent les volumes propres au projet de test.

```powershell
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test build backend
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test run --rm --no-deps backend composer install --no-scripts --no-plugins --no-interaction --prefer-dist
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test run --rm --no-deps frontend npm ci
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test up -d mysql
```

3. Inspecter les montages, le réseau et l'absence de port MySQL publié comme indiqué ci-dessous. Une fois MySQL prêt, relever son identité et les droits de son utilisateur par cette lecture seule. Si la connexion n'est pas encore disponible, attendre son démarrage avant de réessayer.

```powershell
docker inspect --format '{{.Name}} {{json .Config.Labels}} {{json .Mounts}} {{json .NetworkSettings.Networks}} {{json .NetworkSettings.Ports}}' konta-mysql-1 konta-phase3-test-mysql-1

@'
<?php
$pdo = new PDO('mysql:host='.getenv('DB_HOST').';port='.getenv('DB_PORT').';dbname='.getenv('DB_DATABASE'), getenv('DB_USERNAME'), getenv('DB_PASSWORD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
echo json_encode($pdo->query('SELECT @@server_uuid AS uuid, DATABASE() AS db, CURRENT_USER() AS principal')->fetch(PDO::FETCH_ASSOC)), PHP_EOL;
echo json_encode($pdo->query('SHOW GRANTS FOR CURRENT_USER()')->fetchAll(PDO::FETCH_COLUMN)), PHP_EOL;
'@ | docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test run --rm -T --no-deps backend php
if ($LASTEXITCODE -ne 0) { throw 'Identité isolée non vérifiée.' }
```

Confirmer `konta_phase3_test`, le principal `konta_phase3`, les seuls droits sur cette base et un UUID distinct du serveur normal. Inscrire cet UUID dans `KONTA_TEST_MYSQL_UUID` uniquement après ces vérifications. Pour une pile existante, conserver son UUID attendu ; un changement inattendu impose l'arrêt.

4. Finaliser la découverte des paquets et démarrer les services HTTP. La découverte n'applique aucune migration. Les tests backend initialiseront eux-mêmes le schéma isolé après le preflight ; exécuter la suite MySQL avant les scénarios navigateur sur une base neuve.

```powershell
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test run --rm --no-deps backend php artisan package:discover
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test up -d --no-deps backend frontend
```

Reprendre ensuite les vérifications ci-dessous. Aucune suppression de volume, migration manuelle ou copie de données normales n'est nécessaire.

## Vérifier l'isolation avant les tests

Toutes les commandes backend suivantes partent de la racine du dépôt, dans PowerShell. Ne pas afficher `docker compose config` sans `--services`, ni un `docker inspect` complet : leurs sorties peuvent contenir des secrets.

```powershell
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test config --services
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test ps -a
docker inspect --format '{{.Name}} {{json .Config.Labels}}' konta-backend-1 konta-mysql-1 konta-phase3-test-backend-1 konta-phase3-test-mysql-1
docker inspect --format '{{.Name}} {{json .Mounts}} {{json .NetworkSettings.Networks}} {{json .NetworkSettings.Ports}}' konta-backend-1 konta-mysql-1 konta-phase3-test-backend-1 konta-phase3-test-mysql-1
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
if ($LASTEXITCODE -ne 0) { throw 'Isolation refusée : arrêter les tests.' }
```

Comparer projets, services, montages de sources, volumes et réseaux au tableau. MySQL ne doit pas être publié sur l'hôte ; les services HTTP doivent rester sur les adresses de bouclage indiquées. Confirmer que le serveur normal et l'isolé ont des UUID distincts, et que le principal `konta_phase3` dispose seulement de privilèges sur `konta_phase3_test` (plus `USAGE` global), au moyen de lectures seules. Ne pas utiliser le compte root pour les tests. Ne pas accepter une nouvelle valeur d'UUID simplement parce qu'un preflight échoue.

Le [preflight](../backend/scripts/v2-preflight.php) appelle [IsolatedDatabaseGuard](../backend/scripts/IsolatedDatabaseGuard.php). La garde contrôle l'UUID attendu, la base réellement connectée, le principal, l'hôte `mysql:3306`, les sessions et le cache. Elle refuse `DB_URL`, un socket alternatif et une configuration mise en cache. Les chemins sont distincts : `bootstrap/cache/config-normal.php` pour l'application et `bootstrap/cache/config-isolated.php` pour les tests. Ne pas lancer `optimize:clear` ni supprimer un cache pour contourner un refus ; inspecter sa cause.

Pour lire l'identité et les droits de la connexion isolée, sans afficher de mot de passe :

```powershell
@'
<?php
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require 'scripts/IsolatedDatabaseGuard.php';
Konta\V2\IsolatedDatabaseGuard::assertSafe($app, false);
$pdo = $app->make('db')->connection()->getPdo();
echo json_encode($pdo->query('SELECT @@server_uuid AS uuid, DATABASE() AS db, CURRENT_USER() AS principal')->fetch(PDO::FETCH_ASSOC)), PHP_EOL;
echo json_encode($pdo->query('SHOW GRANTS FOR CURRENT_USER()')->fetchAll(PDO::FETCH_COLUMN)), PHP_EOL;
'@ | docker exec -i konta-phase3-test-backend-1 php
if ($LASTEXITCODE -ne 0) { throw 'Identité isolée non vérifiée.' }
```

Pour comparer avec l'identité normale, cette lecture PDO ne démarre ni test ni application Laravel et n'écrit aucune donnée :

```powershell
@'
<?php
$pdo = new PDO('mysql:host='.getenv('DB_HOST').';port='.getenv('DB_PORT').';dbname='.getenv('DB_DATABASE'), getenv('DB_USERNAME'), getenv('DB_PASSWORD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$identity = $pdo->query('SELECT @@server_uuid AS uuid, DATABASE() AS db, CURRENT_USER() AS principal')->fetch(PDO::FETCH_ASSOC);
if ($identity['db'] !== 'konta_db') { throw new RuntimeException('Cible normale inattendue.'); }
echo json_encode($identity), PHP_EOL;
'@ | docker exec -i konta-backend-1 php
if ($LASTEXITCODE -ne 0) { throw 'Identité normale non vérifiée.' }
```

Si les UUID affichés sont identiques, si les droits dépassent la seule base de test, ou si une identité diffère des valeurs attendues, arrêter. Ces commandes ne préparent ni ne modifient le schéma.

Si les serveurs isolés doivent être redémarrés, après vérification de leurs identités et d'un MySQL déjà disponible :

```powershell
docker compose --env-file .env.v2 -f compose.isolated.yaml -p konta-phase3-test up -d --no-deps --no-build --pull never backend frontend
```

Le [démarrage isolé](../backend/scripts/v2-backend-start.sh) vérifie la cible puis sert l'API ; il n'installe rien et ne lance aucune migration. Refaire le preflight après redémarrage.

## Configuration PHPUnit déterministe

[phpunit.xml](../backend/phpunit.xml) impose `APP_ENV=testing`, `APP_LOCALE=fr`, `APP_FALLBACK_LOCALE=fr` et `SANCTUM_STATEFUL_DOMAINS=localhost:5173,localhost:8000`. Ces valeurs correspondent aux messages et aux origines utilisés par les tests HTTP. Les entrées `<env force="true">` et `<server>` restent cohérentes, car Laravel peut lire `$_SERVER` avant `$_ENV`. Elles n'affectent que les processus PHPUnit, pas la configuration des serveurs normaux ou isolés déjà démarrés.

Les paramètres `DB_*`, `SESSION_DRIVER`, `CACHE_STORE` et les opt-in de sécurité ne sont pas forcés : chaque commande choisit explicitement SQLite ou MySQL. Ne pas forcer SQLite dans la configuration pour masquer une mauvaise cible MySQL. Ne pas remplacer les sessions/cache MySQL par des tableaux pour faire passer un test. [Tests\TestCase](../backend/tests/TestCase.php) vérifie la cible avant `RefreshDatabase` ; les gardes Artisan restent actives.

## Tests ciblés

Ajouter `--filter AuthRequestValidationTest` ou le nom d'un autre test après `vendor/bin/phpunit` dans la commande de l'engin choisi. Conserver les paramètres de connexion et les opt-in. Vérifier le code de sortie, puis revérifier l'isolation avant une suite complète.

## Suite complète SQLite en mémoire

Après vérification du conteneur isolé :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL= -e SESSION_DRIVER=array -e CACHE_STORE=array -e KONTA_TEST_SQLITE_MEMORY=1 konta-phase3-test-backend-1 php vendor/bin/phpunit --no-progress --colors=never --do-not-cache-result --display-all-issues --display-skipped --log-junit /tmp/konta-sqlite.xml
if ($LASTEXITCODE -ne 0) { throw 'Échec de la suite SQLite : examiner les résultats.' }
```

La garde exige exactement `:memory:`, l'opt-in SQLite et le stockage session/cache en tableaux. Les contraintes propres à MySQL et les scénarios multiprocessus sont volontairement ignorés ici. La locale et les domaines HTTP sont définis par PHPUnit ; aucun changement de `.env`, CORS ou Sanctum de l'application n'est nécessaire.

## Suite complète MySQL isolée

Revérifier le preflight immédiatement avant l'exécution. La commande hérite uniquement du mot de passe et de l'UUID attendus du conteneur isolé déjà vérifié ; ne pas les écrire dans la commande ou les copier depuis la pile normale.

```powershell
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
if ($LASTEXITCODE -ne 0) { throw 'Isolation MySQL refusée.' }
docker exec -e APP_ENV=testing -e DB_CONNECTION=mysql -e DB_HOST=mysql -e DB_PORT=3306 -e DB_DATABASE=konta_phase3_test -e DB_USERNAME=konta_phase3 -e DB_URL= -e SESSION_DRIVER=database -e CACHE_STORE=database -e KONTA_TEST_DB_WRITE=isolated -e KONTA_TEST_PROJECT=konta-phase3-test konta-phase3-test-backend-1 php vendor/bin/phpunit --no-progress --colors=never --do-not-cache-result --display-all-issues --display-skipped --log-junit /tmp/konta-mysql.xml
if ($LASTEXITCODE -ne 0) { throw 'Échec de la suite MySQL : examiner les résultats.' }
```

`RefreshDatabase` recrée le schéma de la base de test vérifiée ; ne pas lancer un reset manuel pour préparer la suite. Les tests de concurrence utilisent des fixtures synthétiques validées et des processus PHP indépendants. Les méthodes `test_worker_*` sont ignorées lors de la collecte normale : leurs parents les lancent explicitement et vérifient leurs sorties. Les trois contrôles propres à SQLite sont ignorés sur MySQL et doivent réussir dans la suite SQLite.

Conserver le code de sortie, les sorties stdout/stderr et les rapports JUnit pour chaque engin. Pour conserver les rapports hors du dépôt, choisir un dossier local ignoré :

```powershell
New-Item -ItemType Directory -Force .private-archive | Out-Null
docker cp konta-phase3-test-backend-1:/tmp/konta-sqlite.xml .private-archive/konta-sqlite.xml
docker cp konta-phase3-test-backend-1:/tmp/konta-mysql.xml .private-archive/konta-mysql.xml
```

`--do-not-cache-result` évite l'écriture du cache par le processus principal. Les travailleurs PHPUnit existants peuvent encore actualiser le cache ignoré : si sa conservation exacte est requise, en garder une copie avant la suite et la restaurer après la fin de tous les travailleurs. Des exceptions synthétiques sont volontairement journalisées dans les tests de rollback ; le résultat PHPUnit détermine leur réussite.

## Vérifications frontend et navigateur

Les instructions frontend courantes figurent dans le [README frontend](../frontend/README.md). `npm run lint`, `npm test` et `npm run build` y sont documentés. Les scénarios Playwright actifs résident dans [frontend/e2e](../frontend/e2e/) ; leur [configuration](../frontend/playwright.config.js) appelle [live-test-safety.mjs](../frontend/scripts/live-test-safety.mjs) au chargement, même pour un scénario dont les appels HTTP sont interceptés. Ne jamais contourner cette garde.

Pour les tests navigateur, installer Node.js 22, Microsoft Edge et les dépendances frontend sur l'hôte avec `npm ci` dans `frontend/`. Le navigateur est lancé sur l'hôte afin que la garde puisse inspecter Docker. Sur une pile isolée préparée, depuis la racine :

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
Set-Location ..
```

La garde contrôle projets, sources, volumes, réseaux, ports, connexions et origine réellement servie. Le navigateur configuré est Microsoft Edge. Ne pas lancer ces scénarios pendant une suite backend qui recrée leur base.

## Protection des données

Ne jamais utiliser `down -v`, `db:wipe`, un remplacement de volume ou une réinitialisation de `konta_db` pour préparer les tests. Les fixtures legacy protégées ne sont pas des cibles ordinaires. Un refus d'une garde impose l'arrêt et l'analyse, sans contournement. Après un échec de migration, examiner le schéma et son registre avant une reprise : MySQL peut avoir validé du DDL implicitement. Une évolution d'une base existante exige une sauvegarde restaurable et une maintenance séparément autorisée.

Préserver les fichiers privés, `APP_KEY`, les lockfiles et les modifications préexistantes. Les variables d'initialisation MySQL ne changent pas les mots de passe d'un volume déjà utilisé. Ne pas publier de secrets.
