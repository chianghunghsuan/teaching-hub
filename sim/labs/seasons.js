// 四季成因：地軸傾斜 23.44°、方向固定（指向北極星），太陽直射點在南北回歸線之間移動。
// 太陽位置用天文年曆的低精度公式（2026 年，誤差 < 0.1°）：太陽黃經 λ、赤緯 δ = sin⁻¹(sin ε sin λ)、日地距離 r。
// 正午太陽仰角 h = 90° − |φ − δ|；晝長由日出方程式 cos H₀ = −tan φ tan δ（以太陽中心計、未計大氣折射）。
// 同一束光照在地面的面積 ∝ 1/sin h，所以單位面積受光 ∝ sin h。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'seasons';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI, DEG = Math.PI / 180;
  const DAYS_PER_SEC = 10;            // 播放速度 1x：每秒 10 天（一年約 37 秒）
  const YEAR_DAYS = 365;
  const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const KEY_DAYS = [                   // 2026 年（台灣時間）
    { day: 78, name: '春分', date: '3/20' }, { day: 171, name: '夏至', date: '6/21' },
    { day: 265, name: '秋分', date: '9/23' }, { day: 355, name: '冬至', date: '12/22' }
  ];
  const PERI = 2, APH = 185;          // 近日點 1/3、遠日點 7/6（2026 年）
  const COL = {
    sun: '#ca8a04', alt: '#ea580c', day: '#2563eb', observer: '#7c3aed',
    earthDay: '#93c5fd', earthNight: '#1e3a5f', axis: '#be123c'
  };
  const state = { day: 171, last: null };

  const mod = (v, p) => ((v % p) + p) % p;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // 2026 年第 d 天（0 = 1 月 1 日）台灣正午（UT 04:00）的太陽位置
  function sunAt(d) {
    const D = 9496.5 + d + 4 / 24;                     // 距 J2000.0 的日數
    const g = (357.529 + 0.98560028 * D) * DEG;        // 平近點角
    const q = 280.459 + 0.98564736 * D;                // 平黃經
    const lam = mod(q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g), 360);
    const eps = 23.439 - 0.00000036 * D;
    const dec = Math.asin(Math.sin(eps * DEG) * Math.sin(lam * DEG)) / DEG;
    const r = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
    return { lam, dec, r, eps };
  }
  function noonAltitude(phi, dec) { return 90 - Math.abs(phi - dec); }
  function dayLength(phi, dec) {                        // 小時
    const c = -Math.tan(phi * DEG) * Math.tan(dec * DEG);
    if (!isFinite(c)) return dec * phi > 0 ? 24 : dec === 0 ? 12 : 0;
    if (c <= -1) return 24;
    if (c >= 1) return 0;
    return 2 * Math.acos(c) / DEG / 15;
  }
  function dateText(d) {
    const di = Math.floor(mod(d, YEAR_DAYS));
    let m = 0; while (di >= MONTH_START[m + 1]) m++;
    return `${m + 1}月${di - MONTH_START[m] + 1}日`;
  }
  function latText(phi) {
    if (Math.abs(phi) < 0.01) return '0°（赤道）';
    return `${Math.abs(phi).toFixed(1)}°${phi > 0 ? 'N' : 'S'}`;
  }
  function hm(hours) {
    let H = Math.floor(hours), M = Math.round((hours - H) * 60);
    if (M === 60) { H++; M = 0; }
    return `${H} 時 ${String(M).padStart(2, '0')} 分`;
  }

  function panel(ctx, box, title) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    if (title) {
      ctx.fillStyle = '#475569'; ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(title, box.x + 12, box.y + 9);
    }
    ctx.restore();
  }
  // 被照亮的球（見 moonphase.js）：rot = 亮面在畫布上的方向，cosPsi = 觀看方向·指向光源方向
  function drawLitDisk(ctx, x, y, r, rot, cosPsi, lit, dark, edge) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = lit; ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, r * Math.min(1, Math.abs(cosPsi)), r, 0, Math.PI / 2, -Math.PI / 2, cosPsi < 0);
    ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  function haloText(ctx, text, x, y, color, font) {
    ctx.save();
    ctx.font = font; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>四季成因：地軸傾斜，不是距離</h2>
  <p class="module-copy">地軸傾斜約 23.5°，而且一年到頭都指向同一方向（北極星）。地球繞太陽公轉時，太陽直射點在南、北回歸線之間來回移動：正午太陽高度與晝長跟著改變，同一束陽光照到地面的面積也改變。地球最接近太陽是在 1 月初（北半球的冬天）。</p></div>
  <div class="legend"><span class="yellow"><i class="dot"></i>太陽光</span><span class="orange"><i class="dot"></i>正午太陽仰角</span><span class="blue"><i class="dot"></i>晝長</span><span class="purple"><i class="dot"></i>所選緯度</span><span class="red"><i class="dot"></i>地軸</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="seasons-b1">太陽直射緯度<small>…</small></div>
  <div class="badge" id="seasons-b2">正午太陽仰角<small>…</small></div>
  <div class="badge" id="seasons-b3">晝長<small>…</small></div>
  <div class="badge" id="seasons-b4">單位面積受光<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="seasons-canvas" role="img" aria-label="地球公轉軌道與固定方向的傾斜地軸、正午經線剖面的太陽直射點、同一束光照射地面的面積，以及全年正午太陽仰角與晝長圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="seasons-day">日期（2026 年）：<span id="seasons-day-out">6月21日</span></label>
    <input id="seasons-day" type="range" min="0" max="364" step="1" value="171"></div>
  <div class="control"><label for="seasons-lat">觀察地緯度 φ：<span id="seasons-lat-out">23.5°N</span></label>
    <input id="seasons-lat" type="range" min="-90" max="90" step="0.5" value="23.5"></div>
  <div class="control"><label for="seasons-speed">播放速度：<span id="seasons-speed-out">1.00x</span></label>
    <input id="seasons-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="seasons-summer">夏至（6/21）</button>
  <button type="button" class="preset" id="seasons-winter">冬至（12/22）</button>
  <button type="button" class="preset" id="seasons-equinox">春分／秋分</button>
  <button type="button" class="preset" id="seasons-lat-pre">赤道／北極</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="seasons-ghosts" checked>軌道上顯示二分二至的地球</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「夏至」：地軸北端傾向太陽，太陽直射北回歸線（23.5°N，通過嘉義、花蓮），台灣正午太陽幾乎在頭頂（仰角約 90°），晝長約 13.4 小時。再按「冬至」：地軸方向沒變，但地球跑到太陽另一側，北半球背向太陽，台灣正午仰角只剩約 43°，同一束陽光鋪開到約 1.5 倍的面積，晝長約 10.6 小時。兩個效應（光比較斜、白天比較短）讓冬天冷。</p>
  <p><strong>強調：</strong>不是距離造成四季：地球在 1 月初最靠近太陽（約 0.983 AU），7 月初最遠（約 1.017 AU），陽光強度只差約 ±3.4%，而且南、北半球季節相反。按「春分／秋分」：全球晝夜等長；按「赤道／北極」比較：赤道正午仰角變化小、晝長永遠約 12 小時；北極夏天永晝、冬天永夜，正午仰角最多 23.5°。</p>
  <p><strong>比例與簡化：</strong>軌道圖與剖面圖的大小、距離未按比例；晝長用 cos H₀ = −tan φ tan δ 以太陽中心計，未計大氣折射與太陽視半徑（實際白天約再長 6～10 分鐘）。日期以 2026 年計算，播放速度 1x 時每秒 10 天。</p>
</section>
<style>#seasons-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#seasons-canvas{height:1110px;min-height:1080px}}</style>`,

    init(api) {
      const setDay = d => { state.day = d; api.$('seasons-day').value = String(d); api.redraw(); };
      const setLat = p => { api.$('seasons-lat').value = String(p); api.redraw(); };
      api.$('seasons-day').addEventListener('input', () => { state.day = api.number('seasons-day'); });
      api.$('seasons-summer').addEventListener('click', () => setDay(171));
      api.$('seasons-winter').addEventListener('click', () => setDay(355));
      // 春分與秋分輪流切換
      api.$('seasons-equinox').addEventListener('click', () => setDay(Math.round(state.day) === 78 ? 265 : 78));
      // 緯度情境輪流切換：赤道 → 北極 → 台灣
      api.$('seasons-lat-pre').addEventListener('click', () => { const p = api.number('seasons-lat'); setLat(p === 0 ? 90 : p === 90 ? 23.5 : 0); });
    },

    playback(api) { return api.number('seasons-speed'); },

    reset(api) {
      state.day = 171; state.last = 0;
      api.$('seasons-day').value = '171';
    },

    draw(api) {
      const t = api.time;
      if (state.last === null || t < state.last) state.last = t;
      const dt = Math.min(0.25, t - state.last);
      state.last = t;
      if (dt > 0) {
        state.day = mod(state.day + dt * DAYS_PER_SEC, YEAR_DAYS);
        api.$('seasons-day').value = String(Math.floor(state.day));
      }
      const { ctx, w, h } = api.resizeCanvas(api.$('seasons-canvas'));
      api.clearCanvas(ctx, w, h);

      const day = state.day;
      const phi = api.number('seasons-lat');
      const sun = sunAt(day);
      const dec = sun.dec;
      const hNoon = noonAltitude(phi, dec);
      const L = dayLength(phi, dec);
      const I = Math.max(0, Math.sin(hNoon * DEG));
      const s = { day, phi, sun, dec, hNoon, L, I, compact: w < 680 };

      api.setText('seasons-day-out', dateText(day));
      api.setText('seasons-lat-out', latText(phi) + (Math.abs(phi - 23.5) < 0.01 ? '（台灣）' : ''));
      api.setText('seasons-speed-out', `${api.number('seasons-speed').toFixed(2)}x`);
      const di = Math.round(day);
      const actives = {
        'seasons-summer': di === 171, 'seasons-winter': di === 355, 'seasons-equinox': di === 78 || di === 265,
        'seasons-lat-pre': phi === 0 || phi === 90
      };
      for (const [id, on] of Object.entries(actives)) {
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }
      api.$('seasons-equinox').textContent = di === 78 ? '春分（再按：秋分）' : di === 265 ? '秋分（再按：春分）' : '春分／秋分';
      api.$('seasons-lat-pre').textContent = phi === 0 ? '赤道（再按：北極）' : phi === 90 ? '北極（再按：回台灣）' : '赤道／北極';

      const decTxt = Math.abs(dec) < 0.05 ? '0°（赤道）' : `${Math.abs(dec).toFixed(1)}°${dec > 0 ? 'N' : 'S'}`;
      api.$('seasons-b1').innerHTML = `太陽直射 ${decTxt}（赤緯 δ = ${dec >= 0 ? '+' : '−'}${Math.abs(dec).toFixed(1)}°）<small>${api.math('\\delta=\\sin^{-1}(\\sin 23.44^\\circ\\,\\sin\\lambda)')}，太陽黃經 λ = ${sun.lam.toFixed(0)}°</small>`;
      api.$('seasons-b2').innerHTML = hNoon > 0
        ? `正午太陽仰角 h = ${hNoon.toFixed(1)}°<small>${api.math('h=90^\\circ-|\\varphi-\\delta|')}，φ = ${latText(phi)}</small>`
        : `正午太陽在地平線下（永夜）<small>${api.math('h=90^\\circ-|\\varphi-\\delta|')} = ${hNoon.toFixed(1)}° &lt; 0</small>`;
      api.$('seasons-b3').innerHTML = `晝長 ${L.toFixed(1)} h${L >= 24 ? '（永晝）' : L <= 0 ? '（永夜）' : `（${hm(L)}）`}<small>${api.math('\\cos H_0=-\\tan\\varphi\\,\\tan\\delta')}，晝長 = 2H₀ ÷ 15°/h（未計折射）</small>`;
      api.$('seasons-b4').innerHTML = `單位面積受光 ∝ sin h = ${I.toFixed(2)}<small>同一束光鋪開 ${I > 0.01 ? (1 / I).toFixed(2) : '∞'} 倍面積；日地距離 ${sun.r.toFixed(3)} AU（1/r² 只差 ±3.4%）</small>`;

      // 版面
      const pad = 12;
      let orbitBox, secBox, beamBox, altBox, lenBox;
      if (s.compact) {
        const cw = w - 2 * pad;
        const hs = [250, 290, 170, 170];
        let y = pad;
        orbitBox = { x: pad, y, w: cw, h: hs[0] }; y += hs[0] + pad;
        secBox = { x: pad, y, w: cw, h: hs[1] }; y += hs[1] + pad;
        beamBox = { x: pad, y, w: cw, h: hs[2] }; y += hs[2] + pad;
        altBox = { x: pad, y, w: cw, h: hs[3] }; y += hs[3] + pad;
        lenBox = { x: pad, y, w: cw, h: h - y - pad };
      } else {
        const h1 = Math.round((h - 3 * pad) * 0.57);
        const ow = Math.round((w - 4 * pad) * 0.4), sw = Math.round((w - 4 * pad) * 0.33);
        orbitBox = { x: pad, y: pad, w: ow, h: h1 };
        secBox = { x: 2 * pad + ow, y: pad, w: sw, h: h1 };
        beamBox = { x: 3 * pad + ow + sw, y: pad, w: w - 4 * pad - ow - sw, h: h1 };
        const gw = Math.round((w - 3 * pad) / 2), y2 = 2 * pad + h1, h2 = h - y2 - pad;
        altBox = { x: pad, y: y2, w: gw, h: h2 };
        lenBox = { x: 2 * pad + gw, y: y2, w: w - 3 * pad - gw, h: h2 };
      }
      drawOrbit(api, ctx, orbitBox, s);
      drawSection(api, ctx, secBox, s);
      drawBeam(api, ctx, beamBox, s);
      drawYearGraph(api, ctx, altBox, s, 'alt');
      drawYearGraph(api, ctx, lenBox, s, 'len');
    }
  };

  // ---------- 公轉軌道（斜上方看）----------
  // 黃道座標：x 指向春分點方向、y 指向黃經 90°、z 指向黃道北極。地軸（北極）方向 n = (0, sin ε, cos ε) 固定。
  // 地球日心位置 = −r(cos λ, sin λ, 0)。畫面：+y 向右，−x 往遠處（上方），從北方斜上方 β 角看下去。
  function drawOrbit(api, ctx, box, s) {
    const { compact, sun } = s;
    panel(ctx, box, compact ? '公轉軌道（斜上方看；未按比例）' : '地球公轉：地軸始終指向同一方向（未按比例）');
    const beta = 27 * DEG, sb = Math.sin(beta), cb = Math.cos(beta);
    const top = box.y + 34;
    const S = Math.min((box.w - (compact ? 150 : 140)) / 2, (box.h - 34 - 70) / (2 * sb));
    const cx = box.x + box.w / 2, cy = top + (box.h - 34) / 2 - 4;
    const eps = sun.eps * DEG;
    const n = [0, Math.sin(eps), Math.cos(eps)];
    const view = [cb, 0, sb], up = [-sb, 0, cb];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const toScreen = p => ({ x: cx + S * p[1], y: cy - S * dot(p, up) });
    const earthPos = lam => [-Math.cos(lam * DEG), -Math.sin(lam * DEG), 0];   // 以 1 AU 圓軌道作圖

    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    // 軌道
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.ellipse(cx, cy, S, S * sb, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);

    const earths = [];
    if (api.$('seasons-ghosts').checked) {
      for (const K of KEY_DAYS) {
        const near = Math.abs(mod(K.day - s.day + YEAR_DAYS / 2, YEAR_DAYS) - YEAR_DAYS / 2) < 9;   // 目前地球就在這附近
        earths.push({ lam: sunAt(K.day).lam, r: compact ? 9 : 12, ghost: true, hide: near, labelR: near ? (compact ? 14 : 19) : (compact ? 9 : 12), name: K.name, date: K.date });
      }
    }
    earths.push({ lam: sun.lam, r: compact ? 14 : 19, ghost: false });
    // 由遠到近畫，太陽依深度插入
    const depth = e => dot(earthPos(e.lam), view);      // 越大越靠近觀察者
    earths.sort((a, b) => depth(a) - depth(b));
    let sunDrawn = false;
    const drawSun = () => {
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
      g.addColorStop(0, 'rgba(234,88,12,.5)'); g.addColorStop(1, 'rgba(234,88,12,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(cx, cy, compact ? 13 : 17, 0, TAU); ctx.fill();
      if (compact) { ctx.textAlign = 'left'; haloText(ctx, '太陽', cx + 20, cy - 14, '#a16207', `700 13px ${FONT}`); ctx.textAlign = 'center'; }
      else haloText(ctx, '太陽', cx, cy + 36, '#a16207', `700 13px ${FONT}`);
      sunDrawn = true;
    };
    // 二分二至標籤：春分（遠側）在上、秋分（近側）在下，夏至、冬至放在軌道外側（兩行）
    const drawGhostLabel = (e, P, q) => {
      ctx.textBaseline = 'middle';
      if (Math.abs(P[1]) > 0.5) {
        const right = P[1] > 0;
        ctx.textAlign = right ? 'left' : 'right';
        const lx = q.x + (right ? 1 : -1) * (e.labelR + 7);
        haloText(ctx, e.name, lx, q.y - 9, '#475569', `13px ${FONT}`);
        haloText(ctx, e.date, lx, q.y + 9, '#475569', `13px ${FONT}`);
      } else {
        ctx.textAlign = 'center';
        const ly = q.y + (P[0] < 0 ? -e.labelR - (e.hide ? 34 : 22) : e.labelR + 16);
        haloText(ctx, `${e.name} ${e.date}`, q.x, ly, '#475569', `13px ${FONT}`);
      }
      ctx.textAlign = 'center';
    };
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const e of earths) {
      if (!sunDrawn && depth(e) > 0) drawSun();
      const P = earthPos(e.lam), q = toScreen(P);
      if (e.hide) { drawGhostLabel(e, P, q); continue; }
      const sdir = [-P[0], -P[1], 0];                    // 指向太陽
      const rot = Math.atan2(-dot(sdir, up), sdir[1]);
      ctx.globalAlpha = e.ghost ? 0.55 : 1;
      drawLitDisk(ctx, q.x, q.y, e.r, rot, dot(sdir, view), COL.earthDay, COL.earthNight, '#1e3a5f');
      // 地軸（投影）
      const ax = n[1], ay = -dot(n, up), len = e.r * 1.75;
      api.strokeSegment(ctx, { x: q.x - ax * len, y: q.y - ay * len }, { x: q.x + ax * len, y: q.y + ay * len }, COL.axis, e.ghost ? 1.4 : 2.2);
      ctx.fillStyle = COL.axis; ctx.beginPath(); ctx.arc(q.x + ax * len, q.y + ay * len, e.ghost ? 2 : 3, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (e.ghost) {
        drawGhostLabel(e, P, q);
      } else {
        haloText(ctx, 'N', q.x + ax * (len + 9), q.y + ay * (len + 9), COL.axis, `700 13px ${FONT}`);
      }
    }
    if (!sunDrawn) drawSun();
    // 公轉方向
    {
      const lam = sun.lam + 28, P = earthPos(lam), q = toScreen(P), P2 = earthPos(lam + 6), q2 = toScreen(P2);
      api.drawArrow(ctx, q.x, q.y, q2.x, q2.y, '#64748b', 0.9);
    }
    // 近日點、遠日點
    const peri = toScreen(earthPos(sunAt(PERI).lam)), aph = toScreen(earthPos(sunAt(APH).lam));
    ctx.strokeStyle = '#475569'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.5;
    for (const p of [peri, aph]) { ctx.beginPath(); ctx.arc(p.x, p.y, 3.5, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569';
    if (!compact) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(`○ 近日點 1/3：0.983 AU（北半球冬天）`, box.x + 12, box.y + box.h - 44);
      ctx.fillText(`○ 遠日點 7/6：1.017 AU（北半球夏天）`, box.x + 12, box.y + box.h - 24);
    } else {
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText('○ 近日點 1/3（冬）、遠日點 7/6（夏）', box.x + 10, box.y + box.h - 22);
    }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.textAlign = 'right'; haloText(ctx, '近', peri.x - 7, peri.y, '#475569', `700 13px ${FONT}`);
    ctx.textAlign = 'left'; haloText(ctx, '遠', aph.x + 7, aph.y, '#475569', `700 13px ${FONT}`);
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillStyle = COL.axis;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('地軸北端 → 北極星方向', box.x + box.w - 12, box.y + (compact ? 30 : 10) + (compact ? 0 : 0));
    ctx.restore();
  }

  // ---------- 正午經線剖面：太陽光由右方射來 ----------
  function drawSection(api, ctx, box, s) {
    const { compact, dec, phi, hNoon } = s;
    panel(ctx, box, '過正午經線的剖面（太陽光由右方來）');
    const top = box.y + 32;
    const R = Math.min(box.w * 0.3, (box.h - 32) * 0.36);
    const cx = box.x + box.w * 0.42, cy = top + (box.h - 32) / 2 + 4;
    const pt = (ang, r = R) => ({ x: cx + r * Math.cos(ang * DEG), y: cy - r * Math.sin(ang * DEG) });
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    // 平行光
    for (let k = -4; k <= 4; k++) {
      const y = cy + k * R * 0.32;
      const dy = y - cy;
      const xEnd = Math.abs(dy) < R ? cx + Math.sqrt(R * R - dy * dy) : box.x + 4;
      api.strokeSegment(ctx, { x: box.x + box.w - 6, y }, { x: xEnd, y }, COL.sun, 1.4, null, Math.abs(dy) < R ? 0.55 : 0.22);
      if (Math.abs(dy) < R) {
        ctx.fillStyle = COL.sun; ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.moveTo(xEnd + 2, y); ctx.lineTo(xEnd + 10, y - 4); ctx.lineTo(xEnd + 10, y + 4); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // 地球：右半白天、左半夜晚
    drawLitDisk(ctx, cx, cy, R, 0, 0, '#dbeafe', '#334155', '#1e3a5f');
    // 地軸、赤道、回歸線
    const axisAng = 90 - dec;
    const np = pt(axisAng, R * 1.22), sp = pt(axisAng + 180, R * 1.22);
    api.strokeSegment(ctx, sp, np, COL.axis, 2);
    haloText(ctx, '北極', np.x + 4, np.y - 8, COL.axis, `700 13px ${FONT}`);
    const chord = (lat, color, width, dash) => {
      const a = pt(lat - dec), b = pt(180 - lat - dec);
      api.strokeSegment(ctx, a, b, color, width, dash);
      return { a, b };
    };
    chord(0, '#64748b', 1.2, [5, 4]);
    for (const lat of [23.44, -23.44]) chord(lat, '#94a3b8', 1, [2, 4]);
    for (const lat of [66.56, -66.56]) chord(lat, '#cbd5e1', 1, [2, 4]);
    ctx.font = `13px ${FONT}`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const eqL = pt(180 - dec);
    haloText(ctx, '赤道', eqL.x - 6, eqL.y, '#475569', `13px ${FONT}`);
    // 太陽直射點
    const ss = pt(0);
    ctx.fillStyle = COL.alt; ctx.beginPath(); ctx.arc(ss.x, ss.y, 4.5, 0, TAU); ctx.fill();
    // 所選緯度：白天段（實線粗）與夜晚段
    const { a: noonP, b: nightP } = chord(phi, COL.observer, 2.6, null);
    ctx.fillStyle = COL.observer; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(noonP.x, noonP.y, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
    void nightP;
    // 地平面（切線）與仰角
    const th = (phi - dec) * DEG;
    const zen = { x: Math.cos(th), y: -Math.sin(th) };          // 畫布方向的天頂
    let hor = { x: -zen.y, y: zen.x };                          // 切線
    if (hor.x < 0) hor = { x: -hor.x, y: -hor.y };              // 取朝向太陽那一側
    const hl = compact ? 34 : 44;
    if (Math.abs(phi) < 89.9 || true) {
      api.strokeSegment(ctx, { x: noonP.x - hor.x * hl * 0.6, y: noonP.y - hor.y * hl * 0.6 }, { x: noonP.x + hor.x * hl, y: noonP.y + hor.y * hl }, '#1f2933', 2);
      if (hNoon > 0) {
        const a0 = Math.atan2(hor.y, hor.x);
        ctx.strokeStyle = COL.alt; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(noonP.x, noonP.y, hl * 0.62, a0, 0, a0 > 0); ctx.stroke();
        // 射到所選地點的那一道光
        api.strokeSegment(ctx, { x: box.x + box.w - 6, y: noonP.y }, noonP, COL.sun, 2.4);
      }
    }
    // 標籤
    const lab1 = `φ = ${latText(phi)}`;
    const lab2 = hNoon > 0 ? `h = ${hNoon.toFixed(1)}°` : '正午太陽在地平線下';
    const lx = box.x + box.w - 12;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    haloText(ctx, lab1, lx, box.y + box.h - 30, COL.observer, `700 13px ${FONT}`);
    haloText(ctx, lab2, lx, box.y + box.h - 10, COL.alt, `700 13px ${FONT}`);
    ctx.textAlign = 'left';
    const decTxt = Math.abs(dec) < 0.05 ? '赤道' : `${Math.abs(dec).toFixed(1)}°${dec > 0 ? 'N' : 'S'}`;
    haloText(ctx, `● 直射點 ${decTxt}`, box.x + 12, box.y + box.h - 10, COL.alt, `13px ${FONT}`);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.font = `700 13px ${FONT}`; ctx.fillStyle = '#e2e8f0'; ctx.fillText('夜', cx - R * 0.55, cy + R * 0.62);
    haloText(ctx, '晝', cx + R * 0.35, cy + R * 0.62, '#1e3a5f', `700 13px ${FONT}`);
    ctx.restore();
  }

  // ---------- 同一束光照在地面 ----------
  function drawBeam(api, ctx, box, s) {
    const { hNoon, I, compact } = s;
    panel(ctx, box, '同一束陽光照在地面（正午）');
    const gy = box.y + box.h - (compact ? 46 : 58);
    const fx = box.x + box.w * 0.62, beamTop = box.y + 52;
    const W = Math.min(box.w * 0.24, 70);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    // 地面
    ctx.fillStyle = '#e7e5e4'; ctx.fillRect(box.x, gy, box.w, box.y + box.h - gy);
    api.strokeSegment(ctx, { x: box.x, y: gy }, { x: box.x + box.w, y: gy }, '#78716c', 1.6);
    // 直射時的面積（參考）
    ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.2;
    ctx.strokeRect(fx - W / 2, beamTop, W, gy - beamTop);
    ctx.beginPath(); ctx.rect(box.x, beamTop, box.w, box.h); ctx.clip();
    ctx.setLineDash([]);
    if (hNoon > 0) {
      const hr = hNoon * DEG;
      const Lf = W / Math.sin(hr);
      const d = { x: Math.cos(hr), y: -Math.sin(hr) };     // 指向太陽（右上）
      const far = 1000;
      const a = { x: fx - Lf / 2, y: gy }, b = { x: fx + Lf / 2, y: gy };
      ctx.fillStyle = 'rgba(250,204,21,.38)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineTo(b.x + d.x * far, b.y + d.y * far); ctx.lineTo(a.x + d.x * far, a.y + d.y * far); ctx.closePath(); ctx.fill();
      api.strokeSegment(ctx, a, { x: a.x + d.x * far, y: a.y + d.y * far }, COL.sun, 1.6);
      api.strokeSegment(ctx, b, { x: b.x + d.x * far, y: b.y + d.y * far }, COL.sun, 1.6);
      // 照射範圍
      api.strokeSegment(ctx, a, b, COL.alt, 5);
      // 仰角
      ctx.strokeStyle = COL.alt; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(b.x, b.y, 26, -hr, 0); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      haloText(ctx, `h = ${hNoon.toFixed(0)}°`, Math.min(b.x + 30, box.x + box.w - 60), b.y - 4, COL.alt, `700 13px ${FONT}`);
    }
    ctx.restore();
    ctx.save();
    ctx.font = `13px ${FONT}`; ctx.fillStyle = '#1f2933'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const tx = box.x + 12;
    if (hNoon > 0) {
      ctx.fillText(`照射面積 = 直射的 1/sin h = ${(1 / I).toFixed(2)} 倍`, tx, gy + 8);
      ctx.fillText(`單位面積受光 ∝ sin h = ${I.toFixed(2)}`, tx, gy + 27);
    } else {
      ctx.fillText('正午太陽仍在地平線下（極夜）', tx, gy + 8);
    }
    ctx.fillStyle = '#64748b';
    ctx.fillText('虛線框：太陽直射時', box.x + 12, box.y + 30);
    ctx.restore();
  }

  // ---------- 全年曲線 ----------
  function drawYearGraph(api, ctx, box, s, kind) {
    const { phi, day, compact } = s;
    const isAlt = kind === 'alt';
    panel(ctx, box, isAlt ? `正午太陽仰角（φ = ${latText(phi)}）` : `晝長（φ = ${latText(phi)}）`);
    const left = box.x + 44, right = box.x + box.w - 14, top = box.y + 34, bottom = box.y + box.h - 26;
    const vals = [];
    for (let d = 0; d <= YEAR_DAYS; d += 1) {
      const dec = sunAt(d).dec;
      vals.push(isAlt ? noonAltitude(phi, dec) : dayLength(phi, dec));
    }
    let lo, hi, step;
    if (isAlt) { lo = Math.min(0, Math.floor(Math.min(...vals) / 30) * 30); hi = 90; step = 30; }
    else { lo = 0; hi = 24; step = 6; }
    const X = d => left + d / YEAR_DAYS * (right - left), Y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (let v = lo; v <= hi + 1e-9; v += step) {
      api.strokeSegment(ctx, { x: left, y: Y(v) }, { x: right, y: Y(v) }, v === 0 && lo < 0 ? '#94a3b8' : '#e2e8f0', 1);
      ctx.fillStyle = '#475569'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(isAlt ? `${v}°` : `${v} h`, left - 5, Y(v));
    }
    for (let m = 0; m < 12; m++) {
      const x = X(MONTH_START[m]);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#f1f5f9', 1);
      if (!compact || m % 2 === 0) {
        ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillText(`${m + 1}月`, x + 2, bottom + 4);
      }
    }
    // 二分二至
    for (const K of KEY_DAYS) api.strokeSegment(ctx, { x: X(K.day), y: top }, { x: X(K.day), y: bottom }, '#cbd5e1', 1, [3, 3]);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    if (!isAlt) {
      api.strokeSegment(ctx, { x: left, y: Y(12) }, { x: right, y: Y(12) }, '#94a3b8', 1, [6, 4]);
      // 近日點、遠日點：說明季節與距離無關
      for (const [d, t] of [[PERI, '近日點'], [APH, '遠日點']]) {
        api.strokeSegment(ctx, { x: X(d), y: top }, { x: X(d), y: bottom }, '#64748b', 1.2, [1, 3]);
        ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.font = `13px ${FONT}`;
        haloText(ctx, t, X(d) + 4, top + 4, '#475569', `13px ${FONT}`);
      }
    } else {
      ctx.font = `13px ${FONT}`; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
      if (!compact) for (const K of KEY_DAYS) haloText(ctx, K.name, clamp(X(K.day), left + 16, right - 16), top + 4, '#64748b', `13px ${FONT}`);
    }
    // 曲線
    const color = isAlt ? COL.alt : COL.day;
    ctx.save();
    ctx.beginPath(); ctx.rect(left, top - 2, right - left, bottom - top + 4); ctx.clip();
    ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
    vals.forEach((v, i) => { const x = X(i), y = Y(v); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.restore();
    // 游標
    const cur = isAlt ? s.hNoon : s.L;
    const x = X(day);
    api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, COL.observer, 1.3);
    ctx.fillStyle = color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, Y(clamp(cur, lo, hi)), 5, 0, TAU); ctx.fill(); ctx.stroke();
    const txt = isAlt ? `${cur.toFixed(1)}°` : `${cur.toFixed(1)} h`;
    ctx.textAlign = x > (left + right) / 2 ? 'right' : 'left'; ctx.textBaseline = 'bottom';
    haloText(ctx, txt, x + (x > (left + right) / 2 ? -8 : 8), Y(clamp(cur, lo, hi)) - 6, color, `700 13px ${FONT}`);
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
