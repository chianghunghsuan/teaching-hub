// 月相：從北極上方俯視日–地–月，以及台灣（北緯約 23.5°）觀察者看到的月相、月球在天空中的位置。
// 模型：月球圓軌道、等速；距角 α（太陽–地球–月球夾角）= 360° × 月齡 / 29.53 天；
//       被照亮比例 k = (1 − cos α)/2。月球中天時刻 ≈ 12:00 + 24 h × α/360°（每天約晚 50 分鐘）。
// 天空圖的簡化：太陽與月球都視為在天赤道上（赤緯 0°），中天前後各 6 小時升落；真實情況隨季節與白道而變。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'moonphase';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI, DEG = Math.PI / 180;
  const SYNODIC = 29.530589;          // 朔望月（天）
  const DAYS_PER_SEC = 0.6;           // 播放速度 1x：每秒 0.6 天（一個朔望月約 49 秒）
  const LAT = 23.5;                   // 台灣：北回歸線通過嘉義、花蓮
  const DEFAULT = { age: 4.5, hour: 19 };
  const PRESETS = {
    'moonphase-new': { age: 0, hour: 12 },
    'moonphase-first': { age: SYNODIC / 4, hour: 18 },
    'moonphase-full': { age: SYNODIC / 2, hour: 0 },
    'moonphase-last': { age: SYNODIC * 3 / 4, hour: 6 }
  };
  const NAMES8 = ['新月', '眉月', '上弦月', '盈凸月', '滿月', '虧凸月', '下弦月', '殘月'];
  const COL = {
    sun: '#ca8a04', moonLit: '#fef3c7', moonDark: '#64748b', moonEdge: '#a16207',
    earthDay: '#93c5fd', earthNight: '#1e3a5f', observer: '#7c3aed', facing: '#2563eb'
  };
  const state = { age: DEFAULT.age, hour: DEFAULT.hour, last: null };

  const mod = (v, p) => ((v % p) + p) % p;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function fmtClock(h) {
    h = mod(h, 24);
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  function phaseName(E) {          // E：距角（度）
    const near = x => Math.abs(mod(E - x + 180, 360) - 180) < 6;   // ±6° ≈ ±半天
    if (near(0)) return '新月';
    if (near(90)) return '上弦月';
    if (near(180)) return '滿月';
    if (near(270)) return '下弦月';
    return E < 90 ? '眉月' : E < 180 ? '盈凸月' : E < 270 ? '虧凸月' : '殘月';
  }
  function hexRgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function lerpColor(a, b, t) {
    const A = hexRgb(a), B = hexRgb(b);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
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

  // 畫一個被照亮的球：rot = 亮面朝向（畫布角度），cosPsi = 觀看方向與「指向光源方向」夾角的餘弦
  // （1 = 全亮、0 = 半亮、−1 = 全暗）。明暗界線投影成橢圓，半寬 r|cosPsi|。
  function drawLitDisk(ctx, x, y, r, rot, cosPsi, lit, dark, edge) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
    ctx.fillStyle = lit;
    ctx.beginPath();
    ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false);
    ctx.ellipse(0, 0, r * Math.min(1, Math.abs(cosPsi)), r, 0, Math.PI / 2, -Math.PI / 2, cosPsi < 0);
    ctx.fill();
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }

  function syncInputs(api) {
    api.$('moonphase-age').value = String(state.age);
    api.$('moonphase-hour').value = String(state.hour);
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>月相：同一顆被照亮一半的月球</h2>
  <p class="module-copy">月球永遠有一半被太陽照亮；繞地球公轉時，我們看到的「亮面」比例改變，就形成月相。左圖從北極上方俯視（太陽光由右方射來），右圖是台灣（北緯約 23.5°）的觀察者面向南方看到的月球，以及此刻月球在天空中的位置。</p></div>
  <div class="legend"><span class="yellow"><i class="dot"></i>太陽光／被照亮的半面</span><span class="blue"><i class="dot"></i>面向地球的半面</span><span class="purple"><i class="dot"></i>台灣觀察者</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="moonphase-b1">月齡<small>…</small></div>
  <div class="badge" id="moonphase-b2">被照亮比例<small>…</small></div>
  <div class="badge" id="moonphase-b3">月相<small>…</small></div>
  <div class="badge" id="moonphase-b4">月球中天<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="moonphase-canvas" role="img" aria-label="俯視北極的太陽光、地球與月球公轉位置，台灣看到的月相、被照亮比例隨月齡變化圖，以及此刻面向南方的天空。"></canvas></div>
<div class="controls">
  <div class="control"><label for="moonphase-age">月齡（距新月天數）：<span id="moonphase-age-out">4.5 天</span></label>
    <input id="moonphase-age" type="range" min="0" max="29.53" step="0.01" value="4.5"></div>
  <div class="control"><label for="moonphase-hour">台灣當地時刻：<span id="moonphase-hour-out">19:00</span></label>
    <input id="moonphase-hour" type="range" min="0" max="24" step="0.25" value="19"></div>
  <div class="control"><label for="moonphase-speed">播放速度：<span id="moonphase-speed-out">1.00x</span></label>
    <input id="moonphase-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="moonphase-new">新月（正午）</button>
  <button type="button" class="preset" id="moonphase-first">上弦月（傍晚 18 時）</button>
  <button type="button" class="preset" id="moonphase-full">滿月（午夜 0 時）</button>
  <button type="button" class="preset" id="moonphase-last">下弦月（清晨 6 時）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="moonphase-show8" checked>顯示八個月相位置</label>
  <label class="check"><input type="checkbox" id="moonphase-facing" checked>標出面向地球的半面</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先讓學生看左圖：不論月球走到哪裡，被照亮的永遠是朝向太陽（右方）的那一半；藍色弧是面向地球、我們看得到的那一半。兩個「半面」重疊的部分就是看到的亮面，比例 k = (1 − cos α)/2。再按四個情境：上弦月在傍晚 18 時位於正南方最高處，滿月在午夜最高、整夜可見，下弦月在清晨 6 時最高。台灣在北半球，面向南方看，月亮由右側（西側）開始亮（盈），最後只剩左側（東側）亮（虧）。</p>
  <p><strong>強調：</strong>月相不是地球的影子造成的（那是月食）。月球軌道（白道）和地球公轉軌道面（黃道）夾約 5°，大多數新月、滿月時月球在日地連線的上方或下方，所以不是每個月都有日食、月食；只有朔、望剛好發生在交點附近才會發生。月球每天東移約 12°，所以每天約晚 50 分鐘升起。</p>
  <p><strong>比例：</strong>俯視圖的大小與距離未按比例（實際地月距離約 30 個地球直徑）；天空圖把太陽、月球簡化為在天赤道上，中天前後各約 6 小時升落。播放速度 1x 時每秒約 0.6 天。</p>
</section>
<style>#moonphase-canvas{height:min(70vh,600px);min-height:540px}
@media (max-width:760px){#moonphase-canvas{height:960px;min-height:940px}}</style>`,

    init(api) {
      api.$('moonphase-age').addEventListener('input', () => { state.age = api.number('moonphase-age'); });
      api.$('moonphase-hour').addEventListener('input', () => { state.hour = api.number('moonphase-hour'); });
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          state.age = p.age; state.hour = p.hour;
          syncInputs(api); api.redraw();
        });
      }
    },

    playback(api) { return api.number('moonphase-speed'); },

    reset(api) {
      state.age = DEFAULT.age; state.hour = DEFAULT.hour; state.last = 0;
      syncInputs(api);
    },

    draw(api) {
      // 時間推進：月齡與當地時刻一起前進（1 天 = 24 小時）
      const t = api.time;
      if (state.last === null || t < state.last) state.last = t;
      const dt = Math.min(0.25, t - state.last);
      state.last = t;
      if (dt > 0) {
        const days = dt * DAYS_PER_SEC;
        state.age = mod(state.age + days, SYNODIC);
        state.hour = mod(state.hour + 24 * days, 24);
        syncInputs(api);
      }

      const { ctx, w, h } = api.resizeCanvas(api.$('moonphase-canvas'));
      api.clearCanvas(ctx, w, h);
      const age = state.age, hour = state.hour;
      const E = 360 * age / SYNODIC;                  // 距角 α（度）
      const k = (1 - Math.cos(E * DEG)) / 2;          // 被照亮比例
      const name = phaseName(E);
      const waxing = E < 180;
      const transit = 12 + 24 * E / 360;              // 月球中天（當地太陽時）
      const s = { age, hour, E, k, name, waxing, transit, compact: w < 680 };

      api.setText('moonphase-age-out', `${age.toFixed(1)} 天`);
      api.setText('moonphase-hour-out', fmtClock(hour));
      api.setText('moonphase-speed-out', `${api.number('moonphase-speed').toFixed(2)}x`);
      for (const [id, p] of Object.entries(PRESETS)) {
        const on = Math.abs(age - p.age) < 0.03 && Math.abs(mod(hour - p.hour + 12, 24) - 12) < 0.01;
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }
      const side = k < 0.02 ? '幾乎看不到' : k > 0.98 ? '整面都亮' : waxing ? '右側（西側）亮' : '左側（東側）亮';
      api.$('moonphase-b1').innerHTML = `月齡 ${age.toFixed(1)} 天，α = ${E.toFixed(0)}°<small>朔望月 29.53 天；${api.math('\\alpha = 360^\\circ\\times\\dfrac{t}{29.53\\ \\text{天}}')}</small>`;
      api.$('moonphase-b2').innerHTML = `被照亮比例 k = ${(k * 100).toFixed(0)}%<small>${api.math('k=\\dfrac{1-\\cos\\alpha}{2}')}（α：太陽–地球–月球夾角）</small>`;
      api.$('moonphase-b3').innerHTML = `${name}：${side}<small>台灣面向南方看：盈（α &lt; 180°）右側亮，虧（α &gt; 180°）左側亮</small>`;
      api.$('moonphase-b4').innerHTML = `月球中天（最高）≈ ${fmtClock(transit)}<small>中天 ≈ 12:00 + 24 h × α/360°；月出 ≈ ${fmtClock(transit - 6)}，月落 ≈ ${fmtClock(transit + 6)}</small>`;

      // 版面
      const pad = 12;
      let topBox, phaseBox, fracBox, skyBox;
      if (s.compact) {
        const cw = w - 2 * pad;
        const hTop = Math.round(Math.min(cw + 20, h * 0.37));
        const hPhase = 150, hFrac = 186;
        topBox = { x: pad, y: pad, w: cw, h: hTop };
        phaseBox = { x: pad, y: topBox.y + hTop + pad, w: cw, h: hPhase };
        skyBox = { x: pad, y: phaseBox.y + hPhase + pad, w: cw, h: h - (phaseBox.y + hPhase + pad) - hFrac - 2 * pad };
        fracBox = { x: pad, y: skyBox.y + skyBox.h + pad, w: cw, h: hFrac };
      } else {
        const lw = Math.round(w * 0.47);
        topBox = { x: pad, y: pad, w: lw, h: h - 2 * pad };
        const rx = pad + lw + pad, rw = w - rx - pad;
        const h1 = Math.round((h - 3 * pad) * 0.42);
        const pw = Math.min(250, Math.round(rw * 0.42));
        phaseBox = { x: rx, y: pad, w: pw, h: h1 };
        fracBox = { x: rx + pw + pad, y: pad, w: rw - pw - pad, h: h1 };
        skyBox = { x: rx, y: 2 * pad + h1, w: rw, h: h - h1 - 3 * pad };
      }
      drawTop(api, ctx, topBox, s);
      drawPhase(ctx, phaseBox, s);
      drawFraction(api, ctx, fracBox, s);
      drawSky(api, ctx, skyBox, s);
    }
  };

  // ---------- 俯視圖 ----------
  function drawTop(api, ctx, box, s) {
    const { compact, E, hour } = s;
    panel(ctx, box, compact ? '俯視北極（太陽光由右方來；未按比例）' : '從北極上方俯視：太陽光由右方射來（大小、距離未按比例）');
    const head = 30;
    const m = Math.min(box.w, box.h - head);
    const cx = box.x + box.w / 2, cy = box.y + head + (box.h - head) / 2 + (compact ? 4 : 0);
    const rE = compact ? 22 : Math.max(30, m * 0.075);
    const rO = m * (compact ? 0.32 : 0.33);
    const rM = compact ? 10 : 14, rG = compact ? 7 : 9.5;
    const P = (r, deg) => ({ x: cx + r * Math.cos(deg * DEG), y: cy - r * Math.sin(deg * DEG) });

    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();

    // 太陽光：由右向左的平行光（俯視投影；月球軌道傾斜約 5°，通常從地球影子的上方或下方經過，故不畫影子）
    const gap = compact ? 30 : 40;
    ctx.save();
    for (let y = box.y + head + 18; y < box.y + box.h - 8; y += gap) {
      const xEnd = box.x + 6;
      api.strokeSegment(ctx, { x: box.x + box.w - 6, y }, { x: xEnd, y }, COL.sun, 1.3, null, 0.3);
      for (let ax = box.x + box.w - 30; ax > xEnd + 20; ax -= compact ? 150 : 230) {
        ctx.globalAlpha = 0.55; ctx.fillStyle = COL.sun;
        ctx.beginPath(); ctx.moveTo(ax - 7, y); ctx.lineTo(ax + 2, y - 4); ctx.lineTo(ax + 2, y + 4); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();

    // 月球軌道（逆時針）
    ctx.save();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.arc(cx, cy, rO, 0, TAU); ctx.stroke();
    ctx.restore();
    for (const a of [22.5, 202.5]) {
      const p = P(rO, a), tx = -Math.sin(a * DEG), ty = -Math.cos(a * DEG);
      api.drawArrow(ctx, p.x - tx * 8, p.y - ty * 8, p.x + tx * 6, p.y + ty * 6, '#64748b', 1);
    }

    // 八個月相位置（每個都是右半面亮）
    if (api.$('moonphase-show8').checked) {
      ctx.font = `13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      NAMES8.forEach((nm, i) => {
        const a = i * 45, p = P(rO, a);
        if (Math.abs(mod(E - a + 180, 360) - 180) > 8) drawLitDisk(ctx, p.x, p.y, rG, 0, 0, COL.moonLit, '#94a3b8', '#94a3b8');
        const q = P(rO + (compact ? 24 : 28), a);
        const current = s.name === nm;
        ctx.font = `${current ? 700 : 400} 13px ${FONT}`;
        ctx.fillStyle = current ? '#1f2933' : '#475569';
        ctx.fillText(nm, q.x, q.y);
      });
    }

    // 地球：白天半面朝右；經線隨自轉轉動
    const rot = (hour - 12) * 15;            // 台灣所在經線的方位角（由太陽方向逆時針量）
    drawLitDisk(ctx, cx, cy, rE, 0, 0, COL.earthDay, COL.earthNight, '#1e3a5f');
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, rE, 0, TAU); ctx.clip();
    for (let j = 0; j < 6; j++) {
      const a = (rot + j * 60) * DEG;
      api.strokeSegment(ctx, { x: cx, y: cy }, { x: cx + rE * Math.cos(a), y: cy - rE * Math.sin(a) }, '#ffffff', 1, null, 0.45);
    }
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, rE * Math.cos(LAT * DEG), 0, TAU); ctx.stroke();   // 北回歸線（台灣緯度）
    ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, TAU); ctx.fill();
    // 自轉箭頭（逆時針）
    ctx.save();
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, rE + 7, -150 * DEG, -120 * DEG, false); ctx.stroke();
    ctx.restore();
    {
      const a = 150 * DEG, r = rE + 7;
      const p = { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) };
      api.drawArrow(ctx, p.x + 5 * Math.sin(a), p.y + 5 * Math.cos(a), p.x - 3 * Math.sin(a), p.y - 3 * Math.cos(a), '#475569', 0.8);
    }
    // 地球上的當地時刻
    if (!compact) {
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569';
      const lr = rE + 8;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('正午', cx + lr, cy - 9);
      ctx.textAlign = 'right'; ctx.fillText('午夜', cx - lr, cy - 9);
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('18 時', cx + 22, cy - lr);
      ctx.textBaseline = 'top'; ctx.fillText('6 時', cx + 20, cy + lr);
    }

    // 台灣觀察者：地平線（切線）與天頂方向
    const ro = rE * Math.cos(LAT * DEG);
    const ob = P(ro, rot), ux = Math.cos(rot * DEG), uy = -Math.sin(rot * DEG);
    api.strokeSegment(ctx, { x: ob.x - uy * 13, y: ob.y + ux * 13 }, { x: ob.x + uy * 13, y: ob.y - ux * 13 }, COL.observer, 2);
    api.drawArrow(ctx, ob.x, ob.y, ob.x + ux * (rE - ro + 16), ob.y + uy * (rE - ro + 16), COL.observer, 0.8);
    ctx.fillStyle = COL.observer; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ob.x, ob.y, 4.5, 0, TAU); ctx.fill(); ctx.stroke();

    // 目前月球
    const mp = P(rO, E);
    api.strokeSegment(ctx, { x: cx, y: cy }, mp, '#94a3b8', 1, [2, 4]);
    // 距角 α
    if (E > 3) {
      const ar = compact ? rE + 30 : rE + 58;
      ctx.save(); ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, ar, 0, -E * DEG, true); ctx.stroke(); ctx.restore();
      api.strokeSegment(ctx, { x: cx + rE, y: cy }, { x: cx + ar + 8, y: cy }, '#94a3b8', 1, [2, 4]);
      const lp = P(ar + 13, E / 2);
      ctx.font = `700 13px ${FONT}`; ctx.fillStyle = '#1f2933'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      const txt = `α = ${E.toFixed(0)}°`;
      ctx.strokeText(txt, lp.x, lp.y); ctx.fillText(txt, lp.x, lp.y);
    }
    if (api.$('moonphase-facing').checked) {
      const toEarth = Math.atan2(cy - mp.y, cx - mp.x);
      ctx.save();
      ctx.strokeStyle = COL.facing; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(mp.x, mp.y, rM + 4.5, toEarth - Math.PI / 2, toEarth + Math.PI / 2); ctx.stroke();
      ctx.restore();
    }
    drawLitDisk(ctx, mp.x, mp.y, rM, 0, 0, COL.moonLit, COL.moonDark, COL.moonEdge);

    // 說明標籤
    const ty = box.y + head + 4;
    api.drawSceneLabel(ctx, box.x + 8, ty, `　 台灣當地 ${fmtClock(hour)}`);
    ctx.fillStyle = COL.observer; ctx.beginPath(); ctx.arc(box.x + 25, ty + 14, 5, 0, TAU); ctx.fill();
    if (!compact) api.drawSceneLabel(ctx, box.x + 8, box.y + box.h - 36, '地球自轉、月球公轉皆為逆時針');
    if (!compact) {
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#a16207'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText('太陽在右方很遠處 →', box.x + box.w - 12, box.y + 10);
    }
    ctx.restore();
  }

  // ---------- 台灣看到的月相 ----------
  function drawPhase(ctx, box, s) {
    const { k, E, name, waxing, compact } = s;
    panel(ctx, box, '台灣看到的月相（面向南方）');
    const side = box.w > 1.7 * box.h;           // 手機：月亮在左、文字在右
    const skyW = side ? Math.min(170, box.w * 0.48) : box.w - 24;
    const skyH = side ? box.h - 42 : box.h - 34 - 52;
    const sx = box.x + 12, sy = box.y + 32;
    ctx.save();
    ctx.fillStyle = '#0b1220';
    ctx.beginPath(); ctx.roundRect(sx, sy, skyW, skyH, 6); ctx.fill();
    const r = Math.min(skyW, skyH) * 0.34;
    const mx = sx + skyW / 2, my = sy + skyH / 2;
    // 亮面朝向：盈月在右（西）、虧月在左（東）
    drawLitDisk(ctx, mx, my, r, waxing ? 0 : Math.PI, -Math.cos(E * DEG), '#fef9c3', '#273449', '#334155');
    ctx.font = `13px ${FONT}`; ctx.fillStyle = '#cbd5e1'; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillText('東', sx + 8, my);
    ctx.textAlign = 'right'; ctx.fillText('西', sx + skyW - 8, my);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText('↑ 天頂方向', mx, sy + 5);
    // 文字
    const sideTxt = k < 0.02 ? side ? '亮面朝向地球背面，看不到' : '亮面背對地球，看不到' : k > 0.98 ? '面向地球的半面全亮' : waxing ? '右側（西側）亮 → 漸盈' : '左側（東側）亮 → 漸虧';
    ctx.fillStyle = '#1f2933'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    if (side) {
      const tx = sx + skyW + 14;
      ctx.font = `700 15px ${FONT}`; ctx.fillText(name, tx, sy + 6);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569';
      ctx.fillText(`亮的比例 k = ${(k * 100).toFixed(0)}%`, tx, sy + 32);
      const parts = sideTxt.split(' → ');
      parts.forEach((p, i) => ctx.fillText(i ? `→ ${p}` : p, tx, sy + 54 + i * 22));
    } else {
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText(`${name}　k = ${(k * 100).toFixed(0)}%`, sx, sy + skyH + 8);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569';
      ctx.fillText(sideTxt, sx, sy + skyH + 30);
    }
    ctx.restore();
  }

  // ---------- 被照亮比例 vs 月齡 ----------
  function drawFraction(api, ctx, box, s) {
    const { age, k, compact } = s;
    panel(ctx, box, '被照亮比例 k 隨月齡變化');
    const left = box.x + 46, right = box.x + box.w - 16;
    const top = box.y + 34, noteH = 40, bottom = box.y + box.h - noteH - 22;
    const X = d => left + d / SYNODIC * (right - left), Y = f => bottom - f * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`; ctx.fillStyle = '#475569';
    for (const f of [0, 0.5, 1]) {
      api.strokeSegment(ctx, { x: left, y: Y(f) }, { x: right, y: Y(f) }, '#e2e8f0', 1);
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(`${f * 100}%`, left - 5, Y(f));
    }
    const ticks = [[0, '新月'], [SYNODIC / 4, '上弦'], [SYNODIC / 2, '滿月'], [SYNODIC * 3 / 4, '下弦'], [SYNODIC, '新月']];
    ctx.font = `13px ${FONT}`;
    for (const [d, lab] of ticks) {
      api.strokeSegment(ctx, { x: X(d), y: top }, { x: X(d), y: bottom }, '#e2e8f0', 1);
      ctx.textAlign = d === 0 ? 'left' : d === SYNODIC ? 'right' : 'center'; ctx.textBaseline = 'top';
      ctx.fillText(compact || d === 0 || d === SYNODIC ? lab : `${lab} ${d.toFixed(1)}`, X(d) + (d === 0 ? -4 : d === SYNODIC ? 4 : 0), bottom + 4);
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.strokeStyle = COL.sun; ctx.lineWidth = 2.2; ctx.beginPath();
    for (let j = 0; j <= 200; j++) {
      const d = SYNODIC * j / 200, f = (1 - Math.cos(TAU * d / SYNODIC)) / 2;
      if (j) ctx.lineTo(X(d), Y(f)); else ctx.moveTo(X(d), Y(f));
    }
    ctx.stroke();
    api.strokeSegment(ctx, { x: X(age), y: top }, { x: X(age), y: bottom }, '#7c3aed', 1.3);
    ctx.fillStyle = COL.sun; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(age), Y(k), 5, 0, TAU); ctx.fill(); ctx.stroke();
    // 日月食註解
    ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    const lines = compact || box.w < 400
      ? ['白道與黃道夾約 5°：多數新月、滿月時三者', '不在同一直線上 → 不是每個月都有日食、月食。']
      : ['白道與黃道夾約 5°：多數新月、滿月時日、地、月', '不在同一直線上 → 不是每個月都有日食、月食。'];
    lines.forEach((ln, i) => ctx.fillText(ln, box.x + 12, box.y + box.h - noteH - 2 + i * 18));
    ctx.restore();
  }

  // ---------- 此刻台灣的天空（面向南方） ----------
  function drawSky(api, ctx, box, s) {
    const { hour, transit, E, compact } = s;
    panel(ctx, box, compact ? '此刻台灣的天空（面向南方）' : '此刻台灣的天空：面向南方，東方在左、西方在右');
    const top = box.y + 30, hy = box.y + box.h - (compact ? 30 : 34);
    const cosPhi = Math.cos(LAT * DEG);
    // 天赤道上的天體：時角 H（小時）→ 仰角 sin a = cos φ cos H
    const alt = H => Math.asin(cosPhi * Math.cos(H * 15 * DEG)) / DEG;
    const Hs = mod(hour - 12 + 12, 24) - 12, Hm = mod(hour - transit + 12, 24) - 12;
    const sunAlt = alt(Hs), moonAlt = alt(Hm);
    const tday = clamp((sunAlt + 12) / 18, 0, 1);         // −12°（天黑）→ +6°（白天）
    const skyCol = lerpColor('#0b1220', '#cfe3fb', tday);
    const dark = tday < 0.5;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x + 1, top, box.w - 2, box.h - (top - box.y) - 1, [0, 0, 7, 7]); ctx.clip();
    ctx.fillStyle = skyCol; ctx.fillRect(box.x, top, box.w, hy - top);
    // 天赤道（太陽、月球每天走的路徑，簡化）
    const cx = box.x + box.w / 2, Rx = box.w * 0.42, Ry = hy - top - (compact ? 84 : 56);
    const pos = H => { const a = H * 15 * DEG; return { x: cx + Rx * Math.sin(a), y: hy - Ry * Math.cos(a) }; };
    ctx.strokeStyle = dark ? 'rgba(203,213,225,.55)' : 'rgba(71,85,105,.45)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.ellipse(cx, hy, Rx, Ry, 0, Math.PI, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `13px ${FONT}`; ctx.fillStyle = dark ? '#cbd5e1' : '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.moveTo(cx, hy); ctx.lineTo(cx, hy - Ry); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillText(compact ? `中天：正南方 ${(90 - LAT).toFixed(1)}°` : `子午線：中天在正南方，仰角 ${(90 - LAT).toFixed(1)}°`, cx + 6, hy - 6);
    // 太陽
    const sp = pos(Hs), mp = pos(Hm);
    const rMoon = compact ? 12 : 16;
    // 月球：亮面朝向太陽所在方向（即使太陽在地平線下）
    if (moonAlt > -3) {
      const rot = Math.atan2(sp.y - mp.y, sp.x - mp.x);
      const darkSide = dark ? '#273449' : lerpColor('#0b1220', '#cfe3fb', Math.min(1, tday * 0.92));
      drawLitDisk(ctx, mp.x, mp.y, rMoon, rot, -Math.cos(E * DEG), '#fef9c3', darkSide, dark ? '#334155' : 'rgba(100,116,139,.35)');
    }
    if (sunAlt > -3) {
      const g = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 34);
      g.addColorStop(0, 'rgba(250,204,21,.75)'); g.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sp.x, sp.y, 34, 0, TAU); ctx.fill();
      ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(sp.x, sp.y, 13, 0, TAU); ctx.fill();
    }
    // 地面
    ctx.fillStyle = '#d6d3d1'; ctx.fillRect(box.x, hy, box.w, box.y + box.h - hy);
    api.strokeSegment(ctx, { x: box.x, y: hy }, { x: box.x + box.w, y: hy }, '#78716c', 1.5);
    ctx.font = `700 13px ${FONT}`; ctx.fillStyle = '#44403c'; ctx.textBaseline = 'middle';
    const gy = (hy + box.y + box.h) / 2;
    ctx.textAlign = 'center';
    ctx.fillText('東', cx - Rx, gy); ctx.fillText('南', cx, gy); ctx.fillText('西', cx + Rx, gy);
    ctx.restore();
    // 狀態標籤
    const sunTxt = sunAlt > 0 ? `太陽仰角 ${sunAlt.toFixed(0)}°` : '太陽在地平線下';
    const moonTxt = moonAlt > 0 ? `月球仰角 ${moonAlt.toFixed(0)}°`
      : `月球在地平線下（約 ${fmtClock(transit - 6)} 東升）`;
    if (compact) {
      api.drawSceneLabel(ctx, box.x + 8, top + 6, `${fmtClock(hour)}｜${sunTxt}`);
      api.drawSceneLabel(ctx, box.x + 8, top + 38, moonTxt);
    } else {
      api.drawSceneLabel(ctx, box.x + 10, top + 8, `當地 ${fmtClock(hour)}｜${sunTxt}`);
      api.drawSceneLabel(ctx, box.x + box.w - 10, top + 8, moonTxt, 'right');
    }
    if (moonAlt > 0 && Math.abs(mod(E + 180, 360) - 180) < 14) {
      api.drawSceneLabel(ctx, box.x + (compact ? 8 : 10), top + (compact ? 70 : 42), compact ? '新月附近：和太陽同方向，看不到' : '新月附近：月球和太陽在同一方向，被陽光掩蓋看不到');
    }
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
