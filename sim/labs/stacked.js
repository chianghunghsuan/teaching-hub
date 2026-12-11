// 疊體與摩擦力。
// 上塊 A（m₁）疊在下塊 B（m₂）上，B 放在地面。A–B 之間：μs₁、μk₁；B–地面：μs₂、μk₂。g = 9.8 m/s²。
// 水平外力 F（向右）施在下塊或上塊，系統從靜止開始。判斷順序（以「假設 → 檢查靜摩擦夠不夠」的方式）：
//   正向力：A–B 之間 N₁ = m₁g；地面對 B：N₂ = (m₁+m₂)g。
//   F 施在下塊：
//     F ≤ μs₂N₂ → 都不動（地面靜摩擦 = F）。
//     否則假設一起動：a = (F − μk₂N₂)/(m₁+m₂)；A 只靠 B 給的靜摩擦加速，需要 f = m₁a。
//       m₁a ≤ μs₁m₁g → 一起運動；否則相對滑動：a_A = μk₁g，a_B = (F − μk₁m₁g − μk₂N₂)/m₂。
//   F 施在上塊：
//     F ≤ μs₁m₁g 且 F ≤ μs₂N₂ → 都不動。
//     F > μs₂N₂ 時假設一起動：a = (F − μk₂N₂)/(m₁+m₂)，A 需要的靜摩擦 f = F − m₁a ≤ μs₁m₁g → 一起運動。
//     否則 A 打滑：a_A = (F − μk₁m₁g)/m₁；B 被 A 的動摩擦 μk₁m₁g 往前拖，
//       若 μk₁m₁g ≤ μs₂N₂ 則 B 不動，否則 a_B = (μk₁m₁g − μk₂N₂)/m₂。
// A–B 間的摩擦力 f（作用在 A）與 f′（作用在 B）是一對作用力與反作用力：大小相等、方向相反。
// 參數固定、從靜止出發，所以各塊都是等加速度：x = ½at²；上塊重心到達下塊邊緣時動畫停止。
(() => {
  const ID = 'stacked';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = {
    W: '#be123c', N: '#0d9488', f: '#ea580c', f2: '#92400e', F: '#334155', a: '#7c3aed', aB: '#a855f7',
    v: '#15803d', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569',
    A: '#2563eb', B: '#64748b'
  };
  const G = 9.8;
  const LB = 1.2, HB = 0.28;   // 下塊長、高（m，示意）
  const LA = 0.5, HA = 0.24;   // 上塊長、高
  const TMAX = 3.2, HOLD = 1.4;

  let anim = { key: '', tStart: 0 };
  let lastApiTime = 0;
  const curveCache = new Map();

  // ---------- 物理 ----------
  function readParams(api) {
    const P = {
      apply: api.$('stacked-apply').value,
      m1: api.number('stacked-m1'), m2: api.number('stacked-m2'),
      us1: api.number('stacked-us1'), uk1: api.number('stacked-uk1'),
      us2: api.number('stacked-us2'), uk2: api.number('stacked-uk2'),
      F: api.number('stacked-F')
    };
    P.M = P.m1 + P.m2;
    P.N1 = P.m1 * G;
    P.N2 = P.M * G;
    P.key = [P.apply, P.m1, P.m2, P.us1, P.uk1, P.us2, P.uk2].join('|');
    return P;
  }

  // 回傳 { state, a1, a2, f1（地板以外：B 對 A 的摩擦力，向右為正）, f2（地面對 B 的摩擦力，向右為正）}
  function solve(P, F) {
    const eps = 1e-9;
    const { m1, m2, M, N1, N2, us1, uk1, us2, uk2 } = P;
    if (P.apply === 'bottom') {
      if (F <= us2 * N2 + eps) return { state: 'rest', a1: 0, a2: 0, f1: 0, f2: -F };
      const a = (F - uk2 * N2) / M;
      const need = m1 * a;                         // A 只受 B 的摩擦力：f = m₁a
      if (need <= us1 * N1 + eps) return { state: 'together', a1: a, a2: a, f1: need, f2: -uk2 * N2 };
      const a1 = uk1 * G;
      const a2 = (F - uk1 * N1 - uk2 * N2) / m2;
      return { state: 'slip', a1, a2, f1: uk1 * N1, f2: -uk2 * N2 };
    }
    // F 施在上塊
    if (F <= us1 * N1 + eps && F <= us2 * N2 + eps) return { state: 'rest', a1: 0, a2: 0, f1: -F, f2: -F };
    if (F > us2 * N2 + eps) {
      const a = (F - uk2 * N2) / M;
      const need = F - m1 * a;                     // A：F − f = m₁a
      if (need <= us1 * N1 + eps) return { state: 'together', a1: a, a2: a, f1: -need, f2: -uk2 * N2 };
    }
    const a1 = (F - uk1 * N1) / m1;
    const drive = uk1 * N1;                        // A 給 B 的動摩擦（向右）
    let a2, f2, bStill = false;
    if (drive <= us2 * N2 + eps) { a2 = 0; f2 = -drive; bStill = true; }
    else { a2 = (drive - uk2 * N2) / m2; f2 = -uk2 * N2; }
    if (a1 < a2 - eps) {                           // 不合理的係數組合（μk₂ 很大等）：退回一起運動
      const a = Math.max(0, (F - uk2 * N2) / M);
      return { state: 'together', a1: a, a2: a, f1: -(F - m1 * a), f2: -(F - M * a) };
    }
    return { state: 'slip', a1, a2, f1: -drive, f2, bStill };
  }

  // a–F 曲線與臨界外力（掃描後二分逼近狀態改變的位置）
  function curves(P, xMax) {
    const key = P.key + '|' + xMax;
    if (curveCache.has(key)) return curveCache.get(key);
    const n = 320, pts = [];
    for (let i = 0; i <= n; i++) { const F = xMax * i / n; pts.push({ F, ...solve(P, F) }); }
    const edges = [];
    for (let i = 1; i <= n; i++) {
      if (pts[i].state !== pts[i - 1].state) {
        let lo = pts[i - 1].F, hi = pts[i].F;
        const s0 = pts[i - 1].state;
        for (let k = 0; k < 40; k++) { const mid = (lo + hi) / 2; if (solve(P, mid).state === s0) lo = mid; else hi = mid; }
        edges.push({ F: (lo + hi) / 2, from: s0, to: pts[i].state });
      }
    }
    if (curveCache.size > 12) curveCache.clear();
    curveCache.set(key, { pts, edges });
    return curveCache.get(key);
  }
  // 從靜止到開始滑動的臨界外力（若存在且不太大）
  function slipForce(P) {
    const { edges } = curves(P, 400);
    const e = edges.find(x => x.to === 'slip');
    return e ? e.F : null;
  }
  function moveForce(P) {
    const { edges } = curves(P, 400);
    const e = edges.find(x => x.from === 'rest');
    return e ? e.F : null;
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function num(v, d = 2) { return `${v < -1e-9 ? '−' : ''}${Math.abs(v).toFixed(d)}`; }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function labelBox(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  // 由 o 出發、沿單位向量 u、長度 len 的箭頭；label 放在箭頭尖端外側
  function vec(api, ctx, o, u, len, color, label, opts = {}) {
    if (Math.abs(len) < 3) return;
    const e = { x: o.x + u.x * len, y: o.y + u.y * len };
    api.drawArrow(ctx, o.x, o.y, e.x, e.y, color, opts.width || 1.25);
    if (!label) return;
    const s = Math.sign(len);
    const lx = e.x + u.x * s * (opts.gap ?? 12) + (opts.lx || 0);
    const ly = e.y + u.y * s * (opts.gap ?? 12) + (opts.ly || 0);
    const align = opts.align || (u.x * s > 0.3 ? 'left' : u.x * s < -0.3 ? 'right' : 'center');
    labelBox(ctx, label, lx, ly, color, align);
  }
  function block(ctx, x, y, w, h, fill, stroke, name) {
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    if (name) text(ctx, name, x + w / 2, y + h / 2, '#ffffff', 15, 'center', 'middle', 'bold ');
  }

  // ---------- 場景 ----------
  function drawScene(api, ctx, P, S, t, tEnd, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const groundH = compact ? 50 : 56;
    const floor = r.y + r.h - groundH;
    const s = Math.min(r.w * (compact ? 0.56 : 0.44) / LB, (floor - r.y - 96) / (HB + HA));
    const tt = Math.min(t, tEnd);
    const xA = 0.5 * S.a1 * tt * tt, xB = 0.5 * S.a2 * tt * tt;
    const rel = xA - xB;
    const cx = r.x + r.w * (compact ? 0.42 : 0.47);                    // 鏡頭跟著 B：B 的中心固定在這裡，地面刻度往後退
    // 地面
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(r.x, floor, r.w, groundH);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r.x, floor); ctx.lineTo(r.x + r.w, floor); ctx.stroke();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    const tick = 0.25;
    const k0 = Math.floor((xB - (cx - r.x) / s) / tick) - 1, k1 = Math.ceil((xB + (r.x + r.w - cx) / s) / tick) + 1;
    for (let k = k0; k <= k1; k++) {
      const X = cx + (k * tick - xB) * s;
      const big = k % 4 === 0;
      ctx.beginPath(); ctx.moveTo(X, floor); ctx.lineTo(X, floor + (big ? 10 : 5)); ctx.stroke();
    }
    // 下塊 B
    const bw = LB * s, bh = HB * s, aw = LA * s, ah = HA * s;
    const bx = cx - bw / 2, by = floor - bh;
    block(ctx, bx, by, bw, bh, 'rgba(100,116,139,.78)', '#475569', '');
    text(ctx, `B  ${P.m2.toFixed(1)} kg`, bx + 10, by + bh / 2, '#ffffff', 14, 'left', 'middle', 'bold ');
    // 上塊 A
    const ax = cx + rel * s - aw / 2, ay = by - ah;
    block(ctx, ax, ay, aw, ah, 'rgba(37,99,235,.78)', '#1d4ed8', '');
    text(ctx, compact ? 'A' : `A ${P.m1.toFixed(1)} kg`, ax + aw / 2, ay + ah / 2, '#ffffff', 14, 'center', 'middle', 'bold ');
    // 外力 F
    if (P.F > 0.05) {
      const onTop = P.apply === 'top';
      const fy = onTop ? ay + ah / 2 : by + bh / 2;
      const fx = onTop ? ax + aw : bx + bw;
      const len = compact ? 42 : 60;
      api.strokeSegment(ctx, { x: fx, y: fy }, { x: fx + 6, y: fy }, C.F, 2);
      api.drawArrow(ctx, fx + 6, fy, fx + 6 + len, fy, C.F, 1.4);
      if (compact) labelBox(ctx, `F = ${P.F.toFixed(1)} N`, Math.min(fx + 6 + len, r.x + r.w - 6), fy - 18, C.F, 'right');
      else labelBox(ctx, `F = ${P.F.toFixed(1)} N`, fx + 10 + len, fy - (onTop ? 16 : 0), C.F, 'left');
    }
    // 速度、加速度（A 畫在上方，B 畫在地面區）
    if (api.$('stacked-motion').checked) {
      const vA = S.a1 * tt, vB = S.a2 * tt;
      const vRef = Math.max(1e-6, Math.abs(S.a1) * tEnd, Math.abs(S.a2) * tEnd, 0.5);
      const kv = (compact ? 60 : 90) / vRef;
      const ka = (compact ? 40 : 56) / Math.max(4, Math.abs(S.a1), Math.abs(S.a2));
      const row = (y, x0, val, k, col, lab) => {
        if (Math.abs(val) < 1e-6) { text(ctx, `${lab} = 0`, x0, y, col, 13, 'left', 'middle', 'bold '); return; }
        api.drawArrow(ctx, x0, y, x0 + val * k, y, col, 1.2);
        text(ctx, `${lab} = ${Math.abs(val).toFixed(2)}`, x0 + Math.max(0, val * k) + 8, y, col, 13, 'left', 'middle', 'bold ');
      };
      const xa0 = ax + aw / 2 - (compact ? 30 : 40);
      row(ay - 40, xa0, vA, kv, C.v, 'v_A');
      row(ay - 18, xa0, S.a1, ka, C.a, 'a_A');
      const xb0 = bx + 6;
      row(floor + (compact ? 16 : 18), xb0, vB, kv, C.v, 'v_B');
      row(floor + (compact ? 36 : 40), xb0, S.a2, ka, C.aB, 'a_B');
    }
    // 狀態
    const atEdge = S.state === 'slip' && Math.abs(rel) >= LB / 2 - 1e-6 && t >= tEnd - 1e-6;
    const status = S.state === 'rest' ? '都不動：地面靜摩擦撐住'
      : S.state === 'together' ? '一起運動：A、B 加速度相同'
        : S.bStill ? '上塊打滑，下塊不動' : '相對滑動：A、B 加速度不同';
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, status);
    if (atEdge) api.drawSceneLabel(ctx, r.x + 6, r.y + 40, compact ? '上塊重心到邊緣（停止）' : '上塊重心到達下塊邊緣：再走就會翻落，動畫停止');
    else if (S.state === 'slip') {
      const dir = rel < 0 || S.a1 < S.a2 ? '向後' : '向前';
      text(ctx, `A 相對 B ${dir}滑`, r.x + 10, r.y + 50, C.axis, 13, 'left', 'middle', 'bold ');
    }
    if (compact) text(ctx, '刻度 25 cm', r.x + r.w - 8, r.y + r.h - 14, C.axis, 13, 'right');
    else text(ctx, '鏡頭跟著下塊；地面刻度 25 cm', r.x + r.w - 8, r.y + 18, C.axis, 13, 'right');
    return { atEdge };
  }

  // ---------- 自由體圖 ----------
  function drawFBDs(api, ctx, P, S, rA, rB, note, compact) {
    const bwF = compact ? 70 : 90, bhF = compact ? 30 : 34;
    const maxV = Math.max(P.N2, P.F, Math.abs(S.f1), Math.abs(S.f2), 1e-6);
    const maxH = Math.max(P.F, Math.abs(S.f1), Math.abs(S.f2), 1e-6);
    const k = Math.min(Math.min(rB.h * 0.36, 130) / maxV, (rB.w / 2 - bwF / 2 - 40) / maxH);
    const lab = (name, v) => compact ? name : `${name} ${v.toFixed(v < 100 ? (Number.isInteger(v) ? 0 : 1) : 0)}`;
    const minL = 14;                                   // 很小的力也畫得出來（仍標數值）
    const L = v => Math.sign(v) * Math.max(minL, Math.abs(v) * k);
    // --- A ---
    panel(ctx, rA);
    text(ctx, '上塊 A 的受力', rA.x + 8, rA.y + 14, C.A, 13, 'left', 'middle', 'bold ');
    const cA = { x: rA.x + rA.w / 2, y: rA.y + rA.h / 2 + 4 };
    const awF = compact ? 44 : 56, ahF = compact ? 28 : 32;
    block(ctx, cA.x - awF / 2, cA.y - ahF / 2, awF, ahF, 'rgba(37,99,235,.22)', '#93c5fd', '');
    vec(api, ctx, cA, { x: 0, y: 1 }, L(P.m1 * G), C.W, lab('m₁g', P.N1), { align: 'center' });
    vec(api, ctx, cA, { x: 0, y: -1 }, L(P.N1), C.N, lab('N₁', P.N1), { align: 'center' });
    if (Math.abs(S.f1) > 1e-6) {
      const o = { x: cA.x, y: cA.y + ahF / 2 };
      vec(api, ctx, o, { x: 1, y: 0 }, L(S.f1), C.f, compact ? 'f' : `f ${Math.abs(S.f1).toFixed(2)}`, { gap: 8 });
    }
    if (P.apply === 'top' && P.F > 0.05) vec(api, ctx, { x: cA.x + awF / 2, y: cA.y }, { x: 1, y: 0 }, L(P.F), C.F, lab('F', P.F), { ly: -14, gap: 4, align: 'right' });
    // --- B ---
    panel(ctx, rB);
    text(ctx, '下塊 B 的受力', rB.x + 8, rB.y + 14, C.B, 13, 'left', 'middle', 'bold ');
    const cB = { x: rB.x + rB.w / 2, y: rB.y + rB.h / 2 + 4 };
    block(ctx, cB.x - bwF / 2, cB.y - bhF / 2, bwF, bhF, 'rgba(100,116,139,.22)', '#94a3b8', '');
    vec(api, ctx, cB, { x: 0, y: -1 }, L(P.N2), C.N, lab('N₂', P.N2), { align: 'center' });
    vec(api, ctx, { x: cB.x - 11, y: cB.y }, { x: 0, y: 1 }, L(P.m2 * G), C.W, lab('m₂g', P.m2 * G), { align: 'right', lx: 6 });
    vec(api, ctx, { x: cB.x + 11, y: cB.y }, { x: 0, y: 1 }, L(P.N1), C.N, lab('N₁′', P.N1), { align: 'left', lx: -6 });
    if (Math.abs(S.f1) > 1e-6) {
      const o = { x: cB.x, y: cB.y - bhF / 2 };
      vec(api, ctx, o, { x: 1, y: 0 }, L(-S.f1), C.f, compact ? 'f′' : `f′ ${Math.abs(S.f1).toFixed(2)}`, { ly: -12, gap: 4 });
    }
    if (Math.abs(S.f2) > 1e-6) {
      const o = { x: cB.x - bwF / 2 + 8, y: cB.y + bhF / 2 };
      vec(api, ctx, o, { x: 1, y: 0 }, L(S.f2), C.f2, compact ? 'f地' : `f地 ${Math.abs(S.f2).toFixed(2)}`, { gap: 8 });
    }
    if (P.apply === 'bottom' && P.F > 0.05) vec(api, ctx, { x: cB.x + bwF / 2, y: cB.y }, { x: 1, y: 0 }, L(P.F), C.F, lab('F', P.F), { ly: -14, gap: 4, align: 'right' });
    // 單位
    if (!compact) text(ctx, '單位 N', rB.x + rB.w - 8, rB.y + 14, C.axis, 13, 'right');
    // 第三定律說明
    if (note) {
      const lines = compact
        ? ['f 與 f′、N₁ 與 N₁′：作用力與反作用力', '（大小相等、方向相反，作用在不同物體）']
        : ['f 與 f′、N₁ 與 N₁′ 是作用力與反作用力：大小相等、方向相反，分別作用在 A 和 B 上'];
      lines.forEach((s0, i) => text(ctx, s0, note.x, note.y + i * 18, C.ink, 13, 'left', 'middle', i === 0 ? 'bold ' : ''));
    }
  }

  // ---------- 判斷過程 ----------
  function drawCheck(ctx, P, S, r, compact) {
    const rows = [];
    const add = (s0, col = C.ink, wt = '') => rows.push([s0, col, wt]);
    const fs2 = P.us2 * P.N2, fs1 = P.us1 * P.N1;
    add('判斷步驟', C.ink, 'bold ');
    if (P.apply === 'bottom') {
      add(`① 地面最大靜摩擦 μs₂(m₁+m₂)g = ${fs2.toFixed(2)} N`, C.f2);
      if (S.state === 'rest') { add(`   F = ${P.F.toFixed(1)} N ≤ ${fs2.toFixed(2)} → 都不動`, C.ink, 'bold '); }
      else {
        const a = (P.F - P.uk2 * P.N2) / P.M;
        add(`   F > ${fs2.toFixed(2)} N → 會動`, C.ink);
        add(`② 假設一起動：a = (F − μk₂N₂)/(m₁+m₂) = ${a.toFixed(2)}`, C.a);
        add(`③ A 需要 f = m₁a = ${(P.m1 * a).toFixed(2)} N，μs₁m₁g = ${fs1.toFixed(2)} N`, C.f);
        if (S.state === 'together') add('   需要的 ≤ 最大靜摩擦 → 一起運動', C.ink, 'bold ');
        else {
          add('   需要的 > 最大靜摩擦 → 相對滑動', C.ink, 'bold ');
          add(`④ a_A = μk₁g = ${S.a1.toFixed(2)}，a_B = ${S.a2.toFixed(2)} m/s²`, C.a);
        }
      }
    } else {
      add(`① A–B 最大靜摩擦 μs₁m₁g = ${fs1.toFixed(2)} N`, C.f);
      add(`   地面最大靜摩擦 μs₂(m₁+m₂)g = ${fs2.toFixed(2)} N`, C.f2);
      if (S.state === 'rest') add(`   F = ${P.F.toFixed(1)} N 都不超過 → 都不動`, C.ink, 'bold ');
      else if (S.state === 'together') {
        add(`② 一起動：a = (F − μk₂N₂)/(m₁+m₂) = ${S.a1.toFixed(2)}`, C.a);
        add(`③ A 需要 f = F − m₁a = ${Math.abs(S.f1).toFixed(2)} N ≤ ${fs1.toFixed(2)} N`, C.f);
        add('   → 一起運動', C.ink, 'bold ');
      } else {
        add(P.F > fs1 ? `② F > μs₁m₁g → A 在 B 上打滑` : '② 一起動所需靜摩擦太大 → A 打滑', C.ink, 'bold ');
        add(`③ a_A = (F − μk₁m₁g)/m₁ = ${S.a1.toFixed(2)} m/s²`, C.a);
        const drive = P.uk1 * P.N1;
        add(`④ B 被拖：μk₁m₁g = ${drive.toFixed(2)} N ${S.bStill ? '≤' : '>'} ${fs2.toFixed(2)} N`, C.f);
        add(S.bStill ? '   → B 不動' : `   → a_B = (μk₁m₁g − μk₂N₂)/m₂ = ${S.a2.toFixed(2)}`, C.aB, S.bStill ? 'bold ' : '');
      }
    }
    const lh = compact ? 19 : 21;
    rows.forEach(([s0, col, wt], i) => text(ctx, s0, r.x, r.y + i * lh, col, 13, 'left', 'middle', wt));
  }

  // ---------- a–F 圖 ----------
  function drawGraph(ctx, P, S, r, compact) {
    panel(ctx, r);
    const Fs = slipForce(P), Fm = moveForce(P);
    let xMax = Math.max(10, P.F * 1.25, (Fs || 0) * 1.6, (Fm || 0) * 1.6);
    xMax = Math.min(xMax, 200);
    xMax = Math.ceil(xMax / niceStep(xMax, 5)) * niceStep(xMax, 5);
    const { pts, edges } = curves(P, xMax);
    const pad = { l: 42, r: 14, t: 34, b: 28 };
    let yMax = 0.5;
    for (const p of pts) yMax = Math.max(yMax, p.a1, p.a2);
    yMax *= 1.12;
    const X = F => r.x + pad.l + (r.w - pad.l - pad.r) * F / xMax;
    const Y = a => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * a / yMax;
    // 區域底色
    const bounds = [0, ...edges.map(e => e.F), xMax];
    const states = [pts[0].state, ...edges.map(e => e.to)];
    const tint = { rest: 'rgba(148,163,184,.12)', together: 'rgba(21,128,61,.07)', slip: 'rgba(234,88,12,.08)' };
    const name = { rest: '靜止', together: '一起動', slip: '相對滑動' };
    for (let i = 0; i < states.length; i++) {
      ctx.fillStyle = tint[states[i]];
      ctx.fillRect(X(bounds[i]), Y(yMax), X(bounds[i + 1]) - X(bounds[i]), Y(0) - Y(yMax));
      const wpx = X(bounds[i + 1]) - X(bounds[i]);
      if (wpx > 46) text(ctx, name[states[i]], (X(bounds[i]) + X(bounds[i + 1])) / 2, Y(yMax) + 12, C.axis, 13, 'center');
    }
    // 格線
    const xs = niceStep(xMax, compact ? 4 : 6), ys = niceStep(yMax, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let a = 0; a <= yMax + 1e-9; a += ys) {
      ctx.beginPath(); ctx.moveTo(X(0), Y(a)); ctx.lineTo(X(xMax), Y(a)); ctx.stroke();
      text(ctx, `${+a.toFixed(2)}`, X(0) - 5, Y(a), C.axis, 12, 'right');
    }
    for (let F = 0; F <= xMax + 1e-9; F += xs) {
      ctx.beginPath(); ctx.moveTo(X(F), Y(0)); ctx.lineTo(X(F), Y(yMax)); ctx.stroke();
      if (X(F) < r.x + r.w - 46) text(ctx, `${+F.toFixed(1)}`, X(F), r.y + r.h - 13, C.axis, 12, 'center');
    }
    text(ctx, 'F（N）', r.x + r.w - 6, r.y + r.h - 13, C.axis, 12, 'right');
    text(ctx, 'a（m/s²）對外力 F', r.x + 8, r.y + 14, C.a, 13, 'left', 'middle', 'bold ');
    // 曲線：每個狀態區段分開畫，跳躍處不連線
    const trace = (key, col, dash, wdt) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = wdt; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i === 0 || p.state !== pts[i - 1].state) ctx.moveTo(X(p.F), Y(p[key])); else ctx.lineTo(X(p.F), Y(p[key]));
      }
      ctx.stroke(); ctx.restore();
    };
    trace('a2', C.aB, [7, 5], 2.6);
    trace('a1', C.a, null, 2.2);
    // 臨界線
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    edges.forEach((e, i) => {
      ctx.beginPath(); ctx.moveTo(X(e.F), Y(0)); ctx.lineTo(X(e.F), Y(yMax) + 22); ctx.stroke();
    });
    ctx.restore();
    edges.forEach((e, i) => {
      const lab = e.to === 'slip' ? `打滑 ${e.F.toFixed(1)} N` : `開始動 ${e.F.toFixed(1)} N`;
      const left = X(e.F) > r.x + r.w * 0.62;
      labelBox(ctx, lab, X(e.F) + (left ? -5 : 5), Y(yMax) + 32 + i * 20, C.ink, left ? 'right' : 'left');
    });
    // 圖例
    const lx = r.x + 150, ly = r.y + 14;
    ctx.save(); ctx.strokeStyle = C.a; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 24, ly); ctx.stroke();
    ctx.strokeStyle = C.aB; ctx.lineWidth = 2.6; ctx.setLineDash([7, 5]); ctx.beginPath(); ctx.moveTo(lx + 96, ly); ctx.lineTo(lx + 120, ly); ctx.stroke(); ctx.restore();
    text(ctx, '上塊 a_A', lx + 28, ly, C.a, 13, 'left', 'middle', 'bold ');
    text(ctx, '下塊 a_B', lx + 124, ly, C.aB, 13, 'left', 'middle', 'bold ');
    // 目前的點
    const dot = (a, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(P.F), Y(a), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); };
    dot(S.a2, C.aB); dot(S.a1, C.a);
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>疊體與摩擦力</h2>
  <p class="module-copy">木塊 A 疊在木塊 B 上，水平力 F 拉下塊或上塊。先看地面的最大靜摩擦撐不撐得住，再「假設一起動」，檢查 A、B 之間需要的靜摩擦有沒有超過 <span data-latex="\mu_{s1}m_1g"></span>；超過就相對滑動，改用動摩擦各算各的加速度。</p></div>
  <div class="legend" aria-label="疊體圖例">
    <span class="red"><i class="dot"></i>重力</span>
    <span><i class="dot" style="background:#0d9488"></i>正向力 N</span>
    <span class="orange"><i class="dot"></i>A–B 摩擦力 f、f′</span>
    <span><i class="dot" style="background:#92400e"></i>地面摩擦力</span>
    <span><i class="dot" style="background:#334155"></i>外力 F</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span class="green"><i class="dot"></i>速度 v</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="stacked-b1">狀態<small></small></div>
  <div class="badge" id="stacked-b2">上塊 A<small></small></div>
  <div class="badge" id="stacked-b3">下塊 B<small></small></div>
  <div class="badge" id="stacked-b4">摩擦力<small></small></div>
</div>
<div class="plot-wrap"><canvas id="stacked-canvas" role="img" aria-label="疊在一起的兩個木塊受水平力：動畫、兩個木塊的自由體圖、判斷步驟，以及兩木塊加速度對外力的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="stacked-apply">外力施在</label>
    <select id="stacked-apply"><option value="bottom" selected>下塊 B</option><option value="top">上塊 A</option></select></div>
  <div class="control"><label for="stacked-F">外力 F：<span id="stacked-F-out">12 N</span></label>
    <input id="stacked-F" type="range" min="0" max="60" step="0.5" value="12"></div>
  <div class="control"><label for="stacked-m1">上塊質量 m₁：<span id="stacked-m1-out">1.0 kg</span></label>
    <input id="stacked-m1" type="range" min="0.5" max="5" step="0.1" value="1"></div>
  <div class="control"><label for="stacked-m2">下塊質量 m₂：<span id="stacked-m2-out">2.0 kg</span></label>
    <input id="stacked-m2" type="range" min="0.5" max="5" step="0.1" value="2"></div>
  <div class="control"><label for="stacked-us1">A–B 靜摩擦係數 μs₁：<span id="stacked-us1-out">0.40</span></label>
    <input id="stacked-us1" type="range" min="0" max="1" step="0.01" value="0.4"></div>
  <div class="control"><label for="stacked-uk1">A–B 動摩擦係數 μk₁：<span id="stacked-uk1-out">0.30</span></label>
    <input id="stacked-uk1" type="range" min="0" max="1" step="0.01" value="0.3"></div>
  <div class="control"><label for="stacked-us2">地面靜摩擦係數 μs₂：<span id="stacked-us2-out">0.10</span></label>
    <input id="stacked-us2" type="range" min="0" max="1" step="0.01" value="0.1"></div>
  <div class="control"><label for="stacked-uk2">地面動摩擦係數 μk₂：<span id="stacked-uk2-out">0.10</span></label>
    <input id="stacked-uk2" type="range" min="0" max="1" step="0.01" value="0.1"></div>
  <div class="control"><label for="stacked-speed">播放速度：<span id="stacked-speed-out">1.00x</span></label>
    <input id="stacked-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="stacked-p-together">一起運動</button>
  <button type="button" class="preset" id="stacked-p-slip">上塊打滑</button>
  <button type="button" class="preset" id="stacked-p-top">拉上塊</button>
  <button type="button" class="preset" id="stacked-p-smooth">光滑地面</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="stacked-motion" checked>顯示速度 v、加速度 a</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>從「一起運動」開始：A 沒有被直接拉，是 B 給它的靜摩擦讓它加速，所以 <span data-latex="f=m_1a"></span>。慢慢加大 F，右圖兩條線先重合；當需要的靜摩擦超過 <span data-latex="\mu_{s1}m_1g"></span>（黑色虛線「打滑」）就分岔：上塊只剩 <span data-latex="a_A=\mu_{k1}g"></span>，下塊越跑越快，上塊相對下塊往後滑。</p>
  <p><strong>強調：</strong>比較兩張自由體圖：f 與 f′ 是作用力與反作用力，大小相等、方向相反，作用在不同物體上，所以不能在同一張圖互相抵消。地面的正向力是 <span data-latex="N_2=(m_1+m_2)g"></span>，不是 m₂g。改成「拉上塊」時，臨界外力變成 <span data-latex="F=\frac{(m_1+m_2)m_1g(\mu_{s1}-\mu_{k2})}{m_2}"></span>（光滑地面時 <span data-latex="\mu_{k2}=0"></span>），與拉下塊的 <span data-latex="F=(m_1+m_2)(\mu_{s1}+\mu_{k2})g"></span> 不同。</p>
</section>
<style>#stacked-canvas{height:min(76vh,640px);min-height:600px}
@media (max-width:760px){#stacked-canvas{height:1260px;min-height:1220px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      // [apply, F, m1, m2, μs1, μk1, μs2, μk2]
      const presets = {
        'stacked-p-together': ['bottom', 12, 1, 2, 0.4, 0.3, 0.1, 0.1],
        'stacked-p-slip': ['bottom', 25, 1, 2, 0.4, 0.3, 0.1, 0.1],
        'stacked-p-top': ['top', 8, 1, 2, 0.4, 0.3, 0.05, 0.05],
        'stacked-p-smooth': ['bottom', 6, 1, 2, 0.4, 0.3, 0, 0]
      };
      const ids = ['stacked-apply', 'stacked-F', 'stacked-m1', 'stacked-m2', 'stacked-us1', 'stacked-uk1', 'stacked-us2', 'stacked-uk2'];
      const mark = id => document.querySelectorAll('#panel-stacked .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { ids.forEach((k, i) => set(k, vals[i])); mark(id); anim.key = ''; api.redraw(); });
      }
      for (const id of ids) { api.$(id).addEventListener('input', () => mark(null)); api.$(id).addEventListener('change', () => mark(null)); }
      // 維持 μk ≤ μs
      const pair = (s, k) => {
        api.$(s).addEventListener('input', () => { if (api.number(k) > api.number(s)) set(k, api.number(s)); });
        api.$(k).addEventListener('input', () => { if (api.number(k) > api.number(s)) set(s, api.number(k)); });
      };
      pair('stacked-us1', 'stacked-uk1');
      pair('stacked-us2', 'stacked-uk2');
    },

    playback(api) { return api.number('stacked-speed'); },

    reset() { anim = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const S = solve(P, P.F);
      const now = api.time;
      if (now < lastApiTime) anim.key = '';
      lastApiTime = now;
      const akey = P.key + '|' + P.F;
      if (anim.key !== akey) anim = { key: akey, tStart: now };
      // 動畫長度：上塊重心走到下塊邊緣，或最多 TMAX 秒
      const dA = Math.abs(S.a1 - S.a2);
      const tEdge = S.state === 'slip' && dA > 1e-6 ? Math.sqrt(2 * (LB / 2) / dA) : Infinity;
      const tEnd = S.state === 'rest' ? 2 : Math.min(TMAX, tEdge);
      const t = Math.min((now - anim.tStart) % (tEnd + HOLD), tEnd);

      api.setText('stacked-F-out', `${P.F.toFixed(1)} N`);
      api.setText('stacked-m1-out', `${P.m1.toFixed(1)} kg`);
      api.setText('stacked-m2-out', `${P.m2.toFixed(1)} kg`);
      api.setText('stacked-us1-out', P.us1.toFixed(2));
      api.setText('stacked-uk1-out', P.uk1.toFixed(2));
      api.setText('stacked-us2-out', P.us2.toFixed(2));
      api.setText('stacked-uk2-out', P.uk2.toFixed(2));
      api.setText('stacked-speed-out', `${api.number('stacked-speed').toFixed(2)}x`);

      const Fs = slipForce(P), Fm = moveForce(P);
      const stName = S.state === 'rest' ? '都不動' : S.state === 'together' ? '一起運動' : '相對滑動';
      const crit = [Fm !== null && Fm > 1e-6 ? `開始動 ${Fm.toFixed(1)} N` : (P.us2 === 0 ? '光滑地面：一推就動' : ''), Fs !== null ? `打滑 ${Fs.toFixed(1)} N` : ''].filter(Boolean).join('；');
      api.$('stacked-b1').innerHTML = `${stName}<small>臨界外力：${crit || '—'}</small>`;
      api.$('stacked-b2').innerHTML = `a_A = ${num(S.a1)} m/s²<small>${S.state === 'slip' ? (P.apply === 'bottom' ? api.math('a_A=\\mu_{k1}g') : api.math('a_A=\\dfrac{F-\\mu_{k1}m_1g}{m_1}')) : S.state === 'together' ? api.math('a=\\dfrac{F-\\mu_{k2}(m_1+m_2)g}{m_1+m_2}') : '靜止'}</small>`;
      api.$('stacked-b3').innerHTML = `a_B = ${num(S.a2)} m/s²<small>${S.state === 'slip' ? (P.apply === 'bottom' ? api.math('a_B=\\dfrac{F-\\mu_{k1}m_1g-\\mu_{k2}N_2}{m_2}') : (S.bStill ? '被 A 拖但地面靜摩擦撐住' : api.math('a_B=\\dfrac{\\mu_{k1}m_1g-\\mu_{k2}N_2}{m_2}'))) : `${api.math('N_2=(m_1+m_2)g')} = ${P.N2.toFixed(1)} N`}</small>`;
      const fKind = S.state === 'slip' ? '動摩擦' : '靜摩擦';
      const gKind = S.state === 'rest' || S.bStill ? '靜摩擦' : '動摩擦';
      api.$('stacked-b4').innerHTML = `A–B ${fKind} ${Math.abs(S.f1).toFixed(2)} N<small>最大靜摩擦 ${(P.us1 * P.N1).toFixed(2)} N；地面${gKind} ${Math.abs(S.f2).toFixed(2)} N</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('stacked-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, fA, fB, note, check, graph;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 250 };
        const fy = scene.y + scene.h + 8;
        fA = { x: 6, y: fy, w: w - 12, h: 170 };
        fB = { x: 6, y: fy + 178, w: w - 12, h: 230 };
        note = { x: 10, y: fB.y + fB.h + 16 };
        check = { x: 10, y: note.y + 52 };
        const gy = check.y + 9 * 19 + 4;
        graph = { x: 6, y: gy, w: w - 12, h: Math.max(260, h - gy - 30) };
      } else {
        const sw = Math.round(w * 0.56);
        scene = { x: 8, y: 8, w: sw, h: Math.round(h * 0.44) };
        const fy = scene.y + scene.h + 10, fh = h - fy - 34, fw = (sw - 10) / 2;
        fA = { x: 8, y: fy, w: fw, h: fh };
        fB = { x: 18 + fw, y: fy, w: fw, h: fh };
        note = { x: 12, y: h - 16 };
        const gx = sw + 22, gw = w - gx - 8;
        graph = { x: gx, y: 8, w: gw, h: Math.round(h * 0.58) };
        check = { x: gx + 4, y: graph.y + graph.h + 22 };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, S, t, tEnd, scene, compact);
      ctx.restore();
      drawFBDs(api, ctx, P, S, fA, fB, note, compact);
      drawCheck(ctx, P, S, check, compact);
      drawGraph(ctx, P, S, graph, compact);
    }
  };
})();
