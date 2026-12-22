// 全站共用的操作強化（在 sim.js 之後載入，不需要改各實驗）：
//   滑桿微調鈕與雙擊還原、控制區欄數、上一個／下一個實驗、投影模式（全螢幕保留控制項）、鍵盤快速鍵、分類主題色。
(() => {
  const $ = id => document.getElementById(id), content = document.querySelector('.content'), topbar = document.querySelector('.topbar');
  const fire = (el, ...types) => types.forEach(type => el.dispatchEvent(new Event(type, { bubbles: true })));
  const visible = el => el.getClientRects().length > 0;

  // ── 滑桿：兩側加「−／＋」每按一次動一格，按住連續調整；雙擊滑桿回到預設值 ──
  function nudge(input, direction, times = 1) {
    const before = input.value;
    if (direction > 0) input.stepUp(times); else input.stepDown(times);
    if (input.value !== before) fire(input, 'input');
  }
  function stepper(input, direction) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slider-step';
    button.textContent = direction > 0 ? '＋' : '−';
    const name = (input.closest('.control')?.querySelector('label')?.textContent || '數值').split('：')[0].trim();
    button.setAttribute('aria-label', `${name}${direction > 0 ? '增加' : '減少'}一格`);
    button.title = `${direction > 0 ? '增加' : '減少'}一格（按住可連續調整）`;
    let timer = 0, count = 0, held = false;
    const stop = () => { clearTimeout(timer); timer = 0; if (held) { held = false; fire(input, 'change'); } };
    const run = () => {
      if (input.disabled || !visible(button)) return stop();
      // 按越久一次跳越多格，最多約 3 秒走完整段
      const span = (Number(input.max) - Number(input.min)) / (Number(input.step) || 1);
      nudge(input, direction, count < 12 ? 1 : Math.max(1, Math.round(span / 60)));
      count += 1;
      timer = setTimeout(run, count === 1 ? 380 : 55);
    };
    button.addEventListener('pointerdown', event => {
      if (event.button) return;
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      count = 0; held = true; run();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) button.addEventListener(type, stop);
    button.addEventListener('contextmenu', event => event.preventDefault());
    // 鍵盤操作（Enter／空白鍵）只會觸發 click，且 detail 為 0
    button.addEventListener('click', event => { if (event.detail === 0) { nudge(input, direction); fire(input, 'change'); } });
    return button;
  }
  document.querySelectorAll('.control input[type="range"]').forEach(input => {
    const reset = input.value;
    input.addEventListener('dblclick', () => { input.value = reset; fire(input, 'input', 'change'); });
    if (!input.title) input.title = '雙擊回到預設值';
    if (input.parentElement.querySelector('button')) return; // 實驗自己已有微調鈕
    const row = document.createElement('div');
    row.className = 'slider-row';
    input.replaceWith(row);
    row.append(stepper(input, -1), input, stepper(input, 1));
  });

  // ── 控制區欄數：依目前看得到的控制項數量排整齊，最後一列不會只剩一格 ──
  const COLUMNS = { 1: 2, 2: 2, 3: 3, 4: 4, 5: 5, 6: 3, 7: 4, 8: 4, 9: 5, 10: 5 };
  function layoutControls() {
    document.querySelectorAll('.controls').forEach(grid => {
      if (!visible(grid)) return;
      const count = [...grid.children].filter(visible).length;
      const columns = String(COLUMNS[count] || 4);
      if (grid.style.getPropertyValue('--cols') !== columns) grid.style.setProperty('--cols', columns);
    });
  }

  // ── 投影模式：整個實驗區放大，數據、按鈕和滑桿都留在畫面上 ──
  let stage = null;
  const isFull = () => content.classList.contains('sim-full');
  const stages = () => [...document.querySelectorAll('.plot-wrap, .em-stage')].filter(el => visible(el) && !el.parentElement.closest('.plot-wrap')); // 馬達的 3D 裝置沒有外框
  const resizable = wrap => !wrap.closest('.generator-apparatus');
  function fitStage() {
    if (!isFull()) return;
    if (!stage || !visible(stage)) {
      stage?.classList.remove('sim-stage');
      stage = stages()[0] || null;
      if (stage && resizable(stage)) stage.classList.add('sim-stage');
    }
    if (!stage?.classList.contains('sim-stage')) return;
    const canvas = stage.matches('.em-stage') ? stage : stage.querySelector('.em-stage, canvas');
    if (!canvas) return;
    content.style.removeProperty('--stage-height');
    const natural = canvas.offsetHeight, others = [...content.children].filter(visible).reduce((sum, el) => {
      const style = getComputedStyle(el); return sum + el.offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom);
    }, 0) - natural;
    // 至少保留 60% 的畫面高度給實驗；放不下時整頁可以捲動
    const height = Math.round(Math.max(Math.min(natural, 480), innerHeight * .6, innerHeight - others - 28));
    content.style.setProperty('--stage-height', `${height}px`);
  }
  function leaveFull() {
    content.classList.remove('sim-full', 'hide-controls');
    content.style.removeProperty('--stage-height');
    stage?.classList.remove('sim-stage'); stage = null;
    syncFull();
  }
  function enterFull(target) {
    const wrap = target || stages()[0];
    if (!wrap) return;
    stage = wrap;
    if (resizable(wrap)) wrap.classList.add('sim-stage');
    content.classList.add('sim-full');
    // iPhone 等不支援全螢幕 API 的裝置：退回成蓋滿視窗的版面
    const request = content.requestFullscreen?.();
    request?.catch?.(() => {});
    syncFull();
  }
  function toggleFull(target) {
    if (!isFull()) return enterFull(target);
    if (document.fullscreenElement === content) document.exitFullscreen(); else leaveFull();
  }
  function syncFull() {
    const full = isFull();
    document.documentElement.classList.toggle('sim-full-open', full);
    document.querySelectorAll('.stage-expand[data-icon-open]').forEach(button => {
      button.innerHTML = full ? button.dataset.iconClose : button.dataset.iconOpen;
      button.title = full ? '離開放大畫面（F）' : '放大畫面，保留控制項（F）';
    });
    hideButton.hidden = !full;
    hideButton.textContent = content.classList.contains('hide-controls') ? '顯示控制' : '隱藏控制';
    schedule();
    fire(window, 'resize');
  }
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.stage-expand[data-icon-open]'); // 3D 裝置自己的放大鈕不攔截
    if (!button) return;
    event.stopImmediatePropagation(); event.preventDefault();
    toggleFull(button.closest('.plot-wrap'));
  }, true);
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement === content) syncFull(); else if (!document.fullscreenElement && isFull()) leaveFull();
  });

  // ── 上方工具列：上一個／下一個實驗、隱藏控制 ──
  const makeButton = (text, title, onClick) => {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'nav-step'; button.textContent = text; button.title = title;
    button.setAttribute('aria-label', title); button.addEventListener('click', onClick);
    return button;
  };
  const select = $('lab-select'), order = Object.values(window.SIM_LABS || {}).flat().map(([id]) => id);
  function openLab(step) {
    const next = order[(order.indexOf(select.value) + step + order.length) % order.length];
    // 下拉選單只列出目前分類；跨分類時先補上選項，再走原本的切換流程
    if (![...select.options].some(option => option.value === next)) select.append(new Option(next, next));
    select.value = next;
    fire(select, 'change');
  }
  const row = document.createElement('div');
  row.className = 'lab-select-row';
  select.replaceWith(row);
  row.append(makeButton('‹', '上一個實驗（[ 鍵）', () => openLab(-1)), select, makeButton('›', '下一個實驗（] 鍵）', () => openLab(1)));
  const hideButton = document.createElement('button');
  hideButton.type = 'button'; hideButton.className = 'secondary hide-controls-button'; hideButton.hidden = true; hideButton.textContent = '隱藏控制';
  hideButton.addEventListener('click', () => { content.classList.toggle('hide-controls'); syncFull(); });
  topbar.querySelector('.actions').append(hideButton);
  $('global-play').title = '播放或暫停（空白鍵）';
  $('global-reset').title = '重設時間（R 鍵）';

  // ── 鍵盤快速鍵：空白鍵播放／暫停、R 重設、F 放大、[ ] 換實驗、Esc 離開放大 ──
  document.addEventListener('keydown', event => {
    if (topbar.hidden || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    const target = event.target;
    if (target.matches?.('select, textarea, [contenteditable], input:not([type="range"]):not([type="checkbox"])')) return;
    const key = event.key.toLowerCase();
    if (key === ' ') { if (target.matches?.('button, a, input[type="checkbox"], summary')) return; if (!event.repeat) $('global-play').click(); }
    else if (key === 'r' && !event.repeat) $('global-reset').click();
    else if (key === 'f' && !event.repeat) toggleFull();
    else if (key === '[') openLab(-1);
    else if (key === ']') openLab(1);
    else if (key === 'escape' && isFull() && !document.fullscreenElement) leaveFull();
    else return;
    event.preventDefault();
  });

  // ── 分類主題色 ──
  function paintCategory() {
    const tab = document.querySelector('.tab.active')?.dataset.category || '';
    if (content.dataset.category === tab) return;
    content.dataset.category = tab;
    // 手機上分類列可以左右捲動：讓目前分類留在看得到的位置
    const bar = topbar.querySelector('.tabs'), active = bar.querySelector('.tab.active');
    if (active && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = active.offsetLeft - (bar.clientWidth - active.offsetWidth) / 2;
  }

  // 任何會改變版面的操作之後，下一個畫格重新整理一次
  let queued = 0;
  function schedule() {
    if (queued) return;
    queued = requestAnimationFrame(() => { queued = 0; paintCategory(); layoutControls(); fitStage(); });
  }
  for (const type of ['click', 'change', 'input']) document.addEventListener(type, () => { schedule(); setTimeout(schedule, 80); });
  for (const type of ['resize', 'hashchange', 'load']) window.addEventListener(type, schedule);
  document.fonts?.ready.then(schedule);
  schedule(); setTimeout(schedule, 200);
})();
