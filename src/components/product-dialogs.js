/** Ürün sayfasından açılan pencereler: haber ver, yorum yaz, beden tablosu. */
import { html } from '../lib/html.js';
import { $ } from '../lib/dom.js';
import { rules } from '../lib/validate.js';
import { addReview } from '../services/catalog.js';
import { addAlert } from '../services/favorites.js';
import { currentUser } from '../services/auth.js';
import { bindForm, field, setFieldError } from './form.js';
import { closeOverlay, openOverlay } from './overlay.js';
import { toast } from './toast.js';

export function openAlertForm({ product, variant, type, onDone }) {
  const stock = type === 'stock';
  const name = variant.swatch.length ? `${product.name} (${variant.label})` : product.name;
  const { body } = openOverlay({
    title: stock ? 'Gelince haber verelim' : 'Fiyatı düşünce haber verelim', side: 'center', initialFocus: 'input',
    content: html`<form class="stack">
      <p class="muted">${name} ${stock ? 'yeniden stoğa girdiğinde' : 'indirime girdiğinde'} size tek bir e-posta göndereceğiz.</p>
      ${field({ name: 'email', label: 'E-posta adresiniz', type: 'email', value: currentUser()?.email || '', extra: { autocomplete: 'email', placeholder: 'ad@ornek.com' } })}
      <button type="submit" class="btn btn--block">Haber ver</button>
    </form>`,
  });
  bindForm($('form', body), {
    schema: { email: [rules.required('E-posta adresinizi yazın.'), rules.email()] },
    onSubmit({ email }) {
      addAlert({ slug: product.slug, variant: variant.key, email, type });
      closeOverlay();
      onDone();
      toast(stock ? 'Stoğa girdiğinde haber vereceğiz.' : 'Fiyatı düştüğünde haber vereceğiz.', { iconName: 'bell' });
    },
  });
}

const SCORE_TEXT = ['', 'Hiç beğenmedim', 'Beğenmedim', 'Fena değil', 'Beğendim', 'Çok beğendim'];

export function openReviewForm({ product, onDone }) {
  const user = currentUser();
  const { body } = openOverlay({
    title: 'Yorum yazın', side: 'center',
    content: html`<form class="stack">
      <p class="muted">${product.name}</p>
      <fieldset class="score" data-field="rating">
        <legend class="field__label">Puanınız</legend>
        <div class="score__stars">${[5, 4, 3, 2, 1].map((value) => html`<input class="visually-hidden" type="radio" name="rating" value="${value}" id="score-${value}"><label for="score-${value}" title="${SCORE_TEXT[value]}"><span class="visually-hidden">${value} yıldız, ${SCORE_TEXT[value]}</span></label>`)}</div>
        <p class="field__note"></p>
      </fieldset>
      ${field({ name: 'author', label: 'Görünecek adınız', value: user ? `${user.firstName} ${user.lastName[0]}.` : '', extra: { maxlength: 30, autocomplete: 'given-name' } })}
      ${field({ name: 'text', label: 'Yorumunuz', type: 'textarea', hint: 'Ürünün size nasıl geldiğini, beklentinizi karşılayıp karşılamadığını yazabilirsiniz.', extra: { maxlength: 600 } })}
      <button type="submit" class="btn btn--block">Yorumu gönder</button>
    </form>`,
  });
  const form = $('form', body);
  form.addEventListener('change', (event) => {
    if (event.target.name === 'rating') { setFieldError(form, 'rating'); $('[data-field="rating"] .field__note', form).textContent = SCORE_TEXT[event.target.value]; }
  });
  bindForm(form, {
    schema: {
      rating: [rules.required('Kaç yıldız verdiğinizi seçin.')],
      author: [rules.required('Adınızı ya da baş harflerinizi yazın.')],
      text: [rules.required('Birkaç kelime yazın.'), rules.minLength(10, 'Biraz daha ayrıntı verin (en az 10 karakter).')],
    },
    onSubmit({ rating, author, text }) {
      addReview({ slug: product.slug, author: author.trim(), rating: Number(rating), text: text.trim() });
      closeOverlay();
      onDone();
      toast('Yorumunuz eklendi. Teşekkürler.');
    },
  });
}

const SIZES = [['S', '48', '70'], ['M', '51', '72'], ['L', '54', '74'], ['XL', '57', '76'], ['XXL', '60', '78']];

export function openSizeGuide() {
  openOverlay({
    title: 'Beden tablosu', side: 'center',
    content: html`<p class="muted">Evdeki bir tişörtü düz zemine serip ölçün ve en yakın bedeni seçin.</p>
      <table class="table"><thead><tr><th scope="col">Beden</th><th scope="col">Göğüs (cm)</th><th scope="col">Boy (cm)</th></tr></thead>
      <tbody>${SIZES.map(([size, chest, length]) => html`<tr><th scope="row">${size}</th><td>${chest}</td><td>${length}</td></tr>`)}</tbody></table>
      <p class="small muted">Göğüs ölçüsü koltuk altından koltuk altına alınır. Elde dikimden dolayı 1–2 cm fark olabilir.</p>`,
  });
}
