# DRIP — Digital Registry of Items & Pairings

## Project Overview
A cloud-connected wardrobe management web app. Users photograph clothing, get automatic AI background removal and metadata analysis, track closet value, build outfits visually, and browse their wardrobe with brand logos and pricing.

## Tech Stack
- **Frontend**: React 18 + Vite 6, react-router-dom, vanilla CSS
- **Backend**: Express.js (REST API, photo processing, AI orchestration)
- **Database**: Supabase Postgres (tables: items, outfits)
- **Photo Storage**: Supabase Storage (public bucket: photos/originals/, photos/processed/)
- **AI Analysis**: OpenRouter API (google/gemini-2.0-flash-001) for vision analysis + value estimation
- **Background Removal**: Python rembg with BiRefNet model via persistent worker process
- **Auth**: Simple password auth (ADMIN_PASSWORD env var). Supabase Auth ready but not enabled.
- **Hosting**: Railway (auto-deploy from GitHub)
- **Styling**: Yeezy-inspired brutalist — light bg (#f2f1ec), JetBrains Mono, no emojis, no rounded corners

## How AI Fits In
The app calls OpenRouter API at runtime for two things:
1. **Auto-analysis on upload** — After photo upload + bg removal, sends image to Gemini for structured metadata: name, category, brand, colors, material, season, style, estimated value, value reasoning, estimated year
2. **Value re-estimation on edit** — When user edits an item and saves, sends text metadata to Gemini for updated pricing

Claude Code is still used for:
- Batch operations (re-analyze all, bulk value updates)
- Manual metadata corrections
- Outfit suggestions
- Development and debugging

## Directory Structure
```
drip/
├── CLAUDE.md              ← you are here
├── .env                   ← SUPABASE_URL, SUPABASE_ANON_KEY, OPENROUTER_API_KEY, ADMIN_PASSWORD (gitignored)
├── package.json
├── vite.config.js
├── railway.json           ← Railway deployment config
├── .gitignore
├── server/
│   ├── index.js           ← Express server (Supabase CRUD, photo upload, AI analysis, bg removal)
│   └── bg-worker.py       ← Persistent Python BiRefNet worker (stdin/stdout JSON protocol)
├── scripts/
│   ├── migrate-to-supabase.js  ← Data migration script
│   └── generate-report.py      ← PDF report generator
├── src/
│   ├── main.jsx
│   ├── App.jsx            ← Root component, router, D.R.I.P. branding
│   ├── utils/
│   │   └── photoUrl.js    ← Handles both Supabase URLs and local paths
│   ├── components/
│   │   ├── Wardrobe.jsx       ← Grid view, filters, closet value, SHOW LOGOS/PRICES toggles
│   │   ├── ItemCard.jsx       ← Card with photo, name, brand logo, price tag, processing spinner
│   │   ├── ItemDetail.jsx     ← Edit modal with value display, reasoning, estimated year
│   │   ├── OutfitBuilder.jsx  ← 6-slot flat-lay builder with item picker
│   │   ├── SavedOutfits.jsx   ← Gallery of saved outfits
│   │   ├── Randomizer.jsx     ← Random outfit generator
│   │   ├── PhotoUpload.jsx    ← Upload with AI analysis results + edit button
│   │   └── LoginModal.jsx     ← Password auth modal
│   ├── hooks/
│   │   └── useWardrobe.js     ← All API calls, auth, state management
│   └── styles/
│       └── global.css         ← Full design system
├── data/
│   └── wardrobe.json          ← Legacy local DB (no longer primary, Supabase is source of truth)
└── photos/                    ← Local cache for bg removal processing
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
Key columns: id (UUID), name, category, subcategory, color_primary, color_secondary, color_name, brand, brand_domain, season (TEXT[]), style (TEXT[]), material, photo_original, photo_processed, estimated_value (NUMERIC), value_reason, estimated_year, processing_status, date_added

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
POST   /api/estimate-value/:id    → text-only value re-estimation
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
- SHOW LOGOS / SHOW PRICES toggle buttons on wardrobe

## Key Architecture Notes
- Photos go through: local upload -> HEIC conversion -> Supabase Storage upload -> local bg removal -> processed upload to Storage -> AI analysis -> DB update
- BiRefNet worker loads 1GB model once, processes via stdin/stdout JSON. Falls back to one-shot if unavailable.
- Server transforms between snake_case (Postgres) and camelCase (frontend) via toClientFormat/toDbFormat helpers
- Railway deployment has no Python, so bg removal only works locally
- The photoUrl() utility handles both full Supabase URLs and legacy local paths
