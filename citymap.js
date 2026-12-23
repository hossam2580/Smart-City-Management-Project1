// ===== citymap.js — الخريطة ثنائية الأبعاد لنفس المدينة ثلاثية الأبعاد =====
// المصدر الوحيد لنظام الإحداثيات: الموقع يُخزَّن كنسبة مئوية (0–100) على الخريطة
// ويتحول إلى إحداثيات العالم في المدينة 3D عبر toWorld (والعكس toPct).
// التخطيط (الطرق/البلوكات/المباني) مطابق لتوليد المدينة في disang.html بنفس البذرة.
const CityMap = (() => {
  const HALF = 42;                 // نصف عرض الخريطة بوحدات العالم
  const K = 50 / HALF;
  const ROADS = [-32, -16, 0, 16, 32], BLOCKS = [-24, -8, 8, 24];
  const PARK = ['-8,-8', '24,24', '-24,24', '8,-24'];
  const FAC = ['8,8', '-8,8', '8,-8', '-24,-8', '-8,-24'];
  const DISTRICTS = ['وسط دبي', 'نخلة جميرا', 'السوفوه', 'الخوانيج', 'الخليج التجاري', 'جميرا'];
  // أسماء الشوارع: v = الشوارع الطولية (من الغرب إلى الشرق)، h = العرضية (من الشمال إلى الجنوب)
  const STREETS = { v: ['شارع الشيخ زايد', 'شارع الخيل', 'شارع الشيخ راشد', 'شارع القدرة', 'شارع المنخول'], h: ['شارع الصفا', 'شارع الوصل', 'شارع بني ياس', 'شارع الشندغة', 'شارع الرقة'] };
  const PRIO = { 'عالية': '#ff3b30', 'متوسطة': '#ffb02e', 'منخفضة': '#35d07f' };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toWorld = loc => ({ x: (loc.x - 50) / 50 * HALF, z: (loc.y - 50) / 50 * HALF });
  const toPct = (x, z) => ({ x: 50 + x * K, y: 50 + z * K });

  // ---- التخطيط: نفس مولّد الأرقام العشوائية المستخدم في المدينة 3D ----
  let cache = null;
  function layout() {
    if (cache) return cache;
    let seed = 20261212;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const blocks = [], buildings = [], trees = [];
    for (const bx of BLOCKS) for (const bz of BLOCKS) {
      const kk = bx + ',' + bz, type = PARK.includes(kk) ? 'park' : FAC.includes(kk) ? 'facility' : 'lots';
      blocks.push({ x: bx, z: bz, type });
      if (type !== 'lots') continue;
      for (const ox of [-2.1, 2.1]) for (const oz of [-2.1, 2.1]) {
        const x = bx + ox, z = bz + oz, r = rnd();
        if (Math.hypot(x, z) > 34) continue;
        if (r < .1) { trees.push({ x, z }); continue; }
        const d = Math.hypot(x, z), h = d < 18 ? 12 + rnd() * 20 : d < 28 ? 7 + rnd() * 9 : 4 + rnd() * 5;
        const w = 3.2 + rnd() * .5, dd = 3.2 + rnd() * .5; rnd();
        buildings.push({ x, z, w, d: dd, h });
      }
    }
    return (cache = { blocks, buildings, trees });
  }

  // ---- وصف الموقع (شارع/حي) من الإحداثيات ----
  function districtAt(x, z) {
    const d = Math.hypot(x, z);
    if (d < 12) return DISTRICTS[0];
    const sector = Math.floor(((Math.atan2(z, x) + Math.PI) / (2 * Math.PI)) * 5) % 5;
    return DISTRICTS[1 + sector];
  }
  function describe(loc) {
    const { x, z } = toWorld(loc), d = Math.hypot(x, z), district = districtAt(x, z);
    if (d > 40.5) return { label: 'أطراف المدينة', district, kind: 'edge' };
    let best = null;
    ROADS.forEach((p, i) => {
      const dv = Math.abs(x - p), dh = Math.abs(z - p);
      if (dv <= 3.2 && (!best || dv < best.d)) best = { d: dv, name: STREETS.v[i] };
      if (dh <= 3.2 && (!best || dh < best.d)) best = { d: dh, name: STREETS.h[i] };
    });
    if (d >= 36.5) return { label: 'الطريق الدائري — ' + district, district, kind: 'ring' };
    if (best) return { label: best.name + ' — ' + district, district, kind: 'road' };
    const bx = BLOCKS.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a), bz = BLOCKS.reduce((a, b) => Math.abs(b - z) < Math.abs(a - z) ? b : a);
    const kk = bx + ',' + bz;
    const kind = PARK.includes(kk) ? 'park' : FAC.includes(kk) ? 'facility' : 'lots';
    const name = { park: 'حديقة عامة', facility: 'منطقة المرافق والخدمات', lots: 'منطقة سكنية وتجارية' }[kind];
    return { label: name + ' — ' + district, district, kind };
  }

  // ---- الرسم ----
  const P = v => (50 + v * K).toFixed(2), S = v => (v * K).toFixed(2);
  function shade(h) {
    const t = clamp((h - 4) / 28, 0, 1), a = [79, 107, 128], b = [168, 211, 230];
    return 'rgb(' + a.map((c, i) => Math.round(c + (b[i] - c) * t)).join(',') + ')';
  }
  function pin(r, links) {
    if (!r.location) return '';
    const c = PRIO[r.priority] || '#ffb02e', x = r.location.x.toFixed(2), y = r.location.y.toFixed(2);
    const ring = r.priority === 'عالية' ? `<circle cx="${x}" cy="${y}" r="1.6" fill="none" stroke="${c}" stroke-width=".5"><animate attributeName="r" values="1.6;4.6" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="1.6s" repeatCount="indefinite"/></circle>` : '';
    const dot = `<circle cx="${x}" cy="${y}" r="1.7" fill="${c}" stroke="#fff" stroke-width=".45"/>`;
    const body = `<title>#${esc(r.id)} — ${esc(r.title)}</title>${ring}${dot}`;
    return links ? `<a href="report-detail.html?id=${encodeURIComponent(r.id)}" style="cursor:pointer">${body}</a>` : `<g>${body}</g>`;
  }
  function svg(opts = {}) {
    const { reports = [], selected = null, links = false, labels = true } = opts;
    const { blocks, buildings, trees } = layout();
    let o = `<svg class="citymap" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="خريطة المدينة" preserveAspectRatio="xMidYMid meet">`;
    o += `<rect width="100" height="100" fill="#0a1c2b"/>`;
    o += `<circle cx="50" cy="50" r="${S(41.2)}" fill="#14342c"/>`;
    o += `<circle cx="50" cy="50" r="${S(38.7)}" fill="none" stroke="#26323d" stroke-width="${S(3.2)}"/>`;
    o += `<circle cx="50" cy="50" r="${S(38.7)}" fill="none" stroke="#c6b98d" stroke-opacity=".35" stroke-width=".25" stroke-dasharray="1.2 1.6"/>`;
    ROADS.forEach(p => {
      o += `<rect x="${P(p - 2.6)}" y="${P(-39)}" width="${S(5.2)}" height="${S(78)}" fill="#26323d"/>`;
      o += `<rect x="${P(-39)}" y="${P(p - 2.6)}" width="${S(78)}" height="${S(5.2)}" fill="#26323d"/>`;
      o += `<line x1="${P(p)}" y1="${P(-39)}" x2="${P(p)}" y2="${P(39)}" stroke="#c6b98d" stroke-opacity=".45" stroke-width=".22" stroke-dasharray="1.1 1.5"/>`;
      o += `<line x1="${P(-39)}" y1="${P(p)}" x2="${P(39)}" y2="${P(p)}" stroke="#c6b98d" stroke-opacity=".45" stroke-width=".22" stroke-dasharray="1.1 1.5"/>`;
    });
    const fill = { park: '#2f7a4f', facility: '#1a7f93', lots: '#2b3a47' };
    blocks.forEach(b => { o += `<rect x="${P(b.x - 4.35)}" y="${P(b.z - 4.35)}" width="${S(8.7)}" height="${S(8.7)}" rx=".7" fill="${fill[b.type]}"/>`; });
    buildings.forEach(b => { o += `<rect x="${P(b.x - b.w / 2)}" y="${P(b.z - b.d / 2)}" width="${S(b.w)}" height="${S(b.d)}" rx=".3" fill="${shade(b.h)}"/>`; });
    trees.forEach(t => { o += `<circle cx="${P(t.x)}" cy="${P(t.z)}" r=".7" fill="#3f9d63"/>`; });
    if (labels) {
      blocks.filter(b => b.type !== 'lots').forEach(b => {
        o += `<text x="${P(b.x)}" y="${(+P(b.z) + .8).toFixed(2)}" font-size="2.3" text-anchor="middle" fill="${b.type === 'park' ? '#c6f0d6' : '#c3eef5'}" fill-opacity=".9" font-family="inherit">${b.type === 'park' ? 'حديقة' : 'خدمات'}</text>`;
      });
      o += `<text x="3" y="5.5" font-size="2.6" fill="#8fb4cc" font-family="inherit">▲ شمال</text>`;
    }
    (reports || []).filter(r => r.status !== 'مغلق').forEach(r => { o += pin(r, links); });
    if (selected) {
      const x = selected.x.toFixed(2), y = selected.y.toFixed(2);
      o += `<circle cx="${x}" cy="${y}" r="2" fill="none" stroke="#ff7a45" stroke-width=".5"><animate attributeName="r" values="2;6" dur="1.3s" repeatCount="indefinite"/><animate attributeName="opacity" values=".9;0" dur="1.3s" repeatCount="indefinite"/></circle>`;
      o += `<path d="M${x} ${(+y).toFixed(2)} m0 -.2 c-3.4 -3.4 -3.4 -7.2 0 -7.2 s3.4 3.8 0 7.2z" transform="translate(0 0)" fill="#ff7a45" stroke="#fff" stroke-width=".4"/>`;
      o += `<circle cx="${x}" cy="${(y - 4.6).toFixed(2)}" r="1.1" fill="#fff"/>`;
    }
    return o + '</svg>';
  }

  // ---- منتقي الموقع: يُرسم داخل عنصر ويُرجع الإحداثيات + الوصف ----
  function picker(el, { reports, onPick } = {}) {
    let sel = null;
    const draw = () => { el.innerHTML = svg({ reports: reports ? reports() : [], selected: sel }); };
    el.addEventListener('click', e => {
      // نحوّل نقطة النقر إلى إحداثيات الرسم (viewBox) مباشرةً؛ هكذا تبقى النقطة دقيقة حتى لو كان
      // صندوق الخريطة غير مربّع (حواف فارغة حول الرسم) وإلا انحرف الموقع المخزَّن عن مكان النقر.
      const svgEl = el.querySelector('svg');
      let px, py;
      const ctm = svgEl && svgEl.getScreenCTM && svgEl.getScreenCTM();
      if (ctm && svgEl.createSVGPoint) {
        const pt = svgEl.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const q = pt.matrixTransform(ctm.inverse()); px = q.x; py = q.y;
      } else {
        const r = el.getBoundingClientRect(), side = Math.min(r.width, r.height);
        px = (e.clientX - (r.left + (r.width - side) / 2)) / side * 100; py = (e.clientY - (r.top + (r.height - side) / 2)) / side * 100;
      }
      sel = { x: clamp(px, 0, 100), y: clamp(py, 0, 100) };
      draw();
      if (onPick) onPick(sel, describe(sel));
    });
    draw();
    return { redraw: draw, get selected() { return sel; } };
  }

  return { HALF, DISTRICTS, STREETS, toWorld, toPct, describe, svg, picker, layout, esc };
})();
if (typeof module !== 'undefined') module.exports = CityMap;
