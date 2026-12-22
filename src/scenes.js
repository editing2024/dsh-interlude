// Four original winter vignettes choreographed on a shared timeline.
// Coordinates are in a 693x160 logical composer space and scale to any canvas.
import { ANGLER, TENT, BUCKET, HOLE, FISH, RUNNER, KITE, HOCKEY, PUCK, SKATER, drawSprite, drawShadow } from './sprites.js';
import { clamp, mulberry32, smoothstep } from './random.js';

export const SCENES = [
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

export function renderScene(canvas, width, height, dpr, palette, sceneIndex, localSeconds, seed = 20261215, fade = 1) {
  const scene = SCENES[((sceneIndex % SCENES.length) + SCENES.length) % SCENES.length];
  const ctx = canvas.getContext('2d');
  begin(ctx, canvas, width, height, dpr, palette);
  const t = clamp(localSeconds, 0, scene.durationSec);
  RENDERERS[scene.id](ctx, t, palette, seed + sceneIndex * 101, fade);
  ctx.restore();
  return scene;
}
