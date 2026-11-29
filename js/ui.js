/* HARMONIALUX · js/ui.js — DOM-HUD и aria-live.
   HUD не рисуется в canvas: это отдельный слой поверх сцены.
   UI только читает state и вызывает публичные действия game.js. */

const UI = (function () {
  const els = {};
  const prev = {
    key: null,
    chord: null,
    note: null,
    fn: null,
    buffer: null,
    charge: null,
    progress: null,
    score: null,
    pads: null,
    muted: null,
    paused: null
  };
  const HINT_MAP = 'клик по звезде · W/E → F — фраза · MIDI: первый аккорд — цель · T — поток · H — тихий HUD';
  const HINT_FLOW = 'поток · играй свободно · свет сам течёт к звезде · T — карта · H — тихий HUD';
  let ready = false;
  let statusText = '';
  let flashTimer = 0;
  let mode = 'map';
  let quiet = false;
  let holdQuiet = false;
  let quietTimer = 0;

  function L(text) {
    return typeof I18N !== 'undefined' && I18N ? I18N.text(text) : text;
  }

  function baseHint() {
    return L(mode === 'flow' ? HINT_FLOW : HINT_MAP);
  }

  function setText(name, el, value) {
    if (!el || prev[name] === value) return;
    prev[name] = value;
    el.textContent = value;
  }

  // Подписи кнопок зависят от лада выбранной звезды:
  // мажор ii/IV/V/vi/I, минор III/iv/V/VI/i.
  function refreshPads(star) {
    if (!star) return;
    const chords = chordsForStar(star);
    const notes = noteWindow(star);
    els.chordButtons.forEach(btn => {
      const code = btn.getAttribute('data-chord');
      const chord = chords.find(c => c.code === code);
      if (!chord) return;
      const value = btn.querySelector('.pad-value');
      if (value) value.textContent = chord.degree;
      btn.setAttribute('aria-label', L('Аккорд ' + chord.degree + ' — ' + chord.name));
      btn.title = chord.degree + ' · ' + chord.name;
    });
    els.noteButtons.forEach(btn => {
      const slot = Number(btn.getAttribute('data-note'));
      const note = notes[slot];
      if (!note) return;
      const name = noteLabel(note.name);
      const value = btn.querySelector('.pad-value');
      if (value) value.textContent = name;
      btn.setAttribute('aria-label', L('Нота ' + name));
      btn.title = L('ступень ' + note.degree + ' · ' + name);
    });
    prev.pads = star.id;
  }

  function init() {
    els.key = $('hud-key');
    els.chord = $('hud-chord');
    els.note = $('hud-note');
    els.fn = $('hud-function');
    els.buffer = $('hud-buffer');
    els.charge = $('hud-charge');
    els.progress = $('hud-progress');
    els.score = $('hud-score');
    els.status = $('hud-status');
    els.mute = $('btn-mute');
    els.pause = $('btn-pause');
    els.muteLabel = $('btn-mute-label');
    els.pauseLabel = $('btn-pause-label');
    els.final = $('final');
    els.finalScore = $('final-score');
    els.finalTime = $('final-time');
    els.finalContinue = $('btn-continue');
    els.mode = $('btn-mode');
    els.modeLabel = $('btn-mode-label');
    els.appSub = $('app-sub');
    els.chargeLabel = $('hud-charge-label');
    els.chordButtons = Array.prototype.slice.call(document.querySelectorAll('[data-chord]'));
    els.noteButtons = Array.prototype.slice.call(document.querySelectorAll('[data-note]'));

    els.chordButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.init();
        pressChord(btn.getAttribute('data-chord'));
      });
    });
    els.noteButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        AudioEngine.init();
        pressNote(Number(btn.getAttribute('data-note')));
      });
    });
    if (els.mute) {
      els.mute.addEventListener('click', () => {
        AudioEngine.init();
        toggleMute();
      });
    }
    if (els.pause) {
      els.pause.addEventListener('click', () => togglePause());
    }
    // Финальный экран не блокирует игру: «продолжить» просто закрывает его.
    if (els.finalContinue) {
      els.finalContinue.addEventListener('click', () => {
        AudioEngine.init();
        hideFinal();
      });
    }
    if (els.final) els.final.hidden = true;
    if (els.mode) {
      els.mode.addEventListener('click', () => {
        AudioEngine.init();
        if (typeof toggleGameMode === 'function') toggleGameMode();
      });
    }
    // Любое движение/нажатие возвращает HUD; в потоке он снова прячется
    // через CFG.flow.quietHideMs. Ручное H имеет приоритет до следующего H.
    window.addEventListener('pointermove', poke, { passive: true });
    window.addEventListener('pointerdown', poke, { passive: true });
    window.addEventListener('keydown', event => {
      // H сам управляет видимостью: не даём poke() «съесть» переключение.
      if (event && event.code === 'KeyH') return;
      poke();
    });
    // Tab по невидимым кнопкам возвращает HUD, чтобы фокус не потерялся.
    window.addEventListener('focusin', poke);

    ready = true;
    setMode(state.mode, { silent: true });
    if (els.status) {
      statusText = baseHint();
      els.status.textContent = statusText;
    }
    refreshPads(currentStar());
    paint(state);
  }

  // Подпись фразы: фактические шаги и ожидаемая тоника в конце.
  function phraseLabel(gameState) {
    const phrase = gameState && gameState.phrase
      ? gameState.phrase
      : { steps: [] };
    const steps = phrase.steps || [];
    const min = CFG.phrase.minSteps;
    const path = steps.map(step => step.fn).join(' → ');
    if (!steps.length) return '… → T · 0 / ' + min;
    if (steps.length >= min) return path + ' → [T]';
    return path + ' → T · ' + steps.length + ' / ' + min;
  }

  // ===== Режим и тихий HUD =====
  function setQuiet(flag) {
    quiet = !!flag;
    document.body.classList.toggle('quiet', quiet);
  }

  function clearQuietTimer() {
    if (!quietTimer) return;
    window.clearTimeout(quietTimer);
    quietTimer = 0;
  }

  function scheduleQuiet() {
    clearQuietTimer();
    if (mode !== 'flow' || holdQuiet) return;
    quietTimer = window.setTimeout(() => {
      quietTimer = 0;
      if (mode === 'flow' && !holdQuiet) setQuiet(true);
    }, CFG.flow.quietHideMs);
  }

  // Возврат HUD после движения/нажатия. MIDI-события сюда не попадают:
  // во время игры на контроллере интерфейс остаётся тихим.
  function poke() {
    if (holdQuiet) return;
    if (quiet) setQuiet(false);
    if (mode === 'flow') scheduleQuiet();
  }

  function toggleQuiet() {
    if (quiet) {
      holdQuiet = false;
      setQuiet(false);
      if (mode === 'flow') scheduleQuiet();
      announce('интерфейс виден');
    } else {
      holdQuiet = true;
      clearQuietTimer();
      setQuiet(true);
      announce('тихий интерфейс · H — вернуть');
    }
  }

  function setMode(next, options) {
    mode = next === 'flow' ? 'flow' : 'map';
    holdQuiet = false;
    clearQuietTimer();
    document.body.classList.toggle('flow-mode', mode === 'flow');
    if (els.mode) {
      els.mode.setAttribute('aria-pressed', mode === 'flow' ? 'true' : 'false');
      els.mode.title = L(mode === 'flow'
        ? 'Поток: свободная гармония · нажмите для карты'
        : 'Карта: фраза 2 шага → T · нажмите для потока');
    }
    if (els.modeLabel) {
      els.modeLabel.textContent = L(mode === 'flow' ? 'режим: поток' : 'режим: карта');
    }
    if (els.appSub) {
      els.appSub.textContent = L(mode === 'flow'
        ? 'два кольца · свободная гармония · созвездие отвечает'
        : 'два кольца · 24 тональности · фраза 2 шага → T');
    }
    if (els.chargeLabel) {
      els.chargeLabel.textContent = L(mode === 'flow' ? 'резонанс' : 'заряд');
    }
    if (mode === 'flow') {
      scheduleQuiet();
    } else {
      setQuiet(false);
    }
    if (!(options && options.silent)) announce(baseHint());
  }

  // Вызывается каждый кадр, но пишет в DOM только при изменении значений.
  function paint(gameState) {
    if (!ready || !gameState) return;
    const star = currentStar();
    setText('key', els.key, describeStar(star).key);
    setText('chord', els.chord, gameState.lastChord
      ? gameState.lastChord.degree + ' · ' + gameState.lastChord.name
      : '—');
    setText('note', els.note, gameState.lastNote ? noteLabel(gameState.lastNote.name) : '—');
    setText('fn', els.fn, phraseLabel(gameState));
    setText('buffer', els.buffer, gameState.buffer + ' / ' + CFG.bufferMax);
    setText('charge', els.charge,
      Math.round(star.charge || 0) + ' / ' + CFG.captureCost);
    setText('progress', els.progress,
      gameState.captured + ' / ' + gameState.stars.length);
    setText('score', els.score, String(gameState.score));

    if (prev.pads !== star.id) refreshPads(star);

    if (prev.muted !== gameState.muted) {
      prev.muted = gameState.muted;
      if (els.mute) els.mute.setAttribute('aria-pressed', gameState.muted ? 'true' : 'false');
      if (els.muteLabel) els.muteLabel.textContent = L(gameState.muted ? 'звук выкл' : 'звук вкл');
    }
    if (prev.paused !== gameState.paused) {
      prev.paused = gameState.paused;
      if (els.pause) els.pause.setAttribute('aria-pressed', gameState.paused ? 'true' : 'false');
      if (els.pauseLabel) els.pauseLabel.textContent = L(gameState.paused ? 'продолжить' : 'пауза');
    }
  }

  // aria-live: одинаковый текст повторно не пишем.
  function announce(text) {
    if (!text) return;
    const localized = L(text);
    if (flashTimer) {
      window.clearTimeout(flashTimer);
      flashTimer = 0;
    }
    if (statusText === localized) return;
    statusText = localized;
    if (els.status) els.status.textContent = localized;
  }

  // Короткое сообщение на 1.5 с, затем возвращается базовая подсказка.
  // Таймер перезапускается даже для повторного текста: иначе подсказка
  // могла остаться на экране навсегда после одинаковой ошибки дважды.
  function flash(text, ms) {
    if (!text) return;
    announce(text);
    if (flashTimer) window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => {
      flashTimer = 0;
      announce(baseHint());
    }, ms || 1500);
  }

  function formatTime(ms) {
    const total = Math.max(0, Math.round((ms || 0) / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
  }

  // Спокойный финальный экран: 24 / 24, счёт, время, свободная игра.
  function showFinal(gameState) {
    if (!gameState || !els.final) return;
    // D023: в потоке нет финала. 24-я звезда — не экран, а завершение
    // созвездия; игрок продолжает импровизировать.
    if (gameState.mode === 'flow') return;
    if (els.finalScore) els.finalScore.textContent = String(gameState.score);
    if (els.finalTime) els.finalTime.textContent = formatTime(gameState.elapsedMs);
    els.final.hidden = false;
    if (els.finalContinue && typeof els.finalContinue.focus === 'function') {
      try {
        els.finalContinue.focus({ preventScroll: true });
      } catch (err) {
        els.finalContinue.focus();
      }
    }
    announce('все 24 звезды захвачены · счёт ' + gameState.score +
      ' · время ' + formatTime(gameState.elapsedMs));
  }

  function hideFinal() {
    if (!els.final || els.final.hidden) return false;
    els.final.hidden = true;
    return true;
  }

  function isFinalOpen() {
    return !!(els.final && !els.final.hidden);
  }

  return {
    init,
    paint,
    announce,
    flash,
    showFinal,
    hideFinal,
    isFinalOpen,
    phraseLabel,
    setMode,
    poke,
    toggleQuiet,
    isQuiet() {
      return quiet;
    },
    isReady() {
      return ready;
    }
  };
})();
