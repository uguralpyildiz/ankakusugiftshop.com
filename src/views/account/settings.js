/** Hesabım: şifre, bildirim tercihleri ve veri silme */
import { html } from '../../lib/html.js';
import { $ } from '../../lib/dom.js';
import { clearAllStores } from '../../lib/storage.js';
import { rules } from '../../lib/validate.js';
import { changePassword, deleteAccount, updateUser } from '../../services/auth.js';
import { refresh } from '../../router.js';
import { confirmAction } from '../../components/confirm.js';
import { bindForm, checkbox, field, setFieldError } from '../../components/form.js';
import { toast } from '../../components/toast.js';

export function settingsSection({ user }) {
  // Demo hesabının başlangıçta şifresi yoktur; mevcut şifre yalnızca belirlenmişse sorulur.
  const hasPassword = Boolean(user.digest);
  return {
    title: 'Hesap ayarları',
    html: html`<h1>Hesap ayarları</h1>
      <section class="account-block" aria-labelledby="password-title"><h2 id="password-title">Şifre</h2>
        <form class="stack account-form" data-password>
          <input class="visually-hidden" type="text" name="username" value="${user.email}" autocomplete="username" tabindex="-1" aria-hidden="true" readonly>
          ${hasPassword ? field({ name: 'current', label: 'Mevcut şifre', type: 'password', extra: { autocomplete: 'current-password' } }) : ''}
          <div class="form-grid">
            ${field({ name: 'next', label: 'Yeni şifre', type: 'password', hint: 'En az 8 karakter, bir harf ve bir rakam.', extra: { autocomplete: 'new-password' } })}
            ${field({ name: 'repeat', label: 'Yeni şifre, tekrar', type: 'password', extra: { autocomplete: 'new-password' } })}
          </div>
          <button type="submit" class="btn">Şifreyi değiştir</button>
        </form>
      </section>
      <section class="account-block" aria-labelledby="notify-title"><h2 id="notify-title">Bildirimler</h2>
        <form class="stack" data-notify>
          ${checkbox({ name: 'newsletter', label: 'Yeni ürün ve indirimleri e-postayla bildir', checked: user.newsletter })}
          ${checkbox({ name: 'sms', label: 'Kargo durumunu SMS ile bildir', checked: user.sms })}
        </form>
      </section>
      <section class="account-block" aria-labelledby="data-title"><h2 id="data-title">Verileriniz</h2>
        <div class="setting"><div><h3>Demo verilerini sıfırla</h3><p class="small muted">Bu tarayıcıdaki sepet, favori, sipariş ve hesapların tamamı silinir; site ilk açıldığı hâline döner.</p></div><button type="button" class="btn btn--outline btn--small" data-reset>Sıfırla</button></div>
        <div class="setting"><div><h3>Hesabımı sil</h3><p class="small muted">Profiliniz ve kayıtlı adresleriniz silinir.</p></div><button type="button" class="btn btn--danger btn--small" data-delete-account>Hesabı sil</button></div>
      </section>`,
    mount(root, { signal }) {
      const form = $('[data-password]', root);
      bindForm(form, {
        signal,
        schema: {
          ...(hasPassword ? { current: [rules.required('Mevcut şifrenizi yazın.')] } : {}),
          next: [rules.required('Yeni şifrenizi yazın.'), rules.password()],
          repeat: [rules.required('Yeni şifreyi tekrar yazın.'), rules.same(() => form.next.value, 'İki şifre aynı değil.')],
        },
        async onSubmit(values) {
          const result = await changePassword({ current: values.current || '', next: values.next });
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast('Şifreniz değişti.', { iconName: 'lock' });
          refresh();
        },
      });
      $('[data-notify]', root).addEventListener('change', (event) => { updateUser({ [event.target.name]: event.target.checked }); toast('Tercihiniz kaydedildi.'); }, { signal });
      $('[data-reset]', root).addEventListener('click', async () => {
        if (!(await confirmAction({ title: 'Demo verilerini sıfırla', text: 'Sepet, favoriler, siparişler ve bu tarayıcıda açılmış hesaplar silinecek. Bu işlem geri alınamaz.', confirmLabel: 'Hepsini sil' }))) return;
        clearAllStores();
        toast('Demo verileri sıfırlandı.', { iconName: 'refresh' });
      }, { signal });
      $('[data-delete-account]', root).addEventListener('click', async () => {
        if (!(await confirmAction({ title: 'Hesabı sil', text: 'Profiliniz ve kayıtlı adresleriniz silinecek. Bu işlem geri alınamaz.', confirmLabel: 'Hesabı sil' }))) return;
        deleteAccount();
        toast('Hesabınız silindi.', { iconName: 'info' });
      }, { signal });
    },
  };
}
