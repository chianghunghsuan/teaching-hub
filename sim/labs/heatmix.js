// 熱平衡與混合。
// 兩個（或三個）物體放進絕熱容器（量熱器），彼此傳熱直到溫度相同。
//   不考慮相變時：放熱 = 吸熱 → Σ m c (T_f − T₀) = 0 → T_f = Σ m c T₀ / Σ m c。
//   加入 0 °C 的冰：以「0 °C 的水／固體」為零點的熱含量 H：一般物體 H = mcT；冰 H = −mL_f（全為冰）到 m c_水 T（全熔化後）。
//     總熱含量 E = Σ m c T₀ − m冰 L_f。E ≥ 0：冰全熔，T_f = E / Σ(mc)（冰熔成的水用 c_水）；
//     E < 0：熱不夠熔化全部的冰，T_f = 0 °C，剩下的冰 = −E / L_f。
// 動畫：每對物體間的熱流 = G (T_j − T_i)（G 為示意的導熱係數），熱量守恆，溫度近似指數趨近 T_f；時間尺度只是示意。
// 可選「散熱到環境」：每個物體另以 G_loss 向 25 °C 的室溫散熱，熱量不再守恆。
(() => {
  const ID = 'heatmix';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155', loss: '#94a3b8' };
  const MATS = {
    water: { name: '水', c: 4186, rho: 1000, liquid: true },
    oil: { name: '食用油', c: 1970, rho: 920, liquid: true },
    iron: { name: '鐵', c: 450, rho: 7870 },
    copper: { name: '銅', c: 385, rho: 8960 },
    al: { name: '鋁', c: 900, rho: 2700 },
    ice: { name: '冰（0 °C）', c: 4186, rho: 917, ice: true }   // c 用於熔化後的水
  };
  const LF = 3.34e5, C_W = 4186, T_ROOM = 25;
  const IDC = ['#7c3aed', '#0d9488', '#ca8a04'];   // A、B、C 的識別色（溫度用填色表示）
  const NAMES = ['A', 'B', 'C'];
  const DT = 0.01, SAMPLE = 0.05;

  // ---------- 熱學計算 ----------
  function readBodies(api) {
    const n = api.$('heatmix-use3').checked ? 3 : 2;
    const list = [];
    for (let i = 0; i < n; i += 1) {
      const k = NAMES[i];
      const mat = api.$(`heatmix-${k}-mat`).value;
      const M = MATS[mat];
      const m = api.number(`heatmix-${k}-m`);
      const T0 = M.ice ? 0 : api.number(`heatmix-${k}-T`);
      list.push({ i, k, mat, M, m, T0, C: m * M.c, H0: M.ice ? -m * LF : m * M.c * T0 });
    }
    return list;
  }
  const tempOf = (b, H) => b.M.ice ? Math.max(0, H) / b.C : H / b.C;
  function equilibrium(bodies) {
    const E = bodies.reduce((s, b) => s + b.H0, 0);
    const Csum = bodies.reduce((s, b) => s + b.C, 0);
    const iceMass = bodies.filter(b => b.M.ice).reduce((s, b) => s + b.m, 0);
    if (E >= 0 || !iceMass) return { Tf: E / Csum, iceLeft: 0, E };
    return { Tf: 0, iceLeft: -E / LF, E };
  }
  // 預先算好整段過程（參數改變時才重算）
  function simulate(bodies, loss) {
    const n = bodies.length;
    const Cmin = Math.min(...bodies.map(b => b.C));
    const G = 0.5 * Cmin;                 // W/K（示意）
    const GL = loss ? 0.06 * G : 0;
    const H = bodies.map(b => b.H0);
    const eq = equilibrium(bodies);
    const spread = Math.max(1, ...bodies.map(b => Math.abs(b.T0 - eq.Tf)));
    const samples = [];
    let t = 0, settle = null, lost = 0;
    const T = new Float64Array(n);
    const push = () => samples.push({ t, H: H.slice(), T: Array.from(T), lost });
    for (let i = 0; i < n; i += 1) T[i] = tempOf(bodies[i], H[i]);
    push();
    let tMax = 80;
    const dH = new Float64Array(n);
    while (t < tMax) {
      const sub = Math.round(SAMPLE / DT);
      for (let s = 0; s < sub; s += 1) {
        dH.fill(0);
        for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) {
          const q = G * (T[j] - T[i]) * DT;
          dH[i] += q; dH[j] -= q;
        }
        if (GL) for (let i = 0; i < n; i += 1) { const q = GL * (T_ROOM - T[i]) * DT; dH[i] += q; lost -= q; }
        for (let i = 0; i < n; i += 1) { H[i] += dH[i]; T[i] = tempOf(bodies[i], H[i]); }
        t += DT;
      }
      push();
      if (settle === null) {
        // 判斷是否已平衡（不散熱時的平衡；有散熱時用同樣的時間長度比較）
        const ok = bodies.every((b, i) => {
          const Tref = GL ? T.reduce((a, v) => a + v, 0) / n : eq.Tf;
          return Math.abs(T[i] - Tref) < 0.0015 * spread;
        });
        if (ok && t > 1) { settle = t; tMax = Math.min(tMax, (GL ? 2.2 : 1.15) * t + 1); }
      }
    }
    // 長條圖的比例尺：整段過程中最長的一條
    let qMax = 1;
    for (const sm of samples) {
      let out = Math.max(0, -sm.lost), inn = Math.max(0, sm.lost);
      bodies.forEach((b, i) => { const q = sm.H[i] - b.H0; if (q < 0) out -= q; else inn += q; });
      qMax = Math.max(qMax, out, inn);
    }
    return { samples, tEnd: samples[samples.length - 1].t, eq, G, GL, qMax };
  }
  function sampleAt(S, t) {
    const k = Math.min(S.samples.length - 1, Math.max(0, Math.round(t / SAMPLE)));
    return S.samples[k];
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
    ctx.fillStyle = 'rgba(255,255,255,.9)';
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
  // 溫度色：0 °C 藍 → 100 °C 紅
  const TSTOPS = [[0, [37, 99, 235]], [0.3, [14, 165, 233]], [0.55, [202, 138, 4]], [0.78, [234, 88, 12]], [1, [190, 18, 60]]];
  function tempColor(Tc, alpha = 1) {
    const f = Math.max(0, Math.min(1, Tc / 100));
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
  const kJ = J => { const v = Math.abs(J) / 1000; return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2); };
  const signed = J => `${J < -0.5 ? '−' : J > 0.5 ? '+' : ''}${kJ(J)}`;
  function letter(ctx, k, x, y, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 10, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, k, x, y + 0.5, '#ffffff', 13, 'center', 'middle', 'bold ');
  }

  // ---------- 場景：量熱器 ----------
  function drawScene(ctx, r, bodies, smp, loss, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const nb = bodies.length;
    const thW = compact ? 44 : 56;                       // 每支溫度計的寬
    const cw = Math.min(r.w - nb * thW - (compact ? 40 : 60), compact ? 230 : 320);
    const ch = Math.min(r.h - (compact ? 90 : 150), cw * (compact ? 0.95 : 1.25));
    const cx = r.x + (compact ? 22 : 34), cy = r.y + (compact ? 68 : 56);
    text(ctx, loss ? '容器會散熱到 25 °C 的環境' : '絕熱容器（量熱器）：熱量不會散失', r.x + 10, r.y + 16, loss ? '#64748b' : C.ink, 14, 'left', 'middle', 'bold ');
    // 外層保溫材
    const wall = compact ? 10 : 14;
    ctx.fillStyle = loss ? '#e2e8f0' : '#fde68a';
    ctx.fillRect(cx - wall, cy - wall, cw + 2 * wall, ch + 2 * wall);
    if (!loss) {
      ctx.save(); ctx.beginPath(); ctx.rect(cx - wall, cy - wall, cw + 2 * wall, ch + 2 * wall); ctx.clip();
      ctx.strokeStyle = 'rgba(202,138,4,.45)'; ctx.lineWidth = 1;
      for (let d = -ch; d < cw + ch; d += 7) { ctx.beginPath(); ctx.moveTo(cx - wall + d, cy - wall); ctx.lineTo(cx - wall + d - ch - 2 * wall, cy + ch + wall); ctx.stroke(); }
      ctx.restore();
    }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx, cy, cw, ch);
    // 體積比例：內部面積代表的總體積（自動縮放，示意）
    const vol = b => b.m / b.M.rho * 1000;          // L
    const Vtot = bodies.reduce((s, b) => s + vol(b), 0);
    const Vcap = Math.max(0.4, Vtot * 1.45);
    const pxPerL = cw * ch / Vcap;
    // 液體（含冰熔化成的水）由下往上，密度大的在下
    const liquids = [];
    const solids = [], ices = [];
    bodies.forEach((b, i) => {
      const T = smp.T[i];
      if (b.M.liquid) liquids.push({ b, i, V: vol(b), T });
      else if (b.M.ice) {
        const iceLeft = Math.max(0, -smp.H[i]) / LF;
        const melted = b.m - iceLeft;
        if (melted > 1e-6) liquids.push({ b, i, V: melted / 1000 * 1000, T, melt: true });
        if (iceLeft > 1e-6) ices.push({ b, i, V: iceLeft / 917 * 1000, T: 0, left: iceLeft });
      } else solids.push({ b, i, V: vol(b), T });
    });
    liquids.sort((a, b) => (b.b.M.rho - a.b.M.rho) || (a.i - b.i));
    let yTop = cy + ch;
    const labelSpots = [];
    for (const L of liquids) {
      const hgt = L.V * pxPerL / cw;
      yTop -= hgt;
      ctx.fillStyle = tempColor(L.T, 0.55); ctx.fillRect(cx, yTop, cw, hgt);
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, yTop); ctx.lineTo(cx + cw, yTop); ctx.stroke();
      labelSpots.push({ k: L.b.k, i: L.i, x: cx + cw - 16, y: yTop + Math.max(12, hgt / 2), lab: L.melt ? '冰熔成的水' : L.b.M.name });
    }
    // 固體：放在底部並排
    let sxp = cx + 10;
    for (const S of solids) {
      const side = Math.sqrt(S.V * pxPerL);
      ctx.fillStyle = tempColor(S.T, 0.95); ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
      ctx.fillRect(sxp, cy + ch - side, side, side); ctx.strokeRect(sxp, cy + ch - side, side, side);
      labelSpots.push({ k: S.b.k, i: S.i, x: sxp + side / 2, y: cy + ch - side / 2, lab: S.b.M.name, inside: side > 30 });
      sxp += side + 12;
    }
    // 冰：浮在最上層液面（約九成沒入）；沒有液體時放在底部
    let ix = cx + cw * 0.1;
    for (const I of ices) {
      const cubes = 3;
      const side = Math.min(cw * 0.24, Math.sqrt(I.V / cubes * pxPerL));
      const base = liquids.length ? yTop + side * 0.9 : cy + ch;
      for (let c = 0; c < cubes; c += 1) {
        const x0 = ix + c * (side + 6);
        ctx.fillStyle = 'rgba(219,234,254,.95)'; ctx.strokeStyle = '#60a5fa'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(x0, base - side, side, side, Math.min(5, side / 4)); ctx.fill(); ctx.stroke();
      }
      labelSpots.push({ k: I.b.k, i: I.i, x: ix + 1.5 * side + 6, y: base - side - 14, lab: `冰 ${I.left.toFixed(3)} kg` });
      ix += cubes * (side + 6) + 10;
    }
    ctx.strokeStyle = C.wall; ctx.lineWidth = 2;
    ctx.strokeRect(cx, cy, cw, ch);
    // 字母標籤
    for (const s of labelSpots) letter(ctx, s.k, s.x, s.y, IDC[s.i]);
    if (!compact) text(ctx, '體積依比例縮放（示意）；填色代表溫度', cx - wall, cy + ch + wall + 16, C.axis, 13);
    // 散熱箭頭
    if (loss) {
      const avg = smp.T.reduce((a, v) => a + v, 0) / smp.T.length;
      const out = avg > T_ROOM;
      for (const yy of [cy + ch * 0.3, cy + ch * 0.7]) {
        const a = { x: cx - wall - 2, y: yy }, b = { x: cx - wall - 2 - (compact ? 16 : 26), y: yy };
        const [p, q] = out ? [a, b] : [b, a];
        ctx.strokeStyle = C.loss; ctx.fillStyle = C.loss; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
        const dir = Math.sign(q.x - p.x);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - dir * 6, q.y - 4); ctx.lineTo(q.x - dir * 6, q.y + 4); ctx.closePath(); ctx.fill();
      }
    }
    // 溫度計（每個物體一支）
    const tx0 = cx + cw + wall + (compact ? 22 : 30);
    const tTop = cy + 8, tBot = cy + ch - 6;
    const TY = T => tBot - (tBot - tTop) * T / 100;
    bodies.forEach((b, i) => {
      const tx = tx0 + i * thW;
      const T = smp.T[i];
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.roundRect(tx - 6, tTop - 6, 12, tBot - tTop + 6, 6); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(tx, tBot + 6, 10, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = tempColor(T);
      ctx.beginPath(); ctx.arc(tx, tBot + 6, 7, 0, 2 * Math.PI); ctx.fill();
      ctx.fillRect(tx - 3, TY(Math.max(0, T)), 6, tBot + 6 - TY(Math.max(0, T)));
      letter(ctx, b.k, tx, tTop - 20, IDC[i]);
      text(ctx, `${T.toFixed(1)}°`, tx, tBot + 28, IDC[i], 13, 'center', 'middle', 'bold ');
    });
    // 溫度計刻度
    const tsx = tx0 + (nb - 1) * thW + 10;
    for (let T = 0; T <= 100; T += 20) {
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(tx0 - 8, TY(T)); ctx.lineTo(tsx, TY(T)); ctx.stroke();
      text(ctx, `${T}`, tsx + 3, TY(T), C.axis, 12, 'left');
    }
  }

  // ---------- T–t 圖 ----------
  function drawGraph(ctx, r, bodies, S, t, loss, compact) {
    panel(ctx, r);
    const L = r.x + 44, R = r.x + r.w - (compact ? 12 : 16), T0 = r.y + 32, B = r.y + r.h - 30;
    const tMax = S.tEnd;
    const SX = v => L + (R - L) * v / tMax, SY = T => B - (B - T0) * T / 105;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let T = 0; T <= 100; T += 20) { ctx.beginPath(); ctx.moveTo(L, SY(T)); ctx.lineTo(R, SY(T)); ctx.stroke(); text(ctx, `${T}`, L - 6, SY(T), C.axis, 12, 'right'); }
    const ts = niceStep(tMax, compact ? 4 : 8);
    for (let v = 0; v <= tMax + 1e-9; v += ts) {
      ctx.beginPath(); ctx.moveTo(SX(v), T0); ctx.lineTo(SX(v), B); ctx.stroke();
      if (SX(v) < R - 70) text(ctx, `${+v.toFixed(1)}`, SX(v), B + 12, C.axis, 12, 'center');
    }
    text(ctx, 't（s，示意）', R, B + 22, C.axis, 13, 'right');
    text(ctx, '溫度 T（°C）對時間', r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    // 平衡溫度
    const eq = S.eq;
    ctx.save(); ctx.setLineDash([7, 5]); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(L, SY(eq.Tf)); ctx.lineTo(R, SY(eq.Tf)); ctx.stroke();
    if (loss) { ctx.strokeStyle = C.loss; ctx.beginPath(); ctx.moveTo(L, SY(T_ROOM)); ctx.lineTo(R, SY(T_ROOM)); ctx.stroke(); }
    ctx.restore();
    const tfLab = eq.iceLeft > 0 ? `T_f = 0 °C（冰剩 ${eq.iceLeft.toFixed(3)} kg）` : `${loss ? '不散熱時 ' : ''}T_f = ${eq.Tf.toFixed(1)} °C`;
    const tfY = SY(eq.Tf) + (eq.Tf > 88 ? 14 : -12);
    tagText(ctx, tfLab, R - 6, tfY, C.ink, 'right');
    if (loss && Math.abs(T_ROOM - eq.Tf) > 6) tagText(ctx, '室溫 25 °C', R - 6, SY(T_ROOM) + (T_ROOM > eq.Tf ? -12 : 12), '#64748b', 'right');
    // 曲線
    const kEnd = Math.min(S.samples.length - 1, Math.round(t / SAMPLE));
    bodies.forEach((b, i) => {
      ctx.strokeStyle = IDC[i]; ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let k = 0; k <= kEnd; k += 1) { const s = S.samples[k]; const x = SX(s.t), y = SY(s.T[i]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke();
      const s = S.samples[kEnd];
      ctx.fillStyle = tempColor(s.T[i]); ctx.strokeStyle = IDC[i]; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(SX(s.t), SY(s.T[i]), 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    });
    // 起點標籤（避免重疊：依初溫排序後錯開）
    const starts = bodies.map((b, i) => ({ i, y: SY(S.samples[0].T[i]), lab: `${b.k} ${b.M.ice ? '冰' : b.M.name} ${S.samples[0].T[i].toFixed(0)} °C` }))
      .sort((a, b) => a.y - b.y);
    for (let k = 1; k < starts.length; k += 1) if (starts[k].y - starts[k - 1].y < 18) starts[k].y = starts[k - 1].y + 18;
    for (const s of starts) tagText(ctx, s.lab, L + 8, Math.min(B - 10, Math.max(T0 + 8, s.y + (s.y > B - 20 ? -10 : 0))), IDC[s.i], 'left');
  }

  // ---------- 放熱 = 吸熱 長條 ----------
  function drawHeat(ctx, r, bodies, S, smp, loss, compact) {
    const Q = bodies.map((b, i) => smp.H[i] - b.H0);
    const scaleMax = S.qMax;
    const lw = compact ? 62 : 84;
    const x0 = r.x + lw, x1 = r.x + r.w - 10;
    const SXq = q => (x1 - x0) * q / scaleMax;
    text(ctx, loss ? '熱量：放出的熱 = 吸收的熱 + 散失到環境' : '熱量：放出的熱 = 吸收的熱', r.x + 8, r.y + 12, C.ink, 14, 'left', 'middle', 'bold ');
    const bh = compact ? 24 : 28;
    const rows = [
      { lab: '放熱', y: r.y + 32, parts: bodies.map((b, i) => ({ i, q: -Math.min(0, Q[i]), b })).filter(p => p.q > 0) },
      { lab: '吸熱', y: r.y + 32 + bh + 12, parts: [] }
    ];
    bodies.forEach((b, i) => {
      if (Q[i] <= 0) return;
      if (b.M.ice) {
        const melt = Math.min(Q[i], b.m * LF);
        rows[1].parts.push({ i, q: melt, b, hatch: true, sub: '熔化' });
        if (Q[i] > melt) rows[1].parts.push({ i, q: Q[i] - melt, b, sub: '升溫' });
      } else rows[1].parts.push({ i, q: Q[i], b });
    });
    if (loss && smp.lost > 0) rows[1].parts.push({ i: -1, q: smp.lost, lossPart: true, lab: '散失' });
    if (loss && smp.lost < 0) rows[0].parts.push({ i: -1, q: -smp.lost, lossPart: true, lab: '環境供熱' });
    for (const row of rows) {
      text(ctx, row.lab, r.x + 8, row.y + bh / 2, C.ink, 14, 'left', 'middle', 'bold ');
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, row.y + 0.5, x1 - x0 - 1, bh - 1);
      let x = x0, total = 0;
      for (const p of row.parts) {
        const wq = SXq(p.q);
        ctx.fillStyle = p.lossPart ? C.loss : IDC[p.i];
        ctx.globalAlpha = p.hatch ? 0.55 : 0.85;
        ctx.fillRect(x, row.y, wq, bh);
        ctx.globalAlpha = 1;
        if (p.hatch) {
          ctx.save(); ctx.beginPath(); ctx.rect(x, row.y, wq, bh); ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2;
          for (let d = 0; d < wq + bh; d += 8) { ctx.beginPath(); ctx.moveTo(x + d, row.y); ctx.lineTo(x + d - bh, row.y + bh); ctx.stroke(); }
          ctx.restore();
        }
        const lab = p.lossPart ? `${p.lab} ${kJ(p.q)}` : `${p.b.k}${p.sub ? ' ' + p.sub : ''} ${kJ(p.q)}`;
        ctx.font = `bold 13px ${FONT}`;
        if (ctx.measureText(lab).width + 8 < wq) text(ctx, lab, x + wq / 2, row.y + bh / 2, '#ffffff', 13, 'center', 'middle', 'bold ');
        else if (ctx.measureText(p.lossPart ? p.lab : p.b.k).width + 6 < wq) text(ctx, p.lossPart ? p.lab : p.b.k, x + wq / 2, row.y + bh / 2, '#ffffff', 13, 'center', 'middle', 'bold ');
        x += wq; total += p.q;
      }
      row.total = total;
    }
    const yT = rows[1].y + bh + 14;
    const eqOK = Math.abs(rows[0].total - rows[1].total) < 0.01 * Math.max(1, rows[0].total);
    text(ctx, `放熱 ${kJ(rows[0].total)} kJ　${eqOK ? '=' : '≠'}　吸熱 ${kJ(rows[1].total)} kJ${loss ? (compact ? '（含散失）' : '（含散失／環境供熱）') : ''}`, x0, yT, C.ink, 13, 'left', 'middle', 'bold ');
    if (!compact && bodies.some(b => b.M.ice)) text(ctx, '斜線 = 冰熔化吸收的潛熱 mL', x1, yT, C.axis, 13, 'right');
  }

  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }

  // ---------- 狀態 ----------
  let S = null, simKey = '', tStart = 0, lastApi = 0, bodies = [];

  const PRESETS = {
    'heatmix-p-iron': { use3: false, A: ['iron', 0.5, 100], B: ['water', 0.5, 20] },
    'heatmix-p-water': { use3: false, A: ['water', 0.3, 80], B: ['water', 0.6, 20] },
    'heatmix-p-oil': { use3: false, A: ['water', 0.5, 80], B: ['oil', 0.5, 20] },
    'heatmix-p-melt': { use3: false, A: ['water', 0.5, 60], B: ['ice', 0.1, 0] },
    'heatmix-p-ice': { use3: false, A: ['water', 0.3, 40], B: ['ice', 0.2, 0] },
    'heatmix-p-three': { use3: true, A: ['copper', 0.4, 100], B: ['al', 0.4, 100], C: ['water', 0.4, 10] }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  const matOptions = sel => Object.entries(MATS).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${v.name}${v.ice ? '' : `（c = ${v.c}）`}</option>`).join('');
  const bodyControls = (k, mat, m, T) => `
  <div class="control"><label for="heatmix-${k}-mat"><b style="color:${IDC[NAMES.indexOf(k)]}">${k}</b> 物質</label>
    <select id="heatmix-${k}-mat">${matOptions(mat)}</select></div>
  <div class="control"><label for="heatmix-${k}-m"><b style="color:${IDC[NAMES.indexOf(k)]}">${k}</b> 質量：<span id="heatmix-${k}-m-out">${m.toFixed(2)} kg</span></label>
    <input id="heatmix-${k}-m" type="range" min="0.05" max="2" step="0.05" value="${m}"></div>
  <div class="control"><label for="heatmix-${k}-T"><b style="color:${IDC[NAMES.indexOf(k)]}">${k}</b> 初溫：<span id="heatmix-${k}-T-out">${T} °C</span></label>
    <input id="heatmix-${k}-T" type="range" min="0" max="100" step="1" value="${T}"></div>`;

  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>熱平衡與混合</h2>
  <p class="module-copy">溫度不同的物體放在一起，熱由高溫物體流向低溫物體，直到溫度相同（熱平衡）。容器絕熱時放出的熱等於吸收的熱：<span data-latex="\sum m c\,(T_f-T_0)=0\;\Rightarrow\;T_f=\dfrac{\sum m c\,T_0}{\sum m c}"></span>。加入冰時還要算熔化的潛熱 <span data-latex="mL_f"></span>。</p></div>
  <div class="legend" aria-label="熱平衡圖例">
    <span class="purple"><i class="dot"></i>物體 A</span>
    <span><i class="dot" style="background:#0d9488"></i>物體 B</span>
    <span class="yellow"><i class="dot"></i>物體 C</span>
    <span class="blue"><i class="dot"></i>填色：冷</span>
    <span class="red"><i class="dot"></i>填色：熱</span>
    <span style="color:#1f2933"><i class="dot" style="background:#1f2933"></i>平衡溫度 T_f（虛線）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="heatmix-b1">平衡溫度<small></small></div>
  <div class="badge" id="heatmix-b2">放熱<small></small></div>
  <div class="badge" id="heatmix-b3">吸熱<small></small></div>
  <div class="badge" id="heatmix-b4">熱容量<small></small></div>
</div>
<div class="plot-wrap"><canvas id="heatmix-canvas" role="img" aria-label="絕熱容器內的物體與各自的溫度計，旁邊是各物體溫度對時間的圖，以及放熱與吸熱的長條比較。"></canvas></div>
<div class="controls">${bodyControls('A', 'iron', 0.5, 100)}${bodyControls('B', 'water', 0.5, 20)}${bodyControls('C', 'copper', 0.3, 60)}
  <div class="control"><label for="heatmix-speed">播放速度：<span id="heatmix-speed-out">1.00x</span></label>
    <input id="heatmix-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="heatmix-p-iron">熱鐵塊放入冷水</button>
  <button type="button" class="preset" id="heatmix-p-water">冷熱水混合</button>
  <button type="button" class="preset" id="heatmix-p-oil">等質量的水與油</button>
  <button type="button" class="preset" id="heatmix-p-melt">冰塊全部熔化</button>
  <button type="button" class="preset" id="heatmix-p-ice">冰熔化不完</button>
  <button type="button" class="preset" id="heatmix-p-three">三個物體</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="heatmix-use3">加入第三個物體 C</label>
  <label class="check"><input type="checkbox" id="heatmix-loss">容器會散熱（不絕熱）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>從「熱鐵塊放入冷水」開始：100 °C 的鐵和 20 °C 的水質量相同，平衡溫度卻只有約 28 °C，因為水的比熱是鐵的 9 倍多。看下方長條：鐵放出的熱和水吸收的熱一樣長；溫度變化 ΔT 差很多，是因為熱容量 mc 不同（<span data-latex="Q=mc\Delta T"></span>）。再試「冷熱水混合」：同物質時 T_f 就是以質量加權的平均。</p>
  <p><strong>冰：</strong>「冰塊全部熔化」時，水先付出 <span data-latex="mL_f"></span> 把冰熔化，再一起升溫，所以 T_f 比只算 mcΔT 低很多。「冰熔化不完」：溫水放出的熱（降到 0 °C 為止）小於熔化全部冰所需的 <span data-latex="mL_f"></span>，最後停在 0 °C、冰水共存，剩下的冰 = (所需 − 可放出) / <span data-latex="L_f"></span>。</p>
  <p><strong>強調：</strong>溫度趨近的快慢（時間軸）只是示意，真正的快慢取決於接觸面積、攪拌等；但最後的平衡溫度只由 m、c、T₀ 決定。勾選「容器會散熱」可看到實際實驗為何量到的溫度偏離理論值。</p>
</section>
<style>#heatmix-canvas{height:min(72vh,600px);min-height:540px}
@media (max-width:760px){#heatmix-canvas{height:880px;min-height:860px}}</style>`,

    init(api) {
      const mark = id => document.querySelectorAll('#panel-heatmix .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      const syncDisabled = () => {
        const use3 = api.$('heatmix-use3').checked;
        for (const k of NAMES) {
          const off = k === 'C' && !use3;
          const ice = api.$(`heatmix-${k}-mat`).value === 'ice';
          for (const f of ['mat', 'm', 'T']) api.$(`heatmix-${k}-${f}`).disabled = off || (f === 'T' && ice);
          api.$(`heatmix-${k}-mat`).closest('.control').style.opacity = off ? 0.45 : '';
          api.$(`heatmix-${k}-m`).closest('.control').style.opacity = off ? 0.45 : '';
          api.$(`heatmix-${k}-T`).closest('.control').style.opacity = off || ice ? 0.45 : '';
        }
      };
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('heatmix-use3').checked = p.use3;
          for (const k of NAMES) {
            if (!p[k]) continue;
            api.$(`heatmix-${k}-mat`).value = p[k][0];
            api.$(`heatmix-${k}-m`).value = String(p[k][1]);
            api.$(`heatmix-${k}-T`).value = String(p[k][2]);
          }
          mark(id); syncDisabled(); api.redraw();
        });
      }
      for (const k of NAMES) for (const f of ['mat', 'm', 'T']) {
        api.$(`heatmix-${k}-${f}`).addEventListener('input', () => { mark(null); syncDisabled(); });
        api.$(`heatmix-${k}-${f}`).addEventListener('change', () => { mark(null); syncDisabled(); });
      }
      api.$('heatmix-use3').addEventListener('change', () => { mark(null); syncDisabled(); });
      syncDisabled();
    },

    playback(api) { return api.number('heatmix-speed'); },

    reset() { tStart = 0; lastApi = 0; },

    draw(api) {
      bodies = readBodies(api);
      const loss = api.$('heatmix-loss').checked;
      const key = JSON.stringify(bodies.map(b => [b.mat, b.m, b.T0])) + loss;
      const now = api.time;
      if (key !== simKey) { S = simulate(bodies, loss); simKey = key; tStart = now; }
      if (now < lastApi) tStart = now;
      lastApi = now;
      const t = Math.min(S.tEnd, Math.max(0, now - tStart));
      const smp = sampleAt(S, t);

      // ---------- 數值 ----------
      for (const k of NAMES) {
        api.setText(`heatmix-${k}-m-out`, `${api.number(`heatmix-${k}-m`).toFixed(2)} kg`);
        api.setText(`heatmix-${k}-T-out`, api.$(`heatmix-${k}-mat`).value === 'ice' ? '0 °C（冰）' : `${api.number(`heatmix-${k}-T`).toFixed(0)} °C`);
      }
      api.setText('heatmix-speed-out', `${api.number('heatmix-speed').toFixed(2)}x`);
      const eq = S.eq;
      const hasIce = bodies.some(b => b.M.ice);
      if (eq.iceLeft > 0) {
        setHTML(api, 'heatmix-b1', `T_f = 0 °C，冰剩 ${eq.iceLeft.toFixed(3)} kg<small>放熱降到 0 °C 為止只有 ${kJ(eq.E + bodies.filter(b => b.M.ice).reduce((s, b) => s + b.m * LF, 0))} kJ，不夠熔化全部的冰</small>`);
      } else {
        setHTML(api, 'heatmix-b1', `T_f = ${eq.Tf.toFixed(1)} °C<small>${hasIce ? api.math('T_f=\\dfrac{\\sum mcT_0-m_{冰}L_f}{\\sum mc}') : api.math('T_f=\\dfrac{\\sum mcT_0}{\\sum mc}')}${loss ? '（不散熱時）' : ''}</small>`);
      }
      // 理論上的最終熱量（不散熱）
      const QfTheo = bodies.map(b => {
        if (!b.M.ice) return b.C * (eq.Tf - b.T0);
        const melted = b.m - Math.min(b.m, eq.iceLeft);
        return melted * LF + (eq.iceLeft > 0 ? 0 : b.C * eq.Tf);
      });
      const desc = (b, i) => {
        const q = QfTheo[i];
        if (b.M.ice) {
          const melted = b.m - Math.min(b.m, eq.iceLeft);
          return `${b.k} 冰：熔化 ${api.math('mL_f')} = ${kJ(melted * LF)}${eq.iceLeft > 0 ? '' : `＋升溫 ${kJ(b.C * eq.Tf)}`} kJ`;
        }
        return `${b.k} ${b.M.name}：${b.m.toFixed(2)}×${b.M.c}×${Math.abs(eq.Tf - b.T0).toFixed(1)} = ${kJ(q)} kJ`;
      };
      const losers = bodies.map((b, i) => [b, i]).filter(([b, i]) => QfTheo[i] < -0.5);
      const gainers = bodies.map((b, i) => [b, i]).filter(([b, i]) => QfTheo[i] > 0.5);
      const sumOut = -losers.reduce((s, [b, i]) => s + QfTheo[i], 0), sumIn = gainers.reduce((s, [b, i]) => s + QfTheo[i], 0);
      setHTML(api, 'heatmix-b2', `放熱 Q放 = ${kJ(sumOut)} kJ<small>${losers.map(([b, i]) => desc(b, i)).join('；') || '—'}</small>`);
      setHTML(api, 'heatmix-b3', `吸熱 Q吸 = ${kJ(sumIn)} kJ<small>${gainers.map(([b, i]) => desc(b, i)).join('；') || '—'}</small>`);
      if (loss) {
        setHTML(api, 'heatmix-b4', `散失到環境 ${kJ(smp.lost)} kJ<small>不絕熱：放熱 ≠ 吸熱；現在 ${bodies.map((b, i) => `${b.k} ${smp.T[i].toFixed(1)} °C`).join('、')}</small>`);
      } else {
        setHTML(api, 'heatmix-b4', `熱容量 ${api.math('mc')}<small>${bodies.map(b => `${b.k} ${b.C.toFixed(0)} J/K`).join('、')}；${hasIce ? '冰另需潛熱' : 'mc 大的溫度變化小'}</small>`);
      }

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('heatmix-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, graph, heat;
      if (compact) {
        scene = { x: 0, y: 0, w, h: 318 };
        heat = { x: 4, y: h - 180, w: w - 8, h: 128 };   // 最下方留白：手機的暫停／重設按鈕浮在右下角
        graph = { x: 4, y: scene.h + 6, w: w - 8, h: heat.y - scene.h - 16 };
      } else {
        const lw = Math.round(Math.min(500, w * 0.42));
        scene = { x: 0, y: 0, w: lw, h };
        heat = { x: lw + 6, y: h - 128, w: w - lw - 10, h: 120 };
        graph = { x: lw + 10, y: 8, w: w - lw - 18, h: heat.y - 20 };
      }
      drawScene(ctx, scene, bodies, smp, loss, compact);
      drawGraph(ctx, graph, bodies, S, t, loss, compact);
      drawHeat(ctx, heat, bodies, S, smp, loss, compact);
    }
  };
})();
