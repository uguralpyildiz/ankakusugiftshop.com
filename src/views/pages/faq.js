/** Sıkça sorulan sorular: yazdıkça süzülür. */
import { html } from '../../lib/html.js';
import { $, $$, scrollStyle } from '../../lib/dom.js';
import { normalize } from '../../lib/format.js';
import { FAQ } from '../../data/faq.js';
import { whatsappLink } from '../../services/share.js';
import { icon } from '../../components/icons.js';
import { inline } from '../../components/rich-text.js';
import { accordion } from '../../components/ui.js';

export async function faqView() {
  return {
    name: 'faq',
    title: 'Sıkça sorulan sorular',
    html: html`<div class="container doc">
      <aside class="doc__side" aria-label="Konular">
        <ul>${FAQ.map((group) => html`<li><button type="button" data-group="${group.id}">${group.title}</button></li>`)}</ul>
      </aside>
      <div class="doc__main">
        <h1>Sıkça sorulan sorular</h1>
        <label class="shop-search faq-search">${icon('search', 'icon--sm')}<span class="visually-hidden">Sorularda ara</span><input type="search" data-faq-search placeholder="Örneğin: iade, kargo, fotoğraf" autocomplete="off"></label>
        <p class="faq-status small muted" role="status" data-faq-status></p>
        ${FAQ.map((group) => html`<section class="faq-group" id="sss-${group.id}" data-faq-group aria-labelledby="t-${group.id}">
          <h2 id="t-${group.id}" tabindex="-1">${group.title}</h2>
          ${accordion(group.items.map((item) => ({ title: item.q, body: html`<p>${inline(item.a)}</p>` })), { open: -1 })}
        </section>`)}
        <div class="doc__help"><p><strong>Cevabı bulamadınız mı?</strong> Sipariş numaranızı da ekleyerek yazın, birlikte bakalım.</p>
          <a class="btn btn--whatsapp btn--small" href="${whatsappLink('Merhaba, bir sorum var.')}" target="_blank" rel="noopener">${icon('whatsapp', 'icon--sm')}WhatsApp</a>
          <a class="btn btn--outline btn--small" href="#/iletisim">İletişim formu</a></div>
      </div>
    </div>`,
    mount(root, { signal }) {
      const items = $$('.accordion__item', root).map((element) => ({ element, text: normalize(element.textContent) }));
      const status = $('[data-faq-status]', root);
      $('[data-faq-search]', root).addEventListener('input', (event) => {
        const words = normalize(event.target.value).split(' ').filter(Boolean);
        let count = 0;
        items.forEach(({ element, text }) => {
          const match = words.every((word) => text.includes(word));
          element.hidden = !match;
          if (match) count += 1;
          else element.open = false;
        });
        $$('[data-faq-group]', root).forEach((group) => { group.hidden = !$$('.accordion__item', group).some((element) => !element.hidden); });
        status.textContent = !words.length ? '' : count ? `${count} soru bulundu.` : 'Bu kelimeyle soru yok. Başka bir kelime deneyin ya da bize yazın.';
      }, { signal });
      root.addEventListener('click', (event) => {
        const button = event.target.closest('[data-group]');
        if (!button) return;
        const heading = $(`#t-${button.dataset.group}`, root);
        heading.scrollIntoView({ block: 'start', behavior: scrollStyle() });
        heading.focus({ preventScroll: true });
      }, { signal });
    },
  };
}
