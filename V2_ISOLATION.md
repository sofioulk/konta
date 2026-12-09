# KONTA V2 — procédure isolée de référence

Cette procédure concerne `C:\Users\thinkpad\konta-phase3-test`, branche `konta-v2`. Elle est la référence opérationnelle des READMEs. Les noms physiques Docker/MySQL et le dossier du worktree restent inchangés : le renommage des fichiers ne renomme pas les ressources. Les commandes ci-dessous sont des instructions pour une opération autorisée, pas une preuve de leur exécution pendant 4.2c-a.

## Cibles et prérequis

| Ressource | V2 isolé | Original à préserver |
|---|---|---|
| Compose / projet | `compose.v2.yaml` / `konta-phase3-test` | `compose.yaml` / `konta` |
| Source | `C:\Users\thinkpad\konta-phase3-test` | `C:\Users\thinkpad\konta` |
| MySQL | `konta-phase3-test-mysql-1`, base `konta_phase3_test` | `konta-mysql-1`, base `konta_db` |
| Backend | `konta-phase3-test-backend-1`, loopback 18000 | Port 8000 |
| Frontend | `konta-phase3-test-frontend-1`, loopback 15173 | Port 5173 |
| Volume MySQL | `konta-phase3-test_mysql_data` | `konta_mysql_data` |
| Réseau | `konta-phase3-test_test_only` | `konta_default` |
| Fixture ancienne | `konta_phase3_legacy`, synthétique et protégée, sur le serveur de test | Aucune donnée réelle à copier |

Docker Desktop/Compose et le fichier privé ignoré `.env.v2` doivent être configurés. Ne pas copier le `.env` original ni publier la configuration résolue complète : elle peut révéler des secrets. Le fichier privé fournit les identifiants de test, une clé d'application indépendante et l'UUID du serveur de test déjà vérifié ; ne pas inventer cet UUID ou substituer les identifiants normaux. Si cette préparation manque, arrêter et préparer séparément une cible isolée contrôlée.

PHP accepté par le graphe verrouillé complet : **>= 8.4.1 et < 8.7**. Les dépendances Symfony imposent le plancher ; Nette schema/utils limitent la branche supérieure à 8.6. L'image Docker reste `php:8.4-cli`. En 4.2c-a : PHP isolé 8.4.28, Composer 2.11.2 ; PHP Windows 8.2.12 incompatible. Ces versions observées ne sont pas des promesses sur une reconstruction future de l'image.

## Noms V2 et compatibilité

Les commandes courantes utilisent `compose.v2.yaml`, `.env.v2` et `backend/scripts/v2-preflight.php`. Le fichier privé reste ignoré par Git.

Le conteneur backend existant conserve une commande de lancement immuable vers `backend/scripts/phase3-backend-start.sh` : ce petit relais appelle `v2-backend-start.sh` et reste nécessaire sans recréation du conteneur. Le nouveau Compose utilise directement le nom V2. Les anciens labels Docker peuvent aussi citer l'ancien nom du fichier Compose ; ce sont des métadonnées de création, pas la commande à utiliser désormais. Aucun redémarrage ou remplacement n'est requis pour ce nettoyage.

Les environnements/sauvegardes privés legacy et les preuves historiques sous `backend/storage/logs/` conservent leurs noms pour leur traçabilité. Ils restent exclus de Git et ne sont pas destinés à GitHub. Les fichiers de migration et leur historique sont inchangés.

## Inspecter avant toute écriture

Depuis PowerShell, sans afficher les valeurs des environnements :

```powershell
Set-Location 'C:\Users\thinkpad\konta-phase3-test'
git branch --show-current
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test config --services
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test ps -a
```

Vérifier projet, labels, montage de ce checkout, volume, réseau et ports des conteneurs isolés existants. Cette inspection ciblée n'affiche pas leurs variables secrètes :

```powershell
docker inspect --format '{{.Name}} {{.Config.Labels}} {{json .Mounts}} {{json .HostConfig.PortBindings}}' konta-phase3-test-mysql-1 konta-phase3-test-backend-1 konta-phase3-test-frontend-1
```

MySQL isolé ne publie pas de port hôte. Les binds de l'API/frontend doivent être uniquement 127.0.0.1:18000 et 127.0.0.1:15173, sur le réseau isolé. Un nom ou une URL seuls ne prouvent pas l'isolation.

Lorsque le backend isolé est déjà démarré, contrôler sa cible effective :

```powershell
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
```

Le preflight vérifie configuration et identité du serveur connecté (UUID/base/principal), pas des données comptables. Il refuse DB_URL, configuration cachée, cible/session/cache inadéquats ou opt-in manquant. Ne pas enlever ces contrôles pour faire passer une commande.

## Démarrer ou reprendre, seulement lorsque cette opération est autorisée

Le démarrage backend installe les dépendances verrouillées et **applique les migrations isolées** après preflight. Il ne fait donc pas partie d'une simple correction documentaire. Aucun démarrage/migration n'a été exécuté en 4.2c-a.

Si la pile n'est pas déjà disponible, démarrer d'abord uniquement le MySQL de test avec le volume attendu :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test up -d --no-deps mysql
```

Avant de poursuivre, vérifier les identités réelles décrites ci-dessus et l'UUID privé attendu. Un volume remplacé, une préparation incomplète ou une identité inconnue impose l'arrêt ; ne pas utiliser de reset ni réinitialiser la fixture. Ensuite seulement :

```powershell
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test up -d --build --no-deps backend
docker exec konta-phase3-test-backend-1 php scripts/v2-preflight.php
docker compose --env-file .env.v2 -f compose.v2.yaml -p konta-phase3-test up -d --no-deps frontend
```

Attendre le succès du backend/preflight avant l'étape frontend. Le wrapper `backend/scripts/v2-backend-start.sh` installe une seule fois les dépendances verrouillées, puis exécute `v2-preflight.php`. Seulement après succès, il transmet `KONTA_DEPENDENCIES_READY=1` au script de base pour éviter une seconde installation. Ce marqueur ne prouve jamais l'isolation et ne remplace ni le preflight ni l'Artisan protégé. Le script de base installe toujours les dépendances par défaut. Après modification de `docker/backend-start.sh`, reconstruire le backend isolé avec `--build` comme ci-dessus : Docker copie ce fichier dans l'image. La normalisation CRLF par le wrapper reste nécessaire pour le script racine et est conservée.

Ouvrir `http://127.0.0.1:15173` ; API : `http://127.0.0.1:18000`. Conserver ces origines explicites pour cookies, CORS et Sanctum. Ne pas utiliser le Compose normal ou `composer setup` ici.

## VS Code : backend dans le conteneur existant

Le dossier Windows `backend/vendor` est vide : Composer est installé dans le volume Docker `konta-phase3-test_backend_vendor`. PHP Tools doit donc analyser le backend dans le conteneur, où le framework et PHP compatible sont accessibles. Ne pas installer une deuxième copie des dépendances sur Windows.

1. Garder la fenêtre Windows ouverte sur `C:\Users\thinkpad\konta-phase3-test` pour le projet complet et le frontend React.
2. Avec le backend isolé **déjà démarré**, lancer `Dev Containers: Attach to Running Container...` dans la palette VS Code et choisir uniquement `konta-phase3-test-backend-1`. Ouvrir `/var/www/html` dans la nouvelle fenêtre.
3. La configuration attachée nommée `konta-phase3-test-backend-1.json`, conservée par VS Code sous `%APPDATA%\Code\User\globalStorage\ms-vscode-remote.remote-containers\nameConfigs\`, mémorise ce dossier et PHP Tools. Elle sélectionne le profil `konta-docker` (`/usr/local/bin/php`) et analyse tout le backend (`php.problems.scope: all`), sans masquer de diagnostics.
4. Vérifier que PHP Tools est installé **dans le conteneur** et que le sélecteur PHP indique ce profil/PHP 8.4. Attendre la fin de l'indexation. « Atteindre la définition » sur `Illuminate\Http\Request` doit ouvrir un fichier du `vendor` Docker. Classer les éventuels avertissements restants avant de modifier du code.
5. Exécuter les commandes PHP, Composer et Artisan uniquement dans le terminal intégré de cette fenêtre conteneur, en respectant les gardes et les autorisations de cette procédure. Ne pas utiliser les boutons XAMPP/Run PHP de la fenêtre Windows pour le backend. Les réglages du conteneur ne bloquent pas une commande PHP lancée manuellement dans un terminal Windows externe.

Le montage `/var/www/html` pointe sur le `backend` du worktree isolé existant : les éditions concernent ces mêmes fichiers. Aucun nouveau projet, conteneur, volume ou montage n'est nécessaire. Le frontend reste accessible à `http://127.0.0.1:15173` ; son code et son environnement restent dans la fenêtre Windows. Effectuer aussi les commandes Git dans la fenêtre Windows : le montage du backend seul ne contient pas les métadonnées du worktree lié.

Pour rouvrir : utiliser `Fichier > Ouvrir les éléments récents` et choisir le backend attaché, ou refaire « Attach to Running Container ». Après un futur redémarrage autorisé du conteneur, attendre son démarrage puis reconnecter la fenêtre (ou la fermer et refaire l'attachement). La configuration nommée est conservée sur Windows ; PHP Tools peut être réinstallé dans le conteneur si son stockage a été remplacé.

**Attention :** démarrer/redémarrer le backend relance son script d'installation et ses migrations. Ne pas le faire pour réparer une connexion éditeur. COR-1 vérifie uniquement fermeture/réouverture de VS Code et reconnexion au conteneur déjà actif ; si celui-ci est arrêté, appliquer séparément la procédure de démarrage autorisée ci-dessus.

## Verifications ciblees

Choisir les cas pertinents au changement ; ne pas exécuter automatiquement toutes les suites. Les tests créent des données, et certains traits peuvent remettre à zéro leur base cible : même une commande ciblée exige les gardes et l'autorisation correspondante. Aucune commande PHPUnit/Playwright ci-dessous n'a été exécutée pendant 4.2c-a.

### SQLite en mémoire

`phpunit.xml` propose SQLite en mémoire, mais l'environnement Docker hérité peut sélectionner MySQL. Ce modèle force explicitement le stockage jetable et conserve l'origine historique utilisée par les tests HTTP :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=sqlite -e DB_DATABASE=:memory: -e DB_URL= -e SESSION_DRIVER=array -e CACHE_STORE=array -e KONTA_TEST_SQLITE_MEMORY=1 -e SANCTUM_STATEFUL_DOMAINS=localhost:5173,localhost:8000 konta-phase3-test-backend-1 php vendor/bin/phpunit --filter test_registration_creates_exactly_one_private_starter_ledger --no-progress
```

SQLite ne prouve ni les verrous MySQL ni ses contraintes CHECK. Le TestCase doit toujours vérifier la cible avant RefreshDatabase.

### MySQL isolé

Après contrôle de la pile et preflight, les variables privées d'identité sont héritées du conteneur. Exemple ciblé sur un scénario existant à connexions distinctes :

```powershell
docker exec -e APP_ENV=testing -e DB_CONNECTION=mysql -e DB_DATABASE=konta_phase3_test -e DB_URL= -e SESSION_DRIVER=database -e CACHE_STORE=database -e KONTA_TEST_DB_WRITE=isolated -e SANCTUM_STATEFUL_DOMAINS=localhost:5173,localhost:8000 konta-phase3-test-backend-1 php vendor/bin/phpunit --filter test_two_drafts_in_one_journal_get_consecutive_numbers --no-progress
```

Ne jamais viser `konta_db` ou la fixture legacy avec PHPUnit. Ne pas ajouter --env/--database aux commandes Artisan pour contourner la sélection de cible. L'Artisan exige le nom canonique de commande en premier et refuse les abréviations/options sensibles ; les unités correspondantes restent nécessaires.

### Navigateur live gardé

Les trois conteneurs isolés doivent fonctionner. La configuration live et les specs importent `frontend/scripts/live-test-safety.mjs`, qui vérifie les labels, volumes, réseaux, montages, ports et l'API réellement servie par Vite. La garde inspecte aussi les métadonnées Docker des conteneurs originaux pour comparer les identités, sans les démarrer ni se connecter à leur base. Ne pas l'affaiblir si ces références sont absentes.

Sur l'hôte Windows avec Node, Microsoft Edge et les dépendances frontend déjà installées localement (pas d'installation automatique), depuis la racine :

```powershell
$env:KONTA_LIVE_TEST_WRITE='isolated'
$env:KONTA_TEST_BACKEND_CONTAINER='konta-phase3-test-backend-1'
$env:KONTA_TEST_FRONTEND_CONTAINER='konta-phase3-test-frontend-1'
$env:KONTA_TEST_MYSQL_CONTAINER='konta-phase3-test-mysql-1'
$env:KONTA_TEST_DATABASE='konta_phase3_test'
$env:KONTA_NORMAL_SOURCE_ROOT='C:\Users\thinkpad\konta'
$env:API_URL='http://127.0.0.1:18000'
$env:FRONTEND_URL='http://127.0.0.1:15173'
Set-Location frontend
.\node_modules\.bin\playwright.cmd test --config playwright.live.config.js e2e-live/draft-closure.spec.js --grep 'isolated draft CRUD'
Set-Location ..
```

Cet exemple sélectionne un scénario actuel ; il ne certifie pas la couverture complète. Si le binaire local manque, ne pas improviser une installation dans un lot qui l'interdit. Les anciens scénarios du répertoire live ne sont pas tous attestés adaptés. `npm run test:e2e` désigne la configuration mock, actuellement bloquée par son globalSetup.

## Rotation des identifiants MySQL — autorisation requise

**Procédure préparée, non exécutée.** Aucun changement de mot de passe, redémarrage ou accès SQL n'est autorisé implicitement par cette documentation. Les anciennes valeurs restent dans l'historique Git ; les retirer des fichiers actuels ne les révoque pas.

| Installation | Fichier privé | Mot de passe applicatif, partagé entre MySQL et Laravel | Mot de passe root |
|---|---|---|---|
| Normale, après intégration du correctif Compose | `.env` à la racine | `KONTA_MYSQL_PASSWORD` | `KONTA_MYSQL_ROOT_PASSWORD` |
| V2 isolée | `.env.v2` | `KONTA_TEST_DB_PASSWORD` | `KONTA_TEST_ROOT_PASSWORD` |

Le `.env.example` racine est un modèle vide pour le Compose normal. Ne pas copier les secrets normaux vers V2. Le `backend/.env.example` ne fournit plus de mot de passe. Les deux Compose injectent leur variable applicative dans `MYSQL_PASSWORD` **et** `DB_PASSWORD`, sans valeur par défaut. Les fichiers privés restent ignorés ; ne pas publier la sortie complète de `docker inspect` ou `docker compose config`.

Après approbation, traiter une installation à la fois pendant une courte interruption :

1. Vérifier le conteneur existant, son volume initialisé, l'UUID et les comptes MySQL exacts (`User` **et** `Host`). Prévoir une sauvegarde privée restaurable. Pour la normale actuellement arrêtée, seul le démarrage du MySQL existant avec `konta_mysql_data` est nécessaire à l'opération SQL ; ne pas lancer le backend. Les métadonnées Docker ne prouvent pas, à elles seules, le mot de passe accepté par MySQL.
2. Appliquer d'abord le même correctif de variables au Compose du checkout normal lors de l'intégration autorisée : ce checkout n'a pas été modifié ici. Préparer en privé des secrets aléatoires distincts pour application/root et pour chaque serveur. Garder strictement les mêmes bases, volumes, noms de comptes, privilèges, UUID et `APP_KEY`.
3. Arrêter seulement le backend concerné pour éviter les requêtes pendant la rotation. Se connecter à MySQL en administrateur avec saisie interactive du mot de passe (`mysql -u root -p`, jamais une valeur dans la ligne de commande), historique client désactivé (`MYSQL_HISTFILE=/dev/null`). Changer uniquement le mot de passe des comptes existants avec `ALTER USER`, sur leurs hôtes vérifiés. Ne pas créer/remplacer les comptes ni modifier les données ou schémas. Traiter tous les comptes réutilisant un secret exposé, y compris un éventuel compte legacy ; vérifier cette réutilisation avant d'agir. Changer root en dernier et confirmer une nouvelle connexion administrateur avant de fermer la session courante. Aucun SQL contenant un secret ne doit être enregistré dans Git ou dans les rapports.
4. Reporter chaque nouvelle valeur dans le fichier privé du tableau, puis dans `DB_PASSWORD` du `backend/.env` correspondant pour éviter un repli incohérent. Les variables Docker priment sur ce fichier. Mettre aussi à jour les configurations privées legacy qui utiliseraient le même compte, sans toucher à leur base. Conserver toutes les autres valeurs privées, notamment `APP_KEY`.
5. Recharger l'environnement du backend via une recréation ciblée, **pas** un simple `restart` (qui conserve l'ancien environnement). Conserver image, montages, ports, réseau et gardes, sans rebuild. Utiliser un override Compose privé temporaire qui remplace la commande par le serveur seul : `php artisan serve --host=0.0.0.0 --port=8000 --no-reload` pour la normale ; pour V2, `sh -c 'php scripts/v2-preflight.php && exec php artisan serve --host=0.0.0.0 --port=8000 --no-reload'`. Cette étape ne doit exécuter ni Composer, ni génération de clé, ni migrations : les commandes de démarrage habituelles les exécuteraient. Ne pas utiliser le Compose normal dans le worktree V2. Si une configuration Laravel cachée existe, arrêter et prévoir son rafraîchissement contrôlé avant de poursuivre.
6. Vérifier les nouvelles connexions application/root et le refus des anciens secrets, puis l'identité effective Laravel et des lectures ciblées. Comparer schémas et données de référence avant/après sans les exposer. Si une vérification échoue, garder le backend arrêté et corriger les configurations privées via la session administrateur conservée ; aucun reset ni réimport automatique.

Les variables d'initialisation MySQL ne modifient **pas** les comptes d'un volume déjà initialisé : l'étape `ALTER USER` reste indispensable. MySQL n'a pas besoin d'un redémarrage pour appliquer ce changement. Ses métadonnées de conteneur peuvent encore contenir les anciennes variables jusqu'à une future recréation ciblée, séparément autorisée, avec **le même volume initialisé** ; elles ne représentent plus alors le mot de passe actif. Ne jamais supprimer les volumes, utiliser `down -v`, réinitialiser la fixture ou remplacer l'instance pour cette rotation.

Références : [image MySQL et volumes existants](https://hub.docker.com/_/mysql), [ALTER USER MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/alter-user.html), [limites de compose restart](https://docs.docker.com/reference/cli/docker/compose/restart/).

## Archives et limites à conserver

- Les anciennes notes Phase 3 plaçaient ce worktree sur `phase3-implementation` à partir de `1c6126d49beb77e5ec3b125ea72b66978897b288`. Ce sont des observations historiques, pas la branche actuelle.
- Les observations Phase 3.9c (frontend arrêté, handoff Phase 4, dix migrations appliquées) sont historiques ; l'état courant doit être relu, sans déduire un passage de tests des anciens résultats.
- `backend/scripts/v2-synthetic-legacy.sql` décrit volontairement une fixture **à huit comptes**, cinq journaux, une écriture et un instantané synthétiques dans l'ancien schéma. La conserver sans la convertir en nouveau ledger à dix comptes.
- `konta_phase3_legacy` et ses environnements/sauvegardes privés restent protégés. Aucun accès ou upgrade legacy n'est autorisé implicitement par cette procédure courante. Conserver sauvegardes et preuves de répétition localement ; ne pas les publier.
- MySQL DDL peut committer implicitement. Une valeur TVA extrême dans l'ancien préflight peut provoquer une erreur SQL avant DDL : c'est un refus, pas une invitation à corriger/réessayer. Un futur upgrade exige une vérification globale exacte séparément autorisée, puis une répétition synthétique contrôlée.
- En cas de DDL partiel, préserver l'état, le ledger de migrations et la sauvegarde ; analyser une réparation délibérée. Ne pas supposer qu'un rollback a annulé le DDL ni lancer migrate:fresh sur la fixture.
- `frontend/scripts/live-api-flow.mjs` est historique et non supporté. Il reste conservé jusqu'à vérification finale de sa couverture de remplacement ; aucune commande courante ne doit l'exécuter.
- Les gardes couvrent ces entrypoints, pas du PHP/SQL arbitraire ou un montage changé. Une clé, un mot de passe ou un UUID ne doit pas apparaître dans les rapports. Conserver des serveurs, volumes et identifiants de test distincts.

Les comptes/journaux d'une inscription actuelle sont documentés dans le [README principal](README.md). Les anciens rapports restent des preuves datées, pas des instructions concurrentes.
