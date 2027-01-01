# Nouvelle interface : à prévoir au moment de coder

Notes prises pendant les maquettes de `docs/prototypes/`. Une case cochée est faite dans l'éditeur.
Règle générale : **le format des projets ne change pas**, sauf les points marqués « Données ».

## À corriger dans l'éditeur actuel

- [ ] **Textes jamais proposés à la traduction** (`src/project/extractTranslatableStrings.js`) : réactions (events et automatisations), écrans de fin, courts textes affichés par les applis, blocs « recherche » et « case à remplir ». À vérifier en même temps : sont-ils bien traduits à l'exécution ? Certains ne passent pas par `translateStory()`.
- [ ] **« [object Object] »** dans le panneau Variables de la page Applis, pour un champ de fiche de type liste (`VariableInspectorPanel.vue`).

- [x] La vérification du projet ignorait les conditions portant sur une fiche et croyait la suite « sans condition ».

## Données et conversions

- [ ] **Données** : phrase « Si non » pour une information oui/non (« Nora ne te fait pas confiance »). Il n'existe qu'un seul libellé aujourd'hui. Champ facultatif, avec une phrase par défaut pour les anciens projets.
- [ ] **Conversion** : un bouton d'appli qui joue directement des étapes (`triggerEntry`) passe par une réaction. Convertir les projets existants, ou continuer à lire l'ancienne forme.
- [ ] Une suite d'actions d'un bouton (`sequence`) devient une simple liste d'actions. Une seule action : garder la forme actuelle.
- [ ] Condition posée sur une conversation entière : recopiée sur chaque message à l'enregistrement (validé).
- [ ] Scène (repli de plusieurs étapes sous un titre) et position des chapitres sur le plan : vérifier où les enregistrer sans gêner le moteur.

## Limites du moteur à respecter

- Un SMS a un seul contact. Les groupes n'existent que sur Pixly et dans les applis créées (voir issue #26).
- Photo du téléphone et photo Pixly sont deux champs séparés.
- « Texte à l'écran » et « Ouvrir une appli » : seulement dans une réaction déclenchée par une condition.
- Limite de répétition : seulement pour ces mêmes réactions. Les autres se répètent à chaque fois.
- Une information n'a pas de valeur de départ : non ou 0.
- Une fenêtre (`sheet`) ne s'ouvre que depuis l'écran où elle est placée.
- Le choix des langues est limité à celles du moteur (`SUPPORTED_LOCALES`).

## Fonctions à ajouter

### Menu et position
- [x] Menu de gauche fixe : 6 parties, jamais de contenu du jeu dedans. Sous-parties en onglets en haut.
- [x] Chemin toujours visible pour un chapitre (Histoire › La longue nuit), avec un bouton pour passer à un autre.
- [ ] Même chemin pour une appli, une réaction (fait pour un personnage) : à faire avec chaque page, quand sa liste de gauche disparaît.
- [x] Bouton « Retour à … » après une recherche. Il remet exactement l'écran quitté.
- [x] Même bouton pour les liens « Où est-ce utilisé ? » (fait sur la page Personnages, à reprendre ailleurs).
- [x] Nouvelles couleurs et polices dans tout l'éditeur. Le téléphone garde celles du jeu.

### Histoire : plan des chapitres
- [x] Tout se fait sur le plan : ajouter une suite (bouton + ou en tirant), poser sa condition sur l'étiquette, changer l'ordre, modifier une fin.
- [x] La première suite qui convient est prise : une nouvelle suite se place donc avant le « Sinon ».
- [x] Signaler « Et sinon ? » quand toutes les suites ont une condition, et une suite sans condition qui cache les suivantes.
- [x] Position des chapitres et nom des suites : déjà dans le format actuel (`position`, `next[].label`).
- [x] Conditions en phrases (`ConditionSentences.vue`, `src/project/conditions.js`), sur les 32 conditions d'un vrai projet sans différence.
- [ ] Utiliser ces phrases partout à la place de `RequiresBuilder.vue` (étapes, réponses, réactions, applis), puis le supprimer.
- [ ] « Et sinon ? » s'affiche même si les conditions couvrent tous les cas (oui / non) : ne pas alerter dans ce cas.
- [ ] Annuler (Ctrl Z) sur le plan : aujourd'hui, seuls « Retirer » et « Ranger » proposent « Annuler ».

### Histoire : un chapitre en schéma
- [x] Afficher : conversations, répliques du joueur, choix et branches, scènes, suite du chapitre (`src/project/chapterFlow.js`, `ChapterFlow.vue`). Un choix à réponse unique est une réplique du joueur.
- [x] Écrire dedans : messages, réponses, ajout, déplacement et suppression d’étapes, scènes, changement de conversation (`src/project/chapterEdit.js`).
- [x] Régler chaque étape, message, réponse, geste et fin dans une bulle, une ligne = un réglage (`StepSettings.vue`). Ouvrir une bulle ne change rien au chapitre.
- [x] Conséquences en phrases (`EffectSentences.vue`, `src/project/effects.js`), comme les conditions.
- [x] Choisir une image ou un son dans les fichiers du projet, avec vignettes (`AssetPick.vue`).
- [x] Poser une condition sur une réplique du joueur n’emporte pas les réponses rangées dedans.
- [ ] Coller un dialogue entier (« Nora : … ») et déplacer une étape au clavier.
- [ ] Retirer la vue « Liste » quand le schéma est validé à l’usage. `TimelineEditor.vue` et ses formulaires servent encore aux réactions : les supprimer avec cette page.
- [ ] « Vidéo courte » n’affiche que des images dans le jeu (`ReelsScreen.vue`) : lire une vraie vidéo, ou changer ce nom.
- [ ] `ChapterEndScreenForm.vue` ajoute un `endScreen` vide au chapitre dès qu’il s’affiche (vue Liste) : disparaît avec elle.

### Personnages
- [x] Une seule page : tout le monde en cartes, puis la fiche modifiée directement comme le joueur la verra (`PeoplePage.vue`). Groupes sur la même page.
- [x] « Où apparaît… » avec un lien vers chaque passage, qui s’ouvre et s’entoure dans le schéma (`src/project/personUses.js`).
- [x] Suppression refusée si le nom sert encore. L’ancienne vérification oubliait les conversations Pixly à deux, les réactions, les applis et les sauts dans le temps.
- [ ] « Remplacer partout par… » : touche plusieurs fichiers à la fois, prévoir une annulation qui les remet tous.

### Images et sons
- [ ] Renommer, déplacer et remplacer un fichier en mettant à jour tous ses usages. Aujourd'hui : importer, créer un dossier, supprimer.
- [ ] Lister chaque endroit où un fichier sert, avec un lien. `collectAssetPaths()` donne déjà les chemins.
- [ ] Afficher les fichiers introuvables, supprimer tous les inutilisés d'un coup, déposer des fichiers par glisser.
- [ ] Choisir un fichier du projet dans une grille de vignettes, au lieu de la fenêtre du système.

### Traductions
- [ ] Ordre de l'histoire avec le nom de celui qui parle, au lieu de l'ordre alphabétique.
- [ ] Quand une phrase française change, proposer de réutiliser son ancienne traduction.
- [ ] Prévenir si une valeur comme `{argent}` manque dans la traduction.

### Téléphone
- [x] Apparence : les vrais écrans du jeu en petit, réglés dessous (`PhoneLook.vue`, `PhoneGlimpse.vue`).
- [x] Applis : ranger (glisser ou flèches), masquer, créer, importer, exporter (`PhoneApps.vue`). Sons (`PhoneSounds.vue`).
- [x] Réglages du jeu (titre, icône, premier chapitre, contenu adulte, crédits) dans le menu du projet.
- [x] « Déjà présent au début » : conversations, publications, vidéos et photos modifiées sur le téléphone (`PhoneSeed.vue`, `SeedTalk.vue`, `SeedFeed.vue`).
- [x] Modifier un bloc directement sur le téléphone, le glisser d'un cadre à l'autre, placer les lieux sur le plan (`AppBuilder.vue` ; les blocs sont ceux du jeu, rendus modifiables par `blockEditor`).
- [ ] Actions des blocs en phrases, à la place de `BlockActionEditor.vue` (encore l'ancien formulaire dans la bulle).
- [x] Prévenir quand une appli masquée est encore utilisée par l'histoire.
- [ ] Signaler un écran ou une fenêtre que rien n'ouvre.
- [x] Reprendre le style d'une autre appli.
- [ ] Modèles de départ pour une nouvelle appli.
- [ ] Renommer une appli met à jour ses usages.

### Conditions et réactions
- [ ] Relier une information à l'histoire depuis sa fiche : choisir la réponse qui la change, puis le passage qui en dépend.
- [ ] Placer un geste dans un chapitre depuis la page Gestes.
- [ ] Signaler ce qui est inutilisé, jamais lu, ou jamais changé.
- [ ] Conditions et conséquences portant sur les champs des fiches : le moteur sait le faire, la maquette n'en montre qu'un exemple.

### Partout
- [ ] Annuler et rétablir sur toutes les pages.
- [ ] Recherche commune : phrases, personnages, applis, réactions, fichiers.
- [ ] « Où est-ce utilisé ? » et blocage de la suppression tant qu'un élément sert.
- [ ] Renommer un élément met à jour tous ses usages.

## Simulé dans les maquettes

Import et export d'une appli ou d'un style, choix d'un fichier sur l'ordinateur, sons, création du jeu, essai sur téléphone.

## Documentation

- [ ] `docs/ui-ux-guidelines.md` décrit encore l'ancienne idée « script ». Le réécrire autour du schéma, en gardant les numéros des sections 2, 3, 4 et 6, cités dans le code.
- [ ] Corriger deux chiffres de ce guide : les choix s'imbriquent sur 2 niveaux (pas 4), et la plupart des choix n'ont qu'une réponse.
- [ ] `docs/prototypes/` : supprimer les maquettes dépassées (`writing-screen.html`, `directions.html`, `chapter-diagram.html`) et le lien du guide vers la première.
