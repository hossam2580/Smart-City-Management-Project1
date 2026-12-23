// ===== data.js — البيانات الوهمية والمنطق المشترك =====

// 1. نعرف الدالة أولاً
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

// 2. نضع البيانات جوا "حماية" عشان ما يصير تعارض
const SEED_REPORTS = [
  { id: 1247, title: "حاوية ممتلئة أمام مدرسة",        category: "النظافة", dept: "النظافة", status: "قيد التنفيذ", priority: "عالية",   area: "الخوانيج",      createdAt: daysAgo(1) },
  { id: 1246, title: "عمود إنارة مطفأ",                 category: "الإنارة", dept: "الإنارة", status: "مغلق",        priority: "متوسطة", area: "شارع الشيخ زايد", createdAt: daysAgo(3) },
  { id: 1245, title: "حفرة في الطريق",                  category: "الطرق",   dept: "الطرق",   status: "جديد",        priority: "عالية",   area: "السوفوه",    createdAt: daysAgo(0) },
  { id: 1244, title: "تسرب مياه في الرصيف",             category: "المياه",  dept: "المياه",  status: "قيد التنفيذ", priority: "عالية",   area: "الخليج التجاري",      createdAt: daysAgo(2) },
  { id: 1243, title: "أشجار تحتاج تقليم",               category: "الحدائق", dept: "الحدائق", status: "مغلق",        priority: "منخفضة",  area: "وسط دبي",      createdAt: daysAgo(5) },
  { id: 1242, title: "مخلفات بناء على الرصيف",          category: "النظافة", dept: "النظافة", status: "قيد التنفيذ", priority: "متوسطة", area: "جميرا",  createdAt: daysAgo(1) },
  { id: 1241, title: "إشارة مرور لا تعمل",              category: "الطرق",   dept: "الطرق",   status: "جديد",        priority: "عالية",   area: "تقاطع شارع الخيل",   createdAt: daysAgo(0) },
  { id: 1240, title: "كشاف حديقة مكسور",                category: "الإنارة", dept: "الإنارة", status: "مغلق",        priority: "منخفضة",  area: "الخوانيج",      createdAt: daysAgo(6) },
  { id: 1239, title: "تسرب مياه من أنبوب رئيسي",        category: "المياه",  dept: "المياه",  status: "قيد التنفيذ", priority: "عالية",   area: "نخلة جميرا",      createdAt: daysAgo(2) },
  { id: 1238, title: "حاوية مكسورة",                    category: "النظافة", dept: "النظافة", status: "مغلق",        priority: "متوسطة", area: "جميرا",      createdAt: daysAgo(4) }
];

// ===== مواقع البلاغات التجريبية: إحداثيات حقيقية في دبي (تُخزَّن كنسبة مئوية داخل نطاق المدينة) =====
const CITY_BBOX = { w: 55.21, e: 55.33, s: 25.15, n: 25.26 };
const lngLatToPct = (lng, lat) => ({ x: (lng - CITY_BBOX.w) / (CITY_BBOX.e - CITY_BBOX.w) * 100, y: (CITY_BBOX.n - lat) / (CITY_BBOX.n - CITY_BBOX.s) * 100 });
const SEED_PLACES = [
  ['الكرامة', 55.3040, 25.2430], ['شارع الشيخ زايد', 55.2810, 25.2170], ['الجداف', 55.3250, 25.2080], ['الخليج التجاري', 55.2625, 25.1857],
  ['زعبيل', 55.2960, 25.2290], ['القوز', 55.2350, 25.1620], ['تقاطع شارع الشيخ زايد — وسط مدينة دبي', 55.2700, 25.2010], ['جميرا', 55.2500, 25.2100],
  ['السطوة', 55.2690, 25.2230], ['رأس الخور', 55.3270, 25.1750]
];
SEED_REPORTS.forEach((r, i) => {
  const p = SEED_PLACES[i % SEED_PLACES.length];
  r.area = p[0];
  if (!r.location) r.location = lngLatToPct(p[1], p[2]);
});

function loadReports() {
  const stored = localStorage.getItem('reports');
  if (!stored) {
    localStorage.setItem('reports', JSON.stringify(SEED_REPORTS));
    return SEED_REPORTS;
  }
  return JSON.parse(stored);
}

// ===== حفظ البلاغات =====
function saveReports(reports) {
  localStorage.setItem('reports', JSON.stringify(reports));
}

// ===== حساب KPI =====
function computeKPIs(reports) {
  const open = reports.filter(r => r.status !== 'مغلق').length;
  const closed = reports.filter(r => r.status === 'مغلق');
  const late = reports.filter(r => r.status !== 'مغلق' && r.priority === 'عالية').length;

  let avgDays = 0;
  if (closed.length > 0) {
    const total = closed.reduce((sum, r) => {
      const end = r.closedAt ? new Date(r.closedAt).getTime() : Date.now();
      const days = (end - new Date(r.createdAt).getTime()) / 86400000;
      return sum + days;
    }, 0);
    avgDays = (total / closed.length).toFixed(1);
  }

  const satisfaction = reports.length ? Math.round((closed.length / reports.length) * 100) : 0;
  return { open, closed: closed.length, late, avgDays, satisfaction };
}

// ===== شارة الحالة =====
function statusBadge(status) {
  const map = {
    'جديد':        { cls: 'badge-new',      label: 'جديد' },
    'قيد التنفيذ': { cls: 'badge-progress', label: 'قيد التنفيذ' },
    'مغلق':        { cls: 'badge-closed',   label: 'مغلق' }
  };
  const b = map[status] || map['جديد'];
  return `<span class="badge ${b.cls}">${b.label}</span>`;
}

// ===== شارة الأولوية =====
function priorityBadge(priority) {
  const map = {
    'عالية':   { cls: 'prio-high', label: 'عالية' },
    'متوسطة':  { cls: 'prio-med',  label: 'متوسطة' },
    'منخفضة':  { cls: 'prio-low',  label: 'منخفضة' }
  };
  const p = map[priority] || map['متوسطة'];
  return `<span class="prio ${p.cls}">${p.label}</span>`;
}

// ===== إعادة ضبط العرض التجريبي =====
async function resetDemo() {
  if (CityNet.isOnline() && !(await CityNet.reset())) return;
  localStorage.removeItem('reports');
  loadReports();
  location.reload();
}

// ===== الأحدث أولاً =====
function latestFirst(reports) {
  return [...reports].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id);
}


// مهلة للطلبات تعمل على كل الأجهزة (AbortSignal.timeout غير متوفر في الجوالات القديمة)
function abortAfter(ms) {
  if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) return AbortSignal.timeout(ms);
  const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal;
}

// ===== CityNet: مزامنة مباشرة مع الخادم بين كل الأجهزة (وإلا يعمل محلياً كما كان) =====
const CityNet = (() => {
  const enabled = /^https?:$/.test(location.protocol);
  let online = false, readyResolve;
  const ready = new Promise(r => { readyResolve = r; });   // يكتمل بعد أول محاولة اتصال بالخادم (نجحت أو فشلت)
  const net = { lastError: '' };
  const pinHeader = () => { const p = sessionStorage.getItem('cityos_pin'); return p ? { 'x-admin-pin': p } : {}; };

  async function api(method, url, body, needPin) {
    const go = () => fetch(url, { method, headers: { 'Content-Type': 'application/json', ...pinHeader() },
      body: body ? JSON.stringify(body) : undefined, signal: abortAfter(15000) });
    let res = await go();
    if (res.status === 403 && needPin) {
      const pin = prompt('رمز المسؤول:');
      if (!pin) return res;
      sessionStorage.setItem('cityos_pin', pin);
      res = await go();
      if (res.status === 403) sessionStorage.removeItem('cityos_pin');
    }
    return res;
  }
  function apply(list) {
    localStorage.setItem('reports', JSON.stringify(list));
    window.dispatchEvent(new Event('cityos:reports'));
  }
  async function refresh() {
    try { const r = await fetch('/api/reports'); if (r.ok) apply((await r.json()).reports); } catch (_) {}
  }
  async function start() {
    if (!enabled) return readyResolve();
    try {
      let res = await fetch('/api/reports', { signal: abortAfter(4000) });
      if (!res.ok) { readyResolve(); return; }
      let { reports } = await res.json();
      if (!reports.length) {
        await fetch('/api/reports/seed', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reports: SEED_REPORTS }) });
        res = await fetch('/api/reports'); reports = (await res.json()).reports;
      }
      online = true;
      apply(reports);
      const es = new EventSource('/api/stream');
      es.addEventListener('reports', e => { try { apply(JSON.parse(e.data)); } catch (_) {} });
    } catch (_) { /* لا خادم: نبقى محلياً */ }
    readyResolve();
  }
  // يرجع البلاغ المحفوظ (بمعرّفه الحقيقي) أو null عند الرفض
  async function create(report) {
    if (online) {
      try {
        const res = await api('POST', '/api/reports', report, false);
        if (!res.ok) {
          let msg = ''; try { msg = (await res.json()).error || ''; } catch (_) {}
          net.lastError = res.status === 429 ? 'أُرسلت بلاغات كثيرة خلال دقيقة، انتظر قليلاً ثم أعد المحاولة.' : (msg || 'رفض الخادم البلاغ.');
          return null;
        }
        const saved = await res.json(), list = loadReports();
        if (!list.some(r => r.id === saved.id)) { list.push(saved); saveReports(list); }
        return saved;
      } catch (_) { net.lastError = 'تعذّر الاتصال بالخادم. تأكد أن الجوال على نفس الشبكة.'; return null; }
    }
    const list = loadReports(), id = list.length ? Math.max(...list.map(r => r.id)) + 1 : 1247;
    const saved = { ...report, id }; list.push(saved); saveReports(list); return saved;
  }
  // رفع صورة البلاغ (JPEG مصغّر بصيغة dataURL) — يرجع true عند النجاح
  async function uploadPhoto(id, dataUrl) {
    if (!online) return false;
    try { const res = await api('POST', '/api/reports/' + id + '/photo', { data: dataUrl }, false); return res.ok; } catch (_) { return false; }
  }
  async function pushStatus(id, status) {
    if (!online) return true;
    try { const res = await api('PATCH', '/api/reports/' + id, { status }, true); if (res.ok) return true; } catch (_) {}
    refresh(); return false;   // فشل: نلغي التغيير المحلي بالعودة لنسخة الخادم
  }
  async function reset() {
    try { const res = await api('POST', '/api/reset', null, true); return res.ok; } catch (_) { return false; }
  }
  async function ask(question) {
    try {
      const res = await api('POST', '/api/ask', { question }, true), j = await res.json();
      return res.ok ? { ok: true, answer: j.answer } : { ok: false, error: j.error || 'تعذر الحصول على إجابة' };
    } catch (_) { return { ok: false, error: 'تعذر الاتصال بالخادم' }; }
  }
  // يتأكد من رمز المسؤول مرة واحدة قبل عمليات تلقائية (مثل سيناريو الطوارئ) حتى لا تتوقف في منتصفها
  async function ensureAuth() {
    if (!online) return true;
    try {
      let res = await fetch('/api/auth', { headers: pinHeader(), signal: abortAfter(4000) });
      if (res.ok) return true;
      const pin = prompt('رمز المسؤول:');
      if (!pin) return false;
      sessionStorage.setItem('cityos_pin', pin);
      res = await fetch('/api/auth', { headers: pinHeader(), signal: abortAfter(4000) });
      if (!res.ok) sessionStorage.removeItem('cityos_pin');
      return res.ok;
    } catch (_) { return false; }
  }
  async function info() { try { return await (await fetch('/api/info')).json(); } catch (_) { return null; } }
  return { start, create, uploadPhoto, ready, get lastError() { return net.lastError; }, pushStatus, reset, ask, info, refresh, ensureAuth, isOnline: () => online };
})();
CityNet.start();
