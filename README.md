<div align="center">

# Atelier Proxy

**Composez vos decks Yu-Gi-Oh!, obtenez des cartes proxy en français fidèles aux vraies, et imprimez-les à la taille exacte des cartes officielles (59 × 86 mm).**

Application locale pour Windows (fonctionne aussi sous macOS et Linux) · interface en français · gratuite

![Atelier Proxy : un deck complet, ses cartes composées en français et le panneau d’impression](docs/screenshots/01-atelier.png)

</div>

> [!IMPORTANT]
> Projet de fan, **non affilié à Konami**. Les proxies servent à **tester des decks** entre amis ou chez soi : ils ne sont ni à vendre, ni à utiliser en tournoi officiel. Les cartes, illustrations et marques appartiennent à leurs ayants droit.

## Sommaire

- [Ce que fait l’application](#ce-que-fait-lapplication)
- [Fonctionnalités en images](#fonctionnalités-en-images)
- [Installation (Windows)](#installation-windows)
- [Installation (macOS, Linux ou manuelle)](#installation-macos-linux-ou-manuelle)
- [Votre première impression](#votre-première-impression)
- [Questions fréquentes](#questions-fréquentes)
- [Pour les développeurs](#pour-les-développeurs)
- [Crédits et sources](#crédits-et-sources)

## Ce que fait l’application

- **Cartes en français, recomposées** : chaque carte est redessinée en haute définition avec son texte officiel français (Konami, YGOPRODeck, Yugipedia ou base communautaire, dans cet ordre), son cadre, ses icônes et son illustration. Les cartes sans traduction restent disponibles en anglais, clairement signalées.
- **Impression à taille réelle** : planches A4 de 9 cartes de 59 × 86 mm, fond perdu, repères de coupe, recto-verso avec dos officiels et correction du décalage de l’imprimante, PDF jusqu’à 1 200 ppp.
- **Decks complets** : Main, Extra et Side Deck, glisser-déposer, banlist TCG à jour (et aperçu de la prochaine liste), statistiques, import depuis YGOPRODeck, Master Duel Meta, Dueling Nexus, fichiers `.ydk` et liens `ydke://`.
- **Explorer les decks** des sites communautaires par carte, archétype, nom ou auteur, et les importer en un clic.
- **Tester le deck** sur un plateau solo qui respecte les règles du jeu.
- **Découpe automatique** avec Silhouette, Brother ScanNCut ou Cricut.
- **Sur le téléphone**, à la table : vos decks et le texte de chaque carte, par QR code.

Tout reste sur votre ordinateur : vos decks sont enregistrés localement, avec une sauvegarde automatique quotidienne.

## Fonctionnalités en images

### Le deck et ses cartes, en clair ou en sombre

Recherchez une carte par son nom français ou anglais, un archétype ou un numéro, avec des filtres et des favoris. Glissez-la dans le Main, l’Extra ou le Side Deck. Chaque carte affiche sa langue, son statut à la banlist et les éventuels dépassements de quantité. Une suppression s’annule avec **Ctrl+Z**.

![Thème sombre](docs/screenshots/02-atelier-sombre.png)

### Des planches prêtes à découper

L’aperçu montre exactement ce qui sera imprimé : 9 cartes par feuille A4, fond perdu prolongé depuis les bordures, micro-repères aux coins pour une matrice R1, lignes de massicot en option. Imprimez directement ou enregistrez un ZIP contenant le PDF complet et chaque planche séparée. Une planche ratée ? Réimprimez-la seule (« Planches à imprimer : 3 »).

![Planches A4](docs/screenshots/03-planches-a4.png)

### Chaque carte réglable

Choisissez l’illustration alternative, importez votre propre image, recadrez-la, changez la source du texte français ou passez une carte en anglais. L’application recherche automatiquement une illustration plus nette quand elle existe.

![Éditeur de carte](docs/screenshots/05-editeur-de-carte.png)

### Statistiques du deck

Composition du Main Deck, niveaux, attributs et **probabilité d’avoir chaque carte en main de départ** (5 cartes en premier, 6 en second).

![Statistiques](docs/screenshots/04-statistiques.png)

### Explorer les decks de la communauté

Cherchez dans **YGOPRODeck** et **Master Duel Meta** par carte (en français ou en anglais), archétype, nom de deck ou auteur. Filtrez par type (tournois TCG, méta, Master Duel, OCG, Genesys, casual…), par période ou par conformité à la banlist, et triez par date ou popularité. Chaque deck indique son tournoi, son classement et les cartes au-dessus de leur limite.

![Explorer les decks](docs/screenshots/06-explorer-les-decks.png)

Ouvrez un deck : sa liste s’affiche en français, et **survoler une carte l’affiche en grand** avec son effet. Importez-le ensuite comme nouveau deck en un clic.

![Détail d’un deck et aperçu d’une carte](docs/screenshots/07-detail-et-apercu.png)

### Tester le deck avant de l’imprimer

Un plateau solo conforme à la Master Rule : zones Monstre Extra, zones Pendule, Cimetière, cartes bannies, Extra Deck. Glissez une carte de la main vers le terrain et l’application propose *Invoquer Normalement*, *Poser* ou *Invoquer Spécialement*. Les règles automatiques du jeu sont appliquées : sacrifices selon le niveau, une Invocation Normale par tour, monstres Pendule vers l’Extra Deck, matériels Xyz, jetons. Survolez une carte pour lire son effet.

![Tester le deck](docs/screenshots/08-tester-le-deck.png)

### Découpe automatique

Le ZIP contient les fichiers adaptés à votre machine et un guide pas à pas : PDF avec repères d’enregistrement et tracés DXF/SVG pour **Silhouette**, tracés SVG pour **Brother ScanNCut**, images PNG aux coins arrondis pour **Cricut**.

![Machines de découpe](docs/screenshots/09-machines-de-decoupe.png)

### À la table, sur le téléphone

Activez l’accès téléphone et scannez le QR code : vos decks s’ouvrent sur le téléphone connecté au même Wi-Fi, en **lecture seule** et protégés par un code.

![Accès depuis le téléphone](docs/screenshots/10-acces-telephone.png)

<p align="center">
  <img src="docs/screenshots/11-telephone-deck.png" alt="Liste des cartes sur le téléphone" width="270">
  &nbsp;&nbsp;
  <img src="docs/screenshots/12-telephone-carte.png" alt="Une carte et son texte français sur le téléphone" width="270">
</p>

### Et aussi

- **Banlist TCG Advanced** officielle, actualisée automatiquement, avec l’**aperçu de la prochaine liste** et la saisie des changements déjà annoncés, pour ne pas imprimer des cartes qui deviendront inutiles.
- **Bibliothèque de decks** : decks récents, duplication, comparaison de deux decks, partage léger `.atelier.zip`, export en texte, `.ydk`, lien et QR code `ydke://`.
- **Marquage personnalisable** (PROXY-FR / PROXY-EN par défaut), recto-verso avec feuille de calibration, sauvegardes quotidiennes, thème sombre.

Le détail de chaque réglage est dans le **[guide complet](docs/GUIDE.md)**.

## Installation (Windows)

### Version portable (recommandée, rien à installer)

1. Téléchargez **`Atelier-Proxy-…-windows-x64.zip`** depuis la **[dernière release](https://github.com/Josolf/atelier-proxy-yugioh/releases/latest)**. Node.js, les dépendances, l’application compilée et les ressources de rendu sont inclus.
2. Clic droit sur le ZIP, **Extraire tout…**, dans un dossier (par exemple `Documents\Atelier Proxy`).
3. Double-cliquez sur **`Atelier Proxy.cmd`**. L’application s’ouvre dans Chrome ou Edge après quelques secondes.
4. Facultatif : **`Ajouter au menu Demarrer.cmd`** crée un raccourci **Atelier Proxy** dans le menu Démarrer.

### Depuis le code source

1. Installez **[Node.js](https://nodejs.org)**, version LTS (22.5 ou plus récente).
2. Téléchargez le projet : bouton vert **Code** puis **Download ZIP** sur cette page, et décompressez-le dans un dossier.
3. Double-cliquez sur **`Installer.cmd`**. Il installe les dépendances, télécharge les ressources de rendu (environ 100 Mo, une seule fois), compile l’application et ajoute **Atelier Proxy** au menu Démarrer.
4. Lancez **Atelier Proxy** depuis le menu Démarrer. L’application s’ouvre dans Chrome ou Edge.

> [!NOTE]
> Gardez le dossier à son emplacement : le raccourci et `Atelier Proxy.cmd` lancent l’application depuis ce dossier. Vos decks sont enregistrés dans son sous-dossier `.local`. Le lanceur n’est pas un programme `.exe` : il passe par Node.js, signé par l’OpenJS Foundation, et n’est donc pas bloqué par le contrôle intelligent des applications de Windows 11.

## Installation (macOS, Linux ou manuelle)

Prérequis : [Node.js](https://nodejs.org) 22.5 ou plus récent, et Chrome ou Edge pour l’impression.

```sh
git clone https://github.com/Josolf/atelier-proxy-yugioh.git
cd atelier-proxy-yugioh
npm ci
npm run build    # télécharge aussi les ressources de rendu la première fois
npm start        # puis ouvrez http://localhost:3000
```

## Votre première impression

1. Recherchez une carte à gauche ou cliquez sur **Explorer les decks** pour partir d’un deck existant.
2. Vérifiez les cartes (badges de langue et de banlist), puis ouvrez l’onglet **Planches A4**.
3. Cliquez sur **Imprimer les planches**. Dans la fenêtre d’impression, choisissez **A4 portrait**, échelle **100 % / taille réelle**, sans ajustement à la page.
4. Imprimez une première feuille et mesurez la réglette : elle doit faire **exactement 50 mm**.
5. Découpez sur les repères, ou avec une matrice 59 × 86 mm, ou avec votre machine de découpe.

Papier conseillé : cartonné 160 à 250 g/m², ou collé sur une carte de base glissée dans une pochette.

## Questions fréquentes

**Une carte est en anglais (badge EN).** Elle n’a pas encore de texte français connu. Le bouton *Actualiser les textes du deck* (près du nom du deck) récupère le français officiel dès qu’il paraît.

**Le PDF n’a pas la bonne taille à l’impression.** Désactivez « Ajuster à la page » et choisissez « Taille réelle / 100 % ». La réglette de 50 mm permet de vérifier.

**Un message parle d’une ancienne version ou d’un port occupé.** Relancez Atelier Proxy : le lanceur remplace un serveur obsolète et choisit un port libre automatiquement.

**Le téléphone ne se connecte pas.** Il doit être sur le même Wi-Fi que le PC (pas en 4G/5G), et Windows doit autoriser Node.js sur les réseaux privés.

**Où sont mes decks ?** Dans le dossier `.local/decks` de l’application, avec les sauvegardes quotidiennes dans `.local/backups`. Copiez `.local` pour tout sauvegarder.

## Pour les développeurs

```sh
npm run dev        # serveur de développement (Vite) sur http://localhost:3000
npm run check      # types, lint, tests unitaires et compilation
npm test           # tests unitaires seuls
```

- `src/` : interface React et logique des decks (rendu, PDF, impression, règles du mode test).
- `server/` : serveur Express local (catalogue, textes français, banlist, recherche de decks, sauvegardes, accès téléphone).
- `lib/ygocarder/` : moteur de rendu des cartes, adapté de YGO Carder.
- `scripts/` : installation des ressources, scénarios de test navigateur (`*-e2e.mjs`, Playwright + Chrome) et génération des captures (`screenshots.mjs`).
- `desktop/` : lanceur Windows (`launcher.mjs`, démarré par `Atelier Proxy.cmd` ; test réel : `desktop/test-launcher.ps1`).

L’icône de l’application se dessine dans `public/favicon.svg` ; `node scripts/build-icons.mjs` en régénère les PNG et les `.ico`.

Pour produire la version portable d’une release : `npm run build`, puis `npm run release` (Windows). Le ZIP vérifié et son empreinte SHA-256 sont créés dans `tmp/release`.

Les polices, modèles de cartes et le dos de carte ne sont **pas inclus dans ce dépôt** : `npm run setup` (lancé automatiquement par `npm run build`) les télécharge depuis leurs sources d’origine, à la version testée.

## Crédits et sources

- **Rendu des cartes** : [YGO Carder](https://github.com/lauqerm/ygocarder) par lauqerm, modèles de **Grezar**, **9558able**, **SlackerMagician** et **icycatelf**. Code adapté avec l’accord donné dans le README du projet (« free to fork it… just don't claim it is yours »), ressources téléchargées sans modification. Détails dans [`lib/ygocarder/ADAPTATIONS.md`](lib/ygocarder/ADAPTATIONS.md).
- **Données des cartes et illustrations** : [YGOPRODeck](https://ygoprodeck.com/api-guide/).
- **Textes français** : [base officielle Konami](https://www.db.yugioh-card.com/), YGOPRODeck, [Yugipedia](https://yugipedia.com) et la base communautaire [Team13fr / IgnisMulti](https://github.com/Team13fr/IgnisMulti).
- **Banlist** : [base officielle Konami](https://www.db.yugioh-card.com/yugiohdb/forbidden_limited.action).
- **Decks de la communauté** : [YGOPRODeck](https://ygoprodeck.com) et [Master Duel Meta](https://www.masterduelmeta.com).
- **Dos de carte TCG** : Konami, fichier [Yugipedia](https://yugipedia.com/wiki/File:Back-EN.png).

## Licence

Le code d’Atelier Proxy est sous licence **[MIT](LICENSE)** : vous pouvez l’utiliser, le modifier et le partager en conservant la mention de licence. Elle ne couvre ni le moteur adapté de YGO Carder (`lib/ygocarder`, conditions de son auteur), ni les ressources téléchargées à l’installation, ni les cartes et illustrations.

*Yu-Gi-Oh!* est une marque de Konami. Ce projet n’est ni produit, ni approuvé par Konami.
