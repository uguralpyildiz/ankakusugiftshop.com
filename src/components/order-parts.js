/** Sipariş satırları, durum çizgisi ve özet: onay, takip ve hesabım sayfalarının ortak parçaları. */
import { attrs, html } from '../lib/html.js';
import { formatArrival, formatPrice } from '../lib/format.js';
import { PAYMENT_METHODS, SHIPPING_METHODS, STORE } from '../data/store-info.js';
import { getProduct } from '../services/catalog.js';
import { ORDER_STEPS, STATUS_LABELS, deliveryWindow } from '../services/orders.js';
import { icon } from './icons.js';
import { lineDetails, lineImage } from './cart-line.js';
import { formatAddress } from './address-form.js';
import { paintPreviews } from './preview.js';

export const statusBadge = (order) => html`<span class="status status--${order.status}">${order.request?.kind === 'degisim' ? 'Değişim talebi alındı' : STATUS_LABELS[order.status]}</span>`;

const withProduct = (order) => order.items.map((item, index) => ({ ...item, id: `${order.no}-${index}`, product: getProduct(item.slug) }));

/** `action`, satırın altına düğme eklemek için kullanılır (ör. “Değerlendir”). */
export function orderItems(order, { action } = {}) {
  return html`<ul class="lines">${withProduct(order).map((item) => html`<li class="line line--compact">
    <a class="line__media" href="#/urun/${item.slug}?renk=${item.variant}" tabindex="-1" aria-hidden="true">${lineImage(item)}</a>
    <div class="line__info"><h3 class="line__name"><a href="#/urun/${item.slug}?renk=${item.variant}">${item.name}</a></h3>${lineDetails(item)}<p class="line__details">${item.quantity} adet</p>${action ? html`<div class="line__action">${action(item)}</div>` : ''}</div>
    <div class="line__price"><span class="price__now">${formatPrice(item.total)}</span></div>
  </li>`)}</ul>`;
}

export function paintOrder(root, orders) {
  const items = [].concat(orders).flatMap(withProduct);
  paintPreviews(root, (id) => items.find((item) => item.id === id));
}

export function orderWindow(order) {
  const { start, end } = deliveryWindow({ prepare: order.prepare, city: order.address.city, shipping: order.shipping, from: new Date(order.createdAt) });
  return formatArrival(start, end);
}

/** Siparişin geçtiği adımlar */
export function orderTimeline(order) {
  if (order.status === 'iptal' || order.status === 'iade') return html`<p class="notice notice--info">${icon('info')}<span>${order.status === 'iptal' ? 'Bu sipariş iptal edildi. Ödemeniz varsa 3–7 iş günü içinde iade edilir.' : `${order.request?.kind === 'degisim' ? 'Değişim' : 'İade'} talebinizi aldık. Ücretsiz gönderim için kargo kodunu e-postayla ileteceğiz.`}</span></p>`;
  const current = order.status === 'odeme-bekliyor' ? 0 : ORDER_STEPS.findIndex((step) => step.id === order.status);
  return html`<ol class="timeline">${ORDER_STEPS.map((step, index) => html`<li class="${index < current ? 'is-done' : index === current ? 'is-current' : ''}" ${attrs({ 'aria-current': index === current ? 'step' : null })}><span class="timeline__dot">${index < current || order.status === 'teslim-edildi' ? icon('check') : ''}</span><span>${index === 0 && order.status === 'odeme-bekliyor' ? 'Ödeme bekleniyor' : step.name}</span></li>`)}</ol>`;
}

export const paymentLabel = (order) => {
  const method = PAYMENT_METHODS.find((entry) => entry.id === order.payment);
  return `${method.name}${order.installments > 1 ? `, ${order.installments} taksit` : ''}`;
};

export function orderFacts(order) {
  const shipping = SHIPPING_METHODS.find((entry) => entry.id === order.shipping);
  const invoice = order.invoice.type === 'kurumsal' ? html`${order.invoice.company}<br>${order.invoice.taxOffice}, ${order.invoice.taxNo}` : order.invoice.same ? 'Bireysel, teslimat adresine' : html`Bireysel<br>${formatAddress(order.invoice.address)}`;
  return html`<dl class="facts">
    <div><dt>Teslimat adresi</dt><dd>${formatAddress(order.address)}</dd></div>
    <div><dt>Teslimat</dt><dd>${shipping.name}${['iptal', 'iade', 'teslim-edildi'].includes(order.status) ? '' : html`<br>Tahminen ${orderWindow(order)}`}</dd></div>
    <div><dt>Ödeme</dt><dd>${paymentLabel(order)}</dd></div>
    <div><dt>Fatura</dt><dd>${invoice}</dd></div>
    ${order.gift?.wrap ? html`<div><dt>Hediye paketi</dt><dd>${order.gift.note ? `“${order.gift.note}”` : 'Notsuz'}</dd></div>` : ''}
    ${order.note ? html`<div><dt>Sipariş notu</dt><dd>${order.note}</dd></div>` : ''}
  </dl>`;
}

export function bankDetails(order) {
  const { bank } = STORE;
  const row = (label, value, copy) => html`<div><dt>${label}</dt><dd>${value}${copy ? html`<button type="button" class="icon-btn" data-copy="${copy}" aria-label="${label} kopyala">${icon('copy', 'icon--sm')}</button>` : ''}</dd></div>`;
  return html`<div class="bank">
    <h2>Ödemenizi şu hesaba gönderin</h2>
    <dl class="facts facts--rows">
      ${row('Banka', bank.name)}${row('Alıcı', bank.holder)}${row('IBAN', bank.iban, bank.iban.replace(/\s/g, ''))}
      ${row('Tutar', formatPrice(order.totals.total))}${row('Açıklama', order.no, order.no)}
    </dl>
    <p class="small muted">Açıklamaya sipariş numaranızı yazın. Üç gün içinde ulaşmayan ödemelerde sipariş kendiliğinden iptal olur. Buradaki hesap bilgileri örnektir.</p>
  </div>`;
}
