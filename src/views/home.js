/** Ana sayfa */
import { attrs, html } from '../lib/html.js';
import { $, $$, mount, on } from '../lib/dom.js';
import { formatPrice } from '../lib/format.js';
import { CATEGORIES, RECIPIENTS, VARIANTS } from '../data/taxonomy.js';
import { STORE } from '../data/store-info.js';
import { bestSellers, browse, countIn, featuredReviews, getProduct, imagePath, inCategory, newArrivals, onSale } from '../services/catalog.js';
import { link } from '../router.js';
import { icon } from '../components/icons.js';
import { bindRails, productCard, productGrid, productRail, railControls } from '../components/product-card.js';
import { picture, stars, swatch } from '../components/ui.js';
import { FONTS, preloadPlate, renderPreview } from '../components/preview.js';
import { bindNewsletter, newsletter } from '../components/footer.js';

const TRUST = [
  ['gift', 'Premium kalite', 'Özenle seçilmiş malzemeler, ustalıkla üretilir.'],
  ['design', 'Kişiye özel tasarım', 'Sadece size özel, sadece sizin için.'],
  ['shield', 'Güvenli alışveriş', 'Güvenli ödeme ve kolay iade.'],
  ['truck', 'Hızlı teslimat', 'Türkiye’nin her yerine hızlı ve güvenli teslimat.'],
];

/** Koleksiyon görselindeki ürünlerin yeri: [slug, varyant, x %, y %] */
const HOTSPOTS = [
  ['damla-tealight-mumluk', 'beyaz', 52.2, 55],
  ['orman-amberi-mum', 'orman-amberi', 77.9, 62],
  ['deniz-feneri-gece-lambasi', 'beyaz', 92.1, 55],
];

const BUDGETS = [
  { value: '300', label: '300 TL’ye kadar' },
  { value: '500', label: '500 TL’ye kadar' },
  { value: '', label: 'bütçe sınırı olmadan' },
];

const DATIVE = { sevgiliye: 'Sevgilime', anneye: 'Anneme', babaya: 'Babama', arkadasa: 'Arkadaşıma', ogretmene: 'Öğretmenime', cocuga: 'Bir çocuğa', 'is-yerine': 'İş arkadaşıma' };

const hero = () => html`<section class="hero" aria-labelledby="hero-title">
  <picture class="hero__picture">
    <source media="(max-width: 47.5rem)" srcset="assets/img/hero-mobile-s.webp 650w, assets/img/hero-mobile.webp 1300w" sizes="100vw" width="1300" height="1300">
    <img src="assets/img/hero.webp" srcset="assets/img/hero-s.webp 1200w, assets/img/hero.webp 2400w" sizes="100vw" width="2400" height="1290" fetchpriority="high" alt="Mermer altlık üzerinde isimli zümrüt kupa ve vazo; yanında kokulu mum, altın çerçeve ve pleksi plaket">
  </picture>
  <div class="container hero__inner">
    <div class="hero__text">
      <p class="hero__motto">Her hediye bir anlam taşır</p>
      <h1 id="hero-title">Anlamlı Hediyeler. <span>Kişiye Özel Dokunuşlar.</span></h1>
      <p class="hero__lead">3D baskı dekoratif ürünler, kişiye özel hediyeler ve premium yaşam ürünlerini keşfedin.</p>
      <a class="btn btn--hero" href="#/magaza">Alışverişe başla ${icon('arrow-right')}</a>
    </div>
  </div>
  <div class="hero__trust"><ul class="container">
    ${TRUST.map(([name, title, text]) => html`<li>${icon(name)}<div><h2>${title}</h2><p>${text}</p></div></li>`)}
  </ul></div>
</section>`;

const categories = () => html`<section class="section container" aria-labelledby="cat-title">
  <div class="section-head"><h2 id="cat-title">Kategoriler</h2><a class="link" href="#/magaza">Bütün ürünler</a></div>
  <ul class="cats">
    ${CATEGORIES.map((category) => html`<li><a class="cat" href="#/kategori/${category.id}">
      <span class="cat__media">${picture(category.image, { sizes: '(max-width: 760px) 60vw, 280px', width: 1000, height: 1300 })}</span>
      <span class="cat__name">${category.name}</span>
      <span class="cat__count">${countIn(category.id)} ürün</span>
    </a></li>`)}
  </ul>
</section>`;

const rail = ({ id, title, text, products, more }) => html`<section class="section section--tight container" aria-labelledby="${id}-title">
  <div class="section-head">
    <div><h2 id="${id}-title">${title}</h2>${text ? html`<p>${text}</p>` : ''}</div>
    <div class="section-head__side"><a class="link" href="${more}">Tümünü gör</a>${railControls(id, title)}</div>
  </div>
  ${productRail(products, { id, label: title })}
</section>`;

function personal() {
  const product = getProduct('isme-ozel-zumrut-kupa');
  return html`<section class="personal" aria-labelledby="personal-title">
    <div class="personal__stage"><canvas width="1120" height="1400" role="img" aria-label="Kupanın canlı önizlemesi"></canvas></div>
    <div class="container personal__inner">
      <div class="personal__form">
        <h2 id="personal-title">Bir isim yazın, kupada görün</h2>
        <p>Yazdığınız isim altın yaldızla basılıyor. Burada nasıl görünüyorsa kupada da öyle duracak.</p>
        <label class="visually-hidden" for="personal-name">Kupadaki isim</label>
        <input class="personal__name" id="personal-name" type="text" maxlength="14" value="Mert" autocomplete="off" spellcheck="false" placeholder="İsim yazın">
        <div class="personal__row" role="group" aria-label="Yazı tipi">
          ${FONTS.map((font, index) => html`<button type="button" class="chip" data-font="${font.id}" aria-pressed="${String(index === 0)}" style="font-family:'${font.family}'">${font.name}</button>`)}
        </div>
        <div class="personal__row" role="group" aria-label="Kupa rengi">
          ${product.variants.map((variant, index) => html`<button type="button" class="dot" data-color="${variant.key}" aria-pressed="${String(index === 0)}" aria-label="${variant.label}" title="${variant.label}">${swatch(variant)}</button>`)}
          <span class="personal__color">${product.variants[0].label}</span>
        </div>
        <a class="btn" data-personal-link href="#/urun/${product.slug}">Bu kupayı hazırla, ${formatPrice(product.price)}</a>
      </div>
    </div>
  </section>`;
}

const finder = () => html`<section class="section container finder" aria-labelledby="finder-title">
  <h2 class="visually-hidden" id="finder-title">Hediye bulucu</h2>
  <form class="finder__sentence">
    <span class="finder__select"><select name="kime" aria-label="Kime hediye alıyorsunuz?">${RECIPIENTS.map((item) => html`<option value="${item.id}">${DATIVE[item.id]}</option>`)}</select></span>
    <span class="finder__select"><select name="butce" aria-label="Bütçeniz">${BUDGETS.map((item) => html`<option value="${item.value}" ${attrs({ selected: item.value === '500' })}>${item.label}</option>`)}</select></span>
    <span>bir hediye arıyorum.</span>
  </form>
  <div data-finder-result aria-live="polite"></div>
</section>`;

function finderResult({ kime, butce }) {
  const filters = { kime: [kime], ozellik: ['stokta'], max: butce ? Number(butce) : 0 };
  const { rows, total } = browse({ list: inCategory(''), filters });
  if (!total) return html`<p class="muted">Bu aralıkta ürün yok. Bütçeyi biraz artırmayı deneyin.</p>`;
  return html`${productGrid(rows.slice(0, 4))}<p class="finder__more"><a class="link" href="${link('/magaza', { kime, max: butce })}">Bu seçime uyan ${total} ürünün tamamını göster</a></p>`;
}

const collection = () => html`<section class="collection on-dark" aria-labelledby="collection-title">
  <img class="collection__img" src="assets/img/banner/isik-koku.webp" srcset="assets/img/banner/isik-koku-s.webp 1100w, assets/img/banner/isik-koku.webp 2200w" sizes="(max-width: 760px) 185vw, 100vw" width="2200" height="1000" alt="Loş ışıkta yanan iki mumluk, kokulu mum ve deniz feneri lambası" loading="lazy">
  <div class="collection__spots">
    ${HOTSPOTS.map(([slug, variant, x, y]) => {
      const product = getProduct(slug);
      return html`<div class="spot" style="--x:${x};--y:${y}">
        <button type="button" class="spot__btn" aria-expanded="false" aria-label="${product.name} bilgisini göster">${icon('plus', 'icon--sm')}</button>
        <a class="spot__card" href="#/urun/${slug}?renk=${variant}" hidden><img src="${imagePath(slug, variant, true)}" width="560" height="700" alt="" loading="lazy"><span>${product.name}<strong>${formatPrice(product.price)}</strong></span></a>
      </div>`;
    })}
  </div>
  <div class="container collection__text">
    <h2 id="collection-title">Işık ve Koku</h2>
    <p>Akşam olunca evi değiştiren küçük şeyler: mumlar, mumluklar, gece lambaları ve oda kokuları.</p>
    <a class="btn btn--gold" href="#/koleksiyon/isik-ve-koku">Koleksiyonu gör</a>
  </div>
</section>`;

const sale = () => html`<section class="sale" aria-labelledby="sale-title">
  <div class="container">
    <div class="section-head">
      <div><h2 id="sale-title">İndirimdekiler</h2><p>İlk siparişinizde <button type="button" class="code" data-copy="HOSGELDIN10">HOSGELDIN10 ${icon('copy', 'icon--sm')}</button> koduyla 300 TL üzeri sepete %10 daha indirim.</p></div>
      <div class="section-head__side"><a class="link" href="#/kategori/indirimli">Tümünü gör</a>${railControls('sale', 'İndirimdekiler')}</div>
    </div>
    ${productRail(onSale(8), { id: 'sale', label: 'İndirimdekiler' })}
  </div>
</section>`;

const campaigns = () => html`<section class="section container campaigns" aria-label="Kampanyalar">
  <a class="campaign campaign--wide" href="#/urun/anilar-hediye-kutusu">
    ${picture('urun/anilar-hediye-kutusu/2', { alt: 'İçinde isimli kupa ve mum olan zümrüt hediye kutusu', sizes: '(max-width: 760px) 100vw, 60vw' })}
    <div><h2>Kutusu, kurdelesi, notu hazır</h2><p>İsimli kupa, kokulu mum ve kuru çiçek tek kutuda.</p><span class="link">Anılar kutusunu incele</span></div>
  </a>
  <a class="campaign" href="#/urun/logolu-kurumsal-kupa">
    ${picture('urun/logolu-kurumsal-kupa/2', { alt: 'Şirket logolu beyaz kupalar', sizes: '(max-width: 760px) 100vw, 40vw' })}
    <div><h2>Ekibinize logolu kupa</h2><p>10 adetten başlıyor, baskıdan önce onayınızı alıyoruz.</p><span class="link">Kurumsal siparişe başla</span></div>
  </a>
</section>`;

const reviews = () => html`<section class="section section--tight container" aria-labelledby="review-title">
  <div class="section-head"><h2 id="review-title">Alanlar ne diyor?</h2></div>
  <ul class="quotes">
    ${featuredReviews().map((review) => html`<li class="quote">
      ${stars(review.rating)}<span class="visually-hidden">5 üzerinden ${review.rating}</span>
      <blockquote>${review.text}</blockquote>
      <a class="quote__product" href="#/urun/${review.product.slug}">
        <img src="${imagePath(review.product.slug, review.product.variants[0].key, true)}" width="560" height="700" alt="" loading="lazy">
        <span><strong>${review.author}</strong>${review.product.name}</span>
      </a>
    </li>`)}
  </ul>
</section>`;

const story = () => html`<section class="story container" aria-labelledby="story-title">
  <div class="story__media">${picture('banner/atolye', { alt: 'Ahşap kaide üzerinde altın rengi anka kuşu biblosu ve zümrüt vazo', sizes: '(max-width: 860px) 100vw, 50vw', width: 1400, height: 1500 })}</div>
  <div class="story__text">
    <h2 id="story-title">${STORE.slogan}</h2>
    <p>Anka Kuşu’nda ürünlerin çoğu rafta beklemez. Siparişiniz geldiğinde yazıcı çalışmaya başlar, kupanız basılır, plaketinize yazınız işlenir.</p>
    <p>Bu yüzden her paket birkaç gün sürer ve içindeki şey gerçekten size aittir.</p>
    <a class="link" href="#/hakkimizda">Atölyemizi tanıyın</a>
  </div>
</section>`;

const INSTAGRAM = [['kalp-kuyruklu-kedi-cifti', '2'], ['turk-kahvesi-fincan-seti', '2'], ['esnek-ahtapot', '2'], ['prizma-low-poly-vazo', '2'], ['emaye-kamp-kupasi', '2'], ['kapusonlu-kalemlik', '2']];
const instagram = () => html`<section class="section container insta" aria-labelledby="insta-title">
  <div class="section-head"><h2 id="insta-title">Instagram’da bizi izleyin</h2><a class="link" href="${STORE.instagram.url}" target="_blank" rel="noopener">@${STORE.instagram.handle}</a></div>
  <ul>${INSTAGRAM.map(([slug, image]) => html`<li><a href="#/urun/${slug}" aria-label="${getProduct(slug).name}"><img src="${imagePath(slug, image, true)}" width="560" height="700" alt="" loading="lazy"></a></li>`)}</ul>
</section>`;

export async function homeView() {
  return {
    name: 'home',
    header: 'overlay',
    title: '',
    html: html`
      ${hero()}
      ${categories()}
      ${rail({ id: 'best', title: 'Çok satanlar', products: bestSellers(8), more: link('/magaza', { sirala: 'populer' }) })}
      ${personal()}
      ${finder()}
      ${collection()}
      <section class="section container" aria-labelledby="new-title">
        <div class="section-head"><h2 id="new-title">Yeni gelenler</h2><a class="link" href="${link('/magaza', { sirala: 'yeni' })}">Tümünü gör</a></div>
        <div class="grid">${newArrivals(4).map((product) => productCard(product))}</div>
      </section>
      ${sale()}
      ${campaigns()}
      ${reviews()}
      ${story()}
      ${instagram()}
      ${newsletter()}`,
    mount: mountHome,
  };
}

function mountHome(root, { signal }) {
  bindRails(root, { signal });
  bindNewsletter(root, { signal });
  mountPersonal($('.personal', root), signal);

  const form = $('.finder__sentence', root);
  const result = $('[data-finder-result]', root);
  const update = () => mount(result, finderResult(Object.fromEntries(new FormData(form))));
  form.addEventListener('change', update, { signal });
  form.addEventListener('submit', (event) => event.preventDefault(), { signal });
  update();

  on(root, 'click', '.spot__btn', (event, button) => {
    const open = button.getAttribute('aria-expanded') === 'true';
    $$('.spot__btn', root).forEach((item) => { item.setAttribute('aria-expanded', 'false'); item.nextElementSibling.hidden = true; });
    if (!open) { button.setAttribute('aria-expanded', 'true'); button.nextElementSibling.hidden = false; }
  }, { signal });
}

function mountPersonal(section, signal) {
  const canvas = $('canvas', section);
  const input = $('.personal__name', section);
  const state = { variant: 'zumrut', custom: { text: input.value, font: FONTS[0].id } };
  let queued = false;
  const draw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; renderPreview(canvas, { plate: 'zumrut-kupa', ...state }).catch(() => {}); });
    $('[data-personal-link]', section).href = link('/urun/isme-ozel-zumrut-kupa', { renk: state.variant, yazi: state.custom.text, font: state.custom.font });
  };
  input.addEventListener('input', () => { state.custom.text = input.value.trim(); draw(); }, { signal });
  on(section, 'click', '[data-font]', (event, button) => {
    state.custom.font = button.dataset.font;
    $$('[data-font]', section).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    input.style.fontFamily = button.style.fontFamily;
    draw();
  }, { signal });
  on(section, 'click', '[data-color]', (event, button) => {
    state.variant = button.dataset.color;
    $$('[data-color]', section).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    $('.personal__color', section).textContent = VARIANTS[state.variant].label;
    draw();
  }, { signal });
  // Büyük görseller yalnızca bölüme yaklaşınca yüklenir.
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    draw();
    preloadPlate('zumrut-kupa', ['siyah', 'beyaz']);
  }, { rootMargin: '400px' });
  observer.observe(section);
  signal.addEventListener('abort', () => observer.disconnect());
}
