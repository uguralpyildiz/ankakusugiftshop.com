/** Veri dosyalarındaki metin bloklarını sayfaya çevirir: { h } { p } { ul } { ol } { table } */
import { escapeHtml, html, raw } from '../lib/html.js';
import { slugify } from '../lib/format.js';

/** [yazı](/adres) biçimindeki site içi bağlantılar dışında her şey düz metindir. */
export function inline(text) {
  const parts = text.split(/\[([^\]]+)\]\((\/[a-z0-9/-]*)\)/g);
  return raw(parts.map((part, index) => {
    if (index % 3 === 0) return escapeHtml(part);
    if (index % 3 === 1) return `<a class="link" href="#${parts[index + 1]}">${escapeHtml(part)}</a>`;
    return '';
  }).join(''));
}

export function richText(blocks, { heading = 'h2' } = {}) {
  return html`${blocks.map((block) => {
    if (block.h) return html`${raw(`<${heading} id="${slugify(block.h)}">${escapeHtml(block.h)}</${heading}>`)}`;
    if (block.p) return html`<p>${inline(block.p)}</p>`;
    if (block.ul) return html`<ul>${block.ul.map((item) => html`<li>${inline(item)}</li>`)}</ul>`;
    if (block.ol) return html`<ol>${block.ol.map((item) => html`<li>${inline(item)}</li>`)}</ol>`;
    if (block.table) {
      const [head, ...rows] = block.table;
      return html`<div class="prose__table"><table class="table"><thead><tr>${head.map((cell) => html`<th scope="col">${cell}</th>`)}</tr></thead><tbody>${rows.map((row) => html`<tr>${row.map((cell) => html`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
    }
    return '';
  })}`;
}
