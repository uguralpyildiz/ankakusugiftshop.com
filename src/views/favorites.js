/** Favoriler: üyelik gerektirmez; giriş yapıldıysa hesap menüsüyle birlikte açılır. */
import { html } from '../lib/html.js';
import { $, mount, on } from '../lib/dom.js';
import { getProduct, bestSellers } from '../services/catalog.js';
import { addToCart } from '../services/cart.js';
import { currentUser } from '../services/auth.js';
import { favoriteProducts, listAlerts, removeAlert, subscribeFavorites } from '../services/favorites.js';
import { defaultOptions, needsChoice, productGrid } from '../components/product-card.js';
import { openCart } from '../components/cart-drawer.js';
import { emptyState, picture } from '../components/ui.js';
import { accountShell, bindShell } from './account/shell.js';

const isReady = (product) => product.inStock && !needsChoice(product);

function alerts() {
  const list = listAlerts().filter((alert) => getProduct(alert.slug));
  if (!list.length) return '';
  return html`<section class="account-block" aria-labelledby="alerts-title"><h2 id="alerts-title">Haber beklediğiniz ürünler</h2>
    <ul class="mini-list mini-list--alerts">${list.map((alert) => {
      const product = getProduct(alert.slug);
      return html`<li><a href="#/urun/${product.slug}">${picture(`urun/${product.slug}/${product.variants[0].key}`, { sizes: '64px' })}<span><strong>${product.name}</strong><span class="small muted">${alert.type === 'price' ? 'Fiyatı düşünce' : 'Stoğa girince'} haber vereceğiz</span></span></a><button type="button" class="text-btn" data-remove-alert="${alert.slug}" data-type="${alert.type}">Vazgeç</button></li>`;
    })}</ul>
  </section>`;
}

function body(user) {
  const products = favoriteProducts();
  const ready = products.filter(isReady);
  if (!products.length) {
    return html`<h1>Favorilerim</h1>
      ${emptyState({ iconName: 'heart', title: 'Favori ürününüz yok', text: 'Beğendiğiniz ürünlerin üzerindeki kalbe basın, burada toplansınlar.', action: { path: '/magaza', label: 'Ürünlere bak' } })}
      ${alerts()}
      ${user ? '' : html`<div class="section-head"><h2>Çok satanlar</h2></div>${productGrid(bestSellers(4))}`}`;
  }
  return html`<div class="account-title"><div><h1>Favorilerim</h1><p class="muted">${products.length} ürün</p></div>
      ${ready.length > 1 ? html`<button type="button" class="btn btn--outline btn--small" data-add-all>${ready.length === products.length ? 'Hepsini sepete ekle' : `Hazır olan ${ready.length} ürünü sepete ekle`}</button>` : ''}</div>
    ${productGrid(products, { eagerCount: 4 })}
    ${alerts()}
    ${user ? '' : html`<p class="small muted favorites-note">Favorileriniz bu tarayıcıda durur. <a class="link" href="#/giris?donus=/favoriler">Giriş yaparsanız</a> hesabınızın menüsünden de ulaşırsınız.</p>`}`;
}

export async function favoritesView() {
  const user = currentUser();
  const page = user ? accountShell({ user, current: '/favoriler', content: body(user) }) : html`<div class="container favorites"><div data-content>${body(null)}</div></div>`;
  return {
    name: user ? 'account' : 'favorites',
    title: 'Favorilerim',
    html: page,
    mount(root, context) {
      const { signal } = context;
      if (user) bindShell(root, context);
      const box = () => $(user ? '.account__main' : '[data-content]', root);
      const redraw = () => mount(box(), body(user));
      subscribeFavorites(redraw, { signal });
      on(root, 'click', '[data-remove-alert]', (event, button) => { removeAlert(button.dataset.removeAlert, button.dataset.type); redraw(); }, { signal });
      on(root, 'click', '[data-add-all]', () => {
        const added = favoriteProducts().filter(isReady).map((product) => addToCart({ slug: product.slug, variant: product.variants.find((variant) => variant.stock).key, options: defaultOptions(product) })).filter((result) => result.ok);
        openCart({ added: added[0]?.id });
      }, { signal });
    },
  };
}
