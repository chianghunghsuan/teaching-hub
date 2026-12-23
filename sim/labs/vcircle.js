// 鉛直圓周運動：θ 由最低點量起。
// 能量守恆 v² = v₀² − 2gR(1−cosθ)；徑向 F = m v²/R + m g cosθ（F > 0 指向圓心）。
// 繩子與內側軌道只能給 F ≥ 0：F 降到 0 就脫離圓周，改走斜拋，直到再次碰到圓（繩子又拉直／撞上軌道）為止。
// 輕桿可拉可推（F 可為負），只要最高點 v ≥ 0 就能轉一圈。
(() => {
  const K = window.SIM_KIT, { C, num, TAU } = K, G = 9.8, DEG = 180 / Math.PI;
  const NAME = { rope: '繩子拉力 T', track: '軌道正向力 N', rod: '桿的作用力 F' }, SHORT = { rope: 'T', track: 'N', rod: 'F' };
  const force = (P, v2, th) => P.m * v2 / P.R + P.m * G * Math.cos(th);
  const v2At = (P, th) => P.v0 ** 2 - 2 * G * P.R * (1 - Math.cos(th));
  // 脫離圓周的角度（沒有脫離就回傳 null）：v² = −gR cosθ → cosθ = (2gR − v₀²)/(3gR)
  const leave = P => { const v2 = P.v0 ** 2, gR = G * P.R; return P.type === 'rod' || v2 <= 2 * gR || v2 >= 5 * gR - 1e-9 ? null : Math.acos((2 * gR - v2) / (3 * gR)); };

  K.define('vcircle', {
    title: '鉛直圓周運動：最高點會不會掉下來', speed: .6, height: 540, phoneHeight: 900,
    copy: '球在鉛直面上轉圈，越高越慢。指向圓心的合力提供向心力：<span data-latex="F-mg\\cos\\theta=\\dfrac{mv^2}{R}"></span>（θ 從最低點量起）。繩子和軌道只能拉或推向圓心，<b>剛好通過最高點</b>時只剩重力當向心力。',
    legend: [[C.v, '速度 v'], [C.W, '重力 mg'], [C.T, '拉力或正向力'], [C.f, '脫離後的拋體軌跡']],
    controls: [
      { id: 'type', label: '怎麼拉住球', options: [['rope', '細繩（只能拉）'], ['track', '圓形軌道內側（只能推向圓心）'], ['rod', '輕桿（可拉可推）']] },
      { id: 'v0', label: '最低點速率 v₀', min: .5, max: 14, step: .05, value: 7, fmt: (v, P) => `${v.toFixed(2)} m/s（${(v / Math.sqrt(G * P.R)).toFixed(2)}√gR）` },
      { id: 'R', label: '半徑 R', min: .5, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m` },
      { id: 'm', label: '球的質量 m', min: .1, max: 2, step: .1, value: .5, fmt: v => `${v.toFixed(1)} kg` }
    ],
    presets: [
      ['剛好過最高點 √5gR', { type: 'rope', v0: 7, R: 1, m: .5 }],
      ['速度不夠：中途鬆掉', { type: 'rope', v0: 6, R: 1, m: .5 }],
      ['太慢：像鞦韆來回', { type: 'rope', v0: 4, R: 1, m: .5 }],
      ['轉很快', { type: 'rope', v0: 9.5, R: 1, m: .5 }],
      ['軌道內側：掉下來', { type: 'track', v0: 6.3, R: 1, m: .5 }],
      ['輕桿：4gR 就夠', { type: 'rod', v0: 6.4, R: 1, m: .5 }]
    ],
    checks: [['vec', '顯示力與速度', true], ['trail', '顯示等時頻閃點', true]],
    note: `<p><strong>講法：</strong>先按「剛好過最高點」，指出最高點的拉力降到 0，這時 <span data-latex="mg=\\dfrac{mv^2}{R}"></span>，所以 <span data-latex="v_{top}=\\sqrt{gR}"></span>；再用能量守恆回推最低點要 <span data-latex="v_0=\\sqrt{5gR}"></span>。接著按「速度不夠」，看繩子在<b>還沒到最高點</b>就鬆了，球改走拋物線，而不是垂直掉下。</p>
<p><strong>三個界線：</strong><span data-latex="v_0\\le\\sqrt{2gR}"></span> 時來回擺；介於 <span data-latex="\\sqrt{2gR}"></span> 與 <span data-latex="\\sqrt{5gR}"></span> 之間會脫離；更快則能轉完整圈。換成輕桿只需要 <span data-latex="\\sqrt{4gR}"></span>，因為桿子可以往外推。</p>
<p><strong>強調：</strong>能轉完整圈時，最低點與最高點的拉力差固定是 <span data-latex="6mg"></span>，和速率無關。</p>
<p><strong>簡化：</strong>不計空氣阻力與摩擦，球當作質點。脫離後，球再次碰到圓周就重新開始。</p>`,
    start: P => ({ th: 0, om: P.v0 / P.R, free: null, trail: [[0, -P.R]], next: .06, end: null }),
    loop: S => S.end ? S.end + 1 : Infinity,
    step(S, P, dt, now) {
      const n = 24, q = dt / n;
      for (let i = 0; i < n && !S.end; i++) {
        if (S.free) {
          S.free.vy -= G * q; S.free.x += S.free.vx * q; S.free.y += (S.free.vy + G * q / 2) * q; S.free.t += q;
          if (S.free.t > .03 && Math.hypot(S.free.x, S.free.y) >= P.R) S.end = now;
        } else {
          // 跳蛙法，並用能量守恆校正速率，長時間播放也不會漂移
          S.om -= G / P.R * Math.sin(S.th) * q / 2; S.th += S.om * q; S.om -= G / P.R * Math.sin(S.th) * q / 2;
          const v2 = v2At(P, S.th); if (v2 > .02) S.om = Math.sign(S.om) * Math.sqrt(v2) / P.R;
          if (P.type !== 'rod' && v2 > 0 && leave(P) !== null && force(P, v2, S.th) <= 0) { const v = S.om * P.R; S.free = { x: P.R * Math.sin(S.th), y: -P.R * Math.cos(S.th), vx: v * Math.cos(S.th), vy: v * Math.sin(S.th), t: 0, path: [], th: S.th }; }
        }
      }
      const p = S.free ? [S.free.x, S.free.y] : [P.R * Math.sin(S.th), -P.R * Math.cos(S.th)];
      if (S.free) S.free.path.push(p);
      if (now > S.next) { S.next = now + .06; S.trail.push(p); if (S.trail.length > 26) S.trail.shift(); }
    },
    badges(S, P, now, math) {
      const gR = G * P.R, v2 = P.v0 ** 2, lv = leave(P), need = P.type === 'rod' ? 4 : 5, full = v2 >= need * gR - 1e-9, top = v2 - 4 * gR;
      const vNow = S.free ? Math.hypot(S.free.vx, S.free.vy) : Math.abs(S.om * P.R), F = S.free ? 0 : force(P, vNow ** 2, S.th), h = S.free ? P.R + S.free.y : P.R * (1 - Math.cos(S.th));
      const back = Math.acos(Math.max(-1, 1 - v2 / (2 * gR))) * DEG;
      return [
        [full ? '能轉完整一圈' : lv !== null ? `在 θ = ${num(lv * DEG, 1)}° 脫離圓周` : `來回擺動，最大 ${num(back, 1)}°`, `${math(`v_0\\ge\\sqrt{${need}gR}`)} = ${num(Math.sqrt(need * gR))} m/s 才能轉一圈`, lv !== null],
        [`v = ${num(vNow)} m/s`, `高度 ${num(h)} m；最低點 ${num(P.v0)} m/s`],
        [`${SHORT[P.type]} = ${num(F, 1)} N`, S.free ? '已離開圓周，只受重力' : F < 0 ? '負值：桿子往外推' : `重力 mg = ${num(P.m * G, 1)} N`],
        full ? [`最高點 ${SHORT[P.type]} = ${num(P.m * top / P.R - P.m * G, 1)} N`, `最高點 v = ${num(Math.sqrt(Math.max(0, top)))} m/s；底部 ${num(force(P, v2, 0), 1)} N，相差 6mg`] : [`最低點 ${SHORT[P.type]} = ${num(force(P, v2, 0), 1)} N`, math('F=mg+\\dfrac{mv_0^2}{R}')]
      ];
    },
    draw(g, S, P) {
      const { ctx, w, h, compact } = g, pad = 10;
      const A = compact ? { x: pad, y: pad, w: w - 20, h: 390 } : { x: pad, y: pad, w: Math.round(w * .5), h: h - 20 };
      const B = compact ? { x: pad, y: 410, w: w - 20, h: 260 } : { x: A.x + A.w + pad, y: pad, w: w - A.w - 30, h: Math.round((h - 30) * .58) };
      const D = compact ? { x: pad, y: 680, w: w - 20, h: h - 690 } : { x: B.x, y: B.y + B.h + pad, w: B.w, h: h - 30 - B.h };
      K.panel(ctx, A, '側視圖', C.soft);
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2 + 8, rad = Math.min(A.w / 2 - 62, A.h / 2 - 66), sc = rad / P.R, r = 9 + P.m * 4, X = p => [cx + p[0] * sc, cy - p[1] * sc];
      const pos = S.free ? [S.free.x, S.free.y] : [P.R * Math.sin(S.th), -P.R * Math.cos(S.th)], p = X(pos), bot = X([0, -P.R]);
      ctx.save(); ctx.beginPath(); ctx.rect(A.x + 1, A.y + 26, A.w - 2, A.h - 27); ctx.clip();
      if (P.type === 'track') { ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(cx, cy, rad + r + 5, 0, TAU); ctx.stroke(); }
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      K.line(ctx, [[cx, cy], bot], '#cbd5e1', 1, [3, 4]);
      if (P.trail) S.trail.forEach((q, i) => { const z = X(q); K.disc(ctx, z[0], z[1], r, C.b, { alpha: .05 + .14 * i / S.trail.length, flat: true }); });
      const lv = leave(P); if (lv !== null) { const z = X([P.R * Math.sin(lv), -P.R * Math.cos(lv)]); ctx.strokeStyle = C.f; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(z[0], z[1], r + 5, 0, TAU); ctx.stroke(); ctx.font = `700 13px ${K.FONT}`; K.text(ctx, '在這裡脫離', K.fitX(ctx, '在這裡脫離', z[0] + 18, 'left', A.x + 8, A.x + A.w - 8), z[1] - 20, C.f, { bold: true, halo: true }); }
      if (S.free) K.line(ctx, S.free.path.map(X), C.f, 2.4);
      if (P.type === 'rope') {
        const d = Math.hypot(...pos) / P.R; if (!S.free || d > .995) K.line(ctx, [[cx, cy], p], '#475569', 2);
        else { const sag = Math.sqrt(1 - d * d) * rad * .55; ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo((cx + p[0]) / 2, (cy + p[1]) / 2 + sag, p[0], p[1]); ctx.stroke(); }
      } else if (P.type === 'rod') K.line(ctx, [[cx, cy], p], '#475569', 6);
      K.disc(ctx, cx, cy, 4, C.rail, { flat: true }); K.disc(ctx, p[0], p[1], r, C.b);
      const v = S.free ? [S.free.vx, S.free.vy] : [S.om * P.R * Math.cos(S.th), S.om * P.R * Math.sin(S.th)], F = S.free ? 0 : force(P, v[0] ** 2 + v[1] ** 2, S.th);
      if (P.vec) {
        const fs = Math.min(.34 * rad / (P.m * G), .8 * rad / Math.max(P.m * G, force(P, P.v0 ** 2, 0))), vs = Math.min(.42 * rad, 74) / P.v0;
        K.vec(g, p[0], p[1], 0, Math.max(14, P.m * G * fs), C.W, 'mg'); K.vec(g, p[0], p[1], v[0] * vs, -v[1] * vs, C.v, 'v');
        if (!S.free) K.vec(g, p[0], p[1], -Math.sin(S.th) * F * fs, -Math.cos(S.th) * F * fs, C.T, SHORT[P.type]);
      }
      const an = ((S.th % TAU) + TAU) % TAU;
      if (!S.free && an > .15) { ctx.strokeStyle = C.axis; ctx.lineWidth = 1.2; ctx.beginPath(); const sw = S.th < 0 && S.th > -Math.PI; const ar = sw ? S.th : an; ctx.arc(cx, cy, 26, Math.PI / 2, Math.PI / 2 - ar, !sw); ctx.stroke(); K.text(ctx, 'θ', cx + 38 * Math.sin(ar / 2), cy + 38 * Math.cos(ar / 2), C.axis, { bold: true, align: 'center', halo: true }); }
      ctx.restore();
      g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, S.end ? (P.type === 'rope' ? '繩子再次拉直' : '撞上軌道') : S.free ? (P.type === 'rope' ? '繩子鬆了：只受重力，走拋物線' : '離開軌道：只受重力，走拋物線') : F < 0 ? '桿子往外推' : '沿圓周運動');

      const y0 = P.v0 ** 2, gR = G * P.R, maxTh = lv !== null ? lv : y0 >= (P.type === 'rod' ? 4 : 5) * gR ? TAU : Math.acos(Math.max(-1, 1 - y0 / (2 * gR))), fb = force(P, y0, 0), full = maxTh === TAU, x0 = full || lv !== null ? 0 : -180, x1 = full || lv !== null ? 360 : 180;
      const ft = full ? force(P, v2At(P, Math.PI), Math.PI) : 0;
      const q = K.plot(ctx, B, { title: `${NAME[P.type]}（N）對角度 θ`, x: [x0, x1], y: [Math.min(0, ft) * 1.25 - (ft < 0 ? 1 : 0), fb * 1.12], xt: 'θ（°）', xstep: 90, color: C.T });
      const f = a => force(P, v2At(P, a / DEG), a / DEG), lo = full || lv !== null ? 0 : -maxTh * DEG; q.fn(f, C.T, 2.6, null, lo, maxTh * DEG);
      q.v(full || lv !== null ? 180 : 0, C.axis, [4, 4], full || lv !== null ? '最高點' : '最低點');
      if (lv !== null) q.dot(lv * DEG, 0, C.f, 6);
      if (!S.free) { let a = S.th * DEG; if (full) a = an * DEG; q.dot(a, f(a), C.T, 7); }
      const KE = .5 * P.m * (v[0] ** 2 + v[1] ** 2), E = .5 * P.m * y0; K.bars(ctx, D, '能量（J）', [['動能', KE, C.v], ['位能', P.m * G * (P.R + pos[1]), C.gold], ['總和', E, C.cm]], E);
    }
  });
})();
