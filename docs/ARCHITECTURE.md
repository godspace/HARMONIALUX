# HARMONIALUX — архитектура

**Статус:** v1: Task 1 (сцена и музыка), Task 2 (частицы, фраза,
захват), MIDI-слой D022 и поток P0 (D023) закрыты; дальше Task 3 —
полировка и выпуск.
**Ограничение:** статический сайт, `file://`, Canvas 2D + Web Audio,
classic `<script>`, без сборки и зависимостей.

## 1. Принципы

1. **Одна страница.** `index.html` — точка входа; всё остальное подключается
   обычными `<script>`. ES-модули запрещены: `file://` блокирует `import`.
2. **Порядок скриптов = порядок зависимостей.** `util.js` первым,
   `main.js` последним. Функции соседних модулей вызываются только после
   загрузки всех файлов.
3. **Один источник состояния.** `game.js` владеет `state`; `scene.js` и
   `ui.js` только читают его. Никаких скрытых копий заряда или фразы.
4. **Данные отдельно от логики.** `data/COMBOLIST.csv` → `js/data.js`.
   Тональности, аккорды и названия не зашиты в сцену.
5. **Побочные эффекты — в `main.js`.** Остальные модули объявляют функции;
   `main.js` запускает `init`, вешает rAF и первый жест.
6. **Никаких внешних ресурсов.** Нет CDN, шрифтов, картинок, сэмплов,
   аналитики и сетевых запросов.

## 2. Файлы

```text
index.html              разметка сцены и HUD
ru/index.html           русское описание проекта для поиска
en/index.html           английское описание проекта для поиска
robots.txt              правила индексации и ссылка на sitemap
sitemap.xml             карта сайта: /, /en/, /ru/ + hreflang
css/base.css            сброс, фон, типографика
css/stage.css           сцена, кольца, нижняя панель (Task 1)
css/landing.css         вёрстка ru/ и en/, CSS-орбиты, карточки, FAQ
js/util.js              $, clamp, midiToFreq, notePc, нотация
js/config.js            P, CFG, цвета, экономика, геометрия
js/i18n.js              английский словарь, ?lang=en, MutationObserver
js/data.js              встроенный COMBOLIST + COMBOS/ORDER (генерируется)
js/harmony.js           тональности, аккорды, классификация, фраза
js/scene.js             Canvas: кольца, звёзды, ядро, частицы, рой, вспышки
js/audio.js             Web Audio: аккорд, нота, MIDI sustain, фраза, захват,
                        пространство/пэд/события созвездия, диссонанс/напряжение
js/game.js              состояние, карта и поток, фраза, буфер, захват
js/midi.js              Web MIDI: noteOn/noteOff, CC64, распознавание аккорда
js/input.js             клавиатура, мышь, тап, режимы, resize
js/ui.js                DOM-HUD, aria-live, режим, тихий HUD, финальный экран
js/main.js              boot, I18N.init, rAF, первый жест, ошибка загрузки
data/COMBOLIST.csv      единственный источник 24 комбо
tools/combolist.py      CSV → js/data.js + --check
tools/smoke.py          проверка каркаса, данных, Task 1–2, MIDI, потока и SEO
docs/                   дизайн, архитектура, решения, roadmap, handoff
```

## 3. Порядок подключения

```html
<script src="js/util.js"></script>
<script src="js/config.js"></script>
<script src="js/i18n.js"></script>
<script src="js/data.js"></script>
<script src="js/harmony.js"></script>
<script src="js/scene.js"></script>
<script src="js/audio.js"></script>
<script src="js/game.js"></script>
<script src="js/midi.js"></script>
<script src="js/input.js"></script>
<script src="js/ui.js"></script>
<script src="js/main.js"></script>
```

- `config.js` не зависит от `util.js`, но загружается после и до
  `data.js`: `data.js` вызывает `notePc`/`cap`/`letterNoteName`, а
  `SHARP_NAMES`/`P` читаются позже, во время игры.
- `i18n.js` загружается после `config.js` и до `data.js`: ему нужен `P`
  для переключения нотации, а `main.js` вызывает `I18N.init()` до первого
  HUD. Скрипт не зависит от `data.js`: словарь не знает тональностей.
- `SHARP_NAMES` живёт в `config.js`; `harmony.js` не объявляет его повторно.
- `game.js` может вызывать `scene`/`audio`/`ui`, потому что вызовы происходят
  после загрузки всех скриптов. На этапе загрузки — только объявления.
- `midi.js` загружается после `game.js`: его обработчики вызывают
  `pressMidiNote`/`pressMidiChord` только во время события MIDI.

## 4. Карта модулей

| Модуль | Отвечает за | Ключевые имена |
| --- | --- | --- |
| `util` | помощники, разбор нот, нотация | `$`, `cap`, `clamp`, `midiToFreq`, `notePc`, `noteLabel`, `keyNameOf` |
| `config` | все числа и цвета | `P`, `CFG`, `SHARP_NAMES` |
| `i18n` | английский интерфейс и нотация по `?lang=en` | `I18N.init`, `I18N.text`, `I18N.enable`, `I18N.lang` |
| `data` | 24 комбо из CSV | `CSV`, `COMBOS`, `ORDER` |
| `harmony` | музыкальная модель | `TONICS`, `starFor`, `comboForStar`, `chordsForStar`, `classifyTriad`, `triadOf`, `starForTriad`, `samePcs`, `phraseFunction` |
| `audio` | синтез и мастер-шина | `AudioEngine.init`, `playSelect`, `playChord`, `playNote`, `playMidiNote`, `playMidiChord`, `releaseMidiNote`, `releaseAllMidi`, `setFlowMode`, `startFlow`, `setFlowStar`, `spaceSend`, `tickFlow`, `addStarVoice`, `playPhrase`, `playCapture`, `playTension`, `playDissonance`, `setMuted` |
| `scene` | геометрия и отрисовка | `Scene.init`, `Scene.resize`, `Scene.draw`, `Scene.hitStar`, `Scene.starPoint`, `Scene.setHover`, `reducedMotion`; слои частиц, роя и вспышек, мягкое `tension` |
| `game` | правила и состояние | `state`, `newGame`, `selectStar`, `selectStep`, `selectRing`, `pressChord`, `pressNote`, `pressMidiNote`, `pressMidiChord`, `pressMidiChordMap`, `pressMidiChordFlow`, `setGameMode`, `toggleGameMode`, `getGameMode`, `updateGame`, `flowTick`, `launchSwarm`, `arrive`, `capture`, `tension`, `dissonance`, `releaseMidiNote` |
| `midi` | Web MIDI | `Midi.init`, `connect`, `disconnect`, `panic`, `handleMessage`, `isSupported`, `isConnected`; noteOn/off, CC64 |
| `input` | физический ввод | `initInput`, `KeyT`, `KeyH` |
| `ui` | DOM-слой | `UI.init`, `UI.paint`, `UI.announce`, `UI.flash`, `UI.setMode`, `UI.poke`, `UI.toggleQuiet`, `UI.showFinal`, `UI.hideFinal` |
| `main` | запуск | `boot`, `frame`, `showError`, `LOOP`, `window.HARMONIALUX` |

## 5. Поток данных

```text
клавиша / клик / тап / MIDI
        │              │
        ▼              ▼
     input.js      midi.js ──► pressMidiNote / pressMidiChord
        │              │
        └──────┬───────┘
               ▼
            game.js
        ├── harmony.js: аккорд → ступень → функция T/S/D
        ├── state: buffer, phrase.steps, star.charge
        ├── audio.js: звук аккорда/ноты/фразы/захвата
        ├── scene.js: частицы, рой, вспышка
        └── ui.js: HUD, aria-live
        │
        ▼
   rAF (main.js) ──► updateGame(dt) ──► flowTick(dt) / tickFlow(dt) / particles
                     ──► Scene.draw(state) + UI.paint(state)
```

- `input.js` не меняет `buffer` и `charge` напрямую.
- `midi.js` не читает и не пишет `state`: он передаёт ноты, noteOff и
  распознанный аккорд в публичные функции `game.js`; режим читает через
  `getGameMode()`.
- `audio.js` не меняет состояние игры: он только озвучивает уже принятое
  решение; пространство и созвездие живут в его внутреннем `flow`.
- `scene.js` не решает, захвачена ли звезда; он читает `star.captured`.
- `ui.js` не вычисляет фразу; он показывает `state.phrase` в `phraseLabel()`
  и переключает классы `flow-mode`/`quiet`.

## 6. Модель состояния

Фактическое состояние v1 (`js/game.js`) совпадает с моделью ниже: Task 1
дал `started`, `paused`, `muted`, `selectedId`, `buffer`, `phrase`,
`lastChord`, `lastNote`, `lastActionAt`, `stars`, а Task 2 добавил
`score`, `captured`, `finished`, `startedAt`, `elapsedMs`, `particles`,
`swarms`, `flashes`.

```js
const state = {
  mode: 'map',           // 'map' | 'flow', D023
  started: false,
  paused: false,
  muted: false,
  finished: false,       // только карта
  flowComplete: false,   // все голоса потока пробуждены
  startedAt: 0,
  elapsedMs: 0,
  score: 0,
  captured: 0,
  selectedId: 'major-0',
  buffer: 0,
  flowCarry: 0,          // дробный остаток автотечения света
  phrase: {
    steps: [],          // { fn: 'S'|'D', degree } с последнего T или начала
    targetStarId: null, // MIDI-цель; обычная игра держит здесь null
    lastFunction: null,
    lastAt: 0
  },
  stars: [],           // 24 объекта, см. ниже
  particles: [],       // декоративные частицы у ядра
  swarms: [],          // летящие рои
  flashes: []          // вспышки захвата/диссонанса
};
```

Звезда:

```js
{
  id: 'major-0',       // mode + index
  mode: 'major',
  index: 0,            // 0..11 на своём кольце
  comboId: 1,          // ID из COMBOLIST
  tonicPc: 0,
  angle: -Math.PI / 2, // радианы, первая сверху
  x: 0, y: 0,          // CSS-пиксели, пересчитываются при resize
  captured: false,
  charge: 0            // 0..CFG.captureCost
}
```

Инварианты:

- `stars.length === 24`; 12 `major` и 12 `minor`.
- `selectedId` всегда ссылается на существующую звезду.
- `mode` — `'map'` или `'flow'`; переключение не трогает `buffer`, `charge`
  и `captured`, но сбрасывает `phrase`.
- `charge` не уменьшается; `captured` не сбрасывается.
- `buffer` в `[0, CFG.bufferMax]`; в потоке его уменьшает `flowTick` и
  `launchSwarm`, в карте — `launchSwarm`/`dissonance`.
- `flowComplete` только отражает «все 24 голоса», не заменяет `finished`.
- `phrase.steps` содержит только `S`/`D` с последнего `T` или с начала;
  смена звезды, диссонанс и `newGame()` очищают его.
- `phrase.targetStarId` — либо `null`, либо id существующей звезды;
  MIDI ставит его первым аккордом, завершение/диссонанс/смена звезды
  очищают.
- `score` только растёт.
- `state` не сериализуется в v1; сохранение — отдельное решение.

## 7. Геометрия сцены

- Сцена — `<canvas id="scene">`; координаты в CSS-пикселях, внутри — DPR.
- `Scene.resize()` читает `clientWidth/clientHeight`, ставит
  `canvas.width = cssW * dpr`, `canvas.height = cssH * dpr`, а контекст
  масштабирует на `dpr`. `dpr` ограничен `CFG.scene.dprCap` (2).
- Canvas занимает только сцену: панель — отдельная строка grid, не
  overlay. Поэтому `h = canvas.clientHeight`, `cx = w / 2`, `cy = h / 2`.
- Радиусы: `R_outer = min(w, h) * CFG.stars.outerRadius`,
  `R_inner = min(w, h) * CFG.stars.innerRadius`.
- Угол звезды: `CFG.stars.startAngle + index * CFG.stars.step`.
- `Scene.starPoint(star)` возвращает
  `{x: cx + cos(angle)*R, y: cy + sin(angle)*R}`.
- Попадание: расстояние до центра звезды `<= starRadius + hitPadding`,
  на тач-устройствах — минимум 22 px радиуса.
- При resize `Scene.resize()` пересчитывает точки всех 24 звёзд в
  `Scene.points` по `star.id`; `state.stars[].x/y` не используются
  (D015). Заряд и фраза при resize не меняются.
- Подписи: только выбранная звезда и, при наведении, одна соседняя.
  Названия берутся из `comboForStar(star)` и `keyNameOf`.

## 8. Музыкальная модель

### 8.1. 24 тоники

`TONICS` строится из `ORDER.major` и `ORDER.minor`:

```js
TONICS.major = ORDER.major.map((id, i) => ({
  id: 'major-' + i,
  mode: 'major',
  index: i,
  comboId: id,
  tonicPc: COMBOS[id].root
}));
```

Аналогично `minor` из `ORDER.minor`. Порядок `ORDER` — это порядок
кварто-квинтового круга из COMBOLIST. Поэтому `major[i]` и `minor[i]` —
относительная пара и делят луч.

### 8.2. Аккорды звезды

`chordsForStar(star)` возвращает пять аккордов пэда:

- мажор: `ii · IV · V · vi · I`;
- минор: `III · iv · V · VI · i`.

В миноре `V` использует гармоническую повышенную 7-ю из COMBOLIST,
а `III` — натуральную 7-ю (иначе получится увеличенное трезвучие).
Натуральную 7-ю берём из `scaleNames[5]` относительного мажора.

Каждый аккорд:

```js
{
  code: 'KeyF',        // клавиша
  degree: 'I',
  fn: 'T',             // T / S / D / color
  rootPc: 0,
  pcs: [0, 4, 7],
  names: ['до', 'ми', 'соль'],
  name: 'До-Ми-Соль'
}
```

`fn` — функция для фразы. `ii`/`III` и `vi`/`VI` получают `color`;
`I`/`i` — `T`; `IV`/`iv` — `S`; `V` — `D`.

### 8.3. Классификация

- `classifyTriad(pcs)` — порт логики HARMONIA: три уникальных pitch class,
  формы `maj/min/dim/aug`, корень из лада.
- `triadOf(pcs, lowestPc)` — расширение для MIDI: принимает 3 ноты или
  распространённый 4-нотный аккорд (`maj7/min7/7/6/m6/m7b5`), сводит его
  к трезвучию и использует самую низкую ноту для омонимов `C6`/`Am7`.
- `starForTriad(rootPc, quality)` — мажор/минор → звезда по `tonicPc`;
  `dim/aug` → `null`.
- `samePcs(a, b)` — сравнение трезвучий без учёта порядка.
- Для клавиатуры v1 все пять аккордов диатонические; MIDI использует
  `triadOf` для хроматики и смены центра.
- `kind: 'diatonic'` — аккорд входит в палитру; `kind: 'chroma'` —
  диссонанс; `kind: 'unknown'` — не трезвучие (две ноты/кластер).

### 8.4. Нота

`noteWindow(star)` возвращает пять индексов палитры. В Task 1 допустима
упрощённая версия: пять безопасных ступеней от тоники; полный
`smartNoteWindow` из HARMONIA переносится, если не раздувает код.
Нота всегда добавляет 1 и не двигает фразу.

## 9. Фраза

```js
function pressChord(chord) {
  if (chord.kind !== 'diatonic') return dissonance();
  addBuffer(CFG.gain.chord);
  advancePhrase(chord);
}

function advancePhrase(chord) {
  const fn = chord.fn;
  if (fn === CFG.phrase.tonic) {
    if (state.phrase.steps.length >= CFG.phrase.minSteps) {
      const target = currentStar();
      resetPhrase();                           // T завершает фразу
      completePhrase(target);
    } else {
      state.phrase.steps = [];                 // рано: свет не теряется
    }
    return;
  }
  if (CFG.phrase.intermediates.indexOf(fn) === -1) return;  // цвет
  state.phrase.steps.push({ fn, degree: chord.degree });
}
```

- `completePhrase(target)`: `addBuffer(CFG.gain.phrase, 'phrase')` **до**
  `launchSwarm(target)`; `target` — звезда, зафиксированная MIDI-фразой
  или текущая выбранная. `phrase.steps` уже сброшены в `advancePhrase()`,
  а закрывающая тоника позволяет следующей фразе начаться сразу с `S`/`D`.
  Рой несёт весь свет, включая бонус (D019).
- Цветные аккорды не двигают фразу; тоника раньше `CFG.phrase.minSteps`
  сбрасывает шаги, а не запускает рой и не теряет свет (D021).
- `addBuffer(n, kind)`: `state.buffer = min(buffer + n, CFG.bufferMax)`,
  каждая принятая единица рождает декоративную частицу `kind`; излишек
  сверх `bufferMax` — в `score` по `CFG.overflowScore`.
- `dissonance()`: `state.buffer = 0`, `resetPhrase()` (включая
  `targetStarId`), гашение частиц, красная волна,
  `AudioEngine.playDissonance()`, `UI.announce(...)`; `star.charge` и
  `star.captured` не трогает. С MIDI функция доступна в обычной игре
  (D022), а не только через отладочную ручку (D018).
- `selectStar(id, {silent})`: меняет `selectedId`, вызывает
  `resetPhrase()`, но **не** трогает `buffer`, `charge` и `score`.
  `silent` используется MIDI-слоем: аккорд уже озвучен нотами, служебный
  тон выбора не нужен.
- `pressMidiNote(midi, velocity)`: 1 свет, `lastNote`, без шага фразы.
- `releaseMidiNote(midi)`: noteOff, `AudioEngine.releaseMidiNote`; свет и
  фраза не меняются. `releaseAllMidiNotes` вызывается panic.
- `pressMidiChord(pcs, options)`: выбирает `pressMidiChordMap` или
  `pressMidiChordFlow` по `state.mode`.
- `pressMidiChordMap(pcs, options)`: `triadOf` → при первом аккорде
  `starForTriad` задаёт `targetStarId`; далее аккорд должен входить в
  палитру цели. `options.noteLights` доливает свет до 8, а не добавляет 8
  поверх нот.
- `pressMidiChordFlow(pcs, options)`: диатонический аккорд остаётся в
  текущем ладу; ясное maj/min-трезвучие вне лада вызывает `selectStar`
  (свободная модуляция); остальное становится `colorChord` с `kind`
  `chroma`/`cluster`; `dim`/`aug` зовут `tension()`. Реальные ноты
  передаются в `AudioEngine.playMidiChord`.
- `flowTick(dt)`: в потоке переносит `CFG.flow.transferPerSecond * dt` из
  `buffer` в `star.charge`, вызывает `capture` на 100; захваченная звезда
  автотечение останавливает.
- `setGameMode(mode)`: меняет режим, сбрасывает фразу, зовёт
  `UI.setMode` и `AudioEngine.setFlowMode`; `buffer`, `charge`, `captured`
  не трогает. `toggleGameMode` — для `T` и кнопки.
- `tension()`: фиолетовая волна + мягкий кластер, без потерь; в потоке
  `dissonance()` делегирует сюда.
- `launchSwarm(target)`: если `buffer === 0`, ничего не летит; иначе
  создаёт `{starId: target?.id || selectedId, count: buffer, t: 0, dur}`,
  обнуляет buffer и гасит декоративные частицы. `dur` — `CFG.particles.launchMs`, при reduced
  motion — 0.25 с.
- `updateGame(dt)` двигает `particles`, `swarms` и `flashes`; при
  `paused` или до первого действия возвращается сразу.
- `arrive(swarm)`: `star.charge += count` с ограничением `captureCost`;
  остаток — в `score` по `CFG.overflowScore`. При `>= captureCost` —
  `capture(star)`. Захват никогда не отменяется.
- `capture(star)`: `captured = true`, `charge = captureCost`,
  `state.captured += 1`, `+CFG.captureScore` и вспышка; в карте 24-я
  звезда вызывает `finishGame()` → `UI.showFinal(state)`. В потоке счёт
  не начисляется, вместо финала — `flowComplete`, `addStarVoice(star)` и
  сообщение «все голоса пробуждены».
- Захваченная звезда принимает рой только в счёт (D010):
  `score += count * CFG.overflowScore`, `charge` не меняется.

## 10. Отрисовка

Порядок слоёв:

1. фон и мягкое дыхание ядра;
2. направляющие лучи и два кольца;
3. звёзды (контур, заряд, захват);
4. ядро;
5. декоративные частицы;
6. летящие рои;
7. вспышки и волны;
8. подписи выбранной звезды.

- Аддитивное свечение: `ctx.globalCompositeOperation = 'lighter'` для
  частиц и гало; после слоя вернуть `source-over`.
- Следы: отдельный offscreen-canvas или затухающая история точек; не
  заливать всю сцену полупрозрачным прямоугольником каждый кадр, иначе
  фон «замыливается».
- Спрайты свечения кэшируются в offscreen-canvas; радиальные градиенты
  не создаются на каждую частицу каждый кадр.
- Кольцо заряда — дуга `charge / CFG.captureCost` вокруг звезды
  (старт сверху); у захваченной оно полное, заливка — цветом лада.
- `prefers-reduced-motion` отключает пульсации, длинные следы и полёт;
  заряд показывается статичным кольцом. `Scene.reducedMotion` читает
  `game.js`: полёт роя сокращается до 0.25 с, у частиц `sp = 0`.
- HUD — DOM поверх canvas, а не текст внутри canvas: так работают
  `aria-live`, перевод и масштабирование.

## 11. Звук

- `AudioEngine.init()` создаёт `AudioContext` лениво, только после первого
  жеста (`pointerdown`/`keydown`). До этого `play*` — no-op. Если режим
  поток уже выбран, `setFlowMode` запоминает намерение, а шина потока
  создаётся внутри `init()` после жеста.
- Мастер-шина: `masterGain` → `DynamicsCompressor` → `destination`.
- Реверб — `ConvolverNode` с синтезированным импульсом; внешних файлов нет.
- Аккорд и нота клавиатуры: мягкая атака/короткий хвост; в потоке идут
  в шину потока и получают длинный хвост через `spaceSend`.
- Нота: колокол из 3–5 партиалов, панорама от позиции звезды/частицы;
  верхние партиалы (2×/3×/4×) дают присутствие низким MIDI-нотам.
- MIDI-нота: sustain-голос до `releaseMidiNote`; velocity управляет
  громкостью и срезом lowpass; `CC64` удерживает отпущенные ноты, а
  panic гасит все голоса. В потоке нота идёт в шину потока и в длинный
  реверб; отдельного фона, под который нужно уступать, нет.
- Фраза: короткое арпеджио вверх; в миноре `[0,3,7,12]`, в мажоре
  `[0,4,7,12]`, тише аккорда. В потоке идёт в шину потока.
- Захват: восходящий мотив из тонического трезвучия — мажор
  `[0,7,12,16]`, минор `[0,7,12,15]` (тоника → квинта → октава → терция).
  В потоке `addStarVoice(star)` запоминает звезду как голос созвездия
  (до 4) и играет короткий высокий отклик `_playHalo`; непрерывных тонов
  звезда не держит.
- Диссонанс: приглушённый кластер с быстрым спадом (карта).
- Поток (D025): непрерывного дрона нет. `startFlow` создаёт шину и
  отдельный длинный реверб (`space`, 3.8 с, highpass 170 Гц, `spaceLevel`
  0.24); `spaceSend` посылает в него аккорды, ноты, MIDI, пэд, фразу,
  захват и отклики. `setFlowStar` только запоминает центр. Пэд по реальным
  MIDI-нотам имеет медленную атаку и укороченный хвост; новый аккорд
  вызывает `_releasePad()`, снимая предыдущий пэд, чтобы хвосты не
  наслаивались. `playTension` — тихий фильтрованный кластер в среднем
  регистре.
- `tickFlow(dt)` вызывается из `updateGame` и раз в 12–22 с, только после
  захвата и при паузе игрока дольше 4.5 с, играет одну тихую ноту
  случайной звезды созвездия (`_playGlint`) в реверб. Это событие, а не фон.
- `CFG.flow.busLevel` держит поток тише карты; общий короткий реверб в
  потоке уводится на 60%, а длинный `space` становится основным хвостом.
  Посылы пэда, созвездия и глинтов умеренные, чтобы микс не «замыливался»;
  highpass не даёт длинным хвостам копить низ.
- `setMuted(true)` плавно опускает мастер, не останавливая `AudioContext`.
- При `document.hidden` — suspend аудио и rAF; при возврате — resume;
  `Midi.panic` гасит MIDI-голоса.

Порт из HARMONIA допустим только для изолированных функций (`bell`,
`initAudio`, `midiToFreq`), без копирования всего `audio.js` и его
зависимостей от комбо, записи, формы и станций.

## 12. Производительность

- Цель: 60 fps на десктопе, 30 fps на среднем телефоне.
- `dt` ограничен `CFG.scene.maxDt` (0.05 с), чтобы скачок вкладки не
  телепортировал рой.
- DPR ограничен 2; на слабых устройствах можно 1.5.
- Декоративные частицы — не более `CFG.particles.max` (700); игровой
  буфер — не более 120.
- Не создавать объекты в цикле отрисовки; переиспользовать массивы,
  кэшировать спрайты и градиенты.
- При `document.hidden` rAF и аудио ставятся на паузу.
- `resize` обрабатывается через `ResizeObserver` с debounce, а не на
  каждый кадр.

## 13. Проверки

```powershell
python tools/combolist.py --check
python tools/smoke.py
```

- `combolist.py --check` проверяет музыкальную корректность CSV и
  рассинхрон с `js/data.js`.
- `smoke.py` проверяет файлы, 24 комбо, встроенный CSV, отсутствие
  ES-модулей/внешних ресурсов и ключевые константы; контракт Task 1–2,
  MIDI D022 и поток D023: `canvas#scene` с `tabindex`, HUD-идентификаторы
  (включая `hud-charge`, `hud-progress`, `hud-score`, `hud-charge-label`),
  `aria-live`, финальный экран, кнопки `#btn-midi`/`#btn-mode`, порядок
  клавиш пэда и classic-`<script>`, наличие публичных функций
  (`updateGame`, `flowTick`, `setGameMode`, `pressMidiChordFlow`,
  `releaseMidiNote`, `addStarVoice` и т. д.), классы `flow-mode`/`quiet`
  и отсутствие присваиваний `state.*` в `scene/audio/midi/input/ui`.
  Отдельный блок проверяет `ru/`, `en/`, `js/i18n.js`, `robots.txt` и
  `sitemap.xml`. Сейчас — **139 ok, 0 fail**.
- Ручная проверка Task 1: открыть `index.html` через `file://`, нажать
  `F → W → E → F` (короткая фраза собирается), `↑`/`↓` (кольцо и
  минорные подписи), `J` (нота +1), `M`, `Esc`, `0`.
- Полный цикл Task 2 (прогон до D021): `F → W → E → F` (или
  `F → E → W → F`) несколько раз до `N / 24`; headless-прогон в Edge
  (`--dump-dom`, `file://`) выполнил сценарий 23/23 ok: +1/+8/+15,
  рой на 50, заряд 100, захват, очки, свет в захваченную звезду,
  диссонанс, финальный экран и `Escape`.
- Правило фразы D021 проверено отдельной headless-страницей: 31/31 ok —
  `S-D-T` без стартовой T, `D-S-T`, повторы, цвет, ранняя тоника,
  смена звезды, диссонанс и доставка света роем.
- MIDI D022 проверен отдельной headless-страницей: 36/36 ok —
  инверсии и 7-аккорды, первый аккорд вне лада, минор, порядок S/D,
  ранняя тоника, хроматический диссонанс, noteOn/noteOff-арпеджио,
  удержанный аккорд без повтора, канал 10 и `CC123`.
- Поток D023 проверен отдельной headless-страницей: 26/26 ok — режим,
  сохранение света при переключении, noteOff без траты света,
  диатоника, свободная модуляция D, кластеры/dim без потерь, `tension`,
  автотечение, захват без счёта, голос звезды, возврат в карту.
- Звук D025 проверен `smoke.py` и headless-прогоном 14/14: в `audio.js`
  нет `drone`/`duck(`, `spaceSend`/`tickFlow` на месте, захват не создаёт
  непрерывных осцилляторов. Живой плейтест остаётся ручным.
- UI режима проверен отдельной headless-страницей: 12/12 ok — классы
  `flow-mode`, подписи, `aria-pressed`, ручной `quiet`, отсутствие
  финала в потоке и финал в карте.
- Производительность 60/30 fps измеряется вручную в Task 3.
- Для мобильной проверки — DevTools device mode, тап по звезде и
  нижним кнопкам.

## 14. Инварианты

- `data/COMBOLIST.csv` — единственный источник тональностей.
- `js/data.js` не редактируется вручную в блоке CSV.
- 24 звезды: 12 major + 12 minor; относительная пара на одном луче.
- `CFG.phrase` — `{ tonic: 'T', intermediates: ['S','D'], minSteps: 2 }`;
  кратчайшая фраза — `W E F` (`S-D-T`); цветные аккорды — `Q`/`R`,
  ноты — `J I O P [`, mute — `M`; режим — `T`, тихий HUD — `H`.
- `state.phrase.steps` содержит только `S`/`D`; смена звезды и
  диссонанс очищают шаги, но не `charge`. В потоке каденция не является
  обязательной.
- `phrase.targetStarId` задаётся первым MIDI-аккордом в карте, завершение
  и диссонанс его очищают; в потоке цель — текущая звезда.
- `mode` переключается без потери `buffer`, `charge`, `captured`;
  `flowTick` — единственное автоуменьшение буфера в потоке.
- `charge` и `captured` не уменьшаются.
- Диссонанс не трогает `star.charge` и `star.captured`; в потоке
  `dissonance()` вообще не теряет свет.
- `scene.js` не мутирует `state`.
- `audio.js` не мутирует `state`; пространство/созвездие — внутренние поля
  движка.
- `midi.js` не мутирует `state` и вызывает только публичные функции
  `game.js`; режим читает через `getGameMode()`.
- `input.js` вызывает только публичные функции `game.js`/`UI`.
- Нет `type="module"`, `import`, `fetch` локальных данных, npm и CDN.
- Все игровые числа — в `CFG`, а не в разметке или сцене.

## 15. Точки расширения

- **MIDI:** `midi.js` передаёт `noteOn/noteOff` в `pressMidiNote` и
  собранный аккорд в `pressMidiChord`; новые расширения аккордов
  добавляются в `FOUR_NOTE_QUALITIES`/`triadOf`, не в `game.js`.
- **Сохранение:** `storage.js` сериализует `stars[].captured/charge`,
  `score`, `selectedId`; версия в `CFG.saveKey`.
- **Правило фразы:** `CFG.phrase.tonic`, `CFG.phrase.intermediates` и
  `CFG.phrase.minSteps` меняются без правки сцены; жёсткая
  последовательность не нужна (D021).
- **Поток:** числа `CFG.flow` (скорость течения, уровни пространства/пэда,
  число звёзд созвездия, частота глинтов, тихий HUD) меняются без правки
  правил; новые тембры — в `AudioEngine.addStarVoice`/`_playHalo`, новые
  гармонические исключения — в `pressMidiChordFlow`, а не в сцене.
- **MIDI-контроллеры:** CC64 уже поддержан; CC1/CC11/CC74 и aftertouch
  добавляются в `onMidiMessage` + публичную функцию `game.js`, не в UI.
- **Враги:** если появятся, они должны жить в отдельном `ai.js` и не
  проникать в `scene.js`.
- **Локализация:** тексты HUD — в `ui.js`/`index.html` и `js/i18n.js`, не
  в canvas; нотация уже проходит через `noteLabel`. Для нового языка нужен
  новый словарь и ветка `I18N.init`, а не правка правил игры.

## 16. Язык и SEO

- `I18N.init()` читает `?lang=en`, выставляет `P.notation = 'letters'` и
  включает словарь; `?lang=ru` возвращает `sol`. Выбор не пишется в
  `localStorage` (D011).
- `I18N.text` переводит текст, `title`, `aria-label`, `placeholder`,
  `alt`; `MutationObserver` ловит динамические подписи HUD, MIDI и режима.
  Музыкальные символы, ступени и ноты не переводятся.
- `ru/index.html` и `en/index.html` — отдельные статические документы с
  canonical, Open Graph, `WebApplication`/`FAQPage`; CSS-орбиты в
  `css/landing.css` не являются частью игрового canvas.
- `sitemap.xml` связывает `/` и `/en/` hreflang-парой, `ru/` указан
  отдельным URL. `robots.txt` ссылается на sitemap.
- При изменении ссылок или домена обновлять `CFG`-независимые абсолютные
  URL в трёх HTML-файлах и `sitemap.xml`; smoke проверяет только структуру.
