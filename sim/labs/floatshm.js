// 浮體上下振盪。
// 直立圓柱：截面積 A、高 H、質量 m，浮在密度 ρ 的液體中。g = 9.8 m/s²。
//   平衡：ρ g A h0 = m g ⇒ 浸入深度 h0 = m /(ρA)（需 h0 < H 才浮得起來）。
//   y = 圓柱相對平衡位置向上的位移，浸入深度 s = h0 − y，限制在 [0, H]：
//   合力（向上為正）F = ρ g A·clamp(h0 − y, 0, H) − m g − c v。
//   在 −(H − h0) ≤ y ≤ h0 之間 F = −ρgA·y（沒有阻尼時），就像彈力常數 k = ρgA 的彈簧：
//   ω = √(k/m) = √(ρgA/m) = √(g/h0)，T = 2π√(h0/g)。
//   振幅大於 h0：圓柱會整個跳出液面（只受重力，做鉛直上拋），振幅大於 H − h0：完全沒入，浮力不再增加 → 不再是簡諧運動。
//   阻尼：只在圓柱碰到液體時作用，c = 2ζ m ω（ζ 為阻尼比）。
// 簡化：忽略被帶動的水（附加質量）、水面波浪與液面升降、圓柱傾倒；只考慮鉛直運動。
// 數值方法：參數改變時用 RK4（每週期 600 步）先算好整段運動，動畫與圖都讀這份資料。
(() => {
  const ID = 'floatshm';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { y: '#2563eb', W: '#be123c', B: '#0d9488', a: '#7c3aed', F: '#be123c', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#64748b', liq: '#cce2fd', liqEdge: '#3b82f6', ideal: '#94a3b8' };
  const G = 9.8;
  const PERIODS = 6, HOLD = 1.0;

  let cache = { key: '' };
  let state = { key: '', tStart: 0 };
  let lastApiTime = 0;

  function readParams(api) {
    const P = {
      A: api.number('floatshm-area') * 1e-4, H: api.number('floatshm-height') / 100, m: api.number('floatshm-mass'),
      rho: api.number('floatshm-rho') * 1000, x0: api.number('floatshm-push') / 100, zeta: api.number('floatshm-damp')
    };
    P.h0 = P.m / (P.rho * P.A);
    P.floats = P.h0 < P.H;
    P.k = P.rho * G * P.A;
    P.w = Math.sqrt(P.k / P.m);
    P.T = 2 * Math.PI / P.w;
    P.c = 2 * P.zeta * P.m * P.w;
    P.key = [P.A, P.H, P.m, P.rho, P.x0, P.zeta].join('|');
    return P;
  }
  // 合力（向上為正）
  function force(P, y, v) {
    const s = Math.max(0, Math.min(P.H, P.h0 - y));
    return P.rho * G * P.A * s - P.m * G - (s > 0 ? P.c * v : 0);
  }
  function simulate(P) {
    if (cache.key === P.key) return cache;
    const dt = P.T / 600, tw = PERIODS * P.T, n = Math.ceil(tw / dt) + 1;
    const ys = new Float64Array(n), vs = new Float64Array(n);
    let y = -P.x0, v = 0;
    const acc = (yy, vv) => force(P, yy, vv) / P.m;
    for (let i = 0; i < n; i += 1) {
      ys[i] = y; vs[i] = v;
      const k1y = v, k1v = acc(y, v);
      const k2y = v + 0.5 * dt * k1v, k2v = acc(y + 0.5 * dt * k1y, v + 0.5 * dt * k1v);
      const k3y = v + 0.5 * dt * k2v, k3v = acc(y + 0.5 * dt * k2y, v + 0.5 * dt * k2v);
      const k4y = v + dt * k3v, k4v = acc(y + dt * k3y, v + dt * k3v);
      y += dt / 6 * (k1y + 2 * k2y + 2 * k3y + k4y);
      v += dt / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    }
    // 實際週期：相鄰兩次「向上通過平衡位置」的時間差
    const ups = [];
    for (let i = 1; i < n && ups.length < 3; i += 1) if (ys[i - 1] < 0 && ys[i] >= 0) ups.push((i - 1 + (-ys[i - 1]) / (ys[i] - ys[i - 1])) * dt);
    let yMax = -Infinity, yMin = Infinity, outAir = false, under = false;
    for (let i = 0; i < n; i += 1) {
      yMax = Math.max(yMax, ys[i]); yMin = Math.min(yMin, ys[i]);
      if (ys[i] > P.h0) outAir = true;
      if (ys[i] < -(P.H - P.h0)) under = true;
    }
    cache = { key: P.key, dt, n, tw, ys, vs, yMax, yMin, outAir, under, Treal: ups.length >= 2 ? ups[1] - ups[0] : null };
    return cache;
  }
  function sample(S, t) {
    const f = Math.max(0, Math.min(S.n - 1.001, t / S.dt));
    const i = Math.floor(f), u = f - i;
    return { y: S.ys[i] + (S.ys[i + 1] - S.ys[i]) * u, v: S.vs[i] + (S.vs[i + 1] - S.vs[i]) * u };
  }
  // 線性模型（理想簡諧，含相同阻尼比）
  function ideal(P, t) {
    const z = Math.min(P.zeta, 0.999), wd = P.w * Math.sqrt(1 - z * z);
    return -P.x0 * Math.exp(-z * P.w * t) * (Math.cos(wd * t) + z * P.w / wd * Math.sin(wd * t));
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'left') {
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(left - 4, y - 10, tw + 8, 20);
    text(ctx, s, x, y, color, 13, align, 'middle', 'bold ');
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function cm(v, d = 1) { return `${(v * 100).toFixed(d)} cm`; }

  // ---------- 場景：水槽與圓柱 ----------
  function drawScene(api, ctx, P, S, st, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    // 垂直範圍（m，液面為 0、向上為正）：圓柱底 = y − h0，頂 = y − h0 + H
    const top = Math.max(S.yMax, 0) - P.h0 + P.H + 0.06 * P.H;
    const tankBot = Math.min(S.yMin, -P.x0) - P.h0 - 0.12 * P.H;
    const span = top - tankBot;
    const k = Math.min((r.h - 70) / span, (r.w * 0.5) / Math.max(2 * Math.sqrt(P.A / Math.PI) * 2.2, 0.3));
    const Y = z => r.y + 44 + (top - z) * k;
    const cx = r.x + r.w * 0.5;
    const D = 2 * Math.sqrt(P.A / Math.PI);           // 圓柱直徑
    const halfW = D / 2 * k;
    const tankW = Math.min(r.w - 30, Math.max(halfW * 2 * 3.2, compact ? 200 : 300));
    const tx0 = cx - tankW / 2, tx1 = cx + tankW / 2;
    // 液體與水槽
    ctx.fillStyle = C.liq; ctx.fillRect(tx0, Y(0), tankW, Y(tankBot) - Y(0));
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(tx0, Y(0) - 26); ctx.lineTo(tx0, Y(tankBot)); ctx.lineTo(tx1, Y(tankBot)); ctx.lineTo(tx1, Y(0) - 26); ctx.stroke();
    // 圓柱
    const yb = st.y - P.h0, yt = yb + P.H;
    const body = () => { ctx.beginPath(); ctx.rect(cx - halfW, Y(yt), 2 * halfW, (P.H) * k); };
    ctx.fillStyle = '#e2b77a'; body(); ctx.fill();
    // 圓柱上的刻度（每 10 cm），看得出浸入深度
    for (let d = 0.1; d < P.H - 1e-6; d += 0.1) api.strokeSegment(ctx, { x: cx - halfW, y: Y(yb + d) }, { x: cx - halfW + 8, y: Y(yb + d) }, '#92400e', 1);
    ctx.save(); body(); ctx.clip(); ctx.fillStyle = 'rgba(59,130,246,.2)'; ctx.fillRect(cx - halfW, Y(0), 2 * halfW, Y(tankBot) - Y(0)); ctx.restore();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1.6; body(); ctx.stroke();
    api.strokeSegment(ctx, { x: tx0 + 2, y: Y(0) }, { x: tx1 - 2, y: Y(0) }, C.liqEdge, 2);
    // 平衡位置（圓柱底部在平衡時的位置）
    const eqY = Y(-P.h0);
    api.strokeSegment(ctx, { x: cx - halfW - 34, y: eqY }, { x: cx + halfW + 34, y: eqY }, C.axis, 1.2, [6, 4]);
    text(ctx, '平衡', cx - halfW - 38, eqY, C.axis, 13, 'right');
    // 位移 y（藍）：從平衡位置到目前圓柱底部
    if (Math.abs(st.y) * k > 4) api.drawArrow(ctx, cx + halfW + 22, eqY, cx + halfW + 22, Y(yb), C.y, 1);
    tag(ctx, `y = ${st.y >= 0 ? '+' : '−'}${cm(Math.abs(st.y))}`, cx + halfW + 30, (eqY + Y(yb)) / 2, C.y, 'left');
    // 受力（以 mg 為基準長度）
    const s = Math.max(0, Math.min(P.H, P.h0 - st.y));
    const Bf = P.rho * G * P.A * s, Wf = P.m * G;
    const kf = (compact ? 50 : 70) / Wf;
    const mid = Y(yb + P.H / 2);
    const lx = cx - halfW - 18;
    api.drawArrow(ctx, lx, mid, lx, mid + Wf * kf, C.W, 1);
    tag(ctx, `mg`, lx - 6, mid + Wf * kf - 4, C.W, 'right');
    if (Bf * kf > 3) { api.drawArrow(ctx, lx - 34, mid, lx - 34, mid - Bf * kf, C.B, 1); tag(ctx, 'B', lx - 40, Math.max(18, mid - Bf * kf + 6), C.B, 'right'); }
    const a = force(P, st.y, st.v) / P.m;
    if (Math.abs(a) / G * (compact ? 50 : 70) > 4) {
      const ax = cx + halfW + 70;
      api.drawArrow(ctx, ax, mid, ax, mid - a / G * (compact ? 50 : 70), C.a, 1);
      tag(ctx, 'a', ax + 6, mid - a / G * (compact ? 50 : 70) * 0.5, C.a, 'left');
    }
    const status = s <= 0 ? '跳出液面：只受重力（拋體）' : s >= P.H ? '完全沒入：浮力不再增加' : `浸入 ${cm(s)}：F = −ρgA·y`;
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, status);
    if (!compact) text(ctx, '忽略附加質量與水波', r.x + r.w - 8, r.y + 20, C.axis, 13, 'right');
  }

  // ---------- y–t 圖 ----------
  function drawYT(api, ctx, P, S, t, r, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 12, t: 32, b: 26 };
    const yAbs = Math.max(Math.abs(S.yMax), Math.abs(S.yMin), P.x0, 0.005) * 1.15;
    const TX = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / S.tw;
    const YY = y => r.y + pad.t + (r.h - pad.t - pad.b) * (yAbs - y) / (2 * yAbs);
    // 跳出液面／完全沒入的區域
    const shade = (cond, col) => {
      ctx.fillStyle = col;
      let start = null;
      for (let i = 0; i < S.n; i += 4) {
        const c = cond(S.ys[i]);
        if (c && start === null) start = i;
        if ((!c || i + 4 >= S.n) && start !== null) { ctx.fillRect(TX(start * S.dt), YY(yAbs), TX(i * S.dt) - TX(start * S.dt), YY(-yAbs) - YY(yAbs)); start = null; }
      }
    };
    shade(y => y > P.h0, 'rgba(202,138,4,.12)');
    shade(y => y < -(P.H - P.h0), 'rgba(37,99,235,.10)');
    const ys = niceStep(2 * yAbs * 100, 4) / 100, ts = niceStep(S.tw, compact ? 4 : 7);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let y = Math.ceil(-yAbs / ys) * ys; y <= yAbs + 1e-9; y += ys) {
      ctx.beginPath(); ctx.moveTo(TX(0), YY(y)); ctx.lineTo(TX(S.tw), YY(y)); ctx.stroke();
      text(ctx, `${+(y * 100).toFixed(1)}`, TX(0) - 5, YY(y), C.axis, 12, 'right');
    }
    for (let tt = 0; tt <= S.tw + 1e-9; tt += ts) {
      ctx.beginPath(); ctx.moveTo(TX(tt), YY(yAbs)); ctx.lineTo(TX(tt), YY(-yAbs)); ctx.stroke();
      if (TX(tt) < r.x + r.w - 40) text(ctx, `${+tt.toFixed(2)}`, TX(tt), r.y + r.h - 12, C.axis, 12, 'center');
    }
    text(ctx, 't（s）', r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
    api.strokeSegment(ctx, { x: TX(0), y: YY(0) }, { x: TX(S.tw), y: YY(0) }, '#94a3b8', 1);
    if (P.h0 < yAbs) { api.strokeSegment(ctx, { x: TX(0), y: YY(P.h0) }, { x: TX(S.tw), y: YY(P.h0) }, '#ca8a04', 1, [3, 4]); tag(ctx, compact ? '離開液面' : '高於此：離開液面', TX(S.tw) - 6, YY(P.h0) - 11, '#a16207', 'right'); }
    if (P.H - P.h0 < yAbs) { api.strokeSegment(ctx, { x: TX(0), y: YY(-(P.H - P.h0)) }, { x: TX(S.tw), y: YY(-(P.H - P.h0)) }, C.y, 1, [3, 4]); tag(ctx, compact ? '完全沒入' : '低於此：完全沒入', TX(S.tw) - 6, YY(-(P.H - P.h0)) - 11, C.y, 'right'); }
    text(ctx, compact ? '位移 y（cm）對 t' : '位移 y（cm，向上為正）對時間 t', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    // 理想簡諧（虛線）
    ctx.save(); ctx.strokeStyle = C.ideal; ctx.lineWidth = 1.8; ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 600; i += 1) { const tt = S.tw * i / 600; const yy = YY(ideal(P, tt)); if (i) ctx.lineTo(TX(tt), yy); else ctx.moveTo(TX(tt), yy); }
    ctx.stroke(); ctx.restore();
    // 實際運動：全程淡色，已走過的部分加深
    const plot = (tEnd, alpha, wdt) => {
      ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = C.y; ctx.lineWidth = wdt; ctx.beginPath();
      const iEnd = Math.min(S.n - 1, Math.floor(tEnd / S.dt));
      const stp = Math.max(1, Math.floor(S.n / 900));
      for (let i = 0; i <= iEnd; i += stp) { const xx = TX(i * S.dt), yy = YY(S.ys[i]); if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); }
      ctx.stroke(); ctx.restore();
    };
    plot(S.tw, 0.25, 2);
    plot(t, 1, 2.4);
    const cur = sample(S, t);
    ctx.fillStyle = C.y; ctx.beginPath(); ctx.arc(TX(t), YY(cur.y), 4.5, 0, 2 * Math.PI); ctx.fill();
    // 圖例
    const lx = r.x + r.w - (compact ? 150 : 250), ly = r.y + 15;
    api.strokeSegment(ctx, { x: lx, y: ly }, { x: lx + 20, y: ly }, C.y, 2.4);
    text(ctx, compact ? '實際' : '實際運動', lx + 24, ly, C.y, 13, 'left', 'middle', 'bold ');
    api.strokeSegment(ctx, { x: lx + (compact ? 60 : 92), y: ly }, { x: lx + (compact ? 80 : 112), y: ly }, C.ideal, 1.8, [6, 4]);
    text(ctx, compact ? '理想' : '理想簡諧（線性）', lx + (compact ? 84 : 116), ly, '#64748b', 13, 'left', 'middle', 'bold ');
  }

  // ---------- 合力對位移圖 ----------
  function drawFY(api, ctx, P, S, st, r, compact) {
    panel(ctx, r);
    const pad = { l: 50, r: 14, t: 32, b: 40 };
    const yAbs = Math.max(Math.abs(S.yMax), Math.abs(S.yMin), P.x0, 0.005) * 1.15;
    const fAbs = P.k * yAbs * 1.15;   // 線性段 F = −ky 的最大值；跳出液面時 |F| = mg < k·yAbs
    const XX = y => r.x + pad.l + (r.w - pad.l - pad.r) * (y + yAbs) / (2 * yAbs);
    const FF = f => r.y + pad.t + (r.h - pad.t - pad.b) * (fAbs - f) / (2 * fAbs);
    const fs = niceStep(2 * fAbs, 4), ys = niceStep(2 * yAbs * 100, compact ? 4 : 6) / 100;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let f = Math.ceil(-fAbs / fs) * fs; f <= fAbs + 1e-9; f += fs) { ctx.beginPath(); ctx.moveTo(XX(-yAbs), FF(f)); ctx.lineTo(XX(yAbs), FF(f)); ctx.stroke(); text(ctx, `${+f.toFixed(1)}`, XX(-yAbs) - 5, FF(f), C.axis, 12, 'right'); }
    for (let y = Math.ceil(-yAbs / ys) * ys; y <= yAbs + 1e-9; y += ys) { ctx.beginPath(); ctx.moveTo(XX(y), FF(-fAbs)); ctx.lineTo(XX(y), FF(fAbs)); ctx.stroke(); text(ctx, `${+(y * 100).toFixed(1)}`, XX(y), FF(-fAbs) + 12, C.axis, 12, 'center'); }
    text(ctx, '位移 y（cm）', (XX(-yAbs) + XX(yAbs)) / 2, r.y + r.h - 4, C.axis, 13, 'center', 'bottom');
    text(ctx, compact ? '合力 F（N）對 y' : '合力 F = B − mg（N）對位移 y', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    api.strokeSegment(ctx, { x: XX(-yAbs), y: FF(0) }, { x: XX(yAbs), y: FF(0) }, '#94a3b8', 1);
    api.strokeSegment(ctx, { x: XX(0), y: FF(-fAbs) }, { x: XX(0), y: FF(fAbs) }, '#94a3b8', 1);
    // 理想彈簧 F = −ky（虛線）與實際（實線，兩端變平）
    api.strokeSegment(ctx, { x: XX(-yAbs), y: FF(P.k * yAbs) }, { x: XX(yAbs), y: FF(-P.k * yAbs) }, C.ideal, 1.6, [6, 4]);
    ctx.strokeStyle = C.F; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let i = 0; i <= 200; i += 1) { const y = -yAbs + 2 * yAbs * i / 200; const f = force({ ...P, c: 0 }, y, 0); if (i) ctx.lineTo(XX(y), FF(f)); else ctx.moveTo(XX(y), FF(f)); }
    ctx.stroke();
    const fNow = force({ ...P, c: 0 }, st.y, 0);
    ctx.fillStyle = C.F; ctx.beginPath(); ctx.arc(XX(st.y), FF(fNow), 5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    const yl = -yAbs * 0.55;
    tag(ctx, `斜率 −k = −ρgA = −${P.k.toFixed(0)} N/m`, XX(yl) + 8, FF(force({ ...P, c: 0 }, yl, 0)) + 4, C.F, 'left');
    if (P.h0 < yAbs) text(ctx, '離開液面：F = −mg', XX(yAbs) - 4, FF(-P.m * G) + 14, C.F, 13, 'right');
    if (P.H - P.h0 < yAbs) text(ctx, '完全沒入：F 不再增加', XX(-yAbs) + 4, FF(P.rho * G * P.A * P.H - P.m * G) - 12, C.F, 13, 'left');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>浮體上下振盪</h2>
  <p class="module-copy">浮在液面的圓柱被往下壓 x₀ 後放手：多浸入的部分產生額外浮力 <span data-latex="\rho gA\,y"></span>，方向指向平衡位置，像彈力常數 <span data-latex="k=\rho gA"></span> 的彈簧，因此做簡諧運動：<span data-latex="T=2\pi\sqrt{\dfrac{m}{\rho gA}}=2\pi\sqrt{\dfrac{h_0}{g}}"></span>。振幅太大，圓柱跳出液面或完全沒入時，就不再是簡諧運動。</p></div>
  <div class="legend" aria-label="浮體振盪圖例">
    <span class="blue"><i class="dot"></i>位移 y（實際運動）</span>
    <span><i class="dot" style="background:#94a3b8"></i>理想簡諧（虛線）</span>
    <span class="red"><i class="dot"></i>重力 mg、合力 F</span>
    <span><i class="dot" style="background:#0d9488"></i>浮力 B</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span><i class="dot" style="background:#93c5fd"></i>液體</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="floatshm-b1">平衡浸入深度<small></small></div>
  <div class="badge" id="floatshm-b2">等效彈力常數<small></small></div>
  <div class="badge" id="floatshm-b3">週期<small></small></div>
  <div class="badge" id="floatshm-b4">運動狀態<small></small></div>
</div>
<div class="plot-wrap"><canvas id="floatshm-canvas" role="img" aria-label="水槽中浮著上下振盪的圓柱，旁邊是位移對時間圖（與理想簡諧比較）和合力對位移圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="floatshm-push">往下壓 x₀：<span id="floatshm-push-out">8.0 cm</span></label>
    <input id="floatshm-push" type="range" min="0" max="60" step="0.5" value="8"></div>
  <div class="control"><label for="floatshm-mass">圓柱質量 m：<span id="floatshm-mass-out">6.0 kg</span></label>
    <input id="floatshm-mass" type="range" min="0.5" max="30" step="0.1" value="6"></div>
  <div class="control"><label for="floatshm-area">截面積 A：<span id="floatshm-area-out">200 cm²</span></label>
    <input id="floatshm-area" type="range" min="50" max="500" step="10" value="200"></div>
  <div class="control"><label for="floatshm-height">圓柱高 H：<span id="floatshm-height-out">60 cm</span></label>
    <input id="floatshm-height" type="range" min="20" max="100" step="1" value="60"></div>
  <div class="control"><label for="floatshm-rho">液體密度 ρ：<span id="floatshm-rho-out">1.000 g/cm³</span></label>
    <input id="floatshm-rho" type="range" min="0.8" max="1.3" step="0.005" value="1"></div>
  <div class="control"><label for="floatshm-damp">阻尼比 ζ：<span id="floatshm-damp-out">0</span></label>
    <input id="floatshm-damp" type="range" min="0" max="0.3" step="0.01" value="0"></div>
  <div class="control"><label for="floatshm-speed">播放速度：<span id="floatshm-speed-out">1.00x</span></label>
    <input id="floatshm-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"floatshm-area":200,"floatshm-height":60,"floatshm-mass":6,"floatshm-rho":1,"floatshm-push":8,"floatshm-damp":0}'>小振幅（簡諧）</button>
  <button type="button" class="preset" data-set='{"floatshm-area":200,"floatshm-height":60,"floatshm-mass":3,"floatshm-rho":1,"floatshm-push":32,"floatshm-damp":0}'>大振幅（跳出水面）</button>
  <button type="button" class="preset" data-set='{"floatshm-area":200,"floatshm-height":60,"floatshm-mass":6,"floatshm-rho":1.2,"floatshm-push":8,"floatshm-damp":0}'>換成鹽水</button>
  <button type="button" class="preset" data-set='{"floatshm-area":200,"floatshm-height":60,"floatshm-mass":6,"floatshm-rho":1,"floatshm-push":15,"floatshm-damp":0.08}'>加阻尼</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先問：浮著的木頭被壓下去再放手，會怎麼動？平衡時浮力等於重力；再壓下 y，多出來的浮力 <span data-latex="\rho gA\,y"></span> 與 y 成正比、方向向上，這就是 <span data-latex="F=-ky"></span>，所以是簡諧運動，<span data-latex="k=\rho gA"></span>。把 <span data-latex="m=\rho Ah_0"></span> 代入得 <span data-latex="T=2\pi\sqrt{h_0/g}"></span>：週期只看平衡時浸入多深，跟單擺 <span data-latex="2\pi\sqrt{L/g}"></span> 長得一樣。按「換成鹽水」：ρ 變大，h0 變淺，週期變短。</p>
  <p><strong>強調：</strong>「簡諧」需要回復力與位移成正比，只在圓柱一直部分浸入時成立（右下圖的斜直線段）。按「大振幅」：圓柱整個跳出水面時只受重力，y–t 圖的頂端變成拋物線，和虛線的理想正弦曲線分開，週期也變長。真實情況還要考慮被帶動的水（附加質量，使週期略長）與水波造成的阻尼，這裡忽略；「加阻尼」用簡單的阻力 −cv 示意振幅逐漸變小。</p>
</section>
<style>#floatshm-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#floatshm-canvas{height:860px;min-height:820px}}</style>`,

    init() {},

    playback(api) { return api.number('floatshm-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      api.setText('floatshm-push-out', `${(P.x0 * 100).toFixed(1)} cm`);
      api.setText('floatshm-mass-out', `${P.m.toFixed(1)} kg`);
      api.setText('floatshm-area-out', `${(P.A * 1e4).toFixed(0)} cm²`);
      api.setText('floatshm-height-out', `${(P.H * 100).toFixed(0)} cm`);
      api.setText('floatshm-rho-out', `${(P.rho / 1000).toFixed(3)} g/cm³`);
      api.setText('floatshm-damp-out', P.zeta ? P.zeta.toFixed(2) : '0（無阻尼）');
      api.setText('floatshm-speed-out', `${api.number('floatshm-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('floatshm-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      if (!P.floats) {
        ['floatshm-b1', 'floatshm-b2', 'floatshm-b3', 'floatshm-b4'].forEach((id, i) => {
          api.$(id).innerHTML = i ? '—<small>圓柱浮不起來</small>' : `會沉下去<small>m = ${P.m.toFixed(1)} kg ≥ ρAH = ${(P.rho * P.A * P.H).toFixed(1)} kg</small>`;
        });
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(8, 8, w - 16, h - 16);
        api.drawSceneLabel(ctx, 16, 16, `m ≥ ρAH = ${(P.rho * P.A * P.H).toFixed(1)} kg：${w < 560 ? '浮不起來' : '圓柱完全沒入也浮不起來，請減小質量或加大 A、H'}`);
        return;
      }
      const S = simulate(P);
      const now = api.time;
      if (now < lastApiTime) state.key = '';
      lastApiTime = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const t = Math.min((now - state.tStart) % (S.tw + HOLD), S.tw);
      const st = sample(S, t);

      api.$('floatshm-b1').innerHTML = `h₀ = ${cm(P.h0)}<small>${api.math('h_0=\\dfrac{m}{\\rho A}')}（浮力 = 重力）；圓柱高 ${cm(P.H, 0)}</small>`;
      api.$('floatshm-b2').innerHTML = `k = ρgA = ${P.k.toFixed(0)} N/m<small>多浸入 y，浮力多 ${api.math('\\rho gA\\,y')}，回復力 ${api.math('F=-ky')}</small>`;
      api.$('floatshm-b3').innerHTML = `T = ${P.T.toFixed(3)} s<small>${api.math('T=2\\pi\\sqrt{h_0/g}')}；模擬量到 ${S.Treal ? `${S.Treal.toFixed(3)} s` : '—'}</small>`;
      let s4;
      if (P.x0 === 0) s4 = '靜止在平衡位置<small>把「往下壓 x₀」調大再看</small>';
      else if (S.outAir || S.under) s4 = `非簡諧<small>${[S.outAir ? `會跳出液面（振幅 > h₀ = ${cm(P.h0)}）` : '', S.under ? `會完全沒入（壓下 > H − h₀ = ${cm(P.H - P.h0)}）` : ''].filter(Boolean).join('；')}</small>`;
      else s4 = `簡諧運動<small>振幅 ${cm(P.x0)} ≤ h₀ 且 ≤ H − h₀，始終部分浸入${P.zeta ? `；阻尼使振幅變小` : ''}</small>`;
      api.$('floatshm-b4').innerHTML = s4;

      let scene, g1, g2;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 340 };
        const gh = (h - 354 - 60) / 2;
        g1 = { x: 6, y: 354, w: w - 12, h: gh };
        g2 = { x: 6, y: 354 + gh + 8, w: w - 12, h: gh };
      } else {
        const gw = Math.max(400, Math.min(520, w * 0.44));
        scene = { x: 8, y: 8, w: w - gw - 28, h: h - 16 };
        const gh = (h - 28) / 2;
        g1 = { x: w - gw - 10, y: 8, w: gw, h: gh };
        g2 = { x: w - gw - 10, y: 8 + gh + 12, w: gw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, S, st, scene, compact);
      ctx.restore();
      drawYT(api, ctx, P, S, t, g1, compact);
      drawFY(api, ctx, P, S, st, g2, compact);
    }
  };
})();
