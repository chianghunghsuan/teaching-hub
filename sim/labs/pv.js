// 理想氣體與 P-V 圖。
// 活塞－汽缸內有 n mol 單原子理想氣體：PV = nRT，內能 U = (3/2)nRT，γ = Cp/Cv = 5/3。
// 單位：P 用 kPa、V 用 L，所以 P·V 的單位剛好是 J（1 kPa·L = 1 J）。
//   等溫：W = nRT ln(V₂/V₁)，ΔU = 0，Q = W。
//   等壓：W = PΔV，ΔU = (3/2)nRΔT，Q = (5/2)nRΔT。
//   等容：W = 0，Q = ΔU。
//   絕熱：PV^γ = 定值，TV^(γ−1) = 定值，Q = 0，W = −ΔU = (P₁V₁ − P₂V₂)/(γ − 1)。
// 熱力學第一定律（高中課本寫法）：Q = ΔU + W，W 為氣體對外做的功，Q 為氣體吸收的熱。
// 過程是準靜態的：任何時刻氣體都處於平衡狀態，所以 P-V 圖上每一點都有意義。
// 分子動畫：分子的方均根速率 ∝ √T（畫面速度為示意比例）。
(() => {
  const ID = 'pv';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155', piston: '#64748b',
    Wpos: '#ea580c', Wneg: '#2563eb', Qin: '#be123c', Qout: '#2563eb', path: '#1f2933' };
  const R = 8.314, GAMMA = 5 / 3;
  const VMAX = 50;
  const MODES = {
    T: { name: '等溫', x: 'V' }, P: { name: '等壓', x: 'V' }, V: { name: '等容', x: 'T' },
    Q: { name: '絕熱', x: 'V' }, cycle: { name: '循環', x: 'V' }
  };
  const LEG_T = 2.4;   // 循環每一段的時間（畫面秒，播放速度 1x）

  // ---------- 熱力學 ----------
  function state(p, x) {
    const { mode, n, T1, V1 } = p;
    const P1 = n * R * T1 / V1;
    if (mode === 'T') return { V: x, T: T1, P: n * R * T1 / x };
    if (mode === 'P') return { V: x, P: P1, T: P1 * x / (n * R) };
    if (mode === 'V') return { V: V1, T: x, P: n * R * x / V1 };
    const T = T1 * Math.pow(V1 / x, GAMMA - 1);
    return { V: x, T, P: n * R * T / x };
  }
  // 從狀態 1 到 x 的功、內能變化、熱
  function energies(p, x) {
    const s1 = state(p, p.mode === 'V' ? p.T1 : p.V1), s = state(p, x);
    let W;
    if (p.mode === 'T') W = p.n * R * p.T1 * Math.log(s.V / p.V1);
    else if (p.mode === 'P') W = s1.P * (s.V - p.V1);
    else if (p.mode === 'V') W = 0;
    else W = (s1.P * s1.V - s.P * s.V) / (GAMMA - 1);
    const dU = 1.5 * p.n * R * (s.T - p.T1);
    return { W, dU, Q: dU + W, s, s1 };
  }
  // 矩形循環：A(V1,PA) → B(V2,PA) → C(V2,PC) → D(V1,PC) → A
  function cycleOf(p) {
    const PA = p.n * R * p.T1 / p.V1, PC = PA * p.ratio;
    const pts = [{ V: p.V1, P: PA, k: 'A' }, { V: p.V2, P: PA, k: 'B' }, { V: p.V2, P: PC, k: 'C' }, { V: p.V1, P: PC, k: 'D' }];
    const legs = [];
    for (let i = 0; i < 4; i += 1) {
      const a = pts[i], b = pts[(i + 1) % 4];
      const W = a.V === b.V ? 0 : a.P * (b.V - a.V);
      const dU = 1.5 * (b.P * b.V - a.P * a.V);
      legs.push({ a, b, W, dU, Q: dU + W, kind: a.V === b.V ? '等容' : '等壓' });
    }
    const Wnet = (PA - PC) * (p.V2 - p.V1);
    const Qin = legs.reduce((s, l) => s + Math.max(0, l.Q), 0);
    const Qout = legs.reduce((s, l) => s + Math.min(0, l.Q), 0);
    return { pts, legs, Wnet, Qin, Qout, PA, PC };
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
  function niceCeil(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => m <= k + 1e-9) * p;
  }
  // 溫度色：100 K 藍 → 1000 K 紅（對數刻度）
  const TSTOPS = [[0, [37, 99, 235]], [0.3, [14, 165, 233]], [0.55, [202, 138, 4]], [0.78, [234, 88, 12]], [1, [190, 18, 60]]];
  function tempColor(T, alpha = 1) {
    const f = Math.max(0, Math.min(1, Math.log(T / 150) / Math.log(1200 / 150)));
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
  const J = v => `${v < -0.05 ? '−' : ''}${Math.abs(v) >= 100 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(1)}`;
  function arrowHead(ctx, x, y, ang, color, size = 9) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x - size * Math.cos(ang - 0.42), y - size * Math.sin(ang - 0.42));
    ctx.lineTo(x - size * Math.cos(ang + 0.42), y - size * Math.sin(ang + 0.42));
    ctx.closePath(); ctx.fill();
  }

  // ---------- 分子 ----------
  const NM = 70;
  let aspect = 2;            // 汽缸全高 ÷ 寬（由畫面版面決定）
  const mx = new Float64Array(NM), my = new Float64Array(NM), mvx = new Float64Array(NM), mvy = new Float64Array(NM);
  for (let i = 0; i < NM; i += 1) {
    mx[i] = Math.random(); my[i] = Math.random() * 0.4;
    const a = Math.random() * 2 * Math.PI; mvx[i] = Math.cos(a); mvy[i] = Math.sin(a);
  }
  // 分子在寬 1、高 hgt（∝ V）的盒子裡運動；速率 ∝ √T
  function stepMolecules(dt, hgt, T) {
    const v = 0.55 * Math.sqrt(T / 300);    // 盒寬／秒
    let s2 = 0;
    for (let i = 0; i < NM; i += 1) s2 += mvx[i] * mvx[i] + mvy[i] * mvy[i];
    const lam = v / Math.sqrt(s2 / NM || 1);
    for (let i = 0; i < NM; i += 1) {
      mvx[i] *= lam; mvy[i] *= lam;
      mx[i] += mvx[i] * dt; my[i] += mvy[i] * dt;
      if (mx[i] < 0) { mx[i] = -mx[i]; mvx[i] = Math.abs(mvx[i]); }
      if (mx[i] > 1) { mx[i] = 2 - mx[i]; mvx[i] = -Math.abs(mvx[i]); }
      if (my[i] < 0) { my[i] = -my[i]; mvy[i] = Math.abs(mvy[i]); }
      if (my[i] > hgt) { my[i] = Math.max(0, 2 * hgt - my[i]); mvy[i] = -Math.abs(mvy[i]); }
    }
  }

  // ---------- 場景：汽缸 ----------
  function drawScene(api, ctx, r, p, cur, info, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const mode = p.mode;
    const cw = Math.min(compact ? 150 : 190, r.w * 0.46);
    const top = r.y + (compact ? 86 : 100), bottom = r.y + r.h - (compact ? 70 : 96);
    const cx = r.x + (r.w - cw) / 2 - (compact ? 20 : 10);
    const fullH = bottom - top;
    const gh = fullH * cur.V / VMAX;          // 氣體高度 ∝ V（截面積固定）
    aspect = fullH / cw;
    const py = bottom - gh;
    // 標題
    const titles = { T: '等溫：汽缸泡在恆溫槽中', P: '等壓：活塞上放固定重物', V: '等容：活塞被插銷固定', Q: '絕熱：汽缸包著絕熱材料', cycle: `矩形循環：${info.leg ? info.leg.kind : ''}過程` };
    text(ctx, titles[mode], r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, '分子速率 ∝ √T（示意）', r.x + 10, r.y + 36, C.axis, 13);
    // 外部環境
    if (mode === 'T') {
      ctx.fillStyle = 'rgba(14,165,233,.16)';
      ctx.fillRect(cx - 22, top + fullH * 0.08, cw + 44, fullH * 0.92 + 14);
      text(ctx, `恆溫槽 ${p.T1} K`, cx + cw / 2, bottom + 28, '#0369a1', 13, 'center', 'middle', 'bold ');
    }
    if (mode === 'Q') {
      ctx.save(); ctx.fillStyle = '#fde68a';
      for (const x0 of [cx - 16, cx + cw + 4]) ctx.fillRect(x0, top - 6, 12, fullH + 18);
      ctx.fillRect(cx - 16, bottom + 4, cw + 32, 10);
      ctx.strokeStyle = 'rgba(202,138,4,.5)'; ctx.lineWidth = 1;
      for (let y = top - 6; y < bottom + 14; y += 7) { ctx.beginPath(); ctx.moveTo(cx - 16, y); ctx.lineTo(cx - 4, y + 7); ctx.moveTo(cx + cw + 4, y); ctx.lineTo(cx + cw + 16, y + 7); ctx.stroke(); }
      ctx.restore();
      text(ctx, '絕熱材料：Q = 0', cx + cw / 2, bottom + 28, '#a16207', 13, 'center', 'middle', 'bold ');
    }
    // 氣體
    ctx.fillStyle = tempColor(cur.T, 0.12);
    ctx.fillRect(cx, py, cw, gh);
    const rad = compact ? 3 : 3.6;
    ctx.fillStyle = tempColor(cur.T, 0.9);
    ctx.beginPath();
    for (let i = 0; i < NM; i += 1) {
      const X = cx + rad + mx[i] * (cw - 2 * rad);
      const hW = cur.V / VMAX * aspect;
      const Y = bottom - rad - Math.min(my[i], hW) / hW * Math.max(0, gh - 2 * rad);
      ctx.moveTo(X + rad, Y); ctx.arc(X, Y, rad, 0, 2 * Math.PI);
    }
    ctx.fill();
    // 汽缸壁
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 2, top - 10); ctx.lineTo(cx - 2, bottom + 2); ctx.lineTo(cx + cw + 2, bottom + 2); ctx.lineTo(cx + cw + 2, top - 10); ctx.stroke();
    // 活塞
    const ph = 14;
    ctx.fillStyle = C.piston; ctx.fillRect(cx, py - ph, cw, ph);
    ctx.fillRect(cx + cw / 2 - 5, Math.max(r.y + 50, py - ph - 30), 10, 30);
    if (mode === 'P' || (mode === 'cycle' && info.leg && info.leg.kind === '等壓')) {
      ctx.fillStyle = '#334155'; ctx.fillRect(cx + cw * 0.22, py - ph - 30, cw * 0.56, 26);
      text(ctx, '重物', cx + cw / 2, py - ph - 17, '#ffffff', 13, 'center', 'middle', 'bold ');
    }
    if (mode === 'V' || (mode === 'cycle' && info.leg && info.leg.kind === '等容')) {
      ctx.fillStyle = '#0f172a';
      for (const x0 of [cx - 12, cx + cw - 4]) ctx.fillRect(x0, py - ph - 9, 16, 6);
      text(ctx, '插銷', cx + cw + 16, py - ph - 6, C.axis, 13, 'left');
    }
    // 熱與功的箭頭（看現在的變化方向）
    const qx = cx + cw / 2, qy = bottom + (mode === 'T' || mode === 'Q' ? 46 : 30);
    if (Math.abs(info.dQ) > 1e-6 && mode !== 'Q') {
      const inflow = info.dQ > 0;
      const col = inflow ? C.Qin : C.Qout;
      const y0 = inflow ? qy + 24 : qy - 4, y1 = inflow ? qy - 4 : qy + 24;
      ctx.strokeStyle = col; ctx.lineWidth = 4;
      for (const dx of [-28, 0, 28]) {
        ctx.beginPath(); ctx.moveTo(qx + dx, y0); ctx.lineTo(qx + dx, y1 + (inflow ? 8 : -8)); ctx.stroke();
        arrowHead(ctx, qx + dx, y1, inflow ? -Math.PI / 2 : Math.PI / 2, col, 11);
      }
      tagText(ctx, inflow ? '吸熱 Q > 0' : '放熱 Q < 0', qx + 46, qy + 10, col, 'left');
    }
    if (Math.abs(info.dV) > 1e-6) {
      const up = info.dV > 0;
      const col = up ? C.Wpos : C.Wneg;
      const ax = cx + cw + (compact ? 24 : 34), ay = py - ph / 2;
      ctx.strokeStyle = col; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ax, ay + (up ? 18 : -18)); ctx.lineTo(ax, ay + (up ? -12 : 12)); ctx.stroke();
      arrowHead(ctx, ax, ay + (up ? -18 : 18), up ? -Math.PI / 2 : Math.PI / 2, col, 11);
      const lab = up ? (compact ? '對外做功' : '氣體對外做功') : (compact ? '外界做功' : '外界對氣體做功');
      tagText(ctx, lab, ax + 8, ay + (up ? -26 : 26), col, 'left');
    }
    // 讀數
    const rows = [[`P = ${cur.P.toFixed(1)} kPa`, '#be123c'], [`V = ${cur.V.toFixed(1)} L`, '#2563eb'], [`T = ${cur.T.toFixed(0)} K`, tempColor(cur.T)]];
    rows.forEach(([s, col], i) => text(ctx, s, r.x + 10, r.y + r.h - (compact ? 50 : 66) + i * 20, col, 14, 'left', 'middle', 'bold '));
  }

  // ---------- P-V 圖 ----------
  function drawPV(api, ctx, r, p, cur, info, compact) {
    panel(ctx, r);
    const L = r.x + 50, Rr = r.x + r.w - (compact ? 14 : 20), T0 = r.y + 50, B = r.y + r.h - 32;
    const SX = V => L + (Rr - L) * V / (VMAX + 5);
    const SY = P => B - (B - T0) * P / info.Pmax;
    text(ctx, 'P-V 圖（陰影面積 = 氣體做的功 W）', r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    // 格線
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const pStep = info.Pmax / 5;
    for (let i = 0; i <= 5; i += 1) {
      const y = SY(pStep * i);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(Rr, y); ctx.stroke();
      text(ctx, (pStep * i).toFixed(pStep < 10 ? 1 : 0), L - 6, y, C.axis, 12, 'right');
    }
    for (let V = 0; V <= VMAX; V += compact ? 10 : 5) {
      ctx.beginPath(); ctx.moveTo(SX(V), T0); ctx.lineTo(SX(V), B); ctx.stroke();
      text(ctx, `${V}`, SX(V), B + 12, C.axis, 12, 'center');
    }
    text(ctx, 'V（L）', Rr, B + 24, C.axis, 13, 'right');
    text(ctx, 'P（kPa）', L - 44, T0 - 14, C.axis, 13, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0, Rr - L, B - T0); ctx.clip();
    // 背景等溫線
    const Ts = [100, 150, 200, 300, 400, 500, 600, 800, 1000, 1200, 1500, 2000, 3000, 4000, 6000];
    const labels = [];
    for (const T of Ts) {
      const nRT = p.n * R * T;
      if (nRT / (VMAX + 5) > info.Pmax) continue;           // 整條在圖外
      ctx.strokeStyle = tempColor(T, 0.45); ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (let i = 0; i <= 90; i += 1) {
        const V = 1 + (VMAX + 4) * i / 90;
        const y = SY(nRT / V);
        if (i) ctx.lineTo(SX(V), y); else ctx.moveTo(SX(V), y);
      }
      ctx.stroke();
      labels.push({ T, y: SY(nRT / (VMAX + 3)) });
    }
    // 功的面積
    if (p.mode === 'cycle') {
      const cy = info.cyc;
      ctx.fillStyle = cy.Wnet >= 0 ? 'rgba(234,88,12,.22)' : 'rgba(37,99,235,.2)';
      ctx.beginPath(); cy.pts.forEach((q, i) => i ? ctx.lineTo(SX(q.V), SY(q.P)) : ctx.moveTo(SX(q.V), SY(q.P))); ctx.closePath(); ctx.fill();
    } else if (p.mode !== 'V' && Math.abs(cur.V - p.V1) > 1e-6) {
      const pos = cur.V > p.V1;
      ctx.fillStyle = pos ? 'rgba(234,88,12,.24)' : 'rgba(37,99,235,.2)';
      ctx.beginPath(); ctx.moveTo(SX(p.V1), SY(0));
      for (const q of info.trace) ctx.lineTo(SX(q.V), SY(q.P));
      ctx.lineTo(SX(cur.V), SY(0)); ctx.closePath(); ctx.fill();
      // 斜線表示負功
      if (!pos) {
        ctx.save(); ctx.clip();
        ctx.strokeStyle = 'rgba(37,99,235,.35)'; ctx.lineWidth = 1;
        for (let x = SX(cur.V) - 400; x < SX(p.V1) + 10; x += 9) { ctx.beginPath(); ctx.moveTo(x, B); ctx.lineTo(x + 400, B - 400); ctx.stroke(); }
        ctx.restore();
      }
    }
    // 通過狀態 1 的等溫線（絕熱時比較用）
    if (p.mode === 'Q') {
      ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= 90; i += 1) { const V = 2 + (VMAX + 3) * i / 90; const y = SY(p.n * R * p.T1 / V); if (i) ctx.lineTo(SX(V), y); else ctx.moveTo(SX(V), y); }
      ctx.stroke(); ctx.restore();
    }
    // 計畫路徑（淡）與已走路徑
    ctx.lineJoin = 'round';
    if (p.mode === 'cycle') {
      const cy = info.cyc;
      ctx.strokeStyle = C.path; ctx.lineWidth = 2.6;
      ctx.beginPath(); cy.pts.forEach((q, i) => i ? ctx.lineTo(SX(q.V), SY(q.P)) : ctx.moveTo(SX(q.V), SY(q.P))); ctx.closePath(); ctx.stroke();
      cy.legs.forEach(l => {
        const mxp = (SX(l.a.V) + SX(l.b.V)) / 2, myp = (SY(l.a.P) + SY(l.b.P)) / 2;
        const ang = Math.atan2(SY(l.b.P) - SY(l.a.P), SX(l.b.V) - SX(l.a.V));
        if (Math.hypot(SX(l.b.V) - SX(l.a.V), SY(l.b.P) - SY(l.a.P)) > 24) arrowHead(ctx, mxp + 6 * Math.cos(ang), myp + 6 * Math.sin(ang), ang, C.path, 12);
      });
    } else {
      ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(31,41,51,.35)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); info.plan.forEach((q, i) => i ? ctx.lineTo(SX(q.V), SY(q.P)) : ctx.moveTo(SX(q.V), SY(q.P))); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = C.path; ctx.lineWidth = 3;
      ctx.beginPath(); info.trace.forEach((q, i) => i ? ctx.lineTo(SX(q.V), SY(q.P)) : ctx.moveTo(SX(q.V), SY(q.P))); ctx.stroke();
      const n = info.trace.length;
      if (n > 2) {
        const a = info.trace[n - 3], b = info.trace[n - 1];
        const d = Math.hypot(SX(b.V) - SX(a.V), SY(b.P) - SY(a.P));
        if (d > 1) arrowHead(ctx, SX(b.V), SY(b.P), Math.atan2(SY(b.P) - SY(a.P), SX(b.V) - SX(a.V)), C.path, 12);
      }
    }
    ctx.restore();
    // 等溫線標籤（右側，避免重疊）
    labels.sort((a, b) => a.y - b.y);
    let lastY = p.mode === 'Q' ? T0 + 14 : -1e9;
    for (const lb of labels) {
      if (lb.y < T0 + 8 || lb.y > B - 8 || lb.y - lastY < 16) continue;
      text(ctx, `${lb.T} K`, Rr - 4, lb.y - 7, tempColor(lb.T), 12, 'right', 'middle', 'bold ');
      lastY = lb.y;
    }
    // 端點標示
    const s1 = info.s1;
    if (p.mode === 'cycle') {
      for (const q of info.cyc.pts) {
        const right = q.V >= Math.max(p.V1, p.V2) - 1e-9, upper = q.P >= info.cyc.PA - 1e-9;
        tagText(ctx, q.k, SX(q.V) + (right ? 10 : -10), SY(q.P) + (upper ? -12 : 12), C.ink, right ? 'left' : 'right', 14);
      }
      const cyc = info.cyc;
      const cxm = (SX(p.V1) + SX(p.V2)) / 2, cym = (SY(cyc.PA) + SY(cyc.PC)) / 2;
      if (Math.abs(SY(cyc.PA) - SY(cyc.PC)) > 30 && Math.abs(SX(p.V1) - SX(p.V2)) > 90) {
        tagText(ctx, `淨功 W = 面積 = ${J(cyc.Wnet)} J`, cxm, cym, cyc.Wnet >= 0 ? C.Wpos : C.Wneg, 'center');
        text(ctx, cyc.Wnet >= 0 ? '順時針：氣體淨對外做功' : '逆時針：外界淨對氣體做功', cxm, cym + 20, C.axis, 13, 'center');
      }
    } else {
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(SX(s1.V), SY(s1.P), 4.5, 0, 2 * Math.PI); ctx.fill();
      tagText(ctx, '1', SX(s1.V) - 10, SY(s1.P) - 12, C.ink, 'right', 14);
      const end = info.plan[info.plan.length - 1];
      tagText(ctx, '2', SX(end.V) + 10, SY(end.P) - 12, '#64748b', 'left', 14);
      // 功的說明
      if (p.mode === 'V') {
        tagText(ctx, 'W = 0：體積不變，P-V 圖下沒有面積', SX(s1.V) + 14, SY(Math.max(cur.P, s1.P)) + (cur.P > s1.P ? -10 : -10) - 18, C.ink, 'left');
      } else if (Math.abs(cur.V - p.V1) > 0.6) {
        const xm = (SX(p.V1) + SX(cur.V)) / 2;
        const pos = cur.V > p.V1;
        const ytxt = Math.max(SY(Math.min(cur.P, s1.P)) + 22, B - (B - T0) * 0.18);
        tagText(ctx, `W ${pos ? '>' : '<'} 0`, xm, Math.min(B - 30, ytxt), pos ? C.Wpos : C.Wneg, 'center', 14);
        if (Math.abs(SX(cur.V) - SX(p.V1)) > 140) text(ctx, pos ? '膨脹：氣體對外做功' : '壓縮：外界對氣體做功', xm, Math.min(B - 10, ytxt + 20), pos ? C.Wpos : C.Wneg, 13, 'center');
      }
      if (p.mode === 'Q') tagText(ctx, '虛線：通過狀態 1 的等溫線（絕熱線較陡）', Rr - 6, T0 + 12, '#64748b', 'right');
    }
    // 目前狀態
    ctx.fillStyle = tempColor(cur.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(SX(cur.V), SY(cur.P), 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }

  // ---------- P-T 圖、V-T 圖 ----------
  // P-T 圖：等容線 P = (nR/V)T 是通過原點的直線；V-T 圖：等壓線 V = (nR/P)T 也是通過原點的直線。
  const HINTS = {
    PT: { T: '等溫：T 不變，是一條鉛直線', P: '等壓：P 不變，是一條水平線', V: '等容：P ∝ T，延長線通過原點（0 K）',
      Q: '絕熱：P ∝ T 的 2.5 次方，比等容線陡', cycle: '等壓段是水平線；等容段沿著通過原點的直線' },
    VT: { T: '等溫：T 不變，是一條鉛直線', P: '等壓：V ∝ T，延長線通過原點（0 K）', V: '等容：V 不變，是一條水平線',
      Q: '絕熱：V ∝ T 的 −1.5 次方，壓縮時溫度升高', cycle: '等容段是水平線；等壓段沿著通過原點的直線' }
  };
  function drawStateGraph(api, ctx, r, p, cur, info, compact, kind) {
    panel(ctx, r);
    const yq = kind === 'PT' ? 'P' : 'V';
    const small = r.h < 300;
    const L = r.x + 50, Rr = r.x + r.w - (compact ? 14 : 20), T0 = r.y + (small ? 64 : 70), B = r.y + r.h - 32;
    const pts = p.mode === 'cycle' ? info.cyc.pts.map(q => ({ V: q.V, P: q.P, T: q.P * q.V / (p.n * R), k: q.k })) : info.plan;
    const Tmax = niceCeil(Math.max(cur.T, ...pts.map(q => q.T)) * 1.18);
    const Ymax = yq === 'P' ? info.Pmax : 60;
    const SX = T => L + (Rr - L) * T / Tmax;
    const SY = v => B - (B - T0) * v / Ymax;
    const Y = q => SY(q[yq]);
    const title = kind === 'PT' ? 'P-T 圖（淡線：等容線）' : 'V-T 圖（淡線：等壓線）';
    text(ctx, title, r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, HINTS[kind][p.mode], r.x + 10, r.y + 36, C.axis, 13);
    // 格線與刻度
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i += 1) {
      const v = Ymax * i / 5, y = SY(v);
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(Rr, y); ctx.stroke();
      text(ctx, v.toFixed(v < 10 && v % 1 ? 1 : 0), L - 6, y, C.axis, 12, 'right');
      const T = Tmax * i / 5, x = SX(T);
      ctx.beginPath(); ctx.moveTo(x, T0); ctx.lineTo(x, B); ctx.stroke();
      text(ctx, `${T.toFixed(0)}`, x, B + 12, C.axis, 12, 'center');
    }
    text(ctx, 'T（K）', Rr, B + 24, C.axis, 13, 'right');
    text(ctx, yq === 'P' ? 'P（kPa）' : 'V（L）', L - 44, T0 - 13, C.axis, 13, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0, Rr - L, B - T0); ctx.clip();
    // 背景：通過原點的等容線（P-T）或等壓線（V-T）
    const fam = kind === 'PT' ? [5, 10, 15, 20, 30, 40, 50] : (() => { const s = niceCeil(info.Pmax / 6); return [1, 2, 3, 4, 5, 6, 8].map(k => k * s); })();
    const famLabels = [];
    for (const c of fam) {
      const slope = p.n * R / c;            // P-T：P/T = nR/V；V-T：V/T = nR/P
      ctx.strokeStyle = kind === 'PT' ? 'rgba(37,99,235,.25)' : 'rgba(190,18,60,.22)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(SX(Tmax), SY(slope * Tmax)); ctx.stroke();
      const Tend = Math.min(Tmax, Ymax / slope);
      famLabels.push({ c, x: SX(Tend), y: SY(slope * Tend) });
    }
    // 延長線通過原點
    const thru = (kind === 'PT' && p.mode === 'V') || (kind === 'VT' && p.mode === 'P');
    if (thru) {
      const s0 = pts[0];
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(SX(s0.T), Y(s0)); ctx.stroke(); ctx.restore();
    }
    // 路徑
    ctx.lineJoin = 'round';
    if (p.mode === 'cycle') {
      ctx.strokeStyle = C.path; ctx.lineWidth = 2.6;
      ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(SX(q.T), Y(q)) : ctx.moveTo(SX(q.T), Y(q))); ctx.closePath(); ctx.stroke();
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % 4];
        const ax = SX(a.T), ay = Y(a), bx = SX(b.T), by = Y(b);
        if (Math.hypot(bx - ax, by - ay) > 24) {
          const ang = Math.atan2(by - ay, bx - ax);
          arrowHead(ctx, (ax + bx) / 2 + 6 * Math.cos(ang), (ay + by) / 2 + 6 * Math.sin(ang), ang, C.path, 12);
        }
      });
    } else {
      ctx.save(); ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(31,41,51,.35)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); info.plan.forEach((q, i) => i ? ctx.lineTo(SX(q.T), Y(q)) : ctx.moveTo(SX(q.T), Y(q))); ctx.stroke(); ctx.restore();
      ctx.strokeStyle = C.path; ctx.lineWidth = 3;
      ctx.beginPath(); info.trace.forEach((q, i) => i ? ctx.lineTo(SX(q.T), Y(q)) : ctx.moveTo(SX(q.T), Y(q))); ctx.stroke();
      const n = info.trace.length;
      if (n > 2) {
        const a = info.trace[n - 3], b = info.trace[n - 1];
        if (Math.hypot(SX(b.T) - SX(a.T), Y(b) - Y(a)) > 1) arrowHead(ctx, SX(b.T), Y(b), Math.atan2(Y(b) - Y(a), SX(b.T) - SX(a.T)), C.path, 12);
      }
    }
    ctx.restore();
    // 背景線標籤（避免重疊）
    let lastX = -1e9, lastY = -1e9;
    famLabels.sort((a, b) => a.x - b.x || b.y - a.y);
    for (const lb of famLabels) {
      const atTop = lb.y < T0 + 4;
      const lx = atTop ? lb.x : Rr - 4, ly = atTop ? T0 + 9 : lb.y + 9;
      if (atTop ? lx - lastX < 46 : Math.abs(ly - lastY) < 16) continue;
      if (lx < L + 30) continue;
      text(ctx, kind === 'PT' ? `${lb.c} L` : `${lb.c.toFixed(lb.c < 10 ? 1 : 0)} kPa`, lx - 2, ly, kind === 'PT' ? '#2563eb' : '#be123c', 11, 'right', 'middle', 'bold ');
      if (atTop) lastX = lx; else lastY = ly;
    }
    if (thru) tagText(ctx, '延長線過原點（0 K）', SX(0) + 8, SY(0) - 14, '#64748b', 'left', 12);
    // 端點
    if (p.mode === 'cycle') {
      const cxm = pts.reduce((s, q) => s + SX(q.T), 0) / 4, cym = pts.reduce((s, q) => s + Y(q), 0) / 4;
      for (const q of pts) {
        const right = SX(q.T) >= cxm, below = Y(q) >= cym;
        tagText(ctx, q.k, SX(q.T) + (right ? 10 : -10), Y(q) + (below ? 12 : -12), C.ink, right ? 'left' : 'right', 14);
      }
    } else {
      const s1 = info.plan[0], end = info.plan[info.plan.length - 1];
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(SX(s1.T), Y(s1), 4.5, 0, 2 * Math.PI); ctx.fill();
      const sameSpot = Math.hypot(SX(end.T) - SX(s1.T), Y(end) - Y(s1)) < 20;
      tagText(ctx, '1', SX(s1.T) - 10, Y(s1) - 12, C.ink, 'right', 14);
      if (!sameSpot) tagText(ctx, '2', SX(end.T) + 10, Y(end) - 12, '#64748b', 'left', 14);
    }
    ctx.fillStyle = tempColor(cur.T); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(SX(cur.T), SY(cur[yq]), 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
  }

  // ---------- 狀態 ----------
  let xCur = null, baseKey = '', lastApi = 0, cycT = 0;
  let prevV = 0, prevQ = 0, dV = 0, dQ = 0;
  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }

  function readParams(api) {
    const mode = api.$('pv-mode').value;
    const p = { mode, n: api.number('pv-n'), T1: api.number('pv-T1'), V1: api.number('pv-V1'), target: api.number('pv-target'), ratio: api.number('pv-ratio') };
    p.V2 = p.target;
    return p;
  }
  function configureTarget(api, mode, keepValue) {
    const el = api.$('pv-target');
    if (MODES[mode].x === 'T') { el.min = '100'; el.max = '1200'; el.step = '10'; if (!keepValue) el.value = String(Math.min(1200, 2 * api.number('pv-T1'))); }
    else { el.min = '5'; el.max = '50'; el.step = '0.5'; if (!keepValue) el.value = String(mode === 'Q' ? Math.max(5, api.number('pv-V1') / 2.5) : Math.min(50, 2 * api.number('pv-V1'))); }
    api.$('pv-ratio').disabled = mode !== 'cycle';
    api.$('pv-ratio').closest('.control').style.opacity = mode === 'cycle' ? '' : 0.45;
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>理想氣體與 P-V 圖</h2>
  <p class="module-copy">汽缸內是 n mol 單原子理想氣體，<span data-latex="PV=nRT"></span>，內能 <span data-latex="U=\tfrac32nRT"></span>。氣體對外做的功 W 等於 P-V 圖上路徑下方的面積；熱力學第一定律 <span data-latex="Q=\Delta U+W"></span>。</p></div>
  <div class="legend" aria-label="P-V 圖圖例">
    <span style="color:#1f2933"><i class="dot" style="background:#1f2933"></i>過程路徑</span>
    <span class="orange"><i class="dot"></i>W &gt; 0（膨脹）</span>
    <span class="blue"><i class="dot"></i>W &lt; 0（壓縮）／放熱</span>
    <span class="red"><i class="dot"></i>吸熱 Q &gt; 0／高溫</span>
    <span style="color:#0ea5e9"><i class="dot" style="background:#0ea5e9"></i>等溫線（顏色 = 溫度）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pv-b1">狀態<small></small></div>
  <div class="badge" id="pv-b2">功<small></small></div>
  <div class="badge" id="pv-b3">內能變化<small></small></div>
  <div class="badge" id="pv-b4">熱<small></small></div>
</div>
<div class="plot-wrap"><canvas id="pv-canvas" role="img" aria-label="左邊是活塞汽缸與氣體分子動畫，右邊是 P-V 圖：背景為等溫線，過程路徑下方的面積代表氣體做的功。"></canvas></div>
<div class="controls">
  <div class="control"><label for="pv-mode">過程</label>
    <select id="pv-mode"><option value="T" selected>等溫過程</option><option value="P">等壓過程</option><option value="V">等容過程</option><option value="Q">絕熱過程（γ = 5/3）</option><option value="cycle">矩形循環（等壓＋等容）</option></select></div>
  <div class="control"><label for="pv-target"><span id="pv-target-name">終態體積 V₂</span>：<span id="pv-target-out">40 L</span></label>
    <input id="pv-target" type="range" min="5" max="50" step="0.5" value="40"></div>
  <div class="control"><label for="pv-n">莫耳數 n：<span id="pv-n-out">1.0 mol</span></label>
    <input id="pv-n" type="range" min="0.5" max="2" step="0.1" value="1"></div>
  <div class="control"><label for="pv-T1">初溫 T₁：<span id="pv-T1-out">300 K</span></label>
    <input id="pv-T1" type="range" min="200" max="600" step="10" value="300"></div>
  <div class="control"><label for="pv-V1">初體積 V₁：<span id="pv-V1-out">20 L</span></label>
    <input id="pv-V1" type="range" min="5" max="40" step="1" value="20"></div>
  <div class="control"><label for="pv-ratio">循環低壓 P_C / P_A：<span id="pv-ratio-out">0.50</span></label>
    <input id="pv-ratio" type="range" min="0.3" max="0.9" step="0.05" value="0.5"></div>
  <div class="control"><label for="pv-graph">要看的圖</label>
    <select id="pv-graph"><option value="PV" selected>P-V 圖</option><option value="PT">P-T 圖</option><option value="VT">V-T 圖</option><option value="all">三張圖一起看</option></select></div>
  <div class="control"><label for="pv-speed">播放速度：<span id="pv-speed-out">1.00x</span></label>
    <input id="pv-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="pv-p-T">等溫膨脹</button>
  <button type="button" class="preset" id="pv-p-P">等壓膨脹</button>
  <button type="button" class="preset" id="pv-p-V">等容加熱</button>
  <button type="button" class="preset" id="pv-p-Q">絕熱壓縮</button>
  <button type="button" class="preset" id="pv-p-cycle">矩形循環</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>拖動「終態」滑桿，活塞會慢慢移到新位置（準靜態過程），P-V 圖上畫出路徑，路徑下方到 V 軸的面積就是氣體對外做的功。膨脹時 W &gt; 0（橘色），壓縮時 W &lt; 0（藍色斜線）；等容時面積為零，W = 0。</p>
  <p><strong>四種過程：</strong>等溫：ΔU = 0，吸收的熱全部用來做功。等壓：吸收的熱一部分做功、一部分增加內能（<span data-latex="Q=\tfrac52nR\Delta T"></span>）。等容：熱全部變成內能。絕熱：Q = 0，壓縮時外界做的功全部變成內能，溫度上升（比較與虛線等溫線：絕熱線較陡）。</p>
  <p><strong>換個圖看：</strong>「要看的圖」可切到 P-T 圖或 V-T 圖。P-T 圖上的等容線、V-T 圖上的等壓線都是通過原點（0 K）的直線，這就是查理定律與給呂薩克定律；等溫過程在這兩張圖上都是鉛直線。選「三張圖一起看」可以比較同一個過程在三張圖上的樣子。</p>
  <p><strong>強調：</strong>循環一圈回到原狀態，ΔU = 0，所以淨吸熱 = 淨功 = 封閉面積；順時針是熱機（對外做功），逆時針則是外界對氣體做功。本頁的 W 一律指「氣體對外做的功」，<span data-latex="Q=\Delta U+W"></span>。</p>
</section>
<style>#pv-canvas{height:min(72vh,600px);min-height:540px}
#pv-canvas.all{height:min(86vh,760px);min-height:680px}
@media (max-width:760px){#pv-canvas{height:800px;min-height:780px}#pv-canvas.all{height:1420px;min-height:1420px}}</style>`,

    init(api) {
      const mark = id => document.querySelectorAll('#panel-pv .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      const presets = {
        'pv-p-T': ['T', 1, 300, 20, 40],
        'pv-p-P': ['P', 1, 300, 20, 40],
        'pv-p-V': ['V', 1, 300, 20, 600],
        'pv-p-Q': ['Q', 1, 300, 40, 10],
        'pv-p-cycle': ['cycle', 1, 400, 15, 40]
      };
      for (const [id, v] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          api.$('pv-mode').value = v[0]; api.$('pv-n').value = String(v[1]); api.$('pv-T1').value = String(v[2]); api.$('pv-V1').value = String(v[3]);
          configureTarget(api, v[0], true);
          api.$('pv-target').value = String(v[4]);
          if (v[0] === 'cycle') api.$('pv-ratio').value = '0.5';
          xCur = null; mark(id); api.redraw();
        });
      }
      api.$('pv-mode').addEventListener('change', () => { configureTarget(api, api.$('pv-mode').value, false); mark(null); });
      for (const id of ['pv-n', 'pv-T1', 'pv-V1', 'pv-target', 'pv-ratio']) api.$(id).addEventListener('input', () => mark(null));
      configureTarget(api, api.$('pv-mode').value, true);
    },

    playback(api) { return api.number('pv-speed'); },

    reset() { xCur = null; lastApi = 0; cycT = 0; },

    draw(api) {
      const p = readParams(api);
      const now = api.time;
      if (now < lastApi) { xCur = null; cycT = 0; }
      const dt = Math.max(0, Math.min(0.1, now - lastApi));
      lastApi = now;
      const key = [p.mode, p.n, p.T1, p.V1].join('|');
      const xStart = p.mode === 'V' ? p.T1 : p.V1;
      if (key !== baseKey || xCur === null) { baseKey = key; xCur = xStart; cycT = 0; prevV = p.V1; prevQ = 0; }

      let cur, info = {};
      if (p.mode === 'cycle') {
        const cyc = cycleOf(p);
        cycT = (cycT + dt) % (4 * LEG_T);
        const k = Math.floor(cycT / LEG_T), f = (cycT - k * LEG_T) / LEG_T;
        const leg = cyc.legs[k];
        const e = f * f * (3 - 2 * f);
        const V = leg.a.V + (leg.b.V - leg.a.V) * e, P = leg.a.P + (leg.b.P - leg.a.P) * e;
        cur = { V, P, T: P * V / (p.n * R) };
        info = { cyc, leg, k, f: e };
        info.dV = V - prevV;
        info.dQ = Math.abs(leg.Q) > 1e-6 && f < 1 ? Math.sign(leg.Q) : 0;
        const Pmax = Math.max(cyc.PA, cyc.PC);
        info.Pmax = niceCeil(Pmax * 1.25);
        info.s1 = { V: p.V1, P: cyc.PA, T: p.T1 };
        prevV = V;
      } else {
        // 目前的過程變數 x（V 或 T）以固定速率追向滑桿設定的終態
        const rate = MODES[p.mode].x === 'T' ? 260 : 12;
        const diff = p.target - xCur;
        xCur += Math.sign(diff) * Math.min(Math.abs(diff), rate * dt);
        const E = energies(p, xCur);
        cur = E.s;
        info = { E, s1: E.s1 };
        info.dV = cur.V - prevV;
        info.dQ = E.Q - prevQ;
        if (Math.abs(diff) < 1e-9) { info.dV = 0; info.dQ = 0; }
        prevV = cur.V; prevQ = E.Q;
        // 路徑：計畫（1 → 2）與已走（1 → 目前）
        const sample = (a, b, m) => Array.from({ length: m + 1 }, (_, i) => state(p, a + (b - a) * i / m));
        info.plan = sample(xStart, p.target, 80);
        info.trace = sample(xStart, xCur, 80);
        const Pall = info.plan.map(q => q.P);
        info.Pmax = niceCeil(Math.max(...Pall) * 1.2);
      }
      stepMolecules(dt, cur.V / VMAX * aspect, cur.T);

      // ---------- 數值 ----------
      const isT = MODES[p.mode].x === 'T';
      api.setText('pv-target-name', p.mode === 'cycle' ? '循環 V_B（= V_C）' : isT ? '終態溫度 T₂' : '終態體積 V₂');
      api.setText('pv-target-out', isT ? `${p.target.toFixed(0)} K` : `${p.target.toFixed(1)} L`);
      api.setText('pv-n-out', `${p.n.toFixed(1)} mol`);
      api.setText('pv-T1-out', `${p.T1.toFixed(0)} K`);
      api.setText('pv-V1-out', `${p.V1.toFixed(0)} L`);
      api.setText('pv-ratio-out', p.ratio.toFixed(2));
      api.setText('pv-speed-out', `${api.number('pv-speed').toFixed(2)}x`);
      setHTML(api, 'pv-b1', `P = ${cur.P.toFixed(1)} kPa，V = ${cur.V.toFixed(1)} L<small>T = ${cur.T.toFixed(0)} K；${api.math('PV=nRT')}，n = ${p.n.toFixed(1)} mol（1 kPa·L = 1 J）</small>`);
      if (p.mode === 'cycle') {
        const c = info.cyc;
        setHTML(api, 'pv-b2', `淨功 W = ${J(c.Wnet)} J<small>= 封閉面積 ${api.math('(P_A-P_C)(V_B-V_A)')}；現在 ${info.leg.a.k}→${info.leg.b.k}（${info.leg.kind}）</small>`);
        setHTML(api, 'pv-b3', `一圈 ΔU = 0<small>回到原狀態，內能不變；各段 ${c.legs.map(l => `${l.a.k}${l.b.k} ${J(l.dU)}`).join('、')} J</small>`);
        const eta = c.Qin > 0 ? c.Wnet / c.Qin * 100 : 0;
        setHTML(api, 'pv-b4', `吸熱 ${J(c.Qin)} J，放熱 ${J(-c.Qout)} J<small>淨熱 = 淨功；${c.Wnet > 0 ? `效率 ${api.math('\\eta=W/Q_{吸}')} = ${eta.toFixed(1)}%` : '逆時針：外界淨做功'}</small>`);
      } else {
        const E = info.E;
        const wf = { T: 'W=nRT\\ln\\dfrac{V}{V_1}', P: 'W=P\\Delta V', V: 'W=0', Q: 'W=\\dfrac{P_1V_1-PV}{\\gamma-1}' }[p.mode];
        setHTML(api, 'pv-b2', `W = ${J(E.W)} J<small>${api.math(wf)}；${Math.abs(E.W) < 0.05 ? '不做功' : E.W > 0 ? '氣體對外做功' : '外界對氣體做功'}</small>`);
        setHTML(api, 'pv-b3', `ΔU = ${J(E.dU)} J<small>${api.math('\\Delta U=\\tfrac32nR\\Delta T')}，ΔT = ${J(cur.T - p.T1)} K${p.mode === 'T' ? '（等溫：0）' : ''}</small>`);
        const qf = { T: 'Q=W', P: 'Q=\\tfrac52nR\\Delta T', V: 'Q=\\Delta U', Q: 'Q=0' }[p.mode];
        setHTML(api, 'pv-b4', `Q = ΔU + W = ${J(E.Q)} J<small>${api.math(qf)}；${Math.abs(E.Q) < 0.05 ? '不吸熱也不放熱' : E.Q > 0 ? '氣體吸熱' : '氣體放熱'}</small>`);
      }

      // ---------- 版面 ----------
      const view = api.$('pv-graph').value;
      api.$('pv-canvas').classList.toggle('all', view === 'all');
      const { ctx, w, h } = api.resizeCanvas(api.$('pv-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, graph;
      if (compact) {
        scene = { x: 0, y: 0, w, h: 340 };
        graph = { x: 4, y: 346, w: w - 8, h: h - 396 };   // 最下方留白給手機的浮動按鈕
      } else {
        const lw = Math.round(Math.min(420, w * 0.35));
        scene = { x: 0, y: 0, w: lw, h };
        graph = { x: lw + 10, y: 8, w: w - lw - 18, h: h - 16 };
      }
      drawScene(api, ctx, scene, p, cur, info, compact);
      if (view === 'all') {
        const g = graph, gap = 8;
        let rects;
        if (compact) {
          const gh = (g.h - 2 * gap) / 3;
          rects = [0, 1, 2].map(i => ({ x: g.x, y: g.y + i * (gh + gap), w: g.w, h: gh }));
        } else {
          const topH = Math.round(g.h * 0.54), bw = (g.w - gap) / 2;
          rects = [{ x: g.x, y: g.y, w: g.w, h: topH },
            { x: g.x, y: g.y + topH + gap, w: bw, h: g.h - topH - gap },
            { x: g.x + bw + gap, y: g.y + topH + gap, w: bw, h: g.h - topH - gap }];
        }
        drawPV(api, ctx, rects[0], p, cur, info, compact);
        drawStateGraph(api, ctx, rects[1], p, cur, info, true, 'PT');
        drawStateGraph(api, ctx, rects[2], p, cur, info, true, 'VT');
      } else if (view === 'PV') drawPV(api, ctx, graph, p, cur, info, compact);
      else drawStateGraph(api, ctx, graph, p, cur, info, compact, view);
    }
  };
})();
