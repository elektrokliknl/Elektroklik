/* ElektroKlik – videodeurbel- en beltrafoconfigurator
 * Zelfde huisstijl en werkwijze als de Perilex-configurator (assets/kookgroep/configurator.css).
 * Routes en stappen:
 *   deurbel      : werk → deurbel → aansluiting → (beltrafo, niet bij accu) → foto's → gegevens
 *   deurbelTrafo : werk → deurbel → bedrading → foto's → gegevens
 *   trafo        : werk → beltrafo → foto's → gegevens
 *   controle     : werk → probleem → uw videodeurbel → foto's → gegevens
 *   weetniet     : werk → uw situatie → foto's → gegevens
 * Prijzen: assets/deurbel/config.json, berekening: assets/deurbel/prijs.js.
 * Herkomst (kanaal, klik-ID's) wordt site-breed bewaard door script.js.
 * Aanvragen gaan via hetzelfde Formspree-formulier als de rest van de website, met foto's als bijlage.
 */
(function () {
  'use strict';
  var root = document.getElementById('deurbel');
  if (!root) return;
  var BASE = root.getAttribute('data-base') || '../../assets/deurbel/';
  var C = null, S = DBPrijs.leegeStaat(), FILES = [], stap = 'werk', bezocht = { werk: true }, verzonden = false, gestart = false;
  var G = { voornaam: '', achternaam: '', email: '', telefoon: '', postcode: '', huisnummer: '', opmerkingen: '', akkoord: false };
  var STORE = 'ek_deurbel_v1', MAX_PER_SOORT = 3, MAX_ROUTE = 6, MAX_MB = 20;
  var NAMEN = { werk: 'Werkzaamheden', deurbel: 'Uw videodeurbel', aansluiting: 'Aansluiting', bedrading: 'Bedrading', voltage: 'Beltrafo', trafo: 'Beltrafo', probleem: 'Probleem', huidig: 'Uw videodeurbel', situatie: 'Uw situatie', fotos: 'Foto’s', gegevens: 'Gegevens' };
  var GONG = 'Tijdens de installatie controleert onze monteur of uw bestaande binnenbel (gong) gebruikt kan blijven worden. Indien dit niet mogelijk is, kan het nodig zijn om afzonderlijk een compatibele draadloze gong voor uw videodeurbel aan te schaffen.';
  var BEDRADING = 'Omdat er nieuwe bedrading moet worden aangelegd, ontvangt u een vrijblijvende offerte op maat.';
  var NOOT = 'Inclusief btw en voorrijkosten binnen ons standaardwerkgebied.';
  var NOOT_BEDRADING = 'Voor het aanleggen van nieuwe bedrading ontvangt u een vrijblijvende offerte op maat.';
  /* Directe links naar een route, bijvoorbeeld /videodeurbel-installeren/#beltrafo (geen aparte pagina's) */
  var ROUTES = { installatie: 'deurbel', 'complete-installatie': 'deurbelTrafo', beltrafo: 'trafo', storing: 'controle' };
  var VOLT_UITLEG = 'Het voltage staat meestal vermeld op de beltrafo in uw meterkast. Weet u het niet? Stuur dan een foto mee, dan controleren wij dit voor u.';
  var FOTOS = {
    voordeur: { label: 'Foto van de plek bij de voordeur', uitleg: 'De plek waar de videodeurbel komt of nu zit.' },
    beltrafo: { label: 'Foto van de beltrafo met leesbare gegevens', uitleg: 'De beltrafo zit meestal in de meterkast. Zorg dat de tekst op de beltrafo leesbaar is. U hoeft niets open te maken of los te halen.' },
    meterkast: { label: 'Overzichtsfoto van de meterkast', uitleg: 'De hele meterkast in beeld. U hoeft niets open te schroeven.' },
    kabelroute: { label: 'Foto’s van de mogelijke kabelroute', uitleg: 'Maak indien mogelijk enkele foto’s van de route tussen de meterkast en de voordeur, zodat wij kunnen beoordelen hoe de bedrading kan worden aangelegd.' },
    deurbel: { label: 'Foto van de videodeurbel', uitleg: 'De videodeurbel zoals die nu bij de voordeur hangt.' },
    foutmelding: { label: 'Screenshot van de foutmelding', uitleg: 'Bijvoorbeeld een melding in de app van uw videodeurbel.' }
  };
  var IKOON = {
    deurbel: '<rect x="15" y="6" width="18" height="36" rx="7"/><circle cx="24" cy="17" r="4.5"/><circle cx="24" cy="32" r="3"/>',
    deurbelTrafo: '<rect x="5" y="9" width="15" height="30" rx="6"/><circle cx="12.5" cy="18" r="3.5"/><circle cx="12.5" cy="30" r="2.5"/><rect x="26" y="14" width="17" height="22" rx="3"/><path d="M31 21h7M31 26h7M31 31h4"/>',
    trafo: '<rect x="11" y="9" width="26" height="30" rx="4"/><path d="M17 17h14M17 23h14M17 29h8"/><path d="M16 39v4M32 39v4"/>',
    controle: '<rect x="9" y="6" width="16" height="32" rx="6"/><circle cx="17" cy="15" r="3.5"/><circle cx="31" cy="30" r="8"/><path d="m37 36 6 6"/>',
    weetniet: '<circle cx="24" cy="24" r="17"/><path d="M19 19a5 5 0 1 1 7 4.6c-1.3.6-2 1.5-2 2.9V29"/><circle cx="24" cy="34.5" r="1.4" fill="currentColor" stroke="none"/>'
  };
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  /* Meting: alleen route, stap en prijs, nooit namen, adressen, foto's of vrije tekst. Google Consent Mode en de
     Meta-pixel houden zich aan de cookiekeuze van de bezoeker. */
  var track = function (ev, p) { try { if (typeof window.gtag === 'function') window.gtag('event', ev, Object.assign({ doorbell_kanaal: kanaal() }, p || {})); } catch (e) {} };
  function kanaal() { try { return sessionStorage.getItem('ek_kanaal') || 'direct'; } catch (e) { return 'onbekend'; } }
  var schoon = function () { return DBPrijs.schoon(S); };

  /* ---------- Stappen per route ---------- */
  function stappen() {
    if (S.werk === 'deurbel') return ['werk', 'deurbel', 'aansluiting'].concat(S.aansluiting === 'accu' ? [] : ['voltage']).concat(['fotos', 'gegevens']);
    if (S.werk === 'deurbelTrafo') return ['werk', 'deurbel', 'bedrading', 'fotos', 'gegevens'];
    if (S.werk === 'trafo') return ['werk', 'trafo', 'fotos', 'gegevens'];
    if (S.werk === 'controle') return ['werk', 'probleem', 'huidig', 'fotos', 'gegevens'];
    if (S.werk === 'weetniet') return ['werk', 'situatie', 'fotos', 'gegevens'];
    return ['werk'];
  }
  function index() { return Math.max(0, stappen().indexOf(stap)); }

  /* ---------- Bouwstenen ---------- */
  function fout(id, tekst) { return '<p class="kg-fout" id="kgf-' + id + '" hidden>' + esc(tekst || 'Maak een keuze om verder te gaan.') + '</p>'; }
  function pillen(naam, vraag, keuzes, uitleg) {
    return '<fieldset class="kg-vraag" id="kgq-' + naam + '"><legend>' + esc(vraag) + '</legend>' + (uitleg ? '<p class="kg-uitleg">' + uitleg + '</p>' : '') +
      '<div class="kg-pillen">' + keuzes.map(function (k) {
        return '<label class="kg-pil"><input type="radio" name="' + naam + '" value="' + esc(k[0]) + '"' + (S[naam] === k[0] ? ' checked' : '') + '><span>' + esc(k[1]) + '</span></label>';
      }).join('') + '</div>' + fout(naam) + '</fieldset>';
  }
  function tekstveld(id, label, waarde, ph, optioneel) {
    return '<div class="kg-vraag"><label class="kg-label" for="db-' + id + '">' + esc(label) + (optioneel ? ' <span class="kg-opt">(optioneel)</span>' : '') + '</label>' +
      '<input class="kg-invoer" type="text" id="db-' + id + '" data-veld="' + id + '" maxlength="120" value="' + esc(waarde) + '"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></div>';
  }
  function melding(soort, html) { return '<div class="kg-melding kg-' + soort + '">' + html + '</div>'; }
  function opties(naam, ids) { var L = DBPrijs.LAB[naam]; return ids.map(function (id) { return [id, L[id]]; }); }
  function merkVraag(vraag, metTraditioneel, onbekendLabel) {
    var ids = ['eufy', 'ring', 'nest'].concat(metTraditioneel ? ['traditioneel'] : []).concat(['anders', 'onbekend']);
    var keuzes = ids.map(function (id) { return [id, id === 'onbekend' ? onbekendLabel : DBPrijs.LAB.merk[id]]; });
    return pillen('merk', vraag, keuzes) + (S.merk === 'anders' ? tekstveld('merkAnders', 'Welk merk?', S.merkAnders, 'Merk van de videodeurbel') : '') +
      tekstveld('model', 'Model of typenummer', S.model, 'Bijvoorbeeld het typenummer op de doos', true);
  }
  function afstandVraag() {
    return melding('info', esc(BEDRADING)) + pillen('afstand', 'Wat is ongeveer de afstand tussen de meterkast en de voordeur?', opties('afstand', ['tot3', '3-5', '5-10', '10+', 'onbekend']));
  }
  function leveringVraag() {
    var meer = DBPrijs.leveringMeerprijs(C, S), toon = meer && !DBPrijs.nieuweBedrading(S);
    return pillen('levering', 'Wie levert de nieuwe beltrafo?', [['eigen', DBPrijs.LAB.levering.eigen], ['ek', DBPrijs.LAB.levering.ek + (toon ? ' (+ ' + DBPrijs.euro(meer) + ')' : '')]]);
  }
  function voltageVraag(metGeen) {
    var ids = ['15-24', 'lager', 'hoger'].concat(metGeen ? ['geen'] : []).concat(['onbekend']);
    var h = pillen('voltage', 'Hoeveel volt levert uw huidige beltrafo?', opties('voltage', ids), esc(VOLT_UITLEG)) +
      '<figure class="db-voorbeeld"><img src="' + BASE + 'voorbeeld-beltrafo.webp" alt="Beltrafo in een meterkast. Het voltage (8, 12 en 24 volt) staat op het etiket en is oranje omkaderd." width="640" height="480"><figcaption>Voorbeeld uit een meterkast: op deze beltrafo staat het voltage (8, 12 en 24 V) op het etiket. Op uw beltrafo kan het er anders uitzien.</figcaption></figure>';
    if (S.voltage === 'onbekend') h += melding('info', 'Geen probleem. Stuur in de volgende stap een foto van uw beltrafo mee, dan controleren wij het voltage voor u.');
    if (S.voltage === 'lager' && S.werk === 'deurbel') h += melding('info', 'Bij minder dan 15 volt rekenen wij met het plaatsen van een nieuwe beltrafo.') + leveringVraag();
    return h;
  }

  /* ---------- Stappen ---------- */
  function stapWerk() {
    var k = ['deurbel', 'deurbelTrafo', 'trafo', 'controle', 'weetniet'];
    return '<h3 class="kg-titel" tabindex="-1">Wat wilt u laten uitvoeren?</h3><p class="kg-intro">Kies de werkzaamheden die het beste bij uw situatie passen.</p>' +
      '<fieldset class="kg-vraag" id="kgq-werk"><legend class="db-sr">Werkzaamheden</legend><div class="kg-keuzes db-keuzes">' + k.map(function (id) {
        return '<label class="kg-keuze"><input type="radio" name="werk" value="' + id + '"' + (S.werk === id ? ' checked' : '') + '><span class="kg-kaart db-kaart"><svg class="db-ikoon" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + IKOON[id] + '</svg><span class="kg-kt">' + esc(DBPrijs.WERK[id]) + '</span></span></label>';
      }).join('') + '</div>' + fout('werk') + '</fieldset>';
  }
  function stapDeurbel() {
    return '<h3 class="kg-titel" tabindex="-1">Heeft u de videodeurbel al?</h3>' +
      pillen('heeftDeurbel', 'Heeft u de videodeurbel al?', opties('heeftDeurbel', ['ja', 'nee'])) +
      merkVraag('Welk merk?', false, DBPrijs.LAB.merk.onbekend) +
      '<p class="kg-uitleg">U kiest en levert de videodeurbel zelf. De videodeurbel is niet in de prijs inbegrepen.</p>';
  }
  function stapAansluiting() {
    var h = '<h3 class="kg-titel" tabindex="-1">Hoe wilt u de videodeurbel laten aansluiten?</h3>' +
      pillen('aansluiting', 'Hoe wilt u de videodeurbel laten aansluiten?', opties('aansluiting', ['bestaand', 'nieuw', 'accu', 'onbekend']));
    if (S.aansluiting === 'nieuw') h += afstandVraag();
    return h;
  }
  function stapBedrading() {
    var h = '<h3 class="kg-titel" tabindex="-1">Is er al deurbeldrading aanwezig bij de voordeur?</h3>' +
      pillen('bedrading', 'Is er al deurbeldrading aanwezig bij de voordeur?', opties('bedrading', ['ja', 'nee', 'onbekend']));
    if (S.bedrading === 'nee') h += afstandVraag();
    return h + leveringVraag();
  }
  function stapVoltage() { return '<h3 class="kg-titel" tabindex="-1">Uw beltrafo</h3>' + voltageVraag(true); }
  function stapTrafo() {
    var h = '<h3 class="kg-titel" tabindex="-1">Is er momenteel een beltrafo aanwezig?</h3>' +
      pillen('trafoAanwezig', 'Is er momenteel een beltrafo aanwezig?', opties('trafoAanwezig', ['vervangen', 'nieuw', 'onbekend']));
    if (S.trafoAanwezig === 'nieuw') {
      h += pillen('bedrading', 'Is er al deurbeldrading aanwezig tussen de meterkast en de voordeur?', opties('bedrading', ['ja', 'nee', 'onbekend']));
      if (S.bedrading === 'nee') h += afstandVraag();
    }
    return h + leveringVraag() + merkVraag('Voor welke deurbel is de beltrafo bedoeld?', true, 'Weet ik niet');
  }
  function stapProbleem() {
    return '<h3 class="kg-titel" tabindex="-1">Wat is het probleem?</h3>' +
      pillen('probleem', 'Wat is het probleem?', opties('probleem', ['stroom', 'accu', 'gong', 'uitval', 'verbinding']).concat([['anders', 'Anders, namelijk …']])) +
      (S.probleem === 'anders' ? tekstveld('probleemAnders', 'Omschrijf het probleem', S.probleemAnders, 'Wat gaat er mis?') : '');
  }
  function stapHuidig() {
    var h = '<h3 class="kg-titel" tabindex="-1">Welke videodeurbel heeft u?</h3>' + merkVraag('Welke videodeurbel heeft u?', false, 'Weet ik niet') +
      pillen('aangesloten', 'Hoe is de videodeurbel momenteel aangesloten?', opties('aangesloten', ['bedraad', 'accu', 'onbekend']));
    if (DBPrijs.vraagVoltage(S)) h += voltageVraag(false);
    return h;
  }
  function stapSituatie() {
    return '<h3 class="kg-titel" tabindex="-1">Wat is uw huidige situatie?</h3>' +
      pillen('situatie', 'Wat is uw huidige situatie?', opties('situatie', ['traditioneel', 'draadloos', 'video', 'geen', 'onbekend'])) +
      '<div class="kg-vraag"><label class="kg-label" for="db-toelichting">Toelichting <span class="kg-opt">(optioneel)</span></label><textarea class="kg-invoer" id="db-toelichting" data-veld="toelichting" rows="3" maxlength="600" placeholder="Wat wilt u graag laten doen?">' + esc(S.toelichting) + '</textarea></div>';
  }

  /* ---------- Foto's ---------- */
  function fotoSoorten() {
    var s = schoon(), nb = DBPrijs.nieuweBedrading(s), l = [];
    var add = function (id, label, verplicht) { l.push({ id: id, label: label || FOTOS[id].label, verplicht: !!verplicht }); };
    var trafoVerplicht = s.voltage === 'onbekend' && !s.trafoNietVindbaar;
    if (s.werk === 'deurbel') { add('voordeur'); if (DBPrijs.vraagVoltage(s) && s.voltage !== 'geen') add('beltrafo', null, trafoVerplicht); if (nb) { add('meterkast'); add('kabelroute'); } }
    if (s.werk === 'deurbelTrafo') { add('voordeur'); add('meterkast'); add('beltrafo', 'Foto van de bestaande beltrafo, indien aanwezig'); if (nb) add('kabelroute'); }
    if (s.werk === 'trafo') { add('meterkast'); if (s.trafoAanwezig !== 'nieuw') add('beltrafo', 'Foto van de bestaande beltrafo, indien aanwezig'); if (nb) { add('voordeur', 'Foto van de voordeur'); add('kabelroute'); } }
    if (s.werk === 'controle') { add('deurbel'); if (DBPrijs.vraagVoltage(s)) add('beltrafo', null, trafoVerplicht); add('foutmelding', 'Eventueel een screenshot van de foutmelding'); }
    if (s.werk === 'weetniet') { add('voordeur'); add('meterkast'); add('beltrafo', 'Foto van de beltrafo, indien aanwezig'); add('kabelroute', 'Eventueel foto’s van de mogelijke kabelroute'); }
    return l;
  }
  function maxVoor(id) { return id === 'kabelroute' ? MAX_ROUTE : MAX_PER_SOORT; }
  function uploadBlok(f) {
    var mijn = FILES.filter(function (x) { return x.soort === f.id; });
    return '<div class="kg-upload" id="dbu-' + f.id + '-blok"><p class="kg-label">' + esc(f.label) + ' <span class="kg-opt">(' + (f.verplicht ? 'verplicht' : 'optioneel') + ')</span></p><p class="kg-uitleg">' + esc(FOTOS[f.id].uitleg) + '</p>' +
      '<input type="file" class="kg-file" id="kgu-' + f.id + '" data-soort="' + f.id + '" accept="image/*,.heic,.heif" multiple>' +
      '<label for="kgu-' + f.id + '" class="kg-knop kg-knop-licht">' + (mijn.length ? 'Nog een foto toevoegen' : 'Maak of kies een foto') + '</label>' +
      (mijn.length ? '<ul class="kg-fotos">' + mijn.map(function (x) { var i = FILES.indexOf(x); return '<li>' + (x.preview ? '<img src="' + x.preview + '" alt="">' : '') + '<span>' + esc(x.naam) + (x.file ? '' : ' (bezig…)') + '</span><button type="button" class="kg-link" data-wisfoto="' + i + '">Verwijderen</button></li>'; }).join('') + '</ul>' : '') +
      (f.verplicht ? fout('foto-' + f.id, 'Voeg een foto van uw beltrafo toe, of geef hieronder aan dat u de beltrafo niet kunt vinden of niet goed kunt zien.') : '') + '</div>';
  }
  function stapFotos() {
    var s = schoon(), l = fotoSoorten();
    return '<h3 class="kg-titel" tabindex="-1">Foto’s van uw situatie</h3><p class="kg-intro">Met een paar foto’s kunnen wij uw situatie goed beoordelen. JPG, PNG of HEIC, maximaal ' + MAX_MB + ' MB per foto. Op uw telefoon kunt u de foto direct maken.</p>' +
      '<div class="kg-fotoblok">' + l.map(uploadBlok).join('') + '</div>' +
      (s.voltage === 'onbekend' && DBPrijs.vraagVoltage(s) ? '<label class="kg-check"><input type="checkbox" id="db-nietvindbaar"' + (S.trafoNietVindbaar ? ' checked' : '') + '><span>Ik kan de beltrafo niet vinden of niet goed zien.</span></label>' : '');
  }

  /* ---------- Gegevens ---------- */
  function veld(id, label, type, opt) {
    opt = opt || {};
    return '<div class="kg-veld' + (opt.vol ? ' kg-vol' : '') + '"><label class="kg-label" for="kg-' + id + '">' + label + (opt.optioneel ? ' <span class="kg-opt">(optioneel)</span>' : '') + '</label>' +
      (type === 'textarea' ? '<textarea class="kg-invoer" id="kg-' + id + '" rows="3" placeholder="' + esc(opt.ph || '') + '">' + esc(G[id]) + '</textarea>'
        : '<input class="kg-invoer" type="' + type + '" id="kg-' + id + '" value="' + esc(G[id]) + '"' + (opt.ac ? ' autocomplete="' + opt.ac + '"' : '') + (opt.im ? ' inputmode="' + opt.im + '"' : '') + (opt.ph ? ' placeholder="' + esc(opt.ph) + '"' : '') + '>') +
      '<p class="kg-fout" id="kge-' + id + '" hidden></p></div>';
  }
  function stapGegevens(r) {
    return '<h3 class="kg-titel" tabindex="-1">Uw gegevens</h3><p class="kg-intro">Vrijblijvend aanvragen, zonder betaalverplichting. Wij bekijken uw antwoorden en foto’s en sturen u een offerte.</p>' +
      overzicht(r) +
      '<div class="kg-velden">' + veld('voornaam', 'Voornaam', 'text', { ac: 'given-name' }) + veld('achternaam', 'Achternaam', 'text', { ac: 'family-name' }) +
      veld('email', 'E-mailadres', 'email', { ac: 'email', im: 'email' }) + veld('telefoon', 'Telefoonnummer', 'tel', { ac: 'tel', im: 'tel' }) +
      veld('postcode', 'Postcode', 'text', { ac: 'postal-code', ph: '1234 AB' }) + veld('huisnummer', 'Huisnummer en toevoeging', 'text', { ph: '12 A' }) +
      veld('opmerkingen', 'Opmerkingen', 'textarea', { vol: true, optioneel: true, ph: 'Bijvoorbeeld een gewenste periode of andere bijzonderheden.' }) + '</div>' +
      '<input type="text" id="kg-gotcha" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">' +
      '<label class="kg-check"><input type="checkbox" id="kg-akkoord"' + (G.akkoord ? ' checked' : '') + '><span>Ik ga ermee akkoord dat ElektroKlik mijn gegevens gebruikt om mijn aanvraag te behandelen, zoals beschreven in de <a href="/privacyverklaring/" target="_blank" rel="noopener">privacyverklaring</a>.</span></label>' +
      '<p class="kg-fout" id="kge-akkoord" hidden>Geef toestemming om uw aanvraag te kunnen behandelen.</p><div id="kg-verzendfout" role="alert"></div>';
  }
  function fotoTekst() { var l = verstuurbareFotos(); return l.length ? l.map(function (f) { return FOTOS[f.soort].label; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', ') + ' (' + l.length + ')' : 'Geen'; }
  function overzicht(r) {
    return '<div class="kg-overzicht"><p class="kg-label">Uw keuzes</p><dl>' + DBPrijs.keuzes(C, S).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') +
      '<div><dt>Foto’s</dt><dd>' + esc(fotoTekst()) + '</dd></div></dl>' +
      '<p class="kg-label" style="margin-top:14px">Prijsindicatie</p>' + prijsTabel(r) + redenTekst(r) +
      '<p class="kg-uitleg" style="margin-top:8px">Dit is een prijsindicatie, geen definitieve technische goedkeuring. Wij controleren vooraf uw situatie aan de hand van uw antwoorden en foto’s.</p>' +
      '<p style="margin:8px 0 0"><button type="button" class="kg-link" data-ga="werk">Keuzes aanpassen</button></p></div>';
  }
  function redenTekst(r) {
    if (r.modus !== 'opMaat') return '';
    return '<p class="kg-uitleg" style="margin:6px 0 0">' + esc(r.reden === 'bedrading' ? BEDRADING : 'Wij bekijken uw situatie en sturen u een vrijblijvende offerte op maat.') + '</p>';
  }
  function bedrag(x) { return x.min === null ? 'Offerte op maat' : DBPrijs.euro(x.min); }
  function prijsTabel(r) {
    if (r.modus === 'leeg' || r.modus === 'onvolledig') return '<p class="kg-uitleg">Beantwoord de vragen om uw prijsindicatie te zien.</p>';
    return '<table class="kg-tabel"><tbody>' + r.regels.map(function (x) { return '<tr><td>' + esc(x.label) + (x.toelichting && x.min !== null ? '<small>' + esc(x.toelichting) + '</small>' : '') + '</td><td>' + esc(bedrag(x)) + '</td></tr>'; }).join('') +
      '<tr class="kg-tot"><td>' + (r.modus === 'vast' || r.modus === 'vanaf' ? 'Totaal inclusief btw en voorrijkosten' : 'Totaal') + '</td><td>' + esc(DBPrijs.prijsTekst(r)) + '</td></tr></tbody></table>' +
      (r.modus === 'vast' || r.modus === 'vanaf' ? '<p class="kg-uitleg" style="margin:4px 0 0">' + (r.modus === 'vast' ? 'Waarvan ' + C.btwPercentage + '% btw: € ' + r.btw.toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '. ' : '') + 'De videodeurbel zelf is niet inbegrepen.' + (r.modus === 'vanaf' ? ' Eventuele aanvullende werkzaamheden en materialen bespreken wij vooraf met u.' : '') + '</p>' : '');
  }

  /* ---------- Weergave ---------- */
  function render(focus) {
    var r = DBPrijs.bereken(C, S);
    var html = ({ werk: stapWerk, deurbel: stapDeurbel, aansluiting: stapAansluiting, bedrading: stapBedrading, voltage: stapVoltage, trafo: stapTrafo, probleem: stapProbleem, huidig: stapHuidig, situatie: stapSituatie, fotos: stapFotos, gegevens: function () { return stapGegevens(r); } })[stap]();
    $('kg-stap').innerHTML = html;
    var l = stappen(), i = index();
    $('kg-voortgang').innerHTML = '<p class="kg-telling">Stap ' + (i + 1) + (S.werk ? ' van ' + l.length : '') + ': ' + NAMEN[stap] + '</p><div class="kg-balk"><span style="width:' + (S.werk ? (i + 1) / l.length * 100 : 8) + '%"></span></div>' +
      (S.werk ? '<ol class="kg-stappen">' + l.map(function (s, j) { var kan = bezocht[s] && j !== i; return '<li class="' + (j < i ? 'klaar' : (j === i ? 'nu' : '')) + '">' + (kan ? '<button type="button" data-ga="' + s + '">' + NAMEN[s] + '</button>' : NAMEN[s]) + '</li>'; }).join('') + '</ol>' : '');
    $('kg-vorige').hidden = i === 0;
    $('kg-volgende').textContent = stap === 'gegevens' ? 'Vrijblijvende offerte aanvragen' : 'Volgende stap';
    $('db-gong').hidden = !S.werk;
    prijsbalk(r);
    if (focus) { var t = $('kg-stap').querySelector('.kg-titel'); if (t) t.focus({ preventScroll: true }); var top = root.getBoundingClientRect().top + window.scrollY - 90; if (window.scrollY > top) window.scrollTo({ top: top, behavior: 'smooth' }); }
    bewaar();
  }
  function prijsbalk(r) {
    var t = { leeg: 'Kies wat u wilt laten uitvoeren', onvolledig: 'Beantwoord de vragen', opMaat: 'Offerte op maat' }[r.modus] || DBPrijs.prijsTekst(r);
    $('kg-prijs').textContent = t;
    $('kg-prijslabel').textContent = r.modus === 'opMaat' ? (r.reden === 'bedrading' ? 'Nieuwe bedrading nodig' : 'Wij maken een vrijblijvende offerte') : 'Uw prijsindicatie';
    $('db-prijsnoot').textContent = r.modus === 'opMaat' && r.reden === 'bedrading' ? NOOT_BEDRADING : NOOT;
    meetPrijs(r);
    $('kg-opbouwknop').hidden = r.modus === 'leeg' || r.modus === 'onvolledig';
    $('kg-opbouw').innerHTML = prijsTabel(r) + redenTekst(r);
  }

  /* ---------- Validatie en navigatie ---------- */
  var VERPLICHT = {
    werk: function () { return ['werk']; },
    deurbel: function () { return ['heeftDeurbel', 'merk']; },
    aansluiting: function () { return ['aansluiting'].concat(S.aansluiting === 'nieuw' ? ['afstand'] : []); },
    bedrading: function () { return ['bedrading'].concat(S.bedrading === 'nee' ? ['afstand'] : []).concat(['levering']); },
    voltage: function () { return ['voltage'].concat(DBPrijs.vraagLevering(S) ? ['levering'] : []); },
    trafo: function () { return ['trafoAanwezig'].concat(S.trafoAanwezig === 'nieuw' ? ['bedrading'] : []).concat(DBPrijs.nieuweBedrading(S) ? ['afstand'] : []).concat(['levering', 'merk']); },
    probleem: function () { return ['probleem']; },
    huidig: function () { return ['merk', 'aangesloten'].concat(DBPrijs.vraagVoltage(S) ? ['voltage'] : []); },
    situatie: function () { return ['situatie']; },
    fotos: function () { return []; },
    gegevens: function () { return []; }
  };
  function controleer() {
    var eerste = null, s = schoon();
    VERPLICHT[stap]().forEach(function (v) {
      var leeg = !s[v];
      var e = $('kgf-' + v); if (e) e.hidden = !leeg;
      if (leeg && !eerste) eerste = document.querySelector('#kgq-' + v + ' input');
    });
    if (stap === 'fotos') fotoSoorten().forEach(function (f) {
      if (!f.verplicht) return;
      var leeg = !FILES.some(function (x) { return x.soort === f.id; }), e = $('kgf-foto-' + f.id); if (e) e.hidden = !leeg;
      if (leeg && !eerste) eerste = $('dbu-' + f.id + '-blok');
    });
    if (eerste) { if (eerste.focus && eerste.tagName === 'INPUT') eerste.focus({ preventScroll: true }); eerste.scrollIntoView({ block: 'center', behavior: 'smooth' }); return false; }
    return true;
  }
  var REGELS = {
    voornaam: function (v) { return v ? '' : 'Vul uw voornaam in.'; },
    achternaam: function (v) { return v.length >= 2 ? '' : 'Vul uw achternaam in.'; },
    email: function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Vul een geldig e-mailadres in, bijvoorbeeld naam@voorbeeld.nl.'; },
    telefoon: function (v) { var t = v.replace(/[\s\-()]/g, ''); return /^(\+31|0031|0)[1-9]\d{8}$/.test(t) || /^\+\d{9,15}$/.test(t) ? '' : 'Vul een geldig telefoonnummer in, bijvoorbeeld 06 12345678.'; },
    postcode: function (v) { return /^[1-9]\d{3}\s?[a-zA-Z]{2}$/.test(v) ? '' : 'Vul een geldige postcode in, bijvoorbeeld 3811 AB.'; },
    huisnummer: function (v) { return /^\d+/.test(v) ? '' : 'Vul uw huisnummer in.'; }
  };
  function leesGegevens() { Object.keys(G).forEach(function (k) { var el = $('kg-' + k); if (el) G[k] = el.type === 'checkbox' ? el.checked : el.value; }); }
  function zetFout(id, msg) { var e = $('kge-' + id), i = $('kg-' + id); if (e) { e.hidden = !msg; e.textContent = msg || ''; } if (i) i.setAttribute('aria-invalid', msg ? 'true' : 'false'); return !msg; }
  function controleerGegevens() {
    leesGegevens(); var eerste = null;
    Object.keys(REGELS).forEach(function (k) { var m = REGELS[k](String(G[k] || '').trim()); zetFout(k, m); if (m && !eerste) eerste = k; });
    if (!zetFout('akkoord', G.akkoord ? '' : 'Geef toestemming om uw aanvraag te kunnen behandelen.') && !eerste) eerste = 'akkoord';
    if (eerste) { var el = $('kg-' + eerste); if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } return false; }
    return true;
  }
  function naar(key) {
    if (stap === 'gegevens') leesGegevens();
    stap = key; bezocht[key] = true; render(true);
    if (key === 'gegevens' && !gemeten.compleet) { gemeten.compleet = true; var r = DBPrijs.bereken(C, S); track('doorbell_config_completed', meetData(r)); }
  }
  function volgende() {
    if (stap === 'gegevens') { if (controleerGegevens()) verstuur(); return; }
    if (!controleer()) return;
    var l = stappen(), i = index();
    track('doorbell_step_completed', { step_name: NAMEN[stap], step_number: i + 1, doorbell_route: S.werk || undefined });
    naar(l[Math.min(i + 1, l.length - 1)]);
  }
  /* Route, soort aanvraag en (vaste) prijs voor de meting */
  var gemeten = { prijs: '', compleet: false };
  function meetData(r) { return { doorbell_route: S.werk || undefined, doorbell_categorie: r.categorie || undefined, value: r.modus === 'vast' || r.modus === 'vanaf' ? r.min : undefined, currency: 'EUR' }; }
  function meetPrijs(r) {
    var sleutel = r.modus + '|' + (r.tarief || r.reden || '') + '|' + S.werk;
    if (sleutel === gemeten.prijs || r.modus === 'leeg' || r.modus === 'onvolledig') return;
    gemeten.prijs = sleutel;
    if (r.modus === 'opMaat') track('doorbell_quote_required', Object.assign(meetData(r), { reden: r.reden }));
    else track('doorbell_price_calculated', meetData(r));
  }

  /* ---------- Foto's verwerken ---------- */
  function isHeic(f) { return /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name); }
  function verklein(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type) || isHeic(file) || file.type === 'image/gif') return resolve({ file: file, preview: '' });
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var f = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * f); cv.height = Math.round(img.naturalHeight * f);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
        cv.toBlob(function (b) { var out = b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file; resolve({ file: out, preview: URL.createObjectURL(out) }); }, 'image/jpeg', .82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve({ file: file, preview: '' }); };
      img.src = url;
    });
  }
  function voegToe(lijst, soort) {
    var melding = '';
    var werk = Array.prototype.slice.call(lijst).map(function (f) {
      if (FILES.filter(function (x) { return x.soort === soort; }).length >= maxVoor(soort)) { melding = 'U kunt maximaal ' + maxVoor(soort) + ' foto’s per onderdeel toevoegen.'; return null; }
      if (f.size > MAX_MB * 1024 * 1024) { melding = 'Een foto is groter dan ' + MAX_MB + ' MB.'; return null; }
      if (!/^image\//.test(f.type) && !isHeic(f)) { melding = 'Alleen foto’s (JPG, PNG of HEIC) zijn mogelijk.'; return null; }
      var plek = { soort: soort, naam: f.name, preview: '', file: null }; FILES.push(plek);
      return verklein(f).then(function (r) { plek.file = r.file; plek.preview = r.preview; });
    }).filter(Boolean);
    render(false);
    if (melding) alert(melding);
    Promise.all(werk).then(function () { render(false); });
  }
  /* Alleen foto's van onderdelen die bij de huidige keuzes horen */
  function verstuurbareFotos() { var ids = fotoSoorten().map(function (f) { return f.id; }); return FILES.filter(function (f) { return ids.indexOf(f.soort) > -1; }); }

  /* ---------- Versturen ---------- */
  function referentie() {
    var d = new Date(), t = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '', r = new Uint8Array(5); crypto.getRandomValues(r);
    for (var i = 0; i < 5; i++) s += t[r[i] % t.length];
    return 'VD-' + String(d.getFullYear()).slice(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + s;
  }
  function cookieTekst() { var v = null; try { v = localStorage.getItem('ek_consent_v1'); } catch (e) {} return v === 'granted' ? 'Toegestaan (Google kon deze aanvraag meten)' : (v === 'denied' ? 'Geweigerd: alleen noodzakelijk (Google kon deze aanvraag niet meten)' : 'Geen keuze gemaakt (Google kon deze aanvraag niet meten)'); }
  function klikIds() { var o = {}; ['gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign'].forEach(function (k) { try { var v = sessionStorage.getItem('ek_' + k); if (v) o[k] = v; } catch (e) {} }); return o; }
  function formulier(ref, r, metFotos) {
    var fd = new FormData(), add = function (k, v) { fd.append(k, v == null ? '' : String(v)); }, s = schoon(), fotos = verstuurbareFotos();
    var naam = G.voornaam.trim() + ' ' + G.achternaam.trim(), adres = G.postcode.trim().toUpperCase() + ' ' + G.huisnummer.trim();
    add('_subject', 'Offerteaanvraag videodeurbel – ' + naam + ' – ' + ref);
    add('_replyto', G.email.trim()); add('email', G.email.trim()); add('_gotcha', ($('kg-gotcha') || {}).value || '');
    add('Referentie', ref); add('Soort aanvraag', 'Videodeurbel / beltrafo');
    add('Naam', naam); add('Telefoon', G.telefoon.trim()); add('Adres', adres);
    DBPrijs.keuzes(C, s).forEach(function (x) { add(x[0], x[1]); });
    add('Prijsopbouw', r.regels.map(function (x) { return x.label + ': ' + bedrag(x); }).join('\n') || '-');
    add('Prijsindicatie incl. btw', DBPrijs.prijsTekst(r) || 'Offerte op maat');
    if (r.modus === 'opMaat' && r.reden === 'bedrading') add('Let op', BEDRADING);
    add('Aandachtspunten', r.aandachtspunten.join('\n') || '-');
    add('Opmerkingen klant', G.opmerkingen.trim() || '-');
    add('Foto’s', fotos.length ? fotoTekst() : 'Geen (klant kan later mailen of WhatsAppen met de referentie)');
    add('Prijsconfiguratie versie', C.versie); add('Cookies', cookieTekst());
    var ids = klikIds(); if (Object.keys(ids).length) add('Advertentie-ID’s', JSON.stringify(ids));
    add('Herkomst', kanaal());
    add('Configuratie (deurbel)', JSON.stringify({ soort: 'deurbel', ref: ref, versie: C.versie, staat: s, prijs: { modus: r.modus, reden: r.reden, tarief: r.tarief, min: r.min, max: r.max }, fotos: fotos.map(function (f) { return f.soort; }), kanaal: kanaal(), klant: { naam: naam, email: G.email.trim(), telefoon: G.telefoon.trim(), adres: adres } }));
    if (metFotos) fotos.forEach(function (f, i) { if (f.file) fd.append('upload', f.file, (ref + '-' + f.soort + '-' + (i + 1) + '-' + f.file.name).slice(0, 90)); });
    return fd;
  }
  function post(fd) { return fetch(C.formEndpoint, { method: 'POST', body: fd, headers: { Accept: 'application/json' } }).then(function (x) { if (!x.ok) throw new Error('HTTP ' + x.status); }); }
  function verstuur() {
    if (FILES.some(function (f) { return !f.file; })) { alert('Een moment, uw foto’s worden nog verwerkt.'); return; }
    var knop = $('kg-volgende'), r = DBPrijs.bereken(C, S), ref = referentie(), metFotos = verstuurbareFotos().length > 0, fotoFout = false;
    knop.disabled = true; knop.textContent = 'Bezig met versturen…'; $('kg-verzendfout').innerHTML = '';
    post(formulier(ref, r, metFotos)).catch(function (e) { if (!metFotos) throw e; fotoFout = true; return post(formulier(ref, r, false)); }).then(function () {
      verzonden = true; try { localStorage.removeItem(STORE); } catch (e) {}
      meetAanvraag(ref, r);
      klaar(ref, fotoFout, metFotos);
    }).catch(function () {
      knop.disabled = false; knop.textContent = 'Vrijblijvende offerte aanvragen';
      $('kg-verzendfout').innerHTML = melding('warn', '<b>Uw aanvraag kon niet worden verstuurd.</b> Dit ligt niet aan u. Probeer het over een moment opnieuw, of neem direct contact met ons op: <a href="tel:' + esc(C.telefoonLink) + '">bel ' + esc(C.telefoon) + '</a> of <a href="mailto:' + esc(C.email) + '?subject=' + encodeURIComponent('Offerteaanvraag videodeurbel') + '">mail ons</a>.');
      track('doorbell_lead_failed', { doorbell_route: S.werk || undefined });
    });
  }
  /* Een aanvraag telt alleen als Formspree hem heeft ontvangen, en per aanvraagnummer maar één keer
     (GA4, en via GA4 Google Ads; Meta met hetzelfde eventID). */
  function meetAanvraag(ref, r) {
    var k = 'ek_lead_' + ref;
    try { if (localStorage.getItem(k)) return; localStorage.setItem(k, '1'); } catch (e) {}
    var d = Object.assign(meetData(r), { transaction_id: ref });
    track('doorbell_lead_submitted', d);
    track('generate_lead', Object.assign({ lead_type: 'Videodeurbel' }, d));
    try { if (typeof window.fbq === 'function') window.fbq('track', 'Lead', { content_category: 'Videodeurbel', content_name: r.categorie || '', value: d.value, currency: 'EUR' }, { eventID: ref }); } catch (e) {}
  }
  function klaar(ref, fotoFout, metFotos) {
    var wa = C.whatsappLink + '?text=' + encodeURIComponent('Hallo ElektroKlik, hierbij de foto’s voor mijn aanvraag ' + ref + '.');
    root.innerHTML = '<div class="kg-kaartvak kg-klaar"><div class="kg-vink" aria-hidden="true">✓</div><h3 class="kg-titel" tabindex="-1">Bedankt voor uw aanvraag</h3>' +
      '<p>Wij hebben uw aanvraag goed ontvangen. Uw referentie is <b>' + esc(ref) + '</b>.</p>' +
      '<p>Wij bekijken uw gegevens' + (metFotos && !fotoFout ? ' en foto’s' : '') + ' en sturen u binnen 1 werkdag een offerte. Heeft u nog een vraag? Bel <a href="tel:' + esc(C.telefoonLink) + '">' + esc(C.telefoon) + '</a>.</p>' +
      (fotoFout ? melding('warn', 'Uw foto’s konden niet worden meegestuurd. Wilt u ze via <a href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a> of per e-mail aan ' + esc(C.email) + ' sturen, met uw referentie?') :
        (!metFotos ? '<p>Heeft u foto’s van uw beltrafo of voordeur? Stuur ze gerust via <a href="' + esc(wa) + '" target="_blank" rel="noopener">WhatsApp</a>, met uw referentie.</p>' : '')) + '</div>';
    var t = root.querySelector('.kg-titel'); if (t) t.focus({ preventScroll: true });
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- Bewaren ---------- */
  function bewaar() { if (verzonden) return; try { localStorage.setItem(STORE, JSON.stringify({ s: S, g: Object.assign({}, G, { akkoord: false }), stap: stap, bezocht: bezocht, t: Date.now() })); } catch (e) {} }
  function herstel() {
    try {
      var d = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (!d || Date.now() - d.t > 30 * 864e5) return;
      Object.keys(S).forEach(function (k) { if (d.s && d.s[k] !== undefined) S[k] = d.s[k]; });
      Object.keys(G).forEach(function (k) { if (d.g && d.g[k] !== undefined && k !== 'akkoord') G[k] = d.g[k]; });
      bezocht = d.bezocht || { werk: true }; stap = stappen().indexOf(d.stap) > -1 ? d.stap : 'werk';
      if (stap === 'fotos' || stap === 'gegevens') stap = stappen().indexOf('fotos') > -1 ? 'fotos' : 'werk'; // foto's worden niet bewaard
    } catch (e) {}
  }

  /* ---------- Gebeurtenissen ---------- */
  function koppel() {
    root.addEventListener('change', function (e) {
      var t = e.target;
      if (t.classList.contains('kg-file')) { voegToe(t.files, t.getAttribute('data-soort')); t.value = ''; return; }
      if (t.id === 'db-nietvindbaar') { S.trafoNietVindbaar = t.checked; render(false); return; }
      if (t.type === 'radio' && t.name in S) {
        start();
        S[t.name] = t.value;
        if (t.name === 'werk') { bezocht = { werk: true }; track('doorbell_service_selected', { doorbell_route: t.value }); }
        if (t.name === 'voltage' && t.value !== 'onbekend') S.trafoNietVindbaar = false;
        var er = $('kgf-' + t.name); if (er) er.hidden = true;
        var naam = t.name, waarde = t.value; render(false);
        var el = root.querySelector('input[name="' + naam + '"][value="' + waarde + '"]'); if (el) el.focus({ preventScroll: true });
        schuif(naam);
        return;
      }
      if (t.id === 'kg-akkoord') { zetFout('akkoord', ''); leesGegevens(); bewaar(); }
    });
    root.addEventListener('input', function (e) {
      var t = e.target, v = t.getAttribute && t.getAttribute('data-veld');
      if (v) { S[v] = t.value.slice(0, v === 'toelichting' ? 600 : 120); bewaar(); return; }
      if (stap === 'gegevens' && t.id && t.id.indexOf('kg-') === 0) { leesGegevens(); bewaar(); var id = t.id.slice(3); if (t.getAttribute('aria-invalid') === 'true' && REGELS[id] && !REGELS[id](t.value.trim())) zetFout(id, ''); }
    });
    root.addEventListener('click', function (e) {
      var t = e.target;
      var ga = t.closest('[data-ga]'); if (ga) { e.preventDefault(); naar(ga.getAttribute('data-ga')); return; }
      var wf = t.closest('[data-wisfoto]'); if (wf) { var f = FILES[+wf.getAttribute('data-wisfoto')]; if (f && f.preview) URL.revokeObjectURL(f.preview); FILES.splice(+wf.getAttribute('data-wisfoto'), 1); if (stap === 'gegevens') leesGegevens(); render(false); return; }
      if (t.id === 'kg-opbouwknop') { var o = $('kg-opbouw'), open = o.hidden; o.hidden = !open; t.setAttribute('aria-expanded', String(open)); t.textContent = open ? 'Prijsopbouw verbergen' : 'Bekijk prijsopbouw'; return; }
      if (t.id === 'kg-vorige') { var l = stappen(); naar(l[Math.max(index() - 1, 0)]); return; }
      if (t.id === 'kg-volgende') { volgende(); return; }
    });
  }
  function start() { if (!gestart) { gestart = true; track('doorbell_config_start'); } }
  /* Route openen via een link (#installatie, #complete-installatie, #beltrafo, #storing); eerdere antwoorden blijven bewaard */
  function openRoute(hash, scroll) {
    var werk = ROUTES[String(hash || '').replace(/^#/, '')]; if (!werk || verzonden) return false;
    start();
    if (S.werk !== werk) { S.werk = werk; bezocht = { werk: true }; track('doorbell_service_selected', { doorbell_route: werk, via: 'link' }); }
    stap = stappen()[1]; bezocht[stap] = true; render(false);
    if (scroll !== false) { var doel = document.getElementById('samenstellen') || root; doel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    var t = $('kg-stap').querySelector('.kg-titel'); if (t) t.focus({ preventScroll: true });
    return true;
  }
  function schuif(naam) {
    setTimeout(function () {
      var el = root.querySelector('input[name="' + naam + '"]'); if (!el) return;
      var vraag = el.closest('.kg-vraag'), alle = Array.prototype.slice.call(root.querySelectorAll('#kg-stap .kg-vraag, #kg-stap .kg-melding'));
      var doel = alle[alle.indexOf(vraag) + 1] || $('kg-voet'); if (!doel) return;
      var top = doel.getBoundingClientRect().top;
      if (top > window.innerHeight * 0.75) window.scrollTo({ top: window.scrollY + top - window.innerHeight * 0.45, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 220);
  }

  /* ---------- Start ---------- */
  root.innerHTML = '<div class="kg-kaartvak"><div class="kg-voortgang" id="kg-voortgang"></div><form id="kg-form" novalidate><div id="kg-stap"></div></form>' +
    '<div class="kg-voet" id="kg-voet"><div class="kg-prijsvak"><span class="kg-prijslabel" id="kg-prijslabel">Uw prijsindicatie</span><b class="kg-prijs" id="kg-prijs" aria-live="polite"></b><small class="db-prijsnoot" id="db-prijsnoot"></small>' +
    '<button type="button" class="kg-link" id="kg-opbouwknop" aria-expanded="false" aria-controls="kg-opbouw" hidden>Bekijk prijsopbouw</button></div>' +
    '<div class="kg-knoppen"><button type="button" class="kg-knop kg-knop-licht" id="kg-vorige">Vorige</button><button type="button" class="kg-knop" id="kg-volgende">Volgende stap</button></div>' +
    '<div class="kg-opbouw" id="kg-opbouw" hidden></div></div>' +
    '<p class="db-gong" id="db-gong" hidden>' + esc(GONG) + '</p></div>';
  (function () {
    if (!('IntersectionObserver' in window)) return;
    var voet = root.querySelector('#kg-voet');
    new IntersectionObserver(function (items) {
      var zichtbaar = items[0].isIntersecting;
      document.body.classList.toggle('kg-in-beeld', zichtbaar);
      if (zichtbaar) document.body.style.setProperty('--kg-voet-h', voet.offsetHeight + 'px');
    }).observe(root);
  })();
  root.querySelector('#kg-form').addEventListener('submit', function (e) { e.preventDefault(); volgende(); });
  fetch(BASE + 'config.json', { cache: 'no-cache' }).then(function (x) { if (!x.ok) throw new Error('config'); return x.json(); }).then(function (cfg) {
    C = cfg; herstel(); koppel(); render(false);
    track('doorbell_page_view');
    if (location.hash && openRoute(location.hash, false)) setTimeout(function () { var d = document.getElementById('samenstellen'); if (d) d.scrollIntoView({ block: 'start' }); }, 50);
    window.addEventListener('hashchange', function () { openRoute(location.hash, true); });
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="#"]'); if (!a || root.contains(a)) return;
      var u = new URL(a.href, location.href); if (u.pathname !== location.pathname || !ROUTES[u.hash.slice(1)]) return;
      e.preventDefault(); try { history.replaceState(null, '', u.hash); } catch (er) {} openRoute(u.hash, true);
    });
  }).catch(function () {
    root.innerHTML = '<div class="kg-kaartvak">' + melding('warn', '<b>De prijscalculator kon niet worden geladen.</b> Ververs de pagina, of vraag een offerte aan via <a href="tel:+31850600572">085 060 05 72</a> of <a href="/offerte/">ons offerteformulier</a>.') + '</div>';
  });
})();
