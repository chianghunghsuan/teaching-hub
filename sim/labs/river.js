// 相對運動：渡河（以及飛機遇側風）。
// 河寬 L，河水對地速度 w（向右＝下游），船對水速度 u，船頭與「上游河岸方向」的夾角 θ（90° 為正對對岸）。
//   船對地速度 v⃗ = v⃗(船對水) + v⃗(水對地)：v_x = w − u cosθ（下游為正），v_y = u sinθ（垂直河岸）。
//   渡河時間只由垂直河岸分量決定：t = L/(u sinθ)，θ = 90° 時最短 t = L/u。
//   漂移（沿河岸方向的位移）x = (w − u cosθ)·t = L(w − u cosθ)/(u sinθ)。
//   u > w：船頭偏向上游 cosθ = w/u，則 v_x = 0，正好到正對岸（最短路徑 L），t = L/√(u² − w²)。
//   u < w：無法到正對岸。對 θ 微分令 dx/dθ = 0 得 cosθ = u/w（偏向上游），此時 v⃗ ⊥ u⃗（對地速度與船頭方向垂直），
//     最小漂移 x_min = L√(w² − u²)/u。圖解：以 w⃗ 的終點為圓心、u 為半徑畫圓，從起點作圓的切線即為 v⃗。
//   u = w：船頭越接近正上游，漂移 L·tan(θ/2) 越小，但時間趨於無限。
// 假設：水流速度在整條河中均勻（實際河中央流速較快）；船對水速率固定、瞬間轉好方向。
// 飛機模式：同一組向量，L 為兩地距離（km），u、w 為空速與側風（km/h，滑桿值 × 100）。
(() => {
  const ID = 'river';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { u: '#2563eb', w: '#0891b2', v: '#15803d', drift: '#334155', time: '#b45309', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', water: '#dbeafe', bank: '#e7e5d8', bankLine: '#a8a29e' };
  const DISP = 5;        // 一次渡河在畫面上播放約 5 s
  const HOLD = 1.5;
  const DEG = Math.PI / 180;

  let state = { key: '', tStart: 0 };
  let lastNow = 0;

  function params(api) {
    const P = { plane: api.$('river-mode').value === 'plane', L: api.number('river-L'), w: api.number('river-w'), u: api.number('river-u'), th: api.number('river-th') };
    const k = P.plane ? 100 : 1;                // 飛機模式：速度 ×100（km/h）
    P.U = P.u * k; P.Wd = P.w * k;              // 顯示用的速度
    const t = P.th * DEG;
    P.vx = P.Wd - P.U * Math.cos(t);
    P.vy = P.U * Math.sin(t);
    P.v = Math.hypot(P.vx, P.vy);
    P.tc = P.L / P.vy;                         // 渡河時間（s 或 h）
    P.x = P.vx * P.tc;                         // 漂移（m 或 km）
    P.tMin = P.L / P.U;
    P.thShort = P.U > P.Wd ? Math.acos(P.Wd / P.U) / DEG : null;
    P.thMinDrift = P.U < P.Wd ? Math.acos(P.U / P.Wd) / DEG : null;
    P.xMin = P.U < P.Wd ? P.L * Math.sqrt(P.Wd * P.Wd - P.U * P.U) / P.U : 0;
    P.lenU = P.plane ? 'km' : 'm';
    P.spU = P.plane ? 'km/h' : 'm/s';
    P.key = [P.plane, P.L, P.w, P.u, P.th].join('|');
    return P;
  }
  const fmtT = (P, t) => P.plane ? `${(t * 60).toFixed(t * 60 < 100 ? 1 : 0)} min` : `${t.toFixed(t < 100 ? 1 : 0)} s`;
  const fmtX = (P, x) => `${Math.abs(x).toFixed(Math.abs(x) < 10 ? 1 : 0)} ${P.lenU}`;
  const fmtV = (P, v) => `${v.toFixed(P.plane ? 0 : 2)} ${P.spU}`;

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
  function rightAngle(ctx, o, d1, d2, size, color) {   // d1、d2 為單位向量
    ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(o.x + d1.x * size, o.y + d1.y * size);
    ctx.lineTo(o.x + (d1.x + d2.x) * size, o.y + (d1.y + d2.y) * size);
    ctx.lineTo(o.x + d2.x * size, o.y + d2.y * size);
    ctx.stroke();
  }
  function vecLabel(ctx, a, b, label, color, away, off = 16) {   // 標在向量中點的法線方向，遠離 away 點（三角形重心）
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    if ((mx - away.x) * nx + (my - away.y) * ny < 0) { nx = -nx; ny = -ny; }
    ctx.font = `bold 13px ${FONT}`;
    const half = ctx.measureText(label).width / 2 + 4;
    tag(ctx, label, mx + nx * (off + Math.abs(nx) * half * 0.9), my + ny * off, color);
  }

  // 船（或飛機），中心 (x, y)，朝向 ang（螢幕座標弧度）
  function drawCraft(ctx, x, y, ang, plane, s) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
    if (plane) {
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 3.6, 0, 0, 2 * Math.PI); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-6, -19); ctx.lineTo(-11, -19); ctx.lineTo(-5, 0); ctx.lineTo(-11, 19); ctx.lineTo(-6, 19); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.lineTo(-19, -8); ctx.lineTo(-21, -8); ctx.lineTo(-19, 0); ctx.lineTo(-21, 8); ctx.lineTo(-19, 8); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(18, 0); ctx.quadraticCurveTo(8, -8, -14, -7); ctx.lineTo(-14, 7); ctx.quadraticCurveTo(8, 8, 18, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.fillRect(-9, -3.5, 10, 7);
    }
    ctx.restore();
  }

  // ---------- 河（俯視）----------
  function drawRiver(api, ctx, P, tPhys, td, r, compact) {
    const bankH = compact ? 34 : 44;
    const marg = compact ? 12 : 24;
    const maxRiverH = r.h - 2 * bankH - 20;
    let s = maxRiverH / P.L;
    const availW = r.w - 2 * marg - 60;
    if (Math.abs(P.x) * s > availW) s = Math.max(availW / Math.abs(P.x), 0.3 * maxRiverH / P.L);
    const riverH = P.L * s;
    const yTop = r.y + (r.h - riverH) / 2, yBot = yTop + riverH;
    // 起點：路徑盡量置中
    let xA = r.x + r.w / 2 - P.x * s / 2;
    xA = Math.max(r.x + marg + 30, Math.min(r.x + r.w - marg - 30, xA));
    const G2S = (gx, gy) => ({ x: xA + gx * s, y: yBot - gy * s });

    // 地面／水
    if (P.plane) {
      ctx.fillStyle = '#f7f7f2'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = '#e7e5d8'; ctx.lineWidth = 1;
      for (let gx = r.x + 20; gx < r.x + r.w; gx += 40) { ctx.beginPath(); ctx.moveTo(gx, r.y); ctx.lineTo(gx, r.y + r.h); ctx.stroke(); }
      for (let gy = r.y + 20; gy < r.y + r.h; gy += 40) { ctx.beginPath(); ctx.moveTo(r.x, gy); ctx.lineTo(r.x + r.w, gy); ctx.stroke(); }
      for (const yy of [yTop, yBot]) api.strokeSegment(ctx, { x: r.x, y: yy }, { x: r.x + r.w, y: yy }, '#78716c', 1.4, [8, 5]);
      text(ctx, '目的地所在的東西線', r.x + 8, yTop - 12, '#57534e', 13, 'left', 'middle', 'bold ');
      text(ctx, '出發地所在的東西線', r.x + 8, yBot + 14, '#57534e', 13, 'left', 'middle', 'bold ');
    } else {
      ctx.fillStyle = C.bank; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = C.water; ctx.fillRect(r.x, yTop, r.w, riverH);
      ctx.strokeStyle = C.bankLine; ctx.lineWidth = 2;
      for (const yy of [yTop, yBot]) { ctx.beginPath(); ctx.moveTo(r.x, yy); ctx.lineTo(r.x + r.w, yy); ctx.stroke(); }
      text(ctx, '對岸', r.x + 8, yTop - 13, '#57534e', 13, 'left', 'middle', 'bold ');
      text(ctx, '出發岸', r.x + 8, yBot + 14, '#57534e', 13, 'left', 'middle', 'bold ');
    }
    // 水流（或風）的流線：以 w 隨時間往右移
    const kT = P.tc / DISP;                   // 實際時間 / 畫面秒
    const flowPx = P.Wd * s * kT;             // 每畫面秒移動的 px
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, P.plane ? r.y : yTop, r.w, P.plane ? r.h : riverH); ctx.clip();
    ctx.strokeStyle = P.plane ? 'rgba(8,145,178,.35)' : 'rgba(8,145,178,.45)'; ctx.lineWidth = 1.6;
    const rows = Math.max(3, Math.round((P.plane ? r.h : riverH) / 34));
    for (let i = 0; i < rows; i += 1) {
      const yy = (P.plane ? r.y : yTop) + ((P.plane ? r.h : riverH) * (i + 0.5)) / rows;
      const shift = api.positiveModulo(flowPx * td + i * 53, 120);
      for (let xx = r.x - 120 + shift; xx < r.x + r.w; xx += 120) {
        ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 34, yy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(xx + 34, yy); ctx.lineTo(xx + 28, yy - 3); ctx.lineTo(xx + 28, yy + 3); ctx.closePath(); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
      }
    }
    ctx.restore();
    const flowLab = P.plane ? `側風 w = ${fmtV(P, P.Wd)} →` : `水流 w = ${fmtV(P, P.Wd)} →`;
    if (compact) tag(ctx, flowLab, r.x + r.w - 10, r.y + 52, C.w, 'right');
    else tag(ctx, flowLab, r.x + r.w - 44, r.y + 16, C.w, 'right');

    // A、B 點與預定路徑
    const A = G2S(0, 0), B = G2S(0, P.L), E = G2S(P.x, P.L);
    api.strokeSegment(ctx, A, B, '#94a3b8', 1.2, [4, 4]);
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(A.x, A.y, 4, 0, 2 * Math.PI); ctx.fill();
    text(ctx, P.plane ? 'A（出發）' : 'A', A.x + 8, A.y + 13, C.ink, 13, 'left', 'middle', 'bold ');
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(B.x, B.y, 5, 0, 2 * Math.PI); ctx.stroke();
    const bLeft = B.x > r.x + r.w - 150 || Math.abs(P.x * s) < 40;
    text(ctx, P.plane ? 'B（目的地，正北）' : 'B（正對岸）', B.x + (bLeft ? -8 : 8), B.y + 15, C.ink, 13, bLeft ? 'right' : 'left', 'middle', 'bold ');
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    api.strokeSegment(ctx, A, E, C.v, 1.6, [6, 5], 0.55);
    const f = Math.min(1, tPhys / P.tc);
    const Pt = G2S(P.vx * tPhys, P.vy * tPhys);
    api.strokeSegment(ctx, A, Pt, C.v, 3);
    // 落點與漂移
    if (E.x > r.x && E.x < r.x + r.w) {
      ctx.fillStyle = C.v; ctx.beginPath(); ctx.arc(E.x, E.y, 5, 0, 2 * Math.PI); ctx.fill();
      if (Math.abs(E.x - B.x) > 12) {
        const yy = yTop - (P.plane ? 30 : 24);
        api.drawArrow(ctx, B.x, yy, E.x, yy, C.drift, 0.9);
        tag(ctx, `漂移 ${fmtX(P, P.x)}${P.x > 0 ? (P.plane ? '（偏東）' : '（下游）') : (P.plane ? '（偏西）' : '（上游）')}`, (B.x + E.x) / 2, Math.max(yy - 15, r.y + 16), C.drift);
      } else if (f >= 1) tag(ctx, '正好到達正對岸！', B.x, yTop - (P.plane ? 34 : 26), C.v);
    } else {
      const right = E.x >= r.x + r.w;
      tag(ctx, `落點在畫面外：漂移 ${fmtX(P, P.x)} ${right ? '→' : '←'}`, right ? r.x + r.w - 12 : r.x + 12, yTop - 24, C.drift, right ? 'right' : 'left');
    }
    ctx.restore();

    // 船與速度向量
    const th = P.th * DEG;
    const ang = Math.atan2(-Math.sin(th), -Math.cos(th));      // 船頭方向（螢幕）
    drawCraft(ctx, Pt.x, Pt.y, ang, P.plane, compact ? 0.9 : 1.15);
    if (f >= 1) { api.drawSceneLabel(ctx, r.x + 6, r.y + 6, `t = ${fmtT(P, P.tc)}（到岸）`); return; }
    const vmax = Math.max(P.U, P.Wd, P.v, 1e-9);
    const ks = (compact ? 56 : 80) / vmax;
    const O = { x: Pt.x, y: Pt.y };
    const Ue = { x: O.x - P.U * Math.cos(th) * ks, y: O.y - P.U * Math.sin(th) * ks };
    const We = { x: Ue.x + P.Wd * ks, y: Ue.y };
    if (P.Wd > 0.01) api.drawArrow(ctx, Ue.x, Ue.y, We.x, We.y, C.w, 1);
    api.drawArrow(ctx, O.x, O.y, Ue.x, Ue.y, C.u, 1.1);
    api.drawArrow(ctx, O.x, O.y, We.x, We.y, C.v, 1.2);
    text(ctx, 'u', Ue.x + (Ue.x < O.x ? -10 : 8), Ue.y - 6, C.u, 14, 'center', 'middle', 'bold ');
    text(ctx, 'v', We.x + 10, We.y + 4, C.v, 14, 'center', 'middle', 'bold ');
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, `t = ${fmtT(P, Math.min(tPhys, P.tc))}`);
  }

  // ---------- 向量三角形（圖解）----------
  function drawTriangle(api, ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, compact ? '速度向量圖（v = u + w）' : P.plane ? '速度向量圖：對地 v ＝ 空速 u ＋ 風速 w（向量和）' : '速度向量圖：船對地 v ＝ 船對水 u ＋ 水對地 w（向量和）', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const th = P.th * DEG;
    // 版面：w⃗ 由 O 向右，再接 u⃗；圓心在 w⃗ 末端、半徑 u
    const minX = Math.min(0, P.Wd - P.U), maxX = Math.max(P.Wd + P.U, P.Wd, 0);
    const maxY = P.U;
    const k = Math.min((r.w - 60) / (maxX - minX || 1), (r.h - 70) / (maxY * 1.15 || 1));
    const ox = r.x + 30 + (-minX) * k + ((r.w - 60) - (maxX - minX) * k) / 2;
    const oy = r.y + r.h - 26;
    const S2 = (x, y) => ({ x: ox + x * k, y: oy - y * k });
    const O = S2(0, 0), Wt = S2(P.Wd, 0), Pp = S2(P.vx, P.vy);
    // 可能的 u⃗ 終點：圓（只畫上半圓：船要往對岸）
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(37,99,235,.45)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(Wt.x, Wt.y, P.U * k, Math.PI, 2 * Math.PI); ctx.stroke(); ctx.restore();
    api.strokeSegment(ctx, { x: r.x + 10, y: oy }, { x: r.x + r.w - 10, y: oy }, '#cbd5e1', 1);
    if (P.Wd > 0.01) api.drawArrow(ctx, O.x, O.y, Wt.x, Wt.y, C.w, 1.1);
    api.drawArrow(ctx, Wt.x, Wt.y, Pp.x, Pp.y, C.u, 1.1);
    api.drawArrow(ctx, O.x, O.y, Pp.x, Pp.y, C.v, 1.3);
    if (P.Wd > 0.01) tag(ctx, `w = ${fmtV(P, P.Wd)}`, (O.x + Wt.x) / 2, oy + 13, C.w);
    const cen = { x: (O.x + Wt.x + Pp.x) / 3, y: (O.y + Wt.y + Pp.y) / 3 };
    if (P.Wd > 0.01) { vecLabel(ctx, Wt, Pp, `u = ${fmtV(P, P.U)}`, C.u, cen); vecLabel(ctx, O, Pp, `v = ${fmtV(P, P.v)}`, C.v, cen); }
    else vecLabel(ctx, O, Pp, `v = u = ${fmtV(P, P.v)}`, C.v, { x: cen.x + 40, y: cen.y });
    // θ：u⃗ 與上游方向（−x）的夾角，畫在 w⃗ 末端
    const ra = Math.min(28, P.U * k * 0.4);
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(Wt.x, Wt.y, ra, Math.PI, Math.PI + th); ctx.stroke();
    api.strokeSegment(ctx, Wt, { x: Wt.x - ra - 14, y: Wt.y }, C.axis, 1, [2, 3]);
    text(ctx, 'θ', Wt.x + (ra + 10) * Math.cos(Math.PI + th / 2), Wt.y + (ra + 10) * Math.sin(Math.PI + th / 2), C.axis, 14, 'center', 'middle', 'bold ');
    // 直角記號
    const unit = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L }; };
    if (Math.abs(P.vx) < 1e-3 * Math.max(P.U, 1)) rightAngle(ctx, O, unit(O, Pp), { x: 1, y: 0 }, 10, C.ink);
    const dot = (P.vx * -P.U * Math.cos(th) + P.vy * P.U * Math.sin(th));
    if (P.U < P.Wd && Math.abs(dot) < 1e-3 * P.U * P.v) rightAngle(ctx, Pp, unit(Pp, O), unit(Pp, Wt), 10, C.ink);
    // 提示
    const hint = P.U > P.Wd ? (compact ? '虛線圓與起點正上方相交：可到正對岸' : '虛線圓（u 的所有方向）與起點正上方相交：可到正對岸')
      : P.U < P.Wd ? (compact ? 'v 與圓相切時漂移最小（v ⊥ u）' : '圓不包含起點：v 與圓相切時漂移最小（v ⊥ u）') : 'u = w：圓恰好通過起點';
    text(ctx, hint, r.x + 8, r.y + 36, C.axis, 13, 'left');
  }

  // ---------- 漂移、時間對 θ ----------
  function drawCurve(api, ctx, P, r, which, compact) {
    panel(ctx, r);
    const pad = { l: compact ? 46 : 52, r: 14, t: 30, b: 26 };
    const f = th => which === 'x' ? P.L * (P.Wd - P.U * Math.cos(th * DEG)) / (P.U * Math.sin(th * DEG)) : P.L / (P.U * Math.sin(th * DEG)) * (P.plane ? 60 : 1);
    let y0, y1;
    if (which === 'x') {
      const vals = []; for (let th = 25; th <= 155; th += 5) vals.push(f(th));
      y0 = Math.min(0, ...vals); y1 = Math.max(0, ...vals);
      const pd = (y1 - y0) * 0.1 || 1; y0 -= pd; y1 += pd;
    } else { y0 = 0; y1 = f(90) * 4; }
    const X = th => r.x + pad.l + (r.w - pad.l - pad.r) * (th - 5) / 170;
    const Y = y => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * (y - y0) / (y1 - y0);
    const col = which === 'x' ? C.drift : C.time;
    text(ctx, which === 'x' ? `漂移 x（${P.lenU}，${P.plane ? '偏東' : '下游'}為正）對 θ` : `渡河時間 t（${P.plane ? 'min' : 's'}）對 θ`, r.x + 8, r.y + 15, col, 13, 'left', 'middle', 'bold ');
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let th = 30; th <= 150; th += 30) {
      ctx.beginPath(); ctx.moveTo(X(th), Y(y0)); ctx.lineTo(X(th), Y(y1)); ctx.stroke();
      text(ctx, `${th}°`, X(th), r.y + r.h - 12, C.axis, 12, 'center');
    }
    const ys = niceStep(y1 - y0, 4);
    for (let y = Math.ceil(y0 / ys) * ys; y <= y1 + 1e-9; y += ys) {
      ctx.strokeStyle = Math.abs(y) < 1e-9 ? '#94a3b8' : C.grid;
      ctx.beginPath(); ctx.moveTo(X(5), Y(y)); ctx.lineTo(X(175), Y(y)); ctx.stroke();
      text(ctx, `${y < -1e-9 ? '−' : ''}${+Math.abs(y).toPrecision(3)}`, X(5) - 5, Y(y), C.axis, 12, 'right');
    }
    text(ctx, 'θ', r.x + r.w - 8, r.y + r.h - 12, C.axis, 12, 'right');
    ctx.save(); ctx.beginPath(); ctx.rect(X(5), Y(y1), X(175) - X(5), Y(y0) - Y(y1)); ctx.clip();
    ctx.strokeStyle = col; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let th = 5; th <= 175; th += 0.5) { const yy = Y(f(th)); if (th === 5) ctx.moveTo(X(th), yy); else ctx.lineTo(X(th), yy); }
    ctx.stroke();
    // 特殊角
    const mark = (th, lab) => {
      api.strokeSegment(ctx, { x: X(th), y: Y(y0) }, { x: X(th), y: Y(y1) }, C.v, 1.2, [4, 3], 0.8);
      tag(ctx, lab, X(th) + (th > 120 ? -6 : 6), Y(y1) + 12, C.v, th > 120 ? 'right' : 'left');
    };
    if (which === 't') mark(90, '最短時間 90°');
    else if (P.thShort !== null) mark(P.thShort, `到正對岸 ${P.thShort.toFixed(1)}°`);
    else if (P.thMinDrift !== null) mark(P.thMinDrift, `漂移最小 ${P.thMinDrift.toFixed(1)}°`);
    ctx.restore();
    const yv = f(P.th);
    const inside = yv >= y0 && yv <= y1;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(P.th), inside ? Y(yv) : (yv > y1 ? Y(y1) + 4 : Y(y0) - 4), 5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function syncLabels(api) {
    const plane = api.$('river-mode').value === 'plane';
    api.$('river-L-lab').textContent = plane ? '兩地距離 L：' : '河寬 L：';
    api.$('river-w-lab').textContent = plane ? '側風速率 w：' : '水流速率 w：';
    api.$('river-u-lab').textContent = plane ? '飛機空速 u：' : '船對水速率 u：';
    api.$('river-th-lab').textContent = plane ? '機頭與逆風方向（正西）夾角 θ：' : '船頭與上游方向夾角 θ：';
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>相對運動：渡河</h2>
  <p class="module-copy">船對地的速度等於船對水的速度加上水對地的速度：<span data-latex="\vec v_{\text{船地}}=\vec v_{\text{船水}}+\vec v_{\text{水地}}"></span>。渡河時間只看垂直河岸的分量 <span data-latex="t=\dfrac{L}{u\sin\theta}"></span>，沿河岸的分量 <span data-latex="w-u\cos\theta"></span> 決定被沖走多遠。</p></div>
  <div class="legend" aria-label="渡河圖例">
    <span class="blue"><i class="dot"></i>船對水速度 u（船頭方向）</span>
    <span style="color:#0891b2"><i class="dot" style="background:#0891b2"></i>水對地速度 w</span>
    <span class="green"><i class="dot"></i>船對地速度 v、實際路徑</span>
    <span><i class="dot" style="background:#334155"></i>漂移距離</span>
    <span style="color:#b45309"><i class="dot" style="background:#b45309"></i>渡河時間</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="river-b1">對地速度<small></small></div>
  <div class="badge" id="river-b2">渡河時間<small></small></div>
  <div class="badge" id="river-b3">漂移<small></small></div>
  <div class="badge" id="river-b4">策略<small></small></div>
</div>
<div class="plot-wrap"><canvas id="river-canvas" role="img" aria-label="俯視的河流：船頭方向、水流與船對地速度的向量，船的實際路徑與漂移；右側是速度向量三角形，以及漂移距離和渡河時間對船頭角度的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="river-mode">情境：</label>
    <select id="river-mode"><option value="boat" selected>小船渡河</option><option value="plane">飛機遇側風</option></select></div>
  <div class="control"><label for="river-L"><span id="river-L-lab">河寬 L：</span><span id="river-L-out">100 m</span></label>
    <input id="river-L" type="range" min="20" max="300" step="5" value="100"></div>
  <div class="control"><label for="river-w"><span id="river-w-lab">水流速率 w：</span><span id="river-w-out">1.5 m/s</span></label>
    <input id="river-w" type="range" min="0" max="5" step="0.1" value="1.5"></div>
  <div class="control"><label for="river-u"><span id="river-u-lab">船對水速率 u：</span><span id="river-u-out">3.0 m/s</span></label>
    <input id="river-u" type="range" min="0.5" max="6" step="0.1" value="3"></div>
  <div class="control"><label for="river-th"><span id="river-th-lab">船頭與上游方向夾角 θ：</span><span id="river-th-out">90°</span></label>
    <input id="river-th" type="range" min="5" max="175" step="0.1" value="90"></div>
  <div class="control"><label for="river-speed">播放速度：<span id="river-speed-out">1.00x</span></label>
    <input id="river-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="river-p-time">最短時間</button>
  <button type="button" class="preset" id="river-p-path">最短路徑（u &gt; w）</button>
  <button type="button" class="preset" id="river-p-fast">水流比船快（u &lt; w）</button>
  <button type="button" class="preset" id="river-p-plane">飛機遇側風</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「最短時間」：船頭正對對岸，水流只把船往下游帶，不影響過河時間（兩個方向的運動彼此獨立）；把水流滑桿拉大，時間不變、漂移變大。再按「最短路徑」：船頭偏向上游，使 <span data-latex="u\cos\theta=w"></span>，對地速度剛好垂直河岸，船到正對岸，但花的時間較長 <span data-latex="t=L/\sqrt{u^2-w^2}"></span>。注意船頭方向（藍）和實際前進方向（綠）不同。</p>
  <p><strong>強調：</strong>水流比船快時到不了正對岸。看右上的向量圖：<span data-latex='\vec u'></span> 的終點只能落在以 <span data-latex='\vec w'></span> 末端為圓心、半徑 u 的圓上，<span data-latex='\vec v'></span> 與圓相切時與河岸的夾角最大、漂移最小，此時 <span data-latex="\vec v\perp\vec u"></span>，即 <span data-latex="\cos\theta=u/w"></span>（船頭偏上游），最小漂移 <span data-latex="L\sqrt{w^2-u^2}/u"></span>。飛機遇側風是同一組向量：要沿正北飛，機頭必須偏向迎風的一側。</p>
</section>
<style>#river-canvas{height:min(72vh,620px);min-height:520px}
@media (max-width:760px){#river-canvas{height:960px;min-height:920px}}</style>`,

    init(api) {
      const ids = ['river-mode', 'river-L', 'river-w', 'river-u', 'river-th'];
      const presets = {
        'river-p-time': ['boat', 100, 1.5, 3, 90],
        'river-p-path': ['boat', 100, 1.5, 3, Math.acos(1.5 / 3) / DEG],
        'river-p-fast': ['boat', 100, 3, 1.5, Math.acos(1.5 / 3) / DEG],
        'river-p-plane': ['plane', 200, 1.2, 5, Math.acos(1.2 / 5) / DEG]
      };
      const mark = id => document.querySelectorAll('#panel-river .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ids.forEach((k, i) => { api.$(k).value = String(typeof vals[i] === 'number' ? Math.round(vals[i] * 10) / 10 : vals[i]); });
          mark(id); syncLabels(api); state.key = ''; api.redraw();
        });
      }
      for (const id of ids) {
        api.$(id).addEventListener('input', () => { mark(null); syncLabels(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncLabels(api); });
      }
      syncLabels(api);
    },

    playback(api) { return api.number('river-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastNow = 0; },

    draw(api) {
      const P = params(api);
      const now = api.time;
      if (now < lastNow) state.key = '';
      lastNow = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const td = Math.min((now - state.tStart) % (DISP + HOLD), DISP);
      const tPhys = td / DISP * P.tc;

      api.setText('river-speed-out', `${api.number('river-speed').toFixed(2)}x`);
      api.setText('river-L-out', `${P.L.toFixed(0)} ${P.lenU}`);
      api.setText('river-w-out', fmtV(P, P.Wd).replace(/\.00 /, ' '));
      api.setText('river-u-out', fmtV(P, P.U).replace(/\.00 /, ' '));
      api.setText('river-th-out', `${P.th.toFixed(1)}°${Math.abs(P.th - 90) < 0.05 ? (P.plane ? '（正北）' : '（正對對岸）') : P.th < 90 ? (P.plane ? '（偏向迎風側）' : '（偏上游）') : (P.plane ? '（偏向下風側）' : '（偏下游）')}`);

      const dir = Math.atan2(P.vx, P.vy) / DEG;   // 與垂直河岸方向的夾角，正 = 偏下游
      const dTxt = Math.abs(dir) < 0.05 ? (P.plane ? '正北' : '垂直河岸') : `偏${dir > 0 ? (P.plane ? '東' : '下游') : (P.plane ? '西' : '上游')} ${Math.abs(dir).toFixed(1)}°`;
      api.$('river-b1').innerHTML = `對地 v = ${fmtV(P, P.v)}（${dTxt}）<small>${api.math('\\vec v=\\vec u+\\vec w')}：${P.plane ? "東西向" : "沿岸"} ${api.math('w-u\\cos\\theta')} = ${(Math.abs(P.vx) < 5e-3 * P.U ? 0 : P.vx).toFixed(P.plane ? 0 : 2)}，垂直 ${api.math('u\\sin\\theta')} = ${P.vy.toFixed(P.plane ? 0 : 2)}</small>`;
      api.$('river-b2').innerHTML = `t = ${fmtT(P, P.tc)}<small>${api.math('t=L/(u\\sin\\theta)')}；最短 ${api.math('L/u')} = ${fmtT(P, P.tMin)}（θ = 90°）</small>`;
      api.$('river-b3').innerHTML = `漂移 ${fmtX(P, P.x)}${Math.abs(P.x) < 0.05 ? (P.plane ? '（正好飛到 B）' : '（正對岸）') : P.x > 0 ? (P.plane ? '（偏東）' : '（下游）') : (P.plane ? '（偏西）' : '（上游）')}<small>${api.math('x=(w-u\\cos\\theta)\\,t')}；路徑長 ${fmtX(P, Math.hypot(P.x, P.L))}</small>`;
      const b4 = api.$('river-b4');
      if (P.thShort !== null) b4.innerHTML = `最短路徑：θ = ${P.thShort.toFixed(1)}°<small>${api.math('\\cos\\theta=w/u')}，${P.plane ? '沿正北直飛到 B' : '到正對岸'}，${api.math('t=L/\\sqrt{u^2-w^2}')} = ${fmtT(P, P.L / Math.sqrt(P.U * P.U - P.Wd * P.Wd))}</small>`;
      else if (P.thMinDrift !== null) b4.innerHTML = `最小漂移：θ = ${P.thMinDrift.toFixed(1)}°<small>u &lt; w 到不了正對岸；${api.math('\\cos\\theta=u/w')}（${api.math('\\vec v\\perp\\vec u')}），${api.math('x_{\\min}=L\\sqrt{w^2-u^2}/u')} = ${fmtX(P, P.xMin)}</small>`;
      else b4.innerHTML = `u = w：到不了正對岸<small>船頭越偏上游漂移 ${api.math('L\\tan(\\theta/2)')} 越小，但時間趨於無限</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('river-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, tri, g1, g2;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 330 };
        tri = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: 230 };
        const gy = tri.y + tri.h + 8, gh = (h - gy - 58) / 2;
        g1 = { x: 6, y: gy, w: w - 12, h: gh };
        g2 = { x: 6, y: gy + gh + 8, w: w - 12, h: gh };
      } else {
        const rw = Math.max(340, Math.min(430, w * 0.36));
        scene = { x: 8, y: 8, w: w - rw - 28, h: h - 16 };
        const rx = scene.x + scene.w + 12;
        const th = Math.round((h - 16) * 0.42), gh = (h - 16 - th - 20) / 2;
        tri = { x: rx, y: 8, w: rw, h: th };
        g1 = { x: rx, y: tri.y + th + 10, w: rw, h: gh };
        g2 = { x: rx, y: g1.y + gh + 10, w: rw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawRiver(api, ctx, P, tPhys, td, scene, compact);
      ctx.restore();
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(scene.x + 0.5, scene.y + 0.5, scene.w - 1, scene.h - 1);
      drawTriangle(api, ctx, P, tri, compact);
      drawCurve(api, ctx, P, g1, 'x', compact);
      drawCurve(api, ctx, P, g2, 't', compact);
    }
  };
})();
