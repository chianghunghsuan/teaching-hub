// 化學實驗共用工具：元素資料、化學式排版、分子圖形（平面與立體）、粒子運動。各實驗用 window.SIM_CHEM 取用。
// 化學式寫法：fml / html 會自動把字母或右括號後面的數字變下標，^ 後面的數字與正負號變上標，例如 'SO4^2-'、'Cu(H2O)4^2+'、'CuSO4·5H2O'。
window.SIM_CHEM = (() => {
  const K = window.SIM_KIT, { C, TAU } = K;
  // 前 36 號元素：符號、中文、原子量、共價半徑 pm（Cordero 2008）、第一游離能 kJ/mol、電負度（Pauling）
  const TABLE = `H 氫 1.008 31 1312 2.20|He 氦 4.003 28 2372 0|Li 鋰 6.94 128 520 0.98|Be 鈹 9.012 96 900 1.57|B 硼 10.81 84 801 2.04|C 碳 12.01 76 1086 2.55|N 氮 14.01 71 1402 3.04|O 氧 16.00 66 1314 3.44|F 氟 19.00 57 1681 3.98|Ne 氖 20.18 58 2081 0|Na 鈉 22.99 166 496 0.93|Mg 鎂 24.31 141 738 1.31|Al 鋁 26.98 121 578 1.61|Si 矽 28.09 111 786 1.90|P 磷 30.97 107 1012 2.19|S 硫 32.06 105 1000 2.58|Cl 氯 35.45 102 1251 3.16|Ar 氬 39.95 106 1521 0|K 鉀 39.10 203 419 0.82|Ca 鈣 40.08 176 590 1.00|Sc 鈧 44.96 170 633 1.36|Ti 鈦 47.87 160 659 1.54|V 釩 50.94 153 651 1.63|Cr 鉻 52.00 139 653 1.66|Mn 錳 54.94 139 717 1.55|Fe 鐵 55.85 132 762 1.83|Co 鈷 58.93 126 760 1.88|Ni 鎳 58.69 124 737 1.91|Cu 銅 63.55 132 745 1.90|Zn 鋅 65.38 122 906 1.65|Ga 鎵 69.72 122 579 1.81|Ge 鍺 72.63 120 762 2.01|As 砷 74.92 119 947 2.18|Se 硒 78.97 120 941 2.55|Br 溴 79.90 120 1140 2.96|Kr 氪 83.80 116 1351 0`
    .split('|').map((s, i) => { const [sym, name, mass, r, ie, en] = s.split(' '); return { z: i + 1, sym, name, mass: +mass, r: +r, ie: +ie, en: +en }; });
  const bySym = Object.fromEntries(TABLE.map(e => [e.sym, e]));
  // 顏色沿用常見的分子模型配色；ball 是平面小圖的半徑（Å）
  const COLOR = { H: '#dfe7ef', C: '#3f4a5a', N: '#2f62d9', O: '#dc2f2f', F: '#5f9f1b', Cl: '#1f9d55', Br: '#9a4a1c', I: '#7e22ce', S: '#d9a406', P: '#e0701a', B: '#d18a6a', Li: '#be3a86', Na: '#7c4ddb', K: '#9333c9', Mg: '#4f7d1c', Ca: '#0d8f83', Al: '#8b8f98', Cu: '#b5651d', Zn: '#64748b', Ag: '#8d99a8', Ba: '#0b7a57', Pb: '#55606f', Xe: '#0e8aa8', Fe: '#b4532a', Be: '#7aa31a', Mn: '#8a4b9e' };
  const BALL = { H: .44, C: .72, N: .69, O: .68, F: .64, Cl: .98, Br: 1.1, I: 1.25, S: 1, P: 1, B: .8, Mg: 1.2, Na: 1.25, Zn: 1.15, Cu: 1.15, Ca: 1.3 };
  const VDW = { H: 1.1, C: 1.7, N: 1.55, O: 1.52, F: 1.47, Cl: 1.75, Br: 1.85, S: 1.8, P: 1.8, B: 1.92, Xe: 2.16, Be: 1.53 };

  // ── 化學式 ──
  function parse(s) {
    const out = []; let mode = 0, prev = '';
    const push = (c, m) => { const q = out.at(-1); if (q && q[1] === m) q[0] += c; else out.push([c, m]); };
    for (const c of String(s)) {
      if (c === '^') { mode = 1; continue; }
      if (mode && /[0-9+\-−]/.test(c)) { push(c === '-' ? '−' : c, 1); prev = '^'; mode = mode === 2 && /[+\-−]/.test(c) ? 0 : 2; continue; }
      mode = 0;
      if (/[0-9]/.test(c) && /[A-Za-z)\]_]/.test(prev)) { push(c, -1); prev = '_'; } else { push(c, 0); prev = c; }
    }
    return out;
  }
  const html = s => parse(s).map(([t, m]) => m < 0 ? `<sub>${t}</sub>` : m > 0 ? `<sup>${t}</sup>` : t).join('');
  function fml(ctx, s, x, y, color = C.ink, o = {}) {
    const size = o.size || 14, small = Math.max(9, size * .72), font = z => `${o.bold === false ? '' : '700 '}${z}px ${K.FONT}`, parts = parse(s);
    ctx.save(); ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    let W = 0; for (const p of parts) { ctx.font = font(p[1] ? small : size); p[2] = ctx.measureText(p[0]).width; W += p[2]; }
    let x0 = o.align === 'center' ? x - W / 2 : o.align === 'right' ? x - W : x;
    const cw = ctx.canvas.clientWidth; if (cw && cw < 700 && Math.abs(ctx.getTransform().b) < .01 && !o.free) x0 = Math.max(4, Math.min(cw - W - 4, x0));
    for (const pass of o.halo ? [1, 0] : [0]) {
      let q = x0;
      for (const [t, m, w] of parts) {
        ctx.font = font(m ? small : size); const yy = y + (m < 0 ? size * .27 : m > 0 ? -size * .33 : 0);
        if (pass) { ctx.strokeStyle = o.halo === true ? '#fff' : o.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(t, q, yy); } else { ctx.fillStyle = color; ctx.fillText(t, q, yy); }
        q += w;
      }
    }
    ctx.restore(); return W;
  }

  // ── 球：先畫好存起來，粒子多時只要貼圖 ──
  const cache = new Map();
  function ball(ctx, x, y, r, color, alpha = 1) {
    const R = Math.max(2, Math.round(r * 2) / 2), key = color + R; let im = cache.get(key);
    if (!im) {
      if (cache.size > 700) cache.clear();
      im = document.createElement('canvas'); const s = 2, n = Math.ceil((R + 1.5) * 2 * s); im.width = im.height = n;
      const g = im.getContext('2d'), c = n / 2, q = R * s, f = g.createRadialGradient(c - q * .35, c - q * .4, q * .08, c, c, q);
      f.addColorStop(0, K.mix(color, '#ffffff', .72)); f.addColorStop(.55, color); f.addColorStop(1, K.mix(color, '#0f172a', .28));
      g.fillStyle = f; g.beginPath(); g.arc(c, c, q, 0, TAU); g.fill(); g.strokeStyle = K.mix(color, '#0f172a', .45); g.lineWidth = s * .7; g.stroke(); cache.set(key, im);
    }
    const d = im.width / 2; if (alpha !== 1) { ctx.save(); ctx.globalAlpha *= alpha; } ctx.drawImage(im, x - d / 2, y - d / 2, d, d); if (alpha !== 1) ctx.restore();
  }
  function ion(ctx, x, y, r, label, color, alpha = 1) {
    ball(ctx, x, y, r, color, alpha); if (label) { ctx.save(); ctx.globalAlpha *= alpha; fml(ctx, label, x, y + .5, '#ffffff', { align: 'center', size: Math.max(11, Math.min(17, r * .92)), halo: K.mix(color, '#0f172a', .35), free: true }); ctx.restore(); }
  }

  // ── 平面分子：座標單位 Å，朝向 0 度 ──
  const D = Math.PI / 180, arm = (r, a) => [r * Math.cos(a * D), r * Math.sin(a * D)];
  const MOL = {
    H2O: [['O', 0, 0], ['H', ...arm(.96, 52.25)], ['H', ...arm(.96, -52.25)]],          // 朝向＝偶極方向（氧→兩氫中間）
    'H3O^+': [['O', 0, 0], ['H', ...arm(.96, 0)], ['H', ...arm(.96, 120)], ['H', ...arm(.96, 240)]],
    'OH^-': [['O', 0, 0], ['H', .96, 0]], H2: [['H', -.37, 0], ['H', .37, 0]], O2: [['O', -.6, 0], ['O', .6, 0]], N2: [['N', -.55, 0], ['N', .55, 0]], Cl2: [['Cl', -.99, 0], ['Cl', .99, 0]], I2: [['I', -1.33, 0], ['I', 1.33, 0]],
    HCl: [['Cl', -.2, 0], ['H', 1.07, 0]], HF: [['F', -.1, 0], ['H', .82, 0]], CO2: [['O', -1.16, 0], ['C', 0, 0], ['O', 1.16, 0]], H2O2: [['O', -.73, 0], ['O', .73, 0], ['H', -1, .92], ['H', 1, -.92]],
    NH3: [['N', 0, 0], ['H', ...arm(1, 30)], ['H', ...arm(1, 150)], ['H', ...arm(1, 270)]], 'NH4^+': [['H', 0, 0], ['N', 0, 0], ['H', 1, 0], ['H', 0, 1], ['H', -1, 0], ['H', 0, -1]],
    CH4: [['C', 0, 0], ['H', 1.05, 0], ['H', 0, 1.05], ['H', -1.05, 0], ['H', 0, -1.05]], H2S: [['S', 0, 0], ['H', ...arm(1.34, 46)], ['H', ...arm(1.34, -46)]],
    'NO3^-': [['N', 0, 0], ['O', ...arm(1.24, 90)], ['O', ...arm(1.24, 210)], ['O', ...arm(1.24, 330)]], 'SO4^2-': [['O', 0, 0], ['S', 0, 0], ['O', ...arm(1.4, 45)], ['O', ...arm(1.4, 135)], ['O', ...arm(1.4, 225)], ['O', ...arm(1.4, 315)]],
    'CO3^2-': [['C', 0, 0], ['O', ...arm(1.29, 90)], ['O', ...arm(1.29, 210)], ['O', ...arm(1.29, 330)]],
    NO2: [['N', 0, 0], ['O', ...arm(1.19, 67)], ['O', ...arm(1.19, -67)]], N2O4: [['N', -.88, 0], ['N', .88, 0], ['O', -1.4, 1.1], ['O', -1.4, -1.1], ['O', 1.4, 1.1], ['O', 1.4, -1.1]],
    CH3COOH: [['C', -.76, 0], ['C', .76, 0], ['O', 1.4, 1.05], ['O', 1.45, -1.1], ['H', 2.4, -1.05], ['H', -1.15, 1], ['H', -1.15, -1], ['H', -1.75, 0]],
    'CH3COO^-': [['C', -.76, 0], ['C', .76, 0], ['O', 1.4, 1.08], ['O', 1.4, -1.08], ['H', -1.15, 1], ['H', -1.15, -1], ['H', -1.75, 0]],
    C2H5OH: [['C', -1.2, -.25], ['C', .1, .5], ['O', 1.3, -.25], ['H', 2.15, .2], ['H', -1.2, -1.3], ['H', -2.1, .3], ['H', .1, 1.55], ['H', -.3, -.4]],
    sugar: [['C', -2.6, .3], ['C', -1.9, 1.3], ['C', -1.9, -1], ['O', -.9, -1.5], ['C', -.6, .9], ['O', .1, 0], ['C', .9, .9], ['C', 1, -.9], ['O', 2, -1.5], ['C', 2.2, 1.1], ['C', 2.7, -.2], ['O', -3.7, .4], ['O', -2.3, 2.3], ['O', 2.7, 2.1], ['O', 3.8, -.3], ['H', -4.1, -.3], ['H', -3.1, 2.7], ['H', 3.5, 2.5], ['H', 4.2, .5], ['H', -2.4, -1.8], ['H', .9, 1.9]]
  };
  function mol(ctx, name, x, y, ang, s, o = {}) {
    const c = Math.cos(ang), n = Math.sin(ang);
    for (const [el, ax, ay] of MOL[name]) ball(ctx, x + (ax * c - ay * n) * s, y + (ax * n + ay * c) * s, (BALL[el] || .8) * s, COLOR[el], o.alpha ?? 1);
    if (o.label) fml(ctx, o.label, x, y, o.color || '#fff', { align: 'center', size: o.size || 12, halo: o.halo || '#1f2933', free: true });
  }

  // ── 立體分子：M = { a: [[元素, x, y, z]], b: [[i, j, 鍵級]], lp: [[原子, 方向]] }，view = { yaw, pitch } ──
  function rot([x, y, z], v) { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), X = x * c + z * s, Z = -x * s + z * c, p = Math.cos(v.pitch), q = Math.sin(v.pitch); return [X, y * p - Z * q, y * q + Z * p]; }
  function mol3(ctx, M, cx, cy, s, v, o = {}) {
    const f = z => 1 / (1 - z * (o.depth ?? .045)), P = p => { const [x, y, z] = rot(p, v), k = f(z); return [cx + x * s * k, cy - y * s * k, z, k]; };
    const A = M.a.map(a => P(a.slice(1))), items = [], fill = o.style === 'fill', rad = el => o.radius?.(el) ?? (fill ? (VDW[el] || 1.7) * .92 : (BALL[el] || .8) * .56);
    M.a.forEach(([el], i) => items.push([A[i][2], () => { const r = rad(el) * s * A[i][3], col = o.color?.(i) || COLOR[el]; ball(ctx, A[i][0], A[i][1], r, col, o.alpha?.(i) ?? 1); const t = o.label?.(i, el); if (t) fml(ctx, t, A[i][0], A[i][1], el === 'H' ? '#1f2933' : '#fff', { align: 'center', size: Math.max(12, Math.min(18, r * .95)), free: true, halo: el === 'H' ? '#eef2f6' : K.mix(col, '#0f172a', .35) }); }]));
    if (!fill) for (const [i, j, n = 1] of M.b || []) {
      const a = A[i], b = A[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w = Math.max(3, s * (n > 1 ? .1 : .17)), k = n === 1.5 ? 2 : n;
      for (const [p, q, el] of [[a, mid, M.a[i][0]], [b, mid, M.a[j][0]]]) items.push([(p[2] * 3 + (a[2] + b[2]) / 2) / 4 - .02, () => { ctx.save(); ctx.globalAlpha = o.bond?.(i, j) ?? 1; for (let t = 0; t < k; t++) { const d = (t - (k - 1) / 2) * s * .22, dash = n === 1.5 && t ? [4, 4] : null; K.line(ctx, [[p[0] + nx * d, p[1] + ny * d], [q[0] + nx * d, q[1] + ny * d]], '#334155', w + 1.6, dash); K.line(ctx, [[p[0] + nx * d, p[1] + ny * d], [q[0] + nx * d, q[1] + ny * d]], K.mix(COLOR[el], '#ffffff', .15), w, dash); } ctx.restore(); }]);
    }
    for (const [i, dir] of o.lone === false ? [] : M.lp || []) {
      const c = M.a[i].slice(1), e = P(c.map((q, k) => q + dir[k] * 1.05)), a = A[i], ang = Math.atan2(e[1] - a[1], e[0] - a[0]), L = Math.hypot(e[0] - a[0], e[1] - a[1]);
      items.push([e[2] * .6 + a[2] * .4, () => { ctx.save(); ctx.translate((a[0] + e[0]) / 2, (a[1] + e[1]) / 2); ctx.rotate(ang); ctx.fillStyle = 'rgba(124,58,237,.24)'; ctx.strokeStyle = 'rgba(109,40,217,.75)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(L * .1, 0, Math.max(s * .36, L * .62), s * .4, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#5b21b6'; for (const q of [-1, 1]) { ctx.beginPath(); ctx.arc(L * .36, q * s * .13, Math.max(2, s * .055), 0, TAU); ctx.fill(); } ctx.restore(); }]);
    }
    for (const it of o.extra?.(P) || []) items.push(it);
    items.sort((a, b) => a[0] - b[0]).forEach(q => q[1]());
    return { P, A };
  }
  // 拖曳旋轉：view 放在實驗自己的變數裡，參數改變時不會歸零
  const spin = (view, inside = () => true) => ({ pick: (x, y, S) => inside(x, y, S) ? { x, y } : null, move(h, x, y) { view.yaw += (x - h.x) * .011; view.pitch = Math.max(-1.5, Math.min(1.5, view.pitch + (y - h.y) * .011)); h.x = x; h.y = y; view.held = performance.now(); } });
  const turn = (view, dt, rate = .35) => { if (performance.now() - (view.held || 0) > 1500) view.yaw += dt * rate; };

  // ── 粒子運動：朗之萬動力學，單位為「格」（畫面寬約 100 格） ──
  let spare = null;
  const gauss = () => { if (spare !== null) { const v = spare; spare = null; return v; } const r = Math.sqrt(-2 * Math.log(1 - Math.random())), a = TAU * Math.random(); spare = r * Math.sin(a); return r * Math.cos(a); };
  const small = () => window.innerWidth <= 760;
  const world = (o = {}) => ({ ...(small() ? { w: 62, h: 66, k: .56 } : { w: 100, h: 67, k: 1 }), p: [], acc: 0, ...o });
  const add = (W, o) => { const p = { x: Math.random() * W.w, y: Math.random() * W.h, a: Math.random() * TAU, vx: 0, vy: 0, w: 0, r: 2.6, m: 1, ...o }; W.p.push(p); return p; };
  // 找一個不和別人重疊的位置
  function scatter(W, r, box = [0, 0, W.w, W.h], tries = 120) {
    let best = null, gap = -1e9;
    for (let i = 0; i < tries; i++) { const x = box[0] + r + Math.random() * (box[2] - box[0] - 2 * r), y = box[1] + r + Math.random() * (box[3] - box[1] - 2 * r); let g = 1e9; for (const p of W.p) g = Math.min(g, Math.hypot(p.x - x, p.y - y) - p.r - r); if (g > gap) { gap = g; best = { x, y }; } if (g > .4) break; }
    return best;
  }
  // o：T 溫度（速度平方的尺度）、g 阻尼、pair(a, b, dx, dy, d) 額外的兩兩作用力、each(p) 單體力、k 排斥強度、box(p) 活動範圍
  function step(W, dt, o = {}) {
    const h = 1 / 120, T = o.T ?? 120, gam = o.g ?? 3, k = o.k ?? 700; W.acc = Math.min(W.acc + dt, .07);
    while (W.acc >= h) {
      W.acc -= h; const p = W.p, n = p.length;
      for (const a of p) { a.fx = a.fy = a.ft = 0; }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const a = p[i], b = p[j]; if (a.fix && b.fix) continue; const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, R = a.r + b.r, far = o.range || 0; if (d2 > (R + far) ** 2) continue;
        const d = Math.sqrt(d2) || .01, ov = R - d; if (ov > 0 && !a.ghost && !b.ghost) { const f = k * ov / d; a.fx -= f * dx; a.fy -= f * dy; b.fx += f * dx; b.fy += f * dy; }
        if (o.pair) o.pair(a, b, dx, dy, d);
      }
      const e = Math.exp(-gam * h), q = Math.sqrt(T * (1 - e * e)), et = Math.exp(-6 * h), qt = Math.sqrt((o.Tr ?? 5) * (1 - et * et));
      for (const a of p) {
        if (a.fix) { a.vx = a.vy = 0; continue; }
        const [x0, y0, x1, y1] = o.box?.(a) || a.box || [0, 0, W.w, W.h];
        if (a.x < x0 + a.r) a.fx += k * (x0 + a.r - a.x); if (a.x > x1 - a.r) a.fx -= k * (a.x - x1 + a.r); if (a.y < y0 + a.r) a.fy += k * (y0 + a.r - a.y); if (a.y > y1 - a.r) a.fy -= k * (a.y - y1 + a.r);
        if (o.each) o.each(a);
        const sq = q / Math.sqrt(a.m); a.vx = a.vx * e + a.fx / a.m * h + sq * gauss(); a.vy = a.vy * e + a.fy / a.m * h + sq * gauss();
        const v = Math.hypot(a.vx, a.vy); if (v > 90) { a.vx *= 90 / v; a.vy *= 90 / v; }
        a.x = Math.max(x0 + a.r * .3, Math.min(x1 - a.r * .3, a.x + a.vx * h)); a.y = Math.max(y0 + a.r * .3, Math.min(y1 - a.r * .3, a.y + a.vy * h));
        a.w = a.w * et + a.ft * h + qt * gauss(); a.a += a.w * h;
      }
    }
  }
  // 水分子與離子：第一層殼的吸引，加上轉向（正離子對著氧，負離子對著氫）
  function hydrate(a, b, dx, dy, d, k = 260, reach = 3.4) {
    let i = a, w = b, s = 1; if (a.kind === 'H2O' && b.q) { i = b; w = a; s = -1; } else if (!(b.kind === 'H2O' && a.q)) return;
    const R = i.r + w.r, g = d - R; if (g > reach) return;
    const f = g > 0 ? k * Math.abs(i.q) ** .5 * Math.sin(Math.PI * Math.min(1, g / reach)) * .5 : 0, ux = s * dx / d, uy = s * dy / d; // u：離子 → 水
    w.fx -= f * ux; w.fy -= f * uy; i.fx += f * ux; i.fy += f * uy;
    const want = Math.atan2(uy, ux) + (i.q > 0 ? 0 : Math.PI); w.ft -= 260 * Math.sin(w.a - want);
  }
  // 把粒子世界放進畫面區塊 r（標題下方），回傳換算
  function fit(W, r, top = 30) { const x = r.x + 11, y = r.y + top, w = r.w - 22, h = r.h - top - 11, s = Math.min(w / W.w, h / W.h), ox = x + (w - W.w * s) / 2, oy = y + (h - W.h * s) / 2; return { s, ox, oy, X: v => ox + v * s, Y: v => oy + v * s, A: 1.9 * s }; }
  // 一般三塊版面：主畫面、右上、右下；手機改成由上往下排
  function areas(g, a = 420, b = 260, wide = .6, up = .55) {
    const { w, h, compact } = g, p = 10; if (compact) return [{ x: p, y: p, w: w - 20, h: a }, { x: p, y: a + 20, w: w - 20, h: b }, { x: p, y: a + b + 30, w: w - 20, h: h - a - b - 40 }];
    const A = { x: p, y: p, w: Math.round((w - 30) * wide), h: h - 20 }, x = A.x + A.w + p, W = w - x - p, B = Math.round((h - 30) * up); return [A, { x, y: p, w: W, h: B }, { x, y: B + 20, w: W, h: h - B - 30 }];
  }
  // 能階階梯圖：items = [[文字, 能量, 顏色]]，相鄰兩階用箭頭連起來並標出差值
  function stairs(g, r, title, items, unit = ' kJ/mol') {
    const { ctx } = g; K.panel(ctx, r, title); const e = items.map(q => q[1]), lo = Math.min(...e), hi = Math.max(...e), T = r.y + 67, B = r.y + r.h - 30, Y = v => B - (v - lo) / ((hi - lo) || 1) * (B - T), n = items.length, W = (r.w - 24) / n;
    items.forEach(([t, v, c], i) => {
      const x = r.x + 12 + W * i + W * .06, w = W * .72, y = Y(v); K.line(ctx, [[x, y], [x + w, y]], c, 3.4); fml(ctx, t, x + w / 2, y > (T + B) / 2 + 20 ? y + 15 : y - 13, c, { size: 12, align: 'center' });
      if (i) { const p = items[i - 1], y0 = Y(p[1]), ax = x - W * .13, d = v - p[1]; if (Math.abs(y - y0) > 5) g.api.drawArrow(ctx, ax, y0, ax, y, d > 0 ? C.W : C.a, .8); K.text(ctx, `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(Math.round(d))}`, ax + (d > 0 ? -6 : 6), (y + y0) / 2 + (Math.abs(y - y0) < 24 ? -16 : 0), d > 0 ? C.W : C.a, { size: 12, bold: true, halo: true, align: d > 0 ? 'right' : 'left' }); }
    });
    K.text(ctx, `單位：${unit.trim()}　↑ 吸熱　↓ 放熱`, r.x + r.w - 10, r.y + 34, C.muted, { size: 12, align: 'right' });
  }
  const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // 自動換行的說明文字；一行裡有化學式時用 fml 排版（以空白或中文字為斷點），回傳最後的 y
  function para(ctx, s, x, y, w, o = {}) {
    const size = o.size || 13, lh = o.lh || size * 1.55, tok = String(s).match(/[A-Za-z0-9^+\-−()·.=%°→⇌/[\]]+|\s+|[\s\S]/g) || []; let row = '';
    const wide = t => { ctx.save(); ctx.font = `${o.bold ? '700 ' : ''}${size}px ${K.FONT}`; const v = parse(t).reduce((a, [q, m]) => a + ctx.measureText(q).width * (m ? .72 : 1), 0); ctx.restore(); return v; };
    const put = () => { if (row.trim()) fml(ctx, row.trimStart(), x, y, o.color || C.ink, { size, bold: !!o.bold }); y += lh; row = ''; };
    for (const t of tok) { if (t === '\n') { put(); continue; } if (row && wide(row + t) > w && !/^[，。、；：）」]$/.test(t)) put(); row += t; }
    if (row) put(); return y;
  }
  return { para, TABLE, bySym, COLOR, BALL, MOL, parse, html, fml, ball, ion, mol, mol3, rot, spin, turn, gauss, small, world, add, scatter, step, hydrate, fit, areas, stairs, ease, arm };
})();
