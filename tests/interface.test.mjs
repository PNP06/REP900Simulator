// Tests d'interface : node tests/interface.test.mjs (nécessite Playwright et Chromium).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const url = new URL('../index.html', import.meta.url).href;

let fails = 0;
const check = (name, ok, info) => { console.log((ok ? 'ok   ' : 'ÉCHEC') + ' ' + name + (info ? ' — ' + info : '')); if (!ok) fails++; };

// Déroule une leçon en appliquant, étape par étape, les actions d'un opérateur.
const LESSONS = String.raw`(()=>{
const out=[];
function run(sec,f){ const s=A.s,c=A.ctx; for(let i=0;i<sec/DT;i++){ step(s); evalAlarms(s); tick(s,c); f&&f(s); if(c.stepOk) return true; } return c.stepOk; }
function lesson(id,plan){
  launch(id); $('#brief').hidden=true; A.paused=true;
  const sc=A.scn; let ok=true, at='';
  for(let i=0;i<sc.steps.length;i++){ const st=sc.steps[i]; if(st.last) break; const p=plan[i]||{}; if(p.pre) p.pre(A.s);
    const r=st.ok?run(p.t||3600,p.each):true; if(!r&&!st.opt){ ok=false; at=st.t; break; } enterStep(i+1); }
  out.push([id,ok,at]);
}
lesson('l-cin',{1:{pre:s=>{act('rodSel','R');act('rod','5');}},2:{t:2000},3:{pre:s=>act('rod','-10')},4:{pre:s=>act('rod','6'),t:3000,each:s=>{ if(s.rate>0.0015) act('rod','-1'); else if(s.rate<-0.0015) act('rod','1'); }}});
lesson('l-fb',{1:{pre:s=>{act('modeR','man');act('modeG','man');}},2:{pre:s=>{act('ramp','5');s.LtSet=.6;}},3:{pre:s=>act('modeG','auto')},4:{pre:s=>act('modeR','auto')}});
lesson('l-di',{1:{pre:s=>{act('modeR','man');act('rodSel','R');for(let i=0;i<4;i++)act('rod','-10');}},2:{pre:s=>{act('reaMode','dil');act('reaQ','30');act('reaV','inf');act('reaStart');},each:s=>{ if(s.rea.run&&s.volDil>1&&Math.abs(s.Tavg-s.Tref)<0.4) act('reaStop'); }},3:{pre:s=>{act('modeR','auto');act('reaMode','bor');act('reaQ','10');act('reaV','inf');act('reaStart');},each:s=>{ if(s.rea.run&&s.rods.R.p>=186) act('reaStop'); }}});
lesson('l-pzr',{1:{pre:s=>{act('ramp','10');s.LtSet=.8;}},2:{pre:s=>act('heatMode','on')},3:{pre:s=>act('heatMode','auto')},4:{pre:s=>{act('chgMode','man');s.chgMan=5;}},5:{pre:s=>act('chgMode','auto')}});
lesson('l-gv',{1:{pre:s=>{act('ramp','30');s.LtSet=.7;}},3:{pre:s=>{s.LtSet=.9;}},4:{pre:s=>{act('areMode','man');s.areMan=Math.round(s.Wst*100-15)/100;}},6:{pre:s=>act('areMode','auto')}});
lesson('l-xe',{1:{pre:s=>{act('ramp','10');s.LtSet=.5;}},
  2:{t:15000,each:s=>{ if(!s.rea.run&&s.Tavg-s.Tref<-1.5){ act('reaMode','dil');act('reaQ','10');act('reaV','0.3');act('reaStart'); } }},
  3:{pre:s=>{act('ramp','5');s.LtSet=1;},t:3600,each:s=>{ if(!s.rea.run&&s.Tavg-s.Tref>1){ act('reaMode','bor');act('reaQ','5');act('reaV','0.1');act('reaStart'); } }},
  4:{pre:s=>act('aar'),t:37000}});
lesson('l-prot',{1:{pre:s=>{act('sprayMode','man');s.sprayMan=.4;}},2:{pre:s=>act('sprayMode','auto')}});
lesson('l-div',{2:{pre:s=>{act('rodSel','R');act('rod','100');}},3:{pre:s=>act('rod','40')},4:{pre:s=>act('rod','20')},
  5:{each:(()=>{ let l=0; return s=>{ if(s.t-l>40&&s.Td>300){ act('rod','2'); l=s.t; } }; })()},
  6:{each:s=>{ if(s.n>1e-7&&!s.srInhib) act('srInhib'); }},
  7:{t:7200,each:(()=>{ let l=0; return s=>{ if(s.t-l<25) return; l=s.t; const lo=Math.LN2/900, td=s.rate>0?Math.LN2/s.rate:1e9;
    if(s.n<0.006){ if(td>120) act('rod','1'); else if(td<50) act('rod','-1'); } else if(s.n>0.025&&s.rate>-lo) act('rod','-1'); else if(s.n<0.012&&s.rate<lo) act('rod','1');
    else if(s.n>=0.012&&s.n<=0.025){ if(s.rate>Math.LN2/400) act('rod','-1'); else if(s.rate<-Math.LN2/400) act('rod','1'); } }; })()}});
return out; })()`;

const browser = await chromium.launch();
async function openPage(options) {
  const page = await browser.newPage(options);
  await page.route('https://ddlab.fr/pied.js', (route) => route.fulfill({
    contentType: 'application/javascript',
    body: `
      const badge = document.createElement('a');
      badge.textContent = 'Droits d’auteur';
      badge.style.position = document.body.dataset.ddlabPied === 'fixe' ? 'fixed' : 'static';
      document.body.append(badge);
    `,
  }));
  return page;
}
for (const [w, h, scheme] of [[1440, 900, 'dark'], [390, 844, 'light'], [320, 700, 'dark']]) {
  const pg = await openPage({ viewport: { width: w, height: h }, colorScheme: scheme }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.waitForTimeout(300);
  check(`${w}px : fenêtre « À propos » à la première visite`, await pg.evaluate(() => !document.querySelector('#about').hidden));
  await pg.click('#abOk');
  for (const id of ['ihm', 'tuto', 'div', 'montee', 'tpa', 'libre']) {
    await pg.evaluate(i => launch(i), id); await pg.click('#goBtn');
    await pg.evaluate(() => setSpeed(300)); await pg.waitForTimeout(500); await pg.evaluate(() => finish());
  }
  await pg.evaluate(() => openTour(0));
  const nT = await pg.evaluate(() => TOUR.length); for (let i = 0; i < nT; i++) { await pg.evaluate(i => tourGo(i), i); await pg.waitForTimeout(120); }
  check(`${w}px : visite en ${await pg.evaluate(() => THEMES.length)} thèmes, chacun dans une partie`, await pg.evaluate(() => new Set(TOUR.map(c => c.th)).size === THEMES.length && THEMES.every(t => PARTIES.some(p => p[0] === t[3]))));
  const vk = await pg.evaluate(() => { const ids = TOUR.map(c => c.id), keys = THEMES.flatMap(t => t[2]);
    return { manque: keys.filter(k => !ids.includes(k)), double: ids.filter((k, i) => ids.indexOf(k) !== i), n: ids.length, nk: keys.length }; });
  check(`${w}px : chaque chapitre de THEMES existe et n'apparaît qu'une fois`, !vk.manque.length && !vk.double.length && vk.n === vk.nk, `${vk.n} chapitres ; manquants : ${vk.manque.join(', ') || 'aucun'}`);
  const som = await pg.evaluate(() => { tourGo(5); document.querySelector('#tvSom').click(); const n = document.querySelectorAll('#tsom [data-tv]').length, vis = !document.querySelector('#tsom').hidden;
    document.querySelector('#tsom [data-tv="12"]').click(); return { n, vis, i: TV.i }; });
  await pg.waitForTimeout(50);
  check(`${w}px : sommaire de la visite (tous les chapitres, clic = aller au chapitre)`, som.vis && som.n === (await pg.evaluate(() => TOUR.length)) && som.i === 12 && await pg.evaluate(() => document.querySelector('#tsom').hidden));
  const sr = await pg.evaluate(() => { const q = document.querySelector('#tq'); q.value = 'xenon'; q.dispatchEvent(new Event('input'));
    const n = document.querySelectorAll('#tsom .tqres [data-tv]').length, first = document.querySelector('#tsom .tqres [data-tv]'), t = first && TOUR[+first.dataset.tv].t;
    q.value = ''; q.dispatchEvent(new Event('input')); return { n, t, ferme: document.querySelector('#tsom').hidden }; });
  check(`${w}px : recherche dans la formation (« xenon » sans accent trouve les chapitres du xénon)`, sr.n >= 2 && /xénon/i.test(sr.t || '') && sr.ferme, JSON.stringify(sr));
  const tz = await pg.evaluate(() => { setTourZoom(1.2); const z = getComputedStyle(document.documentElement).getPropertyValue('--tz').trim(); setTourZoom(1); return z; });
  check(`${w}px : taille du texte de la visite réglable`, tz === '1.2', tz);
  await pg.evaluate(() => { document.querySelector('#about').hidden = false; document.querySelector('#about [data-lim]').click(); });
  check(`${w}px : « Limites et méthode » s'ouvre depuis À propos`, await pg.evaluate(() => !document.querySelector('#limov').hidden && document.querySelectorAll('#limov .limt tbody tr').length >= 10));
  const limW = await pg.evaluate(() => document.querySelector('#limov').scrollWidth);
  check(`${w}px : « Limites et méthode » sans défilement horizontal`, limW <= w, `${limW}px`);
  await pg.evaluate(() => document.querySelector('#limov [data-src]').click());
  check(`${w}px : Sources s'ouvre depuis Limites et méthode, en 6 thèmes`, await pg.evaluate(() => document.querySelector('#limov').hidden && !document.querySelector('#srcov').hidden && document.querySelectorAll('#srcov table.srct').length === 6));
  await pg.evaluate(() => { document.querySelector('#limClose').click(); document.querySelector('#srcClose').click(); document.querySelector('#about').hidden = true; });
  await pg.evaluate(() => { document.querySelector('#srcov').hidden = false; });
  await pg.evaluate(() => { closeTour(); openFB('new'); });
  const sw = await pg.evaluate(() => document.documentElement.scrollWidth);
  check(`${w}px : pas de défilement horizontal`, sw <= w, `${sw}px`);
  check(`${w}px : aucune erreur JavaScript`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close();
}
// Poste de pilotage sur ordinateur : tout tient dans l'écran, vues et familles, bandeau cliquable, cibles des leçons et des corrections atteignables.
for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) {
  const pg = await openPage({ viewport: { width: w, height: h } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; launch('libre'); document.querySelector('#goBtn').click(); });
  await pg.waitForTimeout(400);
  const mc = await pg.evaluate(() => { const prev = A.mcharts.slice(); A.mcharts = ['pw']; buildMini();
    document.querySelector('#mchips [data-ch="dp"]').click(); document.querySelector('#mchips [data-ch="pw"]').click();
    const r = { keys: A.mcharts.join(','), canv: [...document.querySelectorAll('#mcharts canvas')].map(c => c.id).join(','), stored: (store('mcharts') || []).join(',') };
    document.querySelector('#mchips [data-ch="dp"]').click(); A.mcharts = prev; store('mcharts', prev); buildMini(); return r; });
  check('Courbes clés : choix des courbes (Doppler seul)', mc.keys === 'dp' && mc.canv === 'mc-dp' && mc.stored === 'dp', JSON.stringify(mc));
  const r = await pg.evaluate(() => {
    const vis = s => { const e = document.querySelector(s); return !!e && inView(e); }, o = {};
    o.noScroll = document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth;
    o.band = vis('#band');
    o.speeds = [...document.querySelectorAll('.spdseg button')].every(b => inView(b));
    o.blk = vis('#runAl') && vis('#runList') && vis('#runAuto');
    o.mission = vis('#mission'); o.synop = vis('.card[data-c="synop"]');
    { const sv = document.querySelector('#synw svg'), b = sv.getBoundingClientRect(), vb = sv.viewBox.baseVal; o.fill = Math.min(b.width / vb.width, b.height / vb.height) * vb.width / b.width; o.famW = document.querySelector('.fam').offsetWidth; }
    o.views = [...document.querySelectorAll('#vtabs button')].filter(b => b.getClientRects().length).every(b => { b.click(); const c = document.querySelector('.card[data-c="' + b.dataset.vue + '"]'); return inView(c); });
    o.fams = [...document.querySelectorAll('#ftabs button')].every(b => { b.click(); const cs = FAMS[b.dataset.fam].c.map(k => document.querySelector('.card[data-c="' + k + '"]')); const others = [...document.querySelectorAll('#famb>.card')].filter(c => !cs.includes(c)); return inView(cs[0]) && others.every(c => !c.getClientRects().length); });
    setVue('synop'); setFam('core');
    const sels = new Set(); for (const D of Object.values(DM)) for (const st of D.steps) for (const a of [].concat(st.a || [])) if (a && a.sel && a.sel !== '#mis-info') sels.add(a.sel);
    for (const sc of SCN) for (const st of sc.steps || []) for (const q of st.f || []) if (!/header\.top|#band$|#mis-info/.test(q)) sels.add(q);
    // les commandes propres à TMI n'existent à l'écran que pendant ce scénario
    document.body.classList.add('tmi');
    o.unreach = [...sels].filter(q => { const e = document.querySelector(q); if (!e) return true; reveal(e); e.scrollIntoView({ block: 'center' }); return !e.closest('header.top') && !inView(e); });
    document.body.classList.remove('tmi');
    launch('libre'); document.querySelector('#brief').hidden = true; act('reaMode', 'dil'); act('reaQ', '10'); act('reaV', '0.3'); act('reaStart'); updateUI(); updateRun();
    o.run = /Dilution/.test(document.querySelector('#runList').textContent) && /Dil\./.test(document.querySelector('#z-cb').textContent);
    setVue('synop'); updateUI();
    o.pal = Object.keys(SYC).filter(c => { const g = document.querySelector('#synw [data-sy="' + c + '"]'); g.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 300 })); const p = document.querySelector('#synpal'); return !p || !p.textContent.includes(SYC[c].t) || !inView(p); });
    palOpen('pzr'); document.querySelector('#synpal .seg[data-key="heatMode"] button[data-v="on"]').click(); o.palAct = A.s.heatMode === 'on' && document.querySelector('.card[data-c="pzr"] .seg[data-key="heatMode"] button[data-v="on"]').classList.contains('on');
    palOpen('turb'); const rg = document.querySelector('#synpal [data-rng="#ltSet"]'); rg.value = 42; rg.dispatchEvent(new Event('input', { bubbles: true })); o.palRng = Math.round(A.s.LtSet * 100) === 42 && document.querySelector('#ltSet').value === '42';
    document.querySelector('#synpal [data-palfam]').click(); o.palFam = !document.querySelector('#synpal') && inView(document.querySelector('.card[data-c="turb"]'));
    A.s.asg = true; A.s.sebim = true; A.s.pumps[1] = false; updateUI();
    o.synSt = document.querySelector('#sy-asg').classList.contains('crit') && document.querySelector('#sp-asg').classList.contains('alarm') && document.querySelector('#sv-vseb').classList.contains('alarm') && document.querySelector('#sy-gm1').classList.contains('off');
    return o; });
  check(`${w}×${h} : synoptique sans grandes marges vides, la place restante va à la colonne de droite`, r.fill >= 0.85 && r.famW >= 360, `remplissage ${Math.round(r.fill * 100)} %, colonne ${r.famW}px`);
  if (w === 1440) {
    // Tutoriel de prise en main du poste : chaque étape se valide par le geste demandé, fait dans l'interface.
    const t = await pg.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), clk = q => document.querySelector(q).dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 300, clientY: 300 }));
      const okNow = async () => { for (let i = 0; i < 30 && !A.ctx.stepOk; i++) await wait(100); await wait(200); return A.ctx.stepOk; }, nx = async () => { document.querySelector('#tNext').click(); await wait(150); };
      launch('ihm'); document.querySelector('#goBtn').click(); await wait(200); const bad = [];
      const gest = [null, () => clk('#rd-pp'), () => clk('#sy-pp'), async () => { clk('#synpal .seg[data-key="heatMode"] button[data-v="on"]'); await wait(300); clk('#synpal .seg[data-key="heatMode"] button[data-v="auto"]'); },
        () => clk('#synpal [data-palfam]'), () => clk('#ftabs [data-fam="sec"]'), async () => { clk('#vtabs [data-vue="crv"]'); await wait(300); clk('#vtabs [data-vue="synop"]'); },
        () => { clk('#sy-cb'); for (const [k, v] of [['reaMode', 'bor'], ['reaQ', '5'], ['reaV', '0.1']]) clk('#synpal .seg[data-key="' + k + '"] button[data-v="' + v + '"]'); clk('#synpal [data-act="reaStart"]'); },
        async () => { await wait(300); ackAll(); }, () => setSpeed(300)];
      for (let i = 1; i < gest.length; i++) { await nx(); await gest[i](); if (!(await okNow())) bad.push(i + 1 + ' ' + A.scn.steps[A.ctx.step].t); }
      setSpeed(1); return { bad, n: A.scn.steps.length };
    });
    check(`${w}×${h} : tutoriel de prise en main du poste : chaque geste valide son étape`, t.bad.length === 0 && t.n >= 12, t.bad.join(' | '));
  }
  check(`${w}×${h} : synoptique, chaque équipement ouvre ses actions rapides`, r.pal.length === 0, r.pal.join(', '));
  check(`${w}×${h} : actions rapides : bouton et curseur agissent comme dans les cartes, lien vers la famille`, r.palAct && r.palRng && r.palFam);
  check(`${w}×${h} : synoptique : ASG, SEBIM et pompe arrêtée signalés en rouge`, r.synSt);
  r.bandClick = [];
  for (const [id, k] of await pg.evaluate(() => Object.entries(BAND_CARD))) { await pg.click('#rd-' + id); await pg.waitForTimeout(700); if (!await pg.evaluate(k => inView(document.querySelector('.card[data-c="' + k + '"]')), k)) r.bandClick.push(id); }
  await pg.evaluate(() => { launch('l-gv'); document.querySelector('#brief').hidden = true; A.paused = true; setFam('core'); enterStep(4); }); await pg.waitForTimeout(800);
  r.lesson = await pg.evaluate(() => inView(document.querySelector('[data-c="are"]')) && document.querySelector('.seg[data-key="areMode"]').classList.contains('focus') && inView(document.querySelector('.seg[data-key="areMode"]')));
  check(`${w}×${h} : tout tient dans l'écran, sans défiler`, r.noScroll);
  check(`${w}×${h} : bandeau, vitesses ×1 à ×300, bloc alarmes/actions/automatismes, consigne et synoptique visibles`, r.band && r.speeds && r.blk && r.mission && r.synop, JSON.stringify(r));
  check(`${w}×${h} : chaque onglet de vue montre sa carte`, r.views);
  check(`${w}×${h} : chaque famille de commandes montre ses cartes, et seulement elles`, r.fams);
  check(`${w}×${h} : chaque case du bandeau ouvre sa carte`, r.bandClick.length === 0, r.bandClick.join(', '));
  check(`${w}×${h} : toutes les cibles des leçons et des corrections commentées sont atteignables`, r.unreach.length === 0, r.unreach.join(' | '));
  check(`${w}×${h} : une étape de leçon ouvre la carte dont elle parle`, r.lesson);
  check(`${w}×${h} : appoint en cours affiché dans « Mes actions » et dans la case Bore`, r.run);
  check(`${w}×${h} : aucune erreur JavaScript`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close();
}
{ const pg = await openPage({ viewport: { width: 390, height: 844 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; launch('libre'); document.querySelector('#goBtn').click(); });
  const r = await pg.evaluate(() => Object.entries(BAND_CARD).filter(([id, k]) => { const c = document.querySelector('#rd-' + id); if (!c.getClientRects().length) return false; c.click(); return document.body.dataset.tab !== tabOf(document.querySelector('.card[data-c="' + k + '"]')); }).map(([id]) => id));
  check('Téléphone : une case du bandeau ouvre l\'onglet de sa carte', r.length === 0, r.join(', '));
  check('Téléphone : aucune erreur JavaScript', errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close(); }
{ const pg = await openPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; });
  for (const [id, ok, at] of await pg.evaluate(LESSONS)) check('Leçon ' + id + ' jouable de bout en bout', ok, at);
  const ec = await pg.evaluate(() => { const miss = SCN.filter(x => x.steps && x.steps.some(st => !st.e)).map(x => x.id);
    lvlSet('deb'); launch('l-cin'); document.querySelector('#brief').hidden = true; const d = !!document.querySelector('#mis-body .eclair');
    lvlSet('exp'); const e = !document.querySelector('#mis-body .eclair'); lvlSet('deb');
    launch('div'); const pl = !!document.querySelector('#mis-body details.plan'); return { miss, d, e, pl }; });
  const gv = await pg.evaluate(() => { const sc = byId('l-gv'), st = sc.steps; launch('l-gv'); document.querySelector('#brief').hidden = true; A.paused = true;
    let err = ''; st.forEach((x, i) => { try { enterStep(i); curInfo(sc, A.ctx, A.s); } catch (e) { err = x.t + ' : ' + e.message; } });
    return { n: st.length, are: st.filter(x => !x.last).every(x => x.show === '[data-c="are"]' && x.tab === 'cmd'), obs: st.filter(x => !x.last).every(x => /À observer/.test(x.h)), err }; });
  check('Leçon GV : 8 étapes courtes', gv.n === 8, gv.n + ' étapes');
  check('Leçon GV : carte Eau alimentaire montrée à chaque étape', gv.are);
  check('Leçon GV : une chose à observer à chaque étape', gv.obs);
  check('Leçon GV : lignes de mesures sans erreur', !gv.err, gv.err);
  check('Explication « En clair » pour chaque étape de leçon', ec.miss.length === 0, ec.miss.join(', '));
  check('Niveau Débutant / Confirmé appliqué à la consigne', ec.d && ec.e && ec.pl);
  const sp = await pg.evaluate(() => { document.querySelector('#sndBtn').click(); const open = !document.querySelector('#sndPop').hidden;
    const cb = document.querySelector('#sndPop [data-snd="amb"]'); const before = SND.pref.amb; cb.click(); const changed = SND.pref.amb === !before && document.querySelector('#menu [data-snd="amb"]').checked === SND.pref.amb; cb.click();
    document.body.click(); return open && changed && document.querySelector('#sndPop').hidden; });
  check('Pictogramme son : réglages d\'ambiance accessibles depuis le cockpit', sp);
  const dm = await pg.evaluate(() => DEMO_IDS.map(id => { demoStart(id, true); const s = A.s, c = A.ctx, scn = A.scn; let n = 0;
    while (!A.done && n < 8 * 3600 / DT) { step(s); evalAlarms(s); tick(s, c); demoTick(); n++; }
    const ko = scn.evaluate.call(scn, s, c).filter(x => !x.ok).map(x => x.t); demoStop(); A.done = false; return [id, A.s && ko.length === 0 && n < 8 * 3600 / DT, ko.join(', ')]; }));
  for (const [id, ok, ko] of dm) check('Correction commentée ' + id + ' : tous les critères atteints', ok, ko);
  const aw = await pg.evaluate(() => { const r = {}, w = document.querySelector('#aarw');
    launch('libre'); document.querySelector('#brief').hidden = true; A.paused = false; aarWatch();
    act('aar'); aarWatch(); r.man = !w.hidden && /AAR manuel/.test(w.textContent) && /Avant de réarmer/.test(w.textContent); r.run = A.paused === false;
    aarClose(); updateRun(); const b = document.querySelector('#runList [data-act="aarWhy"]'); r.enc = !!b; if (b) b.click(); r.reopen = !w.hidden;
    launch('l-gv'); document.querySelector('#brief').hidden = true; A.paused = true; aarWatch(); r.closed = w.hidden;
    const s = A.s; act('areMode', 'man'); s.areMan = 0; let n = 0; while (!s.tripped && n < 3600 / DT) { step(s); evalAlarms(s); tick(s, A.ctx); n++; }
    aarWatch(); const tx = w.textContent; r.gv = /Niveau GV très bas/.test(tx) && /seuil 15 %/.test(tx) && /ARE était en manuel/.test(tx);
    finish(); const d = document.querySelector('#dAar'); r.deb = !!d; aarClose(); if (d) d.click();
    r.top = !w.hidden && +getComputedStyle(w).zIndex > +getComputedStyle(document.querySelector('#debrief')).zIndex;
    launch('l-gv'); document.querySelector('#brief').hidden = true; A.paused = true; aarWatch(); const s2 = A.s; act('areMode', 'man'); s2.areMan = 0; n = 0;
    while (!s2.tripped && n < 3600 / DT) { step(s2); evalAlarms(s2); tick(s2, A.ctx); n++; } aarWatch();
    w.dispatchEvent(new PointerEvent('pointerenter')); const b0 = w.querySelector('#awC');
    for (let i = 0; i < 20 / DT; i++) step(s2); aarWatch(); r.stable = w.querySelector('#awC') === b0; b0.click(); r.ferme = w.hidden;
    return r; });
  check('Fenêtre « Pourquoi l\'AAR ? » ouverte à l\'AAR, avec les vérifications avant réarmement', aw.man);
  check('Fenêtre AAR : la simulation continue (pas de pause)', aw.run);
  check('Fenêtre AAR : rouvrable depuis « En cours »', aw.enc && aw.reopen);
  check('Fenêtre AAR : fermée au changement de séance', aw.closed);
  check('Fenêtre AAR : protection, valeur/seuil et origine probable (niveau GV très bas)', aw.gv);
  check('Fenêtre AAR : rouvrable depuis le débriefing, au-dessus de celui-ci', aw.deb && aw.top);
  check('Fenêtre AAR : pas réécrite sous le pointeur, le bouton « Fermer » répond', aw.stable && aw.ferme);
  check('Leçons : aucune erreur JavaScript', errs.length === 0, errs.slice(0, 2).join(' | ')); }
// Retours préparés dans le navigateur et liste servie en statique.
{ const root = new URL('..', import.meta.url), posts = [];
  const sample = { maj: '2026-10-29', retours: [{ n: 1, date: '2026-10-20', niveau: 'incohérence', partie: 'Modèle physique', titre: 'Îlotage : Tmoy trop basse', description: 'Tmoy reste 5 °C sous Tref.', statut: 'ouvert', reponse: 'Bien vu, correction prévue.', date_reponse: '2026-10-22' }] };
  const srv = createServer((req, res) => {
    if (req.method === 'POST') { posts.push(req.url); res.writeHead(405).end(); return; }
    if (req.url.startsWith('/retours.json')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(sample)); return; }
    const path = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html', ext = path.split('.').pop();
    if (path.includes('..')) { res.statusCode = 404; res.end(); return; }
    try { const body = readFileSync(new URL(path, root)); res.setHeader('Content-Type', ({ css: 'text/css', js: 'text/javascript' }[ext] || 'text/html') + '; charset=utf-8'); res.end(body); } catch (e) { res.statusCode = 404; res.end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const pg = await openPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(base); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; closeTour(); openFB('new'); });
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const scriptsLocaux = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => new URL(m[1], root)).filter(src => src.protocol === 'file:');
  const site = [html, readFileSync(new URL('css/simulateur.css', root), 'utf8'), ...scriptsLocaux.map(src => readFileSync(src, 'utf8'))].join('\n');
  check('Retours : aucune mention du compte GitHub dans la page', !/github|pnp06/i.test(site));
  await pg.click('#fbSend');
  check('Retours : champs obligatoires signalés', /Il manque/.test(await pg.textContent('#fbErr')) && posts.length === 0);
  await pg.evaluate(() => { document.querySelector('input[name="fblv"]').checked = true; });
  await pg.fill('#fbTitle', 'Essai'); await pg.fill('#fbDesc', 'Description d\'essai');
  await pg.uncheck('#fbCtxOn');
  await pg.click('#fbSend'); await pg.waitForSelector('#fbReady:not([hidden])');
  const texte = await pg.inputValue('#fbPrepared');
  check('Retours : texte conservé et préparé localement', texte.includes('[Critique] Essai') && texte.includes("Description d'essai") && posts.length === 0 && await pg.inputValue('#fbTitle') === 'Essai');
  const mail = new URL(await pg.getByRole('link', { name: 'Ouvrir un courriel' }).getAttribute('href'));
  check('Retours : contexte facultatif et courriel pré-rempli (sujet et texte)', !texte.includes('Aucune simulation') && mail.protocol === 'mailto:' && mail.pathname === 'repsimulator@proton.me' && mail.searchParams.get('subject') === 'Retour REP 900 — [Critique] Essai' && mail.searchParams.get('body') === texte);
  await pg.fill('#fbDesc', 'Très long retour. '.repeat(400)); await pg.click('#fbSend');
  const long = await pg.getByRole('link', { name: 'Ouvrir un courriel' }).getAttribute('href');
  check('Retours : courriel pré-rempli borné pour un très long retour', long.length <= 2100 && decodeURIComponent(long).includes('Texte coupé'), long.length + ' caractères');
  await pg.fill('#fbDesc', "Description d'essai"); await pg.click('#fbSend');
  await pg.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async value => { window.texteCopie = value; } },
    });
  });
  await pg.click('#fbCopy');
  await pg.waitForFunction(() => document.querySelector('#fbReadyT').textContent === 'Texte copié.');
  check('Retours : le texte peut être copié sans envoi', await pg.evaluate(() => window.texteCopie) === texte && posts.length === 0);
  await pg.evaluate(() => fbTab('list')); await pg.waitForSelector('#fbItems .fbi');
  const li = await pg.evaluate(() => ({ t: document.querySelector('#fbItems .fbt').textContent, lv: document.querySelector('#fbItems .lvb').textContent }));
  await pg.click('#fbItems [data-fbc]');
  check('Retours publiés : lus dans retours.json, avec la réponse', li.t === 'Îlotage : Tmoy trop basse' && li.lv === 'Incohérence' && /correction prévue/.test(await pg.textContent('#fbcm-1')));
  const real = JSON.parse(readFileSync(new URL('retours.json', root), 'utf8'));
  check('retours.json du dépôt bien formé', Array.isArray(real.retours) && real.retours.every(x => x.titre && x.niveau && x.statut));
  check('Retours : aucune erreur JavaScript', errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close(); srv.close(); }
// Alimentations électriques : zone du synoptique, vue Électrique, manque de tension externe, commandes des diesels.
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const pg = await openPage({ viewport: { width: w, height: h } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; });
  await pg.waitForTimeout(300);
  const r = await pg.evaluate(() => {
    const o = {}, q = x => document.querySelector(x), txt = x => q(x).textContent;
    if (!desk()) setTab('synop'); updateUI();
    o.zone = /TS · TS · TS/.test(txt('#sv-elt')) && /prêts/.test(txt('#sv-eld'));
    q('#sy-elt').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return o; });
  await pg.waitForTimeout(900);
  Object.assign(r, await pg.evaluate(() => {
    const o = {}, q = x => document.querySelector(x), txt = x => q(x).textContent;
    const cd = q('.card[data-c="elec"]'); o.open = !q('#synpal') && inView(cd) && (!desk() || A.vues.includes('elec'));
    updateUI(); o.normal = /6,6 kV · sur TS/.test(txt('#et-LHA')) && q('#eb-tsA').classList.contains('on');
    const s = A.s; s.grid = false; s.el.r225 = false; s.ilot = true; s.el.ilotRate = true;
    for (let i = 0; i < 60 / DT; i++) { step(s); evalAlarms(s); } updateUI();
    o.mdte = /sur diesel/.test(txt('#et-LHA')) && /sur diesel/.test(txt('#et-LHB')) && /hors tension/.test(txt('#et-LG')) && q('#eb-dgA').classList.contains('on') && q('#eld-LG0').classList.contains('al');
    if (!desk()) setTab('synop'); setVue('synop'); updateUI();
    o.syn = /✕ · DG · DG/.test(txt('#sv-elt')) && q('#sy-elt').classList.contains('crit') && q('#sy-gm0').classList.contains('off');
    o.alarm = !!(A.s.alarms.mdt||{}).on && !!(A.s.alarms.dgs||{}).on;
    act('dg', 'A'); o.refus = s.el.dg.A.st === 'service';
    s.el.dg.B.fail = true; for (let i = 0; i < 5 / DT; i++) step(s); updateUI();
    act('dus'); o.dus = s.el.dus.st === 'demarrage' && s.el.dus.voie === 'LHB';
    return o; }));
  check(`${w}px : synoptique : zone Électricité (réseaux, tableaux, diesels)`, r.zone);
  check(`${w}px : un clic sur la zone Électricité ouvre la vue Électrique`, r.open);
  check(`${w}px : vue Électrique en fonctionnement normal : tableaux sur le TS, disjoncteurs fermés`, r.normal);
  check(`${w}px : manque de tension externe : LHA et LHB sur diesel, tableaux normaux perdus`, r.mdte);
  check(`${w}px : synoptique en manque de tension : zone en rouge, GMPP arrêtées`, r.syn);
  check(`${w}px : alarmes « manque de tension » et « diesel en service »`, r.alarm);
  check(`${w}px : on ne peut pas arrêter un diesel qui alimente son tableau`, r.refus);
  check(`${w}px : DUS démarré sur la voie restée hors tension`, r.dus);
  check(`${w}px : vue Électrique sans erreur JavaScript`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close();
}
// Accident historique TMI : scénario à part, commandes et alarmes propres invisibles ailleurs.
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const pg = await openPage({ viewport: { width: w, height: h } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url);
  const r = await pg.evaluate(() => {
    const o = {}, q = x => document.querySelector(x), vis = x => !!q(x) && q(x).offsetParent !== null;
    store('about', 1); q('#about').hidden = true;
    launch('libre'); q('#goBtn').click(); A.paused = true; updateUI();
    o.cache = !document.body.classList.contains('tmi') && !vis('#c-porvi') && !vis('#c-asgv');
    launch('tmi'); o.brief = !!q('.seg[data-key="era"]'); q('#goBtn').click(); A.paused = true;
    const s = A.s, c = A.ctx; updateUI();
    o.visible = document.body.classList.contains('tmi') && s.era79;
    for (let i = 0; i < 300 / DT; i++) { step(s); evalAlarms(s); tick(s, c); }
    updateUI();
    o.soupape = s.porvStuck && s.porvOpen && s.Ppzr < 150;
    renderMission(true); const mb = q('#mis-body').textContent;
    const ch = c.k.chain || [], pv = ch.find(x => x.id === 'porv');
    o.chaine = /Chaîne des événements/.test(mb) && ch[0] && ch[0].id === 'tpa' && !!pv && /indique « fermée »/.test(pv.q) && ch.length >= 5;
    o.visite = ['tmichaine', 'tmivoir', 'tmidiff', 'tmiapres'].every(k => TOUR.some(ch => ch.inset === k && ch.th === 'histo'));
    o.masque = q('#b-sat').textContent === '—' && /1979/.test(q('#s-sat').textContent);
    act('porvIsol'); act('asgV');
    for (let i = 0; i < 600 / DT; i++) { step(s); evalAlarms(s); tick(s, c); }
    o.isole = s.porvIsol;
    finish(); o.debrief = /TMI/.test(document.body.textContent) && /Vous/.test(document.body.textContent);
    launch('libre'); q('#goBtn').click(); A.paused = true; updateUI();
    o.retour = !document.body.classList.contains('tmi') && !A.s.era79 && !A.s.tmi;
    return o; });
  check(`${w}px : TMI : commandes propres à TMI cachées hors du scénario`, r.cache);
  check(`${w}px : TMI : choix « salle de 1979 / après TMI » au briefing`, r.brief);
  check(`${w}px : TMI : commandes propres affichées dans le scénario`, r.visible);
  check(`${w}px : TMI : la soupape reste bloquée ouverte et le primaire se dépressurise`, r.soupape);
  check(`${w}px : TMI : marge à la saturation masquée en salle de 1979`, r.masque);
  check(`${w}px : TMI : chaîne des événements et de leurs conséquences affichée en direct`, r.chaine);
  check(`${w}px : TMI : quatre chapitres dans le thème « Accidents historiques » (partie Sûreté) de la visite`, r.visite);
  check(`${w}px : TMI : isolement de la soupape`, r.isole);
  check(`${w}px : TMI : débriefing comparé à 1979`, r.debrief);
  check(`${w}px : TMI : retour au pilotage libre sans trace du scénario`, r.retour);
  check(`${w}px : TMI : aucune erreur JavaScript`, errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close();
}
// Cohérence de l'interface (audits du 30/10/2026) : minuteur de fin, commandes après un automatisme, clavier, AAR, fenêtres.
{
  const pg = await openPage({ viewport: { width: 1440, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); document.querySelector('#about').hidden = true; });
  // une fin de séance programmée ne doit pas terminer la séance lancée juste après
  await pg.evaluate(() => { launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; A.scn = Object.assign({}, A.scn, { end: () => true }); tick(A.s, A.ctx);
    launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; });
  await pg.waitForTimeout(900);
  check('Fin de séance programmée puis nouvelle séance : la nouvelle n\'est pas terminée', await pg.evaluate(() => !A.done && document.querySelector('#debrief').hidden));
  // AAR automatique sur perte de GMPP, en vraie boucle : les commandes affichent l'état du moteur
  await pg.evaluate(() => { launch('gmpp'); document.querySelector('#goBtn').click(); A.paused = false; setSpeed(60); });
  await pg.waitForFunction(() => A.s && A.s.tripped, null, { timeout: 30000 }); await pg.waitForTimeout(400);
  const sy = await pg.evaluate(() => { const on = k => (document.querySelector('.seg[data-key="' + k + '"] button.on') || {}).dataset?.v;
    const i = A.s.pumps.findIndex(p => !p); return { r: on('modeR'), g: on('modeG'), mr: A.s.modeR, gm: i < 0 || document.querySelector('#c-gm' + i).textContent === 'Démarrer GMPP ' + (i + 1) }; });
  check('Après un AAR automatique, les boutons R et GCP affichent « manuel » et la GMPP arrêtée se propose au démarrage', sy.r === 'man' && sy.g === 'man' && sy.mr === 'man' && sy.gm, JSON.stringify(sy));
  // cases du bandeau au clavier
  await pg.evaluate(() => { A.paused = true; setFam('core'); });
  await pg.focus('#rd-pp'); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
  const fam1 = await pg.evaluate(() => (document.querySelector('#ftabs button.on') || {}).dataset?.fam);
  await pg.evaluate(() => setFam('core')); await pg.focus('#rd-lg'); await pg.keyboard.press(' '); await pg.waitForTimeout(200);
  const fam2 = await pg.evaluate(() => (document.querySelector('#ftabs button.on') || {}).dataset?.fam);
  check('Cases du bandeau : Entrée et Espace ouvrent la carte comme un clic', fam1 === 'prim' && fam2 === 'sec', fam1 + ' / ' + fam2);
  // « Pourquoi l'AAR ? » après perte des alimentations externes : pas de GCT-c promis
  const aw = await pg.evaluate(() => { launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; const s = A.s;
    s.grid = false; s.el.r225 = false; s.ilot = true; s.el.ilotRate = true; for (let i = 0; i < 60 / DT; i++) { step(s); evalAlarms(s); }
    aarOpen(); const t = document.querySelector('#aarw').textContent; aarClose(); return { tripped: s.tripped, t }; });
  check('« Pourquoi l\'AAR ? » sans condenseur : GCT-a annoncé, pas de GCT-c', aw.tripped && /GCT-a/.test(aw.t) && !/GCT-c tient/.test(aw.t));
  // fenêtre de retours : le focus y entre, y reste, puis revient
  await pg.focus('#pauseBtn'); await pg.evaluate(() => openFB('new')); await pg.waitForTimeout(150);
  let inside = await pg.evaluate(() => document.querySelector('#fb').contains(document.activeElement));
  for (let i = 0; i < 25; i++) await pg.keyboard.press('Tab');
  inside = inside && await pg.evaluate(() => document.querySelector('#fb').contains(document.activeElement));
  await pg.evaluate(() => closeFB()); await pg.waitForTimeout(150);
  check('Fenêtre de retours : focus à l\'intérieur, Tab y reste, retour au bouton d\'origine', inside && await pg.evaluate(() => document.activeElement && document.activeElement.id === 'pauseBtn'));
  // TMI : le critère pompes primaires sanctionne l'arrêt tardif (circuit très vidé), pas l'arrêt précoce sur critère
  const pc = await pg.evaluate(() => { const sc = SCN.find(x => x.id === 'tmi'), s = makeState(P100);
    const note = k => sc.evaluate(s, { fired: 0, acts: {}, k: Object.assign({ maxUnc: 0 }, k) }).find(r => /Pompes primaires/.test(r.t)).ok;
    return [note({}), note({ pmpCut: 600, pmpCutA: 0.1 }), note({ pmpCut: 4440, pmpCutA: 0.5 })]; });
  check('TMI : pompes gardées ou arrêtées tôt = réussi, arrêtées tard circuit vidé = raté', pc[0] && pc[1] && !pc[2], JSON.stringify(pc));
  // batteries épuisées : instruments grisés, commandes refusées, actions locales possibles
  const cc = await pg.evaluate(() => { launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; const s = A.s;
    s.el.dg.A.fail = s.el.dg.B.fail = true; s.grid = false; s.el.r225 = false; s.ilot = true; s.el.ilotRate = true;
    for (let i = 0; i < 60 / DT; i++) step(s); s.el.bat = 1e-6; for (let i = 0; i < 2 / DT; i++) step(s); updateUI();
    const apd0 = s.apd; act('apd'); const refus = s.apd === apd0; act('dus');
    return { gris: document.body.classList.contains('ccperdu'), bar: !document.querySelector('#ccBar').hidden, refus, dus: s.el.dus.st === 'demarrage' }; });
  check('Batteries épuisées : instruments grisés, bandeau d\'alerte, commandes refusées, DUS encore possible', cc.gris && cc.bar && cc.refus && cc.dus, JSON.stringify(cc));
  await pg.evaluate(() => { launch('libre'); document.querySelector('#goBtn').click(); A.paused = true; updateUI(); });
  check('Nouvelle séance après batteries vides : plus rien de grisé', await pg.evaluate(() => !document.body.classList.contains('ccperdu') && document.querySelector('#ccBar').hidden));
  check('Cohérence de l\'interface : aucune erreur JavaScript', errs.length === 0, errs.slice(0, 2).join(' | '));
  await pg.close();
}
{ // écran de portable (1520 × 810) : bandeau lisible, échelle de l'affichage, « En clair » repliable
  const pg = await openPage({ viewport: { width: 1520, height: 810 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto(url); await pg.evaluate(() => { store('about', 1); store('zoom', 1); document.querySelector('#about').hidden = true; launch('l-cin'); document.querySelector('#goBtn').click(); A.paused = true; updateUI(); });
  await pg.waitForTimeout(400);
  const bd = await pg.evaluate(() => { fitBand(); const cut = [], small = [];
    document.querySelectorAll('#band .rd .k span').forEach(sp => { const r = document.createRange(); r.selectNodeContents(sp); if (r.getBoundingClientRect().width > sp.getBoundingClientRect().width + 0.05) cut.push(sp.textContent); });
    document.querySelectorAll('#band .rd .k span, #band .v2, #band small, #band .bchip, #band .pill').forEach(e => { if (e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 11) small.push(e.textContent); });
    const v = document.querySelector('#rd-pp .v').getBoundingClientRect(), c = document.querySelector('#sp-pp').getBoundingClientRect();
    return { cut, small, sous: c.top >= v.bottom - 1, tabs: document.querySelector('#ftabs').offsetHeight, h2: document.querySelector('.famb .card.fon>h2').offsetHeight }; });
  check('1520 × 810 : libellés du bandeau entiers, textes de 11 px au moins', !bd.cut.length && !bd.small.length, JSON.stringify(bd.cut.concat(bd.small)));
  check('1520 × 810 : mini-courbe sous la valeur, onglets et titres de cartes moins hauts', bd.sous && bd.tabs <= 34 && bd.h2 <= 30, `onglets ${bd.tabs} px, titre ${bd.h2} px`);
  const zm = await pg.evaluate(async () => { const fam0 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--famW'));
    document.querySelector('#zmP').click(); document.querySelector('#zmP').click(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const o = { z: A.zoom, lab: document.querySelector('#zmV').textContent, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, memo: store('zoom'), fam0 };
    document.querySelector('#zmV').click(); o.back = A.zoom === 1 && document.querySelector('#zmV').textContent === '100 %'; return o; });
  check('Échelle de l\'affichage : + agrandit à 120 % sans débordement, mémorisée, 100 % y revient', zm.z === 1.2 && zm.lab === '120 %' && zm.sw <= 1520 && zm.sh <= 810 && zm.memo === 1.2 && zm.back, JSON.stringify(zm));
  const ec = await pg.evaluate(() => { lvlSet('deb'); launch('l-cin'); document.querySelector('#goBtn').click(); A.paused = true; renderMission(true);
    const d = document.querySelector('#mis-body details.ecd'); const o = { open0: !!d && d.open }; d.open = false; d.dispatchEvent(new Event('toggle'));
    renderMission(true); o.reste = !document.querySelector('#mis-body details.ecd').open; o.memo = store('ecFerme') === true;
    document.querySelector('#mis-body details.ecd').open = true; document.querySelector('#mis-body details.ecd').dispatchEvent(new Event('toggle')); return o; });
  check('« En clair » repliable : ouvert par défaut, reste replié d\'une étape à l\'autre', ec.open0 && ec.reste && ec.memo, JSON.stringify(ec));
  // visite : parcours « L'essentiel », À retenir, Essayer, progression mémorisée et Reprendre
  const vz = await pg.evaluate(() => { store('tourVu', []); store('tourLast', null); openMenu(); document.querySelector('[data-path="essentiel"]').click();
    const o = { debut: document.querySelector('#tk').textContent === "L'essentiel · 1 / 12" };
    document.querySelector('#tvNext').click(); document.querySelector('#tvNext').click(); o.ch = document.querySelector('#tt').textContent;
    o.retenir = !!document.querySelector('#ttx .retenir'); o.essai = document.querySelector('#ttx [data-essai]')?.dataset.essai;
    o.manque = TOUR.filter(c => !RETENIR[c.id]).map(c => c.id); o.essaisValides = Object.values(ESSAI).every(id => SCN.some(x => x.id === id));
    o.essIds = ESSENTIEL.every(id => TOUR.some(c => c.id === id));
    for (let k = 0; k < 20 && document.querySelector('#tvNext').textContent !== 'Terminer'; k++) document.querySelector('#tvNext').click();
    o.fin = document.querySelector('#tt').textContent; document.querySelector('#tvNext').click(); o.fait = (store('done') || {}).essentiel === 1;
    o.vus = (store('tourVu') || []).length; openMenu(); const rp = [...document.querySelectorAll('#menuCards .tourc')].find(b => /Reprendre/.test(b.textContent));
    o.reprendre = !!rp; if (rp) { rp.click(); o.reprise = document.querySelector('#tt').textContent; closeTour(); }
    return o; });
  check('Visite : parcours « L\'essentiel » de 12 chapitres, de la centrale à la salle de commande', vz.debut && vz.ch === 'La réaction en chaîne' && vz.fin === 'La salle de commande' && vz.fait && vz.essIds, JSON.stringify(vz));
  check('Visite : chaque chapitre a son « À retenir », chaque « Essayer » mène à une séance existante', vz.retenir && vz.essai === 'l-cin' && !vz.manque.length && vz.essaisValides, JSON.stringify(vz.manque));
  check('Visite : chapitres lus mémorisés, « Reprendre » rouvre le dernier chapitre', vz.vus === 12 && vz.reprendre && vz.reprise === 'La salle de commande', JSON.stringify(vz));
  const dv = await pg.evaluate(() => {
    launch('l-div'); document.querySelector('#brief').hidden = true; A.paused = true; const s = A.s, c = A.ctx; act('rodSel', 'R');
    const run = sec => { for (let i = 0; i < sec / DT; i++) { step(s); evalAlarms(s); tick(s, c); if (i % 20 === 0) invmTrack(); } };
    run(30); enterStep(1); run(2); const chk = c.stepOk; enterStep(2); act('rod', 100); run(200); enterStep(3); act('rod', 40); run(170); enterStep(4); act('rod', 20); run(280); enterStep(5);
    const avantP6 = gardeTxt(A.scn, s, c); for (let k = 0; k < 6 && s.n <= 1e-7; k++) { act('rod', 2); run(45); }
    renderMission(true); updateUI();
    const o = { chk, avantP6, p6: s.n > 1e-7, garde: !!document.querySelector('#mis-body .coach.garde'), trip: s.tripped, pts: IM.pts.length, rc: document.querySelector('#a-rc').textContent, cbc: document.querySelector('#a-cbc').textContent };
    act('srInhib'); renderMission(true); o.gardeApres = !!document.querySelector('#mis-body .coach.garde'); return o; });
  check('Divergence guidée : alerte « P6 » affichée dès l\'apparition de P6, quelle que soit l\'étape, puis effacée après l\'inhibition', dv.chk && !dv.avantP6 && dv.p6 && dv.garde && !dv.gardeApres && !dv.trip, JSON.stringify(dv));
  check('Réactivité : position critique de R, bore critique et points 1/M relevés à chaque palier', /170 pas/.test(dv.rc) && /ppm/.test(dv.cbc) && dv.pts >= 4, JSON.stringify(dv));
  const rp = await pg.evaluate(() => { const ex = SCN.filter(x => x.kind === 'exo'); const sans = ex.filter(x => !RAPPELS[x.id]).map(x => x.id);
    const liens = Object.values(RAPPELS).flatMap(r => r.ch).filter(k => !TOUR.some(c => c.id === k));
    launch('div'); const box = document.querySelector('#briefBox .rappels'); const n = box ? box.querySelectorAll('[data-tourgo]').length : 0; document.querySelector('#brief').hidden = true; return { sans, liens, box: !!box, n }; });
  check('Exercices : chaque présentation a ses rappels, avec des liens vers des chapitres existants', !rp.sans.length && !rp.liens.length && rp.box && rp.n === 3, JSON.stringify(rp));
  const dd = await pg.evaluate(() => {
    launch('divdil'); document.querySelector('#brief').hidden = true; A.paused = true; const s = A.s, c = A.ctx;
    const run = sec => { for (let i = 0; i < sec / DT; i++) { step(s); evalAlarms(s); tick(s, c); if (i % 20 === 0) invmTrack(); } };
    const o = { cb0: Math.round(s.Cb), cbc: Math.round(cbCrit(s, 200)), sub: s.rho.tot < 0 || rhoParts(s).tot < 0, axe: IM.x };
    for (const v of [3, 3, 1, 1, 0.3, 0.3, 0.3, 0.3, 0.3, 0.1, 0.1, 0.1]) { if (s.n > 1e-7) break; act('reaMode', 'dil'); act('reaQ', '10'); act('reaV', String(v)); act('reaStart'); run(Math.ceil(v * 360) + 5); run(120); }
    for (let k = 0; k < 600 && s.n <= 1e-7; k++) run(1);
    act('srInhib'); o.cbP6 = Math.round(s.Cb); o.pts = IM.pts.length; o.trip = s.tripped; o.axe = IM.x;
    act('rodSel', 'G'); syncAll(); o.sel = document.querySelector('[data-c="rods"]').dataset.sel; o.col = getComputedStyle(document.querySelector('#c-sel')).color !== getComputedStyle(document.querySelector('.rodmvh')).color;
    return o; });
  check('Divergence par dilution : bore critique prévu 1 088 ppm, criticité dans la fourchette, 1/M tracé selon le volume', dd.cb0 === 1128 && dd.cbc === 1088 && Math.abs(dd.cbP6 - 1088) <= 15 && dd.pts >= 4 && dd.axe === 'V' && !dd.trip, JSON.stringify(dd));
  check('Grappes : le groupe sélectionné colore la ligne de déplacement', dd.sel === 'G' && dd.col, JSON.stringify(dd));
  const gm = await pg.evaluate(() => {
    launch('div'); document.querySelector('#brief').hidden = true; A.paused = true; const s = A.s, c = A.ctx;
    renderMission(true); const o = { s0: document.querySelector('#mis-body .gamme summary')?.textContent || '' };
    document.querySelector('#gHint').click(); o.aide = document.querySelector('#mis-body .gamme .hintb')?.textContent || '';
    act('rodSel', 'R'); act('rod', 100); for (let i = 0; i < 150 / DT; i++) { step(s); evalAlarms(s); tick(s, c); }
    renderMission(); o.s1 = document.querySelector('#mis-body .gamme summary')?.textContent || ''; o.aide1 = document.querySelector('#mis-body .gamme .hintb')?.textContent || '';
    o.sans = SCN.filter(x => ['div', 'divdil', 'demarr', 'montee'].includes(x.id) && !GAMME[x.id]).map(x => x.id); return o; });
  check('Exercices de divergence et de démarrage : procédure pas à pas, étape cochée au fil de l\'eau, « Comment faire ? » de l\'étape en cours', /1 \/ 7/.test(gm.s0) && /Tout ext/.test(gm.aide) && /2 \/ 7/.test(gm.s1) && /quatre fois/.test(gm.aide1) && !gm.sans.length, JSON.stringify(gm));
  const dm = await pg.evaluate(() => {
    launch('demarr'); document.querySelector('#brief').hidden = true; A.paused = true; const s = A.s, c = A.ctx, scn = SCN.find(x => x.id === 'demarr');
    const run = sec => { for (let i = 0; i < sec / DT; i++) { step(s); evalAlarms(s); tick(s, c); if (s.tripped) return true; } return false; };
    const appoint = (m, v) => { act('reaMode', m); act('reaQ', '10'); act('reaV', String(v)); act('reaStart'); };
    act('rodSel', 'R'); act('rod', 100); run(200); act('rod', 40); run(200); act('rod', 10); run(150); act('rod', 10); run(150);
    while (s.Td > 300 && !s.tripped) { act('rod', 2); run(45); }
    let last = 0;
    for (let k = 0; k < 6000 && !s.tripped && s.n < 0.11; k++) { if (s.n > 1e-7 && !s.srInhib) act('srInhib'); if (s.p10 && !s.lowBlk) act('lowBlk');
      if (s.t - last > 30) { last = s.t; if (c.o.p2 == null) { if (s.n < 0.012 && s.Td > 150) act('rod', 1); else if (s.n > 0.015 && s.rate > 0) act('rod', -1); }
        else { const td = s.rate > 0 ? Math.LN2 / s.rate : 1e9; if (td > 200 && s.rods.R.p < 205) act('rod', 1); else if (td < 60) act('rod', -1); } }
      if (c.o.p2 != null && s.rods.R.p >= 200 && !s.rea.run && s.rate < Math.LN2 / 300) appoint('dil', 1);
      run(1); }
    if (s.p10 && !s.lowBlk) act('lowBlk'); run(60);
    act('couple'); act('ltStep', 8); run(60); act('modeG', 'auto'); appoint('bor', 1); run(120);
    for (let k = 0; k < 600 && Math.abs(s.Tavg - s.Tref) > 0.5; k++) run(1); act('modeR', 'auto');
    act('ramp', '3'); s.LtSet = 1; last = 0;
    for (let k = 0; k < 5400 && !s.tripped && !(c.o.p100 && s.t - c.o.p100 > 70); k++) { run(1);
      if (!s.rea.run && s.t - last > 60) { if (s.rods.R.p < 180) { appoint('bor', 0.3); last = s.t; } else if (s.rods.R.p > 212) { appoint('dil', 1); last = s.t; } } }
    const ev = scn.evaluate(s, c), ko = ev.filter(r => !r.ok).map(r => r.t);
    return { obj: Object.keys(c.o).filter(k => c.o[k] != null), ko, fin: scn.end(s, c), g: gammeIdx(scn, s, c), trip: s.tripped ? s.tripCause : '', h: Math.round(s.t / 60) }; });
  check('Démarrage complet : de l\'arrêt à chaud à 100 % sans AAR, tous les objectifs, toute la procédure et une note sans faute', dm.obj.length === 7 && !dm.ko.length && dm.fin && dm.g === 11 && !dm.trip, JSON.stringify(dm));
  const dh = await pg.evaluate(() => {
    launch('l-div'); document.querySelector('#brief').hidden = true; A.paused = true; const s = A.s, c = A.ctx; updateUI();
    const o = { pn0: document.querySelector('#b-pn').textContent };
    enterStep(5); act('reaMode', 'dil'); act('reaQ', '10'); act('reaV', '1'); act('reaStart'); act('rodSel', 'R'); act('rodOut');
    for (let m = 0; m < 25; m++) { if (s.n > 1e-7 && !s.srInhib) act('srInhib'); for (let i = 0; i < 60 / DT; i++) { step(s); evalAlarms(s); tick(s, c); } }
    o.n = +(s.n * 100).toFixed(1); o.td = s.Td; o.ok = c.stepOk; o.garde = gardeTxt(A.scn, s, c);
    const x = Math.round(rRetour(s, 27)); o.cible = x; act('rod', x - Math.round(s.rods.R.p));
    for (let i = 0; i < 1200 / DT; i++) { step(s); evalAlarms(s); tick(s, c); } o.apres = +(s.n * 100).toFixed(2); o.trip = s.tripped; return o; });
  check('Divergence guidée : l\'étape « Divergez » se valide même si la puissance s\'est déjà stabilisée au-delà de la criticité', dh.ok && dh.n > 3 && !(dh.td < 1e5), JSON.stringify(dh));
  check('R trop haut au-dessus de 3 % : l\'alerte donne la cote où insérer R, et cette cote ramène la puissance entre 1 et 3 %', /insérez R jusque vers <b>\d+ pas/.test(dh.garde) && dh.apres >= 1 && dh.apres <= 3 && !dh.trip, JSON.stringify(dh));
  check('Bandeau : puissance nucléaire en notation scientifique sous 0,001 %', /^5,0·10⁻⁷$/.test(dh.pn0), dh.pn0);
  check('1520 × 810 : aucune erreur JavaScript', !errs.length, errs.join(' | '));
  await pg.close();
}
await browser.close();
console.log(fails ? `\n${fails} test(s) en échec` : '\nTous les tests passent');
process.exit(fails ? 1 : 0);
