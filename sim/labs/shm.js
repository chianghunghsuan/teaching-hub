// 單擺與簡諧運動。
// 單擺：數值積分完整方程 θ'' = −(g/L) sin θ − (b/m) θ'（RK4，固定的內部小步長），不做小角度近似。
//   小角度週期 T₀ = 2π√(L/g)；真實週期 T = 4√(L/g) K(sin(θ₀/2)) = T₀ / AGM(1, cos(θ₀/2))（完全橢圓積分，以算術－幾何平均計算）。
// 彈簧振子：x'' = −(k/m) x − (b/m) x'，T = 2π√(m/k)；有阻尼時 ω_d = √(ω₀² − γ²)，γ = b/(2m)。
// 圖上單擺的「位置」用弧長 s = Lθ，速度 v = Lθ'，加速度用切向加速度 a = Lθ''。
(() => {
  const ID = 'shm';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { x: '#2563eb', v: '#15803d', a: '#7c3aed', F: '#be123c', K: '#ea580c', U: '#2563eb', E: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ink: '#1f2933', body: '#334155' };
  const SAMPLES_PER_PERIOD = 400;
  const SUBSTEPS = 4;

  let sim = null;       // 目前參數下的積分結果
  let lastApiTime = 0;

  function agm(a, b) {
    for (let i = 0; i < 30 && Math.abs(a - b) > 1e-15 * a; i += 1) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
    return (a + b) / 2;
  }

  function readParams(api) {
    const pend = api.$('shm-mode').value === 'pendulum';
    const P = {
      pend,
      L: api.number('shm-length'), th0: api.number('shm-angle') * Math.PI / 180, g: api.number('shm-g'),
      k: api.number('shm-k'), A: api.number('shm-amp'), m: api.number('shm-mass'), b: api.number('shm-damp')
    };
    P.w0 = pend ? Math.sqrt(P.g / P.L) : Math.sqrt(P.k / P.m);  // 小角度（或彈簧）角頻率
    P.T0 = 2 * Math.PI / P.w0;
    P.Ttrue = pend ? P.T0 / agm(1, Math.cos(P.th0 / 2)) : P.T0;
    P.gamma = P.b / (2 * P.m);
    P.overdamped = P.gamma >= P.w0;
    P.wd = P.overdamped ? 0 : Math.sqrt(P.w0 * P.w0 - P.gamma * P.gamma);
    // 參考圓用的角頻率：單擺無阻尼時用真實週期，讓參考點與擺同步
    P.wRef = P.b > 0 ? P.wd : 2 * Math.PI / P.Ttrue;
    P.Tref = P.b > 0 && !P.overdamped ? 2 * Math.PI / P.wd : P.Ttrue;
    P.amp = pend ? P.L * P.th0 : P.A;                                       // 位置振幅（弧長或位移）
    P.vmax = pend ? Math.sqrt(2 * P.g * P.L * (1 - Math.cos(P.th0))) : P.A * P.w0;
    P.amax = pend ? P.g * Math.sin(P.th0) : P.A * P.w0 * P.w0;
    P.E0 = pend ? P.m * P.g * P.L * (1 - Math.cos(P.th0)) : 0.5 * P.k * P.A * P.A;
    P.key = [pend, P.L, P.th0, P.g, P.k, P.A, P.m, P.b].join('|');
    return P;
  }

  function accel(P, q, w) {
    return P.pend ? -(P.g / P.L) * Math.sin(q) - (P.b / P.m) * w : -(P.k / P.m) * q - (P.b / P.m) * w;
  }
  function rk4(P, q, w, h) {
    const k1q = w, k1w = accel(P, q, w);
    const k2q = w + 0.5 * h * k1w, k2w = accel(P, q + 0.5 * h * k1q, w + 0.5 * h * k1w);
    const k3q = w + 0.5 * h * k2w, k3w = accel(P, q + 0.5 * h * k2q, w + 0.5 * h * k2w);
    const k4q = w + h * k3w, k4w = accel(P, q + h * k3q, w + h * k3w);
    return [q + h / 6 * (k1q + 2 * k2q + 2 * k3q + k4q), w + h / 6 * (k1w + 2 * k2w + 2 * k3w + k4w)];
  }
  function sampleOf(P, t, q, w) {
    const a = accel(P, q, w);
    const pos = P.pend ? P.L * q : q, vel = P.pend ? P.L * w : w, acc = P.pend ? P.L * a : a;
    return { t, q, pos, vel, acc, K: 0.5 * P.m * vel * vel, U: P.pend ? P.m * P.g * P.L * (1 - Math.cos(q)) : 0.5 * P.k * q * q };
  }

  function newSim(P, tStart) {
    const q0 = P.pend ? P.th0 : P.A;
    const dt = P.T0 / SAMPLES_PER_PERIOD;
    return { key: P.key, P, tStart, dt, first: 0, samples: [sampleOf(P, 0, q0, 0)], q: q0, w: 0 };
  }
  // 積分到本地時間 tNeed（樣本間隔 dt，每個樣本內含 SUBSTEPS 個 RK4 小步）
  function extend(S, tNeed) {
    const P = S.P, h = S.dt / SUBSTEPS;
    let guard = 0;
    while ((S.first + S.samples.length - 1) * S.dt < tNeed && guard < 200000) {
      for (let i = 0; i < SUBSTEPS; i += 1) [S.q, S.w] = rk4(P, S.q, S.w, h);
      S.samples.push(sampleOf(P, (S.first + S.samples.length) * S.dt, S.q, S.w));
      guard += 1;
    }
  }
  function trim(S, tKeep) {
    const drop = Math.floor(tKeep / S.dt) - S.first - 2;
    if (drop > 2000) { S.samples.splice(0, drop); S.first += drop; }
  }
  function at(S, t) {
    const u = t / S.dt - S.first;
    const i = Math.max(0, Math.min(S.samples.length - 2, Math.floor(u)));
    const f = Math.max(0, Math.min(1, u - i));
    const a = S.samples[i], b = S.samples[i + 1] || a;
    const o = {};
    for (const key of ['q', 'pos', 'vel', 'acc', 'K', 'U']) o[key] = a[key] + (b[key] - a[key]) * f;
    return o;
  }

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function arrow(api, ctx, x, y, dx, dy, color, label) {
    if (Math.hypot(dx, dy) < 4) return;
    api.drawArrow(ctx, x, y, x + dx, y + dy, color, 1.1);
    if (label) {
      const n = Math.hypot(dx, dy);
      text(ctx, label, x + dx + 9 * dx / n, y + dy + 9 * dy / n, color, 13, dx >= 0 ? 'left' : 'right', 'middle', 'bold ');
    }
  }
  function niceStep(span, target) {
    const raw = span / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  function syncVisibility(api) {
    const pend = api.$('shm-mode').value === 'pendulum';
    document.querySelectorAll('#panel-shm [data-shm]').forEach(el => { el.hidden = el.dataset.shm !== (pend ? 'pendulum' : 'spring'); });
  }

  // ---------- 場景：單擺 ----------
  function drawPendulum(api, ctx, P, st, r, tl, compact) {
    const showVec = api.$('shm-vectors').checked;
    const showF = api.$('shm-force').checked;
    const spanAngle = Math.max(P.th0, 22 * Math.PI / 180);
    const Lpx = Math.max(60, Math.min(r.h - (compact ? 70 : 130), (r.w / 2 - 40) / Math.sin(spanAngle)));
    // 擺長較短（大角度時受寬度限制）時，把整個擺往下移，畫面上下較平衡
    const pivot = { x: r.x + r.w / 2, y: r.y + (compact ? 24 : 60) + Math.max(0, (r.h - 130 - Lpx) * 0.45) };
    // 天花板
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(pivot.x - 70, pivot.y - 12, 140, 8);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    for (let i = -66; i < 70; i += 10) { ctx.beginPath(); ctx.moveTo(pivot.x + i, pivot.y - 12); ctx.lineTo(pivot.x + i - 8, pivot.y - 20); ctx.stroke(); }
    // 平衡位置與振幅弧
    api.strokeSegment(ctx, pivot, { x: pivot.x, y: pivot.y + Lpx + 26 }, '#94a3b8', 1, [5, 5]);
    ctx.save(); ctx.setLineDash([3, 5]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(pivot.x, pivot.y, Lpx, Math.PI / 2 - P.th0, Math.PI / 2 + P.th0); ctx.stroke(); ctx.restore();

    // 小角度近似擺（虛線）：θ = θ₀ e^(−γt) cos(ω t)
    if (api.$('shm-ghost').checked && !P.overdamped) {
      const wG = P.b > 0 ? P.wd : P.w0;
      const qg = P.th0 * Math.exp(-P.gamma * tl) * (Math.cos(wG * tl) + (P.b > 0 ? P.gamma / wG * Math.sin(wG * tl) : 0));
      const gb = { x: pivot.x + Lpx * Math.sin(qg), y: pivot.y + Lpx * Math.cos(qg) };
      api.strokeSegment(ctx, pivot, gb, '#94a3b8', 1.5, [6, 5]);
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(gb.x, gb.y, 13, 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
    }

    const q = st.q;
    const bob = { x: pivot.x + Lpx * Math.sin(q), y: pivot.y + Lpx * Math.cos(q) };
    api.strokeSegment(ctx, pivot, bob, '#475569', 2);
    ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 4, 0, 2 * Math.PI); ctx.fill();
    // 擺長標示
    const mid = { x: (pivot.x + bob.x) / 2, y: (pivot.y + bob.y) / 2 };
    text(ctx, `L = ${P.L.toFixed(2)} m`, mid.x + (q >= 0 ? -10 : 10), mid.y, C.axis, 13, q >= 0 ? 'right' : 'left');
    // 角度
    text(ctx, `θ = ${(q * 180 / Math.PI).toFixed(1)}°`, pivot.x + 10, pivot.y + 38, C.ink, 13, 'left', 'middle', 'bold ');

    const tan = { x: Math.cos(q), y: -Math.sin(q) };      // 往 θ 增加方向的切線
    const rad = { x: Math.sin(q), y: Math.cos(q) };       // 由支點指向擺錘
    const scale = Math.min(80, r.w * 0.16);
    if (showF) {
      // 重力 mg 分解：沿繩方向 mg cosθ（與張力抵消一部分）、切線方向 −mg sinθ 為回復力
      const g = compact ? 40 : 56;
      arrow(api, ctx, bob.x, bob.y, 0, g, '#64748b', 'mg');
      const Ft = -Math.sin(q) * g;
      const off = { x: -rad.x * 24, y: -rad.y * 24 }; // 畫在擺錘內側（靠支點），與 a 平行並列
      arrow(api, ctx, bob.x + off.x, bob.y + off.y, tan.x * Ft, tan.y * Ft, C.F, 'F回復');
    }
    if (showVec) {
      const vlen = scale * st.vel / P.vmax;
      const alen = scale * st.acc / Math.max(P.amax, 1e-9);
      const off = { x: rad.x * 24, y: rad.y * 24 }; // a 畫在擺錘外側
      arrow(api, ctx, bob.x, bob.y, tan.x * vlen, tan.y * vlen, C.v, 'v');
      arrow(api, ctx, bob.x + off.x, bob.y + off.y, tan.x * alen, tan.y * alen, C.a, 'a');
    }
    ctx.fillStyle = C.body;
    ctx.beginPath(); ctx.arc(bob.x, bob.y, 13, 0, 2 * Math.PI); ctx.fill();
    text(ctx, 'm', bob.x, bob.y, '#ffffff', 13, 'center', 'middle', 'bold ');
    if (api.$('shm-ghost').checked && !compact) text(ctx, '虛線擺：小角度近似 θ₀cos(ω₀t)', r.x + 6, r.y + 10, C.axis, 12);
    if (showF && !compact) text(ctx, '紅：回復力 mg sinθ（重力的切線分量）', r.x + 6, r.y + 28, C.F, 12);
  }

  // ---------- 場景：彈簧振子 ----------
  function drawSpring(api, ctx, P, st, r) {
    const showVec = api.$('shm-vectors').checked;
    const showF = api.$('shm-force').checked;
    const trackY = r.y + Math.max(150, r.h * 0.6);
    const wallX = r.x + 18;
    const eqX = r.x + r.w * 0.56;
    const bw = 48, bh = 42;
    const scale = (eqX - wallX - bw / 2 - 40) / 0.42; // px / m，振幅上限 0.40 m 仍不會撞牆
    const bx = eqX + st.pos * scale;
    // 牆與地面
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(wallX - 10, trackY - 90, 10, 100);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(wallX - 10, trackY, r.w - 16, 6);
    text(ctx, '光滑水平面', r.x + r.w - 10, trackY + 18, C.axis, 12, 'right');
    // 平衡位置與 ±A
    api.strokeSegment(ctx, { x: eqX, y: trackY - 110 }, { x: eqX, y: trackY + 10 }, '#94a3b8', 1, [5, 5]);
    text(ctx, 'x = 0', eqX, trackY + 30, C.axis, 12, 'center');
    for (const s of [-1, 1]) {
      const xx = eqX + s * P.A * scale;
      api.strokeSegment(ctx, { x: xx, y: trackY - 70 }, { x: xx, y: trackY + 6 }, '#cbd5e1', 1, [3, 4]);
      text(ctx, s > 0 ? '+A' : '−A', xx, trackY + 30, C.axis, 12, 'center');
    }
    // 彈簧（鋸齒）
    const sx0 = wallX, sx1 = bx - bw / 2, sy = trackY - bh / 2;
    const coils = 14;
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(sx0 + 12, sy);
    for (let i = 0; i < coils; i += 1) {
      const xa = sx0 + 12 + (sx1 - sx0 - 24) * (i + 0.5) / coils;
      ctx.lineTo(xa, sy + (i % 2 ? 11 : -11));
    }
    ctx.lineTo(sx1 - 12, sy); ctx.lineTo(sx1, sy); ctx.stroke();
    // 木塊
    ctx.fillStyle = C.body;
    ctx.fillRect(bx - bw / 2, trackY - bh, bw, bh);
    text(ctx, 'm', bx, trackY - bh / 2, '#ffffff', 14, 'center', 'middle', 'bold ');
    const vs = Math.min(90, r.w * 0.17);
    // 向量疊在木塊上方：回復力（紅）、加速度（紫）、速度（綠）
    if (showF) arrow(api, ctx, bx, trackY - bh - 14, vs * st.acc / P.amax, 0, C.F, 'F = −kx');
    if (showVec) {
      arrow(api, ctx, bx, trackY - bh - 38, vs * st.acc / P.amax, 0, C.a, 'a');
      arrow(api, ctx, bx, trackY - bh - 62, vs * st.vel / P.vmax, 0, C.v, 'v');
    }
    text(ctx, `x = ${st.pos >= 0 ? '+' : '−'}${Math.abs(st.pos).toFixed(3)} m`, bx, trackY - bh - 88, C.x, 13, 'center', 'middle', 'bold ');
  }

  function drawEnergy(ctx, P, st, r) {
    text(ctx, '力學能', r.x, r.y + 8, C.ink, 13, 'left', 'middle', 'bold ');
    const rows = [['動能 K', st.K, C.K], ['位能 U', st.U, C.U], ['總能 E', st.K + st.U, C.E]];
    const bx = r.x + 58, bw = r.w - 58 - 70;
    rows.forEach(([name, val, color], i) => {
      const y = r.y + 24 + i * 22;
      text(ctx, name, r.x, y + 7, color, 13);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, y, bw, 14);
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, y + 0.5, bw - 1, 13);
      ctx.fillStyle = color; ctx.fillRect(bx + 1, y + 1, Math.max(0, (bw - 2) * val / P.E0), 12);
      text(ctx, `${val.toFixed(val < 0.1 ? 4 : 3)} J`, bx + bw + 6, y + 7, C.ink, 12);
    });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>單擺與簡諧運動</h2>
  <p class="module-copy">回復力與位移成正比且反向（<span data-latex="F=-kx"></span>）時，物體做簡諧運動，週期與振幅無關。單擺的回復力是 <span data-latex="mg\sin\theta"></span>，只有小角度時才近似正比於位移；這裡直接積分完整方程，可以看到大角度時週期變長。</p></div>
  <div class="legend" aria-label="簡諧運動圖例">
    <span class="blue"><i class="dot"></i>位移 x</span>
    <span class="green"><i class="dot"></i>速度 v</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span class="red"><i class="dot"></i>回復力</span>
    <span class="orange"><i class="dot"></i>動能</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="shm-b1">週期<small></small></div>
  <div class="badge" id="shm-b2">真實週期<small></small></div>
  <div class="badge" id="shm-b3">差異<small></small></div>
  <div class="badge" id="shm-b4">力學能<small></small></div>
</div>
<div class="plot-wrap"><canvas id="shm-canvas" role="img" aria-label="單擺或彈簧振子的動畫，旁邊是位移、速度、加速度對時間的圖與共同的時間游標，以及動能、位能、總能的長條。"></canvas></div>
<div class="controls">
  <div class="control"><label for="shm-mode">系統</label>
    <select id="shm-mode"><option value="pendulum" selected>單擺</option><option value="spring">彈簧振子</option></select></div>
  <div class="control" data-shm="pendulum"><label for="shm-length">擺長 L：<span id="shm-length-out">1.00 m</span></label>
    <input id="shm-length" type="range" min="0.2" max="2" step="0.05" value="1"></div>
  <div class="control" data-shm="pendulum"><label for="shm-angle">振幅 θ₀：<span id="shm-angle-out">10°</span></label>
    <input id="shm-angle" type="range" min="1" max="80" step="1" value="10"></div>
  <div class="control" data-shm="pendulum"><label for="shm-g">重力加速度 g：<span id="shm-g-out">9.8 m/s²</span></label>
    <input id="shm-g" type="range" min="1.6" max="20" step="0.1" value="9.8"></div>
  <div class="control" data-shm="spring" hidden><label for="shm-k">彈力常數 k：<span id="shm-k-out">20 N/m</span></label>
    <input id="shm-k" type="range" min="5" max="100" step="1" value="20"></div>
  <div class="control" data-shm="spring" hidden><label for="shm-amp">振幅 A：<span id="shm-amp-out">0.20 m</span></label>
    <input id="shm-amp" type="range" min="0.05" max="0.4" step="0.01" value="0.2"></div>
  <div class="control"><label for="shm-mass">質量 m：<span id="shm-mass-out">1.0 kg</span></label>
    <input id="shm-mass" type="range" min="0.2" max="5" step="0.1" value="1"></div>
  <div class="control"><label for="shm-damp">阻尼係數 b：<span id="shm-damp-out">0 kg/s</span></label>
    <input id="shm-damp" type="range" min="0" max="2" step="0.05" value="0"></div>
  <div class="control"><label for="shm-speed">播放速度：<span id="shm-speed-out">1.00x</span></label>
    <input id="shm-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="shm-p-small">小角度單擺</button>
  <button type="button" class="preset" id="shm-p-large">大角度單擺（60°）</button>
  <button type="button" class="preset" id="shm-p-spring">彈簧振子</button>
  <button type="button" class="preset" id="shm-p-damped">有阻尼</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="shm-vectors" checked>顯示 v、a 向量</label>
  <label class="check"><input type="checkbox" id="shm-force" checked>顯示回復力（紅）</label>
  <label class="check"><input type="checkbox" id="shm-circle" checked>顯示參考圓 x = A cos ωt</label>
  <label class="check" data-shm="pendulum"><input type="checkbox" id="shm-ghost" checked>顯示小角度近似擺（虛線）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看彈簧振子：游標停在 x 最大處時 v = 0、a 最負；x 回到 0 時 v 最大、a = 0。所以 v 比 x 超前 1/4 週期（90°），a 與 x 永遠反向（180°）。左邊參考圓上的點等速轉動，它的鉛直投影正好就是 x = A cos ωt。</p>
  <p><strong>單擺：</strong>按「大角度單擺（60°）」，比較實線擺與虛線的小角度近似擺：真實擺逐漸落後，週期約長 7%。因為回復力是 mg sinθ，sinθ &lt; θ，大角度時回復力比正比關係小。調質量 m：週期不變。</p>
  <p><strong>能量：</strong>沒有阻尼時動能、位能互相轉換，總能固定；加上阻尼後總能逐漸減少，振幅變小，週期略變長。</p>
</section>
<style>#shm-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#shm-canvas{height:640px;min-height:600px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'shm-p-small': () => { set('shm-mode', 'pendulum'); set('shm-length', 1); set('shm-angle', 10); set('shm-g', 9.8); set('shm-mass', 1); set('shm-damp', 0); },
        'shm-p-large': () => { set('shm-mode', 'pendulum'); set('shm-length', 1); set('shm-angle', 60); set('shm-g', 9.8); set('shm-mass', 1); set('shm-damp', 0); api.$('shm-ghost').checked = true; },
        'shm-p-spring': () => { set('shm-mode', 'spring'); set('shm-k', 20); set('shm-amp', 0.2); set('shm-mass', 1); set('shm-damp', 0); },
        'shm-p-damped': () => { set('shm-mode', 'spring'); set('shm-k', 20); set('shm-amp', 0.2); set('shm-mass', 1); set('shm-damp', 0.4); }
      };
      const mark = id => document.querySelectorAll('#panel-shm .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); mark(id); syncVisibility(api); sim = null; api.redraw(); });
      }
      api.$('shm-mode').addEventListener('change', () => { syncVisibility(api); mark(null); });
      for (const id of ['shm-length', 'shm-angle', 'shm-g', 'shm-k', 'shm-amp', 'shm-mass', 'shm-damp']) api.$(id).addEventListener('input', () => mark(null));
      syncVisibility(api);
    },

    playback(api) { return api.number('shm-speed'); },

    reset() { sim = null; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (now < lastApiTime) sim = null;       // 重設時間
      lastApiTime = now;
      if (!sim || sim.key !== P.key) sim = newSim(P, now); // 參數改變：從振幅處重新釋放
      const tl = Math.max(0, now - sim.tStart);

      // 時間視窗約 2.5 個週期；游標在 60% 處，右側淡色是之後的運動
      const W = 2.5 * (P.overdamped ? P.T0 : P.Tref);
      const tw0 = Math.max(0, tl - 0.6 * W);
      extend(sim, tw0 + W);
      trim(sim, tw0);
      const st = at(sim, tl);

      // 輸出文字
      api.setText('shm-length-out', `${P.L.toFixed(2)} m`);
      api.setText('shm-angle-out', `${Math.round(P.th0 * 180 / Math.PI)}°`);
      api.setText('shm-g-out', `${P.g.toFixed(1)} m/s²`);
      api.setText('shm-k-out', `${P.k.toFixed(0)} N/m`);
      api.setText('shm-amp-out', `${P.A.toFixed(2)} m`);
      api.setText('shm-mass-out', `${P.m.toFixed(1)} kg`);
      api.setText('shm-damp-out', `${P.b.toFixed(2)} kg/s`);
      api.setText('shm-speed-out', `${api.number('shm-speed').toFixed(2)}x`);

      const E = st.K + st.U;
      const lost = P.E0 > 0 ? (1 - E / P.E0) * 100 : 0;
      const energyBadge = `力學能 E = ${E.toFixed(E < 0.1 ? 4 : 3)} J<small>${P.b > 0 ? `有阻尼：已損失 ${lost.toFixed(1)}%` : '無阻尼：K + U 守恆'}</small>`;
      if (P.pend) {
        api.$('shm-b1').innerHTML = `小角度週期 T₀ = ${P.T0.toFixed(3)} s<small>${api.math('T_0=2\\pi\\sqrt{L/g}')}　與 m 無關</small>`;
        api.$('shm-b2').innerHTML = `真實週期 T = ${P.Ttrue.toFixed(3)} s<small>${api.math('T=\\dfrac{T_0}{\\mathrm{AGM}(1,\\cos\\frac{\\theta_0}{2})}')}　完全橢圓積分</small>`;
        const diff = (P.Ttrue / P.T0 - 1) * 100;
        api.$('shm-b3').innerHTML = `差異 = +${diff.toFixed(diff < 1 ? 2 : 1)}%<small>${P.b > 0 ? '（無阻尼時）' : ''}振幅越大，T 比 T₀ 長越多</small>`;
      } else {
        api.$('shm-b1').innerHTML = `週期 T = ${P.T0.toFixed(3)} s<small>${api.math('T=2\\pi\\sqrt{m/k}')}　與振幅無關</small>`;
        api.$('shm-b2').innerHTML = P.b > 0
          ? (P.overdamped ? `過阻尼：不再來回振動<small>${api.math('\\gamma=b/2m\\ge\\omega_0')}</small>`
            : `阻尼週期 T′ = ${(2 * Math.PI / P.wd).toFixed(3)} s<small>${api.math('\\omega_d=\\sqrt{\\omega_0^2-\\gamma^2},\\ \\gamma=b/2m')}</small>`)
          : `角頻率 ω = ${P.w0.toFixed(2)} rad/s<small>${api.math('\\omega=\\sqrt{k/m}=2\\pi/T')}</small>`;
        api.$('shm-b3').innerHTML = `最大速率 = ${P.vmax.toFixed(2)} m/s<small>${api.math('v_{\\max}=A\\omega,\\ a_{\\max}=A\\omega^2')} = ${P.amax.toFixed(2)} m/s²</small>`;
      }
      api.$('shm-b4').innerHTML = energyBadge;

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('shm-canvas'));
      api.clearCanvas(ctx, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      const compact = w < 680;
      const showCircle = api.$('shm-circle').checked && !P.overdamped;

      let scene, energyR, gArea;
      if (compact) {
        scene = { x: 8, y: 8, w: w - 16, h: h * 0.36 };
        energyR = { x: 14, y: scene.y + scene.h + 4, w: w - 28, h: 86 };
        gArea = { x: 8, y: energyR.y + energyR.h + 6, w: w - 16, h: h - (energyR.y + energyR.h + 6) - 28 };
      } else {
        const sw = Math.min(460, w * 0.38);
        scene = { x: 12, y: 12, w: sw, h: h - 130 };
        energyR = { x: 24, y: h - 104, w: sw - 24, h: 90 };
        gArea = { x: sw + 28, y: 16, w: w - sw - 44, h: h - 48 };
      }
      if (P.pend) drawPendulum(api, ctx, P, st, scene, tl, compact);
      else drawSpring(api, ctx, P, st, scene);
      drawEnergy(ctx, P, st, energyR);

      // ---------- x–t、v–t、a–t ----------
      const gap = compact ? 8 : 12;
      const ph = (gArea.h - 2 * gap) / 3;
      const circleR = (ph / 2 - 6) / 1.15;
      const circW = showCircle ? 2 * circleR + (compact ? 16 : 26) : 0;
      const gx = gArea.x + circW + (compact ? 0 : 8);
      const gw = gArea.x + gArea.w - gx;
      const rows = [
        { key: 'pos', color: C.x, range: P.amp * 1.15, name: P.pend ? 's = Lθ（m）' : 'x（m）', unit: 'm' },
        { key: 'vel', color: C.v, range: Math.max(P.vmax, 1e-6) * 1.15, name: 'v（m/s）', unit: 'm/s' },
        { key: 'acc', color: C.a, range: Math.max(P.amax, 1e-6) * 1.15, name: P.pend ? 'a 切向（m/s²）' : 'a（m/s²）', unit: 'm/s²' }
      ].map((row, i) => ({ ...row, r: { x: gx, y: gArea.y + i * (ph + gap), w: gw, h: ph } }));
      const TX = t => gx + gw * (t - tw0) / W;
      const cursorX = TX(tl);
      const samples = sim.samples;
      const i0 = Math.max(0, Math.floor(tw0 / sim.dt) - sim.first);
      const i1 = Math.min(samples.length - 1, Math.ceil((tw0 + W) / sim.dt) - sim.first);

      // 位移最大的時刻（淡藍虛線，貫穿三張圖）：此時 v = 0、a 最負
      const peaks = [];
      for (let i = Math.max(i0, 1); i < i1; i += 1) {
        const s = samples[i];
        if (s.pos > samples[i - 1].pos && s.pos >= samples[i + 1].pos && s.pos > 0) peaks.push(s.t);
      }

      const step = niceStep(W, compact ? 4 : 8);
      rows.forEach(row => {
        const r = row.r;
        panel(ctx, r);
        ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
        for (let t = Math.ceil(tw0 / step) * step; t <= tw0 + W; t += step) {
          const x = Math.round(TX(t)) + 0.5;
          ctx.beginPath(); ctx.moveTo(x, r.y + 1); ctx.lineTo(x, r.y + r.h - 1); ctx.stroke();
        }
        const mid = r.y + r.h / 2;
        ctx.strokeStyle = '#94a3b8';
        ctx.beginPath(); ctx.moveTo(r.x, mid); ctx.lineTo(r.x + r.w, mid); ctx.stroke();
        ctx.save();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(37,99,235,.35)';
        for (const t of peaks) { const x = TX(t); ctx.beginPath(); ctx.moveTo(x, r.y + 1); ctx.lineTo(x, r.y + r.h - 1); ctx.stroke(); }
        ctx.restore();
        // 曲線：游標之前實線，之後淡色（確定性的方程，之後的運動也已算出）
        const Y = v => mid - (r.h / 2) * v / row.range;
        ctx.save();
        ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
        for (const past of [true, false]) {
          ctx.beginPath();
          let started = false;
          for (let i = i0; i <= i1; i += 1) {
            const s = samples[i];
            if (past ? s.t > tl + sim.dt : s.t < tl - sim.dt) continue;
            const x = TX(s.t), y = Y(s[row.key]);
            if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
          }
          ctx.strokeStyle = row.color;
          ctx.globalAlpha = past ? 1 : 0.25;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = row.color;
        ctx.beginPath(); ctx.arc(cursorX, Y(st[row.key]), 4.5, 0, 2 * Math.PI); ctx.fill();
        const val = st[row.key];
        const label = `${row.name}　${val >= 0 ? '+' : '−'}${Math.abs(val).toFixed(3)}`;
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillStyle = 'rgba(255,255,255,.88)';
        ctx.fillRect(r.x + 3, r.y + 3, ctx.measureText(label).width + 10, 19);
        text(ctx, label, r.x + 8, r.y + 13, row.color, 13, 'left', 'middle', 'bold ');
      });
      // 共同時間游標
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cursorX, rows[0].r.y); ctx.lineTo(cursorX, rows[2].r.y + rows[2].r.h); ctx.stroke();
      // 時間軸
      const bottom = rows[2].r.y + rows[2].r.h;
      for (let t = Math.ceil(tw0 / step) * step; t <= tw0 + W + 1e-9; t += step) {
        const x = TX(t);
        if (x < gx + 10 || x > gx + gw - 44) continue;
        text(ctx, t.toFixed(step < 1 ? 1 : 0), x, bottom + 11, C.axis, 12, 'center');
      }
      text(ctx, 't（s）', gx + gw, bottom + 11, C.axis, 12, 'right');
      if (!compact) text(ctx, '藍色虛線：x 最大的時刻，此時 v = 0、a 最負 → v 超前 x 90°，a 與 x 反相', gx, bottom + 27, C.axis, 12);

      // 參考圓：等速圓周運動的鉛直投影 = A cos ωt（有阻尼時半徑以 e^(−γt) 縮小）
      if (showCircle) {
        const r0 = rows[0].r;
        const cx = gArea.x + circleR + (compact ? 4 : 8);
        const cy = r0.y + r0.h / 2;
        const scaleR = (r0.h / 2) / rows[0].range; // 與 x–t 圖同一個縱軸比例
        const Rnow = P.amp * Math.exp(-P.gamma * tl) * scaleR;
        const R0 = P.amp * scaleR;
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy, R0, 0, 2 * Math.PI); ctx.stroke();
        ctx.strokeStyle = C.x; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, Rnow, 0, 2 * Math.PI); ctx.stroke();
        const ang = P.wRef * tl;
        const pt = { x: cx - Rnow * Math.sin(ang), y: cy - Rnow * Math.cos(ang) };
        api.strokeSegment(ctx, { x: cx, y: cy }, pt, C.x, 1.5);
        api.strokeSegment(ctx, pt, { x: cursorX, y: pt.y }, C.x, 1, [4, 4], 0.7);
        ctx.fillStyle = C.x; ctx.beginPath(); ctx.arc(pt.x, pt.y, 5, 0, 2 * Math.PI); ctx.fill();
        text(ctx, '參考圓', cx, r0.y + r0.h + (compact ? 4 : 8), C.axis, 12, 'center', 'top');
        text(ctx, 'ωt', cx + 4, cy + 12, C.axis, 12, 'left');
        if (!compact) text(ctx, `ω = ${P.wRef.toFixed(2)} rad/s`, cx, r0.y + r0.h + 24, C.axis, 12, 'center', 'top');
      }
    }
  };
})();
