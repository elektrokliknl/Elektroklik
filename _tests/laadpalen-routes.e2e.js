// Run (met lokale server op 8765): node _tests/laadpalen-routes.e2e.js
// Laadpalenpagina: twee routes, keuzehulp (vier vragen, maximaal twee adviezen), antwoorden mee naar de configurator,
// mobiele weergave en de gewenste installatiedatum in het beheer.
const { chromium, devices } = require('playwright');
const assert = require('assert');
const BASE = 'http://127.0.0.1:8765';

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.message)));
  const p = await ctx.newPage();

  // 1) Twee routes direct onder de introductie
  await p.goto(BASE + '/laadpalen/'); await p.waitForSelector('#productGrid .pcard');
  const routes = await p.$$eval('#routes .route', l => l.map(a => [a.querySelector('h3').textContent, a.getAttribute('href')]));
  assert.deepStrictEqual(routes, [['Help mij kiezen', '#keuzehulp'], ['Zelf samenstellen', 'samenstellen/']]);
  const volgorde = await p.$$eval('main > section', l => l.map(s => s.id).filter(Boolean));
  assert.deepStrictEqual(volgorde.slice(0, 4), ['routes', 'keuzehulp', 'laadpalen', 'installaties'], volgorde.join(','));
  assert(/€\s1\.475/.test(await p.textContent('#routes')), 'vanafprijs ingevuld (Peblar Home)');
  assert.deepStrictEqual(await p.$$eval('#productGrid .pcard', l => l.map(c => c.getAttribute('data-product'))), ['easee-max', 'zaptec', 'peblar-home', 'peblar-business'], 'geen Easee Charge Up meer');
  assert(!(await p.content()).includes('Charge Up'), 'nergens meer Charge Up op de laadpalenpagina');
  assert.deepStrictEqual(await p.$$eval('.hero-ctas a', l => l.map(a => [a.textContent, a.getAttribute('href')])), [['Bereken mijn prijs', 'samenstellen/'], ['Help mij kiezen', '#keuzehulp']]);
  assert.strictEqual(await p.$$eval('#installaties figure.inst img', l => l.length), 3);
  assert.deepStrictEqual(await p.$$eval('#offerte-aanvraag .cta-actions a', l => l.map(a => a.getAttribute('href'))), ['samenstellen/', '#keuzehulp', 'tel:+31850600572']);
  // Oude links naar de Charge Up: pagina stuurt door naar de Charge Max, configurator begint bij de laadpaalkeuze
  const oud = await ctx.newPage(); await oud.goto(BASE + '/laadpalen/easee-charge-up/'); await oud.waitForURL('**/laadpalen/easee-charge-max/');
  await oud.goto(BASE + '/laadpalen/samenstellen/?laadpaal=easee-up'); await oud.waitForSelector('input[name=product]');
  assert(!(await oud.$('input[name=product][value="easee-up"]')) && (await oud.$$('input[name=product]')).length === 4, 'alleen de vier laadpalen');
  await oud.close();
  console.log('routes ok');

  // 2) Keuzehulp: vier vragen, eerst alles beantwoorden
  await p.click('#routes .route-hulp'); await p.waitForTimeout(400);
  assert.deepStrictEqual(await p.$$eval('#helperForm fieldset legend', l => l.map(x => x.textContent)), [
    'Wilt u de laadkosten laten vergoeden door uw werkgever of eigen bedrijf?', 'Wilt u een vaste laadkabel aan de laadpaal?', 'Wat vindt u het belangrijkst?', 'Heeft u zonnepanelen?']);
  await p.click('#helperForm button[type=submit]'); assert(await p.isVisible('#helperForm .field-error'));
  const kies = async (n, v) => p.click(`#helperForm input[name=${n}][value=${v}] + span`);
  await kies('zakelijk', 'ja'); await kies('kabel', 'los'); await kies('prioriteit', 'design'); await kies('zonnepanelen', 'ja');
  await p.click('#helperForm button[type=submit]'); await p.waitForSelector('.advies-kaart');
  const adv = await p.$$eval('.advies-kaart', l => l.map(k => [k.querySelector('.advies-label').textContent, k.querySelector('h4').textContent, k.querySelector('a.btn').getAttribute('href')]));
  assert.strictEqual(adv.length, 2);
  assert.deepStrictEqual(adv.map(a => a[1]), ['Zaptec Go 2', 'Easee Charge Max'], 'zakelijk + losse kabel: alleen MID-laadpalen zonder vaste kabel');
  assert.strictEqual(adv[0][0], 'Ons advies');
  assert(adv[0][2].endsWith('samenstellen/?laadpaal=zaptec&zakelijk=ja&zon=ja'), adv[0][2]);
  const tekst = await p.textContent('#helperResult');
  assert(tekst.includes('MID-gecertificeerde meter') && /€\s1\.650/.test(tekst) && tekst.includes('zonne-energie'), tekst);
  assert(await p.$('#productGrid .pcard.is-advies[data-product="zaptec"]'), 'advies gemarkeerd in het overzicht');
  const dl = await p.evaluate(() => window.dataLayer.filter(x => x && x.event === 'keuzehulp_advies').map(x => x.aanbevolen || (x[2] || {}).aanbevolen));
  assert(dl.includes('zaptec'), 'meting keuzehulp_advies');
  console.log('keuzehulp ok');

  // 3) Antwoorden gaan mee naar de configurator (en blijven aanpasbaar)
  await p.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await p.click('.advies-kaart.is-best a.btn'); await p.waitForSelector('#q-meterkast');
  const k = (q, v) => p.click(`#q-${q} input[value="${v}"] + span`);
  await k('meterkast', 'geschikt'); await p.click('#btnNext'); await p.waitForSelector('#q-locatie');
  await k('locatie', 'buitenmuur'); await k('afstand', '0-5'); await k('kruipruimte', 'ja'); await k('graafwerk', 'nee'); await p.click('#btnNext');
  await p.waitForSelector('#q-zakelijk');
  assert(await p.isChecked('#q-zakelijk input[value="ja"]') && await p.isChecked('#q-zonnepanelen input[value="ja"]'), 'zakelijk en zonnepanelen voorgevuld');
  assert(!(await p.isChecked('#q-fase input[value="1"]')) && !(await p.isChecked('#q-fase input[value="3"]')), 'fase blijft open');
  console.log('doorgeven ok');

  // 4) Mobiel: geen horizontaal scrollen, routes onder elkaar
  const m = await b.newContext({ ...devices['iPhone 13'] });
  await m.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
  const mp = await m.newPage(); mp.on('pageerror', e => errs.push(e.message));
  await mp.goto(BASE + '/laadpalen/'); await mp.waitForSelector('#productGrid .pcard');
  assert(await mp.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'geen horizontale scroll');
  const [r1, r2] = await mp.$$eval('#routes .route', l => l.map(a => a.getBoundingClientRect().top));
  assert(r2 > r1 + 100, 'routes onder elkaar op mobiel');
  await m.close();
  console.log('mobiel ok');

  // 5) Beheer: gewenste installatie zichtbaar in overzicht en details
  const REF = 'EK-261201-TST99';
  const tech = { ref: REF, route: 'standaard', staat: { product: 'zaptec', meterkast: 'geschikt' }, totaal: 1650, regels: [], intern: [], versie: 'x', klant: { naam: 'Mo Ment', email: 'mo@voorbeeld.nl', telefoon: '0612345678', adres: 'Weg 1, 3811 AB Amersfoort', moment: 'Binnen 1 maand' } };
  const q = v => '"' + String(v).replace(/"/g, '""') + '"';
  const CSV = ['Aanvraagnummer,Naam,email,Gewenste installatie,Configuratie (technisch),Created At', [REF, 'Mo Ment', 'mo@voorbeeld.nl', 'Binnen 1 maand', JSON.stringify(tech), '2026-12-01 10:00'].map(q).join(',')].join('\n');
  const beh = await ctx.newPage(); await beh.goto(BASE + '/beheer/'); await beh.waitForSelector('#regLijst');
  await beh.setInputFiles('#regCsv', { name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  await beh.waitForSelector(`[data-open="${REF}"]`);
  assert((await beh.textContent(`#regLijst tr:has([data-open="${REF}"])`)).includes('Installatie: binnen 1 maand'));
  await beh.click(`[data-open="${REF}"]`); assert((await beh.textContent('#regDetail')).includes('Gewenste installatie'));
  console.log('beheer ok');

  assert(!errs.length, errs.join('\n'));
  await b.close(); console.log('\nAlle routes- en keuzehulpscenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
