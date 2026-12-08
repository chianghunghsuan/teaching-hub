// 電流的磁效應：長直導線、圓形線圈、螺線管、兩平行導線。
// 物理（μ₀ = 4π × 10⁻⁷ T·m/A）：
//   長直導線 B = μ₀I/(2πr)，方向依右手定則（電流流出紙面 ⊙ → 磁力線逆時針）。
//   圓形線圈：用完整的離軸公式（第一、二類完全橢圓積分 K、E），中心 B = μ₀I/(2R)。
//   螺線管：把有限長螺線管視為 N_L 個等距圓線圈的疊加（總安匝數 = n ℓ I），內部 B ≈ μ₀nI。
//   兩平行導線：B 疊加；每單位長度的力 F/L = μ₀I₁I₂/(2πd)，同向相吸、反向相斥。
// 磁力線：二維剖面上畫「通量函數」的等值線，它的切線就是 B 的方向。
//   直導線：A_z = −(μ₀/2π) Σ Iᵢ ln rᵢ（等 ΔA 的同心圓 → 線的疏密 ∝ B）；
//   線圈、螺線管（軸對稱）：ψ = ρA_φ，取中央截面上等間距的 ρ 作為等值線，使管內的線等距平行。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'wirefield';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI;
  const MU0 = 4 * Math.PI * 1e-7;
  const C = { B: '#2563eb', I: '#ea580c', F: '#be123c', ink: '#1f2933', axis: '#475569', bg: '#f8fafc' };
  const SOL_LEN = 16, SOL_A = 2.5, SOL_LOOPS = 40;   // 螺線管：長 16 cm、半徑 2.5 cm，以 40 個圓線圈疊加
  const WIRE_R = 0.45;                               // 導線截面畫成半徑 0.45 cm
  const MODES = {
    wire: '長直導線',
    loop: '圓形線圈',
    solenoid: '螺線管',
    two: '兩平行導線'
  };
  const state = {
    probe: { wire: { x: 3, y: 4 }, loop: { x: 3, y: 1.5 }, solenoid: { x: 6.5, y: 1.2 }, two: { x: 0, y: 6 } },
    drag: false,
    compass: { key: '', list: [] },
    last: null,
    preset: 'wire'
  };
  let layout = null;
  let cache = { key: '' };

  // ---------- 格式、繪圖小工具 ----------
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function arrowHead(ctx, x, y, dx, dy, size, color) {
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + ux * size, y + uy * size);
    ctx.lineTo(x - ux * size * 0.6 - uy * size * 0.62, y - uy * size * 0.6 + ux * size * 0.62);
    ctx.lineTo(x - ux * size * 0.6 + uy * size * 0.62, y - uy * size * 0.6 - ux * size * 0.62);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function fmtB(b) {
    const a = Math.abs(b);
    if (a >= 1e-3) return `${(b * 1e3).toFixed(a >= 1e-2 ? 1 : 2)} mT`;
    return `${(b * 1e6).toFixed(a >= 1e-4 ? 0 : 1)} μT`;
  }
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v, d = 2) {
    if (Math.abs(v) < 1e-30) return '0';
    let e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e;
    if (Math.abs(Number(m.toFixed(d))) >= 10) { m /= 10; e += 1; }
    return `${m.toFixed(d)} × 10${String(e).split('').map(c => SUP[c]).join('')}`;
  }

  // ---------- 物理 ----------
  // 完全橢圓積分 K(m)、E(m)（m = k²），AGM 法
  function ellip(m) {
    let a = 1, b = Math.sqrt(1 - m), c = Math.sqrt(m), sum = 0.5 * m, pow = 0.5;
    for (let n = 0; n < 30 && Math.abs(c) > 1e-15; n++) {
      const an = (a + b) / 2, bn = Math.sqrt(a * b);
      c = (a - b) / 2; pow *= 2; sum += pow * c * c;
      a = an; b = bn;
    }
    const K = Math.PI / (2 * a);
    return { K, E: K * (1 - sum) };
  }
  // 半徑 a 的圓線圈、電流 1 A，在 (ρ, z) 處的 B_z、B_ρ（T）與通量函數 ψ = ρA_φ。單位 m。
  function loopAt(a, rho, z) {
    const q = (a + rho) ** 2 + z * z, d = (a - rho) ** 2 + z * z;
    const m = Math.min(1 - 1e-12, 4 * a * rho / q);
    const { K, E } = ellip(m);
    const sq = Math.sqrt(q);
    const Bz = MU0 / (2 * Math.PI) / sq * (K + (a * a - rho * rho - z * z) / d * E);
    const Brho = rho < 1e-12 ? 0 : MU0 / (2 * Math.PI * rho) * z / sq * (-K + (a * a + rho * rho + z * z) / d * E);
    let Aphi;
    if (m < 1e-6) Aphi = MU0 * a * a * rho / (4 * Math.pow(a * a + rho * rho + z * z, 1.5));
    else { const k = Math.sqrt(m); Aphi = MU0 / (Math.PI * k) * Math.sqrt(a / rho) * ((1 - m / 2) * K - E); }
    return { Bz, Brho, psi: rho * Aphi };
  }

  function readParams(api) {
    const mode = api.$('wirefield-mode').value;
    return {
      mode,
      I: api.number('wirefield-i'),
      dir: Number(api.$('wirefield-dir').value),
      R: api.number('wirefield-r'),
      n: api.number('wirefield-n') * 100,                 // 匝/cm → 匝/m
      I2: api.number('wirefield-i2'),
      same: api.$('wirefield-dir2').value === 'same',
      d: api.number('wirefield-d')
    };
  }
  function wires(p) {
    if (p.mode === 'wire') return [{ x: 0, y: 0, I: p.dir * p.I }];
    if (p.mode === 'two') return [{ x: -p.d / 2, y: 0, I: p.dir * p.I }, { x: p.d / 2, y: 0, I: p.dir * (p.same ? 1 : -1) * p.I2 }];
    return [];
  }
  const solZ = k => -SOL_LEN / 2 + SOL_LEN * (k + 0.5) / SOL_LOOPS;   // 第 k 圈的位置（cm）
  // 任一點（cm）的 B（T），x 向右、y 向上；電流 ⊙ 為 +z（朝向觀看者）
  function fieldAt(p, x, y) {
    let bx = 0, by = 0;
    if (p.mode === 'wire' || p.mode === 'two') {
      for (const w of wires(p)) {
        const dx = (x - w.x) / 100, dy = (y - w.y) / 100, r2 = Math.max(1e-8, dx * dx + dy * dy);
        const k = MU0 * w.I / (2 * Math.PI * r2);
        bx += -k * dy; by += k * dx;                        // B = μ₀I/(2πr) · φ̂，φ̂ = (−y, x)/r
      }
    } else if (p.mode === 'loop') {
      const f = loopAt(p.R / 100, Math.abs(y) / 100, x / 100);
      bx = p.dir * p.I * f.Bz; by = p.dir * p.I * f.Brho * Math.sign(y);
    } else {
      const Iloop = p.n * (SOL_LEN / 100) * p.I / SOL_LOOPS;  // 每個代表圈的安匝數
      for (let k = 0; k < SOL_LOOPS; k++) {
        const f = loopAt(SOL_A / 100, Math.abs(y) / 100, (x - solZ(k)) / 100);
        bx += f.Bz; by += f.Brho * Math.sign(y);
      }
      bx *= p.dir * Iloop; by *= p.dir * Iloop;
    }
    return { bx, by };
  }
  // 二維剖面上的通量函數（等值線 = 磁力線）
  function fluxFn(p, x, y) {
    if (p.mode === 'wire' || p.mode === 'two') {
      let a = 0;
      for (const w of wires(p)) {
        const r = Math.hypot(x - w.x, y - w.y);
        if (r < WIRE_R * 1.1) return NaN;
        a -= w.I * Math.log(r);                              // 以 μ₀/2π 為單位
      }
      return a;
    }
    if (p.mode === 'loop') {
      if (Math.hypot(Math.abs(y) - p.R, x) < 0.3) return NaN;
      return loopAt(p.R / 100, Math.abs(y) / 100, x / 100).psi;
    }
    if (Math.abs(Math.abs(y) - SOL_A) < 0.22 && Math.abs(x) < SOL_LEN / 2 + 0.2) return NaN;
    let s = 0;
    for (let k = 0; k < SOL_LOOPS; k++) s += loopAt(SOL_A / 100, Math.abs(y) / 100, (x - solZ(k)) / 100).psi;
    return s;
  }

  // ---------- marching squares（以格邊編號串接成折線） ----------
  function contour(val, nx, ny, level) {
    const W = nx + 1, at = (i, j) => val[j * W + i];
    const pt = new Map(), adj = new Map();
    const edge = (id, i1, j1, i2, j2) => {
      if (!pt.has(id)) { const a = at(i1, j1) - level, b = at(i2, j2) - level, t = a / (a - b); pt.set(id, [i1 + (i2 - i1) * t, j1 + (j2 - j1) * t]); }
      return id;
    };
    const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v0 = at(i, j), v1 = at(i + 1, j), v2 = at(i + 1, j + 1), v3 = at(i, j + 1);
      if (Number.isNaN(v0 + v1 + v2 + v3)) continue;
      const b0 = v0 > level, b1 = v1 > level, b2 = v2 > level, b3 = v3 > level;
      const c = (b0 ? 1 : 0) | (b1 ? 2 : 0) | (b2 ? 4 : 0) | (b3 ? 8 : 0);
      if (c === 0 || c === 15) continue;
      const e0 = b0 !== b1 ? edge(2 * (j * W + i), i, j, i + 1, j) : -1;
      const e1 = b1 !== b2 ? edge(2 * (j * W + i + 1) + 1, i + 1, j, i + 1, j + 1) : -1;
      const e2 = b3 !== b2 ? edge(2 * ((j + 1) * W + i), i, j + 1, i + 1, j + 1) : -1;
      const e3 = b0 !== b3 ? edge(2 * (j * W + i) + 1, i, j, i, j + 1) : -1;
      const es = [e0, e1, e2, e3].filter(e => e >= 0);
      if (es.length === 2) link(es[0], es[1]);
      else {
        const centre = (v0 + v1 + v2 + v3) / 4 > level;
        if ((c === 5) === centre) { link(e0, e1); link(e2, e3); } else { link(e3, e0); link(e1, e2); }
      }
    }
    const seen = new Set(), lines = [];
    const walk = start => {
      const line = [pt.get(start)]; seen.add(start);
      let prev = -1, cur = start;
      for (;;) {
        const nb = adj.get(cur).find(e => e !== prev && !seen.has(e));
        if (nb === undefined) { if (adj.get(cur).includes(start) && line.length > 2) line.push(pt.get(start)); break; }
        line.push(pt.get(nb)); seen.add(nb); prev = cur; cur = nb;
      }
      lines.push(line);
    };
    for (const [id, nb] of adj) if (nb.length === 1 && !seen.has(id)) walk(id);
    for (const id of adj.keys()) if (!seen.has(id)) walk(id);
    return lines;
  }

  function fieldLines(p, L) {
    const geomKey = p.mode === 'two' ? `${p.d},${p.dir * p.I},${p.same ? 1 : -1},${p.I2}` : p.mode === 'wire' ? `${p.I}` : p.mode === 'loop' ? `${p.R}` : 'sol';
    const key = [p.mode, geomKey, L.scene.w, L.scene.h, L.s].join('|');
    if (cache.key === key) return cache.lines;
    const cell = p.mode === 'solenoid' ? 5 : 5;
    const nx = Math.ceil(L.scene.w / cell), ny = Math.ceil(L.scene.h / cell);
    const val = new Float64Array((nx + 1) * (ny + 1));
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const w = L.toWorld(L.scene.x + i * cell, L.scene.y + j * cell);
      const v = fluxFn(p.mode === 'wire' || p.mode === 'two' ? p : { ...p, dir: 1 }, w.x, w.y);
      val[j * (nx + 1) + i] = v;
      if (!Number.isNaN(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    let levels = [];
    if (p.mode === 'wire' || p.mode === 'two') {
      const step = 3.5;                                     // ΔA = 3.5（μ₀/2π）·A：10 A 時相鄰圓半徑比 e^0.35
      for (let n = Math.ceil(lo / step); n <= Math.floor(hi / step); n++) levels.push(n * step + 1e-9);
      if (levels.length > 90) levels = levels.filter((_, k) => k % Math.ceil(levels.length / 90) === 0);
    } else {
      const M = p.mode === 'loop' ? 5 : 4, a = p.mode === 'loop' ? p.R : SOL_A;
      for (let k = 1; k <= M; k++) levels.push(fluxFn({ ...p, dir: 1 }, 0, a * k / (M + 1.6)));
    }
    const lines = [];
    for (const lv of levels) {
      for (const line of contour(val, nx, ny, lv)) {
        if (line.length < 4) continue;
        lines.push(line.map(([gi, gj]) => ({ x: L.scene.x + gi * cell, y: L.scene.y + gj * cell })));
      }
    }
    cache = { key, lines };
    return lines;
  }

  // ---------- 版面 ----------
  function makeLayout(w, h) {
    const compact = w < 680, pad = 12;
    let scene, side;
    if (compact) {
      const sh = Math.round(h * 0.62);
      scene = { x: pad, y: pad, w: w - 2 * pad, h: sh };
      side = { x: pad, y: sh + 2 * pad, w: w - 2 * pad, h: h - sh - 3 * pad };
    } else {
      const sw = Math.round(Math.min(340, w * 0.29));
      scene = { x: pad, y: pad, w: w - sw - 3 * pad, h: h - 2 * pad };
      side = { x: scene.x + scene.w + pad, y: pad, w: sw, h: h - 2 * pad };
    }
    const s = compact ? scene.w / 24 : Math.min(scene.w / 30, scene.h / 22);
    const cx = scene.x + scene.w / 2, cy = scene.y + scene.h / 2;
    const L = { compact, scene, side, s, cx, cy, toPx: (x, y) => ({ x: cx + x * s, y: cy - y * s }), toWorld: (px, py) => ({ x: (px - cx) / s, y: (cy - py) / s }) };
    L.view = { x0: -scene.w / 2 / s, x1: scene.w / 2 / s, y0: -scene.h / 2 / s, y1: scene.h / 2 / s };
    return L;
  }

  function compassSpots(p) {
    if (p.mode === 'wire') return Array.from({ length: 8 }, (_, k) => ({ x: 6.5 * Math.cos(TAU * k / 8 + 0.2), y: 6.5 * Math.sin(TAU * k / 8 + 0.2) }));
    if (p.mode === 'two') return [[-p.d / 2 - 4, 0], [p.d / 2 + 4, 0], [0, -2.2], [-p.d / 2, 4.5], [p.d / 2, 4.5], [-p.d / 2, -4.5], [p.d / 2, -4.5], [0, -6.5]].map(([x, y]) => ({ x, y }));
    if (p.mode === 'loop') return [[-7.5, 0], [0, 0], [7.5, 0], [-5, 6.5], [5, 6.5], [-5, -6.5], [5, -6.5]].map(([x, y]) => ({ x, y }));
    return [[-11.5, 0], [11.5, 0], [0, 0], [-4, 0], [4, 0], [0, 5.5], [-6, -5.5], [6, -5.5]].map(([x, y]) => ({ x, y }));
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>電流的磁效應</h2>
  <p class="module-copy">電流周圍會產生磁場（厄斯特實驗）。長直導線 <span data-latex="B=\dfrac{\mu_0 I}{2\pi r}"></span>，圓形線圈中心 <span data-latex="B=\dfrac{\mu_0 I}{2R}"></span>，螺線管內部 <span data-latex="B=\mu_0 n I"></span>；方向都用右手定則判斷。兩條平行導線各自在對方處產生磁場而互相施力。拖曳探針量磁場。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>磁場 B／磁力線</span><span class="orange"><i class="dot"></i>電流</span><span class="red"><i class="dot"></i>磁力</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="wirefield-b1">B<small>…</small></div>
  <div class="badge" id="wirefield-b2">…<small>…</small></div>
  <div class="badge" id="wirefield-b3">…<small>…</small></div>
  <div class="badge" id="wirefield-b4">…<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="wirefield-canvas" role="img" aria-label="電流的磁場剖面圖：藍色磁力線、指南針、可拖曳的探針與其磁場向量；右側為磁場大小對位置的圖與右手定則示意。"></canvas></div>
<div class="controls">
  <div class="control"><label for="wirefield-mode">情境</label>
    <select id="wirefield-mode"><option value="wire" selected>(a) 長直導線（截面）</option><option value="loop">(b) 圓形線圈（側剖面）</option><option value="solenoid">(c) 螺線管（側剖面）</option><option value="two">(d) 兩平行導線</option></select></div>
  <div class="control"><label for="wirefield-dir" id="wirefield-dir-label">電流方向</label>
    <select id="wirefield-dir"><option value="1" selected>⊙ 流出紙面</option><option value="-1">⊗ 流入紙面</option></select></div>
  <div class="control"><label for="wirefield-i"><span id="wirefield-i-name">電流 I</span>：<span id="wirefield-i-out">10 A</span></label>
    <input id="wirefield-i" type="range" min="1" max="20" step="0.5" value="10"></div>
  <div class="control wirefield-loop"><label for="wirefield-r">線圈半徑 R：<span id="wirefield-r-out">4.0 cm</span></label>
    <input id="wirefield-r" type="range" min="2" max="6" step="0.5" value="4"></div>
  <div class="control wirefield-sol"><label for="wirefield-n">每單位長度匝數 n：<span id="wirefield-n-out">10 匝/cm</span></label>
    <input id="wirefield-n" type="range" min="2" max="40" step="1" value="10"></div>
  <div class="control wirefield-two"><label for="wirefield-i2">電流 I₂：<span id="wirefield-i2-out">10 A</span></label>
    <input id="wirefield-i2" type="range" min="1" max="20" step="0.5" value="10"></div>
  <div class="control wirefield-two"><label for="wirefield-dir2">I₂ 的方向</label>
    <select id="wirefield-dir2"><option value="same" selected>與 I₁ 同向</option><option value="opp">與 I₁ 反向</option></select></div>
  <div class="control wirefield-two"><label for="wirefield-d">兩導線距離 d：<span id="wirefield-d-out">6.0 cm</span></label>
    <input id="wirefield-d" type="range" min="2" max="12" step="0.5" value="6"></div>
  <div class="control"><label for="wirefield-speed">播放速度：<span id="wirefield-speed-out">1.00x</span></label>
    <input id="wirefield-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="wirefield-p-wire">長直導線</button>
  <button type="button" class="preset" id="wirefield-p-loop">圓形線圈</button>
  <button type="button" class="preset" id="wirefield-p-solenoid">螺線管</button>
  <button type="button" class="preset" id="wirefield-p-attract">兩導線同向（相吸）</button>
  <button type="button" class="preset" id="wirefield-p-repel">兩導線反向（相斥）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="wirefield-show-lines" checked>顯示磁力線</label>
  <label class="check"><input type="checkbox" id="wirefield-show-compass" checked>顯示指南針</label>
  <label class="check"><input type="checkbox" id="wirefield-show-b1" checked>標出 I₁ 在導線 2 處的磁場</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看「長直導線」：把電流方向從 ⊙ 改成 ⊗，指南針全部轉向，磁力線由逆時針變順時針——伸出右手，拇指指電流方向，四指彎曲的方向就是磁場方向。拖曳探針：距離加倍，B 減半（右側 B–r 圖是 1/r 曲線）。10 A 的電流在 5 cm 處約 40 μT，和地磁同一個數量級，所以厄斯特看得到指南針偏轉。</p>
  <p><strong>線圈與螺線管：</strong>右手四指順著電流方向彎曲，拇指指向線圈內的磁場，磁場穿出的那一面是 N 極。螺線管內部的磁力線幾乎等距平行（均勻磁場 B = μ₀nI，與半徑無關），外部像條形磁鐵；看軸上 B–x 圖，管口約為中央的一半。<strong>兩平行導線：</strong>導線 2 處在 I₁ 的磁場中，受力 F = I₂LB₁；同向電流相吸、反向電流相斥，兩導線受力大小相等、方向相反（牛頓第三定律）。</p>
  <p><strong>比例與簡化：</strong>剖面圖的長度單位 cm；直導線與兩導線視為無限長；忽略地磁（指南針只受電流磁場）。螺線管長 16 cm、半徑 2.5 cm，以 40 個等距圓線圈疊加計算（畫面上的 ⊙⊗ 是代表圈，不是實際匝數）；有限長，所以中央 B 略小於理想值 μ₀nI。箭頭長度 ∝ B，過長截斷；指南針只顯示方向。</p>
</section>
<style>#wirefield-canvas{height:min(70vh,600px);min-height:520px;touch-action:none;cursor:crosshair}
@media (max-width:760px){#wirefield-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      const cv = api.$('wirefield-canvas');
      const presets = {
        wire: () => { api.$('wirefield-mode').value = 'wire'; },
        loop: () => { api.$('wirefield-mode').value = 'loop'; },
        solenoid: () => { api.$('wirefield-mode').value = 'solenoid'; },
        attract: () => { api.$('wirefield-mode').value = 'two'; api.$('wirefield-dir2').value = 'same'; },
        repel: () => { api.$('wirefield-mode').value = 'two'; api.$('wirefield-dir2').value = 'opp'; }
      };
      for (const [key, fn] of Object.entries(presets)) {
        api.$(`wirefield-p-${key}`).addEventListener('click', () => { fn(); state.preset = key; api.redraw(); });
      }
      api.$('wirefield-mode').addEventListener('input', () => { state.preset = null; });
      api.$('wirefield-dir2').addEventListener('input', () => { state.preset = null; });
      const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const move = q => {
        const mode = api.$('wirefield-mode').value;
        const w = layout.toWorld(q.x, q.y), v = layout.view;
        const pr = state.probe[mode];
        pr.x = Math.max(v.x0 + 0.5, Math.min(v.x1 - 0.5, Math.round(w.x * 10) / 10));
        pr.y = Math.max(v.y0 + 0.5, Math.min(v.y1 - 0.5, Math.round(w.y * 10) / 10));
      };
      cv.addEventListener('pointerdown', e => {
        if (!layout) return;
        const q = pos(e), s = layout.scene;
        if (q.x < s.x || q.x > s.x + s.w || q.y < s.y || q.y > s.y + s.h) return;
        state.drag = true; cv.setPointerCapture(e.pointerId); move(q); api.redraw();
      });
      cv.addEventListener('pointermove', e => {
        if (!layout) return;
        const q = pos(e);
        if (!state.drag) {
          const pr = state.probe[api.$('wirefield-mode').value], pp = layout.toPx(pr.x, pr.y);
          cv.style.cursor = Math.hypot(q.x - pp.x, q.y - pp.y) < 18 ? 'grab' : 'crosshair';
          return;
        }
        move(q); api.redraw();
      });
      const end = e => { state.drag = false; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
    },

    playback(api) { return api.number('wirefield-speed'); },
    reset() { state.last = null; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('wirefield-canvas'));
      api.clearCanvas(ctx, w, h);
      const p = readParams(api);
      const L = layout = makeLayout(w, h);

      // ---------- 介面 ----------
      document.querySelectorAll('#panel-wirefield .wirefield-loop').forEach(el => { el.hidden = p.mode !== 'loop'; });
      document.querySelectorAll('#panel-wirefield .wirefield-sol').forEach(el => { el.hidden = p.mode !== 'solenoid'; });
      document.querySelectorAll('#panel-wirefield .wirefield-two').forEach(el => { el.hidden = p.mode !== 'two'; });
      api.$('wirefield-show-b1').closest('.check').hidden = p.mode !== 'two';
      const dirSel = api.$('wirefield-dir');
      const optTxt = p.mode === 'wire' ? ['⊙ 流出紙面（朝向你）', '⊗ 流入紙面']
        : p.mode === 'two' ? ['I₁：⊙ 流出紙面', 'I₁：⊗ 流入紙面']
          : ['上緣 ⊙ 流出、下緣 ⊗ 流入', '上緣 ⊗ 流入、下緣 ⊙ 流出'];
      if (dirSel.options[0].textContent !== optTxt[0]) { dirSel.options[0].textContent = optTxt[0]; dirSel.options[1].textContent = optTxt[1]; }
      api.setText('wirefield-i-name', p.mode === 'two' ? '電流 I₁' : '電流 I');
      api.setText('wirefield-i-out', `${p.I.toFixed(1)} A`);
      api.setText('wirefield-r-out', `${p.R.toFixed(1)} cm`);
      api.setText('wirefield-n-out', `${(p.n / 100).toFixed(0)} 匝/cm（${p.n.toFixed(0)} 匝/m）`);
      api.setText('wirefield-i2-out', `${p.I2.toFixed(1)} A`);
      api.setText('wirefield-d-out', `${p.d.toFixed(1)} cm`);
      api.setText('wirefield-speed-out', `${api.number('wirefield-speed').toFixed(2)}x`);
      for (const k of ['wire', 'loop', 'solenoid', 'attract', 'repel']) {
        const on = k === state.preset;
        api.$(`wirefield-p-${k}`).classList.toggle('active', on);
        api.$(`wirefield-p-${k}`).setAttribute('aria-pressed', String(on));
      }

      // 探針
      const pr = state.probe[p.mode];
      pr.x = Math.max(L.view.x0 + 0.5, Math.min(L.view.x1 - 0.5, pr.x));
      pr.y = Math.max(L.view.y0 + 0.5, Math.min(L.view.y1 - 0.5, pr.y));
      const Bp = fieldAt(p, pr.x, pr.y), Bmag = Math.hypot(Bp.bx, Bp.by);

      // ---------- badges ----------
      badges(api, p, pr, Bmag, Bp);

      // ---------- 場景 ----------
      const sc = L.scene;
      ctx.save();
      ctx.fillStyle = C.bg; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(sc.x, sc.y, sc.w, sc.h, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(sc.x, sc.y, sc.w, sc.h, 8); ctx.clip();
      for (let x = Math.ceil(L.view.x0); x <= L.view.x1; x++) { const q = L.toPx(x, 0); api.strokeSegment(ctx, { x: q.x, y: sc.y }, { x: q.x, y: sc.y + sc.h }, x % 5 === 0 ? '#e2e8f0' : '#f1f5f9', 1); }
      for (let y = Math.ceil(L.view.y0); y <= L.view.y1; y++) { const q = L.toPx(0, y); api.strokeSegment(ctx, { x: sc.x, y: q.y }, { x: sc.x + sc.w, y: q.y }, y % 5 === 0 ? '#e2e8f0' : '#f1f5f9', 1); }

      if (p.mode === 'solenoid') drawSolenoidBody(ctx, L, p);
      if (api.$('wirefield-show-lines').checked) drawLines(ctx, L, p, fieldLines(p, L));
      if (api.$('wirefield-show-compass').checked) drawCompasses(api, ctx, L, p);
      drawSources(api, ctx, L, p);
      drawProbe(api, ctx, L, p, pr, Bp, Bmag);

      // 說明與比例尺
      const tag = {
        wire: L.compact ? '右手定則：拇指＝電流，四指＝B' : '導線垂直紙面（截面圖）；右手定則：拇指指向電流，四指彎曲方向＝磁場方向',
        loop: L.compact ? '線圈垂直紙面，看側剖面' : '線圈平面垂直紙面，這是通過中心的側剖面；上下兩點是同一圈導線',
        solenoid: L.compact ? '螺線管側剖面：內部近似均勻' : '螺線管側剖面：管內磁力線等距平行（近似均勻磁場），管外像條形磁鐵',
        two: L.compact ? '兩條長直導線（截面）' : '兩條平行長直導線（截面圖）：磁場疊加；導線互相施力'
      }[p.mode];
      api.drawSceneLabel(ctx, sc.x + 10, sc.y + 10, tag);
      const sbx = sc.x + 16, sby = sc.y + sc.h - 18;
      api.strokeSegment(ctx, { x: sbx, y: sby }, { x: sbx + 5 * L.s, y: sby }, '#334155', 2);
      api.strokeSegment(ctx, { x: sbx, y: sby - 5 }, { x: sbx, y: sby + 5 }, '#334155', 2);
      api.strokeSegment(ctx, { x: sbx + 5 * L.s, y: sby - 5 }, { x: sbx + 5 * L.s, y: sby + 5 }, '#334155', 2);
      text(ctx, '5 cm', sbx + 2.5 * L.s, sby - 12, '#334155', { size: 13, bold: true, align: 'center', halo: C.bg });
      text(ctx, L.compact ? '忽略地磁' : '忽略地磁；指南針只顯示方向（N 極紅色）；拖曳或點一下可移動探針', sbx + 5 * L.s + 14, sby, '#64748b', { size: 13, halo: C.bg });
      ctx.restore();

      drawSide(api, ctx, L, p, pr);
    }
  };

  // ---------- badges ----------
  function badges(api, p, pr, Bmag, Bp) {
    const b = (k, main, small) => { api.$(`wirefield-b${k}`).innerHTML = `${main}<small>${small}</small>`; };
    const ang = ((Math.atan2(Bp.by, Bp.bx) * 180 / Math.PI) + 360) % 360;
    const probeTxt = `探針 B = ${fmtB(Bmag)}`;
    if (p.mode === 'wire') {
      const r = Math.max(WIRE_R, Math.hypot(pr.x, pr.y));
      b(1, `B = μ₀I/(2πr) = ${fmtB(MU0 * p.I / (2 * Math.PI * r / 100))}`, `探針距導線 r = ${r.toFixed(1)} cm；B ∝ 1/r`);
      b(2, `I = ${p.I.toFixed(1)} A，${p.dir > 0 ? '⊙ 流出紙面' : '⊗ 流入紙面'}`, `磁力線是同心圓，${p.dir > 0 ? '逆時針' : '順時針'}（右手定則）`);
      b(3, `B 的方向：與 +x 軸夾 ${ang.toFixed(0)}°`, '沿圓周的切線方向，垂直於半徑');
      b(4, '地磁約為數十 μT', '通 10 A 的導線附近，B 與地磁同數量級：厄斯特看到指南針偏轉');
    } else if (p.mode === 'loop') {
      const Bc = MU0 * p.I / (2 * p.R / 100);
      b(1, `中心 B = μ₀I/(2R) = ${fmtB(Bc)}`, `R = ${p.R.toFixed(1)} cm，I = ${p.I.toFixed(1)} A（單匝）`);
      b(2, probeTxt, `探針位置 (${pr.x.toFixed(1)}, ${pr.y.toFixed(1)}) cm；方向與 +x 夾 ${ang.toFixed(0)}°`);
      b(3, `N 極在${p.dir > 0 ? '右' : '左'}側`, '右手四指沿電流彎曲，拇指指向線圈內的 B（磁場穿出的面是 N 極）');
      b(4, '軸上 B = μ₀IR²/[2(R² + x²)<sup>3/2</sup>]', '離開中心沿軸線，B 很快變小（右側 B–x 圖）');
    } else if (p.mode === 'solenoid') {
      const Bi = MU0 * p.n * p.I;
      const Bc = Math.abs(fieldAt(p, 0, 0).bx);
      b(1, `B = μ₀nI = ${fmtB(Bi)}`, `理想（無限長）螺線管內部；本模型有限長，中央 ${fmtB(Bc)}`);
      b(2, probeTxt, `探針位置 (${pr.x.toFixed(1)}, ${pr.y.toFixed(1)}) cm`);
      b(3, `N 極在${p.dir > 0 ? '右' : '左'}端`, '管外磁力線像條形磁鐵：由 N 端出、S 端進；管內由 S 指向 N');
      b(4, `n = ${(p.n / 100).toFixed(0)} 匝/cm = ${p.n.toFixed(0)} 匝/m`, 'B 與 n、I 成正比，與管的半徑無關；管口約為中央的一半');
    } else {
      const F = MU0 * p.I * p.I2 / (2 * Math.PI * p.d / 100);
      const B1 = MU0 * p.I / (2 * Math.PI * p.d / 100);
      b(1, `F/L = μ₀I₁I₂/(2πd) = ${sci(F)} N/m`, `I₁ = ${p.I.toFixed(1)} A，I₂ = ${p.I2.toFixed(1)} A，d = ${p.d.toFixed(1)} cm`);
      b(2, p.same ? '同向電流 → 互相吸引' : '反向電流 → 互相排斥', '兩導線受力大小相等、方向相反（作用力與反作用力）');
      b(3, `B₁（在導線 2 處）= ${fmtB(B1)}`, 'B₁ = μ₀I₁/(2πd)；導線 2 受力 F = I₂LB₁');
      b(4, probeTxt, `兩導線磁場的向量和；方向與 +x 夾 ${ang.toFixed(0)}°`);
    }
  }

  // ---------- 磁力線 ----------
  function drawLines(ctx, L, p, lines) {
    ctx.save();
    ctx.strokeStyle = 'rgba(37,99,235,.62)'; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
    for (const line of lines) { ctx.beginPath(); line.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke(); }
    // 線圈、螺線管：軸線本身也是一條磁力線
    if (p.mode === 'loop' || p.mode === 'solenoid') {
      const y = L.toPx(0, 0).y;
      ctx.beginPath(); ctx.moveTo(L.scene.x, y); ctx.lineTo(L.scene.x + L.scene.w, y); ctx.stroke();
      lines = lines.concat([[{ x: L.scene.x, y }, { x: L.scene.x + L.scene.w, y }]]);
    }
    ctx.restore();
    // 箭頭：沿線每 150 px，方向取該點 B 的方向
    for (const line of lines) {
      let acc = 0, next = 60;
      for (let k = 1; k < line.length; k++) {
        const a = line[k - 1], b = line[k];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        acc += d;
        if (acc < next || d < 0.01) continue;
        next += 150;
        const w = L.toWorld(b.x, b.y), B = fieldAt(p, w.x, w.y);
        let tx = b.x - a.x, ty = b.y - a.y;
        if (tx * B.bx + ty * -B.by < 0) { tx = -tx; ty = -ty; }
        arrowHead(ctx, b.x, b.y, tx, ty, 6.5, C.B);
      }
    }
  }

  // ---------- 電流（導線、線圈、螺線管） ----------
  function wireSymbol(ctx, q, out, r, label) {
    ctx.save();
    ctx.fillStyle = '#fff7ed'; ctx.strokeStyle = C.I; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.I; ctx.strokeStyle = C.I; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    if (out) { ctx.beginPath(); ctx.arc(q.x, q.y, r * 0.28, 0, TAU); ctx.fill(); }
    else { const d = r * 0.5; ctx.beginPath(); ctx.moveTo(q.x - d, q.y - d); ctx.lineTo(q.x + d, q.y + d); ctx.moveTo(q.x + d, q.y - d); ctx.lineTo(q.x - d, q.y + d); ctx.stroke(); }
    ctx.restore();
    if (label) text(ctx, label, q.x, q.y + r + 13, '#c2410c', { size: 13, bold: true, align: 'center', halo: C.bg });
  }

  function drawSolenoidBody(ctx, L, p) {
    const a = L.toPx(-SOL_LEN / 2, SOL_A), b = L.toPx(SOL_LEN / 2, -SOL_A);
    ctx.save();
    ctx.fillStyle = 'rgba(148,163,184,.12)'; ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
    ctx.restore();
  }

  function drawSources(api, ctx, L, p) {
    if (p.mode === 'wire' || p.mode === 'two') {
      const ws = wires(p);
      const r = Math.max(10, WIRE_R * L.s);
      ws.forEach((w, k) => {
        const q = L.toPx(w.x, w.y);
        const name = p.mode === 'two' ? `I${k ? '₂' : '₁'} ${w.I > 0 ? '⊙' : '⊗'}` : (w.I > 0 ? 'I ⊙ 流出紙面' : 'I ⊗ 流入紙面');
        wireSymbol(ctx, q, w.I > 0, r, name);
      });
      if (p.mode === 'two') {
        // 磁力（紅）：同向相吸、反向相斥；長度 ∝ F/L
        const F = MU0 * p.I * p.I2 / (2 * Math.PI * p.d / 100);
        const Fref = MU0 * 100 / (2 * Math.PI * 0.06);
        let len = Math.min(110, 18 + 52 * F / Fref);
        if (p.same) len = Math.min(len, p.d * L.s / 2 - 8);            // 相吸：兩箭頭不要在中間重疊
        ws.forEach((w, k) => {
          const q = L.toPx(w.x, w.y), toward = k === 0 ? 1 : -1, s = p.same ? toward : -toward;
          const y0 = q.y - r - 30;
          api.drawArrow(ctx, q.x, y0, q.x + s * len, y0, C.F, 1.3);
          text(ctx, `F${k ? '₂' : '₁'}`, q.x + s * len / 2, y0 - 13, C.F, { size: 14, bold: true, align: 'center', halo: C.bg });
        });
        if (api.$('wirefield-show-b1').checked) {
          // I₁ 在導線 2 處的磁場（只有 I₁ 的貢獻）
          const w2 = ws[1], q = L.toPx(w2.x, w2.y);
          const by = MU0 * ws[0].I / (2 * Math.PI * p.d / 100);          // 在 +x 方向上，φ̂ = +y
          const l = 27 * Math.sign(by), bx = q.x + r + 9;
          api.drawArrow(ctx, bx, q.y + l, bx, q.y - l, C.B, 1.2);
          text(ctx, 'B₁', bx + 7, q.y + l * 0.6, C.B, { size: 14, bold: true, halo: C.bg });
        }
      }
      return;
    }
    if (p.mode === 'loop') {
      const top = L.toPx(0, p.R), bot = L.toPx(0, -p.R);
      // 線圈（斜看成細橢圓，示意）
      ctx.save();
      ctx.strokeStyle = 'rgba(234,88,12,.45)'; ctx.lineWidth = 3; ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.ellipse(top.x, (top.y + bot.y) / 2, p.R * L.s * 0.22, p.R * L.s, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      const r = Math.max(10, WIRE_R * L.s);
      wireSymbol(ctx, top, p.dir > 0, r, null);
      wireSymbol(ctx, bot, p.dir < 0, r, null);
      text(ctx, p.dir > 0 ? '⊙ 流出' : '⊗ 流入', top.x + r + 6, top.y - r - 4, '#c2410c', { size: 13, bold: true, halo: C.bg });
      text(ctx, p.dir > 0 ? '⊗ 流入' : '⊙ 流出', bot.x + r + 6, bot.y + r + 6, '#c2410c', { size: 13, bold: true, halo: C.bg });
      // N、S 面
      const nx = p.dir > 0 ? 1 : -1;
      poleTag(ctx, L.toPx(nx * (p.R * 0.55 + 1.2), p.R + 1.6), 'N 面', '#be123c');
      poleTag(ctx, L.toPx(-nx * (p.R * 0.55 + 1.2), p.R + 1.6), 'S 面', '#2563eb');
      return;
    }
    // 螺線管：上排、下排的代表圈截面
    const r = Math.max(3.4, Math.min(5.5, SOL_LEN / SOL_LOOPS * L.s * 0.42));
    for (let k = 0; k < SOL_LOOPS; k++) {
      wireSymbol(ctx, L.toPx(solZ(k), SOL_A), p.dir > 0, r, null);
      wireSymbol(ctx, L.toPx(solZ(k), -SOL_A), p.dir < 0, r, null);
    }
    const nx = p.dir > 0 ? 1 : -1;
    poleTag(ctx, L.toPx(nx * (SOL_LEN / 2 + 1.6), SOL_A + 1.6), 'N', '#be123c');
    poleTag(ctx, L.toPx(-nx * (SOL_LEN / 2 + 1.6), SOL_A + 1.6), 'S', '#2563eb');
    const bl = L.toPx(-SOL_LEN / 2, -SOL_A);
    text(ctx, `上排 ${p.dir > 0 ? '⊙ 流出' : '⊗ 流入'}，下排 ${p.dir > 0 ? '⊗ 流入' : '⊙ 流出'}`, bl.x, bl.y + 18, '#c2410c', { size: 13, bold: true, halo: C.bg });
  }
  function poleTag(ctx, q, str, color) {
    ctx.save();
    ctx.font = `700 15px ${FONT}`;
    const tw = ctx.measureText(str).width + 14;
    ctx.fillStyle = color; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.roundRect(q.x - tw / 2, q.y - 12, tw, 24, 6); ctx.fill();
    ctx.restore();
    text(ctx, str, q.x, q.y + 1, '#ffffff', { size: 15, bold: true, align: 'center' });
  }

  // ---------- 指南針（阻尼擺動到磁場方向） ----------
  function drawCompasses(api, ctx, L, p) {
    const spots = compassSpots(p);
    const key = `${p.mode}|${p.d}|${spots.length}`;
    const target = spots.map(s => { const B = fieldAt(p, s.x, s.y); return Math.atan2(B.by, B.bx); });
    if (state.compass.key !== key) state.compass = { key, list: target.map(th => ({ th, om: 0 })) };
    const t = api.time;
    let dt = state.last === null ? 0 : t - state.last;
    state.last = t;
    if (dt < 0) dt = 0;
    dt = Math.min(dt, 0.1);
    const w0 = 7, zeta = 0.25;
    state.compass.list.forEach((c, k) => {
      if (!api.running) { c.th = target[k]; c.om = 0; return; }
      const n = Math.ceil(dt / 0.004);
      for (let j = 0; j < n; j++) {
        const h = dt / n;
        const acc = w0 * w0 * Math.sin(target[k] - c.th) - 2 * zeta * w0 * c.om;
        c.om += acc * h; c.th += c.om * h;
      }
    });
    spots.forEach((s, k) => {
      const q = L.toPx(s.x, s.y), th = state.compass.list[k].th;
      const R = L.compact ? 12 : 15, len = R - 2;
      const ux = Math.cos(th), uy = -Math.sin(th);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(q.x, q.y, R, 0, TAU); ctx.fill(); ctx.stroke();
      const wv = 3.6;
      // N 半（紅）
      ctx.fillStyle = '#dc2626';
      ctx.beginPath(); ctx.moveTo(q.x + ux * len, q.y + uy * len); ctx.lineTo(q.x - uy * wv, q.y + ux * wv); ctx.lineTo(q.x + uy * wv, q.y - ux * wv); ctx.closePath(); ctx.fill();
      // S 半（灰）
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(q.x - ux * len, q.y - uy * len); ctx.lineTo(q.x - uy * wv, q.y + ux * wv); ctx.lineTo(q.x + uy * wv, q.y - ux * wv); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(q.x, q.y, 1.8, 0, TAU); ctx.fill();
      ctx.restore();
    });
  }

  // ---------- 探針 ----------
  function drawProbe(api, ctx, L, p, pr, Bp, Bmag) {
    const q = L.toPx(pr.x, pr.y);
    const Bref = { wire: MU0 * 10 / (2 * Math.PI * 0.05), two: MU0 * 10 / (2 * Math.PI * 0.05), loop: MU0 * 10 / (2 * 0.04), solenoid: MU0 * 1000 * 10 }[p.mode];
    let len = 55 * Bmag / Bref, cut = false;
    if (len > 120) { len = 120; cut = true; }
    if (Bmag > 0 && len > 3) {
      const ux = Bp.bx / Bmag, uy = -Bp.by / Bmag;
      api.drawArrow(ctx, q.x, q.y, q.x + ux * len, q.y + uy * len, 'rgba(255,255,255,.9)', 2.8);
      api.drawArrow(ctx, q.x, q.y, q.x + ux * len, q.y + uy * len, C.B, 1.7);
      text(ctx, cut ? 'B（截斷）' : 'B', q.x + ux * (len + 14), q.y + uy * (len + 14), C.B, { size: 15, bold: true, align: 'center', halo: '#ffffff' });
    }
    ctx.save();
    ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(q.x, q.y, 7, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(q.x - 11, q.y); ctx.lineTo(q.x + 11, q.y); ctx.moveTo(q.x, q.y - 11); ctx.lineTo(q.x, q.y + 11); ctx.stroke();
    ctx.restore();
    const right = q.x < L.scene.x + L.scene.w - 140;
    text(ctx, `探針 ${fmtB(Bmag)}`, q.x + (right ? 14 : -14), q.y + 18, '#0f172a', { size: 13, bold: true, align: right ? 'left' : 'right', halo: '#ffffff' });
  }

  // ---------- 側欄：B 的圖 + 右手定則 ----------
  function drawSide(api, ctx, L, p, pr) {
    const s = L.side;
    const gh = L.compact ? s.h : Math.round(s.h * 0.58);
    drawGraph(api, ctx, { x: s.x, y: s.y, w: s.w, h: gh }, L, p, pr);
    if (!L.compact) drawRHR(ctx, { x: s.x, y: s.y + gh + 10, w: s.w, h: s.h - gh - 10 }, p);
  }

  function drawGraph(api, ctx, box, L, p, pr) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    let title, xs = [], ys = [], x0, x1, mx, xlabel, ylab;
    const N = 240;
    if (p.mode === 'wire') {
      title = 'B–r（B ∝ 1/r）'; x0 = 0; x1 = Math.min(15, L.view.x1); xlabel = 'r（cm）';
      for (let k = 0; k <= N; k++) { const r = x0 + (x1 - x0) * k / N; xs.push(r); ys.push(r < WIRE_R ? NaN : MU0 * p.I / (2 * Math.PI * r / 100)); }
      mx = Math.hypot(pr.x, pr.y);
    } else {
      x0 = L.view.x0; x1 = L.view.x1; xlabel = 'x（cm）';
      title = p.mode === 'two' ? 'B 的 y 分量–x（沿兩導線連線）' : 'Bₓ–x（沿中心軸線）';
      for (let k = 0; k <= N; k++) {
        const x = x0 + (x1 - x0) * k / N;
        xs.push(x);
        if (p.mode === 'two' && wires(p).some(w => Math.abs(x - w.x) < WIRE_R)) { ys.push(NaN); continue; }
        const B = fieldAt(p, x, 0);
        ys.push(p.mode === 'two' ? B.by : B.bx);
      }
      mx = pr.x;
    }
    const big = Math.max(...ys.filter(v => !Number.isNaN(v)).map(Math.abs));
    const unitT = big >= 1e-3 ? 1e-3 : 1e-6;
    ylab = unitT === 1e-3 ? 'mT' : 'μT';
    let ymax;
    if (p.mode === 'wire') ymax = MU0 * p.I / (2 * Math.PI * 0.015);
    else if (p.mode === 'two') {
      // 離導線 1.2 cm 以外的最大值（導線附近 B → ∞，截斷）
      ymax = 1.15 * Math.max(...ys.map((v, k) => (Number.isNaN(v) || wires(p).some(w => Math.abs(xs[k] - w.x) < 1.2) ? 0 : Math.abs(v))));
    }
    else ymax = big * 1.2;
    const sym = p.mode === 'two' || (p.mode !== 'wire' && Math.min(...ys) < 0);
    const ylo = sym ? -ymax : (p.mode === 'wire' ? 0 : -0.08 * ymax), yhi = ymax;
    text(ctx, `${title}，單位 ${ylab}`, box.x + 10, box.y + 14, C.axis, { size: 13, bold: true });
    const left = box.x + 50, right = box.x + box.w - 12, top = box.y + 30, bottom = box.y + box.h - 26;
    const toX = x => left + (x - x0) / (x1 - x0) * (right - left);
    const toY = v => bottom - (v - ylo) / (yhi - ylo) * (bottom - top);
    const st = niceFloor(ymax / 2);
    const ticks = [];
    for (let v = sym ? -Math.floor(ymax / st) * st : 0; v <= ymax + 1e-15; v += st) ticks.push(Math.abs(v) < st * 1e-6 ? 0 : v);
    for (const t of ticks) {
      const y = toY(t);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, t === 0 ? '#94a3b8' : '#e2e8f0', 1);
      const v = t / unitT;
      text(ctx, t === 0 ? '0' : v.toFixed(st / unitT >= 1 ? 0 : 1).replace('-', '−'), left - 5, y, C.axis, { size: 12, align: 'right' });
    }
    const step = (x1 - x0) > 20 ? 5 : (x1 - x0) > 8 ? 2 : 1;
    for (let x = Math.ceil(x0 / step) * step; x <= x1 - 0.5; x += step) {
      const px = toX(x);
      api.strokeSegment(ctx, { x: px, y: top }, { x: px, y: bottom }, '#f1f5f9', 1);
      if (px > left + 12) text(ctx, String(x).replace('-', '−'), px, bottom + 11, C.axis, { size: 12, align: 'center' });
    }
    text(ctx, xlabel, left - 5, bottom + 11, C.axis, { size: 12, align: 'right' });
    ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
    if (p.mode === 'solenoid') {
      const Bi = p.dir * MU0 * p.n * p.I;
      api.strokeSegment(ctx, { x: left, y: toY(Bi) }, { x: right, y: toY(Bi) }, '#94a3b8', 1, [5, 4]);
      for (const e of [-SOL_LEN / 2, SOL_LEN / 2]) api.strokeSegment(ctx, { x: toX(e), y: top }, { x: toX(e), y: bottom }, '#cbd5e1', 1, [3, 3]);
      text(ctx, 'μ₀nI（理想值）', right - 6, toY(Bi) + (p.dir > 0 ? 11 : -11), '#64748b', { size: 12, align: 'right', halo: '#ffffff' });
    }
    ctx.strokeStyle = C.B; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k < xs.length; k++) {
      if (Number.isNaN(ys[k])) { pen = false; continue; }
      const v = Math.max(ylo - (yhi - ylo), Math.min(yhi + (yhi - ylo), ys[k]));
      const px = toX(xs[k]), py = toY(v);
      if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
    }
    ctx.stroke();
    // 探針位置（直導線：探針的 r；其他：探針的 x 投影到軸線上）
    if (mx >= x0 && mx <= x1) {
      const px = toX(mx);
      api.strokeSegment(ctx, { x: px, y: top }, { x: px, y: bottom }, '#64748b', 1, [3, 3]);
      const k = Math.round((mx - x0) / (x1 - x0) * N);
      if (!Number.isNaN(ys[k])) {
        ctx.fillStyle = C.B; ctx.beginPath(); ctx.arc(px, toY(Math.max(ylo, Math.min(yhi, ys[k]))), 5, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
      }
    }
    ctx.restore();
    const note = p.mode === 'wire' ? '圓點：探針所在的 r' : p.mode === 'two' ? '正值表示向上；圓點：探針的 x' : '圓點：探針的 x（軸上的值）';
    text(ctx, note, right, top + 12, '#64748b', { size: 12, align: 'right', halo: '#ffffff' });
    ctx.restore();
  }

  function niceFloor(x) {
    const e = 10 ** Math.floor(Math.log10(x)), m = x / e;
    return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * e;
  }

  function drawRHR(ctx, box, p) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    text(ctx, '右手定則', box.x + 10, box.y + 14, C.axis, { size: 13, bold: true });
    const cx = box.x + 70, cy = box.y + box.h / 2 + 8;
    const straight = p.mode === 'wire' || p.mode === 'two';
    if (straight) {
      // 直導線（立體示意）：電流向上，磁場繞著導線
      const hh = Math.min(70, box.h / 2 - 22);
      ctx.strokeStyle = C.B; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, 34, 11, 0, Math.PI * 0.05, Math.PI * 0.95, true); ctx.stroke();   // 後半圈
      ctx.strokeStyle = C.I; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx, cy + hh); ctx.lineTo(cx, cy - hh + 8); ctx.stroke();
      arrowHead(ctx, cx, cy - hh + 6, 0, -1, 10, C.I);
      ctx.strokeStyle = C.B; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, 34, 11, 0, Math.PI * 0.05, Math.PI * 0.95); ctx.stroke();          // 前半圈
      // 從上往下看，電流朝向觀看者 → 逆時針；靠近我們的前半圈（畫面下方）由右向左
      arrowHead(ctx, cx - 20, cy + 9, -1, -0.15, 8, C.B);
      text(ctx, 'I', cx + 10, cy - hh + 10, C.I, { size: 15, bold: true });
      text(ctx, 'B', cx + 40, cy - 4, C.B, { size: 15, bold: true });
    } else {
      // 線圈：四指沿電流方向，拇指指向線圈內的 B
      // 線圈稍微轉向觀看者：右半圈在前（實線），左半圈在後（虛線）
      const sd = p.dir;
      ctx.strokeStyle = 'rgba(234,88,12,.45)'; ctx.lineWidth = 2; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.ellipse(cx, cy, 16, 40, 0, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = C.B; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx - 46, cy); ctx.lineTo(cx + 46, cy); ctx.stroke();
      arrowHead(ctx, cx + sd * 50, cy, sd, 0, 10, C.B);
      ctx.strokeStyle = C.I; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(cx, cy, 16, 40, 0, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      // 上緣 ⊙（朝向觀看者）→ 前半圈由上往下流（dir > 0）
      arrowHead(ctx, cx + 16, cy + 4 * sd, 0, sd, 9, C.I);
      text(ctx, 'B', cx + sd * 52, cy - 14, C.B, { size: 15, bold: true, align: 'center' });
      text(ctx, 'I', cx + 22, cy - 26, C.I, { size: 15, bold: true });
    }
    const tx = box.x + 140, lines = straight
      ? ['拇指：電流 I 的方向', '四指彎曲：磁場 B 的方向', '', p.mode === 'two' ? '同向電流相吸、反向相斥' : '⊙ → 逆時針；⊗ → 順時針']
      : ['四指：沿電流方向彎曲', '拇指：線圈內 B 的方向', '', 'B 穿出的那一面是 N 極'];
    lines.forEach((s, k) => text(ctx, s, tx, cy - 30 + k * 20, k === 3 ? C.ink : C.axis, { size: 13, bold: k === 3 }));
    if (!straight) text(ctx, '（圖示為通過電流的正方向）', tx, cy + 52, '#64748b', { size: 12 });
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
