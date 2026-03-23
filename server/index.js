import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs/promises';
import { existsSync, mkdirSync } from 'fs';
import { execFile } from 'child_process';
import { v4 as uuidv4 } from 'uuid';
import convert from 'heic-convert';

const app = express();
const PORT = process.env.PORT || 3001;
const DATA_FILE = path.resolve('data/wardrobe.json');
const PHOTOS_DIR = path.resolve('photos');

// Ensure directories exist
['data', 'photos/originals', 'photos/processed'].forEach((dir) => {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
});

// Initialize wardrobe.json if missing
if (!existsSync(DATA_FILE)) {
  await fs.writeFile(
    DATA_FILE,
    JSON.stringify(
      {
        items: [],
        outfits: [],
        presets: ['casual', 'work', 'going-out', 'athletic', 'formal', 'date-night', 'travel'],
        meta: { lastUpdated: null, totalItems: 0 },
      },
      null,
      2
    )
  );
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use('/photos', express.static(PHOTOS_DIR));

// ─── Auth ──────────────────────────────────────────────────
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '<retired-password>';

app.post('/api/login', (req, res) => {
  if (req.body.password === ADMIN_PASSWORD) {
    res.json({ token: Buffer.from(ADMIN_PASSWORD).toString('base64') });
  } else {
    res.status(401).json({ error: 'Wrong password' });
  }
});

// Protect mutating endpoints — GET is always public
function requireAuth(req, res, next) {
  if (req.method === 'GET') return next();
  // Skip auth for login endpoint
  if (req.path === '/api/login') return next();
  // No password set = no auth required (local dev)
  if (!process.env.ADMIN_PASSWORD) return next();

  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token && Buffer.from(token, 'base64').toString() === ADMIN_PASSWORD) {
    return next();
  }
  res.status(401).json({ error: 'Login required' });
}

app.use('/api', requireAuth);

// Multer for photo uploads (save to temp, then convert if needed)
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
  const outputBuffer = await convert({
    buffer: inputBuffer,
    format: 'JPEG',
    quality: 0.9,
  });
  const jpegPath = filePath.replace(/\.[^.]+$/, '.jpg');
  await fs.writeFile(jpegPath, Buffer.from(outputBuffer));
  await fs.unlink(filePath);
  return jpegPath;
}

// ─── Background Removal ────────────────────────────────────

function removeBackground(originalPath, processedPath) {
  return new Promise((resolve, reject) => {
    const script = `from rembg import remove; from PIL import Image; out=remove(Image.open(r"${originalPath}")); out.save(r"${processedPath}")`;
    execFile('python', ['-c', script], { timeout: 120000 }, (err) => {
      if (err) reject(err);
      else resolve(processedPath);
    });
  });
}

async function removeBackgroundForItem(item, db) {
  const origFile = path.basename(item.photo.original);
  const procFile = origFile.replace(/\.[^.]+$/, '.png');
  const originalPath = path.resolve('photos/originals', origFile);
  const processedPath = path.resolve('photos/processed', procFile);

  await removeBackground(originalPath, processedPath);
  item.photo.processed = `photos/processed/${procFile}`;
  await writeDB(db);
  console.log(`  ✂ Background removed: ${item.name} → ${procFile}`);
}

// ─── Helpers ────────────────────────────────────────────────

async function readDB() {
  const raw = await fs.readFile(DATA_FILE, 'utf-8');
  return JSON.parse(raw);
}

async function writeDB(data) {
  data.meta.lastUpdated = new Date().toISOString();
  data.meta.totalItems = data.items.length;
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2));
}

// ─── Routes: Wardrobe ───────────────────────────────────────

app.get('/api/wardrobe', async (req, res) => {
  try {
    const db = await readDB();
    res.json(db);
  } catch (err) {
    res.status(500).json({ error: 'Failed to read wardrobe data' });
  }
});

// ─── Routes: Items ──────────────────────────────────────────

app.get('/api/items', async (req, res) => {
  try {
    const db = await readDB();
    const { category, color, season, style, search } = req.query;
    let items = db.items;
    if (category) items = items.filter((i) => i.category === category);
    if (color) items = items.filter((i) => i.colors?.name?.toLowerCase().includes(color.toLowerCase()));
    if (season) items = items.filter((i) => i.season?.includes(season));
    if (style) items = items.filter((i) => i.style?.includes(style));
    if (search) {
      const q = search.toLowerCase();
      items = items.filter((i) =>
        i.name?.toLowerCase().includes(q) ||
        i.brand?.toLowerCase().includes(q) ||
        i.category?.toLowerCase().includes(q)
      );
    }
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

app.get('/api/items/:id', async (req, res) => {
  try {
    const db = await readDB();
    const item = db.items.find((i) => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(item);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

// Upload photo — saves file and creates a skeleton item.
// Metadata (name, category, colors, etc.) gets filled in later
// by Claude Code when the human asks for batch analysis.
app.post('/api/items', upload.single('photo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No photo uploaded' });

    // Convert HEIC/HEIF to JPEG
    const originalPath = path.resolve(req.file.destination, req.file.filename);
    const finalPath = await convertToJpeg(originalPath);
    const finalFilename = path.basename(finalPath);

    // Parse any metadata sent along with the upload
    let metadata = {};
    if (req.body?.metadata) {
      try { metadata = JSON.parse(req.body.metadata); } catch {}
    }

    const item = {
      id: uuidv4(),
      name: metadata.name || req.body?.name || 'Unanalyzed Item',
      category: metadata.category || req.body?.category || 'other',
      subcategory: metadata.subcategory || null,
      colors: metadata.colors || { primary: '#888888', secondary: null, name: 'unknown' },
      brand: metadata.brand || null,
      season: metadata.season || ['spring', 'summer', 'fall', 'winter'],
      style: metadata.style || [],
      material: metadata.material || null,
      location: req.body?.location || '',
      notes: req.body?.notes || '',
      photo: {
        original: `photos/originals/${finalFilename}`,
        processed: null,
      },
      nfcTagId: req.body?.nfcTagId || null,
      tags: [],
      dateAdded: new Date().toISOString(),
      wearCount: 0,
      lastWorn: null,
    };

    const db = await readDB();
    db.items.push(item);
    await writeDB(db);

    console.log(`  + Added: ${item.name} (${item.category}) — ${finalFilename}`);
    res.status(201).json(item);

    // Background removal + AI analysis run async — don't block the response
    (async () => {
      try {
        await removeBackgroundForItem(item, await readDB());
      } catch (err) {
        console.error(`  Background removal failed for ${finalFilename}:`, err.message);
      }
      // Auto-analyze with OpenRouter if key is set
      if (OPENROUTER_API_KEY) {
        try {
          const freshDb = await readDB();
          const freshItem = freshDb.items.find((i) => i.id === item.id);
          if (freshItem) {
            const photoPath = freshItem.photo.processed || freshItem.photo.original;
            const analysis = await analyzeItemPhoto(photoPath);
            const photo = { ...freshItem.photo };
            Object.assign(freshItem, analysis, { id: freshItem.id, photo, dateAdded: freshItem.dateAdded });
            await writeDB(freshDb);
            console.log(`  AI analyzed: ${freshItem.name} (${freshItem.category})`);
          }
        } catch (err) {
          console.error(`  AI analysis failed for ${finalFilename}:`, err.message);
        }
      }
    })();
  } catch (err) {
    console.error('Error adding item:', err);
    res.status(500).json({ error: 'Failed to add item' });
  }
});

app.put('/api/items/:id', async (req, res) => {
  try {
    const db = await readDB();
    const idx = db.items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Item not found' });
    // Merge updates but preserve id and photo paths
    db.items[idx] = { ...db.items[idx], ...req.body, id: req.params.id };
    await writeDB(db);
    res.json(db.items[idx]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update item' });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  try {
    const db = await readDB();
    const idx = db.items.findIndex((i) => i.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Item not found' });
    const [removed] = db.items.splice(idx, 1);
    // Clean up photo files
    try {
      if (removed.photo?.original) await fs.unlink(path.resolve(removed.photo.original));
    } catch {}
    try {
      if (removed.photo?.processed) await fs.unlink(path.resolve(removed.photo.processed));
    } catch {}
    await writeDB(db);
    res.json({ message: 'Item deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

// ─── Routes: Outfits ────────────────────────────────────────

app.get('/api/outfits', async (req, res) => {
  try {
    const db = await readDB();
    res.json(db.outfits);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch outfits' });
  }
});

app.post('/api/outfits', async (req, res) => {
  try {
    const outfit = {
      id: uuidv4(),
      name: req.body.name || 'Untitled Outfit',
      preset: req.body.preset || null,
      slots: req.body.slots || {},
      dateCreated: new Date().toISOString(),
      favorite: req.body.favorite || false,
    };
    const db = await readDB();
    db.outfits.push(outfit);
    await writeDB(db);
    res.status(201).json(outfit);
  } catch (err) {
    res.status(500).json({ error: 'Failed to save outfit' });
  }
});

app.put('/api/outfits/:id', async (req, res) => {
  try {
    const db = await readDB();
    const idx = db.outfits.findIndex((o) => o.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Outfit not found' });
    db.outfits[idx] = { ...db.outfits[idx], ...req.body, id: req.params.id };
    await writeDB(db);
    res.json(db.outfits[idx]);
  } catch (err) {
    res.status(500).json({ error: 'Failed to update outfit' });
  }
});

app.delete('/api/outfits/:id', async (req, res) => {
  try {
    const db = await readDB();
    const idx = db.outfits.findIndex((o) => o.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Outfit not found' });
    db.outfits.splice(idx, 1);
    await writeDB(db);
    res.json({ message: 'Outfit deleted', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete outfit' });
  }
});

// ─── Routes: Randomizer ─────────────────────────────────────

app.post('/api/randomize', async (req, res) => {
  try {
    const { preset, season, categories } = req.body;
    const db = await readDB();
    let pool = [...db.items];

    if (season) pool = pool.filter((i) => i.season?.includes(season));
    if (preset) pool = pool.filter((i) => i.style?.includes(preset));

    const slots = categories || ['top', 'bottom', 'shoes'];
    const outfit = {};

    for (const slot of slots) {
      const candidates = pool.filter((i) => i.category === slot);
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
    const db = await readDB();
    const item = db.items.find((i) => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    await removeBackgroundForItem(item, db);
    res.json(item);
  } catch (err) {
    console.error('Background removal error:', err);
    res.status(500).json({ error: 'Background removal failed' });
  }
});

app.post('/api/remove-bg-all', async (req, res) => {
  try {
    const db = await readDB();
    const unprocessed = db.items.filter((i) => !i.photo?.processed);
    res.json({ message: `Processing ${unprocessed.length} items in background` });
    for (const item of unprocessed) {
      try { await removeBackgroundForItem(item, await readDB()); }
      catch (err) { console.error(`  ⚠ Failed: ${item.name}`, err.message); }
    }
  } catch (err) {
    res.status(500).json({ error: 'Batch processing failed' });
  }
});

// ─── Routes: AI Analysis (OpenRouter) ──────────────────────

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';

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
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image_url',
              image_url: { url: `data:${mimeType};base64,${base64Image}` },
            },
            {
              type: 'text',
              text: `Analyze this clothing item photo. Return ONLY valid JSON with no markdown formatting, no code fences. Use this exact structure:
{
  "name": "short descriptive name e.g. Black Slim Jeans",
  "category": "one of: top, bottom, dress, outerwear, shoes, accessory, underwear, swimwear, activewear, other",
  "subcategory": "specific type e.g. t-shirt, jeans, sneakers, hat, watch, hoodie, jacket, shorts, polo, button-down, bomber, parka, boots, sandals, cap, beanie",
  "colors": {
    "primary": "#hex",
    "secondary": "#hex or null",
    "name": "color name e.g. black, navy, olive"
  },
  "brand": "brand name if visible, otherwise null",
  "brandDomain": "brand website domain e.g. nike.com, adidas.com, uniqlo.com, carhartt.com — null if brand unknown",
  "season": ["array of: spring, summer, fall, winter"],
  "style": ["array of: casual, work, going-out, athletic, formal, date-night, travel"],
  "material": "best guess e.g. cotton, denim, leather, polyester, wool, nylon"
}`,
            },
          ],
        },
      ],
      max_tokens: 500,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`OpenRouter API error: ${response.status} ${err}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content || '';

  // Parse JSON from response — strip code fences if model includes them
  const jsonStr = content.replace(/```json?\s*/g, '').replace(/```\s*/g, '').trim();
  const result = JSON.parse(jsonStr);

  // Auto-fill brandDomain if the AI didn't return one
  if (result.brand && !result.brandDomain) {
    const KNOWN_DOMAINS = {
      'nike': 'nike.com', 'adidas': 'adidas.com', 'puma': 'puma.com',
      'new balance': 'newbalance.com', 'converse': 'converse.com', 'vans': 'vans.com',
      'reebok': 'reebok.com', 'asics': 'asics.com', 'under armour': 'underarmour.com',
      'jordan': 'nike.com', 'air jordan': 'nike.com',
      'uniqlo': 'uniqlo.com', 'zara': 'zara.com', 'h&m': 'hm.com',
      'gap': 'gap.com', 'old navy': 'oldnavy.gap.com', 'banana republic': 'bananarepublic.gap.com',
      'levis': 'levi.com', "levi's": 'levi.com', 'wrangler': 'wrangler.com',
      'carhartt': 'carhartt.com', 'dickies': 'dickies.com',
      'ralph lauren': 'ralphlauren.com', 'polo': 'ralphlauren.com',
      'tommy hilfiger': 'tommy.com', 'calvin klein': 'calvinklein.com',
      'gucci': 'gucci.com', 'louis vuitton': 'louisvuitton.com', 'prada': 'prada.com',
      'burberry': 'burberry.com', 'versace': 'versace.com', 'balenciaga': 'balenciaga.com',
      'off-white': 'off---white.com', 'supreme': 'supremenewyork.com',
      'stussy': 'stussy.com', 'bape': 'bape.com', 'kith': 'kith.com',
      'fear of god': 'fearofgod.com', 'essentials': 'fearofgod.com',
      'yeezy': 'yeezy.com', 'stampd': 'stampd.com',
      'champion': 'champion.com', 'the north face': 'thenorthface.com',
      'patagonia': 'patagonia.com', 'columbia': 'columbia.com',
      'timberland': 'timberland.com', 'dr. martens': 'drmartens.com',
      'birkenstock': 'birkenstock.com', 'crocs': 'crocs.com',
      'hoka': 'hoka.com', 'on': 'on.com', 'salomon': 'salomon.com',
      'arc\'teryx': 'arcteryx.com', 'lululemon': 'lululemon.com',
      'rolex': 'rolex.com', 'casio': 'casio.com', 'seiko': 'seikowatches.com',
      'apple': 'apple.com', 'g-shock': 'gshock.com',
    };
    const key = result.brand.toLowerCase().trim();
    result.brandDomain = KNOWN_DOMAINS[key] || `${key.replace(/[^a-z0-9]/g, '')}.com`;
  }

  return result;
}

app.post('/api/analyze/:id', async (req, res) => {
  try {
    if (!OPENROUTER_API_KEY) {
      return res.status(500).json({ error: 'OPENROUTER_API_KEY not configured' });
    }

    const db = await readDB();
    const item = db.items.find((i) => i.id === req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });

    const photoPath = item.photo.processed || item.photo.original;
    const analysis = await analyzeItemPhoto(photoPath);

    // Merge analysis into item, preserving photo paths and id
    const photo = { ...item.photo };
    Object.assign(item, analysis, { id: item.id, photo, dateAdded: item.dateAdded });
    await writeDB(db);

    console.log(`  AI analyzed: ${item.name} (${item.category})`);
    res.json(item);
  } catch (err) {
    console.error('Analysis error:', err.message);
    res.status(500).json({ error: `Analysis failed: ${err.message}` });
  }
});

// Batch analyze all unanalyzed items
app.post('/api/analyze-all', async (req, res) => {
  try {
    if (!OPENROUTER_API_KEY) {
      return res.status(500).json({ error: 'OPENROUTER_API_KEY not configured' });
    }

    const db = await readDB();
    const unanalyzed = db.items.filter((i) => i.name === 'Unanalyzed Item');
    res.json({ message: `Analyzing ${unanalyzed.length} items in background` });

    for (const item of unanalyzed) {
      try {
        const photoPath = item.photo.processed || item.photo.original;
        const analysis = await analyzeItemPhoto(photoPath);
        const freshDb = await readDB();
        const freshItem = freshDb.items.find((i) => i.id === item.id);
        if (freshItem) {
          const photo = { ...freshItem.photo };
          Object.assign(freshItem, analysis, { id: freshItem.id, photo, dateAdded: freshItem.dateAdded });
          await writeDB(freshDb);
          console.log(`  AI analyzed: ${freshItem.name} (${freshItem.category})`);
        }
      } catch (err) {
        console.error(`  Failed to analyze ${item.id}:`, err.message);
      }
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
  console.log(`  OpenRouter AI: ${OPENROUTER_API_KEY ? 'ENABLED' : 'DISABLED (set OPENROUTER_API_KEY)'}\n`);
});
