function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));

  const pageEl = document.getElementById('page-' + page);
  if (pageEl) pageEl.classList.add('active');

  const navEl = document.getElementById('nav-' + page);
  if (navEl) navEl.classList.add('active');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function toggleMobileNav() {
  document.getElementById('mobileNav').classList.toggle('open');
}

window.addEventListener('scroll', () => {
  const navbar = document.getElementById('navbar');
  if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 50);
});

function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3500);
}

function getChecked() {
  return Array.from(document.querySelectorAll('#page-offerte input[type="checkbox"]:checked'))
    .map(cb => cb.value)
    .join(', ');
}

function isLaadpaalSelected() {
  const checkbox = document.querySelector('#page-offerte input[type="checkbox"][value="Laadpalen"]');
  return Boolean(checkbox && checkbox.checked);
}

function toggleLaadpaalFields() {
  const fields = document.getElementById('laadpaalFields');
  const omschrijvingLabel = document.getElementById('of-omschrijving-label');
  const laadpaalGekozen = isLaadpaalSelected();

  if (fields) fields.style.display = laadpaalGekozen ? 'block' : 'none';
  if (omschrijvingLabel) {
    omschrijvingLabel.textContent = laadpaalGekozen
      ? 'Omschrijving werkzaamheden (optioneel)'
      : 'Omschrijving werkzaamheden *';
  }
}

function setupLaadpaalFields() {
  const checkbox = document.querySelector('#page-offerte input[type="checkbox"][value="Laadpalen"]');
  if (!checkbox) return;
  checkbox.addEventListener('change', toggleLaadpaalFields);
  toggleLaadpaalFields();
}

document.addEventListener('DOMContentLoaded', setupLaadpaalFields);

async function sendToMail(data) {
  const response = await fetch('https://formspree.io/f/xjgzdzww', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    body: JSON.stringify(Object.assign({}, data, { Cookies: (function(){var v=null;try{v=localStorage.getItem('ek_consent_v1');}catch(e){}return v==='granted'?'Toegestaan (Google kon deze aanvraag meten)':(v==='denied'?'Geweigerd: alleen noodzakelijk (Google kon deze aanvraag niet meten)':'Geen keuze gemaakt (Google kon deze aanvraag niet meten)');})() }))
  });

  if (!response.ok) throw new Error('Verzenden mislukt');
  return response.json();
}

async function submitOfferte() {
  const naam = document.getElementById('of-naam').value.trim();
  const tel = document.getElementById('of-tel').value.trim();
  const email = document.getElementById('of-email').value.trim();
  const adres = document.getElementById('of-adres').value.trim();
  const type = document.getElementById('of-type').value.trim();
  const diensten = getChecked();
  const omschrijving = document.getElementById('of-omschrijving').value.trim();
  const extra = document.getElementById('of-extra').value.trim();

  const laadpaalGekozen = isLaadpaalSelected();
  const laadpaalAuto = laadpaalGekozen ? document.getElementById('of-laadpaal-auto').value.trim() : '';
  const slimmeMeter = laadpaalGekozen ? document.getElementById('of-laadpaal-slimme-meter').value.trim() : '';
  const laadkostenDeclareren = laadpaalGekozen ? document.getElementById('of-laadpaal-declareren').value.trim() : '';
  const stroomaansluiting = laadpaalGekozen ? document.getElementById('of-laadpaal-aansluiting').value.trim() : '';
  const kruipruimte = laadpaalGekozen ? document.getElementById('of-laadpaal-kruipruimte').value.trim() : '';
  const montage = laadpaalGekozen ? document.getElementById('of-laadpaal-montage').value.trim() : '';
  const uitvoermoment = laadpaalGekozen ? document.getElementById('of-laadpaal-uitvoermoment').value.trim() : '';

  if (!naam || !email || !adres || (!laadpaalGekozen && !omschrijving)) {
    showToast('⚠️ Vul alle verplichte velden in');
    return;
  }

  if (laadpaalGekozen && (!slimmeMeter || !laadkostenDeclareren || !stroomaansluiting || !kruipruimte)) {
    showToast('⚠️ Vul de verplichte laadpaalgegevens in');
    return;
  }

  const btn = document.querySelector('#offerteForm .form-submit');
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Bezig met verzenden...';

  try {
    await sendToMail({
      _subject: 'Offerte aanvraag - ' + naam,
      _template: 'table',
      Naam: naam,
      Email: email,
      Telefoon: tel,
      Adres: adres,
      Type: type,
      Diensten: diensten || 'Niet opgegeven',
      Omschrijving: omschrijving,
      Extra_informatie: extra,
      ...(laadpaalGekozen ? {
        Laadpaal_type_auto: laadpaalAuto || 'Niet opgegeven',
        Slimme_meter: slimmeMeter,
        Laadkosten_registreren_of_declareren: laadkostenDeclareren,
        Stroomaansluiting: stroomaansluiting,
        Kruipruimte: kruipruimte,
        Montage: montage || 'Niet opgegeven',
        Uitvoermoment: uitvoermoment || 'Niet opgegeven'
      } : {})
    });

    if (typeof gtag === 'function') gtag('event', 'generate_lead', { lead_type: 'Offerte aanvraag' });
    if (typeof fbq === 'function') {
      fbq('track', 'Lead', { lead_type: 'Offerte aanvraag' });
    }

    document.getElementById('offerteForm').style.display = 'none';
    const success = document.getElementById('offerteSuccess');
    success.style.display = 'block';
    success.classList.add('show');
    showToast('✅ Aanvraag verstuurd!');
  } catch (error) {
    showToast('⚠️ Verzenden lukte niet. Probeer het opnieuw.');
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

async function submitContact() {
  const naam = document.getElementById('ct-naam').value.trim();
  const email = document.getElementById('ct-email').value.trim();
  const tel = document.getElementById('ct-tel').value.trim();
  const bericht = document.getElementById('ct-bericht').value.trim();

  if (!naam || !email || !bericht) {
    showToast('⚠️ Vul alle verplichte velden in');
    return;
  }

  const btn = document.querySelector('#contactFormBox .form-submit');
  const oldText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Bezig met verzenden...';

  try {
    await sendToMail({
      _subject: 'Contactbericht - ' + naam,
      _template: 'table',
      Naam: naam,
      Email: email,
      Telefoon: tel,
      Bericht: bericht
    });

    if (typeof gtag === 'function') gtag('event', 'generate_lead', { lead_type: 'Contactbericht' });
    if (typeof fbq === 'function') {
      fbq('track', 'Lead', { lead_type: 'Contactbericht' });
    }

    document.getElementById('contactFormBox').style.display = 'none';
    const success = document.getElementById('contactSuccess');
    success.style.display = 'block';
    success.classList.add('show');
    showToast('✅ Bericht verstuurd!');
  } catch (error) {
    showToast('⚠️ Verzenden lukte niet. Probeer het opnieuw.');
    btn.disabled = false;
    btn.textContent = oldText;
  }
}

function resetContactForm() {
  document.getElementById('contactFormBox').style.display = 'block';
  const success = document.getElementById('contactSuccess');
  success.style.display = 'none';
  success.classList.remove('show');

  document.getElementById('ct-naam').value = '';
  document.getElementById('ct-email').value = '';
  document.getElementById('ct-tel').value = '';
  document.getElementById('ct-bericht').value = '';
}

/* Herkomst van de bezoeker (eerste bezoek in deze sessie) voor de meting van aanvragen.
   Alleen advertentie-ID's, utm-gegevens en het soort verwijzer; geen persoonsgegevens. */
(function () {
  try {
    var q = new URLSearchParams(location.search), ss = window.sessionStorage;
    ['gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'matchtype', 'device'].forEach(function (k) { if (q.get(k)) ss.setItem('ek_' + k, q.get(k).slice(0, 150)); });
    var nieuw = q.get('gclid') || q.get('gbraid') || q.get('wbraid') || q.get('fbclid') || q.get('utm_source');
    if (ss.getItem('ek_kanaal') && !nieuw) return;
    var bron = (q.get('utm_source') || '').toLowerCase(), medium = (q.get('utm_medium') || '').toLowerCase(), ref = '';
    try { ref = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (ref === location.hostname.replace(/^www\./, '')) ref = '';
    var k;
    if (q.get('gclid') || q.get('gbraid') || q.get('wbraid')) k = 'google_ads';
    else if (q.get('fbclid') && !bron) k = 'meta';
    else if (bron) k = (/^(facebook|fb|instagram|ig|meta)$/.test(bron) ? 'meta' : bron) + (medium ? '_' + medium : '');
    else if (/(^|\.)(google|bing|duckduckgo|yahoo|ecosia)\./.test(ref)) k = 'organisch_zoeken';
    else if (/(facebook|instagram|linkedin|t\.co|whatsapp)/.test(ref)) k = 'social';
    else if (ref) k = 'verwijzing_' + ref;
    else k = 'direct';
    ss.setItem('ek_kanaal', k.replace(/[^a-z0-9_.\-]/g, '').slice(0, 60));
  } catch (e) {}
})();

// Menu op de computer: uitklapmenu "Diensten" (klikken, toetsenbord en Escape)
(function () {
  function start() {
    var dd = document.querySelector('.nav-dd');
    if (!dd) return;
    var knop = dd.querySelector('.nav-dd-knop');
    function zet(open) { dd.classList.toggle('open', open); knop.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    knop.addEventListener('click', function (e) { e.stopPropagation(); zet(!dd.classList.contains('open')); });
    document.addEventListener('click', function (e) { if (!dd.contains(e.target)) zet(false); });
    dd.addEventListener('keydown', function (e) { if (e.key === 'Escape') { zet(false); knop.focus(); } });
    dd.addEventListener('focusout', function (e) { if (!dd.contains(e.relatedTarget)) zet(false); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* Meting van aanvragen en contactklikken voor Google Ads en Google Analytics.
   Er gaan geen namen, telefoonnummers, omschrijvingen of foto's naar Google; alleen het soort actie.
   De labels komen uit Google Ads (Doelen > Conversies > actie > Tag instellen). Zolang een label leeg is,
   gaat alleen de melding naar Google Analytics. */
window.EK_ADS_CONVERSIES = {
  id: 'AW-18199719989',
  storing: 'Cb8RCLn4_NUdELXgpuZD',   // Storingsaanvraag (website)
  telefoon: 'R0EmCOuN-dUdELXgpuZD',  // Klik op telefoonnummer (website)
  whatsapp: 'ZwI_CMG_gtYdELXgpuZD'   // Klik op WhatsApp (website)
};
window.ekAdsConversie = function (soort, extra) {
  var c = window.EK_ADS_CONVERSIES, label = c && c[soort];
  if (!label || typeof window.gtag !== 'function') return;
  var p = { send_to: c.id + '/' + label };
  if (extra) for (var k in extra) p[k] = extra[k];
  window.gtag('event', 'conversion', p);
};
/* Herkomst van deze sessie, voor in de aanvraag: kanaal, campagne, zoekwoord en apparaat */
window.ekHerkomst = function () {
  var o = {};
  try {
    ['kanaal', 'gclid', 'gbraid', 'wbraid', 'fbclid', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'matchtype', 'device'].forEach(function (k) {
      var v = sessionStorage.getItem('ek_' + k); if (v) o[k] = v;
    });
  } catch (e) {}
  return o;
};
window.ekHerkomstTekst = function () {
  var h = window.ekHerkomst(), d = { m: 'telefoon', c: 'computer', t: 'tablet' }, regels = [];
  var app = d[h.device] || (window.matchMedia && matchMedia('(max-width: 768px)').matches ? 'telefoon' : 'computer');
  var kanaal = { google_ads: 'Google Ads', organisch_zoeken: 'Google of andere zoekmachine (onbetaald)', direct: 'Direct (adres getypt of bladwijzer)', meta: 'Facebook of Instagram', social: 'Social media' }[h.kanaal] || h.kanaal || 'Onbekend';
  regels.push('Kanaal: ' + kanaal);
  if (h.utm_campaign) regels.push('Campagne: ' + h.utm_campaign);
  if (h.utm_content) regels.push('Advertentiegroep / advertentie: ' + h.utm_content);
  if (h.utm_term) regels.push('Zoekwoord: ' + h.utm_term + (h.matchtype ? ' (' + ({ e: 'exact', p: 'woordgroep', b: 'breed' }[h.matchtype] || h.matchtype) + ')' : ''));
  regels.push('Apparaat: ' + app);
  return regels.join('\n');
};
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('a[href^="tel:"], a[href*="wa.me/"]');
  if (!a) return;
  var href = a.getAttribute('href') || '';
  var wa = href.indexOf('wa.me/') > -1;
  if (!wa && href.replace(/[^0-9+]/g, '') !== '+31850600572') return; // 112 en 0800-9009 niet meten
  if (typeof window.gtag === 'function') window.gtag('event', wa ? 'klik_whatsapp' : 'klik_telefoon', { pagina: location.pathname });
  window.ekAdsConversie(wa ? 'whatsapp' : 'telefoon');
}, true);
