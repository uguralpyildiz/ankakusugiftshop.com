/**
 * Kişiselleştirme alanları: isim, çok satırlı yazı ve fotoğraf.
 * Fotoğraf tarayıcıda küçültülür ve yalnızca bu cihazda saklanır; hiçbir sunucuya gönderilmez.
 */
import { attrs, html } from '../lib/html.js';
import { $, $$, on, scrollStyle } from '../lib/dom.js';
import { FONTS, getFont } from './preview.js';
import { icon } from './icons.js';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 20 * 1024 * 1024;

const textField = ({ id, label, value = '', placeholder = '', max, className = '' }) => html`<div class="field ${className}" data-field="p-${id}">
  <label for="p-${id}">${label}</label>
  <input id="p-${id}" type="text" value="${value}" ${attrs({ maxlength: max, placeholder, autocomplete: 'off', spellcheck: 'false', 'data-text': id, 'aria-describedby': `p-${id}-note` })}>
  <p class="field__note" id="p-${id}-note"></p>
</div>`;

const fontChips = (selected) => html`<div class="personalizer__fonts" role="group" aria-label="Yazı tipi">
  ${FONTS.map((font) => html`<button type="button" class="chip" data-font="${font.id}" aria-pressed="${String(font.id === selected)}" style="font-family:'${font.family}'">${font.name}</button>`)}
</div>`;

const slider = (name, label, min, max, value) => html`<label class="slider"><span>${label}</span><input type="range" data-adjust="${name}" min="${min}" max="${max}" step="0.01" value="${value}"></label>`;

const photoField = (setup, adjustable) => html`<div class="field" data-field="photo">
  <span class="field__label" id="p-photo-label">${setup.label}</span>
  <label class="upload" data-drop>
    <input class="visually-hidden" type="file" accept="${TYPES.join(',')}" data-photo aria-labelledby="p-photo-label">
    ${icon('image')}
    <span><strong>Dosya seçin</strong> ya da buraya sürükleyin</span>
    <span class="tiny muted">JPG ya da PNG</span>
  </label>
  <div class="upload-done" data-photo-done hidden>
    <img alt="" data-photo-thumb width="72" height="72">
    <p><strong data-photo-name></strong><button type="button" class="text-btn" data-photo-change>Değiştir</button> <button type="button" class="text-btn" data-photo-remove>Kaldır</button></p>
    ${adjustable ? html`<div class="upload-adjust">${slider('zoom', 'Yakınlaştır', 1, 2.5, 1)}${slider('dx', 'Sağa sola', -1, 1, 0)}${slider('dy', 'Yukarı aşağı', -1, 1, 0)}</div>` : ''}
  </div>
  <p class="field__note" data-photo-note>Fotoğrafınız bu tarayıcıdan dışarı çıkmaz.</p>
</div>`;

/** @param {object} lead alanların üstünde gösterilecek içerik (telefondaki canlı önizleme) */
export function personalizer(product, initial = {}, lead = '') {
  const setup = product.personalization;
  if (!setup) return '';
  const font = getFont(initial.font).id;
  let body;
  if (setup.type === 'name' || setup.type === 'text') {
    body = html`${textField({ id: 'text', label: setup.label, value: initial.text, placeholder: setup.placeholder, max: setup.max })}${setup.fonts ? fontChips(font) : ''}`;
  } else if (setup.fields) {
    const sample = setup.type === 'plate';
    body = html`<div class="personalizer__lines">${setup.fields.map((field) => textField({ id: field.id, label: field.label, max: field.max, value: sample ? '' : field.value, placeholder: sample ? `Örn. ${field.value}` : '' }))}</div>`;
  } else {
    body = html`${photoField(setup, setup.type === 'photo')}${setup.textLabel ? textField({ id: 'text', label: setup.textLabel, placeholder: setup.placeholder, max: setup.max }) : ''}${setup.fonts ? fontChips(font) : ''}`;
  }
  return html`<fieldset class="personalizer" data-personalizer><legend class="visually-hidden">Kişiselleştirme</legend>${lead}${body}</fieldset>`;
}

/** Dosyayı okur, uzun kenarı `limit` piksele indirir. Saydam logolar beyaz zemine oturtulur. */
async function readPhoto(file, limit) {
  if (!TYPES.includes(file.type)) throw new Error('Bu dosya türünü açamıyoruz. JPG ya da PNG seçin.');
  if (file.size > MAX_BYTES) throw new Error('Dosya 20 MB’den büyük. Daha küçük bir fotoğraf seçin.');
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return { data: canvas.toDataURL('image/jpeg', 0.82), small: Math.min(image.naturalWidth, image.naturalHeight) < 700 };
  } catch {
    throw new Error('Dosya açılamadı. Başka bir fotoğraf deneyin.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * @returns {{ read: () => object | null | false }} geçerli tasarım; boşsa null, eksikse false
 */
export function bindPersonalizer(root, { product, signal, initial = {}, onChange }) {
  const setup = product.personalization;
  const box = $('[data-personalizer]', root);
  if (!setup || !box) return { read: () => null };

  const state = { font: getFont(initial.font).id, photo: null, photoName: '', adjust: { zoom: 1, dx: 0, dy: 0 } };
  const texts = $$('[data-text]', box);
  const value = (id) => $(`[data-text="${id}"]`, box)?.value.trim() || '';

  function design() {
    if (setup.fields) {
      const lines = setup.fields.map((field) => value(field.id));
      return lines.some(Boolean) ? { lines } : null;
    }
    const text = value('text');
    if (!text && !state.photo) return null;
    const custom = {};
    if (text) custom.text = text;
    if (setup.fonts && text) { custom.font = state.font; custom.fontName = getFont(state.font).name; }
    if (state.photo) { custom.photo = state.photo; custom.photoName = state.photoName; if (setup.type === 'photo') custom.adjust = { ...state.adjust }; }
    return custom;
  }
  const changed = (reveal = true) => onChange(design(), { reveal });

  const setNote = (id, message, isError) => {
    const wrap = $(`[data-field="${id}"]`, box);
    const note = $('.field__note', wrap);
    note.textContent = message;
    wrap.classList.toggle('has-error', isError);
    $('input', wrap).toggleAttribute('aria-invalid', isError);
  };
  const countLeft = (input) => {
    const left = input.maxLength - input.value.length;
    setNote(`p-${input.dataset.text}`, input.value && left <= 5 ? (left ? `${left} karakter kaldı` : 'En fazla bu kadar sığıyor') : '', false);
  };

  on(box, 'input', '[data-text]', (event, input) => { countLeft(input); changed(); }, { signal });
  on(box, 'click', '[data-font]', (event, button) => {
    state.font = button.dataset.font;
    $$('[data-font]', box).forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
    changed();
  }, { signal });
  on(box, 'input', '[data-adjust]', (event, input) => { state.adjust[input.dataset.adjust] = Number(input.value); changed(); }, { signal });

  const fileInput = $('[data-photo]', box);
  if (fileInput) {
    const drop = $('[data-drop]', box);
    const done = $('[data-photo-done]', box);
    const hint = $('[data-photo-note]', box).textContent;
    const show = () => {
      drop.hidden = Boolean(state.photo);
      done.hidden = !state.photo;
      if (state.photo) { $('[data-photo-thumb]', box).src = state.photo; $('[data-photo-name]', box).textContent = state.photoName; }
    };
    const accept = async (file) => {
      if (!file) return;
      try {
        const { data, small } = await readPhoto(file, setup.type === 'photo' ? 800 : 480);
        state.photo = data;
        state.photoName = file.name;
        state.adjust = { zoom: 1, dx: 0, dy: 0 };
        $$('[data-adjust]', box).forEach((input) => { input.value = state.adjust[input.dataset.adjust]; });
        setNote('photo', small ? 'Bu fotoğraf küçük, baskıda biraz bulanık çıkabilir.' : hint, false);
        show();
        changed();
      } catch (error) {
        setNote('photo', error.message, true);
      }
    };
    fileInput.addEventListener('change', () => { accept(fileInput.files[0]); fileInput.value = ''; }, { signal });
    ['dragover', 'dragleave', 'drop'].forEach((type) => drop.addEventListener(type, (event) => {
      event.preventDefault();
      drop.classList.toggle('is-over', type === 'dragover');
      if (type === 'drop') accept(event.dataTransfer.files[0]);
    }, { signal }));
    on(box, 'click', '[data-photo-change]', () => fileInput.click(), { signal });
    on(box, 'click', '[data-photo-remove]', () => { state.photo = null; state.photoName = ''; setNote('photo', hint, false); show(); changed(); fileInput.focus(); }, { signal });
  }

  texts.forEach(countLeft);
  if (design()) changed(false);

  return {
    read() {
      const custom = design();
      const fail = (id, message) => {
        setNote(id, message, true);
        const input = $(`[data-field="${id}"] input`, box);
        input.closest('.field').scrollIntoView({ block: 'center', behavior: scrollStyle() });
        input.focus({ preventScroll: true });
        return false;
      };
      if (!setup.required) return custom;
      if (setup.fields) {
        const { id } = setup.fields[setup.type === 'plaque' ? 1 : 0];
        if (!value(id)) return fail(`p-${id}`, setup.type === 'plate' ? 'Plakayı yazın.' : 'Büyük satırı boş bırakmayın.');
      } else if (setup.type === 'photo' || setup.type === 'upload') {
        if (!state.photo) return fail('photo', 'Devam etmek için bir dosya seçin.');
      } else if (!value('text')) return fail('p-text', 'Üzerine yazılacak yazıyı girin.');
      return custom;
    },
  };
}
