    // 畫布字級下限：任何小於 12px 的字一律放大到 12px（坐標刻度可用 12px，其餘標籤用 13px 以上）。
    (() => {
      const proto = CanvasRenderingContext2D.prototype;
      const font = Object.getOwnPropertyDescriptor(proto, 'font');
      if (!font || !font.set) return;
      Object.defineProperty(proto, 'font', {
        configurable: true,
        get() { return font.get.call(this); },
        set(value) {
          font.set.call(this, String(value).replace(/(\d+(?:\.\d+)?)px/, (match, size) => Number(size) < 12 ? '12px' : match));
        }
      });
    })();
    const $ = id => document.getElementById(id);
    const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    let activeModule = 'standing';
    let activeOptics = 'mirror';
    let activeMechanics = 'circular';
    let activeAngular = 'gyro';
    let activeLight = 'refraction';
    let activeScatterScene = 'daylight';
    let activeScatterProcess = 'observer';
    let activeMirageScene = 'layers';
    let mirageTreeCache = { key: '', top: [], base: [] };
    let mirageSeaCache = { key: '', rays: [] };
    let mirageLayerTargets = [];
    let mirageCriticalLayer = 0;
    let activeElectromagnetism = 'brake';
    const emRenderView = { motor: 'apparatus', generator: 'apparatus' };
    let activeBrakeLayer = 'all';
    let activeMotorLayer = 'all';
    let cyclotronView = 'follow';
    const categoryLabs = window.SIM_LABS;
    const categoryNames = window.SIM_CATEGORY_NAMES;
    const labGroups = window.SIM_LAB_GROUPS;
    const lastLabByCategory = {};
    let activeCategory = 'wave';
    let mirrorLesson = 'image';
    let mirrorParallelMode = 'single';
    let running = true;
    // ---- 效能：只在看得到、而且畫面會變的時候才重畫 ----
    const subjects = window.SIM_SUBJECTS;
    const subjectOf = category => Object.keys(subjects).find(key => subjects[key].categories.includes(category)) || 'physics';
    const lastCategoryBySubject = {};
    let siteViewName = 'catalog';          // 'catalog'（總覽）| 'lab'（正在看某個實驗）
    let lastInteraction = performance.now();
    const PAUSED_REDRAW_MS = 1500;          // 暫停時，操作後繼續重畫這麼久（讓拖曳、滑桿、動畫收尾都跟得上）
    let failedDrawKey = null;               // 出錯的實驗先停止重畫，其他實驗照常運作
    let time = 0;
    let generatorAngle = Math.PI / 2;
    let cameraTracking = false;
    let cameraTrackPhase = 0;
    let skaterPhase = 0;
    let skaterArmCurrent = 1;
    const motorDynamics = { angle: .20, omega: 0, current: 0 };
    let last = performance.now();
    let standingPresetSignature = '';
    const bell = { power: false, contact: true, x: 0, velocity: 0, current: 0, field: 0, remanence: 0, atGong: false, strikes: 0, flash: 0, elapsed: 0, sample: 0, history: [] };
    let bellAudioContext = null;
    const reflectionOffset = { x: 0, y: 0 };
    let draggingReflection = false;
    let filmLightMode = 'mono';
    let filmSpectrumCache = null;
    let aberrationMode = 'parabola';

    function number(id) {
      return Number($(id).value);
    }

    function setText(id, text) {
      $(id).textContent = text;
    }

    const mathCache = new Map();
    function math(expression) {
      if (!window.katex) return expression;
      if (!mathCache.has(expression)) mathCache.set(expression, katex.renderToString(expression, { throwOnError: false, output: 'html' }));
      return mathCache.get(expression);
    }

    // ---- 外掛實驗：sim/labs/*.js 以 window.SIM_PLUGINS[id] = { html, init, draw, playback, reset } 註冊 ----
    const pluginLabs = window.SIM_PLUGINS || {};
    {
      const anchor = $('panel-retrograde');
      for (const [id, plugin] of Object.entries(pluginLabs)) {
        if ($(`panel-${id}`)) continue;
        const holder = document.createElement('template');
        holder.innerHTML = `<section id="panel-${id}" class="panel" role="tabpanel">${plugin.html}</section>`;
        anchor.after(holder.content);
      }
    }

    document.querySelectorAll('[data-latex]').forEach(element => {
      element.innerHTML = math(element.dataset.latex);
    });

    // 窄螢幕：文字快超出畫布左右邊界時往內移；比畫布還寬時壓縮字寬。旋轉或縮放中的文字不處理。
    function keepTextInside(ctx, dpr) {
      ['fillText', 'strokeText'].forEach(name => {
        const draw = CanvasRenderingContext2D.prototype[name];
        ctx[name] = function (text, x, y, maxWidth) {
          const width = ctx.canvas.width / dpr, m = ctx.getTransform();
          if (width >= 700 || m.b || m.c || Math.abs(m.a - dpr) > .01) return maxWidth === undefined ? draw.call(ctx, text, x, y) : draw.call(ctx, text, x, y, maxWidth);
          const textWidth = Math.min(ctx.measureText(text).width, width - 8), align = ctx.textAlign, offset = m.e / dpr;
          const left = x + offset - (align === 'center' ? textWidth / 2 : align === 'right' || align === 'end' ? textWidth : 0);
          // 箭頭尖端剛出界時，標籤留在邊緣；離畫布 24 px 以上（物體真的離開畫面）才跟著消失
          const shift = left + textWidth < -24 || left > width + 24 ? 0 : Math.max(4, Math.min(width - 4 - textWidth, left)) - left;
          return draw.call(ctx, text, x + shift, y, width - 8);
        };
      });
    }

    function resizeCanvas(canvas, minHeight = 280) {
      const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width));
      const height = Math.max(minHeight, Math.round(rect.height || 360));
      const pixelWidth = Math.floor(width * dpr);
      const pixelHeight = Math.floor(height * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx.keepInsideDpr !== dpr) { ctx.keepInsideDpr = dpr; keepTextInside(ctx, dpr); }
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      } else if (typeof ctx.reset === 'function') {
        ctx.reset(); // 尺寸沒變：清空並重設狀態，但不重新配置畫布記憶體
      } else {
        canvas.width = pixelWidth; // 舊瀏覽器：維持原本作法
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx, w: width, h: height };
    }

    // Helpers shared with sim/labs/*.js. `time` is the simulation clock (seconds, scaled by playback()).
    const simApi = {
      get time() { return time; },
      get running() { return running; },
      $, css, number, setText, math, resizeCanvas, clearCanvas, drawArrow, drawCenteredText,
      drawSceneLabel, drawLabeledArrow, strokeSegment, positiveModulo,
      wavelengthRgb: nm => visibleWavelengthRgb(nm),
      wavelengthColor: (nm, lightness = 52) => spectralColor(nm, lightness),
      redraw: () => requestAnimationFrame(drawActive)
    };

    function clearCanvas(ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }

    function drawArrow(ctx, x1, y1, x2, y2, color, scale = 1) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 9 * scale * Math.cos(angle - 0.45), y2 - 9 * scale * Math.sin(angle - 0.45));
      ctx.lineTo(x2 - 9 * scale * Math.cos(angle + 0.45), y2 - 9 * scale * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawCenteredText(ctx, text, x, y, color = css('--muted'), fontSize = 14) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = `${fontSize}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    function playback() {
      if (pluginLabs[activeModule]) return pluginLabs[activeModule].playback ? pluginLabs[activeModule].playback(simApi) : 1;
      if (activeModule === 'standing') return number('stand-speed');
      if (activeModule === 'drive') return .38;
      if (activeModule === 'sound') return .38;
      if (activeModule === 'doppler') return number('dop-speed');
      if (activeModule === 'ripple') return number('rip-speed');
      if (activeModule === 'double') return number('dbl-speed');
      if (activeModule === 'single') return number('sgl-speed');
      if (activeModule === 'huygens') return number('huy-speed');
      if (activeModule === 'wave2d') return number('w2-speed');
      if (activeModule === 'mirage') return number('mirage-speed');
      if (activeModule === 'rainbow') return number('rainbow-speed');
      if (activeModule === 'prism' || activeModule === 'film' || activeModule === 'brewster' || activeModule === 'aberration') return .42;
      if (activeModule === 'light') {
        return activeLight === 'refraction' ? number('ref-play-speed') : number('scatter-speed');
      }
      if (activeModule === 'electromagnetism') {
        if (activeElectromagnetism === 'brake') return number('brake-speed');
        if (activeElectromagnetism === 'motor') return number('motor-speed');
        if (activeElectromagnetism === 'generator') return .5;
        if (activeElectromagnetism === 'bell') return number('bell-speed');
        if (activeElectromagnetism === 'cyclotron') return number('cyc-speed');
        if (activeElectromagnetism === 'spectrometer') return number('spec-speed');
        return number('sel-speed');
      }
      if (activeModule === 'mechanics') {
        if (activeMechanics === 'circular') return number('circ-speed');
        if (activeMechanics === 'skater') return number('skater-speed');
        if (activeMechanics === 'precession') return number('prec-speed');
        return number('pulley-speed');
      }
      if (activeModule === 'retrograde') return number('retro-speed');
      if (activeModule === 'optics' && activeOptics === 'camera') return .3;
      if (
        activeModule === 'optics' &&
        activeOptics === 'mirror' &&
        mirrorLesson === 'parallel' &&
        mirrorParallelMode === 'particles'
      ) return number('mirror-particle-speed');
      return 0;
    }

    function standingSyncLockedControls() {
      const locked = $('stand-lock').checked;
      $('stand-fL').disabled = locked;
      $('stand-AL').disabled = locked;
      if (locked) {
        $('stand-fL').value = $('stand-fR').value;
        $('stand-AL').value = $('stand-AR').value;
      }
    }

    function standingState() {
      standingSyncLockedControls();
      const v = number('stand-v');
      const L = number('stand-L');
      const fR = number('stand-fR');
      const fL = number('stand-fL');
      const AR = number('stand-AR');
      const AL = number('stand-AL');
      const leftFixed = $('stand-left-boundary').value === 'fixed';
      const rightFixed = $('stand-boundary').value === 'fixed';
      const lambdaR = v / fR;
      const lambdaL = v / fL;
      const kR = 2 * Math.PI / lambdaR;
      const kL = 2 * Math.PI / lambdaL;
      const omegaR = 2 * Math.PI * fR;
      const omegaL = 2 * Math.PI * fL;
      const deltaF = Math.abs(fR - fL);
      const ampDiff = Math.abs(AR - AL);
      const coherent = deltaF < 0.001;
      const equalAmp = ampDiff < 0.001;
      const sameEnds = leftFixed === rightFixed;
      const modeUnit = sameEnds ? v / (2 * L) : v / (4 * L);
      const modeNumber = sameEnds
        ? Math.max(1, Math.round(fR / modeUnit))
        : Math.max(1, Math.round((fR / modeUnit + 1) / 2));
      const modeMultiplier = sameEnds ? modeNumber : 2 * modeNumber - 1;
      const targetFrequency = modeMultiplier * modeUnit;
      const boundaryStable = Math.abs(fR - targetFrequency) < 0.025;
      const leftKindLabel = leftFixed ? '節點' : '腹點';
      const rightKindLabel = rightFixed ? '節點' : '腹點';
      const leftBoundaryName = leftFixed ? '固定' : '自由';
      const rightBoundaryName = rightFixed ? '固定' : '自由';
      const boundaryLabel = `${leftBoundaryName}-${rightBoundaryName}`;
      const familyFormula = sameEnds ? 'f_n=\\frac{nv}{2L}' : 'f_n=\\frac{(2n-1)v}{4L}';
      const modeFormula = sameEnds
        ? `n=${modeNumber},\\;L=\\frac{${modeNumber}\\lambda}{2}`
        : `n=${modeNumber},\\;L=\\frac{${2 * modeNumber - 1}\\lambda}{4}`;
      return {
        v, L, fR, fL, AR, AL, leftFixed, rightFixed, sameEnds,
        lambdaR, lambdaL, kR, kL, omegaR, omegaL,
        deltaF, ampDiff, coherent, equalAmp, boundaryStable,
        leftKindLabel, rightKindLabel, boundaryLabel, familyFormula,
        modeNumber, modeFormula, targetFrequency
      };
    }

    function standingRight(x, s) {
      return s.AR * Math.sin(s.kR * x - s.omegaR * time);
    }

    function standingLeft(x, s) {
      const mirrored = Math.sin(s.kL * (2 * s.L - x) - s.omegaL * time);
      return s.rightFixed ? -s.AL * mirrored : s.AL * mirrored;
    }

    function standingSum(x, s) {
      return standingRight(x, s) + standingLeft(x, s);
    }

    function standingEnvelope(x, s) {
      if (!s.coherent) return null;
      // |A_R e^{ikx} ± A_L e^{ik(2L-x)}|: with unequal amplitudes the minimum is |A_R - A_L|, never zero.
      const sign = s.rightFixed ? -1 : 1;
      const cross = 2 * sign * s.AR * s.AL * Math.cos(2 * s.kR * (s.L - x));
      return Math.sqrt(Math.max(0, s.AR * s.AR + s.AL * s.AL + cross));
    }

    function updateStandingReadouts(s) {
      setText('stand-v-out', `${s.v.toFixed(1)} m/s`);
      setText('stand-L-out', `${s.L.toFixed(2)} m`);
      setText('stand-fR-out', `${s.fR.toFixed(2)} Hz`);
      setText('stand-fL-out', `${s.fL.toFixed(2)} Hz`);
      setText('stand-AR-out', s.AR.toFixed(1));
      setText('stand-AL-out', s.AL.toFixed(1));
      setText('stand-speed-out', `${number('stand-speed').toFixed(2)}x`);
      $('stand-lambda').innerHTML = `${math('\\lambda_R')} = ${s.lambdaR.toFixed(3)} m<small>${math('\\lambda_L')} = ${s.lambdaL.toFixed(3)} m</small>`;
      $('stand-delta').innerHTML = `${math('\\Delta f')} = ${s.deltaF.toFixed(2)} Hz<small>${s.coherent ? '同頻，圖形可固定' : `拍頻週期約 ${(1 / s.deltaF).toFixed(2)} s`}</small>`;
      const ratio = s.AL === 0 ? '\\infty' : (s.AR / s.AL).toFixed(2);
      $('stand-amp').innerHTML = `振幅比 ${math(`A_R/A_L=${ratio}`)}<small>最小振幅 ${math('|A_R-A_L|')} = ${s.ampDiff.toFixed(1)}</small>`;
      setText('stand-boundary-summary', `${s.boundaryLabel.replace('-', '－')}邊界`);
      $('stand-boundary-formula').innerHTML = `左端${s.leftKindLabel}、右端${s.rightKindLabel}；${math(s.familyFormula)}`;
      let text = '穩定駐波';
      let small = `左端${s.leftKindLabel}、右端${s.rightKindLabel}`;
      let warn = false;
      if (!s.coherent) {
        text = '不同調疊加';
        small = '節點會漂移或拍動，不是固定駐波';
        warn = true;
      } else if (!s.equalAmp) {
        text = '同頻但振幅不同';
        small = '有固定包絡，但節點不會真正歸零';
        warn = true;
      } else if (!s.boundaryStable) {
        text = '穩定干涉，但不是所選邊界的正常模態';
        small = `最近是 ${math(`n=${s.modeNumber}`)}：${s.targetFrequency.toFixed(2)} Hz`;
        warn = true;
      } else {
        text = `${s.boundaryLabel}正常模態`;
        small = `左端為${s.leftKindLabel}、右端為${s.rightKindLabel}；${math(s.modeFormula)}`;
      }
      $('stand-status').classList.toggle('warning', warn);
      $('stand-status').innerHTML = `${text}<small>${small}</small>`;
      updateStandingPresets(s);
    }

    function updateStandingPresets(s) {
      const values = [];
      const minF = Number($('stand-fR').min);
      const maxF = Number($('stand-fR').max);
      for (let n = 1; values.length < 16; n += 1) {
        const multiplier = s.sameEnds ? n : 2 * n - 1;
        const denominator = s.sameEnds ? 2 * s.L : 4 * s.L;
        const f = multiplier * s.v / denominator;
        if (f > maxF) break;
        if (f >= minF) {
          values.push({ f, n });
        }
      }
      const signature = [
        s.leftFixed ? 'fixed' : 'free',
        s.rightFixed ? 'fixed' : 'free',
        s.fR.toFixed(3),
        ...values.map(item => item.f.toFixed(3))
      ].join('|');
      if (signature === standingPresetSignature) return;
      standingPresetSignature = signature;
      setText('stand-mode-title', `${s.boundaryLabel.replace('-', '－')}的完美駐波`);
      $('stand-mode-formula').innerHTML = math(s.familyFormula);
      $('stand-mode-buttons').replaceChildren();
      values.forEach(({ f, n }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset';
        if (Math.abs(s.fR - f) < 0.025 && s.coherent && s.equalAmp) btn.classList.add('active');
        btn.innerHTML = `${math(`n=${n}`)} · ${f.toFixed(2)} Hz`;
        btn.addEventListener('click', () => {
          $('stand-lock').checked = true;
          $('stand-fR').value = f.toFixed(3);
          $('stand-fL').value = f.toFixed(3);
          $('stand-AR').value = '1';
          $('stand-AL').value = '1';
          $('stand-show-left').checked = true;
          $('stand-show-sum').checked = true;
          time = 0;
          last = performance.now();
          drawActive();
        });
        $('stand-mode-buttons').appendChild(btn);
      });
    }

    function standingTrackedPhase(s) {
      const unfoldedDistance = s.lambdaR / 4 + s.v * time;
      const segment = Math.max(0, Math.floor(unfoldedDistance / s.L));
      const segmentDistance = unfoldedDistance - segment * s.L;
      const movingRight = segment % 2 === 0;
      const x = movingRight ? segmentDistance : s.L - segmentDistance;
      const value = movingRight ? standingRight(x, s) : standingLeft(x, s);
      const amplitude = movingRight ? s.AR : s.AL;
      const atExtremum = amplitude > 0.001 && Math.abs(Math.abs(value) - amplitude) < Math.max(0.035, amplitude * 0.06);
      const phaseName = atExtremum ? (value >= 0 ? '波峰' : '波谷') : '相位點';
      const reflectionNote = movingRight
        ? ''
        : (s.rightFixed ? '｜固定端反相' : '｜自由端不反相');
      return {
        x,
        value,
        movingRight,
        label: `${movingRight ? '→ 入射' : '← 反射'}${phaseName}${reflectionNote}｜v=${s.v.toFixed(1)} m/s`
      };
    }

    function drawStandingTracker(ctx, w, h, s) {
      const padX = 44;
      const base = h / 2;
      const plotW = w - padX * 2;
      const scaleY = Math.min(95, h * 0.25) / Math.max(1, s.AR, s.AL);
      const tracker = standingTrackedPhase(s);
      const trackerWaveVisible = tracker.movingRight
        ? $('stand-show-right').checked
        : $('stand-show-left').checked;
      if (!trackerWaveVisible) return;
      const px = padX + (tracker.x / s.L) * plotW;
      const py = base - tracker.value * scaleY;
      const color = tracker.movingRight ? css('--blue') : css('--orange');

      ctx.save();
      ctx.strokeStyle = css('--yellow');
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 6]);
      ctx.beginPath();
      ctx.moveTo(px, base);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px, py, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = css('--yellow');
      ctx.beginPath();
      ctx.arc(px, py, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawSceneLabel(ctx, padX + 8, 15, tracker.label);
    }

    function drawStandingPath(ctx, w, h, fn, s, color, width, dash, alpha = 1) {
      const padX = 44;
      const base = h / 2;
      const plotW = w - padX * 2;
      const scaleY = Math.min(95, h * 0.25) / Math.max(1, s.AR, s.AL);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      if (dash) ctx.setLineDash(dash);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 620; i += 1) {
        const x = s.L * i / 620;
        const px = padX + (x / s.L) * plotW;
        const py = base - fn(x, s) * scaleY;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawWaveDrive() {
      const { ctx, w, h } = resizeCanvas($('drive-canvas'));
      const f = number('drive-frequency'), v = number('drive-speed');
      const amplitude = number('drive-amplitude'), wavelength = v / f;
      const compact = w < 620;
      const x0 = w * (compact ? .18 : .22), x1 = w * .94;
      const ropeY = h * .29, springY = h * .67;
      const phase = 2 * Math.PI * f * time;
      const spanMeters = 2.2;
      const k = 2 * Math.PI * spanMeters / (wavelength * (x1 - x0));
      const ropeA = h * .075 * amplitude, springA = Math.min(11, w * .025) * amplitude;
      const trackX = x0 + (x1 - x0) * .43;
      const showParticles = $('drive-show-particles').checked;
      const showFront = $('drive-show-front').checked;
      setText('drive-frequency-out', `${f.toFixed(1)} Hz`);
      setText('drive-speed-out', `${v.toFixed(2)} m/s`);
      setText('drive-amplitude-out', `${amplitude.toFixed(2)}x`);
      $('drive-period').innerHTML = `週期 ${math('T')} = ${(1 / f).toFixed(2)} s<small>偏心輪每轉一圈，產生一個完整振動</small>`;
      $('drive-wavelength').innerHTML = `波長 ${math('\\lambda')} = ${wavelength.toFixed(2)} m<small>${math('\\lambda=v/f')}；兩種波使用同一頻率</small>`;
      $('drive-speed-badge').innerHTML = `波速 ${math('v')} = ${v.toFixed(2)} m/s<small>波形與疏密區向右傳播</small>`;
      ctx.fillStyle = '#f4f8f8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e4eced'; ctx.fillRect(0, h * .48, w, 1);
      const wheel = { x: w * (compact ? .085 : .105), y: h * .48, r: Math.min(w * .06, 33) };
      ctx.fillStyle = '#d5dfe2'; ctx.fillRect(wheel.x - wheel.r - 14, wheel.y + wheel.r + 6, wheel.r * 2 + 28, 16);
      ctx.strokeStyle = '#455e65'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(wheel.x, wheel.y, wheel.r, 0, 2 * Math.PI); ctx.stroke();
      ctx.strokeStyle = '#8ca0a7'; ctx.lineWidth = 2;
      for (let j = 0; j < 4; j += 1) {
        const a = phase + j * Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(wheel.x, wheel.y); ctx.lineTo(wheel.x + Math.cos(a) * wheel.r, wheel.y + Math.sin(a) * wheel.r); ctx.stroke();
      }
      const pin = { x: wheel.x + Math.cos(phase) * wheel.r, y: wheel.y - Math.sin(phase) * wheel.r };
      ctx.fillStyle = '#bb6639'; ctx.beginPath(); ctx.arc(pin.x, pin.y, 6, 0, 2 * Math.PI); ctx.fill();
      const ropeStartY = ropeY - ropeA * Math.sin(phase);
      const springStartX = x0 + springA * Math.cos(phase);
      ctx.strokeStyle = '#677d82'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(pin.x, pin.y); ctx.lineTo(pin.x, ropeStartY); ctx.lineTo(x0, ropeStartY);
      ctx.moveTo(pin.x, pin.y); ctx.lineTo(pin.x, springY); ctx.lineTo(springStartX, springY); ctx.stroke();
      ctx.strokeStyle = '#93a8ad'; ctx.lineWidth = 1; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.moveTo(x0, ropeY); ctx.lineTo(x1, ropeY); ctx.moveTo(x0, springY); ctx.lineTo(x1, springY); ctx.stroke(); ctx.setLineDash([]);
      ctx.strokeStyle = '#246c9c'; ctx.lineWidth = compact ? 2.5 : 3.5; ctx.beginPath();
      for (let i = 0; i <= 260; i += 1) {
        const x = x0 + (x1 - x0) * i / 260;
        const y = ropeY - ropeA * Math.sin(phase - k * (x - x0));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.strokeStyle = '#547a79'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let i = 0; i <= 190; i += 1) {
        const baseX = x0 + (x1 - x0) * i / 190;
        const x = baseX + springA * Math.cos(phase - k * (baseX - x0));
        const y = springY + (i % 2 ? -12 : 12);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      if (showFront) {
        const pxPerCycle = wavelength / spanMeters * (x1 - x0);
        const crestX = x0 + positiveModulo((phase - Math.PI / 2) / (2 * Math.PI) * pxPerCycle, x1 - x0);
        const denseX = x0 + positiveModulo((phase + Math.PI / 2) / (2 * Math.PI) * pxPerCycle, x1 - x0);
        ctx.strokeStyle = 'rgba(191,80,63,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(crestX, ropeY - ropeA - 15); ctx.lineTo(crestX, ropeY + ropeA + 15);
        ctx.moveTo(denseX, springY - 24); ctx.lineTo(denseX, springY + 24); ctx.stroke(); ctx.setLineDash([]);
      }
      if (showParticles) {
        const ropePointY = ropeY - ropeA * Math.sin(phase - k * (trackX - x0));
        const springPointX = trackX + springA * Math.cos(phase - k * (trackX - x0));
        ctx.fillStyle = '#c34b4b';
        [[trackX, ropePointY], [springPointX, springY]].forEach(([x, y]) => {
          ctx.beginPath(); ctx.arc(x, y, 6, 0, 2 * Math.PI); ctx.fill();
        });
        ctx.strokeStyle = 'rgba(195,75,75,.45)'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(trackX, ropeY - ropeA - 16); ctx.lineTo(trackX, ropeY + ropeA + 16);
        ctx.moveTo(trackX - springA - 12, springY + 27); ctx.lineTo(trackX + springA + 12, springY + 27); ctx.stroke(); ctx.setLineDash([]);
      }
      drawSceneLabel(ctx, x0 + 4, 15, '繩波：質點上下振動，波往右走');
      drawSceneLabel(ctx, x0 + 4, h * .52, '彈簧波：質點左右振動，疏密往右走');
      if (!compact) drawSceneLabel(ctx, wheel.x - wheel.r, h - 42, '同一偏心輪');
    }

    function drawSoundChain() {
      const { ctx, w, h } = resizeCanvas($('sound-canvas'));
      const compact = w < 620;
      const f = number('sound-frequency'), current = number('sound-current');
      const distance = number('sound-distance'), speed = 340;
      const wavelength = speed / f, delay = distance / speed;
      const left = w * .18, right = w * .82, centerY = h * .36;
      const phase = 2 * Math.PI * (f / 220) * time;
      const k = 2 * Math.PI * distance / wavelength / (right - left);
      const amp = current / 1.2;
      const coneDx = amp * (compact ? 7 : 11) * Math.sin(phase);
      const micPhase = phase - k * (right - left);
      // The microphone diaphragm follows the air displacement where it sits; a moving-coil mic's
      // voltage follows the diaphragm velocity, i.e. 90° ahead of its displacement.
      const micDx = amp * (compact ? 4 : 6) * Math.sin(micPhase);
      const microphoneVoltage = 0.08 * current * (f / 440) * Math.cos(micPhase);
      setText('sound-frequency-out', `${f} Hz`);
      setText('sound-current-out', `${current.toFixed(2)} A`);
      setText('sound-distance-out', `${distance.toFixed(1)} m`);
      $('sound-frequency-badge').innerHTML = `頻率 ${f} Hz<small>提高頻率，時間波形更密、音調更高</small>`;
      $('sound-wavelength-badge').innerHTML = `波長 ${(wavelength * 100).toFixed(0)} cm<small>${math('\\lambda=v/f')}；聲速約 340 m/s</small>`;
      $('sound-delay-badge').innerHTML = `延遲 ${(delay * 1000).toFixed(1)} ms<small>空氣疏密傳播到麥克風所需時間</small>`;
      $('sound-voltage-badge').innerHTML = `麥克風 ${(microphoneVoltage * 1000).toFixed(0)} mV<small>理想動圈模型：訊號與振膜速度有關</small>`;
      ctx.fillStyle = '#f4f8f9'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e7f0f2'; ctx.fillRect(left, h * .16, right - left, h * .39);
      if ($('sound-show-pressure').checked && current > 0) {
        for (let i = 0; i < 110; i += 1) {
          const x = left + (right - left) * i / 109;
          const pressure = Math.cos(phase - k * (x - left));
          ctx.fillStyle = pressure >= 0 ? `rgba(204,87,59,${pressure * amp * .34})` : `rgba(57,129,168,${-pressure * amp * .25})`;
          ctx.fillRect(x, h * .16, (right - left) / 109 + 1, h * .39);
        }
      }
      if ($('sound-show-air').checked) {
        for (let row = 0; row < 7; row += 1) {
          for (let col = 0; col < 35; col += 1) {
            const baseX = left + 8 + (right - left - 16) * col / 34;
            const x = baseX + amp * (compact ? 8 : 17) * Math.sin(phase - k * (baseX - left));
            const y = h * (.22 + row * .044);
            ctx.fillStyle = '#5f8793'; ctx.beginPath(); ctx.arc(x, y, compact ? 1.3 : 1.8, 0, 2 * Math.PI); ctx.fill();
          }
        }
      }
      if ($('sound-show-air').checked) {
        const x0 = left + (right - left) * .47;
        const x = x0 + amp * (compact ? 8 : 17) * Math.sin(phase - k * (x0 - left));
        ctx.strokeStyle = 'rgba(188,70,56,.7)'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(x0, h * .19); ctx.lineTo(x0, h * .54); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#bd4638'; ctx.beginPath(); ctx.arc(x, centerY, compact ? 5 : 6, 0, 2 * Math.PI); ctx.fill();
      }
      const speakerX = left + coneDx;
      ctx.fillStyle = '#243e53'; ctx.fillRect(left - (compact ? 32 : 52), h * .20, compact ? 30 : 48, h * .31);
      ctx.fillStyle = '#c6d7df'; ctx.strokeStyle = '#425d6c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(left - 3, h * .21); ctx.lineTo(speakerX + 8, centerY); ctx.lineTo(left - 3, h * .51); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b67947'; ctx.fillRect(left - 13 + coneDx, centerY - 15, 14, 30);
      ctx.fillStyle = '#c74642'; ctx.fillRect(left - 28, centerY - 19, 8, 38);
      ctx.fillStyle = '#384e5a'; ctx.fillRect(right + 6, centerY - 44, compact ? 25 : 43, 88);
      ctx.fillStyle = '#b67947'; ctx.fillRect(right - 1 + micDx, centerY - 20, 9, 40);
      ctx.strokeStyle = '#405f70'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(right + micDx, centerY - 50); ctx.lineTo(right + micDx, centerY + 50); ctx.stroke();
      ctx.fillStyle = '#b9cbd4'; ctx.fillRect(right + (compact ? 15 : 24), centerY - 18, 8, 36);
      if (!compact) {
        drawSceneLabel(ctx, 14, 14, '揚聲器：I × B 推動線圈與振膜');
        drawSceneLabel(ctx, w - 96, 14, '動圈麥克風：振膜帶動線圈', 'right');
      } else {
        drawSceneLabel(ctx, 8, 12, '振膜 → 空氣疏密 → 振膜');
      }
      const scope = { x: w * .08, y: h * .66, w: w * .84, h: h * .24 };
      ctx.fillStyle = '#172c3b'; ctx.beginPath(); ctx.roundRect(scope.x, scope.y, scope.w, scope.h, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(150,198,207,.22)'; ctx.lineWidth = 1;
      for (let j = 1; j < 4; j += 1) {
        const y = scope.y + scope.h * j / 4;
        ctx.beginPath(); ctx.moveTo(scope.x + 8, y); ctx.lineTo(scope.x + scope.w - 8, y); ctx.stroke();
      }
      const drawTrace = (offset, color, phaseOffset, gain) => {
        ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
        for (let i = 0; i <= 180; i += 1) {
          const x = scope.x + 12 + (scope.w - 24) * i / 180;
          const y = scope.y + scope.h * offset - amp * gain * scope.h * .16 * Math.sin(phase - phaseOffset - i / 180 * Math.PI * 5 * f / 440);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      };
      drawTrace(.31, '#f6a85e', 0, 1);
      drawTrace(.70, '#65c9da', k * (right - left) - Math.PI / 2, Math.min(1.6, f / 440));
      ctx.fillStyle = '#ebf5f7'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('橘：驅動電流', scope.x + 14, scope.y + 16);
      ctx.fillText('青：麥克風電壓', scope.x + 14, scope.y + scope.h - 8);
    }

    function drawStanding() {
      const canvas = $('standing-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const s = standingState();
      updateStandingReadouts(s);
      const trackedPhase = standingTrackedPhase(s);
      canvas.setAttribute(
        'aria-label',
        `左右行進波疊加成駐波的動態圖。目前${trackedPhase.label}。`
      );
      clearCanvas(ctx, w, h);
      const padX = 44;
      const base = h / 2;
      ctx.strokeStyle = css('--line');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, base);
      ctx.lineTo(w - padX, base);
      ctx.stroke();

      if ($('stand-show-envelope').checked && s.coherent) {
        const scaleY = Math.min(95, h * 0.25) / Math.max(1, s.AR, s.AL);
        ctx.save();
        ctx.strokeStyle = css('--line');
        ctx.lineWidth = 1.4;
        ctx.setLineDash([7, 7]);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          for (let i = 0; i <= 620; i += 1) {
            const x = s.L * i / 620;
            const px = padX + (x / s.L) * (w - padX * 2);
            const py = base - sign * standingEnvelope(x, s) * scaleY;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      [
        [
          `左端${s.leftFixed ? '固定' : '自由'}（${s.leftKindLabel}${s.boundaryStable ? '' : w < 560 ? '，不符' : '，目前不符'}）`,
          padX,
          'left'
        ],
        [`右端${s.rightFixed ? '固定' : '自由'}（${s.rightKindLabel}）`, w - padX, 'right']
      ].forEach(([text, px, align]) => {
        ctx.save();
        ctx.strokeStyle = css('--red');
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(px, base - h * 0.34);
        ctx.lineTo(px, base + h * 0.34);
        ctx.stroke();
        ctx.fillStyle = css('--muted');
        ctx.font = '14px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = align;
        ctx.fillText(text, px, base + h * 0.38);
        ctx.restore();
      });

      if ($('stand-show-nodes').checked && s.coherent) {
        const spacing = s.lambdaR / 2;
        const start = s.rightFixed ? s.L : s.L - s.lambdaR / 4;
        const nodes = [];
        for (let x = start; x >= 0; x -= spacing) nodes.push(x);
        for (let x = start + spacing; x <= s.L; x += spacing) nodes.push(x);
        nodes.forEach(x => {
          if (x < -1e-6 || x > s.L + 1e-6) return;
          const px = padX + (x / s.L) * (w - padX * 2);
          ctx.save();
          ctx.strokeStyle = css('--red');
          ctx.globalAlpha = s.equalAmp ? 0.55 : 0.25;
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.moveTo(px, base - h * 0.31);
          ctx.lineTo(px, base + h * 0.31);
          ctx.stroke();
          ctx.fillStyle = css('--red');
          ctx.globalAlpha = s.equalAmp ? 0.95 : 0.45;
          ctx.beginPath();
          ctx.arc(px, base, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      if ($('stand-show-right').checked) drawStandingPath(ctx, w, h, standingRight, s, css('--blue'), 2, [8, 7], 0.95);
      if ($('stand-show-left').checked) drawStandingPath(ctx, w, h, standingLeft, s, css('--orange'), 2, [2, 7], 0.95);
      if ($('stand-show-sum').checked) {
        const color = s.coherent && s.equalAmp ? css('--green') : css('--warn');
        drawStandingPath(ctx, w, h, standingSum, s, color, 4, null, 1);
      }
      if ($('stand-show-tracker').checked) drawStandingTracker(ctx, w, h, s);
    }

    function drawDoppler() {
      const canvas = $('doppler-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const backdrop = ctx.createLinearGradient(0, 0, 0, h);
      backdrop.addColorStop(0, '#f3f9fc'); backdrop.addColorStop(1, '#eaf3f4');
      ctx.fillStyle = backdrop; ctx.fillRect(0, 0, w, h);
      const mode = $('dop-mode').value;
      const approaching = $('dop-direction').value === 'approach';
      const c = number('dop-c');
      const f = number('dop-f');
      const vsRaw = number('dop-vs');
      const voRaw = number('dop-vo');
      const vs = mode === 'source' || mode === 'both' ? vsRaw : 0;
      const vo = mode === 'observer' || mode === 'both' ? voRaw : 0;
      const sourceDir = approaching ? 1 : -1;
      const obsDir = approaching ? -1 : 1;
      const denominator = approaching ? c - vs : c + vs;
      const numerator = approaching ? c + vo : c - vo;
      // Supersonic source: a shock cone forms ahead of the source whichever way it moves. Only an observer
      // being approached meets the cone; one left behind still hears f·v/(v+vs).
      const supersonic = vs >= c;
      const sonic = approaching && supersonic;
      // An observer running away at or above the wave speed is never reached by the wave.
      const outrun = !approaching && vo >= c;
      const fObserved = sonic || outrun ? (sonic ? Infinity : 0) : f * numerator / denominator;
      const lambda = c / f;
      setText('dop-c-out', `${c.toFixed(1)} m/s`);
      setText('dop-f-out', `${f.toFixed(2)} Hz`);
      setText('dop-vs-out', `${vsRaw.toFixed(1)} m/s`);
      setText('dop-vo-out', `${voRaw.toFixed(1)} m/s`);
      setText('dop-speed-out', `${number('dop-speed').toFixed(2)}x`);
      $('dop-lambda').innerHTML = `原波長 = ${lambda.toFixed(2)} m<small>${math('\\lambda=v/f')}</small>`;
      $('dop-observed').innerHTML = sonic
        ? '觀察頻率：震波前緣<small>波源追上自己的波面</small>'
        : outrun ? '觀察頻率：收不到<small>觀察者跑得比波快，波追不上</small>'
        : `觀察頻率 = ${fObserved.toFixed(2)} Hz<small>${approaching ? '接近時音調變高' : '遠離時音調變低'}</small>`;
      $('dop-ratio').innerHTML = sonic || outrun
        ? `${sonic ? 'vs' : 'vo'}/v = ${((sonic ? vs : vo) / c).toFixed(2)}<small>${sonic ? '波源超過波速' : '觀察者超過波速'}</small>`
        : `f'/f = ${(fObserved / f).toFixed(2)}<small>${supersonic ? '波源超音速遠離，後方仍收得到' : '與原頻率比較'}</small>`;
      const status = $('dop-status');
      status.classList.toggle('warning', sonic || outrun);
      status.innerHTML = sonic
        ? '超音速堆疊<small>前方波面重疊形成震波錐</small>'
        : outrun ? '觀察者超過波速<small>任何波面都追不上觀察者</small>'
        : supersonic ? '波源超音速遠離<small>震波錐在波源前方，觀察者在後方只收到被拉長的波</small>'
        : `${approaching ? '互相接近' : '互相遠離'}<small>${mode === 'source' ? '每次發波的位置不同，前後波面間距不同' : (mode === 'observer' ? '波面中心不變，觀察者穿越波峰速率改變' : '發波位置改變與觀察者運動同時發生')}</small>`;

      const cy = h * 0.54;
      const sourceMoves = mode === 'source' || mode === 'both';
      const observerMoves = mode === 'observer' || mode === 'both';
      const waveSpeedPx = Math.min(210, Math.max(110, w * 0.13)) * (0.65 + c / 32);
      const vsPx = waveSpeedPx * vs / Math.max(1, c);
      const voPx = waveSpeedPx * vo / Math.max(1, c);
      const leftX = w * 0.16;
      const rightX = w * 0.84;
      const sourceStart = approaching ? leftX : w * 0.48;
      const observerStart = approaching ? rightX : w * 0.61;
      const sourceTravel = sourceMoves ? (approaching ? rightX - sourceStart - 110 : sourceStart - leftX + 20) : Infinity;
      const observerTravel = observerMoves ? (approaching ? observerStart - leftX - 110 : rightX - observerStart + 20) : Infinity;
      const sourceDuration = sourceMoves && vsPx > 0.01 ? sourceTravel / vsPx : Infinity;
      const observerDuration = observerMoves && voPx > 0.01 ? observerTravel / voPx : Infinity;
      const movingDuration = Math.min(sourceDuration, observerDuration);
      const cycleDuration = Number.isFinite(movingDuration)
        ? Math.max(4 / f, Math.min(12, movingDuration))
        : 8;
      const localTime = (time + Math.min(3 / f, cycleDuration * .45)) % cycleDuration;
      const cx = sourceStart + (sourceMoves ? sourceDir * vsPx * localTime : 0);
      const ox = observerStart + (observerMoves ? obsDir * voPx * localTime : 0);
      const oy = cy;
      const period = 1 / f;
      const emissions = [];
      const lastIndex = Math.floor(localTime / period);
      for (let i = 0; i <= lastIndex; i += 1) {
        const emittedAt = i * period;
        const age = localTime - emittedAt;
        emissions.push({
          x: sourceStart + (sourceMoves ? sourceDir * vsPx * emittedAt : 0),
          y: cy,
          age,
          r: waveSpeedPx * age
        });
      }

      ctx.strokeStyle = css('--line');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(34, cy);
      ctx.lineTo(w - 34, cy);
      ctx.stroke();

      ctx.save();
      ctx.strokeStyle = 'rgba(234, 88, 12, 0.25)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sourceStart, cy - 42);
      ctx.lineTo(cx, cy - 42);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(21, 128, 61, 0.22)';
      ctx.beginPath();
      ctx.moveTo(observerStart, cy + 42);
      ctx.lineTo(ox, cy + 42);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = css('--blue');
      ctx.lineWidth = 1.8;
      const maxR = Math.hypot(w, h);
      emissions.forEach(({ x, y, age, r }) => {
        if (r <= 0 || r > maxR) return;
        ctx.globalAlpha = Math.max(0.16, 0.48 - age * 0.03);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#d87a4d';
      emissions.forEach(({ x, y, age }, index) => {
        const alpha = Math.max(0.25, 1 - age / cycleDuration);
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x, y, index === emissions.length - 1 ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#a45737';
      if (emissions.length) ctx.fillText(sourceMoves ? '橘點保留每次發波的位置' : '固定發波位置', w * .50, h - 18);
      ctx.restore();

      if (supersonic && vs > 0) {
        const angle = Math.asin(Math.min(0.98, c / vs));
        ctx.save();
        ctx.strokeStyle = css('--red');
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - sourceDir * Math.cos(angle) * 420, cy - Math.sin(angle) * 420);
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx - sourceDir * Math.cos(angle) * 420, cy + Math.sin(angle) * 420);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = css('--orange');
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css('--green');
      ctx.beginPath();
      ctx.arc(ox, oy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (vs > 0) drawArrow(ctx, cx, cy - 32, cx + sourceDir * 55, cy - 32, css('--orange'));
      if (vo > 0) drawArrow(ctx, ox, oy + 32, ox + obsDir * 55, oy + 32, css('--green'));
      drawCenteredText(ctx, '波源', cx, cy + 32, css('--orange'));
      drawCenteredText(ctx, '觀察者', ox, oy - 32, css('--green'));
      // In front of the moving source the fronts are compressed, behind it they are stretched.
      const frontText = supersonic ? '前方：波面堆疊成震波' : `前方 λ ≈ ${((c - vs) / f).toFixed(1)} m`;
      const backText = `後方 λ ≈ ${((c + vs) / f).toFixed(1)} m`;
      if (sourceMoves) {
        // The source moves right when approaching (front = right side), left when receding (front = left side).
        drawSceneLabel(ctx, 14, 52, approaching ? backText : frontText);
        drawSceneLabel(ctx, w - 14, 52, approaching ? frontText : backText, 'right');
      } else {
        drawSceneLabel(ctx, 14, 52, `波源固定｜λ ≈ ${lambda.toFixed(1)} m`);
      }
    }

    function positiveModulo(value, period) {
      return ((value % period) + period) % period;
    }

    function drawGlowPoint(ctx, x, y, radius, color = '255, 238, 120') {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.4);
      glow.addColorStop(0, `rgba(${color}, 1)`);
      glow.addColorStop(0.25, `rgba(${color}, .82)`);
      glow.addColorStop(1, `rgba(${color}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffde7';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawCrestRings(ctx, cx, cy, offset, lambda, maxR, color, startAngle = 0, endAngle = Math.PI * 2) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.35;
      for (let r = Math.max(2, offset); r < maxR; r += lambda) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, startAngle, endAngle);
        ctx.stroke();
      }
      ctx.restore();
    }

    function crestIntersections(x1, y1, x2, y2, offset1, offset2, lambda, maxR, bounds) {
      const points = [];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const centerDistance = Math.hypot(dx, dy);
      const ux = dx / centerDistance;
      const uy = dy / centerDistance;
      const radii1 = [];
      const radii2 = [];
      for (let r = Math.max(2, offset1); r <= maxR; r += lambda) radii1.push(r);
      for (let r = Math.max(2, offset2); r <= maxR; r += lambda) radii2.push(r);
      for (const r1 of radii1) {
        for (const r2 of radii2) {
          if (r1 + r2 < centerDistance || Math.abs(r1 - r2) > centerDistance) continue;
          const along = (r1 * r1 - r2 * r2 + centerDistance * centerDistance) / (2 * centerDistance);
          const heightSq = r1 * r1 - along * along;
          if (heightSq < 0) continue;
          const across = Math.sqrt(heightSq);
          const baseX = x1 + along * ux;
          const baseY = y1 + along * uy;
          for (const sign of [-1, 1]) {
            const x = baseX - sign * uy * across;
            const y = baseY + sign * ux * across;
            if (x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
              points.push({ x, y });
            }
          }
        }
      }
      return points;
    }

    function rippleContourTargets(sourceDistance, lambda, phase, offset) {
      const phaseLength = phase * lambda / (2 * Math.PI);
      const orderLimit = Math.ceil(sourceDistance / lambda) + 2;
      const targets = [];
      for (let order = -orderLimit; order <= orderLimit; order += 1) {
        const target = phaseLength + (order + offset) * lambda;
        if (Math.abs(target) <= sourceDistance + 0.05) targets.push(target);
      }
      return targets;
    }

    function drawRippleContour(ctx, centerX, centerY, sourceDistance, target, w, h, style) {
      const tolerance = 0.05;
      const magnitude = Math.abs(target);
      const sourceOffset = sourceDistance / 2;
      ctx.save();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.setLineDash(style.dash);
      ctx.shadowColor = 'rgba(2, 6, 23, .75)';
      ctx.shadowBlur = 2;
      ctx.beginPath();

      if (magnitude < tolerance) {
        ctx.moveTo(centerX, 0);
        ctx.lineTo(centerX, h);
      } else if (Math.abs(magnitude - sourceDistance) < tolerance) {
        if (target > 0) {
          ctx.moveTo(centerX + sourceOffset, centerY);
          ctx.lineTo(w, centerY);
        } else {
          ctx.moveTo(centerX - sourceOffset, centerY);
          ctx.lineTo(0, centerY);
        }
      } else if (magnitude < sourceDistance) {
        const a = magnitude / 2;
        const b = Math.sqrt(sourceOffset * sourceOffset - a * a);
        const direction = Math.sign(target);
        let started = false;
        for (let y = 0; y <= h; y += 2) {
          const relativeY = y - centerY;
          const x = centerX + direction * a * Math.sqrt(1 + relativeY * relativeY / (b * b));
          if (x < 0 || x > w) {
            if (started) break;
            continue;
          }
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
      }

      ctx.stroke();
      ctx.restore();
    }

    function drawRippleContourFamily(ctx, centerX, centerY, sourceDistance, lambda, phase, w, h, type) {
      const isNode = type === 'node';
      const targets = rippleContourTargets(sourceDistance, lambda, phase, isNode ? 0.5 : 0);
      const style = isNode
        ? { color: 'rgba(203, 213, 225, .78)', width: 1.45, dash: [2, 6] }
        : { color: 'rgba(56, 189, 248, .84)', width: 1.8, dash: [8, 7] };
      for (const target of targets) {
        drawRippleContour(ctx, centerX, centerY, sourceDistance, target, w, h, style);
      }
    }

    function drawNearAntinodeAxes(ctx, sx1, sx2, sy, sourceDistance, lambda, phase, w) {
      const phaseCycles = phase / (2 * Math.PI);
      const rightOrder = sourceDistance / lambda - phaseCycles;
      const leftOrder = -sourceDistance / lambda - phaseCycles;
      const guides = [
        { order: leftOrder, start: sx1, end: 0 },
        { order: rightOrder, start: sx2, end: w }
      ];
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, .46)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 9]);
      for (const guide of guides) {
        const distanceToInteger = Math.abs(guide.order - Math.round(guide.order));
        if (distanceToInteger <= 0.08 && distanceToInteger > 0.001) {
          ctx.beginPath();
          ctx.moveTo(guide.start, sy);
          ctx.lineTo(guide.end, sy);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawRipple() {
      const canvas = $('ripple-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const lambda = number('rip-lambda-in');
      const sourceDistance = Math.min(number('rip-d'), w * 0.72);
      const phaseDeg = number('rip-phase-in');
      const phase = phaseDeg * Math.PI / 180;
      const k = 2 * Math.PI / lambda;
      const travel = time * 72;
      const sx1 = w / 2 - sourceDistance / 2;
      const sx2 = w / 2 + sourceDistance / 2;
      const sy = h / 2;
      const maxR = Math.hypot(w, h);
      const crest1 = positiveModulo(travel + lambda / 4, lambda);
      const crest2 = positiveModulo(travel + lambda / 4 - phase / k, lambda);

      setText('rip-lambda-out', `${lambda.toFixed(0)} px`);
      setText('rip-d-out', `${number('rip-d').toFixed(0)} px`);
      setText('rip-phase-out', `${phaseDeg.toFixed(0)}°`);
      setText('rip-speed-out', `${number('rip-speed').toFixed(2)}x`);
      $('rip-lambda').innerHTML = `波長 = ${lambda.toFixed(0)} px<small>每一圈波峰的間距</small>`;
      $('rip-ratio').innerHTML = `${math('d/\\lambda')} = ${(sourceDistance / lambda).toFixed(2)}<small>比值越大，節線與腹線越多</small>`;
      $('rip-phase').innerHTML = `相位差 = ${phaseDeg.toFixed(0)}°<small>${phaseDeg === 0 ? '兩個波源同時到達波峰' : '兩組波峰錯開前進'}</small>`;
      const nearestAxialOrder = Math.round(sourceDistance / lambda);
      const axialOrderError = Math.abs(sourceDistance / lambda - nearestAxialOrder);
      if (phaseDeg === 0 && axialOrderError < 0.001) {
        $('rip-status').innerHTML = `中央與左右軸皆為腹線<small>${math(`\\Delta r=d=${nearestAxialOrder}\\lambda`)}</small>`;
      } else if (phaseDeg === 0 && axialOrderError <= 0.08) {
        const exactDistance = nearestAxialOrder * lambda;
        $('rip-status').innerHTML = `左右軸向為近腹區<small>${math(`d\\approx${nearestAxialOrder}\\lambda`)}；調成 ${exactDistance.toFixed(0)} px 才是精確腹線</small>`;
      } else {
        $('rip-status').innerHTML = phaseDeg === 0
          ? '亮峰、暗谷、腹節線<small>淺藍腹線振幅最大，灰色節線振幅為零</small>'
          : '相位差使格局偏移<small>腹線與節線仍由固定程差決定</small>';
      }

      ctx.fillStyle = '#06131f';
      ctx.fillRect(0, 0, w, h);

      if ($('rip-show-field').checked) {
        const scale = w > 900 ? 4 : 3;
        const fw = Math.ceil(w / scale);
        const fh = Math.ceil(h / scale);
        const fieldCanvas = drawRipple.fieldCanvas || (drawRipple.fieldCanvas = document.createElement('canvas'));
        fieldCanvas.width = fw;
        fieldCanvas.height = fh;
        const fieldCtx = fieldCanvas.getContext('2d');
        const image = fieldCtx.createImageData(fw, fh);
        for (let py = 0; py < fh; py += 1) {
          const y = (py + 0.5) * scale;
          for (let px = 0; px < fw; px += 1) {
            const x = (px + 0.5) * scale;
            const r1 = Math.hypot(x - sx1, y - sy);
            const r2 = Math.hypot(x - sx2, y - sy);
            const u1 = Math.sin(k * (r1 - travel));
            const u2 = Math.sin(k * (r2 - travel) + phase);
            const value = (u1 + u2) / 2;
            const strength = Math.pow(Math.abs(value), 0.68);
            const index = (py * fw + px) * 4;
            const neutral = [120, 128, 132];
            const target = value >= 0 ? [246, 250, 249] : [5, 10, 16];
            image.data[index] = neutral[0] + (target[0] - neutral[0]) * strength;
            image.data[index + 1] = neutral[1] + (target[1] - neutral[1]) * strength;
            image.data[index + 2] = neutral[2] + (target[2] - neutral[2]) * strength;
            image.data[index + 3] = 255;
          }
        }
        fieldCtx.putImageData(image, 0, 0);
        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(fieldCanvas, 0, 0, w, h);
        ctx.restore();
      }

      if ($('rip-show-fronts').checked) {
        drawCrestRings(ctx, sx1, sy, crest1, lambda, maxR, 'rgba(255, 255, 255, .74)');
        drawCrestRings(ctx, sx2, sy, crest2, lambda, maxR, 'rgba(255, 255, 255, .58)');
      }

      if ($('rip-show-meetings').checked) {
        const points = crestIntersections(
          sx1, sy, sx2, sy, crest1, crest2, lambda, maxR,
          { left: 10, right: w - 10, top: 10, bottom: h - 10 }
        );
        const pulse = 1.45 + 0.35 * Math.sin(time * 7);
        ctx.save();
        for (const point of points.slice(0, 260)) drawGlowPoint(ctx, point.x, point.y, pulse);
        ctx.restore();
      }

      if ($('rip-show-antinodes').checked) {
        drawRippleContourFamily(ctx, w / 2, sy, sourceDistance, lambda, phase, w, h, 'antinode');
        drawNearAntinodeAxes(ctx, sx1, sx2, sy, sourceDistance, lambda, phase, w);
      }
      if ($('rip-show-nodes').checked) {
        drawRippleContourFamily(ctx, w / 2, sy, sourceDistance, lambda, phase, w, h, 'node');
      }

      for (const [sx, label, color] of [[sx1, 'S1', '#67e8f9'], [sx2, 'S2', '#fb923c']]) {
        // Matches the field at each source: u = sin(k(0 - travel) + φ), so the pulse uses -φ for S2.
        const sourcePulse = 7 + 2.2 * Math.sin((travel / lambda) * Math.PI * 2 - (label === 'S2' ? phase : 0));
        drawGlowPoint(ctx, sx, sy, Math.max(2.2, sourcePulse / 3), label === 'S1' ? '103, 232, 249' : '251, 146, 60');
        drawCenteredText(ctx, label, sx, sy + 24, color);
      }
      drawCenteredText(ctx, '波峰為亮帶、波谷為暗帶；相消節線長期維持灰色', w / 2, h - 18, '#e2e8f0');
    }

    function sinc(x) {
      if (Math.abs(x) < 1e-6) return 1;
      return Math.sin(x) / x;
    }

    // One wavelength-to-colour mapping for every lab: CIE 1931 colour matching
    // (Wyman, Sloan & Shirley 2013 fit) -> linear sRGB. Pure spectral colours lie
    // outside the sRGB gamut, so a little white is mixed in and the rest clipped;
    // the ends of the spectrum fade because the eye is less sensitive there.
    const spectrumFits = [
      [[.362, 442, .0624, .0374], [1.056, 599.8, .0264, .0323], [-.065, 501.1, .0490, .0382]],
      [[.821, 568.8, .0213, .0247], [.286, 530.9, .0613, .0322]],
      [[1.217, 437, .0845, .0278], [.681, 459, .0385, .0725]]
    ];
    const wavelengthRgbCache = new Map();
    function visibleWavelengthRgb(nm) {
      const key = Math.round(nm * 2) / 2;
      const cached = wavelengthRgbCache.get(key);
      if (cached) return cached.slice();
      // Past ~650 nm the hue no longer changes (and the fit's tails drift), so keep the 650 nm hue.
      const hueNm = Math.min(key, 650);
      const [x, y, z] = spectrumFits.map(terms => terms.reduce((sum, [weight, center, left, right]) => {
        const offset = hueNm - center;
        const scaled = offset * (offset < 0 ? left : right);
        return sum + weight * Math.exp(-.5 * scaled * scaled);
      }, 0));
      let linear = [3.2406 * x - 1.5372 * y - .4986 * z,
        -.9689 * x + 1.8758 * y + .0415 * z,
        .0557 * x - .2040 * y + 1.0570 * z];
      const lowest = Math.min(...linear);
      if (lowest < 0) linear = linear.map(value => Math.max(0, value - lowest * .35));
      const peak = Math.max(...linear, 1e-6);
      const edge = key < 420 ? .45 + .55 * Math.max(0, key - 380) / 40
        : key > 660 ? .45 + .55 * Math.max(0, 720 - key) / 60 : 1;
      const rgb = linear.map(value => {
        const ratio = value / peak;
        const v = (ratio < .03 ? 0 : Math.min(1, ratio)) * edge;
        return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055));
      });
      wavelengthRgbCache.set(key, rgb);
      return rgb.slice();
    }

    function drawSlottedBarrier(ctx, x, top, bottom, openings, color = '#7dd3fc') {
      const sorted = openings.slice().sort((a, b) => a.start - b.start);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      let cursor = top;
      for (const opening of sorted) {
        ctx.moveTo(x, cursor);
        ctx.lineTo(x, opening.start);
        cursor = opening.end;
      }
      ctx.moveTo(x, cursor);
      ctx.lineTo(x, bottom);
      ctx.stroke();
      ctx.restore();
    }

    function doubleSlitPathDifference(sourceX, sourceY1, sourceY2, x, y) {
      return Math.hypot(x - sourceX, y - sourceY1) - Math.hypot(x - sourceX, y - sourceY2);
    }

    function solvePathDifferenceY(sourceX, sourceY1, sourceY2, x, target, top, bottom) {
      let low = top;
      let high = bottom;
      const lowDifference = doubleSlitPathDifference(sourceX, sourceY1, sourceY2, x, low);
      const highDifference = doubleSlitPathDifference(sourceX, sourceY1, sourceY2, x, high);
      if (target < lowDifference || target > highDifference) return null;
      for (let iteration = 0; iteration < 24; iteration += 1) {
        const middle = (low + high) / 2;
        if (doubleSlitPathDifference(sourceX, sourceY1, sourceY2, x, middle) < target) low = middle;
        else high = middle;
      }
      return (low + high) / 2;
    }

    function drawConstructiveGuides(ctx, sourceX, sourceY1, sourceY2, lambda, left, right, top, bottom, color) {
      // Solve the same path-difference equation used by the animated wave field and screen.
      const sourceDistance = Math.abs(sourceY2 - sourceY1);
      const maxOrder = Math.min(8, Math.floor((sourceDistance - 0.5) / lambda));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 7]);
      ctx.shadowColor = 'rgba(2, 6, 23, .92)';
      ctx.shadowBlur = 3;
      for (let order = -maxOrder; order <= maxOrder; order += 1) {
        const target = order * lambda;
        ctx.beginPath();
        let started = false;
        for (let x = left; x <= right; x += 3) {
          const y = solvePathDifferenceY(sourceX, sourceY1, sourceY2, x, target, top, bottom);
          if (y === null) continue;
          if (!started) {
            ctx.moveTo(x, y);
            started = true;
          } else {
            ctx.lineTo(x, y);
          }
        }
        if (started) ctx.stroke();
      }
      ctx.restore();
    }

    function drawDoubleSlit() {
      const canvas = $('double-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const lambdaNm = number('dbl-lambda-in');
      const dMm = number('dbl-d');
      const screenM = number('dbl-D');
      // Each slit must be narrower than the slit spacing, or the two openings would merge.
      if (number('dbl-a') > .8 * dMm) $('dbl-a').value = String(Math.max(.02, Math.floor(.8 * dMm * 100) / 100));
      const aMm = number('dbl-a');
      const lambdaM = lambdaNm * 1e-9;
      const dM = dMm * 1e-3;
      const aM = aMm * 1e-3;
      const fringeMm = lambdaM * screenM / dM * 1000;
      const lightRgb = visibleWavelengthRgb(lambdaNm);
      const lightColor = lightRgb.join(', ');
      const envelopeEnabled = $('dbl-show-envelope').checked;
      $('dbl-a').disabled = !envelopeEnabled;

      setText('dbl-lambda-out', `${lambdaNm.toFixed(0)} nm`);
      setText('dbl-d-out', `${dMm.toFixed(2)} mm`);
      setText('dbl-D-out', `${screenM.toFixed(2)} m`);
      setText('dbl-a-out', `${aMm.toFixed(2)} mm`);
      setText('dbl-speed-out', `${number('dbl-speed').toFixed(2)}x`);
      $('dbl-lambda').innerHTML = `${math('\\lambda')} = ${lambdaNm.toFixed(0)} nm<small>${lambdaNm > 610 ? '偏紅光' : (lambdaNm < 480 ? '偏藍光' : '可見光')}</small>`;
      $('dbl-spacing').innerHTML = `條紋間距 = ${fringeMm.toFixed(2)} mm<small>${math('\\Delta y=\\lambda D/d')}；相鄰亮紋中心距離</small>`;
      $('dbl-ratio').innerHTML = `實際 ${math('d/\\lambda')} = ${(dM / lambdaM).toFixed(0)}<small>畫面以同一路徑差模型放大示意</small>`;
      $('dbl-status').innerHTML = envelopeEnabled
        ? '有限縫寬模型<small>亮紋受單縫包絡調制，外側逐漸變暗</small>'
        : '理想雙狹縫<small>亮紋等距、等寬、等亮</small>';

      const centerY = h / 2;
      const sourceX = Math.max(24, w * 0.045);
      const coherenceX = w * 0.17;
      const screenX = w * 0.84;
      const screenRight = w - 18;
      // Compress the real D range into the available stage while preserving the geometry:
      // a farther screen lengthens every ray before the same path-difference calculation.
      const visualScreenSpan = w * (0.42 + (screenM - 1) / 3 * 0.13);
      const barrierX = Math.max(coherenceX + w * 0.1, screenX - visualScreenSpan);
      const dPx = Math.min(h * 0.62, 150 + (dMm - 0.15) / 0.65 * 100);
      const lambdaPx = 17 + (lambdaNm - 420) / 260 * 7;
      const slit1 = centerY - dPx / 2;
      const slit2 = centerY + dPx / 2;
      const slitGap = Math.max(14, Math.min(24, 13 + aMm / 0.25 * 12));
      const travel = time * 70;
      const sourceOffset = positiveModulo(travel + lambdaPx / 4, lambdaPx);
      const coherenceOffset = positiveModulo(travel - (coherenceX - sourceX) + lambdaPx / 4, lambdaPx);
      const doubleOffset = positiveModulo(travel - (barrierX - sourceX) + lambdaPx / 4, lambdaPx);

      ctx.fillStyle = '#050d1a';
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, .2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(16, centerY);
      ctx.lineTo(w - 16, centerY);
      ctx.stroke();
      ctx.restore();

      if ($('dbl-show-waves').checked) {
        const scale = w > 900 ? 5 : 4;
        const fw = Math.ceil(w / scale);
        const fh = Math.ceil(h / scale);
        const fieldCanvas = drawDoubleSlit.fieldCanvas || (drawDoubleSlit.fieldCanvas = document.createElement('canvas'));
        fieldCanvas.width = fw;
        fieldCanvas.height = fh;
        const fieldCtx = fieldCanvas.getContext('2d');
        const image = fieldCtx.createImageData(fw, fh);
        const visualK = 2 * Math.PI / lambdaPx;
        for (let py = 0; py < fh; py += 1) {
          const y = (py + 0.5) * scale;
          for (let px = 0; px < fw; px += 1) {
            const x = (px + 0.5) * scale;
            const index = (py * fw + px) * 4;
            if (x < barrierX || x > screenX) continue;
            const r1 = Math.hypot(x - barrierX, y - slit1);
            const r2 = Math.hypot(x - barrierX, y - slit2);
            const value = (Math.sin(visualK * (r1 - travel + barrierX - sourceX)) +
              Math.sin(visualK * (r2 - travel + barrierX - sourceX))) / 2;
            const strength = Math.pow(Math.abs(value), 1.2);
            image.data[index] = lightRgb[0] * strength;
            image.data[index + 1] = lightRgb[1] * strength;
            image.data[index + 2] = lightRgb[2] * strength;
            image.data[index + 3] = 20 + 52 * strength;
          }
        }
        fieldCtx.putImageData(image, 0, 0);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(fieldCanvas, 0, 0, w, h);
        ctx.restore();
      }

      const maxima = [];
      const visibleOrderCount = Math.min(12, Math.floor((dPx - 0.5) / lambdaPx));
      for (let order = -visibleOrderCount; order <= visibleOrderCount; order += 1) {
        const py = solvePathDifferenceY(
          barrierX,
          slit1,
          slit2,
          screenX,
          order * lambdaPx,
          26,
          h - 26
        );
        if (py !== null) maxima.push({ order, y: py });
      }
      if ($('dbl-show-source').checked) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(sourceX, 24, coherenceX - sourceX, h - 48);
        ctx.clip();
        drawCrestRings(ctx, sourceX, centerY, sourceOffset, lambdaPx, coherenceX - sourceX + h, `rgba(${lightColor}, .8)`);
        ctx.restore();

        ctx.save();
        ctx.beginPath();
        ctx.rect(coherenceX, 24, barrierX - coherenceX, h - 48);
        ctx.clip();
        drawCrestRings(ctx, coherenceX, centerY, coherenceOffset, lambdaPx, barrierX - coherenceX + h, `rgba(${lightColor}, .72)`, -Math.PI / 2, Math.PI / 2);
        ctx.restore();
      }

      if ($('dbl-show-waves').checked) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(barrierX, 20, screenX - barrierX, h - 40);
        ctx.clip();
        const maxR = Math.hypot(screenX - barrierX, h);
        drawCrestRings(ctx, barrierX, slit1, doubleOffset, lambdaPx, maxR, `rgba(${lightColor}, .72)`, -Math.PI / 2, Math.PI / 2);
        drawCrestRings(ctx, barrierX, slit2, doubleOffset, lambdaPx, maxR, `rgba(${lightColor}, .72)`, -Math.PI / 2, Math.PI / 2);
        ctx.restore();
      }

      if ($('dbl-show-meetings').checked) {
        const maxR = Math.hypot(screenX - barrierX, h);
        const points = crestIntersections(
          barrierX, slit1, barrierX, slit2, doubleOffset, doubleOffset, lambdaPx, maxR,
          { left: barrierX + 2, right: screenX - 4, top: 22, bottom: h - 22 }
        );
        const pulse = 1.5 + 0.35 * Math.sin(time * 8);
        for (const point of points.slice(0, 220)) drawGlowPoint(ctx, point.x, point.y, pulse, lightColor);

        drawConstructiveGuides(
          ctx,
          barrierX,
          slit1,
          slit2,
          lambdaPx,
          barrierX + 3,
          screenX,
          24,
          h - 24,
          'rgba(253, 224, 71, .86)'
        );
      }

      drawSlottedBarrier(ctx, coherenceX, 28, h - 28, [
        { start: centerY - 10, end: centerY + 10 }
      ]);
      drawSlottedBarrier(ctx, barrierX, 28, h - 28, [
        { start: slit1 - slitGap / 2, end: slit1 + slitGap / 2 },
        { start: slit2 - slitGap / 2, end: slit2 + slitGap / 2 }
      ]);

      drawGlowPoint(ctx, sourceX, centerY, 2.8, lightColor);
      drawGlowPoint(ctx, coherenceX, centerY, 2.2, lightColor);
      drawGlowPoint(ctx, barrierX, slit1, 2.2, lightColor);
      drawGlowPoint(ctx, barrierX, slit2, 2.2, lightColor);

      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, .92)';
      ctx.fillRect(screenX, 24, screenRight - screenX, h - 48);
      ctx.strokeStyle = 'rgba(186, 230, 253, .75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(screenX, 24, screenRight - screenX, h - 48);
      ctx.shadowColor = `rgb(${lightColor})`;
      ctx.shadowBlur = 11;
      for (let py = 26; py < h - 26; py += 2) {
        const pathDifference = doubleSlitPathDifference(barrierX, slit1, slit2, screenX, py);
        const orderPosition = pathDifference / lambdaPx;
        const beta = Math.PI * orderPosition;
        const alpha = Math.PI * (aM / dM) * orderPosition;
        let intensity = Math.cos(beta) ** 2;
        const envelope = sinc(alpha) ** 2;
        if (envelopeEnabled) intensity *= envelope;
        const bright = Math.max(0, Math.min(1, intensity));
        ctx.fillStyle = `rgba(${lightColor}, ${0.025 + bright * 0.94})`;
        ctx.fillRect(screenX + 3, py, screenRight - screenX - 6, 2.2);
      }
      for (const maximum of maxima) {
        const path = Math.hypot(screenX - barrierX, maximum.y - slit1);
        const arrival = Math.max(0, Math.sin(2 * Math.PI * (path - travel + barrierX - sourceX) / lambdaPx));
        const flash = arrival ** 10;
        if (flash < 0.05) continue;
        const alpha = Math.PI * (aM / dM) * maximum.order;
        const envelope = envelopeEnabled ? sinc(alpha) ** 2 : 1;
        ctx.fillStyle = `rgba(255, 255, 255, ${flash * envelope * .86})`;
        ctx.fillRect(screenX + 4, maximum.y - 1.8, screenRight - screenX - 8, 3.6);
      }
      if ($('dbl-show-meetings').checked) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(253, 224, 71, .95)';
        for (const maximum of maxima) {
          ctx.fillRect(screenX - 7, maximum.y - 1.25, 12, 2.5);
        }
      }
      ctx.restore();

      if (envelopeEnabled) {
        ctx.save();
        ctx.strokeStyle = '#c084fc';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        for (let py = 28; py <= h - 28; py += 2) {
          const pathDifference = doubleSlitPathDifference(barrierX, slit1, slit2, screenX, py);
          const alpha = Math.PI * (aM / dM) * (pathDifference / lambdaPx);
          const envelope = sinc(alpha) ** 2;
          const px = screenX - 8 - envelope * Math.min(66, w * 0.065);
          if (py === 28) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      const compactStageLabels = w < 560;
      drawCenteredText(ctx, '點光源', sourceX, h - (compactStageLabels ? 29 : 14), '#cbd5e1');
      drawCenteredText(ctx, '相干狹縫', coherenceX, h - 12, '#cbd5e1');
      drawCenteredText(ctx, '雙狹縫', barrierX, h - (compactStageLabels ? 29 : 14), '#cbd5e1');
      drawCenteredText(ctx, '亮暗屏', (screenX + screenRight) / 2, h - 12, '#cbd5e1');
    }

    function drawSingleSlit() {
      const canvas = $('single-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const lambdaNm = number('sgl-lambda-in');
      const slitMm = number('sgl-a');
      const screenM = number('sgl-D');
      const lambdaM = lambdaNm * 1e-9;
      const slitM = slitMm * 1e-3;
      const ratio = slitM / lambdaM;
      const firstAngle = Math.asin(Math.min(1, lambdaM / slitM));
      const centralWidthMm = 2 * screenM * Math.tan(firstAngle) * 1000;
      const lightRgb = visibleWavelengthRgb(lambdaNm);
      const lightColor = lightRgb.join(', ');

      setText('sgl-lambda-out', `${lambdaNm.toFixed(0)} nm`);
      setText('sgl-a-out', `${slitMm.toFixed(2)} mm`);
      setText('sgl-D-out', `${screenM.toFixed(2)} m`);
      setText('sgl-speed-out', `${number('sgl-speed').toFixed(2)}x`);
      $('sgl-lambda').innerHTML = `${math('\\lambda')} = ${lambdaNm.toFixed(0)} nm<small>${lambdaNm > 610 ? '偏紅光，繞射角較大' : (lambdaNm < 480 ? '偏藍光，繞射角較小' : '可見光')}</small>`;
      $('sgl-ratio').innerHTML = `${math('a/\\lambda')} = ${ratio.toFixed(0)}<small>實際尺度；畫面將角度放大呈現</small>`;
      $('sgl-angle').innerHTML = `第一暗紋 ${math('\\theta_1')} = ${(firstAngle * 180 / Math.PI).toFixed(3)}°<small>${math('\\sin\\theta_1=\\lambda/a')}</small>`;
      $('sgl-width').innerHTML = `中央亮紋寬 = ${centralWidthMm.toFixed(1)} mm<small>${math('2D\\tan\\theta_1')}；兩側亮紋較窄且較暗</small>`;

      ctx.fillStyle = '#050d1a';
      ctx.fillRect(0, 0, w, h);
      const centerY = h / 2;
      const sourceX = 22;
      const barrierX = w * .31;
      const screenX = w * .84;
      const screenRight = w - 18;
      const slitPx = 40 + (slitMm - .03) / .27 * Math.min(120, h * .27);
      const lambdaPx = 18 + (lambdaNm - 420) / 260 * 8;
      const travel = time * 72;
      const offset = positiveModulo(travel, lambdaPx);
      // Screen scale (px per mm) zooms in powers of two so the pattern always fits; a scale bar shows it,
      // so the drawn width stays proportional to the real 2D·tanθ instead of being clamped.
      let screenPxPerMm = h * .24 / 11;
      while (centralWidthMm / 2 * screenPxPerMm > h * .40) screenPxPerMm /= 2;
      while (centralWidthMm / 2 * screenPxPerMm < h * .07) screenPxPerMm *= 2;
      const firstMinPx = centralWidthMm / 2 * screenPxPerMm;

      ctx.save();
      ctx.strokeStyle = `rgba(${lightColor}, .62)`;
      ctx.lineWidth = 1.5;
      for (let x = sourceX + offset; x < barrierX - 5; x += lambdaPx) {
        ctx.beginPath();
        ctx.moveTo(x, 24);
        ctx.lineTo(x, h - 24);
        ctx.stroke();
      }
      ctx.restore();

      const sourceCount = 11;
      const sources = Array.from({ length: sourceCount }, (_, index) => ({
        x: barrierX,
        y: centerY - slitPx / 2 + slitPx * index / (sourceCount - 1)
      }));
      if ($('sgl-show-wavelets').checked) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(barrierX + 1, 18, screenX - barrierX - 2, h - 36);
        ctx.clip();
        const maxR = Math.hypot(screenX - barrierX, h);
        sources.forEach(source => {
          drawCrestRings(ctx, source.x, source.y, offset, lambdaPx, maxR, `rgba(${lightColor}, .22)`, -Math.PI / 2, Math.PI / 2);
        });
        ctx.restore();
      }

      drawSlottedBarrier(ctx, barrierX, 22, h - 22, [{ start: centerY - slitPx / 2, end: centerY + slitPx / 2 }]);
      sources.forEach(source => drawGlowPoint(ctx, source.x, source.y, 1.4, '251, 146, 60'));
      drawSceneLabel(ctx, barrierX - 14, 18, `單狹縫 a=${slitMm.toFixed(2)} mm`, 'right');

      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, .94)';
      ctx.fillRect(screenX, 22, screenRight - screenX, h - 44);
      ctx.strokeStyle = 'rgba(186, 230, 253, .7)';
      ctx.strokeRect(screenX, 22, screenRight - screenX, h - 44);
      ctx.shadowColor = `rgb(${lightColor})`;
      ctx.shadowBlur = 12;
      for (let py = 24; py < h - 24; py += 2) {
        const beta = Math.PI * (py - centerY) / firstMinPx;
        const intensity = sinc(beta) ** 2;
        ctx.fillStyle = `rgba(${lightColor}, ${.018 + .95 * intensity})`;
        ctx.fillRect(screenX + 3, py, screenRight - screenX - 6, 2.2);
      }
      ctx.restore();

      if ($('sgl-show-profile').checked) {
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let py = 24; py <= h - 24; py += 2) {
          const beta = Math.PI * (py - centerY) / firstMinPx;
          const intensity = sinc(beta) ** 2;
          const px = screenX + 4 + intensity * (screenRight - screenX - 10);
          if (py === 24) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      if ($('sgl-show-minima').checked) {
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = 'rgba(148,163,184,.78)';
        [-2, -1, 1, 2].forEach(order => {
          const y = centerY + order * firstMinPx;
          if (y < 24 || y > h - 24) return;
          ctx.beginPath();
          ctx.moveTo(barrierX, centerY);
          ctx.lineTo(screenX, y);
          ctx.stroke();
          if (!(y < 72 + 5 * 6 && y - 14 < 30 + 34 + 30)) drawSceneLabel(ctx, screenX - 8, y - 14, `${order > 0 ? '+' : ''}${order} 暗紋`, 'right');
        });
        ctx.restore();
      }
      drawSceneLabel(ctx, 24, h - 38, '平面波');
      drawSceneLabel(ctx, screenRight - 4, h - 38, '光強屏', 'right');
      {
        const barMm = [1, 2, 5, 10, 20, 50].find(mm => mm * screenPxPerMm >= 30) || 50;
        const barPx = barMm * screenPxPerMm;
        const barX = screenX - 18, barTop = 30;
        ctx.save();
        ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(barX, barTop); ctx.lineTo(barX, barTop + barPx);
        ctx.moveTo(barX - 5, barTop); ctx.lineTo(barX + 5, barTop);
        ctx.moveTo(barX - 5, barTop + barPx); ctx.lineTo(barX + 5, barTop + barPx); ctx.stroke();
        ctx.fillStyle = '#e2e8f0'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillText(`屏上 ${barMm} mm`, barX - 9, barTop + barPx / 2);
        ctx.restore();
      }
    }

    function huygensPoints(mode, count, aperture, w, h, barrierX) {
      const points = [];
      const centerY = h / 2;
      if (mode === 'plane') {
        const top = 48;
        const bottom = h - 48;
        for (let i = 0; i < count; i += 1) {
          const y = top + (bottom - top) * i / Math.max(1, count - 1);
          points.push([barrierX, y]);
        }
      } else if (mode === 'slit') {
        const top = centerY - aperture / 2;
        const bottom = centerY + aperture / 2;
        for (let i = 0; i < count; i += 1) {
          const y = top + (bottom - top) * i / Math.max(1, count - 1);
          points.push([barrierX, y]);
        }
      } else {
        const top = centerY;
        const bottom = h - 48;
        for (let i = 0; i < count; i += 1) {
          const y = top + (bottom - top) * i / Math.max(1, count - 1);
          points.push([barrierX, y]);
        }
      }
      return points;
    }

    function drawHuygens() {
      const canvas = $('huygens-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const mode = $('huy-mode').value;
      const lambda = number('huy-lambda-in');
      const aperture = number('huy-aperture-in');
      const count = number('huy-count');
      const barrierX = w * .39;
      const centerY = h / 2;
      const compact = w < 620;
      const auto = $('huy-auto').checked;
      const periodsShown = Math.max(1, Math.min(compact ? 6 : 10, Math.round((w - barrierX - 20) / lambda)));
      const turns = auto ? positiveModulo(time * 105 / lambda + 1.5, periodsShown) : number('huy-progress') / 100 * periodsShown;
      const progress = Math.round(turns / periodsShown * 100);
      const incomingOffset = positiveModulo(turns, 1) * lambda;
      const trackedRadius = turns * lambda;
      if (auto) $('huy-progress').value = progress;
      setText('huy-lambda-out', `${lambda.toFixed(0)} px`);
      setText('huy-aperture-out', `${aperture.toFixed(0)} px`);
      setText('huy-count-out', `${count.toFixed(0)} 個`);
      setText('huy-speed-out', `${number('huy-speed').toFixed(2)}x`);
      setText('huy-progress-out', `${progress}%`);
      $('huy-lambda').innerHTML = `${math('\\lambda')} = ${lambda.toFixed(0)} px<small>相鄰波前相隔一個波長</small>`;
      $('huy-aperture').innerHTML = mode === 'plane'
        ? '完整波前<small>沒有遮擋；新波前仍是直線</small>'
        : mode === 'edge'
          ? '單側遮擋<small>波前在邊緣繞入後方</small>'
          : `開口 = ${aperture.toFixed(0)} px<small>開口以外的波前被擋住</small>`;
      $('huy-points').innerHTML = `次波源 = ${count.toFixed(0)} 個<small>點越多，包絡越平滑</small>`;
      $('huy-status').innerHTML = mode === 'plane'
        ? '平面波列<small>各處次波的前緣形成新的直線波前</small>'
        : mode === 'edge'
          ? '邊緣繞射<small>未受阻的波前持續產生次波</small>'
          : '狹縫後連續波列<small>每隔一個週期，下一道波前抵達狹縫</small>';
      $('huy-aperture-in').disabled = mode !== 'slit';
      $('huy-aperture-in').closest('.control').classList.toggle('is-muted', mode !== 'slit');
      document.querySelectorAll('.huy-step').forEach(button => {
        const active = !auto && Math.abs(number('huy-progress') - Number(button.dataset.huyProgress)) <= 1;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
      ctx.fillStyle = '#f3f8fa'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(38,112,166,.045)'; ctx.fillRect(0, 0, barrierX, h);
      ctx.fillStyle = 'rgba(18,133,109,.035)'; ctx.fillRect(barrierX, 0, w - barrierX, h);
      if (mode !== 'plane') {
        ctx.fillStyle = 'rgba(165,76,83,.025)';
        ctx.fillRect(barrierX, 0, w - barrierX, mode === 'slit' ? centerY - aperture / 2 : centerY);
        if (mode === 'slit') ctx.fillRect(barrierX, centerY + aperture / 2, w - barrierX, h - centerY - aperture / 2);
        ctx.save(); ctx.strokeStyle = 'rgba(165,76,83,.4)'; ctx.setLineDash([5, 6]); ctx.lineWidth = 1;
        const limits = mode === 'slit' ? [centerY - aperture / 2, centerY + aperture / 2] : [centerY];
        limits.forEach(y => { ctx.beginPath(); ctx.moveTo(barrierX, y); ctx.lineTo(w, y); ctx.stroke(); });
        ctx.restore();
      }
      for (let x = barrierX + incomingOffset, index = 0; x > 4; x -= lambda, index += 1) {
        if (x > barrierX + 1) continue;
        ctx.strokeStyle = index === 0 || (index === 1 && incomingOffset > 0) ? '#2870b8' : 'rgba(40,112,184,.55)';
        ctx.lineWidth = index <= 1 ? 3 : 2;
        ctx.beginPath(); ctx.moveTo(x, 35); ctx.lineTo(x, h - 35); ctx.stroke();
      }
      if (!compact) drawArrow(ctx, 18, 69, barrierX - 28, 69, '#2870b8');
      if (mode !== 'plane') {
        ctx.save();
        ctx.strokeStyle = '#a54c53';
        ctx.lineWidth = compact ? 8 : 11;
        ctx.lineCap = 'round';
        if (mode === 'slit') {
          ctx.beginPath();
          ctx.moveTo(barrierX, 28);
          ctx.lineTo(barrierX, centerY - aperture / 2);
          ctx.moveTo(barrierX, centerY + aperture / 2);
          ctx.lineTo(barrierX, h - 28);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(barrierX, 28);
          ctx.lineTo(barrierX, centerY);
          ctx.stroke();
        }
        ctx.restore();
      }
      const points = huygensPoints(mode, count, aperture, w, h, barrierX);
      if ($('huy-show-wavelets').checked && trackedRadius > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(barrierX + 2, 33, w - barrierX - 14, h - 66);
        ctx.clip();
        points.forEach(([x, y], index) => {
          const emphasis = index === 0 || index === Math.floor((points.length - 1) / 2) || index === points.length - 1;
          ctx.strokeStyle = emphasis ? 'rgba(214,103,48,.78)' : `rgba(214,103,48,${Math.max(.08, .20 - points.length * .004)})`;
          ctx.lineWidth = emphasis ? 2.1 : 1;
          ctx.beginPath(); ctx.arc(x, y, trackedRadius, -Math.PI / 2, Math.PI / 2); ctx.stroke();
        });
        ctx.restore();
      }
      points.forEach(([x, y], index) => {
        const emphasis = index === 0 || index === Math.floor((points.length - 1) / 2) || index === points.length - 1;
        ctx.fillStyle = emphasis ? '#c96832' : '#dc9d72';
        ctx.beginPath(); ctx.arc(x, y, emphasis ? 5 : 3, 0, 2 * Math.PI); ctx.fill();
      });
      if ($('huy-show-envelope').checked) {
        ctx.save();
        ctx.strokeStyle = '#11856e';
        ctx.lineWidth = compact ? 3 : 3.5;
        ctx.lineCap = 'round';
        const firstY = points[0][1];
        const lastY = points[points.length - 1][1];
        for (let ring = 0; ring <= Math.floor(turns); ring += 1) {
          const radius = (turns - ring) * lambda;
          if (radius < 2) continue;
          ctx.globalAlpha = ring === 0 ? 1 : .45;
          ctx.beginPath(); let drawing = false;
          for (let y = 30; y <= h - 30; y += 2) {
            let gap = 0;
            if (!((mode === 'plane' && (y < firstY || y > lastY)) || (mode === 'edge' && y > lastY))) {
              gap = Infinity;
              for (const [, sourceY] of points) gap = Math.min(gap, Math.abs(y - sourceY));
            }
            if (gap > radius) { drawing = false; continue; }
            const x = barrierX + Math.sqrt(radius * radius - gap * gap);
            if (x > w - 10) { drawing = false; continue; }
            if (drawing) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            drawing = true;
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      if ($('huy-show-wavelets').checked && $('huy-show-envelope').checked && trackedRadius > 18) {
        const sourceY = points[Math.floor((points.length - 1) / 2)][1];
        const tangentX = barrierX + trackedRadius;
        if (tangentX < w - 34) {
          ctx.save();
          ctx.strokeStyle = '#9d5731'; ctx.lineWidth = 1.8; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(barrierX + 5, sourceY); ctx.lineTo(tangentX - 5, sourceY); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#11856e'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(tangentX, sourceY, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#7a4932'; ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
          ctx.fillText('vΔt', barrierX + Math.max(12, trackedRadius * .42), sourceY - 11);
          ctx.restore();
        }
      }
      drawSceneLabel(ctx, 12, 12, compact ? '入射波前' : '入射波前 →');
      if (!compact) drawSceneLabel(ctx, Math.min(w - 155, barrierX + 12), 12, '後續波前持續進入');
    }

    const wave2dProbe = { x: .5, y: .65 };

    function drawWave2D() {
      const { ctx, w, h } = resizeCanvas($('wave2d-canvas'));
      const f1 = number('w2-f1'), f2 = number('w2-f2');
      const a2 = number('w2-a2'), phase = number('w2-phase') * Math.PI / 180;
      const distance = Math.min(number('w2-distance'), w * .72);
      const view = $('w2-view').value;
      const speed = 90;
      const source1 = { x: w / 2 - distance / 2, y: h / 2 };
      const source2 = { x: w / 2 + distance / 2, y: h / 2 };
      const fieldCanvas = drawWave2D.fieldCanvas || (drawWave2D.fieldCanvas = document.createElement('canvas'));
      const scale = w > 900 ? 4 : 3;
      const fw = Math.ceil(w / scale), fh = Math.ceil(h / scale);
      fieldCanvas.width = fw; fieldCanvas.height = fh;
      const fieldCtx = fieldCanvas.getContext('2d');
      const image = fieldCtx.createImageData(fw, fh);
      const parts = (x, y, t) => {
        const r1 = Math.hypot(x - source1.x, y - source1.y);
        const r2 = Math.hypot(x - source2.x, y - source2.y);
        return [Math.cos(2 * Math.PI * (r1 * f1 / speed - t * f1)),
          a2 * Math.cos(2 * Math.PI * (r2 * f2 / speed - t * f2) + phase)];
      };
      const displacement = (x, y, t = time) => {
        const [u1, u2] = parts(x, y, t);
        return view === 'first' ? u1 : view === 'second' ? u2 : u1 + u2;
      };
      for (let py = 0; py < fh; py += 1) {
        for (let px = 0; px < fw; px += 1) {
          const value = displacement((px + .5) * scale, (py + .5) * scale) / (view === 'sum' ? 1 + a2 : view === 'second' ? Math.max(1, a2) : 1);
          const index = (py * fw + px) * 4;
          const amount = Math.min(1, Math.abs(value));
          const target = value >= 0 ? [240, 248, 248] : [10, 27, 43];
          image.data[index] = 115 + (target[0] - 115) * amount;
          image.data[index + 1] = 130 + (target[1] - 130) * amount;
          image.data[index + 2] = 141 + (target[2] - 141) * amount;
          image.data[index + 3] = 255;
        }
      }
      fieldCtx.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(fieldCanvas, 0, 0, w, h);
      for (const [source, name, color] of [[source1, 'S1', '#135f75'], [source2, 'S2', '#a45229']]) {
        ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(source.x, source.y, 7, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        drawSceneLabel(ctx, source.x + 12, source.y - 29, name);
      }
      const probeX = wave2dProbe.x * w, probeY = wave2dProbe.y * h;
      ctx.strokeStyle = '#d71f4e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(probeX, probeY, 9, 0, 2 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(probeX - 15, probeY); ctx.lineTo(probeX + 15, probeY); ctx.moveTo(probeX, probeY - 15); ctx.lineTo(probeX, probeY + 15); ctx.stroke();
      if ($('w2-show-graph').checked) {
        // Displacement-time graph at the probe: the last 6 s, newest on the right.
        const gw = Math.min(w - 24, Math.max(260, w * .36)), gh = Math.min(130, h * .30);
        const gx = w - gw - 12, gy = h - gh - 12;
        const span = 6, amp = 1 + a2;
        ctx.fillStyle = 'rgba(255,255,255,.93)'; ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 8); ctx.fill(); ctx.stroke();
        const px0 = gx + 12, pw = gw - 24, py0 = gy + 26, ph = gh - 40, mid = py0 + ph / 2;
        ctx.strokeStyle = '#cbd5e1'; ctx.beginPath(); ctx.moveTo(px0, mid); ctx.lineTo(px0 + pw, mid); ctx.stroke();
        const curve = (pick, color, width) => {
          ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
          for (let i = 0; i <= 200; i += 1) {
            const t = time - span + span * i / 200;
            const [u1, u2] = parts(probeX, probeY, t);
            const value = pick(u1, u2);
            const x = px0 + pw * i / 200, y = mid - value / amp * ph / 2;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };
        if (view !== 'second') curve((u1) => u1, 'rgba(19,95,117,.45)', 1.4);
        if (view !== 'first') curve((u1, u2) => u2, 'rgba(164,82,41,.45)', 1.4);
        if (view === 'sum') curve((u1, u2) => u1 + u2, '#d71f4e', 2.4);
        ctx.fillStyle = '#d71f4e'; ctx.beginPath(); ctx.arc(px0 + pw, mid - displacement(probeX, probeY) / amp * ph / 2, 4, 0, 2 * Math.PI); ctx.fill();
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
        ctx.fillStyle = '#334155'; ctx.fillText(gw < 300 ? '觀測點位移' : '觀測點位移–時間（最近 6 s）', gx + 12, gy + 18);
        ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillStyle = '#135f75'; ctx.fillText('S1', gx + gw - 92, gy + 18);
        ctx.fillStyle = '#a45229'; ctx.fillText('S2', gx + gw - 70, gy + 18);
        ctx.fillStyle = '#d71f4e'; ctx.fillText('合成', gx + gw - 48, gy + 18);
        ctx.fillStyle = '#64748b'; ctx.fillText('現在 →', gx + gw - 46, gy + gh - 4);
      }
      setText('w2-f1-out', f1.toFixed(2) + ' Hz');
      setText('w2-f2-out', f2.toFixed(2) + ' Hz');
      setText('w2-a2-out', a2.toFixed(2) + ' 倍');
      setText('w2-phase-out', number('w2-phase') + '°');
      setText('w2-distance-out', number('w2-distance') + ' px');
      setText('w2-speed-out', number('w2-speed').toFixed(2) + 'x');
      $('w2-wavelengths').innerHTML = `λ₁ ${(speed / f1).toFixed(0)} px · λ₂ ${(speed / f2).toFixed(0)} px<small>兩波波速同為 ${speed} px/s</small>`;
      $('w2-ratio').innerHTML = `頻率差 ${Math.abs(f1 - f2).toFixed(2)} Hz<small>頻率不同時，相對相位持續變化</small>`;
      $('w2-probe').innerHTML = `觀測點位移 ${displacement(probeX, probeY).toFixed(2)}<small>點擊圖面可更換觀測點</small>`;
      $('w2-status').innerHTML = view !== 'sum' ? '單一波源<small>切換到兩波疊加，才會看到干涉</small>'
        : Math.abs(f1 - f2) < .001 ? '固定干涉格局<small>同頻波的強弱區位置固定；振幅相等才可能完全相消</small>'
          : '變動的干涉格局<small>兩頻率不同，沒有長期固定的節線</small>';
    }

    function opticalImageDistance(f, objectDistance) {
      const denominator = 1 / f - 1 / objectDistance;
      if (Math.abs(denominator) < 0.0005) return Infinity;
      return 1 / denominator;
    }

    function opticalSizeText(m) {
      const size = Math.abs(m);
      if (size > 1.05) return '放大';
      if (size < 0.95) return '縮小';
      return '等大';
    }

    function formatCm(value) {
      return value < 10 ? value.toFixed(1).replace(/\.0$/, '') : value.toFixed(0);
    }

    function pointAtX(a, b, x) {
      const dx = b.x - a.x;
      if (Math.abs(dx) < 0.0001) return { x, y: a.y };
      return { x, y: a.y + (x - a.x) * (b.y - a.y) / dx };
    }

    function strokeSegment(ctx, a, b, color, width = 2, dash = null, alpha = 1) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dash) ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    function drawRay(ctx, a, b, color, width = 2.4, showArrow = true) {
      strokeSegment(ctx, a, b, color, width + 5, null, 0.07);
      strokeSegment(ctx, a, b, color, width, null, 0.9);
      if (!showArrow) return;
      const t = 0.58;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const size = 8;
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.92;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
      ctx.lineTo(x + Math.cos(angle + 2.55) * size, y + Math.sin(angle + 2.55) * size);
      ctx.lineTo(x + Math.cos(angle - 2.55) * size, y + Math.sin(angle - 2.55) * size);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function drawSceneLabel(ctx, x, y, text, align = 'left') {
      ctx.save();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      const width = ctx.measureText(text).width + 20;
      const canvasWidth = ctx.canvas.width / (ctx.keepInsideDpr || 1), plain = Math.abs(ctx.getTransform().a - (ctx.keepInsideDpr || 1)) < .01;
      if (plain && canvasWidth < 700) {      // 窄螢幕：標籤整塊留在畫面內
        if (align === 'right') x = Math.min(canvasWidth - 4, Math.max(width + 4, x)); else x = Math.max(4, Math.min(canvasWidth - 4 - width, x));
      }
      const left = align === 'right' ? x - width : x;
      ctx.fillStyle = 'rgba(255,255,255,.86)';
      ctx.strokeStyle = 'rgba(148,163,184,.42)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(left, y, width, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = css('--muted');
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, align === 'right' ? x - 10 : x + 10, y + 14);
      ctx.restore();
    }

    function drawMirrorScene(ctx, w, h, axis, mirrorX) {
      ctx.save();
      ctx.fillStyle = 'rgba(37,99,235,.035)';
      ctx.fillRect(0, 0, mirrorX, h);
      ctx.fillStyle = 'rgba(124,58,237,.045)';
      ctx.fillRect(mirrorX, 0, w - mirrorX, h);
      ctx.fillStyle = 'rgba(15,23,42,.025)';
      ctx.fillRect(0, axis, w, h - axis);
      ctx.restore();
      drawSceneLabel(ctx, 26, 20, '鏡前｜光線實際行進');
      drawSceneLabel(ctx, w - 26, 20, '鏡後｜虛像延長區', 'right');
    }

    function drawLensScene(ctx, w, h, axis, lensX) {
      ctx.save();
      ctx.fillStyle = 'rgba(234,88,12,.035)';
      ctx.fillRect(0, 0, lensX, h);
      ctx.fillStyle = 'rgba(21,128,61,.035)';
      ctx.fillRect(lensX, 0, w - lensX, h);
      ctx.fillStyle = 'rgba(15,23,42,.025)';
      ctx.fillRect(0, axis, w, h - axis);
      ctx.restore();
      drawSceneLabel(ctx, 26, 20, '物側｜入射光');
      drawSceneLabel(ctx, w - 26, 20, '像側｜折射光', 'right');
    }

    function drawOpticalAxis(ctx, w, axis) {
      ctx.save();
      ctx.strokeStyle = css('--line');
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(42, axis);
      ctx.lineTo(w - 42, axis);
      ctx.stroke();
      ctx.fillStyle = css('--muted');
      ctx.font = '13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'right';
      ctx.fillText('主軸', w - 46, axis - 10);
      ctx.restore();
    }

    function drawOpticalArrow(ctx, x, axis, heightPx, color, label, dashed = false) {
      const tipY = axis - heightPx;
      const direction = heightPx >= 0 ? -1 : 1;
      const visibleHeight = Math.max(14, Math.abs(heightPx));
      const flameSize = Math.min(13, Math.max(7, visibleHeight * 0.2));
      const flameBaseY = tipY - direction * flameSize;
      const bodyTop = Math.min(axis, flameBaseY);
      const bodyHeight = Math.max(5, Math.abs(axis - flameBaseY));
      const bodyWidth = Math.min(16, Math.max(10, visibleHeight * 0.13));
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.globalAlpha = dashed ? 0.58 : 1;
      if (dashed) ctx.setLineDash([6, 5]);

      ctx.beginPath();
      ctx.roundRect(x - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight, 3);
      if (!dashed) ctx.fill();
      else ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = '#5b3a1f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, flameBaseY);
      ctx.lineTo(x, flameBaseY + direction * 5);
      ctx.stroke();

      ctx.fillStyle = dashed ? color : '#f59e0b';
      ctx.strokeStyle = color;
      if (dashed) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x, tipY);
      ctx.bezierCurveTo(
        x - 8, tipY - direction * flameSize * 0.35,
        x - 7, flameBaseY,
        x, flameBaseY
      );
      ctx.bezierCurveTo(
        x + 7, flameBaseY,
        x + 8, tipY - direction * flameSize * 0.35,
        x, tipY
      );
      ctx.closePath();
      if (!dashed) ctx.fill();
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '700 14px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = heightPx >= 0 ? 'bottom' : 'top';
      ctx.fillText(label, x, tipY + (heightPx >= 0 ? -10 : 10));
      ctx.restore();
    }

    function drawFocusMarker(ctx, x, axis, label, color = css('--purple')) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, axis - 9);
      ctx.lineTo(x, axis + 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, axis, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, axis + 28);
      ctx.restore();
    }

    function drawAxisPointLabel(ctx, x, axis, label, color, labelOffsetY) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, axis, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.strokeText(label, x, axis + labelOffsetY);
      ctx.fillText(label, x, axis + labelOffsetY);
      ctx.restore();
    }

    function drawCurvatureCircle(ctx, centerX, axis, radius, label, labelOffsetY = -17, radiusDirection = 1) {
      if (!Number.isFinite(radius) || radius <= 0) return;
      const color = 'rgba(15,118,110,.62)';
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.arc(centerX, axis, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.setLineDash([4, 5]);
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(centerX, axis);
      ctx.lineTo(centerX + radius * radiusDirection, axis);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(centerX, axis, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.92)';
      ctx.strokeText(label, centerX, axis + labelOffsetY);
      ctx.fillStyle = color;
      ctx.fillText(label, centerX, axis + labelOffsetY);
      ctx.restore();
    }

    function drawDistanceBracket(ctx, x1, x2, y, label, color = 'rgba(15,118,110,.86)') {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.moveTo(x1, y - 6);
      ctx.lineTo(x1, y + 6);
      ctx.moveTo(x2, y - 6);
      ctx.lineTo(x2, y + 6);
      ctx.stroke();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.94)';
      ctx.strokeText(label, (x1 + x2) / 2, y - 8);
      ctx.fillText(label, (x1 + x2) / 2, y - 8);
      ctx.restore();
    }

    function drawSphericalMirror(ctx, mirrorX, axis, h, type, radius, aperture) {
      if (type === 'plane') {
        drawMirrorShape(ctx, mirrorX, axis, h, type);
        return;
      }
      const centerX = type === 'concave' ? mirrorX - radius : mirrorX + radius;
      const side = type === 'concave' ? 1 : -1;
      const pointAtOffset = offset => ({
        x: centerX + side * Math.sqrt(Math.max(0, radius * radius - offset * offset)),
        y: axis + offset
      });
      const trace = () => {
        ctx.beginPath();
        for (let i = 0; i <= 80; i += 1) {
          const point = pointAtOffset(-aperture + 2 * aperture * i / 80);
          if (i === 0) ctx.moveTo(point.x, point.y);
          else ctx.lineTo(point.x, point.y);
        }
      };
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(71,85,105,.2)';
      ctx.lineWidth = 12;
      trace();
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      trace();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(71,85,105,.46)';
      ctx.lineWidth = 1.3;
      for (let i = 1; i < 9; i += 1) {
        const point = pointAtOffset(-aperture + 2 * aperture * i / 9);
        ctx.beginPath();
        ctx.moveTo(point.x + 6, point.y - 3);
        ctx.lineTo(point.x + 17, point.y + 5);
        ctx.stroke();
      }
      ctx.fillStyle = css('--muted');
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(type === 'concave' ? '球面凹面鏡' : '球面凸面鏡', mirrorX, axis + aperture + 25);
      ctx.restore();
    }

    function reflectedVector(direction, normal) {
      const dot = direction.x * normal.x + direction.y * normal.y;
      return {
        x: direction.x - 2 * dot * normal.x,
        y: direction.y - 2 * dot * normal.y
      };
    }

    function rayEndpointInCanvas(point, direction, w, h, pad = 34) {
      const candidates = [];
      if (direction.x < -1e-6) candidates.push((pad - point.x) / direction.x);
      if (direction.x > 1e-6) candidates.push((w - pad - point.x) / direction.x);
      if (direction.y < -1e-6) candidates.push((pad - point.y) / direction.y);
      if (direction.y > 1e-6) candidates.push((h - pad - point.y) / direction.y);
      const t = Math.min(...candidates.filter(value => value > 0));
      return { x: point.x + direction.x * t, y: point.y + direction.y * t };
    }

    function shortestAngleDelta(start, end) {
      let delta = end - start;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      return delta;
    }

    // 以兩個方向向量畫夾角（與下方以角度值畫弧的 drawAngleArc 不同；同名會被覆蓋，所以分開命名）
    function drawVectorAngleArc(ctx, point, vectorA, vectorB, radius, color, label) {
      const start = Math.atan2(vectorA.y, vectorA.x);
      const end = Math.atan2(vectorB.y, vectorB.x);
      const delta = shortestAngleDelta(start, end);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, start, start + delta, delta < 0);
      ctx.stroke();
      const middle = start + delta / 2;
      const labelX = point.x + Math.cos(middle) * (radius + 11);
      const labelY = point.y + Math.sin(middle) * (radius + 11);
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(255,255,255,.94)';
      ctx.strokeText(label, labelX, labelY);
      ctx.fillText(label, labelX, labelY);
      ctx.restore();
    }

    function updateMirrorLessonControls(type) {
      const parallel = mirrorLesson === 'parallel';
      const twoF = mirrorLesson === 'twof';
      const single = parallel && mirrorParallelMode === 'single';
      const particles = parallel && mirrorParallelMode === 'particles';
      $('mirror-type').disabled = twoF;
      $('mirror-do').disabled = parallel || twoF;
      $('mirror-ho').disabled = parallel;
      $('mirror-f').disabled = type === 'plane';
      $('mirror-aperture').disabled = !particles || type === 'plane';
      $('mirror-show-curvature').disabled = type === 'plane';
      document.querySelectorAll('.mirror-curved-only').forEach(element => { element.hidden = type === 'plane' || parallel || twoF; });
      $('mirror-parallel-switch').hidden = !parallel;
      $('mirror-do-control').hidden = parallel;
      $('mirror-ho-control').hidden = parallel;
      $('mirror-aperture-control').hidden = !particles;
      $('mirror-ray-height-control').hidden = !single;
      $('mirror-particle-speed-control').hidden = !particles;
      $('mirror-ray-parallel-label').hidden = parallel || twoF;
      $('mirror-ray-vertex-label').hidden = parallel || twoF;
      $('mirror-show-extensions-label').hidden = twoF || (parallel && type !== 'convex');
      $('mirror-show-normals-label').hidden = !single;
      $('mirror-show-tangent-label').hidden = !single;
      $('mirror-show-angles-label').hidden = !single;
      $('mirror-show-particle-trails-label').hidden = !particles;
      $('mirror-canvas').classList.toggle('parallel-expanded', parallel);
      $('mirror-canvas').classList.toggle('ray-draggable', single);
      $('mirror-copy').textContent = parallel
        ? (single
          ? '上下移動單一平行光，放大檢查入射點 P 的切線、法線 PC 與反射角；近軸時 F′ 約等於 F。'
          : '同步光粒子先平行前進，碰到鏡面後依反射定律轉向；近軸粒子會在焦點附近交會。')
        : (twoF
          ? '物體鎖定在 C＝2F；比較兩條主光線的交點，並用 m＝-di/do 看出倒立、等大的原因。'
          : '切換平面鏡、凹面鏡、凸面鏡，拖曳物距與焦距，直接看反射光線、虛線延長線與成像位置如何改變。');
    }

    function drawMirrorShape(ctx, mirrorX, axis, h, type) {
      const top = 42;
      const bottom = h - 42;
      ctx.save();
      ctx.lineCap = 'round';
      const curve = type === 'concave' ? -24 : 24;
      const trace = offset => {
        ctx.beginPath();
        if (type === 'plane') {
          ctx.moveTo(mirrorX + offset, top);
          ctx.lineTo(mirrorX + offset, bottom);
        } else {
          ctx.moveTo(mirrorX + curve + offset, top);
          ctx.quadraticCurveTo(mirrorX - curve + offset, axis, mirrorX + curve + offset, bottom);
        }
      };

      ctx.strokeStyle = 'rgba(71,85,105,.22)';
      ctx.lineWidth = 12;
      trace(5);
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 4;
      trace(0);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(71,85,105,.48)';
      ctx.lineWidth = 1.5;
      for (let y = top + 10; y < bottom; y += 22) {
        ctx.beginPath();
        ctx.moveTo(mirrorX + 8, y);
        ctx.lineTo(mirrorX + 18, y + 8);
        ctx.stroke();
      }

      ctx.strokeStyle = 'rgba(255,255,255,.88)';
      ctx.lineWidth = 1.4;
      if (type === 'plane') {
        ctx.beginPath();
        ctx.moveTo(mirrorX - 1, top + 4);
        ctx.lineTo(mirrorX - 1, bottom - 4);
        ctx.stroke();
      } else {
        trace(-1.5);
        ctx.stroke();
      }
      ctx.fillStyle = css('--muted');
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(type === 'plane' ? '平面鏡' : (type === 'concave' ? '凹面鏡' : '凸面鏡'), mirrorX, bottom + 22);
      ctx.restore();
    }

    function drawOutOfView(ctx, w, h, side, y, text) {
      const x = side === 'left' ? 18 : w - 18;
      const clampedY = Math.max(76, Math.min(h - 56, y));
      const direction = side === 'left' ? -1 : 1;
      ctx.save();
      ctx.fillStyle = css('--image');
      ctx.beginPath();
      ctx.moveTo(x + direction * 9, clampedY);
      ctx.lineTo(x - direction * 5, clampedY - 9);
      ctx.lineTo(x - direction * 5, clampedY + 9);
      ctx.closePath();
      ctx.fill();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = side === 'left' ? 'left' : 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(text, side === 'left' ? 28 : w - 28, clampedY - 12);
      ctx.restore();
    }

    function drawLensShape(ctx, lensX, axis, h, type) {
      const top = 46;
      const bottom = h - 46;
      const halfHeight = (bottom - top) / 2;
      const convexShape = type !== 'concave';
      const edge = convexShape ? 7 : 24;
      const center = convexShape ? 29 : 7;
      const glass = ctx.createLinearGradient(lensX - 34, 0, lensX + 34, 0);
      glass.addColorStop(0, 'rgba(125, 211, 252, .30)');
      glass.addColorStop(.48, 'rgba(240, 249, 255, .82)');
      glass.addColorStop(1, 'rgba(56, 189, 248, .28)');
      ctx.save();
      ctx.strokeStyle = '#0369a1';
      ctx.fillStyle = glass;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (convexShape) {
        ctx.moveTo(lensX - edge, top);
        ctx.bezierCurveTo(lensX - center, axis - halfHeight * .48, lensX - center, axis + halfHeight * .48, lensX - edge, bottom);
        ctx.lineTo(lensX + edge, bottom);
        ctx.bezierCurveTo(lensX + center, axis + halfHeight * .48, lensX + center, axis - halfHeight * .48, lensX + edge, top);
        ctx.closePath();
      } else {
        ctx.moveTo(lensX - edge, top);
        ctx.bezierCurveTo(lensX - center, axis - halfHeight * .36, lensX - center, axis + halfHeight * .36, lensX - edge, bottom);
        ctx.lineTo(lensX + edge, bottom);
        ctx.bezierCurveTo(lensX + center, axis + halfHeight * .36, lensX + center, axis - halfHeight * .36, lensX + edge, top);
        ctx.closePath();
      }
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(lensX - 3, top + 12);
      ctx.lineTo(lensX - 3, bottom - 12);
      ctx.stroke();
      ctx.fillStyle = '#0369a1';
      ctx.beginPath();
      ctx.arc(lensX, axis, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css('--muted');
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(type === 'convex' ? '凸透鏡' : type === 'concave' ? '凹透鏡' : '柱狀透鏡（俯視）', lensX, bottom + 22);
      ctx.restore();
    }

    function mirrorRayGeometry(type, mirrorX, centerX, axis, radius, offset, w, h, pad) {
      const hit = type === 'plane'
        ? { x: mirrorX, y: axis + offset }
        : {
          x: centerX + (type === 'concave' ? 1 : -1) * Math.sqrt(Math.max(0, radius * radius - offset * offset)),
          y: axis + offset
        };
      const normal = type === 'plane'
        ? { x: 1, y: 0 }
        : { x: (hit.x - centerX) / radius, y: (hit.y - axis) / radius };
      const reflected = reflectedVector({ x: 1, y: 0 }, normal);
      const start = { x: pad, y: hit.y };
      const end = rayEndpointInCanvas(hit, reflected, w, h, pad);
      return { hit, normal, reflected, start, end };
    }

    function drawConstructionLabel(ctx, text, x, y, color) {
      ctx.save();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(255,255,255,.96)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    function drawTangentAtHit(ctx, hit, normal) {
      const tangent = { x: -normal.y, y: normal.x };
      const half = 76;
      const a = { x: hit.x - tangent.x * half, y: hit.y - tangent.y * half };
      const b = { x: hit.x + tangent.x * half, y: hit.y + tangent.y * half };
      strokeSegment(ctx, a, b, '#ca8a04', 2, [8, 5], 0.9);
      drawConstructionLabel(ctx, '切線', b.x + tangent.x * 9, b.y + tangent.y * 9, '#a16207');
    }

    function drawLightParticle(ctx, point, color, radius = 4.5) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath();
      ctx.arc(point.x - 1.1, point.y - 1.1, radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function pointAlongMirrorRay(geometry, distance) {
      const incomingLength = Math.hypot(
        geometry.hit.x - geometry.start.x,
        geometry.hit.y - geometry.start.y
      );
      const reflectedLength = Math.hypot(
        geometry.end.x - geometry.hit.x,
        geometry.end.y - geometry.hit.y
      );
      if (distance <= incomingLength) {
        const ratio = Math.max(0, distance / incomingLength);
        return {
          point: {
            x: geometry.start.x + (geometry.hit.x - geometry.start.x) * ratio,
            y: geometry.start.y + (geometry.hit.y - geometry.start.y) * ratio
          },
          reflected: false,
          total: incomingLength + reflectedLength
        };
      }
      const reflectedDistance = distance - incomingLength;
      if (reflectedDistance > reflectedLength) return null;
      const ratio = reflectedLength ? reflectedDistance / reflectedLength : 0;
      return {
        point: {
          x: geometry.hit.x + (geometry.end.x - geometry.hit.x) * ratio,
          y: geometry.hit.y + (geometry.end.y - geometry.hit.y) * ratio
        },
        reflected: true,
        total: incomingLength + reflectedLength
      };
    }

    function drawParallelMirrorLesson() {
      const canvas = $('mirror-canvas');
      const type = $('mirror-type').value;
      const single = mirrorParallelMode === 'single';
      updateMirrorLessonControls(type);
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);

      const fInput = number('mirror-f');
      const apertureRatio = number('mirror-aperture');
      const heightRatio = number('mirror-ray-height');
      const axis = h * 0.53;
      const pad = 42;
      const mirrorX = type === 'convex' ? w * 0.43 : w * 0.72;
      const availableRadius = type === 'convex'
        ? (w - pad - mirrorX) / 2.08
        : (mirrorX - pad) / 2.08;
      const radius = Math.max(52, Math.min(h * 0.31, availableRadius));
      const scaleX = type === 'plane' ? 1 : radius / (2 * fInput);
      const centerX = type === 'plane' ? null : (type === 'concave' ? mirrorX - radius : mirrorX + radius);
      const focusX = type === 'plane' ? null : (mirrorX + centerX) / 2;
      const beamAperture = type === 'plane' ? h * 0.28 : Math.max(20, radius * apertureRatio);
      const mirrorAperture = type === 'plane' ? h * 0.32 : radius * 0.74;
      const apertureText = apertureRatio <= 0.36 ? '近軸' : (apertureRatio >= 0.58 ? '大孔徑' : '中等孔徑');

      setText('mirror-do-out', '不使用');
      setText('mirror-f-out', type === 'plane' ? '不使用' : (type === 'convex' ? `${fInput.toFixed(0)} cm（f = −${fInput.toFixed(0)}）` : `${fInput.toFixed(0)} cm`));
      setText('mirror-ho-out', '不使用');
      setText('mirror-aperture-out', type === 'plane' ? '平行光束' : `${apertureText}（${apertureRatio.toFixed(2)}R）`);
      setText('mirror-particle-speed-out', `${number('mirror-particle-speed').toFixed(2)}x`);
      const heightDirection = Math.abs(heightRatio) < 0.005 ? '主軸' : (heightRatio < 0 ? '上方' : '下方');
      setText('mirror-ray-height-out', `${heightDirection} ${Math.abs(heightRatio).toFixed(2)}R`);

      drawMirrorScene(ctx, w, h, axis, mirrorX);
      drawOpticalAxis(ctx, w, axis);
      if (type !== 'plane') {
        if ($('mirror-show-curvature').checked) {
          drawCurvatureCircle(ctx, centerX, axis, radius, 'C＝2F', -18, type === 'concave' ? 1 : -1);
        }
        drawFocusMarker(ctx, focusX, axis, 'F', css('--purple'));
        if (!$('mirror-show-curvature').checked) drawFocusMarker(ctx, centerX, axis, 'C＝2F', css('--muted'));
        const bracketY = Math.min(h - 24, axis + mirrorAperture + 58);
        drawDistanceBracket(ctx, centerX, mirrorX, bracketY, 'R＝2f；F 在正中央');
      }

      const status = $('mir-status');
      if (single) {
        const offset = type === 'plane' ? heightRatio * h * 0.34 : heightRatio * radius;
        const ray = mirrorRayGeometry(type, mirrorX, centerX, axis, radius, offset, w, h, pad);
        drawRay(ctx, ray.start, ray.hit, css('--blue'), 3.2);
        drawRay(ctx, ray.hit, ray.end, css('--green'), 3.4);

        if ($('mirror-show-normals').checked) {
          if (type === 'plane') {
            strokeSegment(ctx, { x: ray.hit.x - 128, y: ray.hit.y }, { x: ray.hit.x + 42, y: ray.hit.y }, '#475569', 2, [7, 5], 0.84);
            drawConstructionLabel(ctx, '法線', ray.hit.x - 86, ray.hit.y - 15, '#475569');
          } else {
            strokeSegment(ctx, ray.hit, { x: centerX, y: axis }, '#475569', 2, [7, 5], 0.84);
            drawConstructionLabel(
              ctx,
              '法線 PC',
              centerX + (ray.hit.x - centerX) * 0.18,
              axis + (ray.hit.y - axis) * 0.18 + (offset <= 0 ? -36 : 36),
              '#475569'
            );
          }
        }
        if ($('mirror-show-tangent').checked) drawTangentAtHit(ctx, ray.hit, ray.normal);
        if (type === 'convex' && $('mirror-show-extensions').checked) {
          const extension = rayEndpointInCanvas(ray.hit, { x: -ray.reflected.x, y: -ray.reflected.y }, w, h, pad);
          strokeSegment(ctx, ray.hit, extension, css('--red'), 1.8, [8, 7], 0.68);
        }

        drawSphericalMirror(ctx, mirrorX, axis, h, type, radius, mirrorAperture);
        ctx.save();
        ctx.fillStyle = '#be123c';
        ctx.beginPath();
        ctx.arc(ray.hit.x, ray.hit.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        drawConstructionLabel(ctx, 'P', ray.hit.x + (type === 'convex' ? -16 : 17), ray.hit.y - 17, '#be123c');

        if (type !== 'plane') {
          drawAxisPointLabel(ctx, centerX, axis, 'C＝2F', '#0f766e', -22);
          drawAxisPointLabel(ctx, focusX, axis, 'F', css('--purple'), 25);
        }
        if ($('mirror-show-angles').checked) {
          const normalOnIncidentSide = type === 'convex'
            ? ray.normal
            : { x: -ray.normal.x, y: -ray.normal.y };
          drawVectorAngleArc(ctx, ray.hit, { x: -1, y: 0 }, normalOnIncidentSide, 27, css('--blue'), 'θi');
          drawVectorAngleArc(ctx, ray.hit, normalOnIncidentSide, ray.reflected, 39, css('--green'), 'θr');
          drawSceneLabel(ctx, Math.max(26, ray.hit.x - 190), 58, 'P 點：θi＝θr');
        }

        $('mir-object').innerHTML = '單一平行光<small>上下拖曳光線高度</small>';
        $('mir-image').innerHTML = type === 'plane'
          ? '沒有有限焦點<small>反射後沿原方向返回</small>'
          : `課本焦點 F＝R/2＝${fInput.toFixed(0)} cm<small>適用於近軸光線</small>`;
        $('mir-mag').innerHTML = type === 'plane'
          ? '法線垂直鏡面<small>切線與法線互相垂直</small>'
          : `光線高度＝${Math.abs(heightRatio).toFixed(2)}R<small>法線 PC 通過曲率中心</small>`;

        let crossingX = null;
        if (type !== 'plane' && Math.abs(ray.reflected.y) > 1e-5) {
          const crossingTime = (axis - ray.hit.y) / ray.reflected.y;
          crossingX = ray.hit.x + crossingTime * ray.reflected.x;
        }
        const focusErrorPx = crossingX === null ? 0 : Math.abs(crossingX - focusX);
        const focusErrorCm = type === 'plane' ? 0 : focusErrorPx / scaleX;
        status.classList.toggle('warning', type !== 'plane' && focusErrorPx > 7);
        if (type === 'plane') {
          status.innerHTML = '平面鏡反射<small>無論高度，入射角都等於反射角</small>';
        } else if (crossingX === null) {
          status.innerHTML = '主軸光線原路返回<small>稍微移動高度，就能看到與主軸的交點</small>';
        } else {
          if (crossingX > pad && crossingX < w - pad && focusErrorPx > 5) {
            drawFocusMarker(ctx, crossingX, axis, 'F′', '#be123c');
          }
          status.innerHTML = focusErrorPx <= 7
            ? `近軸光：F′ 幾乎就是 F<small>偏差約 ${focusErrorCm.toFixed(2)} cm</small>`
            : `高軸光：F′ 不再等於 F<small>偏差約 ${focusErrorCm.toFixed(2)} cm，這是球面像差</small>`;
        }
      } else {
        const offsets = Array.from({ length: 9 }, (_, index) => (-1 + index / 4) * beamAperture);
        const rays = offsets.map(offset => mirrorRayGeometry(type, mirrorX, centerX, axis, radius, offset, w, h, pad));

        if ($('mirror-show-particle-trails').checked) {
          rays.forEach(ray => {
            strokeSegment(ctx, ray.start, ray.hit, css('--blue'), 1.45, null, 0.24);
            strokeSegment(ctx, ray.hit, ray.end, css('--green'), 1.55, null, 0.28);
            if (type === 'convex' && $('mirror-show-extensions').checked) {
              const extension = rayEndpointInCanvas(ray.hit, { x: -ray.reflected.x, y: -ray.reflected.y }, w, h, pad);
              strokeSegment(ctx, ray.hit, extension, css('--red'), 1.15, [7, 7], 0.34);
            }
          });
        }

        drawSphericalMirror(ctx, mirrorX, axis, h, type, radius, mirrorAperture);
        const totals = rays.map(ray => (
          Math.hypot(ray.hit.x - ray.start.x, ray.hit.y - ray.start.y) +
          Math.hypot(ray.end.x - ray.hit.x, ray.end.y - ray.hit.y)
        ));
        const cycleLength = Math.max(...totals) + 120;
        const travel = (time * 185) % cycleLength;
        for (let group = 0; group < 6; group += 1) {
          const distance = (travel + group * cycleLength / 6) % cycleLength;
          rays.forEach(ray => {
            const sample = pointAlongMirrorRay(ray, distance);
            if (!sample) return;
            drawLightParticle(ctx, sample.point, sample.reflected ? css('--green') : css('--blue'));
          });
        }

        if (type !== 'plane') {
          drawAxisPointLabel(ctx, centerX, axis, 'C＝2F', '#0f766e', -22);
          drawAxisPointLabel(ctx, focusX, axis, 'F', css('--purple'), 25);
          ctx.save();
          ctx.strokeStyle = 'rgba(124,58,237,.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(focusX, axis, 9 + 2.5 * Math.sin(time * 7), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        $('mir-object').innerHTML = '平行光粒子束<small>同一波前同步向右前進</small>';
        $('mir-image').innerHTML = type === 'plane'
          ? '沒有有限焦點<small>反射粒子仍維持平行</small>'
          : `焦點 F ≈ R/2＝${fInput.toFixed(0)} cm<small>觀察粒子在焦點附近交會</small>`;
        $('mir-mag').innerHTML = type === 'plane'
          ? '粒子原路反射<small>每一列維持水平</small>'
          : `${apertureText}光束 ${apertureRatio.toFixed(2)}R<small>孔徑越小，交會越集中</small>`;
        status.classList.toggle('warning', type !== 'plane' && apertureRatio > 0.46);
        if (type === 'plane') {
          status.innerHTML = '平面鏡不會聚光<small>粒子反射後仍保持平行</small>';
        } else if (type === 'convex') {
          status.innerHTML = apertureRatio > 0.46
            ? '大孔徑：反向延長不交於單一點<small>球面像差變得明顯</small>'
            : '凸面鏡使粒子束發散<small>反向延長線近似交於鏡後 F</small>';
        } else {
          status.innerHTML = apertureRatio > 0.46
            ? '大孔徑：粒子不會同時穿過單一點<small>這是球面像差，不是動畫誤差</small>'
            : '近軸粒子集中通過 F 附近<small>縮小孔徑會更接近課本理想焦點</small>';
        }
      }
    }

    // Outgoing part of a principal ray that meets the mirror/lens plane at `hit` (paraxial model: every
    // outgoing ray passes through the image tip, or appears to come from it for a virtual image).
    // `forwardX` is the x the light travels toward after the mirror/lens (left for mirrors, right for lenses);
    // `behindX` is the far edge on the other side, used for the dashed extension when the image is out of view.
    function drawOutgoingPrincipalRay(ctx, hit, imageTip, imageX, realImage, imageInView, forwardX, behindX, showExtensions) {
      if (realImage) {
        drawRay(ctx, hit, imageInView ? imageTip : pointAtX(hit, imageTip, forwardX), css('--green'), 2.6);
        return;
      }
      drawRay(ctx, hit, pointAtX(hit, imageTip, forwardX), css('--green'), 2.6);
      if (showExtensions) strokeSegment(ctx, hit, pointAtX(hit, imageTip, imageInView ? imageX : behindX), css('--red'), 1.8, [7, 7], 0.7);
    }

    function drawMirror() {
      if (mirrorLesson === 'parallel') {
        drawParallelMirrorLesson();
        return;
      }
      const canvas = $('mirror-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);

      const twoF = mirrorLesson === 'twof';
      let type = $('mirror-type').value;
      const fInput = number('mirror-f');
      if (twoF) {
        type = 'concave';
        $('mirror-type').value = type;
        $('mirror-do').value = String(2 * fInput);
      }
      const objectDistance = twoF ? 2 * fInput : number('mirror-do');
      const objectHeight = number('mirror-ho');
      const signedF = type === 'plane' ? Infinity : (type === 'concave' ? fInput : -fInput);
      const rawImageDistance = type === 'plane' ? -objectDistance : opticalImageDistance(signedF, objectDistance);
      const finiteImage = Number.isFinite(rawImageDistance) && Math.abs(rawImageDistance) < 900;
      const magnification = finiteImage ? (type === 'plane' ? 1 : -rawImageDistance / objectDistance) : NaN;
      const imageHeight = finiteImage ? magnification * objectHeight : 0;
      const realImage = finiteImage && rawImageDistance > 0;
      const virtualImage = finiteImage && rawImageDistance < 0;
      const axis = h * 0.52;
      const pad = 58;
      const mirrorX = w * 0.54;
      const leftDomain = Math.max(130, objectDistance, type === 'plane' ? 0 : 2 * fInput);
      const scaleX = Math.max(0.62, Math.min(
        (mirrorX - pad) / leftDomain,
        (w - pad - mirrorX) / 130
      ));
      const objectX = mirrorX - objectDistance * scaleX;
      const imageX = finiteImage ? mirrorX - rawImageDistance * scaleX : null;
      const scaleY = Math.min(4, Math.max(2.4, (h - 100) / 90));
      const objectTip = { x: objectX, y: axis - objectHeight * scaleY };
      const imageTip = finiteImage ? { x: imageX, y: axis - imageHeight * scaleY } : null;
      const imageInView = finiteImage && imageX >= pad && imageX <= w - pad;

      updateMirrorLessonControls(type);
      setText('mirror-do-out', `${formatCm(objectDistance)} cm`);
      setText('mirror-f-out', type === 'plane' ? '不使用' : (type === 'convex' ? `${fInput.toFixed(0)} cm（f = −${fInput.toFixed(0)}）` : `${fInput.toFixed(0)} cm`));
      setText('mirror-ho-out', `${objectHeight.toFixed(0)} cm`);
      setText('mirror-aperture-out', '僅平行光模式使用');
      $('mir-object').innerHTML = `物距 do = ${formatCm(objectDistance)} cm<small>物在鏡前</small>`;
      $('mir-image').innerHTML = finiteImage
        ? `像距 di = ${rawImageDistance.toFixed(1)} cm<small>${realImage ? '正值：鏡前實像' : '負值：鏡後虛像'}</small>`
        : '像距 di = ∞<small>反射光近似平行</small>';
      $('mir-mag').innerHTML = finiteImage
        ? `放大率 m = ${magnification.toFixed(2)}<small>${magnification >= 0 ? '正立' : '倒立'}、${opticalSizeText(magnification)}</small>`
        : '放大率 m = ∞<small>物體在焦點附近</small>';
      const status = $('mir-status');
      status.classList.toggle('warning', !finiteImage);
      if (!finiteImage) {
        status.innerHTML = '焦點上不成有限像<small>反射光近似平行，像在無限遠</small>';
      } else if (type === 'plane') {
        status.innerHTML = '平面鏡虛像<small>正立、等大，像在鏡後</small>';
      } else {
        const kind = `${type === 'concave' ? '凹面鏡' : '凸面鏡'}${realImage ? '實像' : '虛像'}`;
        status.innerHTML = `${kind}<small>${magnification >= 0 ? '正立' : '倒立'}、${opticalSizeText(magnification)}</small>`;
      }
      if (twoF) {
        status.classList.remove('warning');
        $('mir-object').innerHTML = `物距 do = 2f = ${objectDistance.toFixed(0)} cm<small>物體底部位於 C</small>`;
        $('mir-image').innerHTML = `像距 di = 2f = ${rawImageDistance.toFixed(0)} cm<small>實像也落在 C</small>`;
        $('mir-mag').innerHTML = '放大率 m = -1.00<small>負號代表倒立，|m|=1 代表等大</small>';
        status.innerHTML = 'C＝2F 等大成像<small>凹面鏡實像中，do=di 才會等大</small>';
      }

      drawMirrorScene(ctx, w, h, axis, mirrorX);
      drawOpticalAxis(ctx, w, axis);
      if (type !== 'plane') {
        const focusX = mirrorX - signedF * scaleX;
        const centerX = mirrorX - 2 * signedF * scaleX;
        if ($('mirror-show-curvature').checked) {
          drawCurvatureCircle(ctx, centerX, axis, 2 * fInput * scaleX, twoF ? 'C＝2F' : 'C', -17, type === 'concave' ? 1 : -1);
        }
        if (focusX > pad - 10 && focusX < w - pad + 10) drawFocusMarker(ctx, focusX, axis, 'F');
        if (!$('mirror-show-curvature').checked && centerX > pad - 10 && centerX < w - pad + 10) {
          drawFocusMarker(ctx, centerX, axis, twoF ? 'C＝2F' : 'C', css('--muted'));
        }
        if (twoF) {
          drawDistanceBracket(ctx, centerX, mirrorX, 72, 'R＝2f；F 在正中央');
        }
      }

      const showParallelRay = $('mirror-ray-parallel').checked;
      const showVertexRay = $('mirror-ray-vertex').checked;
      if (twoF) {
        const focusPoint = { x: mirrorX - fInput * scaleX, y: axis };
        const pParallel = { x: mirrorX, y: objectTip.y };
        const pThroughFocus = pointAtX(objectTip, focusPoint, mirrorX);
        drawRay(ctx, objectTip, pParallel, css('--blue'), 2.4);
        drawRay(ctx, pParallel, imageTip, css('--green'), 2.8);
        drawRay(ctx, objectTip, pThroughFocus, css('--blue'), 2.4);
        drawRay(ctx, pThroughFocus, imageTip, css('--green'), 2.8);
        drawSceneLabel(ctx, Math.max(26, objectX + 18), 92, '平行主軸 → 反射後通過 F');
        drawSceneLabel(ctx, Math.max(26, objectX + 18), h - 50, '通過 F → 反射後平行主軸');
      } else if (showParallelRay || showVertexRay) {
        const pParallel = { x: mirrorX, y: objectTip.y };
        const pVertex = { x: mirrorX, y: axis };
        if (showParallelRay) drawRay(ctx, objectTip, pParallel, css('--blue'), 2.2);
        if (showVertexRay) drawRay(ctx, objectTip, pVertex, css('--blue'), 2.2);
        if (!finiteImage) {
          const focusX = mirrorX - signedF * scaleX;
          const focusPoint = { x: focusX, y: axis };
          const end1 = pointAtX(pParallel, focusPoint, pad);
          const rayVector = { x: focusPoint.x - pParallel.x, y: focusPoint.y - pParallel.y };
          const parallelGuide = { x: pVertex.x + rayVector.x, y: pVertex.y + rayVector.y };
          const end2 = pointAtX(pVertex, parallelGuide, pad);
          if (showParallelRay) drawRay(ctx, pParallel, end1, css('--green'), 2.6);
          if (showVertexRay) drawRay(ctx, pVertex, end2, css('--green'), 2.6);
        } else if (realImage) {
          const target1 = imageInView ? imageTip : pointAtX(pParallel, imageTip, pad);
          const target2 = imageInView ? imageTip : pointAtX(pVertex, imageTip, pad);
          if (showParallelRay) drawRay(ctx, pParallel, target1, css('--green'), 2.6);
          if (showVertexRay) drawRay(ctx, pVertex, target2, css('--green'), 2.6);
        } else {
          const leftEnd1 = pointAtX(pParallel, imageTip, pad);
          const leftEnd2 = pointAtX(pVertex, imageTip, pad);
          if (showParallelRay) drawRay(ctx, pParallel, leftEnd1, css('--green'), 2.6);
          if (showVertexRay) drawRay(ctx, pVertex, leftEnd2, css('--green'), 2.6);
          if ($('mirror-show-extensions').checked) {
            const extensionX = imageInView ? imageX : w - pad;
            if (showParallelRay) strokeSegment(ctx, pParallel, pointAtX(pParallel, imageTip, extensionX), css('--red'), 1.8, [7, 7], 0.7);
            if (showVertexRay) strokeSegment(ctx, pVertex, pointAtX(pVertex, imageTip, extensionX), css('--red'), 1.8, [7, 7], 0.7);
          }
        }
      }
      // Rays 3 and 4 of a curved mirror: aimed at F → reflects parallel; aimed at C → reflects back on itself.
      if (!twoF && type !== 'plane' && finiteImage) {
        const extras = [];
        if ($('mirror-ray-focus').checked && Math.abs(objectDistance - signedF) > .5) extras.push({ x: mirrorX - signedF * scaleX, y: axis });
        if ($('mirror-ray-center').checked && Math.abs(objectDistance - 2 * signedF) > .5) extras.push({ x: mirrorX - 2 * signedF * scaleX, y: axis });
        for (const aim of extras) {
          const hit = pointAtX(objectTip, aim, mirrorX);
          if (Math.abs(hit.y - axis) > h * .48) continue;
          drawRay(ctx, objectTip, hit, css('--blue'), 2.2);
          // Object between the point and the mirror: the incident ray only *appears* to come from F or C.
          if ((aim.x - objectX) * (mirrorX - objectX) < 0 || aim.x > mirrorX) strokeSegment(ctx, aim, objectTip, css('--blue'), 1.2, [4, 5], .5);
          drawOutgoingPrincipalRay(ctx, hit, imageTip, imageX, realImage, imageInView, pad, w - pad, $('mirror-show-extensions').checked);
        }
      }

      drawMirrorShape(ctx, mirrorX, axis, h, type);
      drawOpticalArrow(ctx, objectX, axis, objectHeight * scaleY, css('--orange'), imageInView && Math.abs(imageX - objectX) < 40 && imageHeight * objectHeight > 0 ? '物、像重疊' : '物體');
      if (imageInView) {
        drawOpticalArrow(ctx, imageX, axis, imageHeight * scaleY, css('--image'), Math.abs(imageX - objectX) < 40 && imageHeight * objectHeight > 0 ? '' : realImage ? '實像' : '虛像', virtualImage);
      } else if (finiteImage) {
        drawOutOfView(
          ctx,
          w,
          h,
          imageX < pad ? 'left' : 'right',
          axis - imageHeight * scaleY,
          `${realImage ? '實像' : '虛像'}在畫面外（${Math.abs(rawImageDistance).toFixed(0)} cm）`
        );
      }
    }

    // 柱狀透鏡（例如一杯水）：只在水平方向聚焦，上下方向不折光。
    // 眼睛在透鏡另一側遠處時，看到字的「左右倍率」M = f/(f − d)，上下倍率 = 1。
    //   d < f：M > 1，字變寬、不顛倒；d = f：像在無限遠，看起來一片模糊；
    //   f < d < 2f：M < −1，左右顛倒且變寬；d = 2f：M = −1；d > 2f：左右顛倒且變窄。
    function drawCylinderLens(ctx, w, h, f, d) {
      const compact = w < 680;
      const text = ($('lens-cyl-text').value || 'R 光 F').slice(0, 10);
      const chars = Array.from(text);
      const denom = f - d;
      const finiteImage = Math.abs(denom) > 0.25;
      const M = finiteImage ? f / denom : Infinity;
      const di = finiteImage ? f * d / (d - f) : Infinity;
      const red = '#dc2626', blue = '#2563eb';
      const font = size => `800 ${size}px "Times New Roman", "Tinos", "DFKai-SB", serif`;

      setText('lens-do-out', `${formatCm(d)} cm`);
      setText('lens-f-out', `${f.toFixed(0)} cm`);
      $('lens-object').innerHTML = `字卡到透鏡 d = ${formatCm(d)} cm<small>${d < f ? '在焦點以內' : Math.abs(d - f) < 0.5 ? '剛好在焦點' : d < 2 * f ? '在 F 與 2F 之間' : '在 2F 以外'}</small>`;
      $('lens-image').innerHTML = finiteImage
        ? `像距 di = ${di.toFixed(1)} cm<small>${di > 0 ? '俯視圖中，像在透鏡右側（實像）' : '俯視圖中，像在透鏡左側（虛像）'}</small>`
        : '像距 di = ∞<small>字卡在焦點上</small>';
      $('lens-mag').innerHTML = finiteImage
        ? `左右倍率 M = f/(f − d) = ${M.toFixed(2)}<small>上下倍率永遠 = 1：柱狀透鏡只在水平方向折光</small>`
        : '左右倍率 M = ∞<small>上下倍率仍 = 1</small>';
      const status = $('lens-status');
      status.classList.toggle('warning', !finiteImage);
      status.innerHTML = !finiteImage
        ? '左右拉成一片模糊<small>字卡在焦點，水平方向的像在無限遠</small>'
        : M > 0
          ? `左右不顛倒、變寬 ${M.toFixed(1)} 倍<small>上下不顛倒；像放大鏡，但只放大左右</small>`
          : `左右顛倒、${Math.abs(M) > 1.05 ? '變寬' : Math.abs(M) < 0.95 ? '變窄' : '等寬'}<small>上下仍然不顛倒，所以看起來像「鏡像字」</small>`;

      // ---------- 版面 ----------
      const tv = compact ? { x: 0, y: 0, w, h: Math.round(h * 0.46) } : { x: 0, y: 0, w: Math.round(w * 0.55), h };
      const fv = compact ? { x: 8, y: tv.h + 6, w: w - 16, h: h - tv.h - 14 } : { x: tv.w + 10, y: 10, w: w - tv.w - 18, h: h - 20 };

      // ---------- 俯視圖 ----------
      ctx.save();
      ctx.fillStyle = 'rgba(37,99,235,.025)';
      ctx.fillRect(tv.x, tv.y, tv.w, tv.h);
      const axis = tv.y + tv.h * 0.54;
      const lensX = tv.x + tv.w * 0.45;
      const span = Math.max(3.2 * f, d + 8);
      const scale = (lensX - tv.x - 26) / span;
      const objX = lensX - d * scale;
      const half = Math.min(tv.h * 0.17, 52);
      const xr = tv.x + tv.w - 34;
      strokeSegment(ctx, { x: tv.x + 8, y: axis }, { x: tv.x + tv.w - 8, y: axis }, 'rgba(71,85,105,.35)', 1.2, [6, 6]);
      [[-1, 'F'], [1, 'F'], [-2, '2F'], [2, '2F']].forEach(([k, label]) => {
        const x = lensX + k * f * scale;
        if (x > tv.x + 12 && x < tv.x + tv.w - 12) drawFocusMarker(ctx, x, axis, label, Math.abs(k) === 1 ? css('--purple') : css('--muted'));
      });
      drawLensShape(ctx, lensX, axis, tv.h, 'cylinder-top');
      // 字卡（從上往下看是一條線）：眼睛在右邊往左看，眼睛的左手邊 = 畫面下方
      const ends = [
        { y: axis + half, color: red, ch: chars[0] },
        { y: axis - half, color: blue, ch: chars[chars.length - 1] }
      ];
      ctx.lineCap = 'round';
      ctx.strokeStyle = css('--orange');
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(objX, axis - half); ctx.lineTo(objX, axis + half); ctx.stroke();
      const showParallel = $('lens-ray-parallel').checked;
      const showCenter = $('lens-ray-center').checked;
      const showExt = $('lens-show-extensions').checked;
      const imgX = finiteImage ? lensX + di * scale : null;
      ends.forEach(end => {
        const obj = { x: objX, y: end.y };
        const imgPt = finiteImage ? { x: imgX, y: axis + (end.y - axis) * (-di / d) } : null;
        const hitP = { x: lensX, y: end.y };
        const hitC = { x: lensX, y: axis };
        const focusR = { x: lensX + f * scale, y: axis };
        if (showParallel) {
          drawRay(ctx, obj, hitP, end.color, 2);
          drawRay(ctx, hitP, pointAtX(hitP, focusR, xr), end.color, 2, false);
        }
        if (showCenter) {
          drawRay(ctx, obj, hitC, end.color, 2);
          drawRay(ctx, hitC, pointAtX(obj, hitC, xr), end.color, 2, false);
        }
        if (finiteImage && di < 0 && showExt) {
          const back = Math.max(tv.x + 8, imgX);
          if (showParallel) strokeSegment(ctx, hitP, pointAtX(hitP, focusR, back), end.color, 1.6, [6, 6], 0.65);
          if (showCenter) strokeSegment(ctx, hitC, pointAtX(obj, hitC, back), end.color, 1.6, [6, 6], 0.65);
        }
        end.img = imgPt;
      });
      // 像
      if (finiteImage && imgX > tv.x + 8 && imgX < xr) {
        const [a, b] = ends.map(e => e.img);
        if (Math.abs(a.y - axis) < tv.h * 0.48) {
          strokeSegment(ctx, a, b, css('--image'), 5, di < 0 ? [8, 6] : null, 0.75);
        }
      }
      const tag = (x, y, s, color) => {
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = font(13);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(s, x, y + 1);
        ctx.restore();
      };
      ends.forEach(end => tag(objX - 18, end.y, end.ch, end.color));
      if (finiteImage && imgX > tv.x + 8 && imgX < xr) {
        ends.forEach(end => { if (Math.abs(end.img.y - axis) < tv.h * 0.46) tag(end.img.x + 18, end.img.y, end.ch, end.color); });
      }
      // 眼睛
      const eyeX = tv.x + tv.w - 20;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#334155'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(eyeX, axis, 9, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#334155'; ctx.beginPath(); ctx.arc(eyeX - 4, axis, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      drawSceneLabel(ctx, tv.x + 10, tv.y + 10, compact ? '俯視圖（從上往下看）' : '俯視圖：從上往下看，只畫水平方向');
      drawSceneLabel(ctx, tv.x + tv.w - 8, compact ? tv.y + tv.h - 36 : tv.y + 10, '眼睛在右邊往左看', 'right');
      ctx.save();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = css('--orange'); ctx.textAlign = 'center';
      ctx.fillText('字卡', objX, axis + half + 26);
      if (finiteImage && imgX > tv.x + 8 && imgX < xr && Math.abs(-di / d) * half < tv.h * 0.4) {
        ctx.fillStyle = css('--image');
        ctx.fillText(di > 0 ? '像（左右對調）' : '虛像', imgX, axis - Math.abs(di / d) * half - 22);
      }
      ctx.restore();

      // ---------- 正視圖：眼睛看到的 ----------
      ctx.save();
      ctx.fillStyle = '#fffdf5';
      ctx.strokeStyle = '#d6cfb8';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(fv.x, fv.y, fv.w, fv.h, 10); ctx.fill(); ctx.stroke();
      ctx.restore();
      drawSceneLabel(ctx, fv.x + 10, fv.y + 10, '眼睛看到的（正視圖）');
      const cx = fv.x + fv.w / 2;
      ctx.save();
      ctx.font = font(100);
      const unit = ctx.measureText(text).width / 100;
      ctx.restore();
      const fs = Math.max(20, Math.min(58, fv.h * 0.13, (fv.w - 50) / Math.max(1, unit)));
      ctx.font = font(fs);
      const textW = ctx.measureText(text).width;
      const firstW = ctx.measureText(chars[0]).width, lastW = ctx.measureText(chars[chars.length - 1]).width;
      const y1 = fv.y + 58 + fs * 0.5;
      const gy0 = y1 + fs * 0.75 + 34, gy1 = fv.y + fv.h - 44;
      const y2 = (gy0 + gy1) / 2;
      const gHalf = Math.min(fv.w * 0.4, textW * 0.5 + 40);
      const drawCard = (x, y, sx, blur) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(sx, 1);
        if (blur > 0.3) ctx.filter = `blur(${blur.toFixed(1)}px)`;
        ctx.font = font(fs);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#1f2933';
        ctx.fillText(text, 0, 0);
        ctx.fillStyle = red;
        ctx.beginPath(); ctx.arc(-textW / 2 + firstW / 2, fs * 0.62, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = blue;
        ctx.beginPath(); ctx.arc(textW / 2 - lastW / 2, fs * 0.62, 5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      };
      drawCard(cx, y1, 1, 0);
      ctx.save();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = css('--muted'); ctx.textAlign = 'center';
      ctx.fillText('透鏡上方：直接看到的字', cx, y1 - fs * 0.5 - 12);
      ctx.restore();
      // 透鏡外的部分照原樣
      ctx.save();
      ctx.beginPath();
      ctx.rect(fv.x, gy0, fv.w, gy1 - gy0);
      ctx.rect(cx - gHalf, gy0, 2 * gHalf, gy1 - gy0);
      ctx.clip('evenodd');
      drawCard(cx, y2, 1, 0);
      ctx.restore();
      // 透鏡內：左右乘上 M
      const absM = Math.abs(M);
      const shownM = finiteImage ? Math.sign(M) * Math.min(absM, 9) : 9;
      const blur = !finiteImage ? 9 : absM > 3 ? Math.min(8, (absM - 3) * 0.7) : 0;
      ctx.save();
      ctx.beginPath(); ctx.roundRect(cx - gHalf, gy0, 2 * gHalf, gy1 - gy0, 12); ctx.clip();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - gHalf, gy0, 2 * gHalf, gy1 - gy0);
      drawCard(cx, y2, shownM, blur);
      const sheen = ctx.createLinearGradient(cx - gHalf, 0, cx + gHalf, 0);
      sheen.addColorStop(0, 'rgba(56,189,248,.30)');
      sheen.addColorStop(0.2, 'rgba(186,230,253,.10)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,.04)');
      sheen.addColorStop(0.8, 'rgba(186,230,253,.10)');
      sheen.addColorStop(1, 'rgba(56,189,248,.30)');
      ctx.fillStyle = sheen; ctx.fillRect(cx - gHalf, gy0, 2 * gHalf, gy1 - gy0);
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx - gHalf * 0.62, gy0 + 10); ctx.lineTo(cx - gHalf * 0.62, gy1 - 10); ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#0369a1'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(cx - gHalf, gy0, 2 * gHalf, gy1 - gy0, 12); ctx.stroke();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = '#0369a1'; ctx.textAlign = 'center';
      ctx.fillText('透過柱狀透鏡看到的字', cx, gy0 - 9);
      ctx.fillStyle = css('--ink') || '#1f2933';
      const line = finiteImage
        ? `左右 ×${M.toFixed(2)}${M < 0 ? '（負號＝左右顛倒）' : ''}，上下 ×1`
        : '左右倍率 ∞：看起來一片模糊';
      ctx.fillText(line, cx, gy1 + 22);
      ctx.restore();
    }

    function drawLens() {
      const canvas = $('lens-canvas');
      const type = $('lens-type').value;
      const cylinder = type === 'cylinder';
      canvas.classList.toggle('cyl', cylinder);
      $('lens-ho').closest('.control').style.display = cylinder ? 'none' : '';
      $('lens-cyl-text-control').style.display = cylinder ? '' : 'none';
      $('lens-ray-focus').closest('.check').style.display = cylinder ? 'none' : '';
      $('lens-show-curvature').closest('.check').style.display = cylinder ? 'none' : '';
      $('lens-cyl-sweep').closest('.check').style.display = cylinder ? '' : 'none';
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      if (cylinder) {
        const fCyl = number('lens-f');
        if ($('lens-cyl-sweep').checked && running) {
          // 字卡從透鏡旁慢慢移到 3f 再回來
          const sweep = fCyl * (0.15 + 2.85 * (1 - Math.cos(time * 0.45)) / 2);
          $('lens-do').value = String(Math.min(120, Math.round(sweep * 2) / 2));
        }
        drawCylinderLens(ctx, w, h, fCyl, number('lens-do'));
        return;
      }
      const objectDistance = number('lens-do');
      const fInput = number('lens-f');
      const objectHeight = number('lens-ho');
      const signedF = type === 'convex' ? fInput : -fInput;
      const rawImageDistance = opticalImageDistance(signedF, objectDistance);
      const finiteImage = Number.isFinite(rawImageDistance) && Math.abs(rawImageDistance) < 900;
      const magnification = finiteImage ? -rawImageDistance / objectDistance : NaN;
      const imageHeight = finiteImage ? magnification * objectHeight : 0;
      const realImage = finiteImage && rawImageDistance > 0;
      const virtualImage = finiteImage && rawImageDistance < 0;
      const axis = h * 0.52;
      const pad = 58;
      const lensX = w * 0.5;
      const scaleX = Math.max(0.62, Math.min(
        (lensX - pad) / 130,
        (w - pad - lensX) / 130
      ));
      const objectX = lensX - objectDistance * scaleX;
      const imageX = finiteImage ? lensX + rawImageDistance * scaleX : null;
      const scaleY = Math.min(4, Math.max(2.4, (h - 100) / 90));
      const objectTip = { x: objectX, y: axis - objectHeight * scaleY };
      const imageTip = finiteImage ? { x: imageX, y: axis - imageHeight * scaleY } : null;
      const imageInView = finiteImage && imageX >= pad && imageX <= w - pad;

      setText('lens-do-out', `${formatCm(objectDistance)} cm`);
      setText('lens-f-out', (type === 'concave' ? `${fInput.toFixed(0)} cm（f = −${fInput.toFixed(0)}）` : `${fInput.toFixed(0)} cm`));
      setText('lens-ho-out', `${objectHeight.toFixed(0)} cm`);
      $('lens-object').innerHTML = `物距 do = ${formatCm(objectDistance)} cm<small>物在透鏡左側</small>`;
      $('lens-image').innerHTML = finiteImage
        ? `像距 di = ${rawImageDistance.toFixed(1)} cm<small>${realImage ? '正值：右側實像' : '負值：左側虛像'}</small>`
        : '像距 di = ∞<small>折射光近似平行</small>';
      $('lens-mag').innerHTML = finiteImage
        ? `放大率 m = ${magnification.toFixed(2)}<small>${magnification >= 0 ? '正立' : '倒立'}、${opticalSizeText(magnification)}</small>`
        : '放大率 m = ∞<small>物體在焦點附近</small>';
      const status = $('lens-status');
      status.classList.toggle('warning', !finiteImage);
      if (!finiteImage) {
        status.innerHTML = '焦點上不成有限像<small>折射光近似平行，像在無限遠</small>';
      } else {
        const kind = `${type === 'convex' ? '凸透鏡' : '凹透鏡'}${realImage ? '實像' : '虛像'}`;
        status.innerHTML = `${kind}<small>${magnification >= 0 ? '正立' : '倒立'}、${opticalSizeText(magnification)}</small>`;
      }

      drawLensScene(ctx, w, h, axis, lensX);
      drawOpticalAxis(ctx, w, axis);
      if ($('lens-show-curvature').checked) {
        // 對稱薄透鏡、空氣中 n 約 1.5 時，透鏡製造公式給出 |R| 約等於 |f|。
        const radius = fInput * scaleX;
        const leftCenterX = type === 'convex' ? lensX + radius : lensX - radius;
        const rightCenterX = type === 'convex' ? lensX - radius : lensX + radius;
        drawCurvatureCircle(ctx, leftCenterX, axis, radius, 'C₁', -18, leftCenterX < lensX ? 1 : -1);
        drawCurvatureCircle(ctx, rightCenterX, axis, radius, 'C₂', -38, rightCenterX < lensX ? 1 : -1);
      }
      const focalPositions = [
        { x: lensX - fInput * scaleX, label: 'F', color: css('--purple') },
        { x: lensX + fInput * scaleX, label: 'F', color: css('--purple') },
        { x: lensX - 2 * fInput * scaleX, label: '2F', color: css('--muted') },
        { x: lensX + 2 * fInput * scaleX, label: '2F', color: css('--muted') }
      ];
      focalPositions.forEach(marker => {
        if (marker.x > pad - 10 && marker.x < w - pad + 10) {
          drawFocusMarker(ctx, marker.x, axis, marker.label, marker.color);
        }
      });

      const showParallelRay = $('lens-ray-parallel').checked;
      const showCenterRay = $('lens-ray-center').checked;
      if (showParallelRay || showCenterRay) {
        const pParallel = { x: lensX, y: objectTip.y };
        const pCenter = { x: lensX, y: axis };
        if (showParallelRay) drawRay(ctx, objectTip, pParallel, css('--blue'), 2.2);
        if (showCenterRay) drawRay(ctx, objectTip, pCenter, css('--blue'), 2.2);

        if (!finiteImage) {
          const centerEnd = pointAtX(objectTip, pCenter, w - pad);
          const centerVector = { x: centerEnd.x - pCenter.x, y: centerEnd.y - pCenter.y };
          const parallelGuide = { x: pParallel.x + centerVector.x, y: pParallel.y + centerVector.y };
          const parallelEnd = pointAtX(pParallel, parallelGuide, w - pad);
          if (showParallelRay) drawRay(ctx, pParallel, parallelEnd, css('--green'), 2.6);
          if (showCenterRay) drawRay(ctx, pCenter, centerEnd, css('--green'), 2.6);
        } else if (realImage) {
          const target1 = imageInView ? imageTip : pointAtX(pParallel, imageTip, w - pad);
          const target2 = imageInView ? imageTip : pointAtX(pCenter, imageTip, w - pad);
          if (showParallelRay) drawRay(ctx, pParallel, target1, css('--green'), 2.6);
          if (showCenterRay) drawRay(ctx, pCenter, target2, css('--green'), 2.6);
        } else {
          const rightEnd1 = pointAtX(pParallel, imageTip, w - pad);
          const rightEnd2 = pointAtX(pCenter, imageTip, w - pad);
          if (showParallelRay) drawRay(ctx, pParallel, rightEnd1, css('--green'), 2.6);
          if (showCenterRay) drawRay(ctx, pCenter, rightEnd2, css('--green'), 2.6);
          if ($('lens-show-extensions').checked) {
            const extensionX = imageInView ? imageX : pad;
            if (showParallelRay) strokeSegment(ctx, pParallel, pointAtX(pParallel, imageTip, extensionX), css('--red'), 1.8, [7, 7], 0.7);
            if (showCenterRay) strokeSegment(ctx, pCenter, pointAtX(pCenter, imageTip, extensionX), css('--red'), 1.8, [7, 7], 0.7);
          }
        }
      }
      // Ray 3: aimed at the object-side focal point (for a concave lens, at the far-side F) → leaves parallel.
      if ($('lens-ray-focus').checked && finiteImage && Math.abs(objectDistance - signedF) > .5) {
        const aim = { x: lensX - signedF * scaleX, y: axis };
        const hit = pointAtX(objectTip, aim, lensX);
        if (Math.abs(hit.y - axis) < h * .48) {
          drawRay(ctx, objectTip, hit, css('--blue'), 2.2);
          if ((aim.x - objectX) * (lensX - objectX) < 0 || aim.x > lensX) strokeSegment(ctx, aim, objectTip, css('--blue'), 1.2, [4, 5], .5);
          drawOutgoingPrincipalRay(ctx, hit, imageTip, imageX, realImage, imageInView, w - pad, pad, $('lens-show-extensions').checked);
        }
      }

      drawLensShape(ctx, lensX, axis, h, type);
      drawOpticalArrow(ctx, objectX, axis, objectHeight * scaleY, css('--orange'), imageInView && Math.abs(imageX - objectX) < 40 && imageHeight * objectHeight > 0 ? '物、像重疊' : '物體');
      if (imageInView) {
        drawOpticalArrow(ctx, imageX, axis, imageHeight * scaleY, css('--image'), Math.abs(imageX - objectX) < 40 && imageHeight * objectHeight > 0 ? '' : realImage ? '實像' : '虛像', virtualImage);
      } else if (finiteImage) {
        drawOutOfView(
          ctx,
          w,
          h,
          imageX < pad ? 'left' : 'right',
          axis - imageHeight * scaleY,
          `${realImage ? '實像' : '虛像'}在畫面外（${Math.abs(rawImageDistance).toFixed(0)} cm）`
        );
      }
    }

    const digitalSegments = {
      '0': 'abcdef',
      '1': 'bc',
      '2': 'abdeg',
      '3': 'abcdg',
      '4': 'bcfg',
      '5': 'acdfg',
      '6': 'acdefg',
      '7': 'abc',
      '8': 'abcdefg',
      '9': 'abcdfg',
      '-': 'g'
    };

    function digitalCharacterWidth(character, size) {
      if (character === ':') return size * 0.3;
      if (character === ' ') return size * 0.38;
      return size * 0.68;
    }

    function digitalTextWidth(text, size) {
      const spacing = size * 0.1;
      return [...text].reduce((sum, character) => sum + digitalCharacterWidth(character, size) + spacing, -spacing);
    }

    function drawDigitalCharacter(ctx, character, x, y, size) {
      const width = digitalCharacterWidth(character, size);
      if (character === ':') {
        ctx.beginPath();
        ctx.arc(x + width / 2, y - size * 0.2, size * 0.055, 0, Math.PI * 2);
        ctx.arc(x + width / 2, y + size * 0.2, size * 0.055, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      if (character === ' ') return;
      const segments = digitalSegments[character];
      if (!segments) {
        ctx.save();
        ctx.font = `800 ${size * 0.82}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(character, x + width / 2, y);
        ctx.restore();
        return;
      }
      const left = x + width * 0.14;
      const right = x + width * 0.86;
      const top = y - size * 0.42;
      const middle = y;
      const bottom = y + size * 0.42;
      const segmentLines = {
        a: [left, top, right, top],
        b: [right, top, right, middle],
        c: [right, middle, right, bottom],
        d: [left, bottom, right, bottom],
        e: [left, middle, left, bottom],
        f: [left, top, left, middle],
        g: [left, middle, right, middle]
      };
      ctx.save();
      ctx.lineWidth = Math.max(3, size * 0.095);
      ctx.lineCap = 'round';
      for (const segment of segments) {
        const line = segmentLines[segment];
        ctx.beginPath();
        ctx.moveTo(line[0], line[1]);
        ctx.lineTo(line[2], line[3]);
        ctx.stroke();
      }
      ctx.restore();
    }

    function fittedReflectionTextSize(ctx, text, style, preferredSize, maxWidth) {
      if (!text) return preferredSize;
      let width;
      if (style === 'digital') {
        width = digitalTextWidth(text, preferredSize);
      } else {
        ctx.save();
        ctx.font = `800 ${preferredSize}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        width = ctx.measureText(text).width;
        ctx.restore();
      }
      return width > maxWidth ? preferredSize * maxWidth / width : preferredSize;
    }

    function drawReflectionText(ctx, text, x, y, size, style, color, flipX, flipY, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      if (style === 'digital') {
        const totalWidth = digitalTextWidth(text, size);
        const spacing = size * 0.1;
        let cursor = -totalWidth / 2;
        for (const character of text) {
          drawDigitalCharacter(ctx, character, cursor, 0, size);
          cursor += digitalCharacterWidth(character, size) + spacing;
        }
      } else {
        ctx.font = `800 ${size}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 0);
      }
      ctx.restore();
    }

    // 指針時鐘：secs = 從 12:00 起算的秒數（0–43199）。角度從 12 點方向順時針量。
    function reflectionClockSeconds(style, text) {
      if (style === 'clock') {
        const now = new Date();
        return (now.getHours() % 12) * 3600 + now.getMinutes() * 60 + now.getSeconds();
      }
      const match = /(\d{1,2})\s*[:：]\s*(\d{1,2})(?:\s*[:：]\s*(\d{1,2}))?/.exec(text || '');
      if (!match) return 10 * 3600 + 10 * 60;
      return ((Number(match[1]) % 12) * 3600 + Math.min(59, Number(match[2])) * 60 + Math.min(59, Number(match[3] || 0))) % 43200;
    }

    function formatClockSeconds(secs) {
      const s = ((Math.round(secs) % 43200) + 43200) % 43200;
      const hour = Math.floor(s / 3600) || 12;
      const pad = value => String(value).padStart(2, '0');
      return `${hour}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
    }

    // 鏡像後各指針指到哪裡：直立鏡 θ → −θ；水面 θ → 180° − θ；兩次反射 θ → θ + 180°。
    function reflectedHandReading(secs, mode) {
      const map = deg => mode === 'vertical' ? -deg : mode === 'water' ? 180 - deg : deg + 180;
      const norm = deg => ((deg % 360) + 360) % 360;
      const hourDeg = norm(map(secs / 120)), minuteDeg = norm(map(secs / 10)), secondDeg = norm(map(secs * 6));
      return { hour: hourDeg / 30, minute: minuteDeg / 6, second: secondDeg / 6 };
    }

    function drawAnalogClock(ctx, x, y, radius, secs, color, flipX, flipY, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fffdf7';
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(3, radius * 0.07);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#334155';
      for (let i = 0; i < 60; i++) {
        const a = i / 60 * Math.PI * 2;
        const big = i % 5 === 0;
        ctx.lineWidth = big ? Math.max(1.8, radius * 0.03) : 1;
        ctx.beginPath();
        ctx.moveTo(Math.sin(a) * radius * (big ? 0.8 : 0.86), -Math.cos(a) * radius * (big ? 0.8 : 0.86));
        ctx.lineTo(Math.sin(a) * radius * 0.92, -Math.cos(a) * radius * 0.92);
        ctx.stroke();
      }
      ctx.fillStyle = '#1f2933';
      ctx.font = `700 ${Math.max(10, radius * 0.19)}px "Times New Roman", "Tinos", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = 1; k <= 12; k++) {
        const a = k / 12 * Math.PI * 2;
        ctx.fillText(String(k), Math.sin(a) * radius * 0.65, -Math.cos(a) * radius * 0.65);
      }
      const hand = (deg, length, width, handColor, tail = 0.12) => {
        const a = deg * Math.PI / 180;
        ctx.strokeStyle = handColor;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-Math.sin(a) * radius * tail, Math.cos(a) * radius * tail);
        ctx.lineTo(Math.sin(a) * radius * length, -Math.cos(a) * radius * length);
        ctx.stroke();
      };
      hand(secs / 120, 0.46, Math.max(4, radius * 0.075), '#1f2933');
      hand(secs / 10, 0.72, Math.max(3, radius * 0.05), '#2563eb');
      hand(secs * 6, 0.82, Math.max(1.4, radius * 0.022), '#dc2626', 0.2);
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, radius * 0.05), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawClockCaption(ctx, x, y, text, color, maxW = Infinity) {
      ctx.save();
      ctx.font = '700 14px "Times New Roman", "Tinos", "DFKai-SB", serif';
      const width = ctx.measureText(text).width;
      x = Math.max(width / 2 + 8, Math.min(maxW - width / 2 - 8, x));
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      ctx.fillRect(x - width / 2 - 6, y - 11, width + 12, 22);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
      ctx.restore();
    }

    function drawVerticalMirror(ctx, x, h) {
      const top = 34;
      const bottom = h - 34;
      strokeSegment(ctx, { x: x + 5, y: top }, { x: x + 5, y: bottom }, 'rgba(71,85,105,.2)', 12);
      strokeSegment(ctx, { x, y: top }, { x, y: bottom }, '#475569', 4);
      ctx.save();
      ctx.strokeStyle = 'rgba(71,85,105,.48)';
      ctx.lineWidth = 1.3;
      for (let y = top + 12; y < bottom; y += 22) {
        ctx.beginPath();
        ctx.moveTo(x + 8, y);
        ctx.lineTo(x + 18, y + 8);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWaterSurface(ctx, w, surfaceY, h) {
      const water = ctx.createLinearGradient(0, surfaceY, 0, h);
      water.addColorStop(0, 'rgba(14,165,233,.12)');
      water.addColorStop(1, 'rgba(14,165,233,.035)');
      ctx.fillStyle = water;
      ctx.fillRect(0, surfaceY, w, h - surfaceY);
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 4) {
        const y = surfaceY + Math.sin(x / 18) * 2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawReflection() {
      const canvas = $('reflection-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);

      const mode = $('reflection-mode').value;
      const style = $('reflection-style').value;
      const text = $('reflection-content').value || 'A';
      const objectDistance = number('reflection-do');
      const preferredSize = number('reflection-font-size');
      const showGuide = $('reflection-show-guide').checked;
      const vertical = mode === 'vertical';
      const water = mode === 'water';
      const clockMode = style === 'clock' || style === 'clockset';
      const clockSecs = clockMode ? reflectionClockSeconds(style, text) : 0;
      const imageReading = clockMode ? reflectedHandReading(clockSecs, mode) : null;
      $('reflection-content').disabled = style === 'clock';
      const drawItem = (x, y, size, radius, flipX, flipY, color, alpha) => {
        if (clockMode) drawAnalogClock(ctx, x, y, radius, clockSecs, color, flipX, flipY, alpha);
        else drawReflectionText(ctx, text, x, y, size, style, color, flipX, flipY, alpha);
      };
      const handText = reading => `時針指 ${Math.floor(reading.hour) || 12} 點多、分針指 ${Math.floor(reading.minute + 1e-6)} 分`;
      const objectCaption = clockMode ? `實際 ${formatClockSeconds(clockSecs)}` : '';
      const imageCaption = !clockMode ? '' : vertical
        ? `鏡中看起來 ${formatClockSeconds(43200 - clockSecs)}`
        : handText(imageReading);

      setText('reflection-do-out', `${objectDistance.toFixed(0)} cm`);
      setText('reflection-font-size-out', preferredSize.toFixed(0));
      $('reflection-distance').innerHTML = `do = ${objectDistance.toFixed(0)} cm｜di = -${objectDistance.toFixed(0)} cm<small>|di| = do，物與像到反射面等距</small>`;
      $('reflection-size').innerHTML = '物像大小 1：1<small>平面反射不放大也不縮小</small>';
      $('reflection-direction').innerHTML = vertical
        ? '水平鏡射<small>上下不變，左右位置反向</small>'
        : water
          ? '垂直鏡射<small>左右不變，上下位置反向</small>'
          : '兩次反射＝中心對稱<small>直立鏡與水平鏡各反射一次，相當於繞交線旋轉 180°</small>';
      $('reflection-status').innerHTML = vertical
        ? '直立平面鏡虛像<small>拖曳物體，鏡後的像同步對稱移動</small>'
        : water
          ? '平靜水面倒影<small>把物體往上拉，倒影會等距往下移</small>'
          : '直角雙面鏡的二次像<small>單一平面鏡做不到；需兩面互相垂直的鏡子</small>';
      if (clockMode) {
        const real = formatClockSeconds(clockSecs);
        $('reflection-size').innerHTML = `${style === 'clock' ? '現在時間' : '輸入的時間'} ${real}<small>藍＝分針、紅＝秒針、黑＝時針</small>`;
        $('reflection-direction').innerHTML = vertical
          ? `鏡中時間 = 12:00:00 − 實際時間<small>每根指針都對鉛直線（12–6）左右對稱：θ → −θ</small>`
          : water
            ? '指針對水平線（3–9）上下對稱<small>θ → 180° − θ：時針、分針各自翻轉，合起來不是一個真正的時間</small>'
            : '指針轉了 180°<small>θ → θ + 180°：時針加 6 小時、分針加 30 分，兩者對不起來</small>';
        $('reflection-status').innerHTML = vertical
          ? `鏡中看起來 ${formatClockSeconds(43200 - clockSecs)}<small>例：${real} 在鏡中讀成 ${formatClockSeconds(43200 - clockSecs)}，兩者相加 = 12 點整</small>`
          : `${handText(imageReading)}<small>秒針指 ${Math.floor(imageReading.second + 1e-6)} 秒；鐘面上的數字也${water ? '上下' : '上下左右都'}反了</small>`;
      }

      ctx.save();
      ctx.fillStyle = vertical ? 'rgba(37,99,235,.025)' : (water ? 'rgba(14,165,233,.035)' : 'rgba(124,58,237,.025)');
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      if (vertical) {
        const mirrorX = w / 2;
        const y = Math.max(60, Math.min(h - 60, h / 2 + reflectionOffset.y));
        const maxOffset = Math.max(46, w / 2 - 72);
        const offset = 30 + (objectDistance / 100) * (maxOffset - 30);
        const dragX = Math.max(-maxOffset + offset + 20, Math.min(maxOffset - offset - 20, reflectionOffset.x));
        const objectX = mirrorX - offset + dragX;
        const imageX = mirrorX + offset - dragX;
        const sideClearance = Math.max(46, 2 * Math.min(offset - 24, objectX - 34));
        const size = clockMode ? preferredSize : fittedReflectionTextSize(ctx, text, style, preferredSize, sideClearance);
        const clockRadius = Math.max(20, Math.min(preferredSize * 1.1, mirrorX - objectX - 10, objectX - 8, h / 2 - 70));
        const narrow = w < 560;
        ctx.fillStyle = 'rgba(124,58,237,.035)';
        ctx.fillRect(mirrorX, 0, w - mirrorX, h);
        if (showGuide) {
          const guideY = Math.min(h - 52, y + (clockMode ? clockRadius + 44 : size * 0.68 + 48));
          strokeSegment(ctx, { x: objectX, y: guideY }, { x: imageX, y: guideY }, 'rgba(15,118,110,.7)', 1.8, [7, 6]);
          ctx.save();
          ctx.strokeStyle = 'rgba(15,118,110,.82)';
          ctx.fillStyle = 'rgba(15,118,110,.9)';
          ctx.lineWidth = 2;
          ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.textAlign = 'center';
          [objectX, mirrorX, imageX].forEach(markX => {
            ctx.beginPath();
            ctx.moveTo(markX, guideY - 7);
            ctx.lineTo(markX, guideY + 7);
            ctx.stroke();
          });
          ctx.fillText('do', (objectX + mirrorX) / 2, guideY - 9);
          ctx.fillText('|di|', (mirrorX + imageX) / 2, guideY - 9);
          ctx.restore();
        }
        drawItem(objectX, y, size, clockRadius, false, false, css('--orange'), 1);
        drawItem(imageX, y, size, clockRadius, true, false, css('--image'), 0.82);
        if (clockMode) {
          drawClockCaption(ctx, objectX, narrow ? y - clockRadius - 16 : y + clockRadius + 18, objectCaption, css('--orange'), w);
          drawClockCaption(ctx, imageX, y + clockRadius + 18, imageCaption, css('--image'), w);
        }
        drawVerticalMirror(ctx, mirrorX, h);
        drawSceneLabel(ctx, mirrorX - 16, 18, '鏡前｜物體側', 'right');
        drawSceneLabel(ctx, mirrorX + 16, 18, '鏡後｜虛像側');
      } else if (water) {
        const surfaceY = h / 2;
        const x = Math.max(70, Math.min(w - 70, w / 2 + reflectionOffset.x));
        const maxOffset = Math.max(48, h / 2 - 68);
        const offset = 34 + (objectDistance / 100) * (maxOffset - 34);
        const dragY = Math.max(-maxOffset + offset + 18, Math.min(maxOffset - offset - 18, reflectionOffset.y));
        const objectY = surfaceY - offset + dragY;
        const imageY = surfaceY + offset - dragY;
        const size = clockMode ? preferredSize : fittedReflectionTextSize(ctx, text, style, preferredSize, Math.max(100, w - 120));
        const clockRadius = Math.max(22, Math.min(preferredSize * 1.1, offset - dragY - 8, maxOffset - 6));
        drawWaterSurface(ctx, w, surfaceY, h);
        if (showGuide) {
          const guideX = w - 42;
          strokeSegment(ctx, { x: guideX, y: objectY }, { x: guideX, y: imageY }, 'rgba(15,118,110,.7)', 1.8, [7, 6]);
          ctx.save();
          ctx.strokeStyle = 'rgba(15,118,110,.82)';
          ctx.fillStyle = 'rgba(15,118,110,.9)';
          ctx.lineWidth = 2;
          ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.textAlign = 'right';
          [objectY, surfaceY, imageY].forEach(markY => {
            ctx.beginPath();
            ctx.moveTo(guideX - 7, markY);
            ctx.lineTo(guideX + 7, markY);
            ctx.stroke();
          });
          ctx.fillText('do', guideX - 11, (objectY + surfaceY) / 2 + 4);
          ctx.fillText('|di|', guideX - 11, (surfaceY + imageY) / 2 + 4);
          ctx.restore();
        }
        drawItem(x, objectY, size, clockRadius, false, false, css('--orange'), 1);
        drawItem(x, imageY, size, clockRadius, false, true, css('--image'), clockMode ? 0.75 : 0.62);
        if (clockMode) {
          if (w < 560) {
            drawClockCaption(ctx, x, Math.max(14, objectY - clockRadius - 16), objectCaption, css('--orange'), w);
            drawClockCaption(ctx, x, Math.min(h - 14, imageY + clockRadius + 16), imageCaption, css('--image'), w);
          } else {
            const captionX = x + clockRadius + 110 < w - 60 ? x + clockRadius + 110 : x - clockRadius - 110;
            drawClockCaption(ctx, captionX, objectY, objectCaption, css('--orange'), w);
            drawClockCaption(ctx, captionX, imageY, imageCaption, css('--image'), w);
          }
        }
        drawSceneLabel(ctx, 22, surfaceY - 20, '水面上｜物體');
        drawSceneLabel(ctx, 22, surfaceY + 22, '水面下｜虛像');
      } else {
        const center = { x: w / 2, y: h / 2 };
        const offsetX = 48 + objectDistance / 100 * Math.max(20, w * .18);
        const offsetY = 34 + objectDistance / 100 * Math.max(16, h * .18);
        const objectX = Math.max(70, Math.min(w - 70, center.x - offsetX + reflectionOffset.x));
        const objectY = Math.max(58, Math.min(h - 58, center.y - offsetY + reflectionOffset.y));
        const imageX = 2 * center.x - objectX;
        const imageY = 2 * center.y - objectY;
        const size = clockMode ? preferredSize : fittedReflectionTextSize(ctx, text, style, preferredSize, Math.max(100, w * .38));
        const clockRadius = Math.max(22, Math.min(preferredSize * 1.1, Math.hypot(imageX - objectX, imageY - objectY) / 2 - 6, h / 4));
        ctx.save();
        ctx.strokeStyle = 'rgba(124,58,237,.35)';
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(center.x, 24);
        ctx.lineTo(center.x, h - 24);
        ctx.moveTo(24, center.y);
        ctx.lineTo(w - 24, center.y);
        ctx.stroke();
        ctx.fillStyle = css('--purple');
        ctx.beginPath();
        ctx.arc(center.x, center.y, 5, 0, Math.PI * 2);
        ctx.fill();
        if (showGuide) strokeSegment(ctx, { x: objectX, y: objectY }, { x: imageX, y: imageY }, 'rgba(15,118,110,.7)', 1.8, [7, 6]);
        ctx.restore();
        drawItem(objectX, objectY, size, clockRadius, false, false, css('--orange'), 1);
        drawItem(imageX, imageY, size, clockRadius, true, true, css('--image'), .82);
        if (clockMode) {
          drawClockCaption(ctx, objectX, Math.max(14, objectY - clockRadius - 16), objectCaption, css('--orange'), w);
          drawClockCaption(ctx, imageX, Math.min(h - 14, imageY + clockRadius + 16), imageCaption, css('--image'), w);
        }
        drawSceneLabel(ctx, center.x - 14, center.y - 16, '對稱中心', 'right');
      }
    }

    function reflectPointAcrossLine(point, a, b) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSq = dx * dx + dy * dy;
      const t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
      const foot = { x: a.x + t * dx, y: a.y + t * dy };
      return { x: 2 * foot.x - point.x, y: 2 * foot.y - point.y };
    }

    function drawMirrorSegment(ctx, a, b, person) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      let nx = -dy / length;
      let ny = dx / length;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (nx * (person.x - mid.x) + ny * (person.y - mid.y) > 0) {
        nx *= -1;
        ny *= -1;
      }
      ctx.save();
      ctx.lineCap = 'round';
      strokeSegment(ctx, a, b, 'rgba(71,85,105,.20)', 12);
      strokeSegment(ctx, a, b, '#475569', 4);
      ctx.strokeStyle = 'rgba(71,85,105,.48)';
      ctx.lineWidth = 1.3;
      const steps = Math.max(3, Math.floor(length / 24));
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const x = a.x + dx * t;
        const y = a.y + dy * t;
        ctx.beginPath();
        ctx.moveTo(x + nx * 5, y + ny * 5);
        ctx.lineTo(x + nx * 14 + dx / length * 5, y + ny * 14 + dy / length * 5);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawPersonSymbol(ctx, point, color, label, virtual = false, order = 0) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = virtual ? 2 : 2.6;
      ctx.globalAlpha = virtual ? Math.max(0.42, 0.9 - order * 0.1) : 1;
      if (virtual) ctx.setLineDash(order > 1 ? [4, 4] : [7, 4]);
      ctx.beginPath();
      ctx.arc(point.x, point.y - 8, 6, 0, Math.PI * 2);
      if (virtual) ctx.stroke();
      else ctx.fill();
      ctx.beginPath();
      ctx.moveTo(point.x - 10, point.y + 9);
      ctx.quadraticCurveTo(point.x, point.y - 1, point.x + 10, point.y + 9);
      ctx.stroke();
      ctx.setLineDash([]);
      if (label) {
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(label, point.x, point.y + 14);
      }
      ctx.restore();
    }

    function mirrorDepthColor(order) {
      const palette = ['#7c3aed', '#0284c7', '#15803d', '#ea580c', '#be123c', '#475569'];
      return palette[(Math.max(1, order) - 1) % palette.length];
    }

    function segmentIntersection(p1, p2, a, b) {
      const rx = p2.x - p1.x;
      const ry = p2.y - p1.y;
      const sx = b.x - a.x;
      const sy = b.y - a.y;
      const denominator = rx * sy - ry * sx;
      if (Math.abs(denominator) < 1e-8) return null;
      const qx = a.x - p1.x;
      const qy = a.y - p1.y;
      const t = (qx * sy - qy * sx) / denominator;
      const u = (qx * ry - qy * rx) / denominator;
      if (t <= 1e-6 || t >= 1 - 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
      return { x: p1.x + t * rx, y: p1.y + t * ry };
    }

    function buildMirrorChain(count, angleDegrees) {
      const panelLength = 120;
      const turn = (180 - angleDegrees) * Math.PI / 180;
      const points = [{ x: 0, y: 0 }];
      for (let index = 0; index < count; index++) {
        const direction = (index - (count - 1) / 2) * turn;
        const previous = points[points.length - 1];
        points.push({
          x: previous.x + panelLength * Math.cos(direction),
          y: previous.y + panelLength * Math.sin(direction)
        });
      }
      const anchor = count % 2 === 1
        ? {
            x: (points[Math.floor(count / 2)].x + points[Math.floor(count / 2) + 1].x) / 2,
            y: (points[Math.floor(count / 2)].y + points[Math.floor(count / 2) + 1].y) / 2
          }
        : points[count / 2];
      const centered = points.map(point => ({ x: point.x - anchor.x, y: point.y - anchor.y }));
      return Array.from({ length: count }, (_, index) => ({
        a: centered[index],
        b: centered[index + 1],
        index
      }));
    }

    function validateMirrorPath(object, observer, path, mirrors) {
      const imageStages = [object];
      path.forEach(mirrorIndex => {
        imageStages.push(reflectPointAcrossLine(
          imageStages[imageStages.length - 1],
          mirrors[mirrorIndex].a,
          mirrors[mirrorIndex].b
        ));
      });
      let current = observer;
      const reverseHits = [];
      for (let step = path.length - 1; step >= 0; step--) {
        const mirror = mirrors[path[step]];
        const hit = segmentIntersection(current, imageStages[step + 1], mirror.a, mirror.b);
        if (!hit) return null;
        reverseHits.push(hit);
        current = hit;
      }
      return reverseHits.reverse();
    }

    function drawTrifoldMirrors() {
      const canvas = $('trifold-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);

      const mirrorCount = number('tri-mirror-count');
      const angleInput = $('tri-angle-in');
      angleInput.disabled = mirrorCount === 1;
      const angle = mirrorCount === 1 ? 0 : Number(angleInput.value);
      const distance = number('tri-distance');
      const personOffset = number('tri-person-x');
      const orderInput = $('tri-order-in');
      const orderCaps = { 1: 1, 2: 12, 3: 8, 4: 6, 5: 5, 6: 5, 7: 4 };
      const orderCap = orderCaps[mirrorCount];
      orderInput.max = String(orderCap);
      orderInput.disabled = mirrorCount === 1;
      if (Number(orderInput.value) > orderCap) orderInput.value = String(orderCap);
      const maxOrder = number('tri-order-in');
      const showVisibleOnly = $('tri-visible-only').checked;
      const mirrors = buildMirrorChain(mirrorCount, angle);
      const person = { x: personOffset, y: distance };

      const candidateMap = new Map();
      let states = [{ point: person, path: [], lastMirror: -1 }];
      let sequenceCount = 0;
      for (let order = 1; order <= maxOrder; order++) {
        const nextStates = [];
        states.forEach(state => {
          mirrors.forEach((mirror, mirrorIndex) => {
            if (mirrorIndex === state.lastMirror) return;
            const point = reflectPointAcrossLine(state.point, mirror.a, mirror.b);
            const path = [...state.path, mirrorIndex];
            nextStates.push({ point, path, lastMirror: mirrorIndex });
            sequenceCount++;
            if (Math.hypot(point.x - person.x, point.y - person.y) < 1e-5) return;
            const key = `${Math.round(point.x * 1000)}:${Math.round(point.y * 1000)}`;
            let candidate = candidateMap.get(key);
            if (!candidate) {
              candidate = { point, order, firstPath: path, pathCount: 0, visibleOrder: null, visiblePath: null, hits: null };
              candidateMap.set(key, candidate);
            } else if (order < candidate.order) {
              candidate.order = order;
              candidate.firstPath = path;
            }
            candidate.pathCount++;
            const hits = validateMirrorPath(person, person, path, mirrors);
            if (hits && (candidate.visibleOrder === null || order < candidate.visibleOrder)) {
              candidate.visibleOrder = order;
              candidate.visiblePath = path;
              candidate.hits = hits;
            }
          });
        });
        states = nextStates;
      }

      const candidates = [...candidateMap.values()];
      const physicallyVisible = candidates.filter(candidate => candidate.visiblePath);
      const selectedImages = showVisibleOnly ? physicallyVisible : candidates;
      const mirrorPoints = mirrors.flatMap(mirror => [mirror.a, mirror.b]);
      const scenePoints = [...mirrorPoints, person, ...selectedImages.map(image => image.point)];
      const sceneMinX = Math.min(...scenePoints.map(point => point.x));
      const sceneMaxX = Math.max(...scenePoints.map(point => point.x));
      const sceneMinY = Math.min(...scenePoints.map(point => point.y));
      const sceneMaxY = Math.max(...scenePoints.map(point => point.y));
      const viewWidth = Math.max(240, sceneMaxX - sceneMinX + 80);
      const viewHeight = Math.max(250, sceneMaxY - sceneMinY + 90);
      const viewCenter = {
        x: (sceneMinX + sceneMaxX) / 2,
        y: (sceneMinY + sceneMaxY) / 2
      };
      const scale = Math.min((w - 52) / viewWidth, (h - 62) / viewHeight);
      const origin = { x: w / 2 - viewCenter.x * scale, y: h / 2 - viewCenter.y * scale };
      const toScreen = point => ({ x: origin.x + point.x * scale, y: origin.y + point.y * scale });
      const screenPerson = toScreen(person);
      const screenMirrors = mirrors.map(mirror => ({
        ...mirror,
        a: toScreen(mirror.a),
        b: toScreen(mirror.b)
      }));
      const inCanvas = point => point.x > 24 && point.x < w - 24 && point.y > 44 && point.y < h - 28;
      const drawableImages = [];
      selectedImages
        .map(image => ({ ...image, screen: toScreen(image.point) }))
        .filter(image => inCanvas(image.screen))
        .sort((a, b) => (a.visibleOrder ?? a.order) - (b.visibleOrder ?? b.order))
        .forEach(image => {
          if (!drawableImages.some(existing => Math.hypot(existing.screen.x - image.screen.x, existing.screen.y - image.screen.y) < 24)) {
            drawableImages.push(image);
          }
        });

      setText('tri-mirror-count-out', `${mirrorCount.toFixed(0)} 面`);
      setText('tri-angle-out', mirrorCount === 1 ? '不適用' : `${angle.toFixed(0)}°`);
      setText('tri-distance-out', `${distance.toFixed(0)} cm`);
      setText('tri-person-x-out', personOffset === 0 ? '中央' : `${personOffset > 0 ? '右' : '左'} ${Math.abs(personOffset).toFixed(0)} cm`);
      setText('tri-order-out', `${maxOrder.toFixed(0)} 次`);
      if (mirrorCount === 1) {
        $('tri-angle').innerHTML = '1 面鏡<small>沒有相鄰鏡面，夾角不適用</small>';
      } else if (mirrorCount === 2) {
        const ratio = 360 / angle;
        const closed = Math.abs(ratio - Math.round(ratio)) < 1e-8;
        $('tri-angle').innerHTML = `2 面鏡｜內夾角 ${angle.toFixed(0)}°<small>${closed
          ? (Math.round(ratio) % 2 === 0
            ? `360° ÷ θ = ${Math.round(ratio)}（偶數）：物體在任何位置都有 ${Math.round(ratio) - 1} 個像`
            : `360° ÷ θ = ${Math.round(ratio)}（奇數）：物在角平分線上 ${Math.round(ratio) - 1} 個，偏離時 ${Math.round(ratio)} 個`)
          : `360° ÷ θ = ${ratio.toFixed(2)}；依反射層數逐步列舉`}</small>`;
      } else {
        $('tri-angle').innerHTML = `${mirrorCount.toFixed(0)} 面鏡｜內夾角 ${angle.toFixed(0)}°<small>三面以上沒有單一像數公式，逐條反射列舉</small>`;
      }
      $('tri-order').innerHTML = `計算至第 ${maxOrder.toFixed(0)} 次反射<small>共檢查 ${sequenceCount.toLocaleString()} 條反射序列</small>`;
      $('tri-count').innerHTML = `此觀察點可見 ${physicallyVisible.length} 個像<small>無限鏡面候選 ${candidates.length} 個｜畫面顯示 ${drawableImages.length} 個</small>`;
      $('tri-status').classList.toggle('warning', !showVisibleOnly);
      $('tri-status').innerHTML = showVisibleOnly
        ? '有限鏡面驗證<small>由人物所在觀察點反推，每次反射都須落在鏡片內</small>'
        : '數學候選模式<small>灰色像可能無法由有限鏡面看到</small>';

      ctx.save();
      ctx.fillStyle = 'rgba(148,163,184,.07)';
      ctx.fillRect(0, 0, w, origin.y);
      ctx.fillStyle = 'rgba(15,118,110,.035)';
      ctx.fillRect(0, origin.y, w, h - origin.y);
      ctx.restore();
      drawSceneLabel(ctx, 26, 20, '鏡後｜虛像分布區');
      drawSceneLabel(ctx, w - 26, h - 48, '人物所在空間', 'right');

      if ($('tri-show-guides').checked) {
        physicallyVisible
          .filter(image => image.visibleOrder === 1)
          .forEach(image => {
            strokeSegment(ctx, screenPerson, toScreen(image.point), css('--red'), 1.4, [5, 7], 0.45);
          });
      }

      drawableImages
        .slice()
        .sort((a, b) => (b.visibleOrder ?? b.order) - (a.visibleOrder ?? a.order))
        .forEach(image => {
          const order = image.visibleOrder ?? image.order;
          const color = $('tri-color-depth').checked
            ? mirrorDepthColor(order)
            : (image.visiblePath ? css('--image') : css('--muted'));
          const path = image.visiblePath || [];
          const pathText = path.length ? path.map(index => `M${index + 1}`).join('→') : '';
          const label = $('tri-show-labels').checked ? `${order}次${pathText ? ` ${pathText}` : ''}` : '';
          drawPersonSymbol(ctx, image.screen, color, label, true, order);
        });

      screenMirrors.forEach(mirror => drawMirrorSegment(ctx, mirror.a, mirror.b, screenPerson));
      drawPersonSymbol(ctx, screenPerson, css('--orange'), '人物');
      ctx.save();
      ctx.fillStyle = css('--muted');
      ctx.font = `700 ${w < 500 ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      screenMirrors.forEach(mirror => {
        const midpoint = { x: (mirror.a.x + mirror.b.x) / 2, y: (mirror.a.y + mirror.b.y) / 2 };
        // 標籤放在鏡子背面（遠離人物的一側），鏡子多時才不會擠在一起
        const gap = Math.hypot(midpoint.x - screenPerson.x, midpoint.y - screenPerson.y) || 1;
        const away = { x: (midpoint.x - screenPerson.x) / gap, y: (midpoint.y - screenPerson.y) / gap };
        const reach = w < 500 ? -13 : 27;   // 手機上鏡後空間小，改放在鏡子內側
        ctx.fillText(`${w < 500 ? 'M' : '鏡'}${mirror.index + 1}`, midpoint.x + away.x * reach, midpoint.y + away.y * reach + 4);
      });
      if ($('tri-color-depth').checked) {
        const legendOrders = Math.min(maxOrder, 6);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `700 ${w < 500 ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        for (let order = 1; order <= legendOrders; order += 1) {
          const x = 24 + (order - 1) * (w < 500 ? 54 : 70);
          ctx.fillStyle = mirrorDepthColor(order);
          ctx.fillRect(x, h - 22, 12, 4);
          ctx.fillText(`${order}次`, x + 16, h - 20);
        }
      }
      const offCanvasCount = selectedImages.length - selectedImages.filter(image => inCanvas(toScreen(image.point))).length;
      if (offCanvasCount > 0) {
        ctx.textAlign = 'right';
        ctx.fillText(`另有 ${offCanvasCount} 個像在畫面外`, w - 26, 32);
      }
      ctx.restore();
    }

    function drawDiagramArrow(ctx, x, axis, height, color, label, dashed = false) {
      const tipY = axis - height;
      const direction = height >= 0 ? -1 : 1;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3;
      if (dashed) {
        ctx.setLineDash([6, 5]);
        ctx.globalAlpha = 0.65;
      }
      ctx.beginPath();
      ctx.moveTo(x, axis);
      ctx.lineTo(x, tipY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(x, tipY);
      ctx.lineTo(x - 7, tipY - direction * 11);
      ctx.lineTo(x + 7, tipY - direction * 11);
      ctx.closePath();
      if (dashed) ctx.stroke();
      else ctx.fill();
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = height >= 0 ? 'bottom' : 'top';
      ctx.fillText(label, x, tipY + (height >= 0 ? -9 : 9));
      ctx.restore();
    }


    function drawCompactLens(ctx, x, y, height, type, label = '') {
      const top = y - height / 2;
      const bottom = y + height / 2;
      const edge = type === 'convex' ? 5 : 16;
      const middle = type === 'convex' ? 18 : 5;
      ctx.save();
      ctx.fillStyle = 'rgba(186,230,253,.55)';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - edge, top);
      ctx.quadraticCurveTo(x - middle, y, x - edge, bottom);
      ctx.lineTo(x + edge, bottom);
      ctx.quadraticCurveTo(x + middle, y, x + edge, top);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (label) {
        ctx.fillStyle = '#334155';
        ctx.font = '700 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, x, bottom + 16);
      }
      ctx.restore();
    }


    function drawMicroscopeOptics() {
      const { ctx, w, h } = resizeCanvas($('microscope-canvas'));
      const do1 = number('micro-do');
      const f1 = number('micro-fo');
      const length = number('micro-length');
      const f2 = number('micro-fe');
      const di1 = opticalImageDistance(f1, do1);
      const firstFinite = Number.isFinite(di1) && Math.abs(di1) < 300;
      const m1 = firstFinite ? -di1 / do1 : NaN;
      const do2 = firstFinite ? length - di1 : NaN;
      const secondValid = firstFinite && di1 > 0 && do2 > 0;
      const di2 = secondValid ? opticalImageDistance(f2, do2) : NaN;
      const finalFinite = secondValid && Number.isFinite(di2) && Math.abs(di2) < 1000;
      const m2 = finalFinite ? -di2 / do2 : NaN;
      const totalM = m1 * m2;
      const virtual = finalFinite && di2 < 0;
      const compact = w < 620;
      const axis = h * .37;
      const objectiveX = w * (compact ? .27 : .28);
      const eyepieceX = objectiveX + w * (.33 + .13 * (length - 12) / 18);
      const scale = (eyepieceX - objectiveX) / length;
      const objectFraction = (do1 - 1.2) / 4.8;
      const objectX = objectiveX - w * (.06 + .17 * objectFraction);
      const image1X = objectiveX + di1 * scale;
      const objectHeight = firstFinite ? Math.min(compact ? 30 : 47, 68 / Math.max(1, Math.abs(m1))) : 30;
      const image1Height = m1 * objectHeight;
      const objectTip = { x: objectX, y: axis - objectHeight };
      const image1Tip = { x: image1X, y: axis - image1Height };
      const diagramBottom = h * .67;
      const font = '"Times New Roman", "Tinos", "DFKai-SB", serif';

      setText('micro-do-out', `${do1.toFixed(1)} cm`);
      setText('micro-fo-out', `${f1.toFixed(1)} cm`);
      setText('micro-length-out', `${length.toFixed(1)} cm`);
      setText('micro-fe-out', `${f2.toFixed(1)} cm`);
      $('micro-intermediate').innerHTML = firstFinite
        ? `中間像距 = ${di1.toFixed(1)} cm<small>${di1 > 0 ? '物鏡形成倒立實像' : '物鏡形成正立虛像'}</small>`
        : '中間像在無限遠<small>標本位於物鏡焦點</small>';
      $('micro-eye-object').innerHTML = secondValid
        ? `目鏡物距 = ${do2.toFixed(1)} cm<small>中間像在目鏡${do2 < f2 ? '焦內' : do2 > f2 ? '焦外' : '焦點'}</small>`
        : '中間實像不在兩鏡間<small>目前只顯示物鏡階段的光路</small>';
      $('micro-final').innerHTML = finalFinite
        ? `最終${virtual ? '虛' : '實'}像距 = ${di2.toFixed(1)} cm<small>${virtual ? '目鏡左側；反向延長線交會' : '目鏡右側；實際光線交會'}</small>`
        : secondValid ? '最終像在無限遠<small>中間像位於目鏡焦點附近</small>' : '未顯示目鏡成像<small>本圖聚焦常規的兩鏡間中間實像</small>';
      // Textbook figure: objective lateral magnification × eyepiece angular magnification (25 cm near point).
      const angularM = firstFinite ? Math.abs(m1) * 25 / f2 : NaN;
      $('micro-mag').innerHTML = finalFinite
        ? `總放大率 ≈ ${angularM.toFixed(0)}×<small>${math('|m_o|\\times 25/f_e')}；最終像相對標本${totalM < 0 ? '倒立' : '正立'}，${virtual ? '虛像' : '實像'}</small>`
        : '總放大率未定<small>改變參數以形成有限距離的像</small>';
      $('micro-intermediate').classList.toggle('warning', !firstFinite || di1 <= 0);
      $('micro-eye-object').classList.toggle('warning', !secondValid);
      $('micro-final').classList.toggle('warning', !finalFinite || !virtual);
      $('micro-mag').classList.toggle('warning', !finalFinite);

      ctx.fillStyle = '#f8fafb'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#eef4f5'; ctx.fillRect(0, diagramBottom, w, h - diagramBottom);
      ctx.strokeStyle = '#cbd5dc'; ctx.lineWidth = 1; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(16, axis); ctx.lineTo(w - 16, axis); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#475569'; ctx.font = `700 ${compact ? 12 : 14}px ${font}`;
      ctx.textAlign = 'left'; ctx.fillText(compact ? '標本移動 · 兩次成像' : '光沿主軸向右傳播 · 標本距離展開顯示', 18, 26);

      ctx.save();
      ctx.beginPath(); ctx.rect(0, 32, w, diagramBottom - 32); ctx.clip();
      if ($('micro-show-objective').checked) {
        for (const lensY of [axis - 25, axis + 1, axis + 26]) {
          const atLens = { x: objectiveX, y: lensY };
          const slopeOut = firstFinite
            ? (image1Tip.y - lensY) / (image1X - objectiveX)
            : objectHeight / (f1 * scale);
          const endX = secondValid ? image1X : eyepieceX - 7;
          strokeSegment(ctx, objectTip, atLens, css('--blue'), 1.8);
          strokeSegment(ctx, atLens, { x: endX, y: lensY + slopeOut * (endX - objectiveX) }, css('--green'), 2);
        }
      }
      if (secondValid && $('micro-show-eyepiece').checked) {
        for (const lensY of [axis - 28, axis + 2, axis + 29]) {
          const atLens = { x: eyepieceX, y: lensY };
          const slopeIn = (lensY - image1Tip.y) / (eyepieceX - image1X);
          const slopeOut = slopeIn - (lensY - axis) / (f2 * scale);
          strokeSegment(ctx, image1Tip, atLens, css('--green'), 1.8);
          strokeSegment(ctx, atLens, { x: w - 14, y: lensY + slopeOut * (w - 14 - eyepieceX) }, css('--image'), 2.2);
          if (virtual && $('micro-show-extensions').checked) {
            const leftX = Math.max(eyepieceX - w * .14, eyepieceX + di2 * scale);
            strokeSegment(ctx, atLens, { x: leftX, y: lensY + slopeOut * (leftX - eyepieceX) }, css('--red'), 1.3, [5, 5], .55);
          }
        }
      }
      ctx.restore();

      drawCompactLens(ctx, objectiveX, axis, compact ? 90 : 145, 'convex');
      drawCompactLens(ctx, eyepieceX, axis, compact ? 90 : 145, 'convex');
      ctx.fillStyle = '#334155'; ctx.font = `700 ${compact ? 11 : 14}px ${font}`; ctx.textAlign = 'center';
      ctx.fillText('物鏡', objectiveX, axis + (compact ? 64 : 92));
      ctx.fillText('目鏡', eyepieceX, axis + (compact ? 64 : 92));
      const drawArrowImage = (x, signedHeight, color) => {
        if (x < 8 || x > w - 8 || !Number.isFinite(signedHeight)) return;
        const tipY = axis - signedHeight;
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x, axis); ctx.lineTo(x, tipY); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, tipY); ctx.lineTo(x - 6, tipY + Math.sign(signedHeight) * 11);
        ctx.lineTo(x + 6, tipY + Math.sign(signedHeight) * 11); ctx.closePath(); ctx.fill();
      };
      drawArrowImage(objectX, objectHeight, css('--orange'));
      if (secondValid) drawArrowImage(image1X, image1Height, css('--green'));
      if (finalFinite) {
        const finalX = eyepieceX + di2 * scale;
        if (finalX > eyepieceX + 12 && finalX < w - 12) drawArrowImage(finalX, totalM * objectHeight, css('--image'));
        else if (virtual) {
          // The final virtual image lies on the eyepiece's object side, usually far away and large:
          // draw it dashed where it fits, otherwise point to it.
          const signedHeight = totalM * objectHeight;
          const room = axis - 40;
          if (finalX > 14) {
            const shown = Math.max(-room, Math.min(room, signedHeight));
            ctx.save(); ctx.setLineDash([7, 5]);
            ctx.strokeStyle = css('--image'); ctx.lineWidth = 2.6;
            ctx.beginPath(); ctx.moveTo(finalX, axis); ctx.lineTo(finalX, axis - shown); ctx.stroke(); ctx.restore();
            if (Math.abs(shown) === Math.abs(signedHeight)) drawArrowImage(finalX, signedHeight, css('--image'));
            ctx.fillStyle = css('--image'); ctx.font = `700 ${compact ? 11 : 13}px ${font}`; ctx.textAlign = 'center';
            ctx.fillText(Math.abs(shown) < Math.abs(signedHeight) ? '最終虛像（高度超出畫面）' : '最終虛像', finalX, axis + (compact ? 45 : 54));
          } else {
            drawSceneLabel(ctx, 16, axis - 70, `← 最終虛像在目鏡左方 ${Math.abs(di2).toFixed(0)} cm、${totalM < 0 ? '倒立' : '正立'}放大`);
          }
        }
      }
      ctx.font = `${compact ? 10 : 12}px ${font}`; ctx.textAlign = 'center'; ctx.fillStyle = '#4b5563';
      ctx.fillText('標本', Math.max(22, objectX), axis + (compact ? 31 : 39));
      if (secondValid) ctx.fillText('中間像', image1X, axis + (compact ? 45 : 52) + (finalFinite && di2 < 0 && Math.abs(eyepieceX + di2 * scale - image1X) < 110 ? 18 : 0));

      const previewTop = diagramBottom + 13;
      const column = w / 3;
      const stages = [
        { title: '標本', detail: '正立 · 物體', color: css('--orange'), sign: 1, magnification: 1, ready: true },
        { title: '物鏡形成', detail: firstFinite ? `${m1 < 0 ? '倒立' : '正立'} · ${di1 > 0 ? '實像' : '虛像'}` : '像在無限遠', color: css('--green'), sign: m1, magnification: m1, ready: firstFinite },
        { title: '目鏡形成', detail: finalFinite ? `${totalM < 0 ? '倒立' : '正立'} · ${virtual ? '虛像' : '實像'}` : '未形成有限像', color: css('--image'), sign: totalM, magnification: totalM, ready: finalFinite }
      ];
      stages.forEach((stage, index) => {
        const left = index * column;
        if (index) {
          ctx.strokeStyle = '#d0dbe0'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(left, previewTop); ctx.lineTo(left, h - 12); ctx.stroke();
        }
        ctx.textAlign = 'center'; ctx.fillStyle = '#334155'; ctx.font = `700 ${compact ? 12 : 15}px ${font}`;
        ctx.fillText(stage.title, left + column / 2, previewTop + 15);
        const iconY = previewTop + 22;
        if (stage.ready) {
          ctx.save(); ctx.translate(left + column / 2, iconY + (compact ? 32 : 42));
          if (stage.sign < 0) ctx.rotate(Math.PI);
          const iconSize = Math.max(28, Math.min(compact ? 70 : 88, 34 + 9 * Math.log2(Math.abs(stage.magnification) + 1)));
          ctx.fillStyle = stage.color; ctx.font = `700 ${iconSize}px Arial, sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('F', 0, 0); ctx.restore();
        } else {
          ctx.fillStyle = '#94a3b8'; ctx.font = `700 28px ${font}`; ctx.fillText('—', left + column / 2, iconY + 48);
        }
        ctx.fillStyle = '#475569'; ctx.font = `${compact ? 11 : 13}px ${font}`;
        ctx.fillText(stage.detail, left + column / 2, h - 14);
      });
    }

    const cameraPersonImage = new Image();
    let cameraPersonRequested = false;
    cameraPersonImage.onload = () => drawActive();

    function drawCameraPerson(ctx, x, top, height, inverted = false) {
      if (!cameraPersonRequested) {
        cameraPersonRequested = true; // 1.4 MB 的圖片，用到才下載
        cameraPersonImage.src = 'assets/camera-student.png';
      }
      if (cameraPersonImage.complete && cameraPersonImage.naturalWidth) {
        const width = height * cameraPersonImage.naturalWidth / cameraPersonImage.naturalHeight;
        ctx.save();
        if (inverted) {
          ctx.translate(x, top + height);
          ctx.rotate(Math.PI);
          ctx.drawImage(cameraPersonImage, -width / 2, 0, width, height);
        } else ctx.drawImage(cameraPersonImage, x - width / 2, top, width, height);
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.translate(x, inverted ? top + height : top);
      if (inverted) ctx.rotate(Math.PI);
      ctx.scale(height / 120, height / 120);
      ctx.fillStyle = 'rgba(27,51,58,.18)';
      ctx.beginPath(); ctx.ellipse(0, 119, 22, 3, 0, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#26394a';
      ctx.beginPath(); ctx.moveTo(-12, 69); ctx.lineTo(11, 69); ctx.lineTo(13, 109);
      ctx.lineTo(3, 109); ctx.lineTo(0, 82); ctx.lineTo(-4, 109); ctx.lineTo(-15, 109); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#172d3a';
      ctx.beginPath(); ctx.roundRect(-19, 107, 17, 7, 3); ctx.roundRect(2, 107, 18, 7, 3); ctx.fill();
      ctx.fillStyle = '#2d7592';
      ctx.beginPath(); ctx.moveTo(-14, 35); ctx.quadraticCurveTo(0, 26, 14, 35);
      ctx.lineTo(12, 70); ctx.quadraticCurveTo(0, 77, -12, 70); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1e536a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 32); ctx.lineTo(0, 70); ctx.stroke();
      ctx.strokeStyle = '#2d7592'; ctx.lineWidth = 11; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, 38); ctx.lineTo(-19, 64);
      ctx.moveTo(13, 38); ctx.lineTo(18, 64); ctx.stroke();
      ctx.fillStyle = '#c98d68';
      ctx.beginPath(); ctx.arc(-19, 66, 5, 0, 2 * Math.PI); ctx.arc(18, 66, 5, 0, 2 * Math.PI); ctx.fill();
      ctx.beginPath(); ctx.roundRect(-4, 27, 8, 9, 3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 17, 11, 14, 0, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#24333a';
      ctx.beginPath(); ctx.arc(0, 13, 11, Math.PI, 2 * Math.PI); ctx.lineTo(10, 16);
      ctx.quadraticCurveTo(4, 10, -10, 17); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#24333a';
      ctx.beginPath(); ctx.arc(4, 19, 1.3, 0, 2 * Math.PI); ctx.fill();
      ctx.restore();
    }

    function drawCamera() {
      const { ctx, w, h } = resizeCanvas($('camera-canvas'));
      const compact = w < 620;
      const objectMeters = number('camera-object');
      const sensorDistance = number('camera-focus');
      const aperture = number('camera-aperture');
      const focal = 50;
      const objectMm = objectMeters * 1000;
      const imageMm = focal * objectMm / (objectMm - focal);
      const circleMm = aperture * Math.abs(1 - sensorDistance / imageMm);
      const relativeLight = (aperture / 20) ** 2;
      const previewLight = .12 + .88 * (aperture / 28) ** 2;
      const focused = circleMm < .12;
      setText('camera-object-out', `${objectMeters.toFixed(2)} m`);
      setText('camera-focus-out', `${sensorDistance.toFixed(1)} mm`);
      setText('camera-aperture-out', `${aperture} mm`);
      $('camera-image-distance').innerHTML = `理論像距 ${imageMm.toFixed(2)} mm<small>${math('\\frac{1}{f}=\\frac{1}{d_o}+\\frac{1}{d_i}')}；${math('f=50\\,\\mathrm{mm}')}</small>`;
      $('camera-lens-position').innerHTML = `鏡頭距感光元件 ${sensorDistance.toFixed(1)} mm<small>感光元件固定，鏡頭沿光軸移動</small>`;
      $('camera-blur').innerHTML = `散焦圈 ${circleMm.toFixed(2)} mm<small>相對進光 ${relativeLight.toFixed(2)}× · f/${(focal / aperture).toFixed(1)}</small>`;
      $('camera-status').innerHTML = focused
        ? cameraTracking
          ? `追蹤對焦中<small>人物${Math.sin(cameraTrackPhase) >= 0 ? '靠近；鏡頭遠離感光元件' : '遠離；鏡頭靠近感光元件'}</small>`
          : '已對焦<small>光束在感光元件附近會聚</small>'
        : sensorDistance < imageMm
          ? '焦點在感光元件後<small>鏡頭需往物體方向移動</small>'
          : '焦點在感光元件前<small>鏡頭需往感光元件方向移動</small>';
      ctx.fillStyle = '#f4f7f8'; ctx.fillRect(0, 0, w, h);
      const axis = h * .47;
      const sensorX = w * (compact ? .84 : .83);
      const lensX = sensorX - w * (.22 + (sensorDistance - 50) / 9 * .11);
      const personX = w * (.10 + .16 * (1 - objectMeters / 5));
      const personHeight = Math.min(h * .34, h * (.20 + .15 / Math.sqrt(objectMeters)));
      const head = { x: personX, y: axis - personHeight };
      const aperturePx = Math.max(10, aperture / 28 * h * .125);
      const imageHeight = Math.min(h * .20, Math.max(h * .10, personHeight * imageMm / objectMm * 16));
      const imageX = lensX + (sensorX - lensX) * imageMm / sensorDistance;
      const imageTip = { x: imageX, y: axis + imageHeight };
      ctx.strokeStyle = '#b3c3c9'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(w * .04, axis); ctx.lineTo(w * .96, axis); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#d8e2e4'; ctx.fillRect(w * .03, axis + 5, lensX - w * .03, 3);
      const bodyTop = h * .16, bodyBottom = h * .71;
      const chamber = ctx.createLinearGradient(0, bodyTop, 0, bodyBottom);
      chamber.addColorStop(0, '#243844'); chamber.addColorStop(.15, '#405560');
      chamber.addColorStop(.50, '#c7d5d8'); chamber.addColorStop(.85, '#405560'); chamber.addColorStop(1, '#263b49');
      ctx.fillStyle = chamber; ctx.fillRect(lensX - 12, bodyTop, sensorX - lensX + 40, bodyBottom - bodyTop);
      ctx.fillStyle = '#eaf1f0'; ctx.fillRect(lensX + 12, bodyTop + 20, sensorX - lensX - 13, bodyBottom - bodyTop - 40);
      ctx.strokeStyle = '#6e858f'; ctx.lineWidth = 2;
      ctx.strokeRect(lensX + 12, bodyTop + 20, sensorX - lensX - 13, bodyBottom - bodyTop - 40);
      ctx.fillStyle = '#1d3543';
      ctx.beginPath(); ctx.roundRect(lensX - 40, axis - h * .145, 37, h * .29, 5); ctx.fill();
      ctx.fillStyle = '#667e89';
      ctx.fillRect(lensX - 40, axis - h * .135, 4, h * .27);
      ctx.fillRect(lensX - 28, axis - h * .135, 3, h * .27);
      for (const offset of [-37, -32, -24, -19, -13]) {
        ctx.fillStyle = offset % 2 ? '#9bb0b9' : '#49616e';
        ctx.fillRect(lensX + offset, axis - h * .145, 1.5, h * .29);
      }
      ctx.fillStyle = '#bfcbd0';
      ctx.beginPath(); ctx.roundRect(lensX + 30, bodyTop - 34, 19, 6, 2); ctx.fill();
      ctx.fillStyle = '#bdcbd0'; ctx.fillRect(sensorX + 7, bodyTop - 18, 18, bodyBottom - bodyTop + 36);
      ctx.fillStyle = '#233f56'; ctx.fillRect(sensorX - 2, bodyTop + 11, 8, bodyBottom - bodyTop - 22);
      ctx.save();
      ctx.strokeStyle = 'rgba(121,220,224,.48)'; ctx.lineWidth = 1;
      for (let y = bodyTop + 23; y < bodyBottom - 16; y += 8) {
        ctx.beginPath(); ctx.moveTo(sensorX + 1, y); ctx.lineTo(sensorX + 5, y); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#284f70'; ctx.lineWidth = 7; ctx.beginPath();
      ctx.moveTo(sensorX, bodyTop + 17); ctx.lineTo(sensorX, bodyBottom - 17); ctx.stroke();
      const lensGrad = ctx.createLinearGradient(lensX - 10, 0, lensX + 10, 0);
      lensGrad.addColorStop(0, '#597f92'); lensGrad.addColorStop(.5, '#d6f1ed'); lensGrad.addColorStop(1, '#517b91');
      ctx.fillStyle = lensGrad; ctx.strokeStyle = '#355268'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(lensX, axis, compact ? 9 : 12, h * .20, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d3445';
      ctx.fillRect(lensX - 17, bodyTop + 1, 34, Math.max(0, axis - aperturePx - bodyTop - 1));
      ctx.fillRect(lensX - 17, axis + aperturePx, 34, Math.max(0, bodyBottom - axis - aperturePx - 1));
      if (Math.abs(imageX - sensorX) > 8 && imageX > lensX + 10 && imageX < sensorX + 25) {
        ctx.save(); ctx.strokeStyle = 'rgba(15,118,110,.72)'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.moveTo(imageX, bodyTop + 24); ctx.lineTo(imageX, bodyBottom - 24); ctx.stroke(); ctx.restore();
      }
      const hits = [];
      const rayCount = aperture < 10 ? 3 : aperture < 21 ? 5 : 7;
      for (const [source, target, color] of [[head, imageTip, '#2679ad'], [{ x: personX, y: axis }, { x: imageX, y: axis }, '#b87934']]) {
        Array.from({ length: rayCount }, (_, index) => -1 + 2 * index / (rayCount - 1)).forEach((fraction, index) => {
          const atLens = { x: lensX, y: axis + fraction * aperturePx };
          const t = (sensorX - lensX) / (imageX - lensX);
          const hit = { x: sensorX, y: atLens.y + (target.y - atLens.y) * t };
          if (source === head) hits.push(hit);
          ctx.strokeStyle = color; ctx.globalAlpha = index === Math.floor(rayCount / 2) ? .9 : .28;
          ctx.lineWidth = index === Math.floor(rayCount / 2) ? 2.5 : 1.3;
          ctx.beginPath(); ctx.moveTo(source.x, source.y); ctx.lineTo(atLens.x, atLens.y); ctx.lineTo(hit.x, hit.y); ctx.stroke();
          ctx.globalAlpha = 1;
          const travel = positiveModulo(time * .65 + index * .17, 1);
          const path = travel < .5 ? [source, atLens, travel * 2] : [atLens, hit, travel * 2 - 1];
          instrumentParticle(ctx, path[0].x + (path[1].x - path[0].x) * path[2], path[0].y + (path[1].y - path[0].y) * path[2], color, compact ? 2.5 : 3);
        });
      }
      if (imageX > lensX + 5 && imageX < sensorX + 25) {
        ctx.fillStyle = '#0f766e'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(imageX, imageTip.y, 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
      {
        const hitRange = Math.max(...hits.map(point => point.y)) - Math.min(...hits.map(point => point.y));
        ctx.strokeStyle = focused ? '#10817d' : '#b64a43'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sensorX + 12, hits[0].y); ctx.lineTo(sensorX + 12, hits.at(-1).y); ctx.stroke();
        ctx.fillStyle = focused ? '#0e807b' : '#b64a43';
        ctx.beginPath(); ctx.arc(sensorX, hits[Math.floor(rayCount / 2)].y, Math.max(3, hitRange / 2), 0, 2 * Math.PI); ctx.globalAlpha = .25; ctx.fill(); ctx.globalAlpha = 1;
        const sensorFigureHeight = 1.25 * Math.max(32, Math.abs(hits[Math.floor(rayCount / 2)].y - axis));
        ctx.save();
        ctx.beginPath(); ctx.rect(sensorX - 72, bodyTop + 14, 76, bodyBottom - bodyTop - 28); ctx.clip();
        ctx.globalAlpha = (focused ? .9 : .58) * (.55 + .45 * previewLight);
        ctx.filter = `blur(${Math.min(7, circleMm * 8).toFixed(1)}px)`;
        drawCameraPerson(ctx, sensorX - 29, axis, sensorFigureHeight, true);
        ctx.restore();
      }
      drawCameraPerson(ctx, personX, head.y, personHeight + 16);
      for (const [fraction, minimum, mark] of [[.22, 45, 'F'], [.44, 70, '2F']]) {
        const x = lensX - Math.min(lensX - personX - 12, Math.max(minimum, (lensX - personX) * fraction));
        if (x > personX + 7) {
          ctx.strokeStyle = '#a9bcc3'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, axis - 7); ctx.lineTo(x, axis + 7); ctx.stroke();
          ctx.fillStyle = '#78909a'; ctx.font = '12px sans-serif'; ctx.fillText(mark, x - 6, axis + 22);
        }
      }
      drawSceneLabel(ctx, compact ? 8 : 18, 14, '鏡頭 → 感光元件');
      if (!compact) {
        drawSceneLabel(ctx, personX - 24, axis + 29, '人物');
        drawSceneLabel(ctx, sensorX + 26, axis - 36, '感光元件');
      }
      if (!compact) {
        const graph = { x: w * .08, y: h * .76, w: w * .47, h: h * .21 };
        const gx = graph.x + 40, gy = graph.y + 24;
        const gw = graph.w - 58, gh = graph.h - 50;
        ctx.save();
        ctx.strokeStyle = '#b6c6cb'; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + gh);
        ctx.lineTo(gx + gw, gy + gh); ctx.stroke();
        ctx.fillStyle = '#415b67'; ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'left'; ctx.fillText('像距（mm）', graph.x, graph.y + 12);
        ctx.textAlign = 'right'; ctx.fillText('物距（m）', gx + gw, graph.y + 12);
        for (const [distance, label] of [[.35, '0.35'], [2, '2'], [5, '5']]) {
          const x = gx + (distance - .35) / 4.65 * gw;
          ctx.strokeStyle = '#d2dee1'; ctx.beginPath(); ctx.moveTo(x, gy + gh); ctx.lineTo(x, gy + gh + 4); ctx.stroke();
          ctx.textAlign = 'center'; ctx.fillText(label, x, gy + gh + 16);
        }
        for (const value of [51, 55, 59]) {
          const y = gy + gh - (value - 50) / 9 * gh;
          ctx.strokeStyle = '#e2ebed'; ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + gw, y); ctx.stroke();
          ctx.textAlign = 'right'; ctx.fillText(String(value), gx - 6, y + 4);
        }
        ctx.strokeStyle = '#167b76'; ctx.lineWidth = 2.5; ctx.beginPath();
        for (let step = 0; step <= 240; step += 1) {
          const distance = .35 + 4.65 * step / 240;
          const imageDistance = 50 * distance * 1000 / (distance * 1000 - 50);
          const x = gx + gw * step / 240;
          const y = gy + gh - (imageDistance - 50) / 9 * gh;
          if (step) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
        const markerX = gx + (objectMeters - .35) / 4.65 * gw;
        const markerY = gy + gh - (imageMm - 50) / 9 * gh;
        ctx.fillStyle = '#c55d3b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(markerX, markerY, 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      const preview = compact
        ? { x: w * .09, y: h * .76, w: w * .82, h: h * .21 }
        : { x: w * .63, y: h * .76, w: w * .29, h: h * .21 };
      const previewGradient = ctx.createLinearGradient(0, preview.y, 0, preview.y + preview.h);
      previewGradient.addColorStop(0, '#172a36'); previewGradient.addColorStop(1, '#2c4958');
      ctx.fillStyle = previewGradient; ctx.beginPath(); ctx.roundRect(preview.x, preview.y, preview.w, preview.h, 5); ctx.fill();
      ctx.strokeStyle = '#a3b5ba'; ctx.lineWidth = 2; ctx.strokeRect(preview.x + 2, preview.y + 2, preview.w - 4, preview.h - 4);
      ctx.save(); ctx.strokeStyle = 'rgba(209,232,233,.16)'; ctx.lineWidth = 1;
      for (const part of [1, 2]) {
        ctx.beginPath(); ctx.moveTo(preview.x + preview.w * part / 3, preview.y + 3);
        ctx.lineTo(preview.x + preview.w * part / 3, preview.y + preview.h - 3); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(preview.x + 3, preview.y + preview.h * part / 3);
        ctx.lineTo(preview.x + preview.w - 3, preview.y + preview.h * part / 3); ctx.stroke();
      }
      ctx.restore();
      const previewX = preview.x + preview.w * .5;
      const baselineImageMm = focal * 2000 / (2000 - focal);
      const relativeMagnification = (imageMm / objectMm) / (baselineImageMm / 2000);
      const previewHeight = (preview.h - 14) * .7 * relativeMagnification;
      ctx.save(); ctx.beginPath(); ctx.rect(preview.x + 5, preview.y + 5, preview.w - 10, preview.h - 10); ctx.clip();
      ctx.filter = `blur(${Math.min(14, circleMm * (compact ? 9 : 12)).toFixed(1)}px)`;
      drawCameraPerson(ctx, previewX, preview.y + preview.h / 2 - previewHeight / 2, previewHeight, true);
      ctx.restore();
      ctx.fillStyle = `rgba(3,12,18,${(1 - previewLight) * .84})`;
      ctx.fillRect(preview.x + 4, preview.y + 4, preview.w - 8, preview.h - 8);
      ctx.fillStyle = '#e7f4f4'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(previewHeight > preview.h - 12 ? '感光元件預覽（倒立；近距離裁切）' : '感光元件放大預覽（倒立）', preview.x + 12, preview.y + 19);
      ctx.fillText(`進光 ${relativeLight.toFixed(2)}×`, preview.x + 12, preview.y + preview.h - 11);
    }

    function drawEyeLeader(ctx, anchor, labelPoint, label, align = 'left') {
      const elbowX = align === 'right' ? labelPoint.x + 10 : labelPoint.x - 10;
      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(elbowX, labelPoint.y);
      ctx.lineTo(labelPoint.x, labelPoint.y);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = align;
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, labelPoint.x, labelPoint.y - 3);
      ctx.restore();
    }

    function drawEye() {
      const canvas = $('eye-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const objectDistance = number('eye-object-distance');
      const accommodation = number('eye-accommodation');
      const condition = $('eye-condition').value;
      const correction = $('eye-correction').value;
      const compact = w < 680;
      const axis = h * .54;
      const normalRetinaDistance = 1.72;
      const retinaDistance = condition === 'myopia' ? 1.88 : (condition === 'hyperopia' ? 1.56 : normalRetinaDistance);
      // Relaxed normal eye focuses infinity on the retina (f = 1.72 cm, about 58 D);
      // full accommodation adds 10 D (0.10 cm⁻¹), a near point of 10 cm.
      const focal = 1 / (1 / normalRetinaDistance + accommodation / 100 * .10);
      const spectaclePower = correction === 'concave' ? -.05 : correction === 'convex' ? .06 : 0;
      const spectacleToEye = 1.2;
      const vergenceAtGlasses = -1 / (objectDistance - spectacleToEye) + spectaclePower;
      const vergenceAtEye = vergenceAtGlasses / (1 - spectacleToEye * vergenceAtGlasses);
      const imageDistance = 1 / (1 / focal + vergenceAtEye);
      const focusError = imageDistance - retinaDistance;
      const stateName = condition === 'myopia' ? '近視眼' : (condition === 'hyperopia' ? '遠視眼' : '正視眼');
      const conditionText = condition === 'myopia' ? '眼軸偏長，未矯正時焦點常落在視網膜前' : (condition === 'hyperopia' ? '眼軸偏短，未調節時焦點常落在視網膜後' : '眼軸長度正常');

      setText('eye-object-distance-out', `${objectDistance.toFixed(0)} cm`);
      setText('eye-accommodation-out', `${accommodation.toFixed(0)}%`);
      $('eye-object-badge').innerHTML = `物距 = ${objectDistance.toFixed(0)} cm<small>${objectDistance > 100 ? '遠物入射光近似平行' : '近物入射光較發散'}</small>`;
      $('eye-power-badge').innerHTML = `眼球等效焦距 = ${focal.toFixed(2)} cm<small>${correction === 'none' ? '未使用矯正鏡片' : `${correction === 'concave' ? '凹' : '凸'}透鏡：${spectaclePower > 0 ? '+' : ''}${(spectaclePower * 100).toFixed(0)} D`}</small>`;
      $('eye-focus-badge').classList.toggle('warning', Math.abs(focusError) > .055);
      $('eye-focus-badge').innerHTML = Math.abs(focusError) <= .055
        ? '焦點落在視網膜<small>形成清楚倒立實像</small>'
        : `焦點落在視網膜${focusError < 0 ? '前' : '後'}<small>相差 ${Math.abs(focusError).toFixed(2)} cm，影像模糊</small>`;
      $('eye-state-badge').innerHTML = `${stateName}${correction === 'none' ? '' : `＋${correction === 'concave' ? '凹' : '凸'}透鏡`}<small>${conditionText}</small>`;

      const eyeCenter = { x: w * (compact ? .64 : .69), y: axis };
      const eyeRx = Math.min(w * (compact ? .31 : .27), 265);
      const eyeRy = Math.min(h * .31, 166);
      const frontX = eyeCenter.x - eyeRx * 1.04;
      const baseBackX = eyeCenter.x + eyeRx;
      const backX = baseBackX + (condition === 'myopia' ? 14 : (condition === 'hyperopia' ? -14 : 0));
      const corneaX = frontX + 12;
      const irisX = frontX + eyeRx * .28;
      const lensX = frontX + eyeRx * .43;
      const retinaX = backX - 19;
      const focusX = lensX + (imageDistance / retinaDistance) * (retinaX - lensX);
      const distanceFraction = Math.log(objectDistance / 15) / Math.log(200 / 15);
      const objectX = Math.max(22, frontX - (compact ? 52 : 85) - distanceFraction * (compact ? 48 : 265));
      const objectHeight = Math.min(90, h * .21) * (1 - .5 * distanceFraction);
      const objectTip = { x: objectX, y: axis - objectHeight };
      const focus = { x: focusX, y: axis + objectHeight * .23 };

      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dbe3ec';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(18, axis);
      ctx.lineTo(w - 18, axis);
      ctx.stroke();
      ctx.restore();

      const eyeOutline = new Path2D();
      eyeOutline.moveTo(frontX, axis);
      eyeOutline.bezierCurveTo(frontX + 8, axis - eyeRy * .62, eyeCenter.x - eyeRx * .55, axis - eyeRy, eyeCenter.x, axis - eyeRy);
      eyeOutline.bezierCurveTo(eyeCenter.x + eyeRx * .76, axis - eyeRy, backX, axis - eyeRy * .58, backX, axis);
      eyeOutline.bezierCurveTo(backX, axis + eyeRy * .58, eyeCenter.x + eyeRx * .76, axis + eyeRy, eyeCenter.x, axis + eyeRy);
      eyeOutline.bezierCurveTo(eyeCenter.x - eyeRx * .55, axis + eyeRy, frontX + 8, axis + eyeRy * .62, frontX, axis);
      eyeOutline.closePath();
      ctx.save();
      const vitreous = ctx.createRadialGradient(eyeCenter.x - eyeRx * .25, axis - eyeRy * .22, 15, eyeCenter.x, axis, eyeRx * 1.05);
      vitreous.addColorStop(0, '#f7fcff');
      vitreous.addColorStop(.62, '#e5f5f7');
      vitreous.addColorStop(1, '#c7e4e8');
      ctx.fillStyle = vitreous;
      ctx.fill(eyeOutline);
      ctx.strokeStyle = '#5b6673';
      ctx.lineWidth = 5;
      ctx.stroke(eyeOutline);
      ctx.restore();

      // Choroid and retina follow the inner rear wall instead of floating outside the eye.
      ctx.save();
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.ellipse(eyeCenter.x, axis, Math.max(20, backX - eyeCenter.x - 9), eyeRy - 10, 0, -1.12, 1.12);
      ctx.stroke();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(eyeCenter.x, axis, Math.max(20, backX - eyeCenter.x - 15), eyeRy - 17, 0, -1.10, 1.10);
      ctx.stroke();
      ctx.restore();

      // Cornea and aqueous chamber.
      ctx.save();
      ctx.fillStyle = 'rgba(125,211,252,.24)';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(frontX, axis);
      ctx.bezierCurveTo(frontX + 7, axis - eyeRy * .54, irisX - 8, axis - eyeRy * .55, irisX, axis - eyeRy * .42);
      ctx.lineTo(irisX, axis + eyeRy * .42);
      ctx.bezierCurveTo(irisX - 8, axis + eyeRy * .55, frontX + 7, axis + eyeRy * .54, frontX, axis);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Iris leaves a real pupil opening; the lens sits behind it and is tied to the ciliary body.
      const pupilHalf = 16;
      ctx.save();
      const irisGradient = ctx.createLinearGradient(irisX, axis - eyeRy * .5, irisX, axis + eyeRy * .5);
      irisGradient.addColorStop(0, '#115e59');
      irisGradient.addColorStop(.5, '#0f766e');
      irisGradient.addColorStop(1, '#115e59');
      ctx.strokeStyle = irisGradient;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(irisX, axis - eyeRy * .48);
      ctx.lineTo(irisX, axis - pupilHalf);
      ctx.moveTo(irisX, axis + pupilHalf);
      ctx.lineTo(irisX, axis + eyeRy * .48);
      ctx.stroke();
      ctx.restore();

      const lensHalfH = eyeRy * (.34 + accommodation * .0009);
      const lensHalfW = eyeRx * (.095 + accommodation * .00028);
      ctx.save();
      const lensGradient = ctx.createLinearGradient(lensX - lensHalfW, axis, lensX + lensHalfW, axis);
      lensGradient.addColorStop(0, 'rgba(186,230,253,.62)');
      lensGradient.addColorStop(.5, 'rgba(255,255,255,.88)');
      lensGradient.addColorStop(1, 'rgba(147,197,253,.58)');
      ctx.fillStyle = lensGradient;
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lensX, axis - lensHalfH);
      ctx.bezierCurveTo(lensX + lensHalfW, axis - lensHalfH * .65, lensX + lensHalfW, axis + lensHalfH * .65, lensX, axis + lensHalfH);
      ctx.bezierCurveTo(lensX - lensHalfW, axis + lensHalfH * .65, lensX - lensHalfW, axis - lensHalfH * .65, lensX, axis - lensHalfH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(lensX - 9, axis - lensHalfH - 7, 17, .15, Math.PI - .15);
      ctx.arc(lensX - 9, axis + lensHalfH + 7, 17, Math.PI + .15, Math.PI * 2 - .15);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.3;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(lensX - 20, axis + sign * (lensHalfH + 13));
        ctx.lineTo(lensX - lensHalfW * .25, axis + sign * lensHalfH * .82);
        ctx.stroke();
      }
      ctx.restore();

      // Optic nerve exits through the rear wall.
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(backX - 7, axis + eyeRy * .27);
      ctx.lineTo(Math.min(w - 20, backX + 54), axis + eyeRy * .39);
      ctx.stroke();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();

      if (correction !== 'none') {
        drawCompactLens(ctx, frontX - 30, axis, eyeRy * 1.05, correction === 'concave' ? 'concave' : 'convex', correction === 'concave' ? '凹透鏡' : '凸透鏡');
      }

      // A concrete object and its inverted retinal image.
      ctx.save();
      ctx.strokeStyle = css('--orange');
      ctx.fillStyle = css('--orange');
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(objectX, axis);
      ctx.lineTo(objectTip.x, objectTip.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(objectTip.x, objectTip.y);
      ctx.lineTo(objectTip.x - 7, objectTip.y + 14);
      ctx.lineTo(objectTip.x + 7, objectTip.y + 14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawSceneLabel(ctx, objectX + 10, objectTip.y - 18, '物體');

      const retinalHits = [];
      const pupilPoints = [axis - 12, axis, axis + 12];
      pupilPoints.forEach((pupilY, index) => {
        const atCornea = { x: corneaX + 2, y: pupilY + (index - 1) * 4 };
        const atLens = { x: lensX, y: pupilY + (index - 1) * 7 };
        const glassesX = frontX - 30;
        const atGlasses = { x: glassesX, y: objectTip.y + (atCornea.y - objectTip.y) * (glassesX - objectX) / (atCornea.x - objectX) };
        if (correction !== 'none') atCornea.y -= (atGlasses.y - axis) * spectaclePower * 3.2;
        const fraction = (retinaX - lensX) / (focusX - lensX);
        const atRetina = { x: retinaX, y: atLens.y + (focus.y - atLens.y) * fraction };
        retinalHits.push(atRetina.y);
        if ($('eye-show-rays').checked) {
          if (correction !== 'none') {
            strokeSegment(ctx, objectTip, atGlasses, css('--blue'), 1.7);
            strokeSegment(ctx, atGlasses, atCornea, css('--blue'), 1.7);
          } else strokeSegment(ctx, objectTip, atCornea, css('--blue'), 1.7);
          strokeSegment(ctx, atCornea, atLens, '#0ea5e9', 1.9);
          strokeSegment(ctx, atLens, atRetina, css('--green'), 2.2);
        }
      });
      const retinalCenter = retinalHits.reduce((sum, value) => sum + value, 0) / retinalHits.length;
      const retinalSpread = Math.max(...retinalHits) - Math.min(...retinalHits);
      const sharp = Math.abs(focusError) <= .055;
      ctx.save();
      ctx.strokeStyle = css('--red'); ctx.lineWidth = 2;
      ctx.setLineDash([4, 5]); ctx.beginPath();
      ctx.moveTo(retinaX, axis - 42); ctx.lineTo(retinaX, axis + 48); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = sharp ? '#be123c' : 'rgba(190,18,60,.35)';
      ctx.beginPath();
      ctx.ellipse(retinaX, retinalCenter, sharp ? 4 : Math.max(5, retinalSpread * 1.5), sharp ? 5 : Math.max(8, retinalSpread * 2), 0, 0, 2 * Math.PI);
      ctx.fill();
      if ($('eye-show-ideal').checked && focusX > lensX && focusX < w - 12) {
        if (focusX > retinaX) strokeSegment(ctx, { x: retinaX, y: retinalCenter }, focus, '#b45309', 1.3, [4, 4], .8);
        ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.arc(focusX, focus.y, 4, 0, 2 * Math.PI); ctx.fill();
      }
      ctx.restore();
      const stripY = h - 73;
      ctx.fillStyle = '#f2f7f7'; ctx.fillRect(18, stripY, w - 36, 56);
      ctx.strokeStyle = '#cbd9dd'; ctx.strokeRect(18, stripY, w - 36, 56);
      ctx.fillStyle = '#334155'; ctx.font = `700 ${compact ? 12 : 15}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'left'; ctx.fillText(sharp ? '視網膜上：清晰倒立實像' : `視網膜上：散焦光斑（焦點在${focusError < 0 ? '前' : '後'}）`, 30, stripY + 23);
      ctx.fillStyle = '#64748b'; ctx.font = `${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(sharp ? '光線在感光層會聚' : '光線到達視網膜時尚未會聚或已再次散開', 30, stripY + 43);
      if ($('eye-show-labels').checked) {
        const topY = 30;
        drawEyeLeader(ctx, { x: frontX + 14, y: axis - eyeRy * .55 }, { x: Math.max(16, frontX - 38), y: topY }, '角膜');
        drawEyeLeader(ctx, { x: irisX, y: axis - pupilHalf - 10 }, { x: irisX - 6, y: topY + 30 }, '虹膜／瞳孔', 'right');
        drawEyeLeader(ctx, { x: lensX, y: axis - lensHalfH }, { x: lensX + 25, y: topY }, '晶狀體');
        drawEyeLeader(ctx, { x: retinaX, y: axis - eyeRy * .48 }, { x: Math.min(w - 145, retinaX - 12), y: topY + 58 }, '視網膜', 'right');
      }
    }

    function drawLabeledArrow(ctx, from, to, color, label, width = 2.4, align = 'left') {
      drawArrow(ctx, from.x, from.y, to.x, to.y, color);
      ctx.save();
      ctx.fillStyle = color;
      ctx.font = `700 ${width > 2.5 ? 15 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = align;
      ctx.textBaseline = 'bottom';
      const topEdge = -ctx.getTransform().f / ctx.getTransform().d;
      ctx.fillText(label, to.x + (align === 'right' ? -5 : 5), Math.max(topEdge + 20, to.y - 4));
      ctx.restore();
    }

    function drawCircularProjection() {
      const canvas = $('circular-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const amplitude = number('circ-radius');
      const period = number('circ-period');
      const phaseDeg = number('circ-phase');
      const omega = 2 * Math.PI / period;
      const theta = omega * time + phaseDeg * Math.PI / 180;
      const xRatio = Math.cos(theta);
      const yRatio = Math.sin(theta);

      setText('circ-radius-out', amplitude.toFixed(1));
      setText('circ-period-out', `${period.toFixed(1)} s`);
      setText('circ-phase-out', `${phaseDeg.toFixed(0)}°`);
      setText('circ-speed-out', `${number('circ-speed').toFixed(2)}x`);
      $('circ-omega').innerHTML = `角速度 ${math('\\omega')} = ${omega.toFixed(2)} rad/s<small>每秒轉過的角度</small>`;
      $('circ-period-badge').innerHTML = `週期 ${math('T')} = ${period.toFixed(1)} s<small>圓周與投影週期相同</small>`;
      $('circ-position-x').innerHTML = `水平 ${math('x')} = ${(xRatio * amplitude).toFixed(2)}<small>${math('x=A\\cos\\theta')}</small>`;
      $('circ-position-y').innerHTML = `鉛直 ${math('y')} = ${(yRatio * amplitude).toFixed(2)}<small>${math('y=A\\sin\\theta')}</small>`;
      const nearXEnd = Math.abs(xRatio) > .94;
      const nearYEnd = Math.abs(yRatio) > .94;
      $('circ-state').innerHTML = nearXEnd || nearYEnd
        ? `${nearXEnd ? '水平' : '鉛直'}影子接近端點<small>該方向速度趨近零、加速度量值最大</small>`
        : '兩個影子同步往返<small>相差四分之一週期</small>';

      const compact = w < 680;
      const showGraph = $('circ-show-graph').checked;
      const sceneWidth = showGraph && !compact ? w * .56 : w;
      const radius = Math.min(h * (compact ? (showGraph ? .18 : .235) : .27), sceneWidth * (compact ? .27 : .23), 150);
      const circleCenter = {
        x: showGraph && !compact ? sceneWidth * .39 : w * (compact ? .34 : .36),
        y: h * (compact ? (showGraph ? .29 : .36) : .35)
      };
      const horizontalAxisY = circleCenter.y + radius + (compact ? 53 : 73);
      const verticalAxisX = circleCenter.x + radius + (compact ? 33 : 106);
      const point = {
        x: circleCenter.x + radius * Math.cos(theta),
        y: circleCenter.y - radius * Math.sin(theta)
      };
      const horizontalPoint = { x: point.x, y: horizontalAxisY };
      const verticalPoint = { x: verticalAxisX, y: point.y };

      ctx.save();
      const plate = ctx.createRadialGradient(circleCenter.x, circleCenter.y, 8, circleCenter.x, circleCenter.y, radius * 1.3);
      plate.addColorStop(0, '#ffffff');
      plate.addColorStop(1, '#f1f5f9');
      ctx.fillStyle = plate;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(circleCenter.x, circleCenter.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(circleCenter.x - radius, circleCenter.y);
      ctx.lineTo(circleCenter.x + radius, circleCenter.y);
      ctx.moveTo(circleCenter.x, circleCenter.y - radius);
      ctx.lineTo(circleCenter.x, circleCenter.y + radius);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = css('--orange');
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(circleCenter.x, circleCenter.y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
      ctx.fillStyle = css('--blue');
      ctx.beginPath();
      ctx.arc(point.x, point.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // The projection coordinates are not recalculated: they literally reuse point.x and point.y.
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(horizontalPoint.x, horizontalPoint.y);
      ctx.moveTo(point.x, point.y);
      ctx.lineTo(verticalPoint.x, verticalPoint.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(circleCenter.x - radius - 12, horizontalAxisY);
      ctx.lineTo(circleCenter.x + radius + 12, horizontalAxisY);
      ctx.moveTo(verticalAxisX, circleCenter.y - radius - 12);
      ctx.lineTo(verticalAxisX, circleCenter.y + radius + 12);
      ctx.stroke();
      ctx.fillStyle = '#0e7490';
      ctx.beginPath();
      ctx.arc(horizontalPoint.x, horizontalPoint.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(verticalPoint.x, verticalPoint.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      [['−A', -1], ['0', 0], ['+A', 1]].forEach(([label, ratio]) => {
        const x = circleCenter.x + radius * ratio;
        const y = circleCenter.y - radius * ratio;
        drawCenteredText(ctx, label, x, horizontalAxisY + 22, '#64748b', compact ? 10 : 12);
        ctx.fillStyle = '#64748b';
        ctx.font = `600 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'left';
        ctx.fillText(label, verticalAxisX + 15, y + 4);
      });
      drawCenteredText(ctx, compact ? '水平 x' : '水平投影 x', circleCenter.x, horizontalAxisY + (compact && showGraph ? -20 : 45), '#0e7490', compact ? 11 : 14);
      drawCenteredText(ctx, compact ? '鉛直 y' : '鉛直投影 y', verticalAxisX, circleCenter.y - radius - 22, '#b45309', compact ? 11 : 14);

      if ($('circ-show-vectors').checked) {
        const tangent = { x: -Math.sin(theta), y: -Math.cos(theta) };
        drawLabeledArrow(ctx, point, {
          x: point.x + tangent.x * 45,
          y: point.y + tangent.y * 45
        }, css('--green'), 'v');
        drawLabeledArrow(ctx, point, {
          x: point.x + (circleCenter.x - point.x) * 0.42,
          y: point.y + (circleCenter.y - point.y) * 0.42
        }, css('--purple'), 'aᶜ');
      }

      if (showGraph) {
        const graphLeft = compact ? 34 : w * .61;
        const graphRight = w - 26;
        const graphTop = compact ? h * .735 : 62;
        const graphBottom = h - 46;
        const graphMidX = graphTop + (graphBottom - graphTop) * .26;
        const graphMidY = graphTop + (graphBottom - graphTop) * .72;
        const graphAmp = Math.min(58, (graphBottom - graphTop) * .19);
        ctx.save();
        ctx.fillStyle = 'rgba(248,250,252,.96)';
        ctx.strokeStyle = '#d7dde5';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(graphLeft - 16, graphTop - 34, graphRight - graphLeft + 28, graphBottom - graphTop + 54, 8);
        ctx.fill();
        ctx.stroke();
        [graphMidX, graphMidY].forEach(mid => {
          ctx.beginPath();
          ctx.moveTo(graphLeft, mid);
          ctx.lineTo(graphRight, mid);
          ctx.stroke();
        });
        const histories = [
          { mid: graphMidX, fn: value => Math.cos(value), color: '#0e7490', label: 'x(t)=A cos(ωt+φ)' },
          { mid: graphMidY, fn: value => Math.sin(value), color: '#b45309', label: 'y(t)=A sin(ωt+φ)' }
        ];
        histories.forEach(series => {
          ctx.strokeStyle = series.color;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          for (let i = 0; i <= 180; i += 1) {
            const fraction = i / 180;
            const phase = theta - (1 - fraction) * Math.PI * 2;
            const x = graphLeft + fraction * (graphRight - graphLeft);
            const y = series.mid - series.fn(phase) * graphAmp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
          ctx.fillStyle = series.color;
          ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.fillText(series.label, graphLeft + 5, series.mid - graphAmp - 8);
          ctx.beginPath();
          ctx.arc(graphRight, series.mid - series.fn(theta) * graphAmp, 5.5, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
        if (compact) drawSceneLabel(ctx, graphRight, graphTop - 22, '位移－時間', 'right');
        else drawCenteredText(ctx, '第二階段：把相位沿時間攤開', (graphLeft + graphRight) / 2, graphTop - 14, '#334155', 14);
        drawCenteredText(ctx, '現在', graphRight - 4, graphBottom + 15, '#64748b', 11);
        if (!compact) {
          strokeSegment(ctx, { x: w * .575, y: 26 }, { x: w * .575, y: h - 24 }, '#e2e8f0', 1);
        }
      }
    }

    function projectPrecessionPoint(point, origin, scale) {
      return {
        x: origin.x + scale * (point.x - 0.55 * point.y),
        y: origin.y - scale * (point.z + 0.22 * point.x + 0.12 * point.y)
      };
    }

    function drawArcArrow(ctx, cx, cy, radius, start, end, color, label = '') {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, start, end, end < start);
      ctx.stroke();
      const direction = end < start ? -1 : 1;
      const ex = cx + radius * Math.cos(end);
      const ey = cy + radius * Math.sin(end);
      const tangent = end + direction * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - 10 * Math.cos(tangent - .45), ey - 10 * Math.sin(tangent - .45));
      ctx.lineTo(ex - 10 * Math.cos(tangent + .45), ey - 10 * Math.sin(tangent + .45));
      ctx.closePath();
      ctx.fill();
      if (label) {
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, cy - radius - 10);
      }
      ctx.restore();
    }

    function updateAngularCopy(mode) {
      if ($('angular-title').dataset.mode === mode) return;
      const helicopter = mode === 'helicopter';
      $('angular-title').dataset.mode = mode;
      $('angular-title').textContent = helicopter ? '直升機主旋翼與反扭矩' : '陀螺進動與角動量方向改變';
      $('angular-copy').innerHTML = helicopter
        ? '主旋翼加速轉動時，機身會受到方向相反的反作用扭矩；尾旋翼在長力臂處提供側向推力，抵銷機身偏航。'
        : `重力矩不直接把高速旋轉的陀螺壓倒，而是持續在角動量旁邊加上 ${math('\\Delta L')}，使轉軸方向繞鉛直方向改變。`;
      $('angular-teacher').innerHTML = helicopter
        ? '<p><strong>講法：</strong>先保持尾旋翼運作，主旋翼與機身的反向扭矩互相平衡，機鼻大致固定。再取消尾旋翼，灰色初始航向不動、機身會向主旋翼反方向偏航。</p><p><strong>強調：</strong>尾旋翼不是把直升機往前推；它在機尾施加側向力，利用長力臂產生反扭矩。失去尾旋翼反扭矩時，機身會持續旋轉，飛行员難以維持航向。</p>'
        : `<p><strong>講法：</strong>先看實物圖：藍色 ${math('L')} 永遠沿著轉軸。再看右側向量框，紅色 ${math('\\Delta L')} 加在 ${math('L')} 的側面，得到新的 ${math("L'")}；連續重複後，轉軸才沿綠色範圍進動。</p><p><strong>強調：</strong>重力提供的是外力矩，所以陀螺本身的 ${math('L')} 方向會改變；轉得越快，${math('L')} 越大，同樣的 ${math('\\Delta L')} 每秒只能讓方向改變較小角度，進動反而較慢。</p>`;
    }

    function drawGyroscopeCase(ctx, w, h) {
      const rpm = number('prec-spin');
      const mass = number('prec-mass');
      const arm = number('prec-arm');
      const tiltDeg = number('prec-tilt');
      const tilt = tiltDeg * Math.PI / 180;
      // Wheel modelled as I = m·k² with radius of gyration k = 0.10 m, so a heavier
      // wheel of the same shape has proportionally more L: Ω = mgr/(Iω) = gr/(k²ω).
      const inertia = mass * 0.01;
      const spinOmega = rpm * 2 * Math.PI / 60;
      const angularMomentum = inertia * spinOmega;
      const torque = mass * 9.8 * arm * Math.sin(tilt);
      const precessionOmega = mass * 9.8 * arm / angularMomentum;
      const precessionPeriod = 2 * Math.PI / precessionOmega;
      const phi = precessionOmega * time;
      const compact = w < 680;

      setText('prec-spin-out', `${rpm.toFixed(0)} rpm`);
      setText('prec-mass-out', `${mass.toFixed(1)} kg`);
      setText('prec-arm-out', `${arm.toFixed(2)} m`);
      setText('prec-tilt-out', `${tiltDeg.toFixed(0)}°`);
      $('prec-L').innerHTML = `角動量 ${math('L')} = ${angularMomentum.toFixed(2)} kg·m²/s<small>${math('L=I\\omega')}，${math('I')} = ${inertia.toFixed(3)} kg·m²</small>`;
      $('prec-torque').innerHTML = `重力矩 ${math('\\tau')} = ${torque.toFixed(2)} N·m<small>每一小段時間產生 ${math('\\Delta L=\\tau\\Delta t')}</small>`;
      $('prec-omega').innerHTML = `進動角速度 ${math('\\Omega')} = ${precessionOmega.toFixed(2)} rad/s<small>${math('\\Omega=mgr/L')}</small>`;
      $('prec-period').innerHTML = `進動週期 = ${precessionPeriod.toFixed(2)} s<small>自轉越快越慢；質量同時放大 ${math('\\tau')} 與 ${math('L')}，不影響</small>`;

      const sceneRight = compact ? w : w * .62;
      const pivot = { x: sceneRight * .45, y: h * .78 };
      // The axis keeps its tilt α from the vertical: the tip circles at radius A·sinα,
      // a height A·cosα above the pivot. Seen obliquely, the far side is drawn higher.
      const axisReach = Math.min(h * (compact ? .5 : .58), sceneRight * .34 / Math.max(Math.sin(tilt), .35));
      const coneRx = axisReach * Math.sin(tilt);
      const coneRy = coneRx * .32;
      const orbitY = pivot.y - axisReach * Math.cos(tilt) - coneRy * .2;
      // Torque r × mg points to the far side when the tip is on the right, so the tip
      // moves right → far → left: counterclockwise seen from above, like L (spin CCW seen from the tip).
      const tip = { x: pivot.x + coneRx * Math.cos(phi), y: orbitY - coneRy * Math.sin(phi) };
      const dx = tip.x - pivot.x;
      const dy = tip.y - pivot.y;
      const axisLength = Math.hypot(dx, dy);
      const ux = dx / axisLength;
      const uy = dy / axisLength;
      const wheel = { x: pivot.x + dx * .68, y: pivot.y + dy * .68 };
      const axisAngle = Math.atan2(dy, dx);

      if ($('prec-show-cone').checked) {
        ctx.save();
        const coneFill = ctx.createLinearGradient(0, orbitY, 0, pivot.y);
        coneFill.addColorStop(0, 'rgba(16,185,129,.03)');
        coneFill.addColorStop(1, 'rgba(16,185,129,.13)');
        ctx.fillStyle = coneFill;
        ctx.beginPath();
        ctx.moveTo(pivot.x, pivot.y);
        ctx.lineTo(pivot.x - coneRx, orbitY);
        ctx.ellipse(pivot.x, orbitY, coneRx, coneRy, 0, Math.PI, Math.PI * 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,118,110,.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(pivot.x, orbitY, coneRx, coneRy, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        drawSceneLabel(ctx, pivot.x - coneRx, orbitY - 30, '轉軸尖端掃過的範圍');
      }

      ctx.save();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivot.x - ux * 22, pivot.y - uy * 22);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();
      ctx.translate(wheel.x, wheel.y);
      ctx.rotate(axisAngle + Math.PI / 2);
      const wheelGradient = ctx.createLinearGradient(-42, 0, 42, 0);
      wheelGradient.addColorStop(0, '#0f172a');
      wheelGradient.addColorStop(.5, '#64748b');
      wheelGradient.addColorStop(1, '#0f172a');
      ctx.fillStyle = wheelGradient;
      ctx.strokeStyle = '#020617';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, compact ? 34 : 43, compact ? 10 : 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const spoke = time * spinOmega * .08;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      [-1, 1].forEach(sign => {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(spoke) * 39 * sign, Math.sin(spoke) * 10 * sign);
        ctx.stroke();
      });
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(pivot.x, pivot.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(pivot.x - 34, pivot.y + 8, 68, 13);
      ctx.restore();
      drawCenteredText(ctx, '固定支點', pivot.x, pivot.y + 42, '#475569', 13);

      if ($('prec-show-vectors').checked) {
        const lEnd = { x: tip.x + ux * 54, y: tip.y + uy * 54 };
        drawLabeledArrow(ctx, pivot, lEnd, css('--blue'), 'L（沿轉軸）', 3);
        const tangentLength = compact ? 54 : 70;
        const tangent = { x: -Math.sin(phi), y: -(coneRy / Math.max(coneRx, 1)) * Math.cos(phi) };
        const tangentNorm = Math.hypot(tangent.x, tangent.y) || 1;
        const deltaEnd = {
          x: lEnd.x + tangent.x / tangentNorm * tangentLength,
          y: lEnd.y + tangent.y / tangentNorm * tangentLength
        };
        drawLabeledArrow(ctx, lEnd, deltaEnd, css('--red'), 'τ ∥ ΔL', 3, tangent.x < 0 ? 'right' : 'left');
        drawLabeledArrow(ctx, wheel, { x: wheel.x, y: wheel.y + 66 }, css('--orange'), 'mg');
      }

      if (!compact) {
        const panel = { x: w * .67, y: 52, width: w * .29, height: h - 100 };
        ctx.save();
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(panel.x, panel.y, panel.width, panel.height, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawCenteredText(ctx, '把每一瞬間放大看', panel.x + panel.width / 2, panel.y + 28, '#334155', 15);
        const base = { x: panel.x + 42, y: panel.y + panel.height * .58 };
        const lEnd = { x: panel.x + panel.width * .68, y: base.y };
        const deltaEnd = { x: lEnd.x, y: panel.y + panel.height * .28 };
        const primeEnd = { x: deltaEnd.x, y: deltaEnd.y };
        drawLabeledArrow(ctx, base, lEnd, css('--blue'), '原來的 L', 3);
        drawLabeledArrow(ctx, lEnd, deltaEnd, css('--red'), '', 3);
        drawLabeledArrow(ctx, base, primeEnd, css('--green'), '', 3);
        strokeSegment(ctx, lEnd, { x: primeEnd.x, y: primeEnd.y }, '#94a3b8', 1, [4, 4]);
        drawSceneLabel(ctx, deltaEnd.x - 8, (lEnd.y + deltaEnd.y) / 2, 'ΔL = τΔt', 'right');
        drawSceneLabel(ctx, (base.x + primeEnd.x) / 2 - 8, (base.y + primeEnd.y) / 2 - 16, '新的 L′');
        drawCenteredText(ctx, 'ΔL 加在側面', panel.x + panel.width / 2, panel.y + panel.height * .77, css('--red'), 14);
        drawCenteredText(ctx, '所以 L 主要轉向，不是立刻消失', panel.x + panel.width / 2, panel.y + panel.height * .86, '#475569', 13);
      }
    }

    function drawHelicopterCase(ctx, w, h) {
      const rpm = number('heli-main-rpm');
      const tailEnabled = $('heli-tail-enabled').checked;
      const compact = w < 680;
      const reaction = rpm / 420;
      const yaw = tailEnabled ? .015 * Math.sin(time * .9) : -time * 1.1 * reaction;
      const rotorAngle = time * rpm * .12;
      setText('heli-main-rpm-out', `${rpm.toFixed(0)} rpm`);
      $('prec-L').innerHTML = `主旋翼角動量 ${math('L')}<small>從上方看，此圖主旋翼順時針轉（機身反向＝逆時針）</small>`;
      $('prec-torque').innerHTML = `機身反作用扭矩 ${math('\\propto')} ${reaction.toFixed(2)}<small>機身傾向往相反方向旋轉</small>`;
      $('prec-omega').innerHTML = tailEnabled
        ? '尾旋翼反扭矩：啟用<small>尾端側向力 × 長力臂</small>'
        : '尾旋翼反扭矩：0<small>沒有抵銷主旋翼反作用扭矩</small>';
      $('prec-period').classList.toggle('warning', !tailEnabled);
      $('prec-period').innerHTML = tailEnabled
        ? '結果：航向穩定<small>兩個相反扭矩接近平衡</small>'
        : `機身已偏航 ${Math.abs(yaw * 180 / Math.PI).toFixed(0)}°<small>尾旋翼停止，機身朝主旋翼反方向轉</small>`;

      const center = { x: w * (compact ? .47 : .38), y: h * .54 };
      const rotorR = Math.min(w * (compact ? .29 : .19), h * .34, 145);
      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#dbe3ec';
      ctx.lineWidth = 1;
      for (let r = 55; r <= rotorR + 45; r += 45) {
        ctx.beginPath();
        ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(center.x - rotorR - 60, center.y);
      ctx.lineTo(center.x + rotorR + 60, center.y);
      ctx.moveTo(center.x, center.y - rotorR - 50);
      ctx.lineTo(center.x, center.y + rotorR + 50);
      ctx.stroke();
      ctx.restore();
      drawSceneLabel(ctx, center.x - rotorR - 44, 24, '俯視圖：灰線是起始航向');
      ctx.save(); ctx.translate(center.x, center.y);
      ctx.setLineDash([7, 6]); ctx.strokeStyle = '#8595a7'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(25, 0, 65, 34, 0, 0, 2 * Math.PI);
      ctx.moveTo(-32, 0); ctx.lineTo(-145, 0); ctx.stroke(); ctx.restore();

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.strokeStyle = '#94a3b8';
      ctx.setLineDash([7, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rotorR - 60, 0);
      ctx.lineTo(rotorR + 60, 0);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(yaw);
      ctx.fillStyle = '#0f766e';
      ctx.strokeStyle = '#134e4a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(25, 0, 65, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.ellipse(48, 0, 28, 22, 0, -.9, .9);
      ctx.fill();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(-32, 0);
      ctx.lineTo(-145, 0);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(84, 0);
      ctx.lineTo(66, -13);
      ctx.lineTo(66, 13);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.rotate(rotorAngle);
      ctx.strokeStyle = 'rgba(37,99,235,.82)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rotorR, 0);
      ctx.lineTo(rotorR, 0);
      ctx.moveTo(0, -rotorR);
      ctx.lineTo(0, rotorR);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();

      const tailX = -151;
      ctx.save();
      ctx.translate(tailX, 0);
      ctx.rotate(tailEnabled ? rotorAngle * 2.8 : 0);
      ctx.strokeStyle = tailEnabled ? css('--green') : '#94a3b8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.moveTo(0, -20);
      ctx.lineTo(0, 20);
      ctx.stroke();
      ctx.restore();
      if (!tailEnabled) {
        ctx.strokeStyle = css('--red');
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tailX - 15, -15);
        ctx.lineTo(tailX + 15, 15);
        ctx.moveTo(tailX + 15, -15);
        ctx.lineTo(tailX - 15, 15);
        ctx.stroke();
      }
      if (tailEnabled) {
        drawLabeledArrow(ctx, { x: tailX, y: 4 }, { x: tailX, y: -72 }, css('--green'), '尾旋翼推力');
      }
      ctx.restore();

      if ($('heli-show-torque').checked) {
        drawArcArrow(ctx, center.x, center.y, rotorR + 22, .15, Math.PI * 1.55, css('--blue'), '主旋翼');
        drawArcArrow(ctx, center.x, center.y, Math.max(48, rotorR * .48), Math.PI * 1.15, -.15, css('--red'), '機身反向');
      }
      if (!tailEnabled) {
        const swept = Math.min(Math.PI * 1.85, Math.abs(yaw));
        drawArcArrow(ctx, center.x, center.y, rotorR + 45, 0, -swept, css('--red'), '偏航');
      }
      const nose = { x: center.x + Math.cos(yaw) * (rotorR + 46), y: center.y + Math.sin(yaw) * (rotorR + 46) };
      drawLabeledArrow(ctx, center, nose, tailEnabled ? '#475569' : css('--red'), tailEnabled ? '機鼻方向幾乎不變' : '機身正在反向偏航', 3);

      if (!compact) {
        const panelX = w * .70;
        const panelY = 54;
        const panelW = w * .27;
        const panelH = h - 108;
        ctx.save();
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(panelX, panelY, panelW, panelH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawCenteredText(ctx, '偏航扭矩收支', panelX + panelW / 2, panelY + 28, '#334155', 15);
        drawArcArrow(ctx, panelX + panelW / 2, panelY + 122, 50, .2, Math.PI * 1.55, css('--blue'), '旋翼');
        drawArcArrow(ctx, panelX + panelW / 2, panelY + 122, 29, Math.PI * 1.15, -.15, css('--red'), '機身');
        const equationY = panelY + panelH * .62;
        drawCenteredText(ctx, tailEnabled ? '反作用扭矩 + 尾旋翼反扭矩 ≈ 0' : '反作用扭矩 + 0 ≠ 0', panelX + panelW / 2, equationY, tailEnabled ? css('--green') : css('--red'), 14);
        drawCenteredText(ctx, tailEnabled ? '航向可維持' : '機身會越轉越明顯', panelX + panelW / 2, equationY + 42, '#334155', 16);
      }
    }

    function drawPrecession() {
      const canvas = $('precession-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      setText('prec-speed-out', `${number('prec-speed').toFixed(2)}x`);
      updateAngularCopy(activeAngular);
      if (activeAngular === 'helicopter') drawHelicopterCase(ctx, w, h);
      else drawGyroscopeCase(ctx, w, h);
    }

    function drawPulleyWheel(ctx, x, y, radius, fixed = false) {
      ctx.save();
      const face = ctx.createRadialGradient(x - radius * .3, y - radius * .35, 1, x, y, radius);
      face.addColorStop(0, '#ffffff');
      face.addColorStop(1, fixed ? '#cbd5e1' : '#bfdbfe');
      ctx.fillStyle = face;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = fixed ? '#94a3b8' : '#7ca9d2';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, radius * .72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, radius * .18), 0, Math.PI * 2);
      ctx.fillStyle = '#475569';
      ctx.fill();
      if (fixed) {
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, y - radius);
        ctx.lineTo(x, y - radius - 22);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawRopeFlowMarks(ctx, x, top, bottom, travelPx) {
      ctx.save();
      ctx.fillStyle = '#60a5fa';
      for (let y = top + (travelPx % 28); y < bottom; y += 28) {
        ctx.beginPath();
        ctx.moveTo(x - 5, y - 5);
        ctx.lineTo(x + 5, y - 5);
        ctx.lineTo(x, y + 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPulley() {
      const canvas = $('pulley-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const strands = Number($('pulley-mode').value);
      const mass = number('pulley-mass');
      const pullSpeed = number('pulley-pull-speed');
      const targetHeight = number('pulley-height');
      const force = mass * 9.8 / strands;
      const pullDistance = strands * targetHeight;
      const completionTime = pullDistance / pullSpeed;
      const cycleTime = completionTime + 1.4;
      const localTime = time % cycleTime;
      const pulled = Math.min(pullDistance, pullSpeed * localTime);
      const rise = pulled / strands;
      const progress = targetHeight > 0 ? rise / targetHeight : 0;
      const compact = w < 680;

      setText('pulley-mass-out', `${mass.toFixed(0)} kg`);
      setText('pulley-pull-speed-out', `${pullSpeed.toFixed(2)} m/s`);
      setText('pulley-height-out', `${targetHeight.toFixed(2)} m`);
      setText('pulley-speed-out', `${number('pulley-speed').toFixed(2)}x`);
      $('pulley-strands').innerHTML = `支撐繩股 n = ${strands}<small>理想機械利益為 ${strands}</small>`;
      $('pulley-force').innerHTML = `所需拉力 F = ${force.toFixed(1)} N<small>F = mg/n；忽略摩擦</small>`;
      $('pulley-distance').innerHTML = `拉繩距離 = ${pullDistance.toFixed(2)} m<small>負載上升 ${targetHeight.toFixed(2)} m</small>`;
      $('pulley-time').innerHTML = `完成時間 = ${completionTime.toFixed(2)} s<small>同拉繩速度下，n 越大越費時</small>`;

      const topY = 72;
      const bottomY = h - 72;
      const riseScale = Math.min(130, (h - 190) / Math.max(1, targetHeight));
      const loadY = bottomY - rise * riseScale;
      const centerX = w * (compact ? 0.32 : 0.43);
      const ropeColor = '#2563eb';
      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(w * 0.16, topY - 34);
      ctx.lineTo(w * (compact ? 0.64 : 0.7), topY - 34);
      ctx.stroke();
      ctx.restore();

      let freeX = w * 0.66;
      let freeTop = topY + 8;
      ctx.save();
      ctx.strokeStyle = ropeColor;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (strands === 1) {
        const pulleyX = centerX;
        const radius = 34;
        const loadX = pulleyX - radius;
        freeX = pulleyX + radius;
        ctx.beginPath();
        ctx.moveTo(loadX, loadY - 28);
        ctx.lineTo(loadX, topY);
        ctx.arc(pulleyX, topY, radius, Math.PI, 0);
        ctx.lineTo(freeX, bottomY);
        ctx.stroke();
        drawPulleyWheel(ctx, pulleyX, topY, radius, true);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(loadX, loadY - 28);
        ctx.lineTo(loadX, loadY - 5);
        ctx.stroke();
      } else if (strands === 2) {
        const moveX = centerX;
        const guideX = w * (compact ? 0.52 : 0.61);
        const radius = 32;
        const moveY = loadY - 38;
        const anchorX = moveX - radius;
        freeX = guideX + radius;
        ctx.beginPath();
        ctx.moveTo(anchorX, topY - 32);
        ctx.lineTo(anchorX, moveY);
        ctx.arc(moveX, moveY, radius, Math.PI, 0, true);
        ctx.lineTo(guideX - radius, topY);
        ctx.arc(guideX, topY, radius, Math.PI, 0);
        ctx.lineTo(freeX, bottomY);
        ctx.stroke();
        drawPulleyWheel(ctx, moveX, moveY, radius, false);
        drawPulleyWheel(ctx, guideX, topY, radius, true);
        ctx.fillStyle = '#475569';
        ctx.fillRect(anchorX - 8, topY - 39, 16, 8);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(moveX, moveY + radius);
        ctx.lineTo(moveX, loadY - 5);
        ctx.stroke();
      } else {
        const upperXs = compact ? [w * 0.22, w * 0.4] : [w * 0.37, w * 0.52];
        const lowerXs = [...upperXs];
        const radius = 24;
        const lowerY = loadY - 42;
        freeX = upperXs[1] + radius;
        const anchorX = w * (compact ? 0.1 : 0.3);
        ctx.beginPath();
        ctx.moveTo(anchorX, topY - 32);
        ctx.lineTo(anchorX, lowerY);
        ctx.arc(lowerXs[0], lowerY, radius, Math.PI, 0, true);
        ctx.lineTo(upperXs[0] - radius, topY);
        ctx.arc(upperXs[0], topY, radius, Math.PI, 0);
        ctx.lineTo(lowerXs[1] - radius, lowerY);
        ctx.arc(lowerXs[1], lowerY, radius, Math.PI, 0, true);
        ctx.lineTo(upperXs[1] - radius, topY);
        ctx.arc(upperXs[1], topY, radius, Math.PI, 0);
        ctx.lineTo(freeX, bottomY);
        ctx.stroke();
        upperXs.forEach(x => drawPulleyWheel(ctx, x, topY, radius, true));
        lowerXs.forEach(x => drawPulleyWheel(ctx, x, lowerY, radius, false));
        ctx.fillStyle = '#475569';
        ctx.fillRect(anchorX - 8, topY - 39, 16, 8);
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo((lowerXs[0] + lowerXs[1]) / 2, lowerY + radius);
        ctx.lineTo((lowerXs[0] + lowerXs[1]) / 2, loadY - 5);
        ctx.stroke();
      }
      ctx.restore();

      const loadX = strands === 1
        ? centerX - 34
        : strands === 2
          ? centerX
          : w * (compact ? 0.31 : 0.445);
      ctx.save();
      ctx.fillStyle = css('--orange');
      ctx.fillRect(loadX - 42, loadY, 84, 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 16px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${mass.toFixed(0)} kg`, loadX, loadY + 31);
      ctx.restore();
      drawRopeFlowMarks(ctx, freeX, freeTop, bottomY, time * pullSpeed * 95);
      drawCenteredText(ctx, compact ? `繩端 ${pullSpeed.toFixed(2)} m/s ↓` : `自由端維持 ${pullSpeed.toFixed(2)} m/s 向下`, freeX, bottomY + 22, '#2563eb', compact ? 10 : 14);

      if ($('pulley-show-force').checked) {
        drawLabeledArrow(ctx, { x: freeX + 22, y: h * 0.38 }, { x: freeX + 22, y: h * 0.55 }, css('--blue'), `F=${force.toFixed(0)}N`);
        drawLabeledArrow(ctx, { x: loadX - 54, y: loadY + 10 }, { x: loadX - 54, y: loadY + 65 }, css('--red'), `mg=${(mass * 9.8).toFixed(0)}N`);
      }

      if ($('pulley-show-rulers').checked) {
        const rulerX = w * 0.84;
        const rulerTop = 70;
        const rulerBottom = h - 58;
        const rulerHeight = rulerBottom - rulerTop;
        ctx.save();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(rulerX - 24, rulerBottom);
        ctx.lineTo(rulerX - 24, rulerTop);
        ctx.moveTo(rulerX + 24, rulerBottom);
        ctx.lineTo(rulerX + 24, rulerTop);
        ctx.stroke();
        ctx.strokeStyle = css('--green');
        ctx.beginPath();
        ctx.moveTo(rulerX - 24, rulerBottom);
        ctx.lineTo(rulerX - 24, rulerBottom - progress * rulerHeight);
        ctx.stroke();
        ctx.strokeStyle = css('--blue');
        ctx.beginPath();
        ctx.moveTo(rulerX + 24, rulerBottom);
        ctx.lineTo(rulerX + 24, rulerBottom - progress * rulerHeight);
        ctx.stroke();
        ctx.restore();
        drawCenteredText(ctx, compact ? `h ${rise.toFixed(2)}m` : `負載 ${rise.toFixed(2)}m`, rulerX - (compact ? 24 : 30), rulerTop - 20, css('--green'), compact ? 10 : 14);
        drawCenteredText(ctx, compact ? `s ${pulled.toFixed(2)}m` : `拉繩 ${pulled.toFixed(2)}m`, rulerX + (compact ? 24 : 40), rulerTop - 20, css('--blue'), compact ? 10 : 14);
        drawCenteredText(ctx, compact ? `s:h = ${strands}:1` : `s繩 = ${strands} × h`, rulerX, rulerBottom + 24, '#475569', compact ? 10 : 14);
      }
    }

    function appendArcPoints(points, cx, cy, radius, start, end, steps = 14) {
      for (let index = 1; index <= steps; index += 1) {
        const angle = start + (end - start) * index / steps;
        points.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
      }
    }

    function drawPulleyPhysical() {
      const canvas = $('pulley-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const strands = Number($('pulley-mode').value);
      const mass = number('pulley-mass');
      const pullSpeed = number('pulley-pull-speed');
      const targetHeight = number('pulley-height');
      const force = mass * 9.8 / strands;
      const pullDistance = strands * targetHeight;
      const completionTime = pullDistance / pullSpeed;
      const cycleTime = completionTime + 1.2;
      const localTime = time % cycleTime;
      const pulled = Math.min(pullDistance, pullSpeed * localTime);
      const rise = pulled / strands;
      const compact = w < 680;

      setText('pulley-mass-out', `${mass.toFixed(0)} kg`);
      setText('pulley-pull-speed-out', `${pullSpeed.toFixed(2)} m/s`);
      setText('pulley-height-out', `${targetHeight.toFixed(2)} m`);
      setText('pulley-speed-out', `${number('pulley-speed').toFixed(2)}x`);
      $('pulley-progress').value = Math.round(pulled / pullDistance * 100);
      setText('pulley-progress-out', `${Math.round(pulled / pullDistance * 100)}%`);
      $('pulley-strands').innerHTML = `支撐繩股 n = ${strands}<small>${strands === 1 ? '定滑輪只改變施力方向' : `動滑輪組由 ${strands} 股同張力繩索支撐`}</small>`;
      $('pulley-force').innerHTML = `理想拉力 F = ${force.toFixed(1)} N<small>${strands}F = mg；忽略繩重與摩擦</small>`;
      $('pulley-distance').innerHTML = `已拉 s = ${pulled.toFixed(2)} m<small>負載上升 h = ${rise.toFixed(2)} m；s = ${strands}h</small>`;
      $('pulley-time').innerHTML = `已用時間 = ${Math.min(localTime, completionTime).toFixed(2)} s<small>完成需 ${completionTime.toFixed(2)} s；固定拉繩速度 ${pullSpeed.toFixed(2)} m/s</small>`;

      const beamY = 48;
      const topY = 96;
      const lowerBaseY = h - 126;
      const freeBaseY = topY + 52;
      const availablePullPx = Math.max(70, h - freeBaseY - 62);
      const pxPerMeter = Math.min(60, availablePullPx / Math.max(.5, pullDistance));
      const lowerY = lowerBaseY - rise * pxPerMeter;
      const freeY = freeBaseY + pulled * pxPerMeter;
      const ropePoints = [];
      let freeX;
      let loadX;
      let movingCenters = [];
      let fixedCenters = [];

      ctx.save();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(24, beamY);
      ctx.lineTo(w * (compact ? .76 : .72), beamY);
      ctx.stroke();
      ctx.restore();

      if (strands === 1) {
        const radius = compact ? 27 : 33;
        const pulleyX = w * (compact ? .38 : .43);
        loadX = pulleyX - radius;
        freeX = pulleyX + radius;
        fixedCenters = [{ x: pulleyX, y: topY }];
        ropePoints.push({ x: loadX, y: lowerY - 28 }, { x: loadX, y: topY });
        appendArcPoints(ropePoints, pulleyX, topY, radius, Math.PI, Math.PI * 2);
        ropePoints.push({ x: freeX, y: freeY });
      } else {
        const count = strands / 2;
        const radius = compact ? 17 : 23;
        const step = compact ? 40 : 58;
        const totalWidth = (count * 2 - 1) * step + radius * 2;
        const startX = Math.max(34 + radius, w * (compact ? .08 : .12));
        const maxEnd = w * (compact ? .72 : .68);
        const scaleStep = Math.min(step, (maxEnd - startX - radius) / Math.max(1, count * 2 - 1));
        movingCenters = Array.from({ length: count }, (_, index) => ({ x: startX + index * 2 * scaleStep, y: lowerY }));
        fixedCenters = Array.from({ length: count }, (_, index) => ({ x: startX + (index * 2 + 1) * scaleStep, y: topY }));
        const anchorX = movingCenters[0].x - radius;
        ropePoints.push({ x: anchorX, y: beamY + 2 }, { x: anchorX, y: lowerY });
        for (let index = 0; index < count; index += 1) {
          appendArcPoints(ropePoints, movingCenters[index].x, lowerY, radius, Math.PI, 0);
          ropePoints.push({ x: fixedCenters[index].x - radius, y: topY });
          appendArcPoints(ropePoints, fixedCenters[index].x, topY, radius, Math.PI, Math.PI * 2);
          if (index < count - 1) {
            ropePoints.push({ x: movingCenters[index + 1].x - radius, y: lowerY });
          }
        }
        freeX = fixedCenters[fixedCenters.length - 1].x + radius;
        ropePoints.push({ x: freeX, y: freeY });
        loadX = (movingCenters[0].x + movingCenters[movingCenters.length - 1].x) / 2;
        ctx.save();
        ctx.fillStyle = '#475569';
        ctx.fillRect(anchorX - 8, beamY - 5, 16, 10);
        ctx.restore();
      }

      ctx.save();
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = compact ? 3 : 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ropePoints.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
      ctx.stroke();
      ctx.restore();

      fixedCenters.forEach(center => drawPulleyWheel(ctx, center.x, center.y, strands === 1 ? (compact ? 27 : 33) : (compact ? 17 : 23), true));
      movingCenters.forEach(center => drawPulleyWheel(ctx, center.x, center.y, compact ? 17 : 23, false));
      if (movingCenters.length) {
        ctx.save();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(movingCenters[0].x - (compact ? 22 : 30), lowerY + (compact ? 24 : 31));
        ctx.lineTo(movingCenters[movingCenters.length - 1].x + (compact ? 22 : 30), lowerY + (compact ? 24 : 31));
        ctx.moveTo(loadX, lowerY + (compact ? 24 : 31));
        ctx.lineTo(loadX, lowerY + 54);
        ctx.stroke();
        ctx.restore();
      }

      const loadTop = strands === 1 ? lowerY - 28 : lowerY + 54;
      ctx.save();
      ctx.fillStyle = css('--orange');
      ctx.fillRect(loadX - (compact ? 34 : 42), loadTop, compact ? 68 : 84, compact ? 42 : 50);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${compact ? 13 : 16}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${mass.toFixed(0)} kg`, loadX, loadTop + (compact ? 26 : 31));
      ctx.restore();

      ctx.save();
      ctx.fillStyle = '#0f766e';
      ctx.beginPath();
      ctx.arc(freeX, freeY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(freeX - 15, freeY + 14);
      ctx.lineTo(freeX, freeY);
      ctx.lineTo(freeX + 15, freeY + 14);
      ctx.stroke();
      ctx.restore();
      if (!compact) {
        ctx.fillStyle = '#0f766e'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('繩端', Math.min(w - 46, freeX + 12), Math.min(h - 18, freeY + 10));
      }

      if ($('pulley-show-segments').checked && strands > 1) {
        const midY = (topY + lowerY) / 2;
        ctx.fillStyle = '#3d6271'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText(`${strands} 股支撐`, 15, midY);
      }

      if ($('pulley-show-force').checked) {
        const effortX = freeX + (compact ? -20 : 28);
        drawArrow(ctx, effortX, Math.max(topY + 25, freeY - 60), effortX, Math.max(topY + 60, freeY - 15), css('--blue'));
        if (!compact) drawArrow(ctx, loadX - 53, loadTop + 3, loadX - 53, loadTop + 43, css('--red'));
      }

      if ($('pulley-show-rulers').checked) {
        const x1 = w * (compact ? .82 : .78);
        const x2 = w * (compact ? .94 : .88);
        ctx.save(); ctx.strokeStyle = '#cad7de'; ctx.lineWidth = 2;
        for (const x of [x1, x2]) { ctx.beginPath(); ctx.moveTo(x, 82); ctx.lineTo(x, h - 28); ctx.stroke(); }
        ctx.strokeStyle = css('--green'); ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(x1, lowerBaseY); ctx.lineTo(x1, lowerY); ctx.stroke();
        ctx.strokeStyle = css('--blue'); ctx.beginPath(); ctx.moveTo(x2, freeBaseY); ctx.lineTo(x2, freeY); ctx.stroke(); ctx.restore();
        drawCenteredText(ctx, 'h', x1, 68, css('--green'), 15);
        drawCenteredText(ctx, 's', x2, 68, css('--blue'), 15);
        drawCenteredText(ctx, `${rise.toFixed(2)}m`, x1, h - 20, css('--green'), compact ? 10 : 13);
        drawCenteredText(ctx, `${pulled.toFixed(2)}m`, x2, h - 20, css('--blue'), compact ? 10 : 13);
      }
      drawSceneLabel(ctx, 18, 14, '同一條連續繩：s = n h');
    }

    const earthOrbit = { name: '地球', period: 1, a: 1, e: .0167, inclination: 0, color: '#2563eb' };
    const retroPlanets = {
      mercury: { name: '水星', period: .2408, a: .387, e: .2056, inclination: 7.00, color: '#be123c', type: 'inner' },
      venus: { name: '金星', period: .6152, a: .723, e: .0068, inclination: 3.39, color: '#be123c', type: 'inner' },
      mars: { name: '火星', period: 1.8808, a: 1.524, e: .0934, inclination: 1.85, color: '#be123c', type: 'outer' },
      jupiter: { name: '木星', period: 11.862, a: 5.203, e: .0489, inclination: 1.30, color: '#be123c', type: 'outer' },
      saturn: { name: '土星', period: 29.457, a: 9.537, e: .0565, inclination: 2.49, color: '#be123c', type: 'outer' }
    };

    function solveEccentricAnomaly(meanAnomaly, eccentricity) {
      let eccentricAnomaly = meanAnomaly;
      for (let i = 0; i < 7; i += 1) {
        eccentricAnomaly -= (eccentricAnomaly - eccentricity * Math.sin(eccentricAnomaly) - meanAnomaly) /
          (1 - eccentricity * Math.cos(eccentricAnomaly));
      }
      return eccentricAnomaly;
    }

    function orbitPosition(body, years, phase, model) {
      const meanAnomaly = Math.PI * 2 * years / body.period + phase;
      const eccentricity = model === 'kepler' ? body.e : 0;
      const eccentricAnomaly = solveEccentricAnomaly(meanAnomaly, eccentricity);
      const x = body.a * (Math.cos(eccentricAnomaly) - eccentricity);
      const transverse = body.a * Math.sqrt(1 - eccentricity * eccentricity) * Math.sin(eccentricAnomaly);
      const inclination = body.inclination * Math.PI / 180;
      return {
        x,
        y: transverse * Math.cos(inclination),
        z: transverse * Math.sin(inclination)
      };
    }

    function retroState(planet, years, phase, model = 'circle') {
      const earth = orbitPosition(earthOrbit, years, 0, model);
      const outer = orbitPosition(planet, years, phase, model);
      const relative = { x: outer.x - earth.x, y: outer.y - earth.y, z: outer.z - earth.z };
      const horizontalDistance = Math.hypot(relative.x, relative.y);
      return {
        earth,
        outer,
        relative,
        angle: Math.atan2(relative.y, relative.x),
        latitude: Math.atan2(relative.z, horizontalDistance)
      };
    }

    function signedAngleDelta(a, b) {
      let delta = a - b;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      return delta;
    }

    function drawOrbitPath(ctx, center, scale, body, model, color, dash = []) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (let i = 0; i <= 180; i += 1) {
        const point = orbitPosition(body, body.period * i / 180, 0, model);
        const x = center.x + point.x * scale;
        const y = center.y - point.y * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    function retroAngularRate(planet, years, phase, model) {
      const epsilon = .00035;
      return signedAngleDelta(
        retroState(planet, years + epsilon, phase, model).angle,
        retroState(planet, years - epsilon, phase, model).angle
      ) / (2 * epsilon);
    }

    function drawGeocentricRetrograde(ctx, w, topBottom, planet, model, years, phase, history, state, compact) {
      const center = { x: w * (compact ? .5 : .31), y: topBottom * .55 };
      const scale = Math.min(w * (compact ? .36 : .20), topBottom * .35) / (planet.a + 1.1);
      const outer = planet.type === 'outer';
      const first = outer ? state.outer : { x: -state.earth.x, y: -state.earth.y };
      const second = outer ? { x: -state.earth.x, y: -state.earth.y } : state.outer;
      const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y });
      const map = point => ({ x: center.x + point.x * scale, y: center.y - point.y * scale });
      const hinge = map(first);
      const result = map(add(first, second));
      drawCenteredText(ctx, '地球固定：大圓 + 小圓的向量分解', center.x, 26, '#243944', compact ? 12 : 15);
      if ($('retro-show-orbits').checked) {
        ctx.save(); ctx.setLineDash([6, 5]); ctx.strokeStyle = '#9aaebc'; ctx.lineWidth = 1.5;
        if (model === 'circle') {
          [Math.hypot(first.x, first.y) * scale].forEach(radius => { ctx.beginPath(); ctx.arc(center.x, center.y, radius, 0, 2 * Math.PI); ctx.stroke(); });
          ctx.beginPath(); ctx.arc(hinge.x, hinge.y, Math.hypot(second.x, second.y) * scale, 0, 2 * Math.PI); ctx.stroke();
        } else {
          ctx.beginPath();
          for (let i = 0; i <= 160; i += 1) {
            const sample = retroState(planet, years - history / 2 + history * i / 160, phase, model);
            const vector = outer ? sample.outer : { x: -sample.earth.x, y: -sample.earth.y };
            const p = map(vector);
            if (!i) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      if ($('retro-show-trail').checked) {
        ctx.save(); ctx.strokeStyle = 'rgba(16,130,95,.55)'; ctx.lineWidth = 2.5; ctx.beginPath();
        for (let i = 0; i <= 180; i += 1) {
          const sample = retroState(planet, years - history / 2 + history * i / 180, phase, model);
          const p = map(sample.relative);
          if (!i) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke(); ctx.restore();
      }
      drawArrow(ctx, center.x, center.y, hinge.x, hinge.y, '#397ab1');
      drawArrow(ctx, hinge.x, hinge.y, result.x, result.y, '#dc7557');
      if ($('retro-show-sight').checked) drawArrow(ctx, center.x, center.y, result.x, result.y, '#168a6b');
      for (const [point, radius, color] of [[center, 8, '#397ab1'], [hinge, 5, '#dc7557'], [result, 8, planet.color]]) {
        ctx.fillStyle = color; ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, 2 * Math.PI); ctx.fill();
      }
      drawSceneLabel(ctx, center.x - 26, center.y + 25, '地球', 'center');
      drawSceneLabel(ctx, result.x + 18, result.y - 35, planet.name);
      if (!compact) {
        const x = w * .57;
        drawSceneLabel(ctx, x, 62, '藍：第一個旋轉向量');
        drawSceneLabel(ctx, x, 94, '橘：第二個旋轉向量');
        drawSceneLabel(ctx, x, 126, '綠：地球看到的合成位置');
        drawSceneLabel(ctx, x, 174, model === 'circle' ? '圓軌道時，兩個等速圓可精確合成同一視位置。' : '橢圓與變速時，固定等速本輪不再精確。');
        drawSceneLabel(ctx, x, 208, '這是座標分解，不是完整的托勒密歷史模型。');
      }
    }

    function drawRetrograde() {
      const canvas = $('retrograde-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      clearCanvas(ctx, w, h);
      const planet = retroPlanets[$('retro-planet').value];
      const model = $('retro-orbit-model').value;
      const view = $('retro-view').value;
      const phaseDeg = number('retro-phase');
      const phase = phaseDeg * Math.PI / 180;
      const history = number('retro-history');
      const synodicPeriod = 1 / Math.abs(1 / planet.period - 1);
      const eventWindow = Math.min(history, synodicPeriod * .9);
      const years = positiveModulo(time * .2 + eventWindow / 2, eventWindow) - eventWindow / 2;
      const state = retroState(planet, years, phase, model);
      const angularRate = retroAngularRate(planet, years, phase, model);
      const retrograde = angularRate < 0;
      const angleDeg = state.angle * 180 / Math.PI;
      const compact = w < 680;

      setText('retro-phase-out', `${phaseDeg.toFixed(0)}°`);
      setText('retro-history-out', `${history.toFixed(2)} 年`);
      setText('retro-speed-out', `${number('retro-speed').toFixed(2)}x`);
      $('retro-time').value = Math.min(100, Math.round((years / eventWindow + .5) * 100));
      setText('retro-time-out', `${years >= 0 ? '+' : ''}${years.toFixed(2)} 年`);
      const innerPlanet = planet.type === 'inner';
      $('retro-planet-badge').innerHTML = `觀測${planet.name}<small>${innerPlanet ? '內' : '外'}行星公轉週期 ${planet.period.toFixed(2)} 年</small>`;
      $('retro-motion').classList.toggle('warning', retrograde);
      $('retro-motion').innerHTML = retrograde
        ? '目前：逆行<small>視黃經正在減少</small>'
        : '目前：順行<small>視黃經正在增加</small>';
      $('retro-angle').innerHTML = `視黃經 = ${angleDeg.toFixed(1)}°<small>角速度 ${angularRate.toFixed(2)} rad/年</small>`;
      $('retro-model').innerHTML = model === 'kepler'
        ? `克卜勒橢圓：e = ${planet.e.toFixed(3)}<small>太陽在焦點；等時間不等距</small>`
        : `${view === 'geocentric' ? '地心本輪分解' : '等速圓軌道'}<small>${view === 'geocentric' ? '兩個旋轉向量合成地球到行星的視線' : innerPlanet ? `${planet.name}在內合附近追越地球` : `地球在衝附近追越${planet.name}`}</small>`;

      const topBottom = h * .61;
      if (view === 'geocentric') {
        drawGeocentricRetrograde(ctx, w, topBottom, planet, model, years, phase, history, state, compact);
      } else {
      const orbitCenter = { x: w * (compact ? .5 : .29), y: topBottom * .55 };
      const maxA = Math.max(1, planet.a * (1 + (model === 'kepler' ? planet.e : 0)));
      const orbitScale = Math.min(w * (compact ? .40 : .235), topBottom * .36) / maxA;
      const orbitMap = point => ({ x: orbitCenter.x + point.x * orbitScale, y: orbitCenter.y - point.y * orbitScale });
      drawCenteredText(ctx, innerPlanet ? `${planet.name}追越地球（內合附近）` : `地球追越${planet.name}（衝附近）`, orbitCenter.x, 26, '#1f2933', compact ? 12 : 15);
      if ($('retro-show-orbits').checked) {
        drawOrbitPath(ctx, orbitCenter, orbitScale, earthOrbit, model, 'rgba(37,99,235,.42)', [5, 5]);
        drawOrbitPath(ctx, orbitCenter, orbitScale, planet, model, 'rgba(190,18,60,.42)', [7, 6]);
      }

      if ($('retro-show-trail').checked) {
        for (let i = 0; i <= 10; i += 1) {
          const sampleTime = years - history / 2 + history * i / 10;
          const sample = retroState(planet, sampleTime, phase, model);
          const ePoint = orbitMap(sample.earth);
          const pPoint = orbitMap(sample.outer);
          ctx.fillStyle = 'rgba(37,99,235,.32)';
          ctx.beginPath();
          ctx.arc(ePoint.x, ePoint.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(190,18,60,.42)';
          ctx.beginPath();
          ctx.arc(pPoint.x, pPoint.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const earthPoint = orbitMap(state.earth);
      const planetPoint = orbitMap(state.outer);
      ctx.save();
      ctx.fillStyle = css('--orange');
      ctx.beginPath();
      ctx.arc(orbitCenter.x, orbitCenter.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css('--blue');
      ctx.beginPath();
      ctx.arc(earthPoint.x, earthPoint.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = planet.color;
      ctx.beginPath();
      ctx.arc(planetPoint.x, planetPoint.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawCenteredText(ctx, '太陽（焦點）', orbitCenter.x, orbitCenter.y + 23, css('--orange'), compact ? 10 : 13);
      drawCenteredText(ctx, '地球', earthPoint.x - (compact ? 15 : 10), earthPoint.y + (Math.hypot(earthPoint.x - orbitCenter.x, earthPoint.y - orbitCenter.y) < 60 ? -20 : 23), css('--blue'), compact ? 11 : 14);
      drawCenteredText(ctx, planet.name, planetPoint.x + (compact ? 15 : 10), planetPoint.y - 15, planet.color, compact ? 11 : 14);
      if ($('retro-show-sight').checked) {
        drawLabeledArrow(ctx, earthPoint, planetPoint, css('--green'), '');
      }

      // Three snapshots make the changing line of sight explicit before showing the sky trail.
      if (!compact) {
        const panelX = w * .58;
        const panelY = 52;
        const panelW = w * .38;
        const panelH = topBottom - 76;
        ctx.save();
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.roundRect(panelX, panelY, panelW, panelH, 8);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawCenteredText(ctx, '把地球固定：比較三個等時間的視線', panelX + panelW / 2, panelY + 25, '#334155', 14);
        const deltaTime = Math.min(history * .20, synodicPeriod * .16);
        const snapshots = [
          { t: years - deltaTime, label: '① 稍早', color: '#64748b' },
          { t: years, label: '② 現在', color: css('--orange') },
          { t: years + deltaTime, label: '③ 稍後', color: css('--blue') }
        ];
        ctx.save();
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'center';
        snapshots.forEach((item, index) => {
          ctx.fillStyle = item.color;
          ctx.fillText(item.label, panelX + panelW * (.22 + index * .28), panelY + 62);
        });
        ctx.restore();
        const angles = snapshots.map(item => retroState(planet, item.t, phase, model).angle);
        const maxDelta = Math.max(.04, ...angles.map(angle => Math.abs(signedAngleDelta(angle, state.angle))));
        const fanOrigin = { x: panelX + panelW * .50, y: panelY + panelH * .80 };
        ctx.fillStyle = css('--blue');
        ctx.beginPath();
        ctx.arc(fanOrigin.x, fanOrigin.y, 7, 0, Math.PI * 2);
        ctx.fill();
        drawSceneLabel(ctx, fanOrigin.x + 12, fanOrigin.y + 8, '地球');
        snapshots.forEach((item, index) => {
          const displayAngle = -Math.PI / 2 + signedAngleDelta(angles[index], state.angle) / maxDelta * .55;
          const end = { x: fanOrigin.x + Math.cos(displayAngle) * panelH * .48, y: fanOrigin.y + Math.sin(displayAngle) * panelH * .48 };
          drawLabeledArrow(ctx, fanOrigin, end, item.color, '', 2.8);
        });
        drawCenteredText(ctx, '視線夾角為了看清楚已放大', panelX + panelW / 2, panelY + panelH - 8, '#64748b', 11);
      }

      }
      const skyLeft = 22;
      const skyRight = w - 22;
      const skyTop = topBottom + 34;
      const skyBottom = h - 22;
      const skyPlotBottom = skyBottom - 28;
      const skyMidY = (skyTop + skyPlotBottom) / 2 + 8;
      const reference = retroState(planet, 0, phase, model);
      const referenceSamples = [];
      for (let i = 0; i <= 200; i += 1) {
        const sampleTime = -eventWindow / 2 + eventWindow * i / 200;
        const sample = retroState(planet, sampleTime, phase, model);
        referenceSamples.push(Math.abs(signedAngleDelta(sample.angle, reference.angle)));
      }
      const longitudeSpan = Math.max(.07, ...referenceSamples) * 1.14;
      const samples = [];
      for (let i = 0; i <= 220; i += 1) {
        const sampleTime = -eventWindow / 2 + eventWindow * i / 220;
        const sample = retroState(planet, sampleTime, phase, model);
        samples.push({
          time: sampleTime,
          longitude: signedAngleDelta(sample.angle, reference.angle),
          latitude: sample.latitude,
          retro: retroAngularRate(planet, sampleTime, phase, model) < 0
        });
      }
      const latitudeSpan = Math.max(.003, ...samples.map(sample => Math.abs(sample.latitude))) * 1.18;
      // Drawn as the sky looks when facing south from the northern hemisphere: east on the left,
      // so eastward (prograde) motion runs right-to-left.
      const skyX = longitude => (skyLeft + skyRight) / 2 - longitude / longitudeSpan * (skyRight - skyLeft) * .45;
      const skyY = latitude => skyMidY - latitude / latitudeSpan * (skyPlotBottom - skyTop) * .31;
      ctx.save();
      const skyGradient = ctx.createLinearGradient(0, skyTop, 0, skyBottom);
      skyGradient.addColorStop(0, '#071526');
      skyGradient.addColorStop(1, '#0f2740');
      ctx.fillStyle = skyGradient;
      ctx.strokeStyle = '#29465f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(skyLeft, skyTop, skyRight - skyLeft, skyBottom - skyTop, 8);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 64; i += 1) {
        const sx = skyLeft + 12 + ((i * 83) % Math.max(20, skyRight - skyLeft - 24));
        const sy = skyTop + 12 + ((i * 47 + i * i * 3) % Math.max(20, skyPlotBottom - skyTop - 24));
        const size = i % 9 === 0 ? 1.8 : 1;
        ctx.fillStyle = i % 7 === 0 ? '#fde68a' : 'rgba(255,255,255,.75)';
        ctx.beginPath();
        ctx.arc(sx, sy, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(148,163,184,.38)';
      ctx.beginPath();
      ctx.moveTo(skyLeft + 10, skyMidY);
      ctx.lineTo(skyRight - 10, skyMidY);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(skyLeft + 1, skyTop + 1, skyRight - skyLeft - 2, skyBottom - skyTop - 2);
      ctx.clip();
      if ($('retro-show-trail').checked) {
        for (let i = 1; i < samples.length; i += 1) {
          ctx.strokeStyle = samples[i].retro ? '#fb7185' : '#4ade80';
          ctx.lineWidth = samples[i].retro ? 4.4 : 3;
          ctx.beginPath();
          ctx.moveTo(skyX(samples[i - 1].longitude), skyY(samples[i - 1].latitude));
          ctx.lineTo(skyX(samples[i].longitude), skyY(samples[i].latitude));
          ctx.stroke();
          if (i % 22 === 0) {
            ctx.fillStyle = samples[i].retro ? '#fb7185' : '#86efac';
            ctx.beginPath();
            ctx.arc(skyX(samples[i].longitude), skyY(samples[i].latitude), 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      const currentX = skyX(signedAngleDelta(state.angle, reference.angle));
      const currentY = skyY(state.latitude);
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = planet.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(currentX, currentY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      drawCenteredText(ctx, compact ? `星空上的${planet.name}軌跡（左東右西，黃緯放大）` : `固定星空上的${planet.name}軌跡（面向南方：左東右西；上下黃緯已放大）`, w / 2, skyTop - 12, '#334155', compact ? 11 : 14);
      ctx.save();
      ctx.fillStyle = 'rgba(3, 16, 30, .85)';
      ctx.fillRect(skyLeft + 2, skyPlotBottom, skyRight - skyLeft - 4, skyBottom - skyPlotBottom - 2);
      ctx.font = `700 ${compact ? 10 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      [[compact ? '← 順行' : '綠：順行（向東）←', '#86efac'], [compact ? '逆行 →' : '紅：逆行（向西）→', '#fb7185'], ['○ 現在', '#ffffff']].forEach(([label, color], index) => {
        ctx.fillStyle = color;
        ctx.fillText(label, skyLeft + (skyRight - skyLeft) * (.17 + index * .33), skyBottom - 9);
      });
      ctx.restore();
    }

    function clampValue(value, min, max) {
      return Math.max(min, Math.min(max, value));
    }

    function pointOnSegment(a, b, ratio) {
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio
      };
    }

    function drawMovingParticles(ctx, a, b, count, phase, color, alpha = 1, radius = 3.5) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.globalAlpha = alpha;
      for (let i = 0; i < count; i += 1) {
        const ratio = ((i / count + phase) % 1 + 1) % 1;
        const point = pointOnSegment(a, b, ratio);
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawBeamSegment(ctx, a, b, color, energy, width = 4) {
      const alpha = clampValue(0.16 + energy * 0.84, 0.08, 1);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha * .16;
      ctx.lineWidth = width + 13;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1.4, width * (.35 + .65 * Math.sqrt(energy)));
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    function drawWavefrontSet(ctx, a, b, refractiveIndex, phase, color, alpha) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 10) return;
      const ux = dx / length;
      const uy = dy / length;
      const spacing = 48 / refractiveIndex;
      const offset = ((phase * spacing) % spacing + spacing) % spacing;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.35;
      ctx.globalAlpha = alpha;
      for (let distance = offset; distance < length; distance += spacing) {
        const x = a.x + ux * distance;
        const y = a.y + uy * distance;
        const nx = -uy * 13;
        const ny = ux * 13;
        ctx.beginPath();
        ctx.moveTo(x - nx, y - ny);
        ctx.lineTo(x + nx, y + ny);
        ctx.stroke();
      }
      ctx.restore();
    }

    function refractionState() {
      const n1 = number('ref-n1');
      const n2 = number('ref-n2');
      const theta1 = number('ref-angle') * Math.PI / 180;
      const sinTheta2 = n1 * Math.sin(theta1) / n2;
      const tir = sinTheta2 > 1;
      const theta2 = tir ? Math.PI / 2 : Math.asin(clampValue(sinTheta2, -1, 1));
      const cos1 = Math.cos(theta1);
      const cos2 = Math.cos(theta2);
      let reflectance = 1;
      if (!tir) {
        const rs = (n1 * cos1 - n2 * cos2) / (n1 * cos1 + n2 * cos2);
        const rp = (n1 * cos2 - n2 * cos1) / (n1 * cos2 + n2 * cos1);
        reflectance = (rs * rs + rp * rp) / 2;
      }
      const critical = n1 > n2 ? Math.asin(n2 / n1) : null;
      return { n1, n2, theta1, theta2, tir, reflectance, transmittance: 1 - reflectance, critical };
    }

    function drawAngleArc(ctx, center, radius, from, to, color, label) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, from, to, to < from);
      ctx.stroke();
      const mid = (from + to) / 2;
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, center.x + Math.cos(mid) * (radius + 16), center.y + Math.sin(mid) * (radius + 16));
      ctx.restore();
    }

    function drawFiberInset(ctx, w, h, phase) {
      const boxW = Math.min(250, w * .29);
      const boxH = 88;
      const left = w - boxW - 18;
      const top = h - boxH - 18;
      ctx.save();
      ctx.fillStyle = 'rgba(5,18,35,.9)';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(left, top, boxW, boxH, 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(147,197,253,.75)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(left + 14, top + 24);
      ctx.bezierCurveTo(left + boxW * .34, top + 8, left + boxW * .62, top + 78, left + boxW - 14, top + 47);
      ctx.stroke();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([15, 11]);
      ctx.lineDashOffset = -phase * 30;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#dbeafe';
      ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('光纖：反覆全反射把光留在芯層', left + 13, top + boxH - 10);
      ctx.restore();
    }

    function drawRefraction() {
      const canvas = $('refraction-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const state = refractionState();
      const interfaceY = h * .51;
      const origin = { x: w * .49, y: interfaceY };
      const rayLength = Math.min(w * .39, h * .42);
      const incidentStart = {
        x: origin.x - Math.sin(state.theta1) * rayLength,
        y: origin.y - Math.cos(state.theta1) * rayLength
      };
      const reflectedEnd = {
        x: origin.x + Math.sin(state.theta1) * rayLength,
        y: origin.y - Math.cos(state.theta1) * rayLength
      };
      const refractedEnd = {
        x: origin.x + Math.sin(state.theta2) * rayLength,
        y: origin.y + Math.cos(state.theta2) * rayLength
      };

      const upper = ctx.createLinearGradient(0, 0, 0, interfaceY);
      upper.addColorStop(0, '#eff8ff');
      upper.addColorStop(1, `rgba(191,219,254,${.18 + (state.n1 - 1) * .35})`);
      ctx.fillStyle = upper;
      ctx.fillRect(0, 0, w, interfaceY);
      const lower = ctx.createLinearGradient(0, interfaceY, 0, h);
      lower.addColorStop(0, `rgba(165,243,252,${.15 + (state.n2 - 1) * .4})`);
      lower.addColorStop(1, '#e7f5f2');
      ctx.fillStyle = lower;
      ctx.fillRect(0, interfaceY, w, h - interfaceY);
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, interfaceY);
      ctx.lineTo(w, interfaceY);
      ctx.stroke();
      drawSceneLabel(ctx, 18, 16, `介質 1｜n₁=${state.n1.toFixed(2)}｜v=c/n₁`);
      drawSceneLabel(ctx, 18, interfaceY + 16, `介質 2｜n₂=${state.n2.toFixed(2)}｜v=c/n₂`);

      if ($('ref-show-angles').checked) {
        ctx.save();
        ctx.strokeStyle = 'rgba(124,58,237,.68)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(origin.x, 25);
        ctx.lineTo(origin.x, h - 25);
        ctx.stroke();
        ctx.restore();
        drawAngleArc(ctx, origin, 55, -Math.PI / 2 - state.theta1, -Math.PI / 2, '#7c3aed', `θ₁ ${Math.round(state.theta1 * 180 / Math.PI)}°`);
        if (!state.tir) drawAngleArc(ctx, origin, 58, Math.PI / 2 - state.theta2, Math.PI / 2, '#15803d', `θ₂ ${Math.round(state.theta2 * 180 / Math.PI)}°`);
      }

      drawBeamSegment(ctx, incidentStart, origin, '#2563eb', 1, 4.5);
      drawBeamSegment(ctx, origin, reflectedEnd, '#ea580c', state.reflectance, 4.5);
      if (!state.tir) drawBeamSegment(ctx, origin, refractedEnd, '#15803d', state.transmittance, 4.5);
      else {
        const glow = ctx.createRadialGradient(origin.x, interfaceY, 2, origin.x, interfaceY, 75);
        glow.addColorStop(0, 'rgba(34,211,238,.34)');
        glow.addColorStop(1, 'rgba(34,211,238,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(origin.x - 90, interfaceY - 16, 180, 85);
      }

      // Frequency is the same on both sides; only the spacing (wavelength) shrinks by n,
      // so the fronts move at speed ∝ 1/n. The outgoing sets start with the phase the
      // incident wave has at the interface, so fronts stay continuous across it.
      const wavePhase1 = time * 2.4;
      const incidentLength = Math.hypot(origin.x - incidentStart.x, origin.y - incidentStart.y);
      const wavePhaseOut = wavePhase1 - incidentLength / (48 / state.n1);
      if ($('ref-show-wavefronts').checked) {
        drawWavefrontSet(ctx, incidentStart, origin, state.n1, wavePhase1, '#1d4ed8', .42);
        drawWavefrontSet(ctx, origin, reflectedEnd, state.n1, wavePhaseOut, '#c2410c', .22 + state.reflectance * .5);
        if (!state.tir) drawWavefrontSet(ctx, origin, refractedEnd, state.n2, wavePhaseOut, '#047857', .25 + state.transmittance * .35);
      }
      if ($('ref-show-particles').checked) {
        drawMovingParticles(ctx, incidentStart, origin, 9, time * .24 / state.n1, '#93c5fd', 1, 3.6);
        drawMovingParticles(ctx, origin, reflectedEnd, 7, time * .24 / state.n1, '#fdba74', .3 + .7 * state.reflectance, 3.4);
        if (!state.tir) drawMovingParticles(ctx, origin, refractedEnd, 9, time * .24 / state.n2, '#86efac', .35 + .65 * state.transmittance, 3.6);
      }

      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f766e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      if (state.tir && $('ref-show-fiber').checked) drawFiberInset(ctx, w, h, time);

      const angleDeg = state.theta1 * 180 / Math.PI;
      const theta2Deg = state.theta2 * 180 / Math.PI;
      const critDeg = state.critical ? state.critical * 180 / Math.PI : null;
      setText('ref-n1-out', state.n1.toFixed(2));
      setText('ref-n2-out', state.n2.toFixed(2));
      setText('ref-angle-out', `${angleDeg.toFixed(1)}°`);
      setText('ref-play-speed-out', `${number('ref-play-speed').toFixed(2)}x`);
      $('ref-angles').innerHTML = state.tir
        ? `${math('\\theta_1')} = ${angleDeg.toFixed(1)}°；無折射角<small>${math('\\theta_c')} = ${critDeg.toFixed(1)}°，目前已超過臨界角</small>`
        : `${math('\\theta_1')} = ${angleDeg.toFixed(1)}°；${math('\\theta_2')} = ${theta2Deg.toFixed(1)}°<small>${math('n_1\\sin\\theta_1=n_2\\sin\\theta_2')}</small>`;
      $('ref-speed').innerHTML = `${math('v_2/v_1')} = ${(state.n1 / state.n2).toFixed(2)}<small>${math('\\lambda_2/\\lambda_1')} 同樣為 ${(state.n1 / state.n2).toFixed(2)}；頻率不變</small>`;
      $('ref-energy').innerHTML = state.tir
        ? '反射 100%｜透射 0%<small>理想介面忽略吸收；下方只剩倏逝場</small>'
        : `反射 ${(state.reflectance * 100).toFixed(1)}%｜透射 ${(state.transmittance * 100).toFixed(1)}%<small>線條亮度依 Fresnel 比例呈現</small>`;
      if (state.tir) $('ref-status').innerHTML = `全反射<small>${math('n_1>n_2')} 且 ${math('\\theta_1>\\theta_c')}=${critDeg.toFixed(1)}°</small>`;
      else if (state.critical && Math.abs(angleDeg - critDeg) < .5) $('ref-status').innerHTML = `接近臨界角<small>折射光沿著介面前進</small>`;
      else if (state.n2 > state.n1) $('ref-status').innerHTML = '向法線偏折<small>進入高折射率介質，速度與波長變小</small>';
      else if (state.n2 < state.n1) $('ref-status').innerHTML = '離法線偏折<small>進入低折射率介質，速度與波長變大</small>';
      else $('ref-status').innerHTML = '不偏折<small>兩側折射率相同，但仍沿原方向前進</small>';
    }

    function wavelengthRgb(transmission) {
      const sum = transmission.red + transmission.green + transmission.blue || 1;
      const scale = 255 / Math.max(transmission.red, transmission.green, transmission.blue, .01);
      return `rgb(${Math.round(transmission.red * scale)},${Math.round(transmission.green * scale)},${Math.round(transmission.blue * scale)})`;
    }

    function atmosphericRefractionArcmin(elevation, density) {
      const safeElevation = Math.max(.5, elevation);
      const corrected = safeElevation + 10.3 / (safeElevation + 5.11);
      return density * 1.02 / Math.tan(corrected * Math.PI / 180);
    }

    function rayBoundaryPoint(observer, angle, rect) {
      const cos = Math.max(.001, Math.cos(angle));
      const sin = Math.max(.001, Math.sin(angle));
      const toLeft = (observer.x - rect.x - 16) / cos;
      const toTop = (observer.y - rect.y - 18) / sin;
      const distance = Math.min(toLeft, toTop);
      return { x: observer.x - cos * distance, y: observer.y - sin * distance };
    }

    function cubicPoint(p0, p1, p2, p3, t) {
      const u = 1 - t;
      return {
        x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
        y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
      };
    }

    function drawStarShape(ctx, x, y, outer, inner, color, alpha = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = color;
      ctx.shadowBlur = outer * 1.8;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? outer : inner;
        const angle = -Math.PI / 2 + i * Math.PI / 5;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    function scintillationSample(t, elevation, turbulence) {
      const airMass = Math.min(7, 1 / (Math.sin(elevation * Math.PI / 180) + .08));
      const scale = 1.35 * turbulence * (6 + airMass * 3.1);
      const kicks = [
        Math.sin(t * 3.3) * .62,
        Math.sin(t * 5.7 + 1.3) * .30,
        Math.sin(t * 8.1 + .4) * .16,
        Math.sin(t * 4.1 + 2.1) * .19
      ].map(value => value * scale);
      const offset = kicks.reduce((sum, value) => sum + value, 0);
      const focus = Math.max(.45, Math.min(1.9, 1 + turbulence * Math.sqrt(airMass) *
        (.28 * Math.sin(t * 2.7 + .8) + .16 * Math.sin(t * 4.9 + 1.9))));
      let light = 0;
      let totalWeight = 0;
      for (let i = -4; i <= 4; i += 1) {
        const rayOffset = i * 4.6;
        const weight = Math.exp(-.5 * Math.pow(rayOffset / 10, 2));
        const pupilDistance = Math.abs(offset + rayOffset * .45 * focus);
        light += weight / (1 + Math.exp((pupilDistance - 17) / 2.5));
        totalWeight += weight;
      }
      return { kicks, offset, focus, light: light / totalWeight };
    }

    // A planet shows a small disc, so its light reaches us along many paths that
    // twinkle independently; averaging them smooths the brightness.
    function planetScintillation(t, elevation, turbulence) {
      const parts = 12;
      let light = 0;
      for (let k = 0; k < parts; k += 1) {
        light += scintillationSample(t * (1 + k * .037) + k * 7.31, elevation, turbulence).light;
      }
      return light / parts;
    }

    function drawScintillationModel(ctx, w, h, elevation, density, turbulence) {
      const compact = w < 720;
      const scene = { x: 12, y: 12, w: compact ? w - 24 : w * .64 - 16, h: compact ? h * .57 : h - 24 };
      const graph = compact ? { x: 12, y: h * .60, w: w - 24, h: h * .37 - 12 }
        : { x: w * .66, y: 12, w: w * .34 - 12, h: h - 24 };
      const sample = scintillationSample(time, elevation, turbulence);
      const brightness = sample.light;
      const threshold = .12;
      ctx.fillStyle = '#07111e'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38556b'; ctx.lineWidth = 1;
      ctx.strokeRect(scene.x, scene.y, scene.w, scene.h);
      ctx.strokeRect(graph.x, graph.y, graph.w, graph.h);
      const star = { x: scene.x + scene.w * .12, y: scene.y + scene.h * .49 };
      const pupil = { x: scene.x + scene.w * .84, y: star.y };
      const rayScale = compact ? 13 / 17 : 1;
      const atmosphereX = scene.x + scene.w * .42;
      const layerXs = Array.from({ length: 4 }, (_, i) => atmosphereX + (i + .5) * scene.w * .072);
      if ($('scatter-show-layers').checked) {
        const airTop = scene.y + 28;
        const airHeight = scene.h - 56;
        const airWidth = scene.w * .35;
        ctx.fillStyle = 'rgba(56,189,248,.18)';
        ctx.fillRect(atmosphereX, airTop, airWidth, airHeight);
        ctx.save();
        ctx.beginPath(); ctx.rect(atmosphereX, airTop, airWidth, airHeight); ctx.clip();
        layerXs.forEach((baseX, i) => {
          for (let j = 0; j < 3; j += 1) {
            const drift = positiveModulo(time * (18 + i * 3) * turbulence + j * airWidth / 3 + i * 37, airWidth + 100) - 50;
            const eddyX = atmosphereX + drift;
            const eddyY = airTop + airHeight * (.18 + j * .30) + sample.kicks[i] * .55;
            const halo = ctx.createRadialGradient(eddyX, eddyY, 2, eddyX, eddyY, compact ? 34 : 58);
            halo.addColorStop(0, 'rgba(125,211,252,.40)');
            halo.addColorStop(1, 'rgba(125,211,252,0)');
            ctx.fillStyle = halo;
            ctx.beginPath(); ctx.arc(eddyX, eddyY, compact ? 34 : 58, 0, 2 * Math.PI); ctx.fill();
          }
          ctx.strokeStyle = `rgba(125,211,252,${.58 + .12 * Math.min(1, turbulence)})`;
          ctx.lineWidth = compact ? 2.5 : 3.2;
          ctx.beginPath();
          for (let y = scene.y + 30; y <= scene.y + scene.h - 30; y += 4) {
            const x = baseX + sample.kicks[i] * .7 + (compact ? 13 : 23) * turbulence * Math.sin(y * .038 + time * (1.4 + i * .3) * turbulence + i * .7);
            if (y === scene.y + 30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        });
        for (let i = 0; i < 38; i += 1) {
          const x = atmosphereX + positiveModulo(i * 23 + time * turbulence * (13 + i % 4 * 3), scene.w * .35);
          const y = scene.y + 36 + positiveModulo(i * 47, scene.h - 72);
          ctx.fillStyle = `rgba(173,223,238,${.24 + .22 * (1 + Math.sin(time * 2.8 * turbulence + i)) / 2})`;
          ctx.beginPath(); ctx.arc(x, y, i % 5 === 0 ? 2.2 : 1.2, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('固定星點', star.x - 20, scene.y + 29);
      ctx.fillText('擾動空氣', atmosphereX, scene.y + 29);
      ctx.fillText('固定瞳孔', pupil.x - 32, compact ? pupil.y + 56 : scene.y + 29);
      if ($('scatter-show-layers').checked) {
        ctx.strokeStyle = '#93c5dc'; ctx.lineWidth = 2;
        const arrowY = scene.y + scene.h - (compact ? 112 : 84);
        const arrowX = atmosphereX + positiveModulo(time * 23 * turbulence, scene.w * .19);
        ctx.beginPath(); ctx.moveTo(arrowX, arrowY); ctx.lineTo(arrowX + (compact ? 28 : 42), arrowY);
        ctx.lineTo(arrowX + (compact ? 21 : 32), arrowY - 6);
        ctx.moveTo(arrowX + (compact ? 28 : 42), arrowY); ctx.lineTo(arrowX + (compact ? 21 : 32), arrowY + 6); ctx.stroke();
        ctx.fillStyle = '#a9d8e8'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('氣流移動', atmosphereX, arrowY + 19);
      }
      drawStarShape(ctx, star.x, star.y, 11, 4, '#f8fafc', 1);
      const aperture = 17 * rayScale;
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(pupil.x, pupil.y, aperture, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(pupil.x + aperture + 3, pupil.y - 22);
      ctx.lineTo(pupil.x + aperture + 3, pupil.y + 22); ctx.stroke();
      const rayCount = 9;
      for (let i = 0; i < rayCount; i += 1) {
        const rayOffset = (i - 4) * 4.6 * rayScale;
        const endY = pupil.y + rayScale * sample.offset + rayOffset * .45 * sample.focus;
        const hit = Math.abs(endY - pupil.y) < aperture;
        const rayStartX = star.x + 12;
        const rayY = x => {
          const fraction = (x - rayStartX) / (pupil.x - rayStartX);
          return star.y + rayOffset * .4 + rayOffset * .05 * fraction
            + rayOffset * .45 * (sample.focus - 1) * fraction
            + rayScale * sample.kicks.reduce((sum, kick, index) => sum + kick * Math.max(0, Math.min(1, (x - layerXs[index]) / (pupil.x - layerXs[index]))), 0);
        };
        if ($('scatter-show-rays').checked) {
          ctx.strokeStyle = hit ? 'rgba(250,204,21,.72)' : 'rgba(148,163,184,.38)';
          ctx.lineWidth = hit ? 2 : 1.2;
          ctx.beginPath(); ctx.moveTo(rayStartX, rayY(rayStartX));
          for (let step = 1; step <= 48; step += 1) {
            const x = rayStartX + (pupil.x - rayStartX) * step / 48;
            ctx.lineTo(x, rayY(x));
          }
          ctx.stroke();
        }
        if ($('scatter-show-packets').checked) {
          const phase = (time * .27 + i / rayCount) % 1;
          const px = rayStartX + (pupil.x - rayStartX) * phase;
          const py = rayY(px);
          ctx.fillStyle = hit ? '#fde68a' : '#94a3b8';
          ctx.beginPath(); ctx.arc(px, py, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (brightness >= threshold) {
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath(); ctx.arc(pupil.x + aperture + 13, pupil.y, 4 + brightness * 7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('光束中心偏移（圖上放大）', scene.x + 14, scene.y + scene.h - 42);
      ctx.fillText('灰線未進瞳孔；黃線進入', scene.x + 14, scene.y + scene.h - 20);

      const gx = graph.x + 18, gy = graph.y + (compact ? 70 : 120);
      const gw = graph.w - 36, gh = compact ? graph.h - 95 : graph.h * .38;
      ctx.fillStyle = '#e2e8f0'; ctx.font = '700 14px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('固定瞳孔的相對進光量', gx, graph.y + 28);
      ctx.font = '800 24px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = brightness < threshold ? '#fb7185' : '#fde68a';
      ctx.fillText((brightness * 100).toFixed(0) + '%', gx, graph.y + 58);
      ctx.strokeStyle = '#475569'; ctx.strokeRect(gx, gy, gw, gh);
      ctx.strokeStyle = '#fb7185'; ctx.setLineDash([4, 4]);
      const thresholdY = gy + gh * (1 - threshold);
      ctx.beginPath(); ctx.moveTo(gx, thresholdY); ctx.lineTo(gx + gw, thresholdY); ctx.stroke();
      ctx.setLineDash([]); ctx.strokeStyle = '#facc15'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 100; i += 1) {
        const value = scintillationSample(time - (100 - i) * .035, elevation, turbulence).light;
        const x = gx + gw * i / 100;
        const y = gy + (1 - value) * gh;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const showPlanet = $('scatter-show-planet').checked;
      const planetLight = showPlanet ? planetScintillation(time, elevation, turbulence) : 0;
      if (showPlanet) {
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 100; i += 1) {
          const value = planetScintillation(time - (100 - i) * .035, elevation, turbulence);
          const x = gx + gw * i / 100;
          const y = gy + (1 - value) * gh;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillStyle = '#facc15'; ctx.fillText('— 恆星（點光源）', gx + gw - 165, graph.y + 30);
        ctx.fillStyle = '#fb923c'; ctx.fillText('— 行星 ' + (planetLight * 100).toFixed(0) + '%（視圓面平均）', gx + gw - 165, graph.y + 48);
        ctx.fillStyle = '#fdba74';
        ctx.beginPath(); ctx.arc(pupil.x + aperture + 13, pupil.y + 34, 3 + planetLight * 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('行星', pupil.x + aperture + 26, pupil.y + 38);
      }
      ctx.fillStyle = '#fda4af'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('示意辨識門檻', gx, Math.min(graph.y + graph.h - 10, gy + gh + 18));
      if (!compact) {
        ctx.fillStyle = '#cbd5e1'; ctx.font = '600 12px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('星點位置固定；亮度會起伏', gx, gy + gh + 35);
        ctx.fillText('亂流偏折與聚焦使進光量改變', gx, gy + gh + 56);
        if (showPlanet) {
          ctx.fillStyle = '#fdba74';
          ctx.fillText('行星有小圓面：許多光路各自閃爍、', gx, gy + gh + 82);
          ctx.fillText('互相平均，所以亮度較穩定', gx, gy + gh + 101);
        }
      }
      const arcmin = atmosphericRefractionArcmin(elevation, density);
      setText('scatter-elevation-out', elevation.toFixed(0) + '°');
      setText('scatter-density-out', density.toFixed(2) + 'x');
      setText('scatter-speed-out', number('scatter-speed').toFixed(2) + 'x');
      setText('scatter-turbulence-out', turbulence.toFixed(2) + 'x');
      $('scatter-path').innerHTML = '星體高度 ' + elevation.toFixed(0) + '°<small>越低，大氣路徑越長</small>';
      $('scatter-blue').innerHTML = '平均折射約 ' + arcmin.toFixed(1) + '′<small>與快速閃爍是兩種效應</small>';
      $('scatter-direct').innerHTML = '進眼光量 ' + (brightness * 100).toFixed(0) + '%<small>教學相對值，非實測光度</small>';
      $('scatter-status').innerHTML = brightness < threshold
        ? '暫低於示意辨識門檻<small>微弱星點可能暫時看不見</small>'
        : '可見的星光<small>瞳孔位置與星體位置保持固定</small>';
    }

    function drawStarlightScintillation(ctx, w, h, elevation, density, turbulence) {
      return drawScintillationModel(ctx, w, h, elevation, density, turbulence);
    }

    function drawStormSky(ctx, w, h, elevation, density, turbulence) {
      const compact = w < 720;
      const airMass = Math.min(12, 1 / (Math.sin(elevation * Math.PI / 180) + .035));
      const direct = {
        red: Math.exp(-.16 * density * airMass * Math.pow(550 / 650, 4)),
        green: Math.exp(-.16 * density * airMass * Math.pow(550 / 530, 4)),
        blue: Math.exp(-.16 * density * airMass * Math.pow(550 / 450, 4))
      };
      const sky = { red: 1 - direct.red, green: 1 - direct.green, blue: 1 - direct.blue };
      const sunlightColor = wavelengthRgb(direct);
      const skylightColor = wavelengthRgb(sky);
      ctx.fillStyle = '#10202d'; ctx.fillRect(0, 0, w, h);
      const sun = { x: w * .15, y: h * .27 };
      const skyPoint = { x: w * .15, y: h * .66 };
      const cloudX = w * .42, cloudY = h * .20;
      const cloudW = w * (.25 + density * .035), cloudH = h * (.48 + density * .06);
      const eye = { x: w * .87, y: h * .48 };
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '700 ' + (compact ? 12 : 15) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('低角度直射光', 18, 34);
      ctx.fillText('周圍天空散射光', 18, h * .58);
      ctx.fillStyle = sunlightColor; ctx.beginPath();
      ctx.arc(sun.x, sun.y, compact ? 15 : 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = skylightColor; ctx.beginPath();
      ctx.arc(skyPoint.x, skyPoint.y, compact ? 13 : 20, 0, Math.PI * 2); ctx.fill();
      for (const [point, amounts] of [[sun, direct], [skyPoint, sky]]) {
        const barTop = point.y + (compact ? 25 : 32);
        const barX = compact ? 18 : 40;
        for (const [index, key, color] of [[0, 'red', '#fb6b66'], [1, 'green', '#68d69a'], [2, 'blue', '#61bbff']]) {
          const y = barTop + index * (compact ? 16 : 21);
          ctx.fillStyle = '#253c4a'; ctx.fillRect(barX, y, compact ? 70 : 110, 10);
          ctx.fillStyle = color; ctx.fillRect(barX, y, (compact ? 70 : 110) * amounts[key], 10);
        }
      }
      ctx.strokeStyle = sunlightColor; ctx.lineWidth = compact ? 5 : 9;
      ctx.beginPath(); ctx.moveTo(sun.x + 25, sun.y); ctx.lineTo(cloudX, cloudY + cloudH * .37); ctx.stroke();
      ctx.strokeStyle = skylightColor; ctx.lineWidth = compact ? 5 : 9;
      ctx.beginPath(); ctx.moveTo(skyPoint.x + 25, skyPoint.y); ctx.lineTo(cloudX, cloudY + cloudH * .65); ctx.stroke();
      const cloudGradient = ctx.createLinearGradient(cloudX, cloudY, cloudX, cloudY + cloudH);
      cloudGradient.addColorStop(0, '#d5dde2');
      cloudGradient.addColorStop(.5, '#667d87');
      cloudGradient.addColorStop(1, '#253944');
      ctx.fillStyle = cloudGradient;
      ctx.beginPath(); ctx.roundRect(cloudX, cloudY, cloudW, cloudH, 36); ctx.fill();
      for (let i = 0; i < 80; i += 1) {
        const x = cloudX + 12 + (i * 43 % Math.max(12, cloudW - 24));
        const y = cloudY + 12 + (i * 61 % Math.max(12, cloudH - 24));
        ctx.fillStyle = 'rgba(237,245,249,.24)';
        ctx.beginPath(); ctx.arc(x, y, 2 + i % 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#0b1723'; ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(eye.x, eye.y, compact ? 15 : 23, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1f3744'; ctx.font = '700 ' + (compact ? 11 : 13) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText(compact ? '厚雲' : '厚雲：多次散射與吸收', cloudX + 8, cloudY + 26);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('觀看方向', eye.x - 34, eye.y + 42);
      ctx.strokeStyle = '#94a3b8'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cloudX + cloudW, cloudY + cloudH * .5); ctx.lineTo(eye.x - 24, eye.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#cbd5e1'; ctx.font = '700 ' + (compact ? 11 : 14) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText(compact ? '雲色未定' : '實際雲色取決於雲內結構', compact ? eye.x - 39 : cloudX + cloudW + 5, eye.y - 22);
      const infoY = h * .79;
      ctx.fillStyle = '#172d3a'; ctx.fillRect(0, infoY - 13, w, h - infoY + 13);
      ctx.fillStyle = '#e2e8f0'; ctx.font = '700 ' + (compact ? 11 : 14) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('左側色條：直射剩餘／側向散射的紅綠藍比例', 18, infoY + 9);
      if (!compact) {
        for (const [x, color] of [[w * .14, '#e8a775'], [w * .21, '#5d9fe5'], [w * .32, '#a888c4'], [w * .64, '#69a98b']]) {
          ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, infoY + 48, 20, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.fillStyle = '#e2e8f0'; ctx.fillText('＋', w * .175 - 5, infoY + 53); ctx.fillText('→', w * .26 - 5, infoY + 53);
        ctx.font = '600 12px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('紫色晚霞：暖光、藍色天空光及氣膠可能共同作用', w * .08, infoY + 89);
        ctx.fillText('綠色暴風天空：可能與厚雲、冰水及照明有關；成因未有定論', w * .55, infoY + 89);
      } else {
        ctx.fillStyle = '#b9c9d3'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('紫色晚霞：暖光與藍色天空光可能共同作用', 18, infoY + 39);
        ctx.fillText('綠色暴風天空：成因尚無定論', 18, infoY + 63);
      }
      ctx.fillStyle = '#94a3b8'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText(compact ? '雲色不是龍捲風判據，也不能由此推算。' : '雲色不是龍捲風判據；不能從這張入射光示意圖直接推算雲色。', 18, h - 13);
      $('scatter-path').innerHTML = '太陽仰角 ' + elevation.toFixed(0) + '°<small>決定直射光的相對路徑</small>';
      $('scatter-blue').innerHTML = '雲量設定 ' + density.toFixed(2) + 'x<small>僅表示雲層示意厚度</small>';
      $('scatter-direct').innerHTML = '直射與天空光色不同<small>照明混合不等於雲色預報</small>';
      $('scatter-status').innerHTML = '綠／紫天色原因未定<small>不能當成龍捲風判據</small>';
      setText('scatter-elevation-out', elevation.toFixed(0) + '°');
      setText('scatter-density-out', density.toFixed(2) + 'x');
      setText('scatter-speed-out', number('scatter-speed').toFixed(2) + 'x');
      setText('scatter-turbulence-out', turbulence.toFixed(2) + 'x');
    }

    function scatteringState(elevation, density) {
      const rayleigh = $('scatter-type').value === 'rayleigh';
      const exponent = rayleigh ? 4 : .12;
      const airMass = Math.min(12, 1 / (Math.sin(elevation * Math.PI / 180) + .035));
      const depth = density * airMass * (rayleigh ? .10 : .20);
      const channels = [
        { key: 'red', label: '紅', wavelength: 650, color: '#fb6b66' },
        { key: 'green', label: '綠', wavelength: 530, color: '#68d69a' },
        { key: 'blue', label: '藍', wavelength: 450, color: '#61bbff' }
      ];
      const factor = channel => Math.pow(550 / channel.wavelength, exponent);
      const transmit = (channel, path) => Math.exp(-depth * factor(channel) * path);
      const direct = Object.fromEntries(channels.map(channel => [channel.key, transmit(channel, 1)]));
      // A near-horizon sky sample includes attenuation before and after one scattering event.
      const sky = Object.fromEntries(channels.map(channel => [channel.key,
        factor(channel) * transmit(channel, 1.0) * transmit(channel, .55)]));
      return { rayleigh, exponent, airMass, depth, channels, factor, transmit, direct, sky,
        directColor: wavelengthRgb(direct), skyColor: wavelengthRgb(sky) };
    }

    function setScatteringReadouts(state, elevation, density) {
      setText('scatter-elevation-out', elevation.toFixed(0) + '°');
      setText('scatter-density-out', density.toFixed(2) + 'x');
      setText('scatter-speed-out', number('scatter-speed').toFixed(2) + 'x');
      setText('scatter-turbulence-out', number('scatter-turbulence').toFixed(2) + 'x');
      setText('scatter-wavelength-out', number('scatter-wavelength').toFixed(0) + ' nm');
      $('scatter-path').innerHTML = `相對路徑 ${state.airMass.toFixed(1)}<small>太陽越低，穿過的大氣越長</small>`;
      $('scatter-blue').innerHTML = `藍／紅散射比 ${Math.pow(650 / 450, state.exponent).toFixed(1)}<small>${state.rayleigh ? '分子散射：散射強度約與頻率四次方成正比' : '霧滴近似：顏色選擇性較弱'}</small>`;
      $('scatter-direct').innerHTML = `直射剩餘：紅 ${Math.round(state.direct.red * 100)}%／綠 ${Math.round(state.direct.green * 100)}%／藍 ${Math.round(state.direct.blue * 100)}%<small>${state.rayleigh ? '較短波長更容易離開直射束' : '各色損失接近，直射變暗但不明顯偏色'}</small>`;
      $('scatter-status').innerHTML = elevation < 15 && state.rayleigh
        ? '近太陽天空與直射光轉暖<small>遠處的天空不一定同色</small>'
        : state.rayleigh ? '側向天空偏藍<small>不是藍光跑得比較快</small>'
          : '霧滴散射偏白<small>各色較接近</small>';
    }

    function drawMolecularScattering(ctx, w, h, state, density) {
      const compact = w < 720;
      const selected = number('scatter-wavelength');
      const rows = [
        { wavelength: 650, label: '紅光基準', y: h * .31, color: '#f87171' },
        { wavelength: selected, label: '可調波長', y: h * .65, color: `rgb(${visibleWavelengthRgb(selected).join(',')})` }
      ];
      const moleculeX = w * .49, left = compact ? 20 : 65, right = w * .91;
      ctx.fillStyle = '#071827'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e4edf2'; ctx.font = `700 ${compact ? 12 : 17}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(compact ? '同速光波進入空氣' : `兩束同速的光，遇到相同的${state.rayleigh ? '空氣分子' : '霧滴或懸浮微粒'}`, left, 32);
      rows.forEach((row, index) => {
        const strength = Math.pow(650 / row.wavelength, state.exponent);
        const probability = 1 - Math.exp(-.13 * density * strength);
        const visualLambda = 35 * row.wavelength / 650;
        const moleculeY = row.y;
        const glow = Math.min(1, .20 + probability * 1.8);
        ctx.fillStyle = '#dbe7ed'; ctx.font = `700 ${compact ? 12 : 15}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.fillText(`${row.label}  ${row.wavelength.toFixed(0)} nm`, left, moleculeY - (compact ? 76 : 91));
        ctx.strokeStyle = '#547181'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(left, moleculeY); ctx.lineTo(right, moleculeY); ctx.stroke();
        ctx.strokeStyle = row.color; ctx.lineWidth = compact ? 2 : 3;
        ctx.beginPath();
        for (let x = left; x <= moleculeX - 25; x += 2) {
          const y = moleculeY + 12 * Math.sin(2 * Math.PI * (x - time * 82) / visualLambda);
          if (x === left) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.globalAlpha = 1 - probability * .55;
        ctx.beginPath(); ctx.moveTo(moleculeX + 25, moleculeY); ctx.lineTo(right, moleculeY); ctx.stroke();
        ctx.globalAlpha = 1;
        if ($('scatter-show-packets').checked) {
          for (let i = 0; i < 6; i += 1) {
            const x = left + positiveModulo(time * 82 + i * (moleculeX - left) / 6, moleculeX - left);
            ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(x, moleculeY, 3, 0, Math.PI * 2); ctx.fill();
          }
        }
        ctx.save();
        ctx.shadowColor = row.color; ctx.shadowBlur = 12 + glow * 18;
        ctx.fillStyle = '#d8e8ec'; ctx.strokeStyle = '#8aaebb'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(moleculeX, moleculeY, compact ? 19 : 25, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        const electronX = moleculeX + 6 * Math.sin(2 * Math.PI * time * 82 / visualLambda);
        ctx.fillStyle = row.color; ctx.beginPath(); ctx.arc(electronX, moleculeY, 5, 0, 2 * Math.PI); ctx.fill();
        ctx.restore();
        if ($('scatter-show-rays').checked) {
          const spokes = Math.min(10, Math.max(2, Math.round(2 + probability * 14)));
          ctx.save(); ctx.strokeStyle = row.color; ctx.lineWidth = compact ? 2 : 2.5;
          ctx.globalAlpha = Math.min(.9, .23 + probability);
          for (let i = 0; i < spokes; i += 1) {
            const angle = -Math.PI * .88 + i * Math.PI * 1.76 / Math.max(1, spokes - 1);
            const start = compact ? 23 : 31, end = start + (compact ? 32 : 64) * (.65 + probability);
            ctx.beginPath(); ctx.moveTo(moleculeX + Math.cos(angle) * start, moleculeY + Math.sin(angle) * start);
            ctx.lineTo(moleculeX + Math.cos(angle) * end, moleculeY + Math.sin(angle) * end); ctx.stroke();
            if ($('scatter-show-packets').checked) {
              const travel = positiveModulo(time * .7 + i / spokes, 1);
              const radius = start + (end - start) * travel;
              ctx.fillStyle = row.color;
              ctx.beginPath(); ctx.arc(moleculeX + Math.cos(angle) * radius, moleculeY + Math.sin(angle) * radius, compact ? 2.5 : 3.5, 0, 2 * Math.PI); ctx.fill();
            }
          }
          ctx.restore();
        }
        ctx.fillStyle = '#dce7eb'; ctx.font = `600 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.fillText(compact ? `散出約 ${Math.round(probability * 100)}%` : `示意：通過同樣分子後散出約 ${Math.round(probability * 100)}%`, left, moleculeY + (compact ? 60 : 76));
        if ($('scatter-show-bars').checked) {
          const bx = compact ? w * .67 : w * .70, by = moleculeY - 19, bw = compact ? w * .24 : w * .17;
          ctx.fillStyle = '#2b4555'; ctx.fillRect(bx, by, bw, 11);
          ctx.fillStyle = row.color; ctx.fillRect(bx, by, bw * probability, 11);
        }
      });
      ctx.fillStyle = '#d7e7eb'; ctx.font = `700 ${compact ? 11 : 15}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(state.rayleigh
        ? compact ? '分子內電荷振盪，再散出同色光' : '分子內電荷受入射電場驅動，重新輻射同頻率的光；不是撞球式反彈'
        : compact ? '較大粒子：各色散射差異較小' : '霧滴與懸浮微粒較大，須用 Mie 理論；此處只示意較弱的顏色選擇性', left, h - 55);
      ctx.fillStyle = '#9dc4d6';
      ctx.fillText(`散射強度 ∝ ${state.rayleigh ? '頻率⁴' : '約頻率的 0.1 次方（幾乎不分顏色）'}；${selected} nm 相對 650 nm 約 ${Math.pow(650 / selected, state.exponent).toFixed(1)} 倍`, left, h - 26);
    }

    function drawScatteringObserver(ctx, w, h, state, elevation) {
      const compact = w < 720;
      const topY = h * .14, groundY = h * .63;
      const observer = { x: w * .86, y: groundY - 13 };
      const radians = elevation * Math.PI / 180;
      const visibleRun = Math.min(w * .78, (observer.y - topY) / Math.tan(radians));
      const sun = { x: observer.x - visibleRun, y: observer.y - visibleRun * Math.tan(radians) };
      const skyEntry = { x: sun.x, y: sun.y - h * .10 };
      const scatter = { x: skyEntry.x + visibleRun * .62, y: skyEntry.y + (observer.y - sun.y) * .62 };
      const direct = state.directColor, sky = state.skyColor;
      ctx.fillStyle = '#071827'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#12334a'; ctx.globalAlpha = .60;
      ctx.fillRect(0, topY, w, groundY - topY);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#395e72'; ctx.lineWidth = 1; ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.moveTo(0, topY); ctx.lineTo(w, topY); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#dce7ec'; ctx.font = `700 ${compact ? 11 : 16}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(`太陽仰角 ${elevation.toFixed(0)}°　相對路徑 ${state.airMass.toFixed(1)} 倍`, compact ? 15 : 44, 30);
      ctx.fillStyle = '#aac8d3'; ctx.font = `600 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('大氣上界', compact ? 14 : 44, topY - 12);
      ctx.fillStyle = '#172b38'; ctx.fillRect(0, groundY, w, h - groundY);
      ctx.strokeStyle = '#75909a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(w, groundY); ctx.stroke();
      ctx.save(); ctx.strokeStyle = '#8aa9b7'; ctx.lineWidth = 1.5; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(observer.x, observer.y); ctx.lineTo(observer.x, topY); ctx.stroke(); ctx.restore();
      ctx.fillStyle = '#aac8d3'; ctx.fillText(compact ? '虛線：垂直路' : '虛線：垂直穿越參考路徑', compact ? 14 : 44, topY + 20);
      ctx.fillStyle = '#e9edf0'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(sun.x, sun.y, compact ? 15 : 24, 0, 2 * Math.PI); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#d9e9ee'; ctx.font = `600 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(compact ? '入射白光' : '入射太陽光：近白色', sun.x + 14, Math.max(44, sun.y - 19));
      const compareX = compact ? 15 : 44;
      const compareY = topY + (compact ? 55 : 64);
      const pathUnit = compact ? 15 : 24;
      const pathRows = [
        { label: '垂直穿越 1 倍', length: pathUnit, path: 1 / state.airMass },
        { label: `斜向穿越 ${state.airMass.toFixed(1)} 倍`, length: pathUnit * state.airMass, path: 1 }
      ];
      ctx.fillStyle = '#c8dbe4';
      ctx.font = `600 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      pathRows.forEach((row, rowIndex) => {
        const y = compareY + rowIndex * (compact ? 49 : 56);
        ctx.fillText(row.label, compareX, y - 10);
        for (let step = 0; step < 36; step += 1) {
          const fraction = (step + .5) / 36;
          const remaining = Object.fromEntries(state.channels.map(channel => [channel.key, state.transmit(channel, row.path * fraction)]));
          ctx.fillStyle = wavelengthRgb(remaining);
          ctx.globalAlpha = .25 + .75 * Math.max(remaining.red, remaining.green, remaining.blue);
          ctx.fillRect(compareX + row.length * step / 36, y, Math.max(1.5, row.length / 36 + .4), 9);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#c8dbe4';
      });
      ctx.fillStyle = '#e9edf0'; ctx.beginPath(); ctx.arc(skyEntry.x, skyEntry.y, compact ? 3 : 5, 0, 2 * Math.PI); ctx.fill();
      const distance = Math.hypot(observer.x - sun.x, observer.y - sun.y);
      const nx = -(observer.y - sun.y) / distance, ny = (observer.x - sun.x) / distance;
      const skyAt = fraction => Object.fromEntries(state.channels.map(channel => [channel.key,
        fraction < 1 ? state.transmit(channel, fraction) : state.factor(channel) * state.transmit(channel, 1) * state.transmit(channel, .55 * (fraction - 1))]));
      if (!state.rayleigh && $('scatter-show-rays').checked) {
        ctx.save(); ctx.strokeStyle = 'rgba(229,239,237,.14)'; ctx.lineWidth = compact ? 27 : 47;
        ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sun.x, sun.y); ctx.lineTo(observer.x, observer.y); ctx.stroke(); ctx.restore();
      }
      if ($('scatter-show-rays').checked) {
        for (const [index, channel] of state.channels.entries()) {
          const offset = (index - 1) * (compact ? 5 : 8);
          for (let segment = 0; segment < 30; segment += 1) {
            const a = segment / 30, b = (segment + 1) / 30;
            ctx.strokeStyle = channel.color;
            ctx.globalAlpha = .03 + .97 * state.transmit(channel, (a + b) / 2);
            ctx.lineWidth = compact ? 2.5 : 4;
            ctx.beginPath();
            ctx.moveTo(sun.x + (observer.x - sun.x) * a + nx * offset, sun.y + (observer.y - sun.y) * a + ny * offset);
            ctx.lineTo(sun.x + (observer.x - sun.x) * b + nx * offset, sun.y + (observer.y - sun.y) * b + ny * offset);
            ctx.stroke();
          }
        }
        for (const [a, b, startFraction] of [[skyEntry, scatter, 0], [scatter, observer, 1]]) {
          for (let segment = 0; segment < 24; segment += 1) {
            const t0 = segment / 24, t1 = (segment + 1) / 24;
            ctx.strokeStyle = wavelengthRgb(skyAt(startFraction + (t0 + t1) / 2));
            ctx.lineWidth = compact ? 3 : 5;
            ctx.globalAlpha = .82;
            ctx.beginPath(); ctx.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0);
            ctx.lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1); ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
      const particleCount = Math.min(36, Math.round(4 + state.airMass * $('scatter-density').value * 2.4));
      for (let i = 0; i < particleCount; i += 1) {
        const fraction = (i + .5) / particleCount;
        const x = sun.x + (observer.x - sun.x) * fraction;
        const y = sun.y + (observer.y - sun.y) * fraction;
        const radius = state.rayleigh ? compact ? 2 : 3 : compact ? 5 : 8;
        ctx.fillStyle = state.rayleigh ? '#d7e4e9' : 'rgba(234,242,239,.63)';
        ctx.beginPath(); ctx.arc(x + nx * (i % 2 ? 12 : -12), y + ny * (i % 2 ? 12 : -12), radius, 0, 2 * Math.PI); ctx.fill();
        if (i % (compact ? 4 : 3) === 0 && $('scatter-show-rays').checked) {
          const radius = compact ? 19 : 30;
          for (const [index, channel] of state.channels.entries()) {
            const localLoss = state.depth * state.factor(channel) * state.transmit(channel, fraction);
            const spread = (index - 1) * .48;
            const dx = nx * Math.cos(spread) - ny * Math.sin(spread);
            const dy = ny * Math.cos(spread) + nx * Math.sin(spread);
            ctx.strokeStyle = state.rayleigh ? channel.color : '#e5eeed';
            ctx.globalAlpha = Math.min(.85, .08 + localLoss * (state.rayleigh ? .30 : .18));
            ctx.lineWidth = state.rayleigh ? 1.9 : 2.5;
            ctx.beginPath(); ctx.moveTo(x, y);
            ctx.lineTo(x + dx * radius, y + dy * radius); ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
      if ($('scatter-show-rays').checked) {
        for (const fraction of [.18, .42, .66, .9]) {
          const x = sun.x + (observer.x - sun.x) * fraction - nx * (compact ? 15 : 25);
          const y = sun.y + (observer.y - sun.y) * fraction - ny * (compact ? 15 : 25);
          const remaining = Object.fromEntries(state.channels.map(channel => [channel.key, state.transmit(channel, fraction)]));
          ctx.fillStyle = wavelengthRgb(remaining); ctx.strokeStyle = '#dce9ed'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(x, y, compact ? 5 : 9, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        }
      }
      ctx.fillStyle = '#e4f0f2'; ctx.strokeStyle = wavelengthRgb(skyAt(1)); ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(scatter.x, scatter.y, compact ? 7 : 11, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e6f0f4'; ctx.strokeStyle = '#bcd5e0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(observer.x, observer.y, compact ? 14 : 20, compact ? 9 : 13, 0, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#183342'; ctx.beginPath(); ctx.arc(observer.x, observer.y, compact ? 5 : 7, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#b8d4df'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.arc(observer.x, observer.y, compact ? 24 : 32, Math.PI, Math.PI + radians); ctx.stroke();
      ctx.fillStyle = '#c6dbe4'; ctx.fillText(`${elevation.toFixed(0)}°`, observer.x - (compact ? 47 : 61), observer.y - 7);
      if ($('scatter-show-packets').checked) {
        for (const path of [[sun, observer], [skyEntry, scatter, observer]]) {
          const lengths = path.slice(1).map((point, index) => Math.hypot(point.x - path[index].x, point.y - path[index].y));
          const total = lengths.reduce((sum, value) => sum + value, 0);
          let travel = positiveModulo(time * 160, total);
          let segment = 0;
          while (segment < lengths.length - 1 && travel > lengths[segment]) travel -= lengths[segment++];
          const a = path[segment], b = path[segment + 1], t = travel / lengths[segment];
          const color = path.length === 2
            ? wavelengthRgb(Object.fromEntries(state.channels.map(channel => [channel.key, state.transmit(channel, t)])))
            : wavelengthRgb(skyAt(segment + t));
          ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 13;
          ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, compact ? 4 : 6, 0, 2 * Math.PI); ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      ctx.fillStyle = '#dce7ec'; ctx.font = `700 ${compact ? 11 : 14}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(compact ? `約 ${particleCount} 個示意散射點` : `仰角降低 → 斜穿路徑更長 → 遇到更多粒子（圖中 ${particleCount} 個示意點）`, compact ? 13 : 44, groundY + 31);
      ctx.fillText(compact ? '沿路白光逐漸變色' : '沿路圓點：直射光經過不同長度後的剩餘顏色', compact ? 13 : 44, groundY + (compact ? 50 : 56));
      const sampleY = h * .78;
      for (const [x, color, label, amount] of [[w * .25, sky, elevation < 15 ? '近太陽天空' : '天空光', state.sky], [w * .68, direct, '直視太陽', state.direct]]) {
        ctx.fillStyle = color; ctx.strokeStyle = '#cfe1e8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, sampleY, compact ? 18 : 28, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e5eef2'; ctx.textAlign = 'center'; ctx.fillText(label, x, sampleY + (compact ? 42 : 53));
        if ($('scatter-show-bars').checked) {
          const max = label === '直視太陽' ? 1 : Math.max(amount.red, amount.green, amount.blue);
          for (const [i, key, barColor] of [[0, 'red', '#fb6b66'], [1, 'green', '#68d69a'], [2, 'blue', '#61bbff']]) {
            const bx = x - (compact ? 36 : 58), by = sampleY + (compact ? 53 : 70) + i * (compact ? 16 : 19);
            ctx.fillStyle = '#263f50'; ctx.fillRect(bx, by, compact ? 72 : 116, 8);
            ctx.fillStyle = barColor; ctx.fillRect(bx, by, (compact ? 72 : 116) * amount[key] / max, 8);
          }
        }
      }
      ctx.textAlign = 'left';
    }

    function drawScatteringModel(ctx, w, h, elevation, density) {
      const state = scatteringState(elevation, density);
      setScatteringReadouts(state, elevation, density);
      if (activeScatterProcess === 'molecule') {
        drawMolecularScattering(ctx, w, h, state, density);
        return;
      }
      if (activeScatterProcess === 'observer') {
        drawScatteringObserver(ctx, w, h, state, elevation);
        return;
      }
      const rayleigh = $('scatter-type').value === 'rayleigh';
      const exponent = rayleigh ? 4 : .12;
      const colors = [
        { key: 'red', label: '紅', wavelength: 650, color: '#fb6b66' },
        { key: 'green', label: '綠', wavelength: 530, color: '#68d69a' },
        { key: 'blue', label: '藍', wavelength: 450, color: '#61bbff' }
      ];
      const airMass = Math.min(12, 1 / (Math.sin(elevation * Math.PI / 180) + .035));
      const depth = density * airMass * (rayleigh ? .10 : .20);
      const transmissionAt = (channel, fraction) => Math.exp(-depth * Math.pow(550 / channel.wavelength, exponent) * fraction);
      const transmission = Object.fromEntries(colors.map(channel => [channel.key, transmissionAt(channel, 1)]));
      const side = Object.fromEntries(colors.map(channel => [channel.key, 1 - transmission[channel.key]]));
      const compact = w < 720;
      const left = compact ? 36 : 76, right = w - (compact ? 24 : 70);
      const beamY = compact ? h * .34 : h * .36;
      ctx.fillStyle = '#081827'; ctx.fillRect(0, 0, w, h);
      const skyColor = state.skyColor;
      const skyGradient = ctx.createLinearGradient(0, 0, 0, beamY);
      skyGradient.addColorStop(0, skyColor);
      skyGradient.addColorStop(1, '#081827');
      ctx.globalAlpha = rayleigh ? .23 : .13;
      ctx.fillStyle = skyGradient; ctx.fillRect(0, 0, w, beamY);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e2e8f0'; ctx.font = '700 ' + (compact ? 12 : 15) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('太陽白光穿越大氣', left, 30);
      ctx.fillText('視線 A：抬頭看天空（接收側向散射光）', left, compact ? 67 : 71);
      ctx.fillStyle = skyColor;
      ctx.beginPath(); ctx.arc(right - 18, compact ? 58 : 62, compact ? 11 : 15, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#d6e7f0'; ctx.lineWidth = 2; ctx.stroke();
      const tracks = colors.map((channel, index) => ({ ...channel, y: beamY + (index - 1) * (compact ? 15 : 20) }));
      tracks.forEach(channel => {
        ctx.fillStyle = channel.color;
        ctx.font = '800 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText(channel.label, left - 23, channel.y + 4);
        for (let j = 0; j < 36; j += 1) {
          const a = j / 36, b = (j + 1) / 36;
          ctx.strokeStyle = channel.color;
          ctx.globalAlpha = .10 + .82 * transmissionAt(channel, (a + b) / 2);
          ctx.lineWidth = compact ? 5 : 7;
          ctx.beginPath(); ctx.moveTo(left + (right - left) * a, channel.y);
          ctx.lineTo(left + (right - left) * b + 1, channel.y); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      });
      if ($('scatter-show-packets').checked) {
        for (let i = 0; i < 13; i += 1) {
          const progress = (time * .12 + i / 13) % 1;
          const x = left + (right - left) * progress;
          tracks.forEach(channel => {
            const present = ((i * 37 + (channel.wavelength % 19) * 13) % 100) / 100 < transmissionAt(channel, progress);
            if (!present) return;
            ctx.fillStyle = channel.color;
            ctx.beginPath(); ctx.arc(x, channel.y, compact ? 3 : 4, 0, Math.PI * 2); ctx.fill();
          });
        }
      }
      if ($('scatter-show-rays').checked) {
        for (let step = 1; step <= 7; step += 1) {
          const fraction = step / 8;
          const x = left + (right - left) * fraction;
          tracks.forEach((channel, index) => {
            const lost = transmissionAt(channel, fraction - .06) - transmissionAt(channel, fraction + .06);
            const eyeX = right - 18, eyeY = compact ? 58 : 62;
            ctx.strokeStyle = channel.color;
            ctx.globalAlpha = Math.min(.85, .05 + lost * 9);
            ctx.lineWidth = 1.4 + lost * 12;
            ctx.beginPath(); ctx.moveTo(x, channel.y);
            ctx.lineTo(eyeX, eyeY); ctx.stroke();
            for (const direction of [-1, 1]) {
              ctx.globalAlpha = Math.min(.55, .02 + lost * 5);
              ctx.beginPath(); ctx.moveTo(x, channel.y);
              ctx.lineTo(x + (compact ? 22 : 32), channel.y + direction * (compact ? 26 : 40)); ctx.stroke();
            }
            ctx.globalAlpha = 1;
            ctx.fillStyle = '#d9e7ed'; ctx.strokeStyle = channel.color; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(x, channel.y, compact ? 3.5 : 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
          });
        }
        ctx.globalAlpha = 1;
      }
      const directColor = state.directColor;
      ctx.fillStyle = '#e2e8f0'; ctx.font = '700 ' + (compact ? 11 : 14) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('視線 B：直視太陽（接收未散出的光）', left, beamY + (compact ? 57 : 69));
      ctx.fillStyle = directColor;
      ctx.beginPath(); ctx.arc(right - 13, beamY + (compact ? 54 : 65), compact ? 9 : 13, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d6e7f0'; ctx.lineWidth = 2; ctx.stroke();
      const tableY = h * .57;
      ctx.strokeStyle = '#456176'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(left - 16, tableY - 17); ctx.lineTo(right, tableY - 17); ctx.stroke();
      if ($('scatter-show-bars').checked) {
        const columnW = (right - left) / 4;
        for (let step = 0; step <= 3; step += 1) {
          const x = left + step * columnW;
          const barW = Math.max(20, columnW - (compact ? 11 : 22));
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '700 ' + (compact ? 10 : 13) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.fillText(step === 0 ? '入射' : step === 3 ? '直射剩餘' : step + '/3', x, tableY);
          colors.forEach((channel, index) => {
            const y = tableY + 20 + index * (compact ? 31 : 39);
            const amount = transmissionAt(channel, step / 3);
            ctx.fillStyle = '#223649'; ctx.fillRect(x, y, barW, compact ? 12 : 15);
            ctx.fillStyle = channel.color; ctx.fillRect(x, y, barW * amount, compact ? 12 : 15);
            if (!compact) {
              ctx.fillStyle = '#cbd5e1'; ctx.font = '600 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
              ctx.fillText(Math.round(amount * 100) + '%', x, y + 28);
            }
          });
        }
        const scatteredY = h * .81;
        ctx.fillStyle = '#e2e8f0'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('離開直射束的比例（抬頭看天空的來源）', left, scatteredY - 15);
        colors.forEach((channel, index) => {
          const y = scatteredY + index * (compact ? 30 : 35);
          ctx.fillStyle = '#cbd5e1'; ctx.fillText(channel.label, left, y + 9);
          ctx.fillStyle = '#223649'; ctx.fillRect(left + 28, y, right - left - 80, 14);
          ctx.fillStyle = channel.color; ctx.fillRect(left + 28, y, (right - left - 80) * side[channel.key], 14);
          ctx.fillStyle = '#cbd5e1'; ctx.fillText(Math.round(side[channel.key] * 100) + '%', right - 42, y + 11);
        });
      }
      const noteY = h - 33;
      ctx.fillStyle = '#cbd5e1'; ctx.font = '600 ' + (compact ? 10 : 12) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('光點等速；亮度與色彩代表剩餘通量，非傳播速度', left, noteY);
      setText('scatter-elevation-out', elevation.toFixed(0) + '°');
      setText('scatter-density-out', density.toFixed(2) + 'x');
      setText('scatter-speed-out', number('scatter-speed').toFixed(2) + 'x');
      setText('scatter-turbulence-out', number('scatter-turbulence').toFixed(2) + 'x');
      $('scatter-status').innerHTML = elevation < 15 && rayleigh
        ? '近太陽天空偏暖<small>這裡取長入射路徑的散射點；其他方向不一定同色</small>'
        : '看見散射事件<small>白點代表放大的空氣分子，短波的改向更明顯</small>';
    }

    function drawScattering() {
      const canvas = $('scattering-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const elevation = number('scatter-elevation');
      const density = number('scatter-density');
      const turbulence = number('scatter-turbulence');
      if (activeScatterScene === 'star') {
        drawStarlightScintillation(ctx, w, h, elevation, density, turbulence);
        return;
      }
      if (activeScatterScene === 'storm') {
        drawStormSky(ctx, w, h, elevation, density, turbulence);
        return;
      }
      return drawScatteringModel(ctx, w, h, elevation, density);
    }

    function drawCurrentLoop(ctx, center, rx, ry, direction, strength, phase, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 + strength * 2;
      ctx.globalAlpha = .35 + strength * .6;
      ctx.beginPath();
      ctx.ellipse(center.x, center.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 10; i += 1) {
        const angle = direction * (phase * 1.7 + i / 10 * Math.PI * 2);
        const x = center.x + Math.cos(angle) * rx;
        const y = center.y + Math.sin(angle) * ry;
        ctx.fillStyle = '#fef3c7';
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      const arrowAngle = direction > 0 ? .2 : Math.PI - .2;
      const p1 = { x: center.x + Math.cos(arrowAngle) * rx, y: center.y + Math.sin(arrowAngle) * ry };
      const tangent = { x: -Math.sin(arrowAngle) * direction, y: Math.cos(arrowAngle) * direction };
      drawArrow(ctx, p1.x - tangent.x * 13, p1.y - tangent.y * 13, p1.x + tangent.x * 13, p1.y + tangent.y * 13, color);
      ctx.restore();
    }

    function brakeState() {
      const material = $('brake-material').value;
      const B = number('brake-field');
      const omega0 = number('brake-start');
      const slotted = $('brake-disk').value === 'slotted';
      const radiusM = .18;
      const effectiveLength = .06;
      const inertia = .013;
      const resistance = material === 'copper' ? .026 : material === 'aluminum' ? .040 : 5000;
      const loopFactor = slotted ? .22 : 1;
      const gamma = B * B * effectiveLength * effectiveLength * radiusM * radiusM * loopFactor / (resistance * inertia);
      const omega = gamma > 0.000001 ? omega0 * Math.exp(-gamma * time) : omega0;
      const angle = gamma > 0.000001 ? omega0 / gamma * (1 - Math.exp(-gamma * time)) : omega0 * time;
      const surfaceSpeed = radiusM * omega;
      const fluxRate = B * effectiveLength * surfaceSpeed;
      const emf = fluxRate;
      const current = emf / resistance * loopFactor;
      const force = current * effectiveLength * B;
      const torque = force * radiusM;
      const heat = omega0 > 0 ? 1 - (omega * omega) / (omega0 * omega0) : 0;
      const heatEnergy = .5 * inertia * Math.max(0, omega0 * omega0 - omega * omega);
      const trackedPhase = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
      return {
        material, B, omega0, slotted, radiusM, effectiveLength, inertia, resistance,
        loopFactor, gamma, omega, angle, surfaceSpeed, fluxRate, emf, current,
        force, torque, heat, heatEnergy, trackedPhase
      };
    }

    function drawFluxSymbol(ctx, x, y, intoPage, color = '#2563eb', radius = 8, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (intoPage) {
        ctx.beginPath();
        ctx.moveTo(x - radius * .48, y - radius * .48);
        ctx.lineTo(x + radius * .48, y + radius * .48);
        ctx.moveTo(x + radius * .48, y - radius * .48);
        ctx.lineTo(x - radius * .48, y + radius * .48);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.2, radius * .25), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawPerpendicularField(ctx, rect, B, alpha = 1) {
      ctx.save();
      const field = ctx.createLinearGradient(rect.x, rect.y, rect.x + rect.w, rect.y + rect.h);
      field.addColorStop(0, `rgba(37,99,235,${.07 + B * .07})`);
      field.addColorStop(.5, `rgba(14,165,233,${.17 + B * .09})`);
      field.addColorStop(1, `rgba(37,99,235,${.07 + B * .07})`);
      ctx.fillStyle = field;
      ctx.globalAlpha = alpha;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
      ctx.setLineDash([]);
      const columns = Math.max(2, Math.floor(rect.w / 30));
      const rows = Math.max(2, Math.floor(rect.h / 30));
      for (let row = 0; row < rows; row += 1) {
        for (let column = 0; column < columns; column += 1) {
          drawFluxSymbol(
            ctx,
            rect.x + (column + .5) * rect.w / columns,
            rect.y + (row + .5) * rect.h / rows,
            true,
            '#1d4ed8',
            Math.min(7, rect.w / columns * .22),
            .35 + B * .45
          );
        }
      }
      ctx.restore();
    }

    function drawBrakeCausalStrip(ctx, w, h, state) {
      const labels = ['v = rω', 'dΦ/dt', 'ε → I渦流', 'Iℓ × B', 'τ反向 → 熱'];
      const colors = ['#475569', '#2563eb', '#ea580c', '#be123c', '#dc2626'];
      const compact = w < 720;
      const gap = compact ? 5 : 10;
      const totalW = Math.min(w - 24, 930);
      const boxW = (totalW - gap * 4) / 5;
      const left = (w - totalW) / 2;
      const y = h - 49;
      const strength = clampValue(state.current / 2.5, 0, 1);
      labels.forEach((label, index) => {
        const x = left + index * (boxW + gap);
        const active = index === 0 || strength > .001;
        ctx.fillStyle = active ? `${colors[index]}16` : 'rgba(148,163,184,.08)';
        ctx.strokeStyle = active ? colors[index] : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(x, y, boxW, 32, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = active ? colors[index] : '#94a3b8';
        ctx.font = `700 ${compact ? 9 : 11}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + boxW / 2, y + 16);
        if (index < labels.length - 1) drawArrow(ctx, x + boxW + 1, y + 16, x + boxW + gap - 1, y + 16, '#94a3b8');
      });
    }

    function drawMagnetBlock(ctx, x, y, width, height, label, color1, color2) {
      const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
      gradient.addColorStop(0, color1);
      gradient.addColorStop(1, color2);
      ctx.save();
      ctx.fillStyle = gradient;
      ctx.strokeStyle = 'rgba(15,23,42,.42)';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(15,23,42,.2)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, 7);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.min(30, height * .48)}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + width / 2, y + height / 2);
      ctx.restore();
    }

    function drawBrakeMicroscope(ctx, rect, state, options) {
      const { showFlux, showCurrent, showForce, compact } = options;
      ctx.save();
      ctx.fillStyle = '#081827';
      ctx.strokeStyle = '#31506a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `700 ${compact ? 12 : 14}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('局部追蹤：同一塊金屬往下穿越磁區', rect.x + 13, rect.y + 23);

      const trackX = rect.x + rect.w * .27;
      const loopRadius = compact ? 19 : 23;
      const top = rect.y + 47;
      const bottom = rect.y + rect.h - 58;
      const zoneTop = rect.y + rect.h * .31;
      const zoneBottom = rect.y + rect.h * .69;
      const centerY = top + state.trackedPhase * (bottom - top);
      const fieldRect = { x: rect.x + 20, y: zoneTop, w: rect.w * .49, h: zoneBottom - zoneTop };
      if ($('brake-show-field').checked && state.B > .001) drawPerpendicularField(ctx, fieldRect, state.B, .95);
      else {
        ctx.strokeStyle = '#64748b';
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(fieldRect.x, fieldRect.y, fieldRect.w, fieldRect.h);
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#93c5fd';
      ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('外加 B ⊗（進入紙面）', fieldRect.x + 8, fieldRect.y + 17);
      drawArrow(ctx, trackX - 38, top + 4, trackX - 38, top + 46, '#e2e8f0');
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('v', trackX - 50, top + 25);

      let overlap = 0;
      let change = 0;
      if (centerY >= zoneTop - loopRadius && centerY < zoneTop + loopRadius) {
        overlap = (centerY - (zoneTop - loopRadius)) / (2 * loopRadius);
        change = 1;
      } else if (centerY >= zoneTop + loopRadius && centerY <= zoneBottom - loopRadius) {
        overlap = 1;
      } else if (centerY > zoneBottom - loopRadius && centerY <= zoneBottom + loopRadius) {
        overlap = (zoneBottom + loopRadius - centerY) / (2 * loopRadius);
        change = -1;
      }
      overlap = clampValue(overlap, 0, 1);
      const hasInduction = Math.abs(change) > .5 && state.current > .0005;

      ctx.save();
      ctx.strokeStyle = '#f8fafc';
      ctx.fillStyle = `rgba(96,165,250,${showFlux ? .12 + overlap * .36 : .05})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(trackX, centerY, loopRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (showCurrent && hasInduction) {
        const clockwise = change < 0;
        drawCurrentLoop(ctx, { x: trackX, y: centerY }, loopRadius, loopRadius, clockwise ? 1 : -1, clampValue(state.current / 2.4, .12, 1), time, '#fb923c');
        drawFluxSymbol(ctx, trackX, centerY, change < 0, change < 0 ? '#fb923c' : '#22c55e', 7, .95);
      }
      if (showForce && hasInduction) {
        drawArrow(ctx, trackX + loopRadius + 16, centerY + 22, trackX + loopRadius + 16, centerY - 24, '#fb7185');
        ctx.fillStyle = '#fb7185';
        ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.fillText('F 磁力', trackX + loopRadius + 22, centerY - 9);
      }

      const stateLabel = change > 0
        ? '進入：Φ⊗ 增加 → I 逆時針'
        : change < 0
          ? '離開：Φ⊗ 減少 → I 順時針'
          : overlap > .99
            ? '完全位於均勻磁區：Φ 不變 → I = 0'
            : '磁區外：Φ = 0 → I = 0';
      ctx.fillStyle = change === 0 ? '#cbd5e1' : '#fbbf24';
      ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(stateLabel, rect.x + 13, rect.y + rect.h - 18);

      const graphX = rect.x + rect.w * .59;
      const graphW = rect.w * .35;
      const graphTop = rect.y + 53;
      const graphH = Math.max(68, rect.h * .29);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(graphX, graphTop + graphH);
      ctx.lineTo(graphX + graphW, graphTop + graphH);
      ctx.lineTo(graphX + graphW, graphTop);
      ctx.stroke();
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(graphX, graphTop + graphH);
      ctx.lineTo(graphX + graphW * .24, graphTop + graphH);
      ctx.lineTo(graphX + graphW * .39, graphTop + 8);
      ctx.lineTo(graphX + graphW * .61, graphTop + 8);
      ctx.lineTo(graphX + graphW * .76, graphTop + graphH);
      ctx.lineTo(graphX + graphW, graphTop + graphH);
      ctx.stroke();
      const graphDotX = graphX + state.trackedPhase * graphW;
      const graphDotY = graphTop + graphH - overlap * (graphH - 8);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(graphDotX, graphDotY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bfdbfe';
      ctx.font = `700 ${compact ? 10 : 11}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('磁通 Φ', graphX, graphTop - 8);

      const rows = [
        ['A重疊', `${Math.round(overlap * 100)}%`],
        ['dΦ/dt', change > 0 ? '正' : change < 0 ? '負' : '0'],
        ['感應電流', hasInduction ? (change > 0 ? '逆時針' : '順時針') : '0'],
        ['磁力', hasInduction ? '向上，反抗 v' : '0']
      ];
      rows.forEach((row, index) => {
        const y = graphTop + graphH + 25 + index * (compact ? 20 : 23);
        ctx.fillStyle = '#94a3b8';
        ctx.textAlign = 'left';
        ctx.fillText(row[0], graphX, y);
        ctx.fillStyle = index === 3 && hasInduction ? '#fb7185' : '#f8fafc';
        ctx.textAlign = 'right';
        ctx.fillText(row[1], graphX + graphW, y);
      });
      ctx.restore();
    }

    function isoPoint(origin, x, y, z, scale) {
      return {
        x: origin.x + (x - z) * .866 * scale,
        y: origin.y + (x + z) * .5 * scale - y * scale
      };
    }

    function fillPolygon(ctx, points, fill, stroke = 'rgba(15,23,42,.35)') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    function drawIsoCuboid(ctx, origin, box, scale, colors, label) {
      ctx.save();
      const p = (x, y, z) => isoPoint(origin, x, y, z, scale);
      const x0 = box.x;
      const x1 = box.x + box.w;
      const y0 = box.y;
      const y1 = box.y + box.h;
      const z0 = box.z;
      const z1 = box.z + box.d;
      const a = p(x0, y0, z0);
      const b = p(x1, y0, z0);
      const c = p(x1, y1, z0);
      const d = p(x0, y1, z0);
      const e = p(x0, y0, z1);
      const f = p(x1, y0, z1);
      const g = p(x1, y1, z1);
      const h = p(x0, y1, z1);
      fillPolygon(ctx, [e, f, g, h], colors.back || colors.side);
      fillPolygon(ctx, [b, f, g, c], colors.side);
      fillPolygon(ctx, [d, c, g, h], colors.top);
      fillPolygon(ctx, [a, b, c, d], colors.front);
      if (label) {
        const labelPoint = p((x0 + x1) / 2, (y0 + y1) / 2, z0 - .02);
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(12, Math.min(24, scale * .34))}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, labelPoint.x, labelPoint.y);
      }
      ctx.restore();
    }

    function drawIsoArrow(ctx, origin, start, end, scale, color, label) {
      ctx.save();
      const a = isoPoint(origin, start.x, start.y, start.z, scale);
      const b = isoPoint(origin, end.x, end.y, end.z, scale);
      drawArrow(ctx, a.x, a.y, b.x, b.y, color);
      if (label) {
        ctx.fillStyle = color;
        ctx.font = '800 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.textAlign = 'left';
        ctx.fillText(label, b.x + 5, b.y - 5);
      }
      ctx.restore();
    }

    function drawIsoDisk(ctx, origin, radius, scale, state) {
      const diskColor = state.material === 'copper'
        ? ['#f5c49f', '#9a4e2c']
        : state.material === 'plastic'
          ? ['#bce4e1', '#357b78']
          : ['#f8fafc', '#64748b'];
      const circlePoints = z => Array.from({ length: 97 }, (_, index) => {
        const angle = index / 96 * Math.PI * 2;
        return isoPoint(origin, Math.cos(angle) * radius, Math.sin(angle) * radius, z, scale);
      });
      fillPolygon(ctx, circlePoints(.12), diskColor[1], '#334155');
      const gradient = ctx.createLinearGradient(origin.x - radius * scale, origin.y - radius * scale, origin.x + radius * scale, origin.y + radius * scale);
      gradient.addColorStop(0, diskColor[0]);
      gradient.addColorStop(1, diskColor[1]);
      fillPolygon(ctx, circlePoints(0), gradient, '#334155');
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 12; i += 1) {
        const angle = state.angle + i / 12 * Math.PI * 2;
        const inner = isoPoint(origin, Math.cos(angle) * radius * .20, Math.sin(angle) * radius * .20, -.01, scale);
        const outer = isoPoint(origin, Math.cos(angle) * radius * .92, Math.sin(angle) * radius * .92, -.01, scale);
        ctx.beginPath();
        ctx.moveTo(inner.x, inner.y);
        ctx.lineTo(outer.x, outer.y);
        ctx.stroke();
      }
      if (state.slotted) {
        ctx.strokeStyle = '#eef2f6';
        ctx.lineWidth = Math.max(5, scale * .10);
        for (let i = 0; i < 14; i += 1) {
          const angle = state.angle + i / 14 * Math.PI * 2;
          const inner = isoPoint(origin, Math.cos(angle) * radius * .48, Math.sin(angle) * radius * .48, -.02, scale);
          const outer = isoPoint(origin, Math.cos(angle) * radius * .98, Math.sin(angle) * radius * .98, -.02, scale);
          ctx.beginPath();
          ctx.moveTo(inner.x, inner.y);
          ctx.lineTo(outer.x, outer.y);
          ctx.stroke();
        }
      }
      const shaftBack = isoPoint(origin, 0, 0, 1.65, scale);
      const shaftFront = isoPoint(origin, 0, 0, -1.7, scale);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(7, scale * .12);
      ctx.beginPath();
      ctx.moveTo(shaftBack.x, shaftBack.y);
      ctx.lineTo(shaftFront.x, shaftFront.y);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.ellipse(shaftFront.x, shaftFront.y, scale * .15, scale * .09, -.52, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawIsoCurrentLoop(ctx, origin, center, rx, ry, z, scale, direction, strength, phase, color) {
      const point = angle => isoPoint(
        origin,
        center.x + Math.cos(angle) * rx,
        center.y + Math.sin(angle) * ry,
        z,
        scale
      );
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 + strength * 3;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      for (let i = 0; i <= 64; i += 1) {
        const p = point(i / 64 * Math.PI * 2);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
      for (let i = 0; i < 9; i += 1) {
        const angle = direction * (phase * 2 + i / 9 * Math.PI * 2);
        const p = point(angle);
        ctx.fillStyle = '#fff7ed';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const arrowAngle = direction > 0 ? .1 : Math.PI - .1;
      const p1 = point(arrowAngle - direction * .14);
      const p2 = point(arrowAngle + direction * .14);
      drawArrow(ctx, p1.x, p1.y, p2.x, p2.y, color);
      ctx.restore();
    }

    function drawBrakeSpeedPanel(ctx, rect, state, compact) {
      ctx.fillStyle = '#071827';
      ctx.strokeStyle = '#31506a';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `800 ${compact ? 12 : 14}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('減速實測：同時刻與無磁場參考比較', rect.x + 14, rect.y + 24);

      const graph = { x: rect.x + 38, y: rect.y + 48, w: rect.w - 58, h: Math.min(compact ? 96 : 150, rect.h * .38) };
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(graph.x, graph.y);
      ctx.lineTo(graph.x, graph.y + graph.h);
      ctx.lineTo(graph.x + graph.w, graph.y + graph.h);
      ctx.stroke();
      const xMax = Math.max(5, Math.min(16, time + 2, state.gamma > .001 ? 3.2 / state.gamma : 8));
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(graph.x, graph.y + 5);
      ctx.lineTo(graph.x + graph.w, graph.y + 5);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= 90; i += 1) {
        const t = i / 90 * xMax;
        const omega = state.gamma > .000001 ? state.omega0 * Math.exp(-state.gamma * t) : state.omega0;
        const x = graph.x + i / 90 * graph.w;
        const y = graph.y + graph.h - omega / state.omega0 * (graph.h - 10) - 5;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const dotRatio = clampValue(time / xMax, 0, 1);
      const dotX = graph.x + dotRatio * graph.w;
      const dotY = graph.y + graph.h - state.omega / state.omega0 * (graph.h - 10) - 5;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(dotX, dotY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('ω', graph.x - 18, graph.y + 6);
      ctx.fillText('時間 →', graph.x + graph.w - 40, graph.y + graph.h + 16);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`無磁場：${state.omega0.toFixed(1)} rad/s`, graph.x + 8, graph.y + 19);
      ctx.fillStyle = '#fdba74';
      ctx.fillText(`實際：${state.omega.toFixed(2)} rad/s`, graph.x + 8, graph.y + 36);

      const localY = graph.y + graph.h + 38;
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `800 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('導體局部：電流只在磁通改變處形成閉合迴路', rect.x + 14, localY);
      const localOrigin = { x: rect.x + rect.w * .50, y: rect.y + rect.h * .80 };
      const localScale = Math.min(rect.w / 6.2, (rect.h - (localY - rect.y)) / 3.0);
      const sheet = [
        isoPoint(localOrigin, -2.1, -.65, 0, localScale),
        isoPoint(localOrigin, 2.1, -.65, 0, localScale),
        isoPoint(localOrigin, 2.1, .65, 0, localScale),
        isoPoint(localOrigin, -2.1, .65, 0, localScale)
      ];
      fillPolygon(ctx, sheet, 'rgba(148,163,184,.45)', '#cbd5e1');
      const fieldPatch = [
        isoPoint(localOrigin, -.05, -.65, -.02, localScale),
        isoPoint(localOrigin, 1.65, -.65, -.02, localScale),
        isoPoint(localOrigin, 1.65, .65, -.02, localScale),
        isoPoint(localOrigin, -.05, .65, -.02, localScale)
      ];
      fillPolygon(ctx, fieldPatch, 'rgba(37,99,235,.34)', '#60a5fa');
      if ($('brake-show-field').checked) {
        [-.38, 0, .38].forEach(y => drawIsoArrow(ctx, localOrigin, { x: .35, y, z: -.6 }, { x: .35, y, z: .58 }, localScale, '#60a5fa', ''));
      }
      if ($('brake-show-current').checked && state.current > .0005 && activeBrakeLayer !== 'flux') {
        drawIsoCurrentLoop(ctx, localOrigin, { x: .02, y: 0 }, .56, .46, -.06, localScale, -1, clampValue(state.current / 2.2, .12, 1), time, '#fb923c');
      }
      const currentPoint = isoPoint(localOrigin, -.05, .78, -.06, localScale);
      ctx.fillStyle = '#fdba74';
      ctx.font = '800 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText('橘色＝渦電流 I', currentPoint.x, currentPoint.y);
    }

    function drawMagneticBrake() {
      const canvas = $('brake-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const state = brakeState();
      const compact = w < 720;
      const showFlux = $('brake-show-flux').checked && ['all', 'flux', 'current', 'force'].includes(activeBrakeLayer);
      const showCurrent = $('brake-show-current').checked && ['all', 'current', 'force'].includes(activeBrakeLayer);
      const showForce = $('brake-show-force').checked && ['all', 'force'].includes(activeBrakeLayer);
      const scene = compact
        ? { x: 10, y: 10, w: w - 20, h: 430 }
        : { x: 12, y: 12, w: w * .62 - 18, h: h - 76 };
      const diagnostics = compact
        ? { x: 10, y: 452, w: w - 20, h: h - 520 }
        : { x: w * .63, y: 12, w: w * .37 - 12, h: h - 76 };

      const backdrop = ctx.createLinearGradient(0, 0, 0, h);
      backdrop.addColorStop(0, '#f8fafc');
      backdrop.addColorStop(1, '#dfe8ef');
      ctx.fillStyle = backdrop;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.78)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(scene.x, scene.y, scene.w, scene.h, 8);
      ctx.fill();
      ctx.stroke();

      const scale = Math.min(scene.w / (compact ? 5.5 : 6.5), scene.h / 4.65);
      const origin = { x: scene.x + scene.w * (compact ? .43 : .42), y: scene.y + scene.h * .58 };
      const radius = 1.52;
      const poleBoxBack = { x: .62, y: -.72, z: .52, w: .92, h: 1.44, d: .78 };
      const poleBoxFront = { x: .62, y: -.72, z: -1.30, w: .92, h: 1.44, d: .78 };

      drawIsoCuboid(ctx, origin, poleBoxBack, scale, { front: '#2563eb', side: '#1e3a8a', top: '#60a5fa' }, 'S');
      drawIsoDisk(ctx, origin, radius, scale, { ...state, angle: -state.angle });

      if ($('brake-show-field').checked && state.B > .001) {
        [-.45, 0, .45].forEach(y => {
          [.83, 1.22].forEach(x => drawIsoArrow(ctx, origin, { x, y, z: -.48 }, { x, y, z: .48 }, scale, '#2563eb', ''));
        });
        drawSceneLabel(ctx, scene.x + scene.w - 12, scene.y + 47, '藍色 B：N → S', 'right');
      }

      const strength = clampValue(state.current / 2.5, .12, 1);
      ctx.save();
      ctx.globalAlpha = .53;
      drawIsoCuboid(ctx, origin, poleBoxFront, scale, { front: '#dc2626', side: '#991b1b', top: '#f87171' }, 'N');
      ctx.restore();
      if (showFlux) {
        const enterFlux = isoPoint(origin, 1.02, .63, -.08, scale);
        const exitFlux = isoPoint(origin, 1.02, -.63, -.08, scale);
        drawFluxSymbol(ctx, enterFlux.x, enterFlux.y, false, '#16a34a', 7, .95);
        drawFluxSymbol(ctx, exitFlux.x, exitFlux.y, true, '#ea580c', 7, .95);
      }
      if (showCurrent && state.current > .0005) {
        drawIsoCurrentLoop(ctx, origin, { x: 1.02, y: .58 }, .38, .33, -.12, scale, 1, strength, time, '#16a34a');
        drawIsoCurrentLoop(ctx, origin, { x: 1.02, y: -.58 }, .38, .33, -.12, scale, -1, strength, time, '#f97316');
      }
      const velocityStart = { x: 1.64, y: .42, z: -.12 };
      const velocityEnd = { x: 1.64, y: -.28, z: -.12 };
      drawIsoArrow(ctx, origin, velocityStart, velocityEnd, scale, '#334155', '');
      if (showForce && state.force > .00001) {
        drawIsoArrow(ctx, origin, { x: 1.85, y: -.36, z: -.16 }, { x: 1.85, y: .38, z: -.16 }, scale, '#be123c', '');
      }
      drawSceneLabel(ctx, scene.x + scene.w - 12, scene.y + 71, `灰色 v ↓ ${state.surfaceSpeed.toFixed(2)} m/s`, 'right');
      if (showForce && state.force > .00001) drawSceneLabel(ctx, scene.x + scene.w - 12, scene.y + 95, '紅色 F ↑ 反抗運動', 'right');

      const actualMarker = isoPoint(origin, Math.cos(-state.angle) * radius, Math.sin(-state.angle) * radius, -.18, scale);
      const referenceAngle = -state.omega0 * time;
      const referenceMarker = isoPoint(origin, Math.cos(referenceAngle) * radius, Math.sin(referenceAngle) * radius, -.20, scale);
      const centerPoint = isoPoint(origin, 0, 0, -.18, scale);
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(centerPoint.x, centerPoint.y);
      ctx.lineTo(referenceMarker.x, referenceMarker.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(referenceMarker.x, referenceMarker.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(centerPoint.x, centerPoint.y);
      ctx.lineTo(actualMarker.x, actualMarker.y);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.shadowColor = '#f59e0b';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(actualMarker.x, actualMarker.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawSceneLabel(ctx, scene.x + 12, scene.y + 12, '黃色＝實際減速圓盤　灰色＝無磁場參考');

      const legendY = scene.y + scene.h - 58;
      ctx.fillStyle = '#475569';
      ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'left';
      ctx.fillText('橘／綠閉合圈：圓盤導體內的渦電流', scene.x + 14, legendY);
      ctx.fillText('藍箭頭：穿過圓盤厚度的磁場', scene.x + 14, legendY + 20);
      if ($('brake-show-heat').checked) {
        const barW = Math.min(170, scene.w * .34);
        const barX = scene.x + scene.w - barW - 14;
        const barY = scene.y + scene.h - 30;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(barX, barY, barW, 10);
        const heatGradient = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        heatGradient.addColorStop(0, '#fbbf24');
        heatGradient.addColorStop(1, '#dc2626');
        ctx.fillStyle = heatGradient;
        ctx.fillRect(barX, barY, barW * clampValue(state.heat, 0, 1), 10);
        ctx.fillStyle = '#475569';
        ctx.font = '700 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText(`動能轉熱 ${(state.heat * 100).toFixed(0)}%`, barX, barY - 7);
      }

      drawBrakeSpeedPanel(ctx, diagnostics, state, compact);
      drawBrakeCausalStrip(ctx, w, h, state);

      const materialName = state.material === 'copper' ? '銅' : state.material === 'aluminum' ? '鋁' : '塑膠';
      setText('brake-field-out', `${state.B.toFixed(2)} T`);
      setText('brake-start-out', `${state.omega0.toFixed(1)} rad/s`);
      setText('brake-speed-out', `${number('brake-speed').toFixed(2)}x`);
      $('brake-omega').innerHTML = `角速度 ${math('\\omega')} = ${state.omega.toFixed(2)} rad/s<small>無磁場參考仍為 ${state.omega0.toFixed(1)} rad/s</small>`;
      $('brake-current').innerHTML = `${math('|d\\Phi/dt|')} = ${(state.fluxRate * 1000).toFixed(1)} mWb/s<small>${math('\\varepsilon')} = ${state.emf.toFixed(3)} V；${materialName}渦流 ${math('I')} ≈ ${state.current.toFixed(2)} A</small>`;
      $('brake-torque').innerHTML = `磁力 ${math('F')} = ${state.force.toFixed(3)} N<small>${math('\\tau')} = ${state.torque.toFixed(4)} N·m，方向反抗轉動</small>`;
      $('brake-heat').innerHTML = `轉為熱 = ${(state.heat * 100).toFixed(0)}%<small>累積約 ${state.heatEnergy.toFixed(2)} J；無接觸仍耗散</small>`;
      $('brake-proof-motion').innerHTML = `${math('v=r\\omega')} = ${state.radiusM.toFixed(2)} × ${state.omega.toFixed(2)} = ${state.surfaceSpeed.toFixed(2)} m/s`;
      $('brake-proof-flux').innerHTML = `${math('|d\\Phi/dt|\\approx B\\ell v')} = ${(state.fluxRate * 1000).toFixed(1)} mWb/s`;
      $('brake-proof-current').innerHTML = `${math('\\varepsilon')} = ${state.emf.toFixed(3)} V；${math('I')} ≈ ${state.current.toFixed(2)} A，方向反抗 ${math('\\Delta\\Phi')}`;
      $('brake-proof-force').innerHTML = `${math('F\\approx I\\ell B')} = ${state.force.toFixed(3)} N；${math('\\tau')} ≈ ${state.torque.toFixed(4)} N·m`;
    }

    function polylinePoint(points, ratio) {
      let total = 0;
      const lengths = [];
      for (let i = 1; i < points.length; i += 1) {
        const length = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
        lengths.push(length);
        total += length;
      }
      let target = (((ratio % 1) + 1) % 1) * total;
      for (let i = 0; i < lengths.length; i += 1) {
        if (target <= lengths[i]) return pointOnSegment(points[i], points[i + 1], target / lengths[i]);
        target -= lengths[i];
      }
      return points[points.length - 1];
    }

    function drawPolylineParticles(ctx, points, count, phase, color, radius, reverse = false) {
      ctx.save();
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      for (let i = 0; i < count; i += 1) {
        const ratio = i / count + (reverse ? -phase : phase);
        const point = polylinePoint(points, ratio);
        ctx.beginPath();
        ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const motorCommutatorGap = .10;

    function motorState() {
      const voltage = number('motor-voltage');
      const B = number('motor-field');
      const turns = number('motor-turns');
      const load = number('motor-load');
      const area = .008;
      const angle = motorDynamics.angle;
      const omega = motorDynamics.omega;
      const contact = Math.abs(Math.cos(angle)) > Math.sin(motorCommutatorGap);
      const current = contact ? Math.max(0, (voltage - turns * B * area * omega * Math.abs(Math.cos(angle))) / 3.6) : 0;
      motorDynamics.current = current;
      const torque = turns * current * B * area * Math.abs(Math.cos(angle));
      const activeLength = .12;
      const sideForce = turns * current * activeLength * B;
      const halfTurn = ((Math.floor((angle + Math.PI / 2) / Math.PI) % 2) + 2) % 2;
      const stalled = omega < .05 && torque < load;
      return { voltage, B, turns, load, area, activeLength, sideForce, omega, angle, current, torque, halfTurn, contact, stalled };
    }

    function updateMotorVectorProof(state) {
      const proof = $('motor-vector-proof');
      proof.hidden = !$('motor-show-vector').checked;
      const key = `${state.halfTurn}:${state.contact}`;
      if (proof.hidden || proof.dataset.halfTurn === key) return;
      if (!state.contact) {
        $('motor-vector-a').innerHTML = math('I_A=0,\\quad\\mathbf F_A=\\mathbf 0');
        $('motor-vector-b').innerHTML = math('I_B=0,\\quad\\mathbf F_B=\\mathbf 0');
        proof.dataset.halfTurn = key;
        return;
      }
      const aUp = state.halfTurn === 1;
      $('motor-vector-a').innerHTML = math(`\\boldsymbol\\ell_A\\parallel ${aUp ? '+' : '-'}\\hat{\\mathbf y},\\quad\\mathbf F_A\\parallel ${aUp ? '-' : '+'}\\hat{\\mathbf z}`);
      $('motor-vector-b').innerHTML = math(`\\boldsymbol\\ell_B\\parallel ${aUp ? '-' : '+'}\\hat{\\mathbf y},\\quad\\mathbf F_B\\parallel ${aUp ? '+' : '-'}\\hat{\\mathbf z}`);
      proof.dataset.halfTurn = key;
    }

    function advanceMotor(dt) {
      const voltage = number('motor-voltage');
      const load = number('motor-load');
      const k = number('motor-turns') * number('motor-field') * .008;
      const steps = Math.max(1, Math.ceil(dt / .003));
      for (let i = 0; i < steps; i += 1) {
        const step = dt / steps;
        const coupling = Math.abs(Math.cos(motorDynamics.angle));
        motorDynamics.current = coupling > Math.sin(motorCommutatorGap)
          ? Math.max(0, (voltage - k * motorDynamics.omega * coupling) / 3.6) : 0;
        const torque = k * motorDynamics.current * coupling;
        const angularAcceleration = (torque - load - .012 * motorDynamics.omega) / .03;
        motorDynamics.omega = Math.max(0, motorDynamics.omega + angularAcceleration * step);
        motorDynamics.angle += motorDynamics.omega * step;
      }
    }

    function drawCommutator(ctx, center, radius, angle, halfTurn, showCurrent, showElectrons, phase) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#c56a28';
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, angle + .12, angle + Math.PI - .12);
      ctx.stroke();
      ctx.strokeStyle = '#e39b55';
      ctx.beginPath();
      ctx.arc(center.x, center.y, radius, angle + Math.PI + .12, angle + Math.PI * 2 - .12);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(center.x - radius - 34, center.y - 9, 26, 18);
      ctx.fillRect(center.x + radius + 8, center.y - 9, 26, 18);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText('電刷', center.x - radius - 21, center.y - 16);
      ctx.fillText('電刷', center.x + radius + 21, center.y - 16);
      if (showCurrent) {
        const sign = halfTurn === 0 ? 1 : -1;
        for (let i = 0; i < 8; i += 1) {
          const a = angle + sign * (phase * 1.8 + i / 8 * Math.PI * 2);
          ctx.fillStyle = '#fb923c';
          ctx.shadowColor = '#fb923c';
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(center.x + Math.cos(a) * radius, center.y + Math.sin(a) * radius, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (showElectrons) {
        const sign = halfTurn === 0 ? -1 : 1;
        for (let i = 0; i < 5; i += 1) {
          const a = angle + sign * (phase * 1.35 + i / 5 * Math.PI * 2);
          ctx.fillStyle = '#a78bfa';
          ctx.beginPath();
          ctx.arc(center.x + Math.cos(a) * (radius + 5), center.y + Math.sin(a) * (radius + 5), 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Torque against coil angle for the current speed: with the split ring the torque
    // stays one way (|cos theta|); without it, it would reverse every half turn.
    function drawMotorTorqueGraph(ctx, w, h, state, compact) {
      // On narrow screens there is no free corner beside the rotor, so skip the graph.
      if (compact || w < 760) return;
      const gw = Math.min(330, w * .30), gh = 128;
      const gx = w - gw - 16, gy = h - gh - 52;
      const k = state.turns * state.B * state.area;
      const torqueAt = (theta, split) => {
        const c = Math.cos(theta);
        if (Math.abs(c) <= Math.sin(motorCommutatorGap)) return 0;
        const current = Math.max(0, (state.voltage - k * state.omega * Math.abs(c)) / 3.6);
        return k * current * (split ? Math.abs(c) : c);
      };
      const peak = Math.max(.02, k * state.voltage / 3.6, state.load * 1.2);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.strokeStyle = 'rgba(148,163,184,.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 8); ctx.fill(); ctx.stroke();
      const px = gx + 30, pw = gw - 42, py = gy + 24, ph = gh - 44, mid = py + ph / 2;
      const yOf = tau => mid - tau / peak * ph / 2;
      ctx.strokeStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(px, mid); ctx.lineTo(px + pw, mid); ctx.moveTo(px, py); ctx.lineTo(px, py + ph); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.font = '600 10px "Times New Roman", "Tinos", serif'; ctx.textAlign = 'center';
      [0, 90, 180, 270, 360].forEach(deg => ctx.fillText(deg + '°', px + pw * deg / 360, py + ph + 13));
      const curve = (split, color, width, dash) => {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
        ctx.beginPath();
        for (let i = 0; i <= 180; i += 1) {
          const theta = i / 180 * 2 * Math.PI, x = px + pw * i / 180, y = yOf(torqueAt(theta, split));
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke(); ctx.setLineDash([]);
      };
      curve(false, 'rgba(100,116,139,.55)', 1.4, [4, 4]);
      curve(true, '#be123c', 2.4, []);
      ctx.strokeStyle = '#0f766e'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 3]);
      ctx.beginPath(); ctx.moveTo(px, yOf(state.load)); ctx.lineTo(px + pw, yOf(state.load)); ctx.stroke(); ctx.setLineDash([]);
      const angle = positiveModulo(state.angle, 2 * Math.PI);
      const markerX = px + pw * angle / (2 * Math.PI);
      ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.arc(markerX, yOf(state.contact ? state.torque : 0), 4.5, 0, 2 * Math.PI); ctx.fill();
      ctx.textAlign = 'left'; ctx.font = '700 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = '#334155'; ctx.fillText('力矩 τ – 線圈角 θ', gx + 10, gy + 15);
      ctx.font = '600 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = '#be123c'; ctx.fillText('有換向器', gx + gw - 150, gy + 15);
      ctx.fillStyle = '#64748b'; ctx.fillText('無換向器', gx + gw - 104, gy + 15);
      ctx.fillStyle = '#0f766e'; ctx.fillText('負載', gx + gw - 56, gy + 15);
      ctx.fillStyle = '#64748b'; ctx.fillText('0', px - 12, mid + 4);
      ctx.restore();
    }

    function drawMotorDiagram() {
      const { ctx, w, h } = resizeCanvas($('motor-canvas'));
      const state = motorState();
      const compact = w < 620;
      const currentOn = $('motor-show-current').checked && state.contact;
      const electronsOn = $('motor-show-electrons').checked && currentOn;
      const fieldOn = $('motor-show-field').checked;
      const forceOn = $('motor-show-force').checked && ['all', 'force', 'torque'].includes(activeMotorLayer);
      const alpha = state.angle;
      const cx = w / 2, cy = h * .39;
      const radius = Math.min(w * .27, h * .29);
      ctx.fillStyle = '#f6f8f7'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#d1dbdd'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(cx, cy, radius + 22, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([5, 6]); ctx.strokeStyle = '#cad6d7';
      ctx.beginPath(); ctx.moveTo(cx - radius - 42, cy); ctx.lineTo(cx + radius + 42, cy);
      ctx.moveTo(cx, cy - radius - 30); ctx.lineTo(cx, cy + radius + 30); ctx.stroke(); ctx.setLineDash([]);
      const magnetWidth = Math.min(w * .13, 115), magnetHeight = radius * 1.56;
      const magnetLeft = Math.max(9, cx - radius - magnetWidth - 47);
      const magnetRight = Math.min(w - magnetWidth - 9, cx + radius + 47);
      const drawPole = (x, color, text) => {
        const fill = ctx.createLinearGradient(x, 0, x + magnetWidth, 0);
        fill.addColorStop(0, '#54636b'); fill.addColorStop(1, color);
        ctx.fillStyle = fill; ctx.fillRect(x, cy - magnetHeight / 2, magnetWidth, magnetHeight);
        ctx.fillStyle = color; ctx.fillRect(x + (text === 'N' ? magnetWidth - 10 : 0), cy - magnetHeight / 2 + 8, 10, magnetHeight - 16);
        ctx.fillStyle = '#fff'; ctx.font = `700 ${compact ? 20 : 28}px "Times New Roman", "Tinos", serif`;
        ctx.textAlign = 'center'; ctx.fillText(text, x + magnetWidth / 2, cy + 9);
      };
      drawPole(magnetLeft, '#a84f4a', 'N');
      drawPole(magnetRight, '#427a97', 'S');
      if (fieldOn) {
        ctx.strokeStyle = 'rgba(55,119,157,.48)'; ctx.fillStyle = 'rgba(55,119,157,.48)';
        for (const offset of [-.60, -.30, 0, .30, .60]) {
          const y = cy + offset * radius;
          drawArrow(ctx, magnetLeft + magnetWidth + 12, y, magnetRight - 13, y, 'rgba(55,119,157,.36)');
        }
      }
      const a = { x: cx - radius * Math.cos(alpha), y: cy + radius * Math.sin(alpha) };
      const b = { x: cx + radius * Math.cos(alpha), y: cy - radius * Math.sin(alpha) };
      ctx.strokeStyle = '#92572f'; ctx.lineWidth = compact ? 12 : 17; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#dea16c'; ctx.lineWidth = compact ? 4 : 6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y - 2); ctx.lineTo(b.x, b.y - 2); ctx.stroke();
      ctx.fillStyle = '#263d46'; ctx.beginPath(); ctx.arc(cx, cy, compact ? 12 : 17, 0, 2 * Math.PI); ctx.fill();
      const currentUpA = state.halfTurn === 1;
      for (const [index, point] of [a, b].entries()) {
        const up = index === 0 ? currentUpA : !currentUpA;
        ctx.fillStyle = '#fff9f1'; ctx.strokeStyle = '#a65a2e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(point.x, point.y, compact ? 12 : 16, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#263d46'; ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", serif`;
        ctx.textAlign = 'center';
        ctx.fillText(index === 0 ? 'A' : 'B', point.x, point.y - (compact ? 19 : 24));
        if (currentOn) {
          ctx.fillStyle = '#a65a2e'; ctx.strokeStyle = '#a65a2e'; ctx.lineWidth = 3;
          if (up) { ctx.beginPath(); ctx.arc(point.x, point.y, 4, 0, 2 * Math.PI); ctx.fill(); }
          else { ctx.beginPath(); ctx.moveTo(point.x - 5, point.y - 5); ctx.lineTo(point.x + 5, point.y + 5);
            ctx.moveTo(point.x + 5, point.y - 5); ctx.lineTo(point.x - 5, point.y + 5); ctx.stroke(); }
        }
        if (forceOn && state.current > .01) {
          const sign = up ? -1 : 1;
          drawArrow(ctx, point.x + (index ? 22 : -22), point.y, point.x + (index ? 22 : -22), point.y + sign * (compact ? 38 : 60), '#bf4f56');
        }
      }
      if (currentOn) {
        const progress = ((time * .55) % 1 + 1) % 1;
        const from = currentUpA ? a : b, to = currentUpA ? b : a;
        instrumentParticle(ctx, from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress, '#e89845', compact ? 3 : 4);
        if (electronsOn) instrumentParticle(ctx, to.x + (from.x - to.x) * progress, to.y + (from.y - to.y) * progress, '#8c73bc', compact ? 2.5 : 3);
      }
      const ringY = h * .80, ringR = compact ? 27 : 34;
      ctx.strokeStyle = '#788a8d'; ctx.lineWidth = compact ? 3 : 4;
      ctx.beginPath(); ctx.moveTo(cx, cy + 20); ctx.lineTo(cx, ringY - ringR - 8); ctx.stroke();
      for (let side = 0; side < 2; side += 1) {
        ctx.strokeStyle = side ? '#cf8a53' : '#9f562d'; ctx.lineWidth = 9; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.arc(cx, ringY, ringR, -alpha + Math.PI / 2 + motorCommutatorGap + side * Math.PI, -alpha + 3 * Math.PI / 2 - motorCommutatorGap + side * Math.PI); ctx.stroke();
      }
      ctx.fillStyle = '#865330'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", serif`; ctx.textAlign = 'center';
      for (let side = 0; side < 2; side += 1) {
        const mid = -alpha + Math.PI + side * Math.PI;
        ctx.fillText(side ? 'B' : 'A', cx + (ringR + 13) * Math.cos(mid), ringY + (ringR + 13) * Math.sin(mid) + 4);
      }
      ctx.fillStyle = '#34434a';
      ctx.fillRect(cx - ringR - 25, ringY - 7, 19, 14);
      ctx.fillRect(cx + ringR + 6, ringY - 7, 19, 14);
      ctx.strokeStyle = '#53646b'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx - ringR - 25, ringY); ctx.lineTo(cx - ringR - 45, ringY); ctx.lineTo(cx - ringR - 45, h - 30);
      ctx.lineTo(cx - 42, h - 30);
      ctx.moveTo(cx + ringR + 25, ringY); ctx.lineTo(cx + ringR + 45, ringY); ctx.lineTo(cx + ringR + 45, h - 30);
      ctx.lineTo(cx + 42, h - 30); ctx.stroke();
      ctx.fillStyle = '#283a43'; ctx.fillRect(cx - 42, h - 42, 84, 25);
      ctx.fillStyle = '#f9f4eb'; ctx.font = '700 14px "Times New Roman", "Tinos", serif'; ctx.textAlign = 'center';
      ctx.fillText(`−  ${state.voltage.toFixed(1)} V  +`, cx, h - 25);
      ctx.fillStyle = '#52636b'; ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'left'; ctx.fillText('俯視轉子', 13, 24);
      ctx.fillText('⊙ 向外　⊗ 向內', 13, 44);
      if (!compact) { ctx.textAlign = 'right'; ctx.fillText('每半轉，分裂環交換電刷接點', w - 18, h - 28); }
      drawMotorTorqueGraph(ctx, w, h, state, compact);
      setText('motor-voltage-out', `${state.voltage.toFixed(1)} V`);
      setText('motor-field-out', `${state.B.toFixed(2)} T`);
      setText('motor-turns-out', state.turns.toFixed(0));
      setText('motor-load-out', `${state.load.toFixed(2)} N·m`);
      setText('motor-speed-out', `${number('motor-speed').toFixed(2)}x`);
      $('motor-current').innerHTML = `線圈電流 ${math('I')} = ${state.current.toFixed(2)} A<small>${state.contact ? `${math('I=(V-\\varepsilon_{\\rm back})/R')}；反電動勢隨轉速變化` : '電刷跨絕緣縫，暫時斷電'}</small>`;
      $('motor-torque').innerHTML = `電磁力矩 ${math('\\tau')} = ${state.torque.toFixed(2)} N·m<small>${math('\\tau=NIAB|\\cos\\theta|')}；負載 ${state.load.toFixed(2)} N·m</small>`;
      $('motor-speed-badge').innerHTML = `轉速 ${(state.omega * 60 / (2 * Math.PI)).toFixed(0)} rpm<small>${state.stalled ? '力矩不足，轉子停止' : '電磁力矩扣除負載與阻力後加速'}</small>`;
      $('motor-commutator').innerHTML = state.contact ? `換向器：${state.halfTurn ? 'A' : 'B'} 接正極<small>在力矩趨零處交換線圈電流方向</small>` : '換向器：電刷位於絕緣縫<small>電流暫斷；轉子靠慣性越過</small>';
      setText('motor-proof-current', state.contact ? `A 側 ${currentUpA ? '⊙' : '⊗'}；B 側 ${currentUpA ? '⊗' : '⊙'}（俯視）` : '兩側導線暫無電流');
      $('motor-proof-field').innerHTML = `磁場 ${math('B')} = ${state.B.toFixed(2)} T，由 N → S`;
      $('motor-proof-force').innerHTML = state.contact ? `兩側受力相反；每側 ${math('F')} ≈ ${state.sideForce.toFixed(2)} N` : '兩側磁力皆為零';
      $('motor-proof-torque').innerHTML = `電磁力矩 ${math('\\tau')} = ${state.torque.toFixed(3)} N·m`;
    }

    function drawMotor() {
      const state = motorState();
      updateMotorVectorProof(state);
      if (emRenderView.motor === 'diagram') return drawMotorDiagram();
      const canvas = $('motor-canvas');
      const { ctx, w, h } = resizeCanvas(canvas);
      const compact = w < 720;
      const showField = $('motor-show-field').checked;
      const showCurrent = $('motor-show-current').checked && state.contact && ['all', 'current', 'force', 'torque'].includes(activeMotorLayer);
      const showElectrons = $('motor-show-electrons').checked && showCurrent;
      const showForce = $('motor-show-force').checked && state.current > .01 && ['all', 'force', 'torque'].includes(activeMotorLayer);
      const showTorque = state.current > .01 && ['all', 'torque'].includes(activeMotorLayer);
      const background = ctx.createLinearGradient(0, 0, 0, h);
      background.addColorStop(0, '#f8fafc');
      background.addColorStop(1, '#e7edf2');
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
      const sceneBottom = h - (compact ? 132 : 148);
      ctx.fillStyle = 'rgba(255,255,255,.72)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(10, 10, w - 20, sceneBottom - 16, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dbe3e9';
      ctx.beginPath();
      ctx.moveTo(11, sceneBottom - 66);
      ctx.lineTo(w - 11, sceneBottom - 66);
      ctx.lineTo(w - 11, sceneBottom - 7);
      ctx.lineTo(11, sceneBottom - 7);
      ctx.closePath();
      ctx.fill();

      const origin = { x: w * (compact ? .49 : .48), y: sceneBottom * .55 };
      const scale = Math.min(w / (compact ? 8.4 : 10.8), sceneBottom / 8.2);
      const northBox = { x: -2.55, y: -1.38, z: -1.15, w: .92, h: 2.76, d: 2.30 };
      const southBox = { x: 1.63, y: -1.38, z: -1.15, w: .92, h: 2.76, d: 2.30 };
      drawIsoCuboid(ctx, origin, southBox, scale, { front: '#2563eb', side: '#1e3a8a', top: '#60a5fa' }, 'S');

      if (showField) {
        [-.85, 0, .85].forEach(y => {
          [-.62, 0, .62].forEach(z => {
            drawIsoArrow(ctx, origin, { x: -1.52, y, z }, { x: 1.52, y, z }, scale, `rgba(37,99,235,${.45 + state.B * .35})`, '');
          });
        });
      }
      drawIsoCuboid(ctx, origin, northBox, scale, { front: '#dc2626', side: '#991b1b', top: '#f87171' }, 'N');
      drawSceneLabel(ctx, 20, 20, `等角視圖：B 由 N → S（${state.B.toFixed(2)} T）`);
      const triad = { x: 62, y: sceneBottom - 82 };
      drawArrow(ctx, triad.x, triad.y, triad.x + 40, triad.y + 23, '#2563eb');
      drawArrow(ctx, triad.x, triad.y, triad.x, triad.y - 45, '#0f766e');
      drawArrow(ctx, triad.x, triad.y, triad.x - 40, triad.y + 23, '#7c3aed');
      ctx.font = '800 10px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillStyle = '#2563eb';
      ctx.fillText('+x（B）', triad.x + 43, triad.y + 26);
      ctx.fillStyle = '#0f766e';
      ctx.fillText('+y', triad.x + 5, triad.y - 42);
      ctx.fillStyle = '#7c3aed';
      ctx.fillText('+z', triad.x - 57, triad.y + 27);

      const radial = { x: Math.cos(state.angle) * 1.06, z: Math.sin(state.angle) * 1.06 };
      const topAWorld = { x: -radial.x, y: 1.25, z: -radial.z };
      const topBWorld = { x: radial.x, y: 1.25, z: radial.z };
      const bottomBWorld = { x: radial.x, y: -1.25, z: radial.z };
      const bottomAWorld = { x: -radial.x, y: -1.25, z: -radial.z };
      const topA = isoPoint(origin, topAWorld.x, topAWorld.y, topAWorld.z, scale);
      const topB = isoPoint(origin, topBWorld.x, topBWorld.y, topBWorld.z, scale);
      const bottomB = isoPoint(origin, bottomBWorld.x, bottomBWorld.y, bottomBWorld.z, scale);
      const bottomA = isoPoint(origin, bottomAWorld.x, bottomAWorld.y, bottomAWorld.z, scale);
      const loop = [topA, topB, bottomB, bottomA, topA];
      ctx.save();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = compact ? 7 : 10;
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(180,83,9,.3)';
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(loop[0].x, loop[0].y);
      loop.slice(1).forEach(point => ctx.lineTo(point.x, point.y));
      ctx.stroke();
      ctx.restore();

      const shaftTop = isoPoint(origin, 0, 1.75, 0, scale);
      const shaftBottom = isoPoint(origin, 0, -1.85, 0, scale);
      ctx.save();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = compact ? 7 : 9;
      ctx.beginPath();
      ctx.moveTo(shaftTop.x, shaftTop.y);
      ctx.lineTo(shaftBottom.x, shaftBottom.y);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(origin.x, origin.y, 10, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const currentReversed = state.halfTurn === 1;
      const leftCurrentUp = currentReversed;
      const route = currentReversed ? [...loop].reverse() : loop;
      if (showCurrent) {
        drawPolylineParticles(ctx, route, compact ? 13 : 18, time * .22, '#fb923c', 3.6);
        const leftFrom = pointOnSegment(topA, bottomA, leftCurrentUp ? .72 : .28);
        const leftTo = pointOnSegment(topA, bottomA, leftCurrentUp ? .28 : .72);
        const rightFrom = pointOnSegment(topB, bottomB, leftCurrentUp ? .28 : .72);
        const rightTo = pointOnSegment(topB, bottomB, leftCurrentUp ? .72 : .28);
        drawArrow(ctx, leftFrom.x, leftFrom.y, leftTo.x, leftTo.y, '#f97316');
        drawArrow(ctx, rightFrom.x, rightFrom.y, rightTo.x, rightTo.y, '#f97316');
      }
      if (showElectrons) drawPolylineParticles(ctx, route, compact ? 9 : 13, time * .17, '#a78bfa', 2.4, true);

      const leftMid = pointOnSegment(topA, bottomA, .5);
      const rightMid = pointOnSegment(topB, bottomB, .5);
      if (showCurrent) {
        ctx.save();
        ctx.font = `800 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.fillStyle = '#c2410c';
        ctx.textAlign = 'right';
        ctx.fillText(`I${leftCurrentUp ? '↑' : '↓'}`, leftMid.x - 13, leftMid.y - 24);
        ctx.textAlign = 'left';
        ctx.fillText(`I${leftCurrentUp ? '↓' : '↑'}`, rightMid.x + 13, rightMid.y - 24);
        ctx.restore();
      }
      const leftOut = leftCurrentUp ? '−z' : '+z';
      const rightOut = leftCurrentUp ? '+z' : '−z';
      if (showForce && state.B > .001) {
        const leftForceSign = leftCurrentUp ? -1 : 1;
        const rightForceSign = -leftForceSign;
        drawIsoArrow(ctx, origin, { x: topAWorld.x, y: 0, z: topAWorld.z }, { x: topAWorld.x, y: 0, z: topAWorld.z + leftForceSign * .9 }, scale, '#be123c', `F${leftOut}`);
        drawIsoArrow(ctx, origin, { x: topBWorld.x, y: 0, z: topBWorld.z }, { x: topBWorld.x, y: 0, z: topBWorld.z + rightForceSign * .9 }, scale, '#be123c', `F${rightOut}`);
      }

      const commutatorCenter = isoPoint(origin, 0, -1.72, 0, scale);
      ctx.save();
      ctx.translate(commutatorCenter.x, commutatorCenter.y);
      ctx.rotate(-.52);
      ctx.strokeStyle = '#c56a28';
      ctx.lineWidth = compact ? 10 : 13;
      ctx.beginPath();
      ctx.ellipse(0, 0, compact ? 30 : 38, compact ? 17 : 21, 0, .12, Math.PI - .12);
      ctx.stroke();
      ctx.strokeStyle = '#e39b55';
      ctx.beginPath();
      ctx.ellipse(0, 0, compact ? 30 : 38, compact ? 17 : 21, 0, Math.PI + .12, Math.PI * 2 - .12);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#334155';
      ctx.fillRect(commutatorCenter.x - (compact ? 54 : 68), commutatorCenter.y - 8, compact ? 24 : 30, 16);
      ctx.fillRect(commutatorCenter.x + (compact ? 30 : 38), commutatorCenter.y - 8, compact ? 24 : 30, 16);

      const batteryY = sceneBottom - 38;
      const batteryX = origin.x - 34;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(commutatorCenter.x - (compact ? 54 : 68), commutatorCenter.y);
      ctx.lineTo(origin.x - (compact ? 92 : 128), commutatorCenter.y);
      ctx.lineTo(origin.x - (compact ? 92 : 128), batteryY + 12);
      ctx.lineTo(batteryX, batteryY + 12);
      ctx.moveTo(commutatorCenter.x + (compact ? 54 : 68), commutatorCenter.y);
      ctx.lineTo(origin.x + (compact ? 92 : 128), commutatorCenter.y);
      ctx.lineTo(origin.x + (compact ? 92 : 128), batteryY + 12);
      ctx.lineTo(batteryX + 68, batteryY + 12);
      ctx.stroke();
      ctx.fillStyle = '#334155';
      ctx.fillRect(batteryX, batteryY, 68, 24);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 14px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.textAlign = 'center';
      ctx.fillText(`−  ${state.voltage.toFixed(1)} V  +`, origin.x, batteryY + 17);
      if (!compact) drawSceneLabel(ctx, commutatorCenter.x + 54, commutatorCenter.y - 18, '分裂環：每半圈換向', 'left');

      if (showTorque) {
        const torqueCenter = isoPoint(origin, 0, 1.62, 0, scale);
        const arcRadiusX = compact ? 34 : 47;
        const arcRadiusY = compact ? 15 : 21;
        ctx.save();
        ctx.strokeStyle = state.stalled ? '#94a3b8' : '#0f766e';
        ctx.fillStyle = state.stalled ? '#94a3b8' : '#0f766e';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(torqueCenter.x, torqueCenter.y, arcRadiusX, arcRadiusY, 0, .2, Math.PI * 1.8);
        ctx.stroke();
        const arrowX = torqueCenter.x + Math.cos(Math.PI * 1.8) * arcRadiusX;
        const arrowY = torqueCenter.y + Math.sin(Math.PI * 1.8) * arcRadiusY;
        ctx.beginPath();
        ctx.moveTo(arrowX, arrowY);
        ctx.lineTo(arrowX - 10, arrowY - 2);
        ctx.lineTo(arrowX - 4, arrowY + 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        drawSceneLabel(ctx, w * .5, compact ? 65 : 22, state.stalled ? '負載過大：無法啟動' : '兩側 F 形成繞軸力矩', 'center');
      }

      setText('motor-voltage-out', `${state.voltage.toFixed(1)} V`);
      setText('motor-field-out', `${state.B.toFixed(2)} T`);
      setText('motor-turns-out', state.turns.toFixed(0));
      setText('motor-load-out', `${state.load.toFixed(2)} N·m`);
      setText('motor-speed-out', `${number('motor-speed').toFixed(2)}x`);
      $('motor-current').innerHTML = `線圈電流 ${math('I')} = ${state.current.toFixed(2)} A<small>${state.contact ? `${math('I=(V-\\varepsilon_{\\rm back})/R')}；橘色為傳統電流` : '電刷跨絕緣縫，暫時斷電'}</small>`;
      $('motor-torque').innerHTML = `電磁力矩 ${math('\\tau')} = ${state.torque.toFixed(2)} N·m<small>${math('\\tau=NIAB|\\cos\\theta|')}；負載 ${state.load.toFixed(2)} N·m</small>`;
      $('motor-speed-badge').innerHTML = `轉速 = ${(state.omega * 60 / (Math.PI * 2)).toFixed(0)} rpm<small>${state.stalled ? '電磁力矩不足以克服負載' : '電壓、反電動勢與負載共同決定'}</small>`;
      $('motor-commutator').innerHTML = state.contact ? `換向器：${state.halfTurn === 0 ? 'B 接正極' : 'A 接正極'}<small>跨過半圈時交換線圈電流方向</small>` : '換向器：電刷位於絕緣縫<small>電流暫斷；轉子靠慣性越過</small>';
      $('motor-proof-current').innerHTML = state.contact ? `A 側 ${math('I')}${leftCurrentUp ? '↑' : '↓'}；B 側 ${math('I')}${leftCurrentUp ? '↓' : '↑'}（每半圈換向）` : '兩側導線暫無電流';
      $('motor-proof-field').innerHTML = `${math('B')} = ${state.B.toFixed(2)} T，由 N → S（向右）`;
      $('motor-proof-force').innerHTML = state.contact ? `A 側 ${math('F_A')}${leftOut}；B 側 ${math('F_B')}${rightOut}；每側約 ${state.sideForce.toFixed(2)} N` : '兩側磁力皆為零';
      $('motor-proof-torque').innerHTML = `兩力形成力偶；${math('\\tau')} = ${state.torque.toFixed(3)} N·m`;
      if (emRenderView.motor === 'apparatus') ensureEmThree();
      if (emRenderView.motor === 'apparatus' && window.emThree) window.emThree.renderMotor({
        angle: state.angle, halfTurn: state.halfTurn, current: state.current, maxCurrent: 3,
        turns: state.turns, B: state.B, time,
        showCurrent, showElectrons, showField, showForce, showTorque, stalled: state.stalled, contact: state.contact
      });
    }

    function drawGenerator() {
      const { ctx, w, h } = resizeCanvas($('generator-canvas'));
      const compact = w < 620;
      const B = number('gen-field'), turns = number('gen-turns');
      const rpm = number('gen-rpm'), resistance = number('gen-resistance');
      const omega = 2 * Math.PI * rpm / 60, theta = generatorAngle;
      const fluxMax = turns * B * .01;
      const fluxRaw = fluxMax * Math.cos(theta);
      const flux = Math.abs(fluxRaw) < 1e-9 ? 0 : fluxRaw;
      const emfMax = fluxMax * omega;
      const emfRaw = emfMax * Math.sin(theta);
      const emf = Math.abs(emfRaw) < 1e-9 ? 0 : emfRaw;
      const power = emf * emf / resistance;
      setText('gen-field-out', `${B.toFixed(2)} T`);
      setText('gen-turns-out', String(turns));
      setText('gen-rpm-out', `${rpm} rpm`);
      $('gen-resistance-out').innerHTML = `${resistance} ${math('\\Omega')}`;
      $('gen-flux').innerHTML = `磁通鏈結 ${math('N\\Phi')} = ${flux.toFixed(2)} Wb·turn<small>${math('N\\Phi=NBA\\cos\\theta')}；${math('A=0.010\\,\\mathrm{m}^2')}</small>`;
      $('gen-emf').innerHTML = `感應電壓 ${math('\\varepsilon')} = ${emf.toFixed(2)} V<small>${math('\\varepsilon=-\\frac{d(N\\Phi)}{dt}=NBA\\omega\\sin\\theta')}</small>`;
      $('gen-power').innerHTML = `負載功率 ${math('P')} = ${power.toFixed(2)} W<small>理想純電阻：${math('P=\\varepsilon^2/R')}；阻力矩 ${math('\\tau=P/\\omega')} = ${(omega > 0 ? power / omega : 0).toFixed(3)} N·m</small>`;
      $('gen-speed-badge').innerHTML = `轉速 ${rpm} rpm<small>${math('\\theta')} = ${(positiveModulo(theta, 2 * Math.PI) * 180 / Math.PI).toFixed(0)}°；每秒 ${(rpm / 60).toFixed(2)} 圈</small>`;
      ctx.fillStyle = '#f4f7f8'; ctx.fillRect(0, 0, w, h);
      const top = h * .59;
      ctx.fillStyle = '#d5dedf';
      ctx.beginPath(); ctx.moveTo(w * .05, top - 6); ctx.lineTo(w * .93, top - 6);
      ctx.lineTo(w * .97, top + 17); ctx.lineTo(w * .08, top + 17); ctx.closePath(); ctx.fill();
      const magnetY = h * .23, magnetH = h * .25;
      const magnetW = w * (compact ? .16 : .13);
      const leftX = w * (compact ? .05 : .12);
      const rightX = w * (compact ? .79 : .74);
      const magnet = (x, color, label) => {
        const g = ctx.createLinearGradient(x, 0, x + magnetW, 0);
        g.addColorStop(0, color); g.addColorStop(1, label === 'N' ? '#f08080' : '#6a9df3');
        ctx.fillStyle = g; ctx.fillRect(x, magnetY, magnetW, magnetH);
        ctx.fillStyle = '#9ba7aa'; ctx.fillRect(x + magnetW * .16, magnetY + magnetH, magnetW * .68, top - magnetY - magnetH);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${compact ? 22 : 32}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'center'; ctx.fillText(label, x + magnetW / 2, magnetY + magnetH * .56);
      };
      magnet(leftX, '#ad3939', 'N'); magnet(rightX, '#2e5bad', 'S');
      if ($('gen-show-field').checked) {
        for (let j = -1; j <= 1; j += 1) {
          const y = magnetY + magnetH * (.5 + j * .24);
          drawArrow(ctx, leftX + magnetW + 10, y, rightX - 12, y, 'rgba(42,100,161,.35)');
        }
      }
      const cx = w * .5, cy = h * .34;
      const coilHalf = w * (compact ? .11 : .115);
      const height = h * .17;
      const project = (r, y) => ({ x: cx + coilHalf * (Math.sin(theta) - .25 * Math.cos(theta)) * r,
        y: cy + y * height + coilHalf * .17 * Math.cos(theta) * r });
      const a = project(-1, -1), b = project(1, -1), c = project(1, 1), d = project(-1, 1);
      ctx.save(); ctx.strokeStyle = '#9a5427'; ctx.lineWidth = compact ? 7 : 10;
      ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(132,75,33,.24)'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y);
      ctx.moveTo(d.x, d.y); ctx.lineTo(a.x, a.y); ctx.stroke(); ctx.restore();
      const ringY = top - 58, ringGap = compact ? 15 : 22;
      ctx.strokeStyle = '#aa6333'; ctx.lineWidth = compact ? 3 : 4;
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(cx + ringGap, ringY);
      ctx.moveTo(d.x, d.y); ctx.lineTo(cx - ringGap, ringY); ctx.stroke();
      ctx.strokeStyle = '#56616c'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(cx, magnetY - 32); ctx.lineTo(cx, top - 30); ctx.stroke();
      const handleX = cx + (compact ? 24 : 34);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx, magnetY - 32); ctx.lineTo(handleX, magnetY - 32);
      ctx.lineTo(handleX, magnetY - 49); ctx.stroke();
      ctx.fillStyle = '#a26a42'; ctx.beginPath(); ctx.arc(handleX, magnetY - 49, 7, 0, 2 * Math.PI); ctx.fill();
      [-ringGap, ringGap].forEach((dx, j) => {
        ctx.strokeStyle = '#b46b38'; ctx.lineWidth = 7; ctx.beginPath();
        ctx.ellipse(cx + dx, ringY, compact ? 13 : 18, 7, 0, 0, 2 * Math.PI); ctx.stroke();
        ctx.fillStyle = '#374b57'; ctx.fillRect(cx + dx - 5, ringY + 7, 10, 13);
        if ($('gen-show-current').checked && Math.abs(emf) > .02) {
          const dir = emf > 0 ? -1 : 1;
          const dotX = cx + dx + Math.cos(time * 8 * dir + j) * (compact ? 13 : 18);
          instrumentParticle(ctx, dotX, ringY + Math.sin(time * 8 * dir + j) * 7, '#eaa04e', 3);
        }
      });
      const lamp = { x: w * (compact ? .89 : .84), y: top - 40 };
      ctx.strokeStyle = '#526476'; ctx.lineWidth = 2.4; ctx.beginPath();
      ctx.moveTo(cx - ringGap, ringY + 20); ctx.lineTo(cx - ringGap, top - 20);
      ctx.lineTo(lamp.x - 16, top - 20); ctx.lineTo(lamp.x - 16, lamp.y);
      ctx.moveTo(cx + ringGap, ringY + 20); ctx.lineTo(cx + ringGap, top - 10);
      ctx.lineTo(lamp.x + 16, top - 10); ctx.lineTo(lamp.x + 16, lamp.y); ctx.stroke();
      if ($('gen-show-current').checked && emfMax > 0 && Math.abs(emf) > .02) {
        ctx.save(); ctx.globalAlpha = Math.max(.28, Math.min(1, Math.abs(emf / emfMax)));
        const direction = -Math.sign(emf);
        for (let j = 0; j < 3; j += 1) {
          const portion = positiveModulo(time * 1.4 * direction + j / 3, 1);
          const upperX = cx - ringGap + (lamp.x - 16 - cx + ringGap) * portion;
          const lowerX = lamp.x + 16 + (cx + ringGap - lamp.x - 16) * portion;
          instrumentParticle(ctx, upperX, top - 20, '#e98638', compact ? 3 : 4);
          instrumentParticle(ctx, lowerX, top - 10, '#e98638', compact ? 3 : 4);
        }
        ctx.restore();
      }
      const glow = emfMax ? Math.min(1, Math.sqrt(power / Math.max(.001, emfMax * emfMax / resistance))) : 0;
      ctx.fillStyle = `rgba(250,199,70,${.16 + glow * .8})`;
      ctx.shadowColor = '#f3c04b'; ctx.shadowBlur = 20 * glow;
      ctx.beginPath(); ctx.arc(lamp.x, lamp.y, compact ? 13 : 19, 0, 2 * Math.PI); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#615843'; ctx.lineWidth = 2; ctx.stroke();
      drawSceneLabel(ctx, compact ? 8 : 16, 13, '機械轉動 → 磁通改變 → 交流電');
      const chart = { x: w * .10, y: h * .68, w: w * .80, h: h * .25 };
      ctx.fillStyle = '#fff'; ctx.fillRect(chart.x, chart.y, chart.w, chart.h);
      ctx.strokeStyle = '#cbd5dc'; ctx.strokeRect(chart.x, chart.y, chart.w, chart.h);
      const fluxMid = chart.y + chart.h * .27, emfMid = chart.y + chart.h * .73;
      ctx.strokeStyle = '#d9e1e5'; ctx.lineWidth = 1;
      for (const mid of [fluxMid, emfMid]) {
        ctx.beginPath(); ctx.moveTo(chart.x, mid); ctx.lineTo(chart.x + chart.w, mid); ctx.stroke();
      }
      ctx.fillStyle = '#677882'; ctx.font = `11px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      for (let i = 0; i <= 4; i += 1) {
        const x = chart.x + chart.w * i / 4;
        ctx.strokeStyle = '#edf1f3'; ctx.beginPath(); ctx.moveTo(x, chart.y); ctx.lineTo(x, chart.y + chart.h); ctx.stroke();
        if (i < 4) ctx.fillText(['0', '半圈', '一圈', '一圈半'][i], x, chart.y + chart.h + 13);
      }
      const graph = (fn, mid, color) => {
        ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.beginPath();
        for (let i = 0; i <= 240; i += 1) {
          const x = chart.x + chart.w * i / 240;
          const y = mid - fn(i / 240 * 4 * Math.PI) * chart.h * .19;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      };
      graph(Math.cos, fluxMid, '#3a739a');
      graph(Math.sin, emfMid, '#b35a3e');
      if (rpm > 0) {
        // Counter-torque from the induced current: tau = (NBA)^2 omega sin^2(theta) / R, never negative.
        ctx.save(); ctx.setLineDash([6, 4]);
        graph(phase => Math.sin(phase) ** 2, emfMid, '#be123c');
        ctx.restore();
      }
      const markerX = chart.x + chart.w * positiveModulo(theta, 4 * Math.PI) / (4 * Math.PI);
      ctx.strokeStyle = '#70808a'; ctx.setLineDash([4, 4]); ctx.beginPath();
      ctx.moveTo(markerX, chart.y); ctx.lineTo(markerX, chart.y + chart.h); ctx.stroke(); ctx.setLineDash([]);
      const marker = (y, color) => {
        ctx.fillStyle = '#fff'; ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(markerX, y, compact ? 4 : 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      };
      marker(fluxMid - Math.cos(theta) * chart.h * .19, '#3a739a');
      marker(emfMid - Math.sin(theta) * chart.h * .19, '#b35a3e');
      ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#3a739a'; ctx.fillText('磁通', chart.x + chart.w + 4, fluxMid + 4);
      ctx.fillStyle = '#b35a3e'; ctx.fillText('電壓', chart.x + chart.w + 4, emfMid + 4);
      if (rpm > 0) {
        ctx.fillStyle = '#be123c'; ctx.fillText('阻力矩', chart.x + chart.w + 4, emfMid - chart.h * .19 + 4);
        if (!compact) {
          ctx.textAlign = 'right'; ctx.font = '600 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.fillText('紅虛線：感應電流受磁力形成的阻力矩 ∝ sin²θ，永遠反抗轉動；外力要一直做功', chart.x + chart.w, chart.y - 6);
        }
      }
      if (emRenderView.generator === 'apparatus') ensureEmThree();
      if (emRenderView.generator === 'apparatus' && window.emThree) window.emThree.renderGenerator({
        angle: theta, current: emf / resistance, maxCurrent: .5, turns, B, time,
        showCurrent: $('gen-show-current').checked, showElectrons: false,
        showField: $('gen-show-field').checked, showForce: false
      });
      if (emRenderView.generator === 'apparatus') {
        drawGeneratorPhase(theta, flux, fluxMax, emf, emfMax, rpm);
        drawGeneratorCircuit(emf / resistance);
      }
    }

    function drawGeneratorCircuit(current) {
      const { ctx, w, h } = resizeCanvas($('generator-circuit-canvas'), 120);
      if (!w || !h) return;
      const ax = w * .15, bx = w * .85, meterX = w * .39, lampX = w * .66;
      const topY = h * .34, bottomY = h * .69;
      const compact = w < 500;
      const lit = Math.min(1, Math.abs(current) / .25);
      setText('generator-circuit-current', `${current > .005 ? '+' : ''}${current.toFixed(2)} A`);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#41677b'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(ax, topY); ctx.lineTo(ax, bottomY);
      ctx.lineTo(bx, bottomY); ctx.lineTo(bx, topY); ctx.stroke();
      for (const [x, name] of [[ax, 'A'], [bx, 'B']]) {
        ctx.fillStyle = '#bd774b'; ctx.strokeStyle = '#6d4c39'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x, topY, 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#52636d'; ctx.font = '700 13px "Times New Roman", "Tinos", serif';
        ctx.textAlign = 'center'; ctx.fillText(name, x, topY - 12);
      }
      if (Math.abs(current) > .005) {
        ctx.fillStyle = '#ae513b'; ctx.font = '700 17px "Times New Roman", "Tinos", serif';
        ctx.fillText(current > 0 ? '+' : '−', ax - 16, topY + 5);
        ctx.fillText(current > 0 ? '−' : '+', bx + 16, topY + 5);
        const direction = Math.sign(current);
        const middle = (meterX + lampX) / 2;
        drawArrow(ctx, middle - direction * 16, bottomY - 17,
          middle + direction * 16, bottomY - 17, '#b75a39', .65);
      }
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#405867'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(meterX, bottomY, compact ? 15 : 17, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#354b58'; ctx.font = `700 ${compact ? 14 : 16}px "Times New Roman", "Tinos", serif`;
      ctx.fillText('A', meterX, bottomY + 5);
      ctx.save(); ctx.shadowColor = '#f4bb62'; ctx.shadowBlur = 26 * lit; ctx.fillStyle = `rgba(253,209,118,${.12 + .6 * lit})`;
      ctx.beginPath(); ctx.arc(lampX, bottomY, compact ? 17 : 20, 0, 2 * Math.PI); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#6d5c43'; ctx.lineWidth = 2;
      const bulbR = compact ? 14 : 16;
      ctx.beginPath(); ctx.arc(lampX, bottomY, bulbR, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = lit > .03 ? '#be7532' : '#677980'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lampX - 6, bottomY - 6); ctx.lineTo(lampX + 6, bottomY + 6);
      ctx.moveTo(lampX + 6, bottomY - 6); ctx.lineTo(lampX - 6, bottomY + 6); ctx.stroke();
      if ($('gen-show-current').checked && Math.abs(current) > .005) {
        const vertical = bottomY - topY;
        const horizontal = bx - ax;
        const length = 2 * vertical + horizontal;
        const motion = time * (.22 + .45 * Math.min(1, Math.abs(current) / .25)) * Math.sign(current);
        ctx.fillStyle = '#df7944';
        for (let i = 0; i < 14; i += 1) {
          const along = positiveModulo(i / 14 + motion, 1) * length;
          const x = along < vertical ? ax : along < vertical + horizontal ? ax + along - vertical : bx;
          const y = along < vertical ? topY + along : along < vertical + horizontal ? bottomY : bottomY - (along - vertical - horizontal);
          ctx.beginPath(); ctx.arc(x, y, compact ? 2.6 : 3, 0, 2 * Math.PI); ctx.fill();
        }
      }
      ctx.fillStyle = '#5e747d'; ctx.font = `12px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('電流表', meterX, bottomY - 25); ctx.fillText('燈泡', lampX, bottomY - 25);
    }

    function drawGeneratorPhase(theta, flux, fluxMax, emf, emfMax, rpm) {
      const { ctx, w, h } = resizeCanvas($('generator-phase-canvas'));
      if (!w || !h) return;
      const compact = w < 700;
      const cx = compact ? w * .5 : w * .22;
      const cy = compact ? h * .28 : h * .52;
      const radius = compact ? Math.min(w * .23, h * .17) : Math.min(w * .13, h * .31);
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#344a55'; ctx.font = `700 ${compact ? 13 : 16}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'left'; ctx.fillText('沿轉軸看線圈', compact ? 15 : 24, 30);
      if (!compact) ctx.fillText('磁通與感應電壓', w * .49, 30);
      const poleY = cy - radius * .68, poleH = radius * 1.36;
      const poleW = compact ? 26 : 40;
      for (const [side, fill, name] of [[-1, '#a94a47', 'N'], [1, '#407692', 'S']]) {
        const x = cx + side * (radius + poleW * .76) - poleW / 2;
        ctx.fillStyle = fill; ctx.fillRect(x, poleY, poleW, poleH);
        ctx.fillStyle = '#fff'; ctx.font = `700 ${compact ? 16 : 20}px "Times New Roman", "Tinos", serif`;
        ctx.textAlign = 'center'; ctx.fillText(name, x + poleW / 2, cy + 6);
      }
      if ($('gen-show-field').checked) for (const offset of [-.48, 0, .48]) {
        const y = cy + offset * radius;
        drawArrow(ctx, cx - radius * .89, y, cx + radius * .89, y, 'rgba(58,115,154,.42)');
      }
      ctx.strokeStyle = '#bccbd0'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]);
      ctx.beginPath(); ctx.arc(cx, cy, radius, 0, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      const ux = Math.sin(theta), uy = Math.cos(theta);
      const endpoints = [[cx - radius * ux, cy - radius * uy], [cx + radius * ux, cy + radius * uy]];
      ctx.strokeStyle = '#925b3a'; ctx.lineWidth = compact ? 7 : 10; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(...endpoints[0]); ctx.lineTo(...endpoints[1]); ctx.stroke();
      ctx.fillStyle = '#6a7479'; ctx.beginPath(); ctx.arc(cx, cy, compact ? 5 : 7, 0, 2 * Math.PI); ctx.fill();
      for (const [i, [x, y]] of endpoints.entries()) {
        ctx.fillStyle = i ? '#365f78' : '#b05d48'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, compact ? 7 : 9, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        if (rpm > 0) {
          const sign = i ? 1 : -1;
          drawArrow(ctx, x, y, x + sign * Math.cos(theta) * (compact ? 21 : 29),
            y - sign * Math.sin(theta) * (compact ? 21 : 29), '#488574');
        }
      }
      ctx.fillStyle = '#65737a'; ctx.font = `12px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.fillText('兩側導線的速度方向相反', cx, cy + radius + (compact ? 22 : 27));
      const plot = compact
        ? { x: w * .10, y: h * .57, width: w * .80, height: h * .36 }
        : { x: w * .49, y: h * .19, width: w * .45, height: h * .68 };
      const rowGap = compact ? 13 : 22;
      const rowHeight = (plot.height - rowGap - 20) / 2;
      const markerX = plot.x + plot.width * positiveModulo(theta, 4 * Math.PI) / (4 * Math.PI);
      const rows = [
        { title: '磁通鏈結', value: fluxMax ? flux / fluxMax : 0, unit: 'Wb·turn', actual: flux, color: '#18766f', wave: phase => fluxMax ? Math.cos(phase) : 0 },
        { title: '感應電壓', value: emfMax ? emf / emfMax : 0, unit: 'V', actual: emf, color: '#b45d43', wave: phase => rpm ? Math.sin(phase) : 0 }
      ];
      rows.forEach((row, index) => {
        const top = plot.y + index * (rowHeight + rowGap + 10) + 16;
        const mid = top + rowHeight / 2;
        ctx.fillStyle = '#3d5961'; ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.textAlign = 'left'; ctx.fillText(row.title, plot.x, top - 5);
        ctx.fillStyle = row.color; ctx.textAlign = 'right';
        ctx.fillText(`${row.actual >= 0 ? '+' : ''}${row.actual.toFixed(2)} ${row.unit}`, plot.x + plot.width, top - 5);
        ctx.strokeStyle = '#aab9c0'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(plot.x, top); ctx.lineTo(plot.x, top + rowHeight);
        ctx.lineTo(plot.x + plot.width, top + rowHeight);
        ctx.moveTo(plot.x, mid); ctx.lineTo(plot.x + plot.width, mid); ctx.stroke();
        ctx.strokeStyle = '#d9e1e5'; ctx.lineWidth = 1;
        for (let i = 1; i <= 4; i += 1) {
          const x = plot.x + plot.width * i / 4;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + rowHeight); ctx.stroke();
        }
        ctx.strokeStyle = row.color; ctx.lineWidth = compact ? 2.1 : 2.7;
        ctx.beginPath();
        for (let i = 0; i <= 240; i += 1) {
          const x = plot.x + plot.width * i / 240;
          const y = mid - row.wave(i / 240 * 4 * Math.PI) * rowHeight * .43;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.strokeStyle = '#83979d'; ctx.setLineDash([4, 4]); ctx.beginPath();
        ctx.moveTo(markerX, top); ctx.lineTo(markerX, top + rowHeight); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = row.color; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(markerX, mid - row.value * rowHeight * .43, compact ? 4 : 5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      });
      ctx.fillStyle = '#465b65'; ctx.font = `11px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      const bottom = plot.y + 2 * (rowHeight + rowGap + 10) - rowGap - 10 + 30;
      ctx.fillText('0', plot.x, bottom);
      ctx.fillText('半圈', plot.x + plot.width * .25, bottom);
      ctx.fillText('一圈', plot.x + plot.width * .5, bottom);
      ctx.fillText('一圈半', plot.x + plot.width * .75, bottom);
    }

    function playBellTone() {
      if (!$('bell-audio').checked || !bellAudioContext) return;
      const now = bellAudioContext.currentTime;
      for (const [frequency, strength] of [[940, .09], [1470, .04]]) {
        const oscillator = bellAudioContext.createOscillator();
        const gain = bellAudioContext.createGain();
        oscillator.type = 'sine'; oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(strength, now);
        gain.gain.exponentialRampToValueAtTime(.0001, now + .5);
        oscillator.connect(gain).connect(bellAudioContext.destination);
        oscillator.start(now); oscillator.stop(now + .52);
      }
    }

    function advanceBell(dt) {
      const voltage = number('bell-voltage');
      const spring = number('bell-spring');
      const steel = $('bell-core').value === 'steel';
      const steps = Math.max(1, Math.ceil(dt / .003));
      const step = dt / steps;
      for (let i = 0; i < steps; i += 1) {
        const energized = bell.power && bell.contact;
        const targetCurrent = energized ? voltage / 12 : 0;
        bell.current += (targetCurrent - bell.current) * (1 - Math.exp(-step / (energized ? .025 : .012)));
        const fieldTarget = steel ? Math.max(bell.current, bell.remanence) : bell.current;
        const fieldTau = fieldTarget > bell.field ? .018 : steel ? .75 : .018;
        bell.field += (fieldTarget - bell.field) * (1 - Math.exp(-step / fieldTau));
        if (steel && energized) bell.remanence = Math.max(bell.remanence, bell.field * .9);
        const magneticPull = 1000 * bell.field * bell.field / Math.pow(1.35 - .55 * bell.x, 2);
        bell.velocity += (magneticPull - 260 * spring * bell.x - 9 * bell.velocity) * step;
        bell.x += bell.velocity * step;
        if (bell.x >= .94 && bell.velocity > 0) {
          if (!bell.atGong) { bell.strikes += 1; bell.flash = 1; bell.atGong = true; playBellTone(); }
          bell.velocity *= -.22;
          bell.x = .94;
        }
        if (bell.x < .86) bell.atGong = false;
        if (bell.x < 0) { bell.x = 0; bell.velocity = Math.max(0, bell.velocity); }
        if (bell.contact && bell.x >= .76) bell.contact = false;
        else if (!bell.contact && bell.x <= .18) bell.contact = true;
        bell.flash = Math.max(0, bell.flash - step * 5);
        bell.elapsed += step;
        bell.sample += step;
        if (bell.sample >= .012) {
          bell.history.push({ t: bell.elapsed, current: bell.current, x: bell.x, strike: bell.flash > .93 });
          bell.sample = 0;
        }
      }
      while (bell.history.length && bell.history[0].t < bell.elapsed - 4) bell.history.shift();
    }

    function drawBell() {
      const { ctx, w, h } = resizeCanvas($('bell-canvas'));
      const compact = w < 620;
      const voltage = number('bell-voltage');
      const spring = number('bell-spring');
      const steel = $('bell-core').value === 'steel';
      const connected = bell.power && bell.contact;
      setText('bell-voltage-out', `${voltage.toFixed(1)} V`);
      setText('bell-spring-out', `${spring.toFixed(2)}x`);
      setText('bell-speed-out', `${number('bell-speed').toFixed(2)}x`);
      $('bell-circuit').innerHTML = `${!bell.power ? '按鈕放開' : bell.contact ? '接點閉合' : '接點斷開'}<small>${connected ? '電池經接點供電給線圈' : '電池未持續供電給線圈'}</small>`;
      $('bell-current-badge').innerHTML = `線圈電流 ${bell.current.toFixed(2)} A<small>閉合穩態約 ${ (voltage / 12).toFixed(2) } A；斷開後衰減</small>`;
      $('bell-field-badge').innerHTML = `磁性 ${Math.round(bell.field * 100)}%<small>${steel ? '高剩磁對照：斷電後退磁較慢' : '軟鐵：斷電後迅速退磁'}</small>`;
      $('bell-strikes').innerHTML = `敲擊 ${bell.strikes} 次<small>銜鐵位移 ${(bell.x * 5).toFixed(1)} mm</small>`;
      $('bell-power').textContent = bell.power ? '放開按鈕' : '按下按鈕';
      $('bell-power').setAttribute('aria-pressed', String(bell.power));
      ctx.fillStyle = '#f3f7f7'; ctx.fillRect(0, 0, w, h);
      const board = { x: w * .035, y: h * .07, width: w * .93, height: h * .60 };
      ctx.fillStyle = '#e7e5de'; ctx.beginPath(); ctx.roundRect(board.x, board.y, board.width, board.height, 6); ctx.fill();
      ctx.strokeStyle = '#9aa5a3'; ctx.lineWidth = 1.5; ctx.stroke();
      const top = h * .30, bottom = h * .48;
      const coreLeft = w * .16, coreRight = w * .47;
      const armX = w * (.56 - .075 * bell.x);
      const gong = { x: w * .63, y: h * .23, r: Math.min(w * .105, h * .115) };
      const hammer = { x: gong.x + gong.r + w * .075 * (.94 - bell.x), y: gong.y };
      const coilColor = connected ? '#be6939' : '#936c51';
      ctx.strokeStyle = '#728387'; ctx.lineWidth = compact ? 12 : 18; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(coreRight, top); ctx.lineTo(coreLeft, top); ctx.lineTo(coreLeft, bottom); ctx.lineTo(coreRight, bottom); ctx.stroke();
      for (const cy of [top, bottom]) {
        ctx.strokeStyle = coilColor; ctx.lineWidth = compact ? 3 : 4;
        for (let j = 0; j < 11; j += 1) {
          const x = coreLeft + (coreRight - coreLeft) * (.32 + j * .048);
          ctx.beginPath(); ctx.ellipse(x, cy, compact ? 3.5 : 5, compact ? 12 : 17, 0, 0, 2 * Math.PI); ctx.stroke();
        }
      }
      if (bell.field > .035) {
        ctx.save(); ctx.strokeStyle = `rgba(26,126,112,${Math.min(.65, bell.field * .75)})`; ctx.lineWidth = 2;
        for (let j = -1; j <= 1; j += 1) {
          ctx.beginPath(); ctx.moveTo(coreRight + 7, top + j * 8);
          ctx.bezierCurveTo(armX - 12, top + j * 8, armX - 12, bottom + j * 8, coreRight + 7, bottom + j * 8); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = '#596970'; ctx.fillRect(armX - (compact ? 6 : 8), top - 9, compact ? 12 : 16, bottom - top + 18);
      ctx.fillStyle = '#798991'; ctx.fillRect(armX - 6, bottom + 8, 12, 13);
      ctx.strokeStyle = '#596970'; ctx.lineWidth = compact ? 4 : 6;
      ctx.beginPath(); ctx.moveTo(armX, top + 3); ctx.lineTo(armX + w * .065, gong.y); ctx.lineTo(hammer.x, hammer.y); ctx.stroke();
      const metal = ctx.createRadialGradient(gong.x - gong.r * .2, gong.y - gong.r * .2, 2, gong.x, gong.y, gong.r);
      metal.addColorStop(0, '#f5d58e'); metal.addColorStop(.65, '#c9953f'); metal.addColorStop(1, '#836027');
      ctx.fillStyle = metal; ctx.strokeStyle = '#795821'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(gong.x, gong.y, gong.r, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(95,68,28,.4)'; ctx.lineWidth = 2;
      for (const fraction of [.55, .76]) { ctx.beginPath(); ctx.arc(gong.x, gong.y, gong.r * fraction, 0, 2 * Math.PI); ctx.stroke(); }
      ctx.fillStyle = '#805c29'; ctx.beginPath(); ctx.arc(gong.x, gong.y, 5, 0, 2 * Math.PI); ctx.fill();
      if (bell.flash > 0) {
        ctx.strokeStyle = `rgba(208,116,48,${bell.flash * .7})`; ctx.lineWidth = 2;
        for (let j = 1; j <= 2; j += 1) { ctx.beginPath(); ctx.arc(gong.x, gong.y, gong.r + j * 11 * (1 - bell.flash + .3), -.85, .85); ctx.stroke(); }
      }
      ctx.fillStyle = '#c18d49'; ctx.beginPath(); ctx.arc(hammer.x, hammer.y, compact ? 7 : 10, 0, 2 * Math.PI); ctx.fill();
      const contactY = h * .43, contactX = w * .83;
      const stripEnd = bell.contact ? contactX + 3 : contactX - Math.max(8, w * .075 * bell.x * .42);
      ctx.strokeStyle = '#667a7e'; ctx.lineWidth = compact ? 3 : 5;
      ctx.beginPath(); ctx.moveTo(armX + 4, contactY + 8); ctx.quadraticCurveTo(w * .72, contactY - 5, stripEnd, contactY); ctx.stroke();
      ctx.fillStyle = '#bf763f'; ctx.beginPath(); ctx.arc(stripEnd, contactY, compact ? 4 : 5, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#5c6970'; ctx.fillRect(contactX + 2, contactY - 13, compact ? 7 : 9, 26);
      ctx.strokeStyle = '#667a7e'; ctx.lineWidth = 3;
      const springY = h * .54, springEnd = w * .87;
      ctx.beginPath(); ctx.moveTo(armX, bottom + 18);
      for (let j = 0; j <= 12; j += 1) ctx.lineTo(armX + (springEnd - armX) * j / 12, springY + (j % 2 ? -5 : 5));
      ctx.lineTo(springEnd, springY); ctx.stroke();
      ctx.fillStyle = '#788b8d'; ctx.fillRect(springEnd, springY - 12, 9, 24);
      const circuitY = h * .61;
      ctx.strokeStyle = '#536a72'; ctx.lineWidth = compact ? 2 : 3;
      ctx.beginPath(); ctx.moveTo(w * .14, circuitY); ctx.lineTo(w * .09, circuitY); ctx.lineTo(w * .09, top); ctx.lineTo(coreLeft - 8, top);
      ctx.moveTo(coreRight + 6, bottom); ctx.lineTo(armX - 7, bottom);
      ctx.moveTo(contactX + 10, contactY); ctx.lineTo(w * .93, contactY); ctx.lineTo(w * .93, circuitY); ctx.lineTo(w * .62, circuitY);
      ctx.moveTo(w * .49, circuitY); ctx.lineTo(w * .28, circuitY); ctx.stroke();
      ctx.fillStyle = '#364d55'; ctx.fillRect(w * .14, circuitY - 11, w * .14, 22);
      ctx.fillStyle = '#edf2f2'; ctx.font = `700 ${compact ? 10 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`; ctx.textAlign = 'center';
      ctx.fillText(`${voltage.toFixed(1)} V`, w * .21, circuitY + 4);
      ctx.strokeStyle = bell.power ? '#169080' : '#677a80'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w * .49, circuitY); ctx.lineTo(w * .62, circuitY + (bell.power ? 0 : -13)); ctx.stroke();
      ctx.fillStyle = bell.power ? '#149280' : '#6a7c80'; ctx.beginPath(); ctx.arc(w * .55, circuitY + 14, 5, 0, 2 * Math.PI); ctx.fill();
      if (bell.current > .03) {
        const alpha = Math.min(1, bell.current * 1.7);
        ctx.save(); ctx.globalAlpha = alpha;
        for (let j = 0; j < 5; j += 1) {
          const fraction = positiveModulo(bell.elapsed * 1.9 + j / 5, 1);
          instrumentParticle(ctx, w * (.1 + .4 * fraction), circuitY, '#e89548', compact ? 2.5 : 3.5);
        }
        ctx.restore();
      }
      if (!compact) {
        drawSceneLabel(ctx, w * .12, h * .11, '線圈與軟鐵芯');
        drawSceneLabel(ctx, w * .73, h * .11, '鈴碗與敲擊錘');
        drawSceneLabel(ctx, w * .73, h * .47, '自斷電接點');
      }
      const chart = { x: w * .06, y: h * .73, width: w * .88, height: h * .21 };
      ctx.fillStyle = '#18313d'; ctx.beginPath(); ctx.roundRect(chart.x, chart.y, chart.width, chart.height, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(226,243,242,.2)'; ctx.lineWidth = 1;
      for (const portion of [.25, .5, .75]) { const y = chart.y + chart.height * portion; ctx.beginPath(); ctx.moveTo(chart.x, y); ctx.lineTo(chart.x + chart.width, y); ctx.stroke(); }
      const drawHistory = (key, mid, scale, color) => {
        ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.beginPath();
        bell.history.forEach((point, index) => {
          const x = chart.x + chart.width * (point.t - bell.elapsed + 4) / 4;
          const y = chart.y + chart.height * mid - point[key] * chart.height * scale;
          index ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.stroke();
      };
      drawHistory('current', .43, .3, '#f0a46e');
      drawHistory('x', .91, .34, '#73c9d5');
      ctx.fillStyle = '#f2b281'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`; ctx.textAlign = 'left';
      ctx.fillStyle = '#18313d'; ctx.fillRect(chart.x + 5, chart.y + 3, compact ? 78 : 98, 18);
      ctx.fillRect(chart.x + 5, chart.y + chart.height * .63 - 13, compact ? 78 : 98, 18);
      ctx.fillStyle = '#f2b281';
      ctx.fillText('橘：線圈電流', chart.x + 10, chart.y + 16);
      ctx.fillStyle = '#8de2e6'; ctx.fillText('青：銜鐵位移', chart.x + 10, chart.y + chart.height * .63);
    }

    // lightness keeps the old HSL-style scale: 52 = the pure spectral colour,
    // lower is darker, higher mixes toward white.
    function spectralColor(wavelength, lightness = 52) {
      const rgb = visibleWavelengthRgb(wavelength);
      const level = lightness / 52;
      const out = level <= 1
        ? rgb.map(value => Math.round(value * level))
        : rgb.map(value => Math.round(value + (255 - value) * Math.min(1, (level - 1) * 1.2)));
      return `rgb(${out.join(',')})`;
    }

    function raySegmentHit(point, direction, a, b) {
      const sx = b.x - a.x;
      const sy = b.y - a.y;
      const cross = direction.x * sy - direction.y * sx;
      if (Math.abs(cross) < 1e-9) return null;
      const dx = a.x - point.x;
      const dy = a.y - point.y;
      const distance = (dx * sy - dy * sx) / cross;
      const portion = (dx * direction.y - dy * direction.x) / cross;
      if (distance < 0 || portion < 0 || portion > 1) return null;
      return { x: point.x + direction.x * distance, y: point.y + direction.y * distance };
    }

    function refractVector(direction, normal, nBefore, nAfter) {
      const projection = direction.x * normal.x + direction.y * normal.y;
      const ratio = nBefore / nAfter;
      const tx = ratio * (direction.x - projection * normal.x);
      const ty = ratio * (direction.y - projection * normal.y);
      const remaining = 1 - tx * tx - ty * ty;
      if (remaining < 0) return null;
      const along = Math.sqrt(remaining);
      return { x: tx + along * normal.x, y: ty + along * normal.y };
    }

    function drawBeam(ctx, a, b, color, width = 3, alpha = 1) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = width > 2 ? 9 : 0;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.restore();
    }

    function drawMovingRayDot(ctx, path, color, phase, radius = 4) {
      const lengths = path.slice(1).map((point, i) => Math.hypot(point.x - path[i].x, point.y - path[i].y));
      const total = lengths.reduce((sum, value) => sum + value, 0);
      if (total < 1) return;
      let target = ((phase % 1) + 1) % 1 * total;
      for (let i = 0; i < lengths.length; i += 1) {
        if (target <= lengths[i]) {
          const fraction = target / lengths[i];
          const x = path[i].x + (path[i + 1].x - path[i].x) * fraction;
          const y = path[i].y + (path[i + 1].y - path[i].y) * fraction;
          ctx.save();
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }
        target -= lengths[i];
      }
    }

    function drawPrism() {
      const { ctx, w, h } = resizeCanvas($('prism-canvas'));
      const apexAngle = number('prism-apex') * Math.PI / 180;
      const nGreen = number('prism-n');
      const dispersion = number('prism-dispersion');
      const beamAngle = number('prism-incidence') * Math.PI / 180;
      const compact = w < 650;
      const prismHeight = compact ? h * .34 : h * .52;
      const top = { x: w * (compact ? .51 : .60), y: h * .12 };
      const baseY = top.y + prismHeight;
      const halfBase = prismHeight * Math.tan(apexAngle / 2);
      const left = { x: top.x - halfBase, y: baseY };
      const right = { x: top.x + halfBase, y: baseY };
      const screenX = compact ? w - 23 : w * .90;
      const entry = { x: top.x * .55 + left.x * .45, y: top.y * .55 + baseY * .45 };
      const incoming = { x: Math.cos(beamAngle), y: Math.sin(beamAngle) };
      const source = { x: Math.max(14, entry.x - (compact ? w * .35 : w * .36)), y: 0 };
      source.y = entry.y - (entry.x - source.x) * incoming.y / incoming.x;
      const normalIn = { x: Math.cos(apexAngle / 2), y: Math.sin(apexAngle / 2) };
      const normalOut = { x: Math.cos(apexAngle / 2), y: -Math.sin(apexAngle / 2) };
      const rays = [400, 440, 480, 520, 550, 580, 620, 660, 700].map(lambda => {
        const n = nGreen + dispersion * ((550 / lambda) ** 2 - 1);
        const inside = refractVector(incoming, normalIn, 1, n);
        const exit = inside ? raySegmentHit({ x: entry.x + inside.x * .01, y: entry.y + inside.y * .01 }, inside, top, right) : null;
        const outgoing = exit ? refractVector(inside, normalOut, n, 1) : null;
        const end = outgoing && outgoing.x > .01 ? { x: screenX, y: exit.y + (screenX - exit.x) * outgoing.y / outgoing.x } : null;
        const dot = inside ? inside.x * normalOut.x + inside.y * normalOut.y : 0;
        const reflected = exit && !outgoing ? { x: inside.x - 2 * dot * normalOut.x, y: inside.y - 2 * dot * normalOut.y } : null;
        const baseHit = reflected ? raySegmentHit(
          { x: exit.x + reflected.x * .01, y: exit.y + reflected.y * .01 }, reflected, left, right
        ) : null;
        return { lambda, n, inside, exit, outgoing, end, baseHit };
      });
      const rayRed = rays[rays.length - 1];
      const rayViolet = rays[0];
      const spread = rayRed.outgoing && rayViolet.outgoing
        ? Math.abs(Math.atan2(rayRed.outgoing.y, rayRed.outgoing.x) - Math.atan2(rayViolet.outgoing.y, rayViolet.outgoing.x)) * 180 / Math.PI : 0;
      const reflectedCount = rays.filter(ray => ray.baseHit).length;

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#e8f3fb');
      sky.addColorStop(1, '#f7fafc');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#dbeafe';
      ctx.fillRect(screenX, h * .08, compact ? 12 : 17, h * .82);
      ctx.strokeStyle = '#64748b';
      ctx.strokeRect(screenX, h * .08, compact ? 12 : 17, h * .82);
      ctx.save();
      ctx.fillStyle = 'rgba(81,168,218,.38)';
      ctx.strokeStyle = '#27638a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawBeam(ctx, source, entry, '#ffffff', compact ? 5 : 8);
      drawBeam(ctx, source, entry, '#2563eb', 1.4, .65);
      rays.forEach((ray, index) => {
        if (!ray.exit) return;
        const color = spectralColor(ray.lambda);
        drawBeam(ctx, entry, ray.exit, color, compact ? 1.5 : 2.5, .62);
        if (ray.end) {
          drawBeam(ctx, ray.exit, ray.end, color, compact ? 2.2 : 3.4, .85);
          ctx.save();
          ctx.fillStyle = color;
          ctx.shadowColor = color;
          ctx.shadowBlur = compact ? 6 : 13;
          ctx.fillRect(screenX + 1, ray.end.y - (compact ? 4 : 7), compact ? 10 : 14, compact ? 8 : 14);
          ctx.restore();
        } else if (ray.baseHit) {
          drawBeam(ctx, ray.exit, ray.baseHit, color, compact ? 1.5 : 2.3, .72);
        }
        if ($('prism-show-particles').checked && index % 2 === 0) {
          drawMovingRayDot(ctx, [source, entry, ray.exit, ray.end || ray.baseHit || ray.exit], color, time * .15 + index * .17, compact ? 2.5 : 4);
        }
      });
      if ($('prism-show-normals').checked) {
        [entry, rayRed.exit].forEach((point, index) => {
          if (!point) return;
          const normal = index ? normalOut : normalIn;
          ctx.save();
          ctx.setLineDash([5, 5]);
          ctx.strokeStyle = '#475569';
          ctx.beginPath();
          ctx.moveTo(point.x - normal.x * 48, point.y - normal.y * 48);
          ctx.lineTo(point.x + normal.x * 48, point.y + normal.y * 48);
          ctx.stroke();
          ctx.restore();
        });
      }
      drawSceneLabel(ctx, 18, 18, '入射白光');
      drawSceneLabel(ctx, screenX - 4, h * .92, '屏幕', 'right');
      if (!compact) {
        drawSceneLabel(ctx, top.x, top.y - 20, `頂角 ${number('prism-apex')}°`, 'center');
        if (reflectedCount) drawSceneLabel(ctx, top.x + 22, baseY + 20, `${reflectedCount} 色光在右面全反射`);
        if (rayRed.end && rayViolet.end) {
          drawSceneLabel(ctx, screenX - 12, rayRed.end.y - 16, '700 nm 紅', 'right');
          drawSceneLabel(ctx, screenX - 12, rayViolet.end.y + 18, '400 nm 紫', 'right');
          // 左下角放大屏幕上的光譜：色帶在真實屏幕上只有幾毫米寬
          const spread = Math.abs(rayViolet.end.y - rayRed.end.y);
          const zoom = { x: 18, y: h * .60, w: Math.min(w * .30, 330), h: h * .33 };
          if (spread > .5) {
            const mag = Math.max(2, Math.round(zoom.h * .62 / spread));
            const middle = (rayRed.end.y + rayViolet.end.y) / 2;
            ctx.save();
            ctx.fillStyle = '#132334'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(zoom.x, zoom.y, zoom.w, zoom.h, 8); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.rect(zoom.x, zoom.y + 34, zoom.w, zoom.h - 38); ctx.clip();
            const stripX = zoom.x + 24, stripW = zoom.w * .46;
            const yOf = y => zoom.y + 34 + (zoom.h - 38) / 2 + (y - middle) * mag;
            rays.forEach(ray => {
              if (!ray.end) return;
              const y = yOf(ray.end.y);
              ctx.strokeStyle = spectralColor(ray.lambda); ctx.lineWidth = Math.max(3, (zoom.h * .62) / rays.length + 1);
              ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 6;
              ctx.beginPath(); ctx.moveTo(stripX, y); ctx.lineTo(stripX + stripW, y); ctx.stroke();
            });
            ctx.shadowBlur = 0;
            ctx.font = '13px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText('700 nm 紅', stripX + stripW + 10, yOf(rayRed.end.y));
            ctx.fillText('400 nm 紫', stripX + stripW + 10, yOf(rayViolet.end.y));
            ctx.restore();
            ctx.save();
            ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.fillStyle = '#e2e8f0';
            ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
            ctx.fillText(`屏幕上的光譜（放大 ×${mag}）`, zoom.x + 12, zoom.y + 18);
            ctx.restore();
          }
        }
      } else if (rayRed.end && rayViolet.end) {
        const zoom = { x: 18, y: h * .69, w: w - 36, h: h * .21 };
        ctx.fillStyle = '#132334';
        ctx.fillRect(zoom.x, zoom.y, zoom.w, zoom.h);
        drawSceneLabel(ctx, zoom.x + 9, zoom.y + 8, '屏幕局部放大 ×4');
        const middle = (rayRed.end.y + rayViolet.end.y) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect(zoom.x, zoom.y, zoom.w, zoom.h);
        ctx.clip();
        rays.forEach(ray => {
          if (!ray.end) return;
          const y = zoom.y + zoom.h * .58 + (ray.end.y - middle) * 4;
          ctx.strokeStyle = spectralColor(ray.lambda);
          ctx.lineWidth = 3;
          ctx.shadowColor = ctx.strokeStyle;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.moveTo(zoom.x + 18, y);
          ctx.lineTo(zoom.x + zoom.w - 18, y);
          ctx.stroke();
        });
        ctx.restore();
        drawSceneLabel(ctx, zoom.x + zoom.w - 8, zoom.y + zoom.h - 24, '紅 → 紫', 'right');
      }
      setText('prism-apex-out', `${number('prism-apex')}°`);
      setText('prism-n-out', nGreen.toFixed(3));
      setText('prism-dispersion-out', dispersion.toFixed(3));
      setText('prism-incidence-out', `${number('prism-incidence')}°`);
      $('prism-index').innerHTML = `n(550 nm) = ${nGreen.toFixed(3)}<small>n(400 nm) = ${rayViolet.n.toFixed(3)}；n(700 nm) = ${rayRed.n.toFixed(3)}</small>`;
      $('prism-spread').innerHTML = rayRed.end && rayViolet.end
        ? `紅紫出射角差 = ${spread.toFixed(2)}°<small>兩個斜面各做一次折射</small>`
        : '紅紫出射角差 = --<small>有色光在第二面全反射，無出射角</small>';
      $('prism-angle-badge').innerHTML = `稜鏡頂角 = ${number('prism-apex')}°<small>入射光方向 ${number('prism-incidence')}°</small>`;
      $('prism-status').innerHTML = reflectedCount
        ? `${reflectedCount} 種色光全反射<small>${reflectedCount === rays.length ? '全部在第二面轉向稜鏡底邊' : '在第二面轉向稜鏡底邊；其餘色光出射'}</small>`
        : '分色光到達屏幕<small>紫光通常比紅光更偏向稜鏡底邊</small>';
    }

    function fresnelPolarized(n1, n2, angle) {
      const sinT = n1 * Math.sin(angle) / n2;
      if (sinT >= 1) return { rs: 1, rp: 1, transmitted: null };
      const cosI = Math.cos(angle);
      const cosT = Math.sqrt(1 - sinT * sinT);
      const rs = ((n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT)) ** 2;
      const rp = ((n2 * cosI - n1 * cosT) / (n2 * cosI + n1 * cosT)) ** 2;
      return { rs, rp, transmitted: Math.asin(sinT) };
    }

    function drawBrewster() {
      const { ctx, w, h } = resizeCanvas($('brewster-canvas'));
      const compact = w < 650;
      const n1 = number('brewster-n1');
      const n2 = number('brewster-n2');
      const incidence = number('brewster-incidence') * Math.PI / 180;
      const brewster = Math.atan(n2 / n1);
      const { rs, rp, transmitted } = fresnelPolarized(n1, n2, incidence);
      const mode = $('brewster-polarization').value;
      const scene = compact ? { x: 0, y: 0, w, h: h * .59 } : { x: 0, y: 0, w: w * .62, h };
      const hit = { x: scene.x + scene.w * .48, y: scene.y + scene.h * .52 };
      const extent = Math.min(scene.w * .42, scene.h * .42);
      const start = { x: hit.x - extent * Math.sin(incidence), y: hit.y - extent * Math.cos(incidence) };
      const reflect = { x: hit.x + extent * Math.sin(incidence), y: hit.y - extent * Math.cos(incidence) };
      const transmit = transmitted === null ? null : {
        x: hit.x + extent * Math.sin(transmitted), y: hit.y + extent * Math.cos(transmitted)
      };
      ctx.fillStyle = '#f4f8fb';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e2f0f0';
      ctx.fillRect(scene.x, hit.y, scene.w, scene.h - (hit.y - scene.y));
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(scene.x + 16, hit.y);
      ctx.lineTo(scene.x + scene.w - 16, hit.y);
      ctx.stroke();
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(hit.x, scene.y + 24);
      ctx.lineTo(hit.x, scene.y + scene.h - 24);
      ctx.stroke();
      ctx.restore();
      // Ray colours follow the site rule (incident blue, reflected orange, refracted green); the
      // polarisation is shown by symbols: s = dots (E out of the plane), p = strokes across the ray (E in the plane).
      const share = mode === 'both' ? .5 : 1;
      const incidentS = mode !== 'p' ? share : 0;
      const incidentP = mode !== 's' ? share : 0;
      const reflectedS = incidentS * rs;
      const reflectedP = incidentP * rp;
      const reflectedTotal = reflectedS + reflectedP;
      drawBeam(ctx, start, hit, '#2563eb', 5);
      if (reflectedTotal > .00001) drawBeam(ctx, hit, reflect, '#ea580c', 1.5 + Math.sqrt(reflectedTotal) * 10, Math.max(.2, Math.sqrt(reflectedTotal)));
      if (transmit) drawBeam(ctx, hit, transmit, '#15803d', 3.5, .8);
      const polarizationMarks = (from, to, sAmount, pAmount) => {
        const angle = Math.atan2(to.y - from.y, to.x - from.x);
        [.3, .52, .74].forEach((fraction, index) => {
          const point = pointOnSegment(from, to, fraction);
          const offset = (index - 1) * 0;
          if (sAmount > .004) {
            ctx.save(); ctx.globalAlpha = Math.min(1, .25 + Math.sqrt(sAmount));
            ctx.fillStyle = '#7c3aed'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
            ctx.beginPath(); ctx.arc(point.x + offset, point.y, compact ? 3.5 : 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
          if (pAmount > .004) {
            const p2 = pointOnSegment(from, to, fraction + .1);
            const half = (compact ? 8 : 11) * Math.min(1, .35 + Math.sqrt(pAmount));
            const nx = -Math.sin(angle), ny = Math.cos(angle);
            ctx.save(); ctx.globalAlpha = Math.min(1, .25 + Math.sqrt(pAmount));
            ctx.strokeStyle = '#b45309'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(p2.x - nx * half, p2.y - ny * half); ctx.lineTo(p2.x + nx * half, p2.y + ny * half); ctx.stroke();
            ctx.restore();
          }
        });
      };
      polarizationMarks(start, hit, incidentS, incidentP);
      polarizationMarks(hit, reflect, reflectedS, reflectedP);
      if (transmit) polarizationMarks(hit, transmit, incidentS * (1 - rs), incidentP * (1 - rp));
      if (Math.abs(incidence - brewster) < .035 && transmit) {
        ctx.save(); ctx.strokeStyle = '#a14f79'; ctx.lineWidth = 2;
        const a = Math.atan2(reflect.y - hit.y, reflect.x - hit.x);
        const b = Math.atan2(transmit.y - hit.y, transmit.x - hit.x);
        const p1 = { x: hit.x + 20 * Math.cos(a), y: hit.y + 20 * Math.sin(a) };
        const p2 = { x: p1.x + 20 * Math.cos(b), y: p1.y + 20 * Math.sin(b) };
        const p3 = { x: hit.x + 20 * Math.cos(b), y: hit.y + 20 * Math.sin(b) };
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.stroke(); ctx.restore();
      }
      drawMovingRayDot(ctx, [start, hit, transmit || reflect], '#f8fafc', time * .25, compact ? 3 : 5);
      drawSceneLabel(ctx, scene.x + 15, scene.y + 16, `n₁ = ${n1.toFixed(2)}`);
      drawSceneLabel(ctx, scene.x + 15, scene.y + scene.h - 34, `n₂ = ${n2.toFixed(2)}`);
      if (!compact) {
        drawSceneLabel(ctx, start.x + 12, start.y - 15, '入射光');
        if (Math.abs(reflect.x - start.x) > 80) drawSceneLabel(ctx, reflect.x + 8, reflect.y - 14, '反射光');
        if (transmit) drawSceneLabel(ctx, transmit.x + 7, transmit.y + 10, '折射光');
      }
      drawSceneLabel(ctx, scene.x + 15, scene.y + scene.h - 78,
        Math.abs(incidence - brewster) < .035
          ? (compact ? '反射⊥折射：p 反射消失' : '反射與折射方向垂直；p 反射消失，只剩 s（點）')
          : (compact ? '紫點＝s，金短線＝p' : '紫點＝s 偏振，金色短線＝p 偏振；調角度讓 p 反射消失'));

      const chart = compact ? { x: 34, y: h * .65, w: w - 58, h: h * .24 } : { x: w * .66, y: h * .18, w: w * .29, h: h * .57 };
      const chartMax = .55;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(chart.x, chart.y);
      ctx.lineTo(chart.x, chart.y + chart.h);
      ctx.lineTo(chart.x + chart.w, chart.y + chart.h);
      ctx.stroke();
      [['s', '#7c3aed'], ['p', '#b45309']].forEach(([polarization, color]) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let step = 0; step <= 120; step += 1) {
          const angle = step / 120 * 85 * Math.PI / 180;
          const value = fresnelPolarized(n1, n2, angle)[`r${polarization}`];
          const x = chart.x + step / 120 * chart.w;
          const y = chart.y + chart.h * (1 - Math.min(value / chartMax, 1));
          if (step === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      const markerX = chart.x + number('brewster-incidence') / 85 * chart.w;
      const brewsterX = chart.x + brewster * 180 / Math.PI / 85 * chart.w;
      ctx.save();
      ctx.strokeStyle = '#7c3aed';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(brewsterX, chart.y);
      ctx.lineTo(brewsterX, chart.y + chart.h);
      ctx.stroke();
      // Going from the denser medium, past θc = sin⁻¹(n₂/n₁) both reflectances reach 1 (total internal reflection).
      const criticalDeg = n1 > n2 ? Math.asin(n2 / n1) * 180 / Math.PI : null;
      if (criticalDeg !== null && criticalDeg < 85) {
        const criticalX = chart.x + criticalDeg / 85 * chart.w;
        ctx.strokeStyle = '#be123c';
        ctx.beginPath(); ctx.moveTo(criticalX, chart.y); ctx.lineTo(criticalX, chart.y + chart.h); ctx.stroke();
        if (!compact) drawSceneLabel(ctx, criticalX + 3, chart.y + 36, `θc ${criticalDeg.toFixed(1)}°`);
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(markerX, chart.y);
      ctx.lineTo(markerX, chart.y + chart.h);
      ctx.stroke();
      ctx.restore();
      drawSceneLabel(ctx, chart.x, chart.y - 28, '反射率 R：紫 s ／金 p（縱軸到 55%）');
      drawSceneLabel(ctx, chart.x + chart.w, chart.y + chart.h + 7, '85°', 'right');
      if (!compact) drawSceneLabel(ctx, brewsterX + 3, chart.y + 3, 'θB');
      setText('brewster-n1-out', n1.toFixed(2));
      setText('brewster-n2-out', n2.toFixed(2));
      setText('brewster-incidence-out', `${number('brewster-incidence').toFixed(1)}°`);
      $('brewster-angle-badge').innerHTML = `布魯斯特角 ${math('\\theta_B')} = ${(brewster * 180 / Math.PI).toFixed(1)}°<small>${math('\\tan\\theta_B=n_2/n_1')}</small>`;
      $('brewster-rs').innerHTML = `s 反射率 = ${(rs * 100).toFixed(1)}%<small>電場垂直入射面</small>`;
      $('brewster-rp').innerHTML = `p 反射率 = ${(rp * 100).toFixed(2)}%<small>電場平行入射面</small>`;
      $('brewster-status').innerHTML = transmitted === null ? '全反射<small>兩種偏振的反射率皆為 100%</small>'
        : Math.abs(incidence - brewster) < .003 ? 'p 反射光消失<small>反射光只剩 s 偏振；反射與折射方向垂直</small>'
          : '未達布魯斯特角<small>調整角度，觀察金色 p 曲線降為零</small>';
    }

    function thinFilmResult(wavelength, nFilm, nSubstrate, incidence) {
      const sinFilm = Math.sin(incidence) / nFilm;
      const sinSubstrate = Math.sin(incidence) / nSubstrate;
      const cos0 = Math.cos(incidence);
      const cosFilm = Math.sqrt(1 - sinFilm * sinFilm);
      const cosSubstrate = Math.sqrt(1 - sinSubstrate * sinSubstrate);
      const r01 = (cos0 - nFilm * cosFilm) / (cos0 + nFilm * cosFilm);
      const r12 = (nFilm * cosFilm - nSubstrate * cosSubstrate) / (nFilm * cosFilm + nSubstrate * cosSubstrate);
      const delta = 4 * Math.PI * nFilm * number('film-thickness') * cosFilm / wavelength;
      const cosine = Math.cos(delta);
      const numerator = r01 * r01 + r12 * r12 + 2 * r01 * r12 * cosine;
      const denominator = 1 + (r01 * r12) ** 2 + 2 * r01 * r12 * cosine;
      const reflectance = clampValue(numerator / denominator, 0, 1);
      const phase = delta + (r12 < 0 ? Math.PI : 0) - (r01 < 0 ? Math.PI : 0);
      return { r01, r12, delta, phase, reflectance, cosFilm, thetaFilm: Math.asin(sinFilm) };
    }

    // Wyman, Sloan and Shirley (2013), piecewise Gaussian approximation to CIE 1931 XYZ.
    const filmColorFits = [
      [[.362, 442, .0624, .0374], [1.056, 599.8, .0264, .0323], [-.065, 501.1, .0490, .0382]],
      [[.821, 568.8, .0213, .0247], [.286, 530.9, .0613, .0322]],
      [[1.217, 437, .0845, .0278], [.681, 459, .0385, .0725]]
    ];
    function filmColorMatch(wavelength) {
      return filmColorFits.map(terms => terms.reduce((sum, [weight, center, left, right]) => {
        const offset = wavelength - center;
        const scaled = offset * (offset < 0 ? left : right);
        return sum + weight * Math.exp(-.5 * scaled * scaled);
      }, 0));
    }
    function filmXyzToLinearRgb([x, y, z]) {
      return [3.2406 * x - 1.5372 * y - .4986 * z,
        -.9689 * x + 1.8758 * y + .0415 * z,
        .0557 * x - .2040 * y + 1.0570 * z];
    }
    const filmColorSamples = Array.from({ length: 61 }, (_, i) => {
      const wavelength = 400 + i * 5;
      return { wavelength, match: filmColorMatch(wavelength) };
    });
    const filmWhiteXyz = [0, 1, 2].map(channel =>
      filmColorSamples.reduce((sum, sample) => sum + sample.match[channel], 0));
    const filmWhiteRgb = filmXyzToLinearRgb(filmWhiteXyz);

    function filmReflectedSpectrum(nFilm, nSubstrate, incidence) {
      const key = [number('film-thickness'), nFilm, nSubstrate, incidence].join('|');
      if (filmSpectrumCache?.key === key) return filmSpectrumCache.value;
      const xyz = [0, 0, 0];
      const samples = filmColorSamples.map(({ wavelength, match }) => {
        const reflectance = thinFilmResult(wavelength, nFilm, nSubstrate, incidence).reflectance;
        for (let channel = 0; channel < 3; channel += 1) xyz[channel] += reflectance * match[channel];
        return { wavelength, reflectance };
      });
      const meanReflectance = xyz[1] / filmWhiteXyz[1];
      const linear = filmXyzToLinearRgb(xyz).map((value, channel) => Math.max(0, value / filmWhiteRgb[channel]));
      const exposure = Math.min(450, .38 / Math.max(meanReflectance, .0005));
      const rgb = linear.map(value => {
        const v = Math.min(1, value * exposure);
        return Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055));
      });
      const value = { samples, meanReflectance, color: `rgb(${rgb.join(',')})`, rgb };
      filmSpectrumCache = { key, value };
      return value;
    }

    function drawThinFilm() {
      const { ctx, w, h } = resizeCanvas($('film-canvas'));
      const compact = w < 650;
      const nFilm = number('film-n');
      const nSubstrate = number('film-substrate');
      const lambda = number('film-wavelength');
      const theta = number('film-angle') * Math.PI / 180;
      const result = thinFilmResult(lambda, nFilm, nSubstrate, theta);
      const spectrum = filmLightMode === 'white' ? filmReflectedSpectrum(nFilm, nSubstrate, theta) : null;
      const rProduct = result.r01 * result.r12;
      const peakReflectance = Math.max(
        ((result.r01 + result.r12) / (1 + rProduct)) ** 2,
        ((result.r01 - result.r12) / (1 - rProduct)) ** 2);
      const relativeBrightness = peakReflectance > 1e-8 ? result.reflectance / peakReflectance : 0;
      const top = h * .19;
      const thickness = number('film-thickness');
      const entry = { x: w * (compact ? .18 : .26), y: top };
      const sourceLength = Math.min(top * .83, compact ? 72 : 112);
      const lateral = Math.tan(result.thetaFilm);
      const available = w - (compact ? 16 : 50) - entry.x - sourceLength * Math.sin(theta);
      const rawDepth = 2 + Math.sqrt(thickness / 900) * h * .34;
      const depth = Math.min(rawDepth, h * .28, available / Math.max(.2, 2 * lateral));
      const bottom = top + depth;
      const source = { x: entry.x - sourceLength * Math.sin(theta), y: top - sourceLength * Math.cos(theta) };
      const bounce = { x: entry.x + depth * lateral, y: bottom };
      const emerge = { x: bounce.x + depth * lateral, y: top };
      const upperEnd = { x: entry.x + sourceLength * Math.sin(theta), y: source.y };
      const lowerEnd = { x: emerge.x + sourceLength * Math.sin(theta), y: source.y };
      const color = `rgb(${visibleWavelengthRgb(lambda).join(',')})`;
      const beamColor = filmLightMode === 'mono' ? color : '#f7fbff';
      const filmBeam = (a, b, width, alpha = 1) => {
        if (filmLightMode === 'white') drawBeam(ctx, a, b, '#526979', width + 2.5, alpha * .7);
        drawBeam(ctx, a, b, beamColor, width, alpha);
      };
      ctx.fillStyle = '#f4f9fc';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#cce9ee';
      ctx.fillRect(0, top, w, depth);
      ctx.fillStyle = '#d3dce9';
      ctx.fillRect(0, bottom, w, h - bottom);
      ctx.strokeStyle = '#1f6c82';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, top);
      ctx.lineTo(w, top);
      ctx.moveTo(0, bottom);
      ctx.lineTo(w, bottom);
      ctx.stroke();
      const detectorLeft = upperEnd.x - 9;
      const detectorRight = lowerEnd.x + 9;
      ctx.fillStyle = 'rgba(255,255,255,.62)';
      ctx.strokeStyle = '#6f8897'; ctx.lineWidth = 1.5;
      ctx.fillRect(detectorLeft, source.y - 7, detectorRight - detectorLeft, 14);
      ctx.strokeRect(detectorLeft, source.y - 7, detectorRight - detectorLeft, 14);
      filmBeam(source, entry, compact ? 3 : 5);
      filmBeam(entry, upperEnd, compact ? 3 : 4, .65);
      filmBeam(entry, bounce, compact ? 2.5 : 3.2, .75);
      filmBeam(bounce, emerge, compact ? 2.5 : 3.2, .75);
      filmBeam(emerge, lowerEnd, compact ? 3 : 4, .65);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath(); ctx.arc(upperEnd.x, upperEnd.y, compact ? 4 : 6, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#ea580c';
      ctx.beginPath(); ctx.arc(lowerEnd.x, lowerEnd.y, compact ? 4 : 6, 0, 2 * Math.PI); ctx.fill();
      const dimensionX = Math.min(w - 28, Math.max(entry.x, emerge.x) + (compact ? 20 : 34));
      ctx.strokeStyle = '#2a626e'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(dimensionX, top); ctx.lineTo(dimensionX, bottom);
      ctx.moveTo(dimensionX - 5, top); ctx.lineTo(dimensionX + 5, top);
      ctx.moveTo(dimensionX - 5, bottom); ctx.lineTo(dimensionX + 5, bottom); ctx.stroke();
      const thicknessLabel = Number.isInteger(thickness) ? thickness.toFixed(0) : thickness.toFixed(2);
      drawSceneLabel(ctx, compact ? w - 12 : dimensionX + 8, compact || depth < 42 ? top - 34 : (top + bottom) / 2 - 10,
        compact ? `t = ${thicknessLabel} nm` : `t = ${thicknessLabel} nm · 示意厚度`, compact ? 'right' : 'left');
      drawSceneLabel(ctx, 14, 13, '空氣 n = 1.00');
      if (depth > 42) drawSceneLabel(ctx, 14, (top + bottom) / 2 - 14, `薄膜 n = ${nFilm.toFixed(2)}`);
      drawSceneLabel(ctx, 14, bottom + 13, `基底 n = ${nSubstrate.toFixed(2)}`);
      if (!compact) {
        drawSceneLabel(ctx, entry.x - 12, top - 36, result.r01 < 0
          ? '① 上表面反射：低 n→高 n，反轉 π' : '① 上表面反射：高 n→低 n，不反轉', 'right');
        drawSceneLabel(ctx, bounce.x + 10, bottom + 12, Math.abs(result.r12) < 1e-6 ? '② 下表面：n 相同，幾乎不反射'
          : result.r12 < 0 ? '② 下表面反射：低 n→高 n，反轉 π' : '② 下表面反射：高 n→低 n，不反轉');
        drawSceneLabel(ctx, detectorRight + 8, source.y - 14, '同方向收集');
      }
      if (spectrum) {
        const swatchX = w * (compact ? .77 : .82);
        const swatchY = h * .44;
        const swatchRadius = compact ? 27 : 40;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(swatchX, swatchY, swatchRadius + 4, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = spectrum.color; ctx.strokeStyle = '#617483'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(swatchX, swatchY, swatchRadius, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        ctx.save();
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        const swatchLabelWidth = ctx.measureText('反射色').width + 20;
        ctx.restore();
        drawSceneLabel(ctx, Math.min(w - swatchLabelWidth - 8, swatchX - swatchLabelWidth / 2),
          swatchY + swatchRadius + 10, '反射色');
      } else {
        const glowX = w * (compact ? .76 : .82);
        const glowY = h * .40;
        const glowRadius = compact ? 30 : 42;
        const barWidth = compact ? 84 : 112;
        ctx.fillStyle = '#172633';
        ctx.beginPath(); ctx.arc(glowX, glowY, glowRadius + 4, 0, 2 * Math.PI); ctx.fill();
        ctx.save();
        ctx.globalAlpha = Math.pow(relativeBrightness, .85);
        ctx.shadowColor = color;
        ctx.shadowBlur = 22 * relativeBrightness;
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(glowX, glowY, glowRadius, 0, 2 * Math.PI); ctx.fill();
        ctx.restore();
        drawSceneLabel(ctx, glowX - (compact ? 51 : 58), glowY - glowRadius - 37, '合成反射光');
        ctx.fillStyle = '#172633'; ctx.fillRect(glowX - barWidth / 2, glowY + glowRadius + 10, barWidth, 9);
        ctx.fillStyle = color;
        ctx.fillRect(glowX - barWidth / 2, glowY + glowRadius + 10, barWidth * relativeBrightness, 9);
      }
      const chartTop = h * (spectrum ? .60 : .59);
      const chartBottom = h * (spectrum ? .76 : .78);
      const chartLeft = compact ? 18 : 34;
      const chartRight = w - (compact ? 18 : 34);
      if (spectrum) {
        const maxR = Math.max(.025, ...spectrum.samples.map(sample => sample.reflectance)) * 1.12;
        ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(chartLeft, chartTop); ctx.lineTo(chartLeft, chartBottom);
        ctx.lineTo(chartRight, chartBottom); ctx.stroke();
        const spectrumY = reflectance => chartBottom - reflectance / maxR * (chartBottom - chartTop);
        ctx.strokeStyle = '#126c79'; ctx.lineWidth = compact ? 2.5 : 3.2;
        ctx.beginPath();
        spectrum.samples.forEach((sample, index) => {
          const x = chartLeft + (sample.wavelength - 400) / 300 * (chartRight - chartLeft);
          const y = spectrumY(sample.reflectance);
          if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        const selectedX = chartLeft + (lambda - 400) / 300 * (chartRight - chartLeft);
        const selectedY = spectrumY(result.reflectance);
        ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#475569';
        ctx.beginPath(); ctx.moveTo(selectedX, chartTop); ctx.lineTo(selectedX, chartBottom); ctx.stroke(); ctx.restore();
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(selectedX, selectedY, 6, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = '#126c79'; ctx.beginPath(); ctx.arc(selectedX, selectedY, 4, 0, 2 * Math.PI); ctx.fill();
        drawSceneLabel(ctx, chartLeft, chartTop - 30, compact ? '反射率 / 波長' : '反射率（縱軸）隨波長（橫軸）變化');
        drawSceneLabel(ctx, chartRight, chartBottom - 32, `縱軸上限 ${(maxR * 100).toFixed(0)}%`, 'right');
        const markerLabel = `選定 ${lambda} nm：${(result.reflectance * 100).toFixed(2)}%`;
        ctx.save();
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        const markerLabelWidth = ctx.measureText(markerLabel).width + 20;
        ctx.restore();
        drawSceneLabel(ctx, clampValue(selectedX - markerLabelWidth / 2, chartLeft, chartRight - markerLabelWidth),
          chartBottom + 5, markerLabel);
      } else {
      const ampScale = Math.max(Math.abs(result.r01), Math.abs(result.r12), .04);
      ctx.strokeStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(chartLeft, (chartTop + chartBottom) / 2);
      ctx.lineTo(chartRight, (chartTop + chartBottom) / 2);
      ctx.stroke();
      [['上表面', '#2563eb', phase => result.r01 * Math.cos(phase)],
        ['下表面', '#ea580c', phase => result.r12 * Math.cos(phase + result.delta)],
        ['合成', '#15803d', phase => result.r01 * Math.cos(phase) + result.r12 * Math.cos(phase + result.delta)]
      ].forEach(([, stroke, sample]) => {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = stroke === '#15803d' ? 3 : 1.8;
        ctx.beginPath();
        for (let i = 0; i <= 180; i += 1) {
          const phase = i / 180 * 3 * Math.PI + time * 2;
          const y = (chartTop + chartBottom) / 2 - sample(phase) / (ampScale * 2.1) * (chartBottom - chartTop) * .48;
          const x = chartLeft + i / 180 * (chartRight - chartLeft);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
      const phaseFraction = .64;
      const phaseX = chartLeft + phaseFraction * (chartRight - chartLeft);
      const phaseAtX = phaseFraction * 3 * Math.PI + time * 2;
      const samples = [
        [result.r01 * Math.cos(phaseAtX), '#2563eb'],
        [result.r12 * Math.cos(phaseAtX + result.delta), '#ea580c'],
        [result.r01 * Math.cos(phaseAtX) + result.r12 * Math.cos(phaseAtX + result.delta), '#15803d']
      ];
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#52616b'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(phaseX, chartTop - 5); ctx.lineTo(phaseX, chartBottom + 4); ctx.stroke(); ctx.restore();
      samples.forEach(([sample, fill]) => {
        const y = (chartTop + chartBottom) / 2 - sample / (ampScale * 2.1) * (chartBottom - chartTop) * .48;
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(phaseX, y, 6, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(phaseX, y, 4, 0, 2 * Math.PI); ctx.fill();
      });
      drawSceneLabel(ctx, chartLeft, chartTop - 28, compact ? '兩束電場在同一點疊加' : '同一觀測點的電場：藍 ①　橘 ②　綠 合成（曲線顏色不是光色）');
      }
      const stripY = h * .87;
      const stripH = compact ? 19 : 23;
      if (filmLightMode === 'white') {
        for (let x = Math.round(chartLeft); x < chartRight; x += 2) {
          const wave = 400 + (x - chartLeft) / (chartRight - chartLeft) * 300;
          const intensity = thinFilmResult(wave, nFilm, nSubstrate, theta).reflectance;
          ctx.fillStyle = spectralColor(wave, Math.round(10 + 57 * Math.sqrt(Math.min(intensity / .12, 1))));
          ctx.fillRect(x, stripY, 2.5, stripH);
        }
        const markerX = chartLeft + (lambda - 400) / 300 * (chartRight - chartLeft);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.strokeRect(markerX - 2, stripY - 3, 5, stripH + 6);
        drawSceneLabel(ctx, chartLeft, stripY - 22, '反射光譜：白框對應上方選定波長');
        drawSceneLabel(ctx, chartLeft, stripY + stripH + 5, '400 nm');
        drawSceneLabel(ctx, chartRight, stripY + stripH + 5, '700 nm', 'right');
      } else {
        ctx.fillStyle = color;
        ctx.globalAlpha = .05 + .95 * Math.pow(relativeBrightness, .85);
        ctx.fillRect(chartLeft, stripY, chartRight - chartLeft, stripH);
        ctx.globalAlpha = 1;
        drawSceneLabel(ctx, chartLeft, stripY - 24, compact ? `反射亮度：最亮的 ${(relativeBrightness * 100).toFixed(0)}%` :
          `單色光 ${lambda} nm：反射亮度為同條件最亮的 ${(relativeBrightness * 100).toFixed(0)}%`);
      }
      setText('film-thickness-out', `${thickness.toFixed(2)} nm`);
      setText('film-n-out', nFilm.toFixed(2));
      setText('film-substrate-out', nSubstrate.toFixed(2));
      setText('film-wavelength-out', `${lambda} nm`);
      setText('film-angle-out', `${number('film-angle')}°`);
      $('film-path').innerHTML = `往返光程 = ${(2 * nFilm * number('film-thickness') * result.cosFilm).toFixed(0)} nm<small>${math('2n_f t\\cos\\theta_f')}</small>`;
      $('film-phase').innerHTML = `總相位差 ${math('\\Delta\\phi')} = ${(result.phase / Math.PI).toFixed(2)}${math('\\pi')}<small>光程相位 ${(result.delta / Math.PI).toFixed(2)}π；① ${result.r01 < 0 ? '反轉 π' : '不反轉'}、② ${result.r12 < 0 ? '反轉 π' : '不反轉'}${(result.r01 < 0) === (result.r12 < 0) ? '（兩次抵銷）' : '（差 π）'}</small>`;
      $('film-reflectance').innerHTML = `${lambda} nm 反射率 = ${(result.reflectance * 100).toFixed(2)}%<small>斜入射採 s 偏振；含膜內多次反射</small>`;
      $('film-status').innerHTML = spectrum
        ? `<span class="film-color-chip" style="background:${spectrum.color}"></span>白光反射色<small>可見光平均反射 ${(spectrum.meanReflectance * 100).toFixed(1)}% · 色樣自動曝光</small>`
        : `${Math.cos(result.phase) > .999 ? '相長相位對齊' : Math.cos(result.phase) < -.999 ? '相消相位對齊' : '相位未完全對齊'}<small>實際反射率 ${(result.reflectance * 100).toFixed(2)}%；相對最亮 ${(relativeBrightness * 100).toFixed(0)}%</small>`;
      $('film-mono-shortcuts').hidden = filmLightMode !== 'mono';
      document.querySelectorAll('.film-phase-jump').forEach(button => {
        button.disabled = Math.abs(result.r01 * result.r12) < 1e-8;
      });
    }

    function tracePlanoConvexRay(height, radius, aperture, index) {
      const flat = 7.5;
      const front = radius - Math.sqrt(radius * radius - height * height);
      const normal = { x: Math.sqrt(radius * radius - height * height) / radius, y: -height / radius };
      const inside = refractVector({ x: 1, y: 0 }, normal, 1, index);
      if (!inside || inside.x <= 0) return null;
      const exitHeight = height + (flat - front) * inside.y / inside.x;
      const outgoing = refractVector(inside, { x: 1, y: 0 }, index, 1);
      if (!outgoing || Math.abs(outgoing.y) < 1e-8) return null;
      return { front, flat, exitHeight, inside, outgoing, focus: flat - exitHeight * outgoing.x / outgoing.y };
    }

    function traceReflectorRay(height, radius, parabolic) {
      const surface = parabolic
        ? -height * height / (2 * radius)
        : -radius + Math.sqrt(radius * radius - height * height);
      const slope = parabolic ? -height / radius : -height / Math.sqrt(radius * radius - height * height);
      const nx = 1 / Math.sqrt(1 + slope * slope);
      const ny = -slope * nx;
      const outgoing = { x: 1 - 2 * nx * nx, y: -2 * nx * ny };
      const focus = surface - height * outgoing.x / outgoing.y;
      return { surface, outgoing, focus, normal: { x: nx, y: ny } };
    }

    function drawReflectorFocusing(ctx, w, h, radius, aperture) {
      const compact = w < 650;
      const parabolic = aberrationMode === 'parabola';
      const near = traceReflectorRay(Math.min(.2, aperture * .07), radius, parabolic);
      const edge = traceReflectorRay(aperture * .96, radius, parabolic);
      const centralOnly = $('aberration-stop').value === 'central';
      const axisY = h * (compact ? .39 : .42);
      const mirrorX = w * (compact ? .78 : .69);
      const sourceX = -32;
      const scale = Math.min((mirrorX - 18) / -sourceX, h * .27 / 9);
      const px = x => mirrorX + x * scale;
      const py = y => axisY - y * scale;
      ctx.fillStyle = '#f5f9fb'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(37,99,235,.045)'; ctx.fillRect(0, 0, mirrorX, h * .72);
      ctx.strokeStyle = '#9aaeba'; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(14, axisY); ctx.lineTo(w - 14, axisY); ctx.stroke();
      ctx.fillStyle = '#c6d6df'; ctx.strokeStyle = '#384e5a'; ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 100; i += 1) {
        const y = -aperture + 2 * aperture * i / 100;
        const x = parabolic ? -y * y / (2 * radius) : -radius + Math.sqrt(radius * radius - y * y);
        if (i === 0) ctx.moveTo(px(x), py(y)); else ctx.lineTo(px(x), py(y));
      }
      ctx.lineTo(mirrorX + 15, py(aperture));
      ctx.lineTo(mirrorX + 15, py(-aperture));
      ctx.closePath(); ctx.fill(); ctx.stroke();
      if (centralOnly) {
        const opening = aperture * .35;
        ctx.fillStyle = '#475569';
        ctx.fillRect(px(-radius * .22), py(aperture), 5, (aperture - opening) * scale);
        ctx.fillRect(px(-radius * .22), py(-opening), 5, (aperture - opening) * scale);
      }
      const maxFraction = centralOnly ? .33 : .96;
      [-1, 1].forEach(sign => {
        [.08, .26, .46, .70, .96].forEach(fraction => {
          if (fraction > maxFraction) return;
          const y = sign * aperture * fraction;
          const ray = traceReflectorRay(y, radius, parabolic);
          const color = fraction > .70 ? '#dc6339' : fraction < .30 ? '#2870b8' : '#188f8b';
          const begin = { x: px(sourceX), y: py(y) };
          const face = { x: px(ray.surface), y: py(y) };
          const postFocus = Math.min(radius * .20,
            aperture * .25 * Math.abs(ray.outgoing.x / ray.outgoing.y));
          const endX = ray.focus - postFocus;
          const end = { x: px(endX), y: py(y + (endX - ray.surface) * ray.outgoing.y / ray.outgoing.x) };
          drawBeam(ctx, begin, face, color, fraction > .70 ? 2.6 : 1.9, .82);
          drawBeam(ctx, face, end, color, fraction > .70 ? 2.6 : 1.9, .82);
          if (sign === 1) {
            ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(px(ray.focus), axisY, fraction > .70 ? 4 : 2.8, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
          }
          if (sign === 1 && fraction === .96 && $('aberration-show-normals').checked) {
            const n = ray.normal;
            ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#425667'; ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(face.x - n.x * 35, face.y + n.y * 35);
            ctx.lineTo(face.x + n.x * 35, face.y - n.y * 35);
            ctx.stroke(); ctx.restore();
          }
        });
      });
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#286bb1'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(px(near.focus), axisY - 34); ctx.lineTo(px(near.focus), axisY + 40); ctx.stroke();
      if (!parabolic && !centralOnly) {
        ctx.strokeStyle = '#dc6339'; ctx.beginPath();
        ctx.moveTo(px(edge.focus), axisY - 34); ctx.lineTo(px(edge.focus), axisY + 40); ctx.stroke();
      }
      ctx.restore();
      drawSceneLabel(ctx, Math.max(8, px(near.focus) - 16), axisY + 44, parabolic ? '共同 F' : '近軸 F');
      if (!parabolic && !centralOnly) drawSceneLabel(ctx, px(edge.focus) + 4, axisY - 63, '邊緣 F');
      if (!compact) drawSceneLabel(ctx, px(-radius) - 14, axisY + 77,
        parabolic ? 'Cᵥ：僅頂點曲率中心' : 'C：球心');
      drawSceneLabel(ctx, 15, 15, parabolic ? '拋物面：軸上平行光共焦' : '球面：邊緣與近軸光不共焦');
      if ($('aberration-show-zoom').checked) {
        const inset = { x: 16, y: h * .75, w: w - 32, h: h * .22 };
        ctx.fillStyle = '#172a3b'; ctx.strokeStyle = '#77909b';
        ctx.fillRect(inset.x, inset.y, inset.w, inset.h);
        ctx.strokeRect(inset.x, inset.y, inset.w, inset.h);
        const spot = limit => {
          let spread = 0;
          for (let i = 1; i <= 40; i += 1) {
            const y = aperture * limit * i / 40;
            const ray = traceReflectorRay(y, radius, parabolic);
            const atNearFocus = y + (near.focus - ray.surface) * ray.outgoing.y / ray.outgoing.x;
            spread = Math.max(spread, Math.abs(atNearFocus));
          }
          return spread;   // 近軸焦平面上的最大偏離（cm）
        };
        [['全口徑', .96], ['縮光圈', .33]].forEach(([label, limit], i) => {
          const x = inset.x + inset.w * (i ? .75 : .25);
          const y = inset.y + inset.h * .55;
          const spread = spot(limit);
          const blur = Math.min(38, 4 + spread * scale * .8);
          drawBlurSpotReadout(ctx, x, y, spread, compact, inset);
          const glow = ctx.createRadialGradient(x, y, 0, x, y, blur);
          glow.addColorStop(0, '#fff'); glow.addColorStop(.2, 'rgba(179,224,248,.9)');
          glow.addColorStop(1, 'rgba(100,183,230,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, blur, 0, 2 * Math.PI); ctx.fill();
          ctx.fillStyle = '#e2eef5'; ctx.font = `700 13px "Times New Roman", "Tinos", "DFKai-SB", serif`;
          ctx.textAlign = 'center'; ctx.fillText(label, x, inset.y + 22);
        });
        ctx.strokeStyle = '#688392'; ctx.beginPath();
        ctx.moveTo(inset.x + inset.w / 2, inset.y + 10);
        ctx.lineTo(inset.x + inset.w / 2, inset.y + inset.h - 10); ctx.stroke();
        ctx.textAlign = 'left';
      }
      $('aberration-near').innerHTML = `${parabolic ? '共同焦距' : '近軸焦距'} = ${(-near.focus).toFixed(2)} cm<small>${parabolic ? 'f = Rᵥ / 2，從鏡面頂點量起' : '從鏡面頂點量起'}</small>`;
      $('aberration-edge').innerHTML = `邊緣光焦距 = ${(-edge.focus).toFixed(2)} cm<small>按局部法線反射後求交點</small>`;
      $('aberration-difference').innerHTML = `焦距分散 = ${Math.abs(near.focus - edge.focus).toFixed(3)} cm<small>近軸與邊緣光的主軸交點距離</small>`;
      $('aberration-status').innerHTML = parabolic
        ? '軸上平行光共焦<small>離軸入射不保證無其他像差</small>'
        : centralOnly ? '縮小光圈<small>邊緣光被擋住，焦點範圍縮小</small>'
          : '球面像差<small>邊緣光比近軸光更靠近鏡面聚焦</small>';
    }

    // 焦點放大圖：十字準線＋模糊圈直徑（在近軸焦平面上量）
    function drawBlurSpotReadout(ctx, x, y, spreadCm, compact, inset) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148,180,196,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 44, y); ctx.lineTo(x + 44, y); ctx.moveTo(x, y - 30); ctx.lineTo(x, y + 30); ctx.stroke();
      const mm = spreadCm * 20;   // 直徑：2 × 偏離，cm → mm
      ctx.font = '13px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.fillStyle = '#b9d3e0';
      ctx.textAlign = compact ? 'center' : 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(mm < .05 ? '模糊圈 ≈ 0（共焦）' : `模糊圈直徑 ≈ ${mm.toFixed(mm < 1 ? 2 : 1)} mm`, compact ? x : x + 52, compact ? inset.y + inset.h - 12 : y);
      ctx.restore();
    }

    function drawAberration() {
      const { ctx, w, h } = resizeCanvas($('aberration-canvas'));
      const compact = w < 650;
      const radius = number('aberration-radius');
      const mirror = aberrationMode !== 'lens';
      const apertureInput = $('aberration-aperture');
      apertureInput.max = mirror ? Math.min(9, radius * .68).toFixed(1) : '9';
      if (Number(apertureInput.value) > Number(apertureInput.max)) apertureInput.value = apertureInput.max;
      setText('aberration-radius-label', mirror ? '頂點曲率半徑' : '球面曲率半徑');
      setText('aberration-aperture-label', mirror ? '鏡面半口徑' : '透鏡半口徑');
      $('aberration-index-control').hidden = mirror;
      $('aberration-copy').textContent = aberrationMode === 'parabola'
        ? '用與球面鏡相同的頂點曲率和口徑，讓軸上平行光射向拋物面；每條光線依局部法線反射後，應在同一焦點相遇。'
        : mirror ? '球面鏡依每個入射點的法線反射平行光；邊緣光與近軸光穿過主軸的位置不同。切換拋物面鏡，用相同口徑比較。'
          : '平行光進入單面球形、另一面平坦的透鏡；每條光線在兩個界面依照局部法線折射，邊緣光與近軸光因此交於不同位置。';
      if (mirror) {
        const aperture = number('aberration-aperture');
        setText('aberration-radius-out', `${radius.toFixed(1)} cm`);
        setText('aberration-aperture-out', `${aperture.toFixed(1)} cm`);
        drawReflectorFocusing(ctx, w, h, radius, aperture);
        return;
      }
      const aperture = Math.min(number('aberration-aperture'), radius * .88);
      const index = number('aberration-n');
      const near = tracePlanoConvexRay(Math.min(.3, aperture * .1), radius, aperture, index);
      const edge = tracePlanoConvexRay(aperture * .96, radius, aperture, index);
      if (!near || !edge) return;
      const difference = near.focus - edge.focus;
      const scale = Math.min((w - 40) / 78, h * .24 / 9);
      const xLimit = (w - 18 - 20) / scale - 15;
      const axisY = h * (compact ? .36 : .42);
      const px = x => 20 + (x + 15) * scale;
      const py = y => axisY - y * scale;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(10, axisY);
      ctx.lineTo(w - 10, axisY);
      ctx.stroke();
      ctx.fillStyle = 'rgba(56,189,248,.34)';
      ctx.strokeStyle = '#155e75';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px(near.flat), py(-aperture));
      for (let i = 0; i <= 90; i += 1) {
        const y = -aperture + i / 90 * aperture * 2;
        const x = radius - Math.sqrt(radius * radius - y * y);
        ctx.lineTo(px(x), py(y));
      }
      ctx.lineTo(px(near.flat), py(aperture));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      const centralOnly = $('aberration-stop').value === 'central';
      if (centralOnly) {
        ctx.fillStyle = 'rgba(51,65,85,.86)';
        const opening = aperture * .35;
        ctx.fillRect(px(-1), py(aperture), 6, (aperture - opening) * scale);
        ctx.fillRect(px(-1), py(-opening), 6, (aperture - opening) * scale);
      }
      const maxFraction = centralOnly ? .33 : .96;
      [-1, 1].forEach(sign => {
        [.09, .26, .46, .7, .96].forEach(fraction => {
          if (fraction > maxFraction) return;
          const y = sign * aperture * fraction;
          const ray = tracePlanoConvexRay(y, radius, aperture, index);
          if (!ray) return;
          const color = fraction > .7 ? '#ea580c' : fraction < .3 ? '#2563eb' : '#0891b2';
          const begin = { x: px(-15), y: py(y) };
          const face = { x: px(ray.front), y: py(y) };
          const back = { x: px(ray.flat), y: py(ray.exitHeight) };
          const endX = Math.min(xLimit - 3, ray.focus + 11);
          const end = { x: px(endX), y: py(ray.exitHeight + (endX - ray.flat) * ray.outgoing.y / ray.outgoing.x) };
          drawBeam(ctx, begin, face, color, fraction > .7 ? 2.4 : 1.9, .8);
          drawBeam(ctx, face, back, color, 1.8, .8);
          drawBeam(ctx, back, end, color, fraction > .7 ? 2.4 : 1.9, .8);
          if ($('aberration-show-normals').checked && fraction === .96 && sign === 1) {
            const normal = { x: Math.sqrt(radius * radius - y * y) / radius, y: -y / radius };
            ctx.save();
            ctx.strokeStyle = '#475569';
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(face.x - normal.x * 35, face.y + normal.y * 35);
            ctx.lineTo(face.x + normal.x * 35, face.y - normal.y * 35);
            ctx.stroke();
            ctx.restore();
          }
        });
      });
      const offscreenFocus = near.focus > xLimit || edge.focus > xLimit;
      [
        { focus: near.focus, color: '#2563eb', label: '近軸 F' },
        { focus: edge.focus, color: '#ea580c', label: '邊緣 F' }
      ].forEach(marker => {
        if (px(marker.focus) > w - 16) return;
        ctx.save();
        ctx.strokeStyle = marker.color;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(px(marker.focus), axisY - (compact ? 45 : 80));
        ctx.lineTo(px(marker.focus), axisY + 50);
        ctx.stroke();
        ctx.restore();
        const labelX = Math.max(8, Math.min(w - 95, px(marker.focus) - 38));
        drawSceneLabel(ctx, labelX, axisY + (marker.color === '#2563eb' ? 44 : -76), marker.label);
      });
      if (offscreenFocus) drawSceneLabel(ctx, w - (compact ? 115 : 150), axisY + 78,
        compact ? '焦點在右側 →' : '焦點位於視窗右方 →');
      drawSceneLabel(ctx, Math.max(8, px(near.flat) - 48),
        axisY + Math.max(aperture * scale + 28, 100), '球面平凸透鏡');
      drawSceneLabel(ctx, 15, 15, centralOnly ? '光圈縮小：邊緣光被遮住' : '全口徑：邊緣光與近軸光焦點不同');
      if ($('aberration-show-zoom').checked) {
        const inset = { x: 16, y: h * .74, w: w - 32, h: h * .23 };
        ctx.fillStyle = '#152638';
        ctx.strokeStyle = '#607a89';
        ctx.fillRect(inset.x, inset.y, inset.w, inset.h);
        ctx.strokeRect(inset.x, inset.y, inset.w, inset.h);
        const blurAt = limit => {
          let spread = 0;
          for (let j = 1; j <= 40; j += 1) {
            const y = aperture * limit * j / 40;
            const ray = tracePlanoConvexRay(y, radius, aperture, index);
            if (!ray) continue;
            spread = Math.max(spread, Math.abs(ray.exitHeight + (near.focus - ray.flat) * ray.outgoing.y / ray.outgoing.x));
          }
          return spread;
        };
        const cases = [['全口徑：光點有暈圈', .96], ['縮光圈：光點較集中', .33]];
        cases.forEach(([label, limit], i) => {
          const x = inset.x + inset.w * (i ? .75 : .25);
          const y = inset.y + inset.h * .53;
          const spread = blurAt(limit);
          const blur = Math.min(38, 4 + spread * 18);
          drawBlurSpotReadout(ctx, x, y, spread, compact, inset);
          const glow = ctx.createRadialGradient(x, y, 0, x, y, blur);
          glow.addColorStop(0, '#ffffff'); glow.addColorStop(.15, 'rgba(188,225,255,.9)'); glow.addColorStop(1, 'rgba(85,172,237,0)');
          ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, blur, 0, 2 * Math.PI); ctx.fill();
          ctx.fillStyle = '#dceef8'; ctx.font = `700 13px "Times New Roman", "Tinos", "DFKai-SB", serif`;
          ctx.textAlign = 'center'; ctx.fillText(compact ? label.split('：')[0] : label, x, inset.y + 22);
        });
        ctx.strokeStyle = '#6b8896'; ctx.beginPath(); ctx.moveTo(inset.x + inset.w / 2, inset.y + 10); ctx.lineTo(inset.x + inset.w / 2, inset.y + inset.h - 10); ctx.stroke();
      }
      setText('aberration-radius-out', `${radius.toFixed(1)} cm`);
      setText('aberration-aperture-out', `${aperture.toFixed(1)} cm`);
      setText('aberration-n-out', index.toFixed(2));
      $('aberration-near').innerHTML = `近軸焦點 = ${near.focus.toFixed(1)} cm<small>從球面頂點量起</small>`;
      $('aberration-edge').innerHTML = `邊緣焦點 = ${edge.focus.toFixed(1)} cm<small>球面邊緣實際折射光線</small>`;
      $('aberration-difference').innerHTML = `縱向球差 = ${Math.abs(difference).toFixed(2)} cm<small>兩焦點沿主軸的距離</small>`;
      $('aberration-status').innerHTML = offscreenFocus
        ? '焦點在視窗右方<small>尺規保持固定，焦距仍由上方讀值顯示</small>'
        : centralOnly ? '縮小光圈<small>邊緣光被遮住；較接近單一焦點</small>'
          : '全口徑<small>邊緣光通常較早穿過主軸</small>';
    }

    function instrumentBackdrop(ctx, w, h, title, subtitle) {
      const fill = ctx.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, '#f6fafb');
      fill.addColorStop(1, '#e5eff1');
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(87, 119, 128, .09)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath(); ctx.moveTo(x + .5, 0); ctx.lineTo(x + .5, h); ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(w, y + .5); ctx.stroke();
      }
      ctx.fillStyle = '#18343e';
      ctx.textAlign = 'left';
      ctx.font = '700 17px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText(title, 22, 31);
      ctx.fillStyle = '#617982';
      ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif';
      const lines = [];
      let line = '';
      for (const character of subtitle) {
        if (ctx.measureText(line + character).width > w - 44 && line) {
          lines.push(line);
          line = character;
        } else line += character;
      }
      if (line) lines.push(line);
      lines.slice(0, 3).forEach((text, index) => ctx.fillText(text, 22, 51 + index * 15));
      ctx.strokeStyle = '#c7d8dc';
      const ruleY = 64 + Math.min(2, lines.length - 1) * 15;
      ctx.beginPath(); ctx.moveTo(20, ruleY); ctx.lineTo(w - 20, ruleY); ctx.stroke();
    }

    function instrumentParticle(ctx, x, y, color, radius = 6) {
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 19;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x - radius * .25, y - radius * .28, Math.max(1.5, radius * .27), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    const cyclotronPhaseRate = 2.4;
    const cyclotronArcPortion = .68;

    function cyclotronPath(B, voltage, detune) {
      const q = 1.602176634e-19;
      const m = 1.67262192369e-27;
      const maxRadius = .68;
      const gap = .06;
      const arcs = [];
      let energy = .08;
      let y = 0;
      for (let i = 0; i < 180; i += 1) {
        const gain = voltage / 1000 * Math.cos(Math.PI * i * detune / 100);
        energy = Math.max(.012, energy + gain);
        const speed = Math.sqrt(2 * energy * 1e6 * q / m);
        const radius = m * speed / (q * B);
        const direction = i % 2 === 0 ? 1 : -1;
        if (Math.hypot(gap / 2, y + direction * radius) + radius > maxRadius && arcs.length) break;
        arcs.push({ energy, speed, radius, direction, y, gain });
        y += direction * 2 * radius;
      }
      return arcs;
    }

    function cyclotronPoint(arc, angle) {
      return {
        x: arc.direction * (.03 + arc.radius * Math.sin(angle)),
        y: arc.y + arc.direction * arc.radius * (1 - Math.cos(angle))
      };
    }

    function drawCyclotron() {
      return drawCyclotronDiagram();
      const B = number('cyc-field');
      const voltage = number('cyc-voltage');
      const detune = number('cyc-detune');
      const arcs = cyclotronPath(B, voltage, detune);
      const phase = ((time * 5.4) % arcs.length + arcs.length) % arcs.length;
      const arcIndex = Math.min(arcs.length - 1, Math.floor(phase));
      const angle = Math.PI * (phase - arcIndex);
      const arc = arcs[arcIndex];
      const point = cyclotronPoint(arc, angle);
      const fc = 1.602176634e-19 * B / (2 * Math.PI * 1.67262192369e-27) / 1e6;
      setText('cyc-field-out', `${B.toFixed(2)} T`);
      setText('cyc-voltage-out', `${voltage.toFixed(0)} kV`);
      setText('cyc-detune-out', `${detune > 0 ? '+' : ''}${detune.toFixed(1)}%`);
      setText('cyc-speed-out', `${number('cyc-speed').toFixed(2)}x`);
      $('cyc-energy').innerHTML = `動能 ${arc.energy.toFixed(2)} MeV<small>第 ${arcIndex + 1} 次跨越間隙後</small>`;
      $('cyc-radius').innerHTML = `軌道半徑 ${arc.radius.toFixed(2)} m<small>v/c ≈ ${(arc.speed / 299792458).toFixed(3)}；r = mv/qB</small>`;
      $('cyc-frequency').innerHTML = `共振頻率 ${fc.toFixed(2)} MHz<small>目前射頻 ${(fc * (1 + detune / 100)).toFixed(2)} MHz</small>`;
      const losing = arc.gain < 0;
      $('cyc-status').classList.toggle('warning', Math.abs(detune) > 1.5);
      $('cyc-status').innerHTML = losing ? '失相，穿越間隙時減速<small>電場此刻與粒子速度相反</small>'
        : Math.abs(detune) > 1.5 ? '射頻未同步<small>下一圈跨越間隙時的電場相位會改變</small>'
        : '同步加速<small>磁力轉彎；間隙電場增加動能</small>';

      const { ctx, w, h } = resizeCanvas($('cyclotron-canvas'));
      instrumentBackdrop(ctx, w, h, '迴旋加速器 · 俯視', '質子 q = +e；非相對論模型；裝置半徑 0.68 m');
      const compact = w < 670;
      const cx = compact ? w / 2 : w * .47;
      const cy = compact ? h * .48 : h * .51;
      const outer = compact ? Math.min(w * .43, h * .32) : Math.min(w * .26, h * .38);
      const scale = outer / .68;
      const gap = Math.max(13, outer * .105);

      ctx.save();
      ctx.shadowColor = 'rgba(27, 66, 75, .20)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 11;
      ctx.fillStyle = '#b8cbd0';
      ctx.beginPath(); ctx.arc(cx, cy, outer + 17, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#edf4f5';
      ctx.beginPath(); ctx.arc(cx, cy, outer + 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#758f99'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(cx, cy, outer + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, outer, 0, Math.PI * 2); ctx.clip();
      const dee = ctx.createLinearGradient(cx - outer, 0, cx + outer, 0);
      dee.addColorStop(0, '#dce9eb'); dee.addColorStop(.5, '#eef5f5'); dee.addColorStop(1, '#bcd2d6');
      ctx.fillStyle = dee; ctx.fillRect(cx - outer, cy - outer, 2 * outer, 2 * outer);
      ctx.fillStyle = '#f9fbfb'; ctx.fillRect(cx - gap / 2, cy - outer, gap, outer * 2);
      ctx.strokeStyle = '#7597a0'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx - gap / 2, cy - outer); ctx.lineTo(cx - gap / 2, cy + outer);
      ctx.moveTo(cx + gap / 2, cy - outer); ctx.lineTo(cx + gap / 2, cy + outer); ctx.stroke();
      if ($('cyc-show-field').checked) {
        for (let yy = cy - outer + 21; yy < cy + outer - 10; yy += compact ? 39 : 38) {
          for (let xx = cx - outer + 20; xx < cx + outer - 10; xx += compact ? 39 : 38) {
            if (Math.hypot(xx - cx, yy - cy) > outer - 13 || Math.abs(xx - cx) < gap / 2 + 10) continue;
            ctx.strokeStyle = 'rgba(48, 100, 115, .30)'; ctx.lineWidth = 1;
            ctx.beginPath(); ctx.arc(xx, yy, 5, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = 'rgba(48, 100, 115, .55)';
            ctx.beginPath(); ctx.arc(xx, yy, 1.6, 0, Math.PI * 2); ctx.fill();
          }
        }
        const fieldSign = Math.cos(Math.PI * (1 + detune / 100) * phase) >= 0 ? 1 : -1;
        for (let yy = cy - outer * .52; yy <= cy + outer * .52; yy += outer * .30) {
          drawArrow(ctx, cx - fieldSign * gap * .28, yy, cx + fieldSign * gap * .28, yy, '#db6b2c');
        }
        ctx.fillStyle = '#b34d1e'; ctx.font = '700 15px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.textAlign = 'center';
        ctx.fillText(fieldSign > 0 ? '+    E→    −' : '−    ←E    +', cx, cy - outer - 25);
      }
      ctx.restore();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, outer - 2, 0, Math.PI * 2); ctx.clip();
      if ($('cyc-show-trail').checked) {
        ctx.strokeStyle = 'rgba(35, 139, 127, .44)'; ctx.lineWidth = compact ? 1.7 : 2;
        ctx.beginPath();
        let first = true;
        for (let i = 0; i <= arcIndex; i += 1) {
          const segment = arcs[i];
          const limit = i === arcIndex ? angle : Math.PI;
          for (let step = 0; step <= Math.max(1, Math.ceil(limit / .055)); step += 1) {
            const p = cyclotronPoint(segment, Math.min(limit, step * .055));
            const xx = cx + p.x * scale, yy = cy + p.y * scale;
            if (first) { ctx.moveTo(xx, yy); first = false; }
            else ctx.lineTo(xx, yy);
          }
        }
        ctx.stroke();
      }
      const pTrail = cyclotronPoint(arc, Math.max(0, angle - .28));
      ctx.strokeStyle = '#0c746b'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx + pTrail.x * scale, cy + pTrail.y * scale);
      for (let k = 1; k <= 8; k += 1) {
        const p = cyclotronPoint(arc, Math.max(0, angle - .28 + k * .035));
        ctx.lineTo(cx + p.x * scale, cy + p.y * scale);
      }
      ctx.stroke();
      instrumentParticle(ctx, cx + point.x * scale, cy + point.y * scale, '#00a58c', compact ? 5 : 7);
      ctx.restore();
      ctx.fillStyle = '#1e4853'; ctx.textAlign = 'center'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('D 電極', cx - outer * .55, cy - outer * .45);
      ctx.fillText('D 電極', cx + outer * .55, cy - outer * .45);
      ctx.fillStyle = '#436775'; ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('磁場朝向觀察者 ⊙', cx, Math.min(h - 35, cy + outer + 34));
      const readX = compact ? 20 : w - 245;
      const readY = compact ? h - 92 : 114;
      ctx.textAlign = 'left'; ctx.fillStyle = '#254954'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText(`跨越間隙：${arcIndex + 1} 次`, readX, readY);
      ctx.fillText(`目前變化：${arc.gain >= 0 ? '+' : ''}${arc.gain.toFixed(3)} MeV`, readX, readY + 24);
      ctx.fillText(`速率：${(arc.speed / 1e6).toFixed(1)} × 10⁶ m/s`, readX, readY + 48);
      ctx.fillStyle = '#728c93'; ctx.fillRect(20, h - 17, w - 40, 4);
      ctx.fillStyle = '#0f766e'; ctx.fillRect(20, h - 17, (w - 40) * (phase / arcs.length), 4);
    }

    function drawCyclotronDiagram() {
      const B = number('cyc-field');
      const voltage = number('cyc-voltage');
      const detune = number('cyc-detune');
      const arcs = cyclotronPath(B, voltage, detune);
      const phase = positiveModulo(time * cyclotronPhaseRate, arcs.length + .65);
      document.querySelectorAll('.cyc-jump').forEach(button => {
        button.disabled = Number(button.dataset.crossing) >= arcs.length;
        button.title = button.disabled ? `目前設定最多只能完成 ${arcs.length} 次穿隙` : '';
      });
      const index = Math.min(arcs.length - 1, Math.floor(phase));
      const arc = arcs[index];
      const fraction = phase - index;
      const exitAt = arcs.length - 1 + cyclotronArcPortion / 2;
      const exiting = phase >= exitAt;
      const inGap = !exiting && fraction > cyclotronArcPortion && index < arcs.length - 1;
      const gapProgress = inGap ? (fraction - cyclotronArcPortion) / (1 - cyclotronArcPortion) : 0;
      const angle = exiting ? Math.PI / 2 : Math.PI * Math.min(1, fraction / cyclotronArcPortion);
      const exitStart = cyclotronPoint(arcs.at(-1), Math.PI / 2);
      const exitEnd = { x: exitStart.x, y: arcs.at(-1).direction * .82 };
      const exitFraction = exiting ? Math.min(1, (phase - exitAt) / (arcs.length + .65 - exitAt)) : 0;
      const point = exiting
        ? { x: exitStart.x, y: exitStart.y + (exitEnd.y - exitStart.y) * exitFraction }
        : inGap
          ? { x: arc.direction * .03 * (1 - 2 * gapProgress), y: arc.y + arc.direction * 2 * arc.radius }
          : cyclotronPoint(arc, angle);
      const energyNow = inGap ? arc.energy + (arcs[index + 1].energy - arc.energy) * gapProgress : arc.energy;
      const speedNow = Math.sqrt(2 * energyNow * 1e6 * 1.602176634e-19 / 1.67262192369e-27);
      const fc = 1.602176634e-19 * B / (2 * Math.PI * 1.67262192369e-27) / 1e6;
      setText('cyc-field-out', `${B.toFixed(2)} T`);
      setText('cyc-voltage-out', `${voltage.toFixed(0)} kV`);
      setText('cyc-detune-out', `${detune > 0 ? '+' : ''}${detune.toFixed(1)}%`);
      setText('cyc-speed-out', `${number('cyc-speed').toFixed(2)}x`);
      $('cyc-energy').innerHTML = `動能 ${energyNow.toFixed(2)} MeV<small>${inGap ? '狹縫電場中增減動能' : `第 ${index + 1} 次跨越間隙後`}；${math('\\Delta K=qV\\cos\\phi')}</small>`;
      $('cyc-radius').innerHTML = `軌道半徑 ${arc.radius.toFixed(2)} m<small>${math('r=mv/(qB)')}；速率 ${(speedNow / 1e6).toFixed(1)} × 10⁶ m/s</small>`;
      $('cyc-frequency').innerHTML = `共振頻率 ${fc.toFixed(2)} MHz<small>${math('f_c=qB/(2\\pi m)')}；射頻 ${(fc * (1 + detune / 100)).toFixed(2)} MHz；半徑 0.68 m 時 ${math('K_{max}=q^2B^2R^2/2m')} = ${((1.602176634e-19 * B * .68) ** 2 / (2 * 1.67262192369e-27) / 1.602176634e-13).toFixed(1)} MeV</small>`;
      const detuned = Math.abs(detune) > 1.5;
      $('cyc-status').classList.toggle('warning', detuned || arc.gain < 0);
      $('cyc-status').innerHTML = arc.gain < 0 ? '失相：間隙減速<small>電場方向與粒子速度相反</small>'
        : detuned ? '射頻未同步<small>累積相位差使每次增能不再相同</small>'
        : '同步加速<small>D 電極內只轉彎，間隙才改變動能</small>';

      const { ctx, w, h } = resizeCanvas($('cyclotron-canvas'));
      const compact = w < 700;
      const cx = compact ? w * .5 : w * .36;
      const cy = compact ? h * .36 : h * .51;
      const outer = compact ? Math.min(w * .39, h * .27) : Math.min(w * .25, h * .38);
      const scale = outer / .68;
      const gap = .06 * scale;
      ctx.fillStyle = '#f6f9f8'; ctx.fillRect(0, 0, w, h);
      const zoom = cyclotronView === 'follow' ? Math.max(1, Math.min(3.2, .70 / arc.radius)) : 1;
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, compact ? w : w * .64, compact ? h * .70 : h); ctx.clip();
      ctx.translate(cx, cy); ctx.scale(zoom, zoom); ctx.translate(-cx, -cy);
      ctx.fillStyle = '#dee8e9'; ctx.beginPath(); ctx.arc(cx, cy, outer + 16, 0, 2 * Math.PI); ctx.fill();
      ctx.strokeStyle = '#91aab0'; ctx.lineWidth = 2 / zoom; ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, outer, 0, 2 * Math.PI); ctx.clip();
      const leftFill = ctx.createLinearGradient(cx - outer, 0, cx, 0);
      leftFill.addColorStop(0, '#acbdc0'); leftFill.addColorStop(1, '#e2ebeb');
      const rightFill = ctx.createLinearGradient(cx, 0, cx + outer, 0);
      rightFill.addColorStop(0, '#e2ebeb'); rightFill.addColorStop(1, '#acbdc0');
      ctx.fillStyle = leftFill; ctx.fillRect(cx - outer, cy - outer, outer - gap / 2, 2 * outer);
      ctx.fillStyle = rightFill; ctx.fillRect(cx + gap / 2, cy - outer, outer - gap / 2, 2 * outer);
      ctx.fillStyle = '#fff'; ctx.fillRect(cx - gap / 2, cy - outer, gap, 2 * outer);
      ctx.strokeStyle = '#6f8d95'; ctx.lineWidth = 2 / zoom;
      ctx.beginPath(); ctx.moveTo(cx - gap / 2, cy - outer); ctx.lineTo(cx - gap / 2, cy + outer);
      ctx.moveTo(cx + gap / 2, cy - outer); ctx.lineTo(cx + gap / 2, cy + outer); ctx.stroke();
      if ($('cyc-show-field').checked) {
        const spacing = (compact ? 45 : 47) / zoom;
        for (let y = cy - outer + spacing / 2; y < cy + outer - spacing / 2; y += spacing) {
          for (let x = cx - outer + spacing / 2; x < cx + outer - spacing / 2; x += spacing) {
            if (Math.hypot(x - cx, y - cy) > outer - 10 / zoom || Math.abs(x - cx) < gap / 2 + 8 / zoom) continue;
            ctx.fillStyle = 'rgba(47,104,121,.55)';
            ctx.beginPath(); ctx.arc(x, y, (compact ? 2.2 : 2.8) / zoom, 0, 2 * Math.PI); ctx.fill();
          }
        }
      }
      ctx.restore();
      const tubeX = cx + exitStart.x * scale;
      const tubeStartY = cy + exitStart.y * scale;
      const tubeEndY = cy + exitEnd.y * scale;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#677e85'; ctx.lineWidth = (compact ? 14 : 19) / zoom;
      ctx.beginPath(); ctx.moveTo(tubeX, tubeStartY); ctx.lineTo(tubeX, tubeEndY); ctx.stroke();
      ctx.strokeStyle = '#f7fbfb'; ctx.lineWidth = (compact ? 8 : 12) / zoom;
      ctx.beginPath(); ctx.moveTo(tubeX, tubeStartY); ctx.lineTo(tubeX, tubeEndY); ctx.stroke();
      ctx.lineCap = 'butt';
      if ($('cyc-show-field').checked) {
        const sign = Math.cos(Math.PI * (1 + detune / 100) * phase) >= 0 ? 1 : -1;
        for (const offset of [-.42, 0, .42]) {
          const y = cy + offset * outer;
          drawArrow(ctx, cx - sign * gap * .43, y, cx + sign * gap * .43, y, '#cf6b3b', 1 / zoom);
        }
      }
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, outer - 2, 0, 2 * Math.PI); ctx.clip();
      if ($('cyc-show-trail').checked) {
        ctx.strokeStyle = 'rgba(42,116,112,.36)'; ctx.lineWidth = (compact ? 1.8 : 2.2) / zoom;
        ctx.beginPath(); let started = false;
        for (let i = 0; i < index; i += 1) {
          const samples = Math.ceil(Math.PI / .035);
          for (let j = 0; j <= samples; j += 1) {
            const p = cyclotronPoint(arcs[i], Math.PI * j / samples);
            if (!started) { ctx.moveTo(cx + p.x * scale, cy + p.y * scale); started = true; }
            else ctx.lineTo(cx + p.x * scale, cy + p.y * scale);
          }
        }
        ctx.stroke();
        const start = cyclotronPoint(arc, 0);
        ctx.strokeStyle = '#127d74'; ctx.lineWidth = (compact ? 2.8 : 3.5) / zoom;
        ctx.beginPath();
        if (index > 0) {
          const previous = cyclotronPoint(arcs[index - 1], Math.PI);
          ctx.moveTo(cx + previous.x * scale, cy + previous.y * scale);
          ctx.lineTo(cx + start.x * scale, cy + start.y * scale);
        } else ctx.moveTo(cx + start.x * scale, cy + start.y * scale);
        const samples = Math.max(1, Math.ceil(angle / .035));
        for (let j = 1; j <= samples; j += 1) {
          const p = cyclotronPoint(arc, angle * j / samples);
          ctx.lineTo(cx + p.x * scale, cy + p.y * scale);
        }
        if (inGap || exiting) ctx.lineTo(cx + point.x * scale, cy + point.y * scale);
        ctx.stroke();
      }
      if ($('cyc-show-intervals').checked) {
        ctx.fillStyle = '#205f62';
        ctx.strokeStyle = 'rgba(255,255,255,.95)';
        ctx.lineWidth = 1.3 / zoom;
        for (let i = 0; i < index; i += 1) for (const fraction of [.25, .5, .75]) {
          const p = cyclotronPoint(arcs[i], Math.PI * fraction);
          ctx.beginPath(); ctx.arc(cx + p.x * scale, cy + p.y * scale, (compact ? 2.7 : 3.2) / zoom, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
        }
      }
      const particleX = cx + point.x * scale, particleY = cy + point.y * scale;
      ctx.restore();
      if ($('cyc-show-velocity').checked) {
        const tangent = exiting ? { x: 0, y: arcs.at(-1).direction }
          : inGap ? { x: -arc.direction, y: 0 }
            : { x: arc.direction * Math.cos(angle), y: arc.direction * Math.sin(angle) };
        const maxSpeed = arcs.at(-1).speed;
        const speedRatio = Math.max(0, Math.min(1, (speedNow - arcs[0].speed) / Math.max(1, maxSpeed - arcs[0].speed)));
        const length = ((compact ? 20 : 26) + (compact ? 17 : 29) * speedRatio) / zoom;
        drawArrow(ctx, particleX + tangent.x * 12 / zoom, particleY + tangent.y * 12 / zoom,
          particleX + tangent.x * length, particleY + tangent.y * length, css('--green'), 1 / zoom);
      }
      instrumentParticle(ctx, particleX, particleY, '#147f75', (compact ? 6 : 8) / zoom);
      ctx.restore();
      // 文字用畫面座標畫：跟隨放大時字級不變，也不會跑出畫面
      ctx.save();
      const dx = Math.min(outer * .62 * zoom, cx - 24, (compact ? w : w * .64) - cx - 24), dy = Math.min(outer * .3 * zoom, cy - 60);
      ctx.fillStyle = '#345965'; ctx.font = `700 ${compact ? 14 : 16}px "Times New Roman", "Tinos", "DFKai-SB", serif`; ctx.textAlign = 'center';
      ctx.fillText('D', cx - dx, cy - dy);
      ctx.fillText('D', cx + dx, cy - dy);
      const lift = compact && zoom > 1 ? 12 : 0;   // 手機放大時往上讓開下方圖表的標題
      if (zoom > 1) { ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.beginPath(); ctx.roundRect(cx - 92, cy + outer + 16 - lift, 184, 40, 6); ctx.fill(); }
      ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.88)'; ctx.lineWidth = 4; ctx.fillStyle = '#4f6a72';
      [['磁場朝向紙外：點記號', 31], [$('cyc-show-intervals').checked ? '每個半圈內：小點等時間間隔' : '綠色箭頭：切線速度', 48]].forEach(([line, down]) => {
        ctx.strokeText(line, cx, cy + outer + down - lift); ctx.fillText(line, cx, cy + outer + down - lift);
      });
      ctx.restore();
      const chart = compact
        ? { x: w * .08, y: h * .74, width: w * .84, height: h * .17 }
        : { x: w * .67, y: h * .25, width: w * .27, height: h * .46 };
      ctx.strokeStyle = '#aebfc2'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(chart.x, chart.y); ctx.lineTo(chart.x, chart.y + chart.height);
      ctx.lineTo(chart.x + chart.width, chart.y + chart.height); ctx.stroke();
      const limit = Math.min(arcs.length, compact ? 12 : 16);
      const first = Math.max(0, Math.min(index - limit + (inGap ? 2 : 1), arcs.length - limit));
      const speedCeiling = Math.max(5e6, Math.ceil(Math.max(...arcs.map(item => item.speed)) / 5e6) * 5e6);
      const stepWidth = chart.width / limit;
      ctx.strokeStyle = '#d7e1e2'; ctx.lineWidth = 1;
      for (const ratio of [.25, .5, .75]) {
        const gridY = chart.y + chart.height * (1 - ratio);
        ctx.beginPath(); ctx.moveTo(chart.x, gridY); ctx.lineTo(chart.x + chart.width, gridY); ctx.stroke();
      }
      ctx.strokeStyle = '#177d75'; ctx.lineWidth = 2.4; ctx.lineJoin = 'miter';
      ctx.beginPath();
      for (let i = 0; i <= index - first; i += 1) {
        const y = chart.y + chart.height * (1 - arcs[first + i].speed / speedCeiling);
        const left = chart.x + i * stepWidth, right = left + stepWidth;
        if (i === 0) ctx.moveTo(left, y); else ctx.lineTo(left, y);
        ctx.lineTo(right, y);
      }
      ctx.stroke();
      const markerIndex = Math.min(index - first, limit - 1);
      const markerX = chart.x + (markerIndex + 1 + gapProgress) * stepWidth;
      const markerY = chart.y + chart.height * (1 - speedNow / speedCeiling);
      if (inGap) {
        ctx.strokeStyle = '#b64b35'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(chart.x + (markerIndex + 1) * stepWidth,
          chart.y + chart.height * (1 - arc.speed / speedCeiling));
        ctx.lineTo(markerX, markerY); ctx.stroke();
      }
      ctx.fillStyle = '#d35b43'; ctx.beginPath(); ctx.arc(markerX, markerY, compact ? 4 : 5, 0, 2 * Math.PI); ctx.fill();
      ctx.fillStyle = '#425f68'; ctx.font = `700 ${compact ? 11 : 14}px "Times New Roman", "Tinos", "DFKai-SB", serif`; ctx.textAlign = 'left';
      ctx.fillText(`目前 ${(speedNow / 1e6).toFixed(1)} × 10⁶ m/s`, chart.x, chart.y - 33);
      ctx.fillText('每次穿隙後的速率（固定刻度）', chart.x, chart.y - 15);
      ctx.font = `11px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText(`${(speedCeiling / 1e6).toFixed(0)} × 10⁶ m/s`, chart.x + 4, chart.y + 13);
      ctx.fillText('0', chart.x + 4, chart.y + chart.height - 5);
      if (!compact) {
        ctx.fillText(`第 ${index + 1} 次跨越`, chart.x, chart.y + chart.height + 26);
        ctx.fillText(`本次增能 ${arc.gain >= 0 ? '+' : ''}${arc.gain.toFixed(3)} MeV`, chart.x, chart.y + chart.height + 49);
        const inset = { x: chart.x - 10, y: h * .77, width: chart.width + 20, height: h * .19 };
        ctx.fillStyle = '#eaf1f0';
        ctx.fillRect(inset.x, inset.y, inset.width, inset.height);
        ctx.strokeStyle = '#a6bac0'; ctx.lineWidth = 1.5;
        ctx.strokeRect(inset.x, inset.y, inset.width, inset.height);
        ctx.textAlign = 'left'; ctx.fillStyle = '#31545e';
        ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText('電極間隙放大', inset.x + 12, inset.y + 22);
        const leftEdge = inset.x + inset.width * .37;
        const rightEdge = inset.x + inset.width * .63;
        const trackY = inset.y + inset.height * .55;
        ctx.fillStyle = '#bdcfd1';
        ctx.fillRect(inset.x + 12, trackY - 16, leftEdge - inset.x - 12, 32);
        ctx.fillRect(rightEdge, trackY - 16, inset.x + inset.width - rightEdge - 12, 32);
        ctx.strokeStyle = '#75949a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(leftEdge, trackY - 18); ctx.lineTo(leftEdge, trackY + 18);
        ctx.moveTo(rightEdge, trackY - 18); ctx.lineTo(rightEdge, trackY + 18); ctx.stroke();
        const next = arcs[Math.min(index + 1, arcs.length - 1)];
        const crossingDirection = -arc.direction;
        const fieldDirection = crossingDirection * Math.sign(next.gain);
        if ($('cyc-show-field').checked && fieldDirection) {
          const mid = (leftEdge + rightEdge) / 2;
          drawArrow(ctx, mid - fieldDirection * 19, trackY - 18, mid + fieldDirection * 19, trackY - 18, '#c86137');
        }
        ctx.strokeStyle = '#16776f'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(leftEdge + 4, trackY); ctx.lineTo(rightEdge - 4, trackY); ctx.stroke();
        if (inGap) {
          const progress = gapProgress;
          const particleX = crossingDirection > 0
            ? leftEdge + 4 + progress * (rightEdge - leftEdge - 8)
            : rightEdge - 4 - progress * (rightEdge - leftEdge - 8);
          instrumentParticle(ctx, particleX, trackY, '#147f75', 6);
        }
        ctx.fillStyle = '#4d6a72'; ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif';
        ctx.fillText(`穿隙前 ${(arc.speed / 1e6).toFixed(1)}`, inset.x + 12, inset.y + inset.height - 12);
        ctx.textAlign = 'right';
        ctx.fillText(`穿隙後 ${(next.speed / 1e6).toFixed(1)} × 10⁶ m/s`, inset.x + inset.width - 12, inset.y + inset.height - 12);
      }
    }

    const selectorPathCache = new Map();

    function selectorPath(E, B, velocity, charge = 1, massU = 200) {
      const key = `${E.toFixed(2)}:${B.toFixed(2)}:${velocity.toFixed(2)}:${charge}:${massU}`;
      if (selectorPathCache.has(key)) return selectorPathCache.get(key);
      const chargeToMass = charge * 1.602176634e-19 / (massU * 1.66053906660e-27);
      const length = .02;
      const halfGap = .0015;
      const aperture = .00025;
      const dt = 8e-9;
      let x = 0, y = 0, vx = velocity * 1000, vy = 0;
      const points = [{ x, y, t: 0 }];
      let result = 'running';
      for (let i = 1; i <= 1900; i += 1) {
        const ax = chargeToMass * B * vy;
        const ay = chargeToMass * (E * 1000 - B * vx);
        const midVx = vx + ax * dt / 2;
        const midVy = vy + ay * dt / 2;
        x += midVx * dt;
        y += midVy * dt;
        vx += chargeToMass * B * midVy * dt;
        vy += chargeToMass * (E * 1000 - B * midVx) * dt;
        points.push({ x, y, t: i * dt });
        if (Math.abs(y) >= halfGap) { result = 'plate'; break; }
        if (x >= length) { result = Math.abs(y) <= aperture ? 'passed' : 'slit'; break; }
        if (x < -.002 || vx <= 0) { result = 'turned'; break; }
      }
      const path = { points, result, duration: points[points.length - 1].t };
      selectorPathCache.set(key, path);
      if (selectorPathCache.size > 80) selectorPathCache.delete(selectorPathCache.keys().next().value);
      return path;
    }

    function drawVelocitySelector() {
      const E = number('sel-e');
      const B = number('sel-b');
      const velocity = number('sel-v');
      const target = E / B;
      const [charge, massU] = $('sel-ion').value.split(':').map(Number);
      const sign = Math.sign(charge);
      const path = selectorPath(E, B, velocity, charge, massU);
      const ionName = `${massU} u ${Math.abs(charge) === 2 ? '二價' : '一價'}${charge > 0 ? '正' : '負'}離子`;
      setText('sel-e-out', `${E.toFixed(1)} kV/m`);
      setText('sel-b-out', `${B.toFixed(2)} T`);
      setText('sel-v-out', `${velocity.toFixed(1)} km/s`);
      setText('sel-speed-out', `${number('sel-speed').toFixed(2)}x`);
      $('sel-target').innerHTML = `通過速度 ${target.toFixed(2)} km/s<small>${math('v=E/B')}；與 q、m 無關</small>`;
      $('sel-electric').innerHTML = `電場力 ${math(`${(1.602176634 * Math.abs(charge) * E).toFixed(2)}\\times10^{-16}\\,\\mathrm{N}`)}<small>${math('F_E=qE')}；${sign > 0 ? "向下" : "向上"}</small>`;
      $('sel-magnetic').innerHTML = `磁場力 ${math(`${(1.602176634 * Math.abs(charge) * velocity * B).toFixed(2)}\\times10^{-16}\\,\\mathrm{N}`)}<small>${math('F_B=qvB')}；${sign > 0 ? "向上" : "向下"}</small>`;
      const statusText = path.result === 'passed' ? '穿過狹縫' : path.result === 'plate' ? '撞上極板' : '被出口狹縫擋住';
      const up = sign > 0 ? '上' : '下', down = sign > 0 ? '下' : '上';
      const direction = velocity > target ? `磁力較大，向${up}偏` : velocity < target ? `電力較大，向${down}偏` : '兩力互相抵銷';
      $('sel-status').classList.toggle('warning', path.result !== 'passed');
      $('sel-status').innerHTML = `${statusText}<small>${direction}</small>`;

      const { ctx, w, h } = resizeCanvas($('selector-canvas'));
      instrumentBackdrop(ctx, w, h, '速度選擇器 · 俯視', `${ionName}；場區長 20 mm；板距 3 mm；橫縱尺度分別放大`);
      const compact = w < 670;
      const left = compact ? 36 : w * .17;
      const right = compact ? w - 42 : w * .80;
      const center = compact ? h * .49 : h * .51;
      const half = Math.min(h * .26, compact ? 132 : 155);
      const xMap = x => left + x / .02 * (right - left);
      const yMap = y => center + y / .0015 * half;

      ctx.save();
      ctx.shadowColor = 'rgba(27, 65, 80, .18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#d8e8ea';
      ctx.fillRect(left, center - half - 12, right - left, 2 * half + 24);
      ctx.restore();
      ctx.fillStyle = '#e8f3f4'; ctx.fillRect(left, center - half, right - left, 2 * half);
      ctx.strokeStyle = '#c9dadd'; ctx.lineWidth = 1;
      for (let i = 0; i <= 8; i += 1) {
        const xx = left + (right - left) * i / 8;
        ctx.beginPath(); ctx.moveTo(xx, center - half); ctx.lineTo(xx, center + half); ctx.stroke();
      }
      if ($('sel-show-comparison').checked) {
        for (let yy = center - half + 25; yy < center + half - 10; yy += 41) {
          for (let xx = left + 24; xx < right - 10; xx += 46) {
            ctx.strokeStyle = 'rgba(54, 105, 158, .27)'; ctx.lineWidth = 1.3;
            ctx.beginPath(); ctx.moveTo(xx - 3, yy - 3); ctx.lineTo(xx + 3, yy + 3);
            ctx.moveTo(xx + 3, yy - 3); ctx.lineTo(xx - 3, yy + 3); ctx.stroke();
          }
        }
      }

      const reference = Math.max(.8, Math.min(9, target));
      const comparison = $('sel-show-comparison').checked
        ? [reference - 1.4, reference - .7, reference + .7, reference + 1.4].filter(v => v >= 1 && v <= 10 && Math.abs(v - velocity) > .12)
        : [];
      const simTime = (time * 2e-6) % (Math.max(.02 / Math.max(velocity * 1000, 1000), 3e-6) * 2.5);
      const drawPath = (testVelocity, selected) => {
        const track = selected ? path : selectorPath(E, B, testVelocity, charge, massU);
        const color = selected ? '#087a70' : testVelocity > target ? '#be123c' : '#d27747';
        ctx.save();
        ctx.beginPath(); ctx.rect(left, center - half, right - left, 2 * half); ctx.clip();
        ctx.strokeStyle = color;
        ctx.globalAlpha = selected ? .9 : .40;
        ctx.lineWidth = selected ? 3.2 : 1.7;
        ctx.beginPath();
        track.points.forEach((p, index) => {
          if (index === 0) ctx.moveTo(xMap(p.x), yMap(p.y));
          else ctx.lineTo(xMap(p.x), yMap(p.y));
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
        const index = Math.min(track.points.length - 1, Math.floor(simTime / 8e-9));
        if (simTime <= track.duration && index > 0) {
          const p = track.points[index];
          instrumentParticle(ctx, xMap(p.x), yMap(p.y), color, selected ? 7 : 4);
          if (selected && $('sel-show-force').checked) {
            const xx = xMap(p.x), yy = yMap(p.y);
            const delta = velocity * B - E;
            if (Math.abs(delta) < .05) {
              drawArrow(ctx, xx - 14, yy - 3 * sign, xx - 14, yy - 35 * sign, '#be123c');
              drawArrow(ctx, xx + 14, yy + 3 * sign, xx + 14, yy + 35 * sign, '#d27747');
            } else {
              drawArrow(ctx, xx + 13, yy, xx + 13, yy + (delta > 0 ? -36 : 36) * sign, delta > 0 ? '#be123c' : '#d27747');
            }
          }
        }
        ctx.restore();
      };
      comparison.forEach(v => drawPath(v, false));
      drawPath(velocity, true);

      const metal = ctx.createLinearGradient(0, center - half - 11, 0, center - half + 2);
      metal.addColorStop(0, '#839ba4'); metal.addColorStop(.55, '#d7e4e6'); metal.addColorStop(1, '#4f6c76');
      ctx.fillStyle = metal;
      ctx.fillRect(left - 3, center - half - 11, right - left + 6, 11);
      ctx.fillRect(left - 3, center + half, right - left + 6, 11);
      ctx.fillStyle = '#bd5337'; ctx.font = '700 19px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.textAlign = 'center';
      ctx.fillText('+', left + 20, center - half - 19);
      ctx.fillStyle = '#2b698e'; ctx.fillText('−', left + 20, center + half + 29);
      ctx.fillStyle = '#2c5561';
      ctx.fillRect(right, center - half, compact ? 9 : 13, half - 12);
      ctx.fillRect(right, center + 12, compact ? 9 : 13, half - 12);
      ctx.fillStyle = '#53727b'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('出口狹縫', right - (compact ? 25 : 0), center + half + 39);
      ctx.fillStyle = '#326778'; ctx.fillRect(left - 10, center - 16, 10, 32);
      instrumentParticle(ctx, left - 10, center, '#087a70', 4);
      ctx.fillStyle = '#345460'; ctx.textAlign = 'left'; ctx.font = '700 13px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('E ↓', left + 12, center - half + 26);
      ctx.fillText('B × 進入畫面', left + 12, center - half + 47);
      const labelY = Math.min(h - 49, center + half + 55);
      ctx.fillStyle = '#6f858d'; ctx.font = '12px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('同一裝置 · 不同入射速率', 20, labelY);
      if (!compact) {
        ctx.fillStyle = '#d27747'; ctx.fillText('慢：電場力佔優勢', 20, labelY + 23);
        ctx.fillStyle = '#be123c'; ctx.fillText('快：磁場力佔優勢', 20, labelY + 44);
      }
      ctx.fillStyle = '#728c93'; ctx.fillRect(20, h - 17, w - 40, 4);
      ctx.fillStyle = '#0f766e'; ctx.fillRect(20, h - 17, (w - 40) * Math.min(1, simTime / Math.max(path.duration, 1e-6)), 4);
    }

    function drawMirageDetail(interfaceData) {
      const { ctx, w, h } = resizeCanvas($('mirage-detail-canvas'));
      clearCanvas(ctx, w, h);
      if (!interfaceData) return;
      const compact = w < 620;
      const thetaI = interfaceData.thetaI;
      const thetaT = interfaceData.thetaT;
      const cx = w * (compact ? .38 : .29);
      const cy = h * (compact ? .37 : .52);
      const diagramBottom = compact ? h * .65 : h - 15;
      const runIn = Math.min(w * (compact ? .26 : .20), (cy - 26) * Math.tan(thetaI));
      const runOut = Math.min(w * (compact ? .40 : .29),
        ((interfaceData.total ? cy : diagramBottom - cy) - 28) * Math.tan(thetaI));
      const inX = cx - runIn, inY = cy - runIn / Math.tan(thetaI);
      const endX = cx + runOut;
      const straightY = cy + runOut / Math.tan(thetaI);
      const shownTheta = thetaT === null ? null
        : Math.min(Math.PI / 2 - .015, thetaI + 8 * (thetaT - thetaI));
      const endY = interfaceData.total ? cy - runOut / Math.tan(thetaI)
        : cy + runOut / Math.tan(shownTheta);
      ctx.fillStyle = '#ecf5f7'; ctx.fillRect(0, 0, w, cy);
      ctx.fillStyle = '#f5e9dc'; ctx.fillRect(0, cy, w, h - cy);
      if (compact) {
        ctx.fillStyle = 'rgba(255,255,255,.82)';
        ctx.fillRect(0, diagramBottom, w, h - diagramBottom);
      }
      ctx.strokeStyle = '#637d86'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.stroke();
      ctx.save(); ctx.strokeStyle = '#849ba3'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(cx, 18); ctx.lineTo(cx, diagramBottom - 10); ctx.stroke();
      ctx.restore();
      if (!interfaceData.total) {
        ctx.fillStyle = 'rgba(12,116,111,.10)';
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(endX, straightY);
        ctx.lineTo(endX, endY); ctx.closePath(); ctx.fill();
      }
      ctx.save(); ctx.strokeStyle = '#657780'; ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(endX, straightY); ctx.stroke(); ctx.restore();
      drawArrow(ctx, inX, inY, cx, cy, '#087a85');
      drawArrow(ctx, cx, cy, endX, endY, interfaceData.total ? '#cc5c4b' : '#087a85');
      ctx.fillStyle = '#294b59';
      ctx.font = '700 ' + (compact ? 11 : 13) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('原方向', Math.min(w - 52, endX + 5), Math.min(diagramBottom - 8, straightY + 4));
      ctx.fillStyle = interfaceData.total ? '#a4493b' : '#086f73';
      ctx.fillText(interfaceData.total ? '反射' : '折射', Math.min(w - 42, endX + 5), endY - 7);
      const deg = value => (value * 180 / Math.PI).toFixed(1);
      const shift = thetaT === null ? '' : Math.abs(thetaT - thetaI) < 1e-8 ? '折射率相同：沒有偏折'
        : '角差 ' + deg(thetaT - thetaI) + '°（圖上 ×'
          + ((shownTheta - thetaI) / (thetaT - thetaI)).toFixed(1) + '）';
      const lines = [
        '上層 n₁ ' + interfaceData.n1.toFixed(3) + ' → 下層 n₂ ' + interfaceData.n2.toFixed(3),
        '入射角 ' + deg(thetaI) + '°  ·  臨界角 ' + deg(interfaceData.critical) + '°',
        interfaceData.total ? '全反射：沒有進入下層的折射線' : '實際折射角 ' + deg(thetaT) + '°',
        interfaceData.total ? '紅線向上；虛線是假設未折射' : shift
      ];
      ctx.fillStyle = '#254855';
      ctx.font = '700 ' + (compact ? 11 : 14) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      if (compact) {
        lines.forEach((line, i) => ctx.fillText(line, 12, diagramBottom + 25 + i * 25));
      } else {
        lines.forEach((line, i) => ctx.fillText(line, w * .70, 53 + i * 43));
      }
      ctx.fillStyle = '#4f6b78';
      ctx.font = '700 ' + (compact ? 11 : 13) + 'px "Times New Roman", "Tinos", "DFKai-SB", serif';
      ctx.fillText('第 ' + interfaceData.index + ' 道界面', 12, 24);
      if (!compact) ctx.fillText('虛線是未偏折參考；青／紅線是目前光路', 12, h - 20);
    }

    function drawSeaMirage(ctx, w, h, heat) {
      const compact = w < 620;
      const seaY = h * .78;
      const shipX = w * .14;
      const eye = { x: w * .87, y: seaY - h * .20 };
      const inversionY = seaY - h * number('mirage-sea-height') / 100;
      const transition = h * .035;
      const delta = .065 * heat;
      const sigmoid = y => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, (y - inversionY) / transition))));
      const indexAt = y => 1 + delta * sigmoid(y);
      const gradientAt = y => delta * sigmoid(y) * (1 - sigmoid(y)) / transition;
      const hullY = seaY - h * .075;
      const topY = seaY - h * .23;
      const sourceHeights = [hullY, seaY - h * .15, topY];
      const horizontalScale = (w / h) / 2.5;
      const trace = angle => {
        let x = eye.x, y = eye.y, vx = -Math.cos(angle), vy = Math.sin(angle);
        const points = [{ x, y }];
        for (let i = 0; i < h * 3.2 && x > shipX && y > 8 && y < seaY - 3; i += 1) {
          const curvature = gradientAt(y) / indexAt(y);
          vx -= curvature * vx * vy;
          vy += curvature * (1 - vy * vy);
          const norm = Math.hypot(vx, vy); vx /= norm; vy /= norm;
          const nextX = x + vx * horizontalScale;
          const nextY = y + vy;
          if (nextX <= shipX) {
            const fraction = (x - shipX) / (x - nextX);
            y += (nextY - y) * fraction;
            x = shipX;
          } else { x = nextX; y = nextY; }
          points.push({ x, y });
        }
        return { y: x <= shipX ? y : NaN, points };
      };
      const solve = targetY => {
        const angles = [];
        let previousA = -.55, previous = trace(previousA).y - targetY;
        for (let a = -.545; a <= .55; a += .005) {
          const current = trace(a).y - targetY;
          if (Number.isFinite(previous) && Number.isFinite(current) && previous * current < 0) {
            let lo = previousA, hi = a;
            for (let j = 0; j < 11; j += 1) {
              const mid = (lo + hi) / 2;
              if ((trace(mid).y - targetY) * (trace(lo).y - targetY) <= 0) hi = mid;
              else lo = mid;
            }
            const angle = (lo + hi) / 2;
            angles.push({ angle, ...trace(angle) });
          }
          previousA = a; previous = current;
        }
        return angles;
      };
      const cacheKey = [w, h, heat, number('mirage-sea-height')].join(':');
      if (mirageSeaCache.key !== cacheKey) {
        mirageSeaCache = { key: cacheKey, rays: sourceHeights.map(solve) };
      }
      const rays = mirageSeaCache.rays;
      const sky = ctx.createLinearGradient(0, 0, 0, seaY);
      sky.addColorStop(0, '#83b8d3'); sky.addColorStop(.65, '#d7eaf0'); sky.addColorStop(1, '#f2f5e9');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, seaY);
      const water = ctx.createLinearGradient(0, seaY, 0, h);
      water.addColorStop(0, '#4c879d'); water.addColorStop(1, '#183f59');
      ctx.fillStyle = water; ctx.fillRect(0, seaY, w, h - seaY);
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      for (let i = 0; i < 15; i += 1) {
        const x = (i * 149) % w, y = seaY + 13 + (i * 31) % Math.max(15, h - seaY - 16);
        ctx.fillRect(x, y, Math.min(w - x, 18 + i % 4 * 17), 1);
      }
      const band = ctx.createLinearGradient(0, inversionY - transition * 2, 0, inversionY + transition * 2);
      band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(.5, 'rgba(245,248,219,.30)'); band.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = band; ctx.fillRect(0, inversionY - transition * 2, w, transition * 4);
      ctx.strokeStyle = 'rgba(27,89,111,.30)'; ctx.setLineDash([5, 6]);
      ctx.beginPath(); ctx.moveTo(0, inversionY); ctx.lineTo(w, inversionY); ctx.stroke(); ctx.setLineDash([]);
      const drawPath = (points, color, width = 2, dashed = false) => {
        if (points.length < 2) return;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
        if (dashed) ctx.setLineDash([6, 6]);
        ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore();
      };
      const drawShip = (x, hull, tip, alpha = 1) => {
        ctx.save(); ctx.globalAlpha = alpha;
        const direction = Math.sign(hull - tip) || 1;
        ctx.fillStyle = '#27445a'; ctx.beginPath(); ctx.moveTo(x - 27, hull - 8 * direction); ctx.lineTo(x + 28, hull - 8 * direction);
        ctx.lineTo(x + 18, hull + 5 * direction); ctx.lineTo(x - 18, hull + 5 * direction); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#344a50'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x, hull - 8 * direction); ctx.lineTo(x, tip); ctx.stroke();
        ctx.fillStyle = '#d8e9df'; ctx.beginPath(); ctx.moveTo(x + 2, tip + 5 * direction); ctx.lineTo(x + 2, hull - 17 * direction);
        ctx.lineTo(x + 18, hull - 17 * direction); ctx.closePath(); ctx.fill(); ctx.restore();
      };
      drawShip(shipX, hullY, topY);
      const colors = ['#087f92', '#b97942', '#b74e55'];
      rays.forEach((paths, sourceIndex) => paths.forEach((ray, branch) => {
        const color = colors[sourceIndex];
        drawPath(ray.points, color, branch === 0 ? 2.7 : 2.1);
        const progress = positiveModulo(time * .13 + sourceIndex * .29 + branch * .15, 1);
        const point = ray.points[Math.floor(progress * (ray.points.length - 1))];
        instrumentParticle(ctx, point.x, point.y, color, compact ? 3.5 : 4.5);
      }));
      const direct = rays.map(paths => paths.at(-1));
      const anyExtra = rays.some(paths => paths.length > 1);
      const view = { x: w * (compact ? .54 : .73), y: h * .085, w: w * (compact ? .42 : .22), h: h * (compact ? .26 : .31) };
      const viewY = ray => view.y + view.h * (.52 + Math.tan(ray.angle) * .32);
      ctx.fillStyle = 'rgba(246,251,252,.95)'; ctx.strokeStyle = '#86aebe'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(view.x, view.y, view.w, view.h, 6); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.beginPath(); ctx.rect(view.x + 2, view.y + 30, view.w - 4, view.h - 32); ctx.clip();
      ctx.strokeStyle = '#9dbbc5'; ctx.lineWidth = 1;
      const horizon = view.y + view.h * .67;
      ctx.beginPath(); ctx.moveTo(view.x + 10, horizon); ctx.lineTo(view.x + view.w - 10, horizon); ctx.stroke();
      const directX = view.x + view.w * (rays.every(paths => paths.length > 1) ? .32 : .50);
      const extraX = view.x + view.w * .70;
      if (direct.every(Boolean)) drawShip(directX, viewY(direct[0]), viewY(direct[2]), .95);
      const secondary = rays.map(paths => paths.length > 1 ? paths[1] : null);
      if (secondary.every(Boolean)) drawShip(extraX, viewY(secondary[0]), viewY(secondary[2]), .72);
      else if (anyExtra) rays.forEach((paths, source) => paths.slice(0, -1).forEach(ray => {
        ctx.fillStyle = colors[source]; ctx.beginPath(); ctx.arc(extraX, viewY(ray), 4, 0, Math.PI * 2); ctx.fill();
      }));
      ctx.restore();
      ctx.fillStyle = '#315463'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.fillText('眼中視野', view.x + 10, view.y + 19);
      const apparentY = ray => eye.y + (eye.x - shipX) * Math.tan(ray.angle);
      [direct[0], direct[2]].filter(Boolean).forEach(ray => {
        const x = eye.x - w * .38;
        drawPath([{ x: eye.x, y: eye.y }, { x, y: eye.y + (apparentY(ray) - eye.y) * (eye.x - x) / (eye.x - shipX) }], 'rgba(92,68,126,.68)', 1.5, true);
      });
      ctx.fillStyle = '#f9fdff'; ctx.strokeStyle = '#173d58'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(eye.x, eye.y, 13, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#173d58'; ctx.beginPath(); ctx.arc(eye.x, eye.y, 4.5, 0, Math.PI * 2); ctx.fill();
      drawSceneLabel(ctx, compact ? 8 : 16, 15, '暖上層 n 較小　冷海面 n 較大');
      if (!compact) {
        drawSceneLabel(ctx, shipX + 34, hullY - 12, '真實船隻');
        drawSceneLabel(ctx, eye.x - 10, eye.y + 21, '觀察者');
        drawSceneLabel(ctx, Math.max(12, shipX + 18), inversionY - 49, '逆溫層：光線往冷海面方向彎');
      }
      $('mirage-index').innerHTML = `n(海面附近) ${indexAt(seaY - 5).toFixed(3)}<small>n(暖上層) ${indexAt(inversionY - transition * 3).toFixed(3)}</small>`;
      $('mirage-turn').innerHTML = `${rays[2].length} 條船頂→眼睛光路<small>實線為折射光路；紫虛線是視線回推</small>`;
      const inverted = secondary[0] && secondary[2] && viewY(secondary[2]) > viewY(secondary[0]);
      $('mirage-status').innerHTML = heat === 0
        ? '沒有海市蜃樓<small>折射率無高度差，光線沿直線傳播</small>'
        : inverted
        ? '出現上方倒像<small>不同高度的視角次序翻轉，並非海面反射</small>'
        : anyExtra ? '局部多重影像<small>有些船身位置有多條光路；未必整艘船倒立</small>'
          : direct.every(Boolean) ? '船影抬升／變形<small>目前未產生可辨識的上方倒像</small>'
            : '無可見船影<small>光線未能從船頂進入觀察者眼睛</small>';
    }

    function drawMirage() {
      const { ctx, w, h } = resizeCanvas($('mirage-canvas'));
      clearCanvas(ctx, w, h);
      const heat = number('mirage-heat');
      const layer = h * number('mirage-depth') / 100;
      const ground = h * .74;
      const contrast = .075 * heat;
      const nAt = y => 1 + contrast * (1 - Math.exp(-Math.max(0, ground - y) / layer));
      const dnDy = y => -contrast / layer * Math.exp(-Math.max(0, ground - y) / layer);
      const compact = w < 620;
      const showLayers = $('mirage-show-layers').checked;
      const showBundles = $('mirage-show-bundles').checked;
      const showDirect = $('mirage-show-direct').checked;
      setText('mirage-heat-out', `${heat.toFixed(2)}x`);
      setText('mirage-depth-out', `${number('mirage-depth')}%`);
      setText('mirage-angle-out', `${number('mirage-angle')}°`);
      setText('mirage-count-out', String(number('mirage-count')));
      setText('mirage-speed-out', `${number('mirage-speed').toFixed(2)}x`);
      if (activeMirageScene === 'sea') {
        setText('mirage-sea-height-out', `${number('mirage-sea-height')}%`);
        drawSeaMirage(ctx, w, h, heat);
        return;
      }
      const sky = ctx.createLinearGradient(0, 0, 0, ground);
      sky.addColorStop(0, '#a3cfdf'); sky.addColorStop(.66, '#e6f2ee'); sky.addColorStop(1, '#f2d1af');
      ctx.fillStyle = sky; ctx.fillRect(0, 0, w, ground);
      ctx.fillStyle = '#657478'; ctx.fillRect(0, ground, w, h - ground);
      ctx.fillStyle = '#89999b'; ctx.fillRect(0, ground, w, 4);
      const drawLine = (points, color, width = 2, dashed = false) => {
        if (points.length < 2) return;
        ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round';
        if (dashed) ctx.setLineDash([7, 6]);
        ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke(); ctx.restore();
      };
      const particle = (points, offset = 0) => {
        if (points.length < 2) return;
        const lengths = [0];
        for (let i = 1; i < points.length; i += 1) lengths.push(lengths[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y));
        const distance = positiveModulo(time * .15 + offset, 1) * lengths.at(-1);
        const i = Math.max(1, lengths.findIndex(value => value >= distance));
        const fraction = (distance - lengths[i - 1]) / Math.max(.001, lengths[i] - lengths[i - 1]);
        instrumentParticle(ctx, points[i - 1].x + (points[i].x - points[i - 1].x) * fraction, points[i - 1].y + (points[i].y - points[i - 1].y) * fraction, '#fff6da', compact ? 4 : 5);
      };
      const count = number('mirage-count');
      if (activeMirageScene === 'layers') {
        const top = ground - h * .62;
        const dy = (ground - top) / count;
        const indexAt = i => 1 + .22 * heat * (1 - (i + .5) / count);
        const p = indexAt(0) * Math.cos(number('mirage-angle') * Math.PI / 180);
        const points = [{ xWorld: 0, y: top + dy * .5 }];
        const interfaces = [];
        let xWorld = 0, y = points[0].y, direction = 1, index = 0, turn = null;
        for (let step = 0; step < count * 2 + 2; step += 1) {
          const n1 = indexAt(index);
          const alpha = Math.acos(Math.min(1, p / n1));
          const boundary = top + (index + (direction > 0 ? 1 : 0)) * dy;
          xWorld += Math.abs(boundary - y) / Math.max(.025, Math.tan(alpha));
          y = boundary;
          points.push({ xWorld, y });
          const nextIndex = index + direction;
          if (direction > 0) {
            const n2 = nextIndex < count ? indexAt(nextIndex) : 1;
            const thetaI = Math.asin(Math.min(1, p / n1));
            const total = p > n2 + 1e-9;
            const data = { index: index + 1, xWorld, y, n1, n2, thetaI, thetaT: total ? null : Math.asin(Math.min(1, p / n2)), critical: Math.asin(Math.min(1, n2 / n1)), total };
            interfaces.push(data);
            if (total) {
              turn = data;
              direction = -1;
              continue;
            }
          }
          if (nextIndex < 0 || nextIndex >= count) break;
          index = nextIndex;
        }
        const worldSpan = Math.max(1, xWorld);
        const mapX = value => w * (.08 + .82 * value / worldSpan);
        const screenPoints = points.map(point => ({ x: mapX(point.xWorld), y: point.y }));
        mirageLayerTargets = interfaces.map(data => ({ ...data, x: mapX(data.xWorld) }));
        mirageCriticalLayer = turn ? turn.index : 0;
        $('mirage-jump-critical').disabled = !turn;
        $('mirage-interface').max = String(interfaces.length);
        const selectedIndex = Math.max(1, Math.min(number('mirage-interface'), interfaces.length));
        $('mirage-interface').value = String(selectedIndex);
        setText('mirage-interface-out', `第 ${selectedIndex} 層`);
        const selected = mirageLayerTargets[selectedIndex - 1];
        if (showLayers) {
          for (let i = 0; i < count; i += 1) {
            const bandY = top + i * dy;
            ctx.fillStyle = i % 2 ? 'rgba(217,132,76,.045)' : 'rgba(69,143,172,.045)';
            ctx.fillRect(0, bandY, w, dy);
            drawLine([{ x: 0, y: bandY }, { x: w, y: bandY }], 'rgba(80,107,117,.28)', 1);
            if (!compact && dy > 13) {
              ctx.font = '11px "Times New Roman", "Tinos", "DFKai-SB", serif'; ctx.fillStyle = '#54707d';
              ctx.fillText(`${i + 1}  n=${indexAt(i).toFixed(3)}`, 8, bandY + dy * .7);
            }
          }
        }
        drawLine(screenPoints, '#087a85', 3.5);
        particle(screenPoints);
        mirageLayerTargets.forEach(data => {
          ctx.fillStyle = data.total ? '#c64f45' : data.index === selectedIndex ? '#d76b32' : '#d9a077';
          ctx.beginPath(); ctx.arc(data.x, data.y, data.index === selectedIndex || data.total ? 6 : 3.4, 0, 2 * Math.PI); ctx.fill();
        });
        if (selected) {
          drawLine([{ x: selected.x, y: selected.y - 38 }, { x: selected.x, y: selected.y + 38 }], '#556e79', 1.3, true);
          $('mirage-index').innerHTML = `第 ${selected.index} 層：${selected.n1.toFixed(3)} → ${selected.n2.toFixed(3)}<small>${math('n_1\\sin\\theta_1')} = ${p.toFixed(3)}，每一道界面重新計算</small>`;
          $('mirage-turn').innerHTML = selected.total
            ? `全反射：θ₁ ${(selected.thetaI * 180 / Math.PI).toFixed(1)}°<small>臨界角 θc = ${(selected.critical * 180 / Math.PI).toFixed(1)}°；θ₁ &gt; θc</small>`
            : `折射：${(selected.thetaI * 180 / Math.PI).toFixed(1)}° → ${(selected.thetaT * 180 / Math.PI).toFixed(1)}°<small>角度均相對鉛直法線</small>`;
          drawMirageDetail(selected);
        }
        $('mirage-status').innerHTML = turn
          ? `第 ${turn.index} 層達臨界<small>前 ${turn.index - 1} 道界面逐次折射，之後向上傳播</small>`
          : '沒有全反射<small>此入射角與折射率下，光線繼續往下</small>';
        drawSceneLabel(ctx, compact ? 8 : 16, 16, '上冷下熱：n 逐層變小');
        if (!compact) drawSceneLabel(ctx, 16, ground + 19, '每個橘點是折射界面；水平距離與折射率差為示意放大');
      } else {
        const eye = { x: w * .88, y: ground - h * .13 };
        const treeX = w * .13;
        const baseY = ground - h * .17;
        const tipY = ground - h * .29;
        const horizontalScale = (w / h) / 2;
        const pupil = compact ? 4 : 6;
        const trace = (angle, eyeY) => {
          let x = eye.x, y = eyeY, vx = -Math.cos(angle), vy = Math.sin(angle);
          const points = [{ x, y }];
          for (let i = 0; i < 4000 && x > treeX && y > 4 && y < ground - 2; i += 1) {
            const curvature = dnDy(y) / nAt(y);
            vx += -curvature * vx * vy;
            vy += curvature * (1 - vy * vy);
            const norm = Math.hypot(vx, vy); vx /= norm; vy /= norm;
            const nextX = x + vx * horizontalScale;
            const nextY = y + vy;
            if (nextX <= treeX) {
              const fraction = (x - treeX) / (x - nextX);
              y += (nextY - y) * fraction;
              x = treeX;
            } else { x = nextX; y = nextY; }
            points.push({ x, y });
          }
          return { points, y: x <= treeX ? y : NaN };
        };
        const roots = (target, eyeY) => {
          const found = [];
          let priorAngle = -.36, prior = trace(priorAngle, eyeY).y - target;
          for (let a = -.354; a <= .55; a += .006) {
            const current = trace(a, eyeY).y - target;
            if (Number.isFinite(prior) && Number.isFinite(current) && prior * current < 0) {
              let lo = priorAngle, hi = a;
              for (let j = 0; j < 12; j += 1) {
                const mid = (lo + hi) / 2;
                if ((trace(mid, eyeY).y - target) * (trace(lo, eyeY).y - target) <= 0) hi = mid;
                else lo = mid;
              }
              found.push((lo + hi) / 2);
            }
            prior = current; priorAngle = a;
          }
          return found;
        };
        const bentRay = (target, eyeY) => {
          const angle = roots(target, eyeY).filter(value => value > .035).at(-1);
          return angle === undefined ? null : { angle, points: trace(angle, eyeY).points };
        };
        const yAt = (points, x) => {
          let lo = 0, hi = points.length - 1;
          if (x > points[0].x || x < points[hi].x) return NaN;
          while (hi - lo > 1) {
            const mid = Math.floor((lo + hi) / 2);
            if (points[mid].x > x) lo = mid; else hi = mid;
          }
          const a = points[lo], b = points[hi];
          return a.y + (b.y - a.y) * (a.x - x) / (a.x - b.x);
        };
        const focusOf = (upper, lower) => {
          if (!upper || !lower) return null;
          let previousX = eye.x - 2;
          let previous = yAt(upper.points, previousX) - yAt(lower.points, previousX);
          for (let x = previousX - 2; x > treeX + 8; x -= 2) {
            const difference = yAt(upper.points, x) - yAt(lower.points, x);
            if (Number.isFinite(previous) && Number.isFinite(difference) && previous * difference <= 0) {
              const crossingX = x + 2 * difference / (difference - previous);
              return { x: crossingX, y: yAt(upper.points, crossingX) };
            }
            previous = difference;
            previousX = x;
          }
          return null;
        };
        const cacheKey = [w, h, heat, layer].join(':');
        if (mirageTreeCache.key !== cacheKey) {
          const samples = [0, .25, .5, .75, 1].map(fraction => {
            const sourceY = baseY + (tipY - baseY) * fraction;
            const upper = bentRay(sourceY, eye.y - pupil);
            const lower = bentRay(sourceY, eye.y + pupil);
            const center = bentRay(sourceY, eye.y);
            return { fraction, sourceY, upper, lower, center, focus: focusOf(upper, lower) };
          });
          const direct = [baseY, tipY].map(sourceY => {
            const angle = roots(sourceY, eye.y).filter(value => value < .02).at(-1);
            return angle === undefined ? null : trace(angle, eye.y).points;
          });
          mirageTreeCache = { key: cacheKey, samples, direct };
        }
        const samples = mirageTreeCache.samples;
        const base = samples[0], tip = samples.at(-1);
        const image = samples.every(sample => sample.focus && sample.center)
          && tip.center.angle > base.center.angle;
        const drawTree = (pointAt, width, opacity = 1) => {
          ctx.save(); ctx.globalAlpha = opacity;
          ctx.strokeStyle = '#624c41'; ctx.lineWidth = Math.max(3, width * .32); ctx.lineCap = 'round';
          ctx.beginPath();
          for (let i = 0; i <= 5; i += 1) {
            const point = pointAt(i / 10);
            if (!i) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y);
          }
          ctx.stroke();
          ctx.fillStyle = '#2b7956';
          [.58, .73, .88].forEach((fraction, i) => {
            const point = pointAt(fraction);
            ctx.beginPath(); ctx.ellipse(point.x, point.y, width * (1 - i * .12), width * .85, 0, 0, 2 * Math.PI); ctx.fill();
          });
          ctx.restore();
        };
        ctx.fillStyle = '#95a8a5'; ctx.beginPath(); ctx.ellipse(treeX, baseY + 8, compact ? 40 : 64, 12, 0, Math.PI, 2 * Math.PI); ctx.fill();
        drawTree(fraction => ({ x: treeX, y: baseY + (tipY - baseY) * fraction }), compact ? 11 : 15);
        drawSceneLabel(ctx, treeX + 12, tipY - 25, '實際的樹');
        [base, tip].forEach((sample, index) => {
          const color = index ? '#d45c42' : '#07829a';
          if (showBundles) [sample.upper, sample.lower].forEach(ray => { if (ray) drawLine(ray.points, color, 1.3); });
          if (sample.center) {
            drawLine(sample.center.points, color, 3.5);
            particle([...sample.center.points].reverse(), index * .35);
          }
          instrumentParticle(ctx, treeX, sample.sourceY, color, 5);
        });
        if (showDirect) mirageTreeCache.direct.forEach(path => { if (path) drawLine(path, '#5376af', 2); });
        if (image) {
          drawLine(samples.map(sample => sample.focus), 'rgba(104,70,116,.65)', 2);
          ctx.fillStyle = '#795484';
          samples.slice(1, -1).forEach(sample => {
            ctx.beginPath(); ctx.arc(sample.focus.x, sample.focus.y, 3, 0, 2 * Math.PI); ctx.fill();
          });
          [base, tip].forEach((sample, index) => instrumentParticle(ctx, sample.focus.x, sample.focus.y, index ? '#d45c42' : '#07829a', 4));
          const view = { x: w * (compact ? .58 : .73), y: compact ? 53 : 54,
            w: w * (compact ? .38 : .23), h: compact ? 140 : 180 };
          ctx.fillStyle = 'rgba(246,251,250,.94)'; ctx.strokeStyle = '#87aeb4'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.roundRect(view.x, view.y, view.w, view.h, 6); ctx.fill(); ctx.stroke();
          const viewX = view.x + view.w * .50;
          const horizonY = view.y + view.h * .48;
          ctx.strokeStyle = '#a3b9ba'; ctx.beginPath();
          ctx.moveTo(view.x + 8, horizonY); ctx.lineTo(view.x + view.w - 8, horizonY); ctx.stroke();
          const angularHeight = clampValue((tip.center.angle - base.center.angle) * view.h * 2.7, 33, view.h * .48);
          drawTree(fraction => ({ x: viewX, y: horizonY + 3 + angularHeight * fraction }), compact ? 8 : 12);
          if (showDirect && mirageTreeCache.direct.every(Boolean)) {
            drawTree(fraction => ({ x: viewX, y: horizonY - 3 - angularHeight * fraction }), compact ? 8 : 12, .65);
          }
          ctx.fillStyle = '#315463'; ctx.font = `700 ${compact ? 10 : 12}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
          ctx.fillText('眼中視野', view.x + 10, view.y + 18);
          $('mirage-status').innerHTML = '看到地面下方的倒影<small>沿進眼方向回推在地面下（課本稱倒立虛像）；光束其實先在眼前會聚</small>';
        } else {
          $('mirage-status').innerHTML = '目前沒有完整倒像<small>可調整熱層強度或厚度</small>';
        }
        $('mirage-index').innerHTML = `n(高處) ${nAt(tipY).toFixed(3)}<small>n(近地) ${nAt(ground - 4).toFixed(3)}；近地較小</small>`;
        $('mirage-turn').innerHTML = image
          ? '實像焦線不是一個平面<small>各物點聚焦位置不同；交會後發散的光仍會進眼</small>'
          : '沒有可辨識的完整倒像<small>可調整近地熱層強度與厚度</small>';
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(eye.x, eye.y, 14, 8, 0, 0, 2 * Math.PI); ctx.fill();
        ctx.strokeStyle = '#193c54'; ctx.lineWidth = 2; ctx.stroke();
        ctx.fillStyle = '#193c54'; ctx.beginPath(); ctx.arc(eye.x, eye.y, 5, 0, 2 * Math.PI); ctx.fill();
        drawSceneLabel(ctx, eye.x - 6, eye.y - 36, '眼睛', 'right');
        if (!compact) {
          ctx.strokeStyle = '#59899a'; ctx.lineWidth = 1.7;
          ctx.beginPath(); ctx.ellipse(eye.x + 35, eye.y, 27, 19, 0, -.9, .9); ctx.stroke();
          ctx.strokeStyle = '#bb7154';
          ctx.beginPath();
          ctx.moveTo(eye.x + 4, eye.y - pupil); ctx.lineTo(eye.x + 54, eye.y);
          ctx.moveTo(eye.x + 4, eye.y + pupil); ctx.lineTo(eye.x + 54, eye.y); ctx.stroke();
          ctx.fillStyle = '#315463'; ctx.font = '700 11px "Times New Roman", "Tinos", "DFKai-SB", serif';
          ctx.fillText('視網膜', eye.x + 36, eye.y + 37);
        }
        ctx.fillStyle = '#264b57'; ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
        ctx.fillText(compact ? '青：樹底　橘：樹頂' : '青：樹底　橘：樹頂　同色細線會聚後仍進眼', 16, 24);
        if (image) {
          ctx.fillStyle = '#e8f3f0';
          ctx.fillText(compact ? '同一物點光束聚焦' : '樹上各點的實際焦點連成斜焦線', 16, ground + 28);
          ctx.fillText(compact ? '發散後仍進眼' : '交會後光線繼續傳播；眼睛仍可重新聚焦', 16, ground + 48);
        }
      }
    }

    function rainbowAngle(index) {
      const i = Math.asin(Math.sqrt((4 - index * index) / 3));
      const r = Math.asin(Math.sin(i) / index);
      return { incidence: i, refraction: r, bow: Math.PI - (Math.PI + 2 * i - 4 * r) };
    }

    // Secondary bow: two internal reflections. Minimum deviation where cos²i = (n²−1)/8,
    // D = 2(i − r) + 2(π − 2r); the bow sits D − π from the antisolar point (≈ 51°).
    function secondaryRainbowAngle(index) {
      const i = Math.acos(Math.sqrt((index * index - 1) / 8));
      const r = Math.asin(Math.sin(i) / index);
      return 2 * (i - r) + 2 * (Math.PI - 2 * r) - Math.PI;
    }

    // Refractive index of water across the visible range (Cauchy fit, n(589 nm) ≈ 1.333).
    function waterIndex(nm) {
      return 1.3242 + 3046 / (nm * nm);
    }

    function drawRainbow() {
      const { ctx, w, h } = resizeCanvas($('rainbow-canvas'));
      clearCanvas(ctx, w, h);
      const compact = w < 680;
      const sunAngle = number('rainbow-sun');
      const red = rainbowAngle(1.331);
      const violet = rainbowAngle(1.343);
      // Phones stack the two views: the drop on top, the sky below.
      const drop = compact ? { x: w * .5, y: h * .25, r: Math.min(w * .3, h * .17) * number('rainbow-size') / 100 } : { x: w * .30, y: h * .42, r: Math.min(w * .17, h * .28) * number('rainbow-size') / 100 };
      setText('rainbow-sun-out', `${sunAngle}°`);
      setText('rainbow-size-out', `${number('rainbow-size')}%`);
      setText('rainbow-speed-out', `${number('rainbow-speed').toFixed(2)}x`);
      $('rainbow-red').innerHTML = `紅光約 ${(red.bow * 180 / Math.PI).toFixed(1)}°<small>相對反太陽點的主虹半徑</small>`;
      $('rainbow-violet').innerHTML = `紫光約 ${(violet.bow * 180 / Math.PI).toFixed(1)}°<small>紅外紫內；角度非水滴大小決定</small>`;
      $('rainbow-status').innerHTML = sunAngle > 42 ? '太陽過高<small>地面觀察者看不到主虹弧</small>' : `虹頂仰角約 ${(42 - sunAngle).toFixed(0)}°<small>副虹約 ${(51 - sunAngle).toFixed(0)}°；太陽越低，虹越高</small>`;
      ctx.fillStyle = '#d9edf5'; ctx.fillRect(0, 0, w, h);
      drawSceneLabel(ctx, 18, 15, '單一水滴放大：一次內反射');
      ctx.fillStyle = 'rgba(197,234,245,.74)'; ctx.strokeStyle = '#5aafc7'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(drop.x, drop.y, drop.r, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      if ($('rainbow-show-path').checked) {
        [[1.331, '#d74d49', 0], [1.343, '#7256b2', 1]].forEach(([n, color, offset]) => {
          const { incidence: i, refraction: r } = rainbowAngle(n);
          const entry = { x: drop.x - drop.r * Math.cos(i), y: drop.y - drop.r * Math.sin(i) + offset * 2 };
          const direction = { x: Math.cos(i - r), y: Math.sin(i - r) };
          const local = { x: entry.x - drop.x, y: entry.y - drop.y };
          const length1 = -2 * (local.x * direction.x + local.y * direction.y);
          const back = { x: entry.x + length1 * direction.x, y: entry.y + length1 * direction.y };
          const norm = { x: (back.x - drop.x) / drop.r, y: (back.y - drop.y) / drop.r };
          const dot = direction.x * norm.x + direction.y * norm.y;
          const bounce = { x: direction.x - 2 * dot * norm.x, y: direction.y - 2 * dot * norm.y };
          const length2 = -2 * ((back.x - drop.x) * bounce.x + (back.y - drop.y) * bounce.y);
          const exit = { x: back.x + length2 * bounce.x, y: back.y + length2 * bounce.y };
          const outward = { x: (exit.x - drop.x) / drop.r, y: (exit.y - drop.y) / drop.r };
          const tangent = { x: bounce.x - Math.cos(r) * outward.x, y: bounce.y - Math.cos(r) * outward.y };
          const tNorm = Math.hypot(tangent.x, tangent.y) || 1;
          const out = { x: Math.cos(i) * outward.x + Math.sin(i) * tangent.x / tNorm, y: Math.cos(i) * outward.y + Math.sin(i) * tangent.y / tNorm };
          const points = [{ x: Math.max(6, entry.x - drop.r * .58), y: entry.y }, entry, back, exit, { x: exit.x + out.x * drop.r * .72, y: exit.y + out.y * drop.r * .72 }];
          ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); points.forEach((p, j) => j ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
          const stage = positiveModulo(time * .28 + offset * .35, 1) * 4;
          const k = Math.min(3, Math.floor(stage)); const t = stage - k;
          instrumentParticle(ctx, points[k].x + (points[k + 1].x - points[k].x) * t, points[k].y + (points[k + 1].y - points[k].y) * t, color, 5);
        });
        if (compact) drawSceneLabel(ctx, w - 14, drop.y + drop.r + 12, '入射折射 → 內反射 → 出射折射', 'right');
        else drawSceneLabel(ctx, drop.x - drop.r, drop.y + drop.r + 18, '入射折射 → 內反射 → 出射折射');
      }
      if ($('rainbow-show-arc').checked) {
        // Sky view: angles to scale. The antisolar point lies as far below the horizon as the Sun is above it.
        const sky = compact ? { x: 0, y: h * .52, w } : { x: w * .53, y: 0, w: w * .47 };
        const horizonY = sky.y + (h - sky.y) * .80;
        const arcScale = Math.min(sky.w * .48, (horizonY - sky.y) * .92) / 54;
        const origin = { x: sky.x + sky.w * .5, y: horizonY + sunAngle * arcScale };
        ctx.save();
        ctx.beginPath(); ctx.rect(sky.x, sky.y, sky.w, horizonY - sky.y); ctx.clip();
        const skyFill = ctx.createLinearGradient(0, sky.y, 0, horizonY);
        skyFill.addColorStop(0, '#6f8796'); skyFill.addColorStop(1, '#a9bcc6');
        ctx.fillStyle = skyFill; ctx.fillRect(sky.x, sky.y, sky.w, horizonY - sky.y);
        const primaryR = rainbowAngle(waterIndex(410)).bow * 180 / Math.PI * arcScale;
        const secondaryR = secondaryRainbowAngle(waterIndex(700)) * 180 / Math.PI * arcScale;
        // Inside the primary bow the sky is brighter; between the bows lies Alexander's dark band.
        ctx.fillStyle = 'rgba(255,255,255,.20)';
        ctx.beginPath(); ctx.arc(origin.x, origin.y, primaryR, 0, 2 * Math.PI); ctx.fill();
        ctx.fillStyle = 'rgba(28,40,52,.20)';
        ctx.beginPath(); ctx.arc(origin.x, origin.y, secondaryR, 0, 2 * Math.PI);
        ctx.arc(origin.x, origin.y, rainbowAngle(waterIndex(700)).bow * 180 / Math.PI * arcScale, 0, 2 * Math.PI, true); ctx.fill();
        const bands = [700, 640, 600, 575, 540, 500, 465, 430];
        for (const nm of bands) {
          ctx.strokeStyle = spectralColor(nm); ctx.lineWidth = Math.max(2.5, arcScale * .26);
          ctx.globalAlpha = .9;
          ctx.beginPath(); ctx.arc(origin.x, origin.y, rainbowAngle(waterIndex(nm)).bow * 180 / Math.PI * arcScale, 0, 2 * Math.PI); ctx.stroke();
          ctx.globalAlpha = .45;
          ctx.beginPath(); ctx.arc(origin.x, origin.y, secondaryRainbowAngle(waterIndex(nm)) * 180 / Math.PI * arcScale, 0, 2 * Math.PI); ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#7c8a61'; ctx.fillRect(sky.x, horizonY, sky.w, h - horizonY);
        ctx.strokeStyle = '#4b5a3a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sky.x, horizonY); ctx.lineTo(sky.x + sky.w, horizonY); ctx.stroke();
        // Antisolar point (below the horizon when the Sun is up) and the observer's shadow direction.
        ctx.setLineDash([5, 5]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(origin.x, horizonY); ctx.lineTo(origin.x, Math.min(h - 4, origin.y)); ctx.stroke(); ctx.setLineDash([]);
        if (origin.y < h - 6) { ctx.fillStyle = '#233e53'; ctx.beginPath(); ctx.arc(origin.x, origin.y, 5, 0, 2 * Math.PI); ctx.fill(); }
        drawSceneLabel(ctx, sky.x + 10, horizonY + 10, `地平線；反太陽點在下方 ${sunAngle}°`);
        if (compact) drawSceneLabel(ctx, sky.x + 10, sky.y + 10, '主虹 42° 紅外紫內；副虹 51° 顏色相反');
        else {
          drawSceneLabel(ctx, sky.x + 10, 14, '主虹 42°：紅外紫內');
          drawSceneLabel(ctx, sky.x + sky.w - 10, 52, '副虹 51°：顏色相反、較暗', 'right');
          drawSceneLabel(ctx, sky.x + sky.w - 10, 86, '兩虹之間：亞歷山大暗帶', 'right');
        }
      }
    }

    function drawSkater() {
      const { ctx, w, h } = resizeCanvas($('skater-canvas'));
      clearCanvas(ctx, w, h);
      const compact = w < 680;
      const extension = skaterArmCurrent;
      const inertia = .65 + 1.35 * extension * extension;
      const angularMomentum = 3.6;
      const omega = angularMomentum / inertia;
      const cx = w * (compact ? .5 : .36);
      const cy = h * (compact ? .36 : .51);
      const radius = Math.min(w * (compact ? .34 : .23), h * (compact ? .25 : .34), compact ? 108 : 155);
      setText('skater-arms-out', `${Math.round(extension * 100)}%`);
      setText('skater-speed-out', `${number('skater-speed').toFixed(2)}x`);
      $('skater-inertia').innerHTML = `轉動慣量 ${math('I')} = ${inertia.toFixed(2)} kg·m²<small>手臂越靠近轉軸，${math('I')} 越小</small>`;
      $('skater-omega').innerHTML = `角速度 ${math('\\omega')} = ${omega.toFixed(2)} rad/s<small>收手前為 1.80 rad/s</small>`;
      $('skater-angular').innerHTML = `角動量 ${math('L')} = ${angularMomentum.toFixed(2)} kg·m²/s<small>外力矩近似為零，${math('L')} 不變；轉動動能 ${math('K=L^2/2I')} = ${(angularMomentum * angularMomentum / (2 * inertia)).toFixed(1)} J，收手時增加（手臂做功）</small>`;
      $('skater-period').innerHTML = `轉一圈需 ${(2 * Math.PI / omega).toFixed(2)} s<small>收手前為 3.49 s</small>`;
      const floor = ctx.createRadialGradient(cx, cy, radius * .25, cx, cy, radius * 2.3);
      floor.addColorStop(0, '#ffffff');
      floor.addColorStop(1, '#e8f2f4');
      ctx.fillStyle = floor;
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.strokeStyle = '#c6d8df';
      ctx.lineWidth = 1.5;
      [radius * .46, radius * .88].forEach(r => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 2 * Math.PI);
        ctx.stroke();
      });
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = '#9fb5bf';
      ctx.beginPath();
      ctx.moveTo(cx, cy - radius * 1.18);
      ctx.lineTo(cx, cy + radius * 1.18);
      ctx.stroke();
      ctx.restore();
      drawCenteredText(ctx, '俯視：亮點隨衣袖一起轉動', cx, compact ? 27 : 35, '#334155', compact ? 11 : 14);

      const arm = radius * (.28 + extension * .58);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(skaterPhase);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = compact ? 10 : 13;
      ctx.beginPath();
      ctx.moveTo(-8, 22); ctx.lineTo(-13, 48);
      ctx.moveTo(8, 22); ctx.lineTo(13, 48);
      ctx.stroke();
      ctx.strokeStyle = '#607d8b';
      ctx.lineWidth = compact ? 5 : 7;
      ctx.beginPath();
      ctx.moveTo(-18, 48); ctx.lineTo(-5, 48);
      ctx.moveTo(5, 48); ctx.lineTo(18, 48);
      ctx.stroke();
      for (const side of [-1, 1]) {
        const elbowX = side * (20 + arm * .50);
        const handX = side * arm;
        const handY = 14 * (1 - extension);
        ctx.strokeStyle = '#178a93';
        ctx.lineWidth = compact ? 11 : 15;
        ctx.beginPath();
        ctx.moveTo(side * 15, -5);
        ctx.lineTo(elbowX, -13);
        ctx.lineTo(handX, handY);
        ctx.stroke();
        ctx.fillStyle = '#db9569';
        ctx.beginPath();
        ctx.arc(handX, handY, compact ? 6 : 8, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.fillStyle = '#205265';
      ctx.beginPath();
      ctx.ellipse(0, 1, compact ? 17 : 22, compact ? 22 : 28, 0, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#e9a374';
      ctx.beginPath();
      ctx.arc(0, -21, compact ? 11 : 14, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#263f4c';
      ctx.beginPath();
      ctx.arc(0, -25, compact ? 11 : 14, Math.PI, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fff3a0';
      ctx.shadowColor = '#d6a400';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(arm, 14 * (1 - extension), compact ? 5 : 6, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();

      const compareX = compact ? w * .5 : w * .76;
      const compareY = compact ? h * .79 : h * .51;
      const outerR = compact ? Math.min(60, w * .18) : Math.min(100, w * .095);
      const innerR = outerR * .72;
      drawCenteredText(ctx, '同樣 1 秒的轉角', compareX, compareY - outerR - (compact ? 17 : 30), '#334155', compact ? 12 : 15);
      ctx.save();
      ctx.lineCap = 'round';
      for (const [r, angle, color] of [[outerR, 1.8, '#dc7747'], [innerR, omega, '#0f766e']]) {
        ctx.strokeStyle = '#d8e3e8';
        ctx.lineWidth = compact ? 5 : 7;
        ctx.beginPath();
        ctx.arc(compareX, compareY, r, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = compact ? 6 : 8;
        ctx.beginPath();
        ctx.arc(compareX, compareY, r, -Math.PI / 2, -Math.PI / 2 + angle);
        ctx.stroke();
        const endAngle = -Math.PI / 2 + angle;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(compareX + r * Math.cos(endAngle), compareY + r * Math.sin(endAngle), compact ? 5 : 6, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#334155';
      ctx.font = `700 ${compact ? 11 : 13}px "Times New Roman", "Tinos", "DFKai-SB", serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`伸手 ${Math.round(1.8 * 180 / Math.PI)}°`, compareX, compareY + outerR + (compact ? 18 : 26));
      ctx.fillText(`現在 ${Math.round(omega * 180 / Math.PI)}°`, compareX, compareY + outerR + (compact ? 33 : 47));
    }

    function drawBareFieldCross(ctx, x, y, size, color, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - size, y - size); ctx.lineTo(x + size, y + size);
      ctx.moveTo(x + size, y - size); ctx.lineTo(x - size, y + size);
      ctx.stroke();
      ctx.restore();
    }

    function drawMassSpectrometer() {
      const { ctx, w, h } = resizeCanvas($('spectrometer-canvas'));
      clearCanvas(ctx, w, h);
      instrumentBackdrop(ctx, w, h, '選速器 → 磁分析室 → 偵測器', '正離子；場與光路以示意尺度繪製');
      const e = number('spec-e') * 1000;
      const bSelect = number('spec-b-select');
      const bAnalyze = number('spec-b-analyze');
      const velocity = e / bSelect;
      const massU = number('spec-mass');
      const charge = 1.602176634e-19;
      const u = 1.66053906660e-27;
      const radius1 = massU * u * velocity / (charge * bAnalyze);
      const radius2 = (massU + 2) * u * velocity / (charge * bAnalyze);
      const compact = w < 680;
      const entranceX = w * (compact ? .50 : .53);
      const entranceY = h * .73;
      const fieldTop = h * .15;
      const maxRadiusPx = Math.min(w * (compact ? .27 : .25), (entranceY - fieldTop - 14) / 2);
      const scale = maxRadiusPx / Math.max(radius2, .14);
      const r1 = radius1 * scale;
      const r2 = radius2 * scale;
      setText('spec-e-out', `${(e / 1000).toFixed(1)} kV/m`);
      setText('spec-b-select-out', `${bSelect.toFixed(2)} T`);
      setText('spec-b-analyze-out', `${bAnalyze.toFixed(4)} T`);
      setText('spec-mass-out', `${massU} u`);
      setText('spec-speed-out', `${number('spec-speed').toFixed(2)}x`);
      $('spec-velocity').innerHTML = `選定速度 ${(velocity / 1000).toFixed(2)} km/s<small>${math('v=E/B_1')}</small>`;
      $('spec-light').innerHTML = `${massU} u 半徑 ${(radius1 * 100).toFixed(1)} cm<small>${math('r=mv/(qB_2)')}</small>`;
      $('spec-heavy').innerHTML = `${massU + 2} u 半徑 ${(radius2 * 100).toFixed(1)} cm<small>相同 ${math('q,v,B_2')} 時質量越大越不易轉彎</small>`;
      $('spec-spacing').innerHTML = `偵測落點相隔 ${(2 * (radius2 - radius1) * 100).toFixed(1)} cm<small>半圓後位移是 ${math('2r')}；圖上間距放大呈現</small>`;
      const selectorLeft = 24;
      const selectorRight = entranceX - 24;
      ctx.fillStyle = 'rgba(46,112,167,.09)'; ctx.fillRect(selectorLeft, entranceY - 53, selectorRight - selectorLeft, 106);
      ctx.strokeStyle = '#417b9c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(selectorLeft, entranceY - 54); ctx.lineTo(selectorRight, entranceY - 54);
      ctx.moveTo(selectorLeft, entranceY + 54); ctx.lineTo(selectorRight, entranceY + 54); ctx.stroke();
      for (let x = selectorLeft + 20; x < selectorRight - 5; x += 34) drawBareFieldCross(ctx, x, entranceY, 4, '#5286b9', .65);
      drawSceneLabel(ctx, selectorLeft + 6, entranceY - 94,
        compact ? '電力 ↓、磁力 ↑' : '選速：電力與磁力互相抵銷');
      ctx.fillStyle = 'rgba(71,149,184,.08)'; ctx.fillRect(entranceX, fieldTop, w - entranceX - 18, entranceY - fieldTop + 15);
      for (let x = entranceX + 24; x < w - 20; x += 48) for (let y = fieldTop + 24; y < entranceY - 12; y += 46) drawBareFieldCross(ctx, x, y, 4, '#3776b7', .45);
      if (!compact) drawSceneLabel(ctx, Math.min(w - 190, entranceX + 110), fieldTop + 8, '磁分析室：磁場進入紙面');
      ctx.strokeStyle = '#657780'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(entranceX, fieldTop); ctx.lineTo(entranceX, entranceY - 9); ctx.moveTo(entranceX, entranceY + 9); ctx.lineTo(entranceX, h - 30); ctx.stroke();
      ctx.save(); ctx.strokeStyle = '#aabcc6'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(selectorLeft, entranceY); ctx.lineTo(entranceX, entranceY); ctx.stroke(); ctx.restore();
      const travel = (time * .23) % 1;
      for (let k = 0; k < 5; k += 1) { const x = selectorLeft + positiveModulo(travel + k / 5, 1) * (entranceX - selectorLeft); instrumentParticle(ctx, x, entranceY, '#f5c45e', 3.8); }
      const cycle = positiveModulo(time * .18, 1 + 2 / massU + .04);
      [[r1, massU, '#26b39a'], [r2, massU + 2, '#f08c63']].forEach(([r, mass, color], index) => {
        ctx.strokeStyle = color; ctx.lineWidth = compact ? 3 : 4; ctx.beginPath();
        for (let j = 0; j <= 90; j += 1) { const theta = Math.PI / 2 - Math.PI * j / 90; const x = entranceX + r * Math.cos(theta); const y = entranceY - r + r * Math.sin(theta); if (!j) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
        ctx.stroke();
        const progress = cycle * massU / mass;
        const theta = Math.PI / 2 - Math.PI * Math.min(1, progress);
        if (progress < 1) instrumentParticle(ctx, entranceX + r * Math.cos(theta), entranceY - r + r * Math.sin(theta), color, 6);
        const detectorY = entranceY - 2 * r;
        ctx.fillStyle = '#344b56'; ctx.fillRect(entranceX - 10, detectorY - 7, 10, 14);
        ctx.fillStyle = color; ctx.fillRect(entranceX - 4, detectorY - 5, 8, 10);
        if (progress >= 1) {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.globalAlpha = Math.max(.15, 1 - (progress - 1) * 7);
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(entranceX + 2, detectorY, 8 + (progress - 1) * 70, 0, 2 * Math.PI); ctx.stroke();
          ctx.restore();
        }
        drawSceneLabel(ctx, entranceX + 13, detectorY - (index ? 15 : -12), `${mass} u`);
      });
      drawSceneLabel(ctx, 20, h - 36, '質量較大 → r 較大 → 擊中較遠處');
    }

    function drawActive() {
      if (pluginLabs[activeModule]) pluginLabs[activeModule].draw(simApi);
      else if (activeModule === 'standing') drawStanding();
      else if (activeModule === 'drive') drawWaveDrive();
      else if (activeModule === 'sound') drawSoundChain();
      else if (activeModule === 'doppler') drawDoppler();
      else if (activeModule === 'ripple') drawRipple();
      else if (activeModule === 'double') drawDoubleSlit();
      else if (activeModule === 'single') drawSingleSlit();
      else if (activeModule === 'huygens') drawHuygens();
      else if (activeModule === 'wave2d') drawWave2D();
      else if (activeModule === 'prism') drawPrism();
      else if (activeModule === 'mirage') drawMirage();
      else if (activeModule === 'rainbow') drawRainbow();
      else if (activeModule === 'brewster') drawBrewster();
      else if (activeModule === 'aberration') drawAberration();
      else if (activeModule === 'film') drawThinFilm();
      else if (activeModule === 'light') {
        if (activeLight === 'refraction') drawRefraction();
        else drawScattering();
      }
      else if (activeModule === 'electromagnetism') {
        if (activeElectromagnetism === 'brake') drawMagneticBrake();
        else if (activeElectromagnetism === 'motor') drawMotor();
        else if (activeElectromagnetism === 'generator') drawGenerator();
        else if (activeElectromagnetism === 'bell') drawBell();
        else if (activeElectromagnetism === 'cyclotron') drawCyclotron();
        else if (activeElectromagnetism === 'spectrometer') drawMassSpectrometer();
        else drawVelocitySelector();
      }
      else if (activeModule === 'mechanics') {
        if (activeMechanics === 'circular') drawCircularProjection();
        else if (activeMechanics === 'skater') drawSkater();
        else if (activeMechanics === 'precession') drawPrecession();
        else drawPulleyPhysical();
      }
      else if (activeModule === 'retrograde') drawRetrograde();
      else if (activeModule === 'optics') {
        if (activeOptics === 'mirror') drawMirror();
        else if (activeOptics === 'lens') drawLens();
        else if (activeOptics === 'reflection') drawReflection();
        else if (activeOptics === 'trifold') drawTrifoldMirrors();
        else if (activeOptics === 'microscope') drawMicroscopeOptics();
        else if (activeOptics === 'camera') drawCamera();
        else drawEye();
      }
    }

    function setTab(name) {
      const enteringRetrograde = name === 'retrograde' && activeModule !== name;
      const enteringProcessModule = ['light', 'electromagnetism'].includes(name) && activeModule !== name;
      activeModule = name;
      document.querySelectorAll('.panel').forEach(panel => {
        panel.classList.toggle('active', panel.id === `panel-${name}`);
      });
      if (enteringRetrograde || enteringProcessModule) {
        time = 0;
        last = performance.now();
      }
      requestAnimationFrame(drawActive);
    }

    function setSiteView(view, updateUrl = true) {
      siteViewName = view;
      const labOpen = view === 'lab';
      $('catalog').hidden = view !== 'catalog';
      document.querySelector('.topbar').hidden = !labOpen;
      document.querySelectorAll('.panel').forEach(panel => panel.classList.toggle('active', labOpen && panel.id === `panel-${activeModule}`));
      document.querySelectorAll('[data-site-view]').forEach(button => {
        const active = button.dataset.siteView === (labOpen ? subjectOf(activeCategory) : view);
        button.classList.toggle('active', active);
        if (active) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      });
      if (updateUrl) history.replaceState(null, '', `${location.pathname}${location.search}#${labOpen ? `lab=${lastLabByCategory[activeCategory] || categoryLabs[activeCategory][0][0]}` : view}`);
    }

    function renderDirectory(query = '') {
      const needle = query.trim().toLocaleLowerCase();
      const groups = $('directory-groups');
      groups.replaceChildren();
      let matches = 0, lastSubject = '';
      Object.keys(categoryLabs).forEach(category => {
        const visibleGroups = labGroups[category].map(([group, items]) => [group, items.filter(([, label]) =>
          !needle || `${subjects[subjectOf(category)].name} ${categoryNames[category]} ${group} ${label}`.toLocaleLowerCase().includes(needle))]).filter(([, items]) => items.length);
        if (!visibleGroups.length) return;
        const subject = subjects[subjectOf(category)].name;
        if (subject !== lastSubject) {
          const heading = document.createElement('h2');
          heading.className = 'directory-subject';
          heading.textContent = lastSubject = subject;
          groups.append(heading);
        }
        const section = document.createElement('section');
        section.className = 'directory-group';
        section.dataset.category = category;
        const title = document.createElement('h3');
        title.textContent = categoryNames[category];
        section.append(title);
        visibleGroups.forEach(([group, items]) => {
          matches += items.length;
          if (group) {
            const subtitle = document.createElement('h4');
            subtitle.textContent = group;
            section.append(subtitle);
          }
          const list = document.createElement('div');
          list.className = 'directory-list';
          items.forEach(([id, label]) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'directory-link';
            button.textContent = label;
            button.addEventListener('click', () => navigateLab(id));
            list.append(button);
          });
          section.append(list);
        });
        groups.append(section);
      });
      $('directory-empty').hidden = matches > 0;
    }

    function navigateLab(lab, updateUrl = true) {
      const category = Object.keys(categoryLabs).find(key => categoryLabs[key].some(([id]) => id === lab));
      if (!category) return;
      activeCategory = category;
      lastLabByCategory[category] = lab;
      const subject = subjectOf(category);
      lastCategoryBySubject[subject] = category;
      document.querySelectorAll('.tab').forEach(button => {
        const active = button.dataset.category === category;
        button.hidden = subjectOf(button.dataset.category) !== subject;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      const select = $('lab-select');
      select.replaceChildren(...labGroups[category].flatMap(([group, items]) => {
        const options = items.map(([id, label]) => new Option(label, id));
        if (!group) return options;
        const optgroup = document.createElement('optgroup');
        optgroup.label = group;
        optgroup.append(...options);
        return [optgroup];
      }));
      select.value = lab;
      if (pluginLabs[lab]) setTab(lab);
      else if (document.getElementById(`optics-view-${lab}`)) { setTab('optics'); setOpticsMode(lab); }
      else if (category === 'mechanics') { setTab('mechanics'); setMechanicsMode(lab); }
      else if (category === 'electromagnetism') { setTab('electromagnetism'); setElectromagnetismMode(lab); }
      else if (lab === 'refraction' || lab === 'atmosphere') { setTab('light'); setLightMode(lab === 'refraction' ? 'refraction' : 'scattering'); }
      else setTab(lab);
      setSiteView('lab', false);
      if (updateUrl) history.replaceState(null, '', `${location.pathname}${location.search}#lab=${lab}`);
      renderLabExtras(lab);
    }

    // 實驗下方的共用區塊：缺少教師提示者補上提示，再列出相關實驗與生活中的例子（資料在 lab-notes.js）
    const labTitles = new Map(Object.values(categoryLabs).flat().map(([id, label]) => [id, label]));
    function renderLabExtras(lab) {
      let box = $('lab-extras');
      if (!box) {
        box = document.createElement('section');
        box.id = 'lab-extras';
        box.className = 'lab-extras';
        box.addEventListener('click', event => {
          const link = event.target.closest('a[data-lab]');
          if (!link) return;
          event.preventDefault();
          navigateLab(link.dataset.lab);
          document.querySelector('.topbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      const info = (window.SIM_NOTES || {})[lab];
      const panel = $(`panel-${activeModule}`);
      if (!info || !panel) { box.remove(); return; }
      const escape = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const related = (info.related || []).filter(([id]) => labTitles.has(id));
      const life = info.life || [];
      box.innerHTML = (info.note ? `<section class="teacher-note">${info.note}</section>` : '') +
        (related.length || life.length ? `<div class="lab-links">${related.length ? `<div><h3>相關實驗</h3><div class="related-list">${related.map(([id, reason]) =>
          `<a class="related-chip" href="#lab=${id}" data-lab="${id}"><strong>${escape(labTitles.get(id))}</strong><span>${escape(reason)}</span></a>`).join('')}</div></div>` : ''}` +
          `${life.length ? `<div><h3>生活中的例子</h3><ul class="life-list">${life.map(item => `<li>${escape(item)}</li>`).join('')}</ul></div>` : ''}</div>` : '');
      panel.append(box);
    }

    function setOpticsMode(name) {
      activeOptics = name;
      document.querySelectorAll('.optics-mode').forEach(btn => {
        const active = btn.dataset.optics === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      document.querySelectorAll('.optics-view').forEach(view => {
        view.classList.toggle('active', view.id === `optics-view-${name}`);
      });
      requestAnimationFrame(drawActive);
    }

    function setLightMode(name) {
      activeLight = name;
      document.querySelectorAll('.light-mode').forEach(btn => {
        const active = btn.dataset.light === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      document.querySelectorAll('.light-view').forEach(view => {
        view.classList.toggle('active', view.id === `light-view-${name}`);
      });
      time = 0;
      last = performance.now();
      requestAnimationFrame(drawActive);
    }

    function setScatterScene(name) {
      const enteringStarScene = name === 'star' && activeScatterScene !== 'star';
      activeScatterScene = name;
      document.querySelectorAll('.scatter-scene').forEach(button => {
        const active = button.dataset.scatterScene === name;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      const starMode = name === 'star';
      $('scatter-process-controls').hidden = name !== 'daylight';
      $('scatter-wavelength-control').hidden = name !== 'daylight';
      for (const id of ['scatter-show-packets', 'scatter-show-rays', 'scatter-show-bars']) {
        $(id).closest('.check').hidden = name !== 'daylight';
      }
      $('scatter-show-layers').closest('.check').hidden = !starMode;
      $('scatter-show-planet').closest('.check').hidden = !starMode;
      $('scatter-turbulence').closest('.control').hidden = !starMode;
      $('scatter-type').disabled = starMode || name === 'storm';
      $('scatter-type-control').classList.toggle('is-muted', starMode || name === 'storm');
      if (enteringStarScene && number('scatter-elevation') > 25) {
        $('scatter-elevation').value = '12';
        $('scatter-turbulence').value = '1.2';
      }
      time = 0;
      last = performance.now();
      requestAnimationFrame(drawActive);
    }

    function setElectromagnetismMode(name) {
      if (name === 'motor' && activeElectromagnetism !== 'motor') {
        Object.assign(motorDynamics, { angle: .20, omega: 0, current: number('motor-voltage') / 3.6 });
        clearMotorPhasePreset();
      }
      activeElectromagnetism = name;
      document.querySelectorAll('.em-mode').forEach(btn => {
        const active = btn.dataset.em === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      document.querySelectorAll('.em-view').forEach(view => {
        view.classList.toggle('active', view.id === `em-view-${name}`);
      });
      time = 0;
      last = performance.now();
      requestAnimationFrame(drawActive);
    }

    function setBrakeLayer(name) {
      activeBrakeLayer = name;
      document.querySelectorAll('.brake-layer').forEach(button => {
        const active = button.dataset.brakeLayer === name;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      requestAnimationFrame(drawActive);
    }

    function setMotorLayer(name) {
      activeMotorLayer = name;
      document.querySelectorAll('.motor-layer').forEach(button => {
        const active = button.dataset.motorLayer === name;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      requestAnimationFrame(drawActive);
    }

    function clearMotorPhasePreset() {
      document.querySelectorAll('.motor-phase-jump').forEach(button => {
        button.classList.remove('active');
        button.setAttribute('aria-pressed', 'false');
      });
    }

    function setMechanicsMode(name) {
      activeMechanics = name;
      document.querySelectorAll('.topic-mode').forEach(btn => {
        const active = btn.dataset.mechanics === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      document.querySelectorAll('#panel-mechanics .topic-view').forEach(view => {
        view.classList.toggle('active', view.id === `mechanics-view-${name}`);
      });
      time = 0;
      last = performance.now();
      requestAnimationFrame(drawActive);
    }

    function setAngularMode(name) {
      activeAngular = name;
      document.querySelectorAll('.angular-mode').forEach(btn => {
        const active = btn.dataset.angular === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      document.querySelectorAll('.gyro-only').forEach(element => {
        element.hidden = name !== 'gyro';
      });
      document.querySelectorAll('.heli-only').forEach(element => {
        element.hidden = name !== 'helicopter';
      });
      time = 0;
      last = performance.now();
      updateAngularCopy(name);
      requestAnimationFrame(drawActive);
    }

    function setMirrorLesson(name) {
      mirrorLesson = name;
      document.querySelectorAll('.mirror-lesson').forEach(btn => {
        const active = btn.dataset.mirrorLesson === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (name === 'parallel' || name === 'twof') {
        $('mirror-type').value = 'concave';
        $('mirror-show-curvature').checked = true;
      }
      if (name === 'twof') {
        $('mirror-do').value = String(2 * number('mirror-f'));
      }
      time = 0;
      requestAnimationFrame(drawActive);
    }

    function setMirrorParallelMode(name) {
      mirrorParallelMode = name;
      document.querySelectorAll('.mirror-parallel-mode').forEach(btn => {
        const active = btn.dataset.mirrorParallel === name;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (name === 'particles' && number('mirror-aperture') > 0.46) {
        $('mirror-aperture').value = '0.32';
      }
      time = 0;
      last = performance.now();
      requestAnimationFrame(drawActive);
    }

    // 回到這個科目上次看的實驗；第一次就開第一個
    function openSubject(subject, updateUrl = true) {
      const category = lastCategoryBySubject[subject] || subjects[subject].categories[0];
      navigateLab(lastLabByCategory[category] || categoryLabs[category][0][0], updateUrl);
    }
    document.querySelectorAll('[data-site-view]').forEach(button => {
      button.addEventListener('click', () => {
        const view = button.dataset.siteView;
        if (subjects[view]) openSubject(view);
        else setSiteView(view);
      });
    });
    $('directory-search').addEventListener('input', event => renderDirectory(event.target.value));
    renderDirectory();

    // 大類分頁由 labs.js 產生
    document.querySelector('.tabs').replaceChildren(...Object.entries(categoryNames).map(([category, name]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tab';
      button.dataset.category = category;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', 'false');
      button.textContent = name;
      return button;
    }));
    document.querySelectorAll('.tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const category = btn.dataset.category;
        navigateLab(lastLabByCategory[category] || categoryLabs[category][0][0]);
      });
    });
    $('lab-select').addEventListener('change', event => navigateLab(event.target.value));
    window.addEventListener('hashchange', () => {
      if (location.hash.startsWith('#lab=')) navigateLab(location.hash.slice(5), false);
      else if (location.hash === '#chemistry') openSubject('chemistry');
      else setSiteView('catalog', false);
    });

    document.querySelectorAll('.optics-mode').forEach(btn => {
      btn.addEventListener('click', () => setOpticsMode(btn.dataset.optics));
    });

    document.querySelectorAll('.light-mode').forEach(btn => {
      btn.addEventListener('click', () => setLightMode(btn.dataset.light));
    });

    document.querySelectorAll('.scatter-scene').forEach(button => {
      button.addEventListener('click', () => setScatterScene(button.dataset.scatterScene));
    });

    document.querySelectorAll('.mirage-scene').forEach(button => {
      button.addEventListener('click', () => {
        activeMirageScene = button.dataset.mirageScene;
        document.querySelectorAll('.mirage-scene').forEach(choice => {
          const active = choice === button;
          choice.classList.toggle('active', active);
          choice.setAttribute('aria-pressed', String(active));
        });
        $('mirage-detail-wrap').hidden = activeMirageScene !== 'layers';
        document.querySelectorAll('.mirage-layer-only').forEach(element => { element.hidden = activeMirageScene !== 'layers'; });
        document.querySelectorAll('.mirage-tree-only').forEach(element => { element.hidden = activeMirageScene !== 'tree'; });
        document.querySelectorAll('.mirage-sea-only').forEach(element => { element.hidden = activeMirageScene !== 'sea'; });
        setText('mirage-heat-label', activeMirageScene === 'sea' ? '冷海面逆溫強度' : '近地熱層強度');
        setText('mirage-intro', activeMirageScene === 'sea'
          ? '冷海面使下層空氣較冷，暖空氣留在上方；調整逆溫強度，觀察實際光路如何彎向海面，以及船隻何時抬升或形成上方倒像。'
          : '逐層計算折射與轉向；樹上各點的光束若在眼前交會，會形成一條傾斜的實像焦線。光線交會後繼續進眼；眼睛沿進眼方向回推，看到地面下方的倒影（課本稱為倒立虛像）。折射率差與圖上距離均為教學放大示意。');
        $('mirage-canvas').setAttribute('aria-label', activeMirageScene === 'sea'
          ? '冷海面上方逆溫層中的船隻光線依折射率梯度彎曲，實線為實際光路，紫虛線為視線直線回推。'
          : '熱路面上方的折射光路與樹的下蜃景。');
        time = 0;
        requestAnimationFrame(drawActive);
      });
    });

    $('mirage-jump-critical').addEventListener('click', () => {
      if (mirageCriticalLayer) $('mirage-interface').value = String(mirageCriticalLayer);
      requestAnimationFrame(drawActive);
    });
    $('mirage-sea-loft').addEventListener('click', () => {
      $('mirage-heat').value = '1';
      $('mirage-sea-height').value = '24';
      requestAnimationFrame(drawActive);
    });
    $('mirage-sea-invert').addEventListener('click', () => {
      $('mirage-heat').value = '2';
      $('mirage-sea-height').value = '38';
      requestAnimationFrame(drawActive);
    });

    $('mirage-canvas').addEventListener('click', event => {
      if (activeMirageScene !== 'layers' || !mirageLayerTargets.length) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const closest = mirageLayerTargets.reduce((best, target) => Math.hypot(target.x - x, target.y - y) < Math.hypot(best.x - x, best.y - y) ? target : best);
      $('mirage-interface').value = String(closest.index);
      requestAnimationFrame(drawActive);
    });

    document.querySelectorAll('.huy-step').forEach(button => {
      button.addEventListener('click', () => {
        $('huy-auto').checked = false;
        $('huy-progress').value = button.dataset.huyProgress;
        requestAnimationFrame(drawActive);
      });
    });

    $('huy-progress').addEventListener('input', () => {
      $('huy-auto').checked = false;
    });

    $('huy-auto').addEventListener('change', () => {
      if ($('huy-auto').checked) time = 0;
    });

    document.querySelectorAll('.em-mode').forEach(btn => {
      btn.addEventListener('click', () => setElectromagnetismMode(btn.dataset.em));
    });
    document.querySelectorAll('.em-render').forEach(button => {
      button.addEventListener('click', () => {
        const kind = button.dataset.emRender;
        emRenderView[kind] = button.dataset.view;
        document.querySelectorAll(`.em-render[data-em-render="${kind}"]`).forEach(choice => {
          const selected = choice.dataset.view === emRenderView[kind];
          choice.classList.toggle('active', selected);
          choice.setAttribute('aria-pressed', String(selected));
        });
        $(`${kind}-diagram`).hidden = emRenderView[kind] !== 'diagram';
        if (kind === 'generator') $('generator-apparatus').hidden = emRenderView[kind] !== 'apparatus';
        else $(`${kind}-three`).hidden = emRenderView[kind] !== 'apparatus';
        drawActive();
      });
    });
    document.querySelectorAll('.cyc-jump').forEach(button => {
      button.addEventListener('click', () => {
        const arcs = cyclotronPath(number('cyc-field'), number('cyc-voltage'), number('cyc-detune'));
        const crossing = Math.min(Number(button.dataset.crossing), arcs.length - 1);
        time = (crossing + .14) / cyclotronPhaseRate;
        running = false;
        $('global-play').textContent = '播放';
        last = performance.now();
        drawActive();
      });
    });
    document.querySelectorAll('.cyc-view').forEach(button => {
      button.addEventListener('click', () => {
        cyclotronView = button.dataset.cycView;
        document.querySelectorAll('.cyc-view').forEach(choice => {
          const selected = choice === button;
          choice.classList.toggle('active', selected);
          choice.setAttribute('aria-pressed', String(selected));
        });
        drawActive();
      });
    });
    document.querySelectorAll('.gen-phase-jump').forEach(button => {
      button.addEventListener('click', () => {
        generatorAngle = Number(button.dataset.phase) * Math.PI / 2;
        document.querySelectorAll('.gen-phase-jump').forEach(choice => {
          const selected = choice === button;
          choice.classList.toggle('active', selected);
          choice.setAttribute('aria-pressed', String(selected));
        });
        running = false;
        $('global-play').textContent = '播放';
        last = performance.now();
        drawActive();
      });
    });
    document.querySelectorAll('.motor-phase-jump').forEach(button => {
      button.addEventListener('click', () => {
        const angle = Number(button.dataset.angle);
        Object.assign(motorDynamics, {
          angle: angle * Math.PI / 180,
          omega: angle === 90 ? 3 : 0,
          current: number('motor-voltage') / 3.6
        });
        clearMotorPhasePreset();
        button.classList.add('active');
        button.setAttribute('aria-pressed', 'true');
        running = false;
        $('global-play').textContent = '播放';
        last = performance.now();
        drawActive();
      });
    });
    $('bell-power').addEventListener('click', () => { bell.power = !bell.power; drawActive(); });
    $('bell-audio').addEventListener('change', () => {
      if ($('bell-audio').checked) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
          bellAudioContext ||= new AudioContextClass();
          bellAudioContext.resume();
        }
      }
    });
    $('bell-reset').addEventListener('click', () => {
      Object.assign(bell, { power: false, contact: true, x: 0, velocity: 0, current: 0, field: 0, remanence: 0, atGong: false, strikes: 0, flash: 0, elapsed: 0, sample: 0, history: [] });
      drawActive();
    });

    document.querySelectorAll('.brake-layer').forEach(button => {
      button.addEventListener('click', () => setBrakeLayer(button.dataset.brakeLayer));
    });

    document.querySelectorAll('.motor-layer').forEach(button => {
      button.addEventListener('click', () => setMotorLayer(button.dataset.motorLayer));
    });

    document.querySelectorAll('.topic-mode').forEach(btn => {
      btn.addEventListener('click', () => setMechanicsMode(btn.dataset.mechanics));
    });

    document.querySelectorAll('.angular-mode').forEach(btn => {
      btn.addEventListener('click', () => setAngularMode(btn.dataset.angular));
    });

    document.querySelectorAll('.mirror-lesson').forEach(btn => {
      btn.addEventListener('click', () => setMirrorLesson(btn.dataset.mirrorLesson));
    });

    document.querySelectorAll('.mirror-parallel-mode').forEach(btn => {
      btn.addEventListener('click', () => setMirrorParallelMode(btn.dataset.mirrorParallel));
    });

    document.querySelectorAll('.aberration-mode').forEach(button => button.addEventListener('click', () => {
      aberrationMode = button.dataset.aberration;
      document.querySelectorAll('.aberration-mode').forEach(choice => {
        const selected = choice === button;
        choice.classList.toggle('active', selected);
        choice.setAttribute('aria-pressed', String(selected));
      });
      drawActive();
    }));

    $('retro-time').addEventListener('input', () => {
      const planet = retroPlanets[$('retro-planet').value];
      const synodicPeriod = 1 / Math.abs(1 / planet.period - 1);
      const eventWindow = Math.min(number('retro-history'), synodicPeriod * .9);
      time = (Math.min(.999, number('retro-time') / 100) - .5) * eventWindow / .2;
      running = false;
      $('global-play').textContent = '播放';
      last = performance.now();
      drawActive();
    });

    $('pulley-progress').addEventListener('input', () => {
      const strands = Number($('pulley-mode').value);
      time = number('pulley-progress') / 100 * strands * number('pulley-height') / number('pulley-pull-speed');
      running = false;
      $('global-play').textContent = '播放';
      last = performance.now();
      drawActive();
    });

    $('pulley-mode').addEventListener('change', () => {
      time = 0;
      last = performance.now();
      drawActive();
    });

    document.querySelectorAll('input, select').forEach(input => {
      input.addEventListener('input', drawActive);
      input.addEventListener('change', drawActive);
    });
    // 通用情境按鈕：data-set='{"控制項 id": 值, …}'，依序設定並觸發各控制項自己的事件
    document.addEventListener('click', event => {
      const button = event.target.closest('button[data-set]');
      if (!button) return;
      let values;
      try { values = JSON.parse(button.dataset.set); } catch { return; }
      for (const [id, value] of Object.entries(values)) {
        const control = $(id);
        if (!control) continue;
        control.value = value;
        control.dispatchEvent(new Event('input', { bubbles: true }));
        control.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    $('wave2d-canvas').addEventListener('pointerdown', event => {
      const rect = event.currentTarget.getBoundingClientRect();
      wave2dProbe.x = (event.clientX - rect.left) / rect.width;
      wave2dProbe.y = (event.clientY - rect.top) / rect.height;
      drawActive();
    });
    function setFilmMode(mode) {
      filmLightMode = mode;
      document.querySelectorAll('.film-mode').forEach(choice => {
        const selected = choice.dataset.filmMode === filmLightMode;
        choice.classList.toggle('active', selected);
        choice.setAttribute('aria-pressed', String(selected));
      });
      drawActive();
    }
    document.querySelectorAll('.film-mode').forEach(button => button.addEventListener('click', () => {
      setFilmMode(button.dataset.filmMode);
    }));
    document.querySelectorAll('.film-phase-jump').forEach(button => button.addEventListener('click', () => {
      const nFilm = number('film-n');
      const nSubstrate = number('film-substrate');
      const lambda = number('film-wavelength');
      const angle = number('film-angle') * Math.PI / 180;
      const result = thinFilmResult(lambda, nFilm, nSubstrate, angle);
      if (Math.abs(result.r01 * result.r12) < 1e-8) return;
      const period = lambda / (2 * nFilm * result.cosFilm);
      const sameSign = result.r01 * result.r12 > 0;
      const constructive = button.dataset.filmPhase === 'constructive';
      const offset = constructive === sameSign ? 0 : .5;
      let nearest = null;
      for (let order = 0; order <= Math.ceil(900 / period); order += 1) {
        const thickness = (order + offset) * period;
        if (thickness < .01 || thickness > 900) continue;
        if (nearest === null || Math.abs(thickness - number('film-thickness')) < Math.abs(nearest - number('film-thickness'))) nearest = thickness;
      }
      if (nearest !== null) {
        $('film-thickness').value = nearest.toFixed(2);
        drawActive();
      }
    }));

    document.querySelectorAll('.ref-preset').forEach(button => {
      button.addEventListener('click', () => {
        $('ref-n1').value = button.dataset.n1;
        $('ref-n2').value = button.dataset.n2;
        $('ref-angle').value = button.dataset.angle;
        time = 0;
        last = performance.now();
        drawActive();
      });
    });

    document.querySelectorAll('.scatter-preset').forEach(button => {
      button.addEventListener('click', () => {
        setScatterScene(button.dataset.scene || 'daylight');
        if (button.dataset.scene === 'daylight') {
          activeScatterProcess = 'observer';
          document.querySelectorAll('.scatter-process').forEach(choice => {
            const selected = choice.dataset.scatterProcess === activeScatterProcess;
            choice.classList.toggle('active', selected);
            choice.setAttribute('aria-pressed', String(selected));
          });
        }
        $('scatter-elevation').value = button.dataset.elevation;
        $('scatter-density').value = button.dataset.density;
        $('scatter-turbulence').value = button.dataset.turbulence || '1';
        $('scatter-type').value = button.dataset.type;
        time = 0;
        last = performance.now();
        drawActive();
      });
    });
    document.querySelectorAll('.scatter-process').forEach(button => button.addEventListener('click', () => {
      activeScatterProcess = button.dataset.scatterProcess;
      document.querySelectorAll('.scatter-process').forEach(choice => {
        const selected = choice === button;
        choice.classList.toggle('active', selected);
        choice.setAttribute('aria-pressed', String(selected));
      });
      time = 0;
      drawActive();
    }));

    $('brewster-jump').addEventListener('click', () => {
      $('brewster-incidence').value = (Math.atan(number('brewster-n2') / number('brewster-n1')) * 180 / Math.PI).toFixed(1);
      drawActive();
    });
    [['brewster-water', 1.33], ['brewster-glass', 1.5]].forEach(([id, n]) => {
      $(id).addEventListener('click', () => {
        $('brewster-n1').value = '1';
        $('brewster-n2').value = String(n);
        $('brewster-incidence').value = (Math.atan(n) * 180 / Math.PI).toFixed(1);
        drawActive();
      });
    });
    $('film-coating').addEventListener('click', () => {
      $('film-n').value = '1.23';
      $('film-substrate').value = '1.52';
      $('film-thickness').value = '112';
      $('film-wavelength').value = '550';
      $('film-angle').value = '0';
      drawActive();
    });
    $('film-bubble').addEventListener('click', () => {
      $('film-n').value = '1.33';
      $('film-substrate').value = '1';
      $('film-thickness').value = '300';
      $('film-wavelength').value = '550';
      $('film-angle').value = '25';
      drawActive();
    });
    $('film-green-suppressed').addEventListener('click', () => {
      $('film-n').value = '1.23';
      $('film-substrate').value = '1.52';
      $('film-thickness').value = '112';
      $('film-wavelength').value = '550';
      $('film-angle').value = '0';
      setFilmMode('white');
    });

    let draggingMirrorRay = false;

    function setMirrorRayHeightFromPointer(event) {
      if (
        activeModule !== 'optics' ||
        activeOptics !== 'mirror' ||
        mirrorLesson !== 'parallel' ||
        mirrorParallelMode !== 'single'
      ) return;
      const canvas = $('mirror-canvas');
      const rect = canvas.getBoundingClientRect();
      const type = $('mirror-type').value;
      const axis = rect.height * 0.53;
      let heightScale = rect.height * 0.34;
      if (type !== 'plane') {
        const pad = 42;
        const mirrorX = type === 'convex' ? rect.width * 0.43 : rect.width * 0.72;
        const availableRadius = type === 'convex'
          ? (rect.width - pad - mirrorX) / 2.08
          : (mirrorX - pad) / 2.08;
        heightScale = Math.max(52, Math.min(rect.height * 0.31, availableRadius));
      }
      const ratio = Math.max(-0.62, Math.min(0.62, (event.clientY - rect.top - axis) / heightScale));
      $('mirror-ray-height').value = ratio.toFixed(2);
      drawActive();
    }

    $('mirror-canvas').addEventListener('pointerdown', event => {
      if (!event.currentTarget.classList.contains('ray-draggable')) return;
      draggingMirrorRay = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setMirrorRayHeightFromPointer(event);
    });

    $('mirror-canvas').addEventListener('pointermove', event => {
      if (!draggingMirrorRay) return;
      setMirrorRayHeightFromPointer(event);
    });

    $('mirror-canvas').addEventListener('pointerup', event => {
      draggingMirrorRay = false;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    });

    $('mirror-canvas').addEventListener('pointercancel', () => {
      draggingMirrorRay = false;
    });

    let reflectionPointer = null;
    $('reflection-canvas').addEventListener('pointerdown', event => {
      if (activeModule !== 'optics' || activeOptics !== 'reflection') return;
      draggingReflection = true;
      reflectionPointer = { x: event.clientX, y: event.clientY };
      event.currentTarget.classList.add('dragging');
      event.currentTarget.setPointerCapture(event.pointerId);
    });
    $('reflection-canvas').addEventListener('pointermove', event => {
      if (!draggingReflection || !reflectionPointer) return;
      reflectionOffset.x += event.clientX - reflectionPointer.x;
      reflectionOffset.y += event.clientY - reflectionPointer.y;
      reflectionPointer = { x: event.clientX, y: event.clientY };
      drawActive();
    });
    function finishReflectionDrag(event) {
      draggingReflection = false;
      reflectionPointer = null;
      $('reflection-canvas').classList.remove('dragging');
      if (event && event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
    $('reflection-canvas').addEventListener('pointerup', finishReflectionDrag);
    $('reflection-canvas').addEventListener('pointercancel', finishReflectionDrag);
    $('reflection-reset-position').addEventListener('click', () => {
      reflectionOffset.x = 0;
      reflectionOffset.y = 0;
      drawActive();
    });

    $('retro-planet').addEventListener('change', () => {
      const planet = retroPlanets[$('retro-planet').value];
      $('retro-phase').value = '0';
      $('retro-history').value = planet.type === 'inner' ? (planet.name === '水星' ? '.30' : '.55') : '.80';
      time = 0;
      last = performance.now();
      drawActive();
    });

    $('retro-orbit-model').addEventListener('change', () => {
      time = 0;
      last = performance.now();
      drawActive();
    });

    $('retro-jump').addEventListener('click', () => {
      $('retro-phase').value = '0';
      time = 0;
      last = performance.now();
      drawActive();
    });

    $('global-play').addEventListener('click', () => {
      running = !running;
      if (running && activeModule === 'electromagnetism' && activeElectromagnetism === 'motor') clearMotorPhasePreset();
      if (running && activeModule === 'electromagnetism' && activeElectromagnetism === 'generator') {
        document.querySelectorAll('.gen-phase-jump').forEach(button => {
          button.classList.remove('active');
          button.setAttribute('aria-pressed', 'false');
        });
      }
      $('global-play').textContent = running ? '暫停' : '播放';
      last = performance.now();
      drawActive();
    });

    $('global-reset').addEventListener('click', () => {
      time = 0;
      if (pluginLabs[activeModule]?.reset) pluginLabs[activeModule].reset(simApi);
      if (activeModule === 'optics' && activeOptics === 'camera' && cameraTracking) {
        cameraTrackPhase = 0;
        $('camera-object').value = '5';
        $('camera-focus').value = '50.5';
        $('camera-aperture').value = '22';
      }
      if (activeModule === 'electromagnetism' && activeElectromagnetism === 'generator') {
        generatorAngle = Math.PI / 2;
        document.querySelectorAll('.gen-phase-jump').forEach(button => {
          button.classList.remove('active');
          button.setAttribute('aria-pressed', 'false');
        });
      }
      if (activeModule === 'electromagnetism' && activeElectromagnetism === 'motor') {
        Object.assign(motorDynamics, { angle: .20, omega: 0, current: number('motor-voltage') / 3.6 });
        clearMotorPhasePreset();
      }
      last = performance.now();
      drawActive();
    });

    document.querySelectorAll('.plot-wrap').forEach(stage => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'stage-expand';
      const expandIcons = { open: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" style="vertical-align:middle"><path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg>', close: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" style="vertical-align:middle"><path d="M4 4l12 12M16 4L4 16" fill="none" stroke="currentColor" stroke-width="2"/></svg>' };
      button.innerHTML = expandIcons.open;
      button.dataset.iconOpen = expandIcons.open;
      button.dataset.iconClose = expandIcons.close;
      button.title = '全螢幕';
      button.setAttribute('aria-label', '放大目前實驗畫面（全螢幕）');
      button.addEventListener('click', () => {
        if (document.fullscreenElement === stage) document.exitFullscreen();
        else stage.requestFullscreen();
      });
      stage.appendChild(button);
    });
    document.addEventListener('fullscreenchange', () => {
      document.querySelectorAll('.stage-expand[data-icon-open]').forEach(button => {
        const full = button.parentElement === document.fullscreenElement;
        button.innerHTML = full ? button.dataset.iconClose : button.dataset.iconOpen;
        button.title = full ? '離開全螢幕' : '全螢幕';
      });
      requestAnimationFrame(drawActive);
    });

    window.addEventListener('resize', drawActive);
    for (const plugin of Object.values(pluginLabs)) {
      try { plugin.init?.(simApi); } catch (error) { console.error(error); }
    }

    $('skater-out').addEventListener('click', () => { $('skater-arms').value = '100'; drawActive(); });
    $('skater-in').addEventListener('click', () => { $('skater-arms').value = '0'; drawActive(); });
    function syncEyeCases() {
      document.querySelectorAll('.eye-case').forEach(button => {
        const active = button.dataset.eyeCondition === $('eye-condition').value && button.dataset.eyeCorrection === $('eye-correction').value;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
      });
    }
    document.querySelectorAll('.eye-case').forEach(button => {
      button.addEventListener('click', () => {
        $('eye-condition').value = button.dataset.eyeCondition;
        $('eye-correction').value = button.dataset.eyeCorrection;
        $('eye-object-distance').value = '200';
        $('eye-accommodation').value = '0';
        syncEyeCases();
        drawActive();
      });
    });
    for (const id of ['eye-condition', 'eye-correction']) $(id).addEventListener('change', syncEyeCases);
    $('camera-autofocus').addEventListener('click', () => {
      stopCameraTracking();
      const objectMm = number('camera-object') * 1000;
      $('camera-focus').value = String(Math.round(10 * 50 * objectMm / (objectMm - 50)) / 10);
      $('camera-aperture').value = String(Math.round(12 + 10 * Math.min(1, number('camera-object') / 5)));
      drawActive();
    });
    function stopCameraTracking() {
      cameraTracking = false;
      $('camera-track').classList.remove('active');
      $('camera-track').setAttribute('aria-pressed', 'false');
      $('camera-track').textContent = '播放追蹤對焦';
    }
    $('camera-track').addEventListener('click', () => {
      cameraTracking = !cameraTracking;
      $('camera-track').classList.toggle('active', cameraTracking);
      $('camera-track').setAttribute('aria-pressed', String(cameraTracking));
      $('camera-track').textContent = cameraTracking ? '停止追蹤對焦' : '播放追蹤對焦';
      if (cameraTracking) {
        const distanceFraction = (number('camera-object') - 1.4) / 3.6;
        cameraTrackPhase = Math.acos(Math.max(-1, Math.min(1, 2 * distanceFraction - 1)));
        running = true;
        $('global-play').textContent = '暫停';
      }
      last = performance.now();
      drawActive();
    });
    for (const id of ['camera-object', 'camera-focus']) $(id).addEventListener('input', stopCameraTracking);
    $('camera-far').addEventListener('click', () => { stopCameraTracking(); $('camera-object').value = '5'; drawActive(); });
    $('camera-near').addEventListener('click', () => { stopCameraTracking(); $('camera-object').value = '0.35'; drawActive(); });

    // 三維立體圖（約 525 KB）只有馬達、發電機會用到：第一次需要時才下載
    let emThreeState = 'idle'; // idle | loading | failed
    let emThreeFailedAt = 0;
    function ensureEmThree() {
      if (window.emThree || emThreeState === 'loading') return;
      if (emThreeState === 'failed' && performance.now() - emThreeFailedAt < 10000) return;
      emThreeState = 'loading';
      const script = document.createElement('script');
      script.src = 'vendor/em-three.bundle.js';
      script.onload = () => { emThreeState = 'idle'; lastInteraction = performance.now(); drawActive(); };
      script.onerror = () => { emThreeState = 'failed'; emThreeFailedAt = performance.now(); script.remove(); };
      document.body.appendChild(script);
    }

    function drawStateKey() {
      return [activeModule, activeOptics, activeMechanics, activeElectromagnetism, activeLight].join(':');
    }

    function clearDrawError() {
      failedDrawKey = null;
      document.querySelectorAll('.lab-error').forEach(node => node.remove());
    }

    function safeDraw() {
      const key = drawStateKey();
      if (key === failedDrawKey) return;
      try {
        drawActive();
      } catch (error) {
        failedDrawKey = key;
        console.error(`實驗畫面發生錯誤（${key}）`, error);
        const panel = document.getElementById(`panel-${activeModule}`);
        if (panel && !panel.querySelector('.lab-error')) {
          const note = document.createElement('p');
          note.className = 'lab-error';
          note.setAttribute('role', 'alert');
          note.textContent = '這個實驗的畫面發生錯誤，已暫停更新。調整參數或重新整理頁面再試一次；其他實驗不受影響。';
          panel.prepend(note);
        }
      }
    }

    function markInteraction(event) {
      lastInteraction = performance.now();
      if (failedDrawKey && (event.type === 'input' || event.type === 'change')) clearDrawError();
    }
    for (const type of ['input', 'change', 'pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown']) {
      document.addEventListener(type, markInteraction, { capture: true, passive: true });
    }
    window.addEventListener('resize', markInteraction);
    if (document.fonts) document.fonts.addEventListener('loadingdone', markInteraction);

    function frame(now) {
      requestAnimationFrame(frame);
      const elapsed = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (siteViewName !== 'lab') return; // 總覽頁：畫面上沒有實驗，不用畫
      if (activeModule === 'mechanics' && activeMechanics === 'skater') {
        skaterArmCurrent += (number('skater-arms') / 100 - skaterArmCurrent) * Math.min(1, elapsed * 3.5);
      }
      if (running) {
        const scaled = elapsed * playback();
        time += scaled;
        if (activeModule === 'electromagnetism' && activeElectromagnetism === 'generator') {
          generatorAngle += 2 * Math.PI * number('gen-rpm') / 60 * scaled;
        }
        if (activeModule === 'optics' && activeOptics === 'camera' && cameraTracking) {
          cameraTrackPhase += scaled * 2;
          const distance = 1.4 + 3.6 * (1 + Math.cos(cameraTrackPhase)) / 2;
          $('camera-object').value = String(distance);
          const objectMm = number('camera-object') * 1000;
          $('camera-focus').value = String(Math.round(10 * 50 * objectMm / (objectMm - 50)) / 10);
          $('camera-aperture').value = String(Math.round(12 + 10 * Math.min(1, distance / 5)));
        }
        if (activeModule === 'electromagnetism' && activeElectromagnetism === 'bell') advanceBell(scaled);
        if (activeModule === 'electromagnetism' && activeElectromagnetism === 'motor') advanceMotor(scaled);
        if (activeModule === 'mechanics' && activeMechanics === 'skater') {
          const extension = skaterArmCurrent;
          skaterPhase += scaled * 3.6 / (.65 + 1.35 * extension * extension);
        }
      }
      const liveClock = activeModule === 'optics' && activeOptics === 'reflection' && $('reflection-style').value === 'clock';
      if (!running && now - lastInteraction > PAUSED_REDRAW_MS && !liveClock) return; // 暫停且沒有操作：畫面不會變
      safeDraw();
    }

    if (location.hash.startsWith('#lab=')) navigateLab(location.hash.slice(5), false);
    else if (location.hash === '#chemistry') openSubject('chemistry');
      else setSiteView('catalog', false);
    drawActive();
    requestAnimationFrame(frame);
