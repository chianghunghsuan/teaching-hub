// 放射性衰變與半衰期。
// 每個原子核在每一小段時間 Δt 內衰變的機率 p = 1 − e^(−λΔt) ≈ λΔt，與它「活了多久」無關（沒有記憶）。
// 因此 N 個核在 Δt 內平均衰變 N·p 個：dN/dt = −λN → N = N₀ e^(−λt) = N₀ (1/2)^(t/T½)，T½ = ln2/λ。
// 每一次模擬都是真正的亂數，所以少量原子時每次結果都不同；數量越多越接近指數曲線（相對漲落約 1/√N）。
// 類比：骰子每擲一次，擲出 6 點的移除（p = 1/6，N = N₀(5/6)ⁿ，T½ = ln2/ln(6/5) ≈ 3.8 次）；
//       硬幣每擲一次，反面的移除（p = 1/2，T½ = 1 次）。
// 碳-14：T½ = 5730 年；剩餘比例 f → 年代 t = T½ · log₂(1/f)。
(() => {
  const ID = 'decay';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { N: '#7c3aed', Nfade: 'rgba(124,58,237,.28)', A: '#ea580c', dead: '#cbd5e1', flash: '#ca8a04', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', mark: '#64748b', date: '#2563eb' };
  const C14 = 5730;
  const STEPS_PER_HALF = 50;

  let run = null;          // 目前這一次
  let prev = [];           // 之前幾次的 N(t)（淡色）
  let lastApiTime = 0;
  let cfgKey = '';

  // 每種模式的設定：時間單位、半衰期、每步長度、每步衰變機率、時間流速（單位／畫面秒）、圖的時間範圍
  function config(api) {
    const mode = api.$('decay-mode').value;
    const N0 = Number(api.$('decay-n0').value);
    if (mode === 'dice') {
      const half = Math.LN2 / Math.log(6 / 5);
      return { mode, N0, unit: '次', half, dt: 1, p: 1 / 6, rate: 2, tMax: 20, lambda: Math.log(6 / 5), discrete: true };
    }
    if (mode === 'coin') return { mode, N0, unit: '次', half: 1, dt: 1, p: 0.5, rate: 1.25, tMax: 8, lambda: Math.LN2, discrete: true };
    const half = mode === 'c14' ? C14 : api.number('decay-half');
    const dt = half / STEPS_PER_HALF;
    const lambda = Math.LN2 / half;
    return { mode, N0, unit: mode === 'c14' ? '年' : 's', half, dt, p: 1 - Math.exp(-lambda * dt), lambda,
      rate: mode === 'c14' ? C14 / 3.5 : 1, tMax: (mode === 'c14' ? 6 : 5) * half, discrete: false };
  }

  function newRun(cfg) {
    return {
      alive: new Uint8Array(cfg.N0).fill(1),
      face: new Uint8Array(cfg.N0),          // 骰子點數／硬幣（1 = 正面, 2 = 反面）
      when: new Float32Array(cfg.N0).fill(-1),// 衰變的時刻（畫閃光）
      N: cfg.N0, t: 0, steps: 0,
      hist: [{ t: 0, N: cfg.N0 }],
      bins: [], half: null, done: false
    };
  }
  function stepRun(cfg, R) {
    R.steps += 1;
    const t = R.steps * cfg.dt;
    let d = 0;
    for (let i = 0; i < cfg.N0; i += 1) {
      if (!R.alive[i]) continue;
      if (cfg.mode === 'dice') {
        R.face[i] = 1 + Math.floor(Math.random() * 6);
        if (R.face[i] === 6) { R.alive[i] = 0; R.when[i] = t; d += 1; }
      } else if (cfg.mode === 'coin') {
        R.face[i] = Math.random() < 0.5 ? 1 : 2;
        if (R.face[i] === 2) { R.alive[i] = 0; R.when[i] = t; d += 1; }
      } else if (Math.random() < cfg.p) { R.alive[i] = 0; R.when[i] = t; d += 1; }
    }
    R.N -= d;
    R.hist.push({ t, N: R.N });
    // 活性：每個時間格內的衰變數
    const binW = binWidth(cfg);
    const b = Math.floor((t - 1e-9) / binW);
    while (R.bins.length <= b) R.bins.push(0);
    R.bins[b] += d;
    if (R.half === null && R.N <= cfg.N0 / 2) R.half = t;
    if (t >= cfg.tMax - 1e-9 || R.N === 0) R.done = true;
  }
  function binWidth(cfg) { return cfg.discrete ? cfg.dt : cfg.half / 5; }

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = span / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function fmtT(cfg, t) {
    if (cfg.mode === 'c14') return `${Math.round(t).toLocaleString('en-US')} 年`;
    if (cfg.discrete) return `${t.toFixed(t % 1 ? 1 : 0)} 次`;
    return `${t.toFixed(1)} s`;
  }

  // ---------- 原子核格子 ----------
  function drawGrid(api, ctx, cfg, R, r, compact) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const names = cfg.mode === 'c14' ? ['碳-14（未衰變）', '氮-14（已衰變）'] : cfg.mode === 'dice' ? ['骰子（還在）', '擲出 6 → 移除'] : cfg.mode === 'coin' ? ['硬幣（還在）', '反面 → 移除'] : ['未衰變（母核）', '已衰變（子核）'];
    // 圖例
    ctx.fillStyle = C.N; ctx.beginPath(); ctx.arc(r.x + 16, r.y + 16, 6, 0, 2 * Math.PI); ctx.fill();
    text(ctx, names[0], r.x + 28, r.y + 16, C.ink, 13);
    const lx = r.x + 28 + ctx.measureText(names[0]).width + 22;
    ctx.fillStyle = C.dead; ctx.beginPath(); ctx.arc(lx, r.y + 16, 6, 0, 2 * Math.PI); ctx.fill();
    text(ctx, names[1], lx + 12, r.y + 16, C.ink, 13);
    if (!compact) {
      const fx = lx + 12 + ctx.measureText(names[1]).width + 22;
      ctx.strokeStyle = C.flash; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(fx, r.y + 16, 6, 0, 2 * Math.PI); ctx.stroke();
      text(ctx, '剛衰變', fx + 12, r.y + 16, C.ink, 13);
    }
    const top = r.y + 34, bottom = r.y + r.h - (compact ? 8 : 64);
    const aw = r.w - 16, ah = bottom - top;
    const cols = Math.max(1, Math.ceil(Math.sqrt(cfg.N0 * aw / ah)));
    const rows = Math.ceil(cfg.N0 / cols);
    const cell = Math.min(aw / cols, ah / rows);
    const ox = r.x + 8 + (aw - cell * cols) / 2, oy = top + (ah - cell * rows) / 2;
    const big = cell >= 22 && cfg.discrete;
    const rad = Math.max(1.6, Math.min(big ? 26 : 18, cell * (big ? 0.44 : 0.36)));
    const flashT = cfg.discrete ? cfg.dt * 0.9 : cfg.half * 0.12;
    for (let i = 0; i < cfg.N0; i += 1) {
      const cx = ox + (i % cols + 0.5) * cell, cy = oy + (Math.floor(i / cols) + 0.5) * cell;
      const alive = R.alive[i];
      const fresh = !alive && R.t - R.when[i] < flashT;
      if (big) {
        // 骰子或硬幣的樣子
        ctx.fillStyle = alive ? C.N : fresh ? '#fde68a' : '#eef2f7';
        ctx.strokeStyle = alive ? '#5b21b6' : C.dead; ctx.lineWidth = 1;
        if (cfg.mode === 'dice') { ctx.beginPath(); ctx.roundRect(cx - rad, cy - rad, 2 * rad, 2 * rad, 4); ctx.fill(); ctx.stroke(); }
        else { ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
        const f = R.face[i];
        if (f) {
          const label = cfg.mode === 'dice' ? String(f) : (f === 1 ? '正' : '反');
          text(ctx, label, cx, cy + 1, alive ? '#ffffff' : (fresh ? '#92400e' : '#94a3b8'), Math.max(13, Math.round(rad * 1.05)), 'center', 'middle', 'bold ');
        }
      } else {
        ctx.fillStyle = alive ? C.N : C.dead;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 2 * Math.PI); ctx.fill();
        if (fresh) {
          ctx.strokeStyle = C.flash; ctx.lineWidth = Math.max(1.5, Math.min(4, rad * 0.5));
          ctx.globalAlpha = 1 - (R.t - R.when[i]) / flashT;
          ctx.beginPath(); ctx.arc(cx, cy, rad + Math.max(2, Math.min(6, rad * 0.6)), 0, 2 * Math.PI); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
    }
    if (!compact) {
      // 各次「降到一半」的時間
      const halves = prev.map(p => p.half).concat(R.half !== null ? [R.half] : []).filter(v => v !== null);
      const y1 = r.y + r.h - 44;
      text(ctx, `理論半衰期 T½ = ${fmtT(cfg, cfg.half)}${cfg.mode === 'dice' ? '（ln2 / ln(6/5)）' : ''}`, r.x + 12, y1, C.ink, 13, 'left', 'middle', 'bold ');
      if (halves.length) {
        const list = halves.slice(-6).map(v => cfg.mode === 'c14' ? Math.round(v).toLocaleString('en-US') : v.toFixed(cfg.discrete ? 0 : 1)).join('、');
        text(ctx, `每次實驗 N 降到 N₀/2 的時間：${list}${cfg.mode === 'c14' ? ' 年' : cfg.discrete ? ' 次' : ' s'}`, r.x + 12, y1 + 22, C.N, 13);
      } else text(ctx, '每一個核何時衰變完全隨機；只能預測「一半」需要多久。', r.x + 12, y1 + 22, C.axis, 13);
    }
  }

  // ---------- N–t 圖 ----------
  function drawNt(api, ctx, cfg, R, r, compact) {
    panel(ctx, r);
    const L = r.x + (compact ? 44 : 52), Rr = r.x + r.w - 14, T = r.y + 32, B = r.y + r.h - 34;
    const SX = t => L + (Rr - L) * t / cfg.tMax, SY = n => B - (B - T) * n / cfg.N0;
    text(ctx, cfg.mode === 'c14' ? '剩餘碳-14 數目 N 對 時間 t' : '剩餘數目 N 對 時間 t', L, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    // 格線
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const yy = Math.round(SY(cfg.N0 * i / 4)) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(Rr, yy); ctx.stroke();
      text(ctx, String(Math.round(cfg.N0 * i / 4)), L - 6, yy, C.axis, 12, 'right');
    }
    const ts = cfg.mode === 'c14' ? 5000 : niceStep(cfg.tMax, compact ? 5 : 10);
    for (let t = 0; t <= cfg.tMax + 1e-9; t += ts) {
      const xx = Math.round(SX(t)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xx, T); ctx.lineTo(xx, B); ctx.stroke();
      if (xx < Rr - 20) text(ctx, cfg.mode === 'c14' ? (t / 1000).toFixed(0) : String(+t.toFixed(2)), xx, B + 12, C.axis, 12, 'center');
    }
    text(ctx, cfg.mode === 'c14' ? 't（千年）' : cfg.discrete ? 'n（次）' : 't（s）', Rr, B + 26, C.axis, 13, 'right');
    // 半衰期標記
    if (api.$('decay-marks').checked) {
      for (let k = 1; k <= 3; k += 1) {
        const tk = k * cfg.half, nk = cfg.N0 / 2 ** k;
        if (tk > cfg.tMax) break;
        api.strokeSegment(ctx, { x: SX(tk), y: B }, { x: SX(tk), y: SY(nk) }, C.mark, 1.2, [4, 4]);
        api.strokeSegment(ctx, { x: L, y: SY(nk) }, { x: SX(tk), y: SY(nk) }, C.mark, 1.2, [4, 4]);
        text(ctx, k === 1 ? 'T½' : `${k}T½`, SX(tk) + 4, B - 10, C.mark, 13, 'left', 'middle', 'bold ');
        text(ctx, k === 1 ? 'N₀/2' : `N₀/${2 ** k}`, L + 4, SY(nk) - 9, C.mark, 13, 'left', 'middle', 'bold ');
      }
    }
    // 理論曲線
    ctx.save(); ctx.beginPath(); ctx.rect(L, T - 2, Rr - L, B - T + 4); ctx.clip();
    if (api.$('decay-theory').checked) {
      ctx.setLineDash([7, 5]); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i <= 200; i += 1) { const t = cfg.tMax * i / 200; const yy = SY(cfg.N0 * Math.exp(-cfg.lambda * t)); if (i) ctx.lineTo(SX(t), yy); else ctx.moveTo(SX(t), yy); }
      ctx.stroke(); ctx.setLineDash([]);
    }
    // 碳-14 定年
    if (cfg.mode === 'c14') {
      const f = api.number('decay-frac') / 100;
      const age = C14 * Math.log2(1 / f);
      const xa = SX(Math.min(age, cfg.tMax)), ya = SY(cfg.N0 * f);
      api.strokeSegment(ctx, { x: L, y: ya }, { x: xa, y: ya }, C.date, 2);
      api.strokeSegment(ctx, { x: xa, y: ya }, { x: xa, y: B }, C.date, 2);
      ctx.fillStyle = C.date; ctx.beginPath(); ctx.arc(xa, ya, 5, 0, 2 * Math.PI); ctx.fill();
      api.drawSceneLabel(ctx, Math.min(xa + 10, Rr - 150), ya - 18, `剩 ${(f * 100).toFixed(0)}% → ${Math.round(age).toLocaleString('en-US')} 年`, 'left');
    }
    // 之前幾次（淡色）
    if (api.$('decay-prev').checked) {
      prev.forEach(p => {
        ctx.strokeStyle = C.Nfade; ctx.lineWidth = 1.6;
        ctx.beginPath();
        p.hist.forEach((s, i) => { if (i) { ctx.lineTo(SX(s.t), SY(p.hist[i - 1].N)); ctx.lineTo(SX(s.t), SY(s.N)); } else ctx.moveTo(SX(s.t), SY(s.N)); });
        ctx.stroke();
      });
    }
    // 這一次（階梯：每一步才改變）
    ctx.strokeStyle = C.N; ctx.lineWidth = 2.4;
    ctx.beginPath();
    R.hist.forEach((s, i) => { if (i) { ctx.lineTo(SX(s.t), SY(R.hist[i - 1].N)); ctx.lineTo(SX(s.t), SY(s.N)); } else ctx.moveTo(SX(s.t), SY(s.N)); });
    ctx.lineTo(SX(R.t), SY(R.N));
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = C.N; ctx.beginPath(); ctx.arc(SX(R.t), SY(R.N), 4.5, 0, 2 * Math.PI); ctx.fill();
    if (!compact) {
      const lx = Rr - 300, ly = r.y + 16;
      api.strokeSegment(ctx, { x: lx, y: ly }, { x: lx + 22, y: ly }, C.N, 2.4);
      text(ctx, '模擬（這一次）', lx + 27, ly, C.N, 13);
      api.strokeSegment(ctx, { x: lx + 135, y: ly }, { x: lx + 157, y: ly }, C.ink, 1.8, [7, 5]);
      text(ctx, cfg.mode === 'dice' ? 'N₀(5/6)ⁿ' : cfg.mode === 'coin' ? 'N₀(1/2)ⁿ' : 'N₀e^(−λt)', lx + 162, ly, C.ink, 13);
    }
    text(ctx, cfg.mode === 'c14' ? `t = ${fmtT(cfg, R.t)}（畫面 1 秒 ≈ ${Math.round(cfg.rate)} 年）` : cfg.discrete ? `第 ${R.steps} 次` : `t = ${R.t.toFixed(1)} s`, Rr - 6, T + 12, C.ink, 13, 'right', 'middle', 'bold ');
    if (R.done) api.drawSceneLabel(ctx, Rr - 8, T + 40, '這次結束：按「再做一次」比較', 'right');
  }

  // ---------- 活性 ----------
  function drawActivity(api, ctx, cfg, R, r, compact) {
    panel(ctx, r);
    const L = r.x + (compact ? 44 : 52), Rr = r.x + r.w - 14, T = r.y + 32, B = r.y + r.h - 30;
    const binW = binWidth(cfg);
    const unitRate = cfg.mode === 'c14' ? '每千年' : cfg.discrete ? '每次' : '每秒';
    const scale = cfg.mode === 'c14' ? 1000 : 1; // 碳-14：以「每千年衰變數」表示
    const A0 = cfg.N0 * (cfg.discrete ? cfg.p : cfg.lambda) * scale;
    const maxBar = Math.max(0, ...R.bins.map(b => b / binW * scale));
    const top = Math.max(A0, maxBar, 1e-9) * 1.1;
    const yStep = niceStep(top, 3);
    const nTicks = Math.ceil(top / yStep);
    const yMax = yStep * nTicks;
    const SX = t => L + (Rr - L) * t / cfg.tMax, SY = a => B - (B - T) * a / yMax;
    text(ctx, compact ? `活性 A（${unitRate}衰變數）` : cfg.discrete ? `${unitRate}移除數（長條：模擬；曲線：平均 N × p）` : `活性 A：${unitRate}衰變數（長條：模擬；曲線：A = λN₀e^(−λt)）`, L, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= nTicks; i += 1) {
      const v = yStep * i;
      const yy = Math.round(SY(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(Rr, yy); ctx.stroke();
      text(ctx, String(+v.toPrecision(3)), L - 6, yy, C.axis, 12, 'right');
    }
    R.bins.forEach((b, i) => {
      const a = b / binW * scale;
      ctx.fillStyle = C.A; ctx.globalAlpha = 0.55;
      ctx.fillRect(SX(i * binW) + 1, SY(a), SX(binW) - L - 2, B - SY(a));
    });
    ctx.globalAlpha = 1;
    // 理論：離散時用「每次平均衰變 N p」，連續時用 λN（以每格平均）
    ctx.strokeStyle = C.A; ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 200; i += 1) {
      const t = cfg.tMax * i / 200;
      const a = cfg.discrete ? cfg.N0 * Math.exp(-cfg.lambda * Math.max(0, Math.ceil(t) - 1)) * cfg.p : cfg.N0 * cfg.lambda * Math.exp(-cfg.lambda * t) * scale;
      if (i) ctx.lineTo(SX(t), SY(a)); else ctx.moveTo(SX(t), SY(a));
    }
    ctx.stroke();
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(L, B + 0.5); ctx.lineTo(Rr, B + 0.5); ctx.stroke();
    text(ctx, cfg.mode === 'c14' ? 't（千年）' : cfg.discrete ? 'n（次）' : 't（s）', Rr, B + 14, C.axis, 13, 'right');
    text(ctx, '活性也是每經一個半衰期減半', L + 4, B + 14, C.axis, 13, 'left');
  }

  function syncVisibility(api) {
    const mode = api.$('decay-mode').value;
    api.$('decay-half-box').hidden = mode !== 'nuclide';
    api.$('decay-frac-box').hidden = mode !== 'c14';
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>放射性衰變與半衰期</h2>
  <p class="module-copy">每個原子核在每一小段時間 <span data-latex="\Delta t"></span> 內衰變的機率都是 <span data-latex="\lambda\Delta t"></span>，誰先衰變完全隨機；但大量原子核的數目會依 <span data-latex="N=N_0e^{-\lambda t}=N_0\left(\tfrac12\right)^{t/T_{1/2}}"></span> 減少，每經過一個半衰期剩下一半。</p></div>
  <div class="legend" aria-label="放射性衰變圖例">
    <span class="purple"><i class="dot"></i>未衰變 N</span>
    <span class="yellow"><i class="dot"></i>剛衰變</span>
    <span class="orange"><i class="dot"></i>活性 A</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="decay-b1">剩餘<small></small></div>
  <div class="badge" id="decay-b2">半衰期<small></small></div>
  <div class="badge" id="decay-b3">活性<small></small></div>
  <div class="badge" id="decay-b4">時間<small></small></div>
</div>
<div class="plot-wrap"><canvas id="decay-canvas" role="img" aria-label="一格一格的原子核隨機衰變的動畫，右邊是剩餘數目對時間的圖（含理論指數曲線與半衰期標記），以及活性長條圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="decay-mode">模式</label>
    <select id="decay-mode"><option value="nuclide" selected>放射性原子核</option><option value="dice">骰子類比（擲出 6 點移除）</option><option value="coin">硬幣類比（反面移除）</option><option value="c14">碳-14 定年</option></select></div>
  <div class="control"><label for="decay-n0">起始數目 N₀</label>
    <select id="decay-n0"><option value="20">20</option><option value="100">100</option><option value="400">400</option><option value="1000">1000</option><option value="2500" selected>2500</option></select></div>
  <div class="control" id="decay-half-box"><label for="decay-half">半衰期 T½：<span id="decay-half-out">3.0 s</span></label>
    <input id="decay-half" type="range" min="1" max="10" step="0.5" value="3"></div>
  <div class="control" id="decay-frac-box" hidden><label for="decay-frac">樣本剩餘碳-14 比例：<span id="decay-frac-out">25%</span></label>
    <input id="decay-frac" type="range" min="2" max="100" step="1" value="25"></div>
  <div class="control"><label for="decay-speed">播放速度：<span id="decay-speed-out">1.00x</span></label>
    <input id="decay-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="decay-p-few">少量原子（看隨機）</button>
  <button type="button" class="preset active" id="decay-p-many">大量原子（接近指數）</button>
  <button type="button" class="preset" id="decay-p-dice">骰子類比</button>
  <button type="button" class="preset" id="decay-p-c14">碳-14 定年</button>
  <button type="button" class="preset" id="decay-again">再做一次（保留前次曲線）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="decay-theory" checked>顯示理論曲線</label>
  <label class="check"><input type="checkbox" id="decay-marks" checked>顯示半衰期標記</label>
  <label class="check"><input type="checkbox" id="decay-prev" checked>顯示前幾次結果（淡紫）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「少量原子」：只有 20 個核，誰先衰變無法預測，紫色階梯曲線忽快忽慢；按「再做一次」幾次，每次降到 10 個所需的時間都不同。再按「大量原子」：2500 個核的曲線幾乎貼著理論指數曲線，每過一個 T½ 剩一半、再過一個剩 1/4、1/8。</p>
  <p><strong>強調：</strong>半衰期是大量原子核的統計性質：每個核每單位時間衰變的機率 λ 固定，不會因為「已經等很久」而比較容易衰變。活性 A = λN 與剩餘數目成正比，所以活性也每經一個半衰期減半。骰子類比：每顆骰子每次擲出 6 的機率都是 1/6，平均約 3.8 次剩一半。</p>
  <p><strong>碳-14 定年：</strong>生物活著時不斷與大氣交換碳，碳-14 比例固定；死亡後不再補充，碳-14 以 T½ = 5730 年衰變為氮-14。量出樣本中剩下的比例 f，年代 t = T½ · log₂(1/f)；剩 25% 就是兩個半衰期，約 11460 年。</p>
</section>
<style>#decay-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#decay-canvas{height:900px;min-height:860px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const mark = id => document.querySelectorAll('#panel-decay .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      const presets = {
        'decay-p-few': () => { set('decay-mode', 'nuclide'); set('decay-n0', 20); set('decay-half', 3); },
        'decay-p-many': () => { set('decay-mode', 'nuclide'); set('decay-n0', 2500); set('decay-half', 3); },
        'decay-p-dice': () => { set('decay-mode', 'dice'); set('decay-n0', 100); },
        'decay-p-c14': () => { set('decay-mode', 'c14'); set('decay-n0', 1000); set('decay-frac', 25); }
      };
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); mark(id); syncVisibility(api); cfgKey = ''; api.redraw(); });
      }
      api.$('decay-again').addEventListener('click', () => {
        if (run && run.steps > 0) { prev.push({ hist: run.hist, half: run.half }); if (prev.length > 6) prev.shift(); }
        run = null; api.redraw();
      });
      for (const id of ['decay-mode', 'decay-n0', 'decay-half']) {
        api.$(id).addEventListener('input', () => { mark(null); syncVisibility(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncVisibility(api); });
      }
      syncVisibility(api);
    },

    playback(api) { return api.number('decay-speed'); },

    reset() {
      if (run && run.steps > 0) { prev.push({ hist: run.hist, half: run.half }); if (prev.length > 6) prev.shift(); }
      run = null; lastApiTime = 0;
    },

    draw(api) {
      const cfg = config(api);
      const key = [cfg.mode, cfg.N0, cfg.half].join('|');
      if (key !== cfgKey) { cfgKey = key; run = null; prev = []; }
      const now = api.time;
      if (now < lastApiTime) {
        if (run && run.steps > 0) { prev.push({ hist: run.hist, half: run.half }); if (prev.length > 6) prev.shift(); }
        run = null;
      }
      const dtReal = Math.max(0, Math.min(0.1, now - lastApiTime));
      lastApiTime = now;
      if (!run) run = newRun(cfg);
      const R = run;
      if (!R.done) {
        R.t = Math.min(cfg.tMax, R.t + dtReal * cfg.rate);
        while (!R.done && (R.steps + 1) * cfg.dt <= R.t + 1e-9) stepRun(cfg, R);
        if (R.done) R.t = R.steps * cfg.dt;
      }

      api.setText('decay-half-out', `${api.number('decay-half').toFixed(1)} s`);
      api.setText('decay-frac-out', `${api.number('decay-frac').toFixed(0)}%`);
      api.setText('decay-speed-out', `${api.number('decay-speed').toFixed(2)}x`);

      // ---------- 數值卡 ----------
      const tStep = R.steps * cfg.dt;     // 最近一次更新的時刻
      const Nth = cfg.N0 * Math.exp(-cfg.lambda * tStep);
      api.$('decay-b1').innerHTML = `剩餘 N = ${R.N} / ${cfg.N0}（${(R.N / cfg.N0 * 100).toFixed(1)}%）<small>理論 ${cfg.mode === 'dice' ? api.math('N_0(5/6)^n') : cfg.mode === 'coin' ? api.math('N_0(1/2)^n') : api.math('N_0e^{-\\lambda t}')} = ${Nth.toFixed(1)}　漲落約 ${api.math('\\sqrt{N}')} = ${Math.sqrt(Math.max(1, Nth)).toFixed(1)}</small>`;
      if (cfg.mode === 'dice') {
        api.$('decay-b2').innerHTML = `半衰期 T½ = ${cfg.half.toFixed(2)} 次<small>每次 p = 1/6；${api.math('T_{1/2}=\\dfrac{\\ln 2}{\\ln(6/5)}')}</small>`;
      } else if (cfg.mode === 'coin') {
        api.$('decay-b2').innerHTML = `半衰期 T½ = 1 次<small>每次 p = 1/2：擲一次剩一半</small>`;
      } else {
        const lam = cfg.mode === 'c14' ? `${(cfg.lambda * 1e4).toFixed(2)}×10⁻⁴ /年` : `${cfg.lambda.toFixed(3)} s⁻¹`;
        api.$('decay-b2').innerHTML = `半衰期 T½ = ${fmtT(cfg, cfg.half)}<small>${api.math('\\lambda=\\dfrac{\\ln 2}{T_{1/2}}')} = ${lam}；每步 p = λΔt = ${cfg.p.toFixed(4)}</small>`;
      }
      const binW = binWidth(cfg);
      const lastBin = R.bins.length > 1 ? R.bins.length - 2 : 0; // 最近一個完整的格
      const measured = R.bins.length > 1 ? R.bins[lastBin] : null;
      if (cfg.discrete) {
        api.$('decay-b3').innerHTML = `活性 = N p = ${(R.N * cfg.p).toFixed(1)} 個/次<small>這一次擲出被移除 ${R.bins.length ? R.bins[R.bins.length - 1] : 0} 個；${api.math('A=\\lambda N')} 的類比</small>`;
      } else if (cfg.mode === 'c14') {
        api.$('decay-b3').innerHTML = `活性 A = λN = ${(cfg.lambda * R.N).toFixed(3)} /年<small>${api.math('A=\\lambda N')}：與剩餘的 N 成正比（活體碳每克每分鐘約 15 次）</small>`;
      } else {
        api.$('decay-b3').innerHTML = `活性 A = λN = ${(cfg.lambda * R.N).toFixed(1)} s⁻¹<small>${api.math('A=\\lambda N')}；${measured !== null ? `上一格 ${binW.toFixed(1)} s 內衰變 ${measured} 個` : '單位 Bq = 每秒衰變數'}</small>`;
      }
      if (cfg.mode === 'c14') {
        const f = api.number('decay-frac') / 100;
        const age = C14 * Math.log2(1 / f);
        api.$('decay-b4').innerHTML = `年代 t = ${Math.round(age).toLocaleString('en-US')} 年<small>${api.math('t=T_{1/2}\\log_2\\dfrac{N_0}{N}')}：剩 ${(f * 100).toFixed(0)}% = ${Math.log2(1 / f).toFixed(2)} 個半衰期</small>`;
      } else {
        api.$('decay-b4').innerHTML = `${cfg.discrete ? `第 ${R.steps} 次` : `t = ${R.t.toFixed(1)} s`} = ${(tStep / cfg.half).toFixed(2)} T½<small>${api.math('N/N_0=(1/2)^{t/T_{1/2}}')} = ${Math.pow(0.5, tStep / cfg.half).toFixed(3)}</small>`;
      }

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('decay-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let gridR, ntR, aR;
      if (compact) {
        gridR = { x: 0, y: 0, w, h: Math.round(Math.min(w, h * 0.42)) };
        const rest = h - gridR.h - 12;
        ntR = { x: 4, y: gridR.h + 6, w: w - 8, h: Math.round(rest * 0.6) };
        aR = { x: 4, y: ntR.y + ntR.h + 6, w: w - 8, h: h - (ntR.y + ntR.h + 6) - 4 };
      } else {
        const gw = Math.round(Math.min(w * 0.44, h + 10));
        gridR = { x: 0, y: 0, w: gw, h };
        const gh = Math.round((h - 24) * 0.6);
        ntR = { x: gw + 8, y: 8, w: w - gw - 16, h: gh };
        aR = { x: gw + 8, y: 16 + gh, w: w - gw - 16, h: h - gh - 24 };
      }
      drawGrid(api, ctx, cfg, R, gridR, compact);
      drawNt(api, ctx, cfg, R, ntR, compact);
      drawActivity(api, ctx, cfg, R, aR, compact);
    }
  };
})();
