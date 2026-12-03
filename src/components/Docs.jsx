import { useWardrobe } from '../hooks/useWardrobe';

const STACK = [
  ['Frontend', 'React 18 · Vite 6 · react-router 7 · PWA (web manifest + service worker)'],
  ['Backend', 'Node 20 · Express 4 · multer · sharp'],
  ['Database', 'Postgres 16 (node-postgres)'],
  ['Photo storage', 'NAS share over SMB 3.1.1 (encrypted) · daily snapshots'],
  ['Background removal', 'rembg 2.0 · IS-Net (isnet-general-use) · onnxruntime on CPU'],
  ['Identification', 'Gemini 3.6 Flash (vision) · fallback Gemini 3.5 Flash-Lite'],
  ['Pricing', 'Gemini with Google Search grounding'],
  ['Auth', 'scrypt password hash · HMAC-signed HttpOnly session cookie'],
  ['Runtime', 'Docker Compose on a home server · systemd'],
  ['Network', 'Cloudflare Tunnel · HTTPS'],
];

const SERVICES = [
  ['app', 'REST API + built frontend, port 8440 (localhost)', 'internal + internet', '1 GB'],
  ['db', 'Postgres 16, volume drip_dbdata', 'internal only', '—'],
  ['bg', 'Cutout service, POST /remove → PNG', 'internal only', '2.5 GB · 2 CPU'],
];

const PIPELINE = [
  ['Capture', 'Type picked in the camera (sets category) · item photo · optional tag photo'],
  ['Upload', 'Resized to 2400 px on the phone · HEIC converted to JPEG on the server'],
  ['Store', 'originals/<uuid>.jpg on the NAS'],
  ['Cutout', 'bg service → processed/<uuid>.png'],
  ['Grid copy', 'Trimmed 800 px WebP in web/ · hanger removed and ≤10% widen for hung tops'],
  ['Identify', 'Gemini reads item + tag photo + type → name, brand, category, colours, material, season, style, notes'],
  ['Price', 'Gemini + Search → value, reasoning, year (falls back to model knowledge if search is unavailable)'],
  ['Done', 'Item appears in the wardrobe; the client polls until processing clears'],
];

const API = [
  ['GET', '/api/wardrobe', 'public', 'All items, outfits and presets'],
  ['GET', '/api/items?category=&search=', 'public', 'Filtered items'],
  ['GET', '/api/items/:id', 'public', 'One item'],
  ['POST', '/api/items', 'owner', 'Upload photo (+ tag, type) → cutout, AI, pricing'],
  ['PUT', '/api/items/:id', 'owner', 'Edit item'],
  ['DELETE', '/api/items/:id', 'owner', 'Delete item and its photos'],
  ['GET', '/api/outfits', 'public', 'Saved outfits'],
  ['POST · PUT · DELETE', '/api/outfits[/:id]', 'owner', 'Save, edit, delete outfits'],
  ['POST', '/api/randomize', 'public', 'Random outfit from filters'],
  ['POST', '/api/analyze/:id', 'owner', 'Re-run identification'],
  ['POST', '/api/estimate-value/:id', 'owner', 'Re-run pricing'],
  ['POST', '/api/remove-bg/:id', 'owner', 'Re-run cutout'],
  ['POST', '/api/login · /api/logout', 'public', 'Session cookie'],
  ['GET', '/api/session · /api/health', 'public', 'Login state · DB + storage check'],
];

const ITEM_FIELDS = 'id · name · category · subcategory · brand · brand_domain · color_primary · color_secondary · color_name · material · season[] · style[] · notes · estimated_value · value_reason · estimated_year · photo_original · photo_processed · photo_tag · tags[] · wear_count · last_worn · processing_status · date_added';
const OUTFIT_FIELDS = 'id · name · preset · slots (hat, top, outerwear, bottom, shoes, watch) · favorite · date_created';

const STORAGE = [
  ['originals/', 'Raw uploads and tag photos · owner only (may contain GPS)'],
  ['processed/', 'Background-removed PNG cutouts'],
  ['web/', 'Trimmed 800 px WebP grid copies'],
  ['db-backups/', 'Nightly pg_dump · newest 14 kept'],
  ['archive/', 'Older photo versions and exports'],
];

const CONFIG = [
  ['DATABASE_URL', 'Postgres connection string'],
  ['SESSION_SECRET', 'Signs the session cookie (32+ chars)'],
  ['ADMIN_PASSWORD_HASH', 'scrypt hash of the owner password'],
  ['GEMINI_API_KEY', 'Identification and pricing'],
  ['GEMINI_MODEL', 'Main model, e.g. gemini-3.6-flash'],
  ['GEMINI_FALLBACK_MODEL', 'Used when the main model is busy'],
  ['PHOTO_ROOT', 'Photo share mount (must contain .drip-nas-share)'],
  ['BG_URL', 'Cutout service endpoint'],
];

const SECURITY = [
  'Every write requires the owner session; same-origin check on all writes',
  'Login throttled to 10 failed attempts per 15 minutes per IP',
  'Visitors see prices as the first digit only ($6,•••) and no price reasoning',
  'Raw originals are never served or cached publicly (EXIF can include GPS)',
  'Secrets live in root-only env files on the server, never in the repo',
  'db and bg containers have no internet access',
];

const OPS = [
  'Deploy: git archive of the committed tree → server · docker compose build + up',
  'Backups: drip-backup.timer runs pg_dump nightly to the NAS',
  'drip-set-password · drip-set-gemini-key: prompt, test and save secrets',
  'scripts/reanalyze-all.js: re-run AI on every item with a before/after report',
  'scripts/seed-demo.js: load the illustrated demo wardrobe',
];

function H({ children }) {
  return <h2 className="dx-h">&ldquo;{children}&rdquo;</h2>;
}

function Rows({ rows }) {
  return (
    <dl className="dx-rows">
      {rows.map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
      ))}
    </dl>
  );
}

export default function Docs() {
  const { items, outfits, categories } = useWardrobe();

  return (
    <div className="dx">
      <header className="dx-head">
        <h1>&ldquo;D.R.I.P.&rdquo;</h1>
        <p>Digital Registry of Items &amp; Pairings — technical documentation</p>
        <p className="dx-meta">Version 2 · December 2026 · Skyler Watson</p>
        <div className="dx-counts">
          <div><span>{items.length}</span>pieces</div>
          <div><span>{outfits.length}</span>outfits</div>
          <div><span>{categories.length}</span>categories</div>
        </div>
      </header>

      <section>
        <H>Overview</H>
        <ul className="dx-list">
          <li>Self-hosted wardrobe registry: catalogue, outfit builder, randomizer, stats</li>
          <li>Phone-first: installable web app with guided camera capture</li>
          <li>Automated pipeline: background removal → AI identification → web-grounded pricing</li>
          <li>Public browsing with owner-only editing</li>
        </ul>
      </section>

      <section>
        <H>Stack</H>
        <Rows rows={STACK} />
      </section>

      <section>
        <H>Services</H>
        <table className="dx-table">
          <thead><tr><th>Container</th><th>Role</th><th>Network</th><th>Limits</th></tr></thead>
          <tbody>
            {SERVICES.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
          </tbody>
        </table>
      </section>

      <section>
        <H>Pipeline</H>
        <ol className="dx-steps">
          {PIPELINE.map(([k, v]) => <li key={k}><strong>{k}</strong>{v}</li>)}
        </ol>
      </section>

      <section>
        <H>API</H>
        <table className="dx-table">
          <thead><tr><th>Method</th><th>Path</th><th>Access</th><th>Purpose</th></tr></thead>
          <tbody>
            {API.map((r) => (
              <tr key={r[0] + r[1]}>
                <td>{r[0]}</td><td className="dx-code">{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <H>Data model</H>
        <Rows rows={[['items', ITEM_FIELDS], ['outfits', OUTFIT_FIELDS]]} />
      </section>

      <section>
        <H>Storage</H>
        <Rows rows={STORAGE} />
      </section>

      <section>
        <H>Configuration</H>
        <Rows rows={CONFIG} />
      </section>

      <section>
        <H>Security</H>
        <ul className="dx-list">{SECURITY.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <section>
        <H>Operations</H>
        <ul className="dx-list">{OPS.map((s) => <li key={s}>{s}</li>)}</ul>
      </section>

      <footer className="dx-foot">&ldquo;Designed and built by Skyler Watson&rdquo; — 2026</footer>
    </div>
  );
}
