/** Arama paneli: yazdıkça ürün ve kategori önerir, son aramaları hatırlar. */
import { html, raw, escapeHtml } from '../lib/html.js';
import { $, debounce, mount } from '../lib/dom.js';
import { createStore } from '../lib/storage.js';
import { formatPrice, normalize } from '../lib/format.js';
import { POPULAR_SEARCHES, bestSellers, imagePath, suggest } from '../services/catalog.js';
import { link, navigate } from '../router.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { icon } from './icons.js';

const history = createStore('searches', []);

export function rememberSearch(term) {
  const text = term.trim();
  if (text.length < 2) return;
  history.set((list) => [text, ...list.filter((item) => normalize(item) !== normalize(text))].slice(0, 5));
}

/** Eşleşen parçayı vurgular; Türkçe karakter farkını gözetmez. */
function highlight(text, query) {
  const terms = normalize(query).split(' ').filter(Boolean);
  return raw(text.split(/(\s+)/).map((word) => {
    const plain = normalize(word);
    const term = terms.find((entry) => plain.startsWith(entry));
    return term ? `<mark>${escapeHtml(word.slice(0, term.length))}</mark>${escapeHtml(word.slice(term.length))}` : escapeHtml(word);
  }).join(''));
}

const productRow = (product, query = '') => html`<li><a class="result" href="#/urun/${product.slug}">
  <img src="${imagePath(product.slug, product.variants[0].key, true)}" width="560" height="700" alt="" loading="lazy">
  <span class="result__name">${query ? highlight(product.name, query) : product.name}</span>
  <span class="result__price">${formatPrice(product.price)}</span>
</a></li>`;

const chip = (term) => html`<li><a class="chip" href="${link('/ara', { q: term })}" data-term="${term}">${term}</a></li>`;

function idleView() {
  const recent = history.get();
  return html`<div class="search-grid">
    <div class="search-side">
      ${recent.length ? html`<div><div class="search-head"><h3>Son aramalar</h3><button type="button" class="text-btn" data-clear-history>Temizle</button></div><ul class="chips">${recent.map(chip)}</ul></div>` : ''}
      <div><h3>Sık aranan</h3><ul class="chips">${POPULAR_SEARCHES.map(chip)}</ul></div>
    </div>
    <div><h3>Çok satanlar</h3><ul class="results">${bestSellers(6).map((product) => productRow(product))}</ul></div>
  </div>`;
}

function resultView(query) {
  const { products, categories, total } = suggest(query);
  if (!total && !categories.length) {
    return html`<div class="search-none"><p><strong>“${query}”</strong> için ürün bulamadık.</p><p class="muted">Daha kısa bir kelime deneyin ya da sık aranan konulardan birini seçin.</p><ul class="chips">${POPULAR_SEARCHES.map(chip)}</ul></div>`;
  }
  return html`<div class="search-grid">
    <div class="search-side">
      ${categories.length ? html`<div><h3>Kategoriler</h3><ul class="search-links">${categories.map((entry) => html`<li><a href="#${entry.path}"><span>${highlight(entry.label, query)}</span>${entry.parent ? html`<span class="muted tiny">${entry.parent}</span>` : ''}</a></li>`)}</ul></div>` : ''}
      ${total ? html`<a class="link" href="${link('/ara', { q: query })}" data-term="${query}">${total} ürünün tamamını göster</a>` : ''}
    </div>
    <div>${products.length ? html`<h3>Ürünler</h3><ul class="results">${products.map((product) => productRow(product, query))}</ul>` : ''}</div>
  </div>`;
}

export function openSearch(initial = '') {
  const overlay = openOverlay({
    title: 'Arama', side: 'top', className: 'search', hideTitle: true, initialFocus: 'input',
    content: html`<form class="search-form" role="search">
      ${icon('search')}
      <input type="search" name="q" value="${initial}" placeholder="Ne arıyorsunuz?" aria-label="Ürün, kategori ya da kişi arayın" autocomplete="off" enterkeyhint="search">
      <button type="submit" class="btn btn--small">Ara</button>
    </form>
    <div class="search-body" aria-live="polite"></div>`,
  });
  const { body } = overlay;
  const input = $('input', body);
  const target = $('.search-body', body);
  const render = () => mount(target, input.value.trim() ? resultView(input.value.trim()) : idleView());
  render();

  input.addEventListener('input', debounce(render, 120));
  $('form', body).addEventListener('submit', (event) => {
    event.preventDefault();
    const term = input.value.trim();
    if (!term) { input.focus(); return; }
    rememberSearch(term);
    closeOverlay();
    navigate('/ara', { q: term });
  });
  body.addEventListener('click', (event) => {
    if (event.target.closest('[data-clear-history]')) { history.reset(); render(); input.focus(); return; }
    const anchor = event.target.closest('a');
    if (!anchor) return;
    if (anchor.dataset.term) rememberSearch(anchor.dataset.term);
    closeOverlay();
  });
  // Ok tuşlarıyla sonuçlar arasında gezinme
  body.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [input, ...target.querySelectorAll('a')];
    const index = items.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
}
