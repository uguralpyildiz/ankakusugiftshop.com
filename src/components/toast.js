/** Kısa bildirimler. Ekran okuyucular için canlı bölge olarak duyurulur. */
import { html } from '../lib/html.js';
import { $, mount } from '../lib/dom.js';
import { icon } from './icons.js';

const DURATION = 4500;
let timer = 0;

export function toast(message, { iconName = 'check', action } = {}) {
  const region = $('#toasts');
  clearTimeout(timer);
  mount(region, html`<div class="toast">
    ${icon(iconName, 'icon--sm')}
    <span>${message}</span>
    ${action ? html`<button type="button" class="toast__action">${action.label}</button>` : ''}
  </div>`);
  const element = region.firstElementChild;
  const hide = () => {
    element.classList.add('is-leaving');
    setTimeout(() => element.remove(), 200);
  };
  if (action) $('.toast__action', element).addEventListener('click', () => { action.run(); hide(); });
  timer = setTimeout(hide, action ? DURATION + 2000 : DURATION);
}
