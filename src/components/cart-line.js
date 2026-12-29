/** Sepet satırı ve sipariş özeti: çekmece, sepet sayfası ve ödeme aynı parçaları kullanır. */
import { html } from '../lib/html.js';
import { formatPrice } from '../lib/format.js';
import { RULES } from '../data/store-info.js';
import { imagePath } from '../services/catalog.js';
import { describeCustom } from '../services/share.js';
import { hasPreview } from './preview.js';
import { icon } from './icons.js';
import { quantity } from './ui.js';

/** Kişiselleştirilmiş ürünün küçük görseli tuval, diğerleri fotoğraftır. */
export function lineImage(line, { id = line.id } = {}) {
  if (line.custom && hasPreview(line.product)) return html`<canvas class="line__img" width="280" height="350" data-preview="${id}" role="img" aria-label="${line.product.name}, kişiselleştirilmiş görünüm"></canvas>`;
  return html`<img class="line__img" src="${imagePath(line.slug, line.variant, true)}" width="560" height="700" alt="" loading="lazy">`;
}

export function lineDetails(line) {
  const label = line.variantInfo?.label ?? line.variantLabel;
  const rows = [
    line.variant !== 'standart' ? label : '',
    ...Object.values(line.options || {}),
    ...describeCustom(line.custom).filter(([name]) => name !== 'Yazı tipi').map(([name, value]) => `${name}: ${value}`),
  ].filter(Boolean);
  return rows.length ? html`<p class="line__details">${rows.join(', ')}</p>` : '';
}

export function cartLine(line, { compact = false, highlight = false } = {}) {
  const href = `#/urun/${line.slug}?renk=${line.variant}`;
  return html`<li class="line ${compact ? 'line--compact' : ''} ${highlight ? 'is-new' : ''}" data-line="${line.id}">
    <a class="line__media" href="${href}" tabindex="-1" aria-hidden="true">${lineImage(line)}</a>
    <div class="line__info">
      <h3 class="line__name"><a href="${href}">${line.product.name}</a></h3>
      ${lineDetails(line)}
      ${line.variantInfo.stock <= 5 ? html`<p class="line__stock">Son ${line.variantInfo.stock} ürün</p>` : ''}
      <div class="line__controls">
        ${quantity({ value: line.quantity, min: line.minimum, max: line.limit, label: `${line.product.name} adedi` })}
        <button type="button" class="text-btn" data-remove="${line.id}">Sil</button>
        ${compact ? '' : html`<button type="button" class="text-btn" data-move-favorite="${line.id}">Favorilere taşı</button>`}
      </div>
    </div>
    <div class="line__price">
      ${line.oldPrice ? html`<s class="price__old">${formatPrice(line.oldPrice * line.quantity)}</s>` : ''}
      <span class="price__now ${line.oldPrice ? 'price__now--sale' : ''}">${formatPrice(line.total)}</span>
      ${line.quantity > 1 ? html`<span class="tiny muted">Adedi ${formatPrice(line.price)}</span>` : ''}
    </div>
  </li>`;
}

export function shippingProgress(totals) {
  const share = Math.min(100, ((RULES.freeShippingLimit - totals.freeShippingLeft) / RULES.freeShippingLimit) * 100);
  const free = totals.freeShippingLeft === 0 || totals.coupon?.type === 'shipping';
  return html`<div class="progress ${free ? 'is-done' : ''}">
    <p>${icon('truck', 'icon--sm')}${free ? 'Standart kargo ücretsiz.' : html`<span>Ücretsiz kargo için <strong>${formatPrice(totals.freeShippingLeft)}</strong> daha ekleyin.</span>`}</p>
    <div class="progress__bar" aria-hidden="true"><span style="width:${free ? 100 : share}%"></span></div>
  </div>`;
}

export function totalRows(totals, { shippingLabel = 'Kargo' } = {}) {
  const row = (label, value, className = '') => html`<div class="totals__row ${className}"><dt>${label}</dt><dd>${value}</dd></div>`;
  return html`<dl class="totals">
    ${row('Ara toplam', formatPrice(totals.listTotal ?? totals.subtotal + totals.saleSavings))}
    ${totals.saleSavings ? row('Ürün indirimi', `−${formatPrice(totals.saleSavings)}`, 'is-saving') : ''}
    ${totals.discount ? row(`Kupon (${totals.coupon?.code || totals.couponCode})`, `−${formatPrice(totals.discount)}`, 'is-saving') : ''}
    ${totals.giftWrap ? row('Hediye paketi', formatPrice(totals.giftWrap)) : ''}
    ${row(shippingLabel, totals.shippingCost ? formatPrice(totals.shippingCost) : 'Ücretsiz')}
    ${totals.codFee ? row('Kapıda ödeme hizmet bedeli', formatPrice(totals.codFee)) : ''}
    ${row('Toplam', html`${formatPrice(totals.total)}<span class="tiny muted">KDV dahil</span>`, 'totals__row--sum')}
  </dl>`;
}
