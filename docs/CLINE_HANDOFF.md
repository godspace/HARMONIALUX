# HARMONIALUX — handoff

Обновлено: 2026-11-29.

## Что это

HARMONIALUX — минималистичная игра о гармонии и частицах: 24 тональности
на двух кольцах, аккорды дают свет, фраза «два шага → тоника» запускает
рой, рой захватывает звёзды. Вдохновение — Auralux (частицы, захват,
минимализм) и HARMONIA (музыкальная теория, данные, нотация).

Проект живёт в `C:\Users\godspace\Desktop\PROJECTS\HARMONIALUX`.
Это **не** папка HARMONIA и не её форк: общие только данные и помощники,
указанные в `docs/DECISIONS.md` (D003, D013).

## Текущее состояние

**Готово (Task 1–2, D022, D023 P0, звук D025):**

- структура `css/`, `js/`, `data/`, `tools/`, `docs/`;
- `data/COMBOLIST.csv`, `tools/combolist.py`, `js/data.js`, `js/util.js`;
- `.clinerules`, `README.md`, `index.html` (сцена, HUD, пэд, help),
  `css/base.css`, `css/stage.css`, `js/config.js`;
- `js/harmony.js` — `TONICS`, `chordsForStar`, `noteWindow`,
  `classifyTriad`, `describeStar`;
- `js/scene.js` — DPR-канвас, кольца, направляющие, 24 звезды, кольцо
  заряда, ядро с яркостью от `buffer`, hover, подписи, `hitStar`;
  координаты кэшируются в `Scene.points`; слои частиц, роя и вспышек;
  `Scene.reducedMotion` для игры;
- `js/audio.js` — ленивый `AudioEngine.init`, мастер-шина, компрессор,
  синтезированный реверб, `playSelect`/`playChord`/`playNote`,
  `playPhrase`/`playCapture`/`playDissonance`, `setMuted`,
  `suspend`/`resume`; MIDI sustain-голоса (`playMidiNote`,
  `releaseMidiNote`, `releaseAllMidi`), поток (`setFlowMode`, `startFlow`,
  `setFlowStar`, `spaceSend`, `tickFlow`, `playMidiChord`, `addStarVoice`,
  `playTension`); захват — консонирующий мотив тонического трезвучия;
  непрерывного дрона нет: длинный `space`-реверб, высокий `_playHalo` и
  редкие `_playGlint` в паузах (D025);
- `js/game.js` — полный цикл v1: `state`, `newGame`, `selectStar`,
  `selectStep`, `selectRing`, `pressChord`, `pressNote`, `advancePhrase`,
  `resetPhrase`, `completePhrase(target)`, `launchSwarm(target)`, `arrive`,
  `capture`, `dissonance`, `updateGame`, `toggleMute`, `togglePause`;
  MIDI: `pressMidiNote`, `pressMidiChord`, `phrase.targetStarId`;
  поток: `mode`, `setGameMode`/`toggleGameMode`, `pressMidiChordFlow`,
  `tension`, `flowTick`, `flowCarry`, `flowComplete`, `AudioEngine.tickFlow`;
- `js/midi.js` — Web MIDI, кнопка `MIDI`, noteOn/noteOff, debounce
  `CFG.midi.settleMs` (140 мс), блокировка повторного удержанного
  аккорда, `CC64` sustain, `CC120/123`/blur/hidden/disconnect → panic;
  реальные октавы/velocity в аккорде;
- `js/input.js` — клавиатура, указатель, hover, resize + `ResizeObserver`,
  удержание нот с шагом `CFG.input.noteHoldRepeatMs`, `T` — режим,
  `H` — тихий HUD, `Esc` закрывает финальный экран раньше паузы;
- `js/ui.js` — HUD (ключ, аккорд, нота, фраза, свет, заряд/резонанс,
  звёзды, очки), `aria-live`, подписи пэда по ладу, `phraseLabel`, кнопки
  звука/паузы/режима, `setMode`, `poke`, `toggleQuiet`,
  `showFinal`/`hideFinal`/`isFinalOpen`;
- `js/i18n.js` — встроенный английский словарь (`?lang=en`), перевод
  текста/title/aria/MIDI/HUD через `MutationObserver`, нотация C-D-E;
  `?lang=ru` возвращает до-ре-ми; выбор живёт в адресе (D026);
- `js/main.js` — boot, `I18N.init` до HUD, единственный rAF с `updateGame(dt)`,
  `visibilitychange`, `showError`, отладочная ручка `window.HARMONIALUX`;
- `ru/index.html`, `en/index.html`, `css/landing.css` — статические страницы
  описания с canonical, Open Graph, JSON-LD `WebApplication`/`FAQPage`,
  CSS-орбитами и ссылками на игру; `robots.txt` и `sitemap.xml` — D026;
- `tools/smoke.py` — 139 проверок: каркас, данные, контракт Task 1–2,
  MIDI D022, поток D023, отсутствие дрона D025 и SEO-слой D026.

**Не готово (Task 3 / P1–P2):**

- баланс после плейтестов, обучение, мобильная полировка, измерение fps;
- сохранение, расширенные аккорды `9/11/13`, настройки, уровни, враги,
  таймер;
- поток P1/P2: CC1/CC11/CC74, aftertouch, voice leading, скользящее окно
  тональности, мотивы/след созвездия; редкие глинты уже есть в D025;
- живой MIDI-контроллер на `file://`/`localhost` не проверялся;
- пуш на GitHub: репозиторий инициализирован, `origin` настроен; коммит и
  отправка выполняются в этой задаче.

**Проверки:** см. раздел «Проверки» ниже — 139 ok, 0 fail (включая
`ru/`, `en/`, `js/i18n.js`, `robots.txt`, `sitemap.xml`), плюс
headless-прогон полного цикла в Edge через `file://` (23/23 ok),
проверка правила фразы D021 (31/31 ok), MIDI D022 (36/36 ok),
поток D023 (26/26 ok), UI режима (12/12 ok), звук D024 (14/14 ok)
и захват/flow-аудио (8/8 ok). D025 — headless 14/14: нет `drone`/`duck(`,
`spaceSend`/`tickFlow` работают, захват не создаёт непрерывных голосов;
живой плейтест без дрона ещё впереди. D026 — headless Edge: русский
`?lang=ru` остаётся русским, `?lang=en` переводит HUD и нотацию; обе
страницы описания отдают canonical и JSON-LD.

## Порядок чтения для нового контекста

1. `.clinerules`
2. `README.md`
3. `docs/GAME_DESIGN.md`
4. `docs/ARCHITECTURE.md`
5. `docs/DECISIONS.md`
6. `docs/ROADMAP.md`
7. `docs/CLINE_TASK.md` (исторический бриф Task 1)
8. `docs/AURALUX_REFERENCE.md`
9. `js/config.js`, `js/util.js`, `js/data.js`
10. `js/harmony.js`, `js/game.js`, `js/midi.js`, `js/scene.js`
11. `js/audio.js`, `js/input.js`, `js/i18n.js`, `js/ui.js`, `js/main.js`
12. `index.html`, `ru/index.html`, `en/index.html`, `css/base.css`,
    `css/stage.css`, `css/landing.css`

Не начинать с `js/data.js` целиком: там встроенный CSV, его нельзя
править вручную.

## Команды

```powershell
cd C:\Users\godspace\Desktop\PROJECTS\HARMONIALUX

# данные: CSV → js/data.js и проверка
python tools/combolist.py
python tools/combolist.py --check

# каркас и ключевые константы
python tools/smoke.py

# запуск без сервера
start index.html
```

Если `python` не найден, использовать `py -3` теми же аргументами.
Сервер не нужен: проект обязан работать через `file://`.

## Ближайший шаг

**Task 1, Task 2, MIDI D022, поток P0 D023 и звук D025 закрыты.**
Следующий — **Task 3** из `docs/ROADMAP.md`: баланс
1/8/15/100/120 после плейтестов, обучение, доступность, мобильная
раскладка, аудио-лимитер, финальный экран со временем и «ещё раз»,
расширение `smoke.py`, заполнение handoff.
После Task 3 — P1/P2 потока: CC1/CC11/CC74, voice leading,
скользящее окно тональности и сохранение.

Перед Task 3 стоит вручную пройти полный цикл на десктопе и в DevTools
device mode: захватить 2–3 звезды, проверить `Esc`, `0`, `M`,
`prefers-reduced-motion` и отсутствие обрезанных подписей на 360×640.
Отдельно — живой MIDI-контроллер на `file://` и `http://localhost:8080`,
10–15 минут импровизации в потоке, `CC64`, note-off и тихий HUD; оценить,
что дрона больше нет, длинный реверб не мутнеет, а глинты не перебивают
игру. Проверить, что после захвата `_playHalo` звучит консонансно, и что
в тишине не остаётся постоянного тона.

## Известные ограничения

- Пауза (`Esc`) вызывает `updateGame`-стоп: замирают частицы, рой и
  таймер сессии, но rAF и HUD продолжают идти — это осознанно, чтобы
  кнопки и `aria-live` оставались живыми.
- `Tab`/`Shift+Tab` на canvas остаются внутри сцены: так задан бриф.
  Уйти с canvas можно кликом по кнопкам или панели.
- Пэд по-прежнему диатонический; диссонанс с него недоступен. С MIDI
  (D022) хроматика, `dim`/`aug` и кластеры стали доступны в обычной игре;
  правило также проверяется через `window.HARMONIALUX.dissonance()` (D018).
  В потоке (D023) диссонанса нет: цвет даёт мягкое `tension`.
- Web MIDI может требовать secure context. На `file://` браузер может
  отклонить доступ — кнопка `MIDI` показывает `ошибка`, а `#hud-status`
  подсказывает открыть `http://localhost:8080`. MIDI не блокирует игру.
- `midi.js` поддерживает `CC64` sustain, но не `CC1`/`CC11`/`CC74`,
  aftertouch и выбор нескольких входов в UI; используется первый вход.
- Поток P0 не сохраняет сессию и не имеет мотивов/следа созвездия;
  звук D025 (без дрона, длинный `space`-реверб, `_playHalo` и редкие
  `_playGlint`) проверен headless/smoke, но ещё не оценён на слух на живом
  плейтесте.
- Финальный экран — спокойный overlay со счётом и временем; «продолжить
  свободную игру» его закрывает, `0` начинает новую сессию. В потоке
  финального экрана нет.
- 60 fps на десктопе и 30 fps в mobile emulation не измерялись: нет
  инструментированного счётчика кадров, нужен ручной плейтест Task 3.
- `tools/smoke.py` проверяет каркас и контракт модулей, а не звук и
  точность отрисовки; для этого есть ручной сценарий ниже.
- 24 тоники — предварительное решение; если на телефоне карта читается
  плохо, сначала менять подписи/размеры, а не модель.
- Git-репозиторий в папке проекта не инициализирован
  (`git status` → not a git repository); публикация не настроена.
- Прогресс не сохраняется (D011). Нет врагов, таймера и расширенных
  аккордов `9/11/13`.
- Нотация в HUD русская (`P.notation = 'sol'`); `keyNameOf` даёт
  буквенное имя для отладки.
- `AudioContext` создаётся только после жеста; до него `play*` молча
  ничего не делают. На `file://` это работает в Chrome/Edge/Firefox.

## Проверки

Выполнено 2026-11-29:

```text
python tools/combolist.py --check
  OK: CSV корректен — 24 комбо, ID 1–24
  OK: данные совпадают (73 строки)
  exit 0

python tools/smoke.py
  139 ok, 0 fail
  exit 0
```

`node` в системе не найден, поэтому синтаксис проверялся не `node --check`,
а фактическим запуском в браузере.

Headless-прогон (Edge `--headless=new --dump-dom`, `file://`):

- `index.html`: `#hud-key` = «До мажор», `#hud-charge` = `0 / 100`,
  `#hud-progress` = `0 / 24`, финальный экран `hidden`, статус без
  `ошибка:`, `window.HARMONIALUX` доступен;
- подписи пэда заполнены: `ii Ре-Фа-Ля`, `IV Фа-Ля-До`, `V Соль-Си-Ре`,
  `vi Ля-До-Ми`, `I До-Ми-Соль`; ноты `до ре ми соль ля`;
- D025 audio mock: 14/14 — `startFlow` не создаёт осцилляторов,
  `setFlowStar` не двигает фон, `duck` отсутствует, `addStarVoice`/halo/
  glint создают только конечные голоса, `tickFlow` срабатывает в паузе,
  `stopFlow` очищает созвездие. Временная страница удалена.

Полный цикл Task 2 проверялся временной страницей до изменения правила
фразы (23/23 ok): +1/+8/+15, рой на 50, заряд 100, захват 250, свет в
захваченную звезду 300, диссонанс, финальный экран и `Escape`. Логика
захвата, счёта и финала не менялась; после D021 правило фразы проверено
отдельной страницей (31/31 ok, файл удалён после прогона):

```text
S-D-T без стартовой T                      рой создан
D-S, T-S-D-T, S-S                          рой создан
цвет Q/R, ранняя тоника                    рой не создан, свет цел
смена звезды                               фраза сброшена, свет цел
диссонанс                                  buffer 0, charge 40 цел
рой доставил 39 в звезду                   charge 39
HUD: S → T · 1 / 2, S → D → [T]           2 / 2
RESULT OK
```

MIDI D022 проверялся отдельной временной страницей (36/36 ok, файл удалён
после прогона):

```text
C major inversion, Cmaj7, Am7, C6 by bass   распознаны
first out-of-key D major                    выбрана major-2, buffer 8
first A minor                               выбрана minor-0
C → F → G → C                               рой 47 в major-0
early tonic                                 шаги 0, target сохранён, 24 света
chromatic / dim first                       buffer 0, target null
noteOn arpeggio 60/64/67                    buffer 8, target major-0
held chord                                  повторно не начислен
noteOn F/G/C                                два шага, рой в major-0
channel 10, CC123                           игнор / panic
RESULT OK
```

Поток D023 проверялся отдельной временной страницей (26/26 ok, файл
удалён после прогона):

```text
newGame map by default, T → flow, buffer сохраняется
MIDI note +1, noteOff не тратит свет
C major диатоничен, D major модулирует в major-2
кластер и dim принимаются, dim даёт tension, свет цел
dissonance() в потоке теряет 0, buffer цел
flowTick двигает свет в звезду и опустошает ядро
100 заряда → capture, голос звезды, score 0
newGame сохраняет режим; карта и overflow работают
RESULT OK
```

UI режима проверялся отдельной страницей (12/12 ok): классы `flow-mode`,
подписи «режим: поток»/«резонанс», `aria-pressed`, ручной `quiet`,
отсутствие финала в потоке и финал со счётом в карте.


`requestMIDIAccess` → имя устройства в кнопке → noteOn-аккорд →
hotplug второго входа → disconnect снимает обработчики. Октавное
удвоение проверено отдельно (6/6 ok): +1 за ноту, но аккорд не
начисляется повторно. Живой контроллер всё ещё требует ручной проверки.

## Журнал

- 2026-11-29 — создан каркас, данные и документация.
- 2026-11-29 — Task 1: сцена 24 тональностей, пэд аккордов/нот, звук,
  HUD и ввод; `smoke.py` расширен до 79 проверок; headless-прогон
  подтвердил фразу, буфер, переключение колец и минорные аккорды.
- 2026-11-29 — Task 2: `state.score/captured/finished/particles/swarms/
  flashes`; фраза с бонусом 15 и роем, заряд и захват, диссонанс,
  счёт с переполнением, финальный экран; `playPhrase/playCapture/
  playDissonance`; частицы, рой и вспышки в сцене; HUD заряда, звёзд
  и очков; удержание нот; `smoke.py` — 93 проверки; headless полный
  цикл 23/23 ok.
- 2026-11-29 — D021: фраза стала правилом «два шага `S`/`D` в любом
  порядке → тоника»; стартовая тоника не обязательна, `state.phrase`
  хранит `steps`, HUD показывает фактические шаги, цветные аккорды
  шагами не считаются; `smoke.py` 93 ok, headless-проверка правила
  31/31 ok.
- 2026-11-29 — D022: Web MIDI. Первый мажорный/минорный аккорд объявляет
  тонику и `phrase.targetStarId`, даже вне текущего лада; `S/D → T`
  завершает фразу роем в цель. `triadOf` понимает 3 и 4 ноты, `midi.js`
  делает debounce 70 мс, блокирует удержанный аккорд и паникует по
  `CC120/123`/blur/hidden/disconnect. Добавлены кнопка `MIDI`,
  `playMidiNote`, `smoke.py` 100 ok, headless MIDI 36/36 ok.
- 2026-11-29 — D023: поток P0. `state.mode`, карта/поток (`T`), свободная
  гармония без диссонанса, `tension`, свободная модуляция, `flowTick`,
  захват как голос звезды, дрон/пэд/`playMidiChord`/`addStarVoice`,
  MIDI note-off/`CC64`/реальные октавы, `settleMs` 140, тихий HUD (`H`).
  `smoke.py` 108 ok; headless поток 26/26, UI 12/12; браузерный прогон
  `index.html` без `ошибка:`.
- 2026-11-29 — D025: дрон убран. `startFlow` создаёт только шину и длинный
  `space`-реверб; `spaceSend` даёт «воздух» из хвостов действий. Захват
  запоминается как голос созвездия и отвечает `_playHalo`; `tickFlow`
  раз в 12–22 с играет один `_playGlint` в паузе. `duck` удалён,
  `smoke.py` 139 ok.
- 2026-11-29 — D026: встроенный английский (`?lang=en`) и SEO-страницы.
  `js/i18n.js` переводит HUD/title/aria/MIDI и переключает нотацию на
  C-D-E; `ru/`, `en/`, `css/landing.css`, `robots.txt` и `sitemap.xml`
  добавлены; `smoke.py` 139 ok.

## Правила, которые легко нарушить

- Не добавлять `type="module"`, `import`, `export`, npm, CDN, внешние
  шрифты/картинки/сэмплы.
- Не переписывать `js/data.js` вручную: только `python tools/combolist.py`.
- Не менять `CFG.phrase`, `CFG.gain`, `CFG.captureCost`, `CFG.midi` без
  записи в `DECISIONS.md`.
- `midi.js` не мутирует `state`: только `pressMidiNote`/`pressMidiChord`/
  `releaseMidiNote`/`releaseAllMidiNotes` и `getGameMode`.
- Не уменьшать `star.charge` и не сбрасывать `star.captured`; диссонанс
  трогает только `buffer` и `phrase.steps`, а в потоке не трогает ничего.
- Не обнулять `buffer` мимо `launchSwarm()`: свет уходит из ядра роем,
  а `flowTick` — единственное автоуменьшение в потоке; `addBuffer` —
  единственная точка рождения частиц.
- Не смешивать HARMONIA-модули (запись, форма, грув, исследование) с
  игрой: это другой продукт.
- Не копировать Auralux-арт, звук, уровни и текст; брать только общие
  принципы.
- Не коммить сгенерированные `smoke-*.txt` и временные файлы.
