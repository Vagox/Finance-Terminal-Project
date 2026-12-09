/* Carte / globe mondial avec calques */
const EXCHANGES = [
  ['New York', -74, 40.7, 'America/New_York', 9.5, 16], ['Toronto', -79.4, 43.7, 'America/Toronto', 9.5, 16], ['São Paulo', -46.6, -23.5, 'America/Sao_Paulo', 10, 17],
  ['Londres', -0.1, 51.5, 'Europe/London', 8, 16.5], ['Paris', 2.35, 48.85, 'Europe/Paris', 9, 17.5], ['Francfort', 8.7, 50.1, 'Europe/Berlin', 9, 17.5],
  ['Zurich', 8.5, 47.4, 'Europe/Zurich', 9, 17.5], ['Dubaï', 55.3, 25.2, 'Asia/Dubai', 10, 15], ['Mumbai', 72.9, 19.1, 'Asia/Kolkata', 9.25, 15.5],
  ['Singapour', 103.8, 1.35, 'Asia/Singapore', 9, 17], ['Hong Kong', 114.2, 22.3, 'Asia/Hong_Kong', 9.5, 16], ['Shanghai', 121.5, 31.2, 'Asia/Shanghai', 9.5, 15],
  ['Tokyo', 139.7, 35.7, 'Asia/Tokyo', 9, 15.5], ['Sydney', 151.2, -33.9, 'Australia/Sydney', 10, 16]
];
/* horaires réguliers, jours fériés non pris en compte */
function isOpen([, , , tz, from, to], now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
  const h = +p.hour + +p.minute / 60;
  return !['Sat', 'Sun'].includes(p.weekday) && h >= from && h < to;
}
const CHOKE = [['Détroit d\'Ormuz', 56.4, 26.6], ['Détroit de Malacca', 101, 2.5], ['Canal de Suez', 32.4, 30.6], ['Bab-el-Mandeb', 43.4, 12.6], ['Bosphore', 29, 41.1], ['Canal de Panama', -79.7, 9.1], ['Détroit de Taïwan', 119.5, 24.5], ['Gibraltar', -5.6, 35.95], ['Cap de Bonne-Espérance', 18.5, -34.4]];
/* mots repérés dans les titres pour la « pression médiatique » */
const KEYS = {
  US: 'united states|états-unis|u\\.s\\.|washington|trump', CN: 'china|chine|beijing|pékin', RU: 'russia|russie|kremlin|moscou|moscow', UA: 'ukraine|kyiv|kiev', IR: 'iran|tehran|téhéran', IL: 'israel|israël', PS: 'gaza|west bank|cisjordanie|palestin', LB: 'lebanon|liban', SY: 'syria|syrie', YE: 'yemen|yémen|houthi', SA: 'saudi|saoudi', TW: 'taiwan|taïwan', JP: 'japan|japon', KR: 'south korea|corée du sud', KP: 'north korea|corée du nord|pyongyang', IN: 'india\\b|inde\\b', PK: 'pakistan', AF: 'afghan', FR: 'france\\b|french|français|macron|paris', DE: 'germany|allemagne|german', GB: 'britain|\\buk\\b|royaume-uni|british', IT: 'italy|italie', ES: 'spain|espagne', PL: 'poland|pologne', TR: 'turkey|turquie|türkiye', VE: 'venezuela', BR: 'brazil|brésil', AR: 'argentin', MX: 'mexico|mexique', CA: 'canada|canadian', CU: 'cuba', CO: 'colombia|colombie', SD: 'sudan|soudan', ET: 'ethiopia|éthiopie', CD: 'congo', NG: 'nigeria', ML: '\\bmali\\b', NE: '\\bniger\\b', LY: 'libya|libye', EG: 'egypt|égypte', IQ: 'iraq|irak', QA: 'qatar', AE: '\\buae\\b|émirats|dubai', ZA: 'south africa|afrique du sud', MM: 'myanmar|birmanie', TH: 'thailand|thaïlande', PH: 'philippines', ID: 'indonesia|indonésie', AU: 'australia|australie', VN: 'vietnam', GL: 'greenland|groenland', HU: 'hungary|hongrie', RS: 'serbia|serbie', BY: 'belarus|biélorussie', GE: 'georgia\'s|géorgie', AM: 'armenia|arménie'
};
const LAYERS = [['press', 'Actualité'], ['rate', 'Taux directeurs'], ['infl', 'Inflation'], ['gdp', 'Croissance']];
const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK', 'HR', 'BG'];

mod('map', 'Monde en direct', 8, 12, async (el, ctx) => {
  const geo = topojson.feature(WORLD, WORLD.objects.countries).features;
  const on = store.get('mapOn', { ex: true, choke: true, quake: true, night: true });
  let layer = store.get('mapLayer', 'press'), flat = store.get('mapFlat', false);
  const [news, rates] = await Promise.all([data('news').catch(() => null), data('rates').catch(() => null)]);
  if (news) ctx.age(news.updated);
  let quakes = [];
  el.innerHTML = `<div class="mapwrap"><div class="bar">${LAYERS.map(([k, n]) => `<button data-l="${k}">${n}</button>`).join('')}<span style="width:10px"></span>${[['ex', 'Bourses'], ['choke', 'Passages'], ['quake', 'Séismes'], ['night', 'Jour/nuit']].map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}<button data-flat></button></div><svg></svg></div><div class="tip"></div>`;
  const svg = d3.select(el).select('svg'), tip = $('.tip', el);
  const items = news?.data.items || [];
  const hits = {};
  for (const [a2, re] of Object.entries(KEYS)) { const r = new RegExp(re, 'i'); hits[a2] = items.filter(i => r.test(i.t)); }
  let values = new Map(), unit = '';
  async function loadLayer() {
    values = new Map(); unit = '';
    if (layer === 'press') Object.entries(hits).forEach(([k, v]) => v.length && values.set(k, v.length));
    else if (layer === 'rate' && rates) {
      unit = '%';
      rates.data.forEach(r => r.code === 'XM' ? EURO.forEach(c => values.set(c, r.rate)) : values.set(r.code, r.rate));
    } else if (layer !== 'rate') {
      unit = '%';
      const wb = await worldBank(layer === 'infl' ? 'FP.CPI.TOTL.ZG' : 'NY.GDP.MKTP.KD.ZG').catch(() => new Map());
      for (const [a2, a3] of Object.values(ISO)) if (wb.has(a3)) values.set(a2, wb.get(a3).v);
    }
  }
  const color = v => {
    if (v == null) return '#17181c';
    if (layer === 'gdp') return v < 0 ? d3.interpolateRgb('#3a1d1d', '#a63c3a')(Math.min(-v / 5, 1)) : d3.interpolateRgb('#1d1e22', '#e0822f')(Math.min(v / 7, 1));
    const max = layer === 'press' ? Math.max(8, d3.quantile([...values.values()], .9) || 8) : layer === 'rate' ? 15 : 10;
    return d3.interpolateRgb('#2a1c11', '#e0822f')(Math.sqrt(Math.min(Math.max(v, 0) / max, 1)));
  };
  let rot = store.get('mapRot', [-15, -25]), k = 1, pan = [0, 0];
  const projection = () => {
    const w = svg.node().clientWidth || 600, h = svg.node().clientHeight || 400;
    const p = flat ? d3.geoNaturalEarth1().fitExtent([[6, 6], [w - 6, h - 6]], { type: 'Sphere' }) : d3.geoOrthographic().rotate(rot).fitExtent([[10, 10], [w - 10, h - 10]], { type: 'Sphere' });
    const s = p.scale() * k;
    p.scale(s).translate([w / 2 + (flat ? pan[0] : 0), h / 2 + (flat ? pan[1] : 0)]);
    return p;
  };
  const show = (ev, htmlText) => { tip.innerHTML = htmlText; tip.style.display = 'block'; const x = Math.min(ev.clientX + 12, innerWidth - 270); tip.style.left = x + 'px'; tip.style.top = ev.clientY + 12 + 'px'; };
  const hide = () => tip.style.display = 'none';
  /* la grille déplace les modules avec transform : l'infobulle fixe doit vivre dans body */
  el._tip?.remove(); document.body.appendChild(tip); el._tip = tip;

  const root = svg.append('g');
  const sphere = root.append('path').attr('fill', '#08090b').attr('stroke', '#3a2a1b');
  const grat = root.append('path').attr('fill', 'none').attr('stroke', '#141519');
  const land = root.append('g').selectAll('path').data(geo).join('path').attr('stroke', '#050506').attr('stroke-width', .5);
  const night = root.append('path').attr('fill', '#000').attr('opacity', .38).attr('pointer-events', 'none');
  const marks = root.append('g');
  const labels = root.append('g').attr('pointer-events', 'none');
  const centroids = new Map(geo.map(f => [f, d3.geoCentroid(f)]));
  const areas = new Map(geo.map(f => [f, d3.geoArea(f)]));
  const a2Of = f => ISO[String(f.id).padStart(3, '0')]?.[0];
  land.on('pointermove', (ev, f) => {
    const a2 = a2Of(f), v = values.get(a2);
    show(ev, `<b class="or">${esc(ISO[f.id]?.[2] || f.properties.name)}</b><br>` + (layer === 'press' ? (v ? `${v} titres récents<br>${hits[a2].slice(0, 3).map(i => '• ' + esc(i.t)).join('<br>')}` : '<span class="dim">Pas de titre repéré</span>') : v != null ? fmt(v, 2) + unit : '<span class="dim">n.d.</span>'));
  }).on('pointerleave', hide).on('click', (ev, f) => {
    const a2 = a2Of(f); if (!hits[a2]?.length) return;
    const dlg = $('#dlg');
    dlg.innerHTML = `<h3>${esc(ISO[f.id]?.[2] || f.properties.name)}</h3><div class="news">${hits[a2].slice(0, 25).map(i => `<a href="${esc(i.u)}" target="_blank" rel="noopener noreferrer"><time>${ago(i.d)}</time><em>${esc(i.s)}</em><span>${esc(i.t)}</span></a>`).join('')}</div><form method="dialog" style="margin-top:10px"><button>Fermer</button></form>`;
    hide(); dlg.showModal();
  });

  function night_() {
    const now = new Date(), day = (now - Date.UTC(now.getUTCFullYear(), 0, 0)) / 864e5;
    const decl = -23.44 * Math.cos(2 * Math.PI / 365 * (day + 10));
    const lon = (12 - (now.getUTCHours() + now.getUTCMinutes() / 60)) * 15;
    return d3.geoCircle().center([lon + 180, -decl]).radius(90)();
  }
  function draw() {
    const p = projection(), path = d3.geoPath(p);
    const visible = c => flat || d3.geoDistance(c, [-rot[0], -rot[1]]) < Math.PI / 2;
    sphere.attr('d', path({ type: 'Sphere' })); grat.attr('d', path(d3.geoGraticule10()));
    land.attr('d', path).attr('fill', f => color(values.get(a2Of(f))));
    night.attr('d', on.night ? path(night_()) : null);
    const pts = [];
    if (on.ex) EXCHANGES.forEach(e => pts.push({ c: [e[1], e[2]], kind: 'ex', open: isOpen(e), tip: `<b class="or">${e[0]}</b><br>${isOpen(e) ? 'Ouverte' : 'Fermée'}` }));
    if (on.choke) CHOKE.forEach(c => pts.push({ c: [c[1], c[2]], kind: 'choke', tip: `<b class="or">${c[0]}</b><br>Passage maritime stratégique` }));
    if (on.quake) quakes.forEach(q => pts.push({ c: q.geometry.coordinates.slice(0, 2), kind: 'quake', mag: q.properties.mag, tip: `<b class="down">Séisme ${q.properties.mag}</b><br>${esc(q.properties.place)}` }));
    marks.selectAll('path').data(pts.filter(d => visible(d.c))).join('path')
      .attr('transform', d => `translate(${p(d.c)})`)
      .attr('d', d => d3.symbol(d.kind === 'choke' ? d3.symbolDiamond : d3.symbolCircle, d.kind === 'quake' ? (d.mag - 4) ** 2 * 40 + 20 : d.kind === 'choke' ? 55 : 34)())
      .attr('fill', d => d.kind === 'ex' ? (d.open ? '#3fc98a' : '#4b4d52') : d.kind === 'choke' ? '#e8e5df' : 'none')
      .attr('stroke', d => d.kind === 'quake' ? '#f0605d' : '#000')
      .on('pointermove', (ev, d) => show(ev, d.tip)).on('pointerleave', hide);
    labels.selectAll('text').data(geo.filter(f => areas.get(f) * k * k > .09 && visible(centroids.get(f)))).join('text')
      .attr('transform', f => `translate(${p(centroids.get(f))})`).attr('text-anchor', 'middle').style('fill', '#e8e5df')
      .text(f => ISO[f.id]?.[2] || f.properties.name);
  }
  const buttons = () => {
    el.querySelectorAll('[data-l]').forEach(b => b.classList.toggle('on', b.dataset.l === layer));
    el.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('on', !!on[b.dataset.t]));
    $('[data-flat]', el).textContent = flat ? 'Globe' : 'Carte plate';
  };
  el.querySelectorAll('[data-l]').forEach(b => b.onclick = async () => { layer = b.dataset.l; store.set('mapLayer', layer); buttons(); await loadLayer(); draw(); });
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { on[b.dataset.t] = !on[b.dataset.t]; store.set('mapOn', on); buttons(); draw(); });
  $('[data-flat]', el).onclick = () => { flat = !flat; store.set('mapFlat', flat); k = 1; pan = [0, 0]; buttons(); draw(); };
  let raf;
  const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
  svg.call(d3.drag().on('drag', ev => {
    if (flat) { pan[0] += ev.dx; pan[1] += ev.dy; }
    else { rot = [rot[0] + ev.dx * .3 / k, Math.max(-90, Math.min(90, rot[1] - ev.dy * .3 / k))]; }
    hide(); schedule();
  }).on('end', () => store.set('mapRot', rot)));
  svg.on('wheel', ev => { ev.preventDefault(); k = Math.max(.8, Math.min(8, k * Math.exp(-ev.deltaY * .0015))); schedule(); }, { passive: false });
  buttons();
  await loadLayer();
  el._redraw = draw; draw();
  fetchJSON('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', 300).then(q => { quakes = q.features.filter(f => f.properties.mag >= 5); draw(); }).catch(() => { });
}, { every: 600, resize: true });
