// TAGGO-Keygen – Oberfläche
(() => {
  const kg = window.kg;
  const $ = (s) => document.querySelector(s);
  const fmt = (iso) => { if (!iso) return 'unbegrenzt'; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
  let rows = [];
  let newest = null;

  let toastTimer = 0;
  function toast(text) {
    const t = $('#toast');
    t.textContent = text;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
  }

  function show(st) {
    $('#noKey').classList.toggle('hidden', st.hasKey);
    $('#main').classList.toggle('hidden', !st.hasKey);
    $('#nkFolder').textContent = st.folder;
    $('#folder').textContent = st.folder;
    $('#nkMsg').textContent = st.error || '';
    if (st.error && st.hasKey) toast(st.error);
    rows = st.rows || [];
    renderRows();
    if (st.hasKey) $('#name').focus();
  }

  function renderRows() {
    const q = $('#search').value.trim().toLowerCase();
    const list = rows.slice().reverse().filter((r) => !q || `${r.name} ${r.device}`.toLowerCase().includes(q));
    const tb = $('#rows');
    tb.textContent = '';
    for (const r of list) {
      const tr = document.createElement('tr');
      if (r.status === 'abgelaufen') tr.className = 'expired';
      if (newest && r.key === newest) tr.classList.add('new');
      const cells = [r.name, r.device || 'ohne Gerät (alt)', fmt(r.issued), fmt(r.until), null, r.key];
      cells.forEach((v, i) => {
        const td = document.createElement('td');
        if (i === 4) {
          const b = document.createElement('span');
          b.className = 'badge ' + r.status;
          b.textContent = r.status;
          td.appendChild(b);
        } else {
          td.textContent = v;
        }
        if (i === 5) { td.className = 'key'; td.title = r.key; }
        if (i === 1) td.style.fontFamily = 'Consolas, Menlo, monospace';
        tr.appendChild(td);
      });
      tr.addEventListener('dblclick', async () => { await kg.copy(r.key); toast(`Key von ${r.name} kopiert.`); });
      tb.appendChild(tr);
    }
    $('#empty').classList.toggle('hidden', rows.length > 0);
  }

  // Geräte-ID live prüfen
  let devTimer = 0;
  $('#device').addEventListener('input', () => {
    clearTimeout(devTimer);
    devTimer = setTimeout(async () => {
      const v = $('#device').value.trim();
      const info = $('#devInfo');
      if (!v) { info.innerHTML = '&nbsp;'; info.className = 'hint'; return; }
      const r = await kg.checkDevice(v);
      info.textContent = r.ok ? '✓ ' + r.text : r.text;
      info.className = 'hint ' + (r.ok ? 'ok' : 'bad');
    }, 150);
  });

  // Laufzeit
  const until = $('#until');
  const d = new Date(); d.setFullYear(d.getFullYear() + 1);
  until.value = d.toISOString().slice(0, 10);
  document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', () => { until.disabled = !document.querySelector('input[name=mode][value=date]').checked; }));

  async function make() {
    const mode = document.querySelector('input[name=mode]:checked').value;
    const r = await kg.issue({ name: $('#name').value, device: $('#device').value, mode, until: until.value });
    const msg = $('#makeMsg');
    if (!r.ok) { msg.textContent = r.text; msg.className = 'msg bad'; return; }
    msg.textContent = `✓ Key für ${r.row.name} erzeugt und kopiert – einfach in die E-Mail einfügen.`;
    msg.className = 'msg ok';
    $('#out').value = r.row.key;
    $('#copy').disabled = false;
    newest = r.row.key;
    rows.push(r.row);
    renderRows();
  }
  $('#make').addEventListener('click', make);
  for (const id of ['#name', '#device']) $(id).addEventListener('keydown', (e) => { if (e.key === 'Enter') make(); });
  $('#copy').addEventListener('click', async () => { await kg.copy($('#out').value); toast('Key kopiert.'); });
  $('#search').addEventListener('input', renderRows);

  $('#csv').addEventListener('click', async () => { const f = await kg.csv(); if (f) toast('Gespeichert: ' + f); });
  $('#backup').addEventListener('click', async () => { const f = await kg.backup(); if (f) toast('Gesichert in: ' + f); });
  $('#folder').addEventListener('click', (e) => { e.preventDefault(); kg.openFolder(); });
  $('#changeFolder').addEventListener('click', async () => show(await kg.chooseFolder()));
  $('#nkLoad').addEventListener('click', async () => show(await kg.loadBackup()));
  $('#nkFolderBtn').addEventListener('click', async () => show(await kg.chooseFolder()));

  kg.state().then(show);
})();
