// 連體運動與繩張力。理想繩（不可伸長、質量不計）、理想滑輪（無質量、無摩擦），g = 9.8 m/s²。
// 正方向：懸掛的 m₂ 向下（桌面、斜面、阿特午機）；接觸推動時為 F 的方向。系統從靜止開始。
//  (a) 桌面＋懸掛：m₂g ≤ μs m₁g → 靜止，T = m₂g；否則 a = (m₂g − μk m₁g)/(m₁+m₂)，T = m₂(g − a)。
//  (b) 阿特午機：a = (m₂ − m₁)g/(m₁+m₂)，T = 2m₁m₂g/(m₁+m₂)。
//  (c) 兩木塊接觸、F 推 m₁：F ≤ μs(m₁+m₂)g → 靜止（假設 F 從零慢慢加大，m₁ 的靜摩擦先用完才推 m₂）；
//      否則 a = (F − μk(m₁+m₂)g)/(m₁+m₂)，接觸力 P = m₂a + μk m₂g = m₂F/(m₁+m₂)（與 μ 無關）。
//  (d) 斜面＋懸掛：其他力合力 D = m₂g − m₁g sinθ（正 = m₁ 沿斜面向上）。|D| ≤ μs m₁g cosθ → 靜止，T = m₂g；
//      否則沿 D 的方向滑動，動摩擦與運動方向相反：a = (D ∓ μk m₁g cosθ)/(m₁+m₂)，T = m₂(g − a)。
// 只要 m₂ 加速向下，T = m₂(g − a) < m₂g；加速向上時 T > m₂g；靜止時 T = m₂g。
(() => {
  const ID = 'connected';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { W: '#be123c', N: '#0d9488', f: '#ea580c', F: '#334155', T: '#2563eb', a: '#7c3aed', v: '#15803d', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', rope: '#475569' };
  const G = 9.8;
  const TMAX = 4, HOLD = 1.2;
  const MODES = { table: '桌面＋懸掛', atwood: '阿特午機', contact: '接觸推動', incline: '斜面＋懸掛' };

  let anim = { key: '', tStart: 0 };
  let lastApiTime = 0;

  // ---------- 物理 ----------
  function readParams(api) {
    const P = {
      mode: api.$('connected-mode').value,
      m1: api.number('connected-m1'), m2: api.number('connected-m2'),
      us: api.number('connected-us'), uk: api.number('connected-uk'),
      th: api.number('connected-angle'), F: api.number('connected-F')
    };
    P.rad = P.th * Math.PI / 180;
    P.key = [P.mode, P.m1, P.m2, P.us, P.uk, P.th, P.F].join('|');
    return P;
  }

  // x：桌面／阿特午機／斜面時為 m₂，接觸推動時為 F。回傳 a（正方向見上）、T（或接觸力 P）、摩擦力等。
  function solve(P, x) {
    const { m1, us, uk } = P;
    const eps = 1e-9;
    if (P.mode === 'contact') {
      const F = x, m2 = P.m2, M = m1 + m2;
      if (F <= us * M * G + eps) {
        const f1 = Math.min(F, us * m1 * G), Pc = Math.max(0, F - us * m1 * G);
        return { st: true, a: 0, T: Pc, f1: -f1, f2: -Pc, N1: m1 * G, N2: m2 * G };
      }
      const a = (F - uk * M * G) / M;
      return { st: false, a, T: m2 * F / M, f1: -uk * m1 * G, f2: -uk * m2 * G, N1: m1 * G, N2: m2 * G };
    }
    const m2 = x, M = m1 + m2;
    if (P.mode === 'atwood') {
      const a = (m2 - m1) * G / M;
      return { st: Math.abs(m2 - m1) < 1e-9, a, T: 2 * m1 * m2 * G / M, f1: 0 };
    }
    if (P.mode === 'table') {
      const drive = m2 * G, fs = us * m1 * G;
      if (drive <= fs + eps) return { st: true, a: 0, T: m2 * G, f1: -drive, N1: m1 * G };
      const a = (drive - uk * m1 * G) / M;
      return { st: false, a, T: m2 * (G - a), f1: -uk * m1 * G, N1: m1 * G };
    }
    // incline
    const N1 = m1 * G * Math.cos(P.rad);
    const D = m2 * G - m1 * G * Math.sin(P.rad);
    if (Math.abs(D) <= us * N1 + eps) return { st: true, a: 0, T: m2 * G, f1: -D, N1, D };
    const dir = Math.sign(D);
    const f1 = -dir * uk * N1;
    const a = (D + f1) / M;
    return { st: false, a, T: m2 * (G - a), f1, N1, D, dir };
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
  function num(v, d = 2) { return `${v < -1e-9 ? '−' : ''}${Math.abs(v).toFixed(d)}`; }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function labelBox(ctx, s, x, y, color, align = 'center') {
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(s).width;
    if (ctx.canvas.clientWidth < 700) x = SIM_KIT.fitX(ctx, s, x, align, 12, ctx.canvas.clientWidth - 12);   // 窄螢幕：留在框內
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 3, y - 9, tw + 6, 18);
    text(ctx, s, x, y, color, 13, align, 'middle', 'bold ');
  }
  function vec(api, ctx, o, u, len, color, label, opts = {}) {
    if (Math.abs(len) < 3) return;
    const e = { x: o.x + u.x * len, y: o.y + u.y * len };
    api.drawArrow(ctx, o.x, o.y, e.x, e.y, color, opts.width || 1.25);
    if (!label) return;
    const s = Math.sign(len);
    const gap = opts.gap ?? 12;
    const lx = e.x + u.x * s * gap + (opts.lx || 0), ly = e.y + u.y * s * gap + (opts.ly || 0);
    const align = opts.align || (u.x * s > 0.3 ? 'left' : u.x * s < -0.3 ? 'right' : 'center');
    labelBox(ctx, label, lx, ly, color, align);
  }
  // 以中心 c、旋轉角 ang 畫木塊
  function box(ctx, c, w, h, ang, fill, stroke, label) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(ang);
    ctx.fillStyle = fill; ctx.strokeStyle = stroke; ctx.lineWidth = 1.5;
    ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    if (label) text(ctx, label, c.x, c.y, '#ffffff', 14, 'center', 'middle', 'bold ');
  }
  function pulley(ctx, c, R) {
    ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#475569'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, 2 * Math.PI); ctx.fill();
  }
  function rope(ctx, pts) {
    ctx.strokeStyle = C.rope; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  const sizeOf = (m, compact) => { const k = compact ? 0.75 : 1; const s = (26 + 14 * Math.cbrt(m)) * k; return { w: s * 1.25, h: s }; };
  const FILL1 = 'rgba(37,99,235,.78)', STROKE1 = '#1d4ed8', FILL2 = 'rgba(100,116,139,.82)', STROKE2 = '#475569';

  // ---------- 場景 ----------
  // s：位移比例（−1～1，乘上 room 得到 px），vNow、S 用來畫箭頭與標籤
  function drawScene(api, ctx, P, S, frac, vNow, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const b1 = sizeOf(P.m1, compact), b2 = sizeOf(P.m2, compact);
    const floor = r.y + r.h - 20;
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(r.x, floor, r.w, 20);
    const showArrows = api.$('connected-motion').checked;
    const aLen = Math.sign(S.a) * (compact ? 22 + 26 * Math.min(1, Math.abs(S.a) / G) : 28 + 40 * Math.min(1, Math.abs(S.a) / G));
    const dirArrow = (c, u, label, side) => {   // 加速度箭頭，畫在物體旁
      if (!showArrows || S.st) return;
      vec(api, ctx, c, u, aLen, C.a, label, { width: 1.2, gap: 8, ...side });
    };
    let m1c, m2c;
    if (P.mode === 'table' || P.mode === 'contact') {
      if (P.mode === 'table') {
        const top = r.y + r.h * 0.40;
        const tl = r.x + 14, tr = r.x + r.w * (compact ? 0.66 : 0.62);
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(tl, top, tr - tl, 14);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.strokeRect(tl, top, tr - tl, 14);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(tl + 10, top + 14, 10, floor - top - 14); ctx.fillRect(tr - 20, top + 14, 10, floor - top - 14);
        const R = compact ? 12 : 15;
        const pc = { x: tr + R * 0.2, y: top - b1.h / 2 + R };            // 繩子在木塊中心高度水平拉出
        const ys = top - b1.h / 2;
        ctx.fillStyle = '#94a3b8'; ctx.fillRect(tr - 4, pc.y - 3, R * 0.2 + 6, top - pc.y + 3);
        const roomH = tr - tl - b1.w - 30, roomV = floor - (pc.y + 40 + b2.h) - 10;
        const room = Math.max(20, Math.min(roomH * 0.75, roomV));
        const sPx = (S.st ? 0.4 : frac) * room;
        const x1 = tl + 12 + b1.w / 2 + sPx;
        m1c = { x: x1, y: top - b1.h / 2 };
        const hx = pc.x + R;
        m2c = { x: hx, y: pc.y + 34 + b2.h / 2 + sPx };
        rope(ctx, [{ x: m1c.x + b1.w / 2, y: ys }, { x: pc.x, y: ys }]);
        rope(ctx, [{ x: hx, y: pc.y }, { x: hx, y: m2c.y - b2.h / 2 }]);
        pulley(ctx, pc, R);
        box(ctx, m1c, b1.w, b1.h, 0, FILL1, STROKE1, 'm₁');
        box(ctx, m2c, b2.w, b2.h, 0, FILL2, STROKE2, 'm₂');
        dirArrow({ x: m1c.x - b1.w / 2 - 6, y: m1c.y - b1.h / 2 - 14 }, { x: 1, y: 0 }, 'a', { align: 'left' });
        dirArrow({ x: hx + b2.w / 2 + 14, y: m2c.y - 20 }, { x: 0, y: 1 }, 'a', { align: 'center' });
        if (P.uk > 0 || P.us > 0) text(ctx, `μs = ${P.us.toFixed(2)}，μk = ${P.uk.toFixed(2)}`, tl + 6, top + 30, C.axis, 13);
      } else {
        // 接觸推動：F 推 m₁，m₁ 推 m₂（地面畫高一點，畫面不空）
        const floor = r.y + r.h * 0.66;
        ctx.fillStyle = '#e2e8f0'; ctx.fillRect(r.x, floor, r.w, r.y + r.h - floor);
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r.x, floor); ctx.lineTo(r.x + r.w, floor); ctx.stroke();
        const edge = compact ? 60 : 96, tail = compact ? 74 : 92;   // 左邊留給 F、右邊留給加速度箭頭
        const big = Math.min(compact ? 1.35 : 1.6, (r.w - edge - tail - 20) / (b1.w + b2.w));
        b1.w *= big; b1.h *= big; b2.w *= big; b2.h *= big;
        const hMax = Math.max(b1.h, b2.h);
        const room = Math.max(20, r.w - b1.w - b2.w - edge - tail);
        const x0 = r.x + edge + (S.st ? 0 : frac * room);
        m1c = { x: x0 + b1.w / 2, y: floor - b1.h / 2 };
        m2c = { x: x0 + b1.w + b2.w / 2, y: floor - b2.h / 2 };
        box(ctx, m1c, b1.w, b1.h, 0, FILL1, STROKE1, 'm₁');
        box(ctx, m2c, b2.w, b2.h, 0, FILL2, STROKE2, 'm₂');
        if (P.F > 0.05) {
          const len = compact ? 40 : 60;
          api.drawArrow(ctx, x0 - len - 4, m1c.y, x0 - 2, m1c.y, C.F, 1.4);
          labelBox(ctx, `F = ${P.F.toFixed(1)} N`, x0 - 6, m1c.y + 22, C.F, 'right');
        }
        const py = floor - hMax - 40;
        api.strokeSegment(ctx, { x: x0 + b1.w, y: py + 9 }, { x: x0 + b1.w, y: floor - Math.min(b1.h, b2.h) - 2 }, C.T, 1.2, [3, 3]);
        labelBox(ctx, `接觸力 P = ${S.T.toFixed(2)} N`, Math.max(r.x + 90, x0 + b1.w), py, C.T, 'center');
        dirArrow({ x: x0 + b1.w + b2.w + 10, y: m2c.y }, { x: 1, y: 0 }, 'a', { align: 'left' });
        text(ctx, `μs = ${P.us.toFixed(2)}，μk = ${P.uk.toFixed(2)}（兩塊相同）`, r.x + 10, floor + 24, C.axis, 13);
      }
    } else if (P.mode === 'atwood') {
      const R = compact ? 22 : 28;
      const pc = { x: r.x + r.w * 0.5, y: r.y + (compact ? 62 : 70) };
      ctx.fillStyle = '#94a3b8'; ctx.fillRect(pc.x - 60, r.y + 4, 120, 8);
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(pc.x, r.y + 12); ctx.lineTo(pc.x, pc.y); ctx.stroke();
      const yMid = pc.y + (floor - pc.y) * 0.5;
      const room = Math.max(20, Math.min(floor - yMid - Math.max(b1.h, b2.h) / 2 - 12, yMid - pc.y - Math.max(b1.h, b2.h) / 2 - 56)) * 0.95;
      const s = S.st ? 0 : frac * room * Math.sign(S.a);
      m1c = { x: pc.x - R, y: yMid - s };
      m2c = { x: pc.x + R, y: yMid + s };
      rope(ctx, [{ x: pc.x - R, y: pc.y }, { x: m1c.x, y: m1c.y - b1.h / 2 }]);
      rope(ctx, [{ x: pc.x + R, y: pc.y }, { x: m2c.x, y: m2c.y - b2.h / 2 }]);
      pulley(ctx, pc, R);
      box(ctx, m1c, b1.w, b1.h, 0, FILL1, STROKE1, 'm₁');
      box(ctx, m2c, b2.w, b2.h, 0, FILL2, STROKE2, 'm₂');
      dirArrow({ x: m1c.x - b1.w / 2 - 16, y: m1c.y }, { x: 0, y: -1 }, 'a', {});
      dirArrow({ x: m2c.x + b2.w / 2 + 16, y: m2c.y }, { x: 0, y: 1 }, 'a', {});
    } else {
      // 斜面：斜面由左下往右上，頂端裝滑輪，m₂ 懸在右側
      const th = P.rad, c = Math.cos(th), s = Math.sin(th);
      const u = { x: c, y: -s };                 // 沿斜面向上
      const nOut = { x: -s, y: -c };              // 斜面外法線（朝上偏左）
      const A = { x: r.x + 14, y: floor };
      const L = Math.min((r.w * (compact ? 0.70 : 0.66)) / Math.max(c, 0.3), (floor - r.y - 60) / Math.max(s, 1e-3));
      const T = { x: A.x + L * c, y: A.y - L * s };
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(T.x, T.y); ctx.lineTo(T.x, floor); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(T.x, T.y); ctx.stroke();
      if (P.th > 1) {
        ctx.strokeStyle = C.axis; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.arc(A.x, A.y, 36, -th, 0); ctx.stroke();
        text(ctx, 'θ', A.x + 46 * Math.cos(th / 2), A.y - 46 * Math.sin(th / 2), C.axis, 14, 'center', 'middle', 'bold ');
      }
      const R = compact ? 11 : 14;
      const pc = { x: T.x + nOut.x * (b1.h / 2 - R) + u.x * (R + 10), y: T.y + nOut.y * (b1.h / 2 - R) + u.y * (R + 10) };
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(T.x, T.y); ctx.lineTo(pc.x, pc.y); ctx.stroke();
      const tan = { x: pc.x - R * nOut.x * -1, y: pc.y - R * nOut.y * -1 };   // 繩與滑輪的切點（上側）
      const hx = pc.x + R;
      const roomS = L - b1.w - 40 - R, roomV = floor - pc.y - 40 - b2.h - 6;
      const room = Math.max(20, Math.min(roomS * 0.8, roomV));
      let d;                                       // m₁ 中心沿斜面離底端的距離（px）
      if (S.st) d = L * 0.45;
      else if (S.a > 0) d = b1.w / 2 + 16 + frac * room;
      else d = b1.w / 2 + 16 + room - frac * room;
      m1c = { x: A.x + u.x * d + nOut.x * b1.h / 2, y: A.y + u.y * d + nOut.y * b1.h / 2 };
      const y2 = pc.y + 30 + b2.h / 2 + (S.st ? room * 0.4 : S.a > 0 ? frac * room : room - frac * room);
      m2c = { x: hx, y: y2 };
      rope(ctx, [{ x: m1c.x + u.x * b1.w / 2, y: m1c.y + u.y * b1.w / 2 }, tan]);
      rope(ctx, [{ x: hx, y: pc.y }, { x: hx, y: m2c.y - b2.h / 2 }]);
      pulley(ctx, pc, R);
      box(ctx, m1c, b1.w, b1.h, -th, FILL1, STROKE1, 'm₁');
      box(ctx, m2c, b2.w, b2.h, 0, FILL2, STROKE2, 'm₂');
      const above = { x: m1c.x + nOut.x * (b1.h / 2 + 16), y: m1c.y + nOut.y * (b1.h / 2 + 16) };
      dirArrow(above, u, 'a', {});
      dirArrow({ x: hx + b2.w / 2 + 14, y: m2c.y - 20 }, { x: 0, y: 1 }, 'a', { align: 'center' });
    }
    // 狀態標籤
    let status;
    if (S.st) status = P.mode === 'atwood' ? '兩邊等重：保持靜止' : '靜止：靜摩擦力撐住';
    else if (P.mode === 'contact') status = '一起加速前進';
    else if (P.mode === 'incline') status = S.a > 0 ? 'm₂ 下降，m₁ 沿斜面上滑' : 'm₁ 沿斜面下滑，m₂ 上升';
    else status = S.a > 0 ? 'm₂ 加速下降' : 'm₂ 加速上升';
    api.drawSceneLabel(ctx, r.x + 6, r.y + 6, status);
    if (!S.st) text(ctx, `v = ${Math.abs(vNow).toFixed(2)} m/s`, r.x + 12, r.y + 50, C.v, 13, 'left', 'middle', 'bold ');
  }

  // ---------- 自由體圖 ----------
  function drawFBD(api, ctx, P, S, r, compact) {
    panel(ctx, r);
    text(ctx, '自由體圖（箭頭長度 ∝ 力的大小）', r.x + 8, r.y + 14, C.ink, 13, 'left', 'middle', 'bold ');
    const g1 = { x: r.x, y: r.y + 24, w: r.w / 2, h: r.h - 24 }, g2 = { x: r.x + r.w / 2, y: r.y + 24, w: r.w / 2, h: r.h - 24 };
    ctx.strokeStyle = C.grid; ctx.beginPath(); ctx.moveTo(g2.x, g2.y + 6); ctx.lineTo(g2.x, r.y + r.h - 8); ctx.stroke();
    const m2 = P.m2;
    const forces1 = [], forces2 = [];
    const up = { x: 0, y: -1 }, down = { x: 0, y: 1 }, right = { x: 1, y: 0 };
    const lab = (n, v) => compact ? n : `${n} ${v.toFixed(1)}`;
    if (P.mode === 'table') {
      forces1.push([down, P.m1 * G, C.W, 'm₁g'], [up, S.N1, C.N, 'N'], [right, S.T, C.T, 'T'], [right, S.f1, C.f, S.st ? 'f靜' : 'f動']);
      forces2.push([down, m2 * G, C.W, 'm₂g'], [up, S.T, C.T, 'T']);
    } else if (P.mode === 'atwood') {
      forces1.push([down, P.m1 * G, C.W, 'm₁g'], [up, S.T, C.T, 'T']);
      forces2.push([down, m2 * G, C.W, 'm₂g'], [up, S.T, C.T, 'T']);
    } else if (P.mode === 'contact') {
      forces1.push([down, P.m1 * G, C.W, 'm₁g'], [up, S.N1, C.N, 'N₁'], [right, P.F, C.F, 'F'], [right, -S.T, C.T, 'P'], [right, S.f1, C.f, 'f₁']);
      forces2.push([down, m2 * G, C.W, 'm₂g'], [up, S.N2, C.N, 'N₂'], [right, S.T, C.T, 'P'], [right, S.f2, C.f, 'f₂']);
    } else {
      const c = Math.cos(P.rad), s = Math.sin(P.rad);
      const u = { x: c, y: -s }, n = { x: -s, y: -c };
      forces1.push([down, P.m1 * G, C.W, 'm₁g'], [n, S.N1, C.N, 'N'], [u, S.T, C.T, 'T'], [u, S.f1, C.f, S.st ? 'f靜' : 'f動']);
      forces2.push([down, m2 * G, C.W, 'm₂g'], [up, S.T, C.T, 'T']);
    }
    const all = [...forces1, ...forces2].map(f => Math.abs(f[1]));
    const maxV = Math.max(...all, 1e-6);
    const k = Math.min(g1.h * 0.36, g1.w * 0.34, 120) / maxV;
    const body = (g, list, name, fill, ang, aDir) => {
      const c = { x: g.x + g.w / 2, y: g.y + g.h / 2 + 2 };
      box(ctx, c, compact ? 36 : 46, compact ? 26 : 32, ang, fill, '#94a3b8', '');
      text(ctx, name, g.x + 10, g.y + 10, C.axis, 13, 'left', 'middle', 'bold ');
      // 沿同一直線的力錯開一點，避免重疊（例如 T 與 F、摩擦力）
      const used = [];
      for (const [u, v, col, nm] of list) {
        if (Math.abs(v) < 1e-6) continue;
        const dirKey = `${Math.round(u.x * Math.sign(v) * 10)},${Math.round(u.y * Math.sign(v) * 10)}`;
        const axisKey = `${Math.abs(Math.round(u.x * 10))},${Math.abs(Math.round(u.y * 10))}`;
        const nSame = used.filter(x => x === axisKey).length;
        used.push(axisKey);
        const perp = { x: -u.y, y: u.x };
        const off = nSame === 0 ? 0 : (nSame % 2 ? 1 : -1) * 9 * Math.ceil(nSame / 2);
        const o = { x: c.x + perp.x * off, y: c.y + perp.y * off };
        const len = Math.sign(v) * Math.max(12, Math.abs(v) * k);
        const so = Math.sign(off);
        vec(api, ctx, o, u, len, col, lab(nm, Math.abs(v)), { width: 1.3, lx: perp.x * so * 12, ly: perp.y * so * 12 });
        void dirKey;
      }
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, 2 * Math.PI); ctx.fill();
      // 加速度（不是力，用紫色虛線框的小箭頭畫在角落）
      if (!S.st && Math.abs(S.a) > 1e-6) {
        const o = { x: g.x + g.w - (compact ? 30 : 40), y: g.y + g.h - (compact ? 40 : 46) };
        const L = (compact ? 22 : 28) * Math.sign(S.a);
        api.drawArrow(ctx, o.x - aDir.x * L / 2, o.y - aDir.y * L / 2, o.x + aDir.x * L / 2, o.y + aDir.y * L / 2, C.a, 1.1);
        text(ctx, 'a', o.x + 14, o.y - 12, C.a, 13, 'left', 'middle', 'bold ');
      }
    };
    const c = Math.cos(P.rad), s = Math.sin(P.rad);
    const a1Dir = P.mode === 'atwood' ? { x: 0, y: -1 } : P.mode === 'incline' ? { x: c, y: -s } : { x: 1, y: 0 };
    const a2Dir = P.mode === 'contact' ? { x: 1, y: 0 } : { x: 0, y: 1 };
    body(g1, forces1, 'm₁', 'rgba(37,99,235,.18)', P.mode === 'incline' ? -P.rad : 0, a1Dir);
    body(g2, forces2, 'm₂', 'rgba(100,116,139,.18)', 0, a2Dir);
    if (!compact) text(ctx, '單位 N', r.x + r.w - 8, r.y + 14, C.axis, 13, 'right');
  }

  // ---------- 圖：a 與 T（或 P）對 m₂（或 F）----------
  function drawGraphs(ctx, P, S, ra, rt, compact) {
    const isC = P.mode === 'contact';
    const xMax = isC ? 60 : 10, xCur = isC ? P.F : P.m2;
    const n = 240, pts = [];
    for (let i = 0; i <= n; i++) { const x = xMax * i / n; pts.push({ x, ...solve(P, Math.max(x, isC ? 0 : 0.001)) }); }
    const xLab = isC ? 'F（N）' : 'm₂（kg）';
    const frame = (r, yLo, yHi, title, col) => {
      panel(ctx, r);
      const pad = { l: 42, r: 12, t: 30, b: 26 };
      const X = x => r.x + pad.l + (r.w - pad.l - pad.r) * x / xMax;
      const Y = y => r.y + pad.t + (r.h - pad.t - pad.b) * (yHi - y) / (yHi - yLo);
      const ys = niceStep(yHi - yLo, 4), xs = niceStep(xMax, compact ? 5 : 8);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (let y = Math.ceil(yLo / ys) * ys; y <= yHi + 1e-9; y += ys) {
        ctx.beginPath(); ctx.moveTo(X(0), Y(y)); ctx.lineTo(X(xMax), Y(y)); ctx.stroke();
        text(ctx, `${+y.toFixed(1)}`, X(0) - 5, Y(y), C.axis, 12, 'right');
      }
      for (let x = 0; x <= xMax + 1e-9; x += xs) {
        ctx.beginPath(); ctx.moveTo(X(x), Y(yLo)); ctx.lineTo(X(x), Y(yHi)); ctx.stroke();
        if (X(x) < r.x + r.w - 70) text(ctx, `${+x.toFixed(1)}`, X(x), r.y + r.h - 12, C.axis, 12, 'center');
      }
      text(ctx, xLab, r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
      text(ctx, title, r.x + 8, r.y + 14, col, 13, 'left', 'middle', 'bold ');
      // 靜止區底色
      ctx.fillStyle = 'rgba(148,163,184,.16)';
      for (let i = 0; i <= n; i++) {
        if (!pts[i].st || (i > 0 && pts[i - 1].st)) continue;
        let j = i; while (j < n && pts[j + 1].st) j++;
        const x0 = i > 0 ? (pts[i - 1].x + pts[i].x) / 2 : 0, x1 = j < n ? (pts[j].x + pts[j + 1].x) / 2 : xMax;
        ctx.fillRect(X(x0), Y(yHi), Math.max(2, X(x1) - X(x0)), Y(yLo) - Y(yHi));
      }
      if (yLo < 0) { ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(xMax), Y(0)); ctx.stroke(); }
      return { X, Y };
    };
    const line = (X, Y, key, col, w = 2.4, dash = null) => {
      ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      pts.forEach((p, i) => { const v = typeof key === 'function' ? key(p) : p[key]; if (i === 0) ctx.moveTo(X(p.x), Y(v)); else ctx.lineTo(X(p.x), Y(v)); });
      ctx.stroke(); ctx.restore();
    };
    const dot = (X, Y, x, y, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); };
    // a 圖
    let aLo = Math.min(0, ...pts.map(p => p.a)), aHi = Math.max(0.5, ...pts.map(p => p.a));
    if (!isC) { aHi = Math.max(aHi, P.mode === 'atwood' || P.mode === 'table' ? G : aHi); }
    const padA = (aHi - aLo) * 0.08; aLo = aLo < 0 ? aLo - padA : 0; aHi += padA;
    const A = frame(ra, aLo, aHi, isC ? 'a（m/s²）對 F' : 'a（m/s²）對 m₂', C.a);
    if (!isC && aHi > G) {
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(A.X(0), A.Y(G)); ctx.lineTo(A.X(xMax), A.Y(G)); ctx.stroke(); ctx.restore();
      text(ctx, 'g（m₂ 很大時的極限）', A.X(xMax) - 4, A.Y(G) - 10, C.axis, 13, 'right');
    }
    line(A.X, A.Y, 'a', C.a, 2.6);
    dot(A.X, A.Y, xCur, S.a, C.a);
    // T 圖
    let tHi = 1;
    for (const p of pts) tHi = Math.max(tHi, p.T, isC ? 0 : 0);
    if (isC) tHi = Math.max(tHi, xMax * 0.5); else tHi = Math.max(tHi, Math.min(xMax * G, tHi * 1.6));
    tHi *= 1.1;
    const Tt = frame(rt, 0, tHi, isC ? '接觸力 P（N）對 F' : '張力 T（N）對 m₂', C.T);
    if (isC) {
      line(Tt.X, Tt.Y, p => p.x * P.m2 / (P.m1 + P.m2), C.axis, 1.4, [5, 4]);
      text(ctx, 'm₂F/(m₁+m₂)', Tt.X(xMax * 0.72), Tt.Y(xMax * 0.72 * P.m2 / (P.m1 + P.m2)) - 18, C.axis, 13, 'right');
    } else {
      const top = Math.min(xMax, tHi / G);
      ctx.save(); ctx.setLineDash([6, 4]); ctx.strokeStyle = C.W; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(Tt.X(0), Tt.Y(0)); ctx.lineTo(Tt.X(top), Tt.Y(top * G)); ctx.stroke(); ctx.restore();
      const lx = Math.min(top * 0.6, xMax * 0.55);
      labelBox(ctx, 'm₂g', Tt.X(lx) - 8, Tt.Y(lx * G) - 12, C.W, 'right');
      // 阿特午機：m₂ = m₁ 時 T = m₂g
      if (P.mode === 'atwood' && 2 * P.m1 * G < tHi) {
        ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(Tt.X(0), Tt.Y(2 * P.m1 * G)); ctx.lineTo(Tt.X(xMax), Tt.Y(2 * P.m1 * G)); ctx.stroke(); ctx.restore();
        text(ctx, 'm₂ 很大時 T → 2m₁g', Tt.X(xMax) - 4, Tt.Y(2 * P.m1 * G) - 12, C.axis, 13, 'right');
      }
    }
    line(Tt.X, Tt.Y, 'T', C.T, 2.6);
    dot(Tt.X, Tt.Y, xCur, S.T, C.T);
  }

  function syncVisibility(api) {
    const mode = api.$('connected-mode').value;
    document.querySelectorAll('#panel-connected [data-modes]').forEach(el => { el.hidden = !el.dataset.modes.split(' ').includes(mode); });
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>連體運動與繩張力</h2>
  <p class="module-copy">用繩子或互相接觸連在一起的物體有相同的加速度大小。先把整個系統看成一體求 <span data-latex="a=\dfrac{\text{驅動力}-\text{阻力}}{m_1+m_2}"></span>，再隔離其中一個物體求張力 T 或接觸力 P。理想繩：質量不計、不可伸長；滑輪無質量、無摩擦。</p></div>
  <div class="legend" aria-label="連體運動圖例">
    <span class="red"><i class="dot"></i>重力</span>
    <span><i class="dot" style="background:#0d9488"></i>正向力 N</span>
    <span class="blue"><i class="dot"></i>張力 T／接觸力 P</span>
    <span class="orange"><i class="dot"></i>摩擦力 f</span>
    <span><i class="dot" style="background:#334155"></i>外力 F</span>
    <span class="purple"><i class="dot"></i>加速度 a</span>
    <span class="green"><i class="dot"></i>速度 v</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="connected-b1">加速度<small></small></div>
  <div class="badge" id="connected-b2">張力<small></small></div>
  <div class="badge" id="connected-b3">判斷<small></small></div>
  <div class="badge" id="connected-b4">比較<small></small></div>
</div>
<div class="plot-wrap"><canvas id="connected-canvas" role="img" aria-label="連體運動：系統動畫、每個物體的自由體圖，以及加速度與張力對質量（或外力）的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="connected-mode">情境</label>
    <select id="connected-mode"><option value="table" selected>桌面木塊＋懸掛物</option><option value="atwood">阿特午機</option><option value="contact">兩木塊接觸、F 推動</option><option value="incline">斜面木塊＋懸掛物</option></select></div>
  <div class="control"><label for="connected-m1">m₁：<span id="connected-m1-out">2.0 kg</span></label>
    <input id="connected-m1" type="range" min="0.5" max="10" step="0.1" value="2"></div>
  <div class="control"><label for="connected-m2">m₂：<span id="connected-m2-out">1.0 kg</span></label>
    <input id="connected-m2" type="range" min="0.1" max="10" step="0.1" value="1"></div>
  <div class="control" data-modes="contact"><label for="connected-F">推力 F：<span id="connected-F-out">20 N</span></label>
    <input id="connected-F" type="range" min="0" max="60" step="0.5" value="20"></div>
  <div class="control" data-modes="incline"><label for="connected-angle">斜角 θ：<span id="connected-angle-out">30°</span></label>
    <input id="connected-angle" type="range" min="0" max="60" step="0.5" value="30"></div>
  <div class="control" data-modes="table contact incline"><label for="connected-us">靜摩擦係數 μs：<span id="connected-us-out">0.30</span></label>
    <input id="connected-us" type="range" min="0" max="1" step="0.01" value="0.3"></div>
  <div class="control" data-modes="table contact incline"><label for="connected-uk">動摩擦係數 μk：<span id="connected-uk-out">0.20</span></label>
    <input id="connected-uk" type="range" min="0" max="1" step="0.01" value="0.2"></div>
  <div class="control"><label for="connected-speed">播放速度：<span id="connected-speed-out">1.00x</span></label>
    <input id="connected-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="connected-p-table">桌面拖動</button>
  <button type="button" class="preset" id="connected-p-atwood">阿特午機</button>
  <button type="button" class="preset" id="connected-p-contact">接觸推動</button>
  <button type="button" class="preset" id="connected-p-still">斜面靜止</button>
  <button type="button" class="preset" id="connected-p-down">斜面下滑</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="connected-motion" checked>顯示加速度箭頭</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先做「整體法」：繩子張力是系統內力，會互相抵消，所以 <span data-latex="(m_1+m_2)a=m_2g-\mu_km_1g"></span>；再做「隔離法」：只看 m₂，<span data-latex="m_2g-T=m_2a"></span>，得到 <span data-latex="T=m_2(g-a)"></span>。拖動 m₂ 滑桿，看右下圖的藍線一直在紅色虛線 m₂g 下方。</p>
  <p><strong>強調：</strong>懸掛物加速下降時 T &lt; m₂g（不是 T = m₂g），只有靜止或等速時才相等；阿特午機中較輕的一側加速上升，T 大於它的重量。接觸推動時 <span data-latex="P=\dfrac{m_2}{m_1+m_2}F"></span>，與摩擦係數無關（兩塊的 μ 相同時）。斜面情境要先比較 m₂g 與 m₁g sinθ 決定運動方向，再看差值是否超過最大靜摩擦。</p>
</section>
<style>#connected-canvas{height:min(76vh,640px);min-height:580px}
@media (max-width:760px){#connected-canvas{height:1060px;min-height:1020px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      // [mode, m1, m2, F, θ, μs, μk]
      const presets = {
        'connected-p-table': ['table', 2, 1, 20, 30, 0.3, 0.2],
        'connected-p-atwood': ['atwood', 1, 1.5, 20, 30, 0.3, 0.2],
        'connected-p-contact': ['contact', 2, 1, 20, 30, 0.3, 0.2],
        'connected-p-still': ['incline', 4, 2.5, 20, 30, 0.3, 0.2],
        'connected-p-down': ['incline', 5, 1, 20, 40, 0.3, 0.2]
      };
      const ids = ['connected-mode', 'connected-m1', 'connected-m2', 'connected-F', 'connected-angle', 'connected-us', 'connected-uk'];
      const mark = id => document.querySelectorAll('#panel-connected .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { ids.forEach((k, i) => set(k, vals[i])); mark(id); syncVisibility(api); anim.key = ''; api.redraw(); });
      }
      for (const id of ids) api.$(id).addEventListener('input', () => mark(null));
      api.$('connected-mode').addEventListener('change', () => { syncVisibility(api); mark(null); });
      api.$('connected-us').addEventListener('input', () => { if (api.number('connected-uk') > api.number('connected-us')) set('connected-uk', api.number('connected-us')); });
      api.$('connected-uk').addEventListener('input', () => { if (api.number('connected-uk') > api.number('connected-us')) set('connected-us', api.number('connected-uk')); });
      syncVisibility(api);
    },

    playback(api) { return api.number('connected-speed'); },

    reset() { anim = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const S = solve(P, P.mode === 'contact' ? P.F : P.m2);
      const now = api.time;
      if (now < lastApiTime) anim.key = '';
      lastApiTime = now;
      if (anim.key !== P.key) anim = { key: P.key, tStart: now };
      // 動畫：從靜止等加速度走完 SMAX（m），frac = 已走的比例
      const SMAX = 1.0;
      const tEnd = S.st || Math.abs(S.a) < 1e-6 ? 2 : Math.min(TMAX, Math.sqrt(2 * SMAX / Math.abs(S.a)));
      const t = Math.min((now - anim.tStart) % (tEnd + HOLD), tEnd);
      const sNow = 0.5 * Math.abs(S.a) * t * t;
      const frac = S.st ? 0 : Math.min(1, sNow / Math.max(1e-9, 0.5 * Math.abs(S.a) * tEnd * tEnd));
      const vNow = S.a * t;

      api.setText('connected-m1-out', `${P.m1.toFixed(1)} kg`);
      api.setText('connected-m2-out', `${P.m2.toFixed(1)} kg`);
      api.setText('connected-F-out', `${P.F.toFixed(1)} N`);
      api.setText('connected-angle-out', `${P.th.toFixed(1)}°`);
      api.setText('connected-us-out', P.us.toFixed(2));
      api.setText('connected-uk-out', P.uk.toFixed(2));
      api.setText('connected-speed-out', `${api.number('connected-speed').toFixed(2)}x`);

      const M = P.m1 + P.m2, m2g = P.m2 * G;
      const b = (id, html) => { api.$(id).innerHTML = html; };
      if (P.mode === 'table') {
        b('connected-b1', `a = ${num(S.a)} m/s²<small>${S.st ? '靜止' : api.math('a=\\dfrac{m_2g-\\mu_km_1g}{m_1+m_2}')}</small>`);
        b('connected-b2', `T = ${S.T.toFixed(2)} N<small>${api.math('T=m_2(g-a)')}</small>`);
        b('connected-b3', `${S.st ? '靜止' : '會動'}<small>m₂g = ${m2g.toFixed(2)} N ${S.st ? '≤' : '>'} μs m₁g = ${(P.us * P.m1 * G).toFixed(2)} N</small>`);
      } else if (P.mode === 'atwood') {
        b('connected-b1', `a = ${num(S.a)} m/s²<small>${api.math('a=\\dfrac{(m_2-m_1)g}{m_1+m_2}')}（m₂ 向下為正）</small>`);
        b('connected-b2', `T = ${S.T.toFixed(2)} N<small>${api.math('T=\\dfrac{2m_1m_2g}{m_1+m_2}')}</small>`);
        b('connected-b3', `${S.st ? '平衡' : S.a > 0 ? 'm₂ 較重，向下加速' : 'm₁ 較重，m₂ 向上加速'}<small>合力 = |m₂ − m₁|g = ${Math.abs(P.m2 - P.m1) * G < 1e-9 ? '0' : (Math.abs(P.m2 - P.m1) * G).toFixed(2)} N</small>`);
      } else if (P.mode === 'contact') {
        b('connected-b1', `a = ${num(S.a)} m/s²<small>${S.st ? '靜止' : api.math('a=\\dfrac{F-\\mu_k(m_1+m_2)g}{m_1+m_2}')}</small>`);
        b('connected-b2', `接觸力 P = ${S.T.toFixed(2)} N<small>${S.st ? '靜止時假設 m₁ 的靜摩擦先用完' : api.math('P=\\dfrac{m_2F}{m_1+m_2}')}</small>`);
        b('connected-b3', `${S.st ? '推不動' : '推得動'}<small>F = ${P.F.toFixed(1)} N ${S.st ? '≤' : '>'} μs(m₁+m₂)g = ${(P.us * M * G).toFixed(2)} N</small>`);
      } else {
        const D = S.D, fsm = P.us * S.N1;
        const formula = S.st ? '靜止' : api.math(S.a > 0 ? 'a=\\dfrac{m_2g-m_1g\\sin\\theta-f}{m_1+m_2}' : 'a=\\dfrac{m_2g-m_1g\\sin\\theta+f}{m_1+m_2}');
        b('connected-b1', `a = ${num(S.a)} m/s²<small>${formula}，f = μk m₁g cosθ（m₂ 向下為正）</small>`);
        b('connected-b2', `T = ${S.T.toFixed(2)} N<small>${api.math('T=m_2(g-a)')}</small>`);
        b('connected-b3', `${S.st ? '靜止' : S.a > 0 ? 'm₁ 上滑' : 'm₁ 下滑'}<small>|m₂g − m₁g sinθ| = ${Math.abs(D).toFixed(2)} N ${S.st ? '≤' : '>'} μs m₁g cosθ = ${fsm.toFixed(2)} N</small>`);
      }
      if (P.mode === 'contact') {
        b('connected-b4', `P ÷ F = ${P.F > 0 ? (S.T / P.F).toFixed(3) : '—'}<small>${S.st ? '靜止時另計' : `= m₂/(m₁+m₂) = ${(P.m2 / M).toFixed(3)}，與 μ 無關`}</small>`);
      } else {
        const cmp = S.T < m2g - 1e-6 ? '<' : S.T > m2g + 1e-6 ? '>' : '=';
        const why = cmp === '<' ? 'm₂ 加速向下' : cmp === '>' ? 'm₂ 加速向上' : '合力為零';
        b('connected-b4', `T ${cmp} m₂g = ${m2g.toFixed(2)} N<small>${why}：${api.math('m_2g-T=m_2a')}</small>`);
      }

      const { ctx, w, h } = api.resizeCanvas(api.$('connected-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, fbd, ga, gt;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 320 };
        fbd = { x: 6, y: scene.y + scene.h + 8, w: w - 12, h: 250 };
        const gy = fbd.y + fbd.h + 8, gh = (h - gy - 16) / 2;
        ga = { x: 6, y: gy, w: w - 12, h: gh };
        gt = { x: 6, y: gy + gh + 8, w: w - 12, h: gh };
      } else {
        const sw = Math.round(w * 0.58);
        scene = { x: 8, y: 8, w: sw, h: Math.round(h * 0.56) };
        fbd = { x: 8, y: scene.y + scene.h + 10, w: sw, h: h - scene.h - 26 };
        const gx = sw + 22, gw = w - gx - 8, gh = (h - 26) / 2;
        ga = { x: gx, y: 8, w: gw, h: gh };
        gt = { x: gx, y: 18 + gh, w: gw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, S, frac, vNow, scene, compact);
      ctx.restore();
      drawFBD(api, ctx, P, S, fbd, compact);
      drawGraphs(ctx, P, S, ga, gt, compact);
    }
  };
})();
