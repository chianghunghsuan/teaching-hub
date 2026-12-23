// 冷次定律：條形磁鐵沿線圈軸線運動，線圈接電阻與檢流計。
// 模型：磁鐵 = 磁偶極 m；單一圓線圈（半徑 a）在軸上距離 d 處的磁通量 Φ₁ = μ₀ m a² / [2(a² + d²)^{3/2}]，
// N 匝均勻分布在長度 L 上，積分得總磁通量（磁通鏈）
//   Φ(z) = (N/L)(μ₀ m/2)[h(z + L/2) − h(z − L/2)]，h(u) = u/√(a² + u²)，z = 磁鐵中心相對線圈中心的位置。
// ε = −dΦ/dt 由實際運動的 Φ(t) 數值微分而來；I = ε/R（斷路時 I = 0）。忽略線圈自感（L/R 很小）。
// 磁鐵受的磁力 F = I·dΦ/dz（能量守恆：−F v = εI = I²R）。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'lenz';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI;
  const MU0 = 4 * Math.PI * 1e-7;
  const COIL_L = 0.06, COIL_A = 0.02;          // 線圈長 6 cm、半徑 2 cm
  const MAG_LEN = 0.05, MAG_HW = 0.009;        // 磁鐵長 5 cm、半寬 0.9 cm
  const MAG_MASS = 0.02;                        // 20 g
  const G = 9.8;
  const DRAW_TURNS = 12;                        // 畫面上只畫 12 圈示意
  const PUSH_FAR = -0.17, PUSH_IN = 0;          // 推入：磁鐵中心從 −17 cm 推到線圈中心
  const PUSH_HOLD = 0.4, PUSH_CYCLE = 3.2;
  const DROP_Z0 = -0.09, DROP_LAND = 0.16;      // 自由落下：中心從線圈上方 9 cm 放手，落 25 cm 到軟墊
  const RAMP = 0.15;                            // 推、拉：前後各 15% 時間平滑加減速，中間等速
  const MODES = {
    slow: { label: '慢慢推入', move: 2.0, from: PUSH_FAR, to: PUSH_IN, speed: 0.5, set: { N: 200, R: 2, m: 1 } },
    fast: { label: '快速推入', move: 0.4, from: PUSH_FAR, to: PUSH_IN, speed: 0.5, set: { N: 200, R: 2, m: 1 } },
    pull: { label: '拉出', move: 0.8, from: PUSH_IN, to: PUSH_FAR, speed: 0.5, set: { N: 200, R: 2, m: 1 } },
    // 落下：預設較強的磁鐵、較多匝、較小電阻，閉合與斷路的落下時間才看得出差別
    drop: { label: '自由落下穿過線圈', speed: 0.1, set: { N: 400, R: 1, m: 2.5 } }
  };
  let mode = 'slow';
  let cache = { key: '' };

  // ---------- 物理 ----------
  const hfun = u => u / Math.sqrt(COIL_A * COIL_A + u * u);
  const gfun = u => COIL_A * COIL_A / Math.pow(COIL_A * COIL_A + u * u, 1.5);
  function flux(z, p) { return p.N / COIL_L * MU0 * p.m / 2 * (hfun(z + COIL_L / 2) - hfun(z - COIL_L / 2)); }
  function dFluxDz(z, p) { return p.N / COIL_L * MU0 * p.m / 2 * (gfun(z + COIL_L / 2) - gfun(z - COIL_L / 2)); }
  const smooth = s => (s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s));
  // 速度輪廓（0–1）：前後 RAMP 內平滑加減速，中間等速；曲線下面積 = 1 − RAMP
  const profile = s => (s <= 0 || s >= 1 ? 0 : Math.min(smooth(s / RAMP), smooth((1 - s) / RAMP)));

  // 產生整段運動：p = { N, R, m(帶正負號), closed }
  function simulate(modeKey, p) {
    const out = { t: [], z: [], v: [], phi: [], heat: [] };
    if (modeKey !== 'drop') {
      const M = MODES[modeKey], dt = 1e-3;
      const vc = (M.to - M.from) / (M.move * (1 - RAMP));      // 等速段的速度
      let z = M.from;
      for (let k = 0; k * dt <= PUSH_CYCLE + 1e-9; k++) {
        const t = k * dt;
        const v = vc * profile((t - PUSH_HOLD) / M.move);
        out.t.push(t); out.z.push(z); out.v.push(v);
        const v2 = vc * profile((t + dt - PUSH_HOLD) / M.move);
        z += (v + v2) / 2 * dt;                                // 梯形積分
      }
      out.dt = dt; out.span = PUSH_CYCLE; out.cycle = PUSH_CYCLE;
    } else {
      // 落下：RK4；a = g + F/m，F = −(dΦ/dz)² v / R（只在閉合時）
      const dt = 1e-4;
      const acc = (z, v) => G - (p.closed ? dFluxDz(z, p) ** 2 * v / p.R / MAG_MASS : 0);
      let z = DROP_Z0, v = 0, t = 0, landed = false;
      while (t < 8) {
        out.t.push(t); out.z.push(z); out.v.push(landed ? 0 : v);
        if (!landed) {
          const k1z = v, k1v = acc(z, v);
          const k2z = v + k1v * dt / 2, k2v = acc(z + k1z * dt / 2, v + k1v * dt / 2);
          const k3z = v + k2v * dt / 2, k3v = acc(z + k2z * dt / 2, v + k2v * dt / 2);
          const k4z = v + k3v * dt, k4v = acc(z + k3z * dt, v + k3v * dt);
          z += (k1z + 2 * k2z + 2 * k3z + k4z) * dt / 6;
          v += (k1v + 2 * k2v + 2 * k3v + k4v) * dt / 6;
          if (z >= DROP_LAND) {
            out.tLand = t + dt;
            out.vLand = v;
            z = DROP_LAND; landed = true;
          }
        } else if (t > out.tLand + 0.06) break;
        t += dt;
      }
      if (out.tLand === undefined) { out.tLand = t; out.vLand = v; }   // 保險：理論上一定會落地
      out.dt = dt;
    }
    const n = out.t.length;
    for (let i = 0; i < n; i++) out.phi.push(flux(out.z[i], p));
    // ε = −dΦ/dt：對實際 Φ(t) 做中央差分
    out.eps = out.phi.map((_, i) => {
      const a = out.phi[Math.max(0, i - 1)], b = out.phi[Math.min(n - 1, i + 1)];
      const span = (Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * out.dt;
      return -(b - a) / span;
    });
    out.I = out.eps.map(e => (p.closed ? e / p.R : 0));
    out.F = out.I.map((I, i) => I * dFluxDz(out.z[i], p));
    let q = 0;
    for (let i = 0; i < n; i++) { q += out.I[i] * out.I[i] * p.R * out.dt; out.heat.push(q); }
    out.maxEps = 0; out.maxF = 0;
    for (let i = 0; i < n; i++) { out.maxEps = Math.max(out.maxEps, Math.abs(out.eps[i])); out.maxF = Math.max(out.maxF, Math.abs(out.F[i])); }
    return out;
  }

  function getSims(api) {
    const p = {
      N: api.number('lenz-n'), R: api.number('lenz-r'), m: api.number('lenz-m') * (api.$('lenz-orient').value === 'N' ? 1 : -1),
      closed: api.$('lenz-circuit').value === 'closed'
    };
    const key = [mode, p.N, p.R, p.m, p.closed].join('|');
    if (cache.key !== key) {
      const main = simulate(mode, p);
      let ref, ghost = null;
      if (mode === 'drop') {
        ghost = simulate('drop', { ...p, closed: !p.closed });   // 對照組：另一種電路狀態
        const open = p.closed ? ghost : main;
        ref = open;
        const span = Math.max(main.tLand, ghost.tLand) + 0.06;
        main.span = ghost.span = span;
        main.cycle = ghost.cycle = span + 0.35;
      } else ref = mode === 'fast' ? main : simulate('fast', p);
      cache = { key, p, main, ghost, epsRef: ref.maxEps || 1e-9, phiRef: Math.abs(flux(0, p)) };
      // 推動時的磁力參考：快速推入時的最大磁力
      cache.fRef = mode === 'drop' ? MAG_MASS * G : Math.max(1e-9, ref.maxF);
    }
    return cache;
  }

  // ---------- 格式 ----------
  function prefixFor(ref) { return ref >= 1 ? [1, ''] : ref >= 1e-3 ? [1e-3, 'm'] : [1e-6, 'μ']; }
  function withUnit(v, ref, unit, digits = 3) {
    const [f, pre] = prefixFor(Math.abs(ref));
    const x = v / f;
    const s = Math.abs(x) >= 100 ? x.toFixed(0) : Math.abs(x) >= 10 ? x.toFixed(1) : x.toFixed(digits - 1);
    return `${/^-0(\.0+)?$/.test(s) ? s.slice(1) : s.replace('-', '−')} ${pre}${unit}`;
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function arrowHead(ctx, x, y, dx, dy, size, color, alpha = 1) {
    const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + ux * size, y + uy * size);
    ctx.lineTo(x - ux * size * 0.6 - uy * size * 0.7, y - uy * size * 0.6 + ux * size * 0.7);
    ctx.lineTo(x - ux * size * 0.6 + uy * size * 0.7, y - uy * size * 0.6 - ux * size * 0.7);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // 場景座標：x = 沿線圈軸（+ 為右 / 落下時為下），y = 垂直軸線（水平時向上 / 落下時向右），zz = 朝向觀看者
  function makeMap(box, vertical, r, compact) {
    const pad = 16;
    if (!vertical) {
      const scale = Math.min((box.w - 2 * pad) / (r.x1 - r.x0), (box.h - 2 * pad) / (r.y1 - r.y0));
      const ox = box.x + (box.w - (r.x1 - r.x0) * scale) / 2 - r.x0 * scale;
      const oy = box.y + (box.h - (r.y1 - r.y0) * scale) / 2 + r.y1 * scale;
      return { scale, ex: { x: 1, y: 0 }, ey: { x: 0, y: -1 }, P: (x, y) => ({ x: ox + x * scale, y: oy - y * scale }) };
    }
    const scale = Math.min((box.h - 2 * pad) / (r.x1 - r.x0), (box.w - 2 * pad) / (r.y1 - r.y0));
    const oy = box.y + (box.h - (r.x1 - r.x0) * scale) / 2 - r.x0 * scale;
    const band = (r.y1 - r.y0) * scale;
    const ox = box.x + (compact ? (box.w - band) / 2 : Math.max(pad + 60, box.w * 0.36 - band / 2)) - r.y0 * scale;
    return { scale, ex: { x: 0, y: 1 }, ey: { x: 1, y: 0 }, P: (x, y) => ({ x: ox + y * scale, y: oy + x * scale }) };
  }
  const DEPTH = 0.32;                                   // 斜投影：深度沿軸向偏移，讓線圈看得出前後
  const P3 = (map, x, y, zz) => map.P(x + DEPTH * zz, y);

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>冷次定律：感應電流的方向總是反抗磁通量的變化</h2>
  <p class="module-copy">磁鐵靠近或遠離線圈時，線圈的磁通量改變而產生感應電動勢 <span data-latex="\varepsilon=-\dfrac{\Delta\Phi_B}{\Delta t}"></span>；電路閉合時才有感應電流，電流的磁場使線圈兩端成為磁極，總是阻礙磁鐵的相對運動：「來拒去留」。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>磁場／磁通量</span><span class="orange"><i class="dot"></i>感應電流</span><span class="yellow"><i class="dot"></i>感應電動勢</span><span class="red"><i class="dot"></i>磁力</span><span class="green"><i class="dot"></i>速度</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="lenz-b1">磁通量<small>…</small></div>
  <div class="badge" id="lenz-b2">感應電動勢<small>…</small></div>
  <div class="badge" id="lenz-b3">感應電流<small>…</small></div>
  <div class="badge" id="lenz-b4">…<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="lenz-canvas" role="img" aria-label="條形磁鐵穿過線圈，線圈上的感應電流方向、感應磁極、檢流計，以及磁通量、電動勢、電流對時間的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="lenz-orient">磁鐵方向</label>
    <select id="lenz-orient"><option value="N" selected>N 極朝線圈</option><option value="S">S 極朝線圈</option></select></div>
  <div class="control"><label for="lenz-circuit">電路</label>
    <select id="lenz-circuit"><option value="closed" selected>閉合電路</option><option value="open">斷路（開關打開）</option></select></div>
  <div class="control"><label for="lenz-n">線圈匝數 N：<span id="lenz-n-out">200</span></label>
    <input id="lenz-n" type="range" min="50" max="500" step="10" value="200"></div>
  <div class="control"><label for="lenz-r">電路電阻 R：<span id="lenz-r-out">2.0 Ω</span></label>
    <input id="lenz-r" type="range" min="0.5" max="20" step="0.5" value="2"></div>
  <div class="control"><label for="lenz-m">磁鐵強弱（磁矩 m）：<span id="lenz-m-out">1.0 A·m²</span></label>
    <input id="lenz-m" type="range" min="0.2" max="3" step="0.1" value="1"></div>
  <div class="control"><label for="lenz-speed">播放速度：<span id="lenz-speed-out">0.50x</span></label>
    <input id="lenz-speed" type="range" min="0.05" max="1" step="0.05" value="0.5"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="lenz-mode-slow">慢慢推入</button>
  <button type="button" class="preset" id="lenz-mode-fast">快速推入</button>
  <button type="button" class="preset" id="lenz-mode-pull">拉出</button>
  <button type="button" class="preset" id="lenz-mode-drop">自由落下穿過線圈</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="lenz-show-field" checked>顯示磁鐵的磁力線</label>
  <label class="check"><input type="checkbox" id="lenz-show-eps" checked>顯示 ε–t 圖</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「慢慢推入」再按「快速推入」：兩次磁通量都從 0 增加到同一個值，快推時 ε 與 I 又高又窄、慢推時又矮又寬，曲線下面積（通過的電量 Q = ΔΦ/R）相同。看線圈靠近磁鐵那一端：推入時感應出與磁鐵同名的磁極（來拒），拉出時感應出異名磁極（去留）。</p>
  <p><strong>落下：</strong>磁鐵穿過線圈時 Φ 先增後減，所以 ε 出現兩個正負相反的峰；第二個峰較窄、較高，因為磁鐵已經加速。把電路改成「斷路」再比較：仍有感應電動勢，但沒有電流、沒有磁力，落下時間就是自由落體；閉合時一部分重力位能變成電阻的焦耳熱，所以落得較慢。電阻調小、匝數或磁鐵調大，阻尼更明顯（磁力 ∝ N²m²/R）。</p>
  <p><strong>比例與簡化：</strong>線圈只畫 12 圈示意（實際 N 匝）；磁鐵以磁偶極、磁通量以軸上公式計算（中學課本的定性結論不變）；忽略線圈自感；畫面為慢動作播放，時間軸為真實秒數。</p>
</section>
<style>#lenz-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#lenz-canvas{height:820px;min-height:760px}}</style>`,

    init(api) {
      for (const key of Object.keys(MODES)) {
        api.$(`lenz-mode-${key}`).addEventListener('click', () => {
          mode = key;
          api.$('lenz-speed').value = String(MODES[key].speed);
          const set = MODES[key].set;
          api.$('lenz-n').value = String(set.N); api.$('lenz-r').value = String(set.R); api.$('lenz-m').value = String(set.m);
          api.redraw();
        });
      }
    },

    playback(api) { return api.number('lenz-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('lenz-canvas'));
      api.clearCanvas(ctx, w, h);
      const S = getSims(api);
      const sim = S.main, p = S.p;
      const tc = api.positiveModulo(api.time, sim.cycle);
      const t = Math.min(tc, sim.span);
      const idx = Math.min(sim.t.length - 1, Math.max(0, Math.round(t / sim.dt)));
      const st = { t, z: sim.z[idx], v: sim.v[idx], phi: sim.phi[idx], eps: sim.eps[idx], I: sim.I[idx], F: sim.F[idx], heat: sim.heat[idx] };
      const Iref = S.epsRef / p.R;

      // 介面
      for (const key of Object.keys(MODES)) {
        api.$(`lenz-mode-${key}`).classList.toggle('active', key === mode);
        api.$(`lenz-mode-${key}`).setAttribute('aria-pressed', String(key === mode));
      }
      api.setText('lenz-n-out', String(p.N));
      api.setText('lenz-r-out', `${p.R.toFixed(1)} Ω`);
      api.setText('lenz-m-out', `${Math.abs(p.m).toFixed(1)} A·m²`);
      api.setText('lenz-speed-out', `${api.number('lenz-speed').toFixed(2)}x（慢動作）`);
      const posDir = mode === 'drop' || w < 680 ? '向下' : '向右';
      api.$('lenz-b1').innerHTML = `Φ<sub>B</sub> = ${withUnit(st.phi, S.phiRef, 'Wb')}<small>N 匝線圈的總磁通量（${posDir}為正）</small>`;
      api.$('lenz-b2').innerHTML = `ε = −ΔΦ<sub>B</sub>/Δt = ${withUnit(st.eps, S.epsRef, 'V')}<small>由實際運動的 Φ(t) 數值微分</small>`;
      api.$('lenz-b3').innerHTML = p.closed
        ? `I = ε/R = ${withUnit(st.I, Iref, 'A')}<small>閉合電路，R = ${p.R.toFixed(1)} Ω${mode === 'drop' ? `；最大磁力 = ${(sim.maxF / (MAG_MASS * G)).toFixed(2)} mg` : ''}</small>`
        : `I = 0（斷路）<small>有感應電動勢，但沒有電流</small>`;
      if (mode === 'drop') {
        const closedSim = p.closed ? sim : S.ghost, openSim = p.closed ? S.ghost : sim;
        api.$('lenz-b4').innerHTML = `落下時間：閉合 ${closedSim.tLand.toFixed(3)} s｜斷路 ${openSim.tLand.toFixed(3)} s<small>落下 25 cm；落地速率 ${closedSim.vLand.toFixed(2)} 比 ${openSim.vLand.toFixed(2)} m/s</small>`;
      } else {
        const dPhi = sim.phi[sim.phi.length - 1] - sim.phi[0];
        api.$('lenz-b4').innerHTML = p.closed
          ? `通過電量 Q = |ΔΦ<sub>B</sub>|/R = ${withUnit(Math.abs(dPhi) / p.R, Math.abs(dPhi) / p.R, 'C')}<small>只和 ΔΦ 有關：快推、慢推相同</small>`
          : `ΔΦ<sub>B</sub> = ${withUnit(dPhi, S.phiRef, 'Wb')}<small>斷路：沒有電荷流動</small>`;
      }

      // 版面
      const compact = w < 680, pad = 12;
      let scene, graphs;
      if (compact) {
        const sh = Math.round(h * 0.52);
        scene = { x: pad, y: pad, w: w - 2 * pad, h: sh };
        graphs = { x: pad, y: sh + 2 * pad, w: w - 2 * pad, h: h - sh - 3 * pad };
      } else {
        const sw = Math.round(w * 0.58);
        scene = { x: pad, y: pad, w: sw - pad, h: h - 2 * pad };
        graphs = { x: sw + pad, y: pad, w: w - sw - 2 * pad, h: h - 2 * pad };
      }
      drawScene(api, ctx, scene, S, st, Iref, compact);
      drawGraphs(api, ctx, graphs, S, t, Iref, compact);
    }
  };

  // ---------- 場景 ----------
  function drawScene(api, ctx, box, S, st, Iref, compact) {
    const p = S.p, vertical = mode === 'drop' || compact;   // 手機：一律直放，畫面較大
    ctx.save();
    ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const a = COIL_A, L = COIL_L;
    const range = mode === 'drop'
      ? { x0: -0.122, x1: 0.215, y0: -0.105, y1: 0.105 }
      : { x0: -0.205, x1: 0.105, y0: -0.1, y1: 0.058 };
    const mapBox = !vertical ? { x: box.x, y: box.y + 30, w: box.w, h: box.h - 60 }
      : compact ? { x: box.x, y: box.y + 34, w: box.w, h: box.h - 34 - (mode === 'drop' ? 66 : 22) }
        : box;
    const map = makeMap(mapBox, vertical, range, compact);
    const P = map.P, sc = map.scale;
    const sgn = p.m > 0 ? 1 : -1;
    const zc = st.z;
    const Iabs = Math.abs(st.I), Ion = p.closed && Iabs > 0.02 * Iref;

    // 軟墊（落下）
    if (mode === 'drop') {
      const c1 = P(DROP_LAND + MAG_LEN / 2, -0.03), c2 = P(DROP_LAND + MAG_LEN / 2 + 0.012, 0.03);
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(Math.min(c1.x, c2.x), Math.min(c1.y, c2.y), Math.abs(c2.x - c1.x), Math.abs(c2.y - c1.y));
      text(ctx, '軟墊', Math.max(c1.x, c2.x) + 6, (c1.y + c2.y) / 2, '#64748b', { size: 12 });
    }

    // 磁鐵的磁力線（磁偶極 r = C sin²θ，只畫磁鐵外部）
    if (api.$('lenz-show-field').checked) {
      ctx.save();
      ctx.strokeStyle = 'rgba(37,99,235,.42)'; ctx.lineWidth = 1.3;
      const inside = (x, y) => Math.abs(x - zc) < MAG_LEN / 2 + 0.001 && Math.abs(y) < MAG_HW + 0.001;
      for (const C of [0.028, 0.038, 0.05, 0.066]) {
        for (const side of [1, -1]) {
          ctx.beginPath();
          let pen = false;
          for (let j = 0; j <= 160; j++) {
            const th = 0.02 + (Math.PI - 0.04) * j / 160;
            const r = C * Math.sin(th) ** 2;
            const x = zc + r * Math.cos(th), y = side * r * Math.sin(th);
            if (inside(x, y) || x < range.x0 - 0.05 || x > range.x1 + 0.05) { pen = false; continue; }
            const q = P(x, y);
            if (pen) ctx.lineTo(q.x, q.y); else { ctx.moveTo(q.x, q.y); pen = true; }
          }
          ctx.stroke();
          // 赤道面上場的方向與 m 相反
          const q = P(zc, side * C), d = { x: -sgn * map.ex.x, y: -sgn * map.ex.y };
          if (!inside(zc, side * C)) arrowHead(ctx, q.x, q.y, d.x, d.y, 6, 'rgba(37,99,235,.75)');
        }
      }
      // 軸線上的磁力線：由 N 端出去、由 S 端進來
      const nEnd = zc + sgn * MAG_LEN / 2, sEnd = zc - sgn * MAG_LEN / 2;
      const far = sgn > 0 ? range.x1 + 0.05 : range.x0 - 0.05, farS = sgn > 0 ? range.x0 - 0.05 : range.x1 + 0.05;
      api.strokeSegment(ctx, P(nEnd, 0), P(far, 0), 'rgba(37,99,235,.42)', 1.3);
      api.strokeSegment(ctx, P(sEnd, 0), P(farS, 0), 'rgba(37,99,235,.42)', 1.3);
      const qa = P(nEnd + sgn * 0.02, 0), qb = P(sEnd - sgn * 0.02, 0);
      arrowHead(ctx, qa.x, qa.y, sgn * map.ex.x, sgn * map.ex.y, 6, 'rgba(37,99,235,.75)');
      arrowHead(ctx, qb.x, qb.y, sgn * map.ex.x, sgn * map.ex.y, 6, 'rgba(37,99,235,.75)');
      ctx.restore();
    }

    // 線圈：螺旋 φ 從 π 到 π + 2πn（從底部引線開始），φ 增加時往 +x 前進；
    // 正電流 I > 0 沿 φ 增加方向流 → 右手定則：線圈內磁場指向 +x。
    const nT = DRAW_TURNS, phi0 = Math.PI, phi1 = Math.PI + TAU * nT;
    const helix = ph => {
      const x = -L / 2 + L * (ph - phi0) / (phi1 - phi0);
      return P3(map, x, a * Math.cos(ph), a * Math.sin(ph));
    };
    const strokeHelix = (front) => {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = front ? '#b45309' : 'rgba(180,83,9,.38)';
      ctx.lineWidth = front ? 2.6 : 1.8;
      for (let k = 0; k < nT * 2; k++) {
        const a0 = phi0 + k * Math.PI, a1 = a0 + Math.PI;
        const isFront = Math.sin(a0 + Math.PI / 2) > 0;
        if (isFront !== front) continue;
        ctx.beginPath();
        for (let j = 0; j <= 18; j++) { const q = helix(a0 + (a1 - a0) * j / 18); if (j) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
        ctx.stroke();
      }
      ctx.restore();
    };
    strokeHelix(false);
    // 管身
    {
      const c = [P(-L / 2, a), P(L / 2, a), P(L / 2, -a), P(-L / 2, -a)];
      ctx.fillStyle = 'rgba(148,163,184,.13)';
      ctx.beginPath(); c.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.fill();
    }

    // 對照（落下）：另一種電路狀態同一時刻的位置
    if (mode === 'drop' && S.ghost) {
      const gi = Math.min(S.ghost.t.length - 1, Math.round(st.t / S.ghost.dt));
      const gz = S.ghost.z[gi], lane = a + 0.062;
      drawMagnet(ctx, P, gz, lane, sgn, true);
      const head = P(range.x0 + 0.004, lane);
      text(ctx, p.closed ? '對照：斷路' : '對照：閉合', head.x, head.y + 8, '#64748b', { size: 13, align: 'center', base: 'top' });
      api.strokeSegment(ctx, P(zc, MAG_HW + 0.004), P(gz, lane - MAG_HW - 0.004), '#94a3b8', 1, [3, 4]);
    }

    drawMagnet(ctx, P, zc, 0, sgn, false);

    // 感應磁場（虛線，線圈內）
    if (Ion) {
      const s = Math.sign(st.I);
      const q1 = P(-s * 0.36 * L, 0.62 * a), q2 = P(s * 0.36 * L, 0.62 * a);
      api.strokeSegment(ctx, q1, q2, '#2563eb', 2, [5, 4]);
      arrowHead(ctx, q2.x, q2.y, q2.x - q1.x, q2.y - q1.y, 7, '#2563eb');
    }
    strokeHelix(true);

    // 線圈上的電流箭頭（前側導線中點，方向 = sign(I) × dφ 方向）
    if (Ion) {
      const s = Math.sign(st.I), size = 6 + 5 * Math.min(1, Iabs / Iref);
      for (let k = 1; k <= nT; k += 2) {
        const ph = phi0 + TAU * (k - 1) + 1.5 * Math.PI;         // sin φ = 1：最靠近觀看者
        const q = helix(ph), q2 = helix(ph + 0.05 * s);
        arrowHead(ctx, q.x, q.y, q2.x - q.x, q2.y - q.y, size + 2.5, '#ffffff');
        arrowHead(ctx, q.x, q.y, q2.x - q.x, q2.y - q.y, size, '#ea580c');
      }
    }

    // 外電路：A（左端引線）→ … → H（右端引線）
    const y1 = -(a + 0.018), y2 = -(a + 0.05), xl = -0.085, xr = 0.085;
    const path = [[-L / 2, -a], [-L / 2, y1], [xl, y1], [xl, y2], [xr, y2], [xr, y1], [L / 2, y1], [L / 2, -a]];
    const rg = compact ? 22 : 30;
    const gc = P(0, y2);
    const res0 = -0.07, res1 = -0.042, sw0 = 0.042, sw1 = 0.068;
    ctx.save();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    const q0 = P(...path[0]); ctx.moveTo(q0.x, q0.y);
    for (let i = 1; i <= 3; i++) { const q = P(...path[i]); ctx.lineTo(q.x, q.y); }
    // 沿 y2：到電阻
    let q = P(res0, y2); ctx.lineTo(q.x, q.y);
    for (let j = 1; j <= 8; j++) {                       // 鋸齒電阻
      const x = res0 + (res1 - res0) * j / 8;
      const off = j === 8 ? 0 : (j % 2 ? 1 : -1) * 0.006;
      q = P(x, y2 + off); ctx.lineTo(q.x, q.y);
    }
    // 到檢流計
    const gl = { x: gc.x - rg * map.ex.x, y: gc.y - rg * map.ex.y };
    ctx.lineTo(gl.x, gl.y);
    ctx.moveTo(gc.x + rg * map.ex.x, gc.y + rg * map.ex.y);
    q = P(sw0, y2); ctx.lineTo(q.x, q.y);
    // 開關
    const swA = P(sw0, y2), swB = P(sw1, y2);
    ctx.moveTo(swB.x, swB.y);
    for (let i = 4; i < path.length; i++) { const qq = P(...path[i]); ctx.lineTo(qq.x, qq.y); }
    ctx.stroke();
    const swLen = Math.hypot(swB.x - swA.x, swB.y - swA.y);
    const ang = p.closed ? 0 : -0.55;
    const dir = { x: map.ex.x * Math.cos(ang) - map.ey.x * Math.sin(ang), y: map.ex.y * Math.cos(ang) - map.ey.y * Math.sin(ang) };
    // 打開時刀片往 −y（遠離線圈）翹起
    const blade = { x: swA.x + dir.x * swLen, y: swA.y + dir.y * swLen };
    ctx.beginPath(); ctx.moveTo(swA.x, swA.y); ctx.lineTo(blade.x, blade.y); ctx.stroke();
    for (const c of [swA, swB]) { ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(c.x, c.y, 3.2, 0, TAU); ctx.fill(); }
    ctx.restore();
    const labelOff = vertical ? { x: -16, y: 0, align: 'right' } : { x: 0, y: 22, align: 'center' };
    const rc = P((res0 + res1) / 2, y2), sc2 = P((sw0 + sw1) / 2, y2);
    text(ctx, `R = ${p.R.toFixed(1)} Ω`, rc.x + labelOff.x, rc.y + labelOff.y, '#334155', { size: 13, align: labelOff.align, bold: true, halo: '#f8fafc' });
    text(ctx, p.closed ? '開關（閉合）' : '開關（打開）', sc2.x + labelOff.x, sc2.y + labelOff.y, p.closed ? '#334155' : '#be123c', { size: 13, align: labelOff.align, bold: true, halo: '#f8fafc' });

    // 外電路電流箭頭：I > 0 時，電流在外電路由 H 流回 A
    if (Ion) {
      const s = Math.sign(st.I);
      for (const [i, j] of [[1, 2], [2, 3], [4, 5], [5, 6]]) {
        const A = P(...path[i]), B = P(...path[j]);
        const m = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        arrowHead(ctx, m.x, m.y, -s * (B.x - A.x), -s * (B.y - A.y), 6, '#ea580c');
      }
    }

    // 檢流計
    {
      ctx.save();
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(gc.x, gc.y, rg, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      for (let k = -4; k <= 4; k++) {
        const an = -Math.PI / 2 + k * 0.22;
        const r0 = rg * (k === 0 ? 0.6 : 0.7), r1 = rg * 0.84;
        ctx.beginPath(); ctx.moveTo(gc.x + r0 * Math.cos(an), gc.y + 4 + r0 * Math.sin(an)); ctx.lineTo(gc.x + r1 * Math.cos(an), gc.y + 4 + r1 * Math.sin(an)); ctx.stroke();
      }
      // 外電路中電流沿 A→H 方向通過檢流計時指針偏右；I > 0 時外電流為 H→A，故偏左
      const defl = Math.max(-1.15, Math.min(1.15, -st.I / Iref)) * 0.88;
      const an = -Math.PI / 2 + defl;
      ctx.strokeStyle = '#be123c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gc.x, gc.y + 4); ctx.lineTo(gc.x + rg * 0.8 * Math.cos(an), gc.y + 4 + rg * 0.8 * Math.sin(an)); ctx.stroke();
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(gc.x, gc.y + 4, 3, 0, TAU); ctx.fill();
      text(ctx, 'G', gc.x, gc.y + rg * 0.5, '#334155', { size: compact ? 11 : 13, bold: true, align: 'center' });
      ctx.restore();
      if (compact) { /* 手機：只標 G */ } else if (vertical) {
        text(ctx, '檢流計', gc.x - rg - 8, gc.y - 8, '#334155', { size: 13, align: 'right' });
        text(ctx, '（零點在中央）', gc.x - rg - 8, gc.y + 8, '#334155', { size: 13, align: 'right' });
      } else text(ctx, '檢流計（零點在中央）', gc.x, gc.y + rg + 12, '#334155', { size: 13, align: 'center' });
    }

    // 感應磁極（線圈兩端）
    if (Ion) {
      const s = Math.sign(st.I);
      const alpha = Math.min(1, 0.35 + Iabs / Iref);
      for (const end of [-1, 1]) {
        const pole = end === s ? 'N' : 'S';           // I > 0：+x 端為 N
        const c = P(end * (L / 2 + 0.004), a + 0.017);
        ctx.save(); ctx.globalAlpha = alpha;
        ctx.fillStyle = pole === 'N' ? '#be123c' : '#2563eb';
        ctx.beginPath(); ctx.arc(c.x, c.y, 12, 0, TAU); ctx.fill();
        ctx.restore();
        text(ctx, pole, c.x, c.y + 1, '#ffffff', { size: 14, bold: true, align: 'center' });
      }
      const cap = P(0, a + 0.017);
      text(ctx, '感應磁極', cap.x, cap.y, '#475569', { size: 13, align: 'center', halo: '#f8fafc' });
    }

    // 磁力（紅）與速度（綠）
    const half = MAG_HW + 0.012;
    // 白色襯底，讓箭頭在磁力線上也看得清楚
    const backing = (from, to) => api.strokeSegment(ctx, from, to, 'rgba(248,250,252,.92)', 8);
    if (p.closed && Math.abs(st.F) > 0.01 * S.fRef) {
      const len = Math.min(90, 14 + 70 * Math.abs(st.F) / S.fRef) / sc;
      const s = Math.sign(st.F);
      const from = P(zc, half), to = P(zc + s * len, half);
      backing(from, to); api.drawArrow(ctx, from.x, from.y, to.x, to.y, '#be123c', 1.1);
      text(ctx, '磁力', to.x + (vertical ? 8 : 0), to.y + (vertical ? 0 : -14), '#be123c', { size: 14, bold: true, align: vertical ? 'left' : 'center', halo: '#f8fafc' });
    }
    if (Math.abs(st.v) > 0.01) {
      const vRef = mode === 'drop' ? 2.4 : 1;
      const len = Math.min(95, 12 + 70 * Math.abs(st.v) / vRef) / sc;
      const s = Math.sign(st.v);
      const from = P(zc, -half), to = P(zc + s * len, -half);
      backing(from, to); api.drawArrow(ctx, from.x, from.y, to.x, to.y, '#15803d', 1.1);
      // 水平時把速度標在箭頭尾端外側，避免壓到線圈
      if (vertical) text(ctx, `v = ${Math.abs(st.v).toFixed(2)} m/s`, to.x - 8, to.y, '#15803d', { size: 14, bold: true, align: 'right', halo: '#f8fafc' });
      else text(ctx, `v = ${Math.abs(st.v).toFixed(2)} m/s`, from.x - s * 8, from.y, '#15803d', { size: 14, bold: true, align: s > 0 ? 'right' : 'left', halo: '#f8fafc' });
    }

    // 說明標籤（來拒去留）
    const approaching = st.v * (0 - zc) > 0;
    let msg;
    if (!p.closed && Math.abs(st.eps) > 0.02 * S.epsRef) msg = compact ? '斷路：有 ε，沒有電流與磁力' : '斷路：有感應電動勢，但沒有電流，也沒有磁力';
    else if (!Ion) msg = Math.abs(st.v) < 0.005 ? (compact ? '磁鐵靜止 → 沒有感應電流' : '磁鐵靜止：磁通量不變 → 沒有感應電流') : (compact ? '磁通量幾乎不變' : '磁通量幾乎不變 → 感應電流很小');
    else {
      const nearEnd = zc < 0 ? -1 : 1;
      const nearPole = nearEnd === Math.sign(st.I) ? 'N' : 'S';
      const magFace = (-nearEnd > 0) === (sgn > 0) ? 'N' : 'S';  // 磁鐵朝向線圈的那一端（磁鐵在 −x 側時為其 +x 端）
      const inside = Math.abs(zc) < L / 2;
      if (compact) {
        msg = approaching ? `來拒：近端感應 ${nearPole} 極，排斥 ${magFace} 極` : `去留：近端感應 ${nearPole} 極，吸引 ${magFace} 極`;
        if (inside) msg = approaching ? '來拒：感應磁場與磁鐵磁場反向' : '去留：感應磁場與磁鐵磁場同向';
      } else {
        msg = approaching
          ? `來拒：靠近 → 線圈近端感應出 ${nearPole} 極，排斥磁鐵的 ${magFace} 極`
          : `去留：遠離 → 線圈近端感應出 ${nearPole} 極，吸引磁鐵的 ${magFace} 極`;
        if (inside) msg = approaching ? '來拒：磁通量增加 → 感應磁場與磁鐵磁場反向' : '去留：磁通量減少 → 感應磁場與磁鐵磁場同向';
      }
    }
    api.drawSceneLabel(ctx, box.x + 10, box.y + 10, msg);
    const note = compact ? '示意：線圈畫 12 圈；慢動作' : '示意：線圈只畫 12 圈（實際 N 匝）；磁鐵視為磁偶極；忽略自感；慢動作播放';
    text(ctx, note, box.x + 12, box.y + box.h - 12, '#64748b', { size: 12 });

    // 能量（落下）
    if (mode === 'drop') drawEnergy(api, ctx, box, S, st, compact);
    ctx.restore();
  }

  function drawMagnet(ctx, P, zc, lane, sgn, ghost) {
    const halves = [[zc - MAG_LEN / 2, zc], [zc, zc + MAG_LEN / 2]];
    halves.forEach(([x0, x1], k) => {
      const isN = (k === 1) === (sgn > 0);
      const c = [P(x0, lane + MAG_HW), P(x1, lane + MAG_HW), P(x1, lane - MAG_HW), P(x0, lane - MAG_HW)];
      ctx.save();
      ctx.beginPath(); c.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
      if (ghost) {
        ctx.setLineDash([4, 3]); ctx.strokeStyle = isN ? 'rgba(190,18,60,.7)' : 'rgba(37,99,235,.7)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.fillStyle = isN ? 'rgba(190,18,60,.08)' : 'rgba(37,99,235,.08)'; ctx.fill();
      } else {
        ctx.fillStyle = isN ? '#be123c' : '#2563eb'; ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,.35)'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
      const m = P((x0 + x1) / 2, lane);
      text(ctx, isN ? 'N' : 'S', m.x, m.y + 1, ghost ? (isN ? '#be123c' : '#2563eb') : '#ffffff', { size: 14, bold: true, align: 'center' });
    });
  }

  function drawEnergy(api, ctx, box, S, st, compact) {
    const sim = S.main;
    // 落地之後動能被軟墊吸收：能量條停在落地前一刻
    const tE = Math.min(st.t, sim.tLand - sim.dt);
    const i = Math.max(0, Math.min(sim.t.length - 1, Math.floor(tE / sim.dt)));
    const dU = MAG_MASS * G * (sim.z[i] - DROP_Z0), K = 0.5 * MAG_MASS * sim.v[i] ** 2, Q = sim.heat[i];
    const maxU = MAG_MASS * G * (DROP_LAND - DROP_Z0);
    if (compact) {
      // 手機：兩條水平長條放在場景底部
      const x0 = box.x + 62, len = box.w - 80, y = box.y + box.h - 72, hb = 11;
      const toW = e => e / maxU * len;
      text(ctx, 'mgΔh', x0 - 6, y + hb / 2, '#2563eb', { size: 13, bold: true, align: 'right' });
      ctx.fillStyle = '#2563eb'; ctx.fillRect(x0, y, toW(dU), hb);
      text(ctx, 'K + 熱', x0 - 6, y + hb + 6 + hb / 2, '#1f2933', { size: 13, bold: true, align: 'right' });
      ctx.fillStyle = '#ea580c'; ctx.fillRect(x0, y + hb + 6, toW(K), hb);
      ctx.fillStyle = '#be123c'; ctx.fillRect(x0 + toW(K), y + hb + 6, toW(Q), hb);
      text(ctx, `位能減少 ${(dU * 1000).toFixed(1)} = 動能 ${(K * 1000).toFixed(1)} + 熱 ${(Q * 1000).toFixed(1)} mJ`, x0, y + 2 * hb + 18, '#475569', { size: 11 });
      return;
    }
    const bw = compact ? 26 : 34, gap = compact ? 12 : 18;
    const bx = box.x + box.w - (compact ? 118 : 160), top = box.y + 64, bh = compact ? 120 : 180;
    const toH = e => e / maxU * bh;
    text(ctx, '能量（mJ）', bx, top - 16, '#475569', { size: 13, bold: true });
    // 位能減少
    ctx.fillStyle = '#2563eb'; ctx.fillRect(bx, top + bh - toH(dU), bw, toH(dU));
    // 動能 + 焦耳熱
    const x2 = bx + bw + gap;
    ctx.fillStyle = '#ea580c'; ctx.fillRect(x2, top + bh - toH(K), bw, toH(K));
    ctx.fillStyle = '#be123c'; ctx.fillRect(x2, top + bh - toH(K) - toH(Q), bw, toH(Q));
    ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 1.5;
    ctx.strokeRect(bx - 0.5, top + bh - toH(dU) - 0.5, bw + 1, toH(dU) + 1);
    ctx.strokeRect(x2 - 0.5, top + bh - toH(K + Q) - 0.5, bw + 1, toH(K + Q) + 1);
    api.strokeSegment(ctx, { x: bx - 6, y: top + bh }, { x: x2 + bw + 6, y: top + bh }, '#94a3b8', 1);
    text(ctx, 'mgΔh', bx + bw / 2, top + bh + 12, '#2563eb', { size: 13, bold: true, align: 'center' });
    text(ctx, 'K + 熱', x2 + bw / 2, top + bh + 12, '#1f2933', { size: 13, bold: true, align: 'center' });
    const lines = [['#2563eb', `位能減少 ${(dU * 1000).toFixed(1)}`], ['#ea580c', `動能 K ${(K * 1000).toFixed(1)}`], ['#be123c', `電阻生熱 ${(Q * 1000).toFixed(1)}`]];
    lines.forEach(([c, s], k) => text(ctx, s, bx - 4, top + bh + 32 + k * 17, c, { size: 13, bold: true }));
  }

  // ---------- 圖表 ----------
  function drawGraphs(api, ctx, box, S, t, Iref, compact) {
    const showEps = api.$('lenz-show-eps').checked;
    const p = S.p, sim = S.main;
    const items = [
      { key: 'phi', title: `Φ_B–t（N 匝總磁通量，${mode === 'drop' || compact ? '向下' : '向右'}為正）`, unit: 'Wb', color: '#2563eb', ref: S.phiRef, sym: true },
      ...(showEps ? [{ key: 'eps', title: 'ε–t（感應電動勢）', unit: 'V', color: '#ca8a04', ref: S.epsRef }] : []),
      { key: 'I', title: p.closed ? 'I–t（感應電流）' : 'I–t（斷路：I = 0）', unit: 'A', color: '#ea580c', ref: Iref }
    ];
    const gap = 10, gh = (box.h - gap * (items.length - 1)) / items.length;
    items.forEach((it, k) => {
      const b = { x: box.x, y: box.y + k * (gh + gap), w: box.w, h: gh };
      plot(api, ctx, b, it, sim, t, S, compact);
    });
  }

  function plot(api, ctx, box, it, sim, t, S, compact) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    text(ctx, it.title, box.x + 10, box.y + 13, '#475569', { size: 13, bold: true });
    const left = box.x + (compact ? 58 : 66), right = box.x + box.w - 12;
    const top = box.y + 26, bottom = box.y + box.h - 20;
    const span = sim.span;
    const toX = tt => left + tt / span * (right - left);
    // 縱軸：磁通量依磁鐵方向取單邊；ε、I 取對稱
    let lo = -1.15 * it.ref, hi = 1.15 * it.ref;
    if (it.sym) { const s = S.p.m > 0 ? 1 : -1; lo = s > 0 ? -0.12 * it.ref : -1.15 * it.ref; hi = s > 0 ? 1.15 * it.ref : 0.12 * it.ref; }
    const toY = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    // 格線與刻度
    const ticks = it.sym ? [0, S.p.m > 0 ? it.ref : -it.ref] : [-it.ref, 0, it.ref];
    for (const v of ticks) {
      const y = toY(v);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, v === 0 ? '#94a3b8' : '#e2e8f0', 1);
      text(ctx, v === 0 ? '0' : withUnit(v, it.ref, it.unit, 2), left - 5, y, '#475569', { size: 13, align: 'right' });
    }
    const tStep = span > 1.5 ? 0.5 : 0.1;
    for (let tt = 0; tt <= span + 1e-9; tt += tStep) {
      const x = toX(tt);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#eef2f7', 1);
      if (!compact || Math.round(tt / tStep) % 2 === 0) text(ctx, tt.toFixed(1), x, bottom + 10, '#475569', { size: 11, align: 'center' });
    }
    text(ctx, 't（s）', left - 5, bottom + 10, '#475569', { size: 11, align: 'right' });
    ctx.strokeStyle = '#cbd5e1'; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.beginPath(); ctx.rect(left, top - 2, right - left, bottom - top + 4); ctx.clip();
    // 對照組（落下時另一種電路狀態）
    if (S.ghost && it.key !== 'I') {
      drawSeries(ctx, S.ghost, it.key, toX, toY, '#94a3b8', 1.3, [5, 4], 1, span);
    }
    // 全程（淡）＋ 已經走過的部分（實線）
    drawSeries(ctx, sim, it.key, toX, toY, it.color, 1.6, null, 0.25, span);
    drawSeries(ctx, sim, it.key, toX, toY, it.color, 2.4, null, 1, t);
    // 落下：標出兩個峰值（第二峰較高、較窄）
    if (mode === 'drop' && it.key !== 'phi' && (it.key === 'eps' || S.p.closed)) {
      const arr = sim[it.key];
      let iMin = 0, iMax = 0;
      arr.forEach((v, k) => { if (v < arr[iMin]) iMin = k; if (v > arr[iMax]) iMax = k; });
      const first = Math.min(iMin, iMax), second = Math.max(iMin, iMax);
      [[first, '第 1 峰', -1], [second, '第 2 峰', 1]].forEach(([k, name, side]) => {
        const v = arr[k];
        if (Math.abs(v) < 0.05 * it.ref) return;
        const px = toX(sim.t[k]), py = toY(v);
        const label = `${name} ${withUnit(v, it.ref, it.unit, 2)}`; ctx.font = `11px ${FONT}`;
        text(ctx, label, SIM_KIT.fitX(ctx, label, px + side * 7, side < 0 ? 'right' : 'left', toX(0) + 3, toX(span) - 3), py + (v > 0 ? 6 : -6), '#475569', { size: 11, halo: '#ffffff', align: side < 0 ? 'right' : 'left' });
      });
    }
    const i = Math.min(sim.t.length - 1, Math.round(t / sim.dt));
    const x = toX(t), y = toY(sim[it.key][i]);
    api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#64748b', 1, [3, 3]);
    ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
    ctx.restore();
    if (S.ghost && it.key === 'eps') text(ctx, `灰色虛線：${S.p.closed ? '斷路' : '閉合'}對照`, right - 4, box.y + 13, '#64748b', { size: 13, align: 'right' });
  }

  function drawSeries(ctx, sim, key, toX, toY, color, width, dash, alpha, tEnd) {
    const arr = sim[key], n = Math.min(arr.length, Math.floor(tEnd / sim.dt) + 1);
    if (n < 2) return;
    const step = Math.max(1, Math.floor(n / 700));
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.lineJoin = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i < n; i += step) { const x = toX(sim.t[i]), y = toY(arr[i]); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.lineTo(toX(sim.t[n - 1]), toY(arr[n - 1]));
    ctx.stroke();
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
