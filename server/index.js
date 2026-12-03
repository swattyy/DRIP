import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import os from 'os';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import { randomUUID } from 'crypto';
import convert from 'heic-convert';
import { pool, initSchema, query, one, insert, update, ITEM_COLUMNS, OUTFIT_COLUMNS } from './db.js';
import {
  PHOTO_ROOT, assertStorageMounted, ensureDirs, keyPath, moveIntoKey, writeKey, removeKey,
  webKeyFor, makeWebCopy,
} from './storage.js';
import { requireAuth, loginHandler, logoutHandler, sessionHandler, isLoggedIn } from './auth.js';
import { analyzeItemPhoto, estimateValue, aiEnabled, aiStatus } from './ai.js';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const BG_URL = process.env.BG_URL || ''; // e.g. http://bg:8000/remove

assertStorageMounted();
await ensureDirs();
await initSchema();

// Cache of which web copies exist, so listing the wardrobe doesn't stat every file over SMB.
const webCopies = new Set((await fs.readdir(path.join(PHOTO_ROOT, 'web'))).map((f) => `web/${f}`));

// ─── Helpers: DB row <-> client format ──────────────────────

function photoPath(key) {
  return key ? `photos/${key}` : null; // photoUrl() on the client prepends "/"
}

// Visitors (not logged in) get prices rounded down to the leading digit and no price notes;
// the UI shows only that first digit. The owner sees real values.
function maskValue(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  const p = 10 ** Math.floor(Math.log10(n));
  return Math.floor(n / p) * p;
}

function toClientFormat(row, reveal = true) {
  const main = row.photo_processed || row.photo_original;
  const web = webKeyFor(main, row.category);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    subcategory: row.subcategory,
    colors: { primary: row.color_primary, secondary: row.color_secondary, name: row.color_name },
    brand: row.brand,
    brandDomain: row.brand_domain,
    season: row.season,
    style: row.style,
    material: row.material,
    location: row.location,
    notes: row.notes,
    photo: {
      // Raw camera photos can carry GPS (home location): only the logged-in owner gets them.
      original: reveal ? photoPath(row.photo_original) : null,
      processed: photoPath(row.photo_processed),
      thumb: web && webCopies.has(web) ? photoPath(web) : null,
    },
    nfcTagId: row.nfc_tag_id,
    tags: row.tags,
    estimatedValue: reveal ? row.estimated_value : maskValue(row.estimated_value),
    valueReason: reveal ? row.value_reason : null,
    valueMasked: !reveal,
    hasTagPhoto: !!row.photo_tag,
    estimatedYear: row.estimated_year,
    wearCount: row.wear_count,
    lastWorn: row.last_worn,
    processingStatus: row.processing_status,
    dateAdded: row.date_added,
  };
}

const outfitToClient = (o) => ({ ...o, dateCreated: o.date_created });

function toDbFormat(body) {
  const row = {};
  const map = {
    name: 'name', category: 'category', subcategory: 'subcategory', brand: 'brand', brandDomain: 'brand_domain',
    season: 'season', style: 'style', material: 'material', location: 'location', notes: 'notes',
    nfcTagId: 'nfc_tag_id', tags: 'tags', estimatedValue: 'estimated_value', valueReason: 'value_reason',
    estimatedYear: 'estimated_year', wearCount: 'wear_count', lastWorn: 'last_worn', processingStatus: 'processing_status',
  };
  for (const [k, col] of Object.entries(map)) if (body[k] !== undefined) row[col] = body[k];
  if (body.colors) {
    if (body.colors.primary !== undefined) row.color_primary = body.colors.primary;
    if (body.colors.secondary !== undefined) row.color_secondary = body.colors.secondary;
    if (body.colors.name !== undefined) row.color_name = body.colors.name;
  }
  if (row.estimated_value !== undefined && row.estimated_value !== null) {
    const n = Number(row.estimated_value);
    row.estimated_value = Number.isFinite(n) ? n : null;
  }
  if (row.estimated_year != null) row.estimated_year = String(row.estimated_year);
  for (const col of ['season', 'style', 'tags']) if (row[col] !== undefined && !Array.isArray(row[col])) row[col] = [];
  return row;
}

const getItem = (id) => one('SELECT * FROM items WHERE id = $1', [id]);
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function addWebCopy(key, category) {
  try {
    const web = await makeWebCopy(key, category);
    if (web) webCopies.add(web);
  } catch (err) {
    console.error(`  Web copy failed for ${key}:`, err.message);
  }
}

// ─── Middleware ─────────────────────────────────────────────
app.set('trust proxy', 'loopback, uniquelocal');
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Originals (raw camera files, may contain GPS) are owner-only and never cached by Cloudflare or browsers
// shared caches. Cutouts and grid copies carry no metadata and stay public.
app.use('/photos/originals', (req, res, next) => {
  if (!isLoggedIn(req)) return res.status(404).end();
  res.setHeader('Cache-Control', 'private, no-store');
  next();
}, express.static(path.join(PHOTO_ROOT, 'originals'), { cacheControl: false, dotfiles: 'ignore', index: false }));
for (const dir of ['processed', 'web']) {
  app.use(`/photos/${dir}`, express.static(path.join(PHOTO_ROOT, dir), { maxAge: '1d', dotfiles: 'ignore', index: false }));
}

// ─── Auth ──────────────────────────────────────────────────
app.use('/api', requireAuth);
app.post('/api/login', loginHandler);
app.post('/api/logout', logoutHandler);
app.get('/api/session', sessionHandler);

app.get('/api/health', async (req, res) => {
  try {
    assertStorageMounted();
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    res.status(503).json({ ok: false, error: err.message });
  }
});

// ─── Uploads ───────────────────────────────────────────────
const upload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype) || /\.(heic|heif)$/i.test(file.originalname)),
});

async function convertToJpeg(filePath) {
  if (!/\.(heic|heif)$/i.test(filePath)) return filePath;
  const outputBuffer = await convert({ buffer: await fs.readFile(filePath), format: 'JPEG', quality: 0.9 });
  const jpegPath = filePath.replace(/\.[^.]+$/, '.jpg');
  await fs.writeFile(jpegPath, Buffer.from(outputBuffer));
  await fs.unlink(filePath);
  return jpegPath;
}

// ─── Background removal (bg container, BiRefNet) ──────────
async function removeBackground(originalKey) {
  if (!BG_URL) throw new Error('BG_URL not configured');
  const input = await fs.readFile(keyPath(originalKey));
  const r = await fetch(BG_URL, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: input });
  if (!r.ok) throw new Error(`bg service ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const png = Buffer.from(await r.arrayBuffer());
  const procKey = `processed/${path.basename(originalKey).replace(/\.[^.]+$/, '.png')}`;
  await writeKey(procKey, png);
  return procKey;
}

function analysisToDb(analysis) {
  const updates = toDbFormat(analysis);
  if (analysis.brandDomain) updates.brand_domain = analysis.brandDomain;
  if (analysis.valueReason) updates.value_reason = analysis.valueReason;
  if (analysis.notes) updates.notes = analysis.notes;
  return updates;
}

// hint: { category, subcategory, label } from guided capture (the type the owner picked), optional.
async function analyzeAndSave(id, hint = null) {
  const item = await getItem(id);
  if (!item) throw new Error('Item not found');
  const key = item.photo_processed || item.photo_original;
  if (!key) throw new Error('Item has no photo');
  const analysis = await analyzeItemPhoto(keyPath(key), {
    tagPath: item.photo_tag ? keyPath(item.photo_tag) : null,
    hint,
  });
  const changes = { ...analysisToDb(analysis), processing_status: null };
  if (hint?.category) {
    changes.category = hint.category;
    if (hint.subcategory === 'hat') {
      if (!['hat', 'cap'].includes(changes.subcategory)) changes.subcategory = 'hat';
    } else if (hint.subcategory) {
      changes.subcategory = hint.subcategory;
    }
  }
  // Make the grid copy for the new category before marking the item done, so the client gets a thumb.
  if (changes.category && changes.category !== item.category) await addWebCopy(key, changes.category);
  const updated = await update('items', id, changes, ITEM_COLUMNS);
  console.log(`  AI analyzed: ${updated.name} (${updated.category})`);
  return updated;
}

// ─── Routes: Wardrobe ───────────────────────────────────────

app.get('/api/wardrobe', async (req, res) => {
  try {
    const items = await query('SELECT * FROM items ORDER BY date_added DESC');
    const outfits = await query('SELECT * FROM outfits ORDER BY date_created DESC');
    res.json({
      items: items.map((r) => toClientFormat(r, isLoggedIn(req))),
      outfits: outfits.map(outfitToClient),
      presets: ['casual', 'work', 'going-out', 'athletic', 'formal', 'date-night', 'travel'],
      meta: { lastUpdated: new Date().toISOString(), totalItems: items.length },
    });
  } catch (err) {
    console.error('Wardrobe fetch error:', err.message);
    res.status(500).json({ error: 'Failed to read wardrobe data' });
  }
});

// ─── Routes: Items ──────────────────────────────────────────

app.get('/api/items', async (req, res) => {
  try {
    const where = [];
    const params = [];
    const { category, search } = req.query;
    if (category) { params.push(String(category)); where.push(`category = $${params.length}`); }
    if (search) {
      params.push(`%${String(search).replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
      const p = `$${params.length}`;
      where.push(`(name ILIKE ${p} OR brand ILIKE ${p} OR category ILIKE ${p})`);
    }
    const rows = await query(`SELECT * FROM items ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY date_added DESC`, params);
    res.json(rows.map((r) => toClientFormat(r, isLoggedIn(req))));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

app.get('/api/items/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    const row = await getItem(req.params.id);
    if (!row) return res.status(404).json({ error: 'Item not found' });
    res.json(toClientFormat(row, isLoggedIn(req)));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

const CATEGORIES = new Set(['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'underwear', 'swimwear', 'activewear', 'other']);

app.post('/api/items', upload.fields([{ name: 'photo', maxCount: 1 }, { name: 'tag', maxCount: 1 }]), async (req, res) => {
  const photoFile = req.files?.photo?.[0];
  const tagFile = req.files?.tag?.[0];
  try {
    if (!photoFile) return res.status(400).json({ error: 'No photo uploaded' });
    const finalPath = await convertToJpeg(photoFile.path);
    const origKey = `originals/${path.basename(finalPath)}`;
    await moveIntoKey(finalPath, origKey);

    let tagKey = null;
    if (tagFile) {
      const tagPath = await convertToJpeg(tagFile.path);
      tagKey = `originals/${path.basename(finalPath).replace(/\.[^.]+$/, '')}-tag${path.extname(tagPath)}`;
      await moveIntoKey(tagPath, tagKey);
    }

    // Type picked in guided capture (optional): starting category, and a hint for the AI.
    const hintCategory = CATEGORIES.has(req.body?.category) ? req.body.category : null;
    const hint = hintCategory || req.body?.typeLabel ? {
      category: hintCategory,
      subcategory: typeof req.body?.subcategory === 'string' ? req.body.subcategory.slice(0, 40) || null : null,
      label: typeof req.body?.typeLabel === 'string' ? req.body.typeLabel.slice(0, 60) : null,
    } : null;

    let metadata = {};
    if (req.body?.metadata) {
      try { metadata = JSON.parse(req.body.metadata); } catch {}
    }

    const row = await insert('items', {
      id: randomUUID(),
      name: metadata.name || req.body?.name || 'Unanalyzed Item',
      category: metadata.category || hintCategory || 'other',
      subcategory: metadata.subcategory || hint?.subcategory || null,
      color_primary: metadata.colors?.primary || '#888888',
      color_secondary: metadata.colors?.secondary || null,
      color_name: metadata.colors?.name || 'unknown',
      brand: metadata.brand || null,
      season: metadata.season || ['spring', 'summer', 'fall', 'winter'],
      style: metadata.style || [],
      material: metadata.material || null,
      location: req.body?.location || '',
      notes: req.body?.notes || '',
      photo_original: origKey,
      photo_processed: null,
      photo_tag: tagKey,
      nfc_tag_id: req.body?.nfcTagId || null,
      tags: [],
      processing_status: BG_URL ? 'removing-bg' : (aiEnabled() ? 'analyzing' : null),
    }, ITEM_COLUMNS);

    console.log(`  + Added: ${row.name} (${row.category}) — ${origKey}`);
    res.status(201).json(toClientFormat(row));

    // Background removal + AI analysis, after the response.
    (async () => {
      const id = row.id;
      await addWebCopy(origKey, row.category);
      if (BG_URL) {
        try {
          const procKey = await removeBackground(origKey);
          await update('items', id, { photo_processed: procKey }, ITEM_COLUMNS);
          await addWebCopy(procKey, row.category);
          console.log(`  BG removed: ${origKey} -> ${procKey}`);
        } catch (err) {
          console.error(`  BG removal failed for ${origKey}:`, err.message);
        }
      }
      if (aiEnabled()) {
        try {
          await update('items', id, { processing_status: 'analyzing' }, ITEM_COLUMNS);
          await analyzeAndSave(id, hint);
        } catch (err) {
          console.error(`  AI analysis failed for ${origKey}:`, err.message);
          await update('items', id, { processing_status: null }, ITEM_COLUMNS).catch(() => {});
        }
      } else {
        await update('items', id, { processing_status: null }, ITEM_COLUMNS).catch(() => {});
      }
    })();
  } catch (err) {
    console.error('Error adding item:', err);
    for (const f of [photoFile, tagFile]) if (f?.path) fs.unlink(f.path).catch(() => {});
    res.status(500).json({ error: 'Failed to add item' });
  }
});

app.put('/api/items/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    const before = await getItem(req.params.id);
    if (!before) return res.status(404).json({ error: 'Item not found' });
    const row = await update('items', req.params.id, toDbFormat(req.body || {}), ITEM_COLUMNS);
    if (!row) return res.status(404).json({ error: 'Item not found' });
    if (row.category !== before.category) await addWebCopy(row.photo_processed || row.photo_original, row.category);
    res.json(toClientFormat(row));
  } catch (err) {
    console.error('Update item error:', err.message);
    res.status(500).json({ error: 'Failed to update item' });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    const item = await one('DELETE FROM items WHERE id = $1 RETURNING photo_original, photo_processed, photo_tag', [req.params.id]);
    if (item) {
      // Outfits keep working: drop references to the deleted item.
      await query(`UPDATE outfits SET slots = (SELECT COALESCE(jsonb_object_agg(k, CASE WHEN v = to_jsonb($1::text) THEN 'null'::jsonb ELSE v END), '{}'::jsonb) FROM jsonb_each(slots) AS e(k, v)) WHERE slots::text LIKE '%' || $1 || '%'`, [req.params.id]);
      if (item.photo_tag) await removeKey(item.photo_tag).catch(() => {});
      for (const key of [item.photo_original, item.photo_processed]) {
        await removeKey(key).catch((e) => console.error('  photo delete failed:', e.message));
        for (const web of [webKeyFor(key), webKeyFor(key, 'top')]) if (web) webCopies.delete(web);
      }
    }
    res.json({ message: 'Item deleted', id: req.params.id });
  } catch (err) {
    console.error('Delete item error:', err.message);
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

// ─── Routes: Outfits ────────────────────────────────────────

app.get('/api/outfits', async (req, res) => {
  try {
    res.json((await query('SELECT * FROM outfits ORDER BY date_created DESC')).map(outfitToClient));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch outfits' });
  }
});

app.post('/api/outfits', async (req, res) => {
  try {
    const row = await insert('outfits', {
      name: req.body.name || 'Untitled Outfit',
      preset: req.body.preset || null,
      slots: req.body.slots || {},
      favorite: !!req.body.favorite,
    }, OUTFIT_COLUMNS);
    res.status(201).json(outfitToClient(row));
  } catch (err) {
    res.status(500).json({ error: 'Failed to save outfit' });
  }
});

app.put('/api/outfits/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Outfit not found' });
    const changes = {};
    for (const k of ['name', 'preset', 'slots', 'favorite']) if (req.body[k] !== undefined) changes[k] = req.body[k];
    const row = await update('outfits', req.params.id, changes, OUTFIT_COLUMNS);
    if (!row) return res.status(404).json({ error: 'Outfit not found' });
    res.json(outfitToClient(row));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update outfit' });
  }
});

app.delete('/api/outfits/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Outfit not found' });
    await query('DELETE FROM outfits WHERE id = $1', [req.params.id]);
    res.json({ message: 'Outfit deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete outfit' });
  }
});

// ─── Routes: Randomizer (read-only) ─────────────────────────

app.post('/api/randomize', async (req, res) => {
  try {
    const { preset, season, categories } = req.body || {};
    let pool_ = await query('SELECT id, category, subcategory, season, style FROM items');
    if (season) pool_ = pool_.filter((i) => i.season?.includes(season));
    if (preset) pool_ = pool_.filter((i) => i.style?.includes(preset));

    const slots = Array.isArray(categories) ? categories : ['top', 'bottom', 'shoes'];
    const outfit = {};
    for (const slot of slots) {
      let candidates;
      if (slot === 'accessory') {
        candidates = pool_.filter((i) => i.category === 'accessory' && (i.subcategory === 'hat' || i.subcategory === 'cap'));
      } else if (slot === 'other') {
        candidates = pool_.filter((i) => i.category === 'accessory' && i.subcategory === 'watch');
      } else {
        candidates = pool_.filter((i) => i.category === slot);
      }
      if (candidates.length > 0) outfit[slot] = candidates[Math.floor(Math.random() * candidates.length)].id;
    }
    res.json({ slots: outfit });
  } catch (err) {
    res.status(500).json({ error: 'Failed to randomize outfit' });
  }
});

// ─── Routes: Background removal / AI ───────────────────────

app.post('/api/remove-bg/:id', async (req, res) => {
  try {
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    const item = await getItem(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    const procKey = await removeBackground(item.photo_original);
    await addWebCopy(procKey, item.category);
    const updated = await update('items', item.id, { photo_processed: procKey }, ITEM_COLUMNS);
    res.json(toClientFormat(updated));
  } catch (err) {
    console.error('Background removal error:', err.message);
    res.status(500).json({ error: 'Background removal failed' });
  }
});

app.post('/api/analyze/:id', async (req, res) => {
  try {
    if (!aiEnabled()) return res.status(500).json({ error: 'No AI API key configured' });
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    if (!(await getItem(req.params.id))) return res.status(404).json({ error: 'Item not found' });
    res.json(toClientFormat(await analyzeAndSave(req.params.id)));
  } catch (err) {
    console.error('Analysis error:', err.message);
    res.status(500).json({ error: `Analysis failed: ${err.message}` });
  }
});

app.post('/api/estimate-value/:id', async (req, res) => {
  try {
    if (!aiEnabled()) return res.status(500).json({ error: 'No AI API key configured' });
    if (!isUuid(req.params.id)) return res.status(404).json({ error: 'Item not found' });
    const item = await getItem(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    const result = await estimateValue(item);
    const value = Number(result.estimatedValue);
    const changes = { value_reason: result.valueReason };
    if (Number.isFinite(value)) changes.estimated_value = value;
    if (result.estimatedYear) changes.estimated_year = String(result.estimatedYear);
    const updated = await update('items', item.id, changes, ITEM_COLUMNS);
    console.log(`  Value updated: ${updated.name} = $${updated.estimated_value}`);
    res.json(toClientFormat(updated));
  } catch (err) {
    console.error('Value estimation error:', err.message);
    res.status(500).json({ error: `Value estimation failed: ${err.message}` });
  }
});

app.post('/api/analyze-all', async (req, res) => {
  try {
    if (!aiEnabled()) return res.status(500).json({ error: 'No AI API key configured' });
    const items = await query(`SELECT id FROM items WHERE name = 'Unanalyzed Item'`);
    res.json({ message: `Analyzing ${items.length} items in background` });
    for (const item of items) {
      try { await analyzeAndSave(item.id); } catch (err) { console.error('  analyze-all:', err.message); }
    }
  } catch (err) {
    res.status(500).json({ error: 'Batch analysis failed' });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// The old PDF report was replaced by the /docs page.
app.get('/DRIP-Report.pdf', (req, res) => res.redirect(301, '/docs'));

// ─── Serve frontend (production) ────────────────────────────

const DIST_DIR = path.resolve('dist');
if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR, { index: false }));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/photos/')) return res.status(404).end();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// ─── Start ──────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n  D.R.I.P. server running on port ${PORT}`);
  console.log(`  Photos: ${PHOTO_ROOT}`);
  console.log(`  Background removal: ${BG_URL ? BG_URL : 'DISABLED'}`);
  console.log(`  AI: ${aiStatus()}\n`);
  backfillWebCopies().catch((err) => console.error('  Web copy backfill failed:', err.message));
});

// Make any missing grid-size WebP copies (e.g. after importing photos, or after the web copy format
// changes), then remove web copies nothing points at any more.
async function backfillWebCopies() {
  const before = [...webCopies]; // only these may be removed; uploads during the backfill add new ones
  const rows = await query('SELECT photo_original, photo_processed, category FROM items');
  const wanted = new Set();
  let made = 0;
  for (const r of rows) {
    const key = r.photo_processed || r.photo_original;
    const web = webKeyFor(key, r.category);
    if (!web) continue;
    wanted.add(web);
    if (webCopies.has(web) || !existsSync(keyPath(key))) continue;
    await addWebCopy(key, r.category);
    made++;
  }
  let removed = 0;
  for (const web of before) {
    if (wanted.has(web)) continue;
    await fs.unlink(keyPath(web)).catch(() => {});
    webCopies.delete(web);
    removed++;
  }
  if (made || removed) console.log(`  Web copies: made ${made}, removed ${removed} unused`);
}
