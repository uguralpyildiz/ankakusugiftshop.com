/** Sözleşme metinlerini ödeme sayfasından ayrılmadan, pencerede gösterir. */
import { html } from '../lib/html.js';
import { formatPrice } from '../lib/format.js';
import { PAYMENT_METHODS, RULES, SHIPPING_METHODS, STORE } from '../data/store-info.js';
import { POLICIES } from '../data/policies.js';
import { formatAddress, readAddress } from './address-form.js';
import { totalRows } from './cart-line.js';
import { openOverlay } from './overlay.js';
import { richText } from './rich-text.js';
import { notice } from './ui.js';

export const DRAFT_NOTE = 'Bu metin taslaktır. Yayına alınmadan önce hukuki incelemeden geçirilmelidir.';

/** Ön bilgilendirme formu, o anki sepet ve seçimlerden oluşturulur. */
function preInformation({ totals, values, address }) {
  const target = address || readAddress(values);
  const shipping = SHIPPING_METHODS.find((method) => method.id === values.shipping);
  const payment = PAYMENT_METHODS.find((method) => method.id === values.payment);
  return html`
    <h3>Satıcı</h3>
    <p>${STORE.legalName}<br>${STORE.address}<br>${STORE.phone}, ${STORE.email}</p>
    <h3>Ürünler</h3>
    <ul>${totals.lines.map((line) => html`<li>${line.product.name}, ${line.quantity} adet: ${formatPrice(line.total)}</li>`)}</ul>
    ${totalRows(totals)}
    <h3>Teslimat</h3>
    <p>${target.city && target.line ? formatAddress(target) : 'Teslimat adresinizi yazdığınızda burada görünür.'}</p>
    <p>${shipping.name}. Ürünler, yasal 30 günlük süreyi aşmamak kaydıyla ürün sayfalarında yazan sürede teslim edilir.</p>
    <h3>Ödeme</h3>
    <p>${payment.name}</p>
    <h3>Cayma hakkı</h3>
    <p>Teslim aldığınız günden itibaren ${RULES.returnDays} gün içinde gerekçe göstermeden cayabilirsiniz. İsim, yazı, fotoğraf ya da logo basılan kişiye özel ürünlerde cayma hakkı kullanılamaz.</p>`;
}

export function openPolicy(id, context) {
  const custom = id === 'on-bilgilendirme';
  const policy = custom ? { title: 'Ön bilgilendirme formu', draft: true } : POLICIES[id];
  openOverlay({
    title: policy.title, side: 'center', className: 'overlay--reading',
    content: html`<div class="prose prose--small">
      ${policy.draft ? notice(DRAFT_NOTE) : ''}
      ${custom ? preInformation(context) : richText(policy.blocks, { heading: 'h3' })}
    </div>`,
  });
}
