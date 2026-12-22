window.__ModuleLoader__.load({
  id:"dsh-interlude", factory(require){
    "use strict";
    const React=require("react");
// src/random.js
// Deterministic PRNG so every frame is reproducible from a seed.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// src/palette.js
// Original color tokens for the Interlude winter scene.
// Dark values track the DSH dark composer surface; light values track the light composer.
const THEMES = {
  dark: {
    iceTop: '#d9ebf7',
    iceMid: '#b7d5e9',
    iceEdge: '#93c3e3',
    iceShadow: '#5c8fb4',
    crack: 'rgba(31,58,82,0.42)',
    crackGlow: 'rgba(232,247,255,0.55)',
    frost: 'rgba(225,244,255,0.82)',
    rim: 'rgba(168,214,246,0.92)',
    shadow: 'rgba(7,21,35,0.34)',
    snow: 'rgba(240,250,255,0.72)',
    surface: '#191919',
    outline: '#333333',
    surfaceHigh: '#252525',
    buttonHover: '#424242',
    text: '#d4d4d4',
    accent: '#87a9ff'
  },
  light: {
    iceTop: '#f5fbff',
    iceMid: '#dceef9',
    iceEdge: '#bfe0f4',
    iceShadow: '#8dbad8',
    crack: 'rgba(70,110,140,0.34)',
    crackGlow: 'rgba(255,255,255,0.85)',
    frost: 'rgba(255,255,255,0.95)',
    rim: 'rgba(120,186,232,0.95)',
    shadow: 'rgba(40,80,110,0.22)',
    snow: 'rgba(255,255,255,0.9)',
    surface: '#f7f7f7',
    outline: 'rgba(28,28,28,0.17)',
    surfaceHigh: '#f7f7f7',
    buttonHover: '#eaeaea',
    text: '#1c1c1c',
    accent: '#0b6dd3'
  }
};

function paletteFor(theme) {
  return THEMES[theme === 'light' ? 'light' : 'dark'];
}

// src/ice.js
// Procedural frozen-lake layer. No external assets; all cracks and frost are
// generated from a deterministic seed and drawn with Canvas 2D primitives.


function roundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function makeCracks(width, height, seed) {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const cracks = [];
  const count = Math.max(4, Math.round(width / 160));
  for (let i = 0; i < count; i++) {
    const fromLeft = i % 3 === 0;
    const x = fromLeft ? 0 : width * (0.18 + rand() * 0.72);
    const y = fromLeft ? height * (0.25 + rand() * 0.55) : (i % 2 ? height : 0);
    const points = [{ x, y }];
    let px = x, py = y;
    const steps = 5 + Math.floor(rand() * 7);
    const angle = fromLeft ? (rand() - 0.35) * 0.55 : (rand() - 0.5) * 1.4;
    for (let s = 0; s < steps; s++) {
      const len = 8 + rand() * 22;
      px += Math.cos(angle + (rand() - 0.5) * 0.7) * len * (fromLeft ? 1 : (y === 0 ? 1 : -1));
      py += Math.sin(angle + (rand() - 0.5) * 0.7) * len * (fromLeft ? 1 : (y === 0 ? 1 : -1));
      points.push({ x: clamp(px, 0, width), y: clamp(py, 0, height) });
    }
    cracks.push({ points, width: 0.6 + rand() * 0.55, branch: rand() > 0.55 });
  }
  return cracks;
}

class IceLayer {
  constructor(seed = 20261215) {
    this.seed = seed;
    this.cracks = makeCracks(1220, 232, seed);
  }

  render(canvas, width, height, dpr, palette, freezeProgress, radius = 12) {
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const reveal = smoothstep(freezeProgress);
    if (reveal <= 0) return;

    const inset = 0.5;
    const rw = width - inset * 2;
    const rh = height - inset * 2;
    ctx.save();
    roundedRect(ctx, inset, inset, rw, rh, radius);
    ctx.clip();

    // Base frozen surface with a subtle diagonal refraction band.
    const grad = ctx.createLinearGradient(0, 0, width * 0.85, height);
    grad.addColorStop(0, palette.iceTop);
    grad.addColorStop(0.55, palette.iceMid);
    grad.addColorStop(1, palette.iceEdge);
    ctx.globalAlpha = reveal;
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const band = ctx.createLinearGradient(width * 0.1, 0, width * 0.55, height);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.48, 'rgba(255,255,255,0.16)');
    band.addColorStop(0.56, 'rgba(255,255,255,0.02)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, width, height);

    const rand = mulberry32(this.seed);
    for (let i = 0; i < 8; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const rad = (0.12 + rand() * 0.22) * Math.max(width, height);
      const bloom = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      bloom.addColorStop(0, 'rgba(255,255,255,0.13)');
      bloom.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    // Cracks: shadow line + a one-pixel highlight for an engraved look.
    const scaleX = width / 1220;
    const scaleY = height / 232;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const crack of this.cracks) {
      ctx.beginPath();
      crack.points.forEach((p, i) => i ? ctx.lineTo(p.x * scaleX, p.y * scaleY) : ctx.moveTo(p.x * scaleX, p.y * scaleY));
      ctx.strokeStyle = palette.crackGlow;
      ctx.lineWidth = crack.width + 0.8;
      ctx.globalAlpha = reveal * 0.65;
      ctx.stroke();
      ctx.strokeStyle = palette.crack;
      ctx.lineWidth = crack.width;
      ctx.globalAlpha = reveal * 0.85;
      ctx.stroke();
    }

    // Frosted corner crystals, drawn as short deterministic branches.
    const frostRand = mulberry32(this.seed ^ 0x51f15e);
    ctx.strokeStyle = palette.frost;
    ctx.globalAlpha = reveal * 0.55;
    for (const [cornerX, cornerY, dirX, dirY] of [
      [width - 1, 1, -1, 1], [1, 1, 1, 1], [width - 1, height - 1, -1, -1]
    ]) {
      const reach = Math.min(width, height) * (0.32 + frostRand() * 0.16);
      for (let i = 0; i < 7; i++) {
        const angle = Math.atan2(dirY, dirX) + (frostRand() - 0.5) * 1.15;
        const len = reach * (0.35 + frostRand() * 0.65);
        const ex = cornerX + Math.cos(angle) * len;
        const ey = cornerY + Math.sin(angle) * len;
        ctx.lineWidth = 0.6 + frostRand() * 0.5;
        ctx.beginPath();
        ctx.moveTo(cornerX, cornerY);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        for (let b = 1; b <= 3; b++) {
          const t = b / 4;
          const bx = cornerX + (ex - cornerX) * t;
          const by = cornerY + (ey - cornerY) * t;
          const bl = len * 0.16;
          for (const side of [-1, 1]) {
            const ba = angle + side * 0.72;
            ctx.beginPath();
            ctx.moveTo(bx, by);
            ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();

    // Crisp frozen rim.
    ctx.save();
    roundedRect(ctx, inset, inset, rw, rh, radius);
    ctx.globalAlpha = reveal * 0.95;
    ctx.strokeStyle = palette.rim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }
}

// src/sprites.js
// Original hand-authored pixel-art sprites for Interlude.
// Each character maps to a color; '.' is transparent. Sprites are intentionally
// small and drawn at the composer's native pixel scale.

const COLORS = {
  k: '#202830', // outline
  w: '#f4f7fb', // snow / highlight
  s: '#c8d4e2', // ice shade
  b: '#4c7ba6', // blue coat
  B: '#2f5d87', // deep blue
  r: '#c64b3b', // red scarf / hat
  R: '#933425', // dark red
  o: '#e8a447', // orange / tent
  O: '#bd7c2e', // dark orange
  y: '#f4d67e', // yellow
  g: '#4f8a6e', // green
  G: '#2f624b', // dark green
  d: '#6b4b36', // brown wood / boots
  D: '#473022', // dark brown
  f: '#f1c9a5', // face
  F: '#d8a882', // face shade
  m: '#8fa5b8', // metal / grey
  M: '#5d7182', // dark metal
  p: '#e6eef7', // pale
  t: '#7dc3e8', // ice hole turquoise
  T: '#3f94c6', // deep turquoise
  n: '#1c2b39', // night
};

// 12x18 seated angler in a winter coat and red beanie, facing left.
const ANGLER = [
  '....kkkk....',
  '...krrrrk...',
  '...krRRrk...',
  '...kffffk...',
  '...kfkwfk...',
  '....kffk....',
  '...kbbbbk...',
  '..kbbwbbbk..',
  '..kbbbbbbk..',
  '..krrbbbbk..',
  '..kbbbbbbk..',
  '..kkbbbbkk..',
  '...kddddk...',
  '...kdd.kdk..',
  '...kdd.kdk..',
  '...kDD.kDD..',
  '..kk....kk..',
  '............',
];

// 16x14 folded tent / shelter.
const TENT = [
  '.......kk.......',
  '......kyyk......',
  '.....kyOOyk.....',
  '....kyOOOOyk....',
  '...kyOOOOOOyk...',
  '..kyOOOkkOOOyk..',
  '..kyOOkddkOOyk..',
  '.kyOOOkddkOOOyk.',
  '.kyOOOkddkOOOyk.',
  'kOOOOOkddkOOOOOk',
  'kwwwwwwddwwwwwwk',
  'kssssssddssssssk',
  'kkkkkkkkkkkkkkkk',
  '................',
];

// 8x8 metal bucket.
const BUCKET = [
  '..kkkk..',
  '.kmmmmk.',
  '.kmMMmk.',
  '.kmMMmk.',
  '.kmMMmk.',
  '.kmwwmk.',
  '.kmmmmk.',
  '..kkkk..',
];

// 10x7 ice fishing hole with luminous water.
const HOLE = [
  '..kkkkkk..',
  '.kwwwwwwk.',
  'kwtTTTTtwk',
  'kwttTTttwk',
  'kwtTTTTtwk',
  '.kwwwwwwk.',
  '..kkkkkk..',
];

// 6x4 small fish.
const FISH = [
  '.kkkk.',
  'kbbBBk',
  'kwwBBk',
  '.kkkk.',
];

// 12x18 standing child holding a kite string.
const RUNNER = [
  '....kkkk....',
  '...kyyyyk...',
  '...kyyyyyk..',
  '...kffffk...',
  '...kfkwfk...',
  '....kffk....',
  '..kkrrrrkk..',
  '.kggggggggk.',
  '.kgwggggggk.',
  '..kggggggk..',
  '..kddddddk..',
  '...kddddk...',
  '...kddkdk...',
  '...kddkdk...',
  '...kDDkDD...',
  '..kkk..kkk..',
  '............',
  '............',
];

// 11x11 diamond kite with a tail.
const KITE = [
  '.....k.....',
  '....krk....',
  '...krrrak..',
  '..krrrrrrk.',
  '.krrwrrrrrk.',
  '..krrrrrrk.',
  '...krrrak..',
  '....krk....',
  '.....k.....',
  '....ky.....',
  '.....k.....',
];

// 12x18 hockey player with a stick.
const HOCKEY = [
  '....kkkk....',
  '...kMMMMk...',
  '...kmMMmk...',
  '...kffffk...',
  '...kfkwfk...',
  '....kffk....',
  '..kkkkkkkk..',
  '.kbbbbbbbbk.',
  '.kbbwbbbbbk.',
  '..kbbbbbbk..',
  '..kddddddk..',
  '...kddddk...',
  '...kddkdk...',
  '...kddkdk...',
  '...kDDkDD...',
  '..kk....kk..',
  '.kd......k..',
  'kdd.........',
];

// 4x2 puck.
const PUCK = [
  'kk',
  'kk',
];

// 11x17 skating child with a flowing scarf.
const SKATER = [
  '....kkkk...',
  '...kbbbbk..',
  '...kbBBbk..',
  '...kffffk..',
  '...kfkwfk..',
  '....kffk...',
  '..krrrrkk..',
  '.krrwwwwrk.',
  '.kggggggk..',
  '..kgggggk..',
  '...kddddk..',
  '...kddkdk..',
  '...kddkdk..',
  '...kDDkDD..',
  '..kk....kk.',
  '.kd......dk',
  '...........',
];

// Draw a sprite centered horizontally with its bottom at (x, y).
function drawSprite(ctx, rows, x, y, scale = 1, flip = false, alpha = 1) {
  if (alpha <= 0) return;
  const h = rows.length;
  const w = rows[0].length;
  const left = Math.round(x - (w * scale) / 2);
  const top = Math.round(y - h * scale);
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (flip) {
    ctx.translate(Math.round(x + (w * scale) / 2), 0);
    ctx.scale(-1, 1);
    ctx.translate(-Math.round(x + (w * scale) / 2), 0);
  }
  for (let row = 0; row < h; row++) {
    const line = rows[row];
    for (let col = 0; col < line.length; col++) {
      const color = COLORS[line[col]];
      if (!color) continue;
      const px = flip ? left + (w - 1 - col) * scale : left + col * scale;
      ctx.fillStyle = color;
      ctx.fillRect(px, top + row * scale, scale, scale);
    }
  }
  ctx.restore();
}

function drawShadow(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// src/scenes.js
// Four original winter vignettes choreographed on a shared timeline.
// Coordinates are in a 693x160 logical composer space and scale to any canvas.



const SCENES = [
  { id: 'ice-fishing', label: 'Ice fishing', durationSec: 34 },
  { id: 'kite-flying', label: 'Flying kites', durationSec: 27 },
  { id: 'ice-hockey', label: 'Ice hockey', durationSec: 28 },
  { id: 'ice-skating', label: 'Ice skating', durationSec: 26.5 },
];

const BASE_W = 693;
const BASE_H = 160;

function begin(ctx, canvas, width, height, dpr, palette) {
  const w = Math.max(1, Math.round(width * dpr));
  const h = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = width / BASE_W;
  const yOffset = height - BASE_H * scale;
  ctx.save();
  ctx.translate(0, yOffset);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  return { scale, palette };
}

function snowfall(ctx, t, palette, seed, fade = 1) {
  const rand = mulberry32(seed);
  ctx.save();
  ctx.fillStyle = palette.snow;
  for (let i = 0; i < 18; i++) {
    const x0 = rand() * BASE_W;
    const y0 = rand() * BASE_H;
    const speed = 3 + rand() * 6;
    const x = (x0 + Math.sin(t * 0.7 + i) * 7 + BASE_W) % BASE_W;
    const y = (y0 + t * speed) % BASE_H;
    ctx.globalAlpha = (0.25 + rand() * 0.45) * fade;
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  ctx.restore();
}

function iceFishing(ctx, t, palette, seed, fade = 1) {
  const enter = smoothstep(t / 2.5);
  const exit = smoothstep((34 - t) / 2);
  const alpha = enter * exit * fade;
  if (alpha <= 0) return;
  const baseX = 548;
  const baseY = 122;
  const bob = Math.sin(t * 2.4) * 0.7;

  drawShadow(ctx, baseX - 18, baseY + 2, 14, 3, palette.shadow);
  drawShadow(ctx, baseX + 24, baseY + 2, 17, 3, palette.shadow);
  drawSprite(ctx, TENT, baseX + 28, baseY + 1, 1, false, alpha);
  drawSprite(ctx, BUCKET, baseX - 32, baseY + 1, 1, false, alpha);
  drawSprite(ctx, HOLE, baseX - 8, baseY + 4, 1, false, alpha);
  drawSprite(ctx, ANGLER, baseX + 2, baseY + 2 + bob, 1, false, alpha);

  // Fishing rod and line.
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#6b4b36';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(baseX - 2, baseY - 6);
  ctx.lineTo(baseX - 26, baseY - 24 + Math.sin(t * 1.7) * 1.4);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(235,245,255,0.75)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(baseX - 26, baseY - 24 + Math.sin(t * 1.7) * 1.4);
  ctx.lineTo(baseX - 10, baseY + 1);
  ctx.stroke();
  ctx.restore();

  // Occasional fish leap near the hole.
  const jumpPhase = (t - 9) % 11;
  if (jumpPhase >= 0 && jumpPhase < 1.1) {
    const p = jumpPhase / 1.1;
    const jump = Math.sin(p * Math.PI) * 14;
    drawSprite(ctx, FISH, baseX - 10 + p * 6, baseY - jump, 1, p > 0.5, alpha * (1 - Math.abs(p - 0.5)));
  }
  snowfall(ctx, t, palette, seed, fade);
}

function kiteFlying(ctx, t, palette, seed, fade = 1) {
  const enter = smoothstep(t / 2.5);
  const exit = smoothstep((27 - t) / 2);
  const alpha = enter * exit * fade;
  if (alpha <= 0) return;
  const x1 = 495 + Math.sin(t * 0.45) * 22;
  const x2 = 545 + Math.cos(t * 0.38) * 18;
  const y1 = 116 + Math.sin(t * 1.1) * 1.5;
  const y2 = 122 + Math.cos(t * 1.3) * 1.5;

  drawShadow(ctx, x1, y1 + 2, 8, 2, palette.shadow);
  drawShadow(ctx, x2, y2 + 2, 8, 2, palette.shadow);
  drawSprite(ctx, RUNNER, x1, y1, 1, t % 6 < 3, alpha);
  drawSprite(ctx, RUNNER, x2, y2, 1, t % 6 >= 3, alpha);

  const k1x = x1 + 38 + Math.sin(t * 0.9) * 14;
  const k1y = 44 + Math.cos(t * 1.1) * 8;
  const k2x = x2 + 30 + Math.cos(t * 0.7) * 12;
  const k2y = 68 + Math.sin(t * 1.4) * 6;

  ctx.save();
  ctx.globalAlpha = alpha * 0.8;
  ctx.strokeStyle = 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 0.7;
  for (const [hx, hy, kx, ky] of [[x1, y1 - 14, k1x, k1y + 6], [x2, y2 - 14, k2x, k2y + 6]]) {
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo((hx + kx) / 2 + 8, (hy + ky) / 2 + 12, kx, ky);
    ctx.stroke();
  }
  ctx.restore();
  drawSprite(ctx, KITE, k1x, k1y, 1, false, alpha);
  drawSprite(ctx, KITE, k2x, k2y, 0.85, true, alpha);
  snowfall(ctx, t, palette, seed, fade);
}

function iceHockey(ctx, t, palette, seed, fade = 1) {
  const enter = smoothstep(t / 2.2);
  const exit = smoothstep((28 - t) / 2.5);
  const alpha = enter * exit * fade;
  if (alpha <= 0) return;
  const lanes = [
    { x0: 190, y: 116, dir: 1, speed: 18 },
    { x0: 300, y: 124, dir: -1, speed: 22 },
    { x0: 445, y: 120, dir: 1, speed: 15 },
    { x0: 505, y: 112, dir: -1, speed: 20 },
    { x0: 260, y: 108, dir: 1, speed: 13 },
  ];
  const span = 150;
  lanes.forEach((lane, i) => {
    const travel = ((t * lane.speed + i * 47) % (span * 2)) - span;
    const x = lane.x0 + lane.dir * travel * 0.5;
    const y = lane.y + Math.sin(t * 1.6 + i) * 1.2;
    drawShadow(ctx, x, y + 2, 9, 2.5, palette.shadow);
    drawSprite(ctx, HOCKEY, x, y, 1, lane.dir < 0, alpha);
  });
  const puckX = 350 + Math.sin(t * 1.7) * 65;
  const puckY = 120 + Math.cos(t * 1.3) * 5;
  drawSprite(ctx, PUCK, puckX, puckY, 1.2, false, alpha);
  snowfall(ctx, t, palette, seed, fade);
}

function iceSkating(ctx, t, palette, seed, fade = 1) {
  const enter = smoothstep(t / 2.2);
  const exit = smoothstep((26.5 - t) / 2.5);
  const alpha = enter * exit * fade;
  if (alpha <= 0) return;
  const paths = [
    { cx: 215, cy: 106, rx: 70, ry: 12, speed: 0.52, phase: 0, flip: false },
    { cx: 340, cy: 115, rx: 85, ry: 14, speed: -0.42, phase: 1.7, flip: true },
    { cx: 510, cy: 104, rx: 55, ry: 10, speed: 0.6, phase: 3.1, flip: false },
  ];
  paths.forEach((p) => {
    const a = p.phase + t * p.speed;
    const x = p.cx + Math.cos(a) * p.rx;
    const y = p.cy + Math.sin(a) * p.ry;
    // Faint skate trail.
    ctx.save();
    ctx.globalAlpha = alpha * 0.3;
    ctx.strokeStyle = palette.crack;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.ellipse(p.cx, p.cy, p.rx, p.ry, 0, a - 0.9, a);
    ctx.stroke();
    ctx.restore();
    drawShadow(ctx, x, y + 2, 8, 2, palette.shadow);
    drawSprite(ctx, SKATER, x, y, 1, p.flip !== (Math.sin(a) > 0), alpha);
  });
  snowfall(ctx, t, palette, seed, fade);
}

const RENDERERS = {
  'ice-fishing': iceFishing,
  'kite-flying': kiteFlying,
  'ice-hockey': iceHockey,
  'ice-skating': iceSkating,
};

function renderScene(canvas, width, height, dpr, palette, sceneIndex, localSeconds, seed = 20261215, fade = 1) {
  const scene = SCENES[((sceneIndex % SCENES.length) + SCENES.length) % SCENES.length];
  const ctx = canvas.getContext('2d');
  begin(ctx, canvas, width, height, dpr, palette);
  const t = clamp(localSeconds, 0, scene.durationSec);
  RENDERERS[scene.id](ctx, t, palette, seed + sceneIndex * 101, fade);
  ctx.restore();
  return scene;
}

// src/controller.js
// Interaction state machine for the Interlude composer scene.
// Independent re-implementation of the verified idle -> freeze -> frozen -> thaw
// behaviour. Rendering is delegated to the procedural ice and scene layers;
// timing, draft detection, hover pausing and dismissal persistence live here.




const TIMING = Object.freeze({ idleMs: 6000, freezeMs: 5500, thawMs: 800 });
const MODIFIER_KEYS = new Set(['Alt', 'CapsLock', 'Control', 'Meta', 'Shift', 'Tab']);
const EDITABLE_SELECTOR = '[contenteditable]:not([contenteditable=false]),[role=textbox]';

function defaultEnv() {
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  return {
    now: () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()),
    raf: (cb) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : setTimeout(() => cb(Date.now()), 16)),
    caf: (id) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id)),
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id),
    devicePixelRatio: () => (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1),
    getComputedStyle: (el) => (typeof getComputedStyle === 'function' ? getComputedStyle(el) : null),
    activeElement: () => (typeof document !== 'undefined' ? document.activeElement : null),
  };
}

function isEditableElement(el) {
  if (!el || typeof el !== 'object') return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName ? String(el.tagName).toLowerCase() : '';
  if (tag === 'textarea' || tag === 'input') return true;
  return !!(el.getAttribute && el.getAttribute('role') === 'textbox');
}

function editorText(el) {
  if (!el) return '';
  const raw = typeof el.value === 'string' ? el.value : (el.textContent || '');
  return raw.split('\u200b').join('');
}

function getEditor(card, preferred) {
  if (!card) return null;
  if (preferred && typeof card.contains === 'function' && card.contains(preferred)) return preferred;
  if (typeof card.getElementsByTagName === 'function') {
    const list = card.getElementsByTagName('textarea');
    if (list && list[0]) return list[0];
  }
  if (typeof card.querySelector === 'function') return card.querySelector(EDITABLE_SELECTOR);
  return null;
}

function emptyDraft(card, preferred) {
  if (!card) return true;
  if (preferred && typeof card.contains === 'function' && card.contains(preferred) && editorText(preferred).trim() !== '') return false;
  if (typeof card.getElementsByTagName === 'function') {
    const list = card.getElementsByTagName('textarea');
    for (let i = 0; i < list.length; i++) if (editorText(list[i]).trim() !== '') return false;
  }
  if (typeof card.querySelectorAll === 'function') {
    const editable = card.querySelectorAll(EDITABLE_SELECTOR);
    for (let i = 0; i < editable.length; i++) if (editorText(editable[i]).trim() !== '') return false;
  }
  return true;
}

function isDismissTarget(el, button) {
  return !!(el && button && typeof button.contains === 'function' && button.contains(el));
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

class InterludeController {
  constructor(root, options = {}) {
    this.root = root;
    this.card = options.card || (root && typeof root.closest === 'function' ? root.closest('[data-composer-card]') : null);
    this.timing = { ...TIMING, ...(options.timing || {}) };
    this.seed = Number.isInteger(options.seed) ? options.seed : 20261215;
    this.storageKey = options.storageKey || 'dsh-interlude:dismissed';
    this.legacyStorageKey = options.legacyStorageKey || 'ais_frozen_lake_dismissed';
    this.env = options.env || defaultEnv();
    this.readStorage = options.readStorage || function (key) {
      try { return (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(key) === 'true'); } catch (_) { return false; }
    };
    this.writeStorage = options.writeStorage || function (key, value) {
      try {
        if (typeof sessionStorage === 'undefined') return;
        if (value) sessionStorage.setItem(key, 'true'); else sessionStorage.removeItem(key);
      } catch (_) {}
    };
    this.onStateChange = options.onStateChange || function () {};

    this.state = 'waiting';
    this.dismissed = this.readStorage(this.storageKey) === true || this.readStorage(this.legacyStorageKey) === true;
    this.qb = false;
    this.nAa = false;
    this.Pa = false;
    this.Ga = false;
    this.eE = 0;
    this.mD = 0;
    this.Ca = 0;
    this.Aa = 0;
    this.DS = 0;
    this.lma = undefined;
    this.paused = false;
    this.sceneIndex = 0;
    this.sceneElapsed = 0;
    this.width = 0;
    this.height = 0;
    this.radius = 0;
    this.dpr = 1;
    this.theme = options.theme === 'light' ? 'light' : 'dark';
    this.reduceMotion = !!options.reduceMotion;
    this.forcedColors = !!options.forcedColors;
    this.noHover = !!options.noHover;
    this.visible = true;
    this.isIntersecting = true;
    this.preferredEditor = null;
    this.running = false;
    this.destroyed = false;
    this.waitTimer = undefined;
    this.rafId = undefined;
    this.lastFrameAt = null;
    this.lakeCanvas = null;
    this.actorCanvas = null;
    this.refract = null;
    this.button = null;
    this.ice = new IceLayer(this.seed);
  }

  active() {
    return (!this.dismissed || this.state === 'thawing') && this.width > 0 && this.height > 0 && this.isIntersecting && this.visible && !this.forcedColors;
  }

  WA() { return this.state !== 'waiting' && this.Pa; }
  EMe() { return this.state === 'frozen' && this.WA(); }
  AMe() { return !this.EMe() || this.DS !== (this.WA() ? 1 : 0); }

  idleDelay() { return this.timing.idleMs; }

  clearTimers() {
    if (this.waitTimer !== undefined) { this.env.clearTimeout(this.waitTimer); this.waitTimer = undefined; }
  }

  cancelRaf() {
    if (this.rafId !== undefined) { this.env.caf(this.rafId); this.rafId = undefined; }
    this.lastFrameAt = null;
  }

  armTimer(delay) {
    const wait = typeof delay === 'number' ? delay : this.idleDelay();
    this.clearTimers();
    if (this.state !== 'waiting' || !this.active() || this.dismissed || (this.qb && this.nAa)) return;
    this.waitTimer = this.env.setTimeout(() => {
      this.waitTimer = undefined;
      if (this.state !== 'waiting' || !this.active() || this.dismissed || (this.qb && this.nAa)) return;
      if (!emptyDraft(this.card, this.preferredEditor)) { this.armTimer(Math.max(this.idleDelay(), 1000)); return; }
      this.Ca = 0; this.Aa = 0; this.DS = 0; this.mD = 0; this.lma = undefined; this.sceneElapsed = 0;
      this.updateRefraction();
      if (this.reduceMotion) this.finishFreeze(); else this.setState('freezing');
    }, wait);
  }

  rearm() { if (this.state === 'waiting') this.armTimer(); }

  setState(next) {
    if (next === 'waiting') this.Pa = false;
    this.state = next;
    this.setPaused();
    this.runLogic();
    this.onStateChange(next);
  }

  setPaused() { this.paused = this.EMe(); }

  runLogic() {
    if (this.destroyed) return;
    if (!this.active()) { this.cancelRaf(); this.clearTimers(); this.updateUi(); return; }
    switch (this.state) {
      case 'waiting':
        this.cancelRaf();
        if (this.waitTimer === undefined) this.armTimer();
        break;
      case 'frozen':
        this.clearTimers();
        if (this.reduceMotion) { this.cancelRaf(); this.render(); }
        else if (this.AMe()) this.scheduleRaf();
        break;
      case 'freezing':
        this.clearTimers();
        if (this.reduceMotion) { this.cancelRaf(); this.finishFreeze(); }
        else this.scheduleRaf();
        break;
      case 'thawing':
        this.clearTimers();
        this.scheduleRaf();
        break;
      default:
        this.cancelRaf(); this.clearTimers();
    }
    this.updateUi();
  }

  scheduleRaf() {
    if (this.rafId === undefined && !this.destroyed) this.rafId = this.env.raf((now) => this.frame(now));
  }

  finishFreeze() { this.eE = 1; this.setState('frozen'); }

  startThaw(coords) { this.Aa = 0; this.mD = 0; this.lma = coords; this.setState('thawing'); }

  resetToWaiting() {
    this.cancelRaf(); this.clearTimers();
    this.eE = 0; this.mD = 0; this.Ca = 0; this.Aa = 0; this.DS = 0; this.lma = undefined; this.Ga = false;
    this.sceneElapsed = 0; this.paused = false; this.Pa = false;
    this.qb = true;
    this.setState('waiting');
  }

  wake(source, coords) {
    const prev = this.state;
    if (prev === 'waiting' || prev === 'dismissed') { this.rearm(); return; }
    if (source === 'keyboard') this.Ga = true;
    const active = this.env.activeElement ? this.env.activeElement() : null;
    const focusDismiss = source === 'keyboard' && isDismissTarget(active, this.button);
    if (prev !== 'thawing') this.startThaw(coords);
    if (focusDismiss) {
      const ed = getEditor(this.card, this.preferredEditor);
      if (ed) { try { ed.focus({ preventScroll: true }); } catch (_) { ed.focus(); } }
    }
  }

  frame(now) {
    this.rafId = undefined;
    if (this.destroyed || !this.active()) return;
    const dt = this.lastFrameAt === null ? 1000 / 60 : Math.max(0, now - this.lastFrameAt);
    this.lastFrameAt = now;
    const st = this.state;
    const target = this.WA() ? 1 : 0;
    if (this.DS !== target) {
      const step = dt / (target > this.DS ? 180 : 220);
      this.DS = target > this.DS ? Math.min(target, this.DS + step) : Math.max(target, this.DS - step);
    }
    if (st === 'freezing') { this.Ca += dt; this.eE = clamp(this.Ca / this.timing.freezeMs, 0, 1); }
    else if (st === 'thawing') {
      this.Aa += dt;
      const f = this.Aa / this.timing.thawMs;
      if (f >= 1) { this.resetToWaiting(); return; }
      this.mD = f;
    }
    if (!this.paused) this.sceneElapsed += dt / 1000;
    this.render();
    this.updateUi();
    if (st === 'freezing' && this.eE >= 1) { this.finishFreeze(); return; }
    if (st === 'waiting' || (st === 'frozen' && !this.AMe())) return;
    this.rafId = this.env.raf((next) => this.frame(next));
  }

  render() {
    if (!this.lakeCanvas || !this.actorCanvas) return;
    const palette = paletteFor(this.theme);
    const h = this.height + 56;
    const vf = clamp(this.eE * (1 - this.mD), 0, 1);
    this.ice.render(this.lakeCanvas, this.width, h, this.dpr, palette, vf, this.radius || 12);
    const fade = this.state === 'thawing' ? 1 - this.mD : (this.state === 'waiting' || this.state === 'dismissed' ? 0 : 1);
    renderScene(this.actorCanvas, this.width, h, this.dpr, palette, this.sceneIndex, this.sceneElapsed, this.seed, fade);
  }

  updateUi() {
    if (!this.root) return;
    if (this.root.dataset) {
      this.root.dataset.interludePhase = this.state;
      this.root.dataset.interludeTheme = this.theme;
    }
    const dim = this.WA();
    if (this.lakeCanvas && this.lakeCanvas.classList) this.lakeCanvas.classList.toggle('is-dimmed', dim);
    if (this.actorCanvas && this.actorCanvas.classList) this.actorCanvas.classList.toggle('is-dimmed', dim);
    if (this.root.classList) this.root.classList.toggle('is-light', this.theme === 'light');
    const visibleBtn = (this.state === 'freezing' || this.state === 'frozen') && !this.dismissed && (this.nAa || this.noHover);
    if (this.button && this.button.classList) this.button.classList.toggle('is-visible', visibleBtn);
    this.updateRefraction();
  }

  updateRefraction() {
    if (!this.refract || !this.refract.style) return;
    const vf = clamp(this.eE * (1 - this.mD), 0, 1);
    const strength = clamp(vf - (this.WA() ? 0.45 : 0), 0, 1);
    this.refract.style.opacity = String((strength * 0.9).toFixed(3));
    if (strength > 0.01) {
      const blur = (0.6 + 1.8 * strength).toFixed(2);
      const sat = (1 + 0.25 * strength).toFixed(3);
      const value = `blur(${blur}px) saturate(${sat})`;
      this.refract.style.backdropFilter = value;
      this.refract.style.webkitBackdropFilter = value;
    } else {
      this.refract.style.backdropFilter = 'none';
      this.refract.style.webkitBackdropFilter = 'none';
    }
  }

  syncSize() {
    if (!this.card || !this.root) return;
    if (this.root.style && this.card.clientHeight) this.root.style.height = this.card.clientHeight + 'px';
    let w = 0, h = 0;
    if (typeof this.root.getBoundingClientRect === 'function') {
      const rect = this.root.getBoundingClientRect();
      w = Math.round(rect.width); h = Math.round(rect.height);
    }
    if (!w) w = this.card.clientWidth || 0;
    if (!h) h = this.card.clientHeight || 0;
    const cs = this.env.getComputedStyle ? this.env.getComputedStyle(this.card) : null;
    const r = parseFloat(cs && cs.borderTopLeftRadius ? String(cs.borderTopLeftRadius).split(' ')[0] : '0') || 0;
    const d = Math.min(this.env.devicePixelRatio ? this.env.devicePixelRatio() : 1, 2);
    const changed = w !== this.width || h !== this.height || r !== this.radius || d !== this.dpr;
    this.width = w; this.height = h; this.radius = r; this.dpr = d;
    if (this.root.style) this.root.style.borderRadius = r + 'px';
    if (changed && this.state !== 'waiting') this.render();
    if (changed) this.runLogic();
  }

  hoverActivity() {
    if (!this.nAa) { this.nAa = true; this.rearm(); this.updateUi(); }
    if ((this.state === 'freezing' || this.state === 'frozen') && !this.Pa) { this.Pa = true; this.setPaused(); this.runLogic(); }
  }

  hoverLeave() {
    this.nAa = false;
    if (this.state !== 'thawing') this.Pa = false;
    this.setPaused();
    if (this.state === 'waiting' && this.waitTimer === undefined) this.armTimer();
    else this.runLogic();
    this.updateUi();
  }

  pointerDownInCard(coords) {
    this.nAa = true;
    this.wake('pointer', coords);
  }

  setPreferredEditor(el) { this.preferredEditor = el; }

  setTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    if (this.theme === next) return;
    this.theme = next;
    if (this.root && this.root.dataset) this.root.dataset.interludeTheme = next;
    if (this.state !== 'waiting') this.render();
    this.updateUi();
  }

  themeChanged(theme) { this.setTheme(theme); if (this.state !== 'waiting') { this.render(); this.runLogic(); } }

  setReducedMotion(value) { this.reduceMotion = !!value; this.runLogic(); }
  setForcedColors(value) {
    this.forcedColors = !!value;
    if (this.forcedColors && this.state !== 'waiting') this.resetToWaiting(); else this.runLogic();
  }
  setVisible(value) { this.visible = !!value; this.runLogic(); }
  setIntersecting(value) { this.isIntersecting = !!value; this.runLogic(); }
  setNoHover(value) { this.noHover = !!value; this.updateUi(); }

  dismiss() {
    if (this.dismissed) return;
    this.dismissed = true;
    this.writeStorage(this.storageKey, true);
    this.nAa = false; this.Pa = false;
    this.cancelRaf(); this.clearTimers();
    this.eE = 0; this.mD = 0; this.Ca = 0; this.Aa = 0; this.DS = 0; this.lma = undefined; this.sceneElapsed = 0; this.paused = false;
    this.state = 'dismissed';
    this.updateUi();
    this.onStateChange('dismissed');
  }

  start() {
    if (this.running || !this.root || !this.card) return;
    this.running = true;
    if (this.dismissed) { this.state = 'dismissed'; this.updateUi(); this.onStateChange('dismissed'); return; }
    this.syncSize();
    this.runLogic();
  }

  stop() {
    this.running = false;
    this.destroyed = true;
    this.cancelRaf();
    this.clearTimers();
  }
}

// src/host.js
// DSH web-client host adapter for Interlude.
// Owns DOM wiring for the conversation.input.overlay slot: composer card lookup,
// theme detection, pointer/keyboard routing, media queries, observers and cleanup.
// All timing and state decisions live in InterludeController.



const STYLE = `
[data-interlude-root]{--interlude-radius:inherit;--color-v3-surface-container-high:#252525;--color-v3-button-container-high:#424242;--color-v3-text:#d4d4d4;--color-v3-outline:#333;--color-v3-outline-accent:#87a9ff;--color-v3-surface-container:#1f1f1f;--color-v3-outline-var:#262626;--color-v3-text-on-button:#fcfcfc;--v3-shadow-sm:0 1px 3px 0 rgba(10,13,18,.1),0 1px 2px -1px rgba(10,13,18,.1)}
[data-interlude-root].is-light{--color-v3-surface-container-high:#f7f7f7;--color-v3-button-container-high:#eaeaea;--color-v3-text:#1c1c1c;--color-v3-outline:rgba(28,28,28,.17);--color-v3-outline-accent:#0b6dd3;--color-v3-surface-container:#fff;--color-v3-outline-var:rgba(28,28,28,.06);--color-v3-text-on-button:#1c1c1c}
[data-interlude-root] .interlude-refract{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit;opacity:0}
[data-interlude-root] .interlude-stage{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit}
[data-interlude-root] .interlude-canvas{position:absolute;left:0;top:-56px;width:100%;height:calc(100% + 56px);display:block;pointer-events:none;opacity:0;transition:opacity .22s cubic-bezier(.23,1,.32,1)}
[data-interlude-root][data-interlude-phase='freezing'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='frozen'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='thawing'] .interlude-canvas{opacity:1}
[data-interlude-root][data-interlude-phase='dismissed'] .interlude-canvas{display:none}
[data-interlude-root] .interlude-lake.is-dimmed{opacity:.22}
[data-interlude-root] .interlude-actors.is-dimmed{opacity:0}
@media (prefers-reduced-motion:no-preference){[data-interlude-root] .interlude-canvas{transition:opacity .22s cubic-bezier(.23,1,.32,1)}[data-interlude-root] .interlude-lake.is-dimmed,[data-interlude-root] .interlude-actors.is-dimmed{transition:opacity .18s cubic-bezier(.23,1,.32,1)}}
[data-interlude-root] .interlude-close{--ms-button-height-override:24px;--ms-button-icon-size-override:14px;position:absolute;inset-block-start:12px;inset-inline-end:12px;inline-size:24px;block-size:24px;height:24px;width:24px;margin:0;padding:0;box-sizing:border-box;border:1px solid var(--color-v3-outline);border-radius:50%;background-color:color-mix(in srgb,var(--color-v3-surface-container-high) 88%,transparent);color:var(--color-v3-text);font-family:Inter,sans-serif;font-size:14px;font-weight:500;line-height:21px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;white-space:nowrap;opacity:0;pointer-events:none;z-index:2;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);appearance:none;transition:background-color .15s cubic-bezier(.23,1,.32,1),border-color .15s cubic-bezier(.23,1,.32,1),color .15s cubic-bezier(.23,1,.32,1),opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:hover,[data-interlude-root] .interlude-close:focus-visible{background-color:var(--color-v3-button-container-high);border-color:var(--color-v3-outline);color:var(--color-v3-text);opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:focus-visible{outline:2px solid var(--color-v3-outline-accent);outline-offset:2px}
[data-interlude-root] .interlude-close::after{content:'';position:absolute;inset:-11px}
[data-interlude-root] .interlude-close svg{width:14px;height:14px;display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round}
[data-interlude-root] .interlude-tooltip{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);padding:8px 12px;border:1px solid var(--color-v3-outline-var);border-radius:12px;background:var(--color-v3-surface-container);color:var(--color-v3-text-on-button);font-family:Inter,sans-serif;font-size:12px;font-weight:400;line-height:16px;white-space:nowrap;box-shadow:var(--v3-shadow-sm);opacity:0;pointer-events:none;transition:opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close:hover .interlude-tooltip,[data-interlude-root] .interlude-close:focus-visible .interlude-tooltip{opacity:1;transition-delay:.3s}
@media (prefers-reduced-motion:reduce){[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close,[data-interlude-root] .interlude-tooltip{transition:none}}
@media (hover:none){[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}}
@media (forced-colors:active){[data-interlude-root] .interlude-refract,[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close{display:none}}
`

function detectTheme() {
  const h = document.documentElement;
  const b = document.body;
  if (h.hasAttribute('data-dsh-claude-dark') || (b && b.hasAttribute('data-ds-dark-theme'))) return 'dark';
  if (h.hasAttribute('data-dsh-claude-light') || (b && b.hasAttribute('data-ds-light-theme'))) return 'light';
  const ds = (h.getAttribute('data-ds-theme') || (b && b.getAttribute('data-ds-theme')) || '');
  if (/light/i.test(ds)) return 'light';
  if (/dark/i.test(ds)) return 'dark';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function closeIcon() {
  return React.createElement('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' },
    React.createElement('path', { d: 'M3.5 3.5l7 7M10.5 3.5l-7 7' })
  );
}

function Interlude() {
  const ref = React.useRef(null);
  const lakeRef = React.useRef(null);
  const actorRef = React.useRef(null);
  const refractRef = React.useRef(null);
  const buttonRef = React.useRef(null);
  const controllerRef = React.useRef(null);

  React.useEffect(() => {
    const root = ref.current;
    const card = root && root.closest('[data-composer-card]');
    if (!root || !card) return undefined;
    const controller = new InterludeController(root, {
      card,
      theme: detectTheme(),
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      forcedColors: matchMedia('(forced-colors: active)').matches,
      noHover: matchMedia('(hover: none)').matches,
    });
    controller.lakeCanvas = lakeRef.current;
    controller.actorCanvas = actorRef.current;
    controller.refract = refractRef.current;
    controller.button = buttonRef.current;
    controllerRef.current = controller;

    const abort = new AbortController();
    const sig = abort.signal;
    const on = (target, type, fn, opts) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, Object.assign({ signal: sig }, opts || {}));
    };

    on(document, 'keydown', (e) => {
      const onButton = isDismissTarget(e.target, controller.button) || isDismissTarget(document.activeElement, controller.button);
      if (onButton && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) return;
      if (MODIFIER_KEYS.has(e.key)) controller.rearm(); else controller.wake('keyboard');
    }, { capture: true, passive: true });

    on(document, 'pointerdown', (e) => {
      if (isDismissTarget(e.target, controller.button)) return;
      if (card.contains(e.target)) {
        const rect = root.getBoundingClientRect();
        controller.pointerDownInCard({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        controller.rearm();
      }
    }, { capture: true, passive: true });

    let tc = 0;
    on(document, 'pointermove', () => {
      const now = Date.now();
      if (now - tc >= 250) { tc = now; controller.rearm(); }
    }, { capture: true, passive: true });
    on(document, 'wheel', () => controller.rearm(), { capture: true, passive: true });
    on(document, 'touchstart', () => controller.rearm(), { capture: true, passive: true });

    for (const key of ['input', 'paste', 'drop', 'dragenter', 'compositionstart']) {
      on(card, key, (e) => {
        if (isEditableElement(e.target)) { controller.setPreferredEditor(e.target); controller.wake('keyboard'); }
      }, { capture: true, passive: true });
    }
    on(card, 'focusin', (e) => {
      if (isEditableElement(e.target) && !isDismissTarget(e.target, controller.button)) controller.setPreferredEditor(e.target);
    }, { capture: true, passive: true });

    const hover = (e) => { if (e.pointerType === 'touch') return; controller.hoverActivity(); };
    on(card, 'pointerenter', hover, { passive: true });
    on(card, 'pointermove', hover, { capture: true, passive: true });
    on(card, 'pointerleave', () => controller.hoverLeave(), { passive: true });

    on(controller.button, 'click', (e) => {
      e.preventDefault(); e.stopPropagation();
      controller.dismiss();
      if (isDismissTarget(document.activeElement, controller.button)) {
        const ed = getEditor(card, controller.preferredEditor);
        if (ed) { try { ed.focus({ preventScroll: true }); } catch (_) { ed.focus(); } }
      }
    });

    on(document, 'visibilitychange', () => controller.setVisible(document.visibilityState !== 'hidden'));

    const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mqForced = matchMedia('(forced-colors: active)');
    const mqHoverNone = matchMedia('(hover: none)');
    on(mqReduce, 'change', (e) => controller.setReducedMotion(e.matches));
    on(mqForced, 'change', (e) => controller.setForcedColors(e.matches));
    on(mqHoverNone, 'change', (e) => controller.setNoHover(e.matches));

    let ro, io, mo;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => controller.syncSize()); ro.observe(card); }
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((entries) => { const last = entries[entries.length - 1]; if (last) controller.setIntersecting(last.isIntersecting); });
      io.observe(root);
    }
    if (typeof MutationObserver === 'function' && document.documentElement) {
      mo = new MutationObserver(() => controller.themeChanged(detectTheme()));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-dsh-claude-dark', 'data-dsh-claude-light', 'data-ds-theme', 'class', 'style'] });
      if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'data-ds-light-theme', 'data-ds-theme', 'class', 'style'] });
    }

    const style = document.createElement('style');
    style.textContent = STYLE;
    root.appendChild(style);

    controller.start();
    return () => {
      abort.abort();
      controller.stop();
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      if (mo) mo.disconnect();
      style.remove();
      controllerRef.current = null;
    };
  }, []);

  return React.createElement('div', {
    ref,
    className: 'interlude-root',
    'data-interlude-root': '',
    'data-testid': 'interlude-overlay',
    style: { position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none', zIndex: 2, display: 'block', borderRadius: 'inherit', overflow: 'visible' },
  },
    React.createElement('div', { ref: refractRef, className: 'interlude-refract', 'aria-hidden': 'true' }),
    React.createElement('canvas', { ref: lakeRef, className: 'interlude-canvas interlude-lake', 'aria-hidden': 'true' }),
    React.createElement('canvas', { ref: actorRef, className: 'interlude-canvas interlude-actors', 'aria-hidden': 'true' }),
    React.createElement('button', {
      ref: buttonRef,
      type: 'button',
      className: 'interlude-close',
      'aria-label': 'Hide frozen lake',
    }, closeIcon(), React.createElement('span', { className: 'interlude-tooltip', role: 'tooltip' }, 'Hide frozen lake'))
  );
}

    return {inject:["slots"],apply(ctx){
      const name="conversation.input.overlay";
      ctx.slots.inject(name,()=>ctx.slots.register({name,id:name,order:20},Interlude));
    }};
  }
});
