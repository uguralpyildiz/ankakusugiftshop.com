/** Sepet sayfası */
import { attrs, html } from '../lib/html.js';
import { $, mount, on } from '../lib/dom.js';
import { formatPrice } from '../lib/format.js';
import { RULES } from '../data/store-info.js';
import { applyCoupon, cartLines, cartTotals, removeCoupon, removeLine, restoreLine, setGift, setQuantity, subscribeCart } from '../services/cart.js';
import { publicCoupons } from '../services/coupons.js';
import { isFavorite, toggleFavorite } from '../services/favorites.js';
import { bestSellers, related } from '../services/catalog.js';
import { refresh } from '../router.js';
import { cardLogos, icon } from '../components/icons.js';
import { bindQuantity, emptyState } from '../components/ui.js';
import { cartLine, shippingProgress, totalRows } from '../components/cart-line.js';
import { bindRails, productGrid, productRail, railControls } from '../components/product-card.js';
import { paintPreviews } from '../components/preview.js';
import { checkbox } from '../components/form.js';
import { toast } from '../components/toast.js';

const NOTE_LIMIT = 160;

function couponBox(totals, { message = '', code = '' } = {}) {
  if (totals.coupon) {
    return html`<div class="coupon coupon--on">${icon('tag', 'icon--sm')}<p><strong>${totals.coupon.code}</strong>${totals.coupon.title}</p><button type="button" class="text-btn" data-remove-coupon>Kaldır</button></div>`;
  }
  const problem = message || totals.couponProblem;
  const value = code || totals.couponCode;
  return html`<form class="coupon-form" data-coupon-form novalidate>
      <div class="field ${problem ? 'has-error' : ''}" data-field="coupon">
        <label for="coupon-code">Kupon kodu</label>
        <span class="coupon-form__row"><input id="coupon-code" name="coupon" value="${value}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="coupon-note"><button type="submit" class="btn btn--outline">Uygula</button></span>
        <p class="field__note" id="coupon-note" role="status">${problem}</p>
      </div>
    </form>
    <details class="coupon-list"><summary>Kullanabileceğiniz kuponlar</summary>
      <ul>${publicCoupons().map((coupon) => html`<li><button type="button" class="code" data-use-coupon="${coupon.code}">${coupon.code}</button><span>${coupon.title}</span></li>`)}</ul>
    </details>`;
}

const summary = (totals, coupon) => html`
  <h2 class="summary__title">Sipariş özeti</h2>
  ${shippingProgress(totals)}
  ${couponBox(totals, coupon)}
  ${totalRows(totals)}
  <a class="btn btn--block" href="#/odeme">Ödemeye geç</a>
  <a class="btn btn--outline btn--block summary__back" href="#/magaza">Alışverişe devam et</a>
  <p class="summary__secure">${icon('lock', 'icon--sm')}Ödeme bilgileriniz şifrelenir.</p>
  ${cardLogos()}`;

const lineList = (totals) => html`<ul class="lines">${totals.lines.map((line) => cartLine(line))}</ul>`;

const giftBox = ({ gift }) => html`<div class="gift">
  ${icon('gift')}
  <div>
    ${checkbox({ name: 'wrap', label: html`<strong>Hediye paketi olsun</strong> (${formatPrice(RULES.giftWrapPrice)}). Zümrüt kutu, altın kurdele. Pakete fiyat bilgisi koymuyoruz.`, checked: gift.wrap })}
    <div class="field" data-gift-note ${attrs({ hidden: !gift.wrap })}>
      <label for="gift-note">Karta yazılacak not <span class="field__optional">(isteğe bağlı)</span></label>
      <textarea id="gift-note" rows="3" maxlength="${NOTE_LIMIT}" placeholder="Örn. İyi ki doğdun, iyi ki varsın.">${gift.note}</textarea>
    </div>
  </div>
</div>`;

const emptyPage = () => html`<section class="container section">
  <h1 class="visually-hidden">Sepetim</h1>
  ${emptyState({ iconName: 'bag', title: 'Sepetiniz boş', text: 'Beğendiğiniz ürünleri sepete ekleyin; bu tarayıcıda sizin için saklarız.', action: { path: '/magaza', label: 'Ürünlere bak' } })}
  <div class="section-head"><h2>Çok satanlar</h2></div>
  ${productGrid(bestSellers(4))}
</section>`;

function suggestions(lines) {
  const inCart = new Set(lines.map((line) => line.slug));
  const list = related(lines[0].product, 14).filter((product) => !inCart.has(product.slug)).slice(0, 8);
  return html`<section class="section section--tight container" aria-labelledby="also-title">
    <div class="section-head"><h2 id="also-title">Yanına yakışanlar</h2>${railControls('also', 'Yanına yakışanlar')}</div>
    ${productRail(list, { id: 'also', label: 'Yanına yakışanlar' })}
  </section>`;
}

export async function cartView() {
  const totals = cartTotals();
  if (!totals.lines.length) return { name: 'cart', title: 'Sepetim', html: emptyPage(), mount: watchEmptyCart };
  return {
    name: 'cart',
    title: 'Sepetim',
    html: html`<div class="container cart">
        <div class="page-head"><h1>Sepetim</h1><p data-cart-total-count>${totals.count} ürün</p></div>
        <div class="cart__layout">
          <div>
            <h2 class="visually-hidden">Sepetteki ürünler</h2>
            <div data-lines>${lineList(totals)}</div>
            ${giftBox(totals)}
          </div>
          <aside class="summary" aria-label="Sipariş özeti" data-summary>${summary(totals)}</aside>
        </div>
      </div>
      ${suggestions(totals.lines)}`,
    mount: mountCart,
  };
}

/** Boş ekrandayken ürün gelirse (geri al, çok satanlar, başka sekme) dolu sepete geçilir. */
function watchEmptyCart(root, { signal }) {
  subscribeCart(() => { if (cartLines().length) refresh(); }, { signal });
}

function mountCart(root, { signal }) {
  const lines = $('[data-lines]', root);
  const side = $('[data-summary]', root);
  bindRails(root, { signal });
  const paint = () => paintPreviews(lines, (id) => cartLines().find((line) => line.id === id));
  paint();

  subscribeCart(() => {
    const totals = cartTotals();
    if (!totals.lines.length) {
      refresh().then(() => $('.empty .btn', root)?.focus({ preventScroll: true }));
      return;
    }
    // Odak, yeniden çizilen satırda aynı düğmede kalır.
    const { activeElement } = document;
    const id = lines.contains(activeElement) ? activeElement.closest('[data-line]')?.dataset.line : '';
    const step = activeElement?.dataset?.step;
    mount(lines, lineList(totals));
    paint();
    if (id) ($(`[data-line="${id}"] [data-step="${step}"]:not(:disabled)`, lines) || $(`[data-line="${id}"] input`, lines))?.focus({ preventScroll: true });
    if (!side.contains(activeElement) || !activeElement.matches('input')) mount(side, summary(totals));
    $('[data-cart-total-count]', root).textContent = `${totals.count} ürün`;
  }, { signal });

  bindQuantity(lines, (value, box) => setQuantity(box.closest('[data-line]').dataset.line, value), { signal });

  on(root, 'click', '[data-remove]', (event, button) => {
    const removed = removeLine(button.dataset.remove);
    toast('Ürün sepetten silindi.', { iconName: 'trash', action: { label: 'Geri al', run: () => restoreLine(removed) } });
  }, { signal });

  on(root, 'click', '[data-move-favorite]', (event, button) => {
    const line = cartLines().find((item) => item.id === button.dataset.moveFavorite);
    if (!isFavorite(line.slug)) toggleFavorite(line.slug);
    const removed = removeLine(line.id);
    toast('Ürün favorilerinize taşındı.', { iconName: 'heart', action: { label: 'Geri al', run: () => restoreLine(removed) } });
  }, { signal });

  const useCoupon = (code) => {
    const result = applyCoupon(code);
    mount(side, summary(cartTotals(), result.ok ? {} : { message: result.message, code }));
    if (result.ok) { toast(result.message, { iconName: 'tag' }); $('[data-remove-coupon]', side).focus(); } else $('#coupon-code', side).focus();
  };
  on(side, 'submit', '[data-coupon-form]', (event, form) => { event.preventDefault(); useCoupon(form.coupon.value); }, { signal });
  on(side, 'click', '[data-use-coupon]', (event, button) => useCoupon(button.dataset.useCoupon), { signal });
  on(side, 'click', '[data-remove-coupon]', () => { removeCoupon(); $('#coupon-code', side).focus(); }, { signal });

  const wrap = $('[name="wrap"]', root);
  wrap.addEventListener('change', () => { $('[data-gift-note]', root).hidden = !wrap.checked; setGift({ wrap: wrap.checked }); }, { signal });
  $('#gift-note', root).addEventListener('change', (event) => setGift({ note: event.target.value.trim() }), { signal });
}
