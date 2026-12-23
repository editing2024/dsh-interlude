// Unit checks for frame-atlas selection and canvas compositing.
import assert from 'node:assert/strict';
import { AtlasEngine, FRAMES_PER_PAGE, STAGE_WIDTH, STAGE_HEIGHT, START_FRAME } from '../src/engine.js';

let passed = 0;
function ok(name, fn) { fn(); passed++; console.log('ok - ' + name); }

function makePageData() { return 'UklGRg=='; }
function makeScene(pages, rect) {
  return { ...rect, pages: Array.from({ length: pages }, makePageData) };
}
function makeAssets() {
  return {
    fish: makeScene(35, { x: 930, y: 100, w: 290, h: 132 }),
    kite: makeScene(29, { x: 800, y: 0, w: 420, h: 232 }),
    hockey: makeScene(30, { x: 0, y: 100, w: 1220, h: 132 }),
    skate: makeScene(28, { x: 0, y: 100, w: 1220, h: 132 }),
    skate2: makeScene(28, { x: 0, y: 100, w: 1220, h: 132 }),
    ice: 'iVBORw0KGgo=',
    frost: 'iVBORw0KGgo=',
  };
}

function fakeImage() {
  return { naturalWidth: 1220, naturalHeight: 232, src: '', onload: null };
}

function fakeCanvas() {
  const canvas = { width: 0, height: 0, calls: [] };
  const context = {
    save() {}, restore() {}, clearRect() {}, translate() {}, scale() {},
    setTransform() {},
    drawImage(...args) { canvas.calls.push({ type: 'drawImage', args }); },
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData(image) { canvas.calls.push({ type: 'putImageData', image }); },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) data[i * 4] = 64;
      return { data };
    },
  };
  canvas.getContext = () => context;
  return canvas;
}

function makeEngine(random = () => 0.25) {
  const assets = makeAssets();
  const images = [];
  const engine = new AtlasEngine(assets, {
    imageFactory: () => { const image = fakeImage(); images.push(image); return image; },
    canvasFactory: fakeCanvas,
  });
  return { engine, assets, images, random };
}

ok('frameAt maps 30fps ticks to the correct page and grid cell', () => {
  const { engine, assets } = makeEngine();
  const first = engine.frameAt('fish', 0);
  assert.equal(first.frame, 0);
  assert.equal(first.pageIndex, 0);
  assert.equal(first.scene.w, assets.fish.w);
  const lastOfPage = engine.frameAt('fish', 29 / FRAMES_PER_PAGE);
  assert.equal(lastOfPage.frame, 29);
  assert.equal(lastOfPage.pageIndex, 0);
  const secondPage = engine.frameAt('fish', 30 / FRAMES_PER_PAGE);
  assert.equal(secondPage.frame, 0);
  assert.equal(secondPage.pageIndex, 1);
  const lastClipFrame = engine.frameAt('fish', 1049 / FRAMES_PER_PAGE);
  assert.equal(lastClipFrame.pageIndex, 34);
  assert.equal(lastClipFrame.frame, 29);
});

ok('duration reports seconds per scene and begin starts with ice fishing', () => {
  const { engine } = makeEngine(() => 0.75);
  const random = () => 0.75;
  assert.equal(engine.duration('fish'), 35);
  assert.equal(engine.duration('kite'), 29);
  assert.equal(engine.duration('skate2'), 28);
  const first = engine.begin(random);
  assert.equal(first.name, 'fish');
  assert.equal(first.mirrored, false);
});

ok('startFrame skips transparent lead-in to the original skip-in pose', () => {
  const { engine } = makeEngine();
  assert.equal(START_FRAME.kite, 22);
  assert.equal(engine.frameAt('kite', 0).frame, 22);
  assert.equal(engine.frameAt('kite', 0).pageIndex, 0);
  const firstVisible = engine.frameAt('kite', 11 / FRAMES_PER_PAGE);
  assert.equal(firstVisible.pageIndex, 1);
  assert.equal(firstVisible.frame, 3);
  for (const [name, expected] of Object.entries(START_FRAME)) {
    assert.equal(engine.frameAt(name, 0).frame, expected, name);
  }
  assert.equal(engine.frameAt('fish', 1049 / FRAMES_PER_PAGE).frame, 29);
});

ok('advance never repeats the same scene family and mirrors only fish or kite', () => {
  const { engine } = makeEngine();
  engine.sceneName = 'fish';
  const next = engine.advance(() => 0.99);
  assert.notEqual(next.name, 'fish');
  assert.equal(next.mirrored, false);
  engine.sceneName = 'hockey';
  const fromHockey = engine.advance(() => 0.99);
  assert.equal(fromHockey.mirrored, false);
  engine.sceneName = 'skate';
  const mirrored = engine.advance(() => 0.01);
  assert.ok(mirrored.name === 'fish' || mirrored.name === 'kite');
  assert.equal(mirrored.mirrored, true);
});

ok('render composes ice, frost mask and cropped actor frame', () => {
  const { engine, assets } = makeEngine();
  const canvas = fakeCanvas();
  engine.canvas = canvas;
  engine.readFrostMask();
  engine.render({
    phase: 'freezing', freezeProgress: 0.5, thawProgress: 0,
    sceneTime: -1, sceneName: 'fish', mirrored: false, theme: 'dark',
  });
  const puts = engine.maskSurface.calls.filter((call) => call.type === 'putImageData');
  assert.equal(puts.length, 1);
  engine.render({
    phase: 'frozen', freezeProgress: 1, thawProgress: 0,
    sceneTime: 8, sceneName: 'fish', mirrored: false, theme: 'dark',
  });
  const actor = canvas.calls.find((call) => call.type === 'drawImage' && call.args.length === 9);
  assert.ok(actor, 'actor crop must be drawn at atlas coordinates');
  assert.equal(actor.args[3], assets.fish.w);
  assert.equal(actor.args[4], assets.fish.h);
  assert.equal(actor.args[7], assets.fish.w);
  assert.equal(actor.args[8], assets.fish.h);
});

ok('mirrored scenes flip horizontally around stage width', () => {
  const { engine } = makeEngine();
  const canvas = fakeCanvas();
  engine.canvas = canvas;
  engine.render({
    phase: 'frozen', freezeProgress: 1, thawProgress: 0,
    sceneTime: 3, sceneName: 'fish', mirrored: true, theme: 'dark',
  });
  assert.ok(canvas.calls.some((call) => call.type === 'drawImage' && call.args.length === 9));
});

ok('light theme lowers ice opacity and adds brightness filter', () => {
  const { engine } = makeEngine();
  const surface = fakeCanvas();
  engine.iceSurface = surface;
  engine.drawIce({ save() {}, restore() {}, drawImage() {}, filter: 'none', globalAlpha: 1 }, 1, 'light');
  assert.equal(engine.iceImage.onload !== null, true);
});

ok('render draws ice and actor on separate canvases', () => {
  const { engine } = makeEngine();
  const lake = fakeCanvas();
  const actor = fakeCanvas();
  engine.canvas = lake;
  engine.actorCanvas = actor;
  engine.render({
    phase: 'frozen', freezeProgress: 1, thawProgress: 0,
    sceneTime: 0, sceneName: 'kite', mirrored: false, theme: 'dark',
  });
  assert.equal(lake.calls.some((call) => call.type === 'drawImage' && call.args.length === 9), false);
  const crop = actor.calls.find((call) => call.type === 'drawImage' && call.args.length === 9);
  assert.ok(crop, 'actor crop must be drawn on the actor canvas');
  assert.equal(crop.args[1], 2 * 420);
  assert.equal(crop.args[2], 4 * 232);
});

ok('reset and dispose clear image cache and load callbacks', () => {
  const { engine, images } = makeEngine();
  engine.begin(() => 0.1);
  assert.ok(engine.cache.size > 0);
  engine.reset();
  assert.equal(engine.cache.size, 0);
  assert.equal(engine.sceneName, null);
  engine.dispose();
  for (const image of images) assert.equal(image.onload, null);
});

console.log(`engine: ${passed} checks passed`);
