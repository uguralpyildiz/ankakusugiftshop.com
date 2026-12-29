/** DOM kısayolları ve olay devri (event delegation). */
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function mount(element, markup) {
  element.innerHTML = String(markup);
  return element;
}

/** `selector` ile eşleşen alt öğelerdeki olayları tek dinleyiciyle yakalar. */
export function on(root, type, selector, handler, options = {}) {
  root.addEventListener(type, (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && root.contains(target)) handler(event, target);
  }, options);
}

export function debounce(fn, wait = 180) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Koddan yapılan kaydırmalar da “hareketi azalt” tercihine uyar. */
export const scrollStyle = () => (prefersReducedMotion() ? 'instant' : 'smooth');

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Açık panelde klavye odağını içeride tutar; kapatıldığında önceki öğeye geri verir. */
export function trapFocus(container) {
  const previous = document.activeElement;
  const visible = () => $$(FOCUSABLE, container).filter((el) => el.offsetParent !== null);
  function onKeydown(event) {
    if (event.key !== 'Tab') return;
    const items = visible();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  container.addEventListener('keydown', onKeydown);
  return () => {
    container.removeEventListener('keydown', onKeydown);
    if (previous instanceof HTMLElement && document.contains(previous)) previous.focus({ preventScroll: true });
  };
}

/**
 * Her biri tam genişlikte slaytlardan oluşan yatay şerit.
 * Gidilen slaytı hatırlar; oklara art arda basıldığında adım kaybolmaz.
 */
export function bindSlides(track, { count, onChange, signal }) {
  let target = 0;
  let settle = 0;
  const clamp = (index) => Math.max(0, Math.min(count - 1, index));
  const position = () => clamp(Math.round(track.scrollLeft / Math.max(1, track.clientWidth)));
  const go = (index, behavior = scrollStyle()) => {
    target = clamp(index);
    track.scrollTo({ left: target * track.clientWidth, behavior });
  };
  track.addEventListener('scroll', () => {
    onChange(position());
    clearTimeout(settle);
    settle = setTimeout(() => { target = position(); }, 160);
  }, { signal, passive: true });
  return { go, step: (delta) => go(target + delta), current: () => target };
}

let locks = 0;
/** Çekmece ve pencere açıkken arka planın kaymasını durdurur. */
export function lockScroll() {
  locks += 1;
  document.documentElement.classList.add('is-locked');
  let released = false;
  return () => {
    if (released) return;
    released = true;
    locks -= 1;
    if (locks === 0) document.documentElement.classList.remove('is-locked');
  };
}
