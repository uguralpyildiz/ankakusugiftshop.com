/* Bu dosya tools/bundle.py ile üretildi; elle düzenlemeyin, src/ klasörünü düzenleyin. */
(() => {
'use strict';

// ---- lib/dom.js
const m0 = (() => {
/** DOM kısayolları ve olay devri (event delegation). */
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function mount(element, markup) {
  element.innerHTML = String(markup);
  return element;
}

/** `selector` ile eşleşen alt öğelerdeki olayları tek dinleyiciyle yakalar. */
function on(root, type, selector, handler, options = {}) {
  root.addEventListener(type, (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && root.contains(target)) handler(event, target);
  }, options);
}

function debounce(fn, wait = 180) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Koddan yapılan kaydırmalar da “hareketi azalt” tercihine uyar. */
const scrollStyle = () => (prefersReducedMotion() ? 'instant' : 'smooth');

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Açık panelde klavye odağını içeride tutar; kapatıldığında önceki öğeye geri verir. */
function trapFocus(container) {
  const previous = document.activeElement;
  const visible = () => $$(FOCUSABLE, container).filter((el) => el.offsetParent !== null);
  function onKeydown(event) {
    if (event.key !== 'Tab') return;
    const items = visible();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  container.addEventListener('keydown', onKeydown);
  return () => {
    container.removeEventListener('keydown', onKeydown);
    if (previous instanceof HTMLElement && document.contains(previous)) previous.focus({ preventScroll: true });
  };
}

/**
 * Her biri tam genişlikte slaytlardan oluşan yatay şerit.
 * Gidilen slaytı hatırlar; oklara art arda basıldığında adım kaybolmaz.
 */
function bindSlides(track, { count, onChange, signal }) {
  let target = 0;
  let settle = 0;
  const clamp = (index) => Math.max(0, Math.min(count - 1, index));
  const position = () => clamp(Math.round(track.scrollLeft / Math.max(1, track.clientWidth)));
  const go = (index, behavior = scrollStyle()) => {
    target = clamp(index);
    track.scrollTo({ left: target * track.clientWidth, behavior });
  };
  track.addEventListener('scroll', () => {
    onChange(position());
    clearTimeout(settle);
    settle = setTimeout(() => { target = position(); }, 160);
  }, { signal, passive: true });
  return { go, step: (delta) => go(target + delta), current: () => target };
}

let locks = 0;
/** Çekmece ve pencere açıkken arka planın kaymasını durdurur. */
function lockScroll() {
  locks += 1;
  document.documentElement.classList.add('is-locked');
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks -= 1;
    if (locks === 0) document.documentElement.classList.remove('is-locked');
  };
}
return { $, $$, mount, on, debounce, prefersReducedMotion, scrollStyle, trapFocus, bindSlides, lockScroll };
})();

// ---- router.js
const m1 = (() => {
const { $, mount, prefersReducedMotion } = m0;
/**
 * Hash tabanlı yönlendirici: sunucu ayarı gerektirmeden, dosyadan açıldığında da çalışır.
 * Her görünüm şu nesneyi döndürür:
 *   { title, name, html, header?: 'overlay', mount?(root, { signal, params, query }) }
 * `signal`, sayfadan ayrılınca iptal edilir; görünümün bağladığı dinleyiciler böylece temizlenir.
 */

const BRAND = 'Anka Kuşu Gift Shop';
const routes = [];
let notFound = null;
let controller = null;
let currentHash = '';
let currentIndex = -1;
let navigationId = 0;
const scrollPositions = new Map();
const afterListeners = new Set();

function route(pattern, load) {
  const names = [];
  const source = pattern.replace(/\/:([a-z]+)(\?)?/gi, (_, name, optional) => {
    names.push(name);
    return optional ? '(?:/([^/]*))?' : '/([^/]+)';
  });
  routes.push({ regex: new RegExp(`^${source}/?$`), names, load });
}

function fallback(load) { notFound = load; }

function parseHash(hash = location.hash) {
  const [path, search = ''] = hash.replace(/^#/, '').split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(search)) };
}

function link(path, query = {}) {
  const filled = Object.entries(query).filter(([, value]) => value !== '' && value !== null && value !== undefined);
  const search = new URLSearchParams(filled).toString();
  return `#${path}${search ? `?${search}` : ''}`;
}

function navigate(path, query, { replace = false } = {}) {
  const target = path.startsWith('#') ? path : link(path, query);
  if (replace) { history.replaceState(history.state, '', target); render(); }
  else if (location.hash === target) render();
  else location.hash = target;
}

/** Sayfayı yeniden çizmeden adres çubuğundaki sorguyu günceller (filtre ve sıralama için). */
function updateQuery(query) {
  history.replaceState(history.state, '', link(parseHash().path, query));
  currentHash = location.hash;
}

const onRoute = (listener) => afterListeners.add(listener);
const refresh = () => render({ keepScroll: true });

/** Bozuk yazılmış bir adres (%) sayfayı düşürmesin. */
function decode(text) {
  try { return decodeURIComponent(text); } catch { return text; }
}

function resolve(path) {
  for (const entry of routes) {
    const match = entry.regex.exec(path);
    if (match) {
      const params = {};
      entry.names.forEach((name, i) => { params[name] = decode(match[i + 1] || ''); });
      return { load: entry.load, params };
    }
  }
  return { load: notFound, params: {} };
}

async function render({ keepScroll = false } = {}) {
  const id = (navigationId += 1);
  const { path, query } = parseHash();
  const { load, params } = resolve(path);
  const root = $('#main');
  let view;
  try {
    view = await load({ params, query, path });
  } catch (error) {
    console.error(error);
    view = await notFound({ params, query, path });
  }
  if (id !== navigationId) return;
  if (view.redirect) { navigate(view.redirect, view.query, { replace: true }); return; }

  // Geri/ileri tuşuyla gelinen kayıtta history.state doludur: eski kaydırma konumuna dönülür.
  const known = history.state?.index;
  const index = known ?? currentIndex + 1;
  if (known === undefined) history.replaceState({ index }, '');
  const restored = known !== undefined && known !== currentIndex ? scrollPositions.get(index) : undefined;

  const swap = () => {
    controller?.abort();
    controller = new AbortController();
    mount(root, view.html);
    document.title = view.title ? `${view.title} | ${BRAND}` : `${BRAND} | Anlamlı hediyeler, kişiye özel dokunuşlar`;
    document.body.dataset.header = view.header || 'solid';
    document.body.dataset.view = view.name || '';
    currentHash = location.hash;
    currentIndex = index;
    view.mount?.(root, { signal: controller.signal, params, query, path });
    if (!keepScroll) window.scrollTo({ top: restored || 0, behavior: 'instant' });
    afterListeners.forEach((listener) => listener({ path, query, view }));
  };

  // İlk açılışta geçiş yapılmaz; yoksa boş sayfa bir an görünür.
  const opening = currentIndex < 0;
  const animate = document.startViewTransition && !opening && !prefersReducedMotion() && !keepScroll && !document.hidden;
  if (animate) {
    const transition = document.startViewTransition(swap);
    transition.ready.catch(() => {});
    transition.finished.catch(() => {});
    await transition.updateCallbackDone;
  } else {
    swap();
  }

  if (!keepScroll && restored === undefined && navigationId > 1) {
    const heading = $('h1', root);
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
}

function startRouter() {
  history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', () => { if (location.hash !== currentHash) render(); });
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { scrollPositions.set(currentIndex, window.scrollY); ticking = false; });
  }, { passive: true });
  return render();
}
return { route, fallback, parseHash, link, navigate, updateQuery, onRoute, refresh, startRouter };
})();

// ---- data/products/3d-baski.js
const m2 = (() => {
/** 3D baskı ürünler. Alanların açıklaması: ./index.js */
const defaultExport = [
  {
    code: 'AK-3101', slug: 'low-poly-kartal-biblo', name: 'Low Poly Kartal Biblo', sub: 'biblo-figur', brand: 'anka-atolye',
    price: 549, added: '2026-10-18', sold: 164,
    summary: 'Keskin yüzeylerden oluşan, masada ve rafta dik duran kartal biblo.',
    description: [
      'Kartalın tüyleri yerine düz yüzeyler var. Işık her yüzeyde farklı kırıldığı için biblo, bulunduğu yere göre gün içinde değişir.',
      'Gövde, baş ve pençeler ayrı renklerde basılıp elle birleştirilir. Boya kullanılmadığından rengi zamanla soyulmaz.',
    ],
    variants: [['siyah-beyaz', 14], ['altin', 6], ['antrasit', 9]],
    options: [{ name: 'Boy', values: [{ label: '15 cm', delta: -150 }, { label: '24 cm', delta: 0 }], selected: 1 }],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['babaya', 'arkadasa', 'is-yerine'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: '10 × 11 × 24 cm', Ağırlık: '310 g', Malzeme: 'PLA', Üretim: 'Sipariş üzerine, atölyemizde' },
    care: 'Kuru bir fırçayla tozunu alın. Doğrudan güneş alan camın önünde bırakmayın.',
    makeDays: 2,
  },
  {
    code: 'AK-3102', slug: 'kalp-kuyruklu-kedi-cifti', name: 'Kalp Kuyruklu Kedi Çifti', sub: 'biblo-figur', brand: 'anka-atolye',
    price: 449, oldPrice: 529, added: '2026-11-22', sold: 238,
    summary: 'Yan yana geldiklerinde kuyrukları kalp olan iki kedi.',
    description: [
      'İki ayrı biblo olarak gelir. Yan yana koyduğunuzda kuyruklar birleşip kalp olur, ayırdığınızda her biri kendi başına durur.',
      'Birini kendinize, birini uzaktaki birine ayırmak için de alınıyor.',
    ],
    variants: [['sari', 18], ['kirmizi', 11], ['siyah', 3]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['sevgiliye', 'arkadasa', 'anneye'], occasions: ['yildonumu', 'dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: 'Her biri 8 × 8 × 18 cm', İçerik: '2 kedi', Malzeme: 'PLA', Üretim: 'Sipariş üzerine, atölyemizde' },
    care: 'Nemli bezle silinebilir. Bulaşık makinesine koymayın.',
    makeDays: 2,
  },
  {
    code: 'AK-3103', slug: 'esnek-ahtapot', name: 'Esnek Ahtapot', sub: 'oyun-eglence', brand: 'anka-atolye',
    price: 279, added: '2026-09-04', sold: 312,
    summary: 'Sekiz kolu da eklemli, elden bırakması zor ahtapot.',
    description: [
      'Kolları tek seferde, birbirine geçmiş eklemlerle basılır. Montaj, vida ya da yapıştırıcı yoktur.',
      'Masada duran bir oyuncak olarak başlıyor, toplantılarda elde gezen bir şeye dönüşüyor.',
    ],
    variants: [['yesil', 24], ['kirmizi', 16], ['sari', 8], ['mavi', 0]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['cocuga', 'arkadasa', 'is-yerine'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: 'Kollar açıkken 27 cm, yükseklik 10 cm', Malzeme: 'PLA', Yaş: '6 yaş ve üzeri', Üretim: 'Sipariş üzerine, atölyemizde' },
    care: 'Ilık suyla yıkanabilir. Kolları ters yöne zorlamayın.',
    makeDays: 1,
  },
  {
    code: 'AK-3104', slug: 'koyun-tuvalet-kagidi-tutucu', name: 'Koyun Tuvalet Kâğıdı Tutucu', sub: 'masaustu-duzenleyici', brand: 'anka-atolye',
    price: 349, added: '2026-11-09', sold: 187,
    summary: 'Kâğıt rulosunu yününe çeviren uykulu koyun.',
    description: [
      'Ruloyu gövdeye yerleştirince koyunun yünü tamamlanır. Yedek ruloyu dolapta saklamak yerine ortada tutmanın en sevimli hâli.',
      'Standart rulolara uygundur. Ayakları kaymaz, tezgâhta ya da rezervuarın üzerinde durur.',
    ],
    variants: [['siyah', 21], ['bej', 7]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'arkadasa'], occasions: ['yeni-ev', 'icinden-geldi'],
    specs: { Ölçü: '11 × 15 × 11 cm', 'Rulo çapı': 'En fazla 12 cm', Malzeme: 'PLA', Not: 'Kâğıt rulosu dahil değildir' },
    care: 'Nemli bezle silin.',
    makeDays: 1,
  },
  {
    code: 'AK-3105', slug: 'esneyen-kedi-saksi', name: 'Esneyen Kedi Saksı', sub: 'biblo-figur', brand: 'anka-atolye',
    price: 329, oldPrice: 389, added: '2026-12-02', sold: 141,
    summary: 'Öne doğru gerinen, sırtında sukulent taşıyan kedi.',
    description: [
      'Sırtındaki yuva 6 cm çapındaki küçük sukulent ve kaktüslere göre ölçülendirildi. Tabanında su tahliye deliği ve ince bir tabla bulunur.',
      'Bitki koymak istemezseniz kalemlik ya da takı tabağı olarak da işe yarıyor.',
    ],
    variants: [['beyaz', 13], ['siyah', 10], ['pudra', 4]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'arkadasa', 'sevgiliye'], occasions: ['yeni-ev', 'dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: '22 × 8 × 10 cm', 'Yuva çapı': '6 cm', Malzeme: 'PLA', Not: 'Bitki dahil değildir' },
    care: 'Suyu az az verin, tablada biriken suyu boşaltın.',
    makeDays: 2,
  },
  {
    code: 'AK-3106', slug: 'kapusonlu-kalemlik', name: 'Kapüşonlu Kalemlik', sub: 'masaustu-duzenleyici', brand: 'anka-atolye',
    price: 289, added: '2026-08-27', sold: 276,
    summary: 'Kapüşonu, ipleri ve kanguru cebi olan sweatshirt biçiminde kalemlik.',
    description: [
      'Kalemler kapüşondan girer, ön cep silgi ve ataş gibi küçük şeyler içindir. İplerin uçları ayrı renkte basılır.',
      'Çalışma masasına renk katsın diye tasarlandı, en çok öğretmenlere hediye ediliyor.',
    ],
    variants: [['sari', 19], ['zumrut', 12], ['siyah', 15], ['kirmizi', 5]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['ogretmene', 'cocuga', 'is-yerine', 'arkadasa'], occasions: ['ozel-gunler', 'dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: '16 × 8 × 14 cm', Kapasite: 'Yaklaşık 15 kalem', Malzeme: 'PLA' },
    care: 'Kuru bezle silin.',
    makeDays: 1,
  },
  {
    code: 'AK-3107', slug: 'deniz-feneri-gece-lambasi', name: 'Deniz Feneri Gece Lambası', sub: 'gece-lambalari', brand: 'anka-atolye',
    price: 499, added: '2026-10-30', sold: 203,
    summary: 'Camından sıcak ışık veren, çizgili deniz feneri.',
    description: [
      'Işık yalnızca fenerin cam bölümünden çıkar; odayı aydınlatmaz, köşeyi ısıtır. Çocuk odasında gece boyunca açık bırakılabilir.',
      'Balkon korkuluğu ve kapı gibi küçük ayrıntılar ayrı basılıp yerine takılır.',
    ],
    variants: [['kirmizi', 16], ['beyaz', 12], ['mavi', 9], ['yesil', 4], ['siyah', 11], ['sari', 6]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['cocuga', 'sevgiliye', 'arkadasa'], occasions: ['dogum-gunu', 'yeni-ev', 'icinden-geldi'],
    specs: { Ölçü: '10 × 10 × 22 cm', Işık: 'LED, sıcak beyaz (2700 K)', Enerji: 'USB, 1,5 m kablo', Malzeme: 'PLA' },
    care: 'Fişini çekip kuru fırçayla temizleyin.',
    makeDays: 2,
  },
  {
    code: 'AK-3108', slug: 'kartal-kanat-gece-lambasi', name: 'Kartal Kanat Gece Lambası', sub: 'gece-lambalari', brand: 'anka-atolye',
    price: 649, oldPrice: 749, added: '2026-12-11', sold: 97,
    summary: 'Duvara ışıktan iki kanat yansıtan kartal lamba.',
    description: [
      'Kartalın arkasındaki yarıklar ışığı ince çizgilere böler ve duvarda iki kanat açılır. Etki, lamba duvardan 10–15 cm uzaktayken en belirgin hâlini alır.',
      'Beyaz ve sıcak sarı olmak üzere iki ışık tonu vardır, kablodaki düğmeyle değişir.',
    ],
    variants: [['standart', 8]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['babaya', 'arkadasa', 'cocuga'], occasions: ['dogum-gunu', 'ozel-gunler'],
    specs: { Ölçü: '11 × 11 × 25 cm', Işık: 'LED, beyaz ve sıcak beyaz', Enerji: 'USB, 1,5 m kablo', Malzeme: 'PLA' },
    care: 'Fişini çekip kuru fırçayla temizleyin.',
    makeDays: 3,
  },
  {
    code: 'AK-3109', slug: 'elmas-desenli-masa-lambasi', name: 'Elmas Desenli Masa Lambası', sub: 'gece-lambalari', brand: 'anka-atolye',
    price: 549, added: '2026-07-15', sold: 118,
    summary: 'Yüzeyi elmas kesimi gibi kırılan silindir masa lambası.',
    description: [
      'Gövdedeki piramitler ışık kapalıyken gölge, açıkken doku olur. Üstten ve alttan ışık verdiği için duvarda yumuşak bir iz bırakır.',
      'Komodin, konsol ve kitaplık için ölçülendirildi.',
    ],
    variants: [['turkuaz', 7], ['zumrut', 10], ['beyaz', 12], ['pudra', 0]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'sevgiliye', 'arkadasa'], occasions: ['yeni-ev', 'yildonumu'],
    specs: { Ölçü: '12 × 12 × 26 cm', Duy: 'E14, en fazla 8 W LED', Kablo: '1,8 m, anahtarlı', Malzeme: 'PLA', Not: 'Ampul dahildir' },
    care: 'Fişini çekip kuru fırçayla temizleyin.',
    makeDays: 3,
  },
  {
    code: 'AK-3110', slug: 'poset-klipsi-seti', name: 'Poşet Klipsi Seti, 6’lı', sub: 'masaustu-duzenleyici', brand: 'anka-atolye',
    price: 119, added: '2026-06-20', sold: 354,
    summary: 'Açık kalan paketler için altı renkli klips.',
    description: [
      'Kahve, makarna, bakliyat paketlerini tek elle kapatır. Yayı yoktur; esneyen gövdesi sayesinde zamanla gevşemez.',
      'Altı klipsin her biri ayrı renkte gelir, hangi paketin hangisi olduğunu renkle ayırabilirsiniz.',
    ],
    variants: [['karisik', 46]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'arkadasa'], occasions: ['yeni-ev', 'icinden-geldi'],
    specs: { Ölçü: '4 × 8 cm', İçerik: '6 klips', Malzeme: 'PLA' },
    care: 'Ilık suyla yıkayın. Bulaşık makinesine koymayın.',
    makeDays: 1,
  },
  {
    code: 'AK-3111', slug: 'bestas-stres-carki', name: 'Beştaş Stres Çarkı', sub: 'oyun-eglence', brand: 'anka-atolye',
    price: 149, oldPrice: 189, added: '2026-05-12', sold: 221,
    summary: 'Beş renkli düğmesi ayrı ayrı tıklayan, cebe sığan çark.',
    description: [
      'Ortasındaki rulmanla döner, kenarlardaki beş düğme basınca tıklar. İki alışkanlığı tek oyuncakta birleştirdik.',
      'Rulman çelik, gövde PLA. Cepte taşınacak kadar küçük ve sessiz.',
    ],
    variants: [['beyaz', 27], ['siyah', 31]],
    extra: ['2', '3'],
    materials: ['pla', 'celik'], recipients: ['cocuga', 'arkadasa', 'is-yerine'], occasions: ['icinden-geldi', 'dogum-gunu'],
    specs: { Ölçü: '8 × 8 × 1,5 cm', Rulman: '608 çelik', Malzeme: 'PLA', Yaş: '6 yaş ve üzeri' },
    care: 'Rulmana su değdirmeyin.',
    makeDays: 1,
  },
];
return { default: defaultExport };
})();

// ---- data/products/dekoratif.js
const m3 = (() => {
/** Dekoratif ürünler. Alanların açıklaması: ./index.js */
const defaultExport = [
  {
    code: 'AK-2101', slug: 'prizma-low-poly-vazo', name: 'Prizma Low Poly Vazo', sub: 'vazo-saksi', brand: 'anka-ev',
    price: 429, added: '2026-11-28', sold: 289, featured: true,
    summary: 'Üçgen yüzeyleri ışığı farklı yönlere kıran heykelsi vazo.',
    description: [
      'Prizma, kuru çiçekler için tasarlandı. Dar ağzı ince dalları bir arada tutar, geniş gövdesi boşken bile tek başına durur.',
      'Yüzeyler tek parça basılır; birleşim yeri ya da dolgu yoktur. Yakından baktığınızda katman çizgilerini görürsünüz, üretimin izi olarak bırakıyoruz.',
    ],
    variants: [['zumrut', 17], ['beyaz', 12], ['siyah', 8], ['altin', 3]],
    extra: ['2', '3', '4'],
    materials: ['pla'], recipients: ['anneye', 'sevgiliye', 'ogretmene', 'arkadasa'], occasions: ['yeni-ev', 'yildonumu', 'ozel-gunler'],
    specs: { Ölçü: '11 × 11 × 22 cm', 'Ağız çapı': '6 cm', Malzeme: 'PLA', Not: 'Kuru çiçek içindir, içindeki çiçek dahil değildir' },
    care: 'Kuru fırçayla tozunu alın. Taze çiçek için içine cam tüp yerleştirin.',
    makeDays: 2,
  },
  {
    code: 'AK-2102', slug: 'nervurlu-damla-vazo', name: 'Nervürlü Damla Vazo', sub: 'vazo-saksi', brand: 'anka-ev',
    price: 379, oldPrice: 449, added: '2026-10-05', sold: 156,
    summary: 'Tabandan ağza kadar inen ince nervürlü, damla biçimli vazo.',
    description: [
      'Gövdesi tabana doğru genişler, bu yüzden yüksek dallarla bile devrilmez. Dikey çizgiler ışığı ince şeritlere böler.',
      'Ponpon çiçek, pampas ve okaliptüsle iyi duruyor.',
    ],
    variants: [['beyaz', 14], ['kum', 9], ['zumrut', 6]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'ogretmene', 'arkadasa'], occasions: ['yeni-ev', 'ozel-gunler'],
    specs: { Ölçü: '14 × 14 × 22 cm', 'Ağız çapı': '5 cm', Malzeme: 'PLA', Not: 'Kuru çiçek içindir' },
    care: 'Kuru fırçayla tozunu alın.',
    makeDays: 2,
  },
  {
    code: 'AK-2103', slug: 'dalga-yivli-vazo', name: 'Dalga Yivli Vazo', sub: 'vazo-saksi', brand: 'anka-ev',
    price: 399, added: '2026-09-19', sold: 133,
    summary: 'Yivleri gövde boyunca dönerek yükselen uzun vazo.',
    description: [
      'Yivler tabandan ağza kadar hafifçe döner; vazonun çevresinde yürüdüğünüzde desen hareket ediyormuş gibi görünür.',
      'Lale gibi uzun saplı çiçekler için ağzı geniş tutuldu.',
    ],
    variants: [['siyah', 13], ['beyaz', 10], ['bordo', 5]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'sevgiliye', 'arkadasa'], occasions: ['yeni-ev', 'yildonumu'],
    specs: { Ölçü: '13 × 13 × 25 cm', 'Ağız çapı': '7 cm', Malzeme: 'PLA', Not: 'Taze çiçek için içine cam tüp yerleştirin' },
    care: 'Kuru fırçayla tozunu alın.',
    makeDays: 2,
  },
  {
    code: 'AK-2104', slug: 'orgu-desen-saksi-seti', name: 'Örgü Desen Saksı Seti', sub: 'vazo-saksi', brand: 'anka-ev',
    price: 459, oldPrice: 539, added: '2026-11-14', sold: 178,
    summary: 'Tek tepside iki saksı: biri kafes, biri saç örgüsü desenli.',
    description: [
      'İki saksı ve bir tepsi birlikte gelir. Desenler farklı, ölçüler aynıdır; yan yana durduklarında takım olur.',
      'Saksıların tabanında tahliye deliği vardır, fazla su tepside toplanır.',
    ],
    variants: [['bej', 11], ['siyah', 9], ['pudra', 6], ['sari', 2]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'arkadasa', 'is-yerine'], occasions: ['yeni-ev', 'ozel-gunler'],
    specs: { 'Set ölçüsü': '27 × 13 × 11 cm', 'Saksı çapı': '9 cm', İçerik: '2 saksı, 1 tepsi', Malzeme: 'PLA', Not: 'Bitkiler dahil değildir' },
    care: 'Tepside biriken suyu boşaltın.',
    makeDays: 2,
  },
  {
    code: 'AK-2105', slug: 'damla-tealight-mumluk', name: 'Damla Tealight Mumluk', sub: 'mum-oda-kokusu', brand: 'anka-ev',
    price: 249, added: '2026-10-24', sold: 192,
    summary: 'Tealight mumu rüzgârdan koruyan damla biçimli mumluk.',
    description: [
      'Alevi içeride kalır, ışığı yivlerin arasından dışarı sızar. Mumu yandaki açıklıktan kolayca değiştirirsiniz.',
      'İçindeki cam hazne ısının gövdeye geçmesini önler.',
    ],
    variants: [['beyaz', 20], ['kum', 12], ['siyah', 9]],
    extra: ['2', '3'],
    materials: ['pla', 'cam-mum'], recipients: ['anneye', 'sevgiliye', 'arkadasa'], occasions: ['yeni-ev', 'yildonumu', 'icinden-geldi'],
    specs: { Ölçü: '11 × 10 × 24 cm', Uyum: 'Standart tealight mum', İçerik: 'Mumluk, cam hazne, 2 tealight mum', Malzeme: 'PLA ve cam' },
    care: 'Yanan mumu gözetimsiz bırakmayın. Yalnızca cam haznesiyle kullanın.',
    makeDays: 1,
  },
  {
    code: 'AK-2106', slug: 'sarmal-oda-kokusu', name: 'Sarmal Oda Kokusu', sub: 'mum-oda-kokusu', brand: 'anka-ev',
    price: 299, added: '2026-12-08', sold: 247, featured: true,
    summary: 'Sarmal yivli şişesiyle yaklaşık altı hafta koku veren çubuklu oda kokusu.',
    description: [
      'Fitil çubukları kokuyu kendiliğinden, sürekli yayar; fiş ya da ateş gerekmez. Koku yoğunluğunu çubuk sayısıyla ayarlarsınız.',
      'Şişe boşalınca atmayın: yedek sıvıyla doldurabilir ya da tek dallık vazo olarak kullanabilirsiniz.',
    ],
    variants: [['beyaz', 22], ['mavi', 9], ['altin', 7], ['yesil', 12], ['gri', 10], ['kirmizi', 4]],
    options: [{ name: 'Koku', values: [{ label: 'Orman Amberi', delta: 0 }, { label: 'Beyaz Çiçek', delta: 0 }, { label: 'Sandal ve Vanilya', delta: 0 }], selected: 0 }],
    extra: ['2', '3', '4'],
    materials: ['pla', 'cam-mum'], recipients: ['anneye', 'ogretmene', 'arkadasa', 'is-yerine'], occasions: ['yeni-ev', 'ozel-gunler', 'dogum-gunu'],
    specs: { Hacim: '100 ml', Ölçü: '7 × 8 × 11 cm, çubuklarla 21 cm', Süre: 'Yaklaşık 6 hafta', İçerik: 'Şişe, koku sıvısı, 8 fitil çubuk' },
    care: 'Çubukları haftada bir ters çevirin. Çocukların ulaşamayacağı yerde tutun.',
    makeDays: 1,
  },
  {
    code: 'AK-2107', slug: 'orman-amberi-mum', name: 'Orman Amberi Kokulu Mum', sub: 'mum-oda-kokusu', brand: 'anka-kusu',
    price: 279, added: '2026-12-15', sold: 266, featured: true,
    summary: 'Cam bardakta, yaklaşık 45 saat yanan soya mumu.',
    description: [
      'Orman Amberi reçine ve ıslak toprakla açılır, amber ve sedirle kalır. Beyaz Çiçek yasemin ve pamuk; Sandal ve Vanilya ise daha tatlı ve sıcak bir koku.',
      'Bardağı mumdan sonra da kullanılır: kalan mumu ılık suyla çıkarıp kalemlik ya da su bardağı yapabilirsiniz.',
    ],
    variants: [['orman-amberi', 26], ['beyaz-cicek', 15], ['sandal-vanilya', 9]],
    variantTitle: 'Koku',
    extra: ['2', '3'],
    materials: ['cam-mum'], recipients: ['anneye', 'sevgiliye', 'ogretmene', 'arkadasa'], occasions: ['yeni-ev', 'dogum-gunu', 'yildonumu', 'ozel-gunler'],
    specs: { 'Net ağırlık': '220 g', Ölçü: '8 × 8 × 10 cm', 'Yanma süresi': 'Yaklaşık 45 saat', Malzeme: 'Soya mumu, pamuk fitil, cam bardak' },
    care: 'İlk yakışta yüzey tamamen eriyene kadar yakın. Fitili her seferinde 5 mm’ye kısaltın.',
    makeDays: 1,
  },
  {
    code: 'AK-2108', slug: 'altigen-cerezlik', name: 'Altıgen Çerezlik', sub: 'sunum-mutfak', brand: 'anka-ev',
    price: 429, oldPrice: 499, added: '2026-08-08', sold: 109,
    summary: 'Yedi gözlü, petek biçiminde sunum tabağı.',
    description: [
      'Ortadaki ve çevresindeki altı göz ayrı ayrı çıkar; doldurmak ve yıkamak kolay olur. Misafir gelince kuruyemiş, gelmeyince takı ve anahtar.',
      'Gözler birbirine geçmelidir. Küçük masalarda üçünü, kalabalık sofralarda yedisini birden kullanabilirsiniz.',
    ],
    variants: [['altin', 8], ['siyah', 11], ['beyaz', 13]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'arkadasa'], occasions: ['yeni-ev', 'ozel-gunler'],
    specs: { Ölçü: '24 × 28 × 4,5 cm', Bölme: '7 göz', Malzeme: 'PLA', Not: 'İçindekiler dahil değildir' },
    care: 'Hazneleri ılık suyla elde yıkayın.',
    makeDays: 3,
  },
  {
    code: 'AK-2109', slug: 'yivli-dis-fircalik', name: 'Yivli Diş Fırçalık', sub: 'sunum-mutfak', brand: 'anka-ev',
    price: 199, added: '2026-07-02', sold: 148,
    summary: 'İki fırça ve bir macun için bölmeli, yivli banyo düzenleyici.',
    description: [
      'Tabanındaki delikler suyu alttaki tablaya bırakır, fırçalar kuru kalır. Tabla çıkar, haftada bir durulamak yeter.',
      'Tıraş makinesi, tarak ve makyaj fırçaları için de kullanılıyor.',
    ],
    variants: [['gri', 18], ['beyaz', 16], ['zumrut', 7]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['arkadasa', 'anneye'], occasions: ['yeni-ev', 'icinden-geldi'],
    specs: { Ölçü: '13,5 × 7 × 10 cm', Bölme: '3 göz', Malzeme: 'PLA', Not: 'Fırçalar dahil değildir' },
    care: 'Tablayı haftada bir ılık suyla durulayın.',
    makeDays: 1,
  },
  {
    code: 'AK-2110', slug: 'anka-duvar-panosu', name: 'Anka Duvar Panosu', sub: 'duvar-raf', brand: 'anka-kusu',
    price: 589, added: '2026-12-19', sold: 74, featured: true,
    summary: 'Kanatlarını açan anka kuşu; duvardan bir santim önde durur.',
    description: [
      'Logomuzdaki anka kuşunu duvar ölçüsünde bastık. Arkasındaki ayraçlar panoyu duvardan hafifçe uzaklaştırır, ışık vurunca gölgesi ikinci bir kanat gibi görünür.',
      'Askı aparatı ve montaj şablonu kutudan çıkar. Matkap istemeyenler için güçlü çift taraflı bant da ekliyoruz.',
    ],
    variants: [['altin', 9], ['siyah', 7], ['zumrut', 5]],
    extra: ['2', '3'],
    materials: ['pla'], recipients: ['anneye', 'babaya', 'sevgiliye', 'is-yerine'], occasions: ['yeni-ev', 'yildonumu'],
    specs: { Ölçü: '40 × 47 cm', Kalınlık: '1 cm', Malzeme: 'PLA', İçerik: 'Pano, askı aparatı, montaj şablonu, bant' },
    care: 'Kuru fırçayla tozunu alın.',
    makeDays: 3,
  },
  {
    code: 'AK-2111', slug: 'anka-masa-biblosu', name: 'Anka Masa Biblosu', sub: 'duvar-raf', brand: 'anka-kusu',
    price: 329, added: '2026-12-21', sold: 68,
    summary: 'Ahşap taban üzerinde duran, kanatları açık anka kuşu.',
    description: [
      'Duvar panosunun masaüstü hâli. Ceviz tonlu ahşap tabanına geçmeli olarak oturur, taşınırken ayrılabilir.',
      'Küllerinden doğan anka; yeni bir işe, yeni bir eve ya da yeni bir başlangıca iyi gidiyor.',
    ],
    variants: [['altin', 12], ['siyah', 10], ['zumrut', 8]],
    extra: ['2', '3'],
    materials: ['pla', 'ahsap'], recipients: ['babaya', 'ogretmene', 'is-yerine', 'arkadasa'], occasions: ['yeni-ev', 'ozel-gunler', 'dogum-gunu'],
    specs: { Ölçü: '17 × 9 × 22 cm', Malzeme: 'PLA figür, ahşap taban' },
    care: 'Kuru fırçayla tozunu alın.',
    makeDays: 2,
  },
];
return { default: defaultExport };
})();

// ---- data/products/hediyelik.js
const m4 = (() => {
/** Hediyelik ürünler. Alanların açıklaması: ./index.js */
const defaultExport = [
  {
    code: 'AK-1101', slug: 'turk-kahvesi-fincan-seti', name: 'Anka Türk Kahvesi Fincanı, 2’li', sub: 'kupa-fincan', brand: 'anka-kusu',
    price: 399, added: '2026-12-05', sold: 231, featured: true,
    summary: 'Altın yaldızlı anka baskısıyla iki fincan, iki tabak.',
    description: [
      'Fincanın ve tabağın kenarına ince altın yaldız çekilir, gövdeye anka kuşu basılır. İki kişilik gelir; sabah kahvesi için de, söz ve nişan hediyesi için de.',
      'Kutusunun içinde boşluk kalmayacak biçimde yerleştirilir, kargoda birbirine değmez.',
    ],
    variants: [['zumrut', 19], ['beyaz', 14], ['siyah', 8]],
    extra: ['2', '3'],
    materials: ['seramik'], recipients: ['anneye', 'sevgiliye', 'babaya', 'ogretmene'], occasions: ['yeni-ev', 'yildonumu', 'ozel-gunler'],
    specs: { Hacim: '90 ml', Ölçü: 'Fincan 6 cm, tabak 12 cm', İçerik: '2 fincan, 2 tabak', Malzeme: 'Seramik, altın yaldız' },
    care: 'Yaldızın parlaklığı için elde yıkayın. Mikrodalgaya koymayın.',
    makeDays: 1,
  },
  {
    code: 'AK-1102', slug: 'kalp-kulplu-kupa', name: 'Kalp Kulplu Kupa', sub: 'kupa-fincan', brand: 'anka-kusu',
    price: 279, added: '2026-11-17', sold: 298,
    summary: 'Kulpu yarım kalp; iki kupa yan yana gelince tamamlanıyor.',
    description: [
      'Kulpun kıvrımı kalbin yarısıdır. İki kupa aldığınızda, biri sağa biri sola dönük yan yana koyun.',
      'Üzerindeki yazı baskı değil, sır altı dekordur; bulaşık makinesinde solmaz.',
    ],
    variants: [['kirmizi', 23], ['siyah', 17], ['pembe', 12]],
    extra: ['2', '3'],
    materials: ['seramik'], recipients: ['sevgiliye', 'arkadasa', 'anneye'], occasions: ['yildonumu', 'dogum-gunu', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik', 'Bulaşık makinesi': 'Uygun' },
    care: 'Bulaşık makinesinde yıkanabilir.',
    makeDays: 1,
  },
  {
    code: 'AK-1103', slug: 't-kulplu-kupa', name: 'T Kulplu Kupa', sub: 'kupa-fincan', brand: 'anka-kusu',
    price: 279, oldPrice: 319, added: '2026-09-28', sold: 167,
    summary: 'Kulpu T harfi gibi, tek parmakla tutulan renkli kupa.',
    description: [
      'Alışılmış kulbun yerine T biçiminde kalın bir tutamak var. Sıcak içecekte parmağınız gövdeye değmez.',
      'Pazartesi sabahlarını ciddiye almayan bir yazısı ve beş rengi var.',
    ],
    variants: [['sari', 14], ['siyah', 18], ['kirmizi', 9], ['yesil', 7], ['mavi', 3]],
    extra: ['2', '3'],
    materials: ['seramik'], recipients: ['is-yerine', 'arkadasa', 'babaya'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik', 'Bulaşık makinesi': 'Uygun' },
    care: 'Bulaşık makinesinde yıkanabilir.',
    makeDays: 1,
  },
  {
    code: 'AK-1104', slug: 'iyi-ki-varsin-kupa', name: 'İyi ki Varsın Kupa', sub: 'kupa-fincan', brand: 'anka-baski',
    price: 249, added: '2026-10-12', sold: 205,
    summary: 'Söylemesi kolay, duyması güzel bir cümle; içi ve kulpu kırmızı kupa.',
    description: [
      'Uzun not yazmayı sevmeyenler için. İki yüzünde de aynı baskı var, hangi elle tutarsanız tutun yazı görünür.',
      'Kutusunun içine kendi notunuzu eklememizi isterseniz sepette “hediye notu” alanını doldurun.',
    ],
    variants: [['kirmizi', 29]],
    extra: ['2'],
    materials: ['seramik'], recipients: ['arkadasa', 'sevgiliye', 'ogretmene', 'anneye'], occasions: ['dogum-gunu', 'icinden-geldi', 'ozel-gunler'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik', 'Bulaşık makinesi': 'Uygun, en fazla 50 °C' },
    care: 'Baskının ömrü için kısa programda yıkayın.',
    makeDays: 1,
  },
  {
    code: 'AK-1105', slug: 'baba-kupasi', name: 'Baba Kupası', sub: 'kupa-fincan', brand: 'anka-baski',
    price: 249, added: '2026-05-30', sold: 183,
    summary: 'Kulpu ve içi siyah, sade tasarımlı baba kupası.',
    description: [
      'Şaka yapmayan, süslü de durmayan bir baba kupası istedik. Siyah üzerine tek satır, o kadar.',
      'Yanına kahve ya da çay ekleyip hediye paketi seçeneğiyle gönderebilirsiniz.',
    ],
    variants: [['siyah', 34]],
    extra: ['2'],
    materials: ['seramik'], recipients: ['babaya'], occasions: ['ozel-gunler', 'dogum-gunu'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik', 'Bulaşık makinesi': 'Uygun, en fazla 50 °C' },
    care: 'Baskının ömrü için kısa programda yıkayın.',
    makeDays: 1,
  },
  {
    code: 'AK-1106', slug: 'anilar-hediye-kutusu', name: '“Anılar” Hediye Kutusu', sub: 'hediye-setleri', brand: 'anka-kusu',
    price: 849, oldPrice: 978, added: '2026-12-12', sold: 146, featured: true,
    summary: 'İsme özel zümrüt kupa, kokulu mum ve kuru çiçek; kurdeleli kutuda.',
    description: [
      'Kupanın üzerine istediğiniz ismi altın yaldızla basıyoruz. Yanında Orman Amberi mum ve küçük bir kuru çiçek demeti var.',
      'Kutu mıknatıslı kapaklıdır ve sonrasında fotoğraf, mektup, bilet saklamak için kullanılır. Adı da buradan geliyor.',
    ],
    variants: [['standart', 12]],
    extra: ['2', '3'],
    personalization: { type: 'text', label: 'Kupadaki isim', placeholder: 'Örn. Elif', max: 12, required: true },
    materials: ['seramik', 'cam-mum', 'karton'], recipients: ['sevgiliye', 'anneye', 'ogretmene', 'arkadasa'], occasions: ['yildonumu', 'dogum-gunu', 'ozel-gunler'],
    specs: { 'Kutu ölçüsü': '24 × 16 × 12 cm', İçerik: 'İsimli kupa, 220 g mum, kuru çiçek, not kartı', 'Hediye paketi': 'Kurdele dahildir' },
    care: 'Kupayı elde yıkayın.',
    makeDays: 2, giftReady: true,
  },
  {
    code: 'AK-1107', slug: 'emaye-kamp-kupasi', name: 'Emaye Kamp Kupası', sub: 'kupa-fincan', brand: 'anka-baski',
    price: 259, added: '2026-08-16', sold: 172,
    summary: 'Çantaya atılan, ocakta ısınan, düşünce kırılmayan emaye kupa.',
    description: [
      'Çelik gövde emayeyle kaplanır, kenarı renkli bir şeritle kapatılır. Kamp ocağında içindekini doğrudan ısıtabilirsiniz.',
      'Düşerse kırılmaz, en fazla küçük bir iz kalır. O iz de nerede olduğunu hatırlatır.',
    ],
    variants: [['kirmizi', 15], ['siyah', 21], ['yesil', 13]],
    extra: ['2', '3'],
    materials: ['emaye', 'celik'], recipients: ['babaya', 'arkadasa', 'sevgiliye'], occasions: ['dogum-gunu', 'icinden-geldi', 'ozel-gunler'],
    specs: { Hacim: '350 ml', Ölçü: '9 × 8 cm', Ağırlık: '140 g', Malzeme: 'Çelik üzerine emaye' },
    care: 'Elde yıkayıp kurulayın. Mikrodalgaya koymayın.',
    makeDays: 1,
  },
  {
    code: 'AK-1108', slug: 'led-karalama-tahtasi', name: 'LED Karalama Tahtası', sub: 'masa-hediyeleri', brand: 'anka-kusu',
    price: 349, oldPrice: 419, added: '2026-12-17', sold: 129,
    summary: 'Yazdığınız notu ışıkla parlatan, silinip yeniden yazılan pleksi tahta.',
    description: [
      'Ahşap tabandaki LED şerit, pleksiye yazdığınız her çizgiyi aydınlatır. Kalemi suyla temizlenir, iz bırakmaz.',
      'Buzdolabına yapıştırılan notların yerini aldı: “Akşama ekmek al” bile daha hoş görünüyor.',
    ],
    variants: [['standart', 16]],
    extra: ['2'],
    materials: ['pleksi', 'ahsap'], recipients: ['sevgiliye', 'cocuga', 'arkadasa', 'is-yerine'], occasions: ['dogum-gunu', 'yeni-ev', 'icinden-geldi'],
    specs: { Ölçü: '22 × 10 × 22 cm', Işık: 'LED, sıcak beyaz', Enerji: 'USB, 1,5 m kablo', İçerik: 'Pleksi, ahşap taban, 1 kalem' },
    care: 'Yumuşak, nemli bezle silin. Kâğıt havlu pleksiyi çizebilir.',
    makeDays: 1,
  },
];
return { default: defaultExport };
})();

// ---- data/products/kisiye-ozel.js
const m5 = (() => {
/**
 * Kişiye özel ürünler. Alanların açıklaması: ./index.js
 *
 * personalization.type
 *   'name'  → isim yazılır, canlı önizleme ürünün boş görseli üzerine çizilir
 *   'photo' → fotoğraf yüklenir (yalnızca tarayıcıda kalır), isteğe bağlı yazı eklenir
 *   'plaque' / 'plate' → çok satırlı canlı önizleme
 *   'text'  → yalnızca metin alanı
 */
const defaultExport = [
  {
    code: 'AK-4101', slug: 'isme-ozel-zumrut-kupa', name: 'İsme Özel Zümrüt Kupa', sub: 'isimli-kupalar', brand: 'anka-kusu',
    price: 349, added: '2026-12-14', sold: 342, featured: true,
    summary: 'Üzerine istediğiniz ismi altın yaldızla bastığımız mat kupa.',
    description: [
      'Anka kuşunun altına yazdığınız isim altın yaldızla basılır ve fırınlanır. Yazıyı sipariş vermeden önce bu sayfada, kupanın üzerinde görürsünüz.',
      'Türkçe karakterlerin tamamı basılabilir. İki isim yazmak isterseniz aralarına “&” koyabilirsiniz.',
    ],
    variants: [['zumrut', 28], ['siyah', 19], ['beyaz', 15]],
    extra: ['2', '3', '4'],
    personalization: { type: 'name', plate: 'zumrut-kupa', label: 'Kupadaki isim', placeholder: 'Örn. Mert', max: 14, required: true, fonts: true },
    materials: ['seramik'], recipients: ['sevgiliye', 'babaya', 'anneye', 'arkadasa', 'ogretmene'], occasions: ['dogum-gunu', 'yildonumu', 'ozel-gunler', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik, altın yaldız', Baskı: 'Fırınlanmış yaldız' },
    care: 'Yaldızın parlaklığı için elde yıkayın. Mikrodalgaya koymayın.',
    makeDays: 2,
  },
  {
    code: 'AK-4102', slug: 'kendin-tasarla-kupa', name: 'Kendin Tasarla Kupa', sub: 'isimli-kupalar', brand: 'anka-baski',
    price: 249, oldPrice: 299, added: '2026-11-25', sold: 318, featured: true,
    summary: 'Fotoğrafınızı yükleyin, isterseniz altına bir cümle ekleyin.',
    description: [
      'Fotoğrafı seçtiğiniz anda kupanın üzerinde görürsünüz. Yerini ve boyutunu değiştirip altına kısa bir cümle ekleyebilirsiniz.',
      'Kulpu ve içi altı farklı renkte. Baskı, kupanın iki yanına aynı görsel gelecek biçimde yapılır.',
    ],
    variants: [['kirmizi', 22], ['mavi', 17], ['turuncu', 8], ['yesil', 11], ['siyah', 25], ['pembe', 14]],
    extra: ['2', '3'],
    personalization: { type: 'photo', plate: 'kupa', label: 'Fotoğrafınız', textLabel: 'Fotoğrafın altındaki yazı (isteğe bağlı)', placeholder: 'Örn. Seni seviyorum', max: 24, required: true, fonts: true },
    materials: ['seramik'], recipients: ['sevgiliye', 'anneye', 'babaya', 'arkadasa', 'is-yerine'], occasions: ['dogum-gunu', 'yildonumu', 'ozel-gunler', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', 'Baskı alanı': '8,8 × 8,3 cm', Malzeme: 'Seramik', 'Fotoğraf boyutu': 'En az 1000 × 1000 piksel önerilir' },
    care: 'Baskının ömrü için kısa programda yıkayın.',
    makeDays: 2,
  },
  {
    code: 'AK-4103', slug: 'ogretmenler-gunu-kupasi', name: 'Öğretmen Kupası', sub: 'isimli-kupalar', brand: 'anka-baski',
    price: 259, added: '2026-11-03', sold: 257,
    summary: 'Öğretmenin adı ve branşı kupanın üzerinde.',
    description: [
      'İki tasarımı var: “Canım Öğretmenim” yazılı olan ve branşa göre çizilen. Öğretmenin adını ikisine de ekliyoruz.',
      'Sınıfça alınan siparişlerde kutunun içine imzalı kart koyuyoruz; not alanına yazmanız yeterli.',
    ],
    variants: [['canim-ogretmenim', 24], ['brans-tasarimi', 18]],
    variantTitle: 'Tasarım',
    extra: ['2'],
    personalization: { type: 'text', label: 'Öğretmenin adı ve branşı', placeholder: 'Örn. Ayşe Öğretmen, Matematik', max: 36, required: true },
    materials: ['seramik'], recipients: ['ogretmene'], occasions: ['ozel-gunler', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Seramik', 'Bulaşık makinesi': 'Uygun, en fazla 50 °C' },
    care: 'Baskının ömrü için kısa programda yıkayın.',
    makeDays: 2,
  },
  {
    code: 'AK-4104', slug: 'sihirli-kupa', name: 'Sihirli Fotoğraflı Kupa', sub: 'isimli-kupalar', brand: 'anka-baski',
    price: 299, added: '2026-12-09', sold: 194,
    summary: 'Soğukken simsiyah; sıcak içecek konunca fotoğraf ortaya çıkıyor.',
    description: [
      'Dış kaplaması ısıya duyarlıdır. Kahveyi doldurduktan birkaç saniye sonra siyah yüzey açılır, altındaki fotoğraf görünür.',
      'Kupa soğudukça yeniden kararır. Sürprizi bozmak istemiyorsanız ilk kahveyi siz hazırlayın.',
    ],
    variants: [['standart', 20]],
    extra: ['2'],
    personalization: { type: 'upload', label: 'Fotoğrafınız', required: true },
    materials: ['seramik'], recipients: ['sevgiliye', 'anneye', 'babaya', 'arkadasa'], occasions: ['dogum-gunu', 'yildonumu', 'icinden-geldi'],
    specs: { Hacim: '330 ml', Ölçü: '8 × 9,5 cm', Malzeme: 'Isıya duyarlı kaplamalı seramik', 'Bulaşık makinesi': 'Uygun değil' },
    care: 'Yalnızca elde, yumuşak süngerle yıkayın.',
    makeDays: 2,
  },
  {
    code: 'AK-4105', slug: 'altin-cerceve', name: 'Altın Çerçeve ve Fotoğraf Baskısı', sub: 'fotografli-hediyeler', brand: 'anka-kusu',
    price: 449, added: '2026-12-16', sold: 211, featured: true,
    summary: 'Fotoğrafınızı basıyor, çerçeveliyor ve hazır gönderiyoruz.',
    description: [
      'Fotoğrafı yüklersiniz; mat kâğıda basıp çerçeveye yerleştiririz. Kutudan çıkarıp masaya koymanız ya da duvara asmanız yeterli.',
      'Altına bir isim, tarih ya da kısa bir cümle ekletebilirsiniz. Siyah beyaz istiyorsanız not alanına yazın, dönüştürüp basarız.',
    ],
    variants: [['altin', 16], ['siyah', 13], ['ceviz', 10]],
    options: [{ name: 'Fotoğraf boyutu', values: [{ label: '13 × 18 cm', delta: 0 }, { label: '15 × 21 cm', delta: 90 }, { label: '20 × 30 cm', delta: 220 }], selected: 0 }],
    extra: ['2', '3'],
    personalization: { type: 'upload', label: 'Fotoğrafınız', textLabel: 'Alt yazı (isteğe bağlı)', placeholder: 'Örn. 14.02.2026', max: 30, required: true },
    materials: ['ahsap'], recipients: ['sevgiliye', 'anneye', 'babaya'], occasions: ['yildonumu', 'ozel-gunler', 'dogum-gunu'],
    specs: { 'Dış ölçü': '17 × 22 cm (13 × 18 fotoğraf için)', Malzeme: 'Ahşap profil, cam', Baskı: 'Mat fotoğraf kâğıdı', Kullanım: 'Masa ve duvar' },
    care: 'Camı mikrofiber bezle silin.',
    makeDays: 2,
  },
  {
    code: 'AK-4106', slug: 'pleksi-plaket', name: 'Ahşap Tabanlı Pleksi Plaket', sub: 'plaket-aksesuar', brand: 'anka-kusu',
    price: 399, added: '2026-12-10', sold: 163, featured: true,
    summary: 'Üç satırını sizin yazdığınız, ahşap tabanlı teşekkür plaketi.',
    description: [
      'Babaya, öğretmene, emekliliğini kutlayan bir iş arkadaşına. Üç satırı da siz yazarsınız, yazdıkça plaketin üzerinde görürsünüz.',
      'Pleksi ahşap tabana geçmelidir, ayrı ayrı temizlenir. Kadife kesesiyle gelir.',
    ],
    variants: [['standart', 21]],
    extra: ['2', '3'],
    personalization: {
      type: 'plaque', plate: 'plaket', required: true,
      fields: [
        { id: 'line1', label: '1. satır', value: 'En güzel', max: 18 },
        { id: 'line2', label: '2. satır (büyük)', value: 'Babaya', max: 12 },
        { id: 'line3', label: '3. satır', value: 'Teşekkürler', max: 20 },
      ],
    },
    materials: ['pleksi', 'ahsap'], recipients: ['babaya', 'ogretmene', 'is-yerine', 'anneye'], occasions: ['ozel-gunler', 'dogum-gunu'],
    specs: { Ölçü: '16 × 17 cm', Kalınlık: '5 mm pleksi', Taban: 'Masif ahşap, 11 cm', Baskı: 'UV baskı' },
    care: 'Yumuşak, nemli bezle silin.',
    makeDays: 2,
  },
  {
    code: 'AK-4107', slug: 'plaka-anahtarlik', name: 'Plaka Anahtarlık', sub: 'plaket-aksesuar', brand: 'anka-baski',
    price: 129, added: '2026-07-24', sold: 401,
    summary: 'Araba plakanız ve altında iki kelimelik yeriniz.',
    description: [
      'Plakanızı yazın, altına isim ya da tarih ekleyin. Baskı iki yüzde de aynıdır.',
      'Yeni araba alanlara, ehliyetini yeni alanlara ve anahtarını sürekli karıştıranlara.',
    ],
    variants: [['standart', 60]],
    extra: ['2', '3'],
    personalization: {
      type: 'plate', plate: 'anahtarlik', required: true,
      fields: [
        { id: 'line1', label: 'Plaka', value: '34 ANK 026', max: 11 },
        { id: 'line2', label: 'Alt yazı', value: 'Elif & Mert', max: 16 },
      ],
    },
    materials: ['pleksi', 'celik'], recipients: ['babaya', 'sevgiliye', 'arkadasa'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: '6,5 × 2,5 cm', Malzeme: 'Pleksi, çelik halka', Baskı: 'Çift yüz' },
    care: 'Nemli bezle silin.',
    makeDays: 1,
  },
  {
    code: 'AK-4108', slug: 'fotografli-puzzle', name: 'Fotoğraflı Puzzle, 99 Parça', sub: 'fotografli-hediyeler', brand: 'anka-baski',
    price: 249, oldPrice: 289, added: '2026-10-02', sold: 138,
    summary: 'Seçtiğiniz fotoğraf, parça parça tamamlanıyor.',
    description: [
      'Fotoğraf kalın kartona basılır ve 99 parçaya kesilir. Yarım saatlik bir akşam eğlencesi, sonrasında çerçevelenecek bir resim.',
      'Kutunun üzerine tamamlanmış hâlini koymuyoruz; sürpriz bozulmasın diye. İsterseniz not alanına yazın, ekleyelim.',
    ],
    variants: [['standart', 25]],
    extra: ['2', '3'],
    personalization: { type: 'upload', label: 'Fotoğrafınız', required: true },
    materials: ['karton'], recipients: ['sevgiliye', 'cocuga', 'arkadasa', 'anneye'], occasions: ['dogum-gunu', 'yildonumu', 'icinden-geldi'],
    specs: { Ölçü: '33 × 27 cm', Parça: '99', Malzeme: '2 mm karton', Yaş: '6 yaş ve üzeri' },
    care: 'Nemden uzak tutun.',
    makeDays: 2,
  },
  {
    code: 'AK-4109', slug: 'kisiye-ozel-mouse-pad', name: 'Kişiye Özel Mouse Pad', sub: 'fotografli-hediyeler', brand: 'anka-baski',
    price: 199, added: '2026-08-31', sold: 126,
    summary: 'Hazır manzaralarımızla ya da kendi görselinizle.',
    description: [
      'Hazır iki tasarımdan birini seçin ya da kendi fotoğrafınızı yükleyin. Yüzeyi ince kumaş, altı kaymaz kauçuktur.',
      'Şirket logolu sipariş için kurumsal hediyeler sayfamıza da bakabilirsiniz.',
    ],
    variants: [['gece', 19], ['orman', 22]],
    variantTitle: 'Tasarım',
    extra: ['2'],
    personalization: { type: 'upload', label: 'Kendi görseliniz (isteğe bağlı)', required: false },
    materials: ['kumas'], recipients: ['is-yerine', 'arkadasa', 'babaya'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Ölçü: '24 × 20 cm', Kalınlık: '3 mm', Malzeme: 'Kumaş yüzey, kauçuk taban' },
    care: 'Ilık sabunlu suyla silip düz zeminde kurutun.',
    makeDays: 1,
  },
  {
    code: 'AK-4110', slug: 'cocuk-matarasi', name: 'İsimli Çocuk Matarası', sub: 'isimli-kupalar', brand: 'anka-baski',
    price: 329, added: '2026-09-11', sold: 215,
    summary: 'Üzerinde adı yazdığı için okulda karışmayan çelik matara.',
    description: [
      'Çift cidarlı çelik gövde suyu yaklaşık 12 saat soğuk tutar. Kapağındaki kulp çantaya takılır, küçük eller için geniş tutuldu.',
      'Çocuğun adını desenle aynı renkte basıyoruz.',
    ],
    variants: [['dinozor', 17], ['yildiz', 14]],
    variantTitle: 'Desen',
    extra: ['2', '3'],
    personalization: { type: 'text', label: 'Çocuğun adı', placeholder: 'Örn. Defne', max: 12, required: true },
    materials: ['celik'], recipients: ['cocuga'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Hacim: '450 ml', Ölçü: '7 × 25 cm', Malzeme: 'Çift cidarlı paslanmaz çelik', 'Soğuk tutma': 'Yaklaşık 12 saat' },
    care: 'Elde yıkayın. Kapağı açık kurutun.',
    makeDays: 2,
  },
  {
    code: 'AK-4111', slug: 'tas-baski', name: 'Doğal Taşa Fotoğraf Baskısı', sub: 'fotografli-hediyeler', brand: 'anka-baski',
    price: 379, added: '2026-06-06', sold: 112,
    summary: 'Kenarları elle kırılmış taş üzerine fotoğraf.',
    description: [
      'Her taşın kenarı farklı kırıldığı için iki ürün birbirinin aynısı olmaz. Yüzeyi parlatılır, fotoğraf doğrudan taşa basılır.',
      'İki küçük ayağıyla birlikte gelir. Yatay ve dikey fotoğraf basılabilir, kare kadrajlar en iyi sonucu verir.',
    ],
    variants: [['standart', 11]],
    extra: ['2', '3'],
    personalization: { type: 'upload', label: 'Fotoğrafınız', textLabel: 'Alt yazı (isteğe bağlı)', placeholder: 'Örn. İyi ki varsın', max: 30, required: true },
    materials: ['tas'], recipients: ['anneye', 'sevgiliye', 'babaya'], occasions: ['yildonumu', 'ozel-gunler', 'dogum-gunu'],
    specs: { Ölçü: 'Yaklaşık 20 × 20 cm', Kalınlık: '1 cm', Malzeme: 'Doğal arduvaz taşı', İçerik: 'Taş, 2 ayak' },
    care: 'Kuru bezle silin. Dış mekânda kullanmayın.',
    makeDays: 3,
  },
  {
    code: 'AK-4112', slug: 'baskili-tisort', name: 'Kişiye Özel Baskılı Tişört', sub: 'fotografli-hediyeler', brand: 'anka-baski',
    price: 399, oldPrice: 459, added: '2026-08-02', sold: 153,
    summary: 'Hazır anka baskısıyla ya da kendi görselinizle pamuklu tişört.',
    description: [
      'Yüzde yüz pamuk, üniseks kalıp. Hazır tasarımımızla alabilir ya da göğüs baskısı için kendi görselinizi yükleyebilirsiniz.',
      'Kalıbı normaldir. İki beden arasında kaldıysanız büyük olanı seçin.',
    ],
    variants: [['beyaz', 26], ['siyah', 24], ['zumrut', 12]],
    options: [{ name: 'Beden', values: [{ label: 'S', delta: 0 }, { label: 'M', delta: 0 }, { label: 'L', delta: 0 }, { label: 'XL', delta: 0 }, { label: 'XXL', delta: 40 }], selected: null, guide: 'beden' }],
    extra: ['2', '3'],
    personalization: { type: 'upload', label: 'Kendi görseliniz (isteğe bağlı)', required: false },
    materials: ['kumas'], recipients: ['arkadasa', 'sevgiliye', 'is-yerine', 'babaya'], occasions: ['dogum-gunu', 'icinden-geldi'],
    specs: { Kumaş: '%100 pamuk, 180 g/m²', Kalıp: 'Üniseks, normal', Baskı: 'DTF, göğüs ortası', Yaka: 'Bisiklet yaka' },
    care: 'Ters çevirip 30 °C’de yıkayın. Baskının üzerini ütülemeyin.',
    makeDays: 2,
  },
  {
    code: 'AK-4113', slug: 'logolu-kurumsal-kupa', name: 'Logolu Kurumsal Kupa', sub: 'kurumsal-hediyeler', brand: 'anka-baski',
    price: 219, added: '2026-04-14', sold: 88,
    summary: 'Şirket logonuzla, en az 10 adet.',
    description: [
      'Logonuzu yükleyin, baskı öncesi görseli e-postayla gönderip onayınızı alalım. Onay gelmeden üretime başlamıyoruz.',
      '10 adet ve üzerinde birim fiyat burada yazan fiyattır. 50 adet üzeri siparişler için iletişim sayfasından yazın, ayrıca fiyat verelim.',
    ],
    variants: [['beyaz', 400], ['zumrut', 240]],
    extra: ['2'],
    minQuantity: 10, maxQuantity: 200,
    personalization: { type: 'upload', label: 'Logonuz (PNG ya da JPG)', required: true },
    materials: ['seramik'], recipients: ['is-yerine'], occasions: ['icinden-geldi', 'ozel-gunler'],
    specs: { Hacim: '330 ml', 'En az sipariş': '10 adet', Baskı: 'Tek ya da çift yüz', Malzeme: 'Seramik', 'Üretim süresi': '3–5 iş günü' },
    care: 'Bulaşık makinesinde yıkanabilir.',
    makeDays: 5,
  },
];
return { default: defaultExport };
})();

// ---- data/products/index.js
const m6 = (() => {
const print3d = m2.default;
const decor = m3.default;
const gifts = m4.default;
const custom = m5.default;
/**
 * Ürün kataloğu (demo verisi). İkinci aşamada bu liste sunucudan gelecek.
 *
 * code            stok kodu
 * slug            adres ve görsel klasörü (assets/img/urun/<slug>/)
 * sub             alt kategori kimliği
 * price/oldPrice  TL, KDV dahil. oldPrice varsa ürün indirimdedir
 * variants        [anahtar, stok] listesi. Anahtar aynı zamanda görsel dosyasının adıdır
 * options         beden, boy gibi görseli değiştirmeyen seçenekler; delta fiyat farkıdır
 * extra           varyanttan bağımsız ek görseller
 * personalization kişiselleştirme alanı (bkz. kisiye-ozel.js)
 * makeDays        kargoya verilene kadar geçen iş günü
 */

const withCategory = (list, category) => list.map((product) => ({ ...product, category }));

const PRODUCTS = [
  ...withCategory(print3d, '3d-baski'),
  ...withCategory(decor, 'dekoratif'),
  ...withCategory(gifts, 'hediyelik'),
  ...withCategory(custom, 'kisiye-ozel'),
];

/** Ürün sayfasındaki “Birlikte alınanlar” kutusu. Yazı ya da beden istemeyen ürünler seçilir ki tek tıkla eklenebilsin. */
const BUNDLES = {
  'isme-ozel-zumrut-kupa': ['orman-amberi-mum', 'anka-masa-biblosu'],
  'prizma-low-poly-vazo': ['orman-amberi-mum', 'damla-tealight-mumluk'],
  'orman-amberi-mum': ['prizma-low-poly-vazo', 'sarmal-oda-kokusu'],
  'altin-cerceve': ['orman-amberi-mum', 'prizma-low-poly-vazo'],
  'pleksi-plaket': ['turk-kahvesi-fincan-seti', 'orman-amberi-mum'],
  'anilar-hediye-kutusu': ['anka-masa-biblosu', 'turk-kahvesi-fincan-seti'],
  'kendin-tasarla-kupa': ['kisiye-ozel-mouse-pad', 'kapusonlu-kalemlik'],
  'ogretmenler-gunu-kupasi': ['kapusonlu-kalemlik', 'led-karalama-tahtasi'],
  'kalp-kuyruklu-kedi-cifti': ['kalp-kulplu-kupa', 'esneyen-kedi-saksi'],
  'low-poly-kartal-biblo': ['kartal-kanat-gece-lambasi', 'anka-masa-biblosu'],
  'turk-kahvesi-fincan-seti': ['altigen-cerezlik', 'orman-amberi-mum'],
  'esnek-ahtapot': ['bestas-stres-carki', 'deniz-feneri-gece-lambasi'],
};
return { PRODUCTS, BUNDLES };
})();

// ---- data/reviews.js
const m7 = (() => {
/**
 * ÖRNEK müşteri yorumları.
 * Tasarımın dolu hâlini göstermek için yazıldı; yayına almadan önce gerçek yorumlarla değiştirilmelidir.
 * Biçim: [ad, puan, tarih, yorum, seçilen varyant anahtarı]
 */
const REVIEWS = {
  'low-poly-kartal-biblo': [
    ['Serkan A.', 5, '2026-12-14', 'Babama aldım, televizyon ünitesinin başköşesine koydu. Beklediğimden ağır ve sağlam duruyor.', 'siyah-beyaz'],
    ['Merve T.', 5, '2026-11-30', 'Altın renkli olanı aldım. Işık vurunca yüzeyler çok güzel görünüyor.', 'altin'],
    ['Onur K.', 4, '2026-11-08', 'Ürün güzel ama 15 cm olan fotoğraftakinden küçük geldi bana. Büyük boyunu almanızı öneririm.', 'siyah-beyaz'],
    ['Hakan D.', 5, '2026-10-29', 'Pençelerine kadar düşünülmüş. Paketleme de özenliydi.', 'antrasit'],
  ],
  'kalp-kuyruklu-kedi-cifti': [
    ['Elif K.', 5, '2026-12-20', 'Birini ben aldım, diğerini nişanlıma verdim. Hafta sonları kuyruklar birleşiyor.', 'sari'],
    ['Burak S.', 5, '2026-12-09', 'Yıl dönümü için aldım, tam zamanında geldi. Kutusu da hoştu.', 'kirmizi'],
    ['Zeynep Ç.', 5, '2026-12-01', 'Fotoğraftakinin aynısı. Kitaplığımda duruyor, gelen herkes soruyor.', 'siyah'],
    ['Aslı M.', 4, '2026-11-26', 'Çok sevimli. Kuyrukların tam denk gelmesi için kedileri biraz oynatmak gerekiyor.', 'sari'],
    ['Deniz Y.', 5, '2026-11-24', 'Kız kardeşime aldım, bayıldı.', 'sari'],
  ],
  'esnek-ahtapot': [
    ['Gizem P.', 5, '2026-12-18', 'Oğlum için aldım, evde kim eline geçirirse bırakmıyor.', 'yesil'],
    ['Emre B.', 5, '2026-12-03', 'Eklemler takılmadan hareket ediyor. Bir ay oldu, hâlâ sapasağlam.', 'kirmizi'],
    ['Selin A.', 4, '2026-11-19', 'Güzel ürün, renk ekrandakinden bir ton koyu.', 'yesil'],
    ['Kaan U.', 5, '2026-11-02', 'Masamda duruyor. Toplantı uzadıkça kolları şekilden şekle giriyor.', 'mavi'],
    ['Nil E.', 5, '2026-10-21', 'İkinciyi de aldık, kardeşler paylaşamadı.', 'sari'],
    ['Tuğba R.', 5, '2026-10-02', 'Hızlı geldi, kenarlarında çapak yoktu.', 'yesil'],
  ],
  'koyun-tuvalet-kagidi-tutucu': [
    ['Sevgi N.', 5, '2026-12-12', 'Misafirlerin en çok konuştuğu şey artık bu koyun.', 'siyah'],
    ['Ayhan F.', 4, '2026-11-28', 'Şirin ve sağlam. Çok kalın rulolar biraz sıkı oturuyor.', 'siyah'],
    ['Pınar G.', 5, '2026-11-15', 'Yeni eve taşınan arkadaşıma götürdüm, kahkaha garanti.', 'bej'],
  ],
  'esneyen-kedi-saksi': [
    ['Nazlı O.', 5, '2026-12-22', 'Kaktüsüm sonunda hak ettiği yere kavuştu. Tablası da varmış, su sorunu olmuyor.', 'beyaz'],
    ['İrem S.', 5, '2026-12-13', 'Kedime benziyor diye aldım, gerçekten benziyor.', 'siyah'],
    ['Cansu V.', 4, '2026-12-08', 'Çok güzel ama bitkinin dahil olmadığını sonradan fark ettim. Açıklamada yazıyormuş.', 'pudra'],
  ],
  'kapusonlu-kalemlik': [
    ['Fatma H.', 5, '2026-11-27', 'Kızımın öğretmenine aldık, sınıfta herkes görmek istemiş.', 'sari'],
    ['Tolga İ.', 5, '2026-11-11', 'Ön cebi gerçekten işe yarıyor, ataşları oraya koyuyorum.', 'zumrut'],
    ['Buse L.', 4, '2026-10-17', 'Güzel ve sağlam. Uzun cetvel sığmıyor ama kalem için geniş.', 'siyah'],
    ['Melis C.', 5, '2026-09-30', 'Rengi canlı, ipleri çok tatlı.', 'sari'],
    ['Yasin K.', 5, '2026-09-14', 'Ofiste masamın en sevilen parçası.', 'siyah'],
  ],
  'deniz-feneri-gece-lambasi': [
    ['Ebru D.', 5, '2026-12-16', 'Oğlum artık karanlıkta uyumaktan korkmuyor. Işığı tam kararında.', 'kirmizi'],
    ['Volkan T.', 5, '2026-12-04', 'Korkuluğuna kadar işlenmiş. Kargoda hiçbir şey olmamış.', 'mavi'],
    ['Sibel A.', 4, '2026-11-20', 'Çok güzel ama kablosu biraz daha uzun olabilirdi.', 'kirmizi'],
    ['Cem R.', 5, '2026-11-06', 'Deniz kenarında oturan annemlere aldım, salona koydular.', 'siyah'],
  ],
  'kartal-kanat-gece-lambasi': [
    ['Mustafa E.', 5, '2026-12-23', 'Duvara vuran kanatlar fotoğraftakinden bile etkileyici.', 'standart'],
    ['Derya B.', 5, '2026-12-19', 'Eşime doğum gününde aldım. İki ışık rengi olması iyi düşünülmüş.', 'standart'],
    ['Ahmet Ş.', 4, '2026-12-16', 'Etkili bir lamba. Duvara uzaklığını ayarlamak birkaç deneme istiyor.', 'standart'],
  ],
  'elmas-desenli-masa-lambasi': [
    ['Leyla Ö.', 5, '2026-11-22', 'Kapalıyken de güzel duruyor. Komodinime tam oldu.', 'beyaz'],
    ['Gökhan M.', 4, '2026-10-14', 'Işığı yumuşak, okuma lambası gibi düşünmeyin. Ortam için ideal.', 'zumrut'],
    ['Hande İ.', 5, '2026-09-08', 'Turkuazı çok canlı, odanın havası değişti.', 'turkuaz'],
  ],
  'poset-klipsi-seti': [
    ['Nermin K.', 5, '2026-12-11', 'Mutfakta en çok kullandığım şey oldu. Bir set daha alacağım.', 'karisik'],
    ['Fırat Y.', 5, '2026-11-18', 'Kahve paketini gerçekten sıkı kapatıyor.', 'karisik'],
    ['Şule D.', 4, '2026-10-25', 'İşini yapıyor. Çok kalın paketlerde biraz zorluyor.', 'karisik'],
    ['Rana T.', 5, '2026-09-16', 'Fiyatına göre çok iyi.', 'karisik'],
  ],
  'bestas-stres-carki': [
    ['Berk A.', 5, '2026-12-07', 'Dönüşü uzun sürüyor, düğmelerin sesi de rahatsız etmiyor.', 'siyah'],
    ['Oya G.', 4, '2026-10-19', 'Oğlum çok sevdi, okula götürüyor.', 'beyaz'],
    ['Uğur S.', 5, '2026-08-28', 'Kalitesi beklediğimin üstünde.', 'siyah'],
  ],
  'prizma-low-poly-vazo': [
    ['Ceren B.', 5, '2026-12-24', 'Zümrüt rengi fotoğraftakinin aynısı. İçine kuru cipso koydum, konsolun üstü bir anda değişti.', 'zumrut'],
    ['Hülya K.', 5, '2026-12-17', 'Hafif ama devrilmiyor. Gelen misafirler nereden aldığımı soruyor.', 'zumrut'],
    ['Barış E.', 4, '2026-12-10', 'Çok şık. Yakından bakınca baskı çizgileri görünüyor ama bu ürünün doğası böyle.', 'siyah'],
    ['Gamze U.', 5, '2026-12-05', 'Beyazını aldım, sade ve güzel. Paketleme çok sağlamdı.', 'beyaz'],
    ['Selma Ç.', 5, '2026-12-03', 'Anneme aldım, çiçeğini de yanında götürdüm. Çok beğendi.', 'zumrut'],
    ['Murat O.', 5, '2026-12-02', 'Altın renkli olan rafta heykel gibi duruyor.', 'altin'],
  ],
  'nervurlu-damla-vazo': [
    ['Yeşim A.', 5, '2026-11-25', 'Pampaslarım için arıyordum, ağız genişliği tam oldu.', 'beyaz'],
    ['Tülay S.', 4, '2026-11-04', 'Kum rengi beklediğimden biraz açık, yine de uydu.', 'kum'],
    ['Eda N.', 5, '2026-10-20', 'Sade, düzgün, sağlam.', 'beyaz'],
  ],
  'dalga-yivli-vazo': [
    ['Kerem D.', 5, '2026-11-21', 'Yivlerin dönüşü çok iyi. Siyahı mat, parmak izi tutmuyor.', 'siyah'],
    ['Aylin F.', 5, '2026-10-31', 'İçine cam tüp koyup taze lale kullandım, sorun olmadı.', 'beyaz'],
    ['Sinem K.', 4, '2026-10-09', 'Bordo rengi güzel, bir tık daha koyu bekliyordum.', 'bordo'],
  ],
  'orgu-desen-saksi-seti': [
    ['Nurcan Y.', 5, '2026-12-19', 'İki desenin farklı olması çok hoş. Mutfak penceresine tam oturdu.', 'bej'],
    ['Esra P.', 5, '2026-12-06', 'Tepsisi sayesinde etraf ıslanmıyor.', 'siyah'],
    ['Filiz A.', 4, '2026-11-23', 'Güzel set. Bitkileri ben ekledim, küçük boy saksı tam giriyor.', 'pudra'],
    ['Meltem R.', 5, '2026-11-17', 'Ev hediyesi olarak aldım, çok beğenildi.', 'bej'],
  ],
  'damla-tealight-mumluk': [
    ['Canan İ.', 5, '2026-12-15', 'Balkonda kullanıyoruz, rüzgârda bile sönmüyor.', 'beyaz'],
    ['Özge T.', 5, '2026-11-29', 'Işığı duvara çok güzel vuruyor.', 'kum'],
    ['Halil B.', 4, '2026-11-10', 'Şık duruyor. Mumu değiştirirken biraz dikkat etmek gerekiyor.', 'siyah'],
  ],
  'sarmal-oda-kokusu': [
    ['Pelin S.', 5, '2026-12-25', 'Orman Amberi kokusu bütün girişi sarıyor ama baş ağrıtmıyor.', 'beyaz'],
    ['Arzu K.', 5, '2026-12-20', 'Şişesi o kadar güzel ki bitince vazo yapacağım.', 'mavi'],
    ['Nihan D.', 4, '2026-12-17', 'İlk hafta çok yoğundu, iki çubuğu çıkardım, tam oldu.', 'altin'],
    ['Taner G.', 5, '2026-12-13', 'Ofise aldım, herkes memnun.', 'gri'],
    ['Sema U.', 5, '2026-12-11', 'Öğretmenimize götürdük, yanında kartı da vardı.', 'yesil'],
  ],
  'orman-amberi-mum': [
    ['Dilara M.', 5, '2026-12-26', 'Yakmadan bile kokuyor. Bardağı zaten başlı başına güzel.', 'orman-amberi'],
    ['Şeyma E.', 5, '2026-12-23', 'Eşit yanıyor, isi yok. İkinci siparişim.', 'orman-amberi'],
    ['Cihan A.', 5, '2026-12-21', 'Sandal ve Vanilya kış akşamı kokusu. Çok sevdik.', 'sandal-vanilya'],
    ['Ayça P.', 4, '2026-12-19', 'Beyaz Çiçek biraz hafif kaldı, büyük oda için iki tane gerekebilir.', 'beyaz-cicek'],
    ['Reyhan T.', 5, '2026-12-18', 'Kurdeleli kutusuyla geldi, hiçbir şey eklemeden hediye ettim.', 'orman-amberi'],
  ],
  'altigen-cerezlik': [
    ['Güler H.', 5, '2026-11-12', 'Bayram sofrasında çok iş gördü, gözleri tek tek yıkadım.', 'altin'],
    ['Nesrin C.', 4, '2026-10-06', 'Göründüğünden büyük, küçük sehpa için ölçüsüne bakın.', 'beyaz'],
    ['Ali R.', 5, '2026-09-21', 'Anahtar, saat, cüzdan: hepsinin yeri belli oldu.', 'siyah'],
  ],
  'yivli-dis-fircalik': [
    ['Sude N.', 5, '2026-12-02', 'Altındaki tabla çıkıyor, temizlemesi kolay.', 'gri'],
    ['Levent K.', 5, '2026-10-27', 'Banyoya düzen geldi. Tıraş makinesi de sığıyor.', 'beyaz'],
    ['Özlem B.', 4, '2026-09-05', 'Güzel ve sade. Elektrikli fırçanın gövdesi biraz sıkı giriyor.', 'zumrut'],
  ],
  'anka-duvar-panosu': [
    ['Kübra Z.', 5, '2026-12-27', 'Gölgesiyle birlikte iki kat büyük görünüyor. Şablonu sayesinde on dakikada astık.', 'altin'],
    ['Erdem Y.', 5, '2026-12-25', 'Dükkânın girişine aldım, harika oldu.', 'siyah'],
  ],
  'turk-kahvesi-fincan-seti': [
    ['Nilgün A.', 5, '2026-12-24', 'Yaldızı çok zarif. Fincanın boyu tam Türk kahvesi ölçüsünde.', 'zumrut'],
    ['Hatice S.', 5, '2026-12-19', 'Kızımın söz kahvesi bu fincanlarla içildi.', 'beyaz'],
    ['Oktay D.', 4, '2026-12-15', 'Çok güzel ama bulaşık makinesine giremiyor, bilerek alın.', 'zumrut'],
    ['Seda K.', 5, '2026-12-10', 'Paketi o kadar sağlam ki kırılması mümkün değil.', 'siyah'],
  ],
  'kalp-kulplu-kupa': [
    ['Beyza T.', 5, '2026-12-22', 'İkisini birlikte aldım, yan yana koyunca kalp oluyor. Çok tatlı.', 'kirmizi'],
    ['Yusuf E.', 5, '2026-12-08', 'Sevgilime aldım, her sabah onunla içiyormuş.', 'kirmizi'],
    ['Damla Ö.', 5, '2026-11-28', 'Pembesi çok güzel. Kulpu elde rahat.', 'pembe'],
    ['Sinan G.', 4, '2026-11-21', 'Kupa güzel, tek alınca kulpun anlamı biraz eksik kalıyor. İki tane alın.', 'siyah'],
  ],
  't-kulplu-kupa': [
    ['Alper N.', 5, '2026-12-05', 'Kulpu ilk gün garip geliyor, sonra başkasını kullanamıyorsunuz.', 'sari'],
    ['Merih C.', 4, '2026-11-01', 'Eğlenceli bir hediye. Yazı ofiste herkesin ortak duygusu oldu.', 'siyah'],
    ['Tuğçe L.', 5, '2026-10-13', 'Rengi çok canlı, dolu dolu bir kupa.', 'yesil'],
  ],
  'iyi-ki-varsin-kupa': [
    ['Hilal K.', 5, '2026-12-21', 'En yakın arkadaşıma aldım, mesaj atıp ağladığını söyledi.', 'kirmizi'],
    ['Ferhat A.', 5, '2026-11-27', 'Not kartı da eklemişler, el yazısı gibi basılmış.', 'kirmizi'],
    ['Zehra U.', 4, '2026-10-30', 'Baskı temiz, kırmızısı canlı.', 'kirmizi'],
  ],
  'baba-kupasi': [
    ['Ece D.', 5, '2026-12-03', 'Babam hiçbir hediyeyi kullanmaz, bunu her gün kullanıyor.', 'siyah'],
    ['Samet Ö.', 5, '2026-10-22', 'Sade olması tam istediğim şeydi.', 'siyah'],
    ['İpek Y.', 4, '2026-08-19', 'Güzel, hızlı geldi. Kutusu biraz ezilmişti ama kupa sağlamdı.', 'siyah'],
  ],
  'anilar-hediye-kutusu': [
    ['Melike S.', 5, '2026-12-27', 'Açtığında kutunun kendisine bile sevindi. Kupadaki ismi çok düzgün basılmış.', 'standart'],
    ['Orhan B.', 5, '2026-12-24', 'Tek tıkla hazır hediye arayanlar için birebir.', 'standart'],
    ['Gül N.', 5, '2026-12-20', 'Mumun kokusu kutunun içine sinmiş, açar açmaz geliyor.', 'standart'],
    ['Tarık E.', 4, '2026-12-18', 'Çok şık. Kuru çiçeği biraz daha dolu olabilirdi.', 'standart'],
  ],
  'emaye-kamp-kupasi': [
    ['Umut K.', 5, '2026-12-01', 'Üç kampta kullandım, ocağın üstüne de koydum. Baskısı duruyor.', 'siyah'],
    ['Bahar S.', 5, '2026-10-26', 'Hafif, çantanın dışına asıyorum.', 'kirmizi'],
    ['Efe T.', 4, '2026-09-23', 'Sıcak içecekte kulbu biraz ısınıyor, emaye olduğu için normal.', 'yesil'],
  ],
  'led-karalama-tahtasi': [
    ['Irmak A.', 5, '2026-12-26', 'Her sabah birbirimize not bırakıyoruz.', 'standart'],
    ['Koray D.', 4, '2026-12-22', 'Karanlıkta çok güzel. Gündüz ışığında yazılar daha az parlıyor.', 'standart'],
    ['Sevil G.', 5, '2026-12-20', 'Kızım çizim yapmak için kullanıyor, silmesi kolay.', 'standart'],
  ],
  'isme-ozel-zumrut-kupa': [
    ['Mert Y.', 5, '2026-12-27', 'Sitede gördüğüm neyse gelen de o. Yaldızı gerçekten parlıyor.', 'zumrut'],
    ['Simge K.', 5, '2026-12-25', 'İsmin yazı tipini seçebilmek çok iyi. Eşim çok beğendi.', 'zumrut'],
    ['Adem Ç.', 5, '2026-12-23', 'Ofisteki beş kişiye ayrı ayrı isimle aldım, hepsi doğru geldi.', 'siyah'],
    ['Büşra P.', 5, '2026-12-22', 'Siparişten üç gün sonra elimdeydi.', 'beyaz'],
    ['Rıza A.', 4, '2026-12-20', 'Çok güzel ama elde yıkamak gerekiyor, onu bilerek alın.', 'zumrut'],
    ['Naz E.', 5, '2026-12-18', '“Ğ” harfi düzgün basılmış, bu bile yeter.', 'zumrut'],
  ],
  'kendin-tasarla-kupa': [
    ['Yağmur D.', 5, '2026-12-24', 'Fotoğrafı yükleyince kupada görünmesi çok iyi. Yerini de ayarladım.', 'siyah'],
    ['Kadir S.', 5, '2026-12-16', 'Kedimin fotoğrafını bastırdım. Renkler canlı çıktı.', 'mavi'],
    ['Ezgi B.', 4, '2026-12-09', 'Güzel oldu. Karanlık fotoğraf seçmeyin, biraz koyu basılıyor.', 'kirmizi'],
    ['Halime T.', 5, '2026-12-02', 'Torunların fotoğrafıyla anneanneye gitti.', 'pembe'],
    ['Suat K.', 5, '2026-11-28', 'Beklediğimden hızlı hazırlandı.', 'yesil'],
  ],
  'ogretmenler-gunu-kupasi': [
    ['Aysun G.', 5, '2026-11-25', 'Sınıf annesi olarak altı tane aldım, hepsinde isimler doğruydu.', 'canim-ogretmenim'],
    ['Emine Ş.', 5, '2026-11-24', 'Öğretmenimiz branş tasarımına çok sevindi.', 'brans-tasarimi'],
    ['Okan F.', 4, '2026-11-22', 'Güzel ama 24 Kasım’dan önce yoğunluk oluyor, erken sipariş verin.', 'canim-ogretmenim'],
  ],
  'sihirli-kupa': [
    ['Şeref U.', 5, '2026-12-26', 'Kahveyi doldurunca eşimin yüzünü görmeliydiniz.', 'standart'],
    ['Aybüke N.', 5, '2026-12-19', 'Fotoğraf net çıktı, siyahı da düzgün.', 'standart'],
    ['Cenk H.', 4, '2026-12-13', 'Etkisi çok güzel. Yalnızca elde yıkanıyor.', 'standart'],
  ],
  'altin-cerceve': [
    ['Gonca A.', 5, '2026-12-27', 'Düğün fotoğrafımızı bastırdık. Çerçevesi ağır ve kaliteli.', 'altin'],
    ['Doruk M.', 5, '2026-12-23', 'Siyah beyaz olsun diye not yazdım, harika dönüştürmüşler.', 'altin'],
    ['Lale S.', 4, '2026-12-21', 'Çok şık. 13 × 18 küçük gelirse ortancayı alın.', 'ceviz'],
    ['Yiğit K.', 5, '2026-12-19', 'Askısı da varmış, duvara astık.', 'siyah'],
  ],
  'pleksi-plaket': [
    ['Ayşegül T.', 5, '2026-12-22', 'Babamın emekliliği için yaptırdık. Yazıyı ekranda görerek yazmak çok rahat.', 'standart'],
    ['Fikret B.', 5, '2026-12-17', 'Ahşabı gerçek ahşap, pleksisi kalın.', 'standart'],
    ['Nur Ç.', 5, '2026-12-14', 'Öğretmenimize sınıfça aldık, çok duygulandı.', 'standart'],
  ],
  'plaka-anahtarlik': [
    ['Selçuk D.', 5, '2026-12-21', 'Yeni araba alan kuzenime aldım. Plaka birebir.', 'standart'],
    ['Eren A.', 5, '2026-12-06', 'Ucuz ama özenli. Baskısı iki ayda silinmedi.', 'standart'],
    ['Tuba K.', 4, '2026-11-13', 'Halkası sağlam. Biraz daha büyük olabilirdi.', 'standart'],
    ['Ozan P.', 5, '2026-10-08', 'Altına çocukların adını yazdırdım.', 'standart'],
  ],
  'fotografli-puzzle': [
    ['Berna U.', 5, '2026-12-11', 'Oğlum kendi fotoğrafını tamamlarken çok eğlendi.', 'standart'],
    ['Cavit S.', 4, '2026-11-05', 'Parçalar düzgün kesilmiş. Gökyüzü olan fotoğraf seçmeyin, zor oluyor.', 'standart'],
  ],
  'kisiye-ozel-mouse-pad': [
    ['Doğan E.', 5, '2026-11-30', 'Kaymıyor, kenarları atmadı.', 'gece'],
    ['Şebnem K.', 4, '2026-10-16', 'Kendi fotoğrafımı bastırdım, renkler biraz mat ama güzel.', 'orman'],
  ],
  'cocuk-matarasi': [
    ['Özden A.', 5, '2026-12-12', 'Adı yazdığı için okulda kaybolmuyor. Dönem başından beri kullanıyor.', 'dinozor'],
    ['Gizem T.', 5, '2026-10-28', 'Su akşama kadar soğuk kalıyor.', 'yildiz'],
    ['Haluk R.', 4, '2026-10-03', 'Kapağı ilk günlerde biraz sertti, sonra alıştı.', 'dinozor'],
  ],
  'tas-baski': [
    ['Vildan S.', 5, '2026-12-08', 'Kenarlarının doğal olması çok güzel. Annemin vitrininde.', 'standart'],
    ['Remzi K.', 5, '2026-10-11', 'Ağır ve sağlam, fotoğraf net.', 'standart'],
  ],
  'baskili-tisort': [
    ['Sarp D.', 5, '2026-11-29', 'Kumaşı dolgun, beş yıkamadan sonra baskı aynı.', 'siyah'],
    ['Çiğdem A.', 4, '2026-10-24', 'Kalıbı rahat. Ben M giyerim, M tam oldu.', 'beyaz'],
    ['Umay B.', 5, '2026-09-18', 'Zümrüt rengi çok güzel, altın baskı yakışmış.', 'zumrut'],
  ],
  'logolu-kurumsal-kupa': [
    ['Aslıhan K.', 5, '2026-12-04', 'Ekip için 30 adet aldık. Baskıdan önce görsel onayı istemeleri güven verdi.', 'beyaz'],
    ['Cüneyt O.', 5, '2026-09-26', 'Fuar için yetiştirdiler, logo rengi doğru çıktı.', 'zumrut'],
  ],
};

/** Ana sayfada öne çıkan üç yorum: [ürün, yorum sırası] */
const FEATURED_REVIEWS = [
  ['isme-ozel-zumrut-kupa', 0],
  ['kalp-kuyruklu-kedi-cifti', 0],
  ['anilar-hediye-kutusu', 0],
];
return { REVIEWS, FEATURED_REVIEWS };
})();

// ---- data/taxonomy.js
const m8 = (() => {
/** Kategoriler, markalar, renkler ve filtrelerde kullanılan özellikler. */
const CATEGORIES = [
  {
    id: '3d-baski',
    name: '3D Baskı Ürünler',
    short: '3D Baskı',
    image: 'cat/3d-baski',
    intro: 'Kendi atölyemizde katman katman basılan biblolar, gece lambaları ve masaüstü eşyaları.',
    subs: [
      { id: 'biblo-figur', name: 'Biblo ve Figür' },
      { id: 'gece-lambalari', name: 'Gece Lambaları' },
      { id: 'masaustu-duzenleyici', name: 'Masaüstü ve Düzenleyici' },
      { id: 'oyun-eglence', name: 'Oyun ve Eğlence' },
    ],
  },
  {
    id: 'dekoratif',
    name: 'Dekoratif Ürünler',
    short: 'Dekoratif',
    image: 'cat/dekoratif',
    intro: 'Vazolar, saksılar, mumlar ve oda kokuları. Evin bir köşesini değiştirmeye yeten parçalar.',
    subs: [
      { id: 'vazo-saksi', name: 'Vazo ve Saksı' },
      { id: 'mum-oda-kokusu', name: 'Mum ve Oda Kokusu' },
      { id: 'sunum-mutfak', name: 'Sunum ve Banyo' },
      { id: 'duvar-raf', name: 'Duvar ve Raf' },
    ],
  },
  {
    id: 'hediyelik',
    name: 'Hediyelik Ürünler',
    short: 'Hediyelik',
    image: 'cat/hediyelik',
    intro: 'Kupalar, fincanlar ve hazır hediye kutuları. Paketlenmiş olarak, verilmeye hazır gelir.',
    subs: [
      { id: 'kupa-fincan', name: 'Kupa ve Fincan' },
      { id: 'hediye-setleri', name: 'Hediye Setleri' },
      { id: 'masa-hediyeleri', name: 'Masa Hediyeleri' },
    ],
  },
  {
    id: 'kisiye-ozel',
    name: 'Kişiye Özel Ürünler',
    short: 'Kişiye Özel',
    image: 'cat/kisiye-ozel',
    intro: 'İsmi, tarihi ya da fotoğrafı siz verin; nasıl görüneceğini sipariş vermeden önce ekranda görün.',
    subs: [
      { id: 'isimli-kupalar', name: 'İsimli ve Baskılı Kupalar' },
      { id: 'fotografli-hediyeler', name: 'Fotoğraflı Hediyeler' },
      { id: 'plaket-aksesuar', name: 'Plaket ve Aksesuar' },
      { id: 'kurumsal-hediyeler', name: 'Kurumsal Hediyeler' },
    ],
  },
  {
    id: 'indirimli',
    name: 'İndirimli Ürünler',
    short: 'İndirimli',
    image: 'cat/indirimli',
    virtual: true,
    intro: 'Fiyatı düşen ürünlerin tamamı burada. İndirim oranı ürünün önceki satış fiyatına göre hesaplanır.',
    subs: [],
  },
];

const BRANDS = [
  { id: 'anka-kusu', name: 'Anka Kuşu' },
  { id: 'anka-atolye', name: 'Anka Atölye' },
  { id: 'anka-ev', name: 'Anka Ev' },
  { id: 'anka-baski', name: 'Anka Baskı' },
];

/** anahtar: [görünen ad, renk örneği, (ikinci renk), filtre ailesi] */
const VARIANTS = {
  'siyah-beyaz': { label: 'Siyah ve beyaz', swatch: ['#1c1c1d', '#f1ece3'], family: 'siyah' },
  altin: { label: 'Altın', swatch: ['#c59a45'], family: 'altin' },
  antrasit: { label: 'Antrasit', swatch: ['#4b4e51'], family: 'gri' },
  sari: { label: 'Sarı', swatch: ['#ecb91c'], family: 'sari' },
  kirmizi: { label: 'Kırmızı', swatch: ['#c2222d'], family: 'kirmizi' },
  siyah: { label: 'Siyah', swatch: ['#1d1d1e'], family: 'siyah' },
  yesil: { label: 'Yeşil', swatch: ['#1f7f45'], family: 'yesil' },
  mavi: { label: 'Mavi', swatch: ['#2a62b4'], family: 'mavi' },
  bej: { label: 'Bej', swatch: ['#d9c8ab'], family: 'bej' },
  beyaz: { label: 'Beyaz', swatch: ['#f7f4ee'], family: 'beyaz' },
  pudra: { label: 'Pudra', swatch: ['#e2b7ab'], family: 'pembe' },
  zumrut: { label: 'Zümrüt', swatch: ['#164a32'], family: 'yesil' },
  turkuaz: { label: 'Turkuaz', swatch: ['#38c3b3'], family: 'mavi' },
  kum: { label: 'Kum', swatch: ['#cdb491'], family: 'bej' },
  bordo: { label: 'Bordo', swatch: ['#6d1f2b'], family: 'kirmizi' },
  gri: { label: 'Gri', swatch: ['#8f9497'], family: 'gri' },
  pembe: { label: 'Pembe', swatch: ['#e58ea6'], family: 'pembe' },
  turuncu: { label: 'Turuncu', swatch: ['#e9742b'], family: 'turuncu' },
  ceviz: { label: 'Ceviz', swatch: ['#6d4529'], family: 'kahverengi' },
  karisik: { label: 'Karışık renkler', swatch: ['#c2222d', '#1f7f45'], family: 'karisik' },
  standart: { label: 'Standart', swatch: [], family: '' },
  'orman-amberi': { label: 'Orman Amberi', swatch: ['#123524'], family: 'yesil' },
  'beyaz-cicek': { label: 'Beyaz Çiçek', swatch: ['#f3eee4'], family: 'beyaz' },
  'sandal-vanilya': { label: 'Sandal ve Vanilya', swatch: ['#c9a67c'], family: 'bej' },
  'canim-ogretmenim': { label: 'Canım Öğretmenim', swatch: [], family: '' },
  'brans-tasarimi': { label: 'Branş tasarımı', swatch: [], family: '' },
  gece: { label: 'Gece manzarası', swatch: [], family: '' },
  orman: { label: 'Orman manzarası', swatch: [], family: '' },
  dinozor: { label: 'Dinozorlu', swatch: [], family: '' },
  yildiz: { label: 'Yıldızlı', swatch: [], family: '' },
};

const COLOR_FAMILIES = [
  { id: 'beyaz', name: 'Beyaz', hex: '#f7f4ee' },
  { id: 'bej', name: 'Bej', hex: '#d6c3a4' },
  { id: 'altin', name: 'Altın', hex: '#c59a45' },
  { id: 'sari', name: 'Sarı', hex: '#ecb91c' },
  { id: 'turuncu', name: 'Turuncu', hex: '#e9742b' },
  { id: 'kirmizi', name: 'Kırmızı', hex: '#b9222d' },
  { id: 'pembe', name: 'Pembe', hex: '#e39aa8' },
  { id: 'mavi', name: 'Mavi', hex: '#2a62b4' },
  { id: 'yesil', name: 'Yeşil', hex: '#1c5b3b' },
  { id: 'kahverengi', name: 'Kahverengi', hex: '#6d4529' },
  { id: 'gri', name: 'Gri', hex: '#85898c' },
  { id: 'siyah', name: 'Siyah', hex: '#1d1d1e' },
];

const RECIPIENTS = [
  { id: 'sevgiliye', name: 'Sevgiliye' },
  { id: 'anneye', name: 'Anneye' },
  { id: 'babaya', name: 'Babaya' },
  { id: 'arkadasa', name: 'Arkadaşa' },
  { id: 'ogretmene', name: 'Öğretmene' },
  { id: 'cocuga', name: 'Çocuğa' },
  { id: 'is-yerine', name: 'İş yerine' },
];

const OCCASIONS = [
  { id: 'dogum-gunu', name: 'Doğum günü' },
  { id: 'yildonumu', name: 'Yıl dönümü' },
  { id: 'yeni-ev', name: 'Yeni ev' },
  { id: 'ozel-gunler', name: 'Anneler, Babalar ve Öğretmenler Günü' },
  { id: 'icinden-geldi', name: 'Bir sebebi yok' },
];

const MATERIALS = [
  { id: 'pla', name: 'PLA (3D baskı)' },
  { id: 'seramik', name: 'Seramik' },
  { id: 'emaye', name: 'Emaye' },
  { id: 'cam-mum', name: 'Cam ve mum' },
  { id: 'pleksi', name: 'Pleksi' },
  { id: 'ahsap', name: 'Ahşap' },
  { id: 'tas', name: 'Doğal taş' },
  { id: 'celik', name: 'Çelik' },
  { id: 'kumas', name: 'Kumaş' },
  { id: 'karton', name: 'Karton' },
];

const index = (list) => new Map(list.map((item) => [item.id, item]));
const categoryIndex = index(CATEGORIES);
const brandIndex = index(BRANDS);

const getCategory = (id) => categoryIndex.get(id);
const getBrand = (id) => brandIndex.get(id);
const getSub = (categoryId, subId) => getCategory(categoryId)?.subs.find((sub) => sub.id === subId);
const getVariant = (key) => VARIANTS[key];
return { CATEGORIES, BRANDS, VARIANTS, COLOR_FAMILIES, RECIPIENTS, OCCASIONS, MATERIALS, getCategory, getBrand, getSub, getVariant };
})();

// ---- data/store-info.js
const m9 = (() => {
/**
 * Mağaza bilgileri ve ticari kurallar tek yerde durur.
 * ÖRNEK olarak işaretli alanlar yayına almadan önce gerçek bilgilerle değiştirilmelidir.
 */
const STORE = {
  name: 'Anka Kuşu Gift Shop',
  slogan: 'Her hediye bir hikâye.',
  instagram: { handle: 'ankakusu_gift_shop', url: 'https://www.instagram.com/ankakusu_gift_shop/' },

  // ÖRNEK iletişim bilgileri
  phone: '0850 000 00 00',
  email: 'merhaba@ornek-magaza.com',
  address: 'Örnek Mahallesi, Atölye Sokak No: 1',
  hours: 'Hafta içi 09.00–18.00, cumartesi 10.00–15.00',

  // Ülke koduyla, boşluksuz yazılır (905xxxxxxxxx). Boşken WhatsApp kişi seçme ekranıyla açılır.
  whatsapp: '',

  // ÖRNEK yasal bilgiler
  legalName: 'Anka Kuşu Gift Shop (ticaret unvanı eklenecek)',
  bank: { name: 'Örnek Banka', holder: 'Anka Kuşu Gift Shop', iban: 'TR00 0000 0000 0000 0000 0000 00' },
};

const RULES = {
  freeShippingLimit: 750,
  codFee: 34.9,
  codLimit: 5000,
  giftWrapPrice: 49.9,
  maxQuantity: 10,
  returnDays: 14,
  pageSize: 12,
  // En son eklenen kaç ürün “Yeni” etiketi taşısın
  newCount: 12,
};

const SHIPPING_METHODS = [
  { id: 'standart', name: 'Standart kargo', note: 'Kargoya verildikten sonra 1–4 iş günü', price: 79.9, freeOverLimit: true, days: [1, 4] },
  { id: 'hizli', name: 'Hızlı kargo', note: 'Kargoya verildikten sonra ertesi iş günü', price: 129.9, freeOverLimit: false, days: [1, 1] },
];

const PAYMENT_METHODS = [
  { id: 'kart', name: 'Kredi veya banka kartı', note: 'Visa, Mastercard, Troy ve American Express' },
  { id: 'havale', name: 'Havale veya EFT', note: 'Ödemeniz ulaşınca hazırlığa başlarız' },
  { id: 'kapida', name: 'Kapıda ödeme', note: 'Teslimatta nakit veya kartla' },
];

/** Vade farksız taksit seçenekleri; alt sınır sepet toplamına göre uygulanır. */
const INSTALLMENTS = [
  { count: 1, min: 0 },
  { count: 2, min: 500 },
  { count: 3, min: 500 },
  { count: 6, min: 1500 },
];
return { STORE, RULES, SHIPPING_METHODS, PAYMENT_METHODS, INSTALLMENTS };
})();

// ---- lib/storage.js
const m10 = (() => {
/**
 * localStorage üzerinde kalıcı, abone olunabilir küçük durum deposu.
 * Tarayıcı depolamayı engellerse (gizli mod vb.) bellek içinde çalışmaya devam eder.
 */
const PREFIX = 'ankakusu:';
const memory = new Map();

function read(key) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return memory.get(key);
  }
}

function write(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* bellek yeterli */ }
}

const stores = new Map();

function createStore(key, initial) {
  let state = read(key);
  if (state === undefined) state = structuredClone(initial);
  const listeners = new Set();
  const store = {
    get: () => state,
    set(next) {
      state = typeof next === 'function' ? next(state) : next;
      write(key, state);
      listeners.forEach((listener) => listener(state));
      return state;
    },
    reset() { return store.set(structuredClone(initial)); },
    subscribe(listener, { signal } = {}) {
      listeners.add(listener);
      const stop = () => listeners.delete(listener);
      if (signal) signal.addEventListener('abort', stop, { once: true });
      return stop;
    },
    /** Başka sekmede yapılan değişikliği alır. */
    sync() {
      const fresh = read(key);
      state = fresh === undefined ? structuredClone(initial) : fresh;
      listeners.forEach((listener) => listener(state));
    },
  };
  stores.set(PREFIX + key, store);
  return store;
}

window.addEventListener('storage', (event) => {
  if (event.key === null) stores.forEach((store) => store.sync());
  else stores.get(event.key)?.sync();
});

function clearAllStores() {
  stores.forEach((store) => store.reset());
}
return { createStore, clearAllStores };
})();

// ---- lib/format.js
const m11 = (() => {
/** Türkçe para, tarih ve metin biçimlendirme. */
const money = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat('tr-TR');

/** Rakam ile “TL” arasındaki boşluk bölünmez; fiyat satır sonunda ikiye ayrılmaz. */
const formatPrice = (value) => `${money.format(value)}\u00a0TL`;
/** Metin içinde kullanılır: tam sayıysa kuruşsuz yazar (“750 TL”). */
const formatPriceShort = (value) => (Number.isInteger(value) ? `${integer.format(value)}\u00a0TL` : formatPrice(value));
const formatRating = (value) => value.toFixed(1).replace('.', ',');

function discountRate(price, oldPrice) {
  return oldPrice && oldPrice > price ? Math.round((1 - price / oldPrice) * 100) : 0;
}

const formatDate = (value, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('tr-TR', options).format(new Date(value));

/** Tarihi sabit resmî tatiller (ay-gün). Dinî bayramlar her yıl değiştiği için burada yoktur. */
const HOLIDAYS = new Set(['1-1', '4-23', '5-1', '5-19', '7-15', '8-30', '10-29']);

/** Hafta sonu ve resmî tatilleri atlayarak iş günü ekler. */
function addBusinessDays(from, days) {
  const date = new Date(from);
  let left = days;
  while (left > 0) {
    date.setDate(date.getDate() + 1);
    const weekend = date.getDay() === 0 || date.getDay() === 6;
    if (!weekend && !HOLIDAYS.has(`${date.getMonth() + 1}-${date.getDate()}`)) left -= 1;
  }
  return date;
}

function formatDateRange(start, end) {
  const sameMonth = start.getMonth() === end.getMonth();
  const day = { day: 'numeric' };
  const full = { day: 'numeric', month: 'long' };
  return `${formatDate(start, sameMonth ? day : full)}–${formatDate(end, full)}`;
}

/** Teslimat aralığı: “4–5 Ocak arasında”, tek güne denk geliyorsa “4 Ocak günü” */
const formatArrival = (start, end) => (start.toDateString() === end.toDateString()
  ? `${formatDate(end, { day: 'numeric', month: 'long' })} günü`
  : `${formatDateRange(start, end)} arasında`);

/** Arama ve karşılaştırma için Türkçe karakterleri sadeleştirir: "Çerçeve" → "cerceve". */
function normalize(text) {
  return String(text)
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const slugify = (text) => normalize(text).replace(/\s+/g, '-');
return { formatPrice, formatPriceShort, formatRating, discountRate, formatDate, addBusinessDays, formatDateRange, formatArrival, normalize, slugify };
})();

// ---- services/catalog.js
const m12 = (() => {
const { PRODUCTS, BUNDLES } = m6;
const { REVIEWS, FEATURED_REVIEWS } = m7;
const { CATEGORIES, VARIANTS, COLOR_FAMILIES, BRANDS, MATERIALS, RECIPIENTS, OCCASIONS, getBrand, getCategory, getSub } = m8;
const { RULES } = m9;
const { createStore } = m10;
const { discountRate, normalize } = m11;
/**
 * Katalog servisi. Arayüz ürün verisine yalnızca buradan ulaşır.
 * İkinci aşamada `load()` sunucudan veri çekecek; geri kalan fonksiyonların imzası değişmeyecek.
 */

const imagePath = (slug, name, small = false) => `assets/img/urun/${slug}/${name}${small ? '-s' : ''}.webp`;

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

async function load() {
  products = PRODUCTS.map(enrich);
  // “Yeni” etiketi takvime değil ekleniş sırasına bakar; ürün eklenmediği aylarda da vitrin boş kalmaz.
  [...products].sort(byNewest).slice(0, RULES.newCount).forEach((product) => { product.isNew = true; });
  bySlug = new Map(products.map((product) => [product.slug, product]));
}

const getProduct = (slug) => bySlug.get(slug);
const getProducts = (slugs) => slugs.map(getProduct).filter(Boolean);
const allProducts = () => products;

const minQuantity = (product) => product.minQuantity || 1;
const maxQuantity = (product, variantKey) => {
  const stock = product.variants.find((variant) => variant.key === variantKey)?.stock ?? product.stock;
  return Math.min(product.maxQuantity || RULES.maxQuantity, stock);
};

/** Seçeneklere göre birim fiyat: { Boy: '24 cm' } */
function unitPrice(product, options = {}) {
  const delta = (product.options || []).reduce((sum, option) => sum + (option.values.find((value) => value.label === options[option.name])?.delta || 0), 0);
  return { price: product.price + delta, oldPrice: product.oldPrice ? product.oldPrice + delta : null };
}

/* ------------------------------------------------------------------ yorumlar */

const getReviews = (slug) => readReviews(slug);

function addReview({ slug, author, rating, text, variant }) {
  const review = { id: `u-${Date.now()}`, slug, author, rating, text, variant, date: new Date().toISOString().slice(0, 10), own: true };
  userReviews.set((list) => [review, ...list]);
  const product = PRODUCTS.find((item) => item.slug === slug);
  const fresh = enrich(product);
  products = products.map((item) => (item.slug === slug ? fresh : item));
  bySlug.set(slug, fresh);
  return review;
}

const featuredReviews = () => FEATURED_REVIEWS.map(([slug, index]) => {
  const [author, rating, date, text] = REVIEWS[slug][index];
  return { product: getProduct(slug), author, rating, date, text };
});

/* ------------------------------------------------------------------ listeler */

const byPopularity = (a, b) => b.sold - a.sold;
const byNewest = (a, b) => b.added.localeCompare(a.added);

const SORTS = [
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

const bestSellers = (limit = 8) => [...products].filter((p) => p.inStock).sort(byPopularity).slice(0, limit);
const newArrivals = (limit = 8) => [...products].sort(byNewest).slice(0, limit);
const onSale = (limit = 8) => products.filter((p) => p.discount).sort((a, b) => b.discount - a.discount).slice(0, limit);

function inCategory(categoryId, subId = '') {
  if (!categoryId) return products;
  if (categoryId === 'indirimli') return products.filter((p) => p.discount && (!subId || p.category === subId));
  return products.filter((p) => p.category === categoryId && (!subId || p.sub === subId));
}

const countIn = (categoryId, subId) => inCategory(categoryId, subId).length;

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

function search(query, list = products) {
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

function suggest(query) {
  const term = normalize(query);
  if (!term) return { products: [], categories: [], total: 0 };
  const found = search(query);
  const categories = CATEGORIES.flatMap((category) => [
    { label: category.name, path: `/kategori/${category.id}` },
    ...category.subs.map((sub) => ({ label: sub.name, parent: category.short, path: `/kategori/${category.id}/${sub.id}` })),
  ]).filter((entry) => normalize(entry.label).split(' ').some((word) => word.startsWith(term))).slice(0, 4);
  return { products: found.slice(0, 6), categories, total: found.length };
}

const POPULAR_SEARCHES = ['isme özel kupa', 'gece lambası', 'vazo', 'kokulu mum', 'öğretmene', 'anahtarlık'];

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

const FACET_KEYS = Object.keys(FACETS);
const facetItem = (key, id) => FACETS[key].items.find((item) => item.id === id);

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
function browse({ list, filters = {}, sort = 'onerilen', keepOrder = false }) {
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

function related(product, limit = 4) {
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

function boughtTogether(product) {
  const chosen = getProducts(BUNDLES[product.slug] || []);
  const rest = related(product, products.length).filter((other) => !chosen.includes(other));
  return [...chosen, ...rest].filter(isDirect).slice(0, 2);
}
return { imagePath, load, getProduct, getProducts, allProducts, minQuantity, maxQuantity, unitPrice, getReviews, addReview, featuredReviews, SORTS, bestSellers, newArrivals, onSale, inCategory, countIn, search, suggest, POPULAR_SEARCHES, FACET_KEYS, facetItem, browse, related, boughtTogether };
})();

// ---- services/favorites.js
const m13 = (() => {
const { createStore } = m10;
const { getProducts } = m12;
/** Favoriler, son bakılan ürünler ve “haber ver” kayıtları. */

const favorites = createStore('favorites', []);
const recent = createStore('recent', []);
const alerts = createStore('alerts', []);

const subscribeFavorites = favorites.subscribe;
const isFavorite = (slug) => favorites.get().includes(slug);
const favoriteCount = () => getProducts(favorites.get()).length;
const favoriteProducts = () => getProducts(favorites.get());

/** @returns {boolean} işlem sonrası favorilerde mi */
function toggleFavorite(slug) {
  const next = !isFavorite(slug);
  favorites.set((list) => (next ? [slug, ...list] : list.filter((item) => item !== slug)));
  return next;
}

function addRecent(slug) {
  recent.set((list) => [slug, ...list.filter((item) => item !== slug)].slice(0, 12));
}
const recentProducts = (except = '') => getProducts(recent.get().filter((slug) => slug !== except));

/** type: 'price' fiyat düşünce, 'stock' stoğa gelince */
function addAlert({ slug, variant, email, type }) {
  alerts.set((list) => [{ slug, variant, email, type, at: Date.now() }, ...list.filter((item) => !(item.slug === slug && item.type === type && item.variant === variant))]);
}
const hasAlert = (slug, type, variant) => alerts.get().some((item) => item.slug === slug && item.type === type && (type === 'price' || item.variant === variant));
const removeAlert = (slug, type) => alerts.set((list) => list.filter((item) => !(item.slug === slug && item.type === type)));
const listAlerts = () => alerts.get();
return { subscribeFavorites, isFavorite, favoriteCount, favoriteProducts, toggleFavorite, addRecent, recentProducts, addAlert, hasAlert, removeAlert, listAlerts };
})();

// ---- lib/html.js
const m14 = (() => {
/**
 * Küçük ve güvenli şablon yardımcısı.
 * html`...` içine konan her değer varsayılan olarak kaçışlanır (XSS koruması);
 * başka bir html`...` sonucu ya da raw() ile işaretlenen metin olduğu gibi basılır.
 */
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

function raw(value) {
  return new SafeHtml(String(value));
}

function toMarkup(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(toMarkup).join('');
  return escapeHtml(value);
}

function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) out += toMarkup(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Koşullu nitelikler: attrs({ disabled: true, 'aria-label': 'x', hidden: false }) */
function attrs(map) {
  return raw(Object.entries(map)
    .filter(([, value]) => value !== false && value !== null && value !== undefined)
    .map(([name, value]) => (value === true ? name : `${name}="${escapeHtml(value)}"`))
    .join(' '));
}

function cx(...names) {
  return names.filter(Boolean).join(' ');
}
return { escapeHtml, raw, html, attrs, cx };
})();

// ---- data/coupons.js
const m15 = (() => {
/**
 * Demo kuponlar.
 * type: 'percent' yüzde, 'fixed' tutar, 'shipping' ücretsiz standart kargo
 * min: en düşük sepet tutarı, max: en fazla indirim, category: yalnızca bu kategoriye uygulanır
 */
const COUPONS = [
  { code: 'HOSGELDIN10', type: 'percent', value: 10, max: 150, min: 300, title: 'İlk alışverişe %10 indirim', note: '300 TL ve üzeri, en fazla 150 TL', public: true },
  { code: 'ANKA50', type: 'fixed', value: 50, min: 600, title: '50 TL indirim', note: '600 TL ve üzeri sepetlerde', public: true },
  { code: 'KARGOBIZDEN', type: 'shipping', value: 0, min: 250, title: 'Standart kargo ücretsiz', note: '250 TL ve üzeri sepetlerde', public: true },
  { code: 'KISIYEOZEL15', type: 'percent', value: 15, max: 200, min: 0, category: 'kisiye-ozel', title: 'Kişiye özel ürünlerde %15', note: 'Yalnızca kişiye özel ürünlere uygulanır, en fazla 200 TL', public: true },
  { code: 'YAZ26', type: 'percent', value: 20, min: 0, title: 'Yaz indirimi', note: '', expires: '2026-08-31' },
];
return { COUPONS };
})();

// ---- services/coupons.js
const m16 = (() => {
const { COUPONS } = m15;
const { formatPrice } = m11;
/** Kupon doğrulama ve indirim hesabı. */

const publicCoupons = () => COUPONS.filter((coupon) => coupon.public);
const findCoupon = (code) => COUPONS.find((coupon) => coupon.code === String(code).trim().toLocaleUpperCase('en-US').replace(/İ/g, 'I').replace(/\s+/g, ''));

const eligibleTotal = (coupon, lines) => lines
  .filter((line) => !coupon.category || line.product.category === coupon.category)
  .reduce((sum, line) => sum + line.total, 0);

/** @returns {{ ok: boolean, message: string, coupon?: object }} */
function checkCoupon(code, lines) {
  if (!String(code).trim()) return { ok: false, message: 'Kupon kodunu yazın.' };
  const coupon = findCoupon(code);
  if (!coupon) return { ok: false, message: 'Böyle bir kupon yok. Kodu kontrol edip yeniden deneyin.' };
  if (coupon.expires && new Date(coupon.expires) < new Date()) return { ok: false, message: 'Bu kuponun süresi dolmuş.' };
  const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
  if (coupon.category && !eligibleTotal(coupon, lines)) return { ok: false, message: 'Bu kupon yalnızca kişiye özel ürünlerde geçerli.' };
  if (subtotal < coupon.min) return { ok: false, message: `Bu kupon ${formatPrice(coupon.min)} ve üzeri sepetlerde geçerli. ${formatPrice(coupon.min - subtotal)} daha ekleyin.` };
  return { ok: true, message: `${coupon.code} uygulandı: ${coupon.title}.`, coupon };
}

function couponDiscount(coupon, lines) {
  if (!coupon || coupon.type === 'shipping') return 0;
  const base = eligibleTotal(coupon, lines);
  const amount = coupon.type === 'percent' ? (base * coupon.value) / 100 : coupon.value;
  return Math.round(Math.min(amount, coupon.max || Infinity, base) * 100) / 100;
}
return { publicCoupons, findCoupon, checkCoupon, couponDiscount };
})();

// ---- services/cart.js
const m17 = (() => {
const { createStore } = m10;
const { RULES, SHIPPING_METHODS } = m9;
const { getProduct, maxQuantity, minQuantity, unitPrice } = m12;
const { checkCoupon, couponDiscount } = m16;
/** Sepet: satırlar, kupon, hediye seçenekleri ve toplam hesabı. localStorage'da saklanır. */

const EMPTY = { items: [], coupon: '', gift: { wrap: false, note: '' } };
const store = createStore('cart', EMPTY);

const subscribeCart = store.subscribe;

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

function cartLines() {
  return store.get().items.flatMap((item) => {
    const product = getProduct(item.slug);
    const variant = product?.variants.find((entry) => entry.key === item.variant);
    if (!product || !variant) return [];
    const { price, oldPrice } = unitPrice(product, item.options);
    const limit = Math.max(1, Math.min(maxQuantity(product, item.variant), variant.stock - usedByOthers(item)));
    return [{ ...item, product, variantInfo: variant, price, oldPrice, total: price * item.quantity, limit, minimum: minQuantity(product) }];
  });
}

const cartCount = () => cartLines().reduce((sum, line) => sum + line.quantity, 0);

/** @returns {{ ok: boolean, message?: string, id?: string }} */
function addToCart({ slug, variant, options = {}, quantity = 1, custom = null }) {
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

function setQuantity(id, quantity) {
  const line = cartLines().find((item) => item.id === id);
  if (!line) return;
  const next = Math.max(line.minimum, Math.min(quantity, line.limit));
  store.set((state) => ({ ...state, items: state.items.map((item) => (item.id === id ? { ...item, quantity: next } : item)) }));
}

/** Satırı siler; geri almak için silinen satırı ve sırasını döndürür. */
function removeLine(id) {
  const { items } = store.get();
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const removed = items[index];
  store.set((state) => ({ ...state, items: state.items.filter((item) => item.id !== id) }));
  return { item: removed, index };
}

function restoreLine({ item, index }) {
  store.set((state) => {
    const items = [...state.items];
    items.splice(Math.min(index, items.length), 0, item);
    return { ...state, items };
  });
}

const clearCart = () => store.reset();

function applyCoupon(code) {
  const result = checkCoupon(code, cartLines());
  if (result.ok) store.set((state) => ({ ...state, coupon: result.coupon.code }));
  return result;
}

const removeCoupon = () => store.set((state) => ({ ...state, coupon: '' }));
const giftOptions = () => store.get().gift || EMPTY.gift;
const setGift = (changes) => store.set((state) => ({ ...state, gift: { ...EMPTY.gift, ...state.gift, ...changes } }));

function shippingPrice(methodId, subtotal, coupon) {
  const method = SHIPPING_METHODS.find((entry) => entry.id === methodId) || SHIPPING_METHODS[0];
  if (method.freeOverLimit && (subtotal >= RULES.freeShippingLimit || coupon?.type === 'shipping')) return 0;
  return method.price;
}

/** Sepet, sipariş özeti ve onay ekranının ortak toplam hesabı */
function cartTotals({ shipping = 'standart', payment = '' } = {}) {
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
return { subscribeCart, cartLines, cartCount, addToCart, setQuantity, removeLine, restoreLine, clearCart, applyCoupon, removeCoupon, giftOptions, setGift, shippingPrice, cartTotals };
})();

// ---- data/demo-account.js
const m18 = (() => {
/**
 * “Demo hesapla gir” düğmesinin açtığı örnek üyelik.
 * Kişi, adres ve siparişler kurgusaldır.
 */
const DEMO_USER = {
  id: 'demo',
  firstName: 'Elif',
  lastName: 'Yılmaz',
  email: 'elif@ornek.com',
  phone: '0500 000 00 00',
  birthday: '1994-05-12',
  newsletter: true,
  sms: false,
  createdAt: '2026-03-08',
};

const DEMO_ADDRESSES = [
  { id: 'adr-ev', title: 'Ev', name: 'Elif Yılmaz', phone: '0500 000 00 00', city: 'İzmir', district: 'Karşıyaka', line: 'Örnek Mahallesi, Çınar Sokak No: 12, Daire 5', zip: '35600', isDefault: true },
  { id: 'adr-is', title: 'İş', name: 'Elif Yılmaz', phone: '0500 000 00 00', city: 'İzmir', district: 'Konak', line: 'Örnek Caddesi No: 48, Kat 3', zip: '35250', isDefault: false },
];

/** Siparişler: gün farkı bugüne göre hesaplanır, böylece demo her açıldığında güncel görünür. */
const DEMO_ORDERS = [
  {
    no: 'AK-261187', daysAgo: 1, status: 'hazirlaniyor', shipping: 'standart', payment: 'kart',
    items: [
      { slug: 'isme-ozel-zumrut-kupa', variant: 'zumrut', quantity: 1, custom: { text: 'Mert', font: 'allura' } },
      { slug: 'orman-amberi-mum', variant: 'orman-amberi', quantity: 2 },
    ],
  },
  {
    no: 'AK-260954', daysAgo: 6, status: 'kargoda', shipping: 'standart', payment: 'havale',
    items: [{ slug: 'prizma-low-poly-vazo', variant: 'zumrut', quantity: 1 }, { slug: 'damla-tealight-mumluk', variant: 'kum', quantity: 2 }],
  },
  {
    no: 'AK-258310', daysAgo: 41, status: 'teslim-edildi', shipping: 'standart', payment: 'kart',
    items: [{ slug: 'ogretmenler-gunu-kupasi', variant: 'canim-ogretmenim', quantity: 3, custom: { text: 'Ayşe Öğretmen, Matematik' } }],
  },
  {
    no: 'AK-251702', daysAgo: 128, status: 'teslim-edildi', shipping: 'hizli', payment: 'kapida',
    items: [{ slug: 'esnek-ahtapot', variant: 'yesil', quantity: 1 }, { slug: 'bestas-stres-carki', variant: 'siyah', quantity: 1 }],
  },
];
return { DEMO_USER, DEMO_ADDRESSES, DEMO_ORDERS };
})();

// ---- services/auth.js
const m19 = (() => {
const { createStore } = m10;
const { DEMO_ADDRESSES, DEMO_USER } = m18;
/**
 * Demo üyelik. Gerçek kimlik doğrulama DEĞİLDİR; hesaplar yalnızca bu tarayıcıda durur.
 * Şifre düz metin olarak saklanmaz, tuzlanmış özeti tutulur. İkinci aşamada sunucuya taşınacak.
 */

const users = createStore('users', []);
const session = createStore('session', null);

const subscribeSession = session.subscribe;

const newId = () => Math.random().toString(36).slice(2, 10);
const cleanEmail = (email) => String(email).trim().toLowerCase();

async function digest(password, salt) {
  if (!globalThis.crypto?.subtle) return '';
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 60000 }, key, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function currentUser() {
  const id = session.get();
  return id ? users.get().find((user) => user.id === id) || null : null;
}

async function register({ firstName, lastName, email, phone, password, newsletter }) {
  const address = cleanEmail(email);
  if (users.get().some((user) => user.email === address)) return { ok: false, field: 'email', message: 'Bu e-posta ile bir hesap var. Giriş yapmayı deneyin.' };
  const salt = newId();
  const user = { id: newId(), firstName: firstName.trim(), lastName: lastName.trim(), email: address, phone, birthday: '', newsletter: Boolean(newsletter), sms: false, createdAt: new Date().toISOString().slice(0, 10), salt, digest: await digest(password, salt), addresses: [] };
  users.set((list) => [...list, user]);
  session.set(user.id);
  return { ok: true, user };
}

async function login({ email, password }) {
  const user = users.get().find((entry) => entry.email === cleanEmail(email));
  if (!user || (user.digest && user.digest !== (await digest(password, user.salt)))) return { ok: false, message: 'E-posta ya da şifre hatalı. Kontrol edip yeniden deneyin.' };
  session.set(user.id);
  return { ok: true, user };
}

function loginDemo() {
  if (!users.get().some((user) => user.id === DEMO_USER.id)) users.set((list) => [...list, { ...DEMO_USER, addresses: structuredClone(DEMO_ADDRESSES) }]);
  session.set(DEMO_USER.id);
  return currentUser();
}

const logout = () => session.set(null);

const hasAccount = (email) => users.get().some((user) => user.email === cleanEmail(email));

/** Şifremi unuttum: gerçek sitede e-postadaki bağlantıdan sonra çalışır. */
async function resetPassword(email, password) {
  const salt = newId();
  const hash = await digest(password, salt);
  users.set((list) => list.map((user) => (user.email === cleanEmail(email) ? { ...user, salt, digest: hash } : user)));
}

function updateUser(changes) {
  const id = session.get();
  if (changes.email) {
    const address = cleanEmail(changes.email);
    if (users.get().some((user) => user.id !== id && user.email === address)) return { ok: false, field: 'email', message: 'Bu e-posta başka bir hesapta kullanılıyor.' };
    changes = { ...changes, email: address };
  }
  users.set((list) => list.map((user) => (user.id === id ? { ...user, ...changes } : user)));
  session.set(id);
  return { ok: true };
}

async function changePassword({ current, next }) {
  const user = currentUser();
  if (user.digest && user.digest !== (await digest(current, user.salt))) return { ok: false, field: 'current', message: 'Mevcut şifreniz hatalı.' };
  const salt = newId();
  return updateUser({ salt, digest: await digest(next, salt) });
}

function deleteAccount() {
  const id = session.get();
  users.set((list) => list.filter((user) => user.id !== id));
  session.set(null);
}

/* ------------------------------------------------------------------ adresler */

const listAddresses = () => currentUser()?.addresses || [];

function saveAddress(address) {
  const list = listAddresses();
  const id = address.id || `adr-${newId()}`;
  const makeDefault = address.isDefault || !list.length;
  const entry = { ...address, id, isDefault: makeDefault };
  const rest = list.filter((item) => item.id !== id).map((item) => (makeDefault ? { ...item, isDefault: false } : item));
  const next = list.some((item) => item.id === id) ? list.map((item) => (item.id === id ? entry : rest.find((other) => other.id === item.id))) : [...rest, entry];
  updateUser({ addresses: next });
  return entry;
}

function deleteAddress(id) {
  const next = listAddresses().filter((item) => item.id !== id);
  if (next.length && !next.some((item) => item.isDefault)) next[0] = { ...next[0], isDefault: true };
  updateUser({ addresses: next });
}
return { subscribeSession, currentUser, register, login, loginDemo, logout, hasAccount, resetPassword, updateUser, changePassword, deleteAccount, listAddresses, saveAddress, deleteAddress };
})();

// ---- components/icons.js
const m20 = (() => {
const { html, raw } = m14;
/** Simge seti: 24 birimlik ızgara, 1.5 çizgi kalınlığı. Marka simgeleri dolgu olarak çizilir. */

const STROKE = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  user: '<circle cx="12" cy="8" r="3.75"/><path d="M4.75 20c.4-3.9 3.3-6 7.25-6s6.85 2.1 7.25 6z"/>',
  heart: '<path d="M12 20.2C6.2 16 3.5 12.9 3.5 9.2A4.6 4.6 0 0 1 8.1 4.5c1.7 0 3.1.8 3.9 2.2.8-1.4 2.2-2.2 3.9-2.2a4.6 4.6 0 0 1 4.6 4.7c0 3.7-2.7 6.8-8.5 11z"/>',
  bag: '<path d="M4.6 8.5h14.8l1.1 12h-17z"/><path d="M8.5 11V7a3.5 3.5 0 0 1 7 0v4"/>',
  menu: '<path d="M3.5 7h17M3.5 12h17M3.5 17h11"/>',
  close: '<path d="m5.5 5.5 13 13m0-13-13 13"/>',
  'chevron-down': '<path d="m6 9.5 6 6 6-6"/>',
  'chevron-right': '<path d="m9.5 6 6 6-6 6"/>',
  'chevron-left': '<path d="m14.5 6-6 6 6 6"/>',
  'arrow-right': '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  'arrow-left': '<path d="M20 12H4m6-6-6 6 6 6"/>',
  'arrow-up': '<path d="M12 20V4M6 10l6-6 6 6"/>',
  truck: '<path d="M8.6 17.5h6.1M3.4 17.5H2.5V6h12.2v11.5M14.7 9.5h3.6l3.2 3.7v4.3h-1"/><circle cx="6" cy="17.5" r="2.3"/><circle cx="18" cy="17.5" r="2.3"/>',
  gift: '<path d="M4.5 11.5h15v9h-15zM3.5 7.5h17v4h-17zM12 7.5v13"/><path d="M12 7.5C10.5 4 8.8 2.9 7.4 3.4c-1.9.7-1.6 4.1 4.6 4.1zM12 7.5c1.500-3.5 3.200-4.600 4.600-4.100 1.900.7 1.600 4.100-4.600 4.100z"/>',
  design: '<path d="m4 20 1.100-4.300L16.500 4.300a1.600 1.600 0 0 1 2.300 0l.9.9a1.600 1.600 0 0 1 0 2.300L8.300 18.900z"/><path d="m14.300 6.500 3.200 3.200M10.500 6.200 7.400 3.100 3.500 7l3 3M13.900 17.500l3.200 3.200 3.900-3.900-3-3M6 9.500l1.500-1.500M16.500 20l1.500-1.500"/>',
  shield: '<path d="M12 2.800c2.500 1.700 5 2.400 8 2.500v6.200c0 4.800-3.100 7.900-8 9.900-4.900-2-8-5.100-8-9.900V5.300c3-.1 5.500-.8 8-2.500z"/><path d="m8.500 12 2.500 2.500 4.700-4.900"/>',
  lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="1.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3M12 14.500v2.200"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 6.500h16M9 6.500v-3h6v3M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6"/>',
  check: '<path d="m4.500 12.500 5 5 10-11"/>',
  info: '<circle cx="12" cy="12" r="8.750"/><path d="M12 11v5.500M12 7.500v.1"/>',
  alert: '<path d="M12 3.500 21.500 20h-19zM12 10v4.500M12 17.200v.1"/>',
  phone: '<path d="M7.900 3.500H4.700c-.7 0-1.200.6-1.200 1.300.6 8.300 7.400 15.100 15.700 15.700.7 0 1.300-.5 1.300-1.200v-3.200l-4.400-1.700-2 2.100a13.500 13.500 0 0 1-6.600-6.600l2.100-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="1.500"/><path d="m3.500 6 8.500 7 8.500-7"/>',
  pin: '<path d="M12 21.500c4.700-5 7-8.700 7-11.800a7 7 0 1 0-14 0c0 3.100 2.300 6.800 7 11.800z"/><circle cx="12" cy="9.700" r="2.500"/>',
  clock: '<circle cx="12" cy="12" r="8.750"/><path d="M12 7v5.200l3.500 2"/>',
  instagram: '<rect x="3.500" y="3.500" width="17" height="17" rx="4.800"/><circle cx="12" cy="12" r="4"/><path d="M17 7v.1"/>',
  share: '<circle cx="6" cy="12" r="2.500"/><circle cx="17.500" cy="5.500" r="2.500"/><circle cx="17.500" cy="18.500" r="2.500"/><path d="m8.200 10.800 7-4M8.200 13.200l7 4"/>',
  copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="1.500"/><path d="M15.500 8.500v-5h-12v12h5"/>',
  sliders: '<path d="M3.500 7h9M17.500 7h3M3.500 17h3M11.500 17h9"/><circle cx="15" cy="7" r="2.500"/><circle cx="9" cy="17" r="2.500"/>',
  grid: '<path d="M4 4h6.500v6.500H4zM13.500 4H20v6.500h-6.500zM4 13.500h6.500V20H4zM13.500 13.500H20V20h-6.500z"/>',
  list: '<path d="M4 4.500h5v5H4zM4 14.500h5v5H4zM12.500 6h8M12.500 8.500h5M12.500 16h8M12.500 18.500h5"/>',
  zoom: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500M11 8.200v5.600M8.200 11h5.600"/>',
  image: '<rect x="3.500" y="4.500" width="17" height="15" rx="1.500"/><circle cx="8.700" cy="9.500" r="1.600"/><path d="m4 17.500 5-4.500 3.500 3 3.500-3.500 4.500 4.500"/>',
  box: '<path d="m12 3 8.500 4.500v9L12 21l-8.500-4.500v-9zM3.700 7.600 12 12l8.300-4.400M12 12v9M7.800 5.300l8.400 4.500"/>',
  card: '<rect x="2.500" y="5" width="19" height="14" rx="2"/><path d="M2.500 9.500h19M6 15h4"/>',
  bank: '<path d="m3 9 9-5.500L21 9zM5 9v8M9.700 9v8M14.300 9v8M19 9v8M3 20.500h18M4 17h16"/>',
  cash: '<rect x="2.500" y="6" width="19" height="12" rx="1.500"/><circle cx="12" cy="12" r="2.800"/><path d="M6 9.500v.1M18 14.500v.1"/>',
  edit: '<path d="m4 20 1-4L16 5l3 3L8 19zM13.500 7.500l3 3"/>',
  logout: '<path d="M14 4H5v16h9M10 12h11m-4-4 4 4-4 4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.800v2.700M12 18.500v2.700M2.800 12h2.700M18.500 12h2.700M5.500 5.500l1.900 1.900M16.600 16.600l1.900 1.900M18.500 5.500l-1.900 1.900M7.400 16.600l-1.900 1.900"/>',
  tag: '<path d="M3.500 11.800V4h7.800l9.200 9.200-7.800 7.800z"/><path d="M8 8.500v.1"/>',
  bell: '<path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/>',
  eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>',
  'eye-off': '<path d="M4 4l16 16M9.500 6C10.300 5.700 11.100 5.500 12 5.500c6 0 9.500 6.500 9.500 6.500a17 17 0 0 1-3.200 3.900M6.200 7.700A16.500 16.500 0 0 0 2.500 12s3.500 6.500 9.500 6.500c1.600 0 3-.4 4.200-1"/>',
  refresh: '<path d="M4 12a8 8 0 0 1 14-5.300L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.300L4 15M4 20v-5h5"/>',
  book: '<path d="M4 5c3-1.200 5.700-1 8 .8 2.300-1.800 5-2 8-.8v14c-3-1.200-5.700-1-8 .8-2.300-1.800-5-2-8-.8zM12 5.800v14"/>',
  home: '<path d="M4 11.500 12 4l8 7.500V20h-5.500v-5.500h-5V20H4z"/>',
  external: '<path d="M13.500 4H20v6.500M20 4l-9.500 9.500M10 5H4.500v14.500H19V14"/>',
};

const FILL = {
  'heart-filled': '<path d="M12 20.800C5.900 16.400 3 13.200 3 9.200A5.100 5.100 0 0 1 8.100 4c1.600 0 3 .7 3.900 1.900C12.900 4.700 14.300 4 15.900 4A5.100 5.100 0 0 1 21 9.200c0 4-2.900 7.200-9 11.600z"/>',
  star: '<path d="m12 2.600 2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.500l-5.900 3.100 1.200-6.500L2.500 9.500l6.600-.9z"/>',
  whatsapp: '<path d="M17.472 14.382c-.297-.149-1.758-.867-2.030-.967-.273-.099-.471-.148-.670.150-.197.297-.767.966-.940 1.164-.173.199-.347.223-.644.075-.297-.150-1.255-.463-2.390-1.475-.883-.788-1.480-1.761-1.653-2.059-.173-.297-.018-.458.130-.606.134-.133.298-.347.446-.520.149-.174.198-.298.298-.497.099-.198.050-.371-.025-.520-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.500-.669-.510-.173-.008-.371-.010-.570-.010-.198 0-.520.074-.792.372-.272.297-1.040 1.016-1.040 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.200 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.360.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.570-.347m-5.421 7.403h-.004a9.870 9.870 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.860 9.860 0 0 1-1.510-5.260c.001-5.450 4.436-9.884 9.888-9.884 2.640 0 5.122 1.030 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.450-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.050 0C5.495 0 .160 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.890-5.335 11.893-11.893a11.821 11.821 0 0 0-3.480-8.413z"/>',
  facebook: '<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.990 4.388 10.954 10.125 11.854v-8.385H7.078v-3.470h3.047V9.430c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.830c-1.491 0-1.956.925-1.956 1.874v2.250h3.328l-.532 3.470h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>',
  x: '<path d="M18.901 1.153h3.680l-8.040 9.190L24 22.846h-7.406l-5.800-7.584-6.638 7.584H.474l8.600-9.830L0 1.154h7.594l5.243 6.932zM17.610 20.644h2.039L6.486 3.240H4.298z"/>',
  pinterest: '<path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.720-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.600 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.410 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.120.112.225.085.345-.090.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.690-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.920-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.550.535 6.607 0 11.985-5.365 11.985-11.987C23.970 5.390 18.592.026 11.985.026z"/>',
};

function icon(name, className = '') {
  const filled = FILL[name];
  return html`<svg class="icon ${filled ? 'icon--fill' : ''} ${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${raw(filled || STROKE[name] || '')}</svg>`;
}

const VISA = 'M9.112 8.262L5.970 15.758H3.920L2.374 9.775c-.094-.368-.175-.503-.461-.658C1.447 8.864.677 8.627 0 8.479l.046-.217h3.300a.904.904 0 0 1 .894.764l.817 4.338 2.018-5.102zm8.033 5.049c.008-1.979-2.736-2.088-2.717-2.972.006-.269.262-.555.822-.628a3.660 3.660 0 0 1 1.913.336l.340-1.590a5.207 5.207 0 0 0-1.814-.333c-1.917 0-3.266 1.020-3.278 2.479-.012 1.079.963 1.680 1.698 2.040.756.367 1.010.603 1.006.931-.005.504-.602.725-1.160.734-.975.015-1.540-.263-1.992-.473l-.351 1.642c.453.208 1.289.390 2.156.398 2.037 0 3.370-1.006 3.377-2.564m5.061 2.447H24l-1.565-7.496h-1.656a.883.883 0 0 0-.826.550l-2.909 6.946h2.036l.405-1.120h2.488zm-2.163-2.656l1.020-2.815.588 2.815zm-8.160-4.840l-1.603 7.496H8.340l1.605-7.496z';

const LOGOS = {
  visa: ['Visa', `<svg viewBox="0 7 24 10" height="15"><path fill="#1a1f71" d="${VISA}"/></svg>`],
  mastercard: ['Mastercard', '<svg viewBox="0 0 38 24" height="24"><circle cx="13" cy="12" r="10" fill="#eb001b"/><circle cx="25" cy="12" r="10" fill="#f79e1b"/><path fill="#ff5f00" d="M19 4a10 10 0 0 1 0 16 10 10 0 0 1 0-16z"/></svg>'],
  troy: ['Troy', '<svg viewBox="0 0 46 22" height="21"><text x="0" y="16" font-family="Figtree, Segoe UI, sans-serif" font-weight="800" font-size="20" letter-spacing="-.6" fill="#2b3a4a">tr<tspan fill="#00a7b5">o</tspan>y</text></svg>'],
  amex: ['American Express', '<svg viewBox="0 0 44 24" height="22"><rect width="44" height="24" rx="2.500" fill="#1f72cd"/><text x="22" y="16.200" text-anchor="middle" font-family="Figtree, Segoe UI, sans-serif" font-weight="800" font-size="11.500" letter-spacing=".3" fill="#fff">AMEX</text></svg>'],
};

const cardLogo = (id) => (LOGOS[id] ? html`<span class="card-logo" role="img" aria-label="${LOGOS[id][0]}">${raw(LOGOS[id][1])}</span>` : '');
const cardLogos = (ids = ['visa', 'mastercard', 'troy', 'amex']) => html`<span class="card-logos">${ids.map(cardLogo)}</span>`;
return { icon, cardLogo, cardLogos };
})();

// ---- components/brand.js
const m21 = (() => {
const { html, raw } = m14;
/** Marka amblemi: anka kuşu. Logo, alt bölüm ve site simgesi aynı çizimi kullanır. */

const PHOENIX_PATH = 'M118.6 140.2C118.1 140.0 117.8 140.0 117.4 139.5C116.3 138.4 115.5 136.9 114.4 135.7C110.5 131.1 106.2 126.7 101.7 122.7C94.7 116.8 87.4 111.9 80.4 106.2C64.1 92.9 51.9 76.2 50.1 54.7C49.2 45.0 50.7 34.9 55.1 26.1C57.5 21.4 64.3 10.2 68.9 8.2C68.4 12.6 66.2 16.9 64.9 21.2C59.7 39.4 63.1 58.3 72.0 74.8C74.7 79.8 77.8 84.8 81.4 89.3C88.0 97.4 121.6 131.2 118.6 140.2ZM225.3 140.4C221.4 131.7 260.8 94.0 266.7 84.7C268.8 81.5 270.9 78.2 272.8 74.9C273.7 73.3 274.3 71.6 275.0 69.9C282.1 53.9 284.5 38.1 279.6 20.9C278.6 17.6 275.9 12.3 276.0 9.1C281.9 12.3 288.2 23.7 290.7 29.8C295.0 39.9 295.7 51.1 293.4 61.9C292.5 65.8 291.6 69.7 290.2 73.5C285.5 86.6 273.6 98.9 263.0 107.4C256.9 112.3 250.3 116.5 244.3 121.4C240.6 124.6 237.0 128.1 233.4 131.5C230.6 134.2 228.6 138.3 225.3 140.4ZM143.2 167.3C140.3 167.3 137.3 165.6 134.7 164.4C120.8 157.6 112.8 144.5 100.3 136.0C92.7 130.8 84.5 126.6 76.2 122.7C72.0 120.7 67.7 118.8 63.8 116.4C39.7 102.1 13.1 79.3 23.8 47.9C25.0 44.4 29.8 33.7 32.7 31.8C34.2 30.9 31.7 32.5 33.2 31.9C33.8 34.6 33.1 37.5 33.0 40.3C32.6 47.4 33.5 54.4 35.8 61.2C37.5 66.2 40.3 71.3 43.1 75.8C56.3 96.3 68.8 104.0 87.9 117.9C90.4 119.7 92.5 121.8 95.0 123.6C98.2 126.0 101.4 128.5 104.4 131.1C113.7 139.4 122.4 148.3 131.7 156.5C133.5 158.1 142.5 165.4 143.2 166.7C144.0 168.2 142.7 165.9 143.2 167.3ZM200.7 167.3C201.3 166.0 199.8 168.1 200.7 166.7C201.7 165.2 210.7 158.0 212.8 156.2C217.8 151.8 222.4 146.9 227.3 142.4C232.2 138.0 237.2 133.5 242.2 129.2C244.3 127.5 246.6 126.0 248.8 124.3C272.4 105.9 291.2 96.9 305.7 68.7C310.2 60.0 312.4 50.1 311.6 40.3C311.4 38.6 310.6 34.5 310.9 33.1C311.0 32.6 311.2 32.6 311.3 32.4C316.4 36.3 321.4 49.5 322.4 55.8C325.2 72.9 317.4 87.4 305.1 98.8C297.0 106.3 290.1 111.6 280.4 117.1C268.7 123.7 255.9 128.2 244.8 135.7C242.1 137.5 239.5 139.5 237.0 141.5C234.7 143.3 232.6 145.4 230.6 147.6C224.9 153.7 218.6 159.2 211.3 163.4C209.3 164.5 207.5 165.5 205.3 166.2C203.7 166.7 202.3 167.3 200.7 167.3ZM11.0 88.1C11.5 88.2 11.7 88.2 12.2 88.4C14.0 89.7 15.9 92.6 17.5 94.2C19.5 96.2 21.6 98.1 23.8 99.9C28.2 103.6 33.1 106.7 37.8 109.9C44.6 114.5 56.3 120.3 63.9 124.0C72.1 127.9 106.3 141.9 110.0 147.7C107.2 147.9 92.7 143.1 88.6 142.0C59.3 134.5 29.3 132.8 14.8 101.8C13.3 98.5 10.1 91.4 11.0 88.1ZM233.7 148.1C238.6 141.6 275.2 127.3 284.9 122.4C291.6 119.0 298.4 115.5 304.9 111.6C310.5 108.3 316.3 104.5 321.2 100.2C323.4 98.3 325.5 96.5 327.5 94.4C329.0 92.7 330.5 90.5 332.4 89.1C332.6 88.8 332.9 88.9 333.2 88.7C334.2 92.5 330.8 100.1 329.0 103.6C313.8 133.8 284.0 135.8 254.8 142.8C249.5 144.0 238.3 148.1 233.7 148.1ZM204.6 371.6C205.0 369.8 206.3 368.0 207.0 366.2C209.3 360.2 209.3 353.6 208.4 347.3C206.9 336.3 196.0 309.9 191.1 299.0C189.8 296.1 188.3 293.4 187.1 290.5C185.1 285.4 183.0 280.4 181.1 275.3C179.1 269.9 176.6 262.1 175.5 256.4C174.6 252.4 174.0 248.0 172.8 244.0C172.6 243.4 172.1 242.8 171.8 242.2C170.9 243.3 172.1 241.0 171.3 242.5C170.2 244.5 169.8 250.9 168.9 253.7C167.7 257.6 166.6 261.7 165.3 265.5C162.0 274.6 158.5 283.5 155.0 292.4C153.4 296.4 152.2 300.6 150.5 304.6C144.6 318.5 137.1 332.7 134.5 347.7C133.5 353.6 133.9 359.9 135.7 365.6C136.2 367.3 137.0 368.8 137.3 370.4C136.5 370.4 137.6 370.8 136.7 370.6C133.6 369.7 126.6 361.1 125.0 358.2C124.3 356.9 123.5 355.7 122.9 354.5C120.8 350.6 119.8 346.0 119.0 341.8C116.3 325.9 123.0 311.3 132.7 299.0C135.4 295.7 138.3 292.6 140.9 289.3C144.7 284.7 148.3 280.0 151.8 275.2C153.0 273.6 153.9 271.7 155.0 270.0C160.5 261.0 163.5 255.8 166.5 245.5C168.4 238.9 170.9 231.1 169.4 224.2C168.3 225.6 169.9 222.6 168.9 224.4C168.8 224.7 164.8 240.3 163.8 243.1C160.3 252.2 156.1 260.6 150.5 268.5C144.2 277.5 135.5 284.7 127.2 291.7C119.7 297.9 110.2 303.2 105.2 311.8C101.2 318.6 99.4 326.3 100.0 334.2C100.2 336.1 100.8 338.2 100.5 340.1C99.1 339.8 101.3 340.8 99.9 340.2C99.2 339.9 98.6 339.1 98.1 338.6C94.5 335.1 92.2 331.1 90.4 326.4C88.7 321.9 88.5 317.3 88.3 312.5C88.2 309.1 88.3 305.5 89.2 302.2C93.3 287.1 110.0 279.3 122.3 272.1C134.7 264.9 147.7 254.3 155.4 242.0C158.5 237.1 160.9 231.6 162.8 226.1C164.5 221.1 167.9 209.3 166.8 204.3C163.3 207.2 162.8 216.2 160.7 220.4C159.6 218.9 161.3 222.2 160.3 220.2C159.5 218.7 157.7 205.9 156.4 202.1C154.6 196.9 152.2 191.8 150.8 186.4C147.3 172.6 149.6 160.3 156.6 148.0C159.0 143.7 161.6 139.5 163.8 135.0C164.6 133.4 165.3 131.7 165.8 130.0C166.2 128.7 166.5 125.9 167.0 125.0C167.3 124.4 167.9 124.3 168.2 123.7C169.8 120.0 159.2 109.1 149.7 112.1C147.5 112.7 146.2 114.2 144.3 115.3C142.8 112.6 143.8 108.0 146.4 106.1C147.6 105.2 149.3 105.4 150.4 104.7C151.6 103.9 152.4 98.3 155.8 95.8C161.9 91.5 170.7 92.1 177.6 93.4C179.9 93.9 182.1 94.6 184.4 94.8C187.3 95.1 190.3 94.7 193.2 94.7C193.4 94.9 193.6 94.6 193.7 94.9C193.9 95.5 193.6 95.9 193.7 96.4C193.9 97.1 193.9 96.2 194.2 96.7C195.8 96.6 197.1 95.9 198.5 96.1C197.4 101.2 191.3 100.5 188.9 102.7C190.7 104.3 193.3 104.1 195.1 105.4C191.1 108.8 185.6 106.0 181.2 105.6C181.5 108.8 184.0 112.7 185.0 116.0C185.5 117.9 185.8 119.8 186.2 121.7C187.2 127.5 186.9 133.6 188.0 139.4C189.0 144.8 190.2 150.4 192.0 155.6C192.9 158.1 193.8 160.8 194.3 163.4C197.5 181.0 191.5 189.3 186.9 205.1C185.5 210.1 185.3 215.3 183.6 220.2C180.8 216.4 181.4 208.0 176.9 204.2C176.0 208.3 178.4 218.6 179.7 222.9C186.4 245.9 197.7 255.9 216.8 269.1C220.6 271.7 224.6 274.3 228.6 276.6C236.7 281.2 245.0 286.5 250.4 294.4C259.2 307.2 256.0 322.4 248.3 334.8C246.8 337.1 244.9 339.8 242.3 340.9C241.0 337.8 244.0 324.6 239.6 315.7C235.0 306.5 223.0 296.3 214.8 289.9C211.6 287.4 208.4 285.0 205.5 282.2C200.6 277.4 192.5 266.5 188.4 260.6C182.4 252.1 179.0 238.7 176.7 228.7C176.2 226.7 176.0 224.6 175.1 222.9C173.6 226.3 174.7 233.7 175.1 237.5C177.1 253.5 186.6 269.5 196.6 282.0C202.1 288.9 208.3 295.3 213.8 302.3C222.7 313.7 227.5 330.6 223.5 344.8C222.2 349.2 220.2 353.3 218.2 357.4C215.8 362.2 210.2 370.6 204.6 371.6ZM166.6 100.7C163.6 99.5 158.2 100.9 157.1 104.2C159.6 106.0 165.0 104.0 166.6 101.2C167.1 100.4 166.3 101.5 166.6 100.7ZM9.6 126.0C11.5 126.8 13.5 128.1 15.4 129.2C20.0 131.8 25.0 133.9 30.1 135.5C42.8 139.5 56.1 140.2 69.0 143.4C70.2 143.7 71.4 143.7 72.6 144.0C80.4 146.0 112.4 153.0 116.1 158.5C113.7 159.2 97.9 158.0 94.1 157.8C82.9 157.4 59.4 158.3 49.7 155.3C43.0 153.3 36.6 150.5 30.5 147.2C24.9 144.2 20.1 140.8 15.8 136.1C13.6 133.5 9.7 129.5 9.6 126.0ZM227.8 158.8C231.6 153.0 273.4 144.1 282.1 142.6C291.1 141.1 300.3 140.3 309.0 137.8C314.2 136.4 319.9 134.9 324.7 132.3C326.8 131.2 328.9 130.0 331.0 128.8C332.4 128.0 333.0 127.3 334.4 127.3C333.8 131.5 328.7 136.8 325.6 139.7C319.9 144.9 313.4 148.4 306.4 151.6C302.5 153.4 298.2 155.3 294.0 156.3C281.7 159.4 264.3 158.2 251.4 158.4C246.7 158.5 231.0 159.5 227.8 158.8ZM28.0 159.8C31.3 159.3 35.3 161.1 38.7 161.5C42.7 162.1 46.7 162.4 50.8 162.6C67.2 163.4 83.7 163.5 100.2 163.8C106.3 163.9 112.3 163.9 118.4 164.4C121.6 164.7 127.5 165.4 129.9 167.5C128.7 168.5 131.1 167.0 129.6 168.0C127.2 169.5 116.3 171.0 112.8 171.7C96.8 175.1 68.4 179.0 52.6 176.2C44.5 174.7 36.6 170.0 31.1 163.9C30.0 162.6 28.7 161.4 28.0 159.8ZM214.0 167.9C216.0 165.8 220.1 165.5 223.0 165.1C232.9 163.8 243.0 164.3 253.0 164.2C267.3 164.1 281.7 164.1 296.0 163.4C299.1 163.2 302.3 163.0 305.3 162.5C307.4 162.1 313.9 160.3 315.4 160.4C316.8 160.4 314.7 160.4 315.9 160.7C315.3 162.2 314.3 163.0 313.1 164.1C306.5 171.1 298.0 176.4 288.3 177.5C285.5 177.9 282.4 177.7 279.5 177.7C261.0 177.7 242.4 175.0 224.4 170.8C221.2 170.1 216.6 169.7 214.0 167.9ZM44.0 182.7C45.0 182.2 43.3 182.6 44.4 182.3C47.5 181.4 55.2 183.5 58.9 183.6C61.9 183.7 65.0 183.4 68.0 183.0C73.5 182.4 79.0 181.4 84.5 180.5C87.0 180.1 89.7 179.9 92.3 179.4C98.8 178.2 132.1 171.8 136.2 173.1C134.8 175.5 131.2 176.9 128.7 178.3C116.7 185.0 86.2 194.9 72.7 195.3C63.9 195.6 56.1 192.9 48.9 187.8C47.0 186.5 44.8 184.9 44.0 182.7ZM207.3 173.3C213.9 172.0 245.2 178.9 254.2 180.4C262.0 181.6 269.7 182.8 277.5 183.9C280.3 184.3 283.2 184.5 286.0 184.3C289.6 184.1 296.6 181.9 299.6 183.5C299.0 185.1 297.9 185.9 296.6 187.1C289.5 193.4 280.0 196.4 270.6 196.0C256.9 195.4 227.1 185.4 214.9 178.5C212.3 177.1 208.9 175.8 207.3 173.3ZM62.2 204.2C62.4 204.0 62.4 203.8 62.8 203.6C65.0 202.4 82.0 201.3 86.2 200.5C95.0 198.9 118.9 188.2 127.8 183.9C131.5 182.1 135.2 179.7 139.2 178.4C139.8 178.2 140.1 178.3 140.6 178.3C134.7 188.0 112.4 201.7 102.0 207.0C98.9 208.5 95.4 209.7 92.0 210.6C85.4 212.3 78.2 211.8 71.7 209.7C68.6 208.7 64.2 207.0 62.2 204.2ZM203.0 178.6C206.4 179.0 224.2 188.2 228.8 190.3C234.7 193.1 248.3 198.7 254.4 200.5C261.0 202.3 276.7 202.3 281.2 204.7C280.1 207.2 276.3 208.5 273.9 209.7C267.1 212.8 259.1 212.8 251.9 211.2C239.1 208.2 219.3 194.9 209.7 185.8C207.3 183.6 204.5 181.5 203.0 178.6ZM80.6 219.5C82.6 218.5 89.1 218.7 92.1 218.0C96.1 217.0 99.9 215.7 103.6 214.0C107.2 212.2 110.9 209.7 114.0 207.3C118.4 203.9 139.3 186.1 142.8 185.6C143.2 185.5 143.3 185.7 143.6 185.7C143.2 187.9 141.5 189.9 140.2 191.7C133.4 201.7 118.1 218.8 106.9 223.2C100.8 225.6 93.8 226.0 87.6 223.9C85.0 223.1 82.2 221.8 80.6 219.5ZM199.7 185.9C200.2 185.9 200.4 185.8 200.9 185.9C205.4 187.0 228.1 207.4 234.9 211.5C241.4 215.4 248.5 218.7 256.1 219.3C258.3 219.4 260.9 219.2 262.9 220.0C261.6 222.5 257.9 223.9 255.2 224.7C248.9 226.6 241.6 226.0 235.6 223.3C226.2 219.0 213.0 205.4 206.7 197.1C204.8 194.5 203.2 191.9 201.5 189.3C200.8 188.1 200.0 187.2 199.7 185.9ZM197.5 194.0C200.3 195.9 205.6 203.9 208.3 207.0C212.2 211.5 216.4 216.0 220.9 220.1C223.7 222.6 226.7 225.2 229.8 227.4C231.5 228.5 237.3 232.2 238.4 233.1C238.7 233.5 238.8 233.7 239.0 234.1C237.1 235.7 233.4 235.5 230.9 235.2C226.7 234.7 222.7 234.1 219.1 231.9C215.9 229.9 213.5 227.4 210.9 224.7C204.2 217.7 200.3 209.1 197.9 199.8C197.4 197.8 196.7 195.7 197.5 194.0ZM104.3 233.5C106.7 230.7 111.3 228.7 114.3 226.3C118.6 223.1 122.9 219.5 126.7 215.7C130.3 212.1 134.0 208.2 137.2 204.3C139.6 201.3 141.7 198.1 144.3 195.3C144.9 194.6 145.3 194.5 145.9 194.2C146.4 196.1 145.8 198.1 145.4 200.1C143.0 211.7 133.5 226.9 122.7 232.4C119.2 234.2 115.1 234.9 111.2 234.9C109.0 234.9 106.0 234.8 104.3 233.5ZM130.7 237.1C131.8 234.6 139.0 226.6 141.4 222.6C143.3 219.4 145.1 216.0 146.7 212.7C148.3 209.6 149.1 205.5 151.3 202.9C152.3 204.5 152.1 206.4 152.2 208.4C152.3 212.2 151.9 215.8 150.6 219.4C149.7 221.8 148.3 224.3 146.8 226.3C143.6 230.3 136.0 237.6 130.7 237.1ZM191.8 203.1C193.5 204.5 190.6 201.3 192.3 203.2C193.6 204.8 197.2 214.3 198.7 217.0C200.2 219.8 201.9 222.6 203.5 225.4C205.5 228.7 211.5 234.6 212.4 237.5C206.6 237.7 197.6 228.6 194.7 223.9C191.7 219.0 189.7 208.5 191.8 203.1ZM171.5 392.8C170.3 391.3 169.9 389.3 169.0 387.4C167.3 383.9 165.1 380.5 163.1 377.2C160.4 372.6 157.5 368.0 155.6 363.0C149.2 347.1 150.1 327.9 155.9 312.0C158.9 303.6 162.5 295.4 164.8 286.8C165.8 283.0 170.6 262.4 171.5 260.7C171.7 260.4 171.9 260.4 172.1 260.1C172.3 260.4 172.5 260.4 172.7 260.7C173.5 262.1 179.0 284.8 179.9 288.3C180.9 292.3 182.1 296.3 183.5 300.2C185.0 304.4 187.0 308.5 188.3 312.9C192.4 326.8 194.0 341.1 190.5 355.3C190.2 356.7 190.0 358.1 189.5 359.5C187.3 365.9 183.8 371.6 180.3 377.4C178.9 379.8 177.4 382.1 176.1 384.5C174.7 387.0 173.5 391.1 171.5 392.8ZM171.2 280.9C169.6 284.2 168.2 294.6 167.7 298.7C164.8 318.4 160.5 342.2 165.6 361.9C166.0 363.6 166.7 365.3 167.3 367.0C168.0 369.6 169.7 376.0 170.8 377.9C172.7 376.0 173.2 372.6 174.1 370.0C179.8 354.0 179.9 337.4 178.0 320.7C177.0 312.0 176.0 303.4 174.5 294.9C173.7 290.5 173.7 284.5 171.2 280.9Z';
const PHOENIX_VIEWBOX = '0 0 345.455 400';

const phoenix = (className = '') => html`<svg class="phoenix ${className}" viewBox="${PHOENIX_VIEWBOX}" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${raw(PHOENIX_PATH)}"/></svg>`;

/** Yatay logo: amblem + iki satır yazı */
const logo = ({ href = '#/', className = '' } = {}) => html`
  <a class="logo ${className}" href="${href}" aria-label="Anka Kuşu Gift Shop, ana sayfa">
    ${phoenix('logo__bird')}
    <span class="logo__text" aria-hidden="true">
      <span class="logo__name">ANKA KUŞU</span>
      <span class="logo__sub"><i></i>GIFT SHOP<i></i></span>
    </span>
  </a>`;
return { PHOENIX_PATH, PHOENIX_VIEWBOX, phoenix, logo };
})();

// ---- components/overlay.js
const m22 = (() => {
const { html } = m14;
const { $, lockScroll, mount, trapFocus } = m0;
const { icon } = m20;
/** Çekmece ve pencere altyapısı: odak yönetimi, Esc ile kapatma, arka plan kilidi. */

let active = null;

/**
 * @param {object} options
 * @param {'right'|'left'|'center'|'top'|'full'} options.side
 * @returns {{ body: HTMLElement, close: () => void, element: HTMLElement }}
 */
function openOverlay({ title, content, side = 'right', className = '', footer = '', hideTitle = false, onClose, initialFocus }) {
  active?.close({ immediate: true });
  const root = document.createElement('div');
  root.className = `overlay overlay--${side} ${className}`;
  mount(root, html`
    <div class="overlay__scrim" data-close></div>
    <section class="overlay__panel" role="dialog" aria-modal="true" aria-label="${title}">
      <header class="overlay__head ${hideTitle ? 'overlay__head--bare' : ''}">
        ${hideTitle ? '' : html`<h2 class="overlay__title">${title}</h2>`}
        <button type="button" class="icon-btn" data-close aria-label="Kapat">${icon('close')}</button>
      </header>
      <div class="overlay__body">${content}</div>
      ${footer ? html`<footer class="overlay__foot">${footer}</footer>` : ''}
    </section>`);
  document.body.append(root);
  const release = lockScroll();
  const restore = trapFocus($('.overlay__panel', root));
  let closed = false;

  function close({ immediate = false } = {}) {
    if (closed) return;
    closed = true;
    active = null;
    document.removeEventListener('keydown', onKey);
    root.classList.remove('is-open');
    release();
    restore();
    onClose?.();
    if (immediate) root.remove();
    else setTimeout(() => root.remove(), 320);
  }
  function onKey(event) { if (event.key === 'Escape') { event.stopPropagation(); close(); } }

  root.addEventListener('click', (event) => { if (event.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  root.getBoundingClientRect();
  root.classList.add('is-open');
  const target = initialFocus ? $(initialFocus, root) : $('.overlay__head .icon-btn', root);
  target?.focus({ preventScroll: true });
  active = { close, element: root, body: $('.overlay__body', root) };
  return active;
}

const closeOverlay = () => active?.close();
return { openOverlay, closeOverlay };
})();

// ---- components/search.js
const m23 = (() => {
const { html, raw, escapeHtml } = m14;
const { $, debounce, mount } = m0;
const { createStore } = m10;
const { formatPrice, normalize } = m11;
const { POPULAR_SEARCHES, bestSellers, imagePath, suggest } = m12;
const { link, navigate } = m1;
const { closeOverlay, openOverlay } = m22;
const { icon } = m20;
/** Arama paneli: yazdıkça ürün ve kategori önerir, son aramaları hatırlar. */

const history = createStore('searches', []);

function rememberSearch(term) {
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

function openSearch(initial = '') {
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
return { rememberSearch, openSearch };
})();

// ---- components/ui.js
const m24 = (() => {
const { attrs, html } = m14;
const { formatPrice, formatRating } = m11;
const { link } = m1;
const { icon } = m20;
/** Küçük, tekrar kullanılan arayüz parçaları. */

function stars(value, { size = '' } = {}) {
  return html`<span class="stars ${size && `stars--${size}`}" style="--value:${(value / 5) * 100}%" aria-hidden="true"></span>`;
}

function rating(product, { href } = {}) {
  if (!product.reviewCount) return '';
  const text = html`${stars(product.rating)}<span class="rating__value">${formatRating(product.rating)}</span><span class="rating__count">(${product.reviewCount})</span>`;
  const label = `${formatRating(product.rating)} puan, ${product.reviewCount} yorum`;
  return href ? html`<a class="rating" href="${href}" aria-label="${label}">${text}</a>` : html`<span class="rating" role="img" aria-label="${label}">${text}</span>`;
}

function price({ price: value, oldPrice, discount }, { size = '', showRate = false } = {}) {
  return html`<span class="price ${size && `price--${size}`}">
    ${oldPrice ? html`<span class="visually-hidden">Eski fiyat</span><s class="price__old">${formatPrice(oldPrice)}</s><span class="visually-hidden">Yeni fiyat</span>` : ''}
    <span class="price__now ${oldPrice ? 'price__now--sale' : ''}">${formatPrice(value)}</span>
    ${showRate && discount ? html`<span class="price__rate">%${discount} indirim</span>` : ''}
  </span>`;
}

function quantity({ value, min = 1, max = 10, name = 'adet', label = 'Adet' }) {
  return html`<div class="quantity" data-quantity data-min="${min}" data-max="${max}">
    <button type="button" class="quantity__btn" data-step="-1" aria-label="${label} azalt" ${attrs({ disabled: value <= min })}>${icon('minus', 'icon--sm')}</button>
    <input class="quantity__input" type="text" inputmode="numeric" name="${name}" value="${value}" aria-label="${label}" autocomplete="off">
    <button type="button" class="quantity__btn" data-step="1" aria-label="${label} artır" ${attrs({ disabled: value >= max })}>${icon('plus', 'icon--sm')}</button>
  </div>`;
}

/** Adet kutusunu çalıştırır; geçerli her değişiklikte onChange(değer, kutu) çağrılır. */
function bindQuantity(root, onChange, { signal } = {}) {
  const apply = (box, next, notify = true) => {
    const min = Number(box.dataset.min);
    const max = Number(box.dataset.max);
    const value = Math.max(min, Math.min(Number.isFinite(next) ? Math.round(next) : min, max));
    const input = box.querySelector('input');
    const changed = Number(input.dataset.last ?? input.defaultValue) !== value;
    input.value = value;
    input.dataset.last = value;
    box.querySelector('[data-step="-1"]').disabled = value <= min;
    box.querySelector('[data-step="1"]').disabled = value >= max;
    if (changed && notify) onChange(value, box);
  };
  root.addEventListener('click', (event) => {
    const button = event.target.closest('[data-quantity] [data-step]');
    if (!button) return;
    const box = button.closest('[data-quantity]');
    apply(box, Number(box.querySelector('input').value) + Number(button.dataset.step));
  }, { signal });
  root.addEventListener('change', (event) => {
    const box = event.target.closest('[data-quantity]');
    if (box) apply(box, parseInt(event.target.value, 10));
  }, { signal });
  return apply;
}

function breadcrumbs(items) {
  return html`<nav class="crumbs" aria-label="Sayfa yolu"><ol>
    <li><a href="#/">Ana sayfa</a></li>
    ${items.map((item, index) => html`<li>${icon('chevron-right', 'crumbs__sep')}${item.path && index < items.length - 1 ? html`<a href="${link(item.path)}">${item.label}</a>` : html`<span ${attrs({ 'aria-current': index === items.length - 1 ? 'page' : null })}>${item.label}</span>`}</li>`)}
  </ol></nav>`;
}

function accordion(items, { open = 0, name = '' } = {}) {
  return html`<div class="accordion">${items.filter(Boolean).map((item, index) => html`
    <details class="accordion__item" ${attrs({ open: index === open, name: name || null, id: item.id || null })}>
      <summary><span>${item.title}</span>${icon('plus', 'accordion__icon')}</summary>
      <div class="accordion__body">${item.body}</div>
    </details>`)}</div>`;
}

function emptyState({ iconName, title, text, action }) {
  return html`<div class="empty">
    ${icon(iconName, 'empty__icon')}
    <h2 class="empty__title">${title}</h2>
    <p class="empty__text">${text}</p>
    ${action ? html`<a class="btn" href="${link(action.path)}">${action.label}</a>` : ''}
  </div>`;
}

function notice(text, { type = 'info', iconName } = {}) {
  return html`<div class="notice notice--${type}">${icon(iconName || (type === 'error' ? 'alert' : type === 'success' ? 'check' : 'info'))}<div>${text}</div></div>`;
}

function swatch(variant) {
  const [first, second] = variant.swatch;
  const background = second ? `linear-gradient(135deg, ${first} 50%, ${second} 50%)` : first;
  return html`<span class="swatch" style="background:${background || 'transparent'}"></span>`;
}

/** Duyarlı ürün görseli: küçük (560 px) ve büyük (1120 px) sürüm */
function picture(path, { alt = '', sizes = '(max-width: 700px) 50vw, 340px', eager = false, className = '', width = 1120, height = 1400, style = '' } = {}) {
  return html`<img class="${className}" src="assets/img/${path}-s.webp" srcset="assets/img/${path}-s.webp ${Math.round(width / 2)}w, assets/img/${path}.webp ${width}w" sizes="${sizes}" width="${width}" height="${height}" alt="${alt}" ${attrs({ loading: eager ? 'eager' : 'lazy', fetchpriority: eager ? 'high' : null, style: style || null })} decoding="async">`;
}
return { stars, rating, price, quantity, bindQuantity, breadcrumbs, accordion, emptyState, notice, swatch, picture };
})();

// ---- services/share.js
const m25 = (() => {
const { STORE } = m9;
const { formatPrice } = m11;
/** WhatsApp siparişi ve paylaşım bağlantıları. */

/** Numara tanımlı değilse WhatsApp kişi seçme ekranıyla açılır. */
function whatsappLink(text) {
  return `https://wa.me/${STORE.whatsapp}?text=${encodeURIComponent(text)}`;
}

function describeCustom(custom) {
  if (!custom) return [];
  const rows = [];
  if (custom.text) rows.push(['Yazı', custom.text]);
  if (custom.lines) rows.push(['Yazı', custom.lines.filter(Boolean).join(' / ')]);
  if (custom.fontName) rows.push(['Yazı tipi', custom.fontName]);
  if (custom.photoName) rows.push(['Fotoğraf', custom.photoName]);
  return rows;
}

function productMessage({ product, variant, options = {}, custom, quantity, price }) {
  const rows = [
    'Merhaba, bu ürünü sipariş vermek istiyorum:',
    `${product.name} (${product.code})`,
    variant?.label && variant.key !== 'standart' ? `Seçim: ${variant.label}` : '',
    ...Object.entries(options).map(([name, value]) => `${name}: ${value}`),
    ...describeCustom(custom).map(([name, value]) => `${name}: ${value}`),
    `Adet: ${quantity}`,
    `Toplam: ${formatPrice(price * quantity)}`,
  ];
  return rows.filter(Boolean).join('\n');
}

function shareLinks(product) {
  const url = location.href;
  const image = new URL(`assets/img/urun/${product.slug}/${product.variants[0].key}.webp`, location.href.split('#')[0]).href;
  const q = encodeURIComponent;
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${q(url)}`,
    x: `https://twitter.com/intent/tweet?url=${q(url)}&text=${q(product.name)}`,
    pinterest: `https://pinterest.com/pin/create/button/?url=${q(url)}&media=${q(image)}&description=${q(product.name)}`,
    whatsapp: `https://wa.me/?text=${q(`${product.name}\n${url}`)}`,
  };
}
return { whatsappLink, describeCustom, productMessage, shareLinks };
})();

// ---- data/plates.js
const m26 = (() => {
/**
 * Canlı önizleme ızgaraları: baskı alanının ürün fotoğrafındaki yeri.
 * Her kalıp üst, orta ve alt satırdan oluşur; noktalar görsel boyutuna oranlanmış [x, y] değerleridir.
 * `aspect` baskı alanının en/boy oranıdır.
 */
const PLATES = {
  'zumrut-kupa': {
    aspect: 1.0687,
    grid: [
      [[0.1415, 0.2908], [0.1522, 0.2923], [0.1651, 0.2937], [0.18, 0.2951], [0.1969, 0.2963], [0.2155, 0.2975], [0.2358, 0.2985], [0.2575, 0.2994], [0.2805, 0.3001], [0.3046, 0.3007], [0.3294, 0.3011], [0.3548, 0.3013], [0.3806, 0.3014], [0.4064, 0.3013], [0.4321, 0.3011], [0.4573, 0.3007], [0.4818, 0.3001], [0.5054, 0.2994], [0.5279, 0.2985], [0.549, 0.2975], [0.5685, 0.2963], [0.5864, 0.2951], [0.6025, 0.2937], [0.6166, 0.2923], [0.6286, 0.2908]],
      [[0.1415, 0.5141], [0.1522, 0.5169], [0.1651, 0.5194], [0.18, 0.5219], [0.1969, 0.5242], [0.2155, 0.5262], [0.2358, 0.5281], [0.2575, 0.5296], [0.2805, 0.531], [0.3046, 0.532], [0.3294, 0.5328], [0.3548, 0.5332], [0.3806, 0.5334], [0.4064, 0.5332], [0.4321, 0.5328], [0.4573, 0.532], [0.4818, 0.531], [0.5054, 0.5296], [0.5279, 0.5281], [0.549, 0.5262], [0.5685, 0.5242], [0.5864, 0.5219], [0.6025, 0.5194], [0.6166, 0.5169], [0.6286, 0.5141]],
      [[0.1415, 0.7375], [0.1522, 0.7414], [0.1651, 0.7452], [0.18, 0.7487], [0.1969, 0.752], [0.2155, 0.755], [0.2358, 0.7577], [0.2575, 0.76], [0.2805, 0.7619], [0.3046, 0.7634], [0.3294, 0.7645], [0.3548, 0.7651], [0.3806, 0.7654], [0.4064, 0.7651], [0.4321, 0.7645], [0.4573, 0.7634], [0.4818, 0.7619], [0.5054, 0.76], [0.5279, 0.7577], [0.549, 0.755], [0.5685, 0.752], [0.5864, 0.7487], [0.6025, 0.7452], [0.6166, 0.7414], [0.6286, 0.7375]],
    ],
  },
  'kupa': {
    aspect: 1.0687,
    grid: [
      [[0.1411, 0.2904], [0.1519, 0.2919], [0.1648, 0.2934], [0.1797, 0.2947], [0.1965, 0.296], [0.2152, 0.2971], [0.2355, 0.2981], [0.2572, 0.299], [0.2802, 0.2998], [0.3043, 0.3003], [0.3291, 0.3008], [0.3546, 0.301], [0.3803, 0.3011], [0.4062, 0.301], [0.4318, 0.3008], [0.457, 0.3003], [0.4816, 0.2998], [0.5052, 0.299], [0.5277, 0.2981], [0.5488, 0.2971], [0.5684, 0.296], [0.5863, 0.2947], [0.6023, 0.2934], [0.6164, 0.2919], [0.6284, 0.2904]],
      [[0.1411, 0.5139], [0.1519, 0.5166], [0.1648, 0.5192], [0.1797, 0.5217], [0.1965, 0.524], [0.2152, 0.526], [0.2355, 0.5279], [0.2572, 0.5294], [0.2802, 0.5308], [0.3043, 0.5318], [0.3291, 0.5326], [0.3546, 0.533], [0.3803, 0.5332], [0.4062, 0.533], [0.4318, 0.5326], [0.457, 0.5318], [0.4816, 0.5308], [0.5052, 0.5294], [0.5277, 0.5279], [0.5488, 0.526], [0.5684, 0.524], [0.5863, 0.5217], [0.6023, 0.5192], [0.6164, 0.5166], [0.6284, 0.5139]],
      [[0.1411, 0.7374], [0.1519, 0.7413], [0.1648, 0.7451], [0.1797, 0.7486], [0.1965, 0.7519], [0.2152, 0.7549], [0.2355, 0.7576], [0.2572, 0.7599], [0.2802, 0.7618], [0.3043, 0.7633], [0.3291, 0.7644], [0.3546, 0.7651], [0.3803, 0.7653], [0.4062, 0.7651], [0.4318, 0.7644], [0.457, 0.7633], [0.4816, 0.7618], [0.5052, 0.7599], [0.5277, 0.7576], [0.5488, 0.7549], [0.5684, 0.7519], [0.5863, 0.7486], [0.6023, 0.7451], [0.6164, 0.7413], [0.6284, 0.7374]],
    ],
  },
  'plaket': {
    aspect: 1.0000,
    grid: [
      [[0.1602, 0.2233], [0.1885, 0.2233], [0.2168, 0.2233], [0.2451, 0.2233], [0.2735, 0.2233], [0.3018, 0.2233], [0.3301, 0.2233], [0.3584, 0.2233], [0.3867, 0.2233], [0.415, 0.2233], [0.4434, 0.2233], [0.4717, 0.2233], [0.5, 0.2233], [0.5283, 0.2233], [0.5566, 0.2233], [0.585, 0.2233], [0.6133, 0.2233], [0.6416, 0.2233], [0.6699, 0.2233], [0.6982, 0.2233], [0.7266, 0.2233], [0.7549, 0.2233], [0.7832, 0.2233], [0.8115, 0.2233], [0.8398, 0.2233]],
      [[0.1602, 0.4951], [0.1885, 0.4951], [0.2168, 0.4951], [0.2451, 0.4951], [0.2735, 0.4951], [0.3018, 0.4951], [0.3301, 0.4951], [0.3584, 0.4951], [0.3867, 0.4951], [0.415, 0.4951], [0.4434, 0.4951], [0.4717, 0.4951], [0.5, 0.4951], [0.5283, 0.4951], [0.5566, 0.4951], [0.585, 0.4951], [0.6133, 0.4951], [0.6416, 0.4951], [0.6699, 0.4951], [0.6982, 0.4951], [0.7266, 0.4951], [0.7549, 0.4951], [0.7832, 0.4951], [0.8115, 0.4951], [0.8398, 0.4951]],
      [[0.1602, 0.767], [0.1885, 0.767], [0.2168, 0.767], [0.2451, 0.767], [0.2735, 0.767], [0.3018, 0.767], [0.3301, 0.767], [0.3584, 0.767], [0.3867, 0.767], [0.415, 0.767], [0.4434, 0.767], [0.4717, 0.767], [0.5, 0.767], [0.5283, 0.767], [0.5566, 0.767], [0.585, 0.767], [0.6133, 0.767], [0.6416, 0.767], [0.6699, 0.767], [0.6982, 0.767], [0.7266, 0.767], [0.7549, 0.767], [0.7832, 0.767], [0.8115, 0.767], [0.8398, 0.767]],
    ],
  },
  'anahtarlik': {
    aspect: 2.8818,
    grid: [
      [[0.4659, 0.4362], [0.4838, 0.4294], [0.5017, 0.4226], [0.5195, 0.4159], [0.5373, 0.4092], [0.555, 0.4025], [0.5727, 0.3958], [0.5904, 0.3891], [0.6081, 0.3824], [0.6257, 0.3757], [0.6432, 0.3691], [0.6608, 0.3625], [0.6783, 0.3559], [0.6957, 0.3493], [0.7131, 0.3427], [0.7305, 0.3361], [0.7479, 0.3296], [0.7652, 0.323], [0.7825, 0.3165], [0.7997, 0.31], [0.8169, 0.3034], [0.8341, 0.297], [0.8512, 0.2905], [0.8683, 0.284], [0.8854, 0.2776]],
      [[0.5054, 0.4897], [0.5234, 0.4828], [0.5414, 0.4759], [0.5594, 0.4691], [0.5773, 0.4622], [0.5951, 0.4554], [0.6129, 0.4486], [0.6307, 0.4418], [0.6485, 0.435], [0.6662, 0.4283], [0.6838, 0.4215], [0.7015, 0.4148], [0.7191, 0.408], [0.7366, 0.4013], [0.7542, 0.3946], [0.7716, 0.388], [0.7891, 0.3813], [0.8065, 0.3746], [0.8239, 0.368], [0.8412, 0.3614], [0.8585, 0.3548], [0.8758, 0.3482], [0.893, 0.3416], [0.9102, 0.335], [0.9274, 0.3285]],
      [[0.5457, 0.5441], [0.5638, 0.5371], [0.5819, 0.5301], [0.5999, 0.5231], [0.6179, 0.5162], [0.6359, 0.5092], [0.6538, 0.5023], [0.6717, 0.4954], [0.6895, 0.4885], [0.7074, 0.4816], [0.7251, 0.4748], [0.7429, 0.4679], [0.7606, 0.4611], [0.7782, 0.4542], [0.7958, 0.4474], [0.8134, 0.4406], [0.831, 0.4339], [0.8485, 0.4271], [0.866, 0.4204], [0.8834, 0.4136], [0.9008, 0.4069], [0.9182, 0.4002], [0.9355, 0.3935], [0.9528, 0.3868], [0.9701, 0.3802]],
    ],
  },
};
return { PLATES };
})();

// ---- components/preview.js
const m27 = (() => {
const { PLATES } = m26;
/**
 * Canlı kişiselleştirme önizlemesi.
 * Yazı ya da fotoğraf önce düz bir “baskı” tuvaline çizilir, sonra PLATES ızgarasıyla
 * ürünün eğri yüzeyine oturtulur. Yüklenen fotoğraf tarayıcıdan dışarı çıkmaz.
 */

const FONTS = [
  { id: 'allura', name: 'El yazısı', family: 'Allura', weight: 400, scale: 1 },
  { id: 'newsreader', name: 'Klasik', family: 'Newsreader', weight: 500, scale: 0.72 },
  { id: 'figtree', name: 'Sade', family: 'Figtree', weight: 600, scale: 0.62 },
];
const getFont = (id) => FONTS.find((font) => font.id === id) || FONTS[0];

const ART_HEIGHT = 900;
const images = new Map();

function loadImage(src) {
  if (!images.has(src)) {
    images.set(src, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => { images.delete(src); reject(new Error(`Görsel açılamadı: ${src.slice(0, 60)}`)); };
      image.src = src;
    }));
  }
  return images.get(src);
}

const fontString = (font, size) => `${font.weight} ${size}px "${font.family}"`;

/** Yazı tipi tanımları sayfayı bekletmeden yüklenir; tuvale çizmeden önce gelmeleri beklenir. */
const fontSheet = new Promise((resolve) => {
  const sheet = document.querySelector('[data-fonts]');
  if (!sheet || sheet.media === 'all') { resolve(); return; }
  ['load', 'error'].forEach((type) => sheet.addEventListener(type, () => setTimeout(resolve), { once: true }));
  setTimeout(resolve, 3000);
});

async function loadFonts(list) {
  if (!document.fonts?.load) return;
  await fontSheet;
  await Promise.all(list.map((font) => document.fonts.load(fontString(font, 40), 'ğışİöçü Aa').catch(() => {})));
}

function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = Math.max(1, Math.round(width));
  element.height = Math.max(1, Math.round(height));
  return element;
}

/** Metni verilen genişliğe sığacak en büyük boyda ortalar. */
function fitText(ctx, text, font, { x, y, maxWidth, size, color, spacing = 0 }) {
  let current = size;
  ctx.letterSpacing = `${spacing}px`;
  ctx.font = fontString(font, current);
  const width = ctx.measureText(text).width;
  if (width > maxWidth) { current *= maxWidth / width; ctx.letterSpacing = `${spacing * (maxWidth / width)}px`; ctx.font = fontString(font, current); }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const box = ctx.measureText(text);
  const height = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
  ctx.fillText(text, x + spacing / 2, y + height / 2 - box.actualBoundingBoxDescent);
  ctx.letterSpacing = '0px';
}

const ART = {
  /** Anka baskılı kupa: yazı yaldız olarak basılır, renk `ink` görselinden gelir. */
  'zumrut-kupa'(ctx, w, h, custom) {
    const font = getFont(custom.font);
    fitText(ctx, custom.text || '', font, { x: w / 2, y: h * 0.79, maxWidth: w * 0.62, size: 285 * font.scale, color: '#fff' });
  },

  kupa(ctx, w, h, custom, assets) {
    const hasText = Boolean(custom.text);
    const box = { x: w * 0.2, y: h * 0.09, w: w * 0.6, h: h * (hasText ? 0.66 : 0.82) };
    if (assets.photo) {
      const { zoom = 1, dx = 0, dy = 0 } = custom.adjust || {};
      const image = assets.photo;
      const scale = Math.max(box.w / image.width, box.h / image.height) * zoom;
      const iw = image.width * scale;
      const ih = image.height * scale;
      const px = box.x + (box.w - iw) / 2 + (dx * (iw - box.w)) / 2;
      const py = box.y + (box.h - ih) / 2 + (dy * (ih - box.h)) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      ctx.drawImage(image, px, py, iw, ih);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#b9ab97';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 14]);
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.setLineDash([]);
      fitText(ctx, 'Fotoğrafınız', getFont('newsreader'), { x: w / 2, y: box.y + box.h / 2, maxWidth: box.w * 0.72, size: 80, color: '#9c8d78' });
    }
    if (hasText) {
      const font = getFont(custom.font);
      fitText(ctx, custom.text, font, { x: w / 2, y: h * 0.865, maxWidth: w * 0.66, size: 168 * font.scale, color: '#22281f' });
    }
  },

  plaket(ctx, w, h, custom) {
    const [first = '', second = '', third = ''] = custom.lines || [];
    const up = (text) => text.toLocaleUpperCase('tr-TR');
    fitText(ctx, up(first), getFont('figtree'), { x: w / 2, y: h * 0.545, maxWidth: w * 0.56, size: 58, color: '#143a27', spacing: 3 });
    fitText(ctx, up(second), { ...getFont('newsreader'), weight: 600 }, { x: w / 2, y: h * 0.63, maxWidth: w * 0.62, size: 118, color: '#143a27', spacing: 1 });
    fitText(ctx, up(third), getFont('figtree'), { x: w / 2, y: h * 0.715, maxWidth: w * 0.56, size: 52, color: '#143a27', spacing: 3 });
  },

  anahtarlik(ctx, w, h, custom) {
    const [plate = '', note = ''] = custom.lines || [];
    const bold = { family: 'Figtree', weight: 800 };
    fitText(ctx, plate.toLocaleUpperCase('tr-TR'), bold, { x: w * 0.555, y: h * 0.335, maxWidth: w * 0.78, size: 400, color: '#111413', spacing: 6 });
    fitText(ctx, note.toLocaleUpperCase('tr-TR'), { family: 'Figtree', weight: 700 }, { x: w / 2, y: h * 0.815, maxWidth: w * 0.8, size: 170, color: '#f4f1ea', spacing: 6 });
  },
};

/** Düz tuvali ızgaradaki hücrelere, her hücre için ayrı bir afin dönüşümle yerleştirir. */
function warp(ctx, art, grid, width, height) {
  const columns = grid[0].length - 1;
  const rows = grid.length - 1;
  const sw = art.width / columns;
  const sh = art.height / rows;
  const bleed = 1.2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const [x0, y0] = grid[r][c];
      const [x1, y1] = grid[r][c + 1];
      const [x2, y2] = grid[r + 1][c];
      ctx.setTransform(((x1 - x0) * width) / sw, ((y1 - y0) * height) / sw, ((x2 - x0) * width) / sh, ((y2 - y0) * height) / sh, x0 * width, y0 * height);
      const w = Math.min(sw + bleed, art.width - c * sw);
      const h = Math.min(sh + bleed, art.height - r * sh);
      ctx.drawImage(art, c * sw, r * sh, w, h, 0, 0, w, h);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const plateSource = (plate, variant, small) => {
  const name = plate === 'zumrut-kupa' || plate === 'kupa' ? `${plate}-${variant}` : plate;
  return `assets/img/plate/${name}${small ? '-s' : ''}.webp`;
};

/** Kalıp görselini ve gerekli dosyaları önceden yükler. */
function preloadPlate(plate, variants) {
  variants.forEach((variant) => loadImage(plateSource(plate, variant, false)).catch(() => {}));
}

/**
 * @param {HTMLCanvasElement} target
 * @param {{ plate: string, variant: string, custom: object }} design
 */
async function renderPreview(target, { plate, variant, custom }) {
  const token = Symbol('render');
  target.renderToken = token;
  const { width, height } = target;
  const small = width <= 560;
  const foil = plate === 'zumrut-kupa';
  const [base, ink, photo] = await Promise.all([
    loadImage(plateSource(plate, variant, small)),
    foil ? loadImage(`assets/img/plate/zumrut-kupa-ink${small ? '-s' : ''}.webp`) : null,
    custom.photo ? loadImage(custom.photo).catch(() => null) : null,
    loadFonts(plate === 'plaket' || plate === 'anahtarlik' ? [getFont('newsreader'), getFont('figtree')] : [getFont(custom.font), getFont('newsreader')]),
  ]);
  if (target.renderToken !== token) return;

  const { aspect, grid } = PLATES[plate];
  const art = canvas(ART_HEIGHT * aspect, ART_HEIGHT);
  ART[plate](art.getContext('2d'), art.width, art.height, custom, { photo });

  const layer = canvas(width, height);
  const layerCtx = layer.getContext('2d');
  layerCtx.imageSmoothingQuality = 'high';
  warp(layerCtx, art, grid, width, height);
  if (foil) {
    layerCtx.globalCompositeOperation = 'source-in';
    layerCtx.drawImage(ink, 0, 0, width, height);
  }

  const ctx = target.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(base, 0, 0, width, height);
  ctx.globalCompositeOperation = foil || plate === 'anahtarlik' ? 'source-over' : 'multiply';
  ctx.drawImage(layer, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

const hasPreview = (product) => Boolean(product.personalization?.plate);

/** `data-preview` taşıyan küçük tuvalleri (sepet, sipariş) doldurur. */
function paintPreviews(root, find) {
  root.querySelectorAll('canvas[data-preview]').forEach((element) => {
    const line = find(element.dataset.preview);
    if (!line) return;
    renderPreview(element, { plate: line.product.personalization.plate, variant: line.variant, custom: line.custom }).catch(() => {});
  });
}
return { FONTS, getFont, loadImage, preloadPlate, renderPreview, hasPreview, paintPreviews };
})();

// ---- components/cart-line.js
const m28 = (() => {
const { html } = m14;
const { formatPrice } = m11;
const { RULES } = m9;
const { imagePath } = m12;
const { describeCustom } = m25;
const { hasPreview } = m27;
const { icon } = m20;
const { quantity } = m24;
/** Sepet satırı ve sipariş özeti: çekmece, sepet sayfası ve ödeme aynı parçaları kullanır. */

/** Kişiselleştirilmiş ürünün küçük görseli tuval, diğerleri fotoğraftır. */
function lineImage(line, { id = line.id } = {}) {
  if (line.custom && hasPreview(line.product)) return html`<canvas class="line__img" width="280" height="350" data-preview="${id}" role="img" aria-label="${line.product.name}, kişiselleştirilmiş görünüm"></canvas>`;
  return html`<img class="line__img" src="${imagePath(line.slug, line.variant, true)}" width="560" height="700" alt="" loading="lazy">`;
}

function lineDetails(line) {
  const label = line.variantInfo?.label ?? line.variantLabel;
  const rows = [
    line.variant !== 'standart' ? label : '',
    ...Object.values(line.options || {}),
    ...describeCustom(line.custom).filter(([name]) => name !== 'Yazı tipi').map(([name, value]) => `${name}: ${value}`),
  ].filter(Boolean);
  return rows.length ? html`<p class="line__details">${rows.join(', ')}</p>` : '';
}

function cartLine(line, { compact = false, highlight = false } = {}) {
  const href = `#/urun/${line.slug}?renk=${line.variant}`;
  return html`<li class="line ${compact ? 'line--compact' : ''} ${highlight ? 'is-new' : ''}" data-line="${line.id}">
    <a class="line__media" href="${href}" tabindex="-1" aria-hidden="true">${lineImage(line)}</a>
    <div class="line__info">
      <h3 class="line__name"><a href="${href}">${line.product.name}</a></h3>
      ${lineDetails(line)}
      ${line.variantInfo.stock <= 5 ? html`<p class="line__stock">Son ${line.variantInfo.stock} ürün</p>` : ''}
      <div class="line__controls">
        ${quantity({ value: line.quantity, min: line.minimum, max: line.limit, label: `${line.product.name} adedi` })}
        <button type="button" class="text-btn" data-remove="${line.id}">Sil</button>
        ${compact ? '' : html`<button type="button" class="text-btn" data-move-favorite="${line.id}">Favorilere taşı</button>`}
      </div>
    </div>
    <div class="line__price">
      ${line.oldPrice ? html`<s class="price__old">${formatPrice(line.oldPrice * line.quantity)}</s>` : ''}
      <span class="price__now ${line.oldPrice ? 'price__now--sale' : ''}">${formatPrice(line.total)}</span>
      ${line.quantity > 1 ? html`<span class="tiny muted">Adedi ${formatPrice(line.price)}</span>` : ''}
    </div>
  </li>`;
}

function shippingProgress(totals) {
  const share = Math.min(100, ((RULES.freeShippingLimit - totals.freeShippingLeft) / RULES.freeShippingLimit) * 100);
  const free = totals.freeShippingLeft === 0 || totals.coupon?.type === 'shipping';
  return html`<div class="progress ${free ? 'is-done' : ''}">
    <p>${icon('truck', 'icon--sm')}${free ? 'Standart kargo ücretsiz.' : html`<span>Ücretsiz kargo için <strong>${formatPrice(totals.freeShippingLeft)}</strong> daha ekleyin.</span>`}</p>
    <div class="progress__bar" aria-hidden="true"><span style="width:${free ? 100 : share}%"></span></div>
  </div>`;
}

function totalRows(totals, { shippingLabel = 'Kargo' } = {}) {
  const row = (label, value, className = '') => html`<div class="totals__row ${className}"><dt>${label}</dt><dd>${value}</dd></div>`;
  return html`<dl class="totals">
    ${row('Ara toplam', formatPrice(totals.listTotal ?? totals.subtotal + totals.saleSavings))}
    ${totals.saleSavings ? row('Ürün indirimi', `−${formatPrice(totals.saleSavings)}`, 'is-saving') : ''}
    ${totals.discount ? row(`Kupon (${totals.coupon?.code || totals.couponCode})`, `−${formatPrice(totals.discount)}`, 'is-saving') : ''}
    ${totals.giftWrap ? row('Hediye paketi', formatPrice(totals.giftWrap)) : ''}
    ${row(shippingLabel, totals.shippingCost ? formatPrice(totals.shippingCost) : 'Ücretsiz')}
    ${totals.codFee ? row('Kapıda ödeme hizmet bedeli', formatPrice(totals.codFee)) : ''}
    ${row('Toplam', html`${formatPrice(totals.total)}<span class="tiny muted">KDV dahil</span>`, 'totals__row--sum')}
  </dl>`;
}
return { lineImage, lineDetails, cartLine, shippingProgress, totalRows };
})();

// ---- components/toast.js
const m29 = (() => {
const { html } = m14;
const { $, mount } = m0;
const { icon } = m20;
/** Kısa bildirimler. Ekran okuyucular için canlı bölge olarak duyurulur. */

const DURATION = 4500;
let timer = 0;

function toast(message, { iconName = 'check', action } = {}) {
  const region = $('#toasts');
  clearTimeout(timer);
  mount(region, html`<div class="toast">
    ${icon(iconName, 'icon--sm')}
    <span>${message}</span>
    ${action ? html`<button type="button" class="toast__action">${action.label}</button>` : ''}
  </div>`);
  const element = region.firstElementChild;
  const hide = () => {
    element.classList.add('is-leaving');
    setTimeout(() => element.remove(), 200);
  };
  if (action) $('.toast__action', element).addEventListener('click', () => { action.run(); hide(); });
  timer = setTimeout(hide, action ? DURATION + 2000 : DURATION);
}
return { toast };
})();

// ---- components/cart-drawer.js
const m30 = (() => {
const { html } = m14;
const { $, mount } = m0;
const { formatPrice } = m11;
const { cartLines, cartTotals, removeLine, restoreLine, setQuantity, subscribeCart } = m17;
const { bestSellers, imagePath } = m12;
const { bindQuantity } = m24;
const { cartLine, shippingProgress } = m28;
const { closeOverlay, openOverlay } = m22;
const { paintPreviews } = m27;
const { toast } = m29;
/** Sepet çekmecesi: ürün eklenince açılır, sayfadan ayrılmadan düzenlenir. */

function emptyCart() {
  return html`<div class="drawer-empty">
    <p>Sepetiniz boş. Buradan başlayabilirsiniz:</p>
    <ul class="mini-list">${bestSellers(4).map((product) => html`<li><a href="#/urun/${product.slug}" data-close>
      <img src="${imagePath(product.slug, product.variants[0].key, true)}" width="560" height="700" alt="" loading="lazy">
      <span>${product.name}<strong>${formatPrice(product.price)}</strong></span></a></li>`)}</ul>
    <a class="btn btn--block" href="#/magaza" data-close>Mağazaya git</a>
  </div>`;
}

function view(added) {
  const totals = cartTotals();
  if (!totals.lines.length) return emptyCart();
  return html`
    ${added ? html`<p class="drawer-added" role="status">Sepetinize eklendi.</p>` : ''}
    ${shippingProgress(totals)}
    <ul class="lines">${totals.lines.map((line) => cartLine(line, { compact: true, highlight: line.id === added }))}</ul>`;
}

function footer() {
  const totals = cartTotals();
  if (!totals.lines.length) return '';
  return html`
    <div class="drawer-total"><span>Ara toplam</span><strong>${formatPrice(totals.subtotal)}</strong></div>
    <p class="tiny muted">Kargo ve kupon bir sonraki adımda hesaplanır.</p>
    <div class="drawer-actions">
      <a class="btn btn--outline" href="#/sepet" data-close>Sepete git</a>
      <a class="btn" href="#/odeme" data-close>Ödemeye geç</a>
    </div>`;
}

function openCart({ added } = {}) {
  // Sepet sayfası zaten kendini yeniler; önerilerden eklenince kısa bir bilgi yeter.
  if (location.hash.startsWith('#/sepet')) {
    if (added) toast('Sepetinize eklendi.', { iconName: 'bag' });
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const overlay = openOverlay({ title: 'Sepetim', content: view(added), footer: html`<div data-foot>${footer()}</div>`, className: 'drawer', onClose: () => controller.abort() });
  const { body, element } = overlay;
  const paint = () => paintPreviews(body, (id) => cartLines().find((line) => line.id === id));
  paint();

  subscribeCart(() => {
    const focused = document.activeElement?.closest?.('[data-line]')?.dataset.line;
    const control = document.activeElement?.dataset?.step;
    const { scrollTop } = body;
    mount(body, view());
    mount($('[data-foot]', element), footer());
    body.scrollTop = scrollTop;
    paint();
    // Yeniden çizimde klavye odağı aynı düğmede kalır.
    if (focused) ($(`[data-line="${focused}"] [data-step="${control}"]:not(:disabled)`, body) || $(`[data-line="${focused}"] input`, body) || $('[data-close]', element)).focus();
  }, { signal });

  bindQuantity(body, (value, box) => setQuantity(box.closest('[data-line]').dataset.line, value), { signal });
  body.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (button) {
      const removed = removeLine(button.dataset.remove);
      toast('Ürün sepetten silindi.', { iconName: 'trash', action: { label: 'Geri al', run: () => restoreLine(removed) } });
      return;
    }
    const anchor = event.target.closest('a[href^="#/"]');
    if (anchor) closeOverlay();
  }, { signal });
}
return { openCart };
})();

// ---- components/header.js
const m31 = (() => {
const { html } = m14;
const { $, $$, mount } = m0;
const { CATEGORIES } = m8;
const { STORE } = m9;
const { countIn } = m12;
const { cartCount, subscribeCart } = m17;
const { favoriteCount, subscribeFavorites } = m13;
const { currentUser, subscribeSession } = m19;
const { onRoute } = m1;
const { icon } = m20;
const { logo } = m21;
const { openSearch } = m23;
const { openCart } = m30;
const { closeOverlay, openOverlay } = m22;
const { whatsappLink } = m25;
/** Duyuru şeridi, üst bölüm, kategori menüsü ve mobil menü. */

const NAV = [
  { label: 'Ana sayfa', path: '/' },
  { label: 'Mağaza', path: '/magaza' },
  { label: 'Kategoriler', menu: true, match: /^\/kategori\/(?!kisiye-ozel)/ },
  { label: 'Kişiye özel', path: '/kategori/kisiye-ozel', match: /^\/kategori\/kisiye-ozel/ },
  { label: 'Hakkımızda', path: '/hakkimizda' },
  { label: 'İletişim', path: '/iletisim' },
];

const badge = (count, always = false) => html`<span class="count" ${count || always ? '' : 'hidden'}>${count}</span>`;

const megaMenu = () => html`<div class="mega" id="mega" hidden>
  <div class="container mega__inner">
    ${CATEGORIES.map((category) => html`<div class="mega__col">
      <a class="mega__title" href="#/kategori/${category.id}">
        <img src="assets/img/${category.image}-s.webp" width="500" height="650" alt="" loading="lazy">
        <span>${category.name}</span>
      </a>
      <ul>
        ${category.subs.map((sub) => html`<li><a href="#/kategori/${category.id}/${sub.id}">${sub.name}</a></li>`)}
        ${category.virtual ? CATEGORIES.filter((entry) => !entry.virtual).map((entry) => html`<li><a href="#/kategori/${category.id}/${entry.id}">${entry.short}</a></li>`) : ''}
        <li><a class="mega__all" href="#/kategori/${category.id}">Tümü (${countIn(category.id)})</a></li>
      </ul>
    </div>`)}
  </div>
</div>`;

const template = () => html`
  <div class="announcement on-dark"><p>${icon('truck')}<span>Türkiye’nin Her Yerine Hızlı ve Güvenli Teslimat</span></p></div>
  <header class="header">
    <div class="header__bar">
      <div class="container header__row">
        <button type="button" class="icon-btn header__menu" data-open-menu aria-label="Menüyü aç">${icon('menu')}</button>
        ${logo({ className: 'header__logo' })}
        <nav class="nav" aria-label="Ana menü"><ul>
          ${NAV.map((item) => html`<li>${item.menu
            ? html`<button type="button" class="nav__link" data-mega aria-expanded="false" aria-controls="mega">${item.label}${icon('chevron-down', 'nav__caret')}</button>`
            : html`<a class="nav__link" href="#${item.path}">${item.label}</a>`}</li>`)}
        </ul></nav>
        <div class="header__tools">
          <button type="button" class="icon-btn" data-open-search aria-label="Ara">${icon('search')}</button>
          <a class="icon-btn header__account" href="#/hesabim" aria-label="Hesabım">${icon('user')}</a>
          <a class="icon-btn header__favs" href="#/favoriler" aria-label="Favorilerim">${icon('heart')}<span data-fav-count></span></a>
          <button type="button" class="icon-btn" data-open-cart aria-label="Sepetim">${icon('bag')}<span data-cart-count></span></button>
        </div>
      </div>
    </div>
    ${megaMenu()}
  </header>`;

function mobileMenu() {
  const user = currentUser();
  openOverlay({
    title: 'Menü', side: 'left', className: 'menu',
    content: html`
      <nav aria-label="Mobil menü">
        <ul class="menu__cats">
          ${CATEGORIES.map((category) => html`<li>
            <details name="menu"><summary><img src="assets/img/${category.image}-s.webp" width="500" height="650" alt=""><span>${category.name}</span>${icon('chevron-down', 'icon--sm')}</summary>
              <ul>
                <li><a href="#/kategori/${category.id}">Tümünü gör</a></li>
                ${(category.virtual ? CATEGORIES.filter((entry) => !entry.virtual) : category.subs).map((sub) => html`<li><a href="#/kategori/${category.id}/${sub.id}">${sub.short || sub.name}</a></li>`)}
              </ul>
            </details></li>`)}
        </ul>
        <ul class="menu__links">
          <li><a href="#/magaza">Bütün ürünler</a></li>
          <li><a href="${user ? '#/hesabim' : '#/giris'}">${user ? `Hesabım (${user.firstName})` : 'Giriş yap ya da üye ol'}</a></li>
          <li><a href="#/favoriler">Favorilerim</a></li>
          <li><a href="#/hesabim/siparisler">Siparişlerim</a></li>
          <li><a href="#/hakkimizda">Hakkımızda</a></li>
          <li><a href="#/sss">Sıkça sorulan sorular</a></li>
          <li><a href="#/iletisim">İletişim</a></li>
        </ul>
      </nav>
      <div class="menu__contact">
        <a href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp’tan yazın</a>
        <a href="${STORE.instagram.url}" target="_blank" rel="noopener">${icon('instagram')}@${STORE.instagram.handle}</a>
      </div>`,
  }).body.addEventListener('click', (event) => { if (event.target.closest('a[href^="#/"]')) closeOverlay(); });
}

function bindMega(root) {
  const button = $('[data-mega]', root);
  const panel = $('#mega', root);
  const header = $('.header', root);
  let timer = 0;
  let openedAt = 0;
  const open = () => { clearTimeout(timer); if (!panel.hidden) return; panel.hidden = false; openedAt = Date.now(); panel.getBoundingClientRect(); header.classList.add('is-mega'); button.setAttribute('aria-expanded', 'true'); };
  const close = () => { clearTimeout(timer); if (panel.hidden) return; header.classList.remove('is-mega'); button.setAttribute('aria-expanded', 'false'); panel.hidden = true; };
  const later = (action, wait) => { clearTimeout(timer); timer = setTimeout(action, wait); };

  const hover = window.matchMedia('(hover: hover)');
  button.addEventListener('pointerenter', (event) => { if (hover.matches && event.pointerType === 'mouse') later(open, 90); });
  button.addEventListener('pointerleave', () => later(close, 220));
  panel.addEventListener('pointerenter', () => clearTimeout(timer));
  panel.addEventListener('pointerleave', () => later(close, 180));
  // Üzerine gelince açılan menü, hemen ardından gelen tıklamayla kapanmasın.
  button.addEventListener('click', () => { if (panel.hidden) open(); else if (Date.now() - openedAt > 400) close(); });
  panel.addEventListener('click', (event) => { if (event.target.closest('a')) close(); });
  header.addEventListener('focusout', (event) => { if (!panel.hidden && event.relatedTarget && !panel.contains(event.relatedTarget) && event.relatedTarget !== button) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !panel.hidden) { close(); button.focus(); } });
  document.addEventListener('pointerdown', (event) => { if (!panel.hidden && !header.contains(event.target)) close(); });
  onRoute(close);
}

function mountHeader(root) {
  mount(root, template());
  const header = $('.header', root);

  $('[data-open-menu]', root).addEventListener('click', mobileMenu);
  $('[data-open-search]', root).addEventListener('click', () => openSearch());
  $('[data-open-cart]', root).addEventListener('click', () => openCart());
  bindMega(root);

  const counts = () => {
    const cart = cartCount();
    const favorites = favoriteCount();
    mount($('[data-cart-count]', root), badge(cart, true));
    mount($('[data-fav-count]', root), badge(favorites));
    $('[data-open-cart]', root).setAttribute('aria-label', `Sepetim, ${cart} ürün`);
    $('.header__favs', root).setAttribute('aria-label', `Favorilerim, ${favorites} ürün`);
  };
  const account = () => {
    const user = currentUser();
    const anchor = $('.header__account', root);
    anchor.href = user ? '#/hesabim' : '#/giris';
    anchor.setAttribute('aria-label', user ? `Hesabım, ${user.firstName}` : 'Giriş yap');
    anchor.classList.toggle('is-signed', Boolean(user));
  };
  counts();
  account();
  subscribeCart(() => {
    counts();
    const element = $('[data-cart-count] .count', root);
    element.classList.remove('is-bumped');
    requestAnimationFrame(() => element.classList.add('is-bumped'));
  });
  subscribeFavorites(counts);
  subscribeSession(account);

  onRoute(({ path }) => {
    $$('.nav__link', root).forEach((element, index) => {
      const item = NAV[index];
      const current = item.match ? item.match.test(path) : item.path === path;
      element.classList.toggle('is-current', current);
      if (current && item.path) element.setAttribute('aria-current', 'page'); else element.removeAttribute('aria-current');
    });
  });

  const sentinel = document.createElement('div');
  sentinel.className = 'header-sentinel';
  root.before(sentinel);
  new IntersectionObserver(([entry]) => header.classList.toggle('is-stuck', !entry.isIntersecting)).observe(sentinel);

  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { event.preventDefault(); openSearch(); }
  });
}
return { mountHeader };
})();

// ---- lib/validate.js
const m32 = (() => {
/** Form doğrulama kuralları. Her kural hata metni ya da boş değer döndürür. */
const digits = (value) => String(value).replace(/\D/g, '');

const rules = {
  required: (message = 'Bu alanı doldurun.') => (value) => (String(value ?? '').trim() ? '' : message),
  minLength: (length, message) => (value) => (String(value).trim().length >= length ? '' : message || `En az ${length} karakter girin.`),
  email: () => (value) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value).trim()) ? '' : 'E-posta adresini ad@ornek.com biçiminde yazın.'),
  phone: () => (value) => (/^(90)?5\d{9}$/.test(digits(value).replace(/^0/, '')) ? '' : 'Cep telefonunu 05xx xxx xx xx biçiminde yazın.'),
  password: () => (value) => {
    const text = String(value);
    if (text.length < 8) return 'Şifre en az 8 karakter olmalı.';
    return /[a-zçğıöşü]/i.test(text) && /\d/.test(text) ? '' : 'Şifrede en az bir harf ve bir rakam kullanın.';
  },
  same: (getOther, message) => (value) => (value === getOther() ? '' : message),
  checked: (message) => (value) => (value ? '' : message),
  taxNumber: () => (value) => (digits(value).length === 10 ? '' : 'Vergi numarası 10 haneli olmalı.'),
  cardNumber: () => (value) => (isCardNumber(value) ? '' : 'Kart numarasını kontrol edin.'),
  cardExpiry: () => (value) => {
    const match = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(value).trim());
    if (!match) return 'Son kullanma tarihini AA/YY biçiminde yazın.';
    const month = Number(match[1]);
    if (month < 1 || month > 12) return 'Ay 01 ile 12 arasında olmalı.';
    const end = new Date(2000 + Number(match[2]), month, 1);
    return end > new Date() ? '' : 'Bu kartın süresi dolmuş.';
  },
  cvc: () => (value) => (/^\d{3,4}$/.test(String(value)) ? '' : 'Kartın arkasındaki 3 haneli kodu yazın.'),
};

/** Luhn denetimi: numaranın biçimsel olarak geçerli olup olmadığına bakar, hiçbir yere göndermez. */
function isCardNumber(value) {
  const number = digits(value);
  if (number.length < 15 || number.length > 16) return false;
  let sum = 0;
  [...number].reverse().forEach((char, index) => {
    let n = Number(char);
    if (index % 2) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  });
  return sum % 10 === 0;
}

function cardBrand(value) {
  const number = digits(value);
  if (/^4/.test(number)) return 'visa';
  if (/^(5[1-5]|2[2-7])/.test(number)) return 'mastercard';
  if (/^9792/.test(number)) return 'troy';
  if (/^3[47]/.test(number)) return 'amex';
  return '';
}

/** Alanları kurallara göre denetler: { alan: [kural, ...] } → { alan: 'hata' } */
function validate(values, schema) {
  const errors = {};
  Object.entries(schema).forEach(([name, checks]) => {
    for (const check of [].concat(checks)) {
      const message = check(values[name], values);
      if (message) { errors[name] = message; break; }
    }
  });
  return errors;
}

/** Yazarken biçimlendirme */
const masks = {
  phone(value) {
    let n = digits(value);
    if (n.startsWith('90')) n = n.slice(2);
    if (n && !n.startsWith('0')) n = `0${n}`;
    n = n.slice(0, 11);
    return [n.slice(0, 4), n.slice(4, 7), n.slice(7, 9), n.slice(9, 11)].filter(Boolean).join(' ');
  },
  card: (value) => digits(value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 '),
  expiry(value) {
    const n = digits(value).slice(0, 4);
    return n.length > 2 ? `${n.slice(0, 2)}/${n.slice(2)}` : n;
  },
  cvc: (value) => digits(value).slice(0, 4),
  digits: (value) => digits(value),
};
return { rules, isCardNumber, cardBrand, validate, masks };
})();

// ---- components/form.js
const m33 = (() => {
const { attrs, html } = m14;
const { $, $$ } = m0;
const { masks, validate } = m32;
const { icon } = m20;
/** Form alanları ve doğrulama bağlayıcısı. */

let counter = 0;

function field({ name, label, type = 'text', value = '', hint = '', optional = false, options, rows = 4, className = '', extra = {} }) {
  counter += 1;
  const id = `f-${name}-${counter}`;
  const shared = { id, name, 'aria-describedby': `${id}-note`, ...extra };
  let control;
  if (type === 'select') {
    control = html`<span class="select"><select ${attrs(shared)}>${options.map((option) => html`<option ${attrs({ value: option.value, selected: option.value === value, disabled: option.disabled })}>${option.label}</option>`)}</select>${icon('chevron-down', 'icon--sm')}</span>`;
  } else if (type === 'textarea') {
    control = html`<textarea rows="${rows}" ${attrs(shared)}>${value}</textarea>`;
  } else if (type === 'password') {
    control = html`<span class="password"><input type="password" value="${value}" ${attrs(shared)}><button type="button" class="password__toggle" data-toggle-password aria-label="Şifreyi göster" aria-pressed="false">${icon('eye', 'icon--sm')}</button></span>`;
  } else {
    control = html`<input type="${type}" value="${value}" ${attrs(shared)}>`;
  }
  return html`<div class="field ${className}" data-field="${name}">
    <label for="${id}">${label}${optional ? html` <span class="field__optional">(isteğe bağlı)</span>` : ''}</label>
    ${control}
    <p class="field__note" id="${id}-note">${hint}</p>
  </div>`;
}

function checkbox({ name, label, checked = false, value = 'on', className = '', extra = {} }) {
  counter += 1;
  const id = `c-${name}-${counter}`;
  return html`<div class="check ${className}" data-field="${name}">
    <input type="checkbox" ${attrs({ id, name, value, checked, 'aria-describedby': `${id}-note`, ...extra })}>
    <label for="${id}">${label}</label>
    <p class="field__note" id="${id}-note"></p>
  </div>`;
}

function readForm(form) {
  const values = {};
  $$('input[name], select[name], textarea[name]', form).forEach((input) => {
    if (input.type === 'checkbox') values[input.name] = input.checked;
    else if (input.type === 'radio') { if (input.checked) values[input.name] = input.value; else values[input.name] ??= ''; } else values[input.name] = input.value;
  });
  return values;
}

function setFieldError(form, name, message = '') {
  const wrap = $(`[data-field="${name}"]`, form);
  if (!wrap) return;
  const input = $('input, select, textarea', wrap);
  const note = $('.field__note', wrap);
  if (note.dataset.hint === undefined) note.dataset.hint = note.textContent;
  wrap.classList.toggle('has-error', Boolean(message));
  note.textContent = message || note.dataset.hint;
  if (message) input?.setAttribute('aria-invalid', 'true');
  else input?.removeAttribute('aria-invalid');
}

/** @returns {boolean} form geçerli mi */
function checkForm(form, schema, { focus = true } = {}) {
  const errors = validate(readForm(form), schema);
  Object.keys(schema).forEach((name) => setFieldError(form, name, errors[name]));
  const first = Object.keys(schema).find((name) => errors[name]);
  if (first && focus) $(`[data-field="${first}"] :is(input, select, textarea)`, form)?.focus();
  return !first;
}

/** Yazım maskeleri: imleç sondaysa biçimlendirir, ortadaki düzeltmeleri bozmaz. */
function bindMasks(root, map, { signal } = {}) {
  root.addEventListener('input', (event) => {
    const mask = masks[map[event.target.name || event.target.dataset.mask]];
    if (!mask) return;
    const input = event.target;
    const atEnd = input.selectionStart === input.value.length;
    const next = mask(input.value);
    if (next === input.value) return;
    const before = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    input.value = next;
    if (!atEnd) {
      let position = 0;
      let seen = 0;
      while (position < next.length && seen < before) { if (/\d/.test(next[position])) seen += 1; position += 1; }
      input.setSelectionRange(position, position);
    }
  }, { signal });
}

function bindForm(form, { schema, maskMap, onSubmit, signal }) {
  form.noValidate = true;
  if (maskMap) bindMasks(form, maskMap, { signal });
  let attempted = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    attempted = true;
    if (!checkForm(form, schema)) return;
    const button = $('[type="submit"]', form);
    button?.setAttribute('aria-busy', 'true');
    try { await onSubmit(readForm(form), form); } finally { button?.removeAttribute('aria-busy'); }
  }, { signal });
  // İlk denemeden sonra hatalar yazdıkça kaybolur; denemeden önce yalnızca çıkışta denetlenir.
  form.addEventListener('focusout', (event) => {
    const { name, value } = event.target;
    if (!schema[name] || (!attempted && !value)) return;
    if (event.relatedTarget?.matches?.('[type="submit"]')) return;
    setFieldError(form, name, validate(readForm(form), { [name]: schema[name] })[name]);
  }, { signal });
  form.addEventListener('input', (event) => {
    const { name } = event.target;
    if (!schema[name] || !$(`[data-field="${name}"]`, form)?.classList.contains('has-error')) return;
    setFieldError(form, name, validate(readForm(form), { [name]: schema[name] })[name]);
  }, { signal });
}

/** Şifre göster/gizle düğmeleri sayfa genelinde tek dinleyiciyle çalışır. */
function bindPasswordToggles() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-toggle-password]');
    if (!button) return;
    const input = button.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
    button.innerHTML = String(icon(show ? 'eye-off' : 'eye', 'icon--sm'));
  });
}
return { field, checkbox, readForm, setFieldError, checkForm, bindMasks, bindForm, bindPasswordToggles };
})();

// ---- components/footer.js
const m34 = (() => {
const { html } = m14;
const { $, mount, scrollStyle } = m0;
const { rules } = m32;
const { STORE } = m9;
const { CATEGORIES } = m8;
const { whatsappLink } = m25;
const { bindForm, field } = m33;
const { logo } = m21;
const { cardLogos, icon } = m20;
/** Bülten, alt bölüm ve yüzen düğmeler. */

const GROUPS = [
  { title: 'Kategoriler', links: CATEGORIES.map((category) => [category.name, `/kategori/${category.id}`]) },
  { title: 'Yardım konuları', links: [['Kargo ve teslimat', '/kargo-teslimat'], ['İade ve değişim', '/iade-degisim'], ['Sıkça sorulan sorular', '/sss'], ['Sipariş takibi', '/siparis-takip'], ['Üyelik', '/uye-ol'], ['Blog', '/blog']] },
  { title: 'Kurumsal', links: [['Hakkımızda', '/hakkimizda'], ['Kullanım koşulları', '/kullanim-kosullari'], ['Üyelik sözleşmesi', '/uyelik-sozlesmesi'], ['Kişisel verilerin korunması', '/kvkk'], ['Gizlilik politikası', '/gizlilik-politikasi'], ['Çerez politikası', '/cerez-politikasi']] },
];

const newsletter = () => html`<section class="newsletter on-dark" aria-labelledby="newsletter-title">
  <img class="newsletter__img" src="assets/img/banner/bulten.webp" srcset="assets/img/banner/bulten-s.webp 900w, assets/img/banner/bulten.webp 1800w" sizes="(max-width: 860px) 100vw, 50vw" width="1800" height="1100" alt="Kurdeleyle bağlanmış hediye kutuları" loading="lazy">
  <div class="newsletter__body">
    <h2 id="newsletter-title">Yeni ürünler önce size gelsin</h2>
    <p>Ayda en fazla iki e-posta. İlk alışverişinizde kullanabileceğiniz %10 indirim kodunu hemen gösteriyoruz.</p>
    <form class="newsletter__form">
      ${field({ name: 'email', label: 'E-posta adresiniz', type: 'email', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      <button type="submit" class="btn btn--gold">Kaydol</button>
    </form>
    <p class="tiny newsletter__legal">Kaydolarak <a class="link" href="#/kvkk">aydınlatma metnini</a> okuduğunuzu kabul edersiniz. İstediğiniz zaman çıkabilirsiniz.</p>
  </div>
</section>`;

function bindNewsletter(root, { signal }) {
  const form = $('.newsletter__form', root);
  if (!form) return;
  bindForm(form, {
    signal,
    schema: { email: rules.email() },
    onSubmit() {
      mount(form, html`<div class="newsletter__done" role="status">${icon('check')}<p>Kaydınız alındı. İlk alışverişinizde sepette <button type="button" class="code" data-copy="HOSGELDIN10">HOSGELDIN10 ${icon('copy', 'icon--sm')}</button> kodunu kullanın.</p></div>`);
      $('[data-copy]', form).focus();
    },
  });
}

const template = () => html`<div class="container">
  <div class="footer__top">
    <div class="footer__brand">
      ${logo({ className: 'footer__logo' })}
      <p>Kendi atölyemizde bastığımız 3D ürünler, isme özel hediyeler, mumlar ve dekoratif parçalar.</p>
      <ul class="footer__contact">
        <li>${icon('phone', 'icon--sm')}<span>${STORE.phone}</span></li>
        <li>${icon('mail', 'icon--sm')}<span>${STORE.email}</span></li>
        <li>${icon('clock', 'icon--sm')}<span>${STORE.hours}</span></li>
      </ul>
      <div class="footer__social">
        <a class="round-btn" href="${STORE.instagram.url}" target="_blank" rel="noopener" aria-label="Instagram: ${STORE.instagram.handle}">${icon('instagram', 'icon--sm')}</a>
        <a class="round-btn" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('whatsapp', 'icon--sm')}</a>
      </div>
    </div>
    ${GROUPS.map((group) => html`<details class="footer__group" open>
      <summary><h2>${group.title}</h2>${icon('chevron-down', 'icon--sm')}</summary>
      <ul>${group.links.map(([label, path]) => html`<li><a href="#${path}">${label}</a></li>`)}</ul>
    </details>`)}
  </div>
  <div class="footer__pay">
    <p>${icon('lock', 'icon--sm')}<span>Ödeme bilgileriniz SSL ile şifrelenir, kart ödemeleri 3D Secure ile onaylanır.</span></p>
    ${cardLogos()}
  </div>
  <div class="footer__legal">
    <p>© ${new Date().getFullYear()} ${STORE.name}</p>
    <p>Bu site tanıtım sürümüdür; gerçek sipariş ve ödeme alınmaz.</p>
  </div>
</div>`;

function mountFooter(root) {
  mount(root, template());
  // Dar ekranda bağlantı grupları kapalı başlar.
  const narrow = window.matchMedia('(max-width: 43.75rem)');
  const apply = () => root.querySelectorAll('.footer__group').forEach((group) => { group.open = !narrow.matches; });
  narrow.addEventListener('change', apply);
  root.addEventListener('click', (event) => { if (event.target.closest('summary') && !narrow.matches) event.preventDefault(); });
  apply();
}

function mountFloating(root) {
  mount(root, html`
    <a class="floating__wa" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener" aria-label="WhatsApp’tan yazın">${icon('whatsapp')}</a>
    <button type="button" class="floating__top" aria-label="Sayfanın başına dön" hidden>${icon('arrow-up', 'icon--sm')}</button>`);
  const top = $('.floating__top', root);
  top.addEventListener('click', () => window.scrollTo({ top: 0, behavior: scrollStyle() }));
  let shown = false;
  window.addEventListener('scroll', () => {
    const next = window.scrollY > 900;
    if (next !== shown) { shown = next; top.hidden = !next; }
  }, { passive: true });
}
return { newsletter, bindNewsletter, mountFooter, mountFloating };
})();

// ---- components/product-card.js
const m35 = (() => {
const { attrs, cx, html } = m14;
const { $, on, scrollStyle } = m0;
const { getProduct, imagePath, unitPrice } = m12;
const { isFavorite, toggleFavorite } = m13;
const { addToCart } = m17;
const { navigate } = m1;
const { icon } = m20;
const { picture, price, rating, swatch } = m24;
const { toast } = m29;
const { openCart } = m30;
/** Ürün kartı: ızgara, liste ve yatay şerit görünümlerinin ortak parçası. */

const firstAvailable = (product) => product.variants.find((variant) => variant.stock > 0) || product.variants[0];

/** Sepete doğrudan eklenebilir mi, yoksa önce seçim ya da yazı mı gerekiyor? */
function needsChoice(product) {
  if (product.personalization?.required) return 'Kişiselleştir';
  if (product.minQuantity) return 'İncele';
  if ((product.options || []).some((option) => option.selected === null)) return 'Beden seç';
  return '';
}

const defaultOptions = (product) => Object.fromEntries((product.options || []).filter((option) => option.selected !== null).map((option) => [option.name, option.values[option.selected].label]));

function favoriteButton(product, className = 'card__fav') {
  const active = isFavorite(product.slug);
  return html`<button type="button" class="fav ${className}" data-favorite="${product.slug}" aria-pressed="${String(active)}" aria-label="${product.name}: favorilere ekle">${icon('heart')}${icon('heart-filled')}</button>`;
}

function productCard(product, { eager = false, sizes } = {}) {
  const variant = firstAvailable(product);
  const base = unitPrice(product, defaultOptions(product));
  const choice = needsChoice(product);
  const href = `#/urun/${product.slug}`;
  const colors = product.variants.filter((entry) => entry.swatch.length);
  return html`<article class="card" data-card="${product.slug}" data-variant="${variant.key}">
    <div class="card__media">
      <a class="card__link" href="${href}" tabindex="-1" aria-hidden="true">
        ${picture(`urun/${product.slug}/${variant.key}`, { className: 'card__img', eager, sizes })}
        ${product.extra.includes('2') ? html`<img class="card__img card__img--alt" src="${imagePath(product.slug, '2', true)}" width="560" height="700" alt="" loading="lazy" decoding="async">` : ''}
      </a>
      <div class="card__badges">
        ${product.discount ? html`<span class="badge badge--sale">%${product.discount}</span>` : ''}
        ${!product.inStock ? html`<span class="badge">Tükendi</span>` : product.isNew ? html`<span class="badge badge--new">Yeni</span>` : ''}
      </div>
      ${favoriteButton(product)}
      ${!product.inStock ? '' : choice
        ? html`<a class="card__action" href="${href}">${choice}</a>`
        : html`<button type="button" class="card__action" data-quick-add="${product.slug}">${icon('bag', 'icon--sm')}<span>Sepete ekle</span></button>`}
    </div>
    <div class="card__body">
      <h3 class="card__name"><a href="${href}">${product.name}</a></h3>
      <p class="card__summary">${product.summary}</p>
      ${rating(product)}
      ${price({ ...base, discount: product.discount })}
      ${colors.length > 1 ? html`<div class="card__colors">${colors.slice(0, 5).map((entry) => html`<button type="button" class="card__color" data-card-variant="${entry.key}" aria-label="${entry.label}" title="${entry.label}" ${attrs({ 'aria-pressed': String(entry.key === variant.key) })}>${swatch(entry)}</button>`)}${colors.length > 5 ? html`<span class="tiny muted">+${colors.length - 5}</span>` : ''}</div>` : ''}
    </div>
  </article>`;
}

const productGrid = (products, { className = '', eagerCount = 0, sizes } = {}) => html`<div class="${cx('grid', products.length === 4 && 'grid--four', className)}">${products.map((product, index) => productCard(product, { eager: index < eagerCount, sizes }))}</div>`;

/** Yatay kaydırmalı ürün şeridi */
function productRail(products, { id, label }) {
  return html`<div class="rail" data-rail>
    <div class="rail__track" id="${id}" tabindex="0" role="group" aria-label="${label}">${products.map((product) => productCard(product))}</div>
  </div>`;
}

function quickAdd(slug, variantKey) {
  const product = getProduct(slug);
  const result = addToCart({ slug, variant: variantKey || firstAvailable(product).key, options: defaultOptions(product) });
  if (!result.ok) { toast(result.message, { iconName: 'alert' }); return; }
  openCart({ added: result.id });
}

/** Sayfa genelinde tek kez bağlanır; kart hangi görünümde olursa olsun çalışır. */
function bindProductCards() {
  const { body } = document;
  on(body, 'click', '[data-quick-add]', (event, button) => quickAdd(button.dataset.quickAdd, button.closest('[data-card]')?.dataset.variant));

  on(body, 'click', '[data-favorite]', (event, button) => {
    const { favorite: slug } = button.dataset;
    const added = toggleFavorite(slug);
    if (added) toast('Favorilerinize eklendi.', { iconName: 'heart', action: { label: 'Favorilere git', run: () => navigate('/favoriler') } });
    else toast('Favorilerden çıkarıldı.', { iconName: 'heart', action: { label: 'Geri al', run: () => toggleFavorite(slug) } });
  });

  on(body, 'click', '[data-card-variant]', (event, button) => {
    const card = button.closest('[data-card]');
    const { cardVariant: key } = button.dataset;
    const product = getProduct(card.dataset.card);
    card.dataset.variant = key;
    const image = $('.card__img', card);
    image.srcset = `${imagePath(product.slug, key, true)} 560w, ${imagePath(product.slug, key)} 1120w`;
    image.src = imagePath(product.slug, key, true);
    card.classList.add('is-picked');
    card.querySelectorAll('[data-card-variant]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    card.querySelectorAll('a[href^="#/urun/"]').forEach((anchor) => { anchor.href = `#/urun/${product.slug}?renk=${key}`; });
    const quick = $('[data-quick-add]', card);
    if (quick) {
      const available = product.variants.find((variant) => variant.key === key).stock > 0;
      quick.disabled = !available;
      $('span', quick).textContent = available ? 'Sepete ekle' : 'Bu renk tükendi';
    }
  });

  // Karttan ürün sayfasına geçerken fotoğraf yerinden büyüyerek açılır.
  on(body, 'click', 'a[href^="#/urun/"]', (event, anchor) => {
    const image = anchor.closest('[data-card]')?.querySelector('.card__img');
    document.querySelectorAll('.is-morphing').forEach((element) => element.classList.remove('is-morphing'));
    if (!image) return;
    image.classList.add('is-morphing');
    // Ürün sayfasındaki büyük fotoğraf aynı geçiş adını taşır; aynı anda yalnızca biri kullanabilir.
    const stage = $('.gallery__stage');
    if (stage) stage.style.viewTransitionName = 'none';
  });
}

/** Favori düğmelerini depodaki duruma eşitler. */
function syncFavorites(root = document) {
  root.querySelectorAll('[data-favorite]').forEach((button) => button.setAttribute('aria-pressed', String(isFavorite(button.dataset.favorite))));
}

/** Şerit okları: başa ve sona gelince pasifleşir. */
function bindRails(root, { signal }) {
  root.querySelectorAll('[data-rail]').forEach((rail) => {
    const track = $('.rail__track', rail);
    const controls = root.querySelector(`[data-rail-controls="${track.id}"]`);
    if (!controls) return;
    const [previous, next] = controls.querySelectorAll('button');
    const update = () => {
      previous.disabled = track.scrollLeft < 8;
      next.disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 8;
      controls.hidden = track.scrollWidth <= track.clientWidth + 8;
    };
    const step = (direction) => {
      const card = track.firstElementChild.getBoundingClientRect().width;
      track.scrollBy({ left: direction * card * Math.max(1, Math.floor(track.clientWidth / card) - 1), behavior: scrollStyle() });
    };
    previous.addEventListener('click', () => step(-1), { signal });
    next.addEventListener('click', () => step(1), { signal });
    track.addEventListener('scroll', update, { signal, passive: true });
    window.addEventListener('resize', update, { signal });
    update();
  });
}

const railControls = (id, label) => html`<div class="rail-controls" data-rail-controls="${id}">
  <button type="button" class="round-btn" aria-label="${label}: önceki ürünler">${icon('arrow-left', 'icon--sm')}</button>
  <button type="button" class="round-btn" aria-label="${label}: sonraki ürünler">${icon('arrow-right', 'icon--sm')}</button>
</div>`;
return { needsChoice, defaultOptions, favoriteButton, productCard, productGrid, productRail, quickAdd, bindProductCards, syncFavorites, bindRails, railControls };
})();

// ---- views/home.js
const m36 = (() => {
const { attrs, html } = m14;
const { $, $$, mount, on } = m0;
const { formatPrice } = m11;
const { CATEGORIES, RECIPIENTS, VARIANTS } = m8;
const { STORE } = m9;
const { bestSellers, browse, countIn, featuredReviews, getProduct, imagePath, inCategory, newArrivals, onSale } = m12;
const { link } = m1;
const { icon } = m20;
const { bindRails, productCard, productGrid, productRail, railControls } = m35;
const { picture, stars, swatch } = m24;
const { FONTS, preloadPlate, renderPreview } = m27;
const { bindNewsletter, newsletter } = m34;
/** Ana sayfa */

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

async function homeView() {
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
return { homeView };
})();

// ---- data/collections.js
const m37 = (() => {
/** Kategorilerin dışında, elle seçilmiş ürün grupları. */
const COLLECTIONS = [
  {
    id: 'isik-ve-koku',
    name: 'Işık ve Koku',
    intro: 'Akşam olunca evi değiştiren küçük şeyler: mumlar, mumluklar, gece lambaları ve oda kokuları.',
    image: 'cat/dekoratif',
    products: ['orman-amberi-mum', 'damla-tealight-mumluk', 'deniz-feneri-gece-lambasi', 'sarmal-oda-kokusu', 'elmas-desenli-masa-lambasi', 'kartal-kanat-gece-lambasi', 'led-karalama-tahtasi'],
  },
  {
    id: 'anka-serisi',
    name: 'Anka Serisi',
    intro: 'Adımızı aldığımız kuşu taşıyan parçalar. Altın, siyah ve zümrüt renkleriyle birbirine yakışıyorlar.',
    image: 'cat/kisiye-ozel',
    products: ['isme-ozel-zumrut-kupa', 'anka-duvar-panosu', 'anka-masa-biblosu', 'turk-kahvesi-fincan-seti', 'orman-amberi-mum', 'pleksi-plaket', 'anilar-hediye-kutusu', 'baskili-tisort'],
  },
  {
    id: 'calisma-masasi',
    name: 'Çalışma Masası',
    intro: 'Masada her gün göreceğiniz, elinizin altında duracak şeyler.',
    image: 'cat/3d-baski',
    products: ['kapusonlu-kalemlik', 'led-karalama-tahtasi', 'kisiye-ozel-mouse-pad', 'bestas-stres-carki', 'elmas-desenli-masa-lambasi', 'anka-masa-biblosu', 'altin-cerceve', 'isme-ozel-zumrut-kupa'],
  },
];

const getCollection = (id) => COLLECTIONS.find((collection) => collection.id === id);
return { COLLECTIONS, getCollection };
})();

// ---- views/not-found.js
const m38 = (() => {
const { html } = m14;
const { bestSellers } = m12;
const { productGrid } = m35;
/** Bulunamayan adresler */

async function notFoundView() {
  return {
    name: 'not-found',
    title: 'Sayfa bulunamadı',
    html: html`<section class="section container">
      <div class="page-head">
        <h1>Bu sayfa yerinde yok</h1>
        <p>Adres değişmiş ya da ürün kaldırılmış olabilir. <a class="link" href="#/">Ana sayfaya dönün</a> ya da çok satanlara göz atın.</p>
      </div>
      <h2 class="visually-hidden">Çok satanlar</h2>
      ${productGrid(bestSellers(4))}
    </section>`,
  };
}
return { notFoundView };
})();

// ---- views/shop.js
const m39 = (() => {
const { attrs, cx, html } = m14;
const { $, $$, mount, on } = m0;
const { createStore } = m10;
const { formatPrice } = m11;
const { RULES } = m9;
const { CATEGORIES, getCategory, getSub } = m8;
const { COLLECTIONS, getCollection } = m37;
const { FACET_KEYS, POPULAR_SEARCHES, SORTS, allProducts, bestSellers, browse, countIn, facetItem, getProducts, inCategory, search } = m12;
const { link, navigate, updateQuery } = m1;
const { icon } = m20;
const { breadcrumbs, picture } = m24;
const { productCard, productGrid } = m35;
const { openOverlay } = m22;
const { rememberSearch } = m23;
const { notFoundView } = m38;
/** Mağaza, kategori, koleksiyon ve arama sonuçları. Dördü de aynı listeleme düzenini kullanır. */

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

async function categoryView({ params, query, path }) {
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

async function storeView({ query }) {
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

async function collectionView({ params, query, path }) {
  const collection = getCollection(params.id);
  if (!collection) return notFoundView({ path });
  const subs = subLinks(COLLECTIONS.map((entry) => ({ path: `/koleksiyon/${entry.id}`, label: entry.name, count: entry.products.length, current: entry === collection })));
  return shopView({
    title: collection.name, query, list: getProducts(collection.products), relevance: true,
    head: wallHead({ image: collection.image, crumbs: [{ label: 'Mağaza', path: '/magaza' }, { label: collection.name }], title: collection.name, intro: collection.intro, subs }),
  });
}

async function searchView({ query }) {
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
return { categoryView, storeView, collectionView, searchView };
})();

// ---- data/cities.js
const m40 = (() => {
/**
 * İller ve tahmini taşıma süresi (iş günü): [en az, en çok].
 * Büyükşehirlerde ilçe önerileri de bulunur; diğer illerde ilçe elle yazılır.
 */
const NEAR = [1, 2];
const MID = [2, 3];
const FAR = [2, 4];

const ZONES = [
  [NEAR, 'Ankara, Balıkesir, Bilecik, Bolu, Bursa, Çanakkale, Düzce, Edirne, Eskişehir, İstanbul, İzmir, Kırklareli, Kocaeli, Kütahya, Manisa, Sakarya, Tekirdağ, Yalova'],
  [MID, 'Adana, Afyonkarahisar, Aksaray, Amasya, Antalya, Aydın, Bartın, Burdur, Çankırı, Çorum, Denizli, Giresun, Isparta, Karabük, Karaman, Kastamonu, Kayseri, Kırıkkale, Kırşehir, Konya, Mersin, Muğla, Nevşehir, Niğde, Ordu, Osmaniye, Samsun, Sinop, Sivas, Tokat, Trabzon, Uşak, Yozgat, Zonguldak'],
  [FAR, 'Adıyaman, Ağrı, Ardahan, Artvin, Batman, Bayburt, Bingöl, Bitlis, Diyarbakır, Elazığ, Erzincan, Erzurum, Gaziantep, Gümüşhane, Hakkâri, Hatay, Iğdır, Kahramanmaraş, Kars, Kilis, Malatya, Mardin, Muş, Rize, Siirt, Şanlıurfa, Şırnak, Tunceli, Van'],
];

const CITIES = ZONES
  .flatMap(([days, names]) => names.split(', ').map((name) => ({ name, days })))
  .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

const cityIndex = new Map(CITIES.map((city) => [city.name, city]));
const getCity = (name) => cityIndex.get(name);

const DISTRICTS = {
  İstanbul: 'Adalar, Arnavutköy, Ataşehir, Avcılar, Bağcılar, Bahçelievler, Bakırköy, Başakşehir, Bayrampaşa, Beşiktaş, Beykoz, Beylikdüzü, Beyoğlu, Büyükçekmece, Çatalca, Çekmeköy, Esenler, Esenyurt, Eyüpsultan, Fatih, Gaziosmanpaşa, Güngören, Kadıköy, Kâğıthane, Kartal, Küçükçekmece, Maltepe, Pendik, Sancaktepe, Sarıyer, Silivri, Sultanbeyli, Sultangazi, Şile, Şişli, Tuzla, Ümraniye, Üsküdar, Zeytinburnu'.split(', '),
  Ankara: 'Akyurt, Altındağ, Ayaş, Balâ, Beypazarı, Çamlıdere, Çankaya, Çubuk, Elmadağ, Etimesgut, Evren, Gölbaşı, Güdül, Haymana, Kahramankazan, Kalecik, Keçiören, Kızılcahamam, Mamak, Nallıhan, Polatlı, Pursaklar, Sincan, Şereflikoçhisar, Yenimahalle'.split(', '),
  İzmir: 'Aliağa, Balçova, Bayındır, Bayraklı, Bergama, Beydağ, Bornova, Buca, Çeşme, Çiğli, Dikili, Foça, Gaziemir, Güzelbahçe, Karabağlar, Karaburun, Karşıyaka, Kemalpaşa, Kınık, Kiraz, Konak, Menderes, Menemen, Narlıdere, Ödemiş, Seferihisar, Selçuk, Tire, Torbalı, Urla'.split(', '),
  Bursa: 'Büyükorhan, Gemlik, Gürsu, Harmancık, İnegöl, İznik, Karacabey, Keles, Kestel, Mudanya, Mustafakemalpaşa, Nilüfer, Orhaneli, Orhangazi, Osmangazi, Yenişehir, Yıldırım'.split(', '),
  Antalya: 'Akseki, Aksu, Alanya, Demre, Döşemealtı, Elmalı, Finike, Gazipaşa, Gündoğmuş, İbradı, Kaş, Kemer, Kepez, Konyaaltı, Korkuteli, Kumluca, Manavgat, Muratpaşa, Serik'.split(', '),
};
return { CITIES, getCity, DISTRICTS };
})();

// ---- services/orders.js
const m41 = (() => {
const { createStore } = m10;
const { addBusinessDays } = m11;
const { RULES, SHIPPING_METHODS } = m9;
const { getCity } = m40;
const { DEMO_ADDRESSES, DEMO_ORDERS, DEMO_USER } = m18;
const { addToCart, cartTotals, clearCart, shippingPrice } = m17;
const { getProduct, unitPrice } = m12;
const { currentUser } = m19;
/** Sipariş simülasyonu. Hiçbir ödeme alınmaz, kart bilgisi bu katmana hiç ulaşmaz. */

const store = createStore('orders', []);

const ORDER_STEPS = [
  { id: 'alindi', name: 'Sipariş alındı' },
  { id: 'hazirlaniyor', name: 'Hazırlanıyor' },
  { id: 'kargoda', name: 'Kargoda' },
  { id: 'teslim-edildi', name: 'Teslim edildi' },
];

const STATUS_LABELS = {
  'odeme-bekliyor': 'Ödeme bekleniyor',
  alindi: 'Sipariş alındı',
  hazirlaniyor: 'Hazırlanıyor',
  kargoda: 'Kargoda',
  'teslim-edildi': 'Teslim edildi',
  iptal: 'İptal edildi',
  iade: 'İade talebi alındı',
};

function makeDays(lines) {
  return Math.max(1, ...lines.map((line) => (line.product || getProduct(line.slug))?.makeDays || 1));
}

/** Hazırlık + taşıma süresine göre tahmini teslim aralığı */
function deliveryWindow({ prepare, city, shipping = 'standart', from = new Date() }) {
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
function placeOrder({ contact, address, invoice, shipping, payment, installments = 1, note = '' }) {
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
function listOrders() {
  const user = currentUser();
  if (!user) return [];
  const own = store.get().filter((order) => order.userId === user.id);
  const known = new Set(own.map((order) => order.no));
  const samples = user.id === DEMO_USER.id ? demoOrders().filter((order) => !known.has(order.no)) : [];
  return [...own, ...samples].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function getOrder(no) {
  return listOrders().find((order) => order.no === no) || store.get().find((order) => order.no === no && order.userId === 'misafir') || null;
}

/** Üye olmadan sipariş takibi: numara ve e-posta birlikte tutmalı. */
function findOrder(no, email) {
  const wanted = String(no).trim().toLocaleUpperCase('en-US');
  const address = String(email).trim().toLowerCase();
  const all = [...store.get(), ...demoOrders()];
  return all.find((order) => order.no === wanted && order.contact.email.toLowerCase() === address) || null;
}

function setOrderStatus(no, status, extra = {}) {
  const order = getOrder(no);
  if (!order) return;
  const next = { ...order, ...extra, status };
  store.set((list) => (list.some((entry) => entry.no === no) ? list.map((entry) => (entry.no === no ? next : entry)) : [next, ...list]));
}

/** Aynı ürünleri, varsa kişiselleştirmesiyle birlikte yeniden sepete ekler. */
function reorder(order) {
  const added = [];
  const missing = [];
  order.items.forEach((item) => {
    const result = addToCart(item);
    if (result.ok) added.push(result.id); else missing.push(item.name);
  });
  return { added, missing };
}

/** Örnek kargo takip numarası */
const trackingNo = (order) => `7300${order.no.replace(/\D/g, '')}18`;

const canCancel = (order) => ['odeme-bekliyor', 'alindi'].includes(order.status);
const canReturn = (order) => order.status === 'teslim-edildi' && Date.now() - new Date(order.createdAt).getTime() < 60 * 864e5;
return { ORDER_STEPS, STATUS_LABELS, makeDays, deliveryWindow, placeOrder, listOrders, getOrder, findOrder, setOrderStatus, reorder, trackingNo, canCancel, canReturn };
})();

// ---- components/product-dialogs.js
const m42 = (() => {
const { html } = m14;
const { $ } = m0;
const { rules } = m32;
const { addReview } = m12;
const { addAlert } = m13;
const { currentUser } = m19;
const { bindForm, field, setFieldError } = m33;
const { closeOverlay, openOverlay } = m22;
const { toast } = m29;
/** Ürün sayfasından açılan pencereler: haber ver, yorum yaz, beden tablosu. */

function openAlertForm({ product, variant, type, onDone }) {
  const stock = type === 'stock';
  const name = variant.swatch.length ? `${product.name} (${variant.label})` : product.name;
  const { body } = openOverlay({
    title: stock ? 'Gelince haber verelim' : 'Fiyatı düşünce haber verelim', side: 'center', initialFocus: 'input',
    content: html`<form class="stack">
      <p class="muted">${name} ${stock ? 'yeniden stoğa girdiğinde' : 'indirime girdiğinde'} size tek bir e-posta göndereceğiz.</p>
      ${field({ name: 'email', label: 'E-posta adresiniz', type: 'email', value: currentUser()?.email || '', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      <button type="submit" class="btn btn--block">Haber ver</button>
    </form>`,
  });
  bindForm($('form', body), {
    schema: { email: [rules.required('E-posta adresinizi yazın.'), rules.email()] },
    onSubmit({ email }) {
      addAlert({ slug: product.slug, variant: variant.key, email, type });
      closeOverlay();
      onDone();
      toast(stock ? 'Stoğa girdiğinde haber vereceğiz.' : 'Fiyatı düştüğünde haber vereceğiz.', { iconName: 'bell' });
    },
  });
}

const SCORE_TEXT = ['', 'Hiç beğenmedim', 'Beğenmedim', 'Fena değil', 'Beğendim', 'Çok beğendim'];

function openReviewForm({ product, onDone }) {
  const user = currentUser();
  const { body } = openOverlay({
    title: 'Yorum yazın', side: 'center',
    content: html`<form class="stack">
      <p class="muted">${product.name}</p>
      <fieldset class="score" data-field="rating">
        <legend class="field__label">Puanınız</legend>
        <div class="score__stars">${[5, 4, 3, 2, 1].map((value) => html`<input class="visually-hidden" type="radio" name="rating" value="${value}" id="score-${value}"><label for="score-${value}" title="${SCORE_TEXT[value]}"><span class="visually-hidden">${value} yıldız, ${SCORE_TEXT[value]}</span></label>`)}</div>
        <p class="field__note"></p>
      </fieldset>
      ${field({ name: 'author', label: 'Görünecek adınız', value: user ? `${user.firstName} ${user.lastName[0]}.` : '', extra: { maxlength: 30, autocomplete: 'given-name' } })}
      ${field({ name: 'text', label: 'Yorumunuz', type: 'textarea', hint: 'Ürünün size nasıl geldiğini, beklentinizi karşılayıp karşılamadığını yazabilirsiniz.', extra: { maxlength: 600 } })}
      <button type="submit" class="btn btn--block">Yorumu gönder</button>
    </form>`,
  });
  const form = $('form', body);
  form.addEventListener('change', (event) => {
    if (event.target.name === 'rating') { setFieldError(form, 'rating'); $('[data-field="rating"] .field__note', form).textContent = SCORE_TEXT[event.target.value]; }
  });
  bindForm(form, {
    schema: {
      rating: [rules.required('Kaç yıldız verdiğinizi seçin.')],
      author: [rules.required('Adınızı ya da baş harflerinizi yazın.')],
      text: [rules.required('Birkaç kelime yazın.'), rules.minLength(10, 'Biraz daha ayrıntı verin (en az 10 karakter).')],
    },
    onSubmit({ rating, author, text }) {
      addReview({ slug: product.slug, author: author.trim(), rating: Number(rating), text: text.trim() });
      closeOverlay();
      onDone();
      toast('Yorumunuz eklendi. Teşekkürler.');
    },
  });
}

const SIZES = [['S', '48', '70'], ['M', '51', '72'], ['L', '54', '74'], ['XL', '57', '76'], ['XXL', '60', '78']];

function openSizeGuide() {
  openOverlay({
    title: 'Beden tablosu', side: 'center',
    content: html`<p class="muted">Evdeki bir tişörtü düz zemine serip ölçün ve en yakın bedeni seçin.</p>
      <table class="table"><thead><tr><th scope="col">Beden</th><th scope="col">Göğüs (cm)</th><th scope="col">Boy (cm)</th></tr></thead>
      <tbody>${SIZES.map(([size, chest, length]) => html`<tr><th scope="row">${size}</th><td>${chest}</td><td>${length}</td></tr>`)}</tbody></table>
      <p class="small muted">Göğüs ölçüsü koltuk altından koltuk altına alınır. Elde dikimden dolayı 1–2 cm fark olabilir.</p>`,
  });
}
return { openAlertForm, openReviewForm, openSizeGuide };
})();

// ---- components/lightbox.js
const m43 = (() => {
const { attrs, html } = m14;
const { $, $$, bindSlides } = m0;
const { icon } = m20;
const { openOverlay } = m22;
/** Tam ekran fotoğraf görüntüleyici: ok tuşları, kaydırma ve iki parmakla yakınlaştırma. */

function openLightbox({ title, items, index = 0 }) {
  const overlay = openOverlay({
    title, side: 'full', className: 'lightbox', hideTitle: true,
    content: html`<div class="lightbox__track" data-track>
        ${items.map((item) => html`<figure class="lightbox__item">${item.canvas ? html`<canvas width="${item.canvas.width}" height="${item.canvas.height}" role="img" aria-label="Tasarımınızın önizlemesi"></canvas>` : html`<img src="${item.src}" alt="${item.alt}" width="1120" height="1400">`}</figure>`)}
      </div>
      ${items.length > 1 ? html`<button type="button" class="round-btn lightbox__prev" data-step="-1" aria-label="Önceki fotoğraf">${icon('arrow-left')}</button>
      <button type="button" class="round-btn lightbox__next" data-step="1" aria-label="Sonraki fotoğraf">${icon('arrow-right')}</button>
      <div class="lightbox__dots" role="group" aria-label="Fotoğraflar">${items.map((item, order) => html`<button type="button" data-go="${order}" aria-label="${order + 1}. fotoğraf" ${attrs({ 'aria-current': order === index ? 'true' : null })}></button>`)}</div>` : ''}`,
  });
  const { body, element } = overlay;
  const track = $('[data-track]', body);

  // Canlı önizleme tuvali olduğu gibi kopyalanır.
  items.forEach((item, order) => { if (item.canvas) $('canvas', track.children[order]).getContext('2d').drawImage(item.canvas, 0, 0); });

  const sync = (now) => {
    $$('[data-go]', body).forEach((dot) => { if (Number(dot.dataset.go) === now) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
    $$('[data-step]', body).forEach((button) => { button.disabled = button.dataset.step === '-1' ? now === 0 : now === items.length - 1; });
  };
  const slides = bindSlides(track, { count: items.length, onChange: sync });
  slides.go(index, 'instant');
  sync(index);
  element.addEventListener('keydown', (event) => { if (event.key === 'ArrowRight') slides.step(1); if (event.key === 'ArrowLeft') slides.step(-1); });
  body.addEventListener('click', (event) => {
    const step = event.target.closest('[data-step]');
    const dot = event.target.closest('[data-go]');
    if (step) slides.step(Number(step.dataset.step));
    else if (dot) slides.go(Number(dot.dataset.go));
    else if (event.target.closest('.lightbox__item') && !event.target.closest('img, canvas')) overlay.close();
  });
}
return { openLightbox };
})();

// ---- components/personalizer.js
const m44 = (() => {
const { attrs, html } = m14;
const { $, $$, on, scrollStyle } = m0;
const { FONTS, getFont } = m27;
const { icon } = m20;
/**
 * Kişiselleştirme alanları: isim, çok satırlı yazı ve fotoğraf.
 * Fotoğraf tarayıcıda küçültülür ve yalnızca bu cihazda saklanır; hiçbir sunucuya gönderilmez.
 */

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 20 * 1024 * 1024;

const textField = ({ id, label, value = '', placeholder = '', max, className = '' }) => html`<div class="field ${className}" data-field="p-${id}">
  <label for="p-${id}">${label}</label>
  <input id="p-${id}" type="text" value="${value}" ${attrs({ maxlength: max, placeholder, autocomplete: 'off', spellcheck: 'false', 'data-text': id, 'aria-describedby': `p-${id}-note` })}>
  <p class="field__note" id="p-${id}-note"></p>
</div>`;

const fontChips = (selected) => html`<div class="personalizer__fonts" role="group" aria-label="Yazı tipi">
  ${FONTS.map((font) => html`<button type="button" class="chip" data-font="${font.id}" aria-pressed="${String(font.id === selected)}" style="font-family:'${font.family}'">${font.name}</button>`)}
</div>`;

const slider = (name, label, min, max, value) => html`<label class="slider"><span>${label}</span><input type="range" data-adjust="${name}" min="${min}" max="${max}" step="0.01" value="${value}"></label>`;

const photoField = (setup, adjustable) => html`<div class="field" data-field="photo">
  <span class="field__label" id="p-photo-label">${setup.label}</span>
  <label class="upload" data-drop>
    <input class="visually-hidden" type="file" accept="${TYPES.join(',')}" data-photo aria-labelledby="p-photo-label">
    ${icon('image')}
    <span><strong>Dosya seçin</strong> ya da buraya sürükleyin</span>
    <span class="tiny muted">JPG ya da PNG</span>
  </label>
  <div class="upload-done" data-photo-done hidden>
    <img alt="" data-photo-thumb width="72" height="72">
    <p><strong data-photo-name></strong><button type="button" class="text-btn" data-photo-change>Değiştir</button> <button type="button" class="text-btn" data-photo-remove>Kaldır</button></p>
    ${adjustable ? html`<div class="upload-adjust">${slider('zoom', 'Yakınlaştır', 1, 2.5, 1)}${slider('dx', 'Sağa sola', -1, 1, 0)}${slider('dy', 'Yukarı aşağı', -1, 1, 0)}</div>` : ''}
  </div>
  <p class="field__note" data-photo-note>Fotoğrafınız bu tarayıcıdan dışarı çıkmaz.</p>
</div>`;

/** @param {object} lead alanların üstünde gösterilecek içerik (telefondaki canlı önizleme) */
function personalizer(product, initial = {}, lead = '') {
  const setup = product.personalization;
  if (!setup) return '';
  const font = getFont(initial.font).id;
  let body;
  if (setup.type === 'name' || setup.type === 'text') {
    body = html`${textField({ id: 'text', label: setup.label, value: initial.text, placeholder: setup.placeholder, max: setup.max })}${setup.fonts ? fontChips(font) : ''}`;
  } else if (setup.fields) {
    const sample = setup.type === 'plate';
    body = html`<div class="personalizer__lines">${setup.fields.map((field) => textField({ id: field.id, label: field.label, max: field.max, value: sample ? '' : field.value, placeholder: sample ? `Örn. ${field.value}` : '' }))}</div>`;
  } else {
    body = html`${photoField(setup, setup.type === 'photo')}${setup.textLabel ? textField({ id: 'text', label: setup.textLabel, placeholder: setup.placeholder, max: setup.max }) : ''}${setup.fonts ? fontChips(font) : ''}`;
  }
  return html`<fieldset class="personalizer" data-personalizer><legend class="visually-hidden">Kişiselleştirme</legend>${lead}${body}</fieldset>`;
}

/** Dosyayı okur, uzun kenarı `limit` piksele indirir. Saydam logolar beyaz zemine oturtulur. */
async function readPhoto(file, limit) {
  if (!TYPES.includes(file.type)) throw new Error('Bu dosya türünü açamıyoruz. JPG ya da PNG seçin.');
  if (file.size > MAX_BYTES) throw new Error('Dosya 20 MB’den büyük. Daha küçük bir fotoğraf seçin.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.82), small: Math.min(image.naturalWidth, image.naturalHeight) < 700 };
  } catch {
    throw new Error('Dosya açılamadı. Başka bir fotoğraf deneyin.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * @returns {{ read: () => object | null | false }} geçerli tasarım; boşsa null, eksikse false
 */
function bindPersonalizer(root, { product, signal, initial = {}, onChange }) {
  const setup = product.personalization;
  const box = $('[data-personalizer]', root);
  if (!setup || !box) return { read: () => null };

  const state = { font: getFont(initial.font).id, photo: null, photoName: '', adjust: { zoom: 1, dx: 0, dy: 0 } };
  const texts = $$('[data-text]', box);
  const value = (id) => $(`[data-text="${id}"]`, box)?.value.trim() || '';

  function design() {
    if (setup.fields) {
      const lines = setup.fields.map((field) => value(field.id));
      return lines.some(Boolean) ? { lines } : null;
    }
    const text = value('text');
    if (!text && !state.photo) return null;
    const custom = {};
    if (text) custom.text = text;
    if (setup.fonts && text) { custom.font = state.font; custom.fontName = getFont(state.font).name; }
    if (state.photo) { custom.photo = state.photo; custom.photoName = state.photoName; if (setup.type === 'photo') custom.adjust = { ...state.adjust }; }
    return custom;
  }
  const changed = (reveal = true) => onChange(design(), { reveal });

  const setNote = (id, message, isError) => {
    const wrap = $(`[data-field="${id}"]`, box);
    const note = $('.field__note', wrap);
    note.textContent = message;
    wrap.classList.toggle('has-error', isError);
    $('input', wrap).toggleAttribute('aria-invalid', isError);
  };
  const countLeft = (input) => {
    const left = input.maxLength - input.value.length;
    setNote(`p-${input.dataset.text}`, input.value && left <= 5 ? (left ? `${left} karakter kaldı` : 'En fazla bu kadar sığıyor') : '', false);
  };

  on(box, 'input', '[data-text]', (event, input) => { countLeft(input); changed(); }, { signal });
  on(box, 'click', '[data-font]', (event, button) => {
    state.font = button.dataset.font;
    $$('[data-font]', box).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    changed();
  }, { signal });
  on(box, 'input', '[data-adjust]', (event, input) => { state.adjust[input.dataset.adjust] = Number(input.value); changed(); }, { signal });

  const fileInput = $('[data-photo]', box);
  if (fileInput) {
    const drop = $('[data-drop]', box);
    const done = $('[data-photo-done]', box);
    const hint = $('[data-photo-note]', box).textContent;
    const show = () => {
      drop.hidden = Boolean(state.photo);
      done.hidden = !state.photo;
      if (state.photo) { $('[data-photo-thumb]', box).src = state.photo; $('[data-photo-name]', box).textContent = state.photoName; }
    };
    const accept = async (file) => {
      if (!file) return;
      try {
        const { data, small } = await readPhoto(file, setup.type === 'photo' ? 800 : 480);
        state.photo = data;
        state.photoName = file.name;
        state.adjust = { zoom: 1, dx: 0, dy: 0 };
        $$('[data-adjust]', box).forEach((input) => { input.value = state.adjust[input.dataset.adjust]; });
        setNote('photo', small ? 'Bu fotoğraf küçük, baskıda biraz bulanık çıkabilir.' : hint, false);
        show();
        changed();
      } catch (error) {
        setNote('photo', error.message, true);
      }
    };
    fileInput.addEventListener('change', () => { accept(fileInput.files[0]); fileInput.value = ''; }, { signal });
    ['dragover', 'dragleave', 'drop'].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle('is-over', type === 'dragover');
      if (type === 'drop') accept(event.dataTransfer.files[0]);
    }, { signal }));
    on(box, 'click', '[data-photo-change]', () => fileInput.click(), { signal });
    on(box, 'click', '[data-photo-remove]', () => { state.photo = null; state.photoName = ''; setNote('photo', hint, false); show(); changed(); fileInput.focus(); }, { signal });
  }

  texts.forEach(countLeft);
  if (design()) changed(false);

  return {
    read() {
      const custom = design();
      const fail = (id, message) => {
        setNote(id, message, true);
        const input = $(`[data-field="${id}"] input`, box);
        input.closest('.field').scrollIntoView({ block: 'center', behavior: scrollStyle() });
        input.focus({ preventScroll: true });
        return false;
      };
      if (!setup.required) return custom;
      if (setup.fields) {
        const { id } = setup.fields[setup.type === 'plaque' ? 1 : 0];
        if (!value(id)) return fail(`p-${id}`, setup.type === 'plate' ? 'Plakayı yazın.' : 'Büyük satırı boş bırakmayın.');
      } else if (setup.type === 'photo' || setup.type === 'upload') {
        if (!state.photo) return fail('photo', 'Devam etmek için bir dosya seçin.');
      } else if (!value('text')) return fail('p-text', 'Üzerine yazılacak yazıyı girin.');
      return custom;
    },
  };
}
return { personalizer, bindPersonalizer };
})();

// ---- views/product.js
const m45 = (() => {
const { attrs, cx, html } = m14;
const { $, $$, bindSlides, mount, on, scrollStyle } = m0;
const { formatArrival, formatDate, formatPrice, formatRating } = m11;
const { INSTALLMENTS, PAYMENT_METHODS, RULES, SHIPPING_METHODS, STORE } = m9;
const { CITIES } = m40;
const { getVariant } = m8;
const { createStore } = m10;
const { boughtTogether, getProduct, getReviews, imagePath, maxQuantity, minQuantity, related, unitPrice } = m12;
const { addToCart } = m17;
const { addRecent, hasAlert, recentProducts, removeAlert } = m13;
const { deliveryWindow } = m41;
const { productMessage, shareLinks, whatsappLink } = m25;
const { updateQuery } = m1;
const { icon, cardLogos } = m20;
const { accordion, bindQuantity, breadcrumbs, picture, price, quantity, rating, stars, swatch } = m24;
const { bindRails, defaultOptions, favoriteButton, productGrid, productRail, railControls } = m35;
const { hasPreview, renderPreview } = m27;
const { openCart } = m30;
const { toast } = m29;
const { openAlertForm, openReviewForm, openSizeGuide } = m42;
const { openLightbox } = m43;
const { bindPersonalizer, personalizer } = m44;
const { notFoundView } = m38;
/** Ürün detay sayfası */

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

async function productView({ params, query, path }) {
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
return { productView };
})();

// ---- views/cart.js
const m46 = (() => {
const { attrs, html } = m14;
const { $, mount, on } = m0;
const { formatPrice } = m11;
const { RULES } = m9;
const { applyCoupon, cartLines, cartTotals, removeCoupon, removeLine, restoreLine, setGift, setQuantity, subscribeCart } = m17;
const { publicCoupons } = m16;
const { isFavorite, toggleFavorite } = m13;
const { bestSellers, related } = m12;
const { refresh } = m1;
const { cardLogos, icon } = m20;
const { bindQuantity, emptyState } = m24;
const { cartLine, shippingProgress, totalRows } = m28;
const { bindRails, productGrid, productRail, railControls } = m35;
const { paintPreviews } = m27;
const { checkbox } = m33;
const { toast } = m29;
/** Sepet sayfası */

const NOTE_LIMIT = 160;

function couponBox(totals, { message = '', code = '' } = {}) {
  if (totals.coupon) {
    return html`<div class="coupon coupon--on">${icon('tag', 'icon--sm')}<p><strong>${totals.coupon.code}</strong>${totals.coupon.title}</p><button type="button" class="text-btn" data-remove-coupon>Kaldır</button></div>`;
  }
  const problem = message || totals.couponProblem;
  const value = code || totals.couponCode;
  return html`<form class="coupon-form" data-coupon-form novalidate>
      <div class="field ${problem ? 'has-error' : ''}" data-field="coupon">
        <label for="coupon-code">Kupon kodu</label>
        <span class="coupon-form__row"><input id="coupon-code" name="coupon" value="${value}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="coupon-note"><button type="submit" class="btn btn--outline">Uygula</button></span>
        <p class="field__note" id="coupon-note" role="status">${problem}</p>
      </div>
    </form>
    <details class="coupon-list"><summary>Kullanabileceğiniz kuponlar</summary>
      <ul>${publicCoupons().map((coupon) => html`<li><button type="button" class="code" data-use-coupon="${coupon.code}">${coupon.code}</button><span>${coupon.title}</span></li>`)}</ul>
    </details>`;
}

const summary = (totals, coupon) => html`
  <h2 class="summary__title">Sipariş özeti</h2>
  ${shippingProgress(totals)}
  ${couponBox(totals, coupon)}
  ${totalRows(totals)}
  <a class="btn btn--block" href="#/odeme">Ödemeye geç</a>
  <a class="btn btn--outline btn--block summary__back" href="#/magaza">Alışverişe devam et</a>
  <p class="summary__secure">${icon('lock', 'icon--sm')}Ödeme bilgileriniz şifrelenir.</p>
  ${cardLogos()}`;

const lineList = (totals) => html`<ul class="lines">${totals.lines.map((line) => cartLine(line))}</ul>`;

const giftBox = ({ gift }) => html`<div class="gift">
  ${icon('gift')}
  <div>
    ${checkbox({ name: 'wrap', label: html`<strong>Hediye paketi olsun</strong> (${formatPrice(RULES.giftWrapPrice)}). Zümrüt kutu, altın kurdele. Pakete fiyat bilgisi koymuyoruz.`, checked: gift.wrap })}
    <div class="field" data-gift-note ${attrs({ hidden: !gift.wrap })}>
      <label for="gift-note">Karta yazılacak not <span class="field__optional">(isteğe bağlı)</span></label>
      <textarea id="gift-note" rows="3" maxlength="${NOTE_LIMIT}" placeholder="Örn. İyi ki doğdun, iyi ki varsın.">${gift.note}</textarea>
    </div>
  </div>
</div>`;

const emptyPage = () => html`<section class="container section">
  <h1 class="visually-hidden">Sepetim</h1>
  ${emptyState({ iconName: 'bag', title: 'Sepetiniz boş', text: 'Beğendiğiniz ürünleri sepete ekleyin; bu tarayıcıda sizin için saklarız.', action: { path: '/magaza', label: 'Ürünlere bak' } })}
  <div class="section-head"><h2>Çok satanlar</h2></div>
  ${productGrid(bestSellers(4))}
</section>`;

function suggestions(lines) {
  const inCart = new Set(lines.map((line) => line.slug));
  const list = related(lines[0].product, 14).filter((product) => !inCart.has(product.slug)).slice(0, 8);
  return html`<section class="section section--tight container" aria-labelledby="also-title">
    <div class="section-head"><h2 id="also-title">Yanına yakışanlar</h2>${railControls('also', 'Yanına yakışanlar')}</div>
    ${productRail(list, { id: 'also', label: 'Yanına yakışanlar' })}
  </section>`;
}

async function cartView() {
  const totals = cartTotals();
  if (!totals.lines.length) return { name: 'cart', title: 'Sepetim', html: emptyPage(), mount: watchEmptyCart };
  return {
    name: 'cart',
    title: 'Sepetim',
    html: html`<div class="container cart">
        <div class="page-head"><h1>Sepetim</h1><p data-cart-total-count>${totals.count} ürün</p></div>
        <div class="cart__layout">
          <div>
            <h2 class="visually-hidden">Sepetteki ürünler</h2>
            <div data-lines>${lineList(totals)}</div>
            ${giftBox(totals)}
          </div>
          <aside class="summary" aria-label="Sipariş özeti" data-summary>${summary(totals)}</aside>
        </div>
      </div>
      ${suggestions(totals.lines)}`,
    mount: mountCart,
  };
}

/** Boş ekrandayken ürün gelirse (geri al, çok satanlar, başka sekme) dolu sepete geçilir. */
function watchEmptyCart(root, { signal }) {
  subscribeCart(() => { if (cartLines().length) refresh(); }, { signal });
}

function mountCart(root, { signal }) {
  const lines = $('[data-lines]', root);
  const side = $('[data-summary]', root);
  bindRails(root, { signal });
  const paint = () => paintPreviews(lines, (id) => cartLines().find((line) => line.id === id));
  paint();

  subscribeCart(() => {
    const totals = cartTotals();
    if (!totals.lines.length) {
      refresh().then(() => $('.empty .btn', root)?.focus({ preventScroll: true }));
      return;
    }
    // Odak, yeniden çizilen satırda aynı düğmede kalır.
    const { activeElement } = document;
    const id = lines.contains(activeElement) ? activeElement.closest('[data-line]')?.dataset.line : '';
    const step = activeElement?.dataset?.step;
    mount(lines, lineList(totals));
    paint();
    if (id) ($(`[data-line="${id}"] [data-step="${step}"]:not(:disabled)`, lines) || $(`[data-line="${id}"] input`, lines))?.focus({ preventScroll: true });
    if (!side.contains(activeElement) || !activeElement.matches('input')) mount(side, summary(totals));
    $('[data-cart-total-count]', root).textContent = `${totals.count} ürün`;
  }, { signal });

  bindQuantity(lines, (value, box) => setQuantity(box.closest('[data-line]').dataset.line, value), { signal });

  on(root, 'click', '[data-remove]', (event, button) => {
    const removed = removeLine(button.dataset.remove);
    toast('Ürün sepetten silindi.', { iconName: 'trash', action: { label: 'Geri al', run: () => restoreLine(removed) } });
  }, { signal });

  on(root, 'click', '[data-move-favorite]', (event, button) => {
    const line = cartLines().find((item) => item.id === button.dataset.moveFavorite);
    if (!isFavorite(line.slug)) toggleFavorite(line.slug);
    const removed = removeLine(line.id);
    toast('Ürün favorilerinize taşındı.', { iconName: 'heart', action: { label: 'Geri al', run: () => restoreLine(removed) } });
  }, { signal });

  const useCoupon = (code) => {
    const result = applyCoupon(code);
    mount(side, summary(cartTotals(), result.ok ? {} : { message: result.message, code }));
    if (result.ok) { toast(result.message, { iconName: 'tag' }); $('[data-remove-coupon]', side).focus(); } else $('#coupon-code', side).focus();
  };
  on(side, 'submit', '[data-coupon-form]', (event, form) => { event.preventDefault(); useCoupon(form.coupon.value); }, { signal });
  on(side, 'click', '[data-use-coupon]', (event, button) => useCoupon(button.dataset.useCoupon), { signal });
  on(side, 'click', '[data-remove-coupon]', () => { removeCoupon(); $('#coupon-code', side).focus(); }, { signal });

  const wrap = $('[name="wrap"]', root);
  wrap.addEventListener('change', () => { $('[data-gift-note]', root).hidden = !wrap.checked; setGift({ wrap: wrap.checked }); }, { signal });
  $('#gift-note', root).addEventListener('change', (event) => setGift({ note: event.target.value.trim() }), { signal });
}
return { cartView };
})();

// ---- components/address-form.js
const m47 = (() => {
const { html } = m14;
const { $, on } = m0;
const { rules } = m32;
const { CITIES, DISTRICTS } = m40;
const { field } = m33;
/** Adres alanları: ödeme sayfası ve hesabım bölümü aynı formu kullanır. */

let counter = 0;

/** `prefix`, aynı sayfada iki adres formu (teslimat ve fatura) olabilsin diye kullanılır. */
function addressFields(address = {}, { prefix = '', person = true } = {}) {
  counter += 1;
  const listId = `districts-${counter}`;
  const name = (key) => `${prefix}${key}`;
  return html`
    ${person ? html`
      ${field({ name: name('name'), label: 'Ad soyad', value: address.name || '', extra: { autocomplete: 'name' } })}
      ${field({ name: name('phone'), label: 'Cep telefonu', type: 'tel', value: address.phone || '', extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}` : ''}
    ${field({ name: name('city'), label: 'İl', type: 'select', value: address.city || '', options: [{ value: '', label: 'İl seçin' }, ...CITIES.map((city) => ({ value: city.name, label: city.name }))], extra: { autocomplete: 'address-level1', 'data-city-for': listId } })}
    <div>${field({ name: name('district'), label: 'İlçe', value: address.district || '', extra: { autocomplete: 'address-level2', list: listId } })}
      <datalist id="${listId}">${(DISTRICTS[address.city] || []).map((district) => html`<option value="${district}"></option>`)}</datalist></div>
    ${field({ name: name('line'), label: 'Açık adres', type: 'textarea', rows: 3, className: 'field--wide', value: address.line || '', hint: 'Mahalle, cadde ya da sokak, bina ve daire numarası', extra: { autocomplete: 'street-address', maxlength: 240 } })}
    ${field({ name: name('zip'), label: 'Posta kodu', optional: true, value: address.zip || '', extra: { autocomplete: 'postal-code', inputmode: 'numeric', maxlength: 5 } })}`;
}

const addressSchema = ({ prefix = '', person = true } = {}) => ({
  ...(person ? {
    [`${prefix}name`]: [rules.required('Teslim alacak kişinin adını ve soyadını yazın.'), (value) => (value.trim().includes(' ') ? '' : 'Soyadı da ekleyin.')],
    [`${prefix}phone`]: [rules.required('Kargo görevlisinin arayabileceği bir numara yazın.'), rules.phone()],
  } : {}),
  [`${prefix}city`]: [rules.required('İl seçin.')],
  [`${prefix}district`]: [rules.required('İlçeyi yazın.')],
  [`${prefix}line`]: [rules.required('Açık adresi yazın.'), rules.minLength(12, 'Mahalle, sokak ve bina numarasını ekleyin.')],
});

function readAddress(values, { prefix = '', person = true } = {}) {
  const pick = (key) => String(values[prefix + key] ?? '').trim();
  return { ...(person ? { name: pick('name'), phone: pick('phone') } : {}), city: pick('city'), district: pick('district'), line: pick('line'), zip: pick('zip') };
}

/** İl değişince ilçe önerilerini yeniler. */
function bindAddressFields(root, { signal, onCity } = {}) {
  on(root, 'change', '[data-city-for]', (event, select) => {
    $(`#${select.dataset.cityFor}`, root).innerHTML = (DISTRICTS[select.value] || []).map((district) => `<option value="${district}"></option>`).join('');
    onCity?.(select.value, select);
  }, { signal });
}

const formatAddress = (address) => html`${address.name ? html`<strong>${address.name}</strong><br>` : ''}${address.line}<br>${address.zip ? `${address.zip} ` : ''}${address.district}, ${address.city}${address.phone ? html`<br>${address.phone}` : ''}`;
return { addressFields, addressSchema, readAddress, bindAddressFields, formatAddress };
})();

// ---- data/policies.js
const m48 = (() => {
const { formatPriceShort } = m11;
const { RULES, SHIPPING_METHODS, STORE } = m9;
/**
 * Kurumsal ve yasal sayfalar.
 * `draft: true` olan metinler TASLAKTIR; yayına almadan önce hukuki incelemeden geçirilmelidir.
 * Bloklar: { h: başlık }, { p: paragraf }, { ul: [maddeler] }, { table: [[...], ...] }
 */

const [standard, express] = SHIPPING_METHODS;

const POLICIES = {
  'kargo-teslimat': {
    title: 'Kargo ve teslimat', group: 'yardim', updated: '2026-12-01',
    intro: 'Hazırlanma süresi, kargo ücreti ve teslimatta dikkat etmeniz gerekenler.',
    blocks: [
      { h: 'Hazırlanma süresi' },
      { p: 'Stoktaki ürünler 1 iş günü, 3D baskı ve kişiye özel ürünler 2–3 iş günü içinde kargoya verilir. Süre her ürünün sayfasında ayrıca yazar. Siparişinizde birden fazla ürün varsa hepsi hazır olduğunda tek paket gönderilir.' },
      { h: 'Kargo ücretleri' },
      { table: [['Yöntem', 'Süre', 'Ücret'], ['Standart kargo', 'Kargoya verildikten sonra 1–4 iş günü', `${formatPriceShort(standard.price)}, ${formatPriceShort(RULES.freeShippingLimit)} üzeri ücretsiz`], ['Hızlı kargo', 'Kargoya verildikten sonra ertesi iş günü', formatPriceShort(express.price)], ['Kapıda ödeme', 'Seçtiğiniz kargo yöntemiyle aynı', `${formatPriceShort(RULES.codFee)} hizmet bedeli`]] },
      { h: 'Paketi teslim alırken' },
      { p: 'Kutu ezilmiş ya da açılmışsa kargo görevlisinin yanında kontrol edin ve tutanak tutturun. Tutanak yoksa bile 3 gün içinde fotoğrafla birlikte bize yazmanız yeterli.' },
      { h: 'Adreste bulunamazsanız' },
      { p: 'Kargo firması bir kez daha dener, sonra paketi en yakın şubesinde 3 gün bekletir. Süre dolunca paket bize döner; yeniden gönderim için sizinle iletişime geçeriz.' },
      { h: 'Hediye gönderimleri' },
      { p: 'Teslimat adresi olarak hediyeyi alacak kişinin adresini yazabilirsiniz. Sepette “Hediye paketi olsun” seçilen gönderilere fiyat bilgisi koymayız, yazdığınız notu karta basarız.' },
    ],
  },
  'iade-degisim': {
    title: 'İade ve değişim', group: 'yardim', updated: '2026-12-01',
    intro: `Teslim aldığınız günden itibaren ${RULES.returnDays} gün içinde iade edebilirsiniz.`,
    blocks: [
      { h: 'Nasıl iade ederim?' },
      { ol: ['Hesabınızdaki sipariş detayından “İade ya da değişim talebi oluştur” düğmesine basın. Üye değilseniz sipariş numaranızla bize yazın.', 'Ürünü kutusuyla birlikte paketleyin.', 'Size ilettiğimiz kargo koduyla en yakın şubeye bırakın. Anlaşmalı kargoda ücret ödemezsiniz.', 'Ürün bize ulaşıp kontrol edildikten sonra ödemeniz 14 gün içinde, ödediğiniz yöntemle iade edilir.'] },
      { h: 'İade edilemeyen ürünler' },
      { ul: ['İsim, tarih, fotoğraf ya da logo basılmış kişiye özel ürünler', 'Kutusu açılmış mum ve oda kokuları', 'Kullanılmış ya da yıkanmış ürünler'] },
      { p: 'Kişiye özel ürünler, yalnızca sizin için üretildiği ve yeniden satılamadığı için cayma hakkının dışındadır.' },
      { h: 'Hatalı ya da hasarlı ürünler' },
      { p: 'Yukarıdaki istisnalar hatalı üretim ve kargo hasarında geçerli değildir. Kişiye özel ürünler dahil, ücretsiz yeniden üretiriz ya da ödemenizi iade ederiz.' },
      { h: 'Değişim' },
      { p: 'Renk ya da beden değiştirmek isterseniz iade talebinde “değişim” seçeneğini işaretleyin. Yeni ürün, iade ettiğiniz ürün bize ulaşınca kargoya verilir.' },
    ],
  },
  'gizlilik-politikasi': {
    title: 'Gizlilik politikası', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: 'Hangi bilgileri, neden topladığımız ve nasıl koruduğumuz.',
    blocks: [
      { h: 'Bu demo sürümünde' },
      { p: 'Gördüğünüz site bir tanıtım sürümüdür. Girdiğiniz hiçbir bilgi sunucuya gönderilmez. Sepetiniz, favorileriniz, demo hesabınız ve yüklediğiniz fotoğraflar yalnızca kendi tarayıcınızda tutulur. Kart bilgileri tarayıcıda dahi saklanmaz.' },
      { h: 'Topladığımız bilgiler' },
      { ul: ['Sipariş için gerekli bilgiler: ad, adres, telefon, e-posta', 'Kişiye özel ürünler için verdiğiniz yazı ve fotoğraflar', 'Fatura için gerekli bilgiler'] },
      { h: 'Fotoğraflarınız' },
      { p: 'Yüklediğiniz fotoğraflar yalnızca siparişinizi üretmek için kullanılır, izniniz olmadan sitemizde ya da sosyal medyada paylaşılmaz ve teslimattan 30 gün sonra silinir.' },
      { h: 'Ödeme bilgileri' },
      { p: 'Kart bilgileriniz ödeme kuruluşunun sayfasında işlenir, bizim tarafımızdan görülmez ve saklanmaz.' },
      { h: 'Haklarınız' },
      { p: 'Bilgilerinizi görmek, düzeltmek ya da sildirmek için [iletişim](/iletisim) sayfasından yazabilirsiniz. Ayrıntılı bilgi [KVKK aydınlatma metninde](/kvkk).' },
    ],
  },
  'kullanim-kosullari': {
    title: 'Kullanım koşulları', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: 'Siteyi kullanırken geçerli olan kurallar.',
    blocks: [
      { h: 'Genel' },
      { p: `Bu site ${STORE.name} tarafından işletilir. Siteyi kullanarak bu koşulları kabul etmiş olursunuz.` },
      { h: 'Ürün bilgileri ve fiyatlar' },
      { p: 'Fiyatlara KDV dahildir. Ekran ayarlarına bağlı olarak renkler küçük farklılıklar gösterebilir. Açıkça hatalı yazılmış bir fiyatla verilen siparişi, sizi bilgilendirerek iptal edebiliriz.' },
      { h: 'Yüklediğiniz içerikler' },
      { p: 'Baskı için gönderdiğiniz fotoğraf, yazı ve logoları kullanma hakkına sahip olduğunuzu kabul edersiniz. Başkasının tescilli markasını, telifli karakterleri ya da hakaret içeren metinleri basmıyoruz.' },
      { h: 'Fikri haklar' },
      { p: 'Anka Kuşu adı, logosu ve ürün tasarımları işletmeye aittir. İzin almadan kopyalanamaz ve ticari amaçla kullanılamaz.' },
    ],
  },
  'uyelik-sozlesmesi': {
    title: 'Üyelik sözleşmesi', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: 'Üye olduğunuzda kabul ettiğiniz koşullar.',
    blocks: [
      { h: 'Üyelik' },
      { p: 'Üyelik ücretsizdir ve 18 yaşını doldurmuş kişilere açıktır. Hesap bilgilerinizin doğruluğundan ve şifrenizin gizliliğinden siz sorumlusunuz.' },
      { h: 'Üyeliğin sağladıkları' },
      { ul: ['Sipariş geçmişi ve kargo takibi', 'Kayıtlı adresler', 'Favori ürün listesi', 'Üyelere duyurulan indirim kodları'] },
      { h: 'Üyeliğin sona ermesi' },
      { p: 'Hesabınızı istediğiniz zaman “Hesap ayarları” sayfasından silebilirsiniz. Yasal olarak saklamak zorunda olduğumuz fatura kayıtları bunun dışındadır.' },
    ],
  },
  kvkk: {
    title: 'Kişisel verilerin korunması', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: '6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında aydınlatma metni.',
    blocks: [
      { h: 'Veri sorumlusu' },
      { p: `${STORE.legalName}, ${STORE.address}.` },
      { h: 'İşleme amaçları ve hukuki sebepler' },
      { table: [['Veri', 'Amaç', 'Hukuki sebep'], ['Ad, adres, telefon', 'Siparişi teslim etmek', 'Sözleşmenin ifası'], ['E-posta', 'Sipariş bildirimi', 'Sözleşmenin ifası'], ['Fatura bilgileri', 'Vergi yükümlülüğü', 'Kanuni yükümlülük'], ['E-posta (bülten)', 'Kampanya duyurusu', 'Açık rıza']] },
      { h: 'Aktarım' },
      { p: 'Verileriniz yalnızca teslimat için kargo firmasına, ödeme için ödeme kuruluşuna ve yasal zorunluluk hâlinde yetkili kurumlara aktarılır.' },
      { h: 'Haklarınız' },
      { p: 'Kanunun 11. maddesi uyarınca verilerinizin işlenip işlenmediğini öğrenme, düzeltilmesini ya da silinmesini isteme ve itiraz etme hakkına sahipsiniz. Başvurularınızı [iletişim](/iletisim) sayfasındaki adrese iletebilirsiniz.' },
    ],
  },
  'cerez-politikasi': {
    title: 'Çerez politikası', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: 'Tarayıcınızda sakladığımız kayıtlar ve ne işe yaradıkları.',
    blocks: [
      { p: 'Bu sürümde reklam ya da analiz çerezi kullanılmaz. Yalnızca sitenin çalışması için gereken kayıtlar, tarayıcınızın yerel depolama alanında tutulur.' },
      { table: [['Kayıt', 'Ne için', 'Ne zaman silinir'], ['Sepet', 'Eklediğiniz ürünleri hatırlamak', 'Siz silene kadar'], ['Favoriler', 'Kalple işaretlediğiniz ürünler', 'Siz silene kadar'], ['Demo hesap', 'Oturum, adres ve sipariş ekranları', 'Hesabı sildiğinizde'], ['Son bakılanlar', 'Son baktığınız ürünleri göstermek', 'En fazla 12 ürün tutulur']] },
      { p: 'Yazı tipleri Google Fonts üzerinden yüklenir; bu sırada tarayıcınız Google sunucularına bağlanır.' },
      { p: 'Kayıtların tamamını tarayıcı ayarlarınızdan ya da [hesap ayarları](/hesabim/ayarlar) sayfasındaki “Demo verilerini sıfırla” düğmesinden silebilirsiniz.' },
    ],
  },
  'mesafeli-satis-sozlesmesi': {
    title: 'Mesafeli satış sözleşmesi', group: 'yasal', draft: true, updated: '2026-12-01',
    intro: 'Sipariş verdiğinizde sizinle aramızda kurulan sözleşme.',
    blocks: [
      { h: 'Taraflar ve konu' },
      { p: `Satıcı: ${STORE.legalName}. Alıcı: siparişi veren kişi. Sözleşmenin konusu, sipariş özetinde nitelikleri ve satış fiyatı yazan ürünün satışı ve teslimidir.` },
      { h: 'Teslimat' },
      { p: 'Ürün, yasal 30 günlük süreyi aşmamak kaydıyla ürün sayfasında belirtilen sürede alıcının bildirdiği adrese teslim edilir.' },
      { h: 'Cayma hakkı' },
      { p: 'Alıcı, teslimden itibaren 14 gün içinde gerekçe göstermeden sözleşmeden cayabilir. Alıcının istekleri doğrultusunda kişiye özel hazırlanan ürünlerde cayma hakkı kullanılamaz.' },
      { h: 'Uyuşmazlık' },
      { p: 'Uyuşmazlıklarda, ilan edilen parasal sınırlar içinde tüketici hakem heyetleri ve tüketici mahkemeleri yetkilidir.' },
    ],
  },
};

const POLICY_GROUPS = {
  yardim: 'Yardım',
  yasal: 'Sözleşmeler ve politikalar',
};
return { POLICIES, POLICY_GROUPS };
})();

// ---- components/rich-text.js
const m49 = (() => {
const { escapeHtml, html, raw } = m14;
const { slugify } = m11;
/** Veri dosyalarındaki metin bloklarını sayfaya çevirir: { h } { p } { ul } { ol } { table } */

/** [yazı](/adres) biçimindeki site içi bağlantılar dışında her şey düz metindir. */
function inline(text) {
  const parts = text.split(/\[([^\]]+)\]\((\/[a-z0-9/-]*)\)/g);
  return raw(parts.map((part, index) => {
    if (index % 3 === 0) return escapeHtml(part);
    if (index % 3 === 1) return `<a class="link" href="#${parts[index + 1]}">${escapeHtml(part)}</a>`;
    return '';
  }).join(''));
}

function richText(blocks, { heading = 'h2' } = {}) {
  return html`${blocks.map((block) => {
    if (block.h) return html`${raw(`<${heading} id="${slugify(block.h)}">${escapeHtml(block.h)}</${heading}>`)}`;
    if (block.p) return html`<p>${inline(block.p)}</p>`;
    if (block.ul) return html`<ul>${block.ul.map((item) => html`<li>${inline(item)}</li>`)}</ul>`;
    if (block.ol) return html`<ol>${block.ol.map((item) => html`<li>${inline(item)}</li>`)}</ol>`;
    if (block.table) {
      const [head, ...rows] = block.table;
      return html`<div class="prose__table"><table class="table"><thead><tr>${head.map((cell) => html`<th scope="col">${cell}</th>`)}</tr></thead><tbody>${rows.map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
    }
    return '';
  })}`;
}
return { inline, richText };
})();

// ---- components/policy-dialog.js
const m50 = (() => {
const { html } = m14;
const { formatPrice } = m11;
const { PAYMENT_METHODS, RULES, SHIPPING_METHODS, STORE } = m9;
const { POLICIES } = m48;
const { formatAddress, readAddress } = m47;
const { totalRows } = m28;
const { openOverlay } = m22;
const { richText } = m49;
const { notice } = m24;
/** Sözleşme metinlerini ödeme sayfasından ayrılmadan, pencerede gösterir. */

const DRAFT_NOTE = 'Bu metin taslaktır. Yayına alınmadan önce hukuki incelemeden geçirilmelidir.';

/** Ön bilgilendirme formu, o anki sepet ve seçimlerden oluşturulur. */
function preInformation({ totals, values, address }) {
  const target = address || readAddress(values);
  const shipping = SHIPPING_METHODS.find((method) => method.id === values.shipping);
  const payment = PAYMENT_METHODS.find((method) => method.id === values.payment);
  return html`
    <h3>Satıcı</h3>
    <p>${STORE.legalName}<br>${STORE.address}<br>${STORE.phone}, ${STORE.email}</p>
    <h3>Ürünler</h3>
    <ul>${totals.lines.map((line) => html`<li>${line.product.name}, ${line.quantity} adet: ${formatPrice(line.total)}</li>`)}</ul>
    ${totalRows(totals)}
    <h3>Teslimat</h3>
    <p>${target.city && target.line ? formatAddress(target) : 'Teslimat adresinizi yazdığınızda burada görünür.'}</p>
    <p>${shipping.name}. Ürünler, yasal 30 günlük süreyi aşmamak kaydıyla ürün sayfalarında yazan sürede teslim edilir.</p>
    <h3>Ödeme</h3>
    <p>${payment.name}</p>
    <h3>Cayma hakkı</h3>
    <p>Teslim aldığınız günden itibaren ${RULES.returnDays} gün içinde gerekçe göstermeden cayabilirsiniz. İsim, yazı, fotoğraf ya da logo basılan kişiye özel ürünlerde cayma hakkı kullanılamaz.</p>`;
}

function openPolicy(id, context) {
  const custom = id === 'on-bilgilendirme';
  const policy = custom ? { title: 'Ön bilgilendirme formu', draft: true } : POLICIES[id];
  openOverlay({
    title: policy.title, side: 'center', className: 'overlay--reading',
    content: html`<div class="prose prose--small">
      ${policy.draft ? notice(DRAFT_NOTE) : ''}
      ${custom ? preInformation(context) : richText(policy.blocks, { heading: 'h3' })}
    </div>`,
  });
}
return { DRAFT_NOTE, openPolicy };
})();

// ---- views/checkout.js
const m51 = (() => {
const { attrs, html } = m14;
const { $, $$, debounce, mount, on } = m0;
const { createStore } = m10;
const { formatArrival, formatPrice } = m11;
const { cardBrand, rules, validate } = m32;
const { INSTALLMENTS, PAYMENT_METHODS, RULES, SHIPPING_METHODS } = m9;
const { cartLines, cartTotals, shippingPrice, subscribeCart } = m17;
const { currentUser, listAddresses, saveAddress } = m19;
const { deliveryWindow, makeDays, placeOrder } = m41;
const { navigate } = m1;
const { cardLogo, cardLogos, icon } = m20;
const { bindMasks, checkForm, checkbox, field, readForm, setFieldError } = m33;
const { addressFields, addressSchema, bindAddressFields, formatAddress, readAddress } = m47;
const { lineDetails, lineImage, totalRows } = m28;
const { paintPreviews } = m27;
const { openPolicy } = m50;
const { toast } = m29;
/**
 * Ödeme sayfası (simülasyon).
 * Kart alanlarının `name` özniteliği yoktur: değerler forma, taslağa ve siparişe hiç girmez.
 * Yalnızca biçim denetimi için okunur, işlem bitince silinir.
 */

/** Sayfa yenilenirse yazılanlar kaybolmasın. Kart bilgisi bu taslakta yer almaz. */
const draft = createStore('checkout', {});

const SAMPLE_CARD = { number: '4242 4242 4242 4242', holder: 'DENEME KARTI', expiry: '12/30', cvc: '123' };

const step = (number, title, body) => html`<section class="step" aria-labelledby="step-${number}"><h2 class="step__title" id="step-${number}"><span class="step__no">${number}</span>${title}</h2><div class="step__body">${body}</div></section>`;

const option = ({ group, value, checked, disabled, title, note, side = '', panel = '' }) => html`<div class="option">
  <label class="option__head"><input type="radio" name="${group}" value="${value}" ${attrs({ checked, disabled })}><span><strong>${title}</strong>${note ? html`<span class="option__note">${note}</span>` : ''}</span><span class="option__side">${side}</span></label>
  ${panel ? html`<div class="option__panel" data-panel="${value}" ${attrs({ hidden: !checked })}>${panel}</div>` : ''}
</div>`;

const savedAddress = (address, checked) => html`<label class="address-card"><input type="radio" name="addressId" value="${address.id}" ${attrs({ checked })}><span><strong>${address.title}</strong><span class="small">${formatAddress(address)}</span></span></label>`;

function shippingOptions({ city, chosen, totals }) {
  const lines = cartLines();
  return SHIPPING_METHODS.map((method) => {
    const cost = shippingPrice(method.id, totals.subtotal - totals.discount, totals.coupon);
    const { start, end } = deliveryWindow({ prepare: makeDays(lines), city, shipping: method.id });
    const note = city ? `${formatArrival(start, end)} kapınızda` : method.note;
    return option({ group: 'shipping', value: method.id, checked: method.id === chosen, title: method.name, note, side: cost ? formatPrice(cost) : 'Ücretsiz' });
  });
}

const installmentList = (total) => html`<div class="field"><label for="card-installments">Taksit</label><span class="select"><select id="card-installments" data-installments>${INSTALLMENTS.filter((row) => total >= row.min).map((row) => html`<option value="${row.count}">${row.count === 1 ? `Tek çekim, ${formatPrice(total)}` : `${row.count} taksit, ayda ${formatPrice(total / row.count)}`}</option>`)}</select>${icon('chevron-down', 'icon--sm')}</span></div>`;

function cardForm(total) {
  const cell = (id, label, extra, className = '') => html`<div class="field ${className}" data-field="card-${id}"><label for="card-${id}">${label}</label><span class="card-input"><input id="card-${id}" data-card="${id}" ${attrs({ autocomplete: 'off', 'aria-describedby': `card-${id}-note`, ...extra })}>${id === 'number' ? html`<span class="card-input__brand" data-card-brand></span>` : ''}</span><p class="field__note" id="card-${id}-note"></p></div>`;
  return html`<div class="notice">${icon('alert')}<div><strong>Bu bir tanıtım sürümü, gerçek kart bilgisi girmeyin.</strong> Yazdıklarınız hiçbir yere gönderilmez ve kaydedilmez. <button type="button" class="text-btn" data-sample-card>Örnek kartı doldur</button></div></div>
    <div class="form-grid">
      ${cell('number', 'Kart numarası', { inputmode: 'numeric', 'data-mask': 'card', placeholder: '0000 0000 0000 0000', maxlength: 19 }, 'field--wide')}
      ${cell('holder', 'Kart üzerindeki ad', { autocapitalize: 'characters', spellcheck: 'false' }, 'field--wide')}
      ${cell('expiry', 'Son kullanma', { inputmode: 'numeric', 'data-mask': 'expiry', placeholder: 'AA/YY', maxlength: 5 })}
      ${cell('cvc', 'Güvenlik kodu', { inputmode: 'numeric', 'data-mask': 'cvc', placeholder: 'CVC', maxlength: 4 })}
      <div class="field--wide" data-installment-slot>${installmentList(total)}</div>
    </div>`;
}

const summary = (totals) => html`
  <h2 class="summary__title">Siparişiniz <a class="text-btn" href="#/sepet">Düzenle</a></h2>
  <ul class="mini-lines">${totals.lines.map((line) => html`<li><span class="mini-lines__media">${lineImage(line)}<span class="count">${line.quantity}</span></span><div><p>${line.product.name}</p>${lineDetails(line)}</div><strong>${formatPrice(line.total)}</strong></li>`)}</ul>
  ${totals.couponProblem ? html`<p class="small is-error">${totals.couponProblem}</p>` : ''}
  ${totalRows(totals)}`;

/** Hangi alanların zorunlu olduğu, seçilen adrese ve fatura türüne göre değişir. */
const formSchema = (state, address) => ({
  email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
  contactPhone: [rules.required('Telefon numaranızı yazın.'), rules.phone()],
  ...(address ? {} : addressSchema()),
  ...(state.invoiceType === 'kurumsal' ? { company: [rules.required('Firma unvanını yazın.')], taxOffice: [rules.required('Vergi dairesini yazın.')], taxNo: [rules.required('Vergi numarasını yazın.'), rules.taxNumber()] } : {}),
  ...(state.sameAddress ? {} : addressSchema({ prefix: 'inv-', person: false })),
});
const TERMS = { terms: [rules.checked('Devam etmek için sözleşmeleri onaylayın.')] };

async function checkoutView() {
  const lines = cartLines();
  if (!lines.length) return { redirect: '/sepet' };
  const user = currentUser();
  const saved = listAddresses();
  const values = { shipping: 'standart', payment: 'kart', invoiceType: 'bireysel', sameAddress: true, ...draft.get() };
  const chosen = saved.find((address) => address.id === values.addressId) || saved.find((address) => address.isDefault) || saved[0];
  const useNew = !saved.length || values.addressId === 'yeni';
  const city = useNew ? values.city || '' : chosen.city;
  const totals = cartTotals({ shipping: values.shipping, payment: values.payment });
  const codBlocked = totals.total - totals.codFee > RULES.codLimit;

  return {
    name: 'checkout',
    title: 'Ödeme',
    html: html`<div class="container checkout">
      <div class="page-head"><h1>Ödeme</h1></div>
      <details class="checkout__peek">
        <summary>Sipariş özeti ${icon('chevron-down', 'icon--sm')}<strong data-peek-total>${formatPrice(totals.total)}</strong></summary>
        <div data-peek>${summary(totals)}</div>
      </details>
      <form class="cart__layout" data-checkout novalidate>
        <div class="checkout__main">
          ${step(1, 'İletişim', html`
            ${user ? '' : html`<p class="small">Hesabınız varsa <a class="link" href="#/giris?donus=/odeme">giriş yapın</a>, adresleriniz hazır gelsin. Üye olmadan da devam edebilirsiniz.</p>`}
            <div class="form-grid">
              ${field({ name: 'email', label: 'E-posta', type: 'email', value: values.email || user?.email || '', hint: 'Sipariş ve kargo bilgisini buraya göndeririz.', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
              ${field({ name: 'contactPhone', label: 'Cep telefonu', type: 'tel', value: values.contactPhone || user?.phone || '', extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
            </div>`)}
          ${step(2, 'Teslimat adresi', html`
            ${saved.length ? html`<div class="address-cards" role="radiogroup" aria-label="Kayıtlı adresler">${saved.map((address) => savedAddress(address, !useNew && address === chosen))}<label class="address-card address-card--new"><input type="radio" name="addressId" value="yeni" ${attrs({ checked: useNew })}><span><strong>Başka bir adres</strong><span class="small">Hediye gönderiyorsanız alıcının adresini yazın.</span></span></label></div>` : ''}
            <div class="form-grid" data-new-address ${attrs({ hidden: !useNew })}>${addressFields(values)}${user ? checkbox({ name: 'saveAddress', label: 'Bu adresi hesabıma kaydet', className: 'field--wide', checked: Boolean(values.saveAddress) }) : ''}</div>`)}
          ${step(3, 'Fatura', html`
            <div class="segmented" role="radiogroup" aria-label="Fatura türü">${[['bireysel', 'Bireysel'], ['kurumsal', 'Kurumsal']].map(([id, name]) => html`<label><input class="visually-hidden" type="radio" name="invoiceType" value="${id}" ${attrs({ checked: values.invoiceType === id })}><span>${name}</span></label>`)}</div>
            <div class="form-grid" data-company ${attrs({ hidden: values.invoiceType !== 'kurumsal' })}>
              ${field({ name: 'company', label: 'Firma unvanı', className: 'field--wide', value: values.company || '', extra: { autocomplete: 'organization' } })}
              ${field({ name: 'taxOffice', label: 'Vergi dairesi', value: values.taxOffice || '' })}
              ${field({ name: 'taxNo', label: 'Vergi numarası', value: values.taxNo || '', extra: { inputmode: 'numeric', maxlength: 10 } })}
            </div>
            ${checkbox({ name: 'sameAddress', label: 'Fatura adresim teslimat adresimle aynı', checked: values.sameAddress })}
            <div class="form-grid" data-invoice-address ${attrs({ hidden: values.sameAddress })}>${addressFields({ city: values['inv-city'], district: values['inv-district'], line: values['inv-line'], zip: values['inv-zip'] }, { prefix: 'inv-', person: false })}</div>`)}
          ${step(4, 'Teslimat seçeneği', html`<div class="options" data-shipping>${shippingOptions({ city, chosen: values.shipping, totals })}</div>
            ${field({ name: 'note', label: 'Sipariş notu', optional: true, type: 'textarea', rows: 2, value: values.note || '', hint: 'Baskı, renk ya da teslimatla ilgili eklemek istedikleriniz.', extra: { maxlength: 240 } })}`)}
          ${step(5, 'Ödeme yöntemi', html`<div class="options" data-payment>
            ${PAYMENT_METHODS.map((method) => option({
              group: 'payment', value: method.id, checked: method.id === values.payment && !(method.id === 'kapida' && codBlocked), disabled: method.id === 'kapida' && codBlocked, title: method.name,
              note: method.id === 'kapida' ? (codBlocked ? `${formatPrice(RULES.codLimit)} üzeri siparişlerde kullanılamıyor` : `Teslimatta nakit veya kartla. Hizmet bedeli ${formatPrice(RULES.codFee)}`) : method.id === 'havale' ? method.note : '',
              side: method.id === 'kart' ? cardLogos() : '',
              panel: method.id === 'kart' ? cardForm(totals.total) : method.id === 'havale' ? html`<p class="small">Siparişi onayladığınızda hesap bilgilerini ve açıklamaya yazacağınız numarayı göstereceğiz.</p>` : '',
            }))}</div>`)}
          <div class="checkout__finish">
            ${checkbox({ name: 'terms', label: html`<button type="button" class="link" data-policy="on-bilgilendirme">Ön bilgilendirme formunu</button> ve <button type="button" class="link" data-policy="mesafeli-satis-sozlesmesi">mesafeli satış sözleşmesini</button> okudum, kabul ediyorum.` })}
            <button type="submit" class="btn btn--block" data-pay></button>
            <p class="tiny muted">Bu düğme gerçek bir ödeme başlatmaz; sipariş yalnızca bu tarayıcıda oluşturulur.</p>
          </div>
        </div>
        <aside class="summary" aria-label="Sipariş özeti" data-summary>${summary(totals)}</aside>
      </form>
    </div>`,
    mount: mountCheckout,
  };
}

function mountCheckout(root, { signal }) {
  const form = $('[data-checkout]', root);
  const summaries = $$('[data-summary], [data-peek]', root);
  const submit = $('[data-pay]', root);
  const user = currentUser();
  const saved = listAddresses();
  let placing = false;

  const values = () => readForm(form);
  const picked = (state = values()) => saved.find((address) => address.id === state.addressId) || null;
  const totals = (state = values()) => cartTotals({ shipping: state.shipping, payment: state.payment });

  const findLine = (id) => cartLines().find((line) => line.id === id);
  const refreshTotals = () => {
    const state = values();
    const now = totals(state);
    summaries.forEach((element) => paintPreviews(mount(element, summary(now)), findLine));
    $('[data-peek-total]', root).textContent = formatPrice(now.total);
    const chosen = $('[data-installments]', form).value;
    mount($('[data-installment-slot]', form), installmentList(now.total));
    $('[data-installments]', form).value = $(`[data-installments] option[value="${chosen}"]`, form) ? chosen : '1';
    submit.textContent = state.payment === 'kart' ? `${formatPrice(now.total)} öde` : `Siparişi onayla, ${formatPrice(now.total)}`;
  };
  const refreshShipping = () => {
    const state = values();
    mount($('[data-shipping]', form), html`${shippingOptions({ city: picked(state)?.city || state.city, chosen: state.shipping, totals: totals(state) })}`);
  };
  refreshTotals();

  bindMasks(form, { phone: 'phone', contactPhone: 'phone', taxNo: 'digits', zip: 'digits', 'inv-zip': 'digits', card: 'card', expiry: 'expiry', cvc: 'cvc' }, { signal });
  bindAddressFields(form, { signal, onCity: refreshShipping });

  const saveDraft = debounce(() => { if (!placing) { const { terms, ...rest } = values(); draft.set(rest); } }, 300);
  form.addEventListener('input', saveDraft, { signal });

  // Hatalı alan düzeldiği anda uyarısı kalkar.
  form.addEventListener('input', ({ target: { name } }) => {
    if (!name || !$(`[data-field="${name}"]`, form)?.classList.contains('has-error')) return;
    const state = values();
    setFieldError(form, name, validate(state, { ...formSchema(state, picked(state)), ...TERMS })[name]);
  }, { signal });

  form.addEventListener('change', (event) => {
    const { name, value, checked } = event.target;
    if (name === 'addressId') { $('[data-new-address]', form).hidden = value !== 'yeni'; refreshShipping(); }
    if (name === 'invoiceType') $('[data-company]', form).hidden = value !== 'kurumsal';
    if (name === 'sameAddress') $('[data-invoice-address]', form).hidden = checked;
    if (name === 'shipping' || name === 'payment') refreshTotals();
    if (name === 'payment') $$('[data-panel]', form).forEach((panel) => { panel.hidden = panel.dataset.panel !== value; });
    saveDraft();
  }, { signal });

  /* -------------------------------------------------- kart alanları */
  const cardInputs = () => $$('[data-card]', form);
  const showBrand = () => { mount($('[data-card-brand]', form), cardLogo(cardBrand($('[data-card="number"]', form).value))); };
  on(form, 'input', '[data-card]', (event, input) => { setFieldError(form, `card-${input.dataset.card}`); if (input.dataset.card === 'number') showBrand(); }, { signal });
  on(form, 'click', '[data-sample-card]', () => { cardInputs().forEach((input) => { input.value = SAMPLE_CARD[input.dataset.card]; setFieldError(form, `card-${input.dataset.card}`); }); showBrand(); }, { signal });
  const checkCard = () => {
    const errors = validate(Object.fromEntries(cardInputs().map((input) => [input.dataset.card, input.value])), {
      number: [rules.required('Kart numarasını yazın.'), rules.cardNumber()], holder: [rules.required('Kartın üzerindeki adı yazın.')],
      expiry: [rules.required('Son kullanma tarihini yazın.'), rules.cardExpiry()], cvc: [rules.required('Güvenlik kodunu yazın.'), rules.cvc()],
    });
    cardInputs().forEach((input) => setFieldError(form, `card-${input.dataset.card}`, errors[input.dataset.card]));
    return cardInputs().find((input) => errors[input.dataset.card]) || null;
  };
  const wipeCard = () => cardInputs().forEach((input) => { input.value = ''; });
  signal.addEventListener('abort', wipeCard);

  on(form, 'click', '[data-policy]', (event, button) => openPolicy(button.dataset.policy, { totals: totals(), values: values(), address: picked() }), { signal });

  /* -------------------------------------------------- onay */
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (placing) return;
    const state = values();
    const address = picked(state);
    const fieldsOk = checkForm(form, formSchema(state, address));
    const cardProblem = state.payment === 'kart' ? checkCard() : null;
    const termsOk = checkForm(form, TERMS, { focus: fieldsOk && !cardProblem });
    if (fieldsOk && cardProblem) cardProblem.focus();
    if (!fieldsOk || cardProblem || !termsOk) return;

    placing = true;
    const installments = state.payment === 'kart' ? Number($('[data-installments]', form).value) : 1;
    wipeCard();
    submit.setAttribute('aria-busy', 'true');
    submit.textContent = state.payment === 'kart' ? 'Ödeme onaylanıyor' : 'Sipariş oluşturuluyor';
    await new Promise((resolve) => { setTimeout(resolve, state.payment === 'kart' ? 1500 : 700); });

    const target = address ? { ...address } : readAddress(state);
    if (user && !address && state.saveAddress) saveAddress({ ...target, title: `Adres ${saved.length + 1}` });
    const order = placeOrder({
      contact: { email: state.email.trim(), phone: state.contactPhone },
      address: target,
      invoice: {
        type: state.invoiceType, same: state.sameAddress, address: state.sameAddress ? null : readAddress(state, { prefix: 'inv-', person: false }),
        ...(state.invoiceType === 'kurumsal' ? { company: state.company.trim(), taxOffice: state.taxOffice.trim(), taxNo: state.taxNo } : {}),
      },
      shipping: state.shipping, payment: state.payment, installments, note: state.note.trim(),
    });
    draft.reset();
    navigate(`/siparis-onay/${order.no}`, {}, { replace: true });
  }, { signal });

  // Sepet başka bir sekmede boşaltılırsa ya da değişirse
  subscribeCart(() => {
    if (placing) return;
    if (!cartLines().length) { toast('Sepetiniz boşaldı.', { iconName: 'info' }); navigate('/sepet', {}, { replace: true }); return; }
    refreshShipping();
    refreshTotals();
  }, { signal });
}
return { checkoutView };
})();

// ---- components/order-parts.js
const m52 = (() => {
const { attrs, html } = m14;
const { formatArrival, formatPrice } = m11;
const { PAYMENT_METHODS, SHIPPING_METHODS, STORE } = m9;
const { getProduct } = m12;
const { ORDER_STEPS, STATUS_LABELS, deliveryWindow } = m41;
const { icon } = m20;
const { lineDetails, lineImage } = m28;
const { formatAddress } = m47;
const { paintPreviews } = m27;
/** Sipariş satırları, durum çizgisi ve özet: onay, takip ve hesabım sayfalarının ortak parçaları. */

const statusBadge = (order) => html`<span class="status status--${order.status}">${order.request?.kind === 'degisim' ? 'Değişim talebi alındı' : STATUS_LABELS[order.status]}</span>`;

const withProduct = (order) => order.items.map((item, index) => ({ ...item, id: `${order.no}-${index}`, product: getProduct(item.slug) }));

/** `action`, satırın altına düğme eklemek için kullanılır (ör. “Değerlendir”). */
function orderItems(order, { action } = {}) {
  return html`<ul class="lines">${withProduct(order).map((item) => html`<li class="line line--compact">
    <a class="line__media" href="#/urun/${item.slug}?renk=${item.variant}" tabindex="-1" aria-hidden="true">${lineImage(item)}</a>
    <div class="line__info"><h3 class="line__name"><a href="#/urun/${item.slug}?renk=${item.variant}">${item.name}</a></h3>${lineDetails(item)}<p class="line__details">${item.quantity} adet</p>${action ? html`<div class="line__action">${action(item)}</div>` : ''}</div>
    <div class="line__price"><span class="price__now">${formatPrice(item.total)}</span></div>
  </li>`)}</ul>`;
}

function paintOrder(root, orders) {
  const items = [].concat(orders).flatMap(withProduct);
  paintPreviews(root, (id) => items.find((item) => item.id === id));
}

function orderWindow(order) {
  const { start, end } = deliveryWindow({ prepare: order.prepare, city: order.address.city, shipping: order.shipping, from: new Date(order.createdAt) });
  return formatArrival(start, end);
}

/** Siparişin geçtiği adımlar */
function orderTimeline(order) {
  if (order.status === 'iptal' || order.status === 'iade') return html`<p class="notice notice--info">${icon('info')}<span>${order.status === 'iptal' ? 'Bu sipariş iptal edildi. Ödemeniz varsa 3–7 iş günü içinde iade edilir.' : `${order.request?.kind === 'degisim' ? 'Değişim' : 'İade'} talebinizi aldık. Ücretsiz gönderim için kargo kodunu e-postayla ileteceğiz.`}</span></p>`;
  const current = order.status === 'odeme-bekliyor' ? 0 : ORDER_STEPS.findIndex((step) => step.id === order.status);
  return html`<ol class="timeline">${ORDER_STEPS.map((step, index) => html`<li class="${index < current ? 'is-done' : index === current ? 'is-current' : ''}" ${attrs({ 'aria-current': index === current ? 'step' : null })}><span class="timeline__dot">${index < current || order.status === 'teslim-edildi' ? icon('check') : ''}</span><span>${index === 0 && order.status === 'odeme-bekliyor' ? 'Ödeme bekleniyor' : step.name}</span></li>`)}</ol>`;
}

const paymentLabel = (order) => {
  const method = PAYMENT_METHODS.find((entry) => entry.id === order.payment);
  return `${method.name}${order.installments > 1 ? `, ${order.installments} taksit` : ''}`;
};

function orderFacts(order) {
  const shipping = SHIPPING_METHODS.find((entry) => entry.id === order.shipping);
  const invoice = order.invoice.type === 'kurumsal' ? html`${order.invoice.company}<br>${order.invoice.taxOffice}, ${order.invoice.taxNo}` : order.invoice.same ? 'Bireysel, teslimat adresine' : html`Bireysel<br>${formatAddress(order.invoice.address)}`;
  return html`<dl class="facts">
    <div><dt>Teslimat adresi</dt><dd>${formatAddress(order.address)}</dd></div>
    <div><dt>Teslimat</dt><dd>${shipping.name}${['iptal', 'iade', 'teslim-edildi'].includes(order.status) ? '' : html`<br>Tahminen ${orderWindow(order)}`}</dd></div>
    <div><dt>Ödeme</dt><dd>${paymentLabel(order)}</dd></div>
    <div><dt>Fatura</dt><dd>${invoice}</dd></div>
    ${order.gift?.wrap ? html`<div><dt>Hediye paketi</dt><dd>${order.gift.note ? `“${order.gift.note}”` : 'Notsuz'}</dd></div>` : ''}
    ${order.note ? html`<div><dt>Sipariş notu</dt><dd>${order.note}</dd></div>` : ''}
  </dl>`;
}

function bankDetails(order) {
  const { bank } = STORE;
  const row = (label, value, copy) => html`<div><dt>${label}</dt><dd>${value}${copy ? html`<button type="button" class="icon-btn" data-copy="${copy}" aria-label="${label} kopyala">${icon('copy', 'icon--sm')}</button>` : ''}</dd></div>`;
  return html`<div class="bank">
    <h2>Ödemenizi şu hesaba gönderin</h2>
    <dl class="facts facts--rows">
      ${row('Banka', bank.name)}${row('Alıcı', bank.holder)}${row('IBAN', bank.iban, bank.iban.replace(/\s/g, ''))}
      ${row('Tutar', formatPrice(order.totals.total))}${row('Açıklama', order.no, order.no)}
    </dl>
    <p class="small muted">Açıklamaya sipariş numaranızı yazın. Üç gün içinde ulaşmayan ödemelerde sipariş kendiliğinden iptal olur. Buradaki hesap bilgileri örnektir.</p>
  </div>`;
}
return { statusBadge, orderItems, paintOrder, orderWindow, orderTimeline, paymentLabel, orderFacts, bankDetails };
})();

// ---- views/confirmation.js
const m53 = (() => {
const { html } = m14;
const { bestSellers } = m12;
const { currentUser } = m19;
const { getOrder } = m41;
const { phoenix } = m21;
const { emptyState } = m24;
const { totalRows } = m28;
const { bankDetails, orderFacts, orderItems, orderTimeline, orderWindow, paintOrder } = m52;
const { productGrid } = m35;
/** Sipariş onay ekranı */

async function confirmationView({ params }) {
  const order = getOrder(params.no);
  if (!order) {
    return {
      name: 'confirmation', title: 'Sipariş bulunamadı',
      html: html`<div class="container"><h1 class="visually-hidden">Sipariş bulunamadı</h1>${emptyState({ iconName: 'box', title: 'Bu siparişi bulamadık', text: 'Demo siparişler yalnızca verildikleri tarayıcıda görünür. Numarayı kontrol edin ya da hesabınızdan bakın.', action: { path: '/siparis-takip', label: 'Sipariş ara' } })}</div>`,
    };
  }
  const user = currentUser();
  const waiting = order.payment === 'havale';

  return {
    name: 'confirmation',
    title: 'Siparişiniz alındı',
    html: html`<div class="container thanks">
      <header class="thanks__head">
        ${phoenix('thanks__bird')}
        <h1>${waiting ? 'Siparişiniz ödemenizi bekliyor' : 'Siparişiniz alındı'}</h1>
        <p>${user ? `Teşekkürler ${user.firstName}. ` : 'Teşekkürler. '}Sipariş numaranız <strong class="nowrap">${order.no}</strong>. ${waiting ? 'Ödemeniz ulaşınca hazırlığa başlayacağız.' : html`Paketiniz tahminen <strong>${orderWindow(order)}</strong> teslim edilecek.`}</p>
        <div class="thanks__actions">
          <a class="btn" href="#${user ? `/hesabim/siparisler/${order.no}` : `/siparis-takip?no=${order.no}`}">Siparişi takip et</a>
          <a class="btn btn--outline" href="#/magaza">Alışverişe devam et</a>
        </div>
        <p class="tiny muted">Tanıtım sürümünde ödeme alınmaz ve e-posta gönderilmez. Gerçek mağazada onay, ${order.contact.email} adresine gider.</p>
      </header>
      ${orderTimeline(order)}
      ${waiting ? bankDetails(order) : ''}
      <div class="cart__layout">
        <section aria-labelledby="items-title"><h2 class="block-title" id="items-title">Sipariş içeriği</h2>${orderItems(order)}</section>
        <aside class="summary summary--static" aria-label="Sipariş bilgileri">${totalRows(order.totals)}${orderFacts(order)}</aside>
      </div>
      ${user ? '' : html`<div class="invite"><div><h2>Bir dahaki sefere adres yazmayın</h2><p>Üye olursanız adresiniz, siparişleriniz ve favorileriniz tek yerde durur.</p></div><a class="btn btn--gold" href="#/uye-ol">Üye ol</a></div>`}
      <div class="section-head thanks__more"><h2>Çok satanlar</h2></div>
      ${productGrid(bestSellers(4))}
    </div>`,
    mount(root) { paintOrder(root, order); },
  };
}
return { confirmationView };
})();

// ---- views/auth.js
const m54 = (() => {
const { html } = m14;
const { $, mount } = m0;
const { rules } = m32;
const { currentUser, hasAccount, login, loginDemo, register, resetPassword } = m19;
const { link, navigate } = m1;
const { bindForm, checkbox, field, setFieldError } = m33;
const { notice } = m24;
const { toast } = m29;
/** Giriş, üyelik ve şifre yenileme ekranları. Demo üyelik için bkz. services/auth.js */

/** Girişten sonra dönülecek sayfa; yalnızca site içi adres kabul edilir. */
const returnPath = ({ donus = '' }) => (/^\/[a-z0-9/-]*$/i.test(donus) ? donus : '/hesabim');

const layout = (content) => html`<div class="auth">
  <div class="auth__form">${content}</div>
  <div class="auth__media"><img src="assets/img/banner/atolye.webp" srcset="assets/img/banner/atolye-s.webp 700w, assets/img/banner/atolye.webp 1400w" sizes="(max-width: 860px) 100vw, 50vw" width="1400" height="1500" alt="Ahşap kaide üzerinde altın rengi anka kuşu biblosu ve zümrüt vazo"></div>
</div>`;

const emailField = (value = '') => field({ name: 'email', label: 'E-posta', type: 'email', value, extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } });
const emailRules = [rules.required('E-posta adresinizi yazın.'), rules.email()];
const newPassword = (name, label) => field({ name, label, type: 'password', hint: 'En az 8 karakter, bir harf ve bir rakam.', extra: { autocomplete: 'new-password' } });

/* ------------------------------------------------------------------ giriş */
async function loginView({ query }) {
  const target = returnPath(query);
  if (currentUser()) return { redirect: target };
  return {
    name: 'auth',
    title: 'Giriş yap',
    html: layout(html`
      <h1>Giriş yapın</h1>
      <p class="auth__lead">Hesabınız yok mu? <a class="link" href="${link('/uye-ol', { donus: query.donus })}">Üye olun</a></p>
      <div data-problem></div>
      <form class="stack" data-login>
        ${emailField()}
        ${field({ name: 'password', label: 'Şifre', type: 'password', extra: { autocomplete: 'current-password' } })}
        <p class="auth__forgot"><a class="text-btn" href="#/sifremi-unuttum">Şifremi unuttum</a></p>
        <button type="submit" class="btn btn--block">Giriş yap</button>
      </form>
      <div class="auth__demo">
        <h2>Önce bir göz atın</h2>
        <p>Siparişleri ve adresleri hazır örnek bir üyelikle hesap sayfalarını gezebilirsiniz. Şifre gerekmez.</p>
        <button type="button" class="btn btn--outline btn--block" data-demo>Demo hesapla gir</button>
      </div>`),
    mount(root, { signal }) {
      const enter = (user) => { toast(`Hoş geldiniz ${user.firstName}.`, { iconName: 'user' }); navigate(target); };
      bindForm($('[data-login]', root), {
        signal,
        schema: { email: emailRules, password: [rules.required('Şifrenizi yazın.')] },
        async onSubmit(values, form) {
          const result = await login(values);
          if (result.ok) { enter(result.user); return; }
          mount($('[data-problem]', root), notice(result.message, { type: 'error' }));
          form.password.value = '';
          form.password.focus();
        },
      });
      $('[data-demo]', root).addEventListener('click', () => enter(loginDemo()), { signal });
    },
  };
}

/* ------------------------------------------------------------------ üyelik */
async function registerView({ query }) {
  const target = returnPath(query);
  if (currentUser()) return { redirect: target };
  return {
    name: 'auth',
    title: 'Üye ol',
    html: layout(html`
      <h1>Üye olun</h1>
      <p class="auth__lead">Zaten üye misiniz? <a class="link" href="${link('/giris', { donus: query.donus })}">Giriş yapın</a></p>
      <form class="stack" data-register>
        <div class="form-grid">
          ${field({ name: 'firstName', label: 'Ad', extra: { autocomplete: 'given-name' } })}
          ${field({ name: 'lastName', label: 'Soyad', extra: { autocomplete: 'family-name' } })}
        </div>
        ${emailField()}
        ${field({ name: 'phone', label: 'Cep telefonu', type: 'tel', optional: true, extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
        ${newPassword('password', 'Şifre')}
        ${checkbox({ name: 'terms', label: html`<a class="link" href="#/uyelik-sozlesmesi">Üyelik sözleşmesini</a> ve <a class="link" href="#/kvkk">aydınlatma metnini</a> okudum, kabul ediyorum.` })}
        ${checkbox({ name: 'newsletter', label: 'Yeni ürün ve indirimleri e-postayla almak istiyorum.' })}
        <button type="submit" class="btn btn--block">Üye ol</button>
        <p class="tiny muted">Tanıtım sürümünde hesabınız yalnızca bu tarayıcıda tutulur. Başka yerde kullandığınız bir şifreyi yazmayın.</p>
      </form>`),
    mount(root, { signal }) {
      bindForm($('[data-register]', root), {
        signal,
        maskMap: { phone: 'phone' },
        schema: {
          firstName: [rules.required('Adınızı yazın.')],
          lastName: [rules.required('Soyadınızı yazın.')],
          email: emailRules,
          phone: [(value) => (value ? rules.phone()(value) : '')],
          password: [rules.required('Bir şifre belirleyin.'), rules.password()],
          terms: [rules.checked('Üye olmak için sözleşmeyi onaylayın.')],
        },
        async onSubmit(values, form) {
          const result = await register(values);
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast(`Hoş geldiniz ${result.user.firstName}. Üyeliğiniz hazır.`, { iconName: 'user' });
          navigate(target);
        },
      });
    },
  };
}

/* ------------------------------------------------------------------ şifre yenileme */
const forgotStart = () => html`
  <h1>Şifrenizi yenileyin</h1>
  <p class="auth__lead">Üye olurken kullandığınız e-postayı yazın, yenileme bağlantısını gönderelim.</p>
  <form class="stack" data-forgot>
    ${emailField()}
    <button type="submit" class="btn btn--block">Bağlantı gönder</button>
    <p><a class="text-btn" href="#/giris">Giriş sayfasına dön</a></p>
  </form>`;

const forgotSent = (email) => html`
  <h1>E-postanıza bakın</h1>
  <p class="auth__lead"><strong>${email}</strong> adresine kayıtlı bir hesap varsa yenileme bağlantısını gönderdik. Birkaç dakika içinde gelmezse gereksiz klasörünü kontrol edin.</p>
  ${notice(html`Tanıtım sürümünde e-posta gönderilmez. <button type="button" class="text-btn" data-continue>Bağlantıya tıklanmış gibi devam et</button>`)}
  <p><a class="text-btn" href="#/giris">Giriş sayfasına dön</a></p>`;

const forgotReset = () => html`
  <h1>Yeni şifrenizi belirleyin</h1>
  <form class="stack" data-reset>
    ${newPassword('password', 'Yeni şifre')}
    ${field({ name: 'repeat', label: 'Yeni şifre, tekrar', type: 'password', extra: { autocomplete: 'new-password' } })}
    <button type="submit" class="btn btn--block">Şifreyi kaydet</button>
  </form>`;

async function forgotView() {
  return {
    name: 'auth',
    title: 'Şifremi unuttum',
    html: layout(forgotStart()),
    mount(root, { signal }) {
      const box = $('.auth__form', root);
      const show = (content) => { mount(box, content); const heading = $('h1', box); heading.tabIndex = -1; heading.focus(); };
      bindForm($('[data-forgot]', box), {
        signal,
        schema: { email: emailRules },
        onSubmit({ email }) {
          show(forgotSent(email.trim()));
          $('[data-continue]', box).addEventListener('click', () => {
            if (!hasAccount(email)) { show(html`<h1>Bu e-postayla hesap yok</h1><p class="auth__lead">Bu tarayıcıda ${email.trim()} adresiyle açılmış bir üyelik bulamadık.</p><a class="btn btn--block" href="#/uye-ol">Üye ol</a>`); return; }
            show(forgotReset());
            const form = $('[data-reset]', box);
            bindForm(form, {
              signal,
              schema: { password: [rules.required('Yeni şifrenizi yazın.'), rules.password()], repeat: [rules.required('Şifreyi tekrar yazın.'), rules.same(() => form.password.value, 'İki şifre aynı değil.')] },
              async onSubmit({ password }) {
                await resetPassword(email, password);
                toast('Şifreniz değişti. Yeni şifrenizle giriş yapabilirsiniz.', { iconName: 'lock' });
                navigate('/giris');
              },
            });
          });
        },
      });
    },
  };
}
return { loginView, registerView, forgotView };
})();

// ---- views/account/shell.js
const m55 = (() => {
const { attrs, html } = m14;
const { on } = m0;
const { logout, subscribeSession } = m19;
const { navigate } = m1;
const { toast } = m29;
/** Hesap sayfalarının ortak kabuğu: yan menü ve çıkış */

const LINKS = [
  ['/hesabim', 'Genel bakış'],
  ['/hesabim/siparisler', 'Siparişlerim'],
  ['/favoriler', 'Favorilerim'],
  ['/hesabim/adresler', 'Adreslerim'],
  ['/hesabim/profil', 'Profil bilgilerim'],
  ['/hesabim/ayarlar', 'Hesap ayarları'],
];

/** @param {string} current - menüde işaretlenecek adres */
const accountShell = ({ user, current, content }) => html`<div class="container account">
  <aside class="account__side">
    <p class="account__who"><strong>${user.firstName} ${user.lastName}</strong><span>${user.email}</span></p>
    <nav aria-label="Hesabım"><ul class="account__nav">
      ${LINKS.map(([path, label]) => html`<li><a href="#${path}" ${attrs({ 'aria-current': path === current ? 'page' : null })}>${label}</a></li>`)}
      <li><button type="button" data-logout>Çıkış yap</button></li>
    </ul></nav>
  </aside>
  <div class="account__main">${content}</div>
</div>`;

function bindShell(root, { signal }) {
  // Telefonda menü yatay kayar; bulunulan sayfa görünür kalsın.
  const active = root.querySelector('.account__nav [aria-current]');
  if (active) { const track = active.closest('ul'); track.scrollLeft = active.parentElement.offsetLeft - track.offsetLeft - 16; }
  on(root, 'click', '[data-logout]', () => {
    logout();
    toast('Çıkış yaptınız.', { iconName: 'logout' });
  }, { signal });
  subscribeSession((id) => { if (!id) navigate('/'); }, { signal });
}
return { accountShell, bindShell };
})();

// ---- views/account/overview.js
const m56 = (() => {
const { html } = m14;
const { formatDate } = m11;
const { listAddresses } = m19;
const { publicCoupons } = m16;
const { favoriteProducts, recentProducts } = m13;
const { listOrders } = m41;
const { bindRails, productRail, railControls } = m35;
const { formatAddress } = m47;
const { icon } = m20;
const { orderItems, orderTimeline, paintOrder, statusBadge } = m52;
/** Hesabım: genel bakış */

const lastOrder = (order) => html`<section class="account-block" aria-labelledby="last-order">
  <div class="account-block__head"><h2 id="last-order">Son siparişiniz</h2><a class="text-btn" href="#/hesabim/siparisler">Bütün siparişler</a></div>
  <p class="order-meta"><a class="link" href="#/hesabim/siparisler/${order.no}">${order.no}</a><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p>
  ${orderTimeline(order)}
  ${orderItems(order)}
</section>`;

const noOrder = html`<section class="account-block" aria-labelledby="last-order">
  <div class="account-block__head"><h2 id="last-order">Siparişleriniz</h2></div>
  <p class="muted">Henüz siparişiniz yok. İlk siparişinizi verdiğinizde hazırlık ve kargo durumunu burada görürsünüz.</p>
  <a class="btn btn--outline btn--small" href="#/magaza">Ürünlere bak</a>
</section>`;

const rail = (id, title, products, href, linkLabel) => (products.length ? html`<section class="account-block" aria-labelledby="${id}-title">
  <div class="account-block__head"><h2 id="${id}-title">${title}</h2>${href ? html`<a class="text-btn" href="${href}">${linkLabel}</a>` : railControls(id, title)}</div>
  ${productRail(products.slice(0, 8), { id, label: title })}
</section>` : '');

function overviewSection({ user }) {
  const [order] = listOrders();
  const address = listAddresses().find((entry) => entry.isDefault);
  return {
    title: 'Hesabım',
    html: html`
      <h1>Merhaba ${user.firstName}</h1>
      ${order ? lastOrder(order) : noOrder}
      <div class="account-pair">
        <section aria-labelledby="address-title">
          <div class="account-block__head"><h2 id="address-title">Teslimat adresiniz</h2><a class="text-btn" href="#/hesabim/adresler">${address ? 'Değiştir' : 'Adres ekle'}</a></div>
          ${address ? html`<p class="small address-text">${formatAddress(address)}</p>` : html`<p class="muted small">Adresinizi eklerseniz ödeme sayfasında hazır gelir.</p>`}
        </section>
        <section aria-labelledby="coupons-title">
          <div class="account-block__head"><h2 id="coupons-title">Kuponlarınız</h2></div>
          <ul class="coupon-rows">${publicCoupons().map((coupon) => html`<li><button type="button" class="code" data-copy="${coupon.code}">${coupon.code}${icon('copy', 'icon--sm')}</button><span class="small">${coupon.title}<span class="tiny muted">${coupon.note}</span></span></li>`)}</ul>
        </section>
      </div>
      ${rail('account-favorites', 'Favorileriniz', favoriteProducts(), '#/favoriler', 'Hepsini gör')}
      ${rail('account-recent', 'Son baktıklarınız', recentProducts())}`,
    mount(root, { signal }) {
      if (order) paintOrder(root, order);
      bindRails(root, { signal });
    },
  };
}
return { overviewSection };
})();

// ---- components/confirm.js
const m57 = (() => {
const { html } = m14;
const { $ } = m0;
const { closeOverlay, openOverlay } = m22;
/** Geri alınamayan işlemlerden önce sorulan onay penceresi. */

/** @returns {Promise<boolean>} kullanıcı onayladıysa true */
function confirmAction({ title, text, confirmLabel, cancelLabel = 'Vazgeç' }) {
  return new Promise((resolve) => {
    let answer = false;
    const { body } = openOverlay({
      title, side: 'center', initialFocus: '[data-cancel]', onClose: () => resolve(answer),
      content: html`<p>${text}</p>
        <div class="drawer-actions">
          <button type="button" class="btn btn--outline" data-cancel>${cancelLabel}</button>
          <button type="button" class="btn btn--danger" data-confirm>${confirmLabel}</button>
        </div>`,
    });
    $('[data-cancel]', body).addEventListener('click', () => closeOverlay());
    $('[data-confirm]', body).addEventListener('click', () => { answer = true; closeOverlay(); });
  });
}
return { confirmAction };
})();

// ---- views/account/orders.js
const m58 = (() => {
const { attrs, html } = m14;
const { $, $$, mount, on } = m0;
const { formatDate, formatPrice } = m11;
const { rules } = m32;
const { getProduct } = m12;
const { canCancel, canReturn, getOrder, listOrders, reorder, setOrderStatus, trackingNo } = m41;
const { refresh } = m1;
const { openCart } = m30;
const { lineImage, totalRows } = m28;
const { confirmAction } = m57;
const { bindForm, checkbox, field } = m33;
const { icon } = m20;
const { bankDetails, orderFacts, orderItems, orderTimeline, paintOrder, statusBadge } = m52;
const { closeOverlay, openOverlay } = m22;
const { openReviewForm } = m42;
const { toast } = m29;
const { breadcrumbs, emptyState } = m24;
/** Hesabım: siparişler, sipariş detayı, iptal, iade ve yeniden sipariş */

const FILTERS = [
  ['hepsi', 'Tümü', () => true],
  ['devam', 'Devam edenler', (order) => ['odeme-bekliyor', 'alindi', 'hazirlaniyor', 'kargoda'].includes(order.status)],
  ['teslim', 'Teslim edilenler', (order) => order.status === 'teslim-edildi'],
  ['iptal', 'İptal ve iadeler', (order) => ['iptal', 'iade'].includes(order.status)],
];

function orderRow(order) {
  const count = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const thumbs = order.items.slice(0, 3).map((item, index) => ({ ...item, id: `${order.no}-${index}`, product: getProduct(item.slug) }));
  return html`<li><a class="order-row" href="#/hesabim/siparisler/${order.no}">
    <span class="order-row__media">${thumbs.map((item) => lineImage(item))}</span>
    <span class="order-row__text"><strong>${order.no}</strong><span class="small muted">${formatDate(order.createdAt)}, ${count} ürün</span></span>
    ${statusBadge(order)}
    <strong class="order-row__total">${formatPrice(order.totals.total)}</strong>
    ${icon('chevron-right', 'icon--sm')}
  </a></li>`;
}

function ordersSection() {
  const orders = listOrders();
  if (!orders.length) {
    return {
      title: 'Siparişlerim',
      html: html`<h1>Siparişlerim</h1>${emptyState({ iconName: 'box', title: 'Henüz siparişiniz yok', text: 'Sipariş verdiğinizde hazırlık ve kargo durumunu buradan izlersiniz.', action: { path: '/magaza', label: 'Ürünlere bak' } })}`,
    };
  }
  const list = (id) => {
    const rows = orders.filter(FILTERS.find(([key]) => key === id)[2]);
    return rows.length ? html`<ul class="order-list">${rows.map(orderRow)}</ul>` : html`<p class="muted account-none">Bu başlıkta siparişiniz yok.</p>`;
  };
  return {
    title: 'Siparişlerim',
    html: html`<h1>Siparişlerim</h1>
      <div class="chips" role="group" aria-label="Siparişleri süz">${FILTERS.map(([id, label, test]) => html`<button type="button" class="chip" data-filter="${id}" ${attrs({ 'aria-pressed': String(id === 'hepsi') })}>${label} <span class="chip__count">${orders.filter(test).length}</span></button>`)}</div>
      <div data-orders>${list('hepsi')}</div>`,
    mount(root, { signal }) {
      const box = $('[data-orders]', root);
      paintOrder(box, orders);
      on(root, 'click', '[data-filter]', (event, button) => {
        $$('[data-filter]', root).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
        mount(box, list(button.dataset.filter));
        paintOrder(box, orders);
      }, { signal });
    },
  };
}

/* ------------------------------------------------------------------ detay */
function orderDetailSection({ id }) {
  const order = getOrder(id);
  if (!order) {
    return { title: 'Sipariş bulunamadı', html: html`<h1>Sipariş bulunamadı</h1><p class="muted">${id} numaralı bir siparişiniz yok.</p><a class="btn btn--outline btn--small" href="#/hesabim/siparisler">Siparişlerime dön</a>` };
  }
  const delivered = order.status === 'teslim-edildi';
  const review = (item) => (delivered ? html`<button type="button" class="text-btn" data-review="${item.slug}">Değerlendir</button>` : '');
  return {
    title: `Sipariş ${order.no}`,
    html: html`
      ${breadcrumbs([{ label: 'Siparişlerim', path: '/hesabim/siparisler' }, { label: order.no }])}
      <header class="order-head">
        <div><h1>Sipariş ${order.no}</h1><p class="order-meta"><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p></div>
        <div class="order-head__actions">
          <button type="button" class="btn btn--small" data-reorder>${icon('refresh', 'icon--sm')}Yeniden sipariş ver</button>
          <button type="button" class="btn btn--outline btn--small" data-print>Yazdır</button>
        </div>
      </header>
      ${orderTimeline(order)}
      ${order.status === 'kargoda' ? html`<p class="order-track">${icon('truck')}<span>Kargo takip numarası <button type="button" class="code" data-copy="${trackingNo(order)}">${trackingNo(order)}${icon('copy', 'icon--sm')}</button></span><span class="tiny muted">Örnek numaradır.</span></p>` : ''}
      ${order.status === 'odeme-bekliyor' ? bankDetails(order) : ''}
      <section class="account-block" aria-labelledby="order-items"><h2 id="order-items">Ürünler</h2>${orderItems(order, { action: review })}</section>
      <div class="order-foot">${orderFacts(order)}${totalRows(order.totals)}</div>
      ${canCancel(order) || canReturn(order) ? html`<div class="order-end">
        ${canCancel(order) ? html`<p>Hazırlık başlamadan siparişinizi iptal edebilirsiniz.</p><button type="button" class="btn btn--danger btn--small" data-cancel-order>Siparişi iptal et</button>` : ''}
        ${canReturn(order) ? html`<p>Üründe sorun mu var, yoksa fikriniz mi değişti?</p><button type="button" class="btn btn--outline btn--small" data-return-order>İade ya da değişim talebi oluştur</button>` : ''}
      </div>` : ''}`,
    mount(root, { signal }) {
      paintOrder(root, order);
      on(root, 'click', '[data-print]', () => window.print(), { signal });
      on(root, 'click', '[data-review]', (event, button) => openReviewForm({ product: getProduct(button.dataset.review), onDone() {} }), { signal });
      on(root, 'click', '[data-reorder]', () => {
        const { added, missing } = reorder(order);
        if (added.length) openCart({ added: added[0] });
        if (missing.length) toast(`${missing.join(', ')} şu anda stokta yok.`, { iconName: 'info' });
      }, { signal });
      on(root, 'click', '[data-cancel-order]', async () => {
        const sure = await confirmAction({ title: 'Siparişi iptal et', text: `${order.no} numaralı siparişiniz iptal edilecek. Bu işlem geri alınamaz.`, confirmLabel: 'İptal et' });
        if (!sure) return;
        setOrderStatus(order.no, 'iptal');
        toast('Siparişiniz iptal edildi.', { iconName: 'info' });
        refresh();
      }, { signal });
      on(root, 'click', '[data-return-order]', () => openReturnForm(order), { signal });
    },
  };
}

const REASONS = ['Beklediğim gibi değil', 'Yanlış ürün geldi', 'Hasarlı ya da hatalı geldi', 'Rengini ya da bedenini değiştirmek istiyorum', 'Artık ihtiyacım yok'];

/** Kişiye özel ürünler yalnızca hatalı ya da hasarlıysa iade edilebilir. */
function openReturnForm(order) {
  const { body } = openOverlay({
    title: 'İade ya da değişim', side: 'center', initialFocus: 'input',
    content: html`<form class="stack">
      <div class="segmented" role="radiogroup" aria-label="Talep türü">${[['iade', 'İade'], ['degisim', 'Değişim']].map(([value, label]) => html`<label><input class="visually-hidden" type="radio" name="kind" value="${value}" ${attrs({ checked: value === 'iade' })}><span>${label}</span></label>`)}</div>
      <fieldset class="field" data-field="items"><legend class="field__label">Hangi ürünler?</legend>
        ${order.items.map((item, index) => checkbox({ name: `item-${index}`, label: html`${item.name}${item.custom ? html`<span class="tiny muted"> Kişiye özel: yalnızca hasarlı ya da hatalıysa</span>` : ''}`, checked: order.items.length === 1 }))}
        <p class="field__note"></p>
      </fieldset>
      ${field({ name: 'reason', label: 'Neden', type: 'select', options: [{ value: '', label: 'Seçin' }, ...REASONS.map((reason) => ({ value: reason, label: reason }))] })}
      ${field({ name: 'detail', label: 'Açıklama', type: 'textarea', rows: 3, optional: true, extra: { maxlength: 300 } })}
      <button type="submit" class="btn btn--block">Talebi gönder</button>
    </form>`,
  });
  const form = $('form', body);
  const chosen = (values) => order.items.filter((item, index) => values[`item-${index}`]);
  bindForm(form, {
    schema: {
      items: [(value, values) => {
        const items = chosen(values);
        if (!items.length) return 'En az bir ürün seçin.';
        return items.some((item) => item.custom) && values.reason && values.reason !== REASONS[2] ? 'Kişiye özel ürünler yalnızca hasarlı ya da hatalı geldiğinde iade edilebilir.' : '';
      }],
      reason: [rules.required('Bir neden seçin.')],
    },
    onSubmit(values) {
      setOrderStatus(order.no, 'iade', { request: { kind: values.kind, reason: values.reason, detail: values.detail.trim(), items: chosen(values).map((item) => item.slug) } });
      closeOverlay();
      toast('Talebinizi aldık.', { iconName: 'check' });
      refresh();
    },
  });
}
return { ordersSection, orderDetailSection };
})();

// ---- views/account/addresses.js
const m59 = (() => {
const { html } = m14;
const { $, on } = m0;
const { rules } = m32;
const { deleteAddress, listAddresses, saveAddress } = m19;
const { refresh } = m1;
const { addressFields, addressSchema, bindAddressFields, formatAddress, readAddress } = m47;
const { confirmAction } = m57;
const { bindForm, checkbox, field } = m33;
const { icon } = m20;
const { closeOverlay, openOverlay } = m22;
const { toast } = m29;
/** Hesabım: kayıtlı adresler */

const card = (address) => html`<li class="address-item">
  <h2>${address.title}${address.isDefault ? html`<span class="status status--kargoda">Varsayılan</span>` : ''}</h2>
  <p class="small address-text">${formatAddress(address)}</p>
  <p class="address-item__actions">
    <button type="button" class="text-btn" data-edit="${address.id}">Düzenle</button>
    <button type="button" class="text-btn" data-delete="${address.id}">Sil</button>
    ${address.isDefault ? '' : html`<button type="button" class="text-btn" data-default="${address.id}">Varsayılan yap</button>`}
  </p>
</li>`;

function openAddressForm(address = {}) {
  const isNew = !address.id;
  const { body } = openOverlay({
    title: isNew ? 'Yeni adres' : 'Adresi düzenle', side: 'center', className: 'overlay--form', initialFocus: 'input',
    content: html`<form class="stack">
      ${field({ name: 'title', label: 'Adres başlığı', value: address.title || '', extra: { placeholder: 'Ev, iş, annem…', maxlength: 24 } })}
      <div class="form-grid">${addressFields(address)}</div>
      ${address.isDefault ? '' : checkbox({ name: 'isDefault', label: 'Varsayılan teslimat adresim olsun', checked: !listAddresses().length })}
      <button type="submit" class="btn btn--block">Adresi kaydet</button>
    </form>`,
  });
  const form = $('form', body);
  const lifetime = new AbortController();
  bindAddressFields(form, { signal: lifetime.signal });
  bindForm(form, {
    maskMap: { phone: 'phone', zip: 'digits' },
    schema: { title: [rules.required('Adrese bir başlık verin.')], ...addressSchema() },
    onSubmit(values) {
      saveAddress({ ...readAddress(values), id: address.id, title: values.title.trim(), isDefault: address.isDefault || values.isDefault });
      closeOverlay();
      toast(isNew ? 'Adres eklendi.' : 'Adres güncellendi.', { iconName: 'pin' });
      refresh();
    },
  });
}

function addressesSection() {
  const addresses = listAddresses();
  return {
    title: 'Adreslerim',
    html: html`<div class="account-title"><h1>Adreslerim</h1><button type="button" class="btn btn--small" data-new>${icon('plus', 'icon--sm')}Yeni adres</button></div>
      ${addresses.length ? html`<ul class="address-list">${addresses.map(card)}</ul>` : html`<p class="muted account-none">Kayıtlı adresiniz yok. Eklediğiniz adresler ödeme sayfasında hazır gelir. Hediye gönderdiğiniz kişilerin adreslerini de buraya ekleyebilirsiniz.</p>`}`,
    mount(root, { signal }) {
      const find = (id) => listAddresses().find((address) => address.id === id);
      on(root, 'click', '[data-new]', () => openAddressForm(), { signal });
      on(root, 'click', '[data-edit]', (event, button) => openAddressForm(find(button.dataset.edit)), { signal });
      on(root, 'click', '[data-default]', (event, button) => { saveAddress({ ...find(button.dataset.default), isDefault: true }); toast('Varsayılan adresiniz değişti.', { iconName: 'pin' }); refresh(); }, { signal });
      on(root, 'click', '[data-delete]', async (event, button) => {
        const address = find(button.dataset.delete);
        if (!(await confirmAction({ title: 'Adresi sil', text: `“${address.title}” adresi hesabınızdan silinecek.`, confirmLabel: 'Sil' }))) return;
        deleteAddress(address.id);
        toast('Adres silindi.', { iconName: 'trash' });
        refresh();
      }, { signal });
    },
  };
}
return { addressesSection };
})();

// ---- views/account/profile.js
const m60 = (() => {
const { html } = m14;
const { $ } = m0;
const { rules } = m32;
const { updateUser } = m19;
const { refresh } = m1;
const { bindForm, field, setFieldError } = m33;
const { toast } = m29;
/** Hesabım: profil bilgileri */

const today = () => new Date().toISOString().slice(0, 10);

function profileSection({ user }) {
  return {
    title: 'Profil bilgilerim',
    html: html`<h1>Profil bilgilerim</h1>
      <form class="stack account-form" data-profile>
        <div class="form-grid">
          ${field({ name: 'firstName', label: 'Ad', value: user.firstName, extra: { autocomplete: 'given-name' } })}
          ${field({ name: 'lastName', label: 'Soyad', value: user.lastName, extra: { autocomplete: 'family-name' } })}
          ${field({ name: 'email', label: 'E-posta', type: 'email', value: user.email, className: 'field--wide', hint: 'Girişte ve sipariş bildirimlerinde kullanılır.', extra: { autocomplete: 'email' } })}
          ${field({ name: 'phone', label: 'Cep telefonu', type: 'tel', value: user.phone || '', optional: true, extra: { autocomplete: 'tel', inputmode: 'tel', placeholder: '05xx xxx xx xx' } })}
          ${field({ name: 'birthday', label: 'Doğum tarihi', type: 'date', value: user.birthday || '', optional: true, hint: 'Doğum gününüzde size özel kupon gönderelim.', extra: { max: today(), autocomplete: 'bday' } })}
        </div>
        <button type="submit" class="btn">Değişiklikleri kaydet</button>
      </form>`,
    mount(root, { signal }) {
      bindForm($('[data-profile]', root), {
        signal,
        maskMap: { phone: 'phone' },
        schema: {
          firstName: [rules.required('Adınızı yazın.')],
          lastName: [rules.required('Soyadınızı yazın.')],
          email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
          phone: [(value) => (value ? rules.phone()(value) : '')],
          birthday: [(value) => (value && value > today() ? 'Doğum tarihi bugünden sonra olamaz.' : '')],
        },
        onSubmit(values, form) {
          const result = updateUser({ firstName: values.firstName.trim(), lastName: values.lastName.trim(), email: values.email, phone: values.phone, birthday: values.birthday });
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast('Bilgileriniz kaydedildi.', { iconName: 'check' });
          refresh();
        },
      });
    },
  };
}
return { profileSection };
})();

// ---- views/account/settings.js
const m61 = (() => {
const { html } = m14;
const { $ } = m0;
const { clearAllStores } = m10;
const { rules } = m32;
const { changePassword, deleteAccount, updateUser } = m19;
const { refresh } = m1;
const { confirmAction } = m57;
const { bindForm, checkbox, field, setFieldError } = m33;
const { toast } = m29;
/** Hesabım: şifre, bildirim tercihleri ve veri silme */

function settingsSection({ user }) {
  // Demo hesabının başlangıçta şifresi yoktur; mevcut şifre yalnızca belirlenmişse sorulur.
  const hasPassword = Boolean(user.digest);
  return {
    title: 'Hesap ayarları',
    html: html`<h1>Hesap ayarları</h1>
      <section class="account-block" aria-labelledby="password-title"><h2 id="password-title">Şifre</h2>
        <form class="stack account-form" data-password>
          <input class="visually-hidden" type="text" name="username" value="${user.email}" autocomplete="username" tabindex="-1" aria-hidden="true" readonly>
          ${hasPassword ? field({ name: 'current', label: 'Mevcut şifre', type: 'password', extra: { autocomplete: 'current-password' } }) : ''}
          <div class="form-grid">
            ${field({ name: 'next', label: 'Yeni şifre', type: 'password', hint: 'En az 8 karakter, bir harf ve bir rakam.', extra: { autocomplete: 'new-password' } })}
            ${field({ name: 'repeat', label: 'Yeni şifre, tekrar', type: 'password', extra: { autocomplete: 'new-password' } })}
          </div>
          <button type="submit" class="btn">Şifreyi değiştir</button>
        </form>
      </section>
      <section class="account-block" aria-labelledby="notify-title"><h2 id="notify-title">Bildirimler</h2>
        <form class="stack" data-notify>
          ${checkbox({ name: 'newsletter', label: 'Yeni ürün ve indirimleri e-postayla bildir', checked: user.newsletter })}
          ${checkbox({ name: 'sms', label: 'Kargo durumunu SMS ile bildir', checked: user.sms })}
        </form>
      </section>
      <section class="account-block" aria-labelledby="data-title"><h2 id="data-title">Verileriniz</h2>
        <div class="setting"><div><h3>Demo verilerini sıfırla</h3><p class="small muted">Bu tarayıcıdaki sepet, favori, sipariş ve hesapların tamamı silinir; site ilk açıldığı hâline döner.</p></div><button type="button" class="btn btn--outline btn--small" data-reset>Sıfırla</button></div>
        <div class="setting"><div><h3>Hesabımı sil</h3><p class="small muted">Profiliniz ve kayıtlı adresleriniz silinir.</p></div><button type="button" class="btn btn--danger btn--small" data-delete-account>Hesabı sil</button></div>
      </section>`,
    mount(root, { signal }) {
      const form = $('[data-password]', root);
      bindForm(form, {
        signal,
        schema: {
          ...(hasPassword ? { current: [rules.required('Mevcut şifrenizi yazın.')] } : {}),
          next: [rules.required('Yeni şifrenizi yazın.'), rules.password()],
          repeat: [rules.required('Yeni şifreyi tekrar yazın.'), rules.same(() => form.next.value, 'İki şifre aynı değil.')],
        },
        async onSubmit(values) {
          const result = await changePassword({ current: values.current || '', next: values.next });
          if (!result.ok) { setFieldError(form, result.field, result.message); form[result.field].focus(); return; }
          toast('Şifreniz değişti.', { iconName: 'lock' });
          refresh();
        },
      });
      $('[data-notify]', root).addEventListener('change', (event) => { updateUser({ [event.target.name]: event.target.checked }); toast('Tercihiniz kaydedildi.'); }, { signal });
      $('[data-reset]', root).addEventListener('click', async () => {
        if (!(await confirmAction({ title: 'Demo verilerini sıfırla', text: 'Sepet, favoriler, siparişler ve bu tarayıcıda açılmış hesaplar silinecek. Bu işlem geri alınamaz.', confirmLabel: 'Hepsini sil' }))) return;
        clearAllStores();
        toast('Demo verileri sıfırlandı.', { iconName: 'refresh' });
      }, { signal });
      $('[data-delete-account]', root).addEventListener('click', async () => {
        if (!(await confirmAction({ title: 'Hesabı sil', text: 'Profiliniz ve kayıtlı adresleriniz silinecek. Bu işlem geri alınamaz.', confirmLabel: 'Hesabı sil' }))) return;
        deleteAccount();
        toast('Hesabınız silindi.', { iconName: 'info' });
      }, { signal });
    },
  };
}
return { settingsSection };
})();

// ---- views/account/index.js
const m62 = (() => {
const { currentUser } = m19;
const { notFoundView } = m38;
const { accountShell, bindShell } = m55;
const { overviewSection } = m56;
const { orderDetailSection, ordersSection } = m58;
const { addressesSection } = m59;
const { profileSection } = m60;
const { settingsSection } = m61;
/** Hesabım. Giriş yapılmamışsa önce giriş sayfası açılır, sonra kaldığı yere döner. */

const SECTIONS = {
  '': overviewSection,
  siparisler: ordersSection,
  adresler: addressesSection,
  profil: profileSection,
  ayarlar: settingsSection,
};

/** Her bölüm { title, html, mount?(root, { signal }) } döndürür. */
async function accountView({ params, path }) {
  if (params.section === 'favoriler') return { redirect: '/favoriler' };
  const user = currentUser();
  if (!user) return { redirect: '/giris', query: { donus: path } };
  const section = params.section === 'siparisler' && params.id ? orderDetailSection : SECTIONS[params.section];
  const page = section?.({ user, id: params.id });
  if (!page || (params.id && section !== orderDetailSection)) return notFoundView();
  return {
    name: 'account',
    title: page.title,
    html: accountShell({ user, current: params.section ? `/hesabim/${params.section}` : '/hesabim', content: page.html }),
    mount(root, context) { bindShell(root, context); page.mount?.(root, context); },
  };
}
return { accountView };
})();

// ---- views/favorites.js
const m63 = (() => {
const { html } = m14;
const { $, mount, on } = m0;
const { getProduct, bestSellers } = m12;
const { addToCart } = m17;
const { currentUser } = m19;
const { favoriteProducts, listAlerts, removeAlert, subscribeFavorites } = m13;
const { defaultOptions, needsChoice, productGrid } = m35;
const { openCart } = m30;
const { emptyState, picture } = m24;
const { accountShell, bindShell } = m55;
/** Favoriler: üyelik gerektirmez; giriş yapıldıysa hesap menüsüyle birlikte açılır. */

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

async function favoritesView() {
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
return { favoritesView };
})();

// ---- views/tracking.js
const m64 = (() => {
const { html } = m14;
const { $, mount } = m0;
const { formatDate } = m11;
const { rules } = m32;
const { DEMO_ORDERS, DEMO_USER } = m18;
const { findOrder } = m41;
const { bindForm, field } = m33;
const { notice } = m24;
const { orderFacts, orderItems, orderTimeline, paintOrder, statusBadge } = m52;
/** Üye olmadan sipariş takibi */

const result = (order) => html`<section class="tracking__result" aria-labelledby="result-title">
  <header><h2 id="result-title" tabindex="-1">Sipariş ${order.no}</h2><p class="order-meta"><span>${formatDate(order.createdAt)}</span>${statusBadge(order)}</p></header>
  ${orderTimeline(order)}
  ${orderItems(order)}
  ${orderFacts(order)}
</section>`;

async function trackingView({ query }) {
  return {
    name: 'tracking',
    title: 'Sipariş takibi',
    html: html`<div class="container tracking">
      <div class="tracking__form">
        <h1>Siparişim nerede?</h1>
        <p class="muted">Sipariş numaranızı ve sipariş verirken yazdığınız e-postayı girin.</p>
        <form class="stack" data-track>
          ${field({ name: 'no', label: 'Sipariş numarası', value: query.no || '', extra: { placeholder: 'AK-261234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' } })}
          ${field({ name: 'email', label: 'E-posta', type: 'email', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
          <button type="submit" class="btn btn--block">Siparişi göster</button>
          <p class="small muted">Denemek için <button type="button" class="text-btn" data-sample>örnek siparişi doldurun</button>.</p>
        </form>
      </div>
      <div data-result aria-live="polite"></div>
    </div>`,
    mount(root, { signal }) {
      const form = $('[data-track]', root);
      const box = $('[data-result]', root);
      bindForm(form, {
        signal,
        schema: { no: [rules.required('Sipariş numaranızı yazın.')], email: [rules.required('E-posta adresinizi yazın.'), rules.email()] },
        onSubmit({ no, email }) {
          const order = findOrder(no, email);
          if (!order) { mount(box, notice('Bu numara ve e-postayla eşleşen bir sipariş bulamadık. Numarayı onay sayfasından ya da e-postanızdan kontrol edin.', { type: 'error' })); return; }
          mount(box, result(order));
          paintOrder(box, order);
          $('#result-title', box).focus();
        },
      });
      $('[data-sample]', root).addEventListener('click', () => { form.no.value = DEMO_ORDERS[1].no; form.email.value = DEMO_USER.email; form.requestSubmit(); }, { signal });
      if (query.no) form.email.focus({ preventScroll: true });
    },
  };
}
return { trackingView };
})();

// ---- views/pages/about.js
const m65 = (() => {
const { html } = m14;
const { STORE } = m9;
const { whatsappLink } = m25;
const { icon } = m20;
const { picture } = m24;
/** Hakkımızda */

/** Bir siparişin geçtiği gerçek sıra */
const STEPS = [
  { image: 'urun/kendin-tasarla-kupa/2', title: 'Yazınıza ve fotoğrafınıza bakarız', text: 'Harf hatası, düşük çözünürlük ya da kenarda kesilen bir yüz görürsek baskıya girmeden size yazarız.' },
  { image: 'urun/nervurlu-damla-vazo/3', title: 'Basarız', text: '3D ürünler katman katman yükselir. Kupalar ısıyla preslenir, altın yaldızlı olanlar ayrıca fırınlanır.' },
  { image: 'urun/isme-ozel-zumrut-kupa/3', title: 'Elimize alıp kontrol ederiz', text: 'Rengi tutmayan, katmanı açılmış ya da yazısı kaymış ürünü paketlemeyiz, yeniden basarız.' },
  { image: 'urun/anilar-hediye-kutusu/2', title: 'Paketleriz', text: 'İsterseniz zümrüt kutuya, altın kurdeleyle. Yazdığınız notu karta basar, pakete fiyat koymayız.' },
];

async function aboutView() {
  return {
    name: 'about',
    title: 'Hakkımızda',
    html: html`
      <header class="container about-head">
        <h1>Hediyeyi raftan değil, tezgâhtan veriyoruz</h1>
        <p>${STORE.name}; isme özel hediyeler, 3D baskı ürünler ve dekoratif parçalar hazırlayan bir atölye. Siparişlerin çoğu siz “sepete ekle” dedikten sonra üretilmeye başlar.</p>
      </header>
      <div class="about-wide"><img src="assets/img/banner/hakkimizda.webp" srcset="assets/img/banner/hakkimizda-s.webp 1000w, assets/img/banner/hakkimizda.webp 2000w" sizes="100vw" width="2000" height="1100" alt="Ahşap tezgâhta beş renk low poly vazo, yeşil ahtapot, stres çarkı ve poşet klipsleri"></div>

      <section class="container about-name" aria-labelledby="name-title">
        <h2 id="name-title">Neden anka kuşu?</h2>
        <div>
          <p>Anka, masallarda küllerinden yeniden doğan kuştur. Adımızı ondan aldık, çünkü yaptığımız iş buna benziyor: bir makara iplik vazoya, düz bir kupa bir insanın kendi kupasına dönüşüyor.</p>
          <p>“${STORE.slogan}” derken kastettiğimiz de bu. Hikâyeyi biz yazmıyoruz; isim, tarih ya da fotoğraf sizden geliyor. Bizim işimiz onu düzgün basmak ve kırılmadan ulaştırmak.</p>
        </div>
      </section>

      <section class="container section section--tight" aria-labelledby="steps-title">
        <div class="section-head"><h2 id="steps-title">Siparişiniz nasıl hazırlanıyor?</h2></div>
        <ol class="making">${STEPS.map((step, index) => html`<li>
          ${picture(step.image, { sizes: '(max-width: 760px) 100vw, 25vw' })}
          <h3><span>${index + 1}</span>${step.title}</h3>
          <p>${step.text}</p>
        </li>`)}</ol>
      </section>

      <section class="about-rules" aria-labelledby="rules-title"><div class="container">
        <h2 id="rules-title">Yapmadıklarımız</h2>
        <ul>
          <li><h3>Başkasının karakterini basmayız</h3><p>Tescilli çizgi film karakterleri, kulüp armaları ve marka logoları yalnızca hak sahibi istediğinde basılır.</p></li>
          <li><h3>Fotoğrafınızı saklamayız</h3><p>Yüklediğiniz görseller siparişiniz için kullanılır. İzniniz olmadan sosyal medyada paylaşmayız.</p></li>
          <li><h3>Hatayı size ödetmeyiz</h3><p>Kişiye özel bir ürün hatalı ya da kırık gelirse ücretsiz yeniden hazırlarız.</p></li>
        </ul>
      </div></section>

      <section class="container section about-end" aria-labelledby="end-title">
        <h2 id="end-title">Aklınızda bir şey mi var?</h2>
        <p>Listede olmayan bir fikri de konuşabiliriz. Fotoğrafını ya da çizimini gönderin, yapılıp yapılamayacağını söyleyelim.</p>
        <div>
          <a class="btn btn--whatsapp" href="${whatsappLink('Merhaba, aklımda bir hediye fikri var.')}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp’tan yazın</a>
          <a class="btn btn--outline" href="${STORE.instagram.url}" target="_blank" rel="noopener">${icon('instagram')}@${STORE.instagram.handle}</a>
        </div>
      </section>`,
  };
}
return { aboutView };
})();

// ---- data/blog.js
const m66 = (() => {
/** Blog yazıları. `image` ürün klasöründeki bir görseldir; `products` yazının altında gösterilir. */
const POSTS = [
  {
    slug: 'isim-mi-tarih-mi-fotograf-mi',
    title: 'İsim mi, tarih mi, fotoğraf mı?',
    date: '2026-12-18', minutes: 4, image: 'urun/isme-ozel-zumrut-kupa/2',
    summary: 'Kişiye özel hediyede ne yazacağınıza karar vermek, ürünü seçmekten zor olabiliyor. Üç basit soru işi kolaylaştırıyor.',
    products: ['isme-ozel-zumrut-kupa', 'altin-cerceve', 'pleksi-plaket', 'plaka-anahtarlik'],
    blocks: [
      { p: 'Kişiye özel bir hediyenin değeri üzerindeki yazıdan gelir. Aynı kupa, doğru cümleyle yıllarca saklanır; yanlış cümleyle dolabın arkasına gider. Karar verirken şu üç soruyu sorun.' },
      { h: 'Her gün mü kullanacak, saklayacak mı?' },
      { p: 'Her gün elinde olacak bir şeyde kısa yazı daha iyidir. Kupada isim yeterli. Saklanacak bir şeyde ise tarih ve yer anlam kazanır: çerçevenin altına yazılan “Bozcaada, 2019” on yıl sonra bile bir şey anlatır.' },
      { h: 'Başkaları görünce rahat eder mi?' },
      { p: 'Ofiste kullanacağı kupaya özel bir cümle yazarsanız ofise götüremez. Aranızdaki şakayı kupaya değil, not kartına yazın.' },
      { h: 'Fotoğraf tek başına yetiyor mu?' },
      { p: 'İyi bir fotoğraf genellikle açıklama istemez. Yüzleri net, arkası sade bir kare seçin. Yazı eklemek istiyorsanız iki ya da üç kelimeyi geçmeyin.' },
      { p: 'Hâlâ kararsızsanız ismi seçin. İnsan kendi adını görmekten sıkılmıyor.' },
    ],
  },
  {
    slug: 'kokulu-mum-nasil-yakilir',
    title: 'Kokulu mumu ortasından çökmeden yakmak',
    date: '2026-12-04', minutes: 3, image: 'urun/orman-amberi-mum/2',
    summary: 'Mumun ortası çukurlaşıyor, kenarları olduğu gibi kalıyorsa sorun mumda değil, ilk yakışta.',
    products: ['orman-amberi-mum', 'damla-tealight-mumluk', 'sarmal-oda-kokusu'],
    blocks: [
      { p: 'Mum ilk yakıldığı günü hatırlar. İlk seferde yalnızca ortası erirse sonraki yakışlarda da hep o çukurdan devam eder ve mumun yarısı boşa gider.' },
      { h: 'İlk yakış' },
      { p: 'Yüzeyin tamamı eriyip bardağın kenarına ulaşana kadar bekleyin. 8 santimlik bir bardakta bu yaklaşık iki saat sürer. Vaktiniz yoksa o gün yakmayın.' },
      { h: 'Fitili kısaltın' },
      { p: 'Her yakıştan önce fitili 5 milimetreye kısaltın. Uzun fitil is yapar, alevi büyütür ve mumu gereğinden hızlı bitirir.' },
      { h: 'Dört saatten uzun yakmayın' },
      { p: 'Bardak ısındıkça koku güçlenmez, tersine bozulur. Söndürüp soğumasını bekleyin.' },
      { h: 'Bitince bardağı atmayın' },
      { p: 'Dipte yarım santim kaldığında yakmayı bırakın. Bardağa ılık su koyun, kalan mum yüzeye çıkar. Yıkayıp kalemlik ya da küçük bir vazo olarak kullanabilirsiniz.' },
    ],
  },
  {
    slug: 'pla-nedir',
    title: '3D baskı ürünler neden katmanlı görünür?',
    date: '2026-11-20', minutes: 4, image: 'urun/nervurlu-damla-vazo/3',
    summary: 'Vazolarımızın üzerindeki ince çizgiler kusur değil. Nasıl oluştuklarını ve ürünlerin nasıl korunacağını anlattık.',
    products: ['nervurlu-damla-vazo', 'prizma-low-poly-vazo', 'low-poly-kartal-biblo', 'dalga-yivli-vazo'],
    blocks: [
      { p: '3D yazıcı, erimiş plastiği ince bir iplik gibi serer ve üst üste koyarak yükselir. Her katman yaklaşık çeyrek milimetredir. 22 santimlik bir vazo bu yüzden 900’e yakın katmandan oluşur.' },
      { h: 'Malzeme: PLA' },
      { p: 'PLA, mısır ve şeker kamışı gibi bitkilerin nişastasından üretilen bir plastiktir. Serttir, boyanmadan renklidir ve basılırken ağır koku çıkarmaz.' },
      { h: 'Sevmediği tek şey: ısı' },
      { p: '55 derecenin üzerinde yumuşamaya başlar. Bulaşık makinesi, radyatörün üstü ve yazın güneşte kalan araba uygun yerler değildir. Oda sıcaklığında yıllarca biçimini korur.' },
      { h: 'Temizlik' },
      { p: 'Kuru ve yumuşak bir fırça yeterli. Leke olursa ılık suyla nemlendirilmiş bez kullanın, ovalamayın.' },
    ],
  },
  {
    slug: 'ogretmene-hediye',
    title: 'Öğretmene hediye seçerken işe yarayan küçük kurallar',
    date: '2026-11-06', minutes: 3, image: 'urun/kapusonlu-kalemlik/2',
    summary: 'Sınıfça alınacak hediyede hem öğretmeni hem de velileri rahat ettiren birkaç öneri.',
    products: ['ogretmenler-gunu-kupasi', 'kapusonlu-kalemlik', 'pleksi-plaket', 'sarmal-oda-kokusu'],
    blocks: [
      { p: 'Öğretmenlerin dolabında genellikle çok sayıda kupa olur. Kupa almayın demiyoruz; ama üzerinde adı ve branşı yazan kupa, o yığının içinden çıkıp masaya gelir.' },
      { h: 'Masada işe yarayan şeyler' },
      { p: 'Kalemlik, not tahtası, küçük bir saksı. Sınıfta her gün kullanılan bir hediye, pahalı bir hediyeden daha çok hatırlanır.' },
      { h: 'Birlikte alıyorsanız' },
      { p: 'Tek ve kalıcı bir şey seçin. Plaketin alt satırına sınıfın adını ve yılı yazdırın: “4-B, 2026”. Çocukların imzaladığı bir kart da ekleyin.' },
      { h: 'Zamanlama' },
      { p: 'Kasım ayının ikinci yarısı en yoğun dönemimiz. Kişiye özel ürünlerde 24 Kasım’dan en az on gün önce sipariş verin.' },
    ],
  },
];

const getPost = (slug) => POSTS.find((post) => post.slug === slug);
return { POSTS, getPost };
})();

// ---- views/pages/blog.js
const m67 = (() => {
const { html } = m14;
const { formatDate } = m11;
const { POSTS, getPost } = m66;
const { getProducts } = m12;
const { productGrid } = m35;
const { richText } = m49;
const { breadcrumbs, picture } = m24;
const { notFoundView } = m38;
/** Blog listesi ve yazı sayfası */

const meta = (post) => html`<p class="post-meta"><time datetime="${post.date}">${formatDate(post.date)}</time><span>${post.minutes} dakikalık okuma</span></p>`;

const card = (post, { lead = false } = {}) => html`<article class="post-card ${lead ? 'post-card--lead' : ''}">
  <a class="post-card__media" href="#/blog/${post.slug}" tabindex="-1" aria-hidden="true">${picture(post.image, { sizes: lead ? '(max-width: 760px) 100vw, 55vw' : '(max-width: 760px) 100vw, 33vw', eager: lead })}</a>
  <div>
    ${meta(post)}
    <h2><a href="#/blog/${post.slug}">${post.title}</a></h2>
    <p>${post.summary}</p>
  </div>
</article>`;

async function blogView() {
  const [first, ...rest] = POSTS;
  return {
    name: 'blog',
    title: 'Blog',
    html: html`<div class="container blog">
      <header class="blog__head"><h1>Atölye notları</h1><p>Hediye seçerken, bakım yaparken ve kişiye özel sipariş verirken işinize yarayacak kısa yazılar.</p></header>
      ${card(first, { lead: true })}
      <div class="blog__rest">${rest.map((post) => card(post))}</div>
    </div>`,
  };
}

async function postView({ params }) {
  const post = getPost(params.slug);
  if (!post) return notFoundView();
  const others = POSTS.filter((entry) => entry !== post).slice(0, 2);
  return {
    name: 'post',
    title: post.title,
    html: html`<article class="container post">
        ${breadcrumbs([{ label: 'Blog', path: '/blog' }, { label: post.title }])}
        <header class="post__head"><h1>${post.title}</h1>${meta(post)}</header>
        <div class="post__media">${picture(post.image, { sizes: '(max-width: 760px) 100vw, 70vw', eager: true })}</div>
        <div class="prose post__body"><p class="prose__lead">${post.summary}</p>${richText(post.blocks)}</div>
      </article>
      <section class="container section section--tight" aria-labelledby="post-products"><div class="section-head"><h2 id="post-products">Yazıda geçen ürünler</h2></div>${productGrid(getProducts(post.products))}</section>
      <section class="container section section--tight" aria-labelledby="post-more"><div class="section-head"><h2 id="post-more">Diğer yazılar</h2><a class="link" href="#/blog">Hepsi</a></div><div class="blog__rest blog__rest--two">${others.map((entry) => card(entry))}</div></section>`,
  };
}
return { blogView, postView };
})();

// ---- views/pages/contact.js
const m68 = (() => {
const { html } = m14;
const { $, mount } = m0;
const { rules } = m32;
const { STORE } = m9;
const { currentUser } = m19;
const { whatsappLink } = m25;
const { bindForm, field } = m33;
const { icon } = m20;
/** İletişim: form tanıtım sürümünde sunucuya gitmez; yazılan mesaj istenirse WhatsApp’a taşınır. */

const TOPICS = ['Siparişimle ilgili', 'Kişiye özel ürün', 'Kurumsal ya da toplu sipariş', 'İade ve değişim', 'Diğer'];

const row = (name, title, content) => html`<li>${icon(name)}<div><h2>${title}</h2><p>${content}</p></div></li>`;

const sent = (values) => {
  const message = [`Merhaba, ben ${values.name.trim()}.`, `Konu: ${values.topic}`, values.order.trim() ? `Sipariş: ${values.order.trim()}` : '', values.message.trim()].filter(Boolean).join('\n');
  return html`<div class="contact__sent" role="status">
    <h2 tabindex="-1">Mesajınız hazır</h2>
    <p>Bu tanıtım sürümünde form sunucuya gönderilmiyor. Gerçek mağazada mesajınız bize ulaşır, yanıt <strong>${values.email.trim()}</strong> adresine gelir.</p>
    <p>Beklemek istemiyorsanız aynı mesajı WhatsApp’tan gönderebilirsiniz.</p>
    <a class="btn btn--whatsapp" href="${whatsappLink(message)}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp’ta aç</a>
    <button type="button" class="text-btn" data-again>Yeni mesaj yaz</button>
  </div>`;
};

function form() {
  const user = currentUser();
  return html`<form class="stack" data-contact>
    <div class="form-grid">
      ${field({ name: 'name', label: 'Ad soyad', value: user ? `${user.firstName} ${user.lastName}` : '', extra: { autocomplete: 'name' } })}
      ${field({ name: 'email', label: 'E-posta', type: 'email', value: user?.email || '', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      ${field({ name: 'topic', label: 'Konu', type: 'select', options: [{ value: '', label: 'Seçin' }, ...TOPICS.map((topic) => ({ value: topic, label: topic }))] })}
      ${field({ name: 'order', label: 'Sipariş numarası', optional: true, extra: { placeholder: 'AK-261234', autocomplete: 'off' } })}
      ${field({ name: 'message', label: 'Mesajınız', type: 'textarea', rows: 6, className: 'field--wide', extra: { maxlength: 1000 } })}
    </div>
    <button type="submit" class="btn">Gönder</button>
  </form>`;
}

async function contactView() {
  return {
    name: 'contact',
    title: 'İletişim',
    html: html`<div class="container contact">
      <div class="contact__main">
        <h1>Bize yazın</h1>
        <p class="contact__lead">Sorunuzun cevabı <a class="link" href="#/sss">sıkça sorulan sorularda</a> da olabilir. Hafta içi gelen mesajları aynı gün yanıtlıyoruz.</p>
        <div data-box>${form()}</div>
      </div>
      <aside class="contact__side" aria-label="İletişim bilgileri">
        <ul>
          ${row('whatsapp', 'WhatsApp', html`<a class="link" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">Sohbet başlatın</a>. En hızlı yanıt aldığınız yer.`)}
          ${row('phone', 'Telefon', html`<a class="link" href="tel:${STORE.phone.replace(/\s/g, '')}">${STORE.phone}</a>`)}
          ${row('mail', 'E-posta', html`<a class="link" href="mailto:${STORE.email}">${STORE.email}</a>`)}
          ${row('clock', 'Çalışma saatleri', STORE.hours)}
          ${row('pin', 'Adres', html`${STORE.address}<br><span class="small muted">Gelmeden önce haber verin, her zaman atölyede olmuyoruz.</span>`)}
          ${row('instagram', 'Instagram', html`<a class="link" href="${STORE.instagram.url}" target="_blank" rel="noopener">@${STORE.instagram.handle}</a>`)}
        </ul>
        <p class="tiny muted">Telefon, e-posta ve adres örnektir; yayına almadan önce gerçek bilgilerle değiştirilecek.</p>
      </aside>
    </div>`,
    mount(root, { signal }) {
      const box = $('[data-box]', root);
      const start = () => bindForm($('[data-contact]', box), {
        signal,
        schema: {
          name: [rules.required('Adınızı yazın.')],
          email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
          topic: [rules.required('Bir konu seçin.')],
          message: [rules.required('Mesajınızı yazın.'), rules.minLength(10, 'Biraz daha ayrıntı verin (en az 10 karakter).')],
        },
        onSubmit(values) {
          mount(box, sent(values));
          $('h2', box).focus();
          $('[data-again]', box).addEventListener('click', () => { mount(box, form()); start(); $('input', box).focus(); });
        },
      });
      start();
    },
  };
}
return { contactView };
})();

// ---- data/faq.js
const m69 = (() => {
const { formatPriceShort } = m11;
const { RULES, SHIPPING_METHODS } = m9;
/** Sıkça sorulan sorular. Metinlerde [yazı](/adres) biçiminde site içi bağlantı kullanılabilir. */

const FAQ = [
  {
    id: 'kisiye-ozel', title: 'Kişiye özel ürünler',
    items: [
      { q: 'Yazdığım isim ürünün üzerinde nasıl duracak?', a: 'Canlı önizlemesi olan ürünlerde yazdıkça ürünün üzerinde görürsünüz. Fotoğraf yüklenen ürünlerde baskıya girmeden önce görseli kontrol ederiz; bir sorun görürsek size yazarız.' },
      { q: 'Fotoğrafımın kalitesi yeterli mi?', a: 'Kısa kenarı en az 1000 piksel olan fotoğraflar iyi sonuç verir. Ekran görüntüsü ya da WhatsApp’tan gelen küçültülmüş dosya yerine telefonunuzdaki asıl fotoğrafı yükleyin.' },
      { q: 'Siparişten sonra yazıyı değiştirebilir miyim?', a: 'Hazırlık başlamadan önce evet. Sipariş numaranızla birlikte [iletişim](/iletisim) sayfasından yazın. Durumu “Hazırlanıyor” olan siparişlerde değişiklik yapamıyoruz.' },
      { q: 'Türkçe karakterler basılıyor mu?', a: 'Evet. ğ, ı, İ, ş, ç, ö ve ü harflerinin tamamı bütün yazı tiplerimizde vardır.' },
    ],
  },
  {
    id: 'siparis', title: 'Sipariş ve ödeme',
    items: [
      { q: 'Üye olmadan sipariş verebilir miyim?', a: 'Evet. Üye olursanız siparişlerinizi takip edebilir, adresinizi tekrar yazmak zorunda kalmazsınız.' },
      { q: 'Hangi ödeme yöntemlerini kabul ediyorsunuz?', a: 'Kredi ve banka kartı, havale ya da EFT ve kapıda ödeme. Kapıda ödemede kargo firmasının hizmet bedeli eklenir; tutarı ödeme adımında görürsünüz.' },
      { q: 'WhatsApp’tan sipariş verebilir miyim?', a: 'Evet. Ürün sayfasındaki “WhatsApp ile sipariş ver” düğmesi ürün adını, seçiminizi ve yazınızı mesaja hazır olarak ekler.' },
      { q: 'Kupon kodunu nereye yazacağım?', a: 'Sepet sayfasındaki sipariş özetinde “Kupon kodu” alanı var. Aynı siparişte tek kupon kullanılabilir.' },
    ],
  },
  {
    id: 'kargo', title: 'Kargo ve teslimat',
    items: [
      { q: 'Siparişim ne zaman gelir?', a: 'Her ürünün hazırlanma süresi kendi sayfasında yazar. Kargoya verildikten sonra illere göre 1–4 iş günü sürer. Ürün sayfasında ilinizi seçerseniz tahmini tarihi görürsünüz.' },
      { q: 'Kargo ücreti ne kadar?', a: `Standart kargo ${formatPriceShort(SHIPPING_METHODS[0].price)}. Sepetiniz ${formatPriceShort(RULES.freeShippingLimit)} ve üzerindeyse ücretsiz.` },
      { q: 'Hediyeyi doğrudan başkasına gönderebilir miyim?', a: 'Evet. Sepette “Hediye paketi olsun” seçeneğini işaretleyin, teslimat adresine alıcının adresini yazın. Pakete fiyat bilgisi koymayız, notunuzu karta basarız.' },
    ],
  },
  {
    id: 'iade', title: 'İade ve değişim',
    items: [
      { q: 'İade süresi kaç gün?', a: `Teslim aldığınız günden itibaren ${RULES.returnDays} gün. Ürünün kullanılmamış ve kutusunda olması gerekir. Ayrıntılar [iade ve değişim](/iade-degisim) sayfasında.` },
      { q: 'Kişiye özel ürünleri iade edebilir miyim?', a: 'İsim ya da fotoğraf basılmış ürünler başkasına satılamadığı için cayma hakkı kapsamında değildir. Hatalı ya da hasarlı gelirse ücretsiz yeniden üretir ya da ödemenizi iade ederiz.' },
      { q: 'Ürün kırık geldi, ne yapmalıyım?', a: 'Kutunun ve ürünün fotoğrafını çekip 3 gün içinde [bize gönderin](/iletisim). Kargo tutanağı tutturduysanız ekleyin, süreç hızlanır.' },
    ],
  },
  {
    id: 'urunler', title: 'Ürünler ve bakım',
    items: [
      { q: '3D baskı ürünler dayanıklı mı?', a: 'Günlük kullanımda evet. PLA sert bir malzemedir, ama 55 °C üzerinde yumuşar. Güneşte kalan araba torpidosu ve bulaşık makinesi uygun değildir.' },
      { q: 'Üzerindeki ince çizgiler normal mi?', a: 'Evet. Ürünler katman katman basıldığı için yakından bakınca katman izleri görünür. Kusur değil, üretim biçiminin izidir.' },
      { q: 'Vazolara su koyabilir miyim?', a: '3D baskı vazolar kuru çiçek içindir. Taze çiçek kullanacaksanız içine ince bir cam tüp yerleştirin.' },
    ],
  },
];
return { FAQ };
})();

// ---- views/pages/faq.js
const m70 = (() => {
const { html } = m14;
const { $, $$, scrollStyle } = m0;
const { normalize } = m11;
const { FAQ } = m69;
const { whatsappLink } = m25;
const { icon } = m20;
const { inline } = m49;
const { accordion } = m24;
/** Sıkça sorulan sorular: yazdıkça süzülür. */

async function faqView() {
  return {
    name: 'faq',
    title: 'Sıkça sorulan sorular',
    html: html`<div class="container doc">
      <aside class="doc__side" aria-label="Konular">
        <ul>${FAQ.map((group) => html`<li><button type="button" data-group="${group.id}">${group.title}</button></li>`)}</ul>
      </aside>
      <div class="doc__main">
        <h1>Sıkça sorulan sorular</h1>
        <label class="shop-search faq-search">${icon('search', 'icon--sm')}<span class="visually-hidden">Sorularda ara</span><input type="search" data-faq-search placeholder="Örneğin: iade, kargo, fotoğraf" autocomplete="off"></label>
        <p class="faq-status small muted" role="status" data-faq-status></p>
        ${FAQ.map((group) => html`<section class="faq-group" id="sss-${group.id}" data-faq-group aria-labelledby="t-${group.id}">
          <h2 id="t-${group.id}" tabindex="-1">${group.title}</h2>
          ${accordion(group.items.map((item) => ({ title: item.q, body: html`<p>${inline(item.a)}</p>` })), { open: -1 })}
        </section>`)}
        <div class="doc__help"><p><strong>Cevabı bulamadınız mı?</strong> Sipariş numaranızı da ekleyerek yazın, birlikte bakalım.</p>
          <a class="btn btn--whatsapp btn--small" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">${icon('whatsapp', 'icon--sm')}WhatsApp</a>
          <a class="btn btn--outline btn--small" href="#/iletisim">İletişim formu</a></div>
      </div>
    </div>`,
    mount(root, { signal }) {
      const items = $$('.accordion__item', root).map((element) => ({ element, text: normalize(element.textContent) }));
      const status = $('[data-faq-status]', root);
      $('[data-faq-search]', root).addEventListener('input', (event) => {
        const words = normalize(event.target.value).split(' ').filter(Boolean);
        let count = 0;
        items.forEach(({ element, text }) => {
          const match = words.every((word) => text.includes(word));
          element.hidden = !match;
          if (match) count += 1;
          else element.open = false;
        });
        $$('[data-faq-group]', root).forEach((group) => { group.hidden = !$$('.accordion__item', group).some((element) => !element.hidden); });
        status.textContent = !words.length ? '' : count ? `${count} soru bulundu.` : 'Bu kelimeyle soru yok. Başka bir kelime deneyin ya da bize yazın.';
      }, { signal });
      root.addEventListener('click', (event) => {
        const button = event.target.closest('[data-group]');
        if (!button) return;
        const heading = $(`#t-${button.dataset.group}`, root);
        heading.scrollIntoView({ block: 'start', behavior: scrollStyle() });
        heading.focus({ preventScroll: true });
      }, { signal });
    },
  };
}
return { faqView };
})();

// ---- views/pages/policy.js
const m71 = (() => {
const { attrs, html } = m14;
const { formatDate } = m11;
const { POLICIES, POLICY_GROUPS } = m48;
const { DRAFT_NOTE } = m50;
const { richText } = m49;
const { notice } = m24;
/** Yardım ve sözleşme sayfaları; metinler data/policies.js içindedir. */

const EXTRA = { yardim: [['/sss', 'Sıkça sorulan sorular'], ['/siparis-takip', 'Sipariş takibi']] };

const sideNav = (current) => html`<aside class="doc__side"><nav aria-label="Yardım ve sözleşmeler">
  ${Object.entries(POLICY_GROUPS).map(([id, title]) => html`<h2>${title}</h2>
    <ul>${Object.entries(POLICIES).filter(([, policy]) => policy.group === id).map(([slug, policy]) => html`<li><a href="#/${slug}" ${attrs({ 'aria-current': slug === current ? 'page' : null })}>${policy.title}</a></li>`)}
    ${(EXTRA[id] || []).map(([path, label]) => html`<li><a href="#${path}">${label}</a></li>`)}</ul>`)}
</nav></aside>`;

const policyView = (slug) => async () => {
  const policy = POLICIES[slug];
  return {
    name: 'policy',
    title: policy.title,
    html: html`<div class="container doc">
      ${sideNav(slug)}
      <article class="doc__main">
        <h1>${policy.title}</h1>
        <p class="doc__lead">${policy.intro}</p>
        ${policy.draft ? notice(DRAFT_NOTE) : ''}
        <div class="prose">${richText(policy.blocks)}</div>
        <p class="tiny muted doc__date">Son güncelleme: ${formatDate(policy.updated)}</p>
      </article>
    </div>`,
  };
};
return { policyView };
})();

// ---- main.js
const m72 = (() => {
const { $, on } = m0;
const { fallback, onRoute, parseHash, route, startRouter } = m1;
const catalog = m12;
const { subscribeFavorites } = m13;
const { mountHeader } = m31;
const { mountFloating, mountFooter } = m34;
const { bindProductCards, syncFavorites } = m35;
const { bindPasswordToggles } = m33;
const { toast } = m29;
const { homeView } = m36;
const { categoryView, collectionView, searchView, storeView } = m39;
const { productView } = m45;
const { cartView } = m46;
const { checkoutView } = m51;
const { confirmationView } = m53;
const { forgotView, loginView, registerView } = m54;
const { accountView } = m62;
const { favoritesView } = m63;
const { trackingView } = m64;
const { aboutView } = m65;
const { blogView, postView } = m67;
const { contactView } = m68;
const { faqView } = m70;
const { policyView } = m71;
const { notFoundView } = m38;
const { POLICIES } = m48;
/** Uygulama girişi: kataloğu yükler, sabit bölümleri kurar, adresleri görünümlere bağlar. */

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
return {  };
})();
})();
