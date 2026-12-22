// Original hand-authored pixel-art sprites for Interlude.
// Each character maps to a color; '.' is transparent. Sprites are intentionally
// small and drawn at the composer's native pixel scale.

export const COLORS = {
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
export const ANGLER = [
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
export const TENT = [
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
export const BUCKET = [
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
export const HOLE = [
  '..kkkkkk..',
  '.kwwwwwwk.',
  'kwtTTTTtwk',
  'kwttTTttwk',
  'kwtTTTTtwk',
  '.kwwwwwwk.',
  '..kkkkkk..',
];

// 6x4 small fish.
export const FISH = [
  '.kkkk.',
  'kbbBBk',
  'kwwBBk',
  '.kkkk.',
];

// 12x18 standing child holding a kite string.
export const RUNNER = [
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
export const KITE = [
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
export const HOCKEY = [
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
export const PUCK = [
  'kk',
  'kk',
];

// 11x17 skating child with a flowing scarf.
export const SKATER = [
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
export function drawSprite(ctx, rows, x, y, scale = 1, flip = false, alpha = 1) {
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

export function drawShadow(ctx, x, y, rx, ry, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
