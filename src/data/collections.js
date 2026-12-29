/** Kategorilerin dışında, elle seçilmiş ürün grupları. */
export const COLLECTIONS = [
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

export const getCollection = (id) => COLLECTIONS.find((collection) => collection.id === id);
