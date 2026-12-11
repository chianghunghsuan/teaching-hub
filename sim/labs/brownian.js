// 布朗運動與擴散。
// 布朗運動：二維盒子（週期邊界）裡有大量小分子（理想氣體，彼此不碰撞）與數顆大微粒。
//   小分子與大微粒做真正的彈性碰撞（沿連心線交換動量），大微粒之間也彈性碰撞。
//   大微粒受到來自四面八方、不平衡的撞擊而隨機漫步：短時間像直線運動，長時間 ⟨r²⟩ = 4Dt（二維）。
//   這是「稀薄氣體中的微粒」：阻力係數 ζ ∝ R·n·√(mkT)，D = kT/ζ ∝ √T / R —— 溫度越高越快、微粒越大越慢。
//   （液體中的花粉則是 D = kT/(6πηR)，趨勢相同。）微粒質量 M ∝ R²（二維、密度固定），且比真實情形輕很多，方便觀察。
// 擴散：染料分子受水分子撞擊而隨機漫步（以隨機步伐模擬，水分子不畫出），D ∝ T/R。
//   隔板抽掉後濃度剖面逐漸變平；理論曲線為兩端反射邊界的擴散方程解：
//   c(x,t) = ½ + Σ (2/nπ) sin(nπ/2) cos(nπx/L) e^{−D (nπ/L)² t}（以左半邊原來濃度為 1）。
(() => {
  const ID = 'brownian';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', mol: '#94a3b8', big: '#ca8a04', bigEdge: '#854d0e', trail: '#2563eb', dye: '#7c3aed', fit: '#be123c' };
  const BW = 600, BH = 400;          // 盒子（示意單位）
  const CELL = 50;                   // 1 格 = 50 單位
  const NS = 2400;                   // 小分子數
  const NB = 10;                     // 大微粒（追蹤粒子）數
  const SIG300 = 160;                // 300 K 時小分子每個速度分量的標準差（單位/秒，示意）
  const SUB = 1 / 200;               // 子步長
  const SAMPLE = 0.05;               // 記錄位置的間隔
  const BUF = 640;                   // 記錄長度（32 s）
  const NDYE = 1600, NBIN = 30, D0 = 600;

  // ---------- 小工具 ----------
  function gauss() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  const wrap = (v, L) => v - Math.floor(v / L) * L;
  const mimg = (d, L) => d - L * Math.round(d / L);
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tagText(ctx, s, x, y, color, align = 'left', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
    return tw;
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceCeil(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const m = v / p;
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(k => m <= k + 1e-9) * p;
  }

  // ---------- 布朗運動的狀態 ----------
  const sx = new Float64Array(NS), sy = new Float64Array(NS), svx = new Float64Array(NS), svy = new Float64Array(NS);
  const bx = new Float64Array(NB), by = new Float64Array(NB), bvx = new Float64Array(NB), bvy = new Float64Array(NB);
  const hx = new Float64Array(NB * BUF), hy = new Float64Array(NB * BUF);   // 位置紀錄（未折回的座標）
  let hHead = 0, hCount = 0, sampleClock = 0;
  let curT = 300, curR = 12, bigM = 36, simTime = 0, initB = false;
  let hits0 = 0, hitClock = 0, hitRate = 0;
  let msd = null, msdClock = 0, ghosts = [], fitD = null;
  const sigOf = T => SIG300 * Math.sqrt(T / 300);
  const massOf = R => 0.12 * R * R;   // 以小分子質量 m 為單位

  function placeBig() {
    // 大微粒彼此分開放
    for (let i = 0; i < NB; i += 1) {
      for (let tries = 0; tries < 200; tries += 1) {
        const x = BW * (0.1 + 0.8 * Math.random()), y = BH * (0.1 + 0.8 * Math.random());
        let ok = true;
        for (let j = 0; j < i; j += 1) if (Math.hypot(mimg(x - bx[j], BW), mimg(y - by[j], BH)) < 4 * curR + 40) ok = false;
        if (ok || tries === 199) { bx[i] = x; by[i] = y; break; }
      }
    }
  }
  function thermalizeBig() {
    const s = sigOf(curT) / Math.sqrt(bigM);
    for (let i = 0; i < NB; i += 1) { bvx[i] = gauss() * s; bvy[i] = gauss() * s; }
  }
  function clearHistory() { hHead = 0; hCount = 0; sampleClock = 0; msd = null; fitD = null; msdClock = 0; recordSample(); }
  function initBrownian(T, R) {
    curT = T; curR = R; bigM = massOf(R);
    const s = sigOf(T);
    placeBig();
    for (let j = 0; j < NS; j += 1) {
      let x, y, ok;
      do {
        x = Math.random() * BW; y = Math.random() * BH; ok = true;
        for (let i = 0; i < NB; i += 1) if (Math.hypot(mimg(x - bx[i], BW), mimg(y - by[i], BH)) < curR + 2) { ok = false; break; }
      } while (!ok);
      sx[j] = x; sy[j] = y; svx[j] = gauss() * s; svy[j] = gauss() * s;
    }
    thermalizeBig();
    simTime = 0; hits0 = 0; hitClock = 0; hitRate = 0;
    clearHistory();
    initB = true;
  }
  function recordSample() {
    for (let i = 0; i < NB; i += 1) { hx[i * BUF + hHead] = bx[i]; hy[i * BUF + hHead] = by[i]; }
    hHead = (hHead + 1) % BUF; hCount = Math.min(BUF, hCount + 1);
  }
  function stepBrownian(dt) {
    const R = curR, M = bigM;
    const mu = 2 / (1 + M);                       // 小分子（m = 1）與微粒碰撞的衝量係數 2mM/(m+M) ÷ m ÷ M
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(SUB, left);
      left -= h;
      for (let j = 0; j < NS; j += 1) {
        sx[j] += svx[j] * h; sy[j] += svy[j] * h;
        if (sx[j] < 0) sx[j] += BW; else if (sx[j] >= BW) sx[j] -= BW;
        if (sy[j] < 0) sy[j] += BH; else if (sy[j] >= BH) sy[j] -= BH;
      }
      for (let i = 0; i < NB; i += 1) {
        bx[i] += bvx[i] * h; by[i] += bvy[i] * h;
        const cxw = wrap(bx[i], BW), cyw = wrap(by[i], BH);
        const R2 = R * R;
        for (let j = 0; j < NS; j += 1) {
          let dx = sx[j] - cxw;
          if (dx > BW / 2) dx -= BW; else if (dx < -BW / 2) dx += BW;
          if (dx > R || dx < -R) continue;
          let dy = sy[j] - cyw;
          if (dy > BH / 2) dy -= BH; else if (dy < -BH / 2) dy += BH;
          const d2 = dx * dx + dy * dy;
          if (d2 >= R2) continue;
          const d = Math.sqrt(d2) || 1e-9, nx = dx / d, ny = dy / d;
          const un = (svx[j] - bvx[i]) * nx + (svy[j] - bvy[i]) * ny;
          if (un >= 0) continue;                     // 已經在分開
          // 彈性碰撞：沿連心線的相對速度反向（動量、動能守恆）
          const Jm = mu * un;                        // = 2M/(m+M) · u_n
          svx[j] -= Jm * M * nx; svy[j] -= Jm * M * ny;
          bvx[i] += Jm * nx; bvy[i] += Jm * ny;
          if (i === 0) hits0 += 1;
        }
      }
      // 大微粒之間
      for (let i = 0; i < NB; i += 1) for (let k = i + 1; k < NB; k += 1) {
        const dx = mimg(bx[k] - bx[i], BW), dy = mimg(by[k] - by[i], BH), d = Math.hypot(dx, dy);
        if (d >= 2 * R || d === 0) continue;
        const nx = dx / d, ny = dy / d;
        const un = (bvx[k] - bvx[i]) * nx + (bvy[k] - bvy[i]) * ny;
        if (un >= 0) continue;
        bvx[i] += un * nx; bvy[i] += un * ny; bvx[k] -= un * nx; bvy[k] -= un * ny;
      }
      simTime += h;
      sampleClock += h;
      if (sampleClock >= SAMPLE) { sampleClock -= SAMPLE; recordSample(); }
      hitClock += h;
    }
    if (hitClock >= 1) { hitRate = hits0 / hitClock; hits0 = 0; hitClock = 0; }
  }
  // 均方位移：對所有追蹤粒子與所有時間起點平均
  function computeMSD() {
    // 只畫到紀錄長度的一半：每個時間差都有足夠多的起點可以平均
    const nLag = Math.min(Math.floor((hCount - 1) / 2), Math.round(16 / SAMPLE));
    if (nLag < 4) { msd = null; fitD = null; return; }
    const lagStep = 2, out = [];
    const start = (hHead - hCount + BUF) % BUF;
    for (let lag = lagStep; lag <= nLag; lag += lagStep) {
      let s = 0, cnt = 0;
      const stride = Math.max(1, Math.floor((hCount - lag) / 120));
      for (let o = 0; o + lag < hCount; o += stride) {
        const a = (start + o) % BUF, b = (start + o + lag) % BUF;
        for (let i = 0; i < NB; i += 1) {
          const dx = hx[i * BUF + b] - hx[i * BUF + a], dy = hy[i * BUF + b] - hy[i * BUF + a];
          s += dx * dx + dy * dy; cnt += 1;
        }
      }
      out.push([lag * SAMPLE, s / cnt / (CELL * CELL)]);
    }
    msd = out;
    // 過原點的直線擬合（略去 1 s 以內的「直線運動」段）
    let num = 0, den = 0;
    for (const [t, v] of out) if (t >= 1) { num += t * v; den += t * t; }
    fitD = den > 0 && out[out.length - 1][0] >= 2 ? num / den / 4 : null;
  }

  // ---------- 擴散的狀態 ----------
  const dxp = new Float64Array(NDYE), dyp = new Float64Array(NDYE);
  let diffT = 0, wallOn = true, snaps = [], initD = false;
  const WALL_DELAY = 1.2;
  function initDiffusion() {
    for (let k = 0; k < NDYE; k += 1) { dxp[k] = Math.random() * BW / 2; dyp[k] = Math.random() * BH; }
    diffT = -WALL_DELAY; wallOn = true; snaps = []; initD = true;
  }
  const Ddye = (T, R) => D0 * (T / 300) * (12 / R);
  function stepDiffusion(dt, D) {
    diffT += dt;
    if (wallOn && diffT >= 0) wallOn = false;
    const s = Math.sqrt(2 * D * dt);
    for (let k = 0; k < NDYE; k += 1) {
      let x = dxp[k] + s * gauss(), y = dyp[k] + s * gauss();
      if (x < 0) x = -x; if (x > BW) x = 2 * BW - x;
      if (wallOn && x > BW / 2) x = BW - x;
      if (y < 0) y = -y; if (y > BH) y = 2 * BH - y;
      dxp[k] = Math.min(BW, Math.max(0, x)); dyp[k] = Math.min(BH, Math.max(0, y));
    }
  }
  function profile() {
    const c = new Float64Array(NBIN);
    for (let k = 0; k < NDYE; k += 1) c[Math.min(NBIN - 1, Math.floor(dxp[k] / BW * NBIN))] += 1;
    const c0 = NDYE / (NBIN / 2);           // 一開始左半邊每格的分子數
    for (let b = 0; b < NBIN; b += 1) c[b] /= c0;
    return c;
  }
  function theory(x, t, D) {
    if (t <= 0) return x < BW / 2 ? 1 : 0;
    let s = 0.5;
    for (let n = 1; n <= 80; n += 1) {
      const sn = Math.sin(n * Math.PI / 2);
      if (Math.abs(sn) < 1e-9) continue;
      s += 2 / (n * Math.PI) * sn * Math.cos(n * Math.PI * x / BW) * Math.exp(-D * Math.pow(n * Math.PI / BW, 2) * t);
    }
    return s;
  }

  // ---------- 繪圖：盒子 ----------
  function boxGeom(r) {
    const k = Math.min((r.w - 16) / BW, (r.h - 56) / BH);
    const x0 = r.x + (r.w - BW * k) / 2, y0 = r.y + 44;
    return { k, x0, y0, X: v => x0 + v * k, Y: v => y0 + v * k };
  }
  function drawGridBox(ctx, g) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(g.x0, g.y0, BW * g.k, BH * g.k);
    ctx.strokeStyle = '#eef2f7'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = CELL; x < BW; x += CELL) { ctx.moveTo(g.X(x), g.Y(0)); ctx.lineTo(g.X(x), g.Y(BH)); }
    for (let y = CELL; y < BH; y += CELL) { ctx.moveTo(g.X(0), g.Y(y)); ctx.lineTo(g.X(BW), g.Y(y)); }
    ctx.stroke();
  }
  function drawBrownianBox(api, ctx, r, showMol, showTrail, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const g = boxGeom(r);
    text(ctx, compact ? '大微粒被小分子撞得隨機運動' : '大微粒（黃）被四面八方的小分子（灰）撞擊，做無規則的布朗運動', r.x + 10, r.y + 14, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, compact ? `淡格線 1 格 = ${CELL} 單位；比例為示意` : `淡格線：1 格；微粒與分子的大小、質量比例為示意（真實花粉比分子重 10¹⁰ 倍以上）`, r.x + 10, r.y + 32, C.axis, 13);
    drawGridBox(ctx, g);
    ctx.save(); ctx.beginPath(); ctx.rect(g.x0, g.y0, BW * g.k, BH * g.k); ctx.clip();
    if (showMol) {
      ctx.fillStyle = 'rgba(100,116,139,.55)';
      ctx.beginPath();
      const sz = compact ? 1.6 : 2.2;
      for (let j = 0; j < NS; j += 1) ctx.rect(g.X(sx[j]) - sz / 2, g.Y(sy[j]) - sz / 2, sz, sz);
      ctx.fill();
    }
    // 軌跡（最近的紀錄；跨越週期邊界時斷開）
    if (showTrail && hCount > 1) {
      const start = (hHead - hCount + BUF) % BUF;
      for (let i = NB - 1; i >= 0; i -= 1) {
        ctx.strokeStyle = i === 0 ? C.trail : 'rgba(37,99,235,.28)';
        ctx.lineWidth = i === 0 ? 2.2 : 1.3;
        ctx.beginPath();
        let px = null, py = null;
        for (let s = 0; s < hCount; s += 1) {
          const idx = i * BUF + (start + s) % BUF;
          const x = wrap(hx[idx], BW), y = wrap(hy[idx], BH);
          if (px === null || Math.abs(x - px) > BW / 2 || Math.abs(y - py) > BH / 2) ctx.moveTo(g.X(x), g.Y(y)); else ctx.lineTo(g.X(x), g.Y(y));
          px = x; py = y;
        }
        ctx.stroke();
      }
    }
    // 大微粒（週期邊界：靠邊時另一側也畫）
    for (let i = 0; i < NB; i += 1) {
      const x = wrap(bx[i], BW), y = wrap(by[i], BH);
      for (const ox of [-BW, 0, BW]) for (const oy of [-BH, 0, BH]) {
        const X = g.X(x + ox), Y = g.Y(y + oy), rr = curR * g.k;
        if (X < g.x0 - rr || X > g.x0 + BW * g.k + rr || Y < g.y0 - rr || Y > g.y0 + BH * g.k + rr) continue;
        ctx.fillStyle = i === 0 ? C.big : 'rgba(202,138,4,.75)';
        ctx.strokeStyle = C.bigEdge; ctx.lineWidth = i === 0 ? 2 : 1;
        ctx.beginPath(); ctx.arc(X, Y, rr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.strokeRect(g.x0, g.y0, BW * g.k, BH * g.k);
    const x0w = wrap(bx[0], BW), y0w = wrap(by[0], BH);
    const lx = g.X(x0w) + curR * g.k + 6, ly = g.Y(y0w) - curR * g.k - 6;
    if (lx < g.x0 + BW * g.k - 60 && ly > g.y0 + 12) tagText(ctx, '1 號微粒', lx, ly, C.bigEdge, 'left');
    text(ctx, compact ? '邊界：從一邊出去會從另一邊進來' : '週期邊界：從一邊出去會從對邊進來；藍線為各微粒最近 32 s 的軌跡（深藍：1 號）', g.x0, g.y0 + BH * g.k + 14, C.axis, 13);
  }
  function drawDiffusionBox(api, ctx, r, D, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const g = boxGeom(r);
    text(ctx, wallOn ? '隔板左邊是染料分子，右邊是清水' : `隔板抽掉後 ${diffT.toFixed(1)} s：染料分子向右擴散`, r.x + 10, r.y + 14, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, compact ? '每個紫點：一個染料分子（水分子未畫出）' : '每個紫點代表一個染料分子；它們被看不見的水分子撞來撞去，做隨機漫步（水分子未畫出）', r.x + 10, r.y + 32, C.axis, 13);
    drawGridBox(ctx, g);
    ctx.fillStyle = 'rgba(124,58,237,.75)';
    ctx.beginPath();
    const sz = compact ? 2.2 : 3;
    for (let k = 0; k < NDYE; k += 1) ctx.rect(g.X(dxp[k]) - sz / 2, g.Y(dyp[k]) - sz / 2, sz, sz);
    ctx.fill();
    if (wallOn) {
      ctx.fillStyle = '#334155'; ctx.fillRect(g.X(BW / 2) - 3, g.y0, 6, BH * g.k);
      tagText(ctx, '隔板', g.X(BW / 2) + 8, g.y0 + 16, C.ink, 'left');
    } else {
      api.strokeSegment(ctx, { x: g.X(BW / 2), y: g.y0 }, { x: g.X(BW / 2), y: g.y0 + BH * g.k }, '#94a3b8', 1.2, [5, 5]);
    }
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.strokeRect(g.x0, g.y0, BW * g.k, BH * g.k);
    let nl = 0;
    for (let k = 0; k < NDYE; k += 1) if (dxp[k] < BW / 2) nl += 1;
    text(ctx, `左半 ${nl} 個`, g.x0 + 4, g.y0 + BH * g.k + 14, C.dye, 13, 'left', 'middle', 'bold ');
    text(ctx, `右半 ${NDYE - nl} 個`, g.x0 + BW * g.k - 4, g.y0 + BH * g.k + 14, C.dye, 13, 'right', 'middle', 'bold ');
    return nl;
  }

  // ---------- 繪圖：均方位移 ----------
  function drawMSD(ctx, r, compact) {
    panel(ctx, r);
    const L = r.x + 50, Rr = r.x + r.w - 14, T0 = r.y + 54, B = r.y + r.h - 32;
    text(ctx, compact ? `均方位移 ⟨r²⟩ 對 t（${NB} 顆平均）` : `均方位移 ⟨r²⟩ 對時間 t（${NB} 顆微粒平均）`, r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    const tMax = 16;
    let yMaxRaw = 4;
    if (msd) yMaxRaw = Math.max(yMaxRaw, ...msd.map(p => p[1]));
    for (const gh of ghosts) yMaxRaw = Math.max(yMaxRaw, ...gh.data.map(p => p[1]));
    if (fitD) yMaxRaw = Math.max(yMaxRaw, 4 * fitD * tMax * 0.6);
    const raw = yMaxRaw * 1.1 / 4, p10 = Math.pow(10, Math.floor(Math.log10(raw)));
    const yStep = [1, 2, 2.5, 5, 10].find(k => raw / p10 <= k) * p10;
    const nTick = Math.ceil(yMaxRaw * 1.1 / yStep);
    const yMax = nTick * yStep;
    const SX = t => L + (Rr - L) * t / tMax, SY = v => B - (B - T0) * Math.min(v, yMax * 1.05) / yMax;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let i = 0; i <= nTick; i += 1) {
      const v = yStep * i;
      ctx.beginPath(); ctx.moveTo(L, SY(v)); ctx.lineTo(Rr, SY(v)); ctx.stroke();
      text(ctx, `${+v.toFixed(1)}`, L - 6, SY(v), C.axis, 12, 'right');
    }
    for (let t = 0; t <= tMax; t += compact ? 4 : 2) {
      ctx.beginPath(); ctx.moveTo(SX(t), T0); ctx.lineTo(SX(t), B); ctx.stroke();
      if (SX(t) < Rr - 40) text(ctx, `${t}`, SX(t), B + 12, C.axis, 12, 'center');
    }
    text(ctx, 't（s）', Rr, B + 24, C.axis, 13, 'right');
    text(ctx, '⟨r²⟩（格²）', L - 46, T0 - 12, C.axis, 13, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0 - 4, Rr - L, B - T0 + 4); ctx.clip();
    ghosts.forEach((gh, gi) => {
      ctx.strokeStyle = gi === ghosts.length - 1 ? '#94a3b8' : '#cbd5e1'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); gh.data.forEach(([t, v]) => ctx.lineTo(SX(t), SY(v))); ctx.stroke();
      ctx.setLineDash([]);
    });
    if (fitD) {
      ctx.strokeStyle = C.fit; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]);
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); ctx.lineTo(SX(tMax), SY(4 * fitD * tMax)); ctx.stroke(); ctx.setLineDash([]);
    }
    if (msd) {
      ctx.strokeStyle = C.trail; ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(SX(0), SY(0)); msd.forEach(([t, v]) => ctx.lineTo(SX(t), SY(v))); ctx.stroke();
    }
    ctx.restore();
    // 標籤
    let ly = T0 + 12;
    if (fitD) { tagText(ctx, `紅虛線：⟨r²⟩ = 4Dt，D = ${fitD.toFixed(2)} 格²/s`, L + 8, ly, C.fit, 'left'); ly += 20; }
    else { tagText(ctx, '收集資料中…', L + 8, ly, C.axis, 'left'); ly += 20; }
    ghosts.slice().reverse().forEach((gh, k) => {
      tagText(ctx, `${k === 0 ? '灰虛線' : '淡虛線'}：${gh.label}${gh.D ? `，D = ${gh.D.toFixed(2)}` : ''}`, L + 8, ly, k === 0 ? '#64748b' : '#94a3b8', 'left');
      ly += 20;
    });
  }
  function drawProfile(ctx, r, D, compact) {
    panel(ctx, r);
    const L = r.x + 44, Rr = r.x + r.w - 14, T0 = r.y + 48, B = r.y + r.h - 32;
    text(ctx, '濃度剖面 c(x)（以左半邊原濃度為 1）', r.x + 10, r.y + 16, C.ink, 14, 'left', 'middle', 'bold ');
    text(ctx, compact ? '長條：模擬；黑線：理論；淡線：較早' : '長條：模擬；黑線：擴散方程理論；淡線：較早的時刻', r.x + 10, r.y + 34, C.axis, 13);
    const SX = x => L + (Rr - L) * x / BW, SY = c => B - (B - T0) * c / 1.25;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let c = 0; c <= 1.25; c += 0.25) { ctx.beginPath(); ctx.moveTo(L, SY(c)); ctx.lineTo(Rr, SY(c)); ctx.stroke(); text(ctx, c.toFixed(2), L - 6, SY(c), C.axis, 12, 'right'); }
    for (let x = 0; x <= BW; x += compact ? 200 : 100) { text(ctx, `${x / CELL}`, SX(x), B + 12, C.axis, 12, 'center'); }
    text(ctx, 'x（格）', Rr, B + 24, C.axis, 13, 'right');
    const c = profile();
    const bw = (Rr - L) / NBIN;
    ctx.fillStyle = 'rgba(124,58,237,.35)';
    for (let b = 0; b < NBIN; b += 1) ctx.fillRect(L + b * bw + 1, SY(Math.min(1.25, c[b])), bw - 2, B - SY(Math.min(1.25, c[b])));
    // 較早的快照（理論）
    for (const sn of snaps) {
      ctx.strokeStyle = 'rgba(124,58,237,.45)'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= 120; i += 1) { const x = BW * i / 120; const y = SY(theory(x, sn.t, sn.D)); if (i) ctx.lineTo(SX(x), y); else ctx.moveTo(SX(x), y); }
      ctx.stroke();
      const xl = BW * 0.5 + Math.min(BW * 0.42, 1.2 * Math.sqrt(2 * sn.D * sn.t));
      text(ctx, `${sn.t} s`, SX(xl), SY(theory(xl, sn.t, sn.D)) - 10, C.dye, 12, 'left');
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let i = 0; i <= 160; i += 1) { const x = BW * i / 160; const y = SY(theory(x, Math.max(0, diffT), D)); if (i) ctx.lineTo(SX(x), y); else ctx.moveTo(SX(x), y); }
    ctx.stroke();
    halfLine(ctx, SX(BW / 2), T0, B);
    tagText(ctx, '最後：均勻 c = 0.5', Rr - 4, SY(0.5) - 14, C.axis, 'right');
  }
  function halfLine(ctx, x, t, b) {
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, t); ctx.lineTo(x, b); ctx.stroke(); ctx.restore();
  }

  // ---------- 外掛 ----------
  let lastApi = 0, lastMode = '';
  const htmlCache = {};
  function setHTML(api, id, html) { if (htmlCache[id] !== html) { htmlCache[id] = html; api.$(id).innerHTML = html; } }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>布朗運動與擴散</h2>
  <p class="module-copy">懸浮在流體中的微粒不停地被周圍分子從各方向撞擊，撞擊不平衡，微粒便做無規則的布朗運動，間接證明分子在做熱運動。長時間的均方位移 <span data-latex="\langle r^2\rangle=4Dt"></span>（二維）與時間成正比；同樣的隨機運動讓染料分子擴散開來。</p></div>
  <div class="legend" aria-label="布朗運動圖例">
    <span class="yellow"><i class="dot"></i>大微粒（花粉、煙粒）</span>
    <span style="color:#64748b"><i class="dot" style="background:#94a3b8"></i>小分子</span>
    <span class="blue"><i class="dot"></i>軌跡／均方位移</span>
    <span class="red"><i class="dot"></i>擬合 ⟨r²⟩ = 4Dt</span>
    <span class="purple"><i class="dot"></i>染料分子</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="brownian-b1">溫度<small></small></div>
  <div class="badge" id="brownian-b2">微粒<small></small></div>
  <div class="badge" id="brownian-b3">擴散係數<small></small></div>
  <div class="badge" id="brownian-b4">碰撞<small></small></div>
</div>
<div class="plot-wrap"><canvas id="brownian-canvas" role="img" aria-label="大微粒在許多小分子之間做布朗運動並留下軌跡，旁邊是均方位移對時間的圖；擴散模式則顯示染料分子在隔板抽掉後散開與濃度剖面。"></canvas></div>
<div class="controls">
  <div class="control"><label for="brownian-mode">模式</label>
    <select id="brownian-mode"><option value="brown" selected>布朗運動</option><option value="diff">擴散</option></select></div>
  <div class="control"><label for="brownian-T">溫度 T：<span id="brownian-T-out">300 K</span></label>
    <input id="brownian-T" type="range" min="100" max="600" step="10" value="300"></div>
  <div class="control"><label for="brownian-R"><span id="brownian-R-name">微粒半徑 R</span>：<span id="brownian-R-out">12</span></label>
    <input id="brownian-R" type="range" min="6" max="24" step="1" value="12"></div>
  <div class="control"><label for="brownian-speed">播放速度：<span id="brownian-speed-out">1.00x</span></label>
    <input id="brownian-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"brownian-mode": "brown", "brownian-T": 300, "brownian-R": 12}'>室溫、中等微粒</button>
  <button type="button" class="preset" data-set='{"brownian-mode": "brown", "brownian-T": 600, "brownian-R": 12}'>加熱到 600 K</button>
  <button type="button" class="preset" data-set='{"brownian-mode": "brown", "brownian-T": 300, "brownian-R": 24}'>大微粒（R 加倍）</button>
  <button type="button" class="preset" data-set='{"brownian-mode": "diff", "brownian-T": 300, "brownian-R": 12}'>擴散：抽掉隔板</button>
  <button type="button" class="preset" id="brownian-restart">重新開始（清除紀錄）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="brownian-mol" checked>顯示小分子</label>
  <label class="check"><input type="checkbox" id="brownian-trail" checked>顯示軌跡</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先關掉「顯示小分子」：只看黃色微粒，它自己亂跑，像有生命一樣（布朗當年看到花粉微粒就是這樣）。再打開小分子：原來是被看不見的分子從四面八方撞擊，某一瞬間某一邊撞得多，微粒就往另一邊移動。溫度越高，分子越快，撞得越猛，微粒抖得越厲害；微粒越大，各方向的撞擊越容易互相抵消，加上質量大，動得越慢。</p>
  <p><strong>均方位移：</strong>單一微粒的路徑完全隨機，但許多微粒的 ⟨r²⟩ 隨時間成直線上升（擬合紅虛線），這是隨機漫步的特徵：走 4 倍的時間，平均距離只增加 2 倍。按「加熱到 600 K」或「大微粒」後，灰虛線保留上一次的曲線，比較斜率（4D）。</p>
  <p><strong>強調：</strong>這是二維稀薄氣體模型，微粒與分子的大小、質量比例都是示意；液體中的花粉也遵守相同規律，愛因斯坦得出 <span data-latex="D=\dfrac{kT}{6\pi\eta R}"></span>。擴散模式中，抽掉隔板後染料不需要攪拌也會散開，濃度剖面由階梯逐漸變平，最後兩邊濃度相同。</p>
</section>
<style>#brownian-canvas{height:min(70vh,580px);min-height:500px}
@media (max-width:760px){#brownian-canvas{height:720px;min-height:700px}}</style>`,

    init(api) {
      api.$('brownian-restart').addEventListener('click', () => {
        if (api.$('brownian-mode').value === 'diff') initDiffusion();
        else { ghosts = []; initBrownian(api.number('brownian-T'), api.number('brownian-R')); }
        api.redraw();
      });
    },

    playback(api) { return api.number('brownian-speed'); },

    reset(api) {
      lastApi = 0;
      if (api.$('brownian-mode').value === 'diff') initDiffusion();
      else initBrownian(api.number('brownian-T'), api.number('brownian-R'));
    },

    draw(api) {
      const mode = api.$('brownian-mode').value;
      const T = api.number('brownian-T'), R = api.number('brownian-R');
      const now = api.time;
      if (now < lastApi) lastApi = now;
      const dt = Math.max(0, Math.min(0.05, now - lastApi));
      lastApi = now;
      if (mode !== lastMode) { if (mode === 'diff') initDiffusion(); lastMode = mode; }

      api.setText('brownian-T-out', `${T.toFixed(0)} K`);
      api.setText('brownian-R-name', mode === 'diff' ? '染料分子大小 R' : '微粒半徑 R');
      api.setText('brownian-R-out', `${R}`);
      api.setText('brownian-speed-out', `${api.number('brownian-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('brownian-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let boxR, graphR;
      if (compact) {
        const bh = Math.round((w - 16) / BW * BH + 76);
        boxR = { x: 0, y: 0, w, h: bh };
        graphR = { x: 4, y: bh + 6, w: w - 8, h: h - bh - 56 };   // 最下方留白給手機的浮動按鈕
      } else {
        const lw = Math.round(w * 0.6);
        boxR = { x: 0, y: 0, w: lw, h };
        graphR = { x: lw + 8, y: 8, w: w - lw - 16, h: h - 16 };
      }

      if (mode === 'diff') {
        if (!initD) initDiffusion();
        const D = Ddye(T, R);
        if (dt > 0) {
          const before = diffT;
          stepDiffusion(dt, D);
          for (const ts of [3, 10, 30]) if (before < ts && diffT >= ts) snaps.push({ t: ts, D });
        }
        const nl = drawDiffusionBox(api, ctx, boxR, D, compact);
        drawProfile(ctx, graphR, D, compact);
        const Dc = D / (CELL * CELL);
        const tt = Math.max(0, diffT);
        setHTML(api, 'brownian-b1', `T = ${T} K，D = ${Dc.toFixed(2)} 格²/s<small>${api.math('D\\propto \\dfrac{T}{R}')}（愛因斯坦關係，黏滯係數視為固定）</small>`);
        setHTML(api, 'brownian-b2', wallOn ? `隔板還在<small>${(-diffT).toFixed(1)} s 後抽掉；按「重新開始」可再看一次</small>` : `抽掉隔板後 t = ${tt.toFixed(1)} s<small>濃度高處的分子較多，往低處走的淨數量較多</small>`);
        setHTML(api, 'brownian-b3', `擴散距離 ≈ ${Math.sqrt(2 * Dc * tt).toFixed(2)} 格<small>${api.math('\\sqrt{\\langle x^2\\rangle}=\\sqrt{2Dt}')}：時間 4 倍，距離只 2 倍</small>`);
        setHTML(api, 'brownian-b4', `左半 ${nl}、右半 ${NDYE - nl}<small>每個分子仍在亂跑，但兩邊的數量最後趨於相等</small>`);
        return;
      }

      // ---------- 布朗運動 ----------
      if (!initB) initBrownian(T, R);
      if (T !== curT) {
        // 改溫度：所有速度乘上 √(T新/T舊)
        const f = Math.sqrt(T / curT);
        for (let j = 0; j < NS; j += 1) { svx[j] *= f; svy[j] *= f; }
        for (let i = 0; i < NB; i += 1) { bvx[i] *= f; bvy[i] *= f; }
      }
      if (T !== curT || R !== curR) {
        if (msd && msd[msd.length - 1][0] >= 4) {
          ghosts.push({ data: msd, D: fitD, label: `T = ${curT} K、R = ${curR}` });
          if (ghosts.length > 2) ghosts.shift();
        }
        if (R !== curR) { curR = R; bigM = massOf(R); thermalizeBig(); }
        curT = T;
        clearHistory();
      }
      if (dt > 0) stepBrownian(dt);
      msdClock += dt;
      if (msdClock >= 0.25) { msdClock = 0; computeMSD(); }

      drawBrownianBox(api, ctx, boxR, api.$('brownian-mol').checked, api.$('brownian-trail').checked, compact);
      drawMSD(ctx, graphR, compact);

      const sig = sigOf(T);
      const vSmall = sig * Math.SQRT2, vBig = vSmall / Math.sqrt(bigM);
      let ke = 0;
      for (let i = 0; i < NB; i += 1) ke += bvx[i] * bvx[i] + bvy[i] * bvy[i];
      const vBigNow = Math.sqrt(ke / NB);
      setHTML(api, 'brownian-b1', `T = ${T} K<small>小分子方均根速率 ${(vSmall / CELL).toFixed(1)} 格/s，${api.math('v_{\\rm rms}\\propto\\sqrt{T}')}</small>`);
      setHTML(api, 'brownian-b2', `R = ${R}，M = ${bigM.toFixed(0)} m<small>微粒 ${api.math('v_{\\rm rms}')} 理論 ${(vBig / CELL).toFixed(2)}、模擬 ${(vBigNow / CELL).toFixed(2)} 格/s（${api.math('\\tfrac12Mv^2')} 與分子平均動能相同）</small>`);
      setHTML(api, 'brownian-b3', fitD ? `D = ${fitD.toFixed(2)} 格²/s<small>由 ${api.math('\\langle r^2\\rangle=4Dt')} 擬合；溫度越高 D 越大，微粒越大 D 越小</small>` : `D = 測量中…<small>收集 2 s 以上的軌跡後擬合 ${api.math('\\langle r^2\\rangle=4Dt')}</small>`);
      setHTML(api, 'brownian-b4', `1 號微粒每秒被撞 ${hitRate.toFixed(0)} 次<small>每次撞擊方向隨機，合起來使微粒做隨機漫步</small>`);
    }
  };
})();
