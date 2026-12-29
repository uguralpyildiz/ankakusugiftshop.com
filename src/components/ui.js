/** Küçük, tekrar kullanılan arayüz parçaları. */
import { attrs, html } from '../lib/html.js';
import { formatPrice, formatRating } from '../lib/format.js';
import { link } from '../router.js';
import { icon } from './icons.js';

export function stars(value, { size = '' } = {}) {
  return html`<span class="stars ${size && `stars--${size}`}" style="--value:${(value / 5) * 100}%" aria-hidden="true"></span>`;
}

export function rating(product, { href } = {}) {
  if (!product.reviewCount) return '';
  const text = html`${stars(product.rating)}<span class="rating__value">${formatRating(product.rating)}</span><span class="rating__count">(${product.reviewCount})</span>`;
  const label = `${formatRating(product.rating)} puan, ${product.reviewCount} yorum`;
  return href ? html`<a class="rating" href="${href}" aria-label="${label}">${text}</a>` : html`<span class="rating" role="img" aria-label="${label}">${text}</span>`;
}

export function price({ price: value, oldPrice, discount }, { size = '', showRate = false } = {}) {
  return html`<span class="price ${size && `price--${size}`}">
    ${oldPrice ? html`<span class="visually-hidden">Eski fiyat</span><s class="price__old">${formatPrice(oldPrice)}</s><span class="visually-hidden">Yeni fiyat</span>` : ''}
    <span class="price__now ${oldPrice ? 'price__now--sale' : ''}">${formatPrice(value)}</span>
    ${showRate && discount ? html`<span class="price__rate">%${discount} indirim</span>` : ''}
  </span>`;
}

export function quantity({ value, min = 1, max = 10, name = 'adet', label = 'Adet' }) {
  return html`<div class="quantity" data-quantity data-min="${min}" data-max="${max}">
    <button type="button" class="quantity__btn" data-step="-1" aria-label="${label} azalt" ${attrs({ disabled: value <= min })}>${icon('minus', 'icon--sm')}</button>
    <input class="quantity__input" type="text" inputmode="numeric" name="${name}" value="${value}" aria-label="${label}" autocomplete="off">
    <button type="button" class="quantity__btn" data-step="1" aria-label="${label} artır" ${attrs({ disabled: value >= max })}>${icon('plus', 'icon--sm')}</button>
  </div>`;
}

/** Adet kutusunu çalıştırır; geçerli her değişiklikte onChange(değer, kutu) çağrılır. */
export function bindQuantity(root, onChange, { signal } = {}) {
  const apply = (box, next, notify = true) => {
    const min = Number(box.dataset.min);
    const max = Number(box.dataset.max);
    const value = Math.max(min, Math.min(Number.isFinite(next) ? Math.round(next) : min, max));
    const input = box.querySelector('input');
    const changed = Number(input.dataset.last ?? input.defaultValue) !== value;
    input.value = value;
    input.dataset.last = value;
    box.querySelector('[data-step="-1"]').disabled = value <= min;
    box.querySelector('[data-step="1"]').disabled = value >= max;
    if (changed && notify) onChange(value, box);
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-quantity] [data-step]');
    if (!button) return;
    const box = button.closest('[data-quantity]');
    apply(box, Number(box.querySelector('input').value) + Number(button.dataset.step));
  }, { signal });
  root.addEventListener('change', (event) => {
    const box = event.target.closest('[data-quantity]');
    if (box) apply(box, parseInt(event.target.value, 10));
  }, { signal });
  return apply;
}

export function breadcrumbs(items) {
  return html`<nav class="crumbs" aria-label="Sayfa yolu"><ol>
    <li><a href="#/">Ana sayfa</a></li>
    ${items.map((item, index) => html`<li>${icon('chevron-right', 'crumbs__sep')}${item.path && index < items.length - 1 ? html`<a href="${link(item.path)}">${item.label}</a>` : html`<span ${attrs({ 'aria-current': index === items.length - 1 ? 'page' : null })}>${item.label}</span>`}</li>`)}
  </ol></nav>`;
}

export function accordion(items, { open = 0, name = '' } = {}) {
  return html`<div class="accordion">${items.filter(Boolean).map((item, index) => html`
    <details class="accordion__item" ${attrs({ open: index === open, name: name || null, id: item.id || null })}>
      <summary><span>${item.title}</span>${icon('plus', 'accordion__icon')}</summary>
      <div class="accordion__body">${item.body}</div>
    </details>`)}</div>`;
}

export function emptyState({ iconName, title, text, action }) {
  return html`<div class="empty">
    ${icon(iconName, 'empty__icon')}
    <h2 class="empty__title">${title}</h2>
    <p class="empty__text">${text}</p>
    ${action ? html`<a class="btn" href="${link(action.path)}">${action.label}</a>` : ''}
  </div>`;
}

export function notice(text, { type = 'info', iconName } = {}) {
  return html`<div class="notice notice--${type}">${icon(iconName || (type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info'))}<div>${text}</div></div>`;
}

export function swatch(variant) {
  const [first, second] = variant.swatch;
  const background = second ? `linear-gradient(135deg, ${first} 50%, ${second} 50%)` : first;
  return html`<span class="swatch" style="background:${background || 'transparent'}"></span>`;
}

/** Duyarlı ürün görseli: küçük (560 px) ve büyük (1120 px) sürüm */
export function picture(path, { alt = '', sizes = '(max-width: 700px) 50vw, 340px', eager = false, className = '', width = 1120, height = 1400, style = '' } = {}) {
  return html`<img class="${className}" src="assets/img/${path}-s.webp" srcset="assets/img/${path}-s.webp ${Math.round(width / 2)}w, assets/img/${path}.webp ${width}w" sizes="${sizes}" width="${width}" height="${height}" alt="${alt}" ${attrs({ loading: eager ? 'eager' : 'lazy', fetchpriority: eager ? 'high' : null, style: style || null })} decoding="async">`;
}
