# KONTA

KONTA est un projet universitaire de programmation web dynamique réalisé individuellement en filière Ingénierie Logicielle. Cette application de comptabilité simplifiée permet de gérer les comptes, journaux et écritures d'une entreprise, puis de consulter ses rapports. Les montants sont conservés en centimes entiers. Le suivi de TVA est indicatif et ne constitue pas une déclaration fiscale officielle.

## Fonctionnalités

- Inscription, connexion et gestion du profil avec une session protégée.
- Gestion du plan comptable et consultation des journaux.
- Saisie de brouillons, validation et contrepassation des écritures.
- Tableau de bord, journal comptable, grand livre et balance générale.
- Enregistrement et consultation des récapitulatifs de TVA ; impression des rapports.

À l'inscription, chaque utilisateur reçoit 10 comptes (1111, 1117, 3421, 3455, 4411, 4455, 5141, 5161, 6111, 7111) et 5 journaux (AC, BQ, CA, OD, VE), sans écriture fictive ni solde initial.

## Technologies et structure

Le frontend utilise React, JavaScript, Vite, React Router et Tailwind CSS. L'API Laravel utilise Sanctum pour l'authentification par session et MySQL pour les données. Docker Compose fournit l'environnement local.

```text
backend/        API Laravel, règles comptables, migrations et tests
frontend/       Interface React et tests
docker/         Image PHP
docs/           Installation et procédures de test
compose.yaml    Environnement de développement
compose.isolated.yaml Environnement de test isolé
```

Laravel contrôle les mutations et l'intégrité comptable ; React présente les données et les rapports. Voir les documentations [backend](backend/README.md) et [frontend](frontend/README.md).

## Installation et démarrage

Prérequis : Git et Docker avec Docker Compose (Docker Desktop sous Windows). PHP, Composer et Node s'exécutent dans les conteneurs. Les commandes documentées utilisent PowerShell.

Pour un nouveau clone, suivre le [guide d'installation](docs/INSTALLATION.md) : configuration privée, installation depuis les lockfiles et initialisation d'une base neuve.

Pour relancer une installation déjà configurée, depuis la racine :

```powershell
docker compose --env-file .env -f compose.yaml -p konta start
```

L'interface est accessible sur <http://localhost:5173>, l'API sur <http://localhost:8000> et phpMyAdmin sur <http://localhost:8080>.

Pour arrêter les conteneurs en conservant les données :

```powershell
docker compose --env-file .env -f compose.yaml -p konta stop
```

## Tests

Les tests backend utilisent SQLite en mémoire ou une base MySQL isolée. Ne jamais les lancer contre la base de l'application. Le [guide des tests](docs/TESTING.md) décrit les vérifications d'isolation et les commandes backend, frontend et navigateur. Les refus des gardes de sécurité doivent être examinés avant toute poursuite.

Les fichiers `.env`, dépendances, caches et sauvegardes restent locaux et ne doivent pas être publiés.
