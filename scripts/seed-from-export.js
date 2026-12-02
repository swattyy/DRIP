// Load items and outfits from a Supabase JSON export into Postgres. Safe to re-run: existing ids are skipped.
// Usage: DATABASE_URL=... node scripts/seed-from-export.js <dir containing items.json and outfits.json>
import fs from 'fs';
import path from 'path';
import { pool, initSchema, ITEM_COLUMNS, OUTFIT_COLUMNS } from '../server/db.js';

const dir = process.argv[2];
if (!dir) { console.error('usage: seed-from-export.js <dir>'); process.exit(2); }
const items = JSON.parse(fs.readFileSync(path.join(dir, 'items.json'), 'utf8'));
const outfits = JSON.parse(fs.readFileSync(path.join(dir, 'outfits.json'), 'utf8'));

async function load(client, table, rows, columns) {
  let added = 0;
  for (const row of rows) {
    const cols = columns.filter((c) => row[c] !== undefined);
    const vals = cols.map((c) => (c === 'slots' ? JSON.stringify(row[c]) : row[c]));
    const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT (id) DO NOTHING`;
    added += (await client.query(sql, vals)).rowCount;
  }
  return added;
}

await initSchema();
const client = await pool.connect();
try {
  await client.query('BEGIN');
  const ai = await load(client, 'items', items, ITEM_COLUMNS);
  const ao = await load(client, 'outfits', outfits, OUTFIT_COLUMNS);
  await client.query('COMMIT');
  const { rows: [c] } = await client.query('SELECT (SELECT count(*) FROM items)::int AS items, (SELECT count(*) FROM outfits)::int AS outfits, (SELECT coalesce(sum(estimated_value),0) FROM items) AS value');
  console.log(`inserted items=${ai}/${items.length} outfits=${ao}/${outfits.length}; now in db: items=${c.items} outfits=${c.outfits} total value=$${c.value}`);
} catch (e) {
  await client.query('ROLLBACK');
  throw e;
} finally {
  client.release();
  await pool.end();
}
