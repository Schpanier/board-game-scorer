# Board Game Scorer — Compteur de points

Appli web pour tenir la feuille de score de jeux de cartes à plis, directement sur la table
de jeu depuis un téléphone. **Wizard** (3 à 6 joueurs) et **Skull King** (2 à 8 joueurs) sont
disponibles ; l'architecture est conçue pour ajouter un jeu sans retoucher les existants.

**Démo :** https://schpanier.github.io/board-game-scorer/

**Stack :** Angular 22 (composants standalone, signals, routes lazy-loadées, sans NgModules ni
NgRx) · TypeScript · Vitest · Playwright · GitHub Actions → GitHub Pages. Pas de backend pour
l'instant : la persistance passe par une abstraction `GameStateStore` (implémentation
`localStorage`), prévue pour accueillir une API Spring Boot plus tard.

## Points d'architecture

- **Moteur multi-jeux générique** (`core/`) : une partie = une `GameSession` (joueurs, manches,
  phases), un jeu = une `GameDefinition` (nombre de manches, phases, calcul des scores,
  validation). Ajouter un jeu = une entrée de manifeste + une route lazy.
- **Règles en fonctions pures**, testées unitairement, séparées des composants qui ne font
  que de l'affichage au-dessus de services à base de signals.
- **Un faux jeu « fixture »**, hors du menu, sert de test de non-régression du moteur lui-même.
- **Tests de bout en bout** Playwright : parties complètes, correction d'une manche passée,
  dialogues de confirmation, absence d'erreurs console.

## Fonctionnalités communes

- Configuration de la partie : nombre de joueurs (selon le jeu) et noms, avec vérification
  des doublons et sauvegarde du brouillon de configuration.
- À chaque manche : saisie des mises/prédictions puis des plis réellement remportés (le
  total doit correspondre au nombre de cartes distribuées). Validation visible en direct,
  pas de correction silencieuse.
- Feuille de score manche par manche avec total cumulé, modifiable : cliquer sur le numéro
  d'une manche passée permet de la corriger, ce qui recalcule son score et se répercute
  automatiquement sur les totaux et le classement.
- Deux façons de terminer une partie : "Terminer la partie" (arrête au stade actuel et
  affiche le classement des manches déjà jouées) ou "Nouvelle partie" (abandonne et
  recommence).
- Classement final à la fin de la partie (avec égalité possible), avec un récapitulatif
  manche par manche en lecture seule.
- Sauvegarde automatique de la partie en cours dans le navigateur (`localStorage`) :
  un rechargement de page ne fait pas perdre la partie en cours.
- L'onglet du navigateur (titre + favicon) reflète le jeu en cours.

## Wizard

- Nombre de manches calculé automatiquement (`60 / nombre de joueurs`).
- Règle du donneur : son annonce ne peut pas rendre le total des annonces égal au nombre
  de cartes distribuées.
- Calcul des scores selon les règles officielles :
  - prédiction correcte : `20 + 10 × plis remportés`
  - prédiction incorrecte : `-10 × écart entre la prédiction et le résultat`

## Skull King

- 10 manches fixes, de 1 à 10 cartes distribuées.
- Pas de règle du donneur : aucune contrainte sur les mises elles-mêmes.
- Calcul des scores :
  - mise à 0 réussie (0 pli) : `+10 × cartes distribuées`
  - mise à 0 ratée (1+ plis) : `-10 × cartes distribuées`
  - mise > 0 réussie : `+20 × mise`
  - mise > 0 ratée : `-10 × écart entre la mise et le résultat`
  - points bonus (14, capture de Pirate/Sirène/Skull King) saisis manuellement et ajoutés
    au score, que la mise soit réussie ou non.

## Structure du projet

```
web/            Application Angular (le workspace vit ici, pas à la racine, pour
                 laisser la place à un futur module backend en frère de web/)
  src/app/core/              Abstraction générique multi-jeux (GameDefinition, GameSession,
                              persistance, classement) — voir web/STYLE.md pour les choix de style
  src/app/games/wizard/      Règles et écrans spécifiques à Wizard
  src/app/games/skull-king/  Règles et écrans spécifiques à Skull King
  src/app/shared/            Composants réutilisables entre jeux (saisie des joueurs, dialogue
                              de confirmation)
  e2e/                       Tests de bout en bout (Playwright)
.github/workflows/deploy.yml   Déploiement GitHub Pages sur chaque push sur main
```

## Développement

```
cd web
npm install
npm start        # serveur de dev (ng serve)
npm test         # tests unitaires (Vitest, via le builder Angular)
npm run e2e      # tests de bout en bout (Playwright, démarre son propre serveur)
npm run build    # build de production
```
