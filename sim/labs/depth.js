// 視深：水中物體看起來變淺。
// 物體在水下深度 d，光從水（折射率 n）射入空氣，在水面折射：n sinθw = sinθa（θw：水中入射角，θa：空氣中折射角）。
// 眼睛把進入眼睛的光線往回延長，延長線交會處就是看到的（虛）像。
//   取同一物點出發、在同一個入射面內相鄰的兩條光線，延長線交點的深度（極限）為
//     d' = d·cos³θa / (n·cos³θw)          （近法線 θ→0 時 d' = d/n）
//   推導：水面交點 x = d tanθw；延長線 X = x − Y tanθa；對 θw 微分令兩相鄰光線交會，
//         Y = (dx/dθw)·cos²θa/(dθa/dθw)，且 cosθa dθa = n cosθw dθw。
//   斜著看時 d'/d 比 1/n 更小（看起來更淺），而且像往觀察者的方向平移。
// 筷子模式：對水中每一點，用二分法找出「折射後恰好進入眼睛」的那條光線，再用上式求出像點，
//   連起來就是看到的筷子（看起來在水面處折向上方）。
(() => {
  const ID = 'depth';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const DEG = Math.PI / 180;
  const C = {
    inc: '#2563eb', refr: '#15803d', normal: '#94a3b8', obj: '#334155', img: '#7c3aed', ink: '#1f2933',
    grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', water: '#dbeafe', waterEdge: '#60a5fa', curve: '#7c3aed', ref: '#ea580c'
  };
  const MAXD = 110;        // 場景中水深顯示範圍（cm）

  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    x = SIM_KIT.fitX(ctx, s, x, align, 12, ctx.canvas.clientWidth - 12);
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r, title) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    if (title) text(ctx, title, r.x + 10, r.y + 16, C.ink, 13, 'left', 'middle', 'bold ');
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const fmt = (v, d = 1) => (+v.toFixed(d)).toString();
  const ratioAt = (thA, n) => { const thW = Math.asin(Math.sin(thA) / n); return Math.pow(Math.cos(thA), 3) / (n * Math.pow(Math.cos(thW), 3)); };

  // 從水下點 Q(qx, −qd) 出發、經水面折射後進入眼睛 E(ex, ey) 的光線：回傳水面交點與兩個角（帶正負號）
  function rayToEye(qx, qd, ex, ey, n) {
    const g = s => n * (s - qx) / Math.hypot(s - qx, qd) - (ex - s) / Math.hypot(ex - s, ey);
    let lo = Math.min(qx, ex), hi = Math.max(qx, ex);
    for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (g(m) > 0) hi = m; else lo = m; }
    const s = (lo + hi) / 2;
    const thW = Math.atan2(s - qx, qd), thA = Math.atan2(ex - s, ey);
    return { s, thW, thA };
  }
  // 像點（相鄰光線延長線交會處）
  function imageOf(qd, s, thW, thA, n) {
    const Y = qd * Math.pow(Math.cos(thA), 3) / (n * Math.pow(Math.cos(thW), 3));
    return { x: s - Y * Math.tan(thA), y: -Y };
  }

  function readParams(api) {
    const P = {
      mode: api.$('depth-mode').value, n: api.number('depth-n'), d: api.number('depth-d'),
      view: api.number('depth-view'), phi: api.number('depth-phi')
    };
    P.thA = P.view * DEG;
    P.thW = Math.asin(Math.sin(P.thA) / P.n);
    P.ratio = ratioAt(P.thA, P.n);
    P.app = P.d * P.ratio;
    P.crit = Math.asin(1 / P.n) / DEG;
    P.stick = P.mode === 'stick';
    return P;
  }

  // 物體形狀（硬幣或魚），中心在 (cx, cy)，單位 px
  function drawObject(ctx, kind, cx, cy, s, style) {
    ctx.save();
    ctx.translate(cx, cy);
    if (style === 'img') { ctx.strokeStyle = C.img; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.fillStyle = 'rgba(124,58,237,.12)'; }
    else { ctx.fillStyle = C.obj; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1; }
    ctx.beginPath();
    if (kind === 'coin') ctx.ellipse(0, 0, 15 * s, 5 * s, 0, 0, 2 * Math.PI);
    else {
      ctx.moveTo(-20 * s, 0);
      ctx.bezierCurveTo(-10 * s, -11 * s, 10 * s, -11 * s, 16 * s, 0);
      ctx.bezierCurveTo(10 * s, 11 * s, -10 * s, 11 * s, -20 * s, 0);
      ctx.moveTo(-18 * s, 0); ctx.lineTo(-28 * s, -8 * s); ctx.lineTo(-28 * s, 8 * s); ctx.closePath();
    }
    ctx.fill(); ctx.stroke();
    if (kind === 'fish' && style !== 'img') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(9 * s, -2.5 * s, 2 * s, 0, 2 * Math.PI); ctx.fill(); }
    ctx.restore();
  }
  function drawEye(ctx, x, y, ang) {   // ang：視線方向（指向水面）
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(0, -11, 14, 0); ctx.quadraticCurveTo(0, 11, -14, 0); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(5, 0, 4.2, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }
  function arrowMid(ctx, a, b, color) {
    const t = 0.55, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, an = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x + 7 * Math.cos(an), y + 7 * Math.sin(an));
    ctx.lineTo(x + 7 * Math.cos(an + 2.6), y + 7 * Math.sin(an + 2.6));
    ctx.lineTo(x + 7 * Math.cos(an - 2.6), y + 7 * Math.sin(an - 2.6)); ctx.closePath(); ctx.fill();
  }
  function angleArc(ctx, c, r, a0, a1, color, label, lr) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke(); ctx.restore();
    if (label) { const m = (a0 + a1) / 2; tag(ctx, label, c.x + lr * Math.cos(m), c.y + lr * Math.sin(m), color); }
  }

  // ---------- 場景 ----------
  function drawScene(api, ctx, P, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const surfY = r.y + Math.round(r.h * (compact ? 0.4 : 0.38));
    const k = (r.y + r.h - 14 - surfY) / MAXD;          // px / cm
    ctx.fillStyle = C.water; ctx.fillRect(r.x, surfY, r.w, r.y + r.h - surfY);
    ctx.strokeStyle = C.waterEdge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r.x, surfY); ctx.lineTo(r.x + r.w, surfY); ctx.stroke();
    text(ctx, `空氣 n = 1.00`, r.x + 10, surfY - 14, C.axis, 13);
    text(ctx, `${P.n >= 2.3 ? '鑽石' : P.n >= 1.45 ? '玻璃' : '水'} n = ${P.n.toFixed(2)}`, r.x + 10, surfY + 16, '#1d4ed8', 13, 'left', 'middle', 'bold ');
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '光線往回延長 → 看到的像' : '眼睛把光線往回延長，交會處就是看到的像（虛像）');
    if (P.stick) return drawStick(api, ctx, P, r, compact, surfY, k);

    const ox = r.x + r.w * (compact ? 0.26 : 0.3);
    const X = x => ox + x * k, Y = y => surfY - y * k;      // y 向上為正，水下為負
    const kind = P.mode;
    // 正上方看的位置（d/n）參考
    api.strokeSegment(ctx, { x: X(0), y: surfY - 30 }, { x: X(0), y: Y(-P.d) + 22 }, C.normal, 1, [2, 4]);
    tag(ctx, compact ? 'd/n' : '正上方看 d/n', X(0) - 14, Y(-P.d / P.n), C.ref, 'right');
    ctx.fillStyle = C.ref; ctx.beginPath(); ctx.arc(X(0), Y(-P.d / P.n), 3.5, 0, 2 * Math.PI); ctx.fill();
    // 主光線
    const s0 = P.d * Math.tan(P.thW);
    const img = imageOf(P.d, s0, P.thW, P.thA, P.n);
    // 眼睛：沿空氣中的光線放在場景內
    const room = Math.min((surfY - r.y - 36) / Math.max(0.15, Math.cos(P.thA)), (r.x + r.w - 30 - X(s0)) / Math.max(0.05, Math.sin(P.thA)));
    const R = Math.max(40, room);
    const eye = { x: X(s0) + R * Math.sin(P.thA), y: surfY - R * Math.cos(P.thA) };
    // 兩條相鄰光線：張角依像點誤差自動調小
    let dW = 6 * DEG;
    let pair;
    for (let it = 0; it < 12; it++) {
      pair = [-1, 1].map(sg => {
        const tw = P.thW + sg * dW / 2;
        if (P.n * Math.sin(tw) >= 1) return null;
        const ta = Math.asin(P.n * Math.sin(tw));
        return { tw, ta, s: P.d * Math.tan(tw) };
      });
      if (pair[0] && pair[1]) {
        const [a, b] = pair;
        const Ys = (a.s - b.s) / (Math.tan(a.ta) - Math.tan(b.ta));
        const Xs = a.s - Ys * Math.tan(a.ta);
        if (Math.hypot((Xs - img.x) * k, (-Ys - img.y) * k) < 3) break;
      }
      dW *= 0.7;
    }
    // 法線
    api.strokeSegment(ctx, { x: X(s0), y: surfY - 70 }, { x: X(s0), y: surfY + 70 }, C.normal, 1.2, [6, 5]);
    for (const p of pair) {
      if (!p) continue;
      const sp = { x: X(p.s), y: surfY };
      const obj = { x: X(0), y: Y(-P.d) };
      const end = { x: sp.x + R * Math.sin(p.ta), y: sp.y - R * Math.cos(p.ta) };
      api.strokeSegment(ctx, obj, sp, C.inc, 1.8, null, 0.95); arrowMid(ctx, obj, sp, C.inc);
      api.strokeSegment(ctx, sp, end, C.refr, 1.8, null, 0.95); arrowMid(ctx, sp, end, C.refr);
      // 往回延長（虛線）
      const ys = (P.d * 1.02);
      const back = { x: X(p.s - ys * Math.tan(p.ta)), y: Y(-ys) };
      api.strokeSegment(ctx, sp, back, C.refr, 1.3, [5, 4], 0.85);
    }
    // 角度
    angleArc(ctx, { x: X(s0), y: surfY }, 34, Math.PI / 2, Math.PI / 2 + P.thW, C.inc, P.view > 3 ? 'θw' : '', 50);
    angleArc(ctx, { x: X(s0), y: surfY }, 40, -Math.PI / 2, -Math.PI / 2 + P.thA, C.refr, P.view > 3 ? 'θa' : '', 56);
    // 物與像
    drawObject(ctx, kind, X(0), Y(-P.d), 1, 'obj');
    drawObject(ctx, kind, X(img.x), Y(img.y), 1, 'img');
    tag(ctx, `實際位置 d = ${fmt(P.d, 0)} cm`, X(0) + (compact ? -4 : 24), Y(-P.d) + 22, C.obj, compact ? 'left' : 'left');
    tag(ctx, `看到的像 d' = ${fmt(P.app, 1)} cm`, X(img.x) + 22, Y(img.y) + (compact ? 8 : -18), C.img, 'left');
    drawEye(ctx, eye.x, eye.y, Math.atan2(surfY - eye.y, X(s0) - eye.x));
    // 深度尺
    const sx = r.x + r.w - (compact ? 20 : 30);
    api.strokeSegment(ctx, { x: sx, y: surfY }, { x: sx, y: Y(-MAXD) }, C.axis, 1);
    for (let dd = 0; dd <= 100; dd += 20) {
      api.strokeSegment(ctx, { x: sx - 5, y: Y(-dd) }, { x: sx, y: Y(-dd) }, C.axis, 1);
      text(ctx, String(dd), sx - 8, Y(-dd), C.axis, 12, 'right');
    }
    text(ctx, 'cm', sx, Y(-MAXD) + 2, C.axis, 12, 'center', 'bottom');
  }

  function drawStick(api, ctx, P, r, compact, surfY, k) {
    const px = r.x + r.w * (compact ? 0.5 : 0.52);
    const X = x => px + x * k, Y = y => surfY - y * k;
    const ph = P.phi * DEG;
    const Lw = P.d, La = Math.min(0.75 * P.d, (surfY - r.y - 50) / k / Math.cos(ph));
    const tip = { x: Lw * Math.sin(ph), y: -Lw * Math.cos(ph) };
    // 眼睛：在筷子入水點的左上方，視線與鉛直夾 θa（從筷子露出水面那一側斜看水中部分）
    const Rcm = Math.min((surfY - r.y - 40) / k / Math.max(0.2, Math.cos(P.thA)), (px - r.x - 26) / k / Math.max(0.05, Math.sin(P.thA)));
    const E = { x: -Rcm * Math.sin(P.thA), y: Rcm * Math.cos(P.thA) };
    // 水中各點的像
    const imgPts = [];
    let tipRay = null;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, qx = tip.x * t, qd = -tip.y * t;
      if (qd < 1e-6) { imgPts.push({ x: 0, y: 0 }); continue; }
      const ray = rayToEye(qx, qd, E.x, E.y, P.n);
      imgPts.push(imageOf(qd, ray.s, ray.thW, ray.thA, P.n));
      if (i === 40) tipRay = ray;
    }
    // 光線：筷尖 → 水面 → 眼睛，以及往回延長
    if (tipRay) {
      const sp = { x: X(tipRay.s), y: surfY };
      api.strokeSegment(ctx, { x: X(tipRay.s), y: surfY - 60 }, { x: X(tipRay.s), y: surfY + 60 }, C.normal, 1.2, [6, 5]);
      api.strokeSegment(ctx, { x: X(tip.x), y: Y(tip.y) }, sp, C.inc, 1.8); arrowMid(ctx, { x: X(tip.x), y: Y(tip.y) }, sp, C.inc);
      api.strokeSegment(ctx, sp, { x: X(E.x), y: Y(E.y) }, C.refr, 1.8); arrowMid(ctx, sp, { x: X(E.x), y: Y(E.y) }, C.refr);
      const im = imgPts[40];
      api.strokeSegment(ctx, sp, { x: X(im.x), y: Y(im.y) }, C.refr, 1.3, [5, 4], 0.85);
      angleArc(ctx, sp, 30, Math.PI / 2, Math.PI / 2 + tipRay.thW, C.inc, 'θw', 46);
      angleArc(ctx, sp, 36, -Math.PI / 2, -Math.PI / 2 + tipRay.thA, C.refr, 'θa', 52);
    }
    // 真實的筷子（水上實線，水中較淡）
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(X(-La * Math.sin(ph)), Y(La * Math.cos(ph))); ctx.lineTo(X(0), Y(0)); ctx.stroke();
    ctx.strokeStyle = 'rgba(161,98,7,.38)';
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(tip.x), Y(tip.y)); ctx.stroke();
    // 看到的筷子（紫色虛線：虛像）
    ctx.save(); ctx.strokeStyle = C.img; ctx.lineWidth = 3.5; ctx.setLineDash([8, 5]);
    ctx.beginPath(); imgPts.forEach((p, i) => { i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y)); }); ctx.stroke(); ctx.restore();
    drawEye(ctx, X(E.x), Y(E.y), Math.atan2(surfY - Y(E.y), X(tipRay ? tipRay.s : 0) - X(E.x)));
    const im = imgPts[40];
    tag(ctx, '實際的筷子', X(tip.x) + 10, Y(tip.y) + 18, '#a16207', 'left');
    tag(ctx, '看到的筷子（虛像）', X(im.x) + 12, Y(im.y) + (compact ? 26 : -20), C.img, 'left');
    P.stickImg = im; P.tip = tip; P.tipRay = tipRay;
  }

  // ---------- 視深比對觀看角的圖 ----------
  function drawGraph(ctx, P, r, compact) {
    panel(ctx, r, compact ? "視深比 d'/d 對觀看角 θa" : "視深比 d'/d 對觀看角 θa（相鄰兩光線的交點）");
    const pad = { l: 44, r: 14, t: 34, b: 34 };
    const XX = a => r.x + pad.l + (r.w - pad.l - pad.r) * a / 90;
    const YY = v => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * v / 1;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let v = 0; v <= 1.0001; v += 0.2) { ctx.beginPath(); ctx.moveTo(XX(0), YY(v)); ctx.lineTo(XX(90), YY(v)); ctx.stroke(); text(ctx, v.toFixed(1), XX(0) - 5, YY(v), C.axis, 12, 'right'); }
    for (let a = 0; a <= 90; a += 15) { ctx.beginPath(); ctx.moveTo(XX(a), YY(0)); ctx.lineTo(XX(a), YY(1)); ctx.stroke(); text(ctx, `${a}°`, XX(a), r.y + r.h - 24, C.axis, 12, 'center'); }
    text(ctx, '觀看角 θa（離開鉛直）', r.x + r.w - 8, r.y + r.h - 6, C.axis, 12, 'right', 'bottom');
    // 1/n 參考線
    ctx.save(); ctx.strokeStyle = C.ref; ctx.lineWidth = 1.4; ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(XX(0), YY(1 / P.n)); ctx.lineTo(XX(90), YY(1 / P.n)); ctx.stroke(); ctx.restore();
    tag(ctx, `1/n = ${(1 / P.n).toFixed(3)}（正上方看）`, XX(88), YY(1 / P.n) + (P.n < 1.15 ? 14 : -13), C.ref, 'right');
    // 其他介質的淡曲線
    for (const n of [1.33, 1.5, 2.42]) {
      if (Math.abs(n - P.n) < 0.005) continue;
      ctx.strokeStyle = 'rgba(124,58,237,.22)'; ctx.lineWidth = 1.3; ctx.beginPath();
      for (let i = 0; i <= 120; i++) { const a = 89.5 * i / 120; const y = YY(ratioAt(a * DEG, n)); i ? ctx.lineTo(XX(a), y) : ctx.moveTo(XX(a), y); }
      ctx.stroke();
      text(ctx, `n=${n}`, XX(3) + 2, YY(1 / n) + 9, 'rgba(91,33,182,.75)', 12);
    }
    ctx.strokeStyle = C.curve; ctx.lineWidth = 2.6; ctx.beginPath();
    for (let i = 0; i <= 180; i++) { const a = 89.5 * i / 180; const y = YY(ratioAt(a * DEG, P.n)); i ? ctx.lineTo(XX(a), y) : ctx.moveTo(XX(a), y); }
    ctx.stroke();
    const a0 = P.stick && P.tipRay ? Math.abs(P.tipRay.thA) / DEG : P.view;
    const v0 = P.stick && P.tipRay ? ratioAt(Math.abs(P.tipRay.thA), P.n) : P.ratio;
    ctx.fillStyle = C.curve; ctx.beginPath(); ctx.arc(XX(a0), YY(v0), 5.5, 0, 2 * Math.PI); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  // ---------- 深度比較長條 ----------
  function drawBars(ctx, P, r, compact) {
    panel(ctx, r, '深度比較（cm）');
    const realD = P.stick ? -P.tip.y : P.d;
    const appD = P.stick ? -P.stickImg.y : P.app;
    const rows = [['實際深度', realD, C.obj], ['正上方看 d/n', realD / P.n, C.ref], [P.stick ? '筷尖看起來' : '此角度看起來', appD, C.img]];
    const top = r.y + 38, rowH = Math.min(30, (r.h - 48) / 3);
    const lw = compact ? 100 : 110;
    const bx = r.x + 10 + lw, bw = r.w - lw - 76;
    rows.forEach(([name, v, col], i) => {
      const y = top + i * rowH;
      text(ctx, name, r.x + 10, y + rowH / 2 - 2, col, 13, 'left', 'middle', 'bold ');
      ctx.fillStyle = col; ctx.globalAlpha = 0.8; ctx.fillRect(bx, y + 4, bw * v / Math.max(1, realD), rowH - 12); ctx.globalAlpha = 1;
      text(ctx, v.toFixed(1), bx + bw * v / Math.max(1, realD) + 6, y + rowH / 2 - 2, col, 13);
    });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>視深：水中物體看起來變淺</h2>
  <p class="module-copy">水中物體發出的光在水面折射，偏離法線進入眼睛。眼睛把光線往回延長，交會在比實際淺的位置，看到的是<strong>虛像</strong>。從正上方看，視深 <span data-latex="d'=\dfrac{d}{n}"></span>；斜著看會覺得更淺，像也往觀察者那邊挪。</p></div>
  <div class="legend" aria-label="視深圖例">
    <span class="blue"><i class="dot"></i>水中光線（入射）</span>
    <span class="green"><i class="dot"></i>空氣中光線（折射）／往回延長虛線</span>
    <span style="color:#64748b"><i class="dot" style="background:#94a3b8"></i>法線</span>
    <span style="color:#334155"><i class="dot" style="background:#334155"></i>物體（實際位置）</span>
    <span class="purple"><i class="dot"></i>看到的像（虛像）</span>
    <span class="orange"><i class="dot"></i>正上方看 d/n</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="depth-b1">實際深度<small></small></div>
  <div class="badge" id="depth-b2">視深<small></small></div>
  <div class="badge" id="depth-b3">比值<small></small></div>
  <div class="badge" id="depth-b4">角度<small></small></div>
</div>
<div class="plot-wrap"><canvas id="depth-canvas" role="img" aria-label="水中物體發出兩條相鄰光線，在水面折射後進入眼睛；光線往回延長交於較淺的虛像。右側為視深比對觀看角的圖與深度比較。"></canvas></div>
<div class="controls">
  <div class="control"><label for="depth-mode">情境</label>
    <select id="depth-mode"><option value="coin" selected>水底的硬幣</option><option value="fish">水中的魚</option><option value="stick">斜插入水中的筷子</option></select></div>
  <div class="control"><label for="depth-n">介質折射率 n：<span id="depth-n-out">1.33</span></label>
    <input id="depth-n" type="range" min="1" max="2.5" step="0.01" value="1.33"></div>
  <div class="control"><label for="depth-d" id="depth-d-label">實際深度 d：<span id="depth-d-out">60 cm</span></label>
    <input id="depth-d" type="range" min="10" max="100" step="1" value="60"></div>
  <div class="control"><label for="depth-view">觀看角 θa（離開鉛直）：<span id="depth-view-out">30°</span></label>
    <input id="depth-view" type="range" min="0" max="80" step="0.5" value="30"></div>
  <div class="control" id="depth-phi-ctl"><label for="depth-phi">筷子與鉛直夾角：<span id="depth-phi-out">40°</span></label>
    <input id="depth-phi" type="range" min="15" max="75" step="1" value="40"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"depth-n": 1.33}'>水 n = 1.33</button>
  <button type="button" class="preset" data-set='{"depth-n": 1.5}'>玻璃 n = 1.50</button>
  <button type="button" class="preset" data-set='{"depth-n": 2.42}'>鑽石 n = 2.42</button>
  <button type="button" class="preset" data-set='{"depth-mode": "coin", "depth-view": 0}'>正上方看</button>
  <button type="button" class="preset" data-set='{"depth-mode": "fish", "depth-view": 65}'>斜看水中的魚</button>
  <button type="button" class="preset" data-set='{"depth-mode": "stick", "depth-n": 1.33, "depth-d": 70, "depth-view": 45, "depth-phi": 40}'>筷子看起來折彎</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>從「正上方看」開始：兩條光線幾乎垂直穿出水面，延長線交在 d/n 處，水深 60 cm 的池底看起來只有約 45 cm。再把觀看角拉大：光線偏折更多，延長線交點更淺、也往觀察者方向移，所以站在池邊斜看，池水顯得特別淺。切到「筷子」：水中每一點都被「抬高」，而且越深的點抬高越多，筷子看起來在水面處折向上方。</p>
  <p><strong>強調：</strong>看到的是虛像：光並沒有真的從像點發出，是眼睛把折射光往回延長。<span data-latex="d'=d/n"></span> 只適用於近法線觀看；角度越大，<span data-latex="d'/d"></span> 越小（右圖）。折射率越大（鑽石）看起來越淺。光由水射向空氣，水中入射角不能超過臨界角 <span data-latex="\theta_c=\sin^{-1}(1/n)"></span>。圖中的像是「同一入射面內兩條相鄰光線」的交點；斜看時若改用左右並排的雙眼判斷，得到的深度會略深一些，但同樣比實際淺。</p>
</section>
<style>#depth-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#depth-canvas{height:800px;min-height:790px}}</style>`,

    init() {},

    playback() { return 1; },

    draw(api) {
      const P = readParams(api);
      api.$('depth-phi-ctl').style.display = P.stick ? '' : 'none';
      api.$('depth-d-label').firstChild.textContent = P.stick ? '筷子在水中的長度 L：' : '實際深度 d：';
      api.setText('depth-n-out', P.n.toFixed(2));
      api.setText('depth-d-out', `${fmt(P.d, 0)} cm`);
      api.setText('depth-view-out', `${fmt(P.view, 1)}°`);
      api.setText('depth-phi-out', `${fmt(P.phi, 0)}°`);

      const { ctx, w, h } = api.resizeCanvas(api.$('depth-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, graph, bars;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 380 };
        graph = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: 250 };
        bars = { x: 6, y: graph.y + graph.h + 8, w: w - 12, h: h - graph.y - graph.h - 16 };
      } else {
        const gw = clamp(w * 0.33, 320, 400);
        scene = { x: 8, y: 8, w: w - gw - 26, h: h - 16 };
        const bh = 150;
        graph = { x: w - gw - 10, y: 8, w: gw, h: h - bh - 26 };
        bars = { x: w - gw - 10, y: h - bh - 8, w: gw, h: bh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, scene, compact);
      ctx.restore();
      drawGraph(ctx, P, graph, compact);
      drawBars(ctx, P, bars, compact);

      const b = (id, html) => { api.$(id).innerHTML = html; };
      if (P.stick) {
        const realD = -P.tip.y, appD = -P.stickImg.y, ta = Math.abs(P.tipRay.thA) / DEG, tw = Math.abs(P.tipRay.thW) / DEG;
        const appAng = Math.atan2(P.stickImg.x, -P.stickImg.y) / DEG;
        b('depth-b1', `筷尖實際深度 ${realD.toFixed(1)} cm<small>L cos(${fmt(P.phi, 0)}°)，筷子與鉛直夾 ${fmt(P.phi, 0)}°</small>`);
        b('depth-b2', `筷尖看起來深 ${appD.toFixed(1)} cm<small>${api.math("d'=d\\dfrac{\\cos^3\\theta_a}{n\\cos^3\\theta_w}")}</small>`);
        b('depth-b3', `看起來與鉛直夾 ${appAng.toFixed(0)}°<small>比實際的 ${fmt(P.phi, 0)}° 更「平」：筷子在水面處看起來折向上</small>`);
        b('depth-b4', `θw = ${tw.toFixed(1)}°，θa = ${ta.toFixed(1)}°<small>筷尖光線：${api.math('n\\sin\\theta_w=\\sin\\theta_a')}；臨界角 ${P.crit.toFixed(1)}°</small>`);
      } else {
        b('depth-b1', `實際深度 d = ${fmt(P.d, 0)} cm<small>${P.mode === 'fish' ? '魚' : '硬幣'}在 n = ${P.n.toFixed(2)} 的介質中</small>`);
        b('depth-b2', `視深 d' = ${P.app.toFixed(1)} cm<small>${api.math("d'=d\\dfrac{\\cos^3\\theta_a}{n\\cos^3\\theta_w}")}；正上方 d/n = ${(P.d / P.n).toFixed(1)} cm</small>`);
        b('depth-b3', `d'/d = ${P.ratio.toFixed(3)}<small>正上方看為 1/n = ${(1 / P.n).toFixed(3)}；斜看更小（更淺）</small>`);
        b('depth-b4', `θw = ${(P.thW / DEG).toFixed(1)}°，θa = ${P.view.toFixed(1)}°<small>${api.math('n\\sin\\theta_w=\\sin\\theta_a')}；臨界角 ${api.math('\\theta_c')} = ${P.crit.toFixed(1)}°</small>`);
      }
    }
  };
})();
