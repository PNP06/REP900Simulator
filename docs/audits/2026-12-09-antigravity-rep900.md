# Audit technique REP 900 — revalidation sur `main`

- **Date :** 2026-12-09
- **Dépôt :** `PNP06/REP900Simulator` (simulateur pédagogique générique)
- **Référence auditée :** branche `main`, commit `5c75cb7e86e23f7a2a86e011256f644020d9c221`
- **Nature du document :** rapport d'audit expurgé pour relecture (dépôt public, données fictives et vérifications locales hors production)

## Périmètre et limites

Cet audit porte uniquement sur la robustesse logicielle, l'accessibilité clavier et la cohérence d'hébergement du simulateur pédagogique `REP900Simulator` :

- récupération des préférences navigateur (`localStorage`) invalides ou corrompues au démarrage ;
- parcours clavier (`Tab`, `Maj+Tab`, `Échap`), ordre d'empilement visuel et retour de focus dans les fenêtres et dialogues ;
- traitement des valeurs non finies (`NaN`, `Infinity`, `-Infinity`) dans les fonctions de formatage et les affichages ;
- invariants logiciels du modèle pédagogique (`js/physique.js`), sans toucher aux paramètres physiques, aux seuils ni aux aléas ;
- écart d'hébergement concernant le formulaire de retours (relevé pour décision, sans ajout de service).

Sont **explicitement hors périmètre** : toute procédure réelle d'exploitation, toute modification de paramètres physiques ou d'aléas, tout déploiement, ainsi que tout autre dépôt ou projet.

---

## Synthèse des constats confirmés sur `main`

| Réf. | Domaine | Constat confirmé sur `main` | Impact | Action prévue |
| --- | --- | --- | --- | --- |
| A1 | Préférences navigateur | Clés inconnues ou héritées de `Object.prototype` dans `rep900-charts` / `rep900-mcharts` | `TypeError` au démarrage (page bloquée) | Lot 1 (`[Correctifs audit] REP900`) |
| A2 | Préférences navigateur | Valeur non-tableau dans `rep900-tourVu`, ou score hors `[0, 3]` / valeur primitive dans `rep900-best`, `rep900-done`, `rep900-fold` | `TypeError` ou `RangeError` au démarrage / à la sauvegarde | Lot 1 (`[Correctifs audit] REP900`) |
| A3 | Préférences navigateur | Catégorie inconnue dans `rep900-hmCat`, thème invalide dans `rep900-theme`, niveaux non finis ou hors `[0, 1]` dans `rep900-snd` | Catalogue vide, `aria-label` dégradé (`undefined`), affichage `NaN %` / erreur Web Audio `AudioParam` | Lot 1 (`[Correctifs audit] REP900`) |
| B1 | Clavier et focus | `ovTop()` s'appuie sur l'ordre DOM au lieu du `z-index` ; `#fb` (`z-index: 60`) passe derrière `#about`/`#srcov`/`#limov` (`80`/`82`) | Piège de focus sur une fenêtre masquée et `#fb` invisible depuis la barre de lecture | Lot 1 (`[Correctifs audit] REP900`) |
| B2 | Clavier et focus | Condition `&& !ovTop()` à la fermeture d'une fenêtre `.ov` superposée à une autre `.ov` (`#menu`, `#brief`, `#debrief`) | Retour de focus perdu (`document.body`) | Lot 1 (`[Correctifs audit] REP900`) |
| B3 | Clavier et focus | Écouteurs `Escape` séparés sans priorité unique ; tiroir `#hmSet` non piégé dans `#menu` ; `#tour` ouvert depuis `#brief` laisse le focus sous-jacent ; popovers `#sndPop`/`#synpal`/`#gpop` sans retour de focus | Un seul `Échap` ferme deux fenêtres à la fois ; `Tab` s'échappe ou reste piégé derrière la fenêtre visible | Lot 1 (`[Correctifs audit] REP900`) |
| C1 | Affichages non finis | `sgn`, `sciTxt`, `sci`, `hms`, `dur` (`js/outils.js`) ne filtrent pas toutes les valeurs non finies | Rendus `+—`, `—·10Infinity`, `NaN:NaN:NaN`, `Infinity h NaN`, `-Infinity s` ou faux `0` | Lot 1 (`[Correctifs audit] REP900`) |
| C2 | Affichages non finis | Courbes, mini-courbes, jauges et barres (`js/bandeau.js`, `js/panneaux.js`, `js/interface.js`) exposés à `clamp(NaN, a, b) === NaN` et `Infinity` | Attributs SVG/CSS `NaN` ou courbes bloquées en cas de donnée non finie | Lot 1 (`[Correctifs audit] REP900`) |
| D1 | Invariants moteur | `makeState` (`js/physique.js:94`) calcule `Math.log(s.n)` sans plancher `1e-14` ; `volRea` (`js/physique.js:57`) non gardé contre non-finis / `C0 >= 7700` ; division `0/0` possible dans `dTc` si `s.flow === 0` et `Q === 0` | `s.rate` passe à `NaN` de façon permanente dès le 2e pas si `P = 0` sans `critR` ; `NaN` possible dans `volRea` / `dTc` | Lot 1 (`[Correctifs audit] REP900`) |
| D2 | Invariants moteur | En scénario TMI prolongé (> 4 h sans GMPP et `alpha >= 0,15`), `s.flow` décroît exponentiellement jusqu'à `~1e-183` (puis sous-flux à `0`), produisant `s.DTp ~ 1e+181` puis `Infinity` | Documenté ; aucun paramètre physique modifié | Pour information / suivi ultérieur |
| E1 | Formulaire retours | Hébergement basculé sur Cloudflare Workers fichiers statiques (`wrangler.jsonc`, commit `5c75cb7e`), alors que le formulaire `retour` reste câblé pour Netlify Forms (`data-netlify="true"`, `POST /`) | Envoi en ligne en échec sur Cloudflare (repli « Copier le texte » conservé) | Décision canal attendue avant ajout de service |
| F1 | CI existante sur `main` | Commit `5c75cb7e` a ajouté `<script src="https://ddlab.fr/pied.js" defer>` dans `index.html:505` | `tests/interface.test.mjs:223` échoue (`ERR_INVALID_URL_SCHEME`) et les tests desktop `noScroll` échouent quand le pied de page externe se charge (run CI `45792079221`) | Documenté, hors lot 1 |

---

## Détail des constats

### A. Récupération de préférences navigateur invalides au démarrage

Toutes les préférences sont lues via `store(k)` (`js/outils.js:20`), qui protège uniquement `JSON.parse` et les erreurs d'accès `localStorage`, sans valider le schéma ni les bornes des valeurs retournées. Reproduits sur `main` dans Chromium :

1. **`rep900-charts` et `rep900-mcharts`** (`js/interface.js:13-14`, `js/panneaux.js:300-302, 331-334`) :
   - `buildCharts()` ne filtre pas `A.charts` par rapport à `CH` : une clé inconnue (`["invalide"]`) provoque `TypeError: Cannot read properties of undefined (reading 't')` dès `js/demarrage.js:68`, interrompant le démarrage avant `themeApply()`, `openMenu()` et la boucle `frame()`.
   - `buildMini()` teste `CH[k]` sans `Object.hasOwn(CH, k)` : une clé héritée du prototype (`["toString"]`) passe le filtre puis provoque `TypeError: Cannot read properties of undefined (reading 'map')`.
2. **`rep900-tourVu`** (`js/visite.js:174`) :
   - `(store('tourVu') || []).map(...)` suppose un tableau dès que la valeur est « truthy ». Un objet (`{"a":1}`), nombre ou chaîne déclenche `TypeError: (store(...) || []).map is not a function` dans `openMenu()`, laissant l'accueil vide.
3. **`rep900-best`, `rep900-done`, `rep900-fold`** (`js/interface.js:549, 571, 606-608, 626`, `js/panneaux.js:306, 314`, `js/demarrage.js:36`) :
   - Dans `hmCards()`, `'★'.repeat(best[x.id]) + '☆'.repeat(3 - best[x.id])` déclenche `RangeError: Invalid count value` si une entrée vaut `< 0`, `> 3`, un non-entier ou une valeur non finie (ex. `{"div": 5}`).
   - Si `best`, `done` ou `fold` contient une primitive JSON « truthy » (ex. `"abc"`), l'écriture `obj[k] = ...` échoue en mode strict avec `TypeError: Cannot create property ... on string`.
4. **`rep900-hmCat`** (`js/interface.js:604, 613, 618-621`) :
   - Une catégorie inconnue (`"inconnue"`) est conservée sans repli vers `'app'` : aucune puce n'est active et le catalogue de séances s'affiche vide.
5. **`rep900-theme`** (`js/panneaux.js:91-97`) :
   - Une valeur hors `'auto' | 'light' | 'dark'` (ex. `"sepia"`) est appliquée telle quelle sur `data-theme`, aucun bouton de réglage n'est actif et `aria-label` devient `Thème : undefined (changer)`.
6. **`rep900-snd`** (`js/sons.js:14, 17, 77-83`) :
   - `Object.assign(SND.pref, p)` copie des valeurs non numériques, non finies ou hors `[0, 1]` (ex. `{"vol":"abc","amv":-5}`) : les réglages affichent `NaN %` / `-500 %`, `sndMaster()` renvoie `NaN`, et les appels Web Audio (`AudioParam.setTargetAtTime`) échouent sur valeur non finie.

**Correction retenue (lot 1) :** validation défensive de chaque préférence au chargement et avant écriture (type, appartenance via `Object.hasOwn`, bornes finies et repli sur la valeur par défaut).

---

### B. Parcours clavier, empilement et retour de focus dans les fenêtres

Reproduits sur `main` dans Chromium :

1. **Discordance entre ordre DOM (`ovTop()`) et `z-index` CSS** (`js/panneaux.js:379, 386-391`, `css/simulateur.css:158, 599, 666, 1384`) :
   - `#help` (`z-index: 85`) précède `#debrief` (`60`), `#about` (`80`), `#srcov` (`82`) et `#limov` (`82`) dans `index.html`. Quand `#help` (Lexique) s'ouvre au-dessus de `#srcov`, `ovTop()` retourne `#srcov` (dernier dans le DOM). Appuyer sur `Tab` renvoie alors le focus dans `#srcov` derrière `#help`.
   - `#fb` hérite seulement de `.ov { z-index: 60 }`. Ouvert depuis le menu latéral `.rdnav` d'une page de lecture (`#about`, `#srcov`, `#limov`, `z-index: 80`/`82`), `#fb` se trouve visuellement derrière la page de lecture tout en capturant le piège `Tab`.
2. **Perte du retour de focus entre fenêtres `.ov` empilées** (`js/panneaux.js:383`) :
   - À la fermeture d'une `.ov`, `if (p && document.contains(p) && !ovTop())` interdit le retour du focus dès qu'une fenêtre `.ov` parente reste ouverte (`#menu`, `#brief`, `#debrief`). Fermer `#fb` ou `#help` ouvert depuis `#menu` laisse le focus sur `document.body`.
3. **Fermeture multiple sur un seul `Échap`** (`js/interface.js:203, 659`, `js/demarrage.js:47, 53`, `js/synoptique.js:178`) :
   - Plusieurs écouteurs `document.addEventListener('keydown', ...)` traitent `Escape` indépendamment. Avec `#fb` ouvert par-dessus `#srcov` (ou `#gpop` par-dessus `#tour` / `#aarw`), un seul appui sur `Échap` ferme les deux couches simultanément.
4. **Tiroir `#hmSet`, formation `#tour` depuis `#brief` et dialogues légers (`#sndPop`, `#synpal`, `#gpop`)** :
   - `#hmSet` (`role="dialog"`) est enfant de `#menu` (`.ov`), donc `o.contains(ae)` est vrai dans `js/panneaux.js:387` : `Tab` sort du tiroir Réglages vers le menu situé dessous.
   - Ouvrir `#tour` (`z-index: 75`) depuis les rappels de `#brief` (`z-index: 60`) laisse `#brief` ouvert dessous et le focus piégé dans `#brief`.
   - `#sndPop`, `#synpal` et `#gpop` ne déplacent pas le focus à l'ouverture clavier et ne le rendent pas au déclencheur à la fermeture (`Échap` / `✕`).

**Correction retenue (lot 1) :** tri de `ovTop()` par `z-index` calculé, `#fb { z-index: 86 }`, restauration ciblée du focus dans la fenêtre parente ou la page, priorité unique pour `Échap` (une couche fermée par appui), piégeage `Tab` propre pour `#hmSet` et `#tour`, et entrée/retour de focus pour `#tour`, `#sndPop`, `#synpal`, `#gpop`.

---

### C. Valeurs non finies dans les affichages

Reproduits sur `main` :

1. **Fonctions de formatage** (`js/outils.js:14-19`) :
   - `sgn(Infinity)` retourne `"+—"` au lieu de `"—"`.
   - `sciTxt(Infinity)` retourne `"—·10Infinity"` ; `sciTxt(NaN)` et `sciTxt(-Infinity)` retournent `"0"` au lieu de `"—"`.
   - `sci(Infinity)` retourne `"—·10<sup>Infinity</sup>"` ; `sci(NaN)` et `sci(-Infinity)` retournent `"0"` au lieu de `"—"`.
   - `hms(NaN)` retourne `"NaN:NaN:NaN"`, `hms(Infinity)` retourne `"J+Infinity NaN:NaN:NaN"`, `hms(-Infinity)` retourne `"00:00:00"`.
   - `dur(NaN)` retourne `"NaN h NaN"`, `dur(Infinity)` retourne `"Infinity h NaN"`, `dur(-Infinity)` retourne `"-Infinity s"`.
2. **Affichages graphiques et indicateurs** (`js/bandeau.js:35, 79-81, 93-102`, `js/panneaux.js:286, 348-360, 428-435`, `js/interface.js:430`) :
   - `clamp(NaN, a, b)` retourne `NaN`, pouvant produire des attributs SVG/CSS invalides (`--p:NaN%`, `left:NaN%`, `width:NaN%`, points SVG `NaN`).
   - Les scans min/max de `drawSet()` et `drawBand()` acceptent `Infinity` sans le filtrer, ce qui rend `(v - mn) / (mx - mn)` non fini sur toute la courbe.
   - `invmTrack()` / `invmExtrap()` / `drawInvM()` peuvent diviser par zéro si `cps <= 0` ou produire une extrapolation non finie.

**Correction retenue (lot 1) :** garde `Number.isFinite(...)` dans `sgn`, `sciTxt`, `sci`, `hms`, `dur` (repli uniforme `'—'`) et dans les rendus de courbes, jauges, barres et `1/M`.

---

### D. Invariants logiciels du modèle pédagogique (`js/physique.js`)

Vérification strictement limitée aux invariants logiciels (aucune modification de constantes physiques, de lois de régulation, de seuils de protection ni de scénarios d'aléas) :

1. **`makeState()` avec `P = 0` sans `critR`** (`js/physique.js:94`) :
   - `s.lnPrev = Math.log(s.n)` vaut `-Infinity` (contrairement à `step()` ligne 354 qui utilise `Math.log(Math.max(n, 1e-14))`).
   - Reproduit sous Node : au pas 1, `s.rate = Infinity` (`s.Td = 0`) ; dès le pas 2, `s.rate = NaN` de façon permanente.
   - **Correction retenue (lot 1) :** aligner la ligne 94 sur la ligne 354 (`Math.log(Math.max(s.n, 1e-14))`).
2. **`volRea(C0, C1)`** (`js/physique.js:57`) :
   - Sur une entrée non finie ou `C0 >= 7700` en borication, `Math.log` retourne `NaN` ou `-Infinity`.
   - **Correction retenue (lot 1) :** garde `Number.isFinite` et `C0 < 7690` en borication.
3. **Division par `s.flow` nul dans `step()`** (`js/physique.js:238, 359`) :
   - Dans un transitoire prolongé sans pompes primaires et fort taux de vide (`alpha >= 0,15`, ex. TMI au-delà de 4 h), `ft = 0` fait décroître `s.flow` exponentiellement (`~8,9e-183` à 4 h, puis sous-flux à `0` vers ~4,13 h).
   - Si `s.flow === 0` et `Q === 0`, `37 * Q / s.flow` vaut `NaN`, contaminant `Thot`, `Tcold` et `satMargin`.
   - **Correction retenue (lot 1) :** protéger le calcul de `dTc` contre `0 / 0 = NaN` sans modifier aucun paramètre physique ; les cas `s.DTp` / `s.dtMargin` non finis sont couverts côté affichage (axe C).

---

### E. Formulaire de retours : écart d'hébergement (pour décision)

- **Constat :** le dépôt contient désormais `wrangler.jsonc` (PR #22) et le commit `5c75cb7e` indique que le site est servi par Cloudflare Workers (fichiers statiques via `assets.directory = "."`, sans script Worker serveur), le quota Netlify ayant été dépassé.
- Or le formulaire « Retours et suggestions » repose toujours sur **Netlify Forms** :
  - `index.html:485` : `<form name="retour" data-netlify="true" netlify-honeypot="bot-field" hidden>` ;
  - `js/panneaux.js:12-13, 47` : `POST /` en `application/x-www-form-urlencoded` avec `form-name=retour` ;
  - `README.md:5, 37, 50` : renvoie toujours vers Netlify et Netlify Forms.
- **Effet :** sur Cloudflare Workers fichiers statiques seuls, `data-netlify="true"` n'est pas interprété et aucune route serveur ne traite `POST /`. L'interface gère proprement l'erreur HTTP (le texte saisi est conservé et le bouton « Copier le texte du retour » apparaît), mais l'envoi en ligne ne peut pas aboutir sur l'hébergement Cloudflare actuel.
- **Décision laissée ouverte (aucun service ajouté dans cet audit) :** avant d'ajouter ou brancher un service, choisir le canal souhaité :
  1. ajouter une fonction Worker Cloudflare dédiée (`main` dans `wrangler.jsonc`) avec un service de stockage ou d'envoi de courriel choisi par l'auteur ;
  2. conserver un formulaire ou point de collecte externe dédié ;
  3. assumer un mode sans backend (copie du texte formaté + lien `mailto:` explicite) en retirant la promesse d'envoi direct sur l'hébergement statique.

---

### F. Observations annexes hors lot 1

1. **Régression CI préexistante sur `main` depuis `5c75cb7e` (2026-11-26)** :
   - L'ajout de `<script src="https://ddlab.fr/pied.js" defer></script>` dans `index.html:505` provoque dans `tests/interface.test.mjs:223` une erreur `TypeError [ERR_INVALID_URL_SCHEME]` (`readFileSync(new URL(m[1], root))` tenté sur une URL `https://`), et fait échouer l'assertion `tout tient dans l'écran, sans défiler` (`noScroll`) sur 1280×720, 1440×900 et 1920×1080 lorsque le pied de page externe est injecté (confirmé dans l'exécution GitHub Actions `45792079221`).
   - Non modifié dans le lot 1 afin de rester strictement dans le périmètre de l'audit.
2. **Exclusion Cloudflare (`.assetsignore`)** :
   - Si le répertoire `docs/` est fusionné sur `main`, ajouter `docs` à `.assetsignore` évitera de publier les rapports d'audit en fichiers statiques publics sur le Worker Cloudflare.

---

## Méthode de vérification utilisée sur `main`

- Vérification de l'unicité du dépôt (`PNP06/REP900Simulator`), de l'état propre de `main` (`5c75cb7e`) et de l'absence de PR ouverte.
- `node tests/physique.test.mjs` : tous les tests physiques passent sur `main`.
- `node tests/instantane.mjs` : empreinte de référence capturée sur les 32 scénarios sans erreur de page.
- Reproductions ciblées sous Node et Playwright/Chromium (hors production, données fictives, `file://`) de chaque constat des sections A à D.
