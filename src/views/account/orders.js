/** Hesabım: siparişler, sipariş detayı, iptal, iade ve yeniden sipariş */
import { attrs, html } from '../../lib/html.js';
import { $, $$, mount, on } from '../../lib/dom.js';
import { formatDate, formatPrice } from '../../lib/format.js';
import { rules } from '../../lib/validate.js';
import { getProduct } from '../../services/catalog.js';
import { canCancel, canReturn, getOrder, listOrders, reorder, setOrderStatus, trackingNo } from '../../services/orders.js';
import { refresh } from '../../router.js';
import { openCart } from '../../components/cart-drawer.js';
import { lineImage, totalRows } from '../../components/cart-line.js';
import { confirmAction } from '../../components/confirm.js';
import { bindForm, checkbox, field } from '../../components/form.js';
import { icon } from '../../components/icons.js';
import { bankDetails, orderFacts, orderItems, orderTimeline, paintOrder, statusBadge } from '../../components/order-parts.js';
import { closeOverlay, openOverlay } from '../../components/overlay.js';
import { openReviewForm } from '../../components/product-dialogs.js';
import { toast } from '../../components/toast.js';
import { breadcrumbs, emptyState } from '../../components/ui.js';

const FILTERS = [
  ['hepsi', 'Tümü', () => true],
  ['devam', 'Devam edenler', (order) => ['odeme-bekliyor', 'alindi', 'hazirlaniyor', 'kargoda'].includes(order.status)],
  ['teslim', 'Teslim edilenler', (order) => order.status === 'teslim-edildi'],
  ['iptal', 'İptal ve iadeler', (order) => ['iptal', 'iade'].includes(order.status)],
];

function orderRow(order) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const thumbs = order.items.slice(0, 3).map((item, index) => ({ ...item, id: `${order.no}-${index}`, product: getProduct(item.slug) }));
  return html`<li><a class="order-row" href="#/hesabim/siparisler/${order.no}">
    <span class="order-row__media">${thumbs.map((item) => lineImage(item))}</span>
    <span class="order-row__text"><strong>${order.no}</strong><span class="small muted">${formatDate(order.createdAt)}, ${count} ürün</span></span>
    ${statusBadge(order)}
    <strong class="order-row__total">${formatPrice(order.totals.total)}</strong>
    ${icon('chevron-right', 'icon--sm')}
  </a></li>`;
}

export function ordersSection() {
  const orders = listOrders();
  if (!orders.length) {
    return {
      title: 'Siparişlerim',
      html: html`<h1>Siparişlerim</h1>${emptyState({ iconName: 'box', title: 'Henüz siparişiniz yok', text: 'Sipariş verdiğinizde hazırlık ve kargo durumunu buradan izlersiniz.', action: { path: '/magaza', label: 'Ürünlere bak' } })}`,
    };
  }
  const list = (id) => {
    const rows = orders.filter(FILTERS.find(([key]) => key === id)[2]);
    return rows.length ? html`<ul class="order-list">${rows.map(orderRow)}</ul>` : html`<p class="muted account-none">Bu başlıkta siparişiniz yok.</p>`;
  };
  return {
    title: 'Siparişlerim',
    html: html`<h1>Siparişlerim</h1>
      <div class="chips" role="group" aria-label="Siparişleri süz">${FILTERS.map(([id, label, test]) => html`<button type="button" class="chip" data-filter="${id}" ${attrs({ 'aria-pressed': String(id === 'hepsi') })}>${label} <span class="chip__count">${orders.filter(test).length}</span></button>`)}</div>
      <div data-orders>${list('hepsi')}</div>`,
    mount(root, { signal }) {
      const box = $('[data-orders]', root);
      paintOrder(box, orders);
      on(root, 'click', '[data-filter]', (event, button) => {
        $$('[data-filter]', root).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        mount(box, list(button.dataset.filter));
        paintOrder(box, orders);
      }, { signal });
    },
  };
}

/* ------------------------------------------------------------------ detay */
export function orderDetailSection({ id }) {
  const order = getOrder(id);
  if (!order) {
    return { title: 'Sipariş bulunamadı', html: html`<h1>Sipariş bulunamadı</h1><p class="muted">${id} numaralı bir siparişiniz yok.</p><a class="btn btn--outline btn--small" href="#/hesabim/siparisler">Siparişlerime dön</a>` };
  }
  const delivered = order.status === 'teslim-edildi';
  const review = (item) => (delivered ? html`<button type="button" class="text-btn" data-review="${item.slug}">Değerlendir</button>` : '');
  return {
    title: `Sipariş ${order.no}`,
    html: html`
      ${breadcrumbs([{ label: 'Siparişlerim', path: '/hesabim/siparisler' }, { label: order.no }])}
      <header class="order-head">
        <div><h1>Sipariş ${order.no}</h1><p class="order-meta"><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p></div>
        <div class="order-head__actions">
          <button type="button" class="btn btn--small" data-reorder>${icon('refresh', 'icon--sm')}Yeniden sipariş ver</button>
          <button type="button" class="btn btn--outline btn--small" data-print>Yazdır</button>
        </div>
      </header>
      ${orderTimeline(order)}
      ${order.status === 'kargoda' ? html`<p class="order-track">${icon('truck')}<span>Kargo takip numarası <button type="button" class="code" data-copy="${trackingNo(order)}">${trackingNo(order)}${icon('copy', 'icon--sm')}</button></span><span class="tiny muted">Örnek numaradır.</span></p>` : ''}
      ${order.status === 'odeme-bekliyor' ? bankDetails(order) : ''}
      <section class="account-block" aria-labelledby="order-items"><h2 id="order-items">Ürünler</h2>${orderItems(order, { action: review })}</section>
      <div class="order-foot">${orderFacts(order)}${totalRows(order.totals)}</div>
      ${canCancel(order) || canReturn(order) ? html`<div class="order-end">
        ${canCancel(order) ? html`<p>Hazırlık başlamadan siparişinizi iptal edebilirsiniz.</p><button type="button" class="btn btn--danger btn--small" data-cancel-order>Siparişi iptal et</button>` : ''}
        ${canReturn(order) ? html`<p>Üründe sorun mu var, yoksa fikriniz mi değişti?</p><button type="button" class="btn btn--outline btn--small" data-return-order>İade ya da değişim talebi oluştur</button>` : ''}
      </div>` : ''}`,
    mount(root, { signal }) {
      paintOrder(root, order);
      on(root, 'click', '[data-print]', () => window.print(), { signal });
      on(root, 'click', '[data-review]', (event, button) => openReviewForm({ product: getProduct(button.dataset.review), onDone() {} }), { signal });
      on(root, 'click', '[data-reorder]', () => {
        const { added, missing } = reorder(order);
        if (added.length) openCart({ added: added[0] });
        if (missing.length) toast(`${missing.join(', ')} şu anda stokta yok.`, { iconName: 'info' });
      }, { signal });
      on(root, 'click', '[data-cancel-order]', async () => {
        const sure = await confirmAction({ title: 'Siparişi iptal et', text: `${order.no} numaralı siparişiniz iptal edilecek. Bu işlem geri alınamaz.`, confirmLabel: 'İptal et' });
        if (!sure) return;
        setOrderStatus(order.no, 'iptal');
        toast('Siparişiniz iptal edildi.', { iconName: 'info' });
        refresh();
      }, { signal });
      on(root, 'click', '[data-return-order]', () => openReturnForm(order), { signal });
    },
  };
}

const REASONS = ['Beklediğim gibi değil', 'Yanlış ürün geldi', 'Hasarlı ya da hatalı geldi', 'Rengini ya da bedenini değiştirmek istiyorum', 'Artık ihtiyacım yok'];

/** Kişiye özel ürünler yalnızca hatalı ya da hasarlıysa iade edilebilir. */
function openReturnForm(order) {
  const { body } = openOverlay({
    title: 'İade ya da değişim', side: 'center', initialFocus: 'input',
    content: html`<form class="stack">
      <div class="segmented" role="radiogroup" aria-label="Talep türü">${[['iade', 'İade'], ['degisim', 'Değişim']].map(([value, label]) => html`<label><input class="visually-hidden" type="radio" name="kind" value="${value}" ${attrs({ checked: value === 'iade' })}><span>${label}</span></label>`)}</div>
      <fieldset class="field" data-field="items"><legend class="field__label">Hangi ürünler?</legend>
        ${order.items.map((item, index) => checkbox({ name: `item-${index}`, label: html`${item.name}${item.custom ? html`<span class="tiny muted"> Kişiye özel: yalnızca hasarlı ya da hatalıysa</span>` : ''}`, checked: order.items.length === 1 }))}
        <p class="field__note"></p>
      </fieldset>
      ${field({ name: 'reason', label: 'Neden', type: 'select', options: [{ value: '', label: 'Seçin' }, ...REASONS.map((reason) => ({ value: reason, label: reason }))] })}
      ${field({ name: 'detail', label: 'Açıklama', type: 'textarea', rows: 3, optional: true, extra: { maxlength: 300 } })}
      <button type="submit" class="btn btn--block">Talebi gönder</button>
    </form>`,
  });
  const form = $('form', body);
  const chosen = (values) => order.items.filter((item, index) => values[`item-${index}`]);
  bindForm(form, {
    schema: {
      items: [(value, values) => {
        const items = chosen(values);
        if (!items.length) return 'En az bir ürün seçin.';
        return items.some((item) => item.custom) && values.reason && values.reason !== REASONS[2] ? 'Kişiye özel ürünler yalnızca hasarlı ya da hatalı geldiğinde iade edilebilir.' : '';
      }],
      reason: [rules.required('Bir neden seçin.')],
    },
    onSubmit(values) {
      setOrderStatus(order.no, 'iade', { request: { kind: values.kind, reason: values.reason, detail: values.detail.trim(), items: chosen(values).map((item) => item.slug) } });
      closeOverlay();
      toast('Talebinizi aldık.', { iconName: 'check' });
      refresh();
    },
  });
}
