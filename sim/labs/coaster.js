// 雲霄飛車與能量守恆。
// 軌道由直線段與圓弧段接成，沿軌道的路徑長為 s，切線角 θ(s)、曲率 κ(s)（以前進方向的左側為正）。
// 小車只靠軌道支撐（像鋼珠軌道，沒有扣住軌道的安全輪），所以正向力 N 只能「推」、不能「拉」：N ≥ 0。
//   切線方向：dv/dt = −g sinθ − μ N/m · sgn(v)
//   法線方向（指向小車所在一側 n̂ = (−sinθ, cosθ)）：N/m = v²κ + g cosθ
//   例：圓環頂點 θ = 180°、κ = 1/r → N/m = v²/r − g，N ≥ 0 ⇔ v² ≥ g r；無摩擦時 h ≥ 2.5 r。
// N 算出來小於 0 時小車離開軌道，改成拋體運動，直到再碰到軌道（輕觸則重新貼回軌道，猛撞則視為撞毀）。
// 數值積分：RK4，步長 1 ms；摩擦生熱 Q = ∫ μ N |v| dt 另外積分，所以畫面上的 K + U + Q 是真正的檢驗。
(() => {
  const ID = 'coaster';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { v: '#15803d', F: '#be123c', K: '#ea580c', U: '#2563eb', Q: '#64748b', E: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ink: '#1f2933', track: '#475569' };
  const g = 9.8;
  const MASS = 500;            // 小車（含乘客）質量 kg
  const STEP = 0.001;          // 積分步長 s
  const ALPHA = 40 * Math.PI / 180; // 起始斜坡角度
  const RB = 10;               // 斜坡與平地之間的圓弧半徑
  const HILL_H = 12, HILL_RT = 40, HILL_RV = 10, HILL_B = 30 * Math.PI / 180;
  const CRASH_VN = 3;          // 撞回軌道時，垂直軌道的速度分量超過此值（m/s）視為撞毀

  let track = null;            // 目前軌道
  let st = null;               // 運動狀態
  let lastApiTime = 0;

  // ---------- 軌道 ----------
  function buildTrack(profile, h, r) {
    const top = h + 1.5;       // 軌道比起點高 1.5 m
    const pieces = [];
    const line = L => pieces.push({ kind: 'line', len: Math.max(0.01, L), k: 0 });
    const arc = (R, ang) => pieces.push({ kind: 'arc', len: R * Math.abs(ang), k: Math.sign(ang) / R, R });
    line((top - RB * (1 - Math.cos(ALPHA))) / Math.sin(ALPHA));
    arc(RB, ALPHA);
    let endH = h + 3, endAng = 30 * Math.PI / 180, loop = null, hill = null;
    if (profile === 'loop') {
      line(8);
      loop = pieces.length; arc(r, 2 * Math.PI); pieces[loop].loop = true;
      line(8);
    } else if (profile === 'hill') {
      line(6);
      arc(HILL_RV, HILL_B);
      const Lh = (HILL_H - (HILL_RV + HILL_RT) * (1 - Math.cos(HILL_B))) / Math.sin(HILL_B);
      line(Lh);
      hill = pieces.length; arc(HILL_RT, -2 * HILL_B);
      line(Lh);
      arc(HILL_RV, HILL_B);
      line(6);
      endH = Math.max(h, HILL_H) + 3;
    } else {
      line(10);
      endAng = 22 * Math.PI / 180;
    }
    const Re = 12;
    arc(Re, endAng);
    line((endH - Re * (1 - Math.cos(endAng))) / Math.sin(endAng));
    // 依序算出每段起點
    let x = 0, y = top, th = -ALPHA, s = 0;
    for (const p of pieces) {
      Object.assign(p, { x0: x, y0: y, th0: th, s0: s });
      const e = evalPiece(p, p.len);
      x = e.x; y = e.y; th = e.th; s += p.len;
    }
    const T = { profile, h, r, pieces, length: s, s0: (top - h) / Math.sin(ALPHA), loop, hill, endH };
    // 折線（畫圖與碰撞偵測用），每 0.1 m 一點
    const pts = [];
    const n = Math.ceil(s / 0.1);
    for (let i = 0; i <= n; i += 1) { const ss = s * i / n; const e = at(T, ss); pts.push({ x: e.x, y: e.y, s: ss }); }
    T.pts = pts;
    T.minX = Math.min(...pts.map(p => p.x)); T.maxX = Math.max(...pts.map(p => p.x));
    T.maxY = Math.max(...pts.map(p => p.y));
    T.loopCenter = loop !== null ? { x: pieces[loop].x0, y: pieces[loop].y0 + r } : null;
    if (hill !== null) { const hp = pieces[hill]; T.hillTop = at(T, hp.s0 + hp.len / 2); T.hillTopS = hp.s0 + hp.len / 2; }
    return T;
  }
  function evalPiece(p, u) {
    if (p.k === 0) return { x: p.x0 + u * Math.cos(p.th0), y: p.y0 + u * Math.sin(p.th0), th: p.th0, k: 0 };
    const th = p.th0 + p.k * u;
    return { x: p.x0 + (Math.sin(th) - Math.sin(p.th0)) / p.k, y: p.y0 - (Math.cos(th) - Math.cos(p.th0)) / p.k, th, k: p.k };
  }
  function at(T, s) {
    const ps = T.pieces;
    let i = 0;
    while (i < ps.length - 1 && s > ps[i].s0 + ps[i].len) i += 1;
    const p = ps[i];
    return { ...evalPiece(p, Math.max(0, Math.min(p.len, s - p.s0))), piece: i };
  }

  // ---------- 運動 ----------
  function newState(T) {
    const e = at(T, T.s0);
    return { mode: 'track', s: T.s0, v: 0, Q: 0, x: e.x, y: e.y, vx: 0, vy: 0, nx: 0, ny: 1, air: [], airT: 0, detachS: 0,
      turns: [], lastSign: 0, crash: null, detachInfo: null, Nm: g * Math.cos(e.th), minNTop: null };
  }
  function deriv(T, s, v, mu, dir) {
    const e = at(T, s);
    const Nm = Math.max(0, v * v * e.k + g * Math.cos(e.th));
    return { ds: v, dv: -g * Math.sin(e.th) - mu * Nm * dir, dQ: mu * Nm * Math.abs(v) };
  }
  function stepTrack(T, S, mu) {
    const e0 = at(T, S.s);
    if (S.v === 0) {
      // 靜止：重力沿坡分量不超過最大靜摩擦（此處取 μs = μk）就保持靜止
      if (Math.abs(Math.sin(e0.th)) <= mu * Math.cos(e0.th) + 1e-9) return;
    }
    const dir = S.v !== 0 ? Math.sign(S.v) : -Math.sign(Math.sin(e0.th));
    const h = STEP;
    const k1 = deriv(T, S.s, S.v, mu, dir);
    const k2 = deriv(T, S.s + h / 2 * k1.ds, S.v + h / 2 * k1.dv, mu, dir);
    const k3 = deriv(T, S.s + h / 2 * k2.ds, S.v + h / 2 * k2.dv, mu, dir);
    const k4 = deriv(T, S.s + h * k3.ds, S.v + h * k3.dv, mu, dir);
    const vOld = S.v;
    S.s += h / 6 * (k1.ds + 2 * k2.ds + 2 * k3.ds + k4.ds);
    S.v += h / 6 * (k1.dv + 2 * k2.dv + 2 * k3.dv + k4.dv);
    S.Q += MASS * h / 6 * (k1.dQ + 2 * k2.dQ + 2 * k3.dQ + k4.dQ);
    if (mu > 0 && Math.sign(S.v) !== dir) S.v = 0;  // 摩擦使速度減到 0：先停下，再判斷會不會滑回
    // 速度變號 = 折返點，記下高度
    const sg = Math.sign(S.v);
    if (sg !== 0 && S.lastSign !== 0 && sg !== S.lastSign) recordTurn(T, S);
    if (sg === 0 && vOld !== 0) recordTurn(T, S);
    S.lastSign = sg;   // 停下時設為 0，之後再起動不會重複記錄
    if (S.s <= 0) { S.s = 0; S.v = Math.max(0, S.v); }
    if (S.s >= T.length) { S.s = T.length; S.v = Math.min(0, S.v); }
    const e = at(T, S.s);
    S.x = e.x; S.y = e.y;
    S.Nm = S.v * S.v * e.k + g * Math.cos(e.th);
    if (T.loop !== null && e.piece === T.loop && Math.abs(e.th - (T.pieces[T.loop].th0 + Math.PI)) < 0.02) S.topN = S.Nm;
    // 軌道需要「拉」住小車（N < 0）時，小車離開軌道（留 0.02g 的容許，避免 h = 2.5r 剛好的情況因捨入誤差誤判）
    if (S.Nm < -0.02 * g) {
      S.mode = 'air';
      const nx = -Math.sin(e.th), ny = Math.cos(e.th);
      S.nx = nx; S.ny = ny;
      S.x += nx * 0.01; S.y += ny * 0.01;
      S.vx = S.v * Math.cos(e.th); S.vy = S.v * Math.sin(e.th);
      S.air = [{ x: S.x, y: S.y }]; S.airT = 0; S.detachS = S.s;
      const ang = T.loop !== null && e.piece === T.loop ? (S.s - T.pieces[T.loop].s0) / T.r * 180 / Math.PI : null;
      S.detachInfo = { x: S.x, y: S.y, v: Math.abs(S.v), ang, height: S.y };
    }
  }
  function recordTurn(T, S) {
    S.turns.push({ x: S.x, y: S.y });
    if (S.turns.length > 6) S.turns.shift();
  }
  function segHit(ax, ay, bx, by, cx, cy, dx, dy) {
    const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
    const den = rx * sy - ry * sx;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
    const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null;
  }
  function stepAir(T, S, h) {
    const x0 = S.x, y0 = S.y;
    const x1 = x0 + S.vx * h, y1 = y0 + S.vy * h - 0.5 * g * h * h;
    const vy1 = S.vy - g * h;
    S.airT += h;
    // 與軌道折線的交點（最早者）
    let best = null;
    const pts = T.pts;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      if (Math.max(a.x, b.x) < Math.min(x0, x1) - 0.01 || Math.min(a.x, b.x) > Math.max(x0, x1) + 0.01) continue;
      if (Math.max(a.y, b.y) < Math.min(y0, y1) - 0.01 || Math.min(a.y, b.y) > Math.max(y0, y1) + 0.01) continue;
      const hit = segHit(x0, y0, x1, y1, a.x, a.y, b.x, b.y);
      if (!hit) continue;
      const sHit = a.s + hit.u * (b.s - a.s);
      if (S.airT < 0.05 && Math.abs(sHit - S.detachS) < 0.6) continue; // 剛離開的那一點
      if (!best || hit.t < best.t) best = { t: hit.t, s: sHit };
    }
    if (best) {
      const e = at(T, best.s);
      const tx = Math.cos(e.th), ty = Math.sin(e.th), nx = -ty, ny = tx;
      const vyh = S.vy - g * h * best.t;
      const vn = S.vx * nx + vyh * ny, vt = S.vx * tx + vyh * ty;
      S.x = e.x; S.y = e.y;
      S.air.push({ x: S.x, y: S.y });
      if (vn > 0 || -vn > CRASH_VN) {
        S.mode = 'crash';
        S.vx = 0; S.vy = 0;
        S.crash = { x: e.x, y: e.y, vn: Math.abs(vn), speed: Math.hypot(S.vx, vyh) };
        S.crash.speed = Math.hypot(vt, vn);
        S.Q += 0.5 * MASS * (vt * vt + vn * vn); // 撞擊：動能全部變成熱與形變
        S.v = 0;
      } else {
        // 輕觸：垂直分量在完全非彈性碰撞中損失，沿軌道分量保留
        S.mode = 'track'; S.s = best.s; S.v = vt; S.Q += 0.5 * MASS * vn * vn;
        S.lastSign = Math.sign(vt);
      }
      return;
    }
    S.x = x1; S.y = y1; S.vy = vy1;
    if (S.air.length === 0 || Math.hypot(S.x - S.air[S.air.length - 1].x, S.y - S.air[S.air.length - 1].y) > 0.3) S.air.push({ x: S.x, y: S.y });
    if (S.y < -2 || S.x < T.minX - 30 || S.x > T.maxX + 30) {
      S.mode = 'crash'; S.crash = { x: S.x, y: Math.max(S.y, 0), vn: Math.abs(S.vy), speed: Math.hypot(S.vx, S.vy) };
      S.Q += 0.5 * MASS * (S.vx * S.vx + S.vy * S.vy) + MASS * g * S.y; S.y = Math.max(S.y, 0);
    }
  }
  function advance(T, S, dt, mu) {
    let left = dt;
    while (left > 1e-9 && S.mode !== 'crash') {
      const h = Math.min(STEP, left);
      if (S.mode === 'track') stepTrack(T, S, mu); else stepAir(T, S, h);
      left -= h;
    }
  }
  function speedOf(S) { return S.mode === 'air' ? Math.hypot(S.vx, S.vy) : Math.abs(S.v); }

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color;
    ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    ctx.fillText(s, x, y);
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = span / target;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  function readParams(api) {
    const P = {
      profile: api.$('coaster-profile').value,
      h: api.number('coaster-h'),
      r: api.number('coaster-r'),
      fric: api.$('coaster-fric').checked,
      mu: api.number('coaster-mu')
    };
    P.muEff = P.fric ? P.mu : 0;
    P.trackKey = [P.profile, P.h, P.r].join('|');
    P.key = P.trackKey + '|' + P.muEff;
    return P;
  }

  function syncVisibility(api) {
    const loop = api.$('coaster-profile').value === 'loop';
    api.$('coaster-r-box').hidden = !loop;
    api.$('coaster-mu').disabled = !api.$('coaster-fric').checked;
  }

  // ---------- 場景 ----------
  function sceneScale(T, P, w, h, compact) {
    const pad = compact ? 14 : 26;
    const wx = T.maxX - T.minX + 4, wy = Math.max(T.maxY, P.h + 3) + 2;
    return Math.min((w - 2 * pad) / wx, (h - 2 * pad - 24) / wy);
  }
  function drawScene(api, ctx, T, S, P, r, compact) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    const pad = compact ? 14 : 26;
    const wx = T.maxX - T.minX + 4, wy = Math.max(T.maxY, P.h + 3) + 2;
    let k = sceneScale(T, P, r.w, r.h, compact);
    let ox = r.x + (r.w - wx * k) / 2 - (T.minX - 2) * k;
    if (compact) {
      // 手機：軌道很寬，改用跟著小車移動的放大視窗（可見寬度約 36 m）
      k = Math.min((r.h - 2 * pad - 24) / wy, (r.w - 2 * pad) / 36);
      if (wx * k > r.w) {
        ox = r.x + r.w / 2 - S.x * k;
        ox = Math.min(ox, r.x - (T.minX - 2) * k);
        ox = Math.max(ox, r.x + r.w - (T.maxX + 2) * k);
      } else ox = r.x + (r.w - wx * k) / 2 - (T.minX - 2) * k;
    }
    ctx.save();
    ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
    const oy = r.y + r.h - pad - 12 - Math.max(0, (r.h - 2 * pad - 24 - wy * k) * 0.4);
    const X = x => ox + x * k, Y = y => oy - y * k;
    // 地面
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(r.x, Y(0) + 3, r.w, r.y + r.h - Y(0) - 3);
    // 支柱（圓環以外）
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 2;
    T.pieces.forEach(p => {
      if (p.loop) return;
      for (let u = 1.5; u < p.len; u += 3) {
        const e = evalPiece(p, u);
        if (e.y < 0.6) continue;
        ctx.beginPath(); ctx.moveTo(X(e.x), Y(e.y) + 3); ctx.lineTo(X(e.x), Y(0) + 3); ctx.stroke();
      }
    });
    if (T.loopCenter) {
      ctx.beginPath(); ctx.moveTo(X(T.loopCenter.x), Y(T.r * 2) + 3); ctx.lineTo(X(T.loopCenter.x), Y(0)); ctx.stroke();
    }
    // 起始高度
    const x0 = X(T.pts[0].x), xEnd = X(T.maxX);
    api.strokeSegment(ctx, { x: x0 - 6, y: Y(P.h) }, { x: xEnd, y: Y(P.h) }, C.U, 1.2, [6, 5], 0.7);
    text(ctx, compact ? `h = ${P.h.toFixed(1)} m` : `起點高度 h = ${P.h.toFixed(1)} m`, Math.max(x0 + 16, r.x + 8), Y(P.h) - 11, C.U, 13, 'left', 'middle', 'bold ');
    // 圓環的 2.5r 線與半徑
    if (T.loopCenter) {
      const c = T.loopCenter;
      const yc = 2.5 * T.r;
      api.strokeSegment(ctx, { x: X(c.x - T.r - 3), y: Y(yc) }, { x: X(c.x + T.r + 3), y: Y(yc) }, '#7c3aed', 1.2, [3, 4]);
      const lineEnd = X(c.x + T.r + 3) + 4, cut = lineEnd > r.x + r.w - 80;   // 圓環靠近右邊界時，標籤改放線的上方
      if (X(c.x - T.r) < r.x + r.w - 80) text(ctx, '2.5r', cut ? r.x + r.w - 80 : lineEnd, Y(yc) - (cut ? 10 : 0), '#7c3aed', 13, 'left', 'middle', 'bold ');
      api.strokeSegment(ctx, { x: X(c.x), y: Y(c.y) }, { x: X(c.x + T.r * Math.cos(-0.5)), y: Y(c.y + T.r * Math.sin(-0.5)) }, C.axis, 1, [3, 3]);
      ctx.fillStyle = C.axis; ctx.beginPath(); ctx.arc(X(c.x), Y(c.y), 2.5, 0, 2 * Math.PI); ctx.fill();
      if (!compact) text(ctx, `r = ${T.r.toFixed(1)} m`, X(c.x) + 6, Y(c.y) - 12, C.axis, 13);
    }
    if (T.hillTop && !compact) text(ctx, `山頂 ${HILL_H} m（頂部曲率半徑 ${HILL_RT} m）`, X(T.hillTop.x), Y(T.hillTop.y) - 22, C.axis, 13, 'center');
    if (T.profile === 'valley' && !compact) {
      text(ctx, '40°', X(T.pieces[1].x0) - 30, Y(0) - 12, C.axis, 13, 'right');
      const pe = T.pieces[4];
      text(ctx, '22°', X(pe.x0) + 50, Y(0) - 12, C.axis, 13, 'left');
    }
    // 軌道
    ctx.lineJoin = 'round';
    ctx.strokeStyle = C.track; ctx.lineWidth = 5;
    ctx.beginPath();
    T.pts.forEach((p, i) => { if (i) ctx.lineTo(X(p.x), Y(p.y)); else ctx.moveTo(X(p.x), Y(p.y)); });
    ctx.stroke();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5;
    ctx.stroke();
    // 折返點
    S.turns.forEach((tp, i) => {
      if (tp.y < 0.3) return;
      const alpha = 0.35 + 0.65 * (i + 1) / S.turns.length;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = C.U; ctx.beginPath(); ctx.arc(X(tp.x), Y(tp.y), 4, 0, 2 * Math.PI); ctx.fill();
      if (i >= S.turns.length - 2) {
        const left = tp.x < (T.minX + T.maxX) / 2;
        ctx.globalAlpha = 1;
        api.drawSceneLabel(ctx, X(tp.x) + (left ? 12 : -12), Y(tp.y) - 22, `折返 ${tp.y.toFixed(1)} m`, left ? 'left' : 'right');
      }
      ctx.globalAlpha = 1;
    });
    // 拋體軌跡
    if (S.air.length > 1) {
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = C.F; ctx.lineWidth = 2;
      ctx.beginPath(); S.air.forEach((p, i) => { if (i) ctx.lineTo(X(p.x), Y(p.y)); else ctx.moveTo(X(p.x), Y(p.y)); });
      if (S.mode === 'air') ctx.lineTo(X(S.x), Y(S.y));
      ctx.stroke(); ctx.restore();
    }
    if (S.detachInfo) {
      const d = S.detachInfo;
      ctx.strokeStyle = C.F; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X(d.x), Y(d.y), 7, 0, 2 * Math.PI); ctx.stroke();
      const lab = compact ? (d.ang !== null ? `N = 0 脫軌（${d.ang.toFixed(0)}°）` : '騰空') : d.ang !== null ? `脫離軌道：轉過 ${d.ang.toFixed(0)}°、高 ${d.height.toFixed(1)} m 處 N = 0` : `離開軌道（騰空）：高 ${d.height.toFixed(1)} m`;
      const right = X(d.x) < r.x + r.w * 0.6;
      api.drawSceneLabel(ctx, X(d.x) + (right ? 14 : -14), Y(d.y) - 18, lab, right ? 'left' : 'right');
    }

    // 小車
    let th, nx, ny, px = S.x, py = S.y;
    if (S.mode === 'track') { const e = at(T, S.s); th = e.th; nx = -Math.sin(th); ny = Math.cos(th); }
    else { th = S.mode === 'air' ? Math.atan2(S.vy, S.vx) : Math.atan2(S.ny, S.nx) - Math.PI / 2; nx = S.nx; ny = S.ny; }
    const cx = X(px) + nx * 9, cy = Y(py) - ny * 9;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-th);
    ctx.fillStyle = S.mode === 'crash' ? '#94a3b8' : '#334155';
    ctx.beginPath(); ctx.roundRect(-15, -7, 30, 14, 4); ctx.fill();
    ctx.fillStyle = '#facc15'; ctx.fillRect(-11, -4, 8, 6);
    ctx.fillStyle = '#1f2933';
    ctx.beginPath(); ctx.arc(-9, 7, 3.5, 0, 2 * Math.PI); ctx.arc(9, 7, 3.5, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
    if (S.mode === 'crash' && S.crash) {
      const cxp = X(S.crash.x), cyp = Y(S.crash.y);
      ctx.strokeStyle = C.F; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i += 1) {
        const a = i * Math.PI / 4;
        ctx.beginPath(); ctx.moveTo(cxp + 9 * Math.cos(a), cyp + 9 * Math.sin(a)); ctx.lineTo(cxp + 20 * Math.cos(a), cyp + 20 * Math.sin(a)); ctx.stroke();
      }
      const right = cxp < r.x + r.w * 0.6;
      api.drawSceneLabel(ctx, cxp + (right ? 26 : -26), cyp - 30, compact ? `撞上軌道！${S.crash.speed.toFixed(1)} m/s` : `撞上軌道！撞擊速率 ${S.crash.speed.toFixed(1)} m/s`, right ? 'left' : 'right');
    }
    // 向量：速度（綠）、正向力 N（紅）、重力 mg（灰）
    if (api.$('coaster-vectors').checked && S.mode !== 'crash') {
      const vs = compact ? 2.2 : 3.2;
      const vx = S.mode === 'air' ? S.vx : S.v * Math.cos(th), vy = S.mode === 'air' ? S.vy : S.v * Math.sin(th);
      const arrowTo = (dx, dy, color, label) => {
        const len = Math.hypot(dx, dy);
        if (len < 5) return;
        api.drawArrow(ctx, cx, cy, cx + dx, cy + dy, color, 1.1);
        text(ctx, label, cx + dx + 10 * dx / len, cy + dy + 10 * dy / len, color, 13, dx >= 0 ? 'left' : 'right', 'middle', 'bold ');
      };
      arrowTo(vx * vs, -vy * vs, C.v, 'v');
      const fs = compact ? 16 : 22;   // 每 mg 的像素長
      arrowTo(0, fs, C.Q, 'mg');
      if (S.mode === 'track') {
        const Nn = Math.max(0, S.Nm) / g;
        arrowTo(nx * fs * Math.min(Nn, 7), -ny * fs * Math.min(Nn, 7), C.F, 'N');
      }
    }
    ctx.restore();
    if (compact && wx * k > r.w) text(ctx, '畫面跟著小車移動', r.x + r.w - 8, r.y + r.h - 12, C.axis, 13, 'right');
    return { X, Y };
  }

  function drawBars(ctx, S, P, E0, r) {
    const K = 0.5 * MASS * speedOf(S) ** 2, U = MASS * g * S.y, Q = S.Q;
    text(ctx, '能量（kJ）', r.x, r.y + 8, C.ink, 14, 'left', 'middle', 'bold ');
    const rows = [['動能 K', K, C.K], ['位能 U', U, C.U], ['熱能 Q', Q, C.Q], ['總能 E', K + U + Q, C.E]];
    const bx = r.x + 62, bw = r.w - 62 - 66;
    rows.forEach(([name, val, color], i) => {
      const y = r.y + 24 + i * 22;
      text(ctx, name, r.x, y + 7, color, 13, 'left', 'middle', i === 3 ? 'bold ' : '');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(bx, y, bw, 14);
      ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(bx + 0.5, y + 0.5, bw - 1, 13);
      ctx.fillStyle = color; ctx.fillRect(bx + 1, y + 1, Math.max(0, Math.min(1.05, val / E0) * (bw - 2)), 12);
      text(ctx, (val / 1000).toFixed(1), bx + bw + 6, y + 7, C.ink, 13);
    });
    return { K, U, Q };
  }

  function drawEnergyGraph(api, ctx, T, S, P, E0, en, r, compact) {
    panel(ctx, r);
    const L = r.x + (compact ? 44 : 54), R = r.x + r.w - 12, Tp = r.y + 28, B = r.y + r.h - 34;
    const Emax = E0 * 1.18;
    const SX = s => L + (R - L) * s / T.length, SY = e => B - (B - Tp) * e / Emax;
    text(ctx, '能量 對 沿軌道路徑 s', L, r.y + 14, C.ink, 14, 'left', 'middle', 'bold ');
    // 格線
    const es = niceStep(Emax / 1000, 4) * 1000;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let e = 0; e <= Emax + 1e-6; e += es) {
      const y = Math.round(SY(e)) + 0.5;
      ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke();
      text(ctx, (e / 1000).toFixed(0), L - 6, y, C.axis, 12, 'right');
    }
    const ss = niceStep(T.length, compact ? 4 : 8);
    for (let s = 0; s <= T.length + 1e-6; s += ss) {
      const x = Math.round(SX(s)) + 0.5;
      ctx.beginPath(); ctx.moveTo(x, Tp); ctx.lineTo(x, B); ctx.stroke();
      text(ctx, s.toFixed(0), x, B + 12, C.axis, 12, 'center');
    }
    text(ctx, 's（m）', R, B + 26, C.axis, 13, 'right');
    ctx.save(); ctx.translate(r.x + 13, (Tp + B) / 2); ctx.rotate(-Math.PI / 2); text(ctx, 'kJ', 0, 0, C.axis, 13, 'center'); ctx.restore();
    // 圓環區段
    if (T.loop !== null) {
      const p = T.pieces[T.loop];
      ctx.fillStyle = 'rgba(124,58,237,.06)';
      ctx.fillRect(SX(p.s0), Tp, SX(p.s0 + p.len) - SX(p.s0), B - Tp);
      text(ctx, '圓環', (SX(p.s0) + SX(p.s0 + p.len)) / 2, Tp + 10, '#7c3aed', 13, 'center');
    }
    const Emech = S.mode === 'crash' ? 0 : en.K + en.U;
    // 到不了的區域：U(s) > 目前的力學能
    ctx.save(); ctx.beginPath(); ctx.rect(L, Tp, R - L, B - Tp); ctx.clip();
    if (S.mode !== 'crash') {
      ctx.fillStyle = 'rgba(148,163,184,.28)';
      ctx.beginPath();
      ctx.moveTo(L, SY(Emech));
      T.pts.forEach(p => ctx.lineTo(SX(p.s), SY(Math.max(MASS * g * p.y, Emech))));
      ctx.lineTo(R, SY(Emech)); ctx.closePath(); ctx.fill();
    }
    // U(s)
    ctx.strokeStyle = C.U; ctx.lineWidth = 2.4;
    ctx.beginPath();
    T.pts.forEach((p, i) => { const x = SX(p.s), y = SY(MASS * g * p.y); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.restore();
    // E₀ 與目前的 K+U
    api.strokeSegment(ctx, { x: L, y: SY(E0) }, { x: R, y: SY(E0) }, C.E, 1.4, [7, 5]);
    if (Math.abs(Emech - E0) > E0 * 0.004) {
      api.strokeSegment(ctx, { x: L, y: SY(Emech) }, { x: R, y: SY(Emech) }, C.E, 1.6);
    }
    // 小車所在位置：U（藍）+ K（橘），上方灰色為已變成熱的部分
    const sNow = S.mode === 'track' ? S.s : S.mode === 'air' ? S.detachS : S.detachS;
    const xs = SX(sNow);
    if (S.mode === 'track') {
      ctx.lineWidth = 8;
      ctx.strokeStyle = C.U; ctx.beginPath(); ctx.moveTo(xs, SY(0)); ctx.lineTo(xs, SY(en.U)); ctx.stroke();
      ctx.strokeStyle = C.K; ctx.beginPath(); ctx.moveTo(xs, SY(en.U)); ctx.lineTo(xs, SY(en.U + en.K)); ctx.stroke();
      if (en.Q > E0 * 0.01) { ctx.strokeStyle = C.Q; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(xs, SY(en.U + en.K)); ctx.lineTo(xs, SY(E0)); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.fillStyle = C.E; ctx.beginPath(); ctx.arc(xs, SY(en.U + en.K), 4, 0, 2 * Math.PI); ctx.fill();
      if (en.K > E0 * 0.08) text(ctx, 'K', xs + 8, SY(en.U + en.K / 2), C.K, 13, 'left', 'middle', 'bold ');
      if (en.U > E0 * 0.08) text(ctx, 'U', xs + 8, SY(en.U / 2), C.U, 13, 'left', 'middle', 'bold ');
    } else {
      api.strokeSegment(ctx, { x: xs, y: Tp }, { x: xs, y: B }, C.F, 1.2, [4, 3]);
    }
    // 圖例
    const lx = R - (compact ? 150 : 330), ly = r.y + 14;
    if (!compact) {
      api.strokeSegment(ctx, { x: lx, y: ly }, { x: lx + 22, y: ly }, C.U, 2.4);
      text(ctx, '位能曲線 U(s) = mgy', lx + 27, ly, C.U, 13);
      api.strokeSegment(ctx, { x: lx + 168, y: ly }, { x: lx + 190, y: ly }, C.E, 1.4, [7, 5]);
      text(ctx, '起始總能 E₀ = mgh', lx + 195, ly, C.E, 13);
    }
    if (S.mode !== 'crash') text(ctx, compact ? '灰色：U > K+U 到不了' : '灰色區：U > K+U，小車到不了', L, B + 26, C.axis, 13, 'left');
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>雲霄飛車與能量守恆</h2>
  <p class="module-copy">小車從高度 <span data-latex="h"></span> 由靜止滑下。沒有摩擦時力學能守恆 <span data-latex="K+U=mgh"></span>；有摩擦時一部分能量變成熱能 <span data-latex="Q"></span>，但 <span data-latex="K+U+Q"></span> 仍然不變。軌道只能「推」小車，正向力 <span data-latex="N\ge 0"></span>；需要 <span data-latex="N<0"></span> 的地方小車就會離開軌道。</p></div>
  <div class="legend" aria-label="雲霄飛車圖例">
    <span class="green"><i class="dot"></i>速度 v</span>
    <span class="red"><i class="dot"></i>正向力 N</span>
    <span class="orange"><i class="dot"></i>動能 K</span>
    <span class="blue"><i class="dot"></i>位能 U</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="coaster-b1">速率<small></small></div>
  <div class="badge" id="coaster-b2">正向力<small></small></div>
  <div class="badge" id="coaster-b3">條件<small></small></div>
  <div class="badge" id="coaster-b4">能量<small></small></div>
</div>
<div class="plot-wrap"><canvas id="coaster-canvas" role="img" aria-label="小車沿軌道滑動的動畫，顯示速度與正向力向量、動能位能熱能長條，以及能量對沿軌道路徑的圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="coaster-profile">軌道</label>
    <select id="coaster-profile"><option value="loop" selected>垂直圓環</option><option value="hill">山丘</option><option value="valley">下坡接上坡</option></select></div>
  <div class="control"><label for="coaster-h">起點高度 h：<span id="coaster-h-out">20.0 m</span></label>
    <input id="coaster-h" type="range" min="2" max="30" step="0.5" value="20"></div>
  <div class="control" id="coaster-r-box"><label for="coaster-r">圓環半徑 r：<span id="coaster-r-out">8.0 m</span></label>
    <input id="coaster-r" type="range" min="4" max="10" step="0.5" value="8"></div>
  <div class="control"><label for="coaster-mu">動摩擦係數 μ：<span id="coaster-mu-out">0.05</span></label>
    <input id="coaster-mu" type="range" min="0.01" max="0.2" step="0.01" value="0.05"></div>
  <div class="control"><label for="coaster-speed">播放速度：<span id="coaster-speed-out">1.00x</span></label>
    <input id="coaster-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="coaster-p-just">剛好過圓環（h = 2.5r）</button>
  <button type="button" class="preset" id="coaster-p-low">高度不足</button>
  <button type="button" class="preset" id="coaster-p-fric">有摩擦</button>
  <button type="button" class="preset" id="coaster-p-hill">無摩擦山丘</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="coaster-fric">有摩擦（摩擦生熱）</label>
  <label class="check"><input type="checkbox" id="coaster-vectors" checked>顯示 v、N、mg 向量</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「剛好過圓環」：h = 2.5r，小車到圓環頂點時 v² = g r，頂點的正向力剛好是 0，重力一個力就提供向心力。看紅色 N 箭頭在頂點縮成 0，在圓環底部卻是 6mg（乘客感覺最重）。再按「高度不足」：h = 2r，小車還沒到頂點 N 就減到 0，於是離開軌道做拋體運動（紅色虛線）。</p>
  <p><strong>強調：</strong>過圓環的條件不是「頂點速度大於 0」，而是頂點需要 v² ≥ g r；用能量守恆 mgh = mg(2r) + ½mv² 推得 h ≥ 2.5r。h ≤ r 時小車只會在圓環下半部來回，不會脫軌；r &lt; h &lt; 2.5r 才會在上半圈脫軌。下方能量圖的藍線就是軌道高度的形狀（U = mgy），橘色是動能 = 總能減位能。</p>
  <p><strong>摩擦：</strong>按「有摩擦」：每次折返的高度（藍點）越來越低，熱能 Q 增加，但 K + U + Q 不變。這是能量守恆，不是力學能守恆。「下坡接上坡」沒有摩擦時，小車在另一側回到同樣的高度，與坡度無關（伽利略的斜面實驗）。真實雲霄飛車有扣住軌道的安全輪，但設計上仍讓頂點的 N 大於 0。</p>
</section>
<style>#coaster-canvas{height:min(72vh,620px);min-height:560px}
@media (max-width:760px){#coaster-canvas{height:680px;min-height:640px}}</style>`,

    init(api) {
      const set = (id, v) => { api.$(id).value = String(v); };
      const presets = {
        'coaster-p-just': () => { set('coaster-profile', 'loop'); set('coaster-r', 8); set('coaster-h', 20); api.$('coaster-fric').checked = false; },
        'coaster-p-low': () => { set('coaster-profile', 'loop'); set('coaster-r', 8); set('coaster-h', 16); api.$('coaster-fric').checked = false; },
        'coaster-p-fric': () => { set('coaster-profile', 'valley'); set('coaster-h', 20); set('coaster-mu', 0.05); api.$('coaster-fric').checked = true; },
        'coaster-p-hill': () => { set('coaster-profile', 'hill'); set('coaster-h', 20); api.$('coaster-fric').checked = false; }
      };
      const mark = id => document.querySelectorAll('#panel-coaster .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, fn] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => { fn(); mark(id); syncVisibility(api); st = null; api.redraw(); });
      }
      for (const id of ['coaster-profile', 'coaster-h', 'coaster-r', 'coaster-mu', 'coaster-fric']) {
        api.$(id).addEventListener('input', () => { mark(null); syncVisibility(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncVisibility(api); });
      }
      syncVisibility(api);
    },

    playback(api) { return api.number('coaster-speed'); },

    reset() { st = null; lastApiTime = 0; },

    draw(api) {
      const P = readParams(api);
      if (!track || track.key !== P.trackKey) { track = buildTrack(P.profile, P.h, P.r); track.key = P.trackKey; st = null; }
      const T = track;
      const now = api.time;
      if (!st || st.key !== P.key || now < lastApiTime) { st = newState(T); st.key = P.key; }
      const dt = Math.max(0, Math.min(0.1, now - lastApiTime));
      lastApiTime = now;
      advance(T, st, dt, P.muEff);
      const S = st;
      const E0 = MASS * g * P.h;

      api.setText('coaster-h-out', `${P.h.toFixed(1)} m`);
      api.setText('coaster-r-out', `${P.r.toFixed(1)} m`);
      api.setText('coaster-mu-out', P.mu.toFixed(2));
      api.setText('coaster-speed-out', `${api.number('coaster-speed').toFixed(2)}x`);

      // ---------- 版面 ----------
      const { ctx, w, h } = api.resizeCanvas(api.$('coaster-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, barsR, graphR;
      if (compact) {
        scene = { x: 0, y: 0, w, h: Math.round(h * 0.4) };
        barsR = { x: 12, y: scene.h + 10, w: w - 24, h: 112 };
        graphR = { x: 6, y: barsR.y + barsR.h + 4, w: w - 12, h: h - (barsR.y + barsR.h + 4) - 6 };
      } else {
        scene = { x: 0, y: 0, w, h: Math.round(h * 0.6) };
        barsR = { x: 18, y: scene.h + 18, w: 300, h: 120 };
        graphR = { x: 340, y: scene.h + 10, w: w - 350, h: h - scene.h - 18 };
      }
      drawScene(api, ctx, T, S, P, scene, compact);
      const en = drawBars(ctx, S, P, E0, barsR);
      if (!compact) {
        const note = P.muEff > 0 ? `μ = ${P.muEff.toFixed(2)}：摩擦力 f = μN` : '無摩擦：K + U 守恆';
        text(ctx, note, barsR.x, barsR.y + 124, C.axis, 13);
        text(ctx, `m = ${MASS} kg（不影響速度）`, barsR.x, barsR.y + 144, C.axis, 13);
      }
      drawEnergyGraph(api, ctx, T, S, P, E0, en, graphR, compact);
      text(ctx, `t = ${now.toFixed(1)} s`, 12, 16, C.axis, 13);

      // ---------- 數值卡 ----------
      const v = speedOf(S);
      const vTheory = Math.sqrt(Math.max(0, 2 * g * (P.h - S.y)));
      api.$('coaster-b1').innerHTML = S.mode === 'crash'
        ? `已撞毀<small>按「重設時間」重來</small>`
        : `速率 v = ${v.toFixed(1)} m/s<small>${P.muEff > 0 ? `無摩擦應為 ${vTheory.toFixed(1)} m/s；` : ''}${api.math('v=\\sqrt{2g(h-y)}')}，y = ${S.y.toFixed(1)} m</small>`;
      if (S.mode === 'track') {
        const e = at(T, S.s);
        const Nn = Math.max(0, S.Nm) / g;
        const where = e.k === 0 ? '直線段' : (e.k > 0 ? (T.loop !== null && e.piece === T.loop ? '圓環內側' : '凹處（谷底）') : '凸處（山頂）');
        const f = e.k === 0 ? api.math('N=mg\\cos\\theta') : e.k > 0 ? api.math('N=m\\frac{v^2}{R}+mg\\cos\\theta') : api.math('N=mg\\cos\\theta-m\\frac{v^2}{R}');
        api.$('coaster-b2').innerHTML = `正向力 N = ${Nn.toFixed(2)} mg<small>${where}：${f}　= ${(Nn * MASS * g / 1000).toFixed(1)} kN</small>`;
      } else if (S.mode === 'air') {
        api.$('coaster-b2').innerHTML = `正向力 N = 0（騰空）<small>軌道不能拉住小車：只受重力，做拋體運動</small>`;
      } else {
        api.$('coaster-b2').innerHTML = `撞擊<small>撞上軌道時垂直軌道的速度 ${S.crash ? S.crash.vn.toFixed(1) : '–'} m/s</small>`;
      }
      if (P.profile === 'loop') {
        const need = 2.5 * P.r;
        let msg;
        if (P.muEff > 0) msg = '有摩擦：需要比 2.5r 更高';
        else if (P.h >= need - 1e-9) msg = `h ≥ 2.5r：可通過，頂點 N = ${(2 * P.h / P.r - 5).toFixed(2)} mg`;
        else if (P.h > P.r) {
          const c = (2 - 2 * P.h / P.r) / 3;
          msg = `h < 2.5r：轉到 ${(Math.acos(c) * 180 / Math.PI).toFixed(0)}° 處 N = 0 而脫軌`;
        } else msg = 'h ≤ r：只在下半圈來回，不脫軌';
        api.$('coaster-b3').innerHTML = `過圓環需 h ≥ 2.5r = ${need.toFixed(1)} m<small>頂點 ${api.math('mg\\le m\\frac{v^2}{r}')} 且 ${api.math('mgh=mg(2r)+\\tfrac12mv^2')}；${msg}</small>`;
      } else if (P.profile === 'hill') {
        const ok = P.h > HILL_H;
        const v2 = 2 * g * (P.h - HILL_H);
        const msg = P.muEff > 0 ? '有摩擦：越過山頂需更高' : ok ? `山頂 v = ${Math.sqrt(v2).toFixed(1)} m/s，N = ${(1 - v2 / (g * HILL_RT)).toFixed(2)} mg（覺得變輕）` : 'h < 12 m：爬不上山頂，會滑回來';
        api.$('coaster-b3').innerHTML = `越過山頂需 h > ${HILL_H} m<small>${msg}；山頂 ${api.math('N=mg-m\\frac{v^2}{R}')}</small>`;
      } else {
        const last = S.turns.filter(tp => tp.y > 0.3).slice(-1)[0];
        api.$('coaster-b3').innerHTML = `${last ? `最近折返高度 ${last.y.toFixed(1)} m` : '折返高度'}<small>${P.muEff > 0 ? '有摩擦：每次折返都比上一次低' : `無摩擦：回到 h = ${P.h.toFixed(1)} m，與坡度無關`}</small>`;
      }
      const Etot = en.K + en.U + en.Q;
      api.$('coaster-b4').innerHTML = `K + U + Q = ${(Etot / 1000).toFixed(1)} kJ<small>${api.math('E_0=mgh')} = ${(E0 / 1000).toFixed(1)} kJ；熱能 Q = ${(en.Q / 1000).toFixed(1)} kJ</small>`;
    }
  };
})();
