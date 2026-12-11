# KONTA V2 — application normale et tests isolés

## Projet intégré — INT-4

Le dossier actif est `C:\Users\thinkpad\konta`, branche `main`. Les améliorations V2 utilisent l’environnement normal conservé. INT-4 a appliqué uniquement les quatre migrations répétées en INT-3 : dix au total. La vérification en lecture seule du Batch 4 a confirmé le registre des dix migrations, le schéma attendu et l’absence de violations dans les contrôles d’intégrité approuvés. TEST-001 est actuellement un brouillon sans numéro définitif, avec deux lignes équilibrées, exclu des rapports validés. Faute de preuve fiable avant/après au niveau des enregistrements, la préservation historique de l’ensemble des valeurs et métadonnées reste non démontrée.

Préserver les fichiers privés, les corrections de credentials intégrées, ses volumes, dépendances et paramètres VS Code. Le [plan COR](COR_CHECKLIST.md) conserve les tâches restantes. Le worktree et la branche V2 restent des sauvegardes temporaires.

## Identités à conserver

| Ressource | Application normale | Tests optionnels |
|---|---|---|
| Compose / projet | `compose.yaml` / `konta` | `compose.v2.yaml` / `konta-phase3-test` |
| MySQL / base | `konta-mysql-1` / `konta_db` | `konta-phase3-test-mysql-1` / `konta_phase3_test` |
| Volume MySQL | `konta_mysql_data` | `konta-phase3-test_mysql_data` |
| Réseau | `konta_default` | `konta-phase3-test_test_only` |
| Frontend / API | localhost:5173 / localhost:8000 | 127.0.0.1:15173 / 127.0.0.1:18000 |
| Fichier privé Compose | `.env` | `.env.v2` |
| Principal applicatif | `konta` | `konta_phase3` |

La fixture `konta_phase3_legacy` et la base de répétition `konta_phase3_vat_rehearsal` restent sur le serveur de test. La fixture legacy est protégée ; aucun reset ni upgrade implicite. Les volumes vendor/node_modules restent séparés par projet Docker.

Les sources peuvent être communes : `./backend` et `./frontend` sont relatifs au dossier où se trouve le Compose. Les deux piles montent maintenant le même dossier actif. Leurs volumes MySQL, vendor et node_modules restent séparés ; aucun volume MySQL n’a été remplacé.

Les ports publiés de l'API et de React normales sont liés à `127.0.0.1`, comme phpMyAdmin et les ports de test. Les URL locales et numéros de port restent identiques ; MySQL n'est pas publié. L'accès depuis un autre appareil du réseau local n'est plus ouvert par défaut. Une démonstration LAN nécessite une configuration explicite et temporaire des interfaces publiées, des URL frontend/API, de CORS et des domaines Sanctum ; elle ne doit pas exposer MySQL ni les services de test.

Le backend isolé définit `LOG_CHANNEL=stderr` : les journaux applicatifs utilisent le canal Laravel existant vers la sortie d'erreur du conteneur, sans écrire dans le journal normal `storage/logs/laravel.log`. Le normal conserve sa configuration de journalisation. Les workers de concurrence héritent du canal et conservent leur capture stdout/stderr et leurs fichiers de synchronisation. Le Batch 6 a activé ces réglages et les ports loopback en recréant uniquement les deux backends et le frontend normal, avec leurs images existantes. Les conteneurs MySQL, leurs volumes et les réseaux ont été conservés.

## Cache de configuration

Les services backend définissent `APP_CONFIG_CACHE` dans leur Compose : `bootstrap/cache/config-normal.php` pour le normal, `bootstrap/cache/config-isolated.php` pour l'isolé. Laravel résout ces chemins depuis la racine backend. Une commande lancée directement sur l'hôte, sans override `APP_CONFIG_CACHE`, conserve le chemin Laravel `bootstrap/cache/config.php`. Ces trois fichiers sont ignorés par Git ; ne pas donner à une commande le chemin d'un autre environnement.

`config:cache` et `config:clear` utilisent uniquement le chemin sélectionné. Les étapes de configuration de `optimize` et `optimize:clear` utilisent le même chemin, mais ces commandes agissent aussi sur d'autres caches et, pour `optimize:clear`, sur le cache applicatif : elles ne sont pas une préparation sûre des tests et leurs autres effets ne sont pas isolés par cette correction. Préférer les commandes ciblées lorsqu'une opération de configuration est explicitement autorisée.

`composer test` lance uniquement `php artisan test`, sans effacer de configuration au préalable. Les gardes TestCase, preflight et Artisan conservent leur refus d'une configuration chargée depuis un cache. La garde navigateur vérifie le cache réellement sélectionné dans le conteneur backend isolé, sans démarrer le noyau Laravel ni accéder à la base. Un refus ne supprime aucun cache ; toute suppression nécessaire reste une opération distincte et autorisée sur l'environnement concerné. Les processus PHPUnit et leurs workers héritent du chemin du conteneur ; ne pas le remplacer par celui du normal pour exécuter des tests.

Le Batch 6 a confirmé les chemins distincts dans les deux backends recréés, sans générer ni supprimer de cache de configuration. Pour une future modification des variables Compose, une édition du fichier ou un simple restart ne recharge pas l'environnement du conteneur : prévoir une recréation autorisée des seuls services concernés, en conservant les volumes.

## Démarrage sans opérations de préparation

Pour un clone neuf, suivre [la première installation](README.md#première-installation-sur-un-nouvel-ordinateur) : installation depuis les lockfiles, attente de MySQL puis `app:install` sur une base vérifiée sans aucun objet. Cette procédure ne s’applique pas à la base historique ni à un schéma partiellement migré. Les commandes de démarrage ci-dessous n’initialisent rien.

Le démarrage normal n'invoque ni preflight ni runner de test ; les protections Artisan restent actives. Il lance uniquement PHP Artisan serve et Vite, avec les dépendances déjà installées. Aucun Composer/npm install, clé générée, migration ou seed automatique. Le Compose normal utilise une commande serveur explicite, même avec une ancienne image contenant un ancien script de démarrage.

Le wrapper Docker inutilisé `docker/backend-start.sh`, sa copie `/usr/local/bin/konta-start` et son entrée de contexte de build ont été retirés des sources. Les deux commandes Compose restent les points de démarrage : serveur direct pour le normal, `v2-backend-start.sh` avec `v2-preflight.php` pour l'isolé. Les images existantes peuvent encore contenir l'ancienne copie, qui n'est pas appelée ; ne pas reconstruire l'environnement fonctionnel pour ce nettoyage. Une dépendance manquante doit être installée séparément, après autorisation, depuis son lockfile ; ne pas contourner les exigences PHP.

Depuis le dossier actif, après vérification des volumes/configurations existants :

```powershell
docker compose --env-file .env -f compose.yaml -p konta up -d --no-deps --no-build --pull never backend frontend
```

MySQL doit déjà fonctionner ; s'il est arrêté, ne démarrer que son conteneur existant après vérification du volume et de l'identité, sans le recréer via un up global. Ne jamais utiliser `down -v` ou remplacer un volume pour intégrer le code. `composer setup` installe uniquement les dépendances depuis le lockfile ; il ne sert pas à démarrer l'application. Aucun hook Composer ne génère de clé ni n'applique de migration. L'initialisation d'une nouvelle installation reste distincte et explicitement autorisée ; voir [le README backend](backend/README.md#initialisation-et-contrat).

## Tests optionnels, dans le même dossier

Ne lancer cette pile que pour des tests autorisés. Elle utilise `.env.v2`, une clé séparée, ses propres utilisateurs et l'UUID MySQL déjà vérifié. Ne pas recopier les secrets normaux. Le wrapper de test vérifie la cible puis sert l'API ; il n'installe rien et n'applique aucune migration.

Inspection sans sortie de secrets :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test config --services
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test ps -a
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
```

Un démarrage isolé autorisé utilise `up -d --no-deps --no-build --pull never backend frontend`, avec le MySQL existant déjà vérifié et démarré, avec ces mêmes fichier/env/projet. Les noms Docker, base, volumes et UUID ne dépendent pas du nom du dossier source et ne doivent pas être renommés.

PHPUnit vérifie sa cible avant RefreshDatabase. Artisan laisse Symfony sélectionner la commande, y compris les options placées avant son nom, l’aide et les abréviations. Le contrôle intervient sur la commande réellement résolue : une abréviation de commande d’écriture ne contourne pas la garde. `php artisan`, `--version`, `--help`, `list`, `help`, `migrate:status` et les autres commandes d’information restent utilisables sans autorisation d’écriture. `migrate:status` ne modifie pas le registre.

Les commandes d’écriture `migrate`, les autres `migrate:*`, `db:seed`, `db:wipe` et `schema:dump` restent refusées contre la configuration normale. Le seul `app:install <base>` initialise explicitement une base MySQL dont l’identité est vérifiée et qui ne contient aucune table, vue, routine ni événement ; il conserve une clé existante. Ce n’est pas une exception pour l’upgrade de la base historique. INT-4 et son traitement de reçu restent retirés ; aucun reçu ne déroge aux gardes. Les cibles MySQL isolée et legacy synthétique conservent leurs permissions distinctes. Les overrides `--env`/`--database` et `--prune` restent refusés sur ces opérations, y compris le statut et l’installateur. Les refus DB_URL, configuration cachée, mauvais serveur, utilisateur, stockage ou UUID des gardes de test restent inchangés. PHPUnit, preflight, tests live et workers conservent leurs protections.

Exemple ciblé SQLite, sans toucher à MySQL :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL= -e SESSION_DRIVER=array -e CACHE_STORE=array -e KONTA_TEST_SQLITE_MEMORY=1 konta-phase3-test-backend-1 php vendor/bin/phpunit --filter IsolatedArtisanCommandGuardTest --no-progress
```

Pour les tests HTTP qui utilisent explicitement l’origine `http://localhost:5173`, ajouter `-e SANCTUM_STATEFUL_DOMAINS=localhost:5173,localhost:8000` à la commande Docker SQLite. L’environnement du serveur de test utilise ses propres origines 127.0.0.1 ; ne pas modifier CORS/Sanctum de l’application pour exécuter ces tests.

Les tests MySQL demandent toujours la base `konta_phase3_test`, `KONTA_TEST_DB_WRITE=isolated`, le projet et l'UUID attendus. Ne pas lancer une suite complète pour une modification de tooling.

La garde accepte uniquement `null` ou `mysql` pour les connexions de session, cache et verrous du cache base de données. Un verrou sans connexion explicite reprend la connexion du cache, puis la connexion par défaut, déjà vérifiées ; toute autre connexion est refusée avant l'ouverture PDO. Le chemin SQLite en mémoire conserve ses sessions et son cache en tableaux, sans utiliser les verrous du cache base de données.

### Navigateur gardé

Depuis la racine réelle des sources utilisées par la pile de test :

```powershell
$env:KONTA_LIVE_TEST_WRITE='isolated'
$env:KONTA_TEST_BACKEND_CONTAINER='konta-phase3-test-backend-1'
$env:KONTA_TEST_FRONTEND_CONTAINER='konta-phase3-test-frontend-1'
$env:KONTA_TEST_MYSQL_CONTAINER='konta-phase3-test-mysql-1'
$env:KONTA_TEST_DATABASE='konta_phase3_test'
$env:KONTA_NORMAL_SOURCE_ROOT='C:\Users\thinkpad\konta'
$env:API_URL='http://127.0.0.1:18000'
$env:FRONTEND_URL='http://127.0.0.1:15173'
```

La racine du module et `KONTA_NORMAL_SOURCE_ROOT` désignent maintenant le même dossier actif. La garde contrôle toujours les conteneurs réels, labels, source montée, base, principal, volumes, réseaux, ports loopback et l'API effectivement servie par Vite. Elle refuse les ports normaux et la base normale même avec des sources communes. Importer la configuration Playwright effectue cette vérification, mais n'autorise pas à lui seul un test d'écriture. Les anciens tests mock restent bloqués par leur globalSetup.

Les conteneurs MySQL existants conservent leurs anciennes variables d'initialisation, désormais révoquées après rotation. Les helpers SQL du scénario brouillon utilisent la connexion Laravel du backend isolé après vérification de la garde, pas ces anciennes variables. Les vérifications historiques INT-4 ont utilisé des données synthétiques sur la cible isolée.

## Clôture de la Phase 01

Le Batch 6 a validé les identités normales et Phase 3, les montages et réseaux conservés, les ports loopback, les chemins de cache distincts et la journalisation isolée vers stderr. Les contrôles de refus des connexions de session, cache et verrous étrangères, de la base originale et de SQLite fichier ont passé sans ouvrir de connexion. Les tests ciblés existants ont passé : 21 cas unitaires garde/worker (38 assertions), puis un scénario MySQL de concurrence (7 assertions) avec fixtures synthétiques propres sur la seule base Phase 3, sans reset ni migration. Les endpoints de santé des deux backends et les deux frontends ont répondu HTTP 200.

Les conteneurs obsolètes `konta-phase1-isolated-backend` et `konta-phase1-isolated-mysql`, ainsi que le volume de données jetable exclusivement monté par ce dernier, ont été supprimés après vérification de leurs consommateurs. Le réseau normal, le volume vendor partagé et l'image MySQL commune sont conservés. La fixture SQL synthétique historique à huit comptes reste une preuve reproductible de l'ancien schéma ; elle n'est pas exécutée au démarrage et ne prouve pas la préservation des données originales.

La vérification de développement ne clôt pas les limites suivantes : préservation historique avant/après non démontrée (01.04), exigences de production HTTPS/debug/cookies à vérifier sur le déploiement réel (01.08), risques historiques de DDL MySQL partiel, d'index résiduel au rollback et d'arithmétique extrême non répétés destructivement (01.11). Les dix migrations appliquées et les rapports historiques restent inchangés.

## Future migration de la base originale

Une évolution du schéma original exige une opération de maintenance séparément examinée et explicitement autorisée. Examiner la nouvelle migration, la répéter sur une copie jetable, établir une sauvegarde restaurable et prévoir une fenêtre de maintenance. Avant toute écriture, vérifier la base, le principal, l’UUID du serveur et le registre courant ; n’exécuter que les nouvelles migrations forward examinées, via une invocation ponctuelle du migrateur Laravel dont le code et la commande auront eux-mêmes été approuvés. Vérifier ensuite le registre, le schéma et les données ; en cas d’écart ou d’échec, arrêter et inspecter avant toute nouvelle tentative, car MySQL DDL peut committer implicitement. Les protections Artisan ordinaires restent actives. Cette procédure ne fournit ni commande de contournement ni mécanisme d’autorisation permanent ; aucun outil de maintenance n’est ajouté par le retrait d’INT-4.

## PHP et VS Code

Conserver les runtimes et réglages fonctionnels actuels. L'application, Composer et les tests s'exécutent dans les conteneurs prévus, avec leurs volumes de dépendances et les lockfiles. Le graphe verrouillé demande PHP >= 8.4.1 et < 8.7 ; toute mise à jour de dépendances nécessite une autorisation distincte.

Le workspace Windows reste ouvert sur le projet complet, avec Intelephense actif et DEVSENSE PHP Tools désactivé. Cibler PHP 8.4 dans `intelephense.environment.phpVersion` et laisser Intelephense indexer les sources ainsi que `backend/vendor`, accessible dans le workspace. Ne pas modifier vendor ni supprimer des diagnostics pour contourner une erreur d'indexation. Le choix de version d'analyse d'Intelephense est distinct de l'exécutable PHP présent dans PATH.

La validation PHP intégrée de VS Code utilise l'installation Windows de PHP 8.4 via le réglage local `php.validate.executablePath`. Conserver les chemins d'exécutables et les réglages propres au poste hors Git. Aucun attachement Docker de l'éditeur, changement global de PATH, de XAMPP ou des conteneurs n'est nécessaire pour ce workflow ; les commandes de l'application restent exécutées dans Docker.

## Secrets, rotation et limites

La rotation approuvée a été effectuée ; conserver les fichiers privés courants et `APP_KEY`. Les fichiers `.env*` privés restent ignorés et les exemples sont vides. Pour le normal, une seule variable `KONTA_MYSQL_PASSWORD` alimente MYSQL_PASSWORD et DB_PASSWORD ; pour le test, c'est `KONTA_TEST_DB_PASSWORD`. Les deux mots de passe root ont leurs variables privées distinctes. Ne pas publier Docker inspect/config résolus.

Une future rotation utilise ALTER USER sur les comptes/hôtes vérifiés, avec sauvegarde privée, mise à jour des fichiers privés et vérification des nouvelles connexions et du refus des anciens secrets. Les variables d'initialisation MySQL ne changent pas les comptes d'un volume existant ; un simple restart ne recharge pas l'environnement du backend. Aucun reset, changement d'APP_KEY ou réécriture d'historique n'est nécessaire.

Les gardes protègent leurs entrypoints, pas du SQL/PHP arbitraire ni une modification volontaire des montages. MySQL DDL peut committer implicitement : aucune répétition d'upgrade sur la fixture protégée. Garder la fixture synthétique SQL à huit comptes et les anciennes preuves privées ; aucun rapport historique n'est une instruction de réinitialisation. `frontend/scripts/live-api-flow.mjs` reste historique et non supporté.
