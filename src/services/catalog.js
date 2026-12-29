/**
 * Katalog servisi. Arayüz ürün verisine yalnızca buradan ulaşır.
 * İkinci aşamada `load()` sunucudan veri çekecek; geri kalan fonksiyonların imzası değişmeyecek.
 */
import { PRODUCTS, BUNDLES } from '../data/products/index.js';
import { REVIEWS, FEATURED_REVIEWS } from '../data/reviews.js';
import { CATEGORIES, VARIANTS, COLOR_FAMILIES, BRANDS, MATERIALS, RECIPIENTS, OCCASIONS, getBrand, getCategory, getSub } from '../data/taxonomy.js';
import { RULES } from '../data/store-info.js';
import { createStore } from '../lib/storage.js';
import { discountRate, normalize } from '../lib/format.js';

export const imagePath = (slug, name, small = false) => `assets/img/urun/${slug}/${name}${small ? '-s' : ''}.webp`;

const userReviews = createStore('reviews', []);
let products = [];
let bySlug = new Map();

function readReviews(slug) {
  const base = (REVIEWS[slug] || []).map(([author, rating, date, text, variant], index) => ({ id: `${slug}-${index}`, author, rating, date, text, variant }));
  const own = userReviews.get().filter((review) => review.slug === slug);
  return [...own, ...base].sort((a, b) => b.date.localeCompare(a.date));
}

function enrich(product) {
  const variants = product.variants.map(([key, stock]) => ({ key, stock, ...VARIANTS[key], image: key }));
  const reviews = readReviews(product.slug);
  const category = getCategory(product.category);
  const sub = getSub(product.category, product.sub);
  const brand = getBrand(product.brand);
  const stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
  const haystack = normalize([
    product.name, product.name, product.summary, category.name, sub?.name, brand.name, product.code,
    ...variants.map((variant) => variant.label),
    ...product.recipients.map((id) => RECIPIENTS.find((item) => item.id === id)?.name),
    ...product.occasions.map((id) => OCCASIONS.find((item) => item.id === id)?.name),
    ...product.materials.map((id) => MATERIALS.find((item) => item.id === id)?.name),
  ].join(' '));
  return {
    ...product,
    variants,
    stock,
    inStock: stock > 0,
    discount: discountRate(product.price, product.oldPrice),
    categoryName: category.name,
    subName: sub?.name || '',
    brandName: brand.name,
    colors: [...new Set(variants.map((variant) => variant.family).filter((family) => family && family !== 'karisik'))],
    reviewCount: reviews.length,
    rating: reviews.length ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length : 0,
    haystack,
  };
}

export async function load() {
  products = PRODUCTS.map(enrich);
  // “Yeni” etiketi takvime değil ekleniş sırasına bakar; ürün eklenmediği aylarda da vitrin boş kalmaz.
  [...products].sort(byNewest).slice(0, RULES.newCount).forEach((product) => { product.isNew = true; });
  bySlug = new Map(products.map((product) => [product.slug, product]));
}

export const getProduct = (slug) => bySlug.get(slug);
export const getProducts = (slugs) => slugs.map(getProduct).filter(Boolean);
export const allProducts = () => products;

export const minQuantity = (product) => product.minQuantity || 1;
export const maxQuantity = (product, variantKey) => {
  const stock = product.variants.find((variant) => variant.key === variantKey)?.stock ?? product.stock;
  return Math.min(product.maxQuantity || RULES.maxQuantity, stock);
};

/** Seçeneklere göre birim fiyat: { Boy: '24 cm' } */
export function unitPrice(product, options = {}) {
  const delta = (product.options || []).reduce((sum, option) => sum + (option.values.find((value) => value.label === options[option.name])?.delta || 0), 0);
  return { price: product.price + delta, oldPrice: product.oldPrice ? product.oldPrice + delta : null };
}

/* ------------------------------------------------------------------ yorumlar */

export const getReviews = (slug) => readReviews(slug);

export function addReview({ slug, author, rating, text, variant }) {
  const review = { id: `u-${Date.now()}`, slug, author, rating, text, variant, date: new Date().toISOString().slice(0, 10), own: true };
  userReviews.set((list) => [review, ...list]);
  const product = PRODUCTS.find((item) => item.slug === slug);
  const fresh = enrich(product);
  products = products.map((item) => (item.slug === slug ? fresh : item));
  bySlug.set(slug, fresh);
  return review;
}

export const featuredReviews = () => FEATURED_REVIEWS.map(([slug, index]) => {
  const [author, rating, date, text] = REVIEWS[slug][index];
  return { product: getProduct(slug), author, rating, date, text };
});

/* ------------------------------------------------------------------ listeler */

const byPopularity = (a, b) => b.sold - a.sold;
const byNewest = (a, b) => b.added.localeCompare(a.added);

export const SORTS = [
  { id: 'onerilen', name: 'Önerilen' },
  { id: 'populer', name: 'En popüler', compare: byPopularity },
  { id: 'yeni', name: 'En yeni', compare: byNewest },
  { id: 'fiyat-artan', name: 'Fiyat: düşükten yükseğe', compare: (a, b) => a.price - b.price },
  { id: 'fiyat-azalan', name: 'Fiyat: yüksekten düşüğe', compare: (a, b) => b.price - a.price },
  { id: 'puan', name: 'En yüksek puan', compare: (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount },
  { id: 'indirim', name: 'En yüksek indirim', compare: (a, b) => b.discount - a.discount || byPopularity(a, b) },
];

/** Öne çıkan, çok satan ve yeni ürünleri karıştıran varsayılan sıra */
const recommended = (a, b) => (b.featured ? 120 : 0) + b.sold * 0.4 - ((a.featured ? 120 : 0) + a.sold * 0.4) || byNewest(a, b);

export const bestSellers = (limit = 8) => [...products].filter((p) => p.inStock).sort(byPopularity).slice(0, limit);
export const newArrivals = (limit = 8) => [...products].sort(byNewest).slice(0, limit);
export const onSale = (limit = 8) => products.filter((p) => p.discount).sort((a, b) => b.discount - a.discount).slice(0, limit);

export function inCategory(categoryId, subId = '') {
  if (!categoryId) return products;
  if (categoryId === 'indirimli') return products.filter((p) => p.discount && (!subId || p.category === subId));
  return products.filter((p) => p.category === categoryId && (!subId || p.sub === subId));
}

export const countIn = (categoryId, subId) => inCategory(categoryId, subId).length;

/* ------------------------------------------------------------------ arama */

/** Türkçe karakter ve küçük yazım farklarına dayanıklı puanlama */
function scoreMatch(product, terms) {
  const name = normalize(product.name);
  const words = product.haystack.split(' ');
  let score = 0;
  for (const term of terms) {
    if (name.startsWith(term)) score += 12;
    else if (name.includes(` ${term}`)) score += 9;
    else if (name.includes(term)) score += 6;
    else if (words.some((word) => word.startsWith(term))) score += 3;
    else if (term.length > 3 && words.some((word) => Math.abs(word.length - term.length) < 2 && isClose(word, term))) score += 1.5;
    else return 0;
  }
  return score + product.sold / 1000;
}

function isClose(a, b) {
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i += 1; j += 1; continue; }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (a.length < b.length) j += 1;
    else { i += 1; j += 1; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

const STOP_WORDS = new Set(['ve', 'ile', 'icin', 'bir', 'hediye', 'urun', 'urunler']);

export function search(query, list = products) {
  const all = normalize(query).split(' ').filter(Boolean);
  const terms = all.filter((term) => !STOP_WORDS.has(term));
  const used = terms.length ? terms : all;
  if (!used.length) return [];
  return list
    .map((product) => ({ product, score: scoreMatch(product, used) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.product);
}

export function suggest(query) {
  const term = normalize(query);
  if (!term) return { products: [], categories: [], total: 0 };
  const found = search(query);
  const categories = CATEGORIES.flatMap((category) => [
    { label: category.name, path: `/kategori/${category.id}` },
    ...category.subs.map((sub) => ({ label: sub.name, parent: category.short, path: `/kategori/${category.id}/${sub.id}` })),
  ]).filter((entry) => normalize(entry.label).split(' ').some((word) => word.startsWith(term))).slice(0, 4);
  return { products: found.slice(0, 6), categories, total: found.length };
}

export const POPULAR_SEARCHES = ['isme özel kupa', 'gece lambası', 'vazo', 'kokulu mum', 'öğretmene', 'anahtarlık'];

/* ------------------------------------------------------------------ filtreler */

const FACETS = {
  marka: { title: 'Marka', items: BRANDS, values: (p) => [p.brand] },
  renk: { title: 'Renk', items: COLOR_FAMILIES, values: (p) => p.colors },
  kime: { title: 'Kime', items: RECIPIENTS, values: (p) => p.recipients },
  ozelgun: { title: 'Özel gün', items: OCCASIONS, values: (p) => p.occasions },
  malzeme: { title: 'Malzeme', items: MATERIALS, values: (p) => p.materials },
  ozellik: {
    title: 'Diğer',
    items: [{ id: 'kisisel', name: 'Kişiselleştirilebilir' }, { id: 'indirimli', name: 'İndirimde' }, { id: 'stokta', name: 'Stokta olanlar' }, { id: 'cok-puan', name: '4,5 puan ve üzeri' }],
    values: (p) => [p.personalization && 'kisisel', p.discount && 'indirimli', p.inStock && 'stokta', p.rating >= 4.5 && 'cok-puan'].filter(Boolean),
    every: true,
  },
};

export const FACET_KEYS = Object.keys(FACETS);
export const facetItem = (key, id) => FACETS[key].items.find((item) => item.id === id);

function passes(product, filters, skip) {
  if (skip !== 'fiyat') {
    if (filters.min && product.price < filters.min) return false;
    if (filters.max && product.price > filters.max) return false;
  }
  return FACET_KEYS.every((key) => {
    const chosen = filters[key] || [];
    if (key === skip || !chosen.length) return true;
    const values = FACETS[key].values(product);
    return FACETS[key].every ? chosen.every((id) => values.includes(id)) : chosen.some((id) => values.includes(id));
  });
}

/** Filtrelenmiş ve sıralanmış liste ile her filtrenin yanında gösterilen sayılar */
export function browse({ list, filters = {}, sort = 'onerilen', keepOrder = false }) {
  const rows = list.filter((product) => passes(product, filters));
  const compare = SORTS.find((entry) => entry.id === sort)?.compare;
  const sorted = compare ? [...rows].sort(compare) : keepOrder ? rows : [...rows].sort(recommended);
  const facets = FACET_KEYS.map((key) => {
    const facet = FACETS[key];
    const base = list.filter((product) => passes(product, filters, facet.every ? undefined : key));
    const chosen = filters[key] || [];
    const items = facet.items
      .map((item) => ({ ...item, count: base.filter((product) => facet.values(product).includes(item.id)).length, checked: chosen.includes(item.id) }))
      .filter((item) => item.checked || list.some((product) => facet.values(product).includes(item.id)));
    return { key, title: facet.title, items };
  }).filter((facet) => facet.items.length > 1 || facet.items.some((item) => item.checked));
  const prices = list.map((product) => product.price);
  const range = prices.length ? { min: Math.floor(Math.min(...prices) / 10) * 10, max: Math.ceil(Math.max(...prices) / 10) * 10 } : { min: 0, max: 0 };
  return { rows: sorted, facets, range, total: sorted.length };
}

/* ------------------------------------------------------------------ ilişkili ürünler */

export function related(product, limit = 4) {
  const shared = (a, b) => a.filter((value) => b.includes(value)).length;
  return products
    .filter((other) => other.slug !== product.slug && other.inStock)
    .map((other) => ({
      other,
      score: (other.sub === product.sub ? 6 : 0) + (other.category === product.category ? 3 : 0)
        + shared(other.recipients, product.recipients) + shared(other.occasions, product.occasions) * 0.6 + shared(other.materials, product.materials) * 0.5 + other.sold / 500,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.other);
}

/** Tek tıkla sepete girebilen, yani yazı ya da beden seçimi istemeyen ürünler */
const isDirect = (product) => product.inStock && !product.personalization?.required && !product.minQuantity && !(product.options || []).some((option) => option.selected === null);

export function boughtTogether(product) {
  const chosen = getProducts(BUNDLES[product.slug] || []);
  const rest = related(product, products.length).filter((other) => !chosen.includes(other));
  return [...chosen, ...rest].filter(isDirect).slice(0, 2);
}
