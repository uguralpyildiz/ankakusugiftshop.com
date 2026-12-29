/** Kupon doğrulama ve indirim hesabı. */
import { COUPONS } from '../data/coupons.js';
import { formatPrice } from '../lib/format.js';

export const publicCoupons = () => COUPONS.filter((coupon) => coupon.public);
export const findCoupon = (code) => COUPONS.find((coupon) => coupon.code === String(code).trim().toLocaleUpperCase('en-US').replace(/İ/g, 'I').replace(/\s+/g, ''));

const eligibleTotal = (coupon, lines) => lines
  .filter((line) => !coupon.category || line.product.category === coupon.category)
  .reduce((sum, line) => sum + line.total, 0);

/** @returns {{ ok: boolean, message: string, coupon?: object }} */
export function checkCoupon(code, lines) {
  if (!String(code).trim()) return { ok: false, message: 'Kupon kodunu yazın.' };
  const coupon = findCoupon(code);
  if (!coupon) return { ok: false, message: 'Böyle bir kupon yok. Kodu kontrol edip yeniden deneyin.' };
  if (coupon.expires && new Date(coupon.expires) < new Date()) return { ok: false, message: 'Bu kuponun süresi dolmuş.' };
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  if (coupon.category && !eligibleTotal(coupon, lines)) return { ok: false, message: 'Bu kupon yalnızca kişiye özel ürünlerde geçerli.' };
  if (subtotal < coupon.min) return { ok: false, message: `Bu kupon ${formatPrice(coupon.min)} ve üzeri sepetlerde geçerli. ${formatPrice(coupon.min - subtotal)} daha ekleyin.` };
  return { ok: true, message: `${coupon.code} uygulandı: ${coupon.title}.`, coupon };
}

export function couponDiscount(coupon, lines) {
  if (!coupon || coupon.type === 'shipping') return 0;
  const base = eligibleTotal(coupon, lines);
  const amount = coupon.type === 'percent' ? (base * coupon.value) / 100 : coupon.value;
  return Math.round(Math.min(amount, coupon.max || Infinity, base) * 100) / 100;
}
