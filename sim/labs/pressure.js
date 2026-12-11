// 液體壓力與帕斯卡原理。g = 9.8 m/s²，大氣壓 P0 = 1.013×10⁵ Pa。
// 1. 深度與壓力：靜止液體中深度 h 處 P = P0 + ρgh（絕對壓力），ρgh 為計示壓力（壓力計讀數）。
//    壓力只與深度有關：連通管各容器形狀不同，液面仍等高，同一深度的壓力相同；同一點各方向壓力相等。
// 2. U 型管：底部裝密度 ρ1 的液體，右管再倒入高 h2、密度 ρ2 的不互溶液體（ρ2 < ρ1，浮在上面）。
//    取右管兩液交界面為基準，左管同高度處壓力相等：P0 + ρ1 g h1 = P0 + ρ2 g h2 ⇒ ρ1h1 = ρ2h2。
//    兩管截面積相同：右管交界面下降 x、左管液面上升 x，h1 = 2x。
// 3. 液壓機（帕斯卡原理）：密閉液體中一處壓力的變化傳到各處，P = F1/A1 = F2/A2。
//    液體不可壓縮：A1 d1 = A2 d2，所以 F1 d1 = F2 d2（省力但費距離，功不變）。
//    忽略活塞重量、摩擦，以及兩活塞高度差造成的 ρgh（與 F/A 相比很小）。
(() => {
  const ID = 'pressure';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { P: '#be123c', F: '#be123c', d: '#2563eb', W: '#1f2933', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#64748b', left: '#2563eb', right: '#ca8a04' };
  const G = 9.8, P0 = 101300;
  const LIQ = {
    water: { name: '水', rho: 1000, fill: '#cce2fd', edge: '#3b82f6' },
    sea: { name: '海水', rho: 1025, fill: '#ade0f8', edge: '#0284c7' },
    alcohol: { name: '酒精', rho: 790, fill: '#e5f1ff', edge: '#60a5fa' },
    oil: { name: '沙拉油', rho: 920, fill: '#fdeeaf', edge: '#ca8a04' },
    kero: { name: '煤油', rho: 800, fill: '#fef6c8', edge: '#ca8a04' },
    glycerin: { name: '甘油', rho: 1260, fill: '#e0e6fe', edge: '#6366f1' },
    mercury: { name: '水銀', rho: 13600, fill: '#afbaca', edge: '#475569' }
  };
  const PAIRS = { kero: ['water', 'kero'], oil: ['water', 'oil'], hg: ['mercury', 'water'] };
  const DMAX = 10;          // 深度模式：液面下 10 m
  const CYCLE = 5;          // 液壓機動畫週期 s：推 2.5 s、停 1.2 s、回 1.3 s

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'left') {   // 白底小標籤（13px 粗體）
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
  function fmtP(pa) { return pa >= 1e4 ? `${(pa / 1000).toFixed(1)} kPa` : `${pa.toFixed(0)} Pa`; }
  function poly(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); }
  function dimV(api, ctx, x, y1, y2, label, color, side = 'right') {   // 垂直尺寸線
    if (Math.abs(y2 - y1) < 3) return;
    api.strokeSegment(ctx, { x: x - 5, y: y1 }, { x: x + 5, y: y1 }, color, 1.3);
    api.strokeSegment(ctx, { x: x - 5, y: y2 }, { x: x + 5, y: y2 }, color, 1.3);
    api.strokeSegment(ctx, { x, y: y1 }, { x, y: y2 }, color, 1.3);
    if (label) tag(ctx, label, side === 'right' ? x + 9 : x - 9, (y1 + y2) / 2, color, side === 'right' ? 'left' : 'right');
  }

  // =====================================================================
  // 模式 1：深度與壓力（連通管）
  // =====================================================================
  function drawDepth(api, ctx, S, r, g, compact) {
    const liq = LIQ[S.liq];
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const rulerX = r.x + (compact ? 34 : 50);
    const x0 = rulerX + (compact ? 14 : 24), x1 = r.x + r.w - (compact ? 8 : 18);
    const surf = r.y + (compact ? 70 : 84), bottom = r.y + r.h - (compact ? 20 : 28);
    const k = (bottom - surf) / (DMAX + 0.9);          // px / m
    const Y = d => surf + d * k;
    const rim = Y(-1.2);
    const pipeTop = Y(DMAX + 0.15), pipeBot = Y(DMAX + 0.85);
    const slot = (x1 - x0) / 5;
    const tw = compact ? 9 : 14;                        // 細管半寬
    const sx = i => x0 + slot * (i + 0.5);
    // 五個容器（內壁多邊形，由上而下：左壁、再右壁回到上方）
    const top = rim - 12;
    const vessels = [
      [{ x: sx(0) - slot * 0.42, y: top }, { x: sx(0) - slot * 0.42, y: pipeBot }, { x: sx(0) + slot * 0.42, y: pipeBot }, { x: sx(0) + slot * 0.42, y: top }],        // 寬水槽
      [{ x: sx(1) - tw, y: top }, { x: sx(1) - tw, y: pipeBot }, { x: sx(1) + tw, y: pipeBot }, { x: sx(1) + tw, y: top }],                                        // 細直管
      [{ x: sx(2) - slot * 0.44, y: top }, { x: sx(2) - tw, y: pipeTop - 4 }, { x: sx(2) - tw, y: pipeBot }, { x: sx(2) + tw, y: pipeBot }, { x: sx(2) + tw, y: pipeTop - 4 }, { x: sx(2) + slot * 0.44, y: top }], // 漏斗
      [{ x: sx(3) - tw, y: top }, { x: sx(3) - tw, y: Y(1.2) }, { x: sx(3) - slot * 0.42, y: pipeTop - 6 }, { x: sx(3) - slot * 0.42, y: pipeBot }, { x: sx(3) + slot * 0.42, y: pipeBot }, { x: sx(3) + slot * 0.42, y: pipeTop - 6 }, { x: sx(3) + tw, y: Y(1.2) }, { x: sx(3) + tw, y: top }], // 下寬上窄
      [{ x: sx(4) + slot * 0.2 - tw, y: top }, { x: sx(4) - slot * 0.32 - tw, y: pipeTop - 4 }, { x: sx(4) - slot * 0.32 - tw, y: pipeBot }, { x: sx(4) - slot * 0.32 + tw, y: pipeBot }, { x: sx(4) - slot * 0.32 + tw, y: pipeTop - 4 }, { x: sx(4) + slot * 0.2 + tw, y: top }] // 斜管
    ];
    const pipe = [{ x: sx(0), y: pipeTop }, { x: sx(0), y: pipeBot }, { x: sx(4) - slot * 0.32, y: pipeBot }, { x: sx(4) - slot * 0.32, y: pipeTop }];
    const shapes = [...vessels, pipe];
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, rim, r.w, r.h); ctx.clip();
    ctx.lineJoin = 'round';
    for (const s of shapes) { poly(ctx, s); ctx.strokeStyle = C.wall; ctx.lineWidth = 7; ctx.stroke(); }
    for (const s of shapes) { poly(ctx, s); ctx.fillStyle = '#ffffff'; ctx.fill(); }
    ctx.beginPath(); ctx.rect(r.x, surf, r.w, r.h); ctx.clip();
    for (const s of shapes) { poly(ctx, s); ctx.fillStyle = liq.fill; ctx.fill(); }
    ctx.restore();
    // 液面（同一高度）
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, rim, r.w, r.h); ctx.clip();
    for (const s of vessels) {
      // 找出液面在此容器內的左右端點
      const xs = [];
      for (let i = 0; i < s.length; i += 1) {
        const a = s[i], b = s[(i + 1) % s.length];
        if ((a.y - surf) * (b.y - surf) <= 0 && a.y !== b.y) xs.push(a.x + (b.x - a.x) * (surf - a.y) / (b.y - a.y));
      }
      if (xs.length >= 2) api.strokeSegment(ctx, { x: Math.min(...xs), y: surf }, { x: Math.max(...xs), y: surf }, liq.edge, 2.2);
    }
    ctx.restore();
    api.strokeSegment(ctx, { x: x0 - 4, y: surf }, { x: x1, y: surf }, liq.edge, 1, [3, 5], 0.6);
    if (!compact) text(ctx, '連通管：液面等高，與容器形狀無關', x1, rim - 22, C.axis, 13, 'right', 'middle', 'bold ');
    text(ctx, `大氣壓 P0 = ${(P0 / 1000).toFixed(1)} kPa`, x0, rim - 22, C.axis, 13, 'left');
    // 深度尺
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(rulerX, Y(0)); ctx.lineTo(rulerX, Y(DMAX)); ctx.stroke();
    for (let dd = 0; dd <= DMAX; dd += 1) {
      const major = dd % 2 === 0;
      ctx.beginPath(); ctx.moveTo(rulerX - (major ? 7 : 4), Y(dd)); ctx.lineTo(rulerX, Y(dd)); ctx.stroke();
      if (major) text(ctx, `${dd}`, rulerX - 10, Y(dd), C.axis, 12, 'right');
    }
    text(ctx, '深度（m）', rulerX - 4, Y(0) - 14, C.axis, 13, 'center');
    // 等深線與探頭
    const yp = Y(S.h);
    api.strokeSegment(ctx, { x: rulerX, y: yp }, { x: x1, y: yp }, C.P, 1.4, [6, 4], 0.85);
    const P = P0 + liq.rho * G * S.h;
    const probe = { x: sx(0), y: yp };
    if (S.dirs) {
      const L = compact ? 16 : 22;
      for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]]) {
        api.drawArrow(ctx, probe.x + ux * (L + 9), probe.y + uy * (L + 9), probe.x + ux * 8, probe.y + uy * 8, C.P, 0.65);
      }
    }
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(probe.x, probe.y, 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    // 探頭的導管
    api.strokeSegment(ctx, { x: probe.x, y: probe.y - 6 }, { x: probe.x, y: rim - 4 }, '#94a3b8', 2);
    for (let i = 1; i < 5; i += 1) {
      const p = { x: i === 4 ? sx(4) - slot * 0.32 + (slot * 0.52) * Math.max(0, Math.min(1, (pipeTop - 4 - yp) / (pipeTop - 4 - top))) : sx(i), y: yp };
      ctx.fillStyle = C.P; ctx.beginPath(); ctx.arc(p.x, p.y, 4.5, 0, 2 * Math.PI); ctx.fill();
    }
    const lab = compact ? `P = ${fmtP(P)}` : `深度 ${S.h.toFixed(2)} m：P = ${fmtP(P)}（各容器相同）`;
    const ly = S.h < 1.2 ? yp + 20 : yp - 16;
    tag(ctx, lab, compact ? sx(0) + 12 : sx(1) - tw - 4, ly, C.P, 'left');

    // ---- P–h 圖 ----
    panel(ctx, g);
    const pad = { l: compact ? 46 : 52, r: 16, t: 34, b: 44 };
    const pMax = (P0 + liq.rho * G * DMAX) * 1.08;
    const HX = d => g.x + pad.l + (g.w - pad.l - pad.r) * d / DMAX;
    const PY = p => g.y + g.h - pad.b - (g.h - pad.t - pad.b) * p / pMax;
    const ps = niceStep(pMax / 1000, 5) * 1000;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let p = 0; p <= pMax; p += ps) {
      ctx.beginPath(); ctx.moveTo(HX(0), PY(p)); ctx.lineTo(HX(DMAX), PY(p)); ctx.stroke();
      text(ctx, `${+(p / 1000).toFixed(0)}`, HX(0) - 5, PY(p), C.axis, 12, 'right');
    }
    for (let d = 0; d <= DMAX; d += 2) {
      ctx.beginPath(); ctx.moveTo(HX(d), PY(0)); ctx.lineTo(HX(d), PY(pMax)); ctx.stroke();
      text(ctx, `${d}`, HX(d), PY(0) + 12, C.axis, 12, 'center');
    }
    text(ctx, '深度 h（m）', (HX(0) + HX(DMAX)) / 2, g.y + g.h - 2, C.axis, 13, 'center', 'bottom');
    text(ctx, `壓力 P（kPa）對深度 h：${liq.name} ρ = ${liq.rho} kg/m³`, g.x + 8, g.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    // 絕對壓力（實線）與計示壓力（虛線）
    ctx.strokeStyle = C.P; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(HX(0), PY(P0)); ctx.lineTo(HX(DMAX), PY(P0 + liq.rho * G * DMAX)); ctx.stroke();
    ctx.save(); ctx.setLineDash([7, 5]); ctx.lineWidth = 2; ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.moveTo(HX(0), PY(0)); ctx.lineTo(HX(DMAX), PY(liq.rho * G * DMAX)); ctx.stroke(); ctx.restore();
    api.strokeSegment(ctx, { x: HX(0), y: PY(P0) }, { x: HX(DMAX), y: PY(P0) }, '#94a3b8', 1, [3, 4]);
    tag(ctx, '絕對壓力 P0 + ρgh', HX(6.5), PY(P0 + liq.rho * G * 6.5) - 16, C.P, 'right');
    tag(ctx, '計示壓力 ρgh', HX(5.2), PY(liq.rho * G * 5.2) + 18, C.P, 'left');
    text(ctx, 'P0', HX(0) + 6, PY(P0) + 13, C.axis, 13, 'left');
    for (const p of [P, P - P0]) {
      ctx.fillStyle = C.P; ctx.beginPath(); ctx.arc(HX(S.h), PY(p), 5, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    api.strokeSegment(ctx, { x: HX(S.h), y: PY(0) }, { x: HX(S.h), y: PY(pMax) }, C.ink, 1, null, 0.5);
    text(ctx, `斜率 = ρg = ${(liq.rho * G / 1000).toFixed(2)} kPa/m`, g.x + pad.l + 6, g.y + 36, C.axis, 13, 'left');
  }

  // =====================================================================
  // 模式 2：U 型管（兩種不互溶液體）
  // =====================================================================
  function utubeLevels(S) {
    const [a, b] = PAIRS[S.pair];
    const r1 = LIQ[a].rho, r2 = LIQ[b].rho;
    const L0 = 25;                       // 倒入前液面高（cm，從 U 底內側算起）
    const h2 = S.h2, h1 = r2 * h2 / r1;
    const yi = L0 - h1 / 2, yL = L0 + h1 / 2, yR = yi + h2;
    return { a, b, r1, r2, L0, h1, h2, yi, yL, yR };
  }
  function drawUtube(api, ctx, S, r, g, compact) {
    const U = utubeLevels(S);
    const la = LIQ[U.a], lb = LIQ[U.b];
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const HT = 52;                                   // 管高 cm
    const top = r.y + (compact ? 50 : 60), base = r.y + r.h - (compact ? 22 : 30);
    const k = (base - top) / HT;                     // px / cm
    const Y = y => base - y * k;
    const sep = compact ? Math.min(14, (r.w - 120) / k) : 16, wIn = compact ? 3.2 : 3.6;   // 兩管中心距、內徑（cm）
    const xm = r.x + r.w * (compact ? 0.48 : 0.45);
    const xl = xm - sep / 2 * k, xr = xm + sep / 2 * k, c = sep / 2 + wIn / 2 + 0.3, rad = sep / 2 * k;
    const center = () => { ctx.beginPath(); ctx.moveTo(xl, Y(HT)); ctx.lineTo(xl, Y(c)); ctx.arc(xm, Y(c), rad, Math.PI, 0, true); ctx.lineTo(xr, Y(HT)); };
    ctx.lineCap = 'butt';
    center(); ctx.strokeStyle = C.wall; ctx.lineWidth = wIn * k + 7; ctx.stroke();
    center(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = wIn * k; ctx.stroke();
    // 液體 A：左液面 → U 底 → 右邊交界面
    ctx.beginPath(); ctx.moveTo(xl, Y(U.yL)); ctx.lineTo(xl, Y(c)); ctx.arc(xm, Y(c), rad, Math.PI, 0, true); ctx.lineTo(xr, Y(U.yi));
    ctx.strokeStyle = la.fill; ctx.lineWidth = wIn * k; ctx.stroke();
    // 液體 B：右管交界面以上
    if (U.h2 > 0.01) {
      ctx.beginPath(); ctx.moveTo(xr, Y(U.yi)); ctx.lineTo(xr, Y(U.yR));
      ctx.strokeStyle = lb.fill; ctx.lineWidth = wIn * k; ctx.stroke();
    }
    const half = wIn * k / 2;
    api.strokeSegment(ctx, { x: xl - half, y: Y(U.yL) }, { x: xl + half, y: Y(U.yL) }, la.edge, 2.2);
    if (U.h2 > 0.01) {
      api.strokeSegment(ctx, { x: xr - half, y: Y(U.yR) }, { x: xr + half, y: Y(U.yR) }, lb.edge, 2.2);
      api.strokeSegment(ctx, { x: xr - half, y: Y(U.yi) }, { x: xr + half, y: Y(U.yi) }, '#1f2933', 1.5);
    } else api.strokeSegment(ctx, { x: xr - half, y: Y(U.yi) }, { x: xr + half, y: Y(U.yi) }, la.edge, 2.2);
    // 液體名稱
    text(ctx, la.name, xm, Y(c) + rad * 0.15 + 2, C.ink, 13, 'center', 'middle', 'bold ');
    if (U.h2 > 3) text(ctx, lb.name, xr + half + 8, Y((U.yi + U.yR) / 2), lb.edge, 13, 'left', 'middle', 'bold ');
    // 等壓面（交界面所在高度）
    api.strokeSegment(ctx, { x: xl - half - 26, y: Y(U.yi) }, { x: xr + half + 6, y: Y(U.yi) }, C.P, 1.4, [6, 4]);
    text(ctx, compact ? '等壓' : '等壓面', xl - half - 30, Y(U.yi), C.P, 13, 'right', 'middle', 'bold ');
    ctx.fillStyle = C.P;
    for (const x of [xl, xr]) { ctx.beginPath(); ctx.arc(x, Y(U.yi), 4, 0, 2 * Math.PI); ctx.fill(); }
    // 尺寸 h1、h2、Δh
    dimV(api, ctx, xl - half - 14, Y(U.yi), Y(U.yL), `h₁ = ${U.h1.toFixed(1)} cm`, la.edge, 'left');
    if (U.h2 > 0.01) {
      dimV(api, ctx, xr + half + (compact ? 40 : 60), Y(U.yi), Y(U.yR), `h₂ = ${U.h2.toFixed(1)} cm`, C.right, compact ? 'left' : 'right');
      if (U.yR - U.yL > 0.4) {
        api.strokeSegment(ctx, { x: xl - half, y: Y(U.yL) }, { x: xr + half + 4, y: Y(U.yL) }, '#94a3b8', 1, [3, 4]);
        dimV(api, ctx, xr + half + (compact ? 14 : 22), Y(U.yL), Y(U.yR), '', C.axis);
      }
    }
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, compact ? `${U.r1}×${U.h1.toFixed(1)} = ${U.r2}×${U.h2.toFixed(1)}` : `ρ₁h₁ = ρ₂h₂：${U.r1}×${U.h1.toFixed(1)} = ${U.r2}×${U.h2.toFixed(1)}`);
    if (U.yR - U.yL > 0.4) text(ctx, `Δh = ${(U.yR - U.yL).toFixed(1)} cm`, xr + half + (compact ? 14 : 22), Y(U.yR) - 14, C.axis, 13, compact ? 'right' : 'center', 'middle', 'bold ');

    // ---- 計示壓力對高度的圖（與左圖共用高度軸）----
    panel(ctx, g);
    const gt = g.y + (compact ? 50 : 60), gb = g.y + g.h - (compact ? 22 : 30), kg = (gb - gt) / HT;
    const Yg = y => gb - y * kg;   // 桌機版與左圖同高，兩圖高度軸一致
    const pMax = Math.max(U.r1 * G * (U.yL) / 100, U.r2 * G * U.h2 / 100 + U.r1 * G * U.yi / 100) * 1.1;
    const pad = { l: 12, r: 14 };
    const PX = p => g.x + pad.l + (g.w - pad.l - pad.r) * p / pMax;
    const ps = niceStep(pMax, compact ? 3 : 5);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let y = 0; y <= HT; y += 10) { ctx.beginPath(); ctx.moveTo(PX(0), Yg(y)); ctx.lineTo(PX(pMax), Yg(y)); ctx.stroke(); text(ctx, `${y}`, PX(0) + 3, Yg(y) - 8, C.axis, 12, 'left'); }
    for (let p = 0; p <= pMax; p += ps) {
      ctx.beginPath(); ctx.moveTo(PX(p), Yg(0)); ctx.lineTo(PX(p), Yg(HT)); ctx.stroke();
      if (PX(p) < g.x + g.w - 30) text(ctx, `${+p.toFixed(0)}`, PX(p), Yg(0) + 12, C.axis, 12, 'center');
    }
    text(ctx, compact ? '計示壓力（Pa）' : '計示壓力 P − P0（Pa）對高度（cm）', g.x + 8, g.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const ylo = 0;
    // 左管：P = ρ1 g (yL − y)
    ctx.strokeStyle = C.left; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(PX(0), Yg(U.yL)); ctx.lineTo(PX(U.r1 * G * (U.yL - ylo) / 100), Yg(ylo)); ctx.stroke();
    // 右管：上段 ρ2，交界面以下 ρ1
    ctx.save(); ctx.strokeStyle = C.right; ctx.lineWidth = 2.6; ctx.setLineDash([8, 6]);
    const pi = U.r2 * G * U.h2 / 100;
    ctx.beginPath(); ctx.moveTo(PX(0), Yg(U.yR)); ctx.lineTo(PX(pi), Yg(U.yi)); ctx.lineTo(PX(pi + U.r1 * G * (U.yi - ylo) / 100), Yg(ylo)); ctx.stroke(); ctx.restore();
    api.strokeSegment(ctx, { x: PX(0), y: Yg(U.yi) }, { x: PX(pMax), y: Yg(U.yi) }, C.P, 1.2, [6, 4]);
    ctx.fillStyle = C.P; ctx.beginPath(); ctx.arc(PX(pi), Yg(U.yi), 5, 0, 2 * Math.PI); ctx.fill();
    // 標籤放在等壓線右上方：交界面以上兩條線都在交點左側，不會重疊
    tag(ctx, compact ? `兩管都是 ${pi.toFixed(0)} Pa` : `交界面高度：兩管都是 ${pi.toFixed(0)} Pa`, g.x + g.w - 10, Yg(U.yi) - 15, C.P, 'right');
    const ly = g.y + 40;
    api.strokeSegment(ctx, { x: g.x + g.w - (compact ? 110 : 140), y: ly }, { x: g.x + g.w - (compact ? 88 : 116), y: ly }, C.left, 2.6);
    text(ctx, compact ? '左管' : `左管（${la.name}）`, g.x + g.w - (compact ? 84 : 110), ly, C.left, 13, 'left', 'middle', 'bold ');
    api.strokeSegment(ctx, { x: g.x + g.w - (compact ? 110 : 140), y: ly + 20 }, { x: g.x + g.w - (compact ? 88 : 116), y: ly + 20 }, C.right, 2.6, [8, 6]);
    text(ctx, compact ? '右管' : '右管（兩層）', g.x + g.w - (compact ? 84 : 110), ly + 20, C.right, 13, 'left', 'middle', 'bold ');
    return U;
  }

  // =====================================================================
  // 模式 3：液壓機
  // =====================================================================
  function pressPhase(t) {   // 0 → 1 → 0 的推動進度（平滑）
    const u = ((t % CYCLE) + CYCLE) % CYCLE;
    const ease = x => x * x * (3 - 2 * x);
    if (u < 2.5) return ease(u / 2.5);
    if (u < 3.7) return 1;
    return 1 - ease((u - 3.7) / 1.3);
  }
  function drawPress(api, ctx, S, t, r, g, compact) {
    const Pp = S.F1 / (S.A1 * 1e-4);                 // Pa
    const F2 = Pp * S.A2 * 1e-4;
    const d2 = S.d1 * S.A1 / S.A2;
    const f = pressPhase(t);
    const x1 = S.d1 * f, x2 = d2 * f;                // 目前位移 cm
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const D1 = 2 * Math.sqrt(S.A1 / Math.PI), D2 = 2 * Math.sqrt(S.A2 / Math.PI);   // 直徑 cm
    const DMAX2 = 2 * Math.sqrt(500 / Math.PI);
    // 尺度：寬度要放得下兩個圓筒，高度要放得下 30 cm 行程
    const k = Math.min((r.w - (compact ? 96 + 14 + 34 : 120 + 14 + 150)) / (DMAX2 + 12), (r.h - (compact ? 120 : 130)) / 54);
    const contentH = 54 * k + (compact ? 50 : 66);    // 圓筒 + 推桿 + 力箭頭
    const base = Math.min(r.y + r.h - (compact ? 48 : 52), r.y + (r.h + contentH) / 2 + 10);
    const Y = y => base - y * k;
    const cx1 = r.x + (compact ? 96 : 120), cx2 = cx1 + (12 + DMAX2 / 2) * k + 14;
    const pipeH = 4;
    const top1 = 40, top2 = 28;                       // 圓筒頂（cm）
    const S1 = 35, S2 = 16;                           // 活塞起始高度（cm）
    const p1y = S1 - x1, p2y = S2 + x2;               // 活塞底面高度（cm）
    const w1 = D1 / 2 * k, w2 = D2 / 2 * k;
    const liqFill = LIQ.water.fill, wall = C.wall;
    // 外殼
    ctx.lineJoin = 'round';
    const shell = () => {
      ctx.beginPath();
      ctx.moveTo(cx1 - w1, Y(top1)); ctx.lineTo(cx1 - w1, Y(0)); ctx.lineTo(cx2 + w2, Y(0)); ctx.lineTo(cx2 + w2, Y(top2));
      ctx.moveTo(cx1 + w1, Y(top1)); ctx.lineTo(cx1 + w1, Y(pipeH)); ctx.lineTo(cx2 - w2, Y(pipeH)); ctx.lineTo(cx2 - w2, Y(top2));
    };
    shell(); ctx.strokeStyle = wall; ctx.lineWidth = 6; ctx.stroke();
    // 液體
    ctx.fillStyle = liqFill;
    ctx.fillRect(cx1 - w1, Y(p1y), 2 * w1, Y(0) - Y(p1y));
    ctx.fillRect(cx1 - w1, Y(pipeH), cx2 - cx1 + w1 - w2 + 1, Y(0) - Y(pipeH));
    ctx.fillRect(cx2 - w2, Y(p2y), 2 * w2, Y(0) - Y(p2y));
    shell(); ctx.strokeStyle = wall; ctx.lineWidth = 6; ctx.stroke();
    // 活塞
    const pist = (cx, w, y) => { ctx.fillStyle = '#94a3b8'; ctx.fillRect(cx - w + 2, Y(y + 2), 2 * w - 4, 2 * k); ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.2; ctx.strokeRect(cx - w + 2, Y(y + 2), 2 * w - 4, 2 * k); };
    pist(cx1, w1, p1y); pist(cx2, w2, p2y);
    // 小活塞的推桿
    ctx.fillStyle = '#64748b'; ctx.fillRect(cx1 - 2.5, Y(p1y + 2 + 12), 5, 12 * k);
    ctx.fillRect(cx1 - 14, Y(p1y + 2 + 12) - 4, 28, 5);
    // 大活塞上的重物
    const bw = Math.max(2 * w2 - 8, compact ? 56 : 80), bh = compact ? 34 : 44;
    const by = Y(p2y + 2) - bh;
    ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
    ctx.fillRect(cx2 - bw / 2, by, bw, bh); ctx.strokeRect(cx2 - bw / 2, by, bw, bh);
    text(ctx, `${(F2 / G).toFixed(F2 / G < 100 ? 1 : 0)} kg`, cx2, by + bh / 2, C.ink, 13, 'center', 'middle', 'bold ');
    // 力的箭頭
    const fy = Y(p1y + 2 + 12) - 6;
    api.drawArrow(ctx, cx1, fy - (compact ? 40 : 56), cx1, fy, C.F, 1.2);
    tag(ctx, `F₁ = ${S.F1.toFixed(0)} N`, cx1 + 10, fy - (compact ? 40 : 50), C.F, 'left');
    api.drawArrow(ctx, cx2 + bw / 2 + 16, Y(p2y + 2) + 2, cx2 + bw / 2 + 16, Y(p2y + 2) - (compact ? 44 : 62), C.F, 1.2);
    const f2s = `F₂ = ${F2 >= 1000 ? F2.toFixed(0) : F2.toFixed(1)} N`;
    if (compact) tag(ctx, f2s, cx2 + bw / 2 + 16, by - 30, C.F, 'right');
    else tag(ctx, f2s, cx2 + bw / 2 + 24, Y(p2y + 2) - 42, C.F, 'left');
    // 位移尺寸
    api.strokeSegment(ctx, { x: cx1 - w1 - 18, y: Y(S1 + 2) }, { x: cx1 + w1 + 4, y: Y(S1 + 2) }, '#94a3b8', 1, [3, 4]);
    dimV(api, ctx, cx1 - w1 - 14, Y(S1 + 2), Y(p1y + 2), x1 > 1 ? `d₁ = ${x1.toFixed(1)} cm` : '', C.d, 'left');
    api.strokeSegment(ctx, { x: cx2 - w2 - 4, y: Y(S2 + 2) }, { x: cx2 - w2 - 22, y: Y(S2 + 2) }, '#94a3b8', 1, [3, 4]);
    if (x2 * k > 1.5) dimV(api, ctx, cx2 - w2 - 14, Y(S2 + 2), Y(p2y + 2), '', C.d);
    tag(ctx, `d₂ = ${x2.toFixed(2)} cm`, cx2, Y(0) + 34, C.d, 'center');
    text(ctx, `A₁ = ${S.A1} cm²`, cx1, Y(0) + 15, C.axis, 13, 'center');
    text(ctx, `A₂ = ${S.A2} cm²`, cx2, Y(0) + 15, C.axis, 13, 'center');
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, `P = F₁/A₁ = ${(Pp / 1000).toFixed(1)} kPa，傳到液體各處`);
    if (!compact) text(ctx, '忽略活塞重量、摩擦與高度差', r.x + r.w - 8, r.y + 20, C.axis, 13, 'right');

    // ---- 比較長條：力、距離、功 ----
    panel(ctx, g);
    text(ctx, compact ? '省力但費距離：功相同' : '省力但費距離：F₁d₁ = F₂d₂（功相同）', g.x + 8, g.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const W1 = S.F1 * x1 / 100, W2 = F2 * x2 / 100;   // J（目前推到的位置）
    const rows = [
      ['F₁', S.F1, `${S.F1.toFixed(0)} N`, C.F, 0], ['F₂', F2, `${F2.toFixed(0)} N`, C.F, 0],
      ['d₁', x1, `${x1.toFixed(1)} cm`, C.d, 1], ['d₂', x2, `${x2.toFixed(2)} cm`, C.d, 1],
      ['F₁d₁', W1, `${W1.toFixed(2)} J`, C.W, 2], ['F₂d₂', W2, `${W2.toFixed(2)} J`, C.W, 2]
    ];
    const maxOf = [Math.max(S.F1, F2), S.d1, Math.max(1e-9, S.F1 * S.d1 / 100)];
    const nameW = compact ? 48 : 58, tailW = compact ? 76 : 92;
    const bx = g.x + nameW, bwid = g.w - nameW - tailW;
    const rowH = (g.h - 44) / 6.6;
    rows.forEach(([nm, v, s, col, grp], i) => {
      const y = g.y + 34 + rowH * (i + 0.5) + grp * rowH * 0.3;
      const bh2 = Math.min(18, rowH * 0.62);
      text(ctx, nm, g.x + 10, y, col, 13, 'left', 'middle', 'bold ');
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(bx, y - bh2 / 2, bwid, bh2);
      const ww = Math.max(v > 0 ? 1.5 : 0, bwid * Math.min(1, v / maxOf[grp]));
      ctx.fillStyle = col; ctx.globalAlpha = i % 2 ? 0.6 : 0.9; ctx.fillRect(bx, y - bh2 / 2, ww, bh2); ctx.globalAlpha = 1;
      text(ctx, s, bx + bwid + 8, y, col, 13, 'left', 'middle', 'bold ');
    });
    return { Pp, F2, d2 };
  }

  function readState(api) {
    return {
      mode: api.$('pressure-mode').value,
      liq: api.$('pressure-liquid').value, h: api.number('pressure-h'), dirs: api.$('pressure-dirs').checked,
      pair: api.$('pressure-pair').value, h2: api.number('pressure-h2'),
      F1: api.number('pressure-f1'), A1: api.number('pressure-a1'), A2: api.number('pressure-a2'), d1: api.number('pressure-d1')
    };
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>液體壓力與帕斯卡原理</h2>
  <p class="module-copy">靜止液體中深度 h 處的壓力 <span data-latex="P=P_0+\rho gh"></span>，只與深度有關，與容器形狀無關，同一點各方向的壓力相等。U 型管中不互溶的兩液體在交界面高度壓力相等：<span data-latex="\rho_1h_1=\rho_2h_2"></span>。密閉液體把壓力傳到各處（帕斯卡原理）：<span data-latex="\dfrac{F_1}{A_1}=\dfrac{F_2}{A_2}"></span>。</p></div>
  <div class="legend" aria-label="液體壓力圖例">
    <span><i class="dot" style="background:#93c5fd"></i>液體（水）</span>
    <span class="red"><i class="dot"></i>壓力、力</span>
    <span class="blue"><i class="dot"></i>位移、U 型管左管</span>
    <span class="yellow"><i class="dot"></i>U 型管右管</span>
    <span><i class="dot" style="background:#1f2933"></i>功</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pressure-b1">壓力<small></small></div>
  <div class="badge" id="pressure-b2">計示壓力<small></small></div>
  <div class="badge" id="pressure-b3">密度<small></small></div>
  <div class="badge" id="pressure-b4">連通管<small></small></div>
</div>
<div class="plot-wrap"><canvas id="pressure-canvas" role="img" aria-label="液體壓力：連通管與壓力對深度圖、U 型管兩種液體、液壓機的力與位移。"></canvas></div>
<div class="controls">
  <div class="control"><label for="pressure-mode">示範模式</label>
    <select id="pressure-mode"><option value="depth" selected>深度與壓力（連通管）</option><option value="utube">U 型管（兩種液體）</option><option value="press">液壓機（帕斯卡原理）</option></select></div>
  <div class="control" data-pr="depth"><label for="pressure-liquid">液體</label>
    <select id="pressure-liquid"><option value="water" selected>水 1000 kg/m³</option><option value="sea">海水 1025 kg/m³</option><option value="alcohol">酒精 790 kg/m³</option><option value="oil">沙拉油 920 kg/m³</option><option value="glycerin">甘油 1260 kg/m³</option><option value="mercury">水銀 13600 kg/m³</option></select></div>
  <div class="control" data-pr="depth"><label for="pressure-h">探頭深度 h：<span id="pressure-h-out">4.00 m</span></label>
    <input id="pressure-h" type="range" min="0" max="10" step="0.02" value="4"></div>
  <div class="control" data-pr="utube"><label for="pressure-pair">液體組合（底部／右管倒入）</label>
    <select id="pressure-pair"><option value="kero" selected>水 ＋ 煤油</option><option value="oil">水 ＋ 沙拉油</option><option value="hg">水銀 ＋ 水</option></select></div>
  <div class="control" data-pr="utube"><label for="pressure-h2">右管倒入的液柱高 h₂：<span id="pressure-h2-out">15.0 cm</span></label>
    <input id="pressure-h2" type="range" min="0" max="20" step="0.5" value="15"></div>
  <div class="control" data-pr="press"><label for="pressure-f1">施力 F₁：<span id="pressure-f1-out">50 N</span></label>
    <input id="pressure-f1" type="range" min="10" max="200" step="1" value="50"></div>
  <div class="control" data-pr="press"><label for="pressure-a1">小活塞面積 A₁：<span id="pressure-a1-out">5 cm²</span></label>
    <input id="pressure-a1" type="range" min="1" max="20" step="1" value="5"></div>
  <div class="control" data-pr="press"><label for="pressure-a2">大活塞面積 A₂：<span id="pressure-a2-out">100 cm²</span></label>
    <input id="pressure-a2" type="range" min="20" max="500" step="10" value="100"></div>
  <div class="control" data-pr="press"><label for="pressure-d1">小活塞推入距離 d₁：<span id="pressure-d1-out">20 cm</span></label>
    <input id="pressure-d1" type="range" min="5" max="30" step="1" value="20"></div>
  <div class="control" data-pr="press"><label for="pressure-speed">播放速度：<span id="pressure-speed-out">1.00x</span></label>
    <input id="pressure-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"pressure-mode":"depth","pressure-liquid":"water","pressure-h":10}'>水深 10 m ≈ 1 atm</button>
  <button type="button" class="preset" data-set='{"pressure-mode":"depth","pressure-liquid":"mercury","pressure-h":0.76}'>水銀 76 cm ≈ 1 atm</button>
  <button type="button" class="preset" data-set='{"pressure-mode":"utube","pressure-pair":"kero","pressure-h2":15}'>U 型管：水與煤油</button>
  <button type="button" class="preset" data-set='{"pressure-mode":"press","pressure-f1":50,"pressure-a1":5,"pressure-a2":250,"pressure-d1":25}'>液壓機舉起汽車輪</button>
</div>
<div class="checks">
  <label class="check" data-pr="depth"><input type="checkbox" id="pressure-dirs" checked>顯示探頭各方向受的壓力</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>「深度與壓力」：拖動探頭深度，紅色虛線上每個容器裡的點壓力都一樣，不管容器多寬、多窄、是斜的還是漏斗形；連通管的液面也一定等高。右圖實線是絕對壓力 <span data-latex="P_0+\rho gh"></span>，虛線是壓力計讀到的計示壓力 <span data-latex="\rho gh"></span>，兩線平行、斜率 ρg。水深每 10 m 約增加 1 atm；水銀只要 76 cm。換成 U 型管：右管倒入煤油，煤油液面比水面高，用交界面那條等壓線列式 <span data-latex="\rho_1h_1=\rho_2h_2"></span> 就能求出煤油密度。</p>
  <p><strong>強調：</strong>等壓的條件是「同一種連續、靜止的液體中，同一高度」；U 型管右管的煤油段與左管同高度處壓力並不相等（右圖兩線只在交界面以下重合）。液壓機省力但費距離：<span data-latex="A_1d_1=A_2d_2"></span>（液體體積不變），所以 <span data-latex="F_1d_1=F_2d_2"></span>，功不會變多。</p>
</section>
<style>#pressure-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#pressure-canvas{height:820px;min-height:780px}}</style>`,

    init(api) {
      const sync = () => {
        const mode = api.$('pressure-mode').value;
        document.querySelectorAll('#panel-pressure [data-pr]').forEach(el => { el.hidden = el.dataset.pr !== mode; });
      };
      api.$('pressure-mode').addEventListener('change', sync);
      api.$('pressure-mode').addEventListener('input', sync);
      sync();
    },

    playback(api) { return api.number('pressure-speed'); },

    draw(api) {
      const S = readState(api);
      api.setText('pressure-h-out', `${S.h.toFixed(2)} m`);
      api.setText('pressure-h2-out', `${S.h2.toFixed(1)} cm`);
      api.setText('pressure-f1-out', `${S.F1.toFixed(0)} N`);
      api.setText('pressure-a1-out', `${S.A1} cm²`);
      api.setText('pressure-a2-out', `${S.A2} cm²（A₂/A₁ = ${(S.A2 / S.A1).toFixed(1)}）`);
      api.setText('pressure-d1-out', `${S.d1} cm`);
      api.setText('pressure-speed-out', `${api.number('pressure-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('pressure-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      const b = ['pressure-b1', 'pressure-b2', 'pressure-b3', 'pressure-b4'].map(id => api.$(id));

      if (S.mode === 'depth') {
        let scene, graph;
        if (compact) { scene = { x: 6, y: 6, w: w - 12, h: 430 }; graph = { x: 6, y: 444, w: w - 12, h: h - 444 - 52 }; }
        else { const gw = Math.max(360, Math.min(440, w * 0.37)); scene = { x: 8, y: 8, w: w - gw - 28, h: h - 16 }; graph = { x: w - gw - 10, y: 8, w: gw, h: h - 16 }; }
        drawDepth(api, ctx, S, scene, graph, compact);
        const liq = LIQ[S.liq], gp = liq.rho * G * S.h;
        b[0].innerHTML = `P = ${fmtP(P0 + gp)}<small>${api.math('P=P_0+\\rho gh')}（絕對壓力）≈ ${((P0 + gp) / P0).toFixed(2)} atm</small>`;
        b[1].innerHTML = `ρgh = ${fmtP(gp)}<small>計示壓力（壓力計讀數）= ${liq.rho}×9.8×${S.h.toFixed(2)}</small>`;
        b[2].innerHTML = `${liq.name} ρ = ${liq.rho} kg/m³<small>每深 1 m 增加 ρg = ${(liq.rho * G / 1000).toFixed(2)} kPa；增加 1 atm 需 ${(P0 / (liq.rho * G)).toFixed(2)} m</small>`;
        b[3].innerHTML = `連通管液面等高<small>同深度壓力相同，與容器形狀、寬窄、傾斜無關</small>`;
      } else if (S.mode === 'utube') {
        let scene, graph;
        if (compact) { scene = { x: 6, y: 6, w: w - 12, h: 420 }; graph = { x: 6, y: 434, w: w - 12, h: h - 434 - 56 }; }
        else { const gw = Math.max(380, Math.min(480, w * 0.42)); scene = { x: 8, y: 8, w: w - gw - 28, h: h - 16 }; graph = { x: w - gw - 10, y: 8, w: gw, h: h - 16 }; }
        // 兩圖共用高度軸：graph 的上下界與 scene 相同
        const U = drawUtube(api, ctx, S, scene, graph, compact);
        const la = LIQ[U.a], lb = LIQ[U.b];
        b[0].innerHTML = `${api.math('\\rho_1h_1=\\rho_2h_2')}<small>交界面高度兩管壓力相等（同一種液體、同一高度）</small>`;
        b[1].innerHTML = `h₁ = ${U.h1.toFixed(2)} cm<small>${la.name}柱 = ${lb.name} ${U.h2.toFixed(1)} cm × ${U.r2}/${U.r1}</small>`;
        b[2].innerHTML = `液面高度差 Δh = ${(U.h2 - U.h1).toFixed(2)} cm<small>${lb.name}面較高：${api.math('\\Delta h=h_2(1-\\rho_2/\\rho_1)')}</small>`;
        b[3].innerHTML = `測密度：ρ₂ = ρ₁h₁/h₂<small>= ${U.r1}×${U.h1.toFixed(2)}/${U.h2.toFixed(1)} = ${U.h2 > 0 ? U.r2 : '—'} kg/m³</small>`;
      } else {
        let scene, graph;
        if (compact) { scene = { x: 6, y: 6, w: w - 12, h: 400 }; graph = { x: 6, y: 414, w: w - 12, h: h - 414 - 56 }; }
        else { const gw = Math.max(340, Math.min(420, w * 0.35)); scene = { x: 8, y: 8, w: w - gw - 28, h: h - 16 }; graph = { x: w - gw - 10, y: 8, w: gw, h: Math.min(h - 16, 380) }; }
        const R = drawPress(api, ctx, S, api.time, scene, graph, compact);
        b[0].innerHTML = `P = F₁/A₁ = ${(R.Pp / 1000).toFixed(1)} kPa<small>帕斯卡原理：壓力傳到密閉液體各處</small>`;
        b[1].innerHTML = `F₂ = ${R.F2.toFixed(0)} N<small>${api.math('F_2=F_1\\dfrac{A_2}{A_1}')}，可舉起 ${(R.F2 / G).toFixed(0)} kg（放大 ${(S.A2 / S.A1).toFixed(1)} 倍）</small>`;
        b[2].innerHTML = `d₂ = ${R.d2.toFixed(2)} cm<small>${api.math('A_1d_1=A_2d_2')}：液體體積 ${(S.A1 * S.d1).toFixed(0)} cm³ 不變</small>`;
        b[3].innerHTML = `W = ${(S.F1 * S.d1 / 100).toFixed(2)} J<small>${api.math('F_1d_1=F_2d_2')}：省力但費距離，功不變</small>`;
      }
    }
  };
})();
