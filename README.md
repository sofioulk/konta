# KONTA V2

Application universitaire de comptabilité simplifiée : React/Vite, Laravel, MySQL et Docker. Montants en centimes entiers ; TVA indicative, sans déclaration fiscale officielle.

## Un seul projet, deux environnements

Le projet actif est `C:\Users\thinkpad\konta` sur `main`, avec le code V2 intégré. La branche `konta-v2` et son ancien worktree restent des sauvegardes temporaires ; poursuivre le travail courant uniquement dans le dossier actif.

| | Application normale | Tests optionnels |
|---|---|---|
| Compose / projet | `compose.yaml` / `konta` | `compose.v2.yaml` / `konta-phase3-test` |
| Interface / API | `http://localhost:5173` / `http://localhost:8000` | `http://127.0.0.1:15173` / `http://127.0.0.1:18000` |
| Base / volume MySQL | `konta_db` / `konta_mysql_data` | `konta_phase3_test` / `konta-phase3-test_mysql_data` |
| Secrets privés | `.env` racine et `backend/.env` | `.env.v2`, clé et identifiants distincts |

Les deux configurations montent les mêmes sources dans le dossier actif. Elles conservent des serveurs, utilisateurs, volumes et réseaux distincts. Les noms techniques de test restent inchangés pour préserver les ressources existantes. Ne pas monter les dépendances de test sur les volumes normaux.

**[V2_ISOLATION.md](V2_ISOLATION.md) est la procédure de référence.** Le démarrage sert l'application : aucune installation de dépendances, génération de clé, migration ou remise à zéro automatique. Le Compose normal appelle directement le serveur pour éviter aussi les anciens scripts encore présents dans les images existantes. Les quatre migrations répétées en INT-3 ont été appliquées en INT-4 : dix migrations au total. TEST-001 reste équilibrée, désormais brouillon exclu des rapports validés.

Le Compose normal exige `KONTA_MYSQL_PASSWORD` et `KONTA_MYSQL_ROOT_PASSWORD` dans le fichier privé `.env` (modèle vide : [.env.example](.env.example)). La rotation a été réalisée ; conserver les valeurs privées actuelles, `APP_KEY` et les corrections de configuration intégrées. Ne jamais remplacer les fichiers privés par ceux du worktree V2.

PHP/Composer restent dans Docker, avec les volumes de dépendances existants et les lockfiles. Le graphe verrouillé exige PHP **>= 8.4.1 et < 8.7** ; le PHP Windows 8.2.12 observé ne convient pas. Aucun changement global de PHP, Docker ou VS Code n'est nécessaire à cette intégration.

## Données initiales et repères

Une inscription crée **10 comptes** : 1111, 1117, 3421, 3455, 4411, 4455, 5141, 5161, 6111, 7111 ; **5 journaux** : AC, BQ, CA, OD, VE ; **aucune écriture fictive ni aucun solde initial**. Aucun rétablissement automatique des comptes supprimés. La fixture historique synthétique garde volontairement ses huit comptes.

- [Backend](backend/README.md) : API et persistance.
- [Frontend](frontend/README.md) : interface et contrats actuels.
- [Procédure](V2_ISOLATION.md) : démarrage sans migrations, gardes et vérifications ciblées.

Les audits locaux sont conservés. Le [plan COR](COR_CHECKLIST.md) permet de poursuivre les corrections applicatives restantes, sans les considérer toutes validées par l’intégration. `frontend/scripts/live-api-flow.mjs` reste historique et non supporté ; les anciens tests mock restent désactivés.
