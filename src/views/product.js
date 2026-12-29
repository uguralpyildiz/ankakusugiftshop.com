/** Ürün detay sayfası */
import { attrs, cx, html } from '../lib/html.js';
import { $, $$, bindSlides, mount, on, scrollStyle } from '../lib/dom.js';
import { formatArrival, formatDate, formatPrice, formatRating } from '../lib/format.js';
import { INSTALLMENTS, PAYMENT_METHODS, RULES, SHIPPING_METHODS, STORE } from '../data/store-info.js';
import { CITIES } from '../data/cities.js';
import { getVariant } from '../data/taxonomy.js';
import { createStore } from '../lib/storage.js';
import { boughtTogether, getProduct, getReviews, imagePath, maxQuantity, minQuantity, related, unitPrice } from '../services/catalog.js';
import { addToCart } from '../services/cart.js';
import { addRecent, hasAlert, recentProducts, removeAlert } from '../services/favorites.js';
import { deliveryWindow } from '../services/orders.js';
import { productMessage, shareLinks, whatsappLink } from '../services/share.js';
import { updateQuery } from '../router.js';
import { icon, cardLogos } from '../components/icons.js';
import { accordion, bindQuantity, breadcrumbs, picture, price, quantity, rating, stars, swatch } from '../components/ui.js';
import { bindRails, defaultOptions, favoriteButton, productGrid, productRail, railControls } from '../components/product-card.js';
import { hasPreview, renderPreview } from '../components/preview.js';
import { openCart } from '../components/cart-drawer.js';
import { toast } from '../components/toast.js';
import { openAlertForm, openReviewForm, openSizeGuide } from '../components/product-dialogs.js';
import { openLightbox } from '../components/lightbox.js';
import { bindPersonalizer, personalizer } from '../components/personalizer.js';
import { notFoundView } from './not-found.js';

const cityStore = createStore('city', 'İstanbul');

/* ------------------------------------------------------------------ parçalar */

function gallery(product, variant) {
  const shots = [variant.key, ...product.extra];
  const alt = (index) => (index === 0 ? `${product.name}${variant.swatch.length ? `, ${variant.label.toLocaleLowerCase('tr')}` : ''}` : `${product.name}, ${index + 1}. fotoğraf`);
  return html`<div class="gallery" data-gallery>
    ${shots.length > 1 ? html`<ul class="gallery__thumbs">${shots.map((shot, index) => html`<li><button type="button" data-slide="${index}" aria-label="${index + 1}. fotoğrafı göster" ${attrs({ 'aria-current': index === 0 ? 'true' : null })}><img src="${imagePath(product.slug, shot, true)}" width="560" height="700" alt=""></button></li>`)}</ul>` : ''}
    <div class="gallery__stage">
      <div class="gallery__track" data-track tabindex="0" role="group" aria-label="Ürün fotoğrafları">
        ${shots.map((shot, index) => html`<div class="slide" data-zoom="${index}">
          ${picture(`urun/${product.slug}/${shot}`, { alt: alt(index), eager: index === 0, sizes: '(max-width: 860px) 100vw, 50vw', className: 'slide__img' })}
          ${index === 0 && hasPreview(product) ? html`<canvas class="slide__canvas" width="1120" height="1400" data-stage hidden role="img" aria-label="Tasarımınızın önizlemesi"></canvas>` : ''}
        </div>`)}
      </div>
      <button type="button" class="round-btn gallery__zoom" data-open-lightbox aria-label="Fotoğrafı büyüt">${icon('zoom', 'icon--sm')}</button>
      ${shots.length > 1 ? html`<p class="gallery__count" aria-hidden="true"><span data-index>1</span> / ${shots.length}</p>` : ''}
    </div>
  </div>`;
}

function variantPicker(product, variant) {
  if (product.variants.length < 2) return '';
  const visual = product.variants.every((entry) => entry.swatch.length);
  return html`<fieldset class="pick" data-variants>
    <legend>${product.variantTitle || 'Renk'}: <span data-variant-label>${variant.label}</span></legend>
    <div class="${visual ? 'pick__dots' : 'pick__thumbs'}">
      ${product.variants.map((entry) => html`<label class="${cx(visual ? 'dot' : 'thumb', !entry.stock && 'is-out')}" title="${entry.label}${entry.stock ? '' : ', tükendi'}">
        <input class="visually-hidden" type="radio" name="varyant" value="${entry.key}" ${attrs({ checked: entry.key === variant.key })} aria-label="${entry.label}${entry.stock ? '' : ', tükendi'}">
        ${visual ? swatch(entry) : html`<img src="${imagePath(product.slug, entry.key, true)}" width="560" height="700" alt=""><span>${entry.label}</span>`}
      </label>`)}
    </div>
  </fieldset>`;
}

/** Telefonda galeri yukarıda kalır; yazılan isim, yazı alanının hemen üstünde de görünür. */
const livePreview = (product, variant) => (hasPreview(product) ? html`<div class="live" aria-hidden="true">
  <img src="${imagePath(product.slug, variant.key, true)}" width="560" height="700" alt="" loading="lazy" data-live-photo>
  <canvas width="840" height="1050" data-live hidden></canvas>
</div>` : '');

const optionPicker = (option, chosen) => html`<fieldset class="pick" data-field="option-${option.name}">
  <legend>${option.name}${chosen ? html`: <span data-option-label="${option.name}">${chosen}</span>` : html`<span data-option-label="${option.name}"></span>`}${option.guide ? html`<button type="button" class="text-btn pick__guide" data-size-guide>Beden tablosu</button>` : ''}</legend>
  <div class="pick__chips">${option.values.map((value) => html`<label class="size"><input class="visually-hidden" type="radio" name="secenek-${option.name}" data-option="${option.name}" value="${value.label}" ${attrs({ checked: value.label === chosen })}><span>${value.label}</span></label>`)}</div>
  <p class="field__note" data-option-error="${option.name}" role="alert"></p>
</fieldset>`;

function stockLine(variant) {
  if (!variant.stock) return html`<p class="stock stock--out">Bu seçenek tükendi</p>`;
  if (variant.stock <= 5) return html`<p class="stock stock--low">Son ${variant.stock} ürün</p>`;
  return html`<p class="stock">Stokta var</p>`;
}

function deliveryText(product, city) {
  const { start, end } = deliveryWindow({ prepare: product.makeDays, city });
  const make = product.personalization?.required ? 'Size özel hazırlanması' : 'Hazırlanması';
  return html`<p><strong>${formatArrival(start, end)}</strong> kapınızda.</p><p class="muted small">${make} ${product.makeDays} iş günü sürüyor, sonra kargoya veriyoruz.</p>`;
}

const delivery = (product) => html`<div class="delivery">
  ${icon('truck')}
  <div>
    <label class="delivery__city">Teslimat ili <span class="select select--inline"><select data-city aria-label="Teslimat ili">${CITIES.map((city) => html`<option ${attrs({ selected: city.name === cityStore.get() })}>${city.name}</option>`)}</select>${icon('chevron-down', 'icon--sm')}</span></label>
    <div data-delivery aria-live="polite">${deliveryText(product, cityStore.get())}</div>
  </div>
</div>`;

function paymentPanel(value) {
  const rows = INSTALLMENTS.filter((row) => value >= row.min);
  return html`<div class="pay-options">
    <p>${PAYMENT_METHODS.map((method) => method.name).join(', ').replace(/, ([^,]*)$/, ' ve $1')} ile ödeyebilirsiniz.</p>
    <table class="table"><caption class="visually-hidden">Vade farksız taksit seçenekleri</caption>
      <thead><tr><th scope="col">Taksit</th><th scope="col">Aylık</th><th scope="col">Toplam</th></tr></thead>
      <tbody>${rows.map((row) => html`<tr><td>${row.count === 1 ? 'Tek çekim' : `${row.count} taksit`}</td><td>${formatPrice(value / row.count)}</td><td>${formatPrice(value)}</td></tr>`)}</tbody>
    </table>
    ${rows.length < INSTALLMENTS.length ? html`<p class="small">Sepet toplamınız ${formatPrice(INSTALLMENTS[rows.length].min)} ve üzerindeyse ${INSTALLMENTS[rows.length].count} taksit açılır.</p>` : ''}
    <div class="card-logos">${cardLogos()}</div>
  </div>`;
}

function details(product, value) {
  const returnText = product.personalization?.required
    ? 'Bu ürün size özel üretildiği için cayma hakkı kapsamı dışındadır. Kusurlu, hasarlı ya da yazdığınızdan farklı gelirse yenisini ücretsiz gönderiyoruz.'
    : `Kullanılmamış ürünü teslimattan sonraki ${RULES.returnDays} gün içinde iade edebilir ya da değiştirebilirsiniz.`;
  return accordion([
    { title: 'Ürün özellikleri', body: html`<dl class="specs">${Object.entries(product.specs).map(([name, text]) => html`<dt>${name}</dt><dd>${text}</dd>`)}<dt>Marka</dt><dd>${product.brandName}</dd><dt>Ürün kodu</dt><dd>${product.code}</dd></dl>` },
    { title: 'Kargo ve iade', body: html`<p>${SHIPPING_METHODS[0].name} ${formatPrice(SHIPPING_METHODS[0].price)}, ${formatPrice(RULES.freeShippingLimit)} ve üzeri siparişlerde ücretsiz. ${SHIPPING_METHODS[1].name} ${formatPrice(SHIPPING_METHODS[1].price)}.</p><p>${returnText}</p><p><a class="link" href="#/kargo-teslimat">Kargo ayrıntıları</a> ve <a class="link" href="#/iade-degisim">iade koşulları</a></p>` },
    { title: 'Ödeme seçenekleri', body: html`<div data-payment-panel>${paymentPanel(value)}</div>` },
    product.care ? { title: 'Kullanım ve bakım', body: html`<p>${product.care}</p>` } : null,
  ], { open: 0 });
}

function bundle(product) {
  const others = boughtTogether(product);
  if (others.length < 2 || !product.inStock) return '';
  const items = [product, ...others];
  return html`<section class="section section--tight container bundle" aria-labelledby="bundle-title" data-bundle>
    <div class="section-head"><div><h2 id="bundle-title">Birlikte alınanlar</h2></div></div>
    <div class="bundle__row">
      <ul class="bundle__items">${items.map((item, index) => html`<li class="bundle__item">
        <a href="#/urun/${item.slug}">${picture(`urun/${item.slug}/${item.variants.find((entry) => entry.stock).key}`, { sizes: '220px', alt: item.name })}</a>
        <div class="check"><input type="checkbox" id="b-${index}" value="${item.slug}" ${attrs({ checked: true, disabled: index === 0 })}><label for="b-${index}">${index === 0 ? 'Bu ürün: ' : ''}${item.name}<strong>${formatPrice(unitPrice(item, defaultOptions(item)).price)}</strong></label></div>
      </li>`)}</ul>
      <div class="bundle__sum"><p>Toplam <strong data-bundle-total></strong></p><button type="button" class="btn btn--outline" data-bundle-add></button></div>
    </div>
  </section>`;
}

/* ------------------------------------------------------------------ yorumlar */

function reviewsBlock(product, sort = 'yeni') {
  const list = getReviews(product.slug);
  const head = html`<div class="section-head"><h2 id="reviews-title">Değerlendirmeler</h2><button type="button" class="btn btn--outline btn--small" data-write-review>Yorum yaz</button></div>`;
  if (!list.length) return html`${head}<p class="muted">Bu ürüne henüz yorum yazılmadı. Aldıysanız ilk yorumu siz yazabilirsiniz.</p>`;
  const sorted = sort === 'yeni' ? list : [...list].sort((a, b) => (sort === 'yuksek' ? b.rating - a.rating : a.rating - b.rating) || b.date.localeCompare(a.date));
  const counts = [5, 4, 3, 2, 1].map((value) => [value, list.filter((review) => review.rating === value).length]);
  return html`${head}
    <div class="reviews">
      <div class="reviews__summary">
        <p class="reviews__score">${formatRating(product.rating)}</p>
        ${stars(product.rating, { size: 'lg' })}
        <p class="muted small">${list.length} değerlendirme</p>
        <dl class="reviews__bars">${counts.map(([value, count]) => html`<div><dt>${value} yıldız</dt><dd><span class="bar"><span style="width:${(count / list.length) * 100}%"></span></span><span>${count}</span></dd></div>`)}</dl>
      </div>
      <div>
        ${list.length > 2 ? html`<label class="reviews__sort small muted">Sırala <span class="select select--inline"><select data-review-sort><option value="yeni">En yeni</option><option value="yuksek" ${attrs({ selected: sort === 'yuksek' })}>En yüksek puan</option><option value="dusuk" ${attrs({ selected: sort === 'dusuk' })}>En düşük puan</option></select>${icon('chevron-down', 'icon--sm')}</span></label>` : ''}
        <ul class="reviews__list">${sorted.map((review) => html`<li class="review">
          <div class="review__head">${stars(review.rating)}<span class="visually-hidden">5 üzerinden ${review.rating}</span><strong>${review.author}</strong><time class="muted tiny" datetime="${review.date}">${formatDate(review.date)}</time></div>
          <p>${review.text}</p>${review.variant && review.variant !== 'standart' ? html`<p class="tiny muted">${getVariant(review.variant)?.label}</p>` : ''}
        </li>`)}</ul>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ görünüm */

export async function productView({ params, query, path }) {
  const product = getProduct(params.slug);
  if (!product) return notFoundView({ path });

  const variant = product.variants.find((entry) => entry.key === query.renk) || product.variants.find((entry) => entry.stock) || product.variants[0];
  const options = defaultOptions(product);
  const unit = unitPrice(product, options);
  const similar = related(product, 8);
  const seen = recentProducts(product.slug).filter((item) => !similar.slice(0, 4).includes(item)).slice(0, 8);
  const initial = { text: query.yazi || '', font: query.font || '' };
  const share = shareLinks(product);

  return {
    name: 'product',
    title: product.name,
    html: html`<div class="container">
        ${breadcrumbs([{ label: product.categoryName, path: `/kategori/${product.category}` }, { label: product.subName, path: `/kategori/${product.category}/${product.sub}` }, { label: product.name }])}
        <div class="product">
          ${gallery(product, variant)}
          <div class="product__info">
            <h1>${product.name}</h1>
            <div class="product__meta">${rating(product, { href: '#yorumlar' })}<span class="muted tiny">${product.brandName}</span></div>
            <div class="product__price" data-price>${price({ ...unit, discount: product.discount }, { size: 'lg', showRate: true })}</div>
            <p class="product__summary">${product.summary}</p>

            <form class="buy" data-buy novalidate>
              ${variantPicker(product, variant)}
              ${(product.options || []).map((option) => optionPicker(option, options[option.name]))}
              ${personalizer(product, initial, livePreview(product, variant))}
              <div class="buy__row">
                <div data-quantity-slot>${quantity({ value: minQuantity(product), min: minQuantity(product), max: Math.max(1, maxQuantity(product, variant.key)) })}</div>
                <button type="submit" class="btn buy__submit" data-submit>Sepete ekle</button>
                ${favoriteButton(product, 'buy__fav')}
              </div>
              <div data-stock>${stockLine(variant)}</div>
              ${product.minQuantity ? html`<p class="small muted">En az ${product.minQuantity} adet sipariş alıyoruz.</p>` : ''}
            </form>

            <div class="product__contact">
              <a class="btn btn--whatsapp" data-whatsapp target="_blank" rel="noopener" href="#">${icon('whatsapp')}WhatsApp ile sipariş ver</a>
              <a class="btn btn--outline" href="tel:${STORE.phone.replace(/\s/g, '')}">${icon('phone', 'icon--sm')}Telefonla sipariş</a>
            </div>
            ${delivery(product)}
            <button type="button" class="text-btn product__alert" data-price-alert>${icon('bell', 'icon--sm')}<span></span></button>
            <div class="product__description">${product.description.map((text) => html`<p>${text}</p>`)}</div>
            ${details(product, unit.price)}
            <div class="share"><span class="small muted">Paylaş</span>
              <a class="icon-btn" href="${share.whatsapp}" target="_blank" rel="noopener" aria-label="WhatsApp’ta paylaş">${icon('whatsapp')}</a>
              <a class="icon-btn" href="${share.facebook}" target="_blank" rel="noopener" aria-label="Facebook’ta paylaş">${icon('facebook')}</a>
              <a class="icon-btn" href="${share.x}" target="_blank" rel="noopener" aria-label="X’te paylaş">${icon('x')}</a>
              <a class="icon-btn" href="${share.pinterest}" target="_blank" rel="noopener" aria-label="Pinterest’e kaydet">${icon('pinterest')}</a>
              <button type="button" class="icon-btn" data-copy-link aria-label="Bağlantıyı kopyala">${icon('copy')}</button>
            </div>
          </div>
        </div>
      </div>
      ${bundle(product)}
      <section class="section section--tight container" aria-labelledby="reviews-title" id="yorumlar" data-reviews>${reviewsBlock(product)}</section>
      <section class="section section--tight container" aria-labelledby="similar-title">
        <div class="section-head"><h2 id="similar-title">Benzer ürünler</h2>${railControls('similar', 'Benzer ürünler')}</div>
        ${productRail(similar, { id: 'similar', label: 'Benzer ürünler' })}
      </section>
      ${seen.length ? html`<section class="section section--tight container" aria-labelledby="seen-title"><div class="section-head"><h2 id="seen-title">Son baktıklarınız</h2>${seen.length > 4 ? railControls('seen', 'Son baktıklarınız') : ''}</div>${seen.length > 4 ? productRail(seen, { id: 'seen', label: 'Son baktıklarınız' }) : productGrid(seen)}</section>` : ''}
      <div class="buybar" data-buybar hidden><div class="container buybar__row"><img src="${imagePath(product.slug, variant.key, true)}" width="560" height="700" alt=""><p><strong>${product.name}</strong><span data-buybar-price>${formatPrice(unit.price)}</span></p><button type="button" class="btn" data-buybar-add>Sepete ekle</button></div></div>`,
    mount: (root, { signal }) => mountProduct(root, { product, variant, options, signal, initial, query }),
  };
}

function mountProduct(root, { product, variant, options, signal, initial, query }) {
  addRecent(product.slug);
  bindRails(root, { signal });

  const state = { variant, options: { ...options }, quantity: minQuantity(product), custom: null };
  const buy = $('[data-buy]', root);
  const track = $('[data-track]', root);
  const canvas = $('[data-stage]', root);
  const live = $('[data-live]', root);
  const submit = $('[data-submit]', root);
  const unit = () => unitPrice(product, state.options);

  /* -------------------------------------------------- galeri */
  const slides = $$('.slide', track);
  const markSlide = (index) => {
    $$('[data-slide]', root).forEach((button) => { if (Number(button.dataset.slide) === index) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current'); });
    const counter = $('[data-index]', root);
    if (counter) counter.textContent = index + 1;
  };
  const strip = bindSlides(track, { count: slides.length, onChange: markSlide, signal });
  window.addEventListener('resize', () => strip.go(strip.current(), 'instant'), { signal });
  track.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    strip.step(event.key === 'ArrowRight' ? 1 : -1);
  }, { signal });
  on(root, 'click', '[data-slide]', (event, button) => strip.go(Number(button.dataset.slide)), { signal });

  // İmleç fotoğrafın üzerindeyken yakınlaştırma; tıklayınca tam ekran.
  if (window.matchMedia('(hover: hover) and (min-width: 54rem)').matches) {
    on(track, 'pointermove', '.slide', (event, slide) => {
      const box = slide.getBoundingClientRect();
      slide.style.setProperty('--zx', `${((event.clientX - box.left) / box.width) * 100}%`);
      slide.style.setProperty('--zy', `${((event.clientY - box.top) / box.height) * 100}%`);
      slide.classList.add('is-zoomed');
    }, { signal });
    slides.forEach((slide) => slide.addEventListener('pointerleave', () => slide.classList.remove('is-zoomed'), { signal }));
  }
  const openZoom = (index) => openLightbox({
    title: product.name, index,
    items: slides.map((slide, order) => (order === 0 && canvas && !canvas.hidden ? { canvas } : { src: imagePath(product.slug, order === 0 ? state.variant.key : product.extra[order - 1]), alt: $('img', slide).alt })),
  });
  on(track, 'click', '.slide', (event, slide) => openZoom(Number(slide.dataset.zoom)), { signal });
  $('[data-open-lightbox]', root).addEventListener('click', () => openZoom(strip.current()), { signal });

  /* -------------------------------------------------- canlı önizleme */
  const drawPreview = () => {
    if (!canvas) return;
    if (!state.custom) { canvas.hidden = true; live.hidden = true; return; }
    renderPreview(canvas, { plate: product.personalization.plate, variant: state.variant.key, custom: state.custom })
      .then(() => {
        canvas.hidden = !state.custom;
        live.hidden = canvas.hidden;
        live.getContext('2d').drawImage(canvas, 0, 0, live.width, live.height);
      })
      .catch(() => { canvas.hidden = true; live.hidden = true; });
  };

  /* -------------------------------------------------- fiyat, stok, bağlantılar */
  const syncWhatsapp = () => {
    $('[data-whatsapp]', root).href = whatsappLink(productMessage({ product, variant: state.variant, options: state.options, custom: state.custom, quantity: state.quantity, price: unit().price }));
  };
  const syncPrice = () => {
    const value = unit();
    mount($('[data-price]', root), price({ ...value, discount: product.discount }, { size: 'lg', showRate: true }));
    $('[data-buybar-price]', root).textContent = formatPrice(value.price);
    mount($('[data-payment-panel]', root), paymentPanel(value.price * state.quantity));
    syncWhatsapp();
  };
  const syncStock = () => {
    const { stock, key } = state.variant;
    mount($('[data-stock]', root), stockLine(state.variant));
    submit.textContent = stock ? 'Sepete ekle' : hasAlert(product.slug, 'stock', key) ? 'Gelince haber vereceğiz' : 'Gelince haber ver';
    submit.classList.toggle('btn--outline', !stock);
    $('[data-buybar-add]', root).textContent = stock ? 'Sepete ekle' : 'Haber ver';
    mount($('[data-quantity-slot]', root), quantity({ value: minQuantity(product), min: minQuantity(product), max: Math.max(1, maxQuantity(product, key)) }));
    state.quantity = minQuantity(product);
    $('[data-quantity-slot]', root).hidden = !stock;
  };

  const selectVariant = (key) => {
    state.variant = product.variants.find((entry) => entry.key === key);
    $('[data-variant-label]', root).textContent = state.variant.label;
    const image = $('.slide__img', slides[0]);
    image.srcset = `${imagePath(product.slug, key, true)} 560w, ${imagePath(product.slug, key)} 1120w`;
    image.src = imagePath(product.slug, key);
    const thumb = $('[data-slide="0"] img', root);
    if (thumb) thumb.src = imagePath(product.slug, key, true);
    $$('.buybar img, [data-live-photo]', root).forEach((element) => { element.src = imagePath(product.slug, key, true); });
    strip.go(0);
    drawPreview();
    syncStock();
    syncPrice();
    updateQuery({ renk: key });
  };
  on(root, 'change', 'input[name="varyant"]', (event, input) => selectVariant(input.value), { signal });
  on(root, 'change', '[data-option]', (event, input) => {
    state.options[input.dataset.option] = input.value;
    const label = $(`[data-option-label="${input.dataset.option}"]`, root);
    label.textContent = label.previousSibling?.textContent.endsWith(': ') ? input.value : `: ${input.value}`;
    $(`[data-option-error="${input.dataset.option}"]`, root).textContent = '';
    syncPrice();
  }, { signal });
  bindQuantity(buy, (value) => { state.quantity = value; syncPrice(); }, { signal });

  const personal = bindPersonalizer(root, {
    product, signal, initial,
    onChange: (custom, { reveal }) => { state.custom = custom; if (reveal && canvas) strip.go(0); drawPreview(); syncWhatsapp(); },
  });

  /* -------------------------------------------------- sepete ekleme */
  const missingOption = () => (product.options || []).find((option) => !state.options[option.name]);
  /** @returns {string} eklenen satırın kimliği; eksik alan varsa boş */
  const add = ({ open = true } = {}) => {
    if (!state.variant.stock) { openAlertForm({ product, variant: state.variant, type: 'stock', onDone: syncStock }); return ''; }
    const missing = missingOption();
    if (missing) {
      const note = $(`[data-option-error="${missing.name}"]`, root);
      note.textContent = `Devam etmek için ${missing.name.toLocaleLowerCase('tr')} seçin.`;
      const group = note.closest('fieldset');
      group.scrollIntoView({ block: 'center', behavior: scrollStyle() });
      $('input', group).focus({ preventScroll: true });
      return '';
    }
    const custom = personal.read();
    if (custom === false) return '';
    const result = addToCart({ slug: product.slug, variant: state.variant.key, options: state.options, quantity: state.quantity, custom });
    if (!result.ok) { toast(result.message, { iconName: 'alert' }); return ''; }
    if (open) openCart({ added: result.id });
    return result.id;
  };
  buy.addEventListener('submit', (event) => { event.preventDefault(); add(); }, { signal });
  $('[data-buybar-add]', root).addEventListener('click', () => add(), { signal });

  /* -------------------------------------------------- diğer etkileşimler */
  on(root, 'change', '[data-city]', (event, select) => { cityStore.set(select.value); mount($('[data-delivery]', root), deliveryText(product, select.value)); }, { signal });
  on(root, 'click', '[data-size-guide]', openSizeGuide, { signal });
  on(root, 'click', '[data-copy-link]', async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Bağlantı kopyalandı.', { iconName: 'copy' }); } catch { toast('Bağlantıyı adres çubuğundan kopyalayabilirsiniz.', { iconName: 'info' }); }
  }, { signal });
  on(root, 'click', 'a[href="#yorumlar"]', (event) => { event.preventDefault(); $('[data-reviews]', root).scrollIntoView({ behavior: scrollStyle() }); }, { signal });

  const alertButton = $('[data-price-alert]', root);
  const syncAlert = () => { $('span', alertButton).textContent = hasAlert(product.slug, 'price') ? 'Fiyat düşünce haber vereceğiz. Vazgeç' : 'Fiyatı düşünce haber ver'; };
  alertButton.addEventListener('click', () => {
    if (hasAlert(product.slug, 'price')) { removeAlert(product.slug, 'price'); syncAlert(); toast('Fiyat bildirimi kapatıldı.', { iconName: 'bell' }); return; }
    openAlertForm({ product, variant: state.variant, type: 'price', onDone: syncAlert });
  }, { signal });

  const reviews = $('[data-reviews]', root);
  on(reviews, 'change', '[data-review-sort]', (event, select) => { mount(reviews, reviewsBlock(product, select.value)); $('[data-review-sort]', reviews).focus(); }, { signal });
  on(reviews, 'click', '[data-write-review]', () => openReviewForm({ product, onDone: () => mount(reviews, reviewsBlock(getProduct(product.slug))) }), { signal });

  mountBundle(root, { product, state, add, signal });

  /* -------------------------------------------------- telefonda alta yapışan satın alma çubuğu */
  const bar = $('[data-buybar]', root);
  bar.hidden = false;
  // Gözlem alanı aşağı doğru uzatılır; düğme yalnızca ekranın üstünden çıkınca “görünmez” sayılır, ani kaydırmada çubuk asılı kalmaz.
  const observer = new IntersectionObserver(([entry]) => {
    bar.classList.toggle('is-visible', !entry.isIntersecting);
    document.body.classList.toggle('has-buybar', !entry.isIntersecting);
  }, { rootMargin: '0px 0px 1000000px 0px' });
  observer.observe(submit);
  signal.addEventListener('abort', () => { observer.disconnect(); document.body.classList.remove('has-buybar'); });

  syncStock();
  syncPrice();
  syncAlert();
  if (query.yazi || query.font) updateQuery({ renk: state.variant.key });
}

/** Birlikte alınanlar: önce sayfadaki ürün kendi denetiminden geçer, sonra seçili diğerleri eklenir. */
function mountBundle(root, { product, state, add, signal }) {
  const section = $('[data-bundle]', root);
  if (!section) return;
  const chosen = () => $$('input:checked', section).map((input) => getProduct(input.value));
  const sync = () => {
    const list = chosen();
    const total = list.reduce((sum, item) => sum + (item.slug === product.slug ? unitPrice(product, state.options).price : unitPrice(item, defaultOptions(item)).price), 0);
    $('[data-bundle-total]', section).textContent = formatPrice(total);
    $('[data-bundle-add]', section).textContent = list.length > 1 ? `${list.length} ürünü sepete ekle` : 'Sepete ekle';
  };
  section.addEventListener('change', sync, { signal });
  root.addEventListener('change', sync, { signal });
  $('[data-bundle-add]', section).addEventListener('click', () => {
    const id = add({ open: false });
    if (!id) return;
    chosen().filter((item) => item.slug !== product.slug).forEach((item) => addToCart({ slug: item.slug, variant: item.variants.find((entry) => entry.stock).key, options: defaultOptions(item) }));
    openCart({ added: id });
  }, { signal });
  sync();
}
