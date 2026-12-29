/**
 * Kurumsal ve yasal sayfalar.
 * `draft: true` olan metinler TASLAKTIR; yayına almadan önce hukuki incelemeden geçirilmelidir.
 * Bloklar: { h: başlık }, { p: paragraf }, { ul: [maddeler] }, { table: [[...], ...] }
 */
import { formatPriceShort } from '../lib/format.js';
import { RULES, SHIPPING_METHODS, STORE } from './store-info.js';

const [standard, express] = SHIPPING_METHODS;

export const POLICIES = {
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

export const POLICY_GROUPS = {
  yardim: 'Yardım',
  yasal: 'Sözleşmeler ve politikalar',
};
