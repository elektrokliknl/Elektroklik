// Run (met lokale server op 8765): node _tests/offerte-fotos.e2e.js
// Meterkastkaart op de homepage → direct naar het offerteformulier, meterkast gekozen, stap 2.
// Foto's van de meterkast toevoegen, verwijderen en meesturen; bij een fout de aanvraag nogmaals zonder foto's.
// Ook: het fotoveld op het homepageformulier, en geen foto's mee bij een andere dienst.
const { chromium, devices } = require('playwright');
const assert = require('assert');
const zlib = require('zlib');
const BASE = 'http://127.0.0.1:8765';

function png(w, h, rgb, ruis) { // effen PNG, of met ruis (groot bestand, zoals een telefoonfoto)
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const rijen = []; for (let y = 0; y < h; y++) rijen.push(Buffer.from([0]), ruis ? require('crypto').randomBytes(w * 3) : Buffer.alloc(w * 3).map((_, i) => rgb[i % 3]));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.concat(rijen))), chunk('IEND', Buffer.alloc(0))]);
}
const FOTO = n => ({ name: 'meterkast' + n + '.png', mimeType: 'image/png', buffer: n <= 2 ? png(2400, 1600, null, true) : png(800, 600, [30 * n, 120, 200]) });

(async () => {
  const b = await chromium.launch(); const errs = []; let posts = []; let weiger = 0;
  const route = async r => {
    const u = r.request().url();
    if (u.includes('formspree')) {
      const body = r.request().postDataBuffer().toString('latin1'); posts.push(body);
      if (weiger && /name="upload"/.test(body)) { weiger--; return r.fulfill({ status: 413, contentType: 'application/json', body: '{"error":"te groot"}' }); }
      return r.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    }
    return u.startsWith(BASE) ? r.continue() : r.abort();
  };
  const vulStap3 = async p => {
    await p.click('#hf-stap2 .hf-btn'); await p.waitForSelector('#hf-stap3:not(.hf-verborgen)');
    // Op mobiel scrolt het formulier vloeiend naar boven; wacht tot de pagina stilstaat
    await p.waitForFunction(() => new Promise(k => { const y = scrollY; setTimeout(() => k(scrollY === y), 250); }), null, { timeout: 5000 });
    await p.fill('#hf-naam', 'Test Klant'); await p.fill('#hf-email', 'test@voorbeeld.nl'); await p.fill('#hf-tel', '0612345678');
    await p.fill('#hf-postcode', '3811AB'); await p.fill('#hf-huisnummer', '1'); await p.fill('#hf-plaats', 'Amersfoort');
    await p.check('#hf-privacy', { force: true });
    await p.waitForFunction(() => !window.EKOfferteFotos.bezig());
    await p.click('#hf-submit'); await p.waitForSelector('#hf-succes:not(.hf-verborgen)', { timeout: 15000 });
  };
  const veld = (body, naam) => { const m = body.match(new RegExp('name="' + Buffer.from(naam, 'utf8').toString('latin1') + '"\\r\\n\\r\\n([^\\r]*)')); return m ? Buffer.from(m[1], 'latin1').toString('utf8') : null; };
  const uploads = body => [...body.matchAll(/name="upload"; filename="([^"]+)"/g)].map(m => m[1]);

  for (const opts of [{ viewport: { width: 1280, height: 900 } }, { ...devices['iPhone 13'] }]) {
    const mob = !!opts.isMobile;
    const ctx = await b.newContext(opts); await ctx.route('**/*', route);
    await ctx.addInitScript(() => { try { localStorage.setItem('ek_consent_v1', 'denied'); } catch (e) {} });
    ctx.on('page', p => p.on('pageerror', e => errs.push(e.message)));
    const p = await ctx.newPage();

    // 1) Homepagekaart → offerte met meterkast gekozen, direct stap 2, nog geen werk gekozen
    await p.goto(BASE + '/');
    await p.click('.hp4-dienst[href="offerte/?dienst=groepenkast"]');
    await p.waitForURL('**/offerte/?dienst=groepenkast'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    assert(await p.$eval('input[name=hf_dienst][value=groepenkast]', i => i.checked), 'meterkast vooraf gekozen');
    assert(await p.isVisible('#hf-vragen-groepenkast'), 'meterkastvragen zichtbaar');
    assert.strictEqual(await p.$$eval('input[name=hf_gk_werk]:checked', l => l.length), 0, 'klant kiest zelf uitbreiden of vervangen');
    assert(await p.isVisible('.hf-fotos .hf-fotos-knop'), 'fotoknop zichtbaar');
    assert.strictEqual((await p.textContent('.hf-fotos .hf-groep-label')).trim(), 'Foto’s van uw meterkast (optioneel)');

    // 2) Foto's toevoegen (verkleind), één verwijderen, maximum
    await p.click('label.hf-radio-pil:has(input[name=hf_gk_werk][value="Uitbreiding"])');
    await p.setInputFiles('#hf-gk-fotos', [FOTO(1), FOTO(2)]);
    await p.waitForFunction(() => document.querySelectorAll('.hf-fotos-lijst img').length === 2);
    assert.strictEqual(await p.textContent('.hf-fotos-knop span'), 'Nog een foto toevoegen');
    await p.click('.hf-fotos-weg[aria-label="Foto 2 verwijderen"]');
    assert.strictEqual(await p.$$eval('.hf-fotos-lijst li', l => l.length), 1);
    await p.setInputFiles('#hf-gk-fotos', { name: 'notitie.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    assert((await p.textContent('.hf-fotos-melding')).includes('is geen foto'), 'melding bij geen foto');
    await p.setInputFiles('#hf-gk-fotos', [FOTO(3), FOTO(4), FOTO(5), FOTO(6), FOTO(7)]);
    await p.waitForFunction(() => document.querySelectorAll('.hf-fotos-lijst img').length === 5);
    assert((await p.textContent('.hf-fotos-melding')).includes('maximaal 5 foto’s'));
    assert(await p.isHidden('.hf-fotos-knop'), 'geen knop meer bij 5 foto’s');
    for (let i = 0; i < 3; i++) await p.click('.hf-fotos-weg >> nth=-1');
    assert.strictEqual(await p.$$eval('.hf-fotos-lijst li', l => l.length), 2);
    if (mob) assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'geen zijscroll mobiel');

    // 3) Versturen met foto's
    posts = []; await vulStap3(p);
    assert.strictEqual(posts.length, 1);
    assert.deepStrictEqual(uploads(posts[0]).map(n => n.replace(/-[^-]+$/, '')), ['meterkast-1', 'meterkast-2']);
    assert(uploads(posts[0])[0].endsWith('.jpg'), 'grote foto verkleind naar JPEG'); assert(posts[0].length < 3e6, 'verzending blijft klein');
    assert(/Content-Type: image\/jpeg/.test(posts[0]));
    assert.strictEqual(veld(posts[0], 'Foto’s meterkast'), '2 bijgevoegd');
    assert.strictEqual(veld(posts[0], 'hf_gk_werk'), 'Uitbreiding');

    // 4) Versturen met foto's mislukt → aanvraag nogmaals zonder foto's, klant ziet de bevestiging
    weiger = 1; posts = [];
    await p.goto(BASE + '/offerte/?dienst=groepenkast'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    await p.setInputFiles('#hf-gk-fotos', FOTO(1)); await p.waitForSelector('.hf-fotos-lijst img');
    await vulStap3(p);
    assert.strictEqual(posts.length, 2, 'tweede poging');
    assert.strictEqual(uploads(posts[1]).length, 0);
    assert((veld(posts[1], 'Foto’s meterkast') || '').startsWith('1 gekozen, maar konden niet worden meegestuurd'));
    assert.strictEqual(veld(posts[1], 'hf_dienst'), 'groepenkast');

    // 5) Homepageformulier: fotoveld werkt ook daar; bij een andere dienst gaan er geen foto's mee
    posts = [];
    await p.goto(BASE + '/'); await p.click('#homeFunnelForm .hf-dienst-kaart:has(input[value=groepenkast])');
    await p.click('#hf-stap1 .hf-btn'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    await p.setInputFiles('#hf-gk-fotos', FOTO(2)); await p.waitForSelector('.hf-fotos-lijst img');
    await p.click('#hf-stap2 .hf-terug'); await p.click('#homeFunnelForm .hf-dienst-kaart:has(input[value=storing])');
    await p.click('#hf-stap1 .hf-btn'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    await vulStap3(p);
    assert.strictEqual(uploads(posts[0]).length, 0, 'geen meterkastfoto’s bij storing'); assert.strictEqual(veld(posts[0], 'Foto’s meterkast'), null);

    // 6) Meterkastpagina → offerte met meterkast gekozen
    await p.goto(BASE + '/meterkasten-en-elektra/'); await p.click('.hero .btn-primary, button.btn-primary >> nth=0');
    await p.waitForURL('**/offerte/?dienst=groepenkast'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    assert(await p.$eval('input[name=hf_dienst][value=groepenkast]', i => i.checked));

    // 7) Bestaande link ?dienst=meterkast kiest nog steeds 'Meterkast vervangen'
    await p.goto(BASE + '/offerte/?dienst=meterkast'); await p.waitForSelector('#hf-stap2:not(.hf-verborgen)');
    assert(await p.$eval('input[name=hf_gk_werk][value="Meterkast vervangen"]', i => i.checked));
    console.log(mob ? 'mobiel ok' : 'desktop ok');
    await ctx.close();
  }
  await b.close();
  assert.deepStrictEqual(errs, [], 'geen JS-fouten');
  console.log('Alle offerte-foto-scenario’s geslaagd');
})().catch(e => { console.error(e); process.exit(1); });
