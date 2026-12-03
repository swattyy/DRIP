// Load the demo wardrobe (demo/items.json + demo/photos) so DRIP can be tried without your own clothes.
// Usage (in the app container): node scripts/seed-demo.js /demo      (mount the repo's demo/ folder at /demo)
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { pool, initSchema, insert, ITEM_COLUMNS, OUTFIT_COLUMNS } from '../server/db.js';
import { ensureDirs, writeKey, makeWebCopy } from '../server/storage.js';

const dir = process.argv[2] || 'demo';
const data = JSON.parse(fs.readFileSync(path.join(dir, 'items.json'), 'utf8'));

await initSchema();
await ensureDirs();
const ids = {};
for (const it of data.items) {
  const id = randomUUID();
  const buf = fs.readFileSync(path.join(dir, 'photos', it.photo));
  const original = await writeKey(`originals/${id}.png`, buf);
  const processed = await writeKey(`processed/${id}.png`, buf);
  const { key, photo, ...fields } = it;
  await insert('items', { id, ...fields, photo_original: original, photo_processed: processed, tags: [] }, ITEM_COLUMNS);
  await makeWebCopy(processed, it.category);
  ids[key] = id;
  console.log('added', it.name);
}
for (const o of data.outfits || []) {
  const slots = Object.fromEntries(Object.entries(o.slots).map(([slot, key]) => [slot, ids[key] || null]));
  await insert('outfits', { name: o.name, slots }, OUTFIT_COLUMNS);
  console.log('added outfit', o.name);
}
await pool.end();
