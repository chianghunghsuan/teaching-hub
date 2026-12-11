// 針孔成像。
// 光沿直線前進：物體上每一點發出的光，只有穿過針孔的一小束能到達屏幕，因此在屏幕上形成倒立實像。
//   像高 hi = H·di/do（相似三角形，放大率 m = di/do），從盒子後方看半透明屏，像上下左右都顛倒（轉 180°）。
//   幾何模糊：物體上一點經直徑 d 的孔，在屏上照出一個光斑，直徑 bg = d·(do+di)/do（d 越大越模糊）。
//   繞射模糊：孔太小時光會繞射，光斑直徑約 bd ≈ 2.44 λ di / d（艾里圓盤第一暗環直徑，λ 取 550 nm）。
//   兩者合成（取平方和開根號）有最小值：bg = bd 時，d_opt = √(2.44 λ di do/(do+di))。
//   像的亮度（屏上單位面積的光）∝ 孔的面積 / 像的面積 ∝ (d/di)²。
// 多個孔：每個孔各成一個像，像中心相對孔的位置平移 s·(1 + di/do)，像會錯開、重疊。
// 「樹蔭下的光斑」：樹葉縫隙就是針孔，物體是太陽（視角 0.53°）。光斑 = 太陽的倒像（直徑 ≈ h × 0.0093）
//   與縫隙形狀的疊加（數學上是兩者的卷積）。縫隙遠小於 h × 0.0093 時，光斑都是圓的；日偏食時變成月牙形。
//   簡化：假設太陽在正上方（光斑為圓形而非橢圓）。
(() => {
  const ID = 'pinhole';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = {
    ray: '#2563eb', cone: 'rgba(37,99,235,.13)', img: '#7c3aed', obj: '#334155', ink: '#1f2933',
    grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', geo: '#2563eb', dif: '#ea580c', tot: '#1f2933',
    opt: '#15803d', wall: '#475569', screen: '#d6c7a1', leaf: '#4d7c0f', sun: '#ca8a04'
  };
  const LAMBDA_MM = 550e-6;           // 550 nm（綠光，眼睛最敏感）
  const SUN_ANG = 0.533;              // 太陽視直徑（度）
  const SUN_RATIO = 2 * Math.tan(SUN_ANG / 2 * Math.PI / 180);   // ≈ 0.0093
  const D_MIN = 0.05, D_MAX = 4;      // 孔徑（mm），滑桿用對數刻度
  const sliderToD = v => D_MIN * Math.pow(D_MAX / D_MIN, v / 100);
  const dToSlider = d => 100 * Math.log(d / D_MIN) / Math.log(D_MAX / D_MIN);
  const HOLE_SEP = 2;                 // 多孔時相鄰兩孔間距（cm）
  const REF = { d: 0.5, di: 15 };     // 亮度比較基準

  const cache = { key: '', canvas: null };

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d = 2) => (+v.toFixed(d)).toString();

  function readParams(api) {
    const P = {
      obj: api.$('pinhole-obj').value,
      dO: api.number('pinhole-do'), dI: api.number('pinhole-di'), H: api.number('pinhole-H'),
      d: sliderToD(api.number('pinhole-d')), n: Number(api.$('pinhole-holes').value),
      h: api.number('pinhole-h'), a: api.number('pinhole-a'), eclipse: api.$('pinhole-ecl').checked
    };
    P.sun = P.obj === 'sun';
    P.m = P.dI / P.dO;
    P.hi = P.H * P.m;
    P.bg = P.d * (P.dO + P.dI) / P.dO;                 // mm
    P.bd = 2.44 * LAMBDA_MM * (P.dI * 10) / P.d;       // mm
    P.b = Math.hypot(P.bg, P.bd);
    P.dOpt = Math.sqrt(2.44 * LAMBDA_MM * (P.dI * 10) * P.dO / (P.dO + P.dI));
    P.bOpt = Math.SQRT2 * P.dOpt * (P.dO + P.dI) / P.dO;
    P.E = Math.pow(P.d / REF.d, 2) * Math.pow(REF.di / P.dI, 2);
    P.holes = P.n === 1 ? [0] : P.n === 2 ? [HOLE_SEP / 2, -HOLE_SEP / 2] : [HOLE_SEP, 0, -HOLE_SEP];
    // 太陽模式
    P.Dsun = P.h * 100 * SUN_RATIO;                     // 太陽像直徑（cm）
    P.spot = P.Dsun + P.a;                              // 光斑大小約為兩者相加
    return P;
  }

  // ---------- 物體圖形（物體座標：u 向右、v 向上，單位 cm；畫布 y 向下所以 y = −v）----------
  function drawGlyph(ctx, P, lit) {
    const H = P.H;
    if (P.obj === 'candle') {
      const fl = Math.min(H * 0.32, 3.2), bw = Math.max(0.9, H * 0.14);
      const top = H / 2 - fl;                           // 蠟燭頂（v）
      if (lit) {
        ctx.fillStyle = 'rgba(255,236,200,.16)';
        ctx.fillRect(-bw / 2, -top, bw, H - fl);
        const g = ctx.createRadialGradient(0, -(top + fl * 0.35), 0, 0, -(top + fl * 0.35), fl * 0.6);
        g.addColorStop(0, 'rgba(255,255,235,1)'); g.addColorStop(0.45, 'rgba(255,214,90,1)'); g.addColorStop(1, 'rgba(255,140,30,.0)');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = C.obj; ctx.lineWidth = 0.08;
        ctx.fillRect(-bw / 2, -top, bw, H - fl); ctx.strokeRect(-bw / 2, -top, bw, H - fl);
        ctx.fillStyle = '#f59e0b';
      }
      ctx.beginPath();
      ctx.moveTo(0, -H / 2);
      ctx.bezierCurveTo(fl * 0.42, -(top + fl * 0.45), fl * 0.32, -top, 0, -top);
      ctx.bezierCurveTo(-fl * 0.32, -top, -fl * 0.42, -(top + fl * 0.45), 0, -H / 2);
      ctx.fill();
    } else {
      // 箭頭（右側加一面小旗，用來看出左右是否顛倒）
      const sw = Math.max(0.35, H * 0.06), hw = Math.max(0.9, H * 0.18), hl = Math.min(H * 0.3, 3);
      ctx.fillStyle = lit ? 'rgba(255,250,225,1)' : C.obj;
      ctx.fillRect(-sw / 2, -(H / 2 - hl), sw, H - hl);
      ctx.beginPath(); ctx.moveTo(0, -H / 2); ctx.lineTo(hw, -(H / 2 - hl)); ctx.lineTo(-hw, -(H / 2 - hl)); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lit ? 'rgba(255,200,80,1)' : '#94a3b8';
      ctx.fillRect(sw / 2, -(H * 0.05), Math.max(1.2, H * 0.22), Math.max(0.8, H * 0.15));
    }
  }

  // ---------- 側視圖：針孔盒 ----------
  function drawScene(api, ctx, P, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '側視圖：光走直線，在孔交叉' : '側視圖：光走直線，上下兩條光線在針孔交叉');
    const showCone = api.$('pinhole-cone').checked;
    const ext = Math.max(...P.holes.map(yh => Math.max(Math.abs(yh - (P.H / 2 - yh) * P.m), Math.abs(yh - (-P.H / 2 - yh) * P.m)))) + 1;
    const boxHalf = Math.max(ext, P.H * 0.3, 3) + 0.8;
    const halfV = Math.max(P.H / 2, boxHalf);
    const left = r.x + (compact ? 34 : 60), right = r.x + r.w - (compact ? 26 : 50);
    const top = r.y + 50, bot = r.y + r.h - (compact ? 46 : 56);
    const k = Math.min((right - left) / (P.dO + P.dI), (bot - top) / (2 * halfV));
    const x0 = left + ((right - left) - k * (P.dO + P.dI)) / 2;
    const yc = (top + bot) / 2;
    const X = u => x0 + u * k, Y = v => yc - v * k;
    const xh = X(P.dO), xs = X(P.dO + P.dI);
    const g = clamp(P.d * 7, 2, 28);                   // 畫出的孔寬（px，放大示意）

    // 光軸
    api.strokeSegment(ctx, { x: x0 - 20, y: yc }, { x: xs + 16, y: yc }, '#cbd5e1', 1, [5, 5]);
    // 盒子
    ctx.fillStyle = 'rgba(226,232,240,.55)';
    ctx.fillRect(xh, Y(boxHalf), xs - xh, 2 * boxHalf * k);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xh, Y(boxHalf)); ctx.lineTo(xs, Y(boxHalf)); ctx.moveTo(xh, Y(-boxHalf)); ctx.lineTo(xs, Y(-boxHalf)); ctx.stroke();
    // 光錐（每個物點經孔的光束）
    const pts = [P.H / 2, -P.H / 2];
    for (const yh of P.holes) {
      for (const v of pts) {
        const pObj = { x: X(0), y: Y(v) };
        const a1 = { x: xh, y: Y(yh) - g / 2 }, a2 = { x: xh, y: Y(yh) + g / 2 };
        const ext1 = (xs - pObj.x) / (xh - pObj.x);
        const s1 = { x: xs, y: pObj.y + (a1.y - pObj.y) * ext1 }, s2 = { x: xs, y: pObj.y + (a2.y - pObj.y) * ext1 };
        if (showCone) {
          ctx.fillStyle = C.cone;
          ctx.beginPath(); ctx.moveTo(pObj.x, pObj.y); ctx.lineTo(a1.x, a1.y); ctx.lineTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.lineTo(a2.x, a2.y); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = 'rgba(37,99,235,.55)'; ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(xs, s1.y); ctx.lineTo(xs, s2.y); ctx.stroke();
        }
        // 中心光線
        const sc = { x: xs, y: pObj.y + (Y(yh) - pObj.y) * ext1 };
        api.strokeSegment(ctx, pObj, sc, C.ray, 1.8, null, 0.9);
        const mx = pObj.x + (xh - pObj.x) * 0.5, my = pObj.y + (Y(yh) - pObj.y) * 0.5;
        const ang = Math.atan2(Y(yh) - pObj.y, xh - pObj.x);
        ctx.fillStyle = C.ray; ctx.beginPath();
        ctx.moveTo(mx + 7 * Math.cos(ang), my + 7 * Math.sin(ang));
        ctx.lineTo(mx + 7 * Math.cos(ang + 2.6), my + 7 * Math.sin(ang + 2.6));
        ctx.lineTo(mx + 7 * Math.cos(ang - 2.6), my + 7 * Math.sin(ang - 2.6)); ctx.closePath(); ctx.fill();
      }
    }
    // 前板（有孔）
    ctx.strokeStyle = C.wall; ctx.lineWidth = 4; ctx.lineCap = 'butt';
    const holesPx = P.holes.map(yh => Y(yh)).sort((p, q) => p - q);
    let yPrev = Y(boxHalf);
    ctx.beginPath();
    for (const hy of holesPx) { ctx.moveTo(xh, yPrev); ctx.lineTo(xh, hy - g / 2); yPrev = hy + g / 2; }
    ctx.moveTo(xh, yPrev); ctx.lineTo(xh, Y(-boxHalf)); ctx.stroke();
    // 半透明屏
    ctx.strokeStyle = C.screen; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(xs + 3, Y(boxHalf)); ctx.lineTo(xs + 3, Y(-boxHalf)); ctx.stroke();
    // 物體
    ctx.save(); ctx.translate(X(0), yc); ctx.scale(k, k); drawGlyph(ctx, P, false); ctx.restore();
    // 像（紫色實線：倒立實像）
    for (const yh of P.holes) {
      const yt = yh - (P.H / 2 - yh) * P.m, yb = yh - (-P.H / 2 - yh) * P.m;   // 物頂、物底的像
      const xi = xs - 9;
      api.strokeSegment(ctx, { x: xi, y: Y(yb) }, { x: xi, y: Y(yt) }, C.img, 3);
      const dir = Math.sign(Y(yt) - Y(yb)) || 1;
      ctx.fillStyle = C.img; ctx.beginPath();
      ctx.moveTo(xi, Y(yt)); ctx.lineTo(xi - 6, Y(yt) - dir * 10); ctx.lineTo(xi + 6, Y(yt) - dir * 10); ctx.closePath(); ctx.fill();
    }
    // 標籤
    tag(ctx, compact ? '物' : (P.obj === 'candle' ? '物體（蠟燭）' : '物體（箭頭）'), X(0), Y(P.H / 2) - 16, C.obj);
    tag(ctx, P.n > 1 ? `${P.n} 個針孔` : '針孔', xh, Y(boxHalf) - 14, C.wall);
    tag(ctx, '半透明屏', xs + 6, Y(boxHalf) - 14, '#92733a', compact ? 'right' : 'center');
    tag(ctx, '倒立實像（紫）', xs + 6, Y(-boxHalf) + 15, C.img, 'right');
    // 距離標示
    const yd = bot + (compact ? 20 : 24);
    const dim = (xa, xb, s) => {
      api.strokeSegment(ctx, { x: xa, y: yd }, { x: xb, y: yd }, C.axis, 1.2);
      api.strokeSegment(ctx, { x: xa, y: yd - 6 }, { x: xa, y: yd + 6 }, C.axis, 1.2);
      api.strokeSegment(ctx, { x: xb, y: yd - 6 }, { x: xb, y: yd + 6 }, C.axis, 1.2);
      tag(ctx, s, (xa + xb) / 2, yd, C.axis);
    };
    dim(X(0), xh, `物距 do = ${fmt(P.dO, 0)} cm`);
    dim(xh, xs, compact ? `di = ${fmt(P.dI, 0)} cm` : `像距 di = ${fmt(P.dI, 0)} cm`);
    if (!compact) text(ctx, '孔徑與光束寬度放大示意', r.x + r.w - 10, r.y + 22, C.axis, 13, 'right');
  }

  // ---------- 屏上的像（從盒子後方看）：每個物點變成一個模糊光斑，以「蓋章」方式疊加 ----------
  function vogel(n) {           // 圓盤內均勻分佈的取樣點
    const out = [];
    for (let i = 0; i < n; i++) { const rr = Math.sqrt((i + 0.5) / n), th = i * 2.39996; out.push([rr * Math.cos(th), rr * Math.sin(th)]); }
    return out;
  }
  function renderScreen(P, wpx, hpx, dpr) {
    const key = ['scr', P.obj, P.dO, P.dI, P.H, P.d.toFixed(4), P.n, wpx, hpx, dpr].join('|');
    if (cache.key === key) return cache.canvas;
    const W = Math.round(wpx * dpr), Hh = Math.round(hpx * dpr);
    const src = document.createElement('canvas'); src.width = W; src.height = Hh;
    const sctx = src.getContext('2d');
    const ext = Math.max(...P.holes.map(yh => Math.max(Math.abs(yh - (P.H / 2 - yh) * P.m), Math.abs(yh - (-P.H / 2 - yh) * P.m))));
    const half = Math.max(ext + P.b / 10 + 0.4, 1.5);
    const ks = Math.min(W, Hh) / 2 / half;              // 屏上 1 cm = ks 像素
    // 單一個清晰的像（先畫在中心，再依孔位置平移）
    sctx.save(); sctx.translate(W / 2, Hh / 2); sctx.scale(ks * P.m, ks * P.m); sctx.rotate(Math.PI); drawGlyph(sctx, P, true); sctx.restore();
    const out = document.createElement('canvas'); out.width = W; out.height = Hh;
    const o = out.getContext('2d');
    o.fillStyle = '#0b1220'; o.fillRect(0, 0, W, Hh);
    o.globalCompositeOperation = 'lighter';
    const blurPx = P.b / 10 * ks;                        // 合成模糊直徑（px）
    const samples = blurPx < 1 ? [[0, 0]] : vogel(blurPx < 6 ? 24 : 56);
    const v = clamp(Math.pow(P.E, 0.5), 0.05, 2.4);      // 顯示亮度（開根號近似眼睛的感受）
    const passes = Math.ceil(v);
    for (const yh of P.holes) {
      const dy = -yh * (1 + P.m) * ks;                   // 像中心位移（畫布 y 向下）
      for (let p = 0; p < passes; p++) {
        o.globalAlpha = v / passes / samples.length;
        for (const [sx, sy] of samples) o.drawImage(src, sx * blurPx / 2, dy + sy * blurPx / 2);
      }
    }
    o.globalAlpha = 1; o.globalCompositeOperation = 'source-over';
    cache.key = key; cache.canvas = out; cache.ks = ks / dpr;
    return out;
  }
  function drawInset(ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, compact ? '屏上看到的像（從後方看）' : '屏上看到的像（從盒子後方看半透明屏）', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const ir = { x: r.x + 10, y: r.y + 32, w: r.w - 20, h: r.h - 66 };
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const img = renderScreen(P, ir.w, ir.h, dpr);
    ctx.drawImage(img, ir.x, ir.y, ir.w, ir.h);
    // 1 cm 比例尺
    const ks = cache.ks;
    if (ks > 6) {
      const sx = ir.x + 12, sy = ir.y + ir.h - 14;
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + ks, sy); ctx.stroke();
      text(ctx, '1 cm', sx + ks + 6, sy, '#e2e8f0', 13);
    }
    const s1 = P.n > 1 ? `${P.n} 個孔 → ${P.n} 個像` : '上下左右都顛倒（轉 180°）';
    const s2 = `亮度 ×${P.E < 0.1 ? P.E.toFixed(3) : P.E.toFixed(2)}`;
    text(ctx, s1, r.x + 10, r.y + r.h - 16, C.img, 13, 'left', 'middle', 'bold ');
    text(ctx, s2, r.x + r.w - 10, r.y + r.h - 16, C.axis, 13, 'right');
  }

  // ---------- 模糊程度對孔徑（對數橫軸）----------
  function drawBlurGraph(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 44, r: 14, t: 52, b: 34 };
    const L = Math.log10(D_MIN), R = Math.log10(D_MAX);
    const bAt = d => ({ g: d * (P.dO + P.dI) / P.dO, f: 2.44 * LAMBDA_MM * P.dI * 10 / d });
    const yMax = clamp(Math.max(3 * P.bOpt, 1.15 * P.b), 1, 12);
    const XX = d => r.x + pad.l + (r.w - pad.l - pad.r) * (Math.log10(d) - L) / (R - L);
    const YY = b => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * Math.min(b, yMax * 1.04) / yMax;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const ys = niceStep(yMax, 4);
    for (let b = 0; b <= yMax + 1e-9; b += ys) {
      ctx.beginPath(); ctx.moveTo(XX(D_MIN), YY(b)); ctx.lineTo(XX(D_MAX), YY(b)); ctx.stroke();
      if (b > 0) text(ctx, fmt(b, 2), XX(D_MIN) - 5, YY(b), C.axis, 12, 'right');
    }
    for (const d of [0.05, 0.1, 0.2, 0.5, 1, 2, 4]) {
      ctx.beginPath(); ctx.moveTo(XX(d), YY(0)); ctx.lineTo(XX(d), YY(yMax)); ctx.stroke();
      text(ctx, String(d), XX(d), r.y + r.h - 24, C.axis, 12, 'center');
    }
    text(ctx, '孔徑 d（mm）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    text(ctx, compact ? '模糊光斑直徑（mm）' : '每個物點在屏上的模糊光斑直徑（mm）', r.x + 8, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const curve = (fn, color, width, dash) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) { const d = Math.pow(10, L + (R - L) * i / 160); const y = YY(fn(d)); i ? ctx.lineTo(XX(d), y) : ctx.moveTo(XX(d), y); }
      ctx.stroke(); ctx.restore();
    };
    ctx.save(); ctx.beginPath(); ctx.rect(r.x + pad.l, r.y + pad.t - 4, r.w - pad.l - pad.r, r.h - pad.t - pad.b + 4); ctx.clip();
    curve(d => bAt(d).g, C.geo, 1.8, [6, 4]);
    curve(d => bAt(d).f, C.dif, 1.8, [6, 4]);
    curve(d => Math.hypot(bAt(d).g, bAt(d).f), C.tot, 2.6);
    ctx.restore();
    // 最佳孔徑
    api_dash(ctx, XX(P.dOpt), YY(0), XX(P.dOpt), YY(yMax), C.opt);
    tag(ctx, `最佳 ${fmt(P.dOpt, 2)} mm`, XX(P.dOpt), YY(yMax) + 10, C.opt);
    // 曲線標籤
    const lg = [[C.geo, compact ? '幾何' : '幾何模糊 d(do+di)/do', true], [C.dif, compact ? '繞射' : '繞射模糊 2.44λdi/d', true], [C.tot, compact ? '合成' : '合成（平方和開根號）', false]];
    let lx = r.x + 10;
    const ly = r.y + 36;
    for (const [col, s, dash] of lg) {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = dash ? 1.8 : 2.6; if (dash) ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + 20, ly); ctx.stroke(); ctx.restore();
      text(ctx, s, lx + 25, ly, col, 13, 'left', 'middle', 'bold ');
      ctx.font = `bold 13px ${FONT}`; lx += 25 + ctx.measureText(s).width + (compact ? 12 : 20);
    }
    // 目前的點
    ctx.fillStyle = C.tot; ctx.beginPath(); ctx.arc(XX(P.d), YY(P.b), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function api_dash(ctx, x1, y1, x2, y2, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  // ================= 樹蔭下的光斑 =================
  const GAPS = [
    { name: '三角形', pts: [[0, -0.62], [0.6, 0.42], [-0.6, 0.42]] },
    { name: '星形', pts: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.27 : 0.62, t = -Math.PI / 2 + i * Math.PI / 5; return [r * Math.cos(t), r * Math.sin(t)]; }) },
    { name: '細長縫', pts: [[-0.7, -0.12], [0.5, -0.3], [0.72, -0.08], [-0.45, 0.28]] }
  ];
  function inPoly(x, y, pts) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // 太陽（或日偏食時的太陽）圓盤；flip = true 時畫成倒像
  function sunShape(ctx, cx, cy, R, eclipse, flip, color, bg) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.fill();
    if (eclipse) {
      const s = flip ? -1 : 1;
      ctx.save(); ctx.globalCompositeOperation = bg ? 'source-over' : 'destination-out';
      ctx.fillStyle = bg || '#000';
      ctx.beginPath(); ctx.arc(cx + s * R * 0.55, cy - s * R * 0.42, R * 1.02, 0, 2 * Math.PI); ctx.fill(); ctx.restore();
    }
  }
  function renderSpots(P, wpx, hpx, dpr) {
    const key = ['spot', P.h, P.a, P.eclipse, wpx, hpx, dpr].join('|');
    if (cache.key === key) return cache.canvas;
    const W = Math.round(wpx * dpr), Hh = Math.round(hpx * dpr);
    const out = document.createElement('canvas'); out.width = W; out.height = Hh;
    const o = out.getContext('2d');
    o.fillStyle = '#3f4a3a'; o.fillRect(0, 0, W, Hh);       // 樹蔭下的地面
    const colW = W / 3;
    const span = Math.max(P.Dsun + 1.3 * P.a, 2);              // cm
    const ks = Math.min(colW * 0.8, Hh * 0.5) / span;          // px / cm（整張圖同一比例）
    const Rs = P.Dsun / 2 * ks;
    // 太陽像的「章」
    const stampR = Math.max(1, Rs);
    const st = document.createElement('canvas'); st.width = st.height = Math.ceil(2 * stampR + 4);
    const sc = st.getContext('2d');
    sunShape(sc, st.width / 2, st.height / 2, stampR, P.eclipse, true, 'rgba(255,244,200,1)');
    GAPS.forEach((gp, gi) => {
      const cx = colW * (gi + 0.5), cy = Hh * 0.62;
      // 縫隙內的取樣點
      const pts = [];
      const N = 26;
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const u = -0.75 + 1.5 * (i + 0.5) / N, v = -0.75 + 1.5 * (j + 0.5) / N;
        if (inPoly(u, v, gp.pts)) pts.push([u, v]);
      }
      o.globalCompositeOperation = 'lighter';
      // 正規化成最亮處接近 1：縫隙面積與太陽像面積比較，取較小者決定重疊程度
      const areaGap = pts.length * (1.5 / N) ** 2 * (P.a * ks) ** 2;
      const areaSun = Math.PI * stampR * stampR;
      const overlap = Math.min(areaGap, areaSun) / areaGap;  // 最亮點被多少比例的章蓋到
      o.globalAlpha = Math.min(1, 1 / (pts.length * overlap) * 1.05);
      for (const [u, v] of pts) o.drawImage(st, cx + u * P.a * ks - st.width / 2, cy + v * P.a * ks - st.height / 2);
      o.globalAlpha = 1; o.globalCompositeOperation = 'source-over';
      // 上方：縫隙形狀（同比例）
      const gy = Hh * 0.26;
      o.fillStyle = '#fef3c7';
      o.beginPath();
      gp.pts.forEach(([u, v], i) => { const x = cx + u * P.a * ks, y = gy + v * P.a * ks; i ? o.lineTo(x, y) : o.moveTo(x, y); });
      o.closePath(); o.fill();
    });
    cache.key = key; cache.canvas = out; cache.ks = ks / dpr;
    return out;
  }
  function drawSunInset(ctx, P, r, compact) {
    panel(ctx, r);
    text(ctx, '樹葉縫隙（上）與地上的光斑（下）', r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    const ir = { x: r.x + 10, y: r.y + 32, w: r.w - 20, h: r.h - 66 };
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    ctx.drawImage(renderSpots(P, ir.w, ir.h, dpr), ir.x, ir.y, ir.w, ir.h);
    GAPS.forEach((gp, gi) => text(ctx, gp.name, ir.x + ir.w / 3 * (gi + 0.5), ir.y + ir.h * 0.26 + Math.max(16, P.a * cache.ks * 0.62 + 12), '#e2e8f0', 13, 'center'));
    const ks = cache.ks;
    const sx = ir.x + 12, sy = ir.y + ir.h - 14;
    const bar = ks >= 4 ? (ks * 5 < ir.w * 0.3 ? 5 : 1) : 10;
    ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + bar * ks, sy); ctx.stroke();
    text(ctx, `${bar} cm`, sx + bar * ks + 6, sy, '#e2e8f0', 13);
    const round = P.a < 0.35 * P.Dsun;
    text(ctx, P.eclipse ? '日偏食：每個光斑都是月牙形' : round ? '縫隙形狀不同，光斑都是圓的' : '縫隙太大：光斑帶有縫隙的形狀',
      r.x + 10, r.y + r.h - 16, C.img, 13, 'left', 'middle', 'bold ');
  }
  function drawSunScene(api, ctx, P, r, compact) {
    // 天空與樹蔭（光的顏色要看得見：上半部用淡天藍，地面用淺色）
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '側視圖：縫隙＝針孔' : '側視圖：樹葉縫隙就是針孔，物體是太陽');
    const cx = r.x + r.w * 0.5;
    const canopyY = r.y + 92, groundY = r.y + r.h - 56;
    const EX = 20;                                          // 張角放大倍數（示意）
    const half = (SUN_ANG / 2) * EX * Math.PI / 180;
    // 太陽（在畫面上方，示意）
    const sunY = r.y + 52;
    ctx.save();
    const sg = ctx.createRadialGradient(cx, sunY - 60, 10, cx, sunY - 60, 120);
    sg.addColorStop(0, 'rgba(253,224,71,.9)'); sg.addColorStop(1, 'rgba(253,224,71,0)');
    ctx.fillStyle = sg; ctx.fillRect(r.x, r.y, r.w, canopyY - r.y);
    ctx.restore();
    // 樹冠（一排葉子，中間留縫隙）
    const gapPx = clamp(P.a * 4, 4, 34);
    const L = groundY - canopyY;
    const xs = compact ? [cx] : [cx - r.w * 0.28, cx, cx + r.w * 0.28];
    ctx.fillStyle = C.leaf;
    ctx.fillRect(r.x + 4, canopyY - 10, r.w - 8, 20);
    ctx.fillStyle = '#f8fafc';
    for (const gx of xs) ctx.fillRect(gx - gapPx / 2, canopyY - 11, gapPx, 22);
    ctx.fillStyle = '#65a30d';
    for (let x = r.x + 10; x < r.x + r.w - 10; x += 26) {
      if (xs.some(gx => Math.abs(x - gx) < gapPx / 2 + 12)) continue;
      ctx.beginPath(); ctx.ellipse(x, canopyY - 12, 14, 8, 0.4, 0, 2 * Math.PI); ctx.fill();
    }
    // 光束：太陽上下緣的光經縫隙到地面
    for (const gx of xs) {
      const spread = L * Math.tan(half);
      const l1 = { x: gx - gapPx / 2, y: canopyY }, r1 = { x: gx + gapPx / 2, y: canopyY };
      ctx.fillStyle = 'rgba(250,204,21,.28)';
      ctx.beginPath(); ctx.moveTo(l1.x, l1.y); ctx.lineTo(r1.x, r1.y);
      ctx.lineTo(r1.x + spread, groundY); ctx.lineTo(l1.x - spread, groundY); ctx.closePath(); ctx.fill();
      api.strokeSegment(ctx, { x: l1.x + (canopyY - sunY) * Math.tan(half), y: sunY }, { x: l1.x - spread, y: groundY }, C.ray, 1.4, null, 0.85);
      api.strokeSegment(ctx, { x: r1.x - (canopyY - sunY) * Math.tan(half), y: sunY }, { x: r1.x + spread, y: groundY }, C.ray, 1.4, null, 0.85);
      ctx.fillStyle = '#fde68a'; ctx.fillRect(l1.x - spread, groundY - 3, gapPx + 2 * spread, 6);
    }
    // 地面
    ctx.fillStyle = '#a8a29e'; ctx.fillRect(r.x + 4, groundY + 3, r.w - 8, 6);
    // 高度標示
    const hx = r.x + (compact ? 22 : 40);
    api.drawArrow(ctx, hx, canopyY + 14, hx, groundY - 2, C.axis, 0.7);
    api.drawArrow(ctx, hx, groundY - 14, hx, canopyY + 2, C.axis, 0.7);
    tag(ctx, `h = ${fmt(P.h, 1)} m`, hx + 4, (canopyY + groundY) / 2, C.axis, 'left');
    const gx0 = xs[xs.length - 1];
    const spread0 = L * Math.tan(half);
    tag(ctx, `光斑 ≈ ${fmt(P.spot, 1)} cm`, compact ? gx0 : gx0 + gapPx / 2 + spread0 - 4, groundY + 22, '#92400e', compact ? 'center' : 'right');
    tag(ctx, `縫隙 a = ${fmt(P.a, 1)} cm`, xs[0] + (compact ? 70 : 0), canopyY + 24, C.leaf, 'center');
    if (compact) text(ctx, `太陽視角 0.53°（圖中張角放大 ${EX} 倍）`, r.x + 8, r.y + r.h - 10, C.axis, 13, 'left');
    else text(ctx, `太陽視角 0.53°（圖中張角放大 ${EX} 倍）`, r.x + r.w - 10, r.y + 22, C.axis, 13, 'right');
  }
  function drawSunGraph(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 44, r: 14, t: 34, b: 34 };
    const hMax = 10, yMax = Math.max(12, (hMax * 100 * SUN_RATIO + P.a) * 1.05);
    const XX = h => r.x + pad.l + (r.w - pad.l - pad.r) * h / hMax;
    const YY = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * v / yMax;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    const ys = niceStep(yMax, 4);
    for (let v = 0; v <= yMax + 1e-9; v += ys) { ctx.beginPath(); ctx.moveTo(XX(0), YY(v)); ctx.lineTo(XX(hMax), YY(v)); ctx.stroke(); text(ctx, fmt(v, 1), XX(0) - 5, YY(v), C.axis, 12, 'right'); }
    for (let hh = 0; hh <= hMax; hh += 2) { ctx.beginPath(); ctx.moveTo(XX(hh), YY(0)); ctx.lineTo(XX(hh), YY(yMax)); ctx.stroke(); text(ctx, String(hh), XX(hh), r.y + r.h - 24, C.axis, 12, 'center'); }
    text(ctx, '樹葉高度 h（m）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    text(ctx, '光斑直徑（cm）', r.x + 8, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
    api_line(ctx, XX(0), YY(0), XX(hMax), YY(hMax * 100 * SUN_RATIO), C.img, 2.4);
    api_line(ctx, XX(0), YY(P.a), XX(hMax), YY(hMax * 100 * SUN_RATIO + P.a), '#92400e', 1.6, [6, 4]);
    tag(ctx, compact ? '太陽像 h×0.0093' : '太陽的像 D = h × 0.0093', XX(hMax * 0.5), YY(hMax * 0.5 * 100 * SUN_RATIO) + 16, C.img, 'left');
    tag(ctx, compact ? '光斑 ≈ D + a' : '整個光斑 ≈ D + a', XX(hMax * 0.25), YY(hMax * 0.25 * 100 * SUN_RATIO + P.a) - 14, '#92400e', 'right');
    ctx.fillStyle = C.img; ctx.beginPath(); ctx.arc(XX(P.h), YY(P.Dsun), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  function api_line(ctx, x1, y1, x2, y2, color, width, dash) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  const PRESETS = {
    'pinhole-p-std': { obj: 'candle', do: 30, di: 15, H: 10, d: 0.5, holes: 1 },
    'pinhole-p-big': { obj: 'candle', do: 30, di: 15, H: 10, d: 3, holes: 1 },
    'pinhole-p-small': { obj: 'candle', do: 30, di: 15, H: 10, d: 0.08, holes: 1 },
    'pinhole-p-three': { obj: 'arrow', do: 30, di: 20, H: 8, d: 0.6, holes: 3 },
    'pinhole-p-tree': { obj: 'sun', h: 4, a: 0.8, ecl: false },
    'pinhole-p-crescent': { obj: 'sun', h: 4, a: 0.8, ecl: true }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>針孔成像</h2>
  <p class="module-copy">光沿直線前進：物體每一點發出的光只有一小束穿過針孔，在屏上形成<strong>倒立實像</strong>，像高 <span data-latex="h_i=H\dfrac{d_i}{d_o}"></span>。孔越大越亮但越模糊；孔太小又會因繞射而模糊，所以有一個最佳孔徑。</p></div>
  <div class="legend" aria-label="針孔成像圖例">
    <span class="blue"><i class="dot"></i>光線（物點經針孔）</span>
    <span style="color:#334155"><i class="dot" style="background:#334155"></i>物體</span>
    <span class="purple"><i class="dot"></i>倒立實像</span>
    <span class="orange"><i class="dot"></i>繞射模糊</span>
    <span style="color:#1f2933"><i class="dot" style="background:#1f2933"></i>合成模糊</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pinhole-b1">像高<small></small></div>
  <div class="badge" id="pinhole-b2">幾何模糊<small></small></div>
  <div class="badge" id="pinhole-b3">繞射模糊<small></small></div>
  <div class="badge" id="pinhole-b4">亮度<small></small></div>
</div>
<div class="plot-wrap"><canvas id="pinhole-canvas" role="img" aria-label="針孔成像側視圖：物體上下兩點的光線在針孔交叉，在半透明屏上形成倒立實像；右側為屏上看到的像，以及模糊光斑直徑對孔徑的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="pinhole-obj">物體</label>
    <select id="pinhole-obj"><option value="candle" selected>蠟燭</option><option value="arrow">發光箭頭（旗子在右）</option><option value="sun">太陽（樹蔭下的光斑）</option></select></div>
  <div class="control pinhole-lab"><label for="pinhole-do">物距 <span data-latex="d_o"></span>：<span id="pinhole-do-out">30 cm</span></label>
    <input id="pinhole-do" type="range" min="10" max="100" step="1" value="30"></div>
  <div class="control pinhole-lab"><label for="pinhole-di">像距 <span data-latex="d_i"></span>（盒長）：<span id="pinhole-di-out">15 cm</span></label>
    <input id="pinhole-di" type="range" min="5" max="40" step="1" value="15"></div>
  <div class="control pinhole-lab"><label for="pinhole-H">物高 H：<span id="pinhole-H-out">10 cm</span></label>
    <input id="pinhole-H" type="range" min="2" max="20" step="0.5" value="10"></div>
  <div class="control pinhole-lab"><label for="pinhole-d">孔徑 d：<span id="pinhole-d-out">0.50 mm</span></label>
    <input id="pinhole-d" type="range" min="0" max="100" step="0.5" value="52.5"></div>
  <div class="control pinhole-lab"><label for="pinhole-holes">針孔數目</label>
    <select id="pinhole-holes"><option value="1" selected>1 個孔</option><option value="2">2 個孔（相距 2 cm）</option><option value="3">3 個孔（相距 2 cm）</option></select></div>
  <div class="control pinhole-sun"><label for="pinhole-h">樹葉離地高度 h：<span id="pinhole-h-out">4.0 m</span></label>
    <input id="pinhole-h" type="range" min="1" max="10" step="0.1" value="4"></div>
  <div class="control pinhole-sun"><label for="pinhole-a">縫隙大小 a：<span id="pinhole-a-out">0.8 cm</span></label>
    <input id="pinhole-a" type="range" min="0.2" max="8" step="0.1" value="0.8"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="pinhole-p-std">標準針孔</button>
  <button type="button" class="preset" id="pinhole-p-big">孔太大：模糊</button>
  <button type="button" class="preset" id="pinhole-p-small">孔太小：繞射、很暗</button>
  <button type="button" class="preset" id="pinhole-p-three">三個孔 → 三個像</button>
  <button type="button" class="preset" id="pinhole-p-tree">樹蔭下的光斑</button>
  <button type="button" class="preset" id="pinhole-p-crescent">日偏食的月牙光斑</button>
</div>
<div class="checks">
  <label class="check pinhole-lab"><input type="checkbox" id="pinhole-cone" checked>顯示每個物點經孔的光束（看出模糊）</label>
  <label class="check pinhole-sun"><input type="checkbox" id="pinhole-ecl">日偏食（月球遮住太陽一部分）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看側視圖：蠟燭火焰（上端）的光穿過針孔後打到屏的下方，所以像是倒立的；用相似三角形得 <span data-latex="h_i/H=d_i/d_o"></span>。把盒子拉長（di 變大）像變大但變暗。再拖孔徑：孔大時每個物點在屏上變成一個大光斑，像糊掉；孔小時清楚但暗，小到約 0.1 mm 以下又因繞射糊掉——右下圖的合成曲線有最低點。</p>
  <p><strong>強調：</strong>針孔成像不需要透鏡，靠的是「光沿直線前進」。多開幾個孔就有幾個像（三個孔預設）。樹蔭下的圓形光斑不是樹葉縫隙的形狀，而是太陽的像：直徑約為高度的 1/108（太陽視角 0.53°）；日偏食時，地上的光斑全部變成月牙形。</p>
</section>
<style>#pinhole-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#pinhole-canvas{height:800px;min-height:780px}}</style>`,

    init(api) {
      const ids = ['pinhole-obj', 'pinhole-do', 'pinhole-di', 'pinhole-H', 'pinhole-d', 'pinhole-holes', 'pinhole-h', 'pinhole-a', 'pinhole-ecl', 'pinhole-cone'];
      const mark = id => document.querySelectorAll('#panel-pinhole .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, p] of Object.entries(PRESETS)) {
        api.$(id).addEventListener('click', () => {
          api.$('pinhole-obj').value = p.obj;
          if (p.obj === 'sun') {
            api.$('pinhole-h').value = String(p.h); api.$('pinhole-a').value = String(p.a); api.$('pinhole-ecl').checked = p.ecl;
          } else {
            api.$('pinhole-do').value = String(p.do); api.$('pinhole-di').value = String(p.di); api.$('pinhole-H').value = String(p.H);
            api.$('pinhole-d').value = String(dToSlider(p.d)); api.$('pinhole-holes').value = String(p.holes);
          }
          mark(id); api.redraw();
        });
      }
      for (const id of ids) { api.$(id).addEventListener('input', () => mark(null)); api.$(id).addEventListener('change', () => mark(null)); }
    },

    playback() { return 1; },

    draw(api) {
      const P = readParams(api);
      // 依模式顯示對應的控制項
      document.querySelectorAll('#panel-pinhole .pinhole-lab').forEach(el => { el.style.display = P.sun ? 'none' : ''; });
      document.querySelectorAll('#panel-pinhole .pinhole-sun').forEach(el => { el.style.display = P.sun ? '' : 'none'; });

      api.setText('pinhole-do-out', `${fmt(P.dO, 0)} cm`);
      api.setText('pinhole-di-out', `${fmt(P.dI, 0)} cm`);
      api.setText('pinhole-H-out', `${fmt(P.H, 1)} cm`);
      api.setText('pinhole-d-out', `${P.d < 0.1 ? P.d.toFixed(3) : P.d.toFixed(2)} mm`);
      api.setText('pinhole-h-out', `${P.h.toFixed(1)} m`);
      api.setText('pinhole-a-out', `${P.a.toFixed(1)} cm`);

      const b = (id, html) => { api.$(id).innerHTML = html; };
      if (P.sun) {
        b('pinhole-b1', `太陽的像 D = ${P.Dsun.toFixed(1)} cm<small>${api.math('D\\approx h\\times 0.0093')}（h = ${P.h.toFixed(1)} m）</small>`);
        b('pinhole-b2', `太陽視角 0.53°<small>${api.math('\\dfrac{1.39\\times10^6\\ \\text{km}}{1.50\\times10^8\\ \\text{km}}\\approx\\dfrac{1}{108}')}</small>`);
        b('pinhole-b3', `光斑 ≈ ${P.spot.toFixed(1)} cm<small>≈ D + a；a = ${P.a.toFixed(1)} cm ${P.a < 0.35 * P.Dsun ? '≪ D → 圓形' : '不夠小 → 帶縫隙形狀'}</small>`);
        b('pinhole-b4', `${P.eclipse ? '月牙形光斑' : '圓形光斑'}<small>${P.eclipse ? '光斑是太陽的倒像：日偏食時全變月牙' : '形狀由太陽決定，不是由縫隙決定'}</small>`);
      } else {
        b('pinhole-b1', `像高 ${P.hi.toFixed(2)} cm（倒立實像）<small>${api.math('h_i=H\\dfrac{d_i}{d_o}')}，放大率 ${api.math('m')} = ${P.m.toFixed(2)}</small>`);
        b('pinhole-b2', `幾何模糊 ${P.bg.toFixed(2)} mm<small>${api.math('b_g=d\\,\\dfrac{d_o+d_i}{d_o}')}（孔越大越糊）</small>`);
        b('pinhole-b3', `繞射模糊 ≈ ${P.bd.toFixed(2)} mm<small>${api.math('b_d\\approx\\dfrac{2.44\\lambda d_i}{d}')}，λ = 550 nm；最佳 d ≈ ${P.dOpt.toFixed(2)} mm</small>`);
        b('pinhole-b4', `像的亮度 ×${P.E < 0.1 ? P.E.toFixed(3) : P.E.toFixed(2)}<small>${api.math('\\propto (d/d_i)^2')}，以 d = 0.5 mm、di = 15 cm 為 1</small>`);
      }

      const { ctx, w, h } = api.resizeCanvas(api.$('pinhole-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, inset, graph;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 250 };
        inset = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: 250 };
        graph = { x: 6, y: inset.y + inset.h + 8, w: w - 12, h: h - inset.y - inset.h - 20 };
      } else {
        const gw = clamp(w * 0.3, 300, 380);
        const sh = Math.round((h - 26) * 0.6);
        scene = { x: 8, y: 8, w: w - gw - 26, h: sh };
        graph = { x: 8, y: 18 + sh, w: w - gw - 26, h: h - sh - 26 };
        inset = { x: w - gw - 10, y: 8, w: gw, h: h - 16 };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      if (P.sun) drawSunScene(api, ctx, P, scene, compact); else drawScene(api, ctx, P, scene, compact);
      ctx.restore();
      if (P.sun) { drawSunInset(ctx, P, inset, compact); drawSunGraph(ctx, P, graph, compact); }
      else { drawInset(ctx, P, inset, compact); drawBlurGraph(ctx, P, graph, compact); }
    }
  };
})();
