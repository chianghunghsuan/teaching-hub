// 空氣阻力與終端速度。
// 物體由靜止落下，向下為正：m·dv/dt = mg − D(v)。g = 9.8 m/s²，空氣密度 ρ = 1.2 kg/m³。
//   線性阻力 D = b·v（低速、小物體或在黏稠液體中）：v = v_t(1 − e^(−t/τ))，v_t = mg/b，τ = m/b。
//   二次阻力 D = ½ρC_dAv²（一般空氣中的落體）：v = v_t·tanh(gt/v_t)，v_t = √(2mg/(ρC_dA))。
//   二次阻力下 v_t ∝ √m：疊 4 張咖啡濾紙（形狀、面積不變，質量 4 倍）終端速度變 2 倍；線性阻力下變 4 倍。
// 降落傘：在 t_open 開傘，C_dA 由人體的值在 3 s 內（以 s² 的方式）增加到 1.4 × 傘面積（簡化的充氣過程），
//   速度降到新的終端速度；開傘時阻力遠大於重量，加速度向上（減速）。
// 能量：減少的重力位能 mgh = 動能 ½mv² + 阻力生的熱 Q（Q = ∫D·v dt）。
// 數值積分：RK4，參數改變時算一次存起來（每格只查表）。不考慮落地與高度造成的空氣密度變化。
(() => {
  const ID = 'drag';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', D: '#ea580c', v: '#15803d', a: '#7c3aed', pos: '#2563eb', K: '#ea580c', U: '#2563eb', Q: '#ca8a04', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', obj: '#475569', ghost: '#94a3b8' };
  const G = 9.8, RHO = 1.2, CD_CHUTE = 1.4, RAMP = 3;
  const DISP = 8;          // 一個循環在畫面上播放約 8 s（乘播放速度）
  const HOLD = 1.5;

  let state = { key: '', tStart: 0 };
  let lastNow = 0;
  let cache = { key: '', S: null };

  function params(api) {
    const P = {
      mode: api.$('drag-mode').value,
      m: Math.pow(10, api.number('drag-m')), b: Math.pow(10, api.number('drag-b')),
      cd: api.number('drag-cd'), A: Math.pow(10, api.number('drag-A')),
      chute: api.$('drag-chute').checked, tOpen: api.number('drag-topen'), Ap: api.number('drag-Ap'),
      showFree: api.$('drag-free').checked, show4: api.$('drag-4m').checked
    };
    P.lin = P.mode === 'lin';
    if (P.lin) P.chute = false;
    P.cdA = P.cd * P.A;
    P.cdAp = CD_CHUTE * P.Ap;
    P.vt = P.lin ? P.m * G / P.b : Math.sqrt(2 * P.m * G / (RHO * P.cdA));
    P.vt2 = Math.sqrt(2 * P.m * G / (RHO * P.cdAp));   // 開傘後
    P.vt4 = P.lin ? 4 * P.vt : 2 * P.vt;
    const settle = vt => P.lin ? 5 * P.m / P.b : 3 * vt / G;
    let T = settle(P.vt);
    if (P.show4) T = P.lin ? 12 * P.m / P.b : 2 * T;
    if (P.chute) T = Math.max(P.tOpen + RAMP + 4 * P.vt2 / G + 2, P.tOpen * 1.6);
    P.T = T;
    P.key = [P.mode, P.m, P.b, P.cdA, P.chute, P.tOpen, P.Ap, P.show4].join('|');
    return P;
  }

  // 阻力（向上為正值），t 只在降落傘時用到
  function dragForce(P, m, v, t) {
    if (P.lin) return P.b * v;
    let k = P.cdA;
    if (P.chute && t > P.tOpen) { const s = Math.min(1, (t - P.tOpen) / RAMP); k = P.cdA + (P.cdAp - P.cdA) * s * s; }
    return 0.5 * RHO * k * v * Math.abs(v);
  }
  function integrate(P, m) {
    const N = 1600, dt = P.T / N;
    const out = { t: new Float64Array(N + 1), v: new Float64Array(N + 1), y: new Float64Array(N + 1), a: new Float64Array(N + 1), D: new Float64Array(N + 1) };
    let v = 0, y = 0;
    const acc = (vv, tt) => G - dragForce(P, m, vv, tt) / m;
    for (let i = 0; i <= N; i += 1) {
      const t = i * dt;
      out.t[i] = t; out.v[i] = v; out.y[i] = y; out.D[i] = dragForce(P, m, v, t); out.a[i] = G - out.D[i] / m;
      // RK4（狀態 y、v）
      const k1v = acc(v, t), k1y = v;
      const k2v = acc(v + dt / 2 * k1v, t + dt / 2), k2y = v + dt / 2 * k1v;
      const k3v = acc(v + dt / 2 * k2v, t + dt / 2), k3y = v + dt / 2 * k2v;
      const k4v = acc(v + dt * k3v, t + dt), k4y = v + dt * k3v;
      v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
      y += dt / 6 * (k1y + 2 * k2y + 2 * k3y + k4y);
    }
    out.dt = dt; out.N = N;
    return out;
  }
  function sample(S, key, t) {
    const f = Math.max(0, Math.min(S.N, t / S.dt));
    const i = Math.min(S.N - 1, Math.floor(f)), u = f - i;
    return S[key][i] + (S[key][i + 1] - S[key][i]) * u;
  }
  function sims(P) {
    if (cache.key !== P.key) {
      const S = { main: integrate(P, P.m) };
      if (P.show4) S.m4 = integrate(P, 4 * P.m);
      let aMin = 0; for (let i = 0; i <= S.main.N; i += 1) aMin = Math.min(aMin, S.main.a[i]);
      S.aMin = aMin;
      cache = { key: P.key, S };
    }
    return cache.S;
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 4, y - 10, tw + 8, 20);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-12, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  const fmt = (v, d) => `${v < -1e-9 ? '−' : ''}${Math.abs(v).toFixed(d)}`;
  const sig = v => { const a = Math.abs(v); return a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toPrecision(2); };
  function fmtMass(m) { return m < 1 ? `${sig(m * 1e3)} g` : `${sig(m)} kg`; }
  function fmtE(J) {
    const a = Math.abs(J);
    if (a >= 1e6) return `${sig(J / 1e6)} MJ`;
    if (a >= 1e3) return `${sig(J / 1e3)} kJ`;
    if (a >= 1 || a === 0) return `${sig(J)} J`;
    return `${sig(J * 1e3)} mJ`;
  }
  function fmtF(N) { const a = Math.abs(N); return a >= 1000 ? `${sig(N / 1e3)} kN` : a >= 0.1 ? `${sig(N)} N` : `${sig(N * 1e3)} mN`; }
  function arrowV(api, ctx, x, y, len, color, label, side) {   // 鉛直箭頭（len 正 = 向下）
    if (Math.abs(len) < 3) return;
    api.drawArrow(ctx, x, y, x, y + len, color, 1.2);
    if (label) tag(ctx, label, x + (side === 'left' ? -8 : 8), y + len + (len > 0 ? -10 : 10), color, side === 'left' ? 'right' : 'left');
  }

  // 物體外觀：依質量猜：咖啡濾紙／球／跳傘者
  function drawObject(ctx, x, y, P, s, alpha, chuteFrac) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y);
    if (chuteFrac > 0) {
      const R = (18 + 34 * chuteFrac) * s;
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(-6 * s, -6 * s); ctx.lineTo(-R, -70 * s); ctx.moveTo(6 * s, -6 * s); ctx.lineTo(R, -70 * s); ctx.moveTo(0, -8 * s); ctx.lineTo(0, -70 * s - R * 0.45); ctx.stroke();
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.ellipse(0, -70 * s, R, R * 0.5 * (0.4 + 0.6 * chuteFrac), 0, Math.PI, 2 * Math.PI); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#c2410c'; ctx.stroke();
    }
    if (P.m < 0.02) {               // 咖啡濾紙（側視：有摺邊的淺杯）
      ctx.fillStyle = '#f5f5f4'; ctx.strokeStyle = '#a8a29e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-26 * s, -8 * s); ctx.lineTo(26 * s, -8 * s); ctx.lineTo(14 * s, 8 * s); ctx.lineTo(-14 * s, 8 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      for (let k = -3; k <= 3; k += 1) { ctx.beginPath(); ctx.moveTo(k * 7 * s, -8 * s); ctx.lineTo(k * 4.2 * s, 8 * s); ctx.stroke(); }
    } else if (P.m >= 20) {          // 跳傘者（俯臥姿）
      ctx.fillStyle = C.obj; ctx.strokeStyle = C.obj; ctx.lineCap = 'round';
      ctx.lineWidth = 7 * s; ctx.beginPath(); ctx.moveTo(-16 * s, 0); ctx.lineTo(12 * s, 0); ctx.stroke();
      ctx.lineWidth = 4 * s; ctx.beginPath();
      ctx.moveTo(10 * s, 0); ctx.lineTo(18 * s, -10 * s); ctx.lineTo(26 * s, -14 * s);
      ctx.moveTo(-14 * s, 0); ctx.lineTo(-24 * s, -8 * s); ctx.lineTo(-32 * s, -6 * s); ctx.stroke();
      ctx.beginPath(); ctx.arc(19 * s, 1 * s, 6 * s, 0, 2 * Math.PI); ctx.fill();
      ctx.lineCap = 'butt';
    } else {
      const g = ctx.createRadialGradient(-5 * s, -5 * s, 2, 0, 0, 16 * s);
      g.addColorStop(0, '#cbd5e1'); g.addColorStop(1, '#475569');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 15 * s, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- 場景：鏡頭跟著物體往下 ----------
  function drawScene(api, ctx, P, S, t, r, compact) {
    const grad = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    grad.addColorStop(0, '#eaf3fd'); grad.addColorStop(1, '#f8fafc');
    ctx.fillStyle = grad; ctx.fillRect(r.x, r.y, r.w, r.h);
    const kTime = P.T / DISP;                                   // 實際秒 / 畫面秒
    const vRef = Math.max(P.vt, P.chute ? P.vt : 0, 1e-6);
    const pxm = (compact ? 90 : 120) * kTime / vRef;             // 終端速度時背景約以 120 px/s 往上捲
    const step = niceStep(70 / pxm, 1);
    const y = sample(S.main, 'y', t), v = sample(S.main, 'v', t), a = sample(S.main, 'a', t), Dn = sample(S.main, 'D', t);
    const ox = r.x + r.w * 0.5, oy = r.y + r.h * (compact ? 0.5 : 0.42);
    // 高度刻度（落下距離）
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    const k0 = Math.floor((y - (oy - r.y) / pxm) / step) - 1, k1 = Math.ceil((y + (r.y + r.h - oy) / pxm) / step) + 1;
    for (let k = Math.max(0, k0); k <= k1; k += 1) {
      const yy = oy + (k * step - y) * pxm;
      ctx.strokeStyle = 'rgba(148,163,184,.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(r.x, yy); ctx.lineTo(r.x + 18, yy); ctx.moveTo(r.x + r.w - 18, yy); ctx.lineTo(r.x + r.w, yy); ctx.stroke();
      ctx.setLineDash([2, 6]); ctx.beginPath(); ctx.moveTo(r.x + 18, yy); ctx.lineTo(r.x + r.w - 18, yy); ctx.stroke(); ctx.setLineDash([]);
      if (yy > r.y + 20 && yy < r.y + r.h - 2 && !(compact && yy - 9 > oy + 40 && yy - 9 < oy + 92)) text(ctx, `${+(k * step).toPrecision(3)} m`, r.x + 22, yy - 9, C.axis, 12, 'left');
    }
    // 自由落體對照
    if (P.showFree) {
      const yf = 0.5 * G * t * t;
      const fy = oy + (yf - y) * pxm;
      if (fy < r.y + r.h - 76) {
        const gx = ox - r.w * 0.24;
        drawObject(ctx, gx, fy, P, compact ? 0.6 : 0.75, 0.35, 0);
        text(ctx, '無阻力', gx, fy + 26, C.ghost, 13, 'center', 'middle', 'bold ');
      } else {
        tag(ctx, compact ? `無阻力：已在下方 ${sig(yf - y)} m ↓` : `無阻力的同一物體已在下方 ${sig(yf - y)} m ↓`, r.x + r.w / 2, r.y + r.h - 18, C.axis);
      }
    }
    ctx.restore();
    // 物體與力
    const chuteFrac = P.chute && t > P.tOpen ? Math.min(1, (t - P.tOpen) / RAMP) : 0;
    const s = compact ? 0.9 : 1.25;
    drawObject(ctx, ox, oy, P, s, 1, chuteFrac);
    const L0 = compact ? 52 : 70;
    const W = P.m * G;
    const dMax = compact ? 1.8 : 2.4;
    const dLen = Math.min(dMax, Dn / W) * L0;
    arrowV(api, ctx, ox - 6, oy + 4, L0, C.W, `mg = ${fmtF(W)}`, 'left');
    arrowV(api, ctx, ox + 6, oy - 4, -dLen, C.D, `${compact ? '' : '阻力 '}${fmtF(Dn)}${Dn / W > dMax ? '（超出比例）' : ''}`, 'right');
    // 速度、加速度（畫在左右兩側）
    // 速度、加速度：畫在物體右側（向下為正）
    const vx = ox + r.w * 0.29, axx = ox + r.w * 0.39, y1 = oy + 6;
    const vLen = Math.min(1, v / Math.max(P.vt, 1e-9)) * (compact ? 70 : 100);
    arrowV(api, ctx, vx, y1, vLen, C.v, '', 'right');
    text(ctx, 'v', vx, y1 - 12, C.v, 14, 'center', 'middle', 'bold ');
    const aLen = Math.max(-1.6, Math.min(1, a / G)) * (compact ? 56 : 76);
    arrowV(api, ctx, axx, y1, aLen, C.a, '', 'left');
    text(ctx, 'a', axx, aLen < 0 ? y1 + 14 : y1 - 12, C.a, 14, 'center', 'middle', 'bold ');
    // 標籤
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, `t = ${t.toFixed(t < 10 ? 2 : 1)} s`);
    const statusTxt = chuteFrac > 0 && chuteFrac < 1 ? '開傘中：阻力 > 重量，減速' : Math.abs(a) < 0.02 * G ? '幾乎等速：阻力 ≈ 重量' : a > 0 ? '加速中：重量 > 阻力' : '減速中：阻力 > 重量';
    tag(ctx, statusTxt, r.x + r.w / 2, r.y + r.h - (P.showFree ? 44 : 18), C.ink);
    if (compact) text(ctx, `畫面 1 s = 實際 ${sig(kTime)} s`, r.x + 8, r.y + 46, C.axis, 12, 'left');
    else text(ctx, `畫面 1 s = 實際 ${sig(kTime)} s`, r.x + r.w - 8, r.y + 20, C.axis, 12, 'right');
  }

  // ---------- 一般折線圖 ----------
  function plot(ctx, r, o) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 30, b: 26 };
    const X = x => r.x + pad.l + (r.w - pad.l - pad.r) * x / o.T;
    const Y = y => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * (y - o.y0) / (o.y1 - o.y0);
    const xs = niceStep(o.T, o.compact ? 4 : 6), ys = niceStep(o.y1 - o.y0, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let x = 0; x <= o.T + 1e-9; x += xs) {
      ctx.beginPath(); ctx.moveTo(X(x), Y(o.y0)); ctx.lineTo(X(x), Y(o.y1)); ctx.stroke();
      if (X(x) < r.x + r.w - 40) text(ctx, `${+x.toPrecision(4)}`, X(x), r.y + r.h - 12, C.axis, 12, 'center');
    }
    for (let y = Math.ceil(o.y0 / ys) * ys; y <= o.y1 + 1e-9; y += ys) {
      ctx.strokeStyle = Math.abs(y) < 1e-9 ? '#94a3b8' : C.grid;
      ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(o.T), Y(y)); ctx.stroke();
      text(ctx, `${fmt(y, ys < 1 ? (ys < 0.1 ? 2 : 1) : 0)}`, X(0) - 5, Y(y), C.axis, 12, 'right');
    }
    text(ctx, 't（s）', r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
    text(ctx, o.title, r.x + 8, r.y + 15, o.color, 13, 'left', 'middle', 'bold ');
    return { X, Y, pad };
  }
  function trace(ctx, S, key, tMax, X, Y, color, width, dash, alpha = 1) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i <= S.N; i += 2) { if (S.t[i] > tMax) break; const px = X(S.t[i]), py = Y(S[key][i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    if (tMax < S.t[S.N]) ctx.lineTo(X(tMax), Y(sample(S, key, tMax)));
    ctx.stroke(); ctx.restore();
  }

  function drawVT(api, ctx, P, S, t, r, compact) {
    let vMax = 0; for (let i = 0; i <= S.main.N; i += 1) vMax = Math.max(vMax, S.main.v[i]);
    if (S.m4) for (let i = 0; i <= S.m4.N; i += 1) vMax = Math.max(vMax, S.m4.v[i]);
    vMax = Math.max(vMax, P.vt) * 1.18;
    const { X, Y } = plot(ctx, r, { T: P.T, y0: 0, y1: vMax, title: 'v（m/s）對時間', color: C.v, compact });
    ctx.save(); ctx.beginPath(); ctx.rect(r.x + 1, r.y + 24, r.w - 2, r.h - 25); ctx.clip();
    // 終端速度
    const hline = (v, col, lab, right) => {
      api.strokeSegment(ctx, { x: X(0), y: Y(v) }, { x: X(P.T), y: Y(v) }, col, 1.2, [6, 4], 0.9);
      tag(ctx, lab, right ? X(P.T) - 6 : X(0) + 50, Y(v) - 12, col, right ? 'right' : 'left');
    };
    hline(P.vt, C.v, `v_t = ${sig(P.vt)} m/s`, true);
    if (P.chute) hline(P.vt2, C.v, `開傘後 v_t = ${sig(P.vt2)} m/s`, true);
    if (P.show4) {
      hline(P.vt4, '#65a30d', `4m：v_t = ${sig(P.vt4)} m/s（×${P.lin ? 4 : 2}）`, false);
      trace(ctx, S.m4, 'v', t, X, Y, '#65a30d', 2, [8, 4]);
      trace(ctx, S.m4, 'v', 1e9, X, Y, '#65a30d', 2, null, 0.2);
    }
    if (P.showFree) {
      api.strokeSegment(ctx, { x: X(0), y: Y(0) }, { x: X(P.T), y: Y(G * P.T) }, C.ghost, 1.6, [3, 4]);
      const tl = Math.min(P.T * 0.9, vMax * 0.62 / G);   // 標在虛線左上方（那裡沒有其他曲線）
      if (X(tl) - X(0) > 108) tag(ctx, '無阻力 v = gt', X(tl) - 10, Y(G * tl), C.axis, 'right');
      else tag(ctx, '無阻力', X(tl) - 6, Y(G * tl) - 12, C.axis, X(tl) - X(0) > 60 ? 'right' : 'left');
    }
    if (P.chute) api.strokeSegment(ctx, { x: X(P.tOpen), y: Y(0) }, { x: X(P.tOpen), y: Y(vMax) }, C.D, 1, [3, 3], 0.7);
    trace(ctx, S.main, 'v', 1e9, X, Y, C.v, 2.6, null, 0.18);
    trace(ctx, S.main, 'v', t, X, Y, C.v, 2.8);
    ctx.fillStyle = C.v; ctx.beginPath(); ctx.arc(X(t), Y(sample(S.main, 'v', t)), 4.5, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }
  function drawAT(api, ctx, P, S, t, r, compact) {
    const y0 = Math.min(-0.15 * G, S.aMin * 1.12), y1 = G * 1.15;
    const { X, Y } = plot(ctx, r, { T: P.T, y0, y1, title: compact ? 'a（m/s²，向下為正）' : 'a（m/s²，向下為正）對時間：a = g − D/m', color: C.a, compact });
    api.strokeSegment(ctx, { x: X(0), y: Y(G) }, { x: X(P.T), y: Y(G) }, C.ghost, 1.2, [3, 4]);
    tag(ctx, 'g', X(P.T) - 10, Y(G) - 11, C.axis, 'right');
    if (P.show4) trace(ctx, S.m4, 'a', t, X, Y, '#a78bfa', 2, [8, 4]);
    trace(ctx, S.main, 'a', 1e9, X, Y, C.a, 2.6, null, 0.18);
    trace(ctx, S.main, 'a', t, X, Y, C.a, 2.8);
    ctx.fillStyle = C.a; ctx.beginPath(); ctx.arc(X(t), Y(sample(S.main, 'a', t)), 4.5, 0, 2 * Math.PI); ctx.fill();
    if (P.chute && S.aMin < -1) {
      const iMin = Array.prototype.indexOf.call(S.main.a, S.aMin);
      tag(ctx, `開傘：${fmt(S.aMin, 1)} m/s²（向上）`, Math.min(X(S.main.t[iMin]) + 8, r.x + r.w - 190), Y(S.aMin) + 2, C.a, 'left');
    }
  }
  // ---------- 能量長條：減少的位能 = 動能 + 熱 ----------
  function drawEnergy(ctx, P, S, t, r, compact) {
    panel(ctx, r);
    text(ctx, '能量（J）', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const y = sample(S.main, 'y', t), v = sample(S.main, 'v', t);
    const U = P.m * G * y, K = 0.5 * P.m * v * v, Q = Math.max(0, U - K);
    const yEnd = S.main.y[S.main.N];
    const Umax = Math.max(1e-12, P.m * G * yEnd);
    const top = r.y + 40, bot = r.y + r.h - (compact ? 100 : 104), H = bot - top;
    const bw = Math.min(56, (r.w - 40) / 2.6);
    const x1 = r.x + r.w * 0.3 - bw / 2, x2 = r.x + r.w * 0.72 - bw / 2;
    ctx.fillStyle = '#f1f5f9'; ctx.fillRect(x1, top, bw, H); ctx.fillRect(x2, top, bw, H);
    const hU = H * U / Umax, hK = H * K / Umax, hQ = H * Q / Umax;
    ctx.fillStyle = C.U; ctx.fillRect(x1, bot - hU, bw, hU);
    ctx.fillStyle = C.K; ctx.fillRect(x2, bot - hK, bw, hK);
    ctx.fillStyle = C.Q; ctx.fillRect(x2, bot - hK - hQ, bw, hQ);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x1 - 6, bot - hU); ctx.lineTo(x2 + bw + 6, bot - hU); ctx.stroke();
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(r.x + 8, bot); ctx.lineTo(r.x + r.w - 8, bot); ctx.stroke();
    text(ctx, '＝', (x1 + bw + x2) / 2, bot - Math.max(hU, 18) / 2, C.ink, 18, 'center', 'middle', 'bold ');
    text(ctx, compact ? '少的位能' : '減少的位能', x1 + bw / 2, bot + 14, C.U, 13, 'center', 'middle', 'bold ');
    text(ctx, 'mgh', x1 + bw / 2, bot + 31, C.U, 13, 'center');
    text(ctx, '動能＋熱', x2 + bw / 2, bot + 14, C.ink, 13, 'center', 'middle', 'bold ');
    const ly = bot + 50;
    text(ctx, `mgh = ${fmtE(U)}`, r.x + 8, ly, C.U, 13);
    text(ctx, `動能 K = ${fmtE(K)}`, r.x + 8, ly + 17, C.K, 13);
    text(ctx, `熱 Q = ${fmtE(Q)}`, r.x + 8, ly + 34, C.Q, 13);
  }

  function syncVisibility(api) {
    const lin = api.$('drag-mode').value === 'lin';
    api.$('drag-b').closest('.control').hidden = !lin;
    api.$('drag-cd').closest('.control').hidden = lin;
    api.$('drag-A').closest('.control').hidden = lin;
    api.$('drag-chute').closest('.check').hidden = lin;
    const ch = !lin && api.$('drag-chute').checked;
    api.$('drag-topen').closest('.control').hidden = !ch;
    api.$('drag-Ap').closest('.control').hidden = !ch;
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>空氣阻力與終端速度</h2>
  <p class="module-copy">物體落下時，空氣阻力隨速率增大；當阻力增加到與重量相等，合力為零，物體改以等速下落，這個速率就是終端速度 <span data-latex="v_t"></span>。和沒有阻力的自由落體比較，看速度、加速度與能量怎麼變。</p></div>
  <div class="legend" aria-label="空氣阻力圖例">
    <span class="red"><i class="dot"></i>重力 mg</span>
    <span class="orange"><i class="dot"></i>空氣阻力 D、動能</span>
    <span class="green"><i class="dot"></i>速度 v</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span class="blue"><i class="dot"></i>減少的位能</span>
    <span class="yellow"><i class="dot"></i>熱</span>
    <span><i class="dot" style="background:#94a3b8"></i>無阻力對照</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="drag-b1">終端速度<small></small></div>
  <div class="badge" id="drag-b2">速度<small></small></div>
  <div class="badge" id="drag-b3">加速度<small></small></div>
  <div class="badge" id="drag-b4">能量<small></small></div>
</div>
<div class="plot-wrap"><canvas id="drag-canvas" role="img" aria-label="落下物體的受力圖（重力與空氣阻力），旁邊是速度對時間、加速度對時間圖，以及減少的位能等於動能加熱的能量長條。"></canvas></div>
<div class="controls">
  <div class="control"><label for="drag-mode">阻力模型：</label>
    <select id="drag-mode"><option value="quad" selected>二次阻力 D = ½ρC_dAv²</option><option value="lin">線性阻力 D = bv</option></select></div>
  <div class="control"><label for="drag-m">質量 m：<span id="drag-m-out">80 kg</span></label>
    <input id="drag-m" type="range" min="-3" max="2" step="0.001" value="1.903"></div>
  <div class="control"><label for="drag-cd">阻力係數 C_d：<span id="drag-cd-out">0.70</span></label>
    <input id="drag-cd" type="range" min="0.2" max="1.5" step="0.05" value="0.7"></div>
  <div class="control"><label for="drag-A">迎風面積 A：<span id="drag-A-out">0.70 m²</span></label>
    <input id="drag-A" type="range" min="-3" max="0.5" step="0.001" value="-0.155"></div>
  <div class="control"><label for="drag-b">阻力常數 b：<span id="drag-b-out">2.0 kg/s</span></label>
    <input id="drag-b" type="range" min="-2" max="2" step="0.001" value="0.301"></div>
  <div class="control"><label for="drag-topen">開傘時刻：<span id="drag-topen-out">12 s</span></label>
    <input id="drag-topen" type="range" min="1" max="30" step="0.5" value="12"></div>
  <div class="control"><label for="drag-Ap">傘面積：<span id="drag-Ap-out">25 m²</span></label>
    <input id="drag-Ap" type="range" min="5" max="60" step="1" value="25"></div>
  <div class="control"><label for="drag-speed">播放速度：<span id="drag-speed-out">1.00x</span></label>
    <input id="drag-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="drag-p-sky">跳傘：終端速度</button>
  <button type="button" class="preset" id="drag-p-chute">降落傘：開傘減速</button>
  <button type="button" class="preset" id="drag-p-filter">咖啡濾紙：疊 4 張</button>
  <button type="button" class="preset" id="drag-p-lin">線性阻力：v_t ∝ m</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="drag-chute">打開降落傘</label>
  <label class="check"><input type="checkbox" id="drag-free" checked>顯示無阻力（自由落體）對照</label>
  <label class="check"><input type="checkbox" id="drag-4m">對照：質量 4 倍、形狀不變（如疊 4 張濾紙）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>剛放手時速度為零、沒有阻力，加速度就是 g（v–t 圖起點斜率和自由落體一樣）；越落越快，阻力越大，加速度越來越小，最後阻力等於重量，a = 0、等速下落。跳傘者約 50 m/s；開傘後阻力瞬間遠大於重量，加速度向上（減速），速度降到只剩約 6 m/s 的新終端速度。咖啡濾紙很好在教室示範：疊 4 張（質量 4 倍、形狀相同），二次阻力下終端速度只變 2 倍（<span data-latex="v_t\propto\sqrt{m}"></span>），量落地時間就能驗證。</p>
  <p><strong>強調：</strong>終端速度時合力為零，不是「沒有力」。到達終端速度後，減少的重力位能全部變成熱（能量長條中動能不再增加）。雨滴是好例子：直徑 4 mm 的雨滴質量約 34 mg，若沒有空氣阻力從 1000 m 高的雲落下，著地速率可達 <span data-latex="\sqrt{2gh}\approx140"></span> m/s；實際上二次阻力使它的終端速度只有約 9 m/s（毛毛雨更慢），所以被雨打到不會受傷。</p>
</section>
<style>#drag-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#drag-canvas{height:820px;min-height:780px}}</style>`,

    init(api) {
      const ids = ['drag-mode', 'drag-m', 'drag-cd', 'drag-A', 'drag-b', 'drag-topen', 'drag-Ap'];
      const checks = ['drag-chute', 'drag-4m'];
      const presets = {
        'drag-p-sky': [['quad', 1.903, 0.7, -0.155, 0.301, 12, 25], [false, false]],
        'drag-p-chute': [['quad', 1.903, 0.7, -0.155, 0.301, 12, 25], [true, false]],
        'drag-p-filter': [['quad', -3, 1.2, -1.959, 0.301, 12, 25], [false, true]],
        'drag-p-lin': [['lin', 0, 0.7, -0.155, 0.301, 12, 25], [false, true]]
      };
      const mark = id => document.querySelectorAll('#panel-drag .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, [vals, cks]] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ids.forEach((k, i) => { api.$(k).value = String(vals[i]); });
          checks.forEach((k, i) => { api.$(k).checked = cks[i]; });
          mark(id); syncVisibility(api); state.key = ''; api.redraw();
        });
      }
      for (const id of [...ids, ...checks]) {
        api.$(id).addEventListener('input', () => { mark(null); syncVisibility(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncVisibility(api); });
      }
      syncVisibility(api);
    },

    playback(api) { return api.number('drag-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastNow = 0; },

    draw(api) {
      const P = params(api);
      const S = sims(P);
      const now = api.time;
      if (now < lastNow) state.key = '';
      lastNow = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const td = Math.min((now - state.tStart) % (DISP + HOLD), DISP);
      const t = td / DISP * P.T;

      api.setText('drag-m-out', fmtMass(P.m));
      api.setText('drag-cd-out', P.cd.toFixed(2));
      api.setText('drag-A-out', P.A < 0.01 ? `${sig(P.A * 1e4)} cm²` : `${sig(P.A)} m²`);
      api.setText('drag-b-out', `${sig(P.b)} kg/s`);
      api.setText('drag-topen-out', `${api.number('drag-topen').toFixed(1)} s`);
      api.setText('drag-Ap-out', `${P.Ap.toFixed(0)} m²（C_d = ${CD_CHUTE}）`);
      api.setText('drag-speed-out', `${api.number('drag-speed').toFixed(2)}x`);

      const v = sample(S.main, 'v', t), a = sample(S.main, 'a', t), Dn = sample(S.main, 'D', t), y = sample(S.main, 'y', t);
      const W = P.m * G;
      api.$('drag-b1').innerHTML = P.lin
        ? `終端速度 v_t = ${sig(P.vt)} m/s<small>${api.math('v_t=mg/b')}；時間常數 τ = m/b = ${sig(P.m / P.b)} s</small>`
        : `終端速度 v_t = ${sig(P.vt)} m/s<small>${api.math('v_t=\\sqrt{2mg/(\\rho C_dA)}')}${P.chute ? `；開傘後 ${sig(P.vt2)} m/s` : `，ρ = ${RHO} kg/m³`}</small>`;
      api.$('drag-b2').innerHTML = `v = ${sig(v)} m/s<small>無阻力同時刻 v = gt = ${sig(G * t)} m/s；已落下 ${sig(y)} m</small>`;
      api.$('drag-b3').innerHTML = `a = ${fmt(a, 2)} m/s²<small>${api.math('a=g-D/m')}；阻力 ${fmtF(Dn)}，重量 ${fmtF(W)}${a < -0.01 ? '（向上減速）' : ''}</small>`;
      const U = W * y, K = 0.5 * P.m * v * v, Q = Math.max(0, U - K);
      api.$('drag-b4').innerHTML = `熱 Q = ${fmtE(Q)}（${U > 0 ? (Q / U * 100).toFixed(0) : 0}%）<small>減少的位能 mgh = 動能 ½mv² + 熱：${fmtE(U)} = ${fmtE(K)} + ${fmtE(Q)}</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('drag-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, en, g1, g2;
      if (compact) {
        const ew = Math.max(140, Math.round(w * 0.4));
        scene = { x: 6, y: 6, w: w - ew - 18, h: 330 };
        en = { x: scene.x + scene.w + 6, y: 6, w: ew, h: 330 };
        const gy = scene.y + scene.h + 8, gh = (h - gy - 58) / 2;
        g1 = { x: 6, y: gy, w: w - 12, h: gh };
        g2 = { x: 6, y: gy + gh + 8, w: w - 12, h: gh };
      } else {
        const sw = Math.max(260, Math.min(340, w * 0.27)), ew = Math.max(200, Math.min(240, w * 0.19));
        scene = { x: 8, y: 8, w: sw, h: h - 16 };
        en = { x: w - ew - 8, y: 8, w: ew, h: h - 16 };
        const gx = scene.x + scene.w + 12, gw = en.x - 12 - gx, gh = (h - 16 - 10) / 2;
        g1 = { x: gx, y: 8, w: gw, h: gh };
        g2 = { x: gx, y: 8 + gh + 10, w: gw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, S, t, scene, compact);
      ctx.restore();
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(scene.x + 0.5, scene.y + 0.5, scene.w - 1, scene.h - 1);
      drawEnergy(ctx, P, S, t, en, compact);
      drawVT(api, ctx, P, S, t, g1, compact);
      drawAT(api, ctx, P, S, t, g2, compact);
    }
  };
})();
