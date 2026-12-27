// Run (met lokale server op 8765): node _tests/homepage-keuzes.e2e.js
// Homepage: drie hoofdkeuzes bovenaan, Perilex in menu en footer op alle pagina's,
// offerteformulier vooraf ingevuld voor meterkast vervangen en de vaste prijsknop op de Perilex-pagina (mobiel).
const { chromium, devices } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const BASE = 'http://127.0.0.1:8765';
const ROOT = path.join(__dirname, '..');
const PERILEX = '/blog/perilex-aansluiten-kosten/';

function paginas(dir, uit = []) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^[._]/.test(n.name) || ['beheer', 'uw-offerte', 'node_modules'].includes(n.name)) continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) paginas(p, uit);
    else if (n.name.endsWith('.html') && !/http-equiv="refresh"/.test(fs.readFileSync(p, 'utf8'))) uit.push('/' + path.relative(ROOT, p).replace(/index\.html$/, ''));
  }
  return uit;
}

(async () => {
  const b = await chromium.launch(); const errs = [];
  const mk = async o => {
    const c = await b.newContext(o);
    await c.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    await c.addInitScript(() => { try { localStorage.setItem('ek_consent_v1', 'denied'); } catch (e) {} });
    c.on('page', p => p.on('pageerror', e => errs.push(e.message)));
    return c;
  };
  const ctx = await mk({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();

  // 1) Prijscalculators in de groene band, met de juiste bestemming en prijs
  await p.goto(BASE + '/'); await p.waitForTimeout(500);
  const keuzes = await p.$$eval('#prijs-berekenen .hk-kaart', l => l.map(a => [a.querySelector('strong').textContent, a.querySelector('.hk-knop').textContent.replace('→', '').trim(), a.getAttribute('href')]));
  assert.deepStrictEqual(keuzes, [
    ['Laadpaal installeren', 'Bereken mijn prijs', 'laadpalen/samenstellen/'],
    ['Perilex & kookgroep aansluiten', 'Bereken mijn prijs', 'blog/perilex-aansluiten-kosten/#samenstellen'],
    ['Videodeurbel installeren', 'Bereken mijn prijs', 'videodeurbel-installeren/#samenstellen'],
    ['Meterkast vervangen', 'Vraag mijn offerte aan', 'offerte/?dienst=meterkast'],
  ]);
  const lp = JSON.parse(fs.readFileSync(path.join(ROOT, 'laadpalen/data/config.json'), 'utf8'));
  const kg = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/kookgroep/config.json'), 'utf8'));
  const minLp = Math.min(...lp.producten.map(x => x.vanafprijs)), minKg = Math.min(...Object.values(kg.werk).map(w => w.prijs));
  const tekst = await p.textContent('#prijs-berekenen .hk');
  assert(tekst.includes('€ ' + minLp.toLocaleString('nl-NL')), 'laagste laadpaalprijs');
  assert(tekst.includes('€ ' + minKg), 'laagste Perilex-prijs');
  assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/data-kg-min="werk">€ (\d+)</g).every(m => m.includes('€ ' + minKg + '<')), 'vaste Perilex-prijs in de HTML klopt');
  assert(await p.$('#homeFunnelForm'), 'algemeen offerteformulier blijft op de homepage');
  assert.deepStrictEqual(await p.$$eval('.hp4-dienst', l => l.map(a => [a.querySelector('h3').textContent, a.getAttribute('href')])), [
    ['Laadpalen', 'laadpalen/'], ['Perilex en kookgroepen', 'blog/perilex-aansluiten-kosten/'], ["Videodeurbellen en beltrafo's", 'videodeurbel-installeren/'],
    ['Meterkasten en elektra', 'offerte/?dienst=groepenkast'], ['Alarm- en camerasystemen', 'alarm-en-camerasystemen/'], ['Thuisbatterijen', 'thuisbatterij/'],
  ], 'zes aanklikbare dienstkaarten');
  assert.deepStrictEqual(await p.$$eval('.hp4-hero .hp4-btn', l => l.map(a => a.getAttribute('href'))), ['#offerte-aanvragen', '#prijs-berekenen'], 'knoppen bovenaan');
  assert(await p.$('#offerte-aanvragen #homeFunnelForm') && await p.$('#prijs-berekenen'), 'ankers van de knoppen bestaan');
  assert.strictEqual(await p.$eval('.hp4-storing', a => a.getAttribute('href')), 'offerte/?dienst=storing', 'storingen naar het offerteformulier');
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/deurbel/config.json'), 'utf8'));
  const minDb = Math.min(...Object.entries(db.tarieven).filter(([k]) => k !== 'storingKwartier').map(([, v]) => v.prijs));
  assert(tekst.includes('vanaf € ' + minDb), 'laagste videodeurbelprijs');
  assert(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/data-db-min>€ (\d+)</g).every(m => m.includes('€ ' + minDb + '<')), 'vaste videodeurbelprijs in de HTML klopt');

  // Doorklikken vanaf de homepage
  await p.click('.hk-kaart[data-hk="laadpaal"]'); await p.waitForURL('**/laadpalen/samenstellen/');
  await p.goto(BASE + '/'); await p.click('.hk-kaart[data-hk="perilex"]'); await p.waitForURL('**' + PERILEX + '#samenstellen'); await p.waitForSelector('#kookgroep .kg-kaart, #kookgroep button');
  await p.goto(BASE + '/'); await p.click('.hk-kaart[data-hk="meterkast"]'); await p.waitForURL('**/offerte/?dienst=meterkast');

  // 2) Offerteformulier vooraf ingevuld: meterkast + vervangen, direct op stap 2
  await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
  assert(await p.$eval('input[name=hf_dienst][value=groepenkast]', i => i.checked));
  assert(await p.$eval('input[name=hf_gk_werk][value="Meterkast vervangen"]', i => i.checked));
  assert(!(await p.$eval('#hf-vragen-groepenkast', e => e.classList.contains('hf-verborgen'))), 'meterkastvragen zichtbaar');
  await p.click('#hf-stap2 .hf-terug'); assert(await p.$eval('input[name=hf_dienst][value=groepenkast]', i => i.checked), 'terug naar stap 1 houdt de keuze');
  await p.goto(BASE + '/'); await p.click('.hp4-storing'); await p.waitForURL('**/offerte/?dienst=storing'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
  assert(await p.$eval('input[name=hf_dienst][value=storing]', i => i.checked), 'storing vooraf gekozen');
  assert(!(await p.$eval('#hf-vragen-storing', e => e.classList.contains('hf-verborgen'))), 'storingsuitleg zichtbaar');
  await p.goto(BASE + '/offerte/?dienst=spoed&gclid=TEST&utm_campaign=spoed_storingen'); await p.waitForURL('**/spoed-elektricien/?gclid=TEST&utm_campaign=spoed_storingen'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
  assert(await p.$eval('input[name=hf_dienst][value=storing]', i => i.checked), 'spoed: storing vooraf gekozen');
  assert(await p.$eval('input[name=hf_st_spoed][value="Zo snel mogelijk"]', i => i.checked), 'spoed: zo snel mogelijk vooraf gekozen');
  await p.goto(BASE + '/offerte/'); await p.waitForSelector('#hf-stap1:not(.hf-verborgen)');
  assert(!(await p.$('input[name=hf_dienst]:checked')), 'zonder parameter niets vooraf gekozen');

  // 3) Perilex in menu (naast Laadpalen), mobiel menu en footer op alle pagina's
  const lijst = paginas(ROOT);
  assert(lijst.length > 20);
  for (const u of lijst) {
    const html = fs.readFileSync(path.join(ROOT, u.slice(1), u.endsWith('/') || u === '/' ? 'index.html' : ''), 'utf8');
    if (!html.includes('class="nav-links"')) continue;
    const nav = html.slice(html.indexOf('class="nav-links"'), html.indexOf('<button class="hamburger"', html.indexOf('class="nav-links"')));
    assert(/Laadpalen<\/a><\/li>\s*<li><a href="[^"]*blog\/perilex-aansluiten-kosten\/" id="nav-perilex"/.test(nav), 'Perilex naast Laadpalen: ' + u);
    assert(/<a href="[^"]*blog\/perilex-aansluiten-kosten\/" onclick="toggleMobileNav\(\)">Perilex en kookgroep<\/a>/.test(html), 'mobiel menu: ' + u);
    assert(/<h2 class="footer-kop">Diensten<\/h2>(<a [^>]*>Laadpalen<\/a>)?<a href="[^"]*blog\/perilex-aansluiten-kosten\/">Perilex en kookgroep<\/a>/.test(html), 'footer: ' + u);
    // Menu op de computer: knop Diensten met alle zes diensten, Blog als laatste vóór de offerteknop
    assert(/<button type="button" class="nav-dd-knop[^"]*" aria-expanded="false" aria-controls="navDiensten">Diensten<\/button>/.test(nav), 'Dienstenknop: ' + u);
    const ids = [...nav.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(x => x[1]);
    assert.deepStrictEqual(ids, ['Home', 'Laadpalen', 'Perilex en kookgroep', 'Videodeurbel', 'Meterkasten en elektra', 'Thuisbatterij', 'Alarm- en camerasystemen', 'Spoed', 'Over Ons', 'Contact', 'Blog', 'Offerte aanvragen'], 'menuvolgorde: ' + u);
    assert(/id="nav-perilex"[^>]*>Perilex en kookgroep<\/a><\/li>\s*<li><a href="[^"]*videodeurbel-installeren\/" id="nav-deurbel"/.test(nav), 'Videodeurbel naast Perilex: ' + u);
    const mob = html.slice(html.indexOf('id="mobileNav"'), html.indexOf('</div>', html.indexOf('id="mobileNav"')));
    assert.deepStrictEqual([...mob.matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(x => x[1]), ['Home', 'Laadpalen', 'Perilex en kookgroep', 'Videodeurbel', 'Meterkasten en elektra', 'Thuisbatterij', 'Alarm- en camerasystemen', 'Spoed', 'Over Ons', 'Contact', 'Blog', 'Offerte aanvragen'], 'mobiel menu: ' + u);
    assert(/Perilex en kookgroep<\/a><a href="[^"]*videodeurbel-installeren\/">Videodeurbel<\/a>/.test(html), 'footer videodeurbel: ' + u);
  }
  // Menulinks werken echt (relatieve paden) vanaf een diepe pagina
  await p.goto(BASE + '/laadpalen/peblar-home/');
  assert(await p.$eval('#nav-perilex', a => !a.offsetParent), 'dienstenlijst eerst dicht');
  await p.hover('.nav-dd-knop'); await p.click('#nav-perilex'); await p.waitForURL('**' + PERILEX);
  assert(await p.$eval('#nav-perilex', a => a.classList.contains('active')), 'Perilex actief op de Perilex-pagina');
  assert(await p.$eval('.nav-dd-knop', b => b.classList.contains('active')), 'Dienstenknop actief op een dienstpagina');
  await p.mouse.move(5, 500); await p.click('.nav-dd-knop');
  assert.strictEqual(await p.getAttribute('.nav-dd-knop', 'aria-expanded'), 'true', 'klikken opent de lijst');
  await p.keyboard.press('Escape');
  assert.strictEqual(await p.getAttribute('.nav-dd-knop', 'aria-expanded'), 'false', 'Escape sluit de lijst');
  await p.click('.nav-dd-knop'); await p.click('#nav-deurbel'); await p.waitForURL('**/videodeurbel-installeren/');
  assert(await p.$eval('#nav-deurbel', a => a.classList.contains('active')), 'Videodeurbel actief op de videodeurbelpagina');
  assert(!(await p.$eval('#nav-blog', a => a.classList.contains('active'))), 'Blog niet tegelijk actief');

  // 4) Interne links naar Perilex en meterkastofferte
  for (const [u, sel] of [['/meterkasten-en-elektra/', `a[href="../blog/perilex-aansluiten-kosten/#samenstellen"]`], ['/diensten/', `a[href="../blog/perilex-aansluiten-kosten/#samenstellen"]`], ['/diensten/', `a[href="../offerte/?dienst=meterkast"]`], ['/blog/laadpaal-1-fase-of-3-fase/', `main a[href="../perilex-aansluiten-kosten/#samenstellen"]`], ['/blog/laadpaal-load-balancing/', `main a[href="../perilex-aansluiten-kosten/"]`], ['/blog/laadpaal-installeren-kosten/', `main a[href="../../offerte/?dienst=meterkast"]`]]) {
    await p.goto(BASE + u); assert(await p.$(sel), u + ' mist ' + sel);
  }

  // 5) Menu breekt niet af op middelgrote schermen
  for (const w of [961, 1024, 1280]) {
    const c = await mk({ viewport: { width: w, height: 400 } }); const q = await c.newPage(); await q.goto(BASE + '/laadpalen/');
    const tops = await q.$$eval('.nav-links > li > a, .nav-dd-knop', l => l.map(a => Math.round((a.getBoundingClientRect().top + a.getBoundingClientRect().bottom) / 20)));
    assert(new Set(tops).size === 1, 'menu op één regel bij ' + w);
    assert(await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijscroll bij ' + w);
    await c.close();
  }

  // 6) Mobiel: knoppen bovenaan in beeld, vaste prijsknop op de Perilex-pagina
  const m = await mk({ ...devices['iPhone 13'] }); const mp = await m.newPage();
  await mp.goto(BASE + '/'); await mp.waitForTimeout(400);
  const knop = await mp.$eval('.hp4-btn-2', a => a.getBoundingClientRect().bottom);
  assert(knop < (await mp.evaluate(() => innerHeight)), 'beide knoppen direct in beeld op mobiel');
  assert(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijscroll mobiel');
  await mp.goto(BASE + PERILEX); await mp.waitForTimeout(400);
  const zichtbaar = () => mp.$eval('#kgSticky', e => e.classList.contains('zichtbaar'));
  assert(!(await zichtbaar()), 'niet bovenaan');
  await mp.evaluate(() => scrollTo(0, document.getElementById('kookgroep').offsetTop + 40)); await mp.waitForTimeout(300);
  assert(!(await zichtbaar()), 'niet als de berekening in beeld is');
  await mp.evaluate(() => scrollTo(0, document.body.scrollHeight)); await mp.waitForTimeout(400);
  assert(await zichtbaar(), 'wel verder op de pagina');
  await mp.click('#kgSticky a'); await mp.waitForTimeout(1000);
  assert(Math.abs(await mp.$eval('#samenstellen', h => h.getBoundingClientRect().top)) < 120, 'knop brengt bezoeker naar de berekening');
  const d = await mk({ viewport: { width: 1280, height: 800 } }); const dp = await d.newPage(); await dp.goto(BASE + PERILEX);
  assert.strictEqual(await dp.$eval('#kgSticky', e => getComputedStyle(e).display), 'none', 'geen vaste knop op desktop');

  assert(!errs.length, errs.join('\n'));
  await b.close(); console.log('\nAlle homepage- en navigatiescenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
