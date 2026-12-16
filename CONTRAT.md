# Contrat de marque — Station OLMO lux

Ce contrat régit les visuels préparés par la station. La charte graphique OLMO lux de **juillet 2026** fait référence ; en cas de doute, les sources citées en fin de document l'emportent. `contract.json` est la version machine de ce contrat : dans `themes`, `name` porte le nom de la collection et `label` la couleur des sur-titres.

## Le noyau — trois règles

1. **Le vrai d'abord.** La rareté doit être vraie : brodé à la demande. Aucun faux avis, aucun faux client, aucune fausse urgence, aucun prix barré, aucun code promo.
2. **Le fil se photographie, il ne se génère pas.** Les images générées par IA sont admises pour l'ambiance seulement ; jamais pour montrer la broderie de près, sur le site comme en publicité. Les mockups Gelato s'appellent des **visuels**, jamais des « photos ».
3. **Une collection, un thème.** Un contenu City Club se compose en `city`, un contenu Night Shift Club en `night`. Les collections se distinguent par la lumière et la palette, jamais par le niveau de finition.

## Palettes et thèmes

Cinq couleurs de marque ; les nuances de soutien (`noir-2`, `noir-3`, `brun`, `blanc`, `sable`) donnent la profondeur et ne portent jamais l'identité seules.

| Couleur | Hex | Usage |
|---|---|---|
| noir | `#1d1d1b` | Encre principale, fond du hero, fond Night Shift Club. |
| marine | `#0c1b33` | Fond alternatif (`surface-alt`), respiration entre les deux univers ; broderie sur clair, emblème. |
| blanc-casse | `#f8f8f2` | Fond de page City Club, texte sur fond sombre. |
| or | `#c5a647` | Broderie, filets, emblème, bouton d'achat sur fond sombre uniquement ; par touches, jamais en aplat large. |
| terra | `#963e07` | Accent chaud du thème `city` : liens, sur-titres, mot-symbole sur fond clair. |

| | `city` — City Club | `night` — Night Shift Club |
|---|---|---|
| Fond | clair : blanc-casse | sombre : noir |
| Encre | `#1d1d1b` | `#f8f8f2` |
| Encre douce / faible | `#4a4a46` / `#6a6a64` | `#cfcfc6` / `#a8a8a0` |
| Accent, sur-titres | terra `#963e07` | or `#c5a647` |
| Mot-symbole « OLMO lux » | terra pour les deux mots | « OLMO » or, « lux » blanc-casse |
| Filets | `rgba(29,29,27,0.12)` / `rgba(29,29,27,0.4)` | `rgba(248,248,242,0.12)` / `rgba(248,248,242,0.4)` |

- L'or n'est **jamais** texte sur fond clair (2,2:1 sur blanc-casse) ; sur fond clair l'accent est terra. Le terra ne va jamais sur fond sombre (2,4:1 sur noir). Sur marine, l'or en texte est permis (7,3:1).
- Bouton d'achat : noir sur fond clair, or sur fond sombre ; jamais de bouton or sur fond clair. Un seul accent de mise en avant par écran.
- Dégradés tonals seulement (écart de luminance < 1,5:1), jamais sur un texte, un bouton ou l'emblème ; `satin-or` est réservé aux filets de 1 à 2 px.
- Le détail City Club fil or pose un fond marine (`surface-alt`) : l'or y est un accent autorisé sur fond sombre (7,3:1).

## Typographie

- **Gilda Display 400** : titres et prix. La graisse 700 n'existe pas : jamais de gras.
- **Cinzel** : sur-titres, étiquettes de collection en capitales, libellés et boutons.
- **Lora** : texte courant, légendes, mentions et signature en italique (« lux » du mot-symbole, « OLMO lux · Est. 2025 » une fois par écran au plus).
- Quinn Display Bold est réservé à l'impression, jamais sur le web.

## Fils et coloris

- **Night Shift Club : fil or exclusivement.** Les 12 fichiers `nsc-noir` du dossier de la station sont écartés.
- **City Club : fil noir ou fil or**, jamais de fil or sur coloris clair.
- Hoodie et sweat : lockup complet centré poitrine, phénix seul au poignet gauche. Seule année brodée : « Est. 2025 ».
- **Signature** : phénix seul sur la poitrine gauche, fil or sur coloris sombres / fil noir sur coloris clairs (voir « Collection Signature »).

Sur **80 fichiers** dans le dossier de la station : **68 conformes** (50 hoodie/sweat ci-dessous + 18 Signature) et **12 écartés** (`nsc-noir`).

Les 50 fichiers conformes hors Signature :

| Produit | Collection | Fil | Coloris (slugs des fichiers) | Fichiers |
|---|---|---|---|---|
| Hoodie | City Club | noir | arctic-white, heather-grey | 4 |
| Hoodie | City Club | or | charcoal, deep-black, oxford-navy | 6 |
| Sweat | City Club | noir | heather-gray | 4 |
| Sweat | City Club | or | black, charcoal-heather, navy | 12 |
| Hoodie | Night Shift Club | or | charcoal, deep-black, oxford-navy | 12 |
| Sweat | Night Shift Club | or | black, charcoal-heather, navy | 12 |

Les 12 fichiers écartés (Night Shift Club, fil noir) :

- `hoodie-nsc-noir_arctic-white_{editor_front,editor_wrist-left-embroidery,premium_model_female_woman1_front,premium_model_male_man1_front}.png`
- `hoodie-nsc-noir_heather-grey_{editor_front,editor_wrist-left-embroidery,premium_model_female_woman1_front,premium_model_male_man1_front}.png`
- `sweat-nsc-noir_heather-gray_{editor_front,new_premium_model_editorial-2,new_premium_model_male_man2_front,premium_model_male_man1_front}.png`

## Collection Signature

Source : `Charte Graphique\Grok pour olmo lux\Photo produit mockup Signature\` — 18 PNG (7 t-shirts) et le CSV `renommage_signature.csv`.

- **T-shirt Signature**, collection permanente, **41 €** (source site : `docs/CLAUDE.md`).
- **Broderie** : phénix seul de 5,3 × 5,2 cm, poitrine gauche (`zone-tshirt`, `design-system/broderie.md`) ; fil or sur coloris sombres, fil noir sur coloris clairs ; pas de DTG au dos.
- **Thème** : `city` clair (accent terra) ; la charte de juillet 2026 n'a pas de thème Signature, aucune couleur hors système n'est créée.
- **18 visuels** : Gildan 5 vues (4 en situation + 1 détachée), Sols 13 vues. Les 4 vues Gildan en situation sont entièrement opaques et composées en bandeau éditorial ; les 14 autres vues sont détachées (transparentes).

| Coloris (slug) | Libellé | Marque | Fil |
|---|---|---|---|
| `gildan-blanc` | blanc Gildan | Gildan | noir |
| `sols-vert-empire` | vert empire Sols | Sols coton bio | or |
| `sols-off-white` | off-white Sols | Sols coton bio | noir |
| `sols-noir-profond` | noir profond Sols | Sols coton bio | or |
| `sols-bleu-marine` | bleu marine Sols | Sols coton bio | or |
| `sols-beige-fonce` | beige foncé Sols | Sols coton bio | noir |
| `sols-vert-printemps` | vert printemps Sols | Sols coton bio | noir |

Visuels en situation (photo opaque, broderie à contrôler) :

- `tshirt-signature-gildan-blanc_editor1_front`
- `tshirt-signature-gildan-blanc_person1_female_front`
- `tshirt-signature-gildan-blanc_person2_female_front`
- `tshirt-signature-gildan-blanc_person2_male_front`

- **Mentions** (`contract.json` → `copy.mentions`) : `signature` « Visuel produit · t-shirt Signature, {color}, broderie {thread} » ; `signature_scene` « Visuel en situation · t-shirt Signature, {color}, broderie {thread} » ; `signature_porte` « Visuel porté · t-shirt Signature, {color}, broderie {thread} » ; `signature_col` « Détail du col · t-shirt Signature, {color} » (macrophotographie du col, sans mention de broderie).
- **Détails** : `detail_signature_or` « Visuel de broderie · phénix fil or, poitrine gauche » ; `detail_signature_noir` « Visuel de broderie · phénix fil noir, poitrine gauche ». Titres `copy.detail.signature_or` « Le phénix, fil or. » / `signature_noir` « Le phénix, fil noir. » ; étiquettes `detail_labels` « Phénix fil or » / « Phénix fil noir ».
- **Copie** : titres Signature (`copy.signature`) « La signature, au cœur. », « Brodé, pas imprimé. », « L'infini à fleur de peau. ».

## Les trois gabarits

| Gabarit | Rôle | Image | Mention |
|---|---|---|---|
| **Ouverture** — le vêtement | Montrer la pièce | mockup Gelato `editor_front`, `face`, `new_flatlay_front` ou `person*` ; photo opaque / col en bandeau éditorial | `Visuel produit · …`, `Visuel en situation · …`, `Visuel porté · …`, `Détail du col · …` |
| **Détail** — la broderie | Montrer le fil | fichier de broderie du dossier (phénix seul pour Signature) | `Visuel de broderie · …` |
| **Prix** — la carte | Prix et action | mockup Gelato (visuel de face ; T-shirt 41 € pour Signature) | `Visuel produit · …` |

- **Ouverture** : étiquette de collection et titre (Gilda 400) en haut à gauche, vêtement en bas à droite. Une idée par image, aucun appel à l'action.
- **Détail** : lockup City Club fil or (fond marine, accents or), ou phénix fil noir / fil or, à partir des fichiers de broderie du dossier, jamais d'une photo de la pièce. Titre de détail et petite étiquette « Le détail ».
- **Prix** : Hoodie 69 €, Sweat 59 €, T-shirt Signature 41 €, « Livraison offerte », filet `satin-or`, puis « Lien en bio ». La carte Prix Signature n'affiche que la ligne 41 €. Pas de phrase, pas de prix barré. Seul gabarit qui porte l'appel à l'action.
- **Visuel en situation** : les 4 vues Gildan opaques du t-shirt Signature sont composées en bandeau éditorial, hors des trois gabarits, avec la mention `Visuel en situation · …` et l'avertissement de contrôle de la broderie.
- **Mentions** : en Lora, dans le coin libre du bas, à l'intérieur du recadrage 1:1 (gabarits 4:5 : entre y = 1138 et y = 1186). Modèles de `contract.json` → `copy.mentions` :

| Cas | Modèle |
|---|---|
| Visuel produit | `Visuel produit · {product} {collection}, {color}, broderie {thread}` |
| Visuel porté | `Visuel porté · {product} {collection}, {color}, broderie {thread}` |
| Poignet gauche | `Visuel de broderie · poignet gauche, {product} {collection}, broderie {thread}` |
| Détail City fil or | `Visuel de broderie · lockup City Club, fil or` |
| Détail City fil noir | `Visuel de broderie · phénix fil noir, poitrine et poignet gauche` |
| Détail Night fil or | `Visuel de broderie · phénix fil or, poitrine et poignet gauche` |
| Visuel Signature | `Visuel produit · t-shirt Signature, {color}, broderie {thread}` |
| Visuel en situation Signature | `Visuel en situation · t-shirt Signature, {color}, broderie {thread}` |
| Visuel porté Signature | `Visuel porté · t-shirt Signature, {color}, broderie {thread}` |
| Détail col Signature | `Détail du col · t-shirt Signature, {color}` |
| Détail Signature fil or | `Visuel de broderie · phénix fil or, poitrine gauche` |
| Détail Signature fil noir | `Visuel de broderie · phénix fil noir, poitrine gauche` |

- Les mentions reprennent le coloris du mockup (exemples des gabarits sources : gris chiné, blanc, anthracite chiné). Un fichier `premium_model` ou `editorial-2` est un **visuel porté**, pas un visuel produit.

## Formats

| Format | Taille | Usage |
|---|---|---|
| Post 4:5 | 1080 × 1350 | format par défaut |
| Story 9:16 | 1080 × 1920 | stories et reels ; **250 px libres en haut et en bas** |
| Carré 1:1 | 1080 × 1080 | carrousel et statut WhatsApp |

- En 9:16, titre et mention restent dans la zone sûre, hors des 250 px du haut et du bas.
- En 1:1, la mention et l'essentiel du titre restent dans le carré central de 1080 × 1080.

## Copie

- **Titre : 6 mots au plus**, une idée par image, posé sur une zone calme. Les cartes Prix n'ont pas de phrase.
- **Ton calme, direct, concret** : convaincre, pas vendre ; phrases courtes, faits vrais. Français de base, noms de collection en anglais.
- **Pas de slogan inventé** : seul « L'infini à fleur de peau » peut signer, en Lora italique, une fois par écran au plus ; il sert aussi de titre Signature (`copy.signature`).
- Titres validés (`contract.json` → `copy`) : City Club — « En pleine lumière. », « La ville, en fil. », « Brodé, pas imprimé. » ; Night Shift Club — « Quand le monde se tait. », « L'or sur le noir. », « Le quart de nuit essentiel. » ; Signature — « La signature, au cœur. », « Brodé, pas imprimé. », « L'infini à fleur de peau. » ; Détail — « Le nom, brodé or. », « Le phénix, fil noir. », « Le phénix, fil or. ».
- **Un seul appel à l'action par visuel** : « Lien en bio », sur la carte Prix. Aucun emoji. Collections unisexes.

## Prix et réassurance

- **Hoodie 69 €, sweat 59 €, t-shirt Signature 41 €** : un seul prix par produit, jamais de prix barré, aucune remise, aucun code promo.
- **« Livraison offerte »** uniquement : ne pas promettre de délai non vérifié (le « expédié sous 4 à 8 jours » du site n'est pas repris).
- **« Lien en bio »** est l'appel à l'action de la carte Prix.
- Le t-shirt Signature (41 €) est désormais dans le périmètre : 18 visuels, thème `city` clair, carte Prix limitée à la ligne 41 €.

## Interdits

- « streetwear » ; « marque française » ; « éco-responsable » ; l'ancien slogan « L'art de se vêtir ».
- Appeler les mockups des « photos » : dire « visuels produit ».
- Faux avis, faux clients, fausse urgence, prix barrés, « prix imbattables », codes promo, remises.
- Or en texte sur fond clair ; terra sur fond sombre ; texte or sur blanc, blanc-casse ou sable.
- Dégradé sur l'emblème ; redessiner, recadrer, tourner ou recolorer l'emblème ; Gilda Display en gras.
- Emoji, plusieurs appels à l'action dans un même visuel, délai de livraison non vérifié.
- Image générée par IA montrant la broderie de près ; régénération IA d'un visuel Gelato.

## Préflight — contrôles automatiques

| id | Contrôle | Règle | Niveau |
|---|---|---|---|
| `theme` | Collection et thème | Contenu City Club en `city`, Night Shift Club en `night`, Signature en `city` clair (pas de thème propre dans la charte) ; aucun mélange. | bloquant |
| `thread` | Fil et coloris | Night Shift Club : fil or exclusivement (12 fichiers `nsc-noir` écartés) ; City Club : fil noir ou fil or, jamais de fil or sur coloris clair ; Signature : fil or sur coloris sombres, fil noir sur coloris clairs. | bloquant |
| `contrast` | Contraste de l'encre et de l'accent | 4,5:1 minimum pour le texte courant ; l'or n'est jamais texte sur fond clair. | bloquant |
| `copy` | Copie | Titre de 6 mots au plus, affichable dans la zone de texte du gabarit, aucun terme interdit (ancien slogan, photos, délais, emoji, streetwear…) ; carte Prix Signature : seule la ligne 41 €. | bloquant |
| `price` | Prix | Hoodie 69 €, sweat 59 €, t-shirt Signature 41 € ; aucun prix barré. | bloquant |
| `source` | Source fidèle | Visuel Gelato d'origine, aucune régénération IA. | bloquant |
| `modele` | Visuel porté | Mockup Gelato : vérifier la broderie avant diffusion. | avertissement |
| `broderie` | Détail broderie | Fichier de broderie du dossier, pas une photo de la pièce. | avertissement |
| `scene` | Visuel en situation | Visuel en situation (photo opaque) : la broderie est une illustration, contrôle visuel avant diffusion (avertissement). | avertissement |

## Limites connues

- **Pas d'emblème vectoriel** : les quatre déclinaisons validées (or sur noir, or sur marine, marine sur clair, noir sur clair) ne sont pas dans le dossier ; la charte interdit de le redessiner. La station utilise le mot-symbole « OLMO lux », comme les gabarits existants.
- **Signature** : 18 visuels pour 7 t-shirts (1 Gildan blanc, 6 Sols coton bio) ; sources Gildan et Sols ; 4 vues Gildan en situation entièrement opaques composées en bandeau éditorial — la broderie y est une illustration, l'avertissement de contrôle visuel reste requis ; thème `city` clair choisi faute de thème Signature dans la charte de juillet 2026.
- **Détail Signature** : le phénix fil or se compose sur fond marine (surface-alt) avec accent or pour la lisibilité de la broderie dorée ; le phénix fil noir se compose sur le fond clair city. Exception de gabarit : la collection reste en thème `city` clair.
- **Détail col Signature** : `editor_neck-inner` (beige foncé) est une macrophotographie détachée composée en bandeau éditorial ; mention « Détail du col · t-shirt Signature, {color} », sans revendiquer de broderie visible.
- **Visuels portés** : mockups Gelato (`premium_model`, `editorial-2`) dont la broderie doit être vérifiée avant diffusion.
- **Fichiers de broderie ≠ photos de la pièce** : les visuels de détail viennent des fichiers de broderie du dossier ; le rendu peut différer du fil brodé réel.
- **Aucune publication effectuée** : la station prépare et contrôle les visuels ; elle ne publie rien.

## Sources

Racine : `C:\Users\hasso\OneDrive\Bureau\Animation Graphic\animate\Projet t-shirt\`

- `Charte Graphique\Grok pour olmo lux\design-system\README.md`, `tokens.json`, `broderie.md`, `contrastes.md`, `canaux.md`, `agents.md` — règles, jetons, fils, ratios, formats et corrections de la charte.
- `Charte Graphique\Grok pour olmo lux\visuels_collections\README.md` et `_src\city_01_ouverture.html`, `city_02_detail.html`, `city_03_prix.html`, `night_01_ouverture.html`, `night_02_detail.html`, `night_03_prix.html` — gabarits et mentions.
- `Charte Graphique\Grok pour olmo lux\visuels_ads\2026-10-20_propositions\A_brode_pas_imprime_4x5.html`, `B_sweat_prix_4x5.html`, `C_phenix_poignet_4x5.html`, `D_fondateur_gabarit_4x5.html`, `E_brode_pas_imprime_9x16.html`, `F_fait_pour_vous_4x5.html` — ton.
- `Charte Graphique\Règle strict créa ads olmo lux.md` — fidélité broderie 1:1, zéro chaînage IA ; `ADN Résumé Exécutif olmo lux.md` — positionnement et ton.
- `Charte Graphique\Grok pour olmo lux\Pack olmo brodérie\` — fichiers de broderie (lockup City Club, phénix fil or / fil noir).
- `Charte Graphique\Grok pour olmo lux\Photo produit mockup Signature\` — 18 visuels Signature (7 t-shirts) et `renommage_signature.csv` (coloris, fils, visuels en situation).
- Site (documentation) : `docs/CLAUDE.md` — grille de prix (hoodies 69 €, sweats 59 €, t-shirts Signature 41 €).
- Dossier de la station : `C:\Users\hasso\OneDrive\Bureau\Projet Hassouny\work with deepseek\mockups-gelato-png\` — 80 visuels (68 conformes dont 18 Signature, 12 `nsc-noir` écartés).
