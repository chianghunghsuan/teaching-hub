// 影子：本影與半影。
// 光源是直徑 Ds 的發光球（Ds = 0 為點光源），不透明球直徑 Db，兩者中心相距 a，屏幕在球後方 L2 處。
//   光沿直線前進。屏上某點 P 能看到多少光源，由「從 P 看過去，球的圓面遮住光源圓面多少」決定：
//   從 P 看光源的視半徑 αs = asin(Rs/|PS|)，看球 αb = asin(Rb/|PB|)，兩圓心夾角 δ；
//   可見比例 = 1 − 兩圓重疊面積/光源圓面積（小角度下把天空中的圓面當作平面圓處理）。
//   本影：完全看不到光源（球的圓面蓋住整個光源）；半影：看到一部分；
//   偽本影（antumbra）：球的圓面比光源小，整個落在光源圓面內，看到一圈亮環（如日環食）。
// 邊界就是兩圓的公切線：外公切線（光源上緣→球上緣）圍出本影錐，交於 Xe = a·Rs/(Rs−Rb)；
//   內公切線（光源下緣→球上緣）圍出半影外緣，交於 Xi = a·Rs/(Rs+Rb)。
//   屏上半影環寬度 = Ds·L2/a（與球大小無關）。
// 只計算「看得到多少光源」；屏上亮度另外還會隨距離平方、入射角變化，這裡不計。
(() => {
  const ID = 'shadow';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = {
    ext: '#2563eb', int: '#60a5fa', ball: '#334155', src: '#facc15', srcEdge: '#ca8a04', ink: '#1f2933',
    grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', umbra: 'rgba(30,41,59,.62)', pen: 'rgba(100,116,139,.26)',
    anti: 'rgba(124,58,237,.22)', probe: '#be123c', screen: '#d6c7a1', curve: '#ca8a04'
  };
  const cache = { key: '', face: null };

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r, title) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    if (title) text(ctx, title, r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d = 1) => (+v.toFixed(d)).toString();

  // 兩圓（半徑 r1、r2，圓心距 d）重疊面積
  function overlap(r1, r2, d) {
    if (r1 <= 0 || r2 <= 0) return 0;
    if (d >= r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
    const a1 = Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1));
    const a2 = Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1));
    return r1 * r1 * (a1 - Math.sin(2 * a1) / 2) + r2 * r2 * (a2 - Math.sin(2 * a2) / 2);
  }
  // 從屏上高度 y 的點看過去：光源與球的視半徑、夾角、可見比例
  function viewFrom(P, y) {
    const L = P.L, a = P.a;
    const ds = Math.hypot(L, y), db = Math.hypot(L - a, y);
    const as = P.Rs > 0 ? Math.asin(Math.min(1, P.Rs / ds)) : 0;
    const ab = Math.asin(Math.min(1, P.Rb / db));
    const del = Math.atan2(y, L - a) - Math.atan2(y, L);     // 球心比光源中心偏低的角度（y>0 時為正）
    let f;
    if (P.Rs <= 0) f = Math.abs(del) < ab ? 0 : 1;           // 點光源：不是全亮就是全暗
    else f = 1 - overlap(as, ab, Math.abs(del)) / (Math.PI * as * as);
    return { as, ab, del, f: clamp(f, 0, 1) };
  }
  function region(P, f, y) {
    if (f >= 0.9999) return '全亮區';
    if (f <= 1e-4) return '本影';
    const v = viewFrom(P, y);
    if (P.Rs > 0 && v.ab < v.as && Math.abs(v.del) <= v.as - v.ab) return '偽本影';
    return '半影';
  }

  function readParams(api) {
    const P = {
      Ds: api.number('shadow-ds'), Db: api.number('shadow-db'), a: api.number('shadow-a'),
      L2: api.number('shadow-l2'), py: api.number('shadow-probe')
    };
    P.Rs = P.Ds / 2; P.Rb = P.Db / 2; P.L = P.a + P.L2;
    // 外公切線交點（外位似中心）與內公切線交點（內位似中心），x 由光源中心量起
    P.Xe = Math.abs(P.Rs - P.Rb) < 1e-9 ? Infinity : P.a * P.Rs / (P.Rs - P.Rb);
    P.Xi = P.a * P.Rs / (P.Rs + P.Rb);
    P.phiE = Number.isFinite(P.Xe) ? Math.asin(Math.min(1, P.Rb / Math.abs(P.a - P.Xe))) : 0;
    P.phiI = Math.asin(Math.min(1, P.Rb / (P.a - P.Xi)));
    // 外公切線在 x 處的高度（上面那條）；平行時為 Rb
    P.extY = x => Number.isFinite(P.Xe) ? (P.Xe > P.a ? 1 : -1) * Math.tan(P.phiE) * (P.Xe - x) : P.Rb;
    P.intY = x => Math.tan(P.phiI) * (x - P.Xi);
    const eL = P.extY(P.L);
    P.rhoU = Math.max(0, eL);                 // 本影半徑（屏上）
    P.rhoA = eL < 0 ? -eL : 0;                // 偽本影半徑
    P.rhoP = P.intY(P.L);                     // 半影外緣半徑
    P.cone = P.Rs > P.Rb ? P.Xe - P.a : Infinity;  // 本影錐長（由球心量起）
    P.view = viewFrom(P, P.py);
    P.key = [P.Ds, P.Db, P.a, P.L2].join('|');
    return P;
  }

  // ---------- 側視圖 ----------
  function drawScene(api, ctx, P, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const left = r.x + 16 + 0, right = r.x + r.w - (compact ? 40 : 70);
    const yc = r.y + r.h / 2 + 12;
    const kx = (right - left - Math.max(P.Rs, 1) * 0) / (P.L + P.Rs);
    const need = Math.max(P.Rs, P.Rb, P.rhoU, P.rhoA, 0.55 * P.rhoP, 4);
    const k = Math.min(kx, (r.h - 80) / (2 * need));
    const x0 = left + P.Rs * k + Math.max(0, (right - left) - (P.L + P.Rs) * k) * 0.5;
    const X = x => x0 + x * k, Y = y => yc - y * k;
    const xS = X(P.L);
    api.strokeSegment(ctx, { x: X(-P.Rs) - 8, y: yc }, { x: xS + 10, y: yc }, '#cbd5e1', 1, [5, 5]);

    // 陰影區域
    const scrTop = Y(P.rhoP), scrBot = Y(-P.rhoP);
    const tI = foot(P.Xi, P.phiI, P.a, 1), tIb = foot(P.Xi, -P.phiI, P.a, 1);
    ctx.fillStyle = C.pen;
    ctx.beginPath(); ctx.moveTo(X(tI.x), Y(tI.y)); ctx.lineTo(xS, scrTop); ctx.lineTo(xS, scrBot); ctx.lineTo(X(tIb.x), Y(tIb.y)); ctx.closePath(); ctx.fill();
    const tE = Number.isFinite(P.Xe) ? foot(P.Xe, P.Xe > P.a ? -P.phiE : P.phiE, P.a, 1) : { x: P.a, y: P.Rb };
    const xEnd = Number.isFinite(P.Xe) && P.Xe > P.a ? Math.min(P.Xe, P.L) : P.L;
    ctx.fillStyle = C.umbra;
    ctx.beginPath(); ctx.moveTo(X(tE.x), Y(tE.y)); ctx.lineTo(X(xEnd), Y(P.extY(xEnd))); ctx.lineTo(X(xEnd), Y(-P.extY(xEnd))); ctx.lineTo(X(tE.x), Y(-tE.y)); ctx.closePath(); ctx.fill();
    if (P.rhoA > 0) {
      ctx.fillStyle = C.anti;
      ctx.beginPath(); ctx.moveTo(X(P.Xe), yc); ctx.lineTo(xS, Y(P.rhoA)); ctx.lineTo(xS, Y(-P.rhoA)); ctx.closePath(); ctx.fill();
    }
    // 公切線（光線）
    const xStartE = P.Rs > 0 ? 0 : 0;
    for (const s of [1, -1]) {
      // 內公切線：從光源一側經球的另一側
      const fs = P.Rs > 0 ? foot(P.Xi, s * P.phiI, 0, P.Rs) : { x: 0, y: 0 };
      api.strokeSegment(ctx, { x: X(fs.x), y: Y(fs.y) }, { x: xS, y: Y(s * P.intY(P.L)) }, C.int, 1.6, [7, 4]);
      // 外公切線
      let fe;
      if (!Number.isFinite(P.Xe)) fe = { x: xStartE, y: s * P.Rs };
      else fe = P.Rs > 0 ? foot(P.Xe, (P.Xe > P.a ? -1 : 1) * s * P.phiE, 0, P.Rs) : { x: 0, y: 0 };
      api.strokeSegment(ctx, { x: X(fe.x), y: Y(fe.y) }, { x: xS, y: Y(s * P.extY(P.L)) }, C.ext, 2);
    }
    // 光源
    if (P.Rs > 0) {
      const g = ctx.createRadialGradient(X(0), yc, 0, X(0), yc, P.Rs * k + 14);
      g.addColorStop(0, 'rgba(253,224,71,.55)'); g.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(0), yc, P.Rs * k + 14, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = C.src; ctx.strokeStyle = C.srcEdge; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(X(0), yc, Math.max(2, P.Rs * k), 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = C.srcEdge; ctx.beginPath(); ctx.arc(X(0), yc, 4.5, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = C.srcEdge; ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) { const t = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(X(0) + 7 * Math.cos(t), yc + 7 * Math.sin(t)); ctx.lineTo(X(0) + 12 * Math.cos(t), yc + 12 * Math.sin(t)); ctx.stroke(); }
    }
    // 球
    const bg = ctx.createRadialGradient(X(P.a) - P.Rb * k * 0.4, yc - P.Rb * k * 0.4, 1, X(P.a), yc, P.Rb * k);
    bg.addColorStop(0, '#94a3b8'); bg.addColorStop(1, C.ball);
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(X(P.a), yc, Math.max(2, P.Rb * k), 0, 2 * Math.PI); ctx.fill();
    // 屏幕
    ctx.fillStyle = C.screen; ctx.fillRect(xS, r.y + 30, 5, r.h - 40);
    // 本影錐頂
    if (Number.isFinite(P.Xe) && P.Xe > P.a && P.Xe < P.L + 40 / k) {
      ctx.fillStyle = C.ext; ctx.beginPath(); ctx.arc(X(P.Xe), yc, 3.5, 0, 2 * Math.PI); ctx.fill();
      tag(ctx, '本影錐頂', X(P.Xe), yc + 20, C.ext);
    }
    // 探測點 P
    const py = clamp(Y(P.py), r.y + 30, r.y + r.h - 10);
    ctx.fillStyle = C.probe; ctx.beginPath(); ctx.arc(xS + 2.5, py, 6, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    tag(ctx, 'P', xS + 16, py, C.probe, 'left');
    // 屏上區域標籤
    const lx = xS - 8;
    if (P.rhoU * k > 14) tag(ctx, '本影', lx, yc, '#1e293b', 'right');
    if (P.rhoA * k > 14) tag(ctx, '偽本影', lx, yc, '#6d28d9', 'right');
    const pm = (Math.max(P.rhoU, P.rhoA) + P.rhoP) / 2;
    if (Y(pm) > r.y + 40 && (P.rhoP - Math.max(P.rhoU, P.rhoA)) * k > 14) tag(ctx, '半影', lx, Y(pm), C.axis, 'right');
    if (P.Rs <= 0) tag(ctx, '點光源：沒有半影', X(0) + 10, yc - 26, C.srcEdge, 'left');
    else tag(ctx, compact ? '光源' : `光源 Ds = ${fmt(P.Ds)} cm`, X(0), Y(P.Rs) - 16, C.srcEdge, compact ? 'left' : 'center');
    tag(ctx, compact ? '球' : `不透明球 Db = ${fmt(P.Db)} cm`, X(P.a), Y(P.Rb) - 16, C.ball);
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '側視圖（同比例）' : '側視圖（同比例）：公切線圍出本影與半影');
    // 距離
    const yd = r.y + r.h - 16;
    const dim = (xa, xb, s) => {
      api.strokeSegment(ctx, { x: xa, y: yd }, { x: xb, y: yd }, C.axis, 1.1);
      api.strokeSegment(ctx, { x: xa, y: yd - 5 }, { x: xa, y: yd + 5 }, C.axis, 1.1);
      api.strokeSegment(ctx, { x: xb, y: yd - 5 }, { x: xb, y: yd + 5 }, C.axis, 1.1);
      tag(ctx, s, (xa + xb) / 2, yd, C.axis);
    };
    dim(X(0), X(P.a), `a = ${fmt(P.a, 0)} cm`);
    dim(X(P.a), xS, `L₂ = ${fmt(P.L2, 0)} cm`);
  }
  // 從點 (X0, 0) 出發、斜率角 phi 的直線上，離圓心 (cx, 0) 最近的點（相切時即切點）
  function foot(X0, phi, cx) {
    const ux = Math.cos(phi), uy = Math.sin(phi);
    const t = (cx - X0) * ux;
    return { x: X0 + t * ux, y: t * uy };
  }

  // ---------- 屏上「可見光源比例」分布 ----------
  function graphRange(P) { return Math.max(1.3 * P.rhoP, Math.abs(P.py) + 4, 10); }
  function drawProfile(ctx, P, r, compact) {
    panel(ctx, r, compact ? '屏上各點看到光源的比例' : '屏上各點看得到光源的比例（亮度分布）');
    const pad = { l: 44, r: 14, t: 36, b: 34 };
    const Ym = graphRange(P);
    const XX = y => r.x + pad.l + (r.w - pad.l - pad.r) * (y + Ym) / (2 * Ym);
    const YY = f => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * f;
    // 區域底色
    const band = (y1, y2, col) => { ctx.fillStyle = col; ctx.fillRect(XX(y1), YY(1), XX(y2) - XX(y1), YY(0) - YY(1)); };
    band(-Math.min(P.rhoP, Ym), Math.min(P.rhoP, Ym), 'rgba(100,116,139,.10)');
    if (P.rhoU > 0) band(-P.rhoU, P.rhoU, 'rgba(30,41,59,.16)');
    if (P.rhoA > 0) band(-P.rhoA, P.rhoA, 'rgba(124,58,237,.12)');
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let f = 0; f <= 1.0001; f += 0.25) { ctx.beginPath(); ctx.moveTo(XX(-Ym), YY(f)); ctx.lineTo(XX(Ym), YY(f)); ctx.stroke(); text(ctx, `${Math.round(f * 100)}%`, XX(-Ym) - 5, YY(f), C.axis, 12, 'right'); }
    const st = niceStep(2 * Ym, compact ? 4 : 8);
    for (let y = Math.ceil(-Ym / st) * st; y <= Ym; y += st) {
      ctx.beginPath(); ctx.moveTo(XX(y), YY(0)); ctx.lineTo(XX(y), YY(1)); ctx.stroke();
      if (XX(y) < r.x + r.w - 60) text(ctx, fmt(y, 0), XX(y), r.y + r.h - 24, C.axis, 12, 'center');
    }
    text(ctx, '屏上位置 y（cm）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    ctx.strokeStyle = C.curve; ctx.lineWidth = 2.6; ctx.beginPath();
    const N = 360;
    for (let i = 0; i <= N; i++) { const y = -Ym + 2 * Ym * i / N; const f = viewFrom(P, y).f; i ? ctx.lineTo(XX(y), YY(f)) : ctx.moveTo(XX(y), YY(f)); }
    ctx.stroke();
    // 區域文字
    if (P.rhoU > 0 && XX(P.rhoU) - XX(-P.rhoU) > 34) tag(ctx, '本影', XX(0), YY(0.12), '#1e293b');
    if (P.rhoA > 0 && XX(P.rhoA) - XX(-P.rhoA) > 46) tag(ctx, '偽本影', XX(0), YY(0.2), '#6d28d9');
    const pm = (Math.max(P.rhoU, P.rhoA) + P.rhoP) / 2;
    if (P.Rs > 0 && XX(P.rhoP) - XX(Math.max(P.rhoU, P.rhoA)) > 30) { tag(ctx, '半影', XX(pm), YY(0.62), C.axis); tag(ctx, '半影', XX(-pm), YY(0.62), C.axis); }
    // 探測點
    ctx.fillStyle = C.probe; ctx.beginPath(); ctx.arc(XX(P.py), YY(P.view.f), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  // ---------- 正面看屏幕 ----------
  function drawFace(ctx, P, r, compact) {
    panel(ctx, r, compact ? '正面看屏幕' : '正面看屏幕上的影子');
    const sz = Math.min(r.w - 20, r.h - 44);
    const box = { x: r.x + (r.w - sz) / 2, y: r.y + 32, w: sz, h: sz };
    const Ym = graphRange(P);
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const N = Math.round(sz * dpr);
    const key = P.key + '|' + N + '|' + Ym.toFixed(3);
    if (cache.key !== key) {
      const lut = new Float32Array(512);
      const rMax = Ym * Math.SQRT2;
      for (let i = 0; i < 512; i++) lut[i] = viewFrom(P, rMax * i / 511).f;
      const cv = document.createElement('canvas'); cv.width = cv.height = N;
      const c2 = cv.getContext('2d'), im = c2.createImageData(N, N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = (i + 0.5) / N * 2 * Ym - Ym, y = (j + 0.5) / N * 2 * Ym - Ym;
        const f = lut[Math.min(511, Math.round(Math.hypot(x, y) / rMax * 511))];
        const o = 4 * (j * N + i);
        im.data[o] = 38 + 217 * f; im.data[o + 1] = 44 + 204 * f; im.data[o + 2] = 56 + 168 * f; im.data[o + 3] = 255;
      }
      c2.putImageData(im, 0, 0);
      cache.key = key; cache.face = cv;
    }
    ctx.drawImage(cache.face, box.x, box.y, box.w, box.h);
    ctx.strokeStyle = C.frame; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    const py = box.y + box.h / 2 - P.py / Ym * box.h / 2;
    ctx.fillStyle = C.probe; ctx.beginPath(); ctx.arc(box.x + box.w / 2, py, 5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    tag(ctx, 'P', box.x + box.w / 2 + 10, py, C.probe, 'left');
  }

  // ---------- 從 P 點看光源 ----------
  function drawProbe(ctx, P, r, compact) {
    panel(ctx, r, compact ? '從 P 看光源' : '從屏上 P 點回頭看光源');
    const sz = Math.min(r.w - 20, r.h - 64);
    const box = { x: r.x + (r.w - sz) / 2, y: r.y + 32, w: sz, h: sz };
    ctx.fillStyle = '#e0f2fe'; ctx.fillRect(box.x, box.y, box.w, box.h);
    const v = P.view;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    const ref = Math.max(v.as, v.ab * 0.75, 1e-6);
    const k = sz * 0.3 / ref;
    ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
    if (P.Rs > 0) {
      ctx.fillStyle = C.src; ctx.beginPath(); ctx.arc(cx, cy, v.as * k, 0, 2 * Math.PI); ctx.fill();
    } else {
      ctx.fillStyle = C.srcEdge; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.fillStyle = 'rgba(51,65,85,.94)'; ctx.beginPath(); ctx.arc(cx, cy + v.del * k, v.ab * k, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = C.frame; ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    const reg = region(P, v.f, P.py);
    text(ctx, `可見 ${(v.f * 100).toFixed(0)}% → ${reg}`, r.x + r.w / 2, r.y + r.h - 16, C.probe, 13, 'center', 'middle', 'bold ');
  }

  const PRESETS = {
    'shadow-p-point': [0, 10, 60, 60, 4],
    'shadow-p-bulb': [16, 12, 60, 60, 9],
    'shadow-p-far': [20, 8, 50, 150, 2],
    'shadow-p-big': [6, 20, 60, 100, 14]
  };
  const IDS = ['shadow-ds', 'shadow-db', 'shadow-a', 'shadow-l2', 'shadow-probe'];

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>影子：本影與半影</h2>
  <p class="module-copy">光沿直線前進，被不透明物體擋住就形成影子。光源有大小時，屏上有完全看不到光源的<strong>本影</strong>，和只看到部分光源的<strong>半影</strong>；點光源的影子邊緣清晰、沒有半影。光源比物體大且屏幕夠遠時，本影消失，中央變成看得到一圈亮環的<strong>偽本影</strong>。</p></div>
  <div class="legend" aria-label="影子圖例">
    <span style="color:#ca8a04"><i class="dot" style="background:#facc15"></i>光源</span>
    <span class="blue"><i class="dot"></i>外公切線（本影邊界）</span>
    <span style="color:#3b82f6"><i class="dot" style="background:#60a5fa"></i>內公切線（半影外緣）</span>
    <span style="color:#1e293b"><i class="dot" style="background:#334155"></i>本影</span>
    <span style="color:#64748b"><i class="dot" style="background:#94a3b8"></i>半影</span>
    <span class="purple"><i class="dot"></i>偽本影</span>
    <span class="red"><i class="dot"></i>屏上觀察點 P</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="shadow-b1">本影<small></small></div>
  <div class="badge" id="shadow-b2">半影<small></small></div>
  <div class="badge" id="shadow-b3">本影錐<small></small></div>
  <div class="badge" id="shadow-b4">P 點<small></small></div>
</div>
<div class="plot-wrap"><canvas id="shadow-canvas" role="img" aria-label="光源、不透明球與屏幕的側視圖，公切線圍出本影與半影；下方為屏上可見光源比例分布、正面看到的影子，以及從屏上一點回頭看到的光源被遮住的情形。"></canvas></div>
<div class="controls">
  <div class="control"><label for="shadow-ds">光源直徑 Ds：<span id="shadow-ds-out">16 cm</span></label>
    <input id="shadow-ds" type="range" min="0" max="40" step="0.5" value="16"></div>
  <div class="control"><label for="shadow-db">球直徑 Db：<span id="shadow-db-out">12 cm</span></label>
    <input id="shadow-db" type="range" min="2" max="30" step="0.5" value="12"></div>
  <div class="control"><label for="shadow-a">光源到球 a：<span id="shadow-a-out">60 cm</span></label>
    <input id="shadow-a" type="range" min="30" max="150" step="1" value="60"></div>
  <div class="control"><label for="shadow-l2">球到屏幕 L₂：<span id="shadow-l2-out">60 cm</span></label>
    <input id="shadow-l2" type="range" min="10" max="250" step="1" value="60"></div>
  <div class="control"><label for="shadow-probe">屏上觀察點 P 的高度 y：<span id="shadow-probe-out">9 cm</span></label>
    <input id="shadow-probe" type="range" min="-100" max="100" step="0.5" value="9"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="shadow-p-point">點光源：影子清晰</button>
  <button type="button" class="preset active" id="shadow-p-bulb">大燈泡：本影＋半影</button>
  <button type="button" class="preset" id="shadow-p-far">屏幕很遠：本影消失（偽本影）</button>
  <button type="button" class="preset" id="shadow-p-big">物體比光源大</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「點光源」：只有一條邊界光線，影子邊緣銳利。再把光源直徑拉大：從光源上緣、下緣各畫一條與球相切的光線，外公切線圍出的區域完全看不到光源（本影），內外公切線之間只看得到部分光源（半影）。拖動 P 點，右下小圖顯示從 P 回頭看光源被球遮住多少——這就是日食時地面上的人看到的情形。</p>
  <p><strong>強調：</strong>半影環寬度 <span data-latex="\approx D_s\dfrac{L_2}{a}"></span>：光源越大、屏越遠越寬，影子越模糊。光源比物體大時本影是一個會收斂的錐，屏幕放到錐頂之後本影消失，中央看到光源露出一圈亮環（偽本影），對應日環食；月球的本影錐長約 37 萬 km，恰好與地月距離相近，所以有時日全食、有時日環食。</p>
</section>
<style>#shadow-canvas{height:min(72vh,620px);min-height:520px}
@media (max-width:760px){#shadow-canvas{height:710px;min-height:700px}}</style>`,

    init(api) {
      const mark = id => document.querySelectorAll('#panel-shadow .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => { IDS.forEach((k, i) => { api.$(k).value = String(vals[i]); }); mark(id); api.redraw(); });
      }
      for (const id of IDS) api.$(id).addEventListener('input', () => mark(null));
    },

    playback() { return 1; },

    draw(api) {
      const P = readParams(api);
      api.setText('shadow-ds-out', P.Ds === 0 ? '0（點光源）' : `${fmt(P.Ds)} cm`);
      api.setText('shadow-db-out', `${fmt(P.Db)} cm`);
      api.setText('shadow-a-out', `${fmt(P.a, 0)} cm`);
      api.setText('shadow-l2-out', `${fmt(P.L2, 0)} cm`);
      api.setText('shadow-probe-out', `${fmt(P.py)} cm`);

      const b = (id, html) => { api.$(id).innerHTML = html; };
      if (P.rhoA > 0) b('shadow-b1', `本影消失：偽本影直徑 ${(2 * P.rhoA).toFixed(1)} cm<small>屏幕在本影錐頂之後，中央看到光源的亮環</small>`);
      else b('shadow-b1', `本影直徑 ${(2 * P.rhoU).toFixed(1)} cm<small>${api.math('\\approx\\dfrac{D_b L-D_s L_2}{a}')}，L = a + L₂（外公切線）</small>`);
      if (P.Rs <= 0) b('shadow-b2', `半影寬度 0<small>點光源：只有一條邊界，影子邊緣清晰</small>`);
      else b('shadow-b2', `半影環寬 ${(P.rhoP - Math.max(P.rhoU, P.rhoA)).toFixed(1)} cm<small>${api.math('\\approx D_s\\dfrac{L_2}{a}')}；半影外徑 ${(2 * P.rhoP).toFixed(1)} cm</small>`);
      if (P.Rs > P.Rb) b('shadow-b3', `本影錐長 ${P.cone.toFixed(1)} cm<small>由球心量起 ${api.math('=a\\dfrac{D_b}{D_s-D_b}')}；${P.cone < P.L2 ? '比 L₂ 短 → 屏上無本影' : '比 L₂ 長 → 屏上有本影'}</small>`);
      else b('shadow-b3', `本影錐不收斂<small>${P.Rs === 0 ? '點光源：影子隨距離等比例放大' : '光源不比球大：本影越遠越大'}</small>`);
      b('shadow-b4', `P 點：${region(P, P.view.f, P.py)}<small>看得到光源的 ${(P.view.f * 100).toFixed(1)}%（兩圓面重疊計算）</small>`);

      const { ctx, w, h } = api.resizeCanvas(api.$('shadow-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, prof, face, probe;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 230 };
        prof = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: 220 };
        const sw = (w - 20) / 2, sy = prof.y + prof.h + 8;
        face = { x: 6, y: sy, w: sw, h: h - sy - 8 };
        probe = { x: 14 + sw, y: sy, w: sw, h: h - sy - 8 };
      } else {
        const sh = Math.round(h * 0.54);
        scene = { x: 8, y: 8, w: w - 16, h: sh };
        const by = sh + 18, bh = h - by - 8;
        const sq = Math.min(bh, 260);
        probe = { x: w - 8 - sq, y: by, w: sq, h: bh };
        face = { x: probe.x - 10 - sq, y: by, w: sq, h: bh };
        prof = { x: 8, y: by, w: face.x - 18, h: bh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, scene, compact);
      ctx.restore();
      drawProfile(ctx, P, prof, compact);
      drawFace(ctx, P, face, compact);
      drawProbe(ctx, P, probe, compact);
    }
  };
})();
