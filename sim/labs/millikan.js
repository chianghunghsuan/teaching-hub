// 密立坎油滴實驗：水平平行板（間距 d、電壓 V）之間的帶電油滴，從顯微鏡（目鏡刻度）觀察。
// 物理：
//   油滴半徑 r ≈ 1 μm，質量 m = (4/3)πr³ρ（ρ_油 = 900 kg/m³）；可選擇扣除空氣浮力（ρ_空氣 = 1.2 kg/m³）。
//   空氣阻力用斯托克斯定律 f = 6πηrv（η = 1.8×10⁻⁵ Pa·s）。油滴的「鬆弛時間」m/(6πηr) ≈ 10⁻⁵ s，
//   所以任何時刻都以終端速度運動：v = (mg − qE)/(6πηr)（向下為正；油滴帶負電、上板接正極，電力向上）。
//   布朗運動：每一步加上隨機位移，方均根 √(2DΔt)，D = kT/(6πηr)（T = 293 K）。
// 平衡法：調 V 使 v = 0 → qE = mg → q = mgd/V（m 由先前測得的半徑算出，含約 0.4% 的半徑測量誤差）。
// 終端速度法：關電場測下落速度 v₁ → r = √(9ηv₁/(2ρg))；開電場測上升速度 v₂ → q = 6πηr(v₁ + v₂)d/V。
// 電量 q = n e，e = 1.602×10⁻¹⁹ C；多次測量的結果聚集在 e 的整數倍附近。
// 簡化：忽略斯托克斯定律在 r ~ 1 μm 時約 7% 的修正（坎寧安修正）；顯微鏡影像已轉正。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'millikan';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU2 = 2 * Math.PI;
  const G = 9.8, ETA = 1.8e-5, RHO = 900, RHO_AIR = 1.2, E0 = 1.602e-19, KB = 1.381e-23, TEMP = 293;
  const D_PLATE = 5e-3;                   // 板距 5.0 mm
  const VIEW = 0.35e-3;                   // 視野半徑 0.35 mm
  const DIV = 0.05e-3;                    // 目鏡刻度：每小格 0.05 mm
  const TIME_DIST = 0.2e-3;               // 計時距離：4 小格
  const C = {
    W: '#be123c', Fe: '#9f1239', drag: '#e11d48', buoy: '#fb7185', v: '#15803d', E: '#ea580c', q: '#7c3aed',
    ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b', pos: '#dc2626', neg: '#2563eb', time: '#0891b2'
  };

  const S = { drop: null, y: 0, x: 0, trail: [], last: null, fieldOn: true, timer: null, points: [], msg: '', msgUntil: 0, preset: 'mk-p-balance', mode: null };

  // ---------- 格式 ----------
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v, d = 2) {
    if (!isFinite(v)) return '∞';
    if (Math.abs(v) < 1e-40) return '0';
    let e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e;
    if (Math.abs(Number(m.toFixed(d))) >= 10) { m /= 10; e += 1; }
    return `${m.toFixed(d).replace('-', '−')} × 10${String(e).split('').map(c => SUP[c]).join('')}`;
  }
  const mms = v => `${(Math.abs(v) * 1e3).toFixed(4)} mm/s`;
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
  }
  function gauss() { let u = 0, v = 0; while (u === 0) u = Math.random(); while (v === 0) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU2 * v); }

  // ---------- 物理 ----------
  const rhoEff = buoy => RHO - (buoy ? RHO_AIR : 0);
  const massOf = (r, buoy) => (4 / 3) * Math.PI * r ** 3 * rhoEff(buoy);
  function forces(drop, V, fieldOn, buoy) {
    const m = (4 / 3) * Math.PI * drop.r ** 3 * RHO;
    const W = m * G, B = buoy ? (4 / 3) * Math.PI * drop.r ** 3 * RHO_AIR * G : 0;
    const E = fieldOn ? V / D_PLATE : 0;
    const Fe = drop.n * E0 * E;
    const k = 6 * Math.PI * ETA * drop.r;
    const v = (W - B - Fe) / k;                       // 向下為正
    return { m, W, B, E, Fe, k, v, drag: -k * v, vFree: (W - B) / k };
  }
  const vBalance = (drop, buoy) => massOf(drop.r, buoy) * G * D_PLATE / (drop.n * E0);

  function randomDrop(buoy) {
    for (let tries = 0; tries < 50; tries++) {
      const r = (0.55 + Math.random() * 0.4) * 1e-6;
      const ok = [];
      for (let n = 1; n <= 9; n++) { const Vb = massOf(r, buoy) * G * D_PLATE / (n * E0); if (Vb >= 60 && Vb <= 560) ok.push(n); }
      if (!ok.length) continue;
      const n = ok[Math.floor(Math.random() * Math.min(ok.length, 3))];
      // 平衡法所用的半徑（事先以終端速度測得）：含約 0.4% 的測量誤差（q ∝ r³，約 1.2%）
      return { r, n, rMeas: r * (1 + 0.004 * gauss()), v1: null, v2: null, V2: null };
    }
    return { r: 0.8e-6, n: 3, rMeas: 0.8e-6, v1: null, v2: null, V2: null };
  }

  function say(api, msg, sec = 5) { S.msg = msg; S.msgUntil = api.time + sec; S.msgWall = performance.now() + sec * 1000; }

  function newDrop(api, mode) {
    S.drop = randomDrop(api.$('mk-buoy').checked);
    S.x = (Math.random() - 0.5) * 0.12e-3;
    S.y = mode === 'terminal' ? -0.26e-3 : (Math.random() - 0.5) * 0.1e-3;
    S.trail = [];
    S.timer = null;
    if (mode === 'terminal') S.fieldOn = false;
  }

  // 起始電壓：平衡電壓的約 85%（取整十伏），油滴一開始緩慢下降，讓學生自己調到懸停
  function startVoltage(api) {
    const Vb = vBalance(S.drop, api.$('mk-buoy').checked);
    api.$('mk-v').value = String(Math.max(10, Math.min(600, Math.round(Vb * 0.85 / 10) * 10)));
  }

  function addPoint(q, method) {
    S.points.push({ q, method, n: S.drop.n });
    if (S.points.length > 60) S.points.shift();
  }

  // 由資料推估 e：在 1.0–2.6 (×10⁻¹⁹ C) 間找「讓每個 q/e 都接近整數」的最大 e，再以 Σq/Σn 修正
  function estimateE(pts) {
    if (pts.length < 3) return null;
    const qs = pts.map(p => p.q);
    for (let e = 2.6e-19; e >= 1.0e-19; e -= 0.002e-19) {
      let s = 0, bad = false;
      for (const q of qs) { const n = Math.round(q / e); if (n < 1) { bad = true; break; } s += (q / e - n) ** 2; }
      if (bad) continue;
      if (Math.sqrt(s / qs.length) < 0.09) {
        const ns = qs.map(q => Math.round(q / e));
        return { e: qs.reduce((a, b) => a + b, 0) / ns.reduce((a, b) => a + b, 0), ns };
      }
    }
    return null;
  }

  // ---------- 時間推進 ----------
  function step(api, P, F, now) {
    let dt = S.last === null ? 0 : now - S.last;
    S.last = now;
    if (dt < 0) dt = 0;
    dt = Math.min(dt, 0.1);
    if (dt <= 0) return;
    const brown = api.$('mk-brown').checked;
    const D = KB * TEMP / F.k;
    const sd = brown ? Math.sqrt(2 * D * dt) : 0;
    S.y += F.v * dt + sd * gauss();
    S.x += sd * gauss();
    if (Math.abs(S.x) > 0.22e-3) S.x = Math.sign(S.x) * 0.44e-3 - S.x;
    S.trail.push({ t: now, x: S.x, y: S.y });
    while (S.trail.length && S.trail[0].t < now - 1.6) S.trail.shift();
    // 終端速度法的自動計時
    if (P.mode === 'terminal') {
      const T = S.timer;
      if (!T || T.field !== S.fieldOn || T.V !== P.V) {
        S.timer = { field: S.fieldOn, V: P.V, y0: S.y, t0: now, done: false, lost: false };
      } else if (!T.done && !T.lost) {
        const dy = S.y - T.y0, el = now - T.t0;
        if (Math.abs(S.y) > VIEW * 0.97) { T.lost = true; say(api, '油滴離開視野，計時中斷：按「拉回視野中央」再量一次'); }
        else if (Math.abs(dy) >= TIME_DIST || el >= 15) {
          T.done = true; T.v = dy / el; T.el = el; T.dy = dy;
          if (!S.fieldOn) {
            if (T.v > 0) { S.drop.v1 = T.v; say(api, `量得下落終端速度 v₁ = ${mms(T.v)}（${(Math.abs(dy) / DIV).toFixed(1)} 格 / ${el.toFixed(2)} s）`, 6); }
          } else { S.drop.v2 = -T.v; S.drop.V2 = P.V; say(api, `量得電場中速度 v₂ = ${mms(T.v)} ${T.v < 0 ? '向上' : '向下'}（${(Math.abs(dy) / DIV).toFixed(1)} 格 / ${el.toFixed(2)} s）`, 6); }
        }
      }
    }
  }

  // ---------- 顯微鏡視野 ----------
  function drawScope(api, ctx, r, P, F, now, compact) {
    panel(ctx, r);
    text(ctx, compact ? '顯微鏡視野（每小格 0.05 mm）' : '顯微鏡目鏡視野（影像已轉正；每小格 0.05 mm）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const bottomRoom = compact ? 58 : 40;
    const R = Math.min(r.w - 24, r.h - 34 - bottomRoom) / 2;
    const cx = r.x + r.w / 2, cy = r.y + 30 + (r.h - 30 - bottomRoom) / 2;
    const k = R / VIEW;                                // px / m
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU2); ctx.clip();
    const bg = ctx.createRadialGradient(cx - R * 0.3, cy, R * 0.1, cx, cy, R);
    bg.addColorStop(0, '#16233d'); bg.addColorStop(1, '#0b1220');
    ctx.fillStyle = bg; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    // 刻度：水平線每 0.05 mm，每 0.1 mm 較亮並標數字（小格數）
    for (let i = -7; i <= 7; i++) {
      const y = cy + i * DIV * k, major = i % 2 === 0;
      ctx.strokeStyle = major ? 'rgba(203,213,225,.42)' : 'rgba(203,213,225,.2)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - R * 0.62, y); ctx.lineTo(cx + R * 0.62, y); ctx.stroke();
      if (major && Math.abs(i) <= 6) text(ctx, `${i}`.replace('-', '−'), cx - R * 0.62 - 6, y, 'rgba(226,232,240,.75)', { size: 12, align: 'right' });
    }
    ctx.strokeStyle = 'rgba(203,213,225,.32)';
    ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // 計時區間
    const T = S.timer;
    if (P.mode === 'terminal' && T && !T.lost) {
      const y0 = cy + T.y0 * k, y1 = cy + (T.y0 + Math.sign(F.v || 1) * TIME_DIST) * k;
      ctx.strokeStyle = 'rgba(34,211,238,.8)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx - R * 0.5, y0); ctx.lineTo(cx + R * 0.5, y0); ctx.stroke();
      if (!T.done) { ctx.beginPath(); ctx.moveTo(cx - R * 0.5, y1); ctx.lineTo(cx + R * 0.5, y1); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    // 軌跡與油滴（散射光的亮點；大小非真實比例）
    for (let i = 1; i < S.trail.length; i++) {
      const a = S.trail[i - 1], b = S.trail[i], age = now - b.t;
      ctx.strokeStyle = `rgba(254,240,138,${0.35 * Math.max(0, 1 - age / 1.6)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + a.x * k, cy + a.y * k); ctx.lineTo(cx + b.x * k, cy + b.y * k); ctx.stroke();
    }
    const dx = cx + S.x * k, dy = cy + S.y * k;
    if (Math.abs(S.y) < VIEW) {
      const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, 11);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(254,240,138,.9)'); g.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx, dy, 11, 0, TAU2); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, TAU2); ctx.stroke();
    // 視野外指示
    if (Math.abs(S.y) >= VIEW) {
      const up = S.y < 0;
      text(ctx, up ? '↑ 油滴在視野上方' : '↓ 油滴在視野下方', cx, up ? cy - R + 24 : cy + R - 24, '#fca5a5', { size: 14, bold: true, align: 'center' });
    }
    // 狀態列
    const lines = [];
    if (P.mode === 'terminal' && T) {
      const el = (T.done ? T.el : now - T.t0), dist = Math.abs((T.done ? T.dy : S.y - T.y0));
      if (T.lost) lines.push('計時中斷');
      else lines.push(`${T.done ? '計時完成' : '計時中'}：${el.toFixed(2)} s，移動 ${(dist / DIV).toFixed(1)} 格`);
    }
    if (performance.now() < (S.msgWall || 0)) lines.push(S.msg);
    // 文字太長就折行（手機）
    ctx.font = `700 13px ${FONT}`;
    const wrapped = [];
    for (const s of lines) {
      let cur = '';
      for (const ch of s) { if (ctx.measureText(cur + ch).width > r.w - 24 && cur) { wrapped.push(cur); cur = ch; } else cur += ch; }
      wrapped.push(cur);
    }
    if (compact) wrapped.slice(-3).forEach((s, i, a) => text(ctx, s, r.x + 10, r.y + r.h - 12 - (a.length - 1 - i) * 18, C.ink, { size: 13, bold: true, halo: '#fff' }));
    else wrapped.slice(-2).forEach((s, i, a) => { const tw = ctx.measureText(s).width; api.drawSceneLabel(ctx, r.x + r.w / 2 - (tw + 20) / 2, r.y + r.h - 36 - (a.length - 1 - i) * 32, s); });
  }

  // ---------- 裝置示意圖 ----------
  function drawApparatus(api, ctx, r, P, F, compact) {
    panel(ctx, r, '#f8fafc');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    text(ctx, compact ? '裝置示意' : '裝置示意圖（未按比例）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const fieldOn = P.mode === 'balance' || S.fieldOn;
    const x0 = r.x + r.w * (compact ? 0.12 : 0.18), x1 = r.x + r.w * (compact ? 0.74 : 0.7);
    const yt = r.y + r.h * 0.42, yb = r.y + r.h * 0.78, xm = (x0 + x1) / 2;
    // 電場
    if (fieldOn && P.V > 0) {
      ctx.save(); ctx.globalAlpha = 0.3 + 0.7 * Math.min(1, P.V / 500);
      const n = compact ? 3 : 5;
      for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * (x1 - x0) / n; if (Math.abs(x - xm) < 16) continue; api.drawArrow(ctx, x, yt + 8, x, yb - 8, C.E, 0.75); }
      ctx.restore();
    }
    // 光源
    ctx.fillStyle = 'rgba(250,204,21,.22)';
    ctx.beginPath(); ctx.moveTo(x0 - 6, (yt + yb) / 2 - 6); ctx.lineTo(xm, (yt + yb) / 2 - 14); ctx.lineTo(xm, (yt + yb) / 2 + 14); ctx.lineTo(x0 - 6, (yt + yb) / 2 + 6); ctx.fill();
    // 平板（上板中央有小孔）
    ctx.fillStyle = '#334155';
    ctx.fillRect(x0, yt - 7, xm - 5 - x0, 7); ctx.fillRect(xm + 5, yt - 7, x1 - xm - 5, 7);
    ctx.fillRect(x0, yb, x1 - x0, 7);
    text(ctx, '+', x0 - 10, yt - 4, fieldOn ? C.pos : C.muted, { size: 16, bold: true, align: 'center' });
    text(ctx, '−', x0 - 10, yb + 4, fieldOn ? C.neg : C.muted, { size: 16, bold: true, align: 'center' });
    // 電源與開關
    const bx = x1 + (compact ? 18 : 30);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x1, yt - 3); ctx.lineTo(bx, yt - 3); ctx.lineTo(bx, (yt + yb) / 2 - 18); ctx.moveTo(bx, (yt + yb) / 2 + 8); ctx.lineTo(bx, yb + 3); ctx.lineTo(x1, yb + 3); ctx.stroke();
    const sy0 = (yt + yb) / 2 - 18;
    ctx.beginPath(); ctx.moveTo(bx, sy0); ctx.lineTo(fieldOn ? bx : bx + 10, sy0 + 12); ctx.stroke();   // 開關
    ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(bx - 9, sy0 + 13); ctx.lineTo(bx + 9, sy0 + 13); ctx.stroke();
    ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(bx - 5, sy0 + 20); ctx.lineTo(bx + 5, sy0 + 20); ctx.stroke();
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx, sy0 + 20); ctx.lineTo(bx, sy0 + 26); ctx.stroke();
    text(ctx, fieldOn ? `V = ${P.V} V` : (compact ? '斷開 V = 0' : '開關斷開：V = 0'), r.x + r.w - 8, compact ? yb + 22 : yt - 24, fieldOn ? C.ink : C.muted, { size: 13, bold: true, align: 'right', halo: '#f8fafc' });
    // 噴霧器
    const ax = xm, ay = r.y + r.h * 0.2;
    ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.ellipse(ax - 26, ay - 2, 14, 10, 0, 0, TAU2); ctx.fill();
    ctx.fillRect(ax - 14, ay - 4, 14, 5);
    ctx.fillStyle = '#facc15';
    for (let i = 0; i < 6; i++) { const t = i / 6; ctx.beginPath(); ctx.arc(ax + 2 + 6 * Math.sin(i * 2.1), ay + 6 + t * (yt - ay - 12), 1.8, 0, TAU2); ctx.fill(); }
    if (!compact) text(ctx, '噴霧器（油滴摩擦帶電）', ax + 14, ay - 4, C.muted, { size: 13 });
    else text(ctx, '噴霧器', ax + 10, ay - 6, C.muted, { size: 13 });
    // 油滴
    ctx.fillStyle = '#ca8a04'; ctx.beginPath(); ctx.arc(xm, (yt + yb) / 2, 3.5, 0, TAU2); ctx.fill();
    // 顯微鏡（從前方看，畫成指向油滴的鏡筒）
    if (!compact) {
      text(ctx, '光源 →', x0 + 4, (yt + yb) / 2 - 22, '#a16207', { size: 13 });
      text(ctx, `d = ${(D_PLATE * 1e3).toFixed(1)} mm`, x0 + 6, yb + 22, C.axis, { size: 13 });
      text(ctx, '顯微鏡由前方對準兩板之間觀察', x0 + 6, yb + 42, C.muted, { size: 13 });
    } else text(ctx, `d = ${(D_PLATE * 1e3).toFixed(1)} mm`, x0, yb + 20, C.axis, { size: 13 });
    ctx.restore();
  }

  // ---------- 受力圖 ----------
  function drawFBD(api, ctx, r, P, F, compact) {
    panel(ctx, r);
    text(ctx, compact ? '油滴受力' : '油滴受力（等速運動，合力為零）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const cx = r.x + r.w * (compact ? 0.4 : 0.36), cy = r.y + 28 + (r.h - 28) / 2;
    const maxF = Math.max(F.W, F.Fe, Math.abs(F.drag), 1e-30);
    const L = Math.min((r.h - 60) / 2 - 18, compact ? 66 : 90), s = L / maxF;
    const R = compact ? 14 : 18;
    const arrow = (dy, col, label, side, dash) => {
      if (Math.abs(dy) < 3) return;
      const x = cx + side * (compact ? 8 : 10);
      const y0 = cy + Math.sign(dy) * R;
      if (dash) { ctx.save(); ctx.setLineDash([4, 3]); }
      api.drawArrow(ctx, x, y0, x, y0 + dy, col, 1.1);
      if (dash) ctx.restore();
      text(ctx, label, x + side * 8, y0 + dy * 0.6, col, { size: 13, bold: true, align: side > 0 ? 'left' : 'right', halo: '#fff' });
    };
    // 油滴
    ctx.fillStyle = '#fde68a'; ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU2); ctx.fill(); ctx.stroke();
    text(ctx, '−', cx, cy + 1, C.neg, { size: 16, bold: true, align: 'center' });
    arrow(F.W * s, C.W, compact ? 'mg' : '重力 mg', -1);
    if (F.Fe > 0) arrow(-F.Fe * s, C.Fe, compact ? 'qE' : '電力 qE', -1);
    if (Math.abs(F.drag) * s >= 3) arrow(-Math.sign(F.v) * Math.abs(F.drag) * s, C.drag, compact ? 'f' : '阻力 6πηrv', 1, true);
    if (F.B > 0 && !compact) text(ctx, `浮力 = mg 的 ${(F.B / F.W * 100).toFixed(2)}%（太小，畫不出）`, r.x + 10, r.y + r.h - 34, C.buoy, { size: 13 });
    // 速度
    const vx = r.x + r.w * (compact ? 0.82 : 0.78);
    const vlen = Math.max(-L, Math.min(L, F.v / Math.max(F.vFree, 1e-12) * L * 0.8));
    if (Math.abs(vlen) > 3) {
      api.drawArrow(ctx, vx, cy, vx, cy + vlen, C.v, 1.1);
      text(ctx, 'v', vx + 8, cy + vlen * 0.5, C.v, { size: 14, bold: true });
    } else text(ctx, compact ? 'v ≈ 0' : 'v ≈ 0（懸停）', vx, cy, C.v, { size: 13, bold: true, align: 'center' });
    if (!compact) text(ctx, '箭頭長度 ∝ 力的大小', r.x + 10, r.y + r.h - 14, C.muted, { size: 13 });
  }

  // ---------- 電量圖 ----------
  function drawChart(api, ctx, r, compact) {
    panel(ctx, r);
    const pts = S.points;
    const est = estimateE(pts);
    text(ctx, compact ? '測得電量 |q|（×10⁻¹⁹ C）' : '測得的油滴電量 |q|（×10⁻¹⁹ C）', r.x + 10, r.y + 15, C.q, { size: 13, bold: true });
    const pad = { l: 44, r: compact ? 40 : 56, t: 58, b: 44 };
    const nMax = Math.max(6, Math.ceil(Math.max(0, ...pts.map(p => p.q / E0)) + 0.6));
    const yMax = nMax * E0 * 1e19 + 0.4;
    const N = Math.max(10, pts.length);
    const X = i => r.x + pad.l + (r.w - pad.l - pad.r) * (i - 0.5) / N;
    const Y = q => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * q / yMax;
    const x0 = r.x + pad.l, x1 = r.x + r.w - pad.r;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const ys = yMax > 14 ? 4 : 2;
    for (let q = 0; q <= yMax; q += ys) { ctx.beginPath(); ctx.moveTo(x0, Y(q)); ctx.lineTo(x1, Y(q)); ctx.stroke(); text(ctx, `${q}`, x0 - 5, Y(q), C.axis, { size: 12, align: 'right' }); }
    // e 的整數倍
    for (let n = 1; n <= nMax; n++) {
      const y = Y(n * E0 * 1e19);
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(124,58,237,.45)'; ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.restore();
      text(ctx, `${n}e`, x1 + 4, y, C.q, { size: 13, bold: true });
    }
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(x0, Y(0)); ctx.lineTo(x1, Y(0)); ctx.moveTo(x0, Y(0)); ctx.lineTo(x0, Y(yMax)); ctx.stroke();
    const step = N > 20 ? 5 : N > 10 ? 2 : 1;
    for (let i = step; i <= N; i += step) text(ctx, `${i}`, X(i), Y(0) + 12, C.axis, { size: 12, align: 'center' });
    // 直方圖（右側）：看出聚集在整數倍
    const bins = new Map();
    for (const p of pts) { const b = Math.round(p.q * 1e19 / 0.2); bins.set(b, (bins.get(b) || 0) + 1); }
    for (const [b, c] of bins) { ctx.fillStyle = 'rgba(124,58,237,.18)'; ctx.fillRect(x1 - c * 8, Y((b + 0.5) * 0.2) , c * 8, Math.max(2, Y((b - 0.5) * 0.2) - Y((b + 0.5) * 0.2))); }
    // 資料點
    const reveal = api.$('mk-reveal').checked;
    pts.forEach((p, i) => {
      const x = X(i + 1), y = Y(p.q * 1e19), last = i === pts.length - 1;
      ctx.fillStyle = C.q; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (p.method === 'terminal') ctx.rect(x - 4.5, y - 4.5, 9, 9); else ctx.arc(x, y, 5, 0, TAU2);
      ctx.fill(); ctx.stroke();
      if (last) { ctx.strokeStyle = C.q; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU2); ctx.stroke(); }
      if (reveal && N <= 20) text(ctx, `${p.n}`, x, y - 13, C.muted, { size: 12, align: 'center' });
    });
    if (!pts.length) text(ctx, compact ? '按「記錄」或「快速收集」' : '按「記錄這次測量」或「快速收集 20 筆」加入資料點', (x0 + x1) / 2, Y(yMax * 0.55), C.muted, { size: 13, align: 'center', halo: '#fff' });
    // 結論
    let msg;
    if (est) msg = `${compact ? '' : `${pts.length} 筆資料都接近同一數的整數倍 → `}e ≈ ${sci(est.e, 3)} C`;
    else msg = pts.length < 3 ? (compact ? '至少 3 筆才能找公因數' : '至少需要 3 筆資料才能找出共同的「最小單位」') : '資料誤差太大，找不到明確的公因數';
    api.drawSceneLabel(ctx, r.x + 8, r.y + 26, msg);
    text(ctx, compact ? '● 平衡法 ■ 終端速度法（x：第幾次）' : '橫軸：第幾次測量　● 平衡法　■ 終端速度法　右側淺紫 = 分布', compact ? r.x + 10 : x1, r.y + r.h - 12, C.muted, { size: 13, align: compact ? 'left' : 'right' });
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>密立坎油滴實驗</h2>
  <p class="module-copy">帶電油滴在兩平行板間受重力、電力與空氣阻力 <span data-latex="f=6\pi\eta rv"></span>。平衡法：調電壓使油滴懸停，<span data-latex="qE=mg\Rightarrow q=\dfrac{mgd}{V}"></span>；終端速度法：由下落速度求半徑 <span data-latex="r=\sqrt{\dfrac{9\eta v_1}{2\rho g}}"></span>，再由電場中的速度求 q。測很多顆油滴，電量總是 e 的整數倍。</p></div>
  <div class="legend"><span class="red"><i class="dot"></i>重力、電力、阻力</span><span class="green"><i class="dot"></i>速度 v</span><span class="orange"><i class="dot"></i>電場 E</span><span class="purple"><i class="dot"></i>測得電量 q</span><span style="color:#ca8a04"><i class="dot" style="background:#facc15"></i>油滴（散射光）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="mk-b1">油滴<small></small></div>
  <div class="badge" id="mk-b2">E<small></small></div>
  <div class="badge" id="mk-b3">v<small></small></div>
  <div class="badge" id="mk-b4">q<small></small></div>
</div>
<div class="plot-wrap"><canvas id="mk-canvas" role="img" aria-label="密立坎油滴實驗：左側為裝置示意圖與油滴受力圖，中間為顯微鏡目鏡視野中移動的油滴與刻度，右側為每次測得的油滴電量，聚集在基本電荷 e 的整數倍附近。"></canvas></div>
<div class="presets">
  <button type="button" class="preset" id="mk-new">換一顆油滴</button>
  <button type="button" class="preset" id="mk-field">電場：開</button>
  <button type="button" class="preset" id="mk-auto">自動找平衡電壓</button>
  <button type="button" class="preset" id="mk-record">記錄這次測量</button>
  <button type="button" class="preset" id="mk-center">拉回視野中央</button>
</div>
<div class="controls">
  <div class="control"><label for="mk-mode">測量方法</label>
    <select id="mk-mode"><option value="balance" selected>平衡法（懸停）</option><option value="terminal">終端速度法（量兩個速度）</option></select></div>
  <div class="control"><label for="mk-v">兩板電壓 V：<span id="mk-v-out">300 V</span></label>
    <input id="mk-v" type="range" min="0" max="600" step="1" value="300"></div>
  <div class="control"><label for="mk-speed">播放速度：<span id="mk-speed-out">1.00x</span></label>
    <input id="mk-speed" type="range" min="0.1" max="5" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="mk-p-balance">平衡法</button>
  <button type="button" class="preset" id="mk-p-terminal">終端速度法</button>
  <button type="button" class="preset" id="mk-p-many">快速收集 20 筆</button>
  <button type="button" class="preset" id="mk-p-clear">清除紀錄</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="mk-brown" checked>布朗運動（空氣分子碰撞造成的隨機抖動）</label>
  <label class="check"><input type="checkbox" id="mk-buoy">考慮空氣浮力</label>
  <label class="check"><input type="checkbox" id="mk-reveal">顯示真實的 n（教師用）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>「平衡法」：油滴帶負電、上板接正極，電力向上。先看油滴往下飄，慢慢加大電壓直到它停在刻度上不動（可按「自動找平衡電壓」），此時 qE = mg，<span data-latex="q=\dfrac{mgd}{V}"></span>，按「記錄」。換幾顆油滴重複，右圖的點只落在 1e、2e、3e…的虛線附近，從來不會在 1.5e。「終端速度法」：先關電場，油滴很快達到終端速度，由 mg = 6πηrv₁ 求出半徑；再開電場讓它上升，量 v₂，得 <span data-latex="q=\dfrac{6\pi\eta r(v_1+v_2)d}{V}"></span>（畫面會自動計時 4 小格）。</p>
  <p><strong>強調：</strong>密立坎不知道每顆油滴帶幾個電子，他是從大量數據發現電量有「最小單位」e = 1.60 × 10⁻¹⁹ C，證明電荷是量子化的。油滴質量約 10⁻¹⁵ kg，所以要用 r 約 1 μm 的極小油滴、數百伏特的電壓；布朗運動造成的抖動也是真實存在的測量誤差來源。</p>
  <p><strong>簡化：</strong>油滴達到終端速度只需約 10⁻⁵ s，因此一直以終端速度運動；忽略斯托克斯定律在 r ~ 1 μm 時約 7% 的修正（密立坎當年有做這項修正）。平衡法所用的半徑視為事先測得，含約 0.4% 誤差（電量誤差約 1%）；顯微鏡影像已轉正，油滴亮點大小不是真實比例。</p>
</section>
<style>#mk-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#mk-canvas{height:1060px;min-height:1040px}}</style>`,

    init(api) {
      const mode = () => api.$('mk-mode').value;
      const mark = id => {
        S.preset = id;
        for (const b of ['mk-p-balance', 'mk-p-terminal']) { api.$(b).classList.toggle('active', b === id); api.$(b).setAttribute('aria-pressed', String(b === id)); }
      };
      newDrop(api, 'balance');
      startVoltage(api);
      api.$('mk-new').addEventListener('click', () => { newDrop(api, mode()); say(api, mode() === 'terminal' ? '新油滴：先關電場量 v₁，再開電場量 v₂' : '新油滴：調整電壓使它懸停'); api.redraw(); });
      api.$('mk-field').addEventListener('click', () => {
        if (mode() !== 'terminal') { say(api, '平衡法時電場一直開著；切到「終端速度法」才能開關電場'); api.redraw(); return; }
        S.fieldOn = !S.fieldOn; api.redraw();
      });
      api.$('mk-auto').addEventListener('click', () => {
        const Vb = vBalance(S.drop, api.$('mk-buoy').checked);
        api.$('mk-v').value = String(Math.round(Vb));
        if (mode() === 'terminal') S.fieldOn = true;
        say(api, Vb > 600 ? '平衡電壓超過 600 V：換一顆油滴' : `已設為 ${Math.round(Vb)} V（電壓刻度只到 1 V，仍可能有極慢的漂移）`);
        api.redraw();
      });
      api.$('mk-center').addEventListener('click', () => { S.y = 0; S.x = 0; S.trail = []; S.timer = null; api.redraw(); });
      api.$('mk-record').addEventListener('click', () => {
        const buoy = api.$('mk-buoy').checked, V = api.number('mk-v');
        if (mode() === 'balance') {
          const F = forces(S.drop, V, true, buoy);
          if (V <= 0 || Math.abs(F.v) > 0.02 * F.vFree) {
            say(api, `還沒平衡：油滴仍在${F.v > 0 ? '下降' : '上升'}，請${F.v > 0 ? '加大' : '減小'}電壓`);
          } else {
            const q = massOf(S.drop.rMeas, buoy) * G * D_PLATE / V;
            addPoint(q, 'balance');
            say(api, `記錄：q = mgd/V = ${sci(q)} C = ${(q / E0).toFixed(2)} e`, 6);
          }
        } else {
          const d = S.drop;
          if (!d.v1) say(api, '先關閉電場，讓油滴下落 4 小格，量出終端速度 v₁');
          else if (d.v2 === null) say(api, '再開啟電場，量出電場中的速度 v₂');
          else {
            const r = Math.sqrt(9 * ETA * d.v1 / (2 * rhoEff(buoy) * G));
            const q = 6 * Math.PI * ETA * r * (d.v1 + d.v2) * D_PLATE / d.V2;
            if (!(q > 0)) say(api, '電量算出來不合理：電場中的速度太小或方向不對，請調大電壓再量一次 v₂');
            else { addPoint(q, 'terminal'); say(api, `記錄：r = ${(r * 1e6).toFixed(3)} μm，q = ${sci(q)} C = ${(q / E0).toFixed(2)} e`, 6); }
          }
        }
        api.redraw();
      });
      api.$('mk-p-balance').addEventListener('click', () => {
        api.$('mk-mode').value = 'balance'; newDrop(api, 'balance'); startVoltage(api); mark('mk-p-balance');
        say(api, '平衡法：調整電壓使油滴懸停，再按「記錄」'); api.redraw();
      });
      api.$('mk-p-terminal').addEventListener('click', () => {
        api.$('mk-mode').value = 'terminal'; api.$('mk-v').value = '500'; newDrop(api, 'terminal'); mark('mk-p-terminal');
        say(api, '電場已關：油滴下落，自動計時 4 小格量 v₁'); api.redraw();
      });
      api.$('mk-p-many').addEventListener('click', () => {
        // 模擬 20 顆油滴的平衡法測量：電壓只能調到 1 V，半徑有約 0.4% 的測量誤差
        const buoy = api.$('mk-buoy').checked, keep = S.drop;
        for (let i = 0; i < 20; i++) {
          S.drop = randomDrop(buoy);
          const V = Math.round(vBalance(S.drop, buoy));
          addPoint(massOf(S.drop.rMeas, buoy) * G * D_PLATE / V, 'balance');
        }
        S.drop = keep;
        say(api, '已加入 20 筆平衡法測量：看它們聚集在哪幾條虛線', 6); api.redraw();
      });
      api.$('mk-p-clear').addEventListener('click', () => { S.points = []; api.redraw(); });
      api.$('mk-mode').addEventListener('change', () => {
        mark(mode() === 'terminal' ? 'mk-p-terminal' : 'mk-p-balance');
        S.timer = null; S.drop.v1 = null; S.drop.v2 = null;
        S.fieldOn = mode() !== 'terminal';
      });
      mark('mk-p-balance');
    },

    playback(api) { return api.number('mk-speed'); },

    reset(api) { S.last = null; S.y = api.$('mk-mode').value === 'terminal' ? -0.26e-3 : 0; S.x = 0; S.trail = []; S.timer = null; },

    draw(api) {
      const now = api.time;
      if (S.last !== null && now < S.last) { S.last = null; S.trail = []; S.timer = null; }
      const P = { mode: api.$('mk-mode').value, V: api.number('mk-v') };
      if (P.mode !== 'terminal') S.fieldOn = true;
      const buoy = api.$('mk-buoy').checked;
      const fieldOn = S.fieldOn;
      const F = forces(S.drop, P.V, fieldOn, buoy);
      step(api, P, F, now);

      // 介面
      api.setText('mk-v-out', `${P.V} V${P.mode === 'terminal' && !fieldOn ? '（電場關閉中）' : ''}`);
      api.setText('mk-speed-out', `${api.number('mk-speed').toFixed(2)}x${api.number('mk-speed') === 1 ? '（真實時間）' : ''}`);
      const fb = api.$('mk-field');
      fb.textContent = P.mode === 'terminal' ? (fieldOn ? '電場：開（按此關閉）' : '電場：關（按此開啟）') : '電場：開';
      fb.classList.toggle('active', P.mode === 'terminal' && fieldOn);

      const d = S.drop;
      const mMeas = massOf(d.rMeas, buoy);
      if (P.mode === 'balance') {
        api.$('mk-b1').innerHTML = `油滴 r = ${(d.rMeas * 1e6).toFixed(3)} μm，m = ${sci(mMeas)} kg<small>半徑事先由終端速度測得；${api.math('m=\\tfrac43\\pi r^3\\rho')}，ρ = 900 kg/m³${buoy ? '（扣除空氣浮力）' : ''}；mg = ${sci(mMeas * G)} N</small>`;
      } else {
        const r1 = d.v1 ? Math.sqrt(9 * ETA * d.v1 / (2 * rhoEff(buoy) * G)) : null;
        api.$('mk-b1').innerHTML = r1 ? `由 v₁ 求得 r = ${(r1 * 1e6).toFixed(3)} μm<small>${api.math('mg=6\\pi\\eta rv_1\\Rightarrow r=\\sqrt{\\dfrac{9\\eta v_1}{2\\rho g}}')}；m = ${sci(massOf(r1, buoy))} kg</small>`
          : `油滴半徑 r：待測<small>關閉電場，量下落的終端速度 v₁ 就能求 r：${api.math('r=\\sqrt{9\\eta v_1/(2\\rho g)}')}</small>`;
      }
      api.$('mk-b2').innerHTML = `電場 E = V/d = ${fieldOn ? sci(P.V / D_PLATE) : '0'} V/m<small>V = ${fieldOn ? P.V : 0} V，d = ${(D_PLATE * 1e3).toFixed(1)} mm；油滴帶負電、上板接正極 → 電力 qE 向上</small>`;
      const dir = Math.abs(F.v) < 0.002 * F.vFree ? '（懸停）' : F.v > 0 ? '↓ 下降' : '↑ 上升';
      api.$('mk-b3').innerHTML = `油滴速度 v = ${mms(F.v)} ${dir}<small>等速：${api.math('mg=qE+6\\pi\\eta rv')}（向下為正）；只有重力時 v = ${mms(F.vFree)}</small>`;
      if (P.mode === 'balance') {
        const q = P.V > 0 ? mMeas * G * D_PLATE / P.V : Infinity;
        const bal = Math.abs(F.v) <= 0.02 * F.vFree;
        api.$('mk-b4').innerHTML = `${bal ? '平衡！' : '若平衡：'}q = mgd/V = ${sci(q)} C<small>${api.math('q=\\dfrac{mgd}{V}')}＝ ${(q / E0).toFixed(2)} e${bal ? '：按「記錄這次測量」' : '（尚未懸停，數值不準）'}</small>`;
      } else {
        const v1 = d.v1 ? mms(d.v1) : '?', v2 = d.v2 !== null ? `${mms(d.v2)}${d.v2 < 0 ? '（向下）' : ''}` : '?';
        let qs = '';
        if (d.v1 && d.v2 !== null) {
          const r1 = Math.sqrt(9 * ETA * d.v1 / (2 * rhoEff(buoy) * G));
          const q = 6 * Math.PI * ETA * r1 * (d.v1 + d.v2) * D_PLATE / d.V2;
          qs = `q = ${sci(q)} C = ${(q / E0).toFixed(2)} e`;
        }
        api.$('mk-b4').innerHTML = `${qs || `v₁ = ${v1}，v₂ = ${v2}`}<small>${api.math('q=\\dfrac{6\\pi\\eta r(v_1+v_2)d}{V}')}${qs ? `；v₁ = ${v1}，v₂ = ${v2}（↑ 為正）` : '（v₂ 以向上為正）'}</small>`;
      }

      // 版面
      const { ctx, w, h } = api.resizeCanvas(api.$('mk-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680, pad = 10;
      let rA, rB, rM, rQ;
      if (compact) {
        rM = { x: pad, y: pad, w: w - 2 * pad, h: Math.min(w + 40, 410) };
        const hw = Math.round((w - 3 * pad) * 0.55);
        rA = { x: pad, y: rM.y + rM.h + pad, w: hw, h: 230 };
        rB = { x: 2 * pad + hw, y: rA.y, w: w - 3 * pad - hw, h: 230 };
        rQ = { x: pad, y: rA.y + rA.h + pad, w: w - 2 * pad, h: Math.max(300, h - (rA.y + rA.h + pad) - 56) };
      } else {
        const lw = Math.round(w * 0.28), mw = Math.round(Math.min(w * 0.36, h + 20));
        const ah = Math.round((h - 3 * pad) * 0.5);
        rA = { x: pad, y: pad, w: lw, h: ah };
        rB = { x: pad, y: 2 * pad + ah, w: lw, h: h - 3 * pad - ah };
        rM = { x: 2 * pad + lw, y: pad, w: mw, h: h - 2 * pad };
        rQ = { x: 3 * pad + lw + mw, y: pad, w: w - 4 * pad - lw - mw, h: h - 2 * pad };
      }
      drawApparatus(api, ctx, rA, P, F, compact);
      drawFBD(api, ctx, rB, P, F, compact);
      drawScope(api, ctx, rM, P, F, now, compact);
      drawChart(api, ctx, rQ, compact);
    }
  };

  window.SIM_PLUGINS[ID] = plugin;
})();
