/* Foto's toevoegen aan het offerteformulier (homepage en /offerte/).
 * Een fotoveld is een .hf-fotos met data-dienst; de foto's gaan alleen mee als die dienst gekozen is.
 * Foto's worden in de browser verkleind (max. 2000 px, JPEG) en meegestuurd als 'upload'.
 * Lukt versturen met foto's niet, dan wordt de aanvraag nogmaals zonder foto's verstuurd,
 * zodat de aanvraag zelf nooit verloren gaat. */
(function () {
  var MAX = 5, MAX_MB = 20;

  var css = document.createElement('style');
  css.textContent =
    '.hf-fotos{margin-top:4px}' +
    '.hf-fotos-uitleg,.hf-fotos-noot{font-size:.76rem;color:#64748b;line-height:1.5;margin:0 0 8px}' +
    '.hf-fotos-noot{margin:6px 0 0}' +
    '.hf-fotos-input{position:absolute;width:1px;height:1px;opacity:0;overflow:hidden}' +
    '.hf-veld label.hf-fotos-knop{display:inline-flex;align-items:center;gap:7px;margin:0;padding:9px 13px;border:1px dashed #94d9cf;border-radius:8px;background:#f1fbf9;color:#0b7f75;font-size:.8rem;font-weight:700;cursor:pointer;transition:background .18s,border-color .18s}' +
    '.hf-veld label.hf-fotos-knop:hover{background:#e6faf6;border-color:#14c4b4}' +
    '.hf-fotos-input:focus-visible+label.hf-fotos-knop{outline:3px solid #14c4b4;outline-offset:2px}' +
    '.hf-fotos-knop svg{width:16px;height:16px;flex:none}' +
    '.hf-fotos-lijst{list-style:none;margin:0 0 8px;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:8px}' +
    '.hf-fotos-lijst:empty{display:none}' +
    '.hf-fotos-lijst li{position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;background:#eef2f6;border:1px solid #e2e8f0;display:grid;place-items:center;font-size:.62rem;color:#64748b;text-align:center;padding:2px}' +
    '.hf-fotos-lijst img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}' +
    '.hf-fotos-weg{position:absolute;top:3px;right:3px;width:22px;height:22px;border:0;border-radius:50%;background:rgba(10,22,40,.75);color:#fff;font-size:14px;line-height:22px;cursor:pointer;padding:0}' +
    '.hf-veld label.hf-fotos-knop[hidden]{display:none}' +
    '.hf-fotos-melding{font-size:.76rem;color:#b91c1c;margin:6px 0 0}';
  document.head.appendChild(css);

  function isHeic(f) { return /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name); }
  function verklein(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type) || isHeic(file) || file.type === 'image/gif') return resolve({ file: file, preview: '' });
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var f = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * f); cv.height = Math.round(img.naturalHeight * f);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) {
          var out = b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
          resolve({ file: out, preview: URL.createObjectURL(out) });
        }, 'image/jpeg', .82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve({ file: file, preview: '' }); };
      img.src = url;
    });
  }

  var velden = [];
  document.querySelectorAll('.hf-fotos').forEach(function (box) {
    var st = { box: box, files: [] }; velden.push(st);
    var inp = box.querySelector('.hf-fotos-input'), ul = box.querySelector('.hf-fotos-lijst'),
        mel = box.querySelector('.hf-fotos-melding'), knop = box.querySelector('.hf-fotos-knop'), knopTekst = knop.querySelector('span');
    function toon() {
      ul.innerHTML = '';
      st.files.forEach(function (f, i) {
        var li = document.createElement('li');
        if (f.preview) { var im = document.createElement('img'); im.src = f.preview; im.alt = 'Foto ' + (i + 1); li.appendChild(im); }
        else li.textContent = f.file ? f.naam : 'Bezig…';
        var x = document.createElement('button'); x.type = 'button'; x.className = 'hf-fotos-weg'; x.textContent = '×';
        x.setAttribute('aria-label', 'Foto ' + (i + 1) + ' verwijderen');
        x.addEventListener('click', function () { st.files.splice(i, 1); mel.hidden = true; toon(); });
        li.appendChild(x); ul.appendChild(li);
      });
      knopTekst.textContent = st.files.length ? 'Nog een foto toevoegen' : 'Kies of maak een foto';
      knop.hidden = st.files.length >= MAX;
    }
    inp.addEventListener('change', function () {
      var melding = '';
      [].slice.call(inp.files).forEach(function (f) {
        if (st.files.length >= MAX) { melding = 'U kunt maximaal ' + MAX + ' foto’s toevoegen.'; return; }
        if (!/^image\//.test(f.type) && !isHeic(f)) { melding = '“' + f.name + '” is geen foto. Kies een JPG-, PNG- of HEIC-bestand.'; return; }
        if (f.size > MAX_MB * 1024 * 1024) { melding = '“' + f.name + '” is groter dan ' + MAX_MB + ' MB. Kies een kleinere foto.'; return; }
        var plek = { naam: f.name, file: null, preview: '' }; st.files.push(plek);
        verklein(f).then(function (r) { plek.file = r.file; plek.preview = r.preview; toon(); });
      });
      inp.value = '';
      mel.textContent = melding; mel.hidden = !melding;
      toon();
    });
  });

  function actief(st) {
    var c = document.querySelector('input[name="hf_dienst"]:checked');
    return !!c && c.value === st.box.getAttribute('data-dienst');
  }
  var VELD = 'Foto’s meterkast';

  window.EKOfferteFotos = {
    bezig: function () { return velden.some(function (s) { return actief(s) && s.files.some(function (f) { return !f.file; }); }); },
    /* Verstuurt de aanvraag; met foto's erbij, en bij een fout nogmaals zonder foto's. */
    verstuur: function (url, fd) {
      var aantal = 0;
      velden.forEach(function (s) {
        if (!actief(s)) return;
        s.files.forEach(function (f) { if (f.file) { aantal++; fd.append('upload', f.file, ('meterkast-' + aantal + '-' + f.file.name).slice(0, 90)); } });
      });
      if (aantal) fd.append(VELD, aantal + ' bijgevoegd');
      var post = function (body) { return fetch(url, { method: 'POST', body: body, headers: { Accept: 'application/json' } }); };
      if (!aantal) return post(fd);
      var zonder = function () {
        var fd2 = new FormData();
        fd.forEach(function (v, k) { if (k !== 'upload' && k !== VELD) fd2.append(k, v); });
        fd2.append(VELD, aantal + ' gekozen, maar konden niet worden meegestuurd. Vraag de klant de foto’s per e-mail of WhatsApp te sturen.');
        return post(fd2);
      };
      return post(fd).then(function (r) { return r.ok ? r : zonder(); }, zonder);
    }
  };
})();
