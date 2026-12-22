// ===== GHO ELIGIO · ANAGRAFICA CLIENTI =====
// I clienti di GHO: tutta un'altra cosa rispetto alla nostra anagrafica (raccolta «clientiGho», non si mescolano mai).
// Serve poco: nome, sedi (indirizzo, città, ore di viaggio e km da noi) e i referenti di ogni sede.
// La usano il registro ore (viaggio e km in automatico), le schede di controllo GHO, i collaudi e la lavagna.
window.GHOC = (function () {
  const { esc, uid, info } = UI;
  const up = (x) => String(x || '').trim().toUpperCase();
  const tutti = (S) => (S.clientiGho || []).slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
  const cliente = (S, id) => (S.clientiGho || []).find((c) => c.id === id);
  const sede = (c, id) => (c?.sedi || []).find((s) => s.id === id);
  // «ROSSI SPA» se ha una sede sola, «ROSSI SPA — STABILIMENTO 2» se ne ha di più
  const etichetta = (c, s) => ((c.sedi || []).length > 1 ? `${c.nome} — ${s.nome || s.citta || 'SEDE'}` : c.nome);
  // tutte le coppie cliente/sede, per i menu di scelta e le ricerche
  const voci = (S) => tutti(S).flatMap((c) => (c.sedi?.length ? c.sedi : [{ id: '', nome: '' }]).map((s) => ({ c, s, et: etichetta(c, s) })));
  // dal testo scritto (es. scelto dal menu) al cliente e alla sede
  const trova = (S, testo) => { const t = up(testo); if (!t) return null; return voci(S).find((v) => up(v.et) === t) || voci(S).find((v) => up(v.c.nome) === t) || null; };
  const puo = () => UT.puo('gho.clienti') && !UT.solaLettura();

  // ---------- elenco ----------
  let cerca = '';
  function elenco(el, S) {
    const lista = tutti(S);
    el.innerHTML = `
      <section class="sg sg2 ghoc">
        <div class="card sg2-testa"><div class="grow"><h1>Clienti GHO</h1>
          <p class="muted small">${lista.length} ${lista.length === 1 ? 'cliente' : 'clienti'} ${info('I clienti di GHO ELIGIO, separati dalla nostra anagrafica. Per ogni sede scrivi le ore di viaggio e i km: nel registro ore, scegliendo il cliente, si mettono da soli in ogni giorno.')}</p></div></div>
        ${puo() ? '<a class="sg2-inizia ap-nuovo" href="#/gho/clienti/nuovo">＋ Nuovo cliente GHO</a>' : ''}
        ${lista.length > 5 ? `<input type="search" id="gcCerca" class="cerca" placeholder="🔍 CERCA CLIENTE O CITTÀ" value="${esc(cerca)}" autocomplete="off">` : ''}
        ${lista.length ? `<div class="sg2-lista" id="gcLista">${lista.map((c) => `
          <a class="sg2-riga" href="#/gho/clienti/${c.id}" data-q="${esc([c.nome, ...(c.sedi || []).flatMap((s) => [s.nome, s.citta])].join(' ').toLowerCase())}">
            <span class="d">${esc(c.nome)}<small>${(c.sedi || []).map((s) => esc([s.nome, s.citta].filter(Boolean).join(' · ') || 'sede')
              + (s.viaggio || s.km ? ` <span class="muted">(${[s.viaggio && s.viaggio + ' h', s.km && s.km + ' km'].filter(Boolean).join(' · ')})</span>` : '')).join(' · ')}</small></span>
            <span class="sg2-fr">›</span></a>`).join('')}</div>` : '<p class="nessuno">Nessun cliente GHO. Aggiungi il primo.</p>'}
      </section>`;
    const q = el.querySelector('#gcCerca');
    if (q) { const f = () => { cerca = q.value; const t = q.value.trim().toLowerCase(); el.querySelectorAll('#gcLista .sg2-riga').forEach((r) => (r.hidden = !!t && !r.dataset.q.includes(t))); }; q.oninput = f; f(); }
    return { titolo: 'Clienti GHO', indietro: '#/gho', live: true };
  }

  // ---------- scheda cliente: nome, sedi, referenti ----------
  function scheda(el, S, id) {
    const orig = id ? cliente(S, id) : null;
    if (id && !orig) { el.innerHTML = '<p class="nessuno">Cliente non trovato.</p>'; return { titolo: 'Clienti GHO', indietro: '#/gho/clienti' }; }
    const c = orig ? JSON.parse(JSON.stringify(orig)) : { id: uid(), nome: '', sedi: [] };
    if (!c.sedi.length) c.sedi.push({ id: uid(), nome: '', indirizzo: '', citta: '', viaggio: '', km: '', referenti: [] });
    const ro = !puo();
    const refHtml = (r, j) => `<div class="ghoc-ref" data-j="${j}"><input data-r="nome" placeholder="NOME" value="${esc(r.nome || '')}" ${ro ? 'disabled' : ''}>
      <input data-r="telefono" type="tel" inputmode="tel" placeholder="TELEFONO" value="${esc(r.telefono || '')}" ${ro ? 'disabled' : ''}>
      <input data-r="email" type="email" placeholder="EMAIL" data-libero value="${esc(r.email || '')}" ${ro ? 'disabled' : ''}>
      ${ro ? '' : '<button type="button" class="btn ghost small danger" data-rmr aria-label="Togli referente">×</button>'}</div>`;
    const sedeHtml = (s, i) => `<div class="card ghoc-sede" data-i="${i}">
        <div class="ghoc-sh"><b>${c.sedi.length > 1 ? `${i + 1}ª sede` : 'Sede'}</b>${!ro && c.sedi.length > 1 ? '<button type="button" class="btn ghost small danger" data-rms>× Togli sede</button>' : ''}</div>
        <div class="due"><label>Nome sede<input data-s="nome" placeholder="es. STABILIMENTO 2 (se ne ha una sola puoi lasciarlo vuoto)" value="${esc(s.nome || '')}" ${ro ? 'disabled' : ''}></label>
          <label>Città<input data-s="citta" value="${esc(s.citta || '')}" ${ro ? 'disabled' : ''}></label></div>
        <label>Indirizzo<input data-s="indirizzo" value="${esc(s.indirizzo || '')}" ${ro ? 'disabled' : ''}></label>
        <div class="due"><label>Ore di viaggio (andata e ritorno)<input data-s="viaggio" inputmode="decimal" placeholder="es. 1,5" value="${esc(s.viaggio || '')}" ${ro ? 'disabled' : ''}></label>
          <label>Km (andata e ritorno)<input data-s="km" inputmode="decimal" value="${esc(s.km || '')}" ${ro ? 'disabled' : ''}></label></div>
        <span class="lab">Referenti</span>
        <div class="ghoc-refs">${(s.referenti || []).map(refHtml).join('') || '<p class="muted small">Nessun referente.</p>'}</div>
        ${ro ? '' : '<button type="button" class="btn ghost small" data-addr>+ Aggiungi referente</button>'}
      </div>`;
    function disegna() {
      const y = window.scrollY;
      el.innerHTML = `
        <form class="sg form ghoc-form" id="fGc" novalidate>
          <div class="card"><h1>${orig ? 'Cliente GHO' : 'Nuovo cliente GHO'} ${info('Solo per i lavori fatti per GHO ELIGIO: non entra nella nostra anagrafica. Ore di viaggio e km sono andata e ritorno: nel registro ore si mettono da soli in ogni giorno quando scegli questo cliente.')}</h1>
            <label>Nome cliente<input name="nome" value="${esc(c.nome)}" placeholder="es. ROSSI SPA" ${ro ? 'disabled' : ''}></label></div>
          <div id="gcSedi">${c.sedi.map(sedeHtml).join('')}</div>
          ${ro ? '' : '<button type="button" class="btn ghost" id="gcAddS">+ Aggiungi sede</button>'}
          <div class="azioni-form">
            ${orig && !ro ? '<button type="button" class="btn danger ghost" id="gcElimina">Elimina</button>' : ''}<span class="grow"></span>
            <a class="btn ghost" href="#/gho/clienti">${ro ? 'Indietro' : 'Annulla'}</a>${ro ? '' : '<button class="btn" type="submit">Salva</button>'}
          </div>
        </form>`;
      collega(); window.scrollTo(0, y);
    }
    function leggi() {
      const F = el.querySelector('#fGc');
      c.nome = F.elements.nome.value;
      F.querySelectorAll('.ghoc-sede').forEach((b, i) => { const s = c.sedi[i];
        b.querySelectorAll('[data-s]').forEach((x) => (s[x.dataset.s] = x.value));
        b.querySelectorAll('.ghoc-ref').forEach((x, j) => x.querySelectorAll('[data-r]').forEach((y) => (s.referenti[j][y.dataset.r] = y.value))); });
    }
    function collega() {
      const F = el.querySelector('#fGc'); if (ro) return;
      const si = (b) => +b.closest('.ghoc-sede').dataset.i;
      F.querySelector('#gcAddS').onclick = () => { leggi(); c.sedi.push({ id: uid(), nome: '', indirizzo: '', citta: '', viaggio: '', km: '', referenti: [] }); disegna(); };
      F.querySelectorAll('[data-rms]').forEach((b) => (b.onclick = () => { leggi(); if (!UI.conferma('Togliere questa sede?')) return; c.sedi.splice(si(b), 1); disegna(); }));
      F.querySelectorAll('[data-addr]').forEach((b) => (b.onclick = () => { leggi(); const s = c.sedi[si(b)]; (s.referenti = s.referenti || []).push({ nome: '', telefono: '', email: '' }); disegna(); }));
      F.querySelectorAll('[data-rmr]').forEach((b) => (b.onclick = () => { leggi(); c.sedi[si(b)].referenti.splice(+b.closest('.ghoc-ref').dataset.j, 1); disegna(); }));
      F.onsubmit = async (e) => {
        e.preventDefault(); leggi();
        c.nome = up(c.nome); if (!c.nome) { F.elements.nome.focus(); return UI.toast('Scrivi il nome del cliente', 'err'); }
        if (tutti(S).some((x) => x.id !== c.id && up(x.nome) === c.nome)) return UI.toast('C\'è già un cliente GHO con questo nome', 'err');
        c.sedi = c.sedi.map((s) => ({ ...s, nome: up(s.nome), citta: up(s.citta), indirizzo: up(s.indirizzo), viaggio: String(s.viaggio || '').trim(), km: String(s.km || '').trim(),
          referenti: (s.referenti || []).map((r) => ({ nome: up(r.nome), telefono: String(r.telefono || '').trim(), email: String(r.email || '').trim().toLowerCase() })).filter((r) => r.nome || r.telefono || r.email) }));
        try { await UI.salva('clientiGho', JSON.parse(JSON.stringify(c))); } catch (er) { return; }
        UT.registra(orig ? 'modifica' : 'creazione', 'Cliente GHO ' + c.nome);
        UI.toast('Salvato', 'ok'); location.hash = '#/gho/clienti';
      };
      F.querySelector('#gcElimina')?.addEventListener('click', async () => {
        if (!UI.conferma(`Eliminare il cliente GHO ${c.nome}?\n\nGli interventi già fatti restano con il nome scritto.`)) return;
        await Backend.remove('clientiGho', c.id); UT.registra('eliminazione', 'Cliente GHO ' + c.nome); location.hash = '#/gho/clienti';
      });
    }
    disegna();
    return { titolo: orig ? c.nome || 'Cliente GHO' : 'Nuovo cliente GHO', indietro: '#/gho/clienti', live: false };
  }

  function route(el, S, parti) {
    if (parti[2] === 'nuovo') return puo() ? scheda(el, S, null) : elenco(el, S);
    if (parti[2]) return scheda(el, S, parti[2]);
    return elenco(el, S);
  }
  return { route, tutti, cliente, sede, voci, trova, etichetta };
})();
