#!/usr/bin/env python3
"""Bouwt /videodeurbel-installeren/index.html.

Tarieven komen uit assets/deurbel/config.json (de centrale prijsbron). Draai dit script opnieuw na een
prijswijziging: de prijstabel, de teksten, de FAQ en de structured data worden dan bijgewerkt.
Menu en footer worden overgenomen van diensten/index.html (zelfde diepte).

    python3 _tools/maak-deurbelpagina.py
"""
import json, re, html, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C = json.load(open(os.path.join(ROOT, 'assets/deurbel/config.json')))
T = C['tarieven']
URL = 'https://www.elektroklik.nl/videodeurbel-installeren/'
OG = 'https://www.elektroklik.nl/img/og/videodeurbel-installeren.jpg'


def eur(n):
    """Schrijfwijze van de marketingteksten: €60, €17,50."""
    return '€' + (str(int(n)) if float(n).is_integer() else ('%.2f' % n).replace('.', ','))


def p(key):
    """Prijs als HTML, gemarkeerd zodat de test hem met config.json kan vergelijken."""
    return '<span data-db="%s">%s</span>' % (key, eur(T[key]['prijs']))


def txt(s):
    return re.sub(r'<[^>]+>', '', s)


def e(s):
    return html.escape(s, quote=True)


laagste = min(v['prijs'] for k, v in T.items() if k != 'storingKwartier')
trafo_laagste = min(T['trafoEigen']['prijs'], T['trafo']['prijs'])
# Titel, H1, meta en Open Graph halen hun vanafprijzen uit config.json (zie TITEL, META, OGD hieronder).
assert laagste == T['accu']['prijs'], 'De laagste prijs hoort bij de draadloze videodeurbel; pas anders de teksten van TITEL en META aan.'

# ---------- Onderdelen van de bestaande site ----------
src = open(os.path.join(ROOT, 'diensten/index.html')).read()
nav = src[src.index('<nav id="navbar">'):src.index('</nav>') + 6]
mob = src[src.index('<div class="mobile-nav" id="mobileNav">'):src.index('</div>', src.index('id="mobileNav"')) + 6]
footer = src[src.index('<footer>'):src.index('</footer>') + 9]
nav = nav.replace(' id="nav-deurbel" class="nav-deurbel"', ' id="nav-deurbel" class="nav-deurbel active" aria-current="page"')
assert 'nav-deurbel active' in nav

# ---------- Teksten ----------
FAQ = [
    ('Wat kost een videodeurbel laten installeren?',
     'Het monteren van een draadloze videodeurbel kost %s. Het aansluiten van een bedrade videodeurbel op een bestaande geschikte installatie kost %s. Wanneer ook de beltrafo moet worden geplaatst of vervangen, kost de complete installatie %s met een eigen beltrafo of %s inclusief levering van een standaard beltrafo door ElektroKlik.' % (p('accu'), p('deurbel'), p('deurbelTrafoEigen'), p('deurbelTrafo'))),
    ('Wat kost een beltrafo laten vervangen?',
     'Het vervangen van een beltrafo kost %s wanneer u zelf een geschikte beltrafo aanlevert. Wanneer ElektroKlik de standaard beltrafo levert en installeert, bedraagt de prijs %s.' % (p('trafoEigen'), p('trafo'))),
    ('Kan ik alleen mijn beltrafo laten vervangen?',
     'Ja. U kunt ook uitsluitend een beltrafo laten plaatsen of vervangen. Dit is bijvoorbeeld mogelijk wanneer u de videodeurbel zelf monteert of deze al heeft gemonteerd.'),
    ('Hoe weet ik of mijn huidige beltrafo geschikt is?',
     'De benodigde voeding verschilt per merk en model videodeurbel. De gegevens van uw huidige beltrafo staan meestal vermeld op de voorzijde. Via onze configurator kunt u een foto meesturen, zodat wij de specificaties kunnen beoordelen.'),
    ('Kan mijn videodeurbel worden aangesloten op de bestaande bedrading?',
     'Dat is afhankelijk van de aanwezige bedrading, de voeding en het type videodeurbel. Wij controleren of de bestaande installatie geschikt is. Eventuele aanvullende werkzaamheden bespreken wij vooraf.'),
    ('Wat als er nog geen bedrading bij mijn voordeur aanwezig is?',
     'ElektroKlik kan nieuwe deurbeldrading aanleggen. Omdat iedere woning anders is, ontvangt u hiervoor een offerte op maat. U kunt tijdens uw aanvraag foto’s van de mogelijke kabelroute meesturen.'),
    ('Blijft mijn bestaande binnenbel werken?',
     'Dit is afhankelijk van uw videodeurbel, beltrafo en bestaande binnenbel. Onze monteur controleert dit tijdens de installatie. Wanneer de bestaande gong niet geschikt is, kan het nodig zijn om afzonderlijk een compatibele draadloze gong aan te schaffen.'),
    ('Installeren jullie ook Ring, eufy en Google Nest deurbellen?',
     'Ja, wij installeren videodeurbellen van onder andere Ring, eufy en Google Nest. Ook voor andere merken kunt u vrijblijvend een aanvraag indienen.'),
    ('Moet ik de videodeurbel zelf aanschaffen?',
     'Ja, u kiest en koopt zelf uw videodeurbel. ElektroKlik verzorgt de afgesproken installatiewerkzaamheden. Een geschikte standaard beltrafo kunnen wij indien gewenst leveren.'),
    ('Kan ik al een aanvraag doen als ik nog geen videodeurbel heb?',
     'Ja, u kunt alvast uw situatie doorgeven en een vrijblijvende aanvraag indienen. Voor de definitieve beoordeling van de aansluiting kunnen wij later het merk en model van uw videodeurbel nodig hebben.'),
    ('Zijn de installatieprijzen inclusief btw en voorrijkosten?',
     'Ja, de vermelde tarieven zijn inclusief btw en voorrijkosten binnen ons standaardwerkgebied. Eventuele aanvullende werkzaamheden of materialen bespreken wij vooraf met u.'),
    ('Kan ik mijn videodeurbelinstallatie volledig online aanvragen?',
     'Ja. U selecteert de gewenste werkzaamheden, berekent uw prijsindicatie en stuurt eventueel foto’s mee. Vervolgens dient u uw aanvraag online in. Telefonisch contact is hiervoor niet nodig.'),
]

TABEL = ['accu', 'deurbel', 'deurbelTrafoEigen', 'deurbelTrafo', 'trafoEigen', 'trafo', 'storing', 'storingKwartier']

ICOON = {
    'deurbel': '<rect x="15" y="6" width="18" height="36" rx="7"/><circle cx="24" cy="17" r="4.5"/><circle cx="24" cy="32" r="3"/>',
    'trafo': '<rect x="11" y="9" width="26" height="30" rx="4"/><path d="M17 17h14M17 23h14M17 29h8"/><path d="M16 39v4M32 39v4"/>',
    'samen': '<rect x="5" y="9" width="15" height="30" rx="6"/><circle cx="12.5" cy="18" r="3.5"/><circle cx="12.5" cy="30" r="2.5"/><rect x="26" y="14" width="17" height="22" rx="3"/><path d="M31 21h7M31 26h7M31 31h4"/>',
    'kabel': '<path d="M6 38c8 0 8-10 16-10s8 10 16 10"/><rect x="34" y="6" width="9" height="16" rx="2"/><path d="M38.5 22v6"/><rect x="5" y="10" width="9" height="14" rx="2"/><path d="M9.5 24v4"/>',
    'storing': '<rect x="9" y="6" width="16" height="32" rx="6"/><circle cx="17" cy="15" r="3.5"/><circle cx="31" cy="30" r="8"/><path d="m37 36 6 6"/>',
    'stap1': '<rect x="9" y="6" width="30" height="36" rx="4"/><path d="M16 16h16M16 23h16M16 30h9"/>',
    'stap2': '<path d="M6 12h36v24H6z"/><path d="m6 12 18 14 18-14"/>',
    'stap3': '<path d="M30 8l10 10-20 20H10V28z"/><path d="M26 12l10 10"/>',
}


def ikoon(k, cls='db-pi'):
    return '<svg class="%s" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">%s</svg>' % (cls, ICOON[k])


werk = [
    ('deurbel', 'Videodeurbel laten monteren en aansluiten',
     '<p>Heeft u een slimme deurbel met camera aangeschaft en wilt u deze professioneel laten installeren? Wij monteren uw videodeurbel op de gewenste plek bij de voordeur en verzorgen de aansluiting. Zowel voor een draadloze videodeurbel op accu als voor een bedrade videodeurbel kunt u bij ElektroKlik terecht.</p>', None),
    ('trafo', 'Beltrafo laten plaatsen of vervangen',
     '<p>Heeft u uw videodeurbel al gemonteerd, maar moet de beltrafo in de meterkast nog worden vervangen? Ook voor uitsluitend het plaatsen of vervangen van een deurbeltransformator kunt u bij ons terecht. U kunt zelf een geschikte beltrafo aanleveren of de levering door ElektroKlik laten verzorgen.</p><p>Het plaatsen of vervangen van een beltrafo kost vanaf %s.</p>' % p('trafoEigen'),
     ('#beltrafo', 'Bereken de kosten van mijn beltrafo')),
    ('samen', 'Videodeurbel en beltrafo samen laten installeren',
     '<p>Wilt u zowel uw nieuwe videodeurbel laten aansluiten als een beltrafo laten plaatsen of vervangen? Wij kunnen beide werkzaamheden tijdens dezelfde afspraak uitvoeren. U betaalt %s wanneer u zelf de geschikte beltrafo aanlevert en %s wanneer ElektroKlik de standaard beltrafo levert.</p>' % (p('deurbelTrafoEigen'), p('deurbelTrafo')),
     ('#complete-installatie', 'Stel mijn complete installatie samen')),
    ('kabel', 'Nieuwe bedrading voor uw videodeurbel',
     '<p>Is er nog geen deurbeldrading aanwezig of is de bestaande bedrading niet geschikt voor uw nieuwe videodeurbel? ElektroKlik kan een nieuwe kabel aanleggen tussen de meterkast en de voordeur. De kosten zijn afhankelijk van de afstand, bereikbaarheid en benodigde werkzaamheden.</p><p>Via de configurator kunt u eenvoudig foto’s van de situatie en de mogelijke kabelroute meesturen. Op basis daarvan ontvangt u een vrijblijvende offerte op maat.</p>', None),
    ('storing', 'Videodeurbel werkt niet of krijgt geen stroom',
     '<p>Krijgt uw videodeurbel geen stroom, laadt de accu onvoldoende op of maakt uw binnenbel een brommend geluid? Wij onderzoeken de mogelijke oorzaak en controleren de relevante onderdelen van uw installatie. Voor storingsonderzoek betaalt u %s voor de eerste 30 minuten.</p><p>Eventuele aanvullende werkzaamheden en materialen bespreken wij vooraf met u.</p>' % p('storing'),
     ('#storing', 'Storing laten onderzoeken')),
]

merken = [
    ('Ring deurbel laten installeren', 'Laat uw Ring videodeurbel professioneel monteren en aansluiten. Wij controleren bij een bedrade installatie of de aanwezige bedrading en voeding geschikt zijn voor uw specifieke Ring-model. Indien nodig kunnen wij ook de beltrafo vervangen.'),
    ('eufy deurbel laten installeren', 'Heeft u een eufy videodeurbel aangeschaft? ElektroKlik verzorgt de montage en aansluiting van zowel draadloze als bedrade eufy-deurbellen. U kunt ook afzonderlijk een aanvraag indienen voor het plaatsen of vervangen van de beltrafo.'),
    ('Google Nest Doorbell laten installeren', 'Wij verzorgen de montage en aansluiting van uw Google Nest Doorbell. Afhankelijk van het model en uw huidige installatie controleren wij welke werkzaamheden nodig zijn voor de aansluiting.'),
    ('Andere merken videodeurbellen', 'Heeft u een videodeurbel van een ander merk? Selecteer ‘Ander merk’ in de configurator en vul het merk en model in. Wij beoordelen vervolgens de mogelijkheden voor uw installatie.'),
]

fotos = [
    ('eufy-videodeurbel-rode-baksteen.webp', 600, 800, 'eufy videodeurbel, door ElektroKlik gemonteerd op een rode bakstenen gevel naast de voordeur', 'eufy videodeurbel gemonteerd op metselwerk naast de voordeur'),
    ('eufy-videodeurbel-lichte-gevelsteen.webp', 600, 787, 'eufy videodeurbel, door ElektroKlik gemonteerd op een lichte gevelsteen naast het deurkozijn', 'eufy videodeurbel gemonteerd op een lichte gevelsteen'),
    ('beltrafo-in-meterkast.webp', 600, 750, 'Beltrafo van 8 VA met 8, 12 en 24 volt, geplaatst op de DIN-rail in een meterkast naast de installatieautomaten', 'Beltrafo in de meterkast, naast de installatieautomaten'),
]

reviews = [
    ('Zeer tevreden! Vakman werkte netjes, was vriendelijk en heeft uitstekend werk geleverd.', 'Dennis', 'Google review'),
    ('Super, ElektroKlik reageerde snel. Gaf me een update wanneer hij er bijna was. En hij was transparant over de kosten. Een elektricien met kennis van zaken.', 'Robert Jan Wasch', 'Zoofy review'),
    ('Hij was zeer snel beschikbaar, hij is erg vakkundig en behulpzaam, met raad en daad, werkt snel. Kortom vakwerk waar wij blij van werden. Wij zullen hem bij iedereen aanbevelen!', 'Han Schouwenaar', 'Google review'),
]

WA = C['whatsappLink'] + '?text=' + 'Hallo%20ElektroKlik%2C%20ik%20heb%20een%20vraag%20over%20het%20installeren%20van%20mijn%20videodeurbel.'

# ---------- Structured data ----------
bedrijf = {
    '@type': 'Electrician', '@id': 'https://www.elektroklik.nl/#bedrijf', 'name': 'ElektroKlik', 'url': 'https://www.elektroklik.nl/',
    'logo': 'https://www.elektroklik.nl/logo.png', 'image': 'https://www.elektroklik.nl/logo.png', 'email': C['email'], 'telephone': C['telefoonLink'], 'priceRange': '€€',
    'address': {'@type': 'PostalAddress', 'addressLocality': 'Amersfoort', 'addressRegion': 'Utrecht', 'addressCountry': 'NL'},
    'areaServed': [{'@type': 'AdministrativeArea', 'name': 'Midden-Nederland'}] + [{'@type': 'City', 'name': x} for x in ['Amersfoort', 'Leusden', 'Soest', 'Nijkerk', 'Hoevelaken', 'Baarn', 'Bunschoten']],
    'openingHoursSpecification': [{'@type': 'OpeningHoursSpecification', 'dayOfWeek': ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], 'opens': '07:00', 'closes': '19:00'}],
}


def offer(k):
    return {'@type': 'Offer', 'name': T[k]['tabel'], 'url': URL + '#prijzen', 'priceCurrency': 'EUR', 'price': ('%.2f' % T[k]['prijs']).rstrip('0').rstrip('.'),
            'priceSpecification': {'@type': 'UnitPriceSpecification', 'price': ('%.2f' % T[k]['prijs']).rstrip('0').rstrip('.'), 'priceCurrency': 'EUR', 'valueAddedTaxIncluded': True},
            'itemOffered': {'@type': 'Service', 'name': T[k]['tabel']}}


ld = {'@context': 'https://schema.org', '@graph': [
    bedrijf,
    {'@type': 'WebPage', '@id': URL + '#pagina', 'url': URL, 'name': 'Videodeurbel laten installeren vanaf %s | ElektroKlik' % eur(laagste), 'inLanguage': 'nl-NL',
     'isPartOf': {'@type': 'WebSite', 'url': 'https://www.elektroklik.nl/', 'name': 'ElektroKlik'}, 'about': {'@id': URL + '#dienst'},
     'breadcrumb': {'@id': URL + '#kruimelpad'}, 'primaryImageOfPage': OG, 'dateModified': C['versie']},
    {'@type': 'Service', '@id': URL + '#dienst', 'name': 'Videodeurbel laten installeren', 'serviceType': 'Videodeurbel en beltrafo installeren',
     'description': 'Montage en aansluiting van uw eigen videodeurbel, plaatsen of vervangen van een beltrafo, nieuwe deurbeldrading en storingsonderzoek. Alle tarieven inclusief btw en voorrijkosten binnen het standaardwerkgebied.',
     'provider': {'@id': 'https://www.elektroklik.nl/#bedrijf'}, 'areaServed': bedrijf['areaServed'], 'url': URL,
     'hasOfferCatalog': {'@type': 'OfferCatalog', 'name': 'Tarieven videodeurbel en beltrafo', 'itemListElement': [offer(k) for k in TABEL]}},
    {'@type': 'BreadcrumbList', '@id': URL + '#kruimelpad', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://www.elektroklik.nl/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Videodeurbel installeren', 'item': URL}]},
    {'@type': 'FAQPage', '@id': URL + '#faq', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': txt(a)}} for q, a in FAQ]},
]}

TITEL = 'Videodeurbel laten installeren vanaf %s | ElektroKlik' % eur(laagste)
META = 'Ring, eufy of Google Nest laten installeren? Draadloos vanaf %s, bedraad vanaf %s. Ook alleen uw beltrafo vervangen kan vanaf %s. Bereken uw prijs.' % (eur(T['accu']['prijs']), eur(T['deurbel']['prijs']), eur(trafo_laagste))
OGT = 'Videodeurbel installeren? Bereken direct uw prijs | ElektroKlik'
OGD = 'Laat uw videodeurbel professioneel installeren vanaf %s. Ook' % eur(laagste) + ' voor het vervangen van uw beltrafo. Stel uw installatie eenvoudig online samen.'

head_tags = src[:src.index('<meta charset')]
head_tags = head_tags.replace('<!DOCTYPE html>\n<html lang="nl">\n<head>\n', '')
pixel = src[src.index('  <!-- Meta Pixel Code -->'):src.index('</noscript>', src.index('<!-- Meta Pixel Code -->')) + 11] if '<!-- Meta Pixel Code -->' in src else ''
assert 'fbq(' in pixel and 'gtag' in head_tags

body = '''<main id="inhoud">
<article class="artikel db-pagina">
  <div class="db-kruimel" role="navigation" aria-label="Kruimelpad"><a href="../">Home</a> <span aria-hidden="true">›</span> <span aria-current="page">Videodeurbel installeren</span></div>
  <p class="db-sub">Elektricien in Amersfoort en Midden-Nederland</p>
  <h1>Videodeurbel laten installeren <span>vanaf %(laag)s</span></h1>
  <p class="db-lead">Een nieuwe Ring, eufy of Google Nest deurbel gekocht? ElektroKlik verzorgt de montage en aansluiting van uw videodeurbel. Ook voor het plaatsen of vervangen van een beltrafo en het aanleggen van nieuwe bedrading kunt u bij ons terecht.</p>
  <p class="db-lead">Stel hieronder uw installatie samen en ontdek direct wat het kost.</p>
  <ul class="db-voordelen">
    <li>Direct online uw prijs berekenen</li>
    <li>Inclusief btw en voorrijkosten binnen ons standaardwerkgebied</li>
    <li>Vrijblijvend aanvragen</li>
    <li>Geen telefonisch contact nodig</li>
  </ul>

  <section aria-labelledby="samenstellen">
    <h2 id="samenstellen">Bereken uw <span>installatiekosten</span></h2>
    <p class="db-onder">Selecteer de gewenste werkzaamheden en ontdek in enkele stappen uw persoonlijke prijsindicatie.</p>
    <div class="kg" id="deurbel" data-base="../assets/deurbel/">
      <noscript><p>Schakel JavaScript in om uw prijs te berekenen. U kunt ook <a href="../offerte/">ons offerteformulier</a> gebruiken. Onze tarieven staan hieronder.</p></noscript>
    </div>
  </section>

  <section aria-labelledby="prijzen">
    <h2 id="prijzen">Wat kost een videodeurbel <span>laten installeren?</span></h2>
    <p>Een videodeurbel laten installeren bij ElektroKlik kan al vanaf %(laagp)s. De kosten zijn afhankelijk van de gewenste werkzaamheden, de aanwezige bedrading en of er een nieuwe beltrafo nodig is. Hieronder vindt u onze tarieven voor de meest voorkomende installaties.</p>
    <table class="prijs-tabel db-tabel">
      <thead><tr><th scope="col">Werkzaamheden</th><th scope="col">Prijs incl. btw</th></tr></thead>
      <tbody>
%(rijen)s
        <tr><td>Nieuwe deurbeldrading aanleggen</td><td>Offerte op maat</td></tr>
      </tbody>
    </table>
    <p class="db-klein">Alle genoemde tarieven zijn inclusief btw en voorrijkosten binnen ons standaardwerkgebied. U levert zelf de videodeurbel. De standaardtarieven gelden voor geschikte bestaande installaties. Eventuele aanvullende werkzaamheden en materialen bespreken wij vooraf met u.</p>
    <p><a class="btn-primary db-knop" href="#samenstellen" data-track="prijstabel">Bereken mijn installatieprijs</a></p>
  </section>

  <section aria-labelledby="werkzaamheden">
    <h2 id="werkzaamheden">Welke werkzaamheden voert <span>ElektroKlik uit?</span></h2>
    <div class="db-werk">
%(werk)s
    </div>
  </section>

  <section aria-labelledby="merken">
    <h2 id="merken">Welk merk videodeurbel wilt u <span>laten installeren?</span></h2>
    <p>ElektroKlik installeert verschillende merken videodeurbellen. Selecteer uw merk in de configurator en geef indien mogelijk het model of typenummer door. Zo kunnen wij vooraf de benodigde werkzaamheden beoordelen.</p>
    <div class="db-merken">
%(merken)s
    </div>
  </section>

  <section aria-labelledby="werkwijze">
    <h2 id="werkwijze">Uw videodeurbel laten installeren <span>in drie stappen</span></h2>
    <ol class="db-stappen">
      <li>%(i1)s<h3>Stap 1 – Stel uw installatie samen</h3><p>Selecteer online de gewenste werkzaamheden en ontvang direct een prijsindicatie voor standaardinstallaties.</p></li>
      <li>%(i2)s<h3>Stap 2 – Ontvang uw offerte</h3><p>Wij controleren uw aanvraag en eventuele foto’s. Vervolgens ontvangt u een vrijblijvende offerte voor de werkzaamheden.</p></li>
      <li>%(i3)s<h3>Stap 3 – Wij verzorgen de installatie</h3><p>Na uw akkoord plannen we een afspraak in. Onze monteur verzorgt de afgesproken werkzaamheden en controleert de werking van de installatie.</p></li>
    </ol>
    <p><a class="btn-primary db-knop" href="#samenstellen" data-track="werkwijze">Start mijn aanvraag</a></p>
  </section>

  <section aria-labelledby="praktijk">
    <h2 id="praktijk">Eerder geïnstalleerde <span>videodeurbellen</span></h2>
    <div class="db-galerij">
%(fotos)s
    </div>
    <h3 class="db-rkop">Wat klanten zeggen over ElektroKlik</h3>
    <p class="db-klein">Beoordelingen van klanten over ons werk in het algemeen, zoals ook op onze homepage.</p>
    <div class="db-reviews">
%(reviews)s
    </div>
  </section>

  <section class="faq-blok" aria-labelledby="faq">
    <h2 id="faq">Veelgestelde vragen over <span>videodeurbellen en beltrafo’s</span></h2>
%(faq)s
  </section>

  <section aria-labelledby="regio">
    <h2 id="regio">Videodeurbel laten installeren in <span>Amersfoort en omgeving</span></h2>
    <p>ElektroKlik is uw elektricien voor het installeren van videodeurbellen en het vervangen van beltrafo’s in Amersfoort en omgeving. Wij verzorgen installaties bij bestaande woningen, nieuwbouwwoningen en bedrijfspanden.</p>
    <p>U kunt onder andere bij ons terecht in Amersfoort, Leusden, Soest, Nijkerk, Hoevelaken, Baarn en Bunschoten.</p>
    <p>Woont u in een andere plaats in Midden-Nederland? Dien gerust een aanvraag in, dan controleren wij de mogelijkheden voor uw locatie. <a href="../laadpalen/werkgebied/">Bekijk ons werkgebied</a>.</p>
  </section>

  <section class="cta-blok db-cta" aria-labelledby="klaar">
    <h2 id="klaar">Klaar om uw videodeurbel te <span>laten installeren?</span></h2>
    <p>Van een draadloze videodeurbel tot een complete installatie met een nieuwe beltrafo. Stel uw installatie eenvoudig online samen en ontdek wat het kost.</p>
    <p class="db-cta-knoppen"><a class="btn-primary db-knop" href="#samenstellen" data-track="slot">Bereken mijn prijs</a> <a class="db-knop-licht" href="%(wa)s" target="_blank" rel="noopener" data-track="whatsapp">Stel een vraag via WhatsApp</a></p>
    <p class="db-klein">Vrijblijvend aanvragen • Inclusief btw • Geen telefonisch contact nodig</p>
  </section>
</article>
</main>'''

rijen = '\n'.join('        <tr><td>%s</td><td>%s</td></tr>' % (e(T[k]['tabel'] if k != 'deurbel' else 'Bedrade videodeurbel aansluiten'), p(k)) for k in TABEL)
werk_html = '\n'.join('      <div class="db-werkkaart">%s<h3>%s</h3>%s%s</div>' % (ikoon(k), t, b, ('<p><a class="db-routeknop" href="%s">%s <span aria-hidden="true">→</span></a></p>' % knop) if knop else '') for k, t, b, knop in werk)
merk_html = '\n'.join('      <div class="db-merk"><h3>%s</h3><p>%s</p></div>' % (t, e(b)) for t, b in merken)
foto_html = '\n'.join('      <figure><img src="../img/werk/%s" width="%d" height="%d" alt="%s" loading="lazy" decoding="async"></figure>' % (f, w, h, e(a)) for f, w, h, a, c in fotos)
review_html = '\n'.join('      <blockquote class="db-review"><p class="db-sterren" aria-label="5 van 5 sterren">★★★★★</p><p>“%s”</p><p class="db-rnaam"><strong>%s</strong> · %s</p></blockquote>' % (e(t), e(n), e(b)) for t, n, b in reviews)
faq_html = '\n'.join('    <details class="db-faq"><summary><h3>%s</h3></summary><div><p>%s</p></div></details>' % (q, a) for q, a in FAQ)

body = body % {'laag': eur(laagste), 'laagp': p('accu'), 'rijen': rijen, 'werk': werk_html, 'merken': merk_html, 'fotos': foto_html, 'reviews': review_html, 'faq': faq_html,
               'i1': ikoon('stap1', 'db-si'), 'i2': ikoon('stap2', 'db-si'), 'i3': ikoon('stap3', 'db-si'), 'wa': e(WA)}

pagina = '''<!DOCTYPE html>
<html lang="nl">
<head>
%(head_tags)s  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>%(titel)s</title>
  <meta name="description" content="%(meta)s" />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />
  <meta name="theme-color" content="#0a1628" />
  <link rel="canonical" href="%(url)s" />
  <meta property="og:locale" content="nl_NL" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="ElektroKlik" />
  <meta property="og:title" content="%(ogt)s" />
  <meta property="og:description" content="%(ogd)s" />
  <meta property="og:url" content="%(url)s" />
  <meta property="og:image" content="%(og)s" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="eufy videodeurbel op een bakstenen gevel, met het logo van ElektroKlik en de tekst: videodeurbel laten installeren vanaf € 60" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" href="../favicon-elektroklik.png" type="image/png" />
  <link rel="apple-touch-icon" href="../logo.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Exo+2:wght@400;600;700;800;900&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="../style.css?v=20261226" />
  <link rel="stylesheet" href="../assets/kookgroep/configurator.css" />
  <link rel="stylesheet" href="../assets/deurbel/configurator.css" />
  <link rel="stylesheet" href="../assets/deurbel/pagina.css" />
  <script type="application/ld+json">
%(ld)s
  </script>
%(pixel)s
</head>
<body>
%(nav)s
%(mob)s

%(body)s

%(footer)s

<a class="whatsapp-btn" href="https://wa.me/31850600572" target="_blank" aria-label="WhatsApp ElektroKlik">💬</a>
<div class="toast" id="toast"></div>
<div class="kg-sticky" id="kgSticky" aria-hidden="true"><a href="#samenstellen" tabindex="-1">Bereken mijn prijs <span aria-hidden="true">→</span></a></div>
<script src="../assets/deurbel/prijs.js"></script>
<script src="../assets/deurbel/configurator.js"></script>
<script>
  // Toon de vaste knop op mobiel alleen als de prijsberekening niet in beeld is
  (function () {
    var bar = document.getElementById('kgSticky'), doel = document.getElementById('deurbel');
    if (!bar || !doel || !('IntersectionObserver' in window)) return;
    var inBeeld = true;
    function zet() {
      var aan = !inBeeld && window.scrollY > 120;
      if (bar.classList.contains('zichtbaar') === aan) return;
      bar.classList.toggle('zichtbaar', aan);
      bar.setAttribute('aria-hidden', aan ? 'false' : 'true');
      bar.querySelector('a').tabIndex = aan ? 0 : -1;
      document.body.classList.toggle('kg-sticky-aan', aan);
    }
    new IntersectionObserver(function (e) { inBeeld = e[0].isIntersecting; zet(); }, { threshold: 0 }).observe(doel);
    window.addEventListener('scroll', zet, { passive: true });
  })();
</script>
<script src="../script.js?v=20261226"></script>
<script src="../consent.js" defer></script>
</body>
</html>
''' % {'head_tags': head_tags, 'titel': e(TITEL), 'meta': e(META), 'url': URL, 'ogt': e(OGT), 'ogd': e(OGD), 'og': OG,
       'ld': json.dumps(ld, ensure_ascii=False, indent=1), 'pixel': pixel, 'nav': nav, 'mob': mob, 'body': body, 'footer': footer}

os.makedirs(os.path.join(ROOT, 'videodeurbel-installeren'), exist_ok=True)
open(os.path.join(ROOT, 'videodeurbel-installeren/index.html'), 'w').write(pagina)
print('videodeurbel-installeren/index.html geschreven')
