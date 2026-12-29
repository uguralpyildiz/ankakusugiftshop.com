/** Yardım ve sözleşme sayfaları; metinler data/policies.js içindedir. */
import { attrs, html } from '../../lib/html.js';
import { formatDate } from '../../lib/format.js';
import { POLICIES, POLICY_GROUPS } from '../../data/policies.js';
import { DRAFT_NOTE } from '../../components/policy-dialog.js';
import { richText } from '../../components/rich-text.js';
import { notice } from '../../components/ui.js';

const EXTRA = { yardim: [['/sss', 'Sıkça sorulan sorular'], ['/siparis-takip', 'Sipariş takibi']] };

const sideNav = (current) => html`<aside class="doc__side"><nav aria-label="Yardım ve sözleşmeler">
  ${Object.entries(POLICY_GROUPS).map(([id, title]) => html`<h2>${title}</h2>
    <ul>${Object.entries(POLICIES).filter(([, policy]) => policy.group === id).map(([slug, policy]) => html`<li><a href="#/${slug}" ${attrs({ 'aria-current': slug === current ? 'page' : null })}>${policy.title}</a></li>`)}
    ${(EXTRA[id] || []).map(([path, label]) => html`<li><a href="#${path}">${label}</a></li>`)}</ul>`)}
</nav></aside>`;

export const policyView = (slug) => async () => {
  const policy = POLICIES[slug];
  return {
    name: 'policy',
    title: policy.title,
    html: html`<div class="container doc">
      ${sideNav(slug)}
      <article class="doc__main">
        <h1>${policy.title}</h1>
        <p class="doc__lead">${policy.intro}</p>
        ${policy.draft ? notice(DRAFT_NOTE) : ''}
        <div class="prose">${richText(policy.blocks)}</div>
        <p class="tiny muted doc__date">Son güncelleme: ${formatDate(policy.updated)}</p>
      </article>
    </div>`,
  };
};
