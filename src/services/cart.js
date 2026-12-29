/** Sepet: satırlar, kupon, hediye seçenekleri ve toplam hesabı. localStorage'da saklanır. */
import { createStore } from '../lib/storage.js';
import { RULES, SHIPPING_METHODS } from '../data/store-info.js';
import { getProduct, maxQuantity, minQuantity, unitPrice } from './catalog.js';
import { checkCoupon, couponDiscount } from './coupons.js';

const EMPTY = { items: [], coupon: '', gift: { wrap: false, note: '' } };
const store = createStore('cart', EMPTY);

export const subscribeCart = store.subscribe;

/** Aynı ürün, varyant, seçenek ve kişiselleştirme aynı satırda toplanır. */
function lineId({ slug, variant, options = {}, custom }) {
  const text = JSON.stringify([slug, variant, Object.entries(options).sort(), custom || null]);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${slug}-${hash.toString(36)}`;
}

/** Aynı varyantın farklı kişiselleştirilmiş satırları ortak stoğu paylaşır. */
const usedByOthers = ({ id, slug, variant }) => store.get().items
  .filter((item) => item.slug === slug && item.variant === variant && item.id !== id)
  .reduce((sum, item) => sum + item.quantity, 0);

export function cartLines() {
  return store.get().items.flatMap((item) => {
    const product = getProduct(item.slug);
    const variant = product?.variants.find((entry) => entry.key === item.variant);
    if (!product || !variant) return [];
    const { price, oldPrice } = unitPrice(product, item.options);
    const limit = Math.max(1, Math.min(maxQuantity(product, item.variant), variant.stock - usedByOthers(item)));
    return [{ ...item, product, variantInfo: variant, price, oldPrice, total: price * item.quantity, limit, minimum: minQuantity(product) }];
  });
}

export const cartCount = () => cartLines().reduce((sum, line) => sum + line.quantity, 0);

/** @returns {{ ok: boolean, message?: string, id?: string }} */
export function addToCart({ slug, variant, options = {}, quantity = 1, custom = null }) {
  const product = getProduct(slug);
  const limit = maxQuantity(product, variant);
  quantity = Math.max(quantity, 1);
  if (!limit) return { ok: false, message: 'Bu seçenek şu anda stokta yok.' };
  const id = lineId({ slug, variant, options, custom });
  const existing = store.get().items.find((item) => item.id === id);
  const current = existing?.quantity || 0;
  const allowed = Math.min(limit, product.variants.find((entry) => entry.key === variant).stock - usedByOthers({ id, slug, variant })) - current;
  if (allowed <= 0) return { ok: false, message: `Bu üründen en fazla ${limit} adet ekleyebilirsiniz.` };
  const added = Math.min(existing ? quantity : Math.max(quantity, minQuantity(product)), allowed);
  store.set((state) => ({
    ...state,
    items: existing
      ? state.items.map((item) => (item.id === id ? { ...item, quantity: item.quantity + added } : item))
      : [{ id, slug, variant, options, quantity: added, custom, addedAt: Date.now() }, ...state.items],
  }));
  return { ok: true, id, added, limited: added < quantity };
}

export function setQuantity(id, quantity) {
  const line = cartLines().find((item) => item.id === id);
  if (!line) return;
  const next = Math.max(line.minimum, Math.min(quantity, line.limit));
  store.set((state) => ({ ...state, items: state.items.map((item) => (item.id === id ? { ...item, quantity: next } : item)) }));
}

/** Satırı siler; geri almak için silinen satırı ve sırasını döndürür. */
export function removeLine(id) {
  const { items } = store.get();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const removed = items[index];
  store.set((state) => ({ ...state, items: state.items.filter((item) => item.id !== id) }));
  return { item: removed, index };
}

export function restoreLine({ item, index }) {
  store.set((state) => {
    const items = [...state.items];
    items.splice(Math.min(index, items.length), 0, item);
    return { ...state, items };
  });
}

export const clearCart = () => store.reset();

export function applyCoupon(code) {
  const result = checkCoupon(code, cartLines());
  if (result.ok) store.set((state) => ({ ...state, coupon: result.coupon.code }));
  return result;
}

export const removeCoupon = () => store.set((state) => ({ ...state, coupon: '' }));
export const giftOptions = () => store.get().gift || EMPTY.gift;
export const setGift = (changes) => store.set((state) => ({ ...state, gift: { ...EMPTY.gift, ...state.gift, ...changes } }));

export function shippingPrice(methodId, subtotal, coupon) {
  const method = SHIPPING_METHODS.find((entry) => entry.id === methodId) || SHIPPING_METHODS[0];
  if (method.freeOverLimit && (subtotal >= RULES.freeShippingLimit || coupon?.type === 'shipping')) return 0;
  return method.price;
}

/** Sepet, sipariş özeti ve onay ekranının ortak toplam hesabı */
export function cartTotals({ shipping = 'standart', payment = '' } = {}) {
  const lines = cartLines();
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  const listTotal = lines.reduce((sum, line) => sum + (line.oldPrice || line.price) * line.quantity, 0);
  const { coupon: code } = store.get();
  const check = code ? checkCoupon(code, lines) : null;
  const coupon = check?.ok ? check.coupon : null;
  const discount = couponDiscount(coupon, lines);
  const afterDiscount = subtotal - discount;
  const gift = giftOptions();
  const giftWrap = gift.wrap && lines.length ? RULES.giftWrapPrice : 0;
  const shippingCost = lines.length ? shippingPrice(shipping, afterDiscount, coupon) : 0;
  const codFee = payment === 'kapida' ? RULES.codFee : 0;
  return {
    lines,
    count: lines.reduce((sum, line) => sum + line.quantity, 0),
    listTotal,
    subtotal,
    saleSavings: listTotal - subtotal,
    couponCode: code,
    coupon,
    couponProblem: code && !coupon ? check.message : '',
    discount,
    gift,
    giftWrap,
    shippingCost,
    codFee,
    freeShippingLeft: Math.max(0, RULES.freeShippingLimit - afterDiscount),
    total: Math.round((afterDiscount + giftWrap + shippingCost + codFee) * 100) / 100,
  };
}
