// Offline verification for dsh-interlude.
// Covers draft detection, the idle/freeze/frozen/thaw state machine, hover
// pausing, dismissal persistence, reduced-motion and forced-colors paths, plus
// a no-throw smoke pass over the procedural drawing layers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {
  InterludeController,
  isEditableElement,
  editorText,
  emptyDraft,
  getEditor,
  isDismissTarget,
  MODIFIER_KEYS,
} from '../src/controller.js';
import { renderScene, SCENES } from '../src/scenes.js';
import { IceLayer } from '../src/ice.js';
import { paletteFor } from '../src/palette.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
let passed = 0;
function ok(name, fn) {
  fn();
  passed++;
  console.log('ok - ' + name);
}

class FakeEnv {
  constructor() { this.now = 0; this.seq = 0; this.timers = []; this.rafs = new Map(); }
  setTimeout(fn, ms) { const t = { fn, ms, due: this.now + ms, cancelled: false, fired: false }; this.timers.push(t); return t; }
  clearTimeout(t) { if (t) t.cancelled = true; }
  raf(cb) { const id = ++this.seq; this.rafs.set(id, cb); return id; }
  caf(id) { this.rafs.delete(id); }
  devicePixelRatio() { return 1; }
  getComputedStyle() { return null; }
  activeElement() { return null; }
  pump(ms) {
    for (let i = 0; i < ms;) {
      const step = Math.min(16, ms - i);
      i += step;
      this.now += step;
      // Only frames queued before this clock step run now. A timeout that
      // schedules rAF must not also execute that new frame at the same instant.
      const cbs = [...this.rafs.values()];
      this.rafs.clear();
      for (const t of this.timers) {
        if (!t.cancelled && !t.fired && t.due <= this.now) { t.fired = true; t.fn(); }
      }
      for (const cb of cbs) cb(this.now);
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
  return {
    dataset: {},
    style: {},
    classList: { toggle() {} },
    closest() { return null; },
  };
}
function fakeEditable(text) {
  return { isContentEditable: true, textContent: text, value: undefined, tagName: 'DIV', getAttribute() { return 'textbox'; } };
}
function makeController(options = {}) {
  const env = new FakeEnv();
  const store = new Map();
  const controller = new InterludeController(fakeRoot(), {
    card: fakeCard(options.editables || []),
    env,
    readStorage: (k) => store.get(k) === 'true',
    writeStorage: (k, v) => { if (v) store.set(k, 'true'); else store.delete(k); },
    ...options.controller,
  });
  controller.width = 693;
  controller.height = 104;
  controller.radius = 12;
  controller.dpr = 1;
  return { controller, env, store };
}

ok('editable detection covers contenteditable, textarea, input and role=textbox', () => {
  assert.equal(isEditableElement(fakeEditable('')), true);
  assert.equal(isEditableElement({ tagName: 'TEXTAREA', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'INPUT', value: '' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV', getAttribute: () => 'textbox' }), true);
  assert.equal(isEditableElement({ tagName: 'DIV' }), false);
  assert.equal(isEditableElement(null), false);
});

ok('editorText strips zero-width spaces and emptyDraft follows every editable', () => {
  const a = fakeEditable('\u200b');
  const b = fakeEditable('');
  assert.equal(editorText(a), '');
  assert.equal(emptyDraft(fakeCard([a, b])), true);
  b.textContent = '冬';
  assert.equal(emptyDraft(fakeCard([a, b])), false);
  assert.equal(emptyDraft(fakeCard([fakeEditable('\u200b')])), true);
});

ok('getEditor prefers a contained preferred editor then textarea then editable', () => {
  const preferred = fakeEditable('x');
  const card = fakeCard([preferred]);
  assert.equal(getEditor(card, preferred), preferred);
  assert.equal(getEditor(card, fakeEditable('y')), preferred);
  const ta = { tagName: 'TEXTAREA', value: '' };
  const card2 = { contains: () => false, getElementsByTagName: () => [ta], querySelector: () => null };
  assert.equal(getEditor(card2, null), ta);
});

ok('isDismissTarget only matches descendants of the button', () => {
  const button = { contains: (el) => el === 'icon' };
  assert.equal(isDismissTarget('icon', button), true);
  assert.equal(isDismissTarget('other', button), false);
  assert.equal(isDismissTarget('icon', null), false);
});

ok('modifier key set excludes printable keys used for wake', () => {
  assert.equal(MODIFIER_KEYS.has('Tab'), true);
  assert.equal(MODIFIER_KEYS.has('a'), false);
  assert.equal(MODIFIER_KEYS.has('Enter'), false);
});

ok('idle 6000ms freezes over 5500ms then stays frozen until wake', () => {
  const { controller, env } = makeController();
  controller.start();
  assert.equal(controller.state, 'waiting');
  env.pump(5999);
  assert.equal(controller.state, 'waiting');
  env.pump(1);
  assert.equal(controller.state, 'freezing');
  env.pump(5488);
  assert.equal(controller.state, 'freezing');
  env.pump(16);
  assert.equal(controller.state, 'frozen');
  assert.equal(controller.eE, 1);
  env.pump(5000);
  assert.equal(controller.state, 'frozen');
  controller.wake('pointer', { x: 1, y: 1 });
  assert.equal(controller.state, 'thawing');
});

ok('thaw completes in 800ms and returns to waiting with a fresh idle timer', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.state, 'frozen');
  controller.wake('keyboard');
  env.pump(784);
  assert.equal(controller.state, 'thawing');
  env.pump(16);
  assert.equal(controller.state, 'waiting');
  assert.equal(controller.eE, 0);
  assert.equal(controller.mD, 0);
  assert.equal(controller.qb, true);
});

ok('non-empty draft prevents freezing and re-arms the idle timer', () => {
  const editor = fakeEditable('draft');
  const { controller, env } = makeController({ editables: [editor] });
  controller.setPreferredEditor(editor);
  controller.start();
  env.pump(6000);
  assert.equal(controller.state, 'waiting');
  assert.notEqual(controller.waitTimer, undefined);
  editor.textContent = '';
  env.pump(6000);
  assert.equal(controller.state, 'freezing');
});

ok('hover during frozen pauses actor time and dims; leave resumes', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.state, 'frozen');
  const before = controller.sceneElapsed;
  controller.hoverActivity();
  assert.equal(controller.Pa, true);
  assert.equal(controller.paused, true);
  env.pump(500);
  assert.equal(controller.sceneElapsed, before);
  controller.hoverLeave();
  assert.equal(controller.Pa, false);
  assert.equal(controller.paused, false);
  env.pump(100);
  assert.ok(controller.sceneElapsed > before);
});

ok('pointer still over card after thaw blocks refreeze until leave', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  controller.pointerDownInCard({ x: 0, y: 0 });
  assert.equal(controller.state, 'thawing');
  env.pump(800);
  assert.equal(controller.state, 'waiting');
  assert.equal(controller.nAa, true);
  assert.equal(controller.waitTimer, undefined);
  controller.hoverLeave();
  assert.notEqual(controller.waitTimer, undefined);
});

ok('wake during waiting only rearms and never skips the idle delay', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(3000);
  controller.wake('keyboard');
  env.pump(3000);
  assert.equal(controller.state, 'waiting');
  env.pump(3000);
  assert.equal(controller.state, 'freezing');
});

ok('dismiss writes its own storage key, reads the legacy key, and stops forever', () => {
  const legacy = makeController({ controller: { legacyStorageKey: 'ais_frozen_lake_dismissed' } });
  legacy.store.set('ais_frozen_lake_dismissed', 'true');
  const legacyController = new InterludeController(fakeRoot(), {
    card: fakeCard(), env: new FakeEnv(),
    readStorage: (k) => legacy.store.get(k) === 'true',
    writeStorage: (k, v) => { if (v) legacy.store.set(k, 'true'); else legacy.store.delete(k); },
    storageKey: 'dsh-interlude:dismissed',
  });
  assert.equal(legacyController.dismissed, true);
  const { controller, env, store } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  controller.dismiss();
  assert.equal(controller.state, 'dismissed');
  assert.equal(store.get('dsh-interlude:dismissed'), 'true');
  env.pump(20000);
  assert.equal(controller.state, 'dismissed');
});

ok('reduced motion freezes immediately on the idle timer', () => {
  const { controller, env } = makeController({ controller: { reduceMotion: true } });
  controller.start();
  env.pump(6000);
  assert.equal(controller.state, 'frozen');
  assert.equal(controller.eE, 1);
});

ok('forced colors reset an active scene back to waiting', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(6000 + 5500);
  assert.equal(controller.state, 'frozen');
  controller.setForcedColors(true);
  assert.equal(controller.state, 'waiting');
  assert.equal(controller.forcedColors, true);
});

ok('visibility loss cancels timers and raf until visible again', () => {
  const { controller, env } = makeController();
  controller.start();
  env.pump(3000);
  controller.setVisible(false);
  env.pump(10000);
  assert.equal(controller.state, 'waiting');
  controller.setVisible(true);
  env.pump(6000);
  assert.equal(controller.state, 'freezing');
});

function fakeCanvas() {
  const canvas = { width: 0, height: 0, style: {}, classList: { toggle() {} } };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop === 'canvas') return canvas;
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return (...args) => undefined;
    },
    set() { return true; },
  });
  canvas.getContext = () => ctx;
  return canvas;
}

ok('drawing layers execute for all four scenes in both themes without throwing', () => {
  assert.equal(SCENES.length, 4);
  for (const theme of ['dark', 'light']) {
    const palette = paletteFor(theme);
    for (let i = 0; i < SCENES.length; i++) {
      const lake = fakeCanvas();
      const actor = fakeCanvas();
      new IceLayer(20261215).render(lake, 693, 160, 1, palette, 1, 12);
      renderScene(actor, 693, 160, 1, palette, i, 3.25, 20261215, 0.5);
    }
  }
});

ok('controller render path is safe with stub canvases', () => {
  const { controller } = makeController();
  controller.lakeCanvas = fakeCanvas();
  controller.actorCanvas = fakeCanvas();
  controller.eE = 1;
  controller.mD = 0.25;
  controller.state = 'thawing';
  controller.render();
});

ok('build emits a self-contained client without legacy runtime references', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.mjs')], { cwd: root, stdio: 'pipe' });
  const client = readFileSync(path.join(root, 'client.js'), 'utf8');
  assert.match(client, /dsh-interlude/);
  assert.match(client, /interlude-overlay/);
  assert.doesNotMatch(client, /dsh-winter-composer|winter-rink|__WinterRuntime|runtime-core|google-symbols|WinterGoogleSymbols/);
  execFileSync(process.execPath, ['--check', path.join(root, 'client.js')], { cwd: root, stdio: 'pipe' });
});

console.log(`verify: ${passed} checks passed`);
