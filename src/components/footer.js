/** Bülten, alt bölüm ve yüzen düğmeler. */
import { html } from '../lib/html.js';
import { $, mount, scrollStyle } from '../lib/dom.js';
import { rules } from '../lib/validate.js';
import { STORE } from '../data/store-info.js';
import { CATEGORIES } from '../data/taxonomy.js';
import { whatsappLink } from '../services/share.js';
import { bindForm, field } from './form.js';
import { logo } from './brand.js';
import { cardLogos, icon } from './icons.js';

const GROUPS = [
  { title: 'Kategoriler', links: CATEGORIES.map((category) => [category.name, `/kategori/${category.id}`]) },
  { title: 'Yardım konuları', links: [['Kargo ve teslimat', '/kargo-teslimat'], ['İade ve değişim', '/iade-degisim'], ['Sıkça sorulan sorular', '/sss'], ['Sipariş takibi', '/siparis-takip'], ['Üyelik', '/uye-ol'], ['Blog', '/blog']] },
  { title: 'Kurumsal', links: [['Hakkımızda', '/hakkimizda'], ['Kullanım koşulları', '/kullanim-kosullari'], ['Üyelik sözleşmesi', '/uyelik-sozlesmesi'], ['Kişisel verilerin korunması', '/kvkk'], ['Gizlilik politikası', '/gizlilik-politikasi'], ['Çerez politikası', '/cerez-politikasi']] },
];

export const newsletter = () => html`<section class="newsletter on-dark" aria-labelledby="newsletter-title">
  <img class="newsletter__img" src="assets/img/banner/bulten.webp" srcset="assets/img/banner/bulten-s.webp 900w, assets/img/banner/bulten.webp 1800w" sizes="(max-width: 860px) 100vw, 50vw" width="1800" height="1100" alt="Kurdeleyle bağlanmış hediye kutuları" loading="lazy">
  <div class="newsletter__body">
    <h2 id="newsletter-title">Yeni ürünler önce size gelsin</h2>
    <p>Ayda en fazla iki e-posta. İlk alışverişinizde kullanabileceğiniz %10 indirim kodunu hemen gösteriyoruz.</p>
    <form class="newsletter__form">
      ${field({ name: 'email', label: 'E-posta adresiniz', type: 'email', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      <button type="submit" class="btn btn--gold">Kaydol</button>
    </form>
    <p class="tiny newsletter__legal">Kaydolarak <a class="link" href="#/kvkk">aydınlatma metnini</a> okuduğunuzu kabul edersiniz. İstediğiniz zaman çıkabilirsiniz.</p>
  </div>
</section>`;

export function bindNewsletter(root, { signal }) {
  const form = $('.newsletter__form', root);
  if (!form) return;
  bindForm(form, {
    signal,
    schema: { email: rules.email() },
    onSubmit() {
      mount(form, html`<div class="newsletter__done" role="status">${icon('check')}<p>Kaydınız alındı. İlk alışverişinizde sepette <button type="button" class="code" data-copy="HOSGELDIN10">HOSGELDIN10 ${icon('copy', 'icon--sm')}</button> kodunu kullanın.</p></div>`);
      $('[data-copy]', form).focus();
    },
  });
}

const template = () => html`<div class="container">
  <div class="footer__top">
    <div class="footer__brand">
      ${logo({ className: 'footer__logo' })}
      <p>Kendi atölyemizde bastığımız 3D ürünler, isme özel hediyeler, mumlar ve dekoratif parçalar.</p>
      <ul class="footer__contact">
        <li>${icon('phone', 'icon--sm')}<span>${STORE.phone}</span></li>
        <li>${icon('mail', 'icon--sm')}<span>${STORE.email}</span></li>
        <li>${icon('clock', 'icon--sm')}<span>${STORE.hours}</span></li>
      </ul>
      <div class="footer__social">
        <a class="round-btn" href="${STORE.instagram.url}" target="_blank" rel="noopener" aria-label="Instagram: ${STORE.instagram.handle}">${icon('instagram', 'icon--sm')}</a>
        <a class="round-btn" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('whatsapp', 'icon--sm')}</a>
      </div>
    </div>
    ${GROUPS.map((group) => html`<details class="footer__group" open>
      <summary><h2>${group.title}</h2>${icon('chevron-down', 'icon--sm')}</summary>
      <ul>${group.links.map(([label, path]) => html`<li><a href="#${path}">${label}</a></li>`)}</ul>
    </details>`)}
  </div>
  <div class="footer__pay">
    <p>${icon('lock', 'icon--sm')}<span>Ödeme bilgileriniz SSL ile şifrelenir, kart ödemeleri 3D Secure ile onaylanır.</span></p>
    ${cardLogos()}
  </div>
  <div class="footer__legal">
    <p>© ${new Date().getFullYear()} ${STORE.name}</p>
    <p>Bu site tanıtım sürümüdür; gerçek sipariş ve ödeme alınmaz.</p>
  </div>
</div>`;

export function mountFooter(root) {
  mount(root, template());
  // Dar ekranda bağlantı grupları kapalı başlar.
  const narrow = window.matchMedia('(max-width: 43.75rem)');
  const apply = () => root.querySelectorAll('.footer__group').forEach((group) => { group.open = !narrow.matches; });
  narrow.addEventListener('change', apply);
  root.addEventListener('click', (event) => { if (event.target.closest('summary') && !narrow.matches) event.preventDefault(); });
  apply();
}

export function mountFloating(root) {
  mount(root, html`
    <a class="floating__wa" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener" aria-label="WhatsApp’tan yazın">${icon('whatsapp')}</a>
    <button type="button" class="floating__top" aria-label="Sayfanın başına dön" hidden>${icon('arrow-up', 'icon--sm')}</button>`);
  const top = $('.floating__top', root);
  top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollStyle() }));
  let shown = false;
  window.addEventListener('scroll', () => {
    const next = window.scrollY > 900;
    if (next !== shown) { shown = next; top.hidden = !next; }
  }, { passive: true });
}
