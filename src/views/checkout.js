/**
 * Ödeme sayfası (simülasyon).
 * Kart alanlarının `name` özniteliği yoktur: değerler forma, taslağa ve siparişe hiç girmez.
 * Yalnızca biçim denetimi için okunur, işlem bitince silinir.
 */
import { attrs, html } from '../lib/html.js';
import { $, $$, debounce, mount, on } from '../lib/dom.js';
import { createStore } from '../lib/storage.js';
import { formatArrival, formatPrice } from '../lib/format.js';
import { cardBrand, rules, validate } from '../lib/validate.js';
import { INSTALLMENTS, PAYMENT_METHODS, RULES, SHIPPING_METHODS } from '../data/store-info.js';
import { cartLines, cartTotals, shippingPrice, subscribeCart } from '../services/cart.js';
import { currentUser, listAddresses, saveAddress } from '../services/auth.js';
import { deliveryWindow, makeDays, placeOrder } from '../services/orders.js';
import { navigate } from '../router.js';
import { cardLogo, cardLogos, icon } from '../components/icons.js';
import { bindMasks, checkForm, checkbox, field, readForm, setFieldError } from '../components/form.js';
import { addressFields, addressSchema, bindAddressFields, formatAddress, readAddress } from '../components/address-form.js';
import { lineDetails, lineImage, totalRows } from '../components/cart-line.js';
import { paintPreviews } from '../components/preview.js';
import { openPolicy } from '../components/policy-dialog.js';
import { toast } from '../components/toast.js';

/** Sayfa yenilenirse yazılanlar kaybolmasın. Kart bilgisi bu taslakta yer almaz. */
const draft = createStore('checkout', {});

const SAMPLE_CARD = { number: '4242 4242 4242 4242', holder: 'DENEME KARTI', expiry: '12/30', cvc: '123' };

const step = (number, title, body) => html`<section class="step" aria-labelledby="step-${number}"><h2 class="step__title" id="step-${number}"><span class="step__no">${number}</span>${title}</h2><div class="step__body">${body}</div></section>`;

const option = ({ group, value, checked, disabled, title, note, side = '', panel = '' }) => html`<div class="option">
  <label class="option__head"><input type="radio" name="${group}" value="${value}" ${attrs({ checked, disabled })}><span><strong>${title}</strong>${note ? html`<span class="option__note">${note}</span>` : ''}</span><span class="option__side">${side}</span></label>
  ${panel ? html`<div class="option__panel" data-panel="${value}" ${attrs({ hidden: !checked })}>${panel}</div>` : ''}
</div>`;

const savedAddress = (address, checked) => html`<label class="address-card"><input type="radio" name="addressId" value="${address.id}" ${attrs({ checked })}><span><strong>${address.title}</strong><span class="small">${formatAddress(address)}</span></span></label>`;

function shippingOptions({ city, chosen, totals }) {
  const lines = cartLines();
  return SHIPPING_METHODS.map((method) => {
    const cost = shippingPrice(method.id, totals.subtotal - totals.discount, totals.coupon);
    const { start, end } = deliveryWindow({ prepare: makeDays(lines), city, shipping: method.id });
    const note = city ? `${formatArrival(start, end)} kapınızda` : method.note;
    return option({ group: 'shipping', value: method.id, checked: method.id === chosen, title: method.name, note, side: cost ? formatPrice(cost) : 'Ücretsiz' });
  });
}

const installmentList = (total) => html`<div class="field"><label for="card-installments">Taksit</label><span class="select"><select id="card-installments" data-installments>${INSTALLMENTS.filter((row) => total >= row.min).map((row) => html`<option value="${row.count}">${row.count === 1 ? `Tek çekim, ${formatPrice(total)}` : `${row.count} taksit, ayda ${formatPrice(total / row.count)}`}</option>`)}</select>${icon('chevron-down', 'icon--sm')}</span></div>`;

function cardForm(total) {
  const cell = (id, label, extra, className = '') => html`<div class="field ${className}" data-field="card-${id}"><label for="card-${id}">${label}</label><span class="card-input"><input id="card-${id}" data-card="${id}" ${attrs({ autocomplete: 'off', 'aria-describedby': `card-${id}-note`, ...extra })}>${id === 'number' ? html`<span class="card-input__brand" data-card-brand></span>` : ''}</span><p class="field__note" id="card-${id}-note"></p></div>`;
  return html`<div class="notice">${icon('alert')}<div><strong>Bu bir tanıtım sürümü, gerçek kart bilgisi girmeyin.</strong> Yazdıklarınız hiçbir yere gönderilmez ve kaydedilmez. <button type="button" class="text-btn" data-sample-card>Örnek kartı doldur</button></div></div>
    <div class="form-grid">
      ${cell('number', 'Kart numarası', { inputmode: 'numeric', 'data-mask': 'card', placeholder: '0000 0000 0000 0000', maxlength: 19 }, 'field--wide')}
      ${cell('holder', 'Kart üzerindeki ad', { autocapitalize: 'characters', spellcheck: 'false' }, 'field--wide')}
      ${cell('expiry', 'Son kullanma', { inputmode: 'numeric', 'data-mask': 'expiry', placeholder: 'AA/YY', maxlength: 5 })}
      ${cell('cvc', 'Güvenlik kodu', { inputmode: 'numeric', 'data-mask': 'cvc', placeholder: 'CVC', maxlength: 4 })}
      <div class="field--wide" data-installment-slot>${installmentList(total)}</div>
    </div>`;
}

const summary = (totals) => html`
  <h2 class="summary__title">Siparişiniz <a class="text-btn" href="#/sepet">Düzenle</a></h2>
  <ul class="mini-lines">${totals.lines.map((line) => html`<li><span class="mini-lines__media">${lineImage(line)}<span class="count">${line.quantity}</span></span><div><p>${line.product.name}</p>${lineDetails(line)}</div><strong>${formatPrice(line.total)}</strong></li>`)}</ul>
  ${totals.couponProblem ? html`<p class="small is-error">${totals.couponProblem}</p>` : ''}
  ${totalRows(totals)}`;

/** Hangi alanların zorunlu olduğu, seçilen adrese ve fatura türüne göre değişir. */
const formSchema = (state, address) => ({
  email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
  contactPhone: [rules.required('Telefon numaranızı yazın.'), rules.phone()],
  ...(address ? {} : addressSchema()),
  ...(state.invoiceType === 'kurumsal' ? { company: [rules.required('Firma unvanını yazın.')], taxOffice: [rules.required('Vergi dairesini yazın.')], taxNo: [rules.required('Vergi numarasını yazın.'), rules.taxNumber()] } : {}),
  ...(state.sameAddress ? {} : addressSchema({ prefix: 'inv-', person: false })),
});
const TERMS = { terms: [rules.checked('Devam etmek için sözleşmeleri onaylayın.')] };

export async function checkoutView() {
  const lines = cartLines();
  if (!lines.length) return { redirect: '/sepet' };
  const user = currentUser();
  const saved = listAddresses();
  const values = { shipping: 'standart', payment: 'kart', invoiceType: 'bireysel', sameAddress: true, ...draft.get() };
  const chosen = saved.find((address) => address.id === values.addressId) || saved.find((address) => address.isDefault) || saved[0];
  const useNew = !saved.length || values.addressId === 'yeni';
  const city = useNew ? values.city || '' : chosen.city;
  const totals = cartTotals({ shipping: values.shipping, payment: values.payment });
  const codBlocked = totals.total - totals.codFee > RULES.codLimit;

  return {
    name: 'checkout',
    title: 'Ödeme',
    html: html`<div class="container checkout">
      <div class="page-head"><h1>Ödeme</h1></div>
      <details class="checkout__peek">
        <summary>Sipariş özeti ${icon('chevron-down', 'icon--sm')}<strong data-peek-total>${formatPrice(totals.total)}</strong></summary>
        <div data-peek>${summary(totals)}</div>
      </details>
      <form class="cart__layout" data-checkout novalidate>
        <div class="checkout__main">
          ${step(1, 'İletişim', html`
            ${user ? '' : html`<p class="small">Hesabınız varsa <a class="link" href="#/giris?donus=/odeme">giriş yapın</a>, adresleriniz hazır gelsin. Üye olmadan da devam edebilirsiniz.</p>`}
            <div class="form-grid">
              ${field({ name: 'email', label: 'E-posta', type: 'email', value: values.email || user?.email || '', hint: 'Sipariş ve kargo bilgisini buraya göndeririz.', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
              ${field({ name: 'contactPhone', label: 'Cep telefonu', type: 'tel', value: values.contactPhone || user?.phone || '', extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
            </div>`)}
          ${step(2, 'Teslimat adresi', html`
            ${saved.length ? html`<div class="address-cards" role="radiogroup" aria-label="Kayıtlı adresler">${saved.map((address) => savedAddress(address, !useNew && address === chosen))}<label class="address-card address-card--new"><input type="radio" name="addressId" value="yeni" ${attrs({ checked: useNew })}><span><strong>Başka bir adres</strong><span class="small">Hediye gönderiyorsanız alıcının adresini yazın.</span></span></label></div>` : ''}
            <div class="form-grid" data-new-address ${attrs({ hidden: !useNew })}>${addressFields(values)}${user ? checkbox({ name: 'saveAddress', label: 'Bu adresi hesabıma kaydet', className: 'field--wide', checked: Boolean(values.saveAddress) }) : ''}</div>`)}
          ${step(3, 'Fatura', html`
            <div class="segmented" role="radiogroup" aria-label="Fatura türü">${[['bireysel', 'Bireysel'], ['kurumsal', 'Kurumsal']].map(([id, name]) => html`<label><input class="visually-hidden" type="radio" name="invoiceType" value="${id}" ${attrs({ checked: values.invoiceType === id })}><span>${name}</span></label>`)}</div>
            <div class="form-grid" data-company ${attrs({ hidden: values.invoiceType !== 'kurumsal' })}>
              ${field({ name: 'company', label: 'Firma unvanı', className: 'field--wide', value: values.company || '', extra: { autocomplete: 'organization' } })}
              ${field({ name: 'taxOffice', label: 'Vergi dairesi', value: values.taxOffice || '' })}
              ${field({ name: 'taxNo', label: 'Vergi numarası', value: values.taxNo || '', extra: { inputmode: 'numeric', maxlength: 10 } })}
            </div>
            ${checkbox({ name: 'sameAddress', label: 'Fatura adresim teslimat adresimle aynı', checked: values.sameAddress })}
            <div class="form-grid" data-invoice-address ${attrs({ hidden: values.sameAddress })}>${addressFields({ city: values['inv-city'], district: values['inv-district'], line: values['inv-line'], zip: values['inv-zip'] }, { prefix: 'inv-', person: false })}</div>`)}
          ${step(4, 'Teslimat seçeneği', html`<div class="options" data-shipping>${shippingOptions({ city, chosen: values.shipping, totals })}</div>
            ${field({ name: 'note', label: 'Sipariş notu', optional: true, type: 'textarea', rows: 2, value: values.note || '', hint: 'Baskı, renk ya da teslimatla ilgili eklemek istedikleriniz.', extra: { maxlength: 240 } })}`)}
          ${step(5, 'Ödeme yöntemi', html`<div class="options" data-payment>
            ${PAYMENT_METHODS.map((method) => option({
              group: 'payment', value: method.id, checked: method.id === values.payment && !(method.id === 'kapida' && codBlocked), disabled: method.id === 'kapida' && codBlocked, title: method.name,
              note: method.id === 'kapida' ? (codBlocked ? `${formatPrice(RULES.codLimit)} üzeri siparişlerde kullanılamıyor` : `Teslimatta nakit veya kartla. Hizmet bedeli ${formatPrice(RULES.codFee)}`) : method.id === 'havale' ? method.note : '',
              side: method.id === 'kart' ? cardLogos() : '',
              panel: method.id === 'kart' ? cardForm(totals.total) : method.id === 'havale' ? html`<p class="small">Siparişi onayladığınızda hesap bilgilerini ve açıklamaya yazacağınız numarayı göstereceğiz.</p>` : '',
            }))}</div>`)}
          <div class="checkout__finish">
            ${checkbox({ name: 'terms', label: html`<button type="button" class="link" data-policy="on-bilgilendirme">Ön bilgilendirme formunu</button> ve <button type="button" class="link" data-policy="mesafeli-satis-sozlesmesi">mesafeli satış sözleşmesini</button> okudum, kabul ediyorum.` })}
            <button type="submit" class="btn btn--block" data-pay></button>
            <p class="tiny muted">Bu düğme gerçek bir ödeme başlatmaz; sipariş yalnızca bu tarayıcıda oluşturulur.</p>
          </div>
        </div>
        <aside class="summary" aria-label="Sipariş özeti" data-summary>${summary(totals)}</aside>
      </form>
    </div>`,
    mount: mountCheckout,
  };
}

function mountCheckout(root, { signal }) {
  const form = $('[data-checkout]', root);
  const summaries = $$('[data-summary], [data-peek]', root);
  const submit = $('[data-pay]', root);
  const user = currentUser();
  const saved = listAddresses();
  let placing = false;

  const values = () => readForm(form);
  const picked = (state = values()) => saved.find((address) => address.id === state.addressId) || null;
  const totals = (state = values()) => cartTotals({ shipping: state.shipping, payment: state.payment });

  const findLine = (id) => cartLines().find((line) => line.id === id);
  const refreshTotals = () => {
    const state = values();
    const now = totals(state);
    summaries.forEach((element) => paintPreviews(mount(element, summary(now)), findLine));
    $('[data-peek-total]', root).textContent = formatPrice(now.total);
    const chosen = $('[data-installments]', form).value;
    mount($('[data-installment-slot]', form), installmentList(now.total));
    $('[data-installments]', form).value = $(`[data-installments] option[value="${chosen}"]`, form) ? chosen : '1';
    submit.textContent = state.payment === 'kart' ? `${formatPrice(now.total)} öde` : `Siparişi onayla, ${formatPrice(now.total)}`;
  };
  const refreshShipping = () => {
    const state = values();
    mount($('[data-shipping]', form), html`${shippingOptions({ city: picked(state)?.city || state.city, chosen: state.shipping, totals: totals(state) })}`);
  };
  refreshTotals();

  bindMasks(form, { phone: 'phone', contactPhone: 'phone', taxNo: 'digits', zip: 'digits', 'inv-zip': 'digits', card: 'card', expiry: 'expiry', cvc: 'cvc' }, { signal });
  bindAddressFields(form, { signal, onCity: refreshShipping });

  const saveDraft = debounce(() => { if (!placing) { const { terms, ...rest } = values(); draft.set(rest); } }, 300);
  form.addEventListener('input', saveDraft, { signal });

  // Hatalı alan düzeldiği anda uyarısı kalkar.
  form.addEventListener('input', ({ target: { name } }) => {
    if (!name || !$(`[data-field="${name}"]`, form)?.classList.contains('has-error')) return;
    const state = values();
    setFieldError(form, name, validate(state, { ...formSchema(state, picked(state)), ...TERMS })[name]);
  }, { signal });

  form.addEventListener('change', (event) => {
    const { name, value, checked } = event.target;
    if (name === 'addressId') { $('[data-new-address]', form).hidden = value !== 'yeni'; refreshShipping(); }
    if (name === 'invoiceType') $('[data-company]', form).hidden = value !== 'kurumsal';
    if (name === 'sameAddress') $('[data-invoice-address]', form).hidden = checked;
    if (name === 'shipping' || name === 'payment') refreshTotals();
    if (name === 'payment') $$('[data-panel]', form).forEach((panel) => { panel.hidden = panel.dataset.panel !== value; });
    saveDraft();
  }, { signal });

  /* -------------------------------------------------- kart alanları */
  const cardInputs = () => $$('[data-card]', form);
  const showBrand = () => { mount($('[data-card-brand]', form), cardLogo(cardBrand($('[data-card="number"]', form).value))); };
  on(form, 'input', '[data-card]', (event, input) => { setFieldError(form, `card-${input.dataset.card}`); if (input.dataset.card === 'number') showBrand(); }, { signal });
  on(form, 'click', '[data-sample-card]', () => { cardInputs().forEach((input) => { input.value = SAMPLE_CARD[input.dataset.card]; setFieldError(form, `card-${input.dataset.card}`); }); showBrand(); }, { signal });
  const checkCard = () => {
    const errors = validate(Object.fromEntries(cardInputs().map((input) => [input.dataset.card, input.value])), {
      number: [rules.required('Kart numarasını yazın.'), rules.cardNumber()], holder: [rules.required('Kartın üzerindeki adı yazın.')],
      expiry: [rules.required('Son kullanma tarihini yazın.'), rules.cardExpiry()], cvc: [rules.required('Güvenlik kodunu yazın.'), rules.cvc()],
    });
    cardInputs().forEach((input) => setFieldError(form, `card-${input.dataset.card}`, errors[input.dataset.card]));
    return cardInputs().find((input) => errors[input.dataset.card]) || null;
  };
  const wipeCard = () => cardInputs().forEach((input) => { input.value = ''; });
  signal.addEventListener('abort', wipeCard);

  on(form, 'click', '[data-policy]', (event, button) => openPolicy(button.dataset.policy, { totals: totals(), values: values(), address: picked() }), { signal });

  /* -------------------------------------------------- onay */
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (placing) return;
    const state = values();
    const address = picked(state);
    const fieldsOk = checkForm(form, formSchema(state, address));
    const cardProblem = state.payment === 'kart' ? checkCard() : null;
    const termsOk = checkForm(form, TERMS, { focus: fieldsOk && !cardProblem });
    if (fieldsOk && cardProblem) cardProblem.focus();
    if (!fieldsOk || cardProblem || !termsOk) return;

    placing = true;
    const installments = state.payment === 'kart' ? Number($('[data-installments]', form).value) : 1;
    wipeCard();
    submit.setAttribute('aria-busy', 'true');
    submit.textContent = state.payment === 'kart' ? 'Ödeme onaylanıyor' : 'Sipariş oluşturuluyor';
    await new Promise((resolve) => { setTimeout(resolve, state.payment === 'kart' ? 1500 : 700); });

    const target = address ? { ...address } : readAddress(state);
    if (user && !address && state.saveAddress) saveAddress({ ...target, title: `Adres ${saved.length + 1}` });
    const order = placeOrder({
      contact: { email: state.email.trim(), phone: state.contactPhone },
      address: target,
      invoice: {
        type: state.invoiceType, same: state.sameAddress, address: state.sameAddress ? null : readAddress(state, { prefix: 'inv-', person: false }),
        ...(state.invoiceType === 'kurumsal' ? { company: state.company.trim(), taxOffice: state.taxOffice.trim(), taxNo: state.taxNo } : {}),
      },
      shipping: state.shipping, payment: state.payment, installments, note: state.note.trim(),
    });
    draft.reset();
    navigate(`/siparis-onay/${order.no}`, {}, { replace: true });
  }, { signal });

  // Sepet başka bir sekmede boşaltılırsa ya da değişirse
  subscribeCart(() => {
    if (placing) return;
    if (!cartLines().length) { toast('Sepetiniz boşaldı.', { iconName: 'info' }); navigate('/sepet', {}, { replace: true }); return; }
    refreshShipping();
    refreshTotals();
  }, { signal });
}
