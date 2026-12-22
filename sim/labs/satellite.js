// 人造衛星與宇宙速度。
// 地球：GM = 398600.4 km³/s²，R = 6371 km（不計空氣阻力與地球自轉對發射的影響）。
// 牛頓大砲：從高 100 km 的「山頂」水平發射，以 RK4（步長隨距離調整）積分 a = −GM r/r³，
//   v < √(GM/r₀)：發射點為遠地點，太慢就撞回地面；v = √(GM/r₀)：圓軌道；更快：橢圓（發射點為近地點）；
//   v = √(2GM/r₀)：拋物線（剛好脫離）；更快：雙曲線。地表的 √(GM/R) ≈ 7.9 km/s、√(2GM/R) ≈ 11.2 km/s 即第一、第二宇宙速度。
// 圓軌道：v = √(GM/r)、T = 2π√(r³/GM)；每公斤動能 GM/2r、位能 −GM/r、力學能 −GM/2r（1 km²/s² = 1 MJ/kg）。
// 同步衛星的週期是一個恆星日 23 h 56 min 4 s（地球相對恆星自轉一圈），r = 42164 km、h = 35786 km。
(() => {
  const ID = 'satellite';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU = Math.PI * 2;
  const GM = 398600.4418;     // km³/s²
  const RE = 6371;            // km
  const H0 = 100;             // km：大砲山頂高度
  const SIDEREAL = 86164.1;   // s
  const TS_CANNON = 600;      // 動畫 1 秒 = 真實 10 分鐘（播放速度 1x）
  const TS_CIRC = 1800;       // 動畫 1 秒 = 真實 30 分鐘
  const MARKERS = [
    { name: 'ISS 國際太空站', short: 'ISS', h: 420 },
    { name: 'GPS 衛星', short: 'GPS', h: 20200 },
    { name: '同步衛星', short: '同步', h: 35786 }
  ];
  const PHASE = [2.2, 4.1, 0.5, 0.5];   // 起始相位：ISS、GPS、同步衛星、目前衛星（同步衛星與地面紅點同相位）
  const GHOSTS = [7.3, 9, 10, 11.6];
  const C = { v: '#15803d', F: '#be123c', ke: '#ea580c', pe: '#2563eb', E: '#1f2933', path: '#2563eb', ghost: '#94a3b8',
    earth: '#3b82f6', land: '#86efac', ink: '#1f2933', axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b',
    T: '#7c3aed' };

  let cache = { key: '', traj: null };
  const ghostCache = new Map();

  // ---------- 小工具 ----------
  function panel(ctx, r, title) {
    ctx.save();
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + .5, r.y + .5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
    if (title) text(ctx, title, r.x + 12, r.y + 10, C.axis, 13, 'left', 'top', '700 ');
    ctx.restore();
  }
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function haloText(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '700 ') {
    ctx.save(); ctx.font = `${weight}${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = baseline;
    ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.strokeText(s, x, y); ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
  }
  function fmtDur(s) {
    if (!isFinite(s)) return '—';
    const m = s / 60;
    if (m < 120) return `${m.toFixed(1)} min`;
    const hh = Math.floor(m / 60), mm = Math.round(m - hh * 60);
    return mm === 60 ? `${hh + 1} h` : `${hh} h ${mm} min`;
  }
  const fmtKm = v => Math.round(v).toLocaleString('en-US');
  function niceStep(span, count) {
    const raw = span / count, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }

  // ---------- 牛頓大砲：數值積分 ----------
  function integrate(v0, rMax) {
    const r0 = RE + H0;
    let x = 0, y = r0, vx = v0, vy = 0, t = 0, swept = 0, prevAng = Math.atan2(y, x);
    const pts = [{ t, x, y }];
    const acc = (px, py) => { const r3 = Math.pow(px * px + py * py, 1.5); return [-GM * px / r3, -GM * py / r3]; };
    let end = 'open', period = Infinity;
    for (let i = 0; i < 40000; i++) {
      const r = Math.hypot(x, y);
      const dt = Math.min(120, 0.006 * Math.pow(r, 1.5) / Math.sqrt(GM));
      const [a1x, a1y] = acc(x, y);
      const [a2x, a2y] = acc(x + vx * dt / 2, y + vy * dt / 2);
      const [a3x, a3y] = acc(x + (vx + a1x * dt / 2) * dt / 2, y + (vy + a1y * dt / 2) * dt / 2);
      const [a4x, a4y] = acc(x + (vx + a2x * dt / 2) * dt, y + (vy + a2y * dt / 2) * dt);
      const nx = x + dt * (vx + dt / 6 * (a1x + a2x + a3x));
      const ny = y + dt * (vy + dt / 6 * (a1y + a2y + a3y));
      vx += dt / 6 * (a1x + 2 * a2x + 2 * a3x + a4x);
      vy += dt / 6 * (a1y + 2 * a2y + 2 * a3y + a4y);
      x = nx; y = ny; t += dt;
      const ang = Math.atan2(y, x);
      let dA = ang - prevAng; if (dA > Math.PI) dA -= TAU; if (dA < -Math.PI) dA += TAU;
      swept += dA; prevAng = ang;
      const rr = Math.hypot(x, y);
      if (rr <= RE) {                                     // 撞地：線性內插到地表
        const p = pts[pts.length - 1], rp = Math.hypot(p.x, p.y), f = (rp - RE) / (rp - rr);
        pts.push({ t: p.t + f * (t - p.t), x: p.x + f * (x - p.x), y: p.y + f * (y - p.y) });
        end = 'crash'; break;
      }
      if (Math.abs(swept) >= TAU) {                       // 繞完一圈：閉合軌道
        const p = pts[pts.length - 1];
        const over = Math.abs(swept) - TAU, f = 1 - over / Math.abs(dA);
        period = p.t + f * (t - p.t);
        pts.push({ t: period, x: 0, y: r0 });
        end = 'closed'; break;
      }
      pts.push({ t, x, y });
      if (rr > rMax) { end = 'escape'; break; }
    }
    return { pts, end, period, tEnd: pts[pts.length - 1].t };
  }
  function posAt(traj, t) {
    const p = traj.pts;
    let lo = 0, hi = p.length - 1;
    if (t <= p[0].t) return { ...p[0], i: 0 };
    if (t >= p[hi].t) return { ...p[hi], i: hi };
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m].t <= t) lo = m; else hi = m; }
    const f = (t - p[lo].t) / (p[hi].t - p[lo].t);
    return { t, x: p[lo].x + f * (p[hi].x - p[lo].x), y: p[lo].y + f * (p[hi].y - p[lo].y), i: lo };
  }
  function orbitInfo(v0) {
    const r0 = RE + H0, E = v0 * v0 / 2 - GM / r0;
    const vc = Math.sqrt(GM / r0), ve = Math.sqrt(2 * GM / r0);
    if (E >= -1e-6) return { E, kind: Math.abs(v0 - ve) < 0.005 ? 'parabola' : 'hyperbola', vc, ve };
    const a = -GM / (2 * E), other = 2 * a - r0;
    const T = TAU * Math.sqrt(a * a * a / GM);
    const rp = Math.min(r0, other), ra = Math.max(r0, other);
    let kind = Math.abs(v0 - vc) < 0.005 ? 'circle' : 'ellipse';
    if (rp < RE) kind = 'crash';
    return { E, a, rp, ra, T, kind, vc, ve };
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>人造衛星與宇宙速度</h2>
  <p class="module-copy">牛頓想像在高山上水平發射砲彈：速度愈快落得愈遠，快到地面彎曲的速度跟得上下落，就變成繞地球的圓軌道（第一宇宙速度 ≈ 7.9 km/s）；再快是橢圓，達到第二宇宙速度 ≈ 11.2 km/s 就脫離地球。切到「圓軌道」看高度、速率、週期與能量的關係：<span data-latex="v=\sqrt{GM/r}"></span>、<span data-latex="T=2\pi\sqrt{r^3/GM}"></span>。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>軌跡／位能</span><span class="green"><i class="dot"></i>速度</span><span class="red"><i class="dot"></i>萬有引力</span><span class="orange"><i class="dot"></i>動能</span><span style="color:#1f2933"><i class="dot"></i>力學能</span><span class="purple"><i class="dot"></i>週期 T</span><span style="color:#94a3b8"><i class="dot"></i>其他速度的軌跡</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="satellite-b1">…<small>…</small></div>
  <div class="badge" id="satellite-b2">…<small>…</small></div>
  <div class="badge" id="satellite-b3">…<small>…</small></div>
  <div class="badge" id="satellite-b4">…<small>…</small></div>
</div>
<div class="plot-wrap"><canvas id="satellite-canvas" role="img" aria-label="牛頓大砲的各種軌跡，或圓軌道衛星的高度、速率、週期與能量。"></canvas></div>
<div class="controls">
  <div class="control"><label for="satellite-mode">模式</label>
    <select id="satellite-mode"><option value="cannon" selected>牛頓大砲（水平發射）</option><option value="circle">圓軌道衛星</option></select></div>
  <div class="control" id="satellite-v-wrap"><label for="satellite-v">發射速率 v₀：<span id="satellite-v-out">7.85 km/s</span></label>
    <input id="satellite-v" type="range" min="3" max="13" step="0.01" value="7.85"></div>
  <div class="control" id="satellite-h-wrap"><label for="satellite-h">軌道高度 h：<span id="satellite-h-out">400 km</span></label>
    <input id="satellite-h" type="range" min="2.301" max="4.602" step="0.0001" value="2.6232"></div>
  <div class="control"><label for="satellite-speed">播放速度：<span id="satellite-speed-out">1.00x</span></label>
    <input id="satellite-speed" type="range" min="0.1" max="3" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"satellite-mode": "cannon", "satellite-v": 6}'>6 km/s：落回地面</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "cannon", "satellite-v": 7.85}'>7.85 km/s：圓軌道</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "cannon", "satellite-v": 9.8}'>9.8 km/s：橢圓</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "cannon", "satellite-v": 11.1}'>11.10 km/s：剛好脫離</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "circle", "satellite-h": 2.6232}'>國際太空站（420 km）</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "circle", "satellite-h": 4.3054}'>GPS（20,200 km）</button>
  <button type="button" class="preset" data-set='{"satellite-mode": "circle", "satellite-h": 4.55371}'>同步衛星（35,786 km）</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="satellite-ghost" checked>顯示其他速度的軌跡</label>
  <label class="check"><input type="checkbox" id="satellite-vec" checked>顯示速度與萬有引力</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先按「6 km/s」：砲彈畫一段弧落回地面。慢慢加速到 7.85 km/s：地面彎下去的量剛好等於砲彈落下的量，砲彈永遠「掉不到地面」，這就是圓軌道，衛星其實一直在自由落體。再加速成橢圓，發射點變成近地點；到 11.10 km/s 力學能剛好為零，軌道變成拋物線一去不回。山頂在 100 km 高，所以數值比地表的 7.9、11.2 km/s 略小。</p>
  <p><strong>強調：</strong>切到圓軌道：萬有引力提供向心力 GMm/r² = mv²/r，所以 v = √(GM/r)，愈高愈慢、週期愈長（T² ∝ r³）。能量：動能 GMm/2r、位能 −GMm/r，力學能 −GMm/2r 為負；要把衛星送到更高的軌道得增加力學能，但到了高軌道速率反而變小。同步衛星的週期是一個恆星日 23 h 56 min，畫面上它和地面的紅點一起轉，看起來停在天空同一處。</p>
  <p><strong>比例：</strong>地球與軌道依真實比例；大砲的山被畫得誇大。動畫時間：牛頓大砲 1 秒 = 10 分鐘、圓軌道 1 秒 = 30 分鐘（播放速度 1x）。不計空氣阻力。</p>
</section>
<style>#satellite-canvas{height:min(72vh,620px);min-height:540px}
@media (max-width:760px){#satellite-canvas{height:960px;min-height:920px}}</style>`,

    init() {},

    playback(api) { return api.number('satellite-speed'); },

    draw(api) {
      const { ctx, w, h } = api.resizeCanvas(api.$('satellite-canvas'));
      api.clearCanvas(ctx, w, h);
      const mode = api.$('satellite-mode').value;
      api.$('satellite-v-wrap').hidden = mode !== 'cannon';
      api.$('satellite-h-wrap').hidden = mode !== 'circle';
      api.setText('satellite-speed-out', `${api.number('satellite-speed').toFixed(2)}x`);
      const compact = w < 680;
      if (mode === 'cannon') drawCannon(api, ctx, w, h, compact);
      else drawCircle(api, ctx, w, h, compact);
    }
  };

  function layout(w, h, compact) {
    const pad = 10;
    if (compact) {
      const vh = Math.round(h * 0.5), eh = Math.round(h * 0.22);
      return { view: { x: pad, y: pad, w: w - 2 * pad, h: vh },
        a: { x: pad, y: vh + 2 * pad, w: w - 2 * pad, h: eh },
        b: { x: pad, y: vh + eh + 3 * pad, w: w - 2 * pad, h: h - vh - eh - 4 * pad } };
    }
    const vw = Math.round(w * 0.55);
    const rx = vw + pad, rw = w - rx - pad, ah = Math.round((h - 3 * pad) * 0.48);
    return { view: { x: pad, y: pad, w: vw - pad, h: h - 2 * pad },
      a: { x: rx, y: pad, w: rw, h: ah }, b: { x: rx, y: ah + 2 * pad, w: rw, h: h - ah - 3 * pad } };
  }

  function drawEarth(ctx, cx, cy, Rpx, rot) {
    const g = ctx.createRadialGradient(cx - Rpx * .35, cy - Rpx * .35, Rpx * .1, cx, cy, Rpx);
    g.addColorStop(0, '#93c5fd'); g.addColorStop(1, '#2563eb');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, Rpx, 0, TAU); ctx.fill();
    // 幾塊示意的陸地（隨地球自轉）
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, Rpx, 0, TAU); ctx.clip();
    ctx.fillStyle = 'rgba(134,239,172,.75)';
    for (const [a, d, s] of [[0.3, .45, .32], [2.1, .55, .28], [3.6, .3, .36], [4.9, .6, .22]]) {
      const ang = a + rot;
      ctx.beginPath(); ctx.ellipse(cx + Math.cos(ang) * d * Rpx, cy - Math.sin(ang) * d * Rpx, s * Rpx, s * Rpx * .6, -ang, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(30,64,175,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, Rpx, 0, TAU); ctx.stroke();
  }

  // ---------- 牛頓大砲 ----------
  function drawCannon(api, ctx, w, h, compact) {
    const v0 = api.number('satellite-v');
    const r0 = RE + H0;
    const info = orbitInfo(v0);
    api.setText('satellite-v-out', `${v0.toFixed(2)} km/s`);
    const kindName = { crash: '落回地面', circle: '圓軌道', ellipse: '橢圓軌道', parabola: '拋物線（剛好脫離）', hyperbola: '雙曲線（脫離地球）' }[info.kind];
    api.$('satellite-b1').innerHTML = `發射速率 v₀ = ${v0.toFixed(2)} km/s<small>山頂高 ${H0} km 處水平發射（山畫得誇大）</small>`;
    api.$('satellite-b2').innerHTML = `圓軌道速率 √(GM/r) = ${info.vc.toFixed(2)} km/s<small>地表：第一宇宙速度 √(GM/R) = 7.9 km/s</small>`;
    api.$('satellite-b3').innerHTML = `脫離速率 √(2GM/r) = ${info.ve.toFixed(2)} km/s<small>地表：第二宇宙速度 √(2GM/R) = 11.2 km/s</small>`;
    let detail;
    if (info.kind === 'crash') detail = `力學能 −${Math.abs(info.E).toFixed(1)} MJ/kg < 0；軌道與地面相交`;
    else if (info.kind === 'circle') detail = `半徑 r = ${fmtKm(r0)} km、週期 T = ${fmtDur(TAU * Math.sqrt(r0 ** 3 / GM))}`;
    else if (info.kind === 'ellipse') detail = `近地點 ${fmtKm(info.rp - RE)} km、遠地點 ${fmtKm(info.ra - RE)} km、T = ${fmtDur(info.T)}`;
    else detail = `力學能 E = ½v² − GM/r = ${info.E >= 0 ? '+' : ''}${info.E.toFixed(1)} MJ/kg ≥ 0`;
    api.$('satellite-b4').innerHTML = `${kindName}<small>${detail}</small>`;

    const L = layout(w, h, compact);
    const box = L.view;
    panel(ctx, box, '牛頓大砲：從山頂水平發射（地球依真實比例）');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    // 視野：x ∈ [−2.35R, 2.35R]、y ∈ [−4.75R, 1.35R]
    const s = Math.min((box.w - 20) / (4.7 * RE), (box.h - 40) / (6.1 * RE));
    const cx = box.x + box.w / 2, cy = box.y + 30 + 1.35 * RE * s + Math.max(0, (box.h - 40 - 6.1 * RE * s) / 2);
    const toC = (x, y) => ({ x: cx + x * s, y: cy - y * s });
    const rMax = Math.hypot(Math.max(cx - box.x, box.x + box.w - cx), Math.max(cy - box.y, box.y + box.h - cy)) / s * 1.05;

    // 軌跡快取
    const key = `${v0}|${rMax.toFixed(0)}`;
    if (cache.key !== key) cache = { key, traj: integrate(v0, rMax) };
    const traj = cache.traj;

    // 其他速度的軌跡（淡）
    const ghostLabels = [];
    if (api.$('satellite-ghost').checked) {
      for (const gv of GHOSTS) {
        if (Math.abs(gv - v0) < 0.05) continue;
        const gk = `${gv}|${rMax.toFixed(0)}`;
        if (!ghostCache.has(gk)) ghostCache.set(gk, integrate(gv, rMax));
        const g = ghostCache.get(gk);
        ctx.strokeStyle = 'rgba(148,163,184,.75)'; ctx.lineWidth = 1.3; ctx.setLineDash([5, 4]);
        ctx.beginPath();
        g.pts.forEach((p, i) => { const q = toC(p.x, p.y); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
        ctx.stroke(); ctx.setLineDash([]);
        // 標籤：落地點／遠地點／離開畫面處
        let lp;
        if (g.end === 'closed') { let best = g.pts[0]; for (const p of g.pts) if (p.y < best.y) best = p; lp = toC(best.x, best.y); lp.y += 4; }
        else { const p = g.pts[g.pts.length - 1]; lp = toC(p.x, p.y); }
        lp.x = Math.max(box.x + 40, Math.min(box.x + box.w - 40, lp.x)); lp.y = Math.max(box.y + 40, Math.min(box.y + box.h - 34, lp.y));
        if (g.end === 'crash') { const rr = Math.hypot(lp.x - cx, lp.y - cy); lp.x = cx + (lp.x - cx) * (rr + 14) / rr; lp.y = cy + (lp.y - cy) * (rr + 14) / rr; }
        ghostLabels.push([`${gv} km/s`, lp.x, lp.y, g.end === 'closed' ? 'top' : 'middle']);
      }
    }

    drawEarth(ctx, cx, cy, RE * s, 0);
    for (const [t, x, y, b] of ghostLabels) haloText(ctx, t, x, y, '#64748b', 12, 'center', b, '');
    // 山（誇大）
    const top = toC(0, r0);
    ctx.fillStyle = '#78716c';
    ctx.beginPath(); ctx.moveTo(top.x - 30, cy - RE * s + 6); ctx.lineTo(top.x - 3, top.y); ctx.lineTo(top.x + 3, top.y); ctx.lineTo(top.x + 30, cy - RE * s + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#334155'; ctx.fillRect(top.x - 6, top.y - 6, 14, 6);
    haloText(ctx, compact ? '山頂 100 km（誇大）' : '山頂 h = 100 km（畫得誇大）', top.x - 14, top.y - 10, C.ink, 13, 'right', 'bottom');

    // 目前軌跡：整條淡藍、已走過的部分深藍
    const TS = TS_CANNON;
    const tReal = api.time * TS;
    let tNow, phaseNote = '';
    if (traj.end === 'closed') tNow = api.positiveModulo(tReal, traj.period);
    else {
      const cycle = traj.tEnd + 1.6 * TS;
      tNow = Math.min(traj.tEnd, api.positiveModulo(tReal, cycle));
      if (tNow >= traj.tEnd) phaseNote = traj.end === 'crash' ? '落地！' : '飛離畫面';
    }
    const now = posAt(traj, tNow);
    ctx.strokeStyle = 'rgba(37,99,235,.3)'; ctx.lineWidth = 2;
    ctx.beginPath();
    traj.pts.forEach((p, i) => { const q = toC(p.x, p.y); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    ctx.stroke();
    ctx.strokeStyle = C.path; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= now.i; i++) { const q = toC(traj.pts[i].x, traj.pts[i].y); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); }
    const qn = toC(now.x, now.y); ctx.lineTo(qn.x, qn.y);
    ctx.stroke();

    // 砲彈與向量
    if (api.$('satellite-vec').checked && !phaseNote) {
      const nxt = posAt(traj, tNow + 20);
      const r = Math.hypot(now.x, now.y);
      const vx = (nxt.x - now.x) / 20, vy = (nxt.y - now.y) / 20, vmag = Math.hypot(vx, vy);
      const vl = 7 * vmag;
      if (vmag > 0) api.drawArrow(ctx, qn.x, qn.y, qn.x + vx / vmag * vl, qn.y - vy / vmag * vl, C.v, 1.1);
      const gl = 34 * (r0 / r) ** 2;
      if (gl > 5) api.drawArrow(ctx, qn.x, qn.y, qn.x - now.x / r * gl, qn.y + now.y / r * gl, C.F, 1.1);
    }
    ctx.fillStyle = C.ink; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(qn.x, qn.y, 5.5, 0, TAU); ctx.fill(); ctx.stroke();
    if (info.kind === 'circle') haloText(ctx, '圓軌道：只比地面高 100 km，緊貼地表', cx, cy + RE * s + 12, C.path, 13, 'center', 'top');
    if (phaseNote) haloText(ctx, phaseNote, qn.x + 10, qn.y - 10, traj.end === 'crash' ? C.F : C.path, 13, 'left', 'bottom');
    // 時間
    text(ctx, `t = ${fmtDur(tNow)}（動畫 1 秒 = 10 分鐘）`, box.x + 12, box.y + box.h - 14, C.muted, 13, 'left', 'middle');
    ctx.restore();

    drawEnergy(api, ctx, L.a, v0 * v0 / 2, -GM / r0, '發射時每公斤的能量（MJ/kg）', compact);
    drawSpeedStrip(api, ctx, L.b, v0, info, compact);
  }

  // 每公斤能量長條：動能、位能、力學能（1 km²/s² = 1 MJ/kg）
  function drawEnergy(api, ctx, box, KE, U, title, compact) {
    panel(ctx, box, title);
    const E = KE + U;
    const left = box.x + 40, right = box.x + box.w - 16;
    const top = box.y + 40, bottom = box.y + box.h - 14;
    const vmax = 90, vmin = -70;
    const toY = v => top + (vmax - v) / (vmax - vmin) * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (let v = -60; v <= 80; v += 20) {
      const y = toY(v);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, v === 0 ? '#64748b' : C.grid, v === 0 ? 1.4 : 1);
      text(ctx, `${v}`, left - 6, y, C.axis, 12, 'right', 'middle');
    }
    const bars = [['動能', KE, C.ke], ['位能', U, C.pe], ['力學能', E, C.E]];
    const slot = (right - left) / bars.length, bw = Math.min(56, slot * 0.42);
    bars.forEach(([name, val, col], i) => {
      const x = left + slot * (i + 0.5);
      const y0 = toY(0), y1 = toY(Math.max(vmin, Math.min(vmax, val)));
      ctx.fillStyle = col; ctx.globalAlpha = .85;
      ctx.fillRect(x - bw / 2, Math.min(y0, y1), bw, Math.abs(y1 - y0)); ctx.globalAlpha = 1;
      const lab = `${name} ${val >= 0 ? '+' : '−'}${Math.abs(val).toFixed(1)}`;
      const below = val >= 0;
      haloText(ctx, lab, x, below ? y0 + 4 : y0 - 4, col, 13, 'center', below ? 'top' : 'bottom');
    });
    ctx.restore();
    void compact;
  }

  function drawSpeedStrip(api, ctx, box, v0, info, compact) {
    panel(ctx, box, '發射速率決定軌道形狀');
    const left = box.x + 18, right = box.x + box.w - 18;
    const hh = 30, y = box.y + Math.max(58, (box.h - 60) / 2 - 10);
    const vmin = 3, vmax = 13;
    const toX = v => left + (v - vmin) / (vmax - vmin) * (right - left);
    const vCrash = Math.sqrt(2 * GM * RE / ((RE + H0) * (2 * RE + H0)));   // 剛好擦過地表的速率
    ctx.save();
    const zones = [[vmin, vCrash, 'rgba(190,18,60,.16)', compact ? '落地' : '落回地面'], [vCrash, info.ve, 'rgba(37,99,235,.14)', compact ? '橢圓' : '橢圓（束縛）'], [info.ve, vmax, 'rgba(124,58,237,.16)', compact ? '雙曲' : '雙曲線']];
    for (const [a, b, col, name] of zones) {
      ctx.fillStyle = col; ctx.fillRect(toX(a), y, toX(b) - toX(a), hh);
      text(ctx, name, (toX(a) + toX(b)) / 2, y + hh / 2, C.ink, 13, 'center', 'middle', '700 ');
    }
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(left, y, right - left, hh);
    for (let v = 3; v <= 13; v++) {
      api.strokeSegment(ctx, { x: toX(v), y: y + hh }, { x: toX(v), y: y + hh + 4 }, C.axis, 1);
      if (!compact || v % 2 === 1) text(ctx, `${v}`, toX(v), y + hh + 6, C.axis, 12, 'center', 'top');
    }
    if (toX(v0) < right - 95) text(ctx, 'km/s', right, y + hh + 22, C.axis, 12, 'right', 'top');
    // 圓與拋物線的標記
    for (const [v, lab] of [[info.vc, `圓 ${info.vc.toFixed(2)}`], [info.ve, `拋物線 ${info.ve.toFixed(2)}`]]) {
      api.strokeSegment(ctx, { x: toX(v), y: y - 6 }, { x: toX(v), y: y + hh }, C.ink, 1.5, [3, 3]);
      text(ctx, lab, toX(v), y - 8, C.ink, 12, 'center', 'bottom');
    }
    // 目前速率
    const x = toX(Math.max(vmin, Math.min(vmax, v0)));
    ctx.fillStyle = C.v;
    ctx.beginPath(); ctx.moveTo(x, y + hh + 2); ctx.lineTo(x - 8, y + hh + 16); ctx.lineTo(x + 8, y + hh + 16); ctx.closePath(); ctx.fill();
    ctx.font = `700 13px ${FONT}`;
    const lab = `v₀ = ${v0.toFixed(2)} km/s`, tw = ctx.measureText(lab).width;
    haloText(ctx, lab, Math.max(left + tw / 2, Math.min(right - tw / 2, x)), y + hh + 20, C.v, 13, 'center', 'top');
    // 說明
    const notes = ['E = ½v² − GM/r：E < 0 被地球束縛，E ≥ 0 可脫離', `v₀ < ${vCrash.toFixed(2)} km/s 時，橢圓軌道和地面相交`];
    notes.forEach((m, i) => text(ctx, m, box.x + 14, box.y + box.h - 14 - (notes.length - 1 - i) * 19, C.muted, 13, 'left', 'middle'));
    ctx.restore();
  }

  // ---------- 圓軌道 ----------
  function drawCircle(api, ctx, w, h, compact) {
    const hKm = Math.pow(10, api.number('satellite-h'));
    const r = RE + hKm, v = Math.sqrt(GM / r), T = TAU * Math.sqrt(r * r * r / GM);
    api.setText('satellite-h-out', `${fmtKm(hKm)} km`);
    const geo = Math.abs(T - SIDEREAL) < 400;
    api.$('satellite-b1').innerHTML = `r = R + h = ${fmtKm(r)} km<small>h = ${fmtKm(hKm)} km，地球半徑 R = 6371 km</small>`;
    api.$('satellite-b2').innerHTML = `v = √(GM/r) = ${v.toFixed(2)} km/s<small>萬有引力提供向心力：GMm/r² = mv²/r</small>`;
    api.$('satellite-b3').innerHTML = `T = 2π√(r³/GM) = ${fmtDur(T)}<small>${geo ? '≈ 恆星日 23 h 56 min：與地球自轉同步' : 'T² ∝ r³（克卜勒第三定律）'}</small>`;
    api.$('satellite-b4').innerHTML = `E = −GMm/2r = −${(GM / (2 * r)).toFixed(1)} MJ/kg<small>每公斤：動能 +${(GM / (2 * r)).toFixed(1)}、位能 −${(GM / r).toFixed(1)}</small>`;

    const L = layout(w, h, compact);
    const box = L.view;
    panel(ctx, box, '圓軌道（地球與軌道依真實比例）');
    ctx.save();
    ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 8); ctx.clip();
    const viewR = (RE + 36500) * 1.08;
    const s = Math.min(box.w - 20, box.h - 50) / (2 * viewR);
    const cx = box.x + box.w / 2, cy = box.y + 26 + (box.h - 26) / 2;
    const tReal = api.time * TS_CIRC;
    const rot = TAU * tReal / SIDEREAL;
    // 地球自轉方向與衛星公轉方向：都是逆時針（從北極上方看）
    drawEarth(ctx, cx, cy, RE * s, rot);
    // 地面上的紅點（隨地球自轉）
    const gp = { x: cx + Math.cos(rot + PHASE[3]) * RE * s, y: cy - Math.sin(rot + PHASE[3]) * RE * s };
    ctx.fillStyle = C.F; ctx.beginPath(); ctx.arc(gp.x, gp.y, 4, 0, TAU); ctx.fill();
    // 參考軌道
    MARKERS.forEach((m, i) => {
      const rr = (RE + m.h) * s;
      ctx.save(); ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([4, 5]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.stroke(); ctx.restore();
      const Tm = TAU * Math.sqrt((RE + m.h) ** 3 / GM);
      const ang = TAU * tReal / Tm + PHASE[i];
      const p = { x: cx + Math.cos(ang) * rr, y: cy - Math.sin(ang) * rr };
      ctx.fillStyle = '#64748b'; ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      if (i > 0) {
        const la = -Math.PI / 4 - i * 0.18;
        const lp = { x: cx + Math.cos(la) * rr, y: cy - Math.sin(la) * rr };
        haloText(ctx, compact ? m.short : `${m.short} ${fmtKm(m.h)} km`, lp.x + 4, lp.y + 2, '#64748b', 12, 'left', 'top', '');
      }
    });
    haloText(ctx, 'ISS 軌道緊貼地表（420 km）', cx, cy + RE * s + 10, '#64748b', 12, 'center', 'top', '');
    // 目前衛星
    const rp = r * s;
    ctx.strokeStyle = C.path; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy, rp, 0, TAU); ctx.stroke();
    const ang = TAU * tReal / T + PHASE[3];
    const sp = { x: cx + Math.cos(ang) * rp, y: cy - Math.sin(ang) * rp };
    if (api.$('satellite-vec').checked) {
      const vl = 7 * v;
      api.drawArrow(ctx, sp.x, sp.y, sp.x - Math.sin(ang) * vl, sp.y - Math.cos(ang) * vl, C.v, 1.1);
      const gl = Math.max(8, Math.min(46, 34 * ((RE + 400) / r) ** 2 * 1.6));
      api.drawArrow(ctx, sp.x, sp.y, sp.x - Math.cos(ang) * gl, sp.y + Math.sin(ang) * gl, C.F, 1.1);
    }
    ctx.fillStyle = C.ink; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(sp.x, sp.y, 6.5, 0, TAU); ctx.fill(); ctx.stroke();
    if (geo) api.strokeSegment(ctx, gp, sp, C.F, 1.2, [3, 3]);
    text(ctx, `經過 ${fmtDur(tReal)}（動畫 1 秒 = 30 分鐘）`, box.x + 12, box.y + box.h - 14, C.muted, 13, 'left', 'middle');
    if (!compact) text(ctx, '紅點：地面上一點（隨地球自轉，恆星日 23 h 56 min）', box.x + 12, box.y + 34, C.muted, 13, 'left', 'top');
    else text(ctx, '紅點：隨地球自轉的地面', box.x + 12, box.y + 32, C.muted, 13, 'left', 'top');
    ctx.restore();

    drawEnergy(api, ctx, L.a, GM / (2 * r), -GM / r, '每公斤的能量（MJ/kg）：動能 = −½ 位能', compact);
    drawVT(api, ctx, L.b, hKm, v, T, compact);
  }

  // v 與 T 對高度
  function drawVT(api, ctx, box, hKm, v, T, compact) {
    panel(ctx, box, '速率 v 與週期 T 對高度 h');
    const left = box.x + 46, right = box.x + box.w - 46, top = box.y + 58, bottom = box.y + box.h - 40;
    const hmax = 40000;
    const toX = x => left + x / hmax * (right - left);
    const toYv = vv => bottom - vv / 8 * (bottom - top);
    const toYT = th => bottom - th / 28 * (bottom - top);
    ctx.save();
    ctx.font = `12px ${FONT}`;
    for (let vv = 0; vv <= 8; vv += 2) {
      const y = toYv(vv);
      api.strokeSegment(ctx, { x: left, y }, { x: right, y }, C.grid, 1);
      text(ctx, `${vv}`, left - 6, y, C.v, 12, 'right', 'middle');
      text(ctx, `${vv * 3.5}`, right + 6, y, C.T, 12, 'left', 'middle');
    }
    const step = compact ? 20000 : 10000;
    for (let x = 0; x <= hmax; x += step) {
      api.strokeSegment(ctx, { x: toX(x), y: top }, { x: toX(x), y: bottom }, C.grid, 1);
      text(ctx, x.toLocaleString('en-US'), toX(x), bottom + 5, C.axis, 12, 'center', 'top');
    }
    ctx.strokeStyle = '#94a3b8'; ctx.strokeRect(left, top, right - left, bottom - top);
    text(ctx, 'h（km）', (left + right) / 2, box.y + box.h - 6, C.axis, 13, 'center', 'bottom');
    text(ctx, 'v（km/s）', left - 36, top - 8, C.v, 13, 'left', 'bottom', '700 ');
    text(ctx, 'T（h）', right + 36, top - 8, C.T, 13, 'right', 'bottom', '700 ');
    // 曲線
    const curve = (fn, toY, col) => {
      ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.beginPath();
      for (let i = 0; i <= 200; i++) {
        const hh = hmax * i / 200, rr = RE + hh;
        const y = toY(fn(rr));
        if (i) ctx.lineTo(toX(hh), y); else ctx.moveTo(toX(hh), y);
      }
      ctx.stroke();
    };
    curve(rr => Math.sqrt(GM / rr), toYv, C.v);
    curve(rr => TAU * Math.sqrt(rr ** 3 / GM) / 3600, toYT, C.T);
    // 參考衛星
    for (const m of MARKERS) {
      const x = toX(m.h);
      api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#cbd5e1', 1, [3, 3]);
      if (m.short !== 'ISS' || !compact) text(ctx, m.short, x + (m.short === 'ISS' ? 4 : -4), top + 4, '#64748b', 12, m.short === 'ISS' ? 'left' : 'right', 'top');
    }
    // 目前
    const x = toX(hKm);
    api.strokeSegment(ctx, { x, y: top }, { x, y: bottom }, C.ink, 1.4);
    ctx.fillStyle = C.v; ctx.beginPath(); ctx.arc(x, toYv(v), 5, 0, TAU); ctx.fill();
    ctx.fillStyle = C.T; ctx.beginPath(); ctx.arc(x, toYT(T / 3600), 5, 0, TAU); ctx.fill();
    const right2 = x > (left + right) / 2;
    haloText(ctx, `${v.toFixed(2)} km/s`, x + (right2 ? -8 : 8), toYv(v) - 6, C.v, 13, right2 ? 'right' : 'left', 'bottom');
    haloText(ctx, `${(T / 3600).toFixed(2)} h`, x + (right2 ? -8 : 8), toYT(T / 3600) + 6, C.T, 13, right2 ? 'right' : 'left', 'top');
    ctx.restore();
    void niceStep;
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = plugin;
})();
