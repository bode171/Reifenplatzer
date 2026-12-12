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
    renderOnline(st.online);
    if (st.upload && !st.upload.ok) toast(st.upload.text);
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
      if (r.status === 'gesperrt') tr.className = 'blocked';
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
      const acts = document.createElement('td'); acts.className = 'acts';
      const bl = document.createElement('button');
      bl.textContent = r.status === 'gesperrt' ? 'Entsperren' : 'Sperren';
      if (r.status !== 'gesperrt') bl.className = 'warn';
      bl.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const on = r.status !== 'gesperrt';
        if (on && !confirm(`Key von „${r.name}“ sperren?\n\nTAGGO lässt sich mit diesem Key dann nicht mehr starten, sobald das Gerät das nächste Mal online ist.`)) return;
        bl.disabled = true;
        const st = await kg.block({ key: r.key, on });
        show(st);
        if (!st.upload || st.upload.ok) toast(on ? `Key von ${r.name} gesperrt und hochgeladen.` : `Key von ${r.name} wieder freigegeben.`);
      });
      const del = document.createElement('button');
      del.textContent = 'Löschen';
      del.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const extra = r.status === 'gesperrt' ? 'Die Sperre bleibt bestehen.' : 'Achtung: Der Key funktioniert beim Kunden trotzdem weiter. Zum Abschalten „Sperren“ benutzen.';
        if (!confirm(`Key von „${r.name}“ aus der Liste löschen?\n\n${extra}`)) return;
        show(await kg.remove(r.key));
        toast(`Key von ${r.name} aus der Liste gelöscht.`);
      });
      acts.append(bl, del);
      tr.appendChild(acts);
      tr.addEventListener('dblclick', async () => { await kg.copy(r.key); toast(`Key von ${r.name} kopiert.`); });
      tb.appendChild(tr);
    }
    $('#empty').classList.toggle('hidden', rows.length > 0);
  }

  function renderOnline(o) {
    const el = $('#online');
    if (!o) { el.textContent = ''; return; }
    const when = o.hochgeladen ? new Date(o.hochgeladen).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    if (!o.token) { el.textContent = o.anzahl ? `⚠ ${o.anzahl} Sperre(n) noch nicht online – GitHub-Zugang einrichten` : 'Sperrliste: GitHub-Zugang noch nicht eingerichtet'; el.className = 'online small ' + (o.anzahl ? 'pending' : 'muted'); }
    else if (o.ausstehend) { el.textContent = '⚠ Sperrliste noch nicht hochgeladen – '; const a = document.createElement('a'); a.href = '#'; a.textContent = 'jetzt hochladen'; a.onclick = async (e) => { e.preventDefault(); const st = await kg.upload(); show(st); if (st.upload && st.upload.ok) toast('Sperrliste hochgeladen.'); }; el.appendChild(a); el.className = 'online small pending'; }
    else { el.textContent = `✓ Sperrliste online${when ? ' (' + when + ')' : ''} · ${o.anzahl} gesperrt`; el.className = 'online small good'; }
  }

  // GitHub-Zugang
  const dlg = $('#ghDlg');
  $('#ghBtn').addEventListener('click', () => { $('#ghMsg').textContent = ''; $('#ghToken').value = ''; dlg.classList.remove('hidden'); $('#ghToken').focus(); });
  $('#ghCancel').addEventListener('click', () => dlg.classList.add('hidden'));
  $('#ghLink').addEventListener('click', (e) => { e.preventDefault(); kg.openUrl('https://github.com/settings/personal-access-tokens/new'); });
  $('#ghSave').addEventListener('click', async () => {
    const msg = $('#ghMsg');
    msg.textContent = 'Wird geprüft …'; msg.className = 'msg';
    const r = await kg.setToken($('#ghToken').value);
    if (r.state) show(r.state);
    if (r.ok) { dlg.classList.add('hidden'); toast('GitHub-Zugang gespeichert – die Sperrliste ist online.'); }
    else { msg.textContent = r.text; msg.className = 'msg bad'; }
  });
  $('#ghRemove').addEventListener('click', async () => { const r = await kg.setToken(''); show(r.state); dlg.classList.add('hidden'); toast('GitHub-Zugang entfernt.'); });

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
