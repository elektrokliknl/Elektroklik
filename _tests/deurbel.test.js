// Run: node _tests/deurbel.test.js
// Prijsmotor van de videodeurbel- en beltrafoconfigurator.
const assert = require('assert');
const P = require('../assets/deurbel/prijs.js');
const C = require('../assets/deurbel/config.json');
let n = 0; const t = (naam, f) => { f(); n++; };
const r = s => P.bereken(C, s);
const tekst = s => P.prijsTekst(r(s));
const metPrijzen = Object.assign({}, C, { tarieven: Object.fromEntries(Object.entries(C.tarieven).map(([k, v]) => [k, Object.assign({}, v, { prijs: v.prijs === null ? 100 + Object.keys(C.tarieven).indexOf(k) : v.prijs })])) });

t('leeg: nog niets gekozen', () => { assert.strictEqual(r({}).modus, 'leeg'); assert.strictEqual(P.prijsTekst(r({})), ''); });
t('geen verzonnen tarieven: alleen € 130 staat vast', () => {
  const vast = Object.entries(C.tarieven).filter(([, v]) => v.prijs !== null).map(([k, v]) => [k, v.prijs]);
  assert.deepStrictEqual(vast, [['deurbelTrafo', 130]]);
});
t('route 2: bestaande bedrading → € 130 incl. beltrafo, btw en voorrijkosten', () => {
  const x = r({ werk: 'deurbelTrafo', heeftDeurbel: 'ja', merk: 'eufy', bedrading: 'ja' });
  assert.strictEqual(x.modus, 'vast'); assert.strictEqual(x.min, 130); assert.strictEqual(x.btw, 22.56);
  assert.strictEqual(x.regels[0].label, 'Videodeurbel installeren en beltrafo vervangen, inclusief beltrafo');
});
t('route 2: nieuwe bedrading → offerte op maat, geen bedrag', () => {
  const x = r({ werk: 'deurbelTrafo', bedrading: 'nee', afstand: '5-10' });
  assert.strictEqual(x.modus, 'opMaat'); assert.strictEqual(x.reden, 'bedrading'); assert.strictEqual(x.min, null);
  assert.strictEqual(P.prijsTekst(x), 'Offerte op maat'); assert(x.regels.every(g => g.min === null));
});
t('route 2: bedrading onbekend → offerte op maat', () => assert.strictEqual(tekst({ werk: 'deurbelTrafo', bedrading: 'onbekend' }), 'Offerte op maat'));
t('route 2: terug naar bestaande bedrading → weer € 130, afstand telt niet meer mee', () => {
  const s = { werk: 'deurbelTrafo', bedrading: 'ja', afstand: '10+' };
  assert.strictEqual(tekst(s), '€ 130'); assert.strictEqual(P.schoon(s).afstand, null);
  assert(!P.keuzes(C, s).some(k => /Afstand/.test(k[0])), 'afstand niet in de aanvraag');
});
t('route 1: 15–24 volt zonder tarief → offerte op maat', () => assert.strictEqual(tekst({ werk: 'deurbel', aansluiting: 'bestaand', voltage: '15-24' }), 'Offerte op maat'));
t('route 1: 15–24 volt met tarief → dat tarief', () => assert.strictEqual(P.prijsTekst(P.bereken(metPrijzen, { werk: 'deurbel', aansluiting: 'bestaand', voltage: '15-24' })), '€ 100'));
t('route 1: minder dan 15 volt → € 130 met nieuwe beltrafo', () => {
  const x = r({ werk: 'deurbel', aansluiting: 'bestaand', voltage: 'lager' });
  assert.strictEqual(P.prijsTekst(x), '€ 130'); assert.strictEqual(x.regels[0].toelichting, 'Uw beltrafo levert minder dan 15 volt');
});
t('route 1: meer dan 24 volt, geen beltrafo of onbekend → offerte op maat', () => {
  for (const v of ['hoger', 'geen', 'onbekend']) assert.strictEqual(tekst({ werk: 'deurbel', aansluiting: 'bestaand', voltage: v }), 'Offerte op maat', v);
});
t('route 1: nieuwe bedrading → offerte op maat, ook als het voltage al bekend was', () => {
  const x = r({ werk: 'deurbel', aansluiting: 'nieuw', voltage: 'lager', afstand: 'tot3' });
  assert.strictEqual(x.modus, 'opMaat'); assert.strictEqual(x.reden, 'bedrading');
});
t('route 1: accu → geen voltagevraag, voltage telt niet mee', () => {
  const s = { werk: 'deurbel', aansluiting: 'accu', voltage: 'lager' };
  assert.strictEqual(P.vraagVoltage(s), false); assert.strictEqual(P.schoon(s).voltage, null);
  assert.strictEqual(tekst(s), 'Offerte op maat'); assert.strictEqual(P.prijsTekst(P.bereken(metPrijzen, s)), '€ 102');
});
t('route 1: aansluiting nog niet gekozen → onvolledig, geen bedrag', () => { const x = r({ werk: 'deurbel' }); assert.strictEqual(x.modus, 'onvolledig'); assert.strictEqual(P.prijsTekst(x), ''); });
t('route 3: vervangen → tarief of offerte op maat; nieuw + nieuwe bedrading → op maat (bedrading)', () => {
  assert.strictEqual(tekst({ werk: 'trafo', trafoAanwezig: 'vervangen' }), 'Offerte op maat');
  assert.strictEqual(P.prijsTekst(P.bereken(metPrijzen, { werk: 'trafo', trafoAanwezig: 'vervangen' })), '€ 103');
  const x = r({ werk: 'trafo', trafoAanwezig: 'nieuw', bedrading: 'nee' }); assert.strictEqual(x.reden, 'bedrading');
  assert.strictEqual(P.schoon({ werk: 'trafo', trafoAanwezig: 'vervangen', bedrading: 'nee', afstand: 'tot3' }).bedrading, null, 'bedrading alleen bij een nieuwe beltrafo');
});
t('route 3: traditionele deurbel alleen in deze route', () => {
  assert.strictEqual(P.schoon({ werk: 'trafo', merk: 'traditioneel' }).merk, 'traditioneel');
  assert.strictEqual(P.schoon({ werk: 'controle', merk: 'traditioneel' }).merk, null);
});
t('route 4: voltagevraag alleen bij voedingsprobleem en bedraad', () => {
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'stroom', aangesloten: 'bedraad' }), true);
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'verbinding', aangesloten: 'bedraad' }), false);
  assert.strictEqual(P.vraagVoltage({ werk: 'controle', probleem: 'stroom', aangesloten: 'accu' }), false);
  assert.strictEqual(P.schoon({ werk: 'controle', probleem: 'verbinding', voltage: 'lager' }).voltage, null);
  assert.strictEqual(tekst({ werk: 'controle', probleem: 'stroom' }), 'Offerte op maat');
});
t('route 5: altijd offerte op maat', () => assert.strictEqual(tekst({ werk: 'weetniet', situatie: 'geen' }), 'Offerte op maat'));
t('keuzes: alleen relevante antwoorden, ander merk als vrije tekst', () => {
  const k = P.keuzes(C, { werk: 'deurbelTrafo', heeftDeurbel: 'nee', merk: 'anders', merkAnders: 'Aqara', bedrading: 'ja', voltage: 'lager', probleem: 'stroom' });
  assert.deepStrictEqual(k, [['Werkzaamheden', 'Videodeurbel én beltrafo laten installeren'], ['Videodeurbel al in huis', 'Nee, nog niet'], ['Merk videodeurbel', 'Ander merk: Aqara'], ['Bedrading bij de voordeur', 'Ja, er is al bedrading aanwezig']]);
});
t('geen productadvies in de teksten', () => {
  const alles = JSON.stringify([P.LAB, P.WERK, C]) + require('fs').readFileSync(__dirname + '/../assets/deurbel/configurator.js', 'utf8');
  for (const w of ['wij adviseren', 'wij raden', 'aanbevolen']) assert(!alles.toLowerCase().includes(w), w);
});
t('omschrijving voor de offerte', () => {
  assert.strictEqual(P.omschrijving(C, { werk: 'deurbelTrafo', bedrading: 'ja' }), 'Videodeurbel installeren en beltrafo vervangen, inclusief beltrafo');
  assert.strictEqual(P.omschrijving(C, { werk: 'weetniet' }), 'Ik weet niet precies wat er nodig is');
});
t('pagina noemt dezelfde prijs als de prijslijst', () => {
  const html = require('fs').readFileSync(__dirname + '/../blog/video-deurbel-installeren/index.html', 'utf8');
  assert(html.includes('<span data-db="tarieven.deurbelTrafo.prijs">' + P.euro(C.tarieven.deurbelTrafo.prijs) + '</span>'));
  assert(html.includes(P.euro(C.tarieven.deurbelTrafo.prijs) + ', inclusief beltrafo, btw en voorrijkosten'), 'meta-omschrijving');
});
console.log(n + ' tests geslaagd');
