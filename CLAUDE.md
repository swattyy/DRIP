# DRIP — Digital Registry of Items & Pairings

## Project Overview
A local desktop web app for managing a personal wardrobe. The app is a viewer and organizer — browse clothing items, build outfits, save presets, randomize fits. All AI work (photo analysis, outfit suggestions) is done by YOU, Claude Code, as conversational tasks. The app itself makes zero external API calls.

## How AI Fits In (Important)
This app does NOT call any AI APIs at runtime. There is no Anthropic API key needed.

Instead, the human will ask YOU (Claude Code) to:
1. **Batch-analyze photos** — They'll say something like "analyze all photos in my clothes folder and write the results to wardrobe.json." You look at each image, generate metadata, and write it to the JSON database.
2. **Suggest outfits** — They'll say "suggest a casual outfit from my wardrobe." You read wardrobe.json, consider color harmony and style, and respond with item IDs.
3. **Add new items** — They'll drop a photo and say "add this to my wardrobe." You analyze it and append to the JSON.
4. **Edit metadata** — They'll say "that jacket is actually wool, not cotton" and you update the JSON.

The app is a pure frontend/backend that reads and writes local files. You are the AI layer.

## Tech Stack
- **Frontend**: React 18 + Vite
- **Backend**: Express.js (local file I/O, serves photos, REST API)
- **Database**: Local JSON file (`data/wardrobe.json`)
- **Styling**: Vanilla CSS with CSS variables — light brutalist theme (Yeezy-inspired)
- **AI**: You, Claude Code. No API keys, no runtime AI calls.

## Directory Structure
```
drip/
├── CLAUDE.md              ← you are here
├── package.json
├── vite.config.js
├── .gitignore
├── server/
│   └── index.js           ← Express server (REST API, file I/O, serves photos)
├── src/
│   ├── main.jsx           ← React entry point
│   ├── App.jsx            ← Root component, router
│   ├── components/
│   │   ├── Wardrobe.jsx       ← Grid view of all items, filters
│   │   ├── ItemCard.jsx       ← Single clothing item card
│   │   ├── ItemDetail.jsx     ← Edit modal for item metadata
│   │   ├── OutfitBuilder.jsx  ← 6-slot outfit assembly view
│   │   ├── OutfitSlot.jsx     ← Single slot in outfit builder
│   │   ├── SavedOutfits.jsx   ← Gallery of saved outfit combos
│   │   ├── Randomizer.jsx     ← Random outfit generator with filters
│   │   ├── PhotoUpload.jsx    ← Drag-and-drop upload zone
│   │   └── Sidebar.jsx        ← Navigation + filters
│   ├── hooks/
│   │   └── useWardrobe.js     ← Data fetching/mutation hook
│   ├── styles/
│   │   └── global.css         ← Global styles, CSS variables, dark theme
│   └── assets/
├── data/
│   └── wardrobe.json          ← The local "database"
└── photos/
    ├── originals/             ← Raw uploaded photos
    └── processed/             ← Background-removed PNGs (optional)
```

## Data Schema

### Clothing Item
```json
{
  "id": "uuid-v4",
  "name": "White Linen Button-Down",
  "category": "top",
  "subcategory": "button-down",
  "colors": {
    "primary": "#FFFFFF",
    "secondary": null,
    "name": "white"
  },
  "brand": "Uniqlo",
  "season": ["spring", "summer", "fall"],
  "style": ["casual", "smart-casual"],
  "material": "linen",
  "location": "Closet A, Shelf 2",
  "notes": "",
  "photo": {
    "original": "photos/originals/img_001.jpg",
    "processed": "photos/processed/img_001.png"
  },
  "nfcTagId": null,
  "tags": [],
  "dateAdded": "2026-03-22T00:00:00Z",
  "wearCount": 0,
  "lastWorn": null
}
```

### Outfit
```json
{
  "id": "uuid-v4",
  "name": "Sunday Brunch",
  "preset": "casual",
  "slots": {
    "top": "item-uuid",
    "bottom": "item-uuid",
    "shoes": "item-uuid",
    "outerwear": null,
    "accessory": null,
    "other": null
  },
  "dateCreated": "2026-03-22T00:00:00Z",
  "favorite": false
}
```

### Wardrobe DB Structure (`data/wardrobe.json`)
```json
{
  "items": [],
  "outfits": [],
  "presets": ["casual", "work", "going-out", "athletic", "formal", "date-night", "travel"],
  "meta": {
    "lastUpdated": null,
    "totalItems": 0
  }
}
```

## Valid Categories
`top`, `bottom`, `dress`, `outerwear`, `shoes`, `accessory`, `underwear`, `swimwear`, `activewear`, `other`

## Valid Presets
`casual`, `work`, `going-out`, `athletic`, `formal`, `date-night`, `travel`

## Server API Endpoints
```
GET    /api/wardrobe              → full wardrobe data
GET    /api/items                 → all items (supports ?category=&color=&season=&style= filters)
GET    /api/items/:id             → single item
POST   /api/items                 → add item (multipart form with photo file)
PUT    /api/items/:id             → update item metadata
DELETE /api/items/:id             → remove item + delete photo files
GET    /api/outfits               → all outfits
POST   /api/outfits               → save outfit
PUT    /api/outfits/:id           → update outfit
DELETE /api/outfits/:id           → remove outfit
POST   /api/randomize             → random outfit (body: { season, preset, categories })
GET    /photos/originals/:file    → serve original photo
GET    /photos/processed/:file    → serve processed photo
```

## Claude Code Tasks (How You Help the Human)

### Task: Batch Photo Analysis
When the human says "analyze my clothes photos" or similar:
1. Look at the folder they point you to (or `photos/originals/` if already copied)
2. For each image, examine it and determine: name, category, subcategory, colors (primary hex, secondary hex, color name), brand (if visible), season, style tags, material
3. Generate a valid item object per the schema above
4. Write all items to `data/wardrobe.json`
5. Report what you added

### Task: Add Single Item
When they drop a photo and say "add this":
1. Analyze the image
2. Copy/move the photo to `photos/originals/` if not already there
3. Append the new item to `data/wardrobe.json`
4. Confirm with the item details

### Task: Outfit Suggestions
When they ask for outfit help:
1. Read `data/wardrobe.json`
2. Consider their request (occasion, season, vibe)
3. Pick items that work together by color harmony, style consistency, season
4. Respond with the item names and IDs so they can load them in the builder

### Task: Edit Metadata
When they want to correct something:
1. Read the current item from `data/wardrobe.json`
2. Update the specified fields
3. Write back to the file

## Build Order
1. **Phase 1 — Foundation**: Express server with all REST endpoints, JSON read/write, photo serving. Verify with curl or browser.
2. **Phase 2 — Wardrobe UI**: React grid view with ItemCard, category/color filters. Upload page that POSTs photos to the server.
3. **Phase 3 — Outfit Builder**: 6-slot builder, pick from wardrobe, save/load outfits.
4. **Phase 4 — Randomizer**: Filter by season/preset, generate random outfit combos.
5. **Phase 5 — Polish**: Dark theme refinement, animations, hover states, responsive layout, item edit modal.
6. **Phase 6 — Background Removal** (optional): Integrate `rembg` Python CLI for transparent PNGs.
7. **Phase 7 — NFC** (optional future): Tag registration, scan-to-lookup.
8. **Phase 8 — AI Try-On** (future): IDM-VTON or CatVTON via HuggingFace.

## Commands
```bash
npm install            # install all deps
npm run dev            # start Vite dev server (frontend)
npm run server         # start Express server (backend)
npm run dev:all        # start both concurrently
```

## Style Guide
- Light brutalist theme — Yeezy.com-inspired utilitarian aesthetic
- Minimal chrome — let the clothing photos be the star
- Grid layout, items floating on clean backgrounds with no card borders
- No emojis anywhere in the UI
- Brand displays as "D.R.I.P." with periods, subtitle "Digital Registry of Items & Pairings"
- Font: Outfit (body), JetBrains Mono (labels/mono — bold, uppercase, spaced)
- All labels uppercase with wide letter-spacing
- Zero border-radius, no shadows, no glows
- Background: #f2f1ec (warm off-white)
- No generic AI aesthetics — this should feel like a premium closet app

## Additional Features (beyond original spec)
- **HEIC conversion**: Uploads auto-convert HEIC/HEIF to JPEG via `heic-convert`
- **Background removal**: Auto bg removal on upload via Python `rembg` (async). Also: `POST /api/remove-bg/:id` and `POST /api/remove-bg-all`
- **Mannequin outfit builder**: Body silhouette with layered clothing render + separate non-overlapping click zones
- **Frontend design skill**: Installed at `.claude/commands/frontend-design.md`

## Rules for Claude Code
- Always read this file before starting work
- Work feature by feature following the build order
- Test each endpoint before building UI that depends on it
- Keep the JSON schema consistent — never add fields without updating this doc
- All data stays local — no cloud sync, no telemetry, no external API calls
- The app itself never calls any AI API — you (Claude Code) are the AI layer
- Error handling: always graceful — never crash the server on bad input
- When the human asks you to analyze photos, write directly to wardrobe.json
