/* HARMONIALUX · js/scene.js — геометрия и отрисовка Canvas 2D.
   Читает state, но не мутирует его. Hover живёт здесь, а не в state.
   Зависимости: util.js (clamp), config.js, harmony.js (TONICS, describeStar). */

const SCENE_STARS = TONICS.major.concat(TONICS.minor);
const TAU = Math.PI * 2;

// Цвет частицы по источнику света: нота, аккорд, бонус фразы.
const PARTICLE_COLORS = {
  note: CFG.colors.majorAlt,
  chord: CFG.colors.major,
  phrase: CFG.colors.captured
};

function sceneRgba(hex, alpha) {
  const raw = String(hex || '').replace('#', '');
  const full = raw.length === 3
    ? raw.split('').map(ch => ch + ch).join('')
    : raw;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

const Scene = {
  canvas: null,
  ctx: null,
  w: 0,
  h: 0,
  cx: 0,
  cy: 0,
  dpr: 1,
  outerR: 0,
  innerR: 0,
  starR: 7,
  coreR: 0,
  hoverId: null,
  points: {},
  _bgGrad: null,
  _coreSprite: null,
  _reduced: false,
  _coarse: false,
  _font: '500 12px "Segoe UI", system-ui, sans-serif',

  isReady() {
    return !!(this.ctx && this.w > 0 && this.h > 0);
  },

  // game.js читает этот флаг, чтобы не запускать долгий полёт и орбиты.
  get reducedMotion() {
    return this._reduced;
  },

  init(canvas) {
    if (!canvas) return;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this._reduced = typeof matchMedia === 'function'
      && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._coarse = typeof matchMedia === 'function'
      && matchMedia('(pointer: coarse)').matches;
    this.resize();
  },

  // Canvas занимает только сцену: панель — отдельная строка grid.
  resize() {
    if (!this.canvas) return;
    const ctx = this.ctx;
    const cssW = Math.max(1, this.canvas.clientWidth || 0);
    const cssH = Math.max(1, this.canvas.clientHeight || 0);
    const dpr = Math.min(window.devicePixelRatio || 1, CFG.scene.dprCap);
    this.w = cssW;
    this.h = cssH;
    this.cx = cssW / 2;
    this.cy = cssH / 2;
    this.dpr = dpr;
    const pxW = Math.max(1, Math.round(cssW * dpr));
    const pxH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== pxW) this.canvas.width = pxW;
    if (this.canvas.height !== pxH) this.canvas.height = pxH;

    const min = Math.min(cssW, cssH);
    this.outerR = min * CFG.stars.outerRadius;
    this.innerR = min * CFG.stars.innerRadius;
    this.starR = clamp(min * 0.012, 5.5, 10);
    this.coreR = min * CFG.stars.coreRadius;
    this._font = cssW < 480
      ? '500 11px "Segoe UI", system-ui, sans-serif'
      : '500 12px "Segoe UI", system-ui, sans-serif';
    this._reduced = typeof matchMedia === 'function'
      && matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._coarse = typeof matchMedia === 'function'
      && matchMedia('(pointer: coarse)').matches;

    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this._bgGrad = ctx.createRadialGradient(
        this.cx, this.cy, 0,
        this.cx, this.cy, Math.max(cssW, cssH) * 0.55
      );
      this._bgGrad.addColorStop(0, 'rgba(96, 74, 186, 0.22)');
      this._bgGrad.addColorStop(0.45, 'rgba(58, 80, 162, 0.08)');
      this._bgGrad.addColorStop(1, 'rgba(7, 9, 18, 0)');
    }

    // Кэш точек по id: resize — единственное место, где считаются координаты.
    // state сцене не принадлежит, поэтому пишем только в Scene.points.
    this.points = {};
    for (const star of SCENE_STARS) {
      const radius = star.mode === 'major' ? this.outerR : this.innerR;
      this.points[star.id] = {
        x: this.cx + Math.cos(star.angle) * radius,
        y: this.cy + Math.sin(star.angle) * radius
      };
    }
  },

  starPoint(star) {
    if (!star) return { x: this.cx, y: this.cy };
    const cached = this.points && this.points[star.id];
    if (cached) return cached;
    const radius = star.mode === 'major' ? this.outerR : this.innerR;
    const angle = typeof star.angle === 'number'
      ? star.angle
      : CFG.stars.startAngle + (star.index || 0) * CFG.stars.step;
    return {
      x: this.cx + Math.cos(angle) * radius,
      y: this.cy + Math.sin(angle) * radius
    };
  },

  // Координаты — уже в системе canvas (после вычитания rect).
  hitStar(x, y) {
    if (!this.isReady()) return null;
    const minRadius = this._coarse ? 22 : 0;
    const limit = Math.max(minRadius,
      CFG.stars.starRadius * CFG.scene.hitRadiusScale + CFG.stars.hitPadding);
    let best = null;
    let bestD = Infinity;
    for (const star of SCENE_STARS) {
      const p = this.starPoint(star);
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= limit && d < bestD) {
        best = star;
        bestD = d;
      }
    }
    return best;
  },

  setHover(id) {
    this.hoverId = id || null;
  },

  draw(state, now) {
    const ctx = this.ctx;
    if (!ctx || !state) return;
    const animate = !this._reduced && !state.paused;
    const t = animate ? now / 1000 : 0;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, this.w, this.h);

    // 1. Фон и мягкое дыхание вокруг ядра.
    ctx.fillStyle = CFG.colors.background;
    ctx.fillRect(0, 0, this.w, this.h);
    if (this._bgGrad) {
      ctx.globalAlpha = animate ? 0.85 + 0.15 * Math.sin((t * TAU) / 5.2) : 0.85;
      ctx.fillStyle = this._bgGrad;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = 1;
    }

    // 2. Направляющие лучи и два кольца.
    this._drawGuides(ctx);
    this._drawRings(ctx);

    // 3. Звёзды (контур, заряд, захват).
    this._drawStars(ctx, state, animate, t);

    // 4. Ядро, яркость которого зависит от buffer.
    this._drawCore(ctx, t, animate, state);

    // 5. Свет в ядре, полёт роя и вспышки.
    this._drawParticles(ctx, state);
    this._drawSwarms(ctx, state);
    this._drawFlashes(ctx, state);

    // 6. Подписи выбранной/hover-звезды.
    this._drawLabels(ctx, state);
  },

  _ensureCoreSprite() {
    if (this._coreSprite) return this._coreSprite;
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255, 246, 218, 1)');
    grad.addColorStop(0.16, 'rgba(255, 228, 158, 0.88)');
    grad.addColorStop(0.42, 'rgba(240, 190, 112, 0.28)');
    grad.addColorStop(1, 'rgba(240, 170, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    this._coreSprite = canvas;
    return canvas;
  },

  _drawGuides(ctx) {
    ctx.save();
    ctx.lineWidth = CFG.scene.ringWidth;
    ctx.strokeStyle = sceneRgba('#a0b4ff', CFG.scene.guideAlpha * 0.55);
    for (let i = 0; i < CFG.stars.major; i++) {
      const angle = CFG.stars.startAngle + i * CFG.stars.step;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.beginPath();
      ctx.moveTo(this.cx + cos * this.innerR, this.cy + sin * this.innerR);
      ctx.lineTo(this.cx + cos * this.outerR, this.cy + sin * this.outerR);
      ctx.stroke();
    }
    ctx.restore();
  },

  _drawRings(ctx) {
    ctx.save();
    ctx.lineWidth = CFG.scene.ringWidth;
    ctx.strokeStyle = sceneRgba(CFG.colors.major, 0.24);
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.outerR, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = sceneRgba(CFG.colors.minor, 0.24);
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.innerR, 0, TAU);
    ctx.stroke();
    ctx.restore();
  },

  _drawStars(ctx, state, animate, t) {
    // Медленное дыхание гало захваченных звёзд (Task 2); при паузе и
    // reduced motion фаза замирает.
    const pulse = animate ? 0.5 + 0.5 * Math.sin(t * TAU * 0.8) : 1;
    for (const star of state.stars) {
      const p = this.starPoint(star);
      const selected = star.id === state.selectedId;
      const hovered = star.id === this.hoverId;
      const modeColor = star.mode === 'major' ? CFG.colors.major : CFG.colors.minor;
      const color = star.captured ? modeColor : CFG.colors.uncaptured;
      const r = this.starR * (selected ? 1.18 : hovered ? 1.08 : 1);

      // Захваченная звезда: мягкое гало (заряд рисуется отдельным кольцом).
      if (star.captured) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = sceneRgba(modeColor, 0.16 * pulse);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.2, 0, TAU);
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = sceneRgba(modeColor, 0.2);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 0.92, 0, TAU);
        ctx.fill();
      }

      ctx.lineWidth = star.captured ? 2.2 : 1.5;
      ctx.strokeStyle = sceneRgba(color,
        star.captured ? 0.95 : selected ? 0.92 : hovered ? 0.78 : 0.55);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();

      ctx.fillStyle = sceneRgba(color, star.captured ? 0.85 : selected ? 0.8 : 0.45);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, r * 0.28), 0, TAU);
      ctx.fill();

      // Кольцо заряда: доля от CFG.captureCost, у захваченной — полное.
      const charge = clamp((star.charge || 0) / CFG.captureCost, 0, 1);
      if (star.captured || charge > 0) {
        const start = -Math.PI / 2;
        ctx.lineWidth = star.captured ? 2.4 : 1.6;
        ctx.strokeStyle = sceneRgba(modeColor, star.captured ? 0.85 : 0.6);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 7, start, start + TAU * (star.captured ? 1 : charge));
        ctx.stroke();
      }

      if (selected) {
        ctx.lineWidth = 1;
        ctx.strokeStyle = sceneRgba(CFG.colors.captured, 0.7);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 5, 0, TAU);
        ctx.stroke();
      }
    }
  },

  _drawCore(ctx, t, animate, state) {
    const sprite = this._ensureCoreSprite();
    const pulse = animate ? 1 + 0.03 * Math.sin((t * TAU) / 2.4) : 1;
    const fill = clamp((state.buffer || 0) / CFG.bufferMax, 0, 1);
    const glowR = this.coreR * (3.1 + 1.2 * fill) * pulse;
    if (sprite) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.8 + 0.2 * fill;
      ctx.drawImage(sprite, this.cx - glowR, this.cy - glowR, glowR * 2, glowR * 2);
      ctx.restore();
    }
    ctx.fillStyle = CFG.colors.core;
    ctx.beginPath();
    ctx.arc(this.cx, this.cy, this.coreR * pulse, 0, TAU);
    ctx.fill();

    // Тонкая орбита ядра появляется, когда в буфере уже есть свет.
    if (state.buffer > 0) {
      ctx.strokeStyle = sceneRgba(CFG.colors.core, 0.22);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(this.cx, this.cy, this.coreR * 1.9, 0, TAU);
      ctx.stroke();
    }
  },

  // Единицы света в буфере: точки на орбитах вокруг ядра.
  _drawParticles(ctx, state) {
    const list = state.particles;
    if (!list || !list.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of list) {
      if (p.alpha <= 0) continue;
      const dist = this.coreR * p.orbit + (p.jitter || 0);
      const x = this.cx + Math.cos(p.a) * dist;
      const y = this.cy + Math.sin(p.a) * dist;
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = PARTICLE_COLORS[p.kind] || PARTICLE_COLORS.chord;
      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  // Рой: частицы текут от ядра к звезде по лучу, а не телепортируются.
  _drawSwarms(ctx, state) {
    const list = state.swarms;
    if (!list || !list.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const swarm of list) {
      const star = state.stars.find(s => s.id === swarm.starId);
      if (!star) continue;
      const to = this.starPoint(star);
      const dx = to.x - this.cx;
      const dy = to.y - this.cy;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const prog = clamp(swarm.t / (swarm.dur || 1), 0, 1);
      const ease = prog * prog * (3 - 2 * prog);
      const color = star.mode === 'major' ? CFG.colors.major : CFG.colors.minor;
      const dots = Math.min(swarm.count, 42);
      ctx.fillStyle = sceneRgba(color, 0.9);
      for (let i = 0; i < dots; i++) {
        const seed = (i + 0.5) / dots;
        const along = clamp(ease * 1.18 - seed * 0.24, 0, 1);
        if (along <= 0) continue;
        const wobble = Math.sin((seed + prog) * Math.PI * 4) * (5 + seed * 9);
        const x = this.cx + ux * len * along + nx * wobble;
        const y = this.cy + uy * len * along + ny * wobble;
        ctx.globalAlpha = clamp((0.35 + 0.65 * (1 - along)) * (1 - prog * 0.35), 0, 1);
        ctx.beginPath();
        ctx.arc(x, y, CFG.particles.size, 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = sceneRgba(CFG.colors.core, 0.85);
      ctx.beginPath();
      ctx.arc(this.cx + ux * len * ease, this.cy + uy * len * ease,
        CFG.particles.size * 2.1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  // Вспышки: захват/заряд звезды и красная волна диссонанса от ядра.
  _drawFlashes(ctx, state) {
    const list = state.flashes;
    if (!list || !list.length) return;
    ctx.save();
    for (const flash of list) {
      const prog = clamp(flash.t / (flash.dur || 1), 0, 1);
      const fade = 1 - prog;
      if (flash.kind === 'tension') {
        // Поток: мягкая фиолетовая волна вместо красного наказания.
        const radius = this.coreR * 1.1 + prog * Math.min(this.w, this.h) * 0.26;
        ctx.globalAlpha = fade * 0.32;
        ctx.strokeStyle = CFG.colors.minor;
        ctx.lineWidth = 1.2 + 2.4 * fade;
        ctx.beginPath();
        ctx.arc(this.cx, this.cy, radius, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.16;
        ctx.beginPath();
        ctx.arc(this.cx, this.cy, radius * 0.72, 0, TAU);
        ctx.stroke();
        continue;
      }
      if (flash.kind === 'dissonance') {
        const radius = this.coreR * 1.2 + prog * Math.min(this.w, this.h) * 0.34;
        ctx.globalAlpha = fade * 0.6;
        ctx.strokeStyle = CFG.colors.dissonance;
        ctx.lineWidth = 2 + 4 * fade;
        ctx.beginPath();
        ctx.arc(this.cx, this.cy, radius, 0, TAU);
        ctx.stroke();
        const sparks = Math.min(flash.count || 0, 24);
        ctx.fillStyle = CFG.colors.dissonance;
        for (let i = 0; i < sparks; i++) {
          const angle = (i / sparks) * TAU + prog * 0.7;
          const spread = radius * (0.35 + 0.6 * (((i * 37) % 11) / 11));
          ctx.globalAlpha = fade * 0.5;
          ctx.beginPath();
          ctx.arc(this.cx + Math.cos(angle) * spread,
            this.cy + Math.sin(angle) * spread, 1.6, 0, TAU);
          ctx.fill();
        }
        continue;
      }
      const star = flash.starId ? state.stars.find(s => s.id === flash.starId) : null;
      if (!star) continue;
      const p = this.starPoint(star);
      const color = star.mode === 'major' ? CFG.colors.major : CFG.colors.minor;
      if (flash.kind === 'capture') {
        ctx.globalAlpha = fade * 0.9;
        ctx.strokeStyle = sceneRgba(CFG.colors.captured, 0.9);
        ctx.lineWidth = 3 * fade + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.starR + prog * this.starR * 6, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = fade * 0.35;
        ctx.fillStyle = sceneRgba(color, 0.5);
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.starR * (2 + prog * 3), 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = fade * 0.7;
        ctx.strokeStyle = sceneRgba(color, 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, this.starR + prog * this.starR * 3.4, 0, TAU);
        ctx.stroke();
      }
    }
    ctx.restore();
  },

  _drawLabels(ctx, state) {
    const selected = state.stars.find(s => s.id === state.selectedId);
    if (selected) {
      const desc = describeStar(selected);
      this._label(ctx, selected, desc.key + ' · ' + desc.comboId);
    }
    if (this.hoverId && this.hoverId !== state.selectedId) {
      const hovered = state.stars.find(s => s.id === this.hoverId);
      if (hovered) this._label(ctx, hovered, describeStar(hovered).key);
    }
  },

  _label(ctx, star, text) {
    const p = this.starPoint(star);
    const dx = p.x - this.cx;
    const dy = p.y - this.cy;
    const len = Math.hypot(dx, dy) || 1;
    const off = this.starR * 2.6;
    let x = p.x + (dx / len) * off;
    let y = p.y + (dy / len) * off + 4;

    ctx.font = this._font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2 + 5;
    x = clamp(x, half + 4, this.w - half - 4);
    y = clamp(y, 30, this.h - 12);

    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(7, 9, 18, 0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = CFG.colors.text;
    ctx.fillText(text, x, y);
  }
};
