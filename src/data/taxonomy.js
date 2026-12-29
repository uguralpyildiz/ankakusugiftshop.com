/** Kategoriler, markalar, renkler ve filtrelerde kullanılan özellikler. */
export const CATEGORIES = [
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

export const BRANDS = [
  { id: 'anka-kusu', name: 'Anka Kuşu' },
  { id: 'anka-atolye', name: 'Anka Atölye' },
  { id: 'anka-ev', name: 'Anka Ev' },
  { id: 'anka-baski', name: 'Anka Baskı' },
];

/** anahtar: [görünen ad, renk örneği, (ikinci renk), filtre ailesi] */
export const VARIANTS = {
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

export const COLOR_FAMILIES = [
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

export const RECIPIENTS = [
  { id: 'sevgiliye', name: 'Sevgiliye' },
  { id: 'anneye', name: 'Anneye' },
  { id: 'babaya', name: 'Babaya' },
  { id: 'arkadasa', name: 'Arkadaşa' },
  { id: 'ogretmene', name: 'Öğretmene' },
  { id: 'cocuga', name: 'Çocuğa' },
  { id: 'is-yerine', name: 'İş yerine' },
];

export const OCCASIONS = [
  { id: 'dogum-gunu', name: 'Doğum günü' },
  { id: 'yildonumu', name: 'Yıl dönümü' },
  { id: 'yeni-ev', name: 'Yeni ev' },
  { id: 'ozel-gunler', name: 'Anneler, Babalar ve Öğretmenler Günü' },
  { id: 'icinden-geldi', name: 'Bir sebebi yok' },
];

export const MATERIALS = [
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

export const getCategory = (id) => categoryIndex.get(id);
export const getBrand = (id) => brandIndex.get(id);
export const getSub = (categoryId, subId) => getCategory(categoryId)?.subs.find((sub) => sub.id === subId);
export const getVariant = (key) => VARIANTS[key];
