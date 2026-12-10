// Tests de régression des correctifs d'audit (préférences navigateur invalides, clavier/focus, valeurs non finies).
// Usage : node tests/audit.test.mjs (nécessite Playwright et Chromium).
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = 'file://' + fileURLToPath(new URL('../index.html', import.meta.url));

let fails = 0;
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'ÉCHEC') + ' ' + name + (info ? ' — ' + info : '')); if (!ok) fails++; };

const browser = await chromium.launch();

async function openPage(storage = {}, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const pg = await ctx.newPage();
  await pg.route('https://**/*', r => r.abort());
  const errs = [];
  pg.on('pageerror', e => errs.push(String(e.message || e)));
  await pg.addInitScript(items => {
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v);
  }, storage);
  await pg.goto(url);
  await pg.waitForTimeout(250);
  return { ctx, pg, errs };
}

// --- A. Préférences navigateur invalides au démarrage ---
{
  const { ctx, pg, errs } = await openPage({
    'rep900-about': '1',
    'rep900-charts': '["invalide",123,"toString"]',
    'rep900-mcharts': '["toString","inconnue"]',
    'rep900-tourVu': '{"invalide":true}',
    'rep900-best': '{"div":5,"montee":-2,"suivi":"abc","arret":2}',
    'rep900-done': '"texte"',
    'rep900-fold': '"texte"',
    'rep900-hmCat': '"categorie-inconnue"',
    'rep900-theme': '"sepia"',
    'rep900-snd': '{"vol":"abc","amv":-5,"on":"oui"}',
    'rep900-zoom': '-3',
    'rep900-tzoom': '"invalide"'
  });
  const r = await pg.evaluate(() => {
    const out = {
      menuOpen: !document.querySelector('#menu').hidden,
      charts: A.charts.slice(),
      mcharts: A.mcharts.slice(),
      chartsDom: document.querySelectorAll('#charts canvas').length,
      mchartsDom: document.querySelectorAll('#mcharts canvas').length,
      hmCat: HM.cat,
      activeChips: document.querySelectorAll('#hmFilt [aria-pressed="true"]').length,
      cards: document.querySelectorAll('#hmCatList .hm-sc').length,
      dataTheme: document.documentElement.getAttribute('data-theme'),
      themeAria: document.querySelector('#themeBtn')?.getAttribute('aria-label'),
      themeOn: document.querySelector('.seg[data-key="theme"] button.on')?.dataset?.v,
      volOut: document.querySelector('[data-sndo="vol"]')?.textContent,
      amvOut: document.querySelector('[data-sndo="amv"]')?.textContent,
      sndMasterFinite: Number.isFinite(sndMaster()),
      zoom: A.zoom,
      tzoom: TV.zoom
    };
    // Vérifier le catalogue Exercices avec scores invalides + un score valide (arret: 2)
    hmSetCat('exo');
    out.exoCards = document.querySelectorAll('#hmCatList .hm-sc').length;
    out.divStars = document.querySelector('#hmCatList [data-scn="div"] .stars')?.textContent || null;
    out.arretStars = document.querySelector('#hmCatList [data-scn="arret"] .stars')?.textContent || null;
    // Vérifier que les écritures de stockage récupèrent d'une valeur primitive
    toggleFold(document.querySelector('.card[data-c]'));
    out.foldSaved = typeof store('fold') === 'object' && !Array.isArray(store('fold'));
    return out;
  });
  check('Préférences invalides : démarrage complet sans erreur JavaScript', errs.length === 0 && r.menuOpen, errs.join(' | '));
  check('Préférences invalides : charts et mcharts retombent sur les 4 courbes par défaut (clés prototype filtrées)', r.chartsDom === 4 && r.mchartsDom === 4 && r.charts.join(',') === 'pw,tp,pp,lv' && r.mcharts.join(',') === 'pw,tp,pp,lv', JSON.stringify({ charts: r.charts, mcharts: r.mcharts }));
  check('Préférences invalides : hmCat retombe sur « app » avec puce active et cartes affichées', r.hmCat === 'app' && r.activeChips === 1 && r.cards > 0, JSON.stringify({ hmCat: r.hmCat, activeChips: r.activeChips, cards: r.cards }));
  check('Préférences invalides : scores best hors [0, 3] ignorés, score valide conservé', r.exoCards >= 4 && r.divStars === null && r.arretStars === '★★☆', JSON.stringify({ divStars: r.divStars, arretStars: r.arretStars }));
  check('Préférences invalides : theme retombe sur auto avec aria-label valide', r.dataTheme === null && r.themeOn === 'auto' && r.themeAria === 'Thème : automatique (changer)', JSON.stringify({ dataTheme: r.dataTheme, themeOn: r.themeOn, themeAria: r.themeAria }));
  check('Préférences invalides : sons récupérés avec volumes finis et affichage % valide', r.volOut === '70 %' && r.amvOut === '0 %' && r.sndMasterFinite, JSON.stringify({ volOut: r.volOut, amvOut: r.amvOut, sndMasterFinite: r.sndMasterFinite }));
  check('Préférences invalides : zoom et tzoom négatifs/invalides retombent sur 1', r.zoom === 1 && r.tzoom === 1, JSON.stringify({ zoom: r.zoom, tzoom: r.tzoom }));
  check('Préférences invalides : écriture fold récupère proprement d\'une primitive', r.foldSaved);
  await ctx.close();
}

// --- B. Parcours clavier, empilement et retour de focus ---
{
  const { ctx, pg, errs } = await openPage({ 'rep900-about': '1' });

  // B1. #fb ouvert au-dessus de #menu : focus piégé puis retour sur le bouton déclencheur
  await pg.focus('#menu [data-fbopen]');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(120);
  let fbIn = await pg.evaluate(() => document.querySelector('#fb').contains(document.activeElement));
  for (let i = 0; i < 12; i++) await pg.keyboard.press('Tab');
  fbIn = fbIn && await pg.evaluate(() => document.querySelector('#fb').contains(document.activeElement));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(120);
  const fbBack = await pg.evaluate(() => document.querySelector('#fb').hidden && document.activeElement === document.querySelector('#menu [data-fbopen]'));
  check('Clavier : #fb au-dessus de #menu garde le focus puis le rend au bouton d\'origine', fbIn && fbBack);

  // B2. #help (z=85) au-dessus de #srcov (z=82) : ovTop, Tab piégé dans #help, Échap ferme uniquement #help
  await pg.evaluate(() => rdShow('srcov'));
  await pg.waitForTimeout(100);
  await pg.focus('#srcov [data-lex]');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(120);
  const hTop = await pg.evaluate(() => ovTop()?.id === 'help' && document.querySelector('#help').contains(document.activeElement));
  for (let i = 0; i < 6; i++) await pg.keyboard.press('Tab');
  const hStay = await pg.evaluate(() => document.querySelector('#help').contains(document.activeElement));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(120);
  const hEsc = await pg.evaluate(() => document.querySelector('#help').hidden && !document.querySelector('#srcov').hidden && document.activeElement === document.querySelector('#srcov [data-lex]'));
  check('Clavier : #help au-dessus de #srcov reste au premier plan pour Tab et Échap ne ferme qu\'une couche', hTop && hStay && hEsc, JSON.stringify({ hTop, hStay, hEsc }));

  // B3. #fb (z=86) au-dessus de #srcov (z=82) : z-index supérieur, Échap ferme uniquement #fb et rend le focus dans #srcov
  await pg.focus('#srcov [data-fbopen]');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(120);
  const fz = await pg.evaluate(() => +getComputedStyle(document.querySelector('#fb')).zIndex > +getComputedStyle(document.querySelector('#srcov')).zIndex && ovTop()?.id === 'fb');
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(120);
  const fEsc = await pg.evaluate(() => document.querySelector('#fb').hidden && !document.querySelector('#srcov').hidden && document.activeElement === document.querySelector('#srcov [data-fbopen]'));
  check('Clavier : #fb passe visuellement devant #srcov et Échap ne ferme que #fb', fz && fEsc, JSON.stringify({ fz, fEsc }));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(100);

  // B4. Tiroir #hmSet dans #menu : Tab/Maj+Tab piégés dans #hmSet, Échap rend le focus à #hmSetBtn
  await pg.focus('#hmSetBtn');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(100);
  let hsTrap = await pg.evaluate(() => !document.querySelector('#hmSet').hidden && document.querySelector('#hmSet').contains(document.activeElement));
  for (let i = 0; i < 18; i++) await pg.keyboard.press('Tab');
  hsTrap = hsTrap && await pg.evaluate(() => document.querySelector('#hmSet').contains(document.activeElement));
  await pg.keyboard.press('Shift+Tab');
  hsTrap = hsTrap && await pg.evaluate(() => document.querySelector('#hmSet').contains(document.activeElement));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(100);
  const hsBack = await pg.evaluate(() => document.querySelector('#hmSet').hidden && document.activeElement?.id === 'hmSetBtn');
  check('Clavier : tiroir #hmSet piège Tab et Maj+Tab puis rend le focus à #hmSetBtn', hsTrap && hsBack, JSON.stringify({ hsTrap, hsBack }));

  // B5. #tour ouvert depuis les rappels de #brief : focus dans #tour, Tab piégé dans #tour, Échap rend le focus au bouton de #brief
  await pg.evaluate(() => launch('div'));
  await pg.waitForTimeout(120);
  await pg.focus('#brief [data-tourgo]');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(150);
  let tIn = await pg.evaluate(() => !document.querySelector('#tour').hidden && document.querySelector('#tour').contains(document.activeElement));
  for (let i = 0; i < 10; i++) await pg.keyboard.press('Tab');
  tIn = tIn && await pg.evaluate(() => document.querySelector('#tour').contains(document.activeElement));
  // Ouvrir une définition .g dans #tour : Échap ne doit fermer que #gpop et rendre le focus au mot
  const hasG = await pg.evaluate(() => !!document.querySelector('#tour .g'));
  let gOk = true;
  if (hasG) {
    await pg.focus('#tour .g');
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(80);
    const gOpen = await pg.evaluate(() => !document.querySelector('#gpop').hidden && document.querySelector('#gpop').contains(document.activeElement));
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(80);
    const gClosed = await pg.evaluate(() => document.querySelector('#gpop').hidden && !document.querySelector('#tour').hidden && document.activeElement?.classList.contains('g'));
    gOk = gOpen && gClosed;
  }
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(120);
  const tBack = await pg.evaluate(() => document.querySelector('#tour').hidden && !document.querySelector('#brief').hidden && document.activeElement === document.querySelector('#brief [data-tourgo]'));
  check('Clavier : #tour depuis #brief piège Tab, #gpop se ferme seul sur Échap, puis focus rendu à #brief', tIn && gOk && tBack, JSON.stringify({ tIn, gOk, tBack }));

  // B6. Dans le cockpit : #sndPop et #synpal au clavier avec retour de focus
  await pg.click('#goBtn');
  await pg.waitForTimeout(150);
  await pg.focus('#sndBtn');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(100);
  const spIn = await pg.evaluate(() => !document.querySelector('#sndPop').hidden && document.querySelector('#sndPop').contains(document.activeElement));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(100);
  const spBack = await pg.evaluate(() => document.querySelector('#sndPop').hidden && document.activeElement?.id === 'sndBtn');
  check('Clavier : #sndPop prend le focus à l\'ouverture et le rend à #sndBtn sur Échap', spIn && spBack, JSON.stringify({ spIn, spBack }));

  await pg.focus('#sy-pp');
  await pg.keyboard.press('Enter');
  await pg.waitForTimeout(100);
  const palIn = await pg.evaluate(() => !!document.querySelector('#synpal') && document.querySelector('#synpal').contains(document.activeElement));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(100);
  const palBack = await pg.evaluate(() => !document.querySelector('#synpal') && document.activeElement?.id === 'sy-pp');
  check('Clavier : #synpal ouvert au clavier prend le focus et le rend à l\'étiquette du synoptique', palIn && palBack, JSON.stringify({ palIn, palBack }));

  check('Clavier et focus : aucune erreur JavaScript', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// B7. Première visite (#about ouvert sur #menu) : fermer #about place le focus dans #menu
{
  const { ctx, pg, errs } = await openPage({});
  await pg.waitForTimeout(100);
  const abTop = await pg.evaluate(() => !document.querySelector('#about').hidden && ovTop()?.id === 'about');
  await pg.click('#abOk');
  await pg.waitForTimeout(120);
  const menuFocused = await pg.evaluate(() => document.querySelector('#about').hidden && document.querySelector('#menu').contains(document.activeElement));
  check('Clavier : fermeture de l\'accueil « À propos » place le focus dans #menu', abTop && menuFocused && errs.length === 0);
  await ctx.close();
}

// --- C. Valeurs non finies dans les formatters et affichages ---
{
  const { ctx, pg, errs } = await openPage({ 'rep900-about': '1' });
  const f = await pg.evaluate(() => ({
    nonFinite: [
      fmt(NaN), fmt(Infinity), fmt(-Infinity),
      sgn(NaN), sgn(Infinity), sgn(-Infinity),
      sciTxt(NaN), sciTxt(Infinity), sciTxt(-Infinity),
      sci(NaN), sci(Infinity), sci(-Infinity),
      hms(NaN), hms(Infinity), hms(-Infinity),
      dur(NaN), dur(Infinity), dur(-Infinity)
    ],
    finiteOk: fmt(12.34, 1) === '12,3' && sgn(5, 0) === '+5' && sciTxt(5e-7) === '5,0·10⁻⁷' && hms(3661) === '01:01:01' && dur(95) === '1 min 35'
  }));
  check('Formatage : toutes les fonctions renvoient « — » sur NaN / ±Infinity', f.nonFinite.every(v => v === '—'), JSON.stringify(f.nonFinite));
  check('Formatage : comportement nominal inchangé sur valeurs finies', f.finiteOk);

  const ui = await pg.evaluate(() => {
    launch('libre');
    document.querySelector('#brief').hidden = true;
    A.paused = true;
    const s = A.s;
    // Injecter des valeurs non finies fictives dans l'état et l'historique pour vérifier le rendu
    s.t = NaN; s.n = Infinity; s.Tavg = NaN; s.Ppzr = Infinity; s.Lsg = -Infinity; s.DI = NaN;
    s.rho.tot = Infinity; s.rho.dop = NaN; s.dtMargin = -Infinity; s.satMargin = NaN;
    s.ramp = 0; s.LtSet = 0.5; s.Lt = 0.2;
    s.rea = { mode: 'dil', q: 0, vt: 0, v: 0, run: true };
    s.hist.push({ t: 10, th: NaN, pn: Infinity, pt: NaN, ta: NaN, tr: 300, pp: Infinity, lp: NaN, lg: -Infinity, r: NaN, g: NaN, cb: NaN, xe: NaN, dp: NaN, mo: NaN, di: NaN, dr: NaN, sg: NaN });
    updateUI(); updateRun(); drawBand(); drawCharts(); drawDI(); invmTrack(); drawInvM();
    const bandText = document.querySelector('#band').textContent;
    const runText = document.querySelector('#runList').textContent;
    const badStyle = [...document.querySelectorAll('#band [style], #runList [style], [id^="rb-"]')].some(e => /NaN|Infinity/.test(e.getAttribute('style') || ''));
    const badSvg = [...document.querySelectorAll('#band svg')].some(e => /NaN|Infinity/.test(e.innerHTML));
    return {
      badText: /NaN|Infinity|\+—/.test(bandText + ' ' + runText + ' ' + document.querySelector('#clock').textContent),
      badStyle,
      badSvg
    };
  });
  check('Affichages : aucune trace de NaN, Infinity ou +— dans le bandeau, les actions, les styles et les SVG', !ui.badText && !ui.badStyle && !ui.badSvg && errs.length === 0, JSON.stringify({ ui, errs }));
  await ctx.close();
}

await browser.close();
console.log(fails ? `\n${fails} test(s) en échec` : '\nTous les tests d\'audit passent');
process.exit(fails ? 1 : 0);
