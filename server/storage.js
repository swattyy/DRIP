// Photo storage on the NAS share (mounted into the container at PHOTO_ROOT).
// Keys look like "originals/<uuid>.jpg" or "processed/<uuid>.png", the same keys Supabase used.
import path from 'path';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import sharp from 'sharp';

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
  const web = webKeyFor(key);
  if (web) await fs.unlink(keyPath(web)).catch(() => {});
}

// Small WebP copy used by grids and flat-lays, so the browser doesn't pull 20 MB PNGs.
// Cutouts are cropped to the item (transparent margins trimmed), so every piece fills its tile
// the same way regardless of how the original photo was framed. ".t" marks the trimmed version.
export function webKeyFor(key) {
  if (!key) return null;
  const [dir, file] = key.split('/');
  if (dir !== 'processed' && dir !== 'originals') return null;
  return `web/${dir}-${file.replace(/\.[^.]+$/, '')}.t.webp`;
}

export async function makeWebCopy(key) {
  const web = webKeyFor(key);
  if (!web) return null;
  const input = keyPath(key);
  const meta = await sharp(input).metadata();
  let img = sharp(input).rotate();
  if (meta.hasAlpha) {
    try {
      // Shrink first (trimming a 20 MB PNG at full size is slow), then crop to the item and add a small margin.
      const small = await sharp(input).rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
      const { data, info } = await sharp(small).trim({ threshold: 8 }).png().toBuffer({ resolveWithObject: true });
      const pad = Math.max(2, Math.round(Math.max(info.width, info.height) * 0.02));
      img = sharp(data).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } });
    } catch {
      img = sharp(input).rotate(); // fully transparent or uniform image: keep as is
    }
  }
  const out = await img.resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, alphaQuality: 90 }).toBuffer();
  await writeKey(web, out);
  return web;
}

export function webCopyExists(key) {
  const web = webKeyFor(key);
  return web && existsSync(keyPath(web)) ? web : null;
}
