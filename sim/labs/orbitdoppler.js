// 視向速度與都卜勒：繞圓運動的光源（或被行星拉著擺動的恆星），望遠鏡只量得到沿視線的速度分量。
// v_r(t) = v · sin i · sin(ωt)，Δλ/λ = v_r / c（v ≪ c 的一階近似；正值 = 遠離 = 紅移）。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'orbitdoppler';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI;
  const C = 299792458;                    // m/s
  const V_EARTH = 29784.7;                // 1 AU、1 M☉ 的圓軌道速率 m/s
  const MJ_IN_MSUN = 9.5459e-4;           // 木星質量 / 太陽質量
  const MEARTH_IN_MJ = 1 / 317.83;
  const VISUAL_PERIOD = 8;                // 動畫每一圈 8 s（播放速度 1x）
  const LINES = [
    { nm: 434.0, name: 'Hγ' }, { nm: 486.1, name: 'Hβ' },
    { nm: 589.0, name: 'Na D' }, { nm: 589.6, name: '' }, { nm: 656.3, name: 'Hα' }
  ];
  const PRESETS = {
    'od-p-source': { mode: 'source', v: 60, i: 90 },
    'od-p-hotj': { mode: 'planet', mp: 1, ms: 1, a: 0.05, i: 90 },
    'od-p-jup': { mode: 'planet', mp: 1, ms: 1, a: 5.2, i: 90 },
    'od-p-earth': { mode: 'planet', mp: MEARTH_IN_MJ, ms: 1, a: 1, i: 90 }
  };
  let lastAutoExp = 3;

  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  const pow10 = k => '10' + String(k).split('').map(ch => SUP[ch]).join('');
  function sci(x, digits = 3) {
    if (x === 0) return '0';
    const abs = Math.abs(x);
    if (abs >= 0.01 && abs < 1e4) return String(Number(x.toPrecision(digits))).replace('-', '−');
    const k = Math.floor(Math.log10(abs));
    return `${(x / Math.pow(10, k)).toFixed(digits - 1)}×${pow10(k)}`.replace(/^-/, '−');
  }
  function speedText(v, signed = false) {     // m/s → 適當單位
    return speedRaw(v, signed).replace(/^-/, '−');
  }
  function speedRaw(v, signed) {
    const sgn = signed && v > 0 ? '+' : '';
    const abs = Math.abs(v);
    if (abs >= 1000) return `${sgn}${(v / 1000).toPrecision(3)} km/s`;
    if (abs >= 1) return `${sgn}${v.toPrecision(3)} m/s`;
    if (abs >= 0.001) return `${sgn}${v.toPrecision(3)} m/s`;
    return `${sgn}${sci(v)} m/s`;
  }
  function periodText(years) {
    if (years < 1 / 12) return `${(years * 365.25).toFixed(1)} 天`;
    if (years < 2) return `${(years * 365.25).toFixed(0)} 天`;
    return `${years.toPrecision(3)} 年`;
  }
  function panel(ctx, box, title, fill = '#ffffff') {
    ctx.save();
    ctx.fillStyle = fill; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill(); ctx.stroke();
    if (title) {
      ctx.fillStyle = '#475569'; ctx.font = `700 13px ${FONT}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(title, box.x + 12, box.y + 9);
    }
    ctx.restore();
  }
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function model(api) {
    const mode = api.$('od-mode').value;
    const incl = api.number('od-incl') * Math.PI / 180;
    if (mode === 'source') {
      const v = api.number('od-v') * 1000;
      return { mode, incl, v, K: v * Math.sin(incl) };
    }
    const mpJ = Math.pow(10, api.number('od-mp'));
    const ms = api.number('od-ms');
    const a = Math.pow(10, api.number('od-a'));
    const mp = mpJ * MJ_IN_MSUN;
    const mtot = ms + mp;
    const vRel = V_EARTH * Math.sqrt(mtot / a);           // 兩者的相對速率
    const vPlanet = vRel * ms / mtot;                      // 行星繞質心
    const v = vPlanet * mp / ms;                           // 恆星繞質心：動量守恆 M★v★ = m_p v_p
    const P = Math.sqrt(a * a * a / mtot);                 // 年
    return { mode, incl, v, K: v * Math.sin(incl), mpJ, ms, a, vPlanet, P };
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>視向速度與都卜勒：用光譜看出看不見的行星</h2>
  <p class="module-copy">遠方的望遠鏡只能量到速度在視線方向上的分量（視向速度）。光源遠離時譜線往長波長移（紅移），接近時往短波長移（藍移），<span data-latex="\dfrac{\Delta\lambda}{\lambda}=\dfrac{v_r}{c}"></span>；橫越視線的切向速度不造成這種位移。</p></div>
  <div class="legend"><span class="green"><i class="dot"></i>速度</span><span class="red"><i class="dot"></i>遠離（紅移）</span><span class="blue"><i class="dot"></i>接近（藍移）</span><span class="orange"><i class="dot"></i>恆星／光源</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="od-b1">視向速度<small>…</small></div>
  <div class="badge" id="od-b2">譜線位移<small>…</small></div>
  <div class="badge" id="od-b3">紅移／藍移<small>…</small></div>
  <div class="badge" id="od-b4">速度<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="orbitdoppler-canvas" role="img" aria-label="繞質心運動的恆星俯視圖、視向速度曲線，以及隨速度紅移藍移的吸收譜線。"></canvas></div>
<div class="controls">
  <div class="control"><label for="od-mode">情境</label>
    <select id="od-mode"><option value="source" selected>單一光源繞圓</option><option value="planet">行星造成恆星擺動</option></select></div>
  <div class="control"><label for="od-incl">傾角 i：<span id="od-incl-out">70°</span></label>
    <input id="od-incl" type="range" min="0" max="90" step="1" value="70"></div>
  <div class="control" id="od-v-wrap"><label for="od-v">光源速率 v：<span id="od-v-out">60 km/s</span></label>
    <input id="od-v" type="range" min="5" max="300" step="1" value="60"></div>
  <div class="control" id="od-mp-wrap" hidden><label for="od-mp">行星質量：<span id="od-mp-out">1 M<sub>J</sub></span></label>
    <input id="od-mp" type="range" min="-3" max="1.3" step="0.01" value="0"></div>
  <div class="control" id="od-ms-wrap" hidden><label for="od-ms">恆星質量：<span id="od-ms-out">1.00 M☉</span></label>
    <input id="od-ms" type="range" min="0.3" max="2" step="0.01" value="1"></div>
  <div class="control" id="od-a-wrap" hidden><label for="od-a">軌道半徑：<span id="od-a-out">0.05 AU</span></label>
    <input id="od-a" type="range" min="-2" max="1.5" step="0.01" value="-1.30103"></div>
  <div class="control"><label for="od-exp">譜線位移放大：<span id="od-exp-out">×10³</span></label>
    <input id="od-exp" type="range" min="0" max="10" step="1" value="3"></div>
  <div class="control"><label for="od-speed">播放速度：<span id="od-speed-out">1.00x</span></label>
    <input id="od-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="od-p-source">單一光源（60 km/s）</button>
  <button type="button" class="preset" id="od-p-hotj">熱木星（0.05 AU）</button>
  <button type="button" class="preset" id="od-p-jup">木星繞太陽</button>
  <button type="button" class="preset" id="od-p-earth">地球繞太陽</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="od-auto" checked>自動選放大倍率</label>
  <label class="check"><input type="checkbox" id="od-components" checked>顯示速度分解</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先用「單一光源」：俯視圖中速度向量往上（遠離望遠鏡）時譜線整排往紅端移，往下時往藍端移；走到最左、最右時速度和視線垂直，位移為零。這和教室的都卜勒實驗（聲源靠近音調變高、遠離變低）是同一件事，只是換成光，而且只有視線方向的分量有用。</p>
  <p><strong>傾角：</strong>把 i 拉到 0°（正對軌道面）時，速度永遠垂直視線，光譜完全不動；i = 90° 是側看，位移最大。實際觀測只量得到 v sin i，所以由視向速度推得的是行星的最小質量 m sin i。</p>
  <p><strong>系外行星：</strong>1995 年 Mayor 與 Queloz 量到飛馬座 51（51 Peg）的視向速度以 4.23 天為週期、振幅約 56 m/s 變化，發現第一顆繞類太陽恆星的行星 51 Peg b（熱木星），獲 2019 年諾貝爾獎。木星讓太陽擺動約 12.5 m/s；地球只讓太陽擺動約 0.09 m/s（9 cm/s），對應 Hα 位移約 2×10⁻⁷ nm，是目前最好的光譜儀仍在挑戰的極限。</p>
  <p><strong>比例：</strong>畫面上的譜線位移乘上了標示的放大倍率（真實 Δλ 見數值）；行星模式中恆星的擺動圓已放大；動畫每圈 8 秒，真實週期見數值。</p>
</section>
<style>#orbitdoppler-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#orbitdoppler-canvas{height:820px;min-height:760px}}</style>`,

    init(api) {
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('od-mode').value = p.mode;
          api.$('od-incl').value = String(p.i);
          if (p.mode === 'source') api.$('od-v').value = String(p.v);
          else {
            api.$('od-mp').value = String(Math.log10(p.mp));
            api.$('od-ms').value = String(p.ms);
            api.$('od-a').value = String(Math.log10(p.a));
          }
          api.$('od-auto').checked = true;
          api.redraw();
        });
      }
      // 手動拉放大倍率時，自動取消「自動」
      // 捕獲階段：要比 sim.js 的通用重畫先執行，否則重畫會先把滑桿寫回自動值
      api.$('od-exp').addEventListener('input', () => { api.$('od-auto').checked = false; }, true);
    },

    playback(api) { return api.number('od-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('orbitdoppler-canvas'));
      api.clearCanvas(ctx, w, h);
      const m = model(api);
      const theta = TAU * api.positiveModulo(api.time / VISUAL_PERIOD, 1);   // ωt
      const vr = m.K * Math.sin(theta);                                        // 正 = 遠離
      // 放大倍率：自動時依 i = 90° 的最大位移挑 10 的次方，使 Hα 畫面上最多移 5–50 nm（因此改 i 會看到位移變小）
      if (api.$('od-auto').checked) {
        const maxShift = 656.3 * m.v / C;
        if (maxShift > 0) lastAutoExp = Math.max(0, Math.min(10, Math.ceil(Math.log10(5 / maxShift))));
        api.$('od-exp').value = String(lastAutoExp);
      }
      const exp = Math.round(api.number('od-exp'));
      const X = Math.pow(10, exp);

      // 控制項顯示
      const planet = m.mode === 'planet';
      api.$('od-v-wrap').hidden = planet;
      api.$('od-mp-wrap').hidden = !planet;
      api.$('od-ms-wrap').hidden = !planet;
      api.$('od-a-wrap').hidden = !planet;
      api.setText('od-incl-out', `${api.number('od-incl').toFixed(0)}°`);
      api.setText('od-v-out', `${api.number('od-v').toFixed(0)} km/s`);
      if (planet) {
        const me = m.mpJ / MEARTH_IN_MJ;
        api.$('od-mp-out').innerHTML = m.mpJ >= 0.1 ? `${m.mpJ.toPrecision(3)} M<sub>J</sub>` : `${me.toPrecision(3)} M<sub>⊕</sub>（${m.mpJ.toPrecision(2)} M<sub>J</sub>）`;
        api.setText('od-ms-out', `${m.ms.toFixed(2)} M☉`);
        api.setText('od-a-out', `${m.a < 0.1 ? m.a.toFixed(3) : m.a.toPrecision(3)} AU`);
      }
      api.setText('od-exp-out', exp === 0 ? '×1（未放大）' : `×${pow10(exp)}`);
      api.setText('od-speed-out', `${api.number('od-speed').toFixed(2)}x`);
      for (const [id, p] of Object.entries(PRESETS)) {
        let on = p.mode === m.mode && Math.abs(api.number('od-incl') - p.i) < 0.5;
        if (on && p.mode === 'source') on = Math.abs(api.number('od-v') - p.v) < 0.5;
        if (on && p.mode === 'planet') on = Math.abs(m.mpJ / p.mp - 1) < 0.02 && Math.abs(m.a / p.a - 1) < 0.02 && Math.abs(m.ms - p.ms) < 0.005;
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }

      // 數值
      const dHa = 656.3 * vr / C;
      const who = planet ? '恆星' : '光源';
      api.$('od-b1').innerHTML = `v<sub>r</sub> = v sin i sin ωt = ${speedText(vr, true)}<small>正＝遠離；振幅 K = v sin i = ${speedText(m.K)}</small>`;
      api.$('od-b2').innerHTML = `Hα 實際 Δλ = ${dHa > 0 ? '+' : ''}${sci(dHa)} nm<small>Δλ/λ = v<sub>r</sub>/c = ${sci(vr / C)}；畫面放大 ${exp ? '×' + pow10(exp) : '×1'}</small>`;
      const b3 = api.$('od-b3');
      const tiny = m.K === 0 || Math.abs(Math.sin(theta)) < 0.06;
      b3.innerHTML = m.K === 0 ? `沒有位移<small>i = 0°：速度永遠垂直視線</small>`
        : tiny ? `幾乎沒有位移<small>此刻速度與視線垂直（切向）</small>`
          : vr > 0 ? `紅移：${who}遠離我們<small>譜線往長波長（紅端）移</small>` : `藍移：${who}接近我們<small>譜線往短波長（藍端）移</small>`;
      b3.style.color = tiny ? '' : vr > 0 ? '#be123c' : '#2563eb';
      api.$('od-b4').innerHTML = planet
        ? `v★ = v<sub>p</sub> · m<sub>p</sub>/M★ = ${speedText(m.v)}<small>行星 v<sub>p</sub> = ${speedText(m.vPlanet)}；真實週期 P = ${periodText(m.P)}</small>`
        : `光源速率 v = ${speedText(m.v)}<small>動畫每圈 8 s（不是真實週期）</small>`;

      // 版面
      const compact = w < 680, pad = 12;
      let topBox, rvBox, specBox;
      if (compact) {
        const th = Math.round(h * 0.43), rh = Math.round(h * 0.22);
        topBox = { x: pad, y: pad, w: w - 2 * pad, h: th };
        rvBox = { x: pad, y: th + 2 * pad, w: w - 2 * pad, h: rh };
        specBox = { x: pad, y: th + rh + 3 * pad, w: w - 2 * pad, h: h - th - rh - 4 * pad };
      } else {
        const th = Math.round((h - 3 * pad) * 0.6);
        const lw = Math.round((w - 3 * pad) * 0.5);
        topBox = { x: pad, y: pad, w: lw, h: th };
        rvBox = { x: 2 * pad + lw, y: pad, w: w - 3 * pad - lw, h: th };
        specBox = { x: pad, y: th + 2 * pad, w: w - 2 * pad, h: h - th - 3 * pad };
      }
      drawTopView(api, ctx, topBox, m, theta, vr, compact);
      drawRV(api, ctx, rvBox, m, theta, compact);
      drawSpectrum(api, ctx, specBox, vr, X, exp, compact);
    }
  };

  function drawTopView(api, ctx, box, m, theta, vr, compact) {
    const planet = m.mode === 'planet';
    panel(ctx, box, planet ? '俯視軌道面：恆星與行星繞共同質心' : '俯視軌道面：光源繞圓心');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const insetW = compact ? 120 : 150, insetH = compact ? 96 : 112;
    const cx = box.x + (compact ? box.w * 0.42 : box.w * 0.42);
    const cy = box.y + 36 + (box.h - 100) * 0.5;
    const Rmax = Math.min(box.w * (compact ? 0.3 : 0.32), (box.h - 104) * 0.5);
    const Rs = planet ? Rmax * 0.3 : Rmax * 0.88;          // 恆星（光源）軌道半徑（行星模式下已放大）
    const Rp = Rmax;
    // φ：從圓心看的角度（數學座標，y 向上）；t = 0 時在最靠近望遠鏡的一側
    const phi = theta - Math.PI / 2;
    const star = { x: cx + Rs * Math.cos(phi), y: cy - Rs * Math.sin(phi) };

    // 軌道
    ctx.strokeStyle = 'rgba(234,88,12,.5)'; ctx.lineWidth = 1.4; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(cx, cy, Rs, 0, TAU); ctx.stroke();
    if (planet) {
      ctx.strokeStyle = 'rgba(71,85,105,.45)';
      ctx.beginPath(); ctx.arc(cx, cy, Rp, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    // 質心
    api.strokeSegment(ctx, { x: cx - 6, y: cy - 6 }, { x: cx + 6, y: cy + 6 }, '#1f2933', 2);
    api.strokeSegment(ctx, { x: cx - 6, y: cy + 6 }, { x: cx + 6, y: cy - 6 }, '#1f2933', 2);
    text(ctx, planet ? '質心' : '圓心', cx + 9, cy + (star.y > cy ? -13 : 13), '#475569', { size: 12, halo: '#fff' });
    if (planet) {
      const pl = { x: cx - Rp * Math.cos(phi), y: cy + Rp * Math.sin(phi) };
      api.strokeSegment(ctx, star, pl, '#cbd5e1', 1, [3, 4]);
      ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(pl.x, pl.y, 6, 0, TAU); ctx.fill();
      text(ctx, '行星', pl.x + 10, pl.y - 10, '#475569', { size: 13, bold: true, halo: '#fff' });
      text(ctx, '恆星的擺動圓已放大（實際約為行星軌道的 m_p/M★）', box.x + 12, box.y + box.h - 14, 'rgba(194,65,12,.95)', { size: 12 });
    }

    // 視線（平行線，指向遠方望遠鏡）
    const bottomY = box.y + box.h - (planet ? 44 : 30);
    api.strokeSegment(ctx, star, { x: star.x, y: bottomY - 4 }, '#64748b', 1.2, [6, 5]);
    if (!compact) {
      api.drawArrow(ctx, cx + Rmax + 22, cy - 30, cx + Rmax + 22, bottomY - 10, '#64748b', 0.9);
      text(ctx, '視線', cx + Rmax + 30, cy - 18, '#64748b', { size: 12 });
    }
    // 望遠鏡
    ctx.save();
    ctx.translate(cx, bottomY + 14);
    ctx.fillStyle = '#334155';
    ctx.rotate(-Math.PI / 2 + 0.0);
    ctx.fillRect(-4, -8, 22, 16);
    ctx.fillRect(18, -10, 6, 20);
    ctx.restore();
    text(ctx, '遠方的望遠鏡（地球）', cx + 18, bottomY + 14, '#334155', { size: 13, bold: true });

    // 恆星與速度
    const glow = ctx.createRadialGradient(star.x, star.y, 2, star.x, star.y, 20);
    glow.addColorStop(0, 'rgba(234,88,12,.5)'); glow.addColorStop(1, 'rgba(234,88,12,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(star.x, star.y, 20, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ea580c'; ctx.beginPath(); ctx.arc(star.x, star.y, planet ? 10 : 8, 0, TAU); ctx.fill();

    const L = compact ? 58 : 76;                           // 速度箭頭固定長度（示意，大小見數值）
    const vx = -Math.sin(phi), vy = -Math.cos(phi);        // 畫布方向（y 向下）
    const tip = { x: star.x + vx * L, y: star.y + vy * L };
    if (api.$('od-components').checked) {
      // 視向分量 = 面內朝望遠鏡方向的分量 × sin i（i = 0° 時為零）；往上（遠離）為正
      const radialLen = -vy * L * Math.sin(m.incl);
      const radColor = radialLen > 0 ? '#be123c' : '#2563eb';
      if (Math.abs(radialLen) > 4) {
        api.drawArrow(ctx, star.x, star.y, star.x, star.y - radialLen, radColor, 1);
        const tag = (radialLen > 0 ? '視向分量（遠離）' : '視向分量（接近）') + (m.incl < 1.55 ? '×sin i' : '');
        ctx.save(); ctx.font = `700 13px ${FONT}`; const tagW = ctx.measureText(tag).width; ctx.restore();
        const tagLeft = planet && star.x >= cx ? star.x + 8 + tagW < box.x + box.w - 6 : star.x - 8 - tagW < box.x + 6;   // 放在遠離圓心的一側；放不下時改放另一側
        text(ctx, tag, tagLeft ? star.x + 8 : star.x - 8, star.y - radialLen * 0.6, radColor, { size: 13, bold: true, align: tagLeft ? 'left' : 'right', halo: '#fff' });
      }
      if (Math.abs(vx * L) > 4) {
        api.strokeSegment(ctx, star, { x: tip.x, y: star.y }, '#15803d', 1.6, [5, 4]);
        api.strokeSegment(ctx, { x: tip.x, y: star.y }, tip, '#15803d', 1, [2, 3], 0.6);
        text(ctx, '切向分量', (star.x + tip.x) / 2, star.y + (vy > 0 ? -12 : 14), '#15803d', { size: 13, align: 'center', halo: '#fff' });
      }
    }
    api.drawArrow(ctx, star.x, star.y, tip.x, tip.y, '#15803d', 1.15);
    const vName = planet ? 'v（恆星）' : 'v'; ctx.font = `700 15px ${FONT}`;
    text(ctx, vName, SIM_KIT.fitX(ctx, vName, tip.x + (vx >= 0 ? 6 : -6), vx >= 0 ? 'left' : 'right', 18, ctx.canvas.clientWidth - 18), tip.y + (vy >= 0 ? 10 : -8), '#15803d', { bold: true, size: 15, align: vx >= 0 ? 'left' : 'right', halo: '#fff' });

    // 傾角示意（側視）
    const ib = { x: box.x + box.w - insetW - 10, y: box.y + 34, w: insetW, h: insetH };
    ctx.fillStyle = '#f8fafc'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(ib.x, ib.y, ib.w, ib.h, 6); ctx.fill(); ctx.stroke();
    text(ctx, `側視：傾角 i = ${Math.round(m.incl * 180 / Math.PI)}°`, ib.x + 8, ib.y + 12, '#475569', { size: 13, bold: true });
    const ic = { x: ib.x + ib.w * 0.38, y: ib.y + ib.h * 0.6 };
    const half = Math.min(ib.w, ib.h) * 0.3;
    // 軌道面法線與視線（→地球）夾角 = i；軌道面與法線垂直
    const nDir = { x: Math.cos(m.incl), y: -Math.sin(m.incl) };
    const pd = { x: Math.sin(m.incl), y: Math.cos(m.incl) };
    api.strokeSegment(ctx, { x: ic.x - pd.x * half, y: ic.y - pd.y * half }, { x: ic.x + pd.x * half, y: ic.y + pd.y * half }, '#ea580c', 3);
    api.drawArrow(ctx, ic.x, ic.y, ic.x + nDir.x * half * 0.95, ic.y + nDir.y * half * 0.95, '#64748b', 0.7);
    api.drawArrow(ctx, ic.x, ic.y, ib.x + ib.w - 10, ic.y, '#1f2933', 0.7);
    text(ctx, '→地球', ib.x + ib.w - 10, ic.y + 12, '#1f2933', { size: 11, align: 'right' });
    // i：法線與視線的夾角
    const na = Math.atan2(nDir.y, nDir.x);
    ctx.strokeStyle = '#7c3aed'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(ic.x, ic.y, 16, Math.min(na, 0), Math.max(na, 0)); ctx.stroke();
    text(ctx, 'i', ic.x + 20 * Math.cos(na / 2), ic.y + 20 * Math.sin(na / 2) - 2, '#7c3aed', { size: 13, bold: true });
    text(ctx, m.incl < 0.05 ? '正對軌道面' : m.incl > 1.53 ? '側看（邊緣）' : '斜看', ib.x + 8, ib.y + ib.h - 10, '#475569', { size: 11 });
    ctx.restore();
  }

  function drawRV(api, ctx, box, m, theta, compact) {
    panel(ctx, box, '視向速度曲線 v_r(t)（兩個週期）');
    const left = box.x + (compact ? 64 : 72), right = box.x + box.w - 16;
    const top = box.y + 34, bottom = box.y + box.h - 30;
    const midY = (top + bottom) / 2;
    const vmax = Math.max(m.v, 1e-12) * 1.25;              // 用 i = 90° 的振幅定刻度：改 i 會看到振幅變小
    const toX = f => left + f / 2 * (right - left);        // f：經過幾個週期（0–2）
    const toY = v => midY - v / vmax * (bottom - top) / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(190,18,60,.06)'; ctx.fillRect(left, top, right - left, midY - top);
    ctx.fillStyle = 'rgba(37,99,235,.06)'; ctx.fillRect(left, midY, right - left, bottom - midY);
    text(ctx, '遠離（紅移）', right - 6, top + 11, '#be123c', { size: 13, align: 'right' });
    text(ctx, '接近（藍移）', right - 6, bottom - 11, '#2563eb', { size: 13, align: 'right' });
    for (const f of [0.5, 1, 1.5]) api.strokeSegment(ctx, { x: toX(f), y: top }, { x: toX(f), y: bottom }, '#e2e8f0', 1);
    for (const s of [-1, 1]) {
      const y = toY(s * m.v);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, '#e2e8f0', 1, [4, 4]);
      text(ctx, speedText(s * m.v, true), left - 5, y, '#475569', { size: 13, align: 'right' });
    }
    api.strokeSegment(ctx, { x: left, y: midY }, { x: right, y: midY }, '#94a3b8', 1);
    text(ctx, '0', left - 5, midY, '#475569', { size: 13, align: 'right' });
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    const tl = m.mode === 'planet' ? ['0', 'P/2', 'P', '3P/2', '2P'] : ['0', 'T/2', 'T', '3T/2', '2T'];
    tl.forEach((s, k) => text(ctx, s, toX(k / 2), bottom + 12, '#475569', { size: 13, align: 'center' }));
    if (m.mode === 'planet') text(ctx, `真實週期 P = ${periodText(m.P)}`, left + 8, top + 11, '#475569', { size: 13, bold: true, halo: '#ffffff' });
    // 曲線
    ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let j = 0; j <= 300; j++) {
      const f = 2 * j / 300;
      const x = toX(f), y = toY(m.K * Math.sin(TAU * f));
      if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.stroke();
    // 游標（以兩個週期循環）
    const f = api.positiveModulo(api.time / VISUAL_PERIOD, 2);
    const x = toX(f), y = toY(m.K * Math.sin(theta));
    api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#ca8a04', 1.4);
    ctx.fillStyle = '#15803d'; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, TAU); ctx.fill();
    if (m.K === 0) text(ctx, 'i = 0°：曲線是一條水平線', (left + right) / 2, midY - 16, '#475569', { size: 13, align: 'center', bold: true });
    ctx.restore();
  }

  function drawSpectrum(api, ctx, box, vr, X, exp, compact) {
    ctx.save();
    ctx.fillStyle = '#0b1220';
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.fill();
    const l0 = 400, l1 = 700;
    const left = box.x + (compact ? 14 : 118), right = box.x + box.w - 16;
    const toX = nm => left + (nm - l0) / (l1 - l0) * (right - left);
    const titleY = box.y + 16;
    text(ctx, compact ? `光譜　位移放大 ${exp ? '×' + pow10(exp) : '×1'}` : `光譜（400–700 nm）　畫面上的位移已放大 ${exp ? '×' + pow10(exp) : '×1（未放大）'}`, box.x + 14, titleY, '#e2e8f0', { size: 13, bold: true });
    const stripH = Math.max(28, Math.min(52, (box.h - (compact ? 150 : 110)) / 2));
    const y1 = box.y + (compact ? 52 : 36), y2 = y1 + stripH + (compact ? 50 : 40);
    const strips = [
      { y: y1, label: '實驗室（靜止）', shift: 0 },
      { y: y2, label: '望遠鏡觀測', shift: vr / C }
    ];
    for (const s of strips) {
      for (let x = Math.floor(left); x < right; x++) {
        const nm = l0 + (x - left) / (right - left) * (l1 - l0);
        ctx.fillStyle = api.wavelengthColor(nm);
        ctx.fillRect(x, s.y, 1.2, stripH);
      }
      if (compact) text(ctx, s.label, left, s.y - 8, '#94a3b8', { size: 12 });
      else text(ctx, s.label, left - 8, s.y + stripH / 2, '#cbd5e1', { size: 13, align: 'right' });
      for (const L of LINES) {
        const shown = L.nm * (1 + s.shift * X);              // 顯示位置：λ0 + X·Δλ
        const x = toX(shown);
        if (x < left || x > right) continue;
        ctx.fillStyle = 'rgba(5,8,16,.92)';
        ctx.fillRect(x - 1.4, s.y, 2.8, stripH);
      }
    }
    // 靜止波長參考虛線 + 位移箭頭
    for (const L of LINES) {
      const x0 = toX(L.nm);
      api.strokeSegment(ctx, { x: x0, y: y1 + stripH }, { x: x0, y: y2 + stripH + 4 }, 'rgba(226,232,240,.55)', 1, [3, 3]);
      if (L.name) text(ctx, `${L.name} ${L.nm.toFixed(1)}`, x0, y1 + stripH + 13, '#e2e8f0', { size: compact ? 10 : 12, align: 'center' });
      const xs = toX(L.nm * (1 + vr / C * X));
      if (L.name && Math.abs(xs - x0) > 5) {
        const col = xs > x0 ? '#fda4af' : '#93c5fd';
        api.drawArrow(ctx, x0, y2 + stripH + 10, xs, y2 + stripH + 10, col, 0.8);
      }
    }
    const shiftedHa = 656.3 * vr / C;
    const still = Math.abs(shiftedHa * X) < 0.05;
    const col = still ? '#e2e8f0' : vr > 0 ? '#fda4af' : '#93c5fd';
    const head = still ? '譜線幾乎沒動（視向速度接近 0）' : vr > 0 ? '紅移：往長波長移 →' : '← 藍移：往短波長移';
    const detail = `Hα 畫面位移 ${(shiftedHa * X).toFixed(2)} nm ＝ 實際 ${sci(shiftedHa)} nm × ${exp ? pow10(exp) : 1}`;
    const my = Math.min(box.y + box.h - (compact ? 30 : 14), y2 + stripH + 30);
    if (compact) {
      text(ctx, head, box.x + 14, my, col, { size: 13, bold: true });
      if (!still) text(ctx, detail, box.x + 14, my + 18, col, { size: 12 });
    } else text(ctx, still ? head : `${head}　${detail}`, box.x + 14, my, col, { size: 13, bold: true });
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
