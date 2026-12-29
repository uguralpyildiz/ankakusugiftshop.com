/** Giriş, üyelik ve şifre yenileme ekranları. Demo üyelik için bkz. services/auth.js */
import { html } from '../lib/html.js';
import { $, mount } from '../lib/dom.js';
import { rules } from '../lib/validate.js';
import { currentUser, hasAccount, login, loginDemo, register, resetPassword } from '../services/auth.js';
import { link, navigate } from '../router.js';
import { bindForm, checkbox, field, setFieldError } from '../components/form.js';
import { notice } from '../components/ui.js';
import { toast } from '../components/toast.js';

/** Girişten sonra dönülecek sayfa; yalnızca site içi adres kabul edilir. */
const returnPath = ({ donus = '' }) => (/^\/[a-z0-9/-]*$/i.test(donus) ? donus : '/hesabim');

const layout = (content) => html`<div class="auth">
  <div class="auth__form">${content}</div>
  <div class="auth__media"><img src="assets/img/banner/atolye.webp" srcset="assets/img/banner/atolye-s.webp 700w, assets/img/banner/atolye.webp 1400w" sizes="(max-width: 860px) 100vw, 50vw" width="1400" height="1500" alt="Ahşap kaide üzerinde altın rengi anka kuşu biblosu ve zümrüt vazo"></div>
</div>`;

const emailField = (value = '') => field({ name: 'email', label: 'E-posta', type: 'email', value, extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } });
const emailRules = [rules.required('E-posta adresinizi yazın.'), rules.email()];
const newPassword = (name, label) => field({ name, label, type: 'password', hint: 'En az 8 karakter, bir harf ve bir rakam.', extra: { autocomplete: 'new-password' } });

/* ------------------------------------------------------------------ giriş */
export async function loginView({ query }) {
  const target = returnPath(query);
  if (currentUser()) return { redirect: target };
  return {
    name: 'auth',
    title: 'Giriş yap',
    html: layout(html`
      <h1>Giriş yapın</h1>
      <p class="auth__lead">Hesabınız yok mu? <a class="link" href="${link('/uye-ol', { donus: query.donus })}">Üye olun</a></p>
      <div data-problem></div>
      <form class="stack" data-login>
        ${emailField()}
        ${field({ name: 'password', label: 'Şifre', type: 'password', extra: { autocomplete: 'current-password' } })}
        <p class="auth__forgot"><a class="text-btn" href="#/sifremi-unuttum">Şifremi unuttum</a></p>
        <button type="submit" class="btn btn--block">Giriş yap</button>
      </form>
      <div class="auth__demo">
        <h2>Önce bir göz atın</h2>
        <p>Siparişleri ve adresleri hazır örnek bir üyelikle hesap sayfalarını gezebilirsiniz. Şifre gerekmez.</p>
        <button type="button" class="btn btn--outline btn--block" data-demo>Demo hesapla gir</button>
      </div>`),
    mount(root, { signal }) {
      const enter = (user) => { toast(`Hoş geldiniz ${user.firstName}.`, { iconName: 'user' }); navigate(target); };
      bindForm($('[data-login]', root), {
        signal,
        schema: { email: emailRules, password: [rules.required('Şifrenizi yazın.')] },
        async onSubmit(values, form) {
          const result = await login(values);
          if (result.ok) { enter(result.user); return; }
          mount($('[data-problem]', root), notice(result.message, { type: 'error' }));
          form.password.value = '';
          form.password.focus();
        },
      });
      $('[data-demo]', root).addEventListener('click', () => enter(loginDemo()), { signal });
    },
  };
}

/* ------------------------------------------------------------------ üyelik */
export async function registerView({ query }) {
  const target = returnPath(query);
  if (currentUser()) return { redirect: target };
  return {
    name: 'auth',
    title: 'Üye ol',
    html: layout(html`
      <h1>Üye olun</h1>
      <p class="auth__lead">Zaten üye misiniz? <a class="link" href="${link('/giris', { donus: query.donus })}">Giriş yapın</a></p>
      <form class="stack" data-register>
        <div class="form-grid">
          ${field({ name: 'firstName', label: 'Ad', extra: { autocomplete: 'given-name' } })}
          ${field({ name: 'lastName', label: 'Soyad', extra: { autocomplete: 'family-name' } })}
        </div>
        ${emailField()}
        ${field({ name: 'phone', label: 'Cep telefonu', type: 'tel', optional: true, extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
        ${newPassword('password', 'Şifre')}
        ${checkbox({ name: 'terms', label: html`<a class="link" href="#/uyelik-sozlesmesi">Üyelik sözleşmesini</a> ve <a class="link" href="#/kvkk">aydınlatma metnini</a> okudum, kabul ediyorum.` })}
        ${checkbox({ name: 'newsletter', label: 'Yeni ürün ve indirimleri e-postayla almak istiyorum.' })}
        <button type="submit" class="btn btn--block">Üye ol</button>
        <p class="tiny muted">Tanıtım sürümünde hesabınız yalnızca bu tarayıcıda tutulur. Başka yerde kullandığınız bir şifreyi yazmayın.</p>
      </form>`),
    mount(root, { signal }) {
      bindForm($('[data-register]', root), {
        signal,
        maskMap: { phone: 'phone' },
        schema: {
          firstName: [rules.required('Adınızı yazın.')],
          lastName: [rules.required('Soyadınızı yazın.')],
          email: emailRules,
          phone: [(value) => (value ? rules.phone()(value) : '')],
          password: [rules.required('Bir şifre belirleyin.'), rules.password()],
          terms: [rules.checked('Üye olmak için sözleşmeyi onaylayın.')],
        },
        async onSubmit(values, form) {
          const result = await register(values);
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast(`Hoş geldiniz ${result.user.firstName}. Üyeliğiniz hazır.`, { iconName: 'user' });
          navigate(target);
        },
      });
    },
  };
}

/* ------------------------------------------------------------------ şifre yenileme */
const forgotStart = () => html`
  <h1>Şifrenizi yenileyin</h1>
  <p class="auth__lead">Üye olurken kullandığınız e-postayı yazın, yenileme bağlantısını gönderelim.</p>
  <form class="stack" data-forgot>
    ${emailField()}
    <button type="submit" class="btn btn--block">Bağlantı gönder</button>
    <p><a class="text-btn" href="#/giris">Giriş sayfasına dön</a></p>
  </form>`;

const forgotSent = (email) => html`
  <h1>E-postanıza bakın</h1>
  <p class="auth__lead"><strong>${email}</strong> adresine kayıtlı bir hesap varsa yenileme bağlantısını gönderdik. Birkaç dakika içinde gelmezse gereksiz klasörünü kontrol edin.</p>
  ${notice(html`Tanıtım sürümünde e-posta gönderilmez. <button type="button" class="text-btn" data-continue>Bağlantıya tıklanmış gibi devam et</button>`)}
  <p><a class="text-btn" href="#/giris">Giriş sayfasına dön</a></p>`;

const forgotReset = () => html`
  <h1>Yeni şifrenizi belirleyin</h1>
  <form class="stack" data-reset>
    ${newPassword('password', 'Yeni şifre')}
    ${field({ name: 'repeat', label: 'Yeni şifre, tekrar', type: 'password', extra: { autocomplete: 'new-password' } })}
    <button type="submit" class="btn btn--block">Şifreyi kaydet</button>
  </form>`;

export async function forgotView() {
  return {
    name: 'auth',
    title: 'Şifremi unuttum',
    html: layout(forgotStart()),
    mount(root, { signal }) {
      const box = $('.auth__form', root);
      const show = (content) => { mount(box, content); const heading = $('h1', box); heading.tabIndex = -1; heading.focus(); };
      bindForm($('[data-forgot]', box), {
        signal,
        schema: { email: emailRules },
        onSubmit({ email }) {
          show(forgotSent(email.trim()));
          $('[data-continue]', box).addEventListener('click', () => {
            if (!hasAccount(email)) { show(html`<h1>Bu e-postayla hesap yok</h1><p class="auth__lead">Bu tarayıcıda ${email.trim()} adresiyle açılmış bir üyelik bulamadık.</p><a class="btn btn--block" href="#/uye-ol">Üye ol</a>`); return; }
            show(forgotReset());
            const form = $('[data-reset]', box);
            bindForm(form, {
              signal,
              schema: { password: [rules.required('Yeni şifrenizi yazın.'), rules.password()], repeat: [rules.required('Şifreyi tekrar yazın.'), rules.same(() => form.password.value, 'İki şifre aynı değil.')] },
              async onSubmit({ password }) {
                await resetPassword(email, password);
                toast('Şifreniz değişti. Yeni şifrenizle giriş yapabilirsiniz.', { iconName: 'lock' });
                navigate('/giris');
              },
            });
          });
        },
      });
    },
  };
}
