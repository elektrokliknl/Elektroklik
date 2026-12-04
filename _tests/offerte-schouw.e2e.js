// Run (met lokale server op 8765): node _tests/offerte-schouw.e2e.js
// Schouw in de offerte: per offerte aan te zetten in beheer, klant kiest met een vinkje voor akkoord (aanbetaling-Tikkie)
// of eerst een schouw (schouw-Tikkie uit de instellingen). Na een betaalde schouw wordt € 70 verrekend met het bedrag na de installatie.
const { chromium, devices } = require('playwright');
const assert = require('assert');
const BASE = 'http://127.0.0.1:8765';
const TIKKIE = 'https://tikkie.me/pay/ElektroKlik/aanbetaling';
const SCHOUW = 'https://tikkie.me/pay/ElektroKlik/schouw70';
const AANVRAAG = { ref: 'EK-261204-SCHW1', datum: '2026-12-04 10:00', naam: 'Sanne Schouw', email: 'sanne@voorbeeld.nl', telefoon: '06 11112222', adres: 'Kijkweg 7, 3811 AB Amersfoort', status: 'Nieuw', notities: '', velden: {},
  tech: { ref: 'EK-261204-SCHW1', route: 'standaard', totaal: 2184, staat: { product: 'zaptec', locatie: 'paal', graafwerk: 'ja', graafMeters: 5 },
    regels: [{ label: 'Zaptec Go 2 inclusief standaardinstallatie en load balancing', bedrag: 1650 }, { label: 'Montagepaal inclusief plaatsing', bedrag: 359 }, { label: 'Graafwerk (5 meter × € 35)', bedrag: 175 }] } };

(async () => {
  const b = await chromium.launch(); const errs = []; const posts = []; const repo = {};
  const route = async r => {
    const u = r.request().url(), m = r.request().method();
    if (u.includes('formspree')) { posts.push(r.request().postDataBuffer().toString('utf8')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    if (u.startsWith('https://api.github.com/repos/elektrokliknl/Elektroklik/contents/')) {
      const pad = decodeURIComponent(new URL(u).pathname.split('/contents/')[1]);
      if (m === 'GET') return repo[pad] ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'sha' }) }) : r.fulfill({ status: 404, body: '{}' });
      const body = JSON.parse(r.request().postData());
      if (m === 'PUT') { repo[pad] = Buffer.from(body.content, 'base64').toString('utf8'); return r.fulfill({ status: 201, body: '{}' }); }
      if (m === 'DELETE') { delete repo[pad]; return r.fulfill({ status: 200, body: '{}' }); }
    }
    const lok = u.match(/^http:\/\/127\.0\.0\.1:8765\/(uw-offerte\/o\/[a-z0-9]+\.json)/);
    if (lok) return repo[lok[1]] ? r.fulfill({ status: 200, contentType: 'application/json', body: repo[lok[1]] }) : r.fulfill({ status: 404, body: 'Not found' });
    return u.startsWith(BASE) ? r.continue() : r.abort();
  };
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', route);
  ctx.on('page', p => p.on('pageerror', e => errs.push(e.message)));
  const dialogen = [];
  ctx.on('dialog', d => { dialogen.push(d.message()); return d.type() === 'prompt' ? d.accept('github_pat_TEST') : d.accept(); });
  const online = async p => { await p.evaluate(() => { const e = document.getElementById('offOnline'); if (e) e.id = 'oud'; }); await p.click('#offLink'); await p.waitForSelector('#offOnline .banner.ok', { timeout: 15000 }); };

  // 1) Instellingen: prijs en Tikkie-link voor de schouw
  const beh = await ctx.newPage();
  await beh.goto(BASE + '/beheer/');
  await beh.evaluate(a => localStorage.setItem('ek_register_v1', JSON.stringify({ items: { [a.ref]: a } })), AANVRAAG);
  await beh.reload(); await beh.click('[data-tab=offertes]');
  await beh.click('#offInstOpen');
  assert.strictEqual(await beh.inputValue('[data-offinst="schouwPrijs"]'), '70');
  await beh.fill('[data-offinst="schouwlink"]', SCHOUW);
  await beh.click('#offInstOpen');

  // 2) Offerte met schouw: vinkje per offerte, standaard uit
  await beh.selectOption('#offVanAanvraag', AANVRAAG.ref);
  assert(!(await beh.isChecked('[data-off="schouw"]')), 'schouw standaard uit');
  assert(!(await beh.isVisible('#offSchouwBetaald')), '"schouw betaald" pas zichtbaar met schouw');
  assert((await beh.textContent('#offEditor')).includes('Schouw aanbieden (€ 70,00)'));
  await beh.check('[data-off="schouw"]');
  assert(await beh.isVisible('#offSchouwBetaald'));
  await beh.fill('[data-off="betaallink"]', TIKKIE);
  await online(beh);
  const b1 = await beh.inputValue('#offB1');
  assert(b1.includes('Via dezelfde link kunt u ook een schouw aanvragen voor € 70,00. Dit bedrag wordt verrekend met de offerte als u daarna akkoord gaat.'), b1);
  const link = b1.match(/http\S+uw-offerte\/#\S+/)[0];
  assert(!/schouw70|aanbetaling/.test(Object.values(repo)[0]), 'betaallinks staan versleuteld in het bestand');
  console.log('beheer ok');

  // 3) Klant: vinkje voor de schouw, wederzijds uitsluitend met akkoord
  const k = await ctx.newPage();
  await k.goto(link); await k.waitForSelector('#offerte:not([hidden])');
  assert(await k.isVisible('#schouwKeuze'));
  assert.strictEqual(await k.textContent('#schouwTekst'), 'Ik wil eerst een schouw laten inplannen (€ 70,00). Dit bedrag wordt verrekend met de offerte als u daarna akkoord gaat.');
  assert((await k.textContent('#oAfspraken')).includes('Dan kunt u hieronder een schouw aanvragen voor € 70,00.'));
  assert(!(await k.$eval('#offerte', el => el.innerHTML)).includes(SCHOUW), 'schouwlink niet zichtbaar voor de keuze');
  await k.click('#akkoordKnop');
  assert((await k.textContent('#akkoordFout')).includes('of dat u eerst een schouw wilt laten inplannen'));
  await k.check('#akkoord'); await k.check('#schouw');
  assert(!(await k.isChecked('#akkoord')), 'schouw zet akkoord uit');
  assert.strictEqual((await k.textContent('#akkoordKnop')).trim(), 'Schouw aanvragen');
  assert((await k.textContent('#akkoordGerust')).includes('om een afspraak in te plannen'));
  await k.fill('#opmerking', 'Liefst op vrijdag');
  await k.click('#akkoordKnop'); await k.waitForSelector('#schouwKaart:not([hidden])');
  const post = posts[posts.length - 1];
  for (const t of ['Schouw aangevraagd – offerte OF-', 'Sanne Schouw', 'Eerst een schouw (€ 70,00)', 'Liefst op vrijdag', '06 11112222', 'betaallink getoond aan de klant']) assert(post.includes(t), 'mist in schouwmail: ' + t);
  assert.strictEqual(await k.getAttribute('#schouwKnop', 'href'), SCHOUW);
  assert.strictEqual((await k.textContent('#schouwKnop')).trim(), 'Schouw van € 70,00 betalen');
  assert((await k.textContent('#schouwMelding')).includes('Bedankt voor uw aanvraag. U kunt de schouw van € 70,00 direct voldoen met iDEAL. Na ontvangst nemen wij contact met u op om een afspraak in te plannen.'));
  assert(await k.isVisible('#akkoordKaart') && !(await k.isVisible('#schouwKeuze')), 'akkoord blijft mogelijk, schouw niet nogmaals');
  assert.strictEqual((await k.textContent('#akkoordKnop')).trim(), 'Akkoord geven');
  await k.reload(); await k.waitForSelector('#schouwKaart:not([hidden])');
  assert((await k.textContent('#statusMelding')).includes('U heeft een schouw aangevraagd'));
  console.log('schouw aanvragen ok');

  // 4) Daarna alsnog akkoord: aanbetaling-Tikkie
  await k.check('#akkoord'); await k.click('#akkoordKnop'); await k.waitForSelector('#betaalKaart:not([hidden])');
  assert(posts[posts.length - 1].includes('Akkoord op offerte OF-'));
  assert.strictEqual(await k.getAttribute('#betaalKnop', 'href'), TIKKIE);
  assert(!(await k.isVisible('#schouwKaart')));
  console.log('akkoord na schouw ok');

  // 5) Schouw betaald → nieuwe versie met verrekening (€ 1.528,80 − € 70 = € 1.458,80)
  await beh.check('[data-off="schouwBetaald"]');
  assert((await beh.textContent('#offTotalen')).includes('1.458,80'));
  await online(beh);
  const b3 = await beh.inputValue('#offB3');
  assert(b3.includes('Na de installatie: € 1.458,80 (na verrekening van de betaalde schouw van € 70,00)'), b3);
  assert(!(await beh.inputValue('#offB1')).includes('schouw'), 'geen schouwaanbod meer in het bericht');
  const k2 = await ctx.newPage(); await k2.goto(link); await k2.waitForSelector('#offerte:not([hidden])');
  assert((await k2.textContent('#oSub')).includes('versie 2'));
  assert(!(await k2.isVisible('#schouwKeuze')), 'geen schouwkeuze meer');
  const t2 = await k2.textContent('#offerte');
  assert(t2.includes('Na de installatie, na verrekening van de schouw') && t2.includes('€ 1.458,80'), 'verrekening zichtbaar');
  assert(t2.includes('De schouw van € 70,00 die u heeft betaald, verrekenen wij met het bedrag na de installatie.'));
  console.log('verrekening ok');

  // 6) Zonder aanbetaling (zoals Perilex) en zonder schouwlink: betaalverzoek
  await beh.click('[data-offsluit]');
  await beh.click('#offInstOpen'); await beh.fill('[data-offinst="schouwlink"]', ''); await beh.click('#offInstOpen');
  await beh.click('#offNieuw');
  await beh.fill('[data-off="klant.naam"]', 'Piet Perilex');
  await beh.fill('[data-offregel="0"][data-k="omschrijving"]', 'Kookgroep met Perilex-aansluiting'); await beh.fill('[data-offregel="0"][data-k="bedrag"]', '395');
  await beh.fill('[data-off="aanbetalingPercentage"]', '0');
  await beh.check('[data-off="schouw"]');
  const n = dialogen.length; await online(beh);
  assert(dialogen.slice(n).some(x => x.includes('nog geen Tikkie-link voor de schouw')), 'waarschuwing zonder schouwlink');
  const link3 = (await beh.inputValue('#offB1')).match(/http\S+uw-offerte\/#\S+/)[0];
  const m = await b.newPage({ ...devices['iPhone 13'] }); await m.route('**/*', route); m.on('pageerror', e => errs.push(e.message));
  await m.goto(link3); await m.waitForSelector('#offerte:not([hidden])');
  assert((await m.textContent('#oAfspraken')).includes('U betaalt het volledige bedrag na de installatie.'));
  await m.check('#schouw'); await m.click('#akkoordKnop'); await m.waitForSelector('#schouwKaart:not([hidden])');
  assert((await m.textContent('#schouwMelding')).includes('U ontvangt van ons een betaalverzoek voor de schouw van € 70,00.'));
  assert(!(await m.isVisible('#schouwKnop')));
  assert(posts[posts.length - 1].includes('geen betaallink: stuur de klant een betaalverzoek'));
  assert(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'geen horizontaal scrollen op mobiel');
  await m.screenshot({ path: require('path').join(__dirname, 'screenshots/klant-offerte-schouw-mobiel.png'), fullPage: true });
  await m.close();
  console.log('zonder aanbetaling ok');

  assert(!errs.length, errs.join('\n'));
  await b.close(); console.log('\nAlle schouwscenario’s geslaagd');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
