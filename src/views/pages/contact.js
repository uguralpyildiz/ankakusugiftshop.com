/** İletişim: form tanıtım sürümünde sunucuya gitmez; yazılan mesaj istenirse WhatsApp’a taşınır. */
import { html } from '../../lib/html.js';
import { $, mount } from '../../lib/dom.js';
import { rules } from '../../lib/validate.js';
import { STORE } from '../../data/store-info.js';
import { currentUser } from '../../services/auth.js';
import { whatsappLink } from '../../services/share.js';
import { bindForm, field } from '../../components/form.js';
import { icon } from '../../components/icons.js';

const TOPICS = ['Siparişimle ilgili', 'Kişiye özel ürün', 'Kurumsal ya da toplu sipariş', 'İade ve değişim', 'Diğer'];

const row = (name, title, content) => html`<li>${icon(name)}<div><h2>${title}</h2><p>${content}</p></div></li>`;

const sent = (values) => {
  const message = [`Merhaba, ben ${values.name.trim()}.`, `Konu: ${values.topic}`, values.order.trim() ? `Sipariş: ${values.order.trim()}` : '', values.message.trim()].filter(Boolean).join('\n');
  return html`<div class="contact__sent" role="status">
    <h2 tabindex="-1">Mesajınız hazır</h2>
    <p>Bu tanıtım sürümünde form sunucuya gönderilmiyor. Gerçek mağazada mesajınız bize ulaşır, yanıt <strong>${values.email.trim()}</strong> adresine gelir.</p>
    <p>Beklemek istemiyorsanız aynı mesajı WhatsApp’tan gönderebilirsiniz.</p>
    <a class="btn btn--whatsapp" href="${whatsappLink(message)}" target="_blank" rel="noopener">${icon('whatsapp')}WhatsApp’ta aç</a>
    <button type="button" class="text-btn" data-again>Yeni mesaj yaz</button>
  </div>`;
};

function form() {
  const user = currentUser();
  return html`<form class="stack" data-contact>
    <div class="form-grid">
      ${field({ name: 'name', label: 'Ad soyad', value: user ? `${user.firstName} ${user.lastName}` : '', extra: { autocomplete: 'name' } })}
      ${field({ name: 'email', label: 'E-posta', type: 'email', value: user?.email || '', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      ${field({ name: 'topic', label: 'Konu', type: 'select', options: [{ value: '', label: 'Seçin' }, ...TOPICS.map((topic) => ({ value: topic, label: topic }))] })}
      ${field({ name: 'order', label: 'Sipariş numarası', optional: true, extra: { placeholder: 'AK-261234', autocomplete: 'off' } })}
      ${field({ name: 'message', label: 'Mesajınız', type: 'textarea', rows: 6, className: 'field--wide', extra: { maxlength: 1000 } })}
    </div>
    <button type="submit" class="btn">Gönder</button>
  </form>`;
}

export async function contactView() {
  return {
    name: 'contact',
    title: 'İletişim',
    html: html`<div class="container contact">
      <div class="contact__main">
        <h1>Bize yazın</h1>
        <p class="contact__lead">Sorunuzun cevabı <a class="link" href="#/sss">sıkça sorulan sorularda</a> da olabilir. Hafta içi gelen mesajları aynı gün yanıtlıyoruz.</p>
        <div data-box>${form()}</div>
      </div>
      <aside class="contact__side" aria-label="İletişim bilgileri">
        <ul>
          ${row('whatsapp', 'WhatsApp', html`<a class="link" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">Sohbet başlatın</a>. En hızlı yanıt aldığınız yer.`)}
          ${row('phone', 'Telefon', html`<a class="link" href="tel:${STORE.phone.replace(/\s/g, '')}">${STORE.phone}</a>`)}
          ${row('mail', 'E-posta', html`<a class="link" href="mailto:${STORE.email}">${STORE.email}</a>`)}
          ${row('clock', 'Çalışma saatleri', STORE.hours)}
          ${row('pin', 'Adres', html`${STORE.address}<br><span class="small muted">Gelmeden önce haber verin, her zaman atölyede olmuyoruz.</span>`)}
          ${row('instagram', 'Instagram', html`<a class="link" href="${STORE.instagram.url}" target="_blank" rel="noopener">@${STORE.instagram.handle}</a>`)}
        </ul>
        <p class="tiny muted">Telefon, e-posta ve adres örnektir; yayına almadan önce gerçek bilgilerle değiştirilecek.</p>
      </aside>
    </div>`,
    mount(root, { signal }) {
      const box = $('[data-box]', root);
      const start = () => bindForm($('[data-contact]', box), {
        signal,
        schema: {
          name: [rules.required('Adınızı yazın.')],
          email: [rules.required('E-posta adresinizi yazın.'), rules.email()],
          topic: [rules.required('Bir konu seçin.')],
          message: [rules.required('Mesajınızı yazın.'), rules.minLength(10, 'Biraz daha ayrıntı verin (en az 10 karakter).')],
        },
        onSubmit(values) {
          mount(box, sent(values));
          $('h2', box).focus();
          $('[data-again]', box).addEventListener('click', () => { mount(box, form()); start(); $('input', box).focus(); });
        },
      });
      start();
    },
  };
}
