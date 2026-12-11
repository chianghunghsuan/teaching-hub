// 圓錐擺與傾斜彎道。g = 9.8 m/s²。
// 圓錐擺：擺長 L、擺線與鉛直線夾角 θ，擺錘在水平面上做等速圓周運動，半徑 r = L sinθ。
//   鉛直：T cosθ = mg；水平（向心）：T sinθ = m ω² r  →  ω = √(g/(L cosθ))，週期 = 2π√(L cosθ / g)，T = mg/cosθ。
// 傾斜彎道：半徑 r、路面傾角 θ、車速 v、車與路面靜摩擦係數 μs（車質量 m = 1000 kg 只用來標示力的大小）。
//   取摩擦力 f 沿斜面「向下」為正（指向彎道內側），合力必須水平指向圓心、大小 mv²/r：
//     水平：N sinθ + f cosθ = mv²/r；鉛直：N cosθ − f sinθ = mg
//     →  N = m(g cosθ + (v²/r) sinθ)，f = m((v²/r) cosθ − g sinθ)。
//   f = 0 的設計速率 v₀ = √(rg tanθ)；v > v₀ 時摩擦力向下（防止外滑），v < v₀ 時向上（防止內滑）。
//   不滑動需 |f| ≤ μsN：v_max² = rg(sinθ + μs cosθ)/(cosθ − μs sinθ)（分母 ≤ 0 時沒有上限），
//                      v_min² = rg(sinθ − μs cosθ)/(cosθ + μs sinθ)（分子 ≤ 0 時 v_min = 0）。
// 平面彎道（θ = 0）：只靠摩擦力提供向心力，v_max = √(μs g r)。
(() => {
  const ID = 'banked';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', N: '#0d9488', f: '#ea580c', T: '#2563eb', net: '#1f2933', a: '#7c3aed', v: '#15803d', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', road: '#94a3b8' };
  const G = 9.8, MCAR = 1000, VMAX_AXIS = 40;

  let phase = 0, lastT = 0;

  function readParams(api) {
    const mode = api.$('banked-mode').value;
    const P = { mode };
    if (mode === 'conical') {
      P.L = api.number('banked-L'); P.th = api.number('banked-cone'); P.m = api.number('banked-m');
      P.rad = P.th * Math.PI / 180;
      P.r = P.L * Math.sin(P.rad);
      P.h = P.L * Math.cos(P.rad);
      P.omega = Math.sqrt(G / P.h);
      P.period = 2 * Math.PI / P.omega;
      P.v = P.omega * P.r;
      P.T = P.m * G / Math.cos(P.rad);
      P.Fc = P.m * G * Math.tan(P.rad);
    } else {
      P.R = api.number('banked-r'); P.v = api.number('banked-v'); P.us = api.number('banked-us');
      P.th = mode === 'flat' ? 0 : api.number('banked-bank');
      P.rad = P.th * Math.PI / 180;
      Object.assign(P, road(P, P.v));
      const s = Math.sin(P.rad), c = Math.cos(P.rad);
      P.v0 = Math.sqrt(P.R * G * Math.tan(P.rad));
      const dMax = c - P.us * s;
      P.vMax = dMax <= 1e-9 ? Infinity : Math.sqrt(P.R * G * (s + P.us * c) / dMax);
      const nMin = s - P.us * c;
      P.vMin = nMin <= 0 ? 0 : Math.sqrt(P.R * G * nMin / (c + P.us * s));
      P.omega = P.v / P.R;
    }
    return P;
  }
  // 速率 v 時所需的正向力與摩擦力（N），f > 0 表示沿斜面向下
  function road(P, v) {
    const s = Math.sin(P.rad), c = Math.cos(P.rad), ac = v * v / P.R;
    const N = MCAR * (G * c + ac * s), f = MCAR * (ac * c - G * s);
    const lim = P.us * N;
    return { N, f, lim, Fc: MCAR * ac, slip: f > lim + 1e-6 ? 'up' : f < -lim - 1e-6 ? 'down' : '' };
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function labelBox(ctx, s, x, y, color, align = 'center') {
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, 13, align, 'middle', 'bold ');
  }
  function arrow(api, ctx, o, d, len, color, label, opts = {}) {
    if (Math.abs(len) < 3) return;
    const e = { x: o.x + d.x * len, y: o.y + d.y * len };
    if (opts.dash) {
      api.strokeSegment(ctx, o, e, color, 2, [6, 4], 0.95);
      const ang = Math.atan2(e.y - o.y, e.x - o.x);
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - 10 * Math.cos(ang - 0.42), e.y - 10 * Math.sin(ang - 0.42));
      ctx.lineTo(e.x - 10 * Math.cos(ang + 0.42), e.y - 10 * Math.sin(ang + 0.42)); ctx.closePath(); ctx.fill();
    } else api.drawArrow(ctx, o.x, o.y, e.x, e.y, color, opts.width || 1.3);
    if (label) {
      const s = Math.sign(len), gap = opts.gap ?? 12;
      const lx = e.x + d.x * s * gap + (opts.lx || 0), ly = e.y + d.y * s * gap + (opts.ly || 0);
      const align = opts.align || (d.x * s > 0.3 ? 'left' : d.x * s < -0.3 ? 'right' : 'center');
      labelBox(ctx, label, lx, ly, color, align);
    }
  }
  function norm(v) { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; }

  // ---------- 圓錐擺：立體透視圖 ----------
  function drawConePerspective(api, ctx, P, r, compact) {
    panel(ctx, r, '#f8fafc');
    text(ctx, '立體示意（斜上方俯視）', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const e = 0.42;                                     // 觀察仰角（rad）
    const top = r.y + 52;
    const s = Math.min((r.h - 110) / (P.h * Math.cos(e) + P.r * Math.sin(e) + 0.05), (r.w * 0.42) / Math.max(P.r, 0.05));
    const cx = r.x + r.w / 2;
    const proj = (x, y, z) => ({ x: cx + s * x, y: top + s * (z * Math.cos(e) + y * Math.sin(e)) });
    // 天花板
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cx - 50, top - 12, 100, 8);
    const pivot = proj(0, 0, 0), ctr = proj(0, 0, P.h);
    api.strokeSegment(ctx, pivot, ctr, '#94a3b8', 1.2, [4, 4]);
    // 軌道（後半淡、前半深）
    const ring = (a0, a1, alpha) => {
      ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) { const a = a0 + (a1 - a0) * i / 60; const p = proj(P.r * Math.cos(a), P.r * Math.sin(a), P.h); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      ctx.stroke(); ctx.restore();
    };
    ring(Math.PI, 2 * Math.PI, 0.45);
    // 圓錐輪廓
    for (const sgn of [-1, 1]) api.strokeSegment(ctx, pivot, proj(sgn * P.r, 0, P.h), '#cbd5e1', 1, [2, 4]);
    // 半徑 r
    const ph = phase;
    const bob = proj(P.r * Math.cos(ph), P.r * Math.sin(ph), P.h);
    const behind = Math.sin(ph) < 0;
    const drawBob = () => {
      api.strokeSegment(ctx, pivot, bob, '#334155', 1.8);
      api.strokeSegment(ctx, ctr, bob, '#94a3b8', 1, [3, 3]);
      const rad = compact ? 9 : 11;
      const g = ctx.createRadialGradient(bob.x - 3, bob.y - 3, 1, bob.x, bob.y, rad);
      g.addColorStop(0, '#94a3b8'); g.addColorStop(1, '#334155');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bob.x, bob.y, rad, 0, 2 * Math.PI); ctx.fill();
    };
    if (behind) drawBob();
    ring(0, Math.PI, 1);
    if (!behind) drawBob();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(ctr.x, ctr.y, 3, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 3.5, 0, 2 * Math.PI); ctx.fill();
    // 速度（切線）與向心加速度
    if (api.$('banked-vec').checked) {
      const tip = proj(P.r * Math.cos(ph) - Math.sin(ph) * 0.3 * Math.max(P.r, 0.2), P.r * Math.sin(ph) + Math.cos(ph) * 0.3 * Math.max(P.r, 0.2), P.h);
      const dv = norm({ x: tip.x - bob.x, y: tip.y - bob.y });
      arrow(api, ctx, bob, dv, compact ? 44 : 60, C.v, 'v', { gap: 10 });
      const da = norm({ x: ctr.x - bob.x, y: ctr.y - bob.y });
      arrow(api, ctx, bob, da, Math.min(compact ? 36 : 50, Math.hypot(ctr.x - bob.x, ctr.y - bob.y) - 4), C.a, 'a向心', { gap: 10 });
    }
    // 角速度示意（目前角度）
    const lines = [`r = L sinθ = ${P.r.toFixed(2)} m`, `v = ωr = ${P.v.toFixed(2)} m/s`];
    lines.forEach((s0, i) => text(ctx, s0, r.x + 10, r.y + r.h - 40 + i * 20, C.axis, 13));
  }

  // ---------- 圓錐擺：側視自由體圖 ----------
  function drawConeSide(api, ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, '側視圖與受力', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const th = P.rad;
    const pv = { x: r.x + r.w * 0.36, y: r.y + 44 };
    const Lpx = Math.min((r.h - 200) / Math.max(Math.cos(th), 0.3), (r.w * 0.5) / Math.max(Math.sin(th), 0.3));
    const bob = { x: pv.x + Lpx * Math.sin(th), y: pv.y + Lpx * Math.cos(th) };
    const ctr = { x: pv.x, y: bob.y };
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(pv.x - 40, pv.y - 10, 80, 7);
    api.strokeSegment(ctx, pv, { x: pv.x, y: bob.y + 30 }, '#94a3b8', 1.2, [4, 4]);
    api.strokeSegment(ctx, ctr, bob, '#94a3b8', 1, [3, 3]);
    api.strokeSegment(ctx, pv, bob, '#334155', 1.8);
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(pv.x, pv.y, 34, Math.PI / 2 - th, Math.PI / 2); ctx.stroke();
    text(ctx, 'θ', pv.x + 44 * Math.sin(th / 2), pv.y + 44 * Math.cos(th / 2), C.axis, 14, 'center', 'middle', 'bold ');
    text(ctx, 'L', (pv.x + bob.x) / 2 - 10, (pv.y + bob.y) / 2 + 4, C.axis, 14, 'right', 'middle', 'bold ');
    labelBox(ctx, 'r', (ctr.x + bob.x) / 2, ctr.y - 12, C.axis);
    text(ctx, '圓心', ctr.x - 6, ctr.y + 14, C.axis, 13, 'right');
    ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(bob.x, bob.y, 9, 0, 2 * Math.PI); ctx.fill();
    // 力：長度正比於大小
    const k = Math.min(110, r.h * 0.26) / Math.max(P.T, P.m * G);
    const up = { x: 0, y: -1 }, inw = { x: -1, y: 0 };
    const dT = norm({ x: pv.x - bob.x, y: pv.y - bob.y });
    arrow(api, ctx, bob, { x: 0, y: 1 }, P.m * G * k, C.W, 'mg', {});
    if (api.$('banked-comp').checked) {
      const eT = { x: bob.x + dT.x * P.T * k, y: bob.y + dT.y * P.T * k };
      api.strokeSegment(ctx, eT, { x: bob.x, y: eT.y }, C.T, 1, [2, 3], 0.6);
      api.strokeSegment(ctx, eT, { x: eT.x, y: bob.y }, C.T, 1, [2, 3], 0.6);
      arrow(api, ctx, { x: bob.x + 2, y: bob.y }, up, P.T * Math.cos(th) * k, C.T, 'T cosθ', { dash: true, align: 'left', lx: 6, gap: 2 });
    }
    arrow(api, ctx, bob, dT, P.T * k, C.T, 'T', { align: 'right', lx: -4 });
    // 合力（＝ T sinθ）水平指向圓心
    const yNet = bob.y + (compact ? 34 : 40);
    arrow(api, ctx, { x: bob.x, y: yNet }, inw, P.Fc * k, C.net, compact ? '合力' : '合力 = T sinθ', { dash: true, align: 'right' });
    text(ctx, compact ? `合力 = mg tanθ = ${P.Fc.toFixed(2)} N` : `合力 = T sinθ = mg tanθ = ${P.Fc.toFixed(2)} N（向心力）`, r.x + 10, r.y + r.h - 46, C.net, 13, 'left', 'middle', 'bold ');
    text(ctx, `T = mg/cosθ = ${P.T.toFixed(2)} N`, r.x + 10, r.y + r.h - 22, C.T, 13, 'left', 'middle', 'bold ');
  }

  // ---------- 圓錐擺：週期對 θ ----------
  function drawConeGraph(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 44, r: 14, t: 32, b: 28 };
    const T0 = 2 * Math.PI * Math.sqrt(P.L / G);
    const yMax = T0 * 1.15;
    const X = d => r.x + pad.l + (r.w - pad.l - pad.r) * d / 90;
    const Y = t => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * t / yMax;
    const ys = niceStep(yMax, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let t = 0; t <= yMax + 1e-9; t += ys) { ctx.beginPath(); ctx.moveTo(X(0), Y(t)); ctx.lineTo(X(90), Y(t)); ctx.stroke(); text(ctx, `${+t.toFixed(2)}`, X(0) - 5, Y(t), C.axis, 12, 'right'); }
    for (let d = 0; d <= 90; d += compact ? 30 : 15) { ctx.beginPath(); ctx.moveTo(X(d), Y(0)); ctx.lineTo(X(d), Y(yMax)); ctx.stroke(); if (d < 90) text(ctx, `${d}°`, X(d), r.y + r.h - 13, C.axis, 12, 'center'); }
    text(ctx, 'θ', r.x + r.w - 8, r.y + r.h - 13, C.axis, 12, 'right');
    text(ctx, '週期（s）對擺角 θ', r.x + 8, r.y + 15, C.a, 13, 'left', 'middle', 'bold ');
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(0), Y(T0)); ctx.lineTo(X(90), Y(T0)); ctx.stroke(); ctx.restore();
    text(ctx, compact ? '2π√(L/g)' : '2π√(L/g)（θ 很小時）', X(90) - 4, Y(T0) - 11, C.axis, 13, 'right');
    ctx.strokeStyle = C.a; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let d = 0; d <= 89.5; d += 0.5) { const t = 2 * Math.PI * Math.sqrt(P.L * Math.cos(d * Math.PI / 180) / G); if (d) ctx.lineTo(X(d), Y(t)); else ctx.moveTo(X(d), Y(t)); }
    ctx.stroke();
    ctx.fillStyle = C.a; ctx.beginPath(); ctx.arc(X(P.th), Y(P.period), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    labelBox(ctx, `${P.period.toFixed(2)} s`, X(P.th) + (P.th > 60 ? -10 : 10), Y(P.period) - 16, C.a, P.th > 60 ? 'right' : 'left');
    text(ctx, '週期只由 h = L cosθ 決定', r.x + pad.l + 8, Y(0) - 16, C.axis, 13);
  }

  // ---------- 彎道：俯視圖 ----------
  function drawTop(api, ctx, P, Rd, r, compact) {
    panel(ctx, r, '#f8fafc');
    text(ctx, '俯視圖', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 + 8 };
    const Rpx = Math.min(r.w, r.h - 70) * 0.36, W = Math.max(18, Rpx * 0.22);
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(c.x, c.y, Rpx + W / 2, 0, 2 * Math.PI); ctx.arc(c.x, c.y, Rpx - W / 2, 0, 2 * Math.PI, true); ctx.fill();
    if (P.th > 0.5) {   // 傾斜：外側較高，用漸層表示
      const g = ctx.createRadialGradient(c.x, c.y, Rpx - W / 2, c.x, c.y, Rpx + W / 2);
      g.addColorStop(0, 'rgba(148,163,184,.15)'); g.addColorStop(1, 'rgba(71,85,105,.45)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, Rpx + W / 2, 0, 2 * Math.PI); ctx.arc(c.x, c.y, Rpx - W / 2, 0, 2 * Math.PI, true); ctx.fill();
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(c.x, c.y, Rpx + W / 2, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(c.x, c.y, Rpx - W / 2, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, 2 * Math.PI); ctx.fill();
    text(ctx, '圓心', c.x + 6, c.y + 12, C.axis, 13);
    // 車（打滑時偏到外側或內側）
    const off = Rd.slip === 'up' ? W * 0.32 : Rd.slip === 'down' ? -W * 0.32 : 0;
    const ang = -phase;                                  // 逆時針行駛
    const p = { x: c.x + (Rpx + off) * Math.cos(ang), y: c.y + (Rpx + off) * Math.sin(ang) };
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang - Math.PI / 2);
    ctx.fillStyle = Rd.slip ? '#be123c' : '#2563eb'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(-8, -13, 16, 26, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-6, -10, 12, 6);
    ctx.restore();
    if (api.$('banked-vec').checked) {
      const t = { x: Math.sin(ang), y: -Math.cos(ang) };   // 逆時針切線方向
      arrow(api, ctx, p, t, compact ? 40 : 54, C.v, 'v', { gap: 10 });
      const inn = { x: -Math.cos(ang), y: -Math.sin(ang) };
      arrow(api, ctx, p, inn, Math.min(compact ? 34 : 46, Rpx - 14), C.a, 'a向心', { gap: 10 });
    }
    const tag = Rd.slip === 'up' ? '太快：向外側滑出' : Rd.slip === 'down' ? '太慢：向內側滑下' : '安全過彎';
    api.drawSceneLabel(ctx, r.x + 8, r.y + r.h - 38, tag);
    if (compact) text(ctx, `r = ${P.R.toFixed(0)} m，ω = v/r = ${P.omega.toFixed(3)} rad/s`, r.x + 10, r.y + 38, C.axis, 13);
    else text(ctx, `r = ${P.R.toFixed(0)} m，ω = v/r = ${P.omega.toFixed(3)} rad/s`, r.x + r.w - 8, r.y + 16, C.axis, 13, 'right');
  }

  // ---------- 彎道：剖面圖與自由體圖 ----------
  function drawSection(api, ctx, P, Rd, r, compact) {
    panel(ctx, r);
    text(ctx, P.mode === 'flat' ? '剖面圖（圓心在左）' : '路面剖面（圓心在左，外側較高）', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const th = P.rad;
    const u = { x: Math.cos(th), y: -Math.sin(th) };      // 沿斜面向上（往外側）
    const nOut = { x: -Math.sin(th), y: -Math.cos(th) };  // 路面法線（向上偏內側）
    const base = { x: r.x + r.w * 0.5, y: r.y + r.h * (compact ? 0.5 : 0.56) };
    const half = r.w * 0.44;
    const A = { x: base.x - u.x * half, y: base.y - u.y * half }, B = { x: base.x + u.x * half, y: base.y + u.y * half };
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(B.x, r.y + r.h - 8); ctx.lineTo(A.x, r.y + r.h - 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = C.road; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    if (P.th > 0.5) {
      api.strokeSegment(ctx, A, { x: A.x + 70, y: A.y }, '#94a3b8', 1, [3, 3]);
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(A.x, A.y, 46, -th, 0); ctx.stroke();
      text(ctx, 'θ', A.x + 56 * Math.cos(th / 2), A.y - 56 * Math.sin(th / 2), C.axis, 14, 'center', 'middle', 'bold ');
    }
    text(ctx, '← 圓心方向', r.x + 10, r.y + 40, C.axis, 13);
    text(ctx, `單位 kN（m = ${MCAR} kg）`, r.x + r.w - 8, r.y + 40, C.axis, 13, 'right');
    // 車（剖面：車身與輪子）
    const cw = compact ? 56 : 70, ch = compact ? 26 : 32;
    const cm = { x: base.x + nOut.x * (ch / 2 + 6), y: base.y + nOut.y * (ch / 2 + 6) };
    ctx.save(); ctx.translate(cm.x, cm.y); ctx.rotate(-th);
    ctx.fillStyle = Rd.slip ? 'rgba(190,18,60,.25)' : 'rgba(37,99,235,.25)'; ctx.strokeStyle = Rd.slip ? '#be123c' : '#1d4ed8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#334155';
    for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * cw * 0.3, ch / 2 + 2, 5, 0, 2 * Math.PI); ctx.fill(); }
    ctx.restore();
    // 力（kN），長度正比於大小
    const fShown = Rd.slip ? Math.sign(Rd.f) * Rd.lim : Rd.f;            // 打滑時實際摩擦只能到最大值
    const maxF = Math.max(MCAR * G, Rd.N, Math.abs(Rd.f), Rd.Fc, 1);
    const k = Math.min(r.h * 0.3, r.w * 0.34, 130) / maxF;
    const L = v => Math.sign(v) * Math.max(14, Math.abs(v) * k);
    const kN = v => (Math.abs(v) / 1000).toFixed(1);
    arrow(api, ctx, cm, { x: 0, y: 1 }, L(MCAR * G), C.W, `mg ${kN(MCAR * G)}`, { align: 'center' });
    arrow(api, ctx, cm, nOut, L(Rd.N), C.N, `N ${kN(Rd.N)}`, {});
    // 摩擦力畫在輪胎與路面接觸處；f > 0 沿斜面向下 = −u
    const foot = { x: base.x, y: base.y };
    if (Math.abs(fShown) > 1) arrow(api, ctx, foot, { x: -u.x, y: -u.y }, L(fShown), C.f, `f ${kN(fShown)}${Rd.slip ? '（最大）' : ''}`, { ly: 16 });
    // 合力：水平指向圓心
    if (api.$('banked-comp').checked) {
      const nm = Rd.slip ? '所需向心力' : '合力';
      arrow(api, ctx, cm, { x: -1, y: 0 }, L(Rd.Fc), C.net, compact ? `${nm} ${kN(Rd.Fc)}` : `${nm} mv²/r = ${kN(Rd.Fc)}`, { dash: true, ly: -16 });
    }
    const s1 = Rd.slip === 'up' ? `需要 f = ${kN(Rd.f)} kN 向下 > μsN，會向外滑` : Rd.slip === 'down' ? `需要 f = ${kN(Rd.f)} kN 向上 > μsN，會向內滑`
      : P.mode === 'flat' ? '靜摩擦力指向圓心，提供向心力' : Math.abs(Rd.f) < 5 ? '幾乎不需要摩擦力（v ≈ v₀）' : Rd.f > 0 ? '摩擦力沿斜面向下（v > v₀）' : '摩擦力沿斜面向上（v < v₀）';
    text(ctx, s1, r.x + 10, r.y + r.h - 20, Rd.slip ? C.W : C.f, 13, 'left', 'middle', 'bold ');
  }

  // ---------- 彎道：所需摩擦力對速率 ----------
  function drawRoadGraph(ctx, P, Rd, r, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 34, b: 28 };
    const n = 160, pts = [];
    for (let i = 0; i <= n; i++) { const v = VMAX_AXIS * i / n; const q = road(P, v); pts.push({ v, f: q.f / 1000, lim: q.lim / 1000 }); }
    let lo = Infinity, hi = -Infinity;
    for (const p of pts) { lo = Math.min(lo, p.f, -p.lim); hi = Math.max(hi, p.f, p.lim); }
    const capHi = Math.max(Math.abs(Rd.f / 1000) * 1.6, P.us * MCAR * G / 1000 * 4, 8);
    hi = Math.min(hi, capHi); lo = Math.max(lo, -capHi);
    const span = hi - lo; hi += span * 0.06; lo -= span * 0.06;
    const X = v => r.x + pad.l + (r.w - pad.l - pad.r) * v / VMAX_AXIS;
    const Y = f => r.y + pad.t + (r.h - pad.t - pad.b) * (hi - f) / (hi - lo);
    ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(hi), X(VMAX_AXIS) - X(0), Y(lo) - Y(hi)); ctx.clip();
    // 允許區（±μsN）
    ctx.fillStyle = 'rgba(21,128,61,.10)';
    ctx.beginPath();
    pts.forEach((p, i) => { if (i) ctx.lineTo(X(p.v), Y(p.lim)); else ctx.moveTo(X(p.v), Y(p.lim)); });
    for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(X(pts[i].v), Y(-pts[i].lim));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(21,128,61,.6)'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
    for (const sg of [1, -1]) { ctx.beginPath(); pts.forEach((p, i) => { if (i) ctx.lineTo(X(p.v), Y(sg * p.lim)); else ctx.moveTo(X(p.v), Y(sg * p.lim)); }); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.restore();
    const ys = niceStep(hi - lo, 5), xs = niceStep(VMAX_AXIS, compact ? 4 : 8);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let f = Math.ceil(lo / ys) * ys; f <= hi; f += ys) { ctx.beginPath(); ctx.moveTo(X(0), Y(f)); ctx.lineTo(X(VMAX_AXIS), Y(f)); ctx.stroke(); text(ctx, `${+f.toFixed(1)}`, X(0) - 5, Y(f), C.axis, 12, 'right'); }
    for (let v = 0; v <= VMAX_AXIS + 1e-9; v += xs) { if (X(v) < r.x + r.w - 70) text(ctx, `${v}`, X(v), r.y + r.h - 13, C.axis, 12, 'center'); }
    text(ctx, 'v（m/s）', r.x + r.w - 6, r.y + r.h - 13, C.axis, 12, 'right');
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(VMAX_AXIS), Y(0)); ctx.stroke();
    text(ctx, P.mode === 'flat' ? (compact ? '所需摩擦力 f（kN）' : '所需摩擦力 f（kN，指向圓心為正）與 ±μsN') : compact ? '所需摩擦力 f（kN，向下為正）' : '所需摩擦力 f（kN，沿斜面向下為正）與 ±μsN', r.x + 8, r.y + 15, C.f, 13, 'left', 'middle', 'bold ');
    // 曲線
    ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(hi), X(VMAX_AXIS) - X(0), Y(lo) - Y(hi)); ctx.clip();
    ctx.strokeStyle = C.f; ctx.lineWidth = 2.6; ctx.beginPath();
    pts.forEach((p, i) => { if (i) ctx.lineTo(X(p.v), Y(p.f)); else ctx.moveTo(X(p.v), Y(p.f)); }); ctx.stroke();
    ctx.restore();
    // 特徵速率
    const marks = [];
    if (P.vMin > 0) marks.push([P.vMin, 'v_min']);
    if (P.th > 0.5) marks.push([P.v0, 'v₀']);
    if (isFinite(P.vMax)) marks.push([P.vMax, 'v_max']);
    marks.forEach(([v, lab], i) => {
      if (v > VMAX_AXIS) return;
      ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(X(v), Y(lo)); ctx.lineTo(X(v), Y(hi)); ctx.stroke(); ctx.restore();
      labelBox(ctx, `${lab} ${v.toFixed(1)}`, X(v), Y(hi) + 10 + i * 20, C.ink, 'center');
    });
    labelBox(ctx, '允許區 |f| ≤ μsN', X(VMAX_AXIS) - 6, Y(lo) - 14, '#15803d', 'right');
    const fy = Math.max(lo, Math.min(hi, Rd.f / 1000));
    ctx.fillStyle = Rd.slip ? C.W : C.f; ctx.beginPath(); ctx.arc(X(P.v), Y(fy), 6, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function syncVisibility(api) {
    const mode = api.$('banked-mode').value;
    document.querySelectorAll('#panel-banked [data-modes]').forEach(el => { el.hidden = !el.dataset.modes.split(' ').includes(mode); });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>圓錐擺與傾斜彎道</h2>
  <p class="module-copy">等速圓周運動需要一個指向圓心的合力 <span data-latex="F_c=\dfrac{mv^2}{r}"></span>。圓錐擺由張力的水平分量提供；傾斜彎道由正向力的水平分量（再加上摩擦力）提供；平面彎道則只能靠靜摩擦力。</p></div>
  <div class="legend" aria-label="圓周運動圖例">
    <span class="red"><i class="dot"></i>重力 mg</span>
    <span class="blue"><i class="dot"></i>張力 T</span>
    <span><i class="dot" style="background:#0d9488"></i>正向力 N</span>
    <span class="orange"><i class="dot"></i>摩擦力 f</span>
    <span><i class="dot" style="background:#1f2933"></i>合力（向心力）</span>
    <span class="purple"><i class="dot"></i>向心加速度</span>
    <span class="green"><i class="dot"></i>速度 v</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="banked-b1">—<small></small></div>
  <div class="badge" id="banked-b2">—<small></small></div>
  <div class="badge" id="banked-b3">—<small></small></div>
  <div class="badge" id="banked-b4">—<small></small></div>
</div>
<div class="plot-wrap"><canvas id="banked-canvas" role="img" aria-label="圓錐擺或彎道上的車：立體或俯視動畫、側視剖面的受力圖，以及週期對擺角或所需摩擦力對車速的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="banked-mode">情境</label>
    <select id="banked-mode"><option value="conical" selected>圓錐擺</option><option value="banked">傾斜彎道</option><option value="flat">平面彎道</option></select></div>
  <div class="control" data-modes="conical"><label for="banked-L">擺長 L：<span id="banked-L-out">1.00 m</span></label>
    <input id="banked-L" type="range" min="0.2" max="2" step="0.05" value="1"></div>
  <div class="control" data-modes="conical"><label for="banked-cone">擺線與鉛直線夾角 θ：<span id="banked-cone-out">30°</span></label>
    <input id="banked-cone" type="range" min="5" max="80" step="1" value="30"></div>
  <div class="control" data-modes="conical"><label for="banked-m">擺錘質量 m：<span id="banked-m-out">0.50 kg</span></label>
    <input id="banked-m" type="range" min="0.1" max="2" step="0.05" value="0.5"></div>
  <div class="control" data-modes="banked flat"><label for="banked-r">彎道半徑 r：<span id="banked-r-out">50 m</span></label>
    <input id="banked-r" type="range" min="10" max="200" step="1" value="50"></div>
  <div class="control" data-modes="banked"><label for="banked-bank">路面傾角 θ：<span id="banked-bank-out">20°</span></label>
    <input id="banked-bank" type="range" min="0" max="45" step="0.5" value="20"></div>
  <div class="control" data-modes="banked flat"><label for="banked-v">車速 v：<span id="banked-v-out">15 m/s</span></label>
    <input id="banked-v" type="range" min="0" max="40" step="0.1" value="15"></div>
  <div class="control" data-modes="banked flat"><label for="banked-us">靜摩擦係數 μs：<span id="banked-us-out">0.30</span></label>
    <input id="banked-us" type="range" min="0" max="1" step="0.01" value="0.3"></div>
  <div class="control"><label for="banked-speed">播放速度：<span id="banked-speed-out">1.00x</span></label>
    <input id="banked-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="banked-p-cone">圓錐擺</button>
  <button type="button" class="preset" id="banked-p-cone60">大角度圓錐擺</button>
  <button type="button" class="preset" id="banked-p-design">設計速率 v₀</button>
  <button type="button" class="preset" id="banked-p-fast">太快會外滑</button>
  <button type="button" class="preset" id="banked-p-slow">太慢會內滑</button>
  <button type="button" class="preset" id="banked-p-flat">平面彎道</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="banked-vec" checked>顯示速度 v、向心加速度</label>
  <label class="check"><input type="checkbox" id="banked-comp" checked>顯示分量與合力</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>圓錐擺先看側視圖：擺錘只受重力與張力，鉛直方向 <span data-latex="T\cos\theta=mg"></span>，水平分量 <span data-latex="T\sin\theta"></span> 就是向心力，所以 <span data-latex="\omega=\sqrt{\dfrac{g}{L\cos\theta}}"></span>：週期只跟懸點到圓心的高度 <span data-latex="L\cos\theta"></span> 有關，與質量無關。切到「傾斜彎道」，按「設計速率」時摩擦力為零，正向力的水平分量剛好提供向心力：<span data-latex="v_0=\sqrt{rg\tan\theta}"></span>。</p>
  <p><strong>強調：</strong>「向心力」不是另一個力，而是重力、張力、正向力、摩擦力的合力，所以不能在自由體圖上多畫一個向心力。車速大於 v₀ 時摩擦力沿斜面向下、小於 v₀ 時向上；右圖橘線離開綠色允許區就會打滑。平面彎道 <span data-latex="v_{\max}=\sqrt{\mu_sgr}"></span>，下雨 μs 變小就要減速。</p>
</section>
<style>#banked-canvas{height:min(72vh,600px);min-height:540px}
@media (max-width:760px){#banked-canvas{height:1060px;min-height:1020px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'banked-p-cone': { 'banked-mode': 'conical', 'banked-L': 1, 'banked-cone': 30, 'banked-m': 0.5 },
        'banked-p-cone60': { 'banked-mode': 'conical', 'banked-L': 1, 'banked-cone': 60, 'banked-m': 0.5 },
        'banked-p-design': { 'banked-mode': 'banked', 'banked-r': 50, 'banked-bank': 20, 'banked-v': 13.4, 'banked-us': 0.3 },
        'banked-p-fast': { 'banked-mode': 'banked', 'banked-r': 50, 'banked-bank': 20, 'banked-v': 25, 'banked-us': 0.3 },
        'banked-p-slow': { 'banked-mode': 'banked', 'banked-r': 50, 'banked-bank': 40, 'banked-v': 8, 'banked-us': 0.1 },
        'banked-p-flat': { 'banked-mode': 'flat', 'banked-r': 50, 'banked-v': 12, 'banked-us': 0.5 }
      };
      const mark = id => document.querySelectorAll('#panel-banked .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { for (const [k, v] of Object.entries(vals)) set(k, v); mark(id); syncVisibility(api); api.redraw(); });
      }
      for (const id of ['banked-mode', 'banked-L', 'banked-cone', 'banked-m', 'banked-r', 'banked-bank', 'banked-v', 'banked-us']) api.$(id).addEventListener('input', () => mark(null));
      api.$('banked-mode').addEventListener('change', () => { syncVisibility(api); mark(null); });
      syncVisibility(api);
    },

    playback(api) { return api.number('banked-speed'); },

    reset() { phase = 0; lastT = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      let dt = now - lastT;
      if (dt < 0) { phase = 0; dt = 0; }
      lastT = now;
      phase += P.omega * Math.min(dt, 0.1);
      phase %= 2 * Math.PI;

      const b = (id, html) => { api.$(id).innerHTML = html; };
      api.setText('banked-speed-out', `${api.number('banked-speed').toFixed(2)}x`);
      let Rd = null;
      if (P.mode === 'conical') {
        api.setText('banked-L-out', `${P.L.toFixed(2)} m`);
        api.setText('banked-cone-out', `${P.th.toFixed(0)}°`);
        api.setText('banked-m-out', `${P.m.toFixed(2)} kg`);
        b('banked-b1', `ω = ${P.omega.toFixed(2)} rad/s<small>${api.math('\\omega=\\sqrt{\\dfrac{g}{L\\cos\\theta}}')}</small>`);
        b('banked-b2', `週期 = ${P.period.toFixed(2)} s<small>${api.math('2\\pi\\sqrt{\\dfrac{L\\cos\\theta}{g}}')}，與 m 無關</small>`);
        b('banked-b3', `張力 T = ${P.T.toFixed(2)} N<small>${api.math('T=\\dfrac{mg}{\\cos\\theta}')}（mg = ${(P.m * G).toFixed(2)} N）</small>`);
        b('banked-b4', `向心力 = ${P.Fc.toFixed(2)} N<small>${api.math('mg\\tan\\theta=m\\omega^2r')}，r = ${P.r.toFixed(2)} m</small>`);
      } else {
        Rd = road(P, P.v);
        api.setText('banked-r-out', `${P.R.toFixed(0)} m`);
        api.setText('banked-bank-out', `${P.th.toFixed(1)}°`);
        api.setText('banked-v-out', `${P.v.toFixed(1)} m/s（${(P.v * 3.6).toFixed(0)} km/h）`);
        api.setText('banked-us-out', P.us.toFixed(2));
        const vmax = isFinite(P.vMax) ? `${P.vMax.toFixed(1)} m/s` : '無上限';
        if (P.mode === 'flat') {
          b('banked-b1', `v_max = ${vmax}<small>${api.math('v_{\\max}=\\sqrt{\\mu_sgr}')}</small>`);
        } else {
          b('banked-b1', `設計速率 v₀ = ${P.v0.toFixed(1)} m/s<small>${api.math('v_0=\\sqrt{rg\\tan\\theta}')}：不需摩擦力</small>`);
        }
        b('banked-b2', `安全範圍 ${P.vMin.toFixed(1)} ～ ${vmax}<small>${P.mode === 'flat' ? '平面：靠靜摩擦力提供向心力' : api.math('v^2_{\\max}=rg\\dfrac{\\sin\\theta+\\mu_s\\cos\\theta}{\\cos\\theta-\\mu_s\\sin\\theta}')}</small>`);
        const dir = Math.abs(Rd.f) < 5 ? '幾乎為零' : P.mode === 'flat' ? '指向圓心' : Rd.f > 0 ? '沿斜面向下' : '沿斜面向上';
        b('banked-b3', `所需摩擦力 ${(Math.abs(Rd.f) / 1000).toFixed(2)} kN<small>${dir}；最大 μsN = ${(Rd.lim / 1000).toFixed(2)} kN</small>`);
        b('banked-b4', `${Rd.slip === 'up' ? '向外側滑出' : Rd.slip === 'down' ? '向內側滑下' : '不會打滑'}<small>向心力 mv²/r = ${(Rd.Fc / 1000).toFixed(2)} kN；N = ${(Rd.N / 1000).toFixed(2)} kN</small>`);
        api.$('banked-b4').classList.toggle('warning', !!Rd.slip);
      }
      if (P.mode === 'conical') api.$('banked-b4').classList.remove('warning');

      const { ctx, w, h } = api.resizeCanvas(api.$('banked-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let r1, r2, r3;
      if (compact) {
        r1 = { x: 6, y: 6, w: w - 12, h: 330 };
        r2 = { x: 6, y: r1.y + r1.h + 8, w: w - 12, h: 360 };
        r3 = { x: 6, y: r2.y + r2.h + 8, w: w - 12, h: h - r2.y - r2.h - 22 };
      } else {
        const w1 = Math.round(w * 0.34), w2 = Math.round(w * 0.30);
        r1 = { x: 8, y: 8, w: w1, h: h - 16 };
        r2 = { x: w1 + 18, y: 8, w: w2, h: h - 16 };
        r3 = { x: w1 + w2 + 28, y: 8, w: w - w1 - w2 - 36, h: h - 16 };
      }
      if (P.mode === 'conical') {
        drawConePerspective(api, ctx, P, r1, compact);
        drawConeSide(api, ctx, P, r2, compact);
        drawConeGraph(ctx, P, r3, compact);
      } else {
        drawTop(api, ctx, P, Rd, r1, compact);
        drawSection(api, ctx, P, Rd, r2, compact);
        drawRoadGraph(ctx, P, Rd, r3, compact);
      }
    }
  };
})();
