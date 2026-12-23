// 電場與等位線：1–3 個可拖曳的點電荷，或一對理想平行板。
// 物理：E = Σ kQᵢ/rᵢ² r̂ᵢ（向量和），V = Σ kQᵢ/rᵢ（純量和，取無限遠 V = 0），F = q₀E。
// 電力線：從正電荷沿 E 的方向積分（RK2），每個電荷的條數 ∝ |Q|；終止於負電荷或離開畫面。
//   若負電荷較多，另從負電荷逆著 E 追出「從遠處來」的電力線（終點若是正電荷就略過，避免重複）。
// 等位線：在格點上算 V，以 marching squares 畫等 ΔV 的等位線（越密處 E 越大）。
// 平行板：理想無限大平行板，板間 E = ΔV/d 均勻，板外 E = 0（忽略邊緣效應，畫面上註明）。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'efield';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI;
  const K = 8.99e9;                 // N·m²/C²
  const VSTEP = 1e5;                // 點電荷等位線間隔 ΔV = 100 kV
  const NLEV = 12;                  // 每側最多畫 12 條（±1.2 MV）
  const LINES_PER_UC = 6;           // 每 1 μC 畫 6 條電力線
  const E_REF_PT = 5e6, E_REF_PL = 1e4;   // 箭頭比例：E_REF ↔ 60 px
  const ARROW_PX = 60, ARROW_MAX = 135;
  const C = { E: '#ea580c', F: '#be123c', V: '#7c3aed', pos: '#dc2626', neg: '#2563eb', ink: '#1f2933', axis: '#475569' };
  const SUBS = ['₁', '₂', '₃'];

  const PRESETS = {
    single: { label: '單一正電荷', mode: 'point', n: 1, q: [[1, 2], [-1, 2], [1, 1]], pos: [[0, 0], [5, 0], [0, -6]], test: [6, 3.5] },
    dipole: { label: '電偶極（等量異號）', mode: 'point', n: 2, q: [[1, 2], [-1, 2], [1, 1]], pos: [[-5, 0], [5, 0], [0, -6]], test: [1.5, 4.5] },
    same: { label: '等量同號', mode: 'point', n: 2, q: [[1, 2], [1, 2], [1, 1]], pos: [[-5, 0], [5, 0], [0, -6]], test: [0, 4] },
    plates: { label: '平行板（均勻電場）', mode: 'plates', test: [-1.5, 2.5] }
  };
  const state = {
    charges: [{ x: -5, y: 0 }, { x: 5, y: 0 }, { x: 0, y: -6 }],
    test: { x: 1.5, y: 4.5 },
    drag: null,
    preset: 'dipole'
  };
  let layout = null;
  let cache = { key: '' };

  // ---------- 格式 ----------
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const minus = s => s.replace(/^-/, '−');
  function sci(v, d = 2) {
    if (!isFinite(v)) return '∞';
    if (Math.abs(v) < 1e-30) return '0';
    let e = Math.floor(Math.log10(Math.abs(v)));
    let m = v / 10 ** e;
    if (Math.abs(Number(m.toFixed(d))) >= 10) { m /= 10; e += 1; }
    if (e >= 0 && e <= 2) return minus(v.toFixed(Math.max(0, d - e)));
    return `${minus(m.toFixed(d))} × 10${String(e).split('').map(c => SUP[c]).join('')}`;
  }
  const kV = v => (Math.abs(v) < 1e-9 ? '0 V' : `${v > 0 ? '+' : '−'}${Math.abs(v) >= 1000 ? `${+(Math.abs(v) / 1000).toFixed(1)} kV` : `${Math.abs(v).toFixed(0)} V`}`);

  // ---------- 繪圖小工具 ----------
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
  function vecArrow(api, ctx, x, y, dx, dy, color, width, halo = true) {
    if (Math.hypot(dx, dy) < 2) return;
    if (halo) api.drawArrow(ctx, x, y, x + dx, y + dy, 'rgba(255,255,255,.9)', width + 1.2);
    api.drawArrow(ctx, x, y, x + dx, y + dy, color, width);
  }

  // ---------- marching squares：等值線（以格邊編號串接成折線） ----------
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
        if (nb === undefined) { if (adj.get(cur).includes(start) && line.length > 2 && prev !== start) line.push(pt.get(start)); break; }
        line.push(pt.get(nb)); seen.add(nb); prev = cur; cur = nb;
      }
      lines.push(line);
    };
    for (const [id, nb] of adj) if (nb.length === 1 && !seen.has(id)) walk(id);
    for (const id of adj.keys()) if (!seen.has(id)) walk(id);
    return lines;
  }

  // ---------- 物理 ----------
  function readCharges(api) {
    const n = Number(api.$('efield-n').value);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({ i, x: state.charges[i].x, y: state.charges[i].y, q: Number(api.$(`efield-s${i + 1}`).value) * api.number(`efield-q${i + 1}`) * 1e-6 });
    }
    return out;
  }
  // 位置單位 cm，回傳 SI：E (N/C)、V (V)
  function fieldAt(ch, x, y, rMinCm = 0.05) {
    let ex = 0, ey = 0, v = 0;
    for (const c of ch) {
      const dx = (x - c.x) / 100, dy = (y - c.y) / 100;
      const r = Math.max(rMinCm / 100, Math.hypot(dx, dy));
      const e = K * c.q / (r * r);
      ex += e * dx / r; ey += e * dy / r; v += K * c.q / r;
    }
    return { ex, ey, v };
  }
  function plateParams(api) {
    const dv = api.number('efield-dv'), d = api.number('efield-d');
    return { dv, d, E: dv / (d / 100) };
  }
  function plateField(pp, x) {
    const h = pp.d / 2;
    if (x <= -h) return { ex: 0, ey: 0, v: pp.dv };
    if (x >= h) return { ex: 0, ey: 0, v: 0 };
    return { ex: pp.E, ey: 0, v: pp.dv * (h - x) / pp.d };
  }

  // 沿電力線積分（dir = +1 順著 E，−1 逆著 E），座標 cm
  function trace(ch, x, y, dir, view, h) {
    const pts = [[x, y]];
    const unit = (px, py) => { const f = fieldAt(ch, px, py); const m = Math.hypot(f.ex, f.ey) || 1; return [f.ex / m, f.ey / m]; };
    for (let k = 0; k < 5000; k++) {
      const [u1, v1] = unit(x, y);
      const [u2, v2] = unit(x + dir * u1 * h / 2, y + dir * v1 * h / 2);
      x += dir * u2 * h; y += dir * v2 * h;
      pts.push([x, y]);
      for (const c of ch) {
        if (c.q * dir < 0 && Math.hypot(x - c.x, y - c.y) < 0.45) { pts.push([c.x, c.y]); return { pts, end: c.i }; }
      }
      if (x < view.x0 - 0.6 || x > view.x1 + 0.6 || y < view.y0 - 0.6 || y > view.y1 + 0.6) return { pts, end: 'out' };
    }
    return { pts, end: 'stall' };
  }

  function buildCache(api, ch, mode, pp, L) {
    const key = [mode, L.scene.w, L.scene.h, L.s, mode === 'point' ? ch.map(c => `${c.x.toFixed(3)},${c.y.toFixed(3)},${c.q}`).join(';') : `${pp.dv},${pp.d}`].join('|');
    if (cache.key === key) return cache;
    cache = { key, contours: [], lines: [] };
    if (mode !== 'point') return cache;
    const view = L.view, h = 2.5 / L.s;
    // 電力線
    for (const c of ch.filter(c => c.q > 0)) {
      const n = Math.round(LINES_PER_UC * c.q * 1e6);
      for (let k = 0; k < n; k++) {
        const a = TAU * k / n, r0 = 0.55;
        const t = trace(ch, c.x + r0 * Math.cos(a), c.y + r0 * Math.sin(a), 1, view, h);
        t.pts.unshift([c.x, c.y]);
        cache.lines.push(t.pts);
      }
    }
    for (const c of ch.filter(c => c.q < 0)) {
      const n = Math.round(LINES_PER_UC * -c.q * 1e6);
      for (let k = 0; k < n; k++) {
        const a = TAU * k / n, r0 = 0.55;
        const t = trace(ch, c.x + r0 * Math.cos(a), c.y + r0 * Math.sin(a), -1, view, h);
        if (typeof t.end === 'number') continue;           // 終點是正電荷：已經由正電荷畫過
        t.pts.unshift([c.x, c.y]);
        cache.lines.push(t.pts.reverse());                  // 存成順著 E 的方向
      }
    }
    // 等位線：格點上的 V（cm 座標）
    const cell = 6;
    const nx = Math.ceil(L.scene.w / cell), ny = Math.ceil(L.scene.h / cell);
    const val = new Float64Array((nx + 1) * (ny + 1));
    const vcap = (NLEV + 1) * VSTEP;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const p = L.toWorld(L.scene.x + i * cell, L.scene.y + j * cell);
      val[j * (nx + 1) + i] = Math.max(-vcap, Math.min(vcap, fieldAt(ch, p.x, p.y).v));
    }
    for (let n = -NLEV; n <= NLEV; n++) {
      const lines = contour(val, nx, ny, n * VSTEP + (n === 0 ? 1e-6 : 0));
      for (const line of lines) cache.contours.push({ n, pts: line.map(([gi, gj]) => ({ x: L.scene.x + gi * cell, y: L.scene.y + gj * cell })) });
    }
    return cache;
  }

  // ---------- 版面 ----------
  function makeLayout(w, h) {
    const compact = w < 680, pad = 12;
    let scene, graphs;
    if (compact) {
      const sh = Math.round(h * 0.6);
      scene = { x: pad, y: pad, w: w - 2 * pad, h: sh };
      graphs = { x: pad, y: sh + 2 * pad, w: w - 2 * pad, h: h - sh - 3 * pad };
    } else {
      const gw = Math.round(Math.min(340, w * 0.28));
      scene = { x: pad, y: pad, w: w - gw - 3 * pad, h: h - 2 * pad };
      graphs = { x: scene.x + scene.w + pad, y: pad, w: gw, h: h - 2 * pad };
    }
    const s = Math.min(scene.w, scene.h) / (compact ? 19 : 22);        // px / cm
    const cx = scene.x + scene.w / 2, cy = scene.y + scene.h / 2;
    const L = {
      compact, scene, graphs, s, cx, cy,
      toPx: (x, y) => ({ x: cx + x * s, y: cy - y * s }),
      toWorld: (px, py) => ({ x: (px - cx) / s, y: (cy - py) / s })
    };
    L.view = { x0: -scene.w / 2 / s, x1: scene.w / 2 / s, y0: -scene.h / 2 / s, y1: scene.h / 2 / s };
    return L;
  }
  function clampToView(p, m = 0.7) {
    const v = layout.view;
    p.x = Math.max(v.x0 + m, Math.min(v.x1 - m, p.x));
    p.y = Math.max(v.y0 + m, Math.min(v.y1 - m, p.y));
  }
  function keepTestOff(ch) {
    for (const c of ch) {
      const dx = state.test.x - c.x, dy = state.test.y - c.y, d = Math.hypot(dx, dy);
      if (d < 1) { const a = d > 1e-6 ? Math.atan2(dy, dx) : Math.PI / 2; state.test.x = c.x + Math.cos(a); state.test.y = c.y + Math.sin(a); }
    }
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>電場與等位線</h2>
  <p class="module-copy">點電荷產生的電場 <span data-latex="\vec E=\sum \dfrac{kQ_i}{r_i^2}\hat r_i"></span> 是各電荷電場的向量和，電位 <span data-latex="V=\sum \dfrac{kQ_i}{r_i}"></span> 是純量和。電力線從正電荷出發、終止於負電荷；等位線處處與電力線垂直，越密的地方電場越強。拖曳電荷或試探電荷 <span data-latex="q_0"></span> 看看。</p></div>
  <div class="legend"><span class="orange"><i class="dot"></i>電場 E／電力線</span><span class="purple"><i class="dot"></i>等位線</span><span class="red"><i class="dot"></i>電力 F = q₀E</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="efield-b1">E<small>…</small></div>
  <div class="badge" id="efield-b2">V<small>…</small></div>
  <div class="badge" id="efield-b3">F<small>…</small></div>
  <div class="badge" id="efield-b4">疊加原理<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="efield-canvas" role="img" aria-label="可拖曳的點電荷與試探電荷，畫出橘色電力線、紫色虛線等位線、試探電荷所受的電場與電力向量，右側為沿水平取樣線的電位與電場圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="efield-mode">情境</label>
    <select id="efield-mode"><option value="point" selected>點電荷（可拖曳）</option><option value="plates">平行板（均勻電場）</option></select></div>
  <div class="control efield-pt"><label for="efield-n">電荷數目</label>
    <select id="efield-n"><option value="1">1 個</option><option value="2" selected>2 個</option><option value="3">3 個</option></select></div>
  <div class="control efield-pt" id="efield-c1"><label for="efield-q1">Q₁：<span id="efield-q1-out">+2.0 μC</span></label>
    <div class="efield-qrow"><select id="efield-s1" aria-label="Q₁ 正負"><option value="1" selected>正 +</option><option value="-1">負 −</option></select><input id="efield-q1" type="range" min="0.5" max="4" step="0.5" value="2"></div></div>
  <div class="control efield-pt" id="efield-c2"><label for="efield-q2">Q₂：<span id="efield-q2-out">−2.0 μC</span></label>
    <div class="efield-qrow"><select id="efield-s2" aria-label="Q₂ 正負"><option value="1">正 +</option><option value="-1" selected>負 −</option></select><input id="efield-q2" type="range" min="0.5" max="4" step="0.5" value="2"></div></div>
  <div class="control efield-pt" id="efield-c3"><label for="efield-q3">Q₃：<span id="efield-q3-out">+1.0 μC</span></label>
    <div class="efield-qrow"><select id="efield-s3" aria-label="Q₃ 正負"><option value="1" selected>正 +</option><option value="-1">負 −</option></select><input id="efield-q3" type="range" min="0.5" max="4" step="0.5" value="1"></div></div>
  <div class="control efield-pl"><label for="efield-dv">兩板電位差 ΔV：<span id="efield-dv-out">1000 V</span></label>
    <input id="efield-dv" type="range" min="200" max="3000" step="100" value="1000"></div>
  <div class="control efield-pl"><label for="efield-d">板距 d：<span id="efield-d-out">10 cm</span></label>
    <input id="efield-d" type="range" min="4" max="16" step="1" value="10"></div>
  <div class="control"><label for="efield-q0">試探電荷 q₀：<span id="efield-q0-out">+1.0 nC</span></label>
    <input id="efield-q0" type="range" min="0.5" max="5" step="0.5" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="efield-p-single">單一正電荷</button>
  <button type="button" class="preset" id="efield-p-dipole">電偶極（等量異號）</button>
  <button type="button" class="preset" id="efield-p-same">等量同號</button>
  <button type="button" class="preset" id="efield-p-plates">平行板（均勻電場）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="efield-show-lines" checked>顯示電力線</label>
  <label class="check"><input type="checkbox" id="efield-show-equi" checked>顯示等位線</label>
  <label class="check"><input type="checkbox" id="efield-show-comp">顯示各電荷的分量 E₁、E₂、E₃</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「單一正電荷」，把試探電荷沿半徑拖遠：距離加倍，E 變 1/4、V 變 1/2，等位線是同心圓而且越往內越密。再按「電偶極」：電力線由正電荷出發、終止於負電荷；中垂線上 V = 0（是一條等位線），但 E 不為 0，而且方向平行於兩電荷的連線。打開「顯示各電荷的分量」，看 E₁、E₂ 用平行四邊形相加成 E。</p>
  <p><strong>強調：</strong>電力線與等位線處處垂直；沿電力線方向電位下降。右側 V–x 圖的斜率就是 −E<sub>x</sub>（E = −ΔV/Δx）。「等量同號」的中點 E = 0 但 V ≠ 0，說明「E = 0 不代表 V = 0」。「平行板」中 E = ΔV/d 處處相同，V 隨距離線性下降。</p>
  <p><strong>比例與簡化：</strong>距離以 cm、電荷以 μC、試探電荷以 nC 計；k = 8.99 × 10⁹ N·m²/C²。電力線條數 ∝ |Q|（每 μC 6 條），等位線每 100 kV 一條；箭頭長度 ∝ 大小，過長時截斷。試探電荷很小，不影響原來的電場。平行板視為無限大，忽略邊緣效應。</p>
</section>
<style>#efield-canvas{height:min(70vh,600px);min-height:500px;touch-action:none;cursor:crosshair}
.efield-qrow{display:flex;gap:8px;align-items:center}.efield-qrow select{width:auto;flex:none;padding:6px 8px}
@media (max-width:760px){#efield-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      const cv = api.$('efield-canvas');
      for (const key of Object.keys(PRESETS)) {
        api.$(`efield-p-${key}`).addEventListener('click', () => {
          const P = PRESETS[key];
          api.$('efield-mode').value = P.mode;
          if (P.mode === 'point') {
            api.$('efield-n').value = String(P.n);
            P.q.forEach(([s, m], i) => { api.$(`efield-s${i + 1}`).value = String(s); api.$(`efield-q${i + 1}`).value = String(m); });
            P.pos.forEach(([x, y], i) => { state.charges[i].x = x; state.charges[i].y = y; });
          } else { api.$('efield-dv').value = '1000'; api.$('efield-d').value = '10'; }
          state.test.x = P.test[0]; state.test.y = P.test[1];
          state.preset = key;
          api.redraw();
        });
      }
      for (const id of ['efield-mode', 'efield-n', 'efield-s1', 'efield-s2', 'efield-s3', 'efield-q1', 'efield-q2', 'efield-q3', 'efield-dv', 'efield-d']) {
        api.$(id).addEventListener('input', () => { state.preset = null; });
      }
      const pos = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const hit = p => {
        if (!layout) return null;
        const t = layout.toPx(state.test.x, state.test.y);
        if (Math.hypot(p.x - t.x, p.y - t.y) < 20) return { kind: 'test' };
        if (api.$('efield-mode').value === 'point') {
          const n = Number(api.$('efield-n').value);
          for (let i = n - 1; i >= 0; i--) {
            const c = layout.toPx(state.charges[i].x, state.charges[i].y);
            if (Math.hypot(p.x - c.x, p.y - c.y) < 22) return { kind: 'charge', i };
          }
        }
        return null;
      };
      const moveTo = p => {
        const w = layout.toWorld(p.x, p.y);
        const target = state.drag.kind === 'test' ? state.test : state.charges[state.drag.i];
        target.x = Math.round(w.x * 10) / 10; target.y = Math.round(w.y * 10) / 10;
        clampToView(target);
        if (state.drag.kind === 'charge') state.preset = null;
      };
      cv.addEventListener('pointerdown', e => {
        if (!layout) return;
        const p = pos(e);
        const s = layout.scene;
        if (p.x < s.x || p.x > s.x + s.w || p.y < s.y || p.y > s.y + s.h) return;
        state.drag = hit(p) || { kind: 'test' };             // 點空白處：試探電荷移到該處
        cv.setPointerCapture(e.pointerId);
        moveTo(p);
        api.redraw();
      });
      cv.addEventListener('pointermove', e => {
        if (!layout) return;
        const p = pos(e);
        if (!state.drag) { cv.style.cursor = hit(p) ? 'grab' : 'crosshair'; return; }
        cv.style.cursor = 'grabbing';
        moveTo(p);
        api.redraw();
      });
      const end = e => { state.drag = null; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); api.redraw(); };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
    },

    playback() { return 1; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('efield-canvas'));
      api.clearCanvas(ctx, w, h);
      const L = layout = makeLayout(w, h);
      const mode = api.$('efield-mode').value;
      const nCh = Number(api.$('efield-n').value);

      // 介面
      document.querySelectorAll('#panel-efield .efield-pt').forEach(el => { el.hidden = mode !== 'point'; });
      document.querySelectorAll('#panel-efield .efield-pl').forEach(el => { el.hidden = mode !== 'plates'; });
      for (let i = 1; i <= 3; i++) {
        if (mode === 'point') api.$(`efield-c${i}`).hidden = i > nCh;
        const s = Number(api.$(`efield-s${i}`).value);
        api.setText(`efield-q${i}-out`, `${s > 0 ? '+' : '−'}${api.number(`efield-q${i}`).toFixed(1)} μC`);
      }
      api.$('efield-show-comp').closest('.check').hidden = mode !== 'point';
      const pp = plateParams(api);
      api.setText('efield-dv-out', `${pp.dv} V`);
      api.setText('efield-d-out', `${pp.d} cm`);
      const q0 = api.number('efield-q0') * 1e-9;
      api.setText('efield-q0-out', `+${(q0 * 1e9).toFixed(1)} nC`);
      for (const key of Object.keys(PRESETS)) {
        const on = key === state.preset;
        api.$(`efield-p-${key}`).classList.toggle('active', on);
        api.$(`efield-p-${key}`).setAttribute('aria-pressed', String(on));
      }

      for (const c of state.charges) clampToView(c);
      clampToView(state.test, 0.4);
      const ch = mode === 'point' ? readCharges(api) : [];
      if (mode === 'point') keepTestOff(ch);
      const S = buildCache(api, ch, mode, pp, L);
      const f = mode === 'point' ? fieldAt(ch, state.test.x, state.test.y) : plateField(pp, state.test.x);
      const Emag = Math.hypot(f.ex, f.ey);
      const Eref = mode === 'point' ? E_REF_PT : E_REF_PL;

      // ---------- badges ----------
      const angle = Math.atan2(f.ey, f.ex) * 180 / Math.PI;
      const dirTxt = Emag > 0 ? `方向：由 +x 軸逆時針 ${((angle + 360) % 360).toFixed(0)}°` : '沒有方向（E = 0）';
      if (mode === 'point') {
        api.$('efield-b1').innerHTML = `E = ${sci(Emag)} N/C<small>試探點的合電場；${dirTxt}</small>`;
        api.$('efield-b2').innerHTML = `V = ${sci(f.v)} V<small>V = Σ kQ<sub>i</sub>/r<sub>i</sub>（純量和，無限遠 V = 0）</small>`;
      } else {
        const inside = Math.abs(state.test.x) < pp.d / 2;
        api.$('efield-b1').innerHTML = `E = ${sci(Emag)} N/C<small>${inside ? `板間：E = ΔV/d = ${pp.dv} V ÷ ${(pp.d / 100).toFixed(2)} m，由正板指向負板` : '板外：理想平行板 E = 0'}</small>`;
        api.$('efield-b2').innerHTML = `V = ${sci(f.v)} V<small>取負板 V = 0；板間 V 隨距離線性改變</small>`;
      }
      api.$('efield-b3').innerHTML = `F = q₀E = ${sci(q0 * Emag)} N<small>q₀ = +${(q0 * 1e9).toFixed(1)} nC，正電荷受力與 E 同方向</small>`;
      if (mode === 'point') {
        const parts = ch.map(c => { const g = fieldAt([c], state.test.x, state.test.y); return `|E${SUBS[c.i]}| = ${sci(Math.hypot(g.ex, g.ey), 1)}`; });
        api.$('efield-b4').innerHTML = ch.length > 1
          ? `疊加：E = ${ch.map(c => `E${SUBS[c.i]}`).join(' + ')}（向量和）<small>${parts.join('、')} N/C；依平行四邊形法相加，不是大小相加</small>`
          : `E = kQ/r²，V = kQ/r<small>r = ${Math.hypot(state.test.x - ch[0].x, state.test.y - ch[0].y).toFixed(1)} cm；${parts[0]} N/C</small>`;
      } else {
        api.$('efield-b4').innerHTML = `均勻電場 E = ΔV/d<small>板間各處 E 相同；ΔV = Ed，電位沿 E 方向下降</small>`;
      }

      // ---------- 場景 ----------
      const sc = L.scene;
      ctx.save();
      ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(sc.x, sc.y, sc.w, sc.h, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(sc.x, sc.y, sc.w, sc.h, 8); ctx.clip();
      // 1 cm 格線
      for (let x = Math.ceil(L.view.x0); x <= L.view.x1; x++) {
        const p = L.toPx(x, 0);
        api.strokeSegment(ctx, { x: p.x, y: sc.y }, { x: p.x, y: sc.y + sc.h }, x % 5 === 0 ? '#e2e8f0' : '#eef2f6', 1);
      }
      for (let y = Math.ceil(L.view.y0); y <= L.view.y1; y++) {
        const p = L.toPx(0, y);
        api.strokeSegment(ctx, { x: sc.x, y: p.y }, { x: sc.x + sc.w, y: p.y }, y % 5 === 0 ? '#e2e8f0' : '#eef2f6', 1);
      }
      // 取樣線
      const ty = L.toPx(0, state.test.y).y;
      api.strokeSegment(ctx, { x: sc.x, y: ty }, { x: sc.x + sc.w, y: ty }, '#94a3b8', 1, [2, 5]);

      const showLines = api.$('efield-show-lines').checked, showEqui = api.$('efield-show-equi').checked;
      const avoid = [];                                     // 標籤要避開的點
      if (mode === 'point') {
        for (const c of ch) avoid.push(L.toPx(c.x, c.y));
        const t0 = L.toPx(state.test.x, state.test.y);
        const fe = fieldAt(ch, state.test.x, state.test.y), me = Math.hypot(fe.ex, fe.ey) || 1;
        const le = Math.min(ARROW_MAX, ARROW_PX * me / E_REF_PT) + 16;
        for (let k = 0; k <= 4; k++) avoid.push({ x: t0.x + fe.ex / me * le * k / 4, y: t0.y - fe.ey / me * le * k / 4 });
        if (showEqui) drawEquipotentials(api, ctx, L, S, avoid);
        if (showLines) drawFieldLines(ctx, L, S);
        drawCharges(api, ctx, L, ch);
      } else drawPlates(api, ctx, L, pp, showLines, showEqui);

      // 試探電荷與向量
      const tp = L.toPx(state.test.x, state.test.y);
      const scaleLen = (m, ref) => { const l = ARROW_PX * m / ref; return { l: Math.min(ARROW_MAX, l), cut: l > ARROW_MAX }; };
      if (mode === 'point' && api.$('efield-show-comp').checked && ch.length > 1) {
        for (const c of ch) {
          const g = fieldAt([c], state.test.x, state.test.y), m = Math.hypot(g.ex, g.ey);
          const { l } = scaleLen(m, Eref);
          const dx = g.ex / m * l, dy = -g.ey / m * l;
          ctx.save(); ctx.setLineDash([5, 4]);
          api.strokeSegment(ctx, tp, { x: tp.x + dx, y: tp.y + dy }, 'rgba(234,88,12,.75)', 2, [5, 4]);
          ctx.restore();
          arrowHead(ctx, tp.x + dx, tp.y + dy, dx, dy, 8, 'rgba(234,88,12,.75)');
          text(ctx, `E${SUBS[c.i]}`, tp.x + dx * 1.12 + 4, tp.y + dy * 1.12, '#c2410c', { size: 14, bold: true, halo: '#f8fafc', align: 'center' });
        }
      }
      let eTip = null;
      if (Emag > 0) {
        const { l, cut } = scaleLen(Emag, Eref);
        const ux = f.ex / Emag, uy = -f.ey / Emag;
        // F 與 E 同方向：F 畫在 E 旁邊（垂直偏移 7 px）以免重疊
        const fl = scaleLen(q0 * Emag, 1e-9 * Eref);   // F 比例：60 px ↔ 1 nC × E_REF
        const nx = -uy * 9, ny = ux * 9;
        vecArrow(api, ctx, tp.x, tp.y, ux * l, uy * l, C.E, 1.6);
        vecArrow(api, ctx, tp.x + nx, tp.y + ny, ux * fl.l, uy * fl.l, C.F, 1.2);
        eTip = { x: tp.x + ux * l, y: tp.y + uy * l };
        const lx = tp.x + ux * (l + 16), ly = tp.y + uy * (l + 16);
        text(ctx, cut ? 'E（截斷）' : 'E', lx - nx * 1.4, ly - ny * 1.4, C.E, { size: 15, bold: true, halo: '#ffffff', align: 'center' });
        const fx = tp.x + nx + ux * (fl.l + 14) + nx * 1.6, fy = tp.y + ny + uy * (fl.l + 14) + ny * 1.6;
        ctx.font = `700 15px ${FONT}`;
        text(ctx, fl.cut ? 'F（截斷）' : 'F', SIM_KIT.fitX(ctx, fl.cut ? 'F（截斷）' : 'F', fx, 'center', 16, ctx.canvas.clientWidth - 16), fy, C.F, { size: 15, bold: true, halo: '#ffffff', align: 'center' });
      }
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tp.x, tp.y, 9, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
      text(ctx, '+', tp.x, tp.y + 0.5, '#334155', { size: 15, bold: true, align: 'center' });
      text(ctx, 'q₀', tp.x - 12, tp.y - 14, '#334155', { size: 14, bold: true, align: 'right', halo: '#f8fafc' });
      if (Emag === 0) text(ctx, 'E = 0', tp.x + 14, tp.y - 14, C.E, { size: 14, bold: true, halo: '#f8fafc' });

      // 角落說明
      const tag = mode === 'point'
        ? (L.compact ? '拖曳電荷或 q₀；點空白處移動 q₀' : '拖曳電荷或試探電荷 q₀；點空白處可把 q₀ 移過去')
        : (L.compact ? '理想平行板：忽略邊緣效應，板外 E = 0' : '理想平行板：忽略邊緣效應；板間為均勻電場，板外 E = 0');
      api.drawSceneLabel(ctx, sc.x + 10, sc.y + 10, tag);
      // 比例尺與箭頭比例
      const sbx = sc.x + 16, sby = sc.y + sc.h - 18;
      api.strokeSegment(ctx, { x: sbx, y: sby }, { x: sbx + 5 * L.s, y: sby }, '#334155', 2);
      api.strokeSegment(ctx, { x: sbx, y: sby - 5 }, { x: sbx, y: sby + 5 }, '#334155', 2);
      api.strokeSegment(ctx, { x: sbx + 5 * L.s, y: sby - 5 }, { x: sbx + 5 * L.s, y: sby + 5 }, '#334155', 2);
      text(ctx, '5 cm', sbx + 2.5 * L.s, sby - 12, '#334155', { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
      const noteX = sbx + 5 * L.s + 16;
      const scaleTxt = `箭頭比例：${ARROW_PX} px ↔ E = ${sci(Eref, 0)} N/C`;
      if (L.compact) {
        text(ctx, `${ARROW_PX} px ↔ ${sci(Eref, 0)} N/C`, noteX, sby - 8, '#64748b', { size: 13, halo: '#f8fafc' });
        text(ctx, mode === 'point' ? '每 μC 6 條；ΔV = 100 kV' : '電力線密度 ∝ E', noteX, sby + 9, '#64748b', { size: 13, halo: '#f8fafc' });
      } else {
        const t2 = mode === 'point' ? '；電力線每 μC 6 條；等位線間隔 ΔV = 100 kV；k = 8.99 × 10⁹ N·m²/C²' : '；電力線密度 ∝ E；取負板 V = 0';
        text(ctx, scaleTxt + t2, noteX, sby, '#64748b', { size: 13, halo: '#f8fafc' });
      }
      ctx.restore();

      drawGraphs(api, ctx, L, mode, ch, pp, f);
    }
  };

  // ---------- 等位線 ----------
  function drawEquipotentials(api, ctx, L, S, avoid) {
    ctx.save();
    ctx.strokeStyle = 'rgba(124,58,237,.8)'; ctx.lineWidth = 1.3; ctx.setLineDash([6, 5]);
    for (const c of S.contours) {
      ctx.globalAlpha = c.n === 0 ? 1 : 0.85;
      ctx.lineWidth = c.n === 0 ? 1.8 : 1.3;
      ctx.beginPath();
      c.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();
    // 每個電位值標一次：放在最長那段等位線上，最靠右上方的位置，且避開其他標籤與電荷
    const byLevel = new Map();
    for (const c of S.contours) { const prev = byLevel.get(c.n); if (!prev || c.pts.length > prev.pts.length) byLevel.set(c.n, c); }
    const placed = [];
    const sc = L.scene;
    const show = L.compact ? [0, 1, 2, 4] : [0, 1, 2, 3, 5];   // 只標部分電位值，避免擁擠
    const levels = [...byLevel.keys()].filter(n => show.includes(Math.abs(n))).sort((a, b) => Math.abs(a) - Math.abs(b));
    for (const n of levels) {
      const c = byLevel.get(n);
      const str = kV(n * VSTEP);
      ctx.font = `700 13px ${FONT}`;
      const tw = ctx.measureText(str).width + 8;
      let best = null, bestScore = -Infinity;
      for (const p of c.pts) {
        if (p.x < sc.x + tw / 2 + 6 || p.x > sc.x + sc.w - tw / 2 - 6 || p.y < sc.y + 44 || p.y > sc.y + sc.h - 40) continue;
        if (avoid.some(a => Math.hypot(a.x - p.x, a.y - p.y) < 34)) continue;
        if (placed.some(r => Math.abs(r.x - p.x) < (r.w + tw) / 2 + 8 && Math.abs(r.y - p.y) < 22)) continue;
        const score = (p.x - L.cx) * 0.5 - (p.y - L.cy) * 0.86;
        if (score > bestScore) { bestScore = score; best = p; }
      }
      if (!best) continue;
      placed.push({ x: best.x, y: best.y, w: tw });
      ctx.save();
      ctx.fillStyle = 'rgba(248,250,252,.92)';
      ctx.fillRect(best.x - tw / 2, best.y - 8, tw, 16);
      ctx.restore();
      text(ctx, str, best.x, best.y, C.V, { size: 13, bold: true, align: 'center' });
    }
  }

  // ---------- 電力線 ----------
  function drawFieldLines(ctx, L, S) {
    ctx.save();
    ctx.strokeStyle = 'rgba(234,88,12,.72)'; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
    for (const line of S.lines) {
      ctx.beginPath();
      line.forEach(([x, y], k) => { const p = L.toPx(x, y); if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
      ctx.stroke();
    }
    ctx.restore();
    // 箭頭：沿線每 170 px 一個，第一個在 70 px 處
    for (const line of S.lines) {
      const px = line.map(([x, y]) => L.toPx(x, y));
      let acc = 0, next = 70;
      const total = px.reduce((s, p, k) => (k ? s + Math.hypot(p.x - px[k - 1].x, p.y - px[k - 1].y) : 0), 0);
      for (let k = 1; k < px.length; k++) {
        const d = Math.hypot(px[k].x - px[k - 1].x, px[k].y - px[k - 1].y);
        acc += d;
        if (acc >= next && total - acc > 24) {
          arrowHead(ctx, px[k].x, px[k].y, px[k].x - px[k - 1].x, px[k].y - px[k - 1].y, 6.5, C.E);
          next += 170;
        }
      }
    }
  }

  function drawCharges(api, ctx, L, ch) {
    for (const c of ch) {
      const p = L.toPx(c.x, c.y);
      const r = 10 + 2.2 * Math.abs(c.q) * 1e6;
      ctx.save();
      const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.2, p.x, p.y, r);
      g.addColorStop(0, c.q > 0 ? '#f87171' : '#60a5fa'); g.addColorStop(1, c.q > 0 ? C.pos : C.neg);
      ctx.fillStyle = g; ctx.strokeStyle = 'rgba(15,23,42,.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
      text(ctx, c.q > 0 ? '+' : '−', p.x, p.y + 1, '#ffffff', { size: 20, bold: true, align: 'center' });
      const lbl = `Q${SUBS[c.i]} = ${c.q > 0 ? '+' : '−'}${Math.abs(c.q * 1e6).toFixed(1)} μC`;
      text(ctx, lbl, p.x, p.y + r + 12, c.q > 0 ? '#b91c1c' : '#1d4ed8', { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
    }
  }

  // ---------- 平行板 ----------
  function drawPlates(api, ctx, L, pp, showLines, showEqui) {
    const h = pp.d / 2, sc = L.scene;
    const top = L.toWorld(0, sc.y + 66).y, bot = L.toWorld(0, sc.y + sc.h - 70).y;   // 上方留給標籤，下方留給比例尺
    const A = L.toPx(-h, top), B = L.toPx(h, bot);
    const n = Math.max(2, Math.min(36, Math.round(pp.E / 800)));    // 電力線條數 ∝ E
    const ys = Array.from({ length: n }, (_, k) => top - (top - bot) * (k + 0.5) / n);
    if (showEqui) {
      const step = niceStep(pp.dv / 6);
      for (let v = step; v < pp.dv - 1e-9; v += step) {
        const x = h - v / pp.dv * pp.d;                     // V = ΔV(h − x)/d
        const p = L.toPx(x, 0);
        api.strokeSegment(ctx, { x: p.x, y: A.y - 6 }, { x: p.x, y: B.y }, 'rgba(124,58,237,.8)', 1.4, [6, 5]);
        if (L.compact && Math.round(v / step) % 2) continue;
        text(ctx, kV(v), p.x, A.y - 16, C.V, { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
      }
    }
    if (showLines) {
      for (const y of ys) {
        const a = L.toPx(-h, y), b = L.toPx(h, y);
        api.strokeSegment(ctx, { x: a.x + 7, y: a.y }, { x: b.x - 7, y: b.y }, 'rgba(234,88,12,.75)', 1.5);
        arrowHead(ctx, (a.x + b.x) / 2, a.y, 1, 0, 6.5, C.E);
      }
    }
    // 板
    for (const [x, sgn] of [[-h, 1], [h, -1]]) {
      const p = L.toPx(x, 0);
      ctx.fillStyle = sgn > 0 ? C.pos : C.neg;
      ctx.fillRect(p.x - 5, A.y, 10, B.y - A.y);
      for (const y of ys) { const q = L.toPx(x, y); text(ctx, sgn > 0 ? '+' : '−', p.x - sgn * 14, q.y, sgn > 0 ? '#b91c1c' : '#1d4ed8', { size: 15, bold: true, align: 'center' }); }
      // 板外標籤（板外 E = 0）
      const col = sgn > 0 ? '#b91c1c' : '#1d4ed8', al = sgn > 0 ? 'right' : 'left', lx = p.x - sgn * 28;
      const room = sgn > 0 ? lx - sc.x : sc.x + sc.w - lx;
      const ly = L.toPx(0, (top + bot) / 2).y;
      if (room > 80) {
        text(ctx, sgn > 0 ? '正板' : '負板', lx, ly - 30, col, { size: 14, bold: true, align: al, halo: '#f8fafc' });
        text(ctx, sgn > 0 ? `V = ${pp.dv} V` : 'V = 0', lx, ly - 11, col, { size: 14, bold: true, align: al, halo: '#f8fafc' });
        text(ctx, '板外 E = 0', lx, ly + 12, '#64748b', { size: 13, align: al, halo: '#f8fafc' });
      } else text(ctx, sgn > 0 ? `+${pp.dv} V` : '0 V', p.x - sgn * 8, B.y + 16, col, { size: 13, bold: true, align: sgn > 0 ? 'right' : 'left', halo: '#f8fafc' });
    }
    // 板距標示（板下方）
    const dy = B.y + 16;
    const a = L.toPx(-h, 0).x, b = L.toPx(h, 0).x;
    api.drawArrow(ctx, (a + b) / 2, dy, a + 2, dy, '#475569', 0.8);
    api.drawArrow(ctx, (a + b) / 2, dy, b - 2, dy, '#475569', 0.8);
    text(ctx, `d = ${pp.d} cm`, (a + b) / 2, dy - 1, '#334155', { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
  }
  function niceStep(x) {
    const e = 10 ** Math.floor(Math.log10(x)), m = x / e;
    return (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * e;
  }

  // ---------- V–x、E_x–x 圖 ----------
  function drawGraphs(api, ctx, L, mode, ch, pp, f) {
    const g = L.graphs, gap = 10, gh = (g.h - gap) / 2;
    const xs = [], vs = [], es = [];
    const N = 320;
    for (let k = 0; k <= N; k++) {
      const x = L.view.x0 + (L.view.x1 - L.view.x0) * k / N;
      const q = mode === 'point' ? fieldAt(ch, x, state.test.y, 0.3) : plateField(pp, x);
      xs.push(x); vs.push(q.v); es.push(q.ex);
    }
    let vr, er;
    if (mode === 'point') { vr = [-6.5 * VSTEP, 6.5 * VSTEP]; er = [-3 * E_REF_PT, 3 * E_REF_PT]; }
    else { vr = [-0.15 * pp.dv, 1.2 * pp.dv]; er = [-0.25 * pp.E, 1.35 * pp.E]; }
    const vTicks = mode === 'point' ? [-500e3, -250e3, 0, 250e3, 500e3] : [0, pp.dv / 2, pp.dv];
    const eTicks = mode === 'point' ? [-1e7, 0, 1e7] : [0, pp.E];
    plot(api, ctx, { x: g.x, y: g.y, w: g.w, h: gh }, 'V（' + (mode === 'point' ? 'kV' : 'V') + '）對 x：沿虛線取樣', xs, vs, vr, vTicks, v => (mode === 'point' ? `${minus(String(v / 1000))}` : v.toFixed(0)), C.V, state.test.x, f.v, L, 'V');
    plot(api, ctx, { x: g.x, y: g.y + gh + gap, w: g.w, h: gh }, 'Eₓ（N/C）對 x：Eₓ = −ΔV/Δx', xs, es, er, eTicks, v => sci(v, 1), C.E, state.test.x, f.ex, L, 'N/C');
  }
  function plot(api, ctx, box, title, xs, ys, yr, ticks, fmt, color, mx, my, L, unit) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    text(ctx, title, box.x + 10, box.y + 14, C.axis, { size: 13, bold: true });
    const left = box.x + 70, right = box.x + box.w - 12, top = box.y + 30, bottom = box.y + box.h - 24;
    const X0 = xs[0], X1 = xs[xs.length - 1];
    const toX = x => left + (x - X0) / (X1 - X0) * (right - left);
    const toY = v => bottom - (v - yr[0]) / (yr[1] - yr[0]) * (bottom - top);
    for (const t of ticks) {
      const y = toY(t);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, t === 0 ? '#94a3b8' : '#e2e8f0', 1);
      text(ctx, t === 0 ? '0' : fmt(t), left - 5, y, C.axis, { size: 12, align: 'right' });
    }
    const step = (X1 - X0) > 24 ? 10 : 5;
    for (let x = Math.ceil(X0 / step) * step; x <= X1 - 1; x += step) {
      const px = toX(x);
      api.strokeSegment(ctx, { x: px, y: top }, { x: px, y: bottom }, '#eef2f6', 1);
      text(ctx, String(x).replace('-', '−'), px, bottom + 11, C.axis, { size: 12, align: 'center' });
    }
    text(ctx, 'x（cm）', left - 5, bottom + 11, C.axis, { size: 12, align: 'right' });
    ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.lineJoin = 'round';
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k < xs.length; k++) {
      const v = Math.max(yr[0] - 0.2 * (yr[1] - yr[0]), Math.min(yr[1] + 0.2 * (yr[1] - yr[0]), ys[k]));
      const px = toX(xs[k]), py = toY(v);
      // 跨過電荷（數值跳很大）時斷開
      if (pen && Math.abs(ys[k] - ys[k - 1]) > 1.2 * (yr[1] - yr[0]) && Math.sign(ys[k]) !== Math.sign(ys[k - 1])) { ctx.stroke(); ctx.beginPath(); pen = false; }
      if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
    }
    ctx.stroke();
    const px = toX(mx), py = toY(Math.max(yr[0], Math.min(yr[1], my)));
    api.strokeSegment(ctx, { x: px, y: top }, { x: px, y: bottom }, '#64748b', 1, [3, 3]);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(px, py, 5, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
