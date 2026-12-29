// ===== MAGAZZINO RICAMBI E LISTINO PREZZI =====
// Un solo archivio di articoli (collezione «articoli»): codice nostro progressivo GI0001, codice del costruttore,
// descrizione, ubicazione, quantità, quantità minima, prezzo nostro, maggiorazione % e prezzo cliente.
// La quantità NON si scrive a mano nei documenti: è calcolata =
//   base (quantità iniziale o rettifiche) + carichi − materiale usato in rapportini, interventi GHO e DDT.
// Così se un documento si modifica o si elimina, la merce torna da sola a magazzino.
// I prezzi li vede solo chi ha la funzione «prezzi» (di partenza il Master): mai su rapportini e DDT.
window.MAG = (function () {
  const { esc, uid, info, fmt, oggi } = UI;
  const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(n) ? n : 0; };
  const numO = (v) => { if (v === null || v === undefined || String(v).trim() === '') return null; const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const q = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
  const euro = (n) => (n == null ? '—' : n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }));
  const due = (n) => (n == null ? '' : String(Math.round(n * 100) / 100).replace('.', ','));

  const articoli = (S) => S.articoli || [];
  const trova = (S, id) => articoli(S).find((a) => a.id === id);
  const impostazioni = (S) => (S.impostazioni || []).find((x) => x.id === 'magazzino') || { id: 'magazzino' };
  const maggNormale = (S) => numO(impostazioni(S).maggiorazione);

  // ---------- codici ----------
  const prossimoN = (S) => Math.max(0, ...articoli(S).map((a) => +a.n || 0)) + 1;
  const codice = (n) => 'GI' + String(n).padStart(4, '0');

  // ---------- prezzi ----------
  // maggiorazione dell'articolo (se vuota vale quella normale del listino)
  const maggDi = (S, a) => (numO(a.magg) ?? maggNormale(S));
  // prezzo cliente: prezzo nostro + maggiorazione (del cliente se l'ha in anagrafica, altrimenti dell'articolo)
  function prezzoCliente(S, a, cliente) {
    const nostro = numO(a.prezzoNostro);
    const mc = cliente ? numO(cliente.maggiorazione) : null;
    if (nostro != null && mc != null) return nostro * (1 + mc / 100);
    if (nostro != null && maggDi(S, a) != null) return nostro * (1 + maggDi(S, a) / 100);
    return numO(a.prezzoCliente);
  }

  // ---------- giacenze ----------
  // quanto materiale di ogni articolo è uscito nei documenti
  function usi(S) {
    const m = {};
    const add = (id, qta, doc) => { if (!id) return; (m[id] = m[id] || { tot: 0, doc: [] }); m[id].tot += qta; m[id].doc.push({ ...doc, qta }); };
    const ddtQ = {};
    (S.ddt || []).forEach((d) => (d.righe || []).forEach((r) => {
      if (!r.articoloId) return; const x = num(r.qta);
      add(r.articoloId, x, { tipo: 'DDT', t: 'DDT ' + DDT.numeroDi(d), data: d.data, href: '#/rapportini/ddt/' + d.id });
      ddtQ[d.id] = ddtQ[d.id] || {}; ddtQ[d.id][r.articoloId] = (ddtQ[d.id][r.articoloId] || 0) + x;
    }));
    (S.rapportini || []).forEach((r) => {
      // se il rapportino è abbinato a un DDT, il materiale già uscito con il DDT non si scala due volte
      const giaDdt = { ...(r.ddtId ? ddtQ[r.ddtId] || {} : {}) };
      const per = {};
      (r.materiali || []).forEach((x) => { if (x.articoloId) per[x.articoloId] = (per[x.articoloId] || 0) + num(x.qta); });
      Object.entries(per).forEach(([id, tot]) => { const resto = Math.max(0, tot - (giaDdt[id] || 0)); if (resto) add(id, resto, { tipo: 'RAP', t: 'Rapportino ' + (r.numero ? r.numero + '/' + r.anno : '(numero in arrivo)'), data: (r.giorni?.[0]?.data) || r.dataConsegna, href: '#/rapportini/r/' + r.id }); });
    });
    (S.oreGho || []).forEach((r) => (r.materiali || []).forEach((x) => { if (x.nostro && x.articoloId) add(x.articoloId, num(x.qta) || 1, { tipo: 'GHO', t: 'GHO ' + (r.cliente || ''), data: r.data, href: '#/gho/ore/' + r.id }); }));
    return m;
  }
  const caricato = (a) => (a.carichi || []).reduce((t, c) => t + num(c.qta), 0);
  const giacenza = (S, a, U) => num(a.base) + caricato(a) - ((U || usi(S))[a.id]?.tot || 0);
  // da riordinare: sotto la quantità minima (uguale alla minima va ancora bene)
  const sottoScorta = (S, a, U) => numO(a.qtaMin) != null && giacenza(S, a, U) < num(a.qtaMin);
  const daRiordinare = (S) => { const U = usi(S); return articoli(S).filter((a) => !a.eliminato && sottoScorta(S, a, U)); };
  // avviso in home (sopra i promemoria): gli articoli sotto la quantità minima
  function avvisoHome(S) {
    if (!UT.puo('sez.magazzino')) return '';
    const U = usi(S), l = daRiordinare(S).sort((a, b) => (a.descrizione || '').localeCompare(b.descrizione || ''));
    if (!l.length) return '';
    return `<div class="card memo-home riord-home">${UI.tendina('riord', l.length, `📦 Da ordinare <span class="pill st-scaduto">${l.length}</span> ${info('Articoli del magazzino scesi sotto la quantità minima. Spariscono da qui quando arriva la merce («+ Carico» sull\'articolo) o quando sistemi la quantità in «Inventario».')}`, `
      ${l.slice(0, 6).map((a) => `<a class="memo-riga riord-riga" href="#/magazzino/a/${a.id}"><span>📦</span><div class="grow"><b>${esc(a.descrizione)}</b><small>${esc([a.codice, a.codCostruttore, a.ubicazione && '📍 ' + a.ubicazione].filter(Boolean).join(' · '))}</small></div><span class="riord-q"><b class="txt-ko">${q(giacenza(S, a, U))}</b><small>min ${q(num(a.qtaMin))}</small></span></a>`).join('')}
      ${l.length > 6 ? `<a class="link" href="#/magazzino">… e altri ${l.length - 6}: apri il magazzino</a>` : ''}`)}</div>`;
  }
  const badge = (S) => { const n = daRiordinare(S).length; return n ? `${n} ${n === 1 ? 'articolo' : 'articoli'} da riordinare` : ''; };

  // componente di recupero = asterisco dopo il codice (la parola «recupero» non compare mai sulle stampe)
  const ast = (a) => (a.recupero ? ' *' : '');
  const codVis = (a) => (a.codCostruttore || a.codice || '—') + ast(a);
  const testoArt = (a) => [a.codice, a.codCostruttore, a.marca, a.descrizione, a.ubicazione, a.note].join(' ').toLowerCase();
  const marche = (S) => [...new Set(articoli(S).map((a) => a.marca).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'it'));
  const cerca = (S, t) => {
    const parole = String(t || '').toLowerCase().split(/\s+/).filter(Boolean);
    return articoli(S).filter((a) => !a.eliminato && parole.every((p) => testoArt(a).includes(p)))
      .sort((a, b) => (a.descrizione || '').localeCompare(b.descrizione || ''));
  };

  // ---------- ricerca articolo dentro i documenti (rapportini, GHO, DDT) ----------
  // input = casella dove si scrive; scegli(art) = cosa fare quando si tocca un articolo
  function collegaRicerca(input, scegli, { soloSe } = {}) {
    if (!input || !UT.puo('sez.magazzino')) return;
    const box = document.createElement('div'); box.className = 'art-pop'; box.hidden = true;
    input.insertAdjacentElement('afterend', box);
    input.parentElement.classList.add('art-host');
    let lista = [];
    const mostra = () => {
      const S = App.dati(), t = input.value.trim();
      if (t.length < 2 || (soloSe && !soloSe())) { box.hidden = true; return; }
      const U = usi(S);
      lista = cerca(S, t).slice(0, 8);
      box.innerHTML = lista.length ? lista.map((a, i) => `<button type="button" data-i="${i}"><b>${esc(a.codice + ast(a))}</b>${a.codCostruttore || a.marca ? ` <small>${esc([a.codCostruttore, a.marca].filter(Boolean).join(' · '))}</small>` : ''}<span>${esc(a.descrizione)}</span><em class="${giacenza(S, a, U) <= 0 ? 'txt-ko' : ''}">${q(giacenza(S, a, U))} a mag.</em></button>`).join('') : '';
      box.hidden = !lista.length;
      box.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); box.hidden = true; scegli(lista[+b.dataset.i]); }));
    };
    input.addEventListener('input', mostra);
    input.addEventListener('focus', mostra);
    input.addEventListener('blur', () => setTimeout(() => (box.hidden = true), 150));
  }

  // ---------- PAGINE ----------
  let filtro = { q: '', cli: '' };
  // sotto-schede: Magazzino · Inventario (solo quantità) · Listino prezzi (solo prezzi)
  function tabs(attiva) {
    const t = [['mag', '#/magazzino', '📦 Magazzino'], ['inv', '#/magazzino/inventario', '🔢 Inventario'], UT.puo('prezzi') && ['listino', '#/magazzino/listino', '💶 Listino']].filter(Boolean);
    return t.length > 1 ? `<nav class="tabs tabs-scheda">${t.map(([k, h, l]) => `<a class="tab ${attiva === k ? 'on' : ''}" href="${h}"><b>${l}</b></a>`).join('')}</nav>` : '';
  }
  const puoModificare = () => UT.puo('mag.modifica') && !UT.solaLettura();

  // codici GI senza buchi: gli articoli mai usati si rinumerano 1, 2, 3…; quelli già usati in un documento
  // (o eliminati ma presenti in un documento) tengono il loro numero, così i documenti già fatti non cambiano
  // ordine dell'elenco (resta scelto su questo dispositivo)
  const ORD_L = [['nome', 'Nome'], ['gi', 'N° GI'], ['cod', 'Codice costruttore'], ['marca', 'Marca'], ['qta', 'Quantità'], ['ubic', 'Ubicazione / piano']];
  let ordL = 'nome', giu = false;   // giu = dal più grande al più piccolo (Z→A, 9→1)
  try { ordL = localStorage.getItem('gid_mag_ord') || 'nome'; if (ordL === 'qtaGiu') { ordL = 'qta'; giu = true; } giu = giu || localStorage.getItem('gid_mag_giu') === '1'; } catch (e) {}
  // testo della freccia: lettere per nomi e codici, numeri per N° GI e quantità
  const testoDir = (k, g) => (['gi', 'qta'].includes(k) ? (g ? '↓ 9→1' : '↑ 1→9') : (g ? '↓ Z→A' : '↑ A→Z'));
  const freccia = () => `<button type="button" class="btn ghost mag-dir" id="magDir" title="${giu ? 'Dal più grande al più piccolo: tocca per invertire' : 'Dal più piccolo al più grande: tocca per invertire'}" aria-label="Inverti ordine">${testoDir(ordL, giu)}</button>`;
  const ordina = (S, lista) => {
    const U = usi(S), t = (x) => String(x || '');
    const cmp = { nome: (a, b) => t(a.descrizione).localeCompare(t(b.descrizione), 'it'),
      gi: (a, b) => (+a.n || 0) - (+b.n || 0),
      cod: (a, b) => t(a.codCostruttore || '~').localeCompare(t(b.codCostruttore || '~'), 'it', { numeric: true }),
      marca: (a, b) => t(a.marca || '~').localeCompare(t(b.marca || '~'), 'it'),
      qta: (a, b) => giacenza(S, a, U) - giacenza(S, b, U),
      ubic: (a, b) => t(a.ubicazione || '~').localeCompare(t(b.ubicazione || '~'), 'it', { numeric: true }) }[ordL] || (() => 0);
    const v = giu ? -1 : 1;
    return lista.slice().sort((a, b) => v * (cmp(a, b) || t(a.descrizione).localeCompare(t(b.descrizione), 'it')));
  };
  const barraOrdine = () => `<div class="barra-cerca mag-barra"><input type="search" class="cerca" data-f="q" placeholder="Cerca codice, descrizione, posto…" value="${esc(filtro.q)}">
    <label class="mag-ord">Ordina per<select id="magOrd">${ORD_L.map(([k, l]) => `<option value="${k}" ${k === ordL ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${freccia()}</div>`;
  const collegaOrdine = (el) => {
    const x = el.querySelector('#magOrd'); if (x) x.onchange = () => { ordL = x.value; try { localStorage.setItem('gid_mag_ord', ordL); } catch (e) {} App.ridisegna(); };
    const d = el.querySelector('#magDir'); if (d) d.onclick = () => { giu = !giu; try { localStorage.setItem('gid_mag_giu', giu ? '1' : ''); } catch (e) {} App.ridisegna(); };
  };
  let rinumerando = false;
  async function rinumera(S) {
    if (rinumerando || !puoModificare()) return 0;
    const U = usi(S), tutti = articoli(S);
    const fissi = new Set(tutti.filter((a) => a.eliminato || U[a.id]).map((a) => +a.n || 0));
    const mobili = tutti.filter((a) => !a.eliminato && !U[a.id]).sort((a, b) => (+a.n || 0) - (+b.n || 0));
    const cambi = []; let k = 1;
    mobili.forEach((a) => { while (fissi.has(k)) k++; if (+a.n !== k) cambi.push({ ...a, n: k, codice: codice(k) }); k++; });
    if (!cambi.length) return 0;
    rinumerando = true;
    try { for (const d of cambi) await UI.salva('articoli', d); } finally { rinumerando = false; }
    return cambi.length;
  }
  function lista(el, S) {
    rinumera(S).then((n) => n && UI.toast(`Codici GI riordinati (${n})`, 'ok'));
    const U = usi(S), riord = daRiordinare(S);
    const elenco = ordina(S, cerca(S, filtro.q));
    el.innerHTML = `
      <section class="cli mag">
        ${tabs('mag')}
        <div class="sez-head"><h1>Magazzino ricambi ${info('Tutti gli articoli con la quantità che c\'è a magazzino. La quantità scende da sola quando il materiale si usa in un rapportino, in un intervento GHO o in un DDT. Quando arriva merce tocca l\'articolo e poi «+ Carico». Se la quantità scende sotto la minima, l\'articolo va in «Da riordinare» e compare un avviso in home. Per sistemare le quantità dopo un conteggio usa «Inventario». L\'asterisco * dopo il codice indica un componente di recupero. Con «🖨️ Stampa elenco» stampi o salvi in PDF tutto, solo i nuovi o solo quelli con *.')}</h1>
          <a class="btn ghost" href="#/magazzino/stampa">🖨️ Stampa elenco</a>
          ${puoModificare() && articoli(S).some((a) => !a.eliminato && !a.marca) ? '<a class="btn ghost" href="#/magazzino/marche">🏷 Sistema marche</a>' : ''}
          ${puoModificare() ? '<button class="btn fab" id="btnNuovo"><span class="fab-piu">+</span><span class="fab-txt"> Nuovo articolo</span></button>' : ''}</div>
        ${riord.length ? `<details class="card mag-riord" ${riord.length <= 6 ? 'open' : ''}><summary><b>⚠️ Da riordinare (${riord.length})</b></summary>
          <div class="elenco">${riord.map((a) => riga(S, a, U)).join('')}</div></details>` : ''}
        ${barraOrdine()}
        <div class="elenco">${elenco.map((a) => riga(S, a, U)).join('') || `<p class="nessuno">${articoli(S).length ? 'Nessun articolo trovato.' : 'Ancora nessun articolo. Crea il primo con «+ Nuovo articolo».'}</p>`}</div>
      </section>`;
    collegaFiltri(el); collegaOrdine(el);
    el.querySelector('#btnNuovo')?.addEventListener('click', () => modale(S, null));
    return { titolo: 'Magazzino ricambi', indietro: '#/', live: true };
  }
  function riga(S, a, U) {
    const g = giacenza(S, a, U), basso = sottoScorta(S, a, U);
    // nell'elenco solo codice costruttore, descrizione e pezzi a magazzino: il resto si vede aprendo l'articolo
    return `<a class="riga mag-riga ${basso ? 'basso' : ''}" href="#/magazzino/a/${a.id}">
      <div class="riga-main"><b class="mag-cc">${esc(codVis(a))}</b>${a.marca ? `<small class="mag-marca">${esc(a.marca)}</small>` : ''}<span class="mag-desc">${esc(a.descrizione)}</span>${a.note ? `<small class="mag-note">📝 ${esc(a.note)}</small>` : ''}</div>
      <div class="mag-qta ${basso ? 'txt-ko' : ''}"><b>${q(g)}</b><small>a mag.</small></div>›</a>`;
  }
  function collegaFiltri(el) {
    el.querySelectorAll('[data-f]').forEach((x) => x.addEventListener(x.tagName === 'INPUT' ? 'input' : 'change', () => {
      filtro[x.dataset.f] = x.value;
      if (x.tagName === 'INPUT') { clearTimeout(collegaFiltri.t); collegaFiltri.t = setTimeout(() => App.ridisegna(), 300); } else App.ridisegna();
    }));
  }

  // ---------- scheda articolo ----------
  function scheda(el, S, a) {
    const U = usi(S), g = giacenza(S, a, U), pr = UT.puo('prezzi');
    const mov = [
      ...(a.carichi || []).map((c) => ({ data: c.data, t: `➕ Carico${c.nota ? ' · ' + c.nota : ''}${c.daNome ? ' · ' + c.daNome : ''}`, qta: num(c.qta), id: c.id })),
      ...(U[a.id]?.doc || []).map((d) => ({ data: d.data, t: d.t, href: d.href, qta: -d.qta }))
    ].sort((x, y) => (y.data || '').localeCompare(x.data || ''));
    const campo = (l, v) => `<div class="campo"><span>${l}</span><b>${v || '<i class="muted">—</i>'}</b></div>`;
    el.innerHTML = `
      <section class="cli mag">
        <div class="card">
          <div class="card-head"><h2>${esc(a.codice + ast(a))} · ${esc(a.descrizione)}</h2><span class="mag-az">${puoModificare() ? '<button class="btn ghost small" id="btnMod">✏️ Modifica</button>' : ''}${UT.puo('mag.elimina') && !UT.solaLettura() ? '<button class="btn ghost small danger" id="btnElim">🗑 Elimina</button>' : ''}</span></div>
          <div class="griglia-campi">
            ${campo('Codice nostro', esc(a.codice))}
            ${campo('Codice costruttore', esc(a.codCostruttore))}
            ${campo('Marca / produttore', esc(a.marca))}
            ${campo('Tipo', a.recupero ? '* Di recupero' : 'Nuovo')}
            ${campo('Descrizione', esc(a.descrizione))}
            ${campo('Ubicazione', esc(a.ubicazione))}
            ${a.note ? `<div class="campo campo-largo"><span>Note</span><b class="mag-note-s">${esc(a.note)}</b></div>` : ''}
            ${campo('Quantità a magazzino', `<span class="${sottoScorta(S, a, U) ? 'txt-ko' : ''}">${q(g)}</span>`) + campo('Quantità minima', numO(a.qtaMin) != null ? q(num(a.qtaMin)) : '')}
            ${pr ? campo('Prezzo nostro', euro(numO(a.prezzoNostro))) + campo('Maggiorazione', maggDi(S, a) != null ? due(maggDi(S, a)) + ' %' + (numO(a.magg) == null ? ' <small class="muted">(normale)</small>' : '') : '') + campo('Prezzo cliente', euro(prezzoCliente(S, a))) : ''}
          </div>
          ${puoModificare() ? '<div class="azioni-form"><button class="btn" id="btnCarico">+ Carico</button></div>' : ''}
        </div>
        ${`<div class="card"><div class="card-head"><h2>Movimenti ${info('Carichi (merce arrivata) e materiale usato nei documenti. Tocca un documento per aprirlo. Le quantità sistemate da «Inventario» non compaiono qui.')}</h2></div>
          <div class="mag-mov">${mov.map((m) => `<${m.href ? `a href="${m.href}"` : 'div'} class="mag-mov-r"><span class="muted small">${m.data ? fmt(m.data) : ''}</span><span class="grow">${esc(m.t)}</span><b class="${m.qta < 0 ? 'txt-ko' : 'txt-ok'}">${m.qta > 0 ? '+' : ''}${q(m.qta)}</b>${m.id && puoModificare() ? `<button type="button" class="link txt-ko" data-togli="${m.id}" aria-label="Togli carico">✕</button>` : ''}</${m.href ? 'a' : 'div'}>`).join('') || '<p class="muted small">Nessun movimento.</p>'}</div></div>`}
      </section>`;
    el.querySelector('#btnMod')?.addEventListener('click', () => modale(S, a));
    // elimina: se non è mai stato usato sparisce del tutto; se è già in qualche documento lo nascondo soltanto
    // (i rapportini, DDT e interventi già fatti continuano a mostrarlo uguale)
    el.querySelector('#btnElim')?.addEventListener('click', async () => {
      const usato = (U[a.id]?.doc || []).length;
      if (!UI.conferma(`Eliminare l'articolo ${a.codice + ast(a)} · ${a.descrizione}?` + (usato ? `\n\nÈ già usato in ${usato} ${usato === 1 ? 'documento' : 'documenti'}: lì resta com'è, sparisce solo dal magazzino.` : ''))) return;
      if (usato) await UI.salva('articoli', { ...a, eliminato: true, eliminatoIl: new Date().toISOString() });
      else { await Backend.remove('articoli', a.id); S.articoli = articoli(S).filter((x) => x.id !== a.id); }
      UT.registra('eliminazione', `Articolo magazzino ${a.codice} ${a.descrizione}`);
      UI.toast('Articolo eliminato', 'ok'); location.hash = '#/magazzino';
    });
    el.querySelector('#btnCarico')?.addEventListener('click', () => UI.modal({
      titolo: '+ Carico · ' + a.codice, infoTxt: 'Scrivi quanti pezzi sono arrivati: si aggiungono alla quantità a magazzino.',
      campi: [{ k: 'qta', label: 'Quantità arrivata', num: true, req: true, mezza: true }, { k: 'data', label: 'Data', tipo: 'date', mezza: true }, { k: 'nota', label: 'Nota', placeholder: 'es. fornitore, DDT fornitore…' }],
      valori: { data: oggi() }, testoSalva: 'Carica',
      onSalva: async (v) => {
        const x = numO(v.qta); if (!x) { UI.toast('Scrivi la quantità', 'err'); return false; }
        const io = UT.attuale();
        await UI.salva('articoli', { ...a, carichi: [...(a.carichi || []), { id: uid(), qta: x, data: v.data || oggi(), nota: v.nota || '', da: io?.id || '', daNome: io ? UT.breve(io) : '' }] });
        UI.toast(`Caricati ${q(x)} pezzi`, 'ok');
      }
    }));
    el.querySelectorAll('[data-togli]').forEach((b) => (b.onclick = async (e) => {
      e.preventDefault(); if (!UI.conferma('Togliere questo carico? La quantità a magazzino scende.')) return;
      await UI.salva('articoli', { ...a, carichi: (a.carichi || []).filter((c) => c.id !== b.dataset.togli) });
    }));
    return { titolo: a.codice, indietro: '#/magazzino', live: true };
  }

  // ---------- nuovo / modifica articolo ----------
  function modale(S, a, pre = {}) {
    if (!UT.serve('mag.modifica')) return;
    const nuovo = !a, pr = UT.puo('prezzi') && UT.puo('prezzi.modifica');
    const U = usi(S);
    UI.modal({
      titolo: nuovo ? 'Nuovo articolo · ' + codice(prossimoN(S)) : 'Articolo ' + a.codice,
      infoTxt: 'Il codice nostro (GI0001, GI0002…) lo dà l\'app. Quantità minima = la soglia: quando la quantità scende sotto, l\'articolo va in «Da riordinare».' + (pr ? ' Il prezzo cliente è il prezzo nostro più la maggiorazione: se la lasci vuota vale quella normale del listino. Se scrivi direttamente il prezzo cliente, la maggiorazione si ricalcola.' : ''),
      valori: nuovo ? { ...pre } : { ...a, qta: q(giacenza(S, a, U)), qtaMin: a.qtaMin ?? '', prezzoNostro: due(numO(a.prezzoNostro)), magg: due(numO(a.magg)), prezzoCliente: due(prezzoCliente(S, a)) },
      campi: [
        { k: 'descrizione', label: 'Descrizione', req: true, maiuscolo: true },
        { k: 'codCostruttore', label: 'Codice costruttore', mezza: true, maiuscolo: true, placeholder: 'es. LC1D09' },
        { k: 'marca', label: 'Marca / produttore', mezza: true, maiuscolo: true, lista: marche(S) },
        { k: 'ubicazione', label: 'Ubicazione', req: true, mezza: true, maiuscolo: true, placeholder: 'es. SCAFFALE 3 · CASSETTO B' },
        { k: 'qta', label: nuovo ? 'Quantità a magazzino ora' : 'Quantità a magazzino', num: true, mezza: true },
        { k: 'qtaMin', label: 'Quantità minima (per riordinare)', num: true, mezza: true },
        { k: 'note', label: 'Note', tipo: 'textarea', maiuscolo: true, placeholder: 'es. compatibile anche con…, ordinare da…' },
        { k: 'recupero', label: 'Componente di recupero (sull\'elenco compare solo un * dopo il codice)', tipo: 'sino' },
        ...(pr ? [{ k: 'prezzoNostro', label: 'Prezzo nostro €', num: true, mezza: true }, { k: 'magg', label: 'Maggiorazione %', num: true, mezza: true, placeholder: maggNormale(S) != null ? due(maggNormale(S)) + ' (normale)' : '' }, { k: 'prezzoCliente', label: 'Prezzo cliente €', num: true, mezza: true }] : [])
      ],
      onSalva: async (v) => {
        const doc = nuovo ? { id: uid(), n: prossimoN(S), creato: new Date().toISOString(), carichi: [], base: 0 } : { ...a };
        if (nuovo) doc.codice = codice(doc.n);
        Object.assign(doc, { descrizione: v.descrizione, codCostruttore: v.codCostruttore, marca: String(v.marca || '').trim().toUpperCase(), ubicazione: v.ubicazione, qtaMin: numO(v.qtaMin), recupero: !!v.recupero, note: String(v.note || '').trim().toUpperCase() }); delete doc.scorta;
        const qx = numO(v.qta);
        if (qx != null) doc.base = num(doc.base) + qx - (nuovo ? 0 : giacenza(S, a, U));
        if (pr) Object.assign(doc, calcolaPrezzi(S, doc, v, nuovo ? { magg: null } : { prezzoNostro: numO(a.prezzoNostro), magg: numO(a.magg), prezzoCliente: prezzoCliente(S, a) }));
        await UI.salva('articoli', doc);
        UI.toast(nuovo ? `Articolo ${doc.codice} creato` : 'Articolo salvato', 'ok');
        if (nuovo && /^#\/magazzino\/a\//.test(location.hash)) location.hash = '#/magazzino';   // dopo un articolo nuovo si torna all'elenco
      }
    });
  }
  // dai tre campi (nostro, %, cliente) ricavo cosa salvare: se è cambiato il prezzo cliente ricalcolo la %
  function calcolaPrezzi(S, a, v, prima) {
    const nostro = numO(v.prezzoNostro), magg = numO(v.magg), cli = numO(v.prezzoCliente);
    const cliCambiato = cli != null && (prima.prezzoCliente == null || Math.abs(cli - prima.prezzoCliente) > 0.004);
    const maggCambiata = magg !== prima.magg;
    if (cliCambiato && !maggCambiata && nostro) return { prezzoNostro: nostro, magg: Math.round((cli / nostro - 1) * 10000) / 100, prezzoCliente: null };
    if (nostro == null) return { prezzoNostro: null, magg, prezzoCliente: cli };
    return { prezzoNostro: nostro, magg, prezzoCliente: null };
  }

  // ---------- LISTINO PREZZI ----------
  function listino(el, S) {
    if (!UT.puo('prezzi')) { el.innerHTML = '<section class="vuoto"><h1>🔒 Listino prezzi</h1><p>Il listino non è abilitato per te.</p></section>'; return { titolo: 'Listino prezzi', indietro: '#/magazzino' }; }
    const cli = S.clienti.find((c) => c.id === filtro.cli);
    const elenco = cerca(S, filtro.q);
    const mod = UT.puo('prezzi.modifica') && !UT.solaLettura();
    el.innerHTML = `
      <section class="cli mag listino">
        ${tabs('listino')}
        <div class="sez-head"><h1>Listino prezzi ${info('Tutti gli articoli, solo con i prezzi. Il prezzo si cambia direttamente nella riga e si salva da solo. Prezzo cliente = prezzo nostro + maggiorazione: se la maggiorazione dell\'articolo è vuota vale quella normale qui sotto. Se scrivi il prezzo cliente la maggiorazione si ricalcola. Scegliendo un cliente vedi i suoi prezzi: se ha una maggiorazione sua in anagrafica, vale quella su tutti gli articoli. I prezzi non compaiono mai su rapportini e DDT e i tecnici non li vedono.')}</h1>
          ${puoModificare() ? '<button class="btn fab" id="btnNuovo"><span class="fab-piu">+</span><span class="fab-txt"> Nuovo articolo</span></button>' : ''}</div>
        <div class="card form lis-testa">
          <label>Maggiorazione normale %<input id="lisMagg" inputmode="decimal" value="${esc(due(maggNormale(S)))}" placeholder="es. 30" ${mod ? '' : 'disabled'}></label>
          <label>Prezzi per il cliente<select data-f="cli"><option value="">— prezzo normale —</option>${[...S.clienti].sort((a, b) => CLI.nome(a).localeCompare(CLI.nome(b))).map((c) => `<option value="${c.id}" ${c.id === filtro.cli ? 'selected' : ''}>${esc(CLI.nome(c))}${numO(c.maggiorazione) != null ? ` (+${due(numO(c.maggiorazione))}%)` : ''}</option>`).join('')}</select></label>
          ${cli ? `<p class="muted small lis-nota">${numO(cli.maggiorazione) != null ? `${esc(CLI.nome(cli))} ha la maggiorazione <b>${due(numO(cli.maggiorazione))} %</b> su tutti gli articoli.` : `${esc(CLI.nome(cli))} non ha una maggiorazione sua: valgono i prezzi normali.`} Si cambia nell'anagrafica del cliente.</p>` : ''}
        </div>
        <div class="barra-cerca"><input type="search" class="cerca" data-f="q" placeholder="Cerca codice, descrizione…" value="${esc(filtro.q)}"></div>
        <div class="lis-righe">${elenco.map((a) => `
          <div class="lis-r" data-a="${a.id}">
            <a class="lis-desc" href="#/magazzino/a/${a.id}"><b>${esc(a.codice + ast(a))}</b>${a.codCostruttore ? ` <small>${esc(a.codCostruttore)}</small>` : ''}<span>${esc(a.descrizione)}</span></a>
            <label>Nostro €<input id="ln-${a.id}" data-p="prezzoNostro" inputmode="decimal" value="${esc(due(numO(a.prezzoNostro)))}" ${mod ? '' : 'disabled'}></label>
            <label>Magg. %<input id="lm-${a.id}" data-p="magg" inputmode="decimal" value="${esc(due(numO(a.magg)))}" placeholder="${esc(due(maggNormale(S)))}" ${mod ? '' : 'disabled'}></label>
            <label>Cliente €<input id="lc-${a.id}" data-p="prezzoCliente" inputmode="decimal" value="${esc(due(prezzoCliente(S, a)))}" ${mod ? '' : 'disabled'}></label>
            ${cli ? `<div class="lis-percli"><small>per ${esc(CLI.nome(cli))}</small><b>${euro(prezzoCliente(S, a, cli))}</b></div>` : ''}
          </div>`).join('') || `<p class="nessuno">${articoli(S).length ? 'Nessun articolo trovato.' : 'Ancora nessun articolo.'}</p>`}</div>
      </section>`;
    collegaFiltri(el);
    el.querySelector('#btnNuovo')?.addEventListener('click', () => modale(S, null));
    const lm = el.querySelector('#lisMagg');
    lm.addEventListener('change', async () => { const x = numO(lm.value); await UI.salva('impostazioni', { ...impostazioni(S), maggiorazione: x }); UI.toast('Maggiorazione normale salvata', 'ok'); });
    // prezzo cambiato nella riga: salvo appena esci dalla casella
    el.querySelectorAll('.lis-r input[data-p]').forEach((x) => x.addEventListener('change', async () => {
      const a = trova(S, x.closest('.lis-r').dataset.a); if (!a) return;
      const box = x.closest('.lis-r'), val = (k) => box.querySelector(`[data-p="${k}"]`).value;
      const prima = { prezzoNostro: numO(a.prezzoNostro), magg: numO(a.magg), prezzoCliente: prezzoCliente(S, a) };
      const v = { prezzoNostro: val('prezzoNostro'), magg: val('magg'), prezzoCliente: x.dataset.p === 'prezzoCliente' ? val('prezzoCliente') : '' };
      // cambiando nostro o % il prezzo cliente si ricalcola; cambiando il prezzo cliente si ricalcola la %
      if (x.dataset.p !== 'prezzoCliente') prima.prezzoCliente = null;
      if (x.dataset.p === 'prezzoCliente') prima.magg = numO(v.magg);
      const doc = { ...a, ...calcolaPrezzi(S, a, v, prima) };
      await UI.salva('articoli', doc);
      box.querySelector('[data-p="magg"]').value = due(numO(doc.magg));
      box.querySelector('[data-p="prezzoCliente"]').value = due(prezzoCliente(S, doc));
      UI.toast(`${a.codice}: prezzo salvato`, 'ok');
    }));
    return { titolo: 'Listino prezzi', indietro: '#/magazzino', live: false };
  }

  // ---------- INVENTARIO: solo le quantità, da sistemare dopo un conteggio ----------
  function inventario(el, S) {
    const U = usi(S), mod = puoModificare();
    const elenco = ordina(S, cerca(S, filtro.q));
    el.innerHTML = `
      <section class="cli mag listino">
        ${tabs('inv')}
        <div class="sez-head"><h1>Inventario ${info('Tutti gli articoli, solo con le quantità. Dopo un conteggio in magazzino scrivi quanti pezzi ci sono davvero: si salva da solo appena esci dalla casella. Puoi sistemare anche la quantità minima (sotto quella l\'articolo va in «Da riordinare»). I documenti già fatti non cambiano.')}</h1></div>
        ${barraOrdine()}
        <div class="lis-righe">${elenco.map((a) => `
          <div class="lis-r inv-r ${sottoScorta(S, a, U) ? 'basso' : ''}" data-a="${a.id}">
            <a class="lis-desc" href="#/magazzino/a/${a.id}"><b>${esc(a.codice + ast(a))}</b>${a.codCostruttore ? ` <small>${esc(a.codCostruttore)}</small>` : ''}<span>${esc(a.descrizione)}</span>${a.ubicazione ? `<small>📍 ${esc(a.ubicazione)}</small>` : ''}${a.note ? `<small class="mag-note">📝 ${esc(a.note)}</small>` : ''}</a>
            <label>Quantità<input id="iq-${a.id}" data-i="qta" inputmode="decimal" value="${esc(q(giacenza(S, a, U)))}" ${mod ? '' : 'disabled'}></label>
            <label>Minima<input id="im-${a.id}" data-i="min" inputmode="decimal" value="${esc(numO(a.qtaMin) != null ? q(num(a.qtaMin)) : '')}" ${mod ? '' : 'disabled'}></label>
          </div>`).join('') || `<p class="nessuno">${articoli(S).length ? 'Nessun articolo trovato.' : 'Ancora nessun articolo.'}</p>`}</div>
      </section>`;
    collegaFiltri(el); collegaOrdine(el);
    el.querySelectorAll('.inv-r input').forEach((x) => x.addEventListener('change', async () => {
      const box = x.closest('.inv-r'), a = trova(S, box.dataset.a); if (!a) return;
      const v = numO(x.value);
      if (x.dataset.i === 'qta') {
        if (v == null) { x.value = q(giacenza(S, a)); return UI.toast('Scrivi un numero', 'err'); }
        await UI.salva('articoli', { ...a, base: num(a.base) + v - giacenza(S, a) }); x.value = q(v);
      } else await UI.salva('articoli', { ...a, qtaMin: v });
      const nuovo = trova(S, a.id) || a; box.classList.toggle('basso', sottoScorta(S, { ...nuovo, qtaMin: x.dataset.i === 'min' ? v : nuovo.qtaMin }));
      UI.toast(`${a.codice}: ${x.dataset.i === 'qta' ? 'quantità' : 'minima'} salvata`, 'ok');
    }));
    return { titolo: 'Inventario', indietro: '#/magazzino', live: false };
  }

  // ---------- STAMPA ELENCO (A4 verticale): tutto, solo nuovi o solo quelli con * ----------
  let quali = 'tutti', ordine = 'desc', msGiu = false;
  const QUALI = [['tutti', 'Tutto'], ['nuovi', 'Solo nuovi (senza *)'], ['rec', 'Solo con *']];
  const ORDINI = [['desc', 'Nome'], ['gi', 'N° GI'], ['cod', 'Codice costruttore'], ['marca', 'Marca'], ['qta', 'Quantità'], ['ubic', 'Ubicazione / piano']];
  const daStampare = (S) => articoli(S).filter((a) => !a.eliminato && (quali === 'tutti' || (quali === 'rec') === !!a.recupero))
    .sort((x, y) => (msGiu ? -1 : 1) * cmpStampa(S, x, y));
  const cmpStampa = (S, x, y) => { if (ordine === 'gi') return (+x.n || 0) - (+y.n || 0); if (ordine === 'qta') { const U = usi(S); return giacenza(S, x, U) - giacenza(S, y, U); } const k = (a) => ordine === 'cod' ? codVis(a) : ordine === 'marca' ? (a.marca || '~') + ' ' + a.descrizione : ordine === 'ubic' ? (a.ubicazione || '~') + ' ' + a.descrizione : a.descrizione || '';
      return String(k(x)).localeCompare(String(k(y)), 'it', { numeric: true }); };
  const RIGHE_PAG = 38;
  function fogliElenco(S) {
    const U = usi(S), lista = daStampare(S), oggiTxt = new Date().toLocaleDateString('it-IT');
    // righe per pagina: le descrizioni lunghe vanno a capo e contano doppio (mai una riga che esce dal foglio)
    const peso = (a) => Math.max(1, Math.ceil(String(a.descrizione || '').length / 40), Math.ceil(String(a.ubicazione || '').length / 14), Math.ceil(String(a.marca || '').length / 13), Math.ceil(String(a.codCostruttore || '').length / 16));
    const pag = [[]]; let usato = 0;
    lista.forEach((a) => { const w = peso(a); if (usato + w > RIGHE_PAG && pag[pag.length - 1].length) { pag.push([]); usato = 0; } pag[pag.length - 1].push(a); usato += w; });
    return `<div class="fogli-pv ms-fogli">${pag.map((p, k) => `<div class="foglio-p ms-foglio">
      <div class="ms-testa"><img src="img/logo-grande.png" alt=""><div class="grow"><h2>ELENCO MAGAZZINO RICAMBI</h2><p>${lista.length} ${lista.length === 1 ? 'articolo' : 'articoli'} · ${oggiTxt}</p></div><span>Pag. ${k + 1}/${pag.length}</span></div>
      <table class="ms-tab"><thead><tr><th style="width:18mm">CODICE</th><th style="width:32mm">COD. COSTRUTTORE</th><th style="width:26mm">MARCA</th><th>DESCRIZIONE</th><th style="width:28mm">UBICAZIONE</th><th style="width:15mm">Q.TÀ</th></tr></thead>
      <tbody>${p.map((a) => `<tr><td>${esc(a.codice || '')}</td><td><b>${esc((a.codCostruttore || '') + (a.codCostruttore ? ast(a) : ''))}</b></td><td>${esc(a.marca || '')}</td><td>${esc(a.descrizione || '')}${a.codCostruttore ? '' : `<b>${ast(a)}</b>`}</td><td>${esc(a.ubicazione || '')}</td><td class="c"><b>${q(giacenza(S, a, U))}</b></td></tr>`).join('') || '<tr><td colspan="6" class="c">Nessun articolo.</td></tr>'}</tbody></table>
      <div class="ms-piede">Gru impianti S.a.s di Cau Alessandro &amp; C. · Via Avigliana 4/H - 10057 S.Ambrogio (TO)</div></div>`).join('')}</div>`;
  }
  function stampaElenco(el, S) {
    const nTot = articoli(S).filter((a) => !a.eliminato), nRec = nTot.filter((a) => a.recupero).length;
    el.innerHTML = `
      <section class="stampa ms-stampa">
        <div class="card form no-print ms-scelte">
          <div class="due"><label>Cosa stampare<select id="msQuali">${QUALI.map(([k, l]) => `<option value="${k}" ${k === quali ? 'selected' : ''}>${l}${k === 'tutti' ? ` (${nTot.length})` : k === 'rec' ? ` (${nRec})` : ` (${nTot.length - nRec})`}</option>`).join('')}</select></label>
            <div class="mag-barra"><label class="mag-ord">In ordine di<select id="msOrd">${ORDINI.map(([k, l]) => `<option value="${k}" ${k === ordine ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" class="btn ghost mag-dir" id="msDir" aria-label="Inverti ordine">${testoDir(ordine, msGiu)}</button></div></div>
          <div class="azioni-lista"><button class="btn" id="btnStampa">🖨️ Stampa / salva PDF</button><button class="btn ghost" id="btnPdf">⬇ Scarica PDF</button>
            ${info('A4 verticale. L\'asterisco * dopo il codice indica i componenti di recupero: sul foglio c\'è solo l\'asterisco, nessuna scritta. Quantità = quelle a magazzino adesso.')}</div>
        </div>
        <div class="fogli-wrap" id="msBox"></div>
      </section>`;
    const box = el.querySelector('#msBox');
    const adatta = () => { const w = box.querySelector('.fogli-pv'); if (!w) return; w.style.zoom = 1; w.style.zoom = Math.min(1, (box.clientWidth - 4) / (210 * 96 / 25.4)).toFixed(3); };
    const disegna = () => { box.innerHTML = fogliElenco(S); requestAnimationFrame(adatta); };
    el.querySelector('#msQuali').onchange = (e) => { quali = e.target.value; disegna(); };
    const dir = el.querySelector('#msDir'), aggDir = () => (dir.textContent = testoDir(ordine, msGiu));
    el.querySelector('#msOrd').onchange = (e) => { ordine = e.target.value; aggDir(); disegna(); };
    dir.onclick = () => { msGiu = !msGiu; aggDir(); disegna(); };
    const nome = () => 'Elenco_magazzino' + (quali === 'nuovi' ? '_nuovi' : quali === 'rec' ? '_asterisco' : '') + '_' + new Date().toISOString().slice(0, 10);
    el.querySelector('#btnStampa').onclick = () => { const t = document.title; document.title = nome(); window.print(); setTimeout(() => (document.title = t), 1000); };
    el.querySelector('#btnPdf').onclick = async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = '⏳ Preparo il PDF…';
      try {
        const bytes = await PDFX.daStampa((bx) => (bx.innerHTML = fogliElenco(S)), '.foglio-p', true);
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = nome() + '.pdf'; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      } catch (er) { UI.toast('PDF non riuscito: ' + er.message, 'err'); }
      b.disabled = false; b.textContent = '⬇ Scarica PDF';
    };
    disegna();
    return { titolo: 'Stampa elenco magazzino', indietro: '#/magazzino', live: true };
  }

  // testo del materiale sul rapportino stampato: FORNITO E SOSTITUITO QTÀ X, DESCRIZIONE, CODICE FORNITORE [CODICE GI]
  const rigaStampa = (S, m) => { const a = trova(S, m.articoloId) || m; return `FORNITO E SOSTITUITO QTÀ ${String(m.qta || 1).replace('.', ',')}, ${[a.descrizione || m.descrizione, a.codCostruttore].filter(Boolean).join(', ')} [${a.codice || m.codice || ''}]`; };

  // ---------- SISTEMA MARCHE ----------
  // Per gli articoli creati quando la casella Marca non c'era: scegli una parola (la marca), l'app trova gli articoli
  // che la hanno scritta nella descrizione, nel codice costruttore o nelle note, e la sposta nella casella Marca.
  // Niente si perde: prima della modifica il testo com'era resta salvato nell'articolo (prima) e si può annullare.
  const parole = (x) => String(x || '').toUpperCase().split(/[^A-Z0-9À-Ü&.\-]+/).filter(Boolean);
  const haParola = (testo, w) => parole(testo).includes(w);
  const togli = (testo, w) => String(testo || '').split(/(\s+)/).filter((x) => x.trim().toUpperCase().replace(/^[-–·,;:()\[\]]+|[-–·,;:()\[\]]+$/g, '') !== w)
    .join('').replace(/\s{2,}/g, ' ').replace(/^[\s\-–·,;:]+|[\s\-–·,;:]+$/g, '').replace(/\(\s*\)/g, '').trim();
  let marcaCerca = '', ultimoGiro = null;
  function sistemaMarche(el, S) {
    const tutti = articoli(S).filter((a) => !a.eliminato), senza = tutti.filter((a) => !a.marca);
    // parole che compaiono in più articoli senza marca: tra queste di solito ci sono le marche (tocchi solo quelle giuste)
    const conta = {};
    senza.forEach((a) => new Set([...parole(a.descrizione), ...parole(a.codCostruttore), ...parole(a.note)]).forEach((w) => { if (w.length >= 2 && !/^\d+([.,]\d+)?[A-Z]{0,3}$/.test(w)) conta[w] = (conta[w] || 0) + 1; }));
    const frequenti = Object.entries(conta).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 60);
    const w = marcaCerca.trim().toUpperCase();
    const trovati = w ? tutti.filter((a) => haParola(a.descrizione, w) || haParola(a.codCostruttore, w) || haParola(a.note, w)) : [];
    const dopo = (a) => ({ marca: a.marca || w, descrizione: togli(a.descrizione, w) || a.descrizione, codCostruttore: haParola(a.codCostruttore, w) ? togli(a.codCostruttore, w) : a.codCostruttore, note: haParola(a.note, w) ? togli(a.note, w) : a.note });
    el.innerHTML = `
      <section class="cli mag mag-marche">
        ${tabs('mag')}
        <div class="card"><h1>Sistema le marche ${info('Per gli articoli creati prima che ci fosse la casella Marca. Scegli una marca tra le parole qui sotto (o scrivila), controlla l\'elenco e premi «Sposta nella casella Marca»: la parola viene tolta dalla descrizione (o dal codice costruttore / dalle note) e messa nella casella Marca. Il testo di prima resta salvato: con «↩ Annulla» torna tutto com\'era.')}</h1>
          <p class="muted small"><b>${senza.length}</b> articoli senza marca su ${tutti.length}${marche(S).length ? ` · marche già usate: ${marche(S).map(esc).join(', ')}` : ''}</p>
          <label>Marca da cercare<input id="mmW" value="${esc(marcaCerca)}" placeholder="scrivi la marca o toccala qui sotto" autocomplete="off"></label>
          ${frequenti.length ? `<p class="muted small" style="margin:8px 0 4px">Parole che si ripetono negli articoli senza marca (tocca quelle che sono marche):</p>
          <div class="mm-chips">${frequenti.map(([x, n]) => `<button type="button" class="chip-t ${x === w ? 'on' : ''}" data-w="${esc(x)}">${esc(x)} <small>${n}</small></button>`).join('')}</div>` : ''}
          ${ultimoGiro ? `<p class="mm-annulla"><button type="button" class="btn ghost small" id="mmAnn">↩ Annulla l'ultimo spostamento (${ultimoGiro.length})</button></p>` : ''}
        </div>
        ${w ? `<div class="card"><h2>${trovati.length} ${trovati.length === 1 ? 'articolo contiene' : 'articoli contengono'} «${esc(w)}»</h2>
          ${trovati.length ? `<div class="mm-az"><button type="button" class="btn ghost small" id="mmTutti">Seleziona tutti</button><button type="button" class="btn ghost small" id="mmNessuno">Nessuno</button></div>
          <div class="mm-lista">${trovati.map((a) => { const d = dopo(a), gia = a.marca && a.marca !== w; return `
            <label class="mm-r ${gia ? 'mm-gia' : ''}"><input type="checkbox" value="${a.id}" ${gia ? '' : 'checked'}>
              <span><b>${esc(a.codice)}</b> ${esc(a.descrizione)}${a.codCostruttore ? ` <small>· ${esc(a.codCostruttore)}</small>` : ''}
                <small class="mm-dopo">→ Marca <b>${esc(d.marca)}</b> · ${esc(d.descrizione)}${d.codCostruttore ? ' · ' + esc(d.codCostruttore) : ''}</small>
                ${gia ? `<small class="txt-ko">ha già la marca ${esc(a.marca)}</small>` : ''}</span></label>`; }).join('')}</div>
          <div class="azioni-form"><span class="grow"></span><button type="button" class="btn" id="mmVai">Sposta nella casella Marca</button></div>` : '<p class="nessuno">Nessun articolo con questa parola.</p>'}</div>` : ''}
        <p class="centro"><a class="btn ghost" href="#/magazzino">Torna al magazzino</a></p>
      </section>`;
    const inp = el.querySelector('#mmW');
    let t; inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { marcaCerca = inp.value; const pos = inp.selectionStart; sistemaMarche(el, S); const n = el.querySelector('#mmW'); n.focus(); n.setSelectionRange(pos, pos); }, 350); };
    el.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => { marcaCerca = b.dataset.w; sistemaMarche(el, S); }));
    el.querySelector('#mmTutti')?.addEventListener('click', () => el.querySelectorAll('.mm-r input').forEach((x) => (x.checked = true)));
    el.querySelector('#mmNessuno')?.addEventListener('click', () => el.querySelectorAll('.mm-r input').forEach((x) => (x.checked = false)));
    el.querySelector('#mmVai')?.addEventListener('click', async () => {
      const ids = [...el.querySelectorAll('.mm-r input:checked')].map((x) => x.value);
      if (!ids.length) return UI.toast('Spunta almeno un articolo', 'err');
      if (!UI.conferma(`Mettere «${w}» come marca in ${ids.length} ${ids.length === 1 ? 'articolo' : 'articoli'} e toglierla dalla descrizione?`)) return;
      const giro = [];
      for (const id of ids) { const a = trova(S, id); if (!a) continue;
        const prima = { marca: a.marca || '', descrizione: a.descrizione || '', codCostruttore: a.codCostruttore || '', note: a.note || '' };
        const nuovo = { ...a, ...dopo(a), marca: w, primaDellaMarca: a.primaDellaMarca || prima };
        await UI.salva('articoli', nuovo); giro.push({ id, prima }); }
      ultimoGiro = giro; marcaCerca = '';
      UT.registra('modifica', `Magazzino: marca ${w} su ${giro.length} articoli`);
      UI.toast(`Fatto: ${giro.length} ${giro.length === 1 ? 'articolo' : 'articoli'} con marca ${w}`, 'ok');
      sistemaMarche(el, App.dati() || S);
    });
    el.querySelector('#mmAnn')?.addEventListener('click', async () => {
      if (!UI.conferma('Rimettere com\'erano gli articoli dell\'ultimo spostamento?')) return;
      for (const g of ultimoGiro) { const a = trova(S, g.id); if (a) await UI.salva('articoli', { ...a, ...g.prima }); }
      UI.toast('Rimesso tutto com\'era', 'ok'); ultimoGiro = null; sistemaMarche(el, App.dati() || S);
    });
    return { titolo: 'Sistema le marche', indietro: '#/magazzino', live: false };
  }

  function route(el, S, parti) {
    if (parti[1] === 'marche') return puoModificare() ? sistemaMarche(el, S) : lista(el, S);
    if (parti[1] === 'listino') return listino(el, S);
    if (parti[1] === 'inventario') return inventario(el, S);
    if (parti[1] === 'stampa') return stampaElenco(el, S);
    if (parti[1] === 'a') {
      const a = trova(S, parti[2]);
      if (!a) { el.innerHTML = '<p class="nessuno">Articolo non trovato.</p>'; return { titolo: 'Magazzino', indietro: '#/magazzino' }; }
      return scheda(el, S, a);
    }
    return lista(el, S);
  }

  return { route, avvisoHome, rigaStampa, collegaRicerca, prezzoCliente, giacenza, usi, badge, trova, cerca, num, q };
})();
