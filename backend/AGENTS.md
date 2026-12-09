# KONTA V2 — consignes backend

- Travailler dans `C:\Users\thinkpad\konta` sur `main`. Le worktree `konta-phase3-test` et la branche `konta-v2` sont des sauvegardes temporaires. Préserver les modifications existantes et les fichiers privés. Aucun commit/push/merge/reset sans instruction explicite.
- Suivre [la procédure de référence](../V2_ISOLATION.md) et le périmètre demandé ; [le README backend](README.md) présente les sources. Les deux piles partagent les sources, jamais les bases/volumes/réseaux.
- Protéger `konta_db`, la fixture legacy, les volumes et les fichiers privés. INT-4 a appliqué les quatre migrations approuvées ; tout upgrade futur nécessite une nouvelle autorisation. Le démarrage sert uniquement l'application, sans migrations ni installation.
- Garder Artisan, TestCase, preflight et gardes live. Ne pas contourner un refus. Les tests MySQL écrivent uniquement dans la cible isolée vérifiée après autorisation ; jamais dans la fixture protégée.
- Utiliser PHP/Composer dans Docker et les lockfiles existants. Préserver les réglages VS Code fonctionnels. Ne pas installer Boost ni mettre à jour les dépendances automatiquement. Aucun secret ou identifiant de session dans les sorties.
- Limiter les vérifications au changement demandé, ne pas lancer de suite complète automatiquement et ne pas traiter un autre élément COR sans demande.
