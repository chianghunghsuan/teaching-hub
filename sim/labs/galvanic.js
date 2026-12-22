// 化學電池：兩種金屬各自插在自己的離子溶液，中間用鹽橋相連。標準還原電位（V，25 °C）與能斯特方程式。
// 電動勢 E = (E°右 − E°左) + (0.0592/n右) log[右] − (0.0592/n左) log[左]；電子由電位低的一邊流向高的一邊。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K;
  const M = { Mg: ['鎂', -2.37, 2, '#a3a9b3', null], Zn: ['鋅', -.76, 2, '#7f8ea3', null], Fe: ['鐵', -.44, 2, '#6b7280', '#c9dcc0'], Pb: ['鉛', -.13, 2, '#55606f', null], Cu: ['銅', .34, 2, '#c0702b', '#9cc9ec'], Ag: ['銀', .8, 1, '#b8c0ca', null] };
  const ion = k => `${k}^${M[k][2] > 1 ? M[k][2] : ''}+`, half = (k, red) => { const n = M[k][2], e = `${n > 1 ? n : ''}e^-`; return red ? `${ion(k)} + ${e} → ${k}` : `${k} → ${ion(k)} + ${e}`; };
  const pot = (k, lc) => M[k][1] + .0592 / M[k][2] * lc, emf = P => pot(P.R, P.lr) - pot(P.L, P.ll), fc = v => { const c = 10 ** v; return `${c >= .1 ? num(c, 2) : num(c, 3)} M`; };

  K.define('galvanic', {
    title: '化學電池：電子怎麼被推動', speed: 1, height: 560, phoneHeight: 1000,
    copy: '活性大的金屬比較容易<b>失去電子</b>變成離子溶進水裡（氧化），電子沿著導線跑到另一片金屬，被溶液中的金屬離子接收（還原）。把這兩件事分開在兩邊發生，電子就得經過導線，產生電流。',
    legend: [[C.gold, '電子（在導線中）'], [C.W, '正離子移向正極側'], [C.a, '負離子移向負極側']],
    controls: [
      { id: 'L', label: '左邊的金屬', options: Object.entries(M).map(([k, v]) => [k, `${v[0]} ${k}`]) },
      { id: 'R', label: '右邊的金屬', options: Object.entries(M).map(([k, v]) => [k, `${v[0]} ${k}`]) },
      { id: 'll', label: '左邊離子濃度', min: -3, max: .3, step: .1, value: 0, fmt: fc },
      { id: 'lr', label: '右邊離子濃度', min: -3, max: .3, step: .1, value: 0, fmt: fc },
      { id: 'load', label: '線路', options: [['bulb', '接燈泡（有電流）'], ['open', '拿掉鹽橋（斷路）']] }
    ],
    presets: [['鋅銅電池', { L: 'Zn', R: 'Cu', ll: 0, lr: 0, load: 'bulb' }], ['鎂銀：電壓大', { L: 'Mg', R: 'Ag', ll: 0, lr: 0, load: 'bulb' }], ['左右對調', { L: 'Cu', R: 'Zn', ll: 0, lr: 0, load: 'bulb' }], ['用到快沒電', { L: 'Zn', R: 'Cu', ll: .3, lr: -3, load: 'bulb' }], ['同種金屬：濃度差', { L: 'Cu', R: 'Cu', ll: -3, lr: 0, load: 'bulb' }], ['拿掉鹽橋', { L: 'Zn', R: 'Cu', ll: 0, lr: 0, load: 'open' }]],
    checks: [['zoom', '標出電極上的反應', true]],
    note: `<p><strong>講法：</strong>先讓學生看左邊的鋅片：鋅原子留下 2 個電子、變成 Zn<sup>2+</sup> 走進溶液，鋅片越來越薄。電子沿導線到銅片，溶液中的 Cu<sup>2+</sup> 拿到電子變成銅，銅片越來越厚，藍色變淡。</p>
<p><strong>鹽橋的用途：</strong>按「拿掉鹽橋」，電流馬上停止。沒有鹽橋時，左邊正離子越積越多、右邊負離子過剩，電子就推不動了。鹽橋讓離子移動，維持兩邊電中性。</p>
<p><strong>負極與正極：</strong>放出電子的一端是負極（氧化，陽極），接收電子的一端是正極（還原，陰極）。</p>
<p><strong>電壓從哪來：</strong>兩種金屬的還原電位差越大，電壓越高。鋅銅電池是 0.34 −（−0.76）= 1.10 V。濃度改變只會讓電壓小幅變化，要相差 10 倍才變化約 0.03 V（二價離子）。</p>
<p><strong>簡化：</strong>電極的厚度變化放大了很多；沒有考慮電池內電阻。鎂在水中還會直接和水反應，這裡忽略。</p>`,
    start: () => ({ q: 0 }), step(S, P, dt) { const E = Math.abs(emf(P)); if (P.load === 'bulb' && E > .004) S.q += dt * Math.min(1.5, .45 + E * .5); },
    loop: S => S.q > 26 ? 0 : Infinity,
    badges(S, P) {
      const E = emf(P), z = Math.abs(E) < .004, [a, c] = E >= 0 ? [P.L, P.R] : [P.R, P.L], on = P.load === 'bulb' && !z;
      return [[z ? '電壓 0 V' : `電動勢 ${num(Math.abs(E), 2)} V`, z ? '兩邊完全相同，沒有推力' : P.L === P.R ? '只靠濃度差產生的電壓' : `標準狀態下 ${num(Math.abs(M[P.R][1] - M[P.L][1]), 2)} V`], [z ? '沒有負極' : `負極：${M[a][0]}（${E >= 0 ? '左' : '右'}）`, z ? '' : '放出電子，金屬變薄'], [z ? '沒有正極' : `正極：${M[c][0]}（${E >= 0 ? '右' : '左'}）`, z ? '' : '接收電子，金屬變厚'], [on ? '電流流動中' : P.load === 'open' ? '沒有電流' : '沒有電流', on ? '電子走導線，離子走鹽橋' : P.load === 'open' ? '沒有鹽橋，迴路不完整' : '電壓為零', !on]];
    },
    draw(g, S, P) {
      const { ctx, now, compact } = g, [A, B, D] = H.areas(g, 430, 290, .6, .56), E = emf(P), z = Math.abs(E) < .004, dir = E >= 0 ? 1 : -1, on = P.load === 'bulb' && !z, q = S.q; K.panel(ctx, A, `${M[P.L][0]}${M[P.R][0]}電池`, C.soft); K.stage(ctx, A);
      const u = Math.min(A.w / 100, A.h / 72), cx = A.x + A.w / 2, by = A.y + A.h - 36, bw = 38 * u, bh = 33 * u, lx = cx - 45 * u, rx = cx + 7 * u, wy = by - bh + 6 * u, ty = A.y + 52, el = lx + 11 * u, er = rx + bw - 11 * u;
      const beaker = (x, k, lc) => { const col = M[k][4], a = col ? .35 + .5 * Math.max(0, Math.min(1, (lc + 3) / 3.3)) : 1; ctx.save(); ctx.fillStyle = '#e4f0f8'; ctx.fillRect(x, wy, bw, by - wy); if (col) { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(x, wy, bw, by - wy); } ctx.restore(); K.line(ctx, [[x, by - bh], [x, by], [x + bw, by], [x + bw, by - bh]], '#64748b', 2.6); }; beaker(lx, P.L, P.ll); beaker(rx, P.R, P.lr);
      // 鹽橋
      if (P.load === 'bulb') { const b = 3.2 * u, sy = by - bh - 5 * u, x0 = lx + bw - 7 * u, x1 = rx + 7 * u, yb = wy + 9 * u; ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = b * 2 + 3; ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x0, yb); ctx.lineTo(x0, sy); ctx.lineTo(x1, sy); ctx.lineTo(x1, yb); ctx.stroke(); ctx.strokeStyle = '#fdf6e3'; ctx.lineWidth = b * 2; ctx.stroke(); ctx.restore(); K.text(ctx, '鹽橋', cx, sy - b - 11, C.axis, { size: 13, bold: true, align: 'center', halo: C.soft });
        const len = (yb - sy) * 2 + (x1 - x0), at = s => s < yb - sy ? [x0, yb - s] : s < yb - sy + x1 - x0 ? [x0 + s - (yb - sy), sy] : [x1, sy + s - (yb - sy) - (x1 - x0)]; for (let i = 0; i < 6; i++) { const s = ((i / 6 + (on ? q * .035 : 0)) % 1), [px, py] = at((dir > 0 ? s : 1 - s) * len), [nx, ny] = at((dir > 0 ? 1 - s : s) * len); H.ion(ctx, px, py - b * .35, b * .62, '', C.W); H.ion(ctx, nx, ny + b * .4, b * .62, '', C.a); } H.fml(ctx, 'K^+', x1 + b + 5, sy - 2, C.W, { size: 12, halo: true }); H.fml(ctx, 'NO3^-', x0 - b - 5, sy - 2, C.a, { size: 12, align: 'right', halo: true }); }
      // 導線與燈泡
      const wire = [[el, by - bh - 6 * u], [el, ty], [er, ty], [er, by - bh - 6 * u]]; K.line(ctx, wire, '#475569', 3); const lit = on ? Math.min(1, .25 + Math.abs(E) / 2.2) : 0; ctx.save(); if (lit) { const r = 20 + 28 * lit, f = ctx.createRadialGradient(cx, ty, 6, cx, ty, r); f.addColorStop(0, `rgba(250,204,21,${.3 + lit * .6})`); f.addColorStop(1, 'rgba(250,204,21,0)'); ctx.fillStyle = f; ctx.beginPath(); ctx.arc(cx, ty, r, 0, K.TAU); ctx.fill(); } ctx.fillStyle = K.mix('#e2e8f0', '#fde047', lit); ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, ty, 15, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); K.line(ctx, [[cx - 9, ty + 5], [cx - 4, ty - 5], [cx, ty + 4], [cx + 4, ty - 5], [cx + 9, ty + 5]], '#92400e', 1.5);
      const L1 = by - bh - 6 * u - ty, LL = L1 * 2 + er - el, wp = s => s < L1 ? [el, ty + L1 - s] : s < L1 + er - el ? [el + s - L1, ty] : [er, ty + s - L1 - (er - el)]; for (let i = 0; i < 14; i++) { const s = (i / 14 + (on ? q * .06 : 0)) % 1, [x, y] = wp((dir > 0 ? s : 1 - s) * LL); if (Math.hypot(x - cx, y - ty) > 17) H.ball(ctx, x, y, 4.2, C.gold); } if (on) { const x = cx + (dir > 0 ? 34 : -34) - dir * 0; g.api.drawArrow(ctx, x, ty - 15, x + dir * 42, ty - 15, C.gold, 1); K.text(ctx, '電子', x + dir * 21, ty - 28 + (ty - 28 < A.y + 26 ? 42 : 0), '#92660a', { size: 12, bold: true, align: 'center', halo: true }); }
      // 電極：負極變薄、正極變厚
      const plate = (x, k, neg) => { const d = on ? Math.min(1, q / 26) : 0, w = (neg ? 6 - 2.6 * d : 6 + 2.8 * d) * u, y0 = by - bh - 6 * u, h = bh + 1 * u; ctx.save(); const f = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); f.addColorStop(0, K.mix(M[k][3], '#ffffff', .35)); f.addColorStop(1, M[k][3]); ctx.fillStyle = f; ctx.strokeStyle = '#334155'; ctx.fillRect(x - w / 2, y0, w, h); ctx.strokeRect(x - w / 2, y0, w, h); ctx.restore(); K.text(ctx, k, x, y0 + 13, '#fff', { bold: true, align: 'center', size: 14, halo: '#334155' }); if (!z) K.text(ctx, neg ? '負極' : '正極', x + (x < cx ? -1 : 1) * 5 * u, y0 - 4, neg ? C.a : C.W, { bold: true, align: x < cx ? 'right' : 'left', halo: true }); }; plate(el, P.L, dir > 0); plate(er, P.R, dir < 0);
      // 溶液離子：負極一側離開、正極一側靠近
      const r = Math.max(9, 3.1 * u); [[el, P.L, dir > 0, lx, P.ll], [er, P.R, dir < 0, rx, P.lr]].forEach(([x, k, neg, bx, lc]) => { const n = Math.max(1, Math.round(2 + (lc + 3) * 1.7)), away = x < cx ? 1 : -1; for (let i = 0; i < n; i++) { const s = ((i * .618 + q * (on ? .13 : 0)) % 1), ph = i * 1.9, y = wy + (by - wy) * (.24 + .66 * ((i * .7548776 + .13) % 1)) + Math.sin(now * 1.3 + ph) * 3, t = neg ? s : 1 - s, X0 = x + away * (4.4 * u + t * 20 * u); H.ion(ctx, X0, y, r, ion(k), k === 'Cu' ? '#1d6fd1' : k === 'Ag' ? '#7a8796' : K.mix(M[k][3], '#1f2933', .2).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, a, b, c) => `#${[a, b, c].map(v => (+v).toString(16).padStart(2, '0')).join('')}`), on ? Math.min(1, Math.min(s, 1 - s) * 8) : 1); } });
      if (P.zoom && on) { const [a, c] = dir > 0 ? [P.L, P.R] : [P.R, P.L], o = { size: compact ? 12 : 14, align: 'center', halo: true }; H.fml(ctx, half(a, false), dir > 0 ? lx + bw / 2 : rx + bw / 2, by + 18, C.a, o); H.fml(ctx, half(c, true), dir > 0 ? rx + bw / 2 : lx + bw / 2, by + 18, C.W, o); }
      // 還原電位階梯
      K.panel(ctx, B, '標準還原電位（V）：越低越容易失去電子'); const y0 = B.y + 44, y1 = B.y + B.h - 20, Y = v => y1 - (v + 2.6) / 3.6 * (y1 - y0), ax = B.x + 58; K.line(ctx, [[ax, y0 - 4], [ax, y1 + 4]], C.axis, 1.6); for (const v of [-2, -1, 0, 1]) { K.line(ctx, [[ax - 5, Y(v)], [ax, Y(v)]], C.axis, 1.4); K.text(ctx, num(v, 0), ax - 9, Y(v), C.axis, { size: 12, align: 'right' }); }
      for (const [k, v] of Object.entries(M)) { const use = k === P.L || k === P.R, x2 = ax + 38; K.line(ctx, [[ax, Y(v[1])], [x2, Y(v[1])]], use ? C.acc : '#a8b3c2', use ? 4 : 2); H.fml(ctx, `${ion(k)} / ${k}   ${num(v[1], 2)}`, x2 + 8, Y(v[1]) + (k === 'Fe' ? 2 : k === 'Zn' ? 3 : k === 'Pb' ? 0 : 0), use ? C.ink : C.muted, { size: use ? 14 : 12, bold: use }); }
      if (P.L !== P.R) { const x = B.x + B.w - 62, a = Y(M[P.L][1]), b = Y(M[P.R][1]); for (const v of [a, b]) K.line(ctx, [[B.x + B.w * .55, v], [x + 8, v]], '#cbd5e1', 1.2, [4, 4]); if (Math.abs(a - b) > 14) { g.api.drawArrow(ctx, x, Math.max(a, b), x, Math.min(a, b), C.E, 1.1); K.text(ctx, `${num(Math.abs(M[P.L][1] - M[P.R][1]), 2)} V`, x + 6, (a + b) / 2, C.E, { bold: true, halo: true }); } }
      K.panel(ctx, D, '全反應'); const [a, c] = dir > 0 ? [P.L, P.R] : [P.R, P.L], na = M[a][2], nc = M[c][2], l = na * nc / (na === nc ? na : 1), ka = l / na, kc = l / nc, m = (n, s) => `${n > 1 ? n : ''}${s}`, zx = D.x + D.w / 2, h = (D.h - 40) / 4; [[`氧化（負極）`, half(a, false), C.a], [`還原（正極）`, half(c, true), C.W]].forEach(([t, s, col], i) => { K.text(ctx, t, D.x + 14, D.y + 36 + h * (i + .4), col, { size: 13, bold: true }); H.fml(ctx, s, D.x + D.w * .36, D.y + 36 + h * (i + .4), C.ink, { size: 15 }); });
      K.line(ctx, [[D.x + 14, D.y + 36 + h * 2], [D.x + D.w - 14, D.y + 36 + h * 2]], '#cbd5e1', 1.2); H.fml(ctx, P.L === P.R ? '濃度高的一邊析出，濃度低的一邊溶解' : `${m(ka, a)} + ${m(kc, ion(c))} → ${m(ka, ion(a))} + ${m(kc, c)}`, zx, D.y + 36 + h * 2.55, C.ink, { size: 16, align: 'center' }); K.text(ctx, z ? '沒有電壓' : `電動勢 = ${num(pot(c, dir > 0 ? P.lr : P.ll), 2)} − (${num(pot(a, dir > 0 ? P.ll : P.lr), 2)}) = ${num(Math.abs(E), 2)} V`, zx, D.y + 36 + h * 3.4, C.E, { size: 14, bold: true, align: 'center' });
    }
  });
})();
