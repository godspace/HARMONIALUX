/* HARMONIALUX · js/game.js — единственный владелец состояния.
   Два режима (D023):
   * map  — прежняя игра: фраза «2 шага S/D → T», рой, захват, счёт;
   * flow — свободная импровизация: любой аккорд/кластер принимается,
     свет медленно течёт к звезде, каденция лишь ускоряет поток, а захват
     добавляет голос созвездия (короткий отклик, D025). В flow нет
     диссонанса, счёта и финала.
   scene.js, audio.js, input.js, ui.js и midi.js не мутируют state. */

const GAME_TAU = Math.PI * 2;

const state = {
  mode: 'map',             // 'map' | 'flow'; newGame() сохраняет выбор
  started: false,
  paused: false,
  muted: false,
  finished: false,
  flowComplete: false,
  startedAt: 0,
  elapsedMs: 0,
  score: 0,
  captured: 0,
  selectedId: 'major-0',
  buffer: 0,
  flowCarry: 0,            // дробный остаток автотечения света
  phrase: { steps: [], targetStarId: null, lastFunction: null, lastAt: 0 },
  lastChord: null,
  lastNote: null,
  lastActionAt: 0,
  stars: [],
  particles: [],
  swarms: [],
  flashes: []
};

// Копии TONICS: геометрия и заряд живут в состоянии, данные — в data.js.
function freshStars() {
  return TONICS.major.concat(TONICS.minor).map(t => ({
    id: t.id,
    mode: t.mode,
    index: t.index,
    comboId: t.comboId,
    tonicPc: t.tonicPc,
    angle: t.angle,
    x: 0,
    y: 0,
    captured: false,
    charge: 0
  }));
}

function currentStar() {
  for (const star of state.stars) {
    if (star.id === state.selectedId) return star;
  }
  return state.stars[0] || TONICS.major[0];
}

function currentChords() {
  return chordsForStar(currentStar());
}

function currentNotes() {
  return noteWindow(currentStar());
}

function newGame() {
  state.started = false;
  state.paused = false;
  state.finished = false;
  state.flowComplete = false;
  state.startedAt = 0;
  state.elapsedMs = 0;
  state.score = 0;
  state.captured = 0;
  state.selectedId = 'major-0';
  state.buffer = 0;
  state.flowCarry = 0;
  resetPhrase();
  // MIDI-аккорд, который ещё удерживается, не должен пережить новую сессию.
  if (typeof Midi !== 'undefined' && Midi && typeof Midi.panic === 'function') {
    Midi.panic();
  }
  state.lastChord = null;
  state.lastNote = null;
  state.lastActionAt = 0;
  state.stars = freshStars();
  state.particles = [];
  state.swarms = [];
  state.flashes = [];
  // При повторном Digit0 сцена уже инициализирована: без resize()
  // новые объекты звёзд остались бы в точке (0,0).
  if (typeof Scene !== 'undefined' && Scene && typeof Scene.resize === 'function') {
    Scene.resize();
  }
  if (typeof UI !== 'undefined' && UI && typeof UI.hideFinal === 'function') {
    UI.hideFinal();
  }
  if (typeof UI !== 'undefined' && UI && typeof UI.setMode === 'function') {
    UI.setMode(state.mode, { silent: true });
  }
  if (typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.setFlowMode === 'function') {
    // Новая сессия не должна оставлять голоса звёзд прошлого созвездия.
    if (state.mode === 'flow' && typeof AudioEngine.stopFlow === 'function') {
      AudioEngine.stopFlow();
    }
    // До первого жеста AudioContext ещё нет: setFlowMode запомнит намерение
    // и создаст шину потока после init(), а не звук без разрешения.
    AudioEngine.setFlowMode(state.mode === 'flow', currentStar());
  }
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce('новая сессия · ' + describeStar(currentStar()).key);
  }
}

// options.silent — MIDI уже озвучил аккорд нотами; служебный тон выбора
// и повторное объявление только помешали бы. Фраза сбрасывается всегда:
// аккорды разных тональностей не смешиваются.
function selectStar(id, options) {
  const star = state.stars.find(s => s.id === id);
  if (!star) {
    console.warn('HARMONIALUX: неизвестная звезда —', id);
    return false;
  }
  if (state.selectedId === id) return false;
  // Смена тональности сбрасывает только фразу: буфер, заряд и счёт не трогаем.
  state.selectedId = id;
  resetPhrase();
  state.lastChord = null;
  state.lastNote = null;
  state.lastActionAt = performance.now();
  const silent = !!(options && options.silent);
  if (state.mode === 'flow' && typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.setFlowStar === 'function') {
    AudioEngine.setFlowStar(star);
  }
  if (!silent) {
    AudioEngine.playSelect(star);
    if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
      UI.announce(describeStar(star).key + ' · комбо ' + star.comboId);
    }
  }
  return true;
}

// Переключение тоники внутри текущего кольца, по кругу.
function selectStep(delta) {
  const star = currentStar();
  const len = TONICS[star.mode].length;
  const next = ((star.index + delta) % len + len) % len;
  selectStar(star.mode + '-' + next);
}

// ↑/↓ переключают кольцо, сохраняя позицию луча.
function selectRing(delta) {
  const star = currentStar();
  const target = delta > 0 ? 'major' : 'minor';
  if (star.mode === target) return;
  selectStar(target + '-' + star.index);
}

// ===== Режимы (D023) =====
// map — прежняя игра; flow — свободный поток без наказания и счёта.
// Переключение не трогает заряд/захваты и не сбрасывает buffer: это смена
// способа слушать карту, а не новая сессия.
function setGameMode(mode, options) {
  const next = mode === 'flow' ? 'flow' : 'map';
  if (state.mode === next) return false;
  state.mode = next;
  state.finished = false;
  state.flowComplete = false;
  state.flowCarry = 0;
  resetPhrase();
  state.lastChord = null;
  state.lastNote = null;
  if (typeof UI !== 'undefined' && UI && typeof UI.hideFinal === 'function') {
    UI.hideFinal();
  }
  if (typeof UI !== 'undefined' && UI && typeof UI.setMode === 'function') {
    // Текст объявляет game.js ниже; UI только переключает классы и подписи.
    UI.setMode(next, { silent: true });
  }
  if (typeof AudioEngine !== 'undefined' && AudioEngine && typeof AudioEngine.setFlowMode === 'function') {
    AudioEngine.setFlowMode(next === 'flow', currentStar());
    // Захваты переживают смену режима: при возврате в поток созвездие
    // восстанавливается без повторного звукового приветствия.
    if (next === 'flow' && typeof AudioEngine.addStarVoice === 'function') {
      state.stars.forEach(star => {
        if (star.captured) AudioEngine.addStarVoice(star, { silent: true });
      });
    }
  }
  const silent = !!(options && options.silent);
  if (!silent && typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce(next === 'flow'
      ? 'поток · играй свободно · свет течёт к звезде'
      : 'карта · фраза 2 шага → T');
  }
  // Если все 24 звезды уже пробуждены в потоке, возврат в карту сразу
  // показывает её финал; закрыть его можно кнопкой/Esc.
  if (state.stars.length && next === 'map' && state.captured >= state.stars.length) {
    finishGame();
  }
  return true;
}

function toggleGameMode() {
  return setGameMode(state.mode === 'flow' ? 'map' : 'flow');
}

// Публичное чтение режима для midi/ui: сам state остаётся только в game.js.
function getGameMode() {
  return state.mode;
}

// ===== Счёт и буфер =====

function addScore(points) {
  if (!(points > 0)) return 0;
  state.score += points;
  return points;
}

// Свет сверх bufferMax сразу уходит в очки (CFG.overflowScore за единицу).
function addBuffer(amount, kind) {
  if (!(amount > 0)) return 0;
  const room = Math.max(0, CFG.bufferMax - state.buffer);
  const added = Math.min(room, amount);
  if (added > 0) {
    state.buffer += added;
    spawnParticles(added, kind || 'chord');
  }
  if (amount > added && state.mode !== 'flow') {
    addScore((amount - added) * CFG.overflowScore);
  }
  return added;
}

// ===== Декоративные частицы у ядра =====
// Частица — единица света в буфере. Скорость и траектория только для
// отрисовки; правила читают buffer, а не этот массив.

function reducedMotion() {
  return typeof Scene !== 'undefined' && Scene && Scene.reducedMotion;
}

function spawnParticles(count, kind) {
  const cap = CFG.particles.max;
  const animate = !reducedMotion();
  for (let i = 0; i < count; i++) {
    if (state.particles.length >= cap) return;
    state.particles.push({
      a: Math.random() * GAME_TAU,
      orbit: 1.35 + Math.random() * 1.15,
      jitter: Math.random() * CFG.particles.orbitJitter,
      sp: animate ? CFG.particles.orbitSpeed * (0.7 + Math.random() * 0.6) : 0,
      size: 1.5 + Math.random() * 1.5,
      alpha: 0.5 + Math.random() * 0.45,
      kind: kind || 'chord',
      dying: false
    });
  }
}

// Буфер уменьшился (рой/диссонанс): лишние частицы гаснут, а не исчезают.
function trimParticles(target) {
  let live = 0;
  for (const p of state.particles) {
    if (!p.dying) live += 1;
  }
  let excess = live - Math.max(0, target);
  for (let i = state.particles.length - 1; i >= 0 && excess > 0; i--) {
    const p = state.particles[i];
    if (!p.dying) {
      p.dying = true;
      excess -= 1;
    }
  }
}

function updateParticles(dt) {
  const list = state.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.a = (p.a + p.sp * dt) % GAME_TAU;
    if (p.dying) {
      p.alpha -= dt * 2.4;
      p.orbit += dt * 0.8;
      if (p.alpha <= 0) list.splice(i, 1);
    }
  }
}

// ===== Фраза: два шага S/D → тоника =====

// steps — гармонические шаги с последней тоники (или с начала фразы).
function resetPhrase() {
  state.phrase.steps = [];
  state.phrase.targetStarId = null;
  state.phrase.lastFunction = null;
  state.phrase.lastAt = 0;
}

function stepsWord(count) {
  return count === 1 ? 'шаг' : 'шага';
}

// Тоника — выбранная звезда, поэтому стартовая T не обязательна:
// важно вернуться в T после двух шагов. Порядок S/D свободный,
// повторы разрешены, цветные аккорды (fn 'color') шагами не считаются.
function advancePhrase(chord) {
  const phrase = state.phrase;
  const fn = chord.fn;
  const flow = state.mode === 'flow';
  phrase.lastAt = performance.now();
  phrase.lastFunction = fn;

  if (fn === CFG.phrase.tonic) {
    const steps = phrase.steps.length;
    if (steps >= CFG.phrase.minSteps) {
      // Звезда-цель фиксируется до resetPhrase: MIDI-фраза может завершиться
      // в тональности, которую выбрал первый аккорд, а не текущий клик.
      const target = currentStar();
      resetPhrase();
      completePhrase(target);
      return;
    }
    phrase.steps = [];
    if (!flow && steps > 0 && typeof UI !== 'undefined' && UI && typeof UI.flash === 'function') {
      const left = CFG.phrase.minSteps - steps;
      UI.flash('рано в тонику · нужно ещё ' + left + ' ' + stepsWord(left));
    }
    return;
  }

  if (CFG.phrase.intermediates.indexOf(fn) === -1) return;

  phrase.steps.push({ fn, degree: chord.degree });
  if (flow) return;
  const total = phrase.steps.length;
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    if (total >= CFG.phrase.minSteps) {
      UI.announce('фраза готова · вернись в тонику');
    } else {
      UI.announce('шаг ' + total + ' / ' + CFG.phrase.minSteps +
        ' · сыграй ещё ' + (CFG.phrase.minSteps - total));
    }
  }
}

// Task 2: бонус 15 начисляется до запуска, поэтому рой несёт весь свет.
// target передаётся явно: MIDI-фраза завершается в тональности первого
// аккорда, даже если selectedId успел измениться (в v1 это защита от
// будущих источников выбора, текущий UI сбрасывает фразу при смене звезды).
function completePhrase(target) {
  const star = target || currentStar();
  addBuffer(CFG.gain.phrase, 'phrase');
  AudioEngine.playPhrase(star);
  if (state.mode === 'flow') {
    // Каденция — награда, а не пропуск: бонус уже в буфере, и весь свет
    // отправляется к текущей звезде. Даже без двух шагов ничего не теряется.
    if (state.buffer > 0) launchSwarm(star);
    if (typeof UI !== 'undefined' && UI && typeof UI.flash === 'function') {
      UI.flash('каденция · +' + CFG.gain.phrase + ' · свет устремился к звезде', 1900);
    }
    return;
  }
  launchSwarm(star);
  if (typeof UI !== 'undefined' && UI && typeof UI.flash === 'function') {
    UI.flash('фраза собрана · +' + CFG.gain.phrase + ' · рой отправлен');
  }
}

function pressChord(code) {
  const chord = currentChords().find(c => c.code === code);
  if (!chord) {
    console.warn('HARMONIALUX: нет аккорда для', code);
    return;
  }
  // Аккорд вне лада: в карте — диссонанс, в потоке — мягкий цвет без потерь.
  // Пэд v1 диатонический; MIDI-путь живёт в pressMidiChord.
  if (chord.kind && chord.kind !== 'diatonic') {
    if (state.mode === 'flow') tension();
    else dissonance();
    return;
  }
  state.lastChord = chord;
  state.lastActionAt = performance.now();
  state.started = true;
  if (!state.startedAt) state.startedAt = state.lastActionAt;
  addBuffer(CFG.gain.chord, 'chord');
  AudioEngine.playChord(chord, currentStar());
  advancePhrase(chord);
}

function pressNote(slot) {
  const note = currentNotes()[slot];
  if (!note) {
    console.warn('HARMONIALUX: нет ноты для слота', slot);
    return;
  }
  state.lastNote = note;
  state.lastActionAt = performance.now();
  state.started = true;
  if (!state.startedAt) state.startedAt = state.lastActionAt;
  addBuffer(CFG.gain.note, 'note');
  AudioEngine.playNote(note, currentStar());
}

// ===== MIDI =====
// midi.js только передаёт сюда ноты и распознанные аккорды. Все изменения
// state остаются в game.js; источник ввода не получает доступа к правилам.

function markAction() {
  state.lastActionAt = performance.now();
  state.started = true;
  if (!state.startedAt) state.startedAt = state.lastActionAt;
}

function midiNoteName(pc) {
  return sharpLabel(((Math.round(pc) % 12) + 12) % 12);
}

// Сыгранная MIDI-нота даёт 1 свет и не двигает фразу. Имя берётся по
// pitch class: контроллер может прислать любую октаву.
function pressMidiNote(midi, velocity) {
  const value = Math.round(Number(midi));
  if (!isFinite(value) || value < 0 || value > 127) return null;
  const pc = value % 12;
  const vel = isFinite(Number(velocity)) ? Math.max(0.05, Math.min(1, Number(velocity))) : 0.7;
  const note = {
    slot: null,
    degree: null,
    name: midiNoteName(pc),
    pc,
    midi: value,
    velocity: vel,
    source: 'midi'
  };
  state.lastNote = note;
  markAction();
  addBuffer(CFG.gain.note, 'note');
  AudioEngine.playMidiNote(value, vel);
  return note;
}

// noteOff: звук получает настоящий release, а не обрывается таймером.
// Свет и фраза не меняются — это конец ноты, а не новое действие.
function releaseMidiNote(midi) {
  const value = Math.round(Number(midi));
  if (!isFinite(value)) return false;
  if (typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.releaseMidiNote === 'function') {
    AudioEngine.releaseMidiNote(value);
  }
  return true;
}

// panic при потере фокуса/устройства: гасим все MIDI-голоса, state не трогаем.
function releaseAllMidiNotes() {
  if (typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.releaseAllMidi === 'function') {
    AudioEngine.releaseAllMidi();
  }
}

function starForPhraseTarget() {
  if (!state.phrase.targetStarId) return null;
  return state.stars.find(star => star.id === state.phrase.targetStarId) || null;
}

function chordForTriad(triad, star) {
  if (!triad) return null;
  const active = star || starForPhraseTarget() || currentStar();
  return chordsForStar(active).find(chord => samePcs(chord.pcs, triad.pcs)) || null;
}

// Хроматический/расширенный аккорд в потоке: принимается как цвет, а не
// наказание. Имя собирается из pitch classes, чтобы HUD и звук не теряли ноты.
function colorChord(pcs, triad) {
  const uniq = normalisePcs(pcs);
  const names = uniq.map(pc => midiNoteName(pc));
  let degree = '—';
  if (triad && triad.quality === 'dim') degree = 'dim';
  else if (triad && triad.quality === 'aug') degree = 'aug';
  return {
    slot: null,
    code: null,
    degree,
    fn: 'color',
    kind: triad ? 'chroma' : 'cluster',
    rootPc: triad && typeof triad.rootPc === 'number'
      ? triad.rootPc
      : (uniq.length ? uniq[0] : 0),
    pcs: uniq,
    names,
    name: chordLabel(names)
  };
}

// Первый мажорный/минорный аккорд задаёт тонику и звезду-цель, даже если
// он вне текущего лада. Это не диссонанс: игрок объявил новый центр.
// Дальше S/D можно играть в любом порядке; возврат в T после двух шагов
// завершает фразу и отправляет рой именно в target.
// options.noteLights — сколько нот уже дали по 1 свету в midi.js.
// Тогда аккорд доливает только разницу до CFG.gain.chord.
function pressMidiChordMap(pcs, options) {
  const triad = triadOf(pcs, options ? options.lowestPc : null);
  if (!triad) {
    dissonance();
    return null;
  }
  const phrase = state.phrase;
  const first = !phrase.targetStarId && phrase.lastFunction === null;
  let star = starForPhraseTarget() || currentStar();
  let chord = null;

  if (first) {
    const target = starForTriad(triad.rootPc, triad.quality);
    if (!target) {
      // dim/aug: узнаваемое трезвучие без мажорного/минорного центра.
      dissonance();
      return null;
    }
    if (target.id !== state.selectedId) {
      selectStar(target.id, { silent: true });
    }
    phrase.targetStarId = target.id;
    star = target;
    if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
      UI.announce('MIDI · цель ' + describeStar(target).key + ' · играй S/D → T');
    }
    chord = chordForTriad(triad, star);
    if (!chord) {
      dissonance();
      return null;
    }
  } else {
    chord = chordForTriad(triad, star);
    if (!chord) {
      // Хроматика внутри уже объявленной тональности — диссонанс.
      dissonance();
      return null;
    }
  }

  const lights = options && typeof options.noteLights === 'number'
    ? Math.max(0, options.noteLights)
    : 0;
  state.lastChord = chord;
  markAction();
  const topUp = Math.max(0, CFG.gain.chord - Math.min(lights, CFG.gain.chord));
  if (topUp > 0) addBuffer(topUp, 'chord');
  advancePhrase(chord);
  return chord;
}

// Поток: сначала пробуем услышать аккорд внутри текущего лада. Если это
// ясное мажорное/минорное трезвучие снаружи — это свободная модуляция.
// Всё остальное (sus/add/6/9/кластер/dim/aug) остаётся цветом текущего центра.
function pressMidiChordFlow(pcs, options) {
  const uniq = normalisePcs(pcs);
  if (!uniq.length) return null;
  const triad = triadOf(uniq, options ? options.lowestPc : null);
  let star = currentStar();
  let chord = triad ? chordForTriad(triad, star) : null;
  let modulated = false;

  if (!chord && triad && (triad.quality === 'maj' || triad.quality === 'min')) {
    const target = starForTriad(triad.rootPc, triad.quality);
    if (target && target.id !== star.id) {
      selectStar(target.id, { silent: true });
      star = currentStar();
      chord = chordForTriad(triad, star);
      modulated = true;
    }
  }
  if (!chord) {
    chord = colorChord(uniq, triad);
    // Уменьшённое/увеличенное трезвучие — мягкий цвет, не ошибка.
    if (triad && (triad.quality === 'dim' || triad.quality === 'aug')) tension();
  }

  state.lastChord = chord;
  markAction();
  const lights = options && typeof options.noteLights === 'number'
    ? Math.max(0, options.noteLights)
    : 0;
  const targetLight = uniq.length >= 3
    ? CFG.gain.chord
    : CFG.gain.note * uniq.length;
  const topUp = Math.max(0, targetLight - Math.min(lights, targetLight));
  if (topUp > 0) addBuffer(topUp, 'chord');
  if (typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.playMidiChord === 'function') {
    AudioEngine.playMidiChord(options && options.notes, chord, star);
  }
  advancePhrase(chord);
  if (modulated && typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce('центр · ' + describeStar(star).key);
  }
  return chord;
}

function pressMidiChord(pcs, options) {
  return state.mode === 'flow'
    ? pressMidiChordFlow(pcs, options)
    : pressMidiChordMap(pcs, options);
}

// ===== Рой, заряд, захват =====

let swarmSeq = 0;

function launchSwarm(target) {
  const star = target || currentStar();
  const count = state.buffer;
  if (count <= 0) {
    if (state.mode !== 'flow' && typeof UI !== 'undefined' && UI &&
        typeof UI.flash === 'function') {
      UI.flash('света нет · сначала ноты или аккорды');
    }
    return;
  }
  state.swarms.push({
    id: (swarmSeq += 1),
    starId: star.id,
    count,
    t: 0,
    // reduced motion: без «долгого полёта», но с тем же результатом.
    dur: reducedMotion() ? 0.25 : CFG.particles.launchMs / 1000
  });
  state.buffer = 0;
  state.flowCarry = 0;
  trimParticles(0);
}

function arrive(swarm) {
  const star = state.stars.find(s => s.id === swarm.starId);
  if (!star) return;
  const flow = state.mode === 'flow';
  // D010: захваченная звезда принимает свет только в счёт. В потоке счёта
  // нет, поэтому свет просто возвращается домой без текстового шума.
  if (star.captured) {
    const points = flow ? 0 : addScore(swarm.count * CFG.overflowScore);
    state.flashes.push({ kind: 'return', starId: star.id, t: 0, dur: 0.8, count: swarm.count });
    if (!flow && typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
      UI.announce('свет вернулся в ' + describeStar(star).key + ' · +' + points + ' очков');
    }
    return;
  }
  const before = star.charge;
  star.charge = Math.min(CFG.captureCost, before + swarm.count);
  const used = star.charge - before;
  const rest = swarm.count - used;
  if (rest > 0 && !flow) addScore(rest * CFG.overflowScore);
  if (star.charge >= CFG.captureCost) {
    capture(star);
    return;
  }
  state.flashes.push({ kind: 'charge', starId: star.id, t: 0, dur: 0.6, count: swarm.count });
  if (!flow && typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce('заряд ' + describeStar(star).key + ' · ' +
      Math.round(star.charge) + ' / ' + CFG.captureCost);
  }
}

function capture(star) {
  star.captured = true;
  star.charge = CFG.captureCost;
  state.captured += 1;
  state.flashes.push({ kind: 'capture', starId: star.id, t: 0, dur: 1, count: 0 });
  AudioEngine.playCapture(star);
  if (state.mode === 'flow') {
    // Захват в потоке — не «очко», а новый голос ансамбля. Счёт и финальный
    // экран отключены; 24-я звезда просто завершает созвездие.
    if (typeof AudioEngine !== 'undefined' && AudioEngine &&
        typeof AudioEngine.addStarVoice === 'function') {
      AudioEngine.addStarVoice(star);
    }
    state.flowComplete = state.captured >= state.stars.length;
    if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
      UI.announce('голос ' + describeStar(star).key + ' пробуждён · ' +
        state.captured + ' / ' + state.stars.length);
    }
    if (state.flowComplete && typeof UI !== 'undefined' && UI &&
        typeof UI.flash === 'function') {
      UI.flash('все голоса пробуждены · продолжай играть', 3200);
    }
    return;
  }
  addScore(CFG.captureScore);
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce('захвачена ' + describeStar(star).key + ' · ' +
      state.captured + ' / ' + state.stars.length);
  }
  if (state.captured >= state.stars.length) finishGame();
}

function finishGame() {
  if (state.finished) return;
  state.finished = true;
  if (typeof UI !== 'undefined' && UI && typeof UI.showFinal === 'function') {
    UI.showFinal(state);
  }
}

// Мягкое напряжение потока: цвет вне лада не сбрасывает ни фразу, ни свет.
// Визуал — фиолетовая волна, звук — тихий фильтрованный кластер.
function tension() {
  state.flashes.push({
    kind: 'tension',
    starId: null,
    t: 0,
    dur: reducedMotion() ? 0.25 : 0.9,
    count: 0
  });
  if (typeof AudioEngine !== 'undefined' && AudioEngine &&
      typeof AudioEngine.playTension === 'function') {
    AudioEngine.playTension();
  }
  return 0;
}

// Диссонанс: теряется только неотправленный свет и собранная фраза.
function dissonance() {
  if (state.mode === 'flow') return tension();
  const lost = state.buffer;
  const hadPhrase = state.phrase.steps.length > 0;
  state.buffer = 0;
  resetPhrase();
  trimParticles(0);
  state.flashes.push({
    kind: 'dissonance',
    starId: null,
    t: 0,
    dur: reducedMotion() ? 0.3 : CFG.particles.scatterMs / 1000,
    count: lost
  });
  AudioEngine.playDissonance();
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    if (lost > 0) {
      UI.announce('диссонанс · фраза и ' + lost + ' света рассыпаны');
    } else if (hadPhrase) {
      UI.announce('диссонанс · фраза сброшена');
    } else {
      UI.announce('диссонанс · терять уже нечего');
    }
  }
  return lost;
}

// ===== Симуляция =====

// Автотечение: в потоке свет не ждёт фразы и не копится «на потом».
// Он тихо переходит из ядра в выбранную звезду; каденция лишь отправляет
// весь буфер разом. Захваченная звезда больше не тянет свет — выбери другую.
function flowTick(dt) {
  if (state.mode !== 'flow' || state.paused || !state.started) return;
  const star = currentStar();
  if (!star || star.captured || state.buffer <= 0) return;
  state.flowCarry += Math.min(state.buffer, CFG.flow.transferPerSecond * dt);
  if (state.flowCarry < 1) return;
  const whole = Math.floor(state.flowCarry);
  state.flowCarry -= whole;
  const moved = Math.min(whole, state.buffer);
  if (moved <= 0) {
    state.flowCarry = 0;
    return;
  }
  state.buffer -= moved;
  trimParticles(state.buffer);
  const before = star.charge;
  star.charge = Math.min(CFG.captureCost, before + moved);
  if (star.charge >= CFG.captureCost) capture(star);
}

function updateSwarms(dt) {
  for (let i = state.swarms.length - 1; i >= 0; i--) {
    const swarm = state.swarms[i];
    swarm.t += dt;
    if (swarm.t >= swarm.dur) {
      state.swarms.splice(i, 1);
      arrive(swarm);
    }
  }
}

function updateFlashes(dt) {
  for (let i = state.flashes.length - 1; i >= 0; i--) {
    const flash = state.flashes[i];
    flash.t += dt;
    if (flash.t >= flash.dur) state.flashes.splice(i, 1);
  }
}

// Один вызов на кадр из main.js. Пауза замораживает симуляцию целиком.
function updateGame(dt) {
  if (!state.started || state.paused) return;
  const step = Math.max(0, Math.min(dt || 0, CFG.scene.maxDt));
  if (step <= 0) return;
  state.elapsedMs += step * 1000;
  flowTick(step);
  updateParticles(step);
  updateSwarms(step);
  updateFlashes(step);
  // D025: в паузах играет не фон, а редкий ответ уже захваченной звезды.
  if (state.mode === 'flow' && typeof AudioEngine !== 'undefined' &&
      AudioEngine && typeof AudioEngine.tickFlow === 'function') {
    AudioEngine.tickFlow(step);
  }
}

// ===== Переключатели =====

function toggleMute() {
  state.muted = !state.muted;
  P.muted = state.muted;
  AudioEngine.setMuted(state.muted);
  // Если звезда была захвачена в mute, её голос не звучал; при включении
  // звука догоняем созвездие без повторного приветствия.
  if (!state.muted && state.mode === 'flow' && AudioEngine &&
      typeof AudioEngine.addStarVoice === 'function') {
    state.stars.forEach(star => {
      if (star.captured) AudioEngine.addStarVoice(star, { silent: true });
    });
  }
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce(state.muted ? 'звук выключен' : 'звук включён');
  }
}

function togglePause() {
  state.paused = !state.paused;
  if (typeof UI !== 'undefined' && UI && typeof UI.announce === 'function') {
    UI.announce(state.paused ? 'пауза' : 'продолжаем');
  }
}
