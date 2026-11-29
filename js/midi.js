/* HARMONIALUX · js/midi.js — Web MIDI: ноты и распознавание трезвучий.
   Модуль не знает state и не меняет правила игры: он только собирает
   noteOn/noteOff, ждёт короткую паузу и вызывает публичные
   pressMidiNote/pressMidiChord из game.js. Поэтому MIDI можно отключить
   или потерять без потери прогресса. */

const Midi = (function () {
  const held = new Map();       // midi note -> { note, pc, velocity }
  const sustained = new Set();  // ноты, отпущенные под sustain pedal
  const bound = {};             // id входа -> input, чтобы снять обработчик
  let access = null;
  let inputs = [];
  let selectedId = null;
  let settleTimer = 0;
  let lastChordKey = null;
  let chordLocked = false;
  let connected = false;
  let sustain = false;
  let lastError = null;
  let button = null;
  let label = null;

  function supported() {
    return typeof navigator !== 'undefined' &&
      typeof navigator.requestMIDIAccess === 'function';
  }

  function L(text) {
    return typeof I18N !== 'undefined' && I18N ? I18N.text(text) : text;
  }

  function tell(text, flash) {
    if (typeof UI !== 'undefined' && UI) {
      if (flash && typeof UI.flash === 'function') {
        UI.flash(text, 2600);
        return;
      }
      if (typeof UI.announce === 'function') {
        UI.announce(text);
        return;
      }
    }
    if (typeof console !== 'undefined') console.info('HARMONIALUX MIDI:', text);
  }

  function activeInput() {
    if (!inputs.length) return null;
    return inputs.find(input => input.id === selectedId) || inputs[0];
  }

  function deviceName() {
    const input = activeInput();
    return input && input.name ? input.name : '';
  }

  function paintButton() {
    if (!button) return;
    const name = deviceName();
    let text = 'MIDI: выкл';
    let pressed = 'false';
    let title = 'Подключить MIDI-клавиатуру';
    if (!supported()) {
      text = 'MIDI: нет API';
      title = 'Web MIDI не поддерживается этим браузером';
      button.disabled = true;
    } else if (access && connected) {
      text = 'MIDI: ' + (name || 'вкл');
      pressed = 'true';
      title = 'MIDI подключён: ' + (name || 'вход') + ' · нажмите, чтобы отключить';
    } else if (access) {
      text = 'MIDI: нет устройства';
      title = 'MIDI-доступ открыт, но вход не найден · нажмите, чтобы закрыть';
    } else if (lastError) {
      text = 'MIDI: ошибка';
      title = lastError;
    }
    const visible = L(text);
    if (label) label.textContent = visible;
    else button.textContent = visible;
    button.setAttribute('aria-pressed', pressed);
    button.title = L(title);
    if (supported()) button.disabled = false;
  }

  function callGame(name, args) {
    if (typeof window === 'undefined') return null;
    const fn = window[name];
    if (typeof fn !== 'function') {
      console.warn('HARMONIALUX MIDI: функция игры недоступна —', name);
      return null;
    }
    try {
      return fn.apply(null, args);
    } catch (err) {
      console.warn('HARMONIALUX MIDI: ошибка обработки', name, err);
      return null;
    }
  }

  // ===== Состояние нот =====

  function panic() {
    if (settleTimer) {
      window.clearTimeout(settleTimer);
      settleTimer = 0;
    }
    held.clear();
    sustained.clear();
    sustain = false;
    lastChordKey = null;
    chordLocked = false;
    // noteOff мог не прийти (потеря фокуса, CC123): гасим реальные голоса.
    callGame('releaseAllMidiNotes', []);
  }

  function setSustain(value) {
    const next = value >= 64;
    if (next === sustain) return;
    sustain = next;
    if (sustain) {
      tell('MIDI: sustain вкл');
      return;
    }
    const notes = Array.from(sustained);
    sustained.clear();
    notes.forEach(note => callGame('releaseMidiNote', [note]));
    tell('MIDI: sustain выкл');
  }

  function scheduleChord() {
    if (settleTimer) {
      window.clearTimeout(settleTimer);
      settleTimer = 0;
    }
    if (held.size < 3) return;
    const settle = CFG.midi && typeof CFG.midi.settleMs === 'number'
      ? CFG.midi.settleMs
      : 70;
    settleTimer = window.setTimeout(recognizeChord, settle);
  }

  function heldPcKey() {
    return Array.from(new Set(Array.from(held.values()).map(note => note.pc)))
      .sort((a, b) => a - b)
      .join(',');
  }

  function recognizeChord() {
    settleTimer = 0;
    const notes = Array.from(held.values()).sort((a, b) => a.note - b.note);
    if (notes.length < 3) return;
    const pcs = Array.from(new Set(notes.map(note => note.pc))).sort((a, b) => a - b);
    if (pcs.length < 3) return;
    const key = pcs.join(',');
    if (chordLocked && lastChordKey === key) return;
    // Замок снимает повторное начисление, пока состав аккорда не изменился.
    // Одинаковые ноты, удерживаемые долго, не должны бесконечно давать свет.
    lastChordKey = key;
    chordLocked = true;
    callGame('pressMidiChord', [
      pcs,
      {
        lowestPc: notes[0].pc,
        noteLights: held.size,
        // Реальные октавы и velocity: пэд потока звучит в регистре игрока,
        // а не в одном абстрактном среднем.
        notes: notes.map(note => ({
          midi: note.note,
          pc: note.pc,
          velocity: note.velocity
        })),
        source: 'midi'
      }
    ]);
  }

  function noteOn(note, velocity) {
    const isNew = !held.has(note);
    const vel = Math.max(CFG.midi.velocityMin || 1, velocity) / 127;
    // Повторный удар по ноте, отпущенной под педалью, снимает её из
    // sustain-набора: старый голос будет заменён новым noteOn.
    sustained.delete(note);
    held.set(note, { note, pc: note % 12, velocity: vel });
    // Только новая нота даёт свет: повторный noteOn удерживаемой ноты
    // не должен ни заливать буфер, ни открывать тот же аккорд заново.
    if (!isNew) return;
    callGame('pressMidiNote', [note, vel]);
    // Октавное удвоение меняет число нот, но не аккорд: если pitch-class
    // набор тот же, повторно начислять 8 нельзя.
    if (chordLocked && lastChordKey === heldPcKey()) return;
    chordLocked = false;
    lastChordKey = null;
    scheduleChord();
  }

  function noteOff(note) {
    if (!held.has(note)) return;
    const before = lastChordKey;
    held.delete(note);
    // Pedal удерживает звук, но не аккорд: группировка нот заканчивается
    // сразу, иначе арпеджио под педалью склеивалось бы в один аккорд.
    if (sustain) {
      sustained.add(note);
    } else {
      callGame('releaseMidiNote', [note]);
    }
    const after = heldPcKey();
    const changed = before !== null && before !== after;
    if (changed) {
      chordLocked = false;
      lastChordKey = null;
    }
    if (held.size >= 3 && (changed || !chordLocked)) scheduleChord();
    else if (held.size < 3 && settleTimer) {
      window.clearTimeout(settleTimer);
      settleTimer = 0;
    }
  }

  // ===== Подключение =====

  function onMidiMessage(event) {
    const data = event && event.data;
    if (!data || !data.length) return;
    const status = data[0];
    const command = status & 0xf0;
    const channel = status & 0x0f;
    const drumChannel = CFG.midi && typeof CFG.midi.drumChannel === 'number'
      ? CFG.midi.drumChannel
      : 9;
    if (channel === drumChannel) return;

    if (command === 0xb0) {
      const controller = data[1];
      const value = data.length > 2 ? data[2] & 0x7f : 0;
      if (controller === 120 || controller === 123) {
        panic();
        tell('MIDI: all sound off');
      } else if (controller === (CFG.midi.sustainController || 64)) {
        setSustain(value);
      }
      return;
    }
    if (command !== 0x90 && command !== 0x80) return;

    const note = data[1] & 0x7f;
    const velocity = data.length > 2 ? data[2] & 0x7f : 0;
    if (command === 0x80 || velocity === 0) {
      noteOff(note);
      return;
    }
    noteOn(note, velocity);
  }

  function unbindAll() {
    Object.keys(bound).forEach(id => {
      const input = bound[id];
      if (input) input.onmidimessage = null;
      delete bound[id];
    });
  }

  function bindInput(input) {
    if (!input || bound[input.id]) return;
    input.onmidimessage = onMidiMessage;
    bound[input.id] = input;
  }

  function refreshInputs(announce) {
    if (!access) {
      inputs = [];
      connected = false;
      paintButton();
      return;
    }
    const next = Array.from(access.inputs.values());
    const oldKey = inputs.map(input => input.id).join('|');
    const newKey = next.map(input => input.id).join('|');
    const nextIds = {};
    next.forEach(input => {
      nextIds[input.id] = true;
      bindInput(input);
    });
    Object.keys(bound).forEach(id => {
      if (!nextIds[id]) {
        if (bound[id]) bound[id].onmidimessage = null;
        delete bound[id];
      }
    });
    inputs = next;
    if (selectedId && !inputs.some(input => input.id === selectedId)) selectedId = null;
    if (!selectedId && inputs.length) selectedId = inputs[0].id;
    const wasConnected = connected;
    connected = inputs.length > 0;
    // Смена набора входов рвёт удержанные ноты: переносить их на другое
    // устройство нельзя.
    if (!connected || oldKey !== newKey) panic();
    paintButton();
    // Первое подключение MIDI переводит игру в поток: это медитативный
    // режим для контроллера. Пользователь может вернуться в карту кнопкой T.
    if (!wasConnected && connected) {
      callGame('setGameMode', ['flow', { silent: true }]);
    }
    if (announce) {
      if (connected) {
        const currentMode = callGame('getGameMode', []);
        const suffix = currentMode === 'flow' ? ' · поток' : '';
        tell('MIDI: ' + deviceName() + suffix);
      } else if (wasConnected) {
        tell('MIDI: устройство отключено');
      } else {
        tell('MIDI: вход не найден · подключите клавиатуру');
      }
    }
  }

  function onStateChange(event) {
    if (!event || !event.port || event.port.type !== 'input') return;
    refreshInputs(true);
    if (event.port.state === 'disconnected') {
      panic();
      tell('MIDI: ' + (event.port.name || 'устройство') + ' отключено');
    }
  }

  function permissionHint(error) {
    const base = error && error.message ? error.message : 'нет доступа к Web MIDI';
    if (typeof location !== 'undefined' && location.protocol === 'file:') {
      return 'MIDI: ' + base + ' · открой через http://localhost:8080';
    }
    return 'MIDI: ' + base;
  }

  function connect() {
    if (!supported()) {
      lastError = 'Web MIDI не поддерживается этим браузером';
      paintButton();
      tell(lastError + ' · игра работает без MIDI');
      return;
    }
    if (access) return;
    lastError = null;
    if (button) {
      button.disabled = true;
      if (label) label.textContent = L('MIDI: доступ…');
    }
    if (typeof AudioEngine !== 'undefined' && AudioEngine && typeof AudioEngine.init === 'function') {
      AudioEngine.init();
    }
    let request;
    try {
      request = navigator.requestMIDIAccess({ sysex: false });
    } catch (err) {
      lastError = permissionHint(err);
      paintButton();
      tell(lastError, true);
      return;
    }
    Promise.resolve(request).then(instance => {
      access = instance;
      access.onstatechange = onStateChange;
      refreshInputs(true);
    }).catch(err => {
      access = null;
      lastError = permissionHint(err);
      paintButton();
      tell(lastError, true);
    });
  }

  function disconnect() {
    panic();
    if (access) access.onstatechange = null;
    unbindAll();
    access = null;
    inputs = [];
    selectedId = null;
    connected = false;
    lastError = null;
    paintButton();
    tell('MIDI: отключён');
  }

  function select(id) {
    if (!access) return false;
    const input = inputs.find(item => item.id === id);
    if (!input) return false;
    selectedId = id;
    paintButton();
    tell('MIDI: ' + deviceName());
    return true;
  }

  function init() {
    button = document.getElementById('btn-midi');
    label = document.getElementById('btn-midi-label');
    if (button) {
      button.addEventListener('click', () => {
        if (!supported()) {
          tell('Web MIDI не поддерживается · игра работает без MIDI', true);
          return;
        }
        if (access) disconnect();
        else connect();
      });
    }
    // Потеря фокуса/выгрузка страницы не должны оставить «залипшие» ноты.
    window.addEventListener('blur', panic);
    window.addEventListener('pagehide', panic);
    paintButton();
  }

  return {
    init,
    connect,
    disconnect,
    select,
    panic,
    refresh() {
      refreshInputs(false);
    },
    isSupported: supported,
    isConnected() {
      return connected;
    },
    inputCount() {
      return inputs.length;
    },
    deviceName,
    // Для отладки и будущих self-test: тот же путь, что у живого события.
    handleMessage: onMidiMessage
  };
})();
