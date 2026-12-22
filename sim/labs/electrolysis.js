// 電解與電鍍：外加電源把離子推向兩極，迫使反應進行。法拉第定律 n = It/(zF)，F = 96485 C/mol。
// 氣體體積以 25 °C、1 atm 的 24.5 L/mol 計算，假設電流效率 100%，不計氣體溶解。動畫 1 秒 = 實際 1 分鐘。
(() => {
  const K = window.SIM_KIT, H = window.SIM_CHEM, { C, num } = K, F = 96485, VM = 24500, TMAX = 60;
  // cat／ano：[產物, 每 mol 產物的電子數, 半反應, 種類 gas|solid|dissolve|liquid, 顏色, 摩爾質量]；ions：[離子, 個數]
  const X = {
    water: { n: '水（加硫酸鈉幫助導電）', cat: ['H2', 2, '2H2O + 2e^- → H2 + 2OH^-', 'gas', '#e8eef5', 2.016], ano: ['O2', 4, '2H2O → O2 + 4H^+ + 4e^-', 'gas', '#fde2e2', 32], ions: [['Na^+', 7], ['SO4^2-', 4]], tint: '#e4f1f9', all: '2H2O → 2H2 + O2', say: '氫氣和氧氣的體積比是 2：1，正好對應水分子裡氫和氧的原子數比。硫酸鈉只負責導電，本身沒有減少。純水的離子太少，幾乎不導電。' },
    brine: { n: '濃食鹽水', cat: ['H2', 2, '2H2O + 2e^- → H2 + 2OH^-', 'gas', '#e8eef5', 2.016], ano: ['Cl2', 2, '2Cl^- → Cl2 + 2e^-', 'gas', '#d9f0a8', 70.9], ions: [['Na^+', 8], ['Cl^-', 8]], tint: '#e4f1f9', all: '2NaCl + 2H2O → H2 + Cl2 + 2NaOH', say: '負極產生氫氣，正極產生黃綠色、有毒的氯氣，溶液留下氫氧化鈉。這就是工業上的「鹼氯工業」。Na^+ 太難還原，所以是水得到電子。' },
    CuCl2: { n: '氯化銅溶液', cat: ['Cu', 2, 'Cu^2+ + 2e^- → Cu', 'solid', '#b5651d', 63.55], ano: ['Cl2', 2, '2Cl^- → Cl2 + 2e^-', 'gas', '#d9f0a8', 70.9], ions: [['Cu^2+', 6], ['Cl^-', 11]], tint: '#bfe0ee', all: 'CuCl2 → Cu + Cl2', say: '負極長出紅棕色的銅，正極冒出氯氣，溶液的藍綠色越來越淡，因為 Cu^2+ 一直減少。' },
    plate: { n: '硫酸銅＋銅片（電鍍）', cat: ['Cu', 2, 'Cu^2+ + 2e^- → Cu', 'solid', '#b5651d', 63.55], ano: ['Cu', 2, 'Cu → Cu^2+ + 2e^-', 'dissolve', '#b5651d', 63.55], ions: [['Cu^2+', 7], ['SO4^2-', 7]], tint: '#a9d3ef', all: '銅由正極搬到負極', say: '正極的銅片溶解多少，負極就鍍上多少，所以溶液的藍色不變。把要鍍的物品放在負極，就是電鍍；用不純的銅當正極，就是電解精煉。' },
    melt: { n: '熔融氯化鈉（約 800 °C）', cat: ['Na', 1, 'Na^+ + e^- → Na', 'liquid', '#b9c0ca', 22.99], ano: ['Cl2', 2, '2Cl^- → Cl2 + 2e^-', 'gas', '#d9f0a8', 70.9], ions: [['Na^+', 11], ['Cl^-', 11]], tint: '#fbe3c6', all: '2NaCl → 2Na + Cl2', say: '沒有水，Na^+ 才有機會得到電子變成金屬鈉。活性很大的金屬，像鈉、鎂、鋁，工業上都要靠電解熔融的鹽類製造。' }
  };
  const COLI = { 'Na^+': '#7c4ddb', 'Cl^-': '#1f9d55', 'Cu^2+': '#1d6fd1' }, RI = { 'Na^+': 2.4, 'Cl^-': 3, 'Cu^2+': 2.6, 'SO4^2-': 3.4, 'OH^-': 2.3, 'H3O^+': 2.5 };
  const mol = (p, Q) => Q / (p[1] * F), qty = (p, Q) => p[3] === 'gas' ? [mol(p, Q) * VM, 'mL'] : [mol(p, Q) * p[5], 'g'], act = p => p[3] === 'dissolve' ? '溶解' : '產生';
  const add = (W, k, c) => H.add(W, { kind: k, q: k.endsWith('+') ? 1 : -1, r: RI[k], m: 1.6, ...c });
  const EL = 17; // 電極離左右邊的距離（格）

  K.define('electrolysis', {
    title: '電解與電鍍', speed: 1, height: 560, phoneHeight: 1020,
    copy: '電池是化學反應推動電子；電解剛好相反，<b>用電源硬把電子推進去</b>，讓原本不會自己發生的反應發生。正離子往負極移動並得到電子，負離子往正極移動並放出電子。',
    legend: [[C.a, '負極（得到電子，還原）'], [C.W, '正極（放出電子，氧化）'], [C.gold, '電子']],
    controls: [
      { id: 'sys', label: '電解什麼', options: Object.entries(X).map(([k, v]) => [k, v.n]) },
      { id: 'I', label: '電流', min: 0, max: 5, step: .1, value: 1, fmt: v => v ? `${v.toFixed(1)} A` : '0 A（關閉電源）', live: true }
    ],
    presets: [['電解水 2：1', { sys: 'water', I: 1 }], ['電流加倍', { sys: 'water', I: 2 }], ['食鹽水', { sys: 'brine', I: 1.5 }], ['氯化銅', { sys: 'CuCl2', I: 2 }], ['鍍銅', { sys: 'plate', I: 2 }], ['熔融食鹽製鈉', { sys: 'melt', I: 2 }]],
    checks: [['name', '標出半反應', true]],
    note: `<p><strong>講法：</strong>先看「電解水」，請學生比較兩邊的氣體體積，2：1 的比例直接說明水是 H<sub>2</sub>O。再按「電流加倍」，同樣的時間產物也加倍，因為產物的量只看<b>通過了多少電子</b>。</p>
<p><strong>法拉第定律：</strong>產物的莫耳數 = 電流 × 時間 ÷（每莫耳產物需要的電子莫耳數 × 96485）。右上圖兩條都是通過原點的直線。</p>
<p><strong>水溶液和熔融鹽不同：</strong>比較「食鹽水」和「熔融食鹽」。有水時，水比 Na<sup>+</sup> 容易得到電子，所以得到氫氣而不是鈉。</p>
<p><strong>正負極的名稱：</strong>電解時，接電源負極的那端發生還原（陰極），接正極的那端發生氧化（陽極）。氧化一定在陽極，這點和電池相同。</p>
<p><strong>安全：</strong>氯氣有毒，實際示範要在通風處並只用很小的電流。</p>
<p><strong>簡化：</strong>動畫 1 秒代表實際 1 分鐘；體積以 25 °C、1 atm 計算，沒有考慮氣體溶在水中。濃食鹽水的正極其實會混有少量氧氣。</p>`,
    start(P) { const W = H.world(), x = X[P.sys], k = W.k < 1 ? .65 : 1; for (const [i, n] of x.ions) for (let j = 0; j < Math.max(2, Math.round(n * k)); j++) add(W, i, H.scatter(W, RI[i], [EL + 4, 18, W.w - EL - 4, W.h], 50)); return { W, Q: 0, min: 0, bub: [], c: 0, a: 0, fx: [] }; },
    step(S, P, dt, now) {
      const W = S.W, x = X[P.sys], L = EL + 2.5, R = W.w - EL - 2.5; S.now = now; const run = S.min < TMAX ? P.I : 0; if (run) { S.min = Math.min(TMAX, S.min + dt); S.Q += P.I * dt * 60; }
      H.step(W, dt, { T: 100, g: 3, k: 600, range: 5, box: () => [EL + 1, 17, W.w - EL - 1, W.h], pair: (a, b, dx, dy, d) => { const f = -a.q * b.q * 26 / d; a.fx += f * dx / d; a.fy += f * dy / d; b.fx -= f * dx / d; b.fy -= f * dy / d; if ((a.kind === 'OH^-' && b.kind === 'H3O^+') || (a.kind === 'H3O^+' && b.kind === 'OH^-')) if (d < 6) a.gone = b.gone = true; }, each: p => { p.fx -= Math.sign(run) * p.q * (16 + 9 * run) * (P.sys === 'melt' || x.cat[2].startsWith(p.kind) || x.ano[2].includes(p.kind) || p.r < 2.4 ? 1 : .3); } }); // 負極在左
      W.p = W.p.filter(p => !p.gone);
      const rate = .35 + run * .55, hydro = x.cat[2].includes('H2O'), acid = x.ano[2].includes('H2O'); if (!run) return bubbles(S, dt);
      const take = (k, x0) => { const l = W.p.filter(p => p.kind === k); if (!l.length) return null; const p = l.reduce((a, b) => Math.abs(b.x - x0) < Math.abs(a.x - x0) ? b : a); return Math.abs(p.x - x0) < 9 ? p : null; }, back = (k, box) => add(W, k, H.scatter(W, RI[k], box, 40)), mid = [W.w * .4, 18, W.w * .6, W.h];
      S.c += dt * rate; if (S.c > 1) { S.c = 0; const y = 24 + Math.random() * (W.h - 32); if (x.cat[3] === 'gas') { S.bub.push({ m: x.cat[0], x: EL - .5 + (Math.random() - .5) * 3, y, s: 0 }); if (hydro && W.p.filter(p => p.kind === 'OH^-').length < 7) add(W, 'OH^-', { x: L + 2, y, vx: 10 }); } else { const k = x.ions[0][0], p = take(k, L); if (p) { S.fx.push([p.x, p.y, now, C.a]); W.p.splice(W.p.indexOf(p), 1); if (x.ano[3] !== 'dissolve') back(k, mid); } else S.c = .8; } }
      S.a += dt * rate * (P.sys === 'water' ? .5 : 1); if (S.a > 1) { S.a = 0; const y = 24 + Math.random() * (W.h - 32); if (x.ano[3] === 'dissolve') { const n = W.p.filter(p => p.kind === 'Cu^2+').length; if (n < Math.max(2, Math.round(7 * (W.k < 1 ? .65 : 1)))) { add(W, 'Cu^2+', { x: R - 2, y, vx: -12 }); S.fx.push([R - 2, y, now, C.W]); } } else { const cl = x.ano[0] === 'Cl2'; if (cl) { const p = take('Cl^-', R); if (!p) { S.a = .8; return bubbles(S, dt); } S.fx.push([p.x, p.y, now, C.W]); W.p.splice(W.p.indexOf(p), 1); back('Cl^-', mid); } S.bub.push({ m: x.ano[0], x: W.w - EL + .5 + (Math.random() - .5) * 3, y, s: 1 }); if (acid && W.p.filter(p => p.kind === 'H3O^+').length < 7) add(W, 'H3O^+', { x: R - 2, y, vx: -10 }); } }
      bubbles(S, dt);
    },
    badges(S, P) {
      const x = X[P.sys], a = qty(x.cat, S.Q), b = qty(x.ano, S.Q), f = (p, [v, u]) => `${num(v, v < 10 ? 2 : 1)} ${u}`; return [[`已通電 ${num(S.min, 1)} 分鐘`, `電量 ${num(S.Q, 0)} C ＝ ${num(S.Q / F * 1000, 1)} mmol 電子`], [`負極${act(x.cat)} ${H.html(x.cat[0])} ${f(x.cat, a)}`, '得到電子（還原）'], [`正極${act(x.ano)} ${H.html(x.ano[0])} ${f(x.ano, b)}`, '放出電子（氧化）'], P.sys === 'water' ? ['體積比 2：1', '氫氣是氧氣的兩倍'] : S.min >= TMAX ? ['已達 60 分鐘', '按重設重新開始'] : ['動畫 1 秒＝1 分鐘', P.I ? `電流 ${num(P.I, 1)} A` : '電源已關閉']];
    },
    draw(g, S, P) {
      const { ctx, compact } = g, [A, B, D] = H.areas(g, 430, 270, .58, .5), x = X[P.sys], W = S.W, now = S.now || 0, on = P.I > 0 && S.min < TMAX; K.panel(ctx, A, x.n, C.soft); K.stage(ctx, A);
      const f = H.fit(W, A, 68), top = f.Y(16), x0 = f.X(EL - 8), x1 = f.X(W.w - EL + 8), y1 = f.oy + W.h * f.s, eL = f.X(EL - 1), eR = f.X(W.w - EL + 1), ew = 2.6 * f.s; ctx.save(); let tint = x.tint; if (P.sys === 'CuCl2') tint = K.mix('#5bb3d6', '#e4f1f9', Math.min(1, .2 + S.min / TMAX * .8)); ctx.fillStyle = tint; ctx.fillRect(x0, top, x1 - x0, y1 - top); ctx.restore(); K.line(ctx, [[x0, top - 14], [x0, y1], [x1, y1], [x1, top - 14]], '#64748b', 2.6);
      // 收集氣體的試管
      const tube = (cx, p, Q) => { const w = 9 * f.s, ty = f.oy + 1, hh = f.Y(30) - ty, V = qty(p, Q)[0], full = VM * TMAX * 60 * 5 / (2 * F) * .28, k = Math.min(1, V / full); ctx.save(); ctx.fillStyle = K.mix(typeof tint === 'string' && tint[0] === '#' ? tint : '#d3eaf4', '#ffffff', .2); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx - w / 2, ty, w, hh, [w / 2, w / 2, 0, 0]); ctx.fill(); ctx.clip(); ctx.fillStyle = p[4]; ctx.fillRect(cx - w / 2, ty, w, hh * .86 * k); ctx.restore(); ctx.save(); ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(cx - w / 2, ty, w, hh, [w / 2, w / 2, 0, 0]); ctx.stroke(); ctx.restore(); const right = cx > (x0 + x1) / 2; H.fml(ctx, p[0], cx + (right ? -1 : 1) * (w / 2 + 6), ty + 16, C.ink, { size: 14, align: right ? 'right' : 'left', halo: true }); K.text(ctx, `${num(V, V < 10 ? 1 : 0)} mL`, cx + (right ? -1 : 1) * (w / 2 + 6), ty + 34, C.ink, { size: 12, align: right ? 'right' : 'left', halo: true }); };
      const gL = x.cat[3] === 'gas', gR = x.ano[3] === 'gas'; if (gL) tube(eL, x.cat, S.Q); if (gR) tube(eR, x.ano, S.Q);
      // 電極
      const grow = Math.min(1, S.Q / 9000), pole = (cx, p, gas) => { const y0 = gas ? f.Y(22) : f.Y(9), y2 = y1 - 4 * f.s, w = p[3] === 'dissolve' ? ew * (1.8 - grow * .9) : ew; ctx.save(); if (p[3] === 'solid' || p[3] === 'liquid') { ctx.fillStyle = p[4]; const e = grow * 2.6 * f.s; for (let i = 0; i < 22; i++) { const y = top + 6 + (y2 - top - 8) * i / 21; ctx.beginPath(); ctx.arc(cx + (i % 2 ? 1 : -1) * w / 2, y, 1 + e * (.6 + .4 * Math.sin(i * 2.3)), 0, K.TAU); ctx.fill(); } } ctx.fillStyle = p[3] === 'dissolve' || P.sys === 'plate' ? '#b5651d' : '#475569'; ctx.fillRect(cx - w / 2, y0, w, y2 - y0); ctx.restore(); }; pole(eL, x.cat, gL); pole(eR, x.ano, gR);
      // 電源與導線：由下方繞到電極
      const by = A.y + 46, bx = (x0 + x1) / 2, oL = x0 - 9, oR = x1 + 9, low = y1 - 7 * f.s, wL = gL ? [[eL, low], [oL, low], [oL, by], [bx - 26, by]] : [[eL, f.Y(9)], [eL, by], [bx - 26, by]], wR = gR ? [[eR, low], [oR, low], [oR, by], [bx + 26, by]] : [[eR, f.Y(9)], [eR, by], [bx + 26, by]]; K.line(ctx, wL, '#475569', 2.4); K.line(ctx, wR, '#475569', 2.4);
      const run = (pts, d) => { const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), T = seg.reduce((a, b) => a + b, 0); for (let i = 0; i < 7; i++) { let s = ((i / 7 + (on ? now * .16 * Math.sqrt(P.I) : 0)) % 1), k = 0; s = (d > 0 ? s : 1 - s) * T; while (k < seg.length - 1 && s > seg[k]) s -= seg[k++]; const a = pts[k], b = pts[k + 1], q = s / seg[k]; H.ball(ctx, a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, 3.6, C.gold); } }; run(wL, -1); run(wR, 1);
      ctx.save(); ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.roundRect(bx - 34, by - 14, 68, 28, 6); ctx.fill(); ctx.restore(); K.text(ctx, '−', bx - 23, by, '#93c5fd', { size: 18, bold: true, align: 'center' }); K.text(ctx, '電源', bx, by, '#fff', { size: 13, bold: true, align: 'center' }); K.text(ctx, '+', bx + 23, by, '#fda4af', { size: 18, bold: true, align: 'center' });
      for (const p of W.p) { const X0 = f.X(p.x), Y0 = f.Y(p.y), r = p.r * f.s; if (COLI[p.kind]) H.ion(ctx, X0, Y0, r, r > 9 ? p.kind : '', COLI[p.kind]); else { H.mol(ctx, p.kind, X0, Y0, p.a, f.A * .85); if (r > 10) H.fml(ctx, p.kind === 'H3O^+' ? 'H^+' : p.kind, X0, Y0, p.q > 0 ? '#fecdd3' : '#dbeafe', { size: 12, align: 'center', halo: '#1f2933', free: true }); } }
      for (const b of S.bub) { const X0 = f.X(b.x), Y0 = f.Y(b.y); ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.strokeStyle = '#94a3b8'; ctx.beginPath(); ctx.arc(X0, Y0, 2.5 * f.s, 0, K.TAU); ctx.fill(); ctx.stroke(); ctx.restore(); H.mol(ctx, b.m, X0, Y0, b.y * .3, f.A * (b.m === 'Cl2' ? .6 : .85)); }
      for (const [x2, y, t, c] of S.fx) { const k = now - t; if (k < .8) { ctx.save(); ctx.globalAlpha = 1 - k / .8; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.X(x2), f.Y(y), (3 + k * 5) * f.s, 0, K.TAU); ctx.stroke(); ctx.restore(); } } if (S.fx.length > 30) S.fx.splice(0, 15);
      K.text(ctx, '負極', eL, y1 - 9, '#fff', { bold: true, align: 'center', halo: C.a, size: 13 }); K.text(ctx, '正極', eR, y1 - 9, '#fff', { bold: true, align: 'center', halo: C.W, size: 13 });

      const u = [qty(x.cat, 1)[1], qty(x.ano, 1)[1]], mixU = u[0] !== u[1], Qm = Math.max(3600, S.Q * 1.1), val = p => mixU ? mol(p, Qm) * 1000 : qty(p, Qm)[0], p = K.plot(ctx, B, { title: mixU ? '產物的量與電量（mmol）' : `產物的量與電量（${u[0]}）`, x: [0, Qm], y: [0, Math.max(val(x.cat), val(x.ano)) * 1.15], xt: '電量（C）', left: 46 }), same = Math.abs(val(x.cat) / val(x.ano) - 1) < .01; p.pts([[0, 0], [Qm, val(x.cat)]], C.a, 2.4); p.pts([[0, 0], [Qm, val(x.ano)]], C.W, 2.4, same ? [8, 7] : null); p.dot(S.Q, val(x.cat) * S.Q / Qm, C.a, 6); if (!same) p.dot(S.Q, val(x.ano) * S.Q / Qm, C.W, 6);
      if (same) H.fml(ctx, `${x.cat[0]} 與 ${x.ano[0]} 相同`, p.L + 14, p.T + 12, C.ink, { size: 13 }); else { H.fml(ctx, `負極 ${x.cat[0]}`, p.X(Qm * .56), p.Y(val(x.cat) * .56) - 15, C.a, { size: 13, align: 'right', halo: true }); H.fml(ctx, `正極 ${x.ano[0]}`, p.X(Qm * .62), p.Y(val(x.ano) * .62) + 16, C.W, { size: 13, halo: true }); }
      K.panel(ctx, D, '兩極的反應'); let y = D.y + 42; const z = compact ? 13 : 14; if (P.name) { K.text(ctx, '負極', D.x + 14, y, C.a, { bold: true, size: z }); H.fml(ctx, x.cat[2], D.x + 54, y, C.ink, { size: z }); y += 25; K.text(ctx, '正極', D.x + 14, y, C.W, { bold: true, size: z }); H.fml(ctx, x.ano[2], D.x + 54, y, C.ink, { size: z }); y += 25; K.text(ctx, '合計', D.x + 14, y, C.v, { bold: true, size: z }); H.fml(ctx, x.all, D.x + 54, y, C.v, { size: z }); y += 30; } H.para(ctx, x.say, D.x + 14, y, D.w - 28, { size: 14, lh: 21 });
    }
  });
  function bubbles(S, dt) { for (const b of S.bub) b.y -= dt * 11; S.bub = S.bub.filter(b => b.y > 11); }
})();
