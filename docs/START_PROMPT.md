# HARMONIALUX — стартовый prompt

Скопировать всё ниже в новое окно Cline, открытое на папке
`C:\Users\godspace\Desktop\PROJECTS\HARMONIALUX`.

---

Ты работаешь в проекте **HARMONIALUX** —
`C:\Users\godspace\Desktop\PROJECTS\HARMONIALUX`.

Это отдельная минималистичная гармоническая игра: 24 тональности на двух
кольцах, аккорды превращаются в свет, фраза «два шага → тоника»
запускает рой частиц, рой захватывает звёзды. Вдохновение — Auralux
(частицы, захват, минимализм) и HARMONIA (музыкальная теория, данные,
нотация).
Это **не** HARMONIA и не её форк: не подключай её модули записи, формы,
грува, исследования и не копируй её сцены целиком.

## Первое: прочитай

Строго в этом порядке:

1. `.clinerules`
2. `README.md`
3. `docs/GAME_DESIGN.md`
4. `docs/ARCHITECTURE.md`
5. `docs/DECISIONS.md`
6. `docs/ROADMAP.md`
7. `docs/CLINE_TASK.md` — это твоё задание
8. `docs/AURALUX_REFERENCE.md`
9. `js/config.js`, `js/util.js`, `js/data.js`
10. `index.html`, `css/base.css`

`js/data.js` содержит встроенный CSV. Не редактируй его вручную:
источник — `data/COMBOLIST.csv`, генератор — `tools/combolist.py`.

## Состояние

Каркас и документация готовы. Игровых модулей ещё нет:
`js/harmony.js`, `js/audio.js`, `js/scene.js`, `js/game.js`,
`js/input.js`, `js/ui.js`, `js/main.js` отсутствуют;
`index.html` — placeholder.

## Твоя задача — Task 1

Реализовать **сцену и музыкальную основу** по `docs/CLINE_TASK.md`:

- заменить placeholder на canvas-сцену с ядром и двумя кольцами;
- 24 звезды: 12 мажорных снаружи, 12 минорных внутри, относительные
  пары на одном луче;
- выбор звезды кликом/тапом, `←/→/↑/↓`, `Tab`;
- пять аккордов `Q/W/E/R/F` и пять нот `J/I/O/P/[`;
- `harmony.js` с `TONICS`, `chordsForStar`, `classifyTriad`,
  `noteWindow`, `describeStar`;
- `audio.js` с ленивым `AudioContext`, аккордом, нотой, выбором, mute;
- `game.js` с состоянием, выбором, `pressChord`, `pressNote`;
- `ui.js` с DOM-HUD и `aria-live`;
- `main.js` с boot, rAF, первым жестом и обработкой ошибок;
- `css/stage.css` с адаптивом и `prefers-reduced-motion`.

В Task 1 **не входят**: частицы, рой, заряд, захват, счёт, финал,
диссонанс как наказание, MIDI, сохранение, враги, таймер.

## Жёсткие ограничения

- Статический сайт без сборки: HTML/CSS + classic JS.
- Никаких `type="module"`, `import`, `export`, npm, CDN, внешних
  шрифтов, картинок и сэмплов.
- Всё должно работать через `file://`.
- Скрипты подключаются в порядке из `docs/ARCHITECTURE.md` §3.
- `data/COMBOLIST.csv` — единственный источник тональностей.
- Не менять `CFG.phrase`, `CFG.gain`, `CFG.captureCost` без
  `docs/DECISIONS.md`.
- `charge` и `captured` в Task 1 не используются; не добавляй их логику.
- Не рисовать HUD в canvas: HUD — DOM.
- Не копировать арт, звук, уровни и текст Auralux.
- Не коммитить сгенерированные `smoke-*.txt`, `_*.txt`, `smoke.html`.

## Порядок работы

1. Проверь исходное состояние:
   `python tools/combolist.py --check` и `python tools/smoke.py`.
2. Составь короткий план по файлам и покажи его.
3. Реализуй `harmony.js` → `game.js` → `scene.js` → `audio.js` →
   `input.js` → `ui.js` → `main.js` → `index.html`/`stage.css`.
4. Проверь вручную сценарий из `docs/CLINE_TASK.md` §13.
5. Запусти проверки; исправь всё до кода 0.
6. Обнови `docs/CLINE_HANDOFF.md`: что создано, какие API получились,
   результаты проверок, что осталось на Task 2.

## Критерии готовности

- `index.html` открывается через `file://` без ошибок в консоли.
- Видны ровно 24 звезды, 12 + 12, пары на одном луче.
- Выбор звезды работает мышью, тапом и клавиатурой.
- Пять аккордов и пять нот звучат и обновляют HUD.
- До первого жеста звука нет; после — есть; `M` работает.
- Буфер растёт на 8/1 и не превышает 120.
- На 360×640 и 1440×900 ничего не обрезано.
- `python tools/combolist.py --check` — код 0.
- `python tools/smoke.py` — код 0.

Если требование противоречит `docs/ARCHITECTURE.md` или
`docs/DECISIONS.md`, сначала скажи об этом и предложи правку, а не
придумывай третье поведение. Не начинай Task 2, пока Task 1 не зелёный.
