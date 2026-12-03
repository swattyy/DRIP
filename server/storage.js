// Photo storage on the NAS share (mounted into the container at PHOTO_ROOT).
// Keys look like "originals/<uuid>.jpg" or "processed/<uuid>.png", the same keys Supabase used.
import path from 'path';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import sharp from 'sharp';

// Don't let libvips keep image files open between operations: on the SMB share an open file can't really
// be deleted (it lingers until closed), so deleting an item would leave its photos behind.
sharp.cache(false);

export const PHOTO_ROOT = path.resolve(process.env.PHOTO_ROOT || 'photos');
const MARKER = path.join(PHOTO_ROOT, '.drip-nas-share');
const KEY_RE = /^(originals|processed|web)\/[A-Za-z0-9._-]+$/;

// Refuse to run against an empty mountpoint: if the NAS share is not mounted, the marker is missing.
export function assertStorageMounted() {
  if (process.env.REQUIRE_NAS_MARKER === '0') return;
  if (!existsSync(MARKER)) {
    throw new Error(`Photo storage marker ${MARKER} is missing. Is the NAS share mounted?`);
  }
}

export function keyPath(key) {
  if (!KEY_RE.test(key)) throw new Error(`Bad photo key: ${key}`);
  return path.join(PHOTO_ROOT, key);
}

export async function ensureDirs() {
  for (const d of ['originals', 'processed', 'web']) {
    await fs.mkdir(path.join(PHOTO_ROOT, d), { recursive: true });
  }
}

export async function writeKey(key, buffer) {
  const dest = keyPath(key);
  const tmp = `${dest}.part-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, buffer);
  await fs.rename(tmp, dest);
  return key;
}

export async function moveIntoKey(srcPath, key) {
  const dest = keyPath(key);
  try {
    await fs.rename(srcPath, dest);
  } catch {
    await fs.copyFile(srcPath, dest);
    await fs.unlink(srcPath).catch(() => {});
  }
  return key;
}

export async function removeKey(key) {
  if (!key) return;
  await fs.unlink(keyPath(key)).catch((e) => { if (e.code !== 'ENOENT') throw e; });
  for (const web of [webKeyFor(key), webKeyFor(key, 'top')]) {
    if (web) await fs.unlink(keyPath(web)).catch(() => {});
  }
}

// Small WebP copy used by grids and flat-lays, so the browser doesn't pull 20 MB PNGs.
// Cutouts are cropped to the item (transparent margins trimmed), so every piece fills its tile
// the same way regardless of how the original photo was framed. Tops and outerwear also get the
// hung-shirt fix below, so their copy depends on the category: ".v2g" marks those, ".v2" the rest.
const GARMENTS = new Set(['top', 'outerwear']);

export function webKeyFor(key, category) {
  if (!key) return null;
  const [dir, file] = key.split('/');
  if (dir !== 'processed' && dir !== 'originals') return null;
  return `web/${dir}-${file.replace(/\.[^.]+$/, '')}.v2${GARMENTS.has(category) ? 'g' : ''}.webp`;
}

// Shirts photographed on a hanger: remove the hook sticking up above the collar, and widen the
// shirt a little (at most 10%) toward the proportions of shirts laid flat. Only cutouts with a
// clear hook (a narrow, centred strip at the top) are touched; the original photos never change.
export async function fixHungGarment(png, category) {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const rows = new Array(H);
  for (let y = 0; y < H; y++) {
    let minX = W, maxX = -1, n = 0, sx = 0;
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 100) { n++; sx += x; if (x < minX) minX = x; if (x > maxX) maxX = x; }
    }
    const span = maxX >= minX ? maxX - minX + 1 : 0;
    rows[y] = { span, fill: span ? n / span : 0, cx: n ? sx / n : -1 };
  }
  const maxSpan = Math.max(...rows.map((r) => r.span));
  // The hook: a thin (under 5% of the shirt's width), centred, vertical strip at the very top.
  let y = 0, thin = 0;
  while (y < H && rows[y].span <= maxSpan * 0.05 && (rows[y].cx < 0 || Math.abs(rows[y].cx - W / 2) < W * 0.2)) {
    if (rows[y].cx >= 0) thin++;
    y++;
  }
  const thinPct = (100 * thin) / H;
  // A long wire hook is unmistakable. Short or clipped hooks also count on narrow, hung-looking tops.
  const hung = thinPct >= 3 || (category === 'top' && thinPct >= 0.9 && W / H < 0.95);
  if (!hung) return { buffer: png, fixed: false, thinPct };

  removeHanger(data, W, H, Math.max(2, Math.round(maxSpan * 0.016)));
  const noHook = await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .trim({ threshold: 8 }).png().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = noHook.info;
  const widen = Math.min(1.1, Math.max(1, h / w)); // only narrower-than-square shapes, capped at 10%
  const buffer = widen > 1.005
    ? await sharp(noHook.data).resize({ width: Math.round(w * widen), height: h, fit: 'fill' }).png().toBuffer()
    : noHook.data;
  return { buffer, fixed: true, thinPct, hookPct: (100 * (H - h)) / H, widen };
}

// Erase the hanger from the top third of a cutout, in place (RGBA buffer):
// 1. morphological opening with radius r removes anything thinner than ~2r (hook, wire or plastic arms);
// 2. only the main garment blob is kept, so leftover hanger pieces floating above the collar go too;
// 3. anti-aliased edge pixels survive only next to kept fabric.
function removeHanger(px, W, H, r) {
  const T = Math.min(H, Math.round(H * 0.33)); // region we edit
  const R = Math.min(H, T + 2 * r);             // region we look at (margin for the opening)
  const A = new Uint8Array(W * R);
  for (let i = 0; i < W * R; i++) A[i] = px[i * 4 + 3] > 100 ? 1 : 0;

  const pass = (src, horizontal, all) => {
    const out = new Uint8Array(W * R);
    const lenOuter = horizontal ? R : W, lenInner = horizontal ? W : R;
    const at = (o, i) => (horizontal ? o * W + i : i * W + o);
    const pre = new Int32Array(lenInner + 1);
    for (let o = 0; o < lenOuter; o++) {
      for (let i = 0; i < lenInner; i++) pre[i + 1] = pre[i] + src[at(o, i)];
      for (let i = 0; i < lenInner; i++) {
        const a = Math.max(0, i - r), b = Math.min(lenInner, i + r + 1);
        const s = pre[b] - pre[a];
        out[at(o, i)] = all ? (s === 2 * r + 1 ? 1 : 0) : (s > 0 ? 1 : 0);
      }
    }
    return out;
  };
  const opened = pass(pass(pass(pass(A, true, true), false, true), true, false), false, false);

  // Mask for the whole image: opened shape in the edit region, original shape below it.
  const M = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const y = (i / W) | 0;
    const solid = px[i * 4 + 3] > 100;
    M[i] = y < T ? (solid && opened[i] ? 1 : 0) : (solid ? 1 : 0);
  }

  // Connected components (4-way); keep the biggest and anything at least 2% of its size.
  const label = new Int32Array(W * H);
  const sizes = [0];
  const stack = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (!M[s] || label[s]) continue;
    const id = sizes.length;
    let top = 0, n = 0;
    stack[top++] = s; label[s] = id;
    while (top) {
      const p = stack[--top]; n++;
      const x = p % W;
      for (const q of [p - W, p + W, x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1]) {
        if (q >= 0 && q < W * H && M[q] && !label[q]) { label[q] = id; stack[top++] = q; }
      }
    }
    sizes.push(n);
  }
  const biggest = Math.max(...sizes);
  const keepIds = new Set(sizes.map((n, id) => (id && n >= biggest * 0.02 ? id : 0)).filter(Boolean));

  for (let i = 0; i < W * H; i++) {
    if (px[i * 4 + 3] === 0) continue;
    if (label[i] && keepIds.has(label[i])) continue;
    const y = (i / W) | 0;
    if (y >= T && px[i * 4 + 3] > 100) { px[i * 4 + 3] = 0; continue; } // stray blob below: drop
    // Edge or removed pixel: keep only if it touches kept fabric (preserves anti-aliasing).
    const x = i % W;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const q = yy * W + xx;
      if (label[q] && keepIds.has(label[q])) near = px[i * 4 + 3] <= 100;
    }
    if (!near) px[i * 4 + 3] = 0;
  }
}

// Build the grid copy: shrink, crop to the item, fix hung shirts, add a small margin, encode WebP.
export async function renderWebCopy(input, category) {
  const meta = await sharp(input).metadata();
  let img = sharp(input).rotate();
  if (meta.hasAlpha) {
    try {
      // Shrink first (trimming a 20 MB PNG at full size is slow).
      const small = await sharp(input).rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
      let { data } = await sharp(small).trim({ threshold: 8 }).png().toBuffer({ resolveWithObject: true });
      if (GARMENTS.has(category)) data = (await fixHungGarment(data, category)).buffer;
      const m = await sharp(data).metadata();
      const pad = Math.max(2, Math.round(Math.max(m.width, m.height) * 0.02));
      img = sharp(data).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } });
    } catch {
      img = sharp(input).rotate(); // fully transparent or uniform image: keep as is
    }
  }
  return img.resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 }).toBuffer();
}

export async function makeWebCopy(key, category) {
  const web = webKeyFor(key, category);
  if (!web) return null;
  await writeKey(web, await renderWebCopy(keyPath(key), category));
  return web;
}
