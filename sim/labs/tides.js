// 潮汐：月球（與太陽）對地球近側、地心、遠側的引力不同，扣掉地心的引力（整個地球共同的加速度）後
// 剩下的「潮汐力」把海水拉向近側與遠側，形成兩個隆起。地球自轉 → 一個地點約每 12 h 25 min 一次滿潮。
// 模型：平衡潮理論，月球、太陽都在赤道面上（忽略赤緯造成的日潮不等），地球表面全是海。
//   海面高度 η(θ) = h☾ P₂(cos(θ − α)) + h☉ P₂(cos θ)，P₂(x) = (3x² − 1)/2，
//   h = (M/M⊕)(R/d)³ R：月球 h☾ ≈ 0.36 m、太陽 h☉ ≈ 0.16 m（比值 0.46）。θ 由太陽方向逆時針量，α = 月球距角。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'tides';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = 2 * Math.PI, DEG = Math.PI / 180;
  const SYNODIC = 29.530589;                  // 朔望月（天）
  const HOURS_PER_SEC = 2.5;                  // 播放速度 1x：每秒 2.5 小時（一個太陰日約 10 秒）
  const R_E = 6.371e6, D_M = 3.844e8, D_S = 1.496e11;
  const MU_M = 0.012300, MU_S = 332946;       // 月球、太陽質量 / 地球質量
  const H_M = MU_M * Math.pow(R_E / D_M, 3) * R_E;   // ≈ 0.358 m
  const H_S = MU_S * Math.pow(R_E / D_S, 3) * R_E;   // ≈ 0.164 m
  const RATIO = H_S / H_M;                            // ≈ 0.46
  const NEAR = Math.pow(D_M / (D_M - R_E), 2), FAR = Math.pow(D_M / (D_M + R_E), 2);
  const TIDAL_G = 2 * MU_M * Math.pow(R_E / D_M, 3);  // 近側潮汐加速度 / g
  const LUNAR_DAY = 24 * SYNODIC / (SYNODIC - 1);     // 太陰日 ≈ 24.84 h
  const COL = { force: '#be123c', ocean: '#2563eb', oceanFill: '#bfdbfe', sun: '#ca8a04', observer: '#7c3aed', solar: '#ea580c' };
  const PRESETS = {
    'tides-moon': { sun: false, age: 3, hour: 9 },
    'tides-spring': { sun: true, age: 0, hour: 9 },
    'tides-neap': { sun: true, age: SYNODIC / 4, hour: 9 },
    'tides-day': { sun: true, age: 4, hour: null }        // hour = 月球中天（觀察點正對月球）
  };
  const DEFAULT = PRESETS['tides-moon'];
  const state = { age: DEFAULT.age, hour: DEFAULT.hour, last: null, preset: 'tides-moon' };

  const mod = (v, p) => ((v % p) + p) % p;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const P2 = x => (3 * x * x - 1) / 2;
  const elong = age => 360 * age / SYNODIC;                // 月球距角（度）
  // 赤道上方位角 θ（度，由太陽方向逆時針）處的平衡潮海面高度（m）
  function eta(theta, E, sunOn) {
    return H_M * P2(Math.cos((theta - E) * DEG)) + (sunOn ? H_S * P2(Math.cos(theta * DEG)) : 0);
  }
  // 觀察點在 τ 小時後的海面高度（月球同時東移）
  function etaObserver(age, hour, tau, sunOn) {
    return eta((hour + tau - 12) * 15, elong(age + tau / 24), sunOn);
  }
  function fmtClock(h) {
    h = mod(h, 24);
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh = (hh + 1) % 24; mm = 0; }
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }
  function hmText(hours) {
    let H = Math.floor(hours), M = Math.round((hours - H) * 60);
    if (M === 60) { H++; M = 0; }
    return `${H} h ${String(M).padStart(2, '0')} min`;
  }
  function haloText(ctx, text, x, y, color, font) {
    ctx.save();
    ctx.font = font; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.strokeText(text, x, y);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.restore();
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
  function syncInputs(api) {
    api.$('tides-age').value = String(state.age);
    api.$('tides-hour').value = String(state.hour);
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>潮汐：兩個隆起與大潮、小潮</h2>
  <p class="module-copy">月球對地球近側的引力比地心大、對遠側比地心小；扣掉整個地球共同的加速度後，剩下的潮汐力把海水往近側和遠側拉，形成兩個隆起。地球自轉帶著一個地點輪流經過兩個隆起，所以大約每 12 小時 25 分鐘就有一次滿潮。加入太陽：日、月成一直線時是大潮，相差 90° 時是小潮。</p></div>
  <div class="legend"><span class="red"><i class="dot"></i>潮汐力</span><span class="blue"><i class="dot"></i>海面高度</span><span class="orange"><i class="dot"></i>太陽潮</span><span class="purple"><i class="dot"></i>觀察點</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="tides-b1">月球引力<small>…</small></div>
  <div class="badge" id="tides-b2">太陽潮／月球潮<small>…</small></div>
  <div class="badge" id="tides-b3">大潮／小潮<small>…</small></div>
  <div class="badge" id="tides-b4">滿潮間隔<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="tides-canvas" role="img" aria-label="俯視北極的地球、海水的兩個潮汐隆起與潮汐力向量，月球對近側、地心、遠側的引力比較，以及觀察點兩天內的海面高度圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="tides-age">月齡：<span id="tides-age-out">3.0 天</span></label>
    <input id="tides-age" type="range" min="0" max="29.53" step="0.05" value="3"></div>
  <div class="control"><label for="tides-hour">觀察點當地時刻：<span id="tides-hour-out">09:00</span></label>
    <input id="tides-hour" type="range" min="0" max="24" step="0.25" value="9"></div>
  <div class="control"><label for="tides-speed">播放速度：<span id="tides-speed-out">1.00x</span></label>
    <input id="tides-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="tides-moon">只有月球</button>
  <button type="button" class="preset" id="tides-spring">大潮（新月）</button>
  <button type="button" class="preset" id="tides-neap">小潮（上弦月）</button>
  <button type="button" class="preset" id="tides-day">一天內的漲退</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="tides-sun">加入太陽的潮汐力</label>
  <label class="check"><input type="checkbox" id="tides-arrows" checked>顯示潮汐力向量</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看右上圖：月球對近側、地心、遠側的引力只差約 3%，但整個地球是跟著地心一起被拉（一起「掉向」月球），所以真正把海水拉開的是「差值」：近側多拉一點（朝月球）、遠側少拉一點（相對地心是往外），兩側都隆起。按「一天內的漲退」並播放：觀察點跟著地球自轉，一天經過兩個隆起，兩次滿潮相隔約 12 小時 25 分鐘；因為月球每天東移約 12°，地球要轉 24 小時 50 分鐘才再次對準月球，所以每天滿潮時間約晚 50 分鐘。</p>
  <p><strong>強調：</strong>太陽的引力比月球大約 180 倍，但潮汐力和距離的三次方成反比，太陽潮只有月球潮的 46%。新月、滿月時兩組隆起疊在一起 → 大潮；上弦、下弦時互相抵銷一部分 → 小潮（平衡潮潮差比約 2.7 : 1）。真實海岸的潮差受海盆形狀、共振影響很大（台灣西岸中部潮差可達 4 公尺以上，東岸約 1 公尺多），也常有半日潮與全日潮混合。</p>
  <p><strong>比例與簡化：</strong>海面隆起高度大幅誇大（平衡潮理論值只有約 0.5 m，地球半徑 6371 km）；月球距離未按比例（實際約 60 個地球半徑）；月球、太陽都放在赤道面上，地球表面當成全是海，所以兩次滿潮一樣高。播放速度 1x 時每秒 2.5 小時。</p>
</section>
<style>#tides-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#tides-canvas{height:1000px;min-height:960px}}</style>`,

    init(api) {
      api.$('tides-age').addEventListener('input', () => { state.age = api.number('tides-age'); });
      api.$('tides-hour').addEventListener('input', () => { state.hour = api.number('tides-hour'); });
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('tides-sun').checked = p.sun;
          state.age = p.age;
          state.hour = p.hour === null ? mod(12 + 24 * elong(p.age) / 360, 24) : p.hour;
          syncInputs(api);
          if (id === 'tides-day' && !api.running) api.$('global-play').click();
          api.redraw();
        });
      }
    },

    playback(api) { return api.number('tides-speed'); },

    reset(api) {
      state.age = DEFAULT.age; state.hour = DEFAULT.hour; state.last = 0;
      api.$('tides-sun').checked = DEFAULT.sun;
      syncInputs(api);
    },

    draw(api) {
      const t = api.time;
      if (state.last === null || t < state.last) state.last = t;
      const dt = Math.min(0.25, t - state.last);
      state.last = t;
      if (dt > 0) {
        const hours = dt * HOURS_PER_SEC;
        state.hour = mod(state.hour + hours, 24);
        state.age = mod(state.age + hours / 24, SYNODIC);
        syncInputs(api);
      }
      const { ctx, w, h } = api.resizeCanvas(api.$('tides-canvas'));
      api.clearCanvas(ctx, w, h);

      const sunOn = api.$('tides-sun').checked;
      const age = state.age, hour = state.hour;
      const E = elong(age);
      const amp = Math.sqrt(H_M * H_M + (sunOn ? H_S * H_S + 2 * H_M * H_S * Math.cos(2 * E * DEG) : 0));
      const range = 1.5 * amp;                                    // 平衡潮潮差（m）
      const d180 = Math.abs(mod(E + 90, 180) - 90);               // 與日地連線的夾角（0 ~ 90°）
      const s = { sunOn, age, hour, E, amp, range, d180, compact: w < 680 };

      api.setText('tides-age-out', `${age.toFixed(1)} 天，α = ${E.toFixed(0)}°`);
      api.setText('tides-hour-out', fmtClock(hour));
      api.setText('tides-speed-out', `${api.number('tides-speed').toFixed(2)}x`);
      for (const [id, p] of Object.entries(PRESETS)) {
        const ph = p.hour === null ? mod(12 + 24 * elong(p.age) / 360, 24) : p.hour;
        const on = p.sun === sunOn && Math.abs(age - p.age) < 0.03 && Math.abs(mod(hour - ph + 12, 24) - 12) < 0.01;
        api.$(id).classList.toggle('active', on);
        api.$(id).setAttribute('aria-pressed', String(on));
      }

      api.$('tides-b1').innerHTML = `月球引力：近側 ${NEAR.toFixed(3)}、遠側 ${FAR.toFixed(3)}（地心 = 1）<small>潮汐力 = 引力 − 地心引力 ${api.math('\\approx \\pm\\dfrac{2GM_{\\text{月}}R}{d^3}')} ≈ ${(TIDAL_G * 1e7).toFixed(1)}×10⁻⁷ g</small>`;
      api.$('tides-b2').innerHTML = `太陽潮 ÷ 月球潮 = ${RATIO.toFixed(2)}<small>${api.math('\\dfrac{M_\\text{日}}{M_\\text{月}}\\left(\\dfrac{d_\\text{月}}{d_\\text{日}}\\right)^3')}；太陽引力是月球的 ${((MU_S / MU_M) * Math.pow(D_M / D_S, 2)).toFixed(0)} 倍，但潮汐力 ∝ 1/d³</small>`;
      let kind;
      if (!sunOn) kind = '只有月球：隆起對準、背對月球';
      else if (d180 < 15) kind = '大潮：日、地、月幾乎成一直線';
      else if (d180 > 75) kind = '小潮：日、月方向相差約 90°';
      else kind = '介於大潮與小潮之間';
      api.$('tides-b3').innerHTML = `${kind}<small>平衡潮潮差 = 1.5${api.math('\\sqrt{h_\\text{月}^2+h_\\text{日}^2+2h_\\text{月}h_\\text{日}\\cos 2\\alpha}')} = ${range.toFixed(2)} m</small>`;
      api.$('tides-b4').innerHTML = `滿潮間隔 ≈ ${hmText(LUNAR_DAY / 2)}<small>太陰日 = 24 h × ${api.math('\\dfrac{29.53}{29.53-1}')} = ${hmText(LUNAR_DAY)}：一天約兩次滿潮、兩次乾潮</small>`;

      const pad = 12;
      let topBox, whyBox, graphBox;
      if (s.compact) {
        const cw = w - 2 * pad;
        topBox = { x: pad, y: pad, w: cw, h: 380 };
        whyBox = { x: pad, y: topBox.y + topBox.h + pad, w: cw, h: 340 };
        graphBox = { x: pad, y: whyBox.y + whyBox.h + pad, w: cw, h: h - (whyBox.y + whyBox.h + pad) - pad };
      } else {
        const lw = Math.round(w * 0.46);
        topBox = { x: pad, y: pad, w: lw, h: h - 2 * pad };
        const rx = 2 * pad + lw, rw = w - rx - pad, h1 = Math.round((h - 3 * pad) * 0.44);
        whyBox = { x: rx, y: pad, w: rw, h: h1 };
        graphBox = { x: rx, y: 2 * pad + h1, w: rw, h: h - h1 - 3 * pad };
      }
      drawTop(api, ctx, topBox, s);
      drawWhy(api, ctx, whyBox, s);
      drawGraph(api, ctx, graphBox, s);
    }
  };

  // ---------- 俯視北極：地球、海水隆起、潮汐力 ----------
  function drawTop(api, ctx, box, s) {
    const { compact, sunOn, E, hour } = s;
    panel(ctx, box, compact ? '俯視北極（隆起高度大幅誇大）' : '從北極上方俯視：海水的兩個隆起（高度大幅誇大）');
    const head = 30;
    const foot = compact ? 64 : 40;
    const m = Math.min(box.w, box.h - head - foot);
    const cx = box.x + box.w / 2 - (compact ? 0 : 6), cy = box.y + head + (box.h - head - foot) / 2 + 4;
    const R = m * (compact ? 0.21 : 0.23);                     // 固體地球
    const base = 0.15 * R, A = 0.16 * R;   // 海水平均厚度、h☾ 對應的畫面高度
    const rO = m * (compact ? 0.41 : 0.43);                   // 月球（未按比例）
    const P = (r, deg) => ({ x: cx + r * Math.cos(deg * DEG), y: cy - r * Math.sin(deg * DEG) });
    const seaR = th => R + base + A * eta(th, E, sunOn) / H_M;

    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    // 太陽光
    if (sunOn) {
      for (let y = box.y + head + 22; y < box.y + box.h - 44; y += compact ? 34 : 44) {
        api.strokeSegment(ctx, { x: box.x + box.w - 6, y }, { x: box.x + 6, y }, COL.sun, 1.2, null, 0.22);
        ctx.fillStyle = COL.sun; ctx.globalAlpha = 0.45;
        const ax = box.x + box.w - 26;
        ctx.beginPath(); ctx.moveTo(ax - 7, y); ctx.lineTo(ax + 2, y - 4); ctx.lineTo(ax + 2, y + 4); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#a16207'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.fillText(compact ? '太陽在右方 →' : '太陽在右方很遠處 →', box.x + box.w - 12, box.y + (compact ? 30 : 10));
    }
    // 月球軌道與月球
    ctx.save(); ctx.strokeStyle = '#cbd5e1'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, rO, 0, TAU); ctx.stroke(); ctx.restore();
    const mp = P(rO, E);
    api.strokeSegment(ctx, P(rO * 0.98, E + 180), mp, '#94a3b8', 1, [3, 5]);   // 地月連線（隆起軸）
    if (sunOn) api.strokeSegment(ctx, P(seaR(180) + 18, 180), P(seaR(0) + 18, 0), COL.solar, 1, [2, 5], 0.6);

    // 海水
    const sea = new Path2D();
    for (let j = 0; j <= 240; j++) {
      const th = j * 1.5, p = P(seaR(th), th);
      if (j) sea.lineTo(p.x, p.y); else sea.moveTo(p.x, p.y);
    }
    sea.closePath();
    ctx.fillStyle = COL.oceanFill; ctx.fill(sea);
    ctx.strokeStyle = COL.ocean; ctx.lineWidth = 2; ctx.stroke(sea);
    // 無潮汐時的海面
    ctx.save(); ctx.strokeStyle = 'rgba(37,99,235,.55)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R + base, 0, TAU); ctx.stroke(); ctx.restore();
    // 固體地球
    ctx.fillStyle = '#d6d3d1'; ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.stroke();
    // 夜半球
    if (sunOn) {
      ctx.save();
      ctx.beginPath(); ctx.rect(box.x, box.y, cx - box.x, box.h); ctx.clip();
      ctx.fillStyle = 'rgba(15,23,42,.16)';
      ctx.fill(sea);
      ctx.restore();
    }
    ctx.fillStyle = '#57534e'; ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, TAU); ctx.fill();
    ctx.font = `700 13px ${FONT}`; ctx.fillStyle = '#57534e'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('北極', cx, cy + 5);
    // 自轉方向
    {
      const rr = R * 0.66;
      ctx.save(); ctx.strokeStyle = '#57534e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, rr, -200 * DEG, -140 * DEG); ctx.stroke(); ctx.restore();
      const a = 200 * DEG, p = { x: cx + rr * Math.cos(a), y: cy - rr * Math.sin(a) };
      api.drawArrow(ctx, p.x + 6 * Math.sin(a), p.y + 6 * Math.cos(a), p.x - 3 * Math.sin(a), p.y - 3 * Math.cos(a), '#57534e', 0.8);
    }

    // 潮汐力向量：a ∝ Σ h (3(û·r̂)û − r̂)，以 h☾ 為單位
    if (api.$('tides-arrows').checked) {
      const L = R * 0.2;
      const bodies = [{ h: 1, ang: E }];
      if (sunOn) bodies.push({ h: RATIO, ang: 0 });
      for (let j = 0; j < 16; j++) {
        const th = j * 22.5;
        const rx = Math.cos(th * DEG), ry = Math.sin(th * DEG);
        let ax = 0, ay = 0;
        for (const b of bodies) {
          const ux = Math.cos(b.ang * DEG), uy = Math.sin(b.ang * DEG), c = ux * rx + uy * ry;
          ax += b.h * (3 * c * ux - rx); ay += b.h * (3 * c * uy - ry);
        }
        const p0 = P(R + base * 0.5, th);
        const len = Math.hypot(ax, ay) * L;
        if (len < 3) continue;
        api.drawArrow(ctx, p0.x, p0.y, p0.x + ax * L, p0.y - ay * L, COL.force, 0.85);
      }
    }
    // 觀察點（赤道上）
    const thObs = (hour - 12) * 15;
    const op = P(seaR(thObs), thObs);
    api.strokeSegment(ctx, P(R, thObs), op, COL.observer, 2.5);
    ctx.fillStyle = COL.observer; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(op.x, op.y, 5.5, 0, TAU); ctx.fill(); ctx.stroke();

    // 月球
    ctx.save();
    ctx.translate(mp.x, mp.y);
    const rm = compact ? 10 : 13;
    ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(0, 0, rm, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.arc(0, 0, rm, -Math.PI / 2, Math.PI / 2); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(0, 0, rm, 0, TAU); ctx.stroke();
    ctx.restore();
    const ml = P(rO + (compact ? 22 : 28), E);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    haloText(ctx, '月球', ml.x, ml.y, '#1f2933', `700 13px ${FONT}`);

    // 標籤
    if (compact) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      haloText(ctx, `● 觀察點（赤道）當地 ${fmtClock(hour)}`, box.x + 12, box.y + box.h - 48, COL.observer, `700 13px ${FONT}`);
    } else {
      api.drawSceneLabel(ctx, box.x + 8, box.y + head + 4, `　 觀察點（赤道）當地 ${fmtClock(hour)}`);
      ctx.fillStyle = COL.observer; ctx.beginPath(); ctx.arc(box.x + 25, box.y + head + 18, 5, 0, TAU); ctx.fill();
    }
    const exag = (A / H_M) / (R / R_E);
    const exTxt = `海面隆起放大約 ${Math.round(exag / 1e5) * 10} 萬倍（實際約 0.5 m）`;
    ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText(exTxt, box.x + 12, box.y + box.h - 28);
    ctx.fillText(compact ? '月球距離未按比例（約 60 個地球半徑）' : '月球距離未按比例（約 60 個地球半徑）；虛線圓：沒有潮汐時的海面', box.x + 12, box.y + box.h - 9);
    ctx.restore();
  }

  // ---------- 為什麼有兩個隆起 ----------
  function drawWhy(api, ctx, box, s) {
    const { compact } = s;
    panel(ctx, box, '為什麼有兩個隆起：引力的「差」');
    const subs = compact
      ? [{ x: box.x, y: box.y + 28, w: box.w, h: (box.h - 28) / 2 }, { x: box.x, y: box.y + 28 + (box.h - 28) / 2, w: box.w, h: (box.h - 28) / 2 }]
      : [{ x: box.x, y: box.y + 28, w: box.w / 2, h: box.h - 28 }, { x: box.x + box.w / 2, y: box.y + 28, w: box.w / 2, h: box.h - 28 }];
    if (!compact) api.strokeSegment(ctx, { x: box.x + box.w / 2, y: box.y + 40 }, { x: box.x + box.w / 2, y: box.y + box.h - 12 }, '#e2e8f0', 1);
    else api.strokeSegment(ctx, { x: box.x + 12, y: subs[1].y }, { x: box.x + box.w - 12, y: subs[1].y }, '#e2e8f0', 1);

    subs.forEach((b, i) => {
      const r = Math.min(b.w * 0.16, b.h * 0.27);
      const cx = b.x + b.w * 0.40, cy = b.y + b.h * 0.56;
      ctx.save();
      // 小標題
      ctx.font = `700 13px ${FONT}`; ctx.fillStyle = i ? COL.force : '#475569'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.fillText(i ? '② 潮汐力 = 引力 − 地心的引力' : '① 月球引力（以地心為 1）', b.x + 12, b.y + 6);
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#64748b';
      ctx.fillText(i ? '（箭頭放大 30 倍）' : '三者只差約 3%', b.x + 12, b.y + 25);
      // 地球
      ctx.fillStyle = '#eff6ff'; ctx.strokeStyle = '#93c5fd'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
      api.strokeSegment(ctx, { x: cx - r, y: cy }, { x: cx + r, y: cy }, '#cbd5e1', 1, [3, 3]);
      // 月球方向
      ctx.font = `13px ${FONT}`; ctx.fillStyle = '#475569'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText('往月球 →', b.x + b.w - 10, cy - r - 8);
      const pts = [{ x: cx - r, f: FAR, name: '遠側' }, { x: cx, f: 1, name: '地心' }, { x: cx + r, f: NEAR, name: '近側' }];
      if (i === 0) {
        const L = Math.min(r * 1.05, b.w * 0.17);
        pts.forEach((p, k) => {
          const yy = cy + (k - 1) * 0;   // 三點都在地月連線上
          api.drawArrow(ctx, p.x, yy, p.x + L * p.f, yy, COL.force, 0.9);
          ctx.textAlign = 'center'; ctx.textBaseline = 'top';
          haloText(ctx, p.f.toFixed(3), p.x + L * p.f * 0.5, yy + (k === 1 ? 8 : 8) + (k % 2 ? 18 : 0), COL.force, `700 13px ${FONT}`);
          ctx.textBaseline = 'bottom';
          haloText(ctx, p.name, p.x, yy - 7 - (k % 2 ? 0 : 0), '#475569', `13px ${FONT}`);
        });
      } else {
        // 潮汐力：近側、遠側向外，上下兩側向內（大小一半）
        const K = 30 * r * 1.05 * 1.0;                 // 1 單位（以地心引力為 1）放大 30 倍後的長度基準
        const nearLen = (NEAR - 1) * K, farLen = (1 - FAR) * K;
        api.drawArrow(ctx, cx + r, cy, cx + r + nearLen, cy, COL.force, 1);
        api.drawArrow(ctx, cx - r, cy, cx - r - farLen, cy, COL.force, 1);
        const side = (NEAR - 1) * K / 2;
        api.drawArrow(ctx, cx, cy - r, cx, cy - r + side, COL.force, 0.9);
        api.drawArrow(ctx, cx, cy + r, cx, cy + r - side, COL.force, 0.9);
        ctx.fillStyle = '#1f2933'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill();
        ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.textBaseline = 'bottom';
        haloText(ctx, `+${(NEAR - 1).toFixed(3)}`, cx + r + nearLen - 8, cy - 7, COL.force, `700 13px ${FONT}`);
        haloText(ctx, `−${(1 - FAR).toFixed(3)}`, cx - r - farLen + 8, cy - 7, COL.force, `700 13px ${FONT}`);
        ctx.textBaseline = 'top';
        haloText(ctx, '0', cx + 10, cy + 6, '#1f2933', `700 13px ${FONT}`);
        // 被拉長的海水（示意）
        ctx.strokeStyle = COL.ocean; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.28, r * 0.9, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        ctx.textAlign = 'right'; ctx.textBaseline = 'top';
        haloText(ctx, '海水被拉成橢圓', b.x + b.w - 10, cy + r * 0.9 + 6, COL.ocean, `13px ${FONT}`);
      }
      ctx.restore();
    });
  }

  // ---------- 觀察點的海面高度（兩天）----------
  function drawGraph(api, ctx, box, s) {
    const { sunOn, age, hour, compact } = s;
    panel(ctx, box, '觀察點的海面高度（平衡潮理論值，未來兩天）');
    const left = box.x + 52, right = box.x + box.w - 14, top = box.y + (compact ? 76 : 58), bottom = box.y + box.h - 30;
    const T0 = -6, T1 = 42;
    const lo = -0.4, hi = 0.6;
    const X = tau => left + (tau - T0) / (T1 - T0) * (right - left), Y = v => bottom - (v - lo) / (hi - lo) * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (let v = -0.4; v <= 0.6 + 1e-9; v += 0.2) {
      api.strokeSegment(ctx, { x: left, y: Y(v) }, { x: right, y: Y(v) }, Math.abs(v) < 1e-9 ? '#94a3b8' : '#e2e8f0', 1);
      ctx.fillStyle = '#475569'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(`${v.toFixed(1)} m`, left - 5, Y(v));
    }
    for (let tau = 0; tau <= 36; tau += 6) {
      const x = X(tau);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#f1f5f9', 1);
      if (compact && tau % 12) continue;
      ctx.fillStyle = '#475569'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(tau === 0 ? '現在' : `+${tau} h`, x, bottom + 5);
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(left, top, right - left, bottom - top);
    // 曲線
    const N = 1440, pts = [];
    for (let j = 0; j <= N; j++) {
      const tau = T0 + (T1 - T0) * j / N;
      pts.push({ tau, v: etaObserver(age, hour, tau, sunOn) });
    }
    const line = (fn, color, width, dash) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, j) => { const y = Y(fn(p)); if (j) ctx.lineTo(X(p.tau), y); else ctx.moveTo(X(p.tau), y); });
      ctx.stroke(); ctx.restore();
    };
    if (sunOn) {
      line(p => H_M * P2(Math.cos(((hour + p.tau - 12) * 15 - elong(age + p.tau / 24)) * DEG)), '#64748b', 1.3, [6, 4]);
      line(p => H_S * P2(Math.cos((hour + p.tau - 12) * 15 * DEG)), COL.solar, 1.3, [2, 3]);
    }
    line(p => p.v, COL.ocean, 2.6, null);
    // 滿潮（極大值）
    const highs = [];
    for (let j = 1; j < N; j++) {
      const a = pts[j - 1].v, b = pts[j].v, c = pts[j + 1].v;
      if (b > a && b >= c) {
        const den = a - 2 * b + c, off = den ? 0.5 * (a - c) / den : 0;   // 拋物線內插求極大位置
        highs.push({ tau: pts[j].tau + off * (T1 - T0) / N, v: b });
      }
    }
    ctx.fillStyle = COL.ocean;
    for (const p of highs) { ctx.beginPath(); ctx.arc(X(p.tau), Y(p.v), 4, 0, TAU); ctx.fill(); }
    const future = highs.filter(p => p.tau >= 0);
    if (future.length >= 2) {
      const a = future[0], b = future[1];
      const yb = Math.min(Y(a.v), Y(b.v)) - 14;
      api.strokeSegment(ctx, { x: X(a.tau), y: yb }, { x: X(b.tau), y: yb }, '#1f2933', 1.2);
      api.strokeSegment(ctx, { x: X(a.tau), y: yb - 4 }, { x: X(a.tau), y: yb + 4 }, '#1f2933', 1.2);
      api.strokeSegment(ctx, { x: X(b.tau), y: yb - 4 }, { x: X(b.tau), y: yb + 4 }, '#1f2933', 1.2);
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      haloText(ctx, `相鄰滿潮 ${hmText(b.tau - a.tau)}`, (X(a.tau) + X(b.tau)) / 2, yb - 3, '#1f2933', `700 13px ${FONT}`);
    }
    // 現在
    const v0 = etaObserver(age, hour, 0, sunOn);
    api.strokeSegment(ctx, { x: X(0), y: top }, { x: X(0), y: bottom }, COL.observer, 1.4);
    ctx.fillStyle = COL.observer; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(X(0), Y(v0), 5.5, 0, TAU); ctx.fill(); ctx.stroke();
    // 圖例與狀態
    const dv = etaObserver(age, hour, 0.05, sunOn) - v0;
    const trend = Math.abs(dv) < 1e-5 ? (v0 > 0 ? '滿潮' : '乾潮') : dv > 0 ? '漲潮中' : '退潮中';
    ctx.font = `13px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    let lx = box.x + 12; const ly = box.y + 38;
    const legend = (color, dash, text) => {
      api.strokeSegment(ctx, { x: lx, y: ly }, { x: lx + 22, y: ly }, color, dash ? 1.5 : 2.6, dash);
      ctx.fillStyle = '#475569'; ctx.fillText(text, lx + 27, ly);
      lx += 27 + ctx.measureText(text).width + 14;
    };
    legend(COL.ocean, null, '海面');
    if (sunOn) { legend('#64748b', [6, 4], '月球潮'); legend(COL.solar, [2, 3], '太陽潮'); }
    ctx.textAlign = compact ? 'left' : 'right'; ctx.fillStyle = COL.observer; ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`現在 ${v0 >= 0 ? '+' : '−'}${Math.abs(v0).toFixed(2)} m，${trend}`, compact ? box.x + 12 : box.x + box.w - 12, compact ? ly + 20 : ly);
    ctx.restore();
  }

  window.SIM_PLUGINS[ID] = plugin;
})();
