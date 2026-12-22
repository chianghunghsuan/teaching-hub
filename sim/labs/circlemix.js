// 圓周運動綜合題：五種「誰提供向心力」。
// 圓錐擺 ω² = g/(L cosθ)；轉盤 μs g ≥ ω²r，滑動後以動摩擦（0.8 μs）積分；
// 滾筒 μω²R ≥ g；拱橋 N = m(g cosφ − v²/R)、凹谷 N = m(g cosφ + v²/R)；
// 桌面小洞 (m+M) r'' = L²/(m r³) − Mg（L 為 m 的角動量），圓軌道條件 mv²/r = Mg。
(() => {
  const K = window.SIM_KIT, { C, num, TAU } = K, G = 9.8, DEG = 180 / Math.PI, PH = 15 / DEG, DISC = 1.2, WALL = 3, RMAX = 1.15;
  const show = (...m) => P => m.includes(P.mode);
  const TITLE = { cone: '圓錐擺', disc: '轉盤上的物體', drum: '旋轉滾筒', hill: '拱橋（凸）', dip: '凹谷（凹）', hole: '桌面小洞與吊重' };
  const RPM = TAU / 60;

  function start(P) {
    if (P.mode === 'disc') return { a: 0, x: P.r, y: 0, vx: 0, vy: P.w * RPM * P.r, slip: P.mu * G < (P.w * RPM) ** 2 * P.r, path: [], out: null };
    if (P.mode === 'drum') return { a: 0, z: 0, vz: 0, hold: P.mud * (P.wd * RPM) ** 2 * P.Rd >= G, end: null };
    if (P.mode === 'hill' || P.mode === 'dip') return { s: -PH * P.Rb - 6, free: null, end: null, path: [] };
    if (P.mode === 'hole') return { r: P.r0, vr: 0, a: 0, L: P.mt * P.vt * P.r0, path: [], h: [] };
    return { a: 0 };
  }
  // 路面高度與坡度：中央圓弧 ±15°，兩側接上切線（s 為水平座標）
  function road(P, x) { const R = P.Rb, k = P.mode === 'hill' ? 1 : -1, e = R * Math.sin(PH), a = Math.abs(x); if (a <= e) { const c = Math.sqrt(R * R - x * x); return [k * (c - R * Math.cos(PH)), -k * x / c]; } return [-k * Math.tan(PH) * (a - e), -k * Math.sign(x) * Math.tan(PH)]; }

  K.define('circlemix', {
    title: '圓周運動綜合題：誰提供向心力', speed: 1, height: 540, phoneHeight: 880,
    copy: '「向心力」不是一種新的力，而是<b>指向圓心的合力</b>：<span data-latex="F_c=\\dfrac{mv^2}{r}=mr\\omega^2"></span>。可能來自拉力、摩擦力、正向力或重力。先畫出物體實際受到的力，再找指向圓心的分量。',
    legend: [[C.W, '重力'], [C.T, '拉力'], [C.N, '正向力'], [C.f, '摩擦力'], [C.v, '速度'], [C.acc, '指向圓心的合力']],
    controls: [
      { id: 'mode', label: '情境', options: Object.entries(TITLE) },
      { id: 'th', label: '繩與鉛直線夾角 θ', min: 5, max: 80, step: 1, value: 35, fmt: v => `${v}°`, show: show('cone') },
      { id: 'Lc', label: '繩長 L', min: .5, max: 2, step: .1, value: 1, fmt: v => `${v.toFixed(1)} m`, show: show('cone') },
      { id: 'mc', label: '球的質量 m', min: .1, max: 2, step: .1, value: .5, fmt: v => `${v.toFixed(1)} kg`, show: show('cone') },
      { id: 'w', label: '轉盤轉速', min: 5, max: 60, step: 1, value: 25, fmt: v => `${v} 轉/分`, show: show('disc') },
      { id: 'r', label: '離圓心距離 r', min: .1, max: 1.1, step: .05, value: .5, fmt: v => `${v.toFixed(2)} m`, show: show('disc') },
      { id: 'mu', label: '靜摩擦係數 μs', min: .05, max: 1, step: .05, value: .4, fmt: v => v.toFixed(2), show: show('disc') },
      { id: 'wd', label: '滾筒轉速', min: 10, max: 60, step: 1, value: 33, fmt: v => `${v} 轉/分`, show: show('drum') },
      { id: 'Rd', label: '滾筒半徑 R', min: 1, max: 4, step: .1, value: 2.5, fmt: v => `${v.toFixed(1)} m`, show: show('drum') },
      { id: 'mud', label: '摩擦係數 μ', min: .1, max: 1, step: .05, value: .4, fmt: v => v.toFixed(2), show: show('drum') },
      { id: 'v', label: '車速 v', min: 5, max: 30, step: .5, value: 15, fmt: v => `${v.toFixed(1)} m/s（${(v * 3.6).toFixed(0)} km/h）`, show: show('hill', 'dip') },
      { id: 'Rb', label: '路面半徑 R', min: 20, max: 80, step: 1, value: 40, fmt: v => `${v} m`, show: show('hill', 'dip') },
      { id: 'vt', label: '球的初速 v', min: .5, max: 6, step: .05, value: 2.8, fmt: v => `${v.toFixed(2)} m/s`, show: show('hole') },
      { id: 'r0', label: '起始半徑 r', min: .2, max: .8, step: .05, value: .4, fmt: v => `${v.toFixed(2)} m`, show: show('hole') },
      { id: 'mt', label: '桌上球 m', min: .2, max: 3, step: .1, value: 1, fmt: v => `${v.toFixed(1)} kg`, show: show('hole') },
      { id: 'Mh', label: '吊重 M', min: .2, max: 4, step: .1, value: 2, fmt: v => `${v.toFixed(1)} kg`, show: show('hole') }
    ],
    presets: [
      ['圓錐擺', { mode: 'cone', th: 35, Lc: 1, mc: .5 }],
      ['轉盤：摩擦力夠', { mode: 'disc', w: 25, r: .5, mu: .4 }],
      ['轉盤：滑出去', { mode: 'disc', w: 32, r: .5, mu: .4 }],
      ['滾筒：地板抽掉也不掉', { mode: 'drum', wd: 33, Rd: 2.5, mud: .4 }],
      ['拱橋：太快會騰空', { mode: 'hill', v: 22, Rb: 40 }],
      ['凹谷：變重了', { mode: 'dip', v: 15, Rb: 40 }],
      ['小洞：圓軌道', { mode: 'hole', vt: 2.8, r0: .4, mt: 1, Mh: 2 }],
      ['小洞：忽近忽遠', { mode: 'hole', vt: 4, r0: .4, mt: 1, Mh: 2 }]
    ],
    checks: [['vec', '顯示力', true]],
    note: `<p><strong>講法：</strong>每一題都問同一句話：<b>指向圓心的力是誰給的？</b>圓錐擺是拉力的水平分量；轉盤是靜摩擦力；滾筒是牆的正向力（摩擦力則撐住體重）；拱橋最高點是重力減正向力；桌面小洞是吊重透過繩子給的拉力。</p>
<p><strong>圓錐擺：</strong>角度和質量無關；而且 <span data-latex="T=2\\pi\\sqrt{\\dfrac{L\\cos\\theta}{g}}"></span>，只由球到懸點的<b>鉛直高度</b>決定。</p>
<p><strong>轉盤：</strong>滑動時球不是「被離心力甩出去」，而是摩擦力不夠讓它轉彎，所以沿著接近切線的方向離開。</p>
<p><strong>桌面小洞：</strong>拉力永遠指向洞口，不產生力矩，因此角動量守恆：越靠近洞口轉得越快。</p>
<p><strong>簡化：</strong>桌面小洞的桌面與繩子都沒有摩擦；車子當作質點、速率固定；轉盤的動摩擦係數取靜摩擦的 0.8 倍。</p>`,
    start,
    loop: S => S.end ? S.end + 1.2 : Infinity,
    step(S, P, dt, now) {
      const n = 40, q = dt / n;
      if (P.mode === 'cone') S.a += Math.sqrt(G / (P.Lc * Math.cos(P.th / DEG))) * dt;
      if (P.mode === 'disc') {
        const w = P.w * RPM; S.a += w * dt;
        if (!S.slip) { S.x = P.r * Math.cos(S.a); S.y = P.r * Math.sin(S.a); S.vx = -w * S.y; S.vy = w * S.x; }
        else for (let i = 0; i < n && !S.end; i++) {
          const on = Math.hypot(S.x, S.y) < DISC, rx = S.vx + w * S.y, ry = S.vy - w * S.x, rv = Math.hypot(rx, ry);
          if (on) { const r = Math.hypot(S.x, S.y), a = .8 * P.mu * G, ux = rv > 1e-3 ? rx / rv : S.x / r, uy = rv > 1e-3 ? ry / rv : S.y / r; S.vx -= a * ux * q; S.vy -= a * uy * q; } else if (!S.out) S.out = now;
          S.x += S.vx * q; S.y += S.vy * q; if (S.out && now > S.out + .5) S.end = now;
        }
        if (S.slip) S.path.push([S.x, S.y]);
      }
      if (P.mode === 'drum') { const w = P.wd * RPM; S.a += w * dt; if (!S.hold && !S.end) { const a = G - P.mud * w * w * P.Rd; S.z += S.vz * dt + a * dt * dt / 2; S.vz += a * dt; if (S.z >= WALL - 1.7) { S.z = WALL - 1.7; S.end = now; } } }
      if (P.mode === 'hill' || P.mode === 'dip') for (let i = 0; i < n && !S.end; i++) {
        const lim = P.Rb * Math.sin(PH) + 7;
        if (!S.free) {
          const [y, k] = road(P, S.s), c = 1 / Math.hypot(1, k);
          if (P.mode === 'hill' && Math.abs(S.s) <= P.Rb * Math.sin(PH) && P.v ** 2 / P.Rb > G * c) S.free = { y, vx: P.v * c, vy: P.v * k * c, x0: S.s }; else S.s += P.v * c * q;
        } else { S.s += S.free.vx * q; S.free.y += S.free.vy * q - G * q * q / 2; S.free.vy -= G * q; S.path.push([S.s, S.free.y]); const [y] = road(P, S.s); if (S.free.y <= y && S.s > S.free.x0 + .5) { S.land = S.s; S.free = null; S.landed = true; } }
        if (S.landed && P.mode === 'hill' && !S.free && S.s < P.Rb * Math.sin(PH)) S.landed = false;
        if (S.s > lim) S.end = now;
      }
      if (P.mode === 'hole') {
        const f = r => (S.L ** 2 / (P.mt * r ** 3) - P.Mh * G) / (P.mt + P.Mh);
        for (let left = dt; left > 1e-9 && !S.end;) { const q = Math.min(left, dt / n, .03 * P.mt * S.r ** 2 / S.L); S.vr += f(S.r) * q / 2; S.r += S.vr * q; S.vr += f(S.r) * q / 2; S.a += S.L / (P.mt * S.r ** 2) * q; left -= q; if (S.r >= RMAX) S.end = now; }
        S.path.push([S.r * Math.cos(S.a), S.r * Math.sin(S.a)]); if (S.path.length > 420) S.path.shift(); S.h.push([now, S.r]); while (S.h[0][0] < now - 6) S.h.shift();
      }
    },
    badges(S, P, now, math) {
      if (P.mode === 'cone') { const c = Math.cos(P.th / DEG), w = Math.sqrt(G / (P.Lc * c)), r = P.Lc * Math.sin(P.th / DEG); return [[`週期 ${num(TAU / w)} s`, math('T=2\\pi\\sqrt{\\dfrac{L\\cos\\theta}{g}}')], [`繩張力 ${num(P.mc * G / c, 2)} N`, `${math('F\\cos\\theta=mg')}，mg = ${num(P.mc * G)} N`], [`向心力 ${num(P.mc * G * Math.tan(P.th / DEG))} N`, math('F\\sin\\theta=mg\\tan\\theta')], [`v = ${num(w * r)} m/s`, `半徑 r = ${num(r)} m`]]; }
      if (P.mode === 'disc') { const w = P.w * RPM, need = w * w * P.r, lim = Math.sqrt(P.mu * G / P.r); return [[S.slip ? '摩擦力不夠：滑動' : '隨轉盤一起轉', `需要 ${num(need)}，最多能給 ${num(P.mu * G)} m/s²`, S.slip], [`需要的向心加速度 ${num(need)} m/s²`, math('a=r\\omega^2')], [`最大靜摩擦 μg = ${num(P.mu * G)} m/s²`, '和質量無關'], [`最高轉速 ${num(lim / RPM, 1)} 轉/分`, `${math('\\omega_{max}=\\sqrt{\\dfrac{\\mu_s g}{r}}')}，離中心越遠越容易滑`]]; }
      if (P.mode === 'drum') { const w = P.wd * RPM, a = w * w * P.Rd, lim = Math.sqrt(G / (P.mud * P.Rd)); return [[S.hold ? '貼在牆上不會掉' : '摩擦力不夠：往下滑', `最多能撐 ${num(P.mud * a / G, 2)} 倍體重`, !S.hold], [`牆給的力 ${num(a / G, 2)} 倍體重`, math('N=m\\omega^2R')], [`最低轉速 ${num(lim / RPM, 1)} 轉/分`, math('\\omega_{min}=\\sqrt{\\dfrac{g}{\\mu R}}')], [`v = ${num(w * P.Rd)} m/s`, '和乘客的質量無關']]; }
      if (P.mode === 'hill' || P.mode === 'dip') { const k = P.mode === 'hill' ? -1 : 1, n = 1 + k * P.v ** 2 / (P.Rb * G), vc = Math.sqrt(G * P.Rb); return [[n < 0 ? '最高點無法貼著路面' : `${P.mode === 'hill' ? '最高點' : '最低點'} N = ${num(n)} mg`, n < 0 ? '重力不夠當向心力' : n < 1 ? '乘客覺得變輕' : '乘客覺得變重', n < 0], [`v²/R = ${num(P.v ** 2 / P.Rb)} m/s²`, `重力加速度 g = ${G} m/s²`], P.mode === 'hill' ? [`騰空速率 ${num(vc, 1)} m/s`, `${math('v=\\sqrt{gR}')} = ${num(vc * 3.6, 0)} km/h`] : ['越快越重', math('N=mg+\\dfrac{mv^2}{R}')], [S.free ? '車子騰空中' : S.land !== undefined && P.mode === 'hill' ? '已落回路面' : '車輪貼著路面', P.mode === 'hill' ? math('mg-N=\\dfrac{mv^2}{R}') : math('N-mg=\\dfrac{mv^2}{R}')]]; }
      const vc = Math.sqrt(P.Mh * G * P.r0 / P.mt), vth = S.L / (P.mt * S.r); return [[Math.abs(P.vt - vc) < .03 ? '圓軌道：吊重不動' : P.vt > vc ? '太快：往外跑，吊重上升' : '太慢：往內掉，吊重下降', `圓軌道要 ${num(vc)} m/s，${math('\\dfrac{mv^2}{r}=Mg')}`], [`r = ${num(S.r)} m`, `吊重比一開始${S.r >= P.r0 ? '高' : '低'} ${num(Math.abs(S.r - P.r0) * 100, 1)} cm`], [`v = ${num(Math.hypot(vth, S.vr))} m/s`, `切線方向 ${num(vth)} m/s`], [`角動量 ${num(S.L)} kg·m²/s`, '拉力通過洞口，角動量守恆']];
    },
    draw(g, S, P) {
      const { ctx, w, h, compact, now } = g, pad = 10;
      const A = compact ? { x: pad, y: pad, w: w - 20, h: 370 } : { x: pad, y: pad, w: Math.round(w * .56), h: h - 20 };
      const B = compact ? { x: pad, y: 390, w: w - 20, h: 250 } : { x: A.x + A.w + pad, y: pad, w: w - A.w - 30, h: Math.round((h - 30) / 2) };
      const D = compact ? { x: pad, y: 650, w: w - 20, h: h - 660 } : { x: B.x, y: B.y + B.h + pad, w: B.w, h: h - 30 - B.h };
      K.panel(ctx, A, TITLE[P.mode], C.soft); const cx = A.x + A.w / 2; let L = null;
      K.stage(ctx, A);

      if (P.mode === 'cone') {
        const t = P.th / DEG, tilt = .3, sc = Math.min((A.h - 130) / (P.Lc * (Math.cos(t) + tilt * Math.sin(t))), (A.w / 2 - 60) / (P.Lc * Math.sin(t)), 330), ty = A.y + 62, r = P.Lc * Math.sin(t) * sc, H = P.Lc * Math.cos(t) * sc, cy = ty + H, bx = cx + r * Math.cos(S.a), by = cy + r * tilt * Math.sin(S.a);
        K.wall(ctx, cx - 70, ty, cx + 70, ty, -1); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.ellipse(cx, cy, r, r * tilt, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
        K.line(ctx, [[cx, ty], [cx, cy]], '#94a3b8', 1.2, [4, 4]); K.line(ctx, [[cx, cy], [bx, by]], C.acc, 1.2, [4, 4]); K.line(ctx, [[cx, ty], [bx, by]], '#475569', 2);
        K.text(ctx, 'L cosθ', cx - 8, (ty + cy) / 2, C.muted, { size: 12, align: 'right', halo: true }); K.disc(ctx, bx, by, 9 + P.mc * 4, C.b);
        const fs = Math.min(60, H * .5, 90 * Math.cos(t)) / (P.mc * G); if (P.vec) { K.vec(g, bx, by, 0, P.mc * G * fs, C.W, 'mg'); const T = P.mc * G / Math.cos(t) * fs, d = Math.hypot(cx - bx, ty - by); K.vec(g, bx, by, (cx - bx) / d * T, (ty - by) / d * T, C.T, 'T'); }
        L = ['側視（略為俯看）', t];
        const p = K.plot(ctx, B, { title: '週期 T（s）對夾角 θ', x: [0, 90], y: [0, TAU * Math.sqrt(P.Lc / G) * 1.15], xt: 'θ（°）', xstep: 15 }); p.fn(a => TAU * Math.sqrt(P.Lc * Math.cos(a / DEG) / G), C.b, 2.4); p.dot(P.th, TAU * Math.sqrt(P.Lc * Math.cos(t) / G), C.b, 6); p.hl(TAU * Math.sqrt(P.Lc / G), C.axis, '單擺週期 2π√(L/g)');
        const q = K.plot(ctx, D, { title: '張力是體重的幾倍', x: [0, 90], y: [0, 6], xt: 'θ（°）', xstep: 15, color: C.T }); q.fn(a => 1 / Math.cos(a / DEG), C.T, 2.4, null, 0, 82); q.dot(P.th, 1 / Math.cos(t), C.T, 6);
      } else if (P.mode === 'disc') {
        const cy = A.y + A.h / 2 + 10, sc = Math.min(A.w / 2 - 20, A.h / 2 - 34) / (DISC * 1.18), R = DISC * sc, X = p => [cx + p[0] * sc, cy - p[1] * sc];
        K.disc(ctx, cx, cy, R, '#dbe4ee', { flat: true, stroke: '#94a3b8' }); for (let i = 0; i < 8; i++) { const a = -S.a + i * TAU / 8; K.line(ctx, [[cx, cy], [cx + R * Math.cos(a), cy + R * Math.sin(a)]], i ? '#c3cfdb' : '#94a3b8', i ? 1 : 3); }
        const rl = Math.min(P.mu * G / (P.w * RPM) ** 2, 9) * sc; if (rl < R) { ctx.strokeStyle = C.f; ctx.lineWidth = 1.6; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(cx, cy, rl, 0, TAU); ctx.stroke(); ctx.setLineDash([]); K.text(ctx, '超過這圈就會滑', cx, cy - rl - 9, C.f, { size: 12, bold: true, align: 'center', halo: true }); }
        if (S.path.length) K.line(ctx, S.path.map(X), C.b, 2); K.disc(ctx, cx, cy, 5, C.rail, { flat: true }); const p = X([S.x, S.y]); ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(S.slip ? 0 : -S.a); K.block(ctx, -12, -12, 24, 24, C.b); ctx.restore();
        if (P.vec) { const v = Math.hypot(S.vx, S.vy) || 1, r = Math.hypot(S.x, S.y); K.vec(g, p[0], p[1], S.vx / v * 58, -S.vy / v * 58, C.v, 'v'); if (r < DISC) { const w = P.w * RPM; let fx = -S.x / r, fy = -S.y / r; if (S.slip) { const rx = S.vx + w * S.y, ry = S.vy - w * S.x, q = Math.hypot(rx, ry); if (q > .02) { fx = -rx / q; fy = -ry / q; } } K.vec(g, p[0], p[1], fx * 50, -fy * 50, C.f, 'f'); } }
        L = [S.out ? '離開轉盤：沒有摩擦力，直線前進' : S.slip ? '摩擦力不夠，往外滑' : '俯視：靜摩擦力指向圓心'];
        const p1 = K.plot(ctx, B, { title: '需要的向心加速度（m/s²）對 r', x: [0, DISC], y: [0, Math.max(P.mu * G, (P.w * RPM) ** 2 * DISC) * 1.15], xt: 'r（m）', color: C.acc }); p1.fn(r => (P.w * RPM) ** 2 * r, C.acc, 2.4); p1.hl(P.mu * G, C.f, '摩擦力最多能給 μg'); p1.dot(P.r, (P.w * RPM) ** 2 * P.r, C.acc, 6);
        const q = K.plot(ctx, D, { title: '最高轉速（轉/分）對 r', x: [0, DISC], y: [0, 80], xt: 'r（m）', color: C.f }); q.fn(r => Math.sqrt(P.mu * G / r) / RPM, C.f, 2.4, null, .02); q.dot(P.r, P.w, C.b, 6); K.text(ctx, '曲線下方：不會滑', D.x + 58, D.y + D.h - 48, C.muted, { size: 12 });
      } else if (P.mode === 'drum') {
        const sc = Math.min((A.w - 70) / (2 * P.Rd), (A.h - 130) / WALL / 1.05, 80), rx = P.Rd * sc, ry = Math.min(rx * .22, 34), ty = A.y + 92, by = A.y + A.h - ry - 22, H = by - ty, pa = S.a + Math.PI, px = cx + (rx - 14) * Math.cos(pa), pz = ry * Math.sin(pa);
        const gr = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0); gr.addColorStop(0, '#94a3b8'); gr.addColorStop(.5, '#e2e8f0'); gr.addColorStop(1, '#94a3b8'); ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, ty, rx, ry, 0, Math.PI, 0); ctx.lineTo(cx + rx, by); ctx.ellipse(cx, by, rx, ry, 0, 0, Math.PI); ctx.fill();
        for (let i = 0; i < 16; i++) { const a = S.a + i * TAU / 16; if (Math.sin(a) < 0) { const q = cx + rx * Math.cos(a), o = ry * Math.sin(a); K.line(ctx, [[q, ty + o], [q, by + o]], i ? '#7c8da1' : C.f, i ? 1 : 3); } } ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, ty, rx, ry, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(cx, by, rx, ry, 0, 0, TAU); ctx.stroke();
        const hs = H / WALL, foot = ty + pz + 1.68 * hs + S.z * hs, hd = foot - 1.6 * hs, bx = px; K.disc(ctx, bx, hd, 10, '#fbbf24'); K.line(ctx, [[bx, hd + 10], [bx, foot - .75 * hs]], C.b, 11); K.line(ctx, [[bx, foot - .75 * hs], [bx, foot]], C.a, 7);
        const mid = (hd + foot) / 2 - 6; if (P.vec) { const a = (P.wd * RPM) ** 2 * P.Rd / G, s = 48, f = Math.min(1, P.mud * a); K.vec(g, bx, mid, 0, s, C.W, 'mg'); K.vec(g, bx, mid, 0, -s * f, C.f, 'f', { ox: 14, oy: 14 }); const k = Math.min(a * s / rx, 1.3); K.vec(g, bx, mid, -k * (rx - 14) * Math.cos(pa), -k * pz, C.N, 'N'); }
        L = [S.hold ? '人跟著滾筒轉，摩擦力撐住體重' : '摩擦力小於體重，往下滑'];
        const p = K.plot(ctx, B, { title: '最大摩擦力是體重的幾倍', x: [0, 60], y: [0, Math.max(2, P.mud * (60 * RPM) ** 2 * P.Rd / G * .5)], xt: '轉/分', color: C.f }); p.fn(v => P.mud * (v * RPM) ** 2 * P.Rd / G, C.f, 2.4); p.hl(1, C.W, '體重'); p.dot(P.wd, P.mud * (P.wd * RPM) ** 2 * P.Rd / G, C.f, 6);
        const q = K.plot(ctx, D, { title: '最低轉速（轉/分）對半徑 R', x: [.5, 4], y: [0, 80], xt: 'R（m）', color: C.b }); q.fn(R => Math.sqrt(G / (P.mud * R)) / RPM, C.b, 2.4); q.dot(P.Rd, P.wd, C.b, 6); K.text(ctx, '曲線上方：不會掉', D.x + D.w - 20, D.y + 46, C.muted, { size: 12, align: 'right' });
      } else if (P.mode === 'hill' || P.mode === 'dip') {
        const hill = P.mode === 'hill', half = P.Rb * Math.sin(PH) + 7, sc = (A.w - 10) / (2 * half), y0 = hill ? A.y + A.h * .62 : A.y + A.h * .6, X = (x, y) => [cx + x * sc, y0 - y * sc], pts = []; for (let i = 0; i <= 120; i++) { const x = -half * 1.1 + i / 120 * 2.2 * half; pts.push(X(x, road(P, x)[0])); }
        ctx.fillStyle = '#d7dee7'; ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.lineTo(A.x + A.w, A.y + A.h); ctx.lineTo(A.x, A.y + A.h); ctx.fill(); K.line(ctx, pts, C.rail, 3);
        if (S.path.length) K.line(ctx, S.path.map(p => X(...p)), C.f, 2, [5, 4]); const [ry, k] = road(P, S.s), p = X(S.s, S.free ? S.free.y : ry), an = S.free ? -Math.atan2(S.free.vy, S.free.vx) : -Math.atan(k), u = Math.max(9, Math.min(15, sc * 1.1));
        ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(an); K.block(ctx, -u * 2, -u * 1.5, u * 4, u * .95, C.b); ctx.fillStyle = '#c4b5fd'; ctx.beginPath(); ctx.roundRect(-u * 1.1, -u * 2.2, u * 2.1, u * .8, 3); ctx.fill(); K.disc(ctx, -u * 1.15, -u * .42, u * .42, '#1f2933'); K.disc(ctx, u * 1.15, -u * .42, u * .42, '#1f2933'); ctx.restore();
        const c = Math.cos(an), n = S.free ? 0 : Math.abs(S.s) < P.Rb * Math.sin(PH) ? c + (hill ? -1 : 1) * P.v ** 2 / (P.Rb * G) : c, mg = Math.min(74, A.h * .2); if (P.vec) { K.vec(g, p[0], p[1] - u, 0, mg, C.W, 'mg'); const nn = Math.min(n, 2.4); K.vec(g, p[0], p[1] - u, Math.sin(an) * nn * mg, -c * nn * mg, C.N, 'N'); }
        L = [S.free ? '騰空：只受重力' : Math.abs(S.s) < P.Rb * Math.sin(PH) ? (hill ? '圓心在下方：正向力變小' : '圓心在上方：正向力變大') : '直線坡道'];
        const vm = 30, p1 = K.plot(ctx, B, { title: `${hill ? '最高點' : '最低點'}正向力是體重的幾倍`, x: [0, vm], y: [0, hill ? 1.15 : 1 + vm ** 2 / (P.Rb * G) * 1.05], xt: 'v（m/s）', color: C.N }); p1.fn(v => Math.max(0, 1 + (hill ? -1 : 1) * v * v / (P.Rb * G)), C.N, 2.4); p1.hl(1, C.W, '體重'); p1.dot(P.v, Math.max(0, 1 + (hill ? -1 : 1) * P.v ** 2 / (P.Rb * G)), C.N, 6); if (hill) p1.v(Math.sqrt(G * P.Rb), C.f, [4, 4], '騰空');
        K.bars(ctx, D, '指向圓心的力（以體重為 1）', hill ? [['重力', 1, C.W], ['正向力', Math.max(0, 1 - P.v ** 2 / (P.Rb * G)), C.N], ['需要', P.v ** 2 / (P.Rb * G), C.acc]] : [['正向力', 1 + P.v ** 2 / (P.Rb * G), C.N], ['重力', 1, C.W], ['需要', P.v ** 2 / (P.Rb * G), C.acc]], Math.max(1, (hill ? 0 : 1) + P.v ** 2 / (P.Rb * G)), ' 倍');
      } else {
        const tilt = .42, rm = 1.25, sc = Math.min((A.w / 2 - 16) / rm, (A.h - 200) / (rm * 2 * tilt)), cy = A.y + 62 + rm * tilt * sc, X = p => [cx + p[0] * sc, cy + p[1] * sc * tilt];
        const yb = cy + rm * tilt * sc + 10;
        const u = 13 + P.Mh * 5; K.block(ctx, cx - u, yb + 2 + (RMAX - S.r) * 62, u * 2, u * 1.5, C.a, `${P.Mh} kg`); K.line(ctx, [[cx, yb], [cx, yb + 2 + (RMAX - S.r) * 62]], '#475569', 2);
        ctx.fillStyle = '#e7d9c5'; ctx.strokeStyle = '#b08d57'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(cx, cy + 9, rm * sc, rm * sc * tilt, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#f5ecdf'; ctx.beginPath(); ctx.ellipse(cx, cy, rm * sc, rm * sc * tilt, 0, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = C.ink; ctx.beginPath(); ctx.ellipse(cx, cy, 8, 4, 0, 0, TAU); ctx.fill(); K.line(ctx, S.path.map(X), 'rgba(124,58,237,.4)', 1.8);
        const p = X([S.r * Math.cos(S.a), S.r * Math.sin(S.a)]); K.line(ctx, [[cx, cy], p], '#475569', 2); K.disc(ctx, p[0], p[1] - 6, 9 + P.mt * 2, C.b);
        if (P.vec) { const d = Math.hypot(cx - p[0], cy - p[1]) || 1; K.vec(g, p[0], p[1] - 6, (cx - p[0]) / d * 46, (cy - p[1]) / d * 46, C.T, 'T'); const vt = S.L / (P.mt * S.r), vx = S.vr * Math.cos(S.a) - vt * Math.sin(S.a), vy = S.vr * Math.sin(S.a) + vt * Math.cos(S.a), k = 58 / Math.max(P.vt, 3); K.vec(g, p[0], p[1] - 6, vx * k, vy * k * tilt, C.v, 'v'); }
        L = [S.end ? '吊重被拉到桌底，球已到桌邊' : Math.abs(S.vr) < .02 && Math.abs(S.r - P.r0) < .005 ? '拉力剛好等於需要的向心力' : S.vr > 0 ? '球往外，吊重上升' : '球往內，吊重下降'];
        const t0 = Math.max(0, now - 6), rmax = Math.max(P.r0, ...S.h.map(q => q[1])), p1 = K.plot(ctx, B, { title: '半徑 r（m）對時間', x: [t0, t0 + 6], y: [0, Math.max(.8, rmax * 1.2)], xt: 't（s）', color: C.b }); p1.pts(S.h, C.b, 2.4); p1.hl(P.r0, C.axis, '起始半徑');
        const ke = S.L ** 2 / (2 * P.mt), q = K.plot(ctx, D, { title: '切線速率（m/s）對 r：角動量守恆 rv = 定值', x: [0, 1.4], y: [0, Math.max(8, P.vt * 1.8)], xt: 'r（m）', color: C.v }); q.fn(r => S.L / (P.mt * r), C.v, 2.4, null, .03); q.dot(S.r, S.L / (P.mt * S.r), C.v, 7); void ke;
      }
      K.endStage(ctx); if (L) g.api.drawSceneLabel(ctx, A.x + 10, A.y + 34, L[0]);
    }
  });
})();
