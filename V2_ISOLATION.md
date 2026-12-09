# KONTA V2 — application normale et tests isolés

## INT-2 et intégration

Cible : un seul dossier `C:\Users\thinkpad\konta` sur `main`, avec le code V2 et l'environnement normal conservé. Les modifications INT-2 sont préparées sur `konta-v2` dans `konta-phase3-test` ; aucune fusion, migration ou copie de données n'est réalisée ici. Ne pas démarrer le code V2 sur `konta_db` avant l'approbation du schéma en INT-3.

Préserver les fichiers privés, les corrections de credentials non committées de l'original, ses volumes, dépendances et paramètres VS Code. Le plan COR existant reste inchangé : poursuivre ses éléments restants après intégration, sans les considérer validés par INT-2.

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

Les sources peuvent être communes : `./backend` et `./frontend` sont relatifs au dossier où se trouve le Compose. Avant INT-3, chaque pile conserve son montage actuel. Après intégration, normal et test pourront monter le même dossier KONTA ; ce changement de montage nécessitera une opération ciblée ultérieure, pas un remplacement des volumes MySQL.

## Démarrage sans opérations de préparation

Le démarrage normal n'invoque ni preflight ni runner de test ; les protections Artisan restent actives. Il lance uniquement PHP Artisan serve et Vite, avec les dépendances déjà installées. Aucun Composer/npm install, clé générée, migration ou seed automatique. Le Compose normal utilise une commande serveur explicite, même avec une ancienne image contenant un ancien script de démarrage.

Le script Docker de base a également été réduit au serveur seul pour les futures images. Ne pas reconstruire l'environnement fonctionnel pour cette correction. Une dépendance manquante doit être installée séparément, après autorisation, depuis son lockfile ; ne pas contourner les exigences PHP.

Après INT-3 seulement, depuis le dossier intégré et après vérification des volumes/configurations existants :

```powershell
docker compose --env-file .env -f compose.yaml -p konta up -d --no-deps --no-build --pull never backend frontend
```

Cette commande n'est pas à exécuter pendant INT-2. MySQL doit déjà fonctionner ; s'il est arrêté, ne démarrer que son conteneur existant après vérification du volume et de l'identité, sans le recréer via un up global. Ne jamais utiliser `down -v` ou remplacer un volume pour intégrer le code. Les scripts Composer setup/post-create restent des opérations explicites pouvant demander migrations et clé : ne pas les utiliser pour démarrer l'application existante.

## Tests optionnels, dans le même dossier

Ne lancer cette pile que pour des tests autorisés. Elle utilise `.env.v2`, une clé séparée, ses propres utilisateurs et l'UUID MySQL déjà vérifié. Ne pas recopier les secrets normaux. Le wrapper de test vérifie la cible puis sert l'API ; il n'installe rien et n'applique aucune migration.

Inspection sans sortie de secrets :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test config --services
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test ps -a
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
```

Un démarrage isolé ultérieurement autorisé utilise `up -d --no-deps --no-build --pull never backend frontend`, avec le MySQL existant déjà vérifié et démarré, avec ces mêmes fichier/env/projet. Les noms Docker, base, volumes et UUID ne dépendent pas du nom du dossier source et ne doivent pas être renommés.

PHPUnit vérifie sa cible avant RefreshDatabase. Artisan exige le nom canonique de commande en premier et refuse les opérations de base contre la configuration normale. Aucun opt-in normal n'est ajouté ici : une migration de `konta_db` attend une procédure INT-3 explicitement approuvée. Les overrides `--env`/`--database`, DB_URL, configuration cachée, mauvais serveur, utilisateur, stockage ou UUID restent refusés.

Exemple ciblé SQLite, sans toucher à MySQL :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL= -e SESSION_DRIVER=array -e CACHE_STORE=array -e KONTA_TEST_SQLITE_MEMORY=1 konta-phase3-test-backend-1 php vendor/bin/phpunit --filter IsolatedArtisanCommandGuardTest --no-progress
```

Les tests MySQL demandent toujours la base `konta_phase3_test`, `KONTA_TEST_DB_WRITE=isolated`, le projet et l'UUID attendus. Ne pas lancer une suite complète pour une modification de tooling.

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

Après intégration, la racine du module et `KONTA_NORMAL_SOURCE_ROOT` peuvent désigner le même dossier. La garde contrôle toujours les conteneurs réels, labels, source montée, base, principal, volumes, réseaux, ports loopback et l'API effectivement servie par Vite. Elle refuse les ports normaux et la base normale même avec des sources communes. Importer la configuration Playwright effectue cette vérification, mais n'autorise pas à lui seul un test d'écriture. Les anciens tests mock restent bloqués par leur globalSetup.

Les conteneurs MySQL existants conservent leurs anciennes variables d'initialisation, désormais révoquées après rotation. Les helpers SQL du scénario brouillon utilisent la connexion Laravel du backend isolé après vérification de la garde, pas ces anciennes variables. INT-2 ne réexécute pas ces scénarios d'écriture.

## PHP et VS Code

Conserver les runtimes et réglages fonctionnels actuels. PHP/Composer et vendor restent dans Docker ; pas de copie de vendor sur Windows, modification de PATH ou suppression de diagnostics. Le graphe verrouillé demande PHP >= 8.4.1 et < 8.7.

Le workspace Windows peut rester ouvert sur le projet complet. Pour l'analyse PHP déjà configurée, réutiliser l'attachement VS Code/PHP Tools au backend existant, dossier `/var/www/html`, interpréteur `/usr/local/bin/php`. Le montage y correspond aux mêmes sources Windows. Ne pas migrer les réglages globaux VS Code, installer un nouveau runtime ou remplacer la configuration attachée pendant INT-2. Le choix d'un unique dossier de projet ne change pas à lui seul les limites de l'indexation Windows décrites par COR-1.

## Secrets, rotation et limites

La rotation approuvée a été effectuée ; conserver les fichiers privés courants et `APP_KEY`. Les fichiers `.env*` privés restent ignorés et les exemples sont vides. Pour le normal, une seule variable `KONTA_MYSQL_PASSWORD` alimente MYSQL_PASSWORD et DB_PASSWORD ; pour le test, c'est `KONTA_TEST_DB_PASSWORD`. Les deux mots de passe root ont leurs variables privées distinctes. Ne pas publier Docker inspect/config résolus.

Une future rotation utilise ALTER USER sur les comptes/hôtes vérifiés, avec sauvegarde privée, mise à jour des fichiers privés et vérification des nouvelles connexions et du refus des anciens secrets. Les variables d'initialisation MySQL ne changent pas les comptes d'un volume existant ; un simple restart ne recharge pas l'environnement du backend. Aucun reset, changement d'APP_KEY ou réécriture d'historique n'est nécessaire.

Les gardes protègent leurs entrypoints, pas du SQL/PHP arbitraire ni une modification volontaire des montages. MySQL DDL peut committer implicitement : aucune répétition d'upgrade sur la fixture protégée. Garder la fixture synthétique SQL à huit comptes et les anciennes preuves privées ; aucun rapport historique n'est une instruction de réinitialisation. `frontend/scripts/live-api-flow.mjs` reste historique et non supporté.
