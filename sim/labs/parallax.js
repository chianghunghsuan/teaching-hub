// 恆星視差。
// 地球繞太陽一年，從不同位置看近處恆星，它相對於遙遠背景恆星的方向會來回移動。
// 視差角 p：從恆星看 1 AU 所張的角；d（pc）= 1/p（角秒）。1 pc = 206265 AU ≈ 3.086×10¹⁶ m ≈ 3.26 光年。
// 天空上的軌跡（黃道座標，地球日心黃經 L、恆星黃經 λ、黃緯 β）：
//   沿黃經方向 Δx = −p sin(L − λ)，沿黃緯方向 Δy = p sinβ cos(L − λ)
//   → 半長軸 p（平行黃道）、半短軸 p|sinβ| 的橢圓：黃道極（β = ±90°）是圓，黃道上（β = 0）是直線。
// 地球日心黃經：1 月 1 日約 100.5°（太陽黃經約 280.5°），每天增加 360°/365.25。
// 俯視圖的距離與角度極度誇大；望遠鏡視野依真實角秒比例（不含恆星本身的自行）。
(() => {
  const ID = 'parallax';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const YEAR_VIS = 12;          // 動畫中一年 12 秒（播放速度 1x）
  const PC_M = 3.0857e16, PC_LY = 3.2616;
  const STARS = {
    'parallax-proxima': { name: '比鄰星', d: 1.302, beta: -44.8, lam: 239.1 },
    'parallax-sirius': { name: '天狼星', d: 2.637, beta: -39.6, lam: 104.1 },
    'parallax-vega': { name: '織女星', d: 7.68, beta: 61.7, lam: 285.3 },
    'parallax-pole': { name: '黃道極附近的恆星', d: 2, beta: 90, lam: 270 },
    'parallax-ecl': { name: '黃道上的恆星', d: 2, beta: 0, lam: 270 }
  };
  const C = { earth: '#2563eb', sun: '#ea580c', star: '#ca8a04', starSky: '#facc15', sight: '#7c3aed', p: '#be123c',
    ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b' };
  const MONTH_DAY = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

  let lam = STARS['parallax-proxima'].lam;
  let presetName = '比鄰星';
  let trail = [];

  // ---------- 小工具 ----------
  function panel(ctx, r, title, fill = '#ffffff', titleColor = C.axis) {
    ctx.save();
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
    if (title) text(ctx, title, r.x + 12, r.y + 10, titleColor, 13, 'left', 'top', '700 ');
    ctx.restore();
  }
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function haloText(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '700 ', halo = 'rgba(255,255,255,.92)') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.strokeStyle = halo; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function sci(v, d = 2) {
    const e = Math.floor(Math.log10(Math.abs(v)));
    const sup = String(e).split('').map(c => ({ '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' })[c]).join('');
    return `${(v / 10 ** e).toFixed(d)}×10${sup}`;
  }
  function fmtArcsec(p) {
    if (p >= 0.1) return `${p.toFixed(3)}″`;
    if (p >= 0.001) return `${(p * 1000).toFixed(1)} mas`;
    return `${(p * 1e6).toFixed(0)} μas`;
  }
  const earthL = day => (100.5 + 360 * day / 365.25) * DEG;     // 地球日心黃經
  function dateOf(day) {
    let m = 11; while (m > 0 && day < MONTH_DAY[m]) m--;
    return `${m + 1} 月 ${Math.floor(day - MONTH_DAY[m]) + 1} 日`;
  }
  function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

  function setPreset(api, id) {
    const st = STARS[id];
    lam = st.lam; presetName = st.name;
    api.$('parallax-d').value = String(Math.log10(st.d));
    api.$('parallax-beta').value = String(st.beta);
    trail = [];
    api.redraw();
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>恆星視差</h2>
  <p class="module-copy">地球繞太陽一年，從軌道兩端看同一顆近處恆星，它相對於遙遠背景恆星的位置會來回移動。從恆星看 1 AU 所張的角就是視差角 p，距離 <span data-latex="d=\dfrac{1}{p}"></span>（d 以秒差距 pc、p 以角秒為單位）。</p></div>
  <div class="legend"><span class="orange"><i class="dot"></i>太陽</span><span class="blue"><i class="dot"></i>地球</span><span class="yellow"><i class="dot"></i>近處恆星與其視位置</span><span class="purple"><i class="dot"></i>視線</span><span class="red"><i class="dot"></i>視差角 p</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="parallax-b1">視差角<small>…</small></div>
  <div class="badge" id="parallax-b2">距離<small>…</small></div>
  <div class="badge" id="parallax-b3">軌跡形狀<small>…</small></div>
  <div class="badge" id="parallax-b4">量得到嗎<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="parallax-canvas" role="img" aria-label="地球公轉的俯視圖、望遠鏡中近處恆星一年畫出的視差橢圓，以及視差角與距離的關係圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="parallax-d">恆星距離 d：<span id="parallax-d-out">1.30 pc</span></label>
    <input id="parallax-d" type="range" min="0" max="3" step="0.0001" value="0.1146"></div>
  <div class="control"><label for="parallax-beta">恆星的黃緯 β：<span id="parallax-beta-out">−44.8°</span></label>
    <input id="parallax-beta" type="range" min="-90" max="90" step="0.1" value="-44.8"></div>
  <div class="control"><label for="parallax-speed">播放速度：<span id="parallax-speed-out">1.00x</span></label>
    <input id="parallax-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="parallax-proxima">比鄰星（1.30 pc）</button>
  <button type="button" class="preset" id="parallax-sirius">天狼星（2.64 pc）</button>
  <button type="button" class="preset" id="parallax-vega">織女星（7.7 pc）</button>
  <button type="button" class="preset" id="parallax-pole">黃道極的恆星（圓）</button>
  <button type="button" class="preset" id="parallax-ecl">黃道上的恆星（直線）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="parallax-sight" checked>顯示視線</label>
  <label class="check"><input type="checkbox" id="parallax-months" checked>標示月份</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先請學生伸出手指，左右眼輪流看：手指相對遠處背景跳動，就是視差。俯視圖中地球繞太陽轉，從地球看近處恆星的視線（紫色）掃過遙遠背景，恆星的視位置在背景上來回移動；半年後回到另一端。「望遠鏡視野」是真正看到的：比鄰星一年畫出一個長軸只有 1.5″ 的小橢圓。</p>
  <p><strong>強調：</strong>p 是從恆星看「地球軌道半徑 1 AU」的張角（不是看整個直徑），所以 d = 1 AU / tan p ≈ 1/p pc；1 pc = 206265 AU ≈ 3.26 光年。軌跡的形狀看恆星的黃緯：在黃道極附近是圓，在黃道上是來回的直線，長軸永遠是 2p。比鄰星 p = 0.768″ 是所有恆星中最大的，所以 1838 年貝塞爾才第一次量到恆星視差（天鵝座 61，約 0.3″）。</p>
  <p><strong>比例：</strong>俯視圖的恆星距離與角度極度誇大（真實的比鄰星距離是 1 AU 的 27 萬倍）。地面望遠鏡受大氣擾動，極限約 0.01″（約 100 pc）；依巴谷衛星約 0.001″；蓋亞（Gaia）衛星可達數十 μas，量到數千秒差距外。</p>
</section>
<style>#parallax-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#parallax-canvas{height:1000px;min-height:960px}}</style>`,

    init(api) {
      for (const id of Object.keys(STARS)) api.$(id).addEventListener('click', () => setPreset(api, id));
      // 手動拖動滑桿：不再是某顆特定的恆星
      for (const id of ['parallax-d', 'parallax-beta']) api.$(id).addEventListener('input', () => { trail = []; });
    },

    playback(api) { return api.number('parallax-speed'); },

    reset() { trail = []; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('parallax-canvas'));
      api.clearCanvas(ctx, w, h);
      const d = Math.pow(10, api.number('parallax-d'));
      const p = 1 / d;                                     // 角秒
      const beta = api.number('parallax-beta') * DEG;
      const day = api.positiveModulo(api.time / YEAR_VIS, 1) * 365.25;
      const L = earthL(day);

      // 介面
      api.setText('parallax-d-out', `${d < 10 ? d.toFixed(2) : d.toFixed(0)} pc`);
      api.setText('parallax-beta-out', `${beta < 0 ? '−' : ''}${Math.abs(beta / DEG).toFixed(1)}°`);
      api.setText('parallax-speed-out', `${api.number('parallax-speed').toFixed(2)}x`);
      for (const [id, st] of Object.entries(STARS)) {
        const on = Math.abs(Math.log10(d / st.d)) < 0.002 && Math.abs(beta / DEG - st.beta) < 0.06;
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }
      const named = Object.values(STARS).find(st => Math.abs(Math.log10(d / st.d)) < 0.002 && Math.abs(beta / DEG - st.beta) < 0.06);
      presetName = named ? named.name : '';
      const sinb = Math.abs(Math.sin(beta));
      api.$('parallax-b1').innerHTML = `視差角 p = ${fmtArcsec(p)}<small>${p >= 0.1 ? `= ${(p * 1000).toFixed(0)} mas；` : ''}1″ = 1/3600 度</small>`;
      api.$('parallax-b2').innerHTML = `d = 1/p = ${d < 10 ? d.toFixed(2) : d.toFixed(0)} pc<small>= ${(d * PC_LY).toFixed(d * PC_LY < 100 ? 2 : 0)} 光年 = ${sci(d * PC_M)} m</small>`;
      const shape = sinb > 0.985 ? '幾乎是圓' : sinb < 0.03 ? '幾乎是直線' : '橢圓';
      api.$('parallax-b3').innerHTML = `${shape}：長軸 2p = ${fmtArcsec(2 * p)}<small>短軸 2p|sin β| = ${fmtArcsec(2 * p * sinb)}（β = ${(beta / DEG).toFixed(1).replace('-', '−')}°）</small>`;
      const ground = p >= 0.01;
      api.$('parallax-b4').innerHTML = `${ground ? '地面望遠鏡量得到' : p >= 0.001 ? '需要太空望遠鏡' : '只有蓋亞衛星量得到'}<small>地面極限 ~0.01″；依巴谷 ~0.001″；蓋亞 ~數十 μas</small>`;

      // 天空位移（角秒）
      const dx = -p * Math.sin(L - lam * DEG), dy = p * Math.sin(beta) * Math.cos(L - lam * DEG);
      trail.push({ dx, dy });
      if (trail.length > 90) trail.shift();

      const compact = w < 680, pad = 10;
      let topBox, skyBox, graphBox;
      if (compact) {
        const th = Math.round(h * 0.37), sh = Math.round(h * 0.33);
        topBox = { x: pad, y: pad, w: w - 2 * pad, h: th };
        skyBox = { x: pad, y: th + 2 * pad, w: w - 2 * pad, h: sh };
        graphBox = { x: pad, y: th + sh + 3 * pad, w: w - 2 * pad, h: h - th - sh - 4 * pad };
      } else {
        const tw = Math.round(w * 0.45);
        topBox = { x: pad, y: pad, w: tw - pad, h: h - 2 * pad };
        const rx = tw + pad, rw = w - rx - pad, sh = Math.round((h - 3 * pad) * 0.56);
        skyBox = { x: rx, y: pad, w: rw, h: sh };
        graphBox = { x: rx, y: sh + 2 * pad, w: rw, h: h - sh - 3 * pad };
      }
      drawTop(api, ctx, topBox, d, L, day, compact);
      drawSky(api, ctx, skyBox, p, beta, day, dx, dy, compact);
      drawGraph(api, ctx, graphBox, d, compact);
    }
  };

  // ---------- 俯視圖（誇大） ----------
  function drawTop(api, ctx, box, d, L, day, compact) {
    panel(ctx, box, '俯視圖（距離與角度極度誇大）');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const bandY = box.y + 54;                                   // 背景恆星帶
    const bottomPad = 34;
    const ro = Math.min(box.w * 0.26, (box.h - 54 - bottomPad) * 0.19);     // 地球軌道半徑（px）
    const sun = { x: box.x + box.w / 2, y: box.y + box.h - bottomPad - ro - 18 };
    // 誇大的恆星距離：近的星畫得近，最遠 1000 pc 時接近背景帶
    const f = Math.min(1, Math.log10(d) / 3);
    const Dpx = Math.min(sun.y - bandY - 40, ro * (1.9 + f * 2.2) + 0);
    const Dmax = sun.y - bandY - 30;
    const starY = sun.y - Math.min(Dpx, Dmax);
    const star = { x: sun.x, y: starY };
    // 背景恆星帶
    ctx.fillStyle = 'rgba(15,23,42,.05)'; ctx.fillRect(box.x, bandY - 14, box.w, 28);
    const r = rng(11);
    for (let i = 0; i < 46; i++) {
      const x = box.x + 8 + r() * (box.w - 16), y = bandY - 10 + r() * 20;
      ctx.fillStyle = `rgba(51,65,85,${0.35 + 0.5 * r()})`;
      ctx.beginPath(); ctx.arc(x, y, 1 + r() * 1.6, 0, TAU); ctx.fill();
    }
    if (compact) text(ctx, '上方：遙遠背景恆星', box.x + box.w - 12, box.y + box.h - 14, C.muted, 13, 'right', 'middle');
    else text(ctx, '上方：遙遠的背景恆星（視為不動）', box.x + box.w - 12, box.y + box.h - 34, C.muted, 13, 'right', 'middle');
    // 地球軌道與月份
    ctx.strokeStyle = 'rgba(37,99,235,.45)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, ro, 0, TAU); ctx.stroke();
    // 畫面角度：恆星方向（黃經 λ）朝上
    const scr = Lr => { const a = Lr - lam * DEG + Math.PI / 2; return { x: sun.x + ro * Math.cos(a), y: sun.y - ro * Math.sin(a), a }; };
    if (api.$('parallax-months').checked) {
      for (let m = 0; m < 12; m++) {
        const q = scr(earthL(MONTH_DAY[m]));
        const ox = Math.cos(q.a), oy = -Math.sin(q.a);
        api.strokeSegment(ctx, { x: q.x - ox * 4, y: q.y - oy * 4 }, { x: q.x + ox * 4, y: q.y + oy * 4 }, '#64748b', 1.2);
        if (m % 3 === 0) haloText(ctx, `${m + 1}月`, q.x + ox * 16, q.y + oy * 14, C.muted, 13, 'center', 'middle', '');
      }
    }
    // 視差三角形：地球在與恆星方向垂直的位置（右側）
    const quad = { x: sun.x + ro, y: sun.y };
    api.strokeSegment(ctx, sun, quad, C.ink, 1.6);
    haloText(ctx, '1 AU', (sun.x + quad.x) / 2, sun.y + 6, C.ink, 13, 'center', 'top');
    api.strokeSegment(ctx, sun, star, '#94a3b8', 1.2, [4, 4]);
    api.strokeSegment(ctx, quad, star, C.p, 1.4, [5, 4]);
    // 角 p（在恆星處）
    const angA = Math.atan2(sun.y - star.y, sun.x - star.x), angB = Math.atan2(quad.y - star.y, quad.x - star.x);
    ctx.strokeStyle = C.p; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(star.x, star.y, 34, Math.min(angA, angB), Math.max(angA, angB)); ctx.stroke();
    haloText(ctx, 'p', star.x + 34 * Math.cos((angA + angB) / 2) + 6, star.y + 34 * Math.sin((angA + angB) / 2) + 4, C.p, 15, 'left', 'top');
    // 直角記號
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    ctx.strokeRect(sun.x, sun.y - 9, 9, 9);
    // 目前地球與視線
    const e = scr(L);
    if (api.$('parallax-sight').checked) {
      // 從地球經過恆星延伸到背景帶
      const t = (bandY - e.y) / (star.y - e.y);
      const hit = { x: e.x + (star.x - e.x) * t, y: bandY };
      api.strokeSegment(ctx, e, hit, C.sight, 1.6, [6, 4]);
      ctx.fillStyle = C.star; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(hit.x, hit.y, 6, 0, TAU); ctx.fill(); ctx.stroke();
      // 半年前後的兩端
      for (const s of [-1, 1]) {
        const q = { x: sun.x + s * ro, y: sun.y };
        const tt = (bandY - q.y) / (star.y - q.y);
        const hx = q.x + (star.x - q.x) * tt;
        ctx.strokeStyle = 'rgba(202,138,4,.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(hx, bandY, 6, 0, TAU); ctx.stroke();
      }
      haloText(ctx, '視位置', Math.max(box.x + 30, Math.min(box.x + box.w - 30, hit.x)), bandY + 16, C.star, 13, 'center', 'top');
    }
    // 太陽、恆星、地球
    const g = ctx.createRadialGradient(sun.x, sun.y, 2, sun.x, sun.y, 16);
    g.addColorStop(0, 'rgba(234,88,12,.5)'); g.addColorStop(1, 'rgba(234,88,12,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sun.x, sun.y, 16, 0, TAU); ctx.fill();
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sun.x, sun.y, 8, 0, TAU); ctx.fill();
    haloText(ctx, '太陽', sun.x - 12, sun.y + 6, C.sun, 13, 'right', 'top');
    ctx.fillStyle = C.star; drawStar(ctx, star.x, star.y, 8);
    haloText(ctx, presetName || '近處恆星', star.x - 12, star.y, C.star, 13, 'right', 'middle');
    ctx.fillStyle = C.earth; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(e.x, e.y, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
    haloText(ctx, '地球', e.x - Math.cos(e.a) * 24, e.y + Math.sin(e.a) * 24, C.earth, 13, 'center', 'middle');
    text(ctx, `日期：${dateOf(day)}`, box.x + 12, box.y + box.h - 14, C.muted, 13, 'left', 'middle');
    if (!compact) text(ctx, '從黃道北極往下看', box.x + box.w - 12, box.y + box.h - 14, C.muted, 13, 'right', 'middle');
    ctx.restore();
  }
  function drawStar(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5;
      if (i) ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); else ctx.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
    }
    ctx.closePath(); ctx.fill();
  }

  // ---------- 望遠鏡視野（真實角秒比例） ----------
  function drawSky(api, ctx, box, p, beta, day, dx, dy, compact) {
    panel(ctx, box, '望遠鏡視野：一年中恆星的視位置（真實比例）', '#0b1220', '#cbd5e1');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2, 8); ctx.clip();
    // 橢圓上方留月份標籤、下方留 2p 標示與比例尺
    const topE = box.y + 76, botE = box.y + box.h - 80;
    const cx = box.x + box.w / 2, cy = (topE + botE) / 2;
    const half = Math.min(box.w * 0.36, (botE - topE) / 2);
    const s = half / p;                                        // px / 角秒
    // 背景恆星（固定在視野中：太遠，視差可忽略）
    const r = rng(5);
    for (let i = 0; i < 70; i++) {
      const x = box.x + r() * box.w, y = box.y + 26 + r() * (box.h - 26), b = r();
      ctx.fillStyle = `rgba(226,232,240,${0.25 + 0.6 * b})`;
      ctx.beginPath(); ctx.arc(x, y, 0.6 + 1.3 * b * b, 0, TAU); ctx.fill();
    }
    // 十字與方向
    api.strokeSegment(ctx, { x: cx - half * 1.3, y: cy }, { x: cx + half * 1.3, y: cy }, 'rgba(148,163,184,.35)', 1, [3, 5]);
    api.strokeSegment(ctx, { x: cx, y: cy - half * 1.05 }, { x: cx, y: cy + half * 1.05 }, 'rgba(148,163,184,.35)', 1, [3, 5]);
    text(ctx, '黃道北 ↑', cx + 6, box.y + 34, '#94a3b8', 13, 'left', 'top');
    text(ctx, compact ? '← 東' : '← 東（黃經增加）', box.x + 12, box.y + 34, '#94a3b8', 13, 'left', 'top');
    // 軌跡橢圓
    const toS = (ax, ay) => ({ x: cx - ax * s, y: cy - ay * s });      // 東在左
    ctx.strokeStyle = 'rgba(250,204,21,.55)'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const Lr = TAU * i / 120;
      const q = toS(-p * Math.sin(Lr - lam * DEG), p * Math.sin(beta) * Math.cos(Lr - lam * DEG));
      if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
    }
    ctx.stroke(); ctx.setLineDash([]);
    // 月份
    if (api.$('parallax-months').checked) {
      for (let m = 0; m < 12; m++) {
        const Lr = earthL(MONTH_DAY[m]);
        const ax = -p * Math.sin(Lr - lam * DEG), ay = p * Math.sin(beta) * Math.cos(Lr - lam * DEG);
        const q = toS(ax, ay);
        ctx.fillStyle = 'rgba(250,204,21,.8)'; ctx.beginPath(); ctx.arc(q.x, q.y, 2.5, 0, TAU); ctx.fill();
        if (m % 3 === 0) {
          // 標籤往外側放（若軌跡幾乎是直線，改放上下交錯）
          let ox = q.x - cx, oy = q.y - cy; const n = Math.hypot(ox, oy) || 1;
          ox /= n; oy /= n;
          if (Math.abs(Math.sin(beta)) < 0.25) { ox = 0; oy = m % 6 === 0 ? -1 : 1; }
          haloText(ctx, `${m + 1}月`, q.x + ox * 18, q.y + oy * 16, '#fde68a', 13, 'center', 'middle', '', 'rgba(11,18,32,.9)');
        }
      }
    }
    // 軌跡尾巴與目前位置
    ctx.strokeStyle = 'rgba(250,204,21,.9)'; ctx.lineWidth = 2;
    ctx.beginPath();
    trail.forEach((t, i) => { const q = toS(t.dx, t.dy); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    ctx.stroke();
    const q = toS(dx, dy);
    const g = ctx.createRadialGradient(q.x, q.y, 1, q.x, q.y, 14);
    g.addColorStop(0, 'rgba(255,247,214,1)'); g.addColorStop(0.35, 'rgba(250,204,21,.6)'); g.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, 14, 0, TAU); ctx.fill();
    // 2p 標示
    const ex = toS(p, 0), wx = toS(-p, 0);
    const yL = cy + p * s * Math.abs(Math.sin(beta)) + 30;
    api.strokeSegment(ctx, { x: wx.x, y: yL }, { x: ex.x, y: yL }, '#fca5a5', 1.4);
    api.strokeSegment(ctx, { x: wx.x, y: yL - 4 }, { x: wx.x, y: yL + 4 }, '#fca5a5', 1.4);
    api.strokeSegment(ctx, { x: ex.x, y: yL - 4 }, { x: ex.x, y: yL + 4 }, '#fca5a5', 1.4);
    haloText(ctx, `2p = ${fmtArcsec(2 * p)}`, cx, yL + 6, '#fca5a5', 13, 'center', 'top', '700 ', 'rgba(11,18,32,.9)');
    // 比例尺
    const nice = [1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1];
    let bar = nice[0]; for (const v of nice) if (v * s <= box.w * 0.22) bar = v;
    const bx = box.x + 14, by = box.y + box.h - 16;
    api.strokeSegment(ctx, { x: bx, y: by }, { x: bx + bar * s, y: by }, '#e2e8f0', 2);
    text(ctx, fmtArcsec(bar).replace('.000', ''), bx + bar * s + 8, by, '#cbd5e1', 12, 'left', 'middle');
    if (!compact) text(ctx, '背景恆星太遠，視差小到看不出來', box.x + box.w - 12, by, '#94a3b8', 13, 'right', 'middle');
    ctx.restore();
    void day;
  }

  // ---------- p 對 d 的對數圖與測量極限 ----------
  function drawGraph(api, ctx, box, d, compact) {
    panel(ctx, box, '視差角 p 與距離 d（p = 1/d，對數座標）');
    const left = box.x + 54, right = box.x + box.w - 16, top = box.y + 36, bottom = box.y + box.h - 38;
    const xlo = 0, xhi = 5, ylo = -5, yhi = 0.3;                 // log10 d（pc）、log10 p（角秒）
    const toX = ld => left + (ld - xlo) / (xhi - xlo) * (right - left);
    const toY = lp => bottom - (lp - ylo) / (yhi - ylo) * (bottom - top);
    ctx.save();
    for (let k = xlo; k <= xhi; k++) {
      const x = toX(k);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, C.grid, 1);
      text(ctx, ['1', '10', '100', '1000', '10⁴', '10⁵'][k], x, bottom + 5, C.axis, 12, 'center', 'top');
    }
    for (let k = ylo; k <= 0; k++) {
      const y = toY(k);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, C.grid, 1);
      if (!compact || k % 2 === 0 || k === -5) text(ctx, ['10⁻⁵″', '10⁻⁴″', '0.001″', '0.01″', '0.1″', '1″'][k + 5], left - 5, y, C.axis, 12, 'right', 'middle');
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    text(ctx, '距離 d（pc）', (left + right) / 2, box.y + box.h - 6, C.axis, 13, 'center', 'bottom');
    // 測量極限
    const limits = [[-2, compact ? '地面 0.01″' : '地面望遠鏡 ~0.01″', '#ea580c'], [-3, compact ? '依巴谷 0.001″' : '依巴谷衛星 ~0.001″', '#0f766e'], [Math.log10(2e-5), compact ? '蓋亞 20 μas' : '蓋亞衛星 ~20 μas', '#7c3aed']];
    for (const [lp, name, col] of limits) {
      const y = toY(lp);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, col, 1.4, [6, 4]);
      haloText(ctx, name, left + 6, y - 3, col, 13, 'left', 'bottom', '');
    }
    // p = 1/d
    api.strokeSegment(ctx, { x: toX(0), y: toY(0) }, { x: toX(5), y: toY(-5) }, C.ink, 2);
    // 恆星
    const pts = [['比鄰星', 1.302], ['天狼星', 2.637], ['織女星', 7.68]];
    pts.forEach(([n, dd], i) => {
      const x = toX(Math.log10(dd)), y = toY(-Math.log10(dd));
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, TAU); ctx.fill();
      // 交錯放在直線上方（右上）與下方，避免互相重疊
      if (i === 1) haloText(ctx, n, x + 2, y + 10, C.ink, 13, 'left', 'top', '');
      else haloText(ctx, n, x + 7, y - 6, C.ink, 13, 'left', 'bottom', '');
    });
    // 銀河中心參考
    const gx = toX(Math.log10(8200));
    api.strokeSegment(ctx, { x: gx, y: top }, { x: gx, y: bottom }, '#94a3b8', 1, [2, 4]);
    text(ctx, '銀河中心', gx - 4, top + 4, C.muted, 12, 'right', 'top');
    // 目前
    const x = toX(Math.log10(d)), y = toY(-Math.log10(d));
    ctx.strokeStyle = C.star; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, 8, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
