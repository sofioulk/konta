# KONTA V2

Application universitaire de comptabilité simplifiée : React/Vite, Laravel, MySQL et Docker. Montants en centimes entiers ; TVA indicative, sans déclaration fiscale officielle.

## Première installation sur un nouvel ordinateur

Prérequis : Git et Docker avec Docker Compose (Docker Desktop sous Windows), en fonctionnement. PHP, Composer et Node sont exécutés dans les conteneurs ; aucune installation globale de ces outils n’est nécessaire. Les commandes suivantes utilisent PowerShell et se lancent à la racine du dépôt cloné, sur `main`.

```powershell
git clone <URL_DU_DEPOT> konta
cd konta
if (!(Test-Path .env)) { Copy-Item .env.example .env }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Renseigner en privé `KONTA_MYSQL_PASSWORD` et `KONTA_MYSQL_ROOT_PASSWORD` dans `.env`, avec deux mots de passe distincts et non vides. Le Compose fournit le mot de passe applicatif au backend ; aucun secret n’est à copier dans le code. Conserver toute clé `APP_KEY` et tout fichier privé déjà présents. Sur un clone neuf, laisser `APP_KEY=` vide dans `backend/.env` : l’installateur la générera une seule fois.

```powershell
docker compose --env-file .env -f compose.yaml -p konta build backend
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps backend composer install --no-interaction --prefer-dist
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps frontend npm ci
docker compose --env-file .env -f compose.yaml -p konta up -d --wait --wait-timeout 120 mysql
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps backend php artisan app:install konta_db
docker compose --env-file .env -f compose.yaml -p konta up -d
```

Composer et npm utilisent les lockfiles existants. Le contrôle de santé attend que MySQL accepte les connexions applicatives. `app:install konta_db` confirme la connexion, le nom réel de la base et le principal, puis exige une base sans table, vue, routine ni événement. Il conserve une clé existante ou génère la clé manquante, puis applique les dix migrations existantes, sans seed ni données fictives. Lancer cette commande constitue la demande explicite d’initialisation de cette base neuve ; elle n’autorise aucune évolution d’une base existante.

L’application est accessible sur **http://localhost:5173**, l’API sur http://localhost:8000 et phpMyAdmin sur http://localhost:8080. Créer son compte depuis l’interface ; aucun compte de démonstration n’est installé.

Une installation existante ou partiellement migrée est refusée, même si ses tables ne contiennent aucun enregistrement. Après un échec de migration, arrêter et inspecter la cause avant toute intervention : MySQL peut avoir déjà appliqué une partie du schéma. Ne pas supprimer un volume ni relancer une remise à zéro pour contourner ce refus.

## Démarrage ordinaire d’une installation existante

```powershell
docker compose --env-file .env -f compose.yaml -p konta start
```

Cette commande redémarre les conteneurs déjà créés, sans installation, migration, seed ou génération de clé. Pour les arrêter en conservant les données : `docker compose --env-file .env -f compose.yaml -p konta stop`. Si les conteneurs ont été supprimés, `up -d` les recrée avec leurs volumes existants ; vérifier auparavant les fichiers privés et le projet `konta`, sans remplacer les volumes.

Les commandes d’information Artisan fonctionnent normalement, notamment :

```powershell
docker compose --env-file .env -f compose.yaml -p konta exec backend php artisan
docker compose --env-file .env -f compose.yaml -p konta exec backend php artisan --version
docker compose --env-file .env -f compose.yaml -p konta exec backend php artisan migrate:status
```

`migrate:status` lit uniquement le registre. Les migrations, seeds, wipes et rollbacks ordinaires restent réservés aux cibles de test vérifiées ; `app:install` ne peut pas contourner cette protection pour une base existante. Les options de changement de cible `--database` et `--env` sont refusées pour ces opérations. Les abréviations sont résolues par Symfony avant les contrôles de sécurité.

## Un seul projet, deux environnements

Le développement courant utilise `main`. Les deux environnements peuvent partager le même dossier source ; leurs données et leurs secrets restent distincts.

| | Application normale | Tests optionnels |
|---|---|---|
| Compose / projet | `compose.yaml` / `konta` | `compose.v2.yaml` / `konta-phase3-test` |
| Interface / API | `http://localhost:5173` / `http://localhost:8000` | `http://127.0.0.1:15173` / `http://127.0.0.1:18000` |
| Base / volume MySQL | `konta_db` / `konta_mysql_data` | `konta_phase3_test` / `konta-phase3-test_mysql_data` |
| Secrets privés | `.env` racine et `backend/.env` | `.env.v2`, clé et identifiants distincts |

Les deux configurations montent les mêmes sources dans le dossier actif. Elles conservent des serveurs, utilisateurs, volumes et réseaux distincts. Les noms techniques de test restent inchangés pour préserver les ressources existantes. Ne pas monter les dépendances de test sur les volumes normaux.

**[V2_ISOLATION.md](V2_ISOLATION.md) documente les tests isolés et l’historique d’intégration.** Le démarrage sert uniquement l’application. Les données historiques de l’installation de développement ne constituent pas un jeu de données à importer sur un nouveau clone.

Le Compose normal exige `KONTA_MYSQL_PASSWORD` et `KONTA_MYSQL_ROOT_PASSWORD` dans le fichier privé `.env` (modèle vide : [.env.example](.env.example)). Sur une installation existante, conserver les valeurs actuelles et `APP_KEY` : changer les variables d’initialisation MySQL ne change pas les comptes d’un volume existant.

PHP/Composer restent dans Docker, avec les volumes de dépendances existants et les lockfiles. Le graphe verrouillé exige PHP **>= 8.4.1 et < 8.7** ; le PHP Windows 8.2.12 observé ne convient pas. Aucun changement global de PHP, Docker ou VS Code n'est nécessaire à cette intégration.

## Données initiales et repères

Une inscription crée **10 comptes** : 1111, 1117, 3421, 3455, 4411, 4455, 5141, 5161, 6111, 7111 ; **5 journaux** : AC, BQ, CA, OD, VE ; **aucune écriture fictive ni aucun solde initial**. Aucun rétablissement automatique des comptes supprimés. La fixture historique synthétique garde volontairement ses huit comptes.

- [Backend](backend/README.md) : API et persistance.
- [Frontend](frontend/README.md) : interface et contrats actuels.
- [Procédure](V2_ISOLATION.md) : démarrage sans migrations, gardes et vérifications ciblées.

Les audits locaux sont conservés. Le [plan COR](COR_CHECKLIST.md) permet de poursuivre les corrections applicatives restantes, sans les considérer toutes validées par l’intégration. `frontend/scripts/live-api-flow.mjs` reste historique et non supporté ; les anciens tests mock restent désactivés.
