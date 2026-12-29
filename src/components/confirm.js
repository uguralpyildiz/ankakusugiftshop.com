/** Geri alınamayan işlemlerden önce sorulan onay penceresi. */
import { html } from '../lib/html.js';
import { $ } from '../lib/dom.js';
import { closeOverlay, openOverlay } from './overlay.js';

/** @returns {Promise<boolean>} kullanıcı onayladıysa true */
export function confirmAction({ title, text, confirmLabel, cancelLabel = 'Vazgeç' }) {
  return new Promise((resolve) => {
    let answer = false;
    const { body } = openOverlay({
      title, side: 'center', initialFocus: '[data-cancel]', onClose: () => resolve(answer),
      content: html`<p>${text}</p>
        <div class="drawer-actions">
          <button type="button" class="btn btn--outline" data-cancel>${cancelLabel}</button>
          <button type="button" class="btn btn--danger" data-confirm>${confirmLabel}</button>
        </div>`,
    });
    $('[data-cancel]', body).addEventListener('click', () => closeOverlay());
    $('[data-confirm]', body).addEventListener('click', () => { answer = true; closeOverlay(); });
  });
}
