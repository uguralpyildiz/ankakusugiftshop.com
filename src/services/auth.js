/**
 * Demo üyelik. Gerçek kimlik doğrulama DEĞİLDİR; hesaplar yalnızca bu tarayıcıda durur.
 * Şifre düz metin olarak saklanmaz, tuzlanmış özeti tutulur. İkinci aşamada sunucuya taşınacak.
 */
import { createStore } from '../lib/storage.js';
import { DEMO_ADDRESSES, DEMO_USER } from '../data/demo-account.js';

const users = createStore('users', []);
const session = createStore('session', null);

export const subscribeSession = session.subscribe;

const newId = () => Math.random().toString(36).slice(2, 10);
const cleanEmail = (email) => String(email).trim().toLowerCase();

async function digest(password, salt) {
  if (!globalThis.crypto?.subtle) return '';
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(salt), iterations: 60000 }, key, 256);
  return [...new Uint8Array(bits)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function currentUser() {
  const id = session.get();
  return id ? users.get().find((user) => user.id === id) || null : null;
}

export async function register({ firstName, lastName, email, phone, password, newsletter }) {
  const address = cleanEmail(email);
  if (users.get().some((user) => user.email === address)) return { ok: false, field: 'email', message: 'Bu e-posta ile bir hesap var. Giriş yapmayı deneyin.' };
  const salt = newId();
  const user = { id: newId(), firstName: firstName.trim(), lastName: lastName.trim(), email: address, phone, birthday: '', newsletter: Boolean(newsletter), sms: false, createdAt: new Date().toISOString().slice(0, 10), salt, digest: await digest(password, salt), addresses: [] };
  users.set((list) => [...list, user]);
  session.set(user.id);
  return { ok: true, user };
}

export async function login({ email, password }) {
  const user = users.get().find((entry) => entry.email === cleanEmail(email));
  if (!user || (user.digest && user.digest !== (await digest(password, user.salt)))) return { ok: false, message: 'E-posta ya da şifre hatalı. Kontrol edip yeniden deneyin.' };
  session.set(user.id);
  return { ok: true, user };
}

export function loginDemo() {
  if (!users.get().some((user) => user.id === DEMO_USER.id)) users.set((list) => [...list, { ...DEMO_USER, addresses: structuredClone(DEMO_ADDRESSES) }]);
  session.set(DEMO_USER.id);
  return currentUser();
}

export const logout = () => session.set(null);

export const hasAccount = (email) => users.get().some((user) => user.email === cleanEmail(email));

/** Şifremi unuttum: gerçek sitede e-postadaki bağlantıdan sonra çalışır. */
export async function resetPassword(email, password) {
  const salt = newId();
  const hash = await digest(password, salt);
  users.set((list) => list.map((user) => (user.email === cleanEmail(email) ? { ...user, salt, digest: hash } : user)));
}

export function updateUser(changes) {
  const id = session.get();
  if (changes.email) {
    const address = cleanEmail(changes.email);
    if (users.get().some((user) => user.id !== id && user.email === address)) return { ok: false, field: 'email', message: 'Bu e-posta başka bir hesapta kullanılıyor.' };
    changes = { ...changes, email: address };
  }
  users.set((list) => list.map((user) => (user.id === id ? { ...user, ...changes } : user)));
  session.set(id);
  return { ok: true };
}

export async function changePassword({ current, next }) {
  const user = currentUser();
  if (user.digest && user.digest !== (await digest(current, user.salt))) return { ok: false, field: 'current', message: 'Mevcut şifreniz hatalı.' };
  const salt = newId();
  return updateUser({ salt, digest: await digest(next, salt) });
}

export function deleteAccount() {
  const id = session.get();
  users.set((list) => list.filter((user) => user.id !== id));
  session.set(null);
}

/* ------------------------------------------------------------------ adresler */

export const listAddresses = () => currentUser()?.addresses || [];

export function saveAddress(address) {
  const list = listAddresses();
  const id = address.id || `adr-${newId()}`;
  const makeDefault = address.isDefault || !list.length;
  const entry = { ...address, id, isDefault: makeDefault };
  const rest = list.filter((item) => item.id !== id).map((item) => (makeDefault ? { ...item, isDefault: false } : item));
  const next = list.some((item) => item.id === id) ? list.map((item) => (item.id === id ? entry : rest.find((other) => other.id === item.id))) : [...rest, entry];
  updateUser({ addresses: next });
  return entry;
}

export function deleteAddress(id) {
  const next = listAddresses().filter((item) => item.id !== id);
  if (next.length && !next.some((item) => item.isDefault)) next[0] = { ...next[0], isDefault: true };
  updateUser({ addresses: next });
}
