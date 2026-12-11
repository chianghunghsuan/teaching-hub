// 陰極射線：電子的發現（國中概念版，分六個步驟）。
// ① 抽氣：氣壓高不導電 → 輝光放電 → 陰極暗區（長度約 ∝ 1/p，與平均自由徑成正比）→ 高度真空時對面玻璃發綠色螢光。
// ② 十字遮板：點狀陰極、直線傳播，影子大小 = 遮板大小 ×（陰極到玻璃）/（陰極到遮板）。
// ③ 小風扇：射線打在上半部葉片，風扇由陰極滾向陽極；電極對調就反向。（歷史上風扇轉動主要是葉片受熱的效應，見教師說明。）
// ④–⑥ 電子槍：eV = ½mv²，v = √(2eV/m)；板間均勻電場 E = V/d、均勻磁場 B（垂直紙面），
//   數值積分 F = q(E + v × B)（q = −e，e/m = 1.759×10¹¹ C/kg，非相對論；10 kV 時誤差約 1%）。
//   電場與磁場互相抵消（qE = qvB）時射線不偏，v = E/B：這是湯姆森（1897）量測荷質比的方法。
// 比例：管長 30 cm、半徑 3.5 cm、偏向板長 6 cm、間距 2 cm，畫面依真實比例；風扇速度與動畫速度為示意。
(() => {
  const ID = 'cathode';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2;
  const QM = 1.759e11;                       // e/m（C/kg）
  const TUBE = 30, RT = 3.5;                 // 管長、管半徑（cm）
  const PL = { x0: 12, x1: 18, d: 2 };       // 偏向板（cm）
  const GUN_X = 4.5;                         // 電子槍陽極（狹縫）位置
  const CROSS = { x: 15, h: 1.1, w: 0.22 };  // 十字遮板：半高、板厚（cm）
  const WHEEL = { rail: -0.3, axle: 0.25, vane: 2.9, n: 8, min: 5, max: 25 };
  const WHEEL_EY = 1.7;                       // 風扇實驗：電極放高一點，射線只打到上半部葉片
  const C = {
    ray: '#2563eb', rayFaint: 'rgba(37,99,235,.28)', glow: '#22c55e', E: '#ea580c', F: '#be123c', B: '#7c3aed',
    ink: '#1f2933', axis: '#475569', frame: '#cbd5e1', muted: '#64748b', glass: '#94a3b8', metal: '#475569',
    pos: '#dc2626', neg: '#2563eb', plasma: '216,120,230'
  };
  const STEPS = {
    pump: '① 抽掉管內空氣', cross: '② 十字遮板', wheel: '③ 小風扇', efield: '④ 加電場', bfield: '⑤ 加磁場', thomson: '⑥ 電場＋磁場'
  };
  const METALS = { Al: '鋁', Fe: '鐵', Cu: '銅', Pt: '鉑' };

  let lastT = null, wheelX = WHEEL.min + 0.6, wheelV = 0, wheelAng = 0, dotClock = 0;
  let pathCache = { key: '', res: null };

  // ---------- 小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
  }
  function halo(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '700 ', bg = 'rgba(255,255,255,.92)') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.strokeStyle = bg; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
  }
  // 中文逐字換行，英數字串不拆開
  function wrap(ctx, s, maxW) {
    const tokens = s.match(/[A-Za-z0-9.,%°√×⁰¹²³⁴⁵⁶⁷⁸⁹⁻/=+\-·]+|\s+|./gu) || [];
    const lines = []; let cur = '';
    for (const t of tokens) {
      if (ctx.measureText(cur + t).width > maxW && cur.trim()) { lines.push(cur); cur = t.trimStart(); }
      else cur += t;
    }
    if (cur.trim()) lines.push(cur);
    return lines;
  }
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v, d = 1) {
    if (!isFinite(v) || v === 0) return '0';
    let e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e;
    if (Math.abs(Number(m.toFixed(d))) >= 10) { m /= 10; e += 1; }
    return `${m.toFixed(d)}×10${String(e).split('').map(c => SUP[c]).join('')}`;
  }
  const sg = (v, d = 1) => `${v < -0.5 * 10 ** -d ? '−' : v > 0.5 * 10 ** -d ? '+' : ''}${Math.abs(v).toFixed(d)}`;
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function read(api) {
    const step = api.$('cath-step').value;
    const kv = api.number('cath-kv');
    const pump = api.number('cath-pump');
    const P = {
      step, kv, on: kv > 0,
      p: step === 'pump' ? 760 * 10 ** (-6 * pump / 100) : 7.6e-4,      // mmHg
      rev: api.$('cath-rev').checked && (step === 'pump' || step === 'wheel'),
      Vp: (step === 'efield' || step === 'thomson') ? api.number('cath-E') : 0,
      B: (step === 'bfield' || step === 'thomson') ? api.number('cath-B') : 0,     // mT，正 = 穿出紙面
      crossDown: api.$('cath-cross-down').checked,
      metal: api.$('cath-metal').value
    };
    P.v = P.on ? Math.sqrt(2 * QM * kv * 1000) : 0;                     // m/s
    // 管內狀態（只有步驟①會改變氣壓）
    P.glow = P.on ? smooth(30, 3, P.p) : 0;                              // 有輝光放電
    P.dark = Math.min(1.2, 0.03 / P.p);                                   // 陰極暗區長度（佔管長比例）
    P.green = P.on ? smooth(0.7, 1.0, P.dark) : 0;                        // 對面玻璃的螢光
    P.mag = P.B ? (P.step === 'bfield' ? { x0: 9, x1: 23 } : { x0: PL.x0, x1: PL.x1 }) : null;
    return P;
  }

  // 電子槍射出的射線：數值積分 F = q(E + v×B)，回傳路徑（cm）與終點
  function beam(P) {
    const key = `${P.step}|${P.kv}|${P.Vp}|${P.B}`;
    if (pathCache.key === key) return pathCache.res;
    const pts = [];
    let x = GUN_X / 100, y = 0, vx = P.v, vy = 0;
    const ds = 0.0004, dt = ds / Math.max(P.v, 1);
    const Bz = P.B * 1e-3, Ey = -P.Vp / (PL.d / 100);
    const acc = (x, y, vx, vy) => {
      const inPl = x >= PL.x0 / 100 && x <= PL.x1 / 100;
      const inB = P.mag && x >= P.mag.x0 / 100 && x <= P.mag.x1 / 100;
      const bz = inB ? Bz : 0, ey = inPl ? Ey : 0;
      return [-QM * (vy * bz), -QM * (ey - vx * bz)];
    };
    let end = 'screen';
    pts.push({ x: x * 100, y: 0 });
    for (let i = 0; i < 4000; i++) {
      const [ax1, ay1] = acc(x, y, vx, vy);
      const xm = x + vx * dt / 2, ym = y + vy * dt / 2, vxm = vx + ax1 * dt / 2, vym = vy + ay1 * dt / 2;
      const [ax2, ay2] = acc(xm, ym, vxm, vym);
      x += vxm * dt; y += vym * dt; vx += ax2 * dt; vy += ay2 * dt;
      const X = x * 100, Y = y * 100;
      if (i % 3 === 0) pts.push({ x: X, y: Y });
      if (P.Vp && X >= PL.x0 && X <= PL.x1 && Math.abs(Y) >= PL.d / 2) { end = 'plate'; pts.push({ x: X, y: Math.sign(Y) * PL.d / 2 }); break; }
      if (Math.abs(Y) >= RT - 0.05) { end = 'wall'; pts.push({ x: X, y: Math.sign(Y) * (RT - 0.05) }); break; }
      if (X >= TUBE) { pts.push({ x: TUBE, y: Y }); break; }
      if (X < GUN_X - 0.5) { end = 'back'; break; }
    }
    // 累積長度（動畫用）
    let L = 0; pts[0].s = 0;
    for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); pts[i].s = L; }
    const last = pts[pts.length - 1];
    const res = { pts, end, Y: last.y, L, endX: last.x };
    pathCache = { key, res };
    return res;
  }
  function pointAt(res, s) {
    const p = res.pts;
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].s <= s) lo = m; else hi = m; }
    const a = p[lo], b = p[hi], f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  }

  // ---------- 側視圖 ----------
  function drawTube(api, ctx, r, P, t, compact) {
    panel(ctx, r, '#f8fafc');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    const topRoom = compact ? 64 : 84, botRoom = compact ? 34 : 46;
    const s = Math.min((r.w - (compact ? 24 : 60)) / (TUBE + 2.4), (r.h - topRoom - botRoom) / (2 * RT + 1.2));
    const ox = r.x + (r.w - (TUBE + 1.2) * s) / 2 + 0.6 * s;
    const oy = r.y + topRoom + (r.h - topRoom - botRoom) / 2;
    const X = x => ox + x * s, Y = y => oy - y * s;

    const gun = P.step === 'efield' || P.step === 'bfield' || P.step === 'thomson';
    const cathX = P.rev ? TUBE - 0.8 : 0.8, anodeX = gun ? GUN_X : P.step === 'cross' ? 5.5 : (P.rev ? 0.8 : TUBE - 0.8);
    const dir = P.rev ? -1 : 1;
    const ey = P.step === 'wheel' ? WHEEL_EY : 0;

    // 玻璃管
    ctx.fillStyle = '#eef3f8'; ctx.strokeStyle = C.glass; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.roundRect(X(-0.6), Y(RT + 0.3), (TUBE + 1.2) * s, (2 * RT + 0.6) * s, (RT + 0.3) * s * 0.8); ctx.fill(); ctx.stroke();
    if (P.step === 'cross') {   // 側管（陽極在這裡）
      ctx.beginPath(); ctx.roundRect(X(anodeX - 0.7), Y(RT + 1.9), 1.4 * s, 1.9 * s, 0.5 * s); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eef3f8'; ctx.fillRect(X(anodeX - 0.7) + 1.5, Y(RT + 0.35), 1.4 * s - 3, 0.7 * s);
    }

    // 輝光放電（步驟①）
    const inside = { x0: 0, x1: TUBE };
    if (P.step === 'pump' && P.glow > 0.01) {
      const from = cathX, to = anodeX;
      const darkEnd = from + dir * Math.min(1, P.dark) * TUBE;
      const fade = 1 - P.green;
      if (P.p > 3) {
        // 細細的放電絲
        ctx.save(); ctx.strokeStyle = `rgba(${C.plasma},${0.85 * P.glow})`; ctx.lineWidth = 2.2; ctx.shadowColor = `rgba(${C.plasma},.9)`; ctx.shadowBlur = 8;
        ctx.beginPath();
        for (let x = 1.2; x <= TUBE - 1.2; x += 0.3) {
          const yy = 0.35 * Math.sin(x * 2.1 + t * 23) + 0.25 * Math.sin(x * 5.3 - t * 31);
          if (x === 1.2) ctx.moveTo(X(x), Y(yy)); else ctx.lineTo(X(x), Y(yy));
        }
        ctx.stroke(); ctx.restore();
      } else {
        // 正輝柱（發光柱），愈抽愈縮向陽極；出現條紋
        const a = Math.min(darkEnd, to), b = Math.max(darkEnd, to);
        if (fade > 0.02 && Math.abs(to - darkEnd) > 0.2 && (to - darkEnd) * dir > 0) {
          const g = ctx.createLinearGradient(X(a), 0, X(b), 0);
          g.addColorStop(0, `rgba(${C.plasma},${0.55 * fade})`); g.addColorStop(1, `rgba(${C.plasma},${0.35 * fade})`);
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.roundRect(X(a), Y(RT - 0.15), (b - a) * s, (2 * RT - 0.3) * s, (RT - 0.15) * s * 0.6); ctx.fill();
          if (P.p < 1) {   // 條紋
            ctx.fillStyle = `rgba(255,255,255,${0.35 * fade})`;
            for (let x = a + 0.8; x < b - 0.4; x += 1.4) ctx.fillRect(X(x), Y(RT - 0.4), 0.45 * s, (2 * RT - 0.8) * s);
          }
        }
        // 陰極旁的負輝光（藍紫色）
        const ng = from + dir * Math.min(1, P.dark) * TUBE * 0.12 + dir * 0.4;
        if (fade > 0.02) {
          ctx.fillStyle = `rgba(129,140,248,${0.55 * fade})`;
          ctx.beginPath(); ctx.ellipse(X(ng), Y(0), 0.5 * s, (RT - 0.4) * s, 0, 0, TAU); ctx.fill();
        }
        if (P.dark > 0.08 && fade > 0.05) {
          const mid = (from + Math.min(Math.max(darkEnd, 0.5), TUBE - 0.5)) / 2;
          halo(ctx, compact ? '暗區' : '陰極暗區（愈抽愈長）', X(mid), Y(-RT) + 16, C.muted, 13, 'center', 'top', '700 ');
        }
      }
    }
    void inside;

    // 對面玻璃的綠色螢光（步驟①）
    if (P.step === 'pump' && P.green > 0.01) {
      const gx = P.rev ? 0 : TUBE;
      const g = ctx.createRadialGradient(X(gx), Y(0), 2, X(gx), Y(0), RT * s * 1.3);
      g.addColorStop(0, `rgba(74,222,128,${0.95 * P.green})`); g.addColorStop(1, 'rgba(74,222,128,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(gx), Y(0), RT * s * 1.3, 0, TAU); ctx.fill();
      ctx.strokeStyle = `rgba(22,163,74,${P.green})`; ctx.lineWidth = 5;
      const ex = P.rev ? X(-0.45) : X(TUBE + 0.45);
      ctx.beginPath(); ctx.moveTo(ex, Y(RT - 0.6)); ctx.lineTo(ex, Y(-RT + 0.6)); ctx.stroke();
      // 看不見的射線（示意）
      if (api.$('cath-show-ray').checked) {
        ctx.save(); ctx.globalAlpha = P.green; ctx.setLineDash([5, 6]); ctx.strokeStyle = C.rayFaint; ctx.lineWidth = 1.4;
        for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(X(cathX), Y(k * 0.3)); ctx.lineTo(X(gx), Y(k * 1.0)); ctx.stroke(); }
        ctx.restore();
        flowDots(ctx, t, P, X, Y, cathX, gx, P.green);
      }
    }

    // 十字遮板（步驟②）
    if (P.step === 'cross') {
      const fanOk = P.on;
      const sh = CROSS.h * (TUBE - cathX) / (CROSS.x - cathX);
      if (fanOk) {
        // 螢光：射線打到的地方
        ctx.save(); ctx.strokeStyle = C.glow; ctx.lineWidth = 6; ctx.globalAlpha = .9;
        const ex = X(TUBE + 0.45);
        if (P.crossDown) { ctx.beginPath(); ctx.moveTo(ex, Y(RT - 0.5)); ctx.lineTo(ex, Y(-RT + 0.5)); ctx.stroke(); }
        else {
          ctx.beginPath(); ctx.moveTo(ex, Y(RT - 0.5)); ctx.lineTo(ex, Y(sh)); ctx.moveTo(ex, Y(-sh)); ctx.lineTo(ex, Y(-RT + 0.5)); ctx.stroke();
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(ex, Y(sh)); ctx.lineTo(ex, Y(-sh)); ctx.stroke();
        }
        ctx.restore();
        if (api.$('cath-show-ray').checked) {
          ctx.save(); ctx.lineWidth = 1.3;
          const ys = [-3.3, -2.6, -1.9, -1.2, -0.5, 0.5, 1.2, 1.9, 2.6, 3.3];
          for (const ye of ys) {
            const yAtCross = ye * (CROSS.x - cathX) / (TUBE - cathX);
            const blocked = !P.crossDown && Math.abs(yAtCross) < CROSS.h;
            ctx.strokeStyle = blocked ? 'rgba(37,99,235,.55)' : C.rayFaint; ctx.setLineDash(blocked ? [] : [5, 5]);
            ctx.beginPath(); ctx.moveTo(X(cathX), Y(0)); ctx.lineTo(X(blocked ? CROSS.x : TUBE), Y(blocked ? yAtCross : ye)); ctx.stroke();
          }
          // 邊緣光線（決定影子邊界）
          ctx.setLineDash([]); ctx.strokeStyle = C.ray; ctx.lineWidth = 1.6;
          if (!P.crossDown) for (const sgn of [1, -1]) { ctx.beginPath(); ctx.moveTo(X(cathX), Y(0)); ctx.lineTo(X(TUBE), Y(sgn * sh)); ctx.stroke(); }
          ctx.restore();
        }
        if (!P.crossDown) halo(ctx, '影子', X(TUBE) - 8, Y(0), '#334155', 13, 'right', 'middle');
      }
      // 遮板（鉸鏈在底部）
      ctx.fillStyle = C.metal;
      if (P.crossDown) {
        ctx.fillRect(X(CROSS.x), Y(-RT + 0.6), 2 * CROSS.h * s, CROSS.w * s);
        text(ctx, compact ? '十字已放倒' : '十字遮板已放倒', X(CROSS.x + CROSS.h), Y(-RT + 0.6) - 8, C.ink, 13, 'center', 'bottom', '700 ');
      } else {
        ctx.fillRect(X(CROSS.x - CROSS.w / 2), Y(CROSS.h), CROSS.w * s, 2 * CROSS.h * s);
        ctx.fillRect(X(CROSS.x - CROSS.w / 2) + CROSS.w * s / 2 - 1, Y(-CROSS.h), 2, (RT - 0.6 - CROSS.h) * s);   // 支架
        halo(ctx, compact ? '十字遮板' : '十字形金屬遮板', X(CROSS.x), Y(CROSS.h) - 8, C.ink, 13, 'center', 'bottom');
      }
    }

    // 小風扇（步驟③）
    if (P.step === 'wheel') {
      const ay = WHEEL.rail + WHEEL.axle;
      api.strokeSegment(ctx, { x: X(WHEEL.min - 1.2), y: Y(WHEEL.rail) }, { x: X(WHEEL.max + 1.2), y: Y(WHEEL.rail) }, '#94a3b8', 3);
      if (!compact) text(ctx, '玻璃軌道', X(WHEEL.max + 1.2), Y(WHEEL.rail) + 12, C.muted, 12, 'right', 'top');
      // 射線打在上半部葉片
      if (P.on && api.$('cath-show-ray').checked) {
        ctx.save(); ctx.strokeStyle = C.rayFaint; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]);
        const face = wheelX - dir * 0.2;
        for (let k = 0; k < 6; k++) {
          const yy = ay + 0.6 + k * (WHEEL.vane - 0.8) / 5;
          ctx.beginPath(); ctx.moveTo(X(cathX), Y(ey + 0.6 * (k - 2.5) / 2.5)); ctx.lineTo(X(face), Y(yy)); ctx.stroke();
        }
        ctx.restore();
        flowDots(ctx, t, P, X, Y, cathX, wheelX - dir * 0.3, 1, ay + 1.6, ey);
      }
      drawWheel(ctx, X(wheelX), Y(ay), s, wheelAng);
      if (Math.abs(wheelV) > 0.05) {
        const ax = X(wheelX), yA = Y(ay + WHEEL.vane) - 12;
        api.drawArrow(ctx, ax - dir * 22, yA, ax + dir * 26, yA, C.F, 1);
        halo(ctx, '滾動方向', ax, yA - 6, C.F, 13, 'center', 'bottom');
      }
    }

    // 電子槍＋偏向板／磁場（步驟④⑤⑥）
    let res = null;
    if (gun) {
      // 磁場區
      if (P.mag) {
        const a = Math.min(1, Math.abs(P.B) / 1.0);
        ctx.fillStyle = `rgba(124,58,237,${0.05 + 0.12 * a})`;
        ctx.fillRect(X(P.mag.x0), Y(RT - 0.05), (P.mag.x1 - P.mag.x0) * s, (2 * RT - 0.1) * s);
        const sym = P.B > 0 ? 'dot' : 'cross', step = compact ? 1.8 : 1.4;
        ctx.strokeStyle = `rgba(124,58,237,${0.35 + 0.55 * a})`; ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = 1.2;
        for (let x = P.mag.x0 + step / 2; x < P.mag.x1; x += step) for (let y = -RT + 0.9; y < RT - 0.5; y += step) {
          if (P.Vp && Math.abs(Math.abs(y) - PL.d / 2) < 0.35) continue;
          const cx = X(x), cy = Y(y), rr = Math.max(3, 0.22 * s);
          ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.stroke();
          if (sym === 'dot') { ctx.beginPath(); ctx.arc(cx, cy, 1.4, 0, TAU); ctx.fill(); }
          else { ctx.beginPath(); ctx.moveTo(cx - rr * .7, cy - rr * .7); ctx.lineTo(cx + rr * .7, cy + rr * .7); ctx.moveTo(cx + rr * .7, cy - rr * .7); ctx.lineTo(cx - rr * .7, cy + rr * .7); ctx.stroke(); }
        }
        const lab = P.B > 0 ? (compact ? '磁場 ⊙ 穿出' : '磁場 ⊙：從螢幕穿出（N 極在你這邊）') : (compact ? '磁場 ⊗ 穿入' : '磁場 ⊗：穿入螢幕（S 極在你這邊）');
        halo(ctx, lab, X((P.mag.x0 + P.mag.x1) / 2), Y(-RT) + 18, C.B, 13, 'center', 'top');
      }
      // 偏向板
      if (P.step !== 'bfield') {
        const x0 = X(PL.x0), x1 = X(PL.x1), yt = Y(PL.d / 2), yb = Y(-PL.d / 2);
        if (Math.abs(P.Vp) > 0.5) {
          ctx.save(); ctx.globalAlpha = 0.3 + 0.6 * Math.min(1, Math.abs(P.Vp) / 300);
          const n = compact ? 3 : 5;
          for (let k = 0; k < n; k++) {
            const x = x0 + (k + 0.5) * (x1 - x0) / n;
            if (P.Vp > 0) api.drawArrow(ctx, x, yt + 5, x, yb - 5, C.E, 0.7); else api.drawArrow(ctx, x, yb - 5, x, yt + 5, C.E, 0.7);
          }
          ctx.restore();
        }
        ctx.fillStyle = '#334155'; ctx.fillRect(x0, yt - 5, x1 - x0, 5); ctx.fillRect(x0, yb, x1 - x0, 5);
        if (Math.abs(P.Vp) > 0.5) {
          const tp = P.Vp > 0 ? '+' : '−', bt = P.Vp > 0 ? '−' : '+';
          text(ctx, tp, x0 - 9, yt - 2, tp === '+' ? C.pos : C.neg, 16, 'center', 'middle', '700 ');
          text(ctx, bt, x0 - 9, yb + 3, bt === '+' ? C.pos : C.neg, 16, 'center', 'middle', '700 ');
        }
      }
      // 射線
      if (P.on) {
        res = beam(P);
        // 陰極 → 陽極狹縫（加速）
        ctx.save(); ctx.strokeStyle = 'rgba(37,99,235,.18)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        const trace = () => { ctx.beginPath(); ctx.moveTo(X(cathX + 0.2), Y(0)); for (const q of res.pts) ctx.lineTo(X(q.x), Y(q.y)); };
        trace(); ctx.stroke(); ctx.strokeStyle = C.ray; ctx.lineWidth = 1.8; trace(); ctx.stroke(); ctx.restore();
        // 移動的粒子
        const vis = (compact ? 9 : 14) * Math.sqrt(P.kv / 3);
        dotClock = dotClock || 0;
        const gap = compact ? 2.6 : 2.2, total = res.L;
        let probe = null;
        ctx.fillStyle = C.ray;
        for (let k = 0; k < total / gap + 1; k++) {
          const sPos = ((t * vis) % gap) + k * gap;
          if (sPos > total) break;
          const q = pointAt(res, sPos);
          ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), 2.8, 0, TAU); ctx.fill();
          const inF = (P.Vp && q.x > PL.x0 + 1 && q.x < PL.x1 - 1) || (P.mag && q.x > P.mag.x0 + 1 && q.x < P.mag.x1 - 1);
          if (inF && !probe) probe = q;
        }
        // 受力箭頭（電力、磁力）
        if (probe && api.$('cath-show-force').checked) {
          const px = X(probe.x), py = Y(probe.y);
          const fE = P.Vp ? Math.sign(P.Vp) : 0;                  // 電力：指向正極板（向上為正）
          const fB = P.mag && probe.x >= P.mag.x0 && probe.x <= P.mag.x1 ? Math.sign(P.B) : 0;   // 磁力：B 穿出時向上
          const mE = Math.abs(P.Vp) / (PL.d / 100), mB = P.v * Math.abs(P.B) * 1e-3;
          const big = Math.max(mE * (fE ? 1 : 0), mB * (fB ? 1 : 0), 1);
          const L = compact ? 26 : 34;
          if (fE) { const l = L * mE / big; api.drawArrow(ctx, px - 5, py, px - 5, py - fE * Math.max(10, l), C.F, 1); halo(ctx, '電力', px - 10, py - fE * Math.max(10, l), C.F, 13, 'right', 'middle'); }
          if (fB) { const l = L * mB / big; api.drawArrow(ctx, px + 5, py, px + 5, py - fB * Math.max(10, l), C.B, 1); halo(ctx, '磁力', px + 10, py - fB * Math.max(10, l), C.B, 13, 'left', 'middle'); }
        }
        // 終點
        const e = res.pts[res.pts.length - 1];
        if (res.end === 'screen') {
          const g = ctx.createRadialGradient(X(TUBE), Y(e.y), 0, X(TUBE), Y(e.y), 14);
          g.addColorStop(0, 'rgba(74,222,128,1)'); g.addColorStop(1, 'rgba(74,222,128,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X(TUBE), Y(e.y), 14, 0, TAU); ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(234,88,12,.35)'; ctx.beginPath(); ctx.arc(X(e.x), Y(e.y), 9, 0, TAU); ctx.fill();
          halo(ctx, res.end === 'plate' ? '打到極板' : '打到玻璃管壁', X(e.x), Y(e.y) + (e.y > 0 ? -14 : 14), C.E, 13, 'center', e.y > 0 ? 'bottom' : 'top');
        }
      }
      // 螢光幕與刻度
      ctx.strokeStyle = 'rgba(22,163,74,.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(X(TUBE + 0.4), Y(RT - 0.6)); ctx.lineTo(X(TUBE + 0.4), Y(-RT + 0.6)); ctx.stroke();
      // 陽極（中間有小孔，讓射線成為細束）
      ctx.fillStyle = C.metal;
      ctx.fillRect(X(anodeX) - 3, Y(RT - 0.4), 6, (RT - 0.4 - 0.15) * s);
      ctx.fillRect(X(anodeX) - 3, Y(-0.15), 6, (RT - 0.4 - 0.15) * s);
    }

    // 電極
    ctx.fillStyle = C.metal;
    ctx.fillRect(X(cathX) - 3, Y(ey + 1.2), 6, 2.4 * s);
    if (!gun) {
      if (P.step === 'cross') ctx.fillRect(X(anodeX) - 0.35 * s, Y(RT + 1.6), 0.7 * s, 0.6 * s);
      else ctx.fillRect(X(anodeX) - 3, Y(ey + 1.2), 6, 2.4 * s);
    }
    // 電極標籤與高壓電源
    const kTop = Y(RT + 0.3), srcY = r.y + (compact ? 22 : 30);
    const aTop = P.step === 'cross' ? Y(RT + 1.9) : kTop;
    const cx = X(cathX), ax = X(anodeX);
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, Y(ey + 1.2)); ctx.lineTo(cx, srcY); ctx.moveTo(ax, P.step === 'cross' ? Y(RT + 1.6) : (gun ? Y(RT - 0.4) : Y(ey + 1.2))); ctx.lineTo(ax, srcY); ctx.stroke();
    const bw = compact ? 92 : 128, bx = Math.max(r.x + bw / 2 + 16, Math.min(r.x + r.w - bw / 2 - 50, (cx + ax) / 2));
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, srcY); ctx.lineTo(bx - bw / 2, srcY); ctx.moveTo(ax, srcY); ctx.lineTo(bx + bw / 2, srcY); ctx.stroke();
    ctx.fillStyle = P.on ? '#fff7ed' : '#f1f5f9'; ctx.strokeStyle = P.on ? C.E : C.glass; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(bx - bw / 2, srcY - 14, bw, 28, 6); ctx.fill(); ctx.stroke();
    text(ctx, P.on ? `高壓 ${P.kv.toFixed(1)} kV` : '高壓電源：關', bx, srcY, P.on ? '#9a3412' : C.muted, 13, 'center', 'middle', '700 ');
    const left = cx < ax;
    text(ctx, '−', (left ? bx - bw / 2 : bx + bw / 2) + (left ? -9 : 9), srcY - 11, C.neg, 16, 'center', 'middle', '700 ');
    text(ctx, '+', (left ? bx + bw / 2 : bx - bw / 2) + (left ? 9 : -9), srcY - 11, C.pos, 16, 'center', 'middle', '700 ');
    void kTop; void aTop;
    const metal = P.step === 'thomson' ? `（${METALS[P.metal]}）` : '';
    const kLab = compact ? `陰極−${metal}` : `陰極（−）${metal}`, aLab = compact ? '陽極+' : '陽極（+）';
    const labY = Y(-RT - 0.3) + 6;
    halo(ctx, kLab, cx + (P.rev ? -2 : 2), labY, C.neg, 13, P.rev ? 'right' : 'left', 'top');
    if (P.step === 'cross') halo(ctx, aLab, ax + 0.9 * s, Y(RT + 1.2), C.pos, 13, 'left', 'middle');
    else if (gun) halo(ctx, aLab, ax + 6, Y(RT - 0.9), C.pos, 13, 'left', 'middle');
    else halo(ctx, aLab, ax + (P.rev ? 2 : -2), labY, C.pos, 13, P.rev ? 'left' : 'right', 'top');
    if (gun && !compact) halo(ctx, '螢光幕', X(TUBE + 0.4), labY, '#15803d', 13, 'right', 'top');
    // 射線是看不見的
    if (P.on && P.step !== 'pump' && !compact) {
      text(ctx, '藍色：射線的路徑（實際上看不見，只看得到打到玻璃時的綠色螢光）', r.x + r.w - 12, r.y + r.h - 12, C.muted, 12, 'right', 'bottom');
    }
    ctx.restore();
    return res;
  }

  // 從陰極飛向某處的粒子（虛線上的點）
  function flowDots(ctx, t, P, X, Y, x0, x1, alpha, yEnd = null, y0 = 0) {
    const n = 12, span = Math.abs(x1 - x0), sp = 9 * Math.sqrt(Math.max(P.kv, 0.5) / 3);
    ctx.save(); ctx.globalAlpha = alpha * 0.8; ctx.fillStyle = C.ray;
    for (let k = 0; k < n; k++) {
      const f = ((t * sp / span) + k / n) % 1;
      const lane = ((k * 7) % 7 - 3) / 3;
      const x = x0 + (x1 - x0) * f;
      const y = yEnd === null ? lane * (0.3 + 0.7 * f) : (y0 + lane * 0.4) * (1 - f) + (yEnd + lane * 0.7) * f;
      ctx.beginPath(); ctx.arc(X(x), Y(y), 2.3, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawWheel(ctx, cx, cy, s, ang) {
    ctx.save(); ctx.translate(cx, cy);
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.2;
    for (let k = 0; k < WHEEL.n; k++) {
      const a = ang + k * TAU / WHEEL.n;
      const c = Math.cos(a), sn = Math.sin(a);
      ctx.fillStyle = 'rgba(203,213,225,.85)';
      ctx.beginPath();
      ctx.moveTo(c * WHEEL.axle * s - sn * 2, -sn * WHEEL.axle * s - c * 2);
      ctx.lineTo(c * WHEEL.vane * s - sn * 2, -sn * WHEEL.vane * s - c * 2);
      ctx.lineTo(c * WHEEL.vane * s + sn * 2, -sn * WHEEL.vane * s + c * 2);
      ctx.lineTo(c * WHEEL.axle * s + sn * 2, -sn * WHEEL.axle * s + c * 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(0, 0, Math.max(3, WHEEL.axle * s), 0, TAU); ctx.fill();
    ctx.restore();
  }

  // ---------- 正面看玻璃末端（螢光幕） ----------
  function drawFront(api, ctx, r, P, res, t, compact) {
    panel(ctx, r);
    const title = P.step === 'wheel' ? '放大看小風扇' : P.step === 'pump' ? `從正面看${P.rev ? '左' : '右'}端玻璃` : '從正面看螢光幕';
    text(ctx, title, r.x + 12, r.y + 16, C.ink, 13, 'left', 'middle', '700 ');
    const R = Math.min(r.w - 24, r.h - 70) / 2, cx = r.x + r.w / 2, cy = r.y + 30 + R;
    if (P.step === 'wheel') { drawWheelZoom(api, ctx, cx, cy, R, P, compact); return; }
    const k = (R - 6) / RT;
    ctx.save();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.clip();
    const glowDisk = (a, rad = R) => {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      g.addColorStop(0, `rgba(134,239,172,${a})`); g.addColorStop(1, `rgba(34,197,94,${a * 0.75})`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.fill();
    };
    if (P.step === 'pump') {
      if (P.green > 0.01) glowDisk(0.9 * P.green);
      else if (P.glow > 0.01) { ctx.fillStyle = `rgba(${C.plasma},${0.45 * P.glow * (P.p > 3 ? 0.4 : 1)})`; ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R); }
    } else if (P.step === 'cross') {
      if (P.on) {
        glowDisk(0.92);
        if (!P.crossDown) {
          const m = (TUBE - 0.8) / (CROSS.x - 0.8), L = CROSS.h * m * k, wd = Math.max(5, 0.5 * m * k);
          ctx.save(); ctx.filter = 'blur(1.5px)'; ctx.fillStyle = '#14532d';
          ctx.fillRect(cx - wd / 2, cy - L, wd, 2 * L); ctx.fillRect(cx - L, cy - wd / 2, 2 * L, wd);
          ctx.restore();
                  }
      }
    } else {
      // 刻度
      ctx.strokeStyle = 'rgba(148,163,184,.35)'; ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(cx - R, cy - i * k); ctx.lineTo(cx + R, cy - i * k); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(148,163,184,.6)';
      ctx.beginPath(); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
      for (let i = -3; i <= 3; i++) if (i) text(ctx, `${i > 0 ? '+' : '−'}${Math.abs(i)}`, cx + 6, cy - i * k, 'rgba(203,213,225,.8)', 12, 'left', 'middle');
      // 原本（不加場）的位置
      ctx.strokeStyle = 'rgba(203,213,225,.7)'; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.arc(cx, cy, 8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      if (P.on && res && res.end === 'screen') {
        const y = cy - res.Y * k;
        const g = ctx.createRadialGradient(cx, y, 0, cx, y, 18);
        g.addColorStop(0, 'rgba(220,255,230,1)'); g.addColorStop(0.3, 'rgba(74,222,128,.95)'); g.addColorStop(1, 'rgba(74,222,128,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, y, 18, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
    ctx.strokeStyle = C.glass; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();
    // 文字
    let note = '';
    if (!P.on) note = '電源關閉';
    else if (P.step === 'cross') note = P.crossDown ? '整面發光，沒有影子' : '綠光中出現十字的影子';
    else if (P.step === 'pump') note = P.green > 0.5 ? '玻璃發出綠色螢光' : P.glow > 0.5 ? '管內氣體發光' : P.glow > 0.01 ? '微弱放電' : '不亮';
    else if (P.step !== 'cross' && res) note = res.end === 'screen' ? `光點：${sg(res.Y, 1)} cm` : '螢幕上沒有光點';
    if (note) halo(ctx, note, cx, r.y + r.h - 10, C.ink, 13, 'center', 'bottom');
    if (P.step !== 'pump' && P.step !== 'cross') text(ctx, '單位：cm', r.x + r.w - 10, r.y + 16, C.muted, 12, 'right', 'middle');
  }

  function drawWheelZoom(api, ctx, cx, cy, R, P, compact) {
    const s = R / (WHEEL.vane + 0.6);
    const dir = P.rev ? -1 : 1;
    ctx.save();
    // 飛來的粒子打在上半部葉片
    if (P.on) {
      const t = api.time;
      ctx.fillStyle = C.ray;
      for (let k = 0; k < 10; k++) {
        const f = (t * 0.9 + k / 10) % 1;
        const y = cy - s * (0.25 + 1.3 * ((k * 3) % 10) / 10);
        const x = cx - dir * R * 1.05 + dir * f * R * 1.0;
        ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
      }
      halo(ctx, '射線粒子', cx - dir * R * 0.78, cy + s * 0.35, C.ray, 13, 'center', 'middle');
    }
    drawWheel(ctx, cx, cy, s, wheelAng);
    // 旋轉方向
    if (Math.abs(wheelV) > 0.05) {
      const w = Math.sign(wheelV);
      ctx.strokeStyle = C.F; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(cx, cy, s * (WHEEL.vane + 0.25), -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke();
      const a = w > 0 ? -Math.PI * 0.25 : -Math.PI * 0.75, rr = s * (WHEEL.vane + 0.25);
      const ex = cx + rr * Math.cos(a), ey = cy + rr * Math.sin(a);
      api.drawArrow(ctx, ex - w * 6, ey - 6, ex, ey, C.F, 1);
      halo(ctx, w > 0 ? '順時針轉' : '逆時針轉', cx, cy + s * (WHEEL.vane + 0.45), C.F, 13, 'center', 'top');
    } else halo(ctx, P.on ? '已經滾到軌道盡頭' : '電源關閉：風扇不動', cx, cy + s * (WHEEL.vane + 0.45), C.muted, 13, 'center', 'top');
    ctx.restore();
  }

  // ---------- 觀察與推論 ----------
  function notes(P, res) {
    const N = { title: STEPS[P.step], how: '', see: '', think: '', tryit: '' };
    const off = '電源還沒打開：把「高壓電源」調大。';
    switch (P.step) {
      case 'pump':
        N.how = '玻璃管兩端各有一個電極，接上高壓電源，再用抽氣機慢慢抽掉管內的空氣。';
        if (!P.on) N.see = off;
        else if (P.p > 30) N.see = '空氣太多，電流通不過，管子不亮。';
        else if (P.p > 3) N.see = '出現一條細細、會抖動的紫色放電，像小閃電。';
        else if (P.p > 0.3) N.see = '整支管子發出粉紫色的光：這是「氣體放電」，霓虹燈就是這樣發光的。';
        else if (P.green < 0.5) N.see = '陰極旁出現不發光的暗區，愈抽愈長；發光的部分退向陽極。';
        else N.see = '管內幾乎沒有氣體，不再發光；但是陰極「對面」的玻璃發出綠色螢光！';
        N.think = P.green > 0.5 ? '有某種看不見的東西從陰極射出，打到玻璃使它發光。科學家把它叫做「陰極射線」。' : '繼續抽氣，看看管子最後會變成什麼樣子。';
        N.tryit = '勾選「電極正負對調」：綠光會跑到哪一端？';
        break;
      case 'cross':
        N.how = '在射線經過的路上放一片十字形金屬板（底部有鉸鏈，可以放倒）。';
        N.see = !P.on ? off : P.crossDown ? '十字放倒後，影子消失，整片玻璃都發光。' : '綠色螢光上出現一個邊緣清楚的十字影子。';
        N.think = '射線被金屬擋住，而且影子形狀和遮板相同 → 陰極射線從陰極出發，沿「直線」前進。';
        N.tryit = '影子比十字板大：試著用「陰極 → 遮板 → 玻璃」的直線解釋為什麼。';
        break;
      case 'wheel':
        N.how = '在軌道上放一個很輕的小風扇（葉片是雲母片），讓射線打在上半部的葉片上。';
        N.see = !P.on ? off : Math.abs(wheelV) > 0.05 ? `風扇轉動，並從陰極往陽極滾（${wheelV > 0 ? '向右' : '向左'}）。` : '風扇已經滾到軌道的盡頭停住。';
        N.think = '射線能推動物體 → 它像一群「有質量、高速飛行的粒子」在撞擊葉片，而不只是光。';
        N.tryit = '勾選「電極正負對調」，風扇會怎麼滾？滾到盡頭時按「把風扇放回起點」。';
        break;
      case 'efield': {
        N.how = '射線穿過兩片平行金屬板，在板上加電壓（上板、下板一正一負）。';
        if (!P.on) N.see = off;
        else if (!P.Vp) N.see = '還沒加電壓：射線直直打在螢幕中央。';
        else if (res.end === 'plate') N.see = '電壓太大，射線一下子就彎到極板上，螢幕沒有光點。';
        else N.see = `射線彎向${P.Vp > 0 ? '上方' : '下方'}的「正極板」，光點移動 ${Math.abs(res.Y).toFixed(1)} cm。`;
        N.think = '異性電荷相吸：射線被正極吸引 → 陰極射線是「帶負電」的粒子。光不會被電場偏轉。';
        N.tryit = '把電壓正負對調、或把高壓電源調小（射線變慢），偏轉會怎樣改變？';
        break;
      }
      case 'bfield':
        N.how = '在玻璃管旁邊放磁鐵或線圈，讓磁場垂直穿過射線的路徑。';
        if (!P.on) N.see = off;
        else if (!P.B) N.see = '還沒加磁場：射線直直前進。';
        else N.see = res.end === 'wall' ? `射線在磁場裡彎成圓弧，一直彎到打在玻璃管壁上。` : `射線在磁場裡彎成圓弧，向${res.Y > 0 ? '上' : '下'}偏 ${Math.abs(res.Y).toFixed(1)} cm。`;
        N.think = '運動中的帶電粒子在磁場中會受力 → 這又證明陰極射線是「帶電的粒子」。';
        N.tryit = '把磁場方向反過來（負值）；把磁場調強，彎曲的圓弧會變大還是變小？';
        break;
      case 'thomson': {
        N.how = '湯姆森（1897）讓射線同時通過電場和磁場，調到兩個力互相抵消。';
        const bal = P.on && res && res.end === 'screen' && Math.abs(res.Y) < 0.1 && P.Vp && P.B;
        if (!P.on) N.see = off;
        else if (bal) N.see = '電力和磁力大小相等、方向相反：光點回到中央！';
        else if (P.Vp && P.B && Math.sign(P.Vp) === Math.sign(P.B)) N.see = '電力和磁力往同一邊推，偏得更多。把磁場反向試試。';
        else N.see = res && res.end === 'screen' ? `光點偏${res.Y > 0 ? '上' : '下'} ${Math.abs(res.Y).toFixed(2)} cm：慢慢調磁場，讓光點回到中央。` : '射線打到極板或管壁了，先把電壓或磁場調小。';
        N.think = bal ? `由此算出粒子速率，再算出「電量 ÷ 質量」：比最輕的氫離子大約 1800 倍。換任何金屬當陰極結果都一樣 → 所有原子裡都有這種極輕的帶負電粒子：電子！原子不是最小、不能再分的。`
          : '平衡時 qE = qvB，所以 v = E ÷ B：不用碼表也能量出射線的速度。';
        N.tryit = '平衡後換一種陰極金屬：結果一樣嗎？把高壓電源調大（射線變快），還平衡嗎？';
        break;
      }
    }
    return N;
  }

  function drawNotes(ctx, r, N, compact) {
    panel(ctx, r);
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    text(ctx, `步驟 ${N.title}`, r.x + 14, r.y + 18, C.ink, 15, 'left', 'middle', '700 ');
    const rows = [['做法', N.how, '#475569'], ['觀察', N.see, '#15803d'], ['推論', N.think, '#be123c'], ['試試看', N.tryit, '#2563eb']];
    const size = compact ? 13 : 14, lh = size + 6, labW = 54;
    let y = r.y + 42;
    ctx.font = `${size}px ${FONT}`;
    for (const [lab, body, col] of rows) {
      if (!body) continue;
      text(ctx, lab, r.x + 14, y, col, size, 'left', 'top', '700 ');
      ctx.font = `${size}px ${FONT}`;
      const lines = wrap(ctx, body, r.w - labW - 26);
      lines.forEach((ln, i) => text(ctx, ln, r.x + 14 + labW, y + i * lh, C.ink, size, 'left', 'top'));
      y += lines.length * lh + (compact ? 6 : 9);
    }
    ctx.restore();
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>陰極射線：電子的發現</h2>
  <p class="module-copy">把玻璃管抽成真空、接上高壓電，陰極會射出看不見的「陰極射線」。依序做六個步驟：抽氣、十字遮板、小風扇、電場、磁場、電場加磁場，一步步推論出射線是什麼：帶負電、比原子小得多的粒子，也就是電子。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>射線（實際看不見）</span><span class="green"><i class="dot"></i>玻璃的螢光</span><span class="orange"><i class="dot"></i>電場</span><span class="red"><i class="dot"></i>電力、滾動方向</span><span class="purple"><i class="dot"></i>磁場與磁力</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="cath-b1">管內<small></small></div>
  <div class="badge" id="cath-b2">射線<small></small></div>
  <div class="badge" id="cath-b3">觀察<small></small></div>
  <div class="badge" id="cath-b4">推論<small></small></div>
</div>
<div class="plot-wrap"><canvas id="cath-canvas" role="img" aria-label="陰極射線管側視圖，依步驟顯示抽氣時的放電、十字遮板的影子、被射線推動的小風扇，以及射線在電場與磁場中的偏轉；下方為從正面看螢光幕的樣子與觀察推論。"></canvas></div>
<div class="controls">
  <div class="control"><label for="cath-step">實驗步驟</label>
    <select id="cath-step"><option value="pump" selected>① 抽掉管內空氣</option><option value="cross">② 十字遮板：射線走直線</option><option value="wheel">③ 小風扇：射線能推動物體</option><option value="efield">④ 加電場：射線帶負電</option><option value="bfield">⑤ 加磁場：射線受磁力偏轉</option><option value="thomson">⑥ 電場＋磁場：湯姆森的實驗</option></select></div>
  <div class="control"><label for="cath-kv">高壓電源：<span id="cath-kv-out">3.0 kV</span></label>
    <input id="cath-kv" type="range" min="0" max="10" step="0.5" value="3"></div>
  <div class="control" data-for="pump"><label for="cath-pump">抽氣程度：<span id="cath-pump-out">0%</span></label>
    <input id="cath-pump" type="range" min="0" max="100" step="1" value="0"></div>
  <div class="control" data-for="efield thomson"><label for="cath-E">偏向板電壓（上板）：<span id="cath-E-out">0 V</span></label>
    <input id="cath-E" type="range" min="-400" max="400" step="10" value="0"></div>
  <div class="control" data-for="bfield thomson"><label for="cath-B">磁場（正：穿出螢幕 ⊙）：<span id="cath-B-out">0 mT</span></label>
    <input id="cath-B" type="range" min="-1.5" max="1.5" step="0.01" value="0"></div>
  <div class="control" data-for="thomson"><label for="cath-metal">陰極金屬</label>
    <select id="cath-metal"><option value="Al" selected>鋁</option><option value="Fe">鐵</option><option value="Cu">銅</option><option value="Pt">鉑</option></select></div>
  <div class="control"><label for="cath-speed">播放速度：<span id="cath-speed-out">1.00x</span></label>
    <input id="cath-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"cath-step":"pump","cath-pump":0,"cath-kv":3}'>① 從頭開始抽氣</button>
  <button type="button" class="preset" data-set='{"cath-step":"pump","cath-pump":45,"cath-kv":3}'>① 粉紫色輝光</button>
  <button type="button" class="preset" data-set='{"cath-step":"pump","cath-pump":100,"cath-kv":3}'>① 抽成真空：綠色螢光</button>
  <button type="button" class="preset" data-set='{"cath-step":"efield","cath-kv":3,"cath-E":200}'>④ 上板接正極</button>
  <button type="button" class="preset" data-set='{"cath-step":"bfield","cath-kv":3,"cath-B":0.6}'>⑤ 磁場穿出螢幕</button>
  <button type="button" class="preset" data-set='{"cath-step":"thomson","cath-kv":3,"cath-E":200,"cath-B":0}'>⑥ 只有電場，等你調磁場</button>
  <button type="button" class="preset" id="cath-wheel-reset">③ 把風扇放回起點</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="cath-show-ray" checked>顯示射線路徑（實際看不見）</label>
  <label class="check"><input type="checkbox" id="cath-show-force" checked>顯示電力、磁力</label>
  <label class="check" data-for="pump wheel"><input type="checkbox" id="cath-rev">電極正負對調</label>
  <label class="check" data-for="cross"><input type="checkbox" id="cath-cross-down">放倒十字遮板</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>照著步驟一步一步推論，不要一開始就說「這是電子」。①抽氣時先看到霓虹燈般的輝光，抽到幾乎真空反而不亮了，只剩對面玻璃發綠光，所以「有東西從陰極射出來」。②影子邊緣清楚 → 直線前進。③能推動風扇 → 像有質量的粒子。④彎向正極板 → 帶負電。⑤磁場也能使它偏轉 → 是運動的帶電粒子。⑥湯姆森把電力和磁力調到互相抵消，算出速率與荷質比，發現這種粒子比氫原子輕得多，而且不管用什麼金屬當陰極都一樣，所以它存在於所有原子之中：電子。原子可以再分，於是有了湯姆森的「葡萄乾布丁」原子模型（下一個實驗：α 粒子散射）。</p>
  <p><strong>強調：</strong>射線本身看不見，看到的綠光是射線打到玻璃使玻璃發出的螢光；畫面上的藍色路徑只是幫助想像。電場、磁場的方向判斷國中不必深究，只要抓住「會被正極吸引」與「磁場也能使它轉彎」。</p>
  <p><strong>簡化：</strong>步驟①的放電形態只是示意；風扇實驗在歷史上曾被當作「粒子有動量」的證據，後來發現葉片轉動主要是被射線打熱後的熱效應，但「射線能傳遞能量、推動物體」的概念仍成立。④–⑥的偏轉依實際數值計算（電子 e/m = 1.76×10¹¹ C/kg，管長 30 cm、板長 6 cm、板距 2 cm），不考慮相對論效應與地磁。</p>
</section>
<style>#cath-canvas{height:min(78vh,700px);min-height:600px}
@media (max-width:760px){#cath-canvas{height:880px;min-height:860px}}</style>`,

    init(api) {
      api.$('cath-wheel-reset').addEventListener('click', () => {
        api.$('cath-step').value = 'wheel';
        api.$('cath-step').dispatchEvent(new Event('change', { bubbles: true }));
        wheelX = api.$('cath-rev').checked ? WHEEL.max - 0.6 : WHEEL.min + 0.6; wheelV = 0;
        api.redraw();
      });
    },

    playback(api) { return api.number('cath-speed'); },

    reset() { lastT = null; wheelX = WHEEL.min + 0.6; wheelV = 0; wheelAng = 0; },

    draw(api) {
      const P = read(api);
      const t = api.time;
      let dt = lastT === null ? 0 : t - lastT;
      if (dt < 0 || dt > 0.1) dt = dt < 0 ? 0 : 0.1;
      lastT = t;

      // 只顯示這一步用得到的控制項
      api.$('panel-cathode').querySelectorAll('[data-for]').forEach(el => {
        const show = el.dataset.for.split(' ').includes(P.step);
        if (el.hidden === show) el.hidden = !show;
        el.style.display = show ? '' : 'none';
      });

      // 風扇：射線推著走（速度為示意）
      if (P.step === 'wheel') {
        const dir = P.rev ? -1 : 1;
        const target = P.on ? dir * 1.1 * Math.sqrt(P.kv / 3) : 0;
        wheelV += (target - wheelV) * Math.min(1, dt * 1.5);
        wheelX += wheelV * dt;
        if (wheelX > WHEEL.max) { wheelX = WHEEL.max; if (wheelV > 0) wheelV = 0; }
        if (wheelX < WHEEL.min) { wheelX = WHEEL.min; if (wheelV < 0) wheelV = 0; }
        wheelAng -= wheelV * dt / WHEEL.axle;
      }

      // 介面文字
      api.setText('cath-kv-out', P.on ? `${P.kv.toFixed(1)} kV` : '關');
      api.setText('cath-pump-out', `${api.number('cath-pump')}%`);
      api.setText('cath-E-out', `${sg(api.number('cath-E'), 0)} V${api.number('cath-E') > 0 ? '（上板為正）' : api.number('cath-E') < 0 ? '（下板為正）' : ''}`);
      const Bv = api.number('cath-B');
      api.setText('cath-B-out', `${sg(Bv, 2)} mT${Bv > 0 ? ' ⊙' : Bv < 0 ? ' ⊗' : ''}`);
      api.setText('cath-speed-out', `${api.number('cath-speed').toFixed(2)}x`);

      const gun = P.step === 'efield' || P.step === 'bfield' || P.step === 'thomson';
      const res = gun && P.on ? beam(P) : null;
      const N = notes(P, res);

      // 徽章
      const pTxt = P.p >= 1 ? P.p.toFixed(0) : P.p >= 0.01 ? P.p.toFixed(P.p >= 0.1 ? 2 : 3) : sci(P.p, 1);
      api.$('cath-b1').innerHTML = P.step === 'pump'
        ? `管內氣壓 ${pTxt} mmHg<small>${P.p > 700 ? '等於一大氣壓' : `約為大氣壓的 1/${Math.round(760 / P.p).toLocaleString('en-US')}`}${P.glow > 0.5 && P.green < 0.5 ? '：氣體導電發光' : ''}</small>`
        : `已抽成高度真空<small>約為大氣壓的 1/1,000,000，射線幾乎不會撞到氣體分子</small>`;
      api.$('cath-b2').innerHTML = P.on
        ? `高壓 ${P.kv.toFixed(1)} kV<small>射線粒子速率約 ${sci(P.v, 1)} m/s，約光速的 ${(P.v / 2.998e8 * 100).toFixed(0)}%${P.step === 'thomson' ? '' : '（電壓愈大愈快）'}</small>`
        : '高壓電源：關<small>沒有電壓，陰極不會射出射線</small>';
      let b3 = '', b3s = '';
      if (!P.on) { b3 = '沒有射線'; b3s = '先打開高壓電源'; }
      else if (P.step === 'pump') { b3 = P.green > 0.5 ? '對面玻璃發綠光' : P.glow > 0.5 ? '整管發出輝光' : P.glow > 0.01 ? '開始放電' : '管子不亮'; b3s = P.green > 0.5 ? '綠光在陰極的正對面' : '繼續抽氣'; }
      else if (P.step === 'cross') { b3 = P.crossDown ? '影子消失' : '清楚的十字影子'; b3s = P.crossDown ? '整面玻璃都發光' : `影子放大約 ${((TUBE - 0.8) / (CROSS.x - 0.8)).toFixed(1)} 倍（直線幾何）`; }
      else if (P.step === 'wheel') { b3 = Math.abs(wheelV) > 0.05 ? `風扇${wheelV > 0 ? '向右' : '向左'}滾` : '風扇停在盡頭'; b3s = `位置 ${wheelX.toFixed(1)} cm（陰極在${P.rev ? '右' : '左'}端）`; }
      else if (res) {
        b3 = res.end === 'screen' ? `光點偏移 ${sg(res.Y, P.step === 'thomson' ? 2 : 1)} cm` : res.end === 'plate' ? '打到極板' : '打到玻璃管壁';
        b3s = res.end === 'screen' ? (Math.abs(res.Y) < 0.1 ? '幾乎沒有偏轉' : `向${res.Y > 0 ? '上' : '下'}偏`) : '螢幕上沒有光點';
      }
      api.$('cath-b3').innerHTML = `${b3}<small>${b3s}</small>`;
      let b4 = '', b4s = '';
      switch (P.step) {
        case 'pump': b4 = P.green > 0.5 ? '陰極射出某種射線' : '還看不出來'; b4s = P.green > 0.5 ? '看不見，但打到玻璃會發螢光' : '抽到接近真空再觀察'; break;
        case 'cross': b4 = '射線走直線'; b4s = '被金屬擋住，形成清楚的影子'; break;
        case 'wheel': b4 = '射線像有質量的粒子'; b4s = '能推動小風扇（傳遞能量）'; break;
        case 'efield': b4 = '射線帶負電'; b4s = '被正極板吸引；光不受電場影響'; break;
        case 'bfield': b4 = '射線是帶電粒子'; b4s = '運動的電荷在磁場中受力而轉彎'; break;
        case 'thomson': {
          const bal = res && res.end === 'screen' && Math.abs(res.Y) < 0.1 && P.Vp && P.B;
          if (bal) { const vm = Math.abs(P.Vp / (PL.d / 100)) / Math.abs(P.B * 1e-3); b4 = `平衡！v = E/B = ${sci(vm, 1)} m/s`; b4s = `陰極用${METALS[P.metal]}：粒子比氫原子輕約 1800 倍 → 電子`; }
          else { b4 = '調到光點回中央'; b4s = '電力 = 磁力時 v = E ÷ B'; }
          break;
        }
      }
      api.$('cath-b4').innerHTML = `${b4}<small>${b4s}</small>`;

      // 版面
      const { ctx, w, h } = api.resizeCanvas(api.$('cath-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680, pad = 10;
      let rT, rF, rN;
      if (compact) {
        rT = { x: pad, y: pad, w: w - 2 * pad, h: 250 };
        rF = { x: pad, y: rT.y + rT.h + pad, w: w - 2 * pad, h: 250 };
        rN = { x: pad, y: rF.y + rF.h + pad, w: w - 2 * pad, h: h - (rF.y + rF.h + 2 * pad) };
      } else {
        const th = Math.round(h * 0.56);
        rT = { x: pad, y: pad, w: w - 2 * pad, h: th };
        const bh = h - th - 3 * pad, fw = Math.min(bh, 300);
        rF = { x: pad, y: th + 2 * pad, w: fw, h: bh };
        rN = { x: 2 * pad + fw, y: th + 2 * pad, w: w - fw - 3 * pad, h: bh };
      }
      drawTube(api, ctx, rT, P, t, compact);
      drawFront(api, ctx, rF, P, res, t, compact);
      drawNotes(ctx, rN, N, compact);
    }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
