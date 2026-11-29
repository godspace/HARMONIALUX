/* HARMONIALUX · js/input.js — физический ввод: клавиатура, мышь, тап, resize.
   Не содержит игровой логики: только вызовы публичных функций game.js.
   Первый pointerdown/keydown лениво создаёт AudioContext (init идемпотентен). */

function initInput(canvas) {
  if (!canvas) return;

  const chordCodes = { KeyQ: true, KeyW: true, KeyE: true, KeyR: true, KeyF: true };
  const noteSlots = { KeyJ: 0, KeyI: 1, KeyO: 2, KeyP: 3, BracketLeft: 4 };
  let lastNoteAt = 0;

  function pointOf(event) {
    const rect = canvas.getBoundingClientRect();
    const sx = rect.width ? canvas.clientWidth / rect.width : 1;
    const sy = rect.height ? canvas.clientHeight / rect.height : 1;
    return {
      x: (event.clientX - rect.left) * sx,
      y: (event.clientY - rect.top) * sy
    };
  }

  function onKeyDown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    const active = document.activeElement;
    const inButton = !!(active && active.tagName === 'BUTTON');
    // Space/Enter на кнопке активируют click — не дублируем действие.
    if (inButton && (code === 'Space' || code === 'Enter' || code === 'NumpadEnter')) return;

    if (code === 'Tab') {
      // Вне canvas не мешаем переводу фокуса на кнопки панели.
      if (active !== canvas) return;
      event.preventDefault();
      AudioEngine.init();
      selectStep(event.shiftKey ? -1 : 1);
      return;
    }

    AudioEngine.init();

    if (Object.prototype.hasOwnProperty.call(chordCodes, code)) {
      event.preventDefault();
      if (!event.repeat) pressChord(code);
      return;
    }
    if (Object.prototype.hasOwnProperty.call(noteSlots, code)) {
      event.preventDefault();
      // Удержание ноты добавляет свет, но не чаще CFG.noteHoldRepeatMs:
      // автоповтор ОС иначе заливает буфер за пару секунд.
      const now = performance.now();
      if (!event.repeat || now - lastNoteAt >= CFG.noteHoldRepeatMs) {
        lastNoteAt = now;
        pressNote(noteSlots[code]);
      }
      return;
    }

    switch (code) {
      case 'ArrowLeft':
        event.preventDefault();
        selectStep(-1);
        break;
      case 'ArrowRight':
        event.preventDefault();
        selectStep(1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        selectRing(1);
        break;
      case 'ArrowDown':
        event.preventDefault();
        selectRing(-1);
        break;
      case 'KeyT':
        event.preventDefault();
        if (!event.repeat && typeof toggleGameMode === 'function') toggleGameMode();
        break;
      case 'KeyH':
        event.preventDefault();
        if (!event.repeat && typeof UI !== 'undefined' && UI &&
            typeof UI.toggleQuiet === 'function') {
          UI.toggleQuiet();
        }
        break;
      case 'KeyM':
        event.preventDefault();
        if (!event.repeat) toggleMute();
        break;
      case 'Escape':
        event.preventDefault();
        if (event.repeat) break;
        // Сначала закрываем финальный экран, иначе — пауза без сброса прогресса.
        if (typeof UI !== 'undefined' && UI && typeof UI.isFinalOpen === 'function' && UI.isFinalOpen()) {
          UI.hideFinal();
          break;
        }
        togglePause();
        break;
      case 'Digit0':
        event.preventDefault();
        if (!event.repeat) newGame();
        break;
      default:
        break;
    }
  }

  function onPointerDown(event) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    AudioEngine.init();
    if (typeof canvas.focus === 'function') {
      try {
        canvas.focus({ preventScroll: true });
      } catch (err) {
        canvas.focus();
      }
    }
    const p = pointOf(event);
    const star = Scene.hitStar(p.x, p.y);
    if (star) selectStar(star.id);
    Scene.setHover(star ? star.id : null);
  }

  function onPointerMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    const p = pointOf(event);
    const star = Scene.hitStar(p.x, p.y);
    Scene.setHover(star ? star.id : null);
    canvas.style.cursor = star ? 'pointer' : 'default';
  }

  function onPointerEnd() {
    Scene.setHover(null);
  }

  // resize/orientationchange — здесь, а не в scene.js: Scene не вешает
  // глобальные слушатели. Debounce через rAF, плюс ResizeObserver для панели.
  let resizeQueued = false;
  function queueResize() {
    if (resizeQueued) return;
    resizeQueued = true;
    const run = () => {
      resizeQueued = false;
      Scene.resize();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
    else window.setTimeout(run, 16);
  }

  window.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerEnd);
  canvas.addEventListener('pointercancel', onPointerEnd);
  canvas.addEventListener('pointerleave', onPointerEnd);
  window.addEventListener('resize', queueResize);
  window.addEventListener('orientationchange', queueResize);
  if (typeof ResizeObserver === 'function') {
    try {
      const observer = new ResizeObserver(queueResize);
      observer.observe(canvas);
    } catch (err) {
      // Без ResizeObserver сцена всё равно обновится по window.resize.
    }
  }
}
