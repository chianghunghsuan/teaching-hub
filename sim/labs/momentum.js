// 動量守恆綜合題：六種情境，全部標出質心，並以同一套圖表比較。
// 人船：無外力，質心不動 → 船位移 = −m L/(m+M)。
// 彈簧碰撞：相對運動是簡諧，ω = √(k/μ)，半週期後分開；最大壓縮時兩車同速（= 質心速度）。
// 衝擊擺：V = mv/(m+M)，h = V²/2g；上擺過程以 θ'' = −(g/L) sinθ 積分。
// 弧形槽車：水平動量守恆＋能量守恆；φ 為小球在四分之一圓弧上轉過的角度，
//   φ'² = 2g sinφ / [R(1 − m/(m+M)·sin²φ)]，滑到底 v = √(2gRM/(m+M))、V = −mv/M。
// 空中爆炸：內力不影響質心，質心仍走原來的拋物線；火箭：v = u ln(m₀/m)（無重力）。
(() => {
  const K = window.SIM_KIT, { C, num } = K, G = 9.8;
  const show = (...m) => P => m.includes(P.mode);
  const TITLE = { boat: '人在船上走', spring: '彈簧碰撞', pend: '衝擊擺', arc: '弧形槽車', bomb: '空中爆炸', rocket: '火箭' };

  function start(P) {
    const S = { h: [] };
    if (P.mode === 'boat') { S.T = P.L / P.walk; }
    if (P.mode === 'spring') { const mu = P.m * P.M / (P.m + P.M); S.w = Math.sqrt(P.k / mu); S.vc = P.m * P.v / (P.m + P.M); S.xm = P.v / S.w; S.t0 = 1.6 / P.v; S.t1 = S.t0 + Math.PI / S.w; }
    if (P.mode === 'pend') { S.m = P.mb / 1000; S.V = S.m * P.vb / (S.m + P.M); S.th = 0; S.om = 0; S.max = 0; S.hh = S.V ** 2 / (2 * G); S.over = S.hh > P.Lr; }
    if (P.mode === 'arc') { S.phi = .03; S.x = 0; S.X = 0; S.v = 0; S.V = 0; S.rel = 0; S.out = false; S.q = P.m / (P.m + P.M); }
    if (P.mode === 'bomb') { S.vx = P.v0 * Math.cos(P.th * Math.PI / 180); S.vy = P.v0 * Math.sin(P.th * Math.PI / 180); S.ta = S.vy / G; S.H = S.vy ** 2 / (2 * G); S.xa = S.vx * S.ta; const p = Math.sqrt(2 * P.m * P.M / (P.m + P.M) * P.Q); S.d1 = -p / P.m; S.d2 = p / P.M; S.a = P.al * Math.PI / 180; S.land = []; }
    if (P.mode === 'rocket') { S.m0 = P.dry + P.fuel; S.tb = P.fuel / P.rate; S.x = 0; }
    return S;
  }
  // 彈簧碰撞：回傳兩車位置、速度、壓縮量（車 1 前緣與彈簧左端接觸時 t = t0；彈簧接在車 2 上）
  function springAt(S, P, t) {
    const M = P.m + P.M, u = P.v; if (t < S.t0) return { x1: u * (t - S.t0), x2: 0, v1: u, v2: 0, c: 0 };
    const q = Math.min(t, S.t1) - S.t0, s = Math.sin(S.w * q), c = Math.cos(S.w * q), xc = S.vc * q, cc = S.xm * s, rv = u * c;
    let x1 = xc * 1 + (P.M / M) * cc, x2 = xc - (P.m / M) * cc, v1 = S.vc + P.M / M * rv, v2 = S.vc - P.m / M * rv; const e = Math.max(0, t - S.t1);
    return { x1: x1 + v1 * e, x2: x2 + v2 * e, v1, v2, c: e ? 0 : cc };
  }
  function bombAt(S, P, t, i) {
    const base = q => [S.vx * q, S.vy * q - G * q * q / 2]; if (t <= S.ta || !i) return base(t);
    const d = i === 1 ? S.d1 : S.d2, vx = S.vx + d * Math.cos(S.a), vy = d * Math.sin(S.a); let q = t - S.ta; const tl = (vy + Math.sqrt(vy * vy + 2 * G * S.H)) / G, done = q >= tl; q = Math.min(q, tl);
    return [S.xa + vx * q, Math.max(0, S.H + vy * q - G * q * q / 2), done, tl + S.ta];
  }

  K.define('momentum', {
    title: '動量守恆綜合題：質心怎麼走', speed: 1, height: 540, phoneHeight: 860,
    copy: '系統在某個方向上<b>不受外力</b>，那個方向的總動量就守恆，質心速度不變：<span data-latex="\\vec v_{cm}=\\dfrac{m_1\\vec v_1+m_2\\vec v_2}{m_1+m_2}"></span>。六個經典題型都用同一個想法：先找出守恆的方向，再看質心。',
    legend: [[C.a, '物體 1（m）'], [C.b, '物體 2（M）'], [C.cm, '質心'], [C.v, '速度'], [C.E, '能量']],
    controls: [
      { id: 'mode', label: '情境', options: Object.entries(TITLE) },
      { id: 'm', label: '質量 m', min: .5, max: 80, step: .5, value: 60, fmt: v => `${v} kg` },
      { id: 'M', label: '質量 M', min: .5, max: 200, step: .5, value: 120, fmt: v => `${v} kg`, show: P => P.mode !== 'rocket' },
      { id: 'L', label: '船長 L', min: 2, max: 8, step: .5, value: 5, fmt: v => `${v.toFixed(1)} m`, show: show('boat') },
      { id: 'walk', label: '人相對船的速率', min: .5, max: 3, step: .1, value: 1.5, fmt: v => `${v.toFixed(1)} m/s`, show: show('boat') },
      { id: 'v', label: '車 1 初速 v', min: .5, max: 4, step: .1, value: 2, fmt: v => `${v.toFixed(1)} m/s`, show: show('spring') },
      { id: 'k', label: '彈力常數 k', min: 2, max: 60, step: 1, value: 10, fmt: v => `${v} N/m`, show: show('spring') },
      { id: 'mb', label: '子彈質量 m', min: 2, max: 50, step: 1, value: 10, fmt: v => `${v} g`, show: show('pend') },
      { id: 'vb', label: '子彈速率 v', min: 50, max: 600, step: 10, value: 300, fmt: v => `${v} m/s`, show: show('pend') },
      { id: 'Lr', label: '繩長 L', min: .5, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m`, show: show('pend') },
      { id: 'R', label: '圓弧半徑 R', min: .5, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m`, show: show('arc') },
      { id: 'v0', label: '發射速率 v₀', min: 10, max: 30, step: 1, value: 20, fmt: v => `${v} m/s`, show: show('bomb') },
      { id: 'th', label: '仰角 θ', min: 30, max: 80, step: 1, value: 60, fmt: v => `${v}°`, show: show('bomb') },
      { id: 'Q', label: '爆炸給的動能 Q', min: 0, max: 400, step: 10, value: 100, fmt: v => `${v} J`, show: show('bomb') },
      { id: 'al', label: '爆開方向', min: 0, max: 90, step: 5, value: 0, fmt: v => v === 0 ? '水平' : v === 90 ? '鉛直' : `${v}°`, show: show('bomb') },
      { id: 'dry', label: '火箭空重', min: 1, max: 10, step: .5, value: 2, fmt: v => `${v} t`, show: show('rocket') },
      { id: 'fuel', label: '燃料質量', min: 1, max: 30, step: .5, value: 8, fmt: v => `${v} t`, show: show('rocket') },
      { id: 'u', label: '噴氣速率 u（相對火箭）', min: 1, max: 5, step: .1, value: 3, fmt: v => `${v.toFixed(1)} km/s`, show: show('rocket') },
      { id: 'rate', label: '燃燒快慢', min: .5, max: 4, step: .1, value: 1.5, fmt: v => `每秒 ${v.toFixed(1)} t`, show: show('rocket') }
    ],
    // m 在子彈與火箭情境用不到
    onSelect(id, v, set) { if (id !== 'mode') return; const d = { boat: [60, 120], spring: [1, 2], pend: [1, 2], arc: [1, 3], bomb: [1, 2], rocket: [1, 1] }[v]; set('m', d[0]); set('M', d[1]); },
    presets: [
      ['人船：船往後退', { mode: 'boat', m: 60, M: 120, L: 5, walk: 1.5 }],
      ['彈簧碰撞：最大壓縮', { mode: 'spring', m: 1, M: 2, v: 2, k: 10 }],
      ['衝擊擺：量子彈速率', { mode: 'pend', M: 2, mb: 10, vb: 300, Lr: 1 }],
      ['弧形槽車：兩邊都動', { mode: 'arc', m: 1, M: 3, R: 1 }],
      ['空中爆炸：質心照走', { mode: 'bomb', m: 1, M: 2, v0: 20, th: 60, Q: 100, al: 0 }],
      ['火箭：邊噴邊加速', { mode: 'rocket', dry: 2, fuel: 8, u: 3, rate: 1.5 }]
    ],
    checks: [['cm', '標出質心', true], ['vec', '顯示速度箭頭', true]],
    note: `<p><strong>講法：</strong>每一題先問：<b>哪個方向沒有外力？</b>人船、彈簧、槽車在水平方向；爆炸的內力遠大於重力，爆炸瞬間各方向都守恆；衝擊擺只在「射入的瞬間」守恆，上擺時繩子有拉力，改用能量守恆。</p>
<p><strong>人船：</strong>原本靜止，質心就永遠不動。船後退 <span data-latex="\\dfrac{m}{m+M}L"></span>，和走多快無關；人停下來，船也同時停。</p>
<p><strong>彈簧：</strong>壓縮量最大時不是有人停下來，而是<b>兩車同速</b>，等於質心速度；分開後的速度和彈性碰撞完全一樣。</p>
<p><strong>衝擊擺：</strong>千萬不能全程用能量守恆，子彈射入時大部分動能變成熱。</p>
<p><strong>簡化：</strong>忽略水與空氣阻力、輪子摩擦；火箭不計重力；爆炸發生在最高點。</p>`,
    start,
    loop: (S, P) => ({ boat: S.T + 2, spring: S.t1 + 2.4, pend: 5, arc: S.done ? S.done + 1.6 : 99, bomb: S.end ? S.end + 1.5 : 99, rocket: S.tb + 2 })[P.mode],
    step(S, P, dt, now) {
      if (P.mode === 'pend' && now > .8) {
        if (!S.hit) { S.hit = true; S.om = S.V / P.Lr; }
        for (let i = 0, n = 20, q = dt / n; i < n; i++) { S.th += S.om * q / 2; S.om -= G / P.Lr * Math.sin(S.th) * q; S.th += S.om * q / 2; }
        S.max = S.om < 0 && !S.over ? Math.acos(1 - S.hh / P.Lr) : Math.max(S.max, S.th); if (S.over && S.th > 1.75) { S.th = 1.75; S.om = 0; }
      }
      if (P.mode === 'arc' && now > .5) {
        for (let i = 0, n = 10, q = dt / n; i < n; i++) if (!S.out) {
          const s = Math.sin(S.phi), dphi = Math.sqrt(2 * G * s / (P.R * (1 - S.q * s * s))), vr = P.R * dphi * s;
          S.V = -S.q * vr; S.v = vr + S.V; S.vy = P.R * dphi * Math.cos(S.phi); S.X += S.V * q; S.phi += dphi * q;
          if (S.phi >= Math.PI / 2) { S.phi = Math.PI / 2; S.out = true; S.done = now; S.v = Math.sqrt(2 * G * P.R * P.M / (P.m + P.M)); S.V = -P.m * S.v / P.M; S.vy = 0; }
        } else { S.X += S.V * q; S.rel += (S.v - S.V) * q; }
        S.h.push([now, S.v, S.V]);
      }
      if (P.mode === 'rocket') { const m = S.m0 - P.rate * Math.min(now, S.tb); S.x += P.u * Math.log(S.m0 / m) * dt; }
    },
    badges(S, P, now, math) {
      const M = P.m + P.M;
      if (P.mode === 'boat') { const d = P.m * P.L / M; return [[`船後退 ${num(d)} m`, `${math('d=\\dfrac{m}{m+M}L')}，和人走多快無關`], [`人對岸前進 ${num(P.L - d)} m`, `相對船走 ${P.L.toFixed(1)} m`], [now < S.T ? `人 +${num(P.walk * P.M / M)}、船 ${num(-P.walk * P.m / M)} m/s` : '人停下，船也停下', '兩者動量大小相等、方向相反'], ['總動量 = 0', '質心位置不變']]; }
      if (P.mode === 'spring') { const q = springAt(S, P, now); return [[`最大壓縮 ${num(S.xm * 100, 1)} cm`, math('x_{max}=v\\sqrt{\\dfrac{mM}{(m+M)k}}')], [`v₁ = ${num(q.v1)}，v₂ = ${num(q.v2)} m/s`, q.c > .97 * S.xm ? '壓縮最大：兩車同速' : now < S.t0 ? '還沒接觸' : now > S.t1 ? '已分開，和彈性碰撞結果相同' : now < (S.t0 + S.t1) / 2 ? '彈簧正被壓縮' : '彈簧把兩車推開'], [`質心速度 ${num(S.vc)} m/s`, '全程不變'], [`彈力位能 ${num(.5 * P.k * q.c ** 2)} J`, `總動能 ${num(.5 * P.m * q.v1 ** 2 + .5 * P.M * q.v2 ** 2)} J`]]; }
      if (P.mode === 'pend') { const E0 = .5 * S.m * P.vb ** 2, E1 = .5 * (S.m + P.M) * S.V ** 2; return [[`射入後 V = ${num(S.V)} m/s`, math('mv=(m+M)V')], [S.over ? '擺過 90°：換重一點的木塊' : `上升 h = ${num(S.hh * 100, 1)} cm`, `${math('h=\\dfrac{V^2}{2g}')}${S.over ? '' : `，擺角 ${num(Math.acos(1 - S.hh / P.Lr) * 180 / Math.PI, 1)}°`}`, S.over], [`變成熱 ${num(E0 - E1, 0)} J`, `射入前 ${num(E0, 0)} J，射入後只剩 ${num(E1, 1)} J（${(E1 / E0 * 100).toFixed(1)}%）`], ['分兩段算', '射入：動量守恆；上擺：能量守恆']]; }
      if (P.mode === 'arc') { const vf = Math.sqrt(2 * G * P.R * P.M / M); return [[`球 ${num(S.v)}、車 ${num(S.V)} m/s`, '水平速度，向右為正'], [`滑到底：球 ${num(vf)} m/s`, `${math('v=\\sqrt{\\dfrac{2gRM}{m+M}}')}；車固定時是 ${num(Math.sqrt(2 * G * P.R))}`], [`車後退 ${num(P.m * P.R / M)} m`, `${math('\\dfrac{m}{m+M}R')}：滑到底的那一刻`], ['水平總動量 = 0', '鉛直方向有外力，不守恆']]; }
      if (P.mode === 'bomb') { const a = bombAt(S, P, 99, 1), b = bombAt(S, P, 99, 2), R = 2 * S.xa; return [[`質心落點 ${num(R, 1)} m`, '和沒有爆炸時一樣'], [`碎片落在 ${num(a[0], 1)}、${num(b[0], 1)} m`, P.al === 0 ? `加權平均 ${num((P.m * a[0] + P.M * b[0]) / M, 1)} m，正是質心落點` : '兩塊不同時落地，落點平均就不是質心落點'], [`最高點 ${num(S.H, 1)} m`, `爆炸前只剩水平速度 ${num(S.vx, 1)} m/s`], [`動能增加 ${P.Q} J`, '來自火藥的化學能；總動量不變']]; }
      const m = S.m0 - P.rate * Math.min(now, S.tb), vf = P.u * Math.log(S.m0 / P.dry); return [[`目前 ${num(P.u * Math.log(S.m0 / m))} km/s`, math('v=u\\ln\\dfrac{m_0}{m}')], [`燒完 ${num(vf)} km/s`, `質量比 ${num(S.m0 / P.dry, 1)}`], [`剩餘質量 ${num(m, 1)} t`, `推力 ${num(P.u * P.rate, 1)} × 10⁶ N（不變）`], [`加速度 ${num(now < S.tb ? P.u * P.rate / m * 1000 : 0, 0)} m/s²`, '質量越來越小，加速度越來越大']];
    },
    draw(g, S, P) {
      const { ctx, w, h, compact, now } = g, pad = 10;
      const A = compact ? { x: pad, y: pad, w: w - 20, h: 330 } : { x: pad, y: pad, w: w - 20, h: Math.round(h * .5) };
      const y2 = A.y + A.h + pad, hh = h - y2 - pad, half = (w - 30) / 2;
      const B = compact ? { x: pad, y: y2, w: w - 20, h: 270 } : { x: pad, y: y2, w: half, h: hh }, D = compact ? { x: pad, y: y2 + 280, w: w - 20, h: hh - 280 } : { x: pad * 2 + half, y: y2, w: half, h: hh };
      K.panel(ctx, A, TITLE[P.mode], C.soft); K.stage(ctx, A);
      const M = P.m + P.M, gy = A.y + A.h - 40;
      const cmMark = (x, y, t = '質心') => { if (!P.cm) return; K.line(ctx, [[x, y], [x, gy + 24]], C.cm, 1.2, [4, 4]); ctx.fillStyle = C.cm; ctx.beginPath(); ctx.moveTo(x, gy + 6); ctx.lineTo(x - 7, gy + 18); ctx.lineTo(x + 7, gy + 18); ctx.fill(); K.text(ctx, t, x, gy + 29, C.cm, { size: 12, bold: true, align: 'center', halo: true }); };
      const cart = (x, y, ww, hh2, c, t) => { K.block(ctx, x - ww / 2, y - hh2 - 7, ww, hh2, c, t); K.disc(ctx, x - ww * .28, y - 6, 6, '#334155'); K.disc(ctx, x + ww * .28, y - 6, 6, '#334155'); };
      const ground = c => { ctx.fillStyle = c || '#e2e8f0'; ctx.fillRect(A.x, gy, A.w, 40); K.line(ctx, [[A.x, gy], [A.x + A.w, gy]], C.rail, 2); };

      if (P.mode === 'boat') {
        const t = Math.min(now, S.T), sc = Math.min((A.w - 60) / (P.L * 2.1), 90), rel = P.walk * t, xb = -P.m / M * rel, cm0 = P.m * 0 / M + P.M / M * P.L / 2, ox = A.x + A.w / 2 - cm0 * sc, X = v => ox + v * sc;
        ctx.fillStyle = '#cfe6fb'; ctx.fillRect(A.x, gy - 8, A.w, 60);
        ctx.strokeStyle = 'rgba(37,99,235,.35)'; ctx.beginPath(); for (let x = A.x; x < A.x + A.w; x += 4) ctx.lineTo(x, gy - 8 + 2 * Math.sin(x / 13 + now * 2)); ctx.stroke();
        const l = X(xb), r = X(xb + P.L), hh2 = Math.min(34, 18 + P.M / 12);
        ctx.save(); ctx.globalAlpha = .25; K.line(ctx, [[X(0), gy - hh2 - 3], [X(P.L), gy - hh2 - 3]], C.b, 3, [6, 5]); ctx.restore();
        ctx.fillStyle = C.b; ctx.beginPath(); ctx.moveTo(l - 14, gy - hh2); ctx.lineTo(r + 14, gy - hh2); ctx.lineTo(r - 6, gy + 6); ctx.lineTo(l + 6, gy + 6); ctx.fill(); K.text(ctx, `船 M = ${P.M} kg`, l + (r - l) * .24, gy - hh2 / 2 + 2, '#fff', { bold: true, align: 'center' });
        const px = X(xb + rel), py = gy - hh2, s = now < S.T ? Math.sin(rel * 5) * 9 : 0;
        K.disc(ctx, px, py - 56, 9, '#fbbf24'); K.line(ctx, [[px, py - 47], [px, py - 20]], C.a, 6); K.line(ctx, [[px, py - 20], [px + s, py]], C.a, 4.5); K.line(ctx, [[px, py - 20], [px - s, py]], C.a, 4.5); K.line(ctx, [[px, py - 42], [px - s, py - 26]], C.a, 3.5); K.line(ctx, [[px, py - 42], [px + s, py - 26]], C.a, 3.5);
        K.text(ctx, `人 ${P.m} kg`, px, py - 76, C.a, { bold: true, align: 'center', halo: true });
        if (P.vec && now < S.T) { K.vec(g, px + 12, py - 36, P.walk * P.M / M * 42, 0, C.v, '人對岸'); K.vec(g, l - 18, gy - hh2 / 2, -P.walk * P.m / M * 42, 0, C.v, '船對岸'); }
        cmMark(X(cm0), py - 20, '質心不動');
        if (rel > .1) { const y = A.y + 46; K.line(ctx, [[X(xb), y], [X(0), y]], C.b, 2); K.text(ctx, `船退 ${num(-xb)} m`, X(xb / 2), y - 11, C.b, { bold: true, align: 'center', size: 12, halo: true }); K.line(ctx, [[X(0), y + 14], [X(xb + rel), y + 14]], C.a, 2); if (X(xb + rel) - X(0) > 60) K.text(ctx, `人進 ${num(xb + rel)} m`, X((xb + rel) / 2), y + 27, C.a, { bold: true, align: 'center', size: 12, halo: true }); }
        const p = K.plot(ctx, B, { title: '位置對時間（m）', x: [0, S.T + 1.5], y: [-P.m / M * P.L - .4, P.L + .4], xt: 't（s）' }), f = q => Math.min(q, S.T) * P.walk;
        p.fn(q => f(q) * P.M / M, 'rgba(37,99,235,.25)', 2); p.fn(q => -P.m / M * f(q) + P.L / 2, 'rgba(124,58,237,.25)', 2); p.hl(cm0, C.cm); const e = Math.min(now, S.T + 1.5); p.fn(q => f(q) * P.M / M, C.a, 2.4, null, 0, e); p.fn(q => -P.m / M * f(q) + P.L / 2, C.b, 2.4, null, 0, e);
        K.keys(ctx, B.x + 130, B.y + 16, [[C.a, '人'], [C.b, '船中心'], [C.cm, '質心', [4, 3]]]);
        const q = K.plot(ctx, D, { title: '船退後的距離對船的質量 M', x: [0, 200], y: [0, P.L * 1.05], xt: 'M（kg）', color: C.b }); q.fn(v => P.m * P.L / (P.m + v), C.b, 2.4); q.dot(P.M, P.m * P.L / M, C.b, 6); K.text(ctx, '船越輕，退得越多', D.x + D.w - 20, D.y + 46, C.muted, { size: 12, align: 'right' });
      } else if (P.mode === 'spring') {
        const q = springAt(S, P, now), T = S.t1 + 2.4, sp = 1.1, w1 = .62, w2 = .8, lo = -1.6 - w1 - .3, hi = Math.max(2.8, springAt(S, P, T).x2 + sp + w2 + .4), sc = (A.w - 30) / (hi - lo), X = v => A.x + 15 + (v - lo) * sc; ground();
        const y = gy - 7, h1 = Math.min(56, 28 + P.m * 4), h2 = Math.min(56, 28 + P.M * 4), len = sp - q.c;
        const xl = q.x2, xr = q.x2 + sp;                       // 彈簧自然長時的左右端；左端被車 1 推著
        cart(X(q.x1 - w1 / 2), gy, w1 * sc, h1, C.a, `${P.m} kg`); cart(X(xr + w2 / 2), gy, w2 * sc, h2, C.b, `${P.M} kg`);
        const tip = now >= S.t0 && now <= S.t1 ? q.x1 : xl; K.spring(ctx, X(tip), y - 16, X(xr), y - 16, { n: 9, amp: 9, color: q.c > .02 ? C.f : '#64748b', width: 2.2 }); K.line(ctx, [[X(tip), y - 28], [X(tip), y - 4]], C.rail, 3);
        if (P.vec) { K.vec(g, X(q.x1 - w1 / 2), y - h1 - 14, q.v1 * 36, 0, C.v, `v₁ = ${num(q.v1)}`, { oy: -12 }); K.vec(g, X(xr + w2 / 2), y - h2 - 14, q.v2 * 36, 0, C.v, `v₂ = ${num(q.v2)}`, { oy: -12 }); }
        cmMark(X((P.m * (q.x1 - w1 / 2) + P.M * (xr + w2 / 2)) / M), y - 20);
        if (q.c > .94 * S.xm) g.api.drawSceneLabel(ctx, A.x + 12, A.y + 34, '壓縮量最大：兩車同速');
        const p = K.plot(ctx, B, { title: '速度對時間（m/s）', x: [0, T], y: [Math.min(0, springAt(S, P, T).v1) - .3, Math.max(P.v, springAt(S, P, T).v2) + .4], xt: 't（s）' }); p.hl(S.vc, C.cm, '質心速度'); for (const [c, k] of [[C.a, 'v1'], [C.b, 'v2']]) { p.fn(v => springAt(S, P, v)[k], K.mix(c, '#ffffff', .72), 2); p.fn(v => springAt(S, P, v)[k], c, 2.6, null, 0, Math.min(now, T)); } p.v((S.t0 + S.t1) / 2, C.f, [4, 4], '最大壓縮');
        const E = .5 * P.m * P.v ** 2; K.bars(ctx, D, '能量（J）', [['車 1', .5 * P.m * q.v1 ** 2, C.a], ['車 2', .5 * P.M * q.v2 ** 2, C.b], ['彈簧', .5 * P.k * q.c ** 2, C.f], ['總和', E, C.cm]], E);
      } else if (P.mode === 'pend') {
        const cx = A.x + A.w * .5, ty = A.y + 34, sc = (gy - ty - 34) / P.Lr, bw = 54, bh = 38, th = S.th, bx = cx + P.Lr * sc * Math.sin(th), by = ty + P.Lr * sc * Math.cos(th); K.wall(ctx, cx - 90, ty, cx + 90, ty, -1);
        for (const d of [-18, 18]) K.line(ctx, [[cx + d, ty], [bx + d, by]], '#475569', 1.6); K.line(ctx, [[cx, ty], [cx, gy]], '#cbd5e1', 1, [4, 4]);
        K.block(ctx, bx - bw / 2, by, bw, bh, C.b); K.text(ctx, `${P.M} kg`, bx, by + bh + 14, C.b, { bold: true, align: 'center', halo: true }); const fly = now < .8; const px = fly ? A.x + 40 + (cx - bw / 2 - A.x - 52) * now / .8 : bx - 14, py = by + bh / 2; ctx.fillStyle = fly ? C.a : '#bfdbfe'; ctx.beginPath(); ctx.roundRect(px - 9, py - 4, 16, 8, 4); ctx.fill();
        if (fly) K.text(ctx, `子彈 ${P.mb} g，${P.vb} m/s（飛行畫面已放慢）`, A.x + 16, py - 24, C.a, { bold: true, halo: true, size: 12 });
        if (S.hit) { const y0 = ty + P.Lr * sc + bh / 2, ym = ty + P.Lr * sc * Math.cos(S.max) + bh / 2, x = Math.min(cx + P.Lr * sc + 46, A.x + A.w - 84); K.line(ctx, [[cx, y0], [x + 14, y0]], C.muted, 1, [4, 4]); K.line(ctx, [[bx, ym], [x + 14, ym]], C.f, 1.2, [4, 4]); if (y0 - ym > 8) { K.vec(g, x, y0, 0, ym - y0, C.f); K.text(ctx, `h = ${num((1 - Math.cos(S.max)) * P.Lr * 100, 1)} cm`, x + 10, (y0 + ym) / 2, C.f, { bold: true, halo: true }); } if (P.vec) K.vec(g, bx + bw / 2 + 4, py, S.om * P.Lr * 34 * Math.cos(th), -S.om * P.Lr * 34 * Math.sin(th), C.v, 'V'); }
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 32, fly ? '射入前' : '射入瞬間動量守恆 → 之後上擺能量守恆');
        const E0 = .5 * S.m * P.vb ** 2, E1 = .5 * (S.m + P.M) * S.V ** 2; K.bars(ctx, B, '能量去哪了（J）', [['子彈', E0, C.a, `${num(E0, 0)} J`], ['變成熱', fly ? 0 : E0 - E1, C.f, `${num(fly ? 0 : E0 - E1, 0)} J`], ['擺動', fly ? 0 : E1, C.b, `${num(fly ? 0 : E1, 2)} J`]], E0);
        const q = K.plot(ctx, D, { title: '上升高度 h（cm）對子彈速率 v', x: [0, 600], y: [0, Math.min(P.Lr * 100, (S.m * 600 / (S.m + P.M)) ** 2 / (2 * G) * 100 * 1.05)], xt: 'v（m/s）', color: C.f }); q.fn(v => (S.m * v / (S.m + P.M)) ** 2 / (2 * G) * 100, C.f, 2.4); q.dot(P.vb, S.hh * 100, C.f, 6); K.text(ctx, '量 h 就能反推 v', D.x + 60, D.y + 46, C.muted, { size: 12 });
      } else if (P.mode === 'arc') {
        ground(); const sc = Math.min((A.h - 110) / P.R, A.w / (P.R * 7)), ox = A.x + A.w * .42, X = v => ox + v * sc, base = 20, R = P.R * sc, L = X(S.X);
        ctx.fillStyle = C.b; ctx.beginPath(); ctx.moveTo(L - 14, gy - 8); ctx.lineTo(L - 14, gy - base - R); ctx.lineTo(L, gy - base - R); ctx.arc(L + R, gy - base - R, R, Math.PI, Math.PI / 2, true); ctx.lineTo(L + R, gy - 8); ctx.fill(); K.disc(ctx, L + 8, gy - 6, 6, C.rail); K.disc(ctx, L + R - 14, gy - 6, 6, C.rail); K.text(ctx, `M = ${P.M} kg`, L + R * .3, gy - base - 2, '#fff', { size: 12, bold: true });
        const r = 11, bx = L + R - (R - r) * Math.cos(S.phi) + S.rel * sc, y0 = gy - base - R + (R - r) * Math.sin(S.phi), drop = S.out ? Math.min(gy - r, y0 + .5 * G * (now - S.done) ** 2 * sc) : y0; K.disc(ctx, bx, drop, r, C.a);
        K.text(ctx, `m = ${P.m} kg`, bx + 16, drop - 14, C.a, { size: 12, bold: true, halo: true }); if (P.vec) { K.vec(g, bx + r, drop, S.v * 22, 0, C.v, 'v'); K.vec(g, L - 18, gy - base - R * .4, S.V * 22, 0, C.v, 'V'); }
        const rc = [P.R - (P.R - r / sc) * Math.cos(.03), P.R * .4]; cmMark(X((P.m * rc[0] + P.M * rc[1]) / M), gy - base - R * .3, '水平質心不動'); g.api.drawSceneLabel(ctx, A.x + 10, A.y + 32, now < .5 ? '放手前' : S.out ? '滑離槽車，兩邊各自等速' : `球沿弧面下滑，槽車後退 ${num(-S.X)} m`);
        const vf = Math.sqrt(2 * G * P.R * P.M / M), p = K.plot(ctx, B, { title: '水平速度對時間（m/s）', x: [0, Math.max(2.6, now)], y: [-P.m * vf / P.M * 1.2 - .2, vf * 1.15], xt: 't（s）' }); p.pts(S.h.map(q => [q[0], q[1]]), C.a, 2.6); p.pts(S.h.map(q => [q[0], q[2]]), C.b, 2.6); K.keys(ctx, B.x + 170, B.y + 16, [[C.a, '球'], [C.b, '槽車']]);
        const E = P.m * G * P.R, hy = E * (1 - Math.sin(S.phi)), kb = .5 * P.m * (S.v ** 2 + (S.vy || 0) ** 2), kc = .5 * P.M * S.V ** 2; K.bars(ctx, D, '能量（J）', [['位能', S.phi < .04 ? E : hy, C.gold], ['球動能', kb, C.a], ['車動能', kc, C.b], ['總和', E, C.cm]], E);
      } else if (P.mode === 'bomb') {
        const a = bombAt(S, P, 99, 1), b = bombAt(S, P, 99, 2), end = Math.max(a[3], b[3], 2 * S.ta); S.end = end; const lo = Math.min(0, a[0], b[0]) - 2, hi = Math.max(2 * S.xa, a[0], b[0]) + 2, top = Math.max(S.H, S.H + Math.max(S.d1 * Math.sin(S.a), S.d2 * Math.sin(S.a)) ** 2 / (2 * G)), sc = Math.min((A.w - 40) / (hi - lo), (gy - A.y - 62) / top), ox = A.x + (A.w - (hi - lo) * sc) / 2 - lo * sc, X = p => [ox + p[0] * sc, gy - p[1] * sc]; ground('#dcefdc');
        const path = (i, from, to) => { const r = []; for (let k = 0; k <= 60; k++) r.push(X(bombAt(S, P, from + (to - from) * k / 60, i))); return r; };
        K.line(ctx, path(0, 0, 2 * S.ta), '#94a3b8', 1.5, [6, 5]); const t = Math.min(now, end), after = t > S.ta;
        if (after) { K.line(ctx, path(1, S.ta, t), C.a, 2.2); K.line(ctx, path(2, S.ta, t), C.b, 2.2); const q = (t - S.ta) / .25; if (q < 1 && P.Q) { const c = X([S.xa, S.H]); ctx.save(); ctx.globalAlpha = 1 - q; K.disc(ctx, c[0], c[1], 12 + q * 34, '#f59e0b'); ctx.restore(); } }
        K.line(ctx, path(0, 0, Math.min(t, 2 * S.ta)), C.cm, 1.8); const c = X(bombAt(S, P, Math.min(t, 2 * S.ta), 0));
        if (!after) K.disc(ctx, c[0], c[1], 11, '#475569'); else { const p1 = X(bombAt(S, P, t, 1)), p2 = X(bombAt(S, P, t, 2)); if (P.cm && t < Math.min(a[3], b[3])) K.line(ctx, [p1, p2], '#94a3b8', 1, [3, 3]); K.disc(ctx, p1[0], p1[1], 6 + Math.cbrt(P.m) * 2.4, C.a); K.disc(ctx, p2[0], p2[1], 6 + Math.cbrt(P.M) * 2.4, C.b); }
        if (P.cm) { K.disc(ctx, c[0], c[1], 4, C.cm, { flat: true }); K.text(ctx, '質心', c[0], c[1] - 20, C.cm, { size: 12, bold: true, align: 'center', halo: true }); }
        for (const [p, col] of [[a, C.a], [b, C.b], [[2 * S.xa, 0], C.cm]]) { const q = X(p); K.text(ctx, `${num(p[0], 1)}`, q[0], gy + (col === C.cm ? 28 : 13), col, { size: 12, bold: true, align: 'center' }); }
        K.text(ctx, '落點（m）', A.x + 12, gy + 28, C.muted, { size: 12 });
        const p = K.plot(ctx, B, { title: '水平位置對時間（m）', x: [0, end], y: [lo, hi], xt: 't（s）' }); const T2 = Math.min(now, end); p.fn(q => S.vx * q, C.cm, 1.8, [5, 4], 0, Math.min(T2, 2 * S.ta)); p.fn(q => bombAt(S, P, q, 1)[0], C.a, 2.4, null, S.ta, Math.max(S.ta, Math.min(T2, a[3]))); p.fn(q => bombAt(S, P, q, 2)[0], C.b, 2.4, null, S.ta, Math.max(S.ta, Math.min(T2, b[3]))); p.v(S.ta, C.f, [4, 4], '爆炸');
        const px = i => i === 1 ? P.m * (S.vx + S.d1 * Math.cos(S.a)) : P.M * (S.vx + S.d2 * Math.cos(S.a)), all = M * S.vx, q = K.plot(ctx, D, { title: '水平動量（kg·m/s）', x: [0, 4], y: [Math.min(0, px(1)) * 1.15, Math.max(all, px(1), px(2)) * 1.2], xf: () => '', xstep: 4 }); [[C.cm, all, '爆炸前'], [C.a, after ? px(1) : 0, '碎片 1'], [C.b, after ? px(2) : 0, '碎片 2'], [C.cm, all, '總和']].forEach(([col, v, n], i) => { ctx.fillStyle = col; const xx = q.X(i + .28), ww = q.X(i + .72) - xx; ctx.fillRect(xx, Math.min(q.Y(0), q.Y(v)), ww, Math.abs(q.Y(v) - q.Y(0))); K.text(ctx, num(v, 1), xx + ww / 2, q.Y(v) + (v < 0 ? 10 : -9), col, { size: 12, bold: true, align: 'center' }); K.text(ctx, n, xx + ww / 2, q.B + 14, C.axis, { size: 12, align: 'center' }); });
      } else {
        const m = S.m0 - P.rate * Math.min(now, S.tb), v = P.u * Math.log(S.m0 / m), cx = A.x + A.w * .55, cy = A.y + A.h * .52, burn = now < S.tb; ctx.fillStyle = '#0b1220'; ctx.fillRect(A.x, A.y, A.w, A.h);
        for (let i = 0; i < 70; i++) { const sx = (i * 137.5 - S.x * (14 + i % 5 * 7)) % A.w; ctx.fillStyle = `rgba(226,232,240,${.25 + i % 4 * .18})`; ctx.fillRect(A.x + (sx + A.w) % A.w, A.y + (i * 61.8) % A.h, 1 + v * .9, 1.4); }
        const RL = 150, RH = 44; if (burn) { const f = 50 + P.rate * 22 + Math.sin(now * 40) * 7, gr = ctx.createLinearGradient(cx - RL / 2, 0, cx - RL / 2 - f, 0); gr.addColorStop(0, '#fef3c7'); gr.addColorStop(.35, '#f59e0b'); gr.addColorStop(1, 'rgba(220,38,38,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(cx - RL / 2, cy - 14); ctx.lineTo(cx - RL / 2 - f, cy); ctx.lineTo(cx - RL / 2, cy + 14); ctx.fill(); }
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(cx - RL / 2, cy - RH / 2); ctx.lineTo(cx + RL / 2 - 34, cy - RH / 2); ctx.quadraticCurveTo(cx + RL / 2, cy - 12, cx + RL / 2 + 14, cy); ctx.quadraticCurveTo(cx + RL / 2, cy + 12, cx + RL / 2 - 34, cy + RH / 2); ctx.lineTo(cx - RL / 2, cy + RH / 2); ctx.fill();
        ctx.fillStyle = C.W; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx - RL / 2 + 28, cy + s * RH / 2); ctx.lineTo(cx - RL / 2 - 10, cy + s * (RH / 2 + 20)); ctx.lineTo(cx - RL / 2, cy + s * RH / 2); ctx.fill(); }
        const fl = (m - P.dry) / P.fuel, tw = RL - 56; ctx.fillStyle = '#334155'; ctx.fillRect(cx - RL / 2 + 10, cy - 11, tw, 22); ctx.fillStyle = '#f59e0b'; ctx.fillRect(cx - RL / 2 + 10, cy - 11, tw * fl, 22); K.text(ctx, `燃料 ${num(m - P.dry, 1)} t`, cx - RL / 2 + 10 + tw / 2, cy, '#fff', { size: 12, bold: true, align: 'center' });
        if (P.vec) { const s = 34; if (v > .05) { g.api.drawArrow(ctx, cx + RL / 2 + 20, cy, cx + RL / 2 + 20 + v * s, cy, '#4ade80', 1.2); K.text(ctx, `v = ${num(v)} km/s`, cx + RL / 2 + 20, cy - 18, '#4ade80', { bold: true, fit: true }); } if (burn) K.text(ctx, `噴氣對地 ${num(v - P.u)} km/s`, cx - RL / 2 - 30, cy + 44, '#fbbf24', { bold: true, align: 'right', fit: true }); }
        K.text(ctx, '火箭（無重力的太空中）', A.x + 12, A.y + 18, '#e2e8f0', { bold: true }); K.text(ctx, burn ? '往後噴氣，火箭得到向前的動量' : '燃料用完：等速前進', A.x + 12, A.y + A.h - 16, '#cbd5e1', { size: 12 });
        const vf = P.u * Math.log(S.m0 / P.dry), T = S.tb + 1.5, f = q => P.u * Math.log(S.m0 / (S.m0 - P.rate * Math.min(q, S.tb))), p = K.plot(ctx, B, { title: '速率對時間（km/s）', x: [0, T], y: [0, Math.max(vf, P.u) * 1.15], xt: 't（s，示意）', color: C.v }); p.fn(f, K.mix(C.v, '#ffffff', .72), 2); p.fn(f, C.v, 2.8, null, 0, Math.min(now, T)); p.hl(P.u, C.f, '噴氣速率 u'); p.v(S.tb, C.axis, [4, 4], '燃料用完');
        const q = K.plot(ctx, D, { title: '末速對質量比 m₀/m：多載燃料，效果越來越差', x: [1, 16], y: [0, P.u * Math.log(16) * 1.05], xt: 'm₀/m', color: C.v }); q.fn(z => P.u * Math.log(z), C.v, 2.4); q.dot(S.m0 / P.dry, vf, C.v, 6); q.dot(S.m0 / m, v, C.f, 5);
      }
      K.endStage(ctx);
    }
  });
})();
