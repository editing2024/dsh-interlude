// Domain-level interaction state for the Interlude composer scene.
// The states describe visible behaviour only; rendering and DOM wiring live
// in engine.js and host.js.

export const TIMING = Object.freeze({
  idleMs: 6000,
  freezeMs: 5500,
  thawMs: 800,
  framesPerSecond: 30,
});

export const MODIFIER_KEYS = new Set(['Alt', 'CapsLock', 'Control', 'Meta', 'Shift', 'Tab']);

const EDITABLE_SELECTOR = 'textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],input[type=text],input[type=search],input[type=url],input[type=tel],input[type=email],input[type=password],input[type=number],input:not([type])';
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'url', 'tel', 'email', 'password', 'number', '']);
const DISMISS_KEY = 'ais_frozen_lake_dismissed';
const COMPAT_DISMISS_KEY = 'dsh-interlude:dismissed';

function browserEnv() {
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

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

export function isEditableElement(element) {
  if (!element || typeof element !== 'object') return false;
  if (element.isContentEditable === true) return true;
  const tag = typeof element.tagName === 'string' ? element.tagName.toLowerCase() : '';
  if (tag === 'textarea') return true;
  if (tag === 'input') {
    const raw = typeof element.getAttribute === 'function' ? element.getAttribute('type') : element.type;
    const type = String(raw || 'text').toLowerCase();
    return TEXT_INPUT_TYPES.has(type);
  }
  return !!(element.getAttribute && element.getAttribute('role') === 'textbox');
}

export function editorText(element) {
  if (!element) return '';
  const raw = typeof element.value === 'string' ? element.value : (element.textContent || '');
  return String(raw).replace(/[\u200b\ufeff]/g, '');
}

export function getEditor(card, preferred) {
  if (!card) return null;
  if (preferred && typeof card.contains === 'function' && card.contains(preferred)) return preferred;
  if (typeof card.getElementsByTagName === 'function') {
    const textareas = card.getElementsByTagName('textarea');
    if (textareas && textareas[0]) return textareas[0];
  }
  if (typeof card.querySelector === 'function') return card.querySelector(EDITABLE_SELECTOR);
  return null;
}

export function emptyDraft(card, preferred) {
  if (!card) return true;
  if (preferred && typeof card.contains === 'function' && card.contains(preferred) && editorText(preferred).trim() !== '') return false;
  if (typeof card.getElementsByTagName === 'function') {
    const textareas = card.getElementsByTagName('textarea');
    for (let i = 0; i < textareas.length; i++) {
      if (editorText(textareas[i]).trim() !== '') return false;
    }
  }
  if (typeof card.querySelectorAll === 'function') {
    const editors = card.querySelectorAll(EDITABLE_SELECTOR);
    for (let i = 0; i < editors.length; i++) {
      if (editorText(editors[i]).trim() !== '') return false;
    }
  }
  return true;
}

export function isDismissTarget(element, button) {
  return !!(element && button && typeof button.contains === 'function' && button.contains(element));
}

export class InterludeController {
  constructor(root, options = {}) {
    this.root = root;
    this.card = options.card || (root && typeof root.closest === 'function' ? root.closest('[data-composer-card]') : null);
    this.timing = { ...TIMING, ...(options.timing || {}) };
    this.enabled = options.enabled !== false;
    this.env = options.env || browserEnv();
    this.random = typeof options.random === 'function' ? options.random : Math.random;
    this.renderer = options.renderer || null;
    this.onPhaseChange = options.onPhaseChange || (() => {});
    this.readStorage = options.readStorage || ((key) => {
      try { return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(key) === 'true'; } catch (_) { return false; }
    });
    this.writeStorage = options.writeStorage || ((key, value) => {
      try {
        if (typeof sessionStorage === 'undefined') return;
        if (value) sessionStorage.setItem(key, 'true'); else sessionStorage.removeItem(key);
      } catch (_) {}
    });

    this.phase = 'waiting';
    this.dismissed = this.readStorage(DISMISS_KEY) === true || this.readStorage(COMPAT_DISMISS_KEY) === true;
    this.theme = options.theme === 'light' ? 'light' : 'dark';
    this.reduceMotion = !!options.reduceMotion;
    this.forcedColors = !!options.forcedColors;
    this.noHover = !!options.noHover;
    this.visible = true;
    this.intersecting = true;
    this.isHovered = false;
    this.isPointerInside = false;
    this.isPaused = false;
    this.dimLevel = 0;
    this.freezeProgress = 0;
    this.thawProgress = 0;
    this.sceneTime = 0;
    this.sceneName = 'fish';
    this.mirrored = false;
    this.preferredEditor = null;
    this.width = 0;
    this.height = 0;
    this.radius = 0;
    this.dpr = 1;
    this.running = false;
    this.disposed = false;
    this.idleTimer = undefined;
    this.frameHandle = undefined;
    this.lastFrameAt = null;
  }

  // Backward-compatible read-only name for diagnostics and older tests.
  get state() { return this.phase; }

  // Only an explicit disable (settings or the user's close button) or a
  // zero-sized stage keeps the scene asleep. Visibility, viewport position,
  // pointer state and colour preferences never suppress it.
  active() {
    return !this.disposed && this.enabled && this.width > 0 && this.height > 0;
  }

  canScheduleIdle() {
    return this.phase === 'waiting' && this.active() && !this.dismissed;
  }

  canIdle() {
    return this.canScheduleIdle() && emptyDraft(this.card, this.preferredEditor);
  }

  clearIdleTimer() {
    if (this.idleTimer !== undefined) {
      this.env.clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
  }

  cancelFrames() {
    if (this.frameHandle !== undefined) {
      this.env.caf(this.frameHandle);
      this.frameHandle = undefined;
    }
    this.lastFrameAt = null;
  }

  scheduleIdle(delay = this.timing.idleMs) {
    this.clearIdleTimer();
    if (!this.canScheduleIdle()) return;
    this.idleTimer = this.env.setTimeout(() => {
      this.idleTimer = undefined;
      if (!this.canScheduleIdle()) return;
      // A non-empty draft pauses triggering; draftChanged() re-arms once it clears.
      if (!emptyDraft(this.card, this.preferredEditor)) return;
      this.beginFreeze();
    }, delay);
  }

  rearmIdle() {
    this.draftChanged();
  }

  // Called whenever the composer draft changes. Empty draft arms the idle
  // timer; any content clears it so the scene stays hidden while writing.
  draftChanged() {
    if (this.phase !== 'waiting' || this.disposed) return;
    if (this.dismissed || !this.enabled) { this.clearIdleTimer(); return; }
    if (this.canIdle()) {
      if (this.idleTimer === undefined) this.scheduleIdle();
    } else {
      this.clearIdleTimer();
    }
  }

  beginFreeze() {
    this.sceneTime = 0;
    this.thawProgress = 0;
    this.freezeProgress = this.reduceMotion ? 1 : 0;
    this.dimLevel = 0;
    this.isPaused = this.isHovered;
    if (this.renderer) {
      const first = this.renderer.begin(this.random);
      this.sceneName = first.name;
      this.mirrored = first.mirrored;
    }
    this.setPhase(this.reduceMotion ? 'frozen' : 'freezing');
  }

  setPhase(next) {
    this.phase = next;
    if (next === 'waiting') this.isPaused = false;
    this.updateUi();
    this.onPhaseChange(next);
    this.syncAnimation();
  }

  syncAnimation() {
    if (this.disposed || !this.active()) {
      this.cancelFrames();
      this.clearIdleTimer();
      return;
    }
    if (this.phase === 'waiting' || this.phase === 'dismissed') {
      this.cancelFrames();
      if (this.canIdle() && this.idleTimer === undefined) this.scheduleIdle();
      return;
    }
    this.clearIdleTimer();
    if (this.frameHandle === undefined) this.frameHandle = this.env.raf((now) => this.frame(now));
  }

  frame(now) {
    this.frameHandle = undefined;
    if (this.disposed || !this.active() || this.phase === 'waiting' || this.phase === 'dismissed') return;

    const delta = this.lastFrameAt === null ? 1000 / 60 : Math.max(0, now - this.lastFrameAt);
    this.lastFrameAt = now;
    // Hovering the composer fades the scene down, exactly like the original
    // runtime; leaving lets it fade back in without restarting anything.
    const targetDim = this.isPaused ? 1 : 0;
    this.dimLevel = targetDim > this.dimLevel
      ? Math.min(targetDim, this.dimLevel + delta / 180)
      : Math.max(targetDim, this.dimLevel - delta / 220);

    if (this.phase === 'freezing') {
      this.freezeProgress = clamp01(this.freezeProgress + delta / this.timing.freezeMs);
      if (this.freezeProgress >= 1) {
        this.freezeProgress = 1;
        this.setPhase('frozen');
      }
    }
    // The original runtime calls controller.step(dt/1000) throughout freezing
    // and frozen; the atlas advances on the same clock.
    if ((this.phase === 'freezing' || this.phase === 'frozen') && !this.isPaused && !this.reduceMotion) {
      this.sceneTime += delta / 1000;
      const duration = this.renderer ? this.renderer.duration(this.sceneName) : Infinity;
      if (duration > 0 && this.sceneTime >= duration) {
        this.sceneTime -= duration;
        const next = this.renderer ? this.renderer.advance(this.random) : null;
        if (next) {
          this.sceneName = next.name;
          this.mirrored = next.mirrored;
        }
      }
    } else if (this.phase === 'thawing') {
      this.thawProgress = clamp01(this.thawProgress + delta / this.timing.thawMs);
      if (this.thawProgress >= 1) {
        this.resetAfterThaw();
        return;
      }
    }

    this.render();
    this.updateUi();
    if (this.phase !== 'waiting' && this.phase !== 'dismissed') {
      this.frameHandle = this.env.raf((next) => this.frame(next));
    }
  }

  render() {
    if (!this.renderer) return;
    this.renderer.render({
      phase: this.phase,
      freezeProgress: this.freezeProgress,
      thawProgress: this.thawProgress,
      sceneTime: this.sceneTime,
      sceneName: this.sceneName,
      mirrored: this.mirrored,
      theme: this.theme,
      paused: this.isPaused,
      dimLevel: this.dimLevel,
    });
  }

  updateUi() {
    if (!this.root || !this.root.dataset) return;
    this.root.dataset.interludePhase = this.phase;
    this.root.dataset.interludeTheme = this.theme;
    this.root.dataset.interludeScene = this.sceneName;
    this.root.dataset.interludeEnabled = this.enabled ? 'true' : 'false';
    if (this.root.classList) this.root.classList.toggle('is-light', this.theme === 'light');
    if (this.lakeCanvas && this.lakeCanvas.classList) {
      this.lakeCanvas.classList.toggle('is-dimmed', this.isPaused);
    }
    if (this.actorCanvas && this.actorCanvas.classList) {
      this.actorCanvas.classList.toggle('is-dimmed', this.isPaused);
    }
    const showClose = this.enabled && !this.dismissed &&
      (this.phase === 'freezing' || this.phase === 'frozen');
    if (this.closeButton && this.closeButton.classList) this.closeButton.classList.toggle('is-visible', showClose);
    if (this.refract && this.refract.style) {
      const strength = Math.max(0, this.freezeProgress * (1 - this.thawProgress) - (this.isPaused ? 0.45 : 0));
      this.refract.style.opacity = String(Number(strength.toFixed(3)));
    }
  }

  beginThaw(coords) {
    this.thawProgress = 0;
    this.lastThawPoint = coords || null;
    this.setPhase('thawing');
  }

  resetAfterThaw() {
    this.cancelFrames();
    this.clearIdleTimer();
    this.freezeProgress = 0;
    this.thawProgress = 0;
    this.sceneTime = 0;
    this.dimLevel = 0;
    this.isPaused = false;
    if (this.renderer) this.renderer.reset();
    this.setPhase('waiting');
  }

  // Typing in the composer is the one user action that dismisses the scene.
  wake(source, coords) {
    if (this.phase === 'waiting') {
      this.draftChanged();
      return;
    }
    if (this.phase === 'dismissed' || !this.enabled) return;
    if (this.phase !== 'thawing') this.beginThaw(coords);
  }

  // Pointer presence dims and pauses a visible scene, mirroring the original
  // hover treatment. It never cancels the idle timer, resets the draft or
  // starts thawing the scene.
  hoverActivity() {
    this.isHovered = true;
    this.isPointerInside = true;
    if ((this.phase === 'freezing' || this.phase === 'frozen') && !this.isPaused) {
      this.isPaused = true;
      this.updateUi();
    }
  }

  hoverLeave() {
    this.isHovered = false;
    this.isPointerInside = false;
    if (this.isPaused) {
      this.isPaused = false;
      this.updateUi();
    }
  }

  pointerDownInCard(coords) {
    this.isPointerInside = true;
    if (coords) this.lastPointerPoint = coords;
  }

  setPreferredEditor(element) { this.preferredEditor = element; }

  setTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    if (this.theme === next) return;
    this.theme = next;
    this.render();
    this.updateUi();
  }

  setReducedMotion(value) { this.reduceMotion = !!value; }

  // Colour / animation / visibility preferences must never hide the scene.
  setForcedColors(value) {
    this.forcedColors = !!value;
  }

  setVisible(value) {
    this.visible = !!value;
  }

  setIntersecting(value) {
    this.intersecting = !!value;
  }

  setNoHover(value) {
    this.noHover = !!value;
    this.updateUi();
  }

  applyConfig(next = {}) {
    const wasEnabled = this.enabled;
    const previousIdle = this.timing.idleMs;
    if (typeof next.enabled === 'boolean') this.enabled = next.enabled;
    if (Number.isFinite(next.idleMs)) this.timing.idleMs = Math.max(1, next.idleMs);
    if (Number.isFinite(next.freezeMs)) this.timing.freezeMs = Math.max(1, next.freezeMs);

    if (!this.enabled) {
      this.cancelFrames();
      this.clearIdleTimer();
      if (this.phase !== 'waiting' && this.phase !== 'dismissed') {
        this.freezeProgress = 0;
        this.thawProgress = 0;
        this.sceneTime = 0;
        this.dimLevel = 0;
        this.isPaused = false;
        if (this.renderer) this.renderer.reset();
        this.phase = 'waiting';
        this.updateUi();
        this.onPhaseChange('waiting');
      } else {
        this.updateUi();
      }
      return;
    }

    if (!wasEnabled) {
      this.syncAnimation();
      this.updateUi();
      return;
    }
    if (this.timing.idleMs !== previousIdle && this.phase === 'waiting' && this.canIdle()) {
      this.clearIdleTimer();
      this.scheduleIdle();
    }
    this.updateUi();
  }

  undismiss() {
    this.dismissed = false;
    this.writeStorage(DISMISS_KEY, false);
    this.writeStorage(COMPAT_DISMISS_KEY, false);
    if (this.phase === 'dismissed') {
      this.phase = 'waiting';
      this.updateUi();
      this.onPhaseChange('waiting');
      this.syncAnimation();
    }
  }

  dismiss() {
    if (this.dismissed) return;
    this.dismissed = true;
    this.writeStorage(DISMISS_KEY, true);
    this.writeStorage(COMPAT_DISMISS_KEY, true);
    this.cancelFrames();
    this.clearIdleTimer();
    this.freezeProgress = 0;
    this.thawProgress = 0;
    this.sceneTime = 0;
    this.dimLevel = 0;
    this.isPaused = false;
    if (this.renderer) this.renderer.reset();
    this.phase = 'dismissed';
    this.updateUi();
    this.onPhaseChange('dismissed');
  }

  syncSize() {
    if (!this.card || !this.root) return;
    const rootStyle = this.root.style;
    if (rootStyle && this.card.clientHeight) rootStyle.height = `${this.card.clientHeight}px`;

    // If the slot wrapper is not itself the composer card, pin the overlay to
    // the resolved card's box so custom DOM wrappers still line up.
    const offsetParent = this.root.offsetParent;
    if (offsetParent && offsetParent !== this.card && rootStyle &&
        typeof offsetParent.getBoundingClientRect === 'function' &&
        typeof this.card.getBoundingClientRect === 'function') {
      const parentRect = offsetParent.getBoundingClientRect();
      const cardRect = this.card.getBoundingClientRect();
      if (cardRect.width > 0 && cardRect.height > 0 && parentRect) {
        rootStyle.left = `${Math.round(cardRect.left - parentRect.left)}px`;
        rootStyle.top = `${Math.round(cardRect.top - parentRect.top)}px`;
        rootStyle.width = `${Math.round(cardRect.width)}px`;
      }
    }

    let width = 0;
    let height = 0;
    if (typeof this.root.getBoundingClientRect === 'function') {
      const rect = this.root.getBoundingClientRect();
      width = Math.round(rect.width);
      height = Math.round(rect.height);
    }
    if (!width) width = this.card.clientWidth || 0;
    if (!height) height = this.card.clientHeight || 0;
    const computed = this.env.getComputedStyle ? this.env.getComputedStyle(this.card) : null;
    const radius = parseFloat(computed && computed.borderTopLeftRadius ? String(computed.borderTopLeftRadius).split(' ')[0] : '0') || 0;
    const dpr = Math.min(this.env.devicePixelRatio ? this.env.devicePixelRatio() : 1, 2);
    const changed = width !== this.width || height !== this.height || radius !== this.radius || dpr !== this.dpr;
    this.width = width;
    this.height = height;
    this.radius = radius;
    this.dpr = dpr;
    if (this.root.style) this.root.style.borderRadius = `${radius}px`;
    if (changed) {
      if (this.renderer && typeof this.renderer.resize === 'function') {
        this.renderer.resize(width, height, dpr, radius);
      }
      this.render();
      this.syncAnimation();
    }
  }

  start() {
    if (this.running || !this.card || !this.root) return;
    this.running = true;
    this.syncSize();
    if (this.dismissed) {
      this.phase = 'dismissed';
      this.updateUi();
      this.onPhaseChange('dismissed');
      return;
    }
    this.syncAnimation();
  }

  dispose() {
    this.disposed = true;
    this.running = false;
    this.cancelFrames();
    this.clearIdleTimer();
  }
}
