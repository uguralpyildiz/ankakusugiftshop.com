/** Duyuru şeridi, üst bölüm, kategori menüsü ve mobil menü. */
import { html } from '../lib/html.js';
import { $, $$, mount } from '../lib/dom.js';
import { CATEGORIES } from '../data/taxonomy.js';
import { STORE } from '../data/store-info.js';
import { countIn } from '../services/catalog.js';
import { cartCount, subscribeCart } from '../services/cart.js';
import { favoriteCount, subscribeFavorites } from '../services/favorites.js';
import { currentUser, subscribeSession } from '../services/auth.js';
import { onRoute } from '../router.js';
import { icon } from './icons.js';
import { logo } from './brand.js';
import { openSearch } from './search.js';
import { openCart } from './cart-drawer.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { whatsappLink } from '../services/share.js';

const NAV = [
  { label: 'Ana sayfa', path: '/' },
  { label: 'Mağaza', path: '/magaza' },
  { label: 'Kategoriler', menu: true, match: /^\/kategori\/(?!kisiye-ozel)/ },
  { label: 'Kişiye özel', path: '/kategori/kisiye-ozel', match: /^\/kategori\/kisiye-ozel/ },
  { label: 'Hakkımızda', path: '/hakkimizda' },
  { label: 'İletişim', path: '/iletisim' },
];

const badge = (count, always = false) => html`<span class="count" ${count || always ? '' : 'hidden'}>${count}</span>`;

const megaMenu = () => html`<div class="mega" id="mega" hidden>
  <div class="container mega__inner">
    ${CATEGORIES.map((category) => html`<div class="mega__col">
      <a class="mega__title" href="#/kategori/${category.id}">
        <img src="assets/img/${category.image}-s.webp" width="500" height="650" alt="" loading="lazy">
        <span>${category.name}</span>
      </a>
      <ul>
        ${category.subs.map((sub) => html`<li><a href="#/kategori/${category.id}/${sub.id}">${sub.name}</a></li>`)}
        ${category.virtual ? CATEGORIES.filter((entry) => !entry.virtual).map((entry) => html`<li><a href="#/kategori/${category.id}/${entry.id}">${entry.short}</a></li>`) : ''}
        <li><a class="mega__all" href="#/kategori/${category.id}">Tümü (${countIn(category.id)})</a></li>
      </ul>
    </div>`)}
  </div>
</div>`;

const template = () => html`
  <div class="announcement on-dark"><p>${icon('truck')}<span>Türkiye’nin Her Yerine Hızlı ve Güvenli Teslimat</span></p></div>
  <header class="header">
    <div class="header__bar">
      <div class="container header__row">
        <button type="button" class="icon-btn header__menu" data-open-menu aria-label="Menüyü aç">${icon('menu')}</button>
        ${logo({ className: 'header__logo' })}
        <nav class="nav" aria-label="Ana menü"><ul>
          ${NAV.map((item) => html`<li>${item.menu
            ? html`<button type="button" class="nav__link" data-mega aria-expanded="false" aria-controls="mega">${item.label}${icon('chevron-down', 'nav__caret')}</button>`
            : html`<a class="nav__link" href="#${item.path}">${item.label}</a>`}</li>`)}
        </ul></nav>
        <div class="header__tools">
          <button type="button" class="icon-btn" data-open-search aria-label="Ara">${icon('search')}</button>
          <a class="icon-btn header__account" href="#/hesabim" aria-label="Hesabım">${icon('user')}</a>
          <a class="icon-btn header__favs" href="#/favoriler" aria-label="Favorilerim">${icon('heart')}<span data-fav-count></span></a>
          <button type="button" class="icon-btn" data-open-cart aria-label="Sepetim">${icon('bag')}<span data-cart-count></span></button>
        </div>
      </div>
    </div>
    ${megaMenu()}
  </header>`;

function mobileMenu() {
  const user = currentUser();
  openOverlay({
    title: 'Menü', side: 'left', className: 'menu',
    content: html`
      <nav aria-label="Mobil menü">
        <ul class="menu__cats">
          ${CATEGORIES.map((category) => html`<li>
            <details name="menu"><summary><img src="assets/img/${category.image}-s.webp" width="500" height="650" alt=""><span>${category.name}</span>${icon('chevron-down', 'icon--sm')}</summary>
              <ul>
                <li><a href="#/kategori/${category.id}">Tümünü gör</a></li>
                ${(category.virtual ? CATEGORIES.filter((entry) => !entry.virtual) : category.subs).map((sub) => html`<li><a href="#/kategori/${category.id}/${sub.id}">${sub.short || sub.name}</a></li>`)}
              </ul>
            </details></li>`)}
        </ul>
        <ul class="menu__links">
          <li><a href="#/magaza">Bütün ürünler</a></li>
          <li><a href="${user ? '#/hesabim' : '#/giris'}">${user ? `Hesabım (${user.firstName})` : 'Giriş yap ya da üye ol'}</a></li>
          <li><a href="#/favoriler">Favorilerim</a></li>
          <li><a href="#/hesabim/siparisler">Siparişlerim</a></li>
          <li><a href="#/hakkimizda">Hakkımızda</a></li>
          <li><a href="#/sss">Sıkça sorulan sorular</a></li>
          <li><a href="#/iletisim">İletişim</a></li>
        </ul>
      </nav>
      <div class="menu__contact">
        <a href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp’tan yazın</a>
        <a href="${STORE.instagram.url}" target="_blank" rel="noopener">${icon('instagram')}@${STORE.instagram.handle}</a>
      </div>`,
  }).body.addEventListener('click', (event) => { if (event.target.closest('a[href^="#/"]')) closeOverlay(); });
}

function bindMega(root) {
  const button = $('[data-mega]', root);
  const panel = $('#mega', root);
  const header = $('.header', root);
  let timer = 0;
  let openedAt = 0;
  const open = () => { clearTimeout(timer); if (!panel.hidden) return; panel.hidden = false; openedAt = Date.now(); panel.getBoundingClientRect(); header.classList.add('is-mega'); button.setAttribute('aria-expanded', 'true'); };
  const close = () => { clearTimeout(timer); if (panel.hidden) return; header.classList.remove('is-mega'); button.setAttribute('aria-expanded', 'false'); panel.hidden = true; };
  const later = (action, wait) => { clearTimeout(timer); timer = setTimeout(action, wait); };

  const hover = window.matchMedia('(hover: hover)');
  button.addEventListener('pointerenter', (event) => { if (hover.matches && event.pointerType === 'mouse') later(open, 90); });
  button.addEventListener('pointerleave', () => later(close, 220));
  panel.addEventListener('pointerenter', () => clearTimeout(timer));
  panel.addEventListener('pointerleave', () => later(close, 180));
  // Üzerine gelince açılan menü, hemen ardından gelen tıklamayla kapanmasın.
  button.addEventListener('click', () => { if (panel.hidden) open(); else if (Date.now() - openedAt > 400) close(); });
  panel.addEventListener('click', (event) => { if (event.target.closest('a')) close(); });
  header.addEventListener('focusout', (event) => { if (!panel.hidden && event.relatedTarget && !panel.contains(event.relatedTarget) && event.relatedTarget !== button) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { close(); button.focus(); } });
  document.addEventListener('pointerdown', (event) => { if (!panel.hidden && !header.contains(event.target)) close(); });
  onRoute(close);
}

export function mountHeader(root) {
  mount(root, template());
  const header = $('.header', root);

  $('[data-open-menu]', root).addEventListener('click', mobileMenu);
  $('[data-open-search]', root).addEventListener('click', () => openSearch());
  $('[data-open-cart]', root).addEventListener('click', () => openCart());
  bindMega(root);

  const counts = () => {
    const cart = cartCount();
    const favorites = favoriteCount();
    mount($('[data-cart-count]', root), badge(cart, true));
    mount($('[data-fav-count]', root), badge(favorites));
    $('[data-open-cart]', root).setAttribute('aria-label', `Sepetim, ${cart} ürün`);
    $('.header__favs', root).setAttribute('aria-label', `Favorilerim, ${favorites} ürün`);
  };
  const account = () => {
    const user = currentUser();
    const anchor = $('.header__account', root);
    anchor.href = user ? '#/hesabim' : '#/giris';
    anchor.setAttribute('aria-label', user ? `Hesabım, ${user.firstName}` : 'Giriş yap');
    anchor.classList.toggle('is-signed', Boolean(user));
  };
  counts();
  account();
  subscribeCart(() => {
    counts();
    const element = $('[data-cart-count] .count', root);
    element.classList.remove('is-bumped');
    requestAnimationFrame(() => element.classList.add('is-bumped'));
  });
  subscribeFavorites(counts);
  subscribeSession(account);

  onRoute(({ path }) => {
    $$('.nav__link', root).forEach((element, index) => {
      const item = NAV[index];
      const current = item.match ? item.match.test(path) : item.path === path;
      element.classList.toggle('is-current', current);
      if (current && item.path) element.setAttribute('aria-current', 'page'); else element.removeAttribute('aria-current');
    });
  });

  const sentinel = document.createElement('div');
  sentinel.className = 'header-sentinel';
  root.before(sentinel);
  new IntersectionObserver(([entry]) => header.classList.toggle('is-stuck', !entry.isIntersecting)).observe(sentinel);

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { event.preventDefault(); openSearch(); }
  });
}
