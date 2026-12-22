// 拋體運動。
// 理想拋體（忽略空氣阻力）：水平方向等速 x = v₀cosθ·t；鉛直方向等加速度 y = h + v₀sinθ·t − ½gt²，v_y = v₀sinθ − gt。
//   飛行時間 T = [v₀sinθ + √(v₀²sin²θ + 2gh)] / g（h = 0 時化簡為 2v₀sinθ/g），射程 R = v₀cosθ·T，最大高度 H = h + v₀²sin²θ/(2g)。
// 對照軌跡（灰色虛線，與主球同時出發）：互餘角 90° − θ、同高度自由落下、地球 g = 9.8、空氣阻力模型。
// 空氣阻力只是示意模型：a = −g ŷ − k|v|v（阻力與速率平方成正比），k = 0.010 m⁻¹，以 RK4 數值積分。
(() => {
  const ID = 'projectile';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { pos: '#2563eb', v: '#15803d', vComp: '#16a34a', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ball: '#334155', ghost: '#64748b', ground: '#cbd5e1' };
  const DRAG_K = 0.010;   // 1/m，空氣阻力模型係數（a_drag = k v²）
  const HOLD = 1.4;       // 落地後停留的秒數，之後重新發射

  let state = { key: '', tStart: 0 };
  let lastApiTime = 0;
  let cache = { key: '', P: null };

  // ---------- 物理 ----------
  function idealTrajectory(v0, thDeg, h0, g) {
    const th = thDeg * Math.PI / 180;
    const vx = v0 * Math.cos(th), vy0 = v0 * Math.sin(th);
    const T = (vy0 + Math.sqrt(vy0 * vy0 + 2 * g * h0)) / g;
    const tTop = Math.max(0, vy0 / g);
    return {
      kind: 'ideal', thDeg, g, T, tTop,
      R: vx * T, H: h0 + (vy0 > 0 ? vy0 * vy0 / (2 * g) : 0),
      vLand: Math.hypot(vx, vy0 - g * T),
      at(t) { const u = Math.max(0, Math.min(t, T)); return { x: vx * u, y: Math.max(0, h0 + vy0 * u - 0.5 * g * u * u), vx, vy: vy0 - g * u }; }
    };
  }
  function dropTrajectory(h0, g) {
    const T = Math.sqrt(2 * h0 / g);
    return {
      kind: 'drop', T, tTop: 0, R: 0, H: h0, vLand: g * T,
      at(t) { const u = Math.max(0, Math.min(t, T)); return { x: 0, y: Math.max(0, h0 - 0.5 * g * u * u), vx: 0, vy: -g * u }; }
    };
  }
  // 空氣阻力模型：RK4 積分到落地，以線性內插取樣
  function dragTrajectory(v0, thDeg, h0, g, Tideal) {
    const th = thDeg * Math.PI / 180;
    const f = s => { const sp = Math.hypot(s[2], s[3]); return [s[2], s[3], -DRAG_K * sp * s[2], -g - DRAG_K * sp * s[3]]; };
    const dt = Math.max(1e-3, Tideal / 1500);
    let s = [0, h0, v0 * Math.cos(th), v0 * Math.sin(th)];
    const pts = [{ t: 0, x: s[0], y: s[1], vx: s[2], vy: s[3] }];
    let H = h0, tTop = 0;
    for (let i = 0; i < 20000; i += 1) {
      const k1 = f(s), k2 = f(s.map((q, j) => q + dt / 2 * k1[j])), k3 = f(s.map((q, j) => q + dt / 2 * k2[j])), k4 = f(s.map((q, j) => q + dt * k3[j]));
      const n = s.map((q, j) => q + dt / 6 * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
      const t = (i + 1) * dt;
      if (n[1] < 0) {                       // 落地：線性內插到 y = 0
        const fr = s[1] / (s[1] - n[1]);
        const land = s.map((q, j) => q + (n[j] - q) * fr);
        pts.push({ t: t - dt + fr * dt, x: land[0], y: 0, vx: land[2], vy: land[3] });
        break;
      }
      s = n;
      if (s[1] > H) { H = s[1]; tTop = t; }
      pts.push({ t, x: s[0], y: s[1], vx: s[2], vy: s[3] });
    }
    const last = pts[pts.length - 1];
    return {
      kind: 'drag', T: last.t, tTop, R: last.x, H, vLand: Math.hypot(last.vx, last.vy),
      at(t) {
        const u = Math.max(0, Math.min(t, last.t)) / dt;
        const i = Math.min(pts.length - 2, Math.floor(u));
        if (i < 0) return { ...pts[0] };
        const a = pts[i], b = pts[i + 1], q = Math.max(0, Math.min(1, (t - a.t) / Math.max(1e-9, b.t - a.t)));
        return { x: a.x + (b.x - a.x) * q, y: a.y + (b.y - a.y) * q, vx: a.vx + (b.vx - a.vx) * q, vy: a.vy + (b.vy - a.vy) * q };
      }
    };
  }

  function readParams(api) {
    const P = { v0: api.number('projectile-v0'), th: api.number('projectile-angle'), h0: api.number('projectile-h'), g: api.number('projectile-g'), ghost: api.$('projectile-ghost').value };
    P.key = [P.v0, P.th, P.h0, P.g, P.ghost].join('|');
    if (cache.key === P.key) return cache.P;
    P.main = idealTrajectory(P.v0, P.th, P.h0, P.g);
    P.other = null;
    if (P.ghost === 'comp') { P.other = idealTrajectory(P.v0, 90 - P.th, P.h0, P.g); P.otherName = `互餘角 ${(90 - P.th).toFixed(0)}°`; }
    if (P.ghost === 'drop' && P.h0 > 0) { P.other = dropTrajectory(P.h0, P.g); P.otherName = '自由落下'; }
    if (P.ghost === 'earth') { P.other = idealTrajectory(P.v0, P.th, P.h0, 9.8); P.otherName = '地球 g = 9.8'; }
    if (P.ghost === 'drag') { P.other = dragTrajectory(P.v0, P.th, P.h0, P.g, P.main.T); P.otherName = '有空氣阻力（模型）'; }
    P.Tmax = Math.max(P.main.T, P.other ? P.other.T : 0, 0.2);
    cache = { key: P.key, P };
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
  function tag(ctx, s, x, y, color, align = 'left') {   // 白底小標籤（13px）
    ctx.font = `bold 13px ${FONT}`;
    const wd = ctx.measureText(s).width + 12;
    const left = align === 'right' ? x - wd : align === 'center' ? x - wd / 2 : x;
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(left, y - 10, wd, 20);
    text(ctx, s, left + 6, y, color, 13, 'left', 'middle', 'bold ');
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-9, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function strobeStep(T) {   // 頻閃間隔：約 10 個點
    const opts = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5];
    return opts.find(o => T / o <= 12) || 5;
  }
  function dot(ctx, x, y, r, fill, stroke) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.6; ctx.stroke(); }
  }
  function fmt(v, d = 2) { return `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}`; }

  // ---------- 場景 ----------
  function drawScene(api, ctx, P, tl, r, compact) {
    const showStrobe = api.$('projectile-strobe').checked;
    const showVec = api.$('projectile-vectors').checked;
    const showShadow = api.$('projectile-shadow').checked;
    const trajs = [P.main].concat(P.other ? [P.other] : []);
    const xMax = Math.max(1, ...trajs.map(q => q.R));
    const yMax = Math.max(1, ...trajs.map(q => q.H));
    // 等比例座標（x、y 同一個 px/m），軌跡形狀與角度才是真的
    const axisX = r.x + (compact ? 40 : 52);
    const x0 = axisX + (compact ? 30 : 44);
    const ground = r.y + r.h - (compact ? 30 : 36);
    const top = r.y + (compact ? 66 : 66);
    const right = r.x + r.w - (compact ? 14 : 24);
    const s = Math.min((right - x0) / xMax, (ground - top) / yMax);
    const X = x => x0 + s * x, Y = y => ground - s * y;

    // 格線
    const step = niceStep(Math.max((right - x0) / s, (ground - top) / s), compact ? 5 : 8);
    ctx.save();
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let x = step; X(x) <= right; x += step) { ctx.beginPath(); ctx.moveTo(Math.round(X(x)) + 0.5, ground); ctx.lineTo(Math.round(X(x)) + 0.5, top - 4); ctx.stroke(); }
    for (let y = step; Y(y) >= top - 4; y += step) { ctx.beginPath(); ctx.moveTo(axisX, Math.round(Y(y)) + 0.5); ctx.lineTo(right, Math.round(Y(y)) + 0.5); ctx.stroke(); }
    ctx.restore();
    // 地面（x 軸）與 y 軸
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(r.x, ground, r.w, 6);
    ctx.strokeStyle = C.axis; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(axisX, ground); ctx.lineTo(right + 6, ground); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(axisX, ground); ctx.lineTo(axisX, top - 8); ctx.stroke();
    for (let x = 0; X(x) <= right - 54; x += step) text(ctx, `${+x.toFixed(2)}`, X(x), ground + 15, C.axis, 12, 'center');
    for (let y = step; Y(y) >= top - 4; y += step) text(ctx, `${+y.toFixed(2)}`, axisX - 6, Y(y), C.axis, 12, 'right');
    text(ctx, 'x（m）', right + 4, ground + 15, C.axis, 13, 'right');
    text(ctx, 'y（m）', axisX + 6, top - 16, C.axis, 13, 'left');

    // 發射臺（h > 0）
    if (P.h0 > 0) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x0 - 26, Y(P.h0) + 8, 18, ground - Y(P.h0) - 8);
      ctx.fillRect(x0 - 30, Y(P.h0) + 8, 26, 5);
      tag(ctx, `h = ${P.h0.toFixed(1)} m`, x0 + 8, Y(P.h0 * 0.45), C.axis);
    }

    // 完整軌跡（淡色）
    const path = (q, color, dash, width, alpha) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= 160; i += 1) { const p = q.at(q.T * i / 160); if (i) ctx.lineTo(X(p.x), Y(p.y)); else ctx.moveTo(X(p.x), Y(p.y)); }
      ctx.stroke(); ctx.restore();
    };
    if (P.other) path(P.other, C.ghost, [7, 6], 1.8, 0.9);
    path(P.main, C.ball, [], 2, 0.22);
    // 走過的軌跡（實線）
    const tMain = Math.min(tl, P.main.T);
    ctx.save(); ctx.strokeStyle = C.ball; ctx.lineWidth = 2.4; ctx.beginPath();
    for (let i = 0; i <= 120; i += 1) { const p = P.main.at(tMain * i / 120); if (i) ctx.lineTo(X(p.x), Y(p.y)); else ctx.moveTo(X(p.x), Y(p.y)); }
    ctx.stroke(); ctx.restore();

    // 最高點標示
    if (P.main.tTop > 0 && P.main.R > 0) {
      const p = P.main.at(P.main.tTop);
      api.strokeSegment(ctx, { x: X(p.x), y: Y(p.y) }, { x: X(p.x), y: ground }, '#94a3b8', 1, [3, 4]);
    }

    // 等時頻閃點：水平間距相等、鉛直間距越近最高點越小
    const dts = strobeStep(P.main.T);
    if (showStrobe) {
      for (let t = 0; t <= tMain + 1e-9; t += dts) {
        const p = P.main.at(t);
        dot(ctx, X(p.x), Y(p.y), 5.5, 'rgba(51,65,85,.35)', 'rgba(51,65,85,.7)');
        if (showShadow) {
          dot(ctx, X(p.x), ground, 3.2, 'rgba(37,99,235,.55)');
          dot(ctx, axisX, Y(p.y), 3.2, 'rgba(37,99,235,.55)');
        }
      }
      if (P.other) {
        const tO = Math.min(tl, P.other.T);
        for (let t = 0; t <= tO + 1e-9; t += dts) { const p = P.other.at(t); dot(ctx, X(p.x), Y(p.y), 4.5, null, 'rgba(100,116,139,.6)'); }
      }
    }

    // 對照球（空心）
    const cur = P.main.at(tl);
    if (P.other) {
      const o = P.other.at(tl);
      if (P.ghost === 'drop') api.strokeSegment(ctx, { x: X(o.x), y: Y(o.y) }, { x: X(cur.x), y: Y(cur.y) }, '#94a3b8', 1.2, [4, 4]);
      dot(ctx, X(o.x), Y(o.y), 9, '#ffffff', C.ghost);
      ctx.save(); ctx.setLineDash([3, 3]); dot(ctx, X(o.x), Y(o.y), 9, null, C.ghost); ctx.restore();
    }

    // 影子（投影）：x 方向等速、y 方向像鉛直上拋
    if (showShadow) {
      api.strokeSegment(ctx, { x: X(cur.x), y: Y(cur.y) }, { x: X(cur.x), y: ground }, C.pos, 1, [2, 4], 0.7);
      api.strokeSegment(ctx, { x: X(cur.x), y: Y(cur.y) }, { x: axisX, y: Y(cur.y) }, C.pos, 1, [2, 4], 0.7);
      dot(ctx, X(cur.x), ground, 6, C.pos);
      dot(ctx, axisX, Y(cur.y), 6, C.pos);
    }

    // 主球
    dot(ctx, X(cur.x), Y(cur.y), 9, C.ball);

    // 速度向量與分量
    if (showVec && tl < P.main.T) {   // 落地後不再畫速度
      const vRef = Math.max(P.main.vLand, P.v0, 1e-6);
      const k = (compact ? 62 : 92) / vRef;
      const bx = X(cur.x), by = Y(cur.y);
      const ex = bx + cur.vx * k, ey = by - cur.vy * k;
      if (Math.abs(cur.vx * k) > 3 && Math.abs(cur.vy * k) > 3) {
        api.strokeSegment(ctx, { x: ex, y: by }, { x: ex, y: ey }, C.vComp, 1, [3, 3], 0.6);
        api.strokeSegment(ctx, { x: bx, y: ey }, { x: ex, y: ey }, C.vComp, 1, [3, 3], 0.6);
      }
      if (Math.abs(cur.vx * k) > 5) { api.drawArrow(ctx, bx, by, ex, by, C.vComp, 0.85); text(ctx, 'vx', ex + (cur.vx > 0 ? 5 : -5), by + 12, C.vComp, 13, cur.vx > 0 ? 'left' : 'right', 'middle', 'bold '); }
      if (Math.abs(cur.vy * k) > 5) { api.drawArrow(ctx, bx, by, bx, ey, C.vComp, 0.85); text(ctx, 'vy', bx - 8, ey + (cur.vy > 0 ? 6 : -6), C.vComp, 13, 'right', 'middle', 'bold '); }
      if (Math.hypot(cur.vx, cur.vy) * k > 5) { api.drawArrow(ctx, bx, by, ex, ey, C.v, 1.25); text(ctx, 'v', ex + 7, ey - 7, C.v, 15, 'left', 'middle', 'bold '); }
    }

    // 標籤
    const lines = [];
    if (showStrobe) lines.push([`頻閃間隔 Δt = ${dts} s`, C.ball]);
    if (P.other) {
      const o = P.other;
      if (P.ghost === 'drop') lines.push([`虛線球：自由落下 T = ${o.T.toFixed(2)} s${Math.abs(o.T - P.main.T) < 1e-6 ? '，與平拋同時落地' : ''}`, C.ghost]);
      else lines.push([`虛線：${P.otherName}　R = ${o.R.toFixed(1)} m，T = ${o.T.toFixed(2)} s`, C.ghost]);
    }
    if (P.ghost === 'drop' && P.h0 <= 0) lines.push(['自由落下對照需要發射高度 h > 0', C.axis]);
    if (P.ghost === 'comp' && P.h0 > 0) lines.push(['有發射高度時互餘角射程不再相等', C.axis]);
    if (P.ghost === 'drag') lines.push([`阻力模型 a = −k|v|v，k = ${DRAG_K.toFixed(3)} m⁻¹（示意）`, C.axis]);
    lines.forEach(([s0, col], i) => tag(ctx, s0, compact ? r.x + 2 : x0 + 4, r.y + 12 + i * 22, col));
    if (tl >= P.main.T && P.main.T > 0) tag(ctx, '落地', X(P.main.R), ground - 30, C.ink, 'center');
  }

  // ---------- 圖：x–t、y–t、vy–t ----------
  function drawGraphs(ctx, P, tl, area, compact) {
    const gap = compact ? 8 : 12;
    const ph = (area.h - 2 * gap - 18) / 3;
    const TM = P.Tmax * 1.04;
    const vMax = Math.max(P.main.vLand, P.v0, P.other ? P.other.vLand : 0) * 1.1;
    const xMax = Math.max(P.main.R, P.other ? P.other.R : 0, 1e-3) * 1.1;
    const yMax = Math.max(P.main.H, P.other ? P.other.H : 0, 1e-3) * 1.15;
    const rows = [
      { name: 'x（m）', get: p => p.x, lo: 0, hi: xMax, color: C.pos, val: p => p.x },
      { name: 'y（m）', get: p => p.y, lo: 0, hi: yMax, color: C.pos, val: p => p.y },
      { name: 'vy（m/s）', get: p => p.vy, lo: -vMax, hi: vMax, color: C.v, val: p => p.vy }
    ];
    const lw = compact ? 0 : 0;
    const gx = area.x + lw, gw = area.w - lw;
    const TX = t => gx + gw * t / TM;
    const step = niceStep(TM, compact ? 4 : 6);
    const cur = P.main.at(tl);
    rows.forEach((row, i) => {
      const r = { x: gx, y: area.y + i * (ph + gap), w: gw, h: ph };
      ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      ctx.strokeStyle = C.grid;
      for (let t = step; t < TM; t += step) { const x = Math.round(TX(t)) + 0.5; ctx.beginPath(); ctx.moveTo(x, r.y + 1); ctx.lineTo(x, r.y + r.h - 1); ctx.stroke(); }
      const Y = v => r.y + r.h - 4 - (r.h - 8) * (v - row.lo) / (row.hi - row.lo);
      if (row.lo < 0) { ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(r.x, Y(0)); ctx.lineTo(r.x + r.w, Y(0)); ctx.stroke(); }
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      const curve = (q, tEnd, color, dash, width, alpha, get) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha; ctx.setLineDash(dash);
        ctx.beginPath();
        const n = 120;
        for (let k = 0; k <= n; k += 1) { const t = tEnd * k / n; const y = Y(get(q.at(t))); if (k) ctx.lineTo(TX(t), y); else ctx.moveTo(TX(t), y); }
        ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]);
      };
      if (P.other) curve(P.other, P.other.T, C.ghost, [6, 5], 1.8, 0.9, row.get);
      // vy 圖上加 vx（定值）的虛線，對比「水平等速、鉛直等加速」
      if (i === 2) {
        ctx.strokeStyle = C.vComp; ctx.globalAlpha = 0.55; ctx.setLineDash([2, 4]); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(TX(0), Y(cur.vx)); ctx.lineTo(TX(P.main.T), Y(cur.vx)); ctx.stroke();
        ctx.globalAlpha = 1; ctx.setLineDash([]);
      }
      curve(P.main, P.main.T, row.color, [], 2.2, 0.25, row.get);
      curve(P.main, Math.min(tl, P.main.T), row.color, [], 2.6, 1, row.get);
      // 最高點：vy = 0
      if (P.main.tTop > 0 && P.main.tTop < P.main.T) {
        ctx.strokeStyle = 'rgba(100,116,139,.6)'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(TX(P.main.tTop), r.y + 1); ctx.lineTo(TX(P.main.tTop), r.y + r.h - 1); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
      dot(ctx, TX(Math.min(tl, P.main.T)), Y(row.get(cur)), 4.5, row.color);
      const v = row.val(cur);
      const label = `${row.name}　${fmt(v, Math.abs(v) < 10 ? 2 : 1)}`;
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.fillRect(r.x + 3, r.y + 3, ctx.measureText(label).width + 10, 19);
      text(ctx, label, r.x + 8, r.y + 13, row.color, 13, 'left', 'middle', 'bold ');
      if (i === 2 && !compact) text(ctx, 'vx（定值）', r.x + r.w - 6, Y(cur.vx) - 9, C.vComp, 13, 'right');
      if (i === 2 && P.main.tTop > 0 && P.main.tTop < P.main.T) text(ctx, '最高點 vy = 0', TX(P.main.tTop) + 4, r.y + r.h - 10, C.axis, 12, 'left');
    });
    // 時間游標與時間軸
    const bottom = area.y + 3 * ph + 2 * gap;
    const cx = TX(Math.min(tl, P.Tmax));
    ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(cx, area.y); ctx.lineTo(cx, bottom); ctx.stroke();
    for (let t = 0; t < TM - step * 0.4; t += step) if (TX(t) < gx + gw - 38) text(ctx, `${+t.toFixed(2)}`, TX(t), bottom + 10, C.axis, 12, 'center');
    text(ctx, 't（s）', gx + gw, bottom + 10, C.axis, 12, 'right');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>拋體運動</h2>
  <p class="module-copy">忽略空氣阻力時，拋體只受重力：水平方向不受力，做等速度運動；鉛直方向加速度為 <span data-latex="-g"></span>，和鉛直上拋一樣。兩個方向的運動互不影響，合起來就是拋物線。</p></div>
  <div class="legend" aria-label="拋體運動圖例">
    <span class="blue"><i class="dot"></i>位置與投影 x、y</span>
    <span class="green"><i class="dot"></i>速度 v 與分量</span>
    <span><i class="dot" style="background:#64748b"></i>對照軌跡（虛線）</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="projectile-b1">飛行時間<small></small></div>
  <div class="badge" id="projectile-b2">水平射程<small></small></div>
  <div class="badge" id="projectile-b3">最大高度<small></small></div>
  <div class="badge" id="projectile-b4">目前速率<small></small></div>
</div>
<div class="plot-wrap"><canvas id="projectile-canvas" role="img" aria-label="拋體動畫：軌跡、等時頻閃點、速度向量與水平和鉛直分量、球在 x 軸與 y 軸上的投影，旁邊是 x–t、y–t、vy–t 圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="projectile-v0">初速 v₀：<span id="projectile-v0-out">20 m/s</span></label>
    <input id="projectile-v0" type="range" min="2" max="40" step="0.5" value="20"></div>
  <div class="control"><label for="projectile-angle">仰角 θ：<span id="projectile-angle-out">60°</span></label>
    <input id="projectile-angle" type="range" min="0" max="90" step="1" value="60"></div>
  <div class="control"><label for="projectile-h">發射高度 h：<span id="projectile-h-out">0 m</span></label>
    <input id="projectile-h" type="range" min="0" max="40" step="0.5" value="0"></div>
  <div class="control"><label for="projectile-g">重力加速度 g：<span id="projectile-g-out">9.8 m/s²</span></label>
    <input id="projectile-g" type="range" min="1.6" max="20" step="0.02" value="9.8"></div>
  <div class="control"><label for="projectile-ghost">對照軌跡</label>
    <select id="projectile-ghost">
      <option value="none">不顯示</option>
      <option value="comp" selected>互餘角 90° − θ</option>
      <option value="drop">同高度自由落下</option>
      <option value="earth">地球上（g = 9.8）</option>
      <option value="drag">有空氣阻力（模型）</option>
    </select></div>
  <div class="control"><label for="projectile-speed">播放速度：<span id="projectile-speed-out">1.00x</span></label>
    <input id="projectile-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" id="projectile-p-45">45° 最遠</button>
  <button type="button" class="preset active" id="projectile-p-comp">互餘角（30°／60°）</button>
  <button type="button" class="preset" id="projectile-p-drop">水平拋射 vs 自由落下</button>
  <button type="button" class="preset" id="projectile-p-moon">月球上（g = 1.62）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="projectile-strobe" checked>顯示等時頻閃點</label>
  <label class="check"><input type="checkbox" id="projectile-vectors" checked>顯示速度 v 與分量 vx、vy</label>
  <label class="check"><input type="checkbox" id="projectile-shadow" checked>顯示在 x、y 軸上的投影</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先關掉其他東西只看頻閃點：相鄰兩點的水平距離都一樣（水平等速），鉛直距離越接近最高點越小（鉛直減速再加速）。打開投影：x 軸上的藍點等速前進，y 軸上的藍點就像鉛直上拋。綠色 vx 箭頭長度從頭到尾不變，只有 vy 在變，最高點 vy = 0 但 v ≠ 0。</p>
  <p><strong>強調：</strong>「互餘角」：同一初速下 30° 與 60° 在水平地面上落在同一點（<span data-latex="R=\frac{v_0^2\sin 2\theta}{g}"></span>，sin 2θ 相同），但 60° 飛得較高、較久；45° 射程最大。「水平拋射 vs 自由落下」：兩球每一瞬間都在同一高度，同時落地，水平速度不影響落地時間。月球上 g 約為地球的 1/6，同樣初速射程約 6 倍。空氣阻力選項只是示意模型（阻力 ∝ v²），真實情形還和球的形狀、大小有關。</p>
</section>
<style>#projectile-canvas{height:min(70vh,600px);min-height:500px}
@media (max-width:760px){#projectile-canvas{height:680px;min-height:640px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'projectile-p-45': () => { set('projectile-v0', 20); set('projectile-angle', 45); set('projectile-h', 0); set('projectile-g', 9.8); set('projectile-ghost', 'none'); },
        'projectile-p-comp': () => { set('projectile-v0', 20); set('projectile-angle', 60); set('projectile-h', 0); set('projectile-g', 9.8); set('projectile-ghost', 'comp'); },
        'projectile-p-drop': () => { set('projectile-v0', 10); set('projectile-angle', 0); set('projectile-h', 20); set('projectile-g', 9.8); set('projectile-ghost', 'drop'); },
        'projectile-p-moon': () => { set('projectile-v0', 10); set('projectile-angle', 45); set('projectile-h', 0); set('projectile-g', 1.62); set('projectile-ghost', 'earth'); }
      };
      const mark = id => document.querySelectorAll('#panel-projectile .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); mark(id); state.key = ''; api.redraw(); });
      }
      for (const id of ['projectile-v0', 'projectile-angle', 'projectile-h', 'projectile-g', 'projectile-ghost']) api.$(id).addEventListener('input', () => mark(null));
    },

    playback(api) { return api.number('projectile-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      const now = api.time;
      if (now < lastApiTime) state.key = '';
      lastApiTime = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };   // 參數改變：重新發射
      const period = P.Tmax + HOLD;
      const tl = Math.min((now - state.tStart) % period, P.Tmax);
      const cur = P.main.at(tl);

      api.setText('projectile-v0-out', `${P.v0.toFixed(1)} m/s`);
      api.setText('projectile-angle-out', `${P.th.toFixed(0)}°`);
      api.setText('projectile-h-out', `${P.h0.toFixed(1)} m`);
      api.setText('projectile-g-out', `${P.g.toFixed(2)} m/s²`);
      api.setText('projectile-speed-out', `${api.number('projectile-speed').toFixed(2)}x`);

      const M = P.main;
      const level = P.h0 === 0;
      api.$('projectile-b1').innerHTML = `飛行時間 T = ${M.T.toFixed(2)} s<small>${level ? api.math('T=\\dfrac{2v_0\\sin\\theta}{g}') : api.math('T=\\dfrac{v_0\\sin\\theta+\\sqrt{v_0^2\\sin^2\\theta+2gh}}{g}')}</small>`;
      api.$('projectile-b2').innerHTML = `水平射程 R = ${M.R.toFixed(1)} m<small>${level ? api.math('R=v_0\\cos\\theta\\cdot T=\\dfrac{v_0^2\\sin 2\\theta}{g}') : api.math('R=v_0\\cos\\theta\\cdot T')}</small>`;
      api.$('projectile-b3').innerHTML = `最大高度 H = ${M.H.toFixed(1)} m<small>${api.math(level ? 'H=\\dfrac{v_0^2\\sin^2\\theta}{2g}' : 'H=h+\\dfrac{v_0^2\\sin^2\\theta}{2g}')}　（離地）</small>`;
      api.$('projectile-b4').innerHTML = `目前速率 v = ${Math.hypot(cur.vx, cur.vy).toFixed(1)} m/s<small>t = ${tl.toFixed(2)} s：${api.math('v_x=v_0\\cos\\theta')} = ${cur.vx.toFixed(1)}（定值），${api.math('v_y=v_0\\sin\\theta-gt')} = ${fmt(cur.vy, 1)} m/s</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('projectile-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, gArea;
      if (compact) {
        // 場景高度依軌跡長寬比決定（等比例座標），多出的高度留給圖
        const trajs = [P.main].concat(P.other ? [P.other] : []);
        const xMax = Math.max(1, ...trajs.map(q => q.R)), yMax = Math.max(1, ...trajs.map(q => q.H));
        const need = (w - 12 - 84) * yMax / xMax + 90 + 12;
        scene = { x: 6, y: 6, w: w - 12, h: Math.round(Math.max(h * 0.4, Math.min(h * 0.58, need))) };
        gArea = { x: 10, y: scene.y + scene.h + 10, w: w - 20, h: h - scene.h - 22 };
      } else {
        const gw = Math.max(300, Math.min(420, w * 0.33));
        scene = { x: 8, y: 8, w: w - gw - 30, h: h - 16 };
        gArea = { x: w - gw - 14, y: 16, w: gw, h: h - 28 };
      }
      drawScene(api, ctx, P, tl, scene, compact);
      drawGraphs(ctx, P, tl, gArea, compact);
    }
  };
})();
