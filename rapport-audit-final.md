# Rapport d’audit final — Signal Bloom

**Date :** 6 décembre 2026  
**Périmètre :** copie extraite de `/home/ubuntu/upload/signal-bloom.zip` dans `/home/ubuntu/signal-bloom-audit`. L’archive originale n’a pas été modifiée. Le rapport porte sur le code source et les tests locaux; il ne vaut pas certification de l’environnement Reddit en production.

## Synthèse

La version auditée possède un noyau de jeu cohérent : 21 grilles empaquetées (14 de 8×8 et 7 de 9×9), chacune avec 9 à 12 miroirs; le solveur local trouve exactement une solution par grille. Les tests confirment aussi que le mode de sélection épinglée/test est désactivé.

Les principaux risques constatés concernaient la réinitialisation du chrono par appels répétés à `/start`, les courses entre soumissions qui pouvaient modifier le meilleur score ou compter plusieurs étincelles, les commentaires Reddit concurrents, ainsi que la cohérence du puzzle près de minuit UTC. Des corrections ciblées ont été apportées dans la copie d’audit. Elles n’ajoutent aucune mécanique de jeu et ne changent pas la structure visuelle. Les tests locaux passent, mais la concurrence réelle Redis, les commentaires Reddit et les parcours UI authentifiés n’ont pas pu être testés dans cette session.

## Constats et corrections

### Scores, rotations et chronomètre

- **Constat :** le client transmet le nombre de rotations. Le serveur rejoue et valide la configuration finale, mais ne conserve pas l’historique des gestes. Un utilisateur techniquement averti peut donc falsifier le nombre tant que celui-ci reste plausible au regard de la distance minimale et de la parité de la solution. La validation serveur ne prouve pas le nombre réel de clics.
- **Correction/documentation :** le plan Devpost a été rectifié pour décrire précisément cette limite; le README parle désormais de validation de plausibilité plutôt que d’une preuve du compteur.
- **Constat :** un appel direct et répété à `/start` pouvait auparavant remplacer l’heure de départ.
- **Correction :** `/start` utilise désormais une écriture Redis `SET NX` avec expiration; un appel répétitif ne remplace pas l’heure de départ. Le client coalesce les appels de démarrage concurrents et efface sa référence de requête après chaque soumission afin qu’un retry puisse créer un nouveau départ si nécessaire.
- **Protection des tentatives :** une soumission authentifiée est refusée en l’absence de départ serveur actif. Après une victoire, la clé de départ est supprimée; un replay normal peut recommencer une tentative, tandis qu’une soumission répétée sans nouveau départ est rejetée. Le meilleur score est conservé et ne régresse pas.
- **Limite résiduelle :** le temps serveur commence au premier miroir touché, mais il reste possible de créer une tentative neuve par replay; le nombre de gestes n’est pas vérifié côté serveur.

### Constellation, classement et concurrence

- Le meilleur score est mis à jour par transaction Redis surveillée (`WATCH`/`MULTI`), en réessayant les conflits; les scores égaux ou moins bons ne remplacent pas le meilleur existant.
- L’étincelle est protégée par une transaction surveillée sur la clé joueur/jour : l’incrément collectif et le marqueur individuel sont écrits ensemble, ce qui évite le double comptage lors de soumissions simultanées.
- La série est monotone et mise à jour par transaction surveillée; une requête retardée d’un jour antérieur ne fait pas reculer le dernier jour joué.
- Le partage en commentaire réserve une clé quotidienne avec `SET NX` avant l’appel Reddit, afin qu’une seconde requête concurrente ne publie pas un doublon. En cas d’incertitude après l’appel Reddit, l’interface demande de vérifier les commentaires plutôt que de retenter aveuglément.
- **Non vérifié en environnement réel :** aucune charge concurrente n’a été dirigée vers un Redis Devvit authentifié. Ces garanties sont examinées dans le code et couvertes indirectement par la compilation, mais elles ne sont pas certifiées par un test d’intégration Redis.

### Passage à minuit UTC

- Les handlers `/init`, `/submit` et `/share` capturent une seule date de référence au début de leur requête et en dérivent les clés/puzzle utilisés par cette opération.
- Une tentative commencée juste avant minuit peut être terminée avec le puzzle de la veille jusqu’à la limite du chrono serveur; une nouvelle tentative utilise le puzzle du nouveau jour. Cela évite qu’une soumission légitime commencée à 23:59:59 soit évaluée contre une autre grille.
- Le test unitaire de sélection couvre les changements de date et `previousDay` couvre les fins de mois et d’année. **Le handler HTTP complet n’a pas été simulé à 23:59:59/00:00:00** faute de Redis/Devvit de test; ce cas doit être validé en intégration avant une affirmation de couverture de production.

### Documentation et présentation

- Le README annonce désormais le nombre, la distribution des dimensions et la plage de miroirs observés dans les données empaquetées, ainsi que l’unicité confirmée par le test du solveur.
- Le README précise que les tests unitaires ne couvrent pas les routes API/Redis.
- Le plan Devpost ne prétend plus que le serveur prouve le nombre de gestes : il décrit la vérification de la route, de la distance/parité et du temps côté serveur.
- Aucun commentaire n’a été posté sur Reddit pendant l’audit. La démo publique chargée dans le navigateur non connecté présentait une zone de jeu blanche, ce qui ne permettait pas un parcours interactif fiable.

## Tests réellement exécutés

Sur `/home/ubuntu/signal-bloom-audit`, avec Node 22.23.4 (le projet déclare Node ≥24) et les dépendances installées depuis le lockfile :

- `npm run test:unit` — **12 tests réussis**, 0 échec. Couverture : 21 identifiants, structure/dimensions, unicité des solutions, règles de rotations, sélection quotidienne, calcul des séries et génération du commentaire.
- `npm run test:types` — **réussi** (`tsc --build`).
- `npm run lint` — **réussi**.
- `npm run build` — **réussi** (`vite build`).
- `npm audit` — l’audit initial des dépendances a signalé **41 vulnérabilités au total**, dont **33 encore présentes avec les dépendances de développement omises**, comprenant une vulnérabilité critique transitive. Aucun correctif automatique ni changement de dépendances n’a été appliqué; il faut examiner le lockfile et la compatibilité Devvit avant toute mise à jour.

## Tests demandés non exécutés / non attestés

- Résolution interactive normale/parfaite, soumission invalide et replay via l’interface authentifiée : non exécutés contre le runtime Reddit/Redis.
- Commentaire Reddit réel, classement/profil réel, deuxième contribution le même jour et concurrence de deux requêtes : non exécutés en production ou sur un Redis de test.
- Affichage mobile et ordinateur dans la version déployée : non validé, car la démo observée rendait la zone de jeu blanche dans le navigateur public déconnecté.
- Scénario HTTP exact du changement de date : logique ajoutée et tests unitaires voisins passés, mais aucun test d’intégration avec horloge contrôlée et Redis.

## Fichiers touchés dans la copie d’audit

`src/server/routes/api.ts`, `src/client/game.tsx`, `src/client/index.css`, `src/shared/puzzle.ts`, `src/shared/puzzle.test.ts`, `src/shared/streak.ts`, `src/shared/streak.test.ts`, `README.md` et le plan de soumission `/home/ubuntu/signal-bloom-devpost-plan.md`.

## Conclusion

La copie auditée compile et passe ses tests locaux. Les corrections réduisent les risques de réinitialisation du chrono, de double étincelle, de régression du meilleur score, de régression de série et de doublon de commentaire. Le point d’intégrité qui demeure est explicite : le serveur contrôle la route et la plausibilité du score, pas l’historique réel des clics. Avant soumission, il reste recommandé d’exécuter les tests d’intégration dans l’environnement Devvit authentifié, de vérifier le rendu de la démo sur mobile et ordinateur, et d’évaluer séparément les vulnérabilités npm.
