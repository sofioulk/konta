# KONTA V2 — consignes backend

- Travailler dans `C:\Users\thinkpad\konta-phase3-test`, branche `konta-v2`. Préserver les modifications/suppressions existantes. Aucun commit/push/merge/reset sans instruction explicite.
- Suivre [la procédure isolée de référence](../V2_ISOLATION.md) et le périmètre demandé ; [le README backend](README.md) présente les sources.
- Ne pas modifier l'original `C:\Users\thinkpad\konta`, `konta_db`, ses volumes ou ses fichiers privés. Ne pas lancer le Compose normal ici.
- Garder Artisan, TestCase, preflight et gardes live. Ne pas contourner un refus. Migration/seed/reset et tests écrivant dans MySQL nécessitent une autorisation explicite et une cible isolée vérifiée ; la fixture legacy reste protégée.
- Utiliser PHP/Composer du conteneur isolé et le lockfile. Ne pas installer Boost, mettre à jour les dépendances ou ajouter des outils automatiquement. Aucun environnement privé, mot de passe, clé ou identifiant de session dans les sorties.
- Limiter les vérifications au changement demandé, distinguer inspection/exécution et ne pas commencer un autre lot sans demande.
