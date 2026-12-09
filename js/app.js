/* Pages, grille déplaçable, barre de commande */
/* [module, x, y, largeur, hauteur] sur 12 colonnes */
const PAGES = {
  accueil: ['Accueil', [['watch', 0, 0, 4, 10], ['chart', 4, 0, 8, 10], ['calendar', 0, 10, 5, 8], ['news', 5, 10, 7, 8], ['movers', 0, 18, 4, 6], ['strength', 4, 18, 4, 6], ['notes', 8, 18, 4, 6]]],
  marches: ['Marchés', [['q_idx', 0, 0, 6, 9], ['q_fx', 6, 0, 6, 9], ['q_com', 0, 9, 6, 9], ['q_bond', 6, 9, 6, 9], ['heatmap', 0, 18, 8, 8], ['strength', 8, 18, 4, 8], ['fxcross', 0, 26, 12, 7]]],
  graph: ['Graphiques', [['chartM15', 0, 0, 6, 8], ['chart', 6, 0, 6, 8], ['chartH4', 0, 8, 6, 8], ['chartD', 6, 8, 6, 8], ['technicals', 0, 16, 4, 9], ['screener', 4, 16, 8, 9]]],
  macro: ['Macro', [['macro', 0, 0, 7, 10], ['macroHist', 7, 0, 5, 5], ['countries', 7, 5, 5, 8], ['calendar', 0, 10, 7, 9], ['tvcal', 0, 19, 12, 9]]],
  taux: ['Taux & banques', [['policy', 0, 0, 5, 12], ['policyHist', 5, 0, 7, 6], ['curveUS', 5, 6, 7, 6], ['carry', 0, 12, 6, 6], ['curveEU', 6, 12, 6, 6], ['spread', 0, 18, 6, 7], ['newsCB', 6, 18, 6, 7]]],
  monde: ['Monde', [['map', 0, 0, 8, 14], ['newsGeo', 8, 0, 4, 7], ['newsWorld', 8, 7, 4, 7], ['newsEnergy', 0, 14, 4, 8], ['quakes', 4, 14, 4, 8], ['eonet', 8, 14, 4, 8]]],
  news: ['Actualités', [['news', 0, 0, 8, 15], ['tvnews', 8, 0, 4, 15]]],
  position: ['Positionnement', [['cot', 0, 0, 12, 9], ['corr', 0, 9, 8, 9], ['movers', 8, 9, 4, 9]]],
  crypto: ['Crypto', [['crypto', 0, 0, 6, 7], ['feargreed', 6, 0, 3, 7], ['notes', 9, 0, 3, 7], ['chart', 0, 7, 12, 10]]],
  outils: ['Outils', [['risk', 0, 0, 4, 9], ['expect', 4, 0, 4, 9], ['notes', 8, 0, 4, 9]]]
};

const grid = GridStack.init({ column: 12, cellHeight: 44, margin: 3, handle: '.mh', float: false, columnOpts: { breakpoints: [{ w: 760, c: 1 }] }, resizable: { handles: 'se,sw' } }, '#grid');
let page = null, timers = [], observers = [], loading = false;
let locked = store.get('locked', false);

const layoutOf = p => store.get('layout.' + p, null) || PAGES[p][1];
function save() {
  if (loading || !page || grid.getColumn() !== 12) return;
  store.set('layout.' + page, grid.engine.nodes.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(n => [n.el.dataset.mod, n.x, n.y, n.w, n.h]));
}

function addModule(id, x, y, w, h) {
  const m = MODULES[id]; if (!m) return;
  const item = document.createElement('div');
  item.className = 'grid-stack-item'; item.dataset.mod = id;
  item.innerHTML = `<div class="grid-stack-item-content"><div class="mh"><h2>${esc(m.title)}</h2><span class="age"></span><button data-a="reload" title="Actualiser">↻</button><button data-a="full" title="Plein écran">⛶</button><button data-a="close" title="Retirer">✕</button></div><div class="mb"></div></div>`;
  grid.el.appendChild(item);
  grid.makeWidget(item, { x, y, w: w || m.w, h: h || m.h, autoPosition: x == null });
  const body = $('.mb', item);
  const ctx = { age: ts => { const a = $('.age', item); a.textContent = ts ? 'il y a ' + ago(ts) : ''; a.style.color = ts && Date.now() / 1000 - ts > 7200 && id !== 'cot' ? 'var(--down)' : ''; } };
  const run = async () => {
    try { await m.render(body, ctx); }
    catch (e) { console.warn(id, e); body.innerHTML = `<div class="empty">Source indisponible${m.source ? ' (' + m.source + ')' : ''}. Si c'est la première mise en ligne, lance l'action « Collecte et publication » puis clique sur ↻.</div>`; }
  };
  run();
  if (m.every) timers.push(setInterval(() => { if (!document.hidden && !body.contains(document.activeElement)) { const t = body.scrollTop; run().then(() => body.scrollTop = t); } }, m.every * 1000));
  if (m.resize) { let t; const ro = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => body._redraw?.(), 150); }); ro.observe(body); observers.push(ro); }
  item.addEventListener('click', e => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'close') { body._tip?.remove(); grid.removeWidget(item); save(); }
    if (a === 'reload') { cache.clear(); run(); }
    if (a === 'full') document.fullscreenElement ? document.exitFullscreen() : item.firstChild.requestFullscreen?.();
  });
}

function show(p) {
  if (!PAGES[p]) p = 'accueil';
  loading = true;
  timers.forEach(clearInterval); observers.forEach(o => o.disconnect()); timers = []; observers = [];
  document.querySelectorAll('body > .tip').forEach(t => t.remove());
  grid.removeAll();
  page = p;
  grid.batchUpdate();
  layoutOf(p).forEach(([id, x, y, w, h]) => addModule(id, x, y, w, h));
  grid.batchUpdate(false);
  grid.setStatic(locked);
  loading = false;
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.hash === '#' + p));
  scrollTo(0, 0);
}
grid.on('change', save);

$('#tabs').innerHTML = Object.entries(PAGES).map(([k, [n]], i) => `<a href="#${k}"><kbd>${(i + 1) % 10}</kbd>${n}</a>`).join('');
addEventListener('hashchange', () => show(location.hash.slice(1)));

$('#lock').onclick = () => { locked = !locked; store.set('locked', locked); grid.setStatic(locked); $('#lock').textContent = locked ? 'Déverrouiller' : 'Verrouiller'; };
if (locked) $('#lock').textContent = 'Déverrouiller';
$('#reset').onclick = () => { if (confirm('Remettre la disposition d\'origine de cette page ?')) { store.del('layout.' + page); show(page); } };
const dialog = h => { const d = $('#dlg'); d.innerHTML = h + '<form method="dialog"><button>Fermer</button></form>'; d.showModal(); return d; };
$('#addmod').onclick = () => {
  const d = dialog('<h3>Ajouter un module</h3><div class="list">' + Object.entries(MODULES).map(([k, m]) => `<button type="button" data-m="${k}">${esc(m.title)}</button>`).join('') + '</div>');
  d.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { d.close(); addModule(b.dataset.m); save(); });
};

/* ---- barre de commande ---- */
const ALIAS = {
  GOLD: 'OANDA:XAUUSD', OR: 'OANDA:XAUUSD', XAUUSD: 'OANDA:XAUUSD', SILVER: 'OANDA:XAGUSD', ARGENT: 'OANDA:XAGUSD', BRENT: 'TVC:UKOIL', WTI: 'TVC:USOIL',
  SPX: 'FOREXCOM:SPXUSD', SP500: 'FOREXCOM:SPXUSD', NDX: 'FOREXCOM:NSXUSD', NASDAQ: 'FOREXCOM:NSXUSD', DOW: 'FOREXCOM:DJI', CAC: 'FOREXCOM:FRA40', DAX: 'FOREXCOM:GRXEUR',
  NIKKEI: 'FOREXCOM:JP225', DXY: 'CAPITALCOM:DXY', VIX: 'CAPITALCOM:VIX', BTC: 'BINANCE:BTCUSDT', ETH: 'BINANCE:ETHUSDT', US10Y: 'TVC:US10Y'
};
const GO = { HOME: 'accueil', ACCUEIL: 'accueil', MKT: 'marches', MARCHES: 'marches', GP: 'graph', GRAPH: 'graph', MACRO: 'macro', ECO: 'macro', TAUX: 'taux', RATES: 'taux', MONDE: 'monde', WORLD: 'monde', MAP: 'monde', NEWS: 'news', COT: 'position', CORR: 'position', CRYPTO: 'crypto', OUTILS: 'outils', RISK: 'outils' };
$('#cmdlist').innerHTML = [...Object.keys(GO), ...Object.keys(ALIAS), 'EURUSD', 'GBPUSD', 'USDJPY', 'AIDE'].map(x => `<option value="${x}">`).join('');
function help() {
  dialog(`<h3>Commandes</h3><table><tr><td>EURUSD, GOLD, BRENT, SPX, DAX, BTC…</td><td>ouvre le graphique</td></tr><tr><td>NASDAQ:AAPL</td><td>tout symbole TradingView</td></tr><tr><td>N pétrole</td><td>cherche dans les actualités</td></tr><tr><td>MACRO, TAUX, MONDE, COT, CRYPTO, OUTILS…</td><td>change de page</td></tr><tr><td>Touches 1 à 0</td><td>pages</td></tr><tr><td>/</td><td>barre de commande</td></tr></table><p class="dim" style="margin:10px 0">Modules : glisser par le titre, redimensionner par le coin bas.</p>`);
}
$('#cmdform').onsubmit = e => {
  e.preventDefault();
  const raw = $('#cmd').value.trim(), c = raw.toUpperCase().replace(/[\/\s]/g, '');
  $('#cmd').value = ''; $('#cmd').blur();
  if (!raw) return;
  const nq = raw.match(/^n(?:ews)?\s+(.+)/i);
  if (nq) { NEWSQ = nq[1]; store.set('cat', 'Tout'); page === 'news' ? show('news') : location.hash = 'news'; return; }
  if (c === 'AIDE' || c === 'HELP') return help();
  if (GO[c]) return void (location.hash = GO[c]);
  const sym = ALIAS[c] || (raw.includes(':') ? c : /^[A-Z]{6}$/.test(c) ? 'FX:' + c : c);
  setSymbol(sym);
  if (!document.querySelector('[data-mod^="chart"]')) location.hash = 'graph';
};
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || $('#dlg').open) return;
  if (e.key === '/') { e.preventDefault(); $('#cmd').focus(); }
  else if (/^\d$/.test(e.key)) location.hash = Object.keys(PAGES)[(+e.key + 9) % 10];
});

/* ---- horloges, séances, état des données ---- */
function tick() {
  const t = (tz) => new Date().toLocaleTimeString('fr-FR', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  $('#clock').innerHTML = `PAR <b>${t('Europe/Paris')}</b> · LDN <b>${t('Europe/London')}</b> · NY <b>${t('America/New_York')}</b> · TKY <b>${t('Asia/Tokyo')}</b>`;
  $('#sessions').innerHTML = ['Sydney', 'Tokyo', 'Hong Kong', 'Francfort', 'Londres', 'New York'].map(n => { const e = EXCHANGES.find(x => x[0] === n), o = isOpen(e); return `<div class="${o ? 'open' : ''}">${n} · ${o ? 'OUVERT' : 'fermé'}</div>`; }).join('');
}
tick(); setInterval(tick, 20000);

let STATUS = null;
async function status() {
  try {
    STATUS = await data('status');
    const s = Object.values(STATUS.sources), ok = s.filter(x => x.ok).length;
    $('#status').innerHTML = `<span class="${ok === s.length ? 'up' : 'or'}">●</span> ${ok}/${s.length} sources · il y a ${ago(STATUS.run)}`;
  } catch { $('#status').innerHTML = '<span class="down">●</span> collecte jamais lancée'; }
}
status(); setInterval(status, 120000);
$('#status').onclick = () => dialog('<h3>État des sources</h3><table>' + (STATUS ? Object.entries(STATUS.sources).map(([k, v]) => `<tr><td>${k}</td><td class="${v.ok ? 'up' : 'down'}">${v.ok ? 'OK' : 'échec'}</td><td class="dim" style="white-space:normal">${v.updated ? 'données de il y a ' + ago(v.updated) : 'aucune donnée'}${v.error ? ' · ' + esc(v.error) : ''}</td></tr>`).join('') : '<tr><td>Aucune collecte pour le moment.</td></tr>') + '</table><br>');

tradingview($('#tape'), 'ticker-tape', { displayMode: 'adaptive', symbols: [['FX:EURUSD', 'EUR/USD'], ['FX:GBPUSD', 'GBP/USD'], ['FX:USDJPY', 'USD/JPY'], ['OANDA:XAUUSD', 'Or'], ['TVC:UKOIL', 'Brent'], ['FOREXCOM:SPXUSD', 'S&P 500'], ['FOREXCOM:NSXUSD', 'Nasdaq'], ['FOREXCOM:GRXEUR', 'DAX'], ['BINANCE:BTCUSDT', 'BTC']].map(([proName, title]) => ({ proName, title })) });
show(location.hash.slice(1));
