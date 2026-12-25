// Run (met lokale server op 8765): node _tests/deurbel.e2e.js
// Videodeurbelpagina /videodeurbel-installeren/: alle vijf routes, levering van de beltrafo, prijzen, foto's,
// directe routelinks, doorverwijzing van de oude URL, meting (zonder persoonsgegevens) en verwerking in het beheer.
const { chromium, devices } = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const BASE = 'http://127.0.0.1:8765';
const URL_ = BASE + '/videodeurbel-installeren/';
const FOTO = n => ({ name: n + '.png', mimeType: 'image/png', buffer: fs.readFileSync(path.join(__dirname, '../favicon-96.png')) });
const BEDRADING = 'Omdat er nieuwe bedrading moet worden aangelegd, ontvangt u een vrijblijvende offerte op maat.';
const GONG = 'Tijdens de installatie controleert onze monteur of uw bestaande binnenbel (gong) gebruikt kan blijven worden.';

const NOOT = 'Inclusief btw en voorrijkosten binnen ons standaardwerkgebied.';
const NOOT_BEDRADING = 'Voor het aanleggen van nieuwe bedrading ontvangt u een vrijblijvende offerte op maat.';
const events = p => p.evaluate(() => (window.dataLayer || []).filter(a => a[0] === 'event').map(a => [a[1], JSON.parse(JSON.stringify(a[2] || {}))]));
const fbqLeads = p => p.evaluate(() => ((window.fbq && window.fbq.queue) || []).map(a => Array.from(a)).filter(a => a[0] === 'track' && a[1] === 'Lead').map(a => JSON.parse(JSON.stringify(a))));
async function nieuw(b, opts, url) {
  const ctx = await b.newContext(opts); const p = await ctx.newPage(); const st = { errs: [], posts: [] };
  p.on('pageerror', e => st.errs.push(e.message));
  await p.route('**/*', r => { const u = r.request().url();
    if (u.includes('formspree')) { st.posts.push(r.request().postDataBuffer().toString('utf8')); return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' }); }
    return u.startsWith(BASE) ? r.continue() : r.abort(); });
  await p.goto(url || URL_); await p.waitForSelector('#kg-stap .kg-titel');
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

  // 0) Pagina: SEO-opbouw, prijstabel, configurator direct onder de intro
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    assert.strictEqual(await p.title(), 'Videodeurbel laten installeren vanaf €60 | ElektroKlik');
    assert.deepStrictEqual(await p.$$eval('h1', l => l.map(x => x.textContent)), ['Videodeurbel laten installeren vanaf €60']);
    assert.strictEqual(await p.textContent('.db-sub'), 'Elektricien in Amersfoort en Midden-Nederland');
    assert.deepStrictEqual(await p.$$eval('.db-voordelen li', l => l.map(x => x.textContent.trim())), ['Direct online uw prijs berekenen', 'Inclusief btw en voorrijkosten binnen ons standaardwerkgebied', 'Vrijblijvend aanvragen', 'Geen telefonisch contact nodig']);
    const h2 = await p.$$eval('main h2', l => l.map(x => x.textContent.trim()));
    assert.deepStrictEqual(h2, ['Bereken uw installatiekosten', 'Wat kost een videodeurbel laten installeren?', 'Welke werkzaamheden voert ElektroKlik uit?', 'Welk merk videodeurbel wilt u laten installeren?', 'Uw videodeurbel laten installeren in drie stappen', 'Eerder geïnstalleerde videodeurbellen', 'Veelgestelde vragen over videodeurbellen en beltrafo’s', 'Videodeurbel laten installeren in Amersfoort en omgeving', 'Klaar om uw videodeurbel te laten installeren?']);
    // geen banners of lange teksten tussen intro en configurator: eerste stap begint binnen het eerste scherm
    assert((await p.$eval('#deurbel', e => e.getBoundingClientRect().top)) < 900, 'configurator in het eerste scherm');
    assert.strictEqual((await p.$$('#deurbel .db-kaart')).length, 5, 'vijf keuzekaarten');
    assert.strictEqual(await p.textContent('#db-prijsnoot'), NOOT);
    assert.strictEqual((await p.$$('table.db-tabel tbody tr')).length, 9, 'negen rijen in de prijstabel');
    assert(await p.$eval('#db-gong', e => e.hidden), 'gongtekst pas na een keuze');
    assert(await p.$eval('#nav-deurbel', a => a.classList.contains('active')), 'Videodeurbel actief in het menu');
    assert.strictEqual((await p.$$('details.db-faq')).length, 12, 'twaalf vragen, uitklapbaar');
    assert(await p.$eval('#regio ~ p a[href="../laadpalen/werkgebied/"]', a => !!a), 'link naar werkgebied');
    for (const img of await p.$$('#praktijk img')) { assert((await img.getAttribute('alt')).length > 20, 'beschrijvende alt-tekst'); assert(/\.webp$/.test(await img.getAttribute('src'))); }
    assert(await p.evaluate(() => { const a = [...document.querySelectorAll('img')].filter(i => i.closest('#praktijk')); return a.every(i => i.getAttribute('width') && i.getAttribute('height')); }), 'afmetingen tegen verspringen');
    // meting bij openen
    const ev = await events(p); assert(ev.some(([n]) => n === 'doorbell_page_view'), 'doorbell_page_view');
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('pagina ok');
  }

  // 0b) Mobiel: geen zijscroll, configurator snel bereikbaar
  { const { ctx, p, st } = await nieuw(b, { ...devices['iPhone 13'] });
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijscroll op mobiel');
    const top = await p.$eval('#deurbel', e => e.getBoundingClientRect().top + scrollY);
    assert(top < 1100, 'configurator kort onder de intro op mobiel: ' + top);
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('mobiel ok');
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
    assert.strictEqual(await p.textContent('#db-prijsnoot'), NOOT_BEDRADING);
    await kies(p, 'aansluiting', 'accu'); assert((await telling(p)).includes('van 5'), 'geen voltagestap bij accu');
    assert.strictEqual(await prijs(p), '€ 60'); assert.strictEqual(await p.textContent('#db-prijsnoot'), NOOT);
    await kies(p, 'aansluiting', 'bestaand'); assert((await telling(p)).includes('van 6'));
    await volgende(p); assert.strictEqual(await titel(p), 'Uw beltrafo');
    assert.deepStrictEqual(await pillen(p, 'voltage'), ['15 tot en met 24 volt', 'Minder dan 15 volt (bijvoorbeeld 8 of 12 volt)', 'Meer dan 24 volt', 'Ik heb geen beltrafo', 'Weet ik niet']);
    assert((await p.textContent('#kg-stap')).includes('Het voltage staat meestal vermeld op de beltrafo in uw meterkast.'));
    assert(await p.$eval('.db-voorbeeld img', i => i.complete && i.naturalWidth > 0), 'voorbeeldafbeelding geladen');
    await kies(p, 'voltage', '15-24'); assert.strictEqual(await prijs(p), '€ 65'); assert(!(await p.$('#kgq-levering')), 'geen leveringsvraag bij 15–24 volt');
    await kies(p, 'voltage', 'lager'); assert((await p.textContent('#kg-stap')).includes('Bij minder dan 15 volt rekenen wij met het plaatsen van een nieuwe beltrafo.'));
    assert.deepStrictEqual(await pillen(p, 'levering'), ['Ik lever zelf de beltrafo', 'ElektroKlik levert de beltrafo (+ € 30)']);
    assert.strictEqual(await prijs(p), 'Beantwoord de vragen', 'eerst kiezen wie de beltrafo levert');
    await volgende(p); assert(await p.isVisible('#kgf-levering'), 'leveringsvraag verplicht');
    await kies(p, 'levering', 'eigen'); assert.strictEqual(await prijs(p), '€ 100');
    await kies(p, 'levering', 'ek'); assert.strictEqual(await prijs(p), '€ 130');
    await kies(p, 'voltage', 'onbekend'); assert.strictEqual(await prijs(p), 'Offerte op maat'); assert(!(await p.$('#kgq-levering')));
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
    await kies(p, 'bedrading', 'ja'); assert.strictEqual(await prijs(p), 'Beantwoord de vragen', 'eerst de levering kiezen');
    assert.deepStrictEqual(await vragen(p), ['Is er al deurbeldrading aanwezig bij de voordeur?', 'Wie levert de nieuwe beltrafo?']);
    assert.deepStrictEqual(await pillen(p, 'levering'), ['Ik lever zelf de beltrafo', 'ElektroKlik levert de beltrafo (+ € 30)']);
    await kies(p, 'levering', 'eigen'); assert.strictEqual(await prijs(p), '€ 100');
    await kies(p, 'levering', 'ek'); assert.strictEqual(await prijs(p), '€ 130');
    await kies(p, 'bedrading', 'nee'); assert.strictEqual(await prijs(p), 'Offerte op maat'); await geenBedrag(p, 'route 2 nee');
    assert.deepStrictEqual(await pillen(p, 'levering'), ['Ik lever zelf de beltrafo', 'ElektroKlik levert de beltrafo'], 'geen meerprijs bij nieuwe bedrading');
    assert.strictEqual(await p.textContent('#kg-prijslabel'), 'Nieuwe bedrading nodig');
    assert.strictEqual(await p.textContent('#db-prijsnoot'), NOOT_BEDRADING);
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
    assert(ov.includes('€ 130') && ov.includes('Videodeurbel en beltrafo installeren, ElektroKlik levert de beltrafo') && ov.includes('ElektroKlik levert de beltrafo') && !ov.includes('Afstand') && !ov.includes('Voltage'));
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'geen zijscroll op mobiel');
    const post = await verstuur(p, st);
    assert.strictEqual(veld(post, 'Prijsindicatie incl. btw'), '€ 130');
    assert.strictEqual(veld(post, 'Levering beltrafo'), 'ElektroKlik levert de beltrafo');
    const cfg = config(post); assert.strictEqual(cfg.staat.afstand, null); assert.strictEqual(cfg.staat.voltage, null); assert.strictEqual(cfg.staat.aansluiting, null); assert.strictEqual(cfg.staat.levering, 'ek');
    assert.strictEqual(cfg.prijs.modus, 'vast'); assert.strictEqual(cfg.prijs.min, 130); assert.strictEqual(cfg.prijs.tarief, 'deurbelTrafo');
    assert(!/filename="[^"]*kabelroute/.test(post), 'kabelroutefoto’s niet meegestuurd');
    csvPost = post;
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('route 2 ok');
  }

  // 3) Route 3 – alleen een beltrafo
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await kies(p, 'werk', 'trafo'); await volgende(p); assert.strictEqual(await titel(p), 'Is er momenteel een beltrafo aanwezig?');
    assert.deepStrictEqual(await pillen(p, 'merk'), ['eufy', 'Ring', 'Google Nest', 'Traditionele deurbel', 'Ander merk', 'Weet ik niet']);
    await kies(p, 'trafoAanwezig', 'vervangen'); assert(!(await p.$('#kgq-bedrading')));
    assert.deepStrictEqual(await vragen(p), ['Is er momenteel een beltrafo aanwezig?', 'Wie levert de nieuwe beltrafo?', 'Voor welke deurbel is de beltrafo bedoeld?']);
    await kies(p, 'levering', 'eigen'); assert.strictEqual(await prijs(p), '€ 65');
    await kies(p, 'levering', 'ek'); assert.strictEqual(await prijs(p), '€ 95');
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
    await kies(p, 'werk', 'controle'); assert.strictEqual(await prijs(p), 'Vanaf € 65');
    await volgende(p); assert.strictEqual(await titel(p), 'Wat is het probleem?');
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
    assert.strictEqual(await prijs(p), 'Vanaf € 65');
    const ov4 = await p.textContent('.kg-overzicht'); assert(ov4.includes('€ 17,50'), 'kwartiertarief in het overzicht');
    const post = await verstuur(p, st); assert.strictEqual(veld(post, 'Prijsindicatie incl. btw'), 'Vanaf € 65'); assert.strictEqual(veld(post, 'Probleem'), 'De videodeurbel krijgt geen stroom'); assert.strictEqual(veld(post, 'Merk videodeurbel'), 'Ring');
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

  // 5b) Directe links naar een route, ook vanaf de oude URL en vanuit de knoppen op de pagina
  for (const [hash, werk, eerste] of [['installatie', 'deurbel', 'Heeft u de videodeurbel al?'], ['complete-installatie', 'deurbelTrafo', 'Heeft u de videodeurbel al?'], ['beltrafo', 'trafo', 'Is er momenteel een beltrafo aanwezig?'], ['storing', 'controle', 'Wat is het probleem?']]) {
    const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } }, URL_ + '#' + hash);
    assert.strictEqual(await titel(p), eerste, hash);
    await vorige(p); assert.strictEqual(await p.$eval('#deurbel input[name=werk]:checked', i => i.value), werk, hash);
    assert.deepStrictEqual(st.errs, []); await ctx.close();
  }
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } }, BASE + '/blog/video-deurbel-installeren/#beltrafo');
    assert(p.url().endsWith('/videodeurbel-installeren/#beltrafo'), 'oude URL stuurt door met route: ' + p.url());
    assert.strictEqual(await titel(p), 'Is er momenteel een beltrafo aanwezig?');
    // knoppen in de pagina openen de juiste route en bewaren eerdere antwoorden
    await kies(p, 'trafoAanwezig', 'vervangen');
    await p.click('a.db-routeknop[href="#storing"]'); assert.strictEqual(await titel(p), 'Wat is het probleem?');
    await p.click('a.db-routeknop[href="#beltrafo"]'); assert.strictEqual(await titel(p), 'Is er momenteel een beltrafo aanwezig?');
    assert(await p.$eval('input[name=trafoAanwezig][value=vervangen]', i => i.checked), 'antwoord bewaard');
    assert((await p.$eval('#samenstellen', e => e.getBoundingClientRect().top)) < 300, 'naar de configurator gescrold');
    // prijstabelknop: terug naar de configurator, keuzes blijven staan
    await p.click('a.db-knop[data-track=prijstabel]'); await p.waitForTimeout(400);
    assert.strictEqual(await titel(p), 'Is er momenteel een beltrafo aanwezig?');
    assert.deepStrictEqual(st.errs, []); await ctx.close(); console.log('routelinks ok');
  }

  // 5c) Meting: juiste events, kanaal, één lead per aanvraag, geen persoonsgegevens naar marketingplatforms
  { const { ctx, p, st } = await nieuw(b, { viewport: { width: 1280, height: 900 } }, URL_ + '?gclid=TEST123&utm_source=google&utm_medium=cpc');
    await kies(p, 'werk', 'trafo'); await volgende(p); await kies(p, 'trafoAanwezig', 'vervangen'); await kies(p, 'levering', 'ek'); await kies(p, 'merk', 'ring');
    await volgende(p); await volgende(p);
    const post = await verstuur(p, st);
    assert.strictEqual(veld(post, 'Herkomst'), 'google_ads');
    const ev = await events(p), namen = ev.map(x => x[0]);
    for (const n of ['doorbell_page_view', 'doorbell_config_start', 'doorbell_service_selected', 'doorbell_step_completed', 'doorbell_price_calculated', 'doorbell_config_completed', 'doorbell_lead_submitted', 'generate_lead']) assert(namen.includes(n), 'event ontbreekt: ' + n);
    assert.strictEqual(namen.filter(n => n === 'doorbell_lead_submitted').length, 1);
    const lead = ev.find(x => x[0] === 'doorbell_lead_submitted')[1];
    assert.strictEqual(lead.doorbell_categorie, 'alleen_beltrafo'); assert.strictEqual(lead.value, 95); assert.strictEqual(lead.doorbell_kanaal, 'google_ads'); assert(/^VD-/.test(lead.transaction_id));
    const fb = await fbqLeads(p); assert.strictEqual(fb.length, 1, 'één Meta-lead');
    assert.strictEqual(fb[0][2].content_name, 'alleen_beltrafo'); assert.deepStrictEqual(fb[0][3], { eventID: lead.transaction_id });
    const alles = JSON.stringify([ev, fb]);
    for (const pii of ['Test', 'Klant', 'test@voorbeeld.nl', '12345678', '3811']) assert(!alles.includes(pii), 'persoonsgegevens in meting: ' + pii);
    // dezelfde aanvraag is gemarkeerd, zodat een tweede melding niet dubbel telt
    assert.strictEqual(await p.evaluate(ref => localStorage.getItem('ek_lead_' + ref), lead.transaction_id), '1');
    // offerte op maat geeft doorbell_quote_required
    await ctx.close();
    const t2 = await nieuw(b, { viewport: { width: 1280, height: 900 } });
    await kies(t2.p, 'werk', 'weetniet');
    assert((await events(t2.p)).some(([n, d]) => n === 'doorbell_quote_required' && d.doorbell_categorie === 'offerte_op_maat'));
    await t2.ctx.close(); console.log('meting ok');
  }

  // 5d) Algemeen offerteformulier: videodeurbel gaat naar de calculator, gegevens gaan mee
  { const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message)); await ctx.route('**/*', r => r.request().url().startsWith(BASE) ? r.continue() : r.abort());
    await p.goto(BASE + '/offerte/'); await p.evaluate(() => document.querySelectorAll('.ek-cb').forEach(e => e.remove()));
    await p.evaluate(() => { const z = (id, v) => { const el = document.getElementById(id); el.value = v; }; z('hf-naam', 'Jan de Vries'); z('hf-email', 'jan@voorbeeld.nl'); z('hf-postcode', '3811 AB'); });
    await p.click('label:has(input[name=hf_dienst][value=beveiliging])'); await p.click('#hf-volgende, .hf-volgende').catch(() => {});
    await p.evaluate(() => { const i = document.querySelector('input[name=hf_bev_type][value="Video-deurbel"]'); i.checked = true; i.dispatchEvent(new Event('change', { bubbles: true })); });
    await p.waitForURL('**/videodeurbel-installeren/#samenstellen'); await p.waitForSelector('#kg-stap .kg-titel');
    await p.evaluate(() => document.querySelectorAll('.ek-cb').forEach(e => e.remove()));
    await kies(p, 'werk', 'weetniet'); await volgende(p); await kies(p, 'situatie', 'geen'); await volgende(p); await volgende(p);
    assert.strictEqual(await p.inputValue('#kg-voornaam'), 'Jan'); assert.strictEqual(await p.inputValue('#kg-achternaam'), 'de Vries');
    assert.strictEqual(await p.inputValue('#kg-email'), 'jan@voorbeeld.nl'); assert.strictEqual(await p.inputValue('#kg-postcode'), '3811 AB');
    assert.deepStrictEqual(errs, []); await ctx.close(); console.log('offerteformulier ok');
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
    for (const t of ['Test Klant', 'Videodeurbel en beltrafo installeren, ElektroKlik levert de beltrafo', 'Videodeurbel / beltrafo', '€ 130']) assert(rij.includes(t), 'overzicht mist: ' + t);
    await beh.click(`[data-open="${cfg.ref}"]`); const det = await beh.textContent('#regDetail');
    for (const t of ['Videodeurbel / beltrafo', 'Merk videodeurbel', 'eufy', 'Bedrading bij de voordeur', 'De klant kiest en levert zelf de videodeurbel.', 'ElektroKlik levert de standaard beltrafo.']) assert(det.includes(t), 'details missen: ' + t);
    assert(await beh.$('#regFotoSoort option[value="beltrafo"]'), 'fotosoorten voor videodeurbel');
    await beh.click('[data-tab=offertes]'); await beh.selectOption('#offVanAanvraag', cfg.ref);
    assert.strictEqual(await beh.inputValue('[data-off="titel"]'), 'Videodeurbel en beltrafo installeren, ElektroKlik levert de beltrafo');
    assert.strictEqual(await beh.inputValue('[data-off="inbegrepen"]'), 'Uitgevoerd door gecertificeerde monteurs\nInclusief btw en voorrijkosten binnen ons standaardwerkgebied');
    const regels = await beh.$$eval('[data-offregel][data-k="bedrag"]', l => l.map(x => x.value));
    assert.deepStrictEqual(regels, ['130']);
    assert.deepStrictEqual(errs, []); await ctx.close(); console.log('beheer ok');
  }
  await b.close();
  console.log('Alle videodeurbel-scenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
