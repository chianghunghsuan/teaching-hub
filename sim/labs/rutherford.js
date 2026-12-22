// 拉塞福散射：α 粒子打金箔。
// 物理模型（點電荷庫侖斥力，非相對論）：
//   正面碰撞最近距離 d₀ = kZ₁Z₂e²/K，ke² = 1.44 MeV·fm；Z₁ = 2（α），Z₂ = 原子序。
//   撞擊參數 b 的軌跡是雙曲線（原子核在外側焦點）：半長軸 a = d₀/2、半短軸 = b、離心率 ε = √(1 + (2b/d₀)²)，
//   散射角 tan(θ/2) = d₀/(2b)，最近距離 r_min = (d₀/2)(1 + ε)。
//   參數式（以原子核為原點、近核點方向為 −X）：X = −a(cosh F + ε)、Y = b sinh F，r = a(ε cosh F + 1)，
//   時間 t = (a/v∞)(ε sinh F + F)（斥力版的克卜勒方程式），所以所有粒子在遠處速率都相同。
//   薄箔中撞擊參數在面積上均勻分布（b ≤ B_MAX，B_MAX 代表示意的箔厚度），
//   所以 θ 以上的比例 = (d₀/2B_MAX)² cot²(θ/2)，每單位立體角的計數 ∝ 1/sin⁴(θ/2)（拉塞福公式）。
//   湯姆森模型：正電荷散布在整個原子裡，電場弱，每顆 α 經過許多原子後只累積約 1° 的小偏折（瑞利分布，σ = 1°）。
// 比例：近看圖中原子核、d₀ 依真實 fm 比例；箔片實驗圖與箔厚度為示意。
(() => {
  const ID = 'rutherford';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const KE2 = 1.44;            // MeV·fm
  const Z1 = 2;
  const B_MAX = 2000;          // fm：示意箔厚度（5 MeV α 打金箔時，約 1/7700 偏折超過 90°）
  const THOMSON_SIGMA = 1 * DEG;
  const RATE = 5000;           // 每秒（模擬時間）打到箔上的 α 數
  const SEED_N = 1e6;          // 換參數時，先用統計抽樣補上這麼多顆，直方圖一開始就有形狀
  const BIN = 5;               // 直方圖每格 5°
  const NBIN = 36;
  const FOILS = {
    Au: { Z: 79, A: 197, name: '金' }, Ag: { Z: 47, A: 108, name: '銀' },
    Cu: { Z: 29, A: 63.5, name: '銅' }, Al: { Z: 13, A: 27, name: '鋁' }
  };
  const B_LIST = [2, 10, 20, 35, 55, 80, 120];      // fm：近看圖中畫出的撞擊參數（上下各一組）
  const C = { alpha: '#2563eb', alphaFaint: 'rgba(37,99,235,.32)', nucleus: '#ca8a04', d0: '#7c3aed', force: '#be123c',
    theory: '#ea580c', ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b' };

  const hist = new Float64Array(NBIN);
  let total = 0, key = '', lastTime = 0, carry = 0;
  let flashes = [];            // { ang（有正負號的散射角，rad）, t }
  let visuals = [];            // 箔片圖中飛行的 α：{ ang, t }
  let visCarry = 0;
  let pathCache = { key: '', paths: [] };
  let flashColor = '#22c55e';

  // ---------- 小工具 ----------
  function panel(ctx, r, title) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
    if (title) text(ctx, title, r.x + 12, r.y + 10, C.axis, 13, 'left', 'top', '700 ');
    ctx.restore();
  }
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function haloText(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '700 ') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  const fmtInt = n => Math.round(n).toLocaleString('en-US');
  function fmtFrac(f) {
    if (!(f > 0)) return '0';
    if (f >= 0.01) return `${(f * 100).toFixed(1)}%`;
    return `1/${fmtInt(1 / f)}`;
  }
  function gaussian() { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * Math.random()); }
  function poisson(lambda) {
    if (lambda <= 0) return 0;
    if (lambda > 40) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * gaussian()));
    const L = Math.exp(-lambda); let k = 0, p = 1;
    do { k++; p *= Math.random(); } while (p > L);
    return k - 1;
  }

  function params(api) {
    const K = api.number('rutherford-k');
    const foil = FOILS[api.$('rutherford-foil').value] || FOILS.Au;
    const model = api.$('rutherford-model').value;
    const d0 = KE2 * Z1 * foil.Z / K;                       // fm
    const R = 1.2 * Math.cbrt(foil.A);                      // 原子核半徑（fm）
    return { K, foil, model, d0, R, b: api.number('rutherford-b') };
  }

  // 散射角在 [θ1, θ2] 之間的機率（每顆 α）
  function binProb(P, t1, t2) {
    if (P.model === 'thomson') {
      const s2 = 2 * THOMSON_SIGMA * THOMSON_SIGMA;
      return Math.exp(-t1 * t1 / s2) - Math.exp(-t2 * t2 / s2);
    }
    const cot2 = t => t <= 0 ? Infinity : 1 / Math.tan(t / 2) ** 2;
    const k = (P.d0 / (2 * B_MAX)) ** 2;
    return Math.min(1, k * cot2(t1)) - Math.min(1, k * cot2(t2));
  }
  function sampleTheta(P) {
    const u = 1 - Math.random();
    if (P.model === 'thomson') return THOMSON_SIGMA * Math.sqrt(-2 * Math.log(u));
    const b = B_MAX * Math.sqrt(u);
    return 2 * Math.atan(P.d0 / (2 * b));
  }
  // 一次加入很多顆：每格用卜瓦松分布抽樣（與逐顆模擬統計上相同，但瞬間完成）
  function addBulk(P, n) {
    // 大角度各格用卜瓦松抽樣；其餘（絕大多數）都落在 0–5° 那一格，總數保持 n
    let rest = n;
    for (let i = 1; i < NBIN; i++) { const k = poisson(n * binProb(P, i * BIN * DEG, (i + 1) * BIN * DEG)); hist[i] += k; rest -= k; }
    hist[0] += Math.max(0, rest);
    total += n;
  }
  function addOne(P, now) {
    const th = Math.min(Math.PI, sampleTheta(P));
    hist[Math.min(NBIN - 1, Math.floor(th / DEG / BIN))]++;
    total++;
    if (th > 4 * DEG && flashes.length < 900) flashes.push({ ang: th * (Math.random() < .5 ? 1 : -1), t: now });
  }
  function clearCounts() { hist.fill(0); total = 0; flashes = []; visuals = []; }

  // ---------- 雙曲線軌跡 ----------
  function hyperPoint(F, a, ecc, b, theta, sgn) {
    const X = -a * (Math.cosh(F) + ecc), Y = b * Math.sinh(F);
    const rho = (theta - Math.PI) / 2, c = Math.cos(rho), s = Math.sin(rho);
    return { x: X * c - Y * s, y: sgn * (X * s + Y * c) };
  }
  function makePath(d0, b, Rv) {
    const bb = Math.max(0.3, Math.abs(b)), sgn = b < 0 ? -1 : 1;
    const a = d0 / 2, ecc = Math.sqrt(1 + (2 * bb / d0) ** 2);
    const theta = 2 * Math.atan(d0 / (2 * bb));
    const Fv = Math.acosh(Math.max(1, (Rv / a - 1) / ecc));   // 走出視野時的 F
    const pts = [];
    const N = 220;
    for (let i = 0; i <= N; i++) pts.push(hyperPoint(-Fv + 2 * Fv * i / N, a, ecc, bb, theta, sgn));
    return { b, bb, sgn, a, ecc, theta, Fv, tauV: ecc * Math.sinh(Fv) + Fv, pts, rmin: a * (1 + ecc) };
  }
  function solveF(tau, ecc) {
    let F = Math.asinh(tau / (ecc + 1));
    for (let i = 0; i < 40; i++) {
      const g = ecc * Math.sinh(F) + F - tau, d = ecc * Math.cosh(F) + 1;
      const dF = g / d; F -= dF;
      if (Math.abs(dF) < 1e-10) break;
    }
    return F;
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>拉塞福散射</h2>
  <p class="module-copy">α 粒子射向金箔：絕大多數幾乎直直穿過，少數偏折很大，極少數甚至反彈回來。只有「正電荷集中在極小的原子核」才能解釋這種大角度散射。第一張圖是單一原子核附近的庫侖斥力軌跡（雙曲線），另兩張是整片金箔的散射實驗與計數。</p></div>
  <div class="legend"><span class="yellow"><i class="dot"></i>原子核</span><span class="blue"><i class="dot"></i>α 粒子軌跡與計數</span><span class="purple"><i class="dot"></i>正面碰撞最近距離 d₀</span><span class="red"><i class="dot"></i>庫侖斥力</span><span class="orange"><i class="dot"></i>拉塞福公式</span><span id="rutherford-flash-legend"><i class="dot"></i>螢光幕閃光</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="rutherford-b1">d₀<small>…</small></div>
  <div class="badge" id="rutherford-b2">核半徑<small>…</small></div>
  <div class="badge" id="rutherford-b3">散射角<small>…</small></div>
  <div class="badge" id="rutherford-b4">統計<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="rutherford-canvas" role="img" aria-label="α 粒子在原子核附近的雙曲線軌跡、金箔散射實驗的螢光幕閃光，以及計數對散射角的對數直方圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="rutherford-k">α 粒子動能 K：<span id="rutherford-k-out">5.0 MeV</span></label>
    <input id="rutherford-k" type="range" min="1" max="10" step="0.1" value="5"></div>
  <div class="control"><label for="rutherford-foil">金屬箔</label>
    <select id="rutherford-foil"><option value="Au" selected>金 Au（Z = 79）</option><option value="Ag">銀 Ag（Z = 47）</option><option value="Cu">銅 Cu（Z = 29）</option><option value="Al">鋁 Al（Z = 13）</option></select></div>
  <div class="control"><label for="rutherford-model">原子模型</label>
    <select id="rutherford-model"><option value="rutherford" selected>拉塞福：正電荷集中在原子核</option><option value="thomson">湯姆森：葡萄乾布丁模型</option></select></div>
  <div class="control"><label for="rutherford-b">標示的撞擊參數 b：<span id="rutherford-b-out">20 fm</span></label>
    <input id="rutherford-b" type="range" min="0" max="150" step="1" value="20"></div>
  <div class="control"><label for="rutherford-speed">播放速度：<span id="rutherford-speed-out">1.00x</span></label>
    <input id="rutherford-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"rutherford-k": 7.7, "rutherford-foil": "Au", "rutherford-model": "rutherford", "rutherford-b": 20}'>1909 蓋革–馬士登（7.7 MeV、金箔）</button>
  <button type="button" class="preset" data-set='{"rutherford-k": 5, "rutherford-foil": "Au", "rutherford-model": "rutherford", "rutherford-b": 0}'>正面碰撞（b = 0）</button>
  <button type="button" class="preset" data-set='{"rutherford-k": 5, "rutherford-foil": "Au", "rutherford-model": "thomson"}'>湯姆森模型</button>
  <button type="button" class="preset" data-set='{"rutherford-k": 10, "rutherford-foil": "Al", "rutherford-model": "rutherford", "rutherford-b": 5}'>鋁箔、10 MeV（碰到核力）</button>
  <button type="button" class="preset" id="rutherford-more">再打 1000 萬顆</button>
  <button type="button" class="preset" id="rutherford-clear">計數歸零</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="rutherford-show-d0" checked>顯示 d₀ 與最近距離</label>
  <label class="check"><input type="checkbox" id="rutherford-show-force" checked>顯示庫侖斥力</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看計數直方圖（對數座標）：每多偏一些角度，計數就少好幾個數量級，但 90° 以上、甚至 180° 附近仍然有計數，而且點點都落在橘色的 1/sin⁴(θ/2) 曲線上。再切到「湯姆森模型」：所有 α 都只偏 1° 左右，5° 以外一顆也沒有。拉塞福說這就像「用大砲打一張衛生紙，砲彈卻彈回來打到自己」。</p>
  <p><strong>強調：</strong>原子核近看圖依真實比例：5 MeV 的 α 正面撞金核，最近只到 d₀ ≈ 45 fm，金核半徑約 7 fm，兩者還沒接觸，所以只有庫侖斥力、軌跡是雙曲線，tan(θ/2) = d₀/(2b)。b 愈小偏折愈大，而能打到小 b 的機率正比於面積 πb²，這就是大角度很少見的原因。動能加大 d₀ 變小；換成鋁箔、10 MeV 時 d₀ 小於兩核半徑和，核力開始作用，拉塞福公式就不準了（這正是後來發現核力的線索）。</p>
  <p><strong>比例：</strong>箔片實驗圖與箔厚度（決定撞擊參數上限 b ≤ 2000 fm）為示意；整個原子約 10⁵ fm，電子對 α 的影響忽略不計。</p>
</section>
<style>#rutherford-canvas{height:min(74vh,640px);min-height:560px}
@media (max-width:760px){#rutherford-canvas{height:980px;min-height:940px}}</style>`,

    init(api) {
      flashColor = api.wavelengthColor(520, 46);
      api.$('rutherford-flash-legend').style.color = flashColor;
      api.$('rutherford-more').addEventListener('click', () => { addBulk(params(api), 1e7); api.redraw(); });
      api.$('rutherford-clear').addEventListener('click', () => { clearCounts(); api.redraw(); });
    },

    playback(api) { return api.number('rutherford-speed'); },

    reset() { clearCounts(); lastTime = 0; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('rutherford-canvas'));
      api.clearCanvas(ctx, w, h);
      const P = params(api);
      const now = api.time;

      // 參數改變：重新累積（先用統計抽樣補上 100 萬顆）
      const k = `${P.model}|${P.K.toFixed(2)}|${P.foil.Z}`;
      if (k !== key) { key = k; clearCounts(); addBulk(P, SEED_N); }

      // 時間推進：每秒 RATE 顆即時事件（產生螢光閃光）
      let dt = now - lastTime;
      if (dt < 0 || dt > 0.25) dt = dt < 0 ? 0 : 0.25;
      lastTime = now;
      carry += RATE * dt;
      const nNew = Math.floor(carry); carry -= nNew;
      for (let i = 0; i < nNew; i++) addOne(P, now);
      flashes = flashes.filter(f => now - f.t < (Math.abs(f.ang) > Math.PI / 2 ? 3 : 1.2) && now >= f.t);
      visCarry += 16 * dt;
      while (visCarry >= 1) { visCarry--; visuals.push({ ang: Math.min(Math.PI, sampleTheta(P)) * (Math.random() < .5 ? 1 : -1), t: now }); }
      visuals = visuals.filter(v => now - v.t < 1.4 && now >= v.t);

      // 介面文字
      api.setText('rutherford-k-out', `${P.K.toFixed(1)} MeV`);
      api.setText('rutherford-b-out', `${P.b.toFixed(0)} fm`);
      api.setText('rutherford-speed-out', `${api.number('rutherford-speed').toFixed(2)}x`);
      const thetaB = P.b <= 0 ? Math.PI : 2 * Math.atan(P.d0 / (2 * P.b));
      const touch = P.d0 < P.R + 1.9 + 2;     // α 半徑約 1.9 fm，再加約 2 fm 的核力作用範圍
      const over90 = hist.slice(18).reduce((s, v) => s + v, 0);
      const under5 = hist[0];
      api.$('rutherford-b1').innerHTML = `d₀ = kZ₁Z₂e²/K = ${P.d0.toFixed(1)} fm<small>ke² = 1.44 MeV·fm，Z₁ = 2（α）、Z₂ = ${P.foil.Z}（${P.foil.name}）</small>`;
      api.$('rutherford-b2').innerHTML = `${P.foil.name}核半徑 R ≈ ${P.R.toFixed(1)} fm<small>${touch ? 'd₀ 小於兩核半徑和：會碰到核力，實驗會偏離拉塞福公式（本模擬只算庫侖力）' : `d₀/R = ${(P.d0 / P.R).toFixed(1)}：α 碰不到核表面，只受庫侖斥力`}</small>`;
      if (P.model === 'thomson') {
        api.$('rutherford-b3').innerHTML = `湯姆森模型：偏折 ≈ 1°<small>正電荷散布在 10⁻¹⁰ m 的原子中，電場太弱</small>`;
      } else {
        const rmin = P.d0 / 2 * (1 + Math.sqrt(1 + (2 * P.b / P.d0) ** 2));
        api.$('rutherford-b3').innerHTML = `b = ${P.b.toFixed(0)} fm → θ = ${(thetaB / DEG).toFixed(1)}°<small>tan(θ/2) = d₀/(2b)；最近距離 ${rmin.toFixed(1)} fm</small>`;
      }
      api.$('rutherford-b4').innerHTML = `θ > 90°：${fmtFrac(over90 / total)}<small>已偵測 ${fmtInt(total)} 顆；θ < 5° 佔 ${(100 * under5 / Math.max(1, total)).toFixed(2)}%</small>`;

      // 版面
      const compact = w < 680, pad = 10;
      let closeBox, foilBox, histBox;
      if (compact) {
        const ch = Math.round(h * 0.38), fh = Math.round(h * 0.29);
        closeBox = { x: pad, y: pad, w: w - 2 * pad, h: ch };
        foilBox = { x: pad, y: ch + 2 * pad, w: w - 2 * pad, h: fh };
        histBox = { x: pad, y: ch + fh + 3 * pad, w: w - 2 * pad, h: h - ch - fh - 4 * pad };
      } else {
        const cw = Math.round(w * 0.52);
        closeBox = { x: pad, y: pad, w: cw - pad, h: h - 2 * pad };
        const rx = cw + pad, rw = w - rx - pad, fh = Math.round((h - 3 * pad) * 0.47);
        foilBox = { x: rx, y: pad, w: rw, h: fh };
        histBox = { x: rx, y: fh + 2 * pad, w: rw, h: h - fh - 3 * pad };
      }
      drawClose(api, ctx, closeBox, P, now, compact);
      drawFoil(api, ctx, foilBox, P, now, compact);
      drawHist(api, ctx, histBox, P, compact);
    }
  };

  // ---------- 左：原子核附近（真實 fm 比例） ----------
  function drawClose(api, ctx, box, P, now, compact) {
    panel(ctx, box, P.model === 'thomson' ? '湯姆森模型：正電荷散布在整個原子' : compact ? '原子核附近：雙曲線軌跡' : '單一原子核附近：庫侖斥力使軌跡成雙曲線');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const top = box.y + 34, bottom = box.y + box.h - 34;
    const Yh = 165;                                           // fm：上下各顯示 165 fm
    const s = Math.min((bottom - top) / (2 * Yh), (box.w - 20) / 340);
    const cx = box.x + box.w * 0.56, cy = (top + bottom) / 2;
    const Xh = (box.w * 0.56) / s, Rv = Math.hypot(Math.max(Xh, box.w * 0.44 / s), (box.h / 2) / s) * 1.02;
    const toC = p => ({ x: cx + p.x * s, y: cy - p.y * s });
    const speedPx = Math.max(120, box.w * 0.24);              // 遠處的 α 在畫面上的速率（px/s）

    if (P.model === 'thomson') { drawThomsonClose(api, ctx, box, cx, cy, s, now, speedPx, compact); ctx.restore(); return; }

    // 軌跡快取
    const ck = `${P.d0.toFixed(3)}|${Rv.toFixed(1)}|${P.b}`;
    if (pathCache.key !== ck) {
      const list = [];
      for (const b of B_LIST) { list.push(makePath(P.d0, b, Rv)); list.push(makePath(P.d0, -b, Rv)); }
      pathCache = { key: ck, paths: list, hi: makePath(P.d0, P.b, Rv) };
    }
    const { paths, hi } = pathCache;

    // 入射方向提示
    text(ctx, 'α 粒子入射 →', box.x + 12, box.y + 40, C.alpha, 13, 'left', 'top', '700 ');

    // d₀ 圓與最近距離
    if (api.$('rutherford-show-d0').checked) {
      ctx.save(); ctx.strokeStyle = C.d0; ctx.setLineDash([6, 5]); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(cx, cy, P.d0 * s, 0, TAU); ctx.stroke(); ctx.restore();
      if (P.d0 * s > 14) {
        const lx = cx - P.d0 * s * Math.cos(0.5), ly = cy + P.d0 * s * Math.sin(0.5);
        haloText(ctx, `d₀ = ${P.d0.toFixed(0)} fm`, Math.max(box.x + 86, lx - 6), Math.min(box.y + box.h - 22, ly + 4), C.d0, 13, 'right', 'top');
      }
    }

    // 所有軌跡（淡）
    ctx.lineWidth = 1.3; ctx.strokeStyle = C.alphaFaint;
    for (const p of paths) {
      ctx.beginPath();
      p.pts.forEach((q, i) => { const c = toC(q); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); });
      ctx.stroke();
    }
    // 標示的軌跡（深）
    ctx.lineWidth = 2.6; ctx.strokeStyle = C.alpha;
    ctx.beginPath();
    hi.pts.forEach((q, i) => { const c = toC(q); if (i) ctx.lineTo(c.x, c.y); else ctx.moveTo(c.x, c.y); });
    ctx.stroke();
    // 撞擊參數 b 的標示（入射漸近線與通過原子核的水平線）
    if (P.b > 4) {
      const xL = cx - Xh * s * 0.86;
      api.strokeSegment(ctx, { x: xL - 20, y: cy }, { x: cx, y: cy }, '#94a3b8', 1, [3, 4]);
      api.strokeSegment(ctx, { x: xL, y: cy }, { x: xL, y: cy - P.b * s }, C.ink, 1.4);
      haloText(ctx, `b = ${P.b.toFixed(0)} fm`, xL + 6, cy - P.b * s / 2, C.ink, 13, 'left', 'middle');
    }
    // 最近距離（標示的軌跡）
    if (api.$('rutherford-show-d0').checked && P.b > 0) {
      const ang = (hi.theta + Math.PI) / 2;
      const pm = toC({ x: hi.rmin * Math.cos(ang), y: hi.rmin * Math.sin(ang) });
      api.strokeSegment(ctx, { x: cx, y: cy }, pm, C.d0, 1.4, [2, 3]);
    }

    // 原子核（真實大小，至少 4 px）
    const rn = Math.max(4, P.R * s);
    const g = ctx.createRadialGradient(cx - rn * .3, cy - rn * .3, 1, cx, cy, rn);
    g.addColorStop(0, '#fde68a'); g.addColorStop(1, C.nucleus);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rn, 0, TAU); ctx.fill();
    haloText(ctx, compact ? `${P.foil.name}核 +${P.foil.Z}e` : `${P.foil.name}核（+${P.foil.Z}e），R ≈ ${P.R.toFixed(0)} fm`, cx + 10, cy + rn + 6, '#854d0e', 13, 'left', 'top');

    // 動畫：共同時鐘 τ（單位 a/v∞），每條軌跡上的 α 粒子
    const a = P.d0 / 2;
    const tauMax = Math.max(...paths.map(p => p.tauV), hi.tauV);
    const rate = speedPx / (a * s);
    const tau = api.positiveModulo(now * rate, 2 * tauMax) - tauMax;
    const showF = api.$('rutherford-show-force').checked;
    const drawAlpha = (p, strong) => {
      const F = solveF(tau, p.ecc);
      if (Math.abs(F) > p.Fv) return;
      const q = toC(hyperPoint(F, a, p.ecc, p.bb, p.theta, p.sgn));
      ctx.fillStyle = strong ? C.alpha : 'rgba(37,99,235,.75)';
      ctx.beginPath(); ctx.arc(q.x, q.y, strong ? 6 : 4, 0, TAU); ctx.fill();
      if (strong) {
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
        if (showF) {
          const dx = q.x - cx, dy = q.y - cy, r = Math.hypot(dx, dy) / s;   // fm
          const len = Math.min(90, 46 * (P.d0 / Math.max(r, 1)) ** 2);
          if (len > 6) api.drawArrow(ctx, q.x, q.y, q.x + dx / (r * s) * len, q.y + dy / (r * s) * len, C.force, 1.1);
        }
      }
    };
    for (const p of paths) drawAlpha(p, false);
    drawAlpha(hi, true);

    // 出射端的散射角標籤（標示的軌跡）
    const end = toC(hi.pts[hi.pts.length - 1]);
    const dirx = Math.cos(hi.theta), diry = -Math.sin(hi.theta) * hi.sgn;
    let lx = cx + dirx * Math.min(box.w, box.h) * 0.34, ly = cy + diry * Math.min(box.w, box.h) * 0.34;
    if (P.b <= 0) { lx = cx - Math.min(box.w * 0.3, 150); ly = cy - 24; }
    lx = Math.max(box.x + 70, Math.min(box.x + box.w - 70, lx)); ly = Math.max(box.y + 62, Math.min(box.y + box.h - 54, ly));
    void end;
    ctx.font = `700 13px ${FONT}`;
    const lab = `θ = ${(P.b <= 0 ? 180 : hi.theta / DEG).toFixed(0)}°`;
    const tw = ctx.measureText(lab).width + 20;
    api.drawSceneLabel(ctx, lx - tw / 2, ly - 14, lab);

    // 比例尺與說明
    const bar = 50 * s, bx = box.x + 14, by = box.y + box.h - 14;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + bar, y: by }, C.ink, 2);
    api.strokeSegment(ctx, { x: bx, y: by - 4 }, { x: bx, y: by + 4 }, C.ink, 1.5);
    api.strokeSegment(ctx, { x: bx + bar, y: by - 4 }, { x: bx + bar, y: by + 4 }, C.ink, 1.5);
    text(ctx, '50 fm', bx, by - 6, C.axis, 12, 'left', 'bottom');
    text(ctx, compact ? '真實比例（1 fm = 10⁻¹⁵ m）' : '真實比例：1 fm = 10⁻¹⁵ m；電子雲約在 10⁵ fm 外，不在畫面中',
      bx + bar + 12, by, C.muted, 13, 'left', 'middle');
    ctx.restore();
  }

  function drawThomsonClose(api, ctx, box, cx, cy, s, now, speedPx, compact) {
    const Ra = Math.min(box.w * 0.36, box.h * 0.36);
    const g = ctx.createRadialGradient(cx, cy, Ra * .2, cx, cy, Ra);
    g.addColorStop(0, 'rgba(244,114,182,.30)'); g.addColorStop(1, 'rgba(244,114,182,.12)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Ra, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(190,24,93,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
    // 電子（葡萄乾）：固定的偽隨機位置
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 22; i++) {
      const r = Ra * 0.85 * Math.sqrt(rnd()), ang = TAU * rnd();
      const x = cx + r * Math.cos(ang), y = cy + r * Math.sin(ang);
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
      text(ctx, '−', x, y - 0.5, '#fff', 12, 'center', 'middle', '700 ');
    }
    haloText(ctx, '正電荷均勻散布（布丁）＋電子（葡萄乾）', cx, cy + Ra + 8, '#9d174d', 13, 'center', 'top');
    // 幾乎直線的軌跡
    const n = 9, x0 = box.x, x1 = box.x + box.w;
    const period = (x1 - x0) / speedPx;
    for (let i = 0; i < n; i++) {
      const y = cy + (i - (n - 1) / 2) * (Ra * 2.3 / (n - 1));
      api.strokeSegment(ctx, { x: x0, y }, { x: x1, y }, C.alphaFaint, 1.3);
      const x = x0 + api.positiveModulo(now / period + i * 0.07, 1) * (x1 - x0);
      ctx.fillStyle = C.alpha; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, TAU); ctx.fill();
    }
    text(ctx, 'α 粒子入射 →', box.x + 12, box.y + 40, C.alpha, 13, 'left', 'top', '700 ');
    const msg = compact ? ['原子 ~10⁻¹⁰ m，電場很弱', '每次偏折 < 0.01°，看起來是直線'] : ['原子大小 ~10⁻¹⁰ m（示意，非比例），電荷分散、電場很弱：', '穿過一個原子只偏 < 0.01°，穿過整片箔累積也只有約 1°'];
    msg.forEach((m, i) => text(ctx, m, box.x + 14, box.y + box.h - 34 + i * 18, C.muted, 13, 'left', 'middle'));
    void s;
  }

  // ---------- 右上：金箔實驗（示意） ----------
  function drawFoil(api, ctx, box, P, now, compact) {
    panel(ctx, box, `${P.foil.name}箔散射實驗（示意，不依比例）`);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const fx = box.x + box.w * (compact ? 0.5 : 0.6), fy = box.y + (compact ? 34 : 22) + (box.h - (compact ? 34 : 22) - (compact ? 22 : 0)) / 2;
    const Rs = Math.min(box.w * 0.36, (box.h - (compact ? 80 : 50)) / 2);
    // 螢光幕（圓環）
    ctx.strokeStyle = 'rgba(21,128,61,.28)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(fx, fy, Rs, 0, TAU); ctx.stroke();
    // 角度刻度
    ctx.font = `12px ${FONT}`;
    for (const d of [0, 30, 60, 90, 120, 150, 180]) {
      const t = d * DEG;
      const ox = Math.cos(t), oy = -Math.sin(t);
      api.strokeSegment(ctx, { x: fx + ox * (Rs - 6), y: fy + oy * (Rs - 6) }, { x: fx + ox * (Rs + 6), y: fy + oy * (Rs + 6) }, '#64748b', 1);
      const tx = fx + ox * (Rs + 18), ty = fy + oy * (Rs + 14);
      if (d === 180 || d === 0) continue;
      text(ctx, `${d}°`, tx, ty, C.axis, 12, 'center', 'middle');
    }
    text(ctx, '0°', fx + Rs + 12, fy + 12, C.axis, 12, 'left', 'middle');
    text(ctx, '180°', fx - Rs - 10, fy + 14, C.axis, 12, 'right', 'middle');
    // 放射源（鉛盒）與準直束
    const sx = fx - Rs * 0.72;
    ctx.fillStyle = '#64748b'; ctx.fillRect(sx - 18, fy - 12, 24, 24);
    ctx.fillStyle = '#fef3c7'; ctx.fillRect(sx - 2, fy - 3, 8, 6);
    if (!compact || box.w > 300) text(ctx, '放射源', sx - 6, fy + 16, C.axis, 13, 'center', 'top');
    api.strokeSegment(ctx, { x: sx + 6, y: fy }, { x: fx, y: fy }, 'rgba(37,99,235,.35)', 4);
    // 金箔
    ctx.fillStyle = P.model === 'thomson' ? '#f472b6' : C.nucleus;
    ctx.fillRect(fx - 2, fy - Rs * 0.32, 4, Rs * 0.64);
    text(ctx, `${P.foil.name}箔`, fx + 6, fy - Rs * 0.32, '#854d0e', 13, 'left', 'top', '700 ');
    // 直穿的亮點（θ < 4° 的事件太多，畫成一個亮斑）
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    const glow = ctx.createRadialGradient(fx + Rs, fy, 1, fx + Rs, fy, 16);
    glow.addColorStop(0, flashColor); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(fx + Rs, fy, 16, 0, TAU); ctx.fill();
    ctx.restore();
    // 閃光
    for (const f of flashes) {
      const age = now - f.t, life = Math.abs(f.ang) > Math.PI / 2 ? 3 : 1.2;
      const alpha = Math.max(0, 1 - age / life);
      const x = fx + Rs * Math.cos(f.ang), y = fy - Rs * Math.sin(f.ang);
      ctx.globalAlpha = alpha; ctx.fillStyle = flashColor;
      const big = Math.abs(f.ang) > Math.PI / 2;
      ctx.beginPath(); ctx.arc(x, y, big ? 6 : 3, 0, TAU); ctx.fill();
      if (big) { ctx.strokeStyle = flashColor; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 6 + 10 * age / life, 0, TAU); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    // 飛行中的 α 粒子
    const L1 = fx - (sx + 6), L2 = Rs, T = 1.4;
    for (const v of visuals) {
      const d = (now - v.t) / T * (L1 + L2);
      let x, y;
      if (d < L1) { x = sx + 6 + d; y = fy; } else { const r = d - L1; x = fx + r * Math.cos(v.ang); y = fy - r * Math.sin(v.ang); }
      if (d > L1 + L2) continue;
      ctx.fillStyle = C.alpha; ctx.beginPath(); ctx.arc(x, y, 3.2, 0, TAU); ctx.fill();
    }
    // 角落說明
    const lines = compact ? ['綠點：α 打在螢光幕上的閃光'] : ['綠點：α 打在硫化鋅螢光幕上的閃光', '90° 以外的閃光很少，但會出現'];
    if (compact) text(ctx, lines[0], box.x + 12, box.y + box.h - 14, C.muted, 13, 'left', 'middle');
    else lines.forEach((m, i) => text(ctx, m, box.x + 12, box.y + 40 + i * 18, C.muted, 13, 'left', 'middle'));
    ctx.restore();
  }

  // ---------- 右下：計數對角度（對數） ----------
  function drawHist(api, ctx, box, P, compact) {
    panel(ctx, box, '每單位立體角的計數（對數座標）');
    const left = box.x + 56, right = box.x + box.w - 14, top = box.y + 36, bottom = box.y + box.h - 40;
    const toX = d => left + (d - 0) / 180 * (right - left);
    // 理論值（每 sr）：N/(πB²)·(d₀/4)²/sin⁴(θ/2)
    const Nt = Math.max(total, 1);
    const ruth = th => Nt / (Math.PI * B_MAX * B_MAX) * (P.d0 / 4) ** 2 / Math.sin(th / 2) ** 4;
    const perSr = [];
    for (let i = 1; i < NBIN; i++) {
      const t1 = i * BIN * DEG, t2 = (i + 1) * BIN * DEG;
      perSr.push({ i, v: hist[i] / (TAU * (Math.cos(t1) - Math.cos(t2))), c: hist[i] });
    }
    const ymax = Math.ceil(Math.log10(Math.max(ruth(5 * DEG), ...perSr.map(p => p.v), 10)) + 0.1);
    const ymin = ymax - (compact ? 7 : 8);
    const toY = v => bottom - (Math.log10(v) - ymin) / (ymax - ymin) * (bottom - top);
    ctx.save();
    // 格線
    ctx.font = `12px ${FONT}`;
    for (let e = ymin; e <= ymax; e++) {
      const y = toY(10 ** e);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, C.grid, 1);
      if (!compact || (e - ymin) % 2 === 0 || e === ymax) text(ctx, `10${sup(e)}`, left - 6, y, C.axis, 12, 'right', 'middle');
    }
    for (let d = 0; d <= 180; d += 30) {
      const x = toX(d);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, C.grid, 1);
      text(ctx, `${d}°`, x, bottom + 5, C.axis, 12, 'center', 'top');
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    text(ctx, '散射角 θ', (left + right) / 2, box.y + box.h - 6, C.axis, 13, 'center', 'bottom');
    // 0–5° 的區域：計數太多，在圖外
    ctx.fillStyle = 'rgba(148,163,184,.18)'; ctx.fillRect(toX(0), top, toX(5) - toX(0), bottom - top);
    // 直方圖
    ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
    for (const p of perSr) {
      if (p.c <= 0) continue;
      const x0 = toX(p.i * BIN) + 1, x1 = toX((p.i + 1) * BIN) - 1;
      const y = toY(p.v);
      ctx.fillStyle = 'rgba(37,99,235,.75)';
      ctx.fillRect(x0, y, x1 - x0, bottom - y);
    }
    // 拉塞福公式
    ctx.strokeStyle = C.theory; ctx.lineWidth = 2.2;
    if (P.model === 'thomson') ctx.setLineDash([7, 5]);
    ctx.beginPath();
    for (let d = 5; d <= 180; d += 1) {
      const x = toX(d), y = toY(ruth(d * DEG));
      if (d === 5) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    // 說明文字（放在右上：曲線在右邊最低）
    ctx.save();
    const lx = right - 8;
    haloText(ctx, P.model === 'thomson' && !compact ? '拉塞福預測 ∝ 1/sin⁴(θ/2)（湯姆森模型的資料全在 5° 內）' : '拉塞福公式 ∝ 1/sin⁴(θ/2)',
      lx, top + 8, C.theory, 13, 'right', 'top');
    haloText(ctx, `θ < 5°（灰區，圖外）：${(100 * hist[0] / Math.max(1, total)).toFixed(compact ? 1 : 2)}%`, lx, top + 28, C.axis, 13, 'right', 'top', '');
    haloText(ctx, '藍柱：模擬計數', lx, top + 48, C.alpha, 13, 'right', 'top');
    ctx.restore();
    // y 軸標題
    ctx.save(); ctx.translate(box.x + 14, (top + bottom) / 2); ctx.rotate(-Math.PI / 2);
    text(ctx, '計數／sr', 0, 0, C.axis, 13, 'center', 'middle'); ctx.restore();
  }
  function sup(k) {
    const m = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
    return String(k).split('').map(c => m[c]).join('');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
