// Procedural frozen-lake layer. No external assets; all cracks and frost are
// generated from a deterministic seed and drawn with Canvas 2D primitives.
import { mulberry32, clamp, smoothstep } from './random.js';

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

export class IceLayer {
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
