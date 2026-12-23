// ===== ai.js — محرك التصنيف الذكي والمحاكاة الحية (قواعد محلية، بدون إنترنت) =====
const CityAI = (() => {
  const norm = s => String(s || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();

  const BASE = { 'المياه': 3, 'الطرق': 2, 'الإنارة': 1.5, 'النظافة': 1, 'الحدائق': 0.5 };
  const KEYWORDS = [
    { words: ['خطر', 'حادث', 'اصطدام', 'انهيار', 'سقوط', 'خطير'], w: 3, why: 'مؤشر خطر على السلامة' },
    { words: ['كهرباء', 'كهربائي', 'شرر', 'سلك', 'صعق'], w: 3, why: 'خطر كهربائي' },
    { words: ['تسرب', 'فيضان', 'غمر', 'مياه راكده'], w: 2, why: 'تسرب أو تجمع مياه' },
    { words: ['مدرسه', 'مستشفي', 'مسجد', 'مركز صحي', 'حضانه', 'جامعه'], w: 2, why: 'قرب منشأة حساسة' },
    { words: ['حفره', 'هبوط', 'تشقق'], w: 1.5, why: 'ضرر في سطح الطريق' },
    { words: ['اشاره', 'تقاطع', 'ازدحام'], w: 1.5, why: 'تأثير على حركة المرور' },
    { words: ['رائحه', 'حشرات', 'قوارض', 'نفايات متراكمه'], w: 1, why: 'أثر صحي على السكان' }
  ];
  const SLA_DAYS = { 'عالية': 1, 'متوسطة': 3, 'منخفضة': 7 };
  const ETA_DAYS = { 'عالية': 1, 'متوسطة': 3, 'منخفضة': 6 };
  const NEAR = 8;      // نصف قطر "التكرار" (نسبة مئوية من الخريطة)
  const DUP_NEAR = 4;  // نصف قطر "التكرار المطابق"

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const isOpen = r => r.status !== 'مغلق';
  const ageDays = r => (Date.now() - new Date(r.createdAt).getTime()) / 86400000;

  // ---- التصنيف: يرجع الأولوية + الأسباب + احتمال التكرار ----
  function triage(report, existing = []) {
    const text = norm((report.title || '') + ' ' + (report.description || ''));
    const cat = report.category || report.dept;
    const reasons = [];
    let score = BASE[cat] ?? 1;

    let kwScore = 0;
    KEYWORDS.forEach(k => {
      if (k.words.some(w => text.includes(norm(w)))) { kwScore += k.w; reasons.push(k.why); }
    });
    score += Math.min(kwScore, 5);

    let duplicateOf = null, nearCount = 0;
    if (report.location) {
      existing.filter(r => r.location && isOpen(r) && (r.category || r.dept) === cat).forEach(r => {
        const d = dist(report.location, r.location);
        if (d <= NEAR) nearCount++;
        if (d <= DUP_NEAR && ageDays(r) <= 3 && !duplicateOf) duplicateOf = r.id;
      });
      if (nearCount > 0) { score += Math.min(nearCount * 0.7, 2.1); reasons.push(`تكرار: ${nearCount} بلاغ مفتوح مشابه في نفس المنطقة`); }
    }
    if (duplicateOf) reasons.push(`يُحتمل أنه مكرر للبلاغ #${duplicateOf}`);

    const priority = score >= 5 ? 'عالية' : score >= 3 ? 'متوسطة' : 'منخفضة';
    if (!reasons.length) reasons.push('تصنيف حسب نوع البلاغ');
    return { priority, score: Math.round(score * 10) / 10, reasons, duplicateOf, etaDays: ETA_DAYS[priority] };
  }

  // ---- نقاط الازدحام: بلاغات مفتوحة متجمعة في خلية 20% × 20% ----
  function hotspots(reports) {
    const cells = {};
    reports.filter(r => r.location && isOpen(r)).forEach(r => {
      const cx = Math.min(4, Math.floor(r.location.x / 20)), cy = Math.min(4, Math.floor(r.location.y / 20));
      const k = cx + ',' + cy;
      (cells[k] = cells[k] || { cx, cy, items: [] }).items.push(r);
    });
    return Object.values(cells).filter(c => c.items.length >= 2).map(c => {
      const byCat = {};
      c.items.forEach(r => { const k = r.category || r.dept; byCat[k] = (byCat[k] || 0) + 1; });
      const [topCat, topN] = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
      return { cx: c.cx, cy: c.cy, count: c.items.length, topCat, topN };
    }).sort((a, b) => b.count - a.count);
  }

  // ---- التوصيات للوحة التحكم ----
  function insights(reports) {
    const out = [], open = reports.filter(isOpen);
    const late = open.filter(r => ageDays(r) > (SLA_DAYS[r.priority] ?? 3));
    if (late.length) out.push({ level: 'high', text: `${late.length} بلاغ تجاوز مهلة المعالجة المحددة لأولويته — أعلاها: #${late.sort((a, b) => ageDays(b) - ageDays(a))[0].id}` });

    hotspots(reports).slice(0, 2).forEach(h => {
      out.push({ level: h.topN >= 2 ? 'med' : 'info', text: `${h.count} بلاغات مفتوحة في منطقة واحدة (أغلبها: ${h.topCat}) — يُنصح بفحص السبب الجذري بدل المعالجة المتكررة` });
    });

    const load = {};
    open.forEach(r => { load[r.dept] = (load[r.dept] || 0) + 1; });
    const top = Object.entries(load).sort((a, b) => b[1] - a[1])[0];
    if (top && top[1] >= 3) out.push({ level: 'info', text: `قسم ${top[0]} لديه أعلى حمل: ${top[1]} بلاغ مفتوح — يُنصح بتعزيز الفريق` });

    const next = open.map(r => ({ r, s: (r.ai?.score ?? ({ 'عالية': 5, 'متوسطة': 3, 'منخفضة': 1 }[r.priority] || 2)) + ageDays(r) * 0.3 }))
      .sort((a, b) => b.s - a.s)[0];
    if (next) out.push({ level: 'info', text: `الأولى بالمعالجة الآن: #${next.r.id} — ${next.r.title}` });
    return out.slice(0, 5);
  }

  // ---- المحاكاة الحية ----
  const TEMPLATES = {
    'النظافة': ['حاوية ممتلئة وتفوح منها رائحة', 'مخلفات بناء على الرصيف', 'نفايات متراكمة خلف السوق'],
    'الإنارة': ['عمود إنارة مطفأ', 'سلك كهرباء مكشوف في عمود الإنارة', 'إنارة متقطعة عند الممر'],
    'الطرق': ['حفرة في الطريق قرب المدرسة', 'تشقق في الأسفلت', 'إشارة مرور لا تعمل عند التقاطع'],
    'المياه': ['تسرب مياه من أنبوب رئيسي', 'مياه راكدة بعد الأمطار', 'تسرب بجانب الرصيف'],
    'الحدائق': ['أشجار تحتاج تقليم', 'كشاف حديقة مكسور', 'مقعد تالف في الحديقة']
  };
  const AREAS = ['الخليج التجاري', 'وسط مدينة دبي', 'شارع الشيخ زايد', 'مركز دبي المالي', 'السطوة', 'القوز'];
  const pick = a => a[Math.floor(Math.random() * a.length)];

  function randomReport() {
    const cats = Object.keys(TEMPLATES), category = pick(cats), t = pick(TEMPLATES[category]);
    return {
      title: t, description: t, category, dept: category, area: pick(AREAS), status: 'جديد', priority: 'متوسطة',
      location: { x: Math.round(8 + Math.random() * 84), y: Math.round(8 + Math.random() * 84) }, createdAt: new Date().toISOString(), simulated: true
    };
  }

  // خطوة محاكاة واحدة: إما بلاغ جديد (٦٠٪) أو تقدّم بلاغ قائم. تُعدّل المصفوفة وترجع وصف الحدث.
  function simulateTick(reports) {
    const advanceable = reports.filter(r => r.status !== 'مغلق');
    if (advanceable.length > 4 && Math.random() < 0.4) {
      const r = pick(advanceable);
      if (r.status === 'جديد') { r.status = 'قيد التنفيذ'; return { text: `بدأ تنفيذ البلاغ #${r.id} — ${r.title}` }; }
      r.status = 'مغلق'; r.closedAt = new Date().toISOString();
      return { text: `أُغلق البلاغ #${r.id} — ${r.title}` };
    }
    const n = randomReport();
    n.id = reports.length ? Math.max(...reports.map(r => r.id)) + 1 : 1247;
    const ai = triage(n, reports);
    n.priority = ai.priority; n.ai = ai;
    reports.push(n);
    return { text: `بلاغ جديد #${n.id} — ${n.title} (أولوية ${n.priority})` };
  }

  // نسخة لا تعدّل المصفوفة: ترجع الحدث فقط ليُطبَّق عبر الخادم (CityNet)
  function simulateStep(reports) {
    const open = reports.filter(isOpen);
    if (open.length > 4 && Math.random() < 0.4) {
      const r = pick(open), status = r.status === 'جديد' ? 'قيد التنفيذ' : 'مغلق';
      return { type: 'advance', id: r.id, status, text: (status === 'مغلق' ? 'أُغلق' : 'بدأ تنفيذ') + ` البلاغ #${r.id} — ${r.title}` };
    }
    const n = randomReport(), ai = triage(n, reports);
    n.priority = ai.priority; n.ai = ai;
    return { type: 'new', report: n, text: `بلاغ جديد — ${n.title} (أولوية ${n.priority})` };
  }

  return { triage, hotspots, insights, randomReport, simulateTick, simulateStep, norm };
})();
if (typeof module !== 'undefined') module.exports = CityAI;
