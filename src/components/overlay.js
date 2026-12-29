/** Çekmece ve pencere altyapısı: odak yönetimi, Esc ile kapatma, arka plan kilidi. */
import { html } from '../lib/html.js';
import { $, lockScroll, mount, trapFocus } from '../lib/dom.js';
import { icon } from './icons.js';

let active = null;

/**
 * @param {object} options
 * @param {'right'|'left'|'center'|'top'|'full'} options.side
 * @returns {{ body: HTMLElement, close: () => void, element: HTMLElement }}
 */
export function openOverlay({ title, content, side = 'right', className = '', footer = '', hideTitle = false, onClose, initialFocus }) {
  active?.close({ immediate: true });
  const root = document.createElement('div');
  root.className = `overlay overlay--${side} ${className}`;
  mount(root, html`
    <div class="overlay__scrim" data-close></div>
    <section class="overlay__panel" role="dialog" aria-modal="true" aria-label="${title}">
      <header class="overlay__head ${hideTitle ? 'overlay__head--bare' : ''}">
        ${hideTitle ? '' : html`<h2 class="overlay__title">${title}</h2>`}
        <button type="button" class="icon-btn" data-close aria-label="Kapat">${icon('close')}</button>
      </header>
      <div class="overlay__body">${content}</div>
      ${footer ? html`<footer class="overlay__foot">${footer}</footer>` : ''}
    </section>`);
  document.body.append(root);
  const release = lockScroll();
  const restore = trapFocus($('.overlay__panel', root));
  let closed = false;

  function close({ immediate = false } = {}) {
    if (closed) return;
    closed = true;
    active = null;
    document.removeEventListener('keydown', onKey);
    root.classList.remove('is-open');
    release();
    restore();
    onClose?.();
    if (immediate) root.remove();
    else setTimeout(() => root.remove(), 320);
  }
  function onKey(event) { if (event.key === 'Escape') { event.stopPropagation(); close(); } }

  root.addEventListener('click', (event) => { if (event.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  root.getBoundingClientRect();
  root.classList.add('is-open');
  const target = initialFocus ? $(initialFocus, root) : $('.overlay__head .icon-btn', root);
  target?.focus({ preventScroll: true });
  active = { close, element: root, body: $('.overlay__body', root) };
  return active;
}

export const closeOverlay = () => active?.close();
