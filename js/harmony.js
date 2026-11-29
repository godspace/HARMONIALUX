/* HARMONIALUX · js/harmony.js — музыкальная модель 24 тональностей.
   Зависимости: util.js (notePc, chordLabel, keyNameOf), config.js, data.js.
   Не хранит состояние игры и не читает DOM: только чистые функции.
   Источник тональностей — ORDER/COMBOS из data/COMBOLIST.csv. */

const TONICS = { major: [], minor: [] };
const STAR_BY_ID = {};
const CHORD_CACHE = {};

// Порядок TONICS — это порядок кварто-квинтового круга из COMBOLIST.
// Поэтому major[i] и minor[i] — относительная пара и делят один луч.
TONICS.major = ORDER.major.map((id, i) => ({
  id: 'major-' + i,
  mode: 'major',
  index: i,
  comboId: id,
  tonicPc: COMBOS[id].root,
  angle: CFG.stars.startAngle + i * CFG.stars.step
}));

TONICS.minor = ORDER.minor.map((id, i) => ({
  id: 'minor-' + i,
  mode: 'minor',
  index: i,
  comboId: id,
  tonicPc: COMBOS[id].root,
  angle: CFG.stars.startAngle + i * CFG.stars.step
}));

TONICS.major.concat(TONICS.minor).forEach(star => {
  STAR_BY_ID[star.id] = star;
});

function starFor(id) {
  return STAR_BY_ID[id] || null;
}

function comboForStar(star) {
  if (!star) return null;
  return COMBOS[star.comboId] || null;
}

// ===== Пять аккордов пэда =====
// Общий конструктор: порядок нот важен для озвучки (основная форма).
function makeChord(names, slot, code, degree, fn) {
  const pcs = names.map(notePc);
  return {
    slot,
    code,
    degree,
    fn,                 // T / S / D / color
    kind: 'diatonic',   // аккорд из палитры выбранной тональности
    rootPc: pcs[0],
    pcs,
    names,
    name: chordLabel(names)
  };
}

function buildChords(star) {
  const combo = comboForStar(star);
  if (!combo) return [];
  const s = combo.scaleNames;
  if (star.mode === 'major') {
    return [
      makeChord([s[2], s[4], s[6]], 0, 'KeyQ', 'ii', 'color'),
      makeChord([s[4], s[6], s[1]], 1, 'KeyW', 'IV', 'S'),
      makeChord([s[5], s[7], s[2]], 2, 'KeyE', 'V', 'D'),
      makeChord([s[6], s[1], s[3]], 3, 'KeyR', 'vi', 'color'),
      makeChord([s[1], s[3], s[5]], 4, 'KeyF', 'I', 'T')
    ];
  }
  // Минор: V берёт повышенную 7-ю из COMBOLIST (s[7]),
  // а III — натуральную 7-ю относительного мажора, иначе получится
  // увеличенное трезвучие. Пример: A minor → III = C-E-G, не C-E-G♯.
  const relMajor = COMBOS[TONICS.major[star.index].comboId];
  const natural7 = relMajor.scaleNames[5];
  return [
    makeChord([s[3], s[5], natural7], 0, 'KeyQ', 'III', 'color'),
    makeChord([s[4], s[6], s[1]], 1, 'KeyW', 'iv', 'S'),
    makeChord([s[5], s[7], s[2]], 2, 'KeyE', 'V', 'D'),
    makeChord([s[6], s[1], s[3]], 3, 'KeyR', 'VI', 'color'),
    makeChord([s[1], s[3], s[5]], 4, 'KeyF', 'i', 'T')
  ];
}

// Кэш по id звезды: сцена и HUD не должны строить аккорды каждый кадр.
function chordsForStar(star) {
  if (!star || !star.id) return [];
  if (!CHORD_CACHE[star.id]) CHORD_CACHE[star.id] = buildChords(star);
  return CHORD_CACHE[star.id];
}

function chordByCode(star, code) {
  return chordsForStar(star).find(chord => chord.code === code) || null;
}

function phraseFunction(chord) {
  return chord && typeof chord.fn === 'string' ? chord.fn : null;
}

// ===== Классификация трезвучия =====
// Не знает тональность: kind 'triad' / 'unknown'. 'diatonic' и 'chroma'
// присваивает вызывающий код после сравнения с аккордами звезды.
const TRIAD_SHAPES = {
  '0,3,6': 'dim',
  '0,3,7': 'min',
  '0,4,7': 'maj',
  '0,4,8': 'aug'
};

// Четырёхнотные аккорды сводятся к трезвучию: 7-я или 6-я ступень —
// украшение, а не новый центр. m7b5 и dim7 дают уменьшённое трезвучие,
// поэтому MIDI-слой не примет их за звезду.
const FOUR_NOTE_QUALITIES = {
  '0,3,6,9': 'dim',
  '0,3,6,10': 'dim',
  '0,3,7,9': 'min',
  '0,3,7,10': 'min',
  '0,3,7,11': 'min',
  '0,4,7,9': 'maj',
  '0,4,7,10': 'maj',
  '0,4,7,11': 'maj'
};

function normalisePcs(pcs) {
  return Array.from(new Set((pcs || [])
    .map(pc => ((Math.round(pc) % 12) + 12) % 12)))
    .sort((a, b) => a - b);
}

function classifyTriad(pcs) {
  const uniq = normalisePcs(pcs);
  if (uniq.length !== 3) {
    return { kind: 'unknown', quality: null, rootPc: null, pcs: uniq };
  }
  for (const root of uniq) {
    const intervals = uniq
      .map(pc => (pc - root + 12) % 12)
      .sort((a, b) => a - b)
      .join(',');
    if (TRIAD_SHAPES[intervals]) {
      return { kind: 'triad', quality: TRIAD_SHAPES[intervals], rootPc: root, pcs: uniq };
    }
  }
  return { kind: 'unknown', quality: null, rootPc: null, pcs: uniq };
}

function triadFromRoot(rootPc, quality, fullPcs) {
  const third = quality === 'maj' ? 4 : quality === 'aug' ? 4 : 3;
  const fifth = quality === 'dim' ? 6 : quality === 'aug' ? 8 : 7;
  return {
    kind: 'triad',
    quality,
    rootPc,
    pcs: normalisePcs([rootPc, (rootPc + third) % 12, (rootPc + fifth) % 12]),
    fullPcs: fullPcs || null
  };
}

function pickTriadCandidate(candidates, lowestPc) {
  if (!candidates.length) return null;
  if (typeof lowestPc === 'number' && isFinite(lowestPc)) {
    const low = ((Math.round(lowestPc) % 12) + 12) % 12;
    const exact = candidates.filter(c => c.rootPc === low);
    if (exact.length) return exact[0];
  }
  return candidates[0];
}

// Распознаёт трезвучие, включая распространённые четырёхнотные
// maj7/min7/7/6/m6/m7b5. Для аккордов с неоднозначным корнем (C6 = Am7)
// решает самая низкая сыгранная нота. Возвращает null, если центра нет.
function triadOf(pcs, lowestPc) {
  const uniq = normalisePcs(pcs);
  if (uniq.length === 3) {
    const triad = classifyTriad(uniq);
    if (triad.kind !== 'triad') return null;
    triad.fullPcs = uniq;
    return triad;
  }
  if (uniq.length !== 4) return null;

  const candidates = [];
  for (const root of uniq) {
    const intervals = uniq
      .map(pc => (pc - root + 12) % 12)
      .sort((a, b) => a - b)
      .join(',');
    const quality = FOUR_NOTE_QUALITIES[intervals];
    if (quality) candidates.push(triadFromRoot(root, quality, uniq));
  }
  if (candidates.length) return pickTriadCandidate(candidates, lowestPc);

  // add9/add11 и другие расширения без септимы: выбираем трезвучие,
  // чей корень совпадает с самой низкой нотой. Иначе аккорд неоднозначен.
  const fallback = [];
  for (let i = 0; i < uniq.length; i++) {
    const subset = uniq.filter((_, j) => j !== i);
    const triad = classifyTriad(subset);
    if (triad.kind === 'triad') {
      triad.fullPcs = uniq;
      fallback.push(triad);
    }
  }
  return pickTriadCandidate(fallback, lowestPc);
}

// Мажорное или минорное трезвучие задаёт тонику и лад звезды.
// dim/aug не выбирают звезду: это диссонанс.
function starForTriad(rootPc, quality) {
  const mode = quality === 'maj' ? 'major' : quality === 'min' ? 'minor' : null;
  if (!mode || typeof rootPc !== 'number' || !isFinite(rootPc)) return null;
  const pc = ((Math.round(rootPc) % 12) + 12) % 12;
  return TONICS[mode].find(star => star.tonicPc === pc) || null;
}

function samePcs(a, b) {
  const left = normalisePcs(a);
  const right = normalisePcs(b);
  if (left.length !== right.length) return false;
  return left.every((pc, i) => pc === right[i]);
}

// ===== Ноты =====
// Пять безопасных ступеней: в миноре 6-я натуральная, повышенная 7-я
// остаётся только в доминанте V и не считается «безопасной» нотой.
const NOTE_DEGREES = {
  major: [1, 2, 3, 5, 6],
  minor: [1, 3, 4, 5, 6]
};

function noteWindow(star) {
  const combo = comboForStar(star);
  if (!combo) return [];
  const degrees = NOTE_DEGREES[star.mode] || NOTE_DEGREES.major;
  return degrees.map((degree, slot) => {
    const name = combo.scaleNames[degree];
    const pc = notePc(name);
    const offset = (pc - star.tonicPc + 12) % 12;
    let midi = 60 + star.tonicPc + offset;
    if (midi > 83) midi -= 12; // держим диапазон примерно 60–83, pc не меняем
    return { slot, degree, name, pc, midi };
  });
}

function noteMidi(star, slot) {
  const note = noteWindow(star)[slot];
  return note ? note.midi : null;
}

// ===== Подпись для HUD =====
function describeStar(star) {
  const combo = comboForStar(star);
  if (!combo) {
    return { key: '—', keyLatin: '—', tonic: '—', mode: 'major', comboId: 0, chords: 0 };
  }
  return {
    key: keyNameOf(combo),
    keyLatin: combo.keyNameLatin,
    tonic: combo.scaleNames[1],
    mode: star.mode,
    comboId: star.comboId,
    chords: chordsForStar(star).length
  };
}
