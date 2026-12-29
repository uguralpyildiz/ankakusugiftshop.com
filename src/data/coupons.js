/**
 * Demo kuponlar.
 * type: 'percent' yüzde, 'fixed' tutar, 'shipping' ücretsiz standart kargo
 * min: en düşük sepet tutarı, max: en fazla indirim, category: yalnızca bu kategoriye uygulanır
 */
export const COUPONS = [
  { code: 'HOSGELDIN10', type: 'percent', value: 10, max: 150, min: 300, title: 'İlk alışverişe %10 indirim', note: '300 TL ve üzeri, en fazla 150 TL', public: true },
  { code: 'ANKA50', type: 'fixed', value: 50, min: 600, title: '50 TL indirim', note: '600 TL ve üzeri sepetlerde', public: true },
  { code: 'KARGOBIZDEN', type: 'shipping', value: 0, min: 250, title: 'Standart kargo ücretsiz', note: '250 TL ve üzeri sepetlerde', public: true },
  { code: 'KISIYEOZEL15', type: 'percent', value: 15, max: 200, min: 0, category: 'kisiye-ozel', title: 'Kişiye özel ürünlerde %15', note: 'Yalnızca kişiye özel ürünlere uygulanır, en fazla 200 TL', public: true },
  { code: 'YAZ26', type: 'percent', value: 20, min: 0, title: 'Yaz indirimi', note: '', expires: '2026-08-31' },
];
