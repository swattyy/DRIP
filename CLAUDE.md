# DRIP — Digital Registry of Items & Pairings

## Project Overview
A cloud-connected wardrobe management web app. Users photograph clothing, get automatic AI background removal and metadata analysis, track closet value with real-time web pricing, build outfits visually, and browse their wardrobe with brand logos and pricing.

## Tech Stack
- **Frontend**: React 18 + Vite 6, react-router-dom, vanilla CSS
- **Backend**: Express.js (REST API, photo processing, AI orchestration)
- **Database**: Supabase Postgres (tables: items, outfits)
- **Photo Storage**: Supabase Storage (public bucket: photos/originals/, photos/processed/)
- **AI Photo Analysis**: OpenRouter API (google/gemini-2.0-flash-001) for vision — extracts name, brand, category, colors, material, etc.
- **AI Value Estimation**: Google Gemini API direct (gemini-2.5-flash) with Google Search grounding — searches the real web for current retail/resale prices
- **Background Removal**: Python rembg with BiRefNet model via persistent worker process
- **Auth**: Simple password auth (ADMIN_PASSWORD env var). Supabase Auth ready but not enabled.
- **Hosting**: Railway (auto-deploy from GitHub)
- **Styling**: Yeezy-inspired brutalist — light bg (#f2f1ec), JetBrains Mono, no emojis, no rounded corners

## How AI Fits In
The app uses two AI systems at runtime:

1. **Photo analysis (OpenRouter)** — After photo upload + bg removal, sends image to Gemini Flash via OpenRouter for structured metadata: brand-first name, category, brand, colors, material, season, style, initial value estimate, notes (reference/model numbers)
2. **Value estimation (Gemini direct + Search Grounding)** — When user edits and saves an item, calls Gemini 2.5 Flash directly with `google_search` tool enabled. Gemini searches the actual web (brand sites, StockX, Grailed, eBay, GOAT, etc.) for real current prices. Uses retail price if in stock, realistic resale if discontinued.

Pricing logic:
- Items still sold at retail → new retail price
- Discontinued/vintage → realistic resale (average sold, not highest asking)
- Reference numbers (watches, luxury) → used for precise identification
- Falls back to OpenRouter if no GEMINI_API_KEY

Claude Code is still used for:
- Batch operations (re-analyze all, bulk value updates)
- Manual metadata corrections
- Development and debugging

## Directory Structure
```
drip/
├── CLAUDE.md              ← you are here
├── .env                   ← SUPABASE_URL, SUPABASE_ANON_KEY, OPENROUTER_API_KEY, GEMINI_API_KEY, ADMIN_PASSWORD (gitignored)
├── package.json
├── vite.config.js
├── railway.json           ← Railway deployment config
├── .gitignore
├── server/
│   ├── index.js           ← Express server (Supabase CRUD, photo upload, AI analysis, bg removal, Gemini value estimation)
│   └── bg-worker.py       ← Persistent Python BiRefNet worker (stdin/stdout JSON protocol)
├── scripts/
│   ├── migrate-to-supabase.js  ← Data migration script
│   └── generate-report.py      ← PDF report generator (styled to match site design)
├── src/
│   ├── main.jsx
│   ├── App.jsx            ← Root component, router, D.R.I.P. branding
│   ├── utils/
│   │   └── photoUrl.js    ← Handles both Supabase URLs and local paths
│   ├── components/
│   │   ├── Wardrobe.jsx       ← Grid view, category grouping, price sort, SHOW LOGOS/PRICES toggles
│   │   ├── ItemCard.jsx       ← Card with photo, name, brand logo, price tag, processing spinner
│   │   ├── ItemDetail.jsx     ← Edit modal with value display, reasoning, estimated year, brand select
│   │   ├── BrandSelect.jsx    ← Searchable brand dropdown (40+ brands + free text)
│   │   ├── OutfitBuilder.jsx  ← 6-slot flat-lay builder with item picker
│   │   ├── SavedOutfits.jsx   ← Gallery of saved outfits
│   │   ├── Randomizer.jsx     ← Random outfit generator
│   │   ├── PhotoUpload.jsx    ← Upload with polling for analysis completion + edit cards
│   │   └── LoginModal.jsx     ← Password auth modal
│   ├── hooks/
│   │   └── useWardrobe.js     ← All API calls, auth, state management (includes getItem for polling)
│   └── styles/
│       └── global.css         ← Full design system
├── data/
│   └── wardrobe.json          ← Legacy local DB (no longer primary, Supabase is source of truth)
└── photos/                    ← Local cache for bg removal processing (gitignored)
    ├── originals/
    └── processed/
```

## Supabase Setup
- **Project**: DRIP under (org) org
- **URL**: https://your-project-ref.supabase.co
- **Tables**: items (28 columns), outfits (JSONB slots)
- **Storage**: photos bucket (public read)
- **RLS**: Disabled for now (single user). Tables have user_id column ready for multi-user.

## Database Schema (Supabase)

### Items Table
Key columns: id (UUID), name, category, subcategory, color_primary, color_secondary, color_name, brand, brand_domain, season (TEXT[]), style (TEXT[]), material, photo_original, photo_processed, estimated_value (NUMERIC), value_reason, estimated_year, notes, processing_status, date_added

### Outfits Table
id (UUID), name, preset, slots (JSONB), favorite, date_created

## Server API Endpoints
```
GET    /api/wardrobe              → full wardrobe from Supabase
GET    /api/items                 → items (supports ?category=&search=)
GET    /api/items/:id             → single item
POST   /api/items                 → upload photo (auto bg-removal + AI analysis)
PUT    /api/items/:id             → update metadata
DELETE /api/items/:id             → delete item + storage files
GET    /api/outfits               → all outfits
POST   /api/outfits               → save outfit
PUT    /api/outfits/:id           → update outfit
DELETE /api/outfits/:id           → delete outfit
POST   /api/analyze/:id           → AI photo analysis via OpenRouter
POST   /api/analyze-all           → batch analyze unanalyzed items
POST   /api/estimate-value/:id    → value re-estimation via Gemini Search Grounding (falls back to OpenRouter)
POST   /api/remove-bg/:id         → background removal
POST   /api/randomize             → random outfit
POST   /api/login                 → simple password auth
```

## Valid Categories
`top`, `bottom`, `dress`, `outerwear`, `shoes`, `accessory`, `underwear`, `swimwear`, `activewear`, `other`

## Valid Presets
`casual`, `work`, `going-out`, `athletic`, `formal`, `date-night`, `travel`

## Environment Variables
```
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=eyJhbG...
OPENROUTER_API_KEY=sk-or-v1-...
GEMINI_API_KEY=AIzaSy...
ADMIN_PASSWORD=<retired-password>
PORT=3001
```

## Commands
```bash
npm install            # install all deps
npm run dev            # Vite dev server (frontend)
npm run server         # Express server (backend)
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
- Photos go through: local upload -> HEIC conversion -> Supabase Storage upload -> local bg removal -> processed upload to Storage -> AI analysis -> DB update
- Upload triggers ONE analysis on the server side. Frontend polls via getItem() until processingStatus clears. No double analysis.
- AI analysis prompt uses brand-first naming (e.g. "Nike Air Force 1" not "White Sneakers"), tries to find actual product names, saves reference/model numbers to notes field
- Value estimation uses Gemini 2.5 Flash direct API with `tools: [{ google_search: {} }]` for real web pricing. Thinking disabled via `thinkingConfig: { thinkingBudget: 0 }`.
- BiRefNet worker loads 1GB model once, processes via stdin/stdout JSON. Falls back to one-shot if unavailable.
- Server transforms between snake_case (Postgres) and camelCase (frontend) via toClientFormat/toDbFormat helpers
- Railway deployment has no Python, so bg removal only works locally. GEMINI_API_KEY must be set on Railway for value estimation.
- The photoUrl() utility handles both full Supabase URLs and legacy local paths
- Local photos/ directory is gitignored (photos stored in Supabase Storage)
