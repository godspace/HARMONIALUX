/* HARMONIALUX · js/i18n.js — встроенный английский интерфейс.
   Модуль без сборки: подключается <script> после config.js и до data.js.
   Все модули делят глобальную область — имя I18N уникально.

   Подход взят из HARMONIA (js/i18n.js):
   · английский — не машинный перевод, а точный словарь подписей и title;
   · нотация переключается вместе с языком: C-D-E вместо до-ре-ми;
   · переводятся и текстовые узлы, и title/aria-label/placeholder;
   · игра переписывает подписи постоянно, поэтому MutationObserver
     переводит всё, что появилось после включения;
   · язык выбирается адресом ?lang=en; отдельная страница en/index.html
     остаётся статической точкой входа для поиска. Прогресс и настройки
     по-прежнему не сохраняются (D011), язык тоже живёт в адресе. */

var I18N = (function () {
  'use strict';

  const CYR = /[\u0400-\u04FF]/;
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
  const SPLITS = [' · ', ' ·', ': ', ' — ', ' / ', '· '];
  const SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1 };

  // ===== Словарь: русская строка → английская =====
  // Ключ — ровно тот текст, который стоит в разметке или в литерале js.
  // Музыкальные символы, ступени и ноты сюда не попадают: их ставит игра.
  const MAP = {
    // ===== Страница и HUD =====
    'HARMONIALUX — гармонические частицы': 'HARMONIALUX — harmonic particles',
    'два кольца': 'two rings',
    '24 тональности': '24 keys',
    'фраза': 'phrase',
    '2 шага → T': '2 steps → T',
    'два кольца · свободная гармония · созвездие отвечает':
      'two rings · free harmony · the constellation answers',
    'два кольца · 24 тональности · фраза 2 шага → T':
      'two rings · 24 keys · phrase 2 steps → T',
    'тональность': 'key',
    'последний аккорд': 'last chord',
    'последняя нота': 'last note',
    'свет': 'light',
    'заряд': 'charge',
    'резонанс': 'resonance',
    'звёзды': 'stars',
    'очки': 'score',
    'режим: поток': 'mode: flow',
    'режим: карта': 'mode: map',
    'звук вкл': 'sound on',
    'звук выкл': 'sound off',
    'пауза': 'pause',
    'продолжить': 'continue',
    'продолжаем': 'continuing',
    'счёт': 'score',
    'время': 'time',

    // ===== Финальный экран =====
    'все 24 тональности': 'all 24 keys',
    'продолжить свободную игру': 'continue free play',
    '— новая сессия': '— new session',
    'все 24 звезды захвачены': 'all 24 stars captured',

    // ===== Панель и кнопки =====
    'аккорды': 'chords',
    'ноты': 'notes',
    'сцена': 'stage',
    'Карта: фраза 2 шага → T · нажмите для потока':
      'Map: phrase 2 steps → T · click for flow',
    'Поток: свободная гармония · нажмите для карты':
      'Flow: free harmony · click for the map',
    'Подключить MIDI-клавиатуру': 'Connect a MIDI keyboard',
    'MIDI: выкл': 'MIDI: off',
    'MIDI: вкл': 'MIDI: on',
    'MIDI: нет API': 'MIDI: no API',
    'MIDI: нет устройства': 'MIDI: no device',
    'MIDI: ошибка': 'MIDI: error',
    'MIDI: доступ…': 'MIDI: access…',
    'MIDI: отключён': 'MIDI: disconnected',
    'MIDI: sustain вкл': 'MIDI: sustain on',
    'MIDI: sustain выкл': 'MIDI: sustain off',
    'MIDI: вход не найден · подключите клавиатуру':
      'MIDI: no input found · connect a keyboard',
    'MIDI: устройство отключено': 'MIDI: device disconnected',
    'Web MIDI не поддерживается этим браузером':
      'Web MIDI is not supported by this browser',
    'Web MIDI не поддерживается · игра работает без MIDI':
      'Web MIDI is not supported · the game works without MIDI',
    'MIDI-доступ открыт, но вход не найден · нажмите, чтобы закрыть':
      'MIDI access is open, but no input was found · click to close',
    'нет доступа к Web MIDI': 'no Web MIDI access',

    // ===== aria-label и title =====
    'Сцена: два кольца тональностей': 'Stage: two rings of keys',
    'Круг из 24 тональностей: 12 мажорных на внешнем кольце и 12 относительных минорных на внутреннем. Выбор — клик, Tab или стрелки.':
      'A circle of 24 keys: 12 major keys on the outer ring and 12 relative minor keys on the inner ring. Select with a click, Tab or the arrow keys.',
    'Пэд аккордов и нот': 'Chord and note pad',
    'Язык и описание': 'Language and overview',
    'Язык интерфейса — английский': 'Interface language — English',
    'Русский интерфейс': 'Russian interface',
    'О проекте HARMONIALUX': 'About HARMONIALUX',
    'Как устроена HARMONIALUX: обзор, управление, вопросы':
      'How HARMONIALUX works: overview, controls, questions',

    // ===== Стартовая подсказка и help =====
    'клик по звезде · W/E → F — фраза · MIDI: первый аккорд — цель · T — поток · H — тихий HUD':
      'click a star · W/E → F — phrase · MIDI: the first chord sets the target · T — flow · H — quiet HUD',
    'поток · играй свободно · свет сам течёт к звезде · T — карта · H — тихий HUD':
      'flow · play freely · light flows to the star by itself · T — map · H — quiet HUD',
    'два шага': 'two steps',
    'в любом порядке, затем': 'in any order, then',
    '— фраза': '— phrase',
    '— тоника': '— tonic',
    '— кольцо': '— ring',
    '— поток': '— flow',
    '— тихий HUD': '— quiet HUD',
    '— заново': '— new session',
    '— звук': '— sound',
    '— пауза': '— pause',
    'поток': 'flow',
    'играй свободно': 'play freely',
    'играй свободно, любой аккорд — цвет': 'play freely, any chord is a colour',
    'любой аккорд — цвет': 'any chord is a colour',
    'свет сам течёт к звезде': 'light flows to the star by itself',
    'первый аккорд задаёт тонику и цель': 'the first chord sets the tonic and target',
    'поток: играй свободно, любой аккорд — цвет · свет сам течёт к звезде':
      'flow: play freely, any chord is a colour · light flows to the star by itself',
    '— карта': '— map',
    '— вернуть/скрыть HUD': '— show/hide the HUD',
    '— выбор звезды': '— select a star',
    'MIDI — первый аккорд задаёт тонику и цель':
      'MIDI — the first chord sets the tonic and target',
    'Для игры нужен JavaScript: откройте index.html в браузере с включёнными скриптами.':
      'JavaScript is required: open index.html in a browser with scripts enabled.',

    // ===== Сообщения игры =====
    'фраза готова · вернись в тонику': 'phrase ready · return to the tonic',
    'рано в тонику': 'too early for the tonic',
    'нужно ещё': 'need',
    'шаг': 'step',
    'шага': 'steps',
    'сыграй ещё': 'play',
    'фраза собрана': 'phrase complete',
    'рой отправлен': 'swarm sent',
    'каденция': 'cadence',
    'свет устремился к звезде': 'the light rushed to the star',
    'цель': 'target',
    'играй S/D → T': 'play S/D → T',
    'центр': 'center',
    'свет вернулся в': 'light returned to',
    'очков': 'points',
    'голос': 'voice',
    'пробуждён': 'awakened',
    'все голоса пробуждены · продолжай играть':
      'all voices awakened · keep playing',
    'захвачена': 'captured',
    'диссонанс': 'dissonance',
    'фраза и': 'phrase and',
    'света рассыпаны': 'light scattered',
    'фраза сброшена': 'phrase reset',
    'терять уже нечего': 'nothing left to lose',
    'света нет': 'no light',
    'сначала ноты или аккорды': 'play notes or chords first',
    'звук выключен': 'sound off',
    'звук включён': 'sound on',
    'интерфейс виден': 'interface visible',
    'тихий интерфейс · H — вернуть': 'quiet interface · H to bring it back',

    // ===== MIDI: динамические части =====
    'Аккорд': 'Chord',
    'Нота': 'Note',
    'ступень': 'degree',
    'комбо': 'combo',
    'MIDI · цель': 'MIDI · target',
    'MIDI: нет доступа': 'MIDI: no access',
    'MIDI: ошибка доступа': 'MIDI: access error',
    'MIDI: вход не найден': 'MIDI: no input found',
    'MIDI: подключён': 'MIDI: connected',
    'MIDI: device': 'MIDI: device',
    'MIDI: устройство': 'MIDI: device',

    // ===== Ошибки =====
    'неизвестная ошибка': 'unknown error',
    'не удалось запустить игру': 'could not start the game',
    'ошибка скрипта': 'script error',
    'необработанная ошибка': 'unhandled error',
    'обновите страницу; подробности в консоли браузера':
      'reload the page; details are in the browser console'
  };

  // ===== Шаблоны для строк с числами, нотами и названиями =====
  const RULES = [
    [/^Аккорд (.+) — (.+)$/, 'Chord $1 — $2'],
    [/^Нота (.+)$/, 'Note $1'],
    [/^ступень (.+) · (.+)$/, 'degree $1 · $2'],
    [/^новая сессия · (.+)$/, 'new session · $1'],
    [/^(.+) · комбо (\d+)$/, '$1 · combo $2'],
    [/^поток · играй свободно · свет течёт к звезде$/,
      'flow · play freely · light flows to the star'],
    [/^карта · фраза 2 шага → T$/, 'map · phrase 2 steps → T'],
    [/^рано в тонику · нужно ещё (\d+) (шаг|шага)$/,
      'too early for the tonic · need $1 more steps'],
    [/^шаг (\d+) \/ (\d+) · сыграй ещё (\d+)$/,
      'step $1 / $2 · play $3 more'],
    [/^фраза собрана · \+(\d+) · рой отправлен$/,
      'phrase complete · +$1 · swarm sent'],
    [/^каденция · \+(\d+) · свет устремился к звезде$/,
      'cadence · +$1 · the light rushed to the star'],
    [/^MIDI · цель (.+) · играй S\/D → T$/,
      'MIDI · target $1 · play S/D → T'],
    [/^центр · (.+)$/, 'center · $1'],
    [/^свет вернулся в (.+) · \+(\d+) очков$/,
      'light returned to $1 · +$2 points'],
    [/^заряд (.+) · (\d+) \/ (\d+)$/, 'charge $1 · $2 / $3'],
    [/^голос (.+) пробуждён · (\d+) \/ (\d+)$/,
      'voice $1 awakened · $2 / $3'],
    [/^захвачена (.+) · (\d+) \/ (\d+)$/, '$1 captured · $2 / $3'],
    [/^все 24 звезды захвачены · счёт (\d+) · время (.+)$/,
      'all 24 stars captured · score $1 · time $2'],
    [/^диссонанс · фраза и (\d+) света рассыпаны$/,
      'dissonance · phrase and $1 light scattered'],
    [/^диссонанс · фраза сброшена$/, 'dissonance · phrase reset'],
    [/^диссонанс · терять уже нечего$/, 'dissonance · nothing left to lose'],
    [/^MIDI подключён: (.+) · нажмите, чтобы отключить$/,
      'MIDI connected: $1 · click to disconnect'],
    [/^MIDI: (.+) · нажмите, чтобы отключить$/,
      'MIDI: $1 · click to disconnect'],
    [/^MIDI: (.+) отключено$/, 'MIDI: $1 disconnected'],
    [/^MIDI: (.+) · открой через http:\/\/localhost:8080$/,
      'MIDI: $1 · open via http://localhost:8080'],
    [/^MIDI: (.+) · игра работает без MIDI$/,
      'MIDI: $1 · the game works without MIDI'],
    [/^ошибка: (.+)$/, 'error: $1'],
    [/^новый аккорд · (.+)$/, 'new chord · $1']
  ];

  let on = false;
  let observer = null;

  function core(s) {
    const hit = MAP[s];
    if (hit != null) return hit;
    for (let i = 0; i < RULES.length; i++) {
      const m = RULES[i][0].exec(s);
      if (m) return applyRule(RULES[i][1], m);
    }
    return parts(s);
  }

  function parts(s) {
    for (let k = 0; k < SPLITS.length; k++) {
      const sep = SPLITS[k];
      if (s.indexOf(sep) === -1) continue;
      const list = s.split(sep);
      if (list.length < 2 || list.length > 6) continue;
      let changed = false;
      const out = list.map(part => {
        if (!CYR.test(part)) return part;
        const lead = /^\s*/.exec(part)[0];
        const trail = /\s*$/.exec(part)[0];
        const key = part.slice(lead.length, part.length - trail.length);
        const tr = core(key);
        if (tr == null) return part;
        changed = true;
        return lead + tr + trail;
      });
      if (changed) return out.join(sep);
    }
    return null;
  }

  function applyRule(rep, m) {
    const groups = [];
    for (let i = 1; i < m.length; i++) {
      const value = m[i];
      if (value == null) {
        groups.push('');
        continue;
      }
      groups.push(CYR.test(value) ? (core(value) == null ? value : core(value)) : value);
    }
    return rep.replace(/\$(\d)/g, (all, d) => {
      const value = groups[Number(d) - 1];
      return value == null ? '' : value;
    });
  }

  // Перевод с сохранением крайних пробелов: « · цель I » остаётся в своей
  // строке, иначе соседние <b>/<kbd> слиплись бы.
  function text(s) {
    if (!on || !s || !CYR.test(s)) return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const body = m[2];
    if (!body) return s;
    const out = core(body);
    return out == null ? s : m[1] + out + m[3];
  }

  function skipped(node) {
    return !!(node.closest && node.closest('[data-i18n-skip]'));
  }

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    const parent = node.parentNode;
    if (!parent || SKIP_TAGS[parent.nodeName] || skipped(parent)) return;
    const next = text(node.nodeValue);
    if (next !== node.nodeValue) node.nodeValue = next;
  }

  function translateAttrs(el) {
    if (!el || el.nodeType !== 1 || skipped(el)) return;
    for (let i = 0; i < ATTRS.length; i++) {
      const value = el.getAttribute(ATTRS[i]);
      if (!value) continue;
      const next = text(value);
      if (next !== value) el.setAttribute(ATTRS[i], next);
    }
  }

  function translateSubtree(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateTextNode(root);
      return;
    }
    if (root.nodeType !== 1) return;
    translateAttrs(root);
    if (SKIP_TAGS[root.nodeName] || skipped(root)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 1) {
          return SKIP_TAGS[node.nodeName] || node.hasAttribute('data-i18n-skip')
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let node = walker.nextNode();
    while (node) {
      if (node.nodeType === 1) translateAttrs(node);
      else translateTextNode(node);
      node = walker.nextNode();
    }
  }

  function onMutations(records) {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      if (record.type === 'characterData') translateTextNode(record.target);
      else if (record.type === 'attributes') translateAttrs(record.target);
      else {
        for (let j = 0; j < record.addedNodes.length; j++) {
          translateSubtree(record.addedNodes[j]);
        }
      }
    }
  }

  function enable() {
    if (on) return false;
    on = true;
    document.documentElement.setAttribute('lang', 'en');
    document.documentElement.classList.add('lang-en');
    const title = document.querySelector('title');
    if (title && title.textContent) title.textContent = text(title.textContent);
    const description = document.querySelector('meta[name="description"]');
    if (description) {
      description.setAttribute('content',
        'HARMONIALUX is a free browser-based harmonic game: two rings of 24 keys, chords and notes, light, phrases, capturing stars and a free-harmony flow mode. No installation.');
    }
    translateSubtree(document.body);
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS
    });
    return true;
  }

  function disable() {
    if (!on) return false;
    on = false;
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    document.documentElement.classList.remove('lang-en');
    document.documentElement.setAttribute('lang', 'ru');
    return true;
  }

  // Выбор языка живёт в адресе (?lang=en), а не в localStorage: прогресс
  // и настройки HARMONIALUX по-прежнему не сохраняются (D011).
  function init() {
    const match = /[?&]lang=([\w-]+)/.exec(location.search);
    const code = match ? match[1].toLowerCase() : '';
    const english = code.indexOf('en') === 0;
    const link = document.getElementById('lang-link');
    const about = document.getElementById('about-link');

    if (typeof P !== 'undefined' && P) P.notation = english ? 'letters' : 'sol';

    if (link) {
      if (english) {
        link.href = '?lang=ru';
        link.textContent = 'RU';
        link.setAttribute('lang', 'ru');
        link.setAttribute('hreflang', 'ru');
        link.title = 'Русский интерфейс';
      } else {
        link.href = '?lang=en';
        link.textContent = 'EN';
        link.setAttribute('lang', 'en');
        link.setAttribute('hreflang', 'en');
        link.title = 'English interface';
      }
    }
    if (about) {
      if (english) {
        about.href = 'en/';
        about.setAttribute('hreflang', 'en');
        about.setAttribute('lang', 'en');
        about.textContent = 'about';
        about.title = 'About HARMONIALUX';
      } else {
        about.href = 'ru/';
        about.setAttribute('hreflang', 'ru');
        about.setAttribute('lang', 'ru');
        about.textContent = 'о проекте';
        about.title = 'О проекте HARMONIALUX';
      }
    }

    if (english) enable();
    return english;
  }

  return {
    init,
    enable,
    disable,
    text,
    enabled: () => on,
    lang: () => (on ? 'en' : 'ru')
  };
})();
