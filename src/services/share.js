/** WhatsApp siparişi ve paylaşım bağlantıları. */
import { STORE } from '../data/store-info.js';
import { formatPrice } from '../lib/format.js';

/** Numara tanımlı değilse WhatsApp kişi seçme ekranıyla açılır. */
export function whatsappLink(text) {
  return `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(text)}`;
}

export function describeCustom(custom) {
  if (!custom) return [];
  const rows = [];
  if (custom.text) rows.push(['Yazı', custom.text]);
  if (custom.lines) rows.push(['Yazı', custom.lines.filter(Boolean).join(' / ')]);
  if (custom.fontName) rows.push(['Yazı tipi', custom.fontName]);
  if (custom.photoName) rows.push(['Fotoğraf', custom.photoName]);
  return rows;
}

export function productMessage({ product, variant, options = {}, custom, quantity, price }) {
  const rows = [
    'Merhaba, bu ürünü sipariş vermek istiyorum:',
    `${product.name} (${product.code})`,
    variant?.label && variant.key !== 'standart' ? `Seçim: ${variant.label}` : '',
    ...Object.entries(options).map(([name, value]) => `${name}: ${value}`),
    ...describeCustom(custom).map(([name, value]) => `${name}: ${value}`),
    `Adet: ${quantity}`,
    `Toplam: ${formatPrice(price * quantity)}`,
  ];
  return rows.filter(Boolean).join('\n');
}

export function shareLinks(product) {
  const url = location.href;
  const image = new URL(`assets/img/urun/${product.slug}/${product.variants[0].key}.webp`, location.href.split('#')[0]).href;
  const q = encodeURIComponent;
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`,
    x: `https://twitter.com/intent/tweet?url=${q(url)}&text=${q(product.name)}`,
    pinterest: `https://pinterest.com/pin/create/button/?url=${q(url)}&media=${q(image)}&description=${q(product.name)}`,
    whatsapp: `https://wa.me/?text=${q(`${product.name}\n${url}`)}`,
  };
}
