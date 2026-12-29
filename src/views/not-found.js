/** Bulunamayan adresler */
import { html } from '../lib/html.js';
import { bestSellers } from '../services/catalog.js';
import { productGrid } from '../components/product-card.js';

export async function notFoundView() {
  return {
    name: 'not-found',
    title: 'Sayfa bulunamadı',
    html: html`<section class="section container">
      <div class="page-head">
        <h1>Bu sayfa yerinde yok</h1>
        <p>Adres değişmiş ya da ürün kaldırılmış olabilir. <a class="link" href="#/">Ana sayfaya dönün</a> ya da çok satanlara göz atın.</p>
      </div>
      <h2 class="visually-hidden">Çok satanlar</h2>
      ${productGrid(bestSellers(4))}
    </section>`,
  };
}
