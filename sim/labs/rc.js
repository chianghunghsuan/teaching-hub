// 電容器充放電（RC 電路）：電池 ε、電阻 R、電容 C 與單刀雙擲開關 S（a：充電，b：放電）。
// 物理（理想電池、導線無電阻）：
//   充電：Q = Cε(1 − e^(−t/RC))，I = (ε/R)e^(−t/RC)；放電：Q = Q₀e^(−t/RC)，I = −(Q₀/RC)e^(−t/RC)（方向相反）。
//   一般情形（從任意 Q₀ 開始）：Q 以指數方式趨近終值 Q_f（充電 Cε，放電 0），時間常數 τ = RC。
//   每一步用精確解 Q₁ = Q_f + (Q₀ − Q_f)e^(−Δt/τ) 前進，不會因步長累積誤差。
// 能量：充電時電池做功 W = εΔQ，電容儲存 ΔU = ΔQ²/(2C) 之差全部在 R 變成熱。從 0 充飽：W = Cε²，U = ½Cε²，
//   熱 = ½Cε²，與 R 無關。放電時電容釋放的能量全部在 R 變成熱。
// 改變 ε、R、C 或切換開關都會開始一個新的「階段」（重新計算 τ 的標記與能量帳）。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'rc';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU2 = 2 * Math.PI;
  const C = {
    V: '#7c3aed', I: '#ea580c', E: '#ea580c', U: '#2563eb', heat: '#ca8a04', ink: '#1f2933', wire: '#334155',
    axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', bg: '#f8fafc', pos: '#dc2626', neg: '#2563eb', muted: '#64748b'
  };
  const DOT_PX_PER_MA = 120, DOT_MAX = 420, DOT_GAP = 24;
  const PRESETS = {
    'rc-p-base': { emf: 10, r: 10, c: 100, auto: false },
    'rc-p-bigR': { emf: 10, r: 30, c: 100, auto: false },
    'rc-p-bigC': { emf: 10, r: 10, c: 300, auto: false },
    'rc-p-cycle': { emf: 10, r: 10, c: 100, auto: true }
  };

  const S = { q: 0, last: null, key: '', origin: 0, phase: null, hist: [], auto: false, preset: 'rc-p-base', dot: 0 };
  let geom = null;

  // ---------- 小工具 ----------
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-12, span / target);
    const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function niceUp(x) {
    const p = 10 ** Math.floor(Math.log10(x)), m = x / p;
    return ([1, 2, 2.5, 5, 10].find(k => k >= m - 1e-9) || 10) * p;
  }
  const sgn = (v, d) => `${v < -0.5 * 10 ** -d ? '−' : ''}${Math.abs(v).toFixed(d)}`;
  const mA = I => `${sgn(I * 1e3, Math.abs(I) * 1e3 >= 1 ? 2 : 3)} mA`;
  const mC = q => `${(q * 1e3).toFixed(q * 1e3 >= 1 ? 2 : 3)} mC`;
  const mJ = E => `${(E * 1e3).toFixed(E * 1e3 >= 10 ? 1 : 2)} mJ`;
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
  }
  function dashed(ctx, x1, y1, x2, y2, color, dash = [5, 4], width = 1.2) {
    ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  // ---------- 物理 ----------
  function read(api) {
    const emf = api.number('rc-emf'), R = api.number('rc-r') * 1e3, Cap = api.number('rc-c') * 1e-6;
    return { emf, R, Cap, tau: R * Cap, sw: api.$('rc-switch').value };
  }
  const current = (p, q) => (p.sw === 'charge' ? (p.emf - q / p.Cap) / p.R : -(q / p.Cap) / p.R);
  const windowLen = p => niceUp(10 * p.tau);

  function newPhase(p, now) {
    S.phase = { t0: now, q0: S.q, sw: p.sw, W: 0, H: 0, p };
    S.key = `${p.sw}|${p.emf}|${p.R}|${p.Cap}`;
    S.hist.push({ t: now, V: S.q / p.Cap, I: current(p, S.q) });
  }
  function restart(api, now) {
    S.q = 0; S.hist = []; S.origin = now; S.last = now; S.key = ''; S.phase = null; S.dot = 0;
  }
  function step(p, now) {
    let dt = now - S.last;
    S.last = now;
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.25);
    const n = Math.min(200, Math.max(1, Math.ceil(dt / (p.tau / 40))));
    const h = dt / n, k = Math.exp(-h / p.tau), qf = p.sw === 'charge' ? p.Cap * p.emf : 0;
    let t = now - dt;
    for (let i = 0; i < n; i++) {
      const q1 = qf + (S.q - qf) * k;
      const dU = (q1 * q1 - S.q * S.q) / (2 * p.Cap);
      if (p.sw === 'charge') { const W = p.emf * (q1 - S.q); S.phase.W += W; S.phase.H += W - dU; }
      else S.phase.H += -dU;
      S.q = q1; t += h;
      S.hist.push({ t, V: q1 / p.Cap, I: current(p, q1) });
    }
    // 只保留畫得到的歷史
    const keep = now - windowLen(p) * 1.1;
    let cut = 0;
    while (cut < S.hist.length && S.hist[cut].t < keep) cut++;
    if (cut > 0) S.hist.splice(0, cut);
    if (S.hist.length > 8000) S.hist.splice(0, S.hist.length - 8000);
  }

  // ---------- 電路幾何 ----------
  function buildGeom(box, compact) {
    const xL = box.x + (compact ? 58 : 100);
    const xR = box.x + box.w - (compact ? 118 : 200);
    const yT = box.y + (compact ? 84 : 96);
    const yB = box.y + box.h - (compact ? 58 : 64);
    const yM = (yT + yB) / 2;
    const xP = xL + (xR - xL) * (compact ? 0.55 : 0.36);
    const a = { x: xP - (compact ? 34 : 52), y: yT };
    const b = { x: a.x, y: yT + (compact ? 42 : 50) };
    const P = { x: xP, y: yT };
    const res = { x: (xP + xR) / 2 - (compact ? 4 : 8), y: yT, half: compact ? 18 : 34 };
    const cap = { x: xR, y: yM, pw: compact ? 60 : 120, gap: compact ? 54 : 64 };
    const top = { x: xR, y: cap.y - cap.gap / 2 }, bot = { x: xR, y: cap.y + cap.gap / 2 };
    const chargePath = [bot, { x: xR, y: yB }, { x: xL, y: yB }, { x: xL, y: yT }, a, P, { x: xR, y: yT }, top];
    const dischargePath = [bot, { x: xR, y: yB }, { x: b.x, y: yB }, b, P, { x: xR, y: yT }, top];
    return { xL, xR, yT, yB, yM, xP, a, b, P, res, cap, chargePath, dischargePath, compact };
  }
  function polyLen(pts) { let s = 0; for (let k = 1; k < pts.length; k++) s += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); return s; }
  function pointAt(pts, s) {
    for (let k = 1; k < pts.length; k++) {
      const d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
      if (s <= d) { const t = s / d; return { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t }; }
      s -= d;
    }
    return pts[pts.length - 1];
  }
  function masked(g, x, y) {
    if (Math.abs(x - g.xL) < 22 && Math.abs(y - g.yM) < 14) return true;               // 電池
    if (Math.abs(x - g.res.x) < g.res.half + 2 && Math.abs(y - g.yT) < 12) return true; // 電阻
    if (Math.hypot(x - g.P.x, y - g.P.y) < 7) return true;
    return false;
  }

  // ---------- 電路圖 ----------
  function drawCircuit(api, ctx, box, p, st) {
    const g = geom;
    const compact = g.compact;
    panel(ctx, box, C.bg);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const sw = p.sw;
    // 導線
    ctx.strokeStyle = C.wire; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const line = pts => { ctx.beginPath(); pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); };
    line([g.a, { x: g.xL, y: g.yT }, { x: g.xL, y: g.yB }, { x: g.xR, y: g.yB }, { x: g.xR, y: g.cap.y + g.cap.gap / 2 }]);
    line([g.P, { x: g.xR, y: g.yT }, { x: g.xR, y: g.cap.y - g.cap.gap / 2 }]);
    line([g.b, { x: g.b.x, y: g.yB }]);
    ctx.fillStyle = C.wire; ctx.beginPath(); ctx.arc(g.b.x, g.yB, 4.5, 0, TAU2); ctx.fill();

    // 電池（長線為正極，在上）
    {
      const x = g.xL, y = g.yM;
      ctx.fillStyle = C.bg; ctx.fillRect(x - 26, y - 10, 52, 20);
      ctx.strokeStyle = C.ink; ctx.lineCap = 'butt';
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 22, y - 6); ctx.lineTo(x + 22, y - 6); ctx.stroke();
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 11, y + 6); ctx.lineTo(x + 11, y + 6); ctx.stroke();
      const sx = x + 20;
      text(ctx, '+', sx, y - 14, C.pos, { size: 16, bold: true, align: 'center' });
      text(ctx, '−', sx, y + 15, C.neg, { size: 16, bold: true, align: 'center' });
      if (compact) {
        text(ctx, 'ε', x - 14, y - 9, C.ink, { size: 14, bold: true, align: 'right', halo: C.bg });
        text(ctx, `${p.emf.toFixed(1)} V`, x - 12, y + 10, C.ink, { size: 13, align: 'right', halo: C.bg });
      } else text(ctx, `ε = ${p.emf.toFixed(1)} V`, x - 30, y, C.ink, { size: 14, bold: true, align: 'right', halo: C.bg });
    }

    // 開關 S（單刀雙擲）
    {
      const tgt = sw === 'charge' ? g.a : g.b;
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(g.P.x, g.P.y); ctx.lineTo(tgt.x + (g.P.x - tgt.x) * 0.08, tgt.y + (g.P.y - tgt.y) * 0.08); ctx.stroke();
      for (const q of [g.a, g.b, g.P]) {
        ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.wire; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, TAU2); ctx.fill(); ctx.stroke();
      }
      text(ctx, 'a', g.a.x - 4, g.a.y - 15, sw === 'charge' ? C.ink : C.muted, { size: 14, bold: true, align: 'center' });
      text(ctx, 'b', g.b.x - 13, g.b.y, sw === 'charge' ? C.muted : C.ink, { size: 14, bold: true, align: 'center' });
      if (compact) text(ctx, 'S', g.P.x - 6, g.P.y - 15, C.ink, { size: 14, bold: true, align: 'right' });
      else text(ctx, 'S', g.P.x + 2, g.P.y - 17, C.ink, { size: 14, bold: true, align: 'center' });
      if (!compact) text(ctx, '（點開關可切換）', g.b.x + 10, g.b.y + 24, C.muted, { size: 13, halo: C.bg });
    }

    // 電阻
    {
      const r = g.res;
      ctx.fillStyle = C.bg; ctx.fillRect(r.x - r.half - 2, r.y - 10, 2 * r.half + 4, 20);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(r.x - r.half, r.y);
      const n = 6;
      for (let k = 0; k < n; k++) ctx.lineTo(r.x - r.half + (k + 0.5) * (2 * r.half / n), r.y + (k % 2 ? 8 : -8));
      ctx.lineTo(r.x + r.half, r.y); ctx.stroke();
      text(ctx, compact ? `R ${(p.R / 1e3).toFixed(0)} kΩ` : `R = ${(p.R / 1e3).toFixed(0)} kΩ`, r.x, r.y - 22, C.ink, { size: 14, bold: true, align: 'center', halo: C.bg });
      const VR = Math.abs(st.I) * p.R;
      text(ctx, compact ? `V_R ${VR.toFixed(2)} V` : `V_R = IR = ${VR.toFixed(2)} V`, r.x, r.y + 24, C.V, { size: 13, bold: true, align: 'center', halo: C.bg });
      // 電流方向箭頭（傳統電流）
      const I = st.I;
      if (Math.abs(I) > 1e-7) {
        const ax = (r.x + r.half + g.xR) / 2, ay = g.yT - 16, L = compact ? 13 : 18, dir = I > 0 ? 1 : -1;
        api.drawArrow(ctx, ax - dir * L, ay, ax + dir * L, ay, C.I, 1);
        if (!compact) text(ctx, `I = ${mA(Math.abs(I))}`, ax, ay - 18, C.I, { size: 13, bold: true, align: 'center', halo: C.bg });
      }
    }

    // 平行板電容：板上電荷與板間電場
    {
      const c = g.cap, x0 = c.x - c.pw / 2, x1 = c.x + c.pw / 2, yt = c.y - c.gap / 2, yb = c.y + c.gap / 2;
      const frac = Math.max(0, Math.min(1, S.q / (p.Cap * Math.max(p.emf, 1e-9))));
      const Efrac = Math.min(1, st.V / 12);
      // 電場（橘色箭頭，向下：由 + 板指向 − 板）
      if (Efrac > 0.01) {
        const nA = compact ? 3 : 5;
        for (let k = 0; k < nA; k++) {
          const x = x0 + (k + 0.5) * c.pw / nA;
          ctx.save(); ctx.globalAlpha = 0.25 + 0.75 * Efrac;
          api.drawArrow(ctx, x, yt + 19, x, yb - 17, C.E, 0.8);
          ctx.restore();
        }
      }
      ctx.strokeStyle = C.ink; ctx.lineWidth = 5; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x0, yt); ctx.lineTo(x1, yt); ctx.moveTo(x0, yb); ctx.lineTo(x1, yb); ctx.stroke();
      const Nmax = compact ? 6 : 11, n = Math.round(Nmax * frac);
      for (let k = 0; k < n; k++) {
        // 從中央往兩側排，讓電荷看起來均勻分布
        const idx = k % 2 ? Math.ceil(k / 2) : -Math.ceil(k / 2);
        const x = c.x + idx * (c.pw / (Nmax + 1)) + (n % 2 ? 0 : c.pw / (Nmax + 1) / 2);
        // 電荷分布在兩板相對的內側表面
        text(ctx, '+', x, yt + 9, C.pos, { size: 15, bold: true, align: 'center' });
        text(ctx, '−', x, yb - 9, C.neg, { size: 15, bold: true, align: 'center' });
      }
      const lx = x1 + 12;
      const rows = compact
        ? [[`C ${(p.Cap * 1e6).toFixed(0)} μF`, C.ink, true], [`Q ${mC(S.q)}`, C.ink, false], [`V_C ${st.V.toFixed(2)} V`, C.V, true]]
        : [[`C = ${(p.Cap * 1e6).toFixed(0)} μF`, C.ink, true], [`Q = ${mC(S.q)}`, C.ink, false], [`V_C = Q/C = ${st.V.toFixed(2)} V`, C.V, true], [`充電程度 ${(frac * 100).toFixed(0)}%`, C.muted, false]];
      rows.forEach(([s, col, b], k) => text(ctx, s, lx, c.y - (rows.length - 1) * 10 + k * 20, col, { size: 13, bold: b, halo: C.bg }));
    }

    // 電流粒子：沿著「下板 → 電池或放電導線 → R → 上板」的路徑；電荷不穿過兩板之間
    if (api.$('rc-dots').checked && Math.abs(st.I) > 1e-7) {
      const pts = sw === 'charge' ? g.chargePath : g.dischargePath;
      const L = polyLen(pts), n = Math.floor(L / DOT_GAP), gap = L / Math.max(1, n);
      // 充電時傳統電流沿路徑正向流（下板 → … → 上板）；放電時反向
      const dir = sw === 'charge' ? 1 : -1;
      const alpha = Math.min(1, 0.35 + Math.abs(st.I) / Math.max(1e-9, p.emf / p.R));
      ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = C.I;
      for (let k = 0; k < n; k++) {
        const s = ((k * gap + dir * S.dot) % L + L) % L, q = pointAt(pts, s);
        if (masked(g, q.x, q.y)) continue;
        ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, TAU2); ctx.fill();
      }
      ctx.restore();
    }

    // 狀態與註記
    const full = p.sw === 'charge' && S.q >= 0.995 * p.Cap * p.emf;
    const empty = p.sw === 'discharge' && S.q <= 0.005 * p.Cap * Math.max(p.emf, 1e-9);
    let status;
    if (p.sw === 'charge') status = full ? '已充飽：V_C = ε，I ≈ 0' : (compact ? '充電中（S 接 a）' : '充電中：S 接 a，電池 → R → 電容');
    else status = empty ? '放電完畢：Q ≈ 0' : (compact ? '放電中（S 接 b）' : '放電中：S 接 b，電容 → R，電池不在迴路中');
    api.drawSceneLabel(ctx, box.x + 8, box.y + 8, status);
    if (!compact) text(ctx, '平行板電容 C = ε₀A/d：板面積 A 越大、板距 d 越小，C 越大（示意圖）', box.x + 12, box.y + box.h - 18, C.muted, { size: 13 });
    else text(ctx, '平行板 C = ε₀A/d（示意）', box.x + 10, box.y + box.h - 16, C.muted, { size: 13 });
    ctx.restore();
  }

  // ---------- 圖表 ----------
  function graphFrame(ctx, r, x0, x1, y0, y1, origin, title, color, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 30, b: 26 };
    const X = t => r.x + pad.l + (r.w - pad.l - pad.r) * (t - x0) / (x1 - x0);
    const Y = v => r.y + pad.t + (r.h - pad.t - pad.b) * (y1 - v) / (y1 - y0);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const ys = niceStep(y1 - y0, compact ? 4 : 5);
    for (let v = Math.ceil(y0 / ys - 1e-9) * ys; v <= y1 + 1e-9; v += ys) {
      ctx.beginPath(); ctx.moveTo(X(x0), Y(v)); ctx.lineTo(X(x1), Y(v)); ctx.stroke();
      text(ctx, `${+v.toFixed(3)}`.replace('-', '−'), X(x0) - 5, Y(v), C.axis, { size: 12, align: 'right' });
    }
    const xs = niceStep(x1 - x0, compact ? 5 : 8);
    for (let t = Math.ceil((x0 - origin) / xs - 1e-9) * xs; t + origin <= x1 + 1e-9; t += xs) {
      const x = X(t + origin);
      ctx.beginPath(); ctx.moveTo(x, Y(y0)); ctx.lineTo(x, Y(y1)); ctx.stroke();
      if (x < r.x + r.w - 40) text(ctx, `${+t.toFixed(2)}`, x, r.y + r.h - 13, C.axis, { size: 12, align: 'center' });
    }
    text(ctx, 't（s）', r.x + r.w - 6, r.y + r.h - 13, C.axis, { size: 12, align: 'right' });
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(x0), Y(Math.max(y0, Math.min(y1, 0)))); ctx.lineTo(X(x1), Y(Math.max(y0, Math.min(y1, 0)))); ctx.stroke();
    text(ctx, title, r.x + 10, r.y + 15, color, { size: 13, bold: true });
    return { X, Y, pad };
  }

  function trace(ctx, F, pts, key, color, x0) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (const s of pts) {
      if (s.t < x0) continue;
      const x = F.X(s.t), y = F.Y(s[key]);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.restore();
  }

  function drawGraphs(api, ctx, rV, rI, p, st, now, compact) {
    const Tw = windowLen(p);
    const x0 = Math.max(S.origin, now - Tw), x1 = x0 + Tw;
    const ph = S.phase, tau = p.tau;
    const qf = p.sw === 'charge' ? p.Cap * p.emf : 0;
    const predict = api.$('rc-predict').checked;
    // 本階段的理論曲線：Q(t) = Q_f + (Q₀ − Q_f)e^(−(t − t₀)/τ)
    const qAt = t => qf + (ph.q0 - qf) * Math.exp(-(t - ph.t0) / tau);
    const IAt = t => current(p, qAt(t));
    const tTau = ph.t0 + tau;

    // ---- V_C–t ----
    {
      const vm = Math.max(p.emf, ...S.hist.map(s => s.V), 1), vs = niceStep(vm, 4);
      const yMax = Math.ceil(vm * 1.06 / vs) * vs;
      const F = graphFrame(ctx, rV, x0, x1, 0, yMax, S.origin, compact ? 'V_C（V）= Q/C' : '電容電壓 V_C（V）＝ Q/C，與電量 Q 成正比', C.V, compact);
      // ε 參考線
      if (p.sw === 'charge') {
        dashed(ctx, F.X(x0), F.Y(p.emf), F.X(x1), F.Y(p.emf), '#94a3b8');
        text(ctx, `ε = ${p.emf.toFixed(1)} V`, F.X(x1) - 4, F.Y(p.emf) - 10, C.axis, { size: 13, align: 'right' });
      }
      // 預測（虛線）
      if (predict && now < x1) {
        ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.V; ctx.globalAlpha = 0.45; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) { const t = now + (x1 - now) * i / 80; const x = F.X(t), y = F.Y(qAt(t) / p.Cap); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke(); ctx.restore();
      }
      trace(ctx, F, S.hist, 'V', C.V, x0);
      tauMark(ctx, F, rV, ph, tTau, qAt(tTau) / p.Cap, ph.q0 / p.Cap, qf / p.Cap, x0, x1, p, compact, 'V');
      ctx.fillStyle = C.V; ctx.beginPath(); ctx.arc(F.X(now), F.Y(st.V), 4.5, 0, TAU2); ctx.fill();
    }
    // ---- I–t ----
    {
      const I0 = p.emf / p.R;
      const im = Math.max(I0, ...S.hist.map(s => Math.abs(s.I)), 1e-6) * 1e3, is = niceStep(im, 2);
      const amp = Math.ceil(im * 1.06 / is) * is;
      const F = graphFrame(ctx, rI, x0, x1, -amp, amp, S.origin, compact ? 'I（mA，充電方向為正）' : '電流 I（mA）：充電方向為正，放電時電流反向', C.I, compact);
      const sc = s => ({ t: s.t, I: s.I * 1e3 });
      if (predict && now < x1) {
        ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = C.I; ctx.globalAlpha = 0.45; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) { const t = now + (x1 - now) * i / 80; const x = F.X(t), y = F.Y(IAt(t) * 1e3); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke(); ctx.restore();
      }
      trace(ctx, F, S.hist.map(sc), 'I', C.I, x0);
      const Iph0 = current(p, ph.q0) * 1e3;
      tauMark(ctx, F, rI, ph, tTau, IAt(tTau) * 1e3, Iph0, 0, x0, x1, p, compact, 'I');
      ctx.fillStyle = C.I; ctx.beginPath(); ctx.arc(F.X(now), F.Y(st.I * 1e3), 4.5, 0, TAU2); ctx.fill();
    }
  }

  // τ 的標記：t₀ + τ 處的垂直虛線、該時刻的數值與百分比；頂端標出 τ, 2τ … 5τ
  function tauMark(ctx, F, r, ph, tTau, vTau, v0, vf, x0, x1, p, compact, kind) {
    const top = r.y + F.pad.t, bottom = r.y + r.h - F.pad.b;
    ctx.save();
    for (let k = 1; k <= 5; k++) {
      const t = ph.t0 + k * p.tau;
      if (t < x0 || t > x1) continue;
      const x = F.X(t);
      dashed(ctx, x, top, x, bottom, k === 1 ? '#475569' : '#cbd5e1', [3, 4], k === 1 ? 1.3 : 1);
      if (k === 1 || !compact) text(ctx, k === 1 ? 'τ' : `${k}τ`, x + 4, top + 9, k === 1 ? C.ink : C.muted, { size: 13, bold: k === 1 });
    }
    if (tTau >= x0 && tTau <= x1 && Math.abs(v0 - vf) > 1e-9) {
      const x = F.X(tTau), y = F.Y(vTau);
      dashed(ctx, F.X(Math.max(x0, ph.t0)), y, x, y, '#475569', [3, 4], 1.2);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU2); ctx.fill(); ctx.stroke();
      let label;
      if (kind === 'V') {
        if (ph.sw === 'charge') label = Math.abs(v0) < 1e-6 ? `t = τ：V_C = 63% ε` : 't = τ：完成變化量的 63%';
        else label = 't = τ：V_C 剩 37%';
      } else label = 't = τ：|I| 剩 37%';
      // 標籤放在點的右側；若太靠右就放左側
      if (compact) label = label.replace('t = τ：', 'τ：').replace(' = 63% ε', ' 63%');
      const right = x + 10 + (compact ? 90 : 170) < r.x + r.w;
      const above = kind === 'V' ? (ph.sw === 'charge' ? 1 : -1) : (ph.sw === 'charge' ? -1 : 1);
      text(ctx, label, right ? x + 10 : x - 10, y + (above > 0 ? 16 : -14), C.ink, { size: 13, bold: true, align: right ? 'left' : 'right', halo: '#ffffff' });
    }
    ctx.restore();
  }

  // ---------- 能量 ----------
  function drawEnergy(ctx, r, p, st, compact) {
    panel(ctx, r);
    const ph = S.phase, charge = ph.sw === 'charge';
    const U = S.q * S.q / (2 * p.Cap), U0 = ph.q0 * ph.q0 / (2 * p.Cap);
    let rows, max, refs, title, note;
    if (charge) {
      const Wfull = p.emf * (p.Cap * p.emf - ph.q0), Ufull = 0.5 * p.Cap * p.emf * p.emf - U0;
      rows = [['電池供給 εΔQ', ph.W, C.ink, Wfull], ['電容儲存 ΔU', U - U0, C.U, Ufull], ['電阻生熱', ph.H, C.heat, Wfull - Ufull]];
      max = Math.max(Wfull, 1e-12);
      title = compact ? '能量（本次充電）' : '能量轉換（本次充電）　虛線 = 充飽時的值';
      note = Math.abs(ph.q0) < 1e-9
        ? (compact ? `充飽：Cε² = ${mJ(Wfull)}，一半存、一半成熱` : `從 0 充飽：電池供給 Cε² = ${mJ(Wfull)}，½Cε² 存入電容、½Cε² 在 R 生熱（與 R 無關）`)
        : (compact ? '電池做功 = 儲存增加 + 生熱' : '電池做功 εΔQ = 電容儲存的增加 ΔU + 電阻生熱');
    } else {
      rows = [['電池', 0, C.ink, 0], ['電容釋放 −ΔU', U0 - U, C.U, U0], ['電阻生熱', ph.H, C.heat, U0]];
      max = Math.max(U0, 1e-12);
      title = compact ? '能量（本次放電）' : '能量轉換（本次放電）　虛線 = 放電完畢時的值';
      note = compact ? '電容釋放的能量全變成熱' : '電池不在迴路中：電容釋放的能量 ½CV₀² 全部在 R 變成熱';
    }
    text(ctx, title, r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const left = r.x + (compact ? 100 : 124), right = r.x + r.w - (compact ? 62 : 96);
    const top = r.y + 34, bottom = r.y + r.h - 30, rowH = (bottom - top) / rows.length;
    rows.forEach(([name, val, col, ref], k) => {
      const cy = top + rowH * (k + 0.5), bh = Math.min(18, rowH * 0.6);
      text(ctx, name, left - 8, cy, C.axis, { size: 13, align: 'right' });
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(left, cy - bh / 2, right - left, bh);
      const len = Math.max(0, Math.min(1, val / max)) * (right - left);
      ctx.fillStyle = col; ctx.globalAlpha = col === C.heat ? 0.9 : 0.85; ctx.fillRect(left, cy - bh / 2, len, bh); ctx.globalAlpha = 1;
      if (ref > 0) { const xr = left + Math.min(1, ref / max) * (right - left); dashed(ctx, xr, cy - bh / 2 - 3, xr, cy + bh / 2 + 3, C.ink, [3, 2], 1.4); }
      text(ctx, name === '電池' && !charge ? (compact ? '0' : '0（不在迴路）') : mJ(Math.max(0, val)), right + 6, cy, col === C.heat ? '#a16207' : col, { size: 13, bold: true });
    });
    text(ctx, note, r.x + 10, r.y + r.h - 14, C.muted, { size: 13 });
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>電容器充放電</h2>
  <p class="module-copy">開關 S 接 a：電池經電阻 R 對電容 C 充電，<span data-latex="Q=C\varepsilon\left(1-e^{-t/RC}\right)"></span>，電流 <span data-latex="I=\dfrac{\varepsilon}{R}e^{-t/RC}"></span> 越來越小；接 b：電容經 R 放電，電流反向。時間常數 <span data-latex="\tau=RC"></span> 決定快慢。</p></div>
  <div class="legend"><span class="purple"><i class="dot"></i>電壓 V_C</span><span class="orange"><i class="dot"></i>電流 I／電場</span><span class="blue"><i class="dot"></i>電容儲存能量</span><span class="yellow"><i class="dot"></i>電阻生熱</span><span style="color:#dc2626"><i class="dot" style="background:#dc2626"></i>正電荷</span><span style="color:#2563eb"><i class="dot" style="background:#2563eb"></i>負電荷</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="rc-b1">τ<small></small></div>
  <div class="badge" id="rc-b2">I<small></small></div>
  <div class="badge" id="rc-b3">Q<small></small></div>
  <div class="badge" id="rc-b4">U<small></small></div>
</div>
<div class="plot-wrap"><canvas id="rc-canvas" role="img" aria-label="RC 電路圖：電池、單刀雙擲開關、電阻與平行板電容，板上的正負電荷隨充電增加；右側為電容電壓與電流對時間的圖，標出時間常數 τ；下方為電池供給、電容儲存與電阻生熱的能量長條。"></canvas></div>
<div class="controls">
  <div class="control"><label for="rc-switch">開關 S</label>
    <select id="rc-switch"><option value="charge" selected>接 a：充電</option><option value="discharge">接 b：放電</option></select></div>
  <div class="control"><label for="rc-emf">電動勢 ε：<span id="rc-emf-out">10.0 V</span></label>
    <input id="rc-emf" type="range" min="1.5" max="12" step="0.5" value="10"></div>
  <div class="control"><label for="rc-r">電阻 R：<span id="rc-r-out">10 kΩ</span></label>
    <input id="rc-r" type="range" min="2" max="30" step="1" value="10"></div>
  <div class="control"><label for="rc-c">電容 C：<span id="rc-c-out">100 μF</span></label>
    <input id="rc-c" type="range" min="50" max="300" step="10" value="100"></div>
  <div class="control"><label for="rc-speed">播放速度：<span id="rc-speed-out">1.00x</span></label>
    <input id="rc-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="rc-p-base">標準（τ = 1 s）</button>
  <button type="button" class="preset" id="rc-p-bigR">大電阻（R × 3）</button>
  <button type="button" class="preset" id="rc-p-bigC">大電容（C × 3）</button>
  <button type="button" class="preset" id="rc-p-cycle">充電後放電</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="rc-dots" checked>顯示電流粒子（速度 ∝ 電流，示意）</label>
  <label class="check"><input type="checkbox" id="rc-predict" checked>顯示理論曲線（虛線）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>按「標準」：剛接上 a 的瞬間電容沒有電荷，V_C = 0，電阻承受全部電壓，電流最大 I₀ = ε/R；隨著板上電荷累積，V_C 升高、V_R = ε − V_C 變小，電流跟著變小，所以越充越慢。經過一個 τ = RC，V_C 到達 ε 的 63%，電流剩 37%；約 5τ 後幾乎充飽。再把 S 切到 b（或按「充電後放電」），電容經 R 放電，電流方向相反，V_C 每經過 τ 剩下 37%。</p>
  <p><strong>強調：</strong>比較「大電阻」與「大電容」：兩者 τ 都變成 3 倍，曲線一樣慢；但大電阻的起始電流只有 1/3，最後電量相同；大電容的起始電流不變，最後電量是 3 倍。看下方能量：從 0 充飽時電池做功 Cε²，電容只存 ½Cε²，另一半在電阻上變成熱，與 R 的大小無關（R 小只是熱放得快）。</p>
  <p><strong>簡化：</strong>電池內電阻、導線電阻為 0。電流粒子的速度只代表電流大小（示意）；電荷並不穿過兩板之間的絕緣體，而是一板流入、另一板流出等量電荷。</p>
</section>
<style>#rc-canvas{height:min(70vh,600px);min-height:520px;touch-action:manipulation}
@media (max-width:760px){#rc-canvas{height:1060px;min-height:1020px}}</style>`,

    init(api) {
      const mark = id => {
        S.preset = id;
        document.querySelectorAll('#panel-rc .presets .preset').forEach(b => { b.classList.toggle('active', b.id === id); b.setAttribute('aria-pressed', String(b.id === id)); });
      };
      for (const [id, v] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('rc-emf').value = String(v.emf); api.$('rc-r').value = String(v.r); api.$('rc-c').value = String(v.c);
          api.$('rc-switch').value = 'charge';
          restart(api, api.time);
          S.auto = v.auto;
          mark(id);
          api.redraw();
        });
      }
      for (const id of ['rc-emf', 'rc-r', 'rc-c']) api.$(id).addEventListener('input', () => { mark(null); S.auto = false; });
      api.$('rc-switch').addEventListener('change', () => { S.auto = false; });
      // 點畫布上的開關切換 a / b
      const cv = api.$('rc-canvas');
      const near = e => {
        if (!geom) return false;
        const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        return Math.hypot(x - geom.P.x, y - geom.P.y) < 34 || Math.hypot(x - geom.a.x, y - geom.a.y) < 24 || Math.hypot(x - geom.b.x, y - geom.b.y) < 24 ||
          (x > geom.b.x - 10 && x < geom.P.x + 10 && y > geom.yT - 14 && y < geom.b.y + 12);
      };
      cv.addEventListener('pointerdown', e => {
        if (!near(e)) return;
        const sel = api.$('rc-switch');
        sel.value = sel.value === 'charge' ? 'discharge' : 'charge';
        S.auto = false;
        api.redraw();
      });
      cv.addEventListener('pointermove', e => { cv.style.cursor = near(e) ? 'pointer' : 'default'; });
      mark('rc-p-base');
    },

    playback(api) { return api.number('rc-speed'); },

    reset(api) {
      restart(api, 0);
      api.$('rc-switch').value = 'charge';
      S.auto = S.preset === 'rc-p-cycle';
    },

    draw(api) {
      const now = api.time;
      if (S.last === null || now < S.last) { restart(api, now); if (S.preset === 'rc-p-cycle') S.auto = true; }
      const p = read(api);
      // 「充電後放電」：充電 5τ 後自動切到 b
      if (S.auto && S.phase && p.sw === 'charge' && now - S.phase.t0 >= 5 * p.tau) {
        api.$('rc-switch').value = 'discharge'; p.sw = 'discharge'; S.auto = false;
      }
      const key = `${p.sw}|${p.emf}|${p.R}|${p.Cap}`;
      if (key !== S.key) { if (S.phase) step(S.phase.p, now); newPhase(p, now); }
      step(p, now);
      const st = { V: S.q / p.Cap, I: current(p, S.q) };
      // 粒子相位
      const v = Math.min(DOT_MAX, DOT_PX_PER_MA * Math.abs(st.I) * 1e3);
      S.dot = (S.dot + v * Math.max(0, Math.min(0.25, now - (S.dotLast ?? now)))) % 1e6;
      S.dotLast = now;

      // 介面文字
      api.setText('rc-emf-out', `${p.emf.toFixed(1)} V`);
      api.setText('rc-r-out', `${(p.R / 1e3).toFixed(0)} kΩ`);
      api.setText('rc-c-out', `${(p.Cap * 1e6).toFixed(0)} μF`);
      api.setText('rc-speed-out', `${api.number('rc-speed').toFixed(2)}x`);

      const ph = S.phase, tph = now - ph.t0, charge = p.sw === 'charge';
      const U = S.q * S.q / (2 * p.Cap);
      api.$('rc-b1').innerHTML = `時間常數 τ = RC = ${p.tau.toFixed(2)} s<small>${(p.R / 1e3).toFixed(0)} kΩ × ${(p.Cap * 1e6).toFixed(0)} μF；經過 τ：充電達 63%，放電剩 37%</small>`;
      api.$('rc-b2').innerHTML = `電流 I = ${mA(st.I)}<small>${charge ? api.math('I=\\dfrac{\\varepsilon-V_C}{R}=\\dfrac{\\varepsilon}{R}e^{-t/RC}') : api.math('I=-\\dfrac{V_C}{R}=-\\dfrac{Q_0}{RC}e^{-t/RC}')}（${charge ? '充電' : '放電，方向相反'}）</small>`;
      api.$('rc-b3').innerHTML = `電量 Q = ${mC(S.q)}，V_C = ${st.V.toFixed(2)} V<small>${charge ? api.math('Q=C\\varepsilon\\left(1-e^{-t/RC}\\right)') : api.math('Q=Q_0e^{-t/RC}')}；本次${charge ? '充電' : '放電'}已經過 t = ${tph.toFixed(2)} s = ${(tph / p.tau).toFixed(2)}τ</small>`;
      api.$('rc-b4').innerHTML = charge
        ? `儲存能量 U = ½CV_C² = ${mJ(U)}<small>本次電池已供給 εΔQ = ${mJ(ph.W)}，R 生熱 ${mJ(ph.H)}；充飽時電池供給 ${api.math('C\\varepsilon^2')}，只有一半 ${api.math('\\tfrac12C\\varepsilon^2')} 存入電容</small>`
        : `儲存能量 U = ½CV_C² = ${mJ(U)}<small>放電：電容釋放的能量全部在 R 變成熱，本次已生熱 ${mJ(ph.H)}</small>`;

      // 版面
      const { ctx, w, h } = api.resizeCanvas(api.$('rc-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680, pad = 10;
      let rC, rE, rV, rI;
      if (compact) {
        rC = { x: pad, y: pad, w: w - 2 * pad, h: 330 };
        rV = { x: pad, y: rC.y + rC.h + pad, w: w - 2 * pad, h: 215 };
        rI = { x: pad, y: rV.y + rV.h + pad, w: w - 2 * pad, h: 215 };
        rE = { x: pad, y: rI.y + rI.h + pad, w: w - 2 * pad, h: Math.max(170, h - (rI.y + rI.h + pad) - 56) };
      } else {
        const lw = Math.round(Math.max(470, w * 0.48));
        const ch = Math.round((h - 3 * pad) * 0.64);
        rC = { x: pad, y: pad, w: lw, h: ch };
        rE = { x: pad, y: pad * 2 + ch, w: lw, h: h - 3 * pad - ch };
        const gx = lw + 2 * pad, gw = w - gx - pad, gh = (h - 3 * pad) / 2;
        rV = { x: gx, y: pad, w: gw, h: gh };
        rI = { x: gx, y: pad * 2 + gh, w: gw, h: gh };
      }
      geom = buildGeom(rC, compact);
      drawCircuit(api, ctx, rC, p, st);
      drawGraphs(api, ctx, rV, rI, p, st, now, compact);
      drawEnergy(ctx, rE, p, st, compact);
    }
  };

  window.SIM_PLUGINS[ID] = plugin;
})();
