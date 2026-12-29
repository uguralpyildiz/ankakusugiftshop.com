/** Hesabım: profil bilgileri */
import { html } from '../../lib/html.js';
import { $ } from '../../lib/dom.js';
import { rules } from '../../lib/validate.js';
import { updateUser } from '../../services/auth.js';
import { refresh } from '../../router.js';
import { bindForm, field, setFieldError } from '../../components/form.js';
import { toast } from '../../components/toast.js';

const today = () => new Date().toISOString().slice(0, 10);

export function profileSection({ user }) {
  return {
    title: 'Profil bilgilerim',
    html: html`<h1>Profil bilgilerim</h1>
      <form class="stack account-form" data-profile>
        <div class="form-grid">
          ${field({ name: 'firstName', label: 'Ad', value: user.firstName, extra: { autocomplete: 'given-name' } })}
          ${field({ name: 'lastName', label: 'Soyad', value: user.lastName, extra: { autocomplete: 'family-name' } })}
          ${field({ name: 'email', label: 'E-posta', type: 'email', value: user.email, className: 'field--wide', hint: 'Girişte ve sipariş bildirimlerinde kullanılır.', extra: { autocomplete: 'email' } })}
          ${field({ name: 'phone', label: 'Cep telefonu', type: 'tel', value: user.phone || '', optional: true, extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
          ${field({ name: 'birthday', label: 'Doğum tarihi', type: 'date', value: user.birthday || '', optional: true, hint: 'Doğum gününüzde size özel kupon gönderelim.', extra: { max: today(), autocomplete: 'bday' } })}
        </div>
        <button type="submit" class="btn">Değişiklikleri kaydet</button>
      </form>`,
    mount(root, { signal }) {
      bindForm($('[data-profile]', root), {
        signal,
        maskMap: { phone: 'phone' },
        schema: {
          firstName: [rules.required('Adınızı yazın.')],
          lastName: [rules.required('Soyadınızı yazın.')],
          email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
          phone: [(value) => (value ? rules.phone()(value) : '')],
          birthday: [(value) => (value && value > today() ? 'Doğum tarihi bugünden sonra olamaz.' : '')],
        },
        onSubmit(values, form) {
          const result = updateUser({ firstName: values.firstName.trim(), lastName: values.lastName.trim(), email: values.email, phone: values.phone, birthday: values.birthday });
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast('Bilgileriniz kaydedildi.', { iconName: 'check' });
          refresh();
        },
      });
    },
  };
}
