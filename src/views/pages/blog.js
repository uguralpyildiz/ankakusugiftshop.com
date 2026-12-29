/** Blog listesi ve yazı sayfası */
import { html } from '../../lib/html.js';
import { formatDate } from '../../lib/format.js';
import { POSTS, getPost } from '../../data/blog.js';
import { getProducts } from '../../services/catalog.js';
import { productGrid } from '../../components/product-card.js';
import { richText } from '../../components/rich-text.js';
import { breadcrumbs, picture } from '../../components/ui.js';
import { notFoundView } from '../not-found.js';

const meta = (post) => html`<p class="post-meta"><time datetime="${post.date}">${formatDate(post.date)}</time><span>${post.minutes} dakikalık okuma</span></p>`;

const card = (post, { lead = false } = {}) => html`<article class="post-card ${lead ? 'post-card--lead' : ''}">
  <a class="post-card__media" href="#/blog/${post.slug}" tabindex="-1" aria-hidden="true">${picture(post.image, { sizes: lead ? '(max-width: 760px) 100vw, 55vw' : '(max-width: 760px) 100vw, 33vw', eager: lead })}</a>
  <div>
    ${meta(post)}
    <h2><a href="#/blog/${post.slug}">${post.title}</a></h2>
    <p>${post.summary}</p>
  </div>
</article>`;

export async function blogView() {
  const [first, ...rest] = POSTS;
  return {
    name: 'blog',
    title: 'Blog',
    html: html`<div class="container blog">
      <header class="blog__head"><h1>Atölye notları</h1><p>Hediye seçerken, bakım yaparken ve kişiye özel sipariş verirken işinize yarayacak kısa yazılar.</p></header>
      ${card(first, { lead: true })}
      <div class="blog__rest">${rest.map((post) => card(post))}</div>
    </div>`,
  };
}

export async function postView({ params }) {
  const post = getPost(params.slug);
  if (!post) return notFoundView();
  const others = POSTS.filter((entry) => entry !== post).slice(0, 2);
  return {
    name: 'post',
    title: post.title,
    html: html`<article class="container post">
        ${breadcrumbs([{ label: 'Blog', path: '/blog' }, { label: post.title }])}
        <header class="post__head"><h1>${post.title}</h1>${meta(post)}</header>
        <div class="post__media">${picture(post.image, { sizes: '(max-width: 760px) 100vw, 70vw', eager: true })}</div>
        <div class="prose post__body"><p class="prose__lead">${post.summary}</p>${richText(post.blocks)}</div>
      </article>
      <section class="container section section--tight" aria-labelledby="post-products"><div class="section-head"><h2 id="post-products">Yazıda geçen ürünler</h2></div>${productGrid(getProducts(post.products))}</section>
      <section class="container section section--tight" aria-labelledby="post-more"><div class="section-head"><h2 id="post-more">Diğer yazılar</h2><a class="link" href="#/blog">Hepsi</a></div><div class="blog__rest blog__rest--two">${others.map((entry) => card(entry))}</div></section>`,
  };
}
