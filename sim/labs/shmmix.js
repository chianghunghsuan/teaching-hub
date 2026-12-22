// 簡諧運動綜合題：七種系統，全部寫成「回復力 = −常數 × 位移」，ω² = 等效勁度 ÷ 等效慣性。
// 鉛直彈簧：平衡點下移 mg/k，週期不變。串聯 1/k = 1/k₁+1/k₂；並聯或左右各一條 k = k₁+k₂。
// 兩木塊夾彈簧：相對運動用折合質量。細桿複擺：I = m(L²/12 + d²)，ω² = mgd/I（小角度）。
// 地球隧道：密度均勻時 g ∝ r，任何直線隧道週期都是 2π√(R/g)。
// 耦合擺（小角度）：同相 ω₁ = √(g/L)，反相 ω₂ = √(g/L + 2k/m)。
(() => {
  const K = window.SIM_KIT, { C, num, TAU } = K, G = 9.8, RE = 6371e3, DEG = 180 / Math.PI;
  const show = (...m) => P => m.includes(P.mode);
  const TITLE = { vert: '鉛直彈簧', multi: '彈簧串聯與並聯', two: '兩木塊夾彈簧', rod: '細桿複擺', earth: '地球隧道', pair: '耦合擺', liss: '兩個方向的簡諧' };
  const RATIO = { '1:1': [1, 1], '1:2': [1, 2], '2:3': [2, 3], '3:4': [3, 4], '3:5': [3, 5] };
  const keff = P => P.join === 'series' ? P.k1 * P.k2 / (P.k1 + P.k2) : P.k1 + P.k2;
  const omega = P => ({
    vert: () => Math.sqrt(P.k / P.m), multi: () => Math.sqrt(keff(P) / P.m), two: () => Math.sqrt(P.k * (P.m + P.m2) / (P.m * P.m2)),
    rod: () => Math.sqrt(G * P.d / (P.Lr ** 2 / 12 + P.d ** 2)), earth: () => Math.sqrt(G / RE), pair: () => Math.sqrt(G / P.Lp), liss: () => 1.2
  })[P.mode]();

  K.define('shmmix', {
    title: '簡諧運動綜合題：週期由什麼決定', speed: 1, height: 540, phoneHeight: 880,
    copy: '只要<b>回復力和位移成正比、方向相反</b>，就是簡諧運動：<span data-latex="F=-Cx\\;\\Rightarrow\\;T=2\\pi\\sqrt{\\dfrac{m}{C}}"></span>。換了不同的系統，先找出平衡點，再找「等效的彈力常數」，週期就出來了。',
    legend: [[C.b, '振動的物體'], [C.a, '第二個物體'], [C.f, '彈力或回復力'], [C.W, '重力'], [C.cm, '平衡點、質心']],
    controls: [
      { id: 'mode', label: '系統', options: Object.entries(TITLE) },
      { id: 'join', label: '接法', options: [['series', '串聯（一條接一條）'], ['parallel', '並聯（兩條並排）'], ['sides', '左右各一條']], show: show('multi') },
      { id: 'm', label: '質量 m', min: .2, max: 3, step: .1, value: 1, fmt: v => `${v.toFixed(1)} kg`, show: show('vert', 'multi', 'two') },
      { id: 'm2', label: '另一塊質量 M', min: .2, max: 6, step: .1, value: 2, fmt: v => `${v.toFixed(1)} kg`, show: show('two') },
      { id: 'k', label: '彈力常數 k', min: 10, max: 100, step: 1, value: 40, fmt: v => `${v} N/m`, show: show('vert', 'two') },
      { id: 'k1', label: '彈簧 1：k₁', min: 10, max: 100, step: 1, value: 30, fmt: v => `${v} N/m`, show: show('multi') },
      { id: 'k2', label: '彈簧 2：k₂', min: 10, max: 100, step: 1, value: 60, fmt: v => `${v} N/m`, show: show('multi') },
      { id: 'A', label: '振幅 A', min: 2, max: 15, step: 1, value: 10, fmt: v => `${v} cm`, show: show('vert', 'multi', 'two') },
      { id: 'Lr', label: '桿長 L', min: .4, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m`, show: show('rod') },
      { id: 'd', label: '轉軸離桿中心 d', min: .02, max: 1, step: .01, value: .5, fmt: (v, P) => `${v.toFixed(2)} m${v > P.Lr / 2 ? '（超出桿端，以桿端計）' : ''}`, show: show('rod') },
      { id: 'off', label: '隧道離地心', min: 0, max: 6000, step: 100, value: 0, fmt: v => v ? `${v} km` : '0（穿過地心）', show: show('earth') },
      { id: 'Lp', label: '擺長 L', min: .5, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m`, show: show('pair') },
      { id: 'kc', label: '兩擺間彈簧 k（每 1 kg）', min: .2, max: 6, step: .1, value: 2, fmt: v => `${v.toFixed(1)} N/m`, show: show('pair') },
      { id: 'begin', label: '起始狀態', options: [['one', '只拉開左邊'], ['same', '同方向拉開'], ['anti', '反方向拉開']], show: show('pair') },
      { id: 'ratio', label: '頻率比 x : y', options: Object.keys(RATIO).map(r => [r, r.replace(':', ' : ')]), show: show('liss') },
      { id: 'phase', label: '相位差', min: 0, max: 360, step: 5, value: 90, fmt: v => `${v}°`, show: show('liss') },
      { id: 'ay', label: 'y 方向振幅', min: 2, max: 10, step: .5, value: 10, fmt: v => `${v.toFixed(1)} cm`, show: show('liss') }
    ],
    presets: [
      ['鉛直彈簧', { mode: 'vert', m: 1, k: 40, A: 10 }],
      ['串聯：變軟', { mode: 'multi', join: 'series', m: 1, k1: 30, k2: 60, A: 10 }],
      ['並聯：變硬', { mode: 'multi', join: 'parallel', m: 1, k1: 30, k2: 60, A: 10 }],
      ['兩木塊夾彈簧', { mode: 'two', m: 1, m2: 2, k: 40, A: 10 }],
      ['細桿複擺', { mode: 'rod', Lr: 1, d: .5 }],
      ['地球隧道', { mode: 'earth', off: 0 }],
      ['耦合擺：能量來回跑', { mode: 'pair', Lp: 1, kc: 2, begin: 'one' }],
      ['李沙育圖形 2 : 3', { mode: 'liss', ratio: '2:3', phase: 45, ay: 10 }]
    ],
    checks: [['vec', '顯示力', true, show('vert', 'multi', 'two', 'rod', 'earth')]],
    note: `<p><strong>講法：</strong>固定兩個步驟：<b>先找平衡點，再看偏離平衡點時多出來的力</b>。鉛直彈簧的重力只是把平衡點往下移 <span data-latex="\\dfrac{mg}{k}"></span>，偏離平衡點後的合力仍是 <span data-latex="-kx"></span>，所以週期和水平放置完全一樣。</p>
<p><strong>串聯與並聯：</strong>和電阻相反。串聯的彈簧變軟、週期變長；並聯與左右各一條都是 <span data-latex="k_1+k_2"></span>。</p>
<p><strong>兩木塊：</strong>質心不動，兩邊同時到達端點，振幅和質量成反比。等於用折合質量 <span data-latex="\\mu=\\dfrac{mM}{m+M}"></span> 振動。</p>
<p><strong>細桿複擺：</strong>轉軸往中心移，週期先變短再變長，最短在 <span data-latex="d=\\dfrac{L}{\\sqrt{12}}"></span>。</p>
<p><strong>地球隧道：</strong>不論隧道通到哪裡，單程都約 42 分鐘。</p>
<p><strong>簡化：</strong>忽略摩擦與彈簧質量；擺動都取小角度；地球密度當作均勻，且不考慮自轉。</p>`,
    start: () => ({}),
    badges(S, P, now, math) {
      const w = omega(P), T = TAU / w, x = P.A * Math.cos(w * now);
      if (P.mode === 'vert') return [[`週期 ${num(T)} s`, math('T=2\\pi\\sqrt{\\dfrac{m}{k}}')], [`平衡時伸長 ${num(P.m * G / P.k * 100, 1)} cm`, math('x_0=\\dfrac{mg}{k}')], [`偏離平衡點 ${num(x, 1)} cm`, '向下為正'], [`合力 ${num(-P.k * x / 100)} N`, `最快 ${num(P.A / 100 * w)} m/s（通過平衡點）`]];
      if (P.mode === 'multi') { const k = keff(P); return [[`等效 k = ${num(k, 1)} N/m`, P.join === 'series' ? math('\\dfrac1k=\\dfrac1{k_1}+\\dfrac1{k_2}') : math('k=k_1+k_2')], [`週期 ${num(T)} s`, math('T=2\\pi\\sqrt{\\dfrac{m}{k}}')], P.join === 'series' ? [`伸長 ${num(x * P.k2 / (P.k1 + P.k2), 1)}、${num(x * P.k1 / (P.k1 + P.k2), 1)} cm`, '受力相同，軟的伸得多'] : [`受力 ${num(P.k1 * x / 100, 1)}、${num(P.k2 * x / 100, 1)} N`, '形變量相同，硬的出力多'], [`位移 ${num(x, 1)} cm`, `合力 ${num(-k * x / 100)} N`]]; }
      if (P.mode === 'two') { const M = P.m + P.m2, mu = P.m * P.m2 / M; return [[`週期 ${num(T)} s`, math('T=2\\pi\\sqrt{\\dfrac{\\mu}{k}}')], [`折合質量 μ = ${num(mu, 3)} kg`, math('\\mu=\\dfrac{mM}{m+M}')], [`振幅 ${num(P.A * P.m2 / M, 1)}、${num(P.A * P.m / M, 1)} cm`, '和質量成反比，總和為 A'], ['質心不動，總動量 = 0', `若 M 固定，週期是 ${num(TAU * Math.sqrt(P.m / P.k))} s`]]; }
      if (P.mode === 'rod') { const d = Math.min(P.d, P.Lr / 2), P2 = { ...P, d }, ww = omega(P2); return [[`週期 ${num(TAU / ww)} s`, math('T=2\\pi\\sqrt{\\dfrac{I}{mgd}}')], [`等效單擺長 ${num((P.Lr ** 2 / 12 + d * d) / d)} m`, math('\\ell=\\dfrac{I}{md}')], [`最短週期 ${num(TAU * Math.sqrt(P.Lr / Math.sqrt(3) / G))} s`, `轉軸在 d = ${num(P.Lr / Math.sqrt(12))} m`], [`同長單擺 ${num(TAU * Math.sqrt(P.Lr / G))} s`, '單擺的質量全在末端']]; }
      if (P.mode === 'earth') { const a = Math.sqrt(1 - (P.off * 1e3 / RE) ** 2); return [[`單程 ${num(T / 120, 1)} 分鐘`, `來回 ${num(T / 60, 1)} 分鐘，和隧道位置無關`], [`隧道長 ${num(2 * a * RE / 1e3, 0)} km`, P.off ? '斜切地球' : '穿過地心'], [`最快 ${num(a * RE * w / 1e3)} km/s`, '在隧道正中央'], [math('T=2\\pi\\sqrt{\\dfrac{R}{g}}'), '恰好等於貼地衛星繞一圈的時間']]; }
      if (P.mode === 'pair') { const w2 = Math.sqrt(w * w + 2 * P.kc), tb = Math.PI * 2 / (w2 - w); return [[`同方向擺：${num(T)} s`, '彈簧不伸縮，等於單擺'], [`反方向擺：${num(TAU / w2)} s`, '彈簧出力，週期較短'], P.begin === 'one' ? [`每 ${num(tb / 2)} s 換手一次`, '能量從左邊全部跑到右邊'] : ['兩擺同步，能量不交換', P.begin === 'same' ? '這是「同相模式」' : '這是「反相模式」'], [`彈簧越強，換得越快`, math('\\omega_2^2=\\dfrac gL+\\dfrac{2k}{m}')]]; }
      const [a, b] = RATIO[P.ratio]; return [[`頻率比 ${a} : ${b}`, 'x 方向與 y 方向各自是簡諧'], [`相位差 ${P.phase}°`, P.ratio === '1:1' ? (P.phase % 180 === 0 ? '合成直線' : P.phase % 180 === 90 && P.ay === 10 ? '合成等速圓周運動' : '合成橢圓') : '改變相位，圖形跟著變'], [`x = ${num(10 * Math.cos(a * w * now), 1)} cm`, '振幅 10 cm'], [`y = ${num(P.ay * Math.cos(b * w * now - P.phase / DEG), 1)} cm`, `振幅 ${P.ay} cm`]];
    },
    draw(g, S, P0) {
      const { ctx, w, h, compact, now } = g, pad = 10, P = P0.mode === 'rod' ? { ...P0, d: Math.min(P0.d, P0.Lr / 2) } : P0;
      const A = compact ? { x: pad, y: pad, w: w - 20, h: 360 } : { x: pad, y: pad, w: Math.round(w * .5), h: h - 20 };
      const B = compact ? { x: pad, y: 380, w: w - 20, h: 250 } : { x: A.x + A.w + pad, y: pad, w: w - A.w - 30, h: Math.round((h - 30) / 2) };
      const D = compact ? { x: pad, y: 640, w: w - 20, h: h - 650 } : { x: B.x, y: B.y + B.h + pad, w: B.w, h: h - 30 - B.h };
      K.panel(ctx, A, TITLE[P.mode], C.soft); K.stage(ctx, A);
      const cx = A.x + A.w / 2, cy = A.y + A.h / 2, om = omega(P), T = TAU / om, x = P.A * Math.cos(om * now);
      const win = (r, title, W, amp, unit, curves, o = {}) => { const t0 = Math.max(0, now - W * .8), p = K.plot(ctx, r, { title, x: [t0, t0 + W], y: [-amp * 1.2, amp * 1.2], xt: unit, ...o }); for (const [f, c, dash] of curves) { p.fn(f, K.mix(c, '#ffffff', .75), 1.6); p.fn(f, c, 2.4, dash, t0, now); p.dot(now, f(now), c, 5); } return p; };
      const curveT = (title, xs, f, at, xt, ymax, o = {}) => { const q = K.plot(ctx, D, { title, x: xs, y: [0, ymax], xt, color: C.b, ...o }); q.fn(f, C.b, 2.4, null, xs[0] + (xs[1] - xs[0]) * .004); q.dot(at, f(at), C.b, 6); return q; };

      if (P.mode === 'vert') {
        const ty = A.y + 50, x0 = P.m * G / P.k * 100, nat = 30, sc = (A.h - 150) / (nat + Math.max(x0, 20) + P.A + 6), Y = v => ty + (nat + v) * sc, bx = cx, bw = 58, bh = 36 + P.m * 5, y = Y(x0 + x);
        K.wall(ctx, cx - 120, ty, cx + 120, ty, -1); for (const [v, t, c] of [[0, '自然長度', C.muted], [x0, '平衡點', C.cm]]) { K.line(ctx, [[A.x + 14, Y(v)], [cx + A.w * .36, Y(v)]], c, 1.2, [5, 5]); K.text(ctx, t, A.x + 16, Y(v) - 10, c, { size: 12, bold: true, halo: true }); }
        const gx = cx - 105; if (x0 * sc > 14) { K.vec(g, gx, Y(0), 0, x0 * sc, C.muted); K.text(ctx, compact ? `${num(x0, 1)} cm` : `mg/k = ${num(x0, 1)} cm`, gx - 6, Y(x0 / 2) + 4, C.muted, { size: 12, align: 'right', halo: true }); }
        K.spring(ctx, bx, ty, bx, y, { n: 12, amp: 13, width: 2.2 }); K.block(ctx, bx - bw / 2, y, bw, bh, C.b, `${P.m} kg`); if (P.vec) { const f = 52 / Math.max(P.m * G, P.k * (x0 + P.A) / 100 / 1.8); K.vec(g, bx + bw / 2 + 14, y + bh / 2, 0, P.m * G * f, C.W, 'mg'); const F = P.k * (x0 + x) / 100; K.vec(g, bx + bw / 2 + 40, y + bh / 2, 0, -F * f, C.f, '彈力'); }
        win(B, '偏離平衡點（cm）對時間', T * 3, P.A, 't（s）', [[t => P.A * Math.cos(om * t), C.b]]); const k = P.k / 100 ** 2, E = .5 * k * P.A ** 2; K.bars(ctx, D, '以平衡點為基準的能量（J）', [['動能', E - .5 * k * x * x, C.v, `${num(E - .5 * k * x * x, 3)} J`], ['位能', .5 * k * x * x, C.gold, `${num(.5 * k * x * x, 3)} J`], ['總和', E, C.cm, `${num(E, 3)} J`]], E);
      } else if (P.mode === 'multi') {
        const gy = cy + 50, L = A.x + 24, R = A.x + A.w - 24, span = R - L, bw = 60, bh = 48, sc = span / 95; K.wall(ctx, L, gy - 120, L, gy, 1); K.line(ctx, [[L, gy], [R, gy]], C.rail, 2.4); const c0 = P.join === 'sides' ? (L + R) / 2 : L + span * .66, bx = c0 + x * sc, l = bx - bw / 2, y = gy - bh / 2;
        K.line(ctx, [[c0, gy - 110], [c0, gy + 12]], C.cm, 1.2, [5, 5]); K.text(ctx, '平衡點', c0, gy + 26, C.cm, { size: 12, bold: true, align: 'center' }); const th = k => 1.2 + k / 40, c1 = '#2563eb', c2 = '#c2410c';
        if (P.join === 'series') { const l0 = c0 - bw / 2 - L, s1 = l0 / 2 + x * sc * P.k2 / (P.k1 + P.k2); K.spring(ctx, L, y, L + s1, y, { n: 8, amp: 10, width: th(P.k1), color: c1 }); K.spring(ctx, L + s1, y, l, y, { n: 8, amp: 10, width: th(P.k2), color: c2 }); K.disc(ctx, L + s1, y, 4.5, C.ink, { flat: true }); K.text(ctx, 'k₁', L + s1 / 2, y - 24, c1, { bold: true, align: 'center' }); K.text(ctx, 'k₂', (L + s1 + l) / 2, y - 24, c2, { bold: true, align: 'center' }); }
        else if (P.join === 'parallel') { K.spring(ctx, L, y - 14, l, y - 14, { n: 13, amp: 8, width: th(P.k1), color: c1 }); K.spring(ctx, L, y + 13, l, y + 13, { n: 13, amp: 8, width: th(P.k2), color: c2 }); K.text(ctx, 'k₁', (L + l) / 2, y - 34, c1, { bold: true, align: 'center' }); K.text(ctx, 'k₂', (L + l) / 2, gy + 16, c2, { bold: true, align: 'center' }); }
        else { K.wall(ctx, R, gy, R, gy - 120, 1); K.spring(ctx, L, y, l, y, { n: 9, amp: 10, width: th(P.k1), color: c1 }); K.spring(ctx, l + bw, y, R, y, { n: 9, amp: 10, width: th(P.k2), color: c2 }); K.text(ctx, 'k₁', (L + l) / 2, y - 24, c1, { bold: true, align: 'center' }); K.text(ctx, 'k₂', (R + l + bw) / 2, y - 24, c2, { bold: true, align: 'center' }); }
        K.block(ctx, l, gy - bh, bw, bh, C.b, `${P.m} kg`); if (P.vec) K.vec(g, bx, gy - bh - 16, -x / P.A * 76, 0, C.f, '合力', { oy: -4 }); g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, `換成一條 k = ${num(keff(P), 1)} N/m 的彈簧，運動完全相同`);
        win(B, '位移（cm）對時間', 4, P.A, 't（s）', [[t => P.A * Math.cos(om * t), C.b]]); const per = k => TAU * Math.sqrt(P.m / k); K.bars(ctx, D, '各種接法的週期（s）', [['只有 k₁', per(P.k1), c1], ['只有 k₂', per(P.k2), c2], ['串聯', per(P.k1 * P.k2 / (P.k1 + P.k2)), P.join === 'series' ? C.b : '#a8b3c1'], ['並聯', per(P.k1 + P.k2), P.join === 'series' ? '#a8b3c1' : C.b]], per(P.k1 * P.k2 / (P.k1 + P.k2)), ' s');
      } else if (P.mode === 'two') {
        const gy = cy + 50, M = P.m + P.m2, sc = (A.w - 150) / 90, l0 = 46, wa = 40 + P.m * 6, wb = 40 + P.m2 * 6, a = -l0 * P.m2 / M - x * P.m2 / M, b = l0 * P.m / M + x * P.m / M, mid = l0 * (P.m2 - P.m) / M / 2, ox = cx + mid * sc + (wa - wb) / 2, X = v => ox + v * sc; K.line(ctx, [[A.x, gy], [A.x + A.w, gy]], C.rail, 2.4);
        const ha = 34 + P.m * 6, hb = 34 + P.m2 * 6; K.spring(ctx, X(a), gy - 20, X(b), gy - 20, { n: 12, amp: 10, width: 2.2 }); K.block(ctx, X(a) - wa, gy - ha, wa, ha, C.b, `${P.m}`); K.block(ctx, X(b), gy - hb, wb, hb, C.a, `${P.m2}`); K.line(ctx, [[X(0), gy - 110], [X(0), gy + 14]], C.cm, 1.3, [5, 5]); K.text(ctx, '質心不動（光滑地面）', X(0), gy + 28, C.cm, { size: 12, bold: true, align: 'center' });
        if (P.vec) { const f = x / P.A * 60; K.vec(g, X(a) - wa / 2, gy - ha - 14, f, 0, C.f, Math.abs(f) > 12 ? 'F' : ''); K.vec(g, X(b) + wb / 2, gy - hb - 14, -f, 0, C.f, Math.abs(f) > 12 ? 'F' : ''); } K.text(ctx, '單位 kg', A.x + A.w - 12, A.y + A.h - 14, C.muted, { size: 12, align: 'right' });
        win(B, '各自離開平衡點的位移（cm）', T * 3, P.A, 't（s）', [[t => -P.A * P.m2 / M * Math.cos(om * t), C.b], [t => P.A * P.m / M * Math.cos(om * t), C.a]]); const f = z => TAU * Math.sqrt(P.m * z / (P.m + z) / P.k), q = curveT('週期 T（s）對另一塊質量 M', [0, 6], f, P.m2, 'M（kg）', TAU * Math.sqrt(P.m / P.k) * 1.25); q.hl(TAU * Math.sqrt(P.m / P.k), C.axis, 'M 很大（像固定的牆）');
      } else if (P.mode === 'rod') {
        const sc = (A.h - 116) / P.Lr * .94, th = .3 * Math.cos(om * now), rx = cx - 60, py = A.y + 78 + (P.Lr / 2 - P.d) * sc * 1, ux = Math.sin(th), uy = Math.cos(th), pt = s => [rx + ux * s * sc, py + uy * s * sc], up = pt(-(P.Lr / 2 - P.d)), dn = pt(P.Lr / 2 + P.d), cm = pt(P.d); K.line(ctx, [[rx, py], [rx, A.y + A.h - 26]], '#94a3b8', 1.2, [5, 5]);
        const l = (P.Lr ** 2 / 12 + P.d ** 2) / P.d, qx = cx + Math.min(110, A.w * .24), ps = [qx + ux * l * sc, py + uy * l * sc]; K.line(ctx, [[qx - 26, py], [qx + 26, py]], C.rail, 2.4); K.line(ctx, [[qx, py], ps], '#94a3b8', 1.8); K.disc(ctx, ps[0], ps[1], 9, C.a); K.text(ctx, '同週期的單擺', qx, py - 13, C.a, { size: 12, bold: true, align: 'center', halo: true }); K.line(ctx, [up, dn], C.b, 13); K.disc(ctx, rx, py, 6, '#ffffff', { flat: true, stroke: C.ink }); K.text(ctx, '轉軸', rx - 14, py, C.ink, { size: 12, bold: true, align: 'right', halo: true });
        K.disc(ctx, cm[0], cm[1], 5, C.cm, { flat: true }); K.text(ctx, '質心', cm[0] - 12, cm[1] + 2, C.cm, { size: 12, bold: true, align: 'right', halo: true }); if (P.vec) K.vec(g, cm[0], cm[1], 0, 62, C.W, 'mg', { ox: 12 }); g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, `d = ${num(P.d)} m（擺角畫大，計算取小角度）`);
        win(B, '角位移（以最大擺角為 1）對時間', T * 3, 1, 't（s）', [[t => Math.cos(om * t), C.b]]); const f = d => TAU * Math.sqrt((P.Lr ** 2 / 12 + d * d) / (G * d)), q = curveT('週期 T（s）對轉軸位置 d', [0, P.Lr / 2 * 1.04], f, P.d, 'd（m）', f(P.Lr / 2) * 2.2); q.v(P.Lr / Math.sqrt(12), C.f, [4, 4], '週期最短');
      } else if (P.mode === 'earth') {
        const R = Math.min(A.w, A.h - 40) / 2 - 24, oy = cy + 10, o = P.off * 1e3 / RE, a = Math.sqrt(1 - o * o), t = now * 420, z = a * Math.cos(om * t), gr = ctx.createRadialGradient(cx, oy, R * .1, cx, oy, R); gr.addColorStop(0, '#fbbf24'); gr.addColorStop(.35, '#ea8a4a'); gr.addColorStop(.85, '#a3704f'); gr.addColorStop(.97, '#7a9a6b'); gr.addColorStop(1, '#5b9bd5'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, oy, R, 0, TAU); ctx.fill();
        const X = v => cx + o * R, Y = v => oy - v * R; K.line(ctx, [[X(), Y(a)], [X(), Y(-a)]], '#1f2933', 13); K.line(ctx, [[X(), Y(a)], [X(), Y(-a)]], '#e2e8f0', 9); K.disc(ctx, cx, oy, 4, '#1f2933', { flat: true }); K.text(ctx, '地心', cx - 10, oy + 14, '#1f2933', { size: 12, bold: true, align: 'right', halo: '#f6d9a8' }); if (o) K.line(ctx, [[cx, oy], [X(), oy]], '#1f2933', 1.2, [4, 3]); K.disc(ctx, X(), Y(z), 9, C.b);
        const ba = om * t; ctx.strokeStyle = 'rgba(37,99,235,.35)'; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(cx, oy, R + 9, 0, TAU); ctx.stroke(); ctx.setLineDash([]); K.disc(ctx, cx + (R + 9) * Math.sin(ba), oy - (R + 9) * Math.cos(ba), 6, C.a); if (P.vec) K.vec(g, X(), Y(z), 0, z * 74, C.W, Math.abs(z) > .15 ? '沿隧道的力' : '', { ox: 0 }); g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, `經過 ${num(t / 60, 0)} 分鐘　藍球：貼地衛星`);
        const Tm = T / 60, f = m => a * RE / 1e6 * Math.cos(om * m * 60), t0 = Math.max(0, t / 60 - Tm * 1.2), p = K.plot(ctx, B, { title: '沿隧道的位置（千公里）對時間', x: [t0, t0 + Tm * 1.5], y: [-7.6, 7.6], xt: 't（分）' }); p.fn(f, K.mix(C.b, '#ffffff', .75), 1.6); p.fn(f, C.b, 2.4, null, t0, t / 60); p.dot(t / 60, f(t / 60), C.b, 5);
        const q = K.plot(ctx, D, { title: '重力加速度（m/s²）對離地心距離', x: [0, 2], y: [0, 11], xt: 'r / R', color: C.W }); q.fn(r => r < 1 ? G * r : G / r ** 2, C.W, 2.4); const rr = Math.hypot(o, z); q.dot(rr, G * rr, C.b, 6); q.v(1, C.axis, [4, 4], '地表'); K.text(ctx, '地球內部：g ∝ r', q.X(.1), q.T + 14, C.muted, { size: 12 });
      } else if (P.mode === 'pair') {
        const w2 = Math.sqrt(om * om + 2 * P.kc), a1 = P.begin === 'one' ? .5 : P.begin === 'same' ? 1 : 0, a2 = P.begin === 'one' ? .5 : P.begin === 'same' ? 0 : 1, f1 = t => a1 * Math.cos(om * t) + a2 * Math.cos(w2 * t), f2 = t => a1 * Math.cos(om * t) - a2 * Math.cos(w2 * t), am = .3, ty = A.y + 78, L = Math.min(A.h - 130, 340) * (.5 + .25 * P.Lp), gap = Math.min(A.w * .3, 170); K.wall(ctx, cx - gap / 2 - 60, ty, cx + gap / 2 + 60, ty, -1);
        const b = [f1(now), f2(now)].map((q, i) => { const px = cx + (i ? 1 : -1) * gap / 2, t = q * am; return { px, x: px + L * Math.sin(t), y: ty + L * Math.cos(t) }; }); K.spring(ctx, b[0].x + 16, b[0].y, b[1].x - 16, b[1].y, { n: 9, amp: 6, color: C.f, width: 1.2 + P.kc / 4 }); b.forEach((q, i) => { K.line(ctx, [[q.px, ty], [q.px, ty + L]], '#cbd5e1', 1, [4, 4]); K.line(ctx, [[q.px, ty], [q.x, q.y]], '#475569', 2.2); K.disc(ctx, q.x, q.y, 17, i ? C.a : C.b, { label: i ? '右' : '左' }); });
        g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, P.begin === 'one' ? '左擺慢慢停下，右擺慢慢動起來，再換回來' : P.begin === 'same' ? '同相：彈簧長度不變' : '反相：彈簧一伸一縮');
        const tb = P.begin === 'one' ? Math.min(TAU / (w2 - om) * 1.3, 40) : T * 4; win(B, '左擺位移（以最大為 1）', tb, 1, 't（s）', [[f1, C.b]], { color: C.b }); win(D, '右擺位移（以最大為 1）', tb, 1, 't（s）', [[f2, C.a]], { color: C.a });
      } else {
        const [a, b] = RATIO[P.ratio], ph = P.phase / DEG, R = Math.min(A.w - 90, A.h - 110) / 2, ox = cx + 8, oy = cy + 14, f = t => [Math.cos(a * om * t), P.ay / 10 * Math.cos(b * om * t - ph)], X = p => [ox + p[0] * R, oy - p[1] * R], full = [], tr = []; for (let i = 0; i <= 600; i++) full.push(X(f(i / 600 * T))); for (let i = 0; i <= 200; i++) tr.push(X(f(Math.max(0, now - T * .6 + i / 200 * T * .6))));
        ctx.strokeStyle = C.frame; ctx.strokeRect(ox - R, oy - R, 2 * R, 2 * R); K.line(ctx, [[ox - R, oy], [ox + R, oy]], C.grid, 1); K.line(ctx, [[ox, oy - R], [ox, oy + R]], C.grid, 1); K.line(ctx, full, K.mix(C.b, '#ffffff', .72), 2); K.line(ctx, tr, C.b, 2.8); const p = X(f(now)); K.line(ctx, [p, [p[0], oy + R + 14]], C.a, 1.2, [4, 4]); K.line(ctx, [p, [ox - R - 14, p[1]]], C.v, 1.2, [4, 4]); K.disc(ctx, p[0], oy + R + 14, 6, C.a); K.disc(ctx, ox - R - 14, p[1], 6, C.v); K.disc(ctx, p[0], p[1], 10, C.b); K.text(ctx, 'x', ox + R + 12, oy + R + 14, C.a, { bold: true }); K.text(ctx, 'y', ox - R - 14, oy - R - 13, C.v, { bold: true, align: 'center' });
        const W = T * 1.5; win(B, 'x 方向（cm）', W, 10, 't（s）', [[t => 10 * f(t)[0], C.a]], { color: C.a }); win(D, 'y 方向（cm）', W, 10, 't（s）', [[t => 10 * f(t)[1], C.v]], { color: C.v });
      }
      K.endStage(ctx);
    }
  });
})();
