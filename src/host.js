// DSH web-client host adapter for Interlude.
// Owns DOM wiring for the conversation.input.overlay slot: composer card lookup,
// theme detection, pointer/keyboard routing, media queries, observers and cleanup.
// All timing and state decisions live in InterludeController.
import React from 'react';
import { InterludeController, MODIFIER_KEYS, isEditableElement, isDismissTarget, getEditor } from './controller.js';

const STYLE = `
[data-interlude-root]{--interlude-radius:inherit;--color-v3-surface-container-high:#252525;--color-v3-button-container-high:#424242;--color-v3-text:#d4d4d4;--color-v3-outline:#333;--color-v3-outline-accent:#87a9ff;--color-v3-surface-container:#1f1f1f;--color-v3-outline-var:#262626;--color-v3-text-on-button:#fcfcfc;--v3-shadow-sm:0 1px 3px 0 rgba(10,13,18,.1),0 1px 2px -1px rgba(10,13,18,.1)}
[data-interlude-root].is-light{--color-v3-surface-container-high:#f7f7f7;--color-v3-button-container-high:#eaeaea;--color-v3-text:#1c1c1c;--color-v3-outline:rgba(28,28,28,.17);--color-v3-outline-accent:#0b6dd3;--color-v3-surface-container:#fff;--color-v3-outline-var:rgba(28,28,28,.06);--color-v3-text-on-button:#1c1c1c}
[data-interlude-root] .interlude-refract{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit;opacity:0}
[data-interlude-root] .interlude-stage{position:absolute;inset:0;overflow:hidden;pointer-events:none;border-radius:inherit}
[data-interlude-root] .interlude-canvas{position:absolute;left:0;top:-56px;width:100%;height:calc(100% + 56px);display:block;pointer-events:none;opacity:0;transition:opacity .22s cubic-bezier(.23,1,.32,1)}
[data-interlude-root][data-interlude-phase='freezing'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='frozen'] .interlude-canvas,
[data-interlude-root][data-interlude-phase='thawing'] .interlude-canvas{opacity:1}
[data-interlude-root][data-interlude-phase='dismissed'] .interlude-canvas{display:none}
[data-interlude-root] .interlude-lake.is-dimmed{opacity:.22}
[data-interlude-root] .interlude-actors.is-dimmed{opacity:0}
@media (prefers-reduced-motion:no-preference){[data-interlude-root] .interlude-canvas{transition:opacity .22s cubic-bezier(.23,1,.32,1)}[data-interlude-root] .interlude-lake.is-dimmed,[data-interlude-root] .interlude-actors.is-dimmed{transition:opacity .18s cubic-bezier(.23,1,.32,1)}}
[data-interlude-root] .interlude-close{--ms-button-height-override:24px;--ms-button-icon-size-override:14px;position:absolute;inset-block-start:12px;inset-inline-end:12px;inline-size:24px;block-size:24px;height:24px;width:24px;margin:0;padding:0;box-sizing:border-box;border:1px solid var(--color-v3-outline);border-radius:50%;background-color:color-mix(in srgb,var(--color-v3-surface-container-high) 88%,transparent);color:var(--color-v3-text);font-family:Inter,sans-serif;font-size:14px;font-weight:500;line-height:21px;display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;white-space:nowrap;opacity:0;pointer-events:none;z-index:2;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);appearance:none;transition:background-color .15s cubic-bezier(.23,1,.32,1),border-color .15s cubic-bezier(.23,1,.32,1),color .15s cubic-bezier(.23,1,.32,1),opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:hover,[data-interlude-root] .interlude-close:focus-visible{background-color:var(--color-v3-button-container-high);border-color:var(--color-v3-outline);color:var(--color-v3-text);opacity:1;pointer-events:auto}
[data-interlude-root] .interlude-close:focus-visible{outline:2px solid var(--color-v3-outline-accent);outline-offset:2px}
[data-interlude-root] .interlude-close::after{content:'';position:absolute;inset:-11px}
[data-interlude-root] .interlude-close svg{width:14px;height:14px;display:block;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round}
[data-interlude-root] .interlude-tooltip{position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);padding:8px 12px;border:1px solid var(--color-v3-outline-var);border-radius:12px;background:var(--color-v3-surface-container);color:var(--color-v3-text-on-button);font-family:Inter,sans-serif;font-size:12px;font-weight:400;line-height:16px;white-space:nowrap;box-shadow:var(--v3-shadow-sm);opacity:0;pointer-events:none;transition:opacity .15s cubic-bezier(.23,1,.32,1)}
[data-interlude-root] .interlude-close:hover .interlude-tooltip,[data-interlude-root] .interlude-close:focus-visible .interlude-tooltip{opacity:1;transition-delay:.3s}
@media (prefers-reduced-motion:reduce){[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close,[data-interlude-root] .interlude-tooltip{transition:none}}
@media (hover:none){[data-interlude-root] .interlude-close.is-visible{opacity:1;pointer-events:auto}}
@media (forced-colors:active){[data-interlude-root] .interlude-refract,[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close{display:none}}
`

function detectTheme() {
  const h = document.documentElement;
  const b = document.body;
  if (h.hasAttribute('data-dsh-claude-dark') || (b && b.hasAttribute('data-ds-dark-theme'))) return 'dark';
  if (h.hasAttribute('data-dsh-claude-light') || (b && b.hasAttribute('data-ds-light-theme'))) return 'light';
  const ds = (h.getAttribute('data-ds-theme') || (b && b.getAttribute('data-ds-theme')) || '');
  if (/light/i.test(ds)) return 'light';
  if (/dark/i.test(ds)) return 'dark';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function closeIcon() {
  return React.createElement('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' },
    React.createElement('path', { d: 'M3.5 3.5l7 7M10.5 3.5l-7 7' })
  );
}

export function Interlude() {
  const ref = React.useRef(null);
  const lakeRef = React.useRef(null);
  const actorRef = React.useRef(null);
  const refractRef = React.useRef(null);
  const buttonRef = React.useRef(null);
  const controllerRef = React.useRef(null);

  React.useEffect(() => {
    const root = ref.current;
    const card = root && root.closest('[data-composer-card]');
    if (!root || !card) return undefined;
    const controller = new InterludeController(root, {
      card,
      theme: detectTheme(),
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      forcedColors: matchMedia('(forced-colors: active)').matches,
      noHover: matchMedia('(hover: none)').matches,
    });
    controller.lakeCanvas = lakeRef.current;
    controller.actorCanvas = actorRef.current;
    controller.refract = refractRef.current;
    controller.button = buttonRef.current;
    controllerRef.current = controller;

    const abort = new AbortController();
    const sig = abort.signal;
    const on = (target, type, fn, opts) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, Object.assign({ signal: sig }, opts || {}));
    };

    on(document, 'keydown', (e) => {
      const onButton = isDismissTarget(e.target, controller.button) || isDismissTarget(document.activeElement, controller.button);
      if (onButton && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) return;
      if (MODIFIER_KEYS.has(e.key)) controller.rearm(); else controller.wake('keyboard');
    }, { capture: true, passive: true });

    on(document, 'pointerdown', (e) => {
      if (isDismissTarget(e.target, controller.button)) return;
      if (card.contains(e.target)) {
        const rect = root.getBoundingClientRect();
        controller.pointerDownInCard({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      } else {
        controller.rearm();
      }
    }, { capture: true, passive: true });

    let tc = 0;
    on(document, 'pointermove', () => {
      const now = Date.now();
      if (now - tc >= 250) { tc = now; controller.rearm(); }
    }, { capture: true, passive: true });
    on(document, 'wheel', () => controller.rearm(), { capture: true, passive: true });
    on(document, 'touchstart', () => controller.rearm(), { capture: true, passive: true });

    for (const key of ['input', 'paste', 'drop', 'dragenter', 'compositionstart']) {
      on(card, key, (e) => {
        if (isEditableElement(e.target)) { controller.setPreferredEditor(e.target); controller.wake('keyboard'); }
      }, { capture: true, passive: true });
    }
    on(card, 'focusin', (e) => {
      if (isEditableElement(e.target) && !isDismissTarget(e.target, controller.button)) controller.setPreferredEditor(e.target);
    }, { capture: true, passive: true });

    const hover = (e) => { if (e.pointerType === 'touch') return; controller.hoverActivity(); };
    on(card, 'pointerenter', hover, { passive: true });
    on(card, 'pointermove', hover, { capture: true, passive: true });
    on(card, 'pointerleave', () => controller.hoverLeave(), { passive: true });

    on(controller.button, 'click', (e) => {
      e.preventDefault(); e.stopPropagation();
      controller.dismiss();
      if (isDismissTarget(document.activeElement, controller.button)) {
        const ed = getEditor(card, controller.preferredEditor);
        if (ed) { try { ed.focus({ preventScroll: true }); } catch (_) { ed.focus(); } }
      }
    });

    on(document, 'visibilitychange', () => controller.setVisible(document.visibilityState !== 'hidden'));

    const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mqForced = matchMedia('(forced-colors: active)');
    const mqHoverNone = matchMedia('(hover: none)');
    on(mqReduce, 'change', (e) => controller.setReducedMotion(e.matches));
    on(mqForced, 'change', (e) => controller.setForcedColors(e.matches));
    on(mqHoverNone, 'change', (e) => controller.setNoHover(e.matches));

    let ro, io, mo;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => controller.syncSize()); ro.observe(card); }
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((entries) => { const last = entries[entries.length - 1]; if (last) controller.setIntersecting(last.isIntersecting); });
      io.observe(root);
    }
    if (typeof MutationObserver === 'function' && document.documentElement) {
      mo = new MutationObserver(() => controller.themeChanged(detectTheme()));
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-dsh-claude-dark', 'data-dsh-claude-light', 'data-ds-theme', 'class', 'style'] });
      if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'data-ds-light-theme', 'data-ds-theme', 'class', 'style'] });
    }

    const style = document.createElement('style');
    style.textContent = STYLE;
    root.appendChild(style);

    controller.start();
    return () => {
      abort.abort();
      controller.stop();
      if (ro) ro.disconnect();
      if (io) io.disconnect();
      if (mo) mo.disconnect();
      style.remove();
      controllerRef.current = null;
    };
  }, []);

  return React.createElement('div', {
    ref,
    className: 'interlude-root',
    'data-interlude-root': '',
    'data-testid': 'interlude-overlay',
    style: { position: 'absolute', left: 0, top: 0, width: '100%', pointerEvents: 'none', zIndex: 2, display: 'block', borderRadius: 'inherit', overflow: 'visible' },
  },
    React.createElement('div', { ref: refractRef, className: 'interlude-refract', 'aria-hidden': 'true' }),
    React.createElement('canvas', { ref: lakeRef, className: 'interlude-canvas interlude-lake', 'aria-hidden': 'true' }),
    React.createElement('canvas', { ref: actorRef, className: 'interlude-canvas interlude-actors', 'aria-hidden': 'true' }),
    React.createElement('button', {
      ref: buttonRef,
      type: 'button',
      className: 'interlude-close',
      'aria-label': 'Hide frozen lake',
    }, closeIcon(), React.createElement('span', { className: 'interlude-tooltip', role: 'tooltip' }, 'Hide frozen lake'))
  );
}
