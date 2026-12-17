# Installation de KONTA

[Retour au README](../README.md)

## Première installation sur un nouvel ordinateur

Prérequis : Git et Docker avec Docker Compose (Docker Desktop sous Windows). PHP, Composer et Node s'exécutent dans les conteneurs. Cloner le dépôt, puis ouvrir son dossier avec PowerShell :

```powershell
git clone https://github.com/sofioulk/konta.git konta
cd konta
```

Les commandes suivantes se lancent à la racine du dépôt. Préparer les fichiers de configuration :

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
```

Renseigner en privé `KONTA_MYSQL_PASSWORD` et `KONTA_MYSQL_ROOT_PASSWORD` dans `.env`, avec deux mots de passe distincts et non vides. Sur un clone neuf, laisser `APP_KEY=` vide dans `backend/.env` : l'installateur la générera une seule fois. Ne jamais remplacer une clé ou des fichiers privés déjà utilisés.

```powershell
docker compose --env-file .env -f compose.yaml -p konta build backend
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps backend composer install --no-interaction --prefer-dist
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps frontend npm ci
docker compose --env-file .env -f compose.yaml -p konta up -d --wait --wait-timeout 120 mysql
docker compose --env-file .env -f compose.yaml -p konta run --rm --no-deps backend php artisan app:install konta_db
docker compose --env-file .env -f compose.yaml -p konta up -d
```

Composer et npm utilisent leurs lockfiles. `app:install konta_db` vérifie l'identité de la connexion et exige une base **entièrement vide** avant d'appliquer les migrations existantes. Cette commande sert uniquement à initialiser une base neuve : elle refuse une installation existante ou partiellement migrée. Aucun compte de démonstration, seed de transactions ou solde fictif n'est installé. En cas d'échec, inspecter la cause avant toute nouvelle tentative ; les opérations DDL MySQL peuvent avoir été partiellement appliquées.

L'interface est accessible sur <http://localhost:5173>, l'API sur <http://localhost:8000> et phpMyAdmin sur <http://localhost:8080>. Créer un compte depuis l'interface.

## Démarrage d'une installation existante

```powershell
docker compose --env-file .env -f compose.yaml -p konta start
```

Cette commande redémarre les conteneurs déjà créés, sans migration, seed ni génération de clé. Pour les arrêter en conservant les données : `docker compose --env-file .env -f compose.yaml -p konta stop`. Si les conteneurs ont été supprimés, `up -d` peut les recréer avec les volumes existants, après vérification des fichiers privés et de l'identité du projet Docker.

Ne pas utiliser `down -v` ni réinitialiser la base pour résoudre un problème de démarrage. Les variables d'initialisation MySQL ne changent pas les mots de passe d'un volume existant ; conserver les secrets associés aux comptes déjà créés. Les migrations d'une base existante demandent une opération de maintenance distincte et explicitement autorisée.
