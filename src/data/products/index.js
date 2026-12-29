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
import print3d from './3d-baski.js';
import decor from './dekoratif.js';
import gifts from './hediyelik.js';
import custom from './kisiye-ozel.js';

const withCategory = (list, category) => list.map((product) => ({ ...product, category }));

export const PRODUCTS = [
  ...withCategory(print3d, '3d-baski'),
  ...withCategory(decor, 'dekoratif'),
  ...withCategory(gifts, 'hediyelik'),
  ...withCategory(custom, 'kisiye-ozel'),
];

/** Ürün sayfasındaki “Birlikte alınanlar” kutusu. Yazı ya da beden istemeyen ürünler seçilir ki tek tıkla eklenebilsin. */
export const BUNDLES = {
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
