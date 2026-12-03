# D.R.I.P. (Digital Registry of Items & Pairings)

A self-hosted wardrobe app. Photograph a piece of clothing and DRIP cuts it out, identifies it, prices it and
files it, so the whole closet lives in one place you can browse, style and shuffle from your phone.

**Live:** [digitalregistryofitempairings.com](https://digitalregistryofitempairings.com) (public browsing; prices
are masked for visitors)

![Wardrobe](docs/screenshots/wardrobe.jpg)

| Outfits | Randomize | Add (phone) |
|---|---|---|
| ![Saved outfits](docs/screenshots/outfits.jpg) | ![Randomizer](docs/screenshots/randomize.jpg) | ![Guided capture](docs/screenshots/add-phone.jpg) |

*Screenshots use the illustrated demo wardrobe in [`demo/`](demo/).*

## What it does

- **Guided capture**: pick what you're adding (shirt, jacket, pants, shoes, hat, watch…), line it up inside an
  outline of that shape, then optionally snap the tag or label.
- **Background removal**: rembg (IS-Net) cuts the piece out; grid copies are trimmed to the item, and shirts shot on
  a hanger get the hanger erased.
- **AI identification**: Gemini reads both photos and names the piece brand-first, with category, colours, material,
  season and style. Style codes on the tag are used directly.
- **Web-grounded pricing**: a value estimate from current retail and resale listings (Google Search grounding).
- **Outfit builder and randomizer**: flat-lays that stack pieces at the right scale (hat over collar, top over the
  waistband, shoes at the hem).
- **Stats**: closet value, value by category, most-styled pieces.
- **Phone app**: installable to the home screen (PWA) with a camera-first add flow and batch uploads.
- **Privacy defaults**: visitors see prices as a first digit only (`$6,•••`) and never get raw camera photos (which
  can carry GPS); every write needs the owner's session.

## Architecture

```
phone / browser ──► Cloudflare Tunnel ──► app (Express + React build)
                                            ├── Postgres 16         items, outfits
                                            ├── bg service          rembg / IS-Net cutouts
                                            ├── NAS share (SMB)     photos + nightly pg_dump
                                            └── Gemini API          vision + web pricing
```

Everything runs with Docker Compose on one home server; photos live on a NAS share with daily snapshots. The app
refuses to start unless the share is mounted, so it never writes to an empty folder.
Self-hosting guide: [`deploy/README.md`](deploy/README.md).

The site has a full write-up with diagrams of the pipeline, access rules, API and configuration:
[digitalregistryofitempairings.com/docs](https://digitalregistryofitempairings.com/docs).

![Docs page](docs/screenshots/docs.jpg)

## Run it locally

Requirements: Docker with Compose, a folder for photos, and (optionally) a Gemini API key.

```bash
git clone https://github.com/swattyy/DRIP.git && cd DRIP
cp .env.example .env            # fill in the values; see comments inside
mkdir -p photos && touch photos/.drip-nas-share
docker compose build && docker compose up -d
docker compose run --rm -v "$PWD/demo:/demo:ro" app node scripts/seed-demo.js /demo   # optional demo data
# open http://localhost:8440
```

`compose.yaml` reads secrets from `/etc/drip/*.env` and mounts photos from `/mnt/nas-drip` (the server layout);
for a laptop, point those at `.env` and `./photos` in a `compose.override.yaml`.

Without a Gemini key everything still works except automatic tagging and pricing.
Without the bg service, uploads keep their original background.

## Tech

React 18, Vite, react-router · Express 4, multer, sharp · Postgres 16 (pg) · rembg / onnxruntime ·
Gemini (`gemini-3.6-flash` with a Flash-Lite fallback) · Docker Compose · Cloudflare Tunnel · PWA (manifest + service worker)

## Project layout

See [`CLAUDE.md`](CLAUDE.md) for the data model, API endpoints and architecture notes.

## License

[MIT](LICENSE) © Skyler Watson
