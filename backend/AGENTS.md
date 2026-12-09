# KONTA V2 — consignes backend

- Préparer l'intégration sur `konta-v2` dans `C:\Users\thinkpad\konta-phase3-test` ; la cible finale est `C:\Users\thinkpad\konta` sur `main`. Ne pas fusionner ni changer de dossier avant l'étape autorisée. Préserver les modifications existantes, notamment les credentials locaux de l'original. Aucun commit/push/merge/reset sans instruction explicite.
- Suivre [la procédure de référence](../V2_ISOLATION.md) et le périmètre demandé ; [le README backend](README.md) présente les sources. Les deux piles peuvent partager les sources après intégration, jamais les bases/volumes/réseaux.
- Protéger `konta_db`, la fixture legacy, les volumes et les fichiers privés. Aucun upgrade normal sans approbation INT-3. Le démarrage sert uniquement l'application, sans migrations ni installation.
- Garder Artisan, TestCase, preflight et gardes live. Ne pas contourner un refus. Les tests MySQL écrivent uniquement dans la cible isolée vérifiée après autorisation ; jamais dans la fixture protégée.
- Utiliser PHP/Composer dans Docker et les lockfiles existants. Préserver les réglages VS Code fonctionnels. Ne pas installer Boost ni mettre à jour les dépendances automatiquement. Aucun secret ou identifiant de session dans les sorties.
- Limiter les vérifications au changement demandé, ne pas lancer de suite complète automatiquement et ne pas traiter un autre élément COR sans demande.
