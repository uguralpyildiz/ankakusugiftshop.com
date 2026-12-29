/**
 * Hash tabanlı yönlendirici: sunucu ayarı gerektirmeden, dosyadan açıldığında da çalışır.
 * Her görünüm şu nesneyi döndürür:
 *   { title, name, html, header?: 'overlay', mount?(root, { signal, params, query }) }
 * `signal`, sayfadan ayrılınca iptal edilir; görünümün bağladığı dinleyiciler böylece temizlenir.
 */
import { $, mount, prefersReducedMotion } from './lib/dom.js';

const BRAND = 'Anka Kuşu Gift Shop';
const routes = [];
let notFound = null;
let controller = null;
let currentHash = '';
let currentIndex = -1;
let navigationId = 0;
const scrollPositions = new Map();
const afterListeners = new Set();

export function route(pattern, load) {
  const names = [];
  const source = pattern.replace(/\/:([a-z]+)(\?)?/gi, (_, name, optional) => {
    names.push(name);
    return optional ? '(?:/([^/]*))?' : '/([^/]+)';
  });
  routes.push({ regex: new RegExp(`^${source}/?$`), names, load });
}

export function fallback(load) { notFound = load; }

export function parseHash(hash = location.hash) {
  const [path, search = ''] = hash.replace(/^#/, '').split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(search)) };
}

export function link(path, query = {}) {
  const filled = Object.entries(query).filter(([, value]) => value !== '' && value !== null && value !== undefined);
  const search = new URLSearchParams(filled).toString();
  return `#${path}${search ? `?${search}` : ''}`;
}

export function navigate(path, query, { replace = false } = {}) {
  const target = path.startsWith('#') ? path : link(path, query);
  if (replace) { history.replaceState(history.state, '', target); render(); }
  else if (location.hash === target) render();
  else location.hash = target;
}

/** Sayfayı yeniden çizmeden adres çubuğundaki sorguyu günceller (filtre ve sıralama için). */
export function updateQuery(query) {
  history.replaceState(history.state, '', link(parseHash().path, query));
  currentHash = location.hash;
}

export const onRoute = (listener) => afterListeners.add(listener);
export const refresh = () => render({ keepScroll: true });

/** Bozuk yazılmış bir adres (%) sayfayı düşürmesin. */
function decode(text) {
  try { return decodeURIComponent(text); } catch { return text; }
}

function resolve(path) {
  for (const entry of routes) {
    const match = entry.regex.exec(path);
    if (match) {
      const params = {};
      entry.names.forEach((name, i) => { params[name] = decode(match[i + 1] || ''); });
      return { load: entry.load, params };
    }
  }
  return { load: notFound, params: {} };
}

async function render({ keepScroll = false } = {}) {
  const id = (navigationId += 1);
  const { path, query } = parseHash();
  const { load, params } = resolve(path);
  const root = $('#main');
  let view;
  try {
    view = await load({ params, query, path });
  } catch (error) {
    console.error(error);
    view = await notFound({ params, query, path });
  }
  if (id !== navigationId) return;
  if (view.redirect) { navigate(view.redirect, view.query, { replace: true }); return; }

  // Geri/ileri tuşuyla gelinen kayıtta history.state doludur: eski kaydırma konumuna dönülür.
  const known = history.state?.index;
  const index = known ?? currentIndex + 1;
  if (known === undefined) history.replaceState({ index }, '');
  const restored = known !== undefined && known !== currentIndex ? scrollPositions.get(index) : undefined;

  const swap = () => {
    controller?.abort();
    controller = new AbortController();
    mount(root, view.html);
    document.title = view.title ? `${view.title} | ${BRAND}` : `${BRAND} | Anlamlı hediyeler, kişiye özel dokunuşlar`;
    document.body.dataset.header = view.header || 'solid';
    document.body.dataset.view = view.name || '';
    currentHash = location.hash;
    currentIndex = index;
    view.mount?.(root, { signal: controller.signal, params, query, path });
    if (!keepScroll) window.scrollTo({ top: restored || 0, behavior: 'instant' });
    afterListeners.forEach((listener) => listener({ path, query, view }));
  };

  // İlk açılışta geçiş yapılmaz; yoksa boş sayfa bir an görünür.
  const opening = currentIndex < 0;
  const animate = document.startViewTransition && !opening && !prefersReducedMotion() && !keepScroll && !document.hidden;
  if (animate) {
    const transition = document.startViewTransition(swap);
    transition.ready.catch(() => {});
    transition.finished.catch(() => {});
    await transition.updateCallbackDone;
  } else {
    swap();
  }

  if (!keepScroll && restored === undefined && navigationId > 1) {
    const heading = $('h1', root);
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
}

export function startRouter() {
  history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', () => { if (location.hash !== currentHash) render(); });
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { scrollPositions.set(currentIndex, window.scrollY); ticking = false; });
  }, { passive: true });
  return render();
}
