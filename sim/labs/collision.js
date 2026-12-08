// 碰撞與動量守恆（一維）。
// 兩車在光滑水平軌道上正面碰撞，向右為正。只有 u₁ > u₂（車 1 追上或迎面撞上車 2）才會相撞。
// 碰撞時間極短，視為瞬間完成；系統外力為零，總動量守恆：m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂。
// 恢復係數 e = (v₂ − v₁)/(u₁ − u₂)（e = 1 彈性、0 < e < 1 非彈性、e = 0 完全非彈性：黏在一起）。
//   v₁ = [m₁u₁ + m₂u₂ − m₂e(u₁ − u₂)]/(m₁ + m₂)，v₂ = [m₁u₁ + m₂u₂ + m₁e(u₁ − u₂)]/(m₁ + m₂)
//   動能損失 ΔK = ½ μ (1 − e²)(u₁ − u₂)²，μ = m₁m₂/(m₁ + m₂)（約化質量）。
// 質心速度 v_cm = (m₁u₁ + m₂u₂)/(m₁ + m₂)，碰撞前後不變。
(() => {
  const ID = 'collision';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  // 車 1、車 2 用識別色（藍、紫）；速度箭頭用綠色；動能橘色；總量墨色
  const C = { c1: '#2563eb', c2: '#7c3aed', v: '#15803d', K: '#ea580c', K2: '#fdba74', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', loss: '#be123c' };
  const TC = 1.5;     // 碰撞發生的時刻（s）
  const TEND = 4.5;   // 每輪動畫長度
  const HOLD = 1.0;   // 結束後停留

  let state = { key: '', tStart: 0 };
  let lastApiTime = 0;

  function readParams(api) {
    const P = { m1: api.number('collision-m1'), m2: api.number('collision-m2'), u1: api.number('collision-u1'), u2: api.number('collision-u2'), e: api.number('collision-e') };
    const M = P.m1 + P.m2;
    P.M = M;
    P.hit = P.u1 > P.u2 + 1e-9;
    P.p = P.m1 * P.u1 + P.m2 * P.u2;
    P.vcm = P.p / M;
    const rel = P.u1 - P.u2;
    if (P.hit) {
      P.v1 = (P.p - P.m2 * P.e * rel) / M;
      P.v2 = (P.p + P.m1 * P.e * rel) / M;
    } else { P.v1 = P.u1; P.v2 = P.u2; }
    P.K0 = 0.5 * P.m1 * P.u1 * P.u1 + 0.5 * P.m2 * P.u2 * P.u2;
    P.K1 = 0.5 * P.m1 * P.v1 * P.v1 + 0.5 * P.m2 * P.v2 * P.v2;
    P.mu = P.m1 * P.m2 / M;
    P.key = [P.m1, P.m2, P.u1, P.u2, P.e].join('|');
    return P;
  }
  // 位置（m）：車 1 前緣 f1、車 2 後緣 b2。相撞時在 t = TC 於 x = 0 接觸。
  function positions(P, t) {
    if (!P.hit) return { f1: P.u1 * t, b2: 1 + P.u2 * t, v1: P.u1, v2: P.u2 };
    const d = t - TC;
    return d < 0 ? { f1: P.u1 * d, b2: P.u2 * d, v1: P.u1, v2: P.u2 } : { f1: P.v1 * d, b2: P.v2 * d, v1: P.v1, v2: P.v2 };
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function sgn(v, d = 2) { return `${v < -1e-9 ? '−' : v > 1e-9 ? '+' : ''}${Math.abs(v).toFixed(d)}`; }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  // ---------- 軌道與車 ----------
  function drawTrack(api, ctx, P, t, r, compact) {
    const cw = m => (compact ? 34 : 62) + (compact ? 10 : 20) * Math.sqrt(m);   // 車寬（px），隨質量變大
    const chh = m => (compact ? 22 : 30) + (compact ? 5 : 9) * Math.sqrt(m);
    const w1 = cw(P.m1), w2 = cw(P.m2);
    const left = r.x + 16, right = r.x + r.w - 16;
    const samples = [0, TC, TEND].map(tt => positions(P, tt));
    const a = Math.min(...samples.map(q => q.f1)), b = Math.max(...samples.map(q => q.b2));
    const s = Math.min(compact ? 60 : 110, (right - left - w1 - w2) / Math.max(1e-6, b - a));    // px / m
    const mid = (a + b) / 2;
    const cx = left + w1 + (right - left - w1 - w2) / 2;
    const X = x => cx + (x - mid) * s;
    const trackY = r.y + r.h - (compact ? 44 : 44);

    // 軌道與刻度
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(r.x + 4, trackY, r.w - 8, 7);
    const step = niceStep((r.w) / s, compact ? 6 : 12);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    const x0 = mid - (cx - r.x) / s;
    for (let x = Math.ceil(x0 / step) * step; X(x) < r.x + r.w - 4; x += step) {
      if (X(x) < r.x + 4) continue;
      ctx.beginPath(); ctx.moveTo(Math.round(X(x)) + 0.5, trackY + 7); ctx.lineTo(Math.round(X(x)) + 0.5, trackY + 13); ctx.stroke();
    }
    text(ctx, `光滑軌道，刻度間隔 ${+step.toFixed(2)} m，向右為正`, r.x + r.w - 8, trackY + 32, C.axis, 13, 'right');

    const q = positions(P, t);
    const carts = [
      { left: X(q.f1) - w1, w: w1, h: chh(P.m1), color: C.c1, m: P.m1, v: q.v1, name: '₁' },
      { left: X(q.b2), w: w2, h: chh(P.m2), color: C.c2, m: P.m2, v: q.v2, name: '₂' }
    ];
    // 質心
    const xc1 = q.f1 - w1 / (2 * s), xc2 = q.b2 + w2 / (2 * s);
    const xcm = (P.m1 * xc1 + P.m2 * xc2) / P.M;
    api.strokeSegment(ctx, { x: X(xcm), y: trackY - 70 - (compact ? 0 : 10) }, { x: X(xcm), y: trackY + 4 }, C.ink, 1.2, [4, 4], 0.7);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(X(xcm), trackY + 7); ctx.lineTo(X(xcm) - 7, trackY + 19); ctx.lineTo(X(xcm) + 7, trackY + 19); ctx.closePath(); ctx.fill();
    text(ctx, '質心', X(xcm) + 10, trackY + 15, C.ink, 13, 'left', 'middle', 'bold ');

    carts.forEach((c, i) => {
      const top = trackY - c.h - 8;
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.roundRect(c.left, top, c.w, c.h, 5); ctx.fill();
      ctx.fillStyle = '#1f2933';
      for (const fx of [0.25, 0.75]) { ctx.beginPath(); ctx.arc(c.left + c.w * fx, trackY - 4, 5, 0, 2 * Math.PI); ctx.fill(); }
      text(ctx, compact ? `${c.m.toFixed(1)}` : `m${c.name} = ${c.m.toFixed(1)} kg`, c.left + c.w / 2, top + c.h / 2, '#ffffff', 13, 'center', 'middle', 'bold ');
      // 速度箭頭（綠）
      const k = compact ? 13 : 22;
      const ay = top - (compact ? 14 : 18) - i * 0;
      const mx = c.left + c.w / 2;
      if (Math.abs(c.v) > 0.02) api.drawArrow(ctx, mx, ay, mx + c.v * k, ay, C.v, 1.1);
      else { ctx.fillStyle = C.v; ctx.beginPath(); ctx.arc(mx, ay, 3, 0, 2 * Math.PI); ctx.fill(); }
      const lab = `v${c.name} = ${sgn(c.v, 1)}`;
      // 兩車靠很近（例如黏在一起）時，把車 2 的標籤往上錯開
      const close = i === 1 && Math.abs((carts[0].left + carts[0].w / 2) - mx) < (compact ? 90 : 130);
      text(ctx, compact ? lab : `${lab} m/s`, mx, ay - 14 - (close ? 20 : 0), C.v, 13, 'center', 'middle', 'bold ');
    });
    // 碰撞瞬間的提示
    if (P.hit && Math.abs(t - TC) < 0.18) {
      const xx = X(0), yy = trackY - 30;
      ctx.strokeStyle = C.loss; ctx.lineWidth = 2;
      for (let k = 0; k < 8; k += 1) { const an = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(xx + 8 * Math.cos(an), yy + 8 * Math.sin(an)); ctx.lineTo(xx + 18 * Math.cos(an), yy + 18 * Math.sin(an)); ctx.stroke(); }
    }
    // 狀態標籤
    const phase = !P.hit ? '不會相撞：u₁ ≤ u₂，車 1 追不上車 2' : t < TC ? '碰撞前' : (P.e === 0 ? '碰撞後（黏在一起）' : '碰撞後');
    api.drawSceneLabel(ctx, r.x + 8, r.y + 6, `${phase}　t = ${t.toFixed(2)} s`);
  }

  // ---------- 動量、動能柱狀圖 ----------
  function drawBars(ctx, P, t, r, compact) {
    const after = P.hit && t >= TC;
    const half = (r.w - 12) / 2;
    const charts = [
      { title: '動量 p（kg·m/s）', x: r.x, signed: true,
        groups: [[['p₁', P.m1 * P.u1, C.c1], ['p₂', P.m2 * P.u2, C.c2], ['Σp', P.p, C.ink]],
                 [['p₁', P.m1 * P.v1, C.c1], ['p₂', P.m2 * P.v2, C.c2], ['Σp', P.p, C.ink]]] },
      { title: '動能 K（J）', x: r.x + half + 12, signed: false,
        groups: [[['K₁', 0.5 * P.m1 * P.u1 * P.u1, C.K], ['K₂', 0.5 * P.m2 * P.u2 * P.u2, C.K2], ['ΣK', P.K0, C.ink]],
                 [['K₁', 0.5 * P.m1 * P.v1 * P.v1, C.K], ['K₂', 0.5 * P.m2 * P.v2 * P.v2, C.K2], ['ΣK', P.K1, C.ink]]] }
    ];
    charts.forEach(ch => {
      const pr = { x: ch.x, y: r.y, w: half, h: r.h };
      panel(ctx, pr);
      text(ctx, ch.title, pr.x + 8, pr.y + 14, C.ink, 13, 'left', 'middle', 'bold ');
      const top = pr.y + 34, bottom = pr.y + pr.h - 40;
      // 縱軸範圍包含 0 與所有值（有負值時零線往上移）
      const vals = ch.groups.flat().map(g => g[1]);
      let hi = Math.max(0, ...vals), lo = Math.min(0, ...vals);
      const span = Math.max(1e-6, hi - lo);
      hi += span * (hi > 0 ? 0.1 : 0); lo -= span * (lo < 0 ? 0.14 : 0);
      const scale = (bottom - top) / Math.max(1e-6, hi - lo);
      const zero = top + hi * scale;
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pr.x + 6, zero); ctx.lineTo(pr.x + pr.w - 6, zero); ctx.stroke();
      const gw = (pr.w - 24) / 2;
      ch.groups.forEach((grp, gi) => {
        const gx = pr.x + 12 + gi * gw;
        const active = gi === 0 ? !after : after;
        if (active) { ctx.fillStyle = 'rgba(37,99,235,.06)'; ctx.fillRect(gx - 4, top - 6, gw - 4, bottom - top + 36); }
        const bw = Math.min(compact ? 22 : 34, (gw - 20) / 3 - 6);
        grp.forEach(([name, val, color], k) => {
          const bx = gx + 6 + k * (bw + (gw - 12 - 3 * bw) / 2);
          const hgt = val * scale;
          ctx.fillStyle = color;
          ctx.fillRect(bx, Math.min(zero, zero - hgt), bw, Math.max(1, Math.abs(hgt)));
          const ly = hgt >= 0 ? zero - hgt - 9 : zero - hgt + 9;
          text(ctx, compact ? val.toFixed(1) : val.toFixed(2), bx + bw / 2, ly, C.ink, 12, 'center');
          text(ctx, name, bx + bw / 2, ch.signed ? (hgt >= 0 ? zero + 11 : zero - 11) : zero + 11, color === C.K2 ? '#c2410c' : color, 13, 'center', 'middle', 'bold ');
        });
        text(ctx, gi === 0 ? '碰撞前' : '碰撞後', gx + gw / 2 - 4, pr.y + pr.h - 14, active ? C.ink : C.axis, 13, 'center', 'middle', active ? 'bold ' : '');
        // 動能損失：在碰撞後的 ΣK 柱上方畫出少掉的部分（虛框）
        if (!ch.signed && gi === 1 && P.K0 - P.K1 > 1e-6) {
          const bx = gx + 6 + 2 * (bw + (gw - 12 - 3 * bw) / 2);
          const y0 = zero - P.K0 * scale, y1 = zero - P.K1 * scale;
          ctx.save(); ctx.setLineDash([4, 3]); ctx.strokeStyle = C.loss; ctx.lineWidth = 1.5;
          ctx.strokeRect(bx + 0.5, y0, bw - 1, y1 - y0); ctx.restore();
          text(ctx, '損失', bx - 4, (y0 + y1) / 2, C.loss, 13, 'right', 'middle', 'bold ');
        }
      });
    });
  }

  // ---------- v–t 圖 ----------
  function drawGraph(ctx, P, t, r, compact) {
    panel(ctx, r);
    const vs0 = [P.u1, P.u2, P.v1, P.v2, 0];
    let vHi = Math.max(...vs0), vLo = Math.min(...vs0);
    const vSpan = Math.max(1, vHi - vLo);
    vHi += vSpan * 0.12; vLo -= vSpan * 0.12;
    const pad = { l: 40, r: 10, t: 30, b: 24 };
    const TX = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / TEND;
    const VY = v => r.y + pad.t + (r.h - pad.t - pad.b) * (vHi - v) / (vHi - vLo);
    // 格線
    const vs = niceStep(vHi - vLo, 6);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = Math.ceil(vLo / vs) * vs; v <= vHi; v += vs) {
      ctx.beginPath(); ctx.moveTo(TX(0), VY(v)); ctx.lineTo(TX(TEND), VY(v)); ctx.stroke();
      text(ctx, `${+v.toFixed(2)}`, TX(0) - 5, VY(v), C.axis, 12, 'right');
    }
    for (let tt = 1; tt < TEND; tt += 1) { ctx.beginPath(); ctx.moveTo(TX(tt), VY(vHi)); ctx.lineTo(TX(tt), VY(vLo)); ctx.stroke(); }
    for (let tt = 0; tt < TEND; tt += 1) if (TX(tt) < r.x + r.w - 50) text(ctx, `${tt}`, TX(tt), r.y + r.h - 11, C.axis, 12, 'center');
    text(ctx, 't（s）', r.x + r.w - 8, r.y + r.h - 11, C.axis, 12, 'right');
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(TEND), VY(0)); ctx.stroke();
    text(ctx, 'v（m/s）', r.x + 8, r.y + 14, C.ink, 13, 'left', 'middle', 'bold ');
    // 曲線（碰撞瞬間速度突變）
    const tc = P.hit ? TC : TEND;
    const lines = [[P.u1, P.v1, C.c1, []], [P.u2, P.v2, C.c2, []], [P.vcm, P.vcm, C.ink, [6, 4]]];
    for (const past of [false, true]) {
      lines.forEach(([a, b, color, dash]) => {
        const tEnd = past ? t : TEND;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = past ? 2.6 : 2; ctx.globalAlpha = past ? 1 : 0.22; ctx.setLineDash(dash);
        ctx.beginPath(); ctx.moveTo(TX(0), VY(a));
        ctx.lineTo(TX(Math.min(tEnd, tc)), VY(a));
        if (tEnd > tc) { ctx.lineTo(TX(tc), VY(b)); ctx.lineTo(TX(tEnd), VY(b)); }
        ctx.stroke(); ctx.restore();
      });
    }
    // 圖例
    const leg = [['v₁', C.c1], ['v₂', C.c2], ['質心速度（定值）', C.ink]];
    let lx = r.x + (compact ? 76 : 96);
    leg.forEach(([name, color], i) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.4; if (i === 2) ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(lx, r.y + 14); ctx.lineTo(lx + 18, r.y + 14); ctx.stroke(); ctx.restore();
      text(ctx, name, lx + 22, r.y + 14, color, 13, 'left', 'middle', 'bold ');
      ctx.font = `bold 13px ${FONT}`;
      lx += 34 + ctx.measureText(name).width;
    });
    // 游標
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(TX(t), VY(vHi)); ctx.lineTo(TX(t), VY(vLo)); ctx.stroke();
    const q = positions(P, t);
    [[q.v1, C.c1], [q.v2, C.c2], [P.vcm, C.ink]].forEach(([v, color]) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(TX(t), VY(v), 4.5, 0, 2 * Math.PI); ctx.fill(); });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>碰撞與動量守恆</h2>
  <p class="module-copy">兩車在光滑軌道上正面碰撞，碰撞時只有彼此的作用力（內力），系統總動量守恆。動能是否守恆由恢復係數 <span data-latex="e"></span> 決定：<span data-latex="e=1"></span> 彈性碰撞，<span data-latex="e=0"></span> 完全非彈性碰撞（黏在一起）。</p></div>
  <div class="legend" aria-label="碰撞圖例">
    <span class="blue"><i class="dot"></i>車 1</span>
    <span class="purple"><i class="dot"></i>車 2</span>
    <span class="green"><i class="dot"></i>速度箭頭</span>
    <span class="orange"><i class="dot"></i>動能</span>
    <span><i class="dot" style="background:#1f2933"></i>總量／質心</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="collision-b1">總動量<small></small></div>
  <div class="badge" id="collision-b2">碰撞後速度<small></small></div>
  <div class="badge" id="collision-b3">動能損失<small></small></div>
  <div class="badge" id="collision-b4">質心速度<small></small></div>
</div>
<div class="plot-wrap"><canvas id="collision-canvas" role="img" aria-label="兩台車在軌道上碰撞的動畫，下方是碰撞前後的動量與動能柱狀圖，以及兩車與質心的速度對時間圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="collision-m1">車 1 質量 m₁：<span id="collision-m1-out">1.0 kg</span></label>
    <input id="collision-m1" type="range" min="0.5" max="5" step="0.1" value="1"></div>
  <div class="control"><label for="collision-m2">車 2 質量 m₂：<span id="collision-m2-out">1.0 kg</span></label>
    <input id="collision-m2" type="range" min="0.5" max="5" step="0.1" value="1"></div>
  <div class="control"><label for="collision-u1">車 1 初速 u₁：<span id="collision-u1-out">+3.0 m/s</span></label>
    <input id="collision-u1" type="range" min="-5" max="5" step="0.1" value="3"></div>
  <div class="control"><label for="collision-u2">車 2 初速 u₂：<span id="collision-u2-out">0.0 m/s</span></label>
    <input id="collision-u2" type="range" min="-5" max="5" step="0.1" value="0"></div>
  <div class="control"><label for="collision-e">恢復係數 e：<span id="collision-e-out">1.00</span></label>
    <input id="collision-e" type="range" min="0" max="1" step="0.05" value="1"></div>
  <div class="control"><label for="collision-speed">播放速度：<span id="collision-speed-out">1.00x</span></label>
    <input id="collision-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="collision-p-swap">等質量彈性碰撞（交換速度）</button>
  <button type="button" class="preset" id="collision-p-stick">完全非彈性（黏在一起）</button>
  <button type="button" class="preset" id="collision-p-big">大撞小</button>
  <button type="button" class="preset" id="collision-p-small">小撞大（反彈）</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先用「等質量彈性碰撞」：車 1 停下、車 2 以原速度前進，兩車交換速度。看動量柱：碰撞前後 Σp 一樣高；動能柱 ΣK 也一樣高。再按「完全非彈性」：兩車黏在一起以一半速度前進，Σp 仍然不變，但 ΣK 少了一半（紅色虛框），能量變成熱、聲音與形變。</p>
  <p><strong>強調：</strong>v–t 圖上質心速度（黑虛線）在碰撞前後都是水平直線：內力不改變系統總動量，也就不改變質心運動。「小撞大」時車 1 反彈，p₁ 變成負的，車 2 得到比車 1 原本更大的動量，總和仍不變。速度、動量都有正負（向右為正），動能沒有方向。</p>
</section>
<style>#collision-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#collision-canvas{height:720px;min-height:680px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'collision-p-swap': [1, 1, 3, 0, 1],
        'collision-p-stick': [1, 1, 3, 0, 0],
        'collision-p-big': [4, 1, 3, 0, 1],
        'collision-p-small': [1, 4, 3, 0, 1]
      };
      const mark = id => document.querySelectorAll('#panel-collision .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ['collision-m1', 'collision-m2', 'collision-u1', 'collision-u2', 'collision-e'].forEach((k, i) => set(k, vals[i]));
          mark(id); state.key = ''; api.redraw();
        });
      }
      for (const id of ['collision-m1', 'collision-m2', 'collision-u1', 'collision-u2', 'collision-e']) api.$(id).addEventListener('input', () => mark(null));
    },

    playback(api) { return api.number('collision-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (now < lastApiTime) state.key = '';
      lastApiTime = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const t = Math.min((now - state.tStart) % (TEND + HOLD), TEND);

      api.setText('collision-m1-out', `${P.m1.toFixed(1)} kg`);
      api.setText('collision-m2-out', `${P.m2.toFixed(1)} kg`);
      api.setText('collision-u1-out', `${sgn(P.u1, 1)} m/s`);
      api.setText('collision-u2-out', `${sgn(P.u2, 1)} m/s`);
      api.setText('collision-e-out', `${P.e.toFixed(2)}${P.e === 1 ? '（彈性）' : P.e === 0 ? '（完全非彈性）' : ''}`);
      api.setText('collision-speed-out', `${api.number('collision-speed').toFixed(2)}x`);

      api.$('collision-b1').innerHTML = `總動量 p = ${sgn(P.p)} kg·m/s<small>${api.math("m_1u_1+m_2u_2=m_1v_1'+m_2v_2'")}　碰撞前後相同</small>`;
      api.$('collision-b2').innerHTML = P.hit
        ? `v₁′ = ${sgn(P.v1)}，v₂′ = ${sgn(P.v2)} m/s<small>${api.math("v_1'=\\dfrac{p-em_2(u_1-u_2)}{m_1+m_2}")}</small>`
        : `不會相撞<small>需要 ${api.math('u_1>u_2')}（向右為正）</small>`;
      const dK = P.K0 - P.K1;
      api.$('collision-b3').innerHTML = `動能損失 ΔK = ${dK.toFixed(2)} J（${P.K0 > 0 ? (dK / P.K0 * 100).toFixed(0) : 0}%）<small>${api.math('\\Delta K=\\tfrac12\\mu(1-e^2)(u_1-u_2)^2')}，${api.math('\\mu=\\tfrac{m_1m_2}{m_1+m_2}')}</small>`;
      api.$('collision-b4').innerHTML = `質心速度 v<sub>cm</sub> = ${sgn(P.vcm)} m/s<small>${api.math('v_{cm}=\\dfrac{p}{m_1+m_2}')}；${api.math("e=\\dfrac{v_2'-v_1'}{u_1-u_2}")}</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('collision-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let track, bars, graph;
      if (compact) {
        track = { x: 6, y: 6, w: w - 12, h: 170 };
        bars = { x: 8, y: track.y + track.h + 6, w: w - 16, h: 250 };
        graph = { x: 8, y: bars.y + bars.h + 10, w: w - 16, h: h - (bars.y + bars.h + 10) - 8 };
      } else {
        track = { x: 8, y: 8, w: w - 16, h: Math.round(h * 0.32) };
        const by = track.y + track.h + 10;
        const bw = Math.round(w * 0.46);
        bars = { x: 12, y: by, w: bw, h: h - by - 12 };
        graph = { x: bw + 28, y: by, w: w - bw - 40, h: h - by - 12 };
      }
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(track.x, track.y, track.w, track.h);
      drawTrack(api, ctx, P, t, track, compact);
      drawBars(ctx, P, t, bars, compact);
      drawGraph(ctx, P, t, graph, compact);
    }
  };
})();
