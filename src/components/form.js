/** Form alanları ve doğrulama bağlayıcısı. */
import { attrs, html } from '../lib/html.js';
import { $, $$ } from '../lib/dom.js';
import { masks, validate } from '../lib/validate.js';
import { icon } from './icons.js';

let counter = 0;

export function field({ name, label, type = 'text', value = '', hint = '', optional = false, options, rows = 4, className = '', extra = {} }) {
  counter += 1;
  const id = `f-${name}-${counter}`;
  const shared = { id, name, 'aria-describedby': `${id}-note`, ...extra };
  let control;
  if (type === 'select') {
    control = html`<span class="select"><select ${attrs(shared)}>${options.map((option) => html`<option ${attrs({ value: option.value, selected: option.value === value, disabled: option.disabled })}>${option.label}</option>`)}</select>${icon('chevron-down', 'icon--sm')}</span>`;
  } else if (type === 'textarea') {
    control = html`<textarea rows="${rows}" ${attrs(shared)}>${value}</textarea>`;
  } else if (type === 'password') {
    control = html`<span class="password"><input type="password" value="${value}" ${attrs(shared)}><button type="button" class="password__toggle" data-toggle-password aria-label="Şifreyi göster" aria-pressed="false">${icon('eye', 'icon--sm')}</button></span>`;
  } else {
    control = html`<input type="${type}" value="${value}" ${attrs(shared)}>`;
  }
  return html`<div class="field ${className}" data-field="${name}">
    <label for="${id}">${label}${optional ? html` <span class="field__optional">(isteğe bağlı)</span>` : ''}</label>
    ${control}
    <p class="field__note" id="${id}-note">${hint}</p>
  </div>`;
}

export function checkbox({ name, label, checked = false, value = 'on', className = '', extra = {} }) {
  counter += 1;
  const id = `c-${name}-${counter}`;
  return html`<div class="check ${className}" data-field="${name}">
    <input type="checkbox" ${attrs({ id, name, value, checked, 'aria-describedby': `${id}-note`, ...extra })}>
    <label for="${id}">${label}</label>
    <p class="field__note" id="${id}-note"></p>
  </div>`;
}

export function readForm(form) {
  const values = {};
  $$('input[name], select[name], textarea[name]', form).forEach((input) => {
    if (input.type === 'checkbox') values[input.name] = input.checked;
    else if (input.type === 'radio') { if (input.checked) values[input.name] = input.value; else values[input.name] ??= ''; } else values[input.name] = input.value;
  });
  return values;
}

export function setFieldError(form, name, message = '') {
  const wrap = $(`[data-field="${name}"]`, form);
  if (!wrap) return;
  const input = $('input, select, textarea', wrap);
  const note = $('.field__note', wrap);
  if (note.dataset.hint === undefined) note.dataset.hint = note.textContent;
  wrap.classList.toggle('has-error', Boolean(message));
  note.textContent = message || note.dataset.hint;
  if (message) input?.setAttribute('aria-invalid', 'true');
  else input?.removeAttribute('aria-invalid');
}

/** @returns {boolean} form geçerli mi */
export function checkForm(form, schema, { focus = true } = {}) {
  const errors = validate(readForm(form), schema);
  Object.keys(schema).forEach((name) => setFieldError(form, name, errors[name]));
  const first = Object.keys(schema).find((name) => errors[name]);
  if (first && focus) $(`[data-field="${first}"] :is(input, select, textarea)`, form)?.focus();
  return !first;
}

/** Yazım maskeleri: imleç sondaysa biçimlendirir, ortadaki düzeltmeleri bozmaz. */
export function bindMasks(root, map, { signal } = {}) {
  root.addEventListener('input', (event) => {
    const mask = masks[map[event.target.name || event.target.dataset.mask]];
    if (!mask) return;
    const input = event.target;
    const atEnd = input.selectionStart === input.value.length;
    const next = mask(input.value);
    if (next === input.value) return;
    const before = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    input.value = next;
    if (!atEnd) {
      let position = 0;
      let seen = 0;
      while (position < next.length && seen < before) { if (/\d/.test(next[position])) seen += 1; position += 1; }
      input.setSelectionRange(position, position);
    }
  }, { signal });
}

export function bindForm(form, { schema, maskMap, onSubmit, signal }) {
  form.noValidate = true;
  if (maskMap) bindMasks(form, maskMap, { signal });
  let attempted = false;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    attempted = true;
    if (!checkForm(form, schema)) return;
    const button = $('[type="submit"]', form);
    button?.setAttribute('aria-busy', 'true');
    try { await onSubmit(readForm(form), form); } finally { button?.removeAttribute('aria-busy'); }
  }, { signal });
  // İlk denemeden sonra hatalar yazdıkça kaybolur; denemeden önce yalnızca çıkışta denetlenir.
  form.addEventListener('focusout', (event) => {
    const { name, value } = event.target;
    if (!schema[name] || (!attempted && !value)) return;
    if (event.relatedTarget?.matches?.('[type="submit"]')) return;
    setFieldError(form, name, validate(readForm(form), { [name]: schema[name] })[name]);
  }, { signal });
  form.addEventListener('input', (event) => {
    const { name } = event.target;
    if (!schema[name] || !$(`[data-field="${name}"]`, form)?.classList.contains('has-error')) return;
    setFieldError(form, name, validate(readForm(form), { [name]: schema[name] })[name]);
  }, { signal });
}

/** Şifre göster/gizle düğmeleri sayfa genelinde tek dinleyiciyle çalışır. */
export function bindPasswordToggles() {
  document.addEventListener('click', (event) => {
    const button = event.target.closest?.('[data-toggle-password]');
    if (!button) return;
    const input = button.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-pressed', String(show));
    button.setAttribute('aria-label', show ? 'Şifreyi gizle' : 'Şifreyi göster');
    button.innerHTML = String(icon(show ? 'eye-off' : 'eye', 'icon--sm'));
  });
}
