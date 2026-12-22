// 氣體製備與收集：產量由限量反應物決定，V = n × 24.5 L/mol（25 °C、1 atm）。
// 收集方法依「會不會溶於水」與「比空氣重或輕」（空氣平均分子量 28.97）判斷。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, VM = 24500, BOT = 250;
  const X = {
    O2: { n: '氧氣 O₂', f: 'O2', M: 32, sol: '每 100 mL 水約溶 3 mL', s: 0, eq: '2H2O2 → 2H2O + O2', re: '雙氧水（3%）', un: 'mL', k: 20, mol: v => v * .88 / 1000 / 2, solid: ['二氧化錳（催化劑）', '#2b2b30'], liq: '#e3f1fa', rate: .22, col: 'rgba(255,255,255,.0)', test: '帶火星的線香伸進瓶中會重新燃起火焰。', best: 'water', prod: ['H2O2', 'H2O'] },
    H2: { n: '氫氣 H₂', f: 'H2', M: 2.016, sol: '每 100 mL 水約溶 2 mL', s: 0, eq: 'Zn + 2HCl → ZnCl2 + H2', re: '鋅粒（鹽酸過量）', un: 'g', k: .25, mol: v => v / 65.38, solid: ['鋅粒', '#8b98a8'], liq: '#eef6ee', rate: .16, test: '用小試管收集後點火，會聽到「噗」的爆鳴聲。大量氫氣不可點火。', best: 'water', prod: ['HCl', 'H2O'] },
    CO2: { n: '二氧化碳 CO₂', f: 'CO2', M: 44.01, sol: '每 100 mL 水約溶 88 mL', s: 1, eq: 'CaCO3 + 2HCl → CaCl2 + H2O + CO2', re: '大理石（鹽酸過量）', un: 'g', k: .4, mol: v => v / 100.09, solid: ['大理石（碳酸鈣）', '#e7e2d6'], liq: '#eef6ee', rate: .2, test: '通入澄清石灰水，會產生白色的碳酸鈣而變混濁；也能使火焰熄滅。', best: 'up', prod: ['HCl', 'H2O'] },
    NH3: { n: '氨氣 NH₃', f: 'NH3', M: 17.03, sol: '每 100 mL 水約溶 70 000 mL', s: 2, eq: '2NH4Cl + Ca(OH)2 → CaCl2 + 2H2O + 2NH3', re: '氯化銨（與熟石灰共熱）', un: 'g', k: .25, mol: v => v / 53.49, solid: ['氯化銨＋熟石灰', '#f1f1ee'], liq: null, heat: true, rate: .16, test: '濕潤的紅色石蕊試紙變成藍色；有刺鼻味。', best: 'down', prod: ['NH4^+', 'H2O'] }
  };
  const WAY = { water: '排水集氣法', up: '瓶口朝上（向上排空氣法）', down: '瓶口朝下（向下排空氣法）' };
  // 判斷：[合適程度 0 不行／1 勉強／2 很好, 原因, 實際能留住的比例]
  function judge(k, w) {
    const x = X[k]; if (w === 'water') return x.s === 0 ? [2, '幾乎不溶於水，收集到的氣體最純，也看得到收了多少。', 1] : x.s === 1 ? [1, '可以用，但有一部分會溶進水裡，收集到的比較少。', .8] : [0, '氨極易溶於水，收不到氣體，水還可能倒吸進熱的試管造成破裂。', .01];
    const r = x.M / 28.97; if (w === 'up') return r > 1.3 ? [2, '比空氣重很多，會沉在瓶底，把空氣由瓶口擠出去。', 1] : r > 1.05 ? [1, '只比空氣重一點點，可以用，但容易混入空氣，不如排水法純。', .8] : [0, '比空氣輕，會從朝上的瓶口跑掉。', .08];
    return r < .75 ? k === 'H2' ? [1, '比空氣輕很多，收得到，但混入空氣有爆炸危險，通常用排水法。', .85] : [2, '比空氣輕，會積在瓶子上方，把空氣由下方的瓶口擠出去。', 1] : [0, '比空氣重，會從朝下的瓶口流掉。', .08];
  }
  const amt = P => P.m * X[P.gas].k, Vmax = P => X[P.gas].mol(amt(P)) * VM;

  K.define('gasprep', {
    title: '氣體的製備與收集', speed: 1, height: 560, phoneHeight: 1040,
    copy: '用不同的藥品產生氣體，再選一種方法收集。先問兩個問題：<b>它會不會溶在水裡？它比空氣重還是輕？</b>選錯方法，氣體就會跑掉，可以故意選錯看看。',
    legend: [['#dc2f2f', '氧'], ['#94a3b8', '氫'], ['#3f4a5a', '碳'], ['#2f62d9', '氮'], [C.v, '收集到的氣體']],
    controls: [
      { id: 'gas', label: '要製造的氣體', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'way', label: '收集方法', options: Object.entries(WAY) },
      { id: 'm', label: '反應物用量', min: 1, max: 10, step: .5, value: 4, fmt: (v, P) => { const x = X[P.gas], a = amt(P); return `${num(a, x.un === 'g' ? 2 : 0)} ${x.un} ${x.re.split('（')[0]}`; } }
    ],
    presets: [['氧氣：排水法', { gas: 'O2', way: 'water', m: 4 }], ['氫氣：排水法', { gas: 'H2', way: 'water', m: 3 }], ['二氧化碳：瓶口朝上', { gas: 'CO2', way: 'up', m: 4 }], ['氨氣：瓶口朝下', { gas: 'NH3', way: 'down', m: 4 }], ['選錯：氨氣用排水法', { gas: 'NH3', way: 'water', m: 4 }], ['選錯：氫氣瓶口朝上', { gas: 'H2', way: 'up', m: 3 }]],
    checks: [['zoom', '顯示氣體分子', true]],
    note: `<p><strong>講法：</strong>先不要公布答案，讓學生從右上的比較圖判斷每種氣體該用哪個方法，再操作驗證。接著按兩個「選錯」的例子，看氣體怎麼跑掉。</p>
<p><strong>判斷順序：</strong>不太溶於水就優先用排水法，收集到的最純；會溶於水的，再看分子量和空氣（約 29）比較，重的瓶口朝上，輕的瓶口朝下。</p>
<p><strong>二氧化錳：</strong>它是催化劑，讓雙氧水分解變快，自己不會減少，所以產量只由雙氧水決定。</p>
<p><strong>第一瓶氣體：</strong>最先跑出來的是錐形瓶和管子裡原有的空氣，實驗時要先丟掉。</p>
<p><strong>安全：</strong>氫氣點火前一定要先檢驗純度；製氨要在通風處，試管口略朝下，避免冷凝水流回熱的管底。長頸漏斗要伸到液面下，氣體才不會從漏斗跑掉。</p>
<p><strong>簡化：</strong>產量以完全反應、25 °C、1 atm 計算；集氣瓶容量 ${BOT} mL。</p>`,
    start: () => ({ p: 0, W: null, g: [], b: [], next: 0 }),
    step(S, P, dt, now) {
      const x = X[P.gas], j = judge(P.gas, P.way); S.now = now; if (now > 1) S.p += (1 - S.p) * x.rate * dt; const act = now > 1 && S.p < .985;
      if (act && now > S.next) { S.next = now + .16; S.b.push({ s: 0, r: Math.random() }); if (S.b.length > 60) S.b.shift(); }
      for (const b of S.b) b.s += dt * .3; S.b = S.b.filter(b => b.s < 1.15);
      const want = Math.min(26, Math.round(26 * Math.min(1, S.p * Vmax(P) * j[2] / BOT))); while (S.g.length < want) S.g.push({ x: Math.random(), y: Math.random(), a: Math.random() * 6, vx: (Math.random() - .5), vy: (Math.random() - .5) }); for (const m of S.g) { m.x += m.vx * dt * .55; m.y += m.vy * dt * .55; m.a += m.vx * dt * 5; if (m.x < 0 || m.x > 1) { m.vx *= -1; m.x = Math.max(0, Math.min(1, m.x)); } if (m.y < 0 || m.y > 1) { m.vy *= -1; m.y = Math.max(0, Math.min(1, m.y)); } }
    },
    badges(S, P) {
      const x = X[P.gas], j = judge(P.gas, P.way), V = S.p * Vmax(P), got = Math.min(BOT, V * j[2]), r = x.M / 28.97; return [[`已產生 ${num(V, 0)} mL`, `最多 ${num(Vmax(P), 0)} mL（${num(x.mol(amt(P)) * 1000, 1)} mmol）`], [`${['方法不合適', '可以，但不是最好', '方法合適'][j[0]]}`, `${WAY[P.way].split('（')[0]}`, j[0] === 0], [`收集到 ${num(got, 0)} mL`, got >= BOT - .5 ? `${BOT} mL 的集氣瓶已收滿` : `集氣瓶容量 ${BOT} mL`], [`密度是空氣的 ${num(r, 2)} 倍`, `分子量 ${num(x.M, x.M < 3 ? 1 : 0)}，空氣約 29`]];
    },
    draw(g, S, P) {
      const { ctx, compact } = g, [A, B, D] = H.areas(g, 420, 290, .6, .5), x = X[P.gas], now = S.now || 0, j = judge(P.gas, P.way), act = now > 1 && S.p < .985; K.panel(ctx, A, '', C.soft); H.fml(ctx, x.eq, A.x + 12, A.y + 17, C.ink, { size: compact ? 13 : 16 }); K.stage(ctx, A);
      const u = Math.min(A.w / 100, (A.h - 40) / 66), ox = A.x + (A.w - 100 * u) / 2, oy = A.y + 34 + (A.h - 40 - 66 * u) / 2, X0 = v => ox + v * u, Y0 = v => oy + v * u, glass = '#64748b', Lw = 2.4, rand = i => (i * .618 + .13) % 1; K.line(ctx, [[A.x + 8, Y0(62)], [A.x + A.w - 8, Y0(62)]], '#a8b3c2', 2);
      let start; // 導管起點
      if (x.heat) { // 傾斜試管＋火焰
        ctx.save(); ctx.translate(X0(20), Y0(26)); ctx.rotate(.16); ctx.strokeStyle = glass; ctx.lineWidth = Lw; ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.roundRect(-15 * u, -4 * u, 32 * u, 8 * u, [4 * u, 0, 0, 4 * u]); ctx.fill(); ctx.stroke(); ctx.fillStyle = x.solid[1]; ctx.strokeStyle = '#a8a29e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(-6 * u, 2 * u, 8 * u, 1.9 * u, 0, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#7c5a3a'; ctx.fillRect(16 * u, -4.4 * u, 3.4 * u, 8.8 * u); ctx.restore(); start = [X0(39), Y0(29.4)];
        for (let i = 0; i < 3; i++) { const fx = X0(11 + i * 3), h = (9 + 2 * Math.sin(now * 12 + i * 2)) * u; ctx.save(); ctx.fillStyle = i === 1 ? '#f59e0b' : '#ea580c'; ctx.beginPath(); ctx.moveTo(fx - 1.9 * u, Y0(45)); ctx.quadraticCurveTo(fx - 2 * u, Y0(45) - h * .6, fx, Y0(45) - h); ctx.quadraticCurveTo(fx + 2 * u, Y0(45) - h * .6, fx + 1.9 * u, Y0(45)); ctx.fill(); ctx.restore(); } ctx.save(); ctx.fillStyle = '#94a3b8'; ctx.beginPath(); ctx.moveTo(X0(11), Y0(46)); ctx.lineTo(X0(17), Y0(46)); ctx.lineTo(X0(20), Y0(62)); ctx.lineTo(X0(8), Y0(62)); ctx.fill(); ctx.restore(); K.line(ctx, [[X0(29), Y0(28)], [X0(29), Y0(62)]], glass, 3);
        K.text(ctx, x.solid[0], X0(3), Y0(13), C.ink, { size: 13, bold: true, halo: true });
      } else { // 錐形瓶＋長頸漏斗
        ctx.save(); ctx.beginPath(); ctx.moveTo(X0(17), Y0(26)); ctx.lineTo(X0(17), Y0(36)); ctx.lineTo(X0(6), Y0(59)); ctx.quadraticCurveTo(X0(5), Y0(61.5), X0(8), Y0(61.5)); ctx.lineTo(X0(38), Y0(61.5)); ctx.quadraticCurveTo(X0(41), Y0(61.5), X0(40), Y0(59)); ctx.lineTo(X0(29), Y0(36)); ctx.lineTo(X0(29), Y0(26)); ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fill(); ctx.save(); ctx.clip(); ctx.fillStyle = K.mix(x.liq, '#7fb2d6', .25); ctx.fillRect(X0(0), Y0(48), 50 * u, 20 * u); ctx.restore(); ctx.strokeStyle = glass; ctx.lineWidth = Lw; ctx.stroke(); ctx.fillStyle = '#7c5a3a'; ctx.fillRect(X0(16.4), Y0(24), 13.2 * u, 4.6 * u); ctx.restore();
        K.line(ctx, [[X0(20), Y0(12)], [X0(20), Y0(56)]], glass, 3.2); ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.strokeStyle = glass; ctx.lineWidth = Lw; ctx.beginPath(); ctx.moveTo(X0(15), Y0(5)); ctx.lineTo(X0(25), Y0(5)); ctx.lineTo(X0(20.4), Y0(13)); ctx.lineTo(X0(19.6), Y0(13)); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); start = [X0(26), Y0(30)];
        const left = P.gas === 'O2' ? 1 : 1 - S.p * .8; for (let i = 0; i < 9; i++) { const r = (P.gas === 'O2' ? .9 : 1.9) * u * Math.cbrt(left); ctx.save(); ctx.fillStyle = x.solid[1]; ctx.strokeStyle = '#475569'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(X0(11 + i * 3), Y0(60.6) - r * .9, r * 1.15, r, i, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
        if (act) for (let i = 0; i < 16; i++) { const t = (now * (.5 + rand(i) * .4) + rand(i * 3)) % 1; ctx.save(); ctx.strokeStyle = '#5b87ab'; ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(X0(11 + 25 * rand(i * 7)), Y0(59 - t * 11), (.45 + rand(i) * .7) * u, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
        K.text(ctx, P.gas === 'O2' ? '雙氧水' : '稀鹽酸', X0(13.5), Y0(8), C.a, { size: 13, bold: true, halo: true, align: 'right' }); K.text(ctx, x.solid[0], X0(23), Y0(57), C.ink, { size: 12, bold: true, align: 'center', halo: true });
      }
      // 收集裝置
      const V = Math.min(1, S.p * Vmax(P) * j[2] / BOT), cx = X0(76), bw = 17 * u; let path, box;
      if (P.way === 'water') {
        ctx.save(); ctx.fillStyle = '#cfe6f5'; ctx.fillRect(X0(56), Y0(44), 42 * u, 17.5 * u); ctx.restore(); K.line(ctx, [[X0(56), Y0(38)], [X0(56), Y0(61.5)], [X0(98), Y0(61.5)], [X0(98), Y0(38)]], glass, Lw); const t = Y0(12), b = Y0(52), lv = t + (b - t) * V * .93; ctx.save(); ctx.fillStyle = '#b9dcf1'; ctx.fillRect(cx - bw / 2, lv, bw, b - lv); ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(cx - bw / 2, t, bw, lv - t); ctx.restore(); K.line(ctx, [[cx - bw / 2, b], [cx - bw / 2, t + 8], [cx - bw / 2 + 8, t], [cx + bw / 2 - 8, t], [cx + bw / 2, t + 8], [cx + bw / 2, b]], glass, Lw + .4); box = [cx - bw / 2, t, bw, lv - t]; path = [start, [start[0], Y0(20)], [X0(51), Y0(20)], [X0(51), Y0(33)], [X0(60), Y0(33)], [X0(60), Y0(57)], [cx, Y0(57)], [cx, Y0(51)]]; if (x.heat) path[1] = [X0(51), start[1]], path[2] = [X0(51), start[1] + 1];
      } else {
        const up = P.way === 'up', t = Y0(16), b = Y0(up ? 61.5 : 54); K.line(ctx, up ? [[cx - bw / 2, t], [cx - bw / 2, b], [cx + bw / 2, b], [cx + bw / 2, t]] : [[cx - bw / 2, b], [cx - bw / 2, t], [cx + bw / 2, t], [cx + bw / 2, b]], glass, Lw + .4); const h = b - t; box = up ? [cx - bw / 2, b - h * V, bw, h * V] : [cx - bw / 2, t, bw, h * V]; ctx.save(); ctx.fillStyle = 'rgba(21,128,61,.13)'; ctx.fillRect(...box); ctx.restore(); const px = cx - 4 * u; path = up ? [start, [start[0], Y0(9)], [px, Y0(9)], [px, Y0(56)]] : [start, [start[0], Y0(20)], [X0(51), Y0(20)], [X0(51), Y0(59)], [px, Y0(59)], [px, Y0(22)]]; if (x.heat) path = up ? [start, [X0(51), start[1]], [X0(51), Y0(9)], [px, Y0(9)], [px, Y0(56)]] : [start, [X0(51), start[1]], [X0(51), Y0(59)], [px, Y0(59)], [px, Y0(22)]]; if (j[0] === 0 && act) for (let i = 0; i < 7; i++) { const t2 = (now * .5 + rand(i)) % 1, y = up ? t - t2 * 9 * u : b + t2 * 6 * u; H.mol(ctx, x.f, cx + (rand(i * 5) - .5) * bw * (1 + t2 * 1.4), y, i + now, 6.5, { alpha: 1 - t2 }); }
      }
      K.line(ctx, path, glass, 7); K.line(ctx, path, '#f1f5f9', 3.4); const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), T = seg.reduce((a, b) => a + b, 0); for (const b of S.b) if (b.s < 1) { let s = b.s * T, k = 0; while (k < seg.length - 1 && s > seg[k]) s -= seg[k++]; const p = path[k], q = path[k + 1], z = s / seg[k]; H.ball(ctx, p[0] + (q[0] - p[0]) * z, p[1] + (q[1] - p[1]) * z, 3, C.v); }
      if (P.way === 'water') for (const b of S.b) if (b.s >= 1 || (act && b.s > .8)) { const t = ((b.s * 6.6) % 1), y = Y0(50) - t * (Y0(50) - Math.min(Y0(48), box[1] + box[3])); ctx.save(); ctx.globalAlpha = j[2] < .1 ? Math.max(0, 1 - t * 2.4) : 1; ctx.strokeStyle = '#5b87ab'; ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(cx + (b.r - .5) * bw * .6, y, 1.3 * u, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); }
      if (P.zoom && box[3] > 12) { const k = compact ? 5 : 8, m = k * 1.8; for (const q of S.g) H.mol(ctx, x.f, box[0] + m + q.x * (box[2] - 2 * m), box[1] + Math.min(m, box[3] / 2) + q.y * Math.max(0, box[3] - 2 * m), q.a, k); }
      K.text(ctx, WAY[P.way].split('（')[0] === '排水集氣法' ? '排水集氣法' : P.way === 'up' ? '瓶口朝上' : '瓶口朝下', X0(98), Y0(3), C.ink, { size: 14, bold: true, align: 'right', halo: true });
      // 判斷圖：密度比較
      K.panel(ctx, B, '怎麼選收集方法'); const y0 = B.y + 58, L = B.x + 26, R = B.x + B.w - 26, Z = v => L + v / 48 * (R - L); K.line(ctx, [[L, y0], [R, y0]], C.axis, 2); K.line(ctx, [[Z(28.97), y0 - 12], [Z(28.97), y0 + 12]], C.ink, 2.4); K.text(ctx, '空氣 29', Z(28.97), y0 - 21, C.ink, { size: 12, bold: true, align: 'center' }); for (const [k, v] of Object.entries(X)) { const on = k === P.gas; H.ball(ctx, Z(v.M), y0, on ? 9 : 6, on ? C.v : '#94a3b8'); H.fml(ctx, v.f, Z(v.M), y0 + 20, on ? C.v : C.muted, { size: 13, align: 'center', bold: on }); } K.text(ctx, '← 比空氣輕：瓶口朝下', L - 8, y0 + 42, C.muted, { size: 12 }); K.text(ctx, '比空氣重：瓶口朝上 →', R + 8, y0 + 42, C.muted, { size: 12, align: 'right' });
      const yy = y0 + 72; K.text(ctx, '溶解度', B.x + 14, yy, C.a, { bold: true }); K.text(ctx, x.sol, B.x + 68, yy, C.ink, { size: 13 }); K.text(ctx, ['不行', '勉強', '合適'][j[0]], B.x + 14, yy + 28, [C.W, C.gold, C.v][j[0]], { bold: true, size: 15 }); H.para(ctx, j[1], B.x + 58, yy + 28, B.w - 70, { size: 13, lh: 20 });
      const tm = Math.max(24, now * 1.05), vm = Math.max(BOT * 1.15, Vmax(P) * 1.1), DW = { x: D.x, y: D.y, w: D.w, h: D.h - 58 }; K.panel(ctx, D, ''); const p = K.plot(ctx, DW, { title: '產生的氣體體積（mL）', x: [0, tm], y: [0, vm], xt: '時間', left: 46 }); p.fn(t => t < 1 ? 0 : Vmax(P) * (1 - Math.exp(-x.rate * (t - 1))), C.v, 2.4, null, 0, Math.min(tm, now)); p.hl(Vmax(P), C.axis, '反應物用完'); p.hl(BOT, C.a, '集氣瓶容量', [3, 5]); p.dot(now, Vmax(P) * S.p, C.v, 6);
      K.text(ctx, '檢驗', D.x + 14, D.y + D.h - 40, C.f, { bold: true, size: 13 }); H.para(ctx, x.test, D.x + 50, D.y + D.h - 40, D.w - 62, { size: 13, lh: 20 });
    }
  });
})();
