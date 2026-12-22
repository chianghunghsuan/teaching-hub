// 二維碰撞：兩個光滑圓盤在光滑桌面上斜碰。
// 光滑 → 衝量只沿兩圓心連線 n：J = (1+e) μ (w·n)，w = u₁−u₂，μ = m₁m₂/(m₁+m₂)；切線方向速度不變。
// 撞擊參數 b：碰前兩圓心在垂直於相對速度方向上的距離，以 R₁+R₂ 為單位；sinα = b，α 為 n 與 w 的夾角。
// 「黏在一起」：兩球一起以質心速度運動（忽略黏住後的轉動）。
(() => {
  const K = window.SIM_KIT, { C, num } = K, RAD = Math.PI / 180, TB = 1.6, TA = 2.2;
  const radius = m => .34 * Math.cbrt(m), hyp = v => Math.hypot(v[0], v[1]), ang = v => Math.atan2(v[1], v[0]) / RAD;
  const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1]];

  function solve(P) {
    const a = P.phi * RAD, u1 = [P.u1, 0], u2 = [P.u2 * Math.cos(a), P.u2 * Math.sin(a)], w = add(u1, u2, -1), W = hyp(w), M = P.m1 + P.m2;
    const vc = [(P.m1 * u1[0] + P.m2 * u2[0]) / M, (P.m1 * u1[1] + P.m2 * u2[1]) / M], R = radius(P.m1) + radius(P.m2), hit = W > .05;
    let v1 = u1, v2 = u2, n = [1, 0];
    if (hit) {
      const c = Math.sqrt(Math.max(0, 1 - P.b * P.b)), h = [w[0] / W, w[1] / W];
      n = [h[0] * c - h[1] * P.b, h[1] * c + h[0] * P.b];
      if (P.type === 'stick') { v1 = vc; v2 = vc; }
      else { const e = P.type === 'elastic' ? 1 : P.e, J = (1 + e) * P.m1 * P.m2 / M * (w[0] * n[0] + w[1] * n[1]); v1 = add(u1, n, -J / P.m1); v2 = add(u2, n, J / P.m2); }
    }
    const r1 = [-n[0] * R * P.m2 / M, -n[1] * R * P.m2 / M], r2 = [n[0] * R * P.m1 / M, n[1] * R * P.m1 / M];
    const k = (x, y) => .5 * P.m1 * (x[0] ** 2 + x[1] ** 2) + .5 * P.m2 * (y[0] ** 2 + y[1] ** 2);
    return { u1, u2, v1, v2, vc, n, r1, r2, hit, R, K0: k(u1, u2), K1: k(v1, v2) };
  }

  K.define('collision2d', {
    title: '二維碰撞：斜碰與動量守恆', speed: .6, height: 540, phoneHeight: 980,
    copy: '兩球在光滑桌面上斜著相撞。碰撞時只有彼此的作用力，所以<b>總動量的 x、y 分量各自守恆</b>：<span data-latex="m_1\\vec u_1+m_2\\vec u_2=m_1\\vec v_1+m_2\\vec v_2"></span>。衝量只沿著兩球心的連線，切線方向的速度不變。',
    legend: [[C.a, '球 1'], [C.b, '球 2'], [C.v, '速度'], [C.cm, '質心與總動量'], [C.f, '衝量方向（球心連線）']],
    controls: [
      { id: 'type', label: '碰撞類型', options: [['elastic', '彈性碰撞（e = 1）'], ['part', '非彈性（自訂 e）'], ['stick', '完全非彈性（黏在一起）']] },
      { id: 'b', label: '偏離程度 b', min: -.95, max: .95, step: .01, value: .5, fmt: v => `${num(v)}${Math.abs(v) < .005 ? '（正面撞）' : ''}` },
      { id: 'm1', label: '球 1 質量 m₁', min: .5, max: 5, step: .1, value: 1, fmt: v => `${v.toFixed(1)} kg` },
      { id: 'm2', label: '球 2 質量 m₂', min: .5, max: 5, step: .1, value: 1, fmt: v => `${v.toFixed(1)} kg` },
      { id: 'u1', label: '球 1 初速 u₁', min: 0, max: 4, step: .1, value: 3, fmt: v => `${v.toFixed(1)} m/s（向右）` },
      { id: 'u2', label: '球 2 初速 u₂', min: 0, max: 4, step: .1, value: 0, fmt: v => v ? `${v.toFixed(1)} m/s` : '0（靜止）' },
      { id: 'phi', label: '球 2 運動方向', min: -180, max: 180, step: 5, value: 90, fmt: v => `${num(v, 0)}°`, show: P => P.u2 > 0 },
      { id: 'e', label: '恢復係數 e', min: 0, max: 1, step: .05, value: .5, fmt: v => v.toFixed(2), show: P => P.type === 'part' },
      { id: 'frame', label: '觀察者', options: [['lab', '站在桌邊'], ['cm', '跟著質心走']] }
    ],
    presets: [
      ['撞球斜碰：分開 90°', { type: 'elastic', b: .5, m1: 1, m2: 1, u1: 3, u2: 0, phi: 90, e: .5, frame: 'lab' }],
      ['正面撞：交換速度', { type: 'elastic', b: 0, m1: 1, m2: 1, u1: 3, u2: 0, frame: 'lab' }],
      ['大球撞小球', { type: 'elastic', b: .4, m1: 4, m2: 1, u1: 2.5, u2: 0, frame: 'lab' }],
      ['小球撞大球：彈回', { type: 'elastic', b: .3, m1: .5, m2: 4, u1: 3.5, u2: 0, frame: 'lab' }],
      ['路口車禍：黏在一起', { type: 'stick', b: .2, m1: 2, m2: 3, u1: 3, u2: 2, phi: 90, frame: 'lab' }],
      ['質心觀察者', { type: 'elastic', b: .5, m1: 2, m2: 1, u1: 3, u2: 1, phi: 120, frame: 'cm' }]
    ],
    checks: [['vec', '顯示速度箭頭', true], ['trail', '顯示等時頻閃點', true], ['n', '顯示衝量方向', true]],
    note: `<p><strong>講法：</strong>先按「撞球斜碰」：質量相同、彈性、球 2 原本靜止時，碰後兩球方向<b>一定垂直</b>。右上的動量圖是關鍵：碰後的兩個動量箭頭頭尾相接，終點永遠落在總動量的箭頭尖端。改變 b，兩段會變長變短，終點卻不動。</p>
<p><strong>為什麼是 90°：</strong>質量相同時動量守恆給 <span data-latex="\\vec u_1=\\vec v_1+\\vec v_2"></span>，動能守恆給 <span data-latex="u_1^2=v_1^2+v_2^2"></span>，正是直角三角形。把碰撞類型改成「非彈性」，夾角就小於 90°。</p>
<p><strong>質心觀察者：</strong>跟著質心走時總動量是零，兩球永遠背對背；彈性碰撞只改變方向，速率都不變。</p>
<p><strong>簡化：</strong>球面光滑、不轉動。真實撞球有摩擦與旋轉，母球軌跡會再彎一些。桌面上可直接上下拖曳球 1 改變 b。</p>`,
    start: P => solve(P),
    loop: () => TB + TA + 1,
    badges(S, P) {
      const p = add([P.m1 * S.u1[0], P.m1 * S.u1[1]], S.u2, P.m2), s = v => `${num(hyp(v))} m/s`, d = v => hyp(v) < .005 ? '靜止' : `方向 ${num(ang(v), 1)}°`;
      let gap = Math.abs(ang(S.v1) - ang(S.v2)); if (gap > 180) gap = 360 - gap;
      const moving = hyp(S.v1) > .02 && hyp(S.v2) > .02, loss = S.K0 - S.K1;
      return [
        [`總動量 (${num(p[0])}, ${num(p[1])}) kg·m/s`, `大小 ${num(hyp(p))}；碰撞前後 x、y 分量都不變`],
        [`v₁ = ${s(S.v1)}，v₂ = ${s(S.v2)}`, `球 1 ${d(S.v1)}；球 2 ${d(S.v2)}`],
        [P.type === 'stick' ? '黏在一起，方向相同' : moving ? `碰後夾角 ${num(gap, 1)}°` : '其中一球停下', P.m1 === P.m2 && P.u2 === 0 && P.type === 'elastic' && moving ? '質量相同、彈性、一球靜止 → 必為 90°' : '由兩球碰後速度方向求得'],
        [`動能損失 ${num(Math.abs(loss) < 1e-9 ? 0 : loss)} J`, `${num(S.K0)} J → ${num(S.K1)} J${S.K0 ? `（剩 ${(S.K1 / S.K0 * 100).toFixed(0)}%）` : ''}`]
      ];
    },
    drag: {
      pick: (x, y, S) => S.ball1 && Math.hypot(x - S.ball1[0], y - S.ball1[1]) < S.ball1[2] + 14 ? { y, b: null } : null,
      move(h, x, y, S, P, put) { if (h.b === null) h.b = P.b; const b = h.b + (y - h.y) / (S.scale * S.R); put('b', Math.round(Math.max(-.95, Math.min(.95, b)) * 100) / 100); }
    },
    draw(g, S, P) {
      const { ctx, w, h, compact, now } = g, pad = 10, cm = P.frame === 'cm';
      const A = compact ? { x: pad, y: pad, w: w - 20, h: 400 } : { x: pad, y: pad, w: Math.round(w * .6), h: h - 20 };
      const B = compact ? { x: pad, y: 420, w: w - 20, h: 330 } : { x: A.x + A.w + pad, y: pad, w: w - A.w - 30, h: Math.round((h - 30) * .6) };
      const D = compact ? { x: pad, y: 760, w: w - 20, h: h - 770 } : { x: B.x, y: B.y + B.h + pad, w: B.w, h: h - 30 - B.h };
      K.panel(ctx, A, `俯視桌面（${cm ? '跟著質心走的觀察者' : '站在桌邊的觀察者'}）`, C.soft);
      const f = v => cm ? add(v, S.vc, -1) : v, t = Math.min(now, TB + TA) - TB, before = t < 0;
      const U1 = f(S.u1), U2 = f(S.u2), V1 = f(S.v1), V2 = f(S.v2), at = (r, u, v, q) => add(r, q < 0 ? u : v, q);
      const ends = [at(S.r1, U1, V1, -TB), at(S.r1, U1, V1, TA), at(S.r2, U2, V2, -TB), at(S.r2, U2, V2, TA)];
      const bx = [Math.min(...ends.map(p => p[0])) - 1, Math.max(...ends.map(p => p[0])) + 1], by = [Math.min(...ends.map(p => p[1])) - 1, Math.max(...ends.map(p => p[1])) + 1];
      const sc = Math.min((A.w - 30) / Math.max(5, bx[1] - bx[0]), (A.h - 60) / Math.max(4, by[1] - by[0]), 78), ox = A.x + A.w / 2 - (bx[0] + bx[1]) / 2 * sc, oy = A.y + 14 + A.h / 2 + (by[0] + by[1]) / 2 * sc;
      const X = p => [ox + p[0] * sc, oy - p[1] * sc]; S.scale = sc;
      ctx.save(); ctx.beginPath(); ctx.roundRect(A.x + 1, A.y + 30, A.w - 2, A.h - 31, 8); ctx.clip();
      ctx.strokeStyle = '#e3e9f0'; ctx.lineWidth = 1; ctx.beginPath();
      for (let i = Math.ceil((A.x - ox) / sc); ox + i * sc < A.x + A.w; i++) { ctx.moveTo(ox + i * sc, A.y); ctx.lineTo(ox + i * sc, A.y + A.h); }
      for (let i = Math.ceil((A.y - oy) / sc); oy + i * sc < A.y + A.h; i++) { ctx.moveTo(A.x, oy + i * sc); ctx.lineTo(A.x + A.w, oy + i * sc); }
      ctx.stroke();
      const R1 = radius(P.m1) * sc, R2 = radius(P.m2) * sc;
      for (const [r, u, v, c, R] of [[S.r1, U1, V1, C.a, R1], [S.r2, U2, V2, C.b, R2]]) {
        K.line(ctx, [X(at(r, u, v, -TB)), X(r), X(at(r, u, v, TA))], c, 1.2, [3, 5]);
        if (P.trail) for (let q = -TB; q <= t; q += .2) { const p = X(at(r, u, v, q)); K.disc(ctx, p[0], p[1], R, c, { alpha: .13, flat: true }); }
      }
      const c0 = f(S.vc), cmAt = q => [c0[0] * q, c0[1] * q];
      K.line(ctx, [X(cmAt(-TB)), X(cmAt(TA))], C.cm, 1.2, [7, 5]);
      if (P.n && S.hit && Math.abs(t) < .5) { const o = [(S.r1[0] * radius(P.m2) + S.r2[0] * radius(P.m1)) / S.R, (S.r1[1] * radius(P.m2) + S.r2[1] * radius(P.m1)) / S.R]; K.line(ctx, [X(add(o, S.n, -1.5)), X(add(o, S.n, 1.5))], C.f, 2, [6, 4]); }
      const p1 = X(at(S.r1, U1, V1, t)), p2 = X(at(S.r2, U2, V2, t)); S.ball1 = [...p1, R1];
      K.disc(ctx, p1[0], p1[1], R1, C.a, { label: '1' }); K.disc(ctx, p2[0], p2[1], R2, C.b, { label: '2' });
      const top = Math.max(hyp(U1), hyp(U2), hyp(V1), hyp(V2), .1), vs = Math.min(34, 105 / top);
      if (P.vec) for (const [p, v, R, n] of [[p1, before ? U1 : V1, R1, before ? 'u₁' : 'v₁'], [p2, before ? U2 : V2, R2, before ? 'u₂' : 'v₂']]) { const q = hyp(v); if (q > .03) K.vec(g, p[0] + v[0] / q * R, p[1] - v[1] / q * R, v[0] * vs, -v[1] * vs, C.v, n); }
      const pc = X(cmAt(t)); K.line(ctx, [[pc[0] - 6, pc[1]], [pc[0] + 6, pc[1]]], C.cm, 2.4); K.line(ctx, [[pc[0], pc[1] - 6], [pc[0], pc[1] + 6]], C.cm, 2.4); K.text(ctx, '質心', pc[0] + 9, pc[1] - 15, C.cm, { size: 12, bold: true, halo: true });
      ctx.restore();
      g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, !S.hit ? '兩球沒有相對速度，不會相撞' : before ? '碰撞前' : '碰撞後');
      K.text(ctx, '每格 1 m', A.x + A.w - 10, A.y + A.h - 13, C.muted, { size: 12, align: 'right' });

      // 動量向量圖：前後兩組都頭尾相接，終點相同
      K.panel(ctx, B, '動量向量圖：頭尾相接，終點不變');
      const P1 = [P.m1 * U1[0], P.m1 * U1[1]], P2 = [P.m2 * U2[0], P.m2 * U2[1]], Q1 = [P.m1 * V1[0], P.m1 * V1[1]], T = add(P1, P2);
      const pts = [[0, 0], P1, Q1, T], lx = Math.min(...pts.map(p => p[0])), hx = Math.max(...pts.map(p => p[0])), ly = Math.min(...pts.map(p => p[1])), hy = Math.max(...pts.map(p => p[1]));
      const ps = Math.min((B.w - 90) / Math.max(1, hx - lx), (B.h - 104) / Math.max(1, hy - ly)), qx = B.x + B.w / 2 - (lx + hx) / 2 * ps, qy = B.y + 6 + B.h / 2 + (ly + hy) / 2 * ps, Z = p => [qx + p[0] * ps, qy - p[1] * ps];
      const seg = (a, b, c, lab, o) => { const s = Z(a), e = Z(b); K.vec(g, s[0], s[1], e[0] - s[0], e[1] - s[1], c, null, o); const L = Math.hypot(e[0] - s[0], e[1] - s[1]); if (L > 16 && lab) { const k = o?.flip ? -14 : 14; K.text(ctx, lab, (s[0] + e[0]) / 2 - (e[1] - s[1]) / L * k, (s[1] + e[1]) / 2 + (e[0] - s[0]) / L * k, c, { bold: true, align: 'center', halo: true, size: 12 }); } };
      const side = T[0] * (before ? P1 : Q1)[1] - T[1] * (before ? P1 : Q1)[0];
      seg([0, 0], T, C.cm, cm ? '' : 'Σp', { scale: 1.3, flip: side <= 1e-9 });
      ctx.save(); ctx.globalAlpha = before ? 1 : .35; seg([0, 0], P1, C.a, before ? 'm₁u₁' : '', { dash: true }); seg(P1, T, C.b, before ? 'm₂u₂' : '', { dash: true }); ctx.restore();
      if (!before) { seg([0, 0], Q1, C.a, 'm₁v₁'); seg(Q1, T, C.b, 'm₂v₂'); }
      const O = Z([0, 0]); K.disc(ctx, O[0], O[1], 3, C.ink, { flat: true });
      K.text(ctx, cm ? '質心觀察者：總動量為零，兩動量等長反向' : '虛線：碰撞前　實線：碰撞後　黑：總動量', B.x + B.w / 2, B.y + B.h - 14, C.muted, { size: 12, align: 'center' });

      // 動能長條
      const k = (m, v) => .5 * m * (v[0] ** 2 + v[1] ** 2), a1 = k(P.m1, before ? U1 : V1), a2 = k(P.m2, before ? U2 : V2), k0 = k(P.m1, U1) + k(P.m2, U2);
      K.bars(ctx, D, `動能（${before ? '碰撞前' : '碰撞後'}）`, [['球 1', a1, C.a], ['球 2', a2, C.b], ['總和', a1 + a2, C.E], ['熱、形變', Math.max(0, k0 - a1 - a2), '#94a3b8']], k0, ' J');
    }
  });
})();
