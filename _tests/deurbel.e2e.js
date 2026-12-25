// Run (met lokale server op 8765): node _tests/deurbel.e2e.js
// Videodeurbel- en beltrafoconfigurator op /blog/video-deurbel-installeren/: alle vijf routes, vervolgvragen,
// prijzen, foto's, versturen en verwerking in het beheer.
const { chromium, devices } = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const BASE = 'http://127.0.0.1:8765';
const URL_ = BASE + '/blog/video-deurbel-installeren/';
const FOTO = n => ({ name: n + '.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '../favicon-96.png')) });
const BEDRADING = 'Omdat er nieuwe bedrading moet worden aangelegd, ontvangt u een vrijblijvende offerte op maat.';
const GONG = 'Tijdens de installatie controleert onze monteur of uw bestaande binnenbel (gong) gebruikt kan blijven worden.';

async function nieuw(b, opts) {
  const ctx = await b.newContext(opts); const p = await ctx.newPage(); const st = { errs: [], posts: [] };
  p.on('pageerror', e => st.errs.push(e.message));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('formspree')) { st.posts.push(r.request().postDataBuffer().toString('utf8')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    return u.startsWith(BASE) ? r.continue() : r.abort(); });
  await p.goto(URL_); await p.waitForSelector('#kg-stap .kg-titel');
  await p.evaluate(() => document.querySelectorAll('.ek-cb').forEach(e => e.remove()));
  return { ctx, p, st };
}
const kies = (p, naam, waarde) => p.click(`#deurbel input[name="${naam}"][value="${waarde}"] + span`);
const prijs = p => p.textContent('#kg-prijs');
const volgende = p => p.click('#kg-volgende');
const vorige = p => p.click('#kg-vorige');
const titel = async p => (await p.textContent('#kg-stap .kg-titel')).trim();
const telling = p => p.textContent('.kg-telling');
const vragen = p => p.$$eval('#kg-stap fieldset legend', l => l.map(x => x.textContent.trim()));
const pillen = (p, naam) => p.$$eval(`#deurbel input[name="${naam}"] + span`, l => l.map(x => x.textContent.trim()));
const fotovelden = p => p.$$eval('#kg-stap .kg-upload > .kg-label', l => l.map(x => x.textContent.trim()));
const geenBedrag = async (p, waar) => { for (const sel of ['#kg-prijs', '#kg-opbouw', '#kg-stap']) { const t = await p.textContent(sel); assert(!/€\s?\d/.test(t), waar + ': bedrag zichtbaar in ' + sel + ': ' + t.slice(0, 200)); } };
async function gegevens(p) {
  for (const [k, v] of Object.entries({ voornaam: 'Test', achternaam: 'Klant', email: 'test@voorbeeld.nl', telefoon: '06 12345678', postcode: '3811 AB', huisnummer: '12' })) await p.fill('#kg-' + k, v);
  await p.check('#kg-akkoord');
}
const veld = (post, naam) => { const m = post.match(new RegExp('name="' + naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, '.') + '"\\r\\n\\r\\n([^\\r]*)')); return m ? m[1] : null; };
const config = post => JSON.parse(veld(post, 'Configuratie (deurbel)'));
async function verstuur(p, st) {
  assert.strictEqual((await p.textContent('#kg-volgende')).trim(), 'Vrijblijvende offerte aanvragen');
  await gegevens(p); await volgende(p); await p.waitForSelector('.kg-klaar'); return st.posts[st.posts.length - 1];
}

(async () => {
  const b = await chromium.launch();
  let csvPost = null;

  // 0) Pagina: geen productadvies of oude prijzen meer, configurator aanwezig
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    const art = await p.evaluate(() => { const a = document.querySelector('.artikel').cloneNode(true); a.querySelector('#deurbel').remove(); return a.textContent.toLowerCase(); });
    for (const w of ['eufy', 'ring', 'nest', 'adviseren', 'aanbevolen', 'raden wij', 'beste keuze', '€60', '€80', '€120']) assert(!art.includes(w), 'pagina bevat nog: ' + w);
    assert(!(await p.$('.prijs-tabel')), 'oude prijstabel weg');
    assert.strictEqual((await p.$$('#deurbel .db-kaart')).length, 5, 'vijf keuzekaarten');
    assert.strictEqual((await p.$$('#deurbel .db-kaart .db-ikoon')).length, 5, 'met iconen');
    assert.strictEqual((await p.$$('#deurbel .db-kaart .kg-kd')).length, 0, 'zonder omschrijving');
    assert(await p.$eval('#db-gong', e => e.hidden), 'gongtekst pas na een keuze');
    assert(await p.$eval('#nav-deurbel', a => a.classList.contains('active')), 'Videodeurbel actief in het menu');
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('pagina ok');
  }

  // 1) Route 1 – alleen een videodeurbel
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await volgende(p); assert(await p.isVisible('#kgf-werk'), 'eerst een keuze maken');
    await kies(p, 'werk', 'deurbel'); assert(!(await p.$eval('#db-gong', e => e.hidden)));
    assert((await p.textContent('#db-gong')).includes(GONG));
    assert((await telling(p)).includes('Stap 1 van 6'));
    await volgende(p); assert.strictEqual(await titel(p), 'Heeft u de videodeurbel al?');
    assert.deepStrictEqual(await pillen(p, 'merk'), ['eufy', 'Ring', 'Google Nest', 'Ander merk', 'Nog niet bekend']);
    await volgende(p); assert(await p.isVisible('#kgf-heeftDeurbel'), 'verplicht');
    await kies(p, 'heeftDeurbel', 'ja'); await kies(p, 'merk', 'anders');
    await p.fill('#db-merkAnders', 'Aqara'); await p.fill('#db-model', 'G4');
    await volgende(p); assert.strictEqual(await titel(p), 'Hoe wilt u de videodeurbel laten aansluiten?');
    await kies(p, 'aansluiting', 'bestaand'); assert(!(await p.$('#kgq-afstand')), 'geen afstandsvraag bij bestaande bedrading');
    await kies(p, 'aansluiting', 'nieuw'); assert(await p.$('#kgq-afstand'), 'afstandsvraag bij nieuwe bedrading');
    assert.deepStrictEqual(await pillen(p, 'afstand'), ['Tot 3 meter', '3 tot 5 meter', '5 tot 10 meter', 'Meer dan 10 meter', 'Weet ik niet']);
    assert((await p.textContent('#kg-stap')).includes(BEDRADING)); assert.strictEqual(await prijs(p), 'Offerte op maat'); await geenBedrag(p, 'route 1 nieuw');
    await kies(p, 'aansluiting', 'accu'); assert((await telling(p)).includes('van 5'), 'geen voltagestap bij accu');
    await kies(p, 'aansluiting', 'bestaand'); assert((await telling(p)).includes('van 6'));
    await volgende(p); assert.strictEqual(await titel(p), 'Uw beltrafo');
    assert.deepStrictEqual(await pillen(p, 'voltage'), ['15 tot en met 24 volt', 'Minder dan 15 volt (bijvoorbeeld 8 of 12 volt)', 'Meer dan 24 volt', 'Ik heb geen beltrafo', 'Weet ik niet']);
    assert((await p.textContent('#kg-stap')).includes('Het voltage staat meestal vermeld op de beltrafo in uw meterkast.'));
    assert(await p.$eval('.db-voorbeeld img', i => i.complete && i.naturalWidth > 0), 'voorbeeldafbeelding geladen');
    await kies(p, 'voltage', '15-24'); assert.strictEqual(await prijs(p), 'Offerte op maat', 'nog geen tarief: offerte op maat');
    await kies(p, 'voltage', 'lager'); assert.strictEqual(await prijs(p), '€ 130'); assert((await p.textContent('#kg-stap')).includes('Bij minder dan 15 volt rekenen wij met een nieuwe beltrafo'));
    await kies(p, 'voltage', 'onbekend'); assert.strictEqual(await prijs(p), 'Offerte op maat');
    await volgende(p); assert.strictEqual(await titel(p), 'Foto’s van uw situatie');
    assert.deepStrictEqual(await fotovelden(p), ['Foto van de plek bij de voordeur (optioneel)', 'Foto van de beltrafo met leesbare gegevens (verplicht)']);
    assert(!(await p.$('#kg-stap input[type=file][capture]')), 'klant kan kiezen: camera of bestaande foto');
    await volgende(p); assert(await p.isVisible('#kgf-foto-beltrafo'), 'beltrafofoto verplicht bij onbekend voltage'); assert.strictEqual(await titel(p), 'Foto’s van uw situatie');
    await p.check('#db-nietvindbaar'); assert((await fotovelden(p))[1].includes('(optioneel)'), 'niet vindbaar: niet meer verplicht');
    await volgende(p); assert.strictEqual(await titel(p), 'Uw gegevens');
    await vorige(p); await p.uncheck('#db-nietvindbaar');
    await p.setInputFiles('#kgu-beltrafo', FOTO('trafo')); await p.waitForSelector('.kg-fotos li');
    await volgende(p); assert.strictEqual(await titel(p), 'Uw gegevens');
    const ov = await p.textContent('.kg-overzicht');
    for (const x of ['Ander merk: Aqara', 'G4', 'Op de bestaande bedrading', 'Weet ik niet', 'Offerte op maat', 'Foto van de beltrafo']) assert(ov.includes(x), 'overzicht mist ' + x);
    assert(!ov.includes('Afstand'), 'afstand van eerdere keuze is verdwenen');
    const post = await verstuur(p, st);
    assert(/Offerteaanvraag videodeurbel – Test Klant – VD-\d{6}-[A-Z0-9]{5}/.test(veld(post, '_subject')));
    assert.strictEqual(veld(post, 'Prijsindicatie incl. btw'), 'Offerte op maat');
    assert.strictEqual(veld(post, 'Merk videodeurbel'), 'Ander merk: Aqara');
    const cfg = config(post); assert.strictEqual(cfg.soort, 'deurbel'); assert.strictEqual(cfg.staat.voltage, 'onbekend'); assert.strictEqual(cfg.staat.afstand, null); assert.deepStrictEqual(cfg.fotos, ['beltrafo']);
    assert(/filename="VD-[^"]*-beltrafo-/.test(post), 'foto meegestuurd');
    assert((await p.textContent('.kg-klaar')).includes('Bedankt voor uw aanvraag'));
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 1 ok');
  }

  // 2) Route 2 – videodeurbel én beltrafo (mobiel), met wisselen tussen bestaande en nieuwe bedrading
  { const { ctx, p, st } = await nieuw(b, { ...devices['iPhone 13'] });
    // eerst route 1 met een voltage, daarna van route wisselen: dat voltage mag niet meer meetellen
    await kies(p, 'werk', 'deurbel'); await volgende(p); await kies(p, 'heeftDeurbel', 'nee'); await kies(p, 'merk', 'eufy'); await volgende(p);
    await kies(p, 'aansluiting', 'bestaand'); await volgende(p); await kies(p, 'voltage', 'hoger');
    await vorige(p); await vorige(p); await vorige(p); assert.strictEqual(await titel(p), 'Wat wilt u laten uitvoeren?'); await kies(p, 'werk', 'deurbelTrafo');
    assert((await telling(p)).includes('Stap 1 van 5'));
    await volgende(p); assert.strictEqual(await p.$eval('input[name=merk][value=eufy]', i => i.checked), true, 'merk blijft bewaard');
    await volgende(p); assert.strictEqual(await titel(p), 'Is er al deurbeldrading aanwezig bij de voordeur?');
    await kies(p, 'bedrading', 'ja'); assert.strictEqual(await prijs(p), '€ 130');
    await kies(p, 'bedrading', 'nee'); assert.strictEqual(await prijs(p), 'Offerte op maat'); await geenBedrag(p, 'route 2 nee');
    assert.strictEqual(await p.textContent('#kg-prijslabel'), 'Nieuwe bedrading nodig');
    await kies(p, 'afstand', '10+'); await volgende(p);
    assert.deepStrictEqual(await fotovelden(p), ['Foto van de plek bij de voordeur (optioneel)', 'Overzichtsfoto van de meterkast (optioneel)', 'Foto van de bestaande beltrafo, indien aanwezig (optioneel)', 'Foto’s van de mogelijke kabelroute (optioneel)']);
    assert((await p.textContent('#dbu-kabelroute-blok')).includes('Maak indien mogelijk enkele foto’s van de route tussen de meterkast en de voordeur'));
    await p.setInputFiles('#kgu-kabelroute', [FOTO('r1'), FOTO('r2'), FOTO('r3'), FOTO('r4')]); await p.waitForFunction(() => document.querySelectorAll('#dbu-kabelroute-blok .kg-fotos li').length === 4);
    await volgende(p); assert.strictEqual(await titel(p), 'Uw gegevens'); await geenBedrag(p, 'route 2 gegevens met nieuwe bedrading');
    assert((await p.textContent('.kg-overzicht')).includes(BEDRADING));
    // terug naar bestaande bedrading: prijs komt terug, kabelroutefoto's gaan niet mee
    await vorige(p); await vorige(p); assert.strictEqual(await titel(p), 'Is er al deurbeldrading aanwezig bij de voordeur?'); assert(await p.$eval('input[name=afstand][value="10+"]', i => i.checked), 'afstand bewaard bij teruggaan'); await kies(p, 'bedrading', 'ja'); assert.strictEqual(await prijs(p), '€ 130');
    assert(!(await p.$('#kgq-afstand')), 'afstandsvraag weg');
    await volgende(p); assert(!(await fotovelden(p)).some(x => /kabelroute/.test(x)), 'geen kabelroute bij bestaande bedrading');
    await volgende(p); const ov = await p.textContent('.kg-overzicht');
    assert(ov.includes('€ 130') && ov.includes('Videodeurbel installeren en beltrafo vervangen, inclusief beltrafo') && !ov.includes('Afstand') && !ov.includes('Voltage'));
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijscroll op mobiel');
    const post = await verstuur(p, st);
    assert.strictEqual(veld(post, 'Prijsindicatie incl. btw'), '€ 130');
    const cfg = config(post); assert.strictEqual(cfg.staat.afstand, null); assert.strictEqual(cfg.staat.voltage, null); assert.strictEqual(cfg.staat.aansluiting, null);
    assert.deepStrictEqual(cfg.prijs, { modus: 'vast', reden: null, min: 130, max: 130 });
    assert(!/filename="[^"]*kabelroute/.test(post), 'kabelroutefoto’s niet meegestuurd');
    csvPost = post;
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 2 ok');
  }

  // 3) Route 3 – alleen een beltrafo
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await kies(p, 'werk', 'trafo'); await volgende(p); assert.strictEqual(await titel(p), 'Is er momenteel een beltrafo aanwezig?');
    assert.deepStrictEqual(await vragen(p), ['Is er momenteel een beltrafo aanwezig?', 'Voor welke deurbel is de beltrafo bedoeld?']);
    assert.deepStrictEqual(await pillen(p, 'merk'), ['eufy', 'Ring', 'Google Nest', 'Traditionele deurbel', 'Ander merk', 'Weet ik niet']);
    await kies(p, 'trafoAanwezig', 'vervangen'); assert(!(await p.$('#kgq-bedrading')));
    await kies(p, 'trafoAanwezig', 'nieuw'); assert(await p.$('#kgq-bedrading'), 'bedradingsvraag bij een nieuwe beltrafo');
    await kies(p, 'bedrading', 'nee'); assert(await p.$('#kgq-afstand')); assert.strictEqual(await prijs(p), 'Offerte op maat'); await geenBedrag(p, 'route 3 nee');
    await kies(p, 'afstand', 'onbekend'); await kies(p, 'merk', 'traditioneel');
    await volgende(p);
    assert.deepStrictEqual(await fotovelden(p), ['Overzichtsfoto van de meterkast (optioneel)', 'Foto van de voordeur (optioneel)', 'Foto’s van de mogelijke kabelroute (optioneel)']);
    await volgende(p); const ov = await p.textContent('.kg-overzicht');
    assert(!ov.includes('Videodeurbel al in huis'), 'geen vragen over aanschaf van de videodeurbel');
    assert(ov.includes('Traditionele deurbel') && ov.includes(BEDRADING));
    const post = await verstuur(p, st); assert.strictEqual(veld(post, 'Beltrafo bedoeld voor'), 'Traditionele deurbel'); assert.strictEqual(veld(post, 'Let op'), BEDRADING);
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 3 ok');
  }

  // 4) Route 4 – bestaande videodeurbel laten controleren
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await kies(p, 'werk', 'controle'); await volgende(p); assert.strictEqual(await titel(p), 'Wat is het probleem?');
    await kies(p, 'probleem', 'anders'); await p.fill('#db-probleemAnders', 'App geeft melding');
    await volgende(p); assert.strictEqual(await titel(p), 'Welke videodeurbel heeft u?');
    await kies(p, 'merk', 'ring'); await kies(p, 'aangesloten', 'bedraad'); assert(!(await p.$('#kgq-voltage')), 'geen voltagevraag zonder voedingsprobleem');
    await vorige(p); await kies(p, 'probleem', 'stroom'); await volgende(p);
    assert(await p.$('#kgq-voltage'), 'voltagevraag bij voedingsprobleem en bedraad');
    assert(!(await pillen(p, 'voltage')).includes('Ik heb geen beltrafo'));
    await kies(p, 'aangesloten', 'accu'); assert(!(await p.$('#kgq-voltage'))); await kies(p, 'aangesloten', 'bedraad');
    await kies(p, 'voltage', 'onbekend'); await volgende(p);
    assert.deepStrictEqual(await fotovelden(p), ['Foto van de videodeurbel (optioneel)', 'Foto van de beltrafo met leesbare gegevens (verplicht)', 'Eventueel een screenshot van de foutmelding (optioneel)']);
    await p.setInputFiles('#kgu-beltrafo', FOTO('t')); await p.waitForSelector('.kg-fotos li'); await volgende(p);
    assert.strictEqual(await prijs(p), 'Offerte op maat');
    const post = await verstuur(p, st); assert.strictEqual(veld(post, 'Probleem'), 'De videodeurbel krijgt geen stroom'); assert.strictEqual(veld(post, 'Merk videodeurbel'), 'Ring');
    assert(!config(post).staat.probleemAnders, 'oude toelichting bij "anders" telt niet mee');
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 4 ok');
  }

  // 5) Route 5 – ik weet niet precies wat er nodig is
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await kies(p, 'werk', 'weetniet'); assert((await telling(p)).includes('van 4'));
    await volgende(p); assert.strictEqual(await titel(p), 'Wat is uw huidige situatie?');
    await kies(p, 'situatie', 'geen'); await p.fill('#db-toelichting', 'Graag een deurbel met camera');
    await volgende(p); assert.deepStrictEqual(await fotovelden(p), ['Foto van de plek bij de voordeur (optioneel)', 'Overzichtsfoto van de meterkast (optioneel)', 'Foto van de beltrafo, indien aanwezig (optioneel)', 'Eventueel foto’s van de mogelijke kabelroute (optioneel)']);
    await volgende(p); assert.strictEqual(await prijs(p), 'Offerte op maat'); await geenBedrag(p, 'route 5');
    const post = await verstuur(p, st); assert.strictEqual(veld(post, 'Huidige situatie'), 'Ik heb momenteel geen deurbel'); assert.strictEqual(veld(post, 'Toelichting'), 'Graag een deurbel met camera');
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 5 ok');
  }

  // 6) Beheer: aanvraag importeren, details en offerte maken
  { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const errs = [];
    await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    const beh = await ctx.newPage(); beh.on('pageerror', e => errs.push(e.message));
    const cfg = config(csvPost), q = v => '"' + String(v).replace(/"/g, '""') + '"';
    const CSV = ['Referentie,Naam,Adres,email,Opmerkingen klant,Configuratie (deurbel),Created At', [cfg.ref, 'Test Klant', '3811 AB 12', 'test@voorbeeld.nl', '-', JSON.stringify(cfg), '2026-12-25 10:00'].map(q).join(',')].join('\n');
    await beh.goto(BASE + '/beheer/'); await beh.waitForSelector('#regLijst'); await beh.waitForTimeout(500);
    await beh.setInputFiles('#regCsv', { name: 'export.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
    await beh.waitForSelector(`[data-open="${cfg.ref}"]`);
    const rij = await beh.textContent(`#regLijst tr:has([data-open="${cfg.ref}"])`);
    for (const t of ['Test Klant', 'Videodeurbel installeren en beltrafo vervangen, inclusief beltrafo', 'Videodeurbel / beltrafo', '€ 130']) assert(rij.includes(t), 'overzicht mist: ' + t);
    await beh.click(`[data-open="${cfg.ref}"]`); const det = await beh.textContent('#regDetail');
    for (const t of ['Videodeurbel / beltrafo', 'Merk videodeurbel', 'eufy', 'Bedrading bij de voordeur', 'De klant kiest en levert zelf de videodeurbel.']) assert(det.includes(t), 'details missen: ' + t);
    assert(await beh.$('#regFotoSoort option[value="beltrafo"]'), 'fotosoorten voor videodeurbel');
    await beh.click('[data-tab=offertes]'); await beh.selectOption('#offVanAanvraag', cfg.ref);
    assert.strictEqual(await beh.inputValue('[data-off="titel"]'), 'Videodeurbel installeren en beltrafo vervangen, inclusief beltrafo');
    assert.strictEqual(await beh.inputValue('[data-off="inbegrepen"]'), 'Uitgevoerd door gecertificeerde monteurs\nInclusief btw en voorrijkosten');
    const regels = await beh.$$eval('[data-offregel][data-k="bedrag"]', l => l.map(x => x.value));
    assert.deepStrictEqual(regels, ['130']);
    assert.deepStrictEqual(errs, []); await ctx.close(); console.log('beheer ok');
  }
  await b.close();
  console.log('Alle videodeurbel-scenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
