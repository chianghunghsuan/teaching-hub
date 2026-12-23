// α 粒子散射：從金箔一路放大到原子核（國中概念版）。
// ① 實驗裝置（示意）：散射角依拉塞福公式抽樣：撞擊參數 b 在面積上均勻（b ≤ B_MAX），θ = 2 arctan(d₀/2b)；
//    d₀ = kZ₁Z₂e²/K = 1.44 MeV·fm × 2 × 79 / 5 MeV = 45.5 fm。B_MAX 取成讓 θ > 90° 的比例 = 1/2000
//    （真實的蓋革–馬士登實驗約 1/8000，這裡多畫一些，才不用等太久）。湯姆森模型：瑞利分布 σ = 1°。
// ② 金箔裡的原子（示意）：金原子最近距離 0.288 nm（= 1 單位），排 4 層。α 以數值積分運動（m = 1、v₀ = 1）：
//    拉塞福：原子核點電荷斥力 K/r²，K = D0V/2（正面撞最近距離 D0V），r > 0.04 起逐漸被電子屏蔽、0.08 外為 0。
//    原子核的大小與作用範圍都放大很多倍（真實原子核只有原子直徑的約 1/20000），否則畫不出來。
//    湯姆森：同樣的正電荷均勻散布在半徑 0.5 的球內，球內斥力 K·r/R³、球外 0（整顆原子為中性）。
// ③ 一個原子核附近（真實比例，fm）：點電荷庫侖斥力的雙曲線軌跡，tan(θ/2) = d₀/(2b)。
(() => {
  const ID = 'alphagold';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const D0 = 1.44 * 2 * 79 / 5;                 // fm
  const B_MAX = D0 / 2 * Math.sqrt(2000);       // fm
  const NN = 0.288;                             // nm：金原子最近距離（第②視角的 1 單位）
  const D0V = 0.002, KV = D0V / 2, RC = 0.04;   // 第②視角：放大的原子核作用（單位）
  const COLS = [-1.299, -0.433, 0.433, 1.299], OFF = [0, 0.5, 0, 0.5];
  const RN = 7.0;                               // fm：金原子核半徑
  const ATOM_FM = 1.44e5;                       // fm：金原子半徑約 0.144 nm
  const VIEWS = ['lab', 'atoms', 'nucleus'];
  const C = {
    alpha: '#2563eb', faint: 'rgba(37,99,235,.30)', back: '#dc2626', nucleus: '#ca8a04', cloud: '251,191,36',
    pudding: '244,114,182', ink: '#1f2933', axis: '#475569', frame: '#cbd5e1', muted: '#64748b', grid: '#e2e8f0', flash: '#16a34a'
  };

  // ---------- 狀態 ----------
  let lastT = null, carry1 = 0, carry2 = 0, key1 = '';
  let parts1 = [], trails1 = [], flashes = [], counts = { n: 0, small: 0, mid: 0, back: 0 };
  let parts2 = [], trails2 = [], key2 = '';
  let aimCache = { key: '', res: null }, curveCache = { key: '', pts: null };
  let prevView = null, anim = null, chips = [];

  // ---------- 小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
  }
  function halo(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '700 ') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function panel(ctx, r, title, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
    if (title) text(ctx, title, r.x + 12, r.y + 16, C.axis, 13, 'left', 'middle', '700 ');
  }
  function wrap(ctx, s, maxW) {
    const tokens = s.match(/[A-Za-z0-9.,%°√×⁰¹²³⁴⁵⁶⁷⁸⁹⁻/=+\-·~]+|\s+|./gu) || [];
    const lines = []; let cur = '';
    for (const t of tokens) {
      if (ctx.measureText(cur + t).width > maxW && cur.trim()) { lines.push(cur); cur = t.trimStart(); }
      else cur += t;
    }
    if (cur.trim()) lines.push(cur);
    return lines;
  }
  function para(ctx, s, x, y, maxW, color, size = 13, lh = 19) {
    ctx.font = `${size}px ${FONT}`;
    const lines = wrap(ctx, s, maxW);
    lines.forEach((ln, i) => text(ctx, ln, x, y + i * lh, color, size, 'left', 'top'));
    return y + lines.length * lh;
  }
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  const ease = u => u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);

  function params(api) {
    return {
      view: api.$('as-view').value, model: api.$('as-model').value,
      aim: api.number('as-aim'), b: api.number('as-b'),
      trails: api.$('as-trails').checked, stream: api.$('as-stream').checked
    };
  }
  function sampleTheta(model) {
    const u = 1 - Math.random();
    if (model === 'thomson') return 1 * DEG * Math.sqrt(-2 * Math.log(u));
    return 2 * Math.atan(D0 / (2 * B_MAX * Math.sqrt(u)));
  }
  function clearAll() {
    parts1 = []; trails1 = []; flashes = []; counts = { n: 0, small: 0, mid: 0, back: 0 };
    parts2 = []; trails2 = [];
  }

  // ---------- 第②視角：數值積分 ----------
  function taper(r) { return r < RC ? 1 : r < 2 * RC ? Math.cos((r - RC) / RC * Math.PI / 2) ** 2 : 0; }
  function nearest(x, y, reach) {
    let best = null;
    for (let j = 0; j < COLS.length; j++) {
      const dx = x - COLS[j];
      if (Math.abs(dx) > reach) continue;
      const ky = Math.round(y - OFF[j]) + OFF[j], dy = y - ky, r = Math.hypot(dx, dy);
      if (!best || r < best.r) best = { r, dx, dy };
    }
    return best;
  }
  function accel(model, x, y) {
    if (model === 'thomson') {
      const n = nearest(x, y, 0.5);
      if (!n || n.r >= 0.5) return [0, 0, 1];
      const f = KV / 0.125;                          // K r / R³，R = 0.5
      return [f * n.dx, f * n.dy, 1];
    }
    const n = nearest(x, y, 2 * RC);
    if (!n || n.r >= 2 * RC) return [0, 0, 1];
    const r = Math.max(n.r, 1e-6), f = KV / (r * r) * taper(r) / r;
    return [f * n.dx, f * n.dy, r];
  }
  function trace(model, y0, xL, xR, yLim) {
    let x = xL, y = y0, vx = 1, vy = 0;
    const pts = [{ x, y, s: 0 }];
    let s = 0, lx = x, ly = y, rmin = Infinity, px = x, py = y;
    let [ax, ay, rn] = accel(model, x, y);
    for (let i = 0; i < 60000; i++) {
      const ds = model === 'thomson' ? 0.01 : Math.max(1e-5, Math.min(0.01, 0.05 * rn));
      const sp = Math.hypot(vx, vy), dt = ds / sp;
      vx += ax * dt / 2; vy += ay * dt / 2;
      x += vx * dt; y += vy * dt;
      [ax, ay, rn] = accel(model, x, y);
      vx += ax * dt / 2; vy += ay * dt / 2;
      if (rn < rmin) { rmin = rn; px = x; py = y; }
      const d = Math.hypot(x - lx, y - ly);
      if (d > 0.012) { s += d; pts.push({ x, y, s }); lx = x; ly = y; }
      if (x > xR || x < xL - 0.05 || Math.abs(y) > yLim) break;
    }
    s += Math.hypot(x - lx, y - ly); pts.push({ x, y, s });
    return { pts, L: s, theta: Math.atan2(vy, vx), rmin, px, py };
  }
  function along(res, s) {
    const p = res.pts;
    if (s >= res.L) return p[p.length - 1];
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
    const a = p[lo], b = p[hi], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }
  // 入射直線離最近原子核的距離（單位）
  function missDistance(y0) {
    let m = Infinity;
    for (let j = 0; j < COLS.length; j++) { const ky = Math.round(y0 - OFF[j]) + OFF[j]; m = Math.min(m, Math.abs(y0 - ky)); }
    return m;
  }
  // 偏轉角對入射位置（近似：取各層原子核中偏最多的一次）
  function curve(model) {
    if (curveCache.key === model) return curveCache.pts;
    const pts = [];
    const N = 1200, lo = -0.30, hi = 0.30;
    const th1 = b => model === 'thomson' ? (b < 0.5 ? KV / 0.125 * 2 * b * Math.sqrt(0.25 - b * b) : 0) : 2 * Math.atan(D0V / (2 * Math.max(b, 1e-6))) * taper(b);
    const at = a => {
      const y0 = a / NN;
      let best = 0;
      for (let j = 0; j < COLS.length; j++) { const ky = Math.round(y0 - OFF[j]) + OFF[j]; best = Math.max(best, th1(Math.abs(y0 - ky))); }
      return best / DEG;
    };
    for (let i = 0; i <= N; i++) { const a = lo + (hi - lo) * i / N; pts.push({ a, th: at(a) }); }
    // 補上每個原子核正對的位置（尖峰）
    for (let j = 0; j < COLS.length; j++) for (let k = -2; k <= 2; k++) {
      const a = (k + OFF[j]) * NN;
      if (a < lo || a > hi) continue;
      for (const d of [-0.0012, -0.0006, -0.0003, -0.00012, 0, 0.00012, 0.0003, 0.0006, 0.0012]) pts.push({ a: a + d, th: at(a + d) });
    }
    pts.sort((p, q) => p.a - q.a);
    curveCache = { key: model, pts };
    return pts;
  }

  // ---------- 第③視角：雙曲線 ----------
  function hyperPoint(F, a, ecc, b, theta, sgn) {
    const X = -a * (Math.cosh(F) + ecc), Y = b * Math.sinh(F);
    const rho = (theta - Math.PI) / 2, c = Math.cos(rho), s = Math.sin(rho);
    return { x: X * c - Y * s, y: sgn * (X * s + Y * c) };
  }
  function makePath(b, Rv) {
    const bb = Math.max(0.3, Math.abs(b)), sgn = b < 0 ? -1 : 1;
    const a = D0 / 2, ecc = Math.sqrt(1 + (2 * bb / D0) ** 2), theta = 2 * Math.atan(D0 / (2 * bb));
    const Fv = Math.acosh(Math.max(1, (Rv / a - 1) / ecc));
    const pts = [];
    for (let i = 0; i <= 200; i++) pts.push(hyperPoint(-Fv + 2 * Fv * i / 200, a, ecc, bb, theta, sgn));
    return { bb, sgn, ecc, theta, Fv, tauV: ecc * Math.sinh(Fv) + Fv, pts, rmin: a * (1 + ecc) };
  }
  function solveF(tau, ecc) {
    let F = Math.asinh(tau / (ecc + 1));
    for (let i = 0; i < 40; i++) { const g = ecc * Math.sinh(F) + F - tau, d = ecc * Math.cosh(F) + 1, dF = g / d; F -= dF; if (Math.abs(dF) < 1e-10) break; }
    return F;
  }

  // ---------- 版面 ----------
  function layout(w, h) {
    const compact = w < 680, pad = 10, top = compact ? 46 : 50;
    let scene, side;
    if (compact) {
      scene = { x: pad, y: top, w: w - 2 * pad, h: 380 };
      side = { x: pad, y: scene.y + scene.h + pad, w: w - 2 * pad, h: h - (scene.y + scene.h + 2 * pad) };
    } else {
      const sw = Math.round(w * 0.63);
      scene = { x: pad, y: top, w: sw - pad, h: h - top - pad };
      side = { x: sw + pad, y: top, w: w - sw - 2 * pad, h: h - top - pad };
    }
    return { compact, scene, side };
  }
  function labGeom(r) {
    const fx = r.x + r.w * 0.58, fy = r.y + 30 + (r.h - 30) / 2;
    const Rs = Math.min(r.w * 0.38, (r.h - 70) / 2);
    return { fx, fy, Rs, sx: fx - Rs * 0.78 };
  }
  function atomGeom(r) {
    const u = Math.min(r.w / 5.6, (r.h - 44) / 4.2);
    return { u, cx: r.x + r.w / 2, cy: r.y + 26 + (r.h - 26) / 2, xv: r.w / (2 * u), yv: (r.h - 30) / (2 * u) };
  }
  function focusOf(view, r) {
    if (view === 'lab') { const g = labGeom(r); return { x: g.fx, y: g.fy }; }
    if (view === 'atoms') { const g = atomGeom(r); return { x: g.cx + COLS[0] * g.u, y: g.cy }; }
    return { x: r.x + r.w * 0.55, y: r.y + r.h / 2 };
  }

  // ---------- 頂端：尺度階梯 ----------
  function drawLadder(ctx, w, view, compact) {
    chips = [];
    let names = compact ? ['① 實驗裝置', '② 原子', '③ 原子核'] : ['① 實驗裝置（約 10 cm）', '② 金箔裡的原子（約 10⁻¹⁰ m）', '③ 一個原子核（約 10⁻¹⁴ m）'];
    let steps = compact ? ['×5000萬', '×5000'] : ['放大約 5000 萬倍 →', '再放大約 5000 倍 →'];
    ctx.font = `700 13px ${FONT}`;
    const avail = w - 60;                     // 右上角留給全螢幕按鈕
    let gaps, ws, total;
    const measure = () => {
      gaps = steps.map(s => ctx.measureText(s).width + 12);
      ws = names.map(n => ctx.measureText(n).width + 20);
      total = ws.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0);
    };
    measure();
    if (total > avail) { steps = ['→', '→']; measure(); }
    if (total > avail) { names = ['①裝置', '②原子', '③原子核']; measure(); }
    let x = Math.max(8, Math.min((w - total) / 2, avail - total + 8));
    const y = compact ? 8 : 10, hh = 30;
    names.forEach((n, i) => {
      const on = VIEWS[i] === view;
      ctx.fillStyle = on ? '#1d4ed8' : '#f1f5f9'; ctx.strokeStyle = on ? '#1d4ed8' : C.frame; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(x, y, ws[i], hh, 15); ctx.fill(); ctx.stroke();
      text(ctx, n, x + ws[i] / 2, y + hh / 2, on ? '#ffffff' : C.axis, 13, 'center', 'middle', '700 ');
      chips.push({ x, y, w: ws[i], h: hh, view: VIEWS[i] });
      x += ws[i];
      if (i < steps.length) { text(ctx, steps[i], x + gaps[i] / 2, y + hh / 2, C.muted, compact ? 12 : 13, 'center', 'middle', ''); x += gaps[i]; }
    });
  }

  // ---------- ① 實驗裝置 ----------
  function drawLab(api, ctx, r, P, now, compact) {
    panel(ctx, r, compact ? '實驗裝置（俯視示意）' : '① 實驗裝置（俯視示意，不依比例）');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    const { fx, fy, Rs, sx } = labGeom(r);
    // 螢光幕
    ctx.strokeStyle = 'rgba(22,163,74,.25)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(fx, fy, Rs, 0, TAU); ctx.stroke();
    for (const d of [0, 30, 60, 90, 120, 150, 180]) {
      const t = d * DEG;
      for (const sgn of [1, -1]) {
        if ((d === 0 || d === 180) && sgn < 0) continue;
        const ox = Math.cos(t), oy = -Math.sin(t) * sgn;
        api.strokeSegment(ctx, { x: fx + ox * (Rs - 7), y: fy + oy * (Rs - 7) }, { x: fx + ox * (Rs + 7), y: fy + oy * (Rs + 7) }, '#64748b', 1);
        if (sgn > 0 && d > 0 && d < 180) text(ctx, `${d}°`, fx + ox * (Rs + 20), fy + oy * (Rs + 16), C.axis, 12, 'center', 'middle');
      }
    }
    text(ctx, '0°', Math.min(fx + Rs + 12, r.x + r.w - 18), fy + 14, C.axis, 12, 'left', 'middle');
    text(ctx, '180°', fx - Rs - 10, fy + 16, C.axis, 12, 'right', 'middle');
    if (!compact) halo(ctx, '硫化鋅螢光幕（α 打到會閃一下）', fx, Math.min(fy + Rs + 24, r.y + r.h - 18), '#15803d', 13, 'center', 'top');
    // 放射源與準直
    ctx.fillStyle = '#64748b'; ctx.fillRect(sx - 26, fy - 16, 30, 32);
    ctx.fillStyle = '#fde68a'; ctx.fillRect(sx - 6, fy - 4, 9, 8);
    halo(ctx, compact ? '放射源' : '放射源（鉛盒）', sx - 11, fy + 22, C.axis, 13, 'center', 'top');
    api.strokeSegment(ctx, { x: sx + 4, y: fy }, { x: fx, y: fy }, 'rgba(37,99,235,.25)', 5);
    // 金箔
    const fh = Math.min(Rs * 0.36, 70);
    ctx.fillStyle = P.model === 'thomson' ? '#f472b6' : C.nucleus;
    ctx.fillRect(fx - 2, fy - fh, 4, 2 * fh);
    halo(ctx, '金箔', fx + 8, fy - fh + 2, '#854d0e', 13, 'left', 'top');
    // 放大提示
    ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 1.4;
    ctx.strokeRect(fx - 9, fy - 9, 18, 18); ctx.restore();
    halo(ctx, '放大這裡 → ②', fx + 12, fy + 16, '#1d4ed8', 13, 'left', 'top');
    // 軌跡
    for (const tr of trails1) {
      const big = Math.abs(tr.th) > Math.PI / 2;
      ctx.strokeStyle = big ? 'rgba(220,38,38,.55)' : 'rgba(37,99,235,.28)'; ctx.lineWidth = big ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Rs * Math.cos(tr.th), fy - Rs * Math.sin(tr.th)); ctx.stroke();
    }
    // 直穿的亮斑
    if (counts.n > 0) {
      const g = ctx.createRadialGradient(fx + Rs, fy, 1, fx + Rs, fy, 16);
      g.addColorStop(0, 'rgba(34,197,94,.9)'); g.addColorStop(1, 'rgba(34,197,94,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx + Rs, fy, 16, 0, TAU); ctx.fill();
    }
    // 閃光
    for (const f of flashes) {
      const life = Math.abs(f.ang) > Math.PI / 2 ? 3 : 1.2, age = now - f.t, a = Math.max(0, 1 - age / life);
      const x = fx + Rs * Math.cos(f.ang), y = fy - Rs * Math.sin(f.ang), big = Math.abs(f.ang) > Math.PI / 2;
      ctx.globalAlpha = a; ctx.fillStyle = big ? C.back : C.flash;
      ctx.beginPath(); ctx.arc(x, y, big ? 6 : 3.5, 0, TAU); ctx.fill();
      if (big) { ctx.strokeStyle = C.back; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 6 + 14 * age / life, 0, TAU); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    // 飛行中的 α
    const L1 = fx - sx, L2 = Rs, T = 1.5;
    for (const p of parts1) {
      const d = (now - p.t0) / T * (L1 + L2);
      if (d > L1 + L2) continue;
      let x, y;
      if (d < L1) { x = sx + d; y = fy; } else { const q = d - L1; x = fx + q * Math.cos(p.th); y = fy - q * Math.sin(p.th); }
      ctx.fillStyle = Math.abs(p.th) > Math.PI / 2 && d > L1 ? C.back : C.alpha;
      ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- ② 金箔裡的原子 ----------
  function drawAtoms(api, ctx, r, P, now, compact) {
    panel(ctx, r, compact ? '金箔裡的原子（示意）' : '② 金箔裡的原子（示意：原子核畫大了很多）', '#fffdf7');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y + 30, r.w, r.h - 30, 8); ctx.clip();
    const g = atomGeom(r), { u, cx, cy, xv, yv } = g;
    const S = (x, y) => ({ x: cx + x * u, y: cy - y * u });
    // 原子
    for (let j = 0; j < COLS.length; j++) {
      for (let k = Math.floor(-yv) - 1; k <= Math.ceil(yv) + 1; k++) {
        const y = k + OFF[j], p = S(COLS[j], y);
        if (P.model === 'thomson') {
          const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.5 * u);
          gr.addColorStop(0, `rgba(${C.pudding},.30)`); gr.addColorStop(1, `rgba(${C.pudding},.16)`);
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, 0.5 * u, 0, TAU); ctx.fill();
          ctx.strokeStyle = `rgba(190,24,93,.25)`; ctx.lineWidth = 1; ctx.stroke();
          for (let e = 0; e < 6; e++) {
            const a = e * TAU / 6 + j + k, rr = 0.28 * u * (0.6 + 0.4 * ((e * 7 + k) % 3) / 2);
            ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(p.x + rr * Math.cos(a), p.y + rr * Math.sin(a), Math.max(1.6, 0.025 * u), 0, TAU); ctx.fill();
          }
        } else {
          const gr = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 0.5 * u);
          gr.addColorStop(0, `rgba(${C.cloud},.20)`); gr.addColorStop(0.7, `rgba(${C.cloud},.10)`); gr.addColorStop(1, `rgba(${C.cloud},0)`);
          ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(p.x, p.y, 0.5 * u, 0, TAU); ctx.fill();
          ctx.fillStyle = C.nucleus; ctx.beginPath(); ctx.arc(p.x, p.y, compact ? 2.2 : 2.6, 0, TAU); ctx.fill();
        }
      }
    }
    // 標示
    const p0 = S(COLS[0], 0), p1 = S(COLS[2], 1);
    if (P.model === 'thomson') {
      halo(ctx, compact ? '正電荷均勻散開' : '正電荷均勻散開的原子（＋ 電子）', p1.x, p1.y - 0.5 * u - 6, '#9d174d', 13, 'center', 'bottom');
    } else {
      halo(ctx, '電子雲（原子的範圍）', p1.x, p1.y - 0.5 * u - 4, '#92400e', 13, 'center', 'bottom', '');
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(p0.x, p0.y, 11, 0, TAU); ctx.stroke(); ctx.restore();
      halo(ctx, '原子核 → ③', p0.x + 13, p0.y + 14, '#1d4ed8', 13, 'left', 'top');
    }
    // 其他 α（背景）
    for (const tr of trails2) {
      ctx.strokeStyle = 'rgba(37,99,235,.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); tr.pts.forEach((q, i) => { const c = S(q.x, q.y); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); }); ctx.stroke();
    }
    const V2 = 1.3;
    for (const p of parts2) {
      const sPos = (now - p.t0) * V2;
      if (sPos > p.res.L) continue;
      const head = along(p.res, sPos), tailS = Math.max(0, sPos - 0.6);
      ctx.strokeStyle = 'rgba(37,99,235,.30)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      let first = true;
      for (const q of p.res.pts) { if (q.s < tailS) continue; if (q.s > sPos) break; const c = S(q.x, q.y); if (first) { ctx.moveTo(c.x, c.y); first = false; } else ctx.lineTo(c.x, c.y); }
      const hc = S(head.x, head.y); if (!first) ctx.lineTo(hc.x, hc.y); ctx.stroke();
      ctx.fillStyle = 'rgba(37,99,235,.65)'; ctx.beginPath(); ctx.arc(hc.x, hc.y, 3, 0, TAU); ctx.fill();
    }
    // 瞄準的 α
    const res = aimed(P, g);
    ctx.strokeStyle = C.alpha; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
    ctx.beginPath(); res.pts.forEach((q, i) => { const c = S(q.x, q.y); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); }); ctx.stroke();
    const per = res.L + 1.2, sPos = ((now * V2) % per + per) % per;
    if (sPos <= res.L) { const q = along(res, sPos), c = S(q.x, q.y); ctx.fillStyle = C.alpha; ctx.beginPath(); ctx.arc(c.x, c.y, 5.5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
    // 入射位置標記
    const y0 = P.aim / NN, m = S(-xv, y0);
    api.drawArrow(ctx, m.x + 4, m.y, m.x + 30, m.y, C.alpha, 1);
    halo(ctx, '你瞄準的 α', m.x + 6, m.y - 8, C.alpha, 13, 'left', 'bottom');
    // 出射角
    const th = res.theta / DEG;
    const pc = S(res.px, res.py), up = res.theta >= 0 ? -1 : 1;    // 標在偏轉發生的地方（最靠近原子核處）
    const lx = Math.max(r.x + 70, Math.min(r.x + r.w - 70, pc.x + 70)), ly = Math.max(r.y + 50, Math.min(r.y + r.h - 50, pc.y - up * 0 + (up < 0 ? 42 : -42)));
    if (Math.abs(th) > 1.5) {
      ctx.font = `700 13px ${FONT}`;
      const lab = `偏轉 ${Math.abs(th).toFixed(0)}°`;
      api.drawSceneLabel(ctx, lx - (ctx.measureText(lab).width + 20) / 2, ly - 14, lab);
    }
    // 比例尺
    const bar = (0.1 / NN) * u, bx = r.x + 14, by = r.y + r.h - 14;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + bar, y: by }, C.ink, 2);
    api.strokeSegment(ctx, { x: bx, y: by - 4 }, { x: bx, y: by + 4 }, C.ink, 1.5);
    api.strokeSegment(ctx, { x: bx + bar, y: by - 4 }, { x: bx + bar, y: by + 4 }, C.ink, 1.5);
    halo(ctx, '0.1 nm', bx, by - 7, C.axis, 12, 'left', 'bottom', '');
    if (!compact) halo(ctx, '只畫 4 層原子；真實金箔約 1400 層', r.x + r.w - 12, r.y + r.h - 12, C.muted, 12, 'right', 'bottom', '');
    ctx.restore();
    return res;
  }
  function aimed(P, g) {
    const xL = -g.xv - 0.05, xR = g.xv + 0.05, yl = g.yv + 0.3;
    const k = `${P.model}|${P.aim}|${xL.toFixed(3)}|${yl.toFixed(3)}`;
    if (aimCache.key !== k) aimCache = { key: k, res: trace(P.model, P.aim / NN, xL, xR, yl) };
    return aimCache.res;
  }

  // ---------- ③ 一個原子核附近 ----------
  function drawNucleus(api, ctx, r, P, now, compact) {
    panel(ctx, r, compact ? '一個原子核附近（真實比例）' : '③ 一個金原子核附近（真實比例，1 fm = 10⁻¹⁵ m）');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y + 30, r.w, r.h - 30, 8); ctx.clip();
    const top = r.y + 40, bottom = r.y + r.h - 34;
    const s = Math.min((bottom - top) / 300, (r.w - 20) / 330);
    const cx = r.x + r.w * 0.55, cy = (top + bottom) / 2;
    const Rv = Math.hypot(r.w, r.h) / s * 0.62;
    const toC = p => ({ x: cx + p.x * s, y: cy - p.y * s });
    const speedPx = Math.max(110, r.w * 0.22);
    let out = null;
    if (P.model === 'thomson') {
      ctx.fillStyle = `rgba(${C.pudding},.10)`; ctx.fillRect(r.x, r.y + 30, r.w, r.h - 30);
      for (let i = 0; i < 9; i++) {
        const y = cy + (i - 4) * (bottom - top) / 9;
        api.strokeSegment(ctx, { x: r.x, y }, { x: r.x + r.w, y }, C.faint, 1.3);
        const x = r.x + api.positiveModulo(now * speedPx / r.w + i * 0.11, 1) * r.w;
        ctx.fillStyle = C.alpha; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
      }
      const msg = ['湯姆森模型裡沒有原子核：', '正電荷散在整個原子裡，這麼小的範圍內電力非常弱，', 'α 粒子幾乎直直穿過，不可能反彈。'];
      msg.forEach((m, i) => halo(ctx, m, r.x + r.w / 2, cy - 24 + i * 22, '#9d174d', compact ? 13 : 14, 'center', 'middle', i ? '' : '700 '));
    } else {
      const list = [];
      for (const b of [8, 20, 40, 70, 110]) { list.push(makePath(b, Rv)); list.push(makePath(-b, Rv)); }
      const hi = makePath(P.b, Rv);
      ctx.strokeStyle = C.faint; ctx.lineWidth = 1.2;
      for (const p of list) { ctx.beginPath(); p.pts.forEach((q, i) => { const c = toC(q); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); }); ctx.stroke(); }
      ctx.strokeStyle = C.alpha; ctx.lineWidth = 2.6;
      ctx.beginPath(); hi.pts.forEach((q, i) => { const c = toC(q); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); }); ctx.stroke();
      // 入射距離 b
      if (P.b > 6) {
        const xL = r.x + 30;
        api.strokeSegment(ctx, { x: xL - 10, y: cy }, { x: cx, y: cy }, '#94a3b8', 1, [3, 4]);
        api.strokeSegment(ctx, { x: xL + 20, y: cy }, { x: xL + 20, y: cy - P.b * s }, C.ink, 1.4);
        halo(ctx, `離原子核 ${P.b} fm`, xL + 26, cy - P.b * s / 2, C.ink, 13, 'left', 'middle');
      }
      // 原子核
      const rn = Math.max(4, RN * s);
      const gr = ctx.createRadialGradient(cx - rn * .3, cy - rn * .3, 1, cx, cy, rn);
      gr.addColorStop(0, '#fde68a'); gr.addColorStop(1, C.nucleus);
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, rn, 0, TAU); ctx.fill();
      halo(ctx, compact ? '金原子核（+79）' : '金原子核（帶 +79 個單位正電），半徑約 7 fm', cx + 10, cy + rn + 6, '#854d0e', 13, 'left', 'top');
      // α 動畫
      const a = D0 / 2, tauMax = Math.max(...list.map(p => p.tauV), hi.tauV), rate = speedPx / (a * s);
      const tau = api.positiveModulo(now * rate, 2 * tauMax) - tauMax;
      const dot = (p, strong) => {
        const F = solveF(tau, p.ecc);
        if (Math.abs(F) > p.Fv) return;
        const q = toC(hyperPoint(F, a, p.ecc, p.bb, p.theta, p.sgn));
        ctx.fillStyle = strong ? C.alpha : 'rgba(37,99,235,.7)';
        ctx.beginPath(); ctx.arc(q.x, q.y, strong ? 6 : 3.8, 0, TAU); ctx.fill();
        if (strong) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
      };
      for (const p of list) dot(p, false);
      dot(hi, true);
      // 偏轉角
      const th = P.b <= 0 ? 180 : hi.theta / DEG;
      const dirx = Math.cos(hi.theta), diry = -Math.sin(hi.theta);
      let lx = cx + dirx * Math.min(r.w, r.h) * 0.33, ly = cy + diry * Math.min(r.w, r.h) * 0.33;
      if (P.b <= 0) { lx = cx - Math.min(r.w * 0.28, 140); ly = cy - 26; }
      lx = Math.max(r.x + 70, Math.min(r.x + r.w - 70, lx)); ly = Math.max(r.y + 60, Math.min(r.y + r.h - 56, ly));
      ctx.font = `700 13px ${FONT}`;
      const lab = `偏轉 ${th.toFixed(0)}°`;
      api.drawSceneLabel(ctx, lx - (ctx.measureText(lab).width + 20) / 2, ly - 14, lab);
      out = { theta: th, rmin: P.b <= 0 ? D0 : hi.rmin };
    }
    // 比例尺
    const bar = 50 * s, bx = r.x + 14, by = r.y + r.h - 14;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + bar, y: by }, C.ink, 2);
    api.strokeSegment(ctx, { x: bx, y: by - 4 }, { x: bx, y: by + 4 }, C.ink, 1.5);
    api.strokeSegment(ctx, { x: bx + bar, y: by - 4 }, { x: bx + bar, y: by + 4 }, C.ink, 1.5);
    halo(ctx, '50 fm', bx, by - 7, C.axis, 12, 'left', 'bottom', '');
    ctx.restore();
    return { out, s };
  }

  // ---------- 右側：說明與圖 ----------
  function drawSideLab(ctx, r, P, compact) {
    panel(ctx, r, '螢光幕上的計數');
    const rows = [['直直穿過（< 10°）', counts.small, C.flash], ['偏了一些（10°–90°）', counts.mid, C.alpha], ['反彈回來（> 90°）', counts.back, C.back]];
    const x0 = r.x + 14, bw = r.w - 28;
    let y = r.y + 40;
    const n = Math.max(1, counts.n);
    for (const [lab, c, col] of rows) {
      text(ctx, lab, x0, y, C.ink, 13, 'left', 'top', '700 ');
      text(ctx, `${fmtInt(c)} 顆`, x0 + bw, y, col, 13, 'right', 'top', '700 ');
      y += 20;
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(x0, y, bw, 10);
      ctx.fillStyle = col; ctx.fillRect(x0, y, c > 0 ? Math.max(3, bw * c / n) : 0, 10);
      y += 22;
    }
    text(ctx, `共 ${fmtInt(counts.n)} 顆`, x0, y, C.muted, 13, 'left', 'top');
    y += 28;
    const msg = P.model === 'thomson'
      ? '湯姆森模型預測：正電荷散在整個原子裡，電力很弱，所有 α 都只偏 1° 左右，不可能反彈。'
      : '絕大多數 α 直直穿過金箔，少數偏轉，極少數甚至反彈回來。拉塞福說：這就像用大砲打一張衛生紙，砲彈卻彈回來打到自己！';
    y = para(ctx, msg, x0, y, bw, C.ink, compact ? 13 : 14, compact ? 19 : 21) + 8;
    if (P.model !== 'thomson') para(ctx, '（這裡每約 2000 顆反彈 1 顆；真實實驗大約 8000 顆才 1 顆。）', x0, y, bw, C.muted, 13, 19);
  }
  function drawSideAtoms(api, ctx, r, P, res, compact) {
    panel(ctx, r, '偏轉角和瞄準位置的關係');
    const x0 = r.x + 14, bw = r.w - 28;
    const th = Math.abs(res.theta / DEG), miss = missDistance(P.aim / NN) * NN;
    text(ctx, `你瞄準的 α 偏轉 ${th.toFixed(th < 10 ? 1 : 0)}°`, x0, r.y + 40, th > 90 ? C.back : C.alpha, 15, 'left', 'top', '700 ');
    text(ctx, P.model === 'thomson' ? '湯姆森模型：到處都只偏一點點' : `入射線離最近的原子核 ${miss < 0.0005 ? '0（正對）' : `${miss.toFixed(4)} nm`}`, x0, r.y + 62, C.ink, 13, 'left', 'top');
    // 圖
    const gx = x0 + 34, gy = r.y + 92, gw = bw - 40, gh = Math.max(110, r.h - (compact ? 240 : 210));
    const pts = curve(P.model);
    const X = a => gx + (a + 0.30) / 0.60 * gw, Y = t => gy + gh - t / 180 * gh;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (const t of [0, 90, 180]) { ctx.beginPath(); ctx.moveTo(gx, Y(t)); ctx.lineTo(gx + gw, Y(t)); ctx.stroke(); text(ctx, `${t}°`, gx - 5, Y(t), C.axis, 12, 'right', 'middle'); }
    for (const a of [-0.3, -0.15, 0, 0.15, 0.3]) text(ctx, `${a === 0 ? '0' : a.toFixed(2).replace('-', '−')}`, X(a), gy + gh + 5, C.axis, 12, 'center', 'top');
    text(ctx, '瞄準位置（nm）', gx + gw, gy + gh + 22, C.axis, 12, 'right', 'top');
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.alpha; ctx.lineWidth = 1.8; ctx.beginPath();
    pts.forEach((p, i) => { const x = X(p.a), y = Y(Math.min(180, p.th)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    // 目前位置
    const cx = X(P.aim);
    api.strokeSegment(ctx, { x: cx, y: gy }, { x: cx, y: gy + gh }, 'rgba(220,38,38,.6)', 1.2, [4, 3]);
    ctx.fillStyle = C.back; ctx.beginPath(); ctx.arc(cx, Y(Math.min(180, th)), 4.5, 0, TAU); ctx.fill();
    const msg = P.model === 'thomson'
      ? '正電荷散開時，不論從哪裡射入都只偏一點點：曲線貼在 0° 附近。'
      : '只有在原子核正前方「非常窄」的位置才會大角度偏轉（一根根尖刺），其他地方都直直穿過 → 原子裡大部分是空的。用鍵盤方向鍵可以一點一點微調。';
    para(ctx, msg, x0, gy + gh + 44, bw, C.ink, 13, 19);
  }
  function drawSideNucleus(ctx, r, P, info, compact) {
    panel(ctx, r, '離原子核愈近，偏得愈多');
    const x0 = r.x + 14, bw = r.w - 28;
    if (P.model === 'thomson') {
      para(ctx, '切回「拉塞福：原子中心有原子核」，才看得到 α 粒子被原子核彈開的軌跡。', x0, r.y + 42, bw, C.ink, 14, 21);
      return;
    }
    const th = info.out.theta;
    text(ctx, `離原子核 ${P.b} fm → 偏轉 ${th.toFixed(0)}°`, x0, r.y + 40, th > 90 ? C.back : C.alpha, 15, 'left', 'top', '700 ');
    text(ctx, `最近時距離原子核中心 ${info.out.rmin.toFixed(0)} fm`, x0, r.y + 62, C.ink, 13, 'left', 'top');
    // θ–b 圖
    const gx = x0 + 34, gy = r.y + 92, gw = bw - 40, gh = Math.max(100, r.h - (compact ? 200 : 230));
    const X = b => gx + b / 150 * gw, Y = t => gy + gh - t / 180 * gh;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (const t of [0, 90, 180]) { ctx.beginPath(); ctx.moveTo(gx, Y(t)); ctx.lineTo(gx + gw, Y(t)); ctx.stroke(); text(ctx, `${t}°`, gx - 5, Y(t), C.axis, 12, 'right', 'middle'); }
    for (const b of [0, 50, 100, 150]) text(ctx, `${b}`, X(b), gy + gh + 5, C.axis, 12, 'center', 'top');
    text(ctx, '離原子核的距離（fm）', gx + gw, gy + gh + 22, C.axis, 12, 'right', 'top');
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(gx, gy, gw, gh);
    ctx.strokeStyle = C.alpha; ctx.lineWidth = 2; ctx.beginPath();
    for (let b = 0; b <= 150; b += 0.5) { const t = b === 0 ? 180 : 2 * Math.atan(D0 / (2 * b)) / DEG; if (b) ctx.lineTo(X(b), Y(t)); else ctx.moveTo(X(b), Y(t)); }
    ctx.stroke();
    ctx.fillStyle = C.back; ctx.beginPath(); ctx.arc(X(P.b), Y(th), 4.5, 0, TAU); ctx.fill();
    // 原子有多大
    const meters = ATOM_FM * info.s * 0.0254 / 96;
    para(ctx, `如果原子核像畫面上這麼大，整個金原子（電子雲）的邊界在約 ${meters >= 10 ? meters.toFixed(0) : meters.toFixed(1)} 公尺外！原子核的直徑只有原子的約 1/20000，原子幾乎是空的。`, x0, gy + gh + 44, bw, C.ink, compact ? 13 : 14, compact ? 19 : 21);
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>α 粒子散射：發現原子核</h2>
  <p class="module-copy">拉塞福的學生用 α 粒子射向很薄的金箔：大部分直直穿過，卻有少數被彈回來。從實驗裝置開始，一路放大到金箔裡的原子、再到一個原子核，看看 α 粒子要「瞄得多準」才會被彈開，以及為什麼這證明原子中心有一個又小又重、帶正電的原子核。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>α 粒子與軌跡</span><span class="red"><i class="dot"></i>大角度反彈</span><span class="green"><i class="dot"></i>螢光幕閃光</span><span class="yellow"><i class="dot"></i>原子核</span><span style="color:#db2777"><i class="dot" style="background:#f472b6"></i>湯姆森模型的正電荷</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="as-b1">視角<small></small></div>
  <div class="badge" id="as-b2">結果<small></small></div>
  <div class="badge" id="as-b3">模型<small></small></div>
  <div class="badge" id="as-b4">結論<small></small></div>
</div>
<div class="plot-wrap"><canvas id="as-canvas" role="img" aria-label="α 粒子散射的三個尺度：實驗裝置中螢光幕上的閃光與計數、金箔裡排列的原子與 α 粒子的軌跡、以及一個金原子核附近的雙曲線軌跡與偏轉角。點上方的按鈕可以切換尺度。"></canvas></div>
<div class="controls">
  <div class="control"><label for="as-view">視角（也可以點畫面上方的按鈕）</label>
    <select id="as-view"><option value="lab" selected>① 實驗裝置</option><option value="atoms">② 放大：金箔裡的原子</option><option value="nucleus">③ 再放大：一個原子核</option></select></div>
  <div class="control"><label for="as-model">原子模型</label>
    <select id="as-model"><option value="rutherford" selected>拉塞福：原子中心有原子核</option><option value="thomson">湯姆森：葡萄乾布丁</option></select></div>
  <div class="control" data-for="atoms"><label for="as-aim">α 粒子射入位置：<span id="as-aim-out">0.0500 nm</span></label>
    <input id="as-aim" type="range" min="-0.3" max="0.3" step="0.0005" value="0.05"></div>
  <div class="control" data-for="nucleus"><label for="as-b">離原子核的距離：<span id="as-b-out">30 fm</span></label>
    <input id="as-b" type="range" min="0" max="150" step="1" value="30"></div>
  <div class="control"><label for="as-speed">播放速度：<span id="as-speed-out">1.00x</span></label>
    <input id="as-speed" type="range" min="0.1" max="4" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"as-view":"lab"}'>① 看實驗裝置</button>
  <button type="button" class="preset" data-set='{"as-view":"atoms","as-aim":0.05}'>② 從原子之間穿過</button>
  <button type="button" class="preset" data-set='{"as-view":"atoms","as-aim":0.001}'>② 擦過原子核</button>
  <button type="button" class="preset" data-set='{"as-view":"atoms","as-aim":0}'>② 正對原子核</button>
  <button type="button" class="preset" data-set='{"as-view":"nucleus","as-b":30}'>③ 原子核附近</button>
  <button type="button" class="preset" data-set='{"as-model":"thomson"}'>改用湯姆森模型</button>
  <button type="button" class="preset" id="as-clear">清除軌跡與計數</button>
</div>
<div class="checks">
  <label class="check" data-for="lab atoms"><input type="checkbox" id="as-trails" checked>保留偏轉的軌跡</label>
  <label class="check" data-for="atoms"><input type="checkbox" id="as-stream" checked>同時發射其他 α 粒子</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先在①看實驗：大部分閃光都在正前方，偶爾才有一顆被彈回來（紅色）。再切到「湯姆森模型」：所有 α 都只偏一點點，沒有任何一顆反彈，所以葡萄乾布丁模型解釋不了實驗。接著放大到②：原子之間大多是空的，α 從原子裡穿過也幾乎不偏；要把射入位置調到幾乎正對原子核（右圖的尖刺），才會大角度偏轉，這就是反彈這麼少見的原因。最後到③：真實比例下原子核只有幾 fm，α 被同樣帶正電的原子核排斥，離得愈近偏得愈多，正對時會被彈回。</p>
  <p><strong>強調：</strong>結論有三點：原子大部分是空的；正電荷和幾乎全部的質量集中在中心很小的原子核；電子在原子核外面。原子核直徑大約只有原子的 1/20000，好比把原子放大成一座體育場，原子核只像中間的一顆彈珠。</p>
  <p><strong>簡化：</strong>①的反彈比例畫成約 1/2000（真實約 1/8000）。②為了看得見，原子核畫大了幾百倍，作用範圍也放大，並假設離原子核稍遠處的電力被電子抵消；真實金箔約有上千層原子。③依真實比例（5 MeV 的 α 射向金核），只考慮庫侖斥力。拉塞福後來也用 α 粒子撞擊氮原子核打出質子，查兌克用 α 粒子撞擊鈹發現中子，這裡不畫。</p>
</section>
<style>#as-canvas{height:min(78vh,680px);min-height:580px}
@media (max-width:760px){#as-canvas{height:860px;min-height:840px}}</style>`,

    init(api) {
      api.$('as-clear').addEventListener('click', () => { clearAll(); api.redraw(); });
      api.$('as-canvas').addEventListener('pointerdown', e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left, y = e.clientY - rect.top;
        const hit = chips.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
        if (hit && api.$('as-view').value !== hit.view) {
          api.$('as-view').value = hit.view;
          api.$('as-view').dispatchEvent(new Event('change', { bubbles: true }));
          api.redraw();
        }
      });
    },

    playback(api) { return api.number('as-speed'); },

    reset() { clearAll(); lastT = null; },

    draw(api) {
      const P = params(api);
      const canvas = api.$('as-canvas');
      const now = api.time;
      let dt = lastT === null ? 0 : now - lastT;
      if (dt < 0 || dt > 0.25) dt = dt < 0 ? 0 : 0.25;
      lastT = now;

      // 切換視角：先拍下舊畫面，做放大／縮小的過場
      if (prevView && prevView !== P.view && canvas.width > 0) {
        const snap = document.createElement('canvas');
        snap.width = canvas.width; snap.height = canvas.height;
        snap.getContext('2d').drawImage(canvas, 0, 0);
        anim = { snap, from: prevView, to: P.view, start: performance.now() };
      }
      prevView = P.view;

      // 只顯示這個視角用得到的控制項
      api.$('panel-alphagold').querySelectorAll('[data-for]').forEach(el => {
        el.style.display = el.dataset.for.split(' ').includes(P.view) ? '' : 'none';
      });

      // ① 的粒子（換模型就重新計數）
      if (P.model !== key1) { key1 = P.model; parts1 = []; trails1 = []; flashes = []; counts = { n: 0, small: 0, mid: 0, back: 0 }; }
      if (P.model !== key2) { key2 = P.model; parts2 = []; trails2 = []; }
      if (P.view === 'lab') {
        carry1 += 50 * dt;
        while (carry1 >= 1) { carry1--; parts1.push({ t0: now - carry1 / 50, th: Math.min(Math.PI, sampleTheta(P.model)) * (Math.random() < .5 ? 1 : -1) }); }
        const T = 1.5;
        parts1 = parts1.filter(p => {
          if (now - p.t0 < T) return true;
          const a = Math.abs(p.th);
          counts.n++;
          if (a < 10 * DEG) counts.small++; else if (a <= 90 * DEG) counts.mid++; else counts.back++;
          if (a > 4 * DEG) flashes.push({ ang: p.th, t: now });
          if (a > 10 * DEG && P.trails) { trails1.push({ th: p.th }); if (trails1.length > 400) trails1.shift(); }
          return false;
        });
        flashes = flashes.filter(f => now - f.t < (Math.abs(f.ang) > Math.PI / 2 ? 3 : 1.2) && now >= f.t);
      }
      if (!P.trails) { trails1 = []; trails2 = []; }

      // 介面文字
      api.setText('as-aim-out', `${P.aim < 0 ? '−' : ''}${Math.abs(P.aim).toFixed(4)} nm`);
      api.setText('as-b-out', `${P.b} fm`);
      api.setText('as-speed-out', `${api.number('as-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(canvas);
      api.clearCanvas(ctx, w, h);
      const L = layout(w, h);
      drawLadder(ctx, w, P.view, L.compact);

      let aimRes = null, nucInfo = null;
      if (P.view === 'lab') { drawLab(api, ctx, L.scene, P, now, L.compact); drawSideLab(ctx, L.side, P, L.compact); }
      else if (P.view === 'atoms') {
        const g = atomGeom(L.scene);
        if (P.stream) {
          carry2 += 3.2 * dt;
          while (carry2 >= 1) {
            carry2--;
            const y0 = (Math.random() * 2 - 1) * g.yv;
            parts2.push({ t0: now, res: trace(P.model, y0, -g.xv - 0.05, g.xv + 0.05, g.yv + 0.3) });
          }
        }
        parts2 = parts2.filter(p => {
          if ((now - p.t0) * 1.3 <= p.res.L) return true;
          if (P.trails && Math.abs(p.res.theta) > 3 * DEG) { trails2.push(p.res); if (trails2.length > 60) trails2.shift(); }
          return false;
        });
        aimRes = drawAtoms(api, ctx, L.scene, P, now, L.compact);
        drawSideAtoms(api, ctx, L.side, P, aimRes, L.compact);
      } else {
        nucInfo = drawNucleus(api, ctx, L.scene, P, now, L.compact);
        drawSideNucleus(ctx, L.side, P, nucInfo, L.compact);
      }

      // 過場動畫
      if (anim) {
        const u = Math.min(1, (performance.now() - anim.start) / 750), e = ease(u);
        const zin = VIEWS.indexOf(anim.to) > VIEWS.indexOf(anim.from);
        const f = zin ? focusOf(anim.from, L.scene) : focusOf(anim.to, L.scene);
        const z = zin ? 1 + 11 * e : 1 - 0.94 * e;
        ctx.save(); ctx.globalAlpha = 1 - e;
        ctx.drawImage(anim.snap, f.x - f.x * z, f.y - f.y * z, w * z, h * z);
        ctx.restore();
        if (u >= 1) anim = null; else api.redraw();
      }

      // 徽章
      const thom = P.model === 'thomson';
      const names = { lab: ['① 實驗裝置', '尺度約 10 cm；α 從放射源射向金箔'], atoms: ['② 金箔裡的原子', '原子之間距離約 0.29 nm（10⁻¹⁰ m 等級）'], nucleus: ['③ 一個原子核', '金原子核半徑約 7 fm（1 fm = 10⁻¹⁵ m）'] };
      api.$('as-b1').innerHTML = `${names[P.view][0]}<small>${names[P.view][1]}</small>`;
      let b2 = '', b2s = '';
      if (P.view === 'lab') {
        b2 = `反彈 ${fmtInt(counts.back)} 顆／共 ${fmtInt(counts.n)} 顆`;
        b2s = counts.n ? `直直穿過 ${(100 * counts.small / counts.n).toFixed(1)}%、偏 10°–90° ${fmtInt(counts.mid)} 顆` : '開始播放後，α 會一顆顆射出';
      } else if (P.view === 'atoms') {
        const th = Math.abs(aimRes.theta / DEG);
        b2 = `瞄準的 α 偏轉 ${th.toFixed(th < 10 ? 1 : 0)}°`;
        b2s = thom ? '正電荷散開，電力很弱' : th > 90 ? '正對原子核：被彈回來！' : th > 10 ? '很靠近原子核：被推開' : '從原子核旁邊遠遠經過：幾乎不偏';
      } else if (thom) { b2 = '直直穿過'; b2s = '湯姆森模型沒有原子核'; }
      else { b2 = `距離 ${P.b} fm → 偏轉 ${nucInfo.out.theta.toFixed(0)}°`; b2s = P.b <= 0 ? '正面撞上：停下來再被推回去' : '離原子核愈近，斥力愈大、偏得愈多'; }
      api.$('as-b2').innerHTML = `${b2}<small>${b2s}</small>`;
      api.$('as-b3').innerHTML = thom ? '湯姆森：葡萄乾布丁<small>正電荷均勻散布在整個原子，電子嵌在裡面</small>'
        : '拉塞福：有核原子<small>正電荷與幾乎全部質量集中在中心的原子核</small>';
      let b4 = '', b4s = '';
      if (thom) { b4 = '預測：沒有 α 會反彈'; b4s = '和實驗不符 → 這個模型要修改'; }
      else if (P.view === 'lab') { b4 = '大部分直穿 → 原子幾乎是空的'; b4s = '少數反彈 → 中心有又小又重的正電荷'; }
      else if (P.view === 'atoms') { b4 = '要瞄得非常準才會偏'; b4s = '原子核只占原子極小的一部分'; }
      else { b4 = '原子核只有原子的約 1/20000'; b4s = '原子放大成體育場，原子核只像一顆彈珠'; }
      api.$('as-b4').innerHTML = `${b4}<small>${b4s}</small>`;
    }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
