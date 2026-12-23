// DSH web-client host adapter. Owns DOM wiring, theme detection, event routing
// and cleanup; timing and drawing are delegated to controller.js and engine.js.
import React from 'react';
import { InterludeController, MODIFIER_KEYS, isEditableElement, isDismissTarget, getEditor } from './controller.js';
import { AtlasEngine } from './engine.js';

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
@media (forced-colors:active){[data-interlude-root] .interlude-refract,[data-interlude-root] .interlude-canvas,[data-interlude-root] .interlude-close{display:none}}
@media (forced-colors:active){[data-interlude-root] .interlude-actor-canvas{display:none}}
`;

function detectTheme() {
  const html = document.documentElement;
  const body = document.body;
  if (html.hasAttribute('data-dsh-claude-dark') || (body && body.hasAttribute('data-ds-dark-theme'))) return 'dark';
  if (html.hasAttribute('data-dsh-claude-light') || (body && body.hasAttribute('data-ds-light-theme'))) return 'light';
  const declared = html.getAttribute('data-ds-theme') || (body && body.getAttribute('data-ds-theme')) || '';
  if (/light/i.test(declared)) return 'light';
  if (/dark/i.test(declared)) return 'dark';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function closeIcon() {
  return React.createElement('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' },
    React.createElement('path', { d: 'M3.5 3.5l7 7M10.5 3.5l-7 7' })
  );
}

export function Interlude() {
  const rootRef = React.useRef(null);
  const canvasRef = React.useRef(null);
  const actorCanvasRef = React.useRef(null);
  const refractRef = React.useRef(null);
  const buttonRef = React.useRef(null);

  React.useEffect(() => {
    const root = rootRef.current;
    const card = root && root.closest('[data-composer-card]');
    if (!root || !card) return undefined;

    const engine = new AtlasEngine(ASSETS, { onAssetLoad: () => controller.render() });
    engine.canvas = canvasRef.current;
    engine.actorCanvas = actorCanvasRef.current;
    const controller = new InterludeController(root, {
      card,
      renderer: engine,
      theme: detectTheme(),
      reduceMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      forcedColors: matchMedia('(forced-colors: active)').matches,
      noHover: matchMedia('(hover: none)').matches,
    });
    controller.lakeCanvas = canvasRef.current;
    controller.actorCanvas = actorCanvasRef.current;
    controller.closeButton = buttonRef.current;
    controller.refract = refractRef.current;

    const abort = new AbortController();
    const signal = abort.signal;
    const on = (target, type, fn, options) => {
      if (!target || typeof target.addEventListener !== 'function') return;
      target.addEventListener(type, fn, Object.assign({ signal }, options || {}));
    };

    on(document, 'keydown', (event) => {
      const onClose = isDismissTarget(event.target, controller.closeButton) ||
        isDismissTarget(document.activeElement, controller.closeButton);
      if (onClose && (event.key === 'Enter' || event.key === ' ' || event.key === 'Escape')) return;
      if (MODIFIER_KEYS.has(event.key)) controller.rearmIdle(); else controller.wake('keyboard');
    }, { capture: true, passive: true });

    on(document, 'pointerdown', (event) => {
      if (isDismissTarget(event.target, controller.closeButton)) return;
      if (card.contains(event.target)) {
        const rect = root.getBoundingClientRect();
        controller.pointerDownInCard({ x: event.clientX - rect.left, y: event.clientY - rect.top });
      } else controller.rearmIdle();
    }, { capture: true, passive: true });

    let lastMove = 0;
    on(document, 'pointermove', () => {
      const now = Date.now();
      if (now - lastMove >= 250) { lastMove = now; controller.rearmIdle(); }
    }, { capture: true, passive: true });
    on(document, 'wheel', () => controller.rearmIdle(), { capture: true, passive: true });
    on(document, 'touchstart', () => controller.rearmIdle(), { capture: true, passive: true });

    for (const type of ['input', 'paste', 'drop', 'dragenter', 'compositionstart']) {
      on(card, type, (event) => {
        if (isEditableElement(event.target)) {
          controller.setPreferredEditor(event.target);
          controller.wake('keyboard');
        }
      }, { capture: true, passive: true });
    }
    on(card, 'focusin', (event) => {
      if (isEditableElement(event.target) && !isDismissTarget(event.target, controller.closeButton)) {
        controller.setPreferredEditor(event.target);
      }
    }, { capture: true, passive: true });

    const hover = (event) => { if (event.pointerType !== 'touch') controller.hoverActivity(); };
    on(card, 'pointerenter', hover, { passive: true });
    on(card, 'pointermove', hover, { capture: true, passive: true });
    on(card, 'pointerleave', () => controller.hoverLeave(), { passive: true });

    on(controller.closeButton, 'click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      controller.dismiss();
      if (isDismissTarget(document.activeElement, controller.closeButton)) {
        const editor = getEditor(card, controller.preferredEditor);
        if (editor) { try { editor.focus({ preventScroll: true }); } catch (_) { editor.focus(); } }
      }
    });

    on(document, 'visibilitychange', () => controller.setVisible(document.visibilityState !== 'hidden'));

    const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
    const mqForced = matchMedia('(forced-colors: active)');
    const mqHoverNone = matchMedia('(hover: none)');
    on(mqReduce, 'change', (event) => controller.setReducedMotion(event.matches));
    on(mqForced, 'change', (event) => controller.setForcedColors(event.matches));
    on(mqHoverNone, 'change', (event) => controller.setNoHover(event.matches));

    let resizeObserver, intersectionObserver, mutationObserver;
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => controller.syncSize());
      resizeObserver.observe(card);
    }
    if (typeof IntersectionObserver === 'function') {
      intersectionObserver = new IntersectionObserver((entries) => {
        const last = entries[entries.length - 1];
        if (last) controller.setIntersecting(last.isIntersecting);
      });
      intersectionObserver.observe(root);
    }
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
      abort.abort();
      controller.dispose();
      engine.dispose();
      if (resizeObserver) resizeObserver.disconnect();
      if (intersectionObserver) intersectionObserver.disconnect();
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
      'aria-label': 'Hide frozen lake',
    }, closeIcon(), React.createElement('span', { className: 'interlude-tooltip', role: 'tooltip' }, 'Hide frozen lake'))
  );
}
