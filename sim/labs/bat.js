// 蝙蝠超音波定位（回聲定位）。
// 聲速 v = 340 m/s（約 15 °C 的空氣）。蝙蝠在 t = 0 開始發出一段持續 τ 的超音波脈衝，目標（牆或昆蟲）靜止在距離 D 處。
// 靜止的蝙蝠：回聲延遲 t = 2D/v。發聲的 τ 期間耳朵被自己的叫聲蓋住，若回聲在 t < τ 就回來，兩者重疊而分辨不出，
//   所以能分辨的最近距離 D_min = vτ/2。
// 飛向目標（速度 u）：在 t_s 時刻發出的波前從 x = u·t_s 出發，到 D 反射後與蝙蝠相遇的時刻
//   t = [2D + (v − u)·t_s] / (v + u)。取 t_s = 0 得 t_e = 2D/(v + u)（聲音在跑，蝙蝠也在前進）。
//   聽到回聲時剩下的距離 D − u·t_e = D(v − u)/(v + u)。聽到後還要反應時間 t_r 才能轉向，期間再前進 u·t_r，
//   來得及的條件 D(v − u)/(v + u) ≥ u·t_r，即最短察覺距離 D = u·t_r·(v + u)/(v − u)。
//   回聲的持續時間被壓縮成 τ(v − u)/(v + u)（波數不變），所以頻率升高 f′ = f(v + u)/(v − u)（都卜勒效應：
//   靜止的牆先當「移動的觀察者」接收，再當靜止波源反射回移動的蝙蝠）。
// 波長 λ = v/f。目標尺寸比波長小很多時，聲波大多繞過去（繞射），回聲很弱；抓小昆蟲要用高頻（短波長）。
//   回聲強弱只是示意：取 (目標大小/λ)² 封頂於 1。
// 動畫是慢動作：聲音往返只有幾毫秒，畫面依情況放慢數十到數百倍（畫面上會標示放慢倍數）。
(() => {
  const ID = 'bat';
  const FONT = '"Times New Roman", "Tinos", "DFKai-SB", serif';
  const C = { out: '#2563eb', echo: '#ea580c', bat: '#334155', wall: '#94a3b8', over: '#be123c', ink: '#1f2933', grid: '#e2e8f0', frame: '#cbd5e1', axis: '#475569', ok: '#15803d', u: '#15803d' };
  const V = 340;            // 聲速 m/s
  const DISP_A = 3.8;       // 聲音往返階段在畫面上播放的秒數
  const DISP_B = 2.6;       // 反應時間階段播放的秒數
  const HOLD = 1.5;         // 結束後停留的秒數

  let state = { key: '', tStart: 0 };
  let lastNow = 0;

  // ---------- 物理 ----------
  function params(api) {
    const P = {
      target: api.$('bat-target').value,
      D: api.number('bat-D'), f: api.number('bat-f') * 1e3, tau: api.number('bat-tau') / 1e3,
      size: api.number('bat-size') / 1e3, u: api.number('bat-u'), tr: api.number('bat-tr'), v: V
    };
    const { D, v, u, tau } = P;
    P.wall = P.target === 'wall';
    P.moving = u > 0.001;
    P.te = 2 * D / (v + u);                                // 第一個波前回到蝙蝠
    P.teLast = (2 * D + (v - u) * tau) / (v + u);          // 最後一個波前回到蝙蝠
    P.tauEcho = P.teLast - P.te;                           // = τ(v−u)/(v+u)
    P.overlap = P.te < tau;
    P.Dmin = v * tau / 2;
    P.DminMove = tau * (v + u) / 2;
    P.lambda = v / P.f;
    P.gapAtEcho = D * (v - u) / (v + u);
    P.Dreact = u * P.tr * (v + u) / (v - u);
    P.ok = P.gapAtEcho >= u * P.tr - 1e-9;
    P.fEcho = P.f * (v + u) / (v - u);
    P.tHit = P.moving ? D / u : Infinity;
    P.echoAmp = P.wall ? 1 : Math.max(0.08, Math.min(1, Math.pow(P.size / P.lambda, 2)));
    P.weak = !P.wall && P.size < P.lambda;
    // 動畫階段（實際時間，秒）
    P.tA = Math.max(P.teLast, tau) * 1.12;
    P.tEnd = P.moving ? Math.max(P.tA, P.te + P.tr) : P.tA;
    P.key = [P.target, P.D, P.f, P.tau, P.size, P.u, P.tr].join('|');
    return P;
  }
  const batX = (P, t) => Math.min(P.u * Math.min(t, P.te + P.tr), P.D);     // 蝙蝠位置（m）
  // 畫面時間 → 實際時間（兩段慢動作）
  function physTime(P, td) {
    if (td <= DISP_A) return td / DISP_A * P.tA;
    if (P.tEnd <= P.tA) return P.tA;
    return P.tA + Math.min(1, (td - DISP_A) / DISP_B) * (P.tEnd - P.tA);
  }
  const dispLength = P => DISP_A + (P.tEnd > P.tA ? DISP_B : 0);

  // ---------- 繪圖小工具 ----------
  function text(ctx, s, x, y, color, size = 13, align = 'left', baseline = 'middle', weight = '') {
    ctx.fillStyle = color; ctx.font = `${weight}${size}px ${FONT}`;
    ctx.textAlign = align; ctx.textBaseline = baseline; ctx.fillText(s, x, y);
  }
  function tag(ctx, s, x, y, color, align = 'center', size = 13) {
    ctx.font = `bold ${size}px ${FONT}`;
    const tw = ctx.measureText(s).width;
    const left = align === 'left' ? x : align === 'right' ? x - tw : x - tw / 2;
    ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.fillRect(left - 4, y - 10, tw + 8, 20);
    text(ctx, s, x, y, color, size, align, 'middle', 'bold ');
  }
  function panel(ctx, r) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = C.frame; ctx.lineWidth = 1; ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  }
  function niceStep(span, target) {
    const raw = Math.max(1e-12, span / target);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / p;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
  }
  const fmtLen = m => m < 0.1 ? `${(m * 100).toFixed(1)} cm` : `${m.toFixed(m < 10 ? 2 : 1)} m`;
  const fmtMs = s => { const ms = s * 1e3; return `${ms.toFixed(ms < 10 ? 2 : 1)} ms`; };
  function hArrow(ctx, x1, x2, y, color) {   // 雙箭頭標距離
    if (Math.abs(x2 - x1) < 6) return;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
    for (const [x, d] of [[x1, 1], [x2, -1]]) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 7 * d, y - 4); ctx.lineTo(x + 7 * d, y + 4); ctx.closePath(); ctx.fill();
    }
  }
  // 蝙蝠剪影（俯視、頭朝右，翅膀上下展開），s = 大小 px，phase = 拍翅相位；嘴在 (16, 0)
  function drawBat(ctx, x, y, s, phase, turned) {
    ctx.save(); ctx.translate(x, y); ctx.scale((turned ? -1 : 1) * s / 40, s / 40);
    const k = 0.68 + 0.32 * Math.cos(phase);
    ctx.fillStyle = C.bat;
    for (const sy of [-1, 1]) {
      const p = (px, py) => [px, py * sy * k];
      ctx.beginPath();
      ctx.moveTo(...p(6, -3));
      ctx.quadraticCurveTo(...p(4, -22), ...p(-10, -34));     // 前緣
      ctx.quadraticCurveTo(...p(-10, -24), ...p(-16, -22));   // 後緣（扇形）
      ctx.quadraticCurveTo(...p(-17, -15), ...p(-24, -16));
      ctx.quadraticCurveTo(...p(-22, -9), ...p(-28, -7));
      ctx.quadraticCurveTo(...p(-20, -4), ...p(-14, -2));
      ctx.closePath(); ctx.fill();
    }
    ctx.beginPath(); ctx.ellipse(-4, 0, 13, 5.5, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.arc(10, 0, 6, 0, 2 * Math.PI); ctx.fill();
    for (const sy of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(10, 3 * sy); ctx.lineTo(20, 8 * sy); ctx.lineTo(14, 0.5 * sy); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function drawInsect(ctx, x, y, s) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(148,163,184,.55)';
    ctx.beginPath(); ctx.ellipse(-2, -s * 0.55, s * 0.55, s * 0.3, -0.5, 0, 2 * Math.PI); ctx.fill();
    ctx.beginPath(); ctx.ellipse(2, -s * 0.55, s * 0.55, s * 0.3, 0.5, 0, 2 * Math.PI); ctx.fill();
    ctx.fillStyle = '#475569'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.28, s * 0.6, 0, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }

  // ---------- 場景 ----------
  function drawScene(api, ctx, P, t, r, compact) {
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(r.x, r.y, r.w, r.h);
    const xL = r.x + (compact ? 66 : 96), xR = r.x + r.w - (compact ? 30 : 56);
    const X = x => xL + x / P.D * (xR - xL);
    const s = (xR - xL) / P.D;                       // px / m
    const yMid = r.y + r.h * 0.46;
    const halfH = r.h * 0.36;
    const xb = batX(P, t), Xb = X(xb);
    const crashed = P.moving && t >= P.tHit;

    // 目標
    if (P.wall) {
      ctx.fillStyle = '#e2e8f0'; ctx.fillRect(X(P.D), r.y + 8, r.x + r.w - X(P.D) - 8, r.h - 16);
      ctx.strokeStyle = C.wall; ctx.lineWidth = 1;
      ctx.save(); ctx.beginPath(); ctx.rect(X(P.D), r.y + 8, r.x + r.w - X(P.D) - 8, r.h - 16); ctx.clip();
      for (let k = -r.h; k < r.h + 60; k += 14) { ctx.beginPath(); ctx.moveTo(X(P.D), r.y + k); ctx.lineTo(X(P.D) + 60, r.y + k - 60); ctx.stroke(); }
      ctx.restore();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(X(P.D), r.y + 8); ctx.lineTo(X(P.D), r.y + r.h - 8); ctx.stroke();
    } else {
      drawInsect(ctx, X(P.D), yMid, compact ? 9 : 12);
    }

    // 波前：t_s 時刻發出的波前是以 (u·t_s) 為圓心、半徑 v(t − t_s) 的圓；反射波用鏡像波源（對牆或昆蟲）畫
    const emitEnd = Math.min(t, P.tau);
    const bandPx = V * P.tau * s;
    const nFr = Math.max(6, Math.min(48, Math.round(bandPx / 16)));
    ctx.lineWidth = compact ? 2 : 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i <= nFr; i += 1) {
      const ts = P.tau * i / nFr;
      if (ts > emitEnd) break;
      const c = P.u * ts;                          // 波前出發點
      const rad = V * (t - ts);
      const rpx = rad * s;
      if (rpx < 1) continue;
      const fade = 0.9;
      // 出去的波
      ctx.save(); ctx.beginPath();
      ctx.rect(Xb + 2, r.y, (P.wall ? X(P.D) : r.x + r.w) - Xb - 2, r.h); ctx.clip();
      const am = Math.asin(Math.min(1, halfH / rpx));
      ctx.strokeStyle = C.out; ctx.globalAlpha = fade * (P.wall || c + rad < P.D ? 1 : 0.35);
      ctx.beginPath(); ctx.arc(X(c), yMid, rpx, -am, am); ctx.stroke();
      ctx.restore();
      // 回聲
      const over = c + rad - P.D;                  // 超過目標的距離
      if (over > 0) {
        ctx.save(); ctx.beginPath(); ctx.rect(Xb + 2, r.y, X(P.D) - Xb - 2, r.h); ctx.clip();
        ctx.strokeStyle = C.echo; ctx.globalAlpha = fade * (0.25 + 0.75 * P.echoAmp);
        if (P.wall) {
          const ax = 2 * P.D - c;                  // 鏡像波源
          const a2 = Math.asin(Math.min(1, halfH / rpx));
          ctx.beginPath(); ctx.arc(X(ax), yMid, rpx, Math.PI - a2, Math.PI + a2); ctx.stroke();
        } else {
          const rp = over * s;                     // 昆蟲向四面八方散射
          ctx.beginPath(); ctx.arc(X(P.D), yMid, rp, Math.PI - Math.min(1.2, Math.asin(Math.min(1, halfH / Math.max(rp, 1)))), Math.PI + Math.min(1.2, Math.asin(Math.min(1, halfH / Math.max(rp, 1))))); ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1; ctx.lineCap = 'butt';

    // 蝙蝠
    const turned = P.moving && t >= P.te + P.tr && !crashed;
    const bs = compact ? 48 : 66;
    drawBat(ctx, turned ? Xb + 16 * bs / 40 : Xb - 16 * bs / 40, yMid, bs, api.time * 14, turned);
    const emitting = t < P.tau;
    const hearing = t >= P.te && t <= P.teLast;
    let status;
    if (crashed && !P.ok) status = P.wall ? '來不及轉向：撞上牆！' : '來不及反應：撲過頭';
    else if (emitting && hearing) status = '發聲中又收到回聲：重疊，聽不清';
    else if (emitting) status = '發出超音波脈衝';
    else if (hearing) status = '聽到回聲';
    else if (t < P.te) status = '等待回聲';
    else if (P.moving && t < P.te + P.tr) status = '聽到了，反應中（仍在前進）';
    else if (P.moving) status = P.ok ? (P.wall ? '來得及轉向' : '來得及反應') : (P.wall ? '來不及轉向：撞上牆！' : '來不及反應：撲過頭');
    else status = '回聲收完';
    api.drawSceneLabel(ctx, r.x + 8, r.y + 8, status);
    const slow = (DISP_A / P.tA);
    const slowTxt = t <= P.tA ? `慢動作：放慢約 ${Math.round(slow).toLocaleString()} 倍` : `慢動作：放慢約 ${Math.max(1, Math.round(DISP_B / Math.max(1e-6, P.tEnd - P.tA)))} 倍`;
    if (!compact) api.drawSceneLabel(ctx, r.x + r.w - 44, r.y + 8, `${slowTxt}｜波前間距為示意（實際 λ = ${(P.lambda * 1e3).toFixed(1)} mm）`, 'right');
    else text(ctx, slowTxt, r.x + 10, r.y + 52, C.axis, 13, 'left');

    // 底部尺規：距離 D，飛行時另標聽到回聲處、反應後位置
    const yR = r.y + r.h - (compact ? 22 : 26);
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(X(0), yR - 6); ctx.lineTo(X(0), yR + 6); ctx.stroke();
    if (!P.moving) {
      hArrow(ctx, X(0), X(P.D), yR, C.axis);
      tag(ctx, `D = ${fmtLen(P.D)}`, (X(0) + X(P.D)) / 2, yR, C.ink);
      if (P.overlap) {
        tag(ctx, `D < D_min = vτ/2 = ${fmtLen(P.Dmin)}：回聲與脈衝重疊`, r.x + 12, yR - 26, C.over, 'left');
      } else {
        const xm = X(P.Dmin);
        ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.over; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(xm, yR - 30); ctx.lineTo(xm, yR - 6); ctx.stroke(); ctx.restore();
        const near = xm < r.x + r.w * 0.5;
        tag(ctx, `D_min = vτ/2 = ${fmtLen(P.Dmin)}`, xm + (near ? 6 : -6), yR - 30, C.over, near ? 'left' : 'right');
      }
    } else {
      const xe = Math.min(P.D, P.u * P.te), xs = Math.min(P.D, P.u * (P.te + P.tr));
      const y2 = yR - 26;
      ctx.fillStyle = C.ink;
      for (const xx of [xe, xs]) { ctx.beginPath(); ctx.moveTo(X(xx), yR - 6); ctx.lineTo(X(xx), yR + 6); ctx.stroke(); }
      hArrow(ctx, X(xe), X(P.D), yR, C.axis);
      tag(ctx, `聽到回聲時剩 ${fmtLen(P.gapAtEcho)}`, (X(xe) + X(P.D)) / 2, yR, C.ink);
      if (t >= P.te) {
        hArrow(ctx, X(xe), X(Math.min(P.D, P.u * (P.te + P.tr))), y2, C.u);
        tag(ctx, `反應期間飛 u·t_r = ${fmtLen(P.u * P.tr)}`, Math.max(r.x + 110, Math.min(r.x + r.w - 110, (X(xe) + X(xs)) / 2)), y2 - 16, C.u);
      }
      // 速度箭頭
      if (!turned && !crashed) api.drawArrow(ctx, Xb + 14, yMid + (compact ? 28 : 38), Xb + 14 + (compact ? 34 : 50), yMid + (compact ? 28 : 38), C.u, 1);
      if (!turned && !crashed) text(ctx, `u = ${P.u.toFixed(1)} m/s`, Xb + 14, yMid + (compact ? 44 : 56), C.u, 13, 'left', 'middle', 'bold ');
    }
  }

  // ---------- 時間軸：發出的脈衝與聽到的回聲 ----------
  function drawTimeline(api, ctx, P, t, r, compact) {
    panel(ctx, r);
    const pad = { l: compact ? 52 : 70, r: 14, t: 30, b: 26 };
    const T = P.tA;
    const X = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / T;
    const rows = [r.y + pad.t + (r.h - pad.t - pad.b) * 0.27, r.y + pad.t + (r.h - pad.t - pad.b) * 0.76];
    const amp = (r.h - pad.t - pad.b) * 0.2;
    text(ctx, '時間軸：發出的脈衝與聽到的回聲（波形示意）', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const st = niceStep(T * 1e3, compact ? 4 : 7) / 1e3;
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let tt = 0; tt <= T + 1e-12; tt += st) {
      ctx.beginPath(); ctx.moveTo(X(tt), r.y + pad.t); ctx.lineTo(X(tt), r.y + r.h - pad.b); ctx.stroke();
      if (X(tt) < r.x + r.w - 56) text(ctx, `${+(tt * 1e3).toFixed(3)}`, X(tt), r.y + r.h - 12, C.axis, 12, 'center');
    }
    text(ctx, 't（ms）', r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
    // 重疊區
    if (P.overlap) {
      ctx.fillStyle = 'rgba(190,18,60,.12)';
      ctx.fillRect(X(P.te), r.y + pad.t, X(P.tau) - X(P.te), r.h - pad.t - pad.b);
      tag(ctx, '重疊', (X(P.te) + X(P.tau)) / 2, (rows[0] + rows[1]) / 2, C.over);
    }
    // 兩列：基準線 + 波包
    const names = [['發出', C.out], ['聽到', C.echo]];
    names.forEach(([n, col], k) => {
      ctx.strokeStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(X(0), rows[k]); ctx.lineTo(X(T), rows[k]); ctx.stroke();
      text(ctx, n, r.x + 8, rows[k], col, 13, 'left', 'middle', 'bold ');
    });
    const cycles = 9;   // 示意的週期數（實際 fτ 個週期太密畫不出來）；回聲波數相同，持續時間較短 → 頻率較高
    const pulse = (t0, dur, a, y, col, upTo) => {
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath();
      const n = 240; let started = false;
      for (let i = 0; i <= n; i += 1) {
        const tt = t0 + dur * i / n;
        if (tt > upTo) break;
        const ph = i / n;
        const env = Math.sin(Math.PI * ph) ** 0.6;
        const yy = y - a * env * Math.sin(2 * Math.PI * cycles * ph);
        if (!started) { ctx.moveTo(X(tt), yy); started = true; } else ctx.lineTo(X(tt), yy);
      }
      ctx.stroke();
    };
    pulse(0, P.tau, amp, rows[0], C.out, t);
    pulse(P.te, P.tauEcho, amp * (0.3 + 0.7 * P.echoAmp), rows[1], C.echo, t);
    // 淡色預告
    ctx.globalAlpha = 0.18; pulse(0, P.tau, amp, rows[0], C.out, 1e9); pulse(P.te, P.tauEcho, amp * (0.3 + 0.7 * P.echoAmp), rows[1], C.echo, 1e9); ctx.globalAlpha = 1;
    // 標示 t_e、τ
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = C.echo; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(X(P.te), rows[0] - amp * 0.2); ctx.lineTo(X(P.te), rows[1] + amp + 4); ctx.stroke(); ctx.restore();
    const teLab = `${P.moving ? '2D/(v+u)' : '2D/v'} = ${fmtMs(P.te)}`;
    const teX = X(P.te);
    const right = teX < r.x + r.w * 0.6;
    tag(ctx, teLab, teX + (right ? 6 : -6), rows[1] - amp - 8, C.echo, right ? 'left' : 'right');
    const tauX = X(P.tau);
    tag(ctx, `τ = ${fmtMs(P.tau)}`, Math.min(tauX + 6, r.x + r.w - 90), rows[0] - amp - 6, C.out, 'left');
    // 目前時間
    if (t <= T) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(X(t), r.y + pad.t); ctx.lineTo(X(t), r.y + r.h - pad.b); ctx.stroke();
    }
  }

  // ---------- 位置－時間圖（時空圖）----------
  function drawXT(api, ctx, P, t, r, compact) {
    panel(ctx, r);
    const pad = { l: compact ? 44 : 50, r: 14, t: 30, b: 26 };
    const T = P.tEnd * 1.04;
    const xMax = P.D * 1.12;
    const X = tt => r.x + pad.l + (r.w - pad.l - pad.r) * tt / T;
    const Y = x => r.y + r.h - pad.b - (r.h - pad.t - pad.b) * x / xMax;
    text(ctx, compact ? '位置－時間圖' : '位置－時間圖：聲音、蝙蝠與目標', r.x + 8, r.y + 15, C.ink, 13, 'left', 'middle', 'bold ');
    const st = niceStep(T * 1e3, compact ? 4 : 6) / 1e3, sx = niceStep(xMax, 4);
    ctx.strokeStyle = C.grid; ctx.lineWidth = 1;
    for (let tt = 0; tt <= T + 1e-12; tt += st) {
      ctx.beginPath(); ctx.moveTo(X(tt), Y(0)); ctx.lineTo(X(tt), Y(xMax)); ctx.stroke();
      if (X(tt) < r.x + r.w - 56) text(ctx, `${+(tt * 1e3).toFixed(3)}`, X(tt), r.y + r.h - 12, C.axis, 12, 'center');
    }
    for (let x = 0; x <= xMax + 1e-9; x += sx) {
      ctx.beginPath(); ctx.moveTo(X(0), Y(x)); ctx.lineTo(X(T), Y(x)); ctx.stroke();
      text(ctx, `${+x.toFixed(2)}`, X(0) - 5, Y(x), C.axis, 12, 'right');
    }
    text(ctx, 't（ms）', r.x + r.w - 6, r.y + r.h - 12, C.axis, 12, 'right');
    text(ctx, 'x（m）', r.x + pad.l + 4, r.y + pad.t + 8, C.axis, 12, 'left');
    // 目標
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(X(0), Y(P.D)); ctx.lineTo(X(T), Y(P.D)); ctx.stroke();
    text(ctx, P.wall ? '牆（目標）' : '昆蟲（目標）', X(T) - 4, Y(P.D) + 12, '#64748b', 13, 'right', 'middle', 'bold ');
    // 聲波帶：第一個與最後一個波前之間（出去藍、回來橘）
    const front = ts => { const c = P.u * ts; const tw = ts + (P.D - c) / V; const tb = (2 * P.D + (V - P.u) * ts) / (V + P.u); return { t0: ts, x0: c, tw, tb, xb: P.u * tb }; };
    const a = front(0), b = front(P.tau);
    const clipT = Math.min(t, T);
    ctx.save(); ctx.beginPath(); ctx.rect(X(0), r.y, X(clipT) - X(0), r.h); ctx.clip();
    ctx.fillStyle = 'rgba(37,99,235,.18)';
    ctx.beginPath(); ctx.moveTo(X(a.t0), Y(a.x0)); ctx.lineTo(X(a.tw), Y(P.D)); ctx.lineTo(X(b.tw), Y(P.D)); ctx.lineTo(X(b.t0), Y(b.x0)); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(234,88,12,.2)';
    ctx.beginPath(); ctx.moveTo(X(a.tw), Y(P.D)); ctx.lineTo(X(a.tb), Y(a.xb)); ctx.lineTo(X(b.tb), Y(b.xb)); ctx.lineTo(X(b.tw), Y(P.D)); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 2;
    for (const f of [a, b]) {
      ctx.strokeStyle = C.out; ctx.beginPath(); ctx.moveTo(X(f.t0), Y(f.x0)); ctx.lineTo(X(f.tw), Y(P.D)); ctx.stroke();
      ctx.strokeStyle = C.echo; ctx.beginPath(); ctx.moveTo(X(f.tw), Y(P.D)); ctx.lineTo(X(f.tb), Y(f.xb)); ctx.stroke();
    }
    ctx.restore();
    // 蝙蝠世界線
    const tStop = Math.min(P.te + P.tr, P.tHit);
    ctx.strokeStyle = C.bat; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(Math.min(P.te, clipT)), Y(Math.min(P.D, P.u * Math.min(P.te, clipT)))); ctx.stroke();
    if (P.moving && clipT > P.te) {
      ctx.save(); ctx.setLineDash([6, 4]);
      const t2 = Math.min(clipT, tStop);
      ctx.beginPath(); ctx.moveTo(X(P.te), Y(P.u * P.te)); ctx.lineTo(X(t2), Y(Math.min(P.D, P.u * t2))); ctx.stroke(); ctx.restore();
    }
    if (!P.moving) text(ctx, '蝙蝠（靜止）', X(T) - 4, Y(0) - 10, C.bat, 13, 'right', 'middle', 'bold ');
    // 聽到回聲的點
    if (clipT >= P.te) {
      ctx.fillStyle = C.echo; ctx.beginPath(); ctx.arc(X(P.te), Y(P.u * P.te), 4.5, 0, 2 * Math.PI); ctx.fill();
    }
    if (P.moving && clipT >= tStop - 1e-12) {
      const xs = Math.min(P.D, P.u * tStop);
      ctx.fillStyle = P.ok ? C.ok : C.over; ctx.beginPath(); ctx.arc(X(tStop), Y(xs), 5, 0, 2 * Math.PI); ctx.fill();
      const lab = P.ok ? `轉向，離目標 ${fmtLen(P.D - xs)}` : '撞上';
      tag(ctx, lab, X(tStop) - 8, Y(xs) + 16, P.ok ? C.ok : C.over, 'right');
    }
    if (P.moving && clipT >= P.te) {
      tag(ctx, '聽到回聲', X(P.te) + 8, Y(P.u * P.te) - 14, C.echo, 'left');
      tag(ctx, `反應 t_r = ${(P.tr * 1e3).toFixed(0)} ms`, (X(P.te) + X(Math.max(P.te, tStop))) / 2 + 30, Y(P.u * (P.te + tStop) / 2) + 22, C.bat, 'center');
    }
    if (t <= T) {
      ctx.strokeStyle = C.ink; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(X(t), Y(0)); ctx.lineTo(X(t), Y(xMax)); ctx.stroke();
    }
  }

  function syncVisibility(api) {
    api.$('bat-size').closest('.control').hidden = api.$('bat-target').value !== 'insect';
    api.$('bat-tr').closest('.control').hidden = !(api.number('bat-u') > 0);
  }

  window.SIM_PLUGINS = window.SIM_PLUGINS || {};
  window.SIM_PLUGINS[ID] = {
    html: String.raw`
<div class="module-head">
  <div><h2>蝙蝠超音波定位</h2>
  <p class="module-copy">蝙蝠發出一小段超音波，聽回聲回來花了多久，就知道目標多遠：<span data-latex="t=\dfrac{2D}{v}"></span>。脈衝持續時間 τ 限制了最近能分辨的距離，波長 <span data-latex="\lambda=v/f"></span> 決定能「看見」多小的昆蟲；邊飛邊聽時，還得留下反應時間。</p></div>
  <div class="legend" aria-label="蝙蝠超音波圖例">
    <span class="blue"><i class="dot"></i>發出的超音波</span>
    <span class="orange"><i class="dot"></i>回聲</span>
    <span><i class="dot" style="background:#334155"></i>蝙蝠</span>
    <span class="green"><i class="dot"></i>飛行速度 u、反應期間的距離</span>
    <span class="red"><i class="dot"></i>脈衝與回聲重疊</span>
  </div>
</div>
<div class="values" aria-live="polite">
  <div class="badge" id="bat-b1">回聲延遲<small></small></div>
  <div class="badge" id="bat-b2">最近可分辨距離<small></small></div>
  <div class="badge" id="bat-b3">波長<small></small></div>
  <div class="badge" id="bat-b4">反應時間<small></small></div>
</div>
<div class="plot-wrap"><canvas id="bat-canvas" role="img" aria-label="蝙蝠向牆或昆蟲發出超音波脈衝，波前向外傳播並反射成回聲；下方為發出與接收脈衝的時間軸，以及聲音、蝙蝠與目標的位置對時間圖。"></canvas></div>
<div class="controls">
  <div class="control"><label for="bat-target">目標：</label>
    <select id="bat-target"><option value="wall" selected>牆壁（大目標）</option><option value="insect">昆蟲（小目標）</option></select></div>
  <div class="control"><label for="bat-D">目標距離 D：<span id="bat-D-out">5.0 m</span></label>
    <input id="bat-D" type="range" min="0.2" max="20" step="0.1" value="5"></div>
  <div class="control"><label for="bat-f">超音波頻率 f：<span id="bat-f-out">40 kHz</span></label>
    <input id="bat-f" type="range" min="20" max="100" step="1" value="40"></div>
  <div class="control"><label for="bat-tau">脈衝持續時間 τ：<span id="bat-tau-out">3.0 ms</span></label>
    <input id="bat-tau" type="range" min="0.5" max="10" step="0.1" value="3"></div>
  <div class="control"><label for="bat-size">昆蟲大小：<span id="bat-size-out">6 mm</span></label>
    <input id="bat-size" type="range" min="1" max="20" step="0.5" value="6"></div>
  <div class="control"><label for="bat-u">蝙蝠飛向目標的速率 u：<span id="bat-u-out">0 m/s</span></label>
    <input id="bat-u" type="range" min="0" max="15" step="0.5" value="0"></div>
  <div class="control"><label for="bat-tr">反應時間 t_r：<span id="bat-tr-out">0.10 s</span></label>
    <input id="bat-tr" type="range" min="0.02" max="0.3" step="0.01" value="0.1"></div>
  <div class="control"><label for="bat-speed">播放速度：<span id="bat-speed-out">1.00x</span></label>
    <input id="bat-speed" type="range" min="0.1" max="2" step="0.05" value="1"></div>
</div>
<div class="presets">
  <button type="button" class="preset active" id="bat-p-rest">靜止蝙蝠測距</button>
  <button type="button" class="preset" id="bat-p-close">太近：回聲與脈衝重疊</button>
  <button type="button" class="preset" id="bat-p-fly">飛向牆壁：反應時間</button>
  <button type="button" class="preset" id="bat-p-bug">小昆蟲：需要高頻</button>
</div>
<section class="teacher-note">
  <p><strong>講法：</strong>先用「靜止蝙蝠測距」：聲音去程加回程共走 2D，所以 <span data-latex="t=2D/v"></span>；5 m 只要約 29 ms，動畫已放慢數百倍。再按「太近」：脈衝本身有長度 vτ（3 ms 約 1 m），目標比 vτ/2 近時，回聲在蝙蝠還沒叫完就回來，時間軸上兩段重疊，分辨不出來。真實蝙蝠靠近獵物時會把叫聲縮短到 1 ms 以下（拉 τ 滑桿看 D_min 變小）。</p>
  <p><strong>強調：</strong>邊飛邊聽時，聲音回程途中蝙蝠也在前進，所以回聲提早到 <span data-latex="t_e=\dfrac{2D}{v+u}"></span>，此時只剩 <span data-latex="D\dfrac{v-u}{v+u}"></span>；還要扣掉反應期間飛的 <span data-latex="u\,t_r"></span>，得到最短察覺距離 <span data-latex="D=u\,t_r\dfrac{v+u}{v-u}"></span>。回聲頻率因都卜勒效應升高為 <span data-latex="f'=f\dfrac{v+u}{v-u}"></span>。波長 λ = v/f：40 kHz 約 8.5 mm，比它小很多的蚊蟲幾乎不反射，所以要用更高的頻率（「小昆蟲」情境中把 f 往上拉）。</p>
</section>
<style>#bat-canvas{height:min(72vh,640px);min-height:540px}
@media (max-width:760px){#bat-canvas{height:780px;min-height:740px}}</style>`,

    init(api) {
      const ids = ['bat-target', 'bat-D', 'bat-f', 'bat-tau', 'bat-size', 'bat-u', 'bat-tr'];
      const presets = {
        'bat-p-rest': ['wall', 5, 40, 3, 6, 0, 0.1],
        'bat-p-close': ['wall', 0.4, 40, 3, 6, 0, 0.1],
        'bat-p-fly': ['wall', 1.5, 40, 2, 6, 10, 0.1],
        'bat-p-bug': ['insect', 3, 25, 2, 4, 0, 0.1]
      };
      const mark = id => document.querySelectorAll('#panel-bat .presets .preset').forEach(b => b.classList.toggle('active', b.id === id));
      for (const [id, vals] of Object.entries(presets)) {
        api.$(id).addEventListener('click', () => {
          ids.forEach((k, i) => { api.$(k).value = String(vals[i]); });
          mark(id); syncVisibility(api); state.key = ''; api.redraw();
        });
      }
      for (const id of ids) {
        api.$(id).addEventListener('input', () => { mark(null); syncVisibility(api); });
        api.$(id).addEventListener('change', () => { mark(null); syncVisibility(api); });
      }
      syncVisibility(api);
    },

    playback(api) { return api.number('bat-speed'); },

    reset() { state = { key: '', tStart: 0 }; lastNow = 0; },

    draw(api) {
      const P = params(api);
      const now = api.time;
      if (now < lastNow) state.key = '';
      lastNow = now;
      if (state.key !== P.key) state = { key: P.key, tStart: now };
      const td = Math.min((now - state.tStart) % (dispLength(P) + HOLD), dispLength(P));
      const t = physTime(P, td);

      api.setText('bat-D-out', `${P.D.toFixed(1)} m`);
      api.setText('bat-f-out', `${(P.f / 1e3).toFixed(0)} kHz`);
      api.setText('bat-tau-out', `${(P.tau * 1e3).toFixed(1)} ms`);
      api.setText('bat-size-out', `${(P.size * 1e3).toFixed(1)} mm`);
      api.setText('bat-u-out', P.moving ? `${P.u.toFixed(1)} m/s` : '0 m/s（靜止）');
      api.setText('bat-tr-out', `${P.tr.toFixed(2)} s`);
      api.setText('bat-speed-out', `${api.number('bat-speed').toFixed(2)}x`);

      api.$('bat-b1').innerHTML = P.moving
        ? `回聲延遲 t = ${fmtMs(P.te)}<small>${api.math('t_e=2D/(v+u)')}（邊飛邊等，比靜止的 ${fmtMs(2 * P.D / V)} 早）</small>`
        : `回聲延遲 t = ${fmtMs(P.te)}<small>${api.math('t=2D/v')}，v = ${V} m/s，去程＋回程</small>`;
      const b2 = api.$('bat-b2');
      b2.classList.toggle('warning', P.overlap);
      b2.innerHTML = `D_min = ${fmtLen(P.Dmin)}<small>${api.math('D_{\\min}=v\\tau/2')}；${P.overlap ? `D = ${fmtLen(P.D)} 太近：回聲到時仍在發聲（重疊）` : `D = ${fmtLen(P.D)}：叫完才收到回聲 ✓`}</small>`;
      const b3 = api.$('bat-b3');
      b3.classList.toggle('warning', P.weak);
      b3.innerHTML = `波長 λ = ${(P.lambda * 1e3).toFixed(1)} mm<small>${api.math('\\lambda=v/f')}；${P.wall ? '牆遠大於 λ：回聲強' : P.weak ? `昆蟲 ${(P.size * 1e3).toFixed(1)} mm < λ：回聲很弱，需 f ≳ v/尺寸 = ${(V / P.size / 1e3).toFixed(0)} kHz` : `昆蟲 ${(P.size * 1e3).toFixed(1)} mm ≥ λ：回聲夠強`}</small>`;
      const b4 = api.$('bat-b4');
      b4.classList.toggle('warning', P.moving && !P.ok);
      b4.innerHTML = P.moving
        ? `最短察覺距離 ${fmtLen(P.Dreact)}<small>${api.math('D=u\\,t_r(v+u)/(v-u)')}；D = ${fmtLen(P.D)} ${P.ok ? '來得及' : '來不及'}；回聲頻率 ${api.math("f'=f(v+u)/(v-u)")} = ${(P.fEcho / 1e3).toFixed(1)} kHz</small>`
        : `反應時間：蝙蝠靜止<small>把飛行速率 u 調大（或按「飛向牆壁」），看反應時間要求的最短察覺距離</small>`;

      const { ctx, w, h } = api.resizeCanvas(api.$('bat-canvas'));
      api.clearCanvas(ctx, w, h);
      const compact = w < 680;
      let scene, g1, g2;
      if (compact) {
        scene = { x: 6, y: 6, w: w - 12, h: 270 };
        const gy = scene.y + scene.h + 8, gh = (h - gy - 60) / 2;
        g1 = { x: 6, y: gy, w: w - 12, h: gh };
        g2 = { x: 6, y: gy + gh + 8, w: w - 12, h: gh };
      } else {
        scene = { x: 8, y: 8, w: w - 16, h: Math.round(h * 0.5) };
        const gy = scene.y + scene.h + 10, gh = h - gy - 8;
        const gw = (w - 16 - 12) / 2;
        g1 = { x: 8, y: gy, w: gw, h: gh };
        g2 = { x: 8 + gw + 12, y: gy, w: gw, h: gh };
      }
      ctx.save(); ctx.beginPath(); ctx.rect(scene.x, scene.y, scene.w, scene.h); ctx.clip();
      drawScene(api, ctx, P, t, scene, compact);
      ctx.restore();
      drawTimeline(api, ctx, P, t, g1, compact);
      drawXT(api, ctx, P, t, g2, compact);
    }
  };
})();
