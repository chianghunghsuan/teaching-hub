// 山谷回聲：人站在兩面山壁之間拍手，聲波向兩側傳播、在山壁間來回反射。
// 用「鏡像聲源」求每一次反射波：每經一面山壁反射，就把聲源對那面牆做一次鏡射；
// 鏡像聲源到人的距離就是那條路徑的長度，抵達時間 t = 路徑長 / v。
(() => {
  const ID = 'echo';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const font = (size, weight = '') => `${weight} ${size}px ${FONT}`.trim();
  const HEAR_GAP = .1;          // 人耳約需相隔 0.1 s 才分辨得出兩個聲音
  const MAX_REFLECTIONS = 12;
  const AUDIO_REF_M = 30;       // 聲音播放時的參考距離（決定回聲相對拍手的音量）

  let clapTime = 0;             // 最近一次拍手的模擬時間
  let apiRef = null;
  let soundOn = false;
  let audio = null;             // { ctx, buffer, voices: [] }

  const speedOf = T => 331 + .6 * T;
  function readState(api) {
    const d1 = api.number('echo-d1'), d2 = api.number('echo-d2'), T = api.number('echo-temp');
    const rightWall = api.$('echo-right-wall').checked;
    const r = api.number('echo-refl');
    const v = speedOf(T);
    const L = d1 + d2;
    const Tw = Math.max(.6, rightWall ? 2.15 * (2 * L / v) : 2 * (2 * d1 / v) + .3);   // 時間軸長度
    return { d1, d2, T, v, r, L, rightWall, Tw };
  }

  // 所有回到人耳的反射：起始方向（左／右）× 反射次數 k。重合的路徑（例如左→右與右→左）合併，振幅相加。
  function echoEvents(s) {
    const raw = [];
    for (const start of s.rightWall ? ['L', 'R'] : ['L']) {
      for (let k = 1; k <= (s.rightWall ? MAX_REFLECTIONS : 1); k += 1) {
        const first = start === 'L' ? s.d1 : s.d2;
        const path = k % 2 ? (k - 1) * s.L + 2 * first : k * s.L;
        const t = path / s.v;
        if (t > s.Tw + 1e-9) break;
        let seq = '';
        for (let j = 0; j < k; j += 1) seq += (j % 2 === 0) === (start === 'L') ? '左' : '右';
        raw.push({ t, path, k, seq, amp: Math.pow(s.r, k) / path });
      }
    }
    raw.sort((a, b) => a.t - b.t);
    const merged = [];
    for (const e of raw) {
      const last = merged[merged.length - 1];
      if (last && Math.abs(last.t - e.t) < 1e-6) { last.amp += e.amp; last.labels.push(e.seq); last.count += 1; }
      else merged.push({ ...e, labels: [e.seq], count: 1 });
    }
    return merged;
  }

  // 鏡像聲源位置（以左山壁為 x = 0，人在 x = d1）。對左壁鏡射 x → −x，對右壁鏡射 x → 2L − x。
  function imageSources(s) {
    const list = [{ x: s.d1, k: 0 }];
    for (const start of s.rightWall ? ['L', 'R'] : ['L']) {
      let x = s.d1;
      for (let k = 1; k <= (s.rightWall ? MAX_REFLECTIONS : 1); k += 1) {
        const wallLeft = (k % 2 === 1) === (start === 'L');
        x = wallLeft ? -x : 2 * s.L - x;
        if (Math.pow(s.r, k) < .04) break;
        list.push({ x, k });
      }
    }
    return list;
  }

  // ---------- Web Audio：只在使用者按下按鈕後才建立 ----------
  function ensureAudio() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audio) {
      const ctx = new AC();
      const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .25), ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate / .018);
      audio = { ctx, buffer, voices: [] };
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio;
  }
  function playBurst(at, gain, cutoff) {
    const { ctx, buffer } = audio;
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = cutoff;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(ctx.destination);
    src.start(at);
    src.onended = () => { g.disconnect(); audio.voices = audio.voices.filter(v => v.src !== src); };
    audio.voices.push({ src, g });
  }
  function scheduleClapSound(s) {
    if (!soundOn || !ensureAudio()) return;
    const t0 = audio.ctx.currentTime + .02;
    playBurst(t0, .9, 9000);
    for (const e of echoEvents(s)) {
      // 振幅：每次反射乘 r，並隨距離 1/路徑長 減弱（球面擴散）；空氣吸收使遠處回聲較悶（低通濾波）
      const gain = Math.min(.9, e.amp * AUDIO_REF_M * .9);
      if (gain < .004) continue;
      playBurst(t0 + e.t, gain, 1800 + 9000 * Math.exp(-e.path / 500));
    }
  }
  function stopSound() {
    if (audio) {
      for (const voice of audio.voices) { try { voice.src.stop(); } catch { /* 已停止 */ } voice.g.disconnect(); }
      audio.voices = [];
    }
    soundOn = false;
    if (apiRef) apiRef.$('echo-sound').textContent = '播放聲音（拍手＋回聲）';
  }
  function panelActive() { return apiRef && apiRef.$('panel-echo').classList.contains('active'); }
  function clap(api) { clapTime = api.time; scheduleClapSound(readState(api)); api.redraw(); }

  // ---------- 繪圖 ----------
  function text(ctx, str, x, y, color, size = 13, align = 'left', weight = '') {
    ctx.save(); ctx.fillStyle = color; ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y); ctx.restore();
  }
  function tag(ctx, x, y, str, align = 'left', color = '#475569') {
    ctx.save(); ctx.font = font(13, 'bold');
    const width = ctx.measureText(str).width + 16;
    const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, y - 12, width, 24, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, left + width / 2, y + 1);
    ctx.restore();
  }
  function cliff(ctx, faceX, top, groundY, side, w) {
    // side = −1：左側山壁（岩體在左），+1：右側
    const outer = side < 0 ? 0 : w;
    ctx.save();
    const grad = ctx.createLinearGradient(faceX, 0, outer, 0);
    grad.addColorStop(0, '#8b8f99'); grad.addColorStop(1, '#a8acb4');
    ctx.fillStyle = grad; ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(outer, groundY);
    ctx.lineTo(faceX, groundY);
    const steps = 9;
    for (let i = 1; i <= steps; i += 1) {
      const yy = groundY - (groundY - top) * i / steps;
      ctx.lineTo(faceX + side * (i % 2 ? 3 : -2) * (i === steps ? 0 : 1) - side * 0, yy);
    }
    ctx.lineTo(faceX - side * 16, top - 6);
    ctx.lineTo(outer, top - 18);
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(faceX, groundY); ctx.lineTo(faceX, top); ctx.stroke();
    ctx.restore();
  }
  function person(ctx, x, groundY, clapping, color = '#1f2933') {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    const hip = groundY - 18, neck = groundY - 38;
    ctx.beginPath(); ctx.moveTo(x - 7, groundY); ctx.lineTo(x, hip); ctx.lineTo(x + 7, groundY);
    ctx.moveTo(x, hip); ctx.lineTo(x, neck);
    const hand = clapping ? 2 : 9;
    ctx.moveTo(x, neck + 4); ctx.lineTo(x - hand, neck - 6); ctx.moveTo(x, neck + 4); ctx.lineTo(x + hand, neck - 6);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x, neck - 8, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return { x, y: neck - 6 };
  }
  function dimension(ctx, x1, x2, y, label, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y);
    ctx.moveTo(x1, y - 5); ctx.lineTo(x1, y + 5); ctx.moveTo(x2, y - 5); ctx.lineTo(x2, y + 5); ctx.stroke();
    ctx.restore();
    ctx.save(); ctx.font = font(13, 'bold');
    const tw = ctx.measureText(label).width + 10;
    const below = Math.abs(x2 - x1) < tw + 10;     // 太短放不下：標籤移到尺寸線下方
    const ly = below ? y + 15 : y;
    const lx = below ? Math.max(tw / 2 + 2, (x1 + x2) / 2) : (x1 + x2) / 2;
    if (!below) { ctx.fillStyle = '#ffffff'; ctx.fillRect(lx - tw / 2, ly - 9, tw, 18); }
    ctx.restore();
    text(ctx, label, lx, ly, color, 13, 'center', 'bold');
  }

  function drawScene(ctx, api, s, events, tc, w, sceneH, compact) {
    const blue = api.css('--blue'), orange = api.css('--orange');
    const mX = compact ? 30 : 74;
    const top = 30, groundY = sceneH - 50;
    const xL = mX, xR = w - mX;
    const scale = (xR - xL) / s.L;              // px / m
    const X = m => xL + m * scale;
    const xP = X(s.d1);
    const srcY = groundY - 40;
    // 天空與地面
    ctx.save();
    const sky = ctx.createLinearGradient(0, 0, 0, groundY);
    sky.addColorStop(0, '#e8f1fb'); sky.addColorStop(1, '#f8fafc');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, groundY);
    ctx.fillStyle = '#d9e4cf'; ctx.fillRect(0, groundY, w, sceneH - groundY);
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(0, groundY + .5); ctx.lineTo(w, groundY + .5); ctx.stroke();
    ctx.restore();
    // 波前（鏡像聲源的圓，裁切在山谷內）
    if (api.$('echo-show-waves').checked && tc >= 0) {
      ctx.save();
      ctx.beginPath(); ctx.rect(xL, 0, (s.rightWall ? xR : w) - xL, groundY); ctx.clip();
      const radius = s.v * tc * scale;
      for (const img of imageSources(s)) {
        const strength = Math.pow(s.r, img.k);
        const cx = X(img.x);
        ctx.strokeStyle = img.k === 0 ? blue : orange;
        ctx.globalAlpha = .12 * strength; ctx.lineWidth = 12;
        ctx.beginPath(); ctx.arc(cx, srcY, Math.max(0, radius - 4), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = .25 + .75 * strength; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(cx, srcY, radius, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    }
    // 山壁
    cliff(ctx, xL, top, groundY, -1, w);
    if (s.rightWall) cliff(ctx, xR, top + 12, groundY, 1, w);
    else {
      ctx.save(); ctx.fillStyle = '#c9d6bd';
      ctx.beginPath(); ctx.moveTo(xR - 40, groundY); ctx.quadraticCurveTo(xR + 20, groundY - 30, w, groundY - 22); ctx.lineTo(w, groundY); ctx.closePath(); ctx.fill(); ctx.restore();
      text(ctx, '開闊地（沒有山壁）', w - 10, groundY - 44, '#64748b', 12, 'right', 'bold');
    }
    // 人
    const clapping = tc >= 0 && tc < .12;
    const ear = person(ctx, xP, groundY, clapping);
    if (clapping) tag(ctx, xP, ear.y - 34, '啪！', 'center', blue);
    const heard = events.find(e => tc >= e.t && tc - e.t < .14);
    if (heard) {
      ctx.save(); ctx.strokeStyle = orange; ctx.lineWidth = 2;
      for (const rr of [10, 17]) { ctx.beginPath(); ctx.arc(ear.x, ear.y, rr, -Math.PI / 3, Math.PI / 3); ctx.stroke(); }
      ctx.restore();
      tag(ctx, xP, ear.y - 34, `聽到回聲（${heard.labels.join('＋')}）`, 'center', orange);
    }
    // 尺寸
    dimension(ctx, xL, xP, groundY + 20, `d₁ = ${s.d1} m`, '#334155');
    dimension(ctx, xP, xR, groundY + 20, s.rightWall ? `d₂ = ${s.d2} m` : `${s.d2} m（無山壁）`, '#334155');
    text(ctx, '左山壁', xL + 6, groundY - 12, '#334155', 13, 'left', 'bold');
    if (s.rightWall) text(ctx, '右山壁', xR - 6, groundY - 12, '#334155', 13, 'right', 'bold');
    // 資訊
    const leftInfo = compact ? xL + 8 : xL + 70;
    tag(ctx, leftInfo, top + 26, `拍手後 t = ${Math.max(0, tc).toFixed(2)} s`, 'left', '#1f2933');
    if (!compact) tag(ctx, leftInfo, top + 56, `v = ${s.v.toFixed(1)} m/s（${s.T} °C）`, 'left', '#1f2933');
    if (!api.running) tag(ctx, w / 2, top + 4, '目前暫停：按上方「播放」聲波才會前進', 'center', '#be123c');
    text(ctx, compact ? '人物未依比例；忽略地面反射' : '藍：拍手直達聲　橘：山壁反射聲（顏色越淡，反射次數越多）　人物未依比例；忽略地面反射',
      w - (compact ? 8 : 12), sceneH - 10, '#64748b', 11, 'right');
  }

  function drawTimeline(ctx, api, s, events, tc, x, y, w, h, compact) {
    const blue = api.css('--blue'), orange = api.css('--orange');
    ctx.save(); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 8); ctx.fill(); ctx.stroke(); ctx.restore();
    text(ctx, '人耳（麥克風）收到的聲音', x + 12, y + 15, '#1f2933', 13, 'left', 'bold');
    if (!compact) text(ctx, '振幅以最強的回聲為 1（含反射損失與距離衰減）；脈衝寬度為示意', x + w - 12, y + 15, '#64748b', 11, 'right');
    const box = { x: x + 40, y: y + 62, w: w - 60, h: h - 100 };
    const T = t => box.x + t / s.Tw * box.w;
    const mid = box.y + box.h * .62;
    const amp = box.h * .5;
    // 時間刻度
    const stepRaw = s.Tw / (compact ? 5 : 10);
    const step = [.05, .1, .2, .25, .5, 1, 2, 5].find(v => v >= stepRaw) || 5;
    ctx.save(); ctx.strokeStyle = '#e2e8f0';
    for (let t = 0; t <= s.Tw + 1e-9; t += step) { ctx.beginPath(); ctx.moveTo(T(t) + .5, box.y - 4); ctx.lineTo(T(t) + .5, box.y + box.h); ctx.stroke(); }
    ctx.strokeStyle = '#475569'; ctx.beginPath(); ctx.moveTo(box.x, mid + .5); ctx.lineTo(box.x + box.w, mid + .5); ctx.stroke();
    ctx.restore();
    for (let t = 0; t <= s.Tw + 1e-9; t += step) text(ctx, step < .1 ? t.toFixed(2) : step < 1 ? t.toFixed(1) : t.toFixed(0), T(t), box.y + box.h + 12, '#475569', 12, 'center');
    text(ctx, 't（s）', box.x + box.w, box.y + box.h + 27, '#475569', 12, 'right');
    // 0.1 s 分辨門檻（拍手後）
    ctx.save(); ctx.fillStyle = 'rgba(190,18,60,.08)'; ctx.fillRect(T(0), box.y - 4, T(HEAR_GAP) - T(0), box.h + 4); ctx.restore();
    if (T(HEAR_GAP) - T(0) > 26 && !(events[0]?.t < HEAR_GAP)) text(ctx, '0.1 s', (T(0) + T(HEAR_GAP)) / 2, box.y + box.h - 8, '#be123c', 11, 'center');
    // 波形：每個像素欄加總各脈衝
    const maxAmp = Math.max(...events.map(e => e.amp), 1e-9);
    const pulses = [{ t: 0, a: 1.3, direct: true }, ...events.map(e => ({ t: e.t, a: e.amp / maxAmp }))];
    const shape = dx => dx < 0 || dx > 34 ? 0 : Math.sin(dx * .75) * Math.exp(-dx / 7);
    const cursorX = T(Math.min(tc, s.Tw));
    const drawTrace = (from, to, styleFn) => {
      ctx.save(); ctx.beginPath(); ctx.rect(from, box.y - 6, to - from, box.h + 12); ctx.clip();
      for (const p of pulses) {
        const px = T(p.t);
        if (px + 36 < from || px > to) continue;
        ctx.strokeStyle = styleFn(p); ctx.lineWidth = p.direct ? 1.8 : 2;
        ctx.beginPath();
        for (let dx = 0; dx <= 36; dx += 1) {
          const yy = mid - Math.max(-1.15, Math.min(1.15, p.a * shape(dx))) * amp;
          if (!dx) ctx.moveTo(px + dx, yy); else ctx.lineTo(px + dx, yy);
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    drawTrace(cursorX, box.x + box.w + 40, () => 'rgba(148,163,184,.55)');               // 尚未收到（預測）
    drawTrace(box.x - 2, cursorX, p => p.direct ? blue : orange);                     // 已收到
    // 標籤（兩排交錯避免重疊）
    const rowsLast = [-Infinity, -Infinity];
    text(ctx, '拍手', T(0) + 4, box.y - 22, blue, 12, 'left', 'bold');
    rowsLast[0] = T(0) + 30;
    events.forEach((e, index) => {
      const ex = T(e.t);
      const label = `${e.labels.join('＋')}${index < 3 ? ` ${e.t.toFixed(2)} s` : ''}`;
      ctx.save(); ctx.font = font(12); const tw = ctx.measureText(label).width; ctx.restore();
      const row = rowsLast[0] <= ex - 4 ? 0 : rowsLast[1] <= ex - 4 ? 1 : -1;
      ctx.save(); ctx.strokeStyle = 'rgba(234,88,12,.35)'; ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(ex + .5, box.y - (row === 1 ? 8 : 16)); ctx.lineTo(ex + .5, mid); ctx.stroke(); ctx.restore();
      if (row < 0 || ex + tw > x + w - 6) return;
      text(ctx, label, ex + 2, box.y - (row ? 6 : 22), e.t <= tc ? orange : '#94a3b8', 12, 'left', index < 2 ? 'bold' : '');
      rowsLast[row] = ex + tw + 8;
    });
    // 兩個相鄰聲音太接近（< 0.1 s）：分不開
    const times = [0, ...events.map(e => e.t)];
    for (let i = 1; i < times.length; i += 1) {
      if (times[i] - times[i - 1] < HEAR_GAP) {
        const a = T(times[i - 1]), b = T(times[i]);
        ctx.save(); ctx.strokeStyle = '#be123c'; ctx.lineWidth = 1.5;
        const by = mid + amp * .6;
        ctx.beginPath(); ctx.moveTo(a, by - 6); ctx.lineTo(a, by); ctx.lineTo(b, by); ctx.lineTo(b, by - 6); ctx.stroke(); ctx.restore();
        { const lab = '< 0.1 s 聽不出分開', roomy = b + 118 < x + w - 4; text(ctx, lab, roomy ? b + 4 : a - 4, by, '#be123c', 11, roomy ? 'left' : 'right'); }
      }
    }
    // 時間游標
    ctx.save(); ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cursorX, box.y - 30); ctx.lineTo(cursorX, box.y + box.h); ctx.stroke(); ctx.restore();
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>山谷回聲</h2><p class="module-copy">在兩面山壁之間拍手，聲波向兩側傳播並在山壁間來回反射。聲速 <span data-latex="v=331+0.6T\ (\text{m/s})"></span>，回聲來回走了兩倍距離：<span data-latex="t=\dfrac{2d}{v}"></span>，所以由回聲時間可推算 <span data-latex="d=\dfrac{vt}{2}"></span>。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>拍手直達聲</span><span class="orange"><i class="dot"></i>山壁反射聲（回聲）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="echo-b-speed">聲速</div>
  <div class="badge" id="echo-b-first">第一次回聲</div>
  <div class="badge" id="echo-b-second">第二次回聲</div>
  <div class="badge" id="echo-b-dist">由回聲推算距離</div>
</div>
<div class="presets" style="margin:0 0 12px">
  <button type="button" class="preset active" id="echo-clap">拍手</button>
  <button type="button" class="preset" id="echo-sound">播放聲音（拍手＋回聲）</button>
</div>
<div class="plot-wrap"><canvas id="echo-canvas" role="img" aria-label="人站在兩面山壁之間拍手，聲波波前向兩側擴散並來回反射；下方時間軸標出每一次回聲抵達人耳的時間與麥克風波形。"></canvas></div>
<div class="controls">
  <div class="control"><label for="echo-d1">到左山壁距離 d₁：<span id="echo-d1-out">85 m</span></label>
    <input id="echo-d1" type="range" min="10" max="400" step="5" value="85"></div>
  <div class="control"><label for="echo-d2">到右山壁距離 d₂：<span id="echo-d2-out">170 m</span></label>
    <input id="echo-d2" type="range" min="10" max="400" step="5" value="170"></div>
  <div class="control"><label for="echo-temp">氣溫 T：<span id="echo-temp-out">20 °C</span></label>
    <input id="echo-temp" type="range" min="-10" max="40" step="1" value="20"></div>
  <div class="control"><label for="echo-refl">山壁反射率（振幅）：<span id="echo-refl-out">0.70</span></label>
    <input id="echo-refl" type="range" min="0.3" max="0.95" step="0.05" value="0.7"></div>
  <div class="control"><label for="echo-speed">播放速度：<span id="echo-speed-out">0.50x</span></label>
    <input id="echo-speed" type="range" min="0.1" max="2" step="0.05" value="0.5"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="echo-p-sym">對稱山谷（回聲重疊）</button>
  <button type="button" class="preset" id="echo-p-asym">不對稱</button>
  <button type="button" class="preset" id="echo-p-one">只有一面山壁</button>
  <button type="button" class="preset" id="echo-p-summer">夏天 32 °C</button>
  <button type="button" class="preset" id="echo-p-winter">冬天 5 °C</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="echo-auto" checked>自動重複拍手</label>
  <label class="check"><input type="checkbox" id="echo-right-wall" checked>右側有山壁</label>
  <label class="check"><input type="checkbox" id="echo-show-waves" checked>顯示波前</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看「不對稱」：近的左山壁先回聲（t₁ = 2d₁/v），遠的右山壁後回聲，接著還有在兩壁間來回的回聲，越來越弱。請學生用 t₁ 反推 d = vt/2。再按「對稱山谷」，左右回聲同時到達、疊成一聲較響的回聲。</p>
  <p><strong>強調：</strong>人耳約要相隔 0.1 s 才分得出兩個聲音，所以山壁至少要 vt/2 ≈ 343 × 0.1 / 2 ≈ 17 m 遠才聽得到獨立的回聲；更近時只會讓聲音拖長（殘響）。氣溫越高聲速越快，回聲來得越早。按「播放聲音」時以真實時間播放（播放速度固定 1x）。</p>
</section>
<style>#echo-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#echo-canvas{height:620px;min-height:580px}}</style>`,

    init(api) {
      apiRef = api;
      const set = (id, value) => { api.$(id).value = String(value); };
      api.$('echo-clap').addEventListener('click', () => clap(api));
      api.$('echo-sound').addEventListener('click', () => {
        if (soundOn) { stopSound(); return; }
        if (!ensureAudio()) { api.$('echo-sound').textContent = '此瀏覽器不支援聲音播放'; return; }
        soundOn = true;
        api.$('echo-sound').textContent = '停止聲音';
        clap(api);
      });
      const preset = (d1, d2, wall) => { set('echo-d1', d1); set('echo-d2', d2); api.$('echo-right-wall').checked = wall; clap(api); };
      api.$('echo-p-sym').addEventListener('click', () => preset(150, 150, true));
      api.$('echo-p-asym').addEventListener('click', () => preset(85, 170, true));
      api.$('echo-p-one').addEventListener('click', () => preset(170, 200, false));
      api.$('echo-p-summer').addEventListener('click', () => { set('echo-temp', 32); clap(api); });
      api.$('echo-p-winter').addEventListener('click', () => { set('echo-temp', 5); clap(api); });
      // 離開本實驗、切到背景或暫停時停止聲音
      const check = () => setTimeout(() => { if (soundOn && (!panelActive() || document.hidden)) stopSound(); }, 0);
      window.addEventListener('hashchange', check);
      document.addEventListener('visibilitychange', check);
      document.addEventListener('click', check, true);
      document.addEventListener('change', check, true);
    },

    reset() { clapTime = 0; if (soundOn && audio) { for (const v of audio.voices) { try { v.src.stop(); } catch { /* 已停止 */ } } audio.voices = []; } },

    playback(api) { return soundOn ? 1 : api.number('echo-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('echo-canvas'));
      api.clearCanvas(ctx, w, h);
      const s = readState(api);
      const compact = w < 680;
      if (api.time < clapTime) clapTime = 0;
      if (soundOn && !api.running) stopSound();
      let tc = api.time - clapTime;
      if (api.$('echo-auto').checked && tc > s.Tw + .4) { clapTime = api.time; tc = 0; scheduleClapSound(s); }
      const events = echoEvents(s);

      const sceneH = compact ? 300 : Math.round(h * .56);
      drawScene(ctx, api, s, events, tc, w, sceneH, compact);
      drawTimeline(ctx, api, s, events, tc, 0, sceneH + 10, w, h - sceneH - 10, compact);

      // ---- 徽章 ----
      const near = Math.min(s.d1, s.rightWall ? s.d2 : Infinity), far = s.rightWall ? Math.max(s.d1, s.d2) : null;
      const nearSide = !s.rightWall || s.d1 <= s.d2 ? '左' : '右';
      const t1 = 2 * near / s.v;
      api.$('echo-b-speed').innerHTML = `v = 331 + 0.6×${s.T} = ${s.v.toFixed(1)} m/s<small>氣溫 ${s.T} °C；溫度每升 1 °C，聲速約快 0.6 m/s</small>`;
      const first = api.$('echo-b-first');
      first.classList.toggle('warning', t1 < HEAR_GAP);
      const source = s.rightWall && s.d1 === s.d2 ? `左右山壁一樣遠（d = ${near} m）` : `來自較近的${nearSide}山壁（d = ${near} m）`;
      first.innerHTML = `t₁ = 2d/v = ${t1.toFixed(3)} s<small>${t1 < HEAR_GAP ? `< 0.1 s：與拍手聲混在一起，聽不出回聲（山壁需 > ${(s.v * HEAR_GAP / 2).toFixed(0)} m）` : source}</small>`;
      const second = api.$('echo-b-second');
      if (!s.rightWall) {
        second.classList.remove('warning');
        second.innerHTML = '沒有第二次回聲<small>只有一面山壁：聲音反射一次就離開山谷</small>';
      } else {
        const t2 = 2 * far / s.v, gap = t2 - t1;
        second.classList.toggle('warning', gap > 1e-6 && gap < HEAR_GAP);
        second.innerHTML = `t₂ = 2d/v = ${t2.toFixed(3)} s<small>${gap < 1e-6 ? '左右山壁回聲同時到達：疊加成一聲較響的回聲' : gap < HEAR_GAP ? `與 t₁ 只差 ${gap.toFixed(3)} s < 0.1 s：聽起來像同一聲` : `來自較遠的山壁；比 t₁ 晚 ${gap.toFixed(2)} s，可分辨`}；之後 ${(2 * s.L / s.v).toFixed(2)} s 還有兩壁間來回的回聲</small>`;
      }
      api.$('echo-b-dist').innerHTML = `d = vt₁/2 = ${s.v.toFixed(1)}×${t1.toFixed(3)}/2 = ${(s.v * t1 / 2).toFixed(0)} m<small>聲音來回各走一次，所以要除以 2</small>`;
      api.setText('echo-d1-out', `${s.d1} m`);
      api.setText('echo-d2-out', `${s.d2} m${s.rightWall ? '' : '（無山壁）'}`);
      api.setText('echo-temp-out', `${s.T} °C`);
      api.setText('echo-refl-out', s.r.toFixed(2));
      api.setText('echo-speed-out', soundOn ? '1.00x（播放聲音時固定）' : `${api.number('echo-speed').toFixed(2)}x`);
    }
  };
})();
