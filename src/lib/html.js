/**
 * Küçük ve güvenli şablon yardımcısı.
 * html`...` içine konan her değer varsayılan olarak kaçışlanır (XSS koruması);
 * başka bir html`...` sonucu ya da raw() ile işaretlenen metin olduğu gibi basılır.
 */
class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export function raw(value) {
  return new SafeHtml(String(value));
}

function toMarkup(value) {
  if (value === null || value === undefined || value === false || value === true) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(toMarkup).join('');
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) out += toMarkup(values[i]) + strings[i + 1];
  return new SafeHtml(out);
}

/** Koşullu nitelikler: attrs({ disabled: true, 'aria-label': 'x', hidden: false }) */
export function attrs(map) {
  return raw(Object.entries(map)
    .filter(([, value]) => value !== false && value !== null && value !== undefined)
    .map(([name, value]) => (value === true ? name : `${name}="${escapeHtml(value)}"`))
    .join(' '));
}

export function cx(...names) {
  return names.filter(Boolean).join(' ');
}
