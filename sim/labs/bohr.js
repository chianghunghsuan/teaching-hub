// 波耳模型與物質波（氫原子）。
// 波耳模型：r_n = n²a₀（a₀ = 0.0529 nm）、v_n = v₁/n（v₁ = 2.19×10⁶ m/s）、E_n = −13.6/n² eV（動能 13.6/n²、電位能 −27.2/n²）。
// 德布羅意：λ = h/(mv)。把「n」當成連續變數，令圓軌道半徑 r = n²a₀、速率為該半徑的圓周運動速率 v = v₁/n，
//   則 mvr = nħ，2πr/λ = n：只有整數 n 時物質波繞一圈剛好首尾相接（駐波），非整數時接縫處接不起來，
//   繞很多圈疊加後還會互相抵消（K 圈平均振幅 = |sin(Kπn)/(K sin πn)|）。
// 躍遷：光子能量 ΔE = E_上 − E_下，λ = hc/ΔE（hc = 1239.84 eV·nm）；以 13.6 eV 計算（未做約化質量修正，誤差約 0.05%）。
// 動畫中電子繞行的角速度依真實比例 ∝ 1/n³（整體放慢）；波的振幅與光子波形為示意。
(() => {
  const ID = 'bohr';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2;
  const A0 = 0.0529;          // nm
  const RY = 13.6;            // eV
  const V1 = 2.19e6;          // m/s
  const HC = 1239.84;         // eV·nm
  const NMAX = 7;
  const LOOPS = 8;            // 疊加的圈數
  const UV_COLOR = '#8b80b0', IR_COLOR = '#9a6b6b';
  const SERIES = { 1: '萊曼系', 2: '巴耳末系', 3: '帕申系', 4: '布拉克系' };
  const GREEK = 'αβγδεζ';
  const C = { wave: '#2563eb', waveFaint: 'rgba(37,99,235,.32)', sum: '#7c3aed', electron: '#1f2933', nucleus: '#be123c',
    ok: '#15803d', bad: '#be123c', ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b' };

  const En = n => -RY / (n * n);
  const lambdaOf = (up, low) => HC / (En(up) - En(low));
  const lineName = (up, low) => {
    const g = GREEK[up - low - 1] || '';
    return low === 2 ? `H${g}` : low === 1 ? `Ly${g}` : low === 3 ? `Pa${g}` : `Br${g}`;
  };
  const band = nm => nm < 380 ? '紫外光' : nm > 750 ? '紅外光' : nm < 450 ? '紫光' : nm < 495 ? '藍光' : nm < 520 ? '藍綠光'
    : nm < 565 ? '綠光' : nm < 590 ? '黃光' : nm < 625 ? '橘光' : '紅光';

  let photon = null;          // { up, low, t0 }：最近一次躍遷（t0 = performance.now()）
  let switched = true;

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
  function sci(v, d = 2) {
    const e = Math.floor(Math.log10(Math.abs(v)));
    const m = v / 10 ** e;
    const sup = String(e).split('').map(c => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' })[c]).join('');
    return `${m.toFixed(d)}×10${sup}`;
  }
  const neg = s => String(s).replace('-', '−');
  const signed = (v, d = 2) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}`;
  function photonColor(api, nm, light = 46) {
    if (nm < 380) return UV_COLOR;
    if (nm > 750) return IR_COLOR;
    return api.wavelengthColor(nm, light);
  }

  function readN(api) {
    let n = api.number('bohr-n');
    if (api.$('bohr-snap').checked) {
      const r = Math.min(6, Math.max(1, Math.round(n)));
      if (r !== n) { api.$('bohr-n').value = String(r); n = r; }
    }
    return n;
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>波耳模型與物質波</h2>
  <p class="module-copy">把電子看成物質波 <span data-latex="\lambda=\dfrac{h}{mv}"></span>：只有當軌道周長剛好是波長的整數倍 <span data-latex="2\pi r=n\lambda"></span> 時，波繞一圈才能首尾相接形成駐波，這就是波耳的量子化條件。拖動連續的 n 看看非整數時會怎樣；再選兩個能階，讓電子躍遷放出光子。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>物質波（第 1 圈）</span><span style="color:rgba(37,99,235,.55)"><i class="dot"></i>繼續繞第 2、3 圈</span><span class="purple"><i class="dot"></i>繞 8 圈的疊加</span><span class="red"><i class="dot"></i>原子核／接縫</span><span style="color:#1f2933"><i class="dot"></i>電子</span><span class="orange"><i class="dot"></i>光子顏色依波長</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="bohr-b1">軌道半徑<small>…</small></div>
  <div class="badge" id="bohr-b2">能量<small>…</small></div>
  <div class="badge" id="bohr-b3">物質波<small>…</small></div>
  <div class="badge" id="bohr-b4">光子<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="bohr-canvas" role="img" aria-label="氫原子軌道上的物質波、能階圖與躍遷光子在電磁波譜上的位置。"></canvas></div>
<div class="controls">
  <div class="control"><label for="bohr-n">量子數 n（可連續調）：<span id="bohr-n-out">4.00</span></label>
    <input id="bohr-n" type="range" min="1" max="6" step="0.01" value="4"></div>
  <div class="control"><label for="bohr-up">躍遷：上能階</label>
    <select id="bohr-up"><option value="2">n = 2</option><option value="3" selected>n = 3</option><option value="4">n = 4</option><option value="5">n = 5</option><option value="6">n = 6</option><option value="7">n = 7</option></select></div>
  <div class="control"><label for="bohr-low">躍遷：下能階</label>
    <select id="bohr-low"><option value="1">n = 1（萊曼系）</option><option value="2" selected>n = 2（巴耳末系）</option><option value="3">n = 3（帕申系）</option><option value="4">n = 4（布拉克系）</option></select></div>
  <div class="control"><label for="bohr-speed">播放速度：<span id="bohr-speed-out">1.00x</span></label>
    <input id="bohr-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="bohr-emit">放出光子（上 → 下）</button>
  <button type="button" class="preset" data-set='{"bohr-n": 1}'>n = 1 基態</button>
  <button type="button" class="preset" data-set='{"bohr-n": 3}'>n = 3（三個波長）</button>
  <button type="button" class="preset" data-set='{"bohr-n": 3.5}'>n = 3.5（接不起來）</button>
  <button type="button" class="preset" data-set='{"bohr-up": 3, "bohr-low": 2}'>Hα 紅線（3 → 2）</button>
  <button type="button" class="preset" data-set='{"bohr-up": 2, "bohr-low": 1}'>Lyα 紫外（2 → 1）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="bohr-snap">只允許整數 n（量子化）</label>
  <label class="check"><input type="checkbox" id="bohr-loops" checked>畫出第 2、3 圈</label>
  <label class="check"><input type="checkbox" id="bohr-sum">顯示繞 8 圈的疊加</label>
  <label class="check"><input type="checkbox" id="bohr-electron" checked>顯示電子（波耳圓軌道）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先停在 n = 3：周長剛好放進 3 個波長，第 2、3 圈和第 1 圈完全重合，是穩定的駐波。慢慢拖到 3.5：接縫處（紅線）上下錯開，第 2、3 圈和第 1 圈對不上；打開「繞 8 圈的疊加」，紫色的波互相抵消到幾乎為零，這樣的軌道不能穩定存在。所以 mvr = nħ、r = n²a₀、E = −13.6/n² eV 都只能取整數 n。</p>
  <p><strong>強調：</strong>n 愈大，軌道半徑 ∝ n² 變大、速率 ∝ 1/n 變慢、物質波波長 ∝ n 變長，能階也愈來愈密。電子從高能階跳到低能階放出一個光子，hf = E_上 − E_下：落到 n = 1 是萊曼系（紫外）、落到 n = 2 是巴耳末系（可見光的 Hα 656 nm、Hβ 486 nm…）、落到 n = 3 是帕申系（紅外）。</p>
  <p><strong>比例：</strong>軌道圖會自動縮放（左下比例尺），內側較小的允許軌道依 n² 比例畫出；波的振幅與光子的波形是示意。分立譜線的實驗請看「氣體放電光譜」。</p>
</section>
<style>#bohr-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#bohr-canvas{height:1000px;min-height:960px}}</style>`,

    init(api) {
      const up = api.$('bohr-up'), low = api.$('bohr-low');
      const fix = changed => {
        if (Number(low.value) >= Number(up.value)) {
          if (changed === 'up') low.value = String(Math.max(1, Math.min(4, Number(up.value) - 1)));
          else up.value = String(Math.min(NMAX, Number(low.value) + 1));
        }
      };
      up.addEventListener('change', () => fix('up'));
      low.addEventListener('change', () => fix('low'));
      up.addEventListener('input', () => fix('up'));
      low.addEventListener('input', () => fix('low'));
      api.$('bohr-emit').addEventListener('click', () => {
        const u = Number(up.value), l = Number(low.value);
        photon = { up: u, low: l, t0: performance.now() };
        switched = false;
        // 先讓電子停在上能階（上能階 7 超出滑桿範圍時以 6 顯示）
        api.$('bohr-n').value = String(Math.min(6, u));
        api.redraw();
      });
    },

    playback(api) { return api.number('bohr-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('bohr-canvas'));
      api.clearCanvas(ctx, w, h);
      // 躍遷動畫：0.45 s 後電子跳到下能階
      const age = photon ? (performance.now() - photon.t0) / 1000 : Infinity;
      if (photon && !switched && age >= 0.45) { switched = true; api.$('bohr-n').value = String(Math.min(6, photon.low)); }
      const n = readN(api);
      const up = Number(api.$('bohr-up').value), low = Number(api.$('bohr-low').value);

      // 物理量
      const r = n * n * A0, E = -RY / (n * n), v = V1 / n, lam = TAU * A0 * n;
      const isInt = Math.abs(n - Math.round(n)) < 0.005;
      api.setText('bohr-n-out', n.toFixed(2));
      api.setText('bohr-speed-out', `${api.number('bohr-speed').toFixed(2)}x`);
      api.$('bohr-b1').innerHTML = `r = n²a₀ = ${r.toFixed(3)} nm<small>a₀ = 0.0529 nm（波耳半徑）；r ∝ n²</small>`;
      api.$('bohr-b2').innerHTML = `E = −13.6/n² = ${neg(E.toFixed(3))} eV<small>動能 ${signed(-E)}、電位能 ${signed(2 * E)} eV</small>`;
      api.$('bohr-b3').innerHTML = `λ = h/mv = ${lam.toFixed(3)} nm → 2πr/λ = ${n.toFixed(2)}<small>v = ${sci(v)} m/s；${isInt ? '整數：波首尾相接（駐波）' : '不是整數：接縫處接不起來'}</small>`;
      const show = photon && age < 1.6 ? photon : { up, low };
      const nm = lambdaOf(show.up, show.low);
      api.$('bohr-b4').innerHTML = `${show.up} → ${show.low}：ΔE = ${(En(show.up) - En(show.low)).toFixed(2)} eV，λ = ${nm.toFixed(1)} nm<small>${SERIES[show.low]} ${lineName(show.up, show.low)}，${band(nm)}${nm < 380 || nm > 750 ? '（看不見）' : ''}；λ = hc/ΔE</small>`;

      // 版面
      const compact = w < 680, pad = 10;
      let orbitBox, levelBox, specBox;
      if (compact) {
        const oh = Math.round(h * 0.42), lh = Math.round(h * 0.37);
        orbitBox = { x: pad, y: pad, w: w - 2 * pad, h: oh };
        levelBox = { x: pad, y: oh + 2 * pad, w: w - 2 * pad, h: lh };
        specBox = { x: pad, y: oh + lh + 3 * pad, w: w - 2 * pad, h: h - oh - lh - 4 * pad };
      } else {
        const ow = Math.round(w * 0.47);
        orbitBox = { x: pad, y: pad, w: ow - pad, h: h - 2 * pad };
        const rx = ow + pad, rw = w - rx - pad, lh = Math.round((h - 3 * pad) * 0.7);
        levelBox = { x: rx, y: pad, w: rw, h: lh };
        specBox = { x: rx, y: lh + 2 * pad, w: rw, h: h - lh - 3 * pad };
      }
      drawOrbit(api, ctx, orbitBox, n, isInt, age, compact);
      drawLevels(api, ctx, levelBox, n, isInt, up, low, age, compact);
      drawSpectrum(api, ctx, specBox, show.up, show.low, compact);
    }
  };

  // ---------- 軌道與物質波 ----------
  function drawOrbit(api, ctx, box, n, isInt, age, compact) {
    panel(ctx, box, '氫原子軌道上的物質波');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const cx = box.x + box.w / 2, cy = box.y + 30 + (box.h - 60) / 2;
    const R = Math.min(box.w, box.h - 60) * 0.34;          // 目前軌道的畫面半徑
    const pxPerNm = R / (n * n * A0);
    const A = R * 0.17;                                    // 波的振幅（示意）
    const t = api.time;
    const breathe = Math.cos(TAU * t / 2.4);               // 駐波隨時間振盪

    // 其他允許軌道（依 n² 比例）
    for (let k = 1; k <= 7; k++) {
      const rk = k * k * A0 * pxPerNm;
      if (Math.abs(k - n) < 0.005 || rk < 6 || rk > Math.hypot(box.w, box.h) / 2) continue;
      ctx.save(); ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rk, 0, TAU); ctx.stroke(); ctx.restore();
      if (rk > 16 && cy - rk > box.y + (compact ? 50 : 30)) haloText(ctx, `n=${k}`, cx, cy - rk, '#64748b', 12, 'center', 'middle', '');
    }
    // 目前軌道
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();

    // 波：第 k 圈在角度 φ 的位移 = A cos(n(φ + 2πk))·cos ωt（從 φ = 0、右側開始逆時針繞）
    const P = (phi, d) => ({ x: cx + (R + d) * Math.cos(phi), y: cy - (R + d) * Math.sin(phi) });
    const loopPath = k => {
      ctx.beginPath();
      const N = 360;
      for (let i = 0; i <= N; i++) {
        const phi = TAU * i / N;
        const p = P(phi, A * Math.cos(n * (phi + TAU * k)) * breathe);
        if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
    };
    if (api.$('bohr-loops').checked) {
      for (const k of [2, 1]) { ctx.strokeStyle = k === 1 ? 'rgba(37,99,235,.42)' : 'rgba(37,99,235,.24)'; ctx.lineWidth = 1.6; loopPath(k); ctx.stroke(); }
    }
    ctx.strokeStyle = C.wave; ctx.lineWidth = 2.6; loopPath(0); ctx.stroke();
    // 疊加
    let ampK = 1;
    if (api.$('bohr-sum').checked) {
      const s = Math.sin(Math.PI * n);
      ampK = Math.abs(s) < 1e-6 ? 1 : Math.abs(Math.sin(LOOPS * Math.PI * n) / (LOOPS * s));
      ctx.strokeStyle = C.sum; ctx.lineWidth = 3;
      ctx.beginPath();
      const N = 360;
      for (let i = 0; i <= N; i++) {
        const phi = TAU * i / N;
        let sum = 0;
        for (let k = 0; k < LOOPS; k++) sum += Math.cos(n * (phi + TAU * k));
        const p = P(phi, A * sum / LOOPS * breathe);
        if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.stroke();
    }
    // 接縫（φ = 0 與 φ = 2π）
    const d0 = A * breathe, d1 = A * Math.cos(TAU * n) * breathe;
    const mismatch = Math.abs(Math.cos(TAU * n) - 1);
    if (!(Math.abs(n - Math.round(n)) < 0.005)) {
      const p0 = P(0, d0), p1 = P(0, d1);
      api.strokeSegment(ctx, { x: cx + R - A - 6, y: cy }, { x: cx + R + A + 6, y: cy }, C.bad, 1, [2, 3]);
      ctx.fillStyle = C.bad;
      for (const p of [p0, p1]) { ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, TAU); ctx.fill(); }
      if (mismatch > 0.05) haloText(ctx, '紅點：接縫處接不起來！', box.x + (compact ? 12 : box.w - 12), box.y + (compact ? 32 : 10), C.bad, 13, compact ? 'left' : 'right', 'top');
      else haloText(ctx, '接縫幾乎對上（但仍不是整數）', box.x + (compact ? 12 : box.w - 12), box.y + (compact ? 32 : 10), C.bad, 13, compact ? 'left' : 'right', 'top');
    } else {
      haloText(ctx, `首尾相接：剛好 ${Math.round(n)} 個波長`, box.x + (compact ? 12 : box.w - 12), box.y + (compact ? 32 : 10), C.ok, 13, compact ? 'left' : 'right', 'top');
    }
    // 原子核
    ctx.fillStyle = C.nucleus; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
    text(ctx, '+', cx, cy, '#fff', 12, 'center', 'middle', '700 ');
    // 電子：角速度 ∝ 1/n³（真實比例，整體放慢）
    if (api.$('bohr-electron').checked) {
      const phi = TAU * 0.5 * t / (n * n * n);
      const e = P(phi, 0);
      ctx.fillStyle = C.electron; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, 6, 0, TAU); ctx.fill(); ctx.stroke();
      text(ctx, '−', e.x, e.y - 0.5, '#fff', 12, 'center', 'middle', '700 ');
    }
    // 光子：0.45 s 後從原子射出，1.6 s 後停在畫面邊緣
    if (photon && age >= 0.45) {
      const nm = lambdaOf(photon.up, photon.low);
      const col = photonColor(api, nm);
      const f = Math.min(1, (age - 0.45) / 1.0);
      const dir = { x: Math.cos(-0.55), y: Math.sin(-0.55) };        // 往右上
      const maxD = Math.min(box.w * 0.5, box.h * 0.62) - 30;
      const c = { x: cx + dir.x * (20 + f * maxD), y: cy + dir.y * (20 + f * maxD) };
      const wl = 5 + 15 * (Math.log(nm) - Math.log(90)) / (Math.log(4100) - Math.log(90));   // 示意的畫面波長
      ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath();
      for (let s = -46; s <= 46; s += 1) {
        const env = Math.exp(-(s * s) / (2 * 20 * 20));
        const yy = 9 * env * Math.sin(TAU * s / wl);
        const x = c.x + dir.x * s - dir.y * yy, y = c.y + dir.y * s + dir.x * yy;
        if (s === -46) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const lab = `${lineName(photon.up, photon.low)} ${nm.toFixed(0)} nm ${nm < 380 ? '紫外' : nm > 750 ? '紅外' : ''}`.trim();
      haloText(ctx, lab, Math.min(c.x, box.x + box.w - 10), c.y + 22, col, 13, c.x > box.x + box.w - 90 ? 'right' : 'center', 'top');
    }
    // 比例尺
    let bar = 0.1;
    for (const cand of [0.02, 0.05, 0.1, 0.2, 0.5, 1]) if (cand * pxPerNm <= box.w * 0.3) bar = cand;
    const bx = box.x + 14, by = box.y + box.h - 16;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + bar * pxPerNm, y: by }, C.ink, 2);
    api.strokeSegment(ctx, { x: bx, y: by - 4 }, { x: bx, y: by + 4 }, C.ink, 1.5);
    api.strokeSegment(ctx, { x: bx + bar * pxPerNm, y: by - 4 }, { x: bx + bar * pxPerNm, y: by + 4 }, C.ink, 1.5);
    text(ctx, `${bar} nm`, bx, by - 6, C.axis, 12, 'left', 'bottom');
    if (api.$('bohr-sum').checked) haloText(ctx, `紫：8 圈疊加後振幅 ${(ampK * 100).toFixed(0)}%`, box.x + box.w - 14, box.y + box.h - 16, C.sum, 13, 'right', 'middle');
    ctx.restore();
  }

  // ---------- 能階圖 ----------
  function drawLevels(api, ctx, box, n, isInt, up, low, age, compact) {
    panel(ctx, box, '氫原子能階 Eₙ = −13.6/n² eV');
    const top = box.y + 58, bottom = box.y + box.h - 22;
    const labelW = compact ? 50 : 58;
    const x0 = box.x + labelW, x1 = box.x + box.w - (compact ? 70 : 84);
    const Emin = -14.2, Emax = 0.9;
    const toY = E => bottom - (E - Emin) / (Emax - Emin) * (bottom - top);
    ctx.save();
    // 游離能階
    api.strokeSegment(ctx, { x: x0, y: toY(0) }, { x: x1, y: toY(0) }, '#94a3b8', 1.2, [6, 4]);
    text(ctx, '0 eV', x1 + 6, toY(0) - 2, C.axis, 12, 'left', 'bottom');
    text(ctx, 'n = ∞（游離）', x0 - 6, toY(0) - 8, C.axis, 12, 'left', 'bottom');
    for (let k = 1; k <= NMAX; k++) {
      const y = toY(En(k));
      api.strokeSegment(ctx, { x: x0, y }, { x: x1, y }, C.ink, k <= 4 ? 1.8 : 1.2);
      if (k <= 4) {
        text(ctx, `n = ${k}`, x0 - 6, y, C.ink, 13, 'right', 'middle', '700 ');
        text(ctx, `${neg(En(k).toFixed(2))} eV`, x1 + 6, y, C.axis, 12, 'left', 'middle');
      }
    }
    // 各譜線系的躍遷（淡）＋ 選定的躍遷
    const groups = [1, 2, 3, 4];
    const gw = (x1 - x0) / groups.length;
    const sel = photon && age < 1.6 ? photon : { up, low };
    for (const [gi, l] of groups.entries()) {
      const gx = x0 + gw * gi + 10;
      const ups = [];
      for (let u = l + 1; u <= NMAX; u++) ups.push(u);
      const step = Math.min(12, (gw - 20) / ups.length);
      ups.forEach((u, j) => {
        const x = gx + j * step;
        const nm = lambdaOf(u, l);
        const on = u === sel.up && l === sel.low;
        const col = photonColor(api, nm, on ? 44 : 52);
        ctx.globalAlpha = on ? 1 : 0.45;
        api.drawArrow(ctx, x, toY(En(u)) + 2, x, toY(En(l)) - 1, col, on ? 1.1 : 0.6);
        ctx.globalAlpha = 1;
      });
      const nameY = toY(En(l)) + 6;
      if (l === 1) text(ctx, `${SERIES[l]}（紫外）`, gx - 4, nameY, C.axis, 13, 'left', 'top', '700 ');
      else if (!compact || l < 3) text(ctx, SERIES[l], gx - 4, nameY, C.axis, 13, 'left', 'top', '700 ');
    }
    // 選定躍遷的大箭頭標籤
    {
      const nm = lambdaOf(sel.up, sel.low);
      const col = photonColor(api, nm, 42);
      const gi = groups.indexOf(sel.low);
      const x = x0 + gw * gi + 10 + (sel.up - sel.low - 1) * Math.min(12, (gw - 20) / (NMAX - sel.low));
      const ym = (toY(En(sel.up)) + toY(En(sel.low))) / 2;
      const label = `${lineName(sel.up, sel.low)} ${nm.toFixed(0)} nm`;
      const tag = sel.low === 1 ? { y: toY(compact ? -12.6 : -4.45) } : sel.low >= 3 ? { y: toY(-2.45) } : { y: ym };
      ctx.font = `700 13px ${FONT}`;
      const tw = ctx.measureText(label).width + 20;
      let lx = x + 12;
      if (lx + tw > box.x + box.w - 6) lx = x - 12 - tw;
      api.drawSceneLabel(ctx, lx, tag.y - 14, label);
    }
    // 計算過程（放在 n = 2 與 n = 1 之間的空白處）
    {
      const nm = lambdaOf(sel.up, sel.low), dE = En(sel.up) - En(sel.low);
      const bx = x0 + gw + 6, by0 = toY(-5.2), lh = 21;
      const lines = [[`躍遷 n = ${sel.up} → ${sel.low}`, C.ink, '700 '],
        [`ΔE = (${neg(En(sel.up).toFixed(2))}) − (${neg(En(sel.low).toFixed(2))}) = ${dE.toFixed(2)} eV`, C.axis, ''],
        [`λ = hc/ΔE = 1240/${dE.toFixed(2)} = ${nm.toFixed(0)} nm`, C.axis, ''],
        [`${SERIES[sel.low]} ${lineName(sel.up, sel.low)}：${band(nm)}`, photonColor(api, nm, 38), '700 ']];
      if (toY(-11.8) - by0 > lines.length * lh) lines.forEach(([s, c, wgt], i) => text(ctx, s, bx, by0 + i * lh, c, 13, 'left', 'top', wgt));
    }
    // 目前連續 n 的位置
    const yn = toY(-RY / (n * n));
    const col = isInt ? C.ok : C.bad;
    api.strokeSegment(ctx, { x: x0 - 4, y: yn }, { x: x1 + 4, y: yn }, col, 2, isInt ? [] : [5, 4]);
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x0 + 4, yn, 5, 0, TAU); ctx.fill();
    const msg = isInt ? `目前：電子在 n = ${Math.round(n)}` : `目前 n = ${n.toFixed(2)}：不是允許的能階`;
    haloText(ctx, msg, box.x + box.w - 12, box.y + 32, col, 13, 'right', 'top');
    ctx.restore();
  }

  // ---------- 電磁波譜（對數波長） ----------
  function drawSpectrum(api, ctx, box, up, low, compact) {
    panel(ctx, box, '光子在電磁波譜上的位置（對數座標）');
    const left = box.x + 16, right = box.x + box.w - 16;
    const top = box.y + (compact ? 60 : 44), bandH = Math.max(28, Math.min(46, box.h - 110));
    const lmin = 80, lmax = 4500;
    const toX = nm => left + (Math.log(nm) - Math.log(lmin)) / (Math.log(lmax) - Math.log(lmin)) * (right - left);
    ctx.save();
    // 底色：紫外、可見、紅外
    ctx.fillStyle = 'rgba(139,128,176,.16)'; ctx.fillRect(toX(lmin), top, toX(380) - toX(lmin), bandH);
    ctx.fillStyle = 'rgba(154,107,107,.14)'; ctx.fillRect(toX(750), top, toX(lmax) - toX(750), bandH);
    const g = ctx.createLinearGradient(toX(380), 0, toX(750), 0);
    for (let nm = 380; nm <= 750; nm += 10) g.addColorStop((toX(nm) - toX(380)) / (toX(750) - toX(380)), api.wavelengthColor(nm, 40));
    ctx.globalAlpha = 0.28; ctx.fillStyle = g; ctx.fillRect(toX(380), top, toX(750) - toX(380), bandH); ctx.globalAlpha = 1;
    text(ctx, '紫外', (toX(lmin) + toX(380)) / 2, top + bandH + 4, UV_COLOR, 13, 'center', 'top', '700 ');
    text(ctx, '可見光', (toX(380) + toX(750)) / 2, top + bandH + 4, C.axis, 13, 'center', 'top', '700 ');
    text(ctx, '紅外', (toX(750) + toX(lmax)) / 2, top + bandH + 4, IR_COLOR, 13, 'center', 'top', '700 ');
    // 全部譜線
    for (const l of [1, 2, 3, 4]) {
      for (let u = l + 1; u <= NMAX; u++) {
        const nm = lambdaOf(u, l), x = toX(nm);
        ctx.globalAlpha = 0.7;
        api.strokeSegment(ctx, { x, y: top + 3 }, { x, y: top + bandH - 3 }, photonColor(api, nm, 44), 1.4);
        ctx.globalAlpha = 1;
      }
    }
    // 刻度
    const ticks = compact ? [100, 300, 1000, 3000] : [100, 200, 500, 1000, 2000, 4000];
    for (const nm of ticks) {
      const x = toX(nm);
      api.strokeSegment(ctx, { x, y: top + bandH }, { x, y: top + bandH + 4 }, C.axis, 1);
    }
    const ty = top + bandH + 24;
    for (const nm of ticks) text(ctx, `${nm}`, toX(nm), ty, C.axis, 12, 'center', 'top');
    text(ctx, 'nm', right, ty + 16, C.axis, 12, 'right', 'top');
    // 選定的譜線
    const nm = lambdaOf(up, low), x = toX(nm), col = photonColor(api, nm, 44);
    api.strokeSegment(ctx, { x, y: top - 8 }, { x, y: top + bandH + 2 }, col, 4);
    const lab = `${SERIES[low]} ${lineName(up, low)}：${nm.toFixed(1)} nm`;
    ctx.font = `700 13px ${FONT}`;
    const tw = ctx.measureText(lab).width;
    const lx = Math.max(left, Math.min(right - tw, x - tw / 2));
    haloText(ctx, lab, lx, top - 10, col === UV_COLOR || col === IR_COLOR ? col : api.wavelengthColor(nm, 36), 13, 'left', 'bottom');
    ctx.restore();
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
