// 平面鏡成像：光路圖、看到全身的最小鏡子、兩個人互看。
// 座標：鏡面在 x = 0（直立），鏡前 x > 0，鏡後 x < 0；y 向上，單位 cm。
// 成像：物點 (x, y) 的像在 (−x, y)。眼睛 E 看物點 Q 的像 Q′，視線 E→Q′ 與鏡面交於
//   y_m = E.y + (Q.y − E.y)·E.x/(E.x + Q.x)，只要 y_m 落在鏡子上就看得到。
// 看全身：眼睛高 E、距離 dv 的人看身高 H、距離 dt 的人，需要的鏡面
//   從 E·dt/(dv+dt) 到 (E·dt + H·dv)/(dv+dt)，長度 H·dv/(dv+dt)；看自己（dv = dt）時長度 H/2，與距離無關。
(() => {
  const ID = 'planemirror';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const DEG = 180 / Math.PI;
  const C = {
    ink: '#1f2933', muted: '#64748b', axis: '#475569', frame: '#cbd5e1', mirror: '#0f766e', mirrorFill: '#99f6e4',
    obj: '#2563eb', img: '#7c3aed', tip: '#ea580c', base: '#0891b2', normal: '#64748b', ang: '#be123c',
    A: '#2563eb', B: '#ea580c', need: '#16a34a', bad: '#dc2626', floor: '#94a3b8', wall: '#e2e8f0'
  };
  let layout = null;          // 最後一次繪圖的座標換算，給拖曳用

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
  // 同 halo，但貼近畫布邊緣時整段文字往內移，不會被裁掉
  function haloIn(ctx, W, s, x, y, color, size = 13, align = 'left') {
    ctx.save(); ctx.font = `700 ${size}px ${FONT}`; const tw = ctx.measureText(s).width; ctx.restore();
    const left = align === 'right' ? x - tw : align === 'center' ? x - tw / 2 : x;
    halo(ctx, s, Math.max(8, Math.min(W - 8 - tw, left)), y, color, size, 'left');
  }
  function line(ctx, a, b, color, w = 2, dash = null, alpha = 1) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(a.X, a.Y); ctx.lineTo(b.X, b.Y); ctx.stroke(); ctx.restore();
  }
  function head(ctx, a, b, color, size = 10, at = 0.55) {
    const x = a.X + (b.X - a.X) * at, y = a.Y + (b.Y - a.Y) * at, ang = Math.atan2(b.Y - a.Y, b.X - a.X);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x + size * 0.5 * Math.cos(ang), y + size * 0.5 * Math.sin(ang));
    ctx.lineTo(x - size * 0.5 * Math.cos(ang) - size * 0.45 * Math.sin(ang), y - size * 0.5 * Math.sin(ang) + size * 0.45 * Math.cos(ang));
    ctx.lineTo(x - size * 0.5 * Math.cos(ang) + size * 0.45 * Math.sin(ang), y - size * 0.5 * Math.sin(ang) - size * 0.45 * Math.cos(ang));
    ctx.closePath(); ctx.fill();
  }
  function ray(ctx, a, b, color, w = 2.2) { line(ctx, a, b, color, w); head(ctx, a, b, color); }
  function dot(ctx, p, color, r = 4, ring = false) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.X, p.Y, r, 0, 2 * Math.PI); ctx.fill();
    if (ring) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
  function cross(ctx, p, color, s = 6) {
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(p.X - s, p.Y - s); ctx.lineTo(p.X + s, p.Y + s); ctx.moveTo(p.X + s, p.Y - s); ctx.lineTo(p.X - s, p.Y + s); ctx.stroke();
  }
  function arrowShape(ctx, a, b, color, w = 3.2, dash = null) {
    line(ctx, a, b, color, w, dash);
    const ang = Math.atan2(b.Y - a.Y, b.X - a.X), s = 11;
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(b.X, b.Y);
    ctx.lineTo(b.X - s * Math.cos(ang - 0.45), b.Y - s * Math.sin(ang - 0.45));
    ctx.lineTo(b.X - s * Math.cos(ang + 0.45), b.Y - s * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
  }
  // 水平尺寸標註
  function dimH(ctx, a, b, y, label, color) {
    ctx.strokeStyle = color; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.moveTo(a, y - 5); ctx.lineTo(a, y + 5); ctx.moveTo(b, y - 5); ctx.lineTo(b, y + 5); ctx.stroke();
    halo(ctx, label, (a + b) / 2, y + 12, color, 12, 'center', 'middle');
  }
  // 直立尺寸標註
  function dimV(ctx, x, a, b, label, color, side = 'left') {
    ctx.strokeStyle = color; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x, a); ctx.lineTo(x, b); ctx.moveTo(x - 5, a); ctx.lineTo(x + 5, a); ctx.moveTo(x - 5, b); ctx.lineTo(x + 5, b); ctx.stroke();
    if (label) halo(ctx, label, x + (side === 'left' ? -8 : 8), (a + b) / 2, color, 12, side === 'left' ? 'right' : 'left', 'middle');
  }
  const cm = v => `${Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1)} cm`;

  // ---------- 參數 ----------
  function read(api) {
    const n = id => api.number(id);
    return {
      mode: api.$('pm-mode').value,
      obj: api.$('pm-obj').value,
      d: n('pm-d'), h: n('pm-h'), ex: n('pm-ex'), ey: n('pm-ey'), mb: n('pm-mb'), ml: n('pm-ml'),
      fan: api.$('pm-fan').checked, eye: api.$('pm-eye').checked, normal: api.$('pm-normal').checked, zone: api.$('pm-zone').checked,
      A: { H: n('pm-HA'), e: n('pm-eA'), d: n('pm-dA') },
      B: { H: n('pm-HB'), e: n('pm-eB'), d: n('pm-dB') },
      target: api.$('pm-target').value, auto: api.$('pm-auto').value === 'auto',
      pmb: n('pm-pmb'), pml: n('pm-pml'), guide: api.$('pm-guide').checked, img: api.$('pm-img').checked
    };
  }
  // 眼睛 (ex, ey) 看物點 (qx, qy) 的像：鏡面上的交點高度
  const mirrorHit = (ex, ey, qx, qy) => ey + (qy - ey) * ex / (ex + qx);
  // 看全身需要的鏡面
  function need(viewer, target) {
    const E = viewer.H - viewer.e, s = viewer.d + target.d;
    return { lo: E * target.d / s, hi: (E * target.d + target.H * viewer.d) / s };
  }
  // 現在的鏡子 [m0, m1] 讓 viewer 看到 target 身上哪一段
  function seen(viewer, target, m0, m1) {
    const E = viewer.H - viewer.e, s = viewer.d + target.d;
    const toY = ym => (ym * s - E * target.d) / viewer.d;
    const a = Math.max(0, toY(m0)), b = Math.min(target.H, toY(m1));
    return b > a ? { a, b } : null;
  }
  function pairsFor(P) {
    if (P.mode === 'self') return [['A', 'A']];
    return { AB: [['A', 'B']], BA: [['B', 'A']], mutual: [['A', 'B'], ['B', 'A']], all: [['A', 'A'], ['B', 'B'], ['A', 'B'], ['B', 'A']] }[P.target];
  }

  // ---------- 模式一：成像光路圖 ----------
  function drawRay(ctx, r, P, compact) {
    const xmin = -70, xmax = 90, ymin = -12, ymax = 72;
    const s = Math.min((r.w - 20) / (xmax - xmin), (r.h - 44) / (ymax - ymin));
    const ox = r.x + 10 + (-xmin) * s + ((r.w - 20) - (xmax - xmin) * s) / 2, oy = r.y + 24 + ymax * s;
    const S = (x, y) => ({ X: ox + x * s, Y: oy - y * s });
    layout = { mode: 'ray', S, inv: (X, Y) => ({ x: (X - ox) / s, y: (oy - Y) / s }) };
    const m0 = P.mb, m1 = P.mb + P.ml;
    const Q = [{ x: P.d, y: P.h, c: C.tip, name: '頂端' }];
    if (P.obj === 'arrow') Q.push({ x: P.d, y: 0, c: C.base, name: '底端' });
    const E = { x: P.ex, y: P.ey };

    // 鏡後區域
    ctx.fillStyle = '#f1f5f9'; ctx.fillRect(r.x, r.y, S(0, 0).X - r.x, r.h);
    text(ctx, '鏡後（虛像）', r.x + 8, r.y + 14, C.muted, 13, 'left', 'middle', 'bold ');
    text(ctx, '鏡前', S(0, 0).X + 8, r.y + 14, C.muted, 13, 'left', 'middle', 'bold ');
    // 桌面
    line(ctx, S(xmin, 0), S(xmax, 0), C.floor, 1.2, [4, 4]);

    // 看得到像的區域：像點經鏡子兩端的光錐
    if (P.zone) {
      const far = xmax + 20;
      Q.forEach((q, i) => {
        const yAt = (ym, x) => ym + (ym - q.y) * x / q.x;
        ctx.fillStyle = i ? 'rgba(8,145,178,.13)' : 'rgba(234,88,12,.13)';
        ctx.beginPath();
        const a = S(0, m0), b = S(0, m1), c = S(far, yAt(m1, far)), d = S(far, yAt(m0, far));
        ctx.moveTo(a.X, a.Y); ctx.lineTo(b.X, b.Y); ctx.lineTo(c.X, c.Y); ctx.lineTo(d.X, d.Y); ctx.closePath(); ctx.fill();
        for (const ym of [m0, m1]) line(ctx, S(-q.x, q.y), S(far, yAt(ym, far)), q.c, 1, [3, 4], 0.5);
      });
      halo(ctx, P.obj === 'arrow' ? '兩色重疊的區域：看得到整個像' : '色塊內：看得到像', S(xmax, 0).X - 6, S(0, ymax).Y + 30, C.ink, 13, 'right');
    }

    // 從頂端發出的多條光線（反射定律）
    if (P.fan) {
      const q = Q[0], k = compact ? 4 : 6;
      for (let i = 0; i < k; i += 1) {
        const ym = m0 + (m1 - m0) * (i + 0.5) / k;
        const M = S(0, ym);
        const out = { x: 120, y: ym + (ym - q.y) * 120 / q.x };
        line(ctx, S(q.x, q.y), M, C.tip, 1.3, null, 0.55);
        line(ctx, M, S(out.x, out.y), C.tip, 1.3, null, 0.55);
        head(ctx, M, S(out.x, out.y), C.tip, 8, 0.2);
        line(ctx, M, S(-q.x, q.y), C.tip, 1, [4, 4], 0.55);
      }
    }

    // 物與像
    const drawObj = (x, col, dash) => {
      if (P.obj === 'arrow') arrowShape(ctx, S(x, 0), S(x, P.h), col, 3.2, dash);
      else { dot(ctx, S(x, P.h), col, 6); if (dash) { ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(S(x, P.h).X, S(x, P.h).Y, 9, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]); } }
    };
    drawObj(-P.d, C.img, [6, 4]);
    drawObj(P.d, C.obj, null);
    halo(ctx, '物', S(P.d, P.h).X, S(P.d, P.h).Y - 14, C.obj, 14, 'center');
    haloIn(ctx, ctx.canvas.clientWidth, compact ? '像' : '像（虛像）', S(-P.d, P.h).X, S(-P.d, P.h).Y - 14, C.img, 14, 'center');
    // 物距＝像距
    const dy = S(0, 0).Y + 22;
    const tight = S(P.d, 0).X - S(0, 0).X < 84;   // 太近時省略數字，免得兩個標籤疊在一起
    dimH(ctx, S(-P.d, 0).X, S(0, 0).X, dy, compact || tight ? '像距' : `像距 ${cm(P.d)}`, C.img);
    dimH(ctx, S(0, 0).X, S(P.d, 0).X, dy, compact || tight ? '物距' : `物距 ${cm(P.d)}`, C.obj);

    // 進入眼睛的光線
    const res = [];
    for (const q of Q) {
      const ym = mirrorHit(E.x, E.y, q.x, q.y), ok = ym >= m0 - 1e-6 && ym <= m1 + 1e-6;
      res.push({ q, ym, ok });
      if (!P.eye) continue;
      const M = S(0, ym);
      if (ok) {
        ray(ctx, S(q.x, q.y), M, q.c, 2.6);
        ray(ctx, M, S(E.x, E.y), q.c, 2.6);
        line(ctx, M, S(-q.x, q.y), q.c, 1.8, [6, 5]);
      } else {
        line(ctx, S(E.x, E.y), S(-q.x, q.y), C.bad, 1.4, [3, 5], 0.7);
        cross(ctx, M, C.bad);
      }
    }
    // 法線與入射角、反射角（頂端那條）
    const t = res[0];
    if (P.normal && P.eye && t.ok) {
      const M = S(0, t.ym), L = 26 * s / 8 + 30;
      line(ctx, { X: M.X - 18, Y: M.Y }, { X: M.X + L + 20, Y: M.Y }, C.normal, 1.2, [5, 4]);
      if (!compact) halo(ctx, '法線', M.X + L + 22, M.Y, C.normal, 12, 'left');
      const aIn = Math.atan2(-(t.q.y - t.ym), t.q.x), aOut = Math.atan2(-(E.y - t.ym), E.x);   // 畫面座標的角度（y 向下）
      const R1 = 34;
      ctx.strokeStyle = C.ang; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(M.X, M.Y, R1, Math.min(0, aIn), Math.max(0, aIn)); ctx.stroke();
      ctx.beginPath(); ctx.arc(M.X, M.Y, R1 + 7, Math.min(0, aOut), Math.max(0, aOut)); ctx.stroke();
      const iDeg = Math.abs(Math.atan2(t.q.y - t.ym, t.q.x)) * DEG;
      halo(ctx, compact ? 'i' : `i = ${iDeg.toFixed(1)}°`, M.X + R1 + 12, M.Y + (aIn > 0 ? 16 : -16) * 1.2, C.ang, 12, 'left');
      halo(ctx, compact ? 'r' : `r = ${iDeg.toFixed(1)}°`, M.X + R1 + 12, M.Y + (aOut > 0 ? 16 : -16) * 1.2 + (Math.sign(aIn) === Math.sign(aOut) ? (aOut > 0 ? 16 : -16) : 0), C.ang, 12, 'left');
    }

    // 鏡子
    const a = S(0, m0), b = S(0, m1);
    ctx.fillStyle = C.mirrorFill; ctx.fillRect(a.X - 4, b.Y, 8, a.Y - b.Y);
    line(ctx, a, b, C.mirror, 4);
    ctx.strokeStyle = C.mirror; ctx.lineWidth = 1;
    for (let y = b.Y + 4; y < a.Y; y += 8) { ctx.beginPath(); ctx.moveTo(a.X - 4, y); ctx.lineTo(a.X - 10, y + 6); ctx.stroke(); }
    if (b.Y > 34) halo(ctx, '平面鏡', b.X, b.Y - 12, C.mirror, 13, 'center');
    else halo(ctx, '平面鏡', b.X + 9, 36, C.mirror, 13, 'left');   // 鏡子頂到上緣：標籤移到鏡子右側，避開「鏡前」
    line(ctx, S(0, ymin + 2), a, C.mirror, 1, [2, 4], 0.6);
    line(ctx, b, S(0, ymax - 4), C.mirror, 1, [2, 4], 0.6);

    // 眼睛
    const EP = S(E.x, E.y);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = C.ink; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(EP.X, EP.Y, 13, 8, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    dot(ctx, { X: EP.X - 4, Y: EP.Y }, C.ink, 4);
    haloIn(ctx, ctx.canvas.clientWidth, compact ? '眼' : '眼睛（可拖曳）', EP.X, EP.Y + 20, C.ink, 12, 'center');
    if (!compact) halo(ctx, P.obj === 'arrow' ? '拖曳箭頭頂端可移動物體' : '拖曳光點可移動', S(P.d, P.h).X + 10, S(P.d, P.h).Y + 14, C.muted, 11, 'left', 'middle', '');
    return { res, m0, m1 };
  }

  // ---------- 模式二、三：人與鏡子 ----------
  function drawPerson(ctx, S, x, p, color, ghost, label) {
    const H = p.H, rH = Math.max(7, H * 0.065), E = H - p.e;
    const top = S(x, H), foot = S(x, 0), c = S(x, H - rH), neck = S(x, H - 2 * rH), hip = S(x, H * 0.47);
    const k = (foot.Y - top.Y) / H;         // px / cm
    ctx.save();
    ctx.globalAlpha = ghost ? 0.38 : 1;
    if (ghost) ctx.setLineDash([5, 4]);
    ctx.strokeStyle = color; ctx.lineWidth = ghost ? 2 : 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(c.X, c.Y, rH * k, 0, 2 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(neck.X, neck.Y); ctx.lineTo(hip.X, hip.Y);
    ctx.moveTo(hip.X, hip.Y); ctx.lineTo(foot.X - 9 * k, foot.Y); ctx.moveTo(hip.X, hip.Y); ctx.lineTo(foot.X + 9 * k, foot.Y);
    const sh = S(x, H * 0.78), hand = S(x, H * 0.5);
    ctx.moveTo(sh.X, sh.Y); ctx.lineTo(hand.X - 10 * k, hand.Y); ctx.moveTo(sh.X, sh.Y); ctx.lineTo(hand.X + 10 * k, hand.Y);
    ctx.stroke();
    ctx.setLineDash([]);
    const eye = S(x, E);
    dot(ctx, eye, color, 3.2);
    ctx.restore();
    if (label) halo(ctx, label, top.X, top.Y - 12, color, 13, 'center');
    return { eye: S(x, E), top, foot };
  }

  function drawPeople(ctx, r, P, compact) {
    const people = P.mode === 'self' ? { A: P.A } : { A: P.A, B: P.B };
    const pairs = pairsFor(P);
    const dmax = Math.max(...Object.values(people).map(p => p.d));
    const Hmax = Math.max(...Object.values(people).map(p => p.H));
    const xmin = P.img ? -dmax - 30 : -45, xmax = dmax + 40, ymax = Hmax + 28;
    const s = Math.min((r.w - 20) / (xmax - xmin), (r.h - 90) / ymax);
    const ox = r.x + 10 + (-xmin) * s + ((r.w - 20) - (xmax - xmin) * s) / 2, oy = r.y + r.h - 56;
    const S = (x, y) => ({ X: ox + x * s, Y: oy - y * s });
    layout = { mode: 'people', S, inv: (X, Y) => ({ x: (X - ox) / s, y: (oy - Y) / s }), people };

    // 需要的鏡面與鏡子
    const needs = pairs.map(([v, t]) => ({ v, t, ...need(people[v], people[t]) }));
    const lo = Math.min(...needs.map(n => n.lo)), hi = Math.max(...needs.map(n => n.hi));
    const m0 = P.auto ? lo : P.pmb, m1 = P.auto ? hi : P.pmb + P.pml;

    // 牆、地板
    const W0 = S(0, 0);
    ctx.fillStyle = '#f1f5f9'; ctx.fillRect(r.x, r.y, W0.X - r.x, r.h);
    text(ctx, P.img ? '鏡中的像' : '牆', r.x + 8, r.y + 14, C.muted, 13, 'left', 'middle', 'bold ');
    line(ctx, S(xmin, 0), S(xmax, 0), C.floor, 2);
    line(ctx, S(0, 0), S(0, ymax - 6), '#cbd5e1', 6);

    // 像
    const pc = { A: C.A, B: C.B };
    if (P.img) for (const [k, p] of Object.entries(people)) drawPerson(ctx, S, -p.d, p, pc[k], true, compact ? '' : `${k} 的像`);

    // 輔助線（看自己時：頭頂與眼睛的中點、眼睛高度的一半）
    if (P.guide && P.mode === 'self') {
      const p = P.A, E = p.H - p.e;
      const gx = p.d + p.H * 0.1;
      for (const [y, s2, dy] of [[(p.H + E) / 2, compact ? '中點' : '頭頂與眼睛的中點', -9], [E / 2, '眼高的一半', 0]]) {
        line(ctx, S(0, y), S(gx, y), C.need, 1, [4, 4], 0.8);
        if (compact) halo(ctx, s2, S(0, y).X + 12, S(0, y).Y + (dy ? -9 : 9), C.need, 12, 'left');
        else haloIn(ctx, ctx.canvas.clientWidth, s2, S(gx, y).X + 6, S(gx, y).Y + dy, C.need, 12, 'left');
      }
      line(ctx, S(p.d - 18, p.H), S(0, p.H), C.muted, 1, [2, 4], 0.6);
      line(ctx, S(p.d - 18, E), S(0, E), C.muted, 1, [2, 4], 0.6);
    }

    // 視線：看到對方（或自己）的頭頂與腳
    const out = [];
    for (const n of needs) {
      const V = people[n.v], T = people[n.t];
      const E = V.H - V.e, eye = S(V.d, E);
      const col = pc[n.v];
      const vis = seen(V, T, m0, m1);
      out.push({ ...n, vis });
      for (const [y, nm] of [[T.H, '頭'], [0, '腳']]) {
        const ym = mirrorHit(V.d, E, T.d, y), M = S(0, ym);
        if (ym >= m0 - 1e-6 && ym <= m1 + 1e-6) {
          ray(ctx, S(T.d, y), M, col, 2);
          ray(ctx, M, eye, col, 2);
          if (P.img) line(ctx, M, S(-T.d, y), col, 1.4, [6, 5], 0.8);
        } else {
          line(ctx, eye, M, C.bad, 1.3, [3, 5], 0.75);
          if (P.img) line(ctx, M, S(-T.d, y), C.bad, 1.3, [3, 5], 0.5);
          cross(ctx, M, C.bad);
        }
      }
    }

    // 人
    for (const [k, p] of Object.entries(people)) {
      drawPerson(ctx, S, p.d, p, pc[k], false, P.mode === 'self' ? `身高 ${p.H} cm` : `${k}：${p.H} cm`);
    }

    // 鏡子
    const a = S(0, m0), b = S(0, m1);
    ctx.fillStyle = C.mirrorFill; ctx.fillRect(a.X - 5, b.Y, 10, a.Y - b.Y);
    line(ctx, a, b, C.mirror, 4);
    // 需要的鏡面（綠色）
    needs.forEach((n, i) => {
      const x = W0.X + 9 + i * 6;
      line(ctx, { X: x, Y: S(0, n.lo).Y }, { X: x, Y: S(0, n.hi).Y }, pc[n.v], 3.5, null, 0.85);
    });
    // 尺寸：鏡長與離地高度（畫在牆的左側）
    const dx = W0.X - (P.img ? 14 : 12);
    dimV(ctx, dx, a.Y, b.Y, `鏡長 ${cm(m1 - m0)}`, C.mirror, 'left');
    dimV(ctx, dx, W0.Y, a.Y, '', C.muted, 'left');
    halo(ctx, `下緣離地 ${cm(m0)}`, dx - 8, (W0.Y + a.Y) / 2, C.muted, 12, 'right');
    // 距離
    for (const [k, p] of Object.entries(people)) {
      const yy = W0.Y + 16 + (k === 'B' ? 16 : 0);
      dimH(ctx, W0.X, S(p.d, 0).X, yy, `${P.mode === 'self' ? '' : `${k} `}離鏡 ${cm(p.d)}`, pc[k]);
    }
    return { out, lo, hi, m0, m1, needs };
  }

  // ---------- 外掛 ----------
  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>平面鏡成像：光路圖與最小鏡子</h2>
  <p class="module-copy">平面鏡的像在鏡後、與物等距、等大、正立的虛像。從物點射到鏡面的光遵守反射定律，反射光的延長線都交於像點；眼睛沿著反射光往回看，就「看到」像。用同樣的光路，可以算出看到自己全身、或看到別人全身所需要的最小鏡子。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>物、A</span><span class="purple"><i class="dot"></i>像</span><span class="orange"><i class="dot"></i>光線、B</span><span style="color:#0f766e"><i class="dot" style="background:#0f766e"></i>平面鏡</span><span class="red"><i class="dot"></i>看不到（光線沒有打在鏡子上）</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="pm-b1">像<small></small></div>
  <div class="badge" id="pm-b2">鏡子<small></small></div>
  <div class="badge" id="pm-b3">看到<small></small></div>
  <div class="badge" id="pm-b4">規律<small></small></div>
</div>
<div class="plot-wrap"><canvas id="pm-canvas" role="img" aria-label="平面鏡成像的光路圖：物體在鏡前，虛像在鏡後等距處，反射光的延長線交於像點；另外兩個模式畫出人照鏡子看到全身、以及兩個人互相看到對方所需要的鏡子位置與長度。"></canvas></div>
<div class="controls">
  <div class="control"><label for="pm-mode">模式</label>
    <select id="pm-mode"><option value="ray" selected>成像光路圖</option><option value="self">看到自己全身的最小鏡子</option><option value="two">兩個人看到彼此的最小鏡子</option></select></div>
  <div class="control" data-for="ray"><label for="pm-obj">物體</label>
    <select id="pm-obj"><option value="arrow" selected>箭頭（有大小的物體）</option><option value="point">點光源</option></select></div>
  <div class="control" data-for="ray"><label for="pm-d">物距：<span id="pm-d-out">30 cm</span></label><input id="pm-d" type="range" min="8" max="70" step="1" value="30"></div>
  <div class="control" data-for="ray"><label for="pm-h">物高：<span id="pm-h-out">20 cm</span></label><input id="pm-h" type="range" min="4" max="50" step="1" value="20"></div>
  <div class="control" data-for="ray"><label for="pm-ex">眼睛到鏡子的距離：<span id="pm-ex-out">55 cm</span></label><input id="pm-ex" type="range" min="8" max="85" step="1" value="55"></div>
  <div class="control" data-for="ray"><label for="pm-ey">眼睛高度：<span id="pm-ey-out">40 cm</span></label><input id="pm-ey" type="range" min="0" max="68" step="1" value="40"></div>
  <div class="control" data-for="ray"><label for="pm-mb">鏡子下緣高度：<span id="pm-mb-out">5 cm</span></label><input id="pm-mb" type="range" min="-8" max="60" step="1" value="5"></div>
  <div class="control" data-for="ray"><label for="pm-ml">鏡子長度：<span id="pm-ml-out">45 cm</span></label><input id="pm-ml" type="range" min="2" max="76" step="1" value="45"></div>

  <div class="control" data-for="self two"><label for="pm-HA"><span id="pm-HA-name">A 的身高</span>：<span id="pm-HA-out">170 cm</span></label><input id="pm-HA" type="range" min="100" max="200" step="1" value="170"></div>
  <div class="control" data-for="self two"><label for="pm-eA"><span id="pm-eA-name">A 眼睛到頭頂</span>：<span id="pm-eA-out">10 cm</span></label><input id="pm-eA" type="range" min="5" max="16" step="1" value="10"></div>
  <div class="control" data-for="self two"><label for="pm-dA"><span id="pm-dA-name">A 離鏡子</span>：<span id="pm-dA-out">100 cm</span></label><input id="pm-dA" type="range" min="30" max="300" step="5" value="100"></div>
  <div class="control" data-for="two"><label for="pm-HB">B 的身高：<span id="pm-HB-out">120 cm</span></label><input id="pm-HB" type="range" min="90" max="200" step="1" value="120"></div>
  <div class="control" data-for="two"><label for="pm-eB">B 眼睛到頭頂：<span id="pm-eB-out">9 cm</span></label><input id="pm-eB" type="range" min="5" max="16" step="1" value="9"></div>
  <div class="control" data-for="two"><label for="pm-dB">B 離鏡子：<span id="pm-dB-out">200 cm</span></label><input id="pm-dB" type="range" min="30" max="300" step="5" value="200"></div>
  <div class="control" data-for="two"><label for="pm-target">要看到誰的全身</label>
    <select id="pm-target"><option value="AB">A 看到 B 的全身</option><option value="BA">B 看到 A 的全身</option><option value="mutual" selected>兩人都看到對方的全身</option><option value="all">兩人都看到自己與對方的全身</option></select></div>
  <div class="control" data-for="self two"><label for="pm-auto">鏡子</label>
    <select id="pm-auto"><option value="auto" selected>自動擺成最小的鏡子</option><option value="manual">自己調整位置與長度</option></select></div>
  <div class="control" data-for="manual"><label for="pm-pmb">鏡子下緣離地：<span id="pm-pmb-out">80 cm</span></label><input id="pm-pmb" type="range" min="0" max="200" step="1" value="80"></div>
  <div class="control" data-for="manual"><label for="pm-pml">鏡子長度：<span id="pm-pml-out">85 cm</span></label><input id="pm-pml" type="range" min="5" max="200" step="1" value="85"></div>
</div>
<div class="checks">
  <label class="check" data-for="ray"><input type="checkbox" id="pm-fan" checked>物點發出的多條光線（延長線交於像點）</label>
  <label class="check" data-for="ray"><input type="checkbox" id="pm-eye" checked>進入眼睛的光線</label>
  <label class="check" data-for="ray"><input type="checkbox" id="pm-normal" checked>法線、入射角與反射角</label>
  <label class="check" data-for="ray"><input type="checkbox" id="pm-zone">看得到像的區域</label>
  <label class="check" data-for="self two"><input type="checkbox" id="pm-img" checked>畫出鏡中的像</label>
  <label class="check" data-for="self"><input type="checkbox" id="pm-guide" checked>中點輔助線</label>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"pm-mode":"ray","pm-obj":"arrow","pm-d":30,"pm-h":20,"pm-ex":55,"pm-ey":40,"pm-mb":5,"pm-ml":45}'>成像光路圖</button>
  <button type="button" class="preset" data-set='{"pm-mode":"ray","pm-obj":"point","pm-d":30,"pm-h":25,"pm-ex":55,"pm-ey":40,"pm-mb":5,"pm-ml":45}'>點光源：延長線交於一點</button>
  <button type="button" class="preset" data-set='{"pm-mode":"ray","pm-obj":"arrow","pm-d":30,"pm-h":20,"pm-ex":55,"pm-ey":40,"pm-mb":20,"pm-ml":10}'>鏡子太短：只看到一部分</button>
  <button type="button" class="preset" id="pm-fit" data-for="ray">把鏡子調成剛好看到整個像</button>
  <button type="button" class="preset" data-set='{"pm-mode":"self","pm-HA":170,"pm-eA":10,"pm-dA":100,"pm-auto":"auto"}'>看到全身的最小鏡子</button>
  <button type="button" class="preset" data-set='{"pm-mode":"self","pm-HA":170,"pm-eA":10,"pm-dA":260,"pm-auto":"auto"}'>站遠一點：鏡長不變</button>
  <button type="button" class="preset" data-set='{"pm-mode":"self","pm-HA":170,"pm-eA":10,"pm-dA":120,"pm-auto":"manual","pm-pmb":100,"pm-pml":85}'>鏡子掛太高：看不到腳</button>
  <button type="button" class="preset" data-set='{"pm-mode":"two","pm-HA":175,"pm-eA":10,"pm-dA":80,"pm-HB":115,"pm-eB":9,"pm-dB":200,"pm-target":"mutual","pm-auto":"auto"}'>大人與小孩互看全身</button>
  <button type="button" class="preset" data-set='{"pm-mode":"two","pm-HA":175,"pm-eA":10,"pm-dA":80,"pm-HB":115,"pm-eB":9,"pm-dB":200,"pm-target":"all","pm-auto":"auto"}'>兩人都看到自己與對方</button>
</div>
<section class="teacher-note">
  <p><strong>光路圖的畫法：</strong>先在鏡後等距處畫出像點，再把眼睛和像點連成直線，與鏡面的交點就是反射點；從物點畫到反射點（入射光）、再從反射點畫到眼睛（反射光），鏡後的部分畫虛線（光沒有真的到鏡後）。勾選「多條光線」可以看到：物點射向鏡子各處的光，反射後的延長線全部交於同一個像點。所以不論眼睛在哪裡，看到的像都在同一個位置。</p>
  <p><strong>看到整個像：</strong>拖曳眼睛或縮短鏡子，光線沒有打在鏡子上的那一端就看不到（紅色 ×）。勾選「看得到像的區域」：眼睛要在兩個色塊重疊的範圍內，才看得到整個像。</p>
  <p><strong>最小鏡子：</strong>看自己全身時，鏡子上緣在頭頂與眼睛的中點、下緣在眼睛高度的一半，長度是身高的一半，和站多遠無關。兩個人時，A 看 B 需要的長度是 H<sub>B</sub>·d<sub>A</sub>/(d<sub>A</sub> + d<sub>B</sub>)：看的人站得近、被看的人站得遠，需要的鏡子就短。要兩人都看到對方，鏡子要同時涵蓋兩段（圖中牆邊的彩色線）。本模擬只看側面，假設兩人左右錯開站，不會擋住彼此。</p>
</section>
<style>#pm-canvas{height:min(72vh,600px);min-height:520px;touch-action:none}
@media (max-width:760px){#pm-canvas{height:600px;min-height:580px}}</style>`,

    init(api) {
      const cv = api.$('pm-canvas');
      let drag = null;
      const setVal = (id, v) => {
        const el = api.$(id), step = Number(el.step) || 1;
        const q = Math.max(Number(el.min), Math.min(Number(el.max), Math.round(v / step) * step));
        el.value = String(q);
      };
      const pos = e => { const b = cv.getBoundingClientRect(); return { X: e.clientX - b.left, Y: e.clientY - b.top }; };
      cv.addEventListener('pointerdown', e => {
        if (!layout) return;
        const p = pos(e), P = read(api);
        if (layout.mode === 'ray') {
          const tip = layout.S(P.d, P.h), eye = layout.S(P.ex, P.ey);
          if (Math.hypot(p.X - eye.X, p.Y - eye.Y) < 24) drag = 'eye';
          else if (Math.hypot(p.X - tip.X, p.Y - tip.Y) < 24) drag = 'obj';
          else if (P.obj === 'arrow' && Math.abs(p.X - tip.X) < 16 && p.Y > tip.Y && p.Y < layout.S(0, 0).Y + 4) drag = 'objx';
        } else {
          let best = 1e9;
          for (const [k, person] of Object.entries(layout.people)) {
            const top = layout.S(person.d, person.H), foot = layout.S(person.d, 0);
            const dd = Math.abs(p.X - top.X);
            if (dd < 26 && p.Y > top.Y - 20 && p.Y < foot.Y + 8 && dd < best) { best = dd; drag = k; }
          }
        }
        if (drag) { cv.setPointerCapture(e.pointerId); e.preventDefault(); }
      });
      cv.addEventListener('pointermove', e => {
        if (!drag || !layout) return;
        const w = layout.inv(pos(e).X, pos(e).Y);
        if (drag === 'eye') { setVal('pm-ex', w.x); setVal('pm-ey', w.y); }
        else if (drag === 'obj') { setVal('pm-d', w.x); setVal('pm-h', w.y); }
        else if (drag === 'objx') setVal('pm-d', w.x);
        else setVal(`pm-d${drag}`, w.x);
        document.querySelectorAll('#panel-planemirror .preset').forEach(b => b.classList.remove('active'));
        api.redraw();
      });
      const end = e => { drag = null; if (cv.hasPointerCapture(e.pointerId)) cv.releasePointerCapture(e.pointerId); };
      cv.addEventListener('pointerup', end);
      cv.addEventListener('pointercancel', end);
      api.$('pm-fit').addEventListener('click', () => {
        const P = read(api);
        const ys = [mirrorHit(P.ex, P.ey, P.d, P.h)];
        if (P.obj === 'arrow') ys.push(mirrorHit(P.ex, P.ey, P.d, 0));
        const lo = Math.min(...ys), hi = Math.max(...ys);
        setVal('pm-mb', Math.floor(lo)); setVal('pm-ml', Math.max(2, Math.ceil(hi) - Math.floor(lo)));
        api.redraw();
      });
    },

    playback() { return 1; },
    reset() {},

    draw(api) {
      const P = read(api);
      const panel = api.$('panel-planemirror');
      panel.querySelectorAll('[data-for]').forEach(el => {
        const tags = el.dataset.for.split(' ');
        const on = tags.includes(P.mode) || (tags.includes('manual') && P.mode !== 'ray' && !P.auto);
        el.style.display = on ? '' : 'none';
      });
      const self = P.mode === 'self';
      api.setText('pm-HA-name', self ? '身高' : 'A 的身高');
      api.setText('pm-eA-name', self ? '眼睛到頭頂' : 'A 眼睛到頭頂');
      api.setText('pm-dA-name', self ? '離鏡子' : 'A 離鏡子');
      for (const id of ['pm-d', 'pm-h', 'pm-ex', 'pm-ey', 'pm-mb', 'pm-ml', 'pm-HA', 'pm-eA', 'pm-dA', 'pm-HB', 'pm-eB', 'pm-dB', 'pm-pmb', 'pm-pml']) {
        api.setText(`${id}-out`, `${api.number(id)} cm`);
      }

      const cv = api.$('pm-canvas');
      const cw = cv.clientWidth || 800;
      if (cw < 680) {
        // 手機：寬度決定比例，畫布高度跟著內容
        let want;
        if (P.mode === 'ray') want = 84 * (cw - 20) / 160 + 60;
        else {
          const ps = P.mode === 'self' ? [P.A] : [P.A, P.B];
          const dmax = Math.max(...ps.map(p => p.d)), Hmax = Math.max(...ps.map(p => p.H));
          const span = (P.img ? 2 * dmax + 70 : dmax + 85);
          want = (Hmax + 28) * (cw - 20) / span + 110;
        }
        const px = `${Math.round(Math.max(300, Math.min(620, want)))}px`;
        if (cv.style.height !== px) { cv.style.height = px; cv.style.minHeight = '0'; }
      } else if (cv.style.height) { cv.style.height = ''; cv.style.minHeight = ''; }
      // 人的模式只左右拖曳：手機上下滑動仍可捲動頁面
      cv.style.touchAction = P.mode === 'ray' ? 'none' : 'pan-y';
      const { ctx, w, h } = api.resizeCanvas(cv);
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      const r = { x: 0, y: 0, w, h };
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h);

      if (P.mode === 'ray') {
        const R = drawRay(ctx, r, P, compact);
        const [t, b] = R.res;
        const allOk = R.res.every(x => x.ok), noneOk = R.res.every(x => !x.ok);
        api.$('pm-b1').innerHTML = `像距 = 物距 = ${cm(P.d)}<small>${P.obj === 'arrow' ? `像高 = 物高 = ${cm(P.h)}；正立、等大的虛像` : '像點在鏡後等距處'}</small>`;
        api.$('pm-b2').innerHTML = `鏡子：${cm(R.m0)} 到 ${cm(R.m1)}<small>長 ${cm(P.ml)}；鏡子大小不影響像的位置</small>`;
        if (P.obj === 'arrow') {
          const len = P.h * P.ex / (P.ex + P.d);
          api.$('pm-b3').innerHTML = `${allOk ? '看得到整個像' : noneOk ? '看不到像' : `只看到像的${t.ok ? '上半部（看不到底端）' : '下半部（看不到頂端）'}`}<small>這個眼睛位置至少需要鏡長 ${cm(len)}（${cm(Math.min(t.ym, b.ym))} 到 ${cm(Math.max(t.ym, b.ym))}）</small>`;
        } else {
          api.$('pm-b3').innerHTML = `${allOk ? '看得到像點' : '看不到像點'}<small>視線打在鏡面高度 ${cm(t.ym)} 處${allOk ? '' : '，那裡沒有鏡子'}</small>`;
        }
        const iDeg = Math.abs(Math.atan2(P.h - t.ym, P.d)) * DEG;
        api.$('pm-b4').innerHTML = t.ok ? `入射角 = 反射角 = ${iDeg.toFixed(1)}°<small>反射光的延長線通過像點</small>` : '反射定律：i = r<small>所有反射光的延長線都通過像點</small>';
      } else {
        const R = drawPeople(ctx, r, P, compact);
        const fmtSeen = (o, T) => {
          if (!o.vis) return '完全看不到';
          const full = o.vis.a <= 0.05 && o.vis.b >= T.H - 0.05;
          if (full) return '看得到全身';
          return `只看到 ${cm(o.vis.a)} 到 ${cm(o.vis.b)}${o.vis.a > 0.05 ? '（看不到腳）' : ''}${o.vis.b < T.H - 0.05 ? '（看不到頭頂）' : ''}`;
        };
        const ppl = { A: P.A, B: P.B };
        if (self) {
          const E = P.A.H - P.A.e, o = R.out[0];
          api.$('pm-b1').innerHTML = `最小鏡長 = 身高/2 = ${cm(P.A.H / 2)}<small>與站多遠無關（現在離鏡 ${cm(P.A.d)}）</small>`;
          api.$('pm-b2').innerHTML = `下緣離地 ${cm(E / 2)}，上緣 ${cm((P.A.H + E) / 2)}<small>下緣 = 眼高/2；上緣 = (身高 + 眼高)/2，眼高 ${cm(E)}</small>`;
          api.$('pm-b3').innerHTML = `${fmtSeen(o, P.A)}<small>${P.auto ? '鏡子已擺成最小' : `現在的鏡子：${cm(R.m0)} 到 ${cm(R.m1)}，長 ${cm(R.m1 - R.m0)}`}</small>`;
          api.$('pm-b4').innerHTML = '為什麼是一半？<small>像在鏡後等距處，鏡子剛好在眼睛和像的正中間，所以只需要像的一半高</small>';
        } else {
          const name = { AB: 'A 看 B', BA: 'B 看 A' };
          const lines = R.needs.map(n => `${n.v === n.t ? `${n.v} 看自己` : `${n.v} 看 ${n.t}`}：${cm(n.lo)}–${cm(n.hi)}`);
          api.$('pm-b1').innerHTML = `最小鏡子：離地 ${cm(R.lo)} 到 ${cm(R.hi)}<small>長 ${cm(R.hi - R.lo)}；${lines.join('；')}</small>`;
          const ab = need(P.A, P.B), ba = need(P.B, P.A);
          api.$('pm-b2').innerHTML = `A 看 B 需 ${cm(ab.hi - ab.lo)}，B 看 A 需 ${cm(ba.hi - ba.lo)}<small>長度 = 被看的人身高 × d看/(d看 + d被看)</small>`;
          const o = R.out.filter(x => x.v !== x.t);
          api.$('pm-b3').innerHTML = o.map(x => `${name[x.v + x.t]}：${fmtSeen(x, ppl[x.t])}`).join('<br>') + `<small>${P.auto ? '鏡子已擺成最小' : `現在的鏡子：${cm(R.m0)} 到 ${cm(R.m1)}`}</small>`;
          api.$('pm-b4').innerHTML = '看的人近、被看的人遠<small>需要的鏡子就短；兩人都要看到，鏡子要涵蓋兩段</small>';
        }
        if (P.auto) { api.$('pm-pmb').value = String(Math.round(R.lo)); api.$('pm-pml').value = String(Math.max(5, Math.round(R.hi - R.lo))); }
      }
    }
  };

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
