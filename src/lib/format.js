/** Türkçe para, tarih ve metin biçimlendirme. */
const money = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('tr-TR');

/** Rakam ile “TL” arasındaki boşluk bölünmez; fiyat satır sonunda ikiye ayrılmaz. */
export const formatPrice = (value) => `${money.format(value)}\u00a0TL`;
/** Metin içinde kullanılır: tam sayıysa kuruşsuz yazar (“750 TL”). */
export const formatPriceShort = (value) => (Number.isInteger(value) ? `${integer.format(value)}\u00a0TL` : formatPrice(value));
export const formatRating = (value) => value.toFixed(1).replace('.', ',');

export function discountRate(price, oldPrice) {
  return oldPrice && oldPrice > price ? Math.round((1 - price / oldPrice) * 100) : 0;
}

export const formatDate = (value, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('tr-TR', options).format(new Date(value));

/** Tarihi sabit resmî tatiller (ay-gün). Dinî bayramlar her yıl değiştiği için burada yoktur. */
const HOLIDAYS = new Set(['1-1', '4-23', '5-1', '5-19', '7-15', '8-30', '10-29']);

/** Hafta sonu ve resmî tatilleri atlayarak iş günü ekler. */
export function addBusinessDays(from, days) {
  const date = new Date(from);
  let left = days;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    if (!weekend && !HOLIDAYS.has(`${date.getMonth() + 1}-${date.getDate()}`)) left -= 1;
  }
  return date;
}

export function formatDateRange(start, end) {
  const sameMonth = start.getMonth() === end.getMonth();
  const day = { day: 'numeric' };
  const full = { day: 'numeric', month: 'long' };
  return `${formatDate(start, sameMonth ? day : full)}–${formatDate(end, full)}`;
}

/** Teslimat aralığı: “4–5 Ocak arasında”, tek güne denk geliyorsa “4 Ocak günü” */
export const formatArrival = (start, end) => (start.toDateString() === end.toDateString()
  ? `${formatDate(end, { day: 'numeric', month: 'long' })} günü`
  : `${formatDateRange(start, end)} arasında`);

/** Arama ve karşılaştırma için Türkçe karakterleri sadeleştirir: "Çerçeve" → "cerceve". */
export function normalize(text) {
  return String(text)
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const slugify = (text) => normalize(text).replace(/\s+/g, '-');
