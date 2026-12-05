# KONTA

Mini-projet de comptabilité : interface React/Vite, API Laravel et base MySQL. Les écritures, comptes, utilisateurs et instantanés TVA sont persistés dans MySQL. Les journaux, le grand livre, la balance et le récapitulatif TVA sont calculés à partir des écritures.

## Démarrer l'application complète

Prérequis : Docker Desktop avec Compose. Depuis la racine du dépôt :

```sh
docker compose up --build
```

Ouvrir `http://localhost:5173`, créer un compte sur **Inscription**, puis saisir une écriture. L'API est sur `http://localhost:8000`. Le démarrage du backend installe les dépendances Composer, génère une clé locale si nécessaire et applique les migrations. Les comptes et journaux initiaux sont créés pour chaque nouvel utilisateur lors de son inscription. Le volume MySQL conserve les données entre redémarrages. Ne pas lancer `migrate:fresh` sur une base à conserver.

Docker Compose force `VITE_DATA_SOURCE=api` : ce parcours utilise **Laravel et MySQL, pas les données de démonstration**. `npm run dev` lancé seul dans `frontend/` reste en mode démo par défaut ; voir [sa configuration](frontend/README.md). Les identifiants MySQL du fichier Compose sont uniquement destinés au développement local.

## Vérifier

Avec les conteneurs démarrés :

```sh
docker compose exec -T backend php artisan test
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run lint
docker compose exec -T frontend npm run build
```

Les tests PHPUnit utilisent une base SQLite en mémoire. Les tests live ci-dessous créent des utilisateurs et des écritures : ils exigent un backend, un MySQL avec volume distinct et un serveur Vite dédiés aux tests. **Ne pas les lancer sur `konta_db` ni sur les ports 8000/5173.** Vérifier la configuration des conteneurs et démarrer le frontend de test en mode API vers le backend de test avant de lancer ces commandes. Exemple pour les conteneurs isolés de la vérification Phase 1 (Node.js local et Microsoft Edge requis) :

```powershell
docker start konta-phase1-isolated-mysql
docker start konta-phase1-isolated-backend
```

Dans un autre terminal PowerShell, lancer le frontend de test :

```powershell
$env:VITE_DATA_SOURCE='api'
$env:VITE_API_URL='http://localhost:8001'
cd frontend
npm run dev -- --host 127.0.0.1 --port 5189 --strictPort
```

Depuis la racine du dépôt, dans le terminal qui lancera les tests :

```powershell
$env:KONTA_LIVE_TEST_WRITE='isolated'
$env:KONTA_TEST_BACKEND_CONTAINER='konta-phase1-isolated-backend'
$env:KONTA_TEST_MYSQL_CONTAINER='konta-phase1-isolated-mysql'
$env:KONTA_TEST_DATABASE='konta_phase1_isolated'
$env:API_URL='http://localhost:8001'
$env:FRONTEND_URL='http://localhost:5189'
node frontend/scripts/live-api-flow.mjs
cd frontend
npx playwright test -c playwright.live.config.js
```

Les deux commandes live refusent de démarrer sans autorisation explicite et vérification des conteneurs, du volume MySQL, des ports et du frontend servi. Une URL de test seule ne prouve pas l'isolation de la base.

## Repères

- `backend/app/Http/Controllers`, `backend/app/Models`, `backend/database` : API Laravel, Eloquent et migrations.
- `frontend/src/pages`, `frontend/src/services/api`, `frontend/src/domain` : écrans, accès HTTP et calculs comptables.

Le récapitulatif TVA est **indicatif**, non une déclaration fiscale officielle. La récupération du mot de passe n'est pas proposée dans cette version.
