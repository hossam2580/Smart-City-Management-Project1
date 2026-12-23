// ===== realmap.js — خريطة دبي الحقيقية (MapLibre + بيانات OpenStreetMap عبر OpenFreeMap) =====
// الموقع يبقى يُخزَّن كنسبة مئوية (x,y) داخل نطاق CITY_BBOX كما كان، فلا يتغير الخادم ولا التحليل.
const RealMap = (() => {
  const B = (typeof CITY_BBOX !== 'undefined') ? CITY_BBOX : { w: 55.21, e: 55.33, s: 25.15, n: 25.26 };
  const CENTER = [55.2744, 25.1972];                        // برج خليفة
  const STYLES = { day: 'https://tiles.openfreemap.org/styles/liberty', night: 'https://tiles.openfreemap.org/styles/dark' };
  const PRIO = { 'عالية': '#ff3b30', 'متوسطة': '#ffb02e', 'منخفضة': '#35d07f' };
  const AREAS = [
    ['وسط مدينة دبي', 55.2744, 25.1972], ['الخليج التجاري', 55.2625, 25.1857], ['مركز دبي المالي', 55.2796, 25.2138], ['السطوة', 55.2690, 25.2230],
    ['جميرا', 55.2500, 25.2150], ['زعبيل', 55.2960, 25.2290], ['الكرامة', 55.3040, 25.2430], ['القوز', 55.2350, 25.1600], ['الوصل', 55.2430, 25.1950],
    ['رأس الخور', 55.3280, 25.1800], ['الجداف', 55.3280, 25.2080], ['عود ميثاء', 55.3120, 25.2330], ['بر دبي', 55.2980, 25.2530], ['الصفوح', 55.2330, 25.1750], ['البرشاء', 55.2200, 25.1550]
  ];
  const toLngLat = p => [B.w + (B.e - B.w) * p.x / 100, B.n - (B.n - B.s) * p.y / 100];
  const toPct = (lng, lat) => ({ x: (lng - B.w) / (B.e - B.w) * 100, y: (B.n - lat) / (B.n - B.s) * 100 });
  const inside = p => p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100;
  function describe(p) {
    const [lng, lat] = toLngLat(p); let best = null;
    AREAS.forEach(a => { const d = Math.hypot((a[1] - lng) * .906, a[2] - lat); if (!best || d < best.d) best = { d, n: a[0] }; });
    return { label: (best.d < .012 ? '' : 'قرب ') + best.n + ' — دبي', district: best.n };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function mount(el, opts = {}) {
    if (typeof maplibregl === 'undefined') { el.innerHTML = '<div style="padding:24px;color:#fff;text-align:center">تعذّر تحميل مكتبة الخريطة</div>'; return null; }
    if (!el.clientHeight) el.style.minHeight = '320px';
    const st = { reports: opts.reports || [], selected: null, sat: !!opts.satellite, night: !!opts.night, onReport: opts.onReport, shownErr: false };
    const map = new maplibregl.Map({ container: el, style: st.night ? STYLES.night : STYLES.day, center: opts.center || CENTER, zoom: opts.zoom || 13.4,
      pitch: opts.pitch === undefined ? 55 : opts.pitch, bearing: opts.bearing === undefined ? -25 : opts.bearing, maxPitch: 75, attributionControl: { compact: true },
      maxBounds: opts.restrict ? [[B.w - .02, B.s - .02], [B.e + .02, B.n + .02]] : undefined });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
    map.on('error', e => {
      if (st.shownErr || !e || !e.error) return; const m = String(e.error.message || '');
      if (/Failed to fetch|NetworkError|Load failed|style/i.test(m) && !map.isStyleLoaded()) { st.shownErr = true; const d = document.createElement('div'); d.className = 'rm-offline'; d.textContent = 'الخريطة تحتاج اتصالاً بالإنترنت'; el.appendChild(d); }
    });

    const fc = () => ({ type: 'FeatureCollection', features: st.reports.filter(r => r.location && r.status !== 'مغلق').map(r => ({ type: 'Feature', geometry: { type: 'Point', coordinates: toLngLat(r.location) }, properties: { id: r.id, title: r.title || '', priority: r.priority || 'متوسطة', status: r.status || '' } })) });
    const selFc = () => st.selected ? { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: toLngLat(st.selected) }, properties: {} }] } : { type: 'FeatureCollection', features: [] };
    const color = ['match', ['get', 'priority'], 'عالية', PRIO['عالية'], 'منخفضة', PRIO['منخفضة'], PRIO['متوسطة']];

    function setup() {
      if (!map.getSource('rm-reports')) {
        // قمر صناعي (اختياري) تحت كل الطبقات
        if (!map.getSource('rm-sat')) {
          map.addSource('rm-sat', { type: 'raster', tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] });
          const first = map.getStyle().layers[0]; map.addLayer({ id: 'rm-sat', type: 'raster', source: 'rm-sat', layout: { visibility: 'none' } }, first && first.id);
        }
        map.addSource('rm-reports', { type: 'geojson', data: fc() });
        map.addSource('rm-sel', { type: 'geojson', data: selFc() });
        map.addLayer({ id: 'rm-halo', type: 'circle', source: 'rm-reports', filter: ['==', ['get', 'priority'], 'عالية'], paint: { 'circle-radius': 12, 'circle-color': PRIO['عالية'], 'circle-opacity': .3, 'circle-pitch-alignment': 'viewport' } });
        map.addLayer({ id: 'rm-dot', type: 'circle', source: 'rm-reports', paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 5, 16, 10], 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.2, 'circle-pitch-alignment': 'viewport' } });
        map.addLayer({ id: 'rm-sel', type: 'circle', source: 'rm-sel', paint: { 'circle-radius': 11, 'circle-color': '#ff7a45', 'circle-stroke-color': '#fff', 'circle-stroke-width': 3, 'circle-pitch-alignment': 'viewport' } });
      }
      applySat();
    }
    function applySat() {
      if (!map.getLayer('rm-sat')) return;
      map.setLayoutProperty('rm-sat', 'visibility', st.sat ? 'visible' : 'none');
      map.getStyle().layers.forEach(l => { if (l.id === 'rm-sat') return; if (l.type === 'background' || l.type === 'fill' || l.type === 'hillshade') map.setLayoutProperty(l.id, 'visibility', st.sat ? 'none' : 'visible'); });
    }
    map.on('style.load', setup);
    map.on('click', 'rm-dot', e => { const f = e.features && e.features[0]; if (f && st.onReport) { e.originalEvent.__rm = 1; st.onReport(f.properties.id); } });
    map.on('mouseenter', 'rm-dot', () => map.getCanvas().style.cursor = 'pointer');
    map.on('mouseleave', 'rm-dot', () => map.getCanvas().style.cursor = '');
    if (opts.onPick) map.on('click', e => {
      if (e.originalEvent.__rm) return;
      const p = toPct(e.lngLat.lng, e.lngLat.lat);
      if (!inside(p)) { if (opts.onOutside) opts.onOutside(); return; }
      st.selected = p; const s = map.getSource('rm-sel'); if (s) s.setData(selFc());
      opts.onPick(p, describe(p));
    });
    // نبض للبلاغات العالية
    const pulse = setInterval(() => { if (!map.getLayer('rm-halo')) return; const t = (Date.now() % 1600) / 1600; map.setPaintProperty('rm-halo', 'circle-radius', 10 + t * 22); map.setPaintProperty('rm-halo', 'circle-opacity', .42 * (1 - t)); }, 90);
    return {
      map, el,
      setReports(list) { st.reports = list || []; const s = map.getSource('rm-reports'); if (s) s.setData(fc()); },
      setSelected(p) { st.selected = p; const s = map.getSource('rm-sel'); if (s) s.setData(selFc()); },
      setSatellite(on) { st.sat = !!on; if (map.isStyleLoaded()) applySat(); else map.once('idle', applySat); },
      setNight(on) { st.night = !!on; map.setStyle(st.night ? STYLES.night : STYLES.day); },
      onReport(fn) { st.onReport = fn; },
      onLoad(fn) { map.loaded() ? fn() : map.once('load', fn); },
      tilt(on) { map.easeTo({ pitch: on ? 60 : 0, bearing: on ? -25 : 0, duration: 900 }); },
      flyTo(o) { map.flyTo(Object.assign({ essential: true, speed: .7, curve: 1.5 }, o)); },
      focusReport(r, zoom) { const c = toLngLat(r.location); map.flyTo({ center: c, zoom: zoom || 16.6, pitch: 62, bearing: -20, duration: 2200, essential: true }); },
      resize() { map.resize(); }, destroy() { clearInterval(pulse); map.remove(); }
    };
  }
  return { B, CENTER, toLngLat, toPct, describe, inside, mount, esc, PRIO };
})();
