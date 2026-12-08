// 氣體分子運動與壓力（二維模型）。
// 單位：長度 nm、時間 ps、速度 nm/ps（= 1000 m/s）、質量 u（原子質量單位）。
//   kT/m = 0.00831446 · T / M  (nm/ps)²，M 為原子量。
// 分子：質點，與牆做彈性碰撞；可選分子間的硬球彈性碰撞（直徑 0.3 nm，佔面積極小，仍近似理想氣體）。
// 壓力（二維 = 每單位長度受力）：P = Σ(每次撞牆的動量變化 2m v⊥) ÷ (Δt × 牆的總長)。
//   換成 SI：u·(nm/ps) ÷ (ps·nm) = 1.6605×10⁻³ N/m。
// 理論：二維理想氣體 P·A = N k T（三維為 P·V = N k T）；二維平均動能 ⟨½mv²⟩ = kT（兩個自由度）。
// 速率分布：二維馬克士威－波茲曼 f(v) = (m v / kT) exp(−m v² / 2kT)。
// 熱庫：每一步把所有速度乘同一個比例，讓溫度以時間常數 τ = 20 ps 趨近設定的 T（Berendsen 恆溫法），
//   因此等溫壓縮時活塞對氣體做的功會流到熱庫，溫度維持不變。
(() => {
  const ID = 'gas';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { P: '#be123c', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', wall: '#334155', piston: '#64748b' };
  const KB_UNIT = 0.00831446;      // k/u in (nm/ps)²/K
  const P_SI_UNIT = 1.6605e-3;     // u·nm/ps per (ps·nm) → N/m
  const H = 100;                   // 盒子高度 nm
  const WMIN = 30, WMAX = 120;
  const DIAM = 0.3;                // 分子碰撞直徑 nm
  const SUB = 0.2;                 // 子步長 ps
  const PS_PER_S = 50;             // 畫面 1 秒 = 50 ps（播放速度 1x）
  const TAU_T = 20, TAU_P = 100, TAU_H = 60, PISTON_U = 0.2;
  const GASES = { He: { M: 4, name: '氦 He' }, Ne: { M: 20.18, name: '氖 Ne' }, Ar: { M: 39.95, name: '氬 Ar' } };
  const NMAX = 400;
  const NBINS = 24;

  const x = new Float64Array(NMAX), y = new Float64Array(NMAX), vx = new Float64Array(NMAX), vy = new Float64Array(NMAX);
  let n = 0, W = 80, Wtarget = 80, pistonU = 0, M = 4;
  let lastApiTime = 0, simT = 0;
  let Pema = null, cum = { imp: 0, perimT: 0, hits: 0 }, hist = new Float64Array(NBINS), histInit = false;
  let trail = [], yMaxP = 0, measureId = 0, trailLabel = null;   // trail：每個平衡狀態一個點（長時間平均）
  let hits = [];                   // 最近的撞牆位置（畫閃光）
  let ramps = [];                  // 情境自動變化：{ id, from, to, dur, t }
  let constP = null;               // 定壓模式的外界壓力（模擬單位）
  let gasKey = '';
  let initialized = false;

  function gauss() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function addParticle(T) {
    if (n >= NMAX) return;
    const s = Math.sqrt(KB_UNIT * T / M);
    x[n] = Math.random() * W; y[n] = Math.random() * H;
    vx[n] = gauss() * s; vy[n] = gauss() * s;
    n += 1;
  }
  function kineticT() {
    if (!n) return 0;
    let s = 0;
    for (let i = 0; i < n; i += 1) s += vx[i] * vx[i] + vy[i] * vy[i];
    return M * s / (2 * n) / KB_UNIT;   // ⟨½mv²⟩ = kT
  }
  function resetMeasure() { if (cum.hits) measureId += 1; cum = { imp: 0, perimT: 0, hits: 0 }; }
  function clearTrail() { trail = []; yMaxP = 0; }
  function initGas(api, N, T, Wset) {
    n = 0; W = Wset; Wtarget = Wset; pistonU = 0;
    for (let i = 0; i < N; i += 1) addParticle(T);
    Pema = null; resetMeasure(); hist.fill(0); histInit = false; hits = [];
    initialized = true;
  }

  // ---------- 一個子步 ----------
  const cellSize = 2.5;
  let grid = new Map();
  function collidePairs(dt) {
    grid.clear();
    for (let i = 0; i < n; i += 1) {
      const key = Math.floor(x[i] / cellSize) * 1000 + Math.floor(y[i] / cellSize);
      const list = grid.get(key);
      if (list) list.push(i); else grid.set(key, [i]);
    }
    const done = new Uint8Array(n);
    const d2 = DIAM * DIAM;
    for (let i = 0; i < n; i += 1) {
      if (done[i]) continue;
      const cx = Math.floor(x[i] / cellSize), cy = Math.floor(y[i] / cellSize);
      for (let a = -1; a <= 1 && !done[i]; a += 1) for (let b = -1; b <= 1 && !done[i]; b += 1) {
        const list = grid.get((cx + a) * 1000 + cy + b);
        if (!list) continue;
        for (const j of list) {
          if (j <= i || done[j]) continue;
          // 相對位置 r、相對速度 u：解 |r + u t| = d 的最早時刻
          const rx = x[j] - x[i], ry = y[j] - y[i], ux = vx[j] - vx[i], uy = vy[j] - vy[i];
          const ru = rx * ux + ry * uy;
          if (ru >= 0) continue;           // 沒有互相接近
          const uu = ux * ux + uy * uy, rr = rx * rx + ry * ry;
          const disc = ru * ru - uu * (rr - d2);
          if (disc < 0) continue;
          const tc = rr <= d2 ? 0 : (-ru - Math.sqrt(disc)) / uu;
          if (tc > dt) continue;
          // 碰撞瞬間的連心線方向，交換此方向的速度分量（等質量彈性碰撞）
          let nx = rx + ux * tc, ny = ry + uy * tc;
          const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const p = (ux * nx + uy * ny);
          const dvx = p * nx, dvy = p * ny;
          // 先修正位置，使之後 x += v_new·dt 等於「碰前走 tc、碰後走 dt − tc」
          x[i] -= dvx * tc; y[i] -= dvy * tc; x[j] += dvx * tc; y[j] += dvy * tc;
          vx[i] += dvx; vy[i] += dvy; vx[j] -= dvx; vy[j] -= dvy;
          done[i] = 1; done[j] = 1;
          break;
        }
      }
    }
  }
  function substep(dt, collide, Ttarget) {
    if (collide) collidePairs(dt);
    // 活塞移動（速度上限 PISTON_U）
    const dW = Math.max(-PISTON_U * dt, Math.min(PISTON_U * dt, Wtarget - W));
    pistonU = dW / dt;
    W += dW;
    let imp = 0, count = 0;
    for (let i = 0; i < n; i += 1) {
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
      if (x[i] < 0) { x[i] = -x[i]; imp += 2 * M * Math.abs(vx[i]); vx[i] = Math.abs(vx[i]); count += 1; flash(0, y[i]); }
      if (x[i] > W) {
        // 移動的活塞：相對活塞彈性反彈 v' = 2u − v
        const v0 = vx[i];
        const v1 = 2 * pistonU - v0;
        if (v1 < 0) { imp += M * (v0 - v1); vx[i] = v1; count += 1; flash(W, y[i]); }
        x[i] = Math.min(2 * W - x[i], W);
      }
      if (y[i] < 0) { y[i] = -y[i]; imp += 2 * M * Math.abs(vy[i]); vy[i] = Math.abs(vy[i]); count += 1; flash(x[i], 0); }
      if (y[i] > H) { y[i] = 2 * H - y[i]; imp += 2 * M * Math.abs(vy[i]); vy[i] = -Math.abs(vy[i]); count += 1; flash(x[i], H); }
    }
    // 熱庫
    const T = kineticT();
    if (T > 0) {
      const lam = Math.sqrt(Math.max(0.5, 1 + dt / TAU_T * (Ttarget / T - 1)));
      for (let i = 0; i < n; i += 1) { vx[i] *= lam; vy[i] *= lam; }
    }
    simT += dt;
    return { imp, count };
  }
  function flash(fx, fy) {
    if (hits.length > 260) hits.shift();
    hits.push({ x: fx, y: fy, t: simT });
  }

  // ---------- 顏色：依速率 ----------
  const STOPS = [[0, [37, 99, 235]], [0.3, [8, 145, 178]], [0.5, [101, 163, 13]], [0.68, [202, 138, 4]], [0.84, [234, 88, 12]], [1, [190, 18, 60]]];
  function speedColor(f) {
    f = Math.max(0, Math.min(1, f));
    for (let i = 1; i < STOPS.length; i += 1) {
      if (f <= STOPS[i][0]) {
        const [f0, c0] = STOPS[i - 1], [f1, c1] = STOPS[i];
        const u = (f - f0) / (f1 - f0);
        return `rgb(${c0.map((c, k) => Math.round(c + (c1[k] - c) * u)).join(',')})`;
      }
    }
    return 'rgb(190,18,60)';
  }
  function vAxisOf() {   // 速率軸上限（m/s）：氦 4000，較重的氣體依 1/√M 縮小
    const raw = 4000 * Math.sqrt(4 / M);
    return raw > 2500 ? 4000 : raw > 1500 ? 2000 : 1500;
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, tx, ty, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, tx, ty);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceCeil(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }

  function drawBox(api, ctx, r, Ttarget, compact) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const top = compact ? 46 : 54;
    const k = Math.min((r.w - (compact ? 56 : 70)) / (WMAX + 12), (r.h - top - (compact ? 40 : 90)) / H);
    const bx = r.x + (compact ? 30 : 36), by = r.y + top;
    const X = v => bx + v * k, Y = v => by + (H - v) * k;
    // 可用範圍外（活塞右側）
    ctx.fillStyle = '#eef2f7';
    ctx.fillRect(X(W), Y(H), X(WMAX) - X(W) + 10, H * k);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(X(0), Y(H), W * k, H * k);
    // 撞牆閃光
    for (const hp of hits) {
      const age = (simT - hp.t) / 12;
      if (age > 1) continue;
      ctx.globalAlpha = 0.65 * (1 - age);
      ctx.fillStyle = C.P;
      ctx.beginPath(); ctx.arc(X(hp.x), Y(hp.y), 3 + 4 * age, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 分子
    const vAxis = vAxisOf() / 1000;
    const rad = compact ? 2.6 : 3.6;
    for (let i = 0; i < n; i += 1) {
      ctx.fillStyle = speedColor(Math.hypot(vx[i], vy[i]) / vAxis);
      ctx.beginPath(); ctx.arc(X(Math.min(x[i], W)), Y(y[i]), rad, 0, 2 * Math.PI); ctx.fill();
    }
    // 牆
    ctx.strokeStyle = C.wall; ctx.lineWidth = 5; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(X(WMAX) + 12, Y(H)); ctx.lineTo(X(0), Y(H)); ctx.lineTo(X(0), Y(0)); ctx.lineTo(X(WMAX) + 12, Y(0)); ctx.stroke();
    // 活塞與連桿
    ctx.fillStyle = C.piston;
    ctx.fillRect(X(W), Y(H) + 2, 9, H * k - 4);
    ctx.fillRect(X(W) + 9, Y(H / 2) - 4, X(WMAX) + 30 - X(W), 8);
    ctx.fillStyle = '#334155';
    ctx.fillRect(Math.min(r.x + r.w - 12, X(WMAX) + 30), Y(H / 2) - 16, 8, 32);
    // 尺寸
    const yb = Y(0) + 16;
    api.strokeSegment(ctx, { x: X(0), y: yb }, { x: X(W), y: yb }, C.axis, 1);
    text(ctx, `寬 ${W.toFixed(0)} nm`, (X(0) + X(W)) / 2, yb + (compact ? 12 : 13), C.axis, 13, 'center');
    ctx.save(); ctx.translate(X(0) - 14, Y(H / 2)); ctx.rotate(-Math.PI / 2); text(ctx, `高 ${H} nm`, 0, 0, C.axis, 13, 'center'); ctx.restore();
    // 標題
    text(ctx, compact ? '二維模型：PA = NkT（對應 PV = NkT）' : '二維模型：分子只在平面上運動，PA = NkT 對應三維的 PV = NkT', r.x + 14, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    text(ctx, compact ? `分子放大顯示；1 s = ${PS_PER_S} ps` : `分子大小放大顯示；時間放慢：畫面 1 秒 = ${PS_PER_S} ps（1 ps = 10⁻¹² s）`, r.x + 14, r.y + 34, C.axis, 13);
    if (constP !== null) api.drawSceneLabel(ctx, X(0) + 8, Y(H) + 16, '活塞自由移動：外壓固定（定壓）', 'left');
    if (!compact) text(ctx, '紅色閃光：分子撞牆，牆受到衝量 2mv⊥', X(0) - 20, Y(0) + 76, C.P, 13, 'left');
    return Y(0);
  }

  function drawHist(api, ctx, r, Tgas, compact) {
    panel(ctx, r);
    const L = r.x + 46, R = r.x + r.w - 14, Tp = r.y + 34, B = r.y + r.h - 34;
    const vAxis = vAxisOf();
    text(ctx, compact ? '速率分布（黑線：馬克士威－波茲曼）' : '速率分布（長條：模擬；曲線：二維馬克士威－波茲曼）', r.x + 12, r.y + 16, C.ink, compact ? 13 : 14, 'left', 'middle', 'bold ');
    const dv = vAxis / NBINS;
    // 理論曲線：每個區間預期分子數 N f(v) Δv
    const kTm = KB_UNIT * Tgas / M * 1e6; // (m/s)²
    const fN = v => n * (v / kTm) * Math.exp(-v * v / (2 * kTm)) * dv;
    const peak = Math.max(n * Math.exp(-0.5) / Math.sqrt(kTm) * dv, ...hist);
    const yStep = niceCeil(Math.max(1, peak * 1.15) / 4);
    const yMax = yStep * 4;
    const SX = v => L + (R - L) * v / vAxis, SY = c => B - (B - Tp) * c / yMax;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const c = yMax * i / 4, yy = Math.round(SY(c)) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke();
      text(ctx, c.toFixed(yStep < 1 ? 1 : 0), L - 6, yy, C.axis, 12, 'right');
    }
    const vStep = vAxis / (vAxis === 1500 ? (compact ? 3 : 6) : (compact ? 4 : 8));
    for (let v = 0; v <= vAxis + 1e-6; v += vStep) {
      const xx = Math.round(SX(v)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xx, Tp); ctx.lineTo(xx, B); ctx.stroke();
      text(ctx, v.toFixed(0), xx, B + 12, C.axis, 12, 'center');
    }
    text(ctx, 'v（m/s）', R, B + 26, C.axis, 13, 'right');
    text(ctx, '分子數', L, B + 26, C.axis, 13, 'left');
    for (let b = 0; b < NBINS; b += 1) {
      ctx.fillStyle = speedColor((b + 0.5) / NBINS);
      ctx.globalAlpha = 0.75;
      ctx.fillRect(SX(b * dv) + 1, SY(hist[b]), SX(dv) - L - 2, B - SY(hist[b]));
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 160; i += 1) { const v = vAxis * i / 160; const yy = SY(fN(v)); if (i) ctx.lineTo(SX(v), yy); else ctx.moveTo(SX(v), yy); }
    ctx.stroke();
    // v_p、v_rms 標記
    const vp = Math.sqrt(kTm), vrms = Math.sqrt(2 * kTm);
    api.strokeSegment(ctx, { x: SX(vp), y: Tp }, { x: SX(vp), y: B }, C.ink, 1, [4, 4]);
    api.strokeSegment(ctx, { x: SX(vrms), y: Tp }, { x: SX(vrms), y: B }, '#7c3aed', 1, [4, 4]);
    text(ctx, `最可能 ${vp.toFixed(0)}`, SX(vp) - 4, Tp + 10, C.ink, 13, 'right');
    text(ctx, `v_rms ${vrms.toFixed(0)}`, SX(vrms) + 4, Tp + 28, '#7c3aed', 13, 'left');
  }

  function drawPA(api, ctx, r, Ttarget, Tgas, compact) {
    panel(ctx, r);
    const L = r.x + 50, R = r.x + r.w - 14, Tp = r.y + 34, B = r.y + r.h - 34;
    text(ctx, compact ? '壓力 P 對 面積 A' : '壓力 P 對 面積 A（紅點：每個平衡狀態的測量值；虛線：等溫線 P = NkT/A）', r.x + 12, r.y + 16, C.ink, compact ? 13 : 14, 'left', 'middle', 'bold ');
    const Amax = WMAX * H * 1.04;
    const Pth = n * Tgas / (W * H) * 13.80649; // μN/m
    let need = Math.max(Pth, ...trail.map(p => p.P), Pema || 0) * 1.25;
    if (need > yMaxP || need < yMaxP * 0.35) yMaxP = 4 * niceCeil(need / 4);
    const yMax = yMaxP;
    const SX = a => L + (R - L) * a / Amax, SY = p => B - (B - Tp) * p / yMax;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const p = yMax * i / 4, yy = Math.round(SY(p)) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke();
      text(ctx, p.toFixed(yMax < 20 ? 1 : 0), L - 6, yy, C.axis, 12, 'right');
    }
    for (let a = 0; a <= Amax; a += compact ? 4000 : 2000) {
      const xx = Math.round(SX(a)) + 0.5;
      ctx.beginPath(); ctx.moveTo(xx, Tp); ctx.lineTo(xx, B); ctx.stroke();
      text(ctx, a.toFixed(0), xx, B + 12, C.axis, 12, 'center');
    }
    text(ctx, 'A（nm²）', R, B + 26, C.axis, 13, 'right');
    text(ctx, 'P（μN/m）', L - 44, B + 26, C.axis, 13, 'left');
    // 等溫線
    ctx.save(); ctx.beginPath(); ctx.rect(L, Tp, R - L, B - Tp); ctx.clip();
    ctx.setLineDash([6, 5]); ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i <= 120; i += 1) {
      const a = WMIN * H * 0.6 + (Amax - WMIN * H * 0.6) * i / 120;
      const p = n * Ttarget / a * 13.80649;
      if (i) ctx.lineTo(SX(a), SY(p)); else ctx.moveTo(SX(a), SY(p));
    }
    ctx.stroke(); ctx.setLineDash([]);
    if (constP !== null) {
      const pe = constP * P_SI_UNIT * 1e6; // μN/m
      api.strokeSegment(ctx, { x: L, y: SY(pe) }, { x: R, y: SY(pe) }, C.P, 1.2, [3, 4]);
    }
    // 紀錄點
    trail.forEach((p, i) => {
      ctx.globalAlpha = 0.25 + 0.75 * (i + 1) / trail.length;
      ctx.fillStyle = C.P;
      ctx.beginPath(); ctx.arc(SX(p.A), SY(p.P), 4.5, 0, 2 * Math.PI); ctx.fill();
      if (trailLabel && trail.length <= 8) {
        ctx.globalAlpha = 1;
        const lab = trailLabel === 'T' ? `${p.T.toFixed(0)} K` : `N = ${p.N}`;
        if (trailLabel === 'T' && constP !== null) text(ctx, lab, SX(p.A), SY(p.P) - 14, C.P, 13, 'center');
        else text(ctx, lab, SX(p.A) + 10, SY(p.P), C.P, 13, 'left');
      }
    });
    ctx.globalAlpha = 1;
    if (Pema !== null) {
      const Pd = cum.hits >= 150 ? cum.imp / cum.perimT * P_SI_UNIT * 1e6 : Pema;
      ctx.fillStyle = C.P; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(SX(W * H), SY(Pd), 6.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    const la = Math.min(Amax * 0.97, WMIN * H * 1.4);
    const lp = n * Ttarget / la * 13.80649;
    if (SY(lp) > Tp + 10) text(ctx, `T = ${Ttarget.toFixed(0)} K`, SX(la) + 8, SY(lp) - 2, C.ink, 13, 'left');
  }

  // ---------- 情境自動變化 ----------
  function runRamps(api, dt) {
    ramps = ramps.filter(rp => {
      // 分段改變：每段先在 move ps 內改到下一個值，再保持 hold ps 讓氣體達到平衡、量壓力
      const stage = rp.move + rp.hold, dur = rp.steps * stage;
      rp.t = Math.min(dur, rp.t + dt);
      const tt = Math.max(0, rp.t);
      const k = Math.min(rp.steps - 1, Math.floor(tt / stage));
      const frac = Math.min(1, (tt - k * stage) / rp.move);
      rp.moving = rp.t >= 0 && frac < 1;
      const el = api.$(rp.id);
      const step = Number(el.step) || 1;
      const v = rp.from + (rp.to - rp.from) * (k + frac) / rp.steps;
      el.value = String(Math.round(v / step) * step);
      return rp.t < dur;
    });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>氣體分子運動與壓力</h2>
  <p class="module-copy">氣體壓力來自大量分子撞擊器壁：每次撞擊使器壁受到衝量 <span data-latex="2mv_\perp"></span>，單位時間、單位長度的總衝量就是壓力。這裡用二維盒子模擬，<span data-latex="PA=NkT"></span> 是三維理想氣體定律 <span data-latex="PV=NkT"></span> 的二維版本。</p></div>
  <div class="legend" aria-label="氣體分子圖例">
    <span class="blue"><i class="dot"></i>慢的分子</span>
    <span class="yellow"><i class="dot"></i>中等</span>
    <span class="red"><i class="dot"></i>快的分子／撞牆</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="gas-b1">測量壓力<small></small></div>
  <div class="badge" id="gas-b2">理論壓力<small></small></div>
  <div class="badge" id="gas-b3">溫度<small></small></div>
  <div class="badge" id="gas-b4">波茲曼常數<small></small></div>
</div>
<div class="plot-wrap"><canvas id="gas-canvas" role="img" aria-label="二維盒子內的氣體分子動畫，右邊是活塞；旁邊是速率分布長條圖與馬克士威－波茲曼曲線，以及壓力對面積的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="gas-T">溫度 T（熱庫）：<span id="gas-T-out">300 K</span></label>
    <input id="gas-T" type="range" min="100" max="600" step="10" value="300"></div>
  <div class="control"><label for="gas-N">分子數 N：<span id="gas-N-out">150</span></label>
    <input id="gas-N" type="range" min="20" max="400" step="10" value="150"></div>
  <div class="control"><label for="gas-W">盒子寬度（活塞位置）：<span id="gas-W-out">80 nm</span></label>
    <input id="gas-W" type="range" min="30" max="120" step="1" value="80"></div>
  <div class="control"><label for="gas-kind">氣體</label>
    <select id="gas-kind"><option value="He" selected>氦 He（4 u）</option><option value="Ne">氖 Ne（20 u）</option><option value="Ar">氬 Ar（40 u）</option></select></div>
  <div class="control"><label for="gas-speed">播放速度：<span id="gas-speed-out">1.00x</span></label>
    <input id="gas-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="gas-p-heat">等體積加熱</button>
  <button type="button" class="preset" id="gas-p-boyle">等溫壓縮（波以耳定律）</button>
  <button type="button" class="preset" id="gas-p-charles">等壓加熱（查理定律）</button>
  <button type="button" class="preset" id="gas-p-more">增加分子數</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="gas-free">活塞自由移動（外壓固定＝定壓）</label>
  <label class="check"><input type="checkbox" id="gas-collide" checked>分子互相碰撞</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看盒子：每個紅色閃光是一次撞牆，分子撞牆時垂直牆的速度反向，牆受到衝量 2mv⊥。把一段時間內所有衝量加起來，除以時間與牆的總長，就是壓力；第一張卡的測量值和第二張卡的理論值 NkT/A 吻合，撞擊次數越多越接近。</p>
  <p><strong>三個定律：</strong>「等體積加熱」：T 變大，分子變快（顏色變暖），每次撞得更用力也更頻繁，P ∝ T。「等溫壓縮」：面積變小，撞牆更頻繁，P ∝ 1/A，紅點沿著虛線等溫線走（波以耳定律）。「等壓加熱」：活塞自由移動，加熱後活塞被推出去，A ∝ T（查理定律）。「增加分子數」：P ∝ N。</p>
  <p><strong>強調：</strong>速率分布不是每個分子都一樣快，而是一個分布；溫度只決定平均動能（二維 ⟨½mv²⟩ = kT，三維為 3/2 kT）。換成較重的氬，分子變慢，但同樣 N、T、A 的壓力完全相同：PA/(NT) 永遠等於波茲曼常數 k。這是二維模型，真實氣體在三維中 PV = NkT。</p>
</section>
<style>#gas-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#gas-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const mark = id => document.querySelectorAll('#panel-gas .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      const start = (N, T, Wv, free) => {
        set('gas-N', N); set('gas-T', T); set('gas-W', Wv);
        api.$('gas-free').checked = free;
        initGas(api, N, T, Wv);
        constP = free ? n * KB_UNIT * T / (W * H) : null; // P = NkT/A（模擬單位：u·(nm/ps)²/nm²）
        clearTrail();
      };
      const slow = () => Math.sqrt(GASES[api.$('gas-kind').value].M / 4);
      const presets = {
        // 保持時間依分子速率調整（重的分子較慢，撞牆次數較少，需要較久才量得準）
        'gas-p-heat': () => { start(150, 150, 80, false); trailLabel = 'T'; ramps = [{ id: 'gas-T', from: 150, to: 550, steps: 4, move: 60, hold: 200 * slow(), t: -200 }]; },
        'gas-p-boyle': () => { start(150, 300, 120, false); trailLabel = null; ramps = [{ id: 'gas-W', from: 120, to: 36, steps: 6, move: 90, hold: 180 * slow(), t: -200 }]; },
        'gas-p-charles': () => { start(150, 150, 40, true); trailLabel = 'T'; ramps = [{ id: 'gas-T', from: 150, to: 420, steps: 3, move: 60, hold: 400 * slow(), t: -200 }]; },
        'gas-p-more': () => { start(60, 300, 80, false); trailLabel = 'N'; ramps = [{ id: 'gas-N', from: 60, to: 360, steps: 5, move: 20, hold: 200 * slow(), t: -200 }]; }
      };
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); mark(id); api.redraw(); });
      }
      for (const id of ['gas-T', 'gas-N', 'gas-W']) {
        api.$(id).addEventListener('input', () => { ramps = ramps.filter(rp => rp.id !== id); mark(null); trailLabel = null; if (id === 'gas-W' && constP !== null) { api.$('gas-free').checked = false; constP = null; } });
      }
      api.$('gas-free').addEventListener('change', () => {
        constP = api.$('gas-free').checked ? n * KB_UNIT * kineticT() / (W * H) : null;
        mark(null);
      });
      api.$('gas-kind').addEventListener('change', () => mark(null));
    },

    playback(api) { return api.number('gas-speed'); },

    reset(api) {
      initGas(api, api.number('gas-N'), api.number('gas-T'), api.number('gas-W'));
      if (constP !== null) constP = n * KB_UNIT * api.number('gas-T') / (W * H);
      clearTrail(); ramps = []; lastApiTime = 0;
    },

    draw(api) {
      const kind = api.$('gas-kind').value;
      if (!initialized) { M = GASES[kind].M; gasKey = kind; initGas(api, api.number('gas-N'), api.number('gas-T'), api.number('gas-W')); }
      if (kind !== gasKey) {
        // 換氣體：保持溫度，速度依 1/√M 縮放
        const f = Math.sqrt(M / GASES[kind].M);
        for (let i = 0; i < n; i += 1) { vx[i] *= f; vy[i] *= f; }
        M = GASES[kind].M; gasKey = kind; hist.fill(0); histInit = false; resetMeasure();
      }
      const now = api.time;
      if (now < lastApiTime) lastApiTime = now;
      const dtReal = Math.max(0, Math.min(0.05, now - lastApiTime));
      lastApiTime = now;
      const dtSim = dtReal * PS_PER_S;
      runRamps(api, dtSim);

      const Ttarget = api.number('gas-T');
      const Nset = api.number('gas-N');
      if (Nset !== n) {
        if (Nset > n) { const Tn = kineticT() || Ttarget; while (n < Nset) addParticle(Tn); } else n = Nset;
        resetMeasure();
      }
      if (constP === null) Wtarget = api.number('gas-W');

      // ---------- 積分 ----------
      const collide = api.$('gas-collide').checked;
      let imp = 0, count = 0, left = dtSim;
      const perim0 = 2 * (W + H);
      while (left > 1e-9) {
        const h = Math.min(SUB, left);
        if (constP !== null) {
          // 自由活塞：氣體壓力（由動能，P = E_k/A）大於外壓就往外推，小於就被推回
          const Pk = n * KB_UNIT * kineticT() / (W * H);
          Wtarget = Math.max(WMIN, Math.min(WMAX, W * (1 + (Pk - constP) / constP * h / 30)));
        }
        const r = substep(h, collide, Ttarget);
        imp += r.imp; count += r.count; left -= h;
      }
      if (constP !== null) api.$('gas-W').value = String(Math.round(W));
      const Tgas = kineticT();
      const perim = (perim0 + 2 * (W + H)) / 2;
      if (dtSim > 0) {
        const Pinst = imp / (dtSim * perim) * P_SI_UNIT * 1e6; // μN/m
        Pema = Pema === null ? n * Tgas / (W * H) * 13.80649 : Pema + (Pinst - Pema) * Math.min(1, dtSim / TAU_P);
        // 平衡時才累積長時間平均
        const steady = !ramps.some(rp => rp.moving) && Math.abs(Tgas / Ttarget - 1) < 0.01 &&
          (constP !== null ? Math.abs(pistonU) < 0.02 : Math.abs(W - Wtarget) < 0.05);
        if (steady) { cum.imp += imp; cum.perimT += perim * dtSim; cum.hits += count; } else resetMeasure();
        // 速率分布（時間平均）
        const vAxis = vAxisOf() / 1000, counts = new Float64Array(NBINS);
        for (let i = 0; i < n; i += 1) { const b = Math.floor(Math.hypot(vx[i], vy[i]) / vAxis * NBINS); if (b < NBINS) counts[b] += 1; }
        const a = histInit ? Math.min(1, dtSim / TAU_H) : 1;
        for (let b = 0; b < NBINS; b += 1) hist[b] += (counts[b] - hist[b]) * a;
        histInit = true;
        if (steady && cum.hits >= 100) {
          const Pc = cum.imp / cum.perimT * P_SI_UNIT * 1e6;
          const last = trail[trail.length - 1];
          if (last && last.id === measureId) { last.P = Pc; last.A = W * H; }
          else { trail.push({ A: W * H, P: Pc, id: measureId, T: Ttarget, N: n }); if (trail.length > 60) trail.shift(); }
        }
      }

      // ---------- 輸出 ----------
      api.setText('gas-T-out', `${Ttarget.toFixed(0)} K`);
      api.setText('gas-N-out', String(n));
      api.setText('gas-W-out', `${W.toFixed(0)} nm`);
      api.setText('gas-speed-out', `${api.number('gas-speed').toFixed(2)}x`);
      const A = W * H;
      const Pth = n * Tgas / A * 13.80649;
      const useCum = cum.perimT > 0 && cum.hits > 200;
      const Pmeas = useCum ? cum.imp / cum.perimT * P_SI_UNIT * 1e6 : (Pema || Pth);
      api.$('gas-b1').innerHTML = `測量 P = ${Pmeas.toFixed(1)} μN/m<small>${api.math('P=\\dfrac{\\sum 2mv_\\perp}{\\Delta t\\times\\text{周長}}')}　${useCum ? `平均 ${cum.hits} 次撞擊` : '變化中（近 100 ps 平均）'}</small>`;
      const diff = (Pmeas / Pth - 1) * 100;
      api.$('gas-b2').innerHTML = `理論 P = ${Pth.toFixed(1)} μN/m<small>${api.math('P=\\dfrac{NkT}{A}')}（二維）；三維 ${api.math('PV=NkT')}　差 ${Math.abs(diff) < 0.05 ? '' : diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(1)}%</small>`;
      const vrms = Math.sqrt(2 * KB_UNIT * Tgas / M) * 1000;
      api.$('gas-b3').innerHTML = `氣體溫度 T = ${Tgas.toFixed(0)} K<small>${api.math('\\langle\\tfrac12mv^2\\rangle=kT')}（二維，兩個自由度）；${api.math('v_{\\rm rms}')} = ${vrms.toFixed(0)} m/s</small>`;
      const kMeas = Pmeas * 1e-6 * A * 1e-18 / (n * Tgas);
      api.$('gas-b4').innerHTML = `PA/(NT) = ${(kMeas * 1e23).toFixed(2)}×10⁻²³ J/K<small>= 波茲曼常數 k = 1.38×10⁻²³ J/K；N = ${n}，A = ${A.toFixed(0)} nm²</small>`;

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('gas-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let boxR, histR, paR;
      if (compact) {
        const bh = Math.round((w - 56) / (WMAX + 12) * H + 46 + 40);
        boxR = { x: 0, y: 0, w, h: bh };
        const rest = h - bh - 12;
        histR = { x: 4, y: bh + 6, w: w - 8, h: Math.round(rest * 0.48) };
        paR = { x: 4, y: histR.y + histR.h + 6, w: w - 8, h: h - (histR.y + histR.h + 6) - 4 };
      } else {
        const lw = Math.round(w * 0.53);
        boxR = { x: 0, y: 0, w: lw, h };
        const gh = (h - 24) / 2;
        histR = { x: lw + 8, y: 8, w: w - lw - 16, h: gh };
        paR = { x: lw + 8, y: 16 + gh, w: w - lw - 16, h: gh };
      }
      const boxBottom = drawBox(api, ctx, boxR, Ttarget, compact);
      if (!compact) {
        // 溫度計式的簡短讀數
        const yb = Math.min(boxR.h - 30, boxBottom + 52);
        text(ctx, `${GASES[kind].name}　N = ${n}　T = ${Tgas.toFixed(0)} K　A = ${A.toFixed(0)} nm²`, 16, yb, C.ink, 14, 'left', 'middle', 'bold ');
        // 速率色條
        const gx = boxR.w - 250, gw = 130;
        for (let i = 0; i < gw; i += 1) { ctx.fillStyle = speedColor(i / gw); ctx.fillRect(gx + i, yb - 6, 1, 12); }
        text(ctx, '慢', gx - 6, yb, C.axis, 13, 'right');
        text(ctx, `快（${vAxisOf()} m/s）`, gx + gw + 6, yb, C.axis, 13, 'left');
      }
      drawHist(api, ctx, histR, Tgas, compact);
      drawPA(api, ctx, paR, Ttarget, Tgas, compact);
    }
  };
})();
