/**
 * localStorage üzerinde kalıcı, abone olunabilir küçük durum deposu.
 * Tarayıcı depolamayı engellerse (gizli mod vb.) bellek içinde çalışmaya devam eder.
 */
const PREFIX = 'ankakusu:';
const memory = new Map();

function read(key) {
  try {
    const text = localStorage.getItem(PREFIX + key);
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return memory.get(key);
  }
}

function write(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* bellek yeterli */ }
}

const stores = new Map();

export function createStore(key, initial) {
  let state = read(key);
  if (state === undefined) state = structuredClone(initial);
  const listeners = new Set();
  const store = {
    get: () => state,
    set(next) {
      state = typeof next === 'function' ? next(state) : next;
      write(key, state);
      listeners.forEach((listener) => listener(state));
      return state;
    },
    reset() { return store.set(structuredClone(initial)); },
    subscribe(listener, { signal } = {}) {
      listeners.add(listener);
      const stop = () => listeners.delete(listener);
      if (signal) signal.addEventListener('abort', stop, { once: true });
      return stop;
    },
    /** Başka sekmede yapılan değişikliği alır. */
    sync() {
      const fresh = read(key);
      state = fresh === undefined ? structuredClone(initial) : fresh;
      listeners.forEach((listener) => listener(state));
    },
  };
  stores.set(PREFIX + key, store);
  return store;
}

window.addEventListener('storage', (event) => {
  if (event.key === null) stores.forEach((store) => store.sync());
  else stores.get(event.key)?.sync();
});

export function clearAllStores() {
  stores.forEach((store) => store.reset());
}
