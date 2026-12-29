/** Hesabım: genel bakış */
import { html } from '../../lib/html.js';
import { formatDate } from '../../lib/format.js';
import { listAddresses } from '../../services/auth.js';
import { publicCoupons } from '../../services/coupons.js';
import { favoriteProducts, recentProducts } from '../../services/favorites.js';
import { listOrders } from '../../services/orders.js';
import { bindRails, productRail, railControls } from '../../components/product-card.js';
import { formatAddress } from '../../components/address-form.js';
import { icon } from '../../components/icons.js';
import { orderItems, orderTimeline, paintOrder, statusBadge } from '../../components/order-parts.js';

const lastOrder = (order) => html`<section class="account-block" aria-labelledby="last-order">
  <div class="account-block__head"><h2 id="last-order">Son siparişiniz</h2><a class="text-btn" href="#/hesabim/siparisler">Bütün siparişler</a></div>
  <p class="order-meta"><a class="link" href="#/hesabim/siparisler/${order.no}">${order.no}</a><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p>
  ${orderTimeline(order)}
  ${orderItems(order)}
</section>`;

const noOrder = html`<section class="account-block" aria-labelledby="last-order">
  <div class="account-block__head"><h2 id="last-order">Siparişleriniz</h2></div>
  <p class="muted">Henüz siparişiniz yok. İlk siparişinizi verdiğinizde hazırlık ve kargo durumunu burada görürsünüz.</p>
  <a class="btn btn--outline btn--small" href="#/magaza">Ürünlere bak</a>
</section>`;

const rail = (id, title, products, href, linkLabel) => (products.length ? html`<section class="account-block" aria-labelledby="${id}-title">
  <div class="account-block__head"><h2 id="${id}-title">${title}</h2>${href ? html`<a class="text-btn" href="${href}">${linkLabel}</a>` : railControls(id, title)}</div>
  ${productRail(products.slice(0, 8), { id, label: title })}
</section>` : '');

export function overviewSection({ user }) {
  const [order] = listOrders();
  const address = listAddresses().find((entry) => entry.isDefault);
  return {
    title: 'Hesabım',
    html: html`
      <h1>Merhaba ${user.firstName}</h1>
      ${order ? lastOrder(order) : noOrder}
      <div class="account-pair">
        <section aria-labelledby="address-title">
          <div class="account-block__head"><h2 id="address-title">Teslimat adresiniz</h2><a class="text-btn" href="#/hesabim/adresler">${address ? 'Değiştir' : 'Adres ekle'}</a></div>
          ${address ? html`<p class="small address-text">${formatAddress(address)}</p>` : html`<p class="muted small">Adresinizi eklerseniz ödeme sayfasında hazır gelir.</p>`}
        </section>
        <section aria-labelledby="coupons-title">
          <div class="account-block__head"><h2 id="coupons-title">Kuponlarınız</h2></div>
          <ul class="coupon-rows">${publicCoupons().map((coupon) => html`<li><button type="button" class="code" data-copy="${coupon.code}">${coupon.code}${icon('copy', 'icon--sm')}</button><span class="small">${coupon.title}<span class="tiny muted">${coupon.note}</span></span></li>`)}</ul>
        </section>
      </div>
      ${rail('account-favorites', 'Favorileriniz', favoriteProducts(), '#/favoriler', 'Hepsini gör')}
      ${rail('account-recent', 'Son baktıklarınız', recentProducts())}`,
    mount(root, { signal }) {
      if (order) paintOrder(root, order);
      bindRails(root, { signal });
    },
  };
}
