// 共價鍵：兩個原子的距離與位能（莫耳斯位能 U = De[(1−e^{−a(r−re)})²−1]），以及電負度差造成的極性。
// De 用鍵能（kJ/mol）；a 由力常數 k 求出：a = √(k / 2De)。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num, TAU } = K, NA = 6.022e23;
  const M = { H2: ['H', 'H', 1, 74, 436, 575], Cl2: ['Cl', 'Cl', 1, 199, 243, 323], O2: ['O', 'O', 2, 121, 498, 1177], N2: ['N', 'N', 3, 110, 945, 2295], HCl: ['Cl', 'H', 1, 127, 431, 516], HF: ['F', 'H', 1, 92, 567, 966] };
  const NAME = { H2: '氫 H₂（單鍵）', Cl2: '氯 Cl₂（單鍵）', O2: '氧 O₂（雙鍵）', N2: '氮 N₂（參鍵）', HCl: '氯化氫 HCl（極性）', HF: '氟化氫 HF（極性更強）' };
  const par = k => { const [a, b, n, re, De, f] = M[k]; return { a, b, n, re, De, al: Math.sqrt(f / (2 * De * 1e3 / NA)) * 1e-12, dx: Math.abs(H.bySym[a].en - H.bySym[b].en) }; };
  const U = (q, r) => q.De * ((1 - Math.exp(-q.al * (r - q.re))) ** 2 - 1), dU = (q, r) => { const e = Math.exp(-q.al * (r - q.re)); return 2 * q.De * q.al * e * (1 - e); };

  K.define('covalent', {
    title: '共價鍵：為什麼兩個原子會停在固定距離', speed: 1, height: 540, phoneHeight: 960,
    copy: '兩個非金屬原子靠近時，電子同時被兩個原子核吸引，集中在中間把它們拉住，能量下降。靠得太近，兩個原子核互相排斥，能量又急速上升。<b>能量最低的距離就是鍵長</b>，要拆開所需的能量就是鍵能。',
    legend: [[C.a, '共用的電子'], [C.acc, '位能曲線'], [C.v, '最低點：鍵長'], [C.W, '互相排斥'], [C.f, '電子偏向的一端 δ−']],
    controls: [
      { id: 'mol', label: '分子', options: Object.entries(NAME) },
      { id: 'mode', label: '怎麼操作', options: [['hold', '用手固定距離'], ['free', '放手讓它振動']] },
      { id: 'r', label: '兩原子核的距離', min: 40, max: 420, step: 1, value: 300, fmt: v => `${v} pm` }
    ],
    presets: [['還很遠', { mol: 'H2', mode: 'hold', r: 300 }], ['剛好鍵長', { mol: 'H2', mode: 'hold', r: 74 }], ['靠太近', { mol: 'H2', mode: 'hold', r: 48 }], ['放手：振動', { mol: 'H2', mode: 'free', r: 130 }], ['氮的參鍵', { mol: 'N2', mode: 'hold', r: 110 }], ['極性鍵 HCl', { mol: 'HCl', mode: 'hold', r: 127 }], ['極性更強 HF', { mol: 'HF', mode: 'hold', r: 92 }]],
    checks: [['f', '顯示原子受的力', true]],
    note: `<p><strong>講法：</strong>從「還很遠」開始，慢慢把距離拉近，看右邊的點沿著曲線滑進低谷。谷底就是鍵長。再繼續拉近，曲線變得非常陡，這就是分子不會塌縮的原因。</p>
<p><strong>放手振動：</strong>分子其實一直在振動，鍵長只是平均位置附近。能量給得夠多（超過谷的深度），兩個原子就會飛走，鍵斷了。</p>
<p><strong>單鍵、雙鍵、參鍵：</strong>共用的電子對越多，鍵越短、越強。氮氣有參鍵，鍵能 945 kJ/mol，所以氮氣很不容易反應。</p>
<p><strong>極性：</strong>兩邊電負度不同時，共用電子偏向電負度大的一端，那端帶少量負電 δ−。差距很大時，電子幾乎整個過去，就接近離子鍵。</p>
<p><strong>簡化：</strong>曲線使用莫耳斯位能，由實測的鍵長、鍵能與振動力常數決定；振動速度為了看清楚放慢了約 10<sup>14</sup> 倍。</p>`,
    start: P => ({ r: P.r, v: 0 }),
    step(S, P, dt) {
      if (P.mode === 'hold') { S.r = P.r; S.v = 0; return; } const q = par(P.mol), k = 20 / (2 * q.De * q.al * q.al), n = 40, h = dt / n;
      for (let i = 0; i < n; i++) { S.v -= dU(q, S.r) * k * h; S.r += S.v * h; if (S.r > 420) { S.r = 420; S.v = 0; } }
    },
    badges(S, P) {
      const q = par(P.mol), u = U(q, S.r), ion = 1 - Math.exp(-q.dx * q.dx / 4);
      return [
        [`距離 ${num(S.r, 0)} pm`, Math.abs(S.r - q.re) < q.re * .03 ? '剛好是鍵長，能量最低' : S.r < q.re ? '太近：原子核互相排斥' : S.r > q.re * 2.6 ? '太遠：幾乎沒有作用' : '互相吸引'],
        [`位能 ${num(u, 0)} kJ/mol`, '以兩原子完全分開時為 0'],
        [`鍵長 ${q.re} pm，鍵能 ${q.De} kJ/mol`, `${['', '單鍵：共用 1 對電子', '雙鍵：共用 2 對電子', '參鍵：共用 3 對電子'][q.n]}`],
        [q.dx ? `電負度差 ${num(q.dx)}` : '電負度差 0', q.dx ? `極性共價鍵，離子性約 ${(ion * 100).toFixed(0)}%` : '非極性共價鍵，電子平均共用']
      ];
    },
    draw(g, S, P) {
      const { ctx, now } = g, [A, B, D] = H.areas(g, 330, 320, .52, .62), q = par(P.mol), r = S.r, cy = A.y + 16 + A.h * .46, cx = A.x + A.w / 2, s = Math.min((A.w - 40) / Math.max(400, r + 270), (A.h - 110) / 300), xa = cx - r * s / 2, xb = cx + r * s / 2;
      K.panel(ctx, A, '兩個原子與電子雲', C.soft); K.stage(ctx, A);
      const Ra = (45 + H.bySym[q.a].r * .95) * s, Rb = (45 + H.bySym[q.b].r * .95) * s, near = Math.exp(-Math.max(0, r / q.re - 1) * 1.9), shift = q.dx * .15; // 電子偏向 a（電負度大的一端）
      const blob = (x, y, rx, ry, al, col = '37,99,235') => { ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry); const f = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(${col},${al})`); f.addColorStop(.6, `rgba(${col},${al * .45})`); f.addColorStop(1, `rgba(${col},0)`); ctx.fillStyle = f; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore(); };
      blob(xa, cy, Ra * (1.15 + shift * near), Ra * (1.15 + shift * near), .42 + shift * near * .5); blob(xb, cy, Rb * (1.15 - shift * near), Rb * (1.15 - shift * near), .42 - shift * near * .6);
      blob(cx - shift * near * r * s * .8, cy, Math.max(20, r * s * .42), Math.min(Ra, Rb) * (.5 + .12 * q.n), near * (.38 + .1 * q.n));
      // 共用電子：在兩核之間來回的小點
      for (let i = 0; i < q.n * 2; i++) { const t = now * 2.4 + i * 2.1, w = near, bx = cx - shift * r * s * w * .9, x = bx * w + (i % 2 ? xb : xa) * (1 - w) + Math.cos(t) * 13 * s * (1.4 - w * .5) * 1.3, y = cy + (i - (q.n * 2 - 1) / 2) * 20 * s * 1.25 + Math.sin(t * 1.3) * 7 * s; H.ball(ctx, x, y, Math.max(4, 6 * s * 1.3), C.gold); }
      for (const [x, el, R] of [[xa, q.a, Ra], [xb, q.b, Rb]]) { H.ball(ctx, x, cy, Math.max(12, 24 * s), H.COLOR[el]); H.fml(ctx, el, x, cy, el === 'H' ? '#1f2933' : '#fff', { size: 14, align: 'center', halo: el === 'H' ? '#eef2f6' : '#1f2933' }); }
      if (q.dx && near > .4) { K.text(ctx, 'δ−', xa - Ra * .45, cy - Ra * .95, C.f, { bold: true, size: 18, align: 'center', halo: true }); K.text(ctx, 'δ+', xb + Rb * .45, cy - Ra * .95, C.a, { bold: true, size: 18, align: 'center', halo: true }); }
      if (P.f) { const f = dU(q, r), L = Math.sign(f) * Math.min(58, Math.abs(f) * 15) * (g.compact ? .7 : 1), y = cy + Math.max(Ra, Rb) * 1.05; if (Math.abs(L) > 5) { K.vec(g, xa, y, L, 0, f > 0 ? C.a : C.W); K.vec(g, xb, y, -L, 0, f > 0 ? C.a : C.W); K.text(ctx, f > 0 ? '互相吸引' : '互相排斥', cx, y + 17, f > 0 ? C.a : C.W, { bold: true, align: 'center', halo: true }); } }
      const y = A.y + A.h - 22; K.line(ctx, [[xa, y], [xb, y]], C.axis, 1.4); K.line(ctx, [[xa, y - 5], [xa, y + 5]], C.axis, 1.4); K.line(ctx, [[xb, y - 5], [xb, y + 5]], C.axis, 1.4); K.text(ctx, `${num(r, 0)} pm`, cx, y - 11, C.ink, { size: 13, bold: true, align: 'center', halo: C.soft });
      const lo = -q.De * 1.18, p = K.plot(ctx, B, { title: '位能曲線（kJ/mol）', x: [30, 430], y: [lo, q.De * .55], xt: '距離（pm）', left: 52 });
      p.fn(v => { const u = U(q, v); return u > q.De * 3 ? NaN : u; }, C.acc, 2.6); p.hl(-q.De, C.v, null); p.v(q.re, C.v); K.text(ctx, `鍵長 ${q.re}`, p.X(q.re) + 7, p.Y(-q.De) + 12, C.v, { size: 12, bold: true, halo: true });
      const ex = p.X(360); g.api.drawArrow(ctx, ex, p.Y(-q.De), ex, p.Y(0), C.E, 1); K.text(ctx, `鍵能 ${q.De}`, ex - 8, p.Y(-q.De / 2), C.E, { size: 13, bold: true, align: 'right', halo: true }); p.dot(r, Math.min(q.De * .54, U(q, r)), C.W, 7);
      K.bars(ctx, D, '各分子的鍵能（kJ/mol）', Object.entries(M).map(([k, v]) => [k, v[4], k === P.mol ? C.acc : '#94a3b8', String(v[4])]).map(q => (q[0] = q[0].replace('2', '₂'), q)), 1000);
    }
  });
})();
