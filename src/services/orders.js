/** Sipariş simülasyonu. Hiçbir ödeme alınmaz, kart bilgisi bu katmana hiç ulaşmaz. */
import { createStore } from '../lib/storage.js';
import { addBusinessDays } from '../lib/format.js';
import { RULES, SHIPPING_METHODS } from '../data/store-info.js';
import { getCity } from '../data/cities.js';
import { DEMO_ADDRESSES, DEMO_ORDERS, DEMO_USER } from '../data/demo-account.js';
import { addToCart, cartTotals, clearCart, shippingPrice } from './cart.js';
import { getProduct, unitPrice } from './catalog.js';
import { currentUser } from './auth.js';

const store = createStore('orders', []);

export const ORDER_STEPS = [
  { id: 'alindi', name: 'Sipariş alındı' },
  { id: 'hazirlaniyor', name: 'Hazırlanıyor' },
  { id: 'kargoda', name: 'Kargoda' },
  { id: 'teslim-edildi', name: 'Teslim edildi' },
];

export const STATUS_LABELS = {
  'odeme-bekliyor': 'Ödeme bekleniyor',
  alindi: 'Sipariş alındı',
  hazirlaniyor: 'Hazırlanıyor',
  kargoda: 'Kargoda',
  'teslim-edildi': 'Teslim edildi',
  iptal: 'İptal edildi',
  iade: 'İade talebi alındı',
};

export function makeDays(lines) {
  return Math.max(1, ...lines.map((line) => (line.product || getProduct(line.slug))?.makeDays || 1));
}

/** Hazırlık + taşıma süresine göre tahmini teslim aralığı */
export function deliveryWindow({ prepare, city, shipping = 'standart', from = new Date() }) {
  const method = SHIPPING_METHODS.find((entry) => entry.id === shipping) || SHIPPING_METHODS[0];
  const [min, max] = method.id === 'hizli' ? method.days : getCity(city)?.days || method.days;
  return { ship: addBusinessDays(from, prepare), start: addBusinessDays(from, prepare + min), end: addBusinessDays(from, prepare + max) };
}

function snapshot(line) {
  return {
    slug: line.slug, variant: line.variant, options: line.options || {}, quantity: line.quantity, custom: line.custom || null,
    name: line.product.name, variantLabel: line.variantInfo.label, price: line.price, total: line.total,
  };
}

const isTaken = (no) => store.get().some((order) => order.no === no) || DEMO_ORDERS.some((order) => order.no === no);

function newOrderNo(now) {
  let no;
  do { no = `AK-${String(now.getFullYear()).slice(2)}${Math.floor(1000 + Math.random() * 9000)}`; } while (isTaken(no));
  return no;
}

/** Sepeti siparişe çevirir ve sepeti boşaltır. */
export function placeOrder({ contact, address, invoice, shipping, payment, installments = 1, note = '' }) {
  const totals = cartTotals({ shipping, payment });
  const user = currentUser();
  const now = new Date();
  const order = {
    no: newOrderNo(now),
    userId: user?.id || 'misafir',
    createdAt: now.toISOString(),
    status: payment === 'havale' ? 'odeme-bekliyor' : 'alindi',
    items: totals.lines.map(snapshot),
    contact, address, invoice, shipping, payment, installments, note,
    gift: totals.gift,
    totals: {
      subtotal: totals.subtotal, saleSavings: totals.saleSavings, discount: totals.discount, couponCode: totals.coupon?.code || '',
      giftWrap: totals.giftWrap, shippingCost: totals.shippingCost, codFee: totals.codFee, total: totals.total,
    },
    prepare: makeDays(totals.lines),
  };
  store.set((list) => [order, ...list]);
  clearCart();
  return order;
}

function demoOrders() {
  return DEMO_ORDERS.map((entry) => {
    const created = new Date(Date.now() - entry.daysAgo * 864e5);
    const items = entry.items.map((item) => {
      const product = getProduct(item.slug);
      const variantInfo = product.variants.find((variant) => variant.key === item.variant);
      const options = Object.fromEntries((product.options || []).map((option) => [option.name, option.values[option.selected || 0].label]));
      const { price } = unitPrice(product, options);
      return snapshot({ ...item, options, product, variantInfo, price, total: price * item.quantity });
    });
    const subtotal = items.reduce((sum, item) => sum + item.total, 0);
    const shippingCost = shippingPrice(entry.shipping, subtotal);
    const codFee = entry.payment === 'kapida' ? RULES.codFee : 0;
    return {
      no: entry.no, userId: DEMO_USER.id, createdAt: created.toISOString(), status: entry.status, items,
      contact: { email: DEMO_USER.email, phone: DEMO_USER.phone }, address: DEMO_ADDRESSES[0], invoice: { type: 'bireysel', same: true },
      shipping: entry.shipping, payment: entry.payment, gift: { wrap: false, note: '' }, prepare: makeDays(items),
      totals: { subtotal, saleSavings: 0, discount: 0, couponCode: '', giftWrap: 0, shippingCost, codFee, total: subtotal + shippingCost + codFee },
    };
  });
}

/** Kaydedilmiş durum değişiklikleri örnek siparişlerin üzerine yazılır. */
export function listOrders() {
  const user = currentUser();
  if (!user) return [];
  const own = store.get().filter((order) => order.userId === user.id);
  const known = new Set(own.map((order) => order.no));
  const samples = user.id === DEMO_USER.id ? demoOrders().filter((order) => !known.has(order.no)) : [];
  return [...own, ...samples].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getOrder(no) {
  return listOrders().find((order) => order.no === no) || store.get().find((order) => order.no === no && order.userId === 'misafir') || null;
}

/** Üye olmadan sipariş takibi: numara ve e-posta birlikte tutmalı. */
export function findOrder(no, email) {
  const wanted = String(no).trim().toLocaleUpperCase('en-US');
  const address = String(email).trim().toLowerCase();
  const all = [...store.get(), ...demoOrders()];
  return all.find((order) => order.no === wanted && order.contact.email.toLowerCase() === address) || null;
}

export function setOrderStatus(no, status, extra = {}) {
  const order = getOrder(no);
  if (!order) return;
  const next = { ...order, ...extra, status };
  store.set((list) => (list.some((entry) => entry.no === no) ? list.map((entry) => (entry.no === no ? next : entry)) : [next, ...list]));
}

/** Aynı ürünleri, varsa kişiselleştirmesiyle birlikte yeniden sepete ekler. */
export function reorder(order) {
  const added = [];
  const missing = [];
  order.items.forEach((item) => {
    const result = addToCart(item);
    if (result.ok) added.push(result.id); else missing.push(item.name);
  });
  return { added, missing };
}

/** Örnek kargo takip numarası */
export const trackingNo = (order) => `7300${order.no.replace(/\D/g, '')}18`;

export const canCancel = (order) => ['odeme-bekliyor', 'alindi'].includes(order.status);
export const canReturn = (order) => order.status === 'teslim-edildi' && Date.now() - new Date(order.createdAt).getTime() < 60 * 864e5;
