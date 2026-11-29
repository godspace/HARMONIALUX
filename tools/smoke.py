#!/usr/bin/env python3
"""HARMONIALUX · лёгкая проверка каркаса без браузера и зависимостей.

Проверяет:
  * обязательные файлы и папки;
  * 24 комбо в data/COMBOLIST.csv (12 мажорных + 12 минорных);
  * встроенный CSV в js/data.js;
  * отсутствие ES-модулей и внешних script/stylesheet в index.html;
  * ключевые игровые константы в js/config.js.

    python tools/smoke.py
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FAILS: list[str] = []
OKS: list[str] = []


def check(condition: bool, message: str) -> None:
    if condition:
        OKS.append(message)
    else:
        FAILS.append(message)


def main() -> int:
    required = [
        "index.html",
        "css/base.css",
        "css/landing.css",
        "js/util.js",
        "js/config.js",
        "js/i18n.js",
        "js/data.js",
        "ru/index.html",
        "en/index.html",
        "robots.txt",
        "sitemap.xml",
        "LICENSE",
        "data/COMBOLIST.csv",
        "tools/combolist.py",
        "README.md",
        ".clinerules",
        "docs/GAME_DESIGN.md",
        "docs/ARCHITECTURE.md",
        "docs/DECISIONS.md",
        "docs/ROADMAP.md",
        "docs/CLINE_HANDOFF.md",
        "docs/CLINE_TASK.md",
        "docs/START_PROMPT.md",
    ]
    for rel in required:
        check((ROOT / rel).is_file(), f"файл на месте: {rel}")

    csv_path = ROOT / "data" / "COMBOLIST.csv"
    if csv_path.is_file():
        text = csv_path.read_text(encoding="utf-8")
        blocks = re.findall(r"^КОМБО\s*(\d+)\s*,\s*КОМБО\s*(\d+)\s*$", text, re.M)
        check(len(blocks) == 12, "COMBOLIST: 12 пар комбо")
        ids = [int(x) for pair in blocks for x in pair]
        check(len(ids) == 24 and len(set(ids)) == 24, "COMBOLIST: 24 уникальных комбо")
        major = [int(a) for a, _ in blocks]
        minor = [int(b) for _, b in blocks]
        check(major == list(range(1, 13)), "COMBOLIST: мажорные комбо 1..12")
        check(minor == list(range(13, 25)), "COMBOLIST: минорные комбо 13..24")
        check(len(re.findall(r"^КОМБО", text, re.M)) == 12, "COMBOLIST: нет лишних блоков")

    data_path = ROOT / "js" / "data.js"
    if data_path.is_file():
        data = data_path.read_text(encoding="utf-8")
        check("const CSV = `" in data, "data.js: встроенный CSV")
        check("const COMBOS = {}" in data, "data.js: объект COMBOS")
        check("const ORDER" in data, "data.js: маршрут ORDER")

    index_path = ROOT / "index.html"
    if index_path.is_file():
        html = index_path.read_text(encoding="utf-8")
        check('type="module"' not in html, "index.html: нет ES-модулей")
        check(not re.search(r"<script[^>]+src=[\"']https?://", html, re.I),
              "index.html: нет внешних script")
        check(not re.search(r"<link[^>]+rel=[\"']stylesheet[\"'][^>]+href=[\"']https?://",
                            html, re.I),
              "index.html: нет внешних stylesheet")
        check("HARMONIALUX" in html, "index.html: название проекта")

    config_path = ROOT / "js" / "config.js"
    if config_path.is_file():
        cfg = config_path.read_text(encoding="utf-8")
        check("captureCost: 100" in cfg, "config.js: captureCost = 100")
        check("tonic: 'T'" in cfg and "intermediates: ['S', 'D']" in cfg
              and "minSteps: 2" in cfg,
              "config.js: фраза «тоника + 2 шага S/D + тоника»")
        check("major: 12" in cfg and "minor: 12" in cfg, "config.js: 12 + 12 звёзд")
        check("note: 1" in cfg and "chord: 8" in cfg and "phrase: 15" in cfg,
              "config.js: экономика 1 / 8 / 15")

    # ===== Task 1: сцена и музыкальная основа =====
    js_dir = ROOT / "js"
    task_files = ["harmony.js", "scene.js", "audio.js", "game.js",
                  "midi.js", "input.js", "ui.js", "main.js"]
    for name in task_files:
        check((js_dir / name).is_file(), f"файл на месте: js/{name}")
    check((ROOT / "css" / "stage.css").is_file(), "файл на месте: css/stage.css")
    if (ROOT / "css" / "stage.css").is_file():
        stage = (ROOT / "css" / "stage.css").read_text(encoding="utf-8")
        check("flow-mode" in stage and "body.quiet" in stage and "#help-flow" in stage,
              "stage.css: режим потока и тихий HUD")

    if index_path.is_file():
        html = index_path.read_text(encoding="utf-8")
        check('id="scene"' in html and 'tabindex="0"' in html,
              "index.html: canvas #scene с tabindex")
        for hud in ["hud-key", "hud-chord", "hud-note",
                    "hud-function", "hud-buffer", "hud-status"]:
            check(f'id="{hud}"' in html, f"index.html: HUD #{hud}")
        check('aria-live="polite"' in html, "index.html: #hud-status aria-live")
        check('id="btn-midi"' in html and 'id="btn-midi-label"' in html,
              "index.html: кнопка MIDI с подписью")
        chords = re.findall(r'data-chord="(Key[QWERF])"', html)
        check(chords == ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyF"],
              "index.html: пять кнопок аккордов Q W E R F")
        notes = re.findall(r'data-note="([0-4])"', html)
        check(notes == ["0", "1", "2", "3", "4"],
              "index.html: пять кнопок нот 0..4")
        order = re.findall(r'<script[^>]+src="(js/[^"]+)"', html)
        check(order == ["js/util.js", "js/config.js", "js/i18n.js", "js/data.js",
                        "js/harmony.js", "js/scene.js", "js/audio.js",
                        "js/game.js", "js/midi.js", "js/input.js",
                        "js/ui.js", "js/main.js"],
              "index.html: порядок classic-скриптов")
        check('href="css/stage.css"' in html, "index.html: подключён stage.css")
        check("<noscript>" in html, "index.html: есть noscript")
        check('id="lang-link"' in html and 'id="about-link"' in html,
              "index.html: переключатель языка и ссылка на описание")
        check('rel="canonical"' in html and 'hreflang="en"' in html,
              "index.html: canonical и hreflang")
        check('application/ld+json' in html, "index.html: JSON-LD WebApplication")

    # ===== Локализация и SEO-страницы =====
    for rel, lang in [("ru/index.html", "ru"), ("en/index.html", "en")]:
        path = ROOT / rel
        if not path.is_file():
            continue
        page = path.read_text(encoding="utf-8")
        check(f'<html lang="{lang}">' in page, f"{rel}: lang={lang}")
        check('rel="canonical"' in page, f"{rel}: canonical")
        check('application/ld+json' in page, f"{rel}: JSON-LD")
        check('FAQPage' in page and 'WebApplication' in page,
              f"{rel}: разметка приложения и FAQ")
        check('css/landing.css' in page, f"{rel}: подключён landing.css")

    i18n_path = ROOT / "js" / "i18n.js"
    if i18n_path.is_file():
        i18n = i18n_path.read_text(encoding="utf-8")
        for token in ["var I18N", "function init", "MutationObserver",
                      "lang-link", "?lang=en", "P.notation"]:
            check(token in i18n, f"js/i18n.js: {token}")
        check("import " not in i18n and "export " not in i18n and "fetch(" not in i18n,
              "js/i18n.js: classic JS без модулей и fetch")

    robots = ROOT / "robots.txt"
    sitemap = ROOT / "sitemap.xml"
    if robots.is_file():
        check("Sitemap: https://godspace.github.io/HARMONIALUX/sitemap.xml"
              in robots.read_text(encoding="utf-8"), "robots.txt: ссылка на sitemap")
    if sitemap.is_file():
        xml = sitemap.read_text(encoding="utf-8")
        check(xml.count("<loc>") == 3, "sitemap.xml: три страницы")
        check("HARMONIALUX/en/" in xml and "HARMONIALUX/ru/" in xml,
              "sitemap.xml: ru и en")

    # Ключевые имена API и запрет мутаций state вне game.js.
    api = {
        "harmony.js": ["const TONICS", "function starFor", "function chordsForStar",
                       "function chordByCode", "function classifyTriad",
                       "function phraseFunction", "function describeStar",
                       "function noteWindow", "function noteMidi",
                       "function triadOf", "function starForTriad",
                       "function samePcs", "NOTE_DEGREES", "natural7"],
        "scene.js": ["const Scene", "init(canvas)", "resize()", "draw(state, now)",
                     "hitStar(x, y)", "starPoint(star)", "setHover(id)",
                     "CFG.scene.dprCap"],
        "audio.js": ["const AudioEngine", "init()", "playSelect(star)",
                     "playChord(chord, star)", "playNote(note, star)",
                     "playMidiNote(midi, velocity)", "setMuted(flag)",
                     "createConvolver", "playMidiChord(notes", "setFlowMode",
                     "addStarVoice", "releaseMidiNote", "playTension", "startFlow",
                     "tickFlow(dt)", "spaceSend", "constellation", "_playHalo",
                     "_releasePad", "padVoices"],
        "game.js": ["const state =", "mode: 'map'", "function newGame", "function currentStar",
                    "function currentChords", "function currentNotes",
                    "function selectStar", "function selectStep",
                    "function selectRing", "function pressChord",
                    "function pressNote", "function pressMidiNote",
                    "function pressMidiChord", "targetStarId",
                    "function setGameMode", "function toggleGameMode",
                    "function getGameMode", "function tension", "function flowTick",
                    "function releaseMidiNote", "function pressMidiChordFlow",
                    "flowComplete", "flowCarry", "tickFlow(step)",
                    "function toggleMute", "function togglePause"],
        "midi.js": ["const Midi", "function init", "function connect",
                    "function disconnect", "function panic",
                    "function onMidiMessage", "settleMs",
                    "pressMidiChord", "pressMidiNote", "requestMIDIAccess",
                    "sustain", "releaseMidiNote", "setSustain"],
        "input.js": ["function initInput", "KeyQ", "KeyW", "KeyE", "KeyR", "KeyF",
                     "BracketLeft", "Digit0", "pointerdown", "AudioEngine.init()",
                     "Scene.setHover", "KeyT", "KeyH", "toggleGameMode"],
        "ui.js": ["const UI", "init()", "paint(gameState)",
                  "announce(text)", "flash(text", "setMode", "toggleQuiet",
                  "poke", "quiet"],
        "main.js": ["function boot", "function frame", "requestAnimationFrame",
                    "visibilitychange", "HARMONIALUX", "Midi.init",
                    "pressMidiChord", "starForTriad", "setGameMode",
                    "releaseMidiNote", "tension"],
    }
    for name, tokens in api.items():
        path = js_dir / name
        if not path.is_file():
            continue
        src = path.read_text(encoding="utf-8")
        missing = [tok for tok in tokens if tok not in src]
        check(not missing, f"js/{name}: API на месте" +
              (f" (нет: {missing})" if missing else ""))
        check("import " not in src and "export " not in src,
              f"js/{name}: classic JS без модулей")
        check("fetch(" not in src, f"js/{name}: без fetch")
    for name in ["scene.js", "audio.js", "midi.js", "input.js", "ui.js"]:
        path = js_dir / name
        if not path.is_file():
            continue
        check(not re.search(r"\bstate\.[A-Za-z_$]+\s*=", path.read_text(encoding="utf-8")),
              f"js/{name}: не мутирует state")
    audio_path = js_dir / "audio.js"
    if audio_path.is_file():
        audio_src = audio_path.read_text(encoding="utf-8")
        check("drone" not in audio_src.lower() and "duck(" not in audio_src,
              "audio.js: D025 без дрона и ducking")

    # ===== Task 2: частицы, фраза, захват =====
    if index_path.is_file():
        html = index_path.read_text(encoding="utf-8")
        for hud in ["hud-charge", "hud-progress", "hud-score",
                    "hud-charge-label", "btn-mode", "btn-mode-label",
                    "app-sub", "help-flow"]:
            check(f'id="{hud}"' in html, f"index.html: HUD #{hud}")
        check('class="hud-item hud-stat-item"' in html
              and 'class="hud-item hud-function-item"' in html,
              "index.html: элементы HUD с классами режима")
        check('id="final"' in html and 'id="final-score"' in html
              and 'id="final-time"' in html and 'id="btn-continue"' in html,
              "index.html: финальный экран со счётом, временем и кнопкой")
        check(bool(re.search(r'<div[^>]+id="final"[^>]*\bhidden\b', html)),
              "index.html: финальный экран скрыт по умолчанию")

    if config_path.is_file():
        cfg = config_path.read_text(encoding="utf-8")
        check("captureScore: 250" in cfg, "config.js: captureScore = 250")
        check("overflowScore: 1" in cfg, "config.js: overflowScore = 1")
        check("noteHoldRepeatMs" in cfg, "config.js: повтор нот при удержании")
        check("max: 700" in cfg, "config.js: лимит декоративных частиц 700")
        check("midi:" in cfg and "settleMs: 140" in cfg and "echo: 0.32" in cfg,
              "config.js: параметры Web MIDI")
        check("flow:" in cfg and "transferPerSecond: 2.2" in cfg
              and "voiceMax: 4" in cfg and "quietHideMs: 6500" in cfg
              and "sustainController: 64" in cfg
              and "spaceLevel: 0.24" in cfg and "haloLevel: 0.018" in cfg
              and "glintMaxMs: 22000" in cfg and "captureBaseMidi: 60" in cfg
              and "drone" not in cfg.lower(),
              "config.js: поток D025 (пространство, отклик, глинты, сигнал)")

    task2_api = {
        "game.js": ["function updateGame", "function launchSwarm", "function arrive",
                    "function capture", "function dissonance", "function completePhrase",
                    "function advancePhrase", "function resetPhrase", "function addBuffer",
                    "function addScore", "phrase.steps",
                    "CFG.phrase.minSteps", "CFG.phrase.intermediates",
                    "particles: []", "swarms: []", "flashes: []",
                    "score: 0", "captured: 0", "finished: false"],
        "scene.js": ["_drawParticles", "_drawSwarms", "_drawFlashes",
                     "star.charge", "CFG.captureCost", "reducedMotion"],
        "audio.js": ["playPhrase(star)", "playCapture(star)", "playDissonance()",
                     "[0, 7, 12, minor ? 15 : 16]", "spaceSend"],
        "ui.js": ["showFinal", "hideFinal", "isFinalOpen", "formatTime", "phraseLabel"],
        "main.js": ["updateGame(dt)", "dissonance"],
    }
    for name, tokens in task2_api.items():
        path = js_dir / name
        if not path.is_file():
            continue
        src = path.read_text(encoding="utf-8")
        missing = [tok for tok in tokens if tok not in src]
        check(not missing, f"js/{name}: API Task 2 на месте" +
              (f" (нет: {missing})" if missing else ""))

    check(not (ROOT.parent / "RITHM").exists(), "RITHM не используется")

    for line in OKS:
        print(f"ok   {line}")
    for line in FAILS:
        print(f"FAIL {line}")
    print(f"\n{len(OKS)} ok, {len(FAILS)} fail")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
