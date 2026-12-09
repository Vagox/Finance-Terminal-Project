/* Utilitaires, accès aux données, graphiques */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('term.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('term.' + k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem('term.' + k); } catch { } }
};
const fmt = (v, d) => v == null || isNaN(v) ? '—' : Number(v).toLocaleString('fr-FR', {
  minimumFractionDigits: d ?? (Math.abs(v) >= 100 ? 2 : Math.abs(v) >= 10 ? 3 : 4),
  maximumFractionDigits: d ?? (Math.abs(v) >= 100 ? 2 : Math.abs(v) >= 10 ? 3 : 4)
});
const sign = (v, d = 2, suf = '%') => v == null ? '<span class="dim">—</span>' :
  `<span class="${v > 0 ? 'up' : v < 0 ? 'down' : 'dim'}">${v > 0 ? '+' : ''}${fmt(v, d)}${suf}</span>`;
const ago = ts => { if (!ts) return ''; const m = Math.max(0, Math.round((Date.now() / 1000 - ts) / 60)); return m < 60 ? m + ' min' : m < 2880 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' j'; };
const dfr = d => d ? d.split('-').reverse().join('/') : '—';

/* ---- données : fichiers produits par le collecteur + API publiques ---- */
const cache = new Map();
function fetchJSON(url, ttl = 60) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < ttl * 1000) return hit.p;
  const p = fetch(url, url.startsWith('data/') ? { cache: 'no-cache' } : undefined)
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  cache.set(url, { at: Date.now(), p });
  p.catch(() => cache.delete(url));
  return p;
}
const data = name => fetchJSON(`data/${name}.json`);

/* ---- graphiques SVG ---- */
function spark(values, w = 70, h = 18) {
  if (!values || values.length < 2) return '';
  const lo = Math.min(...values), hi = Math.max(...values), r = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1) * w).toFixed(1)},${(h - 1 - (v - lo) / r * (h - 2)).toFixed(1)}`).join(' ');
  return `<svg width="${w}" height="${h}" aria-hidden="true"><polyline fill="none" stroke="${values.at(-1) >= values[0] ? '#3fc98a' : '#f0605d'}" points="${pts}"/></svg>`;
}
const COLORS = ['#e0822f', '#e8e5df', '#74777e', '#b9a23d'];
/* series: [{name, values:[[x,y]]}] ; x = date ISO ou libellé (catégoriel) */
function lineChart(el, series, { category = false, zero = false, unit = '' } = {}) {
  el.innerHTML = '';
  const w = Math.max(el.clientWidth, 200), h = Math.max(el.clientHeight - (series.length > 1 ? 18 : 0), 90);
  if (series.length > 1) el.insertAdjacentHTML('beforeend', '<div class="legend">' + series.map((s, i) => `<span><i style="background:${COLORS[i]}"></i>${esc(s.name)}</span>`).join('') + '</div>');
  const svg = d3.select(el).append('svg').attr('width', w).attr('height', h);
  const m = { l: 46, r: 10, t: 8, b: 20 };
  const all = series.flatMap(s => s.values).filter(p => p[1] != null);
  if (!all.length) return;
  const x = category ? d3.scalePoint(series[0].values.map(p => p[0]), [m.l, w - m.r])
    : d3.scaleTime(d3.extent(all, p => new Date(p[0])), [m.l, w - m.r]);
  let [lo, hi] = d3.extent(all, p => p[1]);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const pad = (hi - lo) * .08 || .5;
  const y = d3.scaleLinear([lo - pad, hi + pad], [h - m.b, m.t]);
  const ax = g => { g.select('.domain').remove(); g.selectAll('line').attr('stroke', '#1d1f23'); };
  svg.append('g').attr('transform', `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(w - m.l - m.r)).tickFormat(v => d3.format('~s')(v).replace('−', '-') + unit)).call(ax);
  const xa = d3.axisBottom(x).tickSize(0).tickPadding(6);
  if (!category) xa.ticks(Math.max(2, w / 80 | 0)).tickFormat(d => d.getMonth() === 0 ? d.getFullYear() : d.toLocaleDateString('fr-FR', { month: 'short' }));
  svg.append('g').attr('transform', `translate(0,${h - m.b})`).call(xa).call(ax);
  if (zero) svg.append('line').attr('x1', m.l).attr('x2', w - m.r).attr('y1', y(0)).attr('y2', y(0)).attr('stroke', '#5a5c62').attr('stroke-dasharray', '3 3');
  series.forEach((s, i) => {
    svg.append('path').attr('fill', 'none').attr('stroke', COLORS[i]).attr('stroke-width', i ? 1.2 : 1.8)
      .attr('d', d3.line().defined(p => p[1] != null).x(p => x(category ? p[0] : new Date(p[0]))).y(p => y(p[1]))(s.values));
  });
  const read = svg.append('text').attr('x', w - m.r).attr('y', m.t + 8).attr('text-anchor', 'end').style('fill', '#e8e5df');
  const cur = svg.append('line').attr('y1', m.t).attr('y2', h - m.b).attr('stroke', '#e0822f').attr('opacity', 0);
  svg.on('pointermove', ev => {
    const [px] = d3.pointer(ev), s = series[0].values;
    const i = d3.minIndex(s, p => Math.abs(x(category ? p[0] : new Date(p[0])) - px)), key = s[i][0];
    cur.attr('opacity', .5).attr('x1', x(category ? key : new Date(key))).attr('x2', x(category ? key : new Date(key)));
    read.text((category ? key : dfr(key)) + '  ' + series.map(se => {
      const p = category ? se.values[i] : se.values[Math.max(0, d3.bisector(q => q[0]).right(se.values, key) - 1)];
      return fmt(p?.[1], 2) + unit;
    }).join(' / '));
  }).on('pointerleave', () => { cur.attr('opacity', 0); read.text(''); });
}

/* ---- widgets TradingView (gratuits, chargés depuis leurs serveurs) ---- */
function tradingview(el, name, config) {
  el.innerHTML = '<div class="tv tradingview-widget-container"><div class="tradingview-widget-container__widget"></div></div>';
  const s = document.createElement('script');
  s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${name}.js`;
  s.async = true;
  s.text = JSON.stringify({ colorTheme: 'dark', theme: 'dark', locale: 'fr', isTransparent: true, width: '100%', height: '100%', ...config });
  s.onerror = () => el.innerHTML = '<div class="empty">Widget TradingView bloqué ou hors ligne (vérifie ton bloqueur de publicités).</div>';
  el.firstChild.appendChild(s);
}
