// 偏振片與馬呂斯定律。
// 非偏振光：電場方向在垂直於傳播方向的平面上快速、隨機地改變。理想偏振片只讓「平行透射軸」的電場分量通過：
//   E → E cosΔθ，所以強度 I ∝ E² → I cos²Δθ（馬呂斯定律）。對非偏振光，cos² 對所有方向平均 = 1/2，故 I₁ = I₀/2。
// 三片：P₁(0°) → P₂(45°) → P₃(90°)：I = I₀/2 · cos²45° · cos²45° = I₀/8；拿掉中間片則 I = 0。
// 水面反光：入射角接近布魯斯特角（水 n ≈ 1.33，θ_B = tan⁻¹ n ≈ 53°）時，反射光幾乎只剩 s 偏振
//   （電場垂直入射面，也就是平行水面、水平方向）；偏光太陽眼鏡的透射軸是鉛直的，所以能擋掉反光。
// 角度：透射軸與鉛直方向的夾角，所有正面圖都畫成「迎著光看」。理想偏振片，與波長無關。
(() => {
  const ID = 'malus';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { E: '#ea580c', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', muted: '#64748b', pol: '#334155' };
  const DEG = Math.PI / 180;
  const VIS_FREQ = 1.1; // 畫面上電場振動頻率（Hz），真實光約 5×10¹⁴ Hz，已大幅放慢

  let lastTime = 0;

  function readParams(api) {
    const glare = api.$('malus-source').value === 'glare';
    const P = {
      glare,
      th1: glare ? 90 : api.number('malus-th1'),
      mid: !glare && api.$('malus-mid').checked,
      th2: api.number('malus-th2'),
      th3: api.number('malus-th3'),
      mono: api.$('malus-color').value === 'mono',
      nm: api.number('malus-nm')
    };
    // 各段的強度（以 I₀ 為單位）與偏振方向（null = 非偏振）
    const I1 = glare ? 1 : 0.5;
    const I2 = P.mid ? I1 * Math.cos((P.th2 - P.th1) * DEG) ** 2 : I1;
    const pol2 = P.mid ? P.th2 : P.th1;
    const I3 = I2 * Math.cos((P.th3 - pol2) * DEG) ** 2;
    P.seg = [
      { I: 1, pol: null },
      { I: I1, pol: P.th1 },
      { I: I2, pol: pol2, from: P.mid ? P.th1 : null, prevI: I1 },
      { I: I3, pol: P.th3, from: pol2, prevI: I2 }
    ];
    P.I1 = I1; P.I2 = I2; P.I3 = I3; P.pol2 = pol2;
    return P;
  }
  // 由分析片角度算最後強度（畫圖用）
  function finalI(P, th3, withMid) {
    const pol2 = withMid ? P.th2 : P.th1;
    const I2 = withMid ? P.I1 * Math.cos((P.th2 - P.th1) * DEG) ** 2 : P.I1;
    return I2 * Math.cos((th3 - pol2) * DEG) ** 2;
  }

  // 角度 θ（由鉛直量起，迎著光看順時針為正）→ 畫面方向
  const dirOf = th => ({ x: Math.sin(th * DEG), y: -Math.cos(th * DEG) });
  function wrapDeg(d) { d = ((d % 180) + 180) % 180; return d > 90 ? 180 - d : d; } // 兩軸夾角 0–90°
  function fracText(I) {
    for (const den of [1, 2, 4, 8, 16, 32]) for (let num = 0; num <= den; num += 1) {
      if (Math.abs(I - num / den) < 5e-4) return num === 0 ? '0' : num === den ? 'I₀' : `${num === 1 ? '' : num}I₀/${den}`;
    }
    return `${I.toFixed(3)} I₀`;
  }
  function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  // ---------- 繪圖工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function lightRgb(api, P) { return P.mono ? api.wavelengthRgb(P.nm) : [255, 236, 200]; } // 暖白光
  // 亮背景上的光束：白光用淡暖白＋琥珀色邊；單色光用該波長顏色
  function beamStyle(api, P, I) {
    if (P.mono) {
      const [r, g, b] = api.wavelengthRgb(P.nm);
      return { fill: `rgba(${r},${g},${b},${0.08 + 0.72 * I})`, edge: `rgba(${r},${g},${b},${0.25 + 0.6 * I})` };
    }
    return { fill: `rgba(251,214,140,${0.10 + 0.75 * I})`, edge: `rgba(202,138,4,${0.20 + 0.65 * I})` };
  }
  // 雙向的透射軸線
  function axisLine(ctx, cx, cy, th, R, color, width, dash) {
    const d = dirOf(th);
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(cx - d.x * R, cy - d.y * R); ctx.lineTo(cx + d.x * R, cy + d.y * R); ctx.stroke();
    ctx.restore();
  }

  // 偏振片正面圖：灰色圓盤、平行透射軸的細線、粗的透射軸
  function drawPolarizer(ctx, cx, cy, R, th, present) {
    if (!present) {
      ctx.save(); ctx.setLineDash([5, 5]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke(); ctx.restore();
      ctx.fillStyle = 'rgba(248,250,252,.92)'; ctx.fillRect(cx - 26, cy + R * 0.5 - 10, 52, 20);
      text(ctx, '（未放）', cx, cy + R * 0.5, '#64748b', 13, 'center');
      return;
    }
    ctx.save();
    ctx.fillStyle = 'rgba(100,116,139,.20)';
    ctx.strokeStyle = C.pol; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.clip();
    const d = dirOf(th), n = { x: -d.y, y: d.x };
    ctx.strokeStyle = 'rgba(51,65,85,.35)'; ctx.lineWidth = 1;
    for (let k = -R; k <= R; k += 7) {
      ctx.beginPath();
      ctx.moveTo(cx + n.x * k - d.x * R, cy + n.y * k - d.y * R);
      ctx.lineTo(cx + n.x * k + d.x * R, cy + n.y * k + d.y * R);
      ctx.stroke();
    }
    ctx.restore();
    axisLine(ctx, cx, cy, th, R + 7, C.pol, 3);
  }

  // 電場正面圖（迎著光看）。seg.pol = null 表示非偏振
  function drawEView(ctx, api, cx, cy, R, seg, t, showProj, compact) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    api.strokeSegment(ctx, { x: cx - R + 4, y: cy }, { x: cx + R - 4, y: cy }, C.grid, 1);
    api.strokeSegment(ctx, { x: cx, y: cy - R + 4 }, { x: cx, y: cy + R - 4 }, C.grid, 1);
    const Lmax = R - 6;
    const osc = Math.cos(2 * Math.PI * VIS_FREQ * t);
    if (seg.pol === null) {
      // 非偏振：方向每 0.22 s 隨機換一次，淡線是最近幾個方向
      const slot = Math.floor(t / 0.22);
      for (let k = 1; k <= 7; k += 1) axisLine(ctx, cx, cy, hash(slot - k) * 180, Lmax, 'rgba(234,88,12,.25)', 1.5);
      const th = hash(slot) * 180;
      const d = dirOf(th), L = Lmax * Math.cos(2 * Math.PI * VIS_FREQ * 2.3 * t);
      if (Math.abs(L) > 4) api.drawArrow(ctx, cx, cy, cx + d.x * L, cy + d.y * L, C.E, 1);
      return;
    }
    const amp = Lmax * Math.sqrt(seg.I); // 電場振幅 ∝ √I
    if (showProj && seg.from != null) {
      // 入射前的電場方向（灰虛線）與投影：只有平行透射軸的分量 E cosΔθ 通過
      const dp = dirOf(seg.from);
      const prevLen = Lmax * Math.sqrt(seg.prevI);
      axisLine(ctx, cx, cy, seg.from, prevLen, '#94a3b8', 1.6, [4, 3]);
      axisLine(ctx, cx, cy, seg.pol, Lmax, 'rgba(51,65,85,.35)', 1);
      const tip = { x: cx + dp.x * prevLen, y: cy + dp.y * prevLen };
      const d = dirOf(seg.pol), c = dp.x * d.x + dp.y * d.y;
      const foot = { x: cx + d.x * prevLen * c, y: cy + d.y * prevLen * c };
      api.strokeSegment(ctx, tip, foot, '#94a3b8', 1, [2, 3]);
    }
    axisLine(ctx, cx, cy, seg.pol, amp, 'rgba(234,88,12,.35)', 2);
    const d = dirOf(seg.pol), L = amp * osc;
    if (Math.abs(L) > 4) api.drawArrow(ctx, cx, cy, cx + d.x * L, cy + d.y * L, C.E, 1);
    if (amp < 2) {
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(cx - 22, cy + R * 0.42 - 9, 44, 18);
      text(ctx, 'E = 0', cx, cy + R * 0.42, C.muted, 13, 'center');
    }
  }

  function drawLamp(ctx, cx, cy, s, rgb) {
    const [r, g, b] = rgb;
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, s * 1.5);
    grad.addColorStop(0, `rgba(${r},${g},${b},.9)`); grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(cx, cy, s * 1.5, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#fef3c7'; ctx.strokeStyle = '#a16207'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.15, s * 0.6, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#94a3b8'; ctx.fillRect(cx - s * 0.3, cy + s * 0.4, s * 0.6, s * 0.4);
  }
  function drawSun(ctx, cx, cy, s) {
    ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 2;
    for (let k = 0; k < 8; k += 1) {
      const a = k * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * s * 0.7, cy + Math.sin(a) * s * 0.7); ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); ctx.stroke();
    }
    ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.5, 0, 2 * Math.PI); ctx.fill();
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>偏振片與馬呂斯定律</h2>
  <p class="module-copy">光是橫波，電場在垂直傳播方向的平面上振動。偏振片只讓平行「透射軸」的電場分量 <span data-latex="E\cos\theta"></span> 通過，所以強度變成 <span data-latex="I=I_0\cos^2\theta"></span>（馬呂斯定律）。非偏振光通過第一片偏振片，強度剩一半。</p></div>
  <div class="legend" aria-label="偏振圖例">
    <span class="orange"><i class="dot"></i>電場 E 振動方向</span>
    <span class="yellow"><i class="dot"></i>光束（越淡越暗）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="malus-b1">第一片後<small></small></div>
  <div class="badge" id="malus-b2">中間片後<small></small></div>
  <div class="badge" id="malus-b3">檢偏片後<small></small></div>
  <div class="badge" id="malus-b4">總透射<small></small></div>
</div>
<div class="plot-wrap"><canvas id="malus-canvas" role="img" aria-label="光源、偏振片一、可選的中間偏振片、檢偏片與觀察屏排成一列；下方是迎著光看的電場振動方向與各段的光強度長條；另一張圖是最後強度對檢偏片角度的 cos 平方曲線。"></canvas></div>
<div class="controls">
  <div class="control"><label for="malus-source">光源</label>
    <select id="malus-source"><option value="lamp" selected>非偏振光（燈泡）</option><option value="glare">水面反光（太陽眼鏡情境）</option></select></div>
  <div class="control" data-malus="lamp"><label for="malus-th1">偏振片 1 透射軸 θ₁：<span id="malus-th1-out">0°</span></label>
    <input id="malus-th1" type="range" min="0" max="180" step="1" value="0"></div>
  <div class="control" data-malus="lamp"><label for="malus-th2">中間片透射軸 θ₂：<span id="malus-th2-out">45°</span></label>
    <input id="malus-th2" type="range" min="0" max="180" step="1" value="45"></div>
  <div class="control"><label for="malus-th3"><span id="malus-th3-name">檢偏片</span>透射軸 θ₃：<span id="malus-th3-out">60°</span></label>
    <input id="malus-th3" type="range" min="0" max="180" step="1" value="60"></div>
  <div class="control"><label for="malus-color">光的顏色</label>
    <select id="malus-color"><option value="white" selected>白光</option><option value="mono">單色光（選波長）</option></select></div>
  <div class="control" data-malus-mono hidden><label for="malus-nm">波長 λ：<span id="malus-nm-out">550 nm</span></label>
    <input id="malus-nm" type="range" min="400" max="700" step="5" value="550"></div>
  <div class="control"><label for="malus-speed">播放速度：<span id="malus-speed-out">1.00x</span></label>
    <input id="malus-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="malus-p-par">平行（最亮）</button>
  <button type="button" class="preset" id="malus-p-cross">正交（全暗）</button>
  <button type="button" class="preset" id="malus-p-three">三片偏振片（中間 45°，I₀/8）</button>
  <button type="button" class="preset" id="malus-p-glare">太陽眼鏡看水面反光</button>
</div>
<div class="checks">
  <label class="check" data-malus="lamp"><input type="checkbox" id="malus-mid">放入中間偏振片</label>
  <label class="check"><input type="checkbox" id="malus-auto">檢偏片自動旋轉</label>
  <label class="check"><input type="checkbox" id="malus-proj" checked>顯示投影（入射電場 → 透射軸分量）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看最左邊的電場圖：燈泡發出的光，電場方向隨機亂跳（非偏振）。通過偏振片 1 後只剩一個方向，強度剩 I₀/2（各方向 cos²θ 的平均是 1/2）。再轉檢偏片：兩片平行最亮，正交全暗，中間依 cos²θ 變化；勾「檢偏片自動旋轉」，看右邊圖上的點沿 cos² 曲線走。注意電場振幅 ∝ cosθ，強度 ∝ 振幅平方，所以是 cos²θ。</p>
  <p><strong>強調：</strong>按「正交（全暗）」再按「三片偏振片」：在兩片正交的偏振片之間多插一片 45° 的，原本全暗反而變亮，I = I₀/2 · cos²45° · cos²45° = I₀/8。偏振片不是「篩子」把光擋掉而已，而是每一片都把電場投影到自己的透射軸上，所以中間片改變了偏振方向。</p>
  <p><strong>生活中：</strong>陽光以接近布魯斯特角（水面約 53°）入射時，反射光幾乎只剩電場平行水面（水平）的振動。偏光太陽眼鏡的透射軸是鉛直的，正好擋掉反光，看得到水面下；把頭側傾 90°，反光又回來。液晶螢幕發出的光也是偏振光，戴偏光眼鏡轉頭看時亮度會變。</p>
</section>
<style>#malus-canvas{height:min(70vh,600px);min-height:520px}
@media (max-width:760px){#malus-canvas{height:700px;min-height:660px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const sync = () => {
        const glare = api.$('malus-source').value === 'glare';
        document.querySelectorAll('#panel-malus [data-malus]').forEach(el => { el.hidden = el.dataset.malus !== (glare ? 'glare' : 'lamp'); });
        api.$('malus-th2').closest('.control').hidden = glare || !api.$('malus-mid').checked;
        document.querySelectorAll('#panel-malus [data-malus-mono]').forEach(el => { el.hidden = api.$('malus-color').value !== 'mono'; });
        api.$('malus-th3-name').textContent = glare ? '太陽眼鏡' : '檢偏片';
      };
      const presets = {
        'malus-p-par': () => { set('malus-source', 'lamp'); set('malus-th1', 0); set('malus-th3', 0); api.$('malus-mid').checked = false; },
        'malus-p-cross': () => { set('malus-source', 'lamp'); set('malus-th1', 0); set('malus-th3', 90); api.$('malus-mid').checked = false; },
        'malus-p-three': () => { set('malus-source', 'lamp'); set('malus-th1', 0); set('malus-th2', 45); set('malus-th3', 90); api.$('malus-mid').checked = true; },
        'malus-p-glare': () => { set('malus-source', 'glare'); set('malus-th3', 0); api.$('malus-mid').checked = false; }
      };
      const mark = id => document.querySelectorAll('#panel-malus .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); api.$('malus-auto').checked = false; mark(id); sync(); api.redraw(); });
      }
      for (const id of ['malus-th1', 'malus-th2', 'malus-th3', 'malus-source', 'malus-mid', 'malus-auto']) {
        api.$(id).addEventListener('input', () => { mark(null); sync(); });
        api.$(id).addEventListener('change', () => { mark(null); sync(); });
      }
      api.$('malus-color').addEventListener('change', sync);
      sync();
    },

    playback(api) { return api.number('malus-speed'); },

    reset() { lastTime = 0; },

    draw(api) {
      const now = api.time;
      const dt = now >= lastTime ? Math.min(0.1, now - lastTime) : 0;
      lastTime = now;
      // 檢偏片自動旋轉：每秒 30°（播放時間）
      if (api.$('malus-auto').checked && dt > 0) {
        const v = (api.number('malus-th3') + 30 * dt) % 180;
        api.$('malus-th3').value = String(v);
      }
      const P = readParams(api);
      const th3Shown = Math.round(P.th3);
      api.setText('malus-th1-out', `${P.th1.toFixed(0)}°`);
      api.setText('malus-th2-out', `${P.th2.toFixed(0)}°`);
      api.setText('malus-th3-out', `${th3Shown}°`);
      api.setText('malus-nm-out', `${P.nm.toFixed(0)} nm`);
      api.setText('malus-speed-out', `${api.number('malus-speed').toFixed(2)}x`);

      const d2 = wrapDeg(P.th2 - P.th1), d3 = wrapDeg(P.th3 - P.pol2);
      api.$('malus-b1').innerHTML = P.glare
        ? `反光 I₁ = I₀（已偏振）<small>接近布魯斯特角 ${api.math('\\tan\\theta_B=n')}，反射光幾乎只有水平振動</small>`
        : `第一片後 I₁ = I₀/2<small>非偏振光：${api.math('\\overline{\\cos^2\\theta}=\\tfrac12')}，與 θ₁ 無關</small>`;
      api.$('malus-b2').innerHTML = P.mid
        ? `中間片後 I₂ = ${fracText(P.I2)}<small>${api.math('I_2=I_1\\cos^2(\\theta_2-\\theta_1)')}，夾角 ${d2.toFixed(0)}°</small>`
        : `未放中間片<small>${P.glare ? '太陽眼鏡情境只有一片' : '勾選「放入中間偏振片」試試看'}</small>`;
      api.$('malus-b3').innerHTML = `${P.glare ? '太陽眼鏡後' : '檢偏片後'} I = ${fracText(P.I3)}<small>${api.math(P.mid ? 'I=I_2\\cos^2(\\theta_3-\\theta_2)' : P.glare ? 'I=I_0\\cos^2(\\theta_3-90^\\circ)' : 'I=I_1\\cos^2(\\theta_3-\\theta_1)')}，夾角 ${d3.toFixed(0)}°</small>`;
      api.$('malus-b4').innerHTML = `總透射 I/I₀ = ${(P.I3 * 100).toFixed(1)}%<small>${P.glare ? '以反光強度為 I₀' : '理想偏振片；E 振幅 ∝ √I'}</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('malus-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      const t = now;

      // ---------- 版面 ----------
      let bench, eRow, bars, graph;
      if (compact) {
        bench = { x: 6, y: 6, w: w - 12, h: 150 };
        eRow = { x: 6, y: bench.y + bench.h + 6, w: w - 12, h: 98 };
        bars = { x: 6, y: eRow.y + eRow.h + 4, w: w - 12, h: 112 };
        graph = { x: 6, y: bars.y + bars.h + 8, w: w - 12, h: h - (bars.y + bars.h + 8) - 6 };
      } else {
        const lw = Math.round(w * 0.6);
        bench = { x: 10, y: 10, w: lw - 10, h: Math.round(h * 0.38) };
        eRow = { x: 10, y: bench.y + bench.h + 8, w: lw - 10, h: Math.round(h * 0.29) };
        bars = { x: 10, y: eRow.y + eRow.h + 6, w: lw - 10, h: h - (eRow.y + eRow.h + 6) - 10 };
        graph = { x: lw + 14, y: 10, w: w - lw - 24, h: h - 20 };
      }
      panel(ctx, bench, '#f8fafc');
      panel(ctx, eRow, '#f8fafc');
      panel(ctx, bars, '#f8fafc');

      // 五個站：光源、P1、P2、檢偏片、觀察屏
      const n = 5;
      const sp = bench.w / n;
      const sx = i => bench.x + sp * (i + 0.5);
      const mx = i => (sx(i) + sx(i + 1)) / 2; // 第 i 段光的中點
      const beamY = bench.y + bench.h * 0.47;
      const R = Math.min(compact ? 30 : 56, sp * 0.36, bench.h * 0.3);
      // 光束（每段亮度依強度）
      const bh = compact ? 12 : 18;
      const band = (a, b, I) => {
        const st = beamStyle(api, P, I);
        const L = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / L * bh / 2, ny = (b.x - a.x) / L * bh / 2;
        ctx.fillStyle = st.fill;
        ctx.beginPath(); ctx.moveTo(a.x + nx, a.y + ny); ctx.lineTo(b.x + nx, b.y + ny); ctx.lineTo(b.x - nx, b.y - ny); ctx.lineTo(a.x - nx, a.y - ny); ctx.closePath(); ctx.fill();
        api.strokeSegment(ctx, { x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, st.edge, 1.2);
        api.strokeSegment(ctx, { x: a.x - nx, y: a.y - ny }, { x: b.x - nx, y: b.y - ny }, st.edge, 1.2);
        if (I > 0.002 && L > 40) {
          const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
          api.drawArrow(ctx, m.x - 8 * ux, m.y - 8 * uy, m.x + 8 * ux, m.y + 8 * uy, st.edge, 0.8);
        }
      };
      const labelY = beamY + R + (compact ? 22 : 28);
      // 各段在下方電場圖、長條圖的位置
      let segs;
      if (P.glare) {
        // 陽光以約 53°（布魯斯特角）斜射水面，反射光往右上，再沿水平方向進入眼鏡
        const tanB = 1.33, sinB = 0.8, cosB = 0.6;
        const W = { x: sx(1), y: beamY + R * 0.85 };
        const rise = { x: W.x + (W.y - beamY) * tanB, y: beamY };
        const tIn = Math.min(sp / sinB, (W.y - bench.y - 56) / cosB);
        const sun = { x: W.x - tIn * sinB, y: W.y - tIn * cosB };
        band(sun, W, 1);
        band(W, rise, 1);
        band(rise, { x: sx(3), y: beamY }, P.seg[1].I);
        band({ x: sx(3), y: beamY }, { x: sx(4), y: beamY }, P.seg[3].I);
        const ww = R * 2;
        ctx.fillStyle = 'rgba(37,99,235,.18)'; ctx.fillRect(W.x - ww / 2, W.y, ww, R * 0.4);
        ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k <= 24; k += 1) { const x = W.x - ww / 2 + ww * k / 24, y = W.y + 1.5 * Math.sin(k * 1.3); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
        api.strokeSegment(ctx, W, { x: W.x, y: W.y - R * 1.1 }, '#94a3b8', 1, [4, 3]);
        if (!compact) text(ctx, '法線', W.x + 4, W.y - R * 1.1, C.axis, 13, 'left');
        drawSun(ctx, sun.x, sun.y, compact ? 16 : 22);
        text(ctx, '陽光', sx(0), labelY, C.ink, 13, 'center', 'middle', 'bold ');
        text(ctx, compact ? '水面' : '水面反射', sx(1), labelY, C.ink, 13, 'center', 'middle', 'bold ');
        text(ctx, compact ? '約 53°' : '入射角約 53°', sx(1), labelY + 18, C.axis, 13, 'center');
        segs = [{ seg: P.seg[0], x: mx(0) }, { seg: P.seg[1], x: sx(2) }, { seg: P.seg[3], x: mx(3), proj: true }];
      } else {
        for (let i = 0; i < 4; i += 1) band({ x: sx(i), y: beamY }, { x: sx(i + 1), y: beamY }, P.seg[i].I);
        drawLamp(ctx, sx(0), beamY, compact ? 18 : 26, lightRgb(api, P));
        text(ctx, '光源', sx(0), labelY, C.ink, 13, 'center', 'middle', 'bold ');
        drawPolarizer(ctx, sx(1), beamY, R, P.th1, true);
        text(ctx, compact ? 'P₁' : '偏振片 1', sx(1), labelY, C.ink, 13, 'center', 'middle', 'bold ');
        text(ctx, `θ₁ = ${P.th1.toFixed(0)}°`, sx(1), labelY + 18, C.axis, 13, 'center');
        segs = [0, 1, 2, 3].map(i => ({ seg: P.seg[i], x: mx(i), proj: i === 3 || (i === 2 && P.mid) }));
      }
      // 2：中間片
      if (!P.glare) {
        drawPolarizer(ctx, sx(2), beamY, R, P.th2, P.mid);
        text(ctx, compact ? 'P₂' : '中間片', sx(2), labelY, P.mid ? C.ink : '#94a3b8', 13, 'center', 'middle', 'bold ');
        if (P.mid) text(ctx, `θ₂ = ${P.th2.toFixed(0)}°`, sx(2), labelY + 18, C.axis, 13, 'center');
      }
      // 3：檢偏片
      drawPolarizer(ctx, sx(3), beamY, R, P.th3, true);
      text(ctx, P.glare ? (compact ? '眼鏡' : '偏光太陽眼鏡') : (compact ? '檢偏片' : '檢偏片'), sx(3), labelY, C.ink, 13, 'center', 'middle', 'bold ');
      text(ctx, `θ₃ = ${th3Shown}°`, sx(3), labelY + 18, C.axis, 13, 'center');
      // 4：觀察屏（深色背景才看得出光的亮度）
      const sw = compact ? 40 : 64, shh = Math.min(R * 2.1, bench.h * 0.6);
      ctx.fillStyle = '#0b1220'; ctx.fillRect(sx(4) - sw / 2, beamY - shh / 2, sw, shh);
      const [lr, lg, lb] = lightRgb(api, P);
      if (P.I3 > 0.001) {
        const k = Math.min(1, P.I3 / (P.glare ? 1 : 0.5)); // 以第一片後的最亮為滿亮度
        const g = ctx.createRadialGradient(sx(4), beamY, 1, sx(4), beamY, sw * 0.48);
        g.addColorStop(0, `rgba(${lr},${lg},${lb},${k})`);
        g.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
        ctx.fillStyle = g; ctx.fillRect(sx(4) - sw / 2, beamY - shh / 2, sw, shh);
      }
      text(ctx, P.glare ? '眼睛看到' : '觀察屏', sx(4), labelY, C.ink, 13, 'center', 'middle', 'bold ');
      text(ctx, P.I3 < 0.001 ? '全暗' : `${(P.I3 * 100).toFixed(1)}%`, sx(4), labelY + 18, C.axis, 13, 'center');
      text(ctx, compact ? '偏振片畫成迎著光看的正面圖' : '偏振片畫成迎著光看的正面圖；粗線＝透射軸，角度由鉛直方向量起', bench.x + 8, bench.y + 14, C.axis, 13);

      // ---------- 電場正面圖 ----------
      const ER = Math.min(compact ? 30 : 46, (eRow.h - (compact ? 30 : 34)) / 2, sp * 0.4);
      const eY = eRow.y + (compact ? 22 : 26) + ER;
      text(ctx, compact ? '各段光的電場 E（迎著光看）' : '各段光的電場 E 振動方向（迎著光看；振動已大幅放慢；箭頭長 ∝ 振幅 E）', eRow.x + 8, eRow.y + 13, C.E, 13, 'left', 'middle', 'bold ');
      const showProj = api.$('malus-proj').checked;
      for (const sg of segs) {
        drawEView(ctx, api, sg.x, eY, ER, sg.seg, t, showProj && sg.proj, compact);
        if (!(P.glare && sg.seg === P.seg[0])) api.strokeSegment(ctx, { x: sg.x, y: beamY + bh / 2 + 2 }, { x: sg.x, y: bench.y + bench.h - 2 }, '#cbd5e1', 1, [2, 3]);
      }

      // ---------- 強度長條 ----------
      text(ctx, P.glare ? '光強度（以反光為 I₀）' : '光強度 I（以光源為 I₀）', bars.x + 8, bars.y + 13, C.ink, 13, 'left', 'middle', 'bold ');
      const bTop = bars.y + 30, bBot = bars.y + bars.h - 24;
      const barW = Math.min(compact ? 26 : 40, sp * 0.4);
      for (const sg of segs) {
        const I = sg.seg.I;
        const x = sg.x - barW / 2, H = bBot - bTop;
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x, bTop, barW, H);
        ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, bTop + 0.5, barW - 1, H - 1);
        const st = beamStyle(api, P, Math.max(0.35, I));
        ctx.fillStyle = st.edge; ctx.fillRect(x + 1, bBot - H * I, barW - 2, H * I);
        const label = P.glare && sg.seg === P.seg[0] ? '陽光' : fracText(I);
        text(ctx, label, sg.x, bBot + 12, C.ink, 13, 'center', 'middle', 'bold ');
      }
      // I₀/2 參考線
      if (!P.glare) {
        const yh = bBot - (bBot - bTop) * 0.5;
        api.strokeSegment(ctx, { x: bars.x + 6, y: yh }, { x: bars.x + bars.w - 6, y: yh }, '#94a3b8', 1, [4, 4]);
        if (!compact) text(ctx, 'I₀/2', bars.x + bars.w - 8, yh - 9, C.axis, 13, 'right');
      }

      // ---------- I 對檢偏片角度 ----------
      panel(ctx, graph);
      const pad = { l: compact ? 46 : 54, r: 14, t: compact ? 46 : 52, b: 30 };
      const g = { x: graph.x + pad.l, y: graph.y + pad.t, w: graph.w - pad.l - pad.r, h: graph.h - pad.t - pad.b };
      const yMax = P.I1 * 1.08;
      const X = a => g.x + g.w * a / 180;
      const Y = I => g.y + g.h - g.h * I / yMax;
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (let a = 0; a <= 180; a += compact ? 45 : 30) {
        const x = Math.round(X(a)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke();
        text(ctx, `${a}°`, X(a), g.y + g.h + 12, C.axis, 12, 'center');
      }
      const ticks = P.glare ? [[0, '0'], [0.25, 'I₀/4'], [0.5, 'I₀/2'], [0.75, '3I₀/4'], [1, 'I₀']] : [[0, '0'], [0.125, 'I₀/8'], [0.25, 'I₀/4'], [0.375, '3I₀/8'], [0.5, 'I₀/2']];
      for (const [v, s] of ticks) {
        ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(g.x, Y(v)); ctx.lineTo(g.x + g.w, Y(v)); ctx.stroke();
        text(ctx, s, g.x - 5, Y(v), C.axis, 12, 'right');
      }
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.x, g.y + g.h); ctx.lineTo(g.x + g.w, g.y + g.h); ctx.stroke();
      text(ctx, `${P.glare ? '太陽眼鏡' : '檢偏片'}角度 θ₃`, g.x + g.w, g.y + g.h + 26, C.axis, 13, 'right');
      const curve = (f, color, width, dash) => {
        ctx.save(); ctx.beginPath();
        for (let i = 0; i <= 360; i += 1) { const a = i / 2; const x = X(a), y = Y(f(a)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
      };
      const curveColor = P.mono ? api.wavelengthColor(P.nm, 42) : '#a16207';
      if (P.mid) curve(a => finalI(P, a, false), '#94a3b8', 1.6, [6, 4]);
      curve(a => finalI(P, a, P.mid), curveColor, 2.6);
      // 目前點
      const cx = X(P.th3), cy = Y(P.I3);
      api.strokeSegment(ctx, { x: cx, y: g.y }, { x: cx, y: g.y + g.h }, '#64748b', 1, [3, 4]);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 2 * Math.PI); ctx.fill();
      const lbl = `I = ${fracText(P.I3)}`;
      ctx.font = `bold 13px ${FONT}`;
      const lw2 = ctx.measureText(lbl).width + 10;
      const lx = cx + 12 + lw2 > g.x + g.w ? cx - 12 - lw2 : cx + 12;
      const ly = cy < g.y + 24 ? cy + 18 : cy - 16;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(lx, ly - 10, lw2, 20);
      text(ctx, lbl, lx + 5, ly, C.ink, 13, 'left', 'middle', 'bold ');
      text(ctx, '最後的強度 I 對檢偏片角度', graph.x + 8, graph.y + 14, C.ink, 13, 'left', 'middle', 'bold ');
      const formula = P.mid ? 'I = (I₀/2)cos²(θ₂−θ₁)·cos²(θ₃−θ₂)' : P.glare ? 'I = I₀cos²(θ₃ − 90°)' : 'I = (I₀/2)cos²(θ₃ − θ₁)';
      text(ctx, formula, graph.x + 8, graph.y + 32, curveColor, 13);
      if (P.mid && !compact) text(ctx, '灰虛線：不放中間片', graph.x + graph.w - 10, graph.y + 32, '#64748b', 13, 'right');
    }
  };
})();
