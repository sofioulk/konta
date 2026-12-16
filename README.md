# KONTA

KONTA est un mini-projet universitaire de **programmation web dynamique**, réalisé individuellement en filière Ingénierie Logicielle. Cette application de comptabilité simplifiée permet à une entreprise de gérer ses comptes, journaux et écritures, puis de consulter ses rapports. Les montants sont représentés en centimes entiers ; le suivi de TVA est **indicatif** et ne produit pas de déclaration fiscale officielle.

## Fonctionnalités

- Inscription, connexion et profil avec session protégée.
- Gestion du plan comptable, consultation des journaux ; saisie, validation et contrepassation des écritures.
- Tableau de bord, journal comptable, grand livre, balance générale et suivi de TVA.
- Consultation et impression des rapports ; conservation des récapitulatifs de TVA enregistrés.

## Technologies et architecture

Le frontend utilise **React, JavaScript, Vite, React Router et Tailwind CSS**. Il communique avec une API **Laravel** authentifiée par **Sanctum**. **MySQL** conserve les données comptables ; **Docker Compose** fournit l'environnement local. Laravel valide les mutations et calcule les données de référence. React présente les états et rapports sans devenir la source de vérité comptable.

Voir les documentations du [frontend](frontend/README.md), du [backend](backend/README.md) et des [tests isolés](docs/TESTING.md).

## Première installation sur un nouvel ordinateur

Prérequis : Git et Docker avec Docker Compose (Docker Desktop sous Windows). PHP, Composer et Node s'exécutent dans les conteneurs. Les commandes PowerShell suivantes se lancent à la racine du dépôt cloné :

```powershell
git clone https://github.com/sofioulk/konta.git konta
cd konta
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

Ne pas utiliser `down -v` ni réinitialiser la base pour résoudre un problème de démarrage. Les variables d'initialisation MySQL ne changent pas les mots de passe d'un volume existant ; conserver les secrets associés aux comptes déjà créés. Les migrations d'une base existante demandent une opération de maintenance distincte et explicitement autorisée. Les tests utilisant MySQL disposent d'un environnement séparé décrit dans [docs/TESTING.md](docs/TESTING.md).

À l'inscription, KONTA initialise **10 comptes** (1111, 1117, 3421, 3455, 4411, 4455, 5141, 5161, 6111, 7111) et **5 journaux** (AC, BQ, CA, OD, VE), sans écriture fictive ni solde initial.
