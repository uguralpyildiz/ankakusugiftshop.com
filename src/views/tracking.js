/** Üye olmadan sipariş takibi */
import { html } from '../lib/html.js';
import { $, mount } from '../lib/dom.js';
import { formatDate } from '../lib/format.js';
import { rules } from '../lib/validate.js';
import { DEMO_ORDERS, DEMO_USER } from '../data/demo-account.js';
import { findOrder } from '../services/orders.js';
import { bindForm, field } from '../components/form.js';
import { notice } from '../components/ui.js';
import { orderFacts, orderItems, orderTimeline, paintOrder, statusBadge } from '../components/order-parts.js';

const result = (order) => html`<section class="tracking__result" aria-labelledby="result-title">
  <header><h2 id="result-title" tabindex="-1">Sipariş ${order.no}</h2><p class="order-meta"><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p></header>
  ${orderTimeline(order)}
  ${orderItems(order)}
  ${orderFacts(order)}
</section>`;

export async function trackingView({ query }) {
  return {
    name: 'tracking',
    title: 'Sipariş takibi',
    html: html`<div class="container tracking">
      <div class="tracking__form">
        <h1>Siparişim nerede?</h1>
        <p class="muted">Sipariş numaranızı ve sipariş verirken yazdığınız e-postayı girin.</p>
        <form class="stack" data-track>
          ${field({ name: 'no', label: 'Sipariş numarası', value: query.no || '', extra: { placeholder: 'AK-261234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' } })}
          ${field({ name: 'email', label: 'E-posta', type: 'email', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
          <button type="submit" class="btn btn--block">Siparişi göster</button>
          <p class="small muted">Denemek için <button type="button" class="text-btn" data-sample>örnek siparişi doldurun</button>.</p>
        </form>
      </div>
      <div data-result aria-live="polite"></div>
    </div>`,
    mount(root, { signal }) {
      const form = $('[data-track]', root);
      const box = $('[data-result]', root);
      bindForm(form, {
        signal,
        schema: { no: [rules.required('Sipariş numaranızı yazın.')], email: [rules.required('E-posta adresinizi yazın.'), rules.email()] },
        onSubmit({ no, email }) {
          const order = findOrder(no, email);
          if (!order) { mount(box, notice('Bu numara ve e-postayla eşleşen bir sipariş bulamadık. Numarayı onay sayfasından ya da e-postanızdan kontrol edin.', { type: 'error' })); return; }
          mount(box, result(order));
          paintOrder(box, order);
          $('#result-title', box).focus();
        },
      });
      $('[data-sample]', root).addEventListener('click', () => { form.no.value = DEMO_ORDERS[1].no; form.email.value = DEMO_USER.email; form.requestSubmit(); }, { signal });
      if (query.no) form.email.focus({ preventScroll: true });
    },
  };
}
