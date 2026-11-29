/* HARMONIALUX · js/main.js — точка входа: единственный requestAnimationFrame.
   Порядок boot: state → сцена → HUD → ввод → rAF (как в docs/CLINE_TASK.md §10).
   AudioContext здесь не создаётся: только первый жест в input.js/UI.init.
   Скрытая вкладка: rAF отменяется, звук ставится на паузу, прогресс не трогаем. */

const LOOP = { last: 0, raf: 0, dt: 0 };
const ERROR_HINT = ' · обновите страницу; подробности в консоли браузера';

// Ошибка не должна оставлять пользователя с пустым canvas.
function showError(message) {
  const text = message || 'неизвестная ошибка';
  console.error('HARMONIALUX:', text);
  const status = $('hud-status');
  if (status) {
    const line = 'ошибка: ' + text + ERROR_HINT;
    status.textContent = typeof I18N !== 'undefined' && I18N ? I18N.text(line) : line;
  }
}

function frame(now) {
  // dt ограничен CFG.scene.maxDt: скачок вкладки не телепортирует рой.
  const dt = LOOP.last ? Math.min((now - LOOP.last) / 1000, CFG.scene.maxDt) : 0;
  LOOP.last = now;
  LOOP.dt = dt;
  updateGame(dt);
  Scene.draw(state, now);
  UI.paint(state);
  LOOP.raf = window.requestAnimationFrame(frame);
}

function boot() {
  const canvas = $('scene');
  if (!canvas) {
    showError('canvas #scene не найден');
    return;
  }

  try {
    // Язык и нотация до первого HUD: ?lang=en даёт C-D-E и английские
    // подписи, не трогая правила игры и данные COMBOLIST.
    if (typeof I18N !== 'undefined' && I18N && typeof I18N.init === 'function') {
      I18N.init();
    }
    newGame();
    Scene.init(canvas);
    UI.init();
    initInput(canvas);
    if (typeof Midi !== 'undefined' && Midi && typeof Midi.init === 'function') {
      Midi.init();
    }
  } catch (err) {
    showError(err && err.message ? err.message : 'не удалось запустить игру');
    return;
  }

  window.addEventListener('error', event => {
    showError(event && event.message ? event.message : 'ошибка скрипта');
  });
  window.addEventListener('unhandledrejection', event => {
    const reason = event && event.reason;
    showError(reason && reason.message ? reason.message : 'необработанная ошибка');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      // Удержанные MIDI-ноты не должны «залипнуть» после возврата во вкладку.
      if (typeof Midi !== 'undefined' && Midi && typeof Midi.panic === 'function') {
        Midi.panic();
      }
      AudioEngine.suspend();
      if (LOOP.raf) {
        window.cancelAnimationFrame(LOOP.raf);
        LOOP.raf = 0;
      }
    } else if (!LOOP.raf) {
      AudioEngine.resume();
      LOOP.last = 0;
      LOOP.raf = window.requestAnimationFrame(frame);
    }
  });

  LOOP.raf = window.requestAnimationFrame(frame);

  // Отладочная ручка: консоль браузера, плейтест и проверка правил Task 2.
  // dissonance() здесь потому, что пэд v1 диатонический: хроматика
  // появится вместе с MIDI, а правило нужно проверять уже сейчас.
  window.HARMONIALUX = {
    version: '0.4.0',
    state,
    Scene,
    UI,
    I18N,
    AudioEngine,
    Midi,
    newGame,
    selectStar,
    setGameMode,
    toggleGameMode,
    getGameMode,
    pressChord,
    pressNote,
    pressMidiNote,
    pressMidiChord,
    releaseMidiNote,
    releaseAllMidiNotes,
    starForTriad,
    triadOf,
    tension,
    dissonance,
    launchSwarm,
    updateGame,
    get dt() {
      return LOOP.dt;
    }
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
