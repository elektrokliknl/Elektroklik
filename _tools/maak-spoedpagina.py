#!/usr/bin/env python3
"""Bouwt /spoed-elektricien/index.html uit /offerte/index.html.

De spoedpagina is dezelfde pagina als offerte/?dienst=spoed (de bestemming van de Google Ads-spoedcampagne),
maar met een eigen adres, eigen SEO-titel en omschrijving, de storingstekst direct in de HTML (zodat Google
hem ziet) en daaronder een onderdeel over het werkgebied. Het formulier komt ongewijzigd uit de offertepagina.
Draai dit script opnieuw na elke wijziging aan offerte/index.html:

    python3 _tools/maak-spoedpagina.py           (schrijft de pagina)
    python3 _tools/maak-spoedpagina.py --check   (controleert alleen of de pagina bijgewerkt is)
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRON = os.path.join(ROOT, 'offerte', 'index.html')
DOEL = os.path.join(ROOT, 'spoed-elektricien', 'index.html')
URL = 'https://www.elektroklik.nl/spoed-elektricien/'

TITEL = 'Spoed elektricien Amersfoort en omgeving | ElektroKlik'
META = ('Met spoed een elektricien nodig? ElektroKlik helpt bij kortsluiting, stroomuitval en elektrische '
        'storingen in Amersfoort en omgeving. Bel of meld online.')

# Werkgebied: circa 40 km rond Amersfoort (zelfde middelpunt als de Google Ads-spoedcampagne)
MIDDELPUNT = (52.1561, 5.3878)
STRAAL_M = 40000
PLAATSEN = ['Amersfoort', 'Leusden', 'Soest', 'Hoevelaken', 'Nijkerk', 'Nijkerkerveen', 'Baarn',
            'Bunschoten-Spakenburg', 'Woudenberg', 'Scherpenzeel', 'Barneveld', 'Putten', 'Voorthuizen',
            'Zeist', 'Doorn', 'Bilthoven', 'Utrecht', 'Hilversum', 'Laren', 'Eemnes', 'Blaricum', 'Maarn',
            'Driebergen', 'Den Dolder']

PIN = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" '
       'stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/>'
       '<circle cx="12" cy="9.5" r="2.5"/></svg>')

WERKGEBIED = '''
<!-- Werkgebied (alleen op de spoedpagina; gemaakt door _tools/maak-spoedpagina.py) -->
<section class="sp-werkgebied" aria-labelledby="sp-werkgebied-kop">
  <div class="sp-werkgebied-inner">
    <div class="sp-werkgebied-tekst">
      <div class="section-label">Ons werkgebied</div>
      <h2 id="sp-werkgebied-kop">Een elektricien <span>bij u in de buurt</span></h2>
      <p>ElektroKlik helpt particulieren en bedrijven bij elektrische storingen in Amersfoort en de omliggende regio. Of het nu gaat om kortsluiting, een uitvallende aardlekschakelaar of problemen met uw groepenkast, wij staan voor u klaar.</p>
      <p class="sp-werkgebied-intro">Wij zijn onder andere werkzaam in:</p>
    </div>
    <ul class="sp-plaatsen">
%s
    </ul>
    <p class="sp-werkgebied-slot">Staat uw woonplaats er niet tussen? <a href="../contact/">Neem gerust contact met ons op</a> om de mogelijkheden en beschikbaarheid te bespreken.</p>
  </div>
</section>
''' % '\n'.join('      <li>%s%s</li>' % (PIN, p) for p in PLAATSEN)


def vervang(s, oud, nieuw, aantal=1):
    n = s.count(oud)
    assert n == aantal, 'Verwacht %dx, gevonden %dx: %s' % (aantal, n, oud[:90])
    return s.replace(oud, nieuw)


def js_tekst(h):
    """HTML als JavaScript-tekst; '<' als \\x3c, zodat er geen tweede <h1 of </script> in de bron staat."""
    return "'" + h.replace('\\', '\\\\').replace("'", "\\'").replace('<', '\\x3c').replace('\n', '\\n') + "'"


def bouw():
    s = open(BRON, encoding='utf-8').read()

    # 1. Kop van de pagina: titel, omschrijving, canonical en Open Graph
    oud_titel = re.search(r'<title>([^<]*)</title>', s).group(1)
    oud_meta = re.search(r'<meta name="description" content="([^"]*)"', s).group(1)
    s = vervang(s, '<title>%s</title>' % oud_titel, '<title>%s</title>' % TITEL)
    s = vervang(s, '<meta property="og:title" content="%s"' % oud_titel, '<meta property="og:title" content="%s"' % TITEL)
    s = vervang(s, 'content="%s"' % oud_meta, 'content="%s"' % META, 2)
    s = vervang(s, '<link rel="canonical" href="https://www.elektroklik.nl/offerte/"', '<link rel="canonical" href="%s"' % URL)
    s = vervang(s, '<meta property="og:url" content="https://www.elektroklik.nl/offerte/"', '<meta property="og:url" content="%s"' % URL)

    # 2. Structured data: eigen webpagina en de dienst met het werkgebied (areaServed)
    m = re.search(r'(<script type="application/ld\+json">\s*)(.*?)(\s*</script>)', s, re.S)
    ld = json.loads(m.group(2))
    graaf = [n for n in ld['@graph'] if n.get('@type') != 'WebPage']
    graaf.append({
        '@type': 'Service', '@id': URL + '#dienst', 'name': 'Spoed elektricien voor elektrische storingen',
        'serviceType': 'Elektrische storingen verhelpen',
        'provider': {'@id': 'https://www.elektroklik.nl/#bedrijf'},
        'areaServed': [{'@type': 'GeoCircle',
                        'geoMidpoint': {'@type': 'GeoCoordinates', 'latitude': MIDDELPUNT[0], 'longitude': MIDDELPUNT[1]},
                        'geoRadius': str(STRAAL_M)}] + [{'@type': 'City', 'name': p} for p in PLAATSEN],
        'url': URL})
    graaf.append({
        '@type': 'WebPage', '@id': URL + '#webpage', 'url': URL, 'name': TITEL, 'description': META, 'inLanguage': 'nl-NL',
        'about': {'@id': URL + '#dienst'},
        'breadcrumb': {'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://www.elektroklik.nl/'},
            {'@type': 'ListItem', 'position': 2, 'name': 'Storing melden', 'item': URL}]}})
    ld['@graph'] = graaf
    s = s[:m.start(2)] + json.dumps(ld, ensure_ascii=False) + s[m.end(2):]

    # 3. De storingstekst staat direct in de HTML; de offertetekst wordt een JavaScript-tekst
    m = re.search(r"var NP_TEKST_STORING = '((?:[^'\\]|\\.)*)';", s)
    storing_html = m.group(1).replace('\\x3c', '<')
    assert '\\' not in storing_html, 'Onverwacht escape-teken in NP_TEKST_STORING'
    m2 = re.search(r'(<div class="hf-sectie-tekst" id="np-tekst">)(.*?)(\n    </div>\n    <div class="hero-funnel-kolom">)', s, re.S)
    offerte_html = m2.group(2)
    s = s[:m2.start()] + '<div class="hf-sectie-tekst" id="np-tekst" data-storing="true">\n      ' + storing_html + m2.group(3) + s[m2.end():]
    s = vervang(s, 'var npTekstOfferte = null;', 'var npTekstOfferte = %s;' % js_tekst(offerte_html))
    # De SEO-titel blijft staan, ook als de bezoeker een storing kiest
    s = vervang(s, "    document.title = storing ? 'Storing melden | ElektroKlik' : npTitel;\n", '')
    s = vervang(s, 'aria-label="Offerte aanvragen"', 'aria-label="Storing melden"')
    s = vervang(s, '<span class="hf-kop-label">Gratis offerte op maat</span>', '<span class="hf-kop-label">Storingsaanvraag</span>')

    # 4. Zonder ?dienst= staat de pagina op spoed (Storing + "Zo snel mogelijk"), net als offerte/?dienst=spoed
    s = vervang(s, "var q = new URLSearchParams(location.search).get('dienst');",
                "var q = new URLSearchParams(location.search).get('dienst') || 'spoed';")
    s = vervang(s, "pagina:'offertepagina'", "pagina:'spoedpagina'")
    # Geen doorverwijzing naar zichzelf
    s = vervang(s, "    if (q === 'spoed') { var _p = new URLSearchParams(location.search); _p.delete('dienst'); var _r = _p.toString(); location.replace('../spoed-elektricien/' + (_r ? '?' + _r : '') + location.hash); return; }\n", '')
    s = vervang(s, "    // Het oude spoedadres gaat naar de eigen spoedpagina (met behoud van gclid, utm-gegevens en andere parameters)\n", '')

    # 5. Menu: Spoed is hier de actieve pagina
    s = vervang(s, '<a href="../spoed-elektricien/" id="nav-spoed">Spoed</a>',
                '<a href="../spoed-elektricien/" id="nav-spoed" class="active" aria-current="page">Spoed</a>')

    # 6. Werkgebied onder het formulier
    s = vervang(s, '</section>\n</main>', '</section>\n' + WERKGEBIED + '</main>')

    s = vervang(s, '<!DOCTYPE html>\n', '<!DOCTYPE html>\n<!-- Gemaakt door _tools/maak-spoedpagina.py uit offerte/index.html; niet handmatig aanpassen. -->\n')
    return s


if __name__ == '__main__':
    nieuw = bouw()
    if '--check' in sys.argv:
        oud = open(DOEL, encoding='utf-8').read() if os.path.exists(DOEL) else ''
        if oud != nieuw:
            sys.exit('spoed-elektricien/index.html is niet bijgewerkt: draai python3 _tools/maak-spoedpagina.py')
        print('spoed-elektricien/index.html is bijgewerkt')
    else:
        os.makedirs(os.path.dirname(DOEL), exist_ok=True)
        open(DOEL, 'w', encoding='utf-8').write(nieuw)
        print('Geschreven:', os.path.relpath(DOEL, ROOT))
