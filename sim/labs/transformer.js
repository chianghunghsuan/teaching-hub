// 變壓器。
// 理想變壓器（無漏磁、無電阻、鐵芯不飽和、忽略磁化電流）：
//   初級：Vp = Np dΦ/dt（法拉第定律；外加電壓由初級線圈的感應電動勢平衡）
//   次級：Vs = Ns dΦ/dt  ⇒  Vs/Vp = Ns/Np。
//   Vp = √2·Vrms·sin ωt ⇒ Φ = −Φmax cos ωt，Φmax = √2·Vrms/(Np ω)：磁通量落後 Vp 90°，Vs ∝ dΦ/dt 與 Vp 同相。
//   接負載 R：Is = Vs/R，能量守恆 Vp·Ip = Vs·Is ⇒ Ip = Is·Ns/Np。
// 直流：接上電池後初級電流 i = (V/Rp)(1 − e^(−t/τ))，τ = L/Rp；Φ ∝ i。
//   Np dΦ/dt = V − i·Rp ⇒ Vs = (Ns/Np)·V·e^(−t/τ)，只在電流變化的暫態出現，之後 dΦ/dt = 0、Vs = 0。
//   斷開時假設電流經保護二極體以同一 τ 衰減，Vs 為反向脈衝（實際上沒有二極體時衰減更快、脈衝更尖）。
//   這裡忽略次級電流對暫態的影響，時間以 τ 為單位。
// 輸電：送出功率 P = V·I，線路損耗 P損 = I²R = P²R/V²；V 提高 n 倍，損耗變成 1/n²。
(() => {
  const ID = 'transformer';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { V: '#ea580c', B: '#2563eb', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', muted: '#64748b', copper: '#b45309', core: '#94a3b8', loss: '#be123c', good: '#15803d', Vs: '#7c3aed' };
  const T_SCREEN = 1.6;   // 交流：畫面上每一週期約 1.6 s（已放慢）
  const TAU_SCREEN = 0.5; // 直流：畫面上 1 τ ≈ 0.5 s

  let last = null;                       // 上一次的 api.time
  let dots = { p: 0, s: 0 };             // 直流模式導線上電荷點的累積位移（px）
  let dc = { start: 0, events: [{ t: 0.6, on: true }] };
  let grid = { low: 0, high: 0 };  // 輸電動畫的電荷點位移

  // ---------- 工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'left', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'right' ? x - tw - 10 : align === 'center' ? x - tw / 2 - 5 : x;
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.strokeStyle = 'rgba(148,163,184,.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, y - 11, tw + 10, 22, 5); ctx.fill(); ctx.stroke();
    text(ctx, s, left + 5, y, color, size, 'left', 'middle', 'bold ');
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = span / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function fmtV(v) { const a = Math.abs(v); return (a >= 100 ? v.toFixed(0) : a >= 10 ? v.toFixed(1) : v.toFixed(2)).replace('-', '−'); }
  function fmtI(v) { const a = Math.abs(v); return a >= 10 ? v.toFixed(1) : a >= 1 ? v.toFixed(2) : v.toFixed(3); }
  function fmtP(wv) { const a = Math.abs(wv); return a >= 1e6 ? `${(wv / 1e6).toFixed(2)} MW` : a >= 1e3 ? `${(wv / 1e3).toFixed(a >= 1e5 ? 0 : 1)} kW` : `${wv.toFixed(0)} W`; }

  // 沿折線放電荷點：offset 為沿線位移（px），spacing 為點距
  function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i += 1) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return L; }
  function pointAt(pts, s) {
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y);
      if (s <= l) return { x: a.x + (b.x - a.x) * s / l, y: a.y + (b.y - a.y) * s / l };
      s -= l;
    }
    return pts[pts.length - 1];
  }
  function drawDots(ctx, pts, offset, spacing, color, r = 3.2) {
    const L = polyLen(pts);
    const o = ((offset % spacing) + spacing) % spacing;
    ctx.fillStyle = color;
    for (let s = o; s < L; s += spacing) { const p = pointAt(pts, s); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 2 * Math.PI); ctx.fill(); }
  }
  function polyline(ctx, pts, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
  }

  function readParams(api) {
    const P = {
      mode: api.$('transformer-mode').value,
      V: api.number('transformer-vp'), f: api.number('transformer-f'),
      Np: api.number('transformer-np'), Ns: api.number('transformer-ns'), R: api.number('transformer-r'),
      Pw: api.number('transformer-pw') * 1e6, Rl: api.number('transformer-rl'),
      Vlo: api.number('transformer-vlo') * 1e3, Vhi: api.number('transformer-vhi') * 1e3
    };
    P.n = P.Ns / P.Np;
    P.w = 2 * Math.PI * P.f;
    P.Vs = P.V * P.n;              // 有效值（交流）
    P.Is = P.Vs / P.R;
    P.Ip = P.Is * P.n;
    P.Pout = P.Vs * P.Is;
    P.phiMax = Math.SQRT2 * P.V / (P.Np * P.w); // Wb
    return P;
  }

  // ---------- 直流暫態 ----------
  // x = i/I∞（也等於 Φ/Φ∞）；回傳 { on, x, vsRel }，vsRel = Vs/(V·Ns/Np)
  function dcState(T) {
    let on = false, x = 0, t0 = 0;
    for (const e of dc.events) {
      if (e.t > T) break;
      const target = on ? 1 : 0;
      x = target + (x - target) * Math.exp(-(e.t - t0));
      on = e.on; t0 = e.t;
    }
    const target = on ? 1 : 0;
    x = target + (x - target) * Math.exp(-(T - t0));
    return { on, x, vsRel: target - x };
  }

  // ---------- 場景：鐵芯、線圈、電源、負載 ----------
  function drawCoil(ctx, cx, y0, y1, tk, nDraw) {
    const sp = (y1 - y0) / nDraw;
    const sl = Math.min(sp * 0.25, 3); // 每圈的傾斜量
    // 後半圈（淡）
    ctx.strokeStyle = 'rgba(180,83,9,.35)'; ctx.lineWidth = 2;
    for (let k = 0; k < nDraw; k += 1) {
      const y = y0 + (k + 0.5) * sp;
      ctx.beginPath(); ctx.moveTo(cx - tk / 2 - 6, y + sl); ctx.lineTo(cx + tk / 2 + 6, y - sl - Math.min(sp * 0.5, 4)); ctx.stroke();
    }
    // 前半圈
    ctx.strokeStyle = C.copper; ctx.lineWidth = Math.max(1.6, Math.min(3, sp * 0.45));
    for (let k = 0; k < nDraw; k += 1) {
      const y = y0 + (k + 0.5) * sp;
      ctx.beginPath(); ctx.moveTo(cx - tk / 2 - 6, y + sl); ctx.lineTo(cx + tk / 2 + 6, y - sl); ctx.stroke();
    }
  }
  function drawCoreScene(api, ctx, r, P, st, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    const tk = compact ? 22 : 34;                                   // 鐵芯厚度
    const cw = Math.min(r.w * (compact ? 0.40 : 0.42), 300);
    const ch = Math.min(r.h * (compact ? 0.62 : 0.58), 360);
    const cx = r.x + r.w / 2, cy = r.y + r.h * (compact ? 0.52 : 0.47);
    const L = cx - cw / 2, Rr = cx + cw / 2, T = cy - ch / 2, B = cy + ch / 2;
    // 鐵芯（灰色方框），依 |Φ| 染一點藍
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath(); ctx.rect(L, T, cw, ch); ctx.rect(L + tk, T + tk, cw - 2 * tk, ch - 2 * tk); ctx.fill('evenodd');
    ctx.fillStyle = `rgba(37,99,235,${0.28 * Math.abs(st.phiRel)})`;
    ctx.beginPath(); ctx.rect(L, T, cw, ch); ctx.rect(L + tk, T + tk, cw - 2 * tk, ch - 2 * tk); ctx.fill('evenodd');
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.2;
    ctx.strokeRect(L, T, cw, ch); ctx.strokeRect(L + tk, T + tk, cw - 2 * tk, ch - 2 * tk);
    // 磁通量箭頭：Φ > 0 時沿鐵芯順時針（左臂向上）
    const path = [{ x: L + tk / 2, y: B - tk / 2 }, { x: L + tk / 2, y: T + tk / 2 }, { x: Rr - tk / 2, y: T + tk / 2 }, { x: Rr - tk / 2, y: B - tk / 2 }, { x: L + tk / 2, y: B - tk / 2 }];
    const PL = polyLen(path), mag = Math.abs(st.phiRel);
    if (mag > 0.04) {
      const sgn = Math.sign(st.phiRel);
      const n = compact ? 10 : 14;
      for (let k = 0; k < n; k += 1) {
        const s = (k + 0.5) * PL / n;
        const p = pointAt(path, s), q = pointAt(path, Math.min(PL - 0.01, s + 1));
        // 跳過被線圈蓋住的兩臂中段
        if ((Math.abs(p.x - (L + tk / 2)) < 1 || Math.abs(p.x - (Rr - tk / 2)) < 1) && Math.abs(p.y - cy) < ch * 0.28) continue;
        let ux = q.x - p.x, uy = q.y - p.y; const l = Math.hypot(ux, uy); ux = ux / l * sgn; uy = uy / l * sgn;
        const len = (compact ? 8 : 12) * (0.35 + 0.65 * mag);
        ctx.save(); ctx.globalAlpha = 0.35 + 0.65 * mag;
        api.drawArrow(ctx, p.x - ux * len, p.y - uy * len, p.x + ux * len, p.y + uy * len, C.B, compact ? 0.7 : 0.9);
        ctx.restore();
      }
    }
    // 線圈（每畫一圈代表 perTurn 匝）
    const coilY0 = cy - ch * 0.28, coilY1 = cy + ch * 0.28;
    const perTurn = (coilY1 - coilY0) / (Math.max(P.Np, P.Ns) / 10) < 4.5 ? 20 : 10;
    const np = Math.max(1, Math.round(P.Np / perTurn)), ns = Math.max(1, Math.round(P.Ns / perTurn));
    // 兩個線圈用相同的圈距，所以線圈長度正比於匝數
    const pitch = (coilY1 - coilY0) / Math.max(np, ns);
    const hp = Math.max(np * pitch, 12), hs = Math.max(ns * pitch, 12);
    const pc = { x: L + tk / 2, y0: cy - hp / 2, y1: cy + hp / 2 };
    const sc = { x: Rr - tk / 2, y0: cy - hs / 2, y1: cy + hs / 2 };
    drawCoil(ctx, pc.x, pc.y0, pc.y1, tk, np);
    drawCoil(ctx, sc.x, sc.y0, sc.y1, tk, ns);

    // 初級電路：左邊的電源
    const srcX = r.x + Math.max(compact ? 30 : 56, (L - r.x) * 0.32);
    // 導線：線圈兩端先拉一小段，再走到電源上下（線圈很短時也不會和電源重疊）
    const pTop = Math.min(pc.y0 + 2, cy - 34), pBot = Math.max(pc.y1 - 2, cy + 34), pEnd = pc.x - tk / 2 - 6;
    const wireP = [{ x: pEnd, y: pc.y0 + 2 }, { x: pEnd - 8, y: pc.y0 + 2 }, { x: pEnd - 8, y: pTop }, { x: srcX, y: pTop }, { x: srcX, y: cy - 20 }];
    const wireP2 = [{ x: srcX, y: cy + 20 }, { x: srcX, y: pBot }, { x: pEnd - 8, y: pBot }, { x: pEnd - 8, y: pc.y1 - 2 }, { x: pEnd, y: pc.y1 - 2 }];
    polyline(ctx, wireP, '#475569', 2); polyline(ctx, wireP2, '#475569', 2);
    if (P.mode === 'ac') {
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(srcX, cy, 20, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k <= 20; k += 1) { const x = srcX - 11 + 22 * k / 20, y = cy - 7 * Math.sin(2 * Math.PI * k / 20); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = C.V; ctx.stroke();
    } else {
      // 電池（長線為正極）與開關
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(srcX - 16, cy - 20, 32, 40);
      api.strokeSegment(ctx, { x: srcX, y: cy - 20 }, { x: srcX, y: cy - 6 }, '#475569', 2);
      api.strokeSegment(ctx, { x: srcX, y: cy + 6 }, { x: srcX, y: cy + 20 }, '#475569', 2);
      api.strokeSegment(ctx, { x: srcX - 15, y: cy - 6 }, { x: srcX + 15, y: cy - 6 }, '#334155', 2.5);
      api.strokeSegment(ctx, { x: srcX - 8, y: cy + 6 }, { x: srcX + 8, y: cy + 6 }, '#334155', 5);
      text(ctx, '+', srcX + 20, cy - 12, C.ink, 13, 'left');
      // 開關在上方導線
      const swX = (srcX + pEnd - 8) / 2, swY = pTop;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(swX - 16, swY - 4, 32, 8);
      ctx.fillStyle = '#334155';
      ctx.beginPath(); ctx.arc(swX - 14, swY, 3, 0, 2 * Math.PI); ctx.arc(swX + 14, swY, 3, 0, 2 * Math.PI); ctx.fill();
      const ang = st.on ? 0 : -0.55;
      api.strokeSegment(ctx, { x: swX - 14, y: swY }, { x: swX - 14 + 30 * Math.cos(ang), y: swY + 30 * Math.sin(ang) }, '#334155', 2.5);
      text(ctx, st.on ? '開關：接通' : '開關：斷開', swX, swY - 18, st.on ? C.good : C.loss, 13, 'center', 'middle', 'bold ');
    }
    // 次級電路：右邊的負載電阻
    const ldX = r.x + r.w - Math.max(compact ? 30 : 56, (r.x + r.w - Rr) * 0.32);
    const sTop = Math.min(sc.y0 + 2, cy - 40), sBot = Math.max(sc.y1 - 2, cy + 40), sEnd = sc.x + tk / 2 + 6;
    const wireS = [{ x: sEnd, y: sc.y0 + 2 }, { x: sEnd + 8, y: sc.y0 + 2 }, { x: sEnd + 8, y: sTop }, { x: ldX, y: sTop }, { x: ldX, y: cy - 26 }];
    const wireS2 = [{ x: ldX, y: cy + 26 }, { x: ldX, y: sBot }, { x: sEnd + 8, y: sBot }, { x: sEnd + 8, y: sc.y1 - 2 }, { x: sEnd, y: sc.y1 - 2 }];
    polyline(ctx, wireS, '#475569', 2); polyline(ctx, wireS2, '#475569', 2);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ldX, cy - 26);
    for (let k = 0; k < 6; k += 1) ctx.lineTo(ldX + (k % 2 ? -8 : 8), cy - 26 + (k + 0.5) * 52 / 6);
    ctx.lineTo(ldX, cy + 26); ctx.stroke();
    // 負載發熱（亮度 ∝ 瞬時功率）
    if (st.loadGlow > 0.02) {
      ctx.save(); ctx.globalAlpha = Math.min(0.5, st.loadGlow * 0.5);
      const g = ctx.createRadialGradient(ldX, cy, 2, ldX, cy, 30); g.addColorStop(0, '#f97316'); g.addColorStop(1, 'rgba(249,115,22,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ldX, cy, 30, 0, 2 * Math.PI); ctx.fill(); ctx.restore();
    }
    // 電流（橘色點）：交流來回移動，直流只在電流變化或持續時移動
    drawDots(ctx, wireP, st.qp, 22, C.V); drawDots(ctx, wireP2, st.qp + polyLen(wireP), 22, C.V);
    drawDots(ctx, wireS, -st.qs, 22, C.V); drawDots(ctx, wireS2, -st.qs + polyLen(wireS), 22, C.V);

    // 標示
    const yLab = B + (compact ? 18 : 24);
    text(ctx, `初級 Np = ${P.Np} 匝`, pc.x, yLab, C.copper, 13, 'center', 'middle', 'bold ');
    text(ctx, `次級 Ns = ${P.Ns} 匝`, sc.x, yLab, C.copper, 13, 'center', 'middle', 'bold ');
    const coreLines = st.phiUnit === 'rel'
      ? (compact ? ['鐵芯', 'Φ/Φ穩定', `= ${st.phiRel.toFixed(2)}`] : ['鐵芯', `Φ/Φ穩定 = ${st.phiRel.toFixed(2)}`])
      : ['鐵芯', `Φ = ${(st.phi * 1000).toFixed(2).replace('-', '−')} mWb`];
    coreLines.forEach((ln, i) => text(ctx, ln, cx, cy + (i - (coreLines.length - 1) / 2) * 20, C.B, 13, 'center', 'middle', 'bold '));
    text(ctx, `示意：每畫 1 圈代表 ${perTurn} 匝`, r.x + 8, r.y + r.h - 12, C.muted, 13, 'left');
    // 電壓、電流讀數
    const topY = r.y + 18;
    const rightPad = compact ? 50 : 8; // 手機版右上角有放大按鈕
    if (P.mode === 'ac') {
      tag(ctx, `Vp = ${fmtV(P.V)} V`, r.x + 8, topY, C.V, 'left');
      tag(ctx, `Ip = ${fmtI(P.Ip)} A`, r.x + 8, topY + 26, C.V, 'left');
      tag(ctx, `Vs = ${fmtV(P.Vs)} V`, r.x + r.w - rightPad, topY, C.Vs, 'right');
      tag(ctx, `Is = ${fmtI(P.Is)} A`, r.x + r.w - rightPad, topY + 26, C.Vs, 'right');
      if (!compact) text(ctx, '（有效值）', r.x + r.w / 2, r.y + r.h - 12, C.muted, 13, 'center');
    } else {
      tag(ctx, `電池 V = ${fmtV(P.V)} V`, r.x + 8, topY, C.V, 'left');
      tag(ctx, `Vs = ${fmtV(st.vs)} V`, r.x + r.w - rightPad, topY, C.Vs, 'right');
    }
    if (compact) text(ctx, `R = ${P.R} Ω`, ldX + 12, sTop - 12, C.axis, 13, 'right');
    else text(ctx, `R = ${P.R} Ω`, ldX - 14, cy, C.axis, 13, 'right');
  }

  // ---------- 示波器式的三張圖 ----------
  function drawTraces(ctx, rows, x0, x1, xLabel, xFmt, xStep, markers, cornerPad = 0, xNow = x1) {
    rows.forEach((row, idx) => {
      const r = row.r;
      panel(ctx, r);
      const g = { x: r.x + 50, y: r.y + 24, w: r.w - 62, h: r.h - 24 - (idx === rows.length - 1 ? 22 : 8) };
      row.g = g;
      const X = v => g.x + g.w * (v - x0) / (x1 - x0);
      const Y = v => g.y + g.h / 2 - (g.h / 2) * v / row.range;
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (let v = Math.ceil(x0 / xStep) * xStep; v <= x1; v += xStep) { const x = Math.round(X(v)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke(); }
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(g.x, g.y + g.h / 2); ctx.lineTo(g.x + g.w, g.y + g.h / 2); ctx.stroke();
      ctx.strokeStyle = C.frame; ctx.strokeRect(g.x + 0.5, g.y + 0.5, g.w - 1, g.h - 1);
      // 縱軸刻度：±range/1.15 附近的整數
      for (const s of [1, -1]) text(ctx, row.tick(s), g.x - 5, Y(s * row.tickVal), row.color, 12, 'right');
      text(ctx, '0', g.x - 5, Y(0), C.axis, 12, 'right');
      for (const s of [1, -1]) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(g.x, Y(s * row.tickVal)); ctx.lineTo(g.x + g.w, Y(s * row.tickVal)); ctx.stroke(); }
      // 輔助標記（例如 Φ 過零的時刻）
      for (const m of markers) { const x = X(m); if (x > g.x && x < g.x + g.w) { ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(37,99,235,.45)'; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke(); ctx.restore(); } }
      ctx.save(); ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
      ctx.beginPath();
      const N = 300;
      for (let i = 0; i <= N; i += 1) { const v = x0 + (xNow - x0) * i / N; const y = Y(row.f(v)); if (i) ctx.lineTo(X(v), y); else ctx.moveTo(X(v), y); }
      ctx.strokeStyle = row.color; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
      ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(X(xNow), Y(row.f(xNow)), 4.5, 0, 2 * Math.PI); ctx.fill();
      text(ctx, row.title, r.x + 8, r.y + 13, row.color, 13, 'left', 'middle', 'bold ');
      if (row.note) text(ctx, row.note, r.x + r.w - 8 - (idx === 0 ? cornerPad : 0), r.y + 13, C.axis, 13, 'right');
      if (idx === rows.length - 1) {
        for (let v = Math.ceil(x0 / xStep) * xStep; v <= x1 + 1e-9; v += xStep) { const x = X(v); if (x < g.x + 6 || x > g.x + g.w - 122) continue; text(ctx, xFmt(v), x, g.y + g.h + 11, C.axis, 12, 'center'); }
        text(ctx, xLabel, g.x + g.w, g.y + g.h + 11, C.axis, 12, 'right');
      }
    });
  }

  // ---------- 輸電 ----------
  function drawGrid(api, ctx, w, h, P, compact) {
    const lo = { V: P.Vlo, I: P.Pw / P.Vlo }, hi = { V: P.Vhi, I: P.Pw / P.Vhi };
    for (const o of [lo, hi]) { o.loss = o.I * o.I * P.Rl; o.frac = o.loss / P.Pw; o.drop = o.I * P.Rl; }
    let scene, gr;
    if (compact) { scene = { x: 6, y: 6, w: w - 12, h: Math.round(h * 0.6) }; gr = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: h - scene.h - 20 }; }
    else { const lw = Math.round(w * 0.6); scene = { x: 10, y: 10, w: lw - 10, h: h - 20 }; gr = { x: lw + 14, y: 10, w: w - lw - 24, h: h - 20 }; }
    panel(ctx, scene, '#f8fafc');
    const rowH = scene.h / 2;
    const rows = [
      { o: lo, y: scene.y, title: `不升壓：直接以 ${(lo.V / 1e3).toFixed(1)} kV 送電`, up: false, q: grid.low },
      { o: hi, y: scene.y + rowH, title: `升壓到 ${(hi.V / 1e3).toFixed(0)} kV 再送電，到用戶端再降壓`, up: true, q: grid.high }
    ];
    api.strokeSegment(ctx, { x: scene.x + 8, y: scene.y + rowH }, { x: scene.x + scene.w - 8, y: scene.y + rowH }, C.frame, 1);
    rows.forEach(row => {
      const o = row.o, y0 = row.y;
      text(ctx, row.title, scene.x + 10, y0 + 16, C.ink, 13, 'left', 'middle', 'bold ');
      const lineY = y0 + rowH * (compact ? 0.40 : 0.36);
      const plantX = scene.x + (compact ? 28 : 46), townX = scene.x + scene.w - (compact ? 28 : 46);
      // 發電廠
      ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
      const pw = compact ? 36 : 50;
      ctx.fillRect(plantX - pw / 2, lineY - 16, pw, 32); ctx.strokeRect(plantX - pw / 2, lineY - 16, pw, 32);
      ctx.fillRect(plantX + pw / 2 - 12, lineY - 34, 8, 18); ctx.strokeRect(plantX + pw / 2 - 12, lineY - 34, 8, 18);
      text(ctx, '發電廠', plantX, lineY + 28, C.axis, 13, 'center');
      // 用戶（房子）
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(townX - 18, lineY - 2); ctx.lineTo(townX, lineY - 18); ctx.lineTo(townX + 18, lineY - 2); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillRect(townX - 14, lineY - 2, 28, 18); ctx.strokeRect(townX - 14, lineY - 2, 28, 18);
      text(ctx, '用戶', townX, lineY + 28, C.axis, 13, 'center');
      // 變壓器符號
      const tfW = compact ? 22 : 30;
      const tf = (x, label) => {
        ctx.strokeStyle = C.copper; ctx.lineWidth = 2;
        for (const dx of [-5, 5]) { ctx.beginPath(); for (let k = 0; k <= 3; k += 1) ctx.arc(x + dx * 1.6, lineY - 12 + k * 8, 4, -Math.PI / 2, Math.PI / 2, dx < 0); ctx.stroke(); }
        api.strokeSegment(ctx, { x: x - 1.5, y: lineY - 16 }, { x: x - 1.5, y: lineY + 16 }, '#475569', 1.5);
        api.strokeSegment(ctx, { x: x + 1.5, y: lineY - 16 }, { x: x + 1.5, y: lineY + 16 }, '#475569', 1.5);
        text(ctx, label, x, lineY + 28, C.copper, 13, 'center');
      };
      const a = plantX + pw / 2 + (row.up ? tfW + 18 : 4), b = townX - 22 - (row.up ? tfW + 18 : 4);
      if (row.up) {
        api.strokeSegment(ctx, { x: plantX + pw / 2, y: lineY }, { x: a - tfW / 2 - 6, y: lineY }, '#475569', 2);
        tf(a - tfW / 2 + 2, compact ? '升壓' : '升壓');
        api.strokeSegment(ctx, { x: b + tfW / 2 + 6, y: lineY }, { x: townX - 18, y: lineY }, '#475569', 2);
        tf(b + tfW / 2 - 2, compact ? '降壓' : '降壓');
      }
      const la = row.up ? a + 10 : a, lb = row.up ? b - 10 : b;
      // 輸電線：發熱程度 ∝ 損耗比例
      const heat = Math.min(1, o.frac / 0.15);
      if (heat > 0.01) { ctx.save(); ctx.globalAlpha = 0.15 + 0.5 * heat; api.strokeSegment(ctx, { x: la, y: lineY }, { x: lb, y: lineY }, C.loss, 10 * heat + 2); ctx.restore(); }
      api.strokeSegment(ctx, { x: la, y: lineY }, { x: lb, y: lineY }, '#334155', 2.5);
      // 線路電阻符號
      const rx = (la + lb) / 2;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(rx - 18, lineY - 8, 36, 16);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(rx - 18, lineY);
      for (let k = 0; k < 6; k += 1) ctx.lineTo(rx - 18 + (k + 0.5) * 6, lineY + (k % 2 ? 7 : -7));
      ctx.lineTo(rx + 18, lineY); ctx.stroke();
      text(ctx, `線路電阻 R = ${P.Rl} Ω`, rx, lineY - 20, C.axis, 13, 'center');
      // 電流點：速度 ∝ I
      drawDots(ctx, [{ x: la, y: lineY }, { x: rx - 20, y: lineY }], row.q, 18, C.V, 3);
      drawDots(ctx, [{ x: rx + 20, y: lineY }, { x: lb, y: lineY }], row.q, 18, C.V, 3);
      // 數值與長條：送到用戶的功率 vs 線路損耗
      const ty = lineY + (compact ? 50 : 56);
      text(ctx, `I = P/V = ${fmtI(o.I)} A`, scene.x + 12, ty, C.V, 13, 'left', 'middle', 'bold ');
      text(ctx, `損耗 I²R = ${fmtP(o.loss)}（${(o.frac * 100).toFixed(o.frac < 0.01 ? 3 : 1)}%）`, scene.x + scene.w - 12, ty, C.loss, 13, 'right', 'middle', 'bold ');
      const by = ty + 16, bw = scene.w - 24, bh = compact ? 16 : 20;
      const fr = Math.min(1, o.frac);
      ctx.fillStyle = C.B; ctx.fillRect(scene.x + 12, by, bw * (1 - fr), bh);
      ctx.fillStyle = C.loss; ctx.fillRect(scene.x + 12 + bw * (1 - fr), by, Math.max(fr > 0 ? 1.5 : 0, bw * fr), bh);
      ctx.strokeStyle = C.frame; ctx.strokeRect(scene.x + 12.5, by + 0.5, bw - 1, bh - 1);
      text(ctx, `送達用戶 ${fmtP(P.Pw - Math.min(o.loss, P.Pw))}`, scene.x + 18, by + bh / 2, '#ffffff', 13, 'left', 'middle', 'bold ');
      if (o.frac > 0.25) text(ctx, '損耗過大，線路壓降 IR 也太大，實際無法這樣送電', scene.x + 12, by + bh + 14, C.loss, 13, 'left');
      else if (!compact) text(ctx, `線路壓降 IR = ${(o.drop / 1e3).toFixed(o.drop < 1e3 ? 2 : 1)} kV（占 ${(o.drop / o.V * 100).toFixed(1)}%）`, scene.x + 12, by + bh + 14, C.axis, 13, 'left');
      if (!compact) {
        const why = row.up
          ? `升壓變壓器匝數比約 1 : ${(hi.V / lo.V).toFixed(1)}，電壓升 ${(hi.V / lo.V).toFixed(1)} 倍、電流降為 1/${(hi.V / lo.V).toFixed(1)}，I²R 降為 1/${((hi.V / lo.V) ** 2).toFixed(0)}`
          : '電流大，導線發熱 I²R 也大（紅色光暈表示發熱）';
        text(ctx, why, scene.x + 12, by + bh + 34, row.up ? C.good : C.loss, 13, 'left');
      }
    });
    // 圖：損耗比例對輸電電壓（對數橫軸）
    panel(ctx, gr);
    const pad = { l: 50, r: 14, t: 56, b: 34 };
    const g = { x: gr.x + pad.l, y: gr.y + pad.t, w: gr.w - pad.l - pad.r, h: gr.h - pad.t - pad.b };
    const vMin = 1e3, vMax = 500e3;
    const X = v => g.x + g.w * Math.log(v / vMin) / Math.log(vMax / vMin);
    const yTop = Math.min(100, Math.max(10, Math.ceil(lo.frac * 100 * 1.3 / 10) * 10));
    const Y = pct => g.y + g.h - g.h * Math.min(pct, yTop * 3) / yTop;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (const v of [1e3, 2e3, 5e3, 10e3, 20e3, 50e3, 100e3, 200e3, 500e3]) {
      const x = Math.round(X(v)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke();
      if (!compact || [1e3, 10e3, 100e3, 500e3].includes(v)) text(ctx, `${v / 1e3}`, X(v), g.y + g.h + 11, C.axis, 12, 'center');
    }
    const ys = niceStep(yTop, 5);
    for (let p = 0; p <= yTop + 1e-9; p += ys) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(g.x, Y(p)); ctx.lineTo(g.x + g.w, Y(p)); ctx.stroke(); text(ctx, `${p}%`, g.x - 5, Y(p), C.axis, 12, 'right'); }
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.x, g.y + g.h); ctx.lineTo(g.x + g.w, g.y + g.h); ctx.stroke();
    text(ctx, '輸電電壓 V（kV，對數刻度）', g.x + g.w, g.y + g.h + 26, C.axis, 13, 'right');
    ctx.save(); ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
    ctx.beginPath();
    for (let i = 0; i <= 300; i += 1) { const v = vMin * Math.pow(vMax / vMin, i / 300); const y = Y(P.Pw * P.Rl / (v * v) * 100); if (i) ctx.lineTo(X(v), y); else ctx.moveTo(X(v), y); }
    ctx.strokeStyle = C.loss; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
    for (const [o, name] of [[lo, '低壓'], [hi, '高壓']]) {
      const x = X(o.V), y = Y(o.frac * 100);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 2 * Math.PI); ctx.fill();
      tag(ctx, `${name} ${(o.frac * 100).toFixed(o.frac < 0.01 ? 3 : 1)}%`, x + (o === hi ? -10 : 10), y - 18, C.ink, o === hi ? 'right' : 'left');
    }
    text(ctx, '線路損耗占送出功率的比例', gr.x + 8, gr.y + 14, C.loss, 13, 'left', 'middle', 'bold ');
    text(ctx, 'P損/P = PR/V²：V 變 10 倍，損耗剩 1/100', gr.x + 8, gr.y + 32, C.axis, 13, 'left');
    return { lo, hi };
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>變壓器</h2>
  <p class="module-copy">交流電使鐵芯中的磁通量 Φ 不斷變化，同一個 Φ 穿過兩個線圈，每匝感應電動勢都是 <span data-latex="\Delta\Phi/\Delta t"></span>，所以 <span data-latex="\dfrac{V_s}{V_p}=\dfrac{N_s}{N_p}"></span>。直流電接通後 Φ 不再變化，次級就沒有電壓。</p></div>
  <div class="legend" aria-label="變壓器圖例">
    <span class="orange"><i class="dot"></i>初級電壓、電流</span>
    <span class="blue"><i class="dot"></i>鐵芯磁通量 Φ</span>
    <span class="purple"><i class="dot"></i>次級電壓 Vs</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="transformer-b1">次級電壓<small></small></div>
  <div class="badge" id="transformer-b2">電流<small></small></div>
  <div class="badge" id="transformer-b3">功率<small></small></div>
  <div class="badge" id="transformer-b4">磁通量<small></small></div>
</div>
<div class="plot-wrap"><canvas id="transformer-canvas" role="img" aria-label="鐵芯上繞有初級與次級線圈，左邊接交流電源或電池，右邊接負載電阻，鐵芯中的磁通量箭頭隨時間變化；右側是初級電壓、磁通量與次級電壓對時間的圖。輸電模式則比較低壓與高壓送電的線路損耗。"></canvas></div>
<div class="controls">
  <div class="control"><label for="transformer-mode">模式</label>
    <select id="transformer-mode"><option value="ac" selected>交流變壓</option><option value="dc">直流（接通／斷開）</option><option value="grid">輸電：低壓 vs 高壓</option></select></div>
  <div class="control" data-tf="ac dc"><label for="transformer-vp"><span id="transformer-vp-name">初級電壓 Vp（有效值）</span>：<span id="transformer-vp-out">110 V</span></label>
    <input id="transformer-vp" type="range" min="5" max="240" step="1" value="110"></div>
  <div class="control" data-tf="ac"><label for="transformer-f">頻率 f：<span id="transformer-f-out">60 Hz</span></label>
    <input id="transformer-f" type="range" min="10" max="120" step="5" value="60"></div>
  <div class="control" data-tf="ac dc"><label for="transformer-np">初級匝數 Np：<span id="transformer-np-out">100</span></label>
    <input id="transformer-np" type="range" min="20" max="400" step="10" value="100"></div>
  <div class="control" data-tf="ac dc"><label for="transformer-ns">次級匝數 Ns：<span id="transformer-ns-out">200</span></label>
    <input id="transformer-ns" type="range" min="20" max="400" step="10" value="200"></div>
  <div class="control" data-tf="ac dc"><label for="transformer-r">負載電阻 R：<span id="transformer-r-out">100 Ω</span></label>
    <input id="transformer-r" type="range" min="5" max="500" step="5" value="100"></div>
  <div class="control" data-tf="grid" hidden><label for="transformer-pw">輸送功率 P：<span id="transformer-pw-out">10 MW</span></label>
    <input id="transformer-pw" type="range" min="1" max="50" step="1" value="10"></div>
  <div class="control" data-tf="grid" hidden><label for="transformer-rl">線路電阻 R：<span id="transformer-rl-out">5 Ω</span></label>
    <input id="transformer-rl" type="range" min="1" max="20" step="0.5" value="5"></div>
  <div class="control" data-tf="grid" hidden><label for="transformer-vlo">低壓輸電 V₁：<span id="transformer-vlo-out">22.8 kV</span></label>
    <input id="transformer-vlo" type="range" min="11.4" max="69" step="0.1" value="22.8"></div>
  <div class="control" data-tf="grid" hidden><label for="transformer-vhi">高壓輸電 V₂：<span id="transformer-vhi-out">345 kV</span></label>
    <input id="transformer-vhi" type="range" min="69" max="345" step="1" value="345"></div>
  <div class="control"><label for="transformer-speed">播放速度：<span id="transformer-speed-out">1.00x</span></label>
    <input id="transformer-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="transformer-p-up">升壓</button>
  <button type="button" class="preset" id="transformer-p-down">降壓</button>
  <button type="button" class="preset" id="transformer-p-dc">直流不能變壓</button>
  <button type="button" class="preset" id="transformer-p-grid">高壓輸電</button>
  <button type="button" class="preset" id="transformer-switch" data-tf="dc" hidden>切換開關（接通／斷開）</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看右邊三張圖：Vp 是正弦波，鐵芯磁通量 Φ 比 Vp 落後 90°；Vs 在 Φ 過零（變化最快）時最大，在 Φ 最大（瞬間不變）時為零，所以 Vs ∝ ΔΦ/Δt，而不是 ∝ Φ。兩個線圈穿過同一個 Φ，每匝的感應電動勢相同，電壓就和匝數成正比。理想變壓器能量守恆：電壓升高幾倍，電流就降為幾分之一（Vp·Ip = Vs·Is）。</p>
  <p><strong>強調：</strong>按「直流不能變壓」：接通的瞬間電流從零增加，Φ 在變，次級出現一個短暫的電壓；電流穩定後 Φ 不變，Vs = 0。再按「切換開關」斷電，又出現一個反向脈衝。變壓器要靠交流電持續改變磁通量；而且直流穩定後初級只剩導線電阻限制電流，電流很大，線圈會過熱。</p>
  <p><strong>輸電：</strong>按「高壓輸電」：送同樣的功率 P，電壓提高，電流 I = P/V 變小，線路發熱 I²R 以平方減少。所以發電廠先升壓（臺灣主幹線 345 kV、161 kV），到用戶附近再逐級降壓到 110 V／220 V。這裡以送出端 P = VI 估算，忽略功率因數與三相等細節。</p>
</section>
<style>#transformer-canvas{height:min(70vh,600px);min-height:520px}
@media (max-width:760px){#transformer-canvas{height:720px;min-height:680px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const sync = () => {
        const m = api.$('transformer-mode').value;
        document.querySelectorAll('#panel-transformer [data-tf]').forEach(el => { el.hidden = !el.dataset.tf.split(' ').includes(m); });
        api.$('transformer-vp-name').textContent = m === 'dc' ? '電池電壓 V' : '初級電壓 Vp（有效值）';
      };
      const restartDC = () => { dc = { start: api.time, events: [{ t: 0.6, on: true }] }; dots = { p: 0, s: 0 }; };
      const presets = {
        'transformer-p-up': () => { set('transformer-mode', 'ac'); set('transformer-vp', 110); set('transformer-f', 60); set('transformer-np', 100); set('transformer-ns', 200); set('transformer-r', 100); },
        'transformer-p-down': () => { set('transformer-mode', 'ac'); set('transformer-vp', 110); set('transformer-f', 60); set('transformer-np', 400); set('transformer-ns', 40); set('transformer-r', 10); },
        'transformer-p-dc': () => { set('transformer-mode', 'dc'); set('transformer-vp', 12); set('transformer-np', 100); set('transformer-ns', 200); set('transformer-r', 100); restartDC(); },
        'transformer-p-grid': () => { set('transformer-mode', 'grid'); set('transformer-pw', 10); set('transformer-rl', 5); set('transformer-vlo', 22.8); set('transformer-vhi', 345); }
      };
      const mark = id => document.querySelectorAll('#panel-transformer .presets .preset').forEach(b => { if (b.id !== 'transformer-switch') b.classList.toggle('active', b.id === id); });
      for (const [id, fn] of Object.entries(presets)) api.$(id).addEventListener('click', () => { fn(); mark(id); sync(); api.redraw(); });
      api.$('transformer-switch').addEventListener('click', () => {
        const T = (api.time - dc.start) / TAU_SCREEN;
        const cur = dcState(T).on;
        dc.events = dc.events.filter(e => e.t <= T);
        dc.events.push({ t: T, on: !cur });
        api.redraw();
      });
      api.$('transformer-mode').addEventListener('change', () => { if (api.$('transformer-mode').value === 'dc') restartDC(); mark(null); sync(); });
      for (const id of ['transformer-vp', 'transformer-f', 'transformer-np', 'transformer-ns', 'transformer-r', 'transformer-pw', 'transformer-rl', 'transformer-vlo', 'transformer-vhi']) api.$(id).addEventListener('input', () => mark(null));
      sync();
    },

    playback(api) { return api.number('transformer-speed'); },

    reset() { last = null; dots = { p: 0, s: 0 }; dc = { start: 0, events: [{ t: 0.6, on: true }] }; grid = { low: 0, high: 0 }; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (last === null || now < last) { last = now; if (now < dc.start) dc = { start: now, events: [{ t: 0.6, on: true }] }; }
      const dt = Math.min(0.1, now - last);
      last = now;

      api.setText('transformer-vp-out', `${P.V} V`);
      api.setText('transformer-f-out', `${P.f} Hz`);
      api.setText('transformer-np-out', `${P.Np}`);
      api.setText('transformer-ns-out', `${P.Ns}`);
      api.setText('transformer-r-out', `${P.R} Ω`);
      api.setText('transformer-pw-out', `${(P.Pw / 1e6).toFixed(0)} MW`);
      api.setText('transformer-rl-out', `${P.Rl} Ω`);
      api.setText('transformer-vlo-out', `${(P.Vlo / 1e3).toFixed(1)} kV`);
      api.setText('transformer-vhi-out', `${(P.Vhi / 1e3).toFixed(0)} kV`);
      api.setText('transformer-speed-out', `${api.number('transformer-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('transformer-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;

      // ---------- 輸電 ----------
      if (P.mode === 'grid') {
        const loI = P.Pw / P.Vlo, hiI = P.Pw / P.Vhi;
        grid.low -= 70 * dt;                    // 低壓：電流大，點移動快（以低壓電流為準）
        grid.high -= 70 * dt * hiI / loI;
        const { lo, hi } = drawGrid(api, ctx, w, h, P, compact);
        const ratio = (P.Vhi / P.Vlo) ** 2;
        api.$('transformer-b1').innerHTML = `線路電流 I = P/V<small>低壓 ${fmtI(lo.I)} A → 高壓 ${fmtI(hi.I)} A</small>`;
        api.$('transformer-b2').innerHTML = `線路損耗 P損 = I²R<small>低壓 ${fmtP(lo.loss)} → 高壓 ${fmtP(hi.loss)}</small>`;
        api.$('transformer-b3').innerHTML = `損耗比例<small>${api.math('\\dfrac{P_{\\text{損}}}{P}=\\dfrac{PR}{V^2}')}　${(lo.frac * 100).toFixed(1)}% → ${(hi.frac * 100).toFixed(3)}%</small>`;
        api.$('transformer-b4').innerHTML = `損耗減為 1/${ratio.toFixed(0)}<small>${api.math('(V_2/V_1)^2')} = (${(P.Vhi / 1e3).toFixed(0)}/${(P.Vlo / 1e3).toFixed(1)})²</small>`;
        return;
      }

      // ---------- 交流／直流共同版面 ----------
      let scene, rowsR;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: Math.round(h * 0.42) };
        const gy = scene.y + scene.h + 8, gh = (h - gy - 6 - 12) / 3;
        rowsR = [0, 1, 2].map(i => ({ x: 6, y: gy + i * (gh + 6), w: w - 12, h: gh + (i === 2 ? 12 : 0) }));
      } else {
        const lw = Math.round(w * 0.5);
        scene = { x: 10, y: 10, w: lw - 10, h: h - 20 };
        const gh = (h - 20 - 16 - 12) / 3;
        rowsR = [0, 1, 2].map(i => ({ x: lw + 14, y: 10 + i * (gh + 8), w: w - lw - 24, h: gh + (i === 2 ? 12 : 0) }));
      }

      if (P.mode === 'ac') {
        const ph = 2 * Math.PI * now / T_SCREEN;      // 驅動相位
        const Vpk = Math.SQRT2 * P.V, Vspk = Math.SQRT2 * P.Vs;
        const slow = T_SCREEN * P.f;
        // 電荷點：位移 ∝ ∫i dt ∝ −cos(ph)，振幅 ∝ 電流大小
        const Iref = Math.max(P.Ip, P.Is);
        const st = {
          phiRel: -Math.cos(ph), phi: -P.phiMax * Math.cos(ph), phiUnit: 'mWb',
          qp: -16 * (P.Ip / Iref) * Math.cos(ph), qs: -16 * (P.Is / Iref) * Math.cos(ph),
          loadGlow: Math.sin(ph) ** 2, on: true
        };
        drawCoreScene(api, ctx, scene, P, st, compact);
        if (!compact) text(ctx, `動畫放慢約 ${slow.toFixed(0)} 倍（實際每週期 ${(1000 / P.f).toFixed(1)} ms）`, scene.x + scene.w - 8, scene.y + scene.h - 12, C.muted, 13, 'right');
        // 三張圖：橫軸為真實時間（ms），顯示最近 2.5 週期
        // 橫軸：真實時間（ms），0 = 此刻，顯示最近 2.5 週期
        const Tms = 1000 / P.f, tNow = ph / (2 * Math.PI) * Tms;
        const x0 = -2.5 * Tms;
        const wave = t => 2 * Math.PI * (t + tNow) / Tms;
        // 兩個電壓用同一縱軸，比例一眼可見；相差超過 4 倍時各自縮放（並註明）
        const same = Math.max(Vpk, Vspk) / Math.min(Vpk, Vspk) <= 4;
        const vScale = v => { const t = niceStep(v, 1.6); return { range: (same ? Math.max(Vpk, Vspk) : v) * 1.15, tick: same ? niceStep(Math.max(Vpk, Vspk), 1.6) : t }; };
        const sp = vScale(Vpk), ss = vScale(Vspk);
        const phiMs = P.phiMax * 1000;
        // Φ = −Φmax cos(wave) 過零：wave = π/2 + kπ
        const markers = [];
        for (let k = Math.floor(wave(x0) / Math.PI) - 1; k <= wave(0) / Math.PI + 1; k += 1) markers.push(((k + 0.5) * Math.PI) / (2 * Math.PI) * Tms - tNow);
        const vfmt = v => (Math.abs(v) >= 10 ? v.toFixed(0) : `${+v.toFixed(1)}`);
        const rows = [
          { r: rowsR[0], color: C.V, title: 'Vp（V）初級電壓', range: sp.range, tickVal: sp.tick, tick: q => vfmt(q * sp.tick), f: t => Vpk * Math.sin(wave(t)), note: compact ? '' : `峰值 ${fmtV(Vpk)} V = √2 × ${P.V} V` },
          { r: rowsR[1], color: C.B, title: 'Φ（mWb）鐵芯磁通量', range: phiMs * 1.15, tickVal: phiMs, tick: q => (q * phiMs).toFixed(phiMs < 1 ? 2 : 1), f: t => -phiMs * Math.cos(wave(t)), note: compact ? '落後 Vp 90°' : '落後 Vp 90°；藍虛線：Φ 過零（變化最快）' },
          { r: rowsR[2], color: C.Vs, title: same ? 'Vs（V）次級電壓' : 'Vs（V）次級電壓（縱軸另外縮放）', range: ss.range, tickVal: ss.tick, tick: q => vfmt(q * ss.tick), f: t => Vspk * Math.sin(wave(t)), note: compact ? 'Vs ∝ ΔΦ/Δt' : 'Vs = Ns ΔΦ/Δt：Φ 過零時最大，Φ 最大時為零' }
        ];
        drawTraces(ctx, rows, x0, 0, compact ? 't（ms，0 = 此刻）' : 't（ms，0 = 此刻）', v => (Math.abs(v) < 1e-9 ? '0' : v.toFixed(0)), niceStep(2.5 * Tms, compact ? 4 : 6), markers, compact ? 0 : 40);

        const up = P.Ns > P.Np ? '升壓' : P.Ns < P.Np ? '降壓' : '不變';
        api.$('transformer-b1').innerHTML = `Vs = ${fmtV(P.Vs)} V（${up}）<small>${api.math('V_s=V_p\\dfrac{N_s}{N_p}')} = ${P.V} × ${P.Ns}/${P.Np}</small>`;
        api.$('transformer-b2').innerHTML = `Is = ${fmtI(P.Is)} A，Ip = ${fmtI(P.Ip)} A<small>${api.math('I_s=V_s/R,\\ I_p=I_s\\dfrac{N_s}{N_p}')}（電流比與匝數比相反）</small>`;
        api.$('transformer-b3').innerHTML = `P = ${fmtP(P.Pout)}<small>${api.math('V_pI_p=V_sI_s')}　理想變壓器能量守恆</small>`;
        api.$('transformer-b4').innerHTML = `Φmax = ${phiMs.toFixed(2)} mWb<small>${api.math('\\Phi_{\\max}=\\dfrac{\\sqrt2V_p}{2\\pi fN_p}')}　Vs ∝ ΔΦ/Δt</small>`;
        return;
      }

      // ---------- 直流 ----------
      const T = Math.max(0, (now - dc.start) / TAU_SCREEN);
      const s = dcState(T);
      const vsNow = P.V * P.n * s.vsRel;
      dots.p += 90 * s.x * dt * (s.on || s.x > 0.01 ? 1 : 0);
      dots.s += 90 * s.vsRel * dt;
      const st = { phiRel: s.x, phi: s.x / 1000, phiUnit: 'rel', qp: dots.p, qs: dots.s, loadGlow: s.vsRel * s.vsRel, on: s.on, vs: vsNow };
      drawCoreScene(api, ctx, scene, P, st, compact);
      const W = 8, x1 = Math.max(W, T), x0 = x1 - W;
      const Vr = Math.max(P.V, P.V * P.n) * 1.15;
      const vt = niceStep(Math.max(P.V, P.V * P.n), 1.6);
      const markers = dc.events.map(e => e.t);
      const rows = [
        { r: rowsR[0], color: C.V, title: '電池加在初級的電壓（V）', range: Vr, tickVal: vt, tick: q => `${q * vt}`, f: t => (t >= 0 && dcState(t).on ? P.V : 0), note: '' },
        { r: rowsR[1], color: C.B, title: 'Φ（相對於穩定值）', range: 1.15, tickVal: 1, tick: q => `${q}`, f: t => (t < 0 ? 0 : dcState(t).x), note: compact ? '' : '藍虛線：開關切換的時刻' },
        { r: rowsR[2], color: C.Vs, title: 'Vs（V）次級電壓', range: Vr, tickVal: vt, tick: q => `${q * vt}`, f: t => (t < 0 ? 0 : P.V * P.n * dcState(t).vsRel), note: compact ? '' : 'Φ 不變時 Vs = 0' }
      ];
      drawTraces(ctx, rows, x0, x1, 't（單位 τ）', v => v.toFixed(0), 1, markers, compact ? 0 : 40, T);
      if (!compact) text(ctx, '時間以 τ = L/R 為單位（示意）', scene.x + scene.w - 8, scene.y + scene.h - 12, C.muted, 13, 'right');

      api.$('transformer-b1').innerHTML = `Vs = ${fmtV(vsNow)} V（此刻）<small>${api.math('V_s=N_s\\dfrac{\\Delta\\Phi}{\\Delta t}')}　Φ 不變就沒有感應電壓</small>`;
      api.$('transformer-b2').innerHTML = `${s.on ? '接通' : '斷開'}：i/I穩定 = ${s.x.toFixed(2)}<small>${api.math(s.on ? 'i=I(1-e^{-t/\\tau})' : 'i=i_0e^{-t/\\tau}')}　電流變化只在暫態</small>`;
      api.$('transformer-b3').innerHTML = `暫態峰值 ${fmtV(P.V * P.n)} V<small>${api.math('V_s=\\dfrac{N_s}{N_p}Ve^{-t/\\tau}')}　之後 Vs → 0</small>`;
      api.$('transformer-b4').innerHTML = `${Math.abs(s.vsRel) < 0.02 ? 'Φ 已穩定：無法變壓' : 'Φ 正在變化'}<small>變壓器必須用交流電，使 Φ 持續變化</small>`;
    }
  };
})();
