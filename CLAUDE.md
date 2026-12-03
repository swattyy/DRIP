# DRIP — Digital Registry of Items & Pairings

## Project Overview
A self-hosted wardrobe management web app. Users photograph clothing, get automatic AI background removal and metadata analysis, track closet value with real-time web pricing, build outfits visually, and browse their wardrobe with brand logos and pricing.

## Tech Stack
- **Frontend**: React 18 + Vite 6, react-router-dom, vanilla CSS
- **Backend**: Express.js (REST API, photo processing, AI orchestration)
- **Database**: Postgres 16 in its own container (tables: items, outfits). Moved off Supabase in Dec 2026.
- **Photo Storage**: Synology NAS share `DRIP`, mounted on the server at /mnt/nas-drip (originals/, processed/, web/ WebP grid copies)
- **AI Photo Analysis**: Gemini API direct (GEMINI_MODEL, default gemini-2.5-flash) with vision — extracts name, brand, category, colors, material, etc.
- **AI Value Estimation**: Gemini API direct with Google Search grounding — searches the real web for current retail/resale prices
- **Background Removal**: rembg in its own container (`bg`), IS-Net (isnet-general-use) by default. BiRefNet needs 6.5 GB+ RAM per image on CPU.
- **Auth**: single owner password, stored as a scrypt hash (ADMIN_PASSWORD_HASH); signed HttpOnly session cookie; every write needs a session
- **Hosting**: Docker Compose on the home server, reachable on the tailnet only (tailscale serve). See deploy/README.md.
- **Styling**: Yeezy-inspired brutalist — light bg (#f2f1ec), JetBrains Mono, no emojis, no rounded corners

## How AI Fits In
The app uses two AI systems at runtime:

1. **Photo analysis (Gemini vision)** — After photo upload + bg removal, sends image to Gemini Flash for structured metadata: brand-first name, category, brand, colors, material, season, style, initial value estimate, notes (reference/model numbers)
2. **Value estimation (Gemini direct + Search Grounding)** — When user edits and saves an item, calls Gemini 2.5 Flash directly with `google_search` tool enabled. Gemini searches the actual web (brand sites, StockX, Grailed, eBay, GOAT, etc.) for real current prices. Uses retail price if in stock, realistic resale if discontinued.

Pricing logic:
- Items still sold at retail → new retail price
- Discontinued/vintage → realistic resale (average sold, not highest asking)
- Reference numbers (watches, luxury) → used for precise identification
- Falls back to OpenRouter (OPENROUTER_API_KEY, OPENROUTER_MODEL) only if no GEMINI_API_KEY is set

Claude Code is still used for:
- Batch operations (re-analyze all, bulk value updates)
- Manual metadata corrections
- Development and debugging

## Directory Structure
```
drip/
├── CLAUDE.md
├── compose.yaml           ← db (Postgres 16), bg (rembg), app (Express + built frontend)
├── Dockerfile             ← app image
├── Dockerfile.bg          ← background-removal image (model baked in)
├── deploy/                ← systemd units, backup/password/cutover scripts, deploy README
├── server/
│   ├── index.js           ← Express routes (items, outfits, uploads, AI, bg removal)
│   ├── db.js              ← pg pool + schema (CREATE TABLE IF NOT EXISTS)
│   ├── storage.js         ← photo files on the NAS mount, WebP grid copies, mount marker check
│   ├── auth.js            ← scrypt password check, signed session cookie, write lock
│   ├── ai.js              ← Gemini vision analysis + value estimates
│   ├── bg-service.py      ← HTTP rembg service used by the bg container
│   └── bg-worker.py       ← old stdin/stdout worker (local dev only)
├── scripts/
│   ├── hash-password.js   ← make an ADMIN_PASSWORD_HASH
│   ├── seed-from-export.js← load items/outfits JSON (Supabase export format) into Postgres
│   └── migrate-to-supabase.js ← legacy, from the Supabase era
├── src/                   ← React frontend (useWardrobe.js holds all API calls)
├── data/wardrobe.json     ← legacy local snapshot from 2026-03-23
└── recovery/              ← local-only Supabase export (excluded via .git/info/exclude)
```

## Self-hosted setup
- **Server**: home server, checkout at /opt/drip, started by `drip.service` (needs /mnt/nas-drip mounted)
- **URL**: https://drip.example.ts.net:8440 (tailnet only)
- **Secrets**: /etc/drip/drip.env and /etc/drip/db.env on the server (root, 0600). Never commit them.
- **Backups**: `drip-backup.timer` dumps Postgres nightly to the NAS (DRIP/db-backups, newest 14 kept); the share has daily snapshots.
- **Supabase**: the old project (org (org)) was exported on 2026-12-01 and kept as a fallback. The app no longer uses it.

## Database Schema (Postgres, created by server/db.js)

### Items Table
Key columns: id (UUID), name, category, subcategory, color_primary, color_secondary, color_name, brand, brand_domain, season (TEXT[]), style (TEXT[]), material, photo_original, photo_processed, estimated_value (NUMERIC), value_reason, estimated_year, notes, processing_status, date_added

### Outfits Table
id (UUID), name, preset, slots (JSONB), favorite, date_created

## Server API Endpoints
```
GET    /api/wardrobe              → full wardrobe
GET    /api/items                 → items (supports ?category=&search=)
GET    /api/items/:id             → single item
POST   /api/items                 → upload photo (auto bg-removal + AI analysis)
PUT    /api/items/:id             → update metadata
DELETE /api/items/:id             → delete item + photo files (clears it from outfit slots)
GET    /api/outfits               → all outfits
POST   /api/outfits               → save outfit
PUT    /api/outfits/:id           → update outfit
DELETE /api/outfits/:id           → delete outfit
POST   /api/analyze/:id           → AI photo analysis (Gemini vision)
POST   /api/analyze-all           → batch analyze unanalyzed items
POST   /api/estimate-value/:id    → value re-estimation via Gemini Search Grounding
POST   /api/remove-bg/:id         → background removal
POST   /api/randomize             → random outfit (no login needed)
POST   /api/login | /api/logout   → session cookie
GET    /api/session               → { loggedIn }
GET    /api/health                → db + NAS marker check
```
Reads are open; every other POST/PUT/DELETE needs a session.

## Valid Categories
`top`, `bottom`, `dress`, `outerwear`, `shoes`, `accessory`, `underwear`, `swimwear`, `activewear`, `other`

## Valid Presets
`casual`, `work`, `going-out`, `athletic`, `formal`, `date-night`, `travel`

## Environment Variables
```
DATABASE_URL=postgres://drip:...@db:5432/drip
SESSION_SECRET=...             # 32+ random chars
ADMIN_PASSWORD_HASH=scrypt:... # printf '%s' 'password' | node scripts/hash-password.js
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash  # optional; GEMINI_VALUE_MODEL for value estimates
PHOTO_ROOT=/photos             # set by compose; must contain .drip-nas-share
BG_URL=http://bg:8000/remove   # set by compose
PORT=8440
```
Real values live only in /etc/drip on the server.

## Commands
```bash
npm install            # install all deps
npm run dev            # Vite dev server (frontend)
npm run server         # Express server (needs DATABASE_URL, SESSION_SECRET, ADMIN_PASSWORD_HASH, and PHOTO_ROOT with a .drip-nas-share file)
npm run dev:all        # both concurrently
```

## Style Guide
- Light brutalist theme — Yeezy.com-inspired
- Background: #f2f1ec, zero border-radius, no shadows, no emojis
- JetBrains Mono for labels (bold, uppercase, spaced), Outfit for body
- Brand displays as "D.R.I.P." with periods
- Processing items show spinner overlay with status text
- SHOW LOGOS / SHOW PRICES / PRICE HIGH-LOW / PRICE LOW-HIGH toggle buttons
- Default wardrobe sort: accessories > tops > bottoms > outerwear > shoes

## Key Architecture Notes
- Photos go through: upload -> HEIC conversion -> originals/ on the NAS -> bg container cutout -> processed/ -> WebP grid copy in web/ -> Gemini analysis -> DB update
- Upload triggers ONE analysis on the server side. Frontend polls via getItem() until processingStatus clears. No double analysis.
- AI analysis prompt uses brand-first naming (e.g. "Nike Air Force 1" not "White Sneakers"), tries to find actual product names, saves reference/model numbers to notes field
- Value estimation uses Gemini direct with `tools: [{ google_search: {} }]` for real web pricing. Thinking disabled via `thinkingConfig: { thinkingBudget: 0 }`.
- Server transforms between snake_case (Postgres) and camelCase (frontend) via toClientFormat/toDbFormat helpers
- Photo keys are the same as in Supabase (`originals/<uuid>.jpg`, `processed/<uuid>.png`); the API returns them as `photos/<key>` and photoUrl() prepends "/"
- The app refuses to start if PHOTO_ROOT/.drip-nas-share is missing, so it never writes to an empty mountpoint
- Grid copies (web/) are trimmed to the item. Tops and outerwear shot on a hanger get the hook and hanger arms erased and are widened by at most 10% (server/storage.js fixHungGarment); originals are never changed. Thick plastic hangers fused with the collar can stay partly visible.
