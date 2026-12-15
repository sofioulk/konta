# KONTA — Consignes backend

- Respecter le périmètre demandé et préserver les modifications préexistantes. Aucun commit, push, merge ou reset sans instruction explicite.
- Préserver `konta_db`, les bases de test et fixtures protégées, les volumes Docker, les fichiers privés et `APP_KEY`. Ne jamais publier de secret ou d'identifiant de session.
- Le démarrage normal sert uniquement l'application : aucune installation, migration, génération de clé ou remise à zéro automatique. Une migration d'une base existante exige une opération séparée et explicitement autorisée, avec sauvegarde restaurable et cible vérifiée.
- Conserver les gardes Artisan, PHPUnit, preflight et tests navigateur. Ne pas contourner un refus ; les tests MySQL écrivent uniquement dans la cible isolée vérifiée et autorisée.
- Utiliser PHP et Composer dans le conteneur prévu, ainsi que les lockfiles existants. Ne pas mettre à jour les dépendances ou installer des outils supplémentaires automatiquement.
- Limiter les vérifications au changement demandé. Ne pas lancer de suite complète ou d'opérations destructives par défaut.
- Consulter le [README du projet](../README.md), le [README backend](README.md) et la [procédure de test isolé](../docs/TESTING.md).
