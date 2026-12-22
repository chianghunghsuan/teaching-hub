// 光槓桿：鏡子轉 θ，反射光轉 2θ；用來放大看不見的微小位移或轉動。
// 模式一（鏡子轉動）：θ = 0 時鏡面水平、法線朝上；入射光方向固定，與法線夾 30°。
//   鏡子轉 θ，法線也轉 θ：入射角 i = 30° + θ，反射光比原本多轉 2θ。
//   上方高 D 處的水平尺上，光點位置 x = D tan(30° + 2θ)。
// 模式二（測量金屬線伸長，楊氏模數實驗）：
//   ΔL = FL/(AY)，F = mg，A = πd²/4。光槓桿後腳站在金屬線的夾頭上，前腳在固定平台上，前後腳距離 b。
//   夾頭下降 ΔL，鏡子後仰 θ ≈ ΔL/b；望遠鏡經鏡子看距離 D 處的直尺，讀數變化 Δn = D tan 2θ ≈ 2DΔL/b，
//   放大倍數 Δn/ΔL = 2D/b。畫面中金屬線的伸長是真實大小（肉眼看不出），只有放大圖把角度放大來畫。
(() => {
  const ID = 'optlever';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const G = 9.8, WIRE_L = 1.0, WIRE_D = 0.5e-3, N0 = 20.0;     // m、m、讀數起點（cm）
  const MATS = { steel: { name: '鋼', Y: 2.0e11 }, copper: { name: '銅', Y: 1.1e11 }, al: { name: '鋁', Y: 0.7e11 } };
  const INC = 30 * DEG;                                       // 模式一：入射光與法線的夾角（θ = 0 時）
  const C = {
    laser: '#dc2626', ghost: '#94a3b8', normal: '#64748b', mirror: '#0f766e', ang: '#7c3aed', ang2: '#ea580c',
    sight: '#ea580c', wire: '#475569', ink: '#1f2933', axis: '#475569', frame: '#cbd5e1', muted: '#64748b', grid: '#e2e8f0', mass: '#2563eb'
  };

  let lastReal = null, mShown = 0;

  // ---------- 小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = base; ctx.fillText(s, x, y);
  }
  function halo(ctx, s, x, y, color, size = 13, align = 'left', base = 'middle', weight = '700 ') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = base;
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(s, x, y);
    ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function panel(ctx, r, title, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
    if (title) text(ctx, title, r.x + 12, r.y + 16, C.axis, 13, 'left', 'middle', '700 ');
  }
  function wrap(ctx, s, maxW) {
    const tokens = s.match(/[A-Za-z0-9.,%°√×⁰¹²³⁴⁵⁶⁷⁸⁹⁻/=+\-·θΔ]+|\s+|./gu) || [];
    const lines = []; let cur = '';
    for (const t of tokens) {
      if (ctx.measureText(cur + t).width > maxW && cur.trim()) { lines.push(cur); cur = t.trimStart(); }
      else cur += t;
    }
    if (cur.trim()) lines.push(cur);
    return lines;
  }
  function para(ctx, s, x, y, maxW, color, size = 13, lh = 19) {
    ctx.font = `${size}px ${FONT}`;
    const lines = wrap(ctx, s, maxW);
    lines.forEach((ln, i) => text(ctx, ln, x, y + i * lh, color, size, 'left', 'top'));
    return y + lines.length * lh;
  }
  function line(ctx, a, b, color, w = 1.5, dash = null) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
  }
  // 畫布座標的角度弧（數學角度，逆時針為正）
  function arc(ctx, c, r, a0, a1, color, w = 1.6) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, -Math.max(a0, a1), -Math.min(a0, a1)); ctx.stroke(); ctx.restore();
  }
  const dirPt = (c, a, L) => ({ x: c.x + L * Math.cos(a), y: c.y - L * Math.sin(a) });
  const sg = (v, d = 1) => `${v < -0.5 * 10 ** -d ? '−' : ''}${Math.abs(v).toFixed(d)}`;

  function read(api) {
    const mode = api.$('ol-mode').value;
    const auto = api.$('ol-auto').checked;
    const amp = api.number('ol-theta');
    const theta = (mode === 'rotate' && auto ? amp * Math.sin(TAU * api.time / 4) : amp) * DEG;
    const mat = MATS[api.$('ol-mat').value] || MATS.steel;
    const D = api.number('ol-D'), b = api.number('ol-b') / 100;      // m
    return { mode, auto, amp, theta, mat, D, b, m: api.number('ol-m') };
  }
  function stretch(P, m) {
    const A = Math.PI * WIRE_D * WIRE_D / 4, F = m * G;
    const dL = F * WIRE_L / (A * P.mat.Y);                           // m
    const th = Math.atan(dL / P.b);
    const dn = P.D * Math.tan(2 * th);                               // m
    return { A, F, dL, th, dn };
  }

  // ---------- 模式一：鏡子轉 θ（θ = 0 時鏡面水平）----------
  // 數學角度（逆時針為正，y 向上）。鏡子順時針轉 θ：法線方向 = 90° − θ。
  // 入射光從左上方來（來向 90° + 30°），反射光方向 = 2(90° − θ) − (90° + 30°) = 60° − 2θ。
  // 上方高 D 處的水平尺：光點位置 x = D tan(30° + 2θ)。
  function drawRotate(api, ctx, r, P, compact) {
    panel(ctx, r, compact ? '鏡子轉 θ，反射光轉 2θ' : '鏡子轉 θ：入射光不動，反射光轉 2θ');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    const Pv = { x: r.x + r.w * (compact ? 0.3 : 0.22), y: r.y + r.h - (compact ? 70 : 84) };
    const rulerY = r.y + (compact ? 62 : 70);
    const Dpx = Math.max(120, Math.min(Pv.y - rulerY, (r.x + r.w - 30 - Pv.x) / 1.42));
    const topY = Pv.y - Dpx;
    // 水平尺（屏幕），光從下方照上去
    const rx0 = r.x + 14, rx1 = r.x + r.w - 14;
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(rx0, topY - 16, rx1 - rx0, 16);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(rx0, topY - 16, rx1 - rx0, 16);
    for (let k = -40; k <= 40; k++) {
      const x = Pv.x + k * Dpx * 0.05;
      if (x > rx0 && x < rx1) line(ctx, { x, y: topY }, { x, y: topY - (k % 2 ? 5 : 9) }, '#94a3b8', 1);
    }
    if (!compact) text(ctx, '水平尺（屏幕）', rx0 + 4, topY - 26, C.muted, 13, 'left', 'middle', '700 ');
    // 雷射：從左上方射向鏡子
    const L = compact ? 100 : 140;
    const inDir = Math.PI / 2 + INC;
    const src = dirPt(Pv, inDir, L);
    ctx.save(); ctx.translate(src.x, src.y); ctx.rotate(-inDir);
    ctx.fillStyle = '#334155'; ctx.fillRect(-4, -8, 34, 16); ctx.restore();
    halo(ctx, compact ? '雷射' : '雷射（固定不動）', Math.max(r.x + 8, src.x - 40), src.y - 34, C.laser, 13, 'left', 'bottom');
    // θ = 0 時的鏡子、反射光（灰色虛線）
    const spotX = a => Pv.x + Dpx * Math.tan(a);
    const refl0 = Math.PI / 2 - INC, refl = Math.PI / 2 - INC - 2 * P.theta;
    const ghostEnd = { x: spotX(INC), y: topY };
    line(ctx, Pv, ghostEnd, C.ghost, 1.6, [6, 5]);
    const mLen = compact ? 52 : 72;
    line(ctx, dirPt(Pv, 0, mLen), dirPt(Pv, Math.PI, mLen), C.ghost, 2, [5, 4]);
    // 自動擺動時：掃過的範圍
    if (P.auto) {
      const xA = spotX(INC + 2 * P.amp * DEG), xB = spotX(INC - 2 * P.amp * DEG);
      ctx.fillStyle = 'rgba(220,38,38,.10)'; ctx.fillRect(Math.min(xA, xB), topY - 18, Math.abs(xA - xB), 22);
    }
    // 入射光、反射光
    line(ctx, src, Pv, C.laser, 2.4);
    const hitsRuler = refl > 1 * DEG && refl < 179 * DEG && spotX(INC + 2 * P.theta) > rx0 && spotX(INC + 2 * P.theta) < rx1;
    const end = hitsRuler ? { x: spotX(INC + 2 * P.theta), y: topY } : dirPt(Pv, refl, Math.hypot(r.w, r.h));
    line(ctx, Pv, end, C.laser, 2.4);
    api.drawArrow(ctx, src.x + (Pv.x - src.x) * .45, src.y + (Pv.y - src.y) * .45, src.x + (Pv.x - src.x) * .55, src.y + (Pv.y - src.y) * .55, C.laser, 1);
    const mid = { x: Pv.x + (end.x - Pv.x) * .5, y: Pv.y + (end.y - Pv.y) * .5 };
    api.drawArrow(ctx, mid.x, mid.y, mid.x + Math.cos(refl) * 10, mid.y - Math.sin(refl) * 10, C.laser, 1);
    // 光點與移動量
    if (hitsRuler) {
      const g = ctx.createRadialGradient(end.x, topY - 8, 0, end.x, topY - 8, 14);
      g.addColorStop(0, 'rgba(254,202,202,1)'); g.addColorStop(.35, 'rgba(220,38,38,.9)'); g.addColorStop(1, 'rgba(220,38,38,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(end.x, topY - 8, 14, 0, TAU); ctx.fill();
      if (Math.abs(end.x - ghostEnd.x) > 6) {
        const by = topY + 18;
        line(ctx, { x: ghostEnd.x, y: by }, { x: end.x, y: by }, C.ink, 1.4);
        line(ctx, { x: ghostEnd.x, y: by - 4 }, { x: ghostEnd.x, y: by + 4 }, C.ink, 1.4);
        line(ctx, { x: end.x, y: by - 4 }, { x: end.x, y: by + 4 }, C.ink, 1.4);
        halo(ctx, '光點移動', (ghostEnd.x + end.x) / 2, by + 6, C.ink, 13, 'center', 'top');
      }
    }
    // 法線
    const nDir = Math.PI / 2 - P.theta;
    line(ctx, Pv, dirPt(Pv, nDir, compact ? 80 : 110), C.normal, 1.2, [3, 4]);
    halo(ctx, '法線', dirPt(Pv, nDir, compact ? 86 : 116).x, dirPt(Pv, nDir, compact ? 86 : 116).y, C.normal, 13, 'center', 'bottom', '');
    // 入射角、反射角
    const ri = compact ? 34 : 46;
    arc(ctx, Pv, ri, nDir, inDir, C.muted, 1.2);
    arc(ctx, Pv, ri + 4, refl, nDir, C.muted, 1.2);
    const iDeg = (INC + P.theta) / DEG;
    const pi = dirPt(Pv, (nDir + inDir) / 2, ri + 12), pr = dirPt(Pv, (nDir + refl) / 2, ri + 16);
    halo(ctx, 'i', pi.x, pi.y, C.muted, 13, 'center', 'middle');
    halo(ctx, 'r', pr.x, pr.y, C.muted, 13, 'center', 'middle');
    // 鏡子（反射面朝上，背面斜線在下）
    const mA = dirPt(Pv, -P.theta, mLen), mB = dirPt(Pv, Math.PI - P.theta, mLen);
    line(ctx, mA, mB, C.mirror, 5);
    ctx.save(); ctx.strokeStyle = 'rgba(15,118,110,.6)'; ctx.lineWidth = 1.2;
    for (let k = -5; k <= 5; k++) {
      const p = dirPt(Pv, -P.theta, k * mLen / 5.5), q = dirPt(p, -Math.PI / 2 - P.theta - 0.7, 9);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(Pv.x, Pv.y, 4, 0, TAU); ctx.fill();
    halo(ctx, compact ? '平面鏡（繞中心轉）' : '平面鏡（一開始水平，繞中心轉動）', Pv.x, Pv.y + 22, C.mirror, 13, 'center', 'top');
    // θ 與 2θ 的角度弧
    if (Math.abs(P.theta) > 0.3 * DEG) {
      arc(ctx, Pv, mLen + 8, 0, -P.theta, C.ang, 2.4);
      const tp = dirPt(Pv, -P.theta / 2, mLen + 14);
      halo(ctx, `θ = ${sg(P.theta / DEG)}°`, tp.x + 2, tp.y, C.ang, 14, 'left', 'middle');
      const R2 = Math.min(Dpx * 0.6, compact ? 150 : 230);
      arc(ctx, Pv, R2, refl0, refl, C.ang2, 2.4);
      const t2 = dirPt(Pv, (refl0 + refl) / 2, R2 + 10);
      halo(ctx, `2θ = ${sg(2 * P.theta / DEG)}°`, t2.x + 4, t2.y, C.ang2, 14, 'left', 'middle');
    }
    text(ctx, `i = r = ${iDeg.toFixed(1)}°`, r.x + 14, r.y + r.h - 16, C.muted, 13, 'left', 'middle');
    if (!compact) text(ctx, '灰色虛線：鏡子沒轉時的鏡面與反射光', r.x + r.w - 14, r.y + r.h - 16, C.muted, 13, 'right', 'middle');
    ctx.restore();
    const y0 = P.D * Math.tan(INC), y1 = INC + 2 * P.theta < 89 * DEG ? P.D * Math.tan(INC + 2 * P.theta) : Infinity;
    return { dy: y1 - y0, iDeg };
  }

  function drawRotateSide(api, ctx, r, P, compact) {
    panel(ctx, r, '反射光轉角 對 鏡子轉角');
    const x0 = r.x + 14, bw = r.w - 28;
    const gx = x0 + 36, gy = r.y + 40, gw = bw - 44, gh = Math.max(120, Math.min(r.h - 190, gw * 0.85));
    const X = t => gx + (t + 12) / 24 * gw, Y = a => gy + gh / 2 - a / 24 * (gh / 2);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (const a of [-24, -12, 0, 12, 24]) { line(ctx, { x: gx, y: Y(a) }, { x: gx + gw, y: Y(a) }, C.grid, 1); text(ctx, `${a}°`.replace('-', '−'), gx - 5, Y(a), C.axis, 12, 'right', 'middle'); }
    for (const t of [-12, -6, 0, 6, 12]) { line(ctx, { x: X(t), y: gy }, { x: X(t), y: gy + gh }, C.grid, 1); text(ctx, `${t}°`.replace('-', '−'), X(t), gy + gh + 5, C.axis, 12, 'center', 'top'); }
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(gx, gy, gw, gh);
    text(ctx, '鏡子轉角 θ', gx + gw, gy + gh + 22, C.axis, 12, 'right', 'top');
    line(ctx, { x: X(-12), y: Y(-24) }, { x: X(12), y: Y(24) }, C.ang2, 2.4);
    line(ctx, { x: X(-12), y: Y(-12) }, { x: X(12), y: Y(12) }, C.ang, 1.6, [6, 4]);
    halo(ctx, '反射光 2θ', X(4.5), Y(17), C.ang2, 13, 'right', 'middle');
    halo(ctx, '鏡子 θ', X(8), Y(5), C.ang, 13, 'left', 'middle');
    const t = P.theta / DEG;
    ctx.fillStyle = C.ang2; ctx.beginPath(); ctx.arc(X(t), Y(2 * t), 5, 0, TAU); ctx.fill();
    para(ctx, '為什麼是 2θ？鏡子轉 θ，法線也跟著轉 θ，入射角多了 θ；反射角等於入射角，也多了 θ。反射光相對入射光一共多轉了 2θ。', x0, gy + gh + 44, bw, C.ink, compact ? 13 : 14, compact ? 19 : 21);
  }

  // ---------- 模式二：測量金屬線的微小伸長 ----------
  function drawYoung(api, ctx, r, P, S, compact) {
    panel(ctx, r, compact ? '用光槓桿測金屬線的伸長' : '用光槓桿測量金屬線的微小伸長（楊氏模數實驗）');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    const wx = r.x + (compact ? 46 : 80), topY = r.y + 46, platY = r.y + r.h * 0.46;
    // 支架
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(wx - 34, topY - 10, 70, 10);
    ctx.fillRect(wx - 40, topY - 10, 8, r.h - 70);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(wx - 30, platY, compact ? 104 : 150, 10);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1; ctx.strokeRect(wx - 30, platY, compact ? 104 : 150, 10);
    ctx.clearRect(wx - 6, platY, 12, 10); ctx.fillStyle = '#ffffff'; ctx.fillRect(wx - 6, platY, 12, 10);
    // 金屬線（伸長量真實大小：畫面上看不出來）
    const pxPerM = (platY - topY) / WIRE_L;
    const drop = S.dL * pxPerM;
    const clampY = platY - 6 + drop;
    line(ctx, { x: wx, y: topY }, { x: wx, y: r.y + r.h * 0.66 + drop }, C.wire, 2);
    if (!compact) halo(ctx, `金屬線（${P.mat.name}，長 1.0 m、直徑 0.5 mm）`, wx + 10, (topY + platY) / 2 - 30, C.wire, 13, 'left', 'middle', '');
    else halo(ctx, `${P.mat.name}線`, wx + 8, (topY + platY) / 2 - 20, C.wire, 13, 'left', 'middle', '');
    // 夾頭
    ctx.fillStyle = '#64748b'; ctx.fillRect(wx - 6, clampY - 14, 12, 18);
    // 砝碼
    const hy = r.y + r.h * 0.66 + drop;
    line(ctx, { x: wx - 14, y: hy }, { x: wx + 14, y: hy }, C.wire, 2);
    const n = Math.round(mShown / 0.5), shownN = Math.min(n, 10);
    for (let k = 0; k < shownN; k++) {
      const y = hy + 4 + k * 9;
      ctx.fillStyle = k === shownN - 1 && Math.abs(mShown - P.m) > 0.01 ? '#93c5fd' : C.mass;
      ctx.beginPath(); ctx.roundRect(wx - 22, y, 44, 7, 2); ctx.fill();
    }
    halo(ctx, `砝碼 ${P.m.toFixed(1)} kg`, wx + (compact ? 10 : 28), compact ? hy - 12 : hy + 4 + Math.max(1, shownN) * 4.5, C.mass, 13, 'left', 'middle');
    // 光槓桿：後腳在夾頭上，前腳在平台上
    const bPx = compact ? 40 : 58;
    const rear = { x: wx, y: clampY - 14 }, front = { x: wx + bPx, y: platY };
    const tilt = S.th;                                   // 真實的傾角
    const mH = compact ? 46 : 60;
    const mBase = { x: front.x + 2, y: platY - 2 };
    const mTop = { x: mBase.x - mH * Math.sin(tilt), y: mBase.y - mH * Math.cos(tilt) };
    line(ctx, rear, mBase, '#334155', 4);
    line(ctx, mBase, mTop, C.mirror, 5);
    const mc = { x: (mBase.x + mTop.x) / 2, y: (mBase.y + mTop.y) / 2 };
    if (!compact) halo(ctx, '光槓桿', mc.x - 8, mTop.y - 10, C.mirror, 13, 'right', 'bottom');
    else halo(ctx, '光槓桿', mc.x, mTop.y - 8, C.mirror, 13, 'center', 'bottom');
    // 望遠鏡與直尺
    const avail = r.x + r.w - (compact ? 30 : 60) - mc.x;
    const pxm = avail / 3.1, tx = mc.x + P.D * pxm;
    const dnPx = S.dn * pxm;
    ctx.fillStyle = '#334155'; ctx.fillRect(tx - 6, mc.y - 7, compact ? 26 : 40, 14);
    halo(ctx, '望遠鏡', tx + (compact ? 10 : 14), mc.y + 12, C.ink, 13, 'center', 'top');
    const rulerTop = mc.y - Math.min(mc.y - r.y - 50, 120), rx = tx - 2;
    ctx.fillStyle = '#fefce8'; ctx.fillRect(rx - 8, rulerTop, 8, mc.y - 12 - rulerTop);
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 1; ctx.strokeRect(rx - 8, rulerTop, 8, mc.y - 12 - rulerTop);
    if (!compact) halo(ctx, '直尺', rx - 12, rulerTop + 6, '#a16207', 13, 'right', 'top');
    // 視線：直尺上某一點 → 鏡子 → 望遠鏡
    const pRead = { x: rx - 4, y: mc.y - 20 - dnPx };
    line(ctx, pRead, mc, C.sight, 1.6, [6, 4]);
    line(ctx, mc, { x: tx - 6, y: mc.y }, C.sight, 1.8);
    ctx.fillStyle = C.sight; ctx.beginPath(); ctx.arc(pRead.x, pRead.y, 3.5, 0, TAU); ctx.fill();
    if (dnPx > 6) {
      line(ctx, { x: rx - 14, y: mc.y - 20 }, { x: rx - 14, y: pRead.y }, C.ink, 1.3);
      halo(ctx, `Δn = ${(S.dn * 100).toFixed(1)} cm`, rx - 18, (mc.y - 20 + pRead.y) / 2, C.ink, 13, 'right', 'middle');
    }
    // D
    const dy = platY + 34;
    line(ctx, { x: mc.x, y: dy }, { x: tx, y: dy }, C.axis, 1, [3, 3]);
    halo(ctx, `D = ${P.D.toFixed(1)} m`, (mc.x + tx) / 2, dy + 4, C.axis, 13, 'center', 'top', '');
    if (!compact) halo(ctx, '橘色：從直尺經鏡子進入望遠鏡的視線', r.x + r.w - 14, r.y + r.h - 14, C.sight, 13, 'right', 'bottom', '');
    // 放大圖
    const zb = compact ? { x: r.x + r.w - Math.min(176, r.w * 0.6) - 10, y: r.y + r.h - 158, w: Math.min(176, r.w * 0.6), h: 148 } : { x: r.x + r.w * 0.5, y: r.y + r.h * 0.58, w: Math.min(300, r.w * 0.44), h: r.h * 0.42 - 34 };
    drawZoom(ctx, zb, P, S, compact);
    ctx.restore();
  }
  function drawZoom(ctx, z, P, S, compact) {
    ctx.fillStyle = 'rgba(248,250,252,.96)'; ctx.strokeStyle = '#1d4ed8'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(z.x, z.y, z.w, z.h, 8); ctx.fill(); ctx.stroke();
    text(ctx, compact ? '放大圖（角度放大 10 倍）' : '光槓桿放大圖（傾角放大 10 倍畫）', z.x + 8, z.y + 14, '#1d4ed8', 12, 'left', 'middle', '700 ');
    const k = 10, th = Math.min(S.th * k, 0.6);
    const bw = z.w * 0.52, fx = z.x + z.w * 0.72, py = z.y + z.h * 0.68;
    const rear = { x: fx - bw * Math.cos(th), y: py + bw * Math.sin(th) };
    // 平台與夾頭
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(fx - 10, py, 40, 8);
    ctx.fillStyle = '#64748b'; ctx.fillRect(rear.x - 6, rear.y, 12, z.y + z.h - rear.y - 6);
    line(ctx, { x: rear.x - 16, y: py }, { x: rear.x + 16, y: py }, C.ghost, 1, [3, 3]);
    // 底座與鏡子
    line(ctx, rear, { x: fx, y: py }, '#334155', 3);
    const mh = z.h * 0.42;
    line(ctx, { x: fx, y: py }, { x: fx - mh * Math.sin(th), y: py - mh * Math.cos(th) }, C.mirror, 4);
    line(ctx, { x: fx, y: py }, { x: fx, y: py - mh }, C.ghost, 1.2, [4, 3]);
    // b、ΔL、θ
    halo(ctx, `b = ${(P.b * 100).toFixed(1)} cm`, (rear.x + fx) / 2, py - 8, C.ink, 12, 'center', 'bottom', '');
    if (rear.y - py > 4) {
      line(ctx, { x: rear.x - 12, y: py }, { x: rear.x - 12, y: rear.y }, C.laser, 1.4);
      halo(ctx, `ΔL = ${(S.dL * 1000).toFixed(3)} mm`, rear.x - 16, (py + rear.y) / 2 + 2, C.laser, 12, 'right', 'middle');
    }
    if (th > 0.02) {
      ctx.strokeStyle = C.ang; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(fx, py, mh * 0.55, -Math.PI / 2 - th, -Math.PI / 2); ctx.stroke();
      halo(ctx, 'θ', fx - mh * 0.55 * Math.sin(th / 2) - 4, py - mh * 0.62, C.ang, 13, 'right', 'bottom');
    }
    void compact;
  }

  function drawYoungSide(api, ctx, r, P, S, compact) {
    panel(ctx, r, '從望遠鏡看到的直尺');
    const x0 = r.x + 14, bw = r.w - 28;
    // 目鏡視野
    const R = Math.min(bw / 2 - 10, compact ? 78 : 92), cx = r.x + r.w / 2, cy = r.y + 36 + R;
    ctx.save();
    ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(cx, cy, R + 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fefce8'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.clip();
    const nRead = N0 + S.dn * 100;                                 // cm
    const pxCm = R / 2.2;
    const lo = Math.floor((nRead - 2.6) * 10), hi = Math.ceil((nRead + 2.6) * 10);
    for (let mm = lo; mm <= hi; mm++) {
      const y = cy + (nRead - mm / 10) * pxCm;            // 讀數愈大愈上方
      if (Math.abs(y - cy) > R - 7 && mm % 10 === 0) { line(ctx, { x: cx - R, y }, { x: cx - R + 30, y }, '#713f12', 1.6); continue; }
      const len = mm % 10 === 0 ? 30 : mm % 5 === 0 ? 20 : 12;
      line(ctx, { x: cx - R, y }, { x: cx - R + len, y }, '#713f12', mm % 10 === 0 ? 1.6 : 1);
      if (mm % 10 === 0) text(ctx, `${mm / 10}`, cx - R + 36, y, '#713f12', 14, 'left', 'middle', '700 ');
    }
    line(ctx, { x: cx - R, y: cy }, { x: cx + R, y: cy }, C.laser, 1.4);
    line(ctx, { x: cx, y: cy - R }, { x: cx, y: cy + R }, C.laser, 1);
    ctx.restore();
    text(ctx, `讀數 n = ${nRead.toFixed(2)} cm（起點 ${N0.toFixed(1)} cm）`, x0, cy + R + 20, C.ink, 14, 'left', 'middle', '700 ');
    // 數據
    const rows = [
      ['拉力 F = mg', `${S.F.toFixed(1)} N`],
      ['伸長 ΔL = FL/(AY)', `${(S.dL * 1000).toFixed(3)} mm`],
      ['鏡子傾角 θ ≈ ΔL/b', `${(S.th / DEG).toFixed(3)}°`],
      ['讀數變化 Δn ≈ 2DΔL/b', `${(S.dn * 100).toFixed(2)} cm`],
      ['放大倍數 2D/b', `${(2 * P.D / P.b).toFixed(0)} 倍`]
    ];
    let y = cy + R + 44;
    for (const [a, b] of rows) {
      text(ctx, a, x0, y, C.ink, 13, 'left', 'middle');
      text(ctx, b, x0 + bw, y, C.mass, 13, 'right', 'middle', '700 ');
      y += 22;
    }
    if (y + 30 < r.y + r.h) para(ctx, `ΔL 只有約 ${(S.dL * 1000).toFixed(2)} mm，肉眼看不出來；光槓桿把它放大成直尺上 ${(S.dn * 100).toFixed(1)} cm 的變化。`, x0, y + 4, bw, C.muted, 13, 19);
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>光槓桿：放大微小的轉動</h2>
  <p class="module-copy">平面鏡轉動 θ 時，入射光不動，反射光卻轉了 2θ；遠處光點的移動量就把很小的轉動放大了。實驗室用這個「光槓桿」測量金屬線受力後不到一毫米的伸長，卡文迪西扭秤、光點電流計也用同樣的方法讀出極小的偏轉。</p></div>
  <div class="legend"><span class="red"><i class="dot"></i>雷射光</span><span style="color:#0f766e"><i class="dot" style="background:#0f766e"></i>平面鏡</span><span class="purple"><i class="dot"></i>鏡子轉角 θ</span><span class="orange"><i class="dot"></i>反射光轉角 2θ、視線</span><span class="blue"><i class="dot"></i>砝碼與數據</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="ol-b1">θ<small></small></div>
  <div class="badge" id="ol-b2">2θ<small></small></div>
  <div class="badge" id="ol-b3">光點<small></small></div>
  <div class="badge" id="ol-b4">放大<small></small></div>
</div>
<div class="plot-wrap"><canvas id="ol-canvas" role="img" aria-label="光槓桿：平面鏡轉動 θ 時反射光轉動 2θ，上方水平尺上的光點跟著移動；另一個模式是金屬線掛上砝碼後微小伸長，使光槓桿後仰，望遠鏡中直尺的讀數改變。"></canvas></div>
<div class="controls">
  <div class="control"><label for="ol-mode">模式</label>
    <select id="ol-mode"><option value="rotate" selected>鏡子轉 θ，反射光轉 2θ</option><option value="young">測量金屬線的微小伸長</option></select></div>
  <div class="control" data-for="rotate"><label for="ol-theta"><span id="ol-theta-name">鏡子轉角 θ</span>：<span id="ol-theta-out">5.0°</span></label>
    <input id="ol-theta" type="range" min="-12" max="12" step="0.5" value="5"></div>
  <div class="control" data-for="young"><label for="ol-m">砝碼質量 m：<span id="ol-m-out">0.0 kg</span></label>
    <input id="ol-m" type="range" min="0" max="5" step="0.5" value="0"></div>
  <div class="control" data-for="young"><label for="ol-mat">金屬線材料</label>
    <select id="ol-mat"><option value="steel" selected>鋼（Y = 2.0×10¹¹ Pa）</option><option value="copper">銅（Y = 1.1×10¹¹ Pa）</option><option value="al">鋁（Y = 0.7×10¹¹ Pa）</option></select></div>
  <div class="control"><label for="ol-D">鏡子到尺的距離 D：<span id="ol-D-out">1.5 m</span></label>
    <input id="ol-D" type="range" min="0.5" max="3" step="0.1" value="1.5"></div>
  <div class="control" data-for="young"><label for="ol-b">光槓桿前後腳距離 b：<span id="ol-b-out">5.0 cm</span></label>
    <input id="ol-b" type="range" min="2" max="8" step="0.5" value="5"></div>
  <div class="control"><label for="ol-speed">播放速度：<span id="ol-speed-out">1.00x</span></label>
    <input id="ol-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"ol-mode":"rotate","ol-theta":5}'>鏡子轉 5°</button>
  <button type="button" class="preset" data-set='{"ol-mode":"rotate","ol-theta":-5}'>反方向轉 5°</button>
  <button type="button" class="preset" data-set='{"ol-mode":"young","ol-m":0,"ol-mat":"steel","ol-D":1.5,"ol-b":5}'>伸長實驗：還沒掛砝碼</button>
  <button type="button" class="preset" data-set='{"ol-mode":"young","ol-m":4,"ol-mat":"steel","ol-D":1.5,"ol-b":5}'>掛上 4 kg</button>
  <button type="button" class="preset" data-set='{"ol-mode":"young","ol-m":4,"ol-mat":"steel","ol-D":3,"ol-b":2.5}'>放大倍數更大（D 大、b 小）</button>
  <button type="button" class="preset" id="ol-add" data-for="young">再加 0.5 kg</button>
</div>
<div class="checks">
  <label class="check" data-for="rotate"><input type="checkbox" id="ol-auto">鏡子來回擺動（滑桿變成擺動幅度）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先在「鏡子轉 θ」模式拖動鏡子：灰色虛線是原本的鏡面與反射光。鏡子轉 5°，反射光轉 10°；右圖中反射光的線斜率是鏡子的 2 倍。勾選「來回擺動」，光點在尺上掃過的範圍遠比鏡子本身的擺動明顯。原因：法線跟著鏡子轉 θ，入射角多 θ、反射角也多 θ，反射光相對入射光就多轉 2θ。</p>
  <p><strong>強調：</strong>切到「測量金屬線的微小伸長」：掛 4 kg 時鋼線只伸長約 1 mm，肉眼看不出；但光槓桿的後腳跟著夾頭下降，鏡子後仰 θ ≈ ΔL/b，望遠鏡裡直尺的讀數改變 Δn ≈ 2Dθ = 2DΔL/b，放大了 2D/b 倍（D = 1.5 m、b = 5 cm 時約 60 倍）。D 愈大、b 愈小，放大倍數愈大。由 Δn 反推 ΔL，再由 Y = FL/(AΔL) 算出楊氏模數。</p>
  <p><strong>比例：</strong>伸長實驗圖中金屬線的伸長依真實大小畫（所以看不出來），角落的放大圖把傾角放大 10 倍；距離 D 依比例縮小。小角度時 tan 2θ ≈ 2θ，本模擬用 tan 計算。</p>
</section>
<style>#ol-canvas{height:min(74vh,620px);min-height:540px}
@media (max-width:760px){#ol-canvas{height:900px;min-height:880px}}</style>`,

    init(api) {
      api.$('ol-add').addEventListener('click', () => {
        const el = api.$('ol-m');
        el.value = String(Math.min(5, Number(el.value) + 0.5));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      });
    },

    playback(api) { return api.number('ol-speed'); },

    reset() { lastReal = null; },

    draw(api) {
      const P = read(api);
      // 砝碼質量的過場（用實際時間，暫停時也會跑完）
      const nowR = performance.now();
      const dtR = lastReal === null ? 1 : Math.min(0.1, (nowR - lastReal) / 1000);
      lastReal = nowR;
      mShown += (P.m - mShown) * Math.min(1, dtR * 4);
      if (Math.abs(P.m - mShown) < 0.002) mShown = P.m; else api.redraw();
      const S = stretch(P, mShown);

      api.$('panel-optlever').querySelectorAll('[data-for]').forEach(el => {
        el.style.display = el.dataset.for.split(' ').includes(P.mode) ? '' : 'none';
      });
      api.setText('ol-theta-name', P.auto ? '擺動幅度' : '鏡子轉角 θ');
      api.setText('ol-theta-out', `${sg(P.amp)}°`);
      api.setText('ol-m-out', `${P.m.toFixed(1)} kg`);
      api.setText('ol-D-out', `${P.D.toFixed(1)} m`);
      api.setText('ol-b-out', `${(P.b * 100).toFixed(1)} cm`);
      api.setText('ol-speed-out', `${api.number('ol-speed').toFixed(2)}x`);

      const { ctx, w, h } = api.resizeCanvas(api.$('ol-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680, pad = 10;
      let main, side;
      if (compact) {
        main = { x: pad, y: pad, w: w - 2 * pad, h: 470 };
        side = { x: pad, y: main.y + main.h + pad, w: w - 2 * pad, h: h - main.h - 3 * pad };
      } else {
        const mw = Math.round(w * 0.64);
        main = { x: pad, y: pad, w: mw - pad, h: h - 2 * pad };
        side = { x: mw + pad, y: pad, w: w - mw - 2 * pad, h: h - 2 * pad };
      }

      if (P.mode === 'rotate') {
        const res = drawRotate(api, ctx, main, P, compact);
        drawRotateSide(api, ctx, side, P, compact);
        const t = P.theta / DEG;
        api.$('ol-b1').innerHTML = `鏡子轉角 θ = ${sg(t)}°<small>${P.auto ? '來回擺動中' : '鏡面一開始水平；正：順時針'}；法線也轉 ${sg(t)}°</small>`;
        api.$('ol-b2').innerHTML = `反射光轉 2θ = ${sg(2 * t)}°<small>入射角 = 反射角 = ${res.iDeg.toFixed(1)}°（原本 30°）</small>`;
        api.$('ol-b3').innerHTML = isFinite(res.dy) ? `光點移動 ${sg(res.dy * 100)} cm<small>水平尺在鏡子上方 D = ${P.D.toFixed(1)} m 處；x = D tan(30° + 2θ)</small>` : '光點超出直尺<small>反射光太陡</small>';
        api.$('ol-b4').innerHTML = `D 愈遠，光點移得愈多<small>同樣的 θ，D 加倍、光點移動量也加倍</small>`;
      } else {
        drawYoung(api, ctx, main, P, S, compact);
        drawYoungSide(api, ctx, side, P, S, compact);
        api.$('ol-b1').innerHTML = `伸長 ΔL = ${(S.dL * 1000).toFixed(3)} mm<small>拉力 ${S.F.toFixed(1)} N；${P.mat.name}線 ΔL = FL/(AY)</small>`;
        api.$('ol-b2').innerHTML = `鏡子後仰 θ = ${(S.th / DEG).toFixed(3)}°<small>θ ≈ ΔL/b = ${(S.th * 1000).toFixed(1)} × 10⁻³ rad</small>`;
        api.$('ol-b3').innerHTML = `讀數變化 Δn = ${(S.dn * 100).toFixed(2)} cm<small>Δn ≈ 2Dθ = 2DΔL/b</small>`;
        api.$('ol-b4').innerHTML = `放大 2D/b = ${(2 * P.D / P.b).toFixed(0)} 倍<small>D 愈大、b 愈小，放大倍數愈大</small>`;
      }
    }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
