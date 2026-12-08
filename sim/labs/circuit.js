// 串並聯電路：電池（電動勢 ε、內電阻 r）＋ 三個燈泡 L₁–L₃（電阻 R₁–R₃，視為定值的歐姆元件）。
// 接法：全串聯、全並聯、R₁ 串聯 (R₂∥R₃)。每個燈泡串一個開關；打開 = 該燈斷路（燒斷）。
// 解法：外電路等效電阻 R → I = ε/(R + r)，端電壓 V = ε − Ir，再依串聯（電流相同）／並聯（電壓相同）分配。
// 斷路元件：電流為 0；它兩端的電壓由克希何夫電壓定律決定（例如串聯中唯一斷開的燈兩端電壓 = ε）。
// 亮度 ∝ 功率 P = I²R。動畫中的電流粒子速度 ∝ 該段導線的電流（示意，非真實漂移速率）。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'circuit';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI;
  const C = { I: '#ea580c', V: '#7c3aed', P: '#ca8a04', ink: '#1f2933', wire: '#334155', axis: '#475569', red: '#be123c', bg: '#f8fafc' };
  const P_FULL = 5;              // 5 W 以上顯示為全亮
  const DOT_SPEED = 60;          // px/s 每安培（示意）
  const DOT_MAX = 320, DOT_GAP = 26;
  const SUBS = ['₁', '₂', '₃'];
  const TOPO = { series: '全串聯', parallel: '全並聯', mixed: 'R₁ 串聯 (R₂∥R₃)' };

  const anim = { last: null, phase: new Map() };
  let geom = null;               // 上一次繪圖的元件位置（給點擊用）
  let preset = 'parallel';

  // ---------- 小工具 ----------
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  const fmt = (v, d = 2) => (Math.abs(v) < 1e-12 ? '0' : v.toFixed(d));
  const fmtA = v => `${fmt(v, Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 1 ? 2 : 3)} A`;
  const fmtV = v => `${fmt(v, 2)} V`;
  const fmtW = v => `${fmt(v, Math.abs(v) >= 10 ? 1 : 2)} W`;
  function nice(x) {
    const e = 10 ** Math.floor(Math.log10(x)), m = x / e;
    return (m <= 1 ? 1 : m <= 1.5 ? 1.5 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e;
  }
  const par = rs => { const g = rs.reduce((s, r) => s + (isFinite(r) ? 1 / r : 0), 0); return g > 0 ? 1 / g : Infinity; };

  // ---------- 物理 ----------
  function solve(p) {
    const R = p.R.map((r, i) => (p.on[i] ? r : Infinity));
    let Rext, desc;
    if (p.topo === 'series') { Rext = R[0] + R[1] + R[2]; desc = 'R = R₁ + R₂ + R₃'; }
    else if (p.topo === 'parallel') { Rext = par(R); desc = '1/R = 1/R₁ + 1/R₂ + 1/R₃'; }
    else { Rext = R[0] + par([R[1], R[2]]); desc = 'R = R₁ + R₂R₃/(R₂ + R₃)'; }
    const closed = isFinite(Rext);
    const I = closed ? p.emf / (Rext + p.r) : 0;
    const Vt = p.emf - I * p.r;
    const Ib = [0, 0, 0], Vb = [0, 0, 0];
    if (p.topo === 'series') {
      for (let i = 0; i < 3; i++) Ib[i] = I;
      const open = [0, 1, 2].filter(i => !p.on[i]);
      for (let i = 0; i < 3; i++) Vb[i] = p.on[i] ? I * p.R[i] : (open.length === 1 ? p.emf : NaN);
    } else if (p.topo === 'parallel') {
      for (let i = 0; i < 3; i++) { Vb[i] = Vt; Ib[i] = p.on[i] ? Vt / p.R[i] : 0; }
    } else {
      const Rp = par([R[1], R[2]]);
      Ib[0] = I;
      if (closed) { Vb[0] = I * p.R[0]; const Vp = I * Rp; Vb[1] = Vb[2] = Vp; Ib[1] = p.on[1] ? Vp / p.R[1] : 0; Ib[2] = p.on[2] ? Vp / p.R[2] : 0; }
      else if (!p.on[0] && isFinite(Rp)) { Vb[0] = p.emf; Vb[1] = Vb[2] = 0; }
      else if (p.on[0] && !isFinite(Rp)) { Vb[0] = 0; Vb[1] = Vb[2] = p.emf; }
      else { Vb[0] = Vb[1] = Vb[2] = NaN; }
    }
    const Pb = Ib.map((i, k) => (p.on[k] ? i * i * p.R[k] : 0));
    return { Rext, desc, closed, I, Vt, Ib, Vb, Pb };
  }

  function readParams(api) {
    return {
      topo: api.$('circuit-topo').value,
      emf: api.number('circuit-emf'), r: api.number('circuit-r'),
      R: [1, 2, 3].map(i => api.number(`circuit-r${i}`)),
      on: [1, 2, 3].map(i => api.$(`circuit-on${i}`).checked)
    };
  }

  // ---------- 幾何 ----------
  function buildGeom(box, topo, compact) {
    const xL = box.x + (compact ? 78 : 130), xR = box.x + box.w - (compact ? 34 : 60);
    const yT = box.y + (compact ? 84 : 134), yB = box.y + box.h - (compact ? 70 : 78);
    const span = xR - xL, ym = (yT + yB) / 2;
    const bulbs = [], edges = [];
    const P = (x, y) => ({ x, y });
    // 左側：安培計、電池（含內電阻）
    const amm = P(xL, yT + (yB - yT) * 0.2);
    const cell = P(xL, yT + (yB - yT) * 0.52);
    const rRes = P(xL, cell.y + 48);
    if (topo === 'series') {
      const xs = [0.3, 0.58, 0.86].map(f => xL + span * f);
      xs.forEach((x, i) => bulbs.push({ i, c: P(x, yT), dir: 'h' }));
      edges.push({ id: 's', key: 'I', pts: [P(xL, yB), P(xL, yT), P(xR, yT), P(xR, yB), P(xL, yB)] });
    } else if (topo === 'parallel') {
      const bx = compact ? [xL + span * 0.5, xL + span * 0.75, xR] : [xL + span * 0.4, xL + span * 0.7, xR];
      bx.forEach((x, i) => bulbs.push({ i, c: P(x, ym - 14), dir: 'v' }));
      edges.push({ id: 'pm', key: 'I', pts: [P(bx[0], yB), P(xL, yB), P(xL, yT), P(bx[0], yT)] });
      edges.push({ id: 'pt1', key: 'I23', pts: [P(bx[0], yT), P(bx[1], yT)] });
      edges.push({ id: 'pt2', key: 'I3', pts: [P(bx[1], yT), P(bx[2], yT)] });
      bx.forEach((x, i) => edges.push({ id: `pb${i}`, key: `I${i + 1}`, pts: [P(x, yT), P(x, yB)] }));
      edges.push({ id: 'pd2', key: 'I3', pts: [P(bx[2], yB), P(bx[1], yB)] });
      edges.push({ id: 'pd1', key: 'I23', pts: [P(bx[1], yB), P(bx[0], yB)] });
    } else {
      const x1 = xL + span * (compact ? 0.45 : 0.34), xb = xL + span * (compact ? 0.72 : 0.68);
      bulbs.push({ i: 0, c: P(x1, yT), dir: 'h' });
      bulbs.push({ i: 1, c: P(xb, ym - 14), dir: 'v' });
      bulbs.push({ i: 2, c: P(xR, ym - 14), dir: 'v' });
      edges.push({ id: 'mm', key: 'I', pts: [P(xb, yB), P(xL, yB), P(xL, yT), P(xb, yT)] });
      edges.push({ id: 'mt', key: 'I3', pts: [P(xb, yT), P(xR, yT)] });
      edges.push({ id: 'mb2', key: 'I2', pts: [P(xb, yT), P(xb, yB)] });
      edges.push({ id: 'mb3', key: 'I3', pts: [P(xR, yT), P(xR, yB)] });
      edges.push({ id: 'md', key: 'I3', pts: [P(xR, yB), P(xb, yB)] });
    }
    // 開關：在燈泡的下游（水平：右側；垂直：下方）
    for (const b of bulbs) b.sw = b.dir === 'h' ? P(b.c.x + 46, b.c.y) : P(b.c.x, b.c.y + 52);
    return { xL, xR, yT, yB, ym, span, amm, cell, rRes, bulbs, edges, compact };
  }

  // 粒子在這些區域內不畫（元件內部）
  function masked(g, x, y, hasR) {
    for (const b of g.bulbs) {
      if (Math.hypot(x - b.c.x, y - b.c.y) < 21) return true;
      if (Math.abs(x - b.sw.x) < 17 && Math.abs(y - b.sw.y) < 17) return true;
    }
    if (Math.hypot(x - g.amm.x, y - g.amm.y) < 17) return true;
    if (Math.abs(x - g.cell.x) < 30 && Math.abs(y - g.cell.y) < 9) return true;
    if (hasR && Math.abs(x - g.rRes.x) < 12 && Math.abs(y - g.rRes.y) < 18) return true;
    return false;
  }

  function polyLen(pts) { let s = 0; for (let k = 1; k < pts.length; k++) s += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y); return s; }
  function pointAt(pts, s) {
    for (let k = 1; k < pts.length; k++) {
      const d = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
      if (s <= d) { const t = s / d; return { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * t, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * t }; }
      s -= d;
    }
    return pts[pts.length - 1];
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>串並聯電路</h2>
  <p class="module-copy">串聯時各燈電流相同、電壓相加；並聯時各支路電壓相同、電流相加。電池有內電阻 <span data-latex="r"></span> 時，<span data-latex="I=\dfrac{\varepsilon}{R+r}"></span>，端電壓 <span data-latex="V=\varepsilon-Ir"></span>。按燈泡或開關可以讓那一盞燈斷路（燒斷），比較串聯和並聯的差別。</p></div>
  <div class="legend"><span class="orange"><i class="dot"></i>傳統電流</span><span class="purple"><i class="dot"></i>電子流／電壓</span><span class="yellow"><i class="dot"></i>功率（亮度）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="circuit-b1">R<small>…</small></div>
  <div class="badge" id="circuit-b2">I<small>…</small></div>
  <div class="badge" id="circuit-b3">V<small>…</small></div>
  <div class="badge" id="circuit-b4">克希何夫<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="circuit-canvas" role="img" aria-label="電池、安培計、伏特計與三個燈泡組成的電路圖，橘色粒子代表傳統電流，燈泡亮度代表功率；右側為各燈的電流、電壓、功率長條圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="circuit-topo">接法</label>
    <select id="circuit-topo"><option value="series">全串聯</option><option value="parallel" selected>全並聯</option><option value="mixed">R₁ 串聯 (R₂∥R₃)</option></select></div>
  <div class="control"><label for="circuit-emf">電動勢 ε：<span id="circuit-emf-out">6.0 V</span></label>
    <input id="circuit-emf" type="range" min="1.5" max="12" step="0.5" value="6"></div>
  <div class="control"><label for="circuit-r">內電阻 r：<span id="circuit-r-out">0 Ω</span></label>
    <input id="circuit-r" type="range" min="0" max="5" step="0.5" value="0"></div>
  <div class="control"><label for="circuit-speed">播放速度：<span id="circuit-speed-out">1.00x</span></label>
    <input id="circuit-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
  <div class="control"><label for="circuit-r1">R₁（L₁）：<span id="circuit-r1-out">10 Ω</span></label>
    <input id="circuit-r1" type="range" min="2" max="30" step="1" value="10"></div>
  <div class="control"><label for="circuit-r2">R₂（L₂）：<span id="circuit-r2-out">10 Ω</span></label>
    <input id="circuit-r2" type="range" min="2" max="30" step="1" value="10"></div>
  <div class="control"><label for="circuit-r3">R₃（L₃）：<span id="circuit-r3-out">10 Ω</span></label>
    <input id="circuit-r3" type="range" min="2" max="30" step="1" value="10"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="circuit-p-series">串聯</button>
  <button type="button" class="preset" id="circuit-p-parallel">並聯</button>
  <button type="button" class="preset" id="circuit-p-mixed">混聯</button>
  <button type="button" class="preset" id="circuit-p-burn">一燈燒斷（L₂）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="circuit-on1" checked>L₁ 接通</label>
  <label class="check"><input type="checkbox" id="circuit-on2" checked>L₂ 接通</label>
  <label class="check"><input type="checkbox" id="circuit-on3" checked>L₃ 接通</label>
  <label class="check"><input type="checkbox" id="circuit-conv" checked>顯示傳統電流（橘）</label>
  <label class="check"><input type="checkbox" id="circuit-elec">顯示電子流（紫，方向相反）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>三盞相同的燈（各 10 Ω）接 6 V。「串聯」：每盞燈分到 2 V、電流 0.2 A、功率 0.4 W，很暗；「並聯」：每盞燈都是 6 V、0.6 A、3.6 W，亮度是串聯的 9 倍，但總電流變 3 倍、電池消耗也更快。看橘色粒子：並聯時幹線的電流在分支點分成三路，在匯合點再合起來（克希何夫電流定律）。</p>
  <p><strong>一燈燒斷：</strong>串聯時整個電路斷掉，全部熄滅，而且燒斷那盞燈兩端的電壓變成 ε（用伏特計找故障燈的方法）；並聯時其他燈不受影響（r = 0 時亮度完全不變）。把內電阻 r 調大再試：燒斷一盞後總電流變小、端電壓 V = ε − Ir 升高，其他燈反而變亮一點。「混聯」中燒斷 L₂，L₃ 變亮、L₁ 變暗。</p>
  <p><strong>簡化：</strong>燈泡電阻視為定值（真實燈絲的電阻會隨溫度上升）；導線與安培計電阻為 0，伏特計電阻無限大。粒子速度只表示電流大小（示意），真實電子的漂移速率很慢；亮度依 P = I²R 顯示，5 W 以上為全亮。</p>
</section>
<style>#circuit-canvas{height:min(70vh,600px);min-height:520px;touch-action:manipulation}
@media (max-width:760px){#circuit-canvas{height:900px;min-height:860px}}</style>`,

    init(api) {
      const set = (topo, on) => {
        api.$('circuit-topo').value = topo;
        on.forEach((v, i) => { api.$(`circuit-on${i + 1}`).checked = v; });
      };
      const defaults = () => {
        api.$('circuit-emf').value = '6'; api.$('circuit-r').value = '0';
        for (let i = 1; i <= 3; i++) api.$(`circuit-r${i}`).value = '10';
      };
      api.$('circuit-p-series').addEventListener('click', () => { defaults(); set('series', [true, true, true]); preset = 'series'; api.redraw(); });
      api.$('circuit-p-parallel').addEventListener('click', () => { defaults(); set('parallel', [true, true, true]); preset = 'parallel'; api.redraw(); });
      api.$('circuit-p-mixed').addEventListener('click', () => { defaults(); set('mixed', [true, true, true]); preset = 'mixed'; api.redraw(); });
      // 一燈燒斷：保留目前的接法，只把 L₂ 斷開
      api.$('circuit-p-burn').addEventListener('click', () => { set(api.$('circuit-topo').value, [true, false, true]); preset = 'burn'; api.redraw(); });
      for (const id of ['circuit-topo', 'circuit-emf', 'circuit-r', 'circuit-r1', 'circuit-r2', 'circuit-r3', 'circuit-on1', 'circuit-on2', 'circuit-on3']) {
        api.$(id).addEventListener('input', () => { preset = null; });
      }
      // 點燈泡或開關：切換該燈
      const cv = api.$('circuit-canvas');
      cv.addEventListener('pointerdown', e => {
        if (!geom) return;
        const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        for (const b of geom.bulbs) {
          if (Math.hypot(x - b.c.x, y - b.c.y) < 26 || Math.hypot(x - b.sw.x, y - b.sw.y) < 24) {
            const box = api.$(`circuit-on${b.i + 1}`);
            box.checked = !box.checked;
            preset = null;
            api.redraw();
            return;
          }
        }
      });
      cv.addEventListener('pointermove', e => {
        if (!geom) return;
        const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        cv.style.cursor = geom.bulbs.some(b => Math.hypot(x - b.c.x, y - b.c.y) < 26 || Math.hypot(x - b.sw.x, y - b.sw.y) < 24) ? 'pointer' : 'default';
      });
    },

    playback(api) { return api.number('circuit-speed'); },
    reset() { anim.last = null; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('circuit-canvas'));
      api.clearCanvas(ctx, w, h);
      const p = readParams(api);
      const S = solve(p);
      // 與「三燈全亮」比較，給斷路時的說明
      const ref = solve({ ...p, on: [true, true, true] });

      // 介面
      api.setText('circuit-emf-out', `${p.emf.toFixed(1)} V`);
      api.setText('circuit-r-out', `${p.r === 0 ? '0' : p.r.toFixed(1)} Ω${p.r === 0 ? '（理想電池）' : ''}`);
      api.setText('circuit-speed-out', `${api.number('circuit-speed').toFixed(2)}x`);
      p.R.forEach((r, i) => api.setText(`circuit-r${i + 1}-out`, `${r} Ω${p.on[i] ? '' : '（斷路）'}`));
      for (const k of ['series', 'parallel', 'mixed', 'burn']) {
        api.$(`circuit-p-${k}`).classList.toggle('active', k === preset);
        api.$(`circuit-p-${k}`).setAttribute('aria-pressed', String(k === preset));
      }

      // badges
      const Rtxt = S.closed ? `${S.Rext.toFixed(2)} Ω` : '∞（斷路）';
      api.$('circuit-b1').innerHTML = `外電路等效電阻 R = ${Rtxt}<small>${TOPO[p.topo]}：${S.desc}${p.on.every(Boolean) ? '' : '（斷路的燈不計）'}</small>`;
      api.$('circuit-b2').innerHTML = `總電流 I = ${fmtA(S.I)}<small>I = ε/(R + r) = ${p.emf.toFixed(1)} ÷ (${S.closed ? S.Rext.toFixed(2) : '∞'} + ${p.r.toFixed(1)})</small>`;
      api.$('circuit-b3').innerHTML = `端電壓 V = ${fmtV(S.Vt)}<small>V = ε − Ir；內電阻上的電壓 Ir = ${fmtV(S.I * p.r)}</small>`;
      const V = i => (Number.isNaN(S.Vb[i]) ? '?' : S.Vb[i].toFixed(2));
      let loop, junc;
      if (p.topo === 'series') {
        loop = `ε = Ir + V₁ + V₂ + V₃：${p.emf.toFixed(2)} = ${(S.I * p.r).toFixed(2)} + ${V(0)} + ${V(1)} + ${V(2)}`;
        junc = '串聯沒有分支點：各處電流相同';
      } else if (p.topo === 'parallel') {
        loop = `每條迴路 ε = Ir + Vᵢ：${p.emf.toFixed(2)} = ${(S.I * p.r).toFixed(2)} + ${S.Vt.toFixed(2)}`;
        junc = `節點：I = I₁ + I₂ + I₃，${S.I.toFixed(3)} = ${S.Ib.map(v => v.toFixed(3)).join(' + ')}`;
      } else {
        loop = `ε = Ir + V₁ + V₂：${p.emf.toFixed(2)} = ${(S.I * p.r).toFixed(2)} + ${V(0)} + ${V(1)}`;
        junc = `節點：I₁ = I₂ + I₃，${S.Ib[0].toFixed(3)} = ${S.Ib[1].toFixed(3)} + ${S.Ib[2].toFixed(3)}`;
      }
      api.$('circuit-b4').innerHTML = `克希何夫定律<small>迴路：${loop} V<br>${junc}${p.topo === 'series' ? '' : ' A'}</small>`;

      // 版面
      const compact = w < 680, pad = 12;
      let box, side;
      if (compact) {
        const ch = Math.round(h * 0.55);
        box = { x: pad, y: pad, w: w - 2 * pad, h: ch };
        side = { x: pad, y: ch + 2 * pad, w: w - 2 * pad, h: h - ch - 3 * pad };
      } else {
        const sw = Math.round(Math.min(360, w * 0.3));
        box = { x: pad, y: pad, w: w - sw - 3 * pad, h: h - 2 * pad };
        side = { x: box.x + box.w + pad, y: pad, w: sw, h: h - 2 * pad };
      }
      const g = geom = buildGeom(box, p.topo, compact);

      // 動畫相位
      const t = api.time;
      let dt = anim.last === null ? 0 : t - anim.last;
      if (dt < 0 || dt > 0.25) dt = dt < 0 ? 0 : 0.25;
      anim.last = t;
      const cur = { I: S.I, I1: S.Ib[0], I2: S.Ib[1], I3: S.Ib[2], I23: S.Ib[1] + S.Ib[2] };
      for (const e of g.edges) {
        const v = Math.min(DOT_MAX, DOT_SPEED * cur[e.key]);
        anim.phase.set(e.id, ((anim.phase.get(e.id) || 0) + v * dt) % (DOT_GAP * 1000));
      }

      drawCircuit(api, ctx, box, g, p, S, ref, cur);
      drawBars(api, ctx, side, p, S, compact);
    }
  };

  // ---------- 電路圖 ----------
  function drawCircuit(api, ctx, box, g, p, S, ref, cur) {
    ctx.save();
    ctx.fillStyle = C.bg; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const compact = g.compact;
    // 導線
    ctx.strokeStyle = C.wire; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const e of g.edges) {
      ctx.beginPath(); e.pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
    }
    // 節點
    if (p.topo !== 'series') {
      const nodes = [];
      for (const e of g.edges) if (e.id.startsWith('pb') || e.id === 'mb2') nodes.push(e.pts[0], e.pts[1]);
      nodes.forEach(q => { if (Math.abs(q.x - g.xR) > 1) { ctx.fillStyle = C.wire; ctx.beginPath(); ctx.arc(q.x, q.y, 4.5, 0, TAU); ctx.fill(); } });
    }

    // 電池（長線 = 正極在上）＋ 內電阻
    const hasR = p.r > 0;
    {
      const c = g.cell;
      ctx.fillStyle = C.bg; ctx.fillRect(c.x - 30, c.y - 8, 60, 16);
      ctx.strokeStyle = C.ink; ctx.lineCap = 'butt';
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(c.x - 26, c.y - 6); ctx.lineTo(c.x + 26, c.y - 6); ctx.stroke();
      ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(c.x - 13, c.y + 6); ctx.lineTo(c.x + 13, c.y + 6); ctx.stroke();
      text(ctx, '+', c.x + 30, c.y - 14, C.red, { size: 16, bold: true });
      text(ctx, '−', c.x + 30, c.y + 14, '#1d4ed8', { size: 16, bold: true });
      text(ctx, compact ? `ε ${p.emf.toFixed(1)} V` : `ε = ${p.emf.toFixed(1)} V`, c.x + (compact ? 38 : 44), c.y, C.ink, { size: compact ? 13 : 14, bold: true, halo: C.bg });
      if (hasR) {
        const q = g.rRes;
        ctx.fillStyle = C.bg; ctx.fillRect(q.x - 10, q.y - 18, 20, 36);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, q.y - 18);
        for (let k = 1; k <= 6; k++) ctx.lineTo(q.x + (k % 2 ? 8 : -8), q.y - 18 + k * 6 * 0.95);
        ctx.lineTo(q.x, q.y + 18); ctx.stroke();
        text(ctx, compact ? `r ${p.r.toFixed(1)} Ω` : `r = ${p.r.toFixed(1)} Ω`, q.x + (compact ? 38 : 44), q.y + 2, C.ink, { size: 13, halo: C.bg });
      }
      // 虛線框：電池（含內電阻）
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      const top = c.y - 24, bot = hasR ? g.rRes.y + 24 : c.y + 20;
      ctx.strokeRect(c.x - 36, top, 72, bot - top);
      ctx.restore();
      // 伏特計：量端電壓（接在電池框的上下兩端）
      const vx = c.x - (compact ? 50 : 72), vy = (top + bot) / 2, vr = compact ? 15 : 18;
      ctx.strokeStyle = C.V; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(c.x, top - 10); ctx.lineTo(vx, top - 10); ctx.lineTo(vx, vy - vr); ctx.moveTo(vx, vy + vr); ctx.lineTo(vx, bot + 10); ctx.lineTo(c.x, bot + 10); ctx.stroke();
      [top - 10, bot + 10].forEach(y => { ctx.fillStyle = C.V; ctx.beginPath(); ctx.arc(c.x, y, 3.5, 0, TAU); ctx.fill(); });
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(vx, vy, vr, 0, TAU); ctx.fill(); ctx.stroke();
      text(ctx, 'V', vx, vy + 1, C.V, { size: 15, bold: true, align: 'center' });
      text(ctx, fmtV(S.Vt), vx, bot + 26, C.V, { size: 13, bold: true, align: 'center', halo: C.bg });
      if (!compact) text(ctx, '端電壓', vx, top - 24, C.V, { size: 13, align: 'center', halo: C.bg });
    }
    // 安培計
    {
      const a = g.amm, ar = compact ? 15 : 17;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.wire; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(a.x, a.y, ar, 0, TAU); ctx.fill(); ctx.stroke();
      text(ctx, 'A', a.x, a.y + 1, C.I, { size: 15, bold: true, align: 'center' });
      text(ctx, fmtA(S.I), a.x + ar + 6, a.y, C.I, { size: 13, bold: true, halo: C.bg });
    }

    // 燈泡與開關：先挖開關的缺口，再畫光暈（光暈蓋在導線上），最後畫燈泡本體
    for (const b of g.bulbs) { ctx.fillStyle = C.bg; ctx.fillRect(b.sw.x - 15, b.sw.y - 15, 30, 30); }
    for (const b of g.bulbs) {
      const glow = Math.min(1, S.Pb[b.i] / P_FULL);
      if (glow < 0.005) continue;
      const { x, y } = b.c, rr = 19 + 46 * Math.sqrt(glow);
      const gr = ctx.createRadialGradient(x, y, 11, x, y, rr);
      gr.addColorStop(0, `rgba(250,204,21,${0.75 * glow})`); gr.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
    }
    for (const b of g.bulbs) drawBulb(api, ctx, b, p, S, compact);

    // 電流粒子（橘：傳統電流；紫：電子流，方向相反）
    const conv = api.$('circuit-conv').checked, elec = api.$('circuit-elec').checked;
    for (const e of g.edges) {
      const I = cur[e.key];
      if (!(I > 1e-6)) continue;
      const L = polyLen(e.pts), ph = anim.phase.get(e.id) || 0;
      const n = Math.floor(L / DOT_GAP);
      const gap = L / Math.max(1, n);
      for (let k = 0; k < n; k++) {
        if (conv) {
          const s = ((k * gap + ph) % L + L) % L, q = pointAt(e.pts, s);
          if (!masked(g, q.x, q.y, hasR)) { ctx.fillStyle = C.I; ctx.beginPath(); ctx.arc(q.x, q.y, 3.6, 0, TAU); ctx.fill(); }
        }
        if (elec) {
          const s = ((k * gap + gap / 2 - ph) % L + L) % L, q = pointAt(e.pts, s);
          if (!masked(g, q.x, q.y, hasR)) { ctx.fillStyle = C.V; ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, TAU); ctx.fill(); }
        }
      }
    }

    // 說明
    text(ctx, compact ? '點燈泡或開關可斷開該燈' : '點燈泡或開關可斷開該燈；粒子速度 ∝ 電流（示意）；亮度 ∝ 功率 P', box.x + 12, box.y + 16, '#64748b', { size: 13 });
    const msg = message(p, S, ref, compact);
    if (msg) api.drawSceneLabel(ctx, box.x + 10, box.y + box.h - 36, msg);
    ctx.restore();
  }

  function message(p, S, ref, compact) {
    const off = [0, 1, 2].filter(i => !p.on[i]);
    if (!off.length) {
      if (p.topo === 'series') return compact ? '串聯：電流相同，電壓依電阻分配' : '串聯：各燈電流相同，電壓依電阻比例分配（V = IR）';
      if (p.topo === 'parallel') return compact ? '並聯：電壓相同，電流相加' : '並聯：各燈電壓相同，總電流 = 各支路電流之和';
      return compact ? '混聯：L₁ 的電流 = L₂ + L₃' : '混聯：L₁ 在幹線上，電流 = L₂ 與 L₃ 的電流和';
    }
    const name = off.map(i => `L${SUBS[i]}`).join('、');
    if (!S.closed) return compact ? `${name} 斷路 → 全部熄滅` : `${name} 斷路 → 整個電路沒有電流，所有燈都熄滅`;
    const others = [0, 1, 2].filter(i => p.on[i]).map(i => {
      const r = S.Pb[i] / Math.max(1e-12, ref.Pb[i]);
      return `L${SUBS[i]}${Math.abs(r - 1) < 0.005 ? '不變' : r > 1 ? `變亮（×${r.toFixed(2)}）` : `變暗（×${r.toFixed(2)}）`}`;
    });
    return `${name} 斷路：${others.join('，')}${compact ? '' : '（與全部接通比較功率）'}`;
  }

  function drawBulb(api, ctx, b, p, S, compact) {
    const i = b.i, on = p.on[i], P = S.Pb[i];
    const glow = Math.min(1, P / P_FULL);
    const { x, y } = b.c, R = 19;
    // 玻璃泡
    const mix = (a, c, t) => Math.round(a + (c - a) * t);
    ctx.fillStyle = `rgb(${mix(241, 254, glow)},${mix(245, 240, glow)},${mix(249, 138, glow)})`;
    ctx.strokeStyle = C.wire; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill(); ctx.stroke();
    // 燈絲（電路符號 ⊗ 的十字）
    ctx.strokeStyle = glow > 0.02 ? '#b45309' : '#64748b'; ctx.lineWidth = 1.8;
    const d = R * 0.68;
    ctx.beginPath(); ctx.moveTo(x - d, y - d); ctx.lineTo(x + d, y + d); ctx.moveTo(x + d, y - d); ctx.lineTo(x - d, y + d); ctx.stroke();
    // 開關
    const s = b.sw, hz = b.dir === 'h';
    const t1 = hz ? { x: s.x - 13, y: s.y } : { x: s.x, y: s.y - 13 }, t2 = hz ? { x: s.x + 13, y: s.y } : { x: s.x, y: s.y + 13 };
    ctx.strokeStyle = on ? C.wire : C.red; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    const ang = on ? 0 : -0.62;
    const ux = (t2.x - t1.x) / 26, uy = (t2.y - t1.y) / 26;
    const bx = t1.x + 26 * (ux * Math.cos(ang) - uy * Math.sin(ang)), by = t1.y + 26 * (ux * Math.sin(ang) + uy * Math.cos(ang));
    ctx.beginPath(); ctx.moveTo(t1.x, t1.y); ctx.lineTo(bx, by); ctx.stroke();
    [t1, t2].forEach(q => { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.wire; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, TAU); ctx.fill(); ctx.stroke(); });

    // 讀數
    const name = `L${SUBS[i]}`;
    const Vtxt = Number.isNaN(S.Vb[i]) ? '?' : fmtV(S.Vb[i]);
    if (compact) {
      const lx = x, ly = y - 34;
      text(ctx, on ? name : `${name} 斷`, lx, ly, on ? C.ink : C.red, { size: 14, bold: true, align: 'center', halo: C.bg });
      return;
    }
    const lines = [
      [on ? `${name}  ${p.R[i]} Ω` : `${name} 斷路`, on ? C.ink : C.red],
      [`I${SUBS[i]} = ${fmtA(S.Ib[i])}`, C.I],
      [`V${SUBS[i]} = ${Vtxt}`, C.V],
      [`P${SUBS[i]} = ${fmtW(P)}`, C.P]
    ];
    lines.forEach(([str, col], k) => {
      if (hz) text(ctx, str, x, y - 94 + k * 18, col, { size: 13, bold: k === 0, align: 'center', halo: C.bg });
      else text(ctx, str, x - 30, y - 27 + k * 18, col, { size: 13, bold: k === 0, align: 'right', halo: C.bg });
    });
  }

  // ---------- 長條圖 ----------
  function drawBars(api, ctx, box, p, S, compact) {
    const parAll = par(p.R);
    const groups = [
      { title: `電流 I（A）滿格 ${nice(p.emf / parAll)} A`, color: C.I, vals: [...S.Ib, S.I], names: ['I₁', 'I₂', 'I₃', '總 I'], max: nice(p.emf / parAll), f: v => fmtA(v) },
      { title: `電壓 V（V）滿格 ${nice(p.emf)} V`, color: C.V, vals: [...S.Vb, S.Vt], names: ['V₁', 'V₂', 'V₃', '端電壓'], max: nice(p.emf), f: v => (Number.isNaN(v) ? '?' : fmtV(v)) },
      { title: `功率 P（W）＝亮度　滿格 ${nice(p.emf * p.emf / parAll)} W`, color: C.P, vals: [...S.Pb, S.Pb[0] + S.Pb[1] + S.Pb[2]], names: ['P₁', 'P₂', 'P₃', '燈總和'], max: nice(p.emf * p.emf / parAll), f: v => fmtW(v) }
    ];
    const gap = 10, gh = (box.h - 2 * gap) / 3;
    groups.forEach((G, k) => {
      const b = { x: box.x, y: box.y + k * (gh + gap), w: box.w, h: gh };
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 8); ctx.fill(); ctx.stroke();
      text(ctx, G.title, b.x + 10, b.y + 14, C.axis, { size: 13, bold: true });
      const left = b.x + 62, right = b.x + b.w - 74, top = b.y + 28, bottom = b.y + b.h - 8;
      const rowH = (bottom - top) / 4;
      api.strokeSegment(ctx, { x: left, y: top }, { x: left, y: bottom }, '#94a3b8', 1);
      for (let j = 0; j < 4; j++) {
        const cy = top + rowH * (j + 0.5), bh = Math.min(18, rowH * 0.62);
        const v = G.vals[j];
        const len = Number.isNaN(v) ? 0 : Math.min(1, v / G.max) * (right - left);
        text(ctx, G.names[j], left - 6, cy, j === 3 ? C.ink : C.axis, { size: 13, bold: j === 3, align: 'right' });
        ctx.fillStyle = G.color; ctx.globalAlpha = j === 3 ? 0.55 : 1;
        ctx.fillRect(left, cy - bh / 2, len, bh);
        ctx.globalAlpha = 1;
        if (!p.on[j] && j < 3) text(ctx, '斷路', b.x + b.w - 10, cy, C.red, { size: 13, bold: true, align: 'right' });
        text(ctx, G.f(v), left + len + 6, cy, C.ink, { size: 13 });
      }
      ctx.restore();
    });
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
