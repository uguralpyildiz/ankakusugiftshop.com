/** Tam ekran fotoğraf görüntüleyici: ok tuşları, kaydırma ve iki parmakla yakınlaştırma. */
import { attrs, html } from '../lib/html.js';
import { $, $$, bindSlides } from '../lib/dom.js';
import { icon } from './icons.js';
import { openOverlay } from './overlay.js';

export function openLightbox({ title, items, index = 0 }) {
  const overlay = openOverlay({
    title, side: 'full', className: 'lightbox', hideTitle: true,
    content: html`<div class="lightbox__track" data-track>
        ${items.map((item) => html`<figure class="lightbox__item">${item.canvas ? html`<canvas width="${item.canvas.width}" height="${item.canvas.height}" role="img" aria-label="Tasarımınızın önizlemesi"></canvas>` : html`<img src="${item.src}" alt="${item.alt}" width="1120" height="1400">`}</figure>`)}
      </div>
      ${items.length > 1 ? html`<button type="button" class="round-btn lightbox__prev" data-step="-1" aria-label="Önceki fotoğraf">${icon('arrow-left')}</button>
      <button type="button" class="round-btn lightbox__next" data-step="1" aria-label="Sonraki fotoğraf">${icon('arrow-right')}</button>
      <div class="lightbox__dots" role="group" aria-label="Fotoğraflar">${items.map((item, order) => html`<button type="button" data-go="${order}" aria-label="${order + 1}. fotoğraf" ${attrs({ 'aria-current': order === index ? 'true' : null })}></button>`)}</div>` : ''}`,
  });
  const { body, element } = overlay;
  const track = $('[data-track]', body);

  // Canlı önizleme tuvali olduğu gibi kopyalanır.
  items.forEach((item, order) => { if (item.canvas) $('canvas', track.children[order]).getContext('2d').drawImage(item.canvas, 0, 0); });

  const sync = (now) => {
    $$('[data-go]', body).forEach((dot) => { if (Number(dot.dataset.go) === now) dot.setAttribute('aria-current', 'true'); else dot.removeAttribute('aria-current'); });
    $$('[data-step]', body).forEach((button) => { button.disabled = button.dataset.step === '-1' ? now === 0 : now === items.length - 1; });
  };
  const slides = bindSlides(track, { count: items.length, onChange: sync });
  slides.go(index, 'instant');
  sync(index);
  element.addEventListener('keydown', (event) => { if (event.key === 'ArrowRight') slides.step(1); if (event.key === 'ArrowLeft') slides.step(-1); });
  body.addEventListener('click', (event) => {
    const step = event.target.closest('[data-step]');
    const dot = event.target.closest('[data-go]');
    if (step) slides.step(Number(step.dataset.step));
    else if (dot) slides.go(Number(dot.dataset.go));
    else if (event.target.closest('.lightbox__item') && !event.target.closest('img, canvas')) overlay.close();
  });
}
