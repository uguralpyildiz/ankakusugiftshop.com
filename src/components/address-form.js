/** Adres alanları: ödeme sayfası ve hesabım bölümü aynı formu kullanır. */
import { html } from '../lib/html.js';
import { $, on } from '../lib/dom.js';
import { rules } from '../lib/validate.js';
import { CITIES, DISTRICTS } from '../data/cities.js';
import { field } from './form.js';

let counter = 0;

/** `prefix`, aynı sayfada iki adres formu (teslimat ve fatura) olabilsin diye kullanılır. */
export function addressFields(address = {}, { prefix = '', person = true } = {}) {
  counter += 1;
  const listId = `districts-${counter}`;
  const name = (key) => `${prefix}${key}`;
  return html`
    ${person ? html`
      ${field({ name: name('name'), label: 'Ad soyad', value: address.name || '', extra: { autocomplete: 'name' } })}
      ${field({ name: name('phone'), label: 'Cep telefonu', type: 'tel', value: address.phone || '', extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}` : ''}
    ${field({ name: name('city'), label: 'İl', type: 'select', value: address.city || '', options: [{ value: '', label: 'İl seçin' }, ...CITIES.map((city) => ({ value: city.name, label: city.name }))], extra: { autocomplete: 'address-level1', 'data-city-for': listId } })}
    <div>${field({ name: name('district'), label: 'İlçe', value: address.district || '', extra: { autocomplete: 'address-level2', list: listId } })}
      <datalist id="${listId}">${(DISTRICTS[address.city] || []).map((district) => html`<option value="${district}"></option>`)}</datalist></div>
    ${field({ name: name('line'), label: 'Açık adres', type: 'textarea', rows: 3, className: 'field--wide', value: address.line || '', hint: 'Mahalle, cadde ya da sokak, bina ve daire numarası', extra: { autocomplete: 'street-address', maxlength: 240 } })}
    ${field({ name: name('zip'), label: 'Posta kodu', optional: true, value: address.zip || '', extra: { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 5 } })}`;
}

export const addressSchema = ({ prefix = '', person = true } = {}) => ({
  ...(person ? {
    [`${prefix}name`]: [rules.required('Teslim alacak kişinin adını ve soyadını yazın.'), (value) => (value.trim().includes(' ') ? '' : 'Soyadı da ekleyin.')],
    [`${prefix}phone`]: [rules.required('Kargo görevlisinin arayabileceği bir numara yazın.'), rules.phone()],
  } : {}),
  [`${prefix}city`]: [rules.required('İl seçin.')],
  [`${prefix}district`]: [rules.required('İlçeyi yazın.')],
  [`${prefix}line`]: [rules.required('Açık adresi yazın.'), rules.minLength(12, 'Mahalle, sokak ve bina numarasını ekleyin.')],
});

export function readAddress(values, { prefix = '', person = true } = {}) {
  const pick = (key) => String(values[prefix + key] ?? '').trim();
  return { ...(person ? { name: pick('name'), phone: pick('phone') } : {}), city: pick('city'), district: pick('district'), line: pick('line'), zip: pick('zip') };
}

/** İl değişince ilçe önerilerini yeniler. */
export function bindAddressFields(root, { signal, onCity } = {}) {
  on(root, 'change', '[data-city-for]', (event, select) => {
    $(`#${select.dataset.cityFor}`, root).innerHTML = (DISTRICTS[select.value] || []).map((district) => `<option value="${district}"></option>`).join('');
    onCity?.(select.value, select);
  }, { signal });
}

export const formatAddress = (address) => html`${address.name ? html`<strong>${address.name}</strong><br>` : ''}${address.line}<br>${address.zip ? `${address.zip} ` : ''}${address.district}, ${address.city}${address.phone ? html`<br>${address.phone}` : ''}`;
