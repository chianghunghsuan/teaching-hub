// 密立坎油滴實驗：水平平行板（間距 d、電壓 V）之間的帶電油滴，從顯微鏡（目鏡刻度）觀察。
// 物理：
//   油滴半徑 r ≈ 1 μm，質量 m = (4/3)πr³ρ（ρ_油 = 900 kg/m³）；可選擇扣除空氣浮力（ρ_空氣 = 1.2 kg/m³）。
//   空氣阻力用斯托克斯定律 f = 6πηrv（η = 1.8×10⁻⁵ Pa·s）。油滴的「鬆弛時間」m/(6πηr) ≈ 10⁻⁵ s，
//   所以任何時刻都以終端速度運動：v = (mg − qE)/(6πηr)（向下為正；油滴帶負電、上板接正極，電力向上）。
//   布朗運動：每一步加上隨機位移，方均根 √(2DΔt)，D = kT/(6πηr)（T = 293 K）。
// 平衡法：調 V 使 v = 0 → qE = mg → q = mgd/V（m 由先前測得的半徑算出，含約 0.4% 的半徑測量誤差）。
// 終端速度法：關電場測下落速度 v₁ → r = √(9ηv₁/(2ρg))；開電場測上升速度 v₂ → q = 6πηr(v₁ + v₂)d/V。
// X 光法：同一顆油滴照 X 光後帶電量改變 Δn 個 e，電場中的速度跟著跳 Δn·eE/(6πηr)；
//   因此速度只會出現在等間隔的幾個值，不必知道油滴質量就能看出電荷有最小單位。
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
  const TIME_DIST = 0.4e-3;               // 計時距離：8 小格
  const TOP = -0.25e-3;                   // 終端速度法的起點
  const STRIP = 30;                       // 速度紀錄圖的時間長度（s）
  const C = {
    W: '#be123c', Fe: '#9f1239', drag: '#e11d48', buoy: '#fb7185', v: '#15803d', E: '#ea580c', q: '#7c3aed',
    ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b', pos: '#dc2626', neg: '#2563eb', time: '#0891b2'
  };

  const S = { drops: [], drop: null, trail: [], cam: 0, cum: 0, strip: [], segs: [], stripV: null, autoZap: true, auto: false, recorded: false, zapWall: -1e9, scope: null, steps: '',
    last: null, clock: 0, fieldOn: true, timer: null, points: [], msg: '', msgWall: 0 };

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

  // 半徑 rMeas：事先以終端速度測得，含約 0.4% 的測量誤差（q ∝ r³，約 1.2%）
  const makeDrop = (r, n) => ({ r, n, rMeas: r * (1 + 0.004 * gauss()), x: 0, y: 0, v1: null, v2: null, V2: null, a1: { s: 0, t: 0, k: 0 }, a2: { s: 0, t: 0, k: 0 } });
  // 同一個速度量很多次：總距離 ÷ 總時間，布朗運動的影響會互相抵消
  const average = (a, dy, el) => { a.s += dy; a.t += el; a.k += 1; return a.s / a.t; };
  const none = () => ({ s: 0, t: 0, k: 0 });
  function randomDrop(buoy) {
    for (let tries = 0; tries < 50; tries++) {
      const r = (0.55 + Math.random() * 0.4) * 1e-6;
      const ok = [];
      for (let n = 1; n <= 9; n++) { const Vb = massOf(r, buoy) * G * D_PLATE / (n * E0); if (Vb >= 60 && Vb <= 420) ok.push(n); }
      if (ok.length) return makeDrop(r, ok[Math.floor(Math.random() * Math.min(ok.length, 3))]);
    }
    return makeDrop(0.8e-6, 4);
  }
  // 視野中的其他油滴：大小、帶電量都不同，約五分之一不帶電
  function strayDrop() {
    const d = makeDrop((0.5 + Math.random() * 0.45) * 1e-6, Math.random() < 0.2 ? 0 : 1 + Math.floor(Math.random() * 6));
    d.x = (Math.random() - 0.5) * 0.56e-3; d.y = S.cam + (Math.random() - 0.5) * 0.66e-3;
    return d;
  }

  function say(api, msg, sec = 5) { S.msg = msg; S.msgWall = performance.now() + sec * 1000; }

  // 換了對象：重新計時、重新累積
  function restart() { S.trail = []; S.timer = null; S.strip = []; S.segs = []; S.recorded = false; }
  function pick(d) { S.drop = d; S.auto = false; restart(); }

  function newDrop(api, mode) {
    const d = randomDrop(api.$('mk-buoy').checked);
    d.x = (Math.random() - 0.5) * 0.12e-3;
    d.y = mode === 'terminal' ? TOP : (Math.random() - 0.5) * 0.1e-3;
    if (mode === 'xray') { d.r = (0.6 + Math.random() * 0.2) * 1e-6; d.rMeas = d.r * (1 + 0.004 * gauss()); d.n = 3 + Math.floor(Math.random() * 3); }
    if (mode === 'terminal') { d.r = (0.72 + Math.random() * 0.23) * 1e-6; d.rMeas = d.r; const n0 = Math.ceil(massOf(d.r, false) * G * D_PLATE / (300 * E0)); d.n = n0 + Math.floor(Math.random() * 3); }
    S.cam = 0;
    S.drops = [d, ...Array.from({ length: 11 }, strayDrop)];
    pick(d);
    S.fieldOn = mode !== 'terminal';
  }

  // X 光使空氣游離，油滴抓到或失去離子：帶電量改變 1–2 個 e
  function zap(api) {
    const d = S.drop, opts = [-2, -1, -1, 1, 1, 2].filter(k => d.n + k >= 1 && d.n + k <= 7);
    d.n += opts[Math.floor(Math.random() * opts.length)];
    d.v2 = null; d.V2 = null; d.a2 = none();                          // 半徑沒變，v₁ 仍可用；v₂ 要重量
    S.timer = null; S.auto = false; S.recorded = false;
    S.zapWall = performance.now();
    S.segs.push({ t0: S.clock, cum0: S.cum });
  }

  // 起始電壓：平衡電壓的約 85%（取整十伏），油滴一開始緩慢下降，讓學生自己調到懸停
  function startVoltage(api, mode) {
    const Vb = vBalance(S.drop, api.$('mk-buoy').checked);
    api.$('mk-v').value = mode === 'xray' ? '400' : mode === 'terminal' ? '500' : String(Math.max(10, Math.min(600, Math.round(Vb * 0.85 / 10) * 10)));
  }

  function addPoint(q, method) {
    S.points.push({ q, method, n: S.drop.n });
    if (S.points.length > 60) S.points.shift();
  }

  function record(api) {
    const buoy = api.$('mk-buoy').checked, V = api.number('mk-v'), d = S.drop;
    if (api.$('mk-mode').value !== 'terminal') {
      const F = forces(d, V, true, buoy);
      if (d.n === 0) say(api, '這顆油滴不帶電，加多大的電壓都停不住：點選另一顆');
      else if (V <= 0 || Math.abs(F.v) > 0.02 * F.vFree) say(api, `還沒平衡：油滴仍在${F.v > 0 ? '下降' : '上升'}，請${F.v > 0 ? '加大' : '減小'}電壓`);
      else {
        const q = massOf(d.rMeas, buoy) * G * D_PLATE / V;
        addPoint(q, 'balance'); S.recorded = true;
        say(api, `已記錄：q = mgd/V = ${sci(q)} C = ${(q / E0).toFixed(2)} e`, 6);
      }
      return;
    }
    if (!d.v1) say(api, '先關閉電場，讓油滴下落 8 小格，量出終端速度 v₁');
    else if (d.v2 === null) say(api, '再開啟電場，量出電場中的速度 v₂');
    else {
      const r = Math.sqrt(9 * ETA * d.v1 / (2 * rhoEff(buoy) * G));
      const q = 6 * Math.PI * ETA * r * (d.v1 + d.v2) * D_PLATE / d.V2;
      if (!(q > 0.4 * E0)) say(api, '電量幾乎是零：這顆油滴可能不帶電，點選另一顆');
      else { addPoint(q, 'terminal'); S.recorded = true; say(api, `已記錄：r = ${(r * 1e6).toFixed(3)} μm，q = ${sci(q)} C = ${(q / E0).toFixed(2)} e`, 6); }
    }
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
  function step(api, P, F, now, dt) {
    if (dt <= 0) return;
    const brown = api.$('mk-brown').checked, buoy = api.$('mk-buoy').checked, xray = P.mode === 'xray';
    for (const d of S.drops) {
      const Fd = d === S.drop ? F : forces(d, P.V, S.fieldOn, buoy);
      const sd = brown ? Math.sqrt(2 * KB * TEMP / Fd.k * dt) : 0;
      const dy = Fd.v * dt + sd * gauss();
      d.y += dy; d.x += sd * gauss();
      if (d === S.drop) {
        S.cum += dy;
        if (Math.abs(d.x) > 0.22e-3) d.x = Math.sign(d.x) * 0.44e-3 - d.x;
      }
    }
    // X 光法：顯微鏡上下移動跟著油滴；快碰到極板時整個移回中央
    const me = S.drop;
    if (xray) {
      if (Math.abs(me.y) > 2.2e-3) { const s = me.y; for (const d of S.drops) d.y -= s; S.cam -= s; S.trail = []; say(api, '油滴快碰到極板，已移回兩板中央'); }
      S.cam += (me.y - S.cam) * Math.min(1, dt * 6);
    } else S.cam = 0;
    // 飄出視野的其他油滴，由新的一顆從另一側補進來
    S.drops = S.drops.map(d => {
      if (d === me || Math.abs(d.y - S.cam) < 0.4e-3) return d;
      const s = strayDrop(); s.y = S.cam - Math.sign(d.y - S.cam) * 0.38e-3; return s;
    });
    S.trail.push({ t: now, x: me.x, y: me.y });
    while (S.trail.length && S.trail[0].t < now - 1.6) S.trail.shift();
    // X 光法的速度紀錄：取最近 1 s 的平均（同一段帶電量之內）
    if (xray) {
      if (S.stripV !== P.V) { S.stripV = P.V; S.strip = []; S.segs = []; }
      if (!S.segs.length) S.segs.push({ t0: now, cum0: S.cum });
      if (S.autoZap && now - S.segs[S.segs.length - 1].t0 >= 4) zap(api);
      const seg = S.segs[S.segs.length - 1];
      seg.t1 = now; seg.v = now - seg.t0 >= 1 ? -(S.cum - seg.cum0) / (now - seg.t0) : null;
      let i = S.strip.length - 1, from = null;
      while (i >= 0 && S.strip[i].t >= Math.max(seg.t0, now - 1)) from = S.strip[i--];
      S.strip.push({ t: now, cum: S.cum, seg, v: from && now - from.t >= 0.35 ? -(S.cum - from.cum) / (now - from.t) : null });
      while (S.strip.length && S.strip[0].t < now - STRIP) S.strip.shift();
      while (S.segs.length > 1 && S.segs[0].t1 < now - STRIP) S.segs.shift();
    }
    // 終端速度法的自動計時
    if (P.mode === 'terminal') {
      const T = S.timer;
      if (!T || T.field !== S.fieldOn || T.V !== P.V) {
        S.timer = { field: S.fieldOn, V: P.V, y0: me.y, t0: now, done: false, lost: false };
      } else if (!T.done && !T.lost) {
        const dy = me.y - T.y0, el = now - T.t0;
        if (Math.abs(me.y) > VIEW * 0.97) { T.lost = true; S.auto = false; say(api, '油滴離開視野，計時中斷：按「拉回起點」再量一次'); }
        else if (Math.abs(dy) >= TIME_DIST || el >= 25) {
          T.done = true; T.v = dy / el; T.el = el; T.dy = dy;
          if (!S.fieldOn) {
            { S.drop.v1 = Math.max(1e-7, average(S.drop.a1, dy, el)); say(api, `下落終端速度 v₁ = ${mms(S.drop.v1)}${S.drop.a1.k > 1 ? `（${S.drop.a1.k} 次平均）` : ''}（這次 ${(Math.abs(dy) / DIV).toFixed(1)} 格 / ${el.toFixed(2)} s）`, 6); }
            if (S.auto) {
              S.fieldOn = true;
              api.$('mk-v').value = String(Math.max(100, Math.min(600, Math.round(vBalance(S.drop, buoy) * 1.9 / 10) * 10)));
            }
          } else { if (S.drop.V2 !== P.V) S.drop.a2 = none(); S.drop.v2 = -average(S.drop.a2, dy, el); S.drop.V2 = P.V; say(api, `電場中速度 v₂ = ${mms(S.drop.v2)} ${S.drop.v2 > 0 ? '向上' : '向下'}${S.drop.a2.k > 1 ? `（${S.drop.a2.k} 次平均）` : ''}（這次 ${(Math.abs(dy) / DIV).toFixed(1)} 格 / ${el.toFixed(2)} s）`, 6); if (S.auto) { if (S.drop.a2.k < 2) S.fieldOn = false; else { S.auto = false; record(api); } } }
        }
      }
    }
  }

  // ---------- 顯微鏡視野 ----------
  function drawScope(api, ctx, r, P, F, now, compact) {
    panel(ctx, r);
    text(ctx, compact ? '顯微鏡視野（每小格 0.05 mm）' : '顯微鏡視野（影像已轉正；每小格 0.05 mm）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const bottomRoom = compact ? 58 : 40;
    const R = Math.min(r.w - 24, r.h - 34 - bottomRoom) / 2;
    const cx = r.x + r.w / 2, cy = r.y + 30 + (r.h - 30 - bottomRoom) / 2;
    const k = R / VIEW;                                // px / m
    const sy = y => cy + (y - S.cam) * k;
    S.scope = { cx, cy, R, k };
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU2); ctx.clip();
    const bg = ctx.createRadialGradient(cx - R * 0.3, cy, R * 0.1, cx, cy, R);
    bg.addColorStop(0, '#16233d'); bg.addColorStop(1, '#0b1220');
    ctx.fillStyle = bg; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    // 刻度：水平線每 0.05 mm，每 0.1 mm 較亮並標數字（小格數）
    const iCam = Math.round(S.cam / DIV);
    for (let i = iCam - 8; i <= iCam + 8; i++) {
      const y = sy(i * DIV), major = i % 2 === 0;
      ctx.strokeStyle = major ? 'rgba(203,213,225,.42)' : 'rgba(203,213,225,.2)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx - R * 0.62, y); ctx.lineTo(cx + R * 0.62, y); ctx.stroke();
      if (major && Math.abs(y - cy) < R * 0.76) text(ctx, `${i}`.replace('-', '−'), cx - R * 0.62 - 6, y, 'rgba(226,232,240,.75)', { size: 12, align: 'right' });
    }
    // X 光閃光
    const flash = 1 - (performance.now() - S.zapWall) / 700;
    if (flash > 0) { ctx.fillStyle = `rgba(167,139,250,${0.35 * flash})`; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R); }
    ctx.strokeStyle = 'rgba(203,213,225,.32)';
    ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    // 計時區間
    const T = S.timer;
    if (P.mode === 'terminal' && T && !T.lost) {
      const y0 = sy(T.y0), y1 = sy(T.y0 + Math.sign(F.v || 1) * TIME_DIST);
      ctx.strokeStyle = 'rgba(34,211,238,.8)'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx - R * 0.5, y0); ctx.lineTo(cx + R * 0.5, y0); ctx.stroke();
      if (!T.done) { ctx.beginPath(); ctx.moveTo(cx - R * 0.5, y1); ctx.lineTo(cx + R * 0.5, y1); ctx.stroke(); }
      ctx.setLineDash([]);
    }
    // 軌跡與油滴（散射光的亮點；大小非真實比例）
    for (let i = 1; i < S.trail.length; i++) {
      const a = S.trail[i - 1], b = S.trail[i], age = now - b.t;
      ctx.strokeStyle = `rgba(254,240,138,${0.35 * Math.max(0, 1 - age / 1.6)})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + a.x * k, sy(a.y)); ctx.lineTo(cx + b.x * k, sy(b.y)); ctx.stroke();
    }
    const me = S.drop, off = me.y - S.cam;
    for (const d of S.drops) {
      const x = cx + d.x * k, y = sy(d.y), on = d === me, rad = (on ? 11 : 7.5) * (0.55 + d.r / 1.8e-6);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, on ? 'rgba(255,255,255,1)' : 'rgba(255,251,235,.8)'); g.addColorStop(0.35, on ? 'rgba(254,240,138,.9)' : 'rgba(254,240,138,.5)'); g.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU2); ctx.fill();
      if (!on) continue;
      ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, 15, 0, TAU2); ctx.stroke();
      text(ctx, api.$('mk-reveal').checked ? `n = ${d.n}` : '選取', x + 20, y, '#67e8f9', { size: 13, bold: true });
    }
    ctx.restore();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(cx, cy, R + 3, 0, TAU2); ctx.stroke();
    // 視野外指示
    if (Math.abs(off) >= VIEW) {
      const up = off < 0;
      text(ctx, up ? '↑ 油滴在視野上方' : '↓ 油滴在視野下方', cx, up ? cy - R + 24 : cy + R - 24, '#fca5a5', { size: 14, bold: true, align: 'center' });
    }
    // 狀態列
    const lines = [];
    if (P.mode === 'terminal' && T) {
      const el = (T.done ? T.el : now - T.t0), dist = Math.abs((T.done ? T.dy : me.y - T.y0));
      if (T.lost) lines.push('計時中斷');
      else lines.push(`${T.done ? '計時完成' : '計時中'}：${el.toFixed(2)} s，移動 ${(dist / DIV).toFixed(1)} 格`);
    }
    if (performance.now() < S.msgWall) lines.push(S.msg);
    else if (!lines.length) lines.push(P.mode === 'xray' ? '顯微鏡跟著選取的油滴移動（刻度會捲動）' : '點選任一顆油滴，就改成測量那一顆');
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
    const fieldOn = S.fieldOn;
    const x0 = r.x + r.w * (compact ? 0.12 : 0.18), x1 = r.x + r.w * (compact ? 0.74 : 0.7);
    const yt = r.y + r.h * 0.42, yb = r.y + r.h * 0.78, xm = (x0 + x1) / 2;
    // 電場
    if (fieldOn && P.V > 0) {
      ctx.save(); ctx.globalAlpha = 0.3 + 0.7 * Math.min(1, P.V / 500);
      const n = compact ? 3 : 5;
      for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * (x1 - x0) / n; if (Math.abs(x - xm) < 24) continue; api.drawArrow(ctx, x, yt + 8, x, yb - 8, C.E, 0.75); }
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
    const ym = (yt + yb) / 2;
    for (const d of S.drops) {
      if (Math.abs(d.y - S.cam) > VIEW) continue;
      ctx.fillStyle = d === S.drop ? '#0891b2' : '#ca8a04';
      ctx.beginPath(); ctx.arc(xm + d.x / VIEW * 17, ym + (d.y - S.cam) / VIEW * 17, d === S.drop ? 2.8 : 1.6, 0, TAU2); ctx.fill();
    }
    ctx.save(); ctx.strokeStyle = C.axis; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(xm, ym, 20, 0, TAU2); ctx.stroke(); ctx.restore();
    // X 光
    if (performance.now() - S.zapWall < 700) {
      ctx.strokeStyle = C.q; ctx.lineWidth = 1.6;
      for (const o of [-9, 0, 9]) {
        ctx.beginPath();
        for (let x = x1 - 4; x >= xm + 22; x -= 2) { const y = ym + o + 2.5 * Math.sin(x * 0.9); if (x === x1 - 4) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.stroke();
      }
      text(ctx, 'X 光', x1 - 4, ym - 24, C.q, { size: 13, bold: true, align: 'right', halo: '#f8fafc' });
    }
    // 顯微鏡（從前方看，畫成指向油滴的鏡筒）
    if (!compact) {
      text(ctx, '光源 →', x0 + 4, (yt + yb) / 2 - 22, '#a16207', { size: 13 });
      text(ctx, `d = ${(D_PLATE * 1e3).toFixed(1)} mm`, x0 + 6, yb + 22, C.axis, { size: 13 });
      text(ctx, '虛線圓：顯微鏡看到的範圍', x0 + 6, yb + 42, C.muted, { size: 13 });
    } else text(ctx, `d = ${(D_PLATE * 1e3).toFixed(1)} mm`, x0, yb + 20, C.axis, { size: 13 });
    ctx.restore();
  }

  // ---------- 受力圖 ----------
  function drawFBD(api, ctx, r, P, F, compact) {
    panel(ctx, r);
    text(ctx, compact ? '油滴受力' : '油滴受力（等速運動，合力為零）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const cx = r.x + r.w * (compact ? 0.4 : 0.36), cy = r.y + 28 + (r.h - 28) / 2;
    const maxF = Math.max(F.W, F.Fe, Math.abs(F.drag), 1e-30);
    const L = Math.min((r.h - 28) / 2 - (compact ? 28 : 48), compact ? 66 : 90), s = L / maxF;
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
    text(ctx, S.drop.n ? '−' : '0', cx, cy + 1, S.drop.n ? C.neg : C.muted, { size: 16, bold: true, align: 'center' });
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
    if (api.$('mk-lines').checked) for (let n = 1; n <= nMax; n++) {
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
    if (!pts.length) text(ctx, compact ? '按「記錄」或「快速收集」' : '按「記錄」或「快速收集 20 筆」', (x0 + x1) / 2, Y(yMax * 0.55), C.muted, { size: 13, align: 'center', halo: '#fff' });
    // 結論
    let msg;
    if (est) msg = `${compact || r.w < 400 ? '最小單位 ' : `${pts.length} 筆都接近同一數的整數倍：`}e ≈ ${sci(est.e, 3)} C`;
    else msg = pts.length < 3 ? (compact ? '至少 3 筆才能找公因數' : '至少 3 筆才能找出共同的最小單位') : '資料誤差太大，找不到明確的公因數';
    api.drawSceneLabel(ctx, r.x + 8, r.y + 26, msg);
    text(ctx, compact ? '● 平衡法 ■ 終端速度法（x：第幾次）' : '● 平衡法　■ 終端速度法　淺紫：分布', compact ? r.x + 10 : x1, r.y + r.h - 12, C.muted, { size: 13, align: compact ? 'left' : 'right' });
  }

  // ---------- X 光法：同一顆油滴的速度紀錄 ----------
  function niceStep(raw) { const p = 10 ** Math.floor(Math.log10(raw)), m = raw / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
  function drawStrip(api, ctx, r, P, F, now, compact) {
    panel(ctx, r);
    text(ctx, '同一顆油滴的速度（mm/s，向上為正）', r.x + 10, r.y + 15, C.v, { size: 13, bold: true });
    const x0 = r.x + 48, x1 = r.x + r.w - 40, yT = r.y + 62, yB = r.y + r.h - 46;
    const level = n => (n * E0 * F.E / F.k - F.vFree) * 1e3, unit = E0 * F.E / F.k * 1e3;
    const hi = Math.max(level(7) + unit * 0.6, F.vFree * 200), lo = -F.vFree * 1e3 * 1.15;
    const X = t => x1 - (now - t) / STRIP * (x1 - x0), Y = v => yB - (v - lo) / (hi - lo) * (yB - yT);
    const st = niceStep((hi - lo) / 6);
    for (let i = Math.ceil(lo / st); i * st <= hi; i++) {
      const y = Y(i * st);
      ctx.strokeStyle = i ? C.grid : '#94a3b8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
      text(ctx, (i * st).toFixed(Math.max(0, -Math.floor(Math.log10(st) + 1e-9))).replace('-', '−'), x0 - 5, y, C.axis, { size: 12, align: 'right' });
    }
    const lines = api.$('mk-lines').checked && P.V > 0;
    if (lines) for (let n = 0; n <= 7; n++) {
      const y = Y(level(n));
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(124,58,237,.5)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke(); ctx.restore();
      if (unit / (hi - lo) * (yB - yT) > 13 || n === 0 || n === 7) text(ctx, n ? `${n}e` : '0', x1 + 5, y, C.q, { size: 13, bold: true });
    }
    ctx.save(); ctx.beginPath(); ctx.rect(x0, yT - 4, x1 - x0 + 1, yB - yT + 8); ctx.clip();
    S.segs.forEach((g, i) => {
      if (i) { ctx.strokeStyle = 'rgba(124,58,237,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(g.t0), yT); ctx.lineTo(X(g.t0), yB); ctx.stroke(); }
      if (Number.isFinite(g.v)) { ctx.strokeStyle = 'rgba(21,128,61,.28)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(X(g.t0), Y(g.v * 1e3)); ctx.lineTo(X(g.t1), Y(g.v * 1e3)); ctx.stroke(); }
    });
    ctx.strokeStyle = C.v; ctx.lineWidth = 1.8; ctx.lineJoin = 'round'; ctx.beginPath();
    let prev = null;
    for (const p of S.strip) { if (p.v === null) { prev = null; continue; } const x = X(p.t), y = Y(p.v * 1e3); if (prev === p.seg) ctx.lineTo(x, y); else ctx.moveTo(x, y); prev = p.seg; }
    ctx.stroke(); ctx.restore();
    text(ctx, `最近 ${STRIP} s（時間 →）　淺綠：該段平均`, x1, yB + 16, C.axis, { size: 12, align: 'right' });
    text(ctx, '紫色直線：照 X 光，帶電量改變', x1, yB + 33, C.q, { size: 12, align: 'right' });
    api.drawSceneLabel(ctx, r.x + 8, r.y + 27, lines ? `虛線等間隔：Δv = eE/6πηr = ${unit.toFixed(4)}` : '速度停在哪些值？間隔有什麼規律？');
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>密立坎油滴實驗</h2>
  <p class="module-copy">帶電油滴在兩平行板間受重力、電力與空氣阻力 <span data-latex="f=6\pi\eta rv"></span>。平衡法：調電壓使油滴懸停，<span data-latex="qE=mg\Rightarrow q=\dfrac{mgd}{V}"></span>；終端速度法：由下落速度求半徑 <span data-latex="r=\sqrt{\dfrac{9\eta v_1}{2\rho g}}"></span>，再由電場中的速度求 q。X 光法：同一顆油滴改變帶電量，看速度怎麼跳。測再多次，電量總是 e 的整數倍。</p></div>
  <div class="legend"><span class="red"><i class="dot"></i>重力、電力、阻力</span><span class="green"><i class="dot"></i>速度 v</span><span class="orange"><i class="dot"></i>電場 E</span><span class="purple"><i class="dot"></i>測得電量 q</span><span style="color:#ca8a04"><i class="dot" style="background:#facc15"></i>油滴（散射光）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="mk-b1">油滴<small></small></div>
  <div class="badge" id="mk-b2">E<small></small></div>
  <div class="badge" id="mk-b3">v<small></small></div>
  <div class="badge" id="mk-b4">q<small></small></div>
</div>
<ol id="mk-steps" class="mk-steps" aria-label="實驗步驟"></ol>
<div class="mk-ops">
  <div class="control"><label for="mk-mode">測量方法</label>
    <select id="mk-mode"><option value="balance" selected>平衡法（懸停）</option><option value="terminal">終端速度法（量兩個速度）</option><option value="xray">X 光法（同一顆改變電量）</option></select></div>
  <div class="control"><label for="mk-v">兩板電壓 V：<span id="mk-v-out">300 V</span></label>
    <div class="mk-volt"><button type="button" class="preset" data-mk-dv="-10" aria-label="電壓減 10 伏特">−10</button><button type="button" class="preset" data-mk-dv="-1" aria-label="電壓減 1 伏特">−1</button>
    <input id="mk-v" type="range" min="0" max="600" step="1" value="300">
    <button type="button" class="preset" data-mk-dv="1" aria-label="電壓加 1 伏特">+1</button><button type="button" class="preset" data-mk-dv="10" aria-label="電壓加 10 伏特">+10</button></div></div>
</div>
<div class="presets mk-acts">
  <button type="button" class="preset" id="mk-record">記錄</button>
  <button type="button" class="preset" id="mk-auto">自動找平衡電壓</button>
  <button type="button" class="preset" id="mk-field">電場：開</button>
  <button type="button" class="preset" id="mk-run">自動量這一顆</button>
  <button type="button" class="preset" id="mk-zap">照 X 光（改變帶電量）</button>
  <button type="button" class="preset" id="mk-autozap">自動照射：開</button>
  <button type="button" class="preset" id="mk-new">噴入新的油滴</button>
  <button type="button" class="preset" id="mk-center">拉回視野中央</button>
</div>
<div class="plot-wrap"><canvas id="mk-canvas" role="img" aria-label="密立坎油滴實驗：左側為裝置示意圖與油滴受力圖，中間為顯微鏡視野中移動的多顆油滴與刻度，點選油滴可改變測量對象；右側為測得的油滴電量，或同一顆油滴照 X 光後的速度變化。"></canvas></div>
<div class="presets">
  <button type="button" class="preset active" id="mk-p-balance">平衡法</button>
  <button type="button" class="preset" id="mk-p-terminal">終端速度法</button>
  <button type="button" class="preset" id="mk-p-xray">X 光法</button>
  <button type="button" class="preset" id="mk-p-many">快速收集 20 筆</button>
  <button type="button" class="preset" id="mk-p-clear">清除紀錄</button>
</div>
<div class="controls">
  <div class="control"><label for="mk-speed">播放速度：<span id="mk-speed-out">1.00x</span></label>
    <input id="mk-speed" type="range" min="0.1" max="5" step="0.05" value="1"></div>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="mk-lines" checked>顯示 e 的整數倍（虛線）</label>
  <label class="check"><input type="checkbox" id="mk-brown" checked>布朗運動（空氣分子碰撞造成的隨機抖動）</label>
  <label class="check"><input type="checkbox" id="mk-buoy">考慮空氣浮力</label>
  <label class="check"><input type="checkbox" id="mk-reveal">顯示真實的 n</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>「平衡法」：油滴帶負電、上板接正極，電力向上。先看油滴往下飄，慢慢加大電壓直到它停在刻度上不動（可按「自動找平衡電壓」），此時 qE = mg，<span data-latex="q=\dfrac{mgd}{V}"></span>，按「記錄」。換幾顆油滴重複，右圖的點只落在 1e、2e、3e…的虛線附近，從來不會在 1.5e。「終端速度法」：先關電場，油滴很快達到終端速度，由 mg = 6πηrv₁ 求出半徑；再開電場讓它上升，量 v₂，得 <span data-latex="q=\dfrac{6\pi\eta r(v_1+v_2)d}{V}"></span>（畫面會自動計時 8 小格；按「自動量這一顆」可一次做完，來回兩次取平均；手動多開關幾次電場，也會自動平均，讓布朗運動的誤差變小）。</p>
  <p><strong>X 光法：</strong>固定電壓、只盯著同一顆油滴，照 X 光讓它抓到或失去電子，速度就突然跳一下。質量和阻力係數都沒變，變的只有電量，而速度只停在等間隔的幾個高度：<span data-latex="\Delta v=\dfrac{\Delta n\,eE}{6\pi\eta r}"></span>。可先取消「顯示 e 的整數倍」，讓學生自己找出規律，再勾選揭曉。</p>
  <p><strong>提問：</strong>視野裡的油滴為什麼有的往上、有的往下？有些油滴不管電壓多大都往下掉，它們有什麼不同？（不帶電）</p>
  <p><strong>強調：</strong>密立坎不知道每顆油滴帶幾個電子，他是從大量數據發現電量有「最小單位」e = 1.60 × 10⁻¹⁹ C，證明電荷是量子化的。油滴質量約 10⁻¹⁵ kg，所以要用 r 約 1 μm 的極小油滴、數百伏特的電壓；布朗運動造成的抖動也是真實存在的測量誤差來源。</p>
  <p><strong>簡化：</strong>油滴達到終端速度只需約 10⁻⁵ s，因此一直以終端速度運動；忽略斯托克斯定律在 r ~ 1 μm 時約 7% 的修正（密立坎當年有做這項修正）。平衡法所用的半徑視為事先測得，含約 0.4% 誤差（電量誤差約 1%）；顯微鏡影像已轉正，油滴亮點大小不是真實比例。</p>
</section>
<style>#mk-canvas{height:min(70vh,600px);min-height:500px}
.mk-steps{list-style:none;counter-reset:s;display:flex;flex-wrap:wrap;gap:6px;margin:12px 0;padding:0;font-size:14px}
.mk-steps li{counter-increment:s;flex:1 1 180px;padding:7px 10px;border:1px solid var(--line);border-radius:8px;color:var(--muted);background:var(--soft)}
.mk-steps li::before{content:counter(s) ". ";font-weight:700}
.mk-steps li.now{border-color:var(--accent);color:var(--ink);font-weight:700;background:#fff}
.mk-steps li.done::before{content:"✓ ";color:var(--accent)}
.mk-ops{display:grid;grid-template-columns:minmax(200px,1fr) 2fr;gap:12px;align-items:end}
.mk-volt{display:flex;gap:6px;align-items:center}.mk-volt input{flex:1;min-width:0}.mk-volt .preset{padding:7px 10px;flex:none}
.mk-acts{margin:10px 0 12px}.mk-acts .preset[hidden]{display:none}
@media (max-width:760px){#mk-canvas{height:980px;min-height:980px}.mk-ops{grid-template-columns:1fr}.mk-steps{gap:4px;font-size:13px}.mk-steps li{flex:1 1 45%;padding:5px 8px}.mk-volt .preset{padding:7px 8px}}</style>`,

    init(api) {
      const mode = () => api.$('mk-mode').value;
      const MODES = { balance: 'mk-p-balance', terminal: 'mk-p-terminal', xray: 'mk-p-xray' };
      const hello = {
        balance: '平衡法：調整電壓使選取的油滴懸停，再按「記錄」',
        terminal: '電場已關：油滴下落，自動計時 8 小格量 v₁',
        xray: '每照一次 X 光，帶電量就改變：注意速度跳到哪裡'
      };
      const enter = m => {
        api.$('mk-mode').value = m;
        for (const [k, b] of Object.entries(MODES)) { api.$(b).classList.toggle('active', k === m); api.$(b).setAttribute('aria-pressed', String(k === m)); }
        newDrop(api, m); startVoltage(api, m);
      };
      const on = (id, fn) => api.$(id).addEventListener('click', () => { fn(); api.redraw(); });
      enter('balance');
      for (const [m, b] of Object.entries(MODES)) on(b, () => { enter(m); S.autoZap = true; say(api, hello[m]); });
      // capture：要比共用的 change 監聽器（會立刻重畫）先執行
      api.$('mk-mode').addEventListener('change', () => { enter(mode()); say(api, hello[mode()]); }, true);
      on('mk-new', () => { newDrop(api, mode()); if (mode() !== 'xray') startVoltage(api, mode()); say(api, hello[mode()]); });
      // 終端速度法的起點：往下走從上方開始，往上走從下方開始，才量得完 8 小格
      const place = () => {
        const v = forces(S.drop, api.number('mk-v'), S.fieldOn, api.$('mk-buoy').checked).v;
        S.drop.y = v > 0 ? TOP : -TOP; S.drop.x = 0; S.trail = []; S.timer = null;
      };
      on('mk-field', () => {
        S.fieldOn = !S.fieldOn; S.auto = false;
        const v = forces(S.drop, api.number('mk-v'), S.fieldOn, api.$('mk-buoy').checked).v;
        if (Math.max(Math.abs(S.drop.y), Math.abs(S.drop.y + Math.sign(v) * TIME_DIST)) > VIEW * 0.92) place();
      });
      on('mk-zap', () => { zap(api); say(api, mode() === 'xray' ? '帶電量改變了：看速度跳到哪一條虛線' : '帶電量改變了（質量沒變）：重新測量'); });
      on('mk-autozap', () => { S.autoZap = !S.autoZap; });
      on('mk-run', () => {
        const d = S.drop;
        if (d.n === 0 || vBalance(d, api.$('mk-buoy').checked) > 460) { say(api, d.n ? '這顆油滴帶電太少，600 V 也很難讓它上升：點選另一顆' : '這顆油滴不帶電，電場推不動它：點選另一顆'); return; }
        d.y = TOP; d.v1 = d.v2 = d.V2 = null; d.a1 = none(); d.a2 = none(); restart(); S.fieldOn = false; S.auto = true;
        say(api, '自動量測：關電場量 v₁、開電場量 v₂，來回兩次取平均');
      });
      on('mk-auto', () => {
        if (!S.drop.n) { say(api, '這顆油滴不帶電，沒有平衡電壓：點選另一顆'); return; }
        const Vb = vBalance(S.drop, api.$('mk-buoy').checked);
        api.$('mk-v').value = String(Math.min(600, Math.round(Vb)));
        say(api, Vb > 600 ? '平衡電壓超過 600 V：點選另一顆油滴' : `已設為 ${Math.round(Vb)} V（電壓刻度只到 1 V，仍可能有極慢的漂移）`);
      });
      on('mk-center', () => { if (mode() === 'terminal') place(); else { S.drop.y = 0; S.drop.x = 0; S.trail = []; S.timer = null; } });
      on('mk-record', () => record(api));
      on('mk-p-many', () => {
        // 模擬 20 顆油滴的平衡法測量：電壓只能調到 1 V，半徑有約 0.4% 的測量誤差
        if (mode() === 'xray') enter('balance');
        const buoy = api.$('mk-buoy').checked, keep = S.drop;
        for (let i = 0; i < 20; i++) {
          S.drop = randomDrop(buoy);
          addPoint(massOf(S.drop.rMeas, buoy) * G * D_PLATE / Math.round(vBalance(S.drop, buoy)), 'balance');
        }
        S.drop = keep;
        say(api, '已加入 20 筆平衡法測量：看它們聚集在哪幾條虛線', 6);
      });
      on('mk-p-clear', () => { S.points = []; });
      const v = api.$('mk-v');
      v.closest('.mk-volt').addEventListener('click', e => {
        const b = e.target.closest('[data-mk-dv]');
        if (!b) return;
        v.value = String(api.number('mk-v') + Number(b.dataset.mkDv));
        v.dispatchEvent(new Event('input', { bubbles: true }));
      });
      // 點選視野中的油滴
      const cv = api.$('mk-canvas');
      const hit = e => {
        const s = S.scope, b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
        if (!s || Math.hypot(x - s.cx, y - s.cy) > s.R) return null;
        let best = null, min = e.pointerType === 'touch' ? 34 : 24;
        for (const d of S.drops) { const q = Math.hypot(x - s.cx - d.x * s.k, y - s.cy - (d.y - S.cam) * s.k); if (q < min) { min = q; best = d; } }
        return best;
      };
      cv.addEventListener('pointermove', e => { cv.style.cursor = hit(e) ? 'pointer' : ''; });
      cv.addEventListener('click', e => {
        const d = hit(e);
        if (!d || d === S.drop) return;
        pick(d);
        say(api, mode() === 'terminal' ? '已改選這顆：關電場量 v₁，再開電場量 v₂' : mode() === 'xray' ? '已改選這顆油滴：重新記錄它的速度' : '已改選這顆油滴：調整電壓使它懸停');
        api.redraw();
      });
    },

    playback(api) { return api.number('mk-speed'); },

    reset(api) {
      S.last = null; S.drop.y = api.$('mk-mode').value === 'terminal' ? TOP : 0; S.drop.x = 0; S.cam = 0; S.auto = false;
      restart();
    },

    draw(api) {
      // 自己的時鐘：掉幀時位移與碼表一起截斷，量到的速度才不會偏小
      const raw = api.time;
      if (S.last !== null && raw < S.last) { S.last = null; restart(); }
      const dt = S.last === null ? 0 : Math.min(raw - S.last, 0.5);
      S.last = raw; S.clock += dt;
      const now = S.clock;
      const P = { mode: api.$('mk-mode').value, V: api.number('mk-v') };
      if (P.mode !== 'terminal') S.fieldOn = true;
      const buoy = api.$('mk-buoy').checked;
      let F = forces(S.drop, P.V, S.fieldOn, buoy);
      step(api, P, F, now, dt);
      const fieldOn = S.fieldOn;
      P.V = api.number('mk-v');
      F = forces(S.drop, P.V, fieldOn, buoy);           // 照 X 光或自動量測可能剛改變了電量、電場
      const terminal = P.mode === 'terminal', xray = P.mode === 'xray';

      // 介面
      api.setText('mk-v-out', `${P.V} V${P.mode === 'terminal' && !fieldOn ? '（電場關閉中）' : ''}`);
      api.setText('mk-speed-out', `${api.number('mk-speed').toFixed(2)}x${api.number('mk-speed') === 1 ? '（真實時間）' : ''}`);
      const show = { 'mk-record': !xray, 'mk-auto': P.mode === 'balance', 'mk-field': terminal, 'mk-run': terminal, 'mk-autozap': xray, 'mk-center': !xray };
      for (const [id, vis] of Object.entries(show)) api.$(id).hidden = !vis;
      api.setText('mk-field', fieldOn ? '電場：開（按此關閉）' : '電場：關（按此開啟）');
      api.$('mk-field').classList.toggle('active', fieldOn);
      api.setText('mk-center', terminal ? '拉回起點' : '拉回視野中央');
      api.setText('mk-autozap', S.autoZap ? '自動照射：開' : '自動照射：關');
      api.$('mk-autozap').classList.toggle('active', S.autoZap);
      const balanced = S.drop.n > 0 && P.V > 0 && Math.abs(F.v) <= 0.02 * F.vFree;
      const steps = terminal ? ['關電場，量下落速度 v₁', '開電場，量上升速度 v₂', '按「記錄」算出 q', '換一顆，重複多次']
        : xray ? ['固定電壓，選一顆油滴', '照 X 光，帶電量改變', '看速度跳到哪裡', '比較間隔：都是同一數的整數倍']
          : ['點選一顆油滴', '調電壓讓它懸停', '按「記錄」算出 q', '換一顆，重複多次'];
      const cur = S.recorded ? 3 : terminal ? (!S.drop.v1 ? 0 : S.drop.v2 === null ? 1 : 2) : xray ? Math.min(3, S.segs.length) : balanced ? 2 : 1;
      const html = steps.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}"${i === cur ? ' aria-current="step"' : ''}>${s}</li>`).join('');
      if (html !== S.steps) { S.steps = html; api.$('mk-steps').innerHTML = html; }

      const d = S.drop;
      const mMeas = massOf(d.rMeas, buoy);
      if (!terminal) {
        api.$('mk-b1').innerHTML = `油滴 r = ${(d.rMeas * 1e6).toFixed(3)} μm，m = ${sci(mMeas)} kg<small>半徑事先由終端速度測得；${api.math('m=\\tfrac43\\pi r^3\\rho')}，ρ = 900 kg/m³${buoy ? '（扣除空氣浮力）' : ''}；mg = ${sci(mMeas * G)} N</small>`;
      } else {
        const r1 = d.v1 ? Math.sqrt(9 * ETA * d.v1 / (2 * rhoEff(buoy) * G)) : null;
        api.$('mk-b1').innerHTML = r1 ? `由 v₁ 求得 r = ${(r1 * 1e6).toFixed(3)} μm<small>${api.math('mg=6\\pi\\eta rv_1\\Rightarrow r=\\sqrt{\\dfrac{9\\eta v_1}{2\\rho g}}')}；m = ${sci(massOf(r1, buoy))} kg</small>`
          : `油滴半徑 r：待測<small>關閉電場，量下落的終端速度 v₁ 就能求 r：${api.math('r=\\sqrt{9\\eta v_1/(2\\rho g)}')}</small>`;
      }
      api.$('mk-b2').innerHTML = `電場 E = V/d = ${fieldOn ? sci(P.V / D_PLATE) : '0'} V/m<small>V = ${fieldOn ? P.V : 0} V，d = ${(D_PLATE * 1e3).toFixed(1)} mm；油滴帶負電、上板接正極 → 電力 qE 向上</small>`;
      const dir = Math.abs(F.v) < 0.002 * F.vFree ? '（懸停）' : F.v > 0 ? '↓ 下降' : '↑ 上升';
      api.$('mk-b3').innerHTML = `油滴速度 v = ${mms(F.v)} ${dir}<small>等速：${api.math('mg=qE+6\\pi\\eta rv')}（向下為正）；只有重力時 v = ${mms(F.vFree)}</small>`;
      if (xray) {
        const done = S.segs.filter(g => Number.isFinite(g.v)), a = done[done.length - 1], b = done[done.length - 2];
        const vs = v => `${(v * 1e3).toFixed(4).replace('-', '−')} mm/s`;
        const jump = a && b && F.E > 0 ? 6 * Math.PI * ETA * d.rMeas * (a.v - b.v) / F.E : null;
        api.$('mk-b4').innerHTML = `${jump === null ? '等待速度跳動…' : `電量改變 Δq = ${sci(jump)} C = ${(jump / E0).toFixed(2).replace('-', '−')} e`}<small>${api.math('\\Delta q=\\dfrac{6\\pi\\eta r\\,\\Delta v}{E}')}${b ? `；速度由 ${vs(b.v)} 變成 ${vs(a.v)}（↑ 為正）` : '：由照 X 光前後的速度差求得'}</small>`;
      } else if (!terminal) {
        const q = P.V > 0 ? mMeas * G * D_PLATE / P.V : Infinity;
        const bal = balanced;
        api.$('mk-b4').innerHTML = `${bal ? '平衡！' : '若平衡：'}q = mgd/V = ${P.V > 0 ? `${sci(q)} C` : '—'}<small>${api.math('q=\\dfrac{mgd}{V}')}${P.V > 0 ? `＝ ${(q / E0).toFixed(2)} e${bal ? '：按「記錄」' : '（尚未懸停，數值不準）'}` : '：電壓為 0，油滴只會下落'}</small>`;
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
        rM = { x: pad, y: pad, w: w - 2 * pad, h: Math.min(w + 30, 400) };
        const hw = Math.round((w - 3 * pad) * 0.55);
        rA = { x: pad, y: rM.y + rM.h + pad, w: hw, h: 230 };
        rB = { x: 2 * pad + hw, y: rA.y, w: w - 3 * pad - hw, h: 230 };
        rQ = { x: pad, y: rA.y + rA.h + pad, w: w - 2 * pad, h: Math.max(300, h - (rA.y + rA.h + pad) - pad) };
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
      if (xray) drawStrip(api, ctx, rQ, P, F, now, compact); else drawChart(api, ctx, rQ, compact);
    }
  };

  window.SIM_PLUGINS[ID] = plugin;
})();
