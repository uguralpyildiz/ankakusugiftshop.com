/** Hesap sayfalarının ortak kabuğu: yan menü ve çıkış */
import { attrs, html } from '../../lib/html.js';
import { on } from '../../lib/dom.js';
import { logout, subscribeSession } from '../../services/auth.js';
import { navigate } from '../../router.js';
import { toast } from '../../components/toast.js';

const LINKS = [
  ['/hesabim', 'Genel bakış'],
  ['/hesabim/siparisler', 'Siparişlerim'],
  ['/favoriler', 'Favorilerim'],
  ['/hesabim/adresler', 'Adreslerim'],
  ['/hesabim/profil', 'Profil bilgilerim'],
  ['/hesabim/ayarlar', 'Hesap ayarları'],
];

/** @param {string} current - menüde işaretlenecek adres */
export const accountShell = ({ user, current, content }) => html`<div class="container account">
  <aside class="account__side">
    <p class="account__who"><strong>${user.firstName} ${user.lastName}</strong><span>${user.email}</span></p>
    <nav aria-label="Hesabım"><ul class="account__nav">
      ${LINKS.map(([path, label]) => html`<li><a href="#${path}" ${attrs({ 'aria-current': path === current ? 'page' : null })}>${label}</a></li>`)}
      <li><button type="button" data-logout>Çıkış yap</button></li>
    </ul></nav>
  </aside>
  <div class="account__main">${content}</div>
</div>`;

export function bindShell(root, { signal }) {
  // Telefonda menü yatay kayar; bulunulan sayfa görünür kalsın.
  const active = root.querySelector('.account__nav [aria-current]');
  if (active) { const track = active.closest('ul'); track.scrollLeft = active.parentElement.offsetLeft - track.offsetLeft - 16; }
  on(root, 'click', '[data-logout]', () => {
    logout();
    toast('Çıkış yaptınız.', { iconName: 'logout' });
  }, { signal });
  subscribeSession((id) => { if (!id) navigate('/'); }, { signal });
}
