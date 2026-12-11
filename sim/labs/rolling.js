// 滾動競賽與轉動慣量。
// 物體由靜止從高 h、斜角 θ 的斜面頂端釋放。轉動慣量寫成 I = k m R²：
//   實心球 k = 2/5、實心圓柱 k = 1/2、空心球（薄殼）k = 2/3、圓環（薄圓筒）k = 1；無摩擦滑塊不轉動，k = 0。
// 滾動而不滑動（純滾動）：
//   移動：mg sinθ − f = ma；轉動（對質心）：fR = Iα；不滑動條件 a = Rα
//   ⇒ a = g sinθ /(1 + k)，f = k m a = mg sinθ · k/(1 + k)
//   能量：mgh = ½mv² + ½Iω² = ½mv²(1 + k) ⇒ v底 = √(2gh/(1 + k))，與 m、R 都無關。
//   需要的靜摩擦不能超過 μs N = μs mg cosθ ⇒ μs ≥ k tanθ /(1 + k)。
// 摩擦不夠時（邊滾邊滑）：接觸點相對斜面向下滑，受動摩擦 f = μ N（向上坡），此處令 μk = μs = μ：
//   a = g(sinθ − μ cosθ)，Rα = μ g cosθ / k；因 a > Rα，從靜止開始會一路打滑到底，
//   差額 μN·(s − 輪緣滾過的弧長) 變成熱能。轉動動能 ½Iω² = ½ m (μ g cosθ t)²/k 仍與 R 無關。
// 畫面上物體大小與轉速是示意（以畫面上的半徑計算轉角，滾動看起來不滑）；時間、速度、能量用真實數值。
(() => {
  const ID = 'rolling';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { U: '#2563eb', Kt: '#ea580c', Kr: '#ca8a04', Q: '#64748b', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', v: '#15803d' };
  const G = 9.8;
  const HOLD = 2.0;   // 最後一個到底之後停留的秒數，再重新開始
  const OBJS = [
    { id: 'sphere', name: '實心球', k: 2 / 5, kTxt: '2/5', color: '#2563eb' },
    { id: 'cyl', name: '實心圓柱', k: 1 / 2, kTxt: '1/2', color: '#0d9488' },
    { id: 'shell', name: '空心球', k: 2 / 3, kTxt: '2/3', color: '#7c3aed' },
    { id: 'hoop', name: '圓環', k: 1, kTxt: '1', color: '#db2777' },
    { id: 'block', name: '滑塊', k: 0, kTxt: '0', color: '#475569', slide: true }
  ];

  let state = { key: '', tStart: 0 };
  let lastApiTime = 0;

  function readParams(api) {
    const P = { h: api.number('rolling-h'), th: api.number('rolling-angle'), m: api.number('rolling-m'), R: api.number('rolling-r'), mu: api.number('rolling-mu') };
    P.rad = P.th * Math.PI / 180;
    P.L = P.h / Math.sin(P.rad);
    P.objs = [];
    for (const o of OBJS) {
      if (!api.$(`rolling-on-${o.id}`).checked) continue;
      const q = { ...o };
      if (o.slide) { q.a = G * Math.sin(P.rad); q.aR = 0; q.slip = false; q.need = 0; }
      else {
        q.need = o.k * Math.tan(P.rad) / (1 + o.k);     // 純滾動所需的最小 μs
        if (P.mu >= q.need - 1e-9) { q.a = G * Math.sin(P.rad) / (1 + o.k); q.aR = q.a; q.slip = false; }
        else { q.a = G * (Math.sin(P.rad) - P.mu * Math.cos(P.rad)); q.aR = P.mu * G * Math.cos(P.rad) / o.k; q.slip = true; }
      }
      q.tEnd = Math.sqrt(2 * P.L / q.a);
      q.vEnd = q.a * q.tEnd;
      P.objs.push(q);
    }
    P.tMax = P.objs.length ? Math.max(...P.objs.map(o => o.tEnd)) : 1;
    P.vMax = P.objs.length ? Math.max(...P.objs.map(o => o.vEnd)) : 1;
    P.key = [P.h, P.th, P.mu, P.objs.map(o => o.id).join(',')].join('|');   // m、R 不影響運動，改變它們不重新開始
    return P;
  }

  // 物體在時刻 t 的狀態（t 超過 tEnd 就停在底端）
  function stateAt(o, P, t) {
    const tt = Math.min(t, o.tEnd);
    const s = 0.5 * o.a * tt * tt, v = o.a * tt;
    const arc = 0.5 * o.aR * tt * tt, wR = o.aR * tt;     // 輪緣滾過的弧長、輪緣速率 ωR
    const gh = G * P.h;
    const U = 1 - s / P.L;
    const Kt = 0.5 * v * v / gh;
    const Kr = o.slide ? 0 : 0.5 * o.k * wR * wR / gh;
    const Q = Math.max(0, 1 - U - Kt - Kr);
    return { tt, s, v, arc, wR, U, Kt, Kr, Q, done: t >= o.tEnd };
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
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }

  // 畫一個滾動物體（在斜面平面內的側視圖），phi 為轉角（順時針為正）
  function drawBody(ctx, o, c, r, phi, th) {
    ctx.save();
    ctx.translate(c.x, c.y);
    if (o.slide) {
      ctx.rotate(th);
      ctx.fillStyle = rgba(o.color, 0.75); ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.5;
      ctx.fillRect(-r * 1.1, -r * 0.75, r * 2.2, r * 1.5); ctx.strokeRect(-r * 1.1, -r * 0.75, r * 2.2, r * 1.5);
      ctx.restore();
      return;
    }
    ctx.rotate(phi);
    if (o.id === 'hoop') {
      ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(3, r * 0.22);
      ctx.beginPath(); ctx.arc(0, 0, r - ctx.lineWidth / 2, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = rgba(o.color, 0.55); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.8, 0); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(r - Math.max(3, r * 0.22) / 2, 0, Math.max(1.8, r * 0.1), 0, 2 * Math.PI); ctx.fill();
    } else {
      if (o.id === 'sphere') {
        const gr = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
        gr.addColorStop(0, rgba(o.color, 0.55)); gr.addColorStop(1, o.color);
        ctx.fillStyle = gr;
      } else if (o.id === 'shell') {
        const gr = ctx.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
        gr.addColorStop(0, rgba(o.color, 0.18)); gr.addColorStop(0.75, rgba(o.color, 0.45)); gr.addColorStop(1, o.color);
        ctx.fillStyle = gr;
      } else ctx.fillStyle = o.color;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = o.id === 'shell' ? o.color : rgba('#0f172a', 0.35); ctx.lineWidth = o.id === 'shell' ? 2.2 : 1;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.6, r * 0.12);
      ctx.beginPath(); ctx.moveTo(-r * 0.15, 0); ctx.lineTo(r * 0.82, 0); ctx.stroke();
      if (o.id === 'cyl') { ctx.beginPath(); ctx.moveTo(0, -r * 0.82); ctx.lineTo(0, r * 0.82); ctx.stroke(); ctx.lineWidth = 1.5; }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(r * 0.82, 0, Math.max(2, r * 0.13), 0, 2 * Math.PI); ctx.fill();
    }
    ctx.restore();
  }

  // ---------- 場景：斜面（斜投影立體圖，每個物體一條跑道）----------
  function drawScene(api, ctx, P, t, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const n = P.objs.length;
    if (!n) { api.drawSceneLabel(ctx, r.x + 8, r.y + 8, '請在下方勾選要參加比賽的物體'); return; }
    const th = P.rad;
    const d = { x: Math.cos(th), y: Math.sin(th) };          // 沿斜面向下
    const up = { x: Math.sin(th), y: -Math.cos(th) };        // 斜面外法線（側視圖平面內）
    const b = { x: Math.cos(0.95), y: -Math.sin(0.95) };     // 斜投影的「往後」方向
    const avail = r.h - (compact ? 96 : 110);
    const laneD = Math.max(compact ? 26 : 36, Math.min(compact ? 40 : 62, avail * 0.4 / n));
    const rr = Math.max(compact ? 8 : 10, Math.min(compact ? 13 : 18, (compact ? 7 : 9) + P.R * (compact ? 22 : 34)));
    const depth = n * laneD;
    const left = r.x + (compact ? 58 : 76), right = r.x + r.w - (compact ? 64 : 92);
    const top = r.y + (compact ? 56 : 66), ground = r.y + r.h - (compact ? 34 : 40);
    const L = Math.max(40, Math.min((right - left - depth * b.x) / d.x, (ground - top - depth * -b.y - 2 * rr) / d.y));
    const ox = left + Math.max(0, (right - left - depth * b.x - L * d.x) / 2);
    const T = { x: ox, y: ground - L * d.y };
    const B = { x: ox + L * d.x, y: ground };
    const Cn = { x: T.x, y: ground };
    const pxm = L / P.L;
    // 地面
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(r.x + 4, ground, r.w - 8, 5);
    // 斜面頂面（平行四邊形）與正面三角形
    const off = k => ({ x: k * b.x, y: k * b.y });
    const back = off(depth);
    ctx.fillStyle = '#e8edf3';
    ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(B.x, B.y); ctx.lineTo(B.x + back.x, B.y + back.y); ctx.lineTo(T.x + back.x, T.y + back.y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#d5dde7';
    ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(B.x, B.y); ctx.lineTo(Cn.x, Cn.y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.stroke();
    // 終點線
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + back.x, B.y + back.y); ctx.stroke(); ctx.restore();
    // θ 與 h 標示
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(B.x, B.y, 34, Math.PI, Math.PI + th); ctx.stroke();
    text(ctx, 'θ', B.x - 46 * Math.cos(th / 2) - 4, B.y - 46 * Math.sin(th / 2) + 3, C.axis, 14, 'center', 'middle', 'bold ');
    // 高度 h：畫在正面三角形內側，靠近左邊的垂直邊
    const hy = ground - 0.3 * (ground - T.y);
    api.drawArrow(ctx, T.x + 7, hy, T.x + 7, T.y + 4, C.axis, 0.6);
    api.drawArrow(ctx, T.x + 7, hy, T.x + 7, ground - 2, C.axis, 0.6);
    text(ctx, `h = ${P.h.toFixed(2)} m`, T.x + 13, hy, C.axis, 13, 'left', 'middle', 'bold ');
    // 每條跑道：由後往前畫
    for (let i = n - 1; i >= 0; i -= 1) {
      const o = P.objs[i];
      const lo = off((i + 0.5) * laneD);
      const s0 = { x: T.x + lo.x, y: T.y + lo.y }, s1 = { x: B.x + lo.x, y: B.y + lo.y };
      api.strokeSegment(ctx, s0, s1, rgba(o.color, 0.45), 1.5, [2, 5]);
      const st = stateAt(o, P, t);
      const p = { x: s0.x + d.x * st.s * pxm, y: s0.y + d.y * st.s * pxm };
      const hgt = o.slide ? rr * 0.75 : rr;
      const c = { x: p.x + up.x * hgt, y: p.y + up.y * hgt };
      drawBody(ctx, o, c, rr, st.arc * pxm / rr, th);
      // 起點名稱
      text(ctx, o.name, s0.x - rr - 6, s0.y - 6, o.color, 13, 'right', 'middle', 'bold ');
      // 到底時間
      if (st.done) {
        const rank = P.objs.filter(q => q.tEnd < o.tEnd - 1e-9).length + 1;
        text(ctx, `${rank}. ${o.tEnd.toFixed(2)} s`, c.x + rr * (o.slide ? 1.2 : 1) + 5, c.y, o.color, 13, 'left', 'middle', 'bold ');
      }
    }
    const slipping = P.objs.filter(o => o.slip).map(o => o.name);
    const status = slipping.length ? (compact ? `μ 不夠：${slipping.length} 個打滑` : `μ 不夠：${slipping.join('、')}邊滾邊滑`) : (P.objs.some(o => !o.slide) ? '滾動而不滑動（純滾動）' : '無摩擦滑動');
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, `t = ${Math.min(t, P.tMax).toFixed(2)} s　${status}`);
    if (!compact) text(ctx, '物體大小、轉速為示意', r.x + r.w - 8, r.y + 20, C.axis, 13, 'right');
  }

  // ---------- 能量長條（每個物體各占 mgh 的比例）----------
  function drawEnergy(ctx, P, t, r, compact) {
    panel(ctx, r);
    const mgh = P.m * G * P.h;
    text(ctx, `能量分配（總和 = mgh = ${mgh.toFixed(2)} J）`, r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const n = P.objs.length;
    if (!n) return;
    const nameW = compact ? 62 : 74, tailW = compact ? 86 : 118;
    const x0 = r.x + nameW, bw = r.w - nameW - tailW;
    const rowH = Math.min(compact ? 30 : 40, (r.h - 52) / n);
    const y0 = r.y + 32;
    P.objs.forEach((o, i) => {
      const st = stateAt(o, P, t);
      const yc = y0 + rowH * (i + 0.5);
      const bh = Math.min(compact ? 16 : 20, rowH - 8);
      text(ctx, o.name, r.x + 8, yc, o.color, 13, 'left', 'middle', 'bold ');
      let x = x0;
      for (const [f, col] of [[st.U, C.U], [st.Kt, C.Kt], [st.Kr, C.Kr], [st.Q, C.Q]]) {
        const ww = Math.max(0, f) * bw;
        ctx.fillStyle = col; ctx.fillRect(x, yc - bh / 2, ww, bh);
        x += ww;
      }
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(x0 + 0.5, yc - bh / 2 + 0.5, bw - 1, bh - 1);
      const K = st.Kt + st.Kr;
      const rotPct = K > 1e-9 ? st.Kr / K * 100 : (o.slide ? 0 : o.k / (1 + o.k) * 100);
      const tail = o.slide ? '不轉動' : `轉動占 ${rotPct.toFixed(0)}%`;
      text(ctx, tail, x0 + bw + 8, yc, st.Q > 0.005 ? C.Q : C.Kr, 13, 'left', 'middle', 'bold ');
    });
    // 圖例
    const ly = r.y + r.h - 12;
    const items = compact ? [['U', C.U], ['移動K', C.Kt], ['轉動K', C.Kr], ['熱', C.Q]] : [['位能 U', C.U], ['移動動能 ½mv²', C.Kt], ['轉動動能 ½Iω²', C.Kr], ['熱能', C.Q]];
    let lx = r.x + 8;
    ctx.font = `13px ${FONT}`;
    for (const [s, col] of items) {
      ctx.fillStyle = col; ctx.fillRect(lx, ly - 5, 10, 10);
      text(ctx, s, lx + 14, ly, C.axis, 13);
      lx += 14 + ctx.measureText(s).width + (compact ? 10 : 14);
    }
  }

  // ---------- v–t 圖 ----------
  function drawVT(ctx, P, t, r, compact) {
    panel(ctx, r);
    const pad = { l: 40, r: compact ? 66 : 74, t: 30, b: 26 };
    const tHi = P.tMax * 1.04, vHi = Math.max(0.5, P.vMax * 1.12);
    const TX = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / tHi;
    const VY = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * v / vHi;
    const vs = niceStep(vHi, 4), ts = niceStep(tHi, compact ? 4 : 6);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = 0; v <= vHi + 1e-9; v += vs) {
      ctx.beginPath(); ctx.moveTo(TX(0), VY(v)); ctx.lineTo(TX(tHi), VY(v)); ctx.stroke();
      text(ctx, `${+v.toFixed(2)}`, TX(0) - 5, VY(v), C.axis, 12, 'right');
    }
    for (let tt = 0; tt <= tHi + 1e-9; tt += ts) {
      ctx.beginPath(); ctx.moveTo(TX(tt), VY(0)); ctx.lineTo(TX(tt), VY(vHi)); ctx.stroke();
      text(ctx, `${+tt.toFixed(2)}`, TX(tt), r.y + r.h - 12, C.axis, 12, 'center');
    }
    text(ctx, 't（s）', TX(tHi) + 6, r.y + r.h - 12, C.axis, 12, 'left');
    text(ctx, compact ? 'v–t 圖（斜率 = a）' : 'v（m/s）對 t：斜率 = a', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const ends = [];
    for (const o of P.objs) {
      const tt = Math.min(t, o.tEnd);
      ctx.save(); ctx.strokeStyle = o.color; ctx.globalAlpha = 0.22; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(o.tEnd), VY(o.vEnd)); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(tt), VY(o.a * tt)); ctx.stroke(); ctx.restore();
      ctx.fillStyle = o.color; ctx.beginPath(); ctx.arc(TX(tt), VY(o.a * tt), 4, 0, 2 * Math.PI); ctx.fill();
      ends.push({ o, x: TX(o.tEnd), y: VY(o.vEnd) });
    }
    // 線尾標籤：依高度排序並保持間距
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i += 1) if (ends[i].y < ends[i - 1].y + 15) ends[i].y = ends[i - 1].y + 15;
    for (const e of ends) text(ctx, e.o.name, Math.max(e.x + 6, TX(tHi) - 2), e.y, e.o.color, 13, 'left', 'middle', 'bold ');
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
    const tc = Math.min(t, P.tMax);
    ctx.beginPath(); ctx.moveTo(TX(tc), VY(0)); ctx.lineTo(TX(tc), VY(vHi)); ctx.stroke();
  }

  function listAccel(P) {
    return P.objs.map(o => `${o.name} ${o.a.toFixed(2)}`).join('、');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>滾動競賽與轉動慣量</h2>
  <p class="module-copy">實心球、實心圓柱、空心球、圓環從同一斜面滾下。轉動慣量 <span data-latex="I=kmR^2"></span> 的 k 越大，位能有越多比例變成轉動動能，移動得越慢：<span data-latex="a=\dfrac{g\sin\theta}{1+k}"></span>、<span data-latex="v_{底}=\sqrt{\dfrac{2gh}{1+k}}"></span>，與質量、半徑無關。</p></div>
  <div class="legend" aria-label="滾動競賽圖例">
    <span class="blue"><i class="dot"></i>位能 U</span>
    <span class="orange"><i class="dot"></i>移動動能 ½mv²</span>
    <span class="yellow"><i class="dot"></i>轉動動能 ½Iω²</span>
    <span><i class="dot" style="background:#64748b"></i>熱能（打滑時）</span>
    <span style="color:#2563eb"><i class="dot"></i>實心球</span>
    <span style="color:#0d9488"><i class="dot"></i>實心圓柱</span>
    <span style="color:#7c3aed"><i class="dot"></i>空心球</span>
    <span style="color:#db2777"><i class="dot"></i>圓環</span>
    <span style="color:#475569"><i class="dot"></i>無摩擦滑塊</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="rolling-b1">名次<small></small></div>
  <div class="badge" id="rolling-b2">加速度<small></small></div>
  <div class="badge" id="rolling-b3">到底速率<small></small></div>
  <div class="badge" id="rolling-b4">摩擦<small></small></div>
</div>
<div class="plot-wrap"><canvas id="rolling-canvas" role="img" aria-label="斜面上的滾動競賽：每個物體一條跑道，旁邊是各物體的能量分配長條與速度對時間圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="rolling-h">斜面高度 h：<span id="rolling-h-out">1.00 m</span></label>
    <input id="rolling-h" type="range" min="0.2" max="2" step="0.05" value="1"></div>
  <div class="control"><label for="rolling-angle">斜角 θ：<span id="rolling-angle-out">20°</span></label>
    <input id="rolling-angle" type="range" min="5" max="60" step="1" value="20"></div>
  <div class="control"><label for="rolling-m">質量 m（每個物體）：<span id="rolling-m-out">1.0 kg</span></label>
    <input id="rolling-m" type="range" min="0.2" max="5" step="0.1" value="1"></div>
  <div class="control"><label for="rolling-r">半徑 R：<span id="rolling-r-out">0.10 m</span></label>
    <input id="rolling-r" type="range" min="0.02" max="0.3" step="0.01" value="0.1"></div>
  <div class="control"><label for="rolling-mu">摩擦係數 μ（μs = μk）：<span id="rolling-mu-out">0.60</span></label>
    <input id="rolling-mu" type="range" min="0" max="1" step="0.01" value="0.6"></div>
  <div class="control"><label for="rolling-speed">播放速度：<span id="rolling-speed-out">1.00x</span></label>
    <input id="rolling-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="rolling-p-race">四種滾動體競賽</button>
  <button type="button" class="preset" id="rolling-p-block">加入無摩擦滑塊</button>
  <button type="button" class="preset" id="rolling-p-pair">實心球 vs 圓環</button>
  <button type="button" class="preset" id="rolling-p-slip">摩擦不足：邊滾邊滑</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="rolling-on-sphere" checked>實心球 k = 2/5</label>
  <label class="check"><input type="checkbox" id="rolling-on-cyl" checked>實心圓柱 k = 1/2</label>
  <label class="check"><input type="checkbox" id="rolling-on-shell" checked>空心球 k = 2/3</label>
  <label class="check"><input type="checkbox" id="rolling-on-hoop" checked>圓環 k = 1</label>
  <label class="check"><input type="checkbox" id="rolling-on-block">無摩擦滑塊 k = 0</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先請學生猜：同高度放手，哪個先到底？播放「四種滾動體競賽」，名次永遠是實心球 → 實心圓柱 → 空心球 → 圓環。看右側能量長條：同樣的位能 mgh，k 越大的物體分越多給轉動動能（圓環一半），留給移動的就越少。再拖動質量 m 與半徑 R 的滑桿：比賽結果完全不變，因為 <span data-latex="a=g\sin\theta/(1+k)"></span> 只跟形狀（質量分布）有關。</p>
  <p><strong>強調：</strong>純滾動時靜摩擦力不做功（接觸點瞬間靜止），所以力學能守恆；摩擦力的角色是產生力矩讓物體轉起來。所需靜摩擦 <span data-latex="f=\dfrac{k}{1+k}mg\sin\theta"></span>，故 <span data-latex="\mu_s\ge\dfrac{k\tan\theta}{1+k}"></span>。按「摩擦不足」：μ 太小的物體邊滾邊滑，動摩擦做負功產生熱（灰色），此時 <span data-latex="a=g(\sin\theta-\mu\cos\theta)"></span>。注意：打滑的物體加速度都一樣（與 k 無關），而且比同一物體純滾動時還快。無摩擦滑塊不轉，位能全變成移動動能，所以最快。</p>
</section>
<style>#rolling-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#rolling-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      const presets = {
        'rolling-p-race': { v: [1, 20, 0.6], on: ['sphere', 'cyl', 'shell', 'hoop'] },
        'rolling-p-block': { v: [1, 20, 0.6], on: ['sphere', 'cyl', 'shell', 'hoop', 'block'] },
        'rolling-p-pair': { v: [1, 20, 0.6], on: ['sphere', 'hoop'] },
        'rolling-p-slip': { v: [1, 45, 0.3], on: ['sphere', 'cyl', 'shell', 'hoop'] }   // tan45° = 1：實心球需 0.286，其餘需 0.333～0.5
      };
      const ids = ['rolling-h', 'rolling-angle', 'rolling-mu'];
      const mark = id => document.querySelectorAll('#panel-rolling .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, p] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ids.forEach((k, i) => { api.$(k).value = String(p.v[i]); });
          OBJS.forEach(o => { api.$(`rolling-on-${o.id}`).checked = p.on.includes(o.id); });
          mark(id); state.key = ''; api.redraw();
        });
      }
      for (const k of [...ids, ...OBJS.map(o => `rolling-on-${o.id}`)]) api.$(k).addEventListener('input', () => mark(null));
      for (const o of OBJS) api.$(`rolling-on-${o.id}`).addEventListener('change', () => mark(null));
    },

    playback(api) { return api.number('rolling-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (now < lastApiTime) state.key = '';
      lastApiTime = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const t = (now - state.tStart) % (P.tMax + HOLD);

      api.setText('rolling-h-out', `${P.h.toFixed(2)} m`);
      api.setText('rolling-angle-out', `${P.th.toFixed(0)}°（斜面長 ${P.L.toFixed(2)} m）`);
      api.setText('rolling-m-out', `${P.m.toFixed(1)} kg`);
      api.setText('rolling-r-out', `${P.R.toFixed(2)} m`);
      api.setText('rolling-mu-out', P.mu.toFixed(2));
      api.setText('rolling-speed-out', `${api.number('rolling-speed').toFixed(2)}x`);

      const sorted = [...P.objs].sort((a, b) => a.tEnd - b.tEnd);
      const rollers = P.objs.filter(o => !o.slide);
      const ex = rollers[0] || P.objs[0];
      if (sorted.length) {
        api.$('rolling-b1').innerHTML = `第一名：${sorted[0].name} ${sorted[0].tEnd.toFixed(2)} s<small>${sorted.length > 1 ? `之後 ${sorted.slice(1).map(o => `${o.name} ${o.tEnd.toFixed(2)}`).join('、')} s` : '只有一個物體'}；${api.math('t=\\sqrt{2L/a}')}</small>`;
        api.$('rolling-b2').innerHTML = `${api.math('a=\\dfrac{g\\sin\\theta}{1+k}')}<small>${listAccel(P)} m/s²${P.objs.some(o => o.slip) ? '（打滑者 a = g(sinθ − μcosθ)）' : ''}</small>`;
        const wEx = ex.slide ? 0 : ex.aR * ex.tEnd / P.R;
        api.$('rolling-b3').innerHTML = `${api.math('v_{底}=\\sqrt{\\dfrac{2gh}{1+k}}')}<small>${ex.name} v = ${ex.vEnd.toFixed(2)} m/s${ex.slide ? '' : `、ω = ${wEx.toFixed(1)} rad/s`}（v 與 m、R 無關，ω = v/R 才與 R 有關）</small>`;
      } else {
        ['rolling-b1', 'rolling-b2', 'rolling-b3'].forEach(id => { api.$(id).innerHTML = '—<small>請勾選物體</small>'; });
      }
      const slip = rollers.filter(o => o.slip);
      api.$('rolling-b4').innerHTML = `μ = ${P.mu.toFixed(2)}：${!rollers.length ? '滑塊無摩擦' : slip.length ? `${slip.map(o => o.name).join('、')}打滑` : '全部純滾動'}<small>純滾動需 ${api.math('\\mu_s\\ge\\dfrac{k\\tan\\theta}{1+k}')}${rollers.length ? `：${rollers.map(o => `${o.name} ${o.need.toFixed(2)}`).join('、')}` : ''}</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('rolling-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, eng, vt;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 330 };
        const eh = 52 + Math.max(1, P.objs.length) * 30 + 10;
        eng = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: eh };
        vt = { x: 6, y: eng.y + eng.h + 8, w: w - 12, h: h - (eng.y + eng.h + 8) - 50 };
      } else {
        const cw = Math.max(380, Math.min(450, w * 0.36));
        scene = { x: 8, y: 8, w: w - cw - 28, h: h - 16 };
        const eh = Math.min((h - 28) * 0.48, 56 + Math.max(1, P.objs.length) * 40 + 8);
        eng = { x: w - cw - 10, y: 8, w: cw, h: eh };
        vt = { x: w - cw - 10, y: eng.y + eng.h + 12, w: cw, h: h - eng.y - eng.h - 20 };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, t, scene, compact);
      ctx.restore();
      drawEnergy(ctx, P, t, eng, compact);
      if (P.objs.length) drawVT(ctx, P, t, vt, compact);
    }
  };
})();
