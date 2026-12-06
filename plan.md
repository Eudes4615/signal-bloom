# Signal Bloom — plan d’implémentation

## Périmètre validé
Signal Bloom est un puzzle quotidien natif Reddit. Tous les joueurs reçoivent la même grille du jour. Ils tournent des miroirs pour guider un faisceau vers trois récepteurs. Une résolution ajoute au plus une étincelle à la constellation collective du post.

Le MVP vise Devvit Web et Interactive Posts avec React côté client, Hono côté serveur et Redis pour l’état communautaire. Il ne dépend pas du temps réel, d’un compte externe, d’un générateur procédural ni d’un leaderboard complexe.

## Architecture
- `src/shared/puzzle.ts` : définition déterministe du puzzle et simulateur partagé client/serveur.
- `src/client/game.tsx` : interface du plateau, contrôles, chronomètre, états de jeu et carte de résultat.
- `src/client/index.css` : identité visuelle sombre, constellation lumineuse, responsive mobile-first et états accessibles.
- `src/server/routes/api.ts` : initialisation du post et validation côté serveur de la solution, du meilleur score et de l’étincelle idempotente.
- `src/shared/api.ts` : contrats JSON entre client et serveur.
- `README.md` : description et instructions de déploiement/test Devvit.

## Design
Trois directions considérées :
1. « Observatoire nocturne » — 0,06 : fond bleu nuit, lignes orbitales et lumière cyan.
2. « Laboratoire néon » — 0,03 : panneaux très contrastés, accents acides et instrumentation dense.
3. « Papier astronomique » — 0,08 : cartes ivoire, encre et constellations fines.

Direction choisie : **Observatoire nocturne**.

- Mouvement : interface d’observatoire spatial calme, précise et chaleureuse.
- Principes : lisibilité immédiate, lumière comme feedback, profondeur par halos courts, aucun décor qui gêne la manipulation.
- Couleurs : bleu nuit pour la concentration, cyan pour le faisceau, ambre pour les récepteurs, rose-violet pour la communauté.
- Mise en page : en-tête compact, plateau centré dans une carte instrument, résultat et progression sous le plateau.
- Signatures : halo du faisceau, ligne orbitale autour du plateau, constellation collective composée de points d’étincelle.
- Interaction : tap sur un miroir pour le faire pivoter d’un quart de tour; le bouton de lancement révèle le trajet en une animation brève.
- Animation : faisceau de 350 ms maximum, succès avec impulsion des récepteurs, respect de `prefers-reduced-motion`.
- Typographie : system sans-serif pour la lisibilité, chiffres tabulaires pour rotations/temps.
- Voix : directe, encourageante, sans jargon. Exemples : « Alimente les trois étoiles. » et « Une étincelle de plus pour la constellation. »
- Marque : mot-symbole Signal Bloom accompagné d’une étoile à quatre rayons traversée par un faisceau.
- Couleur signature : cyan électrique `#62f4e6`.

## Limites
Le leaderboard complet, les puzzles multiples administrables, les commentaires automatiques, les sons, les comptes d’expérience et la génération procédurale restent hors MVP. La publication réelle, le subreddit de démo et l’authentification Devvit devront être effectués avec un compte Reddit/Devvit.
