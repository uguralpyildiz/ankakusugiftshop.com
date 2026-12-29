/** Uygulama girişi: kataloğu yükler, sabit bölümleri kurar, adresleri görünümlere bağlar. */
import { $, on } from './lib/dom.js';
import { fallback, onRoute, parseHash, route, startRouter } from './router.js';
import * as catalog from './services/catalog.js';
import { subscribeFavorites } from './services/favorites.js';
import { mountHeader } from './components/header.js';
import { mountFloating, mountFooter } from './components/footer.js';
import { bindProductCards, syncFavorites } from './components/product-card.js';
import { bindPasswordToggles } from './components/form.js';
import { toast } from './components/toast.js';
import { homeView } from './views/home.js';
import { categoryView, collectionView, searchView, storeView } from './views/shop.js';
import { productView } from './views/product.js';
import { cartView } from './views/cart.js';
import { checkoutView } from './views/checkout.js';
import { confirmationView } from './views/confirmation.js';
import { forgotView, loginView, registerView } from './views/auth.js';
import { accountView } from './views/account/index.js';
import { favoritesView } from './views/favorites.js';
import { trackingView } from './views/tracking.js';
import { aboutView } from './views/pages/about.js';
import { blogView, postView } from './views/pages/blog.js';
import { contactView } from './views/pages/contact.js';
import { faqView } from './views/pages/faq.js';
import { policyView } from './views/pages/policy.js';
import { notFoundView } from './views/not-found.js';
import { POLICIES } from './data/policies.js';

function defineRoutes() {
  route('/', homeView);
  route('/magaza', storeView);
  route('/kategori/:id/:sub?', categoryView);
  route('/koleksiyon/:id', collectionView);
  route('/ara', searchView);
  route('/urun/:slug', productView);
  route('/sepet', cartView);
  route('/odeme', checkoutView);
  route('/siparis-onay/:no', confirmationView);
  route('/giris', loginView);
  route('/uye-ol', registerView);
  route('/sifremi-unuttum', forgotView);
  route('/hesabim/:section?/:id?', accountView);
  route('/favoriler', favoritesView);
  route('/siparis-takip', trackingView);
  route('/hakkimizda', aboutView);
  route('/iletisim', contactView);
  route('/sss', faqView);
  route('/blog', blogView);
  route('/blog/:slug', postView);
  Object.keys(POLICIES).forEach((slug) => route(`/${slug}`, policyView(slug)));
  fallback(notFoundView);
}

function bindGlobalActions() {
  bindProductCards();
  bindPasswordToggles();
  subscribeFavorites(() => syncFavorites());
  onRoute(() => syncFavorites());

  $('[data-skip]').addEventListener('click', (event) => {
    event.preventDefault();
    $('#main').focus();
  });

  on(document.body, 'click', '[data-copy]', async (event, button) => {
    const text = button.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
      toast(`${text} kopyalandı.`, { iconName: 'copy' });
    } catch {
      toast(`Kod: ${text}`, { iconName: 'tag' });
    }
  });
}

async function start() {
  await catalog.load();
  // Üst bölüm ana sayfada daha yüksektir; ölçüsü baştan doğru olursa açılışta uzamaz.
  document.body.dataset.header = parseHash().path === '/' ? 'overlay' : 'solid';
  mountHeader($('#header'));
  mountFooter($('#footer'));
  mountFloating($('#floating'));
  bindGlobalActions();
  defineRoutes();
  await startRouter();
}

start();
