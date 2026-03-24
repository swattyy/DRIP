import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { existsSync, mkdirSync } from 'fs';
import { execFile, spawn } from 'child_process';
import { createInterface } from 'readline';
import { v4 as uuidv4 } from 'uuid';
import convert from 'heic-convert';
import { createClient } from '@supabase/supabase-js';

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Supabase ──────────────────────────────────────────────
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const STORAGE_URL = `${process.env.SUPABASE_URL}/storage/v1/object/public/photos`;

// ─── Local dirs (still needed for temp upload + bg removal) ─
['photos/originals', 'photos/processed'].forEach((dir) => {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
});

// ─── Helpers: DB row <-> client format ──────────────────────

function toClientFormat(row) {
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
      original: row.photo_original ? `${STORAGE_URL}/${row.photo_original}` : null,
      processed: row.photo_processed ? `${STORAGE_URL}/${row.photo_processed}` : null,
    },
    nfcTagId: row.nfc_tag_id,
    tags: row.tags,
    estimatedValue: row.estimated_value,
    valueReason: row.value_reason,
    estimatedYear: row.estimated_year,
    wearCount: row.wear_count,
    lastWorn: row.last_worn,
    processingStatus: row.processing_status,
    dateAdded: row.date_added,
  };
}

function toDbFormat(body) {
  const row = {};
  if (body.name !== undefined) row.name = body.name;
  if (body.category !== undefined) row.category = body.category;
  if (body.subcategory !== undefined) row.subcategory = body.subcategory;
  if (body.colors) {
    if (body.colors.primary !== undefined) row.color_primary = body.colors.primary;
    if (body.colors.secondary !== undefined) row.color_secondary = body.colors.secondary;
    if (body.colors.name !== undefined) row.color_name = body.colors.name;
  }
  if (body.brand !== undefined) row.brand = body.brand;
  if (body.brandDomain !== undefined) row.brand_domain = body.brandDomain;
  if (body.season !== undefined) row.season = body.season;
  if (body.style !== undefined) row.style = body.style;
  if (body.material !== undefined) row.material = body.material;
  if (body.location !== undefined) row.location = body.location;
  if (body.notes !== undefined) row.notes = body.notes;
  if (body.nfcTagId !== undefined) row.nfc_tag_id = body.nfcTagId;
  if (body.tags !== undefined) row.tags = body.tags;
  if (body.estimatedValue !== undefined) row.estimated_value = body.estimatedValue;
  if (body.valueReason !== undefined) row.value_reason = body.valueReason;
  if (body.estimatedYear !== undefined) row.estimated_year = body.estimatedYear;
  if (body.wearCount !== undefined) row.wear_count = body.wearCount;
  if (body.lastWorn !== undefined) row.last_worn = body.lastWorn;
  if (body.processingStatus !== undefined) row.processing_status = body.processingStatus;
  return row;
}

// ─── Middleware ─────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '50mb' }));
// Keep local photo serving as fallback
app.use('/photos', express.static(path.resolve('photos')));

// ─── Auth ──────────────────────────────────────────────────
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '<retired-password>';

app.post('/api/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) {
    res.json({ token: Buffer.from(ADMIN_PASSWORD).toString('base64') });
  } else {
    res.status(401).json({ error: 'Wrong password' });
  }
});

function requireAuth(req, res, next) {
  if (req.method === 'GET') return next();
  if (req.path === '/api/login') return next();
  if (!process.env.ADMIN_PASSWORD) return next();
  // Only lock down uploads and deletes — everything else is open
  const isUpload = req.method === 'POST' && req.path === '/api/items';
  const isDelete = req.method === 'DELETE';
  if (!isUpload && !isDelete) return next();
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token && Buffer.from(token, 'base64').toString() === ADMIN_PASSWORD) return next();
  res.status(401).json({ error: 'Login required' });
}

app.use('/api', requireAuth);

// ─── Multer ────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: 'photos/originals/',
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 20 * 1024 * 1024 } });

const HEIC_EXTS = ['.heic', '.heif'];

async function convertToJpeg(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (!HEIC_EXTS.includes(ext)) return filePath;
  const inputBuffer = await fs.readFile(filePath);
  const outputBuffer = await convert({ buffer: inputBuffer, format: 'JPEG', quality: 0.9 });
  const jpegPath = filePath.replace(/\.[^.]+$/, '.jpg');
  await fs.writeFile(jpegPath, Buffer.from(outputBuffer));
  await fs.unlink(filePath);
  return jpegPath;
}

// ─── Upload to Supabase Storage ────────────────────────────

async function uploadToStorage(localPath, storagePath) {
  const fileBuffer = await fs.readFile(localPath);
  const ext = path.extname(localPath).toLowerCase();
  const contentType = ext === '.png' ? 'image/png' : 'image/jpeg';
  const { error } = await supabase.storage.from('photos').upload(storagePath, fileBuffer, { contentType, upsert: true });
  if (error) console.error(`  Storage upload failed ${storagePath}:`, error.message);
  return error ? null : storagePath;
}

// ─── Background Removal (persistent BiRefNet worker) ───────

let bgWorker = null;
let bgWorkerReady = false;
let bgQueue = [];

function startBgWorker() {
  const workerPath = path.resolve('server/bg-worker.py');
  if (!existsSync(workerPath)) {
    console.log('  bg-worker.py not found, bg removal disabled');
    return;
  }
  try {
    bgWorker = spawn('python', [workerPath], { stdio: ['pipe', 'pipe', 'pipe'] });
  } catch {
    console.log('  Python not available, bg removal disabled');
    return;
  }
  bgWorker.on('error', () => {
    console.log('  Python not available, bg removal disabled');
    bgWorker = null;
  });
  const rl = createInterface({ input: bgWorker.stdout });
  rl.on('line', (line) => {
    try {
      const msg = JSON.parse(line);
      if (msg.status === 'ready') {
        bgWorkerReady = true;
        console.log('  BiRefNet worker ready');
        while (bgQueue.length > 0) {
          const { orig, proc, resolve, reject } = bgQueue.shift();
          sendToBgWorker(orig, proc, resolve, reject);
        }
      } else if (msg.status === 'ok' || msg.status === 'error') {
        if (bgWorker._pending) {
          const { resolve, reject } = bgWorker._pending;
          bgWorker._pending = null;
          if (msg.status === 'ok') resolve(msg.output);
          else reject(new Error(msg.error));
          if (bgQueue.length > 0) {
            const next = bgQueue.shift();
            sendToBgWorker(next.orig, next.proc, next.resolve, next.reject);
          }
        }
      }
    } catch {}
  });
  bgWorker.stderr.on('data', (data) => {
    const msg = data.toString().trim();
    if (msg && !msg.includes('FutureWarning') && !msg.includes('UserWarning')) {
      console.error('  bg-worker:', msg);
    }
  });
  bgWorker.on('close', (code) => {
    bgWorkerReady = false;
    bgWorker = null;
    if (code === null || code === 0) {
      console.log('  bg-worker exited, restarting...');
      setTimeout(startBgWorker, 2000);
    } else {
      console.log('  bg-worker exited with code ' + code + ', bg removal disabled');
    }
  });
}

function sendToBgWorker(orig, proc, resolve, reject) {
  bgWorker._pending = { resolve, reject };
  bgWorker.stdin.write(JSON.stringify({ input: orig, output: proc }) + '\n');
}

function removeBackground(originalPath, processedPath) {
  return new Promise((resolve, reject) => {
    if (!bgWorker) {
      const script = `from rembg import remove, new_session; from PIL import Image; s=new_session("birefnet-general"); out=remove(Image.open(r"${originalPath}"), session=s); out.save(r"${processedPath}")`;
      execFile('python', ['-c', script], { timeout: 180000 }, (err) => {
        if (err) reject(err); else resolve(processedPath);
      });
      return;
    }
    if (!bgWorkerReady || bgWorker._pending) {
      bgQueue.push({ orig: originalPath, proc: processedPath, resolve, reject });
    } else {
      sendToBgWorker(originalPath, processedPath, resolve, reject);
    }
  });
}

startBgWorker();

// ─── Routes: Wardrobe ───────────────────────────────────────

app.get('/api/wardrobe', async (req, res) => {
  try {
    const { data: items, error: iErr } = await supabase.from('items').select('*').order('date_added', { ascending: false });
    const { data: outfits, error: oErr } = await supabase.from('outfits').select('*').order('date_created', { ascending: false });
    if (iErr || oErr) throw new Error(iErr?.message || oErr?.message);

    res.json({
      items: (items || []).map(toClientFormat),
      outfits: (outfits || []).map((o) => ({ ...o, dateCreated: o.date_created })),
      presets: ['casual', 'work', 'going-out', 'athletic', 'formal', 'date-night', 'travel'],
      meta: { lastUpdated: new Date().toISOString(), totalItems: items?.length || 0 },
    });
  } catch (err) {
    console.error('Wardrobe fetch error:', err.message);
    res.status(500).json({ error: 'Failed to read wardrobe data' });
  }
});

// ─── Routes: Items ──────────────────────────────────────────

app.get('/api/items', async (req, res) => {
  try {
    let query = supabase.from('items').select('*').order('date_added', { ascending: false });
    const { category, search } = req.query;
    if (category) query = query.eq('category', category);
    if (search) query = query.or(`name.ilike.%${search}%,brand.ilike.%${search}%,category.ilike.%${search}%`);

    const { data, error } = await query;
    if (error) throw error;
    res.json((data || []).map(toClientFormat));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

app.get('/api/items/:id', async (req, res) => {
  try {
    const { data, error } = await supabase.from('items').select('*').eq('id', req.params.id).single();
    if (error || !data) return res.status(404).json({ error: 'Item not found' });
    res.json(toClientFormat(data));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

app.post('/api/items', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No photo uploaded' });

    const originalPath = path.resolve(req.file.destination, req.file.filename);
    const finalPath = await convertToJpeg(originalPath);
    const finalFilename = path.basename(finalPath);

    let metadata = {};
    if (req.body?.metadata) {
      try { metadata = JSON.parse(req.body.metadata); } catch {}
    }

    // Upload original to Supabase Storage
    const origStoragePath = `originals/${finalFilename}`;
    await uploadToStorage(finalPath, origStoragePath);

    const id = uuidv4();
    const row = {
      id,
      name: metadata.name || req.body?.name || 'Unanalyzed Item',
      category: metadata.category || req.body?.category || 'other',
      subcategory: metadata.subcategory || null,
      color_primary: metadata.colors?.primary || '#888888',
      color_secondary: metadata.colors?.secondary || null,
      color_name: metadata.colors?.name || 'unknown',
      brand: metadata.brand || null,
      season: metadata.season || ['spring', 'summer', 'fall', 'winter'],
      style: metadata.style || [],
      material: metadata.material || null,
      location: req.body?.location || '',
      notes: req.body?.notes || '',
      photo_original: origStoragePath,
      photo_processed: null,
      nfc_tag_id: req.body?.nfcTagId || null,
      tags: [],
      processing_status: 'removing-bg',
    };

    const { data, error } = await supabase.from('items').insert(row).select().single();
    if (error) throw error;

    const clientItem = toClientFormat(data);
    console.log(`  + Added: ${clientItem.name} (${clientItem.category}) — ${finalFilename}`);
    res.status(201).json(clientItem);

    // Background removal + AI analysis async
    (async () => {
      const procFile = finalFilename.replace(/\.[^.]+$/, '.png');
      const processedLocalPath = path.resolve('photos/processed', procFile);

      // Step 1: Background removal
      try {
        await removeBackground(finalPath, processedLocalPath);
        // Upload processed to Supabase Storage
        const procStoragePath = `processed/${procFile}`;
        await uploadToStorage(processedLocalPath, procStoragePath);
        await supabase.from('items').update({ photo_processed: procStoragePath }).eq('id', id);
        console.log(`  BG removed: ${finalFilename} -> ${procFile}`);
      } catch (err) {
        console.error(`  BG removal failed for ${finalFilename}:`, err.message);
      }

      // Step 2: AI analysis
      if (OPENROUTER_API_KEY) {
        try {
          await supabase.from('items').update({ processing_status: 'analyzing' }).eq('id', id);

          // Re-read to get latest photo paths
          const { data: freshItem } = await supabase.from('items').select('*').eq('id', id).single();
          const photoLocalPath = existsSync(processedLocalPath) ? processedLocalPath : finalPath;
          const analysis = await analyzeItemPhoto(photoLocalPath);

          const analysisDb = toDbFormat(analysis);
          analysisDb.processing_status = null;
          if (analysis.brandDomain) analysisDb.brand_domain = analysis.brandDomain;
          if (analysis.estimatedValue) analysisDb.estimated_value = Number(analysis.estimatedValue);
          if (analysis.valueReason) analysisDb.value_reason = analysis.valueReason;
          if (analysis.estimatedYear) analysisDb.estimated_year = analysis.estimatedYear;
          if (analysis.notes) analysisDb.notes = analysis.notes;

          await supabase.from('items').update(analysisDb).eq('id', id);
          console.log(`  AI analyzed: ${analysis.name} (${analysis.category})`);
        } catch (err) {
          console.error(`  AI analysis failed for ${finalFilename}:`, err.message);
          await supabase.from('items').update({ processing_status: null }).eq('id', id);
        }
      } else {
        await supabase.from('items').update({ processing_status: null }).eq('id', id);
      }
    })();
  } catch (err) {
    console.error('Error adding item:', err);
    res.status(500).json({ error: 'Failed to add item' });
  }
});

app.put('/api/items/:id', async (req, res) => {
  try {
    const updates = toDbFormat(req.body);
    const { data, error } = await supabase.from('items').update(updates).eq('id', req.params.id).select().single();
    if (error || !data) return res.status(404).json({ error: 'Item not found' });
    res.json(toClientFormat(data));
  } catch (err) {
    res.status(500).json({ error: 'Failed to update item' });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  try {
    // Get item to delete storage files
    const { data: item } = await supabase.from('items').select('photo_original, photo_processed').eq('id', req.params.id).single();
    if (item) {
      if (item.photo_original) await supabase.storage.from('photos').remove([item.photo_original]);
      if (item.photo_processed) await supabase.storage.from('photos').remove([item.photo_processed]);
    }
    const { error } = await supabase.from('items').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ message: 'Item deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

// ─── Routes: Outfits ────────────────────────────────────────

app.get('/api/outfits', async (req, res) => {
  try {
    const { data, error } = await supabase.from('outfits').select('*').order('date_created', { ascending: false });
    if (error) throw error;
    res.json((data || []).map((o) => ({ ...o, dateCreated: o.date_created })));
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch outfits' });
  }
});

app.post('/api/outfits', async (req, res) => {
  try {
    const row = {
      name: req.body.name || 'Untitled Outfit',
      preset: req.body.preset || null,
      slots: req.body.slots || {},
      favorite: req.body.favorite || false,
    };
    const { data, error } = await supabase.from('outfits').insert(row).select().single();
    if (error) throw error;
    res.status(201).json({ ...data, dateCreated: data.date_created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save outfit' });
  }
});

app.put('/api/outfits/:id', async (req, res) => {
  try {
    const updates = {};
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.preset !== undefined) updates.preset = req.body.preset;
    if (req.body.slots !== undefined) updates.slots = req.body.slots;
    if (req.body.favorite !== undefined) updates.favorite = req.body.favorite;
    const { data, error } = await supabase.from('outfits').update(updates).eq('id', req.params.id).select().single();
    if (error || !data) return res.status(404).json({ error: 'Outfit not found' });
    res.json({ ...data, dateCreated: data.date_created });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update outfit' });
  }
});

app.delete('/api/outfits/:id', async (req, res) => {
  try {
    const { error } = await supabase.from('outfits').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ message: 'Outfit deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete outfit' });
  }
});

// ─── Routes: Randomizer ─────────────────────────────────────

app.post('/api/randomize', async (req, res) => {
  try {
    const { preset, season, categories } = req.body;
    const { data: allItems } = await supabase.from('items').select('id, category, subcategory, season, style');
    let pool = allItems || [];
    if (season) pool = pool.filter((i) => i.season?.includes(season));
    if (preset) pool = pool.filter((i) => i.style?.includes(preset));

    const slots = categories || ['top', 'bottom', 'shoes'];
    const outfit = {};
    for (const slot of slots) {
      let candidates;
      if (slot === 'accessory') {
        candidates = pool.filter((i) => i.category === 'accessory' && (i.subcategory === 'hat' || i.subcategory === 'cap'));
      } else if (slot === 'other') {
        candidates = pool.filter((i) => i.category === 'accessory' && i.subcategory === 'watch');
      } else {
        candidates = pool.filter((i) => i.category === slot);
      }
      if (candidates.length > 0) {
        outfit[slot] = candidates[Math.floor(Math.random() * candidates.length)].id;
      }
    }
    res.json({ slots: outfit });
  } catch (err) {
    res.status(500).json({ error: 'Failed to randomize outfit' });
  }
});

// ─── Routes: Background Removal ────────────────────────────

app.post('/api/remove-bg/:id', async (req, res) => {
  try {
    const { data: item } = await supabase.from('items').select('*').eq('id', req.params.id).single();
    if (!item) return res.status(404).json({ error: 'Item not found' });
    // Download original from storage, process locally, re-upload
    const origFilename = path.basename(item.photo_original);
    const localOrig = path.resolve('photos/originals', origFilename);
    if (!existsSync(localOrig)) {
      const { data: blob } = await supabase.storage.from('photos').download(item.photo_original);
      await fs.writeFile(localOrig, Buffer.from(await blob.arrayBuffer()));
    }
    const procFile = origFilename.replace(/\.[^.]+$/, '.png');
    const localProc = path.resolve('photos/processed', procFile);
    await removeBackground(localOrig, localProc);
    const procStoragePath = `processed/${procFile}`;
    await uploadToStorage(localProc, procStoragePath);
    await supabase.from('items').update({ photo_processed: procStoragePath }).eq('id', req.params.id);
    const { data: updated } = await supabase.from('items').select('*').eq('id', req.params.id).single();
    res.json(toClientFormat(updated));
  } catch (err) {
    console.error('Background removal error:', err);
    res.status(500).json({ error: 'Background removal failed' });
  }
});

// ─── Routes: AI Analysis (OpenRouter) ──────────────────────

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';

async function analyzeItemPhoto(photoPath) {
  if (!OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY not set');

  const absPath = path.resolve(photoPath);
  const imageBuffer = await fs.readFile(absPath);
  const base64Image = imageBuffer.toString('base64');
  const ext = path.extname(absPath).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : 'image/jpeg';

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'google/gemini-2.0-flash-001',
      messages: [{
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: `data:${mimeType};base64,${base64Image}` } },
          { type: 'text', text: `Analyze this clothing item photo. Return ONLY valid JSON with no markdown formatting, no code fences.

NAMING RULES:
- Always put the brand name first: "Nike Air Force 1", "Cartier Santos Galbee", "Volcom Stone Graphic Tee"
- Try to identify the actual product/model name if possible (e.g. "Nike Blazer Mid 77" not "White High Top Sneakers")
- Include any visible reference numbers, style codes, or model numbers in the notes field
- If brand is unknown, just describe the item: "Black Leather Belt"

BRAND RULES:
- Look carefully at logos, tags, labels, buttons, zippers, and stitching patterns
- "Rolling Stones" is not a clothing brand — it's band merch, brand should be the actual manufacturer if visible
- For collaboration items use "Brand x Brand" format: "Nike x Undercover"

PRICING RULES:
- If the item is currently sold new at retail, use the NEW RETAIL price
- Only use resale pricing for items that are discontinued, vintage, or limited edition
- For watches and luxury goods, include any visible reference/model numbers for accurate pricing

Use this exact structure:
{
  "name": "Brand + product name e.g. Nike Air Force 1 Low White",
  "category": "one of: top, bottom, dress, outerwear, shoes, accessory, underwear, swimwear, activewear, other",
  "subcategory": "specific type e.g. t-shirt, jeans, sneakers, hat, watch, hoodie, jacket, shorts, polo, button-down, bomber, parka, boots, sandals, cap, beanie",
  "colors": { "primary": "#hex", "secondary": "#hex or null", "name": "color name e.g. black, navy, olive" },
  "brand": "brand name if visible, otherwise null",
  "brandDomain": "brand website domain e.g. nike.com, adidas.com — null if brand unknown",
  "season": ["array of: spring, summer, fall, winter"],
  "style": ["array of: casual, work, going-out, athletic, formal, date-night, travel"],
  "material": "best guess e.g. cotton, denim, leather, polyester, wool, nylon",
  "estimatedValue": "number in USD — use current NEW retail price if still sold, otherwise resale value",
  "valueReason": "1-2 sentences: state if price is retail or resale, cite source",
  "estimatedYear": "estimated year or decade e.g. '2019', '1990s', 'early 2000s'. null if truly impossible to estimate.",
  "notes": "any visible reference numbers, style codes, model numbers, or distinguishing details"
}` },
        ],
      }],
      max_tokens: 800,
    }),
  });

  if (!response.ok) throw new Error(`OpenRouter API error: ${response.status}`);
  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';
  const jsonStr = content.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  const result = JSON.parse(jsonStr);

  if (result.brand && !result.brandDomain) {
    const KNOWN_DOMAINS = {
      'nike': 'nike.com', 'adidas': 'adidas.com', 'vans': 'vans.com',
      'casio': 'casio.com', 'diesel': 'diesel.com', 'wrangler': 'wrangler.com',
      'the north face': 'thenorthface.com', 'stone island': 'stoneisland.com',
      'stampd': 'stampd.com', 'golf wang': 'golfwang.com', "levi's": 'levi.com',
      'carhartt': 'carhartt.com', 'carhartt wip': 'carhartt-wip.com',
      'champion': 'champion.com', 'patagonia': 'patagonia.com',
      'gucci': 'gucci.com', 'prada': 'prada.com', 'balenciaga': 'balenciaga.com',
      'supreme': 'supremenewyork.com', 'stussy': 'stussy.com', 'kith': 'kith.com',
      'fear of god': 'fearofgod.com', 'yeezy': 'yeezy.com',
      'rolex': 'rolex.com', 'cartier': 'cartier.com', 'seiko': 'seikowatches.com',
    };
    const key = result.brand.toLowerCase().trim();
    result.brandDomain = KNOWN_DOMAINS[key] || `${key.replace(/[^a-z0-9]/g, '')}.com`;
  }
  return result;
}

app.post('/api/analyze/:id', async (req, res) => {
  try {
    if (!OPENROUTER_API_KEY) return res.status(500).json({ error: 'OPENROUTER_API_KEY not configured' });

    const { data: item } = await supabase.from('items').select('*').eq('id', req.params.id).single();
    if (!item) return res.status(404).json({ error: 'Item not found' });

    // Download photo locally for analysis
    const storagePath = item.photo_processed || item.photo_original;
    const localFilename = path.basename(storagePath);
    const localPath = path.resolve('photos', storagePath.includes('processed') ? 'processed' : 'originals', localFilename);
    if (!existsSync(localPath)) {
      const { data: blob } = await supabase.storage.from('photos').download(storagePath);
      await fs.writeFile(localPath, Buffer.from(await blob.arrayBuffer()));
    }

    const analysis = await analyzeItemPhoto(localPath);
    const updates = toDbFormat(analysis);
    if (analysis.brandDomain) updates.brand_domain = analysis.brandDomain;
    if (analysis.estimatedValue) updates.estimated_value = Number(analysis.estimatedValue);
    if (analysis.valueReason) updates.value_reason = analysis.valueReason;
    if (analysis.estimatedYear) updates.estimated_year = analysis.estimatedYear;
    if (analysis.notes) updates.notes = analysis.notes;

    const { data: updated } = await supabase.from('items').update(updates).eq('id', req.params.id).select().single();
    console.log(`  AI analyzed: ${updated.name} (${updated.category})`);
    res.json(toClientFormat(updated));
  } catch (err) {
    console.error('Analysis error:', err.message);
    res.status(500).json({ error: `Analysis failed: ${err.message}` });
  }
});

app.post('/api/estimate-value/:id', async (req, res) => {
  try {
    const useGemini = !!GEMINI_API_KEY;
    if (!useGemini && !OPENROUTER_API_KEY) return res.status(500).json({ error: 'No AI API key configured' });

    const { data: item } = await supabase.from('items').select('*').eq('id', req.params.id).single();
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const prompt = `Find the accurate current value of this item. Search the web for real prices.

Item: ${item.name}
Brand: ${item.brand || 'unknown'}
Category: ${item.category} / ${item.subcategory || ''}
Material: ${item.material || 'unknown'}
Color: ${item.color_name || 'unknown'}
${item.notes ? `Reference/Model info: ${item.notes}` : ''}

PRICING RULES:
- FIRST check if this item is currently sold new at retail AND still in stock. If yes, use the NEW RETAIL price.
- If the item is discontinued or no longer in stock anywhere: use REALISTIC resale value, not the highest listing. Look at actual SOLD prices and average listings, not outliers.
- For watches and luxury goods: search using any reference numbers or model numbers provided. These are critical for accurate pricing.
- For collaboration/limited items: check StockX, Grailed, GOAT for current market price.
- Aim for a realistic "what would this actually sell for today" price, not the highest possible asking price. Factor in that items lose value over time unless they are rare/limited/hype.

Search the brand's official site, Google Shopping, StockX, Grailed, eBay sold listings, TheRealReal, GOAT, Depop.

Return ONLY valid JSON, no code fences: { "estimatedValue": "number, no $", "valueReason": "1-2 sentences: state if retail or resale price, cite the source/platform and specific prices found", "estimatedYear": "year or decade, null if unknown" }`;

    let content;

    if (useGemini) {
      // Gemini API direct — with Google Search grounding for real pricing data
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { maxOutputTokens: 1024, thinkingConfig: { thinkingBudget: 0 } },
        }),
      });
      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gemini API error ${response.status}: ${errBody}`);
      }
      const data = await response.json();
      content = data.candidates?.[0]?.content?.parts
        ?.filter(p => p.text)
        ?.map(p => p.text)
        ?.join('') || '';
      console.log('  Value estimation via Gemini (with search grounding)');
    } else {
      // Fallback to OpenRouter
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'google/gemini-2.0-flash-001',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 300,
        }),
      });
      if (!response.ok) throw new Error('OpenRouter API error');
      const data = await response.json();
      content = data.choices?.[0]?.message?.content || '';
      console.log('  Value estimation via OpenRouter (no search grounding)');
    }

    const result = JSON.parse(content.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim());

    const updates = { estimated_value: Number(result.estimatedValue), value_reason: result.valueReason };
    if (result.estimatedYear) updates.estimated_year = result.estimatedYear;
    const { data: updated } = await supabase.from('items').update(updates).eq('id', req.params.id).select().single();

    console.log(`  Value updated: ${updated.name} = $${updated.estimated_value}`);
    res.json(toClientFormat(updated));
  } catch (err) {
    console.error('Value estimation error:', err.message);
    res.status(500).json({ error: `Value estimation failed: ${err.message}` });
  }
});

app.post('/api/analyze-all', async (req, res) => {
  try {
    if (!OPENROUTER_API_KEY) return res.status(500).json({ error: 'OPENROUTER_API_KEY not configured' });
    const { data: items } = await supabase.from('items').select('id').eq('name', 'Unanalyzed Item');
    res.json({ message: `Analyzing ${items?.length || 0} items in background` });
    // Run in background — response already sent
    for (const item of (items || [])) {
      try {
        await fetch(`http://localhost:${PORT}/api/analyze/${item.id}`, { method: 'POST' });
      } catch {}
    }
  } catch (err) {
    res.status(500).json({ error: 'Batch analysis failed' });
  }
});

// ─── Serve Frontend (production) ────────────────────────────

const DIST_DIR = path.resolve('dist');
if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api') && !req.path.startsWith('/photos')) {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    }
  });
}

// ─── Start ──────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`\n  D.R.I.P. server running at http://localhost:${PORT}`);
  console.log(`  Supabase: ${process.env.SUPABASE_URL ? 'CONNECTED' : 'NOT CONFIGURED'}`);
  console.log(`  OpenRouter AI: ${OPENROUTER_API_KEY ? 'ENABLED' : 'DISABLED'}`);
  console.log(`  Gemini (search grounding): ${GEMINI_API_KEY ? 'ENABLED' : 'DISABLED'}\n`);
});
