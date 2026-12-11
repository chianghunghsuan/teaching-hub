// 波的反射與透射（繩波脈衝）。
// 波速 v = √(T/μ)（T 張力、μ 線密度）。兩條繩相接時張力相同，μ 不同 → 波速不同。
// 以「位移振幅」計（本實驗的 r、t 都指繩子橫向位移的振幅比）：
//   r = (Z₁ − Z₂)/(Z₁ + Z₂)，t = 2Z₁/(Z₁ + Z₂)，Z = √(Tμ)（同張力時 Z ∝ √μ）。
//   邊界兩側位移必須相同（繩子不斷）→ 1 + r = t；邊界兩側斜率造成的橫向力必須相同 → 上式。
//   固定端 Z₂ → ∞：r = −1（反射倒立）；自由端 Z₂ → 0：r = +1（反射正立），端點位移是入射的 2 倍。
//   輕繩 → 重繩（μ₂ > μ₁）：r < 0 倒立；重繩 → 輕繩：r > 0 正立；透射波一定正立。
// 能量（功率 ∝ Z·振幅²）：反射比 R = r²、透射比 = (Z₂/Z₁)t²，兩者和為 1。
// 解析解（d'Alembert）：入射 y_i = A·s((x₀ + v₁t − x)/W)；反射 y_r(x,t) = r·y_i(−x,t)（鏡像脈衝）；
//   透射 y_t(x,t) = t·A·s((x₀ + v₁t − x·v₁/v₂)/W)：脈衝寬度變為 W·v₂/v₁（頻率不變，波速改變 → 寬度改變）。
//   s(ξ) 是脈衝形狀，ξ = 從脈衝前緣往後量的距離 / W（0 為前緣、1 為尾端）。
(() => {
  const ID = 'wavereflect';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { inc: '#2563eb', ref: '#ea580c', tra: '#15803d', rope: '#1f2933', rope2: '#475569', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#94a3b8' };
  const HOLD = 1.2;

  let state = { key: '', tStart: 0 };
  let lastNow = 0;

  function shape(kind, xi) {
    if (xi <= 0 || xi >= 1) return 0;
    if (kind === 'sym') return Math.sin(Math.PI * xi);
    // 不對稱：前緣陡、尾巴緩
    return xi < 0.22 ? Math.sin(Math.PI / 2 * xi / 0.22) : 0.5 * (1 + Math.cos(Math.PI * (xi - 0.22) / 0.78));
  }

  function params(api) {
    const P = {
      mode: api.$('wr-mode').value, kind: api.$('wr-shape').value,
      T: api.number('wr-T'), mu1: api.number('wr-mu1'), lr: api.number('wr-ratio'), W: api.number('wr-width')
    };
    P.ratio = Math.pow(2, P.lr);                 // μ₂/μ₁
    P.mu2 = P.mu1 * P.ratio;
    P.v1 = Math.sqrt(P.T / P.mu1);
    P.v2 = Math.sqrt(P.T / P.mu2);
    const z = Math.sqrt(P.ratio);               // Z₂/Z₁
    if (P.mode === 'fixed') { P.r = -1; P.t = 0; }
    else if (P.mode === 'free') { P.r = 1; P.t = 2; }
    else { P.r = (1 - z) / (1 + z); P.t = 2 / (1 + z); }
    P.z = z;
    P.R = P.r * P.r;
    P.TE = P.mode === 'join' ? z * P.t * P.t : 0;
    P.xmin = P.mode === 'join' ? -4 : -6;
    P.xmax = P.mode === 'join' ? 4 : 0.9;
    P.x0 = P.xmin + P.W + 0.35;                   // 入射脈衝前緣的起始位置
    P.tEnd = (P.W - 2 * P.x0) / P.v1;            // 反射脈衝回到起點附近
    P.key = [P.mode, P.kind, P.T, P.mu1, P.lr, P.W].join('|');
    return P;
  }
  // 各分量（單位振幅 A = 1）
  const yInc = (P, x, t) => shape(P.kind, (P.x0 + P.v1 * t - x) / P.W);
  const yRef = (P, x, t) => P.r * shape(P.kind, (P.x0 + P.v1 * t + x) / P.W);
  const yTra = (P, x, t) => P.t * shape(P.kind, (P.x0 + P.v1 * t - x * P.v1 / P.v2) / P.W);

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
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
  const sgn = (v, d = 2) => `${v < -1e-9 ? '−' : v > 1e-9 ? '+' : ''}${Math.abs(v).toFixed(d)}`;
  // skipZero：分量曲線只畫不為零的部分（不在平衡位置上多畫一條虛線）
  function curve(ctx, xs, fx, X, Y, color, width, dash, alpha = 1, skipZero = false) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    let pen = false;
    const vals = xs.map(fx);
    xs.forEach((x, i) => {
      const on = !skipZero || Math.abs(vals[i]) > 1e-4 || Math.abs(vals[i - 1] || 0) > 1e-4 || Math.abs(vals[i + 1] || 0) > 1e-4;
      if (!on) { pen = false; return; }
      const y = Y(vals[i]);
      if (pen) ctx.lineTo(X(x), y); else { ctx.moveTo(X(x), y); pen = true; }
    });
    ctx.stroke(); ctx.restore();
  }
  const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

  // ---------- 繩子 ----------
  function drawString(api, ctx, P, t, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const mL = compact ? 30 : 34, mR = compact ? 14 : 28;
    const X = x => r.x + mL + (x - P.xmin) / (P.xmax - P.xmin) * (r.w - mL - mR);
    const y0 = r.y + r.h * 0.62;
    const A = Math.min(r.h * 0.17, compact ? 50 : 60);
    const Y = y => y0 - A * y;
    const X0 = X(0);
    const showComp = api.$('wr-comp').checked;
    const showImg = api.$('wr-img').checked && P.mode !== 'join';
    const n = compact ? 360 : 700;

    // 背景：兩段繩的區域
    if (P.mode === 'join') {
      ctx.fillStyle = P.ratio >= 1 ? 'rgba(71,85,105,.06)' : 'rgba(71,85,105,.03)';
      ctx.fillRect(X0, r.y, r.x + r.w - X0, r.h);
    }
    // 平衡位置
    api.strokeSegment(ctx, { x: X(P.xmin), y: y0 }, { x: X(P.xmax), y: y0 }, '#cbd5e1', 1, [4, 4]);
    // 邊界
    if (P.mode === 'fixed') {
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(X0, r.y + 40, 26, r.h - 60);
      ctx.save(); ctx.beginPath(); ctx.rect(X0, r.y + 40, 26, r.h - 60); ctx.clip();
      ctx.strokeStyle = C.wall; ctx.lineWidth = 1;
      for (let k = 0; k < r.h + 40; k += 12) { ctx.beginPath(); ctx.moveTo(X0, r.y + 40 + k); ctx.lineTo(X0 + 26, r.y + 40 + k - 26); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(X0, r.y + 40); ctx.lineTo(X0, r.y + r.h - 20); ctx.stroke();
    } else if (P.mode === 'free') {
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(X0 + 8, r.y + 40); ctx.lineTo(X0 + 8, r.y + r.h - 20); ctx.stroke(); ctx.lineCap = 'butt';
    } else {
      api.strokeSegment(ctx, { x: X0, y: r.y + 40 }, { x: X0, y: r.y + r.h - 20 }, '#94a3b8', 1.2, [3, 4]);
    }

    // 鏡像（假想）脈衝：邊界外的入射與反射，淡色點線
    if (showImg) {
      const xs = range(0, P.xmax, 120);
      curve(ctx, xs, x => yInc(P, x, t), X, Y, C.inc, 1.6, [2, 4], 0.55, true);
      curve(ctx, xs, x => yRef(P, x, t), X, Y, C.ref, 1.6, [2, 4], 0.55, true);
    }
    // 分量
    if (showComp) {
      const xs1 = range(P.xmin, 0, n);
      curve(ctx, xs1, x => yInc(P, x, t), X, Y, C.inc, 2, [7, 5], 0.9, true);
      curve(ctx, xs1, x => yRef(P, x, t), X, Y, C.ref, 2, [7, 5], 0.9, true);
    }
    // 合成後的繩子
    const xs1 = range(P.xmin, 0, n);
    curve(ctx, xs1, x => yInc(P, x, t) + yRef(P, x, t), X, Y, C.rope, 3);
    let yEnd = (1 + P.r) * yInc(P, 0, t);
    if (P.mode === 'join') {
      const w2 = Math.max(1.5, Math.min(8, 3 * P.z));
      const xs2 = range(0, P.xmax, n);
      if (showComp) curve(ctx, xs2, x => yTra(P, x, t), X, Y, C.tra, 2, [7, 5], 0.9, true);
      curve(ctx, xs2, x => yTra(P, x, t), X, Y, P.ratio >= 1 ? C.rope2 : '#64748b', w2);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X0, Y(yEnd), 4.5, 0, 2 * Math.PI); ctx.fill();
    } else if (P.mode === 'fixed') {
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X0, y0, 4.5, 0, 2 * Math.PI); ctx.fill();
    } else {
      // 自由端：繩端套在光滑桿上的輕環
      ctx.strokeStyle = C.ink; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(X0 + 8, Y(yEnd), 7, 10, 0, 0, 2 * Math.PI); ctx.stroke();
    }

    // 標示 2A、−A 參考高度
    ctx.save(); ctx.setLineDash([2, 5]); ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    for (const k of [1, -1, 2]) { ctx.beginPath(); ctx.moveTo(X(P.xmin), Y(k)); ctx.lineTo(X(P.xmax), Y(k)); ctx.stroke(); }
    ctx.restore();
    text(ctx, 'A', X(P.xmin) - 4, Y(1), C.axis, 12, 'right');
    text(ctx, '2A', X(P.xmin) - 4, Y(2), C.axis, 12, 'right');
    text(ctx, '−A', X(P.xmin) - 4, Y(-1), C.axis, 12, 'right');

    // 行進方向箭頭（脈衝中心在畫面內才畫）
    const yArr = Y(2) - 8;
    const arrow = (xc, dir, color, label) => {
      if (xc < P.xmin + 0.1 || xc > P.xmax - 0.1) return;
      const px = X(xc), len = compact ? 26 : 36;
      api.drawArrow(ctx, px - dir * len / 2, yArr, px + dir * len / 2, yArr, color, 1);
      text(ctx, label, px, yArr - 14, color, 13, 'center', 'middle', 'bold ');
    };
    const lead = P.x0 + P.v1 * t;
    const cInc = lead - P.W / 2;
    if (cInc < 0) arrow(cInc, 1, C.inc, '入射');
    const cRef = -lead + P.W / 2;
    if (cRef < 0 && Math.abs(P.r) > 0.02) arrow(cRef, -1, C.ref, P.r < 0 ? '反射（倒立）' : '反射（正立）');
    if (P.mode === 'join') {
      const cTra = (lead - P.W / 2) * P.v2 / P.v1;
      if (cTra > 0) arrow(cTra, 1, C.tra, '透射（正立）');
    }

    // 標籤
    const top = r.y + 8;
    if (P.mode === 'join') {
      if (compact) api.drawSceneLabel(ctx, r.x + 8, top, `v₁ = ${P.v1.toFixed(2)}、v₂ = ${P.v2.toFixed(2)} m/s`);
      else {
        api.drawSceneLabel(ctx, r.x + 8, top, `繩 1（μ₁ = ${P.mu1.toFixed(2)} kg/m）：v₁ = ${P.v1.toFixed(2)} m/s`);
        api.drawSceneLabel(ctx, r.x + r.w - 44, top, `繩 2（μ₂ = ${P.mu2.toFixed(2)} kg/m）：v₂ = ${P.v2.toFixed(2)} m/s`, 'right');
      }
    } else {
      api.drawSceneLabel(ctx, r.x + 8, top, `${P.mode === 'fixed' ? '固定端：端點不能動' : '自由端：端點可沿桿上下滑動'}｜v = ${P.v1.toFixed(2)} m/s`);
    }
    const yb = r.y + r.h - 12;
    if (P.mode === 'join') {
      text(ctx, P.ratio > 1.001 ? '輕繩 → 重繩' : P.ratio < 0.999 ? '重繩 → 輕繩' : '兩繩相同：不反射', X0, yb, C.axis, 13, 'center', 'middle', 'bold ');
    } else if (!compact) {
      text(ctx, showImg ? '點線：邊界外的假想脈衝（鏡像），與入射脈衝同時抵達邊界' : '', X(P.xmin), yb, C.axis, 13, 'left');
    }
  }

  // ---------- 邊界點位移對時間 ----------
  function drawBoundary(api, ctx, P, t, r, compact) {
    panel(ctx, r);
    const pad = { l: 40, r: 14, t: 30, b: 26 };
    const T = P.tEnd;
    const yLo = -1.2, yHi = 2.2;
    const X = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / T;
    const Y = y => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * (y - yLo) / (yHi - yLo);
    text(ctx, compact ? '邊界點的位移 y(0, t)' : '邊界點（x = 0）的位移對時間', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const st = niceStep(T, compact ? 4 : 6);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let tt = 0; tt <= T + 1e-9; tt += st) {
      ctx.beginPath(); ctx.moveTo(X(tt), Y(yLo)); ctx.lineTo(X(tt), Y(yHi)); ctx.stroke();
      if (X(tt) < r.x + r.w - 52) text(ctx, `${+tt.toFixed(2)}`, X(tt), r.y + r.h - 12, C.axis, 12, 'center');
    }
    for (const y of [-1, 0, 1, 2]) {
      ctx.strokeStyle = y === 0 ? '#94a3b8' : C.grid;
      ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(T), Y(y)); ctx.stroke();
      text(ctx, y === 0 ? '0' : `${y === -1 ? '−' : ''}${Math.abs(y) === 1 ? '' : Math.abs(y)}A`, X(0) - 5, Y(y), C.axis, 12, 'right');
    }
    text(ctx, 't（s）', r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
    const ts = range(0, T, 400);
    curve(ctx, ts, tt => yInc(P, 0, tt), X, Y, C.inc, 1.6, [6, 4], 0.8, true);
    const tNow = Math.min(t, T);
    curve(ctx, range(0, tNow, Math.max(2, Math.round(400 * tNow / T))), tt => (1 + P.r) * yInc(P, 0, tt), X, Y, C.ink, 2.6);
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X(tNow), Y((1 + P.r) * yInc(P, 0, tNow)), 4.5, 0, 2 * Math.PI); ctx.fill();
    const lab = P.mode === 'fixed' ? '固定端：恆為 0' : compact ? `(1 + r) = ${(1 + P.r).toFixed(2)} 倍` : `邊界位移 = (1 + r) × 入射 = ${(1 + P.r).toFixed(2)} 倍`;
    text(ctx, lab, r.x + r.w - 10, r.y + 15, C.ink, 13, 'right', 'middle', 'bold ');
    text(ctx, '虛線：入射脈衝單獨到達邊界', r.x + r.w - 10, r.y + pad.t + 8, C.inc, 13, 'right');
  }

  // ---------- r、t 對 μ₂/μ₁ ----------
  function drawCoef(api, ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 40, r: 14, t: 30, b: 26 };
    const lo = -4, hi = 4, yLo = -1.6, yHi = 2.5;
    const X = l => r.x + pad.l + (r.w - pad.l - pad.r) * (l - lo) / (hi - lo);
    const Y = y => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * (y - yLo) / (yHi - yLo);
    text(ctx, compact ? '振幅比 r、t 對 μ₂/μ₁' : '反射振幅比 r、透射振幅比 t 對線密度比 μ₂/μ₁', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const labs = { '-4': '1/16', '-2': '1/4', '0': '1', '2': '4', '4': '16' };
    for (let l = lo; l <= hi; l += 1) {
      ctx.beginPath(); ctx.moveTo(X(l), Y(yLo)); ctx.lineTo(X(l), Y(yHi)); ctx.stroke();
      if (labs[String(l)]) text(ctx, labs[String(l)], X(l), r.y + r.h - 12, C.axis, 12, 'center');
    }
    for (const y of [-1, 0, 1, 2]) {
      ctx.strokeStyle = y === 0 ? '#94a3b8' : C.grid;
      ctx.beginPath(); ctx.moveTo(X(lo), Y(y)); ctx.lineTo(X(hi), Y(y)); ctx.stroke();
      text(ctx, `${y < 0 ? '−' : ''}${Math.abs(y)}`, X(lo) - 5, Y(y), C.axis, 12, 'right');
    }
    const ls = range(lo, hi, 200);
    const rr = l => { const z = Math.sqrt(Math.pow(2, l)); return (1 - z) / (1 + z); };
    const tt = l => 2 / (1 + Math.sqrt(Math.pow(2, l)));
    curve(ctx, ls, rr, X, Y, C.ref, 2.4);
    curve(ctx, ls, tt, X, Y, C.tra, 2.4);
    text(ctx, 't', X(-1.3), Y(tt(-1.3)) - 12, C.tra, 14, 'center', 'middle', 'bold ');
    text(ctx, 'r', X(-1.3), Y(rr(-1.3)) - 12, C.ref, 14, 'center', 'middle', 'bold ');
    text(ctx, compact ? '← 趨近自由端' : '← μ₂ → 0：趨近自由端（r → +1、t → 2）', X(lo) + 6, Y(2.32), C.axis, 13, 'left');
    text(ctx, compact ? '趨近固定端 →' : 'μ₂ → ∞：趨近固定端（r → −1、t → 0） →', X(hi) - 6, Y(-1.38), C.axis, 13, 'right');
    // 目前狀態
    let lx;
    if (P.mode === 'join') lx = P.lr;
    else lx = P.mode === 'fixed' ? hi : lo;
    const dot = (y, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(lx), Y(y), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); };
    api.strokeSegment(ctx, { x: X(lx), y: Y(yLo) }, { x: X(lx), y: Y(yHi) }, C.ink, 1, [3, 3], 0.6);
    dot(P.r, C.ref); dot(P.t, C.tra);
    const right = X(lx) < r.x + r.w * 0.6;
    if (P.mode !== 'fixed') text(ctx, `t = ${P.t.toFixed(2)}`, X(lx) + (right ? 10 : -10), Y(P.t) + (P.mode === 'free' ? 14 : -12), C.tra, 13, right ? 'left' : 'right', 'middle', 'bold ');
    text(ctx, `r = ${sgn(P.r)}`, X(lx) + (right ? 10 : -10), Y(P.r) + (P.mode === 'fixed' ? 0 : 12), C.ref, 13, right ? 'left' : 'right', 'middle', 'bold ');
  }

  function syncVisibility(api) {
    const join = api.$('wr-mode').value === 'join';
    api.$('wr-ratio').closest('.control').hidden = !join;
    api.$('wr-img').closest('.check').hidden = join;
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>波的反射與透射</h2>
  <p class="module-copy">繩波脈衝遇到邊界會反射：固定端反射倒立、自由端反射正立；兩條不同線密度的繩子相接時，一部分反射、一部分透射。波速 <span data-latex="v=\sqrt{T/\mu}"></span>，頻率由波源決定、不會改變，所以波速變了，脈衝寬度跟著變。</p></div>
  <div class="legend" aria-label="繩波圖例">
    <span><i class="dot" style="background:#1f2933"></i>繩子（合成位移）</span>
    <span class="blue"><i class="dot"></i>入射脈衝</span>
    <span class="orange"><i class="dot"></i>反射脈衝</span>
    <span class="green"><i class="dot"></i>透射脈衝</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="wr-b1">波速<small></small></div>
  <div class="badge" id="wr-b2">反射<small></small></div>
  <div class="badge" id="wr-b3">透射<small></small></div>
  <div class="badge" id="wr-b4">能量<small></small></div>
</div>
<div class="plot-wrap"><canvas id="wavereflect-canvas" role="img" aria-label="繩上的脈衝到達固定端、自由端或兩繩接點，畫出入射、反射、透射脈衝與合成後的繩子形狀；下方為邊界點位移對時間圖，以及反射、透射振幅比對線密度比的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="wr-mode">邊界：</label>
    <select id="wr-mode"><option value="fixed" selected>固定端</option><option value="free">自由端</option><option value="join">接另一條繩</option></select></div>
  <div class="control"><label for="wr-shape">脈衝形狀：</label>
    <select id="wr-shape"><option value="asym" selected>不對稱（前緣陡、尾巴緩）</option><option value="sym">對稱（半個正弦）</option></select></div>
  <div class="control"><label for="wr-ratio">線密度比 μ₂/μ₁：<span id="wr-ratio-out">4.00</span></label>
    <input id="wr-ratio" type="range" min="-4" max="4" step="0.1" value="2"></div>
  <div class="control"><label for="wr-T">張力 T：<span id="wr-T-out">2.0 N</span></label>
    <input id="wr-T" type="range" min="0.5" max="8" step="0.1" value="2"></div>
  <div class="control"><label for="wr-mu1">繩 1 線密度 μ₁：<span id="wr-mu1-out">0.20 kg/m</span></label>
    <input id="wr-mu1" type="range" min="0.05" max="0.8" step="0.01" value="0.2"></div>
  <div class="control"><label for="wr-width">脈衝寬度 W：<span id="wr-width-out">0.70 m</span></label>
    <input id="wr-width" type="range" min="0.3" max="1.4" step="0.05" value="0.7"></div>
  <div class="control"><label for="wr-speed">播放速度：<span id="wr-speed-out">1.00x</span></label>
    <input id="wr-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="wr-p-fixed">固定端：反射倒立</button>
  <button type="button" class="preset" id="wr-p-free">自由端：反射正立</button>
  <button type="button" class="preset" id="wr-p-lh">輕繩 → 重繩</button>
  <button type="button" class="preset" id="wr-p-hl">重繩 → 輕繩</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="wr-comp" checked>顯示入射、反射、透射分量（虛線）</label>
  <label class="check"><input type="checkbox" id="wr-img">顯示邊界外的假想脈衝（鏡像法）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看固定端：脈衝到牆時，繩子拉牆、牆以反作用力把繩子往反方向拉，於是反射倒立；用不對稱脈衝可以看出反射後「前緣仍是陡的那一側」在前面，形狀是左右翻轉再上下顛倒。打開「假想脈衝」：固定端就像牆後有一個倒立的脈衝同時迎面而來，兩者在端點永遠抵消；自由端則是正立的假想脈衝，端點位移瞬間變成 2A（看下方邊界位移圖）。</p>
  <p><strong>強調：</strong>輕繩 → 重繩像固定端（反射倒立），重繩 → 輕繩像自由端（反射正立），透射脈衝永遠正立。進入另一條繩時頻率不變、波速改變，所以脈衝寬度變為 <span data-latex="W\,v_2/v_1"></span>（重繩裡變窄、輕繩裡變寬）。r、t 指的是位移振幅比：<span data-latex="1+r=t"></span>（接點兩側位移相同）；重繩 → 輕繩時 t 可以大於 1，但能量仍守恆：<span data-latex="r^2+\dfrac{Z_2}{Z_1}t^2=1"></span>。</p>
</section>
<style>#wavereflect-canvas{height:min(72vh,620px);min-height:520px}
@media (max-width:760px){#wavereflect-canvas{height:760px;min-height:720px}}</style>`,

    init(api) {
      const ids = ['wr-mode', 'wr-ratio'];
      const presets = {
        'wr-p-fixed': ['fixed', 2],
        'wr-p-free': ['free', 2],
        'wr-p-lh': ['join', 2],
        'wr-p-hl': ['join', -2]
      };
      const mark = id => document.querySelectorAll('#panel-wavereflect .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ids.forEach((k, i) => { api.$(k).value = String(vals[i]); });
          mark(id); syncVisibility(api); state.key = ''; api.redraw();
        });
      }
      for (const id of ids) {
        api.$(id).addEventListener('input', () => { mark(null); syncVisibility(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncVisibility(api); });
      }
      syncVisibility(api);
    },

    playback(api) { return api.number('wr-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastNow = 0; },

    draw(api) {
      const P = params(api);
      const now = api.time;
      if (now < lastNow) state.key = '';
      lastNow = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const t = Math.min((now - state.tStart) % (P.tEnd + HOLD), P.tEnd);

      api.setText('wr-ratio-out', `${P.ratio >= 1 ? P.ratio.toFixed(2) : `${P.ratio.toFixed(3)}（≈ 1/${(1 / P.ratio).toFixed(1)}）`}`);
      api.setText('wr-T-out', `${P.T.toFixed(1)} N`);
      api.setText('wr-mu1-out', `${P.mu1.toFixed(2)} kg/m`);
      api.setText('wr-width-out', `${P.W.toFixed(2)} m`);
      api.setText('wr-speed-out', `${api.number('wr-speed').toFixed(2)}x`);

      const join = P.mode === 'join';
      api.$('wr-b1').innerHTML = join
        ? `v₁ = ${P.v1.toFixed(2)}、v₂ = ${P.v2.toFixed(2)} m/s<small>${api.math('v=\\sqrt{T/\\mu}')}；同張力 T = ${P.T.toFixed(1)} N，μ 大的繩波速慢</small>`
        : `波速 v = ${P.v1.toFixed(2)} m/s<small>${api.math('v=\\sqrt{T/\\mu}')}，T = ${P.T.toFixed(1)} N，μ = ${P.mu1.toFixed(2)} kg/m</small>`;
      const orient = P.r < -0.005 ? '倒立' : P.r > 0.005 ? '正立' : '幾乎不反射';
      api.$('wr-b2').innerHTML = P.mode === 'fixed'
        ? `反射 r = −1：倒立<small>固定端不動：入射與反射在端點恆抵消（Z₂ → ∞）</small>`
        : P.mode === 'free'
          ? `反射 r = +1：正立<small>自由端：端點位移 = 1 + r = 2 倍入射（Z₂ → 0）</small>`
          : `反射 r = ${sgn(P.r)}：${orient}<small>${api.math('r=(Z_1-Z_2)/(Z_1+Z_2)')}，${api.math('Z=\\sqrt{T\\mu}\\propto\\sqrt{\\mu}')}（位移振幅比）</small>`;
      api.$('wr-b3').innerHTML = P.mode === 'fixed'
        ? `透射：無<small>能量全部反射；端點位移恆為 0</small>`
        : P.mode === 'free'
          ? `透射：無（端點位移 2A）<small>${api.math('1+r=2')}：入射與反射在端點同向相加</small>`
          : `透射 t = ${P.t.toFixed(2)}：正立<small>${api.math('t=2Z_1/(Z_1+Z_2)=1+r')}；寬度 × v₂/v₁ = ${(P.v2 / P.v1).toFixed(2)}，頻率不變</small>`;
      api.$('wr-b4').innerHTML = join
        ? `能量：反射 ${(P.R * 100).toFixed(0)}%＋透射 ${(P.TE * 100).toFixed(0)}%<small>${api.math('r^2+(Z_2/Z_1)\\,t^2=1')}（功率 ∝ Z × 振幅²）</small>`
        : `能量：100% 反射<small>${P.mode === 'fixed' ? '固定端不做功，脈衝原封不動（但倒立）回來' : '輕環無質量、桿光滑，能量全部反射'}</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('wavereflect-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, g1, g2;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 300 };
        const gy = scene.y + scene.h + 8, gh = (h - gy - 58) / 2;
        g1 = { x: 6, y: gy, w: w - 12, h: gh };
        g2 = { x: 6, y: gy + gh + 8, w: w - 12, h: gh };
      } else {
        scene = { x: 8, y: 8, w: w - 16, h: Math.round(h * 0.56) };
        const gy = scene.y + scene.h + 10, gh = h - gy - 8, gw = (w - 28) / 2;
        g1 = { x: 8, y: gy, w: gw, h: gh };
        g2 = { x: 8 + gw + 12, y: gy, w: gw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawString(api, ctx, P, t, scene, compact);
      ctx.restore();
      drawBoundary(api, ctx, P, t, g1, compact);
      drawCoef(api, ctx, P, g2, compact);
    }
  };
})();
