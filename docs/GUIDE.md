# Atelier Proxy — guide complet

Présentation et installation : voir le [README](../README.md).

Application web locale en français pour composer des proxies de test et imprimer
des planches A4 de neuf cartes de **59 × 86 mm**.

## Démarrer

Cherchez **Atelier Proxy** dans le menu Démarrer Windows, ou double-cliquez sur
**Atelier Proxy.cmd**. Le lanceur démarre le serveur local en arrière-plan si
nécessaire et ouvre l’application dans Chrome/Edge, sans console à garder ouverte
(une fenêtre s’affiche seulement quelques secondes pendant le démarrage).
Conservez ce fichier dans son dossier : c’est un lanceur, pas un paquet autonome.
Il est exécuté par Node.js (signé) plutôt que par un EXE non signé, que le contrôle
intelligent des applications de Windows 11 bloquerait.
Le lanceur ne crée pas de serveur supplémentaire s’il est déjà démarré. Après une mise
à jour des fichiers de l’application, il remplace automatiquement un serveur qui exécute
encore l’ancien code : relancer Atelier Proxy suffit, sans redémarrer Windows.
Si le port 3000 est pris par un autre programme, il utilise le premier port libre
entre 3001 et 3009 (les decks et préférences ne dépendent pas du port).
Le bouton **Quitter** (en haut à droite) enregistre le deck puis arrête le serveur.
Sans fenêtre ouverte, le serveur s’arrête aussi de lui-même après 30 minutes.
En cas de problème, **Demarrer.cmd** affiche les diagnostics dans une console.
L’adresse de l’application reste **http://localhost:3000**.
Node.js 22.5 ou plus récent est nécessaire (Node.js 24 recommandé).

Installation manuelle sur un autre ordinateur :

```sh
npm ci
npm run build
npm start
```

La version portable publiée dans les Releases GitHub (`npm run release`) contient
`runtime\node.exe`, `node_modules`, `dist`, `server`, `src` et `data`. Double-cliquez
sur `Atelier Proxy.cmd` : aucune installation de Node.js n'est nécessaire.
`Demarrer portable.cmd` lance le même serveur dans une console de diagnostic.
Le dossier `.local` contient les decks et réglages de cet ordinateur ; copiez-le
seulement si vous souhaitez les transférer aussi.

Développement : `npm run dev`.

## Utilisation

### Confort

- **Annuler** : une carte retirée (corbeille, glisser hors des sections) ou un deck vidé
  peut être rétabli pendant 10 secondes avec « Annuler » ou Ctrl+Z.
- **Recherche** : filtres Catégorie (Monstres, Magies, Pièges, Extra Deck), Attribut et
  Niveau/Rang/Lien, utilisables seuls pour parcourir le catalogue. Les résultats se
  chargent au fil du défilement. L’étoile ajoute une carte aux **favoris** ; favoris et
  cartes ajoutées récemment s’affichent quand la recherche est vide
  (`.local/preferences.json`).
- **Deck** : tri par type, nom, niveau ou ATK, et option pour masquer les cartes
  désactivées. Les tailles officielles sont signalées sans bloquer l’export : Main de
  40 à 60 cartes, Extra et Side de 15 au maximum (exemplaires actifs).
- **Statistiques** : composition du Main Deck, niveaux, attributs et probabilité
  d’ouvrir chaque carte (5 cartes en premier, 6 en second).
- **Exporter la liste** (icône document près du nom) : texte `3x Nom` par section,
  fichier `.ydk` ou lien `ydke://`. Le texte se réimporte avec « Coller une liste »,
  sections comprises ; il respecte la sélection d’export active.
- **Mes decks** : la flèche à côté du bouton ouvre les decks récents. Cochez deux decks
  pour les **comparer** (cartes communes, propres à chacun, écarts d’exemplaires).
- **Thème** clair, sombre ou automatique (icône écran/soleil/lune). L’aperçu A4 reste
  blanc comme le papier.

Les illustrations sont recherchées automatiquement dans YGOPRODeck et parmi
les fichiers d’illustration seuls de Yugipedia. Une alternative n’est utilisée
que si les deux dimensions augmentent d’au moins 10 %, si les proportions
correspondent et si une comparaison visuelle stricte accepte le même dessin
avec le même cadrage. Cette vérification est prudente, mais n’est pas une preuve
absolue d’identité ; l’aperçu permet de vérifier le résultat. Les versions
incertaines restent sur YGOPRODeck. Aucun agrandissement IA n’est appliqué.
Dans l’éditeur de carte, « Qualité de l’illustration » permet de conserver
explicitement YGOPRODeck ; la source et ses dimensions sont affichées.
Les images personnelles, réglages de recadrage et dimensions de la carte sont
conservés. Les métadonnées alternatives sont actualisées après sept jours,
les images téléchargées sont mises en cache ; une panne conserve la source
habituelle. Il n’existe pas nécessairement de meilleure image pour chaque carte.
Source/documentation : https://yugipedia.com/api.php et https://ygoprodeck.com/api-guide/.

1. Rechercher une carte par nom français, anglais, archétype ou numéro, choisir sa quantité et cliquer sur +. Par exemple, « Kewl Tune » et « Son Kewl » retrouvent les mêmes cartes françaises.
2. Ou coller une liste : `2x Floraison de Cendres et Joyeux Printemps`, une carte par ligne.
3. Cliquer sur une carte pour choisir une illustration alternative ou importer une
   image PNG/JPEG/WebP, puis recadrer et appliquer.
4. Vérifier « Planches A4 ». L’espacement est réglable de 2 à 6 mm, 3 mm par défaut.
5. Imprimer ou enregistrer le ZIP. Il contient un PDF complet, chaque page en PDF
   séparé, `deck.json` et les consignes d’impression.

**Mes decks** ouvre la bibliothèque : créer un deck, ouvrir un deck existant ou
cocher plusieurs decks pour les exporter dans un seul PDF. L’ordre des coches
détermine l’ordre des decks ; le suivant complète la page du précédent.
Les réglages d’impression du deck ouvert s’appliquent à l’ensemble du PDF,
y compris le fond perdu, la résolution et le recto-verso.
Les images identiques sont partagées entre les pages du PDF. Le fond perdu
utilise de petites bandes copiées sans perte dans les pixels source, afin
d’éviter de redessiner huit fois chaque grande image pour ses bordures.
La résolution des cartes, leurs dimensions et les repères sont conservés.
La bibliothèque permet également de
dupliquer celui qui est ouvert. Les boutons **Renommer** et **Supprimer** sont
disponibles sur chaque deck. La suppression demande une confirmation ; si vous
supprimez le dernier deck, un nouveau deck vide est ouvert.
Une **sauvegarde quotidienne** de toute la bibliothèque est créée dans
`.local/backups/` (14 jours conservés, 100 decks les plus récents par fichier), au
format `.atelier.zip` : pour restaurer, importez ce fichier depuis « Importer un fichier
ou un lien » (les decks sont ajoutés, rien n’est écrasé). « Mes decks » affiche la
dernière sauvegarde, permet d’en créer une et d’ouvrir le dossier.
Chaque modification est sauvegardée automatiquement dans `.local/decks/` sur ce
PC, y compris les illustrations personnelles et le recadrage. Ne supprimez pas ce
dossier ; copiez-le pour sauvegarder la bibliothèque complète. Attendez la mention
« Enregistré sur cet appareil » avant de fermer la fenêtre.

Au premier rechargement de l’ancien onglet, le deck précédemment stocké dans
IndexedDB est ajouté à la bibliothèque, sans le supprimer. Rechargez cet onglet
une fois avant de passer au lanceur Windows pour retrouver votre travail existant.
Les fichiers JSON sont aussi importables comme de nouveaux decks sans remplacer
le deck courant. Le ZIP d’impression contient toujours le fichier `deck.json`.
Deux fenêtres modifiant le même deck déclenchent un avertissement de conflit au
lieu d’écraser la version enregistrée. Exportez alors votre partage compact, rechargez
et importez-la comme un deck séparé si nécessaire.
Une liste non reconnue conserve les lignes à corriger et affiche des suggestions.
Les quantités acceptées vont de 1 à 99 par ligne, pour 180 cartes au total.

### Partager des decks et importer depuis un site

- Le bouton **Partager ce deck (fichier léger)** près du nom exporte le deck ouvert.
  Pour plusieurs decks, ouvrir **Mes decks**, les cocher, puis choisir
  **Partager la sélection (fichier léger)**, distinct du bouton d’export PDF.
- Le fichier `.atelier.zip` contient du JSON compressé : noms et données des cartes,
  quantités, sections Main/Extra/Side, identifiants d’illustrations, choix de source,
  recadrages et réglages d’impression. Aucun PDF ni image standard n’est inclus.
  Les images personnelles sont incluses sans perte, une seule fois si elles sont
  répétées : elles peuvent donc rendre le fichier sensiblement plus lourd.
- Le destinataire utilise **Importer un fichier ou un lien**, puis choisit le
  fichier `.atelier.zip` sans le décompresser. Il peut sélectionner les sections
  à conserver. Chaque deck est créé séparément dans sa bibliothèque : aucun deck
  existant n’est écrasé. Il faut une version de l’application prenant en charge ce
  format. Internet reste nécessaire pour télécharger les illustrations standard
  si elles ne sont pas déjà en cache sur son ordinateur.
- Dans la même fenêtre, coller un lien public `https://ygoprodeck.com/deck/…`,
  `https://duelingnexus.com/editor/…` (activer **Share Deck – Anyone With Link**
  dans Nexus), `https://www.masterduelmeta.com/top-decks/…` (decks publiés sur Master Duel
  Meta : tournois et classé ; les decks sauvegardés privés exigent une connexion) ou un lien
  `ydke://…`, puis **Lire le lien**. Duelingbook protège ses decks contre la lecture
  automatique : utilisez son bouton « Download Deck » en YDKe (lien à coller) ou YDK (fichier). Vérifier les nombres
  Main/Extra/Side et cocher les sections désirées avant de confirmer.
- Les fichiers `.ydk` des autres deckbuilders sont également acceptés. Les imports
  par lien/YDK utilisent le catalogue français et les réglages d’impression actuels.
  Une carte inconnue ou une section illisible provoque une erreur explicite : les
  cartes ne sont pas silencieusement omises. Une panne, un deck privé ou un
  changement de site peut nécessiter d’utiliser son export YDK.
- La langue du deck sur le site ne détermine pas celle des cartes : l’import
  recherche le texte français par identifiant. Les deux Fusions récentes
  `27118421` et `82370493` disposent également d’une traduction française de
  secours pour les tests personnels, **non officielle (nom et effet)**, signalée
  dans l’aperçu et l’éditeur. Les sources françaises habituelles restent prioritaires.
  Ces traductions sont liées à l’empreinte du texte anglais : si l’effet change,
  elles ne sont pas appliquées aveuglément. Il ne s’agit pas d’un traducteur
  automatique universel : une carte encore sans texte FR ni traduction de secours
  peut être importée en choisissant explicitement l’anglais original.
- **Cartes sans français officiel** dans l’import par lien/YDK permet de choisir
  le français provisoire disponible ou l’anglais original. Les cartes déjà
  disponibles en français officiel restent en français. Le choix est ensuite
  modifiable pour chaque carte dans son éditeur, champ **Langue de cette carte**.
  Sans traduction de secours, l’option français reste indisponible.
- Les petits repères **EN** (original anglais) et **FR\*** (provisoire ou
  communautaire) apparaissent dans la vue Cartes, pas sur les cartes imprimées.
  Les cartes en français officiel n’ont pas de repère spécial. Le choix de langue
  et les textes alternatifs sont conservés par la sauvegarde et le partage.
- Le bouton à flèche circulaire **Actualiser les textes du deck**, près du nom,
  actualise les sources puis récupère le français officiel disponible (Konami FR
  ou catalogue YGOPRODeck FR), même pour une carte précédemment choisie en anglais.
  Il conserve exemplaires, sections, illustrations personnelles/alternatives,
  recadrages et réglages d’impression. Sans nouveau français officiel, le choix
  anglais est conservé ; une panne ne supprime pas les textes existants. Les
  actualisations globales rapprochées sont limitées à une toutes les 30 secondes.
- Une fiche communautaire française n’empêche plus la recherche de sa version
  officielle lors d’une consultation ou d’un import. Les retours à la ligne fournis
  par les sources (y compris `<br>` échappés et CRLF) sont conservés pour le rendu ;
  l’application ne réécrit pas les noms officiels et n’invente pas de paragraphes.
  Pour corriger une ancienne carte déjà sauvegardée avec un texte aplati, utiliser
  **Actualiser les textes du deck**. Par exemple, Konami confirme le nom
  « Dragon Rose Ronces » (identifiant 21805) et un retour à la ligne après ses matériaux.
- La vue Cartes sépare Main Deck, Extra Deck et Side Deck, avec leur nombre d’exemplaires.
- Dans « Illustration et détails », chaque carte possède une case « Active · inclure dans les PDF et l’impression ».
  Validez avec « Appliquer » pour enregistrer ce choix ; « Annuler » conserve l’état précédent. Décochée, la ligne reste visible
  et sauvegardée mais disparaît des planches, PDF simples/groupés et impressions (recto et verso).
  Les fichiers `.atelier.zip` et le `deck.json` du ZIP PDF conservent son état désactivé à l’import.
  Si toutes les cartes sont désactivées, le ZIP contient les données du deck sans PDF.
  Cet état est permanent, contrairement à la sélection temporaire d’export.
- « Choisir les cartes à exporter » filtre les cartes et quantités pour tous les exports
  (impression directe, ZIP PDF, PDF groupé et partage léger), sans modifier les decks.
  Dans « Mes decks », chaque deck peut avoir sa propre sélection : un deck entier peut
  ainsi être combiné à quelques cartes d’un autre, sans interrompre le remplissage des pages.
  La sélection dure pendant la session ; « Revenir au deck entier » l’annule.
  Les quantités sont plafonnées à celles du deck. Les cartes ajoutées ensuite à une sélection
  personnalisée doivent être cochées explicitement. L’aperçu du deck reste complet.
- Dans « Illustration et détails », « Origine des textes » propose les versions disponibles
  chez Konami, YGOPRODeck FR, Yugipedia, la communauté et les traductions de secours, ainsi que l’anglais.
  Le mode automatique privilégie ces sources françaises dans cet ordre. Yugipedia est consulté
  avant les traductions de secours, avec contrôle du numéro de carte et des deux effets Pendule.
  Le badge « FR · Y » désigne le texte publié sur Yugipedia, source collaborative.
  Le choix manuel est conservé lors du rechargement des textes ; « Automatique » réactive la priorité.
  Pour un ancien deck, utilisez « Actualiser les textes du deck » ou choisissez la source dans l’éditeur.
  Glisser une carte depuis la recherche l’ajoute dans la zone choisie avec la quantité sélectionnée.
  Sans français disponible, elle est ajoutée en anglais original (badge EN).
  Glisser une carte entre les zones déplace tous ses exemplaires sans modifier son illustration,
  son recadrage ou sa langue. Les lignes existantes ne sont pas fusionnées lors d’un déplacement.
  Le sélecteur « Section du deck » dans « Illustration et détails » permet aussi le déplacement
  au clavier ou sur mobile. Le glisser-déposer entre catégories reste disponible dans la liste.
  Pour retirer une ligne et tous ses exemplaires, la déposer hors des trois sections,
  dans la fenêtre de l’application. Un indicateur rouge confirme la zone de suppression
  avant le dépôt. Échap ou un glissement annulé ne supprime rien. La corbeille reste disponible.
  Les badges de langue et de banlist partagent une ligne fixe pour garder les commandes alignées.
  Les modifications sont enregistrées automatiquement ; les dimensions d’impression restent inchangées.
  Les anciennes listes sans section sont classées en Main/Extra selon leur type ;
  un ancien Side Deck non identifié ne peut pas être deviné automatiquement.

Limites : 100 decks par partage, fichier de 50 Mo maximum, données décompressées
de 100 Mo maximum (dont 10 Mo de manifeste JSON), image personnelle de 10 Mo maximum.
Documentation de partage Nexus : https://duelingnexus.com/blog/yugioh-deck-builder/.

### Explorer les decks

Le bouton **Explorer les decks** (barre du haut, ou accueil d'un deck vide) recherche dans
**YGOPRODeck** (tournois TCG et OCG, méta, Master Duel, Genesys, casual, anime, Goat, Edison…)
et **Master Duel Meta** (classé et tournois). Dueling Nexus n'a pas de recherche publique :
ses decks s'importent par lien.

- La barre de recherche propose, pendant la frappe, des **cartes** (nom FR ou EN), des
  **archétypes** (retrouvés aussi par un nom de carte français, ex. « Angetélité » → Angelechy),
  un **nom de deck** ou un **auteur**. Chaque choix devient une étiquette ; une carte peut être
  **exclue** (« exclure »). Plusieurs cartes = decks qui les contiennent toutes.
- Filtre **Archétype** : les 665 archétypes du catalogue avec leur nombre de cartes,
  recherche en anglais ou par nom de carte français.
- Filtres : type de deck, sources, **banlist** (conforme à la liste en vigueur ou à la prochaine
  liste, y compris vos changements annoncés), période ; tri par date de publication, mise à
  jour, ancienneté ou consultations. Chaque critère est vérifié sur la liste complète du deck.
- Les deux sources sont chargées page par page et fusionnées dans l'ordre choisi ; la liste se
  complète au défilement. YGOPRODeck ne donne que des dates relatives (« il y a 3 jours »).
- Les decks Master Duel suivent la banlist du jeu Master Duel : ils ne sont pas jugés sur la
  liste TCG et sont exclus du filtre banlist.
- Le détail d'un deck montre ses cartes en français, les cartes au-dessus de leur limite, un
  lien `ydke://` et **Importer comme nouveau deck** (sections au choix). Survoler une carte de
  la liste l'affiche en grand à la place des résultats (carte française, caractéristiques, effet).

### Tester le deck

**Tester le deck** (au-dessus des cartes) ouvre un plateau solo conforme à la Master Rule :
5 Zones Monstre, 2 Zones Monstre Extra, 5 Zones Magie & Piège (Zones Pendule aux extrémités),
Zone Terrain, Cimetière, bannies, Deck et Extra Deck. Main de 5 cartes ; pas de pioche au premier
tour pour le joueur qui commence ; une Invocation Normale par tour (signalée) ; Invocation par
Sacrifice selon le Niveau (1 sacrifice au Niveau 5-6, 2 au Niveau 7+, option « effet »).
Règles appliquées d'elles-mêmes : monstre Pendule quittant le terrain → Extra Deck face recto,
monstre de l'Extra Deck renvoyé en main → Extra Deck, matériels Xyz au Cimetière avec leur
monstre, Jeton qui disparaît en quittant le terrain, nouvelle Magie de Terrain qui remplace
l'ancienne. Glisser une carte de la main vers une zone propose Invoquer / Poser / Invoquer
Spécialement ou Activer / Poser ; un clic affiche la carte et ses actions possibles.
Tours et phases, Annuler (Ctrl+Z), LP des deux joueurs, attaque directe en Combat, dé, pièce,
compteurs, jetons, consultation du Deck, du Cimetière, des bannies et de l'Extra Deck, journal.
Survoler une carte (main, terrain, listes) l'affiche en grand dans le panneau latéral avec ses
caractéristiques et son effet ; les actions restent celles de la carte sélectionnée.
Les cartes désactivées et le Side Deck ne sont pas joués.

### Accès depuis le téléphone

L'icône téléphone (barre du haut, ou près du nom du deck) active un accès **en lecture seule**
depuis un téléphone connecté au même Wi-Fi : scannez le QR code (connexion automatique, 12 h) ou
saisissez l'adresse et le code à 6 chiffres. La vue **À la table** montre les decks, les cartes
par section avec recherche, chaque carte en français (rendu et texte) et une main de départ à
piocher. Rien ne peut être modifié depuis le téléphone. L'accès est désactivé par défaut et
s'arrête quand vous le désactivez ou quittez l'application. Windows peut demander d'autoriser
Node.js : acceptez pour les réseaux privés uniquement. Port 3080 (ou suivant libre).
L'export de liste propose aussi un **QR code du lien `ydke://`**.

### Machines de découpe

**Fichiers pour machine de découpe…** (panneau d'impression) produit un ZIP adapté à la machine,
avec un guide `LISEZ-MOI.txt` :
- **Silhouette** : PDF avec repères d'enregistrement Type 1 (épaisseur 0,5 mm, longueur 15 mm,
  marge 5 mm), tracés **DXF** (Silhouette Studio Basic) et **SVG**, à la position exacte des cartes.
- **Brother ScanNCut** : PDF des planches et SVG pour CanvasWorkspace (numérisation de la feuille).
- **Cricut** : une image PNG par carte, coins arrondis R1 transparents, quantité dans le nom
  (Imprimer puis découper, 5,9 × 8,6 cm).
- **Autre** : PDF, SVG et DXF en millimètres.
Ces planches n'ont ni repères de coupe, ni pied de page, ni recto-verso ; la sélection d'export,
les planches choisies, la résolution et le fond perdu s'appliquent. Testez une première planche.

## Impression

### Indicateurs de banlist (interface uniquement)

La vue Cartes et les résultats de recherche affichent **⊘ interdite**, **1 limitée**
ou **2 semi-limitée**, selon la liste **TCG Advanced** officielle Konami. Ces logos
ne sont jamais ajoutés aux images, PDF ou impressions. La correspondance utilise
l’identifiant Konami, indépendamment de la langue et de l’illustration choisie.
Sans cet identifiant, un `?` indique un statut non vérifié. L’absence de logo ne
certifie pas la légalité complète d’un deck (format, sortie TCG, tailles, etc.).

Le panneau indique la date d’entrée en vigueur, la dernière vérification réussie
et la source. **Actualiser la banlist** récupère les dernières données sans changer
les decks ; les logos des cartes déjà ajoutées sont immédiatement recalculés.
La liste est aussi vérifiée à l’ouverture si le cache a plus de 24 heures. Une
future liste annoncée n’est pas appliquée avant sa date (jour Europe/Paris).
Les demandes rapprochées sont regroupées/limitées à une toutes les 30 secondes.
En panne, la dernière liste est conservée et un avertissement apparaît ; sans
cache, aucun statut n’est annoncé. Les quantités restent libres pour vos tests.

**Prochaine banlist.** Dès que Konami publie dans sa base une liste à date future, elle
est téléchargée en aperçu (jamais appliquée avant sa date). Avant cette publication, le
bouton **Changements annoncés** permet de noter les cartes déjà révélées (interdite,
limitée, semi-limitée ou libérée), marquées non officielles et enregistrées dans
`.local/preferences.json`. Le sélecteur au-dessus du deck bascule alors entre la liste en
vigueur et l'aperçu : les cartes concernées affichent leur changement (ex. « 3 → 1 »), un
récapitulatif liste les quantités à revoir avant d'imprimer, et les avertissements de
quantité suivent la liste affichée. Une fois la liste officielle publiée, elle remplace
automatiquement les changements notés.

Source : https://www.db.yugioh-card.com/yugiohdb/forbidden_limited.action?request_locale=en

### Réglages d’impression

- **Planches à imprimer** : « 2 » ou « 1-3, 5 » pour réimprimer seulement ces feuilles
  (impression directe et ZIP ; chaque planche garde son verso).
- **Décalage du verso** (avec les dos) : corrige en millimètres une imprimante qui décale
  la face verso. « Télécharger la feuille de calibration » produit un PDF de 2 pages :
  imprimez-le en recto-verso, regardez le verso par transparence, lisez où passe la
  croix du recto sur chaque graduation et ajoutez ces valeurs aux réglages actuels
  (vers la droite et vers le bas = positif, vu côté verso).
- **Marquage des cartes** : texte imprimé à la place de PROXY-FR / PROXY-EN (16 caractères
  maximum). Vide = marquage automatique selon la langue.

L'option **Lignes horizontales pour massicot** ajoute des traits fins sur la largeur
des feuilles, au milieu des espaces entre rangées, ainsi qu'au-dessus et au-dessous
des rangées occupées. Elle permet de préparer des bandes pour une découpeuse manuelle.
La hauteur d'une bande est de 86 mm + l'espacement choisi, soit 89 mm par défaut.
Vérifier la hauteur acceptée par la découpeuse. Les lignes préservent le fond perdu
et les dimensions finales de 59 × 86 mm. Le réglage est enregistré avec le deck et
s'applique à l'aperçu, aux PDF et à l'impression, y compris aux versos.

- « Imprimer les planches » ouvre une page indépendante dans Chrome/Edge avec
  l’aperçu et la boîte de paramètres d’impression. Cela évite de dépendre de
  l’impression parfois indisponible dans les navigateurs intégrés aux applications.
  Un bouton visible permet de rouvrir les paramètres ; Ctrl+P fonctionne aussi.
  Aucune feuille ne part avant votre confirmation. Les planches temporaires restent
  une heure en mémoire (les trois dernières), puis doivent être recréées.
- Papier **A4 portrait**, échelle **100 % / Taille réelle**.
- Désactiver « Ajuster à la page » et les en-têtes/pieds de page du navigateur.
- Vérifier la réglette de **50 mm** sur une première feuille avant de tout imprimer.
- Les cartes font exactement **59 × 86 mm dans le PDF**. L’imprimante et ses
  réglages déterminent le résultat physique ; ils ne sont pas contrôlables par une page web.
- Les repères sont hors des cartes. Ne pas imprimer à la fois le PDF complet et
  ses pages individuelles : ce sont les mêmes planches.
- Le **fond perdu**, activé par défaut à **1 mm par côté**, prolonge la texture des bordures
  uniquement à l'extérieur de la carte, sans modifier son image ni sa taille.
  Le mode « Noir uni » reste disponible. Le prolongement répète une fine bande
  prélevée sur chaque bord ; ce n'est pas un agrandissement du contenu.
  Les micro-repères gris en L marquent les quatre coins exacts des 59 × 86 mm.
  Ils sont dans les chutes enlevées par une matrice à coins arrondis ; désactivez-les
  pour une découpe à angles droits si vous ne voulez aucune trace.
  La vue Cartes et l'éditeur montrent des coins R1 (rayon 1 mm), correspondant
  aux matrices 59 × 86 mm R1 commercialisées pour Yu-Gi-Oh!, sans certification
  d'une spécification Konami. Avec fond perdu, la planche conserve les coins
  encrés : le rayon représente la découpe, pas un trou blanc à imprimer. Le PDF conserve
  l'encre jusqu'aux coins et dans le fond perdu afin d'éviter un liseré blanc
  lors de la découpe : l'arrondi physique dépend de la matrice utilisée.
  La zone imprimée fait alors **61 × 88 mm**, à découper à **59 × 86 mm** :
  les repères indiquent le format final, pas le bord extérieur du fond perdu.
  Le réglage propose aussi 0,5 mm ou désactivé et est enregistré avec chaque deck.
  L'aperçu, l'impression directe et tous les PDF du ZIP utilisent le même réglage.
  L'espacement passe au minimum à 3 mm pour un fond perdu de 1 mm afin de garder
  un espace blanc et les repères hors du fond perdu. Les anciennes sauvegardes bénéficient
  du fond perdu de 1 mm à leur ouverture ; aucune carte du deck n'est modifiée.
  Un petit décalage de découpe sera moins visible, mais le fond perdu ne corrige
  ni un mauvais centrage, ni une matrice de découpe d'un autre format.
- Le rendu natif est d’environ 350 ppp (813 × 1185 pixels). Les modes 600 et
  **1 200 ppp** (environ 2 787 × 4 063 pixels par carte) recomposent les textes
  en plus haute définition. Le mode 1 200 ppp est plus lent et produit des fichiers
  volumineux ; préférez le ZIP PDF pour les gros decks. Il ne crée pas de détails
  supplémentaires dans les illustrations ni dans les textures des modèles.
  Les PNG restent sans compression destructive. L'export est **RVB**, pas CMJN
  ni certifié PDF/X : faire valider le format, le fond perdu et la gestion des
  couleurs par l'imprimeur avant production.
- L'option **Ajouter les dos Yu-Gi-Oh!** produit des pages alternées
  recto 1 / verso 1 / recto 2 / verso 2, etc. Chaque PDF individuel du ZIP
  conserve sa paire recto/verso. Les cases vides restent vides, y compris au verso.
  Les positions sont réfléchies horizontalement pour **bords longs**, verticalement
  pour **bords courts** ; dans ce dernier mode les dos sont tournés de 180° pour
  conserver la même orientation des cartes découpées. L'image n'est jamais mise
  en miroir. Choisir le **même retournement dans le pilote** (bords longs conseillé).
  Le format reste 59 × 86 mm et le même fond perdu extérieur s'applique aux deux faces.
  Tester une feuille par transparence : aucun logiciel ne garantit le repérage
  mécanique d'une imprimante. Papier imprimable sur les deux faces requis ; ne pas
  utiliser le support siliconé d'étiquettes adhésives comme verso. Pour une étiquette
  collée sur une ancienne carte, laisser les dos désactivés.
- Le dos TCG est une image locale de **927 × 1353 pixels** (environ 399 ppp à taille
  réelle), non un dos natif 1 200 ppp. Source :
  [Yugipedia, Back-EN.png](https://yugipedia.com/wiki/File:Back-EN.png), téléchargée
  depuis `https://ms.yugipedia.com//e/e5/Back-EN.png`. Visuel et marques : Konami,
  pour les tests personnels de cette application, sans affiliation officielle.
- Chrome/Edge proposent « Enregistrer sous » pour choisir le dossier du ZIP.
  Sinon, le téléchargement suit les préférences du navigateur. Le ZIP et les
  PDF sont créés localement ; les images personnelles restent sur ce PC et ne sont
  envoyées à aucun service externe.

## Données, rendu et limites précises

- [YGOPRODeck v7](https://ygoprodeck.com/api-guide/) : le catalogue **général complet**
  fournit les identifiants, caractéristiques, archétypes, illustrations et variantes.
  Le catalogue `language=fr` seul est incomplet : il ne détermine plus quelles cartes
  existent dans l’application. Les noms anglais et de prépublication restent recherchables.
- Textes français : YGOPRODeck FR, complété pour **toutes les cartes** par
  [Team13fr / IgnisMulti](https://github.com/Team13fr/IgnisMulti). Si une traduction manque,
  l’application consulte la [base officielle Konami FR](https://www.db.yugioh-card.com/yugiohdb/card_search.action?request_locale=fr).
  Les correspondances reposent sur les identifiants, pas sur une ressemblance de noms.
  Une recherche officielle complète aussi les petits groupes de résultats pour retrouver
  les noms français récents. La source de chaque traduction est conservée avec la carte.
- Le catalogue et la base communautaire sont réactualisés après 24 h **sans redémarrage** :
  contrôle à l’ouverture, au retour dans la fenêtre et chaque minute tant qu’elle reste ouverte.
  Le bouton **Actualiser le catalogue** permet une vérification immédiate (une par 30 secondes).
  Le nombre de cartes et la date figurent sous la recherche. Les textes officiels consultés
  sont mis en cache pendant sept jours, puis revérifiés lors d’une consultation.
- Les fichiers `.cache/catalog-v3.json`, `.cache/official-fr-v1.json` et les illustrations
  sont conservés sur disque. Les illustrations téléchargées qui ne servent à **aucun deck**
  et n’ont pas été affichées depuis 90 jours sont supprimées automatiquement ; elles
  seront retéléchargées si besoin. Les images utilisées par un deck et les images
  personnelles (stockées dans les decks) ne sont jamais supprimées.
- Un deck créé avant la sortie d’une carte peut contenir son numéro provisoire
  (ex. 101402092) : il est reconnu à l’import, comme les numéros d’illustration alternative. Une panne réseau ou une réponse invalide ne remplace pas le
  dernier catalogue sain ; une nouvelle tentative automatique a lieu après cinq minutes.
  Internet reste nécessaire pour une illustration ou traduction jamais téléchargée.
  Les images téléchargées sont réutilisées, avec une file limitée à quatre requêtes/s maximum.
- Une carte absente de YGOPRODeck peut encore nécessiter d’attendre sa publication dans
  cette source. Sans traduction française exploitable, elle reste visible avec un avertissement
  et propose un ajout explicitement en anglais original. Les traductions provisoires
  restent identifiées comme telles. Les cartes déjà enregistrées ne sont modifiées
  que par le bouton dédié d’actualisation des textes du deck, pas par l’actualisation du catalogue seule.
- Diagnostic des quatre archétypes signalés : `node scripts/check-catalog.mjs` (connexion requise).
  Tests hors ligne de fusion, recherche, traduction, expiration et reprise après panne : `npm test`.
  L’ancien `scripts/update-french.mjs` et `data/pendulum-fr.json` sont conservés pour les
  anciens tests ; ils ne sont plus nécessaires au fonctionnement du nouveau catalogue.
- Moteur [YGO Carder / lauqerm](https://github.com/lauqerm/ygocarder), modèles
  Grezar, 9558able, SlackerMagician et icycatelf. Sources et adaptations documentées
  dans `lib/ygocarder/ADAPTATIONS.md`. Ressources et polices servies localement.
- Cadres Normal, Effet, Rituel, Fusion, Synchro, Xyz, Lien, Magie, Piège, Jeton et
  variantes Pendule. Rush Duel et cartes Compétence ne sont pas pris en charge.
- Le moteur recompose les cartes à partir de modèles communautaires détaillés ;
  il ne reproduit pas les finitions holographiques et ne garantit pas une identité
  pixel par pixel avec chaque édition physique. Les cartes portent « PROXY-FR » ou « PROXY-EN » selon la langue choisie.
- Un effet incomplet, un texte anglais sans choix EN explicite, une échelle manquante
  ou des flèches incohérentes bloquent la composition.
- La netteté des illustrations dépend de la source. Importer un original haute
  définition améliore les images de faible résolution.
- Les illustrations Pendule fournies par l’API sont cadrées depuis le haut,
  conformément à la fenêtre visible sur la carte complète. Les illustrations
  personnelles restent centrées par défaut. Un cadrage manuel existant est conservé :
  « Réinitialiser le cadrage » applique le nouveau réglage automatique.
- La mention « Proxy — test personnel » a été retirée du bas des cartes.
  Le repère d’édition « PROXY-FR » est conservé.

## Vérifications

```sh
npm run check
```

`npm run check` enchaîne la vérification des types (`npm run typecheck`), l’analyse du code
(`npm run lint`), les tests (`npm test`) et la compilation (`npm run build`).
Les couleurs du thème sombre sont générées par `node scripts/build-theme.mjs` à partir
de `src/style.css` : relancez-le après avoir modifié des couleurs.

Pour les tests navigateur, démarrer une instance **isolée** dans un autre terminal
PowerShell (aucun deck personnel modifié et aucune imprimante appelée) :

```powershell
$env:PORT='3001'
$env:ATELIER_DATA_DIR=Join-Path (Get-Location) 'tmp/qa/library-v2-test'
$env:ATELIER_NO_BROWSER='1'
$env:ATELIER_NO_IDLE_EXIT='1'
node server/index.mjs --production
```

Puis :

```sh
node scripts/revision-e2e.mjs
node scripts/e2e.mjs
node scripts/variants-e2e.mjs
```

Le test navigateur nécessite le serveur en fonctionnement et Chrome installé.
Il vérifie des données réelles, les variantes d’illustration, les quantités,
l’import de liste, la restauration du deck, le ZIP, les dimensions, l’appel à
l’impression (simulé sans utiliser l’imprimante) et l’affichage mobile.
Le scénario de révision génère `output/pdf/deck-decouverte-v2.pdf` et vérifie
la migration, la bibliothèque, la duplication et le nouveau parcours d’impression.
Le second scénario vérifie aussi les variantes Pendule Normal, Fusion, Synchro,
Xyz et Rituel, les icônes de Magie, le rendu 600 ppp et le parcours du sélecteur
d’enregistrement (simulé, sans écrire dans un dossier personnel).
Les PDF ont été rendus et inspectés visuellement ; `scripts/check-pdf.py`
contrôle leur géométrie avec `pdfplumber`. Aucune impression physique n’a été lancée.

Le lanceur Windows est `desktop/launcher.mjs`, démarré par `Atelier Proxy.cmd`.
Son contrôle de démarrage utilise `127.0.0.1` : il ne dépend pas du délai de
résolution IPv6 de `localhost`. L’adresse affichée dans le navigateur reste
inchangée. `desktop/test-launcher.ps1` teste le démarrage réel du lanceur sur les
ports isolés 3013 à 3015 : second lancement sans doublon, remplacement d’un serveur
obsolète et passage au port suivant s’il est occupé, puis arrête ses serveurs temporaires. `Atelier Proxy.cmd --diagnose` vérifie le serveur habituel sans ouvrir
de navigateur et écrit le résultat dans `.cache/launcher-diagnostic.log`.
`desktop/install-shortcut.ps1` installe uniquement le raccourci de l’utilisateur
courant, sans droits administrateur ni démarrage automatique à l’ouverture de session.

Organisation : `server/` fournit le catalogue et le cache ; `src/domain.mjs`
normalise les cartes ; `src/render.tsx` compose chaque carte ; `src/pdf.mjs`
et `src/print.mjs` créent les sorties à taille réelle ; `src/main.tsx` assemble l’interface,
dont les panneaux, dialogues et hooks sont dans `src/app/`. `server/lifecycle.mjs` gère
l’empreinte du code et l’arrêt automatique, `server/maintenance.mjs` les sauvegardes et le
nettoyage du cache.

Application locale indépendante de Konami, pour tests personnels. Les cartes,
illustrations, marques et ressources graphiques appartiennent à leurs ayants droit.
