/* HARMONIALUX · js/audio.js — синтез Web Audio без сэмплов и внешних файлов.
   AudioContext создаётся лениво в init() после первого жеста (input.js/UI).
   Модуль не читает DOM и не мутирует state: он только озвучивает решение. */

const AudioEngine = (function () {
  // Синтезированный импульс реверба: шум со спадом, 2–3 с. Файлов нет.
  function makeImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  // Панорама по позиции звезды на кольце: слева/справа от ядра.
  function panFor(star) {
    if (!star) return 0;
    const angle = typeof star.angle === 'number' ? star.angle : 0;
    return Math.max(-0.65, Math.min(0.65, Math.cos(angle) * 0.6));
  }

  // Панорама по позиции слота нотного ряда: левые ноты слева, правые справа.
  function notePan(note) {
    const slot = note && typeof note.slot === 'number' ? note.slot : 2;
    return Math.max(-0.5, Math.min(0.5, (slot - 2) * 0.18));
  }

  function outputFor(ctx, pan, dest) {
    const target = dest || AudioEngine.master;
    if (typeof ctx.createStereoPanner !== 'function') return target;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(target);
    return panner;
  }

  // В потоке эффекты идут в шину потока, а не прямо в мастер: её можно
  // приглушить/увести, не задевая карту.
  function flowOutput(ctx, pan) {
    return outputFor(ctx, pan, AudioEngine.flow ? AudioEngine.flow.bus : AudioEngine.master);
  }

  function reverbSend(ctx, source, amount) {
    if (!AudioEngine.reverb || !source) return;
    const send = ctx.createGain();
    // В потоке основной хвост даёт длинный `space`; общий реверб уводим
    // тише, чтобы два хвоста не складывались в мутное облако.
    send.gain.value = AudioEngine.flow ? amount * 0.6 : amount;
    source.connect(send);
    send.connect(AudioEngine.reverb);
  }

  // Длинный реверб потока: атмосфера из хвостов собственных нот, а не
  // из непрерывного источника. В карте посыл молча игнорируется.
  function spaceSend(ctx, source, amount) {
    if (!AudioEngine.flow || !AudioEngine.flow.space || !source) return;
    const send = ctx.createGain();
    send.gain.value = amount;
    source.connect(send);
    send.connect(AudioEngine.flow.space);
  }

  const engine = {
    ctx: null,
    master: null,
    reverb: null,
    muted: false,
    _failed: false,
    _flowWanted: false,
    _flowStarId: null,
    _flowStarObj: null,
    flow: null,             // шина и пространство потока, без непрерывного источника
    constellation: [],      // пробуждённые звёзды: данные для редких событий
    padVoices: [],          // активный MIDI-пэд: новый аккорд мягко снимает старый
    midiVoices: new Map(),  // midi note -> живой sustain-голос до noteOff
    ambientIn: 0,           // секунд до следующей редкой ноты созвездия
    _lastPadAt: 0,
    _lastGestureAt: 0,

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        if (this._flowWanted && !this.flow) this.startFlow(this._flowStar());
        return true;
      }
      if (this._failed) return false;
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) {
        this._failed = true;
        console.warn('HARMONIALUX: Web Audio недоступен — игра продолжится без звука');
        return false;
      }
      try {
        const ctx = new Ctor({ latencyHint: CFG.audio.latencyHint });
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : CFG.audio.master;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -18;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.008;
        comp.release.value = 0.3;
        master.connect(comp);
        comp.connect(ctx.destination);

        const convolver = ctx.createConvolver();
        convolver.buffer = makeImpulse(ctx, 2.4, 2.6);
        const wet = ctx.createGain();
        wet.gain.value = CFG.audio.reverb;
        convolver.connect(wet);
        wet.connect(master);

        this.ctx = ctx;
        this.master = master;
        this.reverb = convolver;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (this._flowWanted) this.startFlow(this._flowStar());
        return true;
      } catch (err) {
        this._failed = true;
        console.warn('HARMONIALUX: AudioContext не создан —',
          err && err.message ? err.message : err);
        return false;
      }
    },

    isReady() {
      return !!(this.ctx && this.master);
    },

    _touch() {
      if (this.ctx) this._lastGestureAt = this.ctx.currentTime;
    },

    // Тихий тон выбора: слышно, но не перебивает аккорд.
    playSelect(star) {
      if (!this.isReady() || this.muted) return;
      const ctx = this.ctx;
      this._touch();
      const t0 = ctx.currentTime + 0.005;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = midiToFreq(76 + ((star ? star.tonicPc : 0) % 12));
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.05, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
      osc.connect(gain);
      gain.connect(flowOutput(ctx, panFor(star)));
      reverbSend(ctx, gain, 0.25);
      spaceSend(ctx, gain, 0.3);
      osc.start(t0);
      osc.stop(t0 + 0.38);
    },

    // Аккорд — мягкая подложка из трёх осцилляторов с коротким хвостом.
    playChord(chord, star) {
      if (!this.isReady() || this.muted || !chord || !chord.pcs) return;
      const ctx = this.ctx;
      const out = flowOutput(ctx, panFor(star));
      this._touch();
      const t0 = ctx.currentTime + 0.01;
      const dur = 1.35;
      const level = 0.17 * CFG.audio.chord;
      chord.pcs.forEach((pc, i) => {
        const osc = ctx.createOscillator();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.value = midiToFreq(48 + pc);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(out);
        reverbSend(ctx, gain, 0.35);
        spaceSend(ctx, gain, 0.32);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      });
    },

    // Нота — колокол из трёх партиалов, короткий спад.
    playNote(note, star) {
      if (!this.isReady() || this.muted || !note) return;
      const ctx = this.ctx;
      const out = flowOutput(ctx, notePan(note));
      this._touch();
      const t0 = ctx.currentTime + 0.005;
      const base = midiToFreq(note.midi || 60);

      const partials = [[1, 1], [2.01, 0.42], [3.02, 0.18]];
      partials.forEach(partial => {
        const mult = partial[0];
        const amp = partial[1];
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = base * mult;
        const gain = ctx.createGain();
        const level = Math.max(0.0002, amp * CFG.audio.note * 0.55);
        const dur = 0.62 + 0.18 / mult;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level, t0 + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(out);
        reverbSend(ctx, gain, 0.4);
        spaceSend(ctx, gain, 0.3);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      });
    },

    // MIDI-нота: sustain-голос с настоящим noteOff. Velocity управляет не
    // только громкостью, но и яркостью фильтра — тихая нота звучит мягче.
    // Контроллер может иметь свой звук, поэтому echo оставляет отклик тихим.
    playMidiNote(midi, velocity) {
      const value = Math.round(Number(midi));
      if (!this.isReady() || this.muted || !isFinite(value)) return null;
      if (this.midiVoices.has(value)) this.releaseMidiNote(value);
      const ctx = this.ctx;
      const t0 = ctx.currentTime + 0.004;
      const vel = clamp(Number(velocity) || 0.7, 0.05, 1);
      const echo = CFG.midi && typeof CFG.midi.echo === 'number' ? CFG.midi.echo : 0.32;
      const base = midiToFreq(value);
      const out = flowOutput(ctx, clamp((value - 60) / 36, -0.5, 0.5));
      this._touch();

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1000 + 5600 * vel;
      filter.Q.value = 0.7;

      const gain = ctx.createGain();
      const level = Math.max(0.0002, CFG.audio.note * 0.55 * echo * (0.25 + 0.75 * vel));
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(level, t0 + 0.012);
      filter.connect(gain);
      gain.connect(out);
      reverbSend(ctx, gain, 0.4);
      spaceSend(ctx, gain, 0.34);

      // Верхние партиалы дают присутствие даже тогда, когда основной тон
      // MIDI-ноты находится ниже рабочего диапазона динамиков ноутбука.
      const partials = [
        [1, 1],
        [2.01, 0.38 + 0.1 * vel],
        [3.02, 0.16 + 0.1 * vel],
        [4.02, 0.05 + 0.04 * vel]
      ];
      const oscs = [];
      partials.forEach(partial => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = base * partial[0];
        const partialGain = ctx.createGain();
        partialGain.gain.value = partial[1];
        osc.connect(partialGain);
        partialGain.connect(filter);
        osc.start(t0);
        oscs.push(osc);
      });
      this.midiVoices.set(value, { gain, oscs, filter, velocity: vel });
      return value;
    },

    // noteOff: плавный release и остановка осцилляторов. Без этого
    // удерживаемые ноты звучали бы до перезагрузки или таймера.
    releaseMidiNote(midi) {
      const value = Math.round(Number(midi));
      const voice = this.midiVoices.get(value);
      if (!voice || !this.ctx) return false;
      this.midiVoices.delete(value);
      const t = this.ctx.currentTime;
      try {
        voice.gain.gain.cancelScheduledValues(t);
        voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), t);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      } catch (err) {
        voice.gain.gain.value = 0.0001;
      }
      voice.oscs.forEach(osc => {
        try { osc.stop(t + 0.45); } catch (err) { /* already stopped */ }
      });
      return true;
    },

    releaseAllMidi() {
      Array.from(this.midiVoices.keys()).forEach(midi => this.releaseMidiNote(midi));
    },

    // ===== Поток: пространство, пэд и события созвездия (D025) =====
    // Непрерывного дрона нет: на длинной сессии он становился навязчивым.
    // Атмосферу дают длинный реверб и редкие ответы уже захваченных звёзд.

    _flowStar() {
      return this._flowStarObj || null;
    },

    setFlowMode(active, star) {
      this._flowWanted = !!active;
      if (star) {
        this._flowStarObj = star;
        this._flowStarId = star.id;
      }
      if (active) {
        // До первого жеста ctx нет: init() создаст шину потока после жеста.
        if (this.ctx) this.startFlow(this._flowStar());
      } else {
        this.stopFlow();
      }
    },

    startFlow(star) {
      if (!this.ctx && !this.init()) return false;
      if (!this.ctx) return false;
      if (this.flow) {
        this.setFlowStar(star);
        return true;
      }
      this._lastPadAt = 0;
      this._lastGestureAt = 0;
      const ctx = this.ctx;
      const t = ctx.currentTime;
      const F = CFG.flow;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, t);
      bus.gain.exponentialRampToValueAtTime(F.busLevel || 0.78, t + 1.2);
      bus.connect(this.master);

      // Длинный «воздух» потока: вход в реверб, срезанный снизу, чтобы
      // хвосты не копили низ. Собственного источника звука у него нет.
      const space = ctx.createBiquadFilter();
      space.type = 'highpass';
      space.frequency.value = F.spaceHighpass || 170;
      space.Q.value = 0.3;
      const spaceTail = ctx.createConvolver();
      spaceTail.buffer = makeImpulse(ctx, F.spaceSeconds || 3.8, F.spaceDecay || 2.2);
      const spaceWet = ctx.createGain();
      spaceWet.gain.value = F.spaceLevel || 0.24;
      space.connect(spaceTail);
      spaceTail.connect(spaceWet);
      spaceWet.connect(bus);

      this.flow = { bus, space, spaceTail, spaceWet, active: true };
      this.constellation = [];
      this.ambientIn = Math.max(4, (F.glintMinMs || 12000) / 1000);
      this.setFlowStar(star);
      return true;
    },

    // Смена центра не двигает фон: следующая нота/пэд уже берут новую
    // тонику. Постоянного источника, который нужно перестраивать, больше нет.
    setFlowStar(star) {
      if (!star) return false;
      this._flowStarObj = star;
      this._flowStarId = star.id;
      return true;
    },

    // Редкая нота созвездия в паузе: один короткий высокий отклик раз в
    // 12–22 с. Это не фон и не дрон — событие, которое живёт только в хвосте
    // реверба и не звучит во время активной игры.
    tickFlow(dt) {
      if (!this.flow || !this.ctx || this.muted || this.ctx.state !== 'running') return false;
      const step = Math.max(0, Number(dt) || 0);
      if (step <= 0) return false;
      this.ambientIn = Math.max(0, this.ambientIn - step);
      if (this.ambientIn > 0) return false;
      const F = CFG.flow;
      const min = Math.max(4, (F.glintMinMs || 12000) / 1000);
      const max = Math.max(min + 2, (F.glintMaxMs || 22000) / 1000);
      this.ambientIn = min + Math.random() * (max - min);
      if (!this.constellation.length) return false;
      const idle = (F.glintIdleMs || 4500) / 1000;
      if (this._lastGestureAt && this.ctx.currentTime - this._lastGestureAt < idle) return false;
      const star = this.constellation[Math.floor(Math.random() * this.constellation.length)];
      this._playGlint(star);
      return true;
    },

    _playGlint(star) {
      if (!this.flow || !this.ctx || !star) return;
      const ctx = this.ctx;
      const F = CFG.flow;
      const t0 = ctx.currentTime + 0.02;
      const base = (F.glintBaseMidi || 60) + (((star.tonicPc % 12) + 12) % 12);
      const steps = [12, 19, 24];
      const semi = steps[Math.floor(Math.random() * steps.length)];
      const freq = midiToFreq(base + semi);
      const level = F.glintLevel || 0.014;
      const out = outputFor(ctx, panFor(star), this.flow.bus);
      [[1, 1], [2.004, 0.1]].forEach(part => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq * part[0];
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level * part[1], t0 + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.4);
        osc.connect(gain);
        gain.connect(out);
        reverbSend(ctx, gain, 0.18);
        spaceSend(ctx, gain, 0.65);
        osc.start(t0);
        osc.stop(t0 + 2.45);
      });
    },

    stopFlow() {
      this._releasePad(0.6);
      this._lastPadAt = 0;
      this._lastGestureAt = 0;
      this.ambientIn = 0;
      this.constellation = [];
      if (!this.flow || !this.ctx) {
        this.flow = null;
        return;
      }
      const f = this.flow;
      this.flow = null;
      const t = this.ctx.currentTime;
      try {
        f.bus.gain.cancelScheduledValues(t);
        f.bus.gain.setValueAtTime(Math.max(0.0001, f.bus.gain.value), t);
        f.bus.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      } catch (err) {
        f.bus.gain.value = 0.0001;
      }
      // Шина и её реверб больше не нужны. Таймер не трогает новый поток:
      // отключается именно старый объект.
      try {
        setTimeout(() => {
          try { f.bus.disconnect(); } catch (err) { /* already gone */ }
        }, 1500);
      } catch (err) { /* timer unavailable */ }
    },

    // Новый MIDI-аккорд не наслаивает пэды друг на друга: старый уходит
    // коротким кроссфейдом. Иначе длинные хвосты складывались в гул.
    _releasePad(fade) {
      if (!this.padVoices || !this.padVoices.length) return;
      const old = this.padVoices;
      this.padVoices = [];
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const hold = Math.max(0.08, typeof fade === 'number' ? fade : 0.3);
      old.forEach(voice => {
        try {
          voice.gain.gain.cancelScheduledValues(t);
          voice.gain.gain.setValueAtTime(Math.max(0.0001, voice.gain.gain.value), t);
          voice.gain.gain.exponentialRampToValueAtTime(0.0001, t + hold);
        } catch (err) {
          voice.gain.gain.value = 0.0001;
        }
        try { voice.osc.stop(t + hold + 0.1); } catch (err) { /* already stopped */ }
      });
    },

    // Захваченная звезда запоминается как голос созвездия, но больше не
    // звучит непрерывно. Её ответ — короткий высокий мотив, а в паузах
    // tickFlow может вернуть одну тихую ноту. Максимум voiceMax.
    addStarVoice(star, options) {
      if (!this.isReady() || !this.flow || !star) return null;
      if (this.constellation.some(voice => voice.id === star.id)) return null;
      const max = CFG.flow.voiceMax || 4;
      while (this.constellation.length >= max) this.constellation.shift();
      const voice = {
        id: star.id,
        tonicPc: star.tonicPc,
        mode: star.mode,
        angle: star.angle
      };
      this.constellation.push(voice);
      const silent = !!(options && options.silent);
      if (!this.muted && !silent) this._playHalo(voice);
      return voice;
    },

    // Высокий отклик после мотива захвата: не спорит с ним, начинается
    // через haloDelayMs и живёт только в ревербе. Это не остинато.
    _playHalo(star) {
      if (!this.flow || !this.ctx || !star) return;
      const ctx = this.ctx;
      const F = CFG.flow;
      const t0 = ctx.currentTime + (F.haloDelayMs || 520) / 1000;
      const base = 60 + (((star.tonicPc % 12) + 12) % 12);
      const steps = star.mode === 'minor' ? [12, 19, 27] : [12, 19, 28];
      const level = F.haloLevel || 0.018;
      const out = outputFor(ctx, panFor(star), this.flow.bus);
      steps.forEach((semi, i) => {
        const when = t0 + i * 0.13;
        const voiceGain = ctx.createGain();
        voiceGain.gain.setValueAtTime(0.0001, when);
        voiceGain.gain.exponentialRampToValueAtTime(level * (1 - i * 0.18), when + 0.05);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, when + 1.5 + i * 0.12);
        voiceGain.connect(out);
        reverbSend(ctx, voiceGain, 0.18);
        spaceSend(ctx, voiceGain, 0.6);
        [[1, 1], [2.004, 0.08]].forEach(part => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = midiToFreq(base + semi) * part[0];
          const gain = ctx.createGain();
          gain.gain.value = part[1];
          osc.connect(gain);
          gain.connect(voiceGain);
          osc.start(when);
          osc.stop(when + 1.75 + i * 0.12);
        });
      });
    },

    // Пэд по реальным MIDI-нотам: сохраняем октавы, а не схлопываем всё
    // в один регистр. Общие тоны следующего аккорда звучат мягче благодаря
    // медленной атаке и общему шинному фильтру.
    playMidiChord(notes, chord, star) {
      if (!this.isReady() || this.muted || !chord) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const gap = CFG.flow.gestureHoldMs / 1000;
      if (this._lastPadAt && now - this._lastPadAt < gap) return;
      this._lastPadAt = now;
      this._touch();
      const out = this.flow ? this.flow.bus : this.master;
      const list = [];
      if (Array.isArray(notes)) {
        notes.forEach(item => {
          const midi = Math.round(Number(item && item.midi != null ? item.midi : item));
          if (!isFinite(midi) || midi < 0 || midi > 127) return;
          const vel = clamp(Number(item && item.velocity) || 0.75, 0.1, 1);
          if (!list.some(v => v.midi === midi)) list.push({ midi, vel });
        });
      }
      if (!list.length && Array.isArray(chord.pcs)) {
        chord.pcs.forEach(pc => list.push({
          midi: 48 + (((Math.round(pc) % 12) + 12) % 12),
          vel: 0.72
        }));
      }
      const voices = list.slice(0, 6);
      if (!voices.length) return;
      this._releasePad(0.28);
      const padVoices = [];
      const t0 = now + 0.01;
      const attack = CFG.flow.padAttack;
      const hold = CFG.flow.padHold;
      const release = CFG.flow.padRelease;
      voices.forEach((item, index) => {
        const osc = ctx.createOscillator();
        osc.type = index === 0 ? 'triangle' : 'sine';
        osc.frequency.value = midiToFreq(item.midi);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1200 + 2600 * item.vel;
        filter.Q.value = 0.45;
        const gain = ctx.createGain();
        const level = CFG.flow.padLevel / Math.sqrt(voices.length) * (0.65 + 0.35 * item.vel);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(level, t0 + attack);
        gain.gain.setValueAtTime(level, t0 + attack + hold);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        reverbSend(ctx, gain, 0.32);
        spaceSend(ctx, gain, 0.3);
        osc.start(t0);
        osc.stop(t0 + attack + hold + release + 0.08);
        padVoices.push({ gain, osc });
      });
      this.padVoices = padVoices;
    },

    // Мягкое напряжение вместо красного диссонанса: тихий кластер,
    // который растворяется, не обрывая поток. Держим его в среднем
    // регистре, чтобы он был слышен, но не гудел.
    playTension() {
      if (!this.isReady() || this.muted) return;
      const ctx = this.ctx;
      const out = this.flow ? this.flow.bus : this.master;
      const star = this._flowStar();
      const tonic = star ? (((star.tonicPc % 12) + 12) % 12) : 0;
      const root = (CFG.flow.captureBaseMidi || 60) + tonic;
      this._touch();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1050;
      lp.Q.value = 0.6;
      lp.connect(out);
      const t0 = ctx.currentTime + 0.01;
      const freqs = [midiToFreq(root), midiToFreq(root + 1), midiToFreq(root + 6)];
      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0 + i * 0.035);
        gain.gain.exponentialRampToValueAtTime(0.012, t0 + i * 0.035 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.15);
        osc.connect(gain);
        gain.connect(lp);
        reverbSend(ctx, gain, 0.35);
        spaceSend(ctx, gain, 0.32);
        osc.start(t0 + i * 0.035);
        osc.stop(t0 + 1.25);
      });
    },

    // Завершённая фраза — короткое арпеджио вверх, тише аккорда.
    // В потоке оно идёт в шину потока и получает длинный хвост.
    playPhrase(star) {
      if (!this.isReady() || this.muted) return;
      const ctx = this.ctx;
      const out = flowOutput(ctx, panFor(star));
      const root = 60 + ((((star ? star.tonicPc : 0) % 12) + 12) % 12);
      const steps = star && star.mode === 'minor' ? [0, 3, 7, 12] : [0, 4, 7, 12];
      this._touch();
      const t0 = ctx.currentTime + 0.01;
      steps.forEach((semi, i) => {
        const when = t0 + i * 0.085;
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = midiToFreq(root + semi);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(0.08, when + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.42);
        osc.connect(gain);
        gain.connect(out);
        reverbSend(ctx, gain, 0.38);
        spaceSend(ctx, gain, 0.36);
        osc.start(when);
        osc.stop(when + 0.5);
      });
    },

    // Захват звезды — короткий восходящий мотив из её тонического
    // трезвучия: тоника → квинта → октава → терция сверху. Это консонанс
    // с тоникой, слышимый на ноутбуке, вместо низкого гонга.
    playCapture(star) {
      if (!this.isReady() || this.muted) return;
      const ctx = this.ctx;
      const t0 = ctx.currentTime + 0.01;
      const tonic = star ? (((star.tonicPc % 12) + 12) % 12) : 0;
      const base = (CFG.flow.captureBaseMidi || 60) + tonic;
      const minor = !!(star && star.mode === 'minor');
      const steps = [0, 7, 12, minor ? 15 : 16];
      const level = CFG.flow.captureLevel || 0.075;
      const dest = this.flow ? this.flow.bus : this.master;
      this._touch();
      steps.forEach((semi, i) => {
        const when = t0 + i * 0.14;
        const freq = midiToFreq(base + semi);
        const pan = clamp(panFor(star) + (i % 2 ? 0.08 : -0.08), -0.75, 0.75);
        const out = outputFor(ctx, pan, dest);
        const partials = [[1, 0.72], [2.005, 0.22], [3.01, 0.07]];
        partials.forEach(partial => {
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.value = freq * partial[0];
          const gain = ctx.createGain();
          const amp = level * partial[1] * (1 - i * 0.05);
          const dur = 0.95 + i * 0.22;
          gain.gain.setValueAtTime(0.0001, when);
          gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, amp), when + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
          osc.connect(gain);
          gain.connect(out);
          reverbSend(ctx, gain, 0.5);
          spaceSend(ctx, gain, 0.4);
          osc.start(when);
          osc.stop(when + dur + 0.05);
        });
      });
    },

    // Диссонанс — приглушённый кластер с быстрым спадом.
    playDissonance() {
      if (!this.isReady() || this.muted) return;
      const ctx = this.ctx;
      const out = outputFor(ctx, 0);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1400;
      lp.Q.value = 0.7;
      lp.connect(out);
      const t0 = ctx.currentTime + 0.005;
      const freqs = [196, 207.65, 220, 233.08];
      freqs.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        osc.type = i % 2 ? 'sawtooth' : 'triangle';
        osc.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.05, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
        osc.connect(gain);
        gain.connect(lp);
        reverbSend(ctx, gain, 0.5);
        osc.start(t0);
        osc.stop(t0 + 0.6);
      });
    },

    // Плавное приглушение мастера за 80 мс; AudioContext не останавливаем.
    setMuted(flag) {
      this.muted = !!flag;
      if (!this.ctx || !this.master) return;
      const param = this.master.gain;
      const t = this.ctx.currentTime;
      const target = this.muted ? 0 : CFG.audio.master;
      try {
        param.cancelScheduledValues(t);
        param.setValueAtTime(param.value, t);
        param.linearRampToValueAtTime(target, t + 0.08);
      } catch (err) {
        param.value = target;
      }
    },

    // document.hidden: rAF и аудио ставятся на паузу, прогресс не трогаем.
    suspend() {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    }
  };

  return engine;
})();
