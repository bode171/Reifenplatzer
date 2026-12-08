// TAGGO – Seite zum Eingeben des Lizenz-Keys
(async () => {
  const api = window.rp;
  const $ = (s) => document.querySelector(s);
  const fmt = (iso) => { const [y, m, d] = String(iso).split('-'); return `${d}.${m}.${y}`; };
  const change = new URLSearchParams(location.search).has('aendern');

  try {
    const s = (await api.loadSettings()) || {};
    if (s.theme === 'light') document.body.classList.add('light');
  } catch (e) { /* egal */ }

  const msg = (text, kind) => { const m = $('#licMsg'); m.textContent = text || ''; m.className = 'lic-msg' + (kind ? ' ' + kind : ''); };

  const st = await api.licenseStatus();
  $('#licDevice').textContent = st.device || '–';
  $('#licCopy').addEventListener('click', async () => {
    const c = await api.licenseCopyDevice();
    if (c) { $('#licCopy').textContent = 'Kopiert ✓'; setTimeout(() => { $('#licCopy').textContent = 'Kopieren'; }, 1800); }
  });
  if (change && st.ok) {
    $('#licTitle').textContent = 'Lizenz';
    $('#licCurrent').classList.remove('hidden');
    $('#licCurrent').textContent = `Lizenziert für: ${st.name || '–'} · gültig bis ${fmt(st.expires)}` + (st.boundDevice ? '' : ' · ohne Gerätebindung (älterer Key)');
    $('#licBack').classList.remove('hidden');
    $('#licQuit').classList.add('hidden');
    msg('Hier können Sie einen neuen Key eingeben, z. B. zur Verlängerung.');
  } else if (!st.none) {
    msg(st.reason, 'bad');
  } else {
    msg('Willkommen! Bitte geben Sie Ihren Lizenz-Key ein, um TAGGO zu nutzen.');
  }

  async function go() {
    const key = $('#licKey').value.trim();
    if (!key) { msg('Bitte zuerst den Key einfügen.', 'bad'); return; }
    $('#licGo').disabled = true;
    const r = await api.licenseActivate(key);
    if (r.ok) {
      msg(`Freigeschaltet für ${r.name || '–'} · gültig bis ${fmt(r.expires)}. Das Programm startet …`, 'good');
    } else {
      msg(r.reason, 'bad');
      $('#licGo').disabled = false;
    }
  }

  $('#licGo').addEventListener('click', go);
  $('#licKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  $('#licQuit').addEventListener('click', () => api.quit());
  $('#licBack').addEventListener('click', () => api.licenseOpen());
  $('#licKey').focus();
})();
