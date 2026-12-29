/**
 * Mağaza bilgileri ve ticari kurallar tek yerde durur.
 * ÖRNEK olarak işaretli alanlar yayına almadan önce gerçek bilgilerle değiştirilmelidir.
 */
export const STORE = {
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

export const RULES = {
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

export const SHIPPING_METHODS = [
  { id: 'standart', name: 'Standart kargo', note: 'Kargoya verildikten sonra 1–4 iş günü', price: 79.9, freeOverLimit: true, days: [1, 4] },
  { id: 'hizli', name: 'Hızlı kargo', note: 'Kargoya verildikten sonra ertesi iş günü', price: 129.9, freeOverLimit: false, days: [1, 1] },
];

export const PAYMENT_METHODS = [
  { id: 'kart', name: 'Kredi veya banka kartı', note: 'Visa, Mastercard, Troy ve American Express' },
  { id: 'havale', name: 'Havale veya EFT', note: 'Ödemeniz ulaşınca hazırlığa başlarız' },
  { id: 'kapida', name: 'Kapıda ödeme', note: 'Teslimatta nakit veya kartla' },
];

/** Vade farksız taksit seçenekleri; alt sınır sepet toplamına göre uygulanır. */
export const INSTALLMENTS = [
  { count: 1, min: 0 },
  { count: 2, min: 500 },
  { count: 3, min: 500 },
  { count: 6, min: 1500 },
];
