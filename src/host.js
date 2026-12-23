// DSH web-client host adapter. Owns DOM wiring, theme detection, event routing
// and cleanup; timing and drawing are delegated to controller.js and engine.js.
import React from 'react';
import { InterludeController, MODIFIER_KEYS, isEditableElement, isDismissTarget, getEditor, editorText } from './controller.js';
import { AtlasEngine } from './engine.js';
import { DEFAULT_SETTINGS, createSettingsStore } from './settings.js';

const STYLE = `
[data-interlude-root]{--interlude-radius:inherit;--color-v3-surface-container-high:#252525;--color-v3-button-container-high:#424242;--color-v3-text:#d4d4d4;--color-v3-outline:#333;--color-v3-outline-accent:#87a9ff;--color-v3-surface-container:#1f1f1f;--color-v3-outline-var:#262626;--color-v3-text-on-button:#fcfcfc;--v3-shadow-sm:0 1px 3px 0 rgba(10,13,18,.1),0 1px 2px -1px rgba(10,13,18,.1)}
[data-interlude-root].is-light{--color-v3-surface-container-high:#f7f7f7;--color-v3-button-container-high:#eaeaea;--color-v3-text:#1c1c1c;--color-v3-outline:rgba(28,28,28,.17);--color-v3-outline-accent:#0b6dd3;--color-v3-surface-container:#fff;--color-v3-outline-var:rgba(28,28,28,.06);--color-v3-text-on-button:#1c1c1c}
[data-interlude-root] .interlude-refract{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit;opacity:0;backdrop-filter:blur(2px) saturate(1.1);-webkit-backdrop-filter:blur(2px) saturate(1.1)}
[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-actor-canvas{position:absolute;left:0;top:-56px;width:100%;height:calc(100% + 56px);display:block;pointer-events:none;opacity:0;transition:opacity .22s cubic-bezier(.23,1,.32,1)}
[data-interlude-root][data-interlude-phase='freezing'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='frozen'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='thawing'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='freezing'] .interlude-actor-canvas,
[data-interlude-root][data-interlude-phase='frozen'] .interlude-actor-canvas,
[data-interlude-root][data-interlude-phase='thawing'] .interlude-actor-canvas{opacity:1}
[data-interlude-root][data-interlude-phase='dismissed'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='dismissed'] .interlude-actor-canvas{display:none}
[data-interlude-root][data-interlude-enabled='false'] .interlude-canvas,
[data-interlude-root][data-interlude-enabled='false'] .interlude-actor-canvas{opacity:0}
[data-interlude-root] .interlude-canvas.is-dimmed{opacity:.22}
[data-interlude-root] .interlude-actor-canvas.is-dimmed{opacity:0}
@media (prefers-reduced-motion:no-preference){[data-interlude-root] .interlude-canvas{transition:opacity .22s cubic-bezier(.23,1,.32,1)}}
[data-interlude-root] .interlude-close{--ms-button-height-override:24px;--ms-button-icon-size-override:14px;position:absolute;inset-block-start:12px;inset-inline-end:12px;inline-size:24px;block-size:24px;height:24px;width:24px;margin:0;padding:0;box-sizing:border-box;border:1px solid var(--color-v3-outline);border-radius:50%;background-color:color-mix(in srgb,var(--color-v3-surface-container-high) 88%,transparent);color:var(--color-v3-text);font-family:Inter,sans-serif;font-size:14px;font-weight:500;line-height:21px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;white-space:nowrap;opacity:0;pointer-events:none;z-index:2;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);appearance:none;transition:background-color .15s cubic-bezier(.23,1,.32,1),border-color .15s cubic-bezier(.23,1,.32,1),color .15s cubic-bezier(.23,1,.32,1),opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:hover,[data-interlude-root] .interlude-close:focus-visible{background-color:var(--color-v3-button-container-high);border-color:var(--color-v3-outline);color:var(--color-v3-text);opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:focus-visible{outline:2px solid var(--color-v3-outline-accent);outline-offset:2px}
[data-interlude-root] .interlude-close::after{content:'';position:absolute;inset:-11px}
[data-interlude-root] .interlude-close svg{width:14px;height:14px;display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round}
[data-interlude-root] .interlude-tooltip{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);padding:8px 12px;border:1px solid var(--color-v3-outline-var);border-radius:12px;background:var(--color-v3-surface-container);color:var(--color-v3-text-on-button);font-family:Inter,sans-serif;font-size:12px;font-weight:400;line-height:16px;white-space:nowrap;box-shadow:var(--v3-shadow-sm);opacity:0;pointer-events:none;transition:opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close:hover .interlude-tooltip,[data-interlude-root] .interlude-close:focus-visible .interlude-tooltip{opacity:1;transition-delay:.3s}
@media (prefers-reduced-motion:reduce){[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close,[data-interlude-root] .interlude-tooltip{transition:none}}
@media (prefers-reduced-motion:reduce){[data-interlude-root] .interlude-actor-canvas{transition:none}}
@media (hover:none){[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}}
`;

const SETTINGS_STYLE = `
[data-interlude-settings]{display:flex;flex-direction:column;gap:16px;padding:4px 0 28px;color:var(--dsw-alias-label-primary,#1c1c1c);font-family:inherit}
[data-interlude-settings] .il-head{display:flex;flex-direction:column;gap:6px}
[data-interlude-settings] .il-title{margin:0;font-size:18px;font-weight:600;line-height:26px;letter-spacing:-.01em}
[data-interlude-settings] .il-sub{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#666)}
[data-interlude-settings] .il-card{border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.2));border-radius:12px;background:var(--dsw-alias-bg-layer-2,transparent);padding:4px 16px}
[data-interlude-settings] .il-row{display:flex;align-items:center;gap:16px;padding:14px 0;border-bottom:0.5px solid var(--dsw-alias-border-l2,rgba(128,128,128,.18))}
[data-interlude-settings] .il-row:last-child{border-bottom:none}
[data-interlude-settings] .il-row-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
[data-interlude-settings] .il-row-title{font-size:14px;font-weight:500;line-height:22px}
[data-interlude-settings] .il-row-desc{font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#666)}
[data-interlude-settings] .il-value{font-variant-numeric:tabular-nums;font-size:13px;color:var(--dsw-alias-label-secondary,#666);min-width:56px;text-align:right}
[data-interlude-settings] .il-slider{width:200px;max-width:42%;accent-color:var(--dsw-alias-brand-primary,#4f8cff);cursor:pointer}
[data-interlude-settings] .il-slider:disabled{opacity:.45;cursor:default}
[data-interlude-settings] .il-switch{position:relative;flex:none;width:42px;height:24px;border-radius:999px;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.35));background:var(--dsw-alias-bg-mask-2,rgba(128,128,128,.22));cursor:pointer;padding:0;transition:background .15s,border-color .15s}
[data-interlude-settings] .il-switch::after{content:'';position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-primary,#fff);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .15s cubic-bezier(.23,1,.32,1),background .15s ease}
[data-interlude-settings] .il-switch[aria-checked='true']{background:var(--dsw-alias-brand-primary,#4f8cff);border-color:var(--dsw-alias-brand-primary,#4f8cff)}
[data-interlude-settings] .il-switch[aria-checked='true']::after{transform:translateX(18px);background:var(--dsw-alias-label-primary-foreground,#0f1115)}
[data-interlude-settings] .il-switch:focus-visible,[data-interlude-settings] .il-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#4f8cff);outline-offset:2px}
[data-interlude-settings] .il-preview-card{padding:14px 16px 16px;display:flex;flex-direction:column;gap:12px}
[data-interlude-settings] .il-preview-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
[data-interlude-settings] .il-preview-label{font-size:14px;font-weight:500}
[data-interlude-settings] .il-preview-state{font-size:12px;color:var(--dsw-alias-label-secondary,#666);font-variant-numeric:tabular-nums}
[data-interlude-settings] .il-preview-stage{position:relative;height:132px;margin-top:56px;border-radius:16px;overflow:visible;background:var(--dsw-alias-bg-layer-1,rgba(128,128,128,.06))}
[data-interlude-settings] .il-preview-canvas{position:absolute;left:0;top:-56px;width:100%;height:calc(100% + 56px);display:block;pointer-events:none;opacity:0;transition:opacity .2s ease;border-radius:16px}
[data-interlude-settings][data-il-preview-phase='freezing'] .il-preview-canvas,[data-interlude-settings][data-il-preview-phase='frozen'] .il-preview-canvas{opacity:1}
[data-interlude-settings] .il-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
[data-interlude-settings] .il-btn{height:32px;padding:0 14px;border-radius:9px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.25));background:var(--dsw-alias-bg-module-platform,transparent);color:var(--dsw-alias-label-primary,#1c1c1c);font:inherit;font-size:13px;line-height:30px;cursor:pointer;white-space:nowrap}
[data-interlude-settings] .il-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(128,128,128,.12))}
[data-interlude-settings] .il-btn-primary{background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-brand-primary,#4f8cff));border-color:transparent;color:var(--dsw-alias-label-primary-foreground,#fff)}
[data-interlude-settings] .il-btn-primary:hover{background:var(--dsw-alias-button-primary-hover,var(--dsw-alias-brand-primary,#4f8cff))}
[data-interlude-settings] .il-note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary,#888)}
`;

const CARD_SELECTORS = ['[data-composer-card]', '[data-composer]', '[data-testid="composer-card"]', '[data-testid="composer"]'];
const HOST_EDITABLE_SELECTOR = 'textarea,[contenteditable]:not([contenteditable=false]),[role=textbox],input';

let sharedSettingsStore = null;
function getSettingsStore() {
  if (!sharedSettingsStore) {
    let storage = null;
    try { storage = typeof localStorage !== 'undefined' ? localStorage : null; } catch (_) { storage = null; }
    sharedSettingsStore = createSettingsStore(storage);
  }
  return sharedSettingsStore;
}
const liveControllers = new Set();

function mediaMatches(query) {
  try { return typeof matchMedia === 'function' && matchMedia(query).matches; } catch (_) { return false; }
}

function visibleBox(element) {
  if (!element || typeof element.getBoundingClientRect !== 'function') return null;
  try {
    const rect = element.getBoundingClientRect();
    if (!rect || rect.width < 120 || rect.height < 32) return null;
    return rect;
  } catch (_) { return null; }
}

function containsEditable(element) {
  if (!element || typeof element.querySelector !== 'function') return false;
  try { return !!element.querySelector(HOST_EDITABLE_SELECTOR); } catch (_) { return false; }
}

// Resolve the composer surface without trusting hashed class names. First use
// documented/legacy card markers, then fall back to the nearest reasonably
// sized ancestor that actually contains an editable input.
function resolveComposerCard(root) {
  if (!root) return null;
  if (typeof root.closest === 'function') {
    for (const selector of CARD_SELECTORS) {
      try { const marked = root.closest(selector); if (marked) return marked; } catch (_) {}
    }
  }
  let element = root.parentElement;
  let sizedFallback = null;
  while (element && element !== document.body && element !== document.documentElement) {
    const rect = visibleBox(element);
    if (containsEditable(element) && rect && rect.height >= 32 && rect.height <= 620) return element;
    if (!sizedFallback && rect) sizedFallback = element;
    element = element.parentElement;
  }
  return sizedFallback || root.parentElement || root;
}

function isComposerTypingTarget(controller, target) {
  if (!isEditableElement(target)) return false;
  const card = controller.card;
  if (card && typeof card.contains === 'function' && card.contains(target)) return true;
  if (controller.preferredEditor === target) return true;
  if (!card || card === document.body || card === document.documentElement) {
    return !(target.closest && target.closest('[role="dialog"]'));
  }
  return false;
}

function detectTheme() {
  try {
    const html = document.documentElement;
    const body = document.body;
    if (html.hasAttribute('data-dsh-claude-dark') || (body && body.hasAttribute('data-ds-dark-theme'))) return 'dark';
    if (html.hasAttribute('data-dsh-claude-light') || (body && body.hasAttribute('data-ds-light-theme'))) return 'light';
    const declared = html.getAttribute('data-ds-theme') || (body && body.getAttribute('data-ds-theme')) || '';
    if (/light/i.test(declared)) return 'light';
    if (/dark/i.test(declared)) return 'dark';
    return mediaMatches('(prefers-color-scheme: dark)') ? 'dark' : 'light';
  } catch (_) {
    return 'dark';
  }
}

function closeIcon() {
  return React.createElement('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' },
    React.createElement('path', { d: 'M3.5 3.5l7 7M10.5 3.5l-7 7' })
  );
}

function formatSeconds(ms) {
  return String(Math.round(ms / 100) / 10) + ' 秒';
}

export function Interlude() {
  const rootRef = React.useRef(null);
  const canvasRef = React.useRef(null);
  const actorCanvasRef = React.useRef(null);
  const refractRef = React.useRef(null);
  const buttonRef = React.useRef(null);

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const store = getSettingsStore();
    const initial = store.get();
    const card = resolveComposerCard(root);

    const engine = new AtlasEngine(ASSETS, { onAssetLoad: () => controller.render() });
    engine.canvas = canvasRef.current;
    engine.actorCanvas = actorCanvasRef.current;
    const controller = new InterludeController(root, {
      card,
      renderer: engine,
      enabled: initial.enabled,
      timing: { idleMs: initial.idleMs, freezeMs: initial.freezeMs },
      theme: detectTheme(),
      reduceMotion: mediaMatches('(prefers-reduced-motion: reduce)'),
      forcedColors: mediaMatches('(forced-colors: active)'),
      noHover: mediaMatches('(hover: none)'),
    });
    controller.lakeCanvas = canvasRef.current;
    controller.actorCanvas = actorCanvasRef.current;
    controller.closeButton = buttonRef.current;
    controller.refract = refractRef.current;
    liveControllers.add(controller);
    const unsubscribe = store.subscribe((next) => controller.applyConfig(next));

    const abort = new AbortController();
    const signal = abort.signal;
    const on = (target, type, fn, options) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, Object.assign({ signal }, options || {}));
    };
    const isTyping = (target) => isComposerTypingTarget(controller, target);

    // Only typing in the composer hides the scene. Keys pressed anywhere else,
    // modifier chords and pointer activity are ignored.
    on(document, 'keydown', (event) => {
      if (MODIFIER_KEYS.has(event.key)) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target) || isTyping(document.activeElement)) controller.wake('keyboard');
    }, { capture: true, passive: true });

    const onDraftEvent = (event) => {
      const target = event.target;
      if (!isTyping(target)) return;
      controller.setPreferredEditor(target);
      if (event.type === 'input') {
        if (editorText(target).trim() !== '') controller.wake('typing');
        else controller.draftChanged();
      } else {
        controller.wake('typing');
      }
    };
    for (const type of ['input', 'beforeinput', 'paste', 'drop', 'compositionstart', 'compositionupdate']) {
      on(document, type, onDraftEvent, { capture: true, passive: true });
    }

    // Focusing or leaving the input never hides anything; it only remembers
    // which editor belongs to the composer so draft checks stay accurate.
    on(document, 'focusin', (event) => {
      if (isTyping(event.target) && !isDismissTarget(event.target, controller.closeButton)) {
        controller.setPreferredEditor(event.target);
      }
    }, { capture: true, passive: true });

    // Hovering the composer dims and pauses the scene like the original
    // runtime; moving the pointer away restores it. Neither touches the idle
    // timer or the dismiss state.
    const onHoverMove = (event) => {
      if (event.pointerType === 'touch') return;
      if (controller.card && controller.card.contains(event.target)) controller.hoverActivity();
      else if (controller.isHovered) controller.hoverLeave();
    };
    on(document, 'pointermove', onHoverMove, { capture: true, passive: true });
    on(document, 'pointerover', onHoverMove, { capture: true, passive: true });
    on(document.documentElement, 'pointerleave', () => controller.hoverLeave(), { passive: true });

    on(controller.closeButton, 'click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      controller.dismiss();
      if (isDismissTarget(document.activeElement, controller.closeButton)) {
        const editor = getEditor(card, controller.preferredEditor);
        if (editor) { try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); } }
      }
    });

    try {
      const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
      on(mqReduce, 'change', (event) => controller.setReducedMotion(event.matches));
    } catch (_) {}

    let resizeObserver;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        const next = resolveComposerCard(root);
        if (next && next !== controller.card) {
          controller.card = next;
          try { resizeObserver.observe(next); } catch (_) {}
          observeDraft(next);
        }
        controller.syncSize();
      });
      resizeObserver.observe(card);
      resizeObserver.observe(root);
    }

    // DSH's editor (Lexical) clears the draft programmatically on send, which
    // mutates the DOM without firing a native input event. Watch the composer
    // subtree so a cleared draft re-arms the idle timer while a task is running.
    let draftObserver = null;
    const observeDraft = (node) => {
      if (!draftObserver || !node) return;
      try { draftObserver.disconnect(); draftObserver.observe(node, { childList: true, characterData: true, subtree: true }); } catch (_) {}
    };
    if (typeof MutationObserver === 'function' && card) {
      draftObserver = new MutationObserver(() => {
        if (controller.phase !== 'waiting') return;
        const editor = getEditor(controller.card, controller.preferredEditor);
        if (editor && editor !== controller.preferredEditor) controller.setPreferredEditor(editor);
        controller.draftChanged();
      });
      observeDraft(card);
    }

    let mutationObserver;
    if (typeof MutationObserver === 'function' && document.documentElement) {
      mutationObserver = new MutationObserver(() => controller.setTheme(detectTheme()));
      mutationObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-dsh-claude-dark', 'data-dsh-claude-light', 'data-ds-theme', 'class', 'style'],
      });
      if (document.body) {
        mutationObserver.observe(document.body, {
          attributes: true,
          attributeFilter: ['data-ds-dark-theme', 'data-ds-light-theme', 'data-ds-theme', 'class', 'style'],
        });
      }
    }

    const style = document.createElement('style');
    style.textContent = STYLE;
    root.appendChild(style);

    controller.start();
    return () => {
      unsubscribe();
      liveControllers.delete(controller);
      abort.abort();
      controller.dispose();
      engine.dispose();
      if (resizeObserver) resizeObserver.disconnect();
      if (draftObserver) draftObserver.disconnect();
      if (mutationObserver) mutationObserver.disconnect();
      style.remove();
    };
  }, []);

  return React.createElement('div', {
    ref: rootRef,
    className: 'interlude-root',
    'data-interlude-root': '',
    'data-testid': 'interlude-overlay',
    style: { position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none', zIndex: 2, display: 'block', borderRadius: 'inherit', overflow: 'visible' },
  },
    React.createElement('div', { ref: refractRef, className: 'interlude-refract', 'aria-hidden': 'true' }),
    React.createElement('canvas', { ref: canvasRef, className: 'interlude-canvas', 'aria-hidden': 'true', width: 1220, height: 232 }),
    React.createElement('canvas', { ref: actorCanvasRef, className: 'interlude-actor-canvas', 'aria-hidden': 'true', width: 1220, height: 232 }),
    React.createElement('button', {
      ref: buttonRef,
      type: 'button',
      className: 'interlude-close',
      onClick: undefined,
      'aria-label': 'Hide frozen lake',
    }, closeIcon(), React.createElement('span', { className: 'interlude-tooltip', role: 'tooltip' }, 'Hide frozen lake'))
  );
}

export function InterludeIcon(props) {
  const size = props && props.size ? props.size : 18;
  return React.createElement('svg', {
    width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.6, strokeLinecap: 'round', 'aria-hidden': 'true',
  },
    React.createElement('path', { d: 'M12 2.5v19M3.7 7.25l16.6 9.5M20.3 7.25L3.7 16.75' }),
    React.createElement('path', { d: 'M9.4 4.1L12 6.6l2.6-2.5M9.4 19.9L12 17.4l2.6 2.5M4.9 10.4l2.7-1.4-.4-3.1M19.1 13.6l-2.7 1.4.4 3.1M19.1 10.4l-2.7-1.4.4-3.1M4.9 13.6l2.7 1.4-.4 3.1' })
  );
}

function SettingsSwitch(props) {
  return React.createElement('button', {
    type: 'button',
    role: 'switch',
    className: 'il-switch',
    'aria-checked': props.checked ? 'true' : 'false',
    'aria-label': props.label,
    onClick: () => props.onChange(!props.checked),
  });
}

function SettingsSlider(props) {
  return React.createElement('input', {
    type: 'range',
    className: 'il-slider',
    min: props.min,
    max: props.max,
    step: props.step,
    value: props.value,
    'aria-label': props.label,
    onChange: (event) => props.onChange(Number(event.target.value)),
  });
}

export function InterludeSettings() {
  const store = getSettingsStore();
  const [settings, setSettings] = React.useState(() => store.get());
  const [previewRun, setPreviewRun] = React.useState(0);
  const [previewPhase, setPreviewPhase] = React.useState('waiting');
  const stageRef = React.useRef(null);
  const lakeRef = React.useRef(null);
  const actorRef = React.useRef(null);

  React.useEffect(() => store.subscribe(setSettings), [store]);

  React.useEffect(() => {
    const stage = stageRef.current;
    const lake = lakeRef.current;
    const actor = actorRef.current;
    if (!stage || !lake || !actor) return undefined;
    const engine = new AtlasEngine(ASSETS, { onAssetLoad: () => {} });
    engine.canvas = lake;
    engine.actorCanvas = actor;

    let theme = detectTheme();
    let themeObserver = null;
    if (typeof MutationObserver === 'function' && document.documentElement) {
      themeObserver = new MutationObserver(() => { theme = detectTheme(); });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-dsh-claude-dark', 'data-dsh-claude-light', 'data-ds-theme', 'class', 'style'],
      });
    }

    let disposed = false;
    let raf = 0;
    let startedAt = 0;
    let frozenAt = 0;
    const initial = engine.begin(Math.random);
    let sceneName = initial.name;
    let mirrored = initial.mirrored;

    const measure = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(200, Math.round(rect.width || 600));
      engine.resize(width, 132, Math.min((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1), 2), 16);
    };
    let resizeObserver = null;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(measure);
      resizeObserver.observe(stage);
    }
    measure();
    startedAt = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();

    const tick = (now) => {
      if (disposed) return;
      const current = store.get();
      const elapsed = Math.max(0, now - startedAt);
      const lead = 350;
      let phase = 'freezing';
      let freezeProgress = 0;
      if (elapsed < lead) {
        phase = 'waiting';
      } else {
        freezeProgress = Math.min(1, (elapsed - lead) / current.freezeMs);
        phase = freezeProgress >= 1 ? 'frozen' : 'freezing';
      }
      if (phase === 'frozen') {
        if (!frozenAt) frozenAt = now;
        if (now - frozenAt > 2400) {
          const next = engine.advance(Math.random);
          sceneName = next.name;
          mirrored = next.mirrored;
          startedAt = now;
          frozenAt = 0;
          phase = 'waiting';
          freezeProgress = 0;
        }
      }
      setPreviewPhase((previous) => (previous === phase ? previous : phase));
      engine.render({
        phase,
        freezeProgress,
        thawProgress: 0,
        sceneTime: elapsed / 1000,
        sceneName,
        mirrored,
        theme,
        paused: false,
        dimLevel: 0,
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (resizeObserver) resizeObserver.disconnect();
      if (themeObserver) themeObserver.disconnect();
      engine.dispose();
    };
  }, [previewRun]);

  const previewLabel = previewPhase === 'frozen'
    ? '已结冰 · 循环预览中'
    : previewPhase === 'freezing'
      ? '结冰中 · ' + formatSeconds(settings.freezeMs)
      : '准备中…';

  const handleReset = () => {
    store.reset();
    for (const controller of liveControllers) controller.undismiss();
  };

  return React.createElement('section', { 'data-interlude-settings': '', 'data-il-preview-phase': previewPhase },
    React.createElement('header', { className: 'il-head' },
      React.createElement('h2', { className: 'il-title' }, '间奏 / Interlude'),
      React.createElement('p', { className: 'il-sub' }, '聊天输入栏空闲时出现的手绘冬季冰湖场景。仅在输入栏打字时隐藏；空白、失焦或切换页面照常触发，鼠标移入会轻微变暗并暂停画面。')
    ),
    React.createElement('div', { className: 'il-card' },
      React.createElement('div', { className: 'il-row' },
        React.createElement('div', { className: 'il-row-text' },
          React.createElement('span', { className: 'il-row-title' }, '启用间奏'),
          React.createElement('span', { className: 'il-row-desc' }, '关闭后输入栏不再出现冰湖场景，设置会立即生效并持久保存。')
        ),
        React.createElement(SettingsSwitch, {
          checked: settings.enabled,
          label: '启用间奏',
          onChange: (value) => store.update({ enabled: value }),
        })
      ),
      React.createElement('div', { className: 'il-row' },
        React.createElement('div', { className: 'il-row-text' },
          React.createElement('span', { className: 'il-row-title' }, '空闲触发时长'),
          React.createElement('span', { className: 'il-row-desc' }, '输入栏为空并停止操作多久后开始结冰。')
        ),
        React.createElement(SettingsSlider, {
          label: '空闲触发时长',
          min: 1000, max: 60000, step: 500,
          value: settings.idleMs,
          onChange: (value) => store.update({ idleMs: value }),
        }),
        React.createElement('span', { className: 'il-value' }, formatSeconds(settings.idleMs))
      ),
      React.createElement('div', { className: 'il-row' },
        React.createElement('div', { className: 'il-row-text' },
          React.createElement('span', { className: 'il-row-title' }, '结冰时长'),
          React.createElement('span', { className: 'il-row-desc' }, '湖面从开始结霜到完全结成冰的动画时长。')
        ),
        React.createElement(SettingsSlider, {
          label: '结冰时长',
          min: 1000, max: 15000, step: 500,
          value: settings.freezeMs,
          onChange: (value) => store.update({ freezeMs: value }),
        }),
        React.createElement('span', { className: 'il-value' }, formatSeconds(settings.freezeMs))
      )
    ),
    React.createElement('div', { className: 'il-card il-preview-card' },
      React.createElement('div', { className: 'il-preview-head' },
        React.createElement('span', { className: 'il-preview-label' }, '即时预览'),
        React.createElement('span', { className: 'il-preview-state' }, previewLabel)
      ),
      React.createElement('div', { className: 'il-preview-stage', ref: stageRef },
        React.createElement('canvas', { className: 'il-preview-canvas', ref: lakeRef, 'aria-hidden': 'true' }),
        React.createElement('canvas', { className: 'il-preview-canvas', ref: actorRef, 'aria-hidden': 'true' })
      ),
      React.createElement('div', { className: 'il-actions' },
        React.createElement('button', {
          type: 'button', className: 'il-btn il-btn-primary',
          onClick: () => setPreviewRun((value) => value + 1),
        }, '重新预览'),
        React.createElement('button', {
          type: 'button', className: 'il-btn',
          onClick: handleReset,
        }, '重置为默认')
      ),
      React.createElement('p', { className: 'il-note' }, '预览会随上方时长实时生效；重置会恢复默认时长并重新显示已隐藏的间奏。')
    )
  );
}
