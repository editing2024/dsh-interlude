// Deterministic regression suite for the independent Interlude state machine.
import assert from 'node:assert/strict';
import {
  InterludeController, TIMING, MODIFIER_KEYS,
  isEditableElement, editorText, getEditor, emptyDraft, isDismissTarget,
} from '../src/controller.js';
import { AtlasEngine, TOP_EXTENSION, ICE_HEIGHT, STAGE_WIDTH } from '../src/engine.js';

let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

class FakeEnv {
  constructor() { this.now = 0; this.seq = 0; this.timers = []; this.rafs = new Map(); }
  setTimeout(fn, ms) { const timer = { fn, ms, due: this.now + ms, cancelled: false, fired: false }; this.timers.push(timer); return timer; }
  clearTimeout(timer) { if (timer) timer.cancelled = true; }
  raf(cb) { const id = ++this.seq; this.rafs.set(id, cb); return id; }
  caf(id) { this.rafs.delete(id); }
  devicePixelRatio() { return 1; }
  getComputedStyle() { return { borderTopLeftRadius: '12px' }; }
  activeElement() { return null; }
  pump(ms) {
    for (let done = 0; done < ms;) {
      const step = Math.min(16, ms - done);
      done += step;
      this.now += step;
      const callbacks = [...this.rafs.values()];
      this.rafs.clear();
      for (const timer of this.timers) {
        if (!timer.cancelled && !timer.fired && timer.due <= this.now) { timer.fired = true; timer.fn(); }
      }
      for (const cb of callbacks) cb(this.now);
    }
  }
}

function fakeCard(editables = []) {
  return {
    clientWidth: 693,
    clientHeight: 104,
    contains(el) { return editables.includes(el); },
    getElementsByTagName() { return []; },
    querySelector() { return editables[0] || null; },
    querySelectorAll() { return editables; },
  };
}

function fakeRoot() {
  return { dataset: {}, style: {}, classList: { toggle() {} }, closest() { return null; } };
}

function fakeEditable(text) {
  return { isContentEditable: true, textContent: text, value: undefined, tagName: 'DIV', getAttribute: () => 'textbox' };
}

function fakeRenderer() {
  const calls = [];
  let scene = 'fish';
  return {
    calls,
    begin() { scene = 'fish'; return { name: scene, mirrored: false }; },
    duration(name) { return name === 'fish' ? 35 : 28; },
    advance() { scene = scene === 'fish' ? 'kite' : 'fish'; return { name: scene, mirrored: false }; },
    render(state) { calls.push({ ...state }); },
    reset() { calls.push({ reset: true }); },
  };
}

function makeController(options = {}) {
  const env = new FakeEnv();
  const store = new Map(options.initialStore || []);
  const renderer = options.renderer || fakeRenderer();
  const controller = new InterludeController(fakeRoot(), {
    card: fakeCard(options.editables || []),
    env,
    renderer,
    random: options.random || (() => 0.25),
    readStorage: (key) => store.get(key) === 'true',
    writeStorage: (key, value) => { if (value) store.set(key, 'true'); else store.delete(key); },
    ...options.controller,
  });
  controller.width = 693;
  controller.height = 104;
  controller.radius = 12;
  controller.dpr = 1;
  return { controller, env, store, renderer };
}

ok('timing contract matches the observed idle/freeze/thaw durations', () => {
  assert.deepEqual(TIMING, { idleMs: 6000, freezeMs: 5500, thawMs: 800, framesPerSecond: 30 });
});

ok('editable detection covers contenteditable, textarea, input and role=textbox', () => {
  assert.equal(isEditableElement(fakeEditable('')), true);
  assert.equal(isEditableElement({ tagName: 'TEXTAREA', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'INPUT', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV', getAttribute: () => 'textbox' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV' }), false);
  assert.equal(isEditableElement(null), false);
});

ok('editorText strips zero-width spaces and emptyDraft checks every editable', () => {
  const a = fakeEditable('\u200b\ufeff');
  const b = fakeEditable('');
  assert.equal(editorText(a), '');
  assert.equal(emptyDraft(fakeCard([a, b])), true);
  b.textContent = '冬';
  assert.equal(emptyDraft(fakeCard([a, b])), false);
});

ok('getEditor prefers the tracked editor then textarea then editable', () => {
  const preferred = fakeEditable('x');
  assert.equal(getEditor(fakeCard([preferred]), preferred), preferred);
  const textarea = { tagName: 'TEXTAREA', value: '' };
  const card = { contains: () => false, getElementsByTagName: () => [textarea], querySelector: () => null };
  assert.equal(getEditor(card, null), textarea);
});

ok('isDismissTarget only matches descendants of the close button', () => {
  const button = { contains: (el) => el === 'icon' };
  assert.equal(isDismissTarget('icon', button), true);
  assert.equal(isDismissTarget('other', button), false);
  assert.equal(isDismissTarget('icon', null), false);
});

ok('modifier keys never wake the scene by themselves', () => {
  for (const key of ['Alt', 'CapsLock', 'Control', 'Meta', 'Shift', 'Tab']) assert.equal(MODIFIER_KEYS.has(key), true);
  assert.equal(MODIFIER_KEYS.has('a'), false);
  assert.equal(MODIFIER_KEYS.has('Enter'), false);
});

ok('hover starts the 6000ms idle timer, then 5500ms freeze reaches frozen', () => {
  const { controller, env } = makeController();
  controller.start();
  assert.equal(controller.phase, 'waiting');
  controller.hoverActivity();
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
  env.pump(5484);
  assert.equal(controller.phase, 'freezing');
  env.pump(64);
  assert.equal(controller.phase, 'frozen');
  assert.equal(controller.freezeProgress, 1);
});

ok('a non-empty draft keeps rearming and blocks freezing until cleared', () => {
  const editor = fakeEditable('draft');
  const { controller, env } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  controller.hoverActivity();
  env.pump(12000);
  assert.equal(controller.phase, 'waiting');
  assert.notEqual(controller.idleTimer, undefined);
  editor.textContent = '';
  env.pump(7000);
  assert.notEqual(controller.phase, 'waiting');
});

ok('hover pause freezes actor time and dims; leaving resumes both', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  assert.equal(controller.phase, 'frozen');
  const before = controller.sceneTime;
  assert.equal(controller.isPaused, true);
  env.pump(500);
  assert.equal(controller.sceneTime, before);
  assert.ok(controller.dimLevel > 0.9);
  controller.hoverLeave();
  assert.equal(controller.isPaused, false);
  env.pump(200);
  assert.ok(controller.sceneTime > before);
  assert.ok(controller.dimLevel < 0.2);
});

ok('unhovered freezing advances scene time like the original runtime step()', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
  controller.hoverLeave();
  env.pump(5500);
  assert.equal(controller.phase, 'frozen');
  assert.ok(controller.sceneTime > 5, 'sceneTime should advance during freezing');
});

ok('dim classes follow hover pause immediately', () => {
  const { controller, env } = makeController();
  const lake = { classList: { state: {}, toggle(name, on) { this.state[name] = on; } } };
  const actor = { classList: { state: {}, toggle(name, on) { this.state[name] = on; } } };
  controller.lakeCanvas = lake;
  controller.actorCanvas = actor;
  controller.start();
  controller.hoverActivity();
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
  assert.equal(lake.classList.state['is-dimmed'], true);
  assert.equal(actor.classList.state['is-dimmed'], true);
  controller.hoverLeave();
  assert.equal(lake.classList.state['is-dimmed'], false);
  assert.equal(actor.classList.state['is-dimmed'], false);
});

ok('pointer leave cancels the idle timer until hover returns', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(3000);
  controller.hoverLeave();
  env.pump(10000);
  assert.equal(controller.phase, 'waiting');
  controller.hoverActivity();
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
});

ok('wake from frozen melts in 800ms and blocks refreeze while pointer stays', () => {
  const { controller, env, renderer } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  controller.pointerDownInCard({ x: 1, y: 1 });
  assert.equal(controller.phase, 'thawing');
  env.pump(784);
  assert.equal(controller.phase, 'thawing');
  env.pump(32);
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.freezeProgress, 0);
  assert.equal(controller.thawProgress, 0);
  assert.equal(controller.blockRearmUntilLeave, true);
  assert.equal(controller.idleTimer, undefined);
  assert.ok(renderer.calls.some((call) => call.reset === true));
  controller.hoverLeave();
  controller.hoverActivity();
  assert.notEqual(controller.idleTimer, undefined);
});

ok('wake while waiting only rearms and never skips the idle delay', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(3000);
  controller.wake('keyboard');
  env.pump(3000);
  assert.equal(controller.phase, 'waiting');
  env.pump(3000);
  assert.equal(controller.phase, 'freezing');
});

ok('dismiss writes both storage keys and suppresses the scene after reload', () => {
  const { controller, env, store } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  controller.dismiss();
  assert.equal(controller.phase, 'dismissed');
  assert.equal(store.get('ais_frozen_lake_dismissed'), 'true');
  assert.equal(store.get('dsh-interlude:dismissed'), 'true');
  env.pump(20000);
  assert.equal(controller.phase, 'dismissed');
  const reloaded = makeController({ initialStore: [['ais_frozen_lake_dismissed', 'true']] });
  assert.equal(reloaded.controller.dismissed, true);
});

ok('reduced motion enters frozen immediately after the idle delay', () => {
  const { controller, env } = makeController({ controller: { reduceMotion: true } });
  controller.start();
  controller.hoverActivity();
  env.pump(6000);
  assert.equal(controller.phase, 'frozen');
  assert.equal(controller.freezeProgress, 1);
});

ok('forced colors reset an active scene back to waiting', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  assert.equal(controller.phase, 'frozen');
  controller.setForcedColors(true);
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.forcedColors, true);
});

ok('visibility loss cancels timers and frames until visible again', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(3000);
  controller.setVisible(false);
  env.pump(10000);
  assert.equal(controller.phase, 'waiting');
  controller.setVisible(true);
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
});

ok('scene rotation advances when the current clip reaches its duration', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  controller.hoverLeave();
  env.pump(35000);
  assert.equal(controller.sceneName, 'fish');
  assert.ok(controller.sceneTime >= 34 && controller.sceneTime < 35);
});

ok('theme changes reach the renderer without disturbing the phase', () => {
  const { controller, env, renderer } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(6000 + 5500);
  controller.setTheme('light');
  const last = renderer.calls[renderer.calls.length - 1];
  assert.equal(last.theme, 'light');
  assert.equal(controller.phase, 'frozen');
});

ok('dispose cancels all pending work', () => {
  const { controller, env } = makeController();
  controller.start();
  controller.hoverActivity();
  env.pump(3000);
  controller.dispose();
  env.pump(20000);
  assert.equal(controller.phase, 'waiting');
  assert.equal(env.rafs.size, 0);
});

function recordingCanvas() {
  const commands = [];
  const ctx = {
    commands,
    setTransform(...args) { commands.push({ op: 'setTransform', args }); },
    clearRect(...args) { commands.push({ op: 'clearRect', args }); },
    drawImage(...args) { commands.push({ op: 'drawImage', args }); },
    save() { commands.push({ op: 'save' }); },
    restore() { commands.push({ op: 'restore' }); },
    translate(...args) { commands.push({ op: 'translate', args }); },
    scale(...args) { commands.push({ op: 'scale', args }); },
    createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {},
  };
  return { width: 0, height: 0, getContext: () => ctx };
}

ok('canvases use real card size plus the 56px top extension at native DPR', () => {
  const engine = new AtlasEngine({ ice: '', frost: '' }, {
    imageFactory: () => ({ naturalWidth: 1, naturalHeight: 1, onload: null, src: '' }),
    canvasFactory: recordingCanvas,
  });
  engine.canvas = recordingCanvas();
  engine.actorCanvas = recordingCanvas();
  assert.equal(engine.resize(867, 144, 1, 12), true);
  assert.equal(engine.canvas.width, 867);
  assert.equal(engine.canvas.height, 144 + TOP_EXTENSION);
  assert.equal(engine.actorCanvas.width, 867);
  assert.equal(engine.actorCanvas.height, 144 + TOP_EXTENSION);
  assert.equal(engine.resize(867, 144, 1, 12), false);
  assert.equal(engine.resize(693, 104, 2, 8), true);
  assert.equal(engine.canvas.width, 1386);
  assert.equal(engine.canvas.height, (104 + TOP_EXTENSION) * 2);
});

ok('resident frames are native 1:1, anchored to the stage bottom-right corner', () => {
  let imageCounter = 0;
  const engine = new AtlasEngine({
    ice: '', frost: '',
    fish: { x: 930, y: 100, w: 290, h: 132, pages: ['page0'] },
  }, {
    imageFactory: () => ({ naturalWidth: 1450, naturalHeight: 792, onload: null, src: '' }),
    canvasFactory: recordingCanvas,
  });
  engine.canvas = recordingCanvas();
  engine.actorCanvas = recordingCanvas();
  engine.resize(867, 144, 1, 12);
  engine.render({ phase: 'frozen', freezeProgress: 1, thawProgress: 0, sceneTime: 0, sceneName: 'fish', mirrored: false, theme: 'dark' });
  const actor = engine.actorCanvas.getContext().commands;
  assert.deepEqual(actor.find((c) => c.op === 'setTransform' && c.args[5] === TOP_EXTENSION).args, [1, 0, 0, 1, 0, TOP_EXTENSION]);
  const draws = actor.filter((c) => c.op === 'drawImage');
  assert.equal(draws.length, 1);
  assert.deepEqual(draws[0].args.slice(5), [930 + (867 - STAGE_WIDTH), 100 + (144 - 232), 290, 132]);
  const lake = engine.canvas.getContext().commands.filter((c) => c.op === 'drawImage');
  assert.equal(lake.length, 1);
  assert.deepEqual(lake[0].args.slice(1), [0, 0]);
  const ice = engine.iceSurface.getContext().commands.filter((c) => c.op === 'drawImage');
  assert.deepEqual(ice[0].args.slice(1), [0, 144 - ICE_HEIGHT, 867, ICE_HEIGHT]);
  engine.render({ phase: 'frozen', freezeProgress: 1, thawProgress: 0, sceneTime: 0, sceneName: 'fish', mirrored: true, theme: 'dark' });
  const mirrored = engine.actorCanvas.getContext().commands.filter((c) => c.op === 'drawImage').pop();
  assert.deepEqual(mirrored.args.slice(5), [577, 12, 290, 132]);
  const cmds = engine.actorCanvas.getContext().commands;
  assert.ok(cmds.some((c) => c.op === 'translate' && c.args[0] === 867));
  assert.ok(cmds.some((c) => c.op === 'scale' && c.args[0] === -1 && c.args[1] === 1));
});

console.log(`verify: ${passed} checks passed`);
