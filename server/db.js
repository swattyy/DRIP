// Postgres access (replaces Supabase). Schema matches the old Supabase tables.
import pg from 'pg';

pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v))); // NUMERIC -> number

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });

export const ITEM_COLUMNS = [
  'id', 'user_id', 'name', 'category', 'subcategory', 'color_primary', 'color_secondary', 'color_name',
  'brand', 'brand_domain', 'season', 'style', 'material', 'location', 'notes', 'photo_original',
  'photo_processed', 'photo_tag', 'nfc_tag_id', 'tags', 'estimated_value', 'value_reason', 'estimated_year',
  'wear_count', 'last_worn', 'processing_status', 'date_added', 'created_at',
];
export const OUTFIT_COLUMNS = ['id', 'user_id', 'name', 'preset', 'slots', 'favorite', 'date_created'];

const SCHEMA = `
CREATE TABLE IF NOT EXISTS items (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid,
  name              text NOT NULL DEFAULT 'Unanalyzed Item',
  category          text NOT NULL DEFAULT 'other',
  subcategory       text,
  color_primary     text,
  color_secondary   text,
  color_name        text,
  brand             text,
  brand_domain      text,
  season            text[] NOT NULL DEFAULT '{}',
  style             text[] NOT NULL DEFAULT '{}',
  material          text,
  location          text,
  notes             text,
  photo_original    text,
  photo_processed   text,
  nfc_tag_id        text,
  tags              text[] NOT NULL DEFAULT '{}',
  estimated_value   numeric,
  value_reason      text,
  estimated_year    text,
  wear_count        integer NOT NULL DEFAULT 0,
  last_worn         timestamptz,
  processing_status text,
  date_added        timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS items_category_idx ON items (category);
CREATE INDEX IF NOT EXISTS items_date_added_idx ON items (date_added DESC);
-- Close-up of the tag/label taken during guided capture; only used to help the AI identify the item.
ALTER TABLE items ADD COLUMN IF NOT EXISTS photo_tag text;
CREATE TABLE IF NOT EXISTS outfits (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid,
  name         text NOT NULL DEFAULT 'Untitled Outfit',
  preset       text,
  slots        jsonb NOT NULL DEFAULT '{}'::jsonb,
  favorite     boolean NOT NULL DEFAULT false,
  date_created timestamptz NOT NULL DEFAULT now()
);
`;

export async function initSchema() {
  await pool.query(SCHEMA);
}

export async function query(text, params) {
  const { rows } = await pool.query(text, params);
  return rows;
}

export async function one(text, params) {
  const rows = await query(text, params);
  return rows[0] || null;
}

// INSERT ... RETURNING * from a plain object of column -> value.
export async function insert(table, row, allowed) {
  const cols = Object.keys(row).filter((c) => allowed.includes(c));
  const vals = cols.map((c) => (table === 'outfits' && c === 'slots' ? JSON.stringify(row[c]) : row[c]));
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING *`;
  return one(sql, vals);
}

// UPDATE ... WHERE id = $n RETURNING *. Returns the current row unchanged if there is nothing to set.
export async function update(table, id, changes, allowed) {
  const cols = Object.keys(changes).filter((c) => allowed.includes(c) && c !== 'id');
  if (!cols.length) return one(`SELECT * FROM ${table} WHERE id = $1`, [id]);
  const vals = cols.map((c) => (table === 'outfits' && c === 'slots' ? JSON.stringify(changes[c]) : changes[c]));
  const sql = `UPDATE ${table} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(', ')} WHERE id = $${cols.length + 1} RETURNING *`;
  return one(sql, [...vals, id]);
}
