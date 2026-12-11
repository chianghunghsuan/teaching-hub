// 日食與月食。
// 真實數值：太陽半徑 696,000 km、地球半徑 6,371 km、月球半徑 1,737 km、日地距離 1 AU = 1.496×10⁸ km，
//   月地距離（中心）356,500 km（近地點）～ 406,700 km（遠地點）。太陽視半徑 s☉ ≈ 0.2666°。
// 日食：月球本影錐長 Lu = R月(AU − d)/(R☉ − R月) ≈ 37.4 萬 km。
//   地面觀察者看月球的視半徑 s月 = asin(R月/(d − R地))（月球在頭頂）。s月 > s☉ → 日全食；s月 < s☉ → 日環食。
//   觀察者離月影中心線 y（km），從他看月球中心偏離太陽中心 δ ≈ y/(d − R地)。
//   δ < |s月 − s☉|：全食或環食；δ < s月 + s☉：偏食；否則看不到。遮住太陽的比例用兩圓重疊面積計算。
// 月食：月球所在距離處，地球本影的角半徑 ρu = 1.02(π月 + π☉ − s☉)、半影 ρp = 1.02(π月 + π☉ + s☉)
//   （π 為地平視差 asin(R地/距離)，1.02 是大氣使影子略為放大的傳統修正）。
//   月面上每一點的亮度 = 從該點看出去太陽未被地球擋住的比例；本影內仍有被地球大氣折射進來的紅光（藍光被散射掉）。
// 為何不是每個月都有：白道與黃道夾 i = 5.145°。月球黃緯 β = asin(sin i · sin u)，u 為月球離升交點的角度。
//   新月時 |β| ≲ 1.5° 才可能有日食，滿月時 |β| ≲ 1.0° 才有本影月食（半影月食 ≲ 1.5°）。
//   交點線每年西退約 19.3°，所以兩次食季相隔約 173 天（食年 346.6 天）。
// 側視圖：地球與月球的大小按真實比例，距離大幅縮短（不按比例）；陰影錐的收斂點依真實比例換算到圖中。
(() => {
  const ID = 'eclipse';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const DEG = Math.PI / 180;
  const R_SUN = 696000, R_E = 6371, R_M = 1737.4, AU = 1.496e8;
  const INC = 5.145;                         // 白道與黃道夾角（度）
  const SYN = 29.530589, YEAR = 365.2422, NODE_REG = 19.3413;   // 朔望月、回歸年、交點每年西退（度）
  const S_SUN = Math.asin(R_SUN / AU) / DEG;  // 0.2666°
  const P_SUN = Math.asin(R_E / AU) / DEG;    // 太陽地平視差 0.0024°
  const V_SOL = 0.5, V_LUN = 0.508;           // 月球相對太陽、相對地影的角速度（°/h）
  const C = {
    ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', sun: '#facc15', sunEdge: '#ca8a04',
    moon: '#94a3b8', moonDark: '#334155', earth: '#60a5fa', earthNight: '#1e3a5f', umbra: 'rgba(15,23,42,.72)',
    pen: 'rgba(100,116,139,.28)', anti: 'rgba(124,58,237,.3)', obs: '#be123c', curve: '#ca8a04', orbit: '#7c3aed', node: '#ea580c'
  };
  const cache = { key: '', curve: null };

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13, bg = 'rgba(255,255,255,.88)') {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = bg; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r, title, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    if (title) text(ctx, title, r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mod = (v, p) => ((v % p) + p) % p;
  const fmtKm = v => Math.round(v).toLocaleString('en-US');
  function overlap(r1, r2, d) {
    if (r1 <= 0 || r2 <= 0 || d >= r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
    const a1 = Math.acos(clamp((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1));
    const a2 = Math.acos(clamp((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1));
    return r1 * r1 * (a1 - Math.sin(2 * a1) / 2) + r2 * r2 * (a2 - Math.sin(2 * a2) / 2);
  }
  function lerpRgb(a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)); }

  // ---------- 參數與幾何 ----------
  function readParams(api) {
    const P = {
      mode: api.$('eclipse-mode').value, d: api.number('eclipse-d'), y: api.number('eclipse-y'),
      beta: api.number('eclipse-beta'), node0: api.number('eclipse-node')
    };
    // 日食
    P.sM = Math.asin(R_M / (P.d - R_E)) / DEG;                 // 地面看月球視半徑（月在頭頂）
    P.Lu = R_M * (AU - P.d) / (R_SUN - R_M);                    // 月球本影錐長
    P.delta = P.y / (P.d - R_E) / DEG;                           // 觀察者看到的月日中心偏離（度）
    if (P.delta >= P.sM + S_SUN) P.solType = 'none';
    else if (P.delta <= Math.abs(P.sM - S_SUN)) P.solType = P.sM >= S_SUN ? 'total' : 'annular';
    else P.solType = 'partial';
    P.mag = Math.max(0, (S_SUN + P.sM - P.delta) / (2 * S_SUN));  // 食分（最大時月球蓋住太陽直徑的比例）
    P.solT = (S_SUN + P.sM + 0.14) / V_SOL;                       // 動畫半週期（h）
    // 月食
    P.piM = Math.asin(R_E / P.d) / DEG;
    P.sMg = Math.asin(R_M / P.d) / DEG;                          // 地心看月球視半徑
    P.rhoU = 1.02 * (P.piM + P_SUN - S_SUN);
    P.rhoP = 1.02 * (P.piM + P_SUN + S_SUN);
    P.LuE = R_E * AU / (R_SUN - R_E);                            // 地球本影錐長
    const b = Math.abs(P.beta);
    P.lunType = b <= P.rhoU - P.sMg ? 'total' : b < P.rhoU + P.sMg ? 'partial' : b < P.rhoP + P.sMg ? 'penumbral' : 'none';
    P.lunT = (P.rhoP + P.sMg + 0.2) / V_LUN;
    return P;
  }
  const SOL_NAME = { total: '日全食', annular: '日環食', partial: '日偏食', none: '看不到日食' };
  const LUN_NAME = { total: '月全食', partial: '月偏食', penumbral: '半影月食', none: '沒有月食' };

  // 月面上離地影中心 r（度）的點：看得到的太陽比例
  function lunarLight(P, r) {
    const s = 1.02 * S_SUN, E = 1.02 * (P.piM + P_SUN);
    return 1 - overlap(s, E, r) / (Math.PI * s * s);
  }
  function moonLut(P) {
    const key = 'lut|' + P.d;
    if (cache.lutKey === key) return cache.lut;
    const N = 400, rMax = P.rhoP + 3 * P.sMg, lut = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) lut[i] = lunarLight(P, rMax * i / N);
    cache.lutKey = key; cache.lut = { lut, N, rMax };
    return cache.lut;
  }
  // 月面某點顏色：亮面灰白，本影內是被大氣折射的紅光（越靠近本影邊緣越亮）
  function moonColor(P, L, r) {
    const f = L.lut[Math.min(L.N, Math.round(r / L.rMax * L.N))];
    const lit = [226, 223, 212];
    const red = [150, 58, 30];
    const g = 0.45 + 0.55 * clamp(r / P.rhoU, 0, 1);
    return lit.map((v, i) => v * f + red[i] * g * (1 - f) * 0.85);
  }
  function drawLunarMoon(ctx, P, cx, cy, mx, my, rPx, pxPerDeg) {
    // (mx, my)：月心離地影中心（度，y 向上）；在畫布 (cx, cy) 處畫半徑 rPx 的月球
    const L = moonLut(P);
    const R = Math.ceil(rPx), S = 2 * R + 2;
    const cv = cache.mcv && cache.mcv.width === S ? cache.mcv : (cache.mcv = Object.assign(document.createElement('canvas'), { width: S, height: S }));
    const c2 = cv.getContext('2d');
    const im = c2.createImageData(S, S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const dx = i - S / 2 + 0.5, dy = j - S / 2 + 0.5;
      const dd = Math.hypot(dx, dy);
      if (dd > rPx + 0.5) continue;
      const r = Math.hypot(mx + dx / pxPerDeg, my - dy / pxPerDeg);
      const col = moonColor(P, L, r);
      const o = 4 * (j * S + i);
      im.data[o] = col[0]; im.data[o + 1] = col[1]; im.data[o + 2] = col[2];
      im.data[o + 3] = Math.round(255 * clamp(rPx + 0.5 - dd, 0, 1));
    }
    c2.putImageData(im, 0, 0);
    ctx.drawImage(cv, cx - S / 2, cy - S / 2);
  }

  // ---------- 時間 ----------
  function solarX(P, api) { const h = api.time * 0.15; const T = P.solT; return { h: mod(h + T, 2 * T) - T }; }
  function lunarX(P, api) { const h = api.time * 0.35; const T = P.lunT; return { h: mod(h + T, 2 * T) - T }; }

  // ---------- 側視圖（日食）----------
  function drawSolarSide(api, ctx, P, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const cy = r.y + r.h / 2 + 10;
    const Re = Math.min(r.h * 0.3, compact ? 62 : 92), Rm = Re * R_M / R_E;
    const xe = r.x + r.w - Re - (compact ? 10 : 24);
    const xm = r.x + r.w * (compact ? 0.34 : 0.4);
    const Dm = (xe - Re) - xm;                                  // 月心到地面（圖中）
    const apex = xm + Dm * P.Lu / (P.d - R_E);                  // 本影錐頂（依真實比例換算）
    const slope = Rm / (apex - xm);
    // 太陽（不按比例）
    const Rs = r.h * 0.9;
    const sx = r.x - Rs + (compact ? 34 : 60);
    const sg = ctx.createRadialGradient(sx, cy, Rs * 0.9, sx, cy, Rs + 30);
    sg.addColorStop(0, 'rgba(250,204,21,.45)'); sg.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = sg; ctx.fillRect(r.x, r.y, Rs + 40 + (sx - r.x), r.h);
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sx, cy, Rs, 0, 2 * Math.PI); ctx.fill();
    // 陰影錐
    const xEnd = xe;                                            // 影子只畫到地球中心（只照到面向月球的半球）
    const yU = x => Rm - slope * (x - xm);                       // 本影邊界（上）
    const yP = x => Rm + slope * (x - xm);                       // 半影邊界（上）
    const fillPoly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, cy - y) : ctx.moveTo(x, cy - y)); ctx.closePath(); ctx.fill(); };
    const shade = () => {
      fillPoly([[xm, Rm], [xEnd, yP(xEnd)], [xEnd, -yP(xEnd)], [xm, -Rm]], C.pen);
      const xa = Math.min(apex, apex < xe - Re ? xEnd : xe);
      fillPoly([[xm, Rm], [xa, yU(xa)], [xa, -yU(xa)], [xm, -Rm]], C.umbra);
      if (apex < xe - Re) fillPoly([[apex, 0], [xEnd, -yU(xEnd)], [xEnd, yU(xEnd)]], C.anti);
    };
    shade();
    // 太陽光線（沿公切線往回延長到太陽）
    for (const s of [1, -1]) {
      api.strokeSegment(ctx, { x: sx + Rs * 0.2, y: cy - s * yU(sx + Rs * 0.2) }, { x: xm, y: cy - s * Rm }, C.sunEdge, 1, [4, 4], 0.7);
      api.strokeSegment(ctx, { x: sx + Rs * 0.2, y: cy - s * yP(sx + Rs * 0.2) }, { x: xm, y: cy - s * Rm }, C.sunEdge, 1, [4, 4], 0.7);
    }
    // 地球
    const eg = ctx.createLinearGradient(xe - Re, 0, xe + Re, 0);
    eg.addColorStop(0, '#bfdbfe'); eg.addColorStop(0.5, C.earth); eg.addColorStop(0.5, C.earthNight); eg.addColorStop(1, C.earthNight);
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(xe, cy, Re, 0, 2 * Math.PI); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(xe, cy, Re, 0, 2 * Math.PI); ctx.clip(); shade(); shade(); ctx.restore();
    for (const s of [1, -1]) {
      api.strokeSegment(ctx, { x: xm, y: cy - s * Rm }, { x: Math.min(apex, xEnd), y: cy - s * yU(Math.min(apex, xEnd)) }, '#0f172a', 1.4);
      if (apex < xe - Re) api.strokeSegment(ctx, { x: apex, y: cy }, { x: xEnd, y: cy + s * yU(xEnd) }, '#6d28d9', 1.4, [5, 4]);
      api.strokeSegment(ctx, { x: xm, y: cy - s * Rm }, { x: xEnd, y: cy - s * yP(xEnd) }, '#64748b', 1.2, [6, 4]);
    }
    // 月球
    ctx.fillStyle = C.moonDark; ctx.beginPath(); ctx.arc(xm, cy, Rm, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(xm, cy, Rm, Math.PI / 2, Math.PI * 1.5); ctx.fill();
    // 觀察者
    const yo = clamp(P.y / R_E * Re, -Re * 0.98, Re * 0.98);
    const ox = xe - Math.sqrt(Re * Re - yo * yo), oy = cy - yo;
    ctx.fillStyle = C.obs; ctx.beginPath(); ctx.arc(ox, oy, 5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    tag(ctx, '觀察者', ox - 10, oy - 16, C.obs, 'right');
    // 標籤
    tag(ctx, '太陽', r.x + (compact ? 8 : 14), r.y + r.h - 18, '#92400e', 'left');
    tag(ctx, '月球', xm, cy - Rm - 16, C.moonDark);
    tag(ctx, '地球', xe, cy + Re + 16, '#1d4ed8');
    if (!compact) {
      tag(ctx, '半影', (xm + xe - Re) / 2, cy - yP((xm + xe - Re) / 2) - 2 - 12, '#475569');
      tag(ctx, apex < xe - Re ? '本影錐頂在地面之前 → 偽本影（環食帶）' : '本影到達地面（全食帶）', (xm + xe - Re) / 2, cy + yP((xm + xe - Re) / 2) + 14, apex < xe - Re ? '#6d28d9' : '#0f172a');
    }
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '日食側視（食甚時）' : '日食側視（食甚時）：月影落在地球上');
    if (compact) text(ctx, '地月大小按比例，距離不按比例', r.x + r.w - 10, r.y + r.h - 12, C.axis, 13, 'right');
    else text(ctx, '地球、月球大小按比例；距離與太陽不按比例', r.x + r.w - 10, r.y + 22, C.axis, 13, 'right');
  }

  // ---------- 側視圖（月食）----------
  function drawLunarSide(api, ctx, P, r, compact, mNow) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const cy = r.y + r.h / 2 + 12;
    const Re = Math.min(r.h * 0.17, compact ? 34 : 50);
    const xe = r.x + r.w * (compact ? 0.36 : 0.36);
    const Dm = r.x + r.w - (compact ? 40 : 70) - xe;
    const xm = xe + Dm;
    const slope = Re / (Dm * P.LuE / P.d);
    const Rs = r.h * 0.9, sx = r.x - Rs + (compact ? 30 : 50);
    const sg = ctx.createRadialGradient(sx, cy, Rs * 0.9, sx, cy, Rs + 30);
    sg.addColorStop(0, 'rgba(250,204,21,.45)'); sg.addColorStop(1, 'rgba(250,204,21,0)');
    ctx.fillStyle = sg; ctx.fillRect(r.x, r.y, Rs + 40 + (sx - r.x), r.h);
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sx, cy, Rs, 0, 2 * Math.PI); ctx.fill();
    const xEnd = r.x + r.w;
    const yU = x => Re - slope * (x - xe), yP = x => Re + slope * (x - xe);
    const poly = (pts, col) => { ctx.fillStyle = col; ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, cy - y) : ctx.moveTo(x, cy - y)); ctx.closePath(); ctx.fill(); };
    poly([[xe, Re], [xEnd, yP(xEnd)], [xEnd, -yP(xEnd)], [xe, -Re]], C.pen);
    poly([[xe, Re], [xEnd, yU(xEnd)], [xEnd, -yU(xEnd)], [xe, -Re]], 'rgba(127,29,29,.30)');
    for (const s of [1, -1]) {
      api.strokeSegment(ctx, { x: xe, y: cy - s * Re }, { x: xEnd, y: cy - s * yU(xEnd) }, '#0f172a', 1.3);
      api.strokeSegment(ctx, { x: xe, y: cy - s * Re }, { x: xEnd, y: cy - s * yP(xEnd) }, '#64748b', 1.2, [6, 4]);
      api.strokeSegment(ctx, { x: sx + Rs * 0.2, y: cy - s * yU(sx + Rs * 0.2) }, { x: xe, y: cy - s * Re }, C.sunEdge, 1, [4, 4], 0.7);
    }
    // 大氣折射：紅光彎進本影；藍光在大氣中被散射
    const red = api.wavelengthColor(650), blue = api.wavelengthColor(460);
    for (const s of [1, -1]) {
      const p0 = { x: xe - Re * 1.6, y: cy - s * (Re + 3) }, p1 = { x: xe, y: cy - s * (Re + 3) };
      const p2 = { x: xe + Dm * 0.92, y: cy - s * Re * 0.15 };
      api.strokeSegment(ctx, p0, p1, red, 2);
      api.strokeSegment(ctx, p1, p2, red, 2, null, 0.85);
      for (const [dx, dy] of [[-10, -14], [4, -16]]) api.drawArrow(ctx, xe - Re * 0.3 + dx * 0.2, cy - s * (Re + 4), xe - Re * 0.3 + dx, cy - s * (Re + 4) + s * dy, blue, 0.6);
    }
    ctx.fillStyle = 'rgba(147,197,253,.55)'; ctx.beginPath(); ctx.arc(xe, cy, Re + 5, 0, 2 * Math.PI); ctx.fill();
    const eg = ctx.createLinearGradient(xe - Re, 0, xe + Re, 0);
    eg.addColorStop(0, '#bfdbfe'); eg.addColorStop(0.5, C.earth); eg.addColorStop(0.5, C.earthNight); eg.addColorStop(1, C.earthNight);
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(xe, cy, Re, 0, 2 * Math.PI); ctx.fill();
    // 月球（此刻離地影中心的距離畫成上下偏移）
    const pxDeg = Re * (P.d * DEG) / R_E;
    const rNow = Math.hypot(mNow.x, mNow.y);
    const my = cy - rNow * pxDeg * (P.beta < 0 ? -1 : 1);
    drawLunarMoon(ctx, P, xm, my, 0, rNow * (P.beta < 0 ? -1 : 1), Re * R_M / R_E, pxDeg);
    tag(ctx, '太陽', r.x + 10, r.y + r.h - 18, '#92400e', 'left');
    tag(ctx, '地球', xe, cy + Re + 18, '#1d4ed8');
    tag(ctx, '月球', xm, my - Re * R_M / R_E - 14, C.moonDark);
    if (!compact) {
      tag(ctx, '地球本影', xe + Dm * 0.55, cy, '#7f1d1d');
      tag(ctx, '半影', xe + Dm * 0.55, cy - yP(xe + Dm * 0.55) + 16, '#475569');
      tag(ctx, '紅光經大氣折射進入本影；藍光被散射', xe - Re, cy - Re - 34, '#9f1239', 'left');
    }
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '月食側視' : '月食側視：月球進入地球的影子');
    if (compact) text(ctx, '地月大小按比例，距離不按比例', r.x + r.w - 10, r.y + r.h - 12, C.axis, 13, 'right');
    else text(ctx, '地球、月球大小按比例；距離與太陽不按比例', r.x + r.w - 10, r.y + 22, C.axis, 13, 'right');
  }

  // ---------- 天空中的樣子 ----------
  function skyBox(r) {
    const sz = Math.min(r.w - 20, r.h - 92);
    return { x: r.x + (r.w - sz) / 2, y: r.y + 30, w: sz, h: sz };
  }
  function drawSolarSky(ctx, P, r, x) {
    panel(ctx, r, '觀察者看到的太陽（面向南方）');
    const b = skyBox(r);
    const sep = Math.hypot(x, P.delta);
    const cover = overlap(S_SUN, P.sM, sep) / (Math.PI * S_SUN * S_SUN);
    const vis = 1 - cover;
    const dark = Math.pow(vis, 0.35);
    const sky = lerpRgb([11, 18, 32], [96, 150, 214], dark);
    ctx.fillStyle = `rgb(${sky})`; ctx.fillRect(b.x, b.y, b.w, b.h);
    const k = b.w * 0.27 / S_SUN;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    if (cover > 0.999) {   // 全食：日冕
      const g = ctx.createRadialGradient(cx, cy, S_SUN * k * 0.95, cx, cy, S_SUN * k * 2.6);
      g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.3, 'rgba(226,232,240,.35)'); g.addColorStop(1, 'rgba(226,232,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, S_SUN * k * 2.6, 0, 2 * Math.PI); ctx.fill();
    }
    ctx.fillStyle = '#fff7d6'; ctx.beginPath(); ctx.arc(cx, cy, S_SUN * k, 0, 2 * Math.PI); ctx.fill();
    // 月球在東邊（左）往西（右）的反方向：月球相對太陽由西向東移，面向南方時由右往左
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cx + x * k, cy + P.delta * k, P.sM * k, 0, 2 * Math.PI); ctx.fill();
    if (cover > 0.999) { ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.restore();
    text(ctx, '東', b.x + 8, b.y + b.h - 14, '#e2e8f0', 13);
    text(ctx, '西', b.x + b.w - 8, b.y + b.h - 14, '#e2e8f0', 13, 'right');
    text(ctx, '月球由西向東移 ←', b.x + b.w / 2, b.y + 14, '#e2e8f0', 13, 'center');
    const now = cover > 0.999 ? '此刻：全食（看得到日冕）' : cover > 0 && sep <= S_SUN - P.sM ? '此刻：環食（金環）' : cover > 0 ? `此刻：太陽被遮住 ${(cover * 100).toFixed(1)}%` : '此刻：太陽沒有被遮住';
    text(ctx, now, r.x + 10, b.y + b.h + 18, C.ink, 13, 'left', 'middle', 'bold ');
    text(ctx, `本地最大：${SOL_NAME[P.solType]}${P.solType === 'none' ? '' : `，食分 ${Math.min(P.mag, 9.99).toFixed(3)}`}`, r.x + 10, b.y + b.h + 40, C.obs, 13, 'left', 'middle', 'bold ');
    return cover;
  }
  function drawLunarSky(ctx, P, r, mNow) {
    panel(ctx, r, '從地球看月球穿過地影');
    const b = skyBox(r);
    ctx.fillStyle = '#0b1220'; ctx.fillRect(b.x, b.y, b.w, b.h);
    const half = P.rhoP + P.sMg + 0.15;
    const k = b.w / 2 / half;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
    ctx.fillStyle = 'rgba(148,163,184,.10)'; ctx.beginPath(); ctx.arc(cx, cy, P.rhoP * k, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = 'rgba(148,163,184,.12)'; ctx.beginPath(); ctx.arc(cx, cy, P.rhoU * k, 0, 2 * Math.PI); ctx.fill();
    ctx.setLineDash([5, 4]); ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(203,213,225,.55)'; ctx.beginPath(); ctx.arc(cx, cy, P.rhoP * k, 0, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = 'rgba(248,113,113,.7)'; ctx.beginPath(); ctx.arc(cx, cy, P.rhoU * k, 0, 2 * Math.PI); ctx.stroke();
    ctx.strokeStyle = 'rgba(250,204,21,.45)'; ctx.beginPath(); ctx.moveTo(b.x, cy - P.beta * k); ctx.lineTo(b.x + b.w, cy - P.beta * k); ctx.stroke();
    ctx.setLineDash([]);
    drawLunarMoon(ctx, P, cx + mNow.x * k, cy - mNow.y * k, mNow.x, mNow.y, P.sMg * k, k);
    ctx.restore();
    text(ctx, '地球半影', cx, cy - P.rhoP * k + 14, '#cbd5e1', 13, 'center');
    text(ctx, '地球本影', cx, cy - P.rhoU * k + 14, '#fca5a5', 13, 'center');
    text(ctx, '月球軌跡', b.x + 8, cy - P.beta * k + (P.beta > 0 ? -12 : 12), '#fde68a', 13);
    const rr = Math.hypot(mNow.x, mNow.y);
    const st = rr <= P.rhoU - P.sMg ? '此刻：月球整個在本影內（紅銅色）' : rr < P.rhoU + P.sMg ? '此刻：月球部分進入本影' : rr < P.rhoP + P.sMg ? '此刻：只在半影中（稍微變暗）' : '此刻：月球在地影外';
    text(ctx, st, r.x + 10, b.y + b.h + 18, C.ink, 13, 'left', 'middle', 'bold ');
    text(ctx, `這次：${LUN_NAME[P.lunType]}（月球偏離 ${P.beta.toFixed(2)}°）`, r.x + 10, b.y + b.h + 40, '#9f1239', 13, 'left', 'middle', 'bold ');
  }

  // ---------- 月球視直徑對月地距離（全食或環食）----------
  function drawSizeGraph(ctx, P, r, compact) {
    panel(ctx, r, '視直徑：月球（隨距離）與太陽');
    const pad = { l: 46, r: 12, t: 30, b: 30 };
    const d0 = 356500, d1 = 406700, y0 = 0.48, y1 = 0.59;
    const XX = d => r.x + pad.l + (r.w - pad.l - pad.r) * (d - d0) / (d1 - d0);
    const YY = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * (v - y0) / (y1 - y0);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (const v of [0.5, 0.55]) { ctx.beginPath(); ctx.moveTo(XX(d0), YY(v)); ctx.lineTo(XX(d1), YY(v)); ctx.stroke(); text(ctx, `${v.toFixed(2)}°`, XX(d0) - 5, YY(v), C.axis, 12, 'right'); }
    for (const d of [360000, 380000, 400000]) text(ctx, `${d / 10000}萬`, XX(d), r.y + r.h - 18, C.axis, 12, 'center');
    text(ctx, 'km', r.x + r.w - 8, r.y + r.h - 18, C.axis, 12, 'right');
    // 太陽視直徑（地球公轉軌道略橢圓：0.524°～0.542°）
    ctx.fillStyle = 'rgba(250,204,21,.25)'; ctx.fillRect(XX(d0), YY(0.542), XX(d1) - XX(d0), YY(0.524) - YY(0.542));
    ctx.strokeStyle = C.sunEdge; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(XX(d0), YY(2 * S_SUN)); ctx.lineTo(XX(d1), YY(2 * S_SUN)); ctx.stroke();
    ctx.strokeStyle = C.moonDark; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const d = d0 + (d1 - d0) * i / 60; const v = 2 * Math.asin(R_M / (d - R_E)) / DEG; i ? ctx.lineTo(XX(d), YY(v)) : ctx.moveTo(XX(d), YY(v)); }
    ctx.stroke();
    text(ctx, '太陽', XX(d1) - 4, YY(2 * S_SUN) - 11, '#92400e', 13, 'right', 'middle', 'bold ');
    text(ctx, '月球', XX(d0) + 8, YY(2 * Math.asin(R_M / (d0 - R_E)) / DEG) + 12, C.moonDark, 13, 'left', 'middle', 'bold ');
    text(ctx, compact ? '月較大→全食' : '月球比太陽大 → 全食', XX(d1) - 4, YY(0.575), C.moonDark, 13, 'right', 'middle', 'bold ');
    text(ctx, compact ? '月較小→環食' : '月球比太陽小 → 環食', XX(d0) + 6, YY(0.494), '#6d28d9', 13, 'left', 'middle', 'bold ');
    ctx.fillStyle = C.obs; ctx.beginPath(); ctx.arc(XX(P.d), YY(2 * P.sM), 5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  // ---------- 穿過地球大氣的陽光：藍光被散射（∝ 1/λ⁴），剩下紅光 ----------
  function drawSpectrum(api, ctx, r, compact) {
    panel(ctx, r, compact ? '陽光斜穿大氣後剩下的顏色' : '陽光掠過地球大氣後剩下的顏色（散射 ∝ 1/λ⁴）');
    const x0 = r.x + 14, x1 = r.x + r.w - 14, yA = r.y + 36, hb = Math.max(18, (r.h - 78) / 2);
    const tau = 3.2;                         // 550 nm 處沿掠射路徑的散射光學厚度（示意）
    for (let i = 0; i < x1 - x0; i++) {
      const nm = 400 + 300 * i / (x1 - x0);
      const [R, G, B] = api.wavelengthRgb(nm);
      const T = Math.exp(-tau * Math.pow(550 / nm, 4));
      ctx.fillStyle = `rgb(${R},${G},${B})`; ctx.fillRect(x0 + i, yA, 1.5, hb);
      ctx.fillStyle = `rgb(${Math.round(R * T)},${Math.round(G * T)},${Math.round(B * T)})`; ctx.fillRect(x0 + i, yA + hb + 8, 1.5, hb);
    }
    text(ctx, '原本的陽光', x0 + 4, yA + hb / 2, '#ffffff', 13, 'left', 'middle', 'bold ');
    text(ctx, '穿過大氣後', x0 + 4, yA + hb * 1.5 + 8, '#e2e8f0', 13, 'left', 'middle', 'bold ');
    text(ctx, '400 nm', x0, r.y + r.h - 12, C.axis, 12, 'left');
    text(ctx, '700 nm', x1, r.y + r.h - 12, C.axis, 12, 'right');
    text(ctx, '→ 只剩紅光折射進本影', (x0 + x1) / 2, r.y + r.h - 12, '#9f1239', 13, 'center', 'middle', 'bold ');
  }

  // ---------- 隨時間變化的曲線 ----------
  function curveData(P) {
    const key = [P.mode, P.d, P.y, P.beta].join('|');
    if (cache.key === key) return cache.curve;
    const pts = [];
    if (P.mode === 'solar') {
      const T = P.solT;
      for (let i = 0; i <= 240; i++) { const h = -T + 2 * T * i / 240; const x = V_SOL * h; pts.push([h, overlap(S_SUN, P.sM, Math.hypot(x, P.delta)) / (Math.PI * S_SUN * S_SUN)]); }
    } else {
      const T = P.lunT, L = moonLut(P), n = 13;
      let full = 0;
      for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) { const u = (a + 0.5) / n * 2 - 1, v = (c + 0.5) / n * 2 - 1; if (u * u + v * v <= 1) full++; }
      for (let i = 0; i <= 200; i++) {
        const h = -T + 2 * T * i / 200, mx = -V_LUN * h;
        let sum = 0;
        for (let a = 0; a < n; a++) for (let c = 0; c < n; c++) {
          const u = (a + 0.5) / n * 2 - 1, v = (c + 0.5) / n * 2 - 1;
          if (u * u + v * v > 1) continue;
          const r = Math.hypot(mx + u * P.sMg, P.beta + v * P.sMg);
          sum += L.lut[Math.min(L.N, Math.round(r / L.rMax * L.N))];
        }
        pts.push([h, sum / full]);
      }
    }
    cache.key = key; cache.curve = pts;
    return pts;
  }
  function drawTimeGraph(ctx, P, r, hNow, compact) {
    const solar = P.mode === 'solar';
    panel(ctx, r, solar ? (compact ? '太陽被遮住的比例' : '觀察者看到太陽被遮住的面積比例') : (compact ? '月球亮度（直射陽光）' : '月球受到的直射陽光（相對於滿月）'));
    const pts = curveData(P);
    const T = solar ? P.solT : P.lunT;
    const pad = { l: 46, r: 14, t: 34, b: 34 };
    const XX = h => r.x + pad.l + (r.w - pad.l - pad.r) * (h + T) / (2 * T);
    const YY = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * v;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = 0; v <= 1.0001; v += 0.25) { ctx.beginPath(); ctx.moveTo(XX(-T), YY(v)); ctx.lineTo(XX(T), YY(v)); ctx.stroke(); text(ctx, `${Math.round(v * 100)}%`, XX(-T) - 5, YY(v), C.axis, 12, 'right'); }
    const st = T > 2.5 ? 1 : 0.5;
    for (let h = Math.ceil(-T / st) * st; h <= T; h += st) {
      ctx.beginPath(); ctx.moveTo(XX(h), YY(0)); ctx.lineTo(XX(h), YY(1)); ctx.stroke();
      if (XX(h) < r.x + r.w - 70) text(ctx, `${h > 0 ? '+' : ''}${+h.toFixed(1)}`, XX(h), r.y + r.h - 24, C.axis, 12, 'center');
    }
    text(ctx, '距食甚（小時）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    const col = solar ? '#334155' : '#b45309';
    ctx.strokeStyle = col; ctx.lineWidth = 2.6; ctx.beginPath();
    pts.forEach(([h, v], i) => { i ? ctx.lineTo(XX(h), YY(v)) : ctx.moveTo(XX(h), YY(v)); }); ctx.stroke();
    let v0 = 0;
    for (let i = 1; i < pts.length; i++) if (pts[i][0] >= hNow) { const [h0, a] = pts[i - 1], [h1, c] = pts[i]; v0 = a + (c - a) * (hNow - h0) / (h1 - h0 || 1); break; }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(XX(hNow), YY(0)); ctx.lineTo(XX(hNow), YY(1)); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(XX(hNow), YY(v0), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    if (!solar && !compact) text(ctx, '本影中仍有大氣折射的紅光', r.x + r.w - 10, r.y + 16, '#9f1239', 13, 'right');
  }

  // ---------- 交點：為何不是每個月都有日月食 ----------
  function nodeState(P, t) {
    const lamS = 360 * t / YEAR;                       // 太陽黃經（任意起點）
    const Om = P.node0 - NODE_REG * t / 365.25;        // 升交點黃經（逐年西退）
    const lamM = lamS + 360 * t / SYN;                 // 月球黃經（t = 0 為新月）
    const beta = Math.asin(Math.sin(INC * DEG) * Math.sin((lamM - Om) * DEG)) / DEG;
    return { lamS, Om, lamM, beta };
  }
  const solarKind = b => Math.abs(b) < 0.95 ? '日全食或日環食' : Math.abs(b) < 1.5 ? '日偏食' : '';
  const lunarKind = b => Math.abs(b) < 0.45 ? '月全食' : Math.abs(b) < 0.96 ? '月偏食' : Math.abs(b) < 1.5 ? '半影月食' : '';
  function yearEvents(P, t0) {
    const ev = [];
    for (let k = Math.floor(t0 / SYN) - 1; k * SYN < t0 + 366; k++) {
      for (const [tt, full] of [[k * SYN, false], [k * SYN + SYN / 2, true]]) {
        if (tt < t0 || tt > t0 + 365.25) continue;
        const b = nodeState(P, tt).beta;
        ev.push({ t: tt, full, beta: b, kind: full ? lunarKind(b) : solarKind(b) });
      }
    }
    return ev;
  }
  function drawOblique(api, ctx, P, r, t, compact) {
    panel(ctx, r, compact ? '斜看地球公轉一年（白道傾斜放大 4 倍）' : '斜看地球公轉一年：白道傾斜（放大 4 倍示意）');
    const E = 32 * DEG;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + 14;
    const A = Math.min(r.w * 0.4, (r.h - 110) / 2 / Math.sin(E) * 0.8);
    const rm = A * 0.26, inc = INC * 4 * DEG;
    const proj = (X, Y, Z) => ({ x: cx + X * A, y: cy - Y * A * Math.sin(E) - Z * A * Math.cos(E) });
    const S = nodeState(P, t);
    const lamE = S.lamS + 180;
    // 食季：太陽方向接近交點線（|5.145° sin(λ☉ − Ω)| < 1.5°）
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#cbd5e1'; ctx.beginPath();
    for (let i = 0; i <= 120; i++) { const a = 2 * Math.PI * i / 120; const p = proj(Math.cos(a), Math.sin(a), 0); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
    ctx.stroke();
    const lim = Math.asin(1.5 / INC) / DEG;
    ctx.strokeStyle = 'rgba(234,88,12,.55)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (const base of [S.Om + 180, S.Om]) {   // 地球黃經 = 太陽黃經 + 180°
      ctx.beginPath();
      for (let i = 0; i <= 30; i++) { const a = (base - lim + 2 * lim * i / 30) * DEG; const p = proj(Math.cos(a), Math.sin(a), 0); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }
      ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // 太陽
    const sp = proj(0, 0, 0);
    ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(sp.x, sp.y, compact ? 14 : 18, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = C.sunEdge; ctx.lineWidth = 1.5; ctx.stroke();
    // 地月系統（目前位置＋三個季節位置的淡影）
    const nHat = [Math.cos(S.Om * DEG), Math.sin(S.Om * DEG)], mHat = [-nHat[1], nHat[0]];
    const moonAt = (ex, ey, u) => {
      const c = Math.cos(u), s = Math.sin(u);
      return proj(ex + (c * nHat[0] + s * Math.cos(inc) * mHat[0]) * rm / A,
        ey + (c * nHat[1] + s * Math.cos(inc) * mHat[1]) * rm / A, s * Math.sin(inc) * rm / A);
    };
    const system = (lam, alpha, isNow) => {
      const ex = Math.cos(lam * DEG), ey = Math.sin(lam * DEG);
      const ep = proj(ex, ey, 0);
      // 白道：上半（黃道面以北）實線，下半虛線
      for (const up of [true, false]) {
        ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = C.orbit; ctx.lineWidth = isNow ? 2 : 1.4;
        if (!up) ctx.setLineDash([4, 4]);
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const u = (up ? 0 : Math.PI) + Math.PI * i / 60;
          const p = moonAt(ex, ey, u); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
        }
        ctx.stroke(); ctx.restore();
      }
      // 交點線
      const n1 = proj(ex + nHat[0] * rm * 1.35 / A, ey + nHat[1] * rm * 1.35 / A, 0), n2 = proj(ex - nHat[0] * rm * 1.35 / A, ey - nHat[1] * rm * 1.35 / A, 0);
      api.strokeSegment(ctx, n1, n2, C.node, isNow ? 2 : 1.2, null, alpha);
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.fillStyle = C.earth; ctx.beginPath(); ctx.arc(ep.x, ep.y, isNow ? 8 : 6, 0, 2 * Math.PI); ctx.fill();
      ctx.restore();
      return { ep, n1, n2, ex, ey };
    };
    for (let q = 1; q < 4; q++) system(lamE + 90 * q, 0.28, false);
    const now = system(lamE, 1, true);
    api.strokeSegment(ctx, sp, now.ep, C.sunEdge, 1.2, [3, 4], 0.9);
    // 月球（目前）
    const u = (S.lamM - S.Om) * DEG;
    const mp = moonAt(now.ex, now.ey, u);
    const foot = proj(now.ex + (Math.cos(u) * nHat[0] + Math.sin(u) * Math.cos(inc) * mHat[0]) * rm / A, now.ey + (Math.cos(u) * nHat[1] + Math.sin(u) * Math.cos(inc) * mHat[1]) * rm / A, 0);
    api.strokeSegment(ctx, foot, mp, C.orbit, 1, [2, 2], 0.8);
    ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = C.moonDark; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mp.x, mp.y, 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    tag(ctx, '交點線', now.n1.x, now.n1.y - 12, C.node);
    tag(ctx, '太陽', sp.x, sp.y + (compact ? 26 : 30), '#92400e');
    const legY = r.y + r.h - 16;
    ctx.strokeStyle = 'rgba(234,88,12,.55)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(r.x + 12, legY); ctx.lineTo(r.x + 34, legY); ctx.stroke();
    text(ctx, compact ? '食季（交點線對準太陽）' : '食季：交點線指向太陽附近，新月、滿月才會落在黃道上', r.x + 42, legY, '#9a3412', 13, 'left', 'middle', 'bold ');
    text(ctx, '白道在黃道面上方：實線；下方：虛線', r.x + 12, r.y + 38, C.orbit, 13);
  }
  function drawBetaGraph(ctx, P, r, t, ev, compact) {
    panel(ctx, r, compact ? '新月、滿月時月球偏離黃道 β' : '新月（●）、滿月（○）時月球偏離黃道的角度 β');
    const t0 = Math.floor(t / 365.25) * 365.25;
    const pad = { l: 40, r: 12, t: 34, b: 34 };
    const XX = tt => r.x + pad.l + (r.w - pad.l - pad.r) * (tt - t0) / 365.25;
    const YY = b => r.y + pad.t + (r.h - pad.t - pad.b) * (6 - b) / 12;
    ctx.fillStyle = 'rgba(234,88,12,.12)'; ctx.fillRect(XX(t0), YY(1.5), XX(t0 + 365.25) - XX(t0), YY(-1.5) - YY(1.5));
    ctx.fillStyle = 'rgba(190,18,60,.10)'; ctx.fillRect(XX(t0), YY(0.96), XX(t0 + 365.25) - XX(t0), YY(-0.96) - YY(0.96));
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let b = -6; b <= 6; b += 2) { ctx.beginPath(); ctx.moveTo(XX(t0), YY(b)); ctx.lineTo(XX(t0 + 365.25), YY(b)); ctx.stroke(); text(ctx, `${b}°`, XX(t0) - 5, YY(b), C.axis, 12, 'right'); }
    for (let m = 0; m <= 12; m += compact ? 3 : 1) {
      const tt = t0 + m * 365.25 / 12;
      ctx.beginPath(); ctx.moveTo(XX(tt), YY(6)); ctx.lineTo(XX(tt), YY(-6)); ctx.stroke();
      if (m < 12) text(ctx, `${m}`, XX(tt), r.y + r.h - 24, C.axis, 12, 'center');
    }
    text(ctx, '月（從今年起算）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    // 月球黃緯的連續變化
    ctx.strokeStyle = 'rgba(124,58,237,.35)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i <= 900; i++) { const tt = t0 + 365.25 * i / 900; const y = YY(nodeState(P, tt).beta); i ? ctx.lineTo(XX(tt), y) : ctx.moveTo(XX(tt), y); }
    ctx.stroke();
    for (const e of ev) {
      const hit = !!e.kind;
      ctx.beginPath(); ctx.arc(XX(e.t), YY(e.beta), hit ? 6 : 4, 0, 2 * Math.PI);
      if (e.full) { ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = hit ? '#be123c' : '#64748b'; ctx.lineWidth = hit ? 2.4 : 1.4; ctx.stroke(); }
      else { ctx.fillStyle = hit ? '#9a3412' : '#334155'; ctx.fill(); }
    }
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(XX(t), YY(6)); ctx.lineTo(XX(t), YY(-6)); ctx.stroke();
    if (!compact) {
      text(ctx, '±1.5°：可能日食／半影月食', r.x + r.w - 16, YY(1.5) - 9, '#9a3412', 13, 'right');
      text(ctx, '±1°：本影月食', r.x + r.w - 16, YY(-0.96) + 10, '#9f1239', 13, 'right');
    }
  }
  function drawNodeSide(ctx, P, r, t, compact) {
    panel(ctx, r, compact ? '最近的新月、滿月（側看）' : '最近一次新月、滿月：從側面看（β 放大示意）');
    const kNew = Math.round(t / SYN), tN = kNew * SYN;
    const kFull = Math.round((t - SYN / 2) / SYN), tF = kFull * SYN + SYN / 2;
    const rows = [
      { label: '新月', b: nodeState(P, tN).beta, full: false },
      { label: '滿月', b: nodeState(P, tF).beta, full: true }
    ];
    const rowH = (r.h - 30) / 2;
    rows.forEach((row, i) => {
      const y0 = r.y + 30 + rowH * i + rowH / 2 + 4;
      const k = Math.min(rowH * 0.42 / 6, 9);           // 每度幾 px
      const xs = r.x + 22, xe = r.x + r.w - (compact ? 40 : 60), xm = row.full ? xe + (compact ? 26 : 40) : (xs + xe) / 2 + 30;
      ctx.fillStyle = 'rgba(234,88,12,.12)'; ctx.fillRect(xs, y0 - 1.5 * k, r.w - 34, 3 * k);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(xs, y0); ctx.lineTo(r.x + r.w - 10, y0); ctx.stroke();
      ctx.fillStyle = C.sun; ctx.beginPath(); ctx.arc(xs, y0, 9, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = C.earth; ctx.beginPath(); ctx.arc(xe, y0, 1.2 * k + 2, 0, 2 * Math.PI); ctx.fill();
      const my = y0 - row.b * k;
      ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = C.moonDark; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(xm, my, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      const kind = row.full ? lunarKind(row.b) : solarKind(row.b);
      const msg = `${row.label}：β = ${row.b >= 0 ? '+' : ''}${row.b.toFixed(2)}° → ${kind || (row.full ? '月球從地影上下方經過' : '月影從地球上下方經過')}`;
      text(ctx, msg, xs + 16, r.y + 30 + rowH * i + 12, kind ? '#9f1239' : C.axis, 13, 'left', 'middle', 'bold ');
    });
  }

  const PRESETS = {
    'eclipse-p-total': { mode: 'solar', d: 360000, y: 0 },
    'eclipse-p-annular': { mode: 'solar', d: 405000, y: 0 },
    'eclipse-p-partial': { mode: 'solar', d: 384400, y: 2200 },
    'eclipse-p-ltotal': { mode: 'lunar', d: 384400, beta: 0.15 },
    'eclipse-p-lpartial': { mode: 'lunar', d: 384400, beta: 0.72 },
    'eclipse-p-lpen': { mode: 'lunar', d: 384400, beta: 1.2 },
    'eclipse-p-nodes': { mode: 'nodes' }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>日食與月食</h2>
  <p class="module-copy">新月時月球擋住太陽、月影落在地球上，形成<strong>日食</strong>；滿月時月球進入地球的影子，形成<strong>月食</strong>。月球離地球近時看起來比太陽大（日全食），遠時較小（日環食）。白道與黃道夾約 5.1°，只有新月、滿月剛好發生在交點附近時才有日月食。</p></div>
  <div class="legend" aria-label="日食與月食圖例">
    <span class="yellow"><i class="dot"></i>太陽、太陽光</span>
    <span style="color:#0f172a"><i class="dot" style="background:#0f172a"></i>本影</span>
    <span style="color:#64748b"><i class="dot" style="background:#94a3b8"></i>半影</span>
    <span class="purple"><i class="dot"></i>偽本影／白道</span>
    <span class="red"><i class="dot"></i>觀察者／被折射的紅光</span>
    <span class="orange"><i class="dot"></i>交點線、食季</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="eclipse-b1">…<small></small></div>
  <div class="badge" id="eclipse-b2">…<small></small></div>
  <div class="badge" id="eclipse-b3">…<small></small></div>
  <div class="badge" id="eclipse-b4">…<small></small></div>
</div>
<div class="plot-wrap"><canvas id="eclipse-canvas" role="img" aria-label="日食、月食的側視幾何（地月大小按比例、距離不按比例），觀察者看到的太陽或月球，以及隨時間變化的遮蔽比例；交點模式顯示傾斜的白道、交點線與一年中新月滿月時月球偏離黃道的角度。"></canvas></div>
<div class="controls">
  <div class="control"><label for="eclipse-mode">模式</label>
    <select id="eclipse-mode"><option value="solar" selected>日食</option><option value="lunar">月食</option><option value="nodes">為何不是每個月都有（交點）</option></select></div>
  <div class="control ecl-sl"><label for="eclipse-d">月地距離 d：<span id="eclipse-d-out">360,000 km</span></label>
    <input id="eclipse-d" type="range" min="356500" max="406700" step="100" value="360000"></div>
  <div class="control ecl-s"><label for="eclipse-y">觀察者離月影中心線：<span id="eclipse-y-out">0 km</span></label>
    <input id="eclipse-y" type="range" min="0" max="4500" step="10" value="0"></div>
  <div class="control ecl-l"><label for="eclipse-beta">月球偏離地影中心（食甚時）：<span id="eclipse-beta-out">0.15°</span></label>
    <input id="eclipse-beta" type="range" min="-1.6" max="1.6" step="0.01" value="0.15"></div>
  <div class="control ecl-n"><label for="eclipse-node">交點線起始方向：<span id="eclipse-node-out">20°</span></label>
    <input id="eclipse-node" type="range" min="0" max="360" step="1" value="20"></div>
  <div class="control"><label for="eclipse-speed">播放速度：<span id="eclipse-speed-out">1.00x</span></label>
    <input id="eclipse-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="eclipse-p-total">日全食（月球近地點）</button>
  <button type="button" class="preset" id="eclipse-p-annular">日環食（月球遠地點）</button>
  <button type="button" class="preset" id="eclipse-p-partial">日偏食（在全食帶外）</button>
  <button type="button" class="preset" id="eclipse-p-ltotal">月全食（紅月亮）</button>
  <button type="button" class="preset" id="eclipse-p-lpartial">月偏食</button>
  <button type="button" class="preset" id="eclipse-p-lpen">半影月食</button>
  <button type="button" class="preset" id="eclipse-p-nodes">交點與食季</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看日全食：月球的本影錐（約 37 萬 km）剛好碰到地面，只有窄窄的全食帶看到日冕；按「日環食」把月球推到遠地點，錐頂停在地面之前，地面落在偽本影中，月球蓋不住太陽而留下金環。把觀察者移出全食帶就是日偏食。切到月食：月球進入地球本影仍看得到，因為地球大氣把紅光折射進影子裡（藍光在大氣中被散射掉），所以全食的月亮是紅銅色。</p>
  <p><strong>強調：</strong>每個月都有新月和滿月，但白道與黃道夾 5.1°，多半時候月影從地球上方或下方錯過。只有交點線大致對準太陽的「食季」（約每 173 天一次）新月、滿月才落在黃道附近，所以一年通常有 2～5 次日食、0～3 次月食。日食同時只有月影下的小區域看得到；月食則是當時看得到月亮的半個地球都看得到。觀察日食務必使用合格的日食眼鏡或針孔投影。</p>
</section>
<style>#eclipse-canvas{height:min(72vh,620px);min-height:520px}
@media (max-width:760px){#eclipse-canvas{height:1060px;min-height:1040px}}</style>`,

    init(api) {
      const ids = ['eclipse-mode', 'eclipse-d', 'eclipse-y', 'eclipse-beta', 'eclipse-node'];
      const mark = id => document.querySelectorAll('#panel-eclipse .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('eclipse-mode').value = p.mode;
          if (p.d) api.$('eclipse-d').value = String(p.d);
          if (p.y !== undefined) api.$('eclipse-y').value = String(p.y);
          if (p.beta !== undefined) api.$('eclipse-beta').value = String(p.beta);
          mark(id); api.redraw();
        });
      }
      for (const id of ids) { api.$(id).addEventListener('input', () => mark(null)); api.$(id).addEventListener('change', () => mark(null)); }
    },

    playback(api) { return api.number('eclipse-speed'); },

    draw(api) {
      const P = readParams(api);
      const show = (cls, on) => document.querySelectorAll(`#panel-eclipse .${cls}`).forEach(el => { el.style.display = on ? '' : 'none'; });
      show('ecl-sl', P.mode !== 'nodes'); show('ecl-s', P.mode === 'solar'); show('ecl-l', P.mode === 'lunar'); show('ecl-n', P.mode === 'nodes');
      api.setText('eclipse-d-out', `${fmtKm(P.d)} km${P.d <= 358000 ? '（近地點附近）' : P.d >= 404000 ? '（遠地點附近）' : ''}`);
      api.setText('eclipse-y-out', `${fmtKm(P.y)} km`);
      api.setText('eclipse-beta-out', `${P.beta >= 0 ? '+' : ''}${P.beta.toFixed(2)}°`);
      api.setText('eclipse-node-out', `${P.node0.toFixed(0)}°`);
      api.setText('eclipse-speed-out', `${api.number('eclipse-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('eclipse-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      const b = (id, html) => { api.$(id).innerHTML = html; };

      if (P.mode === 'nodes') {
        const t = api.time * 6;                          // 1x：每秒 6 天
        const S = nodeState(P, t);
        const t0 = Math.floor(t / 365.25) * 365.25;
        const ev = yearEvents(P, t0);
        let ob, bg, sd;
        if (compact) {
          ob = { x: 6, y: 6, w: w - 12, h: 400 };
          bg = { x: 6, y: ob.y + ob.h + 8, w: w - 12, h: 320 };
          sd = { x: 6, y: bg.y + bg.h + 8, w: w - 12, h: h - bg.y - bg.h - 16 };
        } else {
          const lw = Math.round(w * 0.47);
          ob = { x: 8, y: 8, w: lw, h: h - 16 };
          bg = { x: lw + 18, y: 8, w: w - lw - 26, h: Math.round((h - 26) * 0.6) };
          sd = { x: lw + 18, y: bg.y + bg.h + 10, w: w - lw - 26, h: h - bg.h - 26 };
        }
        drawOblique(api, ctx, P, ob, t, compact);
        drawBetaGraph(ctx, P, bg, t, ev, compact);
        drawNodeSide(ctx, P, sd, t, compact);
        const ang = mod(S.lamS - S.Om + 90, 180) - 90;
        const nSol = ev.filter(e => !e.full && e.kind).length, nLun = ev.filter(e => e.full && e.kind).length;
        b('eclipse-b1', `白道與黃道夾 5.1°<small>月球黃緯 ${api.math('\\beta=\\sin^{-1}(\\sin 5.1^\\circ\\,\\sin u)')}，此刻 β = ${S.beta.toFixed(2)}°</small>`);
        b('eclipse-b2', `太陽方向離交點線 ${Math.abs(ang).toFixed(0)}°<small>${Math.abs(ang) < 17 ? '在食季內：新月、滿月可能有日月食' : '不在食季：新月、滿月時月球偏離黃道太多'}</small>`);
        b('eclipse-b3', `食季約每 173 天一次<small>交點線每年西退 19.3°，食年 346.6 天 ＜ 365 天</small>`);
        b('eclipse-b4', `這一年：日食 ${nSol} 次、月食 ${nLun} 次<small>（含偏食與半影月食；第 ${Math.floor(t0 / 365.25) + 1} 年，界限為約略值）</small>`);
        return;
      }

      let side, sky, gr, extra;
      if (compact) {
        side = { x: 6, y: 6, w: w - 12, h: 250 };
        sky = { x: 6, y: side.y + side.h + 8, w: w - 12, h: Math.min(w - 32, 320) + 92 };
        extra = { x: 6, y: sky.y + sky.h + 8, w: w - 12, h: 150 };
        gr = { x: 6, y: extra.y + extra.h + 8, w: w - 12, h: h - extra.y - extra.h - 16 };
      } else {
        const gw = clamp(w * 0.31, 320, 390);
        const sh = Math.round((h - 26) * 0.58);
        side = { x: 8, y: 8, w: w - gw - 26, h: sh };
        gr = { x: 8, y: sh + 18, w: w - gw - 26, h: h - sh - 26 };
        sky = { x: w - gw - 10, y: 8, w: gw, h: Math.min(h - 16 - 130, gw + 72) };
        extra = { x: sky.x, y: sky.y + sky.h + 10, w: gw, h: h - 26 - sky.h };
      }
      if (P.mode === 'solar') {
        const { h: hh } = solarX(P, api);
        const x = -V_SOL * hh;               // 月心相對日心的東西偏移（度，正 = 西方）
        ctx.save(); ctx.beginPath(); ctx.rect(side.x, side.y, side.w, side.h); ctx.clip();
        drawSolarSide(api, ctx, P, side, compact);
        ctx.restore();
        const cover = drawSolarSky(ctx, P, sky, x);
        drawTimeGraph(ctx, P, gr, hh, compact);
        drawSizeGraph(ctx, P, extra, compact);
        const reach = P.Lu > P.d - R_E;
        b('eclipse-b1', `月球視直徑 ${(2 * P.sM).toFixed(3)}°<small>太陽 ${(2 * S_SUN).toFixed(3)}°；${P.sM > S_SUN ? '月球較大 → 可全食' : '月球較小 → 只能環食'}（${api.math('2\\sin^{-1}\\dfrac{R_{月}}{d-R_{地}}')}）</small>`);
        b('eclipse-b2', `本影錐長 ${fmtKm(P.Lu)} km<small>${api.math('L=\\dfrac{R_{月}(d_{日月})}{R_{日}-R_{月}}')}；月球到地面 ${fmtKm(P.d - R_E)} km → ${reach ? '到得了地面' : '到不了地面'}</small>`);
        b('eclipse-b3', `${SOL_NAME[P.solType]}<small>觀察者離中心線 ${fmtKm(P.y)} km：月日中心最近相距 ${P.delta.toFixed(3)}°</small>`);
        b('eclipse-b4', `此刻遮住 ${(cover * 100).toFixed(1)}%<small>最大食分 ${Math.min(P.mag, 9.99).toFixed(3)}（月球蓋住太陽直徑的比例）</small>`);
      } else {
        const { h: hh } = lunarX(P, api);
        const mNow = { x: -V_LUN * hh, y: P.beta };   // 月心相對地影中心（度；x 正 = 西）
        ctx.save(); ctx.beginPath(); ctx.rect(side.x, side.y, side.w, side.h); ctx.clip();
        drawLunarSide(api, ctx, P, side, compact, { x: 0, y: P.beta });
        ctx.restore();
        drawLunarSky(ctx, P, sky, mNow);
        drawTimeGraph(ctx, P, gr, hh, compact);
        drawSpectrum(api, ctx, extra, compact);
        const umbraKm = P.rhoU * DEG * P.d;
        const dur = (Math.abs(P.beta) < P.rhoU - P.sMg) ? 2 * Math.sqrt((P.rhoU - P.sMg) ** 2 - P.beta ** 2) / V_LUN : 0;
        b('eclipse-b1', `本影半徑 ${P.rhoU.toFixed(2)}°（≈ ${fmtKm(umbraKm)} km）<small>${api.math('1.02(\\pi_{月}+\\pi_{日}-s_{日})')}；約月球直徑的 ${(umbraKm / R_M / 2).toFixed(1)} 倍</small>`);
        b('eclipse-b2', `半影半徑 ${P.rhoP.toFixed(2)}°<small>${api.math('1.02(\\pi_{月}+\\pi_{日}+s_{日})')}；月球視半徑 ${P.sMg.toFixed(3)}°</small>`);
        b('eclipse-b3', `${LUN_NAME[P.lunType]}<small>月球偏離地影中心 ${Math.abs(P.beta).toFixed(2)}°${dur > 0 ? `；全食約 ${(dur * 60).toFixed(0)} 分鐘` : ''}</small>`);
        b('eclipse-b4', `全食時呈紅銅色<small>大氣把紅光折射進本影，藍光被散射（與夕陽偏紅同理）</small>`);
      }
    }
  };
})();
