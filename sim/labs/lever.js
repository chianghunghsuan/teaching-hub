// 力矩與槓桿平衡。g = 9.8 m/s²。
// 力矩 τ = rF sinθ = F × 力臂（力臂 d = 支點到力作用線的垂直距離）。
// 槓桿平衡模式：長 1 m 的均勻尺，支點位置 p 可調；尺的重量作用在中點（50 cm）；最多三個砝碼懸掛在 x₁、x₂、x₃。
//   每個重量對支點的力矩 τ = m g (x − p)，x > p 的在支點右邊 → 順時針；x < p → 逆時針。
//   Σ順時針 = Σ逆時針 時平衡（水平靜止）；否則以 α = τ淨 / I 從靜止開始轉動，
//   I = Σ m(x−p)² + M(L²/12 + (0.5 − p)²)（砝碼視為質點）。小角度內近似 τ 不變，φ = ½αt²，轉到 ±10° 被擋住。
//   （砝碼鉛直懸掛，傾斜 φ 時每個力臂都乘上 cosφ，所以水平時平衡在任何角度也平衡。）
// 斜向施力模式：門或扳手，力作用在距轉軸 r 處、與桿夾角 θ：τ = rF sinθ，力臂 d = r sinθ，只有垂直分量 F sinθ 產生力矩。
// 三類槓桿：第一類支點在中間、第二類抗力在中間、第三類施力在中間；平衡時 F施 × d施 = W × d抗，
//   機械利益 MA = W / F施 = d施 / d抗（> 1 省力費距離，< 1 費力省距離）。
(() => {
  const ID = 'lever';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', E: '#ea580c', arm: '#2563eb', cw: '#0d9488', ccw: '#7c3aed', a: '#7c3aed', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', beam: '#a16207', beamFill: '#fde68a' };
  const G = 9.8;
  const STOP = 10 * Math.PI / 180, HOLD = 1.6;
  const WCOL = ['#1d4ed8', '#334155', '#0f766e'];         // 三個砝碼的顏色（區分用）

  let anim = { key: '', tStart: 0 };
  let lastApiTime = 0;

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
    if (ctx.canvas.clientWidth < 700) x = SIM_KIT.fitX(ctx, s, x, align, 12, ctx.canvas.clientWidth - 12);   // 窄螢幕：留在框內
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, 13, align, 'middle', 'bold ');
  }
  function num(v, d = 2) { return `${v < -1e-9 ? '−' : ''}${Math.abs(v).toFixed(d)}`; }
  // 雙箭頭尺寸線
  function dim(api, ctx, x1, x2, y, color, label) {
    if (Math.abs(x2 - x1) < 2) return;
    api.drawArrow(ctx, (x1 + x2) / 2, y, x1, y, color, 0.8);
    api.drawArrow(ctx, (x1 + x2) / 2, y, x2, y, color, 0.8);
    if (label) labelBox(ctx, label, (x1 + x2) / 2, y, color);
  }
  // 圓弧箭頭表示轉動方向（dir = 1 順時針）
  function turnArrow(ctx, c, R, dir, color, span = 1.4) {
    const a0 = -Math.PI / 2 - span / 2, a1 = -Math.PI / 2 + span / 2;
    ctx.strokeStyle = color; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(c.x, c.y, R, a0, a1); ctx.stroke();
    const end = dir > 0 ? a1 : a0;
    const p = { x: c.x + R * Math.cos(end), y: c.y + R * Math.sin(end) };
    const t = dir > 0 ? { x: -Math.sin(end), y: Math.cos(end) } : { x: Math.sin(end), y: -Math.cos(end) };
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(p.x + t.x * 9, p.y + t.y * 9);
    ctx.lineTo(p.x - t.x * 3 + Math.cos(end) * 6, p.y - t.y * 3 + Math.sin(end) * 6);
    ctx.lineTo(p.x - t.x * 3 - Math.cos(end) * 6, p.y - t.y * 3 - Math.sin(end) * 6);
    ctx.closePath(); ctx.fill();
  }
  function fulcrum(ctx, x, y, size, color = '#475569') {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - size * 0.7, y + size); ctx.lineTo(x + size * 0.7, y + size); ctx.closePath(); ctx.fill();
  }

  // ======================= 槓桿平衡 =======================
  function balanceParams(api) {
    const P = { p: api.number('lever-p'), M: api.number('lever-M'), items: [] };
    for (let i = 1; i <= 3; i++) {
      const m = api.number(`lever-m${i}`), x = api.number(`lever-x${i}`);
      if (m > 1e-9) P.items.push({ i, m, x, r: (x - P.p) / 100, F: m * G, col: WCOL[i - 1], name: `m${'₁₂₃'[i - 1]}` });
    }
    P.beam = { m: P.M, x: 50, r: (50 - P.p) / 100, F: P.M * G };
    const all = [...P.items, ...(P.M > 1e-9 ? [{ ...P.beam, name: '尺重 M', col: C.beam }] : [])];
    P.all = all;
    P.cw = 0; P.ccw = 0;
    for (const it of all) { it.tau = it.F * it.r; if (it.tau > 0) P.cw += it.tau; else P.ccw -= it.tau; }
    P.net = P.cw - P.ccw;                      // 正 = 順時針
    P.bal = Math.abs(P.net) < 1e-6 + 1e-6 * (P.cw + P.ccw);
    let I = P.M * (1 / 12 + P.beam.r * P.beam.r);
    for (const it of P.items) I += it.m * it.r * it.r;
    P.I = Math.max(I, 1e-3);
    P.alpha = P.bal ? 0 : P.net / P.I;
    P.tStop = P.bal ? 0 : Math.sqrt(2 * STOP / Math.abs(P.alpha));
    P.key = ['b', P.p, P.M, ...P.items.map(it => `${it.m},${it.x}`)].join('|');
    return P;
  }

  function drawBalance(api, ctx, P, phi, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const mx = compact ? 22 : 46;
    const Lp = r.w - 2 * mx;
    const beamY = r.y + (compact ? 86 : Math.max(120, r.h * 0.27));
    const X0 = r.x + mx;                               // 尺左端（0 cm）
    const piv = { x: X0 + Lp * P.p / 100, y: beamY };
    const floorY = r.y + r.h - (compact ? 116 : 112);
    // 支架
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(r.x, floorY, r.w, 6);
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath(); ctx.moveTo(piv.x, piv.y + 7); ctx.lineTo(piv.x - 20, floorY); ctx.lineTo(piv.x + 20, floorY); ctx.closePath(); ctx.fill();
    // 尺（繞支點轉 phi，順時針為正）
    const bh = compact ? 12 : 14;
    const toScreen = xcm => ({ x: piv.x + (xcm - P.p) / 100 * Lp * Math.cos(phi), y: piv.y + (xcm - P.p) / 100 * Lp * Math.sin(phi) });
    ctx.save(); ctx.translate(piv.x, piv.y); ctx.rotate(phi);
    const left = -Lp * P.p / 100;
    ctx.fillStyle = C.beamFill; ctx.strokeStyle = C.beam; ctx.lineWidth = 1.5;
    ctx.fillRect(left, -bh / 2, Lp, bh); ctx.strokeRect(left, -bh / 2, Lp, bh);
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 1;
    for (let c = 0; c <= 100; c += 5) {
      const x = left + Lp * c / 100, big = c % 10 === 0;
      ctx.beginPath(); ctx.moveTo(x, -bh / 2); ctx.lineTo(x, -bh / 2 + (big ? bh * 0.6 : bh * 0.35)); ctx.stroke();
    }
    ctx.restore();
    // 刻度數字（每 10 或 20 cm）
    for (let c = 0; c <= 100; c += compact ? 20 : 10) { const p = toScreen(c); text(ctx, `${c}`, p.x, p.y - bh / 2 - 10, '#92400e', 12, 'center'); }
    ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(piv.x, piv.y, 4, 0, 2 * Math.PI); ctx.fill();
    // 尺重：畫在中點的箭頭
    const lineY = floorY - 18;
    const dims = [];
    if (P.M > 1e-9) {
      const c = toScreen(50);
      api.drawArrow(ctx, c.x, c.y, c.x, c.y + 26 + P.M * 10, C.W, 1.1);
      labelBox(ctx, compact ? 'Mg' : `Mg ${(P.M * G).toFixed(1)} N`, c.x + 6, c.y + 26 + P.M * 10 + 4, C.W, 'left');
      dims.push({ x: c.x, col: C.beam, lab: 'M', r: P.beam.r });
    }
    // 砝碼
    const kBox = compact ? 16 : 20;
    for (const it of P.items) {
      const a = toScreen(it.x);
      const s = kBox + (compact ? 10 : 14) * Math.sqrt(it.m);
      const hang = compact ? 26 : 34;
      api.strokeSegment(ctx, a, { x: a.x, y: a.y + hang }, '#475569', 1.3);
      ctx.fillStyle = it.col; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1;
      ctx.fillRect(a.x - s / 2, a.y + hang, s, s); ctx.strokeRect(a.x - s / 2, a.y + hang, s, s);
      text(ctx, it.name, a.x, a.y + hang + s / 2, '#ffffff', 13, 'center', 'middle', 'bold ');
      const top = a.y + hang + s;
      api.drawArrow(ctx, a.x, top + 2, a.x, top + 18 + it.m * 8, C.W, 1.1);
      labelBox(ctx, compact ? `${it.m.toFixed(1)}` : `${it.m.toFixed(2)} kg`, a.x, top + 34 + it.m * 8, it.col, 'center');
      dims.push({ x: a.x, col: it.col, lab: it.name, r: it.r });
    }
    // 作用線（鉛直虛線）與力臂（水平距離）
    if (api.$('lever-arms').checked) {
      api.strokeSegment(ctx, piv, { x: piv.x, y: lineY + 8 }, '#64748b', 1, [2, 4]);
      dims.forEach((d, k) => {
        const y = lineY - k * 21;
        api.strokeSegment(ctx, { x: d.x, y: beamY + 20 }, { x: d.x, y: y + 8 }, d.col, 1, [3, 4], 0.55);
        const cm = Math.abs(d.r * 100 * Math.cos(phi));
        const lab = cm < 0.5 ? `${d.lab}：r = 0` : (compact ? `${cm.toFixed(0)} cm` : `${d.lab} 力臂 ${cm.toFixed(0)} cm`);
        if (Math.abs(d.x - piv.x) > 3) dim(api, ctx, piv.x, d.x, y, d.col, lab);
        else labelBox(ctx, lab, piv.x + 6, y, d.col, 'left');
      });
    }
    // 狀態與轉向
    const status = P.bal ? '平衡：Σ順時針力矩 = Σ逆時針力矩' : P.net > 0 ? '不平衡：順時針轉動' : '不平衡：逆時針轉動';
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, compact && !P.bal ? (P.net > 0 ? '順時針轉動' : '逆時針轉動') : status);
    if (!P.bal) {
      turnArrow(ctx, { x: piv.x, y: piv.y }, 32, P.net > 0 ? 1 : -1, P.net > 0 ? C.cw : C.ccw);
      if (Math.abs(phi) >= STOP - 1e-6) text(ctx, '轉到 10° 被擋住（示意）', compact ? r.x + 10 : r.x + r.w - 8, compact ? r.y + r.h - 14 : r.y + 20, C.axis, 13, compact ? 'left' : 'right');
    }
    // 計算列表
    const rows = [];
    for (const it of P.all) {
      const dir = Math.abs(it.tau) < 1e-9 ? '（通過支點）' : it.tau > 0 ? '順' : '逆';
      rows.push([`${it.name}：${it.F.toFixed(2)} N × ${Math.abs(it.r).toFixed(2)} m = ${Math.abs(it.tau).toFixed(3)} N·m ${dir}`, it.tau > 0 ? C.cw : it.tau < 0 ? C.ccw : C.axis]);
    }
    const ty = floorY + 22, lh = 19;
    const cols = compact ? 1 : 2;
    rows.forEach(([s, col], k) => {
      const cx = r.x + 10 + (k % cols) * (r.w / 2), cy = ty + Math.floor(k / cols) * lh;
      text(ctx, s, cx, cy, col, 13, 'left', 'middle', 'bold ');
    });
  }

  // 力矩長條圖
  function drawTorqueBars(ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, '力矩比較（N·m）', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const max = Math.max(P.cw, P.ccw, 0.1) * 1.15;
    const pad = { l: compact ? 64 : 76, r: 16 };
    const W = r.w - pad.l - pad.r;
    const bars = [['逆時針', -1, C.ccw], ['順時針', 1, C.cw]];
    const bh = Math.min(46, (r.h - 90) / 2.6);
    bars.forEach(([name, sg, col], k) => {
      const y = r.y + 40 + k * (bh + 22);
      text(ctx, `Σ${name}`, r.x + 8, y + bh / 2, col, 13, 'left', 'middle', 'bold ');
      let x = r.x + pad.l;
      for (const it of P.all) {
        if (Math.sign(it.tau) !== sg) continue;
        const w = Math.abs(it.tau) / max * W;
        ctx.fillStyle = it.col; ctx.globalAlpha = 0.82; ctx.fillRect(x, y, w, bh); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, bh);
        if (w > 30) text(ctx, it.name.replace('尺重 ', ''), x + w / 2, y + bh / 2, '#ffffff', 13, 'center', 'middle', 'bold ');
        x += w;
      }
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(r.x + pad.l, y, (sg > 0 ? P.cw : P.ccw) / max * W, bh);
      text(ctx, (sg > 0 ? P.cw : P.ccw).toFixed(3), Math.min(x + 6, r.x + r.w - 46), y + bh / 2, col, 13, 'left', 'middle', 'bold ');
    });
    const y3 = r.y + 40 + 2 * (bh + 22) + 6;
    const netS = P.bal ? '合力矩 = 0 → 平衡' : `合力矩 = ${Math.abs(P.net).toFixed(3)} N·m（${P.net > 0 ? '順' : '逆'}時針）`;
    text(ctx, netS, r.x + 8, y3, P.bal ? '#15803d' : C.ink, 13, 'left', 'middle', 'bold ');
    if (!P.bal) text(ctx, `α = τ/I = ${Math.abs(P.alpha).toFixed(2)} rad/s²（I = ${P.I.toFixed(3)} kg·m²）`, r.x + 8, y3 + 20, C.a, 13);
  }

  // 合力矩對 m₂ 位置 x₂ 的圖：零點就是讓尺平衡的位置
  function drawNetVsX(api, ctx, P, r, compact) {
    panel(ctx, r);
    const m2 = api.number('lever-m2');
    text(ctx, compact ? '合力矩對 m₂ 的位置 x₂' : '合力矩（順時針為正）對 m₂ 的位置 x₂', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    if (m2 < 1e-9) { text(ctx, 'm₂ = 0：把 m₂ 調大才有曲線', r.x + 12, r.y + r.h / 2, C.axis, 13); return; }
    const others = P.net - m2 * G * (api.number('lever-x2') - P.p) / 100;   // 不含 m₂ 的合力矩
    const f = x => others + m2 * G * (x - P.p) / 100;
    const y0 = f(0), y1 = f(100);
    let lo = Math.min(y0, y1, 0), hi = Math.max(y0, y1, 0);
    const span = Math.max(hi - lo, 0.2); lo -= span * 0.1; hi += span * 0.1;
    const pad = { l: 46, r: 14, t: 34, b: 28 };
    const X = x => r.x + pad.l + (r.w - pad.l - pad.r) * x / 100;
    const Y = v => r.y + pad.t + (r.h - pad.t - pad.b) * (hi - v) / (hi - lo);
    const ys = niceStep(hi - lo, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) { ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(100), Y(v)); ctx.stroke(); text(ctx, `${+v.toFixed(2)}`, X(0) - 5, Y(v), C.axis, 12, 'right'); }
    for (let x = 0; x <= 100; x += compact ? 20 : 10) { ctx.beginPath(); ctx.moveTo(X(x), Y(lo)); ctx.lineTo(X(x), Y(hi)); ctx.stroke(); if (x < 90 || !compact) if (X(x) < r.x + r.w - 60) text(ctx, `${x}`, X(x), r.y + r.h - 13, C.axis, 12, 'center'); }
    text(ctx, 'x₂（cm）', r.x + r.w - 6, r.y + r.h - 13, C.axis, 12, 'right');
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(100), Y(0)); ctx.stroke();
    ctx.strokeStyle = WCOL[1]; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(X(0), Y(y0)); ctx.lineTo(X(100), Y(y1)); ctx.stroke();
    const xb = P.p - others / (m2 * G) * 100;            // 平衡位置
    if (xb >= 0 && xb <= 100) {
      ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = '#15803d'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(X(xb), Y(lo)); ctx.lineTo(X(xb), Y(hi)); ctx.stroke(); ctx.restore();
      labelBox(ctx, `平衡：x₂ = ${xb.toFixed(1)} cm`, X(xb) + (xb > 60 ? -6 : 6), Y(hi) + 12, '#15803d', xb > 60 ? 'right' : 'left');
    } else text(ctx, '只移動 m₂ 無法平衡', X(50), Y(hi) + 12, C.W, 13, 'center', 'middle', 'bold ');
    const xc = api.number('lever-x2');
    ctx.fillStyle = WCOL[1]; ctx.beginPath(); ctx.arc(X(xc), Y(f(xc)), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, '斜率 = m₂g', X(compact ? 4 : 3), Y(hi) + (xb >= 0 && xb <= 100 && xb < 40 ? 32 : 12), C.axis, 13);
  }

  // ======================= 斜向施力：門、扳手 =======================
  function angleParams(api) {
    const P = { obj: api.$('lever-obj').value, r: api.number('lever-r'), F: api.number('lever-F'), th: api.number('lever-th') };
    P.rad = P.th * Math.PI / 180;
    P.d = P.r * Math.sin(P.rad);
    P.tau = P.r * P.F * Math.sin(P.rad);
    P.Fperp = P.F * Math.sin(P.rad); P.Fpar = P.F * Math.cos(P.rad);
    return P;
  }
  function drawAngle(api, ctx, P, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const door = P.obj === 'door';
    const hinge = { x: r.x + (compact ? 40 : 70), y: r.y + r.h * 0.42 };
    const Lp = Math.min(r.w - (compact ? 70 : 140), r.h * 0.52 / 0.5);   // 1 m（門寬或扳手長）；力臂的垂足最多低於轉軸 0.5 m
    const k = Lp / 1.0;
    // 物件
    if (door) {
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(hinge.x - 14, hinge.y - 40, 8, 80);              // 牆
      ctx.fillStyle = '#d6b98c'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1.5;
      ctx.fillRect(hinge.x, hinge.y - 8, Lp, 16); ctx.strokeRect(hinge.x, hinge.y - 8, Lp, 16);
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(hinge.x + Lp * 0.9, hinge.y - 12, 4, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(hinge.x, hinge.y, 6, 0, 2 * Math.PI); ctx.fill();
      text(ctx, '門軸（轉軸）', hinge.x - 4, hinge.y + 30, C.axis, 13, 'left');
      text(ctx, '門（俯視）', hinge.x + Lp * 0.5, hinge.y + 24, '#a16207', 13, 'center', 'middle', 'bold ');
    } else {
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(hinge.x, hinge.y - 9, Lp, 18, 9); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(hinge.x, hinge.y, 24, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; const p = { x: hinge.x + 12 * Math.cos(a), y: hinge.y + 12 * Math.sin(a) }; if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
      ctx.closePath(); ctx.fill();
      text(ctx, '螺帽（轉軸）', hinge.x - 4, hinge.y + 38, C.axis, 13, 'left');
      text(ctx, '扳手', hinge.x + Lp * 0.3, hinge.y - 22, C.axis, 13, 'center', 'middle', 'bold ');
    }
    // 刻度
    for (let c = 0; c <= 100; c += 10) { const x = hinge.x + k * c / 100; api.strokeSegment(ctx, { x, y: hinge.y + 10 }, { x, y: hinge.y + 14 }, '#64748b', 1); }
    // 施力點與力
    const A = { x: hinge.x + k * P.r, y: hinge.y };
    const u = { x: Math.cos(P.rad), y: -Math.sin(P.rad) };   // 力方向：與桿（向右）夾 θ，向上偏
    const Fl = Math.min(compact ? 110 : 170, (r.h * 0.5)) * P.F / 100;
    // 作用線（虛線）
    const ext = 2000;
    api.strokeSegment(ctx, { x: A.x - u.x * ext, y: A.y - u.y * ext }, { x: A.x + u.x * ext, y: A.y + u.y * ext }, '#94a3b8', 1.2, [6, 5]);
    // 力臂：從轉軸到作用線的垂足
    const t = (hinge.x - A.x) * u.x + (hinge.y - A.y) * u.y;
    const foot = { x: A.x + u.x * t, y: A.y + u.y * t };
    if (api.$('lever-arms').checked && P.d > 0.005) {
      api.strokeSegment(ctx, hinge, foot, C.arm, 2.4);
      const nrm = { x: (foot.x - hinge.x) / Math.hypot(foot.x - hinge.x, foot.y - hinge.y), y: (foot.y - hinge.y) / Math.hypot(foot.x - hinge.x, foot.y - hinge.y) };
      const q = 10;
      const p1 = { x: foot.x - nrm.x * q, y: foot.y - nrm.y * q };
      const sgnU = t > 0 ? 1 : -1;
      const p2 = { x: p1.x - u.x * q * sgnU, y: p1.y - u.y * q * sgnU };
      const p3 = { x: foot.x - u.x * q * sgnU, y: foot.y - u.y * q * sgnU };
      ctx.strokeStyle = C.arm; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.stroke();
      const mid = { x: (hinge.x + foot.x) / 2, y: (hinge.y + foot.y) / 2 };
      labelBox(ctx, compact ? `d = ${(P.d * 100).toFixed(0)} cm` : `力臂 d = r sinθ = ${(P.d * 100).toFixed(1)} cm`, mid.x + 10, mid.y + 4, C.arm, 'left');
    }
    // r
    dim(api, ctx, hinge.x, A.x, hinge.y + 46, C.axis, `r = ${(P.r * 100).toFixed(0)} cm`);
    // 分量
    if (api.$('lever-comp').checked && P.F > 0.5) {
      api.strokeSegment(ctx, A, { x: A.x, y: A.y - P.Fperp / 100 * Math.min(compact ? 110 : 170, r.h * 0.5) }, C.E, 2, [5, 4], 0.85);
      const ePerp = { x: A.x, y: A.y - Fl * Math.sin(P.rad) };
      const ePar = { x: A.x + Fl * Math.cos(P.rad), y: A.y };
      if (Math.abs(ePerp.y - A.y) > 8) { api.drawArrow(ctx, A.x, A.y, ePerp.x, ePerp.y, 'rgba(234,88,12,.75)', 0.9); labelBox(ctx, 'F sinθ', ePerp.x - 8, ePerp.y + 6, C.E, 'right'); }
      if (Math.abs(ePar.x - A.x) > 8) { api.drawArrow(ctx, A.x, A.y, ePar.x, ePar.y, 'rgba(234,88,12,.75)', 0.9); labelBox(ctx, compact ? 'F cosθ' : 'F cosθ（不產生力矩）', Math.min(ePar.x, A.x) - 4, A.y + 24, C.E, 'right'); }
      api.strokeSegment(ctx, { x: A.x + u.x * Fl, y: A.y + u.y * Fl }, ePerp, C.E, 1, [2, 3], 0.5);
      api.strokeSegment(ctx, { x: A.x + u.x * Fl, y: A.y + u.y * Fl }, ePar, C.E, 1, [2, 3], 0.5);
    }
    if (P.F > 0.5) {
      api.drawArrow(ctx, A.x, A.y, A.x + u.x * Fl, A.y + u.y * Fl, C.E, 1.6);
      labelBox(ctx, `F = ${P.F.toFixed(0)} N`, A.x + u.x * (Fl + 18), A.y + u.y * (Fl + 18) - 4, C.E, u.x > 0.3 ? 'left' : u.x < -0.3 ? 'right' : 'center');
    }
    // θ
    if (P.th > 2 && P.th < 178) {
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(A.x, A.y, 24, -P.rad, 0); ctx.stroke();
      text(ctx, 'θ', A.x + 34 * Math.cos(P.rad / 2), A.y - 34 * Math.sin(P.rad / 2), C.axis, 14, 'center', 'middle', 'bold ');
    }
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(A.x, A.y, 4, 0, 2 * Math.PI); ctx.fill();
    // 轉動方向
    if (P.tau > 1e-6) turnArrow(ctx, hinge, door ? 30 : 40, -1, C.ccw, 1.6);
    const st = P.tau < 1e-6 ? (P.F < 0.5 ? '沒有施力' : '力通過轉軸（θ = 0° 或 180°）：τ = 0，推不動') : '逆時針轉動的力矩';
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, st);
  }
  function drawAngleGraph(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 34, b: 28 };
    const max = Math.max(P.r * P.F, 1);
    const hi = max * 1.15;
    const X = d => r.x + pad.l + (r.w - pad.l - pad.r) * d / 180;
    const Y = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * v / hi;
    const ys = niceStep(hi, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = 0; v <= hi + 1e-9; v += ys) { ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(180), Y(v)); ctx.stroke(); text(ctx, `${+v.toFixed(1)}`, X(0) - 5, Y(v), C.axis, 12, 'right'); }
    for (let d = 0; d <= 180; d += compact ? 45 : 30) { ctx.beginPath(); ctx.moveTo(X(d), Y(0)); ctx.lineTo(X(d), Y(hi)); ctx.stroke(); if (d < 180) text(ctx, `${d}°`, X(d), r.y + r.h - 13, C.axis, 12, 'center'); }
    text(ctx, 'θ', r.x + r.w - 6, r.y + r.h - 13, C.axis, 12, 'right');
    text(ctx, '力矩 τ（N·m）對夾角 θ', r.x + 8, r.y + 15, C.ccw, 13, 'left', 'middle', 'bold ');
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(0), Y(P.r * P.F)); ctx.lineTo(X(180), Y(P.r * P.F)); ctx.stroke(); ctx.restore();
    text(ctx, `最大 rF = ${(P.r * P.F).toFixed(1)}（θ = 90°）`, X(180) - 4, Y(P.r * P.F) - 11, C.axis, 13, 'right');
    ctx.strokeStyle = C.ccw; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let d = 0; d <= 180; d += 1) { const v = P.r * P.F * Math.sin(d * Math.PI / 180); if (d) ctx.lineTo(X(d), Y(v)); else ctx.moveTo(X(d), Y(v)); }
    ctx.stroke();
    ctx.fillStyle = C.ccw; ctx.beginPath(); ctx.arc(X(P.th), Y(P.tau), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    labelBox(ctx, `${P.tau.toFixed(2)} N·m`, X(P.th) + (P.th > 120 ? -10 : 10), Y(P.tau) + 18, C.ccw, P.th > 120 ? 'right' : 'left');
  }

  // ======================= 三類槓桿 =======================
  const EXAMPLES = {
    seesaw: { cls: 1, name: '蹺蹺板' }, scissors: { cls: 1, name: '剪刀' },
    opener: { cls: 2, name: '開瓶器' }, barrow: { cls: 2, name: '手推車' },
    tweezers: { cls: 3, name: '鑷子' }, forearm: { cls: 3, name: '前臂（肱二頭肌）' }
  };
  function classParams(api) {
    const ex = api.$('lever-ex').value;
    const P = { ex, cls: EXAMPLES[ex].cls, W: api.number('lever-W'), dE: api.number('lever-dE'), dL: api.number('lever-dL') };
    P.FE = P.W * P.dL / P.dE;
    P.MA = P.dE / P.dL;
    return P;
  }
  // 依類別把三個點排在一根槓桿上：回傳各點離槓桿左端的距離（cm）與力的方向（+1 向下）
  function layout(P) {
    if (P.cls === 1) return { F: P.dE, E: 0, L: P.dE + P.dL, eDir: 1, lDir: 1, len: P.dE + P.dL };   // 施力 | 支點 | 抗力
    if (P.cls === 2) return { F: 0, L: P.dL, E: P.dE, eDir: -1, lDir: 1, len: P.dE };               // 支點 | 抗力 | 施力
    return { F: 0, E: P.dE, L: P.dL, eDir: -1, lDir: 1, len: P.dL };                                // 支點 | 施力 | 抗力
  }
  function drawClassLever(api, ctx, P, r, compact) {
    panel(ctx, r, '#f8fafc');
    const titles = { 1: '第一類槓桿：支點在中間', 2: '第二類槓桿：抗力在中間', 3: '第三類槓桿：施力在中間' };
    text(ctx, titles[P.cls], r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    const Lo = layout(P);
    const mx = compact ? 26 : 50;
    const k = (r.w - 2 * mx) / Math.max(Lo.len, 1);
    const y = r.y + r.h * 0.42;
    const X = cm => r.x + mx + cm * k;
    ctx.fillStyle = C.beamFill; ctx.strokeStyle = C.beam; ctx.lineWidth = 1.5;
    ctx.fillRect(X(0), y - 6, Lo.len * k, 12); ctx.strokeRect(X(0), y - 6, Lo.len * k, 12);
    fulcrum(ctx, X(Lo.F), y + 6, 22);
    text(ctx, '支點', X(Lo.F), y + 42, C.ink, 13, 'center', 'middle', 'bold ');
    // 力的箭頭：長度與大小成正比（以兩者較大者為準）
    const maxF = Math.max(P.W, P.FE);
    const len = v => 18 + (compact ? 40 : 50) * v / maxF;
    const arrowAt = (cm, dir, v, col, lab) => {
      const x = X(cm), l = len(v);
      if (dir > 0) api.drawArrow(ctx, x, y - 8 - l, x, y - 8, col, 1.5);     // 向下壓
      else api.drawArrow(ctx, x, y + 8 + l, x, y + 8, col, 1.5);             // 向上抬
      ctx.font = `bold 13px ${FONT}`;
      const hw = ctx.measureText(lab).width / 2 + 5;
      labelBox(ctx, lab, Math.max(r.x + hw, Math.min(r.x + r.w - hw, x)), dir > 0 ? y - 18 - l : y + 18 + l, col);
    };
    arrowAt(Lo.E, Lo.eDir, P.FE, C.E, compact ? `施力 ${P.FE.toFixed(0)} N` : `施力 F = ${P.FE.toFixed(1)} N`);
    arrowAt(Lo.L, Lo.lDir, P.W, C.W, compact ? `抗力 ${P.W.toFixed(0)} N` : `抗力 W = ${P.W.toFixed(0)} N`);
    // 力臂
    const dy = y + (compact ? 104 : 106);
    dim(api, ctx, X(Lo.F), X(Lo.E), dy, C.E, `施力臂 ${P.dE.toFixed(0)} cm`);
    dim(api, ctx, X(Lo.F), X(Lo.L), dy + 26, C.W, `抗力臂 ${P.dL.toFixed(0)} cm`);
    const tag = P.MA > 1.001 ? '省力、費距離' : P.MA < 0.999 ? '費力、省距離（動作快）' : '不省力也不費力';
    if (compact) api.drawSceneLabel(ctx, r.x + 6, r.y + r.h - 34, `MA = ${P.MA.toFixed(2)}：${tag}`);
    else api.drawSceneLabel(ctx, r.x + r.w - 8, r.y + 6, `MA = ${P.MA.toFixed(2)}：${tag}`, 'right');
  }
  // 生活中的例子（示意圖），並標出 支點／施力／抗力
  function drawExample(api, ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, `例子：${EXAMPLES[P.ex].name}`, r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 10;
    const S = Math.min(r.w / 2 - 30, r.h * 0.8);
    const mark = { F: null, E: null, L: null };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    switch (P.ex) {
      case 'seesaw': {
        ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 24, cy + 40); ctx.lineTo(cx + 24, cy + 40); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(cx, cy - 4); ctx.rotate(-0.08);
        ctx.fillStyle = '#d6b98c'; ctx.fillRect(-S, -5, 2 * S, 10);
        const kid = (x, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, -40, 10, 0, 2 * Math.PI); ctx.fill(); ctx.fillRect(x - 9, -30, 18, 25); };
        kid(-S * 0.85, '#2563eb'); kid(S * 0.85, '#64748b');
        ctx.restore();
        mark.F = { x: cx, y: cy }; mark.E = { x: cx - S * 0.85, y: cy - 4 + S * 0.85 * 0.08, d: 1 }; mark.L = { x: cx + S * 0.85, y: cy - 4 - S * 0.85 * 0.08, d: 1 };
        break;
      }
      case 'scissors': {
        const p = { x: cx - S * 0.15, y: cy };
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 3;
        for (const s of [-1, 1]) {
          ctx.fillStyle = '#cbd5e1';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + S * 1.0, p.y + s * 10); ctx.lineTo(p.x + S * 1.0, p.y + s * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - S * 0.45, p.y - s * 26); ctx.stroke();
          ctx.beginPath(); ctx.ellipse(p.x - S * 0.6, p.y - s * 30, 16, 11, 0, 0, 2 * Math.PI); ctx.stroke();
        }
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = 'rgba(37,99,235,.18)'; ctx.fillRect(p.x + S * 0.4, p.y - 40, 8, 80);
        text(ctx, '紙', p.x + S * 0.4 + 14, p.y - 30, C.axis, 13);
        mark.F = p; mark.E = { x: p.x - S * 0.6, y: p.y - 30, d: 1 }; mark.L = { x: p.x + S * 0.44, y: p.y - 7, d: -1 };
        break;
      }
      case 'opener': {
        // 瓶子在右，開瓶器由瓶蓋向左伸出；支點在瓶蓋頂端，抗力在瓶蓋邊緣下方，施力在把手末端（向上抬）
        const bx = cx + S * 0.55;
        ctx.fillStyle = 'rgba(21,128,61,.25)'; ctx.strokeStyle = '#15803d'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(bx - 12, cy + 4); ctx.lineTo(bx - 12, cy + 30); ctx.lineTo(bx - 34, cy + 60); ctx.lineTo(bx - 34, r.y + r.h - 12); ctx.lineTo(bx + 34, r.y + r.h - 12); ctx.lineTo(bx + 34, cy + 60); ctx.lineTo(bx + 12, cy + 30); ctx.lineTo(bx + 12, cy + 4); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ca8a04'; ctx.fillRect(bx - 16, cy - 4, 32, 9);
        ctx.save(); ctx.translate(bx + 10, cy - 6); ctx.rotate(0.12);
        ctx.fillStyle = '#94a3b8'; ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.roundRect(-S * 1.15, -6, S * 1.2, 12, 6); ctx.fill(); ctx.stroke();
        ctx.restore();
        mark.F = { x: bx + 10, y: cy - 6 }; mark.L = { x: bx - 16, y: cy + 4, d: 1 }; mark.E = { x: bx + 10 - S * 1.05, y: cy - 6 - S * 1.05 * 0.12, d: -1 };
        break;
      }
      case 'barrow': {
        const wx = cx + S * 0.75, wy = cy + 30;
        ctx.strokeStyle = '#334155'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(wx, wy, 20, 0, 2 * Math.PI); ctx.stroke();
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(wx, wy, 4, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.lineTo(cx - S, cy - 14); ctx.stroke();
        ctx.fillStyle = 'rgba(100,116,139,.55)'; ctx.beginPath(); ctx.moveTo(cx - S * 0.2, cy - 30); ctx.lineTo(cx + S * 0.55, cy - 30); ctx.lineTo(cx + S * 0.45, cy + 8); ctx.lineTo(cx - S * 0.1, cy + 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a16207'; ctx.beginPath(); ctx.arc(cx + S * 0.12, cy - 34, 14, 0, 2 * Math.PI); ctx.arc(cx + S * 0.32, cy - 34, 12, 0, 2 * Math.PI); ctx.fill();
        mark.F = { x: wx, y: wy }; mark.L = { x: cx + S * 0.2, y: cy - 2, d: 1 }; mark.E = { x: cx - S * 0.95, y: cy - 13, d: -1 };
        break;
      }
      case 'tweezers': {
        const h = { x: cx - S * 0.9, y: cy };
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 6;
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(cx + S * 0.95, cy + s * 8); ctx.stroke(); }
        ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(h.x, h.y, 7, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.arc(cx + S * 0.98, cy, 5, 0, 2 * Math.PI); ctx.fill();
        mark.F = h; mark.E = { x: cx, y: cy - 7, d: 1 }; mark.L = { x: cx + S * 0.95, y: cy - 7, d: -1 };
        break;
      }
      default: {   // forearm
        const el = { x: cx - S * 0.85, y: cy + 10 };
        ctx.strokeStyle = '#f2c9a0'; ctx.lineCap = 'round';
        ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(el.x, r.y + 34); ctx.lineTo(el.x, el.y); ctx.stroke();      // 上臂
        ctx.lineWidth = 18; ctx.beginPath(); ctx.moveTo(el.x, el.y); ctx.lineTo(cx + S * 0.85, el.y); ctx.stroke();   // 前臂
        ctx.strokeStyle = '#e11d48'; ctx.globalAlpha = 0.55; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(el.x + 8, r.y + 44); ctx.quadraticCurveTo(el.x + 32, (r.y + el.y) / 2, el.x + S * 0.3, el.y - 8); ctx.stroke(); ctx.globalAlpha = 1;
        text(ctx, '肱二頭肌', el.x + 34, (r.y + el.y) / 2 - 6, '#be123c', 13);
        ctx.fillStyle = '#1d4ed8'; ctx.beginPath(); ctx.arc(cx + S * 0.85, el.y - 22, 14, 0, 2 * Math.PI); ctx.fill();
        mark.F = el; mark.E = { x: el.x + S * 0.3, y: el.y - 8, d: -1 }; mark.L = { x: cx + S * 0.85, y: el.y + 8, d: 1 };
      }
    }
    ctx.lineCap = 'butt';
    // 標記
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.arc(mark.F.x, mark.F.y, 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    labelBox(ctx, '支點', mark.F.x, mark.F.y + 22, C.ink);
    const arr = (m, col, lab) => {
      const L = compact ? 32 : 40;
      if (m.d > 0) { api.drawArrow(ctx, m.x, m.y - L - 6, m.x, m.y - 6, col, 1.4); labelBox(ctx, lab, m.x, m.y - L - 16, col); }
      else { api.drawArrow(ctx, m.x, m.y + L + 6, m.x, m.y + 6, col, 1.4); labelBox(ctx, lab, m.x, m.y + L + 16, col); }
    };
    arr(mark.E, C.E, '施力');
    arr(mark.L, C.W, '抗力');
  }
  function drawClassGraph(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 34, b: 28 };
    const xMax = 100, hi = Math.max(P.W * 3, Math.min(P.FE * 1.15, P.W * 30));
    const X = d => r.x + pad.l + (r.w - pad.l - pad.r) * d / xMax;
    const Y = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * Math.min(v, hi) / hi;
    ctx.fillStyle = 'rgba(21,128,61,.08)'; ctx.fillRect(X(0), Y(P.W), X(xMax) - X(0), Y(0) - Y(P.W));
    ctx.fillStyle = 'rgba(234,88,12,.07)'; ctx.fillRect(X(0), Y(hi), X(xMax) - X(0), Y(P.W) - Y(hi));
    const ys = niceStep(hi, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = 0; v <= hi + 1e-9; v += ys) { ctx.beginPath(); ctx.moveTo(X(0), Y(v)); ctx.lineTo(X(xMax), Y(v)); ctx.stroke(); text(ctx, `${+v.toFixed(0)}`, X(0) - 5, Y(v), C.axis, 12, 'right'); }
    for (let d = 0; d <= xMax; d += compact ? 20 : 10) { ctx.beginPath(); ctx.moveTo(X(d), Y(0)); ctx.lineTo(X(d), Y(hi)); ctx.stroke(); if (X(d) < r.x + r.w - 70) text(ctx, `${d}`, X(d), r.y + r.h - 13, C.axis, 12, 'center'); }
    text(ctx, '施力臂（cm）', r.x + r.w - 6, r.y + r.h - 13, C.axis, 12, 'right');
    text(ctx, compact ? '所需施力（N）對施力臂' : `所需施力 F（N）對施力臂（抗力 W = ${P.W.toFixed(0)} N、抗力臂 ${P.dL.toFixed(0)} cm）`, r.x + 8, r.y + 15, C.E, 13, 'left', 'middle', 'bold ');
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = C.W; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(X(0), Y(P.W)); ctx.lineTo(X(xMax), Y(P.W)); ctx.stroke(); ctx.restore();
    labelBox(ctx, 'F = W（MA = 1）', X(xMax) - 4, Y(P.W) - 12, C.W, 'right');
    text(ctx, '省力區', X(xMax) - 8, Y(P.W * 0.35), '#15803d', 13, 'right', 'middle', 'bold ');
    text(ctx, '費力區', X(xMax) - 8, Y(P.W * 2.3), C.E, 13, 'right', 'middle', 'bold ');
    ctx.save(); ctx.beginPath(); ctx.rect(X(0), Y(hi), X(xMax) - X(0), Y(0) - Y(hi)); ctx.clip();
    ctx.strokeStyle = C.E; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let d = 2; d <= xMax; d += 0.5) { const v = P.W * P.dL / d; if (d > 2) ctx.lineTo(X(d), Y(v)); else ctx.moveTo(X(d), Y(v)); }
    ctx.stroke(); ctx.restore();
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.W; ctx.beginPath(); ctx.moveTo(X(P.dL), Y(0)); ctx.lineTo(X(P.dL), Y(hi)); ctx.stroke(); ctx.restore();
    text(ctx, '施力臂 = 抗力臂', X(P.dL) + 4, Y(hi) + 12, C.W, 13, 'left');
    ctx.fillStyle = C.E; ctx.beginPath(); ctx.arc(X(P.dE), Y(P.FE), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  function syncVisibility(api) {
    const mode = api.$('lever-mode').value;
    document.querySelectorAll('#panel-lever [data-modes]').forEach(el => { el.hidden = !el.dataset.modes.split(' ').includes(mode); });
  }
  // 依類別限制施力臂／抗力臂的大小關係
  function clampArms(api, changed) {
    const cls = EXAMPLES[api.$('lever-ex').value].cls;
    let dE = api.number('lever-dE'), dL = api.number('lever-dL');
    if (cls === 2 && dL > dE - 5) { if (changed === 'lever-dL') dE = Math.min(100, dL + 5); else dL = Math.max(5, dE - 5); if (dL > dE - 5) dL = dE - 5; }
    if (cls === 3 && dE > dL - 5) { if (changed === 'lever-dE') dL = Math.min(100, dE + 5); else dE = Math.max(5, dL - 5); if (dE > dL - 5) dE = dL - 5; }
    api.$('lever-dE').value = String(dE); api.$('lever-dL').value = String(dL);
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>力矩與槓桿平衡</h2>
  <p class="module-copy">力矩 <span data-latex="\tau=rF\sin\theta=F\times d"></span>，d 是轉軸到力的作用線的垂直距離（力臂）。槓桿靜止平衡的條件是合力矩為零：<span data-latex="\Sigma\tau_{\text{順}}=\Sigma\tau_{\text{逆}}"></span>。</p></div>
  <div class="legend" aria-label="力矩圖例">
    <span class="red"><i class="dot"></i>重力／抗力</span>
    <span class="orange"><i class="dot"></i>施力 F</span>
    <span class="blue"><i class="dot"></i>力臂 d</span>
    <span><i class="dot" style="background:#0d9488"></i>順時針力矩</span>
    <span class="purple"><i class="dot"></i>逆時針力矩</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="lever-b1">—<small></small></div>
  <div class="badge" id="lever-b2">—<small></small></div>
  <div class="badge" id="lever-b3">—<small></small></div>
  <div class="badge" id="lever-b4">—<small></small></div>
</div>
<div class="plot-wrap"><canvas id="lever-canvas" role="img" aria-label="槓桿與力矩：可調支點與砝碼的槓桿、斜向施力的門或扳手、三類槓桿與生活中的例子，以及力矩的比較圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="lever-mode">模式</label>
    <select id="lever-mode"><option value="balance" selected>槓桿平衡（砝碼）</option><option value="angle">斜向施力（門、扳手）</option><option value="classes">三類槓桿</option></select></div>
  <div class="control" data-modes="balance"><label for="lever-p">支點位置：<span id="lever-p-out">50 cm</span></label>
    <input id="lever-p" type="range" min="0" max="100" step="1" value="50"></div>
  <div class="control" data-modes="balance"><label for="lever-M">尺的質量 M（作用在 50 cm）：<span id="lever-M-out">0</span></label>
    <input id="lever-M" type="range" min="0" max="2" step="0.05" value="0"></div>
  <div class="control" data-modes="balance"><label for="lever-m1">砝碼 m₁：<span id="lever-m1-out">2.00 kg</span></label>
    <input id="lever-m1" type="range" min="0" max="2" step="0.05" value="2"></div>
  <div class="control" data-modes="balance"><label for="lever-x1">m₁ 位置 x₁：<span id="lever-x1-out">30 cm</span></label>
    <input id="lever-x1" type="range" min="0" max="100" step="1" value="30"></div>
  <div class="control" data-modes="balance"><label for="lever-m2">砝碼 m₂：<span id="lever-m2-out">1.00 kg</span></label>
    <input id="lever-m2" type="range" min="0" max="2" step="0.05" value="1"></div>
  <div class="control" data-modes="balance"><label for="lever-x2">m₂ 位置 x₂：<span id="lever-x2-out">90 cm</span></label>
    <input id="lever-x2" type="range" min="0" max="100" step="1" value="90"></div>
  <div class="control" data-modes="balance"><label for="lever-m3">砝碼 m₃（0 = 不掛）：<span id="lever-m3-out">0</span></label>
    <input id="lever-m3" type="range" min="0" max="2" step="0.05" value="0"></div>
  <div class="control" data-modes="balance"><label for="lever-x3">m₃ 位置 x₃：<span id="lever-x3-out">70 cm</span></label>
    <input id="lever-x3" type="range" min="0" max="100" step="1" value="70"></div>
  <div class="control" data-modes="angle"><label for="lever-obj">物件</label>
    <select id="lever-obj"><option value="wrench" selected>扳手轉螺帽</option><option value="door">推門（俯視）</option></select></div>
  <div class="control" data-modes="angle"><label for="lever-r">施力點到轉軸 r：<span id="lever-r-out">70 cm</span></label>
    <input id="lever-r" type="range" min="0.05" max="1" step="0.01" value="0.7"></div>
  <div class="control" data-modes="angle"><label for="lever-F">施力 F：<span id="lever-F-out">60 N</span></label>
    <input id="lever-F" type="range" min="0" max="100" step="1" value="60"></div>
  <div class="control" data-modes="angle"><label for="lever-th">F 與桿的夾角 θ：<span id="lever-th-out">60°</span></label>
    <input id="lever-th" type="range" min="0" max="180" step="1" value="60"></div>
  <div class="control" data-modes="classes"><label for="lever-ex">例子</label>
    <select id="lever-ex"><option value="seesaw">第一類：蹺蹺板</option><option value="scissors">第一類：剪刀</option><option value="opener">第二類：開瓶器</option><option value="barrow" selected>第二類：手推車</option><option value="tweezers">第三類：鑷子</option><option value="forearm">第三類：前臂</option></select></div>
  <div class="control" data-modes="classes"><label for="lever-W">抗力 W：<span id="lever-W-out">300 N</span></label>
    <input id="lever-W" type="range" min="10" max="500" step="10" value="300"></div>
  <div class="control" data-modes="classes"><label for="lever-dE">施力臂：<span id="lever-dE-out">90 cm</span></label>
    <input id="lever-dE" type="range" min="5" max="100" step="1" value="90"></div>
  <div class="control" data-modes="classes"><label for="lever-dL">抗力臂：<span id="lever-dL-out">30 cm</span></label>
    <input id="lever-dL" type="range" min="5" max="100" step="1" value="30"></div>
  <div class="control" data-modes="balance"><label for="lever-speed">播放速度：<span id="lever-speed-out">1.00x</span></label>
    <input id="lever-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="lever-p-unequal">不等臂平衡</button>
  <button type="button" class="preset" id="lever-p-three">三個砝碼</button>
  <button type="button" class="preset" id="lever-p-mass">尺有重量</button>
  <button type="button" class="preset" id="lever-p-tip">不平衡會傾倒</button>
  <button type="button" class="preset" id="lever-p-wrench">扳手</button>
  <button type="button" class="preset" id="lever-p-door">推門的角度</button>
  <button type="button" class="preset" id="lever-p-arm">前臂（第三類）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="lever-arms" checked>顯示力臂</label>
  <label class="check" data-modes="angle"><input type="checkbox" id="lever-comp" checked>顯示 F 的分量</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先用「不等臂平衡」：2 kg 掛在支點左邊 20 cm、1 kg 掛在右邊 40 cm，<span data-latex="2g\times0.2=1g\times0.4"></span>，尺保持水平；把 m₂ 往外移一點，尺就順時針轉下去。右下圖的直線與零線的交點，就是 m₂ 該掛的位置。「尺有重量」時，把尺的重量當成掛在中點的一個砝碼。</p>
  <p><strong>強調：</strong>力矩看的是力臂（轉軸到作用線的垂直距離），不是轉軸到施力點的距離：切到「斜向施力」，同樣的 r 與 F，θ = 90° 力矩最大，θ = 0° 時力通過轉軸，力矩為零。三類槓桿中，機械利益 <span data-latex="MA=\dfrac{d_{\text{施}}}{d_{\text{抗}}}"></span>：第二類一定省力，第三類一定費力但動作快、省距離（例如前臂、鑷子）。</p>
</section>
<style>#lever-canvas{height:min(74vh,620px);min-height:560px}
@media (max-width:760px){#lever-canvas{height:1040px;min-height:1000px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'lever-p-unequal': { 'lever-mode': 'balance', 'lever-p': 50, 'lever-M': 0, 'lever-m1': 2, 'lever-x1': 30, 'lever-m2': 1, 'lever-x2': 90, 'lever-m3': 0 },
        'lever-p-three': { 'lever-mode': 'balance', 'lever-p': 50, 'lever-M': 0, 'lever-m1': 1, 'lever-x1': 10, 'lever-m2': 0.5, 'lever-x2': 70, 'lever-m3': 1, 'lever-x3': 80 },
        'lever-p-mass': { 'lever-mode': 'balance', 'lever-p': 30, 'lever-M': 1, 'lever-m1': 1, 'lever-x1': 10, 'lever-m2': 0, 'lever-x2': 80, 'lever-m3': 0 },
        'lever-p-tip': { 'lever-mode': 'balance', 'lever-p': 50, 'lever-M': 0, 'lever-m1': 2, 'lever-x1': 30, 'lever-m2': 1.5, 'lever-x2': 90, 'lever-m3': 0 },
        'lever-p-wrench': { 'lever-mode': 'angle', 'lever-obj': 'wrench', 'lever-r': 0.7, 'lever-F': 60, 'lever-th': 90 },
        'lever-p-door': { 'lever-mode': 'angle', 'lever-obj': 'door', 'lever-r': 0.9, 'lever-F': 40, 'lever-th': 30 },
        'lever-p-arm': { 'lever-mode': 'classes', 'lever-ex': 'forearm', 'lever-W': 50, 'lever-dE': 5, 'lever-dL': 35 }
      };
      const mark = id => document.querySelectorAll('#panel-lever .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { for (const [k, v] of Object.entries(vals)) set(k, v); mark(id); syncVisibility(api); anim.key = ''; api.redraw(); });
      }
      document.querySelectorAll('#panel-lever .controls input, #panel-lever .controls select').forEach(el => {
        if (el.id !== 'lever-speed') el.addEventListener('input', () => mark(null));
      });
      api.$('lever-mode').addEventListener('change', () => { syncVisibility(api); mark(null); });
      // 換例子時套用該例子的典型數值（施力臂、抗力臂符合該類槓桿的排列）
      const exDefaults = { seesaw: [400, 90, 60], scissors: [60, 10, 5], opener: [200, 50, 5], barrow: [300, 90, 30], tweezers: [10, 6, 12], forearm: [50, 5, 35] };
      api.$('lever-ex').addEventListener('change', () => {
        const d = exDefaults[api.$('lever-ex').value];
        if (d) { set('lever-W', d[0]); set('lever-dE', d[1]); set('lever-dL', d[2]); }
        clampArms(api, ''); mark(null);
      });
      api.$('lever-dE').addEventListener('input', () => clampArms(api, 'lever-dE'));
      api.$('lever-dL').addEventListener('input', () => clampArms(api, 'lever-dL'));
      syncVisibility(api);
    },

    playback(api) { return api.number('lever-speed'); },

    reset() { anim = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const mode = api.$('lever-mode').value;
      const b = (id, html) => { api.$(id).innerHTML = html; };
      const { ctx, w, h } = api.resizeCanvas(api.$('lever-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      api.setText('lever-speed-out', `${api.number('lever-speed').toFixed(2)}x`);

      if (mode === 'balance') {
        const P = balanceParams(api);
        const now = api.time;
        if (now < lastApiTime) anim.key = '';
        lastApiTime = now;
        if (anim.key !== P.key) anim = { key: P.key, tStart: now };
        let phi = 0;
        if (!P.bal) {
          const t = Math.min((now - anim.tStart) % (P.tStop + HOLD), P.tStop);
          phi = Math.sign(P.alpha) * Math.min(STOP, 0.5 * Math.abs(P.alpha) * t * t);
        }
        api.setText('lever-p-out', `${P.p.toFixed(0)} cm`);
        api.setText('lever-M-out', P.M > 0 ? `${P.M.toFixed(2)} kg` : '0（不計尺重）');
        for (let i = 1; i <= 3; i++) {
          const m = api.number(`lever-m${i}`);
          api.setText(`lever-m${i}-out`, i === 3 && m === 0 ? '0（不掛）' : `${m.toFixed(2)} kg`);
          const x = api.number(`lever-x${i}`);
          api.setText(`lever-x${i}-out`, `${x.toFixed(0)} cm（${x === P.p ? '在支點上' : x < P.p ? `支點左 ${P.p - x} cm` : `支點右 ${x - P.p} cm`}）`);
        }
        b('lever-b1', `Σ逆時針 = ${P.ccw.toFixed(3)} N·m<small>支點左邊的重量：${api.math('\\tau=mgr')}</small>`);
        b('lever-b2', `Σ順時針 = ${P.cw.toFixed(3)} N·m<small>支點右邊的重量</small>`);
        b('lever-b3', `合力矩 = ${P.bal ? '0' : `${Math.abs(P.net).toFixed(3)} N·m`}<small>${P.bal ? '平衡' : `${P.net > 0 ? '順' : '逆'}時針；α = τ/I = ${Math.abs(P.alpha).toFixed(2)} rad/s²`}</small>`);
        const Nsup = P.all.reduce((s, it) => s + it.F, 0);
        b('lever-b4', `${P.bal ? '平衡（水平靜止）' : '不平衡（會轉動）'}<small>${P.bal ? `合力也為零：支點向上的力 = 總重 = ${Nsup.toFixed(2)} N` : '調整位置或質量，使 Σ順 = Σ逆'}</small>`);
        api.$('lever-b4').classList.toggle('warning', !P.bal);
        let sc, bars, gr;
        if (compact) {
          sc = { x: 6, y: 6, w: w - 12, h: 330 + Math.max(0, P.all.length - 1) * 40 };
          bars = { x: 6, y: sc.y + sc.h + 8, w: w - 12, h: 200 };
          gr = { x: 6, y: bars.y + bars.h + 8, w: w - 12, h: h - bars.y - bars.h - 22 };
        } else {
          const sw = Math.round(w * 0.62);
          sc = { x: 8, y: 8, w: sw, h: h - 16 };
          bars = { x: sw + 20, y: 8, w: w - sw - 28, h: Math.round(h * 0.42) };
          gr = { x: sw + 20, y: bars.y + bars.h + 10, w: w - sw - 28, h: h - bars.h - 26 };
        }
        ctx.save(); ctx.beginPath(); ctx.rect(sc.x, sc.y, sc.w, sc.h); ctx.clip();
        drawBalance(api, ctx, P, phi, sc, compact);
        ctx.restore();
        drawTorqueBars(ctx, P, bars, compact);
        drawNetVsX(api, ctx, P, gr, compact);
      } else if (mode === 'angle') {
        api.$('lever-b4').classList.remove('warning');
        const P = angleParams(api);
        api.setText('lever-r-out', `${(P.r * 100).toFixed(0)} cm`);
        api.setText('lever-F-out', `${P.F.toFixed(0)} N`);
        api.setText('lever-th-out', `${P.th.toFixed(0)}°`);
        b('lever-b1', `τ = ${P.tau.toFixed(2)} N·m<small>${api.math('\\tau=rF\\sin\\theta')}</small>`);
        b('lever-b2', `力臂 d = ${(P.d * 100).toFixed(1)} cm<small>${api.math('d=r\\sin\\theta')}：轉軸到作用線的垂直距離</small>`);
        b('lever-b3', `F sinθ = ${P.Fperp.toFixed(1)} N<small>垂直於桿的分量才產生力矩；F cosθ = ${num(P.Fpar, 1)} N</small>`);
        b('lever-b4', `rF = ${(P.r * P.F).toFixed(2)} N·m<small>θ = 90° 時的最大力矩；目前 ${(Math.sin(P.rad) * 100).toFixed(0)}%</small>`);
        let sc, gr;
        if (compact) { sc = { x: 6, y: 6, w: w - 12, h: 520 }; gr = { x: 6, y: sc.y + sc.h + 8, w: w - 12, h: h - sc.h - 26 }; }
        else { const sw = Math.round(w * 0.6); sc = { x: 8, y: 8, w: sw, h: h - 16 }; gr = { x: sw + 20, y: 8, w: w - sw - 28, h: h - 16 }; }
        ctx.save(); ctx.beginPath(); ctx.rect(sc.x, sc.y, sc.w, sc.h); ctx.clip();
        drawAngle(api, ctx, P, sc, compact);
        ctx.restore();
        drawAngleGraph(ctx, P, gr, compact);
      } else {
        api.$('lever-b4').classList.remove('warning');
        const P = classParams(api);
        api.setText('lever-W-out', `${P.W.toFixed(0)} N`);
        api.setText('lever-dE-out', `${P.dE.toFixed(0)} cm`);
        api.setText('lever-dL-out', `${P.dL.toFixed(0)} cm`);
        const order = { 1: '施力－支點－抗力', 2: '支點－抗力－施力', 3: '支點－施力－抗力' }[P.cls];
        b('lever-b1', `第${'一二三'[P.cls - 1]}類槓桿<small>${EXAMPLES[P.ex].name}：${order}</small>`);
        b('lever-b2', `所需施力 = ${P.FE.toFixed(1)} N<small>${api.math('F\\,d_{\\text{施}}=W\\,d_{\\text{抗}}')}</small>`);
        b('lever-b3', `MA = ${P.MA.toFixed(2)}<small>${api.math('MA=\\dfrac{W}{F}=\\dfrac{d_{\\text{施}}}{d_{\\text{抗}}}')}</small>`);
        b('lever-b4', `${P.MA > 1.001 ? '省力' : P.MA < 0.999 ? '費力' : '等力'}<small>抗力移動 1 cm，施力端要移動 ${(1 / P.dL * P.dE).toFixed(2)} cm</small>`);
        let s1, s2, gr;
        if (compact) {
          s1 = { x: 6, y: 6, w: w - 12, h: 300 };
          s2 = { x: 6, y: s1.y + s1.h + 8, w: w - 12, h: 250 };
          gr = { x: 6, y: s2.y + s2.h + 8, w: w - 12, h: h - s2.y - s2.h - 22 };
        } else {
          const sw = Math.round(w * 0.58);
          s1 = { x: 8, y: 8, w: sw, h: Math.round(h * 0.52) };
          s2 = { x: 8, y: s1.y + s1.h + 10, w: sw, h: h - s1.h - 26 };
          gr = { x: sw + 20, y: 8, w: w - sw - 28, h: h - 16 };
        }
        drawClassLever(api, ctx, P, s1, compact);
        ctx.save(); ctx.beginPath(); ctx.rect(s2.x, s2.y, s2.w, s2.h); ctx.clip();
        drawExample(api, ctx, P, s2, compact);
        ctx.restore();
        drawClassGraph(ctx, P, gr, compact);
      }
    }
  };
})();
