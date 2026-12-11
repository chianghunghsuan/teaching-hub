// 氣體放電光譜（霓虹燈）：放電管顏色、分光鏡亮線、連續／發射／吸收光譜對照、氫原子能階躍遷。
// 譜線波長取 NIST 原子光譜資料庫中可見光區的強譜線（空氣中波長）；相對強度為代表性數值，
// 實際比例會隨氣壓、放電電流與偵測器而改變。
(() => {
  const ID = 'spectra';
  const HC = 1239.84;                 // hc（eV·nm）：光子能量 E = hc/λ
  const NM_MIN = 380, NM_MAX = 750;   // 分光鏡刻度範圍
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const font = (size, weight = '') => `${weight} ${size}px ${FONT}`.trim();
  const UV_COLOR = '#8b80b0', IR_COLOR = '#9a6b6b';

  // 氫：E_n = −13.6/n² eV。巴耳末系（→ n=2）落在可見光區；萊曼系（→ n=1）紫外、帕申系（→ n=3）紅外。
  const energyH = n => -13.6 / (n * n);
  const hLine = (up, low, nmAir, I, label) => ({
    id: `H-${low}-${up}`, nm: nmAir ?? HC / (energyH(up) - energyH(low)), I, label, up, low,
    series: low === 1 ? 'lyman' : low === 2 ? 'balmer' : 'paschen'
  });
  const BALMER = [hLine(3, 2, 656.28, 1, 'Hα'), hLine(4, 2, 486.13, .36, 'Hβ'), hLine(5, 2, 434.05, .18, 'Hγ'),
    hLine(6, 2, 410.17, .13, 'Hδ'), hLine(7, 2, 397.01, .07, 'Hε')];
  const LYMAN = [2, 3, 4, 5].map(up => hLine(up, 1, null, 0, `Ly${'αβγδ'[up - 2]}`));
  const PASCHEN = [4, 5, 6].map(up => hLine(up, 3, null, 0, `Pa${'αβγ'[up - 4]}`));

  const list = (key, rows) => rows.map(([nm, I, note], index) => ({ id: `${key}-${index}`, nm, I, note }));
  const GASES = {
    H: { name: '氫', symbol: 'H', hue: '粉紫色', lines: BALMER,
      why: '紅色 Hα 最強，再加上藍綠 Hβ 與紫色 Hγ、Hδ', extra: '另有紫外（萊曼系）與紅外（帕申系）譜線，眼睛看不見' },
    He: { name: '氦', symbol: 'He', hue: '淡粉橘色', why: '黃色 587.6 nm 最強，配上紅色與藍紫色譜線',
      extra: '388.9 nm 已接近紫外，眼睛很難看到',
      lines: list('He', [[388.86, .35], [447.15, .4], [471.31, .08], [492.19, .1], [501.57, .3], [587.56, 1],
        [667.82, .3], [706.52, .25], [728.13, .1]]) },
    Ne: { name: '氖', symbol: 'Ne', hue: '橘紅色', why: '數十條譜線密集在 585–703 nm 的黃、橘、紅色區',
      extra: '綠色、黃綠色的譜線很弱，幾乎不影響整體顏色',
      lines: list('Ne', [[533.08, .05], [540.06, .09], [576.44, .06], [582.02, .06], [585.25, .9], [588.19, .45],
        [594.48, .5], [597.55, .25], [603.00, .2], [607.43, .4], [609.62, .45], [614.31, .7], [616.36, .25],
        [621.73, .3], [626.65, .45], [630.48, .3], [633.44, .6], [638.30, .65], [640.22, 1], [650.65, .75],
        [653.29, .35], [659.90, .4], [667.83, .45], [671.70, .4], [692.95, .5], [703.24, .7]]) },
    Na: { name: '鈉', symbol: 'Na', hue: '橘黃色', why: '幾乎全部光能集中在 589.0、589.6 nm 的黃色 D 雙線',
      extra: 'D 雙線只差 0.6 nm，要高解析度的光柵才分得開',
      lines: list('Na', [[498.28, .02, '4d → 3p'], [568.82, .04, '4d → 3p'], [588.995, 1, '3p → 3s（D₂）'],
        [589.592, .5, '3p → 3s（D₁）'], [615.42, .02, '5s → 3p']]) },
    Hg: { name: '汞', symbol: 'Hg', hue: '藍白色', why: '綠色 546.1 nm、藍紫 435.8 nm 與黃色雙線混合',
      extra: '汞燈另有很強的 253.7 nm 紫外線（日光燈管靠螢光粉把它轉成可見光）',
      lines: list('Hg', [[404.66, .35], [407.78, .08], [435.83, .8], [491.60, .03], [546.07, 1], [576.96, .35],
        [579.07, .4], [623.44, .03], [690.75, .02]]) }
  };

  // 人眼配色函數（CIE 1931，Wyman–Sloan–Shirley 2013 多高斯近似；與 sim.js 的 wavelengthRgb 同一組係數）。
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
  // 放電管顏色：Σ（譜線強度 × 配色函數）= XYZ → 線性 sRGB；超出色域就混一點白光，再把最亮的分量調到 1。
  function mixedTubeRgb(lines) {
    let X = 0, Y = 0, Z = 0;
    for (const line of lines) { const [x, y, z] = cmf(line.nm); X += line.I * x; Y += line.I * y; Z += line.I * z; }
    let rgb = [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .2040 * Y + 1.0570 * Z];
    const lowest = Math.min(...rgb);
    if (lowest < 0) rgb = rgb.map(v => v - lowest);
    const peak = Math.max(...rgb, 1e-9);
    return rgb.map(v => Math.round(255 * gamma(v / peak)));
  }
  const tubeRgb = Object.fromEntries(Object.entries(GASES).map(([key, gas]) => [key, mixedTubeRgb(gas.lines)]));

  let gasKey = 'H';
  let selectedId = BALMER[0].id;
  let hits = [];            // 每次重畫時記錄可點選的區域
  let apiRef = null;

  const gas = () => GASES[gasKey];
  const visibleLines = () => gas().lines.slice().sort((a, b) => a.nm - b.nm);
  const allSelectable = () => gasKey === 'H' ? [...BALMER, ...LYMAN, ...PASCHEN] : gas().lines;
  const selected = () => allSelectable().find(line => line.id === selectedId) || gas().lines[0];
  const strongest = () => gas().lines.reduce((best, line) => line.I > best.I ? line : best);
  const photonEV = nm => HC / nm;
  const nmLabel = nm => nm.toFixed(1);
  const bandName = nm => nm < 380 ? '紫外光' : nm > 750 ? '紅外光' : nm < 450 ? '紫光' : nm < 495 ? '藍光' : nm < 520 ? '藍綠光'
    : nm < 565 ? '綠光' : nm < 590 ? '黃光' : nm < 625 ? '橘光' : '紅光';
  const rgbCss = (rgb, alpha = 1) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;

  function selectLine(id) {
    selectedId = id;
    const index = visibleLines().findIndex(line => line.id === id);
    if (index >= 0 && apiRef) apiRef.$('spectra-line').value = String(index);
  }
  function setGas(key) {
    gasKey = key;
    const slider = apiRef.$('spectra-line');
    slider.max = String(gas().lines.length - 1);
    selectLine(strongest().id);
    document.querySelectorAll('#panel-spectra .spectra-gas').forEach(button => {
      const active = button.dataset.gas === key;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    apiRef.$('spectra-series-check').hidden = key !== 'H';
    apiRef.$('spectra-anim-check').hidden = key !== 'H';
  }

  // ---------- 繪圖小工具 ----------
  function panel(ctx, x, y, w, h, fill = '#ffffff') {
    ctx.save();
    ctx.fillStyle = fill; ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + .5, y + .5, w - 1, h - 1, 8); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function text(ctx, str, x, y, color, size = 13, align = 'left', weight = '', baseline = 'middle') {
    ctx.save(); ctx.fillStyle = color; ctx.font = font(size, weight); ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.fillText(str, x, y); ctx.restore();
  }
  const xOf = (nm, x0, x1) => x0 + (nm - NM_MIN) / (NM_MAX - NM_MIN) * (x1 - x0);

  function continuousGradient(ctx, api, x0, x1) {
    const gradient = ctx.createLinearGradient(x0, 0, x1, 0);
    for (let nm = NM_MIN; nm <= NM_MAX; nm += 5) gradient.addColorStop((nm - NM_MIN) / (NM_MAX - NM_MIN), api.wavelengthColor(nm));
    return gradient;
  }
  function lineLightness(I) { return 52 * (.18 + .82 * Math.pow(I, .6)); }

  // 發射譜線：深色背景上的亮線（每條線是狹縫的像）
  function drawEmissionLines(ctx, api, x0, x1, y, h, lines, options = {}) {
    const { width = 3, glow = 10, flashId = null, flash = 0 } = options;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y, x1 - x0, h); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (const line of lines) {
      if (line.nm < NM_MIN - 2 || line.nm > NM_MAX + 2) continue;
      const x = xOf(line.nm, x0, x1);
      const boost = line.id === flashId ? flash : 0;
      const I = Math.min(1, line.I + boost * .6);
      ctx.shadowColor = api.wavelengthColor(line.nm);
      ctx.shadowBlur = glow * (.4 + Math.sqrt(I));
      ctx.globalAlpha = .3 + .7 * Math.sqrt(I);   // 弱線也要看起來弱
      ctx.fillStyle = api.wavelengthColor(line.nm, lineLightness(I));
      ctx.fillRect(x - width / 2, y, width, h);
    }
    ctx.restore();
  }

  function drawStrip(ctx, api, kind, x0, x1, y, h, lines) {
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x0, y, x1 - x0, h, 3); ctx.clip();
    if (kind === 'emission') {
      ctx.fillStyle = '#04060b'; ctx.fillRect(x0, y, x1 - x0, h);
      drawEmissionLines(ctx, api, x0, x1, y, h, lines, { width: 2.5, glow: 6 });
    } else {
      ctx.fillStyle = continuousGradient(ctx, api, x0, x1); ctx.fillRect(x0, y, x1 - x0, h);
      if (kind === 'absorption') {
        for (const line of lines) {
          if (line.nm < NM_MIN || line.nm > NM_MAX) continue;
          ctx.fillStyle = `rgba(4,6,11,${.25 + .75 * Math.sqrt(line.I)})`;
          ctx.fillRect(xOf(line.nm, x0, x1) - 1.3, y, 2.6, h);
        }
      }
    }
    ctx.restore();
    ctx.save(); ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x0 + .5, y + .5, x1 - x0 - 1, h - 1, 3); ctx.stroke(); ctx.restore();
  }

  function drawScale(ctx, x0, x1, y, compact) {
    ctx.save();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    for (let nm = NM_MIN; nm <= NM_MAX; nm += 10) {
      const x = Math.round(xOf(nm, x0, x1)) + .5;
      const major = nm % 50 === 0;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + (major ? 8 : 4)); ctx.stroke();
      if (major && (!compact || nm % 100 === 0)) text(ctx, String(nm), x, y + 17, '#cbd5e1', 12, 'center');
    }
    if (compact) text(ctx, 'λ（nm）', x1, y + 31, '#cbd5e1', 11, 'right');
    else text(ctx, 'λ（nm）', x0 - 8, y + 17, '#cbd5e1', 12, 'right');
    ctx.restore();
  }

  function drawTube(ctx, api, x0, y0, x1, y1) {
    const rgb = tubeRgb[gasKey];
    const cy = (y0 + y1) / 2, tubeH = Math.min(36, (y1 - y0) * .42);
    const left = x0 + 26, right = x1 - 26;
    const flicker = 1 + .03 * Math.sin(api.time * 23) * Math.sin(api.time * 7.3);
    // 電極與電線
    ctx.save();
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left - 14, cy); ctx.lineTo(left - 20, cy); ctx.lineTo(left - 20, y1 - 6); ctx.lineTo(right + 20, y1 - 6);
    ctx.lineTo(right + 20, cy); ctx.lineTo(right + 14, cy); ctx.stroke();
    ctx.fillStyle = '#0b1220'; ctx.fillRect((left + right) / 2 - 46, y1 - 16, 92, 20);
    ctx.strokeStyle = '#64748b'; ctx.strokeRect((left + right) / 2 - 46 + .5, y1 - 15.5, 91, 19);
    text(ctx, '高壓電源', (left + right) / 2, y1 - 6, '#cbd5e1', 12, 'center');
    // 光暈
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient((left + right) / 2, cy, 4, (left + right) / 2, cy, (right - left) * .62);
    halo.addColorStop(0, rgbCss(rgb, .38 * flicker)); halo.addColorStop(1, rgbCss(rgb, 0));
    ctx.fillStyle = halo; ctx.fillRect(x0, y0, x1 - x0, y1 - y0 - 18);
    // 管內發光氣體：中心偏白、邊緣是飽和的管色
    const body = ctx.createLinearGradient(0, cy - tubeH / 2, 0, cy + tubeH / 2);
    const core = rgb.map(v => Math.round(v + (255 - v) * .45));
    body.addColorStop(0, rgbCss(rgb, .55)); body.addColorStop(.5, rgbCss(core, .95 * flicker)); body.addColorStop(1, rgbCss(rgb, .55));
    ctx.shadowColor = rgbCss(rgb, 1); ctx.shadowBlur = 24;
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.roundRect(left, cy - tubeH / 2, right - left, tubeH, tubeH / 2); ctx.fill();
    ctx.restore();
    // 玻璃管壁與電極
    ctx.save();
    ctx.strokeStyle = 'rgba(226,232,240,.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(left - 4, cy - tubeH / 2 - 4, right - left + 8, tubeH + 8, tubeH / 2 + 4); ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(left - 16, cy - 5, 18, 10); ctx.fillRect(right - 2, cy - 5, 18, 10);
    ctx.restore();
    text(ctx, `${gas().name}（${gas().symbol}）放電管`, (left + right) / 2, y0 + 10, '#f8fafc', 14, 'center', 'bold');
    return { cx: right + 16, cy };
  }

  // ---------- 氫原子能階圖 ----------
  function drawHydrogenLevels(ctx, api, x, y, w, h, showSeries, animate) {
    panel(ctx, x, y, w, h);
    text(ctx, '氫原子能階  Eₙ = −13.6 / n²（eV）', x + 12, y + 16, '#1f2933', 13, 'left', 'bold');
    const left = x + 70, right = x + w - 70;
    const topY = y + 42, n2Y = y + h - 96, n1Y = y + h - 22;   // n=1 與 n=2 之間留空間給名稱與紫外光子
    const yOf = n => n === 1 ? n1Y : n === Infinity ? topY : n2Y + (energyH(n) - energyH(2)) / (0 - energyH(2)) * (topY - n2Y);
    // 斷軸記號（n=1 與 n=2 間距很大，畫圖時壓縮）
    ctx.save();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    const breakY = (n1Y + n2Y) / 2;
    ctx.beginPath(); ctx.moveTo(left - 46, n2Y + 4); ctx.lineTo(left - 46, breakY - 4); ctx.moveTo(left - 46, breakY + 4); ctx.lineTo(left - 46, n1Y);
    ctx.moveTo(left - 52, breakY - 1); ctx.lineTo(left - 40, breakY - 7); ctx.moveTo(left - 52, breakY + 7); ctx.lineTo(left - 40, breakY + 1);
    ctx.moveTo(left - 46, topY); ctx.lineTo(left - 46, n2Y); ctx.stroke();
    ctx.restore();
    if (w > 520) text(ctx, '（n=1 與 n=2 的間距已壓縮）', x + w - 10, breakY, '#64748b', 11, 'right');
    const levels = [1, 2, 3, 4, 5, 6, Infinity];
    for (const n of levels) {
      const ly = yOf(n);
      ctx.save(); ctx.strokeStyle = n === Infinity ? '#94a3b8' : '#334155'; ctx.lineWidth = n === Infinity ? 1 : 1.6;
      if (n === Infinity) ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(left, ly); ctx.lineTo(right, ly); ctx.stroke(); ctx.restore();
      if (n <= 4 || n === Infinity) {
        text(ctx, n === Infinity ? 'n=∞' : `n=${n}`, left - 8, ly, '#334155', 12, 'right');
        text(ctx, n === Infinity ? '0 eV' : `${energyH(n).toFixed(2)} eV`, right + 6, ly, '#475569', 12);
      } else if (n === 5) text(ctx, 'n=5,6…', left - 8, ly - 3, '#64748b', 11, 'right');
    }
    // 躍遷箭頭
    const transitions = [...BALMER.slice(0, 4), ...(showSeries ? [...LYMAN, ...PASCHEN] : [])];
    const balmerX0 = left + (right - left) * (showSeries ? .42 : .2), balmerX1 = left + (right - left) * (showSeries ? .72 : .8);
    const place = line => {
      if (line.series === 'balmer') return balmerX0 + (line.up - 3) / 3 * (balmerX1 - balmerX0);
      if (line.series === 'lyman') return left + (right - left) * (.05 + (line.up - 2) * .075);
      return left + (right - left) * (.8 + (line.up - 4) * .075);
    };
    const colorOf = line => line.series === 'balmer' ? api.wavelengthColor(line.nm, 44) : line.series === 'lyman' ? UV_COLOR : IR_COLOR;
    const sel = selected();
    for (const line of transitions) {
      const ax = place(line), ya = yOf(line.up), yb = yOf(line.low);
      const isSel = line.id === sel.id;
      api.drawArrow(ctx, ax, ya, ax, yb - 2, colorOf(line), isSel ? 1.5 : 1);
      if (isSel) { ctx.save(); ctx.strokeStyle = colorOf(line); ctx.globalAlpha = .25; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(ax, ya); ctx.lineTo(ax, yb); ctx.stroke(); ctx.restore(); }
      hits.push({ x0: ax - 9, x1: ax + 9, y0: Math.min(ya, yb) - 4, y1: Math.max(ya, yb) + 4, id: line.id });
    }
    // 系列名稱
    const midB = (balmerX0 + balmerX1) / 2;
    text(ctx, '巴耳末系 → n=2（可見光）', midB, yOf(2) + 13, '#334155', 12, 'center', 'bold');
    if (showSeries) {
      text(ctx, w > 520 ? '萊曼系 → n=1（紫外，看不見）' : '萊曼系（紫外）', place(LYMAN[0]) - 6, yOf(1) + 10, UV_COLOR, 11, 'left', 'bold');
      text(ctx, '帕申系 → n=3', place(PASCHEN[1]), yOf(3) + 13, IR_COLOR, 12, 'center', 'bold');
      text(ctx, '（紅外，看不見）', place(PASCHEN[1]), yOf(3) + 27, IR_COLOR, 11, 'center');
    }
    // 電子躍遷動畫：碰撞激發到高能階 → 掉回 n=2 放出可見光子 →（再掉回 n=1 放出紫外光子）
    let flash = null;
    if (animate) {
      const order = [BALMER[0], BALMER[1], BALMER[0], BALMER[2], BALMER[0], BALMER[3], BALMER[1]];
      const period = 2.6;
      const cycle = Math.floor(api.time / period), p = api.time / period - cycle;
      const line = order[((cycle % order.length) + order.length) % order.length];
      const ax = place(line);
      let ey, eColor = api.css('--blue');
      if (p < .22) {
        const k = p / .22; ey = yOf(1) + (yOf(line.up) - yOf(1)) * k;
        ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(ax - 16, yOf(1)); ctx.lineTo(ax - 16, ey); ctx.stroke(); ctx.restore();
        api.drawSceneLabel(ctx, ax - 22, Math.max(topY + 10, ey - 14), '碰撞激發', 'right');
        eColor = '#64748b';
      } else if (p < .4) ey = yOf(line.up);
      else if (p < .55) ey = yOf(line.up) + (yOf(2) - yOf(line.up)) * (p - .4) / .15;
      else if (p < .78) ey = yOf(2);
      else if (p < .9) ey = yOf(2) + (yOf(1) - yOf(2)) * (p - .78) / .12;
      else ey = yOf(1);
      const ex = p < .22 ? ax - 16 : ax;
      ctx.save(); ctx.fillStyle = eColor; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(ex, ey, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
      text(ctx, 'e⁻', ex + 9, ey - 8, eColor, 11);
      // 放出的光子（波包）向右飛
      const photon = (start, color, nm, label) => {
        if (p < start || p > start + .45) return;
        const k = (p - start) / .45;
        const px = ax + 14 + k * Math.min(170, right - ax), py = start < .7 ? (yOf(2) + yOf(line.up)) / 2 - 10 : (yOf(1) + yOf(2)) / 2 + 4;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.2; ctx.globalAlpha = 1 - k * .6; ctx.beginPath();
        const wl = Math.max(5, nm / 45);
        for (let s = 0; s <= 36; s += 1) { const yy = py + 6 * Math.sin(s / wl * Math.PI * 2) * Math.sin(Math.PI * s / 36); if (!s) ctx.moveTo(px + s, yy); else ctx.lineTo(px + s, yy); }
        ctx.stroke(); ctx.restore();
        if (label) text(ctx, label, px + 18, start < .7 ? py - 14 : py + 18, color, 13, 'center');
      };
      photon(.47, api.wavelengthColor(line.nm, 44), line.nm, `${nmLabel(line.nm)} nm`);
      photon(.82, UV_COLOR, 121.6, '121.6 nm 紫外');
      if (p >= .47 && p < .75) flash = { id: line.id, amount: 1 - (p - .47) / .28 };
    }
    return flash;
  }

  // ---------- 其他氣體：譜線表 ----------
  function drawLineTable(ctx, api, x, y, w, h) {
    panel(ctx, x, y, w, h);
    const lines = gas().lines;
    const rowH = 21, maxRows = Math.max(3, Math.floor((h - 62) / rowH));
    let shown = lines;
    if (lines.length > maxRows) shown = lines.slice().sort((a, b) => b.I - a.I).slice(0, maxRows).sort((a, b) => a.nm - b.nm);
    text(ctx, `${gas().name}的可見光譜線（點一列可選取）`, x + 12, y + 16, '#1f2933', 13, 'left', 'bold');
    if (shown.length < lines.length) text(ctx, `只列最強 ${shown.length} 條（共 ${lines.length} 條）`, x + w - 12, y + 16, '#64748b', 11, 'right');
    const cols = [x + 14, x + 52, x + w * .36, x + w * .72];
    const headY = y + 38;
    text(ctx, '顏色', cols[0], headY, '#475569', 12);
    text(ctx, '波長 λ（nm）', cols[1], headY, '#475569', 12);
    text(ctx, '相對強度', cols[2], headY, '#475569', 12);
    text(ctx, 'E = 1240/λ（eV）', cols[3], headY, '#475569', 12);
    ctx.save(); ctx.strokeStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(x + 8, headY + 10); ctx.lineTo(x + w - 8, headY + 10); ctx.stroke(); ctx.restore();
    const sel = selected();
    shown.forEach((line, index) => {
      const ry = headY + 22 + index * rowH;
      if (line.id === sel.id) { ctx.save(); ctx.fillStyle = '#e0f2fe'; ctx.fillRect(x + 6, ry - rowH / 2, w - 12, rowH); ctx.restore(); }
      ctx.save(); ctx.fillStyle = api.wavelengthColor(line.nm); ctx.fillRect(cols[0], ry - 6, 26, 12);
      ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(cols[0] + .5, ry - 5.5, 25, 11); ctx.restore();
      text(ctx, line.nm.toFixed(line.nm % 1 && gasKey === 'Na' ? 2 : 1), cols[1], ry, '#1f2933', 13);
      const barW = (cols[3] - cols[2] - 24) * line.I;
      ctx.save(); ctx.fillStyle = '#cbd5e1'; ctx.fillRect(cols[2], ry - 4, cols[3] - cols[2] - 24, 8);
      ctx.fillStyle = api.wavelengthColor(line.nm, 44); ctx.fillRect(cols[2], ry - 4, Math.max(2, barW), 8); ctx.restore();
      text(ctx, photonEV(line.nm).toFixed(2), cols[3], ry, '#1f2933', 13);
      hits.push({ x0: x, x1: x + w, y0: ry - rowH / 2, y1: ry + rowH / 2, id: line.id });
    });
  }

  // ---------- 選取譜線的資訊卡 ----------
  function drawInfo(ctx, api, x, y, w, h) {
    panel(ctx, x, y, w, h, '#f8fafc');
    const line = selected();
    const invisible = line.nm < 380 || line.nm > 750;
    const color = line.series === 'lyman' ? UV_COLOR : line.series === 'paschen' ? IR_COLOR : api.wavelengthColor(line.nm, 44);
    text(ctx, '選取的譜線', x + 12, y + 16, '#1f2933', 13, 'left', 'bold');
    ctx.save(); ctx.fillStyle = invisible ? '#e2e8f0' : api.wavelengthColor(line.nm); ctx.fillRect(x + 12, y + 32, 34, 22);
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(x + 12.5, y + 32.5, 33, 21); ctx.restore();
    if (invisible) text(ctx, '看不見', x + 29, y + 43, '#475569', 10, 'center');
    const name = line.label ? `${line.label}  ` : '';
    text(ctx, `${name}λ = ${line.nm < 1000 ? line.nm.toFixed(1) : Math.round(line.nm)} nm（${bandName(line.nm)}）`, x + 56, y + 43, color, 15, 'left', 'bold');
    const E = photonEV(line.nm);
    let ty = y + 74;
    const row = (str, c = '#1f2933', size = 13) => {
      ctx.save(); ctx.font = font(size);
      while (size > 10 && ctx.measureText(str).width > w - 28) { size -= .5; ctx.font = font(size); }
      ctx.restore();
      text(ctx, str, x + 14, ty, c, size); ty += 21;
    };
    row(`光子能量 E = hc/λ = 1240 / ${line.nm < 1000 ? line.nm.toFixed(1) : Math.round(line.nm)} = ${E.toFixed(2)} eV`);
    row(`= ${(E * 1.602).toFixed(2)}×10⁻¹⁹ J；頻率 f = c/λ = ${(2997.92458 / line.nm).toFixed(2)}×10¹⁴ Hz`, '#475569');
    if (line.up) {
      row(`躍遷 n=${line.up} → n=${line.low}：E${sub(line.up)} − E${sub(line.low)} = ${energyH(line.up).toFixed(2)} − (${energyH(line.low).toFixed(2)}) = ${(energyH(line.up) - energyH(line.low)).toFixed(2)} eV`);
      row('能階差剛好等於光子能量：ΔE = hf', '#475569');
    } else {
      row(`原子由高能階躍遷到低能階：ΔE = E高 − E低 = ${E.toFixed(2)} eV`);
      if (line.note) row(`躍遷：${line.note}`, '#475569');
      row('每條亮線對應一對能階：位置是元素的「指紋」', '#475569');
    }
    // 放大鏡：λ ± 6 nm 的細節（例如鈉 D 雙線、汞黃雙線）
    const zy = ty + 4, zh = Math.min(44, y + h - zy - 24);
    if (zh > 12 && !invisible) {
      const zx0 = x + 14, zx1 = x + w - 14;
      const lo = line.nm - 6, hi = line.nm + 6;
      ctx.save(); ctx.fillStyle = '#04060b'; ctx.beginPath(); ctx.roundRect(zx0, zy, zx1 - zx0, zh, 3); ctx.fill(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      for (const other of gas().lines) {
        if (other.nm < lo || other.nm > hi) continue;
        const lx = zx0 + (other.nm - lo) / (hi - lo) * (zx1 - zx0);
        ctx.shadowColor = api.wavelengthColor(other.nm); ctx.shadowBlur = 8;
        ctx.fillStyle = api.wavelengthColor(other.nm, lineLightness(other.I)); ctx.fillRect(lx - 2, zy, 4, zh);
      }
      ctx.restore();
      text(ctx, `放大 ${lo.toFixed(0)}–${hi.toFixed(0)} nm`, zx0, zy + zh + 11, '#64748b', 11);
      const close = gas().lines.filter(o => o.id !== line.id && Math.abs(o.nm - line.nm) < 3);
      if (close.length) text(ctx, `鄰近譜線 ${close.map(o => o.nm.toFixed(1)).join('、')} nm`, zx1, zy + zh + 11, '#64748b', 11, 'right');
    } else if (invisible) {
      text(ctx, line.series === 'lyman' ? '紫外光：波長太短，分光鏡刻度（380–750 nm）以外' : '紅外光：波長太長，分光鏡刻度（380–750 nm）以外',
        x + 14, zy + 10, color, 12);
    }
  }
  const sub = n => String(n).replace(/\d/g, d => '₀₁₂₃₄₅₆₇₈₉'[d]);

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>氣體放電光譜（霓虹燈）</h2><p class="module-copy">稀薄氣體通電後發光，經光柵分光只出現幾條特定波長的亮線。每條亮線是原子由高能階躍遷到低能階放出的光子，<span data-latex="E=hf=\dfrac{hc}{\lambda}"></span>；各元素的亮線位置不同，像指紋一樣。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>電子 e⁻</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="spectra-b-lines">主要譜線</div>
  <div class="badge" id="spectra-b-energy">光子能量</div>
  <div class="badge" id="spectra-b-color">顏色成因</div>
  <div class="badge" id="spectra-b-level">能階</div>
</div>
<div class="presets" role="group" aria-label="選擇放電管氣體" style="margin:0 0 12px">
  <button type="button" class="preset spectra-gas active" data-gas="H" aria-pressed="true">氫 H</button>
  <button type="button" class="preset spectra-gas" data-gas="He" aria-pressed="false">氦 He</button>
  <button type="button" class="preset spectra-gas" data-gas="Ne" aria-pressed="false">氖 Ne（霓虹燈）</button>
  <button type="button" class="preset spectra-gas" data-gas="Na" aria-pressed="false">鈉 Na（路燈）</button>
  <button type="button" class="preset spectra-gas" data-gas="Hg" aria-pressed="false">汞 Hg</button>
</div>
<div class="plot-wrap"><canvas id="spectra-canvas" role="img" aria-label="放電管發光、分光鏡看到的亮線光譜、連續／發射／吸收光譜比較，以及氫原子能階躍遷圖。點譜線可看光子能量。"></canvas></div>
<div class="controls">
  <div class="control"><label for="spectra-line">選取譜線：<span id="spectra-line-out">656.3 nm</span></label>
    <input id="spectra-line" type="range" min="0" max="4" step="1" value="4"></div>
  <div class="control"><label for="spectra-speed">播放速度：<span id="spectra-speed-out">1.00x</span></label>
    <input id="spectra-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="checks">
  <label class="check" id="spectra-series-check"><input type="checkbox" id="spectra-series">顯示萊曼系（紫外）與帕申系（紅外）</label>
  <label class="check" id="spectra-anim-check"><input type="checkbox" id="spectra-anim" checked>電子躍遷動畫</label>
  <label class="check"><input type="checkbox" id="spectra-compare" checked>顯示三種光譜比較</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看氫：放電管是粉紫色，但分光後只有紅、藍綠、紫幾條線。點紅色 Hα，對照能階圖：n=3 掉到 n=2 放出 1.89 eV 的光子，算出 λ = 1240/1.89 ≈ 656 nm。再切換氖、鈉、汞，讓學生說出「顏色不同是因為亮線組合不同」。</p>
  <p><strong>強調：</strong>線狀光譜代表原子能量是量子化的（只能取特定能階）。吸收線與發射線在同一波長，但要氣體原子處在該躍遷的下能階才吸收得到（例如鈉蒸氣的 D 線、恆星大氣中的氫）。放電管顏色是由各譜線強度依人眼配色函數混合算出的近似色，螢幕無法完全重現光譜色。</p>
</section>
<style>#spectra-canvas{height:min(74vh,640px);min-height:560px}
@media (max-width:760px){#spectra-canvas{height:960px;min-height:920px}}</style>`,

    init(api) {
      apiRef = api;
      document.querySelectorAll('#panel-spectra .spectra-gas').forEach(button => {
        button.addEventListener('click', () => { setGas(button.dataset.gas); api.redraw(); });
      });
      // 用捕獲階段（第三個參數 true）：sim.js 對每個 input 都先註冊了「重畫」監聽器，
      // 若這裡較晚執行，重畫會先用舊的 selectedId 把滑桿值寫回去，滑桿就會彈回原位。
      api.$('spectra-line').addEventListener('input', () => {
        const line = visibleLines()[api.number('spectra-line')];
        if (line) selectedId = line.id;
      }, true);
      api.$('spectra-canvas').addEventListener('pointerdown', event => {
        const rect = event.currentTarget.getBoundingClientRect();
        const px = event.clientX - rect.left, py = event.clientY - rect.top;
        let best = null, bestDist = Infinity;
        for (const hit of hits) {
          if (px < hit.x0 || px > hit.x1 || py < hit.y0 || py > hit.y1) continue;
          const dist = Math.abs(px - (hit.cx ?? (hit.x0 + hit.x1) / 2));
          if (dist < bestDist) { best = hit; bestDist = dist; }
        }
        if (best) { selectLine(best.id); api.redraw(); }
      });
      setGas('H');
    },

    playback(api) { return api.number('spectra-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('spectra-canvas'));
      api.clearCanvas(ctx, w, h);
      hits = [];
      const compact = w < 680;
      const showCompare = api.$('spectra-compare').checked;
      const showSeries = gasKey === 'H' && api.$('spectra-series').checked;
      const animate = gasKey === 'H' && api.$('spectra-anim').checked;
      const lines = gas().lines;

      // ---- 版面 ----
      const pad = 14;
      let darkH, tubeBox, specX0, specX1, specY, specH, rows, lowerY;
      if (!compact) {
        darkH = Math.round(h * (showCompare ? .5 : .34));
        const tubeW = Math.min(330, w * .27);
        tubeBox = [pad, 12, pad + tubeW, showCompare ? Math.min(150, darkH * .52) : darkH - 14];
        specX0 = tubeBox[2] + 70; specX1 = w - 24;
        specY = 40; specH = Math.min(78, (showCompare ? darkH * .5 : darkH - 34) - specY - 18);
        rows = showCompare ? { y: tubeBox[3] + 18, labelX: specX0 - 14, labelAlign: 'right' } : null;
        lowerY = darkH + 12;
      } else {
        darkH = showCompare ? 416 : 262;
        tubeBox = [pad, 10, w - pad, 118];
        specX0 = pad + 4; specX1 = w - pad - 4;
        specY = 158; specH = 60;
        rows = showCompare ? { y: specY + specH + 34, labelX: specX0, labelAlign: 'left' } : null;
        lowerY = darkH + 10;
      }
      ctx.save(); ctx.fillStyle = '#0b1220'; ctx.beginPath(); ctx.roundRect(0, 0, w, darkH, 10); ctx.fill(); ctx.restore();

      // ---- 放電管 → 狹縫與光柵 ----
      const tubeOut = drawTube(ctx, api, ...tubeBox);
      if (!compact) {
        const gx = specX0 - 36, gy = specY + specH / 2;
        ctx.save(); ctx.strokeStyle = rgbCss(tubeRgb[gasKey], .7); ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(tubeOut.cx + 6, tubeOut.cy); ctx.lineTo(gx - 4, gy); ctx.stroke(); ctx.restore();
        ctx.save(); ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(gx - 2, gy - 22, 4, 16); ctx.fillRect(gx - 2, gy + 6, 4, 16);   // 狹縫
        ctx.strokeStyle = '#94a3b8';
        for (let k = -18; k <= 18; k += 4) { ctx.beginPath(); ctx.moveTo(gx + 14, gy + k); ctx.lineTo(gx + 20, gy + k); ctx.stroke(); } // 光柵
        ctx.restore();
        text(ctx, '狹縫', gx, gy + 32, '#94a3b8', 11, 'center');
        text(ctx, '光柵', gx + 18, gy - 30, '#94a3b8', 11, 'center');
      }

      // ---- 分光鏡視野 ----
      text(ctx, compact ? '分光鏡看到的亮線（點亮線可選取）' : '分光鏡（繞射光柵）看到的亮線：位置 = 波長（點亮線可選取）', specX0, specY - 14, '#e2e8f0', 13, 'left', 'bold');
      ctx.save(); ctx.fillStyle = '#04060b'; ctx.beginPath(); ctx.roundRect(specX0, specY, specX1 - specX0, specH, 4); ctx.fill(); ctx.restore();
      // 先畫能階圖拿到閃光資訊（能階圖在下方，與這裡互不重疊）
      let lowerFlash = null;
      const lowerH = h - lowerY - 8;
      if (!compact) {
        const leftW = Math.round(w * .56);
        if (gasKey === 'H') lowerFlash = drawHydrogenLevels(ctx, api, 0, lowerY, leftW, lowerH, showSeries, animate);
        else drawLineTable(ctx, api, 0, lowerY, leftW, lowerH);
        drawInfo(ctx, api, leftW + 12, lowerY, w - leftW - 12, lowerH);
      } else {
        const infoH = 236;
        const topH = lowerH - infoH - 10;
        if (gasKey === 'H') lowerFlash = drawHydrogenLevels(ctx, api, 0, lowerY, w, topH, showSeries, animate);
        else drawLineTable(ctx, api, 0, lowerY, w, topH);
        drawInfo(ctx, api, 0, lowerY + topH + 10, w, infoH);
      }
      const band = 17;   // 亮線上方留一條放波長標籤
      drawEmissionLines(ctx, api, specX0, specX1, specY + band, specH - band, lines, {
        width: compact ? 2.5 : 3.5, glow: 14, flashId: lowerFlash?.id, flash: lowerFlash?.amount || 0
      });
      // 亮線波長標籤（選取的與強線優先、避免重疊）
      const sel = selected();
      const placed = [];
      const minLabelI = lines.length <= 6 ? .1 : .4;
      for (const line of lines.slice().sort((a, b) => (b.id === sel.id) - (a.id === sel.id) || b.I - a.I)) {
        const lx = xOf(line.nm, specX0, specX1);
        hits.push({ x0: lx - 7, x1: lx + 7, y0: specY - 4, y1: specY + specH + 4, id: line.id, cx: lx });
        if (line.I < minLabelI && line.id !== sel.id) continue;
        if (placed.some(px => Math.abs(px - lx) < (compact ? 32 : 38))) continue;
        placed.push(lx);
        text(ctx, nmLabel(line.nm), lx, specY + 9, line.id === sel.id ? '#ffffff' : '#94a3b8', 11, 'center', line.id === sel.id ? 'bold' : '');
      }
      drawScale(ctx, specX0, specX1, specY + specH + 1, compact);
      // 選取標記：白框框住選取的亮線
      if (sel.nm >= NM_MIN && sel.nm <= NM_MAX) {
        const sx = xOf(sel.nm, specX0, specX1);
        ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(sx - 6, specY + band - 2, 12, specH - band + 4, 3); ctx.stroke(); ctx.restore();
      }

      // ---- 連續／發射／吸收 ----
      if (rows) {
        const rowGap = compact ? 52 : Math.max(30, (darkH - rows.y - 12) / 3);
        const stripH = compact ? 24 : Math.min(26, rowGap - 10);
        const items = [['連續光譜', '熾熱固體（白熾燈）', 'continuous'], ['發射光譜', `熱的稀薄${gas().name}氣`, 'emission'],
          ['吸收光譜', `白光穿過較冷的${gas().name}氣`, 'absorption']];
        items.forEach(([title, sub2, kind], index) => {
          const ry = rows.y + index * rowGap;
          const stripY = compact ? ry + 16 : ry;
          if (compact) {
            text(ctx, title, rows.labelX, ry + 6, '#f8fafc', 13, 'left', 'bold');
            text(ctx, sub2, rows.labelX + 64, ry + 6, '#94a3b8', 11);
          } else {
            text(ctx, title, rows.labelX, stripY + stripH / 2 - 7, '#f8fafc', 13, 'right', 'bold');
            text(ctx, sub2, rows.labelX, stripY + stripH / 2 + 9, '#94a3b8', 11, 'right');
          }
          drawStrip(ctx, api, kind, specX0, specX1, stripY, stripH, lines);
        });
      }

      // ---- 徽章 ----
      const strong = strongest();
      const vis = visibleLines().filter(line => line.I >= (gasKey === 'Ne' ? .6 : .1));
      const E = photonEV(sel.nm);
      const swatch = `<i style="display:inline-block;width:14px;height:14px;border-radius:3px;vertical-align:-2px;margin-right:6px;border:1px solid #64748b;background:${rgbCss(tubeRgb[gasKey])}"></i>`;
      api.$('spectra-b-lines').innerHTML = `${gas().name}：${vis.slice(0, 5).map(line => nmLabel(line.nm)).join('、')}${vis.length > 5 ? '…' : ''} nm<small>最強 ${nmLabel(strong.nm)} nm（${bandName(strong.nm)}）；${gas().extra}</small>`;
      api.$('spectra-b-energy').innerHTML = `E = hc/λ = ${E.toFixed(2)} eV<small>選取 ${sel.nm < 1000 ? sel.nm.toFixed(1) : Math.round(sel.nm)} nm；hc ≈ 1240 eV·nm，波長越短能量越大</small>`;
      api.$('spectra-b-color').innerHTML = `${swatch}放電管呈${gas().hue}<small>${gas().why}（依人眼配色函數混色，近似）</small>`;
      api.$('spectra-b-level').innerHTML = sel.up
        ? `n = ${sel.up} → ${sel.low}：ΔE = ${(energyH(sel.up) - energyH(sel.low)).toFixed(2)} eV<small>${sel.series === 'balmer' ? '落到 n=2：巴耳末系，可見光' : sel.series === 'lyman' ? '落到 n=1：萊曼系，紫外光' : '落到 n=3：帕申系，紅外光'}</small>`
        : `ΔE = E高 − E低 = ${E.toFixed(2)} eV<small>${sel.note ? `${sel.note}；` : ''}亮線只出現在特定波長 → 能階不連續</small>`;
      const idx = visibleLines().findIndex(line => line.id === sel.id);
      if (idx >= 0) api.$('spectra-line').value = String(idx);
      api.setText('spectra-line-out', `${sel.nm < 1000 ? sel.nm.toFixed(1) : Math.round(sel.nm)} nm`);
      api.setText('spectra-speed-out', `${api.number('spectra-speed').toFixed(2)}x`);
    }
  };
})();
