/** Sepet çekmecesi: ürün eklenince açılır, sayfadan ayrılmadan düzenlenir. */
import { html } from '../lib/html.js';
import { $, mount } from '../lib/dom.js';
import { formatPrice } from '../lib/format.js';
import { cartLines, cartTotals, removeLine, restoreLine, setQuantity, subscribeCart } from '../services/cart.js';
import { bestSellers, imagePath } from '../services/catalog.js';
import { bindQuantity } from './ui.js';
import { cartLine, shippingProgress } from './cart-line.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { paintPreviews } from './preview.js';
import { toast } from './toast.js';

function emptyCart() {
  return html`<div class="drawer-empty">
    <p>Sepetiniz boş. Buradan başlayabilirsiniz:</p>
    <ul class="mini-list">${bestSellers(4).map((product) => html`<li><a href="#/urun/${product.slug}" data-close>
      <img src="${imagePath(product.slug, product.variants[0].key, true)}" width="560" height="700" alt="" loading="lazy">
      <span>${product.name}<strong>${formatPrice(product.price)}</strong></span></a></li>`)}</ul>
    <a class="btn btn--block" href="#/magaza" data-close>Mağazaya git</a>
  </div>`;
}

function view(added) {
  const totals = cartTotals();
  if (!totals.lines.length) return emptyCart();
  return html`
    ${added ? html`<p class="drawer-added" role="status">Sepetinize eklendi.</p>` : ''}
    ${shippingProgress(totals)}
    <ul class="lines">${totals.lines.map((line) => cartLine(line, { compact: true, highlight: line.id === added }))}</ul>`;
}

function footer() {
  const totals = cartTotals();
  if (!totals.lines.length) return '';
  return html`
    <div class="drawer-total"><span>Ara toplam</span><strong>${formatPrice(totals.subtotal)}</strong></div>
    <p class="tiny muted">Kargo ve kupon bir sonraki adımda hesaplanır.</p>
    <div class="drawer-actions">
      <a class="btn btn--outline" href="#/sepet" data-close>Sepete git</a>
      <a class="btn" href="#/odeme" data-close>Ödemeye geç</a>
    </div>`;
}

export function openCart({ added } = {}) {
  // Sepet sayfası zaten kendini yeniler; önerilerden eklenince kısa bir bilgi yeter.
  if (location.hash.startsWith('#/sepet')) {
    if (added) toast('Sepetinize eklendi.', { iconName: 'bag' });
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const overlay = openOverlay({ title: 'Sepetim', content: view(added), footer: html`<div data-foot>${footer()}</div>`, className: 'drawer', onClose: () => controller.abort() });
  const { body, element } = overlay;
  const paint = () => paintPreviews(body, (id) => cartLines().find((line) => line.id === id));
  paint();

  subscribeCart(() => {
    const focused = document.activeElement?.closest?.('[data-line]')?.dataset.line;
    const control = document.activeElement?.dataset?.step;
    const { scrollTop } = body;
    mount(body, view());
    mount($('[data-foot]', element), footer());
    body.scrollTop = scrollTop;
    paint();
    // Yeniden çizimde klavye odağı aynı düğmede kalır.
    if (focused) ($(`[data-line="${focused}"] [data-step="${control}"]:not(:disabled)`, body) || $(`[data-line="${focused}"] input`, body) || $('[data-close]', element)).focus();
  }, { signal });

  bindQuantity(body, (value, box) => setQuantity(box.closest('[data-line]').dataset.line, value), { signal });
  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (button) {
      const removed = removeLine(button.dataset.remove);
      toast('Ürün sepetten silindi.', { iconName: 'trash', action: { label: 'Geri al', run: () => restoreLine(removed) } });
      return;
    }
    const anchor = event.target.closest('a[href^="#/"]');
    if (anchor) closeOverlay();
  }, { signal });
}
