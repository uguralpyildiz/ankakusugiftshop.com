/** Hesabım: kayıtlı adresler */
import { html } from '../../lib/html.js';
import { $, on } from '../../lib/dom.js';
import { rules } from '../../lib/validate.js';
import { deleteAddress, listAddresses, saveAddress } from '../../services/auth.js';
import { refresh } from '../../router.js';
import { addressFields, addressSchema, bindAddressFields, formatAddress, readAddress } from '../../components/address-form.js';
import { confirmAction } from '../../components/confirm.js';
import { bindForm, checkbox, field } from '../../components/form.js';
import { icon } from '../../components/icons.js';
import { closeOverlay, openOverlay } from '../../components/overlay.js';
import { toast } from '../../components/toast.js';

const card = (address) => html`<li class="address-item">
  <h2>${address.title}${address.isDefault ? html`<span class="status status--kargoda">Varsayılan</span>` : ''}</h2>
  <p class="small address-text">${formatAddress(address)}</p>
  <p class="address-item__actions">
    <button type="button" class="text-btn" data-edit="${address.id}">Düzenle</button>
    <button type="button" class="text-btn" data-delete="${address.id}">Sil</button>
    ${address.isDefault ? '' : html`<button type="button" class="text-btn" data-default="${address.id}">Varsayılan yap</button>`}
  </p>
</li>`;

function openAddressForm(address = {}) {
  const isNew = !address.id;
  const { body } = openOverlay({
    title: isNew ? 'Yeni adres' : 'Adresi düzenle', side: 'center', className: 'overlay--form', initialFocus: 'input',
    content: html`<form class="stack">
      ${field({ name: 'title', label: 'Adres başlığı', value: address.title || '', extra: { placeholder: 'Ev, iş, annem…', maxlength: 24 } })}
      <div class="form-grid">${addressFields(address)}</div>
      ${address.isDefault ? '' : checkbox({ name: 'isDefault', label: 'Varsayılan teslimat adresim olsun', checked: !listAddresses().length })}
      <button type="submit" class="btn btn--block">Adresi kaydet</button>
    </form>`,
  });
  const form = $('form', body);
  const lifetime = new AbortController();
  bindAddressFields(form, { signal: lifetime.signal });
  bindForm(form, {
    maskMap: { phone: 'phone', zip: 'digits' },
    schema: { title: [rules.required('Adrese bir başlık verin.')], ...addressSchema() },
    onSubmit(values) {
      saveAddress({ ...readAddress(values), id: address.id, title: values.title.trim(), isDefault: address.isDefault || values.isDefault });
      closeOverlay();
      toast(isNew ? 'Adres eklendi.' : 'Adres güncellendi.', { iconName: 'pin' });
      refresh();
    },
  });
}

export function addressesSection() {
  const addresses = listAddresses();
  return {
    title: 'Adreslerim',
    html: html`<div class="account-title"><h1>Adreslerim</h1><button type="button" class="btn btn--small" data-new>${icon('plus', 'icon--sm')}Yeni adres</button></div>
      ${addresses.length ? html`<ul class="address-list">${addresses.map(card)}</ul>` : html`<p class="muted account-none">Kayıtlı adresiniz yok. Eklediğiniz adresler ödeme sayfasında hazır gelir. Hediye gönderdiğiniz kişilerin adreslerini de buraya ekleyebilirsiniz.</p>`}`,
    mount(root, { signal }) {
      const find = (id) => listAddresses().find((address) => address.id === id);
      on(root, 'click', '[data-new]', () => openAddressForm(), { signal });
      on(root, 'click', '[data-edit]', (event, button) => openAddressForm(find(button.dataset.edit)), { signal });
      on(root, 'click', '[data-default]', (event, button) => { saveAddress({ ...find(button.dataset.default), isDefault: true }); toast('Varsayılan adresiniz değişti.', { iconName: 'pin' }); refresh(); }, { signal });
      on(root, 'click', '[data-delete]', async (event, button) => {
        const address = find(button.dataset.delete);
        if (!(await confirmAction({ title: 'Adresi sil', text: `“${address.title}” adresi hesabınızdan silinecek.`, confirmLabel: 'Sil' }))) return;
        deleteAddress(address.id);
        toast('Adres silindi.', { iconName: 'trash' });
        refresh();
      }, { signal });
    },
  };
}
