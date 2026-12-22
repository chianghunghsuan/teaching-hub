// 光電效應：光子能量 hf 大於金屬功函數 W 才打得出電子；最大動能 K_max = hf − W 與光強度無關。
// 電子在光電管兩極間受均勻電場加速或減速；減速電壓達 V₀ = K_max/e 時連最快的電子也到不了陽極。
(() => {
  const ID = 'photoelectric';
  const HC = 1239.84;                     // eV·nm
  const H_EV = 4.1357e-15;                // 普朗克常數 h（eV·s）
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const font = (size, weight = '') => `${weight} ${size}px ${FONT}`.trim();
  const UV_COLOR = '#8b80b0';             // 紫外光：看不見，畫成灰紫色
  const I_SAT_MAX = 2.0;                  // 強度 100% 時的飽和電流（μA，示意值）
  const METALS = {
    Cs: { name: '銫', W: 2.1, color: '#d6bd73' },
    Na: { name: '鈉', W: 2.3, color: '#c5cbd2' },
    K: { name: '鉀', W: 2.3, color: '#b3bcc7' },
    Zn: { name: '鋅', W: 4.3, color: '#9db2c9' },
    Cu: { name: '銅', W: 4.7, color: '#c27a4a' }
  };
  // 粒子動畫的尺度：以兩極間距為 1。速度 v = k√K，m 取 2/k² 使 ½mv² = K（eV），加速度 a = eV/m = V·k²/2。
  const K_SPEED = .62;

  let particles = [];
  let lastTime = null;
  let spawnCarry = 0;
  let anodeFlash = 0;

  const read = api => {
    const nm = api.number('pe-lambda');
    const metal = METALS[api.$('pe-metal').value];
    const hf = HC / nm;
    const Kmax = hf - metal.W;
    return { nm, metal, hf, f14: 2997.92458 / nm, Kmax, emits: Kmax > 0, V: api.number('pe-volt'),
      intensity: api.number('pe-intensity') / 100 };
  };
  // 光電子動能分布：取 K = K_max·s，s 的機率密度 2(1−s)（低能電子較多）。
  // 能到達陽極的比例：V ≥ 0 全部；−V₀ < V < 0 為 (1 − |V|/V₀)²；V ≤ −V₀ 為 0。
  function collectedFraction(V, Kmax) {
    if (Kmax <= 0) return 0;
    if (V >= 0) return 1;
    const u = -V / Kmax;
    return u >= 1 ? 0 : (1 - u) * (1 - u);
  }
  const current = (V, Kmax, intensity) => I_SAT_MAX * intensity * collectedFraction(V, Kmax);
  const bandName = nm => nm < 380 ? '紫外光' : nm < 450 ? '紫光' : nm < 495 ? '藍光' : nm < 520 ? '藍綠光'
    : nm < 565 ? '綠光' : nm < 590 ? '黃光' : nm < 625 ? '橘光' : '紅光';
  const lightColor = (api, nm, lightness = 46) => nm < 380 ? UV_COLOR : api.wavelengthColor(nm, lightness);
  const fmtV = v => Math.abs(v) < .005 ? '0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;

  function text(ctx, str, x, y, color, size = 13, align = 'left', weight = '', baseline = 'middle') {
    ctx.save(); ctx.fillStyle = color; ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.fillText(str, x, y); ctx.restore();
  }
  // 白底標籤，(x, y) 為標籤中心高度；align: left / center / right
  function tag(ctx, x, y, str, align = 'left', color = '#475569') {
    ctx.save(); ctx.font = font(13, 'bold');
    const width = ctx.measureText(str).width + 16;
    const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x;
    ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(left, y - 12, width, 24, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, left + width / 2, y + 1);
    ctx.restore();
  }
  function frame(ctx, x, y, w, h) {
    ctx.save(); ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 8); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function axes(ctx, box, xr, yr, xTicks, yTicks, xName, yName) {
    const X = v => box.x + (v - xr[0]) / (xr[1] - xr[0]) * box.w;
    const Y = v => box.y + box.h - (v - yr[0]) / (yr[1] - yr[0]) * box.h;
    ctx.save(); ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1;
    for (const t of xTicks) { ctx.beginPath(); ctx.moveTo(X(t) + .5, box.y); ctx.lineTo(X(t) + .5, box.y + box.h); ctx.stroke(); }
    for (const t of yTicks) { ctx.beginPath(); ctx.moveTo(box.x, Y(t) + .5); ctx.lineTo(box.x + box.w, Y(t) + .5); ctx.stroke(); }
    ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.3;
    const y0 = Y(Math.max(yr[0], Math.min(yr[1], 0))), x0 = X(Math.max(xr[0], Math.min(xr[1], 0)));
    ctx.beginPath(); ctx.moveTo(box.x, y0); ctx.lineTo(box.x + box.w, y0); ctx.moveTo(x0, box.y); ctx.lineTo(x0, box.y + box.h); ctx.stroke();
    ctx.restore();
    for (const t of xTicks) text(ctx, String(t), X(t), box.y + box.h + 12, '#475569', 12, 'center');
    for (const t of yTicks) text(ctx, String(t), box.x - 6, Y(t), '#475569', 12, 'right');
    text(ctx, xName, box.x + box.w, box.y + box.h + 27, '#475569', 12, 'right');
    text(ctx, yName, box.x - 4, box.y - 11, '#475569', 12, 'left');
    return { X, Y };
  }

  // ---------- 光電管場景 ----------
  function drawScene(ctx, api, s, x, y, w, h, compact) {
    const orange = api.css('--orange');
    const tubeX0 = x + w * .1, tubeX1 = x + w * .9;
    const tubeY0 = y + h * (compact ? .25 : .2), tubeY1 = y + h * (compact ? .7 : .72);
    const xC = tubeX0 + Math.min(46, w * .08), xA = tubeX1 - Math.min(46, w * .08);
    const plateTop = tubeY0 + 18, plateBot = tubeY1 - 18;
    const gapX0 = xC + 6, gapX1 = xA - 4, D = gapX1 - gapX0;
    // 玻璃管
    ctx.save();
    ctx.fillStyle = '#f1f7fb'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(tubeX0, tubeY0, tubeX1 - tubeX0, tubeY1 - tubeY0, (tubeY1 - tubeY0) / 2.4); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (!compact) text(ctx, '真空光電管', (tubeX0 + tubeX1) / 2, tubeY1 + 14, '#64748b', 12, 'center');
    // 電場（均勻）：V>0 時陽極電位高，電場由陽極指向陰極，電子受力向陽極
    if (api.$('pe-show-field').checked && Math.abs(s.V) > .02) {
      const len = Math.min(.42, .08 + Math.abs(s.V) / 4 * .34) * D;
      ctx.save(); ctx.globalAlpha = .55;
      for (const fy of [.2, .5, .8]) {
        const yy = plateTop + (plateBot - plateTop) * fy, cx = (gapX0 + gapX1) / 2;
        if (s.V > 0) api.drawArrow(ctx, cx + len / 2, yy, cx - len / 2, yy, orange, .9);
        else api.drawArrow(ctx, cx - len / 2, yy, cx + len / 2, yy, orange, .9);
      }
      ctx.restore();
      text(ctx, '電場 E', (gapX0 + gapX1) / 2, plateTop + (plateBot - plateTop) * .2 - 12, orange, 12, 'center');
    }
    // 陰極（金屬板）與陽極
    ctx.save();
    ctx.fillStyle = s.metal.color; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1;
    ctx.fillRect(xC - 6, plateTop, 12, plateBot - plateTop); ctx.strokeRect(xC - 6 + .5, plateTop + .5, 11, plateBot - plateTop - 1);
    ctx.fillStyle = '#64748b'; ctx.fillRect(xA - 3, plateTop, 7, plateBot - plateTop);
    if (anodeFlash > 0) { ctx.fillStyle = `rgba(37,99,235,${.5 * anodeFlash})`; ctx.fillRect(xA - 6, plateTop, 13, plateBot - plateTop); }
    ctx.restore();
    const sign = s.V > .005 ? ['−', '+'] : s.V < -.005 ? ['+', '−'] : ['', ''];
    if (sign[0]) { text(ctx, sign[0], xC - 18, plateTop + 8, '#1f2933', 18, 'center', 'bold'); text(ctx, sign[1], xA + 17, plateTop + 8, '#1f2933', 18, 'center', 'bold'); }
    text(ctx, `陰極（${s.metal.name}）`, xC + 8, tubeY1 + 14, '#1f2933', 13, 'left', 'bold');
    text(ctx, '陽極', xA - 8, tubeY1 + 14, '#1f2933', 13, 'right', 'bold');

    // 光源與光束
    const lampX = xC + D * (compact ? .45 : .4), lampY = y + 26;
    const faceTop = plateTop + 14, faceBot = plateBot - 14;
    const beamColor = lightColor(api, s.nm, 52);
    ctx.save();
    ctx.globalAlpha = .1 + .22 * s.intensity;
    ctx.fillStyle = beamColor;
    ctx.beginPath(); ctx.moveTo(lampX - 12, lampY + 12); ctx.lineTo(lampX + 12, lampY + 12); ctx.lineTo(xC + 7, faceBot); ctx.lineTo(xC + 7, faceTop); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.save(); ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.roundRect(lampX - 26, lampY - 16, 52, 28, 6); ctx.fill();
    ctx.fillStyle = beamColor; ctx.fillRect(lampX - 12, lampY + 6, 24, 6); ctx.restore();
    const lightLabel = s.nm < 380 ? `紫外光${compact ? '' : '（看不見）'} λ = ${s.nm} nm` : `${bandName(s.nm)}  λ = ${s.nm} nm`;
    if (compact) text(ctx, lightLabel, lampX + 32, lampY - 2, s.nm < 380 ? UV_COLOR : api.wavelengthColor(s.nm, 40), 12, 'left', 'bold');
    else text(ctx, lightLabel, lampX + 34, lampY - 2, s.nm < 380 ? UV_COLOR : api.wavelengthColor(s.nm, 40), 14, 'left', 'bold');
    // 光子（波包）：數量 ∝ 強度，波包上畫的波長 ∝ λ
    const nPhotons = Math.round(3 + 9 * s.intensity);
    const wl = s.nm / 38;
    for (let i = 0; i < nPhotons; i += 1) {
      const phase = api.positiveModulo(api.time * .8 + i / nPhotons, 1);
      const ty = faceTop + ((i * .618) % 1) * (faceBot - faceTop);
      const sx = lampX + (((i * .37) % 1) - .5) * 18, sy = lampY + 12;
      const px = sx + (xC + 8 - sx) * phase, py = sy + (ty - sy) * phase;
      const ang = Math.atan2(ty - sy, xC + 8 - sx);
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.strokeStyle = lightColor(api, s.nm, 40); ctx.lineWidth = 2; ctx.beginPath();
      for (let k = -20; k <= 0; k += 1) { const yy = 4.5 * Math.sin(k / wl * Math.PI * 2) * Math.sin(Math.PI * (k + 20) / 20); if (k === -20) ctx.moveTo(k, yy); else ctx.lineTo(k, yy); }
      ctx.stroke(); ctx.restore();
    }

    // 電子
    if (api.$('pe-show-electrons').checked) {
      const blue = api.css('--blue');
      for (const p of particles) {
        const px = gapX0 + p.x * D, py = faceTop + p.y * (faceBot - faceTop);
        ctx.save(); ctx.globalAlpha = p.age > 5 ? Math.max(0, 1 - (p.age - 5)) : 1;
        ctx.fillStyle = blue; ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
      if (s.emits) text(ctx, 'e⁻', gapX0 + 10, faceTop - 8, blue, 12);
    }
    if (!s.emits) {
      tag(ctx, gapX0 + 14, (plateTop + plateBot) / 2, compact ? 'hf < W：沒有電子射出' : `hf = ${s.hf.toFixed(2)} eV < W = ${s.metal.W} eV：沒有電子射出（再強也一樣）`, 'left', '#be123c');
    } else if (s.V < 0 && -s.V >= s.Kmax) {
      tag(ctx, gapX0 + 14, plateBot - 14, compact ? '|V| ≥ V₀：電流為 0' : '|V| ≥ V₀：最快的電子也被推回 → 電流為 0', 'left', '#be123c');
    }

    // 外電路：陰極 → 電池 → 安培計 → 陽極
    const wireY = y + h - (compact ? 40 : 46);
    const bx = x + w * .42, ax = x + w * .7;
    ctx.save(); ctx.strokeStyle = '#475569'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(xC, plateBot); ctx.lineTo(xC, wireY); ctx.lineTo(bx - 8, wireY); ctx.moveTo(bx + 8, wireY); ctx.lineTo(ax - 14, wireY);
    ctx.moveTo(ax + 14, wireY); ctx.lineTo(xA, wireY); ctx.lineTo(xA, plateBot); ctx.stroke();
    // 可調電源：長板為正極，朝向較高電位的一端
    const longLeft = s.V < 0;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(bx - 7, wireY - (longLeft ? 14 : 8)); ctx.lineTo(bx - 7, wireY + (longLeft ? 14 : 8));
    ctx.moveTo(bx + 7, wireY - (longLeft ? 8 : 14)); ctx.lineTo(bx + 7, wireY + (longLeft ? 8 : 14)); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ax, wireY, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    text(ctx, 'A', ax, wireY + 1, '#1f2933', 14, 'center', 'bold');
    const I = current(s.V, s.Kmax, s.intensity);
    text(ctx, `V = ${fmtV(s.V)} V${compact ? '' : s.V > 0 ? '（加速）' : s.V < 0 ? '（減速／反向）' : ''}`, bx, wireY + 26, '#1f2933', 13, 'center');
    text(ctx, `I = ${I.toFixed(2)} μA`, ax, wireY + 26, orange, 13, 'center', 'bold');
    if (I > .005) {
      // 外電路的傳統電流方向：與電子流向相反（管內電子 K→A，外電路電流由陰極端流向陽極端）
      const mx = (xC + bx) / 2;
      api.drawArrow(ctx, mx - 14, wireY - 10, mx + 14, wireY - 10, orange, .9);
      text(ctx, '電流', mx, wireY - 22, orange, 12, 'center');
    }
    if (!compact) text(ctx, '電子運動已放慢顯示；電流讀數為示意值', x + w - 8, y + h - 8, '#94a3b8', 11, 'right');
    return { gapX0, D };
  }

  // ---------- I–V 曲線 ----------
  function drawIV(ctx, api, s, x, y, w, h) {
    frame(ctx, x, y, w, h);
    const orange = api.css('--orange');
    text(ctx, '光電流 I 與電壓 V', x + 12, y + 15, '#1f2933', 13, 'left', 'bold');
    const box = { x: x + 46, y: y + 44, w: w - 66, h: h - 86 };
    const { X, Y } = axes(ctx, box, [-4, 4], [0, 2.4], [-4, -3, -2, -1, 0, 1, 2, 3, 4], [0, 1, 2], 'V（V）', 'I（μA）');
    const curve = (intensity, dashed, alpha) => {
      ctx.save(); ctx.strokeStyle = orange; ctx.globalAlpha = alpha; ctx.lineWidth = dashed ? 2 : 2.8;
      if (dashed) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      for (let i = 0; i <= 200; i += 1) {
        const V = -4 + 8 * i / 200, px = X(V), py = Y(current(V, s.Kmax, intensity));
        if (!i) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.restore();
    };
    if (api.$('pe-compare').checked) {
      curve(s.intensity / 2, true, .75);
      if (s.emits) text(ctx, '½ 強度', X(3.2), Y(current(4, s.Kmax, s.intensity / 2)) - 10, orange, 12, 'center');
    }
    curve(s.intensity, false, 1);
    if (s.emits) {
      if (w > 420) text(ctx, `飽和電流 ∝ 強度（${Math.round(s.intensity * 100)}%）`, X(1.4), Y(I_SAT_MAX * s.intensity) - 11, orange, 12, 'center');
      else text(ctx, `飽和（${Math.round(s.intensity * 100)}%）`, X(2.4), Y(I_SAT_MAX * s.intensity) - 11, orange, 12, 'center');
      if (s.Kmax <= 4) {
        const vx = X(-s.Kmax);
        ctx.save(); ctx.strokeStyle = '#be123c'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(vx, Y(0)); ctx.lineTo(vx, Y(.9)); ctx.stroke(); ctx.restore();
        tag(ctx, vx, Y(1.05), `−V₀ = −${s.Kmax.toFixed(2)} V`, 'center', '#be123c');
      }
    } else {
      tag(ctx, X(0), Y(1.2), 'f < f₀：任何電壓、任何強度 I 都是 0', 'center', '#be123c');
    }
    const I = current(s.V, s.Kmax, s.intensity);
    ctx.save(); ctx.fillStyle = '#1f2933'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(X(s.V), Y(I), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    text(ctx, w > 420 ? '截止電壓與強度無關；飽和電流與強度成正比' : '飽和電流 ∝ 強度；V₀ 與強度無關', X(-3.9), Y(2.28), '#64748b', 11, 'left');
  }

  // ---------- K_max – f 圖 ----------
  function drawKf(ctx, api, s, x, y, w, h) {
    frame(ctx, x, y, w, h);
    const orange = api.css('--orange');
    text(ctx, '最大動能 Kmax 與頻率 f', x + 12, y + 15, '#1f2933', 13, 'left', 'bold');
    text(ctx, w > 480 ? '斜率 = h = 4.14×10⁻¹⁵ eV·s（每種金屬都相同）' : '斜率 = h（各金屬相同）', x + w - 12, y + 15, '#64748b', 11, 'right');
    const box = { x: x + 46, y: y + 40, w: w - 104, h: h - 92 };
    const fr = [0, 16], kr = [-5, 5];
    const { X, Y } = axes(ctx, box, fr, kr, [0, 2, 4, 6, 8, 10, 12, 14, 16], [-4, -2, 0, 2, 4], 'f（×10¹⁴ Hz）', 'Kmax（eV）');
    // 可見光頻率範圍（4.0–7.9 ×10¹⁴ Hz）色帶
    const bandY = box.y + box.h + 22;
    for (let f = 4.0; f < 7.89; f += .05) {
      ctx.fillStyle = api.wavelengthColor(2997.92458 / f);
      ctx.fillRect(X(f), bandY - 3, X(f + .05) - X(f) + .6, 6);
    }
    text(ctx, '可見光', X(5.9), bandY + 11, '#64748b', 11, 'center');
    text(ctx, '紫外 →', X(9.2), bandY + 11, UV_COLOR, 11, 'center');
    const showAll = api.$('pe-all-metals').checked;
    const entries = Object.entries(METALS).filter(([key]) => key !== 'K');   // 鉀與鈉功函數相同，線重合
    const labels = [];
    for (const [key, metal] of entries) {
      const isSel = metal === s.metal || (s.metal === METALS.K && key === 'Na');
      if (!isSel && !showAll) continue;
      const f0 = metal.W / H_EV / 1e14;
      const color = isSel ? orange : '#94a3b8';
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = isSel ? 2.8 : 1.6;
      ctx.setLineDash([5, 4]); ctx.globalAlpha = isSel ? .7 : .6;
      ctx.beginPath(); ctx.moveTo(X(0), Y(-metal.W)); ctx.lineTo(X(f0), Y(0)); ctx.stroke();       // 延長線（不是真的動能）
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(X(f0), Y(0)); ctx.lineTo(X(fr[1]), Y(H_EV * fr[1] * 1e14 - metal.W)); ctx.stroke();
      ctx.restore();
      labels.push({ name: key === 'Na' ? '鈉、鉀' : metal.name, y: Y(H_EV * fr[1] * 1e14 - metal.W), color, bold: isSel });
      if (isSel) {
        ctx.save(); ctx.fillStyle = orange; ctx.beginPath(); ctx.arc(X(f0), Y(0), 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        text(ctx, `f₀ = ${f0.toFixed(2)}`, X(f0) + 6, Y(0) + 13, orange, 12, 'left');
        text(ctx, `−W = −${metal.W} eV`, X(0) + 8, Y(-metal.W) - 12, orange, 12, 'left');
      }
    }
    // 線尾標籤：由上而下排開，避免重疊
    labels.sort((p, q) => p.y - q.y);
    for (let i = 1; i < labels.length; i += 1) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 14);
    for (const item of labels) text(ctx, item.name, box.x + box.w + 6, item.y, item.color, 12, 'left', item.bold ? 'bold' : '');
    // 目前的光
    const fx = X(Math.min(fr[1], s.f14));
    ctx.save(); ctx.strokeStyle = lightColor(api, s.nm, 46); ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(fx, box.y); ctx.lineTo(fx, box.y + box.h); ctx.stroke(); ctx.restore();
    ctx.save(); ctx.lineWidth = 2;
    if (s.emits) { ctx.fillStyle = '#1f2933'; ctx.strokeStyle = '#ffffff'; ctx.beginPath(); ctx.arc(fx, Y(s.Kmax), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#1f2933'; ctx.beginPath(); ctx.arc(fx, Y(0), 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.restore();
    const label = s.emits ? `Kmax = ${s.Kmax.toFixed(2)} eV` : '無光電子';
    const right = fx > box.x + box.w * .6;
    tag(ctx, fx + (right ? -10 : 10), (s.emits ? Y(s.Kmax) : Y(0)) - 16, label, right ? 'right' : 'left', '#1f2933');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>光電效應</h2><p class="module-copy">光子能量 <span data-latex="hf"></span> 大於金屬功函數 <span data-latex="W"></span> 時才打得出電子，<span data-latex="K_{\max}=hf-W"></span>。加反向電壓到截止電壓 <span data-latex="V_0=K_{\max}/e"></span> 時電流變 0；光再強也只增加電子數，不增加最大動能。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>光電子</span><span class="orange"><i class="dot"></i>電流／電場、Kmax 線</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pe-b-photon">光子能量 hf</div>
  <div class="badge" id="pe-b-work">功函數</div>
  <div class="badge" id="pe-b-kmax">最大動能</div>
  <div class="badge" id="pe-b-stop">截止電壓</div>
</div>
<div class="plot-wrap"><canvas id="photoelectric-canvas" role="img" aria-label="光照射光電管的陰極打出電子，電子在兩極間被加速或減速；右側為光電流與電壓的關係圖，以及最大動能與頻率的直線圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="pe-lambda">光的波長 λ：<span id="pe-lambda-out">400 nm</span></label>
    <input id="pe-lambda" type="range" min="200" max="700" step="1" value="400"></div>
  <div class="control"><label for="pe-intensity">光強度（每秒光子數）：<span id="pe-intensity-out">50%</span></label>
    <input id="pe-intensity" type="range" min="10" max="100" step="5" value="50"></div>
  <div class="control"><label for="pe-metal">陰極金屬（功函數 W）</label>
    <select id="pe-metal"><option value="Cs">銫 Cs（2.1 eV）</option><option value="Na" selected>鈉 Na（2.3 eV）</option><option value="K">鉀 K（2.3 eV）</option><option value="Zn">鋅 Zn（4.3 eV）</option><option value="Cu">銅 Cu（4.7 eV）</option></select></div>
  <div class="control"><label for="pe-volt">電壓 V（陽極對陰極）：<span id="pe-volt-out">−0.40 V</span></label>
    <input id="pe-volt" type="range" min="-4" max="4" step="0.05" value="-0.4"></div>
  <div class="control"><label for="pe-speed">播放速度：<span id="pe-speed-out">1.00x</span></label>
    <input id="pe-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="pe-p-red">紅光照鈉（無電子）</button>
  <button type="button" class="preset" id="pe-p-green">綠光照鈉</button>
  <button type="button" class="preset" id="pe-p-uv">紫外光照鋅</button>
  <button type="button" class="preset" id="pe-p-double">強度加倍</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="pe-compare">比較兩種強度（虛線為一半強度）</label>
  <label class="check"><input type="checkbox" id="pe-all-metals" checked>Kmax–f 圖顯示其他金屬</label>
  <label class="check"><input type="checkbox" id="pe-show-field" checked>顯示電場</label>
  <label class="check"><input type="checkbox" id="pe-show-electrons" checked>顯示光電子</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「紅光照鈉」，把強度拉到最大也沒有電子，這是古典波動說解釋不了的地方。換成綠光、紫光，電子出現；再把 V 往負調，看電子被推回，電流在 −V₀ 歸零。最後在「綠光照鈉」或「紫外光照鋅」（強度 50%）按「強度加倍」：強度變成 100%，飽和電流變兩倍（虛線是原來的一半強度），截止電壓不變；這個按鈕只改強度，不改波長與金屬。</p>
  <p><strong>強調：</strong>一個光子只把能量交給一個電子：K<sub>max</sub> = hf − W。K<sub>max</sub>–f 圖是斜率 h 的直線，各金屬平行、只差在截距 f₀ = W/h。電流大小、電子速度為示意；本模型假設每秒打出的電子數正比於每秒光子數。</p>
</section>
<style>#photoelectric-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#photoelectric-canvas{height:1000px;min-height:960px}}</style>`,

    init(api) {
      const set = (id, value) => { api.$(id).value = String(value); };
      api.$('pe-p-red').addEventListener('click', () => { set('pe-lambda', 650); set('pe-metal', 'Na'); set('pe-intensity', 100); set('pe-volt', 0); api.redraw(); });
      api.$('pe-p-green').addEventListener('click', () => { set('pe-lambda', 500); set('pe-metal', 'Na'); set('pe-intensity', 50); set('pe-volt', 0); api.redraw(); });
      api.$('pe-p-uv').addEventListener('click', () => { set('pe-lambda', 200); set('pe-metal', 'Zn'); set('pe-intensity', 50); set('pe-volt', -1); api.redraw(); });
      api.$('pe-p-double').addEventListener('click', () => {
        // 只改強度：波長、金屬、電壓都不動。強度超過 50% 時無法再加倍，按鈕會停用（見 draw）。
        const now = api.number('pe-intensity');
        if (now > 50) return;
        set('pe-intensity', now * 2);
        api.$('pe-compare').checked = true;
        api.redraw();
      });
    },

    reset() { particles = []; lastTime = null; },

    playback(api) { return api.number('pe-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('photoelectric-canvas'));
      api.clearCanvas(ctx, w, h);
      const s = read(api);
      const compact = w < 680;

      // ---- 粒子更新（以模擬時間差推進） ----
      const now = api.time;
      if (lastTime === null || now < lastTime) { particles = []; lastTime = now; }
      const dt = Math.min(.1, now - lastTime);
      lastTime = now;
      anodeFlash = Math.max(0, anodeFlash - dt * 3);
      if (dt > 0) {
        const a = s.V * K_SPEED * K_SPEED / 2;
        for (const p of particles) {
          p.x += p.v * dt + .5 * a * dt * dt;
          p.v += a * dt;
          p.age += dt;
        }
        particles = particles.filter(p => {
          if (p.x >= 1) { anodeFlash = Math.min(1, anodeFlash + .25); return false; }
          return p.x >= 0 && p.age < 6;
        });
        if (s.emits) {
          spawnCarry += 16 * s.intensity * dt;
          while (spawnCarry >= 1 && particles.length < 320) {
            spawnCarry -= 1;
            const K = s.Kmax * (1 - Math.sqrt(1 - Math.random()));   // 機率密度 2(1−s)
            const back = Math.random() * dt;
            particles.push({ x: K_SPEED * Math.sqrt(K) * back + .5 * a * back * back, v: K_SPEED * Math.sqrt(K) + a * back, y: .04 + .92 * Math.random(), age: back });
          }
          spawnCarry = Math.min(spawnCarry, 1);
        } else {
          spawnCarry = 0;
          for (const p of particles) p.age = Math.max(p.age, 5);   // 已不再發射：留在管內的電子很快淡出，避免誤會
        }
      }

      if (!compact) {
        const sw = Math.round(w * .52);
        frame(ctx, 0, 0, sw, h);
        drawScene(ctx, api, s, 0, 0, sw, h, false);
        const gh = Math.round((h - 12) / 2);
        drawIV(ctx, api, s, sw + 12, 0, w - sw - 12, gh);
        drawKf(ctx, api, s, sw + 12, gh + 12, w - sw - 12, h - gh - 12);
      } else {
        const sh = 400;
        frame(ctx, 0, 0, w, sh);
        drawScene(ctx, api, s, 0, 0, w, sh, true);
        const gh = Math.round((h - sh - 24) / 2);
        drawIV(ctx, api, s, 0, sh + 12, w, gh);
        drawKf(ctx, api, s, 0, sh + gh + 24, w, h - sh - gh - 24);
      }

      // ---- 徽章與輸出 ----
      const f0 = s.metal.W / H_EV / 1e14, lambda0 = HC / s.metal.W;
      api.$('pe-b-photon').innerHTML = `hf = 1240/λ = ${s.hf.toFixed(2)} eV<small>λ = ${s.nm} nm（${s.nm < 380 ? '紫外光，看不見' : bandName(s.nm)}），f = ${s.f14.toFixed(2)}×10¹⁴ Hz</small>`;
      api.$('pe-b-work').innerHTML = `W（${s.metal.name}）= ${s.metal.W} eV<small>低頻截止 f₀ = W/h = ${f0.toFixed(2)}×10¹⁴ Hz（λ₀ = ${Math.round(lambda0)} nm）</small>`;
      const kmax = api.$('pe-b-kmax');
      kmax.classList.toggle('warning', !s.emits);
      kmax.innerHTML = s.emits
        ? `K<sub>max</sub> = hf − W = ${s.Kmax.toFixed(2)} eV<small>與光強度無關；只由頻率與金屬決定</small>`
        : `hf < W：沒有光電子<small>f = ${s.f14.toFixed(2)} < f₀ = ${f0.toFixed(2)}（×10¹⁴ Hz），加大強度也沒用</small>`;
      const I = current(s.V, s.Kmax, s.intensity);
      api.$('pe-b-stop').innerHTML = s.emits
        ? `截止電壓 V₀ = K<sub>max</sub>/e = ${s.Kmax.toFixed(2)} V<small>目前 V = ${fmtV(s.V)} V，I = ${I.toFixed(2)} μA（${Math.round(collectedFraction(s.V, s.Kmax) * 100)}% 電子到達陽極）</small>`
        : `低頻截止：f < f₀<small>需 λ < ${Math.round(lambda0)} nm 才有光電流</small>`;
      api.setText('pe-lambda-out', `${s.nm} nm${s.nm < 380 ? '（紫外）' : ''}`);
      api.setText('pe-intensity-out', `${Math.round(s.intensity * 100)}%`);
      const pct = Math.round(s.intensity * 100), dbl = api.$('pe-p-double');
      const dblText = pct <= 50 ? `強度加倍（${pct}% → ${pct * 2}%）` : '強度加倍（強度需 ≤ 50%）';
      if (dbl.textContent !== dblText) dbl.textContent = dblText;
      dbl.disabled = pct > 50;
      api.setText('pe-volt-out', `${fmtV(s.V)} V`);
      api.setText('pe-speed-out', `${api.number('pe-speed').toFixed(2)}x`);
    }
  };
})();
