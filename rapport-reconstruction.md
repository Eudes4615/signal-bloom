# Reconstruction de Signal Bloom — compte rendu

**Date :** 6 décembre 2026  
**Base :** copie auditée dans `/home/ubuntu/signal-bloom-audit`. Le ZIP original reçu demeure inchangé.  
**Statut :** reconstruction de l’expérience et de la présentation réalisée dans cette copie; aucun upload ou déploiement Reddit n’a été effectué.

## Direction retenue

Le jeu reste une application Reddit Devvit Web utilisant React, Hono et Redis. Les règles n’ont pas été remplacées : le joueur oriente les miroirs, lance le faisceau, vise les trois récepteurs, cherche le par et peut rejouer; classement, série, constellation et partage restent présents. Les correctifs d’audit serveur/client sont conservés. La reconstruction vise une présentation plus mémorable pour le jury sans transformer le projet en jeu web autonome ni annoncer de fonction absente.

## Changements reconstruits

- **Écran d’entrée du post :** panneau cosmique plus affirmé, signature de marque (« Trace the signal. Wake the Bloom. »), métriques exactes (un puzzle partagé, trois récepteurs, une étincelle par jour) et appel à l’action plus visible.
- **Écran de jeu :** nouvelle hiérarchie avec une voix spécifique à Signal Bloom, le nombre réel de miroirs, le statut de transmission, un plateau agrandi et un panneau de commande séparé sur ordinateur. L’objectif et l’état de la constellation communautaire sont visibles sans devoir changer d’onglet.
- **Finition anti-template :** les icônes unicode génériques des onglets ont été remplacées par trois glyphes SVG dessinés pour les vues Jeu, Classement et Profil; l’aide initiale décrit précisément le trajet du faisceau, et le badge de série reprend l’étoile du jeu plutôt qu’un emoji standard. Les libellés « transmission », « relais » et « constellation » unifient les textes autour du vocabulaire du jeu.
- **Mobile et accessibilité :** passage en une colonne sur petit écran, contrôles tactiles conservés, états de focus visibles, réduction des animations selon `prefers-reduced-motion` et suppression du blocage du zoom dans les deux documents HTML.
- **Présentation fidèle :** le texte d’accueil évite la promesse d’un nombre infini d’essais et précise qu’une étincelle est disponible par jour.
- **Correctifs d’audit intégrés :** `SET NX` pour le démarrage idempotent et le verrou de partage, transactions Redis surveillées pour meilleur score/étincelle/série, protection du replay, date quotidienne cohérente et tolérance au franchissement de minuit UTC pour une tentative commencée la veille.

## Vérifications exécutées après reconstruction

- `npm run test:unit` : 12 réussis, aucun échec.
- `npm run test:types` : réussi.
- `npm run lint` : réussi.
- `npm run build` : réussi.
- `npx prettier --check` sur toutes les sources, tests et rapports concernés (client, serveur, données, tests, README et rapports) : réussi. Le contrôle global du dépôt signale séparément quatre fichiers de base hors périmètre (`devvit.json`, `package.json`, `plan.md`, `TODO.md`) non conformes au format Prettier; ils n’ont pas été reformattés pour éviter des modifications sans rapport avec la reconstruction.
- Prévisualisation statique de la build compilée : l’écran jeu et l’écran d’accueil se sont rendus dans le navigateur cloud. L’écran jeu montre le mode « Offline » parce que le serveur/API Devvit n’est pas simulé par cette prévisualisation.

## Limites explicites

La commande officielle `npm run dev` a compilé le client et le serveur, puis a demandé une authentification Reddit via OAuth pour le playtest. Cette autorisation n’a pas été accordée dans cette session; la prévisualisation Devvit authentifiée, les soumissions Redis, les commentaires réels, la concurrence en production et le rendu dans le post Reddit ne sont donc pas certifiés. Aucun commentaire ni publication n’a été créé, et aucun déploiement n’a été lancé.

Le serveur vérifie la route finale et la plausibilité distance/parité du compte de rotations, mais il n’enregistre pas l’historique réel des gestes. Cette limite d’intégrité reste documentée dans le rapport d’audit et le plan Devpost. L’audit des dépendances a signalé des vulnérabilités; aucune mise à jour automatique n’a été appliquée.

## Fichiers principaux modifiés

`src/client/splash.tsx`, `src/client/game.tsx`, `src/client/index.css`, `src/client/game.html`, `src/client/splash.html`; les correctifs serveur et données de l’audit restent dans `src/server/routes/api.ts`, `src/shared/puzzle.ts` et `src/shared/streak.ts`.
