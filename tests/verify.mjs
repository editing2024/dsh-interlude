// Deterministic regression suite for the independent Interlude state machine.
import assert from 'node:assert/strict';
import {
  InterludeController, TIMING, MODIFIER_KEYS,
  isEditableElement, editorText, getEditor, emptyDraft, isDismissTarget,
} from '../src/controller.js';
import { AtlasEngine, TOP_EXTENSION, ICE_HEIGHT, STAGE_WIDTH } from '../src/engine.js';
import {
  SETTINGS_KEY, DEFAULT_SETTINGS, SETTINGS_LIMITS,
  normalizeSettings, readStoredSettings, createSettingsStore,
} from '../src/settings.js';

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

ok('editable detection covers contenteditable, textarea, text inputs and role=textbox', () => {
  assert.equal(isEditableElement(fakeEditable('')), true);
  assert.equal(isEditableElement({ tagName: 'TEXTAREA', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'INPUT', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'INPUT', type: 'search', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'INPUT', type: 'checkbox', getAttribute: () => 'checkbox' }), false);
  assert.equal(isEditableElement({ tagName: 'INPUT', type: 'range', getAttribute: () => 'range' }), false);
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

ok('mounting arms the idle timer; 6000ms idle then 5500ms freeze reaches frozen', () => {
  const { controller, env } = makeController();
  controller.start();
  assert.equal(controller.phase, 'waiting');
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

ok('hover dims and pauses the scene without resetting the idle timer', () => {
  const { controller, env } = makeController();
  const lake = { classList: { state: {}, toggle(name, on) { this.state[name] = on; } } };
  const actor = { classList: { state: {}, toggle(name, on) { this.state[name] = on; } } };
  controller.lakeCanvas = lake;
  controller.actorCanvas = actor;
  controller.start();
  env.pump(3000);
  controller.hoverActivity();
  env.pump(2999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
  assert.equal(controller.isPaused, true);
  assert.equal(lake.classList.state['is-dimmed'], true);
  assert.equal(actor.classList.state['is-dimmed'], true);
  const before = controller.sceneTime;
  env.pump(500);
  assert.equal(controller.sceneTime, before, 'scene clock pauses while hovered');
  assert.ok(controller.dimLevel > 0.9);
  controller.hoverLeave();
  assert.equal(controller.phase, 'freezing');
  assert.equal(controller.isPaused, false);
  env.pump(16);
  assert.equal(lake.classList.state['is-dimmed'], false);
  assert.ok(controller.sceneTime > before, 'scene clock resumes after leaving');
  env.pump(5200);
  assert.equal(controller.phase, 'frozen');
});

ok('a non-empty draft pauses triggering until cleared, then re-arms', () => {
  const editor = fakeEditable('draft');
  const { controller, env } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  env.pump(12000);
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.idleTimer, undefined);
  editor.textContent = '';
  controller.draftChanged();
  assert.notEqual(controller.idleTimer, undefined);
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
});

ok('typing while frozen thaws in 800ms; cleared draft re-arms after idle, non-empty stays hidden', () => {
  const editor = fakeEditable('');
  const { controller, env } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.phase, 'frozen');
  editor.textContent = '冬';
  controller.wake('typing');
  assert.equal(controller.phase, 'thawing');
  env.pump(784);
  assert.equal(controller.phase, 'thawing');
  env.pump(32);
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.freezeProgress, 0);
  assert.equal(controller.thawProgress, 0);
  env.pump(15000);
  assert.equal(controller.phase, 'waiting', 'non-empty draft keeps scene hidden');
  editor.textContent = '';
  controller.draftChanged();
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
});

ok('send-like programmatic draft clear re-arms idle so the scene returns while a task runs', () => {
  const editor = fakeEditable('');
  const { controller, env } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.phase, 'frozen');
  editor.textContent = '跑任务';
  controller.wake('typing');
  env.pump(800);
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.idleTimer, undefined, 'non-empty draft keeps the scene hidden');
  env.pump(1500);
  // Lexical clears the editor programmatically on send: the DOM text is gone
  // but no native input event fires. The host draft observer reports it here.
  editor.textContent = '';
  assert.equal(controller.phase, 'waiting');
  controller.draftChanged();
  assert.notEqual(controller.idleTimer, undefined, 'observer notification arms the idle timer');
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
  env.pump(5500);
  assert.equal(controller.phase, 'frozen', 'scene returns while the task is still running');
  const before = controller.sceneTime;
  controller.draftChanged();
  env.pump(500);
  assert.equal(controller.phase, 'frozen', 'stray draft checks never hide a visible scene');
  assert.ok(controller.sceneTime > before, 'scene clock keeps running during the working state');
});

ok('wake while waiting with an empty draft never resets or skips the idle delay', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(3000);
  controller.wake('keyboard');
  env.pump(3000);
  assert.equal(controller.phase, 'freezing');
});

ok('typing events only wake the scene when the draft is in the composer editor', () => {
  const editor = fakeEditable('');
  const { controller, env, renderer } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.phase, 'frozen');
  controller.pointerDownInCard({ x: 10, y: 10 });
  assert.equal(controller.phase, 'frozen', 'clicks do not dismiss the scene');
  env.pump(300);
  assert.ok(controller.sceneTime > 5);
  editor.textContent = '字';
  controller.wake('typing');
  assert.equal(controller.phase, 'thawing');
  env.pump(900);
  assert.equal(controller.phase, 'waiting');
  assert.ok(renderer.calls.some((call) => call.reset === true));
  assert.equal(controller.idleTimer, undefined, 'non-empty draft stays hidden after thaw');
  editor.textContent = '';
  controller.draftChanged();
  assert.notEqual(controller.idleTimer, undefined, 'cleared draft arms idle again');
});

ok('dismiss writes both storage keys, suppresses reloads, and undismiss restores triggering', () => {
  const { controller, env, store } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  controller.dismiss();
  assert.equal(controller.phase, 'dismissed');
  assert.equal(store.get('ais_frozen_lake_dismissed'), 'true');
  assert.equal(store.get('dsh-interlude:dismissed'), 'true');
  env.pump(20000);
  assert.equal(controller.phase, 'dismissed');
  const reloaded = makeController({ initialStore: [['ais_frozen_lake_dismissed', 'true']] });
  assert.equal(reloaded.controller.dismissed, true);
  controller.undismiss();
  assert.equal(controller.dismissed, false);
  assert.equal(store.has('ais_frozen_lake_dismissed'), false);
  assert.equal(store.has('dsh-interlude:dismissed'), false);
  assert.equal(controller.phase, 'waiting');
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
});

ok('reduced motion enters frozen immediately after the idle delay', () => {
  const { controller, env } = makeController({ controller: { reduceMotion: true } });
  controller.start();
  env.pump(6000);
  assert.equal(controller.phase, 'frozen');
  assert.equal(controller.freezeProgress, 1);
});

ok('forced colors preference never blocks or resets the scene', () => {
  const { controller, env } = makeController({ controller: { forcedColors: true } });
  controller.start();
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
  env.pump(5500);
  assert.equal(controller.phase, 'frozen');
  controller.setForcedColors(true);
  assert.equal(controller.phase, 'frozen');
  controller.setForcedColors(false);
  env.pump(300);
  assert.equal(controller.phase, 'frozen');
});

ok('visibility and intersection changes neither cancel nor reset the scene', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(3000);
  controller.setVisible(false);
  controller.setIntersecting(false);
  env.pump(3000);
  assert.equal(controller.phase, 'freezing');
  controller.setVisible(true);
  controller.setIntersecting(true);
  env.pump(1000);
  assert.equal(controller.phase, 'freezing', 'state continues instead of restarting the timer');
});

ok('enable toggle cancels timers and re-enabling re-arms the idle delay', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(2000);
  controller.applyConfig({ enabled: false });
  assert.equal(controller.phase, 'waiting');
  assert.equal(controller.idleTimer, undefined);
  env.pump(10000);
  assert.equal(controller.phase, 'waiting');
  controller.applyConfig({ enabled: true });
  assert.notEqual(controller.idleTimer, undefined);
  env.pump(5999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
});

ok('changing idleMs while waiting reschedules the idle timer', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(1000);
  controller.applyConfig({ idleMs: 2000 });
  env.pump(1999);
  assert.equal(controller.phase, 'waiting');
  env.pump(16);
  assert.equal(controller.phase, 'freezing');
});

ok('changing freezeMs during freezing applies immediately', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000);
  assert.equal(controller.phase, 'freezing');
  controller.applyConfig({ freezeMs: 1000 });
  env.pump(992);
  assert.equal(controller.phase, 'freezing');
  env.pump(32);
  assert.equal(controller.phase, 'frozen');
});

ok('scene rotation advances when the current clip reaches its duration', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  env.pump(35000);
  assert.equal(controller.sceneName, 'kite');
  assert.ok(controller.sceneTime >= 0 && controller.sceneTime < 6);
});

ok('theme changes reach the renderer without disturbing the phase', () => {
  const { controller, env, renderer } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  controller.setTheme('light');
  const last = renderer.calls[renderer.calls.length - 1];
  assert.equal(last.theme, 'light');
  assert.equal(controller.theme, 'light');
  env.pump(16);
  assert.equal(controller.phase, 'frozen');
});

ok('dispose cancels all pending work', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(3000);
  controller.dispose();
  env.pump(20000);
  assert.equal(controller.phase, 'waiting');
  assert.equal(env.rafs.size, 0);
});

ok('settings defaults, clamping and rounding are validated', () => {
  assert.deepEqual({ ...DEFAULT_SETTINGS }, { enabled: true, idleMs: 6000, freezeMs: 5500 });
  assert.deepEqual(normalizeSettings(null), { enabled: true, idleMs: 6000, freezeMs: 5500 });
  assert.deepEqual(normalizeSettings({ enabled: false, idleMs: 123, freezeMs: 999999 }),
    { enabled: false, idleMs: SETTINGS_LIMITS.idleMs.min, freezeMs: SETTINGS_LIMITS.freezeMs.max });
  assert.equal(normalizeSettings({ idleMs: 2345 }).idleMs, 2500);
  assert.equal(normalizeSettings({ freezeMs: 'abc' }).freezeMs, 5500);
  assert.equal(normalizeSettings({ enabled: 'no' }).enabled, true);
});

ok('settings store persists, notifies on change and resets to defaults', () => {
  const backing = new Map();
  const storage = {
    getItem: (key) => (backing.has(key) ? backing.get(key) : null),
    setItem: (key, value) => { backing.set(key, String(value)); },
  };
  const store = createSettingsStore(storage);
  assert.deepEqual(store.get(), { ...DEFAULT_SETTINGS });
  const seen = [];
  const unsubscribe = store.subscribe((value) => seen.push(value));
  store.update({ idleMs: 8000 });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].idleMs, 8000);
  assert.deepEqual(JSON.parse(backing.get(SETTINGS_KEY)), { enabled: true, idleMs: 8000, freezeMs: 5500 });
  store.update({ idleMs: 8000 });
  assert.equal(seen.length, 1, 'unchanged update must not notify');
  const reloaded = createSettingsStore(storage);
  assert.equal(reloaded.get().idleMs, 8000);
  store.reset();
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1], { ...DEFAULT_SETTINGS });
  assert.deepEqual(readStoredSettings(storage), { ...DEFAULT_SETTINGS });
  unsubscribe();
  store.update({ idleMs: 3000 });
  assert.equal(seen.length, 2);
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
  assert.deepEqual(ice[0].args.slice(1), [0, 0, 867, 144]);
  engine.render({ phase: 'frozen', freezeProgress: 1, thawProgress: 0, sceneTime: 0, sceneName: 'fish', mirrored: true, theme: 'dark' });
  const mirrored = engine.actorCanvas.getContext().commands.filter((c) => c.op === 'drawImage').pop();
  assert.deepEqual(mirrored.args.slice(5), [577, 12, 290, 132]);
  const cmds = engine.actorCanvas.getContext().commands;
  assert.ok(cmds.some((c) => c.op === 'translate' && c.args[0] === 867));
  assert.ok(cmds.some((c) => c.op === 'scale' && c.args[0] === -1 && c.args[1] === 1));
});

console.log('verify: ' + passed + ' checks passed');
