/** Hakkımızda */
import { html } from '../../lib/html.js';
import { STORE } from '../../data/store-info.js';
import { whatsappLink } from '../../services/share.js';
import { icon } from '../../components/icons.js';
import { picture } from '../../components/ui.js';

/** Bir siparişin geçtiği gerçek sıra */
const STEPS = [
  { image: 'urun/kendin-tasarla-kupa/2', title: 'Yazınıza ve fotoğrafınıza bakarız', text: 'Harf hatası, düşük çözünürlük ya da kenarda kesilen bir yüz görürsek baskıya girmeden size yazarız.' },
  { image: 'urun/nervurlu-damla-vazo/3', title: 'Basarız', text: '3D ürünler katman katman yükselir. Kupalar ısıyla preslenir, altın yaldızlı olanlar ayrıca fırınlanır.' },
  { image: 'urun/isme-ozel-zumrut-kupa/3', title: 'Elimize alıp kontrol ederiz', text: 'Rengi tutmayan, katmanı açılmış ya da yazısı kaymış ürünü paketlemeyiz, yeniden basarız.' },
  { image: 'urun/anilar-hediye-kutusu/2', title: 'Paketleriz', text: 'İsterseniz zümrüt kutuya, altın kurdeleyle. Yazdığınız notu karta basar, pakete fiyat koymayız.' },
];

export async function aboutView() {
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
