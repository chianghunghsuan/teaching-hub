// 電子束偏轉（示波管／陰極射線管）。
// 物理（非相對論，板間為均勻電場、忽略邊緣效應與重力）：
//   電子槍：eV_a = ½mv² → v = √(2eV_a/m)。
//   垂直偏向板（長 L、間距 d、電壓 V_d）：E = V_d/d，a = eE/m，板內 y = ½a(z/v)² = V_d z²/(4dV_a)（拋物線）。
//   出板時 y_L = V_dL²/(4dV_a)，tanθ = V_dL/(2dV_a)；之後走直線，其反向延長線通過板的中點 L/2。
//   螢幕（離板末端 D）：Y = (V_dL/(2dV_a))(L/2 + D)，與電子的 e、m 都無關。
//   若 |y| 在板內就超過 d/2，電子打到偏向板：z_hit = √(2d²V_a/|V_d|)。
// 示波器：水平偏向板（固定 L_x = 3 cm、d_x = 1.5 cm，位於垂直板後 1 cm）加鋸齒波掃描，垂直板加正弦波；
//   電子通過偏向板只需幾奈秒，遠短於訊號週期，所以光點位置跟著瞬間電壓走（準靜態）。
//   畫面中的頻率已大幅放慢，餘輝以「最近 0.6 s 的光點軌跡、亮度隨時間衰減」表示。
window.SIM_PLUGINS = window.SIM_PLUGINS || {};
(() => {
  const ID = 'crt';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const TAU2 = 2 * Math.PI;
  const QE = 1.602e-19, ME = 9.109e-31;
  const C = {
    beam: '#2563eb', E: '#ea580c', F: '#be123c', v: '#15803d', Vy: '#7c3aed', Vx: '#0d9488', ink: '#1f2933',
    axis: '#475569', grid: '#e2e8f0', frame: '#cbd5e1', muted: '#64748b', pos: '#dc2626', neg: '#2563eb', glass: '#94a3b8'
  };
  const PH = [74, 222, 128];             // 磷光（綠色螢光幕）
  const LX = 3, DX = 1.5, GAPX = 1;      // 水平偏向板：長、間距、與垂直板的間隔（cm）
  const NECK = 1.6, SCREEN = 5, ENV_END = 5.6;   // 管頸半高、螢幕半寬、管壁在螢幕處的半高（cm）
  const PERSIST = 0.6;                   // 餘輝顯示的時間長度（s，畫面時間）

  let dotPhase = 0, lastT = null;

  // ---------- 格式與繪圖小工具 ----------
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
  function sci(v, d = 2) {
    if (!isFinite(v)) return '∞';
    if (Math.abs(v) < 1e-30) return '0';
    let e = Math.floor(Math.log10(Math.abs(v))), m = v / 10 ** e;
    if (Math.abs(Number(m.toFixed(d))) >= 10) { m /= 10; e += 1; }
    if (e >= -1 && e <= 3) return v.toFixed(Math.max(0, d - e)).replace('-', '−');
    return `${m.toFixed(d).replace('-', '−')} × 10${String(e).split('').map(c => SUP[c]).join('')}`;
  }
  const sg = (v, d = 2) => `${v < -0.5 * 10 ** -d ? '−' : ''}${Math.abs(v).toFixed(d)}`;
  function text(ctx, str, x, y, color, opts = {}) {
    ctx.save();
    ctx.font = `${opts.bold ? '700 ' : ''}${opts.size || 13}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = opts.align || 'left'; ctx.textBaseline = opts.base || 'middle';
    if (opts.halo) { ctx.strokeStyle = opts.halo; ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeText(str, x, y); }
    ctx.fillText(str, x, y);
    ctx.restore();
  }
  function panel(ctx, r, fill = '#ffffff') {
    ctx.fillStyle = fill; ctx.strokeStyle = C.frame; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 8); ctx.fill(); ctx.stroke();
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-12, span / target), p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  function dashed(ctx, x1, y1, x2, y2, color, dash = [5, 4], width = 1.2) {
    ctx.save(); ctx.setLineDash(dash); ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }

  // ---------- 物理 ----------
  function read(api) {
    const P = {
      mode: api.$('crt-mode').value, Va: api.number('crt-va'), Vd: api.number('crt-vd'),
      L: api.number('crt-L'), d: api.number('crt-d'), D: api.number('crt-D'),
      f: api.number('crt-f'), ratio: api.number('crt-ratio'), phi: api.number('crt-phase') * Math.PI / 180
    };
    P.v = Math.sqrt(2 * QE * P.Va / ME);
    P.ky = P.L * (P.L / 2 + P.D) / (2 * P.d * P.Va);                 // 垂直靈敏度 Y/V（cm/V）
    P.Dx = P.D - GAPX - LX;                                          // 水平板末端到螢幕
    P.kx = LX * (LX / 2 + P.Dx) / (2 * DX * P.Va);                   // 水平靈敏度 X/V（cm/V）
    P.Vxm = 4 / P.kx;                                                // 掃描電壓振幅：讓 X 掃過 ±4 cm
    P.Vhit = 2 * P.d * P.d * P.Va / (P.L * P.L);                     // |V_y| 超過此值就打到板
    return P;
  }
  // 瞬間的偏向電壓
  function volts(P, t) {
    if (P.mode === 'dc') return { vy: P.Vd, vx: 0 };
    const fy = P.ratio * P.f;
    if (P.mode === 'scope') {
      const ph = t * P.f - Math.floor(t * P.f);
      return { vy: P.Vd * Math.sin(TAU2 * fy * t), vx: P.Vxm * (2 * ph - 1) };
    }
    return { vy: P.Vd * Math.sin(TAU2 * fy * t + P.phi), vx: P.Vxm * Math.sin(TAU2 * P.f * t) };
  }
  // 側視圖軌跡：給定 V_y，回傳 y(z)（cm），以及終點
  function path(P, vy) {
    const k1 = vy / (4 * P.d * P.Va);                // 板內 y = k1 z²
    const slope = vy * P.L / (2 * P.d * P.Va);        // 出板後斜率 tanθ
    const yL = k1 * P.L * P.L;
    const y = z => (z <= 0 ? 0 : z <= P.L ? k1 * z * z : yL + slope * (z - P.L));
    const zS = P.L + P.D;
    let end = { z: zS, kind: 'screen' };
    if (Math.abs(yL) > P.d / 2) end = { z: Math.sqrt((P.d / 2) / Math.abs(k1)), kind: 'plate' };
    else if (Math.abs(y(zS)) > SCREEN) {
      // 光點超出螢幕：找出電子打到管壁的位置
      let z = P.L;
      while (z < zS && Math.abs(y(z)) < env(P, z)) z += 0.05;
      end = { z: Math.min(z, zS), kind: 'wall' };
    }
    return { y, k1, slope, yL, Y: y(zS), end };
  }
  // 玻璃管的半高（cm）：管頸 → 漏斗 → 螢幕
  function env(P, z) {
    if (z <= P.L) return NECK;
    return NECK + (ENV_END - NECK) * Math.min(1, (z - P.L) / (0.75 * P.D));
  }

  // ---------- 側視圖 ----------
  function drawSide(api, ctx, r, P, V, tr, compact, dt) {
    panel(ctx, r, '#f8fafc');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    const zK = -8.5, zA = -4.2, zMin = -9.6, zMax = P.L + P.D + 1.2;
    const padL = compact ? 10 : 20, padR = compact ? 12 : 26;
    const sx = (r.w - padL - padR) / (zMax - zMin);
    const yC = r.y + r.h * (compact ? 0.5 : 0.47);
    const sy = Math.min((r.h * (compact ? 0.5 : 0.47) - 24) / ENV_END, sx * 2.5);
    const X = z => r.x + padL + (z - zMin) * sx, Y = y => yC - y * sy;
    const zS = P.L + P.D;

    // 玻璃管外形
    ctx.fillStyle = '#eef2f7'; ctx.strokeStyle = C.glass; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(X(zMin + 0.3), Y(NECK));
    for (let z = P.L; z <= zS + 1e-9; z += 0.25) ctx.lineTo(X(z), Y(env(P, z)));
    ctx.lineTo(X(zS + 0.5), Y(ENV_END)); ctx.lineTo(X(zS + 0.5), Y(-ENV_END));
    for (let z = zS; z >= P.L - 1e-9; z -= 0.25) ctx.lineTo(X(z), Y(-env(P, z)));
    ctx.lineTo(X(zMin + 0.3), Y(-NECK));
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // 螢光幕（側面）
    ctx.strokeStyle = `rgb(${PH.join(',')})`; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(X(zS), Y(SCREEN)); ctx.lineTo(X(zS), Y(-SCREEN)); ctx.stroke();
    ctx.strokeStyle = '#15803d'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(zS) - 2.5, Y(SCREEN)); ctx.lineTo(X(zS) - 2.5, Y(-SCREEN)); ctx.stroke();
    // 中心軸
    dashed(ctx, X(zK), yC, X(zS), yC, '#cbd5e1', [4, 5], 1);

    // 電子槍：陰極 K、陽極 A，與加速電壓 V_a
    {
      const kx = X(zK), ax = X(zA);
      ctx.fillStyle = '#64748b'; ctx.fillRect(kx - 4, Y(0.8), 6, 1.6 * sy);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.4;
      ctx.beginPath(); for (let k = 0; k <= 6; k++) { const yy = Y(0.6) + k * (1.2 * sy / 6); ctx.lineTo(kx - 9 + (k % 2 ? 3 : -3), yy); } ctx.stroke();
      ctx.fillStyle = '#475569';
      ctx.fillRect(ax - 3, Y(NECK - 0.15), 6, (NECK - 0.15 - 0.25) * sy);
      ctx.fillRect(ax - 3, Y(-0.25), 6, (NECK - 0.15 - 0.25) * sy);
      const yb = Y(-NECK) + (compact ? 26 : 34);
      ctx.strokeStyle = C.wire || '#334155'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(kx - 1, Y(-0.8)); ctx.lineTo(kx - 1, yb); ctx.lineTo(ax, yb); ctx.lineTo(ax, Y(-NECK + 0.15)); ctx.stroke();
      const bx = (kx + ax) / 2;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(bx - 8, yb - 12, 16, 24);
      ctx.strokeStyle = C.ink; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(bx + 5, yb - 11); ctx.lineTo(bx + 5, yb + 11); ctx.stroke();   // 長線（+）接陽極
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(bx - 4, yb - 6); ctx.lineTo(bx - 4, yb + 6); ctx.stroke();
      ctx.font = `700 13px ${FONT}`;
      text(ctx, `V_a = ${P.Va} V`, SIM_KIT.fitX(ctx, `V_a = ${P.Va} V`, bx, 'center', r.x + 6, r.x + r.w - 6), yb + (compact ? 22 : 24), C.ink, { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
      if (!compact) {
        text(ctx, 'K（陰極）', kx - 4, Y(NECK) - 14, C.ink, { size: 13, bold: true, align: 'center' });
        text(ctx, 'A（陽極）', ax, Y(NECK) - 14, C.ink, { size: 13, bold: true, align: 'center' });
        text(ctx, '電子槍', (kx + ax) / 2, Y(NECK) - 34, C.muted, { size: 13, align: 'center' });
      } else {
        text(ctx, 'K', kx - 4, Y(NECK) - 11, C.ink, { size: 13, bold: true, align: 'center' });
        text(ctx, 'A', ax, Y(NECK) - 11, C.ink, { size: 13, bold: true, align: 'center' });
      }
    }

    // 水平偏向板（與紙面平行，側視看到板面；只畫半透明）
    {
      const z0 = P.L + GAPX, z1 = z0 + LX, hh = Math.min(env(P, z0), DX / 2 + 0.3);
      ctx.fillStyle = 'rgba(13,148,136,.10)'; ctx.strokeStyle = 'rgba(13,148,136,.55)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.rect(X(z0), Y(hh), (z1 - z0) * sx, 2 * hh * sy); ctx.fill(); ctx.stroke();
      if (!compact && tr.end.kind !== 'plate') text(ctx, '水平偏向板（X）', (X(z0) + X(z1)) / 2, Y(env(P, z1)) - 14, C.Vx, { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
      else text(ctx, 'X 板', (X(z0) + X(z1)) / 2, Y(env(P, z1)) - 11, C.Vx, { size: 13, bold: true, align: 'center', halo: '#f8fafc' });
    }

    // 垂直偏向板、電場
    const vy = V.vy;
    {
      const x0 = X(0), x1 = X(P.L), yt = Y(P.d / 2), yb = Y(-P.d / 2);
      const Ef = Math.min(1, Math.abs(vy) / 200);
      if (Math.abs(vy) > 0.5) {
        const n = compact ? 3 : 5, down = vy > 0;       // vy > 0：上板為正，電場向下
        ctx.save(); ctx.globalAlpha = 0.35 + 0.65 * Ef;
        for (let k = 0; k < n; k++) {
          const x = x0 + (k + 0.5) * (x1 - x0) / n, m = 5;
          if (down) api.drawArrow(ctx, x, yt + m, x, yb - m, C.E, 0.75);
          else api.drawArrow(ctx, x, yb - m, x, yt + m, C.E, 0.75);
        }
        ctx.restore();
      }
      ctx.fillStyle = '#334155';
      ctx.fillRect(x0, yt - 5, x1 - x0, 5); ctx.fillRect(x0, yb, x1 - x0, 5);
      const top = vy >= 0 ? '+' : '−', bot = vy >= 0 ? '−' : '+';
      if (Math.abs(vy) > 0.5) {
        text(ctx, top, x0 - 9, yt - 2, top === '+' ? C.pos : C.neg, { size: 15, bold: true, align: 'center' });
        text(ctx, bot, x0 - 9, yb + 3, bot === '+' ? C.pos : C.neg, { size: 15, bold: true, align: 'center' });
      }
      const lab = compact ? `Y 板 ${sg(vy, 0)} V` : `垂直偏向板（Y）V = ${sg(vy, 0)} V`;
      text(ctx, lab, (x0 + x1) / 2, Y(NECK) - (compact ? 11 : 14), C.Vy, { size: 13, bold: true, align: compact ? 'center' : 'center', halo: '#f8fafc' });
      // 尺寸：L、d
      if (!compact) {
        const yd = Y(-NECK) + 14;
        dashed(ctx, x0, yd, x1, yd, C.axis, [2, 3], 1);
        text(ctx, `L = ${P.L} cm`, (x0 + x1) / 2, yd + 12, C.axis, { size: 13, align: 'center' });
        const yD = Y(-ENV_END) + 16;
        dashed(ctx, x1, yD, X(zS), yD, C.axis, [2, 3], 1);
        text(ctx, `D = ${P.D} cm（板末端到螢幕）`, (x1 + X(zS)) / 2, yD + 12, C.axis, { size: 13, align: 'center', halo: '#f8fafc' });
      }
    }

    // 電子束
    const zEnd = tr.end.z;
    ctx.save();
    ctx.strokeStyle = 'rgba(37,99,235,.18)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const beamPath = () => { ctx.beginPath(); ctx.moveTo(X(zK), Y(0)); for (let z = 0; z <= zEnd + 1e-9; z += Math.min(0.1, zEnd / 60 + 0.01)) ctx.lineTo(X(z), Y(tr.y(z))); ctx.lineTo(X(zEnd), Y(tr.y(zEnd))); };
    beamPath(); ctx.stroke();
    ctx.strokeStyle = C.beam; ctx.lineWidth = 1.6; beamPath(); ctx.stroke();
    ctx.restore();
    // 電子（點）：在 K→A 間由靜止等加速，之後等速；點的間隔代表相等時間
    {
      const accLen = zA - zK, vDisp = (compact ? 14 : 22) * Math.sqrt(P.Va / 1000);   // cm/s（畫面時間，示意）
      const tAcc = 2 * accLen / vDisp, tTot = tAcc + (zEnd - zA) / vDisp, gapT = compact ? 0.42 : 0.32;
      dotPhase = (dotPhase + dt) % 1000;
      ctx.fillStyle = C.beam;
      for (let k = 0; k * gapT < tTot + gapT; k++) {
        const tt = ((dotPhase + k * gapT) % (Math.ceil(tTot / gapT) * gapT));
        if (tt > tTot) continue;
        const z = tt < tAcc ? zK + 0.5 * (vDisp / tAcc) * tt * tt : zA + vDisp * (tt - tAcc);
        if (z > zEnd) continue;
        ctx.beginPath(); ctx.arc(X(z), Y(tr.y(z)), 2.6, 0, TAU2); ctx.fill();
      }
    }

    // 終點
    const ex = X(zEnd), ey = Y(tr.y(zEnd));
    if (tr.end.kind === 'plate') {
      ctx.fillStyle = 'rgba(234,88,12,.35)'; ctx.beginPath(); ctx.arc(ex, ey, 9, 0, TAU2); ctx.fill();
      ctx.fillStyle = C.E; ctx.beginPath(); ctx.arc(ex, ey, 4, 0, TAU2); ctx.fill();
      api.drawSceneLabel(ctx, Math.min(r.x + r.w - 10, ex + (compact ? 150 : 210)), vy > 0 ? Y(NECK) - (compact ? 56 : 64) : Y(-NECK) + 30, compact ? '打到偏向板！' : `打到偏向板！|V| > 2d²V_a/L² = ${P.Vhit.toFixed(0)} V`, 'right');
    } else if (tr.end.kind === 'wall') {
      ctx.fillStyle = 'rgba(100,116,139,.4)'; ctx.beginPath(); ctx.arc(ex, ey, 6, 0, TAU2); ctx.fill();
    } else {
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 12);
      g.addColorStop(0, `rgba(${PH.join(',')},1)`); g.addColorStop(1, `rgba(${PH.join(',')},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, 12, 0, TAU2); ctx.fill();
      // Y 的標示
      if (Math.abs(tr.Y) > 0.3) {
        const xm = X(zS) - (compact ? 12 : 18);
        ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
        api.drawArrow(ctx, xm, yC, xm, ey, C.ink, 0.6);
        text(ctx, 'Y', xm - 6, (yC + ey) / 2, C.ink, { size: 14, bold: true, align: 'right', halo: '#eef2f7' });
      }
    }
    // 標題
    const sc = sy / sx;
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, compact ? '側視圖（示意）' : `側視圖：電子束受垂直偏向板偏轉（${Math.abs(sc - 1) > 0.15 ? '水平與垂直比例不同，' : ''}偏向板細節見下方放大圖）`);
    ctx.restore();
  }

  // ---------- 螢幕正面 ----------
  function drawScreen(api, ctx, r, P, t, V, tr, compact) {
    panel(ctx, r);
    const s = Math.min(r.w - 16, r.h - 34);
    const face = { x: r.x + (r.w - s) / 2, y: r.y + 28, w: s, h: s };
    text(ctx, compact ? '螢光幕正面（每格 1 cm）' : '螢光幕正面（每格 1 cm）', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    ctx.save();
    ctx.fillStyle = '#0b1220';
    ctx.beginPath(); ctx.roundRect(face.x, face.y, face.w, face.h, 14); ctx.fill();
    ctx.clip();
    const k = (s / 2 - 8) / SCREEN, cx = face.x + s / 2, cy = face.y + s / 2;
    const SX = x => cx + x * k, SY = y => cy - y * k;
    ctx.strokeStyle = 'rgba(148,163,184,.22)'; ctx.lineWidth = 1;
    for (let i = -SCREEN; i <= SCREEN; i++) {
      ctx.beginPath(); ctx.moveTo(SX(i), SY(-SCREEN)); ctx.lineTo(SX(i), SY(SCREEN)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(SX(-SCREEN), SY(i)); ctx.lineTo(SX(SCREEN), SY(i)); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(148,163,184,.45)';
    ctx.beginPath(); ctx.moveTo(SX(-SCREEN), cy); ctx.lineTo(SX(SCREEN), cy); ctx.moveTo(cx, SY(-SCREEN)); ctx.lineTo(cx, SY(SCREEN)); ctx.stroke();
    for (let i = -SCREEN; i <= SCREEN; i += 0.2) {
      ctx.beginPath(); ctx.moveTo(SX(i), cy - 3); ctx.lineTo(SX(i), cy + 3); ctx.moveTo(cx - 3, SY(i)); ctx.lineTo(cx + 3, SY(i)); ctx.stroke();
    }
    const spot = (x, y, a) => {
      const g = ctx.createRadialGradient(SX(x), SY(y), 0, SX(x), SY(y), 14);
      g.addColorStop(0, `rgba(220,255,230,${a})`); g.addColorStop(0.25, `rgba(${PH.join(',')},${0.9 * a})`); g.addColorStop(1, `rgba(${PH.join(',')},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(SX(x), SY(y), 14, 0, TAU2); ctx.fill();
    };
    ctx.globalCompositeOperation = 'lighter';
    if (P.mode === 'dc') {
      if (tr.end.kind === 'screen') spot(0, tr.Y, 1);
    } else {
      // 餘輝：取最近 PERSIST 秒內的光點位置，越舊越暗；回掃（鋸齒波跳回）與打到板的時刻不畫
      // 李沙育：餘輝涵蓋整個圖形的週期，才看得到完整封閉曲線
      const k2 = Math.round(P.ratio * 2);
      const Tp = P.mode === 'lissa' ? Math.min(3, Math.max(PERSIST, 2.04 * (k2 % 2 ? 2 : 1) / P.f)) : PERSIST;
      const n = Math.max(240, Math.min(3000, Math.round(Tp * P.f * Math.max(1, P.ratio) * 160)));
      const pts = [];
      for (let i = 0; i <= n; i++) {
        const tt = t - Tp + Tp * i / n;
        const v = volts(P, tt);
        const ok = Math.abs(v.vy) <= P.Vhit;
        const Y = v.vy * P.ky, Xc = v.vx * P.kx;
        pts.push(ok && Math.abs(Y) <= SCREEN + 0.4 ? { x: Xc, y: Y, age: t - tt } : null);
      }
      const buckets = 14;
      for (let b = 0; b < buckets; b++) {
        const i0 = Math.floor(n * b / buckets), i1 = Math.floor(n * (b + 1) / buckets);
        const age = Tp * (1 - (b + 0.5) / buckets), a = Math.exp(-age / (0.47 * Tp));
        for (const [wid, al] of [[7, 0.14], [2.4, 0.95]]) {
          ctx.strokeStyle = `rgba(${PH.join(',')},${al * a})`; ctx.lineWidth = wid; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath();
          let pen = false;
          for (let i = i0; i <= i1; i++) {
            const q = pts[i], prev = i > 0 ? pts[i - 1] : null;
            if (!q) { pen = false; continue; }
            if (pen && prev && Math.abs(q.x - prev.x) > 2) pen = false;   // 鋸齒波回掃：熄滅，不連線
            if (!pen) { ctx.moveTo(SX(q.x), SY(q.y)); pen = true; } else ctx.lineTo(SX(q.x), SY(q.y));
          }
          ctx.stroke();
        }
      }
      const vNow = volts(P, t);
      if (Math.abs(vNow.vy) <= P.Vhit && Math.abs(vNow.vy * P.ky) <= SCREEN + 0.4) spot(vNow.vx * P.kx, vNow.vy * P.ky, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (P.mode === 'dc' && tr.end.kind !== 'screen') {
      text(ctx, tr.end.kind === 'plate' ? '沒有光點：電子打到偏向板' : '光點超出螢幕', cx, cy + s * 0.3, '#fca5a5', { size: 13, bold: true, align: 'center' });
    }
    ctx.restore();
  }

  // ---------- 圖：直流模式 Y–V_d；示波模式 V_y(t)、V_x(t) ----------
  function drawYV(api, ctx, r, P, tr, compact) {
    panel(ctx, r);
    const pad = { l: 44, r: 14, t: 32, b: 26 };
    const vMax = 200, yMax = 6;
    const X = v => r.x + pad.l + (r.w - pad.l - pad.r) * (v + vMax) / (2 * vMax);
    const Y = y => r.y + pad.t + (r.h - pad.t - pad.b) * (yMax - y) / (2 * yMax);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let y = -6; y <= 6; y += 2) { ctx.beginPath(); ctx.moveTo(X(-vMax), Y(y)); ctx.lineTo(X(vMax), Y(y)); ctx.stroke(); text(ctx, `${y}`.replace('-', '−'), X(-vMax) - 5, Y(y), C.axis, { size: 12, align: 'right' }); }
    for (let v = -200; v <= 200; v += compact ? 100 : 50) { ctx.beginPath(); ctx.moveTo(X(v), Y(-yMax)); ctx.lineTo(X(v), Y(yMax)); ctx.stroke(); if (X(v) < r.x + r.w - 62) text(ctx, `${v}`.replace('-', '−'), X(v), r.y + r.h - 13, C.axis, { size: 12, align: 'center' }); }
    text(ctx, 'V_d（V）', r.x + r.w - 6, r.y + r.h - 13, C.axis, { size: 12, align: 'right' });
    ctx.strokeStyle = '#94a3b8';
    ctx.beginPath(); ctx.moveTo(X(-vMax), Y(0)); ctx.lineTo(X(vMax), Y(0)); ctx.moveTo(X(0), Y(-yMax)); ctx.lineTo(X(0), Y(yMax)); ctx.stroke();
    text(ctx, compact ? '螢幕偏移 Y（cm）對 V_d' : '螢幕偏移 Y（cm）對偏向電壓 V_d：直線，斜率 = 偏轉靈敏度', r.x + 10, r.y + 15, C.beam, { size: 13, bold: true });
    // 打到板的區域
    const vh = P.Vhit;
    ctx.fillStyle = 'rgba(234,88,12,.08)';
    if (vh < vMax) { ctx.fillRect(X(vh), Y(yMax), X(vMax) - X(vh), Y(-yMax) - Y(yMax)); ctx.fillRect(X(-vMax), Y(yMax), X(-vh) - X(-vMax), Y(-yMax) - Y(yMax)); }
    // 螢幕邊緣
    dashed(ctx, X(-vMax), Y(SCREEN), X(vMax), Y(SCREEN), '#15803d', [4, 4], 1.2);
    dashed(ctx, X(-vMax), Y(-SCREEN), X(vMax), Y(-SCREEN), '#15803d', [4, 4], 1.2);
    text(ctx, '螢幕邊緣', X(-vMax) + 6, Y(SCREEN) - 9, '#15803d', { size: 13 });
    // 直線 Y = k V（只畫到打到板為止）
    const vEnd = Math.min(vMax, vh);
    ctx.save(); ctx.beginPath(); ctx.rect(X(-vMax), Y(yMax), X(vMax) - X(-vMax), Y(-yMax) - Y(yMax)); ctx.clip();
    ctx.strokeStyle = C.beam; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(X(-vEnd), Y(-vEnd * P.ky)); ctx.lineTo(X(vEnd), Y(vEnd * P.ky)); ctx.stroke();
    ctx.restore();
    if (vh < vMax) {
      dashed(ctx, X(vh), Y(yMax), X(vh), Y(-yMax), C.E, [5, 4], 1.4);
      dashed(ctx, X(-vh), Y(yMax), X(-vh), Y(-yMax), C.E, [5, 4], 1.4);
      text(ctx, compact ? '打到板' : '打到偏向板', X(vh) + 5, Y(yMax) + 12, C.E, { size: 13, bold: true, halo: '#fff' });
    }
    // 目前的點
    const yy = P.Vd * P.ky;
    const hit = Math.abs(P.Vd) > vh;
    ctx.fillStyle = hit ? C.E : C.ink;
    ctx.beginPath(); ctx.arc(X(P.Vd), Y(Math.max(-yMax, Math.min(yMax, hit ? 0 : yy))), 5.5, 0, TAU2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
    const note = compact ? `斜率 ${P.ky.toFixed(4)} cm/V` : `斜率 = L(L/2 + D)/(2dV_a) = ${P.ky.toFixed(4)} cm/V`;
    const nx = X(-vMax) + 8, ny = Y(SCREEN) + 18;
    text(ctx, note, nx, ny, C.ink, { size: 13, halo: '#fff' });
    text(ctx, compact ? 'V_a 加倍 → 斜率減半' : 'V_a 加倍 → 斜率減半；與 e、m 無關', nx, ny + 20, C.muted, { size: 13, halo: '#fff' });
  }

  function drawSignals(api, ctx, r, P, t, compact) {
    const gap = 8, hh = (r.h - gap) / 2;
    const Tw = Math.max(0.6, Math.min(4, 2 / P.f));
    const rows = [
      { key: 'vy', name: P.mode === 'scope' ? '垂直板 V_y = V₀ sin(2πf_y t)' : `垂直板 V_y = V₀ sin(2πf_y t + φ)`, color: C.Vy, amp: Math.max(1, Math.abs(P.Vd)) },
      { key: 'vx', name: P.mode === 'scope' ? '水平板 V_x：鋸齒波（掃描）' : '水平板 V_x = V₀ₓ sin(2πf_x t)', color: C.Vx, amp: P.Vxm }
    ];
    rows.forEach((row, k) => {
      const b = { x: r.x, y: r.y + k * (hh + gap), w: r.w, h: hh };
      panel(ctx, b);
      const pad = { l: 46, r: 14, t: 28, b: 10 };
      const X = tt => b.x + pad.l + (b.w - pad.l - pad.r) * (tt - (t - Tw)) / Tw;
      const amp = row.amp * 1.15;
      const Y = v => b.y + pad.t + (b.h - pad.t - pad.b) * (amp - v) / (2 * amp);
      ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
      for (const v of [-row.amp, 0, row.amp]) { ctx.beginPath(); ctx.moveTo(X(t - Tw), Y(v)); ctx.lineTo(X(t), Y(v)); ctx.stroke(); text(ctx, `${sg(v, 0)}`, X(t - Tw) - 5, Y(v), C.axis, { size: 12, align: 'right' }); }
      text(ctx, compact ? row.name.replace(/：.*/, '') : `${row.name}（V）`, b.x + 10, b.y + 14, row.color, { size: 13, bold: true });
      ctx.save(); ctx.beginPath(); ctx.rect(X(t - Tw), b.y + 2, X(t) - X(t - Tw), b.h - 4); ctx.clip();
      ctx.strokeStyle = row.color; ctx.lineWidth = 2.2; ctx.beginPath();
      const n = 300; let prev = null;
      for (let i = 0; i <= n; i++) {
        const tt = t - Tw + Tw * i / n, v = volts(P, tt)[row.key];
        if (prev !== null && Math.abs(v - prev) > row.amp) ctx.moveTo(X(tt), Y(v)); else if (i) ctx.lineTo(X(tt), Y(v)); else ctx.moveTo(X(tt), Y(v));
        prev = v;
      }
      ctx.stroke(); ctx.restore();
      const vNow = volts(P, t)[row.key];
      ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(X(t), Y(vNow), 4.5, 0, TAU2); ctx.fill();
      if (row.key === 'vy' && P.Vhit < amp) {
        dashed(ctx, X(t - Tw), Y(P.Vhit), X(t), Y(P.Vhit), C.E, [4, 4], 1.2);
        dashed(ctx, X(t - Tw), Y(-P.Vhit), X(t), Y(-P.Vhit), C.E, [4, 4], 1.2);
        if (!compact) text(ctx, '超過此值打到板', X(t) - 8, Y(P.Vhit) - 9, C.E, { size: 13, align: 'right', halo: '#fff' });
      }
    });
    text(ctx, `最近 ${Tw.toFixed(2)} s`, r.x + r.w - 12, r.y + hh + gap + 14, C.muted, { size: 13, align: 'right' });
  }

  // ---------- 偏向板放大圖：板內拋物線、電力、速度分量與反向延長線 ----------
  function drawPlates(api, ctx, r, P, V, tr, t, compact) {
    panel(ctx, r, '#f8fafc');
    ctx.save(); ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 8); ctx.clip();
    text(ctx, compact ? '偏向板放大圖' : '偏向板放大圖：板內拋物線，出板後直線', r.x + 10, r.y + 15, C.ink, { size: 13, bold: true });
    const vy = V.vy;
    const zA = -0.28 * P.L, zB = 1.75 * P.L;
    const padL = compact ? 26 : 44, padR = 14, top = r.y + 40, bottom = r.y + r.h - 30;
    const yR = P.d / 2 * 1.32;
    const sx = (r.w - padL - padR) / (zB - zA), sy = (bottom - top) / (2 * yR);
    const X = z => r.x + padL + (z - zA) * sx, Y = y => (top + bottom) / 2 - y * sy;
    const x0 = X(0), x1 = X(P.L), yt = Y(P.d / 2), yb = Y(-P.d / 2);
    // 電場
    if (Math.abs(vy) > 0.5) {
      const n = compact ? 5 : 8, down = vy > 0, al = 0.35 + 0.65 * Math.min(1, Math.abs(vy) / 200);
      ctx.save(); ctx.globalAlpha = al;
      for (let k = 0; k < n; k++) {
        const x = x0 + (k + 0.5) * (x1 - x0) / n;
        if (down) api.drawArrow(ctx, x, yt + 8, x, yb - 8, C.E, 0.8); else api.drawArrow(ctx, x, yb - 8, x, yt + 8, C.E, 0.8);
      }
      ctx.restore();
      text(ctx, 'E', x1 + 8, vy > 0 ? yb - 12 : yt + 12, C.E, { size: 14, bold: true, halo: '#f8fafc' });
    }
    ctx.fillStyle = '#334155'; ctx.fillRect(x0, yt - 7, x1 - x0, 7); ctx.fillRect(x0, yb, x1 - x0, 7);
    if (Math.abs(vy) > 0.5) {
      const tp = vy > 0 ? '+' : '−', bt = vy > 0 ? '−' : '+';
      text(ctx, tp, x0 - 10, yt - 4, tp === '+' ? C.pos : C.neg, { size: 16, bold: true, align: 'center' });
      text(ctx, bt, x0 - 10, yb + 4, bt === '+' ? C.pos : C.neg, { size: 16, bold: true, align: 'center' });
    }
    // 尺寸
    text(ctx, `L = ${P.L} cm`, (x0 + x1) / 2, yb + 18, C.axis, { size: 13, align: 'center' });
    {
      const bx = r.x + (compact ? 10 : 18);
      ctx.strokeStyle = C.axis; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(bx + 4, yt); ctx.lineTo(bx, yt); ctx.lineTo(bx, yb); ctx.lineTo(bx + 4, yb); ctx.stroke();
      if (compact) text(ctx, `d = ${P.d} cm`, bx, yb + 18, C.axis, { size: 13 });
      else { text(ctx, 'd', bx + 6, (yt + yb) / 2 - 10, C.axis, { size: 13, bold: true }); text(ctx, `${P.d} cm`, bx + 4, (yt + yb) / 2 + 8, C.axis, { size: 12 }); }
    }
    // 軸線與軌跡
    dashed(ctx, X(zA), Y(0), X(zB), Y(0), '#cbd5e1', [4, 5], 1);
    const zEnd = tr.end.kind === 'plate' ? tr.end.z : zB;
    ctx.save(); ctx.beginPath(); ctx.rect(r.x, top - 14, r.w, bottom - top + 28); ctx.clip();
    ctx.strokeStyle = 'rgba(37,99,235,.18)'; ctx.lineWidth = 6;
    const bp = () => { ctx.beginPath(); ctx.moveTo(X(zA), Y(0)); for (let i = 0; i <= 120; i++) { const z = Math.max(0, zEnd * i / 120); ctx.lineTo(X(z), Y(tr.y(z))); } };
    bp(); ctx.stroke(); ctx.strokeStyle = C.beam; ctx.lineWidth = 2; bp(); ctx.stroke();
    // 反向延長線
    if (api.$('crt-extrap').checked && tr.end.kind !== 'plate' && Math.abs(vy) > 0.5) {
      dashed(ctx, X(P.L / 2), Y(0), X(P.L), Y(tr.yL), '#64748b', [5, 4], 1.4);
      ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(X(P.L / 2), Y(0), 3.5, 0, TAU2); ctx.fill();
      text(ctx, compact ? 'L/2' : '反向延長線交於 L/2', X(P.L / 2), Y(0) + (vy > 0 ? 15 : -15), C.muted, { size: 13, align: 'center', halo: '#f8fafc' });
      // 出板偏移 y
      const ex = X(P.L) + 8;
      if (Math.abs(tr.yL * sy) > 8) { ctx.strokeStyle = C.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex, Y(0)); ctx.lineTo(ex, Y(tr.yL)); ctx.stroke(); }
      text(ctx, `y = ${sg(tr.yL, 3)} cm`, ex + 5, (Y(0) + Y(tr.yL)) / 2 + (Math.abs(tr.yL * sy) > 8 ? 0 : (vy > 0 ? 12 : -12)), C.ink, { size: 13, bold: true, halo: '#f8fafc' });
    }
    ctx.restore();
    // 移動中的電子：力 F（指向正極板）與速度 v 的分量
    const showF = api.$('crt-forces').checked;
    const Tcyc = 2.6, z = zA + (zB - zA) * ((t / Tcyc) % 1);
    if (z <= zEnd) {
      const px = X(z), py = Y(tr.y(z));
      if (showF) {
        const dydz = z <= 0 ? 0 : z <= P.L ? 2 * tr.k1 * z : tr.slope;
        const Lx = compact ? 30 : 42, Ly = -Lx * dydz * sy / sx;
        if (Math.abs(Ly) > 3) {
          dashed(ctx, px, py, px + Lx, py, C.v, [3, 3], 1.2);
          api.drawArrow(ctx, px + Lx, py, px + Lx, py + Ly, C.v, 0.7);
        }
        api.drawArrow(ctx, px, py, px + Lx, py + Ly, C.v, 1);
        text(ctx, 'v', Math.min(px + Lx + 6, r.x + r.w - 20), Math.max(r.y + 14, Math.min(r.y + r.h - 14, py + Ly + (Ly < 0 ? -6 : 6))), C.v, { size: 14, bold: true });
        if (z > 0 && z < P.L && Math.abs(vy) > 0.5) {
          const dir = vy > 0 ? -1 : 1, Lf = compact ? 18 : 24;
          api.drawArrow(ctx, px, py, px, py + dir * Lf, C.F, 1.1);
          text(ctx, 'F = eE', px - 6, py + dir * (Lf - 2), C.F, { size: 13, bold: true, align: 'right', halo: '#f8fafc' });
        }
      }
      ctx.fillStyle = C.beam; ctx.beginPath(); ctx.arc(px, py, 4.5, 0, TAU2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (tr.end.kind === 'plate') {
      const ex = X(tr.end.z), ey = Y(tr.y(tr.end.z));
      ctx.fillStyle = 'rgba(234,88,12,.35)'; ctx.beginPath(); ctx.arc(ex, ey, 11, 0, TAU2); ctx.fill();
      ctx.fillStyle = C.E; ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, TAU2); ctx.fill();
      text(ctx, '打到板！', ex + 12, ey + (vy > 0 ? 14 : -14), C.E, { size: 13, bold: true, halo: '#f8fafc' });
    }
    if (!compact) text(ctx, '水平：等速 v｜鉛直：等加速 a = eE/m（像水平拋射）', r.x + r.w - 10, r.y + r.h - 13, C.muted, { size: 13, align: 'right' });
    ctx.restore();
  }

  const plugin = {
    html: String.raw`
<div class="module-head">
  <div><h2>電子束偏轉（示波管）</h2>
  <p class="module-copy">電子經加速電壓 <span data-latex="V_a"></span> 獲得速率 <span data-latex="v=\sqrt{2eV_a/m}"></span>，進入偏向板的均勻電場後走拋物線，出板後走直線打到螢光幕：<span data-latex="Y=\dfrac{V_dL}{2dV_a}\left(\dfrac{L}{2}+D\right)"></span>，與電子的 e、m 無關。在垂直板加正弦波、水平板加鋸齒波掃描，螢幕上就畫出波形。</p></div>
  <div class="legend"><span class="blue"><i class="dot"></i>電子束</span><span class="orange"><i class="dot"></i>電場 E</span><span class="red"><i class="dot"></i>電力 F</span><span class="green"><i class="dot"></i>速度 v</span><span class="purple"><i class="dot"></i>垂直偏向電壓</span><span style="color:#0d9488"><i class="dot" style="background:#0d9488"></i>水平偏向電壓</span></div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="crt-b1">v<small></small></div>
  <div class="badge" id="crt-b2">E<small></small></div>
  <div class="badge" id="crt-b3">y<small></small></div>
  <div class="badge" id="crt-b4">Y<small></small></div>
</div>
<div class="plot-wrap"><canvas id="crt-canvas" role="img" aria-label="示波管側視圖：電子槍加速電子，經垂直偏向板偏轉後打到螢光幕；下方為螢光幕正面的光點與餘輝，以及偏移量對電壓的圖或偏向電壓的波形。"></canvas></div>
<div class="controls">
  <div class="control"><label for="crt-mode">模式</label>
    <select id="crt-mode"><option value="dc" selected>直流偏轉（固定電壓）</option><option value="scope">示波器：正弦波＋鋸齒波掃描</option><option value="lissa">李沙育圖形：兩板都加正弦波</option></select></div>
  <div class="control"><label for="crt-va">加速電壓 V_a：<span id="crt-va-out">1000 V</span></label>
    <input id="crt-va" type="range" min="200" max="2000" step="50" value="1000"></div>
  <div class="control"><label for="crt-vd"><span id="crt-vd-name">垂直偏向電壓 V_d</span>：<span id="crt-vd-out">100 V</span></label>
    <input id="crt-vd" type="range" min="-200" max="200" step="5" value="100"></div>
  <div class="control"><label for="crt-L">偏向板長 L：<span id="crt-L-out">4 cm</span></label>
    <input id="crt-L" type="range" min="2" max="6" step="0.5" value="4"></div>
  <div class="control"><label for="crt-d">板距 d：<span id="crt-d-out">1.5 cm</span></label>
    <input id="crt-d" type="range" min="0.8" max="2" step="0.1" value="1.5"></div>
  <div class="control"><label for="crt-D">板到螢幕 D：<span id="crt-D-out">18 cm</span></label>
    <input id="crt-D" type="range" min="10" max="26" step="1" value="18"></div>
  <div class="control"><label for="crt-f">水平頻率 f_x（示意，已放慢）：<span id="crt-f-out">3.0 Hz</span></label>
    <input id="crt-f" type="range" min="0.2" max="12" step="0.1" value="3"></div>
  <div class="control"><label for="crt-ratio">頻率比 f_y : f_x：<span id="crt-ratio-out">2</span></label>
    <input id="crt-ratio" type="range" min="0.5" max="5" step="0.5" value="2"></div>
  <div class="control"><label for="crt-phase">相位差 φ（李沙育）：<span id="crt-phase-out">90°</span></label>
    <input id="crt-phase" type="range" min="0" max="180" step="5" value="90"></div>
  <div class="control"><label for="crt-speed">播放速度：<span id="crt-speed-out">1.00x</span></label>
    <input id="crt-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset" data-set='{"crt-mode":"dc","crt-va":1000,"crt-vd":100,"crt-L":4,"crt-d":1.5,"crt-D":18}'>基本偏轉</button>
  <button type="button" class="preset" data-set='{"crt-mode":"dc","crt-va":400,"crt-vd":150,"crt-L":4,"crt-d":1.5,"crt-D":18}'>打到偏向板</button>
  <button type="button" class="preset" data-set='{"crt-mode":"scope","crt-va":1000,"crt-vd":120,"crt-L":4,"crt-d":1.5,"crt-D":18,"crt-f":3,"crt-ratio":2}'>示波器：顯示正弦波</button>
  <button type="button" class="preset" data-set='{"crt-mode":"lissa","crt-va":1000,"crt-vd":120,"crt-L":4,"crt-d":1.5,"crt-D":18,"crt-f":2,"crt-ratio":1.5,"crt-phase":90}'>李沙育圖形 3 : 2</button>
</div>
<div class="checks">
  <label class="check"><input type="checkbox" id="crt-forces" checked>顯示電力 F、速度 v</label>
  <label class="check"><input type="checkbox" id="crt-extrap" checked>顯示反向延長線（交於 L/2）</label>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先看「基本偏轉」：電子在偏向板內只受鉛直方向的固定電力 eE（像水平拋射），水平速度不變，所以軌跡是拋物線；出板後不受力走直線，反向延長線恰好通過板的中點 L/2，因此 <span data-latex="Y=\tan\theta\left(\tfrac{L}{2}+D\right)"></span>。拉 V_d：螢幕偏移 Y 與 V_d 成正比（下方直線）；把 V_a 加倍：電子較快、在板內時間較短，偏移減半。</p>
  <p><strong>強調：</strong>Y 的公式裡沒有 e 和 m：任何帶電粒子只要經同一個 V_a 加速，偏轉軌跡都一樣（只要電荷同號）。按「打到偏向板」：V_a 小、V_d 大時，板內偏移超過 d/2，電子撞到板上，螢幕沒有光點。切到「示波器」：水平板的鋸齒波讓光點等速向右掃、瞬間跳回；垂直板的正弦電壓讓光點上下動，兩者合起來，加上螢光幕的餘輝就畫出波形；頻率比 2 就看到 2 個完整波。「李沙育圖形」中頻率比與相位差決定圖形的形狀。</p>
  <p><strong>簡化：</strong>不考慮相對論效應（V_a ≤ 2000 V 時 v 約光速的 9%，誤差小於 1%）、板邊緣電場與重力。示波模式的頻率已大幅放慢，好讓學生看到光點移動；真實示波器的頻率是數百 Hz 到數 MHz。</p>
</section>
<style>#crt-canvas{height:min(76vh,680px);min-height:600px}
@media (max-width:760px){#crt-canvas{height:1110px;min-height:1090px}}</style>`,

    init(api) {},

    playback(api) { return api.number('crt-speed'); },

    reset() { lastT = null; },

    draw(api) {
      const P = read(api);
      const t = api.time;
      let dt = lastT === null ? 0 : t - lastT;
      if (dt < 0 || dt > 0.1) dt = dt < 0 ? 0 : 0.1;
      lastT = t;
      const V = volts(P, t);
      const tr = path(P, V.vy);

      // 介面
      const dc = P.mode === 'dc';
      api.setText('crt-va-out', `${P.Va} V`);
      api.setText('crt-vd-name', dc ? '垂直偏向電壓 V_d' : '垂直正弦波振幅 V₀');
      api.setText('crt-vd-out', `${sg(P.Vd, 0)} V`);
      api.setText('crt-L-out', `${P.L} cm`);
      api.setText('crt-d-out', `${P.d.toFixed(1)} cm`);
      api.setText('crt-D-out', `${P.D} cm`);
      api.setText('crt-f-out', `${P.f.toFixed(1)} Hz${dc ? '（直流模式不使用）' : ''}`);
      api.setText('crt-ratio-out', `${P.ratio}${P.mode === 'lissa' ? '' : P.mode === 'scope' ? '（螢幕上出現的波數）' : '（直流模式不使用）'}`);
      api.setText('crt-phase-out', `${Math.round(P.phi * 180 / Math.PI)}°${P.mode === 'lissa' ? '' : '（只用於李沙育）'}`);
      api.setText('crt-speed-out', `${api.number('crt-speed').toFixed(2)}x`);

      const E = V.vy / (P.d / 100), a = QE * Math.abs(E) / ME, tin = (P.L / 100) / P.v;
      api.$('crt-b1').innerHTML = `電子速率 v = ${sci(P.v)} m/s<small>${api.math('v=\\sqrt{2eV_a/m}')}，動能 eV_a = ${P.Va} eV（約光速的 ${(P.v / 2.998e8 * 100).toFixed(1)}%）</small>`;
      api.$('crt-b2').innerHTML = `板間電場 E = ${sci(Math.abs(E))} V/m<small>${dc ? '' : '瞬間值；'}${api.math('E=V_d/d')}，加速度 a = eE/m = ${sci(a)} m/s²；穿越時間 L/v = ${(tin * 1e9).toFixed(2)} ns</small>`;
      if (tr.end.kind === 'plate') {
        api.$('crt-b3').innerHTML = `打到偏向板！<small>板內偏移在 z = ${tr.end.z.toFixed(2)} cm 處就達 d/2；需 ${api.math('|V_d|\\le 2d^2V_a/L^2')} = ${P.Vhit.toFixed(0)} V</small>`;
      } else {
        api.$('crt-b3').innerHTML = `出板偏移 y = ${sg(tr.yL, 3)} cm<small>${api.math('y=\\dfrac{V_dL^2}{4dV_a}')}（拋物線）；偏轉角 tanθ = ${sg(tr.slope, 3)}</small>`;
      }
      if (dc) {
        api.$('crt-b4').innerHTML = tr.end.kind === 'plate' ? `螢幕上沒有光點<small>電子被偏向板吸收</small>`
          : `螢幕偏移 Y = ${sg(tr.Y, 2)} cm${tr.end.kind === 'wall' ? '（超出螢幕）' : ''}<small>${api.math('Y=\\dfrac{V_dL}{2dV_a}\\left(\\dfrac{L}{2}+D\\right)')}，與 e、m 無關</small>`;
      } else {
        const X = V.vx * P.kx;
        api.$('crt-b4').innerHTML = `光點 (X, Y) = (${sg(X, 2)}, ${tr.end.kind === 'plate' ? '—' : sg(tr.Y, 2)}) cm<small>X = ${P.kx.toFixed(4)} cm/V × V_x；Y = ${P.ky.toFixed(4)} cm/V × V_y（都與瞬間電壓成正比）</small>`;
      }

      // 版面
      const { ctx, w, h } = api.resizeCanvas(api.$('crt-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680, pad = 10;
      let rS, rF, rG, rM;
      if (compact) {
        rS = { x: pad, y: pad, w: w - 2 * pad, h: 230 };
        rM = { x: pad, y: rS.y + rS.h + pad, w: w - 2 * pad, h: 210 };
        const fs = Math.min(w - 2 * pad, 360);
        rF = { x: pad, y: rM.y + rM.h + pad, w: w - 2 * pad, h: fs + 28 - 16 };
        rG = { x: pad, y: rF.y + rF.h + pad, w: w - 2 * pad, h: Math.max(200, h - (rF.y + rF.h + pad) - 56) };
      } else {
        const sh = Math.round(h * 0.5);
        rS = { x: pad, y: pad, w: w - 2 * pad, h: sh };
        const bh = h - sh - 3 * pad;
        const fw = Math.min(bh - 28 + 16, 320);
        rF = { x: pad, y: sh + 2 * pad, w: fw, h: bh };
        const rest = w - fw - 4 * pad, mw = Math.round(rest * 0.5);
        rM = { x: pad * 2 + fw, y: sh + 2 * pad, w: mw, h: bh };
        rG = { x: pad * 3 + fw + mw, y: sh + 2 * pad, w: rest - mw, h: bh };
      }
      drawSide(api, ctx, rS, P, V, tr, compact, dt);
      drawPlates(api, ctx, rM, P, V, tr, t, compact);
      drawScreen(api, ctx, rF, P, t, V, tr, compact);
      if (dc) drawYV(api, ctx, rG, P, tr, compact);
      else drawSignals(api, ctx, rG, P, t, compact);
    }
  };

  window.SIM_PLUGINS[ID] = plugin;
})();
