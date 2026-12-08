// 拍頻：兩個頻率相近的聲波疊加，合成波的振幅（包絡）以 |f1 − f2| 的頻率忽大忽小。
// y1 = A1 cos(2π f1 t)、y2 = A2 cos(2π f2 t)（t = 0 時同相）。
// 合成振幅（包絡）R(t) = √(A1² + A2² + 2A1A2 cos(2π Δf t))，在 A1+A2 與 |A1−A2| 之間變化；
// A1 = A2 = A 時化簡為 R = 2A|cos(π Δf t)|。
(() => {
  const ID = 'beats';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const WINDOWS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2]; // 顯示時間範圍（秒）
  const SWEEP_SECONDS = 8; // 1x 播放時，波形捲過整個視窗所需的真實秒數
  const COLORS = { y1: '#2563eb', y2: '#ea580c', sum: '#7c3aed', env: '#be123c', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ink: '#1f2933' };
  const PRESETS = {
    'beats-p-same': { f1: 440, f2: 440, w: 6 },
    'beats-p-2': { f1: 300, f2: 302, w: 7 },
    'beats-p-5': { f1: 300, f2: 305, w: 6 },
    'beats-p-tune': { f1: 440, f2: 442, w: 7 }
  };

  let tau = 0;          // 「實際聲音時間」：由 api.time 以慢動作倍率換算並累積
  let lastApiTime = 0;
  let audio = null;     // { ctx, master, o1, o2, g1, g2 }
  let audioCtx = null;

  const params = api => ({
    f1: api.number('beats-f1'), f2: api.number('beats-f2'),
    a1: api.number('beats-a1'), a2: api.number('beats-a2'),
    win: WINDOWS[Math.round(api.number('beats-window'))] || 1
  });
  const envelope = (p, t) => Math.sqrt(Math.max(0, p.a1 * p.a1 + p.a2 * p.a2 + 2 * p.a1 * p.a2 * Math.cos(2 * Math.PI * (p.f1 - p.f2) * t)));
  const fmtTime = s => (s < 0.2 ? `${(s * 1000).toFixed(s < 0.02 ? 1 : 0)} ms` : `${s.toFixed(2)} s`);

  // ---------- Web Audio：兩個正弦振盪器，只在按鈕點擊後啟動 ----------
  function startAudio(api) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { api.setText('beats-sound-note', '此瀏覽器不支援 Web Audio。'); return; }
    if (!audioCtx) audioCtx = new AC();
    audioCtx.resume();
    const p = params(api);
    const t = audioCtx.currentTime;
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0, t);
    master.gain.linearRampToValueAtTime(1, t + 0.08);
    master.connect(audioCtx.destination);
    const make = (f, a) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.1 * a, t); // 溫和音量：兩者相加最大 0.2
      o.connect(g); g.connect(master);
      o.start(t);
      return [o, g];
    };
    const [o1, g1] = make(p.f1, p.a1);
    const [o2, g2] = make(p.f2, p.a2);
    audio = { master, o1, o2, g1, g2 };
    syncSoundButton(api);
  }
  function updateAudio(api) {
    if (!audio) return;
    const p = params(api);
    const t = audioCtx.currentTime;
    audio.o1.frequency.setTargetAtTime(p.f1, t, 0.015);
    audio.o2.frequency.setTargetAtTime(p.f2, t, 0.015);
    audio.g1.gain.setTargetAtTime(0.1 * p.a1, t, 0.02);
    audio.g2.gain.setTargetAtTime(0.1 * p.a2, t, 0.02);
  }
  function stopAudio(api) {
    if (!audio) return;
    const { master, o1, o2 } = audio;
    const t = audioCtx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(0, t + 0.08);
    o1.stop(t + 0.1); o2.stop(t + 0.1);
    audio = null;
    if (api) syncSoundButton(api);
  }
  function syncSoundButton(api) {
    const button = api.$('beats-sound');
    button.textContent = audio ? '停止聲音' : '播放聲音';
    button.classList.toggle('active', !!audio);
    button.setAttribute('aria-pressed', String(!!audio));
  }

  // ---------- 畫圖工具 ----------
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = COLORS.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }

  // 畫一個訊號。週期夠寬時畫折線；太密（每像素超過約 0.12 個週期）時，
  // 每一個像素欄取該時間區間內的最大與最小值，畫成色帶（與錄音軟體的波形顯示相同），
  // 因此在任何縮放下都不會出現假的低頻疊影。
  function trace(ctx, fn, fmax, t0, t1, r, yMid, ampPx, color) {
    const cyclesPerPx = fmax * (t1 - t0) / r.w;
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    if (cyclesPerPx < 0.12) {
      const n = Math.ceil(r.w * 2);
      ctx.beginPath();
      for (let i = 0; i <= n; i += 1) {
        const t = t0 + (t1 - t0) * i / n;
        const x = r.x + r.w * i / n;
        const y = yMid - ampPx * fn(t);
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return false;
    }
    const cols = Math.ceil(r.w);
    const dt = (t1 - t0) / cols;
    const k = Math.min(40, Math.ceil(cyclesPerPx * 10) + 3);
    const hi = new Float32Array(cols + 1);
    const lo = new Float32Array(cols + 1);
    for (let c = 0; c <= cols; c += 1) {
      let a = -Infinity, b = Infinity;
      for (let j = 0; j < k; j += 1) {
        const v = fn(t0 + dt * (c - 0.5 + j / (k - 1)));
        if (v > a) a = v;
        if (v < b) b = v;
      }
      hi[c] = a; lo[c] = b;
    }
    ctx.beginPath();
    for (let c = 0; c <= cols; c += 1) {
      const x = r.x + r.w * c / cols;
      if (c) ctx.lineTo(x, yMid - ampPx * hi[c]); else ctx.moveTo(x, yMid - ampPx * hi[c]);
    }
    for (let c = cols; c >= 0; c -= 1) ctx.lineTo(r.x + r.w * c / cols, yMid - ampPx * lo[c]);
    ctx.closePath();
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    return true;
  }

  function fork(ctx, x, y, color, amp, label, sub, scale = 1) {
    // 音叉：握柄＋兩個叉臂；右側弧線代表發出的聲波，透明度對應振幅
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-34, 0); ctx.lineTo(-14, 0);
    ctx.moveTo(22, -9); ctx.lineTo(-6, -9); ctx.arc(-6, 0, 9, -Math.PI / 2, Math.PI / 2, true); ctx.lineTo(22, 9);
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.globalAlpha = Math.max(0.08, amp) * (1 - i * 0.25);
      ctx.beginPath();
      ctx.arc(26, 0, 10 + i * 8, -0.7, 0.7);
      ctx.stroke();
    }
    ctx.restore();
    text(ctx, label, x - 34 * scale, y + 26 * scale, color, 14, 'left', 'middle', 'bold ');
    text(ctx, sub, x - 34 * scale, y + 44 * scale, COLORS.axis, 13);
  }

  // drawSceneLabel 的 y 是標籤上緣；此函式讓標籤以 x 為中心
  function tagCenter(api, ctx, x, y, s) {
    ctx.save(); ctx.font = `700 13px ${FONT}`; const wd = ctx.measureText(s).width + 20; ctx.restore();
    api.drawSceneLabel(ctx, x - wd / 2, y, s, 'left');
  }

  function niceStep(span, target) {
    const raw = span / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>拍頻：兩個相近頻率的聲音疊加</h2>
  <p class="module-copy">兩支頻率相近的音叉同時發聲，合成波仍以平均頻率振動，但振幅（紫色波的包絡）週期性地變大、變小，耳朵聽到「嗡—嗡—」的強弱起伏，每秒起伏的次數就是拍頻 <span data-latex="f_{\text{拍}}=|f_1-f_2|"></span>。</p></div>
  <div class="legend" aria-label="拍頻圖例">
    <span class="blue"><i class="dot"></i>音叉 1：y₁</span>
    <span class="orange"><i class="dot"></i>音叉 2：y₂</span>
    <span class="purple"><i class="dot"></i>合成波 y₁+y₂</span>
    <span class="red"><i class="dot"></i>包絡（合成振幅）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="beats-b1">f₁、f₂<small>兩支音叉的頻率</small></div>
  <div class="badge" id="beats-b2">拍頻<small></small></div>
  <div class="badge" id="beats-b3">拍週期<small></small></div>
  <div class="badge" id="beats-b4">平均頻率<small></small></div>
</div>
<div class="plot-wrap"><canvas id="beats-canvas" role="img" aria-label="兩個頻率相近的聲波 y1、y2 與疊加後的合成波，紅色虛線為振幅包絡，顯示拍的強弱起伏。"></canvas></div>
<div class="controls">
  <div class="control"><label for="beats-f1">音叉 1 頻率 f₁：<span id="beats-f1-out">300.0 Hz</span></label>
    <input id="beats-f1" type="range" min="200" max="600" step="0.5" value="300"></div>
  <div class="control"><label for="beats-f2">音叉 2 頻率 f₂：<span id="beats-f2-out">305.0 Hz</span></label>
    <input id="beats-f2" type="range" min="200" max="600" step="0.5" value="305"></div>
  <div class="control"><label for="beats-a1">振幅 A₁：<span id="beats-a1-out">1.00</span></label>
    <input id="beats-a1" type="range" min="0" max="1" step="0.05" value="1"></div>
  <div class="control"><label for="beats-a2">振幅 A₂：<span id="beats-a2-out">1.00</span></label>
    <input id="beats-a2" type="range" min="0" max="1" step="0.05" value="1"></div>
  <div class="control"><label for="beats-window">顯示時間範圍：<span id="beats-window-out">1.00 s</span></label>
    <input id="beats-window" type="range" min="0" max="7" step="1" value="6" aria-label="顯示時間範圍，10 毫秒到 2 秒"></div>
  <div class="control"><label for="beats-speed">播放速度：<span id="beats-speed-out">1.00x</span></label>
    <input id="beats-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="beats-p-same">同頻（無拍）</button>
  <button type="button" class="preset" id="beats-p-2">相差 2 Hz</button>
  <button type="button" class="preset active" id="beats-p-5">相差 5 Hz</button>
  <button type="button" class="preset" id="beats-p-tune">調音 440 vs 442 Hz</button>
</div>
<div class="checks">
  <button type="button" class="preset" id="beats-sound" aria-pressed="false">播放聲音</button>
  <span id="beats-sound-note" class="module-copy" style="margin:0">兩個正弦波同時播放（音量已調小）；改變頻率會即時更新，離開此實驗自動停止。</span>
  <label class="check"><input type="checkbox" id="beats-show-env" checked>顯示包絡</label>
  <label class="check"><input type="checkbox" id="beats-show-parts" checked>顯示 y₁、y₂ 分量</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「相差 5 Hz」並播放聲音，請學生數每秒聽到幾次「嗡」，再對照紅色包絡每秒鼓起 5 次。接著把顯示時間範圍縮到 20 ms：合成波仍是一個個振動，頻率是平均值 (f₁+f₂)/2，只是振幅慢慢改變。</p>
  <p><strong>強調：</strong>拍頻是 |f₁ − f₂|，不是 |f₁ − f₂|/2：包絡 2A|cos(πΔf t)| 的餘弦週期是 2/Δf，但響度只看大小，一個餘弦週期內鼓起兩次。調音時拍越來越慢、最後消失，就代表兩音同頻。振幅不相等時合成振幅只在 A₁+A₂ 與 |A₁−A₂| 間起伏，拍較不明顯。</p>
  <p><strong>注意：</strong>聲音每秒振動數百次，畫面是慢動作；波形形狀仍按實際頻率繪製，振動太密時以色帶表示。</p>
</section>
<style>#beats-canvas{height:min(70vh,600px);min-height:480px}
@media (max-width:760px){#beats-canvas{height:520px;min-height:460px}}
#beats-sound-note{font-size:13px;flex:1 1 260px}</style>`,

    init(api) {
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('beats-f1').value = String(p.f1);
          api.$('beats-f2').value = String(p.f2);
          api.$('beats-a1').value = '1';
          api.$('beats-a2').value = '1';
          api.$('beats-window').value = String(p.w);
          document.querySelectorAll('#panel-beats .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
          updateAudio(api);
          api.redraw();
        });
      }
      for (const id of ['beats-f1', 'beats-f2', 'beats-a1', 'beats-a2']) {
        api.$(id).addEventListener('input', () => {
          updateAudio(api);
          document.querySelectorAll('#panel-beats .presets .preset').forEach(b => b.classList.remove('active'));
        });
      }
      api.$('beats-sound').addEventListener('click', () => {
        if (audio) stopAudio(api); else startAudio(api);
      });
      // 離開此實驗（面板不再 active）或切到別的分頁時停止聲音
      const panelEl = api.$('panel-beats');
      new MutationObserver(() => { if (!panelEl.classList.contains('active')) stopAudio(api); })
        .observe(panelEl, { attributes: true, attributeFilter: ['class'] });
      document.addEventListener('visibilitychange', () => { if (document.hidden) stopAudio(api); });
      window.addEventListener('pagehide', () => stopAudio(api));
    },

    playback(api) { return api.number('beats-speed'); },

    reset() { tau = 0; lastApiTime = 0; },

    draw(api) {
      const p = params(api);
      // 慢動作：視窗寬 W 秒的聲音，在 1x 時要花 SWEEP_SECONDS 真實秒才捲過畫面
      const now = api.time;
      let d = now - lastApiTime;
      if (d < 0) { tau = 0; d = 0; }
      lastApiTime = now;
      tau += Math.min(d, 0.25) * p.win / SWEEP_SECONDS;
      const slow = SWEEP_SECONDS / p.win;

      const df = Math.abs(p.f1 - p.f2);
      const fAvg = (p.f1 + p.f2) / 2;
      const rMax = p.a1 + p.a2;
      const rMin = Math.abs(p.a1 - p.a2);

      api.setText('beats-f1-out', `${p.f1.toFixed(1)} Hz`);
      api.setText('beats-f2-out', `${p.f2.toFixed(1)} Hz`);
      api.setText('beats-a1-out', p.a1.toFixed(2));
      api.setText('beats-a2-out', p.a2.toFixed(2));
      api.setText('beats-window-out', fmtTime(p.win));
      api.setText('beats-speed-out', `${api.number('beats-speed').toFixed(2)}x`);

      api.$('beats-b1').innerHTML = `f₁ = ${p.f1.toFixed(1)} Hz、f₂ = ${p.f2.toFixed(1)} Hz<small>兩支音叉的頻率（t = 0 時同相）</small>`;
      const beatNote = df === 0 ? '同頻：振幅固定，沒有拍'
        : df > 15 ? '超過約 15 Hz：耳朵聽成粗糙聲，難數出拍'
        : `每秒響度起伏 ${df.toFixed(1)} 次`;
      api.$('beats-b2').innerHTML = `拍頻 = ${df.toFixed(1)} Hz<small>${api.math('f_{\\text{拍}}=|f_1-f_2|')}　${beatNote}</small>`;
      api.$('beats-b3').innerHTML = df === 0
        ? `拍週期 = ∞<small>${api.math('T_{\\text{拍}}=1/f_{\\text{拍}}')}　無拍</small>`
        : `拍週期 = ${fmtTime(1 / df)}<small>${api.math('T_{\\text{拍}}=1/|f_1-f_2|')}　相鄰兩次最響的間隔</small>`;
      api.$('beats-b4').innerHTML = `平均頻率 = ${fAvg.toFixed(2)} Hz<small>${api.math('\\bar f=(f_1+f_2)/2')}　聽到的音高</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('beats-canvas'));
      api.clearCanvas(ctx, w, h);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      const compact = w < 680;
      const showParts = api.$('beats-show-parts').checked;
      const showEnv = api.$('beats-show-env').checked;

      const gx = compact ? 14 : 196;
      const gw = w - gx - (compact ? 14 : 22);
      const top = compact ? 52 : 44;
      const bottom = h - 40;
      const gap = 10;
      const avail = bottom - top;
      let r1, r2, r3;
      if (showParts) {
        const ph = (avail - 2 * gap) * 0.24;
        r1 = { x: gx, y: top, w: gw, h: ph };
        r2 = { x: gx, y: top + ph + gap, w: gw, h: ph };
        r3 = { x: gx, y: top + 2 * (ph + gap), w: gw, h: bottom - top - 2 * (ph + gap) };
      } else {
        r3 = { x: gx, y: top, w: gw, h: avail };
      }

      // 時間視窗：右緣是「現在」，往左是較早的時刻
      const t1 = tau, t0 = tau - p.win;

      // 慢動作說明
      const eff = slow / api.number('beats-speed');
      const effText = eff >= 100 ? eff.toFixed(0) : eff.toFixed(1);
      const slowText = `慢動作顯示：畫面比實際聲音慢 ${effText} 倍（已含播放速度）；波形形狀仍依實際頻率繪製`;
      text(ctx, compact ? `慢動作：比實際慢 ${effText} 倍` : slowText, gx, compact ? 16 : 22, COLORS.ink, compact ? 13 : 14);
      if (compact) text(ctx, '波形形狀依實際頻率繪製', gx, 34, COLORS.axis, 12);

      // 垂直時間格線（所有面板共用）
      const step = niceStep(p.win, compact ? 4 : 8);
      const firstTick = Math.ceil(t0 / step) * step;
      const tx = t => gx + gw * (t - t0) / p.win;
      const panels = showParts ? [r1, r2, r3] : [r3];
      panels.forEach(r => panel(ctx, r));
      ctx.strokeStyle = COLORS.grid;
      ctx.lineWidth = 1;
      for (let t = firstTick; t <= t1 + 1e-12; t += step) {
        const x = Math.round(tx(t)) + 0.5;
        panels.forEach(r => { ctx.beginPath(); ctx.moveTo(x, r.y + 1); ctx.lineTo(x, r.y + r.h - 1); ctx.stroke(); });
      }
      panels.forEach(r => {
        ctx.strokeStyle = '#94a3b8';
        ctx.beginPath(); ctx.moveTo(r.x, r.y + r.h / 2); ctx.lineTo(r.x + r.w, r.y + r.h / 2); ctx.stroke();
      });
      // 時間刻度
      const unitMs = p.win < 0.2;
      for (let t = firstTick; t <= t1 + 1e-12; t += step) {
        const x = tx(t);
        if (x < gx + 14 || x > gx + gw - 30) continue;
        const tt = Math.abs(t) < step * 1e-6 ? 0 : t;
        const label = unitMs ? (tt * 1000).toFixed(step * 1000 < 1 ? 1 : 0) : tt.toFixed(step < 0.1 ? 2 : 1);
        text(ctx, label, x, bottom + 12, COLORS.axis, 12, 'center');
      }
      text(ctx, `t（${unitMs ? 'ms' : 's'}，實際聲音時間）`, gx, bottom + 29, COLORS.axis, 12, 'left');
      text(ctx, '現在 →', gx + gw, bottom + 29, COLORS.axis, 12, 'right');

      const y1 = t => p.a1 * Math.cos(2 * Math.PI * p.f1 * t);
      const y2 = t => p.a2 * Math.cos(2 * Math.PI * p.f2 * t);
      const ys = t => y1(t) + y2(t);
      let banded = false;
      if (showParts) {
        const amp1 = r1.h / 2 * 0.82;
        banded = trace(ctx, y1, p.f1, t0, t1, r1, r1.y + r1.h / 2, amp1, COLORS.y1) || banded;
        banded = trace(ctx, y2, p.f2, t0, t1, r2, r2.y + r2.h / 2, amp1, COLORS.y2) || banded;
        api.drawSceneLabel(ctx, r1.x + 8, r1.y + 6, `y₁ = A₁cos(2πf₁t)　f₁ = ${p.f1.toFixed(1)} Hz`, 'left');
        api.drawSceneLabel(ctx, r2.x + 8, r2.y + 6, `y₂ = A₂cos(2πf₂t)　f₂ = ${p.f2.toFixed(1)} Hz`, 'left');
      }
      const amp3 = r3.h / 2 * 0.86 / 2; // 合成波的軸範圍 ±2
      const mid3 = r3.y + r3.h / 2;
      banded = trace(ctx, ys, Math.max(p.f1, p.f2), t0, t1, r3, mid3, amp3, COLORS.sum) || banded;

      // 包絡：±R(t)
      const envDense = df * p.win / gw > 0.12;
      if (showEnv && !envDense && rMax > 0) {
        ctx.save();
        ctx.beginPath(); ctx.rect(r3.x, r3.y, r3.w, r3.h); ctx.clip();
        ctx.strokeStyle = COLORS.env;
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          const n = Math.ceil(gw);
          for (let i = 0; i <= n; i += 1) {
            const t = t0 + p.win * i / n;
            const y = mid3 - sign * amp3 * envelope(p, t);
            if (i) ctx.lineTo(gx + gw * i / n, y); else ctx.moveTo(gx, y);
          }
          ctx.stroke();
        }
        ctx.restore();
        // 拍週期標示：相鄰兩次最響（cos(2πΔf t) = 1 → t = m/Δf）
        if (df > 0) {
          const Tb = 1 / df;
          const m0 = Math.ceil(t0 / Tb);
          const ta = m0 * Tb, tb = ta + Tb;
          if (tb <= t1 && tx(tb) - tx(ta) > 80) {
            const yA = r3.y + r3.h - 16;
            api.drawArrow(ctx, (tx(ta) + tx(tb)) / 2, yA, tx(ta) + 2, yA, COLORS.env, 0.8);
            api.drawArrow(ctx, (tx(ta) + tx(tb)) / 2, yA, tx(tb) - 2, yA, COLORS.env, 0.8);
            ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = COLORS.env; ctx.lineWidth = 1;
            for (const tt of [ta, tb]) { ctx.beginPath(); ctx.moveTo(tx(tt), mid3 - amp3 * rMax); ctx.lineTo(tx(tt), yA + 6); ctx.stroke(); }
            ctx.restore();
            tagCenter(api, ctx, (tx(ta) + tx(tb)) / 2, yA - 36, `拍週期 ${fmtTime(Tb)}`);
          }
        }
      }
      api.drawSceneLabel(ctx, r3.x + 8, r3.y + 6, compact ? `y₁ + y₂（平均 ${fAvg.toFixed(1)} Hz）` : `合成波 y = y₁ + y₂　以平均頻率 ${fAvg.toFixed(1)} Hz 振動，振幅在 ${rMax.toFixed(2)} 與 ${rMin.toFixed(2)} 之間起伏`, 'left');
      if (showEnv && envDense && df > 0) api.drawSceneLabel(ctx, r3.x + 8, r3.y + 38, '包絡起伏太密：請縮小 f₁、f₂ 的差距或縮小顯示時間範圍', 'left');
      if (banded) {
        const msg = compact ? '振動太密：以色帶表示' : '每個振動太密，以色帶表示其範圍；縮小顯示時間範圍可看到單一振動';
        api.drawSceneLabel(ctx, r3.x + r3.w - 8, r3.y + r3.h - 36, msg, 'right');
      }

      // 左欄：兩支音叉＋響度計
      const loud = rMax > 0 ? envelope(p, tau) / 2 : 0; // 以 ±2 為滿刻度
      if (!compact) {
        fork(ctx, 54, showParts ? r1.y + 30 : top + 40, COLORS.y1, p.a1, '音叉 1', `f₁ = ${p.f1.toFixed(1)} Hz`);
        fork(ctx, 54, showParts ? r2.y + 30 : top + 150, COLORS.y2, p.a2, '音叉 2', `f₂ = ${p.f2.toFixed(1)} Hz`);
        const mx = 40, mw = 26;
        const my0 = r3.y + 34, my1 = r3.y + r3.h - 30;
        text(ctx, '耳朵聽到的響度', 20, r3.y + 14, COLORS.ink, 13, 'left', 'middle', 'bold ');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(mx, my0, mw, my1 - my0);
        ctx.strokeStyle = COLORS.frame; ctx.strokeRect(mx + 0.5, my0 + 0.5, mw - 1, my1 - my0 - 1);
        const intensity = loud * loud; // 響度（強度）∝ 振幅²
        const hh = (my1 - my0 - 2) * intensity;
        ctx.fillStyle = COLORS.sum;
        ctx.fillRect(mx + 1, my1 - 1 - hh, mw - 2, hh);
        text(ctx, '強', mx + mw + 8, my0 + 6, COLORS.axis, 12);
        text(ctx, '弱', mx + mw + 8, my1 - 6, COLORS.axis, 12);
        text(ctx, '強度 ∝ 振幅²', mx + mw + 8, (my0 + my1) / 2, COLORS.axis, 12);
        text(ctx, `振幅 ${envelope(p, tau).toFixed(2)}`, mx + mw + 8, (my0 + my1) / 2 + 18, COLORS.sum, 12);
      } else {
        const mx = w - 118, my = 10, mw = 104;
        text(ctx, '響度', mx - 6, my + 7, COLORS.ink, 12, 'right');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(mx, my, mw, 14);
        ctx.strokeStyle = COLORS.frame; ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, 13);
        ctx.fillStyle = COLORS.sum; ctx.fillRect(mx + 1, my + 1, (mw - 2) * loud * loud, 12);
      }
      // 「現在」位置的合成振幅標記
      ctx.fillStyle = COLORS.env;
      ctx.beginPath(); ctx.arc(gx + gw - 1, mid3 - amp3 * envelope(p, tau), 4, 0, 2 * Math.PI); ctx.fill();
    }
  };
})();
