// 受迫振動與共振。
// 運動方程：m x'' + b x' + k x = F₀ cos φ(t)，φ' = ω（驅動相位連續累加，改 ω 時驅動器不會跳動）。
//   以 RK4 直接積分，所以改變參數後可以看到暫態（拍、振幅慢慢爬升或衰減）。
// 驅動器畫成「蘇格蘭軛」曲柄：彈簧左端位移 d = D cos φ，彈簧對 m 的力 −k(x − d) = −kx + kD cos φ，
//   等效於直接對 m 施加驅動力 F₀ cos ωt，其中 F₀ = kD。
// 穩態解：x = A cos(ωt − δ)，A = (F₀/m) / √((ω₀² − ω²)² + (bω/m)²)，tan δ = (bω/m)/(ω₀² − ω²)。
//   振幅最大在 ω_r = √(ω₀² − b²/2m²)（略小於 ω₀）；δ 恰為 90° 在 ω = ω₀，此時 F 與 v 同相，驅動力每一刻都在作正功。
(() => {
  const ID = 'resonance';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { x: '#2563eb', v: '#15803d', F: '#be123c', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', body: '#334155', ref: '#94a3b8', phase: '#1f2933' };
  const B_REF = 0.5; // 比較曲線用的阻尼

  let st = null;          // { x, v, phi, t, hist: [{t,x,F,v}] }
  let lastApiTime = 0;
  let scaleRef = null;    // 平滑後的場景比例參考振幅（m）

  function readParams(api) {
    const P = {
      w: api.number('resonance-w'), F0: api.number('resonance-f0'), b: api.number('resonance-b'),
      m: api.number('resonance-m'), k: api.number('resonance-k')
    };
    P.w0 = Math.sqrt(P.k / P.m);
    P.D = P.F0 / P.k;
    P.gamma = P.b / (2 * P.m);
    P.Q = P.m * P.w0 / P.b;
    P.A = ampAt(P, P.w, P.b);
    P.delta = phaseAt(P, P.w, P.b);
    P.wr = peakOmega(P, P.b);
    P.Apeak = ampAt(P, P.wr, P.b);
    return P;
  }
  function ampAt(P, w, b) {
    const d = P.w0 * P.w0 - w * w;
    return (P.F0 / P.m) / Math.sqrt(d * d + (b * w / P.m) ** 2);
  }
  function phaseAt(P, w, b) { return Math.atan2(b * w / P.m, P.w0 * P.w0 - w * w); } // 0 → π
  function peakOmega(P, b) {
    const s = P.w0 * P.w0 - b * b / (2 * P.m * P.m);
    return s > 0 ? Math.sqrt(s) : 0;
  }

  function w0Window(P, api) {
    const compact = api.$('resonance-canvas').getBoundingClientRect().width < 680;
    const Td = 2 * Math.PI / P.w;
    return compact ? Math.max(5, Math.min(12, 3 * Td)) : Math.max(8, Math.min(20, 5 * Td));
  }
  function freshState() { return { x: 0, v: 0, phi: 0, t: 0, hist: [{ t: 0, x: 0, v: 0, F: 0 }], lastRec: 0 }; }

  function acc(P, x, v, phi) { return (P.F0 * Math.cos(phi) - P.b * v - P.k * x) / P.m; }
  function step(P, S, h) {
    const { x, v, phi } = S;
    const k1x = v, k1v = acc(P, x, v, phi);
    const k2x = v + 0.5 * h * k1v, k2v = acc(P, x + 0.5 * h * k1x, v + 0.5 * h * k1v, phi + 0.5 * h * P.w);
    const k3x = v + 0.5 * h * k2v, k3v = acc(P, x + 0.5 * h * k2x, v + 0.5 * h * k2v, phi + 0.5 * h * P.w);
    const k4x = v + h * k3v, k4v = acc(P, x + h * k3x, v + h * k3v, phi + h * P.w);
    S.x = x + h / 6 * (k1x + 2 * k2x + 2 * k3x + k4x);
    S.v = v + h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
    S.phi = phi + h * P.w;
    S.t += h;
  }
  function advance(P, S, dt, W) {
    const Td = 2 * Math.PI / P.w, T0 = 2 * Math.PI / P.w0;
    const hMax = Math.min(0.004, Td / 160, T0 / 160);
    const n = Math.max(1, Math.ceil(dt / hMax));
    const h = dt / n;
    const rec = Math.min(Td / 60, 0.02);
    for (let i = 0; i < n; i += 1) {
      step(P, S, h);
      if (S.t - S.lastRec >= rec) {
        S.hist.push({ t: S.t, x: S.x, v: S.v, F: P.F0 * Math.cos(S.phi) });
        S.lastRec = S.t;
      }
    }
    // 只保留視窗內（再多留一點）的歷史
    const cut = S.t - W - 1;
    let drop = 0;
    while (drop < S.hist.length - 2 && S.hist[drop].t < cut) drop += 1;
    if (drop > 200) S.hist.splice(0, drop);
  }
  // 最近一個驅動週期（至少 1 個固有週期）內的最大 |x|：模擬「目前振幅」
  function recentAmp(P, S) {
    const span = Math.max(2 * Math.PI / P.w, 2 * Math.PI / P.w0) * 1.05;
    let m = 0;
    for (let i = S.hist.length - 1; i >= 0 && S.hist[i].t >= S.t - span; i -= 1) m = Math.max(m, Math.abs(S.hist[i].x));
    return Math.max(m, Math.abs(S.x));
  }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'left', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'right' ? x - tw - 10 : align === 'center' ? x - tw / 2 - 5 : x;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(left, y - 10, tw + 10, 20);
    text(ctx, s, left + 5, y, color, size, 'left', 'middle', 'bold ');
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
  function fmt(v, d) { return (v < 0 ? '−' : '') + Math.abs(v).toFixed(d); }
  function fmtA(a) { return a >= 0.1 ? a.toFixed(2) : a >= 0.01 ? a.toFixed(3) : a.toFixed(4); }

  // ---------- 場景：曲柄驅動的彈簧振子 + 阻尼器 ----------
  function drawScene(api, ctx, P, S, r, compact) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const trackY = r.y + r.h * (compact ? 0.70 : 0.68);
    const bw = compact ? 38 : 60, bh = compact ? 34 : 52;
    const wheelR = compact ? 22 : 36;
    const wheelX = r.x + (compact ? 30 : 50);
    const wheelY = trackY - bh / 2;
    const rodLen = compact ? 18 : 36;
    const wallR = r.x + r.w - (compact ? 14 : 22);
    const cylW = compact ? 36 : 56, cylX = wallR - cylW - (compact ? 10 : 14);
    // 質量塊中心可動範圍：左邊要留給推桿（最遠伸出 wheelR）與最短彈簧，右邊要留給阻尼器
    const leftLim = wheelX + 2 * wheelR + rodLen + (compact ? 34 : 50) + bw / 2;
    const rightLim = cylX - 12 - bw / 2;
    const eqX = (leftLim + rightLim) / 2;
    const half = (rightLim - leftLim) / 2;
    // 比例：讓 max(峰值振幅, 目前實際最大位移) 塞進可動半寬；曲柄半徑 D 不超過輪半徑
    const target = Math.max(P.Apeak, recentAmp(P, S), P.D * 1.2);
    scaleRef = scaleRef == null ? target : scaleRef + (target - scaleRef) * 0.08;
    if (target > scaleRef) scaleRef = target; // 變大時立即跟上，避免撞牆
    const Spx = Math.min(half / scaleRef, (wheelR - 6) / P.D);

    // 地面
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(r.x + 8, trackY, r.w - 16, 6);
    // 右牆
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(wallR, trackY - bh - 30, 10, bh + 36);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    for (let y = trackY - bh - 26; y < trackY + 6; y += 10) { ctx.beginPath(); ctx.moveTo(wallR + 10, y); ctx.lineTo(wallR + 17, y - 7); ctx.stroke(); }

    // 曲柄輪（蘇格蘭軛）：銷子在半徑 D 處，水平位置給出 d = D cos φ
    const d = P.D * Math.cos(S.phi);
    const pin = { x: wheelX + P.D * Spx * Math.cos(S.phi), y: wheelY - P.D * Spx * Math.sin(S.phi) };
    ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(wheelX, wheelY, wheelR, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.setLineDash([3, 3]); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(wheelX, wheelY, P.D * Spx, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
    api.strokeSegment(ctx, { x: wheelX, y: wheelY }, pin, '#475569', 3);
    ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(wheelX, wheelY, 3.5, 0, 2 * Math.PI); ctx.fill();
    // 旋轉方向箭頭
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(wheelX, wheelY, wheelR + 7, -2.4, -0.9); ctx.stroke();
    const ax = wheelX + (wheelR + 7) * Math.cos(-2.4), ay = wheelY + (wheelR + 7) * Math.sin(-2.4);
    api.drawArrow(ctx, ax + 4, ay + 4, ax, ay, '#64748b', 0.7);
    // 軛（有槽的直桿）＋推桿
    const yokeX = wheelX + d * Spx;
    ctx.fillStyle = 'rgba(71,85,105,.18)'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
    ctx.fillRect(yokeX - 4, wheelY - wheelR - 4, 8, 2 * wheelR + 8);
    ctx.strokeRect(yokeX - 4, wheelY - wheelR - 4, 8, 2 * wheelR + 8);
    ctx.fillStyle = '#1f2933'; ctx.beginPath(); ctx.arc(pin.x, pin.y, 4.5, 0, 2 * Math.PI); ctx.fill();
    const rodEnd = yokeX + wheelR + rodLen;
    api.strokeSegment(ctx, { x: yokeX + 4, y: wheelY }, { x: rodEnd, y: wheelY }, '#475569', 4);
    // 導軌
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(wheelX + wheelR + 10, wheelY - 9, 14, 4);
    ctx.fillRect(wheelX + wheelR + 10, wheelY + 5, 14, 4);
    text(ctx, compact ? '驅動器' : '驅動器（馬達）', wheelX, wheelY + wheelR + (compact ? 30 : 34), C.axis, 13, 'center');

    // 質量塊
    const bx = eqX + S.x * Spx;
    // 彈簧（鋸齒）由推桿末端到質量塊
    const sx0 = rodEnd, sx1 = bx - bw / 2, sy = wheelY;
    const coils = compact ? 9 : 12;
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx0, sy); ctx.lineTo(sx0 + 6, sy);
    for (let i = 0; i < coils; i += 1) ctx.lineTo(sx0 + 6 + (sx1 - sx0 - 12) * (i + 0.5) / coils, sy + (i % 2 ? 9 : -9));
    ctx.lineTo(sx1 - 6, sy); ctx.lineTo(sx1, sy); ctx.stroke();
    if (!compact) text(ctx, `k = ${P.k} N/m`, (sx0 + sx1) / 2, sy + 22, C.axis, 13, 'center');

    // 阻尼器（活塞筒）由質量塊到右牆
    const dpX0 = bx + bw / 2, dpY = trackY - bh * 0.5;
    api.strokeSegment(ctx, { x: wallR, y: dpY }, { x: cylX + cylW, y: dpY }, '#64748b', 2);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cylX + cylW, dpY - 10); ctx.lineTo(cylX, dpY - 10); ctx.moveTo(cylX + cylW, dpY + 10); ctx.lineTo(cylX, dpY + 10); ctx.moveTo(cylX + cylW, dpY - 10); ctx.lineTo(cylX + cylW, dpY + 10); ctx.stroke();
    ctx.fillStyle = 'rgba(37,99,235,.10)'; ctx.fillRect(cylX, dpY - 9, cylW, 18);
    const pistonX = Math.max(cylX + 4, Math.min(cylX + cylW - 6, cylX + cylW * 0.45 + (bx - eqX) * 0.25));
    api.strokeSegment(ctx, { x: dpX0, y: dpY }, { x: pistonX, y: dpY }, '#64748b', 2);
    api.strokeSegment(ctx, { x: pistonX, y: dpY - 8 }, { x: pistonX, y: dpY + 8 }, '#475569', 3);
    text(ctx, compact ? `阻尼 b` : `阻尼器 b = ${P.b.toFixed(2)} kg/s`, cylX + cylW / 2, trackY + (compact ? 20 : 22), C.axis, 13, 'center');

    // 平衡位置
    api.strokeSegment(ctx, { x: eqX, y: trackY - bh - (compact ? 56 : 84) }, { x: eqX, y: trackY + 10 }, '#94a3b8', 1, [5, 5]);
    text(ctx, 'x = 0', eqX, trackY + 22, C.axis, 13, 'center');
    ctx.fillStyle = C.body;
    ctx.fillRect(bx - bw / 2, trackY - bh, bw, bh);
    text(ctx, 'm', bx, trackY - bh / 2, '#ffffff', 15, 'center', 'middle', 'bold ');

    // 向量：驅動力（紅）與速度（綠）
    const vs = compact ? 46 : 70;
    const F = P.F0 * Math.cos(S.phi);
    if (api.$('resonance-showF').checked) {
      const L = vs * F / P.F0;
      if (Math.abs(L) > 3) api.drawArrow(ctx, bx, trackY - bh - 14, bx + L, trackY - bh - 14, C.F, 1.05);
      text(ctx, 'F', bx + (L >= 0 ? Math.max(L, 3) + 8 : Math.min(L, -3) - 8), trackY - bh - 14, C.F, 14, L >= 0 ? 'left' : 'right', 'middle', 'bold ');
    }
    if (api.$('resonance-showV').checked) {
      const vref = Math.max(P.w, P.w0) * scaleRef;
      const L = vs * Math.max(-1.3, Math.min(1.3, S.v / vref));
      if (Math.abs(L) > 3) api.drawArrow(ctx, bx, trackY - bh - 36, bx + L, trackY - bh - 36, C.v, 1.05);
      text(ctx, 'v', bx + (L >= 0 ? Math.max(L, 3) + 8 : Math.min(L, -3) - 8), trackY - bh - 36, C.v, 14, L >= 0 ? 'left' : 'right', 'middle', 'bold ');
    }
    // 說明文字（上方）
    const top = r.y + 14;
    tag(ctx, compact ? `F = F₀cos ωt = kD cos ωt` : `驅動力 F = F₀cos ωt = kD cos ωt（D = ${(P.D * 100).toFixed(1)} cm）`, r.x + 8, top, C.F, 'left', 13);
    if (!compact) {
      tag(ctx, `x = ${fmt(S.x, 3)} m`, r.x + r.w - 8, top, C.x, 'right', 13);
      text(ctx, '馬達轉動 → 彈簧左端來回移動 d = D cos ωt，等效於對 m 施加 F₀cos ωt', r.x + 10, top + 24, C.axis, 13);
    } else {
      tag(ctx, `x = ${fmt(S.x, 3)} m`, r.x + 8, top + 24, C.x, 'left', 13);
    }
  }

  // ---------- x–t 圖（含驅動力） ----------
  function drawXT(api, ctx, P, S, r, W, compact) {
    panel(ctx, r);
    // 一開始像記錄器一樣由左往右畫，填滿視窗後才開始捲動
    const t0 = Math.max(0, S.t - W), t1 = t0 + W;
    const pad = { l: compact ? 40 : 50, r: compact ? 34 : 42, t: 26, b: 22 };
    const g = { x: r.x + pad.l, y: r.y + pad.t, w: r.w - pad.l - pad.r, h: r.h - pad.t - pad.b };
    let xr = 0;
    for (const s of S.hist) if (s.t >= t0) xr = Math.max(xr, Math.abs(s.x));
    xr = Math.max(xr, P.A, 1e-4) * 1.15;
    const X = t => g.x + g.w * (t - t0) / W;
    const Yx = v => g.y + g.h / 2 - (g.h / 2) * v / xr;
    const Yf = f => g.y + g.h / 2 - (g.h / 2) * f / (P.F0 * 1.15);
    // 格線
    const ts = niceStep(W, compact ? 4 : 8);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let t = Math.ceil(Math.max(0, t0) / ts) * ts; t <= t1; t += ts) { const x = Math.round(X(t)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke(); }
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath(); ctx.moveTo(g.x, g.y + g.h / 2); ctx.lineTo(g.x + g.w, g.y + g.h / 2); ctx.stroke();
    // 縱軸刻度（x）與右側（F）
    const xs = niceStep(xr, 2);
    for (let v = xs; v < xr; v += xs) for (const s of [1, -1]) {
      text(ctx, fmt(s * v, xs < 0.01 ? 3 : xs < 0.1 ? 2 : 1), g.x - 4, Yx(s * v), C.x, 12, 'right');
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(g.x, Yx(s * v)); ctx.lineTo(g.x + g.w, Yx(s * v)); ctx.stroke();
    }
    text(ctx, '0', g.x - 4, g.y + g.h / 2, C.axis, 12, 'right');
    text(ctx, fmt(P.F0, 1), g.x + g.w + 4, Yf(P.F0), C.F, 12, 'left');
    text(ctx, fmt(-P.F0, 1), g.x + g.w + 4, Yf(-P.F0), C.F, 12, 'left');
    ctx.save(); ctx.beginPath(); ctx.rect(g.x, g.y, g.w, g.h); ctx.clip();
    if (api.$('resonance-showF').checked) {
      ctx.beginPath(); let first = true;
      for (const s of S.hist) { if (s.t < t0 - 0.1) continue; const x = X(s.t), y = Yf(s.F); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
      ctx.strokeStyle = C.F; ctx.lineWidth = 1.6; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.beginPath(); let first = true;
    for (const s of S.hist) { if (s.t < t0 - 0.1) continue; const x = X(s.t), y = Yx(s.x); if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y); }
    ctx.strokeStyle = C.x; ctx.lineWidth = 2.4; ctx.stroke();
    // 穩態振幅 ±A 參考線
    ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(37,99,235,.55)'; ctx.lineWidth = 1;
    for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(g.x, Yx(s * P.A)); ctx.lineTo(g.x + g.w, Yx(s * P.A)); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.restore();
    ctx.fillStyle = C.x; ctx.beginPath(); ctx.arc(X(S.t), Yx(S.x), 4.5, 0, 2 * Math.PI); ctx.fill();
    // 標題與軸
    text(ctx, '位移 x（m，藍）', r.x + 8, r.y + 13, C.x, 13, 'left', 'middle', 'bold ');
    ctx.font = `bold 13px ${FONT}`;
    const w1 = ctx.measureText('位移 x（m，藍）').width;
    if (api.$('resonance-showF').checked) text(ctx, '驅動力 F（N，紅虛線）', r.x + 20 + w1, r.y + 13, C.F, 13, 'left', 'middle', 'bold ');
    if (!compact) text(ctx, '藍色虛線：穩態振幅 ±A；縱軸自動縮放', r.x + r.w - 8, r.y + 13, C.axis, 13, 'right');
    for (let t = Math.ceil(Math.max(0, t0) / ts) * ts; t <= t1 + 1e-9; t += ts) {
      const x = X(t);
      if (x < g.x + 8 || x > g.x + g.w - 44) continue;
      text(ctx, t.toFixed(ts < 1 ? 1 : 0), x, g.y + g.h + 11, C.axis, 12, 'center');
    }
    text(ctx, 't（s）', g.x + g.w, g.y + g.h + 11, C.axis, 12, 'right');
  }

  // ---------- 共振曲線 A(ω) 與相位落後 δ(ω) ----------
  function drawCurves(api, ctx, P, S, rA, rD, compact) {
    const wMax = Math.max(10, P.w0 * 2.2);
    const showRef = api.$('resonance-ref').checked && Math.abs(P.b - B_REF) > 0.01;
    const Pref = { ...P, b: B_REF };
    const Aref = ampAt(Pref, peakOmega(Pref, B_REF), B_REF);
    const measured = recentAmp(P, S);
    const yMax = Math.max(P.Apeak, showRef ? Aref : 0, measured) * 1.12;
    const padL = compact ? 44 : 52;
    const gA = { x: rA.x + padL, y: rA.y + 28, w: rA.w - padL - 14, h: rA.h - 28 - 24 };
    const gD = { x: rD.x + padL, y: rD.y + 26, w: rD.w - padL - 14, h: rD.h - 26 - 26 };
    const X = (g, w) => g.x + g.w * w / wMax;
    const YA = a => gA.y + gA.h - gA.h * a / yMax;
    const YD = d => gD.y + gD.h - gD.h * d / Math.PI;

    for (const [r, g] of [[rA, gA], [rD, gD]]) {
      panel(ctx, r);
      const ws = niceStep(wMax, compact ? 5 : 10);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (let w = ws; w < wMax; w += ws) { const x = Math.round(X(g, w)) + 0.5; ctx.beginPath(); ctx.moveTo(x, g.y); ctx.lineTo(x, g.y + g.h); ctx.stroke(); }
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.lineTo(g.x, g.y + g.h); ctx.lineTo(g.x + g.w, g.y + g.h); ctx.stroke();
      for (let w = 0; w <= wMax + 1e-9; w += ws) { if (X(g, w) > g.x + g.w - 64) continue; text(ctx, w.toFixed(0), X(g, w), g.y + g.h + 11, C.axis, 12, 'center'); }
      text(ctx, 'ω（rad/s）', g.x + g.w, g.y + g.h + 11, C.axis, 12, 'right');
      // ω₀ 參考線
      api.strokeSegment(ctx, { x: X(g, P.w0), y: g.y }, { x: X(g, P.w0), y: g.y + g.h }, '#94a3b8', 1, [5, 4]);
    }
    // A 軸刻度
    const as = niceStep(yMax, 3);
    const yStat = YA(P.F0 / P.k); // ω → 0 時 A → F₀/k（靜態伸長）
    for (let a = as; a < yMax; a += as) {
      ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(gA.x, YA(a)); ctx.lineTo(gA.x + gA.w, YA(a)); ctx.stroke();
      if (Math.abs(YA(a) - yStat) > 14) text(ctx, a.toFixed(as < 0.01 ? 3 : as < 0.1 ? 2 : 1), gA.x - 4, YA(a), C.axis, 12, 'right');
    }
    if (YA(0) - yStat > 14) text(ctx, '0', gA.x - 4, YA(0), C.axis, 12, 'right');
    text(ctx, 'F₀/k', gA.x - 4, yStat, C.x, 12, 'right');
    for (const [d, s] of [[0, '0°'], [Math.PI / 2, '90°'], [Math.PI, '180°']]) {
      if (d > 0 && d < Math.PI) { ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(gD.x, YD(d)); ctx.lineTo(gD.x + gD.w, YD(d)); ctx.stroke(); }
      text(ctx, s, gD.x - 4, YD(d), C.axis, 12, 'right');
    }
    const curve = (g, f, color, width, dash) => {
      ctx.save(); ctx.beginPath(); ctx.rect(g.x, g.y - 2, g.w, g.h + 4); ctx.clip();
      ctx.beginPath();
      const N = 360;
      for (let i = 0; i <= N; i += 1) { const w = wMax * i / N; const x = X(g, w), y = f(w); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash); ctx.stroke(); ctx.restore();
    };
    if (showRef) {
      curve(gA, w => YA(ampAt(Pref, w, B_REF)), C.ref, 1.6, [6, 4]);
      curve(gD, w => YD(phaseAt(Pref, w, B_REF)), C.ref, 1.6, [6, 4]);
    }
    curve(gA, w => YA(ampAt(P, w, P.b)), C.x, 2.6);
    curve(gD, w => YD(phaseAt(P, w, P.b)), C.phase, 2.4);
    // 目前驅動頻率
    for (const g of [gA, gD]) api.strokeSegment(ctx, { x: X(g, P.w), y: g.y }, { x: X(g, P.w), y: g.y + g.h }, C.F, 1.4, null, 0.75);
    // 理論穩態點（實心）與模擬目前振幅（空心）
    ctx.fillStyle = C.x; ctx.beginPath(); ctx.arc(X(gA, P.w), YA(P.A), 6, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#1f2933'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(gA, P.w), YA(Math.min(measured, yMax)), 9, 0, 2 * Math.PI); ctx.stroke();
    ctx.fillStyle = C.phase; ctx.beginPath(); ctx.arc(X(gD, P.w), YD(P.delta), 5.5, 0, 2 * Math.PI); ctx.fill();
    // 標題
    text(ctx, '共振曲線：穩態振幅 A 對驅動角頻率 ω', rA.x + 8, rA.y + 14, C.x, 13, 'left', 'middle', 'bold ');
    const right = X(gA, P.w) > gA.x + gA.w * 0.6;
    const lx = X(gA, P.w) + (right ? -18 : 18);
    let y1 = Math.max(gA.y + 12, YA(P.A) - 2), y2 = y1 + 24;
    if (y2 > gA.y + gA.h - 16) { y1 = YA(P.A) - 46; y2 = YA(P.A) - 22; } // 點在底部：兩個標籤都放到點的上方
    tag(ctx, `A = ${fmtA(P.A)} m`, lx, y1, C.x, right ? 'right' : 'left');
    tag(ctx, `○ 模擬目前 ${fmtA(measured)} m`, lx, y2, '#1f2933', right ? 'right' : 'left');
    text(ctx, 'ω₀', X(gA, P.w0) + 4, gA.y + gA.h - 10, C.axis, 13, 'left');
    if (!compact) {
      if (showRef) text(ctx, `灰虛線：b = ${B_REF} kg/s 比較`, gA.x + gA.w - 4, gA.y + 8, C.ref, 13, 'right');
    }
    text(ctx, '相位落後 δ（x 落後 F）', rD.x + 8, rD.y + 13, C.phase, 13, 'left', 'middle', 'bold ');
    // δ 標籤放在曲線不經過的那一側：δ < 90° 時左上方較空，δ ≥ 90° 時右下方較空
    const xd = X(gD, P.w), yd = YD(P.delta), dl = `δ = ${(P.delta * 180 / Math.PI).toFixed(0)}°`;
    const clampY = y => Math.min(gD.y + gD.h - 12, Math.max(gD.y + 12, y));
    if (P.delta < Math.PI / 2) {
      if (xd - gD.x > 90) tag(ctx, dl, xd - 12, clampY(yd - 16), C.phase, 'right');
      else tag(ctx, dl, xd + 12, clampY(yd - 24), C.phase, 'left');
    } else if (gD.x + gD.w - xd > 90) tag(ctx, dl, xd + 12, clampY(yd + 16), C.phase, 'left');
    else tag(ctx, dl, xd - 12, clampY(yd + 24), C.phase, 'right');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>受迫振動與共振</h2>
  <p class="module-copy">彈簧振子受到週期性驅動力 <span data-latex="F_0\cos\omega t"></span>。一開始是暫態（拍、振幅爬升），阻尼讓暫態消失後，物體以<strong>驅動頻率</strong>振動；驅動頻率接近固有頻率 <span data-latex="\omega_0=\sqrt{k/m}"></span> 時振幅最大，這就是共振。</p></div>
  <div class="legend" aria-label="受迫振動圖例">
    <span class="blue"><i class="dot"></i>位移 x、振幅 A</span>
    <span class="red"><i class="dot"></i>驅動力 F</span>
    <span class="green"><i class="dot"></i>速度 v</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="resonance-b1">固有角頻率<small></small></div>
  <div class="badge" id="resonance-b2">穩態振幅<small></small></div>
  <div class="badge" id="resonance-b3">相位落後<small></small></div>
  <div class="badge" id="resonance-b4">品質因子<small></small></div>
</div>
<div class="plot-wrap"><canvas id="resonance-canvas" role="img" aria-label="馬達曲柄驅動的彈簧振子與阻尼器動畫；位移與驅動力對時間的圖；穩態振幅對驅動角頻率的共振曲線，以及相位落後對驅動角頻率的圖，標出目前的驅動頻率。"></canvas></div>
<div class="controls">
  <div class="control"><label for="resonance-w">驅動角頻率 ω：<span id="resonance-w-out">4.00 rad/s</span></label>
    <input id="resonance-w" type="range" min="0.5" max="10" step="0.05" value="4"></div>
  <div class="control"><label for="resonance-b">阻尼係數 b：<span id="resonance-b-out">0.50 kg/s</span></label>
    <input id="resonance-b" type="range" min="0.2" max="4" step="0.05" value="0.5"></div>
  <div class="control"><label for="resonance-f0">驅動力振幅 F₀：<span id="resonance-f0-out">1.0 N</span></label>
    <input id="resonance-f0" type="range" min="0.5" max="2" step="0.1" value="1"></div>
  <div class="control"><label for="resonance-k">彈力常數 k：<span id="resonance-k-out">16 N/m</span></label>
    <input id="resonance-k" type="range" min="4" max="36" step="1" value="16"></div>
  <div class="control"><label for="resonance-m">質量 m：<span id="resonance-m-out">1.0 kg</span></label>
    <input id="resonance-m" type="range" min="0.5" max="2" step="0.1" value="1"></div>
  <div class="control"><label for="resonance-speed">播放速度：<span id="resonance-speed-out">1.00x</span></label>
    <input id="resonance-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="resonance-p-low">低於共振（ω = ω₀/2）</button>
  <button type="button" class="preset active" id="resonance-p-res">共振（ω = ω₀）</button>
  <button type="button" class="preset" id="resonance-p-high">高於共振（ω = 2ω₀）</button>
  <button type="button" class="preset" id="resonance-p-damp">阻尼大（峰變寬變矮）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="resonance-showF" checked>顯示驅動力 F（紅）</label>
  <label class="check"><input type="checkbox" id="resonance-showV" checked>顯示速度 v（綠）</label>
  <label class="check"><input type="checkbox" id="resonance-ref" checked>顯示 b = 0.5 kg/s 比較曲線</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>按預設件從靜止開始：先看 x–t 圖，振幅一開始不是馬上到位，而是慢慢爬升（暫態），右邊共振曲線上的空心圈（模擬目前振幅）一路爬到實心點（理論穩態振幅）。再按「低於共振」「高於共振」：穩態時物體都以<strong>驅動頻率</strong>振動，不是以自己的固有頻率；低頻時 x 幾乎與 F 同步（δ ≈ 0），高頻時幾乎反向（δ ≈ 180°），振幅都很小。</p>
  <p><strong>強調：</strong>共振時 δ = 90°，速度 v（綠）與驅動力 F（紅）方向始終相同，驅動力每一刻都在作正功，能量一直灌進去，直到阻尼消耗的功率與輸入相等，振幅才停止增加。所以阻尼越小，峰越高越窄（品質因子 Q 越大）；按「阻尼大」看峰變矮變寬。振幅最大處其實在 <span data-latex="\omega_r=\sqrt{\omega_0^2-b^2/2m^2}"></span>，略低於 ω₀，阻尼小時兩者幾乎相同。</p>
  <p><strong>生活中：</strong>盪鞦韆時配合鞦韆本身的擺動節奏、在它往前擺時推，很小的力就能越盪越高；用與酒杯固有頻率相同、夠大聲且持續的聲音可以把酒杯震破；洗衣機脫水起步時轉速經過機身的共振頻率，會短暫劇烈抖動，轉速更高後反而平穩；收音機選台是電路的共振。注意：1940 年塔科馬海峽吊橋的崩塌常被說成「共振」，其實是風引起的氣動彈性顫振（自激振動），穩定的風並不是週期性的驅動力，不要拿來當簡單共振的例子。</p>
</section>
<style>#resonance-canvas{height:min(70vh,600px);min-height:540px}
@media (max-width:760px){#resonance-canvas{height:760px;min-height:720px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const base = () => { set('resonance-f0', 1); set('resonance-k', 16); set('resonance-m', 1); };
      const presets = {
        'resonance-p-low': () => { base(); set('resonance-b', 0.5); set('resonance-w', 2); },
        'resonance-p-res': () => { base(); set('resonance-b', 0.5); set('resonance-w', 4); },
        'resonance-p-high': () => { base(); set('resonance-b', 0.5); set('resonance-w', 8); },
        'resonance-p-damp': () => { base(); set('resonance-b', 2.5); set('resonance-w', 4); }
      };
      const mark = id => document.querySelectorAll('#panel-resonance .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, fn] of Object.entries(presets)) {
        // 情境按鈕：從靜止重新開始，看得到暫態
        api.$(id).addEventListener('click', () => { fn(); mark(id); st = null; scaleRef = null; api.redraw(); });
      }
      for (const id of ['resonance-w', 'resonance-b', 'resonance-f0', 'resonance-k', 'resonance-m']) api.$(id).addEventListener('input', () => mark(null));
    },

    playback(api) { return api.number('resonance-speed'); },

    reset() { st = null; lastApiTime = 0; scaleRef = null; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (!st || now < lastApiTime) { st = freshState(); lastApiTime = now; scaleRef = null; }
      const W = w0Window(P, api);
      const dt = Math.min(0.1, Math.max(0, now - lastApiTime));
      lastApiTime = now;
      if (dt > 0) advance(P, st, dt, 20);

      api.setText('resonance-w-out', `${P.w.toFixed(2)} rad/s（ω/ω₀ = ${(P.w / P.w0).toFixed(2)}）`);
      api.setText('resonance-b-out', `${P.b.toFixed(2)} kg/s`);
      api.setText('resonance-f0-out', `${P.F0.toFixed(1)} N`);
      api.setText('resonance-k-out', `${P.k} N/m`);
      api.setText('resonance-m-out', `${P.m.toFixed(1)} kg`);
      api.setText('resonance-speed-out', `${api.number('resonance-speed').toFixed(2)}x`);

      const deg = P.delta * 180 / Math.PI;
      api.$('resonance-b1').innerHTML = `ω₀ = ${P.w0.toFixed(2)} rad/s<small>${api.math('\\omega_0=\\sqrt{k/m}')}　f₀ = ${(P.w0 / 2 / Math.PI).toFixed(3)} Hz</small>`;
      api.$('resonance-b2').innerHTML = `穩態振幅 A = ${fmtA(P.A)} m<small>${api.math('A=\\dfrac{F_0/m}{\\sqrt{(\\omega_0^2-\\omega^2)^2+(b\\omega/m)^2}}')}</small>`;
      api.$('resonance-b3').innerHTML = `相位落後 δ = ${deg.toFixed(1)}°<small>${api.math('\\tan\\delta=\\dfrac{b\\omega/m}{\\omega_0^2-\\omega^2}')}　${deg < 30 ? 'x 幾乎與 F 同步' : deg > 150 ? 'x 幾乎與 F 反向' : Math.abs(deg - 90) < 8 ? '共振：F 與 v 同相' : 'x 落後 F'}</small>`;
      api.$('resonance-b4').innerHTML = `Q = ${P.Q.toFixed(1)}<small>${api.math('Q=m\\omega_0/b')}　峰值 ${fmtA(P.Apeak)} m 在 ${api.math('\\omega_r')} = ${P.wr.toFixed(2)} rad/s</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('resonance-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, xt, rA, rD;
      if (compact) {
        const pad = 6;
        scene = { x: pad, y: pad, w: w - 2 * pad, h: 196 };
        xt = { x: pad, y: scene.y + scene.h + 8, w: w - 2 * pad, h: 170 };
        rA = { x: pad, y: xt.y + xt.h + 8, w: w - 2 * pad, h: 190 };
        rD = { x: pad, y: rA.y + rA.h + 8, w: w - 2 * pad, h: h - (rA.y + rA.h + 8) - pad };
      } else {
        const lw = Math.round(w * 0.55);
        scene = { x: 10, y: 10, w: lw - 10, h: Math.round(h * 0.47) };
        xt = { x: 10, y: scene.y + scene.h + 12, w: lw - 10, h: h - scene.h - 32 };
        rA = { x: lw + 14, y: 10, w: w - lw - 24, h: Math.round(h * 0.6) };
        rD = { x: lw + 14, y: rA.y + rA.h + 12, w: w - lw - 24, h: h - rA.h - 32 };
      }
      drawScene(api, ctx, P, st, scene, compact);
      drawXT(api, ctx, P, st, xt, W, compact);
      drawCurves(api, ctx, P, st, rA, rD, compact);
    }
  };
})();
