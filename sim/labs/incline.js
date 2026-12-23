// 斜面與摩擦力。
// 木塊靜置於斜角 θ 的斜面上，可另加一個沿斜面的外力 F（向上為正）。g = 9.8 m/s²。
//   正向力 N = mg cosθ（F 平行斜面，不改變 N）。
//   沿斜面向下的「其他力合力」D = mg sinθ − F。
//   從靜止開始：若 |D| ≤ μs N，靜摩擦力剛好抵消 D（f = |D|，方向與 D 相反），木塊保持靜止；
//   否則開始滑動，動摩擦力 f = μk N，方向與運動方向相反：a = (D − μk N·sgn D)/m（沿斜面向下為正）。
//   F = 0 時化簡為 a = g(sinθ − μk cosθ)，與質量無關。剛好要滑的條件 tanθ = μs。
// 因為參數固定且從靜止出發，一旦滑動就一路等加速度，位置 s = ½at²。
(() => {
  const ID = 'incline';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', Wc: '#e11d48', N: '#0d9488', f: '#ea580c', F: '#334155', a: '#7c3aed', v: '#15803d', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', block: '#64748b', slope: '#cbd5e1' };
  const G = 9.8;
  const LM = 4;        // 斜面長（m），只用來決定動畫中木塊走多遠
  const HOLD = 1.2;

  let state = { key: '', tStart: 0 };
  let lastApiTime = 0;

  function readParams(api) {
    const P = { th: api.number('incline-angle'), m: api.number('incline-mass'), us: api.number('incline-us'), uk: api.number('incline-uk'), F: api.number('incline-force') };
    const t = P.th * Math.PI / 180;
    P.rad = t;
    P.W = P.m * G;
    P.Wpar = P.W * Math.sin(t);      // mg sinθ（沿斜面向下）
    P.Wperp = P.W * Math.cos(t);     // mg cosθ（垂直斜面）
    P.N = P.Wperp;
    P.D = P.Wpar - P.F;              // 沿斜面向下的合力（不含摩擦）
    P.fsMax = P.us * P.N;
    P.static = Math.abs(P.D) <= P.fsMax + 1e-9 * P.W;
    if (P.static) { P.fDown = -P.D; P.a = 0; P.dir = 0; }
    else { P.dir = Math.sign(P.D); P.fDown = -P.dir * P.uk * P.N; P.a = (P.D + P.fDown) / P.m; }
    P.f = Math.abs(P.fDown);
    // 動畫：木塊中心在斜面上 12%～88% 之間移動
    P.travel = 0.76 * LM;
    P.tEnd = P.static ? 3 : Math.sqrt(2 * P.travel / Math.abs(P.a));
    P.vEnd = P.a * P.tEnd;
    P.key = [P.th, P.m, P.us, P.uk, P.F].join('|');
    return P;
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
  function sgn(v, d = 2) { return `${v < -1e-9 ? '−' : ''}${Math.abs(v).toFixed(d)}`; }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  // 向量：從 o 出發，方向 u（單位向量），長度 len（px，可為負）
  function vec(api, ctx, o, u, len, color, label, opts = {}) {
    if (Math.abs(len) < 4) return;
    const e = { x: o.x + u.x * len, y: o.y + u.y * len };
    if (opts.dash) {
      api.strokeSegment(ctx, o, e, color, 2, [6, 4], 0.9);
      const ang = Math.atan2(e.y - o.y, e.x - o.x);
      ctx.fillStyle = color; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x - 10 * Math.cos(ang - 0.42), e.y - 10 * Math.sin(ang - 0.42));
      ctx.lineTo(e.x - 10 * Math.cos(ang + 0.42), e.y - 10 * Math.sin(ang + 0.42));
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } else api.drawArrow(ctx, o.x, o.y, e.x, e.y, color, opts.width || 1.3);
    if (label) {
      const n = Math.sign(len);
      let lx = e.x + u.x * n * 10 + (opts.lx || 0), ly = e.y + u.y * n * 10 + (opts.ly || 0);
      if (opts.tail) {   // 標籤放在箭尾後方，平行的箭頭不會互相蓋住標籤
        lx = o.x - u.x * n * 8; ly = o.y - u.y * n * 8;
        opts.align = u.x * n > 0 ? 'right' : 'left';
      }
      ctx.font = `bold 13px ${FONT}`;
      const tw = ctx.measureText(label).width;
      const align = opts.align || (u.x * n > 0.3 ? 'left' : u.x * n < -0.3 ? 'right' : 'center');
      const left = align === 'left' ? lx : align === 'right' ? lx - tw : lx - tw / 2;
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(left - 3, ly - 9, tw + 6, 18);
      text(ctx, label, lx, ly, color, 13, align, 'middle', 'bold ');
    }
  }
  function arcMark(ctx, c, r, a0, a1, label, lx, ly) {
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke();
    if (label) text(ctx, label, lx, ly, C.axis, 13, 'center', 'middle', 'bold ');
  }

  // ---------- 場景：斜面與自由體圖 ----------
  function drawScene(api, ctx, P, t, r, compact) {
    const showMotion = api.$('incline-motion').checked;
    const th = P.rad;
    const d = { x: Math.cos(th), y: Math.sin(th) };      // 沿斜面向下（螢幕座標，y 向下）
    const n = { x: Math.sin(th), y: -Math.cos(th) };     // 斜面的外法線
    const ground = r.y + r.h - (compact ? 16 : 24);
    const mL = compact ? 10 : 18;
    const topRoom = compact ? 104 : 120;
    const L = Math.min((r.w - 2 * mL) / Math.max(0.2, d.x), (ground - r.y - topRoom) / Math.max(1e-6, d.y));
    const B = { x: r.x + r.w - mL - Math.max(0, (r.w - 2 * mL - L * d.x) / 2), y: ground };   // 斜面底端（角 θ 所在）
    const T = { x: B.x - L * d.x, y: B.y - L * d.y };                                        // 斜面頂端
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(B.x, B.y); ctx.lineTo(T.x, B.y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(r.x + 4, ground, r.w - 8, 5);
    if (P.th > 0.5) {
      arcMark(ctx, B, 40, Math.PI, Math.PI + th, '', 0, 0);
      text(ctx, 'θ', B.x - 54 * Math.cos(th / 2), B.y - 54 * Math.sin(th / 2) + 2, C.axis, 14, 'center', 'middle', 'bold ');
    }

    // 木塊位置（m → px）
    const pxm = L / LM;
    const tt = Math.min(t, P.tEnd);
    const sC = P.static ? 0.5 * LM : (P.dir > 0 ? 0.12 * LM : 0.88 * LM) + 0.5 * P.a * tt * tt;
    const vNow = P.a * tt;
    const bw = compact ? 50 : 70, bh = compact ? 32 : 44;
    const foot = { x: T.x + d.x * sC * pxm, y: T.y + d.y * sC * pxm };
    const c = { x: foot.x + n.x * bh / 2, y: foot.y + n.y * bh / 2 };
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(th);
    ctx.fillStyle = 'rgba(100,116,139,.6)'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1.5;
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
    ctx.restore();
    text(ctx, 'm', c.x, c.y, '#ffffff', 14, 'center', 'middle', 'bold ');
    // 外力 F（推或拉，沿斜面）
    if (Math.abs(P.F) > 0.05) {
      const len = (compact ? 34 : 50) * Math.sign(P.F);
      const side = P.F > 0 ? 1 : -1;     // 向上推：畫在木塊下坡側，指向上坡（箭頭頂到木塊）
      const o = { x: c.x + d.x * side * (bw / 2 + Math.abs(len) + 4), y: c.y + d.y * side * (bw / 2 + Math.abs(len) + 4) };
      vec(api, ctx, o, d, -len, C.F, '', { width: 1.4 });
      // 標籤放在箭頭上方，並限制在畫面內
      const m = { x: o.x - d.x * len / 2 + n.x * 20, y: o.y - d.y * len / 2 + n.y * 20 };
      text(ctx, `F = ${Math.abs(P.F).toFixed(0)} N`, Math.max(r.x + 34, Math.min(r.x + r.w - 34, m.x)), Math.max(r.y + 12, m.y), C.F, 14, 'center', 'middle', 'bold ');
    }
    // 運動：加速度、速度（畫在木塊上方）
    if (showMotion && !P.static) {
      const off = bh / 2 + (compact ? 22 : 30) + (Math.abs(P.F) > 0.05 ? (compact ? 28 : 20) : 0);   // 有外力時讓出標籤的位置
      const above = { x: c.x + n.x * off, y: c.y + n.y * off };
      // 箭頭尖端會超出場景時，整支箭頭沿斜面往回移
      const stay = (o, len) => {
        const tx = o.x + d.x * len, ty = o.y + d.y * len, outX = tx > r.x + r.w - 12 ? tx - (r.x + r.w - 12) : tx < r.x + 12 ? tx - (r.x + 12) : 0;
        const k = d.x > 0.2 && outX ? outX / d.x : d.y > 0.2 && ty < r.y + 44 ? (ty - r.y - 44) / d.y : 0, back = d.x > 0.2 && d.y > 0.2 && k < 0 ? Math.min(k, (ty - r.y - 44) / d.y) : k;
        return { x: o.x - d.x * back, y: o.y - d.y * back };
      };
      const ka = (compact ? 40 : 60) / G;
      const la = Math.max(-1, Math.min(1, P.a * ka / (compact ? 80 : 130))) * (compact ? 80 : 130);   // 加速度很大時箭頭不再加長
      vec(api, ctx, stay(above, la), d, la, C.a, `a = ${Math.abs(P.a).toFixed(2)} m/s²`, { width: 1.3, tail: true });
      const kv = (compact ? 50 : 80) / Math.max(1e-6, Math.abs(P.vEnd));
      const above2 = { x: above.x + n.x * 26, y: above.y + n.y * 26 };
      vec(api, ctx, stay(above2, vNow * kv), d, vNow * kv, C.v, `v = ${Math.abs(vNow).toFixed(2)} m/s`, { width: 1.3, tail: true });
    }
    const status = P.static
      ? (P.fsMax > 0 && Math.abs(P.D) >= P.fsMax * 0.999 ? '靜止：剛好達最大靜摩擦' : '靜止：靜摩擦力與其他力平衡')
      : (P.dir > 0 ? '沿斜面加速下滑' : '沿斜面加速上滑');
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, status);
    text(ctx, `斜面長 ${LM} m（示意）`, T.x + 8, ground - 14, C.axis, 13);
  }

  // ---------- 自由體圖（獨立小圖，力的長度與大小成正比）----------
  function drawFBD(api, ctx, P, r, compact) {
    const showComp = api.$('incline-comp').checked;
    const th = P.rad;
    const d = { x: Math.cos(th), y: Math.sin(th) };
    const n = { x: Math.sin(th), y: -Math.cos(th) };
    panel(ctx, r);
    text(ctx, '自由體圖', r.x + 8, r.y + 14, C.ink, 13, 'left', 'middle', 'bold ');
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 + 8 };
    const maxLen = Math.min(r.w, r.h - 30) * 0.36;
    const kF = maxLen / Math.max(P.W, Math.abs(P.F), 1e-6);
    // 斜面方向的參考線（虛線）
    const ext = Math.min(r.w, r.h) * 0.46;
    api.strokeSegment(ctx, { x: c.x - d.x * ext, y: c.y - d.y * ext }, { x: c.x + d.x * ext, y: c.y + d.y * ext }, '#cbd5e1', 1, [4, 4]);
    api.strokeSegment(ctx, { x: c.x - n.x * ext, y: c.y - n.y * ext }, { x: c.x + n.x * ext, y: c.y + n.y * ext }, '#cbd5e1', 1, [4, 4]);
    // 小木塊
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(th);
    ctx.fillStyle = 'rgba(100,116,139,.25)'; ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.fillRect(-22, -15, 44, 30); ctx.strokeRect(-22, -15, 44, 30);
    ctx.restore();
    if (showComp && P.th > 0.5) {
      const eW = { x: c.x, y: c.y + P.W * kF };
      const ePar = { x: c.x + d.x * P.Wpar * kF, y: c.y + d.y * P.Wpar * kF };
      const ePerp = { x: c.x - n.x * P.Wperp * kF, y: c.y - n.y * P.Wperp * kF };
      api.strokeSegment(ctx, ePar, eW, C.Wc, 1, [2, 4], 0.7);
      api.strokeSegment(ctx, ePerp, eW, C.Wc, 1, [2, 4], 0.7);
      vec(api, ctx, c, d, P.Wpar * kF, C.Wc, 'mg sinθ', { dash: true, align: 'left', ly: -12 });
      vec(api, ctx, c, { x: -n.x, y: -n.y }, P.Wperp * kF, C.Wc, 'mg cosθ', { dash: true, align: 'right', lx: -2 });
      const a0 = Math.PI / 2, a1 = Math.PI / 2 - th;   // mg 與 mg cosθ 的夾角 = θ
      arcMark(ctx, c, 30, a1, a0, 'θ', c.x + 40 * Math.cos((a0 + a1) / 2), c.y + 40 * Math.sin((a0 + a1) / 2));
    }
    vec(api, ctx, c, { x: 0, y: 1 }, P.W * kF, C.W, 'mg', { width: 1.4, align: 'center', ly: 4 });
    vec(api, ctx, c, n, P.N * kF, C.N, 'N', { width: 1.4 });
    // 摩擦力、外力都沿斜面；稍微往兩側錯開，避免和 mg sinθ 重疊
    vec(api, ctx, { x: c.x - n.x * 7, y: c.y - n.y * 7 }, d, P.fDown * kF, C.f, P.static ? 'f靜' : 'f動', { width: 1.4, ly: 14 });
    if (Math.abs(P.F) > 0.05) vec(api, ctx, { x: c.x + n.x * 7, y: c.y + n.y * 7 }, d, -P.F * kF, C.F, 'F', { width: 1.4, ly: -14 });
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, 2 * Math.PI); ctx.fill();
  }

  // 靜摩擦判斷（文字）
  function drawCheck(ctx, P, r, compact) {
    const rows = [['判斷會不會滑：', C.ink, 'bold ']];
    rows.push([`|mg sinθ − F| = ${Math.abs(P.D).toFixed(2)} N`, C.Wc, '']);
    rows.push([`${P.static ? '≤' : '>'} μsN = ${P.fsMax.toFixed(2)} N`, C.f, '']);
    if (compact) {
      rows.push([P.static ? '→ 靜止' : '→ 滑動', C.ink, 'bold ']);
      rows.push([P.static ? `f靜 = ${P.f.toFixed(2)} N` : `f動 = μkN = ${P.f.toFixed(2)} N`, C.f, 'bold ']);
    } else rows.push([P.static ? `→ 靜止，f靜 = ${P.f.toFixed(2)} N` : `→ 滑動，f動 = μkN = ${P.f.toFixed(2)} N`, C.ink, 'bold ']);
    if (P.F === 0) {
      if (compact) { rows.push(['F = 0：比較', C.axis, '']); rows.push([`tanθ = ${Math.tan(P.rad).toFixed(3)} 與 μs`, C.axis, '']); }
      else rows.push([`（F = 0 時即比較 tanθ = ${Math.tan(P.rad).toFixed(3)} 與 μs）`, C.axis, '']);
    }
    rows.forEach(([s0, col, wt], i) => text(ctx, s0, r.x, r.y + i * 21, col, 13, 'left', 'middle', wt));
  }

  // ---------- v–t 圖 ----------
  function drawVT(ctx, P, t, r, compact) {
    panel(ctx, r);
    const pad = { l: 40, r: 12, t: 30, b: 24 };
    const vHiRaw = Math.max(0, P.vEnd), vLoRaw = Math.min(0, P.vEnd);
    const span = Math.max(1, vHiRaw - vLoRaw);
    const vHi = vHiRaw + span * 0.15, vLo = vLoRaw - span * 0.15;
    const TX = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / P.tEnd;
    const VY = v => r.y + pad.t + (r.h - pad.t - pad.b) * (vHi - v) / (vHi - vLo);
    const vs = niceStep(vHi - vLo, 5), ts = niceStep(P.tEnd, 6);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = Math.ceil(vLo / vs) * vs; v <= vHi; v += vs) {
      ctx.beginPath(); ctx.moveTo(TX(0), VY(v)); ctx.lineTo(TX(P.tEnd), VY(v)); ctx.stroke();
      text(ctx, `${+v.toFixed(2)}`, TX(0) - 5, VY(v), C.axis, 12, 'right');
    }
    for (let tt = 0; tt <= P.tEnd + 1e-9; tt += ts) {
      ctx.beginPath(); ctx.moveTo(TX(tt), VY(vHi)); ctx.lineTo(TX(tt), VY(vLo)); ctx.stroke();
      if (TX(tt) < r.x + r.w - 52) text(ctx, `${+tt.toFixed(2)}`, TX(tt), r.y + r.h - 11, C.axis, 12, 'center');
    }
    text(ctx, 't（s）', r.x + r.w - 6, r.y + r.h - 11, C.axis, 12, 'right');
    ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(P.tEnd), VY(0)); ctx.stroke();
    text(ctx, compact ? 'v（m/s，向下為正）' : 'v（m/s，沿斜面向下為正）', r.x + 8, r.y + 14, C.v, 13, 'left', 'middle', 'bold ');
    const tt = Math.min(t, P.tEnd);
    ctx.save(); ctx.strokeStyle = C.v; ctx.lineWidth = 2; ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(P.tEnd), VY(P.vEnd)); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(TX(0), VY(0)); ctx.lineTo(TX(tt), VY(P.a * tt)); ctx.stroke(); ctx.restore();
    ctx.fillStyle = C.v; ctx.beginPath(); ctx.arc(TX(tt), VY(P.a * tt), 4.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(TX(tt), VY(vHi)); ctx.lineTo(TX(tt), VY(vLo)); ctx.stroke();
    const note = P.static ? '靜止：v = 0' : compact ? `斜率 a = ${sgn(P.a)}` : `斜率 = a = ${sgn(P.a)} m/s²`;
    text(ctx, note, r.x + r.w - 10, r.y + 14, C.a, 13, 'right', 'middle', 'bold ');
  }

  // ---------- 摩擦力大小對外力 F 的圖 ----------
  function drawFF(ctx, P, r, compact) {
    panel(ctx, r);
    const pad = { l: 40, r: 12, t: 30, b: 24 };
    const F0 = P.Wpar;                      // f = 0 時的外力（F 剛好抵消 mg sinθ）
    const band = P.fsMax;
    const pre = Math.max(1.8 * band, 0.25 * P.W, 3);
    let xLo = Math.min(0, F0 - pre, P.F), xHi = Math.max(F0 + pre, P.F, 5);
    const xs = (xHi - xLo) * 0.04; xLo -= xs; xHi += xs;
    const yHi = Math.max(band, P.uk * P.N, F0 - xLo > band ? 0 : F0, 0.5) * 1.3;
    const FX = F => r.x + pad.l + (r.w - pad.l - pad.r) * (F - xLo) / (xHi - xLo);
    const FY = f => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * f / yHi;
    const xsStep = niceStep(xHi - xLo, compact ? 5 : 7), ysStep = niceStep(yHi, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let f = 0; f <= yHi; f += ysStep) { ctx.beginPath(); ctx.moveTo(FX(xLo), FY(f)); ctx.lineTo(FX(xHi), FY(f)); ctx.stroke(); text(ctx, `${+f.toFixed(1)}`, FX(xLo) - 5, FY(f), C.axis, 12, 'right'); }
    for (let F = Math.ceil(xLo / xsStep) * xsStep; F <= xHi; F += xsStep) {
      ctx.beginPath(); ctx.moveTo(FX(F), FY(0)); ctx.lineTo(FX(F), FY(yHi)); ctx.stroke();
      if (FX(F) < r.x + r.w - 46) text(ctx, `${+F.toFixed(1)}`, FX(F), r.y + r.h - 11, C.axis, 12, 'center');
    }
    text(ctx, 'F（N）', r.x + r.w - 6, r.y + r.h - 11, C.axis, 12, 'right');
    text(ctx, '摩擦力大小 f（N）對外力 F', r.x + 8, r.y + 14, C.f, 13, 'left', 'middle', 'bold ');
    // 最大靜摩擦、動摩擦參考線
    ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(234,88,12,.55)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(FX(xLo), FY(band)); ctx.lineTo(FX(xHi), FY(band)); ctx.stroke(); ctx.restore();
    // 曲線：靜摩擦區 f = |mg sinθ − F|；區外 f = μk N
    ctx.strokeStyle = C.f; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(FX(xLo), FY(P.uk * P.N)); ctx.lineTo(FX(F0 - band), FY(P.uk * P.N)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(FX(F0 - band), FY(band)); ctx.lineTo(FX(F0), FY(0)); ctx.lineTo(FX(F0 + band), FY(band)); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(FX(F0 + band), FY(P.uk * P.N)); ctx.lineTo(FX(xHi), FY(P.uk * P.N)); ctx.stroke();
    ctx.save(); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4;
    for (const e of [F0 - band, F0 + band]) { ctx.beginPath(); ctx.moveTo(FX(e), FY(band)); ctx.lineTo(FX(e), FY(P.uk * P.N)); ctx.stroke(); }
    ctx.restore();
    // 標註
    const yTxt = Math.max(FY(band) - 12, r.y + 34);
    text(ctx, `${compact ? '' : '最大靜摩擦 '}μsN = ${band.toFixed(1)}`, FX(xLo) + 4, yTxt, C.f, 13, 'left');
    text(ctx, `${compact ? '' : '動摩擦 '}μkN = ${(P.uk * P.N).toFixed(1)}`, FX(xHi) - 4, FY(P.uk * P.N) + (FY(0) - FY(P.uk * P.N) < 24 ? -12 : 12), C.f, 13, 'right');
    if (!compact && band > 0) {
      text(ctx, '靜止區', FX(F0), FY(band * 0.5) , C.axis, 13, 'center');
    }
    // F = mg sinθ 時 f = 0
    ctx.save(); ctx.setLineDash([2, 4]); ctx.strokeStyle = '#94a3b8';
    ctx.beginPath(); ctx.moveTo(FX(F0), FY(0)); ctx.lineTo(FX(F0), FY(yHi)); ctx.stroke(); ctx.restore();
    text(ctx, '← f 向上', FX(F0) - 6, FY(yHi) + 10, C.axis, 13, 'right');
    text(ctx, 'f 向下 →', FX(F0) + 6, FY(yHi) + 10, C.axis, 13, 'left');
    // 目前的點
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(FX(P.F), FY(P.f), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>斜面與摩擦力</h2>
  <p class="module-copy">把重力分解成沿斜面的 <span data-latex="mg\sin\theta"></span> 與垂直斜面的 <span data-latex="mg\cos\theta"></span>。正向力 <span data-latex="N=mg\cos\theta"></span>；沿斜面的力若不超過最大靜摩擦 <span data-latex="\mu_sN"></span>，木塊保持靜止，否則以動摩擦 <span data-latex="\mu_kN"></span> 加速滑動。</p></div>
  <div class="legend" aria-label="斜面圖例">
    <span class="red"><i class="dot"></i>重力 mg 與分量</span>
    <span><i class="dot" style="background:#0d9488"></i>正向力 N</span>
    <span class="orange"><i class="dot"></i>摩擦力 f</span>
    <span><i class="dot" style="background:#334155"></i>外力 F</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span class="green"><i class="dot"></i>速度 v</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="incline-b1">重力分量<small></small></div>
  <div class="badge" id="incline-b2">正向力<small></small></div>
  <div class="badge" id="incline-b3">摩擦力<small></small></div>
  <div class="badge" id="incline-b4">加速度<small></small></div>
</div>
<div class="plot-wrap"><canvas id="incline-canvas" role="img" aria-label="斜面上的木塊與自由體圖：重力、重力分量、正向力、摩擦力與外力；旁邊是速度對時間圖，以及摩擦力大小對外力的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="incline-angle">斜角 θ：<span id="incline-angle-out">30°</span></label>
    <input id="incline-angle" type="range" min="0" max="60" step="0.5" value="30"></div>
  <div class="control"><label for="incline-mass">質量 m：<span id="incline-mass-out">2.0 kg</span></label>
    <input id="incline-mass" type="range" min="0.5" max="10" step="0.1" value="2"></div>
  <div class="control"><label for="incline-us">靜摩擦係數 μs：<span id="incline-us-out">0.50</span></label>
    <input id="incline-us" type="range" min="0" max="1.2" step="0.01" value="0.5"></div>
  <div class="control"><label for="incline-uk">動摩擦係數 μk：<span id="incline-uk-out">0.30</span></label>
    <input id="incline-uk" type="range" min="0" max="1.2" step="0.01" value="0.3"></div>
  <div class="control"><label for="incline-force">沿斜面外力 F（向上為正）：<span id="incline-force-out">0 N</span></label>
    <input id="incline-force" type="range" min="-40" max="100" step="1" value="0"></div>
  <div class="control"><label for="incline-speed">播放速度：<span id="incline-speed-out">1.00x</span></label>
    <input id="incline-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="incline-p-rest">靜止</button>
  <button type="button" class="preset" id="incline-p-edge">剛好要滑（tanθ = μs）</button>
  <button type="button" class="preset active" id="incline-p-slide">加速下滑</button>
  <button type="button" class="preset" id="incline-p-smooth">無摩擦</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="incline-comp" checked>顯示重力分量 mg sinθ、mg cosθ</label>
  <label class="check"><input type="checkbox" id="incline-motion" checked>顯示加速度 a、速度 v</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>從「靜止」開始：木塊不動，所以合力為零，靜摩擦力剛好等於 mg sinθ，而不是 μsN。慢慢加大斜角，看右下圖的黑點沿著 V 字往上爬；到 tanθ = μs（「剛好要滑」）時靜摩擦達到最大，再陡一點就滑下去，摩擦力立刻降成較小的 μkN。</p>
  <p><strong>強調：</strong>沒有外力時 <span data-latex="a=g(\sin\theta-\mu_k\cos\theta)"></span>，和質量無關（拉質量滑桿 a 不變）；無摩擦時 a = g sinθ。正向力是 mg cosθ，不是 mg。加外力 F 往上推時，靜摩擦的方向會反過來（右下圖越過 f = 0 那條線），推過最大靜摩擦後木塊往上滑。</p>
</section>
<style>#incline-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#incline-canvas{height:860px;min-height:820px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'incline-p-rest': [20, 2, 0.5, 0.4, 0],
        'incline-p-edge': [45, 2, 1, 0.8, 0],      // tan 45° = 1 = μs：恰達最大靜摩擦
        'incline-p-slide': [30, 2, 0.5, 0.3, 0],
        'incline-p-smooth': [30, 2, 0, 0, 0]
      };
      const ids = ['incline-angle', 'incline-mass', 'incline-us', 'incline-uk', 'incline-force'];
      const mark = id => document.querySelectorAll('#panel-incline .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { ids.forEach((k, i) => set(k, vals[i])); mark(id); state.key = ''; api.redraw(); });
      }
      for (const id of ids) api.$(id).addEventListener('input', () => mark(null));
      // 維持 μk ≤ μs
      api.$('incline-us').addEventListener('input', () => { if (api.number('incline-uk') > api.number('incline-us')) set('incline-uk', api.number('incline-us')); });
      api.$('incline-uk').addEventListener('input', () => { if (api.number('incline-uk') > api.number('incline-us')) set('incline-us', api.number('incline-uk')); });
    },

    playback(api) { return api.number('incline-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (now < lastApiTime) state.key = '';
      lastApiTime = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const t = Math.min((now - state.tStart) % (P.tEnd + HOLD), P.tEnd);

      api.setText('incline-angle-out', `${P.th.toFixed(1)}°（tanθ = ${Math.tan(P.rad).toFixed(3)}）`);
      api.setText('incline-mass-out', `${P.m.toFixed(1)} kg`);
      api.setText('incline-us-out', P.us.toFixed(2));
      api.setText('incline-uk-out', P.uk.toFixed(2));
      api.setText('incline-force-out', `${sgn(P.F, 0)} N`);
      api.setText('incline-speed-out', `${api.number('incline-speed').toFixed(2)}x`);

      api.$('incline-b1').innerHTML = `mg sinθ = ${P.Wpar.toFixed(2)} N<small>mg = ${P.W.toFixed(1)} N；垂直斜面 ${api.math('mg\\cos\\theta')} = ${P.Wperp.toFixed(2)} N</small>`;
      api.$('incline-b2').innerHTML = `正向力 N = ${P.N.toFixed(2)} N<small>${api.math('N=mg\\cos\\theta')}（F 沿斜面，不影響 N）</small>`;
      if (P.static) {
        const pct = P.fsMax > 0 ? Math.abs(P.D) / P.fsMax * 100 : 0;
        api.$('incline-b3').innerHTML = `靜摩擦 f = ${P.f.toFixed(2)} N<small>${api.math('f=|mg\\sin\\theta-F|\\le\\mu_sN')} = ${P.fsMax.toFixed(2)} N（${pct.toFixed(0)}%）</small>`;
        api.$('incline-b4').innerHTML = `加速度 a = 0<small>靜止：合力為零${P.F === 0 ? `；${api.math('\\tan\\theta')} = ${Math.tan(P.rad).toFixed(3)} ≤ μs` : ''}</small>`;
      } else {
        api.$('incline-b3').innerHTML = `動摩擦 f = ${P.f.toFixed(2)} N<small>${api.math('f=\\mu_kN')}；因 ${api.math('|mg\\sin\\theta-F|>\\mu_sN')} = ${P.fsMax.toFixed(2)} N</small>`;
        const formula = P.F === 0
          ? api.math(P.uk === 0 ? 'a=g\\sin\\theta' : 'a=g(\\sin\\theta-\\mu_k\\cos\\theta)')
          : api.math(P.dir > 0 ? 'a=\\dfrac{mg\\sin\\theta-F-\\mu_kN}{m}' : 'a=\\dfrac{mg\\sin\\theta-F+\\mu_kN}{m}');
        api.$('incline-b4').innerHTML = `加速度 a = ${sgn(P.a)} m/s²<small>${formula}（沿斜面向下為正）</small>`;
      }

      const { ctx, w, h } = api.resizeCanvas(api.$('incline-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, fbd, check, g1, g2;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 270 };
        fbd = { x: 8, y: scene.y + scene.h + 8, w: 176, h: 200 };
        check = { x: fbd.x + fbd.w + 8, y: fbd.y + 14, w: w - fbd.w - 24 };
        const gy = fbd.y + fbd.h + 8, gh = (h - gy - 16) / 2;
        g1 = { x: 8, y: gy, w: w - 16, h: gh };
        g2 = { x: 8, y: gy + gh + 8, w: w - 16, h: gh };
      } else {
        const gw = Math.max(320, Math.min(420, w * 0.34));
        const fw = Math.max(240, Math.min(300, w * 0.24));
        scene = { x: 8, y: 8, w: w - gw - fw - 44, h: h - 16 };
        fbd = { x: scene.x + scene.w + 12, y: 14, w: fw, h: Math.min(320, h * 0.56) };
        check = { x: fbd.x + 4, y: fbd.y + fbd.h + 22, w: fw };
        const gh = (h - 28 - 12) / 2;
        g1 = { x: w - gw - 14, y: 46, w: gw, h: gh - 32 };
        g2 = { x: w - gw - 14, y: 14 + gh + 12, w: gw, h: gh };
      }
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(scene.x, scene.y, scene.w, scene.h);
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, t, scene, compact);
      ctx.restore();
      drawFBD(api, ctx, P, fbd, compact);
      drawCheck(ctx, P, check, compact);
      drawVT(ctx, P, t, g1, compact);
      drawFF(ctx, P, g2, compact);
    }
  };
})();
