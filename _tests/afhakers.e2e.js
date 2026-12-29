// Run (met lokale server op 8765): node _tests/afhakers.e2e.js
// Overzicht van de laadpaalconfigurator: beslisblok, "Ontvang uw prijs per e-mail" (EmailJS + kopie via Formspree),
// terugbelverzoek, Enter-toets, adres pas tonen als het niet automatisch gevonden is, en de meting (GA4-events).
const { chromium, devices } = require('playwright');
const assert = require('assert');
const fs = require('fs');
const BASE = 'http://127.0.0.1:8765';
const OUT = process.env.SHOT || null;
const STAAT = { product: 'easee-max', meterkast: 'geschikt', locatie: 'garage', afstand: '10-20', kruipruimte: 'ja', graafwerk: 'nee', fase: '3', slimmeMeter: 'ja', zonnepanelen: 'nee', zakelijk: 'nee', opties: [] };
const link = s => BASE + '/laadpalen/samenstellen/?c=' + encodeURIComponent(Buffer.from(JSON.stringify(s)).toString('base64'));
const CFG = JSON.parse(fs.readFileSync(require('path').join(__dirname, '../laadpalen/data/config.json'), 'utf8'));
const events = (p, naam) => p.evaluate(n => (window.dataLayer || []).filter(x => x && x.event === n).length, naam);

async function nieuw(b, opt = {}, ctxOpt = {}) {
  const ctx = await b.newContext(ctxOpt);
  await ctx.addInitScript(() => { try { localStorage.setItem('ek_consent_v1', 'denied'); } catch (e) {} });
  const st = { errs: [], fs: [], ej: [] };
  const p = await ctx.newPage(); p.on('pageerror', e => st.errs.push(e.message));
  await p.route('**/*', async r => {
    const u = r.request().url();
    if (u.includes('/laadpalen/data/config.json') && opt.emailjs) {
      const c = JSON.parse(JSON.stringify(CFG)); c.instellingen.emailjs = { serviceId: 'service_test', templateId: 'template_test', publicKey: 'pk_test' };
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(c) });
    }
    if (u.includes('formspree')) { st.fs.push(r.request().postDataBuffer().toString('utf8')); return opt.fsFout ? r.abort() : r.fulfill({ status: 200, json: { ok: true } }); }
    if (u.includes('api.emailjs.com')) { st.ej.push(JSON.parse(r.request().postData())); return opt.ejFout ? r.fulfill({ status: 500, body: 'error' }) : r.fulfill({ status: 200, body: 'OK', headers: { 'Access-Control-Allow-Origin': '*' } }); }
    if (u.includes('api.pdok.nl')) return opt.pdokLeeg
      ? r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ response: { numFound: 0, docs: [] } }) })
      : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ response: { numFound: 1, docs: [{ straatnaam: 'Stationsplein', woonplaatsnaam: 'Amersfoort' }] } }) });
    return u.startsWith(BASE) ? r.continue() : r.abort();
  });
  await p.goto(link(STAAT)); await p.waitForSelector('.ov-besluit');
  return { ctx, p, st };
}
const veld = (post, naam) => { const m = post.match(new RegExp('name="' + naam.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\r\\n\\r\\n([^\\r]*)')); return m ? m[1] : null; };

(async () => {
  const b = await chromium.launch();

  // 1) Zonder EmailJS-instellingen: geen e-mailknop, wel beslisblok en terugbelverzoek
  { const { ctx, p, st } = await nieuw(b);
    const blok = await p.textContent('.ov-besluit');
    for (const t of ['Uw prijsindicatie', 'Vrijblijvend aanvragen, zonder betaalverplichting', 'U ontvangt eerst een definitieve offerte', '2 jaar garantie op de installatie', 'Beoordeeld met een 5,0 op Google, Zoofy en Trustoo', 'Vraag uw definitieve prijs aan', 'Liever persoonlijk advies?', 'Vraag een terugbelverzoek aan.'])
      assert(blok.includes(t), 'beslisblok mist: ' + t);
    assert(!(await p.$('[data-actie="mailprijs"]')), 'geen e-mailknop zonder EmailJS');
    assert(await p.isHidden('#terugbel'));
    // keuzes staan ingeklapt, prijsopbouw en inbegrepen zijn zichtbaar
    assert(await p.isVisible('.price-table') && await p.isHidden('.ov-keuzes .ov-rows'));
    await p.click('.ov-keuzes summary'); assert(await p.isVisible('.ov-keuzes .ov-rows'));
    // terugbelverzoek: validatie
    await p.click('[data-actie="terugbel"]'); assert(await p.isVisible('#terugbel'));
    await p.click('[data-actie="terugbel-verstuur"]');
    assert(await p.isVisible('#e-tb-naam') && await p.isVisible('#e-tb-telefoon') && await p.isVisible('#e-tb-moment'));
    assert.strictEqual(st.fs.length, 0, 'niets verstuurd bij fouten');
    await p.fill('#tb-naam', 'Jan Jansen'); await p.fill('#tb-telefoon', '06 12345678'); await p.click('input[name="tb-moment"][value="middag"] + span');
    assert((await p.textContent('.step-title')).includes('prijsindicatie'), 'nog steeds op het overzicht');
    await p.click('[data-actie="terugbel-verstuur"]'); await p.waitForSelector('#tb-status .notice-ok');
    assert((await p.textContent('#tb-status')).includes('Wij bellen u in de middag terug op 06 12345678'));
    const post = st.fs[0];
    for (const [k, v] of [['Soort aanvraag', 'Terugbelverzoek'], ['Naam', 'Jan Jansen'], ['Telefoon', '06 12345678'], ['Voorkeursmoment', 'middag'], ['Laadpaal', 'Easee Charge Max']]) assert.strictEqual(veld(post, k), v, k);
    assert(veld(post, '_subject').startsWith('Terugbelverzoek laadpaal – Jan Jansen'));
    assert(post.includes('Link naar de configuratie') && post.includes('Gekozen opties'));
    assert(post.includes('name="Herkomst"') && post.includes('Kanaal: '), 'herkomst in terugbelverzoek');
    assert.strictEqual(await events(p, 'terugbelverzoek'), 1, 'GA4-event terugbelverzoek');
    if (OUT) { await p.screenshot({ path: OUT + '/af-terugbel.png', fullPage: true }); }
    console.log('terugbelverzoek ok'); assert(!st.errs.length, st.errs.join()); await ctx.close(); }

  // 2) Prijs per e-mail: klant krijgt de mail via EmailJS, ElektroKlik een kopie via Formspree; Enter verstuurt (geen stapwissel)
  { const { ctx, p, st } = await nieuw(b, { emailjs: true });
    assert.strictEqual(await p.textContent('[data-actie="mailprijs"]'), 'Ontvang uw prijs per e-mail');
    await p.click('[data-actie="mailprijs"]'); assert(await p.isVisible('#mp-email'));
    assert((await p.textContent('#mailPrijs')).includes('Vrijblijvend'));
    await p.fill('#mp-email', 'geen-adres'); await p.click('[data-actie="mailprijs-verstuur"]');
    assert(await p.isVisible('#e-mp-email')); assert.strictEqual(st.ej.length + st.fs.length, 0);
    await p.fill('#mp-email', 'klant@voorbeeld.nl'); await p.press('#mp-email', 'Enter');
    await p.waitForSelector('#mp-status .notice-ok');
    assert((await p.textContent('.step-title')).includes('prijsindicatie'), 'Enter verstuurt het e-mailformulier, niet de stap');
    assert((await p.textContent('#mp-status')).includes('Verstuurd naar klant@voorbeeld.nl'));
    const ej = st.ej[0], tp = ej.template_params;
    assert.strictEqual(ej.service_id, 'service_test'); assert.strictEqual(ej.template_id, 'template_test'); assert.strictEqual(ej.user_id, 'pk_test');
    assert.strictEqual(tp.to_email, 'klant@voorbeeld.nl'); assert.strictEqual(tp.laadpaal, 'Easee Charge Max');
    const totaal = await p.textContent('.ovb-prijs b'); assert.strictEqual(tp.prijs, totaal.trim(), 'zelfde prijs als op het scherm');
    assert(tp.keuzes.includes('Montageplek:') && tp.keuzes.includes('Aansluiting:') && tp.prijsopbouw.includes('€') && /^PM-\d{6}-/.test(tp.kenmerk));
    assert(tp.link.includes('/laadpalen/samenstellen/?c='), 'link om de configuratie te heropenen');
    const post = st.fs[0];
    assert.strictEqual(veld(post, 'Soort aanvraag'), 'Prijs per e-mail (nog geen offerteaanvraag)');
    assert(post.includes('name="Herkomst"') && post.includes('Kanaal: '), 'herkomst in prijs per e-mail'); assert(!JSON.stringify(ej).includes('Kanaal: '), 'herkomst niet naar de klant');
    assert.strictEqual(veld(post, 'E-mailadres klant'), 'klant@voorbeeld.nl'); assert.strictEqual(veld(post, 'Kenmerk'), tp.kenmerk);
    assert(!post.includes('name="Aanvraagnummer"') && !post.includes('name="Referentie"'), 'telt niet als offerteaanvraag in het beheer');
    assert.strictEqual(await events(p, 'prijs_per_email'), 1, 'GA4-event prijs_per_email');
    assert(await p.isDisabled('#mp-email'), 'niet dubbel versturen');
    if (OUT) { await p.screenshot({ path: OUT + '/af-mail.png', fullPage: true }); }
    console.log('prijs per e-mail ok'); assert(!st.errs.length, st.errs.join()); await ctx.close(); }

  // 3) EmailJS faalt, Formspree lukt: eerlijke melding dat ElektroKlik de prijs zelf mailt
  { const { ctx, p, st } = await nieuw(b, { emailjs: true, ejFout: true });
    await p.click('[data-actie="mailprijs"]'); await p.fill('#mp-email', 'klant@voorbeeld.nl'); await p.click('[data-actie="mailprijs-verstuur"]');
    await p.waitForSelector('#mp-status .notice-warn');
    assert((await p.textContent('#mp-status')).includes('Wij hebben uw verzoek wel ontvangen en sturen u uw prijs binnen 1 werkdag per e-mail.'));
    assert.strictEqual(st.fs.length, 1);
    console.log('e-mail mislukt, kopie wel ontvangen ok'); await ctx.close(); }

  // 4) Alles faalt: foutmelding met telefoon en WhatsApp, opnieuw proberen kan
  { const { ctx, p } = await nieuw(b, { emailjs: true, ejFout: true, fsFout: true });
    await p.click('[data-actie="mailprijs"]'); await p.fill('#mp-email', 'klant@voorbeeld.nl'); await p.click('[data-actie="mailprijs-verstuur"]');
    await p.waitForSelector('#mp-status .notice-warn');
    assert((await p.textContent('#mp-status')).includes('Versturen is niet gelukt') && await p.isVisible('#mp-status a[href^="tel:"]'));
    assert(await p.isEnabled('[data-actie="mailprijs-verstuur"]'));
    console.log('alles mislukt ok'); await ctx.close(); }

  // 5) Naar de gegevens via de knop in het beslisblok: laatste stap, adres verborgen tot gevonden, wijzigen mogelijk; terugbellen ook hier
  { const { ctx, p, st } = await nieuw(b);
    await p.click('.ov-besluit [data-actie="aanvragen"]'); await p.waitForSelector('#f-voornaam');
    assert(await p.isVisible('text=Laatste stap: nog 1 minuut'));
    assert(await p.isHidden('#adresVelden') && await p.isHidden('#adresGevonden'));
    await p.fill('#f-postcode', '3811 AB'); await p.fill('#f-huisnummer', '12');
    await p.waitForSelector('#adresGevonden:not([hidden])');
    assert((await p.textContent('#adresGevonden')).includes('Stationsplein 12, Amersfoort') && await p.isHidden('#adresVelden'));
    await p.click('[data-actie="adres-wijzig"]'); assert(await p.isVisible('#f-straat'));
    assert.strictEqual(await p.inputValue('#f-straat'), 'Stationsplein');
    assert(await p.isVisible('text=Vraag een terugbelverzoek aan.'));
    if (OUT) { await p.screenshot({ path: OUT + '/af-gegevens.png', fullPage: true }); }
    console.log('gegevens en adres ok'); assert(!st.errs.length, st.errs.join()); await ctx.close(); }

  // 6) Geen adres gevonden: velden verschijnen; versturen zonder straat toont ze ook
  { const { ctx, p } = await nieuw(b, { pdokLeeg: true });
    await p.click('#btnNext'); await p.waitForSelector('#f-voornaam');
    await p.fill('#f-postcode', '3811 AB'); await p.fill('#f-huisnummer', '99');
    await p.waitForSelector('#adresVelden:not([hidden])');
    console.log('adres niet gevonden ok'); await ctx.close(); }
  { const { ctx, p } = await nieuw(b);
    await p.click('#btnNext'); await p.waitForSelector('#f-voornaam');
    await p.click('#btnNext'); // direct versturen zonder iets in te vullen
    assert(await p.isVisible('#f-straat'), 'adresvelden zichtbaar bij een fout');
    console.log('validatie toont adresvelden ok'); await ctx.close(); }

  // 7) Mobiel: geen horizontaal scrollen in het beslisblok met open formulieren
  { const { ctx, p, st } = await nieuw(b, { emailjs: true }, devices['iPhone 13']);
    await p.click('[data-actie="mailprijs"]'); await p.click('[data-actie="terugbel"]');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'geen horizontaal scrollen');
    if (OUT) { await p.locator('.ov-besluit').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/af-mobiel.png', fullPage: true }); }
    console.log('mobiel ok'); assert(!st.errs.length, st.errs.join()); await ctx.close(); }

  await b.close(); console.log('\nAlle afhaak-scenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
