// ===== MODULO: CONTROLLO SOTTOGANCI =====
// Ogni cliente (sede) ha la sua cartella con i suoi sottoganci, ordinati per numero.
// Ogni anno ha fino a 4 controlli, contrassegnati dal colore della fascetta: blu, giallo, arancio, verde.
window.SG = (function () {
  const { esc, oggi, addMesi, giorniDa, uid, fmt } = UI;

  const SLOT = [
    { n: 1, nome: 'blu', col: '#00b0f0' },
    { n: 2, nome: 'giallo', col: '#ffff00' },
    { n: 3, nome: 'arancio', col: '#ffc000' },
    { n: 4, nome: 'verde', col: '#92d050' }
  ];
  const CODICI = [
    ['B', 'Buona'], ['D', 'Discreta'], ['DE', 'Discreta / da eliminare'], ['E', 'Da eliminare'],
    ['S', 'Scorta'], ['SU', 'Scorta utilizzata'], ['\\', 'Eliminata'], ['NC', 'Non controllata'], ['FS', 'Fuori servizio'], ['DISUSO', 'In disuso']
  ];
  const classeCod = (c) => ({ B: 'c-b', D: 'c-d', DE: 'c-e', E: 'c-e', S: 'c-s', SU: 'c-s', '\\': 'c-x', NC: 'c-x', FS: 'c-x', DISUSO: 'c-x' }[c] || (c ? 'c-x' : ''));

  // data "2026-04-02" -> "2/4/26" (come sull'elenco cartaceo)
  const dataBreve = (s) => { if (!s) return ''; const [y, m, d] = s.split('-'); return `${+d}/${+m}/${y.slice(2)}`; };
  // accessori SENZA NUMERO: nell'elenco vanno subito dopo il numero scelto («dopo»), oppure in fondo
  const FONDO = '\uffff';
  const chiaveNum = (s) => (s.senzaNumero ? s.dopo || FONDO : s.numero || '');
  const ordinaNum = (a, b) => {
    const ka = chiaveNum(a), kb = chiaveNum(b);
    if (ka !== kb) return ka === FONDO ? 1 : kb === FONDO ? -1 : ka.localeCompare(kb, 'it', { numeric: true, sensitivity: 'base' }) || (a.senzaNumero ? 1 : 0) - (b.senzaNumero ? 1 : 0);
    return (a.senzaNumero ? 1 : 0) - (b.senzaNumero ? 1 : 0) || (a.ordineSN || 0) - (b.ordineSN || 0);
  };
  const numVis = (s) => (s.senzaNumero ? '—' : s.numero);   // a schermo; in stampa la casella resta vuota

  // testo su cui cercare: numero, componenti, portata, ubicazione, certificato
  // ricerca: se scrivi solo un numero (es. 78, 078, 70a) trova SOLO quel sottogancio; altrimenti cerca nel testo
  const normNum = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^0+(?=\d)/, '');
  const pareNumero = (t) => /^\s*\d+\s*[a-z]?\s*$/i.test(t);
  // nel controllo in corso: n° o testo, senza certificati
  const trovaSg = (s, t) => !t || (pareNumero(t) ? normNum(s.numero) === normNum(t) : testoSg(s, false).includes(t));
  // ricerca nel controllo: si sceglie in quale campo cercare
  const CRIT = [['tutto', 'Tutto', 'n° o nome'], ['numero', 'N°', 'numero'], ['nome', 'Nome', 'nome'], ['dim', 'Dimensioni', 'dimensioni'], ['cert', 'Certificato', 'n° certificato'], ['portata', 'Portata', 'portata'], ['ubic', 'Ubicazione', 'ubicazione']];
  let critCerca = 'tutto'; try { critCerca = localStorage.getItem('gid_sg_crit') || 'tutto'; } catch (e) {}
  const campoCrit = (s, c) => ({ nome: s.parti.map((p) => p.denominazione).join(' '), dim: s.parti.map((p) => p.dimensioni).join(' '), cert: s.certificato, portata: s.portata, ubic: s.ubicazione })[c];
  const trovaPer = (s, t, c) => !t || (c === 'tutto' ? trovaSg(s, t) : c === 'numero' ? !s.senzaNumero && normNum(s.numero) === normNum(t)
    : String(campoCrit(s, c) || '').toLowerCase().replace(/\s+/g, ' ').includes(t) || (c !== 'nome' && normNum(campoCrit(s, c)).includes(normNum(t)) && !!normNum(t)));
  // nella cartella: anche il n° di certificato (se il numero non è un n° progressivo, lo cerca nei certificati)
  const trovaInCartella = (lista, t) => {
    if (!t) return lista;
    if (pareNumero(t)) {
      const perNumero = lista.filter((s) => normNum(s.numero) === normNum(t));
      return perNumero.length ? perNumero : lista.filter((s) => normNum(s.certificato).includes(normNum(t)));
    }
    return lista.filter((s) => testoSg(s, true).includes(t) || (normNum(t) && normNum(s.certificato).includes(normNum(t))));
  };
  const testoSg = (s, conCert) => (s.numero + ' ' + s.parti.map((p) => p.denominazione + ' ' + p.dimensioni).join(' ') + ' ' + s.ubicazione + ' ' + s.portata + (conCert ? ' ' + s.certificato : '')).toLowerCase();

  // ---------- dati ----------
  // Una "cartella" = una sede di un cliente dell'anagrafica.
  // Restituisce i dati presi DIRETTAMENTE dall'anagrafica: se cambi il nome lì, cambia anche qui e sulle stampe.
  function cliente(S, sedeId) {
    for (const c of CLI.tutti(S)) {
      const sd = (c.sedi || []).find((x) => x.id === sedeId);
      if (sd) return { id: sd.id, clienteId: c.id, nome: c.ragioneSociale, localita: sd.nome || sd.citta || '', titoloElenco: sd.titoloElenco || 'ELENCO SOTTOGANCI', sigla: sd.sigla || '', sede: sd, anagrafica: c };
    }
    return null;
  }
  // FOGLI SEPARATI: in una cartella alcuni numeri (es. 02 e 03) si stampano su un elenco a parte.
  // Tutti gli altri, compresi gli accessori aggiunti in futuro, vanno nel foglio principale.
  const numeriDi = (t) => String(t || '').split(/[,;\s]+/).map(normNum).filter(Boolean);
  function fogliDi(S, cliId, items) {
    const c = cliente(S, cliId), sep = ((c && c.sede.fogliSeparati) || []).filter((f) => numeriDi(f.numeri).length);
    if (!sep.length) return [{ titolo: c ? c.titoloElenco : '', items }];
    const presi = new Set(), fogli = sep.map((f) => { const nn = new Set(numeriDi(f.numeri)); const its = items.filter((x) => nn.has(normNum(x.numero)) && !presi.has(x.id)); its.forEach((x) => presi.add(x.id)); return { titolo: f.titolo || c.titoloElenco, items: its, sep: true }; });
    const tutti = [{ titolo: c.titoloElenco, items: items.filter((x) => !presi.has(x.id)) }, ...fogli].filter((f) => f.items.length);
    // in ordine di numero (chi ha il numero più basso viene prima)
    const primo = (f) => f.items[0] ? f.items[0].numero : '';
    return tutti.sort((a, b) => primo(a).localeCompare(primo(b), 'it', { numeric: true, sensitivity: 'base' }));
  }
  // cartelle attive: sedi con sottoganci o aperte apposta
  const cartelleDi = (S) => S.clienti.flatMap((c) => CLI.sediDi(c)
    .filter((sd) => sd.cartellaSottoganci || S.sottoganci.some((x) => x.sedeId === sd.id))
    .map((sd) => cliente(S, sd.id)))
    .sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b)));
  // sottogancio composto (es. TIRANTE 2 BRACCI + fune + campanella): la prima riga può essere solo il nome
  // dell'insieme, come titolo. Quella riga non riceve giudizi: si giudicano solo i componenti sotto.
  const conGiudizio = (s, i) => !(s.primaTitolo && i === 0 && s.parti.length > 1);
  const idxG = (s) => s.parti.map((_, i) => i).filter((i) => conGiudizio(s, i));
  // proposta automatica: prima riga senza dimensioni che nei controlli è rimasta vuota mentre gli altri componenti avevano il giudizio
  const sembraTitolo = (S, s) => s.parti.length > 1 && !String(s.parti[0].dimensioni || '').trim()
    && S.giriSottoganci.some((g) => g.sedeId === s.sedeId && g.righe[s.id] && !g.righe[s.id].codici[0] && g.righe[s.id].codici.slice(1).some(Boolean));
  const daSistemare = (S, cliId) => S.sottoganci.filter((s) => s.sedeId === cliId && s.primaTitolo === undefined && sembraTitolo(S, s));
  const nomeCliente = (c) => (c ? `${c.nome}${c.localita ? ' ' + c.localita : ''}` : '(cliente)');
  const giriDi = (S, cliId, anno) => S.giriSottoganci.filter((g) => g.sedeId === cliId && (anno == null || g.anno === anno));
  const slotGiri = (S, cliId, anno) => SLOT.map((s) => giriDi(S, cliId, anno).find((g) => g.slot === s.n) || null);

  // sottoganci da mostrare in un anno: quelli attivi + quelli controllati quell'anno
  // eliminato con «\» in un anno passato: nell'ultimo controllo che lo contiene tutti i componenti giudicati hanno «\».
  // Dall'anno dopo non compare più (come uno sbarrato).
  const eliminatoPrima = (S, s, anno) => {
    const u = S.giriSottoganci.filter((g) => g.sedeId === s.sedeId && g.anno < anno && g.righe[s.id])
      .sort((a, b) => (b.anno - a.anno) || (b.slot - a.slot))[0];
    const cod = u ? u.righe[s.id].codici.filter(Boolean) : [];
    return cod.length > 0 && cod.every((c) => c === '\\');
  };
  function elenco(S, cliId, anno) {
    const giri = giriDi(S, cliId, anno);
    return S.sottoganci.filter((s) => (s.sedeId === cliId && ((!s.dismesso && !eliminatoPrima(S, s, anno)) || giri.some((g) => g.righe[s.id])))
      || (s.sedeId !== cliId && giri.some((g) => g.righe[s.id])))   // trasferito in un altro stabilimento: resta negli elenchi già controllati qui
      .sort(ordinaNum);
  }
  // note da mostrare: quelle dell'ultimo controllo dell'anno che contiene il sottogancio
  function noteDi(S, sg, anno) {
    const g = slotGiri(S, sg.sedeId, anno).filter(Boolean).reverse().find((x) => x.righe[sg.id]);
    return g ? (g.righe[sg.id].note || []).map((x) => String(x || '').toUpperCase()) : [];
  }
  function ultimoGiro(S, cliId) {
    return giriDi(S, cliId).sort((a, b) => b.data.localeCompare(a.data))[0] || null;
  }
  // stato della cartella: quando va fatto il prossimo controllo (ogni 3 mesi)
  const MESI_SG = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  function statoCartella(S, cliId) {
    const u = ultimoGiro(S, cliId);
    if (!u) return { k: 'mai', label: 'Mai controllato' };
    // scade a fine mese: es. ultimo controllo a luglio → va fatto entro il 31 ottobre, in ritardo solo dal 1° novembre
    const tre = addMesi(u.data, 3), [y, m] = tre.split('-').map(Number);
    const prossimo = UI.iso(new Date(y, m, 0)), d = giorniDa(prossimo), mese = MESI_SG[m - 1];
    if (d < 0) return { k: 'scaduto', label: `In ritardo (da fare a ${mese})`, prossimo };
    if (oggi().slice(0, 7) === prossimo.slice(0, 7)) return { k: 'scadenza', label: `Da fare entro ${mese}`, prossimo };
    return { k: 'ok', label: 'In regola', prossimo };
  }
  const daEliminare = (S, cliId) => {
    const u = ultimoGiro(S, cliId); if (!u) return 0;
    return Object.values(u.righe).filter((r) => r.codici.some((c) => c === 'E' || c === 'DE')).length;
  };
  function riepilogo(S) {
    return { scaduti: cartelleDi(S).filter((c) => ['scaduto', 'mai'].includes(statoCartella(S, c.id).k)).length };
  }

  const annoCorrente = () => +oggi().slice(0, 4);
  let annoScelto = annoCorrente();

  // ---------- ELENCO CARTELLE CLIENTI ----------
  const FILTRO = { q: '' };
  function cartelle(el, S) {
    const anno = annoCorrente();
    const tutte = cartelleDi(S), q = FILTRO.q.trim().toLowerCase();
    const lista = tutte.filter((c) => !q || [c.nome, c.localita, c.sigla, c.titoloElenco, c.sede?.citta].join(' ').toLowerCase().includes(q));
    el.innerHTML = `
      <section class="sg">
        <div class="sez-head">
          <h1>Cartelle clienti ${UI.info('Ogni cartella è una sede di un cliente con i suoi sottoganci. Le 4 caselle colorate sono i controlli dell\'anno (fascette blu, giallo, arancio, verde).')}</h1>
          <a class="btn fab" href="#/sottoganci/cartella-nuova"><span class="fab-piu">+</span><span class="fab-txt"> Nuova cartella</span></a>
        </div>
        ${tutte.length ? `<input type="search" id="fCerca" class="cerca" placeholder="Cerca cliente, sede o sigla…" value="${esc(FILTRO.q)}" autocomplete="off">` : ''}
        ${tutte.length && !lista.length ? '<p class="nessuno">Nessuna cartella trovata.</p>' : ''}
        ${tutte.length ? '' : `<p class="nessuno">Nessuna cartella. ${S.clienti.length ? 'Creane una con «+ Nuova cartella» scegliendo la sede del cliente.' : 'Prima aggiungi i clienti e le loro sedi in <a class="link" href="#/clienti">Anagrafica clienti</a>.'}</p>`}
        <div class="cartelle">
          ${lista.map((c) => {
            const st = statoCartella(S, c.id), n = S.sottoganci.filter((s) => s.sedeId === c.id && !s.dismesso).length;
            const sl = slotGiri(S, c.id, anno), del = daEliminare(S, c.id);
            return `
            <a class="cartella" href="#/sottoganci/c/${c.id}">
              <div class="cartella-ico">${c.anagrafica.logo ? CLI.avatar(c.anagrafica, true) : icoCartella}</div>
              <div class="cartella-txt">
                <h2>${UI.magnete(c.sede)} ${esc(c.nome)}</h2>
                <p class="loc">${esc(c.localita || '')}</p>
                <p class="muted small">${n} sottoganci · ${esc(c.titoloElenco || '')}</p>
                <div class="fascette">${SLOT.map((s, i) => `<span class="fasc ${sl[i] ? 'fatto' : ''}" style="--c:${s.col}" title="${s.nome}">${sl[i] ? dataBreve(sl[i].data) : ''}</span>`).join('')}</div>
                <div class="cartella-st"><span class="pill st-${st.k}">${esc(st.label)}</span>
                  ${del ? `<span class="pill st-scaduto">${del} da eliminare</span>` : ''}</div>
              </div>
            </a>`; }).join('')}
        </div>
      </section>`;
    const ft = el.querySelector('#fCerca');
    ft && (ft.oninput = () => { FILTRO.q = ft.value; const pos = ft.selectionStart; App.ridisegna(); const n = document.getElementById('fCerca'); n.focus(); n.setSelectionRange(pos, pos); });
    return { titolo: 'Controllo sottoganci', indietro: '#/schede', live: true };
  }
  const icoCartella = `<svg viewBox="0 0 64 52" aria-hidden="true"><path d="M3 9a4 4 0 0 1 4-4h16l6 6h28a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" fill="#f2b705" stroke="#16324f" stroke-width="3" stroke-linejoin="round"/><path d="M3 19h58" stroke="#16324f" stroke-width="3"/><rect x="22" y="27" width="20" height="9" rx="2" fill="#fff" stroke="#16324f" stroke-width="2.5"/></svg>`;

  // ---------- CARTELLA DEL CLIENTE ----------
  const filtroTesto = {};
  const sceltoSlot = {};   // cartella|anno -> fascetta scelta a mano (1-4), vale finché l'app resta aperta
  function cartella(el, S, cliId, query) {
    const c = cliente(S, cliId);
    if (!c) { el.innerHTML = '<p class="nessuno">Cliente non trovato.</p>'; return { titolo: 'Sottoganci', indietro: '#/sottoganci' }; }
    if (query.get('anno')) annoScelto = +query.get('anno');
    const anno = annoScelto;
    const sl = slotGiri(S, cliId, anno);
    const aperto = (g) => g && g.chiuso === false;   // controllo salvato ma non ancora finito
    // la fascetta da fare: quella scelta toccandola in alto, altrimenti la prossima non fatta
    const scelta = sceltoSlot[cliId + '|' + anno];
    const prossimo = scelta ? SLOT[scelta - 1] : SLOT.find((s, i) => !sl[i] || aperto(sl[i]));
    const inCorso = prossimo && aperto(sl[prossimo.n - 1]) ? sl[prossimo.n - 1] : null;
    const giaFatta = prossimo && sl[prossimo.n - 1] && !inCorso;
    const tutti = elenco(S, cliId, anno);
    const t = (filtroTesto[cliId] || '').toLowerCase();
    const items = trovaInCartella(tutti, t);
    const st = statoCartella(S, cliId);
    const nAtt = S.sottoganci.filter((x) => x.sedeId === cliId && !x.dismesso).length;
    el.innerHTML = `
      <section class="sg sg2">
        <div class="card sg2-testa">
          <div class="grow">
            <h1><a class="link-anag" href="#/clienti/${c.clienteId}" title="Apri anagrafica">${esc(c.nome)}</a> ${UI.magnete(c.sede)}</h1>
            <p class="muted small">${esc(c.localita || '')} · ${nAtt} sottoganci · <span class="pill st-${st.k}">${esc(st.label)}</span>
              ${UI.info('Tocca una delle 4 fascette per scegliere quale controllo fare (anche solo il 4°, senza aver fatto gli altri): il pulsante grande avvia quello scelto. Se la fascetta è già fatta, il pulsante serve a correggerla. Tocca un sottogancio per modificarlo. «＋ Aggiungi sottogancio» per inserirne uno nuovo. Nel menu ⋯ trovi l\'elenco da stampare, l\'invio al cliente e il titolo dell\'elenco.')}</p>
          </div>
          <div class="anno anno-mini"><a href="#/sottoganci/c/${cliId}?anno=${anno - 1}" aria-label="Anno prima">‹</a><b>${anno}</b><a href="#/sottoganci/c/${cliId}?anno=${anno + 1}" aria-label="Anno dopo">›</a></div>
          ${UI.menu([
            UT.puo('stampa') && { t: `🖨️ Elenco ${anno} per il cliente`, href: `#/sottoganci/c/${cliId}/stampa/${anno}` },
            { t: '⚙ Impostazioni elenco (titolo, fogli separati)', href: `#/sottoganci/cartella/${cliId}` },
            UT.puo('sg.fascette') && { t: '🏷 Verifica fascette (provvisoria)', href: `#/sottoganci/c/${cliId}/fascette` },
            UT.puo('sg.trasferisci') && { t: '⇄ Trasferisci sottoganci in un altro stabilimento', href: `#/sottoganci/c/${cliId}/trasferisci` },
            UT.puo('sg.cartelle') && { t: '🏷 Righe titolo dei sottoganci composti', href: `#/sottoganci/c/${cliId}/titoli` },
            { t: '🏢 Anagrafica cliente', href: `#/clienti/${c.clienteId}` },
            UT.puo('sg.cartelle') && { t: '🗑 Elimina cartella', id: 'btnEliminaCart', cls: 'txt-ko' }
          ])}
        </div>
        <div class="sg2-fasce">
          ${SLOT.map((s, i) => { const ok = sl[i], sel = prossimo && prossimo.n === s.n;
            return `<button type="button" class="${ok ? 'fatta' : ''} ${ok && aperto(ok) ? 'in-corso' : ''} ${sel ? 'scelta' : ''}" style="--c:${s.col}" data-sceglif="${s.n}">${ok ? (aperto(ok) ? '⏸' : '✓') + ' ' : ''}${s.nome}${ok && !aperto(ok) ? ' ' + dataBreve(ok.data).replace(/\/\d+$/, '') : ''}</button>`; }).join('')}
        </div>
        ${UT.puo('sg.cartelle') && daSistemare(S, cliId).length ? `<a class="avviso-m st-b-scadenza" href="#/sottoganci/c/${cliId}/titoli"><span class="av-ico">🏷</span><span class="grow"><b>${daSistemare(S, cliId).length} sottoganci composti da sistemare</b><span>La prima riga sembra solo il nome dell'insieme (es. tirante): va tenuta come titolo, senza giudizio</span></span>›</a>` : ''}
        ${UT.puo('sg.fascette') && /PROFIL/i.test(c.nome || '') ? `<a class="btn vf-apri" href="#/sottoganci/c/${cliId}/fascette">🏷 Verifica fascette (provvisoria)</a>` : ''}
        ${prossimo && !UT.solaLettura() && UT.puo('ctr.fare') ? `<a class="sg2-inizia" style="--c:${prossimo.col}" href="#/sottoganci/c/${cliId}/giro/${anno}/${prossimo.n}">▶ ${giaFatta ? 'Rivedi o correggi' : inCorso ? 'Continua' : 'Inizia'} controllo fascetta ${prossimo.nome.toUpperCase()}<small>${prossimo.n}° controllo del ${anno}${inCorso ? ` · ${Object.values(inCorso.righe).reduce((n, r) => n + r.codici.filter(Boolean).length, 0)} giudizi già dati` : giaFatta ? ' · già fatto il ' + dataBreve(sl[prossimo.n - 1].data) : ''}</small></a>`
          : !prossimo ? `<p class="sg2-finito">✓ Tutti e 4 i controlli del ${anno} sono fatti</p>` : ''}
        ${!UT.solaLettura() && UT.puo('anag.modifica') ? `<a class="btn ghost sg2-nuovo" href="#/sottoganci/c/${cliId}/nuovo">＋ Aggiungi sottogancio</a>` : ''}
        ${tutti.length > 5 ? `<input type="search" id="fTesto" class="cerca" placeholder="🔍 Cerca n°, nome o n° certificato" value="${esc(filtroTesto[cliId] || '')}">` : ''}
        <div class="sg2-tit">Sottoganci · giudizi ${anno}</div>
        <div class="sg2-lista">
          ${items.length ? items.map((s) => `
            <a class="sg2-riga ${s.dismesso || s.sedeId !== cliId ? 'dismesso' : ''}" href="#/sottoganci/s/${s.id}">
              <span class="n">${esc(numVis(s))}</span>
              <span class="d">${esc(s.parti[0].denominazione)}${s.parti.length > 1 ? ` <small class="muted">${s.primaTitolo ? '' : '+ '}${s.parti.length - 1} comp.</small>` : ''}
                <small>${s.sedeId !== cliId ? `⇄ trasferito in ${esc(nomeCliente(cliente(S, s.sedeId)))} · ` : ''}${[String(s.parti[0].dimensioni || '').replace(/\n/g, ' / '), s.portata, s.ubicazione, t && s.certificato && 'cert. ' + s.certificato].filter(Boolean).map(esc).join(' · ')}</small></span>
              <span class="es">${sl.map((g, i) => { const r = g?.righe[s.id]; if (!r) return ''; const cc = idxG(s).map((k) => r.codici[k]).filter(Boolean);
                return `<em class="${classeCod(cc[0])}" style="--c:${SLOT[i].col}">${esc(cc.join('/'))}</em>`; }).join('')}</span>
            </a>`).join('') : `<p class="nessuno">${tutti.length ? 'Nessun sottogancio trovato.' : 'Nessun sottogancio. Aggiungi il primo con «＋ Aggiungi sottogancio».'}</p>`}
        </div>
        <p class="legenda-app">${CODICI.map(([k, l]) => `<span><em class="${classeCod(k)}">${esc(k)}</em> ${l}</span>`).join('')}</p>
      </section>`;

    el.querySelector('#btnEliminaCart')?.addEventListener('click', () => eliminaCartella(S, cliId));
    el.querySelectorAll('[data-sceglif]').forEach((b) => (b.onclick = () => { sceltoSlot[cliId + '|' + anno] = +b.dataset.sceglif; App.ridisegna(); }));
    const ft = el.querySelector('#fTesto');
    if (ft) ft.oninput = () => {
      filtroTesto[cliId] = ft.value; const pos = ft.selectionStart;
      App.ridisegna(); const n = document.getElementById('fTesto'); n.focus(); n.setSelectionRange(pos, pos);
    };
    return { titolo: nomeCliente(c), indietro: '#/sottoganci', live: true };
  }

  // elimina una cartella: i suoi sottoganci e i loro controlli (la sede resta in anagrafica)
  async function eliminaCartella(S, sedeId) {
    const c = cliente(S, sedeId); if (!c) return false;
    const sg = S.sottoganci.filter((x) => x.sedeId === sedeId), gi = giriDi(S, sedeId);
    const testo = sg.length || gi.length
      ? `Eliminare la cartella ${nomeCliente(c)}?\n\nVerranno cancellati ${sg.length} sottoganci e ${gi.length} controlli fatti. Non si può tornare indietro.\nLa sede resta in anagrafica clienti.`
      : `Eliminare la cartella vuota ${nomeCliente(c)}? La sede resta in anagrafica clienti.`;
    if (!UI.conferma(testo)) return false;
    if (sg.length && !UI.conferma(`Sicuro? ${sg.length} sottoganci spariranno anche dagli elenchi degli anni passati.`)) return false;
    for (const g of gi) await Backend.remove('giriSottoganci', g.id);
    for (const x of sg) await Backend.remove('sottoganci', x.id);
    const cl = S.clienti.find((x) => (x.sedi || []).some((sd) => sd.id === sedeId));
    const copia = JSON.parse(JSON.stringify(cl)); copia.sedi.find((sd) => sd.id === sedeId).cartellaSottoganci = false;
    await UI.salva('clienti', copia);
    UT.registra('eliminazione', `Cartella sottoganci ${nomeCliente(c)} (${sg.length} sottoganci, ${gi.length} controlli)`);
    UI.toast('Cartella eliminata', 'ok'); location.hash = '#/sottoganci';
    return true;
  }

  // ---------- CARTELLA (nuova / impostazioni) ----------
  // La cartella è legata a una sede dell'anagrafica clienti: qui si sceglie solo la sede e il titolo dell'elenco.
  const fsepRiga = (x, k) => `<div class="sg-fsr"><label>Numeri<input name="fsn" value="${esc(x.numeri || '')}" placeholder="es. 02, 03" autocomplete="off"></label>
    <label>Titolo del foglio<input name="fst" value="${esc(x.titolo || '')}" placeholder="come il principale" autocomplete="off"></label>
    <button type="button" class="btn ghost small danger" data-fsdel="${k}" aria-label="Togli">✕</button></div>`;
  function formCartella(el, S, sedeId) {
    const c = sedeId ? cliente(S, sedeId) : null;
    const attive = new Set(cartelleDi(S).map((x) => x.id));
    const libere = S.clienti.flatMap((cl) => CLI.sediDi(cl).filter((sd) => !attive.has(sd.id))
      .map((sd) => ({ id: sd.id, label: `${cl.ragioneSociale} – ${sd.nome || sd.citta}` })))
      .sort((x, y) => x.label.localeCompare(y.label));
    el.innerHTML = `
      <form class="sg form card" id="fCart" novalidate>
        <h1>${c ? 'Impostazioni elenco' : 'Nuova cartella sottoganci'}
          ${UI.info('Ogni sede di un cliente ha la sua cartella. I nomi del cliente e della sede si cambiano in Anagrafica clienti e si aggiornano qui e sulle stampe.')}</h1>
        ${c ? `<p><b>${esc(c.nome)}</b> – ${esc(c.localita)} <a class="link" href="#/clienti/${c.clienteId}">apri anagrafica</a></p>` : `
          <label>Sede del cliente *<select name="sede"><option value="">— scegli —</option>
            ${libere.map((x) => `<option value="${x.id}">${esc(x.label)}</option>`).join('')}</select></label>
          ${libere.length ? '' : '<p class="muted small">Tutte le sedi hanno già una cartella.</p>'}
          <p class="muted small">Il cliente o la sede non ci sono? <a class="link" href="#/clienti">Aggiungili in Anagrafica clienti</a>.</p>`}
        <label>Titolo dell'elenco stampato<input name="titolo" value="${esc(c ? c.titoloElenco : 'ELENCO SOTTOGANCI')}" placeholder="es. ELENCO FUNI"></label>
        <p class="muted small">Sulla stampa viene aggiunto l'anno: «${esc(c ? c.titoloElenco : 'ELENCO SOTTOGANCI')} ${annoCorrente()}».</p>
        ${c ? `<div class="sg-fsep"><h2>Fogli separati ${UI.info('Se il cliente vuole alcuni accessori su un elenco a parte, scrivi qui i loro numeri (es. «02, 03»): in stampa escono su un foglio tutto loro, con intestazione, note e legenda. Tutti gli altri, compresi quelli che aggiungerai in futuro, restano nel foglio principale.')}</h2>
          <div id="fsepRighe">${(c.sede.fogliSeparati || []).map((x, k) => fsepRiga(x, k)).join('')}</div>
          <button type="button" class="btn ghost small" id="fsepAdd">+ Foglio separato</button></div>` : ''}
        <div class="azioni-form">
          ${c && (UT.puo('sg.cartelle') || !S.sottoganci.some((x) => x.sedeId === sedeId)) ? '<button type="button" class="btn danger ghost" id="btnChiudi">🗑 Elimina cartella</button>' : ''}
          <span class="grow"></span>
          <a class="btn ghost" href="${c ? '#/sottoganci/c/' + sedeId : '#/sottoganci'}">Annulla</a>
          <button class="btn" type="submit">Salva</button>
        </div>
      </form>`;
    const f = el.querySelector('#fCart');
    const salvaSede = async (id, cambi) => {
      const cl = S.clienti.find((x) => (x.sedi || []).some((sd) => sd.id === id));
      const copia = JSON.parse(JSON.stringify(cl));
      Object.assign(copia.sedi.find((sd) => sd.id === id), cambi);
      await UI.salva('clienti', copia);
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const id = c ? sedeId : f.sede.value;
      if (!id) return UI.toast('Scegli la sede', 'err');
      const fogliSeparati = [...f.querySelectorAll('.sg-fsr')].map((r) => ({ numeri: r.querySelector('[name=fsn]').value.trim().toUpperCase(), titolo: r.querySelector('[name=fst]').value.trim().toUpperCase() })).filter((x) => numeriDi(x.numeri).length);
      await salvaSede(id, { cartellaSottoganci: true, titoloElenco: f.titolo.value.trim().toUpperCase() || 'ELENCO SOTTOGANCI', ...(c ? { fogliSeparati } : {}) });
      UI.toast('Salvato', 'ok'); location.hash = '#/sottoganci/c/' + id;
    };
    el.querySelector('#btnChiudi')?.addEventListener('click', () => eliminaCartella(S, sedeId));
    const legaFsep = () => f.querySelectorAll('[data-fsdel]').forEach((b) => (b.onclick = () => b.closest('.sg-fsr').remove()));
    el.querySelector('#fsepAdd')?.addEventListener('click', () => { const box = f.querySelector('#fsepRighe'); box.insertAdjacentHTML('beforeend', fsepRiga({}, box.children.length)); legaFsep(); box.lastElementChild.querySelector('input').focus(); });
    legaFsep();
    return { titolo: c ? 'Impostazioni elenco' : 'Nuova cartella', indietro: c ? '#/sottoganci/c/' + sedeId : '#/sottoganci', live: false };
  }

  // ---------- SOTTOGANCIO (nuovo / modifica + storico) ----------
  function prossimoNumero(S, cliId) {
    const nums = S.sottoganci.filter((s) => s.sedeId === cliId).map((s) => s.numero).sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
    const ult = nums[nums.length - 1];
    if (!ult) return '1';
    const m = ult.match(/^(.*?)(\d+)$/);
    return m ? m[1] + String(+m[2] + 1).padStart(m[2].length, '0') : ult + '-1';
  }

  function formSottogancio(el, S, id, cliIdNuovo, torna) {
    // aperto dal controllo (✏️): salvando o annullando si torna al controllo, che resta aperto
    torna = torna && /^sottoganci\/c\/[^/]+\/giro\//.test(torna) ? '#/' + torna : '';
    const orig = id ? S.sottoganci.find((x) => x.id === id) : null;
    if (id && !orig) { el.innerHTML = '<p class="nessuno">Sottogancio non trovato.</p>'; return { titolo: 'Sottogancio', indietro: '#/sottoganci' }; }
    const s = orig ? JSON.parse(JSON.stringify(orig)) : {
      id: uid(), sedeId: cliIdNuovo, clienteId: cliente(S, cliIdNuovo)?.clienteId, numero: prossimoNumero(S, cliIdNuovo), parti: [{ denominazione: '', dimensioni: '' }],
      portata: '', ubicazione: '', certificato: '', dismesso: false
    };
    const c = cliente(S, s.sedeId);
    // storico: tutti i codici negli anni
    const storico = id ? [...new Set(giriDi(S, s.sedeId).map((g) => g.anno))].sort((a, b) => b - a).map((anno) => {
      const sl = slotGiri(S, s.sedeId, anno);
      return `<div class="sto-anno"><b>${anno}</b>${sl.map((g, i) => `<span class="fasc ${g ? 'fatto' : ''}" style="--c:${SLOT[i].col}">${g?.righe[s.id] ? g.righe[s.id].codici.join(' / ') : ''}</span>`).join('')}</div>`;
    }).join('') : '';

    el.innerHTML = `
      <form class="sg form card" id="fSg" novalidate>
        <h1>${id ? (s.senzaNumero ? 'Accessorio senza numero' : 'Sottogancio ' + esc(s.numero)) : 'Nuovo sottogancio'} <small class="muted">${esc(nomeCliente(c))}</small></h1>
        <div class="tre">
          <div class="sg-numbox"><label id="lNum" ${s.senzaNumero ? 'hidden' : ''}>N° (univoco) *<input name="numero" value="${esc(s.senzaNumero ? '' : s.numero)}"></label>
            <label id="lDopo" ${s.senzaNumero ? '' : 'hidden'}>Nell'elenco va dopo il n°<select name="dopo"><option value="">in fondo all'elenco</option>${S.sottoganci.filter((x) => x.sedeId === s.sedeId && !x.senzaNumero && x.id !== s.id).sort(ordinaNum).map((x) => `<option value="${esc(x.numero)}" ${s.dopo === x.numero ? 'selected' : ''}>${esc(x.numero)} · ${esc((x.parti[0] || {}).denominazione || '')}</option>`).join('')}</select></label>
            <label class="check sg-senza"><input type="checkbox" name="senzaNumero" ${s.senzaNumero ? 'checked' : ''}> Senza numero ${UI.info('Per gli accessori che sul foglio non hanno un numero progressivo (es. un gancio montato su un sollevatore). Si controllano come gli altri, in stampa la casella del N° resta vuota e stanno subito dopo l\'accessorio che scegli.')}</label></div>
          <label>Portata<input name="portata" value="${esc(s.portata)}" placeholder="es. 3550 KG"></label>
          <label>Ubicazione<input name="ubicazione" value="${esc(s.ubicazione)}" placeholder="es. CP5"></label>
        </div>
        <label>N° certificato<input name="certificato" value="${esc(s.certificato)}" placeholder="es. C5338 / MTF"></label>
        <h2 class="sez-form">Denominazione e dimensioni</h2>
        <p class="muted small">Se è un insieme (es. tirante + campanella + ganci), aggiungi una riga per ogni componente: ognuno avrà il suo esito. Se un componente ha più dati nelle dimensioni (es. modello, corsa gancio, diametro catena), vai a capo con Invio dentro la casella: sull'elenco stampato ogni riga va sotto l'altra e il giudizio resta uno solo.</p>
        <div id="parti"></div>
        <button type="button" class="btn ghost small" id="btnParte">+ Aggiungi componente</button>
        <div class="checks" id="boxTitolo"><label class="check"><input type="checkbox" name="primaTitolo" ${s.primaTitolo ? 'checked' : ''}> <span>La prima riga è solo il <b>nome dell'insieme</b> (es. TIRANTE 2 BRACCI): fa da titolo e non riceve giudizi</span></label></div>
        <div class="checks"><label class="check"><input type="checkbox" name="dismesso" ${s.dismesso ? 'checked' : ''}> Eliminato / non più in uso (resta negli elenchi degli anni in cui è stato controllato)</label></div>
        <div class="azioni-form">
          ${id ? '<button type="button" class="btn danger ghost" id="btnElimina">Elimina</button>' : ''}
          <span class="grow"></span>
          <a class="btn ghost" href="${torna || '#/sottoganci/c/' + s.sedeId}">${torna ? '↩ Torna al controllo' : 'Annulla'}</a>
          <button class="btn" type="submit">Salva</button>
        </div>
        ${storico ? `<h2 class="sez-form">Storico controlli</h2><div class="storico">${storico}</div>` : ''}
      </form>`;

    const f = el.querySelector('#fSg'), box = el.querySelector('#parti');
    s.parti.forEach((p, i) => (p._o = i));   // posizione originale: serve a spostare anche i giudizi già dati
    const leggiParti = () => box.querySelectorAll('.parte').forEach((r, i) => {
      s.parti[i] = { ...s.parti[i], denominazione: r.querySelector('[data-d]').value, dimensioni: r.querySelector('[data-m]').value };
    });
    const disegna = () => {
      box.innerHTML = s.parti.map((p, i) => `
        <div class="parte">
          <label>Denominazione${i === 0 ? ' *' : ''}<input data-d value="${esc(p.denominazione)}" placeholder="${i === 0 ? 'es. FUNE ACCIAIO A.A.' : 'es. campanella'}"></label>
          <label>Dimensioni<textarea data-m rows="${Math.max(1, String(p.dimensioni || '').split('\n').length)}" class="sg-dim" placeholder="es. 18x3000x500" spellcheck="false">${esc(p.dimensioni)}</textarea></label>
          ${s.parti.length > 1 ? `<span class="parte-az"><button type="button" class="btn ghost small" data-su="${i}" aria-label="Sposta su" ${i ? '' : 'disabled'}>↑</button><button type="button" class="btn ghost small" data-giu="${i}" aria-label="Sposta giù" ${i < s.parti.length - 1 ? '' : 'disabled'}>↓</button><button type="button" class="btn ghost small danger" data-rm="${i}" aria-label="Togli componente">×</button></span>` : ''}
        </div>`).join('');
      box.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { leggiParti(); s.parti.splice(+b.dataset.rm, 1); disegna(); }));
      // dimensioni: la casella cresce con le righe (Invio = riga nuova)
      box.querySelectorAll('.sg-dim').forEach((t) => { const alto = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; requestAnimationFrame(alto); t.addEventListener('input', alto); });
      const sposta = (i, j) => { leggiParti(); [s.parti[i], s.parti[j]] = [s.parti[j], s.parti[i]]; disegna(); box.querySelectorAll('.parte')[j]?.querySelector(j < i ? '[data-su]' : '[data-giu]')?.focus({ preventScroll: true }); };
      box.querySelectorAll('[data-su]').forEach((b) => (b.onclick = () => sposta(+b.dataset.su, +b.dataset.su - 1)));
      box.querySelectorAll('[data-giu]').forEach((b) => (b.onclick = () => sposta(+b.dataset.giu, +b.dataset.giu + 1)));
      el.querySelector('#boxTitolo').hidden = s.parti.length < 2;
    };
    disegna();
    f.senzaNumero.onchange = () => { const v = f.senzaNumero.checked; el.querySelector('#lNum').hidden = v; el.querySelector('#lDopo').hidden = !v; };
    el.querySelector('#btnParte').onclick = () => { leggiParti(); s.parti.push({ denominazione: '', dimensioni: '' }); disegna(); };

    f.onsubmit = async (e) => {
      e.preventDefault(); leggiParti();
      const senza = f.senzaNumero.checked, numero = senza ? '' : f.numero.value.trim();
      if (!senza && !numero) return UI.toast('Manca il numero (oppure spunta «Senza numero»)', 'err');
      if (!senza && S.sottoganci.some((x) => x.id !== s.id && x.sedeId === s.sedeId && x.numero.toLowerCase() === numero.toLowerCase()))
        return UI.toast(`Il numero ${numero} esiste già per questo cliente`, 'err');
      const tenuti = s.parti.filter((p, i) => i === 0 || p.denominazione.trim() || p.dimensioni.trim());
      const da = tenuti.map((p) => p._o);   // per ogni riga nuova: da quale riga di prima arriva (undefined = aggiunta)
      s.parti = tenuti.map((p) => ({ denominazione: p.denominazione.trim(), dimensioni: p.dimensioni.split('\n').map((x) => x.trim()).filter(Boolean).join('\n') }));
      if (!s.parti[0].denominazione) return UI.toast('Manca la denominazione', 'err');
      // righe aggiunte, tolte o spostate: i giudizi dei controlli già fatti seguono la loro riga
      if (orig && (orig.parti.length !== s.parti.length || da.some((o, i) => o !== i))) {
        const segui = (a) => da.map((o) => (o === undefined ? '' : (a || [])[o] || ''));
        for (const g of giriDi(S, s.sedeId).filter((g) => g.righe[s.id])) {
          const r = g.righe[s.id];
          r.codici = segui(r.codici); r.note = segui(r.note); if (r.fili) r.fili = segui(r.fili);
          await UI.salva('giriSottoganci', g);
        }
      }
      if (senza) Object.assign(s, { senzaNumero: true, dopo: f.dopo.value, ordineSN: s.ordineSN || Date.now() });
      else { delete s.senzaNumero; delete s.dopo; delete s.ordineSN; }
      Object.assign(s, { numero, portata: f.portata.value.trim(), ubicazione: f.ubicazione.value.trim(), certificato: f.certificato.value.trim(), dismesso: f.dismesso.checked,
        primaTitolo: s.parti.length > 1 && f.primaTitolo.checked });
      if (s.primaTitolo && !orig?.primaTitolo) await togliGiudiziTitolo(S, [s]);
      await UI.salva('sottoganci', s); UI.toast('Sottogancio salvato', 'ok');
      location.hash = torna || '#/sottoganci/c/' + s.sedeId;
    };
    const d = el.querySelector('#btnElimina');
    if (d) d.onclick = async () => {
      const usato = giriDi(S, s.sedeId).some((g) => g.righe[s.id]);
      if (!UI.conferma(usato ? `${s.numero} compare in controlli già fatti: eliminandolo sparirà anche da quegli elenchi. Se è solo fuori uso, meglio spuntare «Eliminato». Eliminare comunque?` : `Eliminare ${s.numero}?`)) return;
      for (const g of giriDi(S, s.sedeId).filter((g) => g.righe[s.id])) { delete g.righe[s.id]; await UI.salva('giriSottoganci', g); }
      await Backend.remove('sottoganci', s.id); location.hash = '#/sottoganci/c/' + s.sedeId;
    };
    return { titolo: id ? (s.senzaNumero ? 'Senza numero' : 'Sottogancio ' + s.numero) : 'Nuovo sottogancio', indietro: torna || '#/sottoganci/c/' + s.sedeId, live: false };
  }

  // ---------- CONTROLLO TRIMESTRALE (giro) ----------
  // Una riga per ogni componente: numero, descrizione e i giudizi. Dopo ogni giudizio si passa da soli al prossimo.
  // Due modi: elenco (con ricerca, per i clienti con centinaia di accessori) oppure una scheda alla volta a tutto schermo.
  const PRINCIPALI = ['B', 'D', 'DE', 'E'];
  let modoGiro = 'elenco';
  function formGiro(el, S, cliId, anno, slotN) {
    const c = cliente(S, cliId);
    if (!c) { el.innerHTML = '<p class="nessuno">Cliente non trovato.</p>'; return { titolo: 'Controllo' }; }
    const slot = SLOT[slotN - 1];
    const esistente = slotGiri(S, cliId, anno)[slotN - 1];
    // controllo precedente: stesso anno slot prima, altrimenti ultimo dell'anno prima
    const precedente = giriDi(S, cliId).filter((g) => g.anno < anno || (g.anno === anno && g.slot < slotN))
      .sort((a, b) => (b.anno - a.anno) || (b.slot - a.slot))[0] || null;
    const g = esistente ? JSON.parse(JSON.stringify(esistente)) : {
      id: `gs-${cliId}-${anno}-${slotN}`, sedeId: cliId, clienteId: c.clienteId, anno, slot: slotN, data: oggi(), tecnici: [], tecnico: '', righe: {},
      noteGenerali: precedente && precedente.anno === anno ? precedente.noteGenerali || '' : '', firmaTecnico: null
    };
    const items = elenco(S, cliId, anno).filter((s) => (!s.dismesso && s.sedeId === cliId) || g.righe[s.id]);
    // preparo le righe: le note ripartono da quelle del controllo precedente
    items.forEach((s) => {
      if (!g.righe[s.id]) {
        const pr = precedente?.righe[s.id];
        g.righe[s.id] = { codici: s.parti.map(() => ''), note: s.parti.map((_, i) => pr?.note?.[i] || (!pr && s.noteTrasferite?.[i]) || '') };
      }
      if (!conGiudizio(s, 0)) g.righe[s.id].codici[0] = '';   // la riga titolo non ha giudizio
    });
    // elenco "piatto": una voce per ogni componente
    const voci = items.flatMap((s) => s.parti.map((p, pi) => ({ s, p, pi, key: s.id + ':' + pi })).filter((v) => conGiudizio(s, v.pi)));
    // componente eliminato («\») in un controllo prima, nello stesso anno: resta «\» e non si cambia più
    const giriAnnoPrima = giriDi(S, cliId, anno).filter((x) => x.id !== g.id && x.slot < slotN).sort((a, b) => a.slot - b.slot);
    voci.forEach((v) => { const x = giriAnnoPrima.find((y) => y.righe[v.s.id]?.codici[v.pi] === '\\'); if (x) { v.elim = x; g.righe[v.s.id].codici[v.pi] = '\\'; } });
    // BOZZA sul dispositivo: ogni giudizio dato qui resta salvato anche sul telefono finché non arriva nel cloud.
    // Se l'app si chiude di colpo (chiusura forzata, batteria, aggiornamento), riaprendo il controllo si riprende da lì.
    const KB = `gid_bozza_${cliId}_${anno}_${slotN}`;
    let bozza = null; try { bozza = JSON.parse(localStorage.getItem(KB) || 'null'); } catch (e) {}
    const daBozza = [];
    if (bozza && Date.now() - (bozza.q || 0) < 30 * 864e5) {
      voci.forEach((v) => {
        const r = g.righe[v.s.id], c = bozza.c?.[v.key], n = bozza.n?.['n:' + v.key];
        if (c !== undefined && !v.elim && (r.codici[v.pi] || '') !== c) { r.codici[v.pi] = c; daBozza.push(v.key); }
        if (n !== undefined && (r.note[v.pi] || '') !== n) { r.note[v.pi] = n; daBozza.push('n:' + v.key); }
      });
    }
    // ⚙️ scorciatoia: modifica il sottogancio e torna qui (il controllo si salva uscendo e si riprende uguale)
    const volo = UT.puo('sg.modificaVolo') && !UT.solaLettura();
    const voloHref = (sg) => `#/sottoganci/s/${sg.id}?torna=${encodeURIComponent(location.hash.replace(/^#\/?/, '').split('?')[0])}`;
    const msgElim = (v) => `<div class="sg2-elim">\\ eliminato il ${esc(dataBreve(v.elim.data))} (fascetta ${esc(SLOT[v.elim.slot - 1].nome)}) · non si può cambiare</div>`;
    // un sottogancio è "fatto" quando tutti i suoi componenti hanno il giudizio
    const completo = (s) => idxG(s).every((i) => g.righe[s.id].codici[i]);
    const fatti = () => items.filter(completo).length;
    const sub = (v) => { const ix = idxG(v.s), pos = ix.indexOf(v.pi), uno = v.s.parti.length === 1;
      return [String(v.p.dimensioni || '').replace(/\n/g, ' / '), uno && v.s.portata, uno && v.s.ubicazione, ix.length > 1 && `componente ${pos + 1} di ${ix.length}`].filter(Boolean).map(esc).join(' · '); };
    const prima = (v) => precedente?.righe[v.s.id]?.codici[v.pi] || '';
    // ultimi controlli fatti prima di questo (al massimo 3), per la vista "una alla volta"
    const giriPrima = giriDi(S, cliId).filter((x) => x.id !== g.id && (x.anno < anno || (x.anno === anno && x.slot < slotN)))
      .sort((a, b) => (a.anno - b.anno) || (a.slot - b.slot));
    const storicoVoce = (v) => giriPrima.filter((x) => x.righe[v.s.id]).slice(-3)
      .map((x) => ({ col: SLOT[x.slot - 1].col, data: dataBreve(x.data), cod: x.righe[v.s.id].codici[v.pi] || '' }));
    // fili rotti (solo funi): campo libero nel menu «altro»; il testo va da solo nelle note, non dà giudizio e non fa avanzare
    const fune = (v) => /\bFUN[EI]\b/i.test(v.p.denominazione || '') && UT.puo('ctr.fili');
    const testoFili = (t) => { t = String(t || '').trim(); if (!t) return ''; if (/^\d+$/.test(t)) return +t === 1 ? '1 FILO ROTTO' : `${+t} FILI ROTTI`; return t.toUpperCase(); };
    const campoFili = (v, val) => fune(v) ? `<label class="sg2-fili">✂️ Fili rotti<input type="text" data-fili autocomplete="off" enterkeyhint="done" placeholder="n° (va nelle note)" value="${esc(val || '')}"></label>` : '';
    const filiDi = (v) => (g.righe[v.s.id].fili || [])[v.pi] || '';
    // mette o cambia nella nota il pezzo dei fili rotti, lasciando com'è il resto
    const notaConFili = (nota, vecchio, nuovo) => {
      let n = String(nota || '').toUpperCase(); vecchio = String(vecchio || '').toUpperCase();
      if (vecchio) { const ix = n.lastIndexOf(vecchio); if (ix >= 0) n = (n.slice(0, ix) + n.slice(ix + vecchio.length)).replace(/^\s*·\s*|\s*·\s*$/g, '').replace(/\s*·\s*·\s*/g, ' · ').trim(); }
      return nuovo ? (n ? n + ' · ' + nuovo : nuovo) : n;
    };
    const scriviFili = (v, val) => {
      const r = g.righe[v.s.id]; r.fili = r.fili || v.s.parti.map(() => '');
      const vecchio = testoFili(r.fili[v.pi]) || (String(r.note[v.pi] || '').match(/\b\d+ fil[io] rott[oi]\b/i) || [''])[0]; r.fili[v.pi] = val;
      r.note[v.pi] = notaConFili(r.note[v.pi], vecchio, testoFili(val));
      toccati.add('n:' + v.key); toccati.add('f:' + v.key);
      const box = riga(v.key); box.querySelector('[data-nota]').value = r.note[v.pi]; mostraNota(box, r.note[v.pi]);
      const fb = box.querySelector('[data-fili]'); if (fb && fb.value !== val) fb.value = val;
      sporco = true;
    };
    const bottoni = (cls, v) => `<div class="${cls}">${PRINCIPALI.map((k) => `<button type="button" class="cod-btn ${classeCod(k)}" data-c="${esc(k)}" title="${esc(CODICI.find((x) => x[0] === k)[1])}">${esc(k)}</button>`).join('')}
        <button type="button" class="cod-btn altro" data-altro>altro ▾</button></div>
      <div class="sg2-altri" hidden>${campoFili(v, filiDi(v))}${CODICI.filter(([k]) => !PRINCIPALI.includes(k)).map(([k, l]) => `<button type="button" class="cod-btn ${classeCod(k)}" data-c="${esc(k)}"><b>${esc(k)}</b> <small>${esc(l)}</small></button>`).join('')}<span class="sg2-lib"><input data-libin placeholder="Altro giudizio (scrivilo)" maxlength="12" autocomplete="off" spellcheck="false"><button type="button" class="btn small" data-libok>OK</button><button type="button" class="cod-btn" data-c="" data-lib hidden></button></span></div>`;

    el.innerHTML = `
      <form class="sg form sg2-giro modo-${modoGiro}" id="fGiro" novalidate>
        ${esistente ? CONF.avvisoAltro(esistente, `Il ${slotN}° controllo ${anno} (fascetta ${slot.nome})`) : ''}
        <details class="sg2-dati" style="--c:${slot.col}">
          <summary><b>Fascetta ${slot.nome.toUpperCase()} ${anno}</b><span class="grow"></span><span>📅 <b id="sDat">${fmt(g.data).replace(/\/\d+$/, '')}</b> · 👷 <b id="sTec">${esc(g.tecnico || UT.breve(UT.attuale()))}</b> ✎</span></summary>
          <div class="due giro-dati"><label>Data<input type="date" name="data" value="${g.data}"></label></div>
          ${UT.campoTecnici((g.tecnici || []).map((t) => t.id), g.firmaDi)}
        </details>
        <div class="sg2-barra">
          <span class="sg2-cerca"><select id="gCrit" aria-label="Cerca per">${CRIT.map(([k, l]) => `<option value="${k}" ${critCerca === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input type="search" id="gCerca" class="cerca" placeholder="🔍 Cerca ${(CRIT.find((x) => x[0] === critCerca) || CRIT[0])[2]}" autocomplete="off"></span>
          <button type="button" class="btn ghost small" id="btnModo">${modoGiro === 'elenco' ? '▢ Una alla volta' : '☰ Elenco'}</button>
          ${UI.info('Tocca il giudizio di ogni sottogancio: la pagina passa da sola al prossimo. «altro» apre gli altri giudizi (S, SU, \\, NC), la matita ✎ le note. Con tanti accessori scrivi il numero nella ricerca: dopo il giudizio la ricerca si svuota e puoi scrivere subito il numero successivo. Con «Una alla volta» vedi un sottogancio per volta a tutto schermo. Un componente segnato «\\» (eliminato) resta così nei controlli dopo fino a fine anno; dall\'anno dopo sparisce dall\'elenco. I sottoganci con più componenti sono raggruppati: tocca il numero per aprirli. Quando un sottogancio ha tutti i giudizi va in fondo, sotto «Già controllati»; il contatore in basso conta i sottoganci finiti, non i componenti. Non serve salvare: quando esci (freccia indietro o gesto del telefono) quello che hai fatto si salva da solo e il controllo resta «in corso», poi riprendi da dove eri. «✓ Concludi controllo» lo chiude: quelli lasciati senza giudizio diventano NC (non controllati). «↺ Azzera e ricomincia» (in fondo) cancella tutti i giudizi.')}
        </div>

        <div class="sg2-lista giro-lista" id="gDaFare">
          ${items.map((s) => `<div class="sg2-grp ${s.parti.length > 1 ? 'multi' : ''}" data-g="${s.id}">
            ${s.parti.length > 1 ? `<button type="button" class="sg2-grp-h" data-gh>
              <b class="n">${esc(numVis(s))}</b>
              <span class="d">${esc(s.parti[0].denominazione)}<small>${[idxG(s).length + (idxG(s).length === 1 ? ' componente' : ' componenti'), s.portata, s.ubicazione].filter(Boolean).map(esc).join(' · ')}</small></span>
              <span class="sg2-grp-st" data-gst></span><span class="sg2-grp-fr">▸</span></button>` : ''}
            <div class="sg2-grp-b">
          ${voci.filter((v) => v.s === s).map((v) => `
            <div class="sg2-gi gi-parte" data-k="${v.key}">
              <div class="h"><b class="n ${v.pi ? 'comp' : ''}">${esc(numVis(v.s))}</b>
                <span class="d">${esc(v.p.denominazione)}<small>${sub(v)}${prima(v) ? ` · prima: <em class="${classeCod(prima(v))}">${esc(prima(v))}</em>` : ''}</small></span>
                ${volo ? `<a class="pen sg-volo" href="${voloHref(v.s)}" title="Modifica questo sottogancio (il controllo resta aperto)" aria-label="Modifica sottogancio">⚙️</a>` : ''}<button type="button" class="pen" data-pen aria-label="Note">✎</button></div>
              ${v.elim ? msgElim(v) : bottoni('sg2-bt', v)}
              <div class="notina" data-vedi></div>
              <input class="gi-nota" data-nota placeholder="Note" value="${esc(String(g.righe[v.s.id].note[v.pi] || '').toUpperCase())}" hidden>
            </div>`).join('')}
            </div></div>`).join('')}
          <p class="nessuno" id="gNessuno" hidden>Nessun sottogancio trovato.</p>
        </div>
        <div class="sg2-tit" id="gTitFatti" hidden>✓ Già controllati</div>
        <div class="sg2-lista giro-lista sg2-fatti" id="gFatti" hidden></div>

        <div class="sg2-uno card" id="uno"></div>

        <div class="card sg2-ng">
          <h2>Note generali (in fondo all'elenco)</h2>
          <textarea name="noteGenerali" rows="3" placeholder="Una riga per ogni nota (massimo 7 righe)">${esc(String(g.noteGenerali || '').toUpperCase())}</textarea>
        </div>
        <div class="azioni-form sg2-azz">
          <a class="link" href="#/sottoganci/c/${cliId}?anno=${anno}">📂 Cartella del cliente</a><span class="grow"></span>
          ${!UT.solaLettura() && UT.puo('sg.azzera') ? '<button type="button" class="btn ghost small" id="btnAzzera">↺ Azzera e ricomincia</button>' : ''}
          ${esistente && !UT.solaLettura() && UT.puo('ctr.elimina') ? '<button type="button" class="btn danger ghost small" id="btnElimina">🗑 Elimina questo controllo</button>' : ''}
        </div>

        <div class="sg2-piede">
          <b><span id="nFatti">0</span>/${items.length}</b><div class="bar"><i id="gBar"></i></div>
          <button class="btn big" type="submit">✓ Concludi controllo</button>
        </div>
      </form>`;

    const f = el.querySelector('#fGiro');
    const riga = (k) => el.querySelector(`.sg2-gi[data-k="${CSS.escape(k)}"]`);
    let corrente = 0;   // indice della voce "a cui sei arrivato" (anche per la scheda singola)
    let sporco = false; // ci sono modifiche non salvate? (se esci senza salvare l'app chiede conferma)
    let avvio = true;
    const toccati = new Set(daBozza);   // componenti giudicati / note scritte QUI dall'ultimo salvataggio: il resto lo prendo da chi lavora insieme
    let tBozza = null;
    const scriviBozza = () => { clearTimeout(tBozza); tBozza = setTimeout(() => { try {
      if (!toccati.size) { localStorage.removeItem(KB); return; }
      const b = { q: Date.now(), c: {}, n: {} };
      toccati.forEach((k) => { const nota = k.startsWith('n:'), kk = k.replace(/^[nf]:/, ''), [sid, pi] = kk.split(':'); const r = g.righe[sid]; if (!r || k.startsWith('f:')) return;
        if (nota) b.n[k] = r.note[+pi] || ''; else b.c[kk] = r.codici[+pi] || ''; });
      localStorage.setItem(KB, JSON.stringify(b));
    } catch (e) {} }, 200); };
    const gruppo = (sid) => el.querySelector(`.sg2-grp[data-g="${CSS.escape(sid)}"]`);
    const apri = (sid, si) => { const gr = gruppo(sid); if (!gr?.classList.contains('multi')) return; gr.classList.toggle('aperto', si); gr.querySelector('.sg2-grp-fr').textContent = si ? '▾' : '▸'; };
    // i sottoganci finiti vanno in fondo, sotto «Già controllati»; gli altri restano in ordine sopra
    const daFare = el.querySelector('#gDaFare'), listaFatti = el.querySelector('#gFatti'), nessuno = el.querySelector('#gNessuno');
    const ordina = () => {
      items.forEach((s) => { const gr = gruppo(s.id), ok = completo(s); (ok ? listaFatti : daFare).insertBefore(gr, ok ? null : nessuno); gr.classList.toggle('completo', ok); });
      const n = listaFatti.children.length; listaFatti.hidden = !n; el.querySelector('#gTitFatti').hidden = !n;
      el.querySelector('#gTitFatti').textContent = `✓ Già controllati (${n})`;
    };
    const statoGruppo = (s) => {
      const gr = gruppo(s.id), st = gr.querySelector('[data-gst]'); if (!st) return;
      const ix = idxG(s), n = ix.filter((i) => g.righe[s.id].codici[i]).length;
      st.textContent = n === ix.length ? '✓' : `${n}/${ix.length}`; st.classList.toggle('ok', n === ix.length);
    };
    const aggiorna = () => {
      const n = fatti(); el.querySelector('#nFatti').textContent = n;
      el.querySelector('#gBar').style.width = (items.length ? n / items.length * 100 : 0) + '%';
    };
    const segnaBottoni = (box, cod) => {
      box.querySelectorAll('.cod-btn[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c === cod));
      const alt = box.querySelector('[data-altro]'); if (!alt) return;
      const extra = cod && !PRINCIPALI.includes(cod);
      alt.classList.toggle('on', !!extra); alt.className = 'cod-btn altro ' + (extra ? 'on ' + classeCod(cod) : '');
      alt.textContent = extra ? cod + ' ▾' : 'altro ▾';
    };
    const mostraNota = (box, testo) => { const vd = box.querySelector('[data-vedi]'); vd.textContent = testo ? '📝 ' + String(testo).toUpperCase() : ''; vd.hidden = !testo; };
    const evidenzia = () => { el.querySelectorAll('.sg2-gi').forEach((b) => b.classList.toggle('ora', b.dataset.k === voci[corrente]?.key)); if (voci[corrente]) apri(voci[corrente].s.id, true); };
    const setCod = (i, cod) => {
      const v = voci[i]; if (v.elim) cod = '\\';
      g.righe[v.s.id].codici[v.pi] = cod; if (!avvio) toccati.add(v.key);
      const box = riga(v.key); segnaBottoni(box, cod);
      box.classList.remove('manca'); box.classList.toggle('fatto', !!cod);
      if (box.querySelector('.sg2-altri')) box.querySelector('.sg2-altri').hidden = true;
      statoGruppo(v.s); aggiorna(); if (avvio) return;   // all'apertura sto solo ridisegnando quello che c'è già
      sporco = true; scriviBozza(); salvaPresto();
    };
    // dopo il giudizio: se il sottogancio è finito lo chiudo e lo sposto in fondo
    const riordina = (v) => { if (completo(v.s)) { apri(v.s.id, false); } ordina(); };
    // il prossimo da fare (dopo i), tra quelli visibili con la ricerca
    const visibile = (i) => !riga(voci[i].key).hidden;
    const prossimo = (i) => { for (let j = i + 1; j < voci.length; j++) if (!g.righe[voci[j].s.id].codici[voci[j].pi] && visibile(j)) return j;
      for (let j = 0; j <= i; j++) if (!g.righe[voci[j].s.id].codici[voci[j].pi] && visibile(j)) return j; return -1; };

    // --- ricerca ---
    const cerca = el.querySelector('#gCerca');
    const filtra = () => {
      const t = cerca.value.trim().toLowerCase(); let k = 0;
      voci.forEach((v) => { const ok = trovaPer(v.s, t, critCerca); riga(v.key).hidden = !ok; if (ok) k++; });
      items.forEach((s) => { const ok = !t || trovaPer(s, t, critCerca); gruppo(s.id).hidden = !ok; if (t && ok) apri(s.id, true); });
      if (!t) items.forEach((s) => apri(s.id, voci[corrente]?.s === s));
      el.querySelector('#gNessuno').hidden = !!k;
      el.querySelector('#gTitFatti').hidden = !listaFatti.querySelector('.sg2-grp:not([hidden])');
      if (modoGiro === 'uno') { const j = voci.findIndex((v, i) => visibile(i)); if (j >= 0) { corrente = j; disegnaUno(); } }
    };
    cerca.oninput = filtra;
    cerca.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };

    // y0 = dove stava sullo schermo il sottogancio appena giudicato: il prossimo prende il suo posto, senza far scorrere la pagina
    const dopoGiudizio = (i, y0) => {
      if (cerca.value && modoGiro === 'elenco') {
        // con la ricerca la pagina non si muove: la ricerca resta finché il sottogancio non è tutto controllato,
        // poi il testo viene selezionato così scrivi subito il numero successivo
        const j = prossimo(i); corrente = j >= 0 ? j : i; evidenzia();
        if (completo(voci[i].s)) { cerca.focus({ preventScroll: true }); cerca.select(); }
        return;
      }
      if (cerca.value) { cerca.value = ''; filtra(); }
      const j = prossimo(i);
      corrente = j >= 0 ? j : i; evidenzia();
      if (modoGiro === 'uno') return disegnaUno();
      if (j < 0 || y0 === undefined) return;
      // per tutti (come nell'interfaccia «Tenue»): la pagina resta ferma, scende solo la riga evidenziata.
      // Un sottogancio finito sparisce in fondo e quello sotto sale da solo al suo posto.
      // Si scorre solo se il prossimo da fare è uscito dallo schermo.
      const r = riga(voci[j].key).getBoundingClientRect();
      if (r.bottom > innerHeight - 90) window.scrollBy(0, r.bottom - (innerHeight - 90));
      else if (r.bottom < 120) window.scrollBy(0, r.top - 120);
    };

    const legaLibero = (box) => {
      const inp = box.querySelector('[data-libin]'), ok = box.querySelector('[data-libok]'), bt = box.querySelector('[data-lib]'); if (!inp) return;
      const vai = () => { const t = inp.value.trim().toUpperCase(); if (!t) return inp.focus(); bt.dataset.c = t; inp.value = ''; bt.click(); };
      inp.oninput = () => { const p = inp.selectionStart; inp.value = inp.value.toUpperCase(); inp.setSelectionRange(p, p); };
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); vai(); } };
      ok.onclick = vai;
    };
    voci.forEach((v, i) => {
      const box = riga(v.key);
      legaLibero(box);
      box.querySelectorAll('.cod-btn[data-c]').forEach((b) => (b.onclick = () => {
        const nuovo = g.righe[v.s.id].codici[v.pi] === b.dataset.c ? '' : b.dataset.c;
        const y0 = box.getBoundingClientRect().top;
        // correggo un giudizio tra i «Già controllati»: tutto resta fermo dov'è, niente salti verso quelli da fare
        if (box.closest('#gFatti')) {
          setCod(i, nuovo);
          const d = box.getBoundingClientRect().top - y0; if (Math.abs(d) > 1) window.scrollBy(0, d);
          return;
        }
        setCod(i, nuovo); riordina(v); if (nuovo) dopoGiudizio(i, y0);
      }));
      const ba = box.querySelector('[data-altro]'); if (ba) ba.onclick = () => { const a = box.querySelector('.sg2-altri'); a.hidden = !a.hidden; };
      const fi = box.querySelector('[data-fili]');
      if (fi) { fi.oninput = () => scriviFili(v, fi.value); fi.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); fi.blur(); } }; }
      const nota = box.querySelector('[data-nota]');
      box.querySelector('[data-pen]').onclick = () => { nota.hidden = !nota.hidden; if (!nota.hidden) nota.focus(); };
      nota.oninput = () => { g.righe[v.s.id].note[v.pi] = nota.value.toUpperCase(); toccati.add('n:' + v.key); scriviBozza(); mostraNota(box, nota.hidden ? nota.value : ''); };
      nota.onblur = () => { if (nota.value.trim()) { nota.hidden = true; mostraNota(box, nota.value.trim()); } };
      mostraNota(box, g.righe[v.s.id].note[v.pi]);
      if (g.righe[v.s.id].codici[v.pi]) setCod(i, g.righe[v.s.id].codici[v.pi]); else segnaBottoni(box, '');
    });
    items.forEach((s) => gruppo(s.id).querySelector('[data-gh]')?.addEventListener('click', () => apri(s.id, !gruppo(s.id).classList.contains('aperto'))));
    items.forEach(statoGruppo); ordina(); corrente = Math.max(0, prossimo(-1)); evidenzia(); aggiorna();
    sporco = false; avvio = false;
    App.proteggi(() => sporco && !UT.solaLettura());
    f.addEventListener('input', (e) => { if (e.target.id !== 'gCerca') sporco = true; });
    f.addEventListener('change', (e) => { if (e.target.id !== 'gCerca') sporco = true; });

    // --- una scheda alla volta ---
    const uno = el.querySelector('#uno');
    function disegnaUno() {
      if (!voci.length) { uno.innerHTML = '<p class="nessuno">Nessun sottogancio.</p>'; return; }
      const v = voci[corrente], cod = g.righe[v.s.id].codici[v.pi], nota = String(g.righe[v.s.id].note[v.pi] || '').toUpperCase();
      uno.innerHTML = `
        <div class="u-pos">${corrente + 1} di ${voci.length}</div>
        <div class="u-num">${esc(numVis(v.s))}${volo ? ` <a class="sg-volo" href="${voloHref(v.s)}" title="Modifica questo sottogancio (il controllo resta aperto)" aria-label="Modifica sottogancio">⚙️</a>` : ''}</div>
        <div class="u-den">${esc(v.p.denominazione)}</div>
        <div class="u-dim">${sub(v)}</div>
        ${(() => { const st = storicoVoce(v); return st.length ? `<div class="u-storia"><small>controlli precedenti</small><div>${st.map((x) => `<span class="u-st" style="--c:${x.col}"><i>${esc(x.data)}</i><em class="${classeCod(x.cod)}">${esc(x.cod || '—')}</em></span>`).join('')}</div></div>` : '<div class="u-prima">nessun controllo precedente</div>'; })()}
        <div class="notina" ${nota ? '' : 'hidden'}>📝 ${esc(nota)}</div>
        <span class="grow"></span>
        ${v.elim ? msgElim(v) : `<div class="u-bt">${PRINCIPALI.map((k) => `<button type="button" class="cod-btn ${classeCod(k)} ${cod === k ? 'on' : ''}" data-c="${esc(k)}">${esc(k)}</button>`).join('')}</div>`}
        <div class="u-sotto"><button type="button" class="link" data-ualtro>${cod && !PRINCIPALI.includes(cod) ? '<b>' + esc(cod) + '</b> ▾' : 'altro giudizio ▾'}</button><button type="button" class="link" data-unota>✎ nota</button></div>
        <div class="sg2-altri" hidden>${v.elim ? '' : campoFili(v, filiDi(v))}${CODICI.filter(([k]) => !PRINCIPALI.includes(k)).map(([k, l]) => `<button type="button" class="cod-btn ${classeCod(k)} ${cod === k ? 'on' : ''}" data-c="${esc(k)}"><b>${esc(k)}</b> <small>${esc(l)}</small></button>`).join('')}<span class="sg2-lib"><input data-libin placeholder="Altro giudizio (scrivilo)" maxlength="12" autocomplete="off" spellcheck="false"><button type="button" class="btn small" data-libok>OK</button><button type="button" class="cod-btn" data-c="" data-lib hidden></button></span></div>
        <input class="gi-nota" data-unotain placeholder="Note" value="${esc(nota)}" hidden>
        <div class="u-nav"><button type="button" class="link" data-uprec>‹ precedente</button><button type="button" class="link" data-usalta>salta ›</button></div>`;
      const y = el.querySelector('.sg2-barra').getBoundingClientRect().top + window.scrollY - 70;
      if (window.scrollY > y + 5) window.scrollTo({ top: Math.max(0, y) });
      uno.querySelectorAll('.cod-btn[data-c]').forEach((b) => (b.onclick = () => {
        const nuovo = cod === b.dataset.c ? '' : b.dataset.c; setCod(corrente, nuovo); riordina(v);
        if (nuovo) dopoGiudizio(corrente); else disegnaUno();
      }));
      legaLibero(uno);
      if (v.elim) { uno.querySelector('[data-ualtro]').hidden = true; uno.querySelectorAll('.sg2-altri .cod-btn').forEach((b) => (b.disabled = true)); }
      uno.querySelector('[data-ualtro]').onclick = () => { const a = uno.querySelector('.sg2-altri'); a.hidden = !a.hidden; };
      const ni = uno.querySelector('[data-unotain]'), ufi = uno.querySelector('[data-fili]');
      if (ufi) { ufi.oninput = () => { scriviFili(v, ufi.value); ni.value = g.righe[v.s.id].note[v.pi]; const nt = uno.querySelector('.notina'); if (nt) { nt.textContent = '📝 ' + ni.value; nt.hidden = !ni.value; } }; ufi.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); ufi.blur(); } }; }
      uno.querySelector('[data-unota]').onclick = () => { ni.hidden = !ni.hidden; if (!ni.hidden) ni.focus(); };
      ni.oninput = () => { g.righe[v.s.id].note[v.pi] = ni.value.toUpperCase(); toccati.add('n:' + v.key); scriviBozza(); const r = riga(v.key); r.querySelector('[data-nota]').value = ni.value; mostraNota(r, ni.value); };
      const vai = (d) => { let j = corrente; do { j += d; } while (j >= 0 && j < voci.length && !visibile(j)); if (j >= 0 && j < voci.length) { corrente = j; evidenzia(); disegnaUno(); } };
      uno.querySelector('[data-uprec]').onclick = () => vai(-1);
      uno.querySelector('[data-usalta]').onclick = () => vai(1);
    }
    el.querySelector('#btnModo').onclick = (e) => {
      modoGiro = modoGiro === 'elenco' ? 'uno' : 'elenco';
      f.classList.toggle('modo-uno', modoGiro === 'uno'); f.classList.toggle('modo-elenco', modoGiro === 'elenco');
      e.currentTarget.textContent = modoGiro === 'elenco' ? '▢ Una alla volta' : '☰ Elenco';
      if (modoGiro === 'uno') disegnaUno(); else riga(voci[corrente]?.key || '')?.scrollIntoView({ block: 'center' });
    };
    if (modoGiro === 'uno') disegnaUno();

    // data e tecnici
    const leggiTecnici = UT.collegaTecnici(el, g.firmaDi);
    const riassunto = () => { const t = leggiTecnici(); el.querySelector('#sDat').textContent = fmt(f.data.value).replace(/\/\d+$/, ''); el.querySelector('#sTec').textContent = t.tecnico || '— scegli —'; };
    el.querySelector('.sg2-dati').addEventListener('change', riassunto); el.querySelector('.sg2-dati').addEventListener('click', () => setTimeout(riassunto, 0));
    if (!esistente) riassunto();

    // ---- cerca per: numero, nome, dimensioni, certificato, portata, ubicazione (o tutto) ----
    const crit = el.querySelector('#gCrit');
    crit.onchange = () => { critCerca = crit.value; try { localStorage.setItem('gid_sg_crit', critCerca); } catch (e) {}
      cerca.placeholder = '🔍 Cerca ' + (CRIT.find((x) => x[0] === critCerca) || CRIT[0])[2]; filtra(); cerca.focus({ preventScroll: true }); };

    // ---- controllo da più dispositivi insieme ----
    // ognuno giudica sottoganci diversi: prima di salvare prendo dalla versione nel cloud tutto quello che non ho toccato io,
    // e quando arrivano i giudizi degli altri li mostro anche qui (senza muovere la pagina)
    const remoto = () => S.giriSottoganci.find((x) => x.id === g.id) || S.giriSottoganci.find((x) => x.sedeId === cliId && x.anno === anno && x.slot === slotN && x.id !== g.id && !esistente);
    function fondi(ridisegnaQui) {
      const r = remoto(); if (!r || (r._rev && r._rev === g._rev)) return;
      if (r.id !== g.id) g.id = r.id;   // un altro dispositivo l'ha iniziato per primo: continuo sul suo
      const cambiati = new Set();
      voci.forEach((v) => {
        const rr = r.righe?.[v.s.id]; if (!rr) return; const mia = g.righe[v.s.id];
        if (!toccati.has(v.key) && (rr.codici || [])[v.pi] !== undefined && (rr.codici[v.pi] || '') !== (mia.codici[v.pi] || '') && !v.elim) { mia.codici[v.pi] = rr.codici[v.pi] || ''; cambiati.add(v); }
        if (!toccati.has('n:' + v.key) && (rr.note || [])[v.pi] !== undefined && (rr.note[v.pi] || '') !== (mia.note[v.pi] || '')) { mia.note[v.pi] = rr.note[v.pi] || ''; cambiati.add(v); }
        if (!toccati.has('f:' + v.key) && rr.fili) { mia.fili = mia.fili || v.s.parti.map(() => ''); mia.fili[v.pi] = rr.fili[v.pi] || ''; }
      });
      ['_rev', '_storia', '_base'].forEach((k) => (g[k] = r[k]));   // il prossimo salvataggio parte dalla versione più nuova
      if (!ridisegnaQui || !cambiati.size) return;
      cambiati.forEach((v) => {
        const box = riga(v.key); if (!box) return; const cod = g.righe[v.s.id].codici[v.pi], nt = g.righe[v.s.id].note[v.pi];
        segnaBottoni(box, cod); box.classList.toggle('fatto', !!cod); box.classList.remove('manca');
        const na = box.querySelector('[data-nota]'); if (na && document.activeElement !== na) { na.value = nt; mostraNota(box, nt); }
        statoGruppo(v.s); if (completo(v.s)) apri(v.s.id, false);
      });
      ordina(); aggiorna();
      if (voci[corrente] && g.righe[voci[corrente].s.id].codici[voci[corrente].pi]) { const j = prossimo(corrente); if (j >= 0) corrente = j; }
      evidenzia(); if (modoGiro === 'uno') disegnaUno();
      UI.toast(`👥 Aggiornato con il lavoro degli altri (${cambiati.size})`);
    }
    // tecnici: quelli scelti qui più quelli che lavorano sugli altri dispositivi
    const tecIniziali = new Set((esistente?.tecnici || []).map((x) => x.id || x));
    const conAltri = (mie) => { const ids = new Set(mie.map((x) => x.id || x)); return [...mie, ...((remoto() || {}).tecnici || []).filter((x) => !ids.has(x.id || x) && !tecIniziali.has(x.id || x))]; };
    const suDati = (e) => { if (!document.body.contains(f)) { window.removeEventListener('gid-dati', suDati); return; } if (e.detail === 'giriSottoganci') fondi(true); };
    window.addEventListener('gid-dati', suDati);
    // ⚙️ modifica al volo: prima di andare mi segno la ricerca e il sottogancio, al ritorno li rimetto come erano
    el.addEventListener('click', (e) => { const a = e.target.closest('.sg-volo'); if (!a) return;
      const k = a.closest('[data-k]')?.dataset.k || voci[corrente]?.key;
      try { sessionStorage.setItem('gid_sg_volo', JSON.stringify({ h: location.hash.split('?')[0], t: cerca.value, k })); } catch (er) {} });
    try {
      const rv = JSON.parse(sessionStorage.getItem('gid_sg_volo') || 'null'); sessionStorage.removeItem('gid_sg_volo');
      if (rv && rv.h === location.hash.split('?')[0]) {
        const j = voci.findIndex((v) => v.key === rv.k);
        if (j >= 0) { corrente = j; evidenzia(); }
        if (rv.t) { cerca.value = rv.t; filtra(); }
        if (j >= 0) { if (modoGiro === 'uno') { corrente = j; disegnaUno(); } else setTimeout(() => riga(rv.k)?.scrollIntoView({ block: 'center' }), 50); }
      }
    } catch (er) {}
    if (daBozza.length) { sporco = true; const n = daBozza.filter((k) => !k.startsWith('n:')).length;
      setTimeout(() => UI.toast(`↩️ Ripresi ${n} giudizi non ancora salvati (l'app si era chiusa prima di salvarli)`, 'ok'), 400); }
    // salvataggio automatico poco dopo ogni giudizio: chi lavora sugli altri dispositivi vede subito i tuoi
    let tSalva = null;
    const salvaPresto = () => { clearTimeout(tSalva); tSalva = setTimeout(() => { if (document.body.contains(f) && sporco && !UT.solaLettura()) salvaGiro(false, true); }, 2500); };
    if (daBozza.length) salvaPresto();

    // 💾 Salva = salva a metà (si riprende dopo); ✓ Finisci = chiude il controllo: quello senza giudizio diventa NC
    async function salvaGiro(finisci, zitto) {
      fondi(true);
      const mancanti = voci.map((v, i) => i).filter((i) => !g.righe[voci[i].s.id].codici[voci[i].pi]);
      const t = leggiTecnici();
      if (!t.tecnici.length && zitto) return;   // senza tecnico il salvataggio automatico aspetta
      if (!t.tecnici.length) { el.querySelector('.sg2-dati').open = true; window.scrollTo({ top: 0, behavior: 'smooth' }); return UI.toast('Scegli almeno un tecnico', 'err'); }
      if (finisci) {
        const msg = mancanti.length
          ? `Finire il controllo?\n\n${mancanti.length} ${mancanti.length === 1 ? 'componente non ha' : 'componenti non hanno'} il giudizio: ${mancanti.length === 1 ? 'verrà segnato' : 'verranno segnati'} NC (non controllato).`
          : 'Finire e salvare il controllo?';
        if (!UI.conferma(msg)) return;
      }
      const firma = t.firmaDi === g.firmaDi && g.firmaTecnico && esistente ? g.firmaTecnico : t.firma;
      if (finisci && !firma && !UI.conferma(`${t.firmatario} non ha ancora salvato la firma nel profilo: sull'elenco non comparirà. Salvare lo stesso?`)) return;
      if (finisci) mancanti.forEach((i) => setCod(i, 'NC'));
      voci.forEach((v) => (g.righe[v.s.id].note[v.pi] = (g.righe[v.s.id].note[v.pi] || '').trim().toUpperCase()));
      Object.assign(g, {
        data: f.data.value || oggi(), tecnici: conAltri(t.tecnici), tecnico: t.tecnico, firmaDi: t.firmaDi, noteGenerali: f.noteGenerali.value.trim().toUpperCase() || (remoto()?.noteGenerali || ''),
        firmaTecnico: firma, chiuso: finisci ? true : !!(esistente && esistente.chiuso !== false && !mancanti.length)
      });
      const tocc = new Set(toccati); toccati.clear();
      try { await UI.salva('giriSottoganci', g); } catch (er) { tocc.forEach((k) => toccati.add(k)); return; }
      sporco = false; scriviBozza();
      App.ricordaTecnico(g.tecnico);
      if (zitto) return;
      if (!finisci) return UI.toast(`💾 Salvato da solo · ${fatti()}/${items.length} sottoganci fatti`, 'ok');
      UI.toast('Controllo finito e salvato', 'ok');
      location.hash = '#/sottoganci/c/' + cliId + '?anno=' + anno;
    }
    f.onsubmit = (e) => { e.preventDefault(); salvaGiro(true); };
    // salvataggio automatico: uscendo (freccia, gesto indietro, altra pagina) quello che hai fatto si salva da solo, «in corso»
    App.allUscita(() => {
      if (!sporco || UT.solaLettura()) return true;
      clearTimeout(tSalva); fondi(false);
      const t = leggiTecnici(); if (!t.tecnici.length) return false;   // senza tecnico non posso salvare: l'app chiede conferma
      const mancanti = voci.filter((v) => !g.righe[v.s.id].codici[v.pi]).length;
      voci.forEach((v) => (g.righe[v.s.id].note[v.pi] = (g.righe[v.s.id].note[v.pi] || '').trim().toUpperCase()));
      const firma = t.firmaDi === g.firmaDi && g.firmaTecnico && esistente ? g.firmaTecnico : t.firma;
      const d = JSON.parse(JSON.stringify(Object.assign(g, { data: f.data.value || oggi(), tecnici: conAltri(t.tecnici), tecnico: t.tecnico, firmaDi: t.firmaDi, noteGenerali: f.noteGenerali.value.trim().toUpperCase() || (remoto()?.noteGenerali || ''),
        firmaTecnico: firma, chiuso: !!(esistente && esistente.chiuso !== false && !mancanti) })));
      UI.salva('giriSottoganci', d).then(() => { try { localStorage.removeItem(KB); } catch (e) {} }).then(() => UI.toast(`💾 Salvato da solo · ${fatti()}/${items.length} sottoganci fatti${d.chiuso ? '' : ' (in corso)'}`, 'ok')).catch(() => {});
      sporco = false; return true;
    });
    el.querySelector('#btnAzzera')?.addEventListener('click', async () => {
      if (!UI.conferma('Azzerare il controllo?\n\nTutti i giudizi dati verranno cancellati e si riparte da capo.')) return;
      voci.forEach((v) => { g.righe[v.s.id].codici[v.pi] = v.elim ? '\\' : ''; g.righe[v.s.id].note[v.pi] = precedente?.righe[v.s.id]?.note?.[v.pi] || ''; });
      if (esistente) { g.chiuso = false; try { await UI.salva('giriSottoganci', g); } catch (er) { return; } }
      UI.toast('Controllo azzerato', 'ok'); App.ridisegna();
    });
    el.querySelector('#btnElimina')?.addEventListener('click', async () => {
      if (!UI.conferma(`Eliminare il ${slotN}° controllo (${slot.nome}) del ${anno}?`)) return;
      await Backend.remove('giriSottoganci', g.id); sporco = false; location.hash = '#/sottoganci/c/' + cliId;
    });
    return { titolo: `${slotN}° controllo · ${nomeCliente(c)}`, indietro: '#/sottoganci/c/' + cliId + '?anno=' + anno, live: false };
  }


  // toglie i giudizi dati per sbaglio alla riga titolo, in tutti i controlli di quei sottoganci
  async function togliGiudiziTitolo(S, lista) {
    let n = 0;
    for (const g of S.giriSottoganci) {
      let cambiato = false;
      lista.forEach((s) => { const r = g.righe[s.id]; if (r && r.codici[0]) { r.codici[0] = ''; cambiato = true; n++; } });
      if (cambiato) await UI.salva('giriSottoganci', g);
    }
    return n;
  }

  // pagina per sistemare in un colpo solo i sottoganci composti di una cartella
  function paginaTitoli(el, S, cliId) {
    const c = cliente(S, cliId);
    if (!c) { el.innerHTML = '<p class="nessuno">Cliente non trovato.</p>'; return { titolo: 'Sottoganci', indietro: '#/sottoganci' }; }
    const lista = S.sottoganci.filter((s) => s.sedeId === cliId && s.parti.length > 1).sort(ordinaNum);
    const spunta = (s) => (s.primaTitolo === undefined ? sembraTitolo(S, s) : !!s.primaTitolo);
    el.innerHTML = `
      <section class="sg sg2 sg-titoli">
        <div class="card"><h1>Righe titolo · ${esc(nomeCliente(c))}</h1>
          <p class="muted small">Spunta i sottoganci in cui la <b>prima riga è solo il nome dell'insieme</b> (es. TIRANTE 2 BRACCI con sotto fune e campanella): quella riga resta sull'elenco come titolo ma non riceve giudizi. Quelli segnati «consigliato» li ho riconosciuti dai controlli già fatti (prima riga senza dimensioni e sempre senza giudizio).
          ${UI.info('Salvando, i giudizi dati per sbaglio alla riga titolo vengono tolti da tutti i controlli. I giudizi dei componenti non cambiano.')}</p>
          <div class="azioni-form"><button type="button" class="btn ghost small" id="tTutti">Spunta i consigliati</button><button type="button" class="btn ghost small" id="tNessuno">Togli tutte le spunte</button></div>
        </div>
        <div class="sg2-lista">${lista.map((s) => `
          <label class="sg2-riga sg-tit-riga"><input type="checkbox" data-sid="${s.id}" ${spunta(s) ? 'checked' : ''}>
            <span class="n">${esc(numVis(s))}</span>
            <span class="d"><b>${esc(s.parti[0].denominazione)}</b>${sembraTitolo(S, s) && s.primaTitolo === undefined ? ' <span class="pill st-scadenza">consigliato</span>' : ''}
              <small>sotto: ${s.parti.slice(1).map((p) => esc(p.denominazione)).join(' · ')}</small></span></label>`).join('') || '<p class="nessuno">Nessun sottogancio composto in questa cartella.</p>'}</div>
        ${lista.length ? `<div class="azioni-form sticky"><a class="btn ghost" href="#/sottoganci/c/${cliId}">Annulla</a><span class="grow"></span><button class="btn big" id="tSalva">Salva</button></div>` : ''}
      </section>`;
    el.querySelector('#tTutti')?.addEventListener('click', () => el.querySelectorAll('[data-sid]').forEach((x) => { const s = lista.find((y) => y.id === x.dataset.sid); if (sembraTitolo(S, s)) x.checked = true; }));
    el.querySelector('#tNessuno')?.addEventListener('click', () => el.querySelectorAll('[data-sid]').forEach((x) => (x.checked = false)));
    el.querySelector('#tSalva')?.addEventListener('click', async () => {
      const nuovi = [];
      for (const x of el.querySelectorAll('[data-sid]')) {
        const s = lista.find((y) => y.id === x.dataset.sid);
        if (s.primaTitolo === x.checked) continue;
        const d = { ...JSON.parse(JSON.stringify(s)), primaTitolo: x.checked };
        await UI.salva('sottoganci', d); if (x.checked) nuovi.push(d);
      }
      const tolti = await togliGiudiziTitolo(S, nuovi);
      UI.toast(`✓ Salvato${tolti ? ` · tolti ${tolti} giudizi dalle righe titolo` : ''}`, 'ok');
      location.hash = '#/sottoganci/c/' + cliId;
    });
    return { titolo: 'Righe titolo', indietro: '#/sottoganci/c/' + cliId, live: false };
  }

  // ================= PROVVISORIO: VERIFICA FASCETTE =================
  // Ripasso veloce: per ogni sottogancio si guarda solo se la fascetta c'è ancora.
  // Mostra il giudizio e il colore dell'ultimo controllo; ✔ c'è / ✖ manca, e il sottogancio scende in fondo.
  // Le spunte stanno in «impostazioni» (tipo verificaFascette), un documento per sottogancio: più telefoni insieme senza conflitti.
  // Da togliere tutto quando Luca dà l'ok (cerca «verificaFascette» / «paginaFascette» / «vf-»).
  function ultimoControllo(S, sg) {
    const gs = S.giriSottoganci.filter((g) => g.righe?.[sg.id] && (g.righe[sg.id].codici || []).some((x, i) => x && conGiudizio(sg, i)))
      .sort((a, b) => (b.anno - a.anno) || (b.slot - a.slot));
    if (!gs.length) return null;
    const g = gs[0], cod = [...new Set(g.righe[sg.id].codici.filter((x, i) => x && conGiudizio(sg, i)))];
    return { g, cod, slot: SLOT[g.slot - 1] };
  }
  function paginaFascette(el, S, cliId) {
    const c = cliente(S, cliId); if (!c) { el.innerHTML = '<p class="nessuno">Cartella non trovata.</p>'; return { titolo: 'Verifica fascette' }; }
    const lista = S.sottoganci.filter((s) => s.sedeId === cliId && !s.dismesso).sort(ordinaNum);
    const doc = (s) => S.impostazioni.find((d) => d.id === `vf-${cliId}-${s.id}`);
    const sola = UT.solaLettura();
    const riga = (s) => {
      const u = ultimoControllo(S, s), d = doc(s), st = d?.stato || '';
      return `<div class="vf-r ${st ? 'vf-' + st : ''}" data-id="${s.id}" data-cerca="${esc([s.numero, ...s.parti.map((p) => p.denominazione)].join(' ').toLowerCase())}">
        <div class="vf-n">${esc(numVis(s))}</div>
        <div class="vf-t"><b>${esc(s.parti[0].denominazione || '—')}</b>
          <div class="vf-u">${u ? `${u.cod.map((x) => `<em class="${classeCod(x)}">${esc(x)}</em>`).join(' ')}
            <span class="vf-col" style="--c:${u.slot.col}">${u.slot.nome.toUpperCase()} ${u.g.anno}</span> <small class="muted">${esc(dataBreve(u.g.data))}</small>` : '<small class="muted">mai controllato</small>'}</div>
          ${st === 'manca' ? `<div class="vf-manca">✖ MANCA la fascetta${u ? ` <b class="vf-col" style="--c:${u.slot.col}">${u.slot.nome.toUpperCase()}</b>` : ''}</div>` : ''}
          ${d ? `<small class="muted">${st === 'ok' ? '✔ fascetta a posto' : 'segnato'} da ${esc(d.chi || '')}</small>` : ''}
        </div>
        ${sola ? '' : `<div class="vf-az">${st ? `<button type="button" class="btn ghost small" data-vf="">↺ Rifai</button>` : `<button type="button" class="btn vf-si" data-vf="ok">✔ C'è</button><button type="button" class="btn vf-no" data-vf="manca">✖ Manca</button>`}</div>`}
      </div>`;
    };
    const disegna = () => {
      S = App.dati() || S;
      const fatti = lista.filter((s) => doc(s)?.stato), da = lista.filter((s) => !doc(s)?.stato);
      const manca = fatti.filter((s) => doc(s).stato === 'manca');
      const perCol = {}; manca.forEach((s) => { const u = ultimoControllo(S, s); const k = u ? u.slot.nome : 'colore non noto'; perCol[k] = (perCol[k] || 0) + 1; });
      const t = (el.querySelector('#vfCerca')?.value || '');
      el.innerHTML = `
        <section class="cli vf">
          <div class="card"><h1>🏷 Verifica fascette ${UI.info('Ripasso veloce, non è un controllo: per ogni sottogancio guarda solo se la fascetta c\'è ancora. Accanto vedi il giudizio e il colore della fascetta dell\'ultimo controllo. Tocca ✔ C\'è oppure ✖ Manca: il sottogancio scende in fondo. Con ↺ lo rimetti da verificare. Si può fare in più persone insieme.')}</h1>
            <p class="muted small">${esc(nomeCliente(c))} · <b>${fatti.length}/${lista.length}</b> verificati${manca.length ? ` · <b class="vf-rosso">${manca.length} senza fascetta</b>` : ''}</p>
            ${manca.length ? `<p class="vf-riep">Fascette da rimettere: ${Object.entries(perCol).map(([k, n]) => `<b>${n} ${esc(k.toUpperCase())}</b>`).join(' · ')}</p>` : ''}
            <input type="search" id="vfCerca" class="cerca" placeholder="🔍 CERCA N° O NOME" autocomplete="off" value="${esc(t)}">
          </div>
          <div class="card vf-lista">${da.map(riga).join('') || '<p class="nessuno">Tutti verificati 👍</p>'}</div>
          ${fatti.length ? `<h3 class="vf-tit">✔ Già verificati (${fatti.length})</h3><div class="card vf-lista">${[...manca, ...fatti.filter((s) => doc(s).stato !== 'manca')].map(riga).join('')}</div>` : ''}
          ${fatti.length && !sola ? `<p class="centro"><button type="button" class="btn ghost small" id="vfAzzera">↺ Ricomincia la verifica da capo</button></p>` : ''}
        </section>`;
      const cerca = el.querySelector('#vfCerca');
      const filtra = () => { const q = cerca.value.trim().toLowerCase(); el.querySelectorAll('.vf-r').forEach((r) => (r.hidden = !!q && !r.dataset.cerca.includes(q))); };
      cerca.oninput = filtra; filtra();
      el.querySelectorAll('[data-vf]').forEach((b) => (b.onclick = async () => {
        const id = b.closest('.vf-r').dataset.id, k = `vf-${cliId}-${id}`, stato = b.dataset.vf;
        const vecchio = S.impostazioni.find((d) => d.id === k);
        if (!stato) { if (vecchio) { await Backend.remove('impostazioni', k); S.impostazioni = S.impostazioni.filter((d) => d.id !== k); } }
        else { const d = { id: k, tipo: 'verificaFascette', sedeId: cliId, sgId: id, stato, data: new Date().toISOString(), chi: UT.attuale()?.nome || '' };
          await UI.salva('impostazioni', d); S.impostazioni = [...S.impostazioni.filter((x) => x.id !== k), d]; }
        const y = window.scrollY; disegna(); window.scrollTo(0, y);
        if (cerca.value) { const c2 = el.querySelector('#vfCerca'); c2.focus({ preventScroll: true }); c2.select(); }
      }));
      const az = el.querySelector('#vfAzzera');
      if (az) az.onclick = async () => {
        if (!UI.conferma('Cancellare tutte le spunte della verifica fascette di questa cartella?')) return;
        for (const d of S.impostazioni.filter((x) => x.tipo === 'verificaFascette' && x.sedeId === cliId)) await Backend.remove('impostazioni', d.id);
        S.impostazioni = S.impostazioni.filter((x) => !(x.tipo === 'verificaFascette' && x.sedeId === cliId)); disegna();
      };
    };
    disegna();
    // spunte degli altri telefoni: ridisegno quando arrivano (mi tolgo appena si cambia pagina)
    const suDati = (e) => {
      if (!el.isConnected || !el.querySelector('.vf')) { window.removeEventListener('gid-dati', suDati); return; }
      if (e.detail !== 'impostazioni') return;
      const foc = document.activeElement?.id === 'vfCerca', y = window.scrollY; disegna(); window.scrollTo(0, y);
      if (foc) el.querySelector('#vfCerca').focus({ preventScroll: true });
    };
    window.addEventListener('gid-dati', suDati);
    return { titolo: 'Verifica fascette', indietro: '#/sottoganci/c/' + cliId, live: false };
  }
  // ================= fine PROVVISORIO =================

  // ---------- TRASFERIMENTO di sottoganci in un altro stabilimento (sede) ----------
  // i controlli già fatti restano nella cartella di prima (con il sottogancio dentro); da qui in poi si controlla nella nuova
  function paginaTrasferisci(el, S, cliId) {
    const c = cliente(S, cliId); if (!c) { el.innerHTML = '<p class="nessuno">Cartella non trovata.</p>'; return { titolo: 'Trasferisci' }; }
    const lista = S.sottoganci.filter((s) => s.sedeId === cliId && !s.dismesso).sort(ordinaNum);
    const sedi = CLI.tutti(S).flatMap((cl) => (cl.sedi || []).map((sd) => ({ id: sd.id, cl, sd }))).filter((x) => x.id !== cliId)
      .sort((a, b) => (b.cl.id === c.clienteId) - (a.cl.id === c.clienteId) || CLI.nome(a.cl).localeCompare(CLI.nome(b.cl)) || String(a.sd.nome || '').localeCompare(String(b.sd.nome || '')));
    const etSede = (x) => `${CLI.nome(x.cl)} · ${x.sd.nome || x.sd.citta || 'sede'}`;
    el.innerHTML = `
      <section class="cli sg-tras">
        <div class="card"><h1>Trasferisci sottoganci ${UI.info('Scegli lo stabilimento dove vanno e spunta i sottoganci da spostare. I controlli già fatti restano qui: sugli elenchi già stampati di questa cartella continuano a comparire. Dal prossimo controllo si controllano nello stabilimento nuovo, con le stesse note e la stessa storia.')}</h1>
          <p class="muted small">Da: <b>${esc(nomeCliente(c))}</b></p>
          <label>Stabilimento dove vanno<select id="trDest"><option value="">— scegli —</option>${sedi.map((x) => `<option value="${x.id}">${esc(etSede(x))}</option>`).join('')}</select></label>
          <div class="sg2-barra sg-tras-cerca"><span class="sg2-cerca"><select id="trCrit" aria-label="Cerca per">${CRIT.map(([k, l]) => `<option value="${k}" ${critCerca === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input type="search" id="trCerca" class="cerca" placeholder="🔍 Cerca ${(CRIT.find((x) => x[0] === critCerca) || CRIT[0])[2]}" autocomplete="off"></span></div>
          <div class="sg-tras-az"><button type="button" class="btn ghost small" id="trTutti" title="Seleziona tutti quelli che vedi (con la ricerca, solo quelli trovati)">Seleziona tutti</button><button type="button" class="btn ghost small" id="trNessuno">Nessuno</button><span class="grow"></span><b id="trN">0 scelti</b></div>
          <p class="muted small" id="trVisti" hidden></p>
        </div>
        <div class="card sg-tras-lista">${lista.map((s) => `<label class="sg-tras-r"><input type="checkbox" value="${s.id}"><b>${esc(numVis(s))}</b><span class="sg-tras-det">${s.parti.map((p) => `<span class="sg-tras-p"><b>${esc(p.denominazione || '—')}</b>${p.dimensioni ? `<small>${esc(String(p.dimensioni).replace(/\n/g, ' / '))}</small>` : ''}</span>`).join('')}
          <span class="sg-tras-dati">${[['Portata', s.portata], ['Ubicazione', s.ubicazione], ['Certificato', s.certificato]].map(([l, x]) => `<span><em>${l}</em>${esc(x || '—')}</span>`).join('')}</span></span></label>`).join('') || '<p class="nessuno">Nessun sottogancio.</p>'}</div>
        <div class="azioni-form"><a class="btn ghost" href="#/sottoganci/c/${cliId}">Annulla</a><span class="grow"></span><button type="button" class="btn" id="trVai">⇄ Trasferisci</button></div>
      </section>`;
    const scelti = () => [...el.querySelectorAll('.sg-tras-lista input:checked')].map((x) => x.value);
    const conta = () => (el.querySelector('#trN').textContent = `${scelti().length} scelti`);
    el.querySelectorAll('.sg-tras-lista input').forEach((x) => (x.onchange = conta));
    // ricerca come nel controllo: le spunte restano anche sui sottoganci nascosti dalla ricerca
    const cerca = el.querySelector('#trCerca'), crit = el.querySelector('#trCrit');
    const filtra = () => { const t = cerca.value.trim().toLowerCase(); let k = 0;
      lista.forEach((s) => { const ok = trovaPer(s, t, critCerca); el.querySelector(`.sg-tras-lista input[value="${s.id}"]`).closest('.sg-tras-r').hidden = !ok; if (ok) k++; });
      const v = el.querySelector('#trVisti'); v.hidden = !t; v.textContent = k ? `Trovati ${k} su ${lista.length}` : 'Nessun sottogancio trovato'; };
    cerca.oninput = filtra;
    crit.onchange = () => { critCerca = crit.value; try { localStorage.setItem('gid_sg_crit', critCerca); } catch (e) {}
      cerca.placeholder = '🔍 Cerca ' + (CRIT.find((x) => x[0] === critCerca) || CRIT[0])[2]; filtra(); cerca.focus({ preventScroll: true }); };
    el.querySelector('#trTutti').onclick = () => { el.querySelectorAll('.sg-tras-r:not([hidden]) input').forEach((x) => (x.checked = true)); conta(); };
    el.querySelector('#trNessuno').onclick = () => { el.querySelectorAll('.sg-tras-lista input').forEach((x) => (x.checked = false)); conta(); };
    el.querySelector('#trVai').onclick = async () => {
      const dest = el.querySelector('#trDest').value, ids = scelti();
      if (!dest) return UI.toast('Scegli lo stabilimento dove vanno', 'err');
      if (!ids.length) return UI.toast('Spunta almeno un sottogancio', 'err');
      const d = cliente(S, dest), sel = lista.filter((s) => ids.includes(s.id));
      // stesso numero già presente nello stabilimento nuovo: non posso averne due uguali
      const doppi = sel.filter((s) => !s.senzaNumero && S.sottoganci.some((x) => x.sedeId === dest && !x.dismesso && normNum(x.numero) === normNum(s.numero)));
      if (doppi.length) return UI.toast(`Nello stabilimento nuovo ci sono già i numeri ${doppi.map((x) => x.numero).join(', ')}: cambiali prima di trasferire`, 'err');
      if (!UI.conferma(`Trasferire ${sel.length} ${sel.length === 1 ? 'sottogancio' : 'sottoganci'} in\n${nomeCliente(d)}?\n\nI controlli già fatti restano qui.`)) return;
      // le note dell'ultimo controllo vengono con il sottogancio (il prossimo controllo nello stabilimento nuovo riparte da quelle)
      for (const s0 of sel) {
        const s = JSON.parse(JSON.stringify(s0)), ultimo = giriDi(S, cliId).filter((g) => g.righe[s.id]).sort((a, b) => (b.anno - a.anno) || (b.slot - a.slot))[0];
        Object.assign(s, { sedeId: dest, trasferitoDa: cliId, trasferitoIl: new Date().toISOString().slice(0, 10), noteTrasferite: ultimo ? ultimo.righe[s.id].note || [] : [] });
        if (s.senzaNumero) s.dopo = '';
        await UI.salva('sottoganci', s);
      }
      // la cartella di arrivo deve esistere
      if (!d.sede.cartellaSottoganci) { const cl = JSON.parse(JSON.stringify(d.anagrafica)); const sd = (cl.sedi || []).find((x) => x.id === dest); if (sd) { sd.cartellaSottoganci = true; await UI.salva('clienti', cl); } }
      UT.registra?.('modifica', `Trasferiti ${sel.length} sottoganci da ${nomeCliente(c)} a ${nomeCliente(d)}`);
      UI.toast(`Trasferiti ${sel.length} sottoganci`, 'ok');
      location.hash = '#/sottoganci/c/' + dest;
    };
    return { titolo: 'Trasferisci sottoganci', indietro: '#/sottoganci/c/' + cliId, live: false };
  }

  function route(el, S, parti, query) {
    const [, a, b, cmd, x, y] = parti;
    if (!a) return cartelle(el, S);
    if (a === 'cartella-nuova') return formCartella(el, S, null);
    if (a === 'cartella') return formCartella(el, S, b);
    if (a === 's') return formSottogancio(el, S, b, null, query.get('torna'));
    if (a === 'c' && cmd === 'nuovo') return formSottogancio(el, S, null, b);
    if (a === 'c' && cmd === 'giro') return formGiro(el, S, b, +x, +y);
    if (a === 'c' && cmd === 'stampa') return SGStampa.render(el, S, b, +x);
    if (a === 'c' && cmd === 'fascette') return UT.puo('sg.fascette') ? paginaFascette(el, S, b) : cartella(el, S, b, query);
    if (a === 'c' && cmd === 'trasferisci') return UT.puo('sg.trasferisci') ? paginaTrasferisci(el, S, b) : cartella(el, S, b, query);
    if (a === 'c' && cmd === 'titoli') return UT.puo('sg.cartelle') ? paginaTitoli(el, S, b) : cartella(el, S, b, query);
    if (a === 'c') return cartella(el, S, b, query);
    return cartelle(el, S);
  }

  return { SLOT, CODICI, fogliDi, route, cartelleDi, riepilogo, elenco, slotGiri, noteDi, cliente, dataBreve, nomeCliente, conGiudizio };
})();
