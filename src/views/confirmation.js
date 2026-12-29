/** Sipariş onay ekranı */
import { html } from '../lib/html.js';
import { bestSellers } from '../services/catalog.js';
import { currentUser } from '../services/auth.js';
import { getOrder } from '../services/orders.js';
import { phoenix } from '../components/brand.js';
import { emptyState } from '../components/ui.js';
import { totalRows } from '../components/cart-line.js';
import { bankDetails, orderFacts, orderItems, orderTimeline, orderWindow, paintOrder } from '../components/order-parts.js';
import { productGrid } from '../components/product-card.js';

export async function confirmationView({ params }) {
  const order = getOrder(params.no);
  if (!order) {
    return {
      name: 'confirmation', title: 'Sipariş bulunamadı',
      html: html`<div class="container"><h1 class="visually-hidden">Sipariş bulunamadı</h1>${emptyState({ iconName: 'box', title: 'Bu siparişi bulamadık', text: 'Demo siparişler yalnızca verildikleri tarayıcıda görünür. Numarayı kontrol edin ya da hesabınızdan bakın.', action: { path: '/siparis-takip', label: 'Sipariş ara' } })}</div>`,
    };
  }
  const user = currentUser();
  const waiting = order.payment === 'havale';

  return {
    name: 'confirmation',
    title: 'Siparişiniz alındı',
    html: html`<div class="container thanks">
      <header class="thanks__head">
        ${phoenix('thanks__bird')}
        <h1>${waiting ? 'Siparişiniz ödemenizi bekliyor' : 'Siparişiniz alındı'}</h1>
        <p>${user ? `Teşekkürler ${user.firstName}. ` : 'Teşekkürler. '}Sipariş numaranız <strong class="nowrap">${order.no}</strong>. ${waiting ? 'Ödemeniz ulaşınca hazırlığa başlayacağız.' : html`Paketiniz tahminen <strong>${orderWindow(order)}</strong> teslim edilecek.`}</p>
        <div class="thanks__actions">
          <a class="btn" href="#${user ? `/hesabim/siparisler/${order.no}` : `/siparis-takip?no=${order.no}`}">Siparişi takip et</a>
          <a class="btn btn--outline" href="#/magaza">Alışverişe devam et</a>
        </div>
        <p class="tiny muted">Tanıtım sürümünde ödeme alınmaz ve e-posta gönderilmez. Gerçek mağazada onay, ${order.contact.email} adresine gider.</p>
      </header>
      ${orderTimeline(order)}
      ${waiting ? bankDetails(order) : ''}
      <div class="cart__layout">
        <section aria-labelledby="items-title"><h2 class="block-title" id="items-title">Sipariş içeriği</h2>${orderItems(order)}</section>
        <aside class="summary summary--static" aria-label="Sipariş bilgileri">${totalRows(order.totals)}${orderFacts(order)}</aside>
      </div>
      ${user ? '' : html`<div class="invite"><div><h2>Bir dahaki sefere adres yazmayın</h2><p>Üye olursanız adresiniz, siparişleriniz ve favorileriniz tek yerde durur.</p></div><a class="btn btn--gold" href="#/uye-ol">Üye ol</a></div>`}
      <div class="section-head thanks__more"><h2>Çok satanlar</h2></div>
      ${productGrid(bestSellers(4))}
    </div>`,
    mount(root) { paintOrder(root, order); },
  };
}
