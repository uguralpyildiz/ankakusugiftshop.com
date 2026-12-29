/**
 * Canlı kişiselleştirme önizlemesi.
 * Yazı ya da fotoğraf önce düz bir “baskı” tuvaline çizilir, sonra PLATES ızgarasıyla
 * ürünün eğri yüzeyine oturtulur. Yüklenen fotoğraf tarayıcıdan dışarı çıkmaz.
 */
import { PLATES } from '../data/plates.js';

export const FONTS = [
  { id: 'allura', name: 'El yazısı', family: 'Allura', weight: 400, scale: 1 },
  { id: 'newsreader', name: 'Klasik', family: 'Newsreader', weight: 500, scale: 0.72 },
  { id: 'figtree', name: 'Sade', family: 'Figtree', weight: 600, scale: 0.62 },
];
export const getFont = (id) => FONTS.find((font) => font.id === id) || FONTS[0];

const ART_HEIGHT = 900;
const images = new Map();

export function loadImage(src) {
  if (!images.has(src)) {
    images.set(src, new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => { images.delete(src); reject(new Error(`Görsel açılamadı: ${src.slice(0, 60)}`)); };
      image.src = src;
    }));
  }
  return images.get(src);
}

const fontString = (font, size) => `${font.weight} ${size}px "${font.family}"`;

/** Yazı tipi tanımları sayfayı bekletmeden yüklenir; tuvale çizmeden önce gelmeleri beklenir. */
const fontSheet = new Promise((resolve) => {
  const sheet = document.querySelector('[data-fonts]');
  if (!sheet || sheet.media === 'all') { resolve(); return; }
  ['load', 'error'].forEach((type) => sheet.addEventListener(type, () => setTimeout(resolve), { once: true }));
  setTimeout(resolve, 3000);
});

async function loadFonts(list) {
  if (!document.fonts?.load) return;
  await fontSheet;
  await Promise.all(list.map((font) => document.fonts.load(fontString(font, 40), 'ğışİöçü Aa').catch(() => {})));
}

function canvas(width, height) {
  const element = document.createElement('canvas');
  element.width = Math.max(1, Math.round(width));
  element.height = Math.max(1, Math.round(height));
  return element;
}

/** Metni verilen genişliğe sığacak en büyük boyda ortalar. */
function fitText(ctx, text, font, { x, y, maxWidth, size, color, spacing = 0 }) {
  let current = size;
  ctx.letterSpacing = `${spacing}px`;
  ctx.font = fontString(font, current);
  const width = ctx.measureText(text).width;
  if (width > maxWidth) { current *= maxWidth / width; ctx.letterSpacing = `${spacing * (maxWidth / width)}px`; ctx.font = fontString(font, current); }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const box = ctx.measureText(text);
  const height = box.actualBoundingBoxAscent + box.actualBoundingBoxDescent;
  ctx.fillText(text, x + spacing / 2, y + height / 2 - box.actualBoundingBoxDescent);
  ctx.letterSpacing = '0px';
}

const ART = {
  /** Anka baskılı kupa: yazı yaldız olarak basılır, renk `ink` görselinden gelir. */
  'zumrut-kupa'(ctx, w, h, custom) {
    const font = getFont(custom.font);
    fitText(ctx, custom.text || '', font, { x: w / 2, y: h * 0.79, maxWidth: w * 0.62, size: 285 * font.scale, color: '#fff' });
  },

  kupa(ctx, w, h, custom, assets) {
    const hasText = Boolean(custom.text);
    const box = { x: w * 0.2, y: h * 0.09, w: w * 0.6, h: h * (hasText ? 0.66 : 0.82) };
    if (assets.photo) {
      const { zoom = 1, dx = 0, dy = 0 } = custom.adjust || {};
      const image = assets.photo;
      const scale = Math.max(box.w / image.width, box.h / image.height) * zoom;
      const iw = image.width * scale;
      const ih = image.height * scale;
      const px = box.x + (box.w - iw) / 2 + (dx * (iw - box.w)) / 2;
      const py = box.y + (box.h - ih) / 2 + (dy * (ih - box.h)) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      ctx.drawImage(image, px, py, iw, ih);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#b9ab97';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 14]);
      ctx.strokeRect(box.x, box.y, box.w, box.h);
      ctx.setLineDash([]);
      fitText(ctx, 'Fotoğrafınız', getFont('newsreader'), { x: w / 2, y: box.y + box.h / 2, maxWidth: box.w * 0.72, size: 80, color: '#9c8d78' });
    }
    if (hasText) {
      const font = getFont(custom.font);
      fitText(ctx, custom.text, font, { x: w / 2, y: h * 0.865, maxWidth: w * 0.66, size: 168 * font.scale, color: '#22281f' });
    }
  },

  plaket(ctx, w, h, custom) {
    const [first = '', second = '', third = ''] = custom.lines || [];
    const up = (text) => text.toLocaleUpperCase('tr-TR');
    fitText(ctx, up(first), getFont('figtree'), { x: w / 2, y: h * 0.545, maxWidth: w * 0.56, size: 58, color: '#143a27', spacing: 3 });
    fitText(ctx, up(second), { ...getFont('newsreader'), weight: 600 }, { x: w / 2, y: h * 0.63, maxWidth: w * 0.62, size: 118, color: '#143a27', spacing: 1 });
    fitText(ctx, up(third), getFont('figtree'), { x: w / 2, y: h * 0.715, maxWidth: w * 0.56, size: 52, color: '#143a27', spacing: 3 });
  },

  anahtarlik(ctx, w, h, custom) {
    const [plate = '', note = ''] = custom.lines || [];
    const bold = { family: 'Figtree', weight: 800 };
    fitText(ctx, plate.toLocaleUpperCase('tr-TR'), bold, { x: w * 0.555, y: h * 0.335, maxWidth: w * 0.78, size: 400, color: '#111413', spacing: 6 });
    fitText(ctx, note.toLocaleUpperCase('tr-TR'), { family: 'Figtree', weight: 700 }, { x: w / 2, y: h * 0.815, maxWidth: w * 0.8, size: 170, color: '#f4f1ea', spacing: 6 });
  },
};

/** Düz tuvali ızgaradaki hücrelere, her hücre için ayrı bir afin dönüşümle yerleştirir. */
function warp(ctx, art, grid, width, height) {
  const columns = grid[0].length - 1;
  const rows = grid.length - 1;
  const sw = art.width / columns;
  const sh = art.height / rows;
  const bleed = 1.2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      const [x0, y0] = grid[r][c];
      const [x1, y1] = grid[r][c + 1];
      const [x2, y2] = grid[r + 1][c];
      ctx.setTransform(((x1 - x0) * width) / sw, ((y1 - y0) * height) / sw, ((x2 - x0) * width) / sh, ((y2 - y0) * height) / sh, x0 * width, y0 * height);
      const w = Math.min(sw + bleed, art.width - c * sw);
      const h = Math.min(sh + bleed, art.height - r * sh);
      ctx.drawImage(art, c * sw, r * sh, w, h, 0, 0, w, h);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

const plateSource = (plate, variant, small) => {
  const name = plate === 'zumrut-kupa' || plate === 'kupa' ? `${plate}-${variant}` : plate;
  return `assets/img/plate/${name}${small ? '-s' : ''}.webp`;
};

/** Kalıp görselini ve gerekli dosyaları önceden yükler. */
export function preloadPlate(plate, variants) {
  variants.forEach((variant) => loadImage(plateSource(plate, variant, false)).catch(() => {}));
}

/**
 * @param {HTMLCanvasElement} target
 * @param {{ plate: string, variant: string, custom: object }} design
 */
export async function renderPreview(target, { plate, variant, custom }) {
  const token = Symbol('render');
  target.renderToken = token;
  const { width, height } = target;
  const small = width <= 560;
  const foil = plate === 'zumrut-kupa';
  const [base, ink, photo] = await Promise.all([
    loadImage(plateSource(plate, variant, small)),
    foil ? loadImage(`assets/img/plate/zumrut-kupa-ink${small ? '-s' : ''}.webp`) : null,
    custom.photo ? loadImage(custom.photo).catch(() => null) : null,
    loadFonts(plate === 'plaket' || plate === 'anahtarlik' ? [getFont('newsreader'), getFont('figtree')] : [getFont(custom.font), getFont('newsreader')]),
  ]);
  if (target.renderToken !== token) return;

  const { aspect, grid } = PLATES[plate];
  const art = canvas(ART_HEIGHT * aspect, ART_HEIGHT);
  ART[plate](art.getContext('2d'), art.width, art.height, custom, { photo });

  const layer = canvas(width, height);
  const layerCtx = layer.getContext('2d');
  layerCtx.imageSmoothingQuality = 'high';
  warp(layerCtx, art, grid, width, height);
  if (foil) {
    layerCtx.globalCompositeOperation = 'source-in';
    layerCtx.drawImage(ink, 0, 0, width, height);
  }

  const ctx = target.getContext('2d');
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(base, 0, 0, width, height);
  ctx.globalCompositeOperation = foil || plate === 'anahtarlik' ? 'source-over' : 'multiply';
  ctx.drawImage(layer, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

export const hasPreview = (product) => Boolean(product.personalization?.plate);

/** `data-preview` taşıyan küçük tuvalleri (sepet, sipariş) doldurur. */
export function paintPreviews(root, find) {
  root.querySelectorAll('canvas[data-preview]').forEach((element) => {
    const line = find(element.dataset.preview);
    if (!line) return;
    renderPreview(element, { plate: line.product.personalization.plate, variant: line.variant, custom: line.custom }).catch(() => {});
  });
}
