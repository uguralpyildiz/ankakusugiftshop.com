/** Sıkça sorulan sorular. Metinlerde [yazı](/adres) biçiminde site içi bağlantı kullanılabilir. */
import { formatPriceShort } from '../lib/format.js';
import { RULES, SHIPPING_METHODS } from './store-info.js';

export const FAQ = [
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
