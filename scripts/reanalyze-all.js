// Re-run AI on every item: photo analysis (current GEMINI_MODEL), then a fresh value estimate with web search.
// Writes a report with each item's full row before and after to PHOTO_ROOT/db-backups, so any item can be restored.
// Usage (in the app container): node scripts/reanalyze-all.js [--only <item id>] [--concurrency 3]
import fs from 'fs/promises';
import path from 'path';
import { pool, query, update, ITEM_COLUMNS } from '../server/db.js';
import { analyzeItemPhoto, estimateValue } from '../server/ai.js';
import { PHOTO_ROOT, keyPath } from '../server/storage.js';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
const concurrency = args.includes('--concurrency') ? Number(args[args.indexOf('--concurrency') + 1]) : 3;

const KNOWN = ['name', 'category', 'subcategory', 'brand', 'material', 'estimated_value', 'estimated_year'];

// Same field mapping the app uses when it analyses an upload (analysisToDb in server/index.js).
function analysisToDb(a) {
  const row = {};
  const map = {
    name: 'name', category: 'category', subcategory: 'subcategory', brand: 'brand', brandDomain: 'brand_domain',
    season: 'season', style: 'style', material: 'material', notes: 'notes',
    estimatedValue: 'estimated_value', valueReason: 'value_reason', estimatedYear: 'estimated_year',
  };
  for (const [k, col] of Object.entries(map)) if (a[k] !== undefined && a[k] !== null && a[k] !== '') row[col] = a[k];
  if (a.colors) {
    if (a.colors.primary) row.color_primary = a.colors.primary;
    if (a.colors.secondary !== undefined) row.color_secondary = a.colors.secondary;
    if (a.colors.name) row.color_name = a.colors.name;
  }
  for (const col of ['season', 'style']) if (row[col] !== undefined && !Array.isArray(row[col])) delete row[col];
  if (row.estimated_value !== undefined) {
    const n = Number(row.estimated_value);
    if (Number.isFinite(n)) row.estimated_value = n; else delete row.estimated_value;
  }
  if (row.estimated_year != null) row.estimated_year = String(row.estimated_year);
  return row;
}

const items = await query(`SELECT * FROM items ${only ? 'WHERE id = $1' : ''} ORDER BY date_added`, only ? [only] : []);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportPath = path.join(PHOTO_ROOT, 'db-backups', `reanalyze-${stamp}.json`);
const report = { started: new Date().toISOString(), model: process.env.GEMINI_MODEL, items: [] };
const save = () => fs.writeFile(reportPath, JSON.stringify(report, null, 2));

let done = 0;
async function work(item) {
  const entry = { id: item.id, before: item };
  try {
    const key = item.photo_processed || item.photo_original;
    const analysis = await analyzeItemPhoto(keyPath(key), { tagPath: item.photo_tag ? keyPath(item.photo_tag) : null });
    let row = await update('items', item.id, analysisToDb(analysis), ITEM_COLUMNS);
    try {
      const v = await estimateValue(row);
      const changes = {};
      const n = Number(v.estimatedValue);
      if (Number.isFinite(n)) changes.estimated_value = n;
      if (v.valueReason) changes.value_reason = v.valueReason;
      if (v.estimatedYear) changes.estimated_year = String(v.estimatedYear);
      row = await update('items', item.id, changes, ITEM_COLUMNS);
    } catch (e) {
      entry.valueError = e.message.slice(0, 200);
    }
    entry.after = row;
  } catch (e) {
    entry.error = e.message.slice(0, 300);
  }
  report.items.push(entry);
  done++;
  const b = entry.before, a = entry.after;
  const diff = a ? KNOWN.filter((k) => String(b[k] ?? '') !== String(a[k] ?? '')).map((k) => `${k}: ${b[k] ?? '-'} -> ${a[k] ?? '-'}`) : [];
  console.log(`[${done}/${items.length}] ${b.name}${entry.error ? `  ERROR ${entry.error}` : diff.length ? `\n    ${diff.join('\n    ')}` : '  (no change)'}${entry.valueError ? `\n    value: ${entry.valueError}` : ''}`);
  await save();
}

console.log(`Re-analysing ${items.length} item(s) with ${process.env.GEMINI_MODEL}; report: ${reportPath}`);
const queue = [...items];
await Promise.all(Array.from({ length: Math.max(1, concurrency) }, async () => {
  while (queue.length) await work(queue.shift());
}));
report.finished = new Date().toISOString();
await save();
const errors = report.items.filter((e) => e.error).length;
console.log(`Done: ${report.items.length - errors} updated, ${errors} failed. Report: ${reportPath}`);
await pool.end();
