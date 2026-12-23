// 克卜勒定律：橢圓軌道、等面積定律（等時間扇形）、T² = a³
// 單位：距離 AU、時間 年、質量 太陽質量 → GM☉ = 4π² AU³/年²。行星質量忽略不計。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'kepler';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const GM = 4 * Math.PI * Math.PI;      // AU³/年²
  const AUYR_KMS = 4.740470;             // 1 AU/年 = 4.74 km/s
  const VISUAL_PERIOD = 12;              // 動畫中每一圈約 12 s（播放速度 1x），真實週期另列
  const TAU = 2 * Math.PI;
  // 真實行星資料（JPL J2000 半長軸 a、恆星週期 T）
  const PLANETS = [
    ['水星', 0.38710, 0.24085], ['金星', 0.72334, 0.61520], ['地球', 1.00000, 1.00002],
    ['火星', 1.52371, 1.88085], ['木星', 5.20289, 11.862], ['土星', 9.53668, 29.457],
    ['天王星', 19.18916, 84.011], ['海王星', 30.06992, 164.79]
  ];
  const PRESETS = {
    'kepler-earth': { a: 1.0, e: 0.0167 },
    'kepler-mars': { a: 1.5237, e: 0.0934 },
    'kepler-halley': { a: 17.8, e: 0.967 },
    'kepler-circle': { a: 1.0, e: 0 }
  };

  // 克卜勒方程式 M = E − e sin E：牛頓法（Danby 起始值，e 接近 1 也穩定收斂）
  function eccentricAnomaly(M, e) {
    M = ((M + Math.PI) % TAU + TAU) % TAU - Math.PI;   // 換到 [−π, π)
    let E = M + 0.85 * e * Math.sign(Math.sin(M));
    for (let i = 0; i < 60; i++) {
      const f = E - e * Math.sin(E) - M;
      const fp = 1 - e * Math.cos(E);
      let dE = f / fp;
      if (dE > 1) dE = 1; else if (dE < -1) dE = -1;   // 避免高離心率時一步跳太遠
      E -= dE;
      if (Math.abs(dE) < 1e-13) break;
    }
    return E;
  }

  // 平均近點角 M → 以太陽（焦點）為原點的位置、距離、速度（AU、AU/年）
  function stateAt(M, a, e) {
    const E = eccentricAnomaly(M, e);
    const b = a * Math.sqrt(1 - e * e);
    const cosE = Math.cos(E), sinE = Math.sin(E);
    const x = a * (cosE - e), y = b * sinE;
    const r = a * (1 - e * cosE);
    const n = TAU / Math.pow(a, 1.5);                   // 平均角速度
    const dEdt = n / (1 - e * cosE);
    const vx = -a * sinE * dEdt, vy = b * cosE * dEdt;
    return { x, y, r, vx, vy, v: Math.hypot(vx, vy) };
  }

  function supNum(k) {
    const map = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
    return '10' + String(k).split('').map(c => map[c]).join('');
  }
  function fmt(v, digits = 3) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    const abs = Math.abs(v);
    if (abs >= 1000) return v.toFixed(0);
    if (abs >= 100) return v.toFixed(Math.max(0, digits - 3));
    if (abs >= 10) return v.toFixed(Math.max(0, digits - 2));
    if (abs >= 1) return v.toFixed(digits - 1);
    return v.toPrecision(digits);
  }
  function niceStep(span, count) {
    const raw = span / count, p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  function panel(ctx, box, title) {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    if (title) {
      ctx.fillStyle = '#475569';
      ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(title, box.x + 12, box.y + 9);
    }
    ctx.restore();
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>克卜勒定律：橢圓、等面積與 T² = a³</h2>
  <p class="module-copy">行星沿橢圓繞太陽運行，太陽在一個焦點上。把一個週期切成相同的時間段，每段太陽–行星連線掃過的面積都相同，所以近日點附近走得快、遠日點附近走得慢；右側用真實行星資料檢驗第三定律 <span data-latex="T^2=a^3"></span>（年、AU）。</p></div>
  <div class="legend"><span class="orange"><i class="dot"></i>太陽（焦點）</span><span class="blue"><i class="dot"></i>行星位置</span><span class="green"><i class="dot"></i>速度</span><span class="yellow"><i class="dot"></i>正在掃過的面積</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="kepler-b1">近日點／遠日點<small>…</small></div>
  <div class="badge" id="kepler-b2">速率比<small>…</small></div>
  <div class="badge" id="kepler-b3">週期<small>…</small></div>
  <div class="badge" id="kepler-b4">面積速率<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="kepler-canvas" role="img" aria-label="橢圓軌道上的等時間扇形、速度向量，以及真實行星的 T 平方對 a 立方關係圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="kepler-a">半長軸 a：<span id="kepler-a-out">1.00 AU</span></label>
    <input id="kepler-a" type="range" min="-0.5" max="1.6" step="0.001" value="0"></div>
  <div class="control"><label for="kepler-e">離心率 e：<span id="kepler-e-out">0.500</span></label>
    <input id="kepler-e" type="range" min="0" max="0.98" step="0.001" value="0.5"></div>
  <div class="control"><label for="kepler-k">等時間區段數：<span id="kepler-k-out">12</span></label>
    <input id="kepler-k" type="range" min="4" max="24" step="2" value="12"></div>
  <div class="control"><label for="kepler-scale">T²–a³ 座標</label>
    <select id="kepler-scale"><option value="log" selected>對數座標（八大行星）</option><option value="linear">線性座標</option></select></div>
  <div class="control"><label for="kepler-speed">播放速度：<span id="kepler-speed-out">1.00x</span></label>
    <input id="kepler-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="kepler-earth">地球（e = 0.017）</button>
  <button type="button" class="preset" id="kepler-mars">火星（e = 0.093）</button>
  <button type="button" class="preset" id="kepler-halley">哈雷彗星（e = 0.967）</button>
  <button type="button" class="preset" id="kepler-circle">圓軌道（e = 0）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="kepler-show-sectors" checked>顯示等時間扇形</label>
  <label class="check"><input type="checkbox" id="kepler-show-v" checked>顯示速度向量</label>
  <label class="check"><input type="checkbox" id="kepler-show-earth" checked>顯示地球軌道（1 AU 參考）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「火星」，再把離心率拉大到 0.5：每一塊扇形的時間相同，面積數字也相同；靠近太陽的扇形又短又胖、遠離太陽的又細又長，所以近日點的弧長較長、速度較快。這就是第二定律（角動量守恆）。</p>
  <p><strong>強調：</strong>第三定律只看半長軸 a，不看離心率：改 e 時週期不變。按「哈雷彗星」，a ≈ 17.8 AU，週期約 75 年，近日點與遠日點的速率差約 60 倍，近日點附近一閃而過。右圖八大行星的 T² 與 a³ 都落在同一條斜率 1 的直線上（對數座標）。</p>
  <p><strong>比例：</strong>軌道圖依各情境自動縮放（左下比例尺為 1 AU）；動畫每圈約 12 秒，真實週期見數值。行星質量相對太陽忽略不計。</p>
</section>
<style>#kepler-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#kepler-canvas{height:760px;min-height:700px}}</style>`,

    init(api) {
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('kepler-a').value = String(Math.log10(p.a));
          api.$('kepler-e').value = String(p.e);
          api.redraw();
        });
      }
    },

    playback(api) { return api.number('kepler-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('kepler-canvas'));
      api.clearCanvas(ctx, w, h);
      const a = Math.pow(10, api.number('kepler-a'));
      const e = Math.min(0.98, Math.max(0, api.number('kepler-e')));
      const K = Math.round(api.number('kepler-k'));
      const b = a * Math.sqrt(1 - e * e);
      const T = Math.pow(a, 1.5);
      const phase = api.positiveModulo(api.time / VISUAL_PERIOD, 1);   // 經過的週期比例 t/T
      const M = TAU * phase;
      const now = stateAt(M, a, e);
      const rp = a * (1 - e), ra = a * (1 + e);
      const vp = Math.sqrt(GM * (2 / rp - 1 / a)), va = Math.sqrt(GM * (2 / ra - 1 / a));
      const arealRate = Math.PI * a * b / T;                      // AU²/年
      const sectorArea = Math.PI * a * b / K;

      // 介面數值
      api.setText('kepler-a-out', `${fmt(a)} AU`);
      api.setText('kepler-e-out', e.toFixed(3));
      api.setText('kepler-k-out', String(K));
      api.setText('kepler-speed-out', `${api.number('kepler-speed').toFixed(2)}x`);
      for (const [id, p] of Object.entries(PRESETS)) {
        const on = Math.abs(a - p.a) / p.a < 0.002 && Math.abs(e - p.e) < 0.0006;
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }
      api.$('kepler-b1').innerHTML = `近日點 ${fmt(rp)} AU｜遠日點 ${fmt(ra)} AU<small>r<sub>p</sub> = a(1−e)，r<sub>a</sub> = a(1+e)</small>`;
      api.$('kepler-b2').innerHTML = `v<sub>p</sub> / v<sub>a</sub> = (1+e)/(1−e) = ${fmt(vp / va)}<small>近日點 ${fmt(vp * AUYR_KMS)} km/s，遠日點 ${fmt(va * AUYR_KMS)} km/s</small>`;
      api.$('kepler-b3').innerHTML = `週期 T = a<sup>3/2</sup> = ${fmt(T)} 年<small>第三定律 T² = a³（年、AU）；與 e 無關</small>`;
      api.$('kepler-b4').innerHTML = `dA/dt = πab/T = ${fmt(arealRate)} AU²/年<small>每段 ${fmt(sectorArea)} AU²（${K} 段等時間）</small>`;

      // 版面
      const compact = w < 680;
      const pad = 12;
      let orbitBox, lawBox, speedBox;
      if (compact) {
        const oh = Math.round(h * 0.48);
        orbitBox = { x: pad, y: pad, w: w - 2 * pad, h: oh };
        const rest = h - oh - 3 * pad;
        lawBox = { x: pad, y: oh + 2 * pad, w: w - 2 * pad, h: Math.round(rest * 0.58) };
        speedBox = { x: pad, y: lawBox.y + lawBox.h + pad, w: w - 2 * pad, h: h - (lawBox.y + lawBox.h + pad) - pad };
      } else {
        const ow = Math.round(w * 0.6);
        orbitBox = { x: pad, y: pad, w: ow - pad, h: h - 2 * pad };
        const rx = ow + pad, rw = w - rx - pad;
        const lh = Math.round((h - 3 * pad) * 0.6);
        lawBox = { x: rx, y: pad, w: rw, h: lh };
        speedBox = { x: rx, y: pad * 2 + lh, w: rw, h: h - lh - 3 * pad };
      }

      drawOrbit(api, ctx, orbitBox, { a, e, b, K, M, now, rp, ra, sectorArea, compact });
      drawLaw(api, ctx, lawBox, a, T, compact);
      drawSpeed(api, ctx, speedBox, { a, e, K, phase, vp, now });
    }
  };

  function drawOrbit(api, ctx, box, s) {
    const { a, e, b, K, M, now, rp, ra, compact } = s;
    panel(ctx, box, compact ? '軌道（太陽在焦點）' : '橢圓軌道：太陽在焦點，等時間扇形面積相等');
    const padX = compact ? 30 : 92, padTop = compact ? 70 : 46, padBottom = compact ? 44 : 60;
    const scale = Math.min((box.w - 2 * padX) / (2 * a), (box.h - padTop - padBottom) / (2 * b));
    const cx = box.x + box.w / 2, cy = box.y + padTop + (box.h - padTop - padBottom) / 2;
    // 軌道座標（AU，太陽在原點，近日點在 +x）→ 畫布
    const P = (x, y) => ({ x: cx + (x + a * e) * scale, y: cy - y * scale });
    const sun = P(0, 0);

    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();

    // 地球軌道參考（1 AU 圓）
    if (api.$('kepler-show-earth').checked && (Math.abs(a - 1) > 0.002 || e > 0.002)) {
      if (scale * 1 < Math.max(box.w, box.h)) {
        ctx.save();
        ctx.strokeStyle = 'rgba(37,99,235,.35)'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(sun.x, sun.y, scale, 0, TAU); ctx.stroke();
        ctx.restore();
        if (scale > 26) {
          ctx.save(); ctx.fillStyle = 'rgba(37,99,235,.7)'; ctx.font = `12px ${FONT}`; ctx.textAlign = 'center';
          ctx.fillText('地球軌道 1 AU', SIM_KIT.fitX(ctx, '地球軌道 1 AU', sun.x, 'center', box.x + 6, box.x + box.w - 6), sun.y - scale - 6); ctx.restore();
        }
      }
    }

    // 等時間扇形：邊界在 M = 2π(k − ½)/K，讓第 0 段以近日點為中心、第 K/2 段以遠日點為中心
    const showSectors = api.$('kepler-show-sectors').checked;
    // 弧上取點：在偏近點角 E 上均分（高離心率時近日點附近也取得夠密），面積再用多邊形公式實際算出來
    const sectorPoints = k => {
      const pts = [];
      const steps = 96;
      const E1 = eccentricAnomaly(TAU * (k - 0.5) / K, e);
      let E2 = eccentricAnomaly(TAU * (k + 0.5) / K, e);
      if (E2 <= E1) E2 += TAU;
      for (let j = 0; j <= steps; j++) {
        const E = E1 + (E2 - E1) * j / steps;
        pts.push({ x: a * (Math.cos(E) - e), y: b * Math.sin(E) });
      }
      return pts;
    };
    const shoelace = pts => {            // 多邊形（太陽 + 弧上點）面積，AU²
      let A = 0, px = 0, py = 0;
      for (const p of pts) { A += px * p.y - p.x * py; px = p.x; py = p.y; }
      A += px * 0 - 0 * py;
      return Math.abs(A) / 2;
    };
    const currentK = Math.floor(api.positiveModulo(M / TAU * K + 0.5, K));
    const labelled = [];
    if (showSectors) {
      for (let k = 0; k < K; k++) {
        const pts = sectorPoints(k);
        ctx.beginPath(); ctx.moveTo(sun.x, sun.y);
        for (const p of pts) { const q = P(p.x, p.y); ctx.lineTo(q.x, q.y); }
        ctx.closePath();
        ctx.fillStyle = k % 2 ? 'rgba(234,88,12,.13)' : 'rgba(37,99,235,.11)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(100,116,139,.45)'; ctx.lineWidth = 0.8; ctx.stroke();
        if (k === 0 || k === K / 2) labelled.push({ k, pts, area: shoelace(pts) });
      }
      // 目前這一段已掃過的部分
      const m0 = TAU * (currentK - 0.5) / K;
      let dm = api.positiveModulo(M - m0, TAU);
      ctx.beginPath(); ctx.moveTo(sun.x, sun.y);
      const steps = 40;
      for (let j = 0; j <= steps; j++) {
        const st = stateAt(m0 + dm * j / steps, a, e);
        const q = P(st.x, st.y); ctx.lineTo(q.x, q.y);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(202,138,4,.38)'; ctx.fill();
    }

    // 軌道與長軸
    ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.ellipse(P(-a * e, 0).x, cy, a * scale, b * scale, 0, 0, TAU); ctx.stroke();
    api.strokeSegment(ctx, P(-ra, 0), P(rp, 0), '#94a3b8', 1, [5, 5]);
    // 另一焦點
    const f2 = P(-2 * a * e, 0);
    if (e > 0.02) {
      api.strokeSegment(ctx, { x: f2.x - 5, y: f2.y - 5 }, { x: f2.x + 5, y: f2.y + 5 }, '#64748b', 1.5);
      api.strokeSegment(ctx, { x: f2.x - 5, y: f2.y + 5 }, { x: f2.x + 5, y: f2.y - 5 }, '#64748b', 1.5);
    }

    // 面積標籤（近日點段、遠日點段）
    ctx.font = `700 13px ${FONT}`;
    if (compact && labelled.length === 2) {
      // 手機：兩個面積合成一個標籤，避免重疊
      api.drawSceneLabel(ctx, box.x + 8, box.y + 30, `近日段 ${fmt(labelled[0].area)} ＝ 遠日段 ${fmt(labelled[1].area)} AU²`);
      labelled.length = 0;
    }
    for (const L of labelled) {
      const mid = L.pts[Math.floor(L.pts.length / 2)];
      const q = P(mid.x, mid.y);
      const right = L.k === 0;
      const text = `${right ? '近日點段' : '遠日點段'} A = ${fmt(L.area)} AU²`;
      const tw = ctx.measureText(text).width + 20;
      let x = right ? q.x + 10 : q.x - 10;
      x = right ? Math.min(x, box.x + box.w - 8 - tw) : Math.max(x, box.x + 8 + tw);
      const y = Math.max(box.y + 34, q.y - (compact ? 62 : 70));
      api.strokeSegment(ctx, q, { x: right ? x + 6 : x - 6, y: y + 28 }, '#94a3b8', 1);
      api.drawSceneLabel(ctx, x, y, text, right ? 'left' : 'right');
    }

    // 近日點、遠日點
    const pp = P(rp, 0), pa = P(-ra, 0);
    for (const [pt, label, right] of [[pp, `近日點 ${fmt(rp)} AU`, true], [pa, `遠日點 ${fmt(ra)} AU`, false]]) {
      ctx.fillStyle = '#1f2933'; ctx.beginPath(); ctx.arc(pt.x, pt.y, 3, 0, TAU); ctx.fill();
      // 標籤放在軸線下方、用白底標籤框，壓在扇形上也看得清楚
      ctx.font = `700 13px ${FONT}`;
      const tw = ctx.measureText(label).width + 20;
      let tx = right ? pt.x + 4 : pt.x - 4;
      if (right) tx = Math.min(tx, box.x + box.w - 6 - tw); else tx = Math.max(tx, box.x + 6 + tw);
      api.drawSceneLabel(ctx, tx, pt.y + 8, label, right ? 'left' : 'right');
    }

    // 太陽
    const glow = ctx.createRadialGradient(sun.x, sun.y, 2, sun.x, sun.y, 18);
    glow.addColorStop(0, 'rgba(234,88,12,.55)'); glow.addColorStop(1, 'rgba(234,88,12,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(sun.x, sun.y, 18, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(sun.x, sun.y, 8, 0, TAU); ctx.fill();

    // 行星、連線、速度
    const pl = P(now.x, now.y);
    api.strokeSegment(ctx, sun, pl, '#64748b', 1.4);
    if (api.$('kepler-show-v').checked) {
      const vp = Math.sqrt(GM * (2 / rp - 1 / a));
      const Lmax = Math.min(120, 0.24 * Math.min(box.w, box.h));
      const len = Lmax * now.v / vp;
      const ux = now.vx / now.v, uy = -now.vy / now.v;
      const tip = { x: pl.x + ux * len, y: pl.y + uy * len };
      if (len > 3) api.drawArrow(ctx, pl.x, pl.y, tip.x, tip.y, '#15803d', 1.1);
      ctx.save(); ctx.font = `700 13px ${FONT}`; ctx.fillStyle = '#15803d';
      ctx.textAlign = ux >= 0 ? 'left' : 'right'; ctx.textBaseline = uy > 0 ? 'top' : 'bottom';
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      const vt = `v = ${fmt(now.v * AUYR_KMS)} km/s`, vw = ctx.measureText(vt).width, vy = tip.y + (uy > 0 ? 4 : -4);
      let vx = tip.x + (ux >= 0 ? 6 : -6);
      if (ux >= 0) vx = Math.min(vx, box.x + box.w - 6 - vw); else vx = Math.max(vx, box.x + 6 + vw);
      ctx.strokeText(vt, vx, vy); ctx.fillText(vt, vx, vy);
      ctx.restore();
    }
    ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pl.x, pl.y, 7, 0, TAU); ctx.fill(); ctx.stroke();

    // 比例尺 1 AU（太小或太大時改用 0.1 / 10 AU）
    let barAU = 1;
    while (barAU * scale > box.w * 0.45) barAU /= 10;
    while (barAU * scale < 24) barAU *= 10;
    const bx = box.x + 14, by = box.y + box.h - 16;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + barAU * scale, y: by }, '#1f2933', 2);
    api.strokeSegment(ctx, { x: bx, y: by - 4 }, { x: bx, y: by + 4 }, '#1f2933', 1.5);
    api.strokeSegment(ctx, { x: bx + barAU * scale, y: by - 4 }, { x: bx + barAU * scale, y: by + 4 }, '#1f2933', 1.5);
    ctx.font = `12px ${FONT}`; ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(`${barAU} AU`, bx, by - 5);
    ctx.textAlign = 'right';
    ctx.fillText(`t = ${fmt(api.positiveModulo(M / TAU, 1) * Math.pow(a, 1.5))} 年 / T = ${fmt(Math.pow(a, 1.5))} 年`, box.x + box.w - 12, by + 4);
    ctx.restore();
  }

  function drawLaw(api, ctx, box, a, T, compact) {
    panel(ctx, box, '第三定律：真實行星的 T² 對 a³');
    const log = api.$('kepler-scale').value === 'log';
    const left = box.x + (compact ? 52 : 60), right = box.x + box.w - 16;
    const top = box.y + 36, bottom = box.y + box.h - 40;
    let toX, toY, ticks;
    if (log) {
      const lo = -2, hi = 5;
      toX = v => left + (Math.log10(v) - lo) / (hi - lo) * (right - left);
      toY = v => bottom - (Math.log10(v) - lo) / (hi - lo) * (bottom - top);
      ticks = []; for (let k = lo; k <= hi; k++) ticks.push({ v: Math.pow(10, k), label: supNum(k) });
    } else {
      const max = Math.max(30000, a * a * a) * 1.05;
      const step = niceStep(max, 4);
      toX = v => left + v / max * (right - left);
      toY = v => bottom - v / max * (bottom - top);
      ticks = []; for (let v = 0; v <= max; v += step) ticks.push({ v, label: v >= 1000 ? `${v / 1000}k` : String(v) });
    }
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (const t of ticks) {
      const x = toX(t.v || 1e-9), y = toY(t.v || 1e-9);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#e2e8f0', 1);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, '#e2e8f0', 1);
      ctx.fillStyle = '#475569';
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      if (!compact || ticks.indexOf(t) % 2 === 0) ctx.fillText(t.label, x, bottom + 4);
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(t.label, left - 5, y);
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.fillStyle = '#475569'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText('a³（AU³）', (left + right) / 2, box.y + box.h - 4);
    ctx.save(); ctx.translate(box.x + 13, (top + bottom) / 2); ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = 'middle'; ctx.fillText('T²（年²）', 0, 0); ctx.restore();

    // T² = a³ 直線
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top, right - left, bottom - top); ctx.clip();
    const lo = log ? 0.01 : 0, hi = log ? 1e5 : 1e9;
    api.strokeSegment(ctx, { x: toX(lo || 1e-9), y: toY(lo || 1e-9) }, { x: toX(hi), y: toY(hi) }, '#2563eb', 1.6, [6, 4], 0.8);
    ctx.restore();
    ctx.fillStyle = '#2563eb'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(log ? 'T² = a³（斜率 1）' : 'T² = a³（過原點直線）', left + 8, top + 6);

    // 行星點
    let lastLabelX = -1e9, lastLabelY = 1e9;
    PLANETS.forEach(([name, pa, pT], i) => {
      const x = toX(pa ** 3), y = toY(pT * pT);
      ctx.fillStyle = '#1f2933'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
      ctx.font = `12px ${FONT}`; ctx.fillStyle = '#1f2933';
      if (log) {
        const below = i % 2 === 0;
        ctx.textAlign = below ? 'left' : 'right'; ctx.textBaseline = below ? 'top' : 'bottom';
        ctx.fillText(name, x + (below ? 7 : -7), y + (below ? 3 : -3));
      } else if (x - lastLabelX > 34 || Math.abs(y - lastLabelY) > 16) {
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText(name, x - 6, y - 2);
        lastLabelX = x; lastLabelY = y;
      }
    });
    // 目前軌道
    const cx = toX(a ** 3), cyy = toY(T * T);
    ctx.strokeStyle = '#ea580c'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cyy, 8, 0, TAU); ctx.stroke();
    // 圖例：目前軌道（放在右下角：行星都在對角線上，右下角是空的）
    ctx.fillStyle = '#ea580c'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const legend = `目前軌道 a = ${fmt(a)} AU`, legendW = ctx.measureText(legend).width;
    ctx.fillText(legend, right - 8, bottom - 14);
    ctx.beginPath(); ctx.arc(right - 20 - legendW, bottom - 14, 6, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  function drawSpeed(api, ctx, box, s) {
    const { a, e, K, phase, vp } = s;
    panel(ctx, box, '速率–時間（虛線：等時間分段）');
    const left = box.x + 52, right = box.x + box.w - 16, top = box.y + 34, bottom = box.y + box.h - 30;
    const vmax = vp * AUYR_KMS * 1.12;
    const step = niceStep(vmax, 3);
    const toX = f => left + f * (right - left), toY = v => bottom - v / vmax * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (let v = 0; v <= vmax; v += step) {
      const y = toY(v);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, '#e2e8f0', 1);
      ctx.fillStyle = '#475569'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(fmt(v, 2), left - 5, y);
    }
    for (let k = 0; k <= K; k++) {
      const f = api.positiveModulo((k - 0.5) / K, 1);
      api.strokeSegment(ctx, { x: toX(f), y: top }, { x: toX(f), y: bottom }, '#cbd5e1', 1, [3, 4]);
    }
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.fillStyle = '#475569'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('0', left, bottom + 4); ctx.fillText('T/2', toX(0.5), bottom + 4); ctx.fillText('T', right, bottom + 4);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('v（km/s）', left + 6, top + 4);
    // 曲線
    ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2; ctx.beginPath();
    const n = 400;
    for (let j = 0; j <= n; j++) {
      const f = j / n;
      const st = stateAt(TAU * f, a, e);
      const x = toX(f), y = toY(st.v * AUYR_KMS);
      if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    // 游標
    const st = stateAt(TAU * phase, a, e);
    const x = toX(phase), y = toY(st.v * AUYR_KMS);
    api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#ca8a04', 1.4);
    ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
