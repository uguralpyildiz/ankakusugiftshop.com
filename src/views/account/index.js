/** Hesabım. Giriş yapılmamışsa önce giriş sayfası açılır, sonra kaldığı yere döner. */
import { currentUser } from '../../services/auth.js';
import { notFoundView } from '../not-found.js';
import { accountShell, bindShell } from './shell.js';
import { overviewSection } from './overview.js';
import { orderDetailSection, ordersSection } from './orders.js';
import { addressesSection } from './addresses.js';
import { profileSection } from './profile.js';
import { settingsSection } from './settings.js';

const SECTIONS = {
  '': overviewSection,
  siparisler: ordersSection,
  adresler: addressesSection,
  profil: profileSection,
  ayarlar: settingsSection,
};

/** Her bölüm { title, html, mount?(root, { signal }) } döndürür. */
export async function accountView({ params, path }) {
  if (params.section === 'favoriler') return { redirect: '/favoriler' };
  const user = currentUser();
  if (!user) return { redirect: '/giris', query: { donus: path } };
  const section = params.section === 'siparisler' && params.id ? orderDetailSection : SECTIONS[params.section];
  const page = section?.({ user, id: params.id });
  if (!page || (params.id && section !== orderDetailSection)) return notFoundView();
  return {
    name: 'account',
    title: page.title,
    html: accountShell({ user, current: params.section ? `/hesabim/${params.section}` : '/hesabim', content: page.html }),
    mount(root, context) { bindShell(root, context); page.mount?.(root, context); },
  };
}
