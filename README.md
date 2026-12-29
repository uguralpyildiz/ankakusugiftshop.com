# Anka Kuşu Gift Shop: demo mağaza

Müşterinin gördüğü alışveriş sitesinin tamamı: ana sayfa, kategoriler, ürün sayfaları, sepet, ödeme, hesap ve yardım sayfaları.
Bu aşamada yönetim paneli, sunucu ve veritabanı yoktur. Gerçek sipariş ve ödeme alınmaz.

## Açmak için

- **`baslat.bat` dosyasına çift tıklayın.** Site tarayıcıda açılır. Kapatmak için açılan siyah pencereyi kapatın.
- Bilgisayarda Python yoksa ya da dosyayı başka birine gönderdiyseniz **`index.html` dosyasına çift tıklamak** da yeterlidir.

Kurulum gerekmez. İnternet yalnızca yazı tipleri (Google Fonts) için kullanılır; bağlantı yoksa site yedek yazı tipleriyle açılır.

## Sunumda deneyebilecekleriniz

| Ne | Nasıl |
| --- | --- |
| İsme özel kupa | Ana sayfada “Bir isim yazın, kupada görün” bölümü ya da İsme Özel Zümrüt Kupa sayfası |
| Fotoğraf yükleme | Kendin Tasarla Kupa. Fotoğraf bilgisayardan çıkmaz |
| Kuponlar | `HOSGELDIN10`, `ANKA50`, `KARGOBIZDEN`, `KISIYEOZEL15`. `YAZ26` süresi dolmuş örnektir |
| Hazır hesap | Giriş sayfasında “Demo hesapla gir”. Şifre gerekmez |
| Sipariş takibi | Sipariş numarası `AK-260954`, e-posta `elif@ornek.com`. Sayfadaki “örnek siparişi doldurun” bağlantısı ikisini de yazar |
| Kartla ödeme | Ödeme sayfasında “Örnek kartı doldur”. **Gerçek kart bilgisi yazmayın** |
| Baştan başlamak | Hesabım, Hesap ayarları, “Demo verilerini sıfırla” |

## Yayına almadan önce değiştirilecekler

| Konu | Yer |
| --- | --- |
| Telefon, WhatsApp, e-posta, adres, çalışma saatleri, unvan, IBAN | `src/data/store-info.js`, `STORE` |
| Kargo ücreti, ücretsiz kargo sınırı, kapıda ödeme ve hediye paketi bedeli | `src/data/store-info.js`, `RULES` ve `SHIPPING_METHODS` |
| Ürün adları, açıklamalar, fiyatlar, stoklar | `src/data/products/` |
| Müşteri yorumları ve puanlar. **Hepsi örnektir, gerçek yorum değildir** | `src/data/reviews.js` |
| Sözleşme ve politika metinleri. **Taslaktır, hukukçuya okutun** | `src/data/policies.js`, `src/components/policy-dialog.js` |
| Soru-cevaplar ve blog yazıları | `src/data/faq.js`, `src/data/blog.js` |
| Arama motorlarına kapalı olma ayarı | `index.html` içindeki `noindex` satırını silin |
| “Tanıtım sürümü” ve “örnektir” notları | `src/` içinde `tanıtım sürüm` ve `örnektir` diye aratın (büyük/küçük harf ayırmadan) |
| Sunum kolaylıkları: “Demo hesapla gir”, “Örnek kartı doldur”, “örnek siparişi doldurun” | `src/views/auth.js`, `src/views/checkout.js`, `src/views/tracking.js` |

WhatsApp numarası şu an boştur; düğmeler çalışır ama alıcıyı kullanıcı seçer. Numara `905xxxxxxxxx` biçiminde yazılınca sohbet doğrudan açılır.

### Görseller

Ürün ve ortam görselleri bu proje için bilgisayarda üretildi, stok fotoğraf değildir. Çerçevedeki çift fotoğrafı müşterinin gönderdiği taslaktan alındı; **yayında kullanmadan önce kullanım hakkını doğrulayın.**

Gerçek fotoğraflar aynı adla üzerine yazılarak değiştirilir:

- Büyük: `assets/img/urun/<ürün>/<renk>.webp`, 1120 × 1400
- Küçük: `assets/img/urun/<ürün>/<renk>-s.webp`, 560 × 700

Yazının ürün üzerinde canlı göründüğü ürünlerde (kupalar, plaket, anahtarlık) boş ürün görselleri `assets/img/plate/` klasöründedir. Bunlar değişirse yazının yeri `src/data/plates.js` içinde yeniden ayarlanır.

## Klasörler

```
index.html          Giriş dosyası
baslat.bat          Siteyi yerelde açar
assets/             Görseller ve simge
styles/             Tasarım. Renk, yazı ve boşluk kararları tokens.css içinde
src/
  data/             Ürünler, yorumlar, kuponlar, metinler, mağaza bilgileri
  services/         Sepet, sipariş, üyelik, favori ve katalog kuralları
  components/       Ortak parçalar: üst bölüm, ürün kartı, arama, çekmece, formlar
  views/            Sayfalar
  lib/              Biçimlendirme, doğrulama, saklama yardımcıları
  router.js         Adres yönetimi
  main.js           Başlangıç
dist/               Çift tıklamayla açılış için tek dosyalık paket (elle düzenlenmez)
tools/              Yerel sunucu ve paketleme
```

Hazır kütüphane kullanılmadı; site düz HTML, CSS ve JavaScript modülleridir.

**`src/` içinde bir şey değiştirdiğinizde paketi yenileyin**, yoksa `index.html` çift tıklamayla eski hâlini gösterir:

```
python tools/bundle.py
```

## Bilgiler nerede duruyor?

Sepet, favoriler, demo hesap, siparişler ve ödeme formu taslağı yalnızca ziyaretçinin tarayıcısında tutulur, hiçbir yere gönderilmez. Kart numarası, son kullanma tarihi ve güvenlik kodu hiç kaydedilmez; yalnızca biçimi denetlenir ve işlem bitince silinir.

## İkinci aşama için not

- Sayfalar veriye yalnızca `src/services/` üzerinden ulaşır. Sunucu geldiğinde değişecek yer burasıdır; `catalog.load()` ürünleri sunucudan çekecek biçimde ayrılmıştır.
- Fiyat, stok, kupon ve kargo hesabı şu an tarayıcıda yapılıyor. Gerçek satışta bunların **sunucuda yeniden hesaplanması** gerekir.
- Üyelik gösterim amaçlıdır, gerçek kimlik doğrulama değildir.
- Kart ödemesi, sanal POS sağlayıcısının kendi ödeme formuyla ve 3D Secure ile yapılmalıdır; kart bilgisi mağazanın sunucusuna uğramamalıdır.
- Yazı tipleri (Newsreader, Figtree, Allura; açık lisanslı) istenirse Google yerine sitenin kendi sunucusundan verilebilir.
