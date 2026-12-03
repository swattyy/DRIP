import { useWardrobe } from '../hooks/useWardrobe';

function Node({ title, sub, tone = '' }) {
  return (
    <div className={`dg-node ${tone}`}>
      <div className="dg-node-title">{title}</div>
      {sub && <div className="dg-node-sub">{sub}</div>}
    </div>
  );
}

function Arrow({ label }) {
  return (
    <div className="dg-arrow" aria-hidden="true">
      {label && <span>{label}</span>}
    </div>
  );
}

const STACK = [
  ['Frontend', 'React 18, Vite 6, react-router 7, installable web app (manifest and service worker)'],
  ['Backend', 'Node 20, Express 4, multer for uploads, sharp for image work'],
  ['Database', 'Postgres 16'],
  ['Photo storage', 'NAS share mounted over SMB 3.1.1 with encryption, daily snapshots'],
  ['Background removal', 'rembg with the IS-Net model, running on CPU in its own container'],
  ['Identification', 'Gemini 3.6 Flash, with Gemini 3.5 Flash-Lite as a fallback'],
  ['Pricing', 'Gemini with Google Search grounding'],
  ['Auth', 'One owner password stored as a scrypt hash, signed HttpOnly session cookie'],
  ['Hosting', 'Docker Compose on a home server, published through a Cloudflare Tunnel'],
];

const API = [
  ['GET', '/api/wardrobe', 'Everyone', 'All items, outfits and presets'],
  ['GET', '/api/items/:id', 'Everyone', 'One item'],
  ['POST', '/api/items', 'Owner', 'Upload a photo, optional tag photo and type'],
  ['PUT', '/api/items/:id', 'Owner', 'Edit an item'],
  ['DELETE', '/api/items/:id', 'Owner', 'Delete an item and its photos'],
  ['GET', '/api/outfits', 'Everyone', 'Saved outfits'],
  ['POST, PUT, DELETE', '/api/outfits', 'Owner', 'Save, edit and delete outfits'],
  ['POST', '/api/randomize', 'Everyone', 'Random outfit from what you own'],
  ['POST', '/api/analyze/:id', 'Owner', 'Run identification again'],
  ['POST', '/api/estimate-value/:id', 'Owner', 'Run pricing again'],
  ['POST', '/api/login', 'Everyone', 'Start an owner session'],
  ['GET', '/api/health', 'Everyone', 'Database and storage check'],
];

const CONFIG = [
  ['DATABASE_URL', 'Postgres connection'],
  ['SESSION_SECRET', 'Signs the session cookie'],
  ['ADMIN_PASSWORD_HASH', 'scrypt hash of the owner password'],
  ['GEMINI_API_KEY', 'Identification and pricing'],
  ['GEMINI_MODEL', 'Main model, for example gemini-3.6-flash'],
  ['GEMINI_FALLBACK_MODEL', 'Used when the main model is busy'],
  ['PHOTO_ROOT', 'Where the photo share is mounted'],
  ['BG_URL', 'Address of the cutout service'],
];

export default function Docs() {
  const { items, outfits } = useWardrobe();

  return (
    <div className="docs">
      <div className="page-header">
        <h1>Docs</h1>
        <p className="text-muted">How DRIP works, from the camera to the closet.</p>
      </div>

      <section className="docs-section">
        <h2 className="docs-h">Overview</h2>
        <p>
          DRIP is a self-hosted wardrobe. You photograph a piece of clothing, and the server cuts it out, works out
          what it is, looks up what it's worth and files it. Everything you own then lives in one place you can browse,
          build outfits from and shuffle, on your phone or a computer. It currently holds {items.length} pieces
          and {outfits.length} saved outfits.
        </p>
        <p>
          Anyone can browse the wardrobe. Only the owner can add, edit or delete, and visitors only see the first digit
          of each price.
        </p>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">How the pieces fit together</h2>
        <p>
          Your phone talks to the site over HTTPS through a Cloudflare Tunnel, so the home server never opens a port to
          the internet. The app container serves the website and the API. Behind it are three things it relies on: a
          Postgres database for item details and outfits, a separate container that removes photo backgrounds, and a
          NAS share where every photo is stored. For identification and pricing it calls the Gemini API.
        </p>
        <div className="dg dg-arch">
          <Node title="Phone or browser" sub="Home-screen app or any browser" />
          <Arrow label="HTTPS" />
          <Node title="Cloudflare Tunnel" sub="Public address, no open ports" />
          <Arrow />
          <Node title="App" sub="Website, API and logins" tone="dark" />
          <Arrow />
          <div className="dg-stack">
            <Node title="Postgres" sub="Item details and outfits" />
            <Node title="Cutout service" sub="Background removal, internal only" />
            <Node title="NAS share" sub="Photos and nightly backups" />
            <Node title="Gemini API" sub="Identification and pricing" tone="soft" />
          </div>
        </div>
        <p className="docs-note">
          The database and cutout service sit on an internal network with no internet access. The app is the only
          container that can reach the outside world, and it won't start unless the NAS share is mounted, so photos can
          never end up on the server's own disk by mistake.
        </p>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Adding a piece</h2>
        <p>
          Adding starts in the camera. You pick what kind of piece it is, line it up inside an outline of that shape,
          and can take a second close-up of the tag or label. The phone shrinks the photos and uploads them straight
          away, so you can keep shooting while earlier pieces are processed in the background.
        </p>
        <div className="dg dg-flow">
          <div className="dg-row">
            <Node title="Capture" sub="Type, item photo, optional tag photo" />
            <Arrow />
            <Node title="Upload" sub="Resized on the phone, sent in the background" />
            <Arrow />
            <Node title="Save original" sub="Raw photo stored on the NAS" />
            <Arrow />
            <Node title="Cut out" sub="Background removed by the cutout service" />
          </div>
          <div className="dg-turn" aria-hidden="true" />
          <div className="dg-row reverse">
            <Node title="Tidy" sub="Trimmed to the item, hangers erased, small copy for grids" />
            <Arrow />
            <Node title="Identify" sub="Gemini reads both photos and the type" tone="soft" />
            <Arrow />
            <Node title="Price" sub="Gemini searches current listings" tone="soft" />
            <Arrow />
            <Node title="In the wardrobe" sub="Ready to style" tone="dark" />
          </div>
        </div>
        <p>
          Identification gives the piece a brand-first name and fills in category, colours, material, season and style.
          If a tag photo was taken, the model reads the brand and any style code straight off it. Pricing then searches
          current retail and resale listings for a realistic value. If the main model is overloaded, the app retries
          with the lighter fallback model, and if web search isn't available it estimates from the model's own
          knowledge and says so.
        </p>
        <p>
          While this runs the item shows a progress state in the list, and the phone checks back every few seconds until
          it's done. A typical piece takes 15 to 25 seconds.
        </p>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Who sees what</h2>
        <p>
          Every request is checked for an owner session. The answer decides how much detail the server sends back.
        </p>
        <div className="dg dg-split">
          <Node title="Request" sub="Page load or API call" />
          <Arrow label="Owner session?" />
          <div className="dg-branches">
            <div className="dg-branch">
              <div className="dg-branch-label">Visitor</div>
              <ul>
                <li>Browse the wardrobe, outfits and stats</li>
                <li>Prices show the first digit only, like $6,&bull;&bull;&bull;</li>
                <li>Cutouts only, never the raw camera photos</li>
                <li>Read only</li>
              </ul>
            </div>
            <div className="dg-branch owner">
              <div className="dg-branch-label">Owner</div>
              <ul>
                <li>Real prices and the reasoning behind them</li>
                <li>Original photos</li>
                <li>Add, edit, delete and save outfits</li>
              </ul>
            </div>
          </div>
        </div>
        <p className="docs-note">
          Raw phone photos can contain the GPS location they were taken at, so originals are never sent to visitors or
          stored in Cloudflare's cache. Cutouts and grid copies carry no metadata. The password is stored only as a hash,
          logins are rate limited, and every change has to come from the site itself.
        </p>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Where things are stored</h2>
        <p>
          Item details and outfits live in Postgres. Photos live on the NAS share, which takes a snapshot every day, and
          the database is dumped to the same share every night.
        </p>
        <div className="docs-tree">
          <div><span>originals/</span>Raw uploads and tag photos, owner only</div>
          <div><span>processed/</span>Cutouts with the background removed</div>
          <div><span>web/</span>Small trimmed copies used by grids and outfits</div>
          <div><span>db-backups/</span>Nightly database dumps, the newest 14 kept</div>
          <div><span>archive/</span>Older photo versions</div>
        </div>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Stack</h2>
        <table className="docs-table">
          <tbody>
            {STACK.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
          </tbody>
        </table>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">API</h2>
        <table className="docs-table">
          <thead><tr><th>Method</th><th>Path</th><th>Who</th><th>What it does</th></tr></thead>
          <tbody>
            {API.map((r) => (
              <tr key={r[0] + r[1]}><td>{r[0]}</td><td className="docs-code">{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Data</h2>
        <table className="docs-table">
          <tbody>
            <tr>
              <th>Items</th>
              <td>name, brand, category and type, colours, material, season, style, notes, value with reasoning and year,
                original, cutout and tag photo, date added</td>
            </tr>
            <tr>
              <th>Outfits</th>
              <td>name, favourite flag, and one slot each for hat, top, outerwear, bottom, shoes and watch</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="docs-section">
        <h2 className="docs-h">Configuration</h2>
        <table className="docs-table">
          <tbody>
            {CONFIG.map(([k, v]) => <tr key={k}><th className="docs-code">{k}</th><td>{v}</td></tr>)}
          </tbody>
        </table>
        <p className="docs-note">Secrets live in root-only files on the server and never in the code.</p>
      </section>

      <footer className="docs-footer">Designed and built by Skyler Watson, 2026.</footer>
    </div>
  );
}
