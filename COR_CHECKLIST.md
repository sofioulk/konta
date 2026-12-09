# KONTA — Plan consolidé de correction et de simplification

## Après intégration INT-4

Projet actif : `C:\Users\thinkpad\konta` sur `main`. Les sources V2 et les gardes sont intégrées ; les quatre migrations approuvées sont appliquées. Voir [V2_ISOLATION.md](V2_ISOLATION.md).

Les corrections COR-2 sont présentes dans V2 et font l’objet de vérifications ciblées d’intégration. Les cases détaillées du plan sont conservées telles que reçues : rapprocher les preuves existantes avant de les cocher, sans réimplémenter les corrections déjà présentes. COR-3 à COR-7, COR-9 et COR-10 restent à traiter à la demande. L’intégration ne clôture pas ces étapes. COR-1/COR-8 restent exclus du plan applicatif.

Les piles normale et de test montent le même dossier, avec bases, credentials, volumes et réseaux séparés. Le worktree et la branche V2 restent des sauvegardes temporaires.

## Périmètre

This roadmap retains the application-level findings from the joint audit and the optional improvements. It excludes the PHP/VS Code environment troubleshooting and Docker/installation correction phases, which concerned the isolated V2 setup. The user reports that the main KONTA environment works correctly; this is not a fresh verification of that environment.

**Numbering:** original COR and finding IDs are preserved for traceability. COR-1 and COR-8 are intentionally excluded, not renumbered or marked as fixed in `main`.

## Execution rules

- Work on the explicitly selected checkout and branch. Verify their identity first; do not silently switch to or modify another checkout.
- Check each finding against the current source. If already corrected, mark it verified and do not repeat the change.
- Complete one COR phase at a time. Keep changes small and preserve working functionality and the original visual design.
- Address optional findings now through targeted evaluation and correction where justified. Document a decision to retain existing behavior when a change would add complexity without benefit.
- Use the existing working environment. No editor reconfiguration, PHP environment changes, Docker redesign, dependency updates or installation refactoring in this roadmap.
- Use disposable synthetic data for write verification. Do not reset or modify real accounting databases or the protected legacy fixture; preserve isolation safeguards. No commits or pushes unless explicitly authorized.
- Prefer focused verification, existing tests, lint/build and short manual checks. Report actual results and any limitations; do not claim untested scenarios passed.

## Progress checklist

- [ ] **COR-2 — Authentification et sécurité**
- [ ] **COR-3 — Cohérence des comptes et validation API**
- [ ] **COR-4 — Messages d'erreur et localisation**
- [ ] **COR-5 — Simplification du backend**
- [ ] **COR-6 — Performance et précision**
- [ ] **COR-7 — Finalisation de la TVA**
- [ ] **COR-9 — Configuration et sécurité du déploiement**
- [ ] **COR-10 — Vérification globale et clôture**

---

# COR-2 — Authentification et sécurité
**Findings:** B01, B03, B04, B15

### COR-2a — Correct password validation inconsistency
**Files:**

`AuthProfileTest.php`, `AuthController.php`

- [ ] Replace `str_repeat('été ', 32)` in the accepted-password test.
- [ ] Use a genuinely non-repetitive Unicode password of exactly 128 characters.
- [ ] Preserve the 129-character rejection case.
- [ ] Verify the 15-character minimum.
- [ ] Verify Unicode character counting.
- [ ] Verify repeated-pattern rejection.
- [ ] Verify frontend password instructions match backend requirements.
- [ ] Preserve Argon2id hashing and legacy bcrypt compatibility.

Do not weaken the existing password rule merely to pass the outdated test.

### COR-2b — Session identity protection
**Files:**

`CheckExpectedUser.php`, `api.php`, `httpClient.js`, `apiService.js`, `AuthContext.js`

- [ ] Verify that protected accounting reads send the expected-user header.
- [ ] Verify that profile updates send it.
- [ ] Verify that accounting mutations send it.
- [ ] Verify that TVA history and generation send it.
- [ ] Verify that logout sends the intended owner ID.
- [ ] Preserve `/api/user` for session discovery.
- [ ] Preserve canonical string IDs.
- [ ] Preserve separate `SESSION_CHANGED` handling.
- [ ] Verify stale responses cannot restore another user's private data.

Codex confirmed the current client already sends the header. Therefore, this step is primarily verification, not another rewrite.

### COR-2c — Cross-tab session verification
- [ ] Open account A in one tab.
- [ ] Log into account B in another tab.
- [ ] Verify that stale account A requests cannot read account B's register.
- [ ] Verify that stale account A requests cannot modify account B's data.
- [ ] Verify that stale account A cannot log account B out.
- [ ] Verify that stale TVA history requests are rejected.
- [ ] Verify pending logout recovery after refresh.
- [ ] Extend the existing focused authentication test to cover protected reads and logout.

### COR-2d — Optional login security improvements
This addresses B15 now rather than postponing it.

- [ ] Review maximum accepted email and password input lengths.
- [ ] Reject excessively large login inputs safely.
- [ ] Preserve compatibility with existing legitimate passwords.
- [ ] Review timing differences between nonexistent accounts and incorrect passwords.
- [ ] Consider Laravel's existing timing-equalization facilities or a dummy hash check if justified.
- [ ] Preserve generic incorrect-credentials messages.
- [ ] Preserve login rate limiting.
- [ ] Avoid unnecessarily complicated custom security mechanisms.

**Do not add:** JWT, OAuth, CAPTCHA, MFA, new authentication tables or another authentication framework.

---

# COR-3 — Cohérence des comptes et validation API
**Findings:** B08, B09

### COR-3a — Correct account classification inconsistency
**Files:**

`AccountController.php`, `AccountingDto.php`, `AccountClassification.php`

**Issue:** GET detects an inconsistent stored account classification, while a no-op PUT may return the derived classification and hide the inconsistency.

- [ ] Review the `AccountController::update()` response.
- [ ] Reuse `accountForRead()` or equivalent existing integrity validation.
- [ ] Ensure stored classification inconsistencies are not silently hidden.
- [ ] Keep relevant integrity checks inside the transaction boundary.
- [ ] Preserve classification derived from the account number.
- [ ] Preserve protected starter-account restrictions.
- [ ] Preserve account ownership restrictions.
- [ ] Do not automatically repair corrupted accounting records.
- [ ] Verify normal creation and modification still work.

### COR-3b — Standardize API request validation
Currently, some endpoints reject unexpected fields while others ignore them.

- [ ] Inventory accepted request fields for registration.
- [ ] Inventory accepted login and profile fields.
- [ ] Inventory account creation and update fields.
- [ ] Inventory draft creation and update fields.
- [ ] Inventory validation and reversal request fields.
- [ ] Inventory TVA generation fields.
- [ ] Compare all accepted fields with frontend mutation DTOs.
- [ ] Reject unexpected accounting mutation fields consistently where appropriate.
- [ ] Preserve intentional compatibility fields.
- [ ] Ensure users cannot supply `user_id`, derived account types, definitive numbering or validation timestamps.
- [ ] Document the final validation policy.

Use existing Laravel validation. Do not introduce a generic custom validation framework.

### COR-3c — Final API contract consistency
- [ ] Verify HTTP methods and endpoint paths.
- [ ] Verify request field names.
- [ ] Verify response field names.
- [ ] Verify nullable fields.
- [ ] Verify canonical identifiers.
- [ ] Verify integer centime amounts.
- [ ] Verify HTTP status codes.
- [ ] Verify frontend DTO normalization.
- [ ] Verify revision headers.
- [ ] Verify date formats.
- [ ] Remove confirmed obsolete API mappings.

**Expected result:** a clear, consistent contract between React and Laravel.

---

# COR-4 — Messages d'erreur et localisation
**Findings:** B14, NEW-01

### COR-4a — Preserve useful backend conflict messages
**Main file:** `frontend/src/services/errors.js`

- [ ] Review every backend HTTP 409 response.
- [ ] Identify approved user-facing business messages.
- [ ] Preserve specific business conflict explanations in React.
- [ ] Keep unknown server failures generic.
- [ ] Preserve separate `SESSION_CHANGED` handling.
- [ ] Preserve separate `TVA_PREVIEW_CHANGED` handling.
- [ ] Preserve stale revision handling.
- [ ] Remove duplicated error translations.

Example: replace a generic conflict message with the approved business explanation, such as « Ce compte est utilisé dans une écriture et ne peut pas être supprimé. »

### COR-4b — Complete French localization
- [ ] Review application-generated authentication errors.
- [ ] Review account errors.
- [ ] Review journal errors.
- [ ] Review entry errors.
- [ ] Review validation and reversal errors.
- [ ] Review TVA errors.
- [ ] Review Laravel validation messages and field names.
- [ ] Verify French messages for expired sessions.
- [ ] Verify French messages for unavailable servers.
- [ ] Verify that raw SQL errors and stack traces are not exposed to users.
- [ ] Remove obsolete translations.

### COR-4c — Simplify visible error behavior
- [ ] Remove duplicated banners and field messages.
- [ ] Preserve useful field-specific validation messages.
- [ ] Avoid red error messages during ordinary loading.
- [ ] Clear obsolete errors when the relevant input changes.
- [ ] Keep genuine synchronization errors actionable.
- [ ] Never display fictitious zero amounts when calculations fail.

---

# COR-5 — Simplification du backend
**Finding:** B12 and Codex's optional simplifications.

Since you want to address even minor cleanup, this step covers all confirmed unnecessary code.

### COR-5a — Remove unused imports and variables
- [ ] Remove the confirmed unused import in `UserFactory.php`.
- [ ] Remove the confirmed unused import in `bootstrap/providers.php`.
- [ ] Review controller imports.
- [ ] Review model imports.
- [ ] Review support-class imports.
- [ ] Review unused private variables and methods.
- [ ] Remove obsolete comments that no longer describe the implementation.
- [ ] Review the `IsolatedDatabaseGuard` interface typing diagnostic; correct only a genuine type-contract issue without weakening isolation. Do not alter legitimate Eloquent code merely to satisfy editor inference.

### COR-5b — Simplify EntryController
- [ ] Review duplicated blank-reference checks around the identified locations.
- [ ] Consolidate them into a small private helper if this improves readability.
- [ ] Preserve the distinction between omitted, null and explicitly blank input.
- [ ] Preserve native Laravel validation.
- [ ] Remove demonstrably redundant conditions.
- [ ] Remove unnecessary repeated conversions or sorting.
- [ ] Keep entry lifecycle methods separate and understandable.

Do not divide the controller into numerous services merely because it is long.

### COR-5c — Review unused Laravel scaffolding
| Component                           | Action now                              |
| ----------------------------------- | --------------------------------------- |
| Default Laravel welcome page        | Remove if still present and unused      |
| Default example tests               | Remove if still present and meaningless |
| Unused `inspire` command            | Remove if still present                 |
| Obsolete developer instructions     | Remove or consolidate                   |
| Unused AWS configuration            | Review and simplify safely              |
| Unused mail configuration           | Review and simplify safely              |
| Unused Redis configuration          | Review and simplify safely              |
| PostgreSQL connection configuration | Review for removal                      |
| SQL Server connection configuration | Review for removal                      |
| MariaDB connection configuration    | Review for removal                      |
| SQLite configuration                | Keep for tests                          |
| MySQL configuration                 | Keep                                    |
| Database cache                      | Keep for rate limiting                  |
| Existing migrations                 | Keep                                    |

- [ ] Verify references before removing any configuration.
- [ ] Remove irrelevant environment variables if genuinely unused.
- [ ] Remove obsolete documentation for unavailable features.
- [ ] Preserve configuration keys required by installed Laravel components.
- [ ] Confirm Laravel still boots after cleanup.

### COR-5d — Review unused database infrastructure
Your application does not currently expose password-reset, token-issuance or background-job features.

- [ ] Identify unused starter tables.
- [ ] Confirm whether Laravel or installed packages still depend on them.
- [ ] Document why unused tables remain, where applicable.
- [ ] Preserve applied migrations and migration history.
- [ ] Do not drop tables merely because they are not part of the six business entities.

**My decision:** review these components now, but avoid destructive schema cleanup. Empty framework tables are not a meaningful problem for your project.

---

# COR-6 — Performance et précision
**Findings:** B10, B11

These were previously considered optional. We can evaluate them properly now.

### COR-6a — Accounting calculation performance
**Files:**

`EntryController.php`, `VatController.php`, `PersistedEntryIntegrity.php`, `AccountingRead.php`

- [ ] Identify repeated database queries.
- [ ] Check for unnecessary N+1 query patterns.
- [ ] Review reversal ancestor traversal.
- [ ] Review historical TVA integrity verification.
- [ ] Review cumulative monetary-capacity calculations.
- [ ] Verify relevant database indexes.
- [ ] Measure representative query counts and execution costs using isolated synthetic data.
- [ ] Remove unnecessary repeated lookups where equivalent behavior is possible.
- [ ] Prefer existing keyed collections for repeated lookups.
- [ ] Preserve complete historical verification.
- [ ] Preserve ownership locks and transactions.

Do not introduce caching, queues or pagination of the coherent register unless a measured problem justifies a corresponding design change.

### COR-6b — Modification timestamp precision
- [ ] Review `created_at`, `updated_at` and validation timestamps.
- [ ] Confirm line modifications update the parent entry's modification metadata.
- [ ] Verify that same-second modifications still produce correct revisions when entry content changes.
- [ ] Confirm frontend does not use timestamps as the sole concurrency protection.
- [ ] Review timestamp display precision.
- [ ] Decide whether additional database precision offers any real benefit.

**Recommended outcome:** keep the current timestamp precision if revision protection is correct. A new migration purely to display microseconds is unnecessary.

### COR-6c — Monetary precision
- [ ] Verify all stored monetary amounts use integer centimes.
- [ ] Verify API transport uses exact supported integers.
- [ ] Review overflow protection.
- [ ] Verify signed TVA calculations.
- [ ] Verify debit and credit balance checks.
- [ ] Verify no unnecessary float conversions exist in business calculations.
- [ ] Preserve formatting conversions for display only.

---

# COR-7 — Finalisation de la TVA
**Findings:** B05 and the previously confirmed incomplete TVA workflow.

### COR-7a — Aperçu mensuel
- [ ] Rename the page to « Suivi de la TVA ».
- [ ] Display the selected month.
- [ ] Display TVA facturée nette.
- [ ] Display TVA récupérable nette.
- [ ] Display the net difference.
- [ ] Distinguish TVA à décaisser, crédit de TVA and zero net amounts.
- [ ] Reuse the existing TVA calculation engine.
- [ ] Include validated entries only.
- [ ] Preserve reversal calculations.
- [ ] Prevent generation when accounting data is unavailable or stale.

### COR-7b — Generation and uncertain request handling
- [ ] Connect the existing generation button to the API service.
- [ ] Send the first and last dates of the selected month.
- [ ] Send both reviewed expected amounts in centimes.
- [ ] Require confirmation before recording the snapshot.
- [ ] Preserve authoritative Laravel recalculation.
- [ ] Handle `TVA_PREVIEW_CHANGED`.
- [ ] Show corrected server values and require new confirmation.
- [ ] Prevent overlapping submissions.
- [ ] Disable the button while saving.
- [ ] Never automatically retry an uncertain write.
- [ ] Reload history when the outcome is uncertain; do not assume that a matching amount or period proves which request created a snapshot.
- [ ] Clearly indicate when the previous generation cannot be confirmed.
- [ ] Prevent accidental regeneration while reconciliation is pending.
- [ ] Preserve intentional multiple snapshots for the same month.

### COR-7c — History corrections
- [ ] Separate monthly preview from all-period history.
- [ ] Display the correct start and end dates.
- [ ] Support historical multi-month snapshots.
- [ ] Display generation timestamps.
- [ ] Display all three stored TVA amounts.
- [ ] Automatically refresh after successful generation.
- [ ] Distinguish loading, unavailable and stale history.
- [ ] Provide a discreet retry action when necessary.
- [ ] Preserve immutable snapshots.
- [ ] Never recalculate saved historical amounts using today's register.

### COR-7d — Printing
- [ ] Remove the current incomplete printing behavior.
- [ ] Make historical snapshots printable.
- [ ] Include actual period dates.
- [ ] Include generation date.
- [ ] Include company identification.
- [ ] Include TVA facturée, TVA récupérable and net difference.
- [ ] Remove irrelevant interface controls from printing.
- [ ] Verify the relevant `data-noprint` rules.
- [ ] Clearly distinguish an indicative TVA recap from an official tax declaration.

### COR-7e — Simplification and verification
- [ ] Remove obsolete TVA UI components if unused.
- [ ] Remove obsolete disabled-button logic.
- [ ] Remove unused CSS.
- [ ] Remove duplicated calculation logic.
- [ ] Verify frontend/backend TVA field mappings.
- [ ] Verify normal generation, conflict and uncertain-result scenarios.
- [ ] Verify history and printing.

---

# COR-9 — Configuration et sécurité du déploiement
**Finding:** B07

Review application-level configuration and security only. Keep the existing working infrastructure unchanged.

### COR-9a — Environment configuration
- [ ] Review `.env.example` files.
- [ ] Remove obsolete environment declarations.
- [ ] Verify no real passwords or secrets are tracked by Git.
- [ ] Verify `APP_KEY` is generated separately for each installation.
- [ ] Verify database credentials are supplied through environment variables.
- [ ] Verify development and production configuration are clearly distinguished.
- [ ] Keep debug mode limited to development.
- [ ] Prepare `APP_DEBUG=false` for production.
- [ ] Verify environment-specific API URLs.

### COR-9b — Network and session security
- [ ] Avoid exposing MySQL unnecessarily.
- [ ] Review CORS allowed origins.
- [ ] Review Sanctum stateful domains.
- [ ] Review session-cookie settings.
- [ ] Prepare secure cookies for HTTPS deployment.
- [ ] Preserve HTTP compatibility for the local development environment.
- [ ] Review cookie lifetime and session configuration.
- [ ] Verify CSRF protection.
- [ ] Verify rate limiting.

### COR-9c — Production readiness
- [ ] Verify React production build.
- [ ] Review Laravel configuration caching compatibility.
- [ ] Review Laravel logging configuration.
- [ ] Verify that sensitive exception details remain server-side.
- [ ] Review dependency security advisories.
- [ ] Document any vulnerabilities requiring a separately approved dependency update.
- [ ] Document HTTPS requirements.
- [ ] Document database backup and restoration procedures.

You do not need to actually deploy KONTA publicly to complete these configuration improvements.

---

# COR-10 — Vérification globale et clôture
This is the final integrated verification, not another audit that restarts the whole project.

### COR-10a — Static verification
- [ ] PHP syntax checks.
- [ ] Composer manifest validation.
- [ ] Laravel route inspection.
- [ ] Frontend lint.
- [ ] Frontend production build.
- [ ] Git diff validation.
- [ ] Review changed files for accidental modifications.

### COR-10b — Functional verification
- [ ] **Authentification** — Registration, login, refresh, logout.
- [ ] **Paramètres** — Profile modification and appearance.
- [ ] **Comptes** — Creation, modification and deletion restrictions.
- [ ] **Journaux** — Five fixed journals.
- [ ] **Écritures** — Balanced drafts, modification and deletion.
- [ ] **Validation** — Definitive numbering and immutability.
- [ ] **Contrepassation** — Exact inverse entries.
- [ ] **Tableau de bord** — Correct accounting indicators.
- [ ] **Journal comptable** — Validated entries and printing.
- [ ] **Grand livre** — Opening, running and closing balances.
- [ ] **Balance** — Opening, movements and closing amounts.
- [ ] **TVA** — Preview, generation, history and printing.

### COR-10c — Security and accounting verification
- [ ] Verify private workspace isolation.
- [ ] Verify cross-user restrictions.
- [ ] Verify stale-session protections.
- [ ] Verify concurrent modification protections.
- [ ] Verify validated-entry immutability.
- [ ] Verify definitive numbering.
- [ ] Verify exact reversal movements.
- [ ] Verify monetary precision.
- [ ] Verify TVA snapshot immutability.
- [ ] Verify uncertain API outcomes are handled safely.
- [ ] Run the relevant focused regression tests.
- [ ] Perform manual live verification in the isolated environment.

Use focused regression tests and short live checks. A broader final run is optional if justified and safe; do not repeat complete suites after each phase. Record unverified scenarios explicitly.

### COR-10d — Final documentation and closure
- [ ] Update the main README.
- [ ] Document the six business entities.
- [ ] Document the API endpoints.
- [ ] Document the accounting lifecycle.
- [ ] Document the TVA limitations.
- [ ] Remove obsolete or contradictory application documentation.
- [ ] Record all final correction decisions.
- [ ] Record actual verification results and remaining limitations.

---

# Coverage of retained audit findings
All retained audit findings are mapped below. B02 (editor/PHP), B06 (normal installation versus isolation guard) and B13 (startup ordering) are outside this revised scope; no claim is made that pushing or merging resolves them.

| Finding                                  | Correction step |
| ---------------------------------------- | --------------- |
| B01 — Password test contradiction        | COR-2a          |
| B03 — Expected-user protection           | COR-2b          |
| B04 — Stale-session verification         | COR-2c          |
| B05 — Duplicate TVA generations          | COR-7b          |
| B07 — Deployment hardening               | COR-9           |
| B08 — Account classification             | COR-3a          |
| B09 — Unexpected API fields              | COR-3b          |
| B10 — Historical calculation performance | COR-6a          |
| B11 — Timestamp precision                | COR-6b          |
| B12 — Unused Laravel scaffolding         | COR-5           |
| B14 — French localization                | COR-4b          |
| B15 — Login input and timing             | COR-2d          |
| NEW-01 — Conflict messages               | COR-4a          |
| NEW-02 — Historical TVA period labels    | COR-7c          |
| NEW-03 — Disabled TVA generation         | COR-7b          |
| Unused imports                           | COR-5a          |
| Duplicated reference validation          | COR-5b          |
| Incomplete TVA printing                  | COR-7d          |
| TVA loading and history states           | COR-7c          |

# What must remain unchanged
Even while simplifying everything, these components are essential.

| Component                         | Decision |
| --------------------------------- | -------- |
| React JS                          | Keep     |
| Laravel                           | Keep     |
| MySQL                             | Keep     |
| Docker                            | Keep     |
| Sanctum                           | Keep     |
| Eloquent ORM                      | Keep     |
| Six business models               | Keep     |
| Accounting DTOs                   | Keep     |
| Accounting rules helpers          | Keep     |
| Transactions                      | Keep     |
| Ownership locks                   | Keep     |
| Revision protection               | Keep     |
| Database constraints              | Keep     |
| Integer centimes                  | Keep     |
| Validated-entry lifecycle         | Keep     |
| Reversal integrity                | Keep     |
| Historical TVA snapshots          | Keep     |
| Original interface and animations | Keep     |

## Closure

**Execution order:** COR-2 → COR-3 → COR-4 → COR-5 → COR-6 → COR-7 → COR-9 → COR-10.

After each phase, report the corrections, files changed, simplifications, preserved behavior, checks actually performed and any remaining limitations. Do not reopen completed phases without a demonstrated defect.

**Final verdict:** ready for delivery only after successful verification of the retained application scope. This roadmap does not certify infrastructure or installation readiness, which is excluded by request.
