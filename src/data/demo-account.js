/**
 * “Demo hesapla gir” düğmesinin açtığı örnek üyelik.
 * Kişi, adres ve siparişler kurgusaldır.
 */
export const DEMO_USER = {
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

export const DEMO_ADDRESSES = [
  { id: 'adr-ev', title: 'Ev', name: 'Elif Yılmaz', phone: '0500 000 00 00', city: 'İzmir', district: 'Karşıyaka', line: 'Örnek Mahallesi, Çınar Sokak No: 12, Daire 5', zip: '35600', isDefault: true },
  { id: 'adr-is', title: 'İş', name: 'Elif Yılmaz', phone: '0500 000 00 00', city: 'İzmir', district: 'Konak', line: 'Örnek Caddesi No: 48, Kat 3', zip: '35250', isDefault: false },
];

/** Siparişler: gün farkı bugüne göre hesaplanır, böylece demo her açıldığında güncel görünür. */
export const DEMO_ORDERS = [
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
