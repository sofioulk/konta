# KONTA — source-based project discovery

**Date:** 4 December 2026  
**Scope:** repository structure, technology, configured data flow, and implementation visible in the current source tree. This is a static discovery review. No application code, dependencies, services, migrations, tests, or live database were changed or run for this report.

## 1. Executive summary

KONTA is a React application backed by a Laravel REST API and a configured MySQL Docker service. It also has a separate in-memory demo mode. The frontend selects one mode through `VITE_DATA_SOURCE`; absent that setting it selects `mock`, while Compose sets `api` (`frontend/src/services/index.js:4-20`, `compose.yaml:45-48`). Screens are present for accounts, journals, entries, journal reporting, grand livre, balance, VAT, authentication, dashboard, and settings (`frontend/src/routes/index.js:47-159`).

The backend is **substantially implemented in source**, beyond the default Laravel skeleton: it defines five KONTA controllers, six models including `User`, accounting migrations, authenticated API routes, and a starter ledger for newly registered users (`backend/routes/api.php:10-29`, `backend/app/Http/Controllers/AuthController.php:13-31`, `backend/database/migrations/2026_12_03_000001_create_accounting_tables.php:10-53`). Reports such as balance and grand livre are calculated in the browser from loaded entries; VAT also has a backend endpoint that saves calculated snapshots (`frontend/src/hooks/useRapports.js:11-32`, `backend/app/Http/Controllers/VatController.php:23-79`).

These findings establish **what the code is designed to do**, not whether the current application or database works. No status below is marked “Runtime verified.” The working tree was already changed before this report: branch `main`, 16 modified tracked paths and 11 untracked paths, including an untracked accounting-constraints migration. Those pre-existing changes are not attributed to this audit.

## 2. Project directory tree

```text
konta/
├── backend/                     Laravel application and API
│   ├── app/
│   │   ├── Http/Controllers/    Auth, accounts, journals, entries, VAT
│   │   ├── Models/              User and accounting Eloquent models
│   │   └── Support/             InitialLedger starter data
│   ├── bootstrap/               Laravel app and middleware setup
│   ├── config/                  Laravel configuration
│   ├── database/
│   │   ├── factories/           User test factory
│   │   ├── migrations/          Laravel and accounting table definitions
│   │   └── seeders/             DatabaseSeeder
│   ├── routes/                  API, web, and console routes
│   ├── tests/                   PHPUnit feature and unit tests
│   ├── public/, resources/      Laravel entry point and starter assets
│   └── composer.json, package.json, vite.config.js
├── frontend/                    React/Vite application
│   ├── e2e/, e2e-live/          Playwright suites
│   ├── public/                  Static logo
│   ├── scripts/                 Live API flow script
│   ├── src/
│   │   ├── components/          UI, charts, animation, accounting controls
│   │   ├── context/             Auth, data, period, and theme state
│   │   ├── domain/              Balance, ledger, VAT, validation calculations
│   │   ├── hooks/, pages/, routes/, services/, styles/, utils/
│   │   └── main.js              Browser entry point
│   └── package.json, vite.config.js, tailwind.config.js
├── docker/                      Backend Dockerfile and startup script
├── compose.yaml                 Four-service development stack
├── design-export/               Ignored HTML/JS prototype export
├── conception/, documentation/  Empty directories in this working tree
├── tmp/                         Local temporary directory
├── README.md and audit/fix notes
└── course and TP PDF files at root
```

Git tracks the backend, frontend, Docker files, Compose file, and root README. The root `.gitignore` is currently **untracked** and ignores `/design-export/`. Frontend and backend ignore generated directories such as `frontend/node_modules`, `frontend/dist`, and `backend/vendor`; `backend/.env` is also ignored (`.gitignore:1`, `frontend/.gitignore:10-11`, `backend/.gitignore:28-31`). The PDF files, existing audit/fix notes, and new migration are untracked. Empty `conception/` and `documentation/` are not tracked because Git does not track empty directories. The ignored `design-export/` contains prototype HTML/JavaScript; the active app is under `frontend/`. There is also a Laravel starter frontend under `backend/resources/` and `backend/vite.config.js`, but the active React routing and Compose frontend point to the separate `frontend/` application (`frontend/src/main.js:1-24`, `compose.yaml:37-48`). No additional active application was established from source.

## 3. Frontend technology inventory

**Framework and entry point.** `frontend/package.json:19-21` declares React and React DOM `^19.3.1` and React Router DOM `^7.18.5`. The project uses JavaScript files with JSX, not TypeScript source. `frontend/jsconfig.json:2-12` enables JS/JSX editor configuration and turns `checkJs` off. `frontend/src/main.js:1-24` mounts React into `#root`, adds theme/auth/period providers, draws the background, and passes the route tree to `RouterProvider`. Routes are lazy-loaded and protected by `RequireAuth` (`frontend/src/routes/index.js:1-159`, `frontend/src/routes/RequireAuth.js:1-38`).

**Build, UI, and state.** Vite `^8.3.6` is the build tool. Its config transforms JSX kept in `.js` files, enables the React plugin, adds the `@` source alias, and configures Vitest (`frontend/vite.config.js:1-44`). Styling uses Tailwind CSS 3 with PostCSS/autoprefixer plus project CSS files (`frontend/tailwind.config.js:1-16`, `frontend/postcss.config.js:1`, `frontend/src/styles/index.css:1-4`, `frontend/src/main.js:9-12`). Lucide supplies icons. Framer Motion is used in `ParticleBurst`; other motion components use React, CSS, SVG, or canvas (`frontend/src/components/motion/ParticleBurst.js:1-9`, `frontend/src/components/motion/LoginNetwork.js:147`). Charts are hand-built SVG components; no chart package is declared (`frontend/src/components/charts/MovementsChart.js:38-108`, `frontend/src/components/charts/JournalDonut.js:4-51`). State is managed with React context and hooks, without Redux or another state package (`frontend/src/context/DataContext.js:11-23`, `frontend/src/context/AuthContext.js:12-17`, `frontend/src/context/PeriodContext.js:10-15`). The theme alone uses browser `localStorage`; the mock accounting service keeps records in module memory (`frontend/src/context/ThemeContext.js:7-13`, `frontend/src/services/mock/mockService.js:16-20`).

**HTTP and tests.** The API mode uses Axios with credentials, XSRF handling, and a CSRF-cookie request before login/register (`frontend/src/services/api/httpClient.js:17-42`, `frontend/src/services/api/apiService.js:93-113`). Vitest covers source tests; Playwright has mock and live browser suites. Oxlint runs the lint script and Prettier runs the format script (`frontend/package.json:7-13`, `frontend/vite.config.js:42`, `frontend/playwright.config.js:1-20`, `frontend/playwright.live.config.js:1-14`). Their presence does not establish that they currently pass.

| Direct frontend dependency | Declared purpose and visible usage |
| --- | --- |
| `react`, `react-dom` | React UI and DOM mounting (`frontend/src/main.js:1-14`). |
| `react-router-dom` | Browser routing, navigation, protection (`frontend/src/routes/index.js:1-3`, `frontend/src/routes/RequireAuth.js:1`). |
| `axios` | API requests and HTTP error handling (`frontend/src/services/api/httpClient.js:1-25`, `frontend/src/services/errors.js:1-13`). |
| `framer-motion` | Particle animation (`frontend/src/components/motion/ParticleBurst.js:1-9`). |
| `lucide-react` | Icons (`frontend/src/components/accounting/EntryForm.js:3`). |
| `@vitejs/plugin-react`, `vite` | React transformation and development/build tooling (`frontend/vite.config.js:1-3,37-43`, `frontend/package.json:7-8`). |
| `tailwindcss`, `postcss`, `autoprefixer` | CSS utility generation and processing (`frontend/postcss.config.js:1`, `frontend/src/styles/index.css:2-4`). |
| `vitest` | Unit tests (`frontend/vite.config.js:2,42`, `frontend/src/domain/domain.test.js:1`). |
| `@playwright/test` | Browser tests (`frontend/playwright.config.js:1`, `frontend/e2e/konta.spec.js:1`). |
| `oxlint`, `prettier` | Lint and formatting commands (`frontend/package.json:9,12`). |
| `@types/node`, `@types/react`, `@types/react-dom` | Editor/type declarations. No explicit import or TypeScript source usage found; tooling can consume them indirectly (`frontend/package.json:25-27`, `frontend/jsconfig.json:2-12`). |

No declared runtime dependency was found without visible source usage. The three `@types/*` packages have no explicit source import; that is not proof they are unnecessary.

## 4. Backend implementation inventory

`backend/composer.json:9-12` requires PHP `^8.3`, Laravel `^13.17`, Sanctum `^4.0`, and Tinker `^3.0`. The committed lock file records Laravel framework **v13.42.0**; this is the lock version, not a runtime check. `docker/backend.Dockerfile:1-7` specifies PHP 8.4 for the container.

| Area | Source finding |
| --- | --- |
| Controllers | Custom `AuthController` (register/login/logout/profile), `AccountController` (account CRUD), `JournalController` (list only), `EntryController` (entry CRUD), and `VatController` (list/create snapshots) under `backend/app/Http/Controllers/`; `Controller.php` is the base class. |
| Models | Custom `Account`, `Journal`, `Entry`, `EntryLine`, `VatSnapshot`, plus customized Laravel `User` with relationships and Sanctum support (`backend/app/Models/User.php:10-45`). |
| Routes | Public registration/login; remaining API routes use `auth:sanctum` (`backend/routes/api.php:10-29`). The web root still returns the Laravel welcome view (`backend/routes/web.php:5-7`). |
| Authentication/middleware | Stateful API setup in `backend/bootstrap/app.php:9-22`; session guard login and regeneration in `backend/app/Http/Controllers/AuthController.php:28-49`; CORS permits the configured frontend origin with credentials (`backend/config/cors.php:4-11`). No project-defined middleware class was found under `backend/app/Http/`. |
| Services and validation | `InitialLedger` creates default accounts/journals for a new user (`backend/app/Support/InitialLedger.php:10-39`). Validation is inline in controllers, especially entry validation (`backend/app/Http/Controllers/EntryController.php:69-139`). No separate `FormRequest` or service class for accounting logic was found. |
| Standard skeleton | `artisan`, most `config/`, `routes/web.php`, `routes/console.php`, `resources/views/welcome.blade.php`, `backend/vite.config.js`, and `backend/resources/` retain Laravel starter roles. The API routes, accounting controllers/models, `InitialLedger`, accounting migrations, French validation translation, and accounting feature test are KONTA-specific. |

The backend is substantially implemented in source because its routes connect to custom controllers and persistent Eloquent models. That assessment does not certify endpoint correctness or live connectivity.

## 5. Database inventory

Compose configures MySQL 8.4 for the backend; Laravel selects the connection through `DB_CONNECTION` (`compose.yaml:2-10,19-25`, `backend/config/database.php`). The Laravel configuration also contains defaults for other supported database drivers; those are configuration options, not evidence of another active database. The actual live schema, data, migration history, and constraints were **not queried**.

| Migration | Tables defined in source |
| --- | --- |
| `backend/database/migrations/0001_01_01_000000_create_users_table.php:14-38` | `users`, `password_reset_tokens`, `sessions`. |
| `backend/database/migrations/0001_01_01_000001_create_cache_table.php:14-25` | `cache`, `cache_locks`. |
| `backend/database/migrations/0001_01_01_000002_create_jobs_table.php:14-47` | `jobs`, `job_batches`, `failed_jobs`. |
| `backend/database/migrations/2026_11_13_192011_create_personal_access_tokens_table.php:14-23` | `personal_access_tokens`. |
| `backend/database/migrations/2026_12_03_000001_create_accounting_tables.php:10-53` | `accounts`, `journals`, `entries`, `entry_lines`, `vat_snapshots`. |
| `backend/database/migrations/2026_12_04_000001_strengthen_accounting_constraints.php:13-56` | Untracked migration that **would alter** existing accounting tables. Its presence does not show it ran. |

The base accounting migration defines user ownership, entry/journal and line/account foreign keys, unique account numbers/journal codes/references per user, and date indexing (`backend/database/migrations/2026_12_03_000001_create_accounting_tables.php:10-42`). The untracked later migration adds intended composite ownership keys and MySQL checks for dates and line amounts (`backend/database/migrations/2026_12_04_000001_strengthen_accounting_constraints.php:15-56`). Its state in any database is unknown. Entry balancing and user-scoped account/journal validation appear in API code (`backend/app/Http/Controllers/EntryController.php:69-139`).

The only factory found is `UserFactory` (`backend/database/factories/UserFactory.php:15-45`). `DatabaseSeeder` currently contains no data creation (`backend/database/seeders/DatabaseSeeder.php:7-12`); registration calls `InitialLedger::seed` to create a starter set of accounts and journals (`backend/app/Http/Controllers/AuthController.php:21-25`). Frontend API mode calls `/api/comptes`, `/api/journaux`, `/api/ecritures`, and VAT snapshot endpoints, whose controllers use Eloquent/DB queries (`frontend/src/services/api/apiService.js:20-77`, `backend/app/Http/Controllers/EntryController.php:17-46`, `backend/app/Http/Controllers/VatController.php:15-18,34-78`). This is evidence of a **designed path to persistent data**, not proof that a live browser request has persisted a record. Demo mode is in-memory and does not use MySQL (`frontend/src/services/mock/mockService.js:16-20`).

## 6. Docker configuration

`compose.yaml:1-64` defines four services:

| Service | Image/build, connection, and persistence |
| --- | --- |
| `mysql` | `mysql:8.4`; database files in named `mysql_data` volume. No host port is published (`compose.yaml:2-10`). |
| `backend` | Built from `docker/backend.Dockerfile`; PHP 8.4/Composer, backend bind mount, named `backend_vendor` volume, host port `8000` to container `8000`, depends on MySQL (`compose.yaml:12-35`, `docker/backend.Dockerfile:1-10`). Startup installs Composer packages, creates/configures `.env` if needed, waits for MySQL, migrates, then serves Laravel (`docker/backend-start.sh:4-14`). These commands were inspected, not run. |
| `frontend` | `node:22-alpine`; frontend bind mount, named `node_modules` volume, host port `5173` to container `5173`; starts Vite with `VITE_DATA_SOURCE=api` and an API URL pointing to host port 8000 (`compose.yaml:37-48`). |
| `phpmyadmin` | `phpmyadmin:latest`; connects to service `mysql`; host binding is loopback only at port `8080` (`compose.yaml:50-59`). |

Environment **names** in Compose include `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`; `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`; `APP_LOCALE`, `APP_FALLBACK_LOCALE`, `APP_URL`, `FRONTEND_URL`, `SANCTUM_STATEFUL_DOMAINS`; `VITE_DATA_SOURCE`, `VITE_API_URL`; and `PMA_HOST`, `PMA_PORT` (`compose.yaml:4-8,19-30,45-47,55-57`). Values for credentials are intentionally omitted. The intended path is browser → React/Vite on `5173` → Laravel on `8000` → MySQL on the Compose network; phpMyAdmin connects to MySQL from its own container (`frontend/src/services/api/httpClient.js:17-24`, `compose.yaml:20-25,45-57`). Container startup, migration application, and browser communication remain unverified in this review.

## 7. Module implementation matrix

“API/mock” means the same UI chooses a Laravel API service in Compose or an in-memory mock service when `VITE_DATA_SOURCE=mock`. The status describes source completeness for the observed scope, not correctness. No runtime status was verified.

| Module | Relevant frontend files | Relevant backend files | Data source | Status | Evidence |
| --- | --- | --- | --- | --- | --- |
| Dashboard | `src/pages/Dashboard/index.js`, `src/hooks/useRapports.js` | Accounting API controllers, indirectly | API/mock → browser calculations | Implemented in source code, runtime unverified | Screen calls report hook (`frontend/src/pages/Dashboard/index.js:23-34`); hook derives totals/charts from loaded data (`frontend/src/hooks/useRapports.js:11-32`). |
| Comptes | `src/pages/Comptes/index.js`, `src/context/DataContext.js` | `AccountController.php`, `Account.php` | API/mock | Implemented in source code, runtime unverified | UI saves/deletes through context (`frontend/src/pages/Comptes/index.js:57-70,320`); API exposes CRUD (`backend/routes/api.php:17-20`). |
| Journaux | `src/pages/Journaux/index.js` | `JournalController.php`, `Journal.php`, `InitialLedger.php` | API/mock | Partially implemented | UI lists journal activity and navigates to entries (`frontend/src/pages/Journaux/index.js:9-13`); backend exposes GET only (`backend/routes/api.php:21`). No journal create/edit/delete source path found. |
| Écritures comptables | `src/pages/Ecritures/Formulaire.js`, `src/components/accounting/EntryForm.js` | `EntryController.php`, `Entry.php`, `EntryLine.php` | API/mock | Implemented in source code, runtime unverified | Form submits to data context (`frontend/src/components/accounting/EntryForm.js:123-143`); backend creates/updates entry and lines in transactions (`backend/app/Http/Controllers/EntryController.php:31-52`). |
| Journal comptable | `src/pages/JournalComptable/index.js`, `src/hooks/useRapports.js` | `EntryController.php`, `JournalController.php` | API/mock → browser report | Implemented in source code, runtime unverified | Page uses loaded report data (`frontend/src/pages/JournalComptable/index.js:5-12`); backend lists entries and journals (`backend/routes/api.php:21-22`). |
| Grand livre | `src/pages/GrandLivre/index.js`, `src/domain/ledger.js` | `EntryController.php`, `AccountController.php` | API/mock → browser calculation | Implemented in source code, runtime unverified | Page calls `calculerGrandLivre` (`frontend/src/pages/GrandLivre/index.js:11-17`); calculation exists (`frontend/src/domain/ledger.js:21-65`). |
| Balance comptable | `src/pages/Balance/index.js`, `src/domain/balance.js` | `EntryController.php`, `AccountController.php` | API/mock → browser calculation | Implemented in source code, runtime unverified | Page uses `useRapports` (`frontend/src/pages/Balance/index.js:8-16`), which calls balance calculation (`frontend/src/hooks/useRapports.js:29`). |
| TVA | `src/pages/TVA/index.js`, `src/domain/tva.js` | `VatController.php`, `VatSnapshot.php` | Mixed: browser calculation + API/mock snapshot | Implemented in source code, runtime unverified | Page previews and saves (`frontend/src/pages/TVA/index.js:78-99`); server recalculates and creates snapshot (`backend/app/Http/Controllers/VatController.php:34-78`). |
| Authentication | `src/pages/Auth/AuthPage.js`, `src/context/AuthContext.js` | `AuthController.php`, `User.php`, `bootstrap/app.php` | API session or mock session | Implemented in source code, runtime unverified | Login/register UI (`frontend/src/pages/Auth/AuthPage.js:51-77`), API routes (`backend/routes/api.php:10-16`), stateful middleware (`backend/bootstrap/app.php:15-16`). |
| Paramètres | `src/pages/Parametres/index.js`, `src/context/ThemeContext.js` | `AuthController.php` for profile | Mixed: API/mock profile, local storage theme, static accounting labels | Partially implemented | Profile save and demo reset are coded (`frontend/src/pages/Parametres/index.js:32-60`); theme is stored locally (`frontend/src/context/ThemeContext.js:7-13`); enterprise/currency/reference are displayed as fixed/configured text (`frontend/src/pages/Parametres/index.js:161-174`). |
| REST API | `src/services/api/apiService.js`, `src/services/api/httpClient.js` | `routes/api.php`, five controllers | API → Eloquent/DB | Implemented in source code, runtime unverified | Route list and matching frontend calls exist (`backend/routes/api.php:10-29`, `frontend/src/services/api/apiService.js:20-114`). |
| MySQL persistence | `src/services/index.js`, `src/services/api/apiService.js` | Migrations, models, controllers, `config/database.php` | Database in API mode; memory in mock mode | Implemented in source code, runtime unverified | Compose selects API/MySQL (`compose.yaml:20-25,45-47`); backend models and queries write/read accounting tables (`backend/app/Http/Controllers/EntryController.php:17-52`). |
| Docker | No Dockerfile; frontend runs in Node container | `docker/backend.Dockerfile`, `docker/backend-start.sh` | Configuration/infrastructure | Implemented in source code, runtime unverified | Four Compose services, mounts, ports, and commands are declared (`compose.yaml:1-64`). |

## 8. Potential duplication or unnecessary complexity observed

- There are two frontend build setups: the active React/Vite app in `frontend/` and the Laravel skeleton Vite/Tailwind assets in `backend/` (`frontend/vite.config.js:1-44`, `backend/vite.config.js:1-23`, `backend/resources/js/app.js:1`). The latter appears tied to the Laravel welcome page rather than KONTA’s routed React UI (`backend/routes/web.php:5-7`). This is an observation, not a recommendation to remove it.
- The mock and API services implement similar contracts (`frontend/src/services/mock/mockService.js:26-163`, `frontend/src/services/api/apiService.js:20-77`). That duplication supports demo mode but means behavior can diverge; no equivalence check was performed.
- VAT is calculated in frontend domain code for the preview and in the backend for stored snapshots (`frontend/src/domain/tva.js:13-45`, `backend/app/Http/Controllers/VatController.php:34-78`). This has an understandable preview/save purpose, while adding two calculation paths to maintain.
- `design-export/` is an ignored prototype separate from `frontend/` (`.gitignore:1`). Source inspection did not find it wired into the active app. The root audit/fix notes are documentation, not implementation evidence.

## 9. Uncertainties, limitations, and prompt issues

- The report is a static source inventory. I did not run builds, tests, migrations, seeders, containers, API calls, or database queries. Therefore endpoint behavior, data persistence, current schema, container health, and user-facing correctness are unknown. A file or test existing is not proof it passes.
- The accounting-constraints migration is untracked. Its additional constraints are only **proposed by source** until migration history and the live schema are checked (`backend/database/migrations/2026_12_04_000001_strengthen_accounting_constraints.php:13-56`).
- The repository had existing uncommitted changes on `main` before this report. Findings describe the working tree, not necessarily the last commit. The `design-export/` prototype is ignored and was listed, not deeply audited.
- **Conflict in the attached prompt:** “Do not modify, create ... any files” and “Return your findings directly in the conversation” conflict with your latest instruction to write an `.md` file. This report file is the sole exception; application code remains untouched.
- **Scope ambiguity in the attached prompt:** “implementation status” can be read as runtime behavior even though the rules bar active verification. The matrix therefore uses “Implemented in source code, runtime unverified” or “Partially implemented,” and avoids “Runtime verified.” “All direct dependencies and their actual purpose” can include tools used indirectly by Vite/PostCSS/editor services; lack of an import alone does not prove such a package is unused.
- No claim is made that KONTA is correct, secure, complete for all accounting needs, or production ready. No fixes are proposed in this discovery step.

## 10. Exact source and configuration files inspected

The following files were read directly or inspected with line-numbered source searches. README files, the existing audit/fix notes, and PDFs were **not used as proof** of implementation.

- **Root/Docker:** `.gitignore`; `compose.yaml`; `docker/backend.Dockerfile`; `docker/backend-start.sh`.
- **Frontend configuration and entry:** `frontend/package.json`; `frontend/jsconfig.json`; `frontend/vite.config.js`; `frontend/tailwind.config.js`; `frontend/postcss.config.js`; `frontend/.env.example` (variable names only); `frontend/src/main.js`; `frontend/src/styles/index.css`; `frontend/playwright.config.js`; `frontend/playwright.live.config.js`.
- **Frontend routes/state/services:** `frontend/src/routes/index.js`; `frontend/src/routes/RequireAuth.js`; `frontend/src/context/AuthContext.js`; `frontend/src/context/DataContext.js`; `frontend/src/context/PeriodContext.js`; `frontend/src/context/ThemeContext.js`; `frontend/src/hooks/useRapports.js`; `frontend/src/services/index.js`; `frontend/src/services/api/apiService.js`; `frontend/src/services/api/httpClient.js`; `frontend/src/services/mock/mockService.js`; `frontend/src/services/mock/demoData.js`; `frontend/src/services/errors.js`.
- **Frontend pages and domain:** `frontend/src/pages/Auth/AuthPage.js`; `frontend/src/pages/Dashboard/index.js`; `frontend/src/pages/Comptes/index.js`; `frontend/src/pages/Journaux/index.js`; `frontend/src/pages/Ecritures/Liste.js`; `frontend/src/pages/Ecritures/Formulaire.js`; `frontend/src/pages/JournalComptable/index.js`; `frontend/src/pages/GrandLivre/index.js`; `frontend/src/pages/Balance/index.js`; `frontend/src/pages/TVA/index.js`; `frontend/src/pages/Parametres/index.js`; `frontend/src/components/accounting/EntryForm.js`; `frontend/src/domain/balance.js`; `frontend/src/domain/ledger.js`; `frontend/src/domain/tva.js`; `frontend/src/domain/selectors.js`; `frontend/src/components/charts/MovementsChart.js`; `frontend/src/components/charts/JournalDonut.js`; `frontend/src/components/charts/LedgerLifeline.js`; `frontend/src/components/motion/ParticleBurst.js`; `frontend/src/components/motion/LoginNetwork.js`.
- **Backend configuration/routes:** `backend/composer.json`; `backend/composer.lock` (Laravel version entry); `backend/package.json`; `backend/vite.config.js`; `backend/resources/js/app.js`; `backend/resources/css/app.css`; `backend/bootstrap/app.php`; `backend/routes/api.php`; `backend/routes/web.php`; `backend/config/database.php`; `backend/config/cors.php`; `backend/config/auth.php`; `backend/config/session.php`; `backend/.env.example` (variable names only).
- **Backend application:** `backend/app/Http/Controllers/AuthController.php`; `backend/app/Http/Controllers/AccountController.php`; `backend/app/Http/Controllers/JournalController.php`; `backend/app/Http/Controllers/EntryController.php`; `backend/app/Http/Controllers/VatController.php`; `backend/app/Models/User.php`; `backend/app/Models/Account.php`; `backend/app/Models/Journal.php`; `backend/app/Models/Entry.php`; `backend/app/Models/EntryLine.php`; `backend/app/Models/VatSnapshot.php`; `backend/app/Support/InitialLedger.php`.
- **Database:** `backend/database/migrations/0001_01_01_000000_create_users_table.php`; `backend/database/migrations/0001_01_01_000001_create_cache_table.php`; `backend/database/migrations/0001_01_01_000002_create_jobs_table.php`; `backend/database/migrations/2026_11_13_192011_create_personal_access_tokens_table.php`; `backend/database/migrations/2026_12_03_000001_create_accounting_tables.php`; `backend/database/migrations/2026_12_04_000001_strengthen_accounting_constraints.php`; `backend/database/factories/UserFactory.php`; `backend/database/seeders/DatabaseSeeder.php`.
