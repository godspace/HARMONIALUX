# HARMONIALUX — Task 1: сцена и музыкальная основа

**Режим:** Act. Это бриф на реализацию, а не на обсуждение.
**Цель:** заменить placeholder играбельной картой 24 тональностей: выбор
звезды, пять аккордов, пять нот, корректный звук и HUD. Без частиц,
фразы и захвата — они в Task 2.

> **Исторический бриф.** Правило фразы заменено D021: описанные ниже
> FSM `T → S → D → T` и `phrase.index` больше не действуют. Актуальная
> модель — `docs/ARCHITECTURE.md` §9 и `docs/DECISIONS.md` D021.

## 0. Перед началом

Прочитать в таком порядке:

1. `.clinerules`
2. `README.md`
3. `docs/GAME_DESIGN.md` — разделы 4, 6, 10, 11
4. `docs/ARCHITECTURE.md` — разделы 2–8, 10–14
5. `docs/DECISIONS.md` — D001–D004, D008–D009, D013
6. `docs/ROADMAP.md` — Task 1
7. `docs/AURALUX_REFERENCE.md`
8. `js/config.js`, `js/util.js`, `js/data.js`
9. `index.html`, `css/base.css`

Проверить исходное состояние:

```powershell
python tools/combolist.py --check
python tools/smoke.py
```

Оба должны быть зелёными до правок. Если нет — сначала починить
каркас, не начиная игру.

## 1. Результат

Открываю `index.html` через `file://` и вижу:

- тёмную сцену с тёплым ядром в центре;
- внешнее кольцо из 12 мажорных звёзд, внутреннее — из 12 минорных;
- относительные пары на одном луче;
- выбранную звезду с подписью `До мажор` / `Ля минор`;
- нижнюю панель с пятью аккордами и пятью нотами;
- HUD: тональность, аккорд, ступень, функция, буфер `0 / 120`;
- звук после первого клика/клавиши, mute по `M`.

Клик по звезде, `←/→/↑/↓` и `Tab` меняют тональность. `F/W/E/Q/R`
играют пять аккордов, `J/I/O/P/[` — пять нот. Ошибок в консоли нет.

## 2. Границы Task 1

**Входит:**

- Canvas-сцена, DPR, resize, два кольца, ядро, выделение, hover;
- 24 звезды из `COMBOLIST.csv` через `ORDER`/`COMBOS`;
- `harmony.js` с тональностями, аккордами, классификацией, нотами;
- `audio.js` с ленивым `AudioContext` и пятью звуками;
- `game.js` с состоянием, выбором, `pressChord`, `pressNote`;
- `input.js` с клавиатурой, мышью, тапом;
- `ui.js` с DOM-HUD и `aria-live`;
- `main.js` с boot, rAF, первым жестом и фатальной ошибкой;
- `css/stage.css`, игровая разметка `index.html`.

**Не входит:**

- частицы, рой, заряд, захват, счёт, финал;
- фраза как правило (можно показать `T → S → D → T`, но не запускать
  рой и не начислять 15);
- диссонанс как наказание;
- MIDI, сохранение, настройки, уровни, враги, таймер;
- внешние библиотеки, шрифты, картинки, сэмплы.

Если тянет добавить частицы — остановиться. Частицы принадлежат Task 2.

## 3. Файлы

| Файл | Действие | Содержимое |
| --- | --- | --- |
| `index.html` | переписать | canvas, HUD, панель, подключение скриптов |
| `css/base.css` | сохранить | не ломать существующие переменные |
| `css/stage.css` | создать | сцена, панель, адаптив, reduced motion |
| `js/harmony.js` | создать | музыкальная модель |
| `js/audio.js` | создать | Web Audio |
| `js/scene.js` | создать | геометрия и отрисовка |
| `js/game.js` | создать | состояние и действия |
| `js/input.js` | создать | ввод |
| `js/ui.js` | создать | HUD |
| `js/main.js` | создать | запуск |
| `tools/smoke.py` | расширить | проверки новых файлов и констант |

`js/util.js`, `js/config.js`, `js/data.js`, `data/COMBOLIST.csv` не
переписывать. В `config.js` можно добавлять константы, но не менять
существующие значения без `DECISIONS.md`.

## 4. Разметка и загрузка

`index.html`:

- `<html lang="ru">`, тот же `title`/`description`/`theme-color`;
- `<canvas id="scene" tabindex="0" aria-label="Карта 24 тональностей">`
  в области сцены;
- HUD: `#hud-key` (тональность), `#hud-chord` (аккорд и ступень),
  `#hud-note` (последняя нота), `#hud-function`, `#hud-buffer`,
  `#hud-status` (`aria-live="polite"`);
- панель: пять кнопок аккордов с `data-chord` = `KeyQ`, `KeyW`, `KeyE`,
  `KeyR`, `KeyF` (видимый текст `ii`/`III`, `IV`/`iv`, `V`, `vi`/`VI`,
  `I`/`i` заполняет `UI`), пять кнопок нот с `data-note` = `0`..`4`,
  кнопки mute/pause;
- `noscript` с текстом, что игре нужен JavaScript;
- скрипты строго в порядке из `docs/ARCHITECTURE.md` §3;
- ни одного `type="module"`, `import`, CDN или внешнего URL.

Кнопки — `<button type="button">`, не `<div>`. У каждой есть
`aria-label`, текст и `data-*` для обработчика. Canvas не должен
перехватывать фокус у кнопок.

## 5. `js/harmony.js`

### 5.1. Обязательные имена

```js
const TONICS = { major: [], minor: [] };
function starFor(id) {}
function comboForStar(star) {}
function chordsForStar(star) {}
function chordByCode(star, code) {}
function classifyTriad(pcs) {}
function phraseFunction(chord) {}
function describeStar(star) {}
function noteWindow(star) {}
function noteMidi(star, slot) {}
```

Дополнительно можно объявить `STAR_BY_ID`, `CHORD_CACHE`,
`SCALE_DEGREES`.

### 5.2. Построение 24 тоник

```js
TONICS.major = ORDER.major.map((id, i) => ({
  id: 'major-' + i,
  mode: 'major',
  index: i,
  comboId: id,
  tonicPc: COMBOS[id].root,
  angle: CFG.stars.startAngle + i * CFG.stars.step
}));
```

`TONICS.minor` — аналогично из `ORDER.minor`, id `minor-${i}`.
`starFor(id)` ищет по обоим массивам. `comboForStar(star)` возвращает
`COMBOS[star.comboId]`.

Проверить: `TONICS.major.length === 12`, `TONICS.minor.length === 12`,
все `comboId` уникальны, `major[i]` и `minor[i]` — относительная пара.

### 5.3. Пять аккордов

`chordsForStar(star)` возвращает ровно пять объектов в порядке панели:

| Слот | Мажор | Минор | Клавиша | `fn` |
| --- | --- | --- | --- | --- |
| 0 | `ii` | `III` | `Q` | `color` |
| 1 | `IV` | `iv` | `W` | `S` |
| 2 | `V` | `V` | `E` | `D` |
| 3 | `vi` | `VI` | `R` | `color` |
| 4 | `I` | `i` | `F` | `T` |

Объект:

```js
{
  slot: 0,
  code: 'KeyQ',
  degree: 'ii',
  fn: 'color',
  rootPc: 2,
  pcs: [2, 5, 9],
  names: ['ре', 'фа', 'ля'],
  name: 'Ре-Фа-Ля'
}
```

- `names` — из `COMBOS[comboId].scaleNames` по ступеням:

  | Лад | Аккорд | Ступени |
  | --- | --- | --- |
  | мажор | `ii` | `2, 4, 6` |
  | мажор | `IV` | `4, 6, 1` |
  | мажор | `V` | `5, 7, 2` |
  | мажор | `vi` | `6, 1, 3` |
  | мажор | `I` | `1, 3, 5` |
  | минор | `III` | `3, 5, nat7` |
  | минор | `iv` | `4, 6, 1` |
  | минор | `V` | `5, 7, 2` |
  | минор | `VI` | `6, 1, 3` |
  | минор | `i` | `1, 3, 5` |

  `rootPc = notePc(names[0])`; `pcs = names.map(notePc)`.
- Для минорного `III` root = `scaleNames[3]`, third = `scaleNames[5]`,
  а fifth — **натуральная** 7-я ступень. Не бери `scaleNames[7]`: там
  повышенная 7-я для доминанты `V`, и `III` превратится в
  увеличенное трезвучие. Натуральную 7-ю возьми у относительного
  мажора: `COMBOS[TONICS.major[star.index].comboId].scaleNames[5]`.
  Пример: A minor → C-E-G, а не C-E-G♯.
- `pcs` — `names.map(notePc)`, без сортировки: порядок важен для озвучки.
- `name` — `chordLabel(names)` из `util.js`.
- `fn`: `T` для `I/i`, `S` для `IV/iv`, `D` для `V`, `color` для
  остальных.
- `degree` — человекочитаемая ступень, не номер.
- Кэшировать по `star.id`, чтобы не строить массив на каждый кадр.

`chordByCode(star, code)` возвращает аккорд по `'KeyF'` и т.п. или
`null`.

### 5.4. `classifyTriad(pcs)`

- Привести к уникальным pitch class, отсортировать.
- Если уникальных не три — `{kind:'unknown', quality:null, rootPc:null}`.
- Для каждого pc как корня проверить интервалы:
  `[0,4,7]` maj, `[0,3,7]` min, `[0,3,6]` dim, `[0,4,8]` aug.
- Вернуть `{kind:'triad', quality, rootPc, pcs}`.
- `kind:'diatonic'` и `'chroma'` присваивает вызывающий код после
  сравнения с аккордами выбранной звезды: `classifyTriad` не знает
  тональность.
- `phraseFunction(chord)` возвращает `chord.fn`, если он есть; иначе
  `null`. Не бросать исключение на неизвестном аккорде.

### 5.5. Ноты

`noteWindow(star)` — пять безопасных ступеней:

- мажор: `1, 2, 3, 5, 6`;
- минор: `1, 3, 4, 5, 6` (натуральная 6-я, без повышенной 7-й: она
  уже звучит в доминанте и не должна быть «безопасной» нотой).

Для каждой ступени вернуть:

```js
{ slot: 0, degree: 1, name: 'до', pc: 0, midi: 60 }
```

`noteMidi(star, slot)`: `60 + star.tonicPc + offset`, где `offset` —
полутоны от тоники до ступени; результат в диапазоне примерно 60–83.
Если получилось больше 83, опустить на октаву; pitch class не менять.

`describeStar(star)` возвращает:

```js
{
  key: 'До мажор',
  keyLatin: 'C major',
  tonic: 'до',
  mode: 'major',
  comboId: 1,
  chords: 5
}
```

`key`/`keyLatin` — через `keyNameOf(combo)` и `combo.keyNameLatin`.

## 6. `js/audio.js`

Имена:

```js
const AudioEngine = {
  init(), playSelect(star), playChord(chord, star),
  playNote(note, star), setMuted(flag), isReady()
};
```

Требования:

- `AudioContext` создаётся только в `init()`, который вызывает
  `input.js` на первом `pointerdown`/`keydown`; `main.js` не дублирует
  этот вызов. `init()` идемпотентен и вызывает `ctx.resume()`, если
  контекст `suspended`.
- До `init()` все `play*` — no-op, без исключений.
- Мастер: `masterGain` → `DynamicsCompressor` → `destination`.
- Реверб — `ConvolverNode` с синтезированным импульсом (2–3 с, шум с
  спадом). Внешних файлов нет.
- `playChord`: три осциллятора (`triangle`/`sine`), мягкая атака 20 мс,
  спад 0.9–1.6 с, громкость из `CFG.audio.chord`; панорама по `star`.
- `playNote`: колокол, 3 партиала, короткий спад 0.5–0.9 с, громкость
  `CFG.audio.note`; панорама по позиции слота.
- `playSelect`: тихий одиночный тон, чтобы выбор был слышен, но не
  перебивал аккорд.
- `setMuted(true)`: плавно к 0 за 80 мс; `false` — к `CFG.audio.master`.
- При ошибке `AudioContext` — тихий `console.warn`, игра продолжается
  без звука.
- Не мутировать `state`, не читать DOM, не создавать узлы на каждый
  кадр.

## 7. `js/game.js`

Имена:

```js
const state = { ... };
function newGame() {}
function selectStar(id) {}
function selectStep(delta) {}
function selectRing(delta) {}
function pressChord(code) {}
function pressNote(slot) {}
function toggleMute() {}
function togglePause() {}
function currentStar() {}
function currentChords() {}
function currentNotes() {}
```

Состояние Task 1:

```js
{
  started: false,
  paused: false,
  muted: false,
  selectedId: 'major-0',
  buffer: 0,
  phrase: { index: 0, lastAt: 0 },
  lastChord: null,
  lastNote: null,
  lastActionAt: 0,
  stars: [/* 24 звезды */]
}
```

- `newGame()` создаёт 24 звезды из `TONICS` с `x:0,y:0`,
  `captured:false`, `charge:0`; выбирает `major-0`; `buffer=0`,
  `started=false`, `paused=false`, `phrase.index=0`,
  `lastChord=null`, `lastNote=null`. Если `Scene` уже инициализирован
  (повторный `Digit0`), вызвать `Scene.resize()`, иначе все звёзды
  останутся в точке `(0,0)`.
- `currentStar()` — звезда по `selectedId`; всегда существует.
- `selectStar(id)`: если id тот же — ничего; иначе выбрать, сбросить
  `state.phrase.index = 0`, `lastChord=null`, `lastNote=null`, **не**
  трогать `buffer`, вызвать `AudioEngine.playSelect`, `UI.announce`.
- `selectStep(±1)`: внутри текущего кольца, по кругу.
- `selectRing(±1)`: переключить `major` ↔ `minor`, сохранив `index`.
- `pressChord(code)`:
  - найти аккорд в `currentChords()` по `code`;
  - если нет — `console.warn` и выход;
  - `state.lastChord = chord`;
  - `state.buffer = Math.min(CFG.bufferMax, state.buffer + CFG.gain.chord)`;
  - `AudioEngine.playChord(chord, currentStar())`;
  - фразу только показывать (правило D007 уже действует):
    - если `chord.fn === CFG.phrase[state.phrase.index]` и
      `state.phrase.index < CFG.phrase.length - 1`, увеличить индекс;
    - если это был последний шаг, показать в HUD `фраза собрана` и
      сбросить `state.phrase.index = 0`; **не** начислять 15 и **не**
      запускать рой (это Task 2);
    - иначе если `chord.fn === 'T'`, начать фразу заново с шага `S`,
      то есть `state.phrase.index = 1`;
    - иначе сбросить `state.phrase.index = 0`.
  - `state.started = true`.
- `pressNote(slot)`:
  - найти ноту в `currentNotes()`;
  - `state.buffer = Math.min(CFG.bufferMax, state.buffer + CFG.gain.note)`;
  - `AudioEngine.playNote(note, currentStar())`;
  - `state.lastNote = note`; `state.started = true`;
  - фразу не менять.
- `toggleMute()`: переключить `state.muted`, вызвать
  `AudioEngine.setMuted`, `UI.announce`; фразу и буфер не трогать.
- `togglePause()`: переключить `state.paused`; прогресс не сбрасывать.
- Буфер в Task 1 не тратится: это витрина экономики, не захват.
- `state` не мутируется из `scene.js`, `audio.js`, `input.js`, `ui.js`.

## 8. `js/scene.js`

Имена:

```js
const Scene = {
  init(canvas), resize(), draw(state, now), hitStar(x, y),
  starPoint(star), setHover(id)
};
```

- `init(canvas)` сохраняет canvas, настраивает контекст и сразу вызывает
  `resize()`.
- DPR: `min(devicePixelRatio, CFG.scene.dprCap)`, CSS-пиксели снаружи.
- Canvas занимает только сцену: нижняя панель — отдельная строка
  CSS-grid, а не overlay. Поэтому `h = canvas.clientHeight`, `cy = h/2`.
- Радиусы: `R = min(w, h) * CFG.stars.outerRadius` (и `innerRadius`).
- Угол: `star.angle` из `TONICS`; `x = cx + cos(angle)*R`,
  `y = cy + sin(angle)*R`.
- `resize()` пересчитывает `x/y` всех 24 звёзд и размеры канвы.
- `hitStar(x,y)` получает координаты уже в системе canvas (после
  вычитания `getBoundingClientRect()`), перебирает все звёзды и
  возвращает ближайшую в радиусе
  `starRadius*CFG.scene.hitRadiusScale + CFG.stars.hitPadding`;
  минимум 22 px для тача.
- Отрисовка:
  - фон: заливка `CFG.colors.background`, мягкое радиальное дыхание
    вокруг ядра (не анимировать, если `prefers-reduced-motion`);
  - направляющие лучи: 12 линий от внутреннего к внешнему кольцу,
    `CFG.scene.guideAlpha`;
  - кольца: тонкие окружности;
  - звёзды: незахваченные — контур `CFG.colors.uncaptured`, выбранная —
    белое кольцо и подпись, hover — чуть ярче; захваченных в Task 1
    нет, но код читает `star.captured`; hover-id хранится в `Scene`,
    а не в `state`;
  - ядро: тёплый круг `CFG.colors.core` с мягким гало;
  - подпись: только выбранная звезда, `describeStar(star).key` и
    `comboId`, не все 24.
- `draw` не создаёт градиенты на каждую звезду каждый кадр: кэшировать
  спрайт ядра/гало.
- Не рисовать HUD в canvas.

## 9. `js/input.js`

`initInput(canvas)` вешает:

- `keydown`:
  - `KeyF/KeyW/KeyE/KeyQ/KeyR` → `pressChord(code)`;
  - `KeyJ/KeyI/KeyO/KeyP/BracketLeft` → `pressNote(0..4)`;
  - `ArrowLeft/ArrowRight` → `selectStep(-1/+1)`;
  - `ArrowUp/ArrowDown` → `selectRing(+1/-1)`;
  - `Tab`/`Shift+Tab` → следующая/предыдущая звезда **только если**
    `document.activeElement === canvas`; иначе не мешать переводу фокуса
    на кнопки;
  - `KeyM` → `toggleMute()`;
  - `Escape` → `togglePause()`; в Task 1 достаточно остановить
    пульсацию/перерисовку, прогресс не сбрасывать;
  - `Digit0` → `newGame()` (в Task 1 можно без подтверждения).
- `pointerdown` на canvas: `canvas.focus()`, `AudioEngine.init()`,
  `hitStar`, выбрать; если мимо — ничего.
- `pointermove`: `Scene.setHover(hitStar(...)?.id || null)`; hover живёт
  в `scene.js`, не в `state`.
- `pointerup`/`pointercancel`: `Scene.setHover(null)`.
- `window.resize`/`orientationchange`: `Scene.resize()`; сам `Scene`
  не вешает глобальные слушатели, это делает `input.js`.
- Первый `pointerdown`/`keydown`: `AudioEngine.init()` **до** первого
  звука.
- Игнорировать ввод, если фокус в `<button>` и нажата `Space/Enter`:
  кнопка сама вызовет `click`, не дублируй действие.
- `preventDefault` только для реально обработанных стрелок/Tab, чтобы
  страница не прокручивалась и фокус не терялся.
- Не дублировать игровую логику: только вызовы `game.js`.
- Canvas имеет `tabindex="0"` и видимый `:focus-visible`; без этого
  клавиатурный сценарий с `Tab` не работает.

## 10. `js/ui.js` и `js/main.js`

`UI`:

```js
const UI = {
  init(), paint(state), announce(text), flash(text)
};
```

- `init()` кэширует элементы, вешает клики: аккорды → `pressChord`,
  ноты → `pressNote`, mute → `toggleMute`, pause → `togglePause`.
  Перед действием каждый обработчик вызывает `AudioEngine.init()`:
  клик по кнопке — тоже первый жест, а `init()` идемпотентен.
- `paint(state)` обновляет:
  - `#hud-key` — `describeStar(currentStar()).key`;
  - `#hud-chord` — `lastChord ? lastChord.degree + ' · ' + lastChord.name
    : '—'` (ступень + состав);
  - `#hud-note` — `lastNote ? lastNote.name : '—'`;
  - `#hud-function` — `T/S/D/color` и прогресс
    `T → S → D → T` по `state.phrase.index`;
  - `#hud-buffer` — `${buffer} / ${CFG.bufferMax}`;
  - `#hud-status` — короткая подсказка, не чаще раза в 1.5 с;
  - видимые подписи кнопок аккордов — по `currentChords()` (в миноре
    `III/iv/V/VI/i`, в мажоре `ii/IV/V/vi/I`).
- `announce(text)` пишет в `aria-live` и не дублирует одинаковый текст.
- Не перерисовывать весь DOM каждый кадр: обновлять только при
  изменении значений; `paint` можно вызывать из `main` на rAF, но с
  проверкой кэша.

`main.js`:

- `boot()`: `newGame()`, `Scene.init($('scene'))`, `UI.init()`,
  `initInput($('scene'))`, `requestAnimationFrame(frame)`.
- `frame(now)`: `dt = min((now - last)/1000, CFG.scene.maxDt)`;
  `Scene.draw(state, now)`; `UI.paint(state)`; следующий rAF.
- `visibilitychange`: пауза rAF и аудио; при возврате — продолжить.
- `window.onerror`/`unhandledrejection`: показать текст в
  `#hud-status` и подсказку открыть консоль; не оставлять пустой экран.
- Никаких глобальных `setInterval`, кроме допустимого UI-таймера.

## 11. Визуальные требования

- Палитра — `CFG.colors`; не вводить новые цвета без нужды.
- Мажор: золото/циан; минор: фиолетовый/синий.
- Фон почти чёрный, без ярких заливок.
- Выбранная звезда: белое тонкое кольцо + подпись; не заливать её
  целиком.
- Ядро: тёплое, пульсация ±3% за 2.4 с; при reduced motion — статично.
- Кольца: 1 px, альфа 0.18–0.28; лучи тише колец.
- Подписи: `font: 500 12px/1.2` системным шрифтом, цвет `CFG.colors.text`;
  на мобильном 11 px; не более двух подписей одновременно.
- Нижняя панель: отдельная строка grid, полупрозрачная;
  `backdrop-filter` допустим, но не обязателен; кнопки минимум 44×44 px.
- `body`/`#app` — `height: 100dvh`, `grid-template-rows: minmax(0,1fr) auto`.
  Canvas не уходит под панель: сцена и панель не перекрываются.
- На 360×640 проверить, что кольца не обрезаны и подписи не липнут к
  панели.
- `prefers-reduced-motion`: без пульсации, hover-анимаций и переходов.

## 12. Критерии приёмки

- [ ] `index.html` открывается через `file://` без сборки.
- [ ] В консоли нет ошибок и 404.
- [ ] Ровно 24 звезды: 12 снаружи, 12 внутри.
- [ ] `major[i]` и `minor[i]` на одном луче.
- [ ] Подпись выбранной звезды совпадает с COMBOLIST.
- [ ] Клик/тап, стрелки и Tab выбирают звезду.
- [ ] `Q/W/E/R/F` играют пять разных аккордов; HUD показывает
      ступень и функцию.
- [ ] `J/I/O/P/[` играют пять нот из окна; HUD показывает ноту.
- [ ] Буфер растёт на 8/1 и не превышает 120.
- [ ] `M` выключает/включает звук; фраза и буфер не меняются.
- [ ] До первого жеста звука нет; после — есть.
- [ ] На 360×640 и 1440×900 ничего не обрезано.
- [ ] `prefers-reduced-motion` отключает пульсацию.
- [ ] `python tools/combolist.py --check` — код 0.
- [ ] `python tools/smoke.py` — код 0.
- [ ] В корне нет сгенерированных `smoke-*.txt`, `_*.txt`, `smoke.html`.
  Git-репозиторий в этой папке пока не инициализирован — это не
  блокирует Task 1.

## 13. Проверка

```powershell
cd C:\Users\godspace\Desktop\PROJECTS\HARMONIALUX
python tools/combolist.py --check
python tools/smoke.py
start index.html
```

Ручной сценарий:

1. Открыть страницу, проверить, что звука нет.
2. Кликнуть по звезде — звук появляется, подпись меняется.
3. Пройти `←/→/↑/↓` и `Tab`.
4. Нажать `Q W E R F` — пять разных аккордов, HUD обновляется.
5. Нажать `J I O P [` — пять нот, буфер растёт.
6. Нажать `M` — тишина; `M` снова — звук.
7. Сузить окно до 360 px — панель не перекрывает кольца.
8. Включить reduced motion — пульсация исчезает.

## 14. Чего не делать

- Не добавлять частицы, рой, счёт, финал и логику `charge`/`captured`;
  поля `stars[].charge`/`captured` пока остаются нулевыми.
- Не менять `CFG.phrase`, `CFG.gain`, `CFG.captureCost`.
- Не подключать HARMONIA-модули `record`, `form`, `groove`, `explore`.
- Не использовать `fetch('data/COMBOLIST.csv')`: данные уже в `data.js`.
- Не делать `import`/`export`.
- Не рисовать текст HUD в canvas.
- Не добавлять внешние шрифты и иконки.
- Не коммитить `smoke-*.txt`, `_*.txt`, `smoke.html`.

## 15. Передача в Task 2

После зелёных проверок обновить `docs/CLINE_HANDOFF.md`:

- что создано;
- какие имена API реально получились;
- где остались заглушки;
- результаты проверок;
- следующий шаг — частицы, фраза, захват.

Не начинать Task 2 в этом же контексте: сначала зафиксировать Task 1.
