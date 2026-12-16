# Station OLMO lux

Un outil web local pour composer les visuels d’OLMO lux à partir des mockups Gelato d’origine, sous le contrôle de la charte de marque (juillet 2026). Conçu par Altinum.

Ce n’est pas une boutique et ce n’est pas un générateur d’images : la station assemble des visuels provenant du dossier (mockups Gelato hoodies/sweats, 18 visuels Signature, pack de broderie), applique le thème de la collection, vérifie le contrat avant sortie et exporte un PNG prêt à publier.

## Démarrer

Prérequis : Node.js 22 ou plus récent, un navigateur récent (Chrome / Edge / Firefox).

```powershell
cd station-olmo-lux
node serve.mjs
```

Ouvrir ensuite **http://127.0.0.1:8787** (le port se change : `node serve.mjs 8790`).

> Le serveur local est nécessaire : ouvrir `index.html` en double-clic (`file://`) empêche le navigateur de lire `contract.json` et bloque l’export du canvas. Aucune dépendance à installer, aucun accès réseau externe.

## Ce que fait la station

- **68 visuels conformes sur 80.** 50 hoodies/sweats (City Club et Night Shift Club) + **18 visuels Signature** pour 7 t-shirts. Les 12 fichiers `nsc-noir` contredisent le contrat (« Night Shift Club, fil or exclusivement ») et sont écartés, expliqué dans la colonne « Le contrat ».
- **Trois collections.**
  - **City Club** → thème `city` (clair, accent terra).
  - **Night Shift Club** → thème `night` (sombre, accent or).
  - **Signature** → t-shirt crewneck, collection permanente ; la charte de juillet 2026 ne lui donne pas de thème propre, la station l’affiche donc dans le thème `city` clair, sans créer de couleur hors système.
  Toute l’interface suit la collection choisie, pas seulement l’aperçu.
- **Signature en détail** : 1 Gildan blanc (5 vues), 6 Sols coton bio — vert empire (fil or), off-white (fil noir), noir profond (fil or), bleu marine (fil or), beige foncé (fil noir), vert printemps (fil noir). Prix unique **41 €**. Le sélecteur de pièce devient « T-shirt Signature », les coloris portent la marque (Gildan / Sols coton bio), et le détail montre le **phénix seul** (poitrine gauche) avec le fil du coloris.
- **Trois gabarits** fidèles au langage des visuels de collection déjà validés :
  - **Ouverture** — le vêtement, un titre, la mention, sur le thème de la collection. Les 4 vues Gildan en situation (photo opaque : Éditorial, Porté femme 1/2, Porté homme) et la macrophotographie « Détail col » passent en **bandeau éditorial** : image en haut, texte dans un bandeau au thème sous l’image.
  - **Détail** — la broderie : lockup City Club fil or sur fond marine, phénix fil noir sur fond clair city (lisibilité), phénix fil or sur fond nuit pour Night Shift Club ; phénix fil or sur marine ou phénix fil noir sur clair pour Signature.
  - **Prix** — Hoodie 69 € / Sweat 59 € pour City Club et Night Shift Club ; ligne unique **T-shirt 41 €** pour Signature ; « Livraison offerte », « Lien en bio », un seul appel à l’action.
- **Trois formats** : Post 4:5 (1080 × 1350), Story 9:16 (1080 × 1920, 250 px libres en haut et en bas), Carré 1:1 (1080 × 1080).
- **Vues** : les **68 vues de l’inventaire sont accessibles** via leurs boutons (aucune n’est remplacée en silence). Hoodies/sweats : Devant, Poignet brodé, Porté · femme/homme/éditorial (et variantes). Signature : Devant, À plat, Éditorial, Détail col, Porté · femme 1/2, Porté · homme, Porté · profil gauche/droit. La carte prix utilise toujours un visuel de face détaché ; le détail utilise le pack de broderie.
- **Titre** : six mots au plus, suggestions par collection, compteur en direct, titres du gabarit Détail adaptés au fil. Entrée dans le champ ne recharge jamais la page. Un titre trop long pour la zone de texte du gabarit (y compris un jeton de 80 caractères) est rendu sans débordement mais bloqué par le préflight.
- **Préflight en direct** dans « Contrôle avant sortie » : thème de la collection, fil et coloris, contrastes calculés (texte, accent, mention), copie (nombre de mots, zone de texte, motifs interdits : streetwear, ancien slogan, photos, délais, emoji, remises, etc.), source fidèle, prix, format. **Trois avertissements non bloquants** : visuel porté (mockup, broderie à contrôler), visuel en situation (photo opaque), détail broderie (fichier de broderie, pas une photo de la pièce). Le détail col porte la mention `Détail du col · …` sans revendiquer de broderie visible.
- **Export PNG** réel à la résolution native, nommé `olmo-lux_{collection}_{gabarit}_{pièce}_{coloris}_{fil}_{vue}_{format}.png`. Nom, image et entrée de journal sont figés au moment du clic. Chaque export s’inscrit dans le **Journal de production** (8 dernières sorties, conservées dans le `localStorage` du navigateur ; si le stockage est bloqué, le journal reste en mémoire pour la session et le signale).
- **Accessibilité** : contrôles en boutons avec `aria-pressed`, labels visibles ou masqués proprement, focus visible (y compris dans les segments), `aria-live` sur le statut et le toast, reduced motion respecté. Aucun défilement horizontal de 320 à 1440 px.

## Limites connues

- Pas d’emblème vectoriel (les quatre déclinaisons validées ne sont pas dans le dossier) : la station ne le redessine pas, elle signe avec le mot-symbole « OLMO lux », comme les gabarits existants.
- **Visuels en situation** : les 4 vues Gildan opaques et la vue « Détail col » de beige foncé viennent d’images en situation / macro détachée ; composées en bandeau éditorial. La broderie affichée reste une illustration de mockup, d’où l’avertissement du préflight.
- **Les visuels portés** sont des mockups Gelato : la broderie affichée est une illustration, d’où l’avertissement. La station ne retouche pas les mockups source (fidélité 1:1 au fichier d’origine).
- **Signature et thème** : pas de thème Signature dans la charte de juillet 2026 → thème city clair (accent terra), sans couleur hors système.
- **Le détail broderie** vient du pack de broderie du dossier, pas d’une photo de la pièce ; pour Signature, le détail montre le phénix seul, poitrine gauche.
- **Aucune publication** : la station prépare et contrôle, elle ne publie rien.
- **Aucun délai de livraison promis** : seule la mention « Livraison offerte » est reprise.

## Direction Archive — essais (16/12/2026)

Une mise en page expérimentale est accessible avec `?direction=archive` (par exemple `http://127.0.0.1:8787/?direction=archive`). **La mise en page classique reste le défaut** ; l’interface, les contrôles et l’export ne changent pas.

- **Ouverture — L’Affiche** : filet de tête, index de série, grand produit, titre à gauche.
- **Détail — La Planche** : macro de broderie et colonne de faits alignée sur filets (`FIL`, `MOTIF`, `PLACEMENT`).
- **Prix — L’Étiquette** : étiquette suspendue au filet de tête par un fil et un œillet, un seul `Lien en bio`, toujours « Livraison offerte ».
- `node tools/render_archive_samples.mjs` produit les deux séries d’essai (City hoodie gris chiné fil noir et Signature noir fil or) en Post, Story et Carré ; les planches et les PNG sont dans `essais-layout/`.
- Les mentions de ce mode prennent les libellés coloris du **site** (« Gris chiné », « Noir »). Les 2 fiches Night Shift Club brodées noir et les accessoires ne sont pas encore intégrés à l’inventaire ; ils restent à traiter au déploiement.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | Structure de la station (aperçu, poste de commande, contrat) |
| `styles.css` | Jetons de la charte (couleurs, typographies, hairlines, focus), responsive |
| `app.js` | Moteur : inventaire, options, préflight, rendu canvas (dont bandeau éditorial), export, journal |
| `contract.json` / `CONTRAT.md` | Contrat de marque exploitable (JSON) et sa version lisible (202 lignes) |
| `assets/data.js` | Inventaire des 68 visuels valides + 12 exclus, champs scène/personne/marque, 5 détails broderie |
| `assets/mockups/*.webp` | 68 visuels Gelato optimisés (WebP, 1800 px max, transparence conservée ; 4 scènes opaques en RGB) — 9,21 Mo |
| `assets/broderie/*.webp` | 3 fichiers de broderie du pack (lockup City Club or, phénix noir, phénix or) |
| `assets/fonts/` | Gilda Display, Cinzel, Lora (woff2 locaux) + `fonts.css` relatif |
| `serve.mjs` | Serveur statique local sans dépendance, écoute sur 127.0.0.1 uniquement |
| `tools/build_assets.py` | Pipeline reproductible : parse les deux sources, applique les règles, détecte scène/personne, optimise |
| `tools/build_report.json` | Rapport du dernier passage d’assets (comptes, tailles, vues, bbox) |
| `tools/test_station.mjs` | Test navigateur headless (CDP) : couverture de rendu, parcours Signature, copie, export, responsive, console |
| `tools/test_report.json` | Dernier rapport de test |
| `apercus/` | Aperçus livrés : interface (clair, nuit, mobile) et visuels PNG exportés |
| `shots/` | Captures de contrôle générées par `tools/test_station.mjs` |

## Sources de marque

Tout vient du dossier local du projet t-shirt, sans invention :

- `Charte Graphique/Règle strict créa ads olmo lux.md`
- `Charte Graphique/Grok pour olmo lux/design-system/` : `README.md`, `tokens.json`, `broderie.md`, `canaux.md`, `contrastes.md`, `agents.md`
- `Charte Graphique/Grok pour olmo lux/visuels_collections/` : gabarits `city_01..03`, `night_01..03`, README de contrôle
- `Charte Graphique/Grok pour olmo lux/Pack olmo brodérie/` : lockups et phénix brodés
- `Charte Graphique/Grok pour olmo lux/Photo produit mockup Signature/` : 18 PNG `tshirt-signature-*` + `renommage_signature.csv`
- `ADN Résumé Exécutif olmo lux.md`, `CLAUDE.md` (grille de prix : 69 / 59 / 41 €)
- Mockups hoodies/sweats : `mockups-gelato-png/` (62 PNG 3000 × 3000)
- Skill local `olmo-lux-design-system` (charte de juillet 2026, jetons, contrastes, broderie, canaux) : contrôle croisé du 16/12/2026 — 5 couleurs de marque, nuances, thèmes, CTA, focus et dégradés identiques aux jetons officiels ; la pastille sélectionnée en thème `night` utilise `or-faint` (18 %) et les survols du CTA sont dérivés des jetons. Aucun autre changement visuel ou interactif.

## Régénérer les assets

```powershell
& "C:\Users\hasso\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" tools\build_assets.py
```

Le script est idempotent (ne ré-encode pas les fichiers à jour), assert **80 / 68 / 12**, détecte les 4 scènes Gildan (alpha opaque), mappe les fils Signature (or sur coloris sombres, noir sur clairs), ajoute `signature_or`/`signature_noir` aux détails, et accepte `--mockups-src`, `--signature-src`, `--embroidery-src`, `--fonts-dir`, `--fonts-css` (ou les variables `OLMO_*`) pour rejouer sur une autre copie. Assets totaux : 10,09 Mo. Détail dans `tools/build_report.json`.

## Tester

Le serveur doit tourner sur le port 8787.

```powershell
node tools\test_station.mjs
```

Le test ouvre un Chrome headless isolé (chemin par défaut `C:\Program Files\Google\Chrome\Application\chrome.exe`, surchargeable par `CHROME_PATH`), vérifie :

- la couverture : les 22 combinaisons valides (pièce × collection × coloris × fil) × 3 gabarits en post, story / carré sur des cas clés, **les 68 vues de l’inventaire une par une via le vrai bouton de l’interface** — avec assertion sur l’identifiant du fichier résolu, pas seulement sur `state.view` — et les 15 combinaisons Signature en situation / détail col × 3 formats (mention et avertissement contrôlés) — **161 rendus sans échec** ;
- le parcours Signature par vrais clics : collection → coloris/fil → vue « profil droit » → gabarit Détail (titre phénix fil or) → Prix (carte T-shirt 41 €) → retour City Club (pièce Hoodie, thème city) ;
- le focus conservé après activation au clavier (Entrée réelle) d’un coloris et d’une vue — le bouton reconstruit retrouve le focus ;
- le contrôle des jetons de couleur de l’interface : pastille sélectionnée `night` en `or-faint` 18 %, survols du CTA dérivés par `color-mix` des jetons officiels, aucun hex hors charte ;
- la copie : titre de 7 mots, 80 caractères d’un seul jeton, ancien slogan (apostrophe droite et typographique), « photo », délai « sous 4 à 8 jours », emoji, « streetwear » → tous bloqués par le préflight ;
- la touche Entrée dans le champ Titre ne soumet pas et ne recharge pas la page ;
- l’export réel d’un PNG City Club (taille, magie PNG, journal) et d’une scène Signature (`olmo-lux_signature_ouverture_tshirt_gildan-blanc_noir_editorial_post.png`, 656 614 octets, magie PNG) ;
- les suggestions de titre (2e et 3e) s’appliquent bien ;
- le responsive 1440 / 1024 / 768 / 390 / 320 sans débordement horizontal, plus les captures mobiles Signature obtenues par vrais clics (3 collections, 7 coloris) ;
- l’état mobile rechargé (contrat replié, aperçu en premier) ;
- l’absence d’erreur console / page.

Dernier rapport : **161 rendus, 0 échec, 0 vue inaccessible, 0 situation non conforme, 0 erreur console** ; export City Club 914 932 octets, export Signature en situation 656 614 octets, magie `89504e470d0a1a0a` ; focus conservé ; aucun débordement de 320 à 1440 px.

## Concept

Station OLMO lux, v1.1 « Signature » — construite à partir du dossier OLMO lux et de la charte de juillet 2026. Conçue et assemblée par Altinum.
