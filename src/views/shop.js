/** Mağaza, kategori, koleksiyon ve arama sonuçları. Dördü de aynı listeleme düzenini kullanır. */
import { attrs, cx, html } from '../lib/html.js';
import { $, $$, mount, on } from '../lib/dom.js';
import { createStore } from '../lib/storage.js';
import { formatPrice } from '../lib/format.js';
import { RULES } from '../data/store-info.js';
import { CATEGORIES, getCategory, getSub } from '../data/taxonomy.js';
import { COLLECTIONS, getCollection } from '../data/collections.js';
import { FACET_KEYS, POPULAR_SEARCHES, SORTS, allProducts, bestSellers, browse, countIn, facetItem, getProducts, inCategory, search } from '../services/catalog.js';
import { link, navigate, updateQuery } from '../router.js';
import { icon } from '../components/icons.js';
import { breadcrumbs, picture } from '../components/ui.js';
import { productCard, productGrid } from '../components/product-card.js';
import { openOverlay } from '../components/overlay.js';
import { rememberSearch } from '../components/search.js';
import { notFoundView } from './not-found.js';

const viewPreference = createStore('list-view', 'izgara');

/** Başlık bandının rengi, kategori fotoğrafındaki duvarın rengidir. */
const WALLS = {
  'cat/3d-baski': ['#e2e6d3', 'light'],
  'cat/dekoratif': ['#e9dcc9', 'light'],
  'cat/hediyelik': ['#eed0bc', 'light'],
  'cat/kisiye-ozel': ['#1b4329', 'dark'],
  'cat/indirimli': ['#f1c475', 'light'],
};

/* ------------------------------------------------------------------ adres ↔ durum */

const readFilters = (query) => ({
  min: Number(query.min) || 0,
  max: Number(query.max) || 0,
  ...Object.fromEntries(FACET_KEYS.map((key) => [key, (query[key] || '').split(',').filter((id) => id && facetItem(key, id))])),
});

const toQuery = ({ filters, sort, pages }, base) => ({
  ...base,
  sirala: sort === 'onerilen' ? '' : sort,
  min: filters.min || '',
  max: filters.max || '',
  ...Object.fromEntries(FACET_KEYS.map((key) => [key, filters[key].join(',')])),
  sayfa: pages > 1 ? pages : '',
});

const activeCount = (filters) => (filters.min || filters.max ? 1 : 0) + FACET_KEYS.reduce((sum, key) => sum + filters[key].length, 0);

/* ------------------------------------------------------------------ filtreler */

function priceFacet({ range, filters }) {
  const from = filters.min || range.min;
  const to = filters.max || range.max;
  return html`<details class="facet" open>
    <summary>Fiyat${icon('chevron-down', 'icon--sm')}</summary>
    <div class="facet__body">
      <div class="range" data-range data-min="${range.min}" data-max="${range.max}">
        <span class="range__fill"></span>
        <input type="range" name="min" min="${range.min}" max="${range.max}" step="10" value="${from}" aria-label="En düşük fiyat">
        <input type="range" name="max" min="${range.min}" max="${range.max}" step="10" value="${to}" aria-label="En yüksek fiyat">
      </div>
      <div class="range__fields">
        <label><span>En az</span><input type="text" inputmode="numeric" name="min-text" value="${from}"></label>
        <label><span>En çok</span><input type="text" inputmode="numeric" name="max-text" value="${to}"></label>
      </div>
    </div>
  </details>`;
}

const facetGroup = (facet, index) => html`<details class="facet" ${attrs({ open: index < 4 || facet.items.some((item) => item.checked) })}>
  <summary>${facet.title}${icon('chevron-down', 'icon--sm')}</summary>
  <ul class="facet__body ${facet.key === 'renk' ? 'facet__body--colors' : ''}">
    ${facet.items.map((item) => html`<li><label class="facet__item">
      <input type="checkbox" name="${facet.key}" value="${item.id}" ${attrs({ checked: item.checked, disabled: !item.count && !item.checked })}>
      ${item.hex ? html`<span class="swatch" style="background:${item.hex}"></span>` : ''}
      <span class="facet__name">${item.name}</span><span class="facet__count">${item.count}</span>
    </label></li>`)}
  </ul>
</details>`;

const facetForm = (result, filters) => html`<form class="facets" data-facets>
  ${priceFacet({ range: result.range, filters })}
  ${result.facets.map(facetGroup)}
</form>`;

/** Sayıları ve işaretleri yerinde günceller; böylece klavye odağı ve açık başlıklar korunur. */
function syncFacets(root, result, filters) {
  for (const facet of result.facets) {
    for (const item of facet.items) {
      const input = root.querySelector(`input[name="${facet.key}"][value="${item.id}"]`);
      if (!input) continue;
      input.checked = item.checked;
      input.disabled = !item.count && !item.checked;
      input.closest('label').querySelector('.facet__count').textContent = item.count;
    }
  }
  const box = $('[data-range]', root);
  if (!box) return;
  const [low, high] = $$('input', box);
  low.value = filters.min || box.dataset.min;
  high.value = filters.max || box.dataset.max;
  paintRange(root);
}

function paintRange(root) {
  const box = $('[data-range]', root);
  const [low, high] = $$('input', box);
  const min = Number(box.dataset.min);
  const span = Math.max(1, Number(box.dataset.max) - min);
  box.style.setProperty('--from', (low.value - min) / span);
  box.style.setProperty('--to', (high.value - min) / span);
  $('[name="min-text"]', root).value = low.value;
  $('[name="max-text"]', root).value = high.value;
}

/* ------------------------------------------------------------------ liste */

const activeChips = (filters) => {
  const chips = [];
  if (filters.min || filters.max) chips.push(['fiyat', '', filters.min && filters.max ? `${filters.min}–${formatPrice(filters.max)}` : filters.min ? `${formatPrice(filters.min)} ve üzeri` : `${formatPrice(filters.max)} ve altı`]);
  FACET_KEYS.forEach((key) => filters[key].forEach((id) => chips.push([key, id, facetItem(key, id).name])));
  if (!chips.length) return '';
  return html`<ul class="chips">${chips.map(([key, id, label]) => html`<li><button type="button" class="chip" data-remove="${key}" data-value="${id}" aria-label="${label} filtresini kaldır">${label}${icon('close')}</button></li>`)}
    <li><button type="button" class="text-btn" data-clear>Filtreleri temizle</button></li></ul>`;
};

const pager = (shown, total) => {
  if (!total) return '';
  const rest = total - shown;
  return html`<p>${total} üründen ${shown} tanesini gördünüz</p>
    <div class="pager__bar"><span style="width:${(shown / total) * 100}%"></span></div>
    ${rest > 0 ? html`<button type="button" class="btn btn--outline" data-more>${Math.min(rest, RULES.pageSize)} ürün daha göster</button>` : ''}`;
};

const noResults = () => html`<div class="shop__none">
  <h2>Bu seçime uyan ürün yok</h2>
  <p class="muted">Filtrelerden birini kaldırın ya da fiyat aralığını genişletin.</p>
  <button type="button" class="btn btn--outline" data-clear>Filtreleri temizle</button>
</div>`;

const viewButton = (id, label, iconName, current) => html`<button type="button" class="icon-btn" data-view="${id}" aria-pressed="${String(current === id)}" aria-label="${label}" title="${label}">${icon(iconName)}</button>`;

/* ------------------------------------------------------------------ ortak görünüm */

function shopView({ name = 'shop', title, head, list, query, base = {}, relevance = false, after = '' }) {
  const state = { filters: readFilters(query), sort: SORTS.some((sort) => sort.id === query.sirala) ? query.sirala : 'onerilen', pages: Math.max(1, Number(query.sayfa) || 1) };
  const compute = () => browse({ list, filters: state.filters, sort: state.sort, keepOrder: relevance });
  const result = compute();
  const shown = Math.min(result.total, state.pages * RULES.pageSize);
  const view = viewPreference.get();
  return {
    name,
    title,
    html: html`${head}
      <section class="shop container" aria-label="Ürün listesi">
        <aside class="shop__side" aria-label="Filtreler">${facetForm(result, state.filters)}</aside>
        <div class="shop__main">
      <h2 class="visually-hidden">Ürünler</h2>
          <div class="shop__bar">
            <p class="shop__count" aria-live="polite" data-count><strong>${result.total}</strong> ürün</p>
            <button type="button" class="btn btn--outline btn--small shop__filters" data-open-filters>${icon('sliders', 'icon--sm')}<span>Filtrele</span></button>
            <label class="shop__sort"><span>Sırala</span><span class="select"><select name="sirala" aria-label="Sıralama">
              ${SORTS.map((sort) => html`<option value="${sort.id}" ${attrs({ selected: sort.id === state.sort })}>${relevance && sort.id === 'onerilen' ? 'En ilgili' : sort.name}</option>`)}
            </select>${icon('chevron-down', 'icon--sm')}</span></label>
            <div class="shop__view" role="group" aria-label="Görünüm">${viewButton('izgara', 'Izgara görünümü', 'grid', view)}${viewButton('liste', 'Liste görünümü', 'list', view)}</div>
          </div>
          <div class="shop__active" data-active>${activeChips(state.filters)}</div>
          <div class="${cx('grid', view === 'liste' && 'grid--list')}" data-list>${result.total ? result.rows.slice(0, shown).map((product, index) => productCard(product, { eager: index < 3, sizes: '(max-width: 760px) 50vw, 360px' })) : noResults()}</div>
          <div class="pager" data-pager>${pager(shown, result.total)}</div>
        </div>
      </section>
      ${after}`,
    mount: (root, { signal }) => mountShop(root, { signal, state, compute, base }),
  };
}

function mountShop(root, { signal, state, compute, base }) {
  const side = $('.shop__side', root);
  const list = $('[data-list]', root);
  let drawer = null;
  let current = compute();

  const visible = () => Math.min(current.total, state.pages * RULES.pageSize);
  const cards = (from, to) => current.rows.slice(from, to).map((product) => productCard(product, { sizes: '(max-width: 760px) 50vw, 360px' })).join('');

  const updateChrome = () => {
    mount($('[data-count]', root), html`<strong>${current.total}</strong> ürün`);
    mount($('[data-pager]', root), pager(visible(), current.total));
    const count = activeCount(state.filters);
    $('.shop__filters span', root).textContent = count ? `Filtrele (${count})` : 'Filtrele';
    updateQuery(toQuery(state, base));
  };

  const commit = () => {
    state.pages = 1;
    current = compute();
    list.innerHTML = current.total ? cards(0, visible()) : String(noResults());
    mount($('[data-active]', root), activeChips(state.filters));
    syncFacets(side, current, state.filters);
    if (drawer) {
      syncFacets(drawer.body, current, state.filters);
      $('[data-show]', drawer.element).textContent = current.total ? `${current.total} ürünü göster` : 'Uyan ürün yok';
    }
    updateChrome();
  };

  const clear = () => { state.filters = readFilters({}); commit(); };

  const bindFacets = (element) => {
    paintRange(element);
    on(element, 'change', 'input[type="checkbox"]', (event, input) => {
      const chosen = state.filters[input.name];
      state.filters[input.name] = input.checked ? [...chosen, input.value] : chosen.filter((id) => id !== input.value);
      commit();
    }, { signal });
    const setPrice = (low, high) => {
      const { min, max } = $('[data-range]', element).dataset;
      const from = Math.max(Number(min), Math.min(low, high));
      const to = Math.min(Number(max), Math.max(low, high));
      state.filters.min = from > Number(min) ? from : 0;
      state.filters.max = to < Number(max) ? to : 0;
      commit();
    };
    on(element, 'input', 'input[type="range"]', (event, input) => {
      const [low, high] = $$('[data-range] input', element);
      if (Number(low.value) > Number(high.value) - 10) input.value = input === low ? Number(high.value) - 10 : Number(low.value) + 10;
      paintRange(element);
    }, { signal });
    on(element, 'change', 'input[type="range"]', () => {
      const [low, high] = $$('[data-range] input', element);
      setPrice(Number(low.value), Number(high.value));
    }, { signal });
    on(element, 'change', 'input[type="text"]', () => {
      const { min, max } = $('[data-range]', element).dataset;
      setPrice(parseInt($('[name="min-text"]', element).value, 10) || Number(min), parseInt($('[name="max-text"]', element).value, 10) || Number(max));
    }, { signal });
    on(element, 'submit', 'form', (event) => event.preventDefault(), { signal });
  };

  bindFacets(side);
  updateChrome();

  $('[data-open-filters]', root).addEventListener('click', () => {
    drawer = openOverlay({
      title: 'Filtrele', side: 'left', className: 'filter-drawer', content: facetForm(current, state.filters),
      footer: html`<div class="drawer-actions"><button type="button" class="btn btn--outline" data-clear>Temizle</button><button type="button" class="btn" data-close data-show>${current.total} ürünü göster</button></div>`,
      onClose: () => { drawer = null; },
    });
    bindFacets(drawer.body);
    on(drawer.element, 'click', '[data-clear]', clear);
  }, { signal });

  on(root, 'click', '[data-clear]', clear, { signal });
  on(root, 'click', '[data-remove]', (event, button) => {
    const { remove: key, value } = button.dataset;
    if (key === 'fiyat') { state.filters.min = 0; state.filters.max = 0; } else state.filters[key] = state.filters[key].filter((id) => id !== value);
    commit();
  }, { signal });

  on(root, 'change', 'select[name="sirala"]', (event, select) => { state.sort = select.value; commit(); }, { signal });

  on(root, 'click', '[data-view]', (event, button) => {
    const { view } = button.dataset;
    viewPreference.set(view);
    $$('[data-view]', root).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    list.classList.toggle('grid--list', view === 'liste');
  }, { signal });

  on(root, 'click', '[data-more]', () => {
    const from = visible();
    state.pages += 1;
    list.insertAdjacentHTML('beforeend', cards(from, visible()));
    updateChrome();
    $('.card__name a', list.children[from])?.focus({ preventScroll: true });
  }, { signal });

  const refine = $('[data-refine]', root);
  refine?.addEventListener('submit', (event) => {
    event.preventDefault();
    const term = $('input', refine).value.trim();
    if (!term) return;
    rememberSearch(term);
    navigate('/ara', { q: term });
  }, { signal });
}

/* ------------------------------------------------------------------ sayfa başlıkları */

const subLinks = (items) => html`<ul class="chips shop-head__subs">${items.map(({ path, label, count, current }) => html`<li><a class="chip" href="${link(path)}" ${attrs({ 'aria-current': current ? 'page' : null })}>${label}${count === undefined ? '' : html` <span class="chip__count">${count}</span>`}</a></li>`)}</ul>`;

function wallHead({ image, crumbs, title, intro, subs }) {
  const [wall, tone] = WALLS[image];
  return html`<header class="shop-head shop-head--${tone} ${tone === 'dark' ? 'on-dark' : ''}" style="--wall:${wall}">
    <div class="container shop-head__inner">
      <div class="shop-head__text">${breadcrumbs(crumbs)}<h1>${title}</h1><p>${intro}</p>${subs}</div>
      <div class="shop-head__media">${picture(image, { eager: true, sizes: '(max-width: 760px) 40vw, 420px', width: 1000, height: 1300 })}</div>
    </div>
  </header>`;
}

export async function categoryView({ params, query, path }) {
  const category = getCategory(params.id);
  const sub = params.sub ? (category?.virtual ? getCategory(params.sub) : getSub(params.id, params.sub)) : null;
  if (!category || (params.sub && !sub)) return notFoundView({ path });
  const root = `/kategori/${category.id}`;
  const children = category.virtual ? CATEGORIES.filter((entry) => !entry.virtual).map((entry) => ({ id: entry.id, name: entry.short })) : category.subs;
  const subs = subLinks([
    { path: root, label: 'Tümü', count: countIn(category.id), current: !sub },
    ...children.map((entry) => ({ path: `${root}/${entry.id}`, label: entry.name, count: countIn(category.id, entry.id), current: sub?.id === entry.id })).filter((entry) => entry.count),
  ]);
  const crumbs = [{ label: category.name, path: root }, ...(sub ? [{ label: sub.short || sub.name }] : [])];
  const heading = sub ? (category.virtual ? `İndirimli ${sub.name}` : sub.name) : category.name;
  return shopView({
    title: heading, query, list: inCategory(category.id, params.sub),
    head: wallHead({ image: category.image, crumbs, title: heading, intro: category.intro, subs }),
  });
}

export async function storeView({ query }) {
  const subs = subLinks(CATEGORIES.map((category) => ({ path: `/kategori/${category.id}`, label: category.short, count: countIn(category.id) })));
  const collections = html`<section class="section section--tight container" aria-labelledby="collections-title">
    <div class="section-head"><h2 id="collections-title">Koleksiyonlar</h2></div>
    <ul class="collections">${COLLECTIONS.map((collection) => html`<li><a class="collection-link" href="#/koleksiyon/${collection.id}">
      ${picture(collection.image, { width: 1000, height: 1300, sizes: '(max-width: 760px) 100vw, 33vw' })}
      <span><strong>${collection.name}</strong>${collection.products.length} ürün</span></a></li>`)}</ul>
  </section>`;
  return shopView({
    title: 'Mağaza', query, list: allProducts(), after: collections,
    head: html`<header class="shop-head shop-head--plain"><div class="container">${breadcrumbs([{ label: 'Mağaza' }])}<h1>Bütün ürünler</h1>${subs}</div></header>`,
  });
}

export async function collectionView({ params, query, path }) {
  const collection = getCollection(params.id);
  if (!collection) return notFoundView({ path });
  const subs = subLinks(COLLECTIONS.map((entry) => ({ path: `/koleksiyon/${entry.id}`, label: entry.name, count: entry.products.length, current: entry === collection })));
  return shopView({
    title: collection.name, query, list: getProducts(collection.products), relevance: true,
    head: wallHead({ image: collection.image, crumbs: [{ label: 'Mağaza', path: '/magaza' }, { label: collection.name }], title: collection.name, intro: collection.intro, subs }),
  });
}

export async function searchView({ query }) {
  const term = (query.q || '').trim();
  const list = search(term);
  const form = html`<form class="shop-search" data-refine role="search">${icon('search')}<input type="search" name="q" value="${term}" placeholder="Ürün, kategori ya da kişi arayın" aria-label="Arama" enterkeyhint="search"><button class="btn btn--small">Ara</button></form>`;
  const head = html`<header class="shop-head shop-head--plain"><div class="container">
    ${breadcrumbs([{ label: 'Arama' }])}<h1>${term ? html`“${term}” için sonuçlar` : 'Arama'}</h1>${form}
  </div></header>`;
  if (list.length) return shopView({ name: 'search', title: `${term} araması`, query, list, head, base: { q: term }, relevance: true });
  return {
    name: 'search',
    title: 'Arama',
    html: html`${head}<section class="container shop__empty">
      <p>${term ? 'Bu kelimeyle eşleşen ürün bulamadık. Daha kısa yazmayı ya da şunları deneyin:' : 'Sık aranan konulardan biriyle başlayabilirsiniz:'}</p>
      <ul class="chips">${POPULAR_SEARCHES.map((item) => html`<li><a class="chip" href="${link('/ara', { q: item })}">${item}</a></li>`)}</ul>
      <h2>Çok satanlar</h2>${productGrid(bestSellers(4))}
    </section>`,
    mount(root, { signal }) {
      $('[data-refine]', root).addEventListener('submit', (event) => {
        event.preventDefault();
        const value = $('[data-refine] input', root).value.trim();
        if (value) { rememberSearch(value); navigate('/ara', { q: value }); }
      }, { signal });
    },
  };
}
