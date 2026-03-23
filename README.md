# 💧 DRIP — Digital Registry of Items & Pairings

Local wardrobe manager built with Claude Code. No API keys needed — Claude Code handles all AI tasks (photo analysis, outfit suggestions) directly.

## Quick Start

```bash
cd drip
npm install
npm run dev:all
# Open http://localhost:5173
```

## How It Works

1. **Upload photos** through the app UI (or copy them into `photos/originals/`)
2. **Ask Claude Code** to analyze them: *"Look at my wardrobe photos and fill in the metadata in wardrobe.json"*
3. **Browse, build outfits, randomize** in the app
4. **Ask Claude Code** for outfit advice: *"Suggest a casual date night outfit from my wardrobe"*

The app is a pure viewer/organizer. Claude Code is the AI brain.

## Project Spec

See `CLAUDE.md` for the full spec — data schema, endpoints, build order, and rules.

Built with Claude Code.
