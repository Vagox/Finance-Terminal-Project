/* Chaque module : {title, w, h, every (s), render(el, ctx)} ; ctx.age(ts) affiche la fraîcheur */
const MODULES = {};
const mod = (id, title, w, h, render, extra = {}) => MODULES[id] = { title, w, h, render, ...extra };

/* symbole actif partagé entre graphiques */
let SYMBOL = store.get('symbol', 'FX:EURUSD');
const TV_MAP = {
  '^GSPC': 'FOREXCOM:SPXUSD', '^NDX': 'FOREXCOM:NSXUSD', '^DJI': 'FOREXCOM:DJI', '^RUT': 'AMEX:IWM', '^FCHI': 'FOREXCOM:FRA40',
  '^GDAXI': 'FOREXCOM:GRXEUR', '^FTSE': 'FOREXCOM:UKXGBP', '^STOXX50E': 'FOREXCOM:EU50', '^N225': 'FOREXCOM:JP225', '^HSI': 'FOREXCOM:HKXHKD',
  '000001.SS': 'SSE:000001', '^VIX': 'CAPITALCOM:VIX', 'DX-Y.NYB': 'CAPITALCOM:DXY', 'EURUSD=X': 'FX:EURUSD', 'GBPUSD=X': 'FX:GBPUSD',
  'JPY=X': 'FX:USDJPY', 'CHF=X': 'FX:USDCHF', 'AUDUSD=X': 'FX:AUDUSD', 'CAD=X': 'FX:USDCAD', 'NZDUSD=X': 'FX:NZDUSD', 'EURGBP=X': 'FX:EURGBP',
  'EURJPY=X': 'FX:EURJPY', 'GBPJPY=X': 'FX:GBPJPY', 'CNY=X': 'FX_IDC:USDCNY', 'MXN=X': 'FX:USDMXN', 'TRY=X': 'FX:USDTRY',
  'GC=F': 'OANDA:XAUUSD', 'SI=F': 'OANDA:XAGUSD', 'PL=F': 'OANDA:XPTUSD', 'HG=F': 'CAPITALCOM:COPPER', 'BZ=F': 'TVC:UKOIL', 'CL=F': 'TVC:USOIL',
  'NG=F': 'CAPITALCOM:NATURALGAS', 'ZW=F': 'OANDA:WHEATUSD', 'ZC=F': 'OANDA:CORNUSD', 'ZS=F': 'OANDA:SOYBNUSD', '^TNX': 'TVC:US10Y', '^TYX': 'TVC:US30Y'
};
const tvOf = sym => TV_MAP[sym] || (/^[A-Z]+$/.test(sym) ? sym : null);
function setSymbol(s) {
  SYMBOL = s; store.set('symbol', s);
  document.querySelectorAll('[data-linked]').forEach(el => el.dispatchEvent(new Event('symbol')));
}
function linked(el, draw) { el.dataset.linked = 1; el.addEventListener('symbol', draw); draw(); }

/* ================= graphiques ================= */
const chartCfg = (symbol, interval, extra = {}) => ({ autosize: true, symbol, interval, timezone: 'Europe/Paris', style: '1', allow_symbol_change: true, backgroundColor: '#0d0e10', gridColor: 'rgba(255,255,255,0.04)', ...extra });
mod('chart', 'Graphique (symbole actif)', 8, 9, el => linked(el, () => tradingview(el, 'advanced-chart', chartCfg(SYMBOL, '60'))));
mod('chartD', 'Graphique journalier', 6, 8, el => linked(el, () => tradingview(el, 'advanced-chart', chartCfg(SYMBOL, 'D'))));
mod('chartM15', 'Graphique 15 min', 6, 8, el => linked(el, () => tradingview(el, 'advanced-chart', chartCfg(SYMBOL, '15'))));
mod('chartH4', 'Graphique 4 h', 6, 8, el => linked(el, () => tradingview(el, 'advanced-chart', chartCfg(SYMBOL, '240'))));
mod('technicals', 'Analyse technique', 4, 8, el => linked(el, () => tradingview(el, 'technical-analysis', { symbol: SYMBOL, interval: '1h', showIntervalTabs: true })));
mod('heatmap', 'Heatmap S&P 500', 8, 8, el => tradingview(el, 'stock-heatmap', { dataSource: 'SPX500', grouping: 'sector', blockSize: 'market_cap_basic', blockColor: 'change', hasTopBar: true }));
mod('fxcross', 'Cross de devises', 6, 7, el => tradingview(el, 'forex-cross-rates', { currencies: ['EUR', 'USD', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD'] }));
mod('screener', 'Screener forex', 12, 8, el => tradingview(el, 'screener', { defaultColumn: 'overview', defaultScreen: 'general', market: 'forex', showToolbar: true }));
mod('tvcal', 'Calendrier avec chiffres publiés', 6, 9, el => tradingview(el, 'events', { importanceFilter: '0,1', countryFilter: 'us,eu,gb,jp,ch,ca,au,nz,cn,fr,de' }));
mod('tvnews', 'Flux marché temps réel', 4, 9, el => tradingview(el, 'timeline', { feedMode: 'all_symbols', displayMode: 'regular' }));

/* ================= cotations ================= */
const noData = (el, what) => el.innerHTML = `<div class="empty">Pas encore de données « ${what} ». Sur GitHub, lance l'action « Collecte et publication » puis recharge la page.</div>`;
async function quoteTable(el, ctx, groups) {
  const q = await data('quotes'); ctx.age(q.updated);
  const rows = groups.flatMap(g => [`<tr class="grp"><td colspan="8">${g}</td></tr>`, ...q.data.filter(r => r.group === g).map(r =>
    `<tr class="click" data-s="${esc(r.sym)}"><td>${esc(r.name)}</td><td>${fmt(r.last)}</td><td>${sign(r.d1)}</td><td>${sign(r.w1)}</td><td>${sign(r.m1)}</td><td>${sign(r.ytd)}</td><td>${fmt(r.atr, 2)}%</td><td>${spark(r.closes.slice(-60))}</td></tr>`)]);
  el.innerHTML = `<table><thead><tr><th>Actif</th><th>Dernier</th><th>Jour</th><th>1 sem.</th><th>1 mois</th><th>Année</th><th title="Amplitude moyenne sur 14 jours">ATR</th><th>60 j</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  el.onclick = e => { const s = e.target.closest('tr[data-s]')?.dataset.s; if (s && tvOf(s)) { setSymbol(tvOf(s)); if (!document.querySelector('[data-linked]')) location.hash = 'graph'; } };
}
const qmod = (id, title, groups, w = 6, h = 9) => mod(id, title, w, h, (el, ctx) => quoteTable(el, ctx, groups), { every: 300, source: 'cotations' });
qmod('watch', 'Vue marché', ['Forex', 'Indices', 'Matières premières'], 4, 9);
qmod('q_idx', 'Indices mondiaux', ['Indices']);
qmod('q_fx', 'Devises', ['Forex']);
qmod('q_com', 'Matières premières', ['Matières premières']);
qmod('q_bond', 'Obligations & secteurs', ['Obligations & crédit', 'Secteurs US']);

mod('movers', 'Plus gros mouvements du jour', 4, 6, async (el, ctx) => {
  const q = await data('quotes'); ctx.age(q.updated);
  const score = r => r.atr ? Math.abs(r.d1) / r.atr : 0;
  el.innerHTML = '<table><tr><th>Actif</th><th>Jour</th><th title="Mouvement du jour divisé par l\'ATR">× ATR</th></tr>' +
    [...q.data].sort((a, b) => score(b) - score(a)).slice(0, 12).map(r => `<tr><td>${esc(r.name)}</td><td>${sign(r.d1)}</td><td class="${score(r) > 1.5 ? 'or' : ''}">${fmt(score(r), 1)}</td></tr>`).join('') + '</table>';
}, { every: 300, source: 'cotations' });

mod('strength', 'Force des devises', 4, 7, async (el, ctx) => {
  const q = await data('quotes'); ctx.age(q.updated);
  const pairs = { 'EURUSD=X': ['EUR', 1], 'GBPUSD=X': ['GBP', 1], 'JPY=X': ['JPY', -1], 'CHF=X': ['CHF', -1], 'AUDUSD=X': ['AUD', 1], 'CAD=X': ['CAD', -1], 'NZDUSD=X': ['NZD', 1] };
  let period = store.get('strength', 'd1');
  const draw = () => {
    const v = { USD: 0 };
    q.data.forEach(r => { if (pairs[r.sym] && r[period] != null) v[pairs[r.sym][0]] = r[period] * pairs[r.sym][1]; });
    const mean = d3.mean(Object.values(v));
    const list = Object.entries(v).map(([k, x]) => [k, x - mean]).sort((a, b) => b[1] - a[1]);
    const max = d3.max(list, d => Math.abs(d[1])) || 1;
    el.innerHTML = `<div class="bar">${[['d1', 'Jour'], ['w1', 'Semaine'], ['m1', 'Mois'], ['ytd', 'Année']].map(([k, n]) => `<button data-p="${k}" class="${k === period ? 'on' : ''}">${n}</button>`).join('')}</div>` +
      '<table>' + list.map(([k, x]) => `<tr><td style="width:40px">${k}</td><td><div style="position:relative;height:11px"><div style="position:absolute;height:100%;${x >= 0 ? 'left:50%' : 'right:50%'};width:${Math.abs(x) / max * 50}%;background:var(--${x >= 0 ? 'up' : 'down'})"></div></div></td><td style="width:70px">${sign(x)}</td></tr>`).join('') + '</table>';
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { period = b.dataset.p; store.set('strength', period); draw(); });
  };
  draw();
}, { every: 300, source: 'cotations' });

mod('corr', 'Matrice de corrélation', 8, 9, async (el, ctx) => {
  const q = await data('quotes'); ctx.age(q.updated);
  const def = ['DX-Y.NYB', 'EURUSD=X', 'JPY=X', 'GC=F', 'BZ=F', 'HG=F', '^GSPC', '^NDX', '^GDAXI', '^TNX', '^VIX'];
  let n = store.get('corrN', 60);
  const ret = r => { const m = new Map(); for (let i = 1; i < r.closes.length; i++) m.set(r.dates[i], Math.log(r.closes[i] / r.closes[i - 1])); return m; };
  const draw = () => {
    const sel = def.map(s => q.data.find(r => r.sym === s)).filter(Boolean), R = sel.map(ret);
    const corr = (a, b) => {
      const k = [...a.keys()].filter(d => b.has(d)).slice(-n); if (k.length < 10) return null;
      const x = k.map(d => a.get(d)), y = k.map(d => b.get(d)), mx = d3.mean(x), my = d3.mean(y);
      let s = 0, sx = 0, sy = 0; x.forEach((v, i) => { s += (v - mx) * (y[i] - my); sx += (v - mx) ** 2; sy += (y[i] - my) ** 2; });
      return s / Math.sqrt(sx * sy);
    };
    el.innerHTML = `<div class="bar">${[20, 60, 120].map(v => `<button data-n="${v}" class="${v === n ? 'on' : ''}">${v} jours</button>`).join('')}</div><table><tr><th></th>${sel.map(r => `<th>${esc(r.name)}</th>`).join('')}</tr>` +
      sel.map((r, i) => `<tr><td>${esc(r.name)}</td>` + sel.map((_, j) => { const c = corr(R[i], R[j]); return c == null ? '<td>—</td>' : `<td style="background:rgba(${c > 0 ? '224,130,47' : '120,125,140'},${Math.abs(c) * .6})">${fmt(c, 2)}</td>`; }).join('') + '</tr>').join('') + '</table>';
    el.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { n = +b.dataset.n; store.set('corrN', n); draw(); });
  };
  draw();
}, { every: 900, source: 'cotations' });

/* ================= taux & banques centrales ================= */
mod('policy', 'Taux directeurs mondiaux', 5, 10, async (el, ctx) => {
  const r = await data('rates'); ctx.age(r.updated);
  el.innerHTML = '<table><tr><th>Banque</th><th>Taux</th><th>Dernier mouvement</th><th>Date</th><th>Sur 1 an</th></tr>' +
    [...r.data].sort((a, b) => (['US', 'XM', 'GB', 'JP', 'CH', 'CA', 'AU', 'NZ'].indexOf(a.code) + 1 || 99) - (['US', 'XM', 'GB', 'JP', 'CH', 'CA', 'AU', 'NZ'].indexOf(b.code) + 1 || 99) || b.rate - a.rate)
      .map(x => `<tr class="click" data-c="${x.code}"><td>${esc(x.name)}</td><td class="or">${fmt(x.rate, 2)}%</td><td>${sign(x.lastMove == null ? null : x.lastMove * 100, 0, ' pb')}</td><td>${dfr(x.lastDate)}</td><td>${sign(x.y1 == null ? null : x.y1 * 100, 0, ' pb')}</td></tr>`).join('') + '</table>';
  el.onclick = e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c) { store.set('bank', c); document.dispatchEvent(new CustomEvent('bank')); } };
}, { every: 900, source: 'BRI' });

mod('policyHist', 'Historique des taux (clic sur une banque)', 7, 5, async (el, ctx) => {
  const r = await data('rates'); ctx.age(r.updated);
  const draw = () => {
    const sel = store.get('bank', 'US');
    const codes = [...new Set([sel, 'US', 'XM', 'GB'])].slice(0, 4);
    lineChart(el, codes.map(c => r.data.find(x => x.code === c)).filter(Boolean).map(x => ({ name: x.name, values: x.hist.map(([m, v]) => [m + '-01', v]) })), { unit: '%' });
  };
  el._redraw = draw; draw();
  el._bank && document.removeEventListener('bank', el._bank);
  document.addEventListener('bank', el._bank = () => el.isConnected && draw());
}, { every: 900, resize: true });

mod('carry', 'Différentiels de taux (carry)', 6, 7, async (el, ctx) => {
  const r = await data('rates'); ctx.age(r.updated);
  const map = { USD: 'US', EUR: 'XM', GBP: 'GB', JPY: 'JP', CHF: 'CH', CAD: 'CA', AUD: 'AU', NZD: 'NZ' };
  const cur = Object.keys(map).filter(c => r.data.some(x => x.code === map[c])), rate = c => r.data.find(x => x.code === map[c]).rate;
  el.innerHTML = '<table><tr><th title="achetée ↓ / vendue →">Achat \\ Vente</th>' + cur.map(c => `<th>${c}</th>`).join('') + '</tr>' +
    cur.map(a => `<tr><td>${a}</td>` + cur.map(b => { if (a === b) return '<td class="dim">·</td>'; const d = rate(a) - rate(b); return `<td style="background:rgba(${d > 0 ? '63,201,138' : '240,96,93'},${Math.min(Math.abs(d) / 5, .45)})">${d > 0 ? '+' : ''}${fmt(d, 2)}</td>`; }).join('') + '</tr>').join('') + '</table>';
}, { every: 900, source: 'BRI' });

function curveModule(key) {
  return async (el, ctx) => {
    const c = await data('curves'); ctx.age(c.updated);
    const k = c.data[key]; if (!k) return noData(el, 'courbe');
    el._redraw = () => lineChart(el, [['now', 'Au ' + dfr(k.now.date)], ['m1', 'Il y a 1 mois'], ['y1', 'Il y a 1 an']].filter(([p]) => k[p])
      .map(([p, name]) => ({ name, values: k.labels.map((l, i) => [l, k[p].values[i]]) })), { category: true, unit: '%' });
    el._redraw();
  };
}
mod('curveUS', 'Courbe des taux US', 6, 6, curveModule('us'), { every: 900, resize: true });
mod('curveEU', 'Courbe zone euro (AAA, BCE)', 6, 6, curveModule('eu'), { every: 900, resize: true });
mod('spread', 'Inversion de courbe US', 6, 6, async (el, ctx) => {
  const c = await data('curves'); ctx.age(c.updated);
  if (!c.data.us2s10s) return noData(el, 'courbe US');
  el._redraw = () => lineChart(el, [{ name: '10A − 2A', values: c.data.us2s10s }, { name: '10A − 3M', values: c.data.us3m10y }], { zero: true });
  el._redraw();
}, { every: 900, resize: true });

/* ================= macro ================= */
mod('macro', 'Tableau de bord macro (clic = historique)', 7, 9, async (el, ctx) => {
  const m = await data('macro'); ctx.age(m.updated);
  el.innerHTML = '<div class="cards">' + m.data.map(s => `<div class="card click" data-id="${s.id}" style="cursor:pointer"><small>${esc(s.name)}</small><span class="big">${fmt(s.last, Math.abs(s.last) > 1000 ? 0 : 2)}${s.unit}</span> <span class="dim">${s.last >= s.prev ? '▲' : '▼'} ${fmt(s.prev, Math.abs(s.prev) > 1000 ? 0 : 2)}</span><br>${spark(s.hist.map(p => p[1]).slice(-40), 150, 22)}<small>${dfr(s.date)}</small></div>`).join('') + '</div>';
  el.onclick = e => { const id = e.target.closest('[data-id]')?.dataset.id; if (id) { store.set('serie', id); document.dispatchEvent(new CustomEvent('serie')); } };
}, { every: 900, source: 'FRED' });

mod('macroHist', 'Historique de la série', 5, 6, async (el, ctx) => {
  const m = await data('macro'); ctx.age(m.updated);
  const draw = () => {
    const s = m.data.find(x => x.id === store.get('serie', 'CPIAUCSL')) || m.data[0];
    lineChart(el, [{ name: s.name, values: s.hist }], { unit: s.unit === '%' ? '%' : '' });
    el.insertAdjacentHTML('afterbegin', `<div class="legend or">${esc(s.name)}</div>`);
  };
  el._redraw = draw; draw();
  el._serie && document.removeEventListener('serie', el._serie);
  document.addEventListener('serie', el._serie = () => el.isConnected && draw());
}, { every: 900, resize: true });

const WB = {
  'NY.GDP.MKTP.KD.ZG': ['Croissance du PIB', '%'], 'FP.CPI.TOTL.ZG': ['Inflation', '%'], 'SL.UEM.TOTL.ZS': ['Chômage', '%'],
  'GC.DOD.TOTL.GD.ZS': ['Dette publique centrale / PIB', '%'], 'BN.CAB.XOKA.GD.ZS': ['Balance courante / PIB', '%'],
  'NY.GDP.MKTP.CD': ['PIB (milliards $)', ''], 'FI.RES.TOTL.CD': ['Réserves de change (milliards $)', '']
};
async function worldBank(ind) {
  const j = await fetchJSON(`https://api.worldbank.org/v2/country/all/indicator/${ind}?format=json&mrnev=1&per_page=400`, 86400);
  const big = ind.endsWith('.CD');
  return new Map((j[1] || []).filter(r => r.value != null).map(r => [r.countryiso3code, { v: big ? r.value / 1e9 : r.value, year: r.date }]));
}
const G = ['USA', 'CHN', 'DEU', 'JPN', 'IND', 'GBR', 'FRA', 'ITA', 'BRA', 'CAN', 'RUS', 'KOR', 'AUS', 'ESP', 'MEX', 'IDN', 'NLD', 'SAU', 'TUR', 'CHE', 'POL', 'ARG', 'ZAF'];
const nameA3 = a3 => Object.values(ISO).find(v => v[1] === a3)?.[2] || a3;
mod('countries', 'Comparateur de pays (Banque mondiale)', 5, 8, async el => {
  let ind = store.get('wb', 'NY.GDP.MKTP.KD.ZG');
  const draw = async () => {
    const m = await worldBank(ind);
    el.innerHTML = `<div class="bar"><select>${Object.entries(WB).map(([k, v]) => `<option value="${k}" ${k === ind ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div><table><tr><th>Pays</th><th>Valeur</th><th>Année</th></tr>` +
      G.filter(c => m.has(c)).sort((a, b) => m.get(b).v - m.get(a).v).map(c => `<tr><td>${esc(nameA3(c))}</td><td>${fmt(m.get(c).v, 1)}${WB[ind][1]}</td><td class="dim">${m.get(c).year}</td></tr>`).join('') + '</table>';
    $('select', el).onchange = e => { ind = e.target.value; store.set('wb', ind); draw().catch(() => noData(el, 'Banque mondiale')); };
  };
  await draw();
});

mod('calendar', 'Calendrier économique de la semaine', 6, 9, async (el, ctx) => {
  const c = await data('calendar'); ctx.age(c.updated);
  let imp = store.get('imp', 'Medium'), cur = store.get('cur', '');
  const draw = () => {
    const rank = { High: 3, Medium: 2, Low: 1 };
    const list = c.data.filter(e => (rank[e.impact] || 0) >= (rank[imp] || 0) && (!cur || e.country === cur)).sort((a, b) => new Date(a.date) - new Date(b.date));
    const next = list.findIndex(e => new Date(e.date) > Date.now());
    el.innerHTML = `<div class="bar">${[['High', 'Fort'], ['Medium', 'Moyen +'], ['', 'Tout']].map(([k, n]) => `<button data-i="${k}" class="${k === imp ? 'on' : ''}">${n}</button>`).join('')}<select><option value="">Toutes devises</option>${['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'CAD', 'AUD', 'NZD', 'CNY'].map(x => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('')}</select></div>` +
      '<table><tr><th>Quand</th><th>Dev.</th><th></th><th style="text-align:left">Événement</th><th>Prévu</th><th>Préc.</th></tr>' +
      list.map((e, i) => { const d = new Date(e.date); return `<tr class="${d < Date.now() ? 'past' : i === next ? 'next' : ''}"><td>${d.toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(e.country)}</td><td><span class="imp ${esc(e.impact)}"></span></td><td style="text-align:left;white-space:normal">${esc(e.title)}</td><td>${esc(e.forecast)}</td><td>${esc(e.previous)}</td></tr>`; }).join('') + '</table>';
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { imp = b.dataset.i; store.set('imp', imp); draw(); });
    $('select', el).onchange = e => { cur = e.target.value; store.set('cur', cur); draw(); };
    el.querySelector('.next')?.scrollIntoView && (el.scrollTop = Math.max(0, el.querySelector('.next').offsetTop - 60));
  };
  draw();
}, { every: 600, source: 'ForexFactory' });

/* ================= actualités ================= */
const CATS = ['Tout', 'Marchés', 'Banques centrales', 'Monde', 'Géopolitique', 'Énergie & matières', 'Crypto'];
let NEWSQ = '';
function newsModule(fixed) {
  return async (el, ctx) => {
    const n = await data('news'); ctx.age(n.updated);
    let cat = fixed || store.get('cat', 'Tout');
    const hot = () => store.get('keywords', 'fed, bce, taux, inflation, tarif, opep, ormuz, missile, cpi, fomc').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    el.innerHTML = `<div class="bar">${fixed ? '' : CATS.map(c => `<button data-c="${c}">${c}</button>`).join('')}<input type="search" placeholder="Filtrer…" value="${fixed ? '' : esc(NEWSQ)}">${fixed ? '' : '<button data-kw>Mots-clés</button>'}</div><div class="news"></div>`;
    const box = $('.news', el), input = $('input', el);
    const draw = () => {
      const q = input.value.toLowerCase(), kw = hot();
      el.querySelectorAll('[data-c]').forEach(b => b.classList.toggle('on', b.dataset.c === cat));
      box.innerHTML = n.data.items.filter(i => (cat === 'Tout' || i.c === cat) && (!q || (i.t + i.s).toLowerCase().includes(q))).slice(0, 200)
        .map(i => `<a href="${esc(i.u)}" target="_blank" rel="noopener noreferrer" class="${kw.some(k => new RegExp('(^|[^\\p{L}])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'iu').test(i.t)) ? 'hot' : ''}"><time>${ago(i.d)}</time><em>${esc(i.s)}</em><span>${esc(i.t)}</span></a>`).join('') || '<div class="empty">Aucun titre.</div>';
    };
    input.oninput = () => { if (!fixed) NEWSQ = input.value; draw(); };
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cat = b.dataset.c; store.set('cat', cat); draw(); });
    $('[data-kw]', el)?.addEventListener('click', () => { const v = prompt('Mots-clés mis en évidence (séparés par des virgules)', hot().join(', ')); if (v != null) { store.set('keywords', v); draw(); } });
    draw();
  };
}
mod('news', 'Actualités', 6, 9, newsModule(), { every: 300, source: 'RSS' });
mod('newsCB', 'Banques centrales : communiqués', 6, 7, newsModule('Banques centrales'), { every: 600 });
mod('newsGeo', 'Géopolitique', 4, 8, newsModule('Géopolitique'), { every: 300 });
mod('newsWorld', 'Monde', 4, 8, newsModule('Monde'), { every: 300 });
mod('newsEnergy', 'Énergie & matières', 4, 8, newsModule('Énergie & matières'), { every: 300 });

/* ================= positionnement ================= */
mod('cot', 'Positionnement COT (spéculateurs, CFTC)', 8, 8, async (el, ctx) => {
  const c = await data('cot'); ctx.age(c.updated);
  el.innerHTML = '<table><tr><th>Contrat</th><th>Longs</th><th>Shorts</th><th>Net</th><th>Var. semaine</th><th title="0 = plus vendeur sur 1 an, 100 = plus acheteur">Indice 1 an</th><th>Tendance</th><th>Rapport</th></tr>' +
    [...c.data].sort((a, b) => b.idx - a.idx).map(r => `<tr><td>${esc(r.name)}</td><td>${fmt(r.long, 0)}</td><td>${fmt(r.short, 0)}</td><td class="${r.net >= 0 ? 'up' : 'down'}">${fmt(r.net, 0)}</td><td>${sign(r.chg, 0, '')}</td><td class="${r.idx >= 90 || r.idx <= 10 ? 'or' : ''}">${r.idx}</td><td>${spark(r.hist.map(h => h[1]))}</td><td class="dim">${dfr(r.date)}</td></tr>`).join('') + '</table>';
}, { every: 3600, source: 'CFTC' });

/* ================= crypto ================= */
mod('crypto', 'Crypto en direct (Binance)', 6, 8, async el => {
  const syms = ['BTC', 'ETH', 'SOL', 'XRP', 'BNB', 'DOGE', 'ADA', 'AVAX', 'LINK', 'LTC'].map(s => s + 'USDT');
  const list = await fetchJSON('https://data-api.binance.vision/api/v3/ticker/24hr?symbols=' + encodeURIComponent(JSON.stringify(syms)), 10);
  el.innerHTML = '<table><tr><th>Paire</th><th>Prix $</th><th>24 h</th><th>Haut</th><th>Bas</th><th>Volume M$</th></tr>' +
    list.sort((a, b) => b.quoteVolume - a.quoteVolume).map(t => `<tr class="click" data-s="${t.symbol}"><td>${t.symbol.replace('USDT', '')}</td><td>${fmt(+t.lastPrice)}</td><td>${sign(+t.priceChangePercent)}</td><td>${fmt(+t.highPrice)}</td><td>${fmt(+t.lowPrice)}</td><td>${fmt(t.quoteVolume / 1e6, 0)}</td></tr>`).join('') + '</table>';
  el.onclick = e => { const s = e.target.closest('[data-s]')?.dataset.s; if (s) setSymbol('BINANCE:' + s); };
}, { every: 15 });

mod('feargreed', 'Peur & avidité crypto', 3, 6, async el => {
  const f = await fetchJSON('https://api.alternative.me/fng/?limit=90', 3600);
  const d = f.data, v = +d[0].value;
  el.innerHTML = `<div class="pad"><span class="big" style="font-size:38px;color:hsl(${v * 1.2},60%,55%)">${v}</span> <span class="dim">${esc(d[0].value_classification)}</span><br>${spark(d.map(x => +x.value).reverse(), 200, 60)}<br><span class="dim">Hier ${d[1].value} · 7 j ${d[7].value} · 30 j ${d[30].value}</span></div>`;
}, { every: 3600 });

/* ================= monde : événements naturels ================= */
mod('quakes', 'Séismes ≥ 4,5 (USGS)', 4, 7, async el => {
  const q = await fetchJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', 300);
  el.innerHTML = '<table><tr><th>Lieu</th><th>Mag.</th><th>Il y a</th></tr>' + q.features.slice(0, 60).map(f => `<tr><td style="white-space:normal">${esc(f.properties.place)}</td><td class="${f.properties.mag >= 6 ? 'down' : ''}">${fmt(f.properties.mag, 1)}</td><td>${ago(f.properties.time / 1000)}</td></tr>`).join('') + '</table>';
}, { every: 600 });
mod('eonet', 'Catastrophes en cours (NASA)', 4, 7, async el => {
  const j = await fetchJSON('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=80', 900);
  el.innerHTML = '<table><tr><th>Événement</th><th>Type</th></tr>' + j.events.map(e => `<tr><td style="white-space:normal">${esc(e.title)}</td><td class="dim">${esc(e.categories[0]?.title)}</td></tr>`).join('') + '</table>';
}, { every: 900 });

/* ================= outils ================= */
mod('risk', 'Taille de position', 4, 7, el => {
  const s = store.get('risk', { cap: 10000, pct: 1, entry: 1.1, stop: 1.095, target: 1.11, val: 100000, fx: 1 });
  const f = (k, label) => `<label>${label}<input type="number" step="any" name="${k}" value="${s[k]}"></label>`;
  el.innerHTML = `<form class="form">${f('cap', 'Capital')}${f('pct', 'Risque (%)')}${f('entry', 'Entrée')}${f('stop', 'Stop')}${f('target', 'Objectif')}${f('val', 'Valeur d\'1 point pour 1 lot')}${f('fx', 'Conversion vers devise du compte')}<output></output></form>`;
  const form = $('form', el), out = $('output', el);
  const calc = () => {
    const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, parseFloat(x)])); store.set('risk', v);
    const dist = Math.abs(v.entry - v.stop), money = v.cap * v.pct / 100, lots = money / (dist * v.val * v.fx), rr = Math.abs(v.target - v.entry) / dist;
    out.innerHTML = isFinite(lots) ? `Risque : <b class="down">${fmt(money, 2)}</b><br>Taille : <b class="or big">${fmt(Math.floor(lots * 100) / 100, 2)} lots</b><br>Gain visé : <b class="up">${fmt(money * rr, 2)}</b> · R/R ${fmt(rr, 2)}<br>Seuil de réussite : ${fmt(100 / (1 + rr), 1)} %<br><span class="dim">EUR/USD : 1 lot = 100000 ; XAU/USD : 100. Conversion = 1 devise cotée en devise du compte.</span>` : 'Entrée et stop doivent différer.';
  };
  form.oninput = calc; form.onsubmit = e => e.preventDefault(); calc();
});

mod('expect', 'Espérance de ta stratégie', 4, 6, el => {
  const s = store.get('exp', { win: 45, r: 2, risk: 1, n: 100 });
  const f = (k, label) => `<label>${label}<input type="number" step="any" name="${k}" value="${s[k]}"></label>`;
  el.innerHTML = `<form class="form">${f('win', 'Taux de réussite (%)')}${f('r', 'Gain moyen (en R)')}${f('risk', 'Risque par trade (%)')}${f('n', 'Nombre de trades')}<output></output></form>`;
  const form = $('form', el), calc = () => {
    const v = Object.fromEntries([...new FormData(form)].map(([k, x]) => [k, parseFloat(x) || 0])); store.set('exp', v);
    const p = v.win / 100, e = p * v.r - (1 - p), kelly = v.r ? p - (1 - p) / v.r : 0;
    const streak = p > 0 && p < 1 && v.n > 1 ? Math.round(Math.log(v.n) / -Math.log(1 - p)) : 0;
    $('output', el).innerHTML = `Espérance : <b class="${e > 0 ? 'up' : 'down'}">${fmt(e, 2)} R</b> par trade<br>Sur ${v.n} trades : ${fmt(e * v.n, 1)} R<br>Kelly : ${fmt(kelly * 100, 1)} %<br>Série perdante probable : ${streak} d'affilée (≈ −${fmt((1 - (1 - v.risk / 100) ** streak) * 100, 1)} %)`;
  };
  form.oninput = calc; form.onsubmit = e => e.preventDefault(); calc();
});

mod('notes', 'Plan de trading & notes', 4, 7, el => {
  el.innerHTML = '<textarea class="notes" placeholder="Biais du jour, niveaux, règles… (enregistré dans ce navigateur uniquement)"></textarea>';
  const t = $('textarea', el); t.value = store.get('notes', ''); t.oninput = () => store.set('notes', t.value);
});
