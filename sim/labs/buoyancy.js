// 浮力與阿基米德原理。g = 9.8 m/s²；密度用 g/cm³、體積 cm³、長度 cm。
// 物體（密度 ρo、體積 V）用彈簧秤吊著，慢慢放入裝滿液體（密度 ρL）的溢水杯。
//   浮力 B = ρL · V浸 · g（阿基米德原理：等於排開液體的重量）
//   彈簧秤讀數 T = W − B（W = ρo V g 為空氣中的重量），T 不能小於 0：
//   若 ρo < ρL，下降到 ρL V浸 = ρo V 時 T = 0，細線開始鬆弛，物體浮在液面，浸入比例 V浸/V = ρo/ρL。
//   溢水杯原本裝到溢水口，排開的液體全部流進量杯，量杯下的電子秤讀到的就是 B。
// 形狀：正立方體（V浸 = a²z）或「蛋形」旋轉橢球（長半軸 c = 1.3a 直立）：
//   底部浸入 z 時 V浸 = π a² (c z² − z³/3) / c²。
// 假設：從空中往下慢慢放（排出去的液體不會流回），液體密度均勻，忽略細線體積與表面張力。
(() => {
  const ID = 'buoyancy';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', B: '#0d9488', T: '#334155', N: '#7c3aed', out: '#2563eb', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#64748b', liq: '#cce2fd', liqEdge: '#3b82f6' };
  const G = 9.8;
  const DMAX = 1.3;        // 下降深度滑桿的上限（以物體高度 H 為單位）
  const AUTO_T = 7, AUTO_HOLD = 2;

  let flow = { vout: 0, at: -1e9 };   // 溢出量變大的時刻（畫水流用，真實時間 ms）

  function shapeOf(S) {
    if (S.shape === 'egg') {
      const a = Math.cbrt(3 * S.V / (4 * Math.PI * 1.3)), c = 1.3 * a;
      return { egg: true, a, c, H: 2 * c, Wd: 2 * a, vsub: z => { z = Math.max(0, Math.min(2 * c, z)); return Math.PI * a * a * (c * z * z - z * z * z / 3) / (c * c); } };
    }
    const s = Math.cbrt(S.V);
    return { egg: false, a: s / 2, H: s, Wd: s, vsub: z => s * s * Math.max(0, Math.min(s, z)) };
  }
  // 浮在液面時的浸入深度：解 ρL·V浸(z) = ρo·V（二分法）
  function floatDepth(S, sh) {
    if (S.rhoO >= S.rhoL) return null;
    const target = S.rhoO / S.rhoL * S.V;
    let lo = 0, hi = sh.H;
    for (let i = 0; i < 50; i += 1) { const m = (lo + hi) / 2; if (sh.vsub(m) < target) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  // 吊著下降到 d（物體底部在液面下 d cm）時的狀態
  function hangState(S, sh, d, zf) {
    const W = S.rhoO * S.V * G / 1000;
    let z = Math.max(0, Math.min(sh.H, d)), slack = false;
    if (zf !== null && d > zf) { z = zf; slack = true; }
    const Vs = sh.vsub(z), B = S.rhoL * Vs * G / 1000;
    return { z, Vs, B, W, T: Math.max(0, W - B), slack, N: 0 };
  }
  function solve(S) {
    const sh = shapeOf(S);
    const zf = floatDepth(S, sh);
    const d = S.depthF * sh.H;
    let st;
    if (S.release) {
      const W = S.rhoO * S.V * G / 1000;
      if (zf !== null) { const Vs = sh.vsub(zf); st = { z: zf, Vs, B: S.rhoL * Vs * G / 1000, W, T: 0, slack: false, N: 0, mode: 'float' }; }
      else { const Vs = S.V; const B = S.rhoL * Vs * G / 1000; st = { z: sh.H, Vs, B, W, T: 0, slack: false, N: Math.max(0, W - B), mode: 'sink' }; }
    } else st = { ...hangState(S, sh, d, zf), mode: 'hang' };
    return { sh, zf, d, st };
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
  // 右對齊的標籤，若會超出左邊界 minX 就往右移
  function tagR(ctx, s, x, y, color, minX) {
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(s).width;
    tag(ctx, s, Math.max(x, minX + tw + 4), y, color, 'right');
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
  function fN(v) { return v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3); }
  function objColor(S) {
    if (S.shape === 'egg') return { fill: '#f3e3c3', edge: '#a16207' };
    if (S.rhoO > 2) return { fill: '#94a3b8', edge: '#334155' };
    if (S.rhoO > 0.88 && S.rhoO < 0.95) return { fill: '#ecfeff', edge: '#0891b2' };
    return { fill: '#e2b77a', edge: '#92400e' };
  }

  // ---------- 場景 ----------
  function drawScene(api, ctx, S, R, r, compact) {
    const { sh, st } = R;
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const H = sh.H, Wd = sh.Wd;
    const Wc = Math.max(2.3 * Wd, 1.5 * H), Dc = 1.65 * H;       // 溢水杯內寬、液面到杯底深度（cm）
    const Wb = 0.8 * Wc, Hb = 1.05 * H;                          // 量杯
    const spoutL = 0.45 * Wc;
    // 水平方向（cm）：[-Wc/2 - 0.3H, Wc/2 + spoutL + Wb + 0.4H]；垂直：[-3.0H, Dc + 0.55H]
    const xL = -Wc / 2 - 0.35 * H, xR = Wc / 2 + spoutL + Wb + 0.25 * H;
    const yT = -3.0 * H, yB = Dc + 0.5 * H;
    const k = Math.min((r.w - 20) / (xR - xL), (r.h - 50) / (yB - yT));
    const ox = r.x + (r.w - (xR - xL) * k) / 2 - xL * k;
    const oy = r.y + 40 + ((r.h - 50) - (yB - yT) * k) / 2 - yT * k;
    const X = x => ox + x * k, Y = y => oy + y * k;
    // 桌面
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(r.x + 4, Y(Dc + 0.04 * H) + 3, r.w - 8, 5);
    // 鐵架：直桿在杯子左側，橫臂在上方
    const poleX = X(-Wc / 2 - 0.22 * H), armY = Y(-2.95 * H);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(poleX - 3, armY, 6, Y(Dc + 0.04 * H) - armY + 3);
    ctx.fillRect(poleX - 3, armY - 3, X(0) - poleX + 12, 6);
    // 溢水杯
    const wall = Math.max(3, 0.05 * H * k);
    const cx0 = X(-Wc / 2), cx1 = X(Wc / 2), rimY = Y(-0.28 * H), botY = Y(Dc);
    ctx.fillStyle = C.liq; ctx.fillRect(cx0, Y(0), cx1 - cx0, botY - Y(0));
    // 溢水口（右壁、液面高度）
    const spY = Y(0), spX1 = X(Wc / 2 + spoutL);
    ctx.strokeStyle = C.wall; ctx.lineWidth = wall; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(cx0, rimY); ctx.lineTo(cx0, botY); ctx.lineTo(cx1, botY); ctx.lineTo(cx1, rimY); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx1, spY - 2); ctx.lineTo(spX1, spY + 0.18 * H * k); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx1, spY + 7); ctx.lineTo(spX1 - 4, spY + 0.18 * H * k + 9); ctx.stroke();
    // 量杯與電子秤
    const bx0 = X(Wc / 2 + spoutL + 0.05 * Wb), bx1 = X(Wc / 2 + spoutL + Wb);
    const bTop = Y(Dc - Hb), bBot = Y(Dc - 0.3 * H);
    const cap = 1.25 * S.V;                                       // 量杯容量（cm³）
    const lvl = Math.min(1, st.Vs / cap);
    ctx.fillStyle = C.liq; ctx.fillRect(bx0, bBot - lvl * (bBot - bTop), bx1 - bx0, lvl * (bBot - bTop));
    if (lvl > 0.002) api.strokeSegment(ctx, { x: bx0, y: bBot - lvl * (bBot - bTop) }, { x: bx1, y: bBot - lvl * (bBot - bTop) }, C.liqEdge, 1.6);
    ctx.strokeStyle = C.wall; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(bx0, bTop); ctx.lineTo(bx0, bBot); ctx.lineTo(bx1, bBot); ctx.lineTo(bx1, bTop); ctx.stroke();
    // 量杯刻度
    for (let i = 1; i < 5; i += 1) { const yy = bBot - i / 5 * (bBot - bTop); api.strokeSegment(ctx, { x: bx0, y: yy }, { x: bx0 + 8, y: yy }, C.wall, 1); }
    const balY = bBot, balH = Y(Dc + 0.04 * H) + 3 - balY;
    ctx.fillStyle = '#475569'; ctx.fillRect(bx0 - 6, balY, bx1 - bx0 + 12, balH);
    const outW = S.rhoL * st.Vs * G / 1000;
    ctx.font = `bold 13px ${FONT}`;
    const disp = `${fN(outW)} N`;
    const dw = ctx.measureText(disp).width + 10;
    ctx.fillStyle = '#ecfccb'; ctx.fillRect((bx0 + bx1) / 2 - dw / 2, balY + balH / 2 - 9, dw, 18);
    text(ctx, disp, (bx0 + bx1) / 2, balY + balH / 2, '#14532d', 13, 'center', 'middle', 'bold ');
    // 水流（溢出量剛增加時）
    const now = performance.now();
    if (now - flow.at < 650) {
      ctx.strokeStyle = C.liqEdge; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(spX1 - 2, spY + 0.18 * H * k + 4);
      ctx.quadraticCurveTo(spX1 + 6, spY + 0.3 * H * k, spX1 + 8, bBot - lvl * (bBot - bTop)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // 物體位置（底部在液面下 z_b）
    let zb;
    if (st.mode === 'hang') zb = st.slack ? st.z : R.d;
    else zb = st.mode === 'float' ? st.z : Dc;
    const objTop = zb - H;
    const col = objColor(S);
    const cxp = X(0);
    const drawObj = () => {
      ctx.beginPath();
      if (sh.egg) ctx.ellipse(cxp, Y(zb - sh.c), sh.a * k, sh.c * k, 0, 0, 2 * Math.PI);
      else ctx.rect(X(-Wd / 2), Y(objTop), Wd * k, H * k);
    };
    // 彈簧秤：掛鉤位置
    const Ls = 0.3 * H, Lb = 1.25 * H, bodyW = Math.max(14, 0.42 * Wd * k);
    let hookY;
    if (st.mode === 'hang') hookY = (R.d - H) - Ls;           // 手持高度由 d 決定
    else hookY = (R.d - H) - Ls;
    hookY = Math.min(hookY, objTop - 0.12 * H);
    const bodyBot = Y(hookY) - 8, bodyTop = bodyBot - Lb * k;
    // 吊繩（從鐵架橫臂到彈簧秤頂端）
    api.strokeSegment(ctx, { x: cxp, y: armY + 3 }, { x: cxp, y: bodyTop - 6 }, '#475569', 1.4);
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cxp, bodyTop - 3, 4, 0, 2 * Math.PI); ctx.stroke();
    // 彈簧秤外殼與刻度（0 到空氣中重量 W）
    ctx.fillStyle = '#f1f5f9'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
    ctx.fillRect(cxp - bodyW / 2, bodyTop, bodyW, bodyBot - bodyTop); ctx.strokeRect(cxp - bodyW / 2, bodyTop, bodyW, bodyBot - bodyTop);
    const g0 = bodyTop + 8, g1 = bodyBot - 10;
    for (let i = 0; i <= 10; i += 1) { const yy = g0 + (g1 - g0) * i / 10; api.strokeSegment(ctx, { x: cxp + bodyW / 2 - (i % 5 ? 5 : 9), y: yy }, { x: cxp + bodyW / 2, y: yy }, '#64748b', 1); }
    const py = g0 + (g1 - g0) * Math.min(1, st.T / st.W);
    // 彈簧（鋸齒）
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(cxp, g0 - 4);
    const nz = 9;
    for (let i = 1; i <= nz; i += 1) ctx.lineTo(cxp + (i % 2 ? -1 : 1) * bodyW * 0.22, g0 - 4 + (py - g0 + 4) * i / (nz + 1));
    ctx.lineTo(cxp, py); ctx.stroke();
    ctx.fillStyle = C.W; ctx.fillRect(cxp - bodyW / 2 + 2, py - 1.5, bodyW - 4, 3);
    api.strokeSegment(ctx, { x: cxp, y: py }, { x: cxp, y: bodyBot + 6 }, '#475569', 1.6);
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(cxp, bodyBot + 9, 3.5, -Math.PI / 2, Math.PI); ctx.stroke();
    tagR(ctx, `彈簧秤 ${fN(st.T)} N`, cxp - bodyW / 2 - 8, (bodyTop + bodyBot) / 2, C.T, poleX + 6);
    // 細線（吊著時）
    if (st.mode === 'hang') {
      const a = { x: cxp, y: bodyBot + 12 }, b = { x: cxp, y: Y(objTop) + (sh.egg ? 2 : 0) };
      if (!st.slack || b.y - a.y > (Ls * k) - 2) api.strokeSegment(ctx, a, b, '#1f2933', 1.3);
      else {   // 鬆弛：線比兩端距離長，畫成下垂的曲線
        const extra = Ls * k - (b.y - a.y);
        ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(a.x + Math.min(60, extra * 0.9 + 8), (a.y + b.y) / 2, b.x, b.y); ctx.stroke();
      }
    }
    // 物體與浸在液體中的部分
    ctx.fillStyle = col.fill; drawObj(); ctx.fill();
    ctx.save(); drawObj(); ctx.clip();
    ctx.fillStyle = 'rgba(59,130,246,.16)'; ctx.fillRect(X(-Wd), Y(0), 2 * Wd * k, (H + 1) * k);
    ctx.restore();
    ctx.strokeStyle = col.edge; ctx.lineWidth = 1.8; drawObj(); ctx.stroke();
    // 液面線（溢水杯）
    api.strokeSegment(ctx, { x: cx0 + wall / 2, y: Y(0) }, { x: cx1 - wall / 2, y: Y(0) }, C.liqEdge, 2);
    // 力的箭頭（以 W 為基準長度）
    if (S.forces) {
      const L = Math.min(compact ? 70 : 100, Math.max(46, 1.2 * H * k));
      const kf = L / Math.max(st.W, st.B, 1e-9);
      const cy = Y(zb - H / 2);
      const offX = (sh.egg ? sh.a : Wd / 2) * k + (compact ? 14 : 20);
      const cl = { x: cxp - offX, y: cy }, cr = { x: cxp + offX, y: cy };
      api.drawArrow(ctx, cl.x, cl.y, cl.x, cl.y + st.W * kf, C.W, 1.1);
      tagR(ctx, `W ${fN(st.W)} N`, cl.x - 6, cl.y + st.W * kf + 10, C.W, r.x + 4);
      if (st.B * kf > 3) { api.drawArrow(ctx, cr.x, cr.y, cr.x, cr.y - st.B * kf, C.B, 1.1); tag(ctx, `B ${fN(st.B)} N`, cr.x + 6, cr.y - st.B * kf - 2, C.B, 'left'); }
      if (st.T * kf > 3) { const tx = cl.x; api.drawArrow(ctx, tx, cl.y, tx, cl.y - st.T * kf, C.T, 1.1); tagR(ctx, `T ${fN(st.T)} N`, tx - 6, cl.y - st.T * kf - 2, C.T, r.x + 4); }
      if (st.N * kf > 3) { api.drawArrow(ctx, cr.x + 16, cr.y, cr.x + 16, cr.y - st.N * kf, C.N, 1.1); tag(ctx, `N ${fN(st.N)} N`, cr.x + 22, cr.y - st.N * kf + 14, C.N, 'left'); }
    }
    // 標註
    text(ctx, '溢水杯', (cx0 + cx1) / 2, botY + 15 + wall / 2, C.axis, 13, 'center');
    text(ctx, '量杯', (bx0 + bx1) / 2, bTop - 12, C.axis, 13, 'center');
    tag(ctx, `溢出 ${st.Vs.toFixed(st.Vs < 100 ? 1 : 0)} cm³`, (bx0 + bx1) / 2, bTop - 32, C.out, 'center');
    const status = st.mode === 'float' ? `浮在液面：浸入 ${(st.Vs / S.V * 100).toFixed(1)}%` :
      st.mode === 'sink' ? '剪斷細線：沉到杯底' :
        st.slack ? `細線鬆弛：浮起，浸入 ${(st.Vs / S.V * 100).toFixed(1)}%` :
          st.z <= 0 ? '還在空氣中' : st.z >= sh.H ? '完全浸入' : `部分浸入 ${(st.Vs / S.V * 100).toFixed(0)}%`;
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, status);
  }

  // ---------- 讀數長條 ----------
  function drawBars(ctx, S, R, r, compact) {
    panel(ctx, r);
    const st = R.st;
    const outW = S.rhoL * st.Vs * G / 1000;
    text(ctx, compact ? '讀數比較（N）' : '讀數比較（N）：浮力 = 溢出液體的重量', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const rows = [['物重 W', st.W, C.W], ['彈簧秤 T', st.T, C.T], ['浮力 B', st.B, C.B], ['溢出液重', outW, C.out]];
    if (st.N > 0) rows.push(['杯底支撐 N', st.N, C.N]);
    const max = Math.max(st.W, S.rhoL * S.V * G / 1000) * 1.02;
    const nameW = compact ? 76 : 86, tailW = 66;
    const bx = r.x + nameW, bw = r.w - nameW - tailW;
    const rowH = Math.min(30, (r.h - 34) / rows.length);
    rows.forEach(([nm, v, col], i) => {
      const y = r.y + 32 + rowH * (i + 0.5);
      const bh = Math.min(16, rowH - 9);
      text(ctx, nm, r.x + 8, y, col, 13, 'left', 'middle', 'bold ');
      ctx.fillStyle = '#f1f5f9'; ctx.fillRect(bx, y - bh / 2, bw, bh);
      ctx.fillStyle = col; ctx.fillRect(bx, y - bh / 2, Math.max(0, bw * v / max), bh);
      text(ctx, fN(v), bx + bw + 8, y, col, 13, 'left', 'middle', 'bold ');
    });
  }

  // ---------- 讀數對下降深度的圖 ----------
  function drawGraph(api, ctx, S, R, r, compact) {
    panel(ctx, r);
    const { sh, zf } = R;
    const W = S.rhoO * S.V * G / 1000;
    const Bmax = S.rhoL * S.V * G / 1000;
    const fMax = Math.max(W, Math.min(Bmax, W)) * 1.15;
    const dMax = DMAX * sh.H;
    const pad = { l: 44, r: 14, t: 34, b: 44 };
    const DX = d => r.x + pad.l + (r.w - pad.l - pad.r) * d / dMax;
    const FY = f => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * f / fMax;
    const fs = niceStep(fMax, 4), ds = niceStep(dMax, compact ? 4 : 6);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let f = 0; f <= fMax + 1e-9; f += fs) { ctx.beginPath(); ctx.moveTo(DX(0), FY(f)); ctx.lineTo(DX(dMax), FY(f)); ctx.stroke(); text(ctx, `${+f.toFixed(3)}`, DX(0) - 5, FY(f), C.axis, 12, 'right'); }
    for (let d = 0; d <= dMax + 1e-9; d += ds) { ctx.beginPath(); ctx.moveTo(DX(d), FY(0)); ctx.lineTo(DX(d), FY(fMax)); ctx.stroke(); text(ctx, `${+d.toFixed(1)}`, DX(d), FY(0) + 12, C.axis, 12, 'center'); }
    text(ctx, '物體底部在液面下的深度 d（cm）', (DX(0) + DX(dMax)) / 2, r.y + r.h - 4, C.axis, 13, 'center', 'bottom');
    const ttl = compact ? '讀數對深度' : '彈簧秤讀數 T 與浮力 B 對深度 d';
    text(ctx, S.release ? `${ttl}（剪斷前吊著時）` : ttl, r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    // 曲線
    const N = 160;
    const curve = (fn, col, width, dash) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= N; i += 1) { const d = dMax * i / N; const y = FY(fn(d)); if (i) ctx.lineTo(DX(d), y); else ctx.moveTo(DX(d), y); }
      ctx.stroke(); ctx.restore();
    };
    api.strokeSegment(ctx, { x: DX(0), y: FY(W) }, { x: DX(dMax), y: FY(W) }, C.W, 1.4, [6, 4]);
    curve(d => hangState(S, sh, d, zf).B, C.B, 2.4);
    curve(d => hangState(S, sh, d, zf).T, C.T, 2.6);
    api.strokeSegment(ctx, { x: DX(sh.H), y: FY(0) }, { x: DX(sh.H), y: FY(fMax) }, '#94a3b8', 1, [3, 4]);
    text(ctx, '完全浸入', DX(sh.H) + 4, FY(fMax * 0.45), C.axis, 13, 'left');
    if (zf !== null) {
      api.strokeSegment(ctx, { x: DX(zf), y: FY(0) }, { x: DX(zf), y: FY(fMax) }, C.B, 1, [3, 4], 0.7);
      ctx.font = `13px ${FONT}`;
      const fits = DX(zf) + 8 + ctx.measureText('T = 0，開始浮起').width < r.x + r.w - 4;
      text(ctx, 'T = 0，開始浮起', DX(zf) + (fits ? 4 : -4), FY(0) - 12, C.T, 13, fits ? 'left' : 'right');
    }
    tag(ctx, `W = ${fN(W)} N`, DX(0) + 8, FY(W) - 13, C.W, 'left');
    // 曲線名稱
    const dl = 0.04 * dMax;
    const sT = hangState(S, sh, dl, zf), lab = (s, v, col, dy) => tag(ctx, s, DX(dl) + 6, FY(v) + dy, col, 'left');
    lab('彈簧秤讀數 T', sT.T, C.T, 18);
    lab('浮力 B', sT.B, C.B, -16);
    if (!S.release) {
      const st = R.st;
      for (const [v, col] of [[st.T, C.T], [st.B, C.B]]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(DX(Math.min(R.d, dMax)), FY(v), 5, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      api.strokeSegment(ctx, { x: DX(R.d), y: FY(0) }, { x: DX(R.d), y: FY(fMax) }, C.ink, 1, null, 0.5);
    }
  }

  function readState(api) {
    return {
      shape: api.$('buoyancy-shape').value, rhoO: api.number('buoyancy-rho'), V: api.number('buoyancy-vol'),
      rhoL: api.number('buoyancy-rhol'), depthF: api.number('buoyancy-depth'),
      release: api.$('buoyancy-release').checked, auto: api.$('buoyancy-auto').checked, forces: api.$('buoyancy-forces').checked
    };
  }
  function liquidName(r) {
    if (Math.abs(r - 1) < 0.006) return '清水';
    if (Math.abs(r - 1.025) < 0.006) return '海水';
    if (r > 1.06) return '鹽水';
    if (Math.abs(r - 0.79) < 0.01) return '酒精';
    return '';
  }

  let lastApiTime = 0, autoStart = 0;

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>浮力與阿基米德原理</h2>
  <p class="module-copy">把吊在彈簧秤下的物體慢慢放入裝滿液體的溢水杯：彈簧秤讀數變小，減少的量就是浮力 <span data-latex="B=\rho_L V_{浸}\,g"></span>，恰好等於溢出液體的重量。物體密度小於液體時，會浮在液面，浸入比例 <span data-latex="\dfrac{V_{浸}}{V}=\dfrac{\rho_o}{\rho_L}"></span>。</p></div>
  <div class="legend" aria-label="浮力圖例">
    <span class="red"><i class="dot"></i>重量 W</span>
    <span><i class="dot" style="background:#0d9488"></i>浮力 B</span>
    <span><i class="dot" style="background:#334155"></i>彈簧秤讀數（張力 T）</span>
    <span class="blue"><i class="dot"></i>溢出液體</span>
    <span class="purple"><i class="dot"></i>杯底支撐力 N</span>
    <span><i class="dot" style="background:#93c5fd"></i>液體</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="buoyancy-b1">重量<small></small></div>
  <div class="badge" id="buoyancy-b2">浮力<small></small></div>
  <div class="badge" id="buoyancy-b3">彈簧秤<small></small></div>
  <div class="badge" id="buoyancy-b4">溢出液體<small></small></div>
</div>
<div class="plot-wrap"><canvas id="buoyancy-canvas" role="img" aria-label="彈簧秤吊著物體放入溢水杯，溢出的液體流進電子秤上的量杯；旁邊是讀數比較長條與讀數對深度的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="buoyancy-depth">下降深度 d：<span id="buoyancy-depth-out"></span></label>
    <input id="buoyancy-depth" type="range" min="0" max="1.3" step="0.01" value="0.6"></div>
  <div class="control"><label for="buoyancy-rho">物體密度 ρo：<span id="buoyancy-rho-out">7.87 g/cm³</span></label>
    <input id="buoyancy-rho" type="range" min="0.1" max="8" step="0.005" value="7.87"></div>
  <div class="control"><label for="buoyancy-vol">物體體積 V：<span id="buoyancy-vol-out">100 cm³</span></label>
    <input id="buoyancy-vol" type="range" min="20" max="500" step="5" value="100"></div>
  <div class="control"><label for="buoyancy-rhol">液體密度 ρL：<span id="buoyancy-rhol-out">1.000 g/cm³</span></label>
    <input id="buoyancy-rhol" type="range" min="0.7" max="1.3" step="0.005" value="1"></div>
  <div class="control"><label for="buoyancy-shape">物體形狀</label>
    <select id="buoyancy-shape"><option value="cube" selected>正立方體</option><option value="egg">蛋形（旋轉橢球）</option></select></div>
  <div class="control"><label for="buoyancy-speed">自動下降速度：<span id="buoyancy-speed-out">1.00x</span></label>
    <input id="buoyancy-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="buoyancy-p-iron">鐵塊入水</button>
  <button type="button" class="preset" id="buoyancy-p-wood">木塊浮起</button>
  <button type="button" class="preset" id="buoyancy-p-egg0">雞蛋在清水（沉）</button>
  <button type="button" class="preset" id="buoyancy-p-egg1">鹽水中的雞蛋（浮）</button>
  <button type="button" class="preset" id="buoyancy-p-ice">冰山（海水）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="buoyancy-auto">自動慢慢放下</label>
  <label class="check"><input type="checkbox" id="buoyancy-release">剪斷細線（放手）</label>
  <label class="check"><input type="checkbox" id="buoyancy-forces" checked>顯示物體受力</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>按「鐵塊入水」並勾「自動慢慢放下」：鐵塊一碰到水，彈簧秤讀數開始下降，量杯接到溢出的水，電子秤讀數同步增加，兩者加起來永遠等於空氣中的重量 W。完全浸入後再往下放，讀數不再變（右圖的水平段）：浮力只跟排開的體積有關，跟深度無關。換「木塊浮起」：放到一半彈簧秤就歸零、細線鬆掉，木塊自己浮著。</p>
  <p><strong>強調：</strong>浮力 = 排開液體的重量 <span data-latex="\rho_LV_{浸}g"></span>，用的是液體密度，不是物體密度。浮體 <span data-latex="\rho_LV_{浸}g=\rho_oVg"></span>，所以浸入比例 = <span data-latex="\rho_o/\rho_L"></span>：冰（0.917）在海水（1.025）中約 89% 在水面下，「冰山一角」。雞蛋（約 1.06）在清水中沉、在鹽水（1.10）中浮：浮沉看的是密度比較。</p>
</section>
<style>#buoyancy-canvas{height:min(70vh,600px);min-height:520px}
@media (max-width:760px){#buoyancy-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      // [形狀, ρo, V, ρL, 深度, 剪斷]
      const presets = {
        'buoyancy-p-iron': ['cube', 7.87, 100, 1.0, 0.6, false],
        'buoyancy-p-wood': ['cube', 0.6, 200, 1.0, 1.0, false],
        'buoyancy-p-egg0': ['egg', 1.06, 55, 1.0, 1.2, true],
        'buoyancy-p-egg1': ['egg', 1.06, 55, 1.1, 1.2, true],
        'buoyancy-p-ice': ['cube', 0.917, 400, 1.025, 1.2, true]
      };
      const mark = id => document.querySelectorAll('#panel-buoyancy .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, p] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          api.$('buoyancy-shape').value = p[0];
          api.$('buoyancy-rho').value = String(p[1]);
          api.$('buoyancy-vol').value = String(p[2]);
          api.$('buoyancy-rhol').value = String(p[3]);
          api.$('buoyancy-depth').value = String(p[4]);
          api.$('buoyancy-release').checked = p[5];
          api.$('buoyancy-auto').checked = false;
          mark(id); api.redraw();
        });
      }
      for (const k of ['buoyancy-shape', 'buoyancy-rho', 'buoyancy-vol', 'buoyancy-rhol']) {
        api.$(k).addEventListener('input', () => mark(null));
        api.$(k).addEventListener('change', () => mark(null));
      }
      api.$('buoyancy-auto').addEventListener('change', () => {
        if (api.$('buoyancy-auto').checked) { autoStart = api.time; api.$('buoyancy-release').checked = false; }
      });
      api.$('buoyancy-depth').addEventListener('input', () => { api.$('buoyancy-auto').checked = false; });
    },

    playback(api) { return api.number('buoyancy-speed'); },

    reset() { autoStart = 0; lastApiTime = 0; },

    draw(api) {
      const now = api.time;
      if (now < lastApiTime) autoStart = now;
      lastApiTime = now;
      if (api.$('buoyancy-auto').checked) {
        const u = (now - autoStart) % (AUTO_T + AUTO_HOLD);
        api.$('buoyancy-depth').value = String(Math.min(DMAX, DMAX * u / AUTO_T));
      }
      const S = readState(api);
      const R = solve(S);
      const st = R.st;
      if (st.Vs > flow.vout + 1e-6) flow.at = performance.now();
      flow.vout = st.Vs;

      api.setText('buoyancy-depth-out', `${(R.d).toFixed(1)} cm（物體高 ${R.sh.H.toFixed(1)} cm）`);
      api.setText('buoyancy-rho-out', `${S.rhoO.toFixed(3)} g/cm³`);
      api.setText('buoyancy-vol-out', `${S.V} cm³`);
      const ln = liquidName(S.rhoL);
      api.setText('buoyancy-rhol-out', `${S.rhoL.toFixed(3)} g/cm³${ln ? `（${ln}）` : ''}`);
      api.setText('buoyancy-speed-out', `${api.number('buoyancy-speed').toFixed(2)}x`);

      const m = S.rhoO * S.V;
      api.$('buoyancy-b1').innerHTML = `重量 W = ${fN(st.W)} N<small>${api.math('W=\\rho_oVg')}：m = ${m.toFixed(m < 100 ? 1 : 0)} g（空氣中的讀數）</small>`;
      api.$('buoyancy-b2').innerHTML = `浮力 B = ${fN(st.B)} N<small>${api.math('B=\\rho_LV_{浸}g')}，V浸 = ${st.Vs.toFixed(st.Vs < 100 ? 1 : 0)} cm³</small>`;
      let b3;
      if (st.mode === 'hang') b3 = st.slack ? `彈簧秤 0 N<small>浮力已等於重量，細線鬆弛（${api.math('\\rho_o<\\rho_L')}）</small>` : `彈簧秤 T = ${fN(st.T)} N<small>${api.math('T=W-B')}，減少的 ${fN(st.B)} N 就是浮力</small>`;
      else if (st.mode === 'float') b3 = `浮體：B = W<small>浸入比例 ${api.math('\\rho_o/\\rho_L')} = ${(S.rhoO / S.rhoL * 100).toFixed(1)}%，露出 ${(100 - S.rhoO / S.rhoL * 100).toFixed(1)}%</small>`;
      else b3 = `沉底：N = ${fN(st.N)} N<small>${api.math('\\rho_o\\ge\\rho_L')}：W > B，杯底支撐 N = W − B</small>`;
      api.$('buoyancy-b3').innerHTML = b3;
      const outW = S.rhoL * st.Vs * G / 1000;
      api.$('buoyancy-b4').innerHTML = `溢出液重 = ${fN(outW)} N<small>= 浮力 B（阿基米德原理）；溢出 ${st.Vs.toFixed(st.Vs < 100 ? 1 : 0)} cm³</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('buoyancy-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, bars, graph;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 380 };
        bars = { x: 6, y: 394, w: w - 12, h: 170 };
        graph = { x: 6, y: 572, w: w - 12, h: h - 572 - 54 };
      } else {
        const gw = Math.max(380, Math.min(460, w * 0.38));
        scene = { x: 8, y: 8, w: w - gw - 28, h: h - 16 };
        bars = { x: w - gw - 10, y: 8, w: gw, h: 186 };
        graph = { x: w - gw - 10, y: 204, w: gw, h: h - 212 };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, S, R, scene, compact);
      ctx.restore();
      drawBars(ctx, S, R, bars, compact);
      drawGraph(api, ctx, S, R, graph, compact);
    }
  };
})();
