// Interaction state machine for the Interlude composer scene.
// Independent re-implementation of the verified idle -> freeze -> frozen -> thaw
// behaviour. Rendering is delegated to the procedural ice and scene layers;
// timing, draft detection, hover pausing and dismissal persistence live here.
import { IceLayer } from './ice.js';
import { renderScene, SCENES } from './scenes.js';
import { paletteFor } from './palette.js';

export const TIMING = Object.freeze({ idleMs: 6000, freezeMs: 5500, thawMs: 800 });
export const MODIFIER_KEYS = new Set(['Alt', 'CapsLock', 'Control', 'Meta', 'Shift', 'Tab']);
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

export function isEditableElement(el) {
  if (!el || typeof el !== 'object') return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName ? String(el.tagName).toLowerCase() : '';
  if (tag === 'textarea' || tag === 'input') return true;
  return !!(el.getAttribute && el.getAttribute('role') === 'textbox');
}

export function editorText(el) {
  if (!el) return '';
  const raw = typeof el.value === 'string' ? el.value : (el.textContent || '');
  return raw.split('\u200b').join('');
}

export function getEditor(card, preferred) {
  if (!card) return null;
  if (preferred && typeof card.contains === 'function' && card.contains(preferred)) return preferred;
  if (typeof card.getElementsByTagName === 'function') {
    const list = card.getElementsByTagName('textarea');
    if (list && list[0]) return list[0];
  }
  if (typeof card.querySelector === 'function') return card.querySelector(EDITABLE_SELECTOR);
  return null;
}

export function emptyDraft(card, preferred) {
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

export function isDismissTarget(el, button) {
  return !!(el && button && typeof button.contains === 'function' && button.contains(el));
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export class InterludeController {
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
