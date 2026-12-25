/* ElektroKlik – prijsmotor videodeurbel- en beltrafoconfigurator.
 * Werkt in de browser (window.DBPrijs) en in Node (require) voor de tests.
 *
 * Routes (staat.werk):
 *   deurbel      Alleen een videodeurbel laten installeren
 *   deurbelTrafo Videodeurbel én beltrafo laten installeren
 *   trafo        Alleen een beltrafo laten plaatsen of vervangen
 *   controle     Bestaande videodeurbel laten controleren
 *   weetniet     Ik weet niet precies wat er nodig is
 *
 * Uitkomst van bereken(config, staat):
 *   modus: 'vast' (één prijs) | 'vanaf' (storingsonderzoek: eerste 30 minuten, daarna per kwartier)
 *          | 'opMaat' (offerte op maat) | 'onvolledig' (nog vragen open) | 'leeg' (nog niets gekozen)
 *   reden (bij opMaat): 'bedrading' | 'info' | 'tarief'
 *   tarief: de gebruikte sleutel uit config.tarieven (of null), categorie: soort aanvraag voor de meting
 *   min, max, btw, regels[], aandachtspunten[]
 * Alleen antwoorden die bij de gekozen route horen tellen mee (zie schoon()).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DBPrijs = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WERK = { deurbel: 'Alleen een videodeurbel laten installeren', deurbelTrafo: 'Videodeurbel én beltrafo laten installeren', trafo: 'Alleen een beltrafo laten plaatsen of vervangen', controle: 'Bestaande videodeurbel laten controleren', weetniet: 'Ik weet niet precies wat er nodig is' };
  var LAB = {
    heeftDeurbel: { ja: 'Ja', nee: 'Nee, nog niet' },
    merk: { eufy: 'eufy', ring: 'Ring', nest: 'Google Nest', traditioneel: 'Traditionele deurbel', anders: 'Ander merk', onbekend: 'Nog niet bekend' },
    aansluiting: { bestaand: 'Op de bestaande bedrading', nieuw: 'Nieuwe bedrading laten aanleggen', accu: 'Draadloos op accu of batterijen', onbekend: 'Weet ik niet' },
    bedrading: { ja: 'Ja, er is al bedrading aanwezig', nee: 'Nee, er moet nieuwe bedrading worden aangelegd', onbekend: 'Weet ik niet' },
    afstand: { tot3: 'Tot 3 meter', '3-5': '3 tot 5 meter', '5-10': '5 tot 10 meter', '10+': 'Meer dan 10 meter', onbekend: 'Weet ik niet' },
    voltage: { '15-24': '15 tot en met 24 volt', lager: 'Minder dan 15 volt (bijvoorbeeld 8 of 12 volt)', hoger: 'Meer dan 24 volt', geen: 'Ik heb geen beltrafo', onbekend: 'Weet ik niet' },
    levering: { eigen: 'Ik lever zelf de beltrafo', ek: 'ElektroKlik levert de beltrafo' },
    trafoAanwezig: { vervangen: 'Ja, deze moet worden vervangen', nieuw: 'Nee, er moet een nieuwe worden geplaatst', onbekend: 'Weet ik niet' },
    probleem: { stroom: 'De videodeurbel krijgt geen stroom', accu: 'De accu laadt niet of onvoldoende op', gong: 'De binnenbel werkt niet of maakt een brommend geluid', uitval: 'De videodeurbel valt regelmatig uit', verbinding: 'De videodeurbel maakt geen verbinding', anders: 'Anders' },
    aangesloten: { bedraad: 'Bedraad', accu: 'Draadloos op accu of batterijen', onbekend: 'Weet ik niet' },
    situatie: { traditioneel: 'Ik heb een traditionele bedrade deurbel', draadloos: 'Ik heb een draadloze deurbel', video: 'Ik heb al een videodeurbel', geen: 'Ik heb momenteel geen deurbel', onbekend: 'Weet ik niet' }
  };
  var VOEDING = ['stroom', 'accu', 'gong', 'uitval'];

  function leegeStaat() {
    return { werk: null, heeftDeurbel: null, merk: null, merkAnders: '', model: '', aansluiting: null, bedrading: null, afstand: null, voltage: null,
      levering: null, trafoAanwezig: null, probleem: null, probleemAnders: '', aangesloten: null, situatie: null, toelichting: '', trafoNietVindbaar: false };
  }
  function euro(n) {
    var heel = Math.round(n * 100) % 100 === 0;
    var t = heel ? Math.round(n).toString() : (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
    return '€ ' + t.replace(/^(\d+)/, function (x) { return x.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); });
  }

  /* Welke vragen horen bij deze route, gegeven de antwoorden tot nu toe */
  function nieuweBedrading(s) {
    return (s.werk === 'deurbel' && s.aansluiting === 'nieuw') || (s.werk === 'deurbelTrafo' && s.bedrading === 'nee') ||
      (s.werk === 'trafo' && s.trafoAanwezig === 'nieuw' && s.bedrading === 'nee');
  }
  function vraagVoltage(s) {
    if (s.werk === 'deurbel') return !!s.aansluiting && s.aansluiting !== 'accu';
    if (s.werk === 'controle') return s.aangesloten === 'bedraad' && VOEDING.indexOf(s.probleem) > -1;
    return false;
  }
  /* Moet er een (nieuwe) beltrafo komen, zodat de klant kiest wie die levert? */
  function vraagLevering(s) {
    if (s.werk === 'deurbelTrafo' || s.werk === 'trafo') return true;
    return s.werk === 'deurbel' && s.aansluiting === 'bestaand' && s.voltage === 'lager';
  }
  function velden(s) {
    var v = ['werk'];
    if (s.werk === 'deurbel' || s.werk === 'deurbelTrafo') { v.push('heeftDeurbel', 'merk', 'model'); if (s.merk === 'anders') v.push('merkAnders'); }
    if (s.werk === 'deurbel') v.push('aansluiting');
    if (s.werk === 'deurbelTrafo') v.push('bedrading');
    if (s.werk === 'trafo') { v.push('trafoAanwezig'); if (s.trafoAanwezig === 'nieuw') v.push('bedrading'); v.push('merk', 'model'); if (s.merk === 'anders') v.push('merkAnders'); }
    if (s.werk === 'controle') { v.push('probleem'); if (s.probleem === 'anders') v.push('probleemAnders'); v.push('merk', 'model', 'aangesloten'); if (s.merk === 'anders') v.push('merkAnders'); }
    if (s.werk === 'weetniet') v.push('situatie', 'toelichting');
    if (nieuweBedrading(s)) v.push('afstand');
    if (vraagVoltage(s)) v.push('voltage');
    if (s.voltage === 'onbekend' && vraagVoltage(s)) v.push('trafoNietVindbaar');
    if (vraagLevering(s)) v.push('levering');
    return v;
  }
  /** Alleen de antwoorden die bij de huidige keuzes horen (voor berekening, aanvraag en beheer). */
  function schoon(s) {
    s = s || {}; var o = leegeStaat();
    velden(s).forEach(function (k) { if (s[k] !== undefined) o[k] = s[k]; });
    if (o.merk === 'traditioneel' && s.werk !== 'trafo') o.merk = null;
    if (o.voltage === 'geen' && s.werk !== 'deurbel') o.voltage = null;
    if (o.voltage !== 'onbekend') o.trafoNietVindbaar = false;
    return o;
  }

  var CATEGORIE = { accu: 'alleen_videodeurbel', deurbel: 'alleen_videodeurbel', deurbelTrafoEigen: 'videodeurbel_inclusief_beltrafo', deurbelTrafo: 'videodeurbel_inclusief_beltrafo',
    trafoEigen: 'alleen_beltrafo', trafo: 'alleen_beltrafo', storing: 'storingsonderzoek' };
  function bereken(config, staat) {
    var s = schoon(staat), T = config.tarieven;
    var r = { modus: 'leeg', reden: null, tarief: null, categorie: null, min: 0, max: 0, btw: 0, regels: [], aandachtspunten: [] };
    if (!WERK[s.werk]) return r;
    var vast = function (key, toelichting) { var t = T[key]; if (!t || t.prijs === null || t.prijs === undefined) { r.modus = 'opMaat'; r.reden = 'tarief'; r.regels.push({ label: t ? t.label : key, min: null, max: null, toelichting: 'Offerte op maat' }); return; }
      r.modus = 'vast'; r.tarief = key; r.min = r.max = t.prijs; r.regels.push({ label: t.label, min: t.prijs, max: t.prijs, toelichting: toelichting || '' }); };
    var opMaat = function (reden, label) { r.modus = 'opMaat'; r.reden = reden; r.regels.push({ label: label, min: null, max: null, toelichting: 'Offerte op maat' }); };
    var open = function () { r.modus = 'onvolledig'; };
    var metTrafo = function (eigen, ek, toelichting) { if (!s.levering) open(); else vast(s.levering === 'eigen' ? eigen : ek, toelichting); };

    if (nieuweBedrading(s)) opMaat('bedrading', 'Nieuwe bedrading aanleggen');
    else if (s.werk === 'deurbel') {
      if (!s.aansluiting) open();
      else if (s.aansluiting === 'accu') vast('accu');
      else if (s.aansluiting === 'onbekend') opMaat('info', WERK.deurbel);
      else if (!s.voltage) open();
      else if (s.voltage === '15-24') vast('deurbel');
      else if (s.voltage === 'lager') { metTrafo('deurbelTrafoEigen', 'deurbelTrafo', 'Uw beltrafo levert minder dan 15 volt'); if (r.modus === 'vast') r.aandachtspunten.push('De klant gaf aan dat de beltrafo minder dan 15 volt levert; gerekend met het plaatsen van een nieuwe beltrafo.'); }
      else opMaat('info', WERK.deurbel);
    } else if (s.werk === 'deurbelTrafo') {
      if (!s.bedrading) open(); else if (s.bedrading === 'ja') metTrafo('deurbelTrafoEigen', 'deurbelTrafo'); else opMaat('info', WERK.deurbelTrafo);
    } else if (s.werk === 'trafo') {
      if (!s.trafoAanwezig) open();
      else if (s.trafoAanwezig === 'vervangen') metTrafo('trafoEigen', 'trafo');
      else if (s.trafoAanwezig === 'nieuw') { if (!s.bedrading) open(); else if (s.bedrading === 'ja') metTrafo('trafoEigen', 'trafo'); else opMaat('info', WERK.trafo); }
      else opMaat('info', WERK.trafo);
    } else if (s.werk === 'controle') {
      var kw = T.storingKwartier && T.storingKwartier.prijs;
      vast('storing', kw ? 'Duurt het onderzoek langer, dan rekenen wij ' + euro(kw) + ' per aanvullend kwartier.' : '');
      if (r.modus === 'vast') { r.modus = 'vanaf'; r.max = null; r.aandachtspunten.push('Storingsonderzoek: ' + euro(r.min) + ' voor de eerste 30 minuten' + (kw ? ', daarna ' + euro(kw) + ' per aanvullend kwartier.' : '.') + ' Aanvullende werkzaamheden en materialen vooraf met de klant bespreken.'); }
    }
    else opMaat('info', 'Situatie beoordelen aan de hand van uw foto’s');

    if (s.werk === 'deurbel' || s.werk === 'deurbelTrafo' || s.werk === 'controle') r.aandachtspunten.push('De klant kiest en levert zelf de videodeurbel.');
    if (vraagLevering(s) && s.levering) r.aandachtspunten.push(s.levering === 'eigen' ? 'De klant levert zelf de beltrafo.' : 'ElektroKlik levert de standaard beltrafo.');
    if (s.voltage === 'onbekend') r.aandachtspunten.push('Voltage van de beltrafo onbekend: controleren aan de hand van de foto.' + (s.trafoNietVindbaar ? ' De klant kan de beltrafo niet vinden of niet goed zien.' : ''));
    if (s.voltage === 'hoger') r.aandachtspunten.push('De klant gaf aan dat de beltrafo meer dan 24 volt levert: controleren.');
    if (r.modus === 'vast' || r.modus === 'vanaf') r.btw = Math.round(r.min * config.btwPercentage / (100 + config.btwPercentage) * 100) / 100;
    if (r.modus === 'opMaat' || r.modus === 'onvolledig' || r.modus === 'leeg') { r.min = r.modus === 'opMaat' ? null : 0; r.max = null; }
    r.categorie = r.modus === 'opMaat' ? 'offerte_op_maat' : (CATEGORIE[r.tarief] || null);
    return r;
  }
  /** Meerprijs als ElektroKlik de beltrafo levert (verschil tussen de twee tarieven van deze route). */
  function leveringMeerprijs(config, staat) {
    var T = config.tarieven, s = schoon(staat), a = s.werk === 'trafo' ? [T.trafo, T.trafoEigen] : [T.deurbelTrafo, T.deurbelTrafoEigen];
    return a[0] && a[1] && a[0].prijs != null && a[1].prijs != null ? a[0].prijs - a[1].prijs : null;
  }

  function merkTekst(s) { if (s.merk === 'anders') return s.merkAnders ? 'Ander merk: ' + s.merkAnders : 'Ander merk'; if (s.merk === 'onbekend' && (s.werk === 'trafo' || s.werk === 'controle')) return 'Weet ik niet'; return LAB.merk[s.merk] || '–'; }
  /** Gekozen antwoorden als leesbare regels [vraag, antwoord] (configurator, e-mail en beheer). */
  function keuzes(config, staat) {
    var s = schoon(staat), rij = [], v = velden(s);
    rij.push(['Werkzaamheden', WERK[s.werk] || '–']);
    if (v.indexOf('heeftDeurbel') > -1) rij.push(['Videodeurbel al in huis', LAB.heeftDeurbel[s.heeftDeurbel] || '–']);
    if (v.indexOf('probleem') > -1) rij.push(['Probleem', s.probleem === 'anders' ? 'Anders: ' + (s.probleemAnders || '–') : (LAB.probleem[s.probleem] || '–')]);
    if (v.indexOf('trafoAanwezig') > -1) rij.push(['Beltrafo aanwezig', LAB.trafoAanwezig[s.trafoAanwezig] || '–']);
    if (v.indexOf('merk') > -1) rij.push([s.werk === 'trafo' ? 'Beltrafo bedoeld voor' : 'Merk videodeurbel', merkTekst(s)]);
    if (s.model) rij.push(['Model of typenummer', s.model]);
    if (v.indexOf('aansluiting') > -1) rij.push(['Aansluiting', LAB.aansluiting[s.aansluiting] || '–']);
    if (v.indexOf('aangesloten') > -1) rij.push(['Nu aangesloten', LAB.aangesloten[s.aangesloten] || '–']);
    if (v.indexOf('bedrading') > -1) rij.push(['Bedrading bij de voordeur', LAB.bedrading[s.bedrading] || '–']);
    if (v.indexOf('afstand') > -1) rij.push(['Afstand meterkast–voordeur', LAB.afstand[s.afstand] || '–']);
    if (v.indexOf('voltage') > -1) rij.push(['Voltage beltrafo', (LAB.voltage[s.voltage] || '–') + (s.trafoNietVindbaar ? ' (beltrafo niet vindbaar of niet zichtbaar)' : '')]);
    if (v.indexOf('levering') > -1) rij.push(['Levering beltrafo', LAB.levering[s.levering] || '–']);
    if (v.indexOf('situatie') > -1) rij.push(['Huidige situatie', LAB.situatie[s.situatie] || '–']);
    if (s.toelichting) rij.push(['Toelichting', s.toelichting]);
    return rij;
  }
  /** Korte omschrijving van het werk, bijvoorbeeld als titel van een offerte. */
  function omschrijving(config, staat) {
    var s = schoon(staat), r = bereken(config, s);
    if (r.modus === 'vast' || r.modus === 'vanaf') return r.regels[0].label;
    return WERK[s.werk] || 'Videodeurbel of beltrafo';
  }
  /** Korte tekst voor de prijsbalk, de e-mail en het beheer. */
  function prijsTekst(r) {
    if (!r || r.modus === 'leeg' || r.modus === 'onvolledig') return '';
    if (r.modus === 'opMaat') return 'Offerte op maat';
    if (r.modus === 'vanaf') return 'Vanaf ' + euro(r.min);
    return euro(r.min);
  }

  return { leegeStaat: leegeStaat, schoon: schoon, velden: velden, nieuweBedrading: nieuweBedrading, vraagVoltage: vraagVoltage, vraagLevering: vraagLevering, leveringMeerprijs: leveringMeerprijs, bereken: bereken, keuzes: keuzes, omschrijving: omschrijving, prijsTekst: prijsTekst, euro: euro, LAB: LAB, WERK: WERK };
});
