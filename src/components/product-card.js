/** Ürün kartı: ızgara, liste ve yatay şerit görünümlerinin ortak parçası. */
import { attrs, cx, html } from '../lib/html.js';
import { $, on, scrollStyle } from '../lib/dom.js';
import { getProduct, imagePath, unitPrice } from '../services/catalog.js';
import { isFavorite, toggleFavorite } from '../services/favorites.js';
import { addToCart } from '../services/cart.js';
import { navigate } from '../router.js';
import { icon } from './icons.js';
import { picture, price, rating, swatch } from './ui.js';
import { toast } from './toast.js';
import { openCart } from './cart-drawer.js';

const firstAvailable = (product) => product.variants.find((variant) => variant.stock > 0) || product.variants[0];

/** Sepete doğrudan eklenebilir mi, yoksa önce seçim ya da yazı mı gerekiyor? */
export function needsChoice(product) {
  if (product.personalization?.required) return 'Kişiselleştir';
  if (product.minQuantity) return 'İncele';
  if ((product.options || []).some((option) => option.selected === null)) return 'Beden seç';
  return '';
}

export const defaultOptions = (product) => Object.fromEntries((product.options || []).filter((option) => option.selected !== null).map((option) => [option.name, option.values[option.selected].label]));

export function favoriteButton(product, className = 'card__fav') {
  const active = isFavorite(product.slug);
  return html`<button type="button" class="fav ${className}" data-favorite="${product.slug}" aria-pressed="${String(active)}" aria-label="${product.name}: favorilere ekle">${icon('heart')}${icon('heart-filled')}</button>`;
}

export function productCard(product, { eager = false, sizes } = {}) {
  const variant = firstAvailable(product);
  const base = unitPrice(product, defaultOptions(product));
  const choice = needsChoice(product);
  const href = `#/urun/${product.slug}`;
  const colors = product.variants.filter((entry) => entry.swatch.length);
  return html`<article class="card" data-card="${product.slug}" data-variant="${variant.key}">
    <div class="card__media">
      <a class="card__link" href="${href}" tabindex="-1" aria-hidden="true">
        ${picture(`urun/${product.slug}/${variant.key}`, { className: 'card__img', eager, sizes })}
        ${product.extra.includes('2') ? html`<img class="card__img card__img--alt" src="${imagePath(product.slug, '2', true)}" width="560" height="700" alt="" loading="lazy" decoding="async">` : ''}
      </a>
      <div class="card__badges">
        ${product.discount ? html`<span class="badge badge--sale">%${product.discount}</span>` : ''}
        ${!product.inStock ? html`<span class="badge">Tükendi</span>` : product.isNew ? html`<span class="badge badge--new">Yeni</span>` : ''}
      </div>
      ${favoriteButton(product)}
      ${!product.inStock ? '' : choice
        ? html`<a class="card__action" href="${href}">${choice}</a>`
        : html`<button type="button" class="card__action" data-quick-add="${product.slug}">${icon('bag', 'icon--sm')}<span>Sepete ekle</span></button>`}
    </div>
    <div class="card__body">
      <h3 class="card__name"><a href="${href}">${product.name}</a></h3>
      <p class="card__summary">${product.summary}</p>
      ${rating(product)}
      ${price({ ...base, discount: product.discount })}
      ${colors.length > 1 ? html`<div class="card__colors">${colors.slice(0, 5).map((entry) => html`<button type="button" class="card__color" data-card-variant="${entry.key}" aria-label="${entry.label}" title="${entry.label}" ${attrs({ 'aria-pressed': String(entry.key === variant.key) })}>${swatch(entry)}</button>`)}${colors.length > 5 ? html`<span class="tiny muted">+${colors.length - 5}</span>` : ''}</div>` : ''}
    </div>
  </article>`;
}

export const productGrid = (products, { className = '', eagerCount = 0, sizes } = {}) => html`<div class="${cx('grid', products.length === 4 && 'grid--four', className)}">${products.map((product, index) => productCard(product, { eager: index < eagerCount, sizes }))}</div>`;

/** Yatay kaydırmalı ürün şeridi */
export function productRail(products, { id, label }) {
  return html`<div class="rail" data-rail>
    <div class="rail__track" id="${id}" tabindex="0" role="group" aria-label="${label}">${products.map((product) => productCard(product))}</div>
  </div>`;
}

export function quickAdd(slug, variantKey) {
  const product = getProduct(slug);
  const result = addToCart({ slug, variant: variantKey || firstAvailable(product).key, options: defaultOptions(product) });
  if (!result.ok) { toast(result.message, { iconName: 'alert' }); return; }
  openCart({ added: result.id });
}

/** Sayfa genelinde tek kez bağlanır; kart hangi görünümde olursa olsun çalışır. */
export function bindProductCards() {
  const { body } = document;
  on(body, 'click', '[data-quick-add]', (event, button) => quickAdd(button.dataset.quickAdd, button.closest('[data-card]')?.dataset.variant));

  on(body, 'click', '[data-favorite]', (event, button) => {
    const { favorite: slug } = button.dataset;
    const added = toggleFavorite(slug);
    if (added) toast('Favorilerinize eklendi.', { iconName: 'heart', action: { label: 'Favorilere git', run: () => navigate('/favoriler') } });
    else toast('Favorilerden çıkarıldı.', { iconName: 'heart', action: { label: 'Geri al', run: () => toggleFavorite(slug) } });
  });

  on(body, 'click', '[data-card-variant]', (event, button) => {
    const card = button.closest('[data-card]');
    const { cardVariant: key } = button.dataset;
    const product = getProduct(card.dataset.card);
    card.dataset.variant = key;
    const image = $('.card__img', card);
    image.srcset = `${imagePath(product.slug, key, true)} 560w, ${imagePath(product.slug, key)} 1120w`;
    image.src = imagePath(product.slug, key, true);
    card.classList.add('is-picked');
    card.querySelectorAll('[data-card-variant]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    card.querySelectorAll('a[href^="#/urun/"]').forEach((anchor) => { anchor.href = `#/urun/${product.slug}?renk=${key}`; });
    const quick = $('[data-quick-add]', card);
    if (quick) {
      const available = product.variants.find((variant) => variant.key === key).stock > 0;
      quick.disabled = !available;
      $('span', quick).textContent = available ? 'Sepete ekle' : 'Bu renk tükendi';
    }
  });

  // Karttan ürün sayfasına geçerken fotoğraf yerinden büyüyerek açılır.
  on(body, 'click', 'a[href^="#/urun/"]', (event, anchor) => {
    const image = anchor.closest('[data-card]')?.querySelector('.card__img');
    document.querySelectorAll('.is-morphing').forEach((element) => element.classList.remove('is-morphing'));
    if (!image) return;
    image.classList.add('is-morphing');
    // Ürün sayfasındaki büyük fotoğraf aynı geçiş adını taşır; aynı anda yalnızca biri kullanabilir.
    const stage = $('.gallery__stage');
    if (stage) stage.style.viewTransitionName = 'none';
  });
}

/** Favori düğmelerini depodaki duruma eşitler. */
export function syncFavorites(root = document) {
  root.querySelectorAll('[data-favorite]').forEach((button) => button.setAttribute('aria-pressed', String(isFavorite(button.dataset.favorite))));
}

/** Şerit okları: başa ve sona gelince pasifleşir. */
export function bindRails(root, { signal }) {
  root.querySelectorAll('[data-rail]').forEach((rail) => {
    const track = $('.rail__track', rail);
    const controls = root.querySelector(`[data-rail-controls="${track.id}"]`);
    if (!controls) return;
    const [previous, next] = controls.querySelectorAll('button');
    const update = () => {
      previous.disabled = track.scrollLeft < 8;
      next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 8;
      controls.hidden = track.scrollWidth <= track.clientWidth + 8;
    };
    const step = (direction) => {
      const card = track.firstElementChild.getBoundingClientRect().width;
      track.scrollBy({ left: direction * card * Math.max(1, Math.floor(track.clientWidth / card) - 1), behavior: scrollStyle() });
    };
    previous.addEventListener('click', () => step(-1), { signal });
    next.addEventListener('click', () => step(1), { signal });
    track.addEventListener('scroll', update, { signal, passive: true });
    window.addEventListener('resize', update, { signal });
    update();
  });
}

export const railControls = (id, label) => html`<div class="rail-controls" data-rail-controls="${id}">
  <button type="button" class="round-btn" aria-label="${label}: önceki ürünler">${icon('arrow-left', 'icon--sm')}</button>
  <button type="button" class="round-btn" aria-label="${label}: sonraki ürünler">${icon('arrow-right', 'icon--sm')}</button>
</div>`;
