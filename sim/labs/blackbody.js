// 黑體輻射：普朗克曲線 B(λ,T)、維恩位移定律、史特凡–波茲曼定律、黑體看起來的顏色、古典瑞立–金斯曲線（紫外災變）。
// 物理量都用真實常數計算；「看起來的顏色」= 普朗克譜 × 人眼配色函數（CIE 1931）積分後換成 sRGB，亮度歸一化。
(() => {
  const ID = 'blackbody';
  const H = 6.62607015e-34, C = 2.99792458e8, KB = 1.380649e-23;
  const SIGMA = 5.670374419e-8;          // 史特凡–波茲曼常數 W·m⁻²·K⁻⁴
  const WIEN_B = 2.897771955e-3;         // 維恩常數 m·K
  const NM_MIN = 100, NM_MAX = 3000;     // 圖的橫軸範圍
  const VIS_MIN = 380, VIS_MAX = 750;    // 可見光
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const font = (size, weight = '') => `${weight} ${size}px ${FONT}`.trim();
  const ORANGE = '#ea580c', BLUE = '#2563eb', PURPLE = '#7c3aed', INK = '#1f2933', AXIS = '#475569';

  // 普朗克定律：B_λ(λ,T) = (2hc²/λ⁵) / (e^{hc/λkT} − 1)，單位換成 W·m⁻²·sr⁻¹·nm⁻¹
  function planck(nm, T) {
    const lam = nm * 1e-9;
    const x = H * C / (lam * KB * T);
    if (x > 700) return 0;
    return 2 * H * C * C / Math.pow(lam, 5) / Math.expm1(x) * 1e-9;
  }
  // 古典瑞立–金斯：B_λ = 2ckT/λ⁴（長波長時與普朗克一致，短波長發散）
  const rayleighJeans = (nm, T) => 2 * C * KB * T / Math.pow(nm * 1e-9, 4) * 1e-9;
  const peakNm = T => WIEN_B / T * 1e9;
  const peakValue = T => planck(peakNm(T), T);

  // 人眼配色函數（CIE 1931，Wyman–Sloan–Shirley 2013 多高斯近似；與 sim.js 的 wavelengthRgb 同一組係數）
  const CMF = [
    [[.362, 442, .0624, .0374], [1.056, 599.8, .0264, .0323], [-.065, 501.1, .0490, .0382]],
    [[.821, 568.8, .0213, .0247], [.286, 530.9, .0613, .0322]],
    [[1.217, 437, .0845, .0278], [.681, 459, .0385, .0725]]
  ];
  const cmf = nm => CMF.map(terms => terms.reduce((sum, [weight, center, left, right]) => {
    const offset = nm - center, scaled = offset * (offset < 0 ? left : right);
    return sum + weight * Math.exp(-.5 * scaled * scaled);
  }, 0));
  const gamma = v => v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055;

  // 黑體顏色：XYZ = ∫ B(λ,T)·(x̄,ȳ,z̄) dλ → 線性 sRGB（D65 白點）→ 負值剪掉 → 最亮分量調到 1（亮度歸一化）
  const colorCache = new Map();
  function blackbodyRgb(T) {
    const key = Math.round(T / 10) * 10;
    if (colorCache.has(key)) return colorCache.get(key);
    let X = 0, Y = 0, Z = 0;
    for (let nm = 360; nm <= 830; nm += 5) {
      const b = planck(nm, key), [x, y, z] = cmf(nm);
      X += b * x; Y += b * y; Z += b * z;
    }
    let rgb = [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .2040 * Y + 1.0570 * Z];
    rgb = rgb.map(v => Math.max(0, v));
    const peak = Math.max(...rgb, 1e-30);
    const out = rgb.map(v => Math.round(255 * gamma(v / peak)));
    colorCache.set(key, out);
    return out;
  }
  const rgbCss = (rgb, alpha = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;

  // 可見光區（380–750 nm）能量佔總輻射的比例：π∫B dλ ÷ σT⁴（辛普森積分）
  const fractionCache = new Map();
  function visibleFraction(T) {
    const key = Math.round(T);
    if (fractionCache.has(key)) return fractionCache.get(key);
    const n = 186, step = (VIS_MAX - VIS_MIN) / n;
    let sum = 0;
    for (let i = 0; i <= n; i += 1) {
      const weight = i === 0 || i === n ? 1 : i % 2 ? 4 : 2;
      sum += weight * planck(VIS_MIN + i * step, key);
    }
    const integral = sum * step / 3;            // W·m⁻²·sr⁻¹（λ 以 nm 計，B 也是每 nm）
    const value = Math.PI * integral / (SIGMA * key ** 4);
    fractionCache.set(key, value);
    return value;
  }

  // 恆星光譜型與顏色（依表面溫度）
  function starClass(T) {
    if (T < 2400) return { cls: '', name: '暗紅色' };
    if (T < 3700) return { cls: 'M 型星', name: '橙紅色' };
    if (T < 5200) return { cls: 'K 型星', name: '橙色' };
    if (T < 6000) return { cls: 'G 型星', name: '黃白色' };
    if (T < 7500) return { cls: 'F 型星', name: '白色' };
    if (T < 10000) return { cls: 'A 型星', name: '白色略帶藍' };
    return { cls: 'B 型星', name: '藍白色' };
  }
  const bandName = nm => nm < VIS_MIN ? '紫外線' : nm > VIS_MAX ? '紅外線' : '可見光';
  const PRESETS = { lamp: [2800, '鎢絲燈'], betelgeuse: [3500, '參宿四'], sun: [5800, '太陽'], rigel: [12000, '參宿七'] };

  // ---------- 繪圖小工具 ----------
  function panel(ctx, x, y, w, h, fill = '#ffffff', stroke = '#cbd5e1') {
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 8); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function text(ctx, str, x, y, color, size = 13, align = 'left', weight = '', baseline = 'middle') {
    ctx.save(); ctx.fillStyle = color; ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.fillText(str, x, y); ctx.restore();
  }
  // 白底圓角標籤（文字用指定顏色）
  // placed：已放好的標籤方框；若重疊就往下移一格
  function tag(ctx, str, x, y, color, align = 'left', bounds = null, placed = null) {
    ctx.save(); ctx.font = font(13, '700');
    const tw = ctx.measureText(str).width + 16;
    let left = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
    if (bounds) left = Math.max(bounds[0], Math.min(bounds[1] - tw, left));
    if (placed) {
      for (let guard = 0; guard < 8 && placed.some(p => left < p.right + 4 && left + tw > p.left - 4 && Math.abs(p.y - y) < 27); guard += 1) y += 28;
      placed.push({ left, right: left + tw, y });
    }
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = color; ctx.globalAlpha = 1; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, y - 12, tw, 24, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(str, left + 8, y + .5);
    ctx.restore();
    return { left, right: left + tw };
  }
  function niceStep(range, count) {
    const raw = range / count, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }
  const fmtNum = (v, step) => {
    const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return v.toFixed(Math.min(4, decimals));
  };
  const fmtPower = watts => watts >= 1e9 ? `${(watts / 1e9).toPrecision(3)} GW/m²` : watts >= 1e6 ? `${(watts / 1e6).toPrecision(3)} MW/m²` : watts >= 1e3 ? `${(watts / 1e3).toPrecision(3)} kW/m²` : `${watts.toPrecision(3)} W/m²`;

  // ---------- 普朗克曲線圖 ----------
  function drawGraph(ctx, api, x, y, w, h, s) {
    panel(ctx, x, y, w, h);
    const compact = w < 520;
    const L = x + (compact ? 50 : 66), R = x + w - (compact ? 12 : 18), T0 = y + 58, B0 = y + h - 46;
    const xOf = nm => L + (nm - NM_MIN) / (NM_MAX - NM_MIN) * (R - L);
    const nmOf = px => NM_MIN + (px - L) / (R - L) * (NM_MAX - NM_MIN);
    text(ctx, compact ? '普朗克曲線 B(λ,T)' : '普朗克黑體輻射曲線：光譜輻射亮度 B(λ, T)', x + 14, y + 18, INK, compact ? 14 : 15, 'left', '700');

    // 縱軸尺度：取所顯示曲線的最高峰；歸一化模式則每條曲線各自除以自己的峰值
    const curves = [{ T: s.T, color: ORANGE, main: true }];
    if (s.compare) curves.push({ T: s.T2, color: BLUE, main: false });
    const peakMax = Math.max(...curves.map(cv => peakValue(cv.T)));
    const unit = s.normalize ? null : peakMax >= 1e6 ? ['MW', 1e6] : peakMax >= 1e3 ? ['kW', 1e3] : ['W', 1];
    const yMax = s.normalize ? 1.15 : peakMax / unit[1] * 1.18;
    const value = (nm, T) => s.normalize ? planck(nm, T) / peakValue(T) : planck(nm, T) / unit[1];
    const yOf = v => B0 - v / yMax * (B0 - T0);

    // 紫外／可見／紅外分區底色與名稱
    ctx.save();
    ctx.fillStyle = '#f5f3ff'; ctx.fillRect(L, T0, xOf(VIS_MIN) - L, B0 - T0);
    ctx.fillStyle = '#fff7ed'; ctx.fillRect(xOf(VIS_MAX), T0, R - xOf(VIS_MAX), B0 - T0);
    ctx.restore();
    if (!compact) text(ctx, '紫外線', (L + xOf(VIS_MIN)) / 2, T0 - 12, '#6d28d9', 13, 'center', '700');
    text(ctx, '可見光', (xOf(VIS_MIN) + xOf(VIS_MAX)) / 2, T0 - 12, INK, 13, 'center', '700');
    text(ctx, '紅外線 IR', (xOf(VIS_MAX) + R) / 2, T0 - 12, '#9a3412', 13, 'center', '700');

    // 格線與刻度
    const xStep = compact ? 500 : 250;
    ctx.save(); ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
    for (let nm = Math.ceil(NM_MIN / xStep) * xStep; nm <= NM_MAX; nm += xStep) {
      ctx.beginPath(); ctx.moveTo(xOf(nm), T0); ctx.lineTo(xOf(nm), B0); ctx.stroke();
    }
    const yStep = niceStep(yMax, compact ? 4 : 5);
    for (let v = yStep; v < yMax; v += yStep) { ctx.beginPath(); ctx.moveTo(L, yOf(v)); ctx.lineTo(R, yOf(v)); ctx.stroke(); }
    ctx.restore();
    for (let nm = Math.ceil(NM_MIN / xStep) * xStep; nm <= NM_MAX; nm += xStep) {
      if (compact && nm % 1000 && nm !== 500) continue;
      text(ctx, String(nm), xOf(nm), B0 + 13, AXIS, 12, 'center');
    }
    for (let v = 0; v < yMax; v += yStep) text(ctx, fmtNum(v, yStep), L - 6, yOf(v), AXIS, 12, 'right');
    text(ctx, '波長 λ（nm）', (L + R) / 2, B0 + 33, AXIS, 13, 'center');
    ctx.save(); ctx.translate(x + 13, (T0 + B0) / 2); ctx.rotate(-Math.PI / 2);
    text(ctx, s.normalize ? 'B ／ 峰值（各自歸一化）' : `B（${unit[0]}·m⁻²·sr⁻¹·nm⁻¹）`, 0, 0, AXIS, 13, 'center');
    ctx.restore();

    // 主曲線下方面積：可見光區塗上該波長的顏色，其餘淡橘色（面積 ∝ σT⁴）
    ctx.save(); ctx.beginPath(); ctx.rect(L, T0, R - L, B0 - T0); ctx.clip();
    const colStep = 2;
    for (let px = L; px < R; px += colStep) {
      const nm = nmOf(px + colStep / 2), top = yOf(value(nm, s.T));
      if (top >= B0) continue;
      const visible = nm >= VIS_MIN && nm <= VIS_MAX;
      ctx.fillStyle = visible ? api.wavelengthColor(nm) : 'rgba(234,88,12,.13)';
      ctx.globalAlpha = visible ? .62 : 1;
      ctx.fillRect(px, top, colStep + .4, B0 - top);
    }
    ctx.restore();

    // 曲線
    const plotCurve = (fn, color, width, dash) => {
      ctx.save(); ctx.beginPath(); ctx.rect(L, T0 - 2, R - L, B0 - T0 + 2); ctx.clip();
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      let started = false;
      for (let px = L; px <= R; px += 1) {
        const py = Math.max(T0 - 40, yOf(fn(nmOf(px))));
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.restore();
    };
    const placed = [];
    if (s.rj) {
      // 瑞立–金斯曲線（以主溫度 T，與普朗克曲線使用同一縱軸尺度）
      const rjValue = nm => s.normalize ? rayleighJeans(nm, s.T) / peakValue(s.T) : rayleighJeans(nm, s.T) / unit[1];
      plotCurve(rjValue, PURPLE, 2.4, [8, 5]);
      // 找出曲線衝出圖頂的位置，標示「紫外災變」
      let exitNm = NM_MIN;
      for (let nm = NM_MAX; nm >= NM_MIN; nm -= 2) if (rjValue(nm) > yMax) { exitNm = nm; break; }
      const ex = xOf(exitNm);
      tag(ctx, compact ? '古典理論 → ∞' : '瑞立–金斯（古典）→ ∞：紫外災變', ex + 8, T0 + 16, PURPLE, 'left', [L + 2, R - 2], placed);
    }
    for (const cv of curves.slice().reverse()) plotCurve(nm => value(nm, cv.T), cv.color, cv.main ? 3 : 2.4, cv.main ? null : [7, 4]);

    // 維恩峰值標記
    curves.forEach((cv, index) => {
      const pk = peakNm(cv.T), px = xOf(pk), py = yOf(value(pk, cv.T));
      api.strokeSegment(ctx, { x: px, y: B0 }, { x: px, y: py }, cv.color, 1.6, [4, 4], .9);
      ctx.save(); ctx.fillStyle = cv.color; ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      const label = `${compact ? '' : `T${index ? '₂' : ''} = ${Math.round(cv.T)} K：`}λmax = ${Math.round(pk)} nm`;
      let ly = py - 22;
      if (ly < T0 + 14) ly = T0 + 14;
      const right = px > (L + R) / 2 + 40;
      tag(ctx, label, right ? px - 10 : px + 10, ly, cv.color, right ? 'right' : 'left', [L + 2, R - 2], placed);
    });
    // 軸
    ctx.save(); ctx.strokeStyle = AXIS; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(L, T0 - 4); ctx.lineTo(L, B0); ctx.lineTo(R, B0); ctx.stroke(); ctx.restore();
  }

  // ---------- 深色區：黑體看起來的顏色 ----------
  function drawGlow(ctx, cx, cy, r, rgb) {
    ctx.save();
    const halo = ctx.createRadialGradient(cx, cy, r * .6, cx, cy, r * 2.1);
    halo.addColorStop(0, rgbCss(rgb, .55)); halo.addColorStop(1, rgbCss(rgb, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2); ctx.fill();
    const body = ctx.createRadialGradient(cx - r * .25, cy - r * .25, r * .1, cx, cy, r);
    const light = rgb.map(v => Math.round(v + (255 - v) * .35));
    body.addColorStop(0, rgbCss(light)); body.addColorStop(.75, rgbCss(rgb)); body.addColorStop(1, rgbCss(rgb.map(v => Math.round(v * .86))));
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawColorPanel(ctx, api, x, y, w, h, s) {
    ctx.save(); ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.restore();

    // 圓盤（垂直置中在標題與色帶之間），下方附「可見光各色的相對強度」色條
    const stripH = 118;
    const discTop = y + 52, discBottom = y + h - stripH - 8, avail = discBottom - discTop;
    const discs = [{ T: s.T, label: 'T' }];
    if (s.compare) discs.push({ T: s.T2, label: 'T₂' });
    const colW = w / discs.length;
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.clip();   // 光暈不要畫出深色區
    const extra = s.compare ? 46 : 0;
    const r = Math.max(22, Math.min((avail - 112 - extra) / 2, colW * .3, 80));
    const groupH = 2 * r + 112 + extra, cy = discTop + Math.max(0, (avail - groupH) / 2) + r + 10;
    discs.forEach((d, index) => {
      const cx = x + colW * (index + .5);
      drawGlow(ctx, cx, cy, r, blackbodyRgb(d.T));
      const info = starClass(d.T);
      text(ctx, `${d.label} = ${Math.round(d.T)} K`, cx, cy + r + 22, '#f8fafc', 14, 'center', '700');
      text(ctx, `${info.name}${info.cls ? `（${info.cls}）` : ''}`, cx, cy + r + 42, '#cbd5e1', 13, 'center');
      // 可見光成分：每個波長的亮度 ∝ B(λ,T)（以可見光區最大值歸一化）
      const bw = Math.min(190, colW - 26), bx = cx - bw / 2, by = cy + r + 58, bh = 14;
      let bMax = 0;
      for (let nm = VIS_MIN; nm <= VIS_MAX; nm += 5) bMax = Math.max(bMax, planck(nm, d.T));
      for (let px = 0; px < bw; px += 2) {
        const nm = VIS_MIN + (px + 1) / bw * (VIS_MAX - VIS_MIN);
        ctx.fillStyle = api.wavelengthColor(nm, 52 * planck(nm, d.T) / bMax);
        ctx.fillRect(bx + px, by, 2.4, bh);
      }
      ctx.save(); ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.strokeRect(bx - .5, by - .5, bw + 1, bh + 1); ctx.restore();
      text(ctx, '可見光各色的相對強度', cx, by + bh + 14, '#94a3b8', 13, 'center');
    });
    if (s.compare) {
      const ratio = (s.T / s.T2) ** 4, ty = cy + r + 112;
      text(ctx, '同樣大小時，每秒輻射的總能量（∝ T⁴）：', x + w / 2, ty, '#cbd5e1', 13, 'center');
      text(ctx, `T 是 T₂ 的 ${ratio >= 100 ? Math.round(ratio) : ratio.toPrecision(3)} 倍`, x + w / 2, ty + 20, '#fdba74', 14, 'center', '700');
    }
    ctx.restore();
    text(ctx, '黑體看起來的顏色', x + 14, y + 18, '#f8fafc', 15, 'left', '700');
    text(ctx, '（亮度已歸一化，只比較色調）', x + 14, y + 38, '#94a3b8', 13);

    // 顏色－溫度色帶（對數溫度軸）與代表天體
    const sx0 = x + 18, sx1 = x + w - 18, sy = y + h - stripH + 30, sh = 20;
    const tMin = 1000, tMax = 15000;
    const xOfT = T => sx0 + Math.log(T / tMin) / Math.log(tMax / tMin) * (sx1 - sx0);
    text(ctx, '表面溫度 → 顏色（溫度軸為對數刻度）', sx0, sy - 22, '#cbd5e1', 13);
    for (let px = sx0; px < sx1; px += 2) {
      const T = tMin * Math.pow(tMax / tMin, (px - sx0) / (sx1 - sx0));
      ctx.fillStyle = rgbCss(blackbodyRgb(T)); ctx.fillRect(px, sy, 2.4, sh);
    }
    const marks = [[2800, '鎢絲燈', 0], [3500, '參宿四', 1], [5800, '太陽', 0], [12000, '參宿七', 1]];
    for (const [T, name, row] of marks) {
      const mx = xOfT(T);
      ctx.save(); ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1; ctx.beginPath();
      ctx.moveTo(mx, sy + sh); ctx.lineTo(mx, sy + sh + 6 + row * 18); ctx.stroke(); ctx.restore();
      text(ctx, name, mx, sy + sh + 14 + row * 18, '#cbd5e1', 13, 'center');
    }
    for (const T of [1000, 3000, 10000, 15000]) text(ctx, `${T / 1000}k`, xOfT(T), sy + sh + 56, '#94a3b8', 12, 'center');
    text(ctx, 'K', Math.max(sx1 + 4, xOfT(15000) + 16), sy + sh + 56, '#94a3b8', 12, 'left');
    // 目前溫度的指標（三角形）
    const pointers = [[s.T, ORANGE]];
    if (s.compare) pointers.push([s.T2, '#60a5fa']);
    for (const [T, color] of pointers) {
      const mx = xOfT(Math.max(tMin, Math.min(tMax, T)));
      ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = '#0b1220'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(mx, sy - 1); ctx.lineTo(mx - 6, sy - 10); ctx.lineTo(mx + 6, sy - 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>黑體輻射</h2><p class="module-copy">任何物體都會依溫度發出連續光譜。理想黑體的光譜只由溫度決定：普朗克定律 <span data-latex="B_\lambda=\dfrac{2hc^2}{\lambda^5}\dfrac{1}{e^{hc/\lambda kT}-1}"></span>。溫度越高，峰值波長越短（維恩位移定律），總輻射功率越大（<span data-latex="\propto T^4"></span>）。</p></div>
  <div class="legend"><span class="orange"><i class="dot"></i>溫度 T 的普朗克曲線</span><span class="blue"><i class="dot"></i>比較溫度 T₂</span><span class="purple"><i class="dot"></i>瑞立–金斯（古典）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="bb-b-wien">峰值波長</div>
  <div class="badge" id="bb-b-power">總輻射</div>
  <div class="badge" id="bb-b-visible">可見光比例</div>
  <div class="badge" id="bb-b-color">顏色</div>
</div>
<div class="plot-wrap"><canvas id="blackbody-canvas" role="img" aria-label="黑體輻射的普朗克曲線：橫軸為波長 100 到 3000 奈米，縱軸為光譜輻射亮度，可見光區依波長著色並標出維恩峰值；右側深色區顯示黑體在該溫度看起來的顏色與溫度色帶。"></canvas></div>
<div class="controls">
  <div class="control"><label for="bb-T">溫度 T：<span id="bb-T-out">5800 K</span></label>
    <input id="bb-T" type="range" min="1000" max="15000" step="50" value="5800"></div>
  <div class="control"><label for="bb-T2">比較溫度 T₂：<span id="bb-T2-out">4500 K</span></label>
    <input id="bb-T2" type="range" min="1000" max="15000" step="50" value="4500"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-bb-preset="lamp">鎢絲燈 2800 K</button>
  <button type="button" class="preset" data-bb-preset="betelgeuse">參宿四 3500 K（紅）</button>
  <button type="button" class="preset" data-bb-preset="sun">太陽 5800 K</button>
  <button type="button" class="preset" data-bb-preset="rigel">參宿七 12000 K（藍白）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="bb-compare" checked>顯示比較溫度 T₂</label>
  <label class="check"><input type="checkbox" id="bb-rj">顯示古典瑞立–金斯曲線（紫外災變）</label>
  <label class="check"><input type="checkbox" id="bb-normalize">縱軸各自歸一化（只比較形狀）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先把 T 從 1000 K 慢慢拉高：曲線變高、峰值往短波長移，右邊的圓盤由暗紅 → 橙 → 黃白 → 藍白。再按「參宿四」與「參宿七」：獵戶座左上的紅星表面約 3500 K，右下的藍白星約 12000 K，星星的顏色就是它的溫度計。最後勾選瑞立–金斯曲線：古典理論在短波長一路衝向無限大（紫外災變），普朗克假設能量只能是 <span data-latex="E=nhf"></span> 的整數倍，高頻的光子能量太大、不容易被激發，曲線才在短波長回落——這是量子論的起點。</p>
  <p><strong>強調：</strong>「熱 = 藍」是因為溫度越高，<span data-latex="\lambda_{\max}=b/T"></span> 越短（<span data-latex="b=2.898\times10^{-3}\,\text{m·K}"></span>）。太陽峰值約 500 nm，但人眼看到的是整段可見光混合，所以是白色而不是綠色；沒有「綠色的星」。鎢絲燈大部分能量在紅外線（看溫度 2800 K 時可見光只佔約一成），所以發熱多、發光效率低。總功率 <span data-latex="P/A=\sigma T^4"></span> 等於曲線下面積乘以 π。圓盤顏色由普朗克譜乘上人眼配色函數積分得到，亮度已歸一化，實際上高溫物體亮得多。</p>
</section>
<style>#blackbody-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#blackbody-canvas{height:820px;min-height:800px}}</style>`,

    init(api) {
      document.querySelectorAll('#panel-blackbody [data-bb-preset]').forEach(button => {
        button.addEventListener('click', () => {
          const [T] = PRESETS[button.dataset.bbPreset];
          api.$('bb-T').value = String(T);
          api.redraw();
        });
      });
    },

    playback() { return 1; },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$(`${ID}-canvas`));
      api.clearCanvas(ctx, w, h);
      const s = {
        T: api.number('bb-T'), T2: api.number('bb-T2'),
        compare: api.$('bb-compare').checked, rj: api.$('bb-rj').checked, normalize: api.$('bb-normalize').checked
      };
      const compact = w < 680;
      if (!compact) {
        const gw = Math.round(w * .66);
        drawGraph(ctx, api, 0, 0, gw, h, s);
        drawColorPanel(ctx, api, gw + 12, 0, w - gw - 12, h, s);
      } else {
        const gh = Math.round(h * .48);
        drawGraph(ctx, api, 0, 0, w, gh, s);
        drawColorPanel(ctx, api, 0, gh + 10, w, h - gh - 10, s);
      }

      // ---- 徽章 ----
      const lam = peakNm(s.T), E = 1239.84 / lam;
      api.$('bb-b-wien').innerHTML = `λ<sub>max</sub> = b/T = ${Math.round(lam)} nm<small>維恩位移定律，b = 2.898×10⁻³ m·K；峰值在${bandName(lam)}，對應光子能量 hc/λ = ${E.toFixed(2)} eV</small>`;
      const P = SIGMA * s.T ** 4;
      const ratio = (s.T / s.T2) ** 4;
      api.$('bb-b-power').innerHTML = `P/A = σT⁴ = ${fmtPower(P)}<small>${s.compare ? `與 T₂ 比：(T/T₂)⁴ = ${ratio >= 100 ? Math.round(ratio) : ratio.toPrecision(3)} 倍；` : ''}曲線下面積 ∝ T⁴，σ = 5.67×10⁻⁸ W·m⁻²·K⁻⁴</small>`;
      const vf = visibleFraction(s.T);
      api.$('bb-b-visible').innerHTML = `可見光佔 ${vf < .001 ? (vf * 100).toPrecision(2) : (vf * 100).toFixed(vf < .1 ? 1 : 0)}%<small>380–750 nm 的能量 ÷ 總輻射（數值積分）；其餘多為${lam > 565 ? '紅外線' : '紫外線與紅外線'}</small>`;
      const rgb = blackbodyRgb(s.T), info = starClass(s.T);
      const swatch = `<i style="display:inline-block;width:14px;height:14px;border-radius:50%;vertical-align:-2px;margin-right:6px;border:1px solid #64748b;background:${rgbCss(rgb)}"></i>`;
      api.$('bb-b-color').innerHTML = `${swatch}看起來呈${info.name}${info.cls ? `（${info.cls}）` : ''}<small>∫ B(λ,T) × 人眼配色函數 dλ → RGB，亮度歸一化</small>`;
      api.setText('bb-T-out', `${Math.round(s.T)} K`);
      api.setText('bb-T2-out', `${Math.round(s.T2)} K`);
    }
  };
})();
