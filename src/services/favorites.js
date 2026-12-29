/** Favoriler, son bakılan ürünler ve “haber ver” kayıtları. */
import { createStore } from '../lib/storage.js';
import { getProducts } from './catalog.js';

const favorites = createStore('favorites', []);
const recent = createStore('recent', []);
const alerts = createStore('alerts', []);

export const subscribeFavorites = favorites.subscribe;
export const isFavorite = (slug) => favorites.get().includes(slug);
export const favoriteCount = () => getProducts(favorites.get()).length;
export const favoriteProducts = () => getProducts(favorites.get());

/** @returns {boolean} işlem sonrası favorilerde mi */
export function toggleFavorite(slug) {
  const next = !isFavorite(slug);
  favorites.set((list) => (next ? [slug, ...list] : list.filter((item) => item !== slug)));
  return next;
}

export function addRecent(slug) {
  recent.set((list) => [slug, ...list.filter((item) => item !== slug)].slice(0, 12));
}
export const recentProducts = (except = '') => getProducts(recent.get().filter((slug) => slug !== except));

/** type: 'price' fiyat düşünce, 'stock' stoğa gelince */
export function addAlert({ slug, variant, email, type }) {
  alerts.set((list) => [{ slug, variant, email, type, at: Date.now() }, ...list.filter((item) => !(item.slug === slug && item.type === type && item.variant === variant))]);
}
export const hasAlert = (slug, type, variant) => alerts.get().some((item) => item.slug === slug && item.type === type && (type === 'price' || item.variant === variant));
export const removeAlert = (slug, type) => alerts.set((list) => list.filter((item) => !(item.slug === slug && item.type === type)));
export const listAlerts = () => alerts.get();
