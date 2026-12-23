// ===== realmap3d.js — دبي بصور حقيقية (Google Photorealistic 3D Tiles عبر Cesium ion) =====
// نفس واجهة RealMap حتى تعمل dubai.html بالمحرّكين.
const RealMap3D = (() => {
  const VER = '1.135.0', ION_ASSET = 2275207;                       // Google Photorealistic 3D Tiles
  const BASE = 'https://cdn.jsdelivr.net/npm/cesium@' + VER + '/Build/Cesium/';
  const PRIO = { 'عالية': '#ff3b30', 'متوسطة': '#ffb02e', 'منخفضة': '#35d07f' };
  const getToken = () => localStorage.getItem('cityos_cesium_token') || new URLSearchParams(location.search).get('token') || '';
  function loadLib() {
    if (window.Cesium) return Promise.resolve();
    return new Promise((res, rej) => {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'Widgets/widgets.css'; document.head.appendChild(l);
      window.CESIUM_BASE_URL = BASE;
      const s = document.createElement('script'); s.src = BASE + 'Cesium.js'; s.onload = res; s.onerror = () => rej(new Error('تعذّر تحميل Cesium (يلزم إنترنت)')); document.head.appendChild(s);
    });
  }
  function mount(el, opts = {}) {
    const st = { reports: opts.reports || [], onReport: opts.onReport, ready: false, loadFns: [], viewer: null, ents: [], sel: null };
    const msg = t => { el.innerHTML = '<div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:30px;font-size:16px;line-height:2;color:#fff;background:#0b1626">' + t + '</div>'; };
    const api = {
      el, map: null,
      onLoad(fn) { st.ready ? fn() : st.loadFns.push(fn); },
      setReports(list) { st.reports = list || []; draw(); },
      setSelected(p) { st.sel = p; drawSel(); },
      setSatellite() {}, setNight() {}, onReport(fn) { st.onReport = fn; },
      flyTo(o) { fly(o.center, o.zoom, o.pitch, o.bearing, (o.duration || 3000) / 1000); },
      focusReport(r, zoom) { fly(RealMap.toLngLat(r.location), zoom || 17.4, 60, -20, 2.6); },
      tilt(on) {
        if (!st.viewer) return; const v = st.viewer, c = v.camera, t = v.camera.pickEllipsoid(new Cesium.Cartesian2(v.canvas.clientWidth / 2, v.canvas.clientHeight / 2));
        if (!t) return; const d = Cesium.Cartesian3.distance(c.position, t);
        c.flyToBoundingSphere(new Cesium.BoundingSphere(t, 1), { duration: 1.2, offset: new Cesium.HeadingPitchRange(on ? Cesium.Math.toRadians(-25) : 0, Cesium.Math.toRadians(on ? -28 : -90), d) });
      },
      resize() {}, destroy() { if (st.viewer) st.viewer.destroy(); }
    };
    function fly(c, zoom, pitch, bearing, dur) {
      if (!st.viewer) return; const range = Math.max(200, 5e7 / Math.pow(2, zoom || 15));
      st.viewer.camera.flyToBoundingSphere(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(c[0], c[1], 60), 1),
        { duration: dur, offset: new Cesium.HeadingPitchRange(Cesium.Math.toRadians(bearing || 0), Cesium.Math.toRadians(-(90 - (pitch === undefined ? 55 : pitch))), range) });
    }
    function draw() {
      if (!st.viewer) return; const v = st.viewer;
      st.ents.forEach(e => v.entities.remove(e)); st.ents = [];
      st.reports.filter(r => r.location && r.status !== 'مغلق').forEach(r => {
        const [lng, lat] = RealMap.toLngLat(r.location), col = Cesium.Color.fromCssColorString(PRIO[r.priority] || PRIO['متوسطة']);
        const e = v.entities.add({ position: Cesium.Cartesian3.fromDegrees(lng, lat), point: { pixelSize: r.priority === 'عالية' ? 20 : 15, color: col, outlineColor: Cesium.Color.WHITE, outlineWidth: 3,
          heightReference: Cesium.HeightReference.CLAMP_TO_3D_TILE, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
        e._rid = r.id; st.ents.push(e);
      });
    }
    function drawSel() {
      if (!st.viewer) return; const v = st.viewer; if (st.selEnt) { v.entities.remove(st.selEnt); st.selEnt = null; }
      if (!st.sel) return; const [lng, lat] = RealMap.toLngLat(st.sel);
      st.selEnt = v.entities.add({ position: Cesium.Cartesian3.fromDegrees(lng, lat), point: { pixelSize: 32, color: Cesium.Color.TRANSPARENT, outlineColor: Cesium.Color.fromCssColorString('#ff7a45'), outlineWidth: 5, heightReference: Cesium.HeightReference.CLAMP_TO_3D_TILE, disableDepthTestDistance: Number.POSITIVE_INFINITY } });
    }
    const token = getToken();
    if (!token) { msg('لعرض دبي بصور حقيقية تحتاج مفتاح Cesium ion المجاني.<br>اضغط زر «📸 واقعي» في الأسفل لإدخاله.'); return Object.assign(api, { noToken: true }); }
    el.style.position = 'fixed'; el.innerHTML = '<div id="cz" style="position:absolute;inset:0"></div><div id="czload" style="position:absolute;top:50%;right:50%;transform:translate(50%,-50%);color:#fff;z-index:2;background:#0b1626cc;padding:12px 22px;border-radius:12px">جارٍ تحميل دبي الحقيقية…</div>';
    loadLib().then(async () => {
      Cesium.Ion.defaultAccessToken = token;
      const v = st.viewer = new Cesium.Viewer('cz', { timeline: false, animation: false, baseLayerPicker: false, geocoder: false, homeButton: false, sceneModePicker: false, navigationHelpButton: false, fullscreenButton: false, infoBox: false, selectionIndicator: false, globe: false, requestRenderMode: false });
      v.scene.globe && (v.scene.globe.show = false); v.scene.skyAtmosphere.show = true; v.scene.highDynamicRange = false;
      v.scene.screenSpaceCameraController.minimumZoomDistance = 30;
      const ts = await Cesium.Cesium3DTileset.fromIonAssetId(ION_ASSET); v.scene.primitives.add(ts);
      const [lng, lat] = RealMap.CENTER; v.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(lng - .02, lat - .035, 1500), orientation: { heading: Cesium.Math.toRadians(20), pitch: Cesium.Math.toRadians(-28) } });
      new Cesium.ScreenSpaceEventHandler(v.canvas).setInputAction(m => { const p = v.scene.pick(m.position); if (p && p.id && p.id._rid !== undefined && st.onReport) st.onReport(p.id._rid); }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
      const ld = document.getElementById('czload'); if (ld) ld.remove();
      st.ready = true; draw(); st.loadFns.forEach(f => f());
    }).catch(err => { console.error(err); msg('تعذّر تحميل الصور الحقيقية.<br>تأكد من: الإنترنت، صحة المفتاح، وأنك أضفت «Google Photorealistic 3D Tiles» إلى My Assets في حسابك على cesium.com/ion.<br><small>' + RealMap.esc(err.message || err) + '</small>'); });
    return api;
  }
  return { mount, getToken, setToken: t => localStorage.setItem('cityos_cesium_token', t.trim()), clearToken: () => localStorage.removeItem('cityos_cesium_token') };
})();
