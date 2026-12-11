// 加熱曲線：比熱與潛熱。
// 功率 P 的加熱器加熱質量 m、−20 °C 的冰（1 atm），一路到 120 °C 的水蒸氣。
//   升溫段：Q = m c ΔT，溫度對時間的斜率 dT/dt = P/(mc)（冰 c = 2100、水 4186、水蒸氣 2010 J/kg·K）。
//   相變段：Q = m L，溫度不變（熔化 L_f = 3.34×10⁵ J/kg 在 0 °C；汽化 L_v = 2.26×10⁶ J/kg 在 100 °C）。
// 假設加熱器的熱全部被這些水吸收（沒有散熱），所以「吸收熱量 Q = P t」，T–t 圖與 T–Q 圖形狀相同。
// 分子圖是示意：同一溫度下，各相分子的平均動能（速率）相同；相變時溫度不變，吸收的熱用來拆開分子間的吸引（位能增加）。
(() => {
  const ID = 'phase';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155' };
  const C_ICE = 2100, C_W = 4186, C_S = 2010, LF = 3.34e5, LV = 2.26e6;
  const T_START = -20, T_END = 120;
  const HOLD = 4;                      // 畫完後停留（畫面秒）再重播
  const LAPSES = [30, 60, 120, 180, 300, 600, 900, 1200];   // 縮時：畫面 1 秒 = 幾秒加熱
  const SEG_COL = { ice: '#2563eb', melt: '#7c3aed', water: '#0891b2', boil: '#ea580c', steam: '#be123c' };

  // ---------- 熱學計算 ----------
  function segmentsOf(m) {
    return [
      { k: 'ice', name: '冰升溫', c: C_ICE, T0: T_START, T1: 0, Q: m * C_ICE * (0 - T_START) },
      { k: 'melt', name: '熔化', L: LF, T0: 0, T1: 0, Q: m * LF },
      { k: 'water', name: '水升溫', c: C_W, T0: 0, T1: 100, Q: m * C_W * 100 },
      { k: 'boil', name: '沸騰', L: LV, T0: 100, T1: 100, Q: m * LV },
      { k: 'steam', name: '水蒸氣升溫', c: C_S, T0: 100, T1: T_END, Q: m * C_S * (T_END - 100) }
    ];
  }
  function model(m, P) {
    const segs = segmentsOf(m);
    let acc = 0;
    for (const s of segs) { s.q0 = acc; acc += s.Q; s.q1 = acc; s.color = SEG_COL[s.k]; if (s.c) s.slope = P / (m * s.c); }
    const tTot = acc / P;
    const lapse = LAPSES.find(v => v >= tTot / 36) || LAPSES[LAPSES.length - 1];
    return { m, P, segs, Qtot: acc, tTot, lapse, key: `${m}|${P}` };
  }
  function stateAt(M, Q) {
    Q = Math.max(0, Math.min(M.Qtot, Q));
    let i = M.segs.findIndex(s => Q <= s.q1);
    if (i < 0) i = M.segs.length - 1;
    const s = M.segs[i];
    const f = s.Q > 0 ? (Q - s.q0) / s.Q : 1;
    const T = s.T0 + (s.T1 - s.T0) * f;
    return { Q, i, s, f, T };
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tagText(ctx, s, x, y, color, align = 'left', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
    return tw;
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const q = raw / p;
    return (q < 1.5 ? 1 : q < 3.5 ? 2 : q < 7.5 ? 5 : 10) * p;
  }
  // 溫度色：冷藍 → 熱紅（−20 ~ 120 °C）
  const TSTOPS = [[0, [37, 99, 235]], [0.22, [14, 165, 233]], [0.5, [202, 138, 4]], [0.75, [234, 88, 12]], [1, [190, 18, 60]]];
  function tempColor(Tc, alpha = 1) {
    const f = Math.max(0, Math.min(1, (Tc - T_START) / (T_END - T_START)));
    for (let i = 1; i < TSTOPS.length; i += 1) {
      if (f <= TSTOPS[i][0]) {
        const [f0, c0] = TSTOPS[i - 1], [f1, c1] = TSTOPS[i];
        const u = (f - f0) / (f1 - f0);
        const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * u));
        return `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
      }
    }
    return `rgba(190,18,60,${alpha})`;
  }
  const fmtKJ = J => { const k = J / 1000; return k >= 100 ? k.toFixed(0) : k >= 10 ? k.toFixed(1) : k.toFixed(2); };

  // ---------- 分子示意（小型二維分子動力學）----------
  const COLS = 8, ROWS = 6, N = COLS * ROWS;
  const BOX = 12, DIAM = 1.0, A_LAT = 1.08;
  const px = new Float64Array(N), py = new Float64Array(N), vx = new Float64Array(N), vy = new Float64Array(N);
  const sx = new Float64Array(N), sy = new Float64Array(N), ph1 = new Float64Array(N), ph2 = new Float64Array(N);
  const phase = new Int8Array(N);      // 0 固態 1 液態 2 氣態
  const fx = new Float64Array(N), fy = new Float64Array(N);
  let meltOrder = [], molT = 0, nSolid = N, nGas = 0;
  {
    const w = (COLS - 1) * A_LAT + A_LAT / 2;
    const x0 = (BOX - w) / 2;
    const scores = [];
    for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) {
      const i = r * COLS + c;
      sx[i] = x0 + c * A_LAT + (r % 2) * A_LAT / 2;
      sy[i] = DIAM / 2 + 0.02 + r * A_LAT * 0.866;
      ph1[i] = Math.random() * 6.283; ph2[i] = Math.random() * 6.283;
      // 先熔化的是表面（上方、兩側、貼著加熱底板的一層）
      scores.push([Math.min(c, COLS - 1 - c, ROWS - 1 - r, r * 1.3) + Math.random() * 0.9, i]);
    }
    meltOrder = scores.sort((a, b) => a[0] - b[0]).map(s => s[1]);
  }
  function gauss() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const vTherm = Tc => 3.2 * Math.sqrt((Tc + 273.15) / 273.15);    // 方均根速率（示意單位/秒），∝ √T
  function solidPos(i, Tc) {
    const amp = 0.075 * Math.sqrt((Tc + 273.15) / 273.15);
    px[i] = sx[i] + amp * (Math.sin(11 * molT + ph1[i]) + 0.6 * Math.sin(17.3 * molT + ph2[i]));
    py[i] = sy[i] + amp * (Math.cos(13 * molT + ph2[i]) + 0.6 * Math.sin(8.7 * molT + ph1[i]));
  }
  function resetMolecules() {
    phase.fill(0); nSolid = N; nGas = 0;
    for (let i = 0; i < N; i += 1) { px[i] = sx[i]; py[i] = sy[i]; vx[i] = 0; vy[i] = 0; }
  }
  function syncPhases(st, Tc) {
    const s = st.s;
    const wantSolid = s.k === 'ice' ? N : s.k === 'melt' ? N - Math.round(st.f * N) : 0;
    const wantGas = s.k === 'boil' ? Math.round(st.f * N) : s.k === 'steam' ? N : 0;
    if (wantSolid > nSolid || wantGas < nGas) resetMolecules();
    const v0 = vTherm(Tc) / Math.SQRT2;
    for (const i of meltOrder) {
      if (nSolid <= wantSolid) break;
      if (phase[i] !== 0) continue;
      phase[i] = 1; nSolid -= 1;
      vx[i] = gauss() * v0; vy[i] = Math.abs(gauss()) * v0 * 0.5;
    }
    while (nGas < wantGas) {
      // 最上方（液面）的液態分子先變成氣態；若還有固態就先熔化
      let best = -1;
      for (let i = 0; i < N; i += 1) if (phase[i] === 1 && (best < 0 || py[i] > py[best])) best = i;
      if (best < 0) { for (let i = 0; i < N; i += 1) if (phase[i] === 0) { best = i; nSolid -= 1; break; } }
      if (best < 0) break;
      phase[best] = 2; nGas += 1;
      vy[best] = Math.abs(vy[best]) + v0;
    }
  }
  function stepMolecules(dt, Tc) {
    const K = 320, ATT = 4, G = 16, GAMMA = 2.5;
    const vt = vTherm(Tc), sig = vt / Math.SQRT2;      // 每個分量的熱速度
    const H = 1 / 240;
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(H, left);
      left -= h;
      molT += h;
      for (let i = 0; i < N; i += 1) { if (phase[i] === 0) solidPos(i, Tc); fx[i] = 0; fy[i] = 0; }
      for (let i = 0; i < N; i += 1) {
        for (let j = i + 1; j < N; j += 1) {
          const dx = px[j] - px[i], dy = py[j] - py[i];
          const r2 = dx * dx + dy * dy;
          if (r2 > 2.4) continue;
          const r = Math.sqrt(r2) || 1e-6;
          let f = 0;
          if (r < DIAM) f = -K * (DIAM - r);                       // 排斥
          else if (phase[i] !== 2 && phase[j] !== 2 && r < 1.5) f = ATT;  // 液體分子間的吸引（固液之間也有）
          if (!f) continue;
          const ux = dx / r, uy = dy / r;
          fx[i] += f * ux; fy[i] += f * uy; fx[j] -= f * ux; fy[j] -= f * uy;
        }
      }
      let gasKE = 0, gasN = 0;
      for (let i = 0; i < N; i += 1) {
        if (phase[i] === 0) continue;
        if (phase[i] === 1) {
          // 液態：重力＋與周圍分子的隨機碰撞（Langevin 恆溫）
          const kick = Math.sqrt(2 * GAMMA * sig * sig * h);
          vx[i] += (fx[i] - GAMMA * vx[i]) * h + kick * gauss();
          vy[i] += (fy[i] - G - GAMMA * vy[i]) * h + kick * gauss();
        } else {
          vx[i] += fx[i] * h; vy[i] += fy[i] * h;
          gasKE += vx[i] * vx[i] + vy[i] * vy[i]; gasN += 1;
        }
        px[i] += vx[i] * h; py[i] += vy[i] * h;
        const lo = DIAM / 2, hi = BOX - DIAM / 2;
        if (px[i] < lo) { px[i] = 2 * lo - px[i]; vx[i] = Math.abs(vx[i]); }
        if (px[i] > hi) { px[i] = 2 * hi - px[i]; vx[i] = -Math.abs(vx[i]); }
        if (py[i] < lo) { py[i] = 2 * lo - py[i]; vy[i] = Math.abs(vy[i]); }
        if (py[i] > hi) { py[i] = 2 * hi - py[i]; vy[i] = -Math.abs(vy[i]); }
      }
      if (gasN) {
        // 氣態：彈性碰撞，整體速率緩慢調到該溫度的熱速率
        const vrms = Math.sqrt(gasKE / gasN) || vt;
        const lam = 1 + (vt / vrms - 1) * Math.min(1, h / 0.25);
        for (let i = 0; i < N; i += 1) if (phase[i] === 2) { vx[i] *= lam; vy[i] *= lam; }
      }
    }
  }

  // ---------- 場景：分子盒＋加熱器＋溫度計 ----------
  function drawScene(api, ctx, r, M, st, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const Tc = st.T;
    const thermoW = compact ? 64 : 78;
    const size = Math.min(r.w - thermoW - (compact ? 20 : 40), r.h - (compact ? 124 : 140));
    const bx = r.x + (compact ? 10 : 22), by = r.y + (compact ? 50 : 58);
    const k = size / BOX;
    const X = v => bx + v * k, Y = v => by + size - v * k;
    // 標題與狀態說明
    const s = st.s;
    const titles = compact ? {
      ice: '固態：分子在固定位置振動', melt: '熔化中：冰水共存，0 °C', water: '液態：分子可流動，仍互相吸引',
      boil: '沸騰中：水與水蒸氣共存，100 °C', steam: '氣態：分子幾乎自由運動'
    } : {
      ice: '固態（冰）：分子在固定位置振動',
      melt: '熔化中：冰水共存，溫度維持 0 °C',
      water: '液態：分子可以流動，彼此仍互相吸引',
      boil: '沸騰中：水與水蒸氣共存，溫度維持 100 °C',
      steam: '氣態（水蒸氣）：分子幾乎自由運動'
    };
    text(ctx, '分子示意（非實際比例）', r.x + 10, r.y + 14, C.axis, 13);
    tagText(ctx, titles[s.k], r.x + 10, r.y + 34, s.color, 'left', compact ? 13 : 14);
    // 容器
    ctx.fillStyle = '#ffffff'; ctx.fillRect(X(0), Y(BOX), size, size);
    // 分子間的鍵（固態：晶格；液態：近鄰的吸引）
    ctx.lineWidth = 1.4;
    for (const solidBond of [true, false]) {
      ctx.beginPath();
      for (let i = 0; i < N; i += 1) {
        if (phase[i] === 2) continue;
        for (let j = i + 1; j < N; j += 1) {
          if (phase[j] === 2) continue;
          if ((phase[i] === 0 && phase[j] === 0) !== solidBond) continue;
          const dx = px[j] - px[i], dy = py[j] - py[i];
          if (dx * dx + dy * dy > (solidBond ? 1.35 : 1.25)) continue;
          ctx.moveTo(X(px[i]), Y(py[i])); ctx.lineTo(X(px[j]), Y(py[j]));
        }
      }
      ctx.strokeStyle = solidBond ? 'rgba(37,99,235,.45)' : 'rgba(8,145,178,.3)';
      ctx.stroke();
    }
    const rad = DIAM * k * 0.42;
    ctx.fillStyle = tempColor(Tc, 0.92);
    ctx.beginPath();
    for (let i = 0; i < N; i += 1) { ctx.moveTo(X(px[i]) + rad, Y(py[i])); ctx.arc(X(px[i]), Y(py[i]), rad, 0, 2 * Math.PI); }
    ctx.fill();
    // 氣態分子畫速度短尾，看得出在飛
    ctx.strokeStyle = tempColor(Tc, 0.35); ctx.lineWidth = rad * 0.9;
    ctx.beginPath();
    for (let i = 0; i < N; i += 1) if (phase[i] === 2) { ctx.moveTo(X(px[i]), Y(py[i])); ctx.lineTo(X(px[i] - vx[i] * 0.18), Y(py[i] - vy[i] * 0.18)); }
    ctx.stroke();
    ctx.strokeStyle = C.wall; ctx.lineWidth = 3;
    ctx.strokeRect(X(0) - 1.5, Y(BOX) - 1.5, size + 3, size + 3);
    // 加熱器
    const hy = Y(0) + 4, hh = compact ? 16 : 20;
    const glow = 0.25 + 0.75 * Math.min(1, M.P / 3000);
    ctx.fillStyle = '#475569'; ctx.fillRect(X(0) - 8, hy, size + 16, hh);
    ctx.strokeStyle = `rgba(234,88,12,${glow})`; ctx.lineWidth = 3;
    ctx.beginPath();
    const coilN = 9;
    for (let i = 0; i <= coilN * 8; i += 1) {
      const u = i / (coilN * 8);
      const xx = X(0) + 4 + u * (size - 8), yy = hy + hh / 2 + Math.sin(u * coilN * 2 * Math.PI) * (hh / 2 - 4);
      if (i) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy);
    }
    ctx.stroke();
    const done = st.Q >= M.Qtot - 1e-6;
    text(ctx, done ? `加熱完成　P = ${M.P} W` : `加熱器　P = ${M.P} W`, X(0) + size / 2, hy + hh + 14, C.ink, 13, 'center', 'middle', 'bold ');
    // 溫度計
    const tx = X(BOX) + (compact ? 30 : 40), tTop = Y(BOX) + 4, tBot = Y(0) - 10;
    const TY = T => tBot - (tBot - tTop) * (T - (-30)) / 160;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(tx - 7, tTop - 6, 14, tBot - tTop + 6, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(tx, tBot + 6, 11, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tempColor(Tc);
    ctx.beginPath(); ctx.arc(tx, tBot + 6, 8, 0, 2 * Math.PI); ctx.fill();
    ctx.fillRect(tx - 3.5, TY(Tc), 7, tBot + 6 - TY(Tc));
    for (const T of [-20, 0, 20, 40, 60, 80, 100, 120]) {
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tx + 7, TY(T)); ctx.lineTo(tx + 12, TY(T)); ctx.stroke();
      if (T % 40 === 0 || T === 100 || (!compact && T % 20 === 0)) text(ctx, `${T}`, tx + 14, TY(T), C.axis, 12, 'left');
    }
    if (!compact) text(ctx, '°C', tx, tTop - 16, C.axis, 13, 'center');
    tagText(ctx, `${Tc.toFixed(1)} °C`, tx, tBot + 30, C.ink, 'center', 14);
    // 能量去哪裡（桌機版才有空間）
    if (!compact) {
      const flat = s.k === 'melt' || s.k === 'boil';
      const lines = flat
        ? ['溫度不變 → 分子平均動能不變。', '吸收的熱用來拆開分子間的吸引，', '變成分子的位能。']
        : ['溫度上升 → 分子平均動能增加，', '運動越來越劇烈。'];
      const y0 = hy + hh + 44;
      text(ctx, flat ? '熱量到哪裡去了？' : '吸收的熱 → 分子動能', X(0), y0, flat ? s.color : C.ink, 14, 'left', 'middle', 'bold ');
      lines.forEach((ln, i) => text(ctx, ln, X(0), y0 + 22 + i * 20, C.axis, 13));
    }
  }

  // ---------- T–t（或 T–Q）圖 ----------
  function drawGraph(api, ctx, r, M, st, ghost, xMode, showSlope, compact) {
    panel(ctx, r);
    const pad = { l: 46, r: 14, t: 34, b: 32 };
    const L = r.x + pad.l, R = r.x + r.w - pad.r, T0 = r.y + pad.t, B = r.y + r.h - pad.b;
    const xOf = (MM, q) => xMode === 'Q' ? q / 1000 : q / MM.P / 60;      // kJ 或 分鐘
    const xMaxRaw = Math.max(xOf(M, M.Qtot), ghost ? xOf(ghost, ghost.Qtot) : 0);
    const xs = niceStep(xMaxRaw, compact ? 4 : 8);
    const xMax = Math.ceil(xMaxRaw * 1.02 / xs) * xs;
    const yLo = -30, yHi = 135;
    const SX = v => L + (R - L) * v / xMax, SY = T => B - (B - T0) * (T - yLo) / (yHi - yLo);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let T = -20; T <= 120; T += 20) {
      ctx.beginPath(); ctx.moveTo(L, SY(T)); ctx.lineTo(R, SY(T)); ctx.stroke();
      text(ctx, `${T}`, L - 6, SY(T), C.axis, 12, 'right');
    }
    for (let v = 0; v <= xMax + 1e-9; v += xs) {
      ctx.beginPath(); ctx.moveTo(SX(v), T0); ctx.lineTo(SX(v), B); ctx.stroke();
      if (SX(v) < R - 50) text(ctx, `${+v.toFixed(2)}`, SX(v), B + 12, C.axis, 12, 'center');
    }
    text(ctx, xMode === 'Q' ? 'Q（kJ）' : 't（min）', R, B + 24, C.axis, 13, 'right');
    text(ctx, xMode === 'Q' ? '溫度 T 對吸收熱量 Q' : '加熱曲線：溫度 T（°C）對時間 t', r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(L, SY(0)); ctx.lineTo(R, SY(0)); ctx.stroke();
    // 上一次的曲線（灰色虛線）
    if (ghost) {
      ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(T_START));
      for (const s of ghost.segs) ctx.lineTo(SX(xOf(ghost, s.q1)), SY(s.T1));
      ctx.stroke(); ctx.restore();
      const lab = `虛線：上一次 m = ${ghost.m.toFixed(2)} kg、P = ${ghost.P} W`;
      text(ctx, lab, R - (compact ? 4 : 40), compact ? r.y + 34 : r.y + 16, '#64748b', 13, 'right');
    }
    // 整條曲線（淡）與已加熱部分（粗）
    ctx.lineCap = 'round';
    for (const s of M.segs) {
      const x0 = SX(xOf(M, s.q0)), x1 = SX(xOf(M, s.q1));
      ctx.strokeStyle = s.color; ctx.globalAlpha = 0.22; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, SY(s.T0)); ctx.lineTo(x1, SY(s.T1)); ctx.stroke();
      ctx.globalAlpha = 1;
      if (st.Q > s.q0) {
        const f = Math.min(1, (st.Q - s.q0) / s.Q);
        ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.moveTo(x0, SY(s.T0)); ctx.lineTo(x0 + (x1 - x0) * f, SY(s.T0 + (s.T1 - s.T0) * f)); ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
    // 相變平台標示
    const [ice, melt, water, boil, steam] = M.segs;
    const mx = (SX(xOf(M, melt.q0)) + SX(xOf(M, melt.q1))) / 2;
    const bxm = (SX(xOf(M, boil.q0)) + SX(xOf(M, boil.q1))) / 2;
    tagText(ctx, compact ? '熔化 0 °C' : '熔化（0 °C，溫度不變）', Math.max(L + 4, mx - 10), SY(0) - 14, melt.color, 'left');
    tagText(ctx, compact ? '沸騰 100 °C' : '沸騰（100 °C，溫度不變）', bxm, SY(100) - 14, boil.color, 'center');
    // 平台長度比較
    const mW = SX(xOf(M, melt.q1)) - SX(xOf(M, melt.q0)), bW = SX(xOf(M, boil.q1)) - SX(xOf(M, boil.q0));
    const yb = SY(100) + 16;
    ctx.strokeStyle = boil.color; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(SX(xOf(M, boil.q0)), yb - 5); ctx.lineTo(SX(xOf(M, boil.q0)), yb + 5); ctx.moveTo(SX(xOf(M, boil.q0)), yb); ctx.lineTo(SX(xOf(M, boil.q1)), yb); ctx.moveTo(SX(xOf(M, boil.q1)), yb - 5); ctx.lineTo(SX(xOf(M, boil.q1)), yb + 5); ctx.stroke();
    text(ctx, `平台長度 = 熔化的 ${(bW / mW).toFixed(1)} 倍`, bxm, yb + 14, boil.color, 13, 'center');
    // 斜率標示
    if (showSlope) {
      const unit = xMode === 'Q' ? '°C/kJ' : '°C/min';
      const sl = s => xMode === 'Q' ? 1000 / (M.m * s.c) : s.slope * 60;
      const f2 = v => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);
      const iceEnd = { x: SX(xOf(M, ice.q1)), y: SY(-10) };
      const wMid = { x: (SX(xOf(M, water.q0)) + SX(xOf(M, water.q1))) / 2, y: SY(50) };
      const sEnd = { x: SX(xOf(M, steam.q1)), y: SY(T_END) };
      tagText(ctx, compact ? `冰 ${f2(sl(ice))} ${unit}` : `冰：斜率 P/(mc冰) = ${f2(sl(ice))} ${unit}`, iceEnd.x + 10, SY(-21), ice.color, 'left');
      tagText(ctx, compact ? `水 ${f2(sl(water))}` : `水：斜率 P/(mc水) = ${f2(sl(water))} ${unit}`, wMid.x + 10, wMid.y + 8, water.color, 'left');
      tagText(ctx, compact ? `水蒸氣 ${f2(sl(steam))}` : `水蒸氣：斜率 = ${f2(sl(steam))} ${unit}`, sEnd.x - 4, SY(T_END) - 2 > T0 + 10 ? SY(126) : SY(T_END) + 14, steam.color, 'right');
      if (!compact) text(ctx, '水的比熱最大 → 升溫最慢（斜率最小）', wMid.x + 10, wMid.y + 28, C.axis, 13, 'left');
    }
    // 目前位置
    const cx = SX(xOf(M, st.Q)), cy = SY(st.T);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(cx, T0); ctx.lineTo(cx, B); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = tempColor(st.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }

  // ---------- 各段吸收熱量的長條 ----------
  function drawBar(api, ctx, r, M, st, compact) {
    const x0 = r.x + 8, x1 = r.x + r.w - 8, by = r.y + 26, bh = compact ? 26 : 30;
    text(ctx, compact ? '各段吸收的熱（長度 ∝ 熱量）' : `各段吸收的熱（長度 ∝ 熱量，總共 ${fmtKJ(M.Qtot)} kJ）`, x0, r.y + 10, C.ink, 14, 'left', 'middle', 'bold ');
    const SX = q => x0 + (x1 - x0) * q / M.Qtot;
    for (const s of M.segs) {
      ctx.fillStyle = s.color; ctx.globalAlpha = 0.16;
      ctx.fillRect(SX(s.q0), by, SX(s.q1) - SX(s.q0), bh);
      ctx.globalAlpha = 0.85;
      const q = Math.min(s.q1, Math.max(s.q0, st.Q));
      ctx.fillRect(SX(s.q0), by, SX(q) - SX(s.q0), bh);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(SX(s.q0), by); ctx.lineTo(SX(s.q0), by + bh); ctx.stroke();
    }
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, by + 0.5, x1 - x0 - 1, bh - 1);
    // 標籤：放得下就寫在長條裡，否則寫在下方
    ctx.font = `bold 13px ${FONT}`;
    const below = [];
    for (const s of M.segs) {
      const lab = s.c ? `${s.name} ${fmtKJ(s.Q)} kJ` : `${s.name} mL = ${fmtKJ(s.Q)} kJ`;
      const short = `${s.name.replace('升溫', '')} ${fmtKJ(s.Q)}`;
      const wSeg = SX(s.q1) - SX(s.q0);
      const fit = [lab, short].find(t => ctx.measureText(t).width + 10 < wSeg);
      if (fit) {
        // 已填滿的部分用白字、未填的部分用該段顏色（用裁切分兩次畫）
        const xc = SX(Math.min(s.q1, Math.max(s.q0, st.Q)));
        for (const [a, b, col] of [[SX(s.q0), xc, '#ffffff'], [xc, SX(s.q1), s.color]]) {
          if (b - a < 0.5) continue;
          ctx.save(); ctx.beginPath(); ctx.rect(a, by, b - a, bh); ctx.clip();
          text(ctx, fit, (SX(s.q0) + SX(s.q1)) / 2, by + bh / 2, col, 13, 'center', 'middle', 'bold ');
          ctx.restore();
        }
      }
      else below.push({ s, lab: short + ' kJ', cx: (SX(s.q0) + SX(s.q1)) / 2 });
    }
    let lastRight = -1e9;
    const ly = by + bh + 14;
    below.forEach(b => {
      const tw = ctx.measureText(b.lab).width;
      let left = b.s.k === 'ice' ? x0 : b.s.k === 'steam' ? x1 - tw : b.cx - tw / 2;
      left = Math.max(left, lastRight + 10);
      ctx.strokeStyle = b.s.color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.cx, by + bh); ctx.lineTo(Math.min(Math.max(b.cx, left), left + tw), ly - 7); ctx.stroke();
      text(ctx, b.lab, left, ly, b.s.color, 13, 'left', 'middle', 'bold ');
      lastRight = left + tw;
    });
    // 目前位置
    const cx = SX(st.Q);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(cx, by - 2); ctx.lineTo(cx - 6, by - 10); ctx.lineTo(cx + 6, by - 10); ctx.closePath(); ctx.fill();
    // 為什麼沸騰比熔化久
    const ratio = LV / LF;
    const lines = compact
      ? [`L汽化 / L熔化 = ${ratio.toFixed(1)}：沸騰平台長得多。汽化要把分子完全拉開，熔化只要讓分子離開固定位置（仍靠在一起）。`]
      : [`沸騰比熔化久：L汽化 / L熔化 = ${(LV / 1e6).toFixed(2)}×10⁶ / ${(LF / 1e5).toFixed(2)}×10⁵ = ${ratio.toFixed(1)}。`,
        '熔化只要讓分子離開固定位置（分子仍彼此靠近、互相吸引）；汽化要把分子完全拉開，還要推開外界大氣，所以需要的熱多得多。'];
    const out = [];
    ctx.font = `13px ${FONT}`;
    for (const ln of lines) {
      let cur = '';
      for (const ch of ln) {
        if (ctx.measureText(cur + ch).width > x1 - x0 && cur && !'，。、；：）'.includes(ch)) { out.push(cur); cur = ''; }
        cur += ch;
      }
      out.push(cur);
    }
    out.forEach((ln, i) => text(ctx, ln, x0, ly + (below.length ? 24 : 4) + i * 19, C.axis, 13));
  }

  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  let M = null, ghost = null, tStart = 0, lastApi = 0, lastKey = '';

  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>加熱曲線：比熱與潛熱</h2>
  <p class="module-copy">用固定功率加熱 −20 °C 的冰。升溫時吸熱 <span data-latex="Q=mc\Delta T"></span>，溫度上升的斜率 <span data-latex="\dfrac{\Delta T}{\Delta t}=\dfrac{P}{mc}"></span>；熔化與沸騰時吸熱 <span data-latex="Q=mL"></span>，溫度保持不變，形成平台。</p></div>
  <div class="legend" aria-label="加熱曲線圖例">
    <span class="blue"><i class="dot"></i>冰升溫</span>
    <span class="purple"><i class="dot"></i>熔化（0 °C）</span>
    <span><i class="dot" style="background:#0891b2"></i>水升溫</span>
    <span class="orange"><i class="dot"></i>沸騰（100 °C）</span>
    <span class="red"><i class="dot"></i>水蒸氣升溫</span>
    <span style="color:#64748b"><i class="dot" style="background:#94a3b8"></i>上一次的曲線</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="phase-b1">目前溫度<small></small></div>
  <div class="badge" id="phase-b2">升溫段<small></small></div>
  <div class="badge" id="phase-b3">熔化<small></small></div>
  <div class="badge" id="phase-b4">沸騰<small></small></div>
</div>
<div class="plot-wrap"><canvas id="phase-canvas" role="img" aria-label="加熱器加熱冰的分子示意圖與溫度計，右邊是溫度對時間的加熱曲線，有熔化與沸騰兩個平台，下方是各段吸收熱量的長條。"></canvas></div>
<div class="controls">
  <div class="control"><label for="phase-m">質量 m：<span id="phase-m-out">0.50 kg</span></label>
    <input id="phase-m" type="range" min="0.1" max="2" step="0.05" value="0.5"></div>
  <div class="control"><label for="phase-P">加熱功率 P：<span id="phase-P-out">1000 W</span></label>
    <input id="phase-P" type="range" min="200" max="3000" step="50" value="1000"></div>
  <div class="control"><label for="phase-x">橫軸</label>
    <select id="phase-x"><option value="t" selected>時間 t（分鐘）</option><option value="Q">吸收熱量 Q（kJ）</option></select></div>
  <div class="control"><label for="phase-speed">播放速度：<span id="phase-speed-out">1.00x</span></label>
    <input id="phase-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"phase-m": 0.5, "phase-P": 1000}'>0.5 kg、1000 W</button>
  <button type="button" class="preset" data-set='{"phase-m": 1, "phase-P": 1000}'>質量加倍（1 kg）</button>
  <button type="button" class="preset" data-set='{"phase-m": 0.5, "phase-P": 2000}'>功率加倍（2000 W）</button>
  <button type="button" class="preset" data-set='{"phase-m": 0.2, "phase-P": 400}'>小冰塊、小火（0.2 kg、400 W）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="phase-slope" checked>標示各段斜率 P/(mc)</label>
  <label class="check"><input type="checkbox" id="phase-ghost" checked>保留上一次的曲線比較</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先讓學生預測：一直加熱，溫度會一直上升嗎？播放後看到兩個平台：冰在 0 °C 熔化、水在 100 °C 沸騰時，加熱器仍在供熱，溫度卻不變。看左邊分子圖：溫度代表分子平均動能，平台期間分子速率不變，熱量用來拆開分子間的吸引（增加位能），所以 <span data-latex="Q=mL"></span> 而不是 <span data-latex="mc\Delta T"></span>。</p>
  <p><strong>比較：</strong>按「質量加倍」，每一段都變兩倍長（虛線是上一次）；按「功率加倍」，所有時間減半，但把橫軸改成「吸收熱量 Q」後兩條曲線完全重合：功率只改變快慢，不改變需要的熱。三段斜坡的斜率 <span data-latex="P/(mc)"></span> 不同：水的比熱最大，升溫最慢。</p>
  <p><strong>強調：</strong>沸騰平台約是熔化平台的 6.8 倍（<span data-latex="L_v/L_f"></span>）。動畫為縮時播放（畫面上方註明比例）；實際加熱時容器與空氣也會吸熱、散熱，曲線的轉角不會這麼尖。</p>
</section>
<style>#phase-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#phase-canvas{height:790px;min-height:770px}}</style>`,

    init(api) {
      resetMolecules();
    },

    playback(api) { return api.number('phase-speed'); },

    reset() { tStart = 0; lastApi = 0; resetMolecules(); },

    draw(api) {
      const m = api.number('phase-m'), P = api.number('phase-P');
      const xMode = api.$('phase-x').value;
      const key = `${m}|${P}`;
      const now = api.time;
      if (key !== lastKey) {
        if (M && api.$('phase-ghost').checked) ghost = M;
        M = model(m, P); lastKey = key; tStart = now; resetMolecules();
      }
      if (!api.$('phase-ghost').checked) ghost = null;
      if (now < lastApi) { tStart = now; resetMolecules(); }
      const dt = Math.max(0, Math.min(0.1, now - lastApi));
      lastApi = now;
      let tHeat = (now - tStart) * M.lapse;
      if (tHeat > M.tTot + HOLD * M.lapse) { tStart = now; tHeat = 0; resetMolecules(); }
      const st = stateAt(M, Math.min(M.tTot, tHeat) * P);
      syncPhases(st, st.T);
      if (dt > 0) stepMolecules(dt, st.T);

      // ---------- 數值 ----------
      api.setText('phase-m-out', `${m.toFixed(2)} kg`);
      api.setText('phase-P-out', `${P.toFixed(0)} W`);
      api.setText('phase-speed-out', `${api.number('phase-speed').toFixed(2)}x`);
      const [ice, melt, water, boil, steam] = M.segs;
      const stName = { ice: '冰', melt: `冰水共存（已熔化 ${(st.f * 100).toFixed(0)}%）`, water: '水', boil: `水與水蒸氣共存（已汽化 ${(st.f * 100).toFixed(0)}%）`, steam: '水蒸氣' }[st.s.k];
      const tNow = st.Q / P;
      setHTML(api, 'phase-b1', `T = ${st.T.toFixed(1)} °C<small>${stName}；t = ${(tNow / 60).toFixed(1)} min，已吸熱 ${api.math('Q=Pt')} = ${fmtKJ(st.Q)} kJ</small>`);
      setHTML(api, 'phase-b2', `升溫 ${api.math('Q=mc\\Delta T')}<small>冰 ${fmtKJ(ice.Q)} kJ、水 ${fmtKJ(water.Q)} kJ、水蒸氣 ${fmtKJ(steam.Q)} kJ；斜率 ${api.math('P/(mc)')}</small>`);
      setHTML(api, 'phase-b3', `熔化 ${api.math('Q=mL_f')} = ${fmtKJ(melt.Q)} kJ<small>${api.math('L_f')} = 3.34×10⁵ J/kg；需 ${(melt.Q / P / 60).toFixed(1)} min，0 °C 不變</small>`);
      setHTML(api, 'phase-b4', `沸騰 ${api.math('Q=mL_v')} = ${fmtKJ(boil.Q)} kJ<small>${api.math('L_v')} = 2.26×10⁶ J/kg；需 ${(boil.Q / P / 60).toFixed(1)} min，是熔化的 ${(LV / LF).toFixed(1)} 倍</small>`);

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('phase-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, graph, bar;
      if (compact) {
        scene = { x: 0, y: 0, w, h: Math.min(360, w * 0.62 + 130) };
        graph = { x: 4, y: scene.h + 6, w: w - 8, h: Math.round((h - scene.h) * 0.6) };
        bar = { x: 0, y: graph.y + graph.h + 10, w, h: h - graph.y - graph.h - 10 };
      } else {
        const lw = Math.round(Math.min(460, w * 0.37));
        scene = { x: 0, y: 0, w: lw, h };
        graph = { x: lw + 10, y: 8, w: w - lw - 18, h: Math.round(h * 0.66) };
        bar = { x: lw + 6, y: graph.y + graph.h + 12, w: w - lw - 10, h: h - graph.y - graph.h - 12 };
      }
      drawScene(api, ctx, scene, M, st, compact);
      const lapseTxt = M.lapse >= 60 ? `${M.lapse / 60} 分鐘` : `${M.lapse} 秒`;
      if (compact) text(ctx, `縮時：畫面 1 秒 = 加熱 ${lapseTxt}`, scene.x + 10, scene.y + scene.h - 12, C.axis, 13);
      else text(ctx, `縮時播放：畫面 1 秒 = 加熱 ${lapseTxt}`, scene.x + 10, scene.y + scene.h - 14, C.axis, 13);
      drawGraph(api, ctx, graph, M, st, ghost, xMode, api.$('phase-slope').checked, compact);
      drawBar(api, ctx, bar, M, st, compact);
    }
  };
})();
