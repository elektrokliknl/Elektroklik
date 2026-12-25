// Run: node _tests/deurbel.test.js
// Prijsmotor van de videodeurbel- en beltrafoconfigurator, en de prijzen op de pagina's tegen de centrale prijslijst.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const P = require('../assets/deurbel/prijs.js');
const C = require('../assets/deurbel/config.json');
const ROOT = path.join(__dirname, '..');
const lees = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0; const t = (naam, f) => { f(); n++; };
const r = s => P.bereken(C, s);
const tekst = s => P.prijsTekst(r(s));

t('definitieve tarieven (incl. btw en voorrijkosten)', () => {
  const vast = Object.fromEntries(Object.entries(C.tarieven).map(([k, v]) => [k, v.prijs]));
  assert.deepStrictEqual(vast, { accu: 60, deurbel: 65, deurbelTrafoEigen: 100, deurbelTrafo: 130, trafoEigen: 65, trafo: 95, storing: 65, storingKwartier: 17.5 });
  assert.strictEqual(P.leveringMeerprijs(C, { werk: 'deurbelTrafo' }), 30);
  assert.strictEqual(P.leveringMeerprijs(C, { werk: 'trafo' }), 30);
});
t('bedragen schrijven', () => { assert.strictEqual(P.euro(17.5), '€ 17,50'); assert.strictEqual(P.euro(60), '€ 60'); assert.strictEqual(P.euro(1995), '€ 1.995'); });
t('leeg: nog niets gekozen', () => { assert.strictEqual(r({}).modus, 'leeg'); assert.strictEqual(P.prijsTekst(r({})), ''); });

t('route 1: draadloos € 60, geen voltagevraag', () => {
  const s = { werk: 'deurbel', aansluiting: 'accu', voltage: 'lager', levering: 'ek' };
  assert.strictEqual(tekst(s), '€ 60'); assert.strictEqual(P.vraagVoltage(s), false);
  assert.strictEqual(P.schoon(s).voltage, null); assert.strictEqual(P.schoon(s).levering, null); assert.strictEqual(r(s).categorie, 'alleen_videodeurbel');
});
t('route 1: bedraad op bestaande bedrading met 15–24 volt € 65', () => assert.strictEqual(tekst({ werk: 'deurbel', aansluiting: 'bestaand', voltage: '15-24' }), '€ 65'));
t('route 1: minder dan 15 volt → wie levert de beltrafo: € 100 of € 130', () => {
  const s = { werk: 'deurbel', aansluiting: 'bestaand', voltage: 'lager' };
  assert.strictEqual(P.vraagLevering(s), true); assert.strictEqual(r(s).modus, 'onvolledig');
  assert.strictEqual(tekst(Object.assign({}, s, { levering: 'eigen' })), '€ 100');
  const x = r(Object.assign({}, s, { levering: 'ek' })); assert.strictEqual(P.prijsTekst(x), '€ 130'); assert.strictEqual(x.categorie, 'videodeurbel_inclusief_beltrafo');
  assert.strictEqual(P.vraagLevering({ werk: 'deurbel', aansluiting: 'bestaand', voltage: '15-24' }), false);
});
t('route 1: meer dan 24 volt, geen beltrafo, onbekend of aansluiting onbekend → offerte op maat', () => {
  for (const v of ['hoger', 'geen', 'onbekend']) assert.strictEqual(tekst({ werk: 'deurbel', aansluiting: 'bestaand', voltage: v }), 'Offerte op maat', v);
  assert.strictEqual(tekst({ werk: 'deurbel', aansluiting: 'onbekend' }), 'Offerte op maat');
  assert.strictEqual(r({ werk: 'deurbel', aansluiting: 'onbekend' }).categorie, 'offerte_op_maat');
});
t('route 1: nieuwe bedrading → offerte op maat, ook als het voltage al bekend was', () => {
  const x = r({ werk: 'deurbel', aansluiting: 'nieuw', voltage: 'lager', levering: 'ek', afstand: 'tot3' });
  assert.strictEqual(x.modus, 'opMaat'); assert.strictEqual(x.reden, 'bedrading'); assert.strictEqual(x.min, null); assert(x.regels.every(g => g.min === null));
});
t('route 1: aansluiting nog niet gekozen → onvolledig', () => { const x = r({ werk: 'deurbel' }); assert.strictEqual(x.modus, 'onvolledig'); assert.strictEqual(P.prijsTekst(x), ''); });

t('route 2: bestaande bedrading → € 100 (eigen beltrafo) of € 130 (ElektroKlik levert)', () => {
  assert.strictEqual(r({ werk: 'deurbelTrafo', bedrading: 'ja' }).modus, 'onvolledig');
  assert.strictEqual(tekst({ werk: 'deurbelTrafo', bedrading: 'ja', levering: 'eigen' }), '€ 100');
  const x = r({ werk: 'deurbelTrafo', heeftDeurbel: 'ja', merk: 'eufy', bedrading: 'ja', levering: 'ek' });
  assert.strictEqual(x.min, 130); assert.strictEqual(x.btw, 22.56); assert.strictEqual(x.regels[0].label, C.tarieven.deurbelTrafo.label);
});
t('route 2: nieuwe bedrading → offerte op maat; terug naar bestaand → weer de vaste prijs', () => {
  const nee = { werk: 'deurbelTrafo', bedrading: 'nee', afstand: '5-10', levering: 'ek' };
  assert.strictEqual(r(nee).reden, 'bedrading'); assert.strictEqual(tekst(nee), 'Offerte op maat');
  const ja = Object.assign({}, nee, { bedrading: 'ja' });
  assert.strictEqual(tekst(ja), '€ 130'); assert.strictEqual(P.schoon(ja).afstand, null);
  assert(!P.keuzes(C, ja).some(k => /Afstand/.test(k[0])), 'afstand niet in de aanvraag');
  assert.strictEqual(tekst({ werk: 'deurbelTrafo', bedrading: 'onbekend', levering: 'eigen' }), 'Offerte op maat');
});
t('route 3: vervangen of nieuw met bedrading → € 65 of € 95; nieuwe bedrading → op maat', () => {
  assert.strictEqual(tekst({ werk: 'trafo', trafoAanwezig: 'vervangen', levering: 'eigen' }), '€ 65');
  assert.strictEqual(tekst({ werk: 'trafo', trafoAanwezig: 'vervangen', levering: 'ek' }), '€ 95');
  assert.strictEqual(tekst({ werk: 'trafo', trafoAanwezig: 'nieuw', bedrading: 'ja', levering: 'ek' }), '€ 95');
  assert.strictEqual(r({ werk: 'trafo', trafoAanwezig: 'nieuw', bedrading: 'nee', levering: 'ek' }).reden, 'bedrading');
  assert.strictEqual(tekst({ werk: 'trafo', trafoAanwezig: 'onbekend', levering: 'ek' }), 'Offerte op maat');
  assert.strictEqual(r({ werk: 'trafo', trafoAanwezig: 'vervangen', levering: 'eigen' }).categorie, 'alleen_beltrafo');
  assert.strictEqual(P.schoon({ werk: 'trafo', trafoAanwezig: 'vervangen', bedrading: 'nee', afstand: 'tot3' }).bedrading, null, 'bedrading alleen bij een nieuwe beltrafo');
});
t('route 3: traditionele deurbel alleen in deze route', () => {
  assert.strictEqual(P.schoon({ werk: 'trafo', merk: 'traditioneel' }).merk, 'traditioneel');
  assert.strictEqual(P.schoon({ werk: 'controle', merk: 'traditioneel' }).merk, null);
});
t('route 4: storingsonderzoek vanaf € 65, daarna € 17,50 per kwartier', () => {
  const x = r({ werk: 'controle', probleem: 'stroom' });
  assert.strictEqual(x.modus, 'vanaf'); assert.strictEqual(P.prijsTekst(x), 'Vanaf € 65'); assert.strictEqual(x.categorie, 'storingsonderzoek');
  assert(x.regels[0].toelichting.includes('€ 17,50 per aanvullend kwartier'));
  assert(x.aandachtspunten.some(a => a.includes('€ 17,50')));
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'stroom', aangesloten: 'bedraad' }), true);
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'verbinding', aangesloten: 'bedraad' }), false);
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'stroom', aangesloten: 'accu' }), false);
  assert.strictEqual(P.schoon({ werk: 'controle', levering: 'ek' }).levering, null);
});
t('route 5: altijd offerte op maat', () => { assert.strictEqual(tekst({ werk: 'weetniet', situatie: 'geen' }), 'Offerte op maat'); assert.strictEqual(r({ werk: 'weetniet' }).categorie, 'offerte_op_maat'); });
t('keuzes: alleen relevante antwoorden, ander merk als vrije tekst, levering', () => {
  const k = P.keuzes(C, { werk: 'deurbelTrafo', heeftDeurbel: 'nee', merk: 'anders', merkAnders: 'Aqara', bedrading: 'ja', levering: 'eigen', voltage: 'lager', probleem: 'stroom' });
  assert.deepStrictEqual(k, [['Werkzaamheden', 'Videodeurbel én beltrafo laten installeren'], ['Videodeurbel al in huis', 'Nee, nog niet'], ['Merk videodeurbel', 'Ander merk: Aqara'], ['Bedrading bij de voordeur', 'Ja, er is al bedrading aanwezig'], ['Levering beltrafo', 'Ik lever zelf de beltrafo']]);
});
t('geen productadvies in de calculator', () => {
  const alles = (JSON.stringify([P.LAB, P.WERK, C]) + lees('assets/deurbel/configurator.js')).toLowerCase();
  for (const w of ['wij adviseren', 'wij raden', 'aanbevolen']) assert(!alles.includes(w), w);
});
t('omschrijving voor de offerte', () => {
  assert.strictEqual(P.omschrijving(C, { werk: 'deurbelTrafo', bedrading: 'ja', levering: 'ek' }), C.tarieven.deurbelTrafo.label);
  assert.strictEqual(P.omschrijving(C, { werk: 'controle' }), C.tarieven.storing.label);
  assert.strictEqual(P.omschrijving(C, { werk: 'weetniet' }), 'Ik weet niet precies wat er nodig is');
});

// ---------- Eén prijsbron: pagina, structured data, homepage en llms.txt ----------
const html = lees('videodeurbel-installeren/index.html');
const getal = s => Number(s.replace('€', '').replace(',', '.'));
t('alle prijzen op de pagina komen uit config.json', () => {
  const spans = [...html.matchAll(/<span data-db="(\w+)">€([\d,]+)<\/span>/g)];
  assert(spans.length >= 15, 'genoeg gemarkeerde prijzen');
  for (const [, k, v] of spans) assert.strictEqual(getal(v), C.tarieven[k].prijs, k);
  const rijen = [...html.matchAll(/<tr><td>([^<]+)<\/td><td><span data-db="(\w+)">/g)].map(x => [x[1], x[2]]);
  assert.deepStrictEqual(rijen.map(x => x[1]), ['accu', 'deurbel', 'deurbelTrafoEigen', 'deurbelTrafo', 'trafoEigen', 'trafo', 'storing', 'storingKwartier']);
  for (const [label, k] of rijen) assert.strictEqual(label, C.tarieven[k].tabel);
  assert(html.includes('<tr><td>Nieuwe deurbeldrading aanleggen</td><td>Offerte op maat</td></tr>'));
  // geen losse bedragen buiten de gemarkeerde prijzen (behalve titel, H1 en meta met de laagste prijzen)
  const zonder = html.replace(/<span data-db="\w+">€[\d,]+<\/span>/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<head>[\s\S]*<\/head>/, '');
  const los = (zonder.match(/€\s?[\d,]+/g) || []);
  assert.deepStrictEqual(los, ['€60'], 'alleen de H1 heeft een vaste prijs: ' + los);
});
t('SEO: titel, meta, H1, canonical, Open Graph', () => {
  assert(html.includes('<title>Videodeurbel laten installeren vanaf €60 | ElektroKlik</title>'));
  assert(html.includes('<meta name="description" content="Ring, eufy of Google Nest laten installeren? Draadloos vanaf €' + C.tarieven.accu.prijs + ', bedraad vanaf €' + C.tarieven.deurbel.prijs + '. Ook alleen uw beltrafo vervangen kan vanaf €' + Math.min(C.tarieven.trafoEigen.prijs, C.tarieven.trafo.prijs) + '. Bereken uw prijs." />'));
  assert.strictEqual((html.match(/<h1[ >]/g) || []).length, 1);
  assert(html.includes('<h1>Videodeurbel laten installeren <span>vanaf €60</span></h1>'));
  assert(html.includes('<link rel="canonical" href="https://www.elektroklik.nl/videodeurbel-installeren/" />'));
  assert(html.includes('content="Videodeurbel installeren? Bereken direct uw prijs | ElektroKlik"'));
  assert(html.includes('content="Laat uw videodeurbel professioneel installeren vanaf €60. Ook voor het vervangen van uw beltrafo. Stel uw installatie eenvoudig online samen."'));
  assert(html.includes('og:image" content="https://www.elektroklik.nl/img/og/videodeurbel-installeren.jpg"') && fs.existsSync(path.join(ROOT, 'img/og/videodeurbel-installeren.jpg')));
  assert(/<meta name="robots" content="index, follow/.test(html));
  assert(lees('sitemap.xml').includes('<loc>https://www.elektroklik.nl/videodeurbel-installeren/</loc>') && !lees('sitemap.xml').includes('blog/video-deurbel-installeren'));
});
t('oude URL stuurt door naar de nieuwe, zonder tweede indexeerbare pagina', () => {
  const oud = lees('blog/video-deurbel-installeren/index.html');
  assert(oud.includes('http-equiv="refresh" content="0; url=../../videodeurbel-installeren/"'));
  assert(oud.includes('<link rel="canonical" href="https://www.elektroklik.nl/videodeurbel-installeren/">'));
  assert(oud.includes('location.hash') && !oud.includes('data-db'));
});
t('structured data: Electrician, Service met Offers, BreadcrumbList, FAQPage; geen Product of Review', () => {
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const typen = ld['@graph'].map(x => x['@type']);
  assert.deepStrictEqual(typen, ['Electrician', 'WebPage', 'Service', 'BreadcrumbList', 'FAQPage']);
  const offers = ld['@graph'][2].hasOfferCatalog.itemListElement;
  assert.strictEqual(offers.length, 8);
  for (const o of offers) { const k = Object.keys(C.tarieven).find(x => C.tarieven[x].tabel === o.name); assert(k, o.name); assert.strictEqual(Number(o.price), C.tarieven[k].prijs); assert.strictEqual(o.priceSpecification.valueAddedTaxIncluded, true); }
  assert.strictEqual(ld['@graph'][4].mainEntity.length, 12);
  assert(!/"@type":\s*"(Product|Review|AggregateRating)"/.test(JSON.stringify(ld)));
  const faqHtml = [...html.matchAll(/<summary><h3>([^<]+)<\/h3><\/summary><div><p>([\s\S]*?)<\/p><\/div>/g)];
  assert.strictEqual(faqHtml.length, 12, 'antwoorden staan in de HTML');
  faqHtml.forEach(([, q, a], i) => { assert.strictEqual(ld['@graph'][4].mainEntity[i].name, q); assert.strictEqual(ld['@graph'][4].mainEntity[i].acceptedAnswer.text, a.replace(/<[^>]+>/g, '')); });
});
t('geen voorkeur voor een merk, geen aankoopadvies op de pagina', () => {
  const tekstPagina = html.replace(/<[^>]+>/g, ' ').toLowerCase();
  for (const w of ['wij adviseren', 'wij raden', 'aanbevolen', 'beste keuze', 'beter dan', 'onze voorkeur']) assert(!tekstPagina.includes(w), w);
});
t('homepage, meterkastpagina en llms.txt noemen dezelfde prijzen', () => {
  const home = lees('index.html');
  assert((home.match(/data-db-min>€ (\d+)</g) || []).length === 2 && home.match(/data-db-min>€ (\d+)</g).every(m => m.includes('€ 60<')));
  assert(lees('meterkasten-en-elektra/index.html').includes('ElektroKlik verzorgt de plaatsing of vervanging vanaf €' + Math.min(C.tarieven.trafoEigen.prijs, C.tarieven.trafo.prijs) + '.'));
  assert(lees('meterkasten-en-elektra/index.html').includes('href="../videodeurbel-installeren/#beltrafo"'));
  const llms = lees('llms.txt');
  for (const k of ['accu', 'deurbel', 'deurbelTrafoEigen', 'deurbelTrafo', 'trafoEigen', 'trafo', 'storing']) assert(llms.includes(String(C.tarieven[k].prijs) + ' euro'), k);
  assert(llms.includes('17,50 euro per kwartier'));
});
console.log(n + ' tests geslaagd');
