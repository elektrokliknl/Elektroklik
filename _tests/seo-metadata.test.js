// Run: node _tests/seo-metadata.test.js
// Controleert de SEO-metadata van alle openbare, indexeerbare pagina's en de sitemap.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SITE = 'https://www.elektroklik.nl/';

function paginas(dir, uit = []) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (/^[._]/.test(n.name) || n.name === 'node_modules') continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) paginas(p, uit); else if (n.name.endsWith('.html')) uit.push(p);
  }
  return uit;
}
const ont = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const alle = (s, re) => [...s.matchAll(re)].map(m => ont(m[1]));

const indexeerbaar = [], uitgesloten = [];
for (const f of paginas(ROOT)) {
  const s = fs.readFileSync(f, 'utf8');
  const rel = path.relative(ROOT, f).split(path.sep).join('/');
  const url = SITE + rel.replace(/index\.html$/, '');
  const robots = (s.match(/<meta name="robots" content="([^"]*)"/) || [])[1] || '';
  const canon = (s.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] || '';
  if (/http-equiv="refresh"/.test(s) || /noindex/.test(robots) || canon !== url) { uitgesloten.push(url); continue; }
  const head = s.slice(0, s.indexOf('</head>'));
  indexeerbaar.push({
    url, rel,
    titels: alle(head, /<title>([^<]*)<\/title>/g),
    omschrijvingen: alle(head, /<meta name="description" content="([^"]*)"/g),
    ogT: alle(head, /<meta property="og:title" content="([^"]*)"/g),
    ogD: alle(head, /<meta property="og:description" content="([^"]*)"/g),
    ogI: alle(head, /<meta property="og:image" content="([^"]*)"/g),
    h1: (s.match(/<h1[\s>]/g) || []).length,
  });
}

let n = 0;
const t = (naam, f) => { f(); n++; };

t('27 openbare, indexeerbare pagina’s', () => assert.strictEqual(indexeerbaar.length, 27, indexeerbaar.map(p => p.url).join('\n')));
t('per pagina precies één titel, één omschrijving, één H1 en Open Graph', () => {
  for (const p of indexeerbaar) {
    assert.strictEqual(p.titels.length, 1, p.rel + ': titel'); assert(p.titels[0].trim(), p.rel + ': lege titel');
    assert.strictEqual(p.omschrijvingen.length, 1, p.rel + ': omschrijving'); assert(p.omschrijvingen[0].trim(), p.rel + ': lege omschrijving');
    assert.strictEqual(p.h1, 1, p.rel + ': H1');
    assert.strictEqual(p.ogT.length, 1, p.rel + ': og:title'); assert.strictEqual(p.ogD.length, 1, p.rel + ': og:description'); assert.strictEqual(p.ogI.length, 1, p.rel + ': og:image');
    assert(!/ElektroKlik.*ElektroKlik/.test(p.titels[0]), p.rel + ': bedrijfsnaam dubbel in de titel');
  }
});
t('geen dubbele titels of omschrijvingen', () => {
  const dubbel = a => a.filter((x, i) => a.indexOf(x) !== i);
  assert.deepStrictEqual(dubbel(indexeerbaar.map(p => p.titels[0])), []);
  assert.deepStrictEqual(dubbel(indexeerbaar.map(p => p.omschrijvingen[0])), []);
});
t('sitemap bevat precies de indexeerbare pagina’s', () => {
  const sm = fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8');
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort();
  assert.deepStrictEqual(locs, indexeerbaar.map(p => p.url).sort());
  for (const u of uitgesloten) assert(!locs.includes(u), 'niet-indexeerbare pagina in sitemap: ' + u);
});
t('spoedpagina is bijgewerkt met de offertepagina (_tools/maak-spoedpagina.py)', () => {
  const r = require('child_process').spawnSync('python3', [path.join(ROOT, '_tools/maak-spoedpagina.py'), '--check'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr || r.stdout);
});
console.log(n + ' tests geslaagd');
