import { useWardrobe } from '../hooks/useWardrobe';

const pad = (n) => String(n).padStart(3, '0');

const STEPS = [
  ['PICK THE TYPE', 'Shirt, jacket, pants, shorts, shoes, hat, watch. The camera opens with a dashed outline of that shape so every piece is framed the same way.'],
  ['SNAP THE TAG', 'Optional second shot of the label, tag or logo. The AI reads brand, model and style codes straight off it.'],
  ['CUT IT OUT', 'An IS-Net model removes the background. Hangers get erased, edges get trimmed, everything comes out flat-lay clean.'],
  ['IDENTIFY IT', 'Gemini looks at both photos and names it brand-first, with category, colours, material, season and style.'],
  ['PRICE IT', 'A live web search checks retail, StockX, Grailed and eBay sold listings for a realistic current value.'],
  ['FILE IT', 'Saved to the registry with a grid-sized copy, ready to style in outfits.'],
];

const FEATURES = [
  ['WARDROBE', 'Every piece by category, colour families, price sort, brand logos.'],
  ['BUILDER', 'Tap slots, pick pieces, watch the flat-lay build itself to scale.'],
  ['OUTFITS', 'Saved looks as mini flat-lays you can reopen and remix.'],
  ['RANDOMIZE', 'Let it pull a fit from what you own, with or without a jacket or hat.'],
  ['STATS', 'Pieces, closet value, value by category, most-styled pieces.'],
  ['ADD', 'Phone-first guided capture with batch uploads that process in the background.'],
];

const STACK = ['REACT', 'VITE', 'PWA', 'EXPRESS', 'POSTGRES 16', 'DOCKER COMPOSE', 'REMBG / IS-NET', 'SHARP', 'GEMINI 3.6 FLASH', 'GOOGLE SEARCH GROUNDING', 'CLOUDFLARE TUNNEL', 'NAS STORAGE'];

function Label({ children }) {
  return <span className="docs-label">&ldquo;{children}&rdquo;</span>;
}

function Section({ no, title, children }) {
  return (
    <section className="docs-section">
      <div className="docs-section-head">
        <span className="docs-no">{pad(no)}</span>
        <Label>{title}</Label>
      </div>
      {children}
    </section>
  );
}

export default function Docs() {
  const { items, outfits, categories } = useWardrobe();

  return (
    <div className="docs">
      <div className="docs-side" aria-hidden="true">DIGITAL REGISTRY OF ITEMS &amp; PAIRINGS &nbsp;/&nbsp; DIGITAL REGISTRY OF ITEMS &amp; PAIRINGS</div>

      <header className="docs-cover">
        <div className="docs-tag">c/o SKYLER WATSON</div>
        <Label>DOCUMENTATION</Label>
        <h1 className="docs-title">D.R.I.P.</h1>
        <p className="docs-sub">DIGITAL REGISTRY OF ITEMS &amp; PAIRINGS</p>
        <div className="docs-counters">
          <div><strong>{pad(items.length)}</strong><span>&ldquo;PIECES&rdquo;</span></div>
          <div><strong>{pad(outfits.length)}</strong><span>&ldquo;OUTFITS&rdquo;</span></div>
          <div><strong>{pad(categories.length)}</strong><span>&ldquo;CATEGORIES&rdquo;</span></div>
        </div>
        <div className="docs-stripes" />
      </header>

      <Section no={1} title="WHAT IT IS">
        <p className="docs-lead">
          A self-hosted wardrobe. Photograph a piece and DRIP cuts it out, figures out what it is, prices it,
          and files it, so the whole closet lives in one place you can browse, style and shuffle from your phone.
        </p>
        <p className="docs-caption">FOR WARDROBE USE ONLY &nbsp;&middot;&nbsp; NOT A STORE &nbsp;&middot;&nbsp; EST. 2026</p>
      </Section>

      <Section no={2} title="HOW A PIECE GETS IN">
        <ol className="docs-steps">
          {STEPS.map(([t, d], i) => (
            <li key={t}>
              <span className="docs-step-no">{pad(i + 1)}</span>
              <div>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </Section>

      <Section no={3} title="WHAT YOU CAN DO">
        <div className="docs-features">
          {FEATURES.map(([t, d]) => (
            <div key={t} className="docs-feature">
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section no={4} title="UNDER THE HOOD">
        <div className="docs-arch">
          <div className="docs-node dark">PHONE &middot; HOME-SCREEN APP</div>
          <div className="docs-arrow">&darr;</div>
          <div className="docs-node">CLOUDFLARE TUNNEL</div>
          <div className="docs-arrow">&darr;</div>
          <div className="docs-node accent">APP &middot; EXPRESS + REACT</div>
          <div className="docs-arrow">&darr;</div>
          <div className="docs-row">
            <div className="docs-node">POSTGRES<small>items &amp; outfits</small></div>
            <div className="docs-node">CUTOUT SERVICE<small>rembg / IS-Net</small></div>
            <div className="docs-node">NAS<small>photos &amp; nightly backups</small></div>
            <div className="docs-node">GEMINI<small>vision + web pricing</small></div>
          </div>
        </div>
        <p className="docs-caption">RUNS ON A HOME SERVER &nbsp;&middot;&nbsp; DOCKER COMPOSE &nbsp;&middot;&nbsp; PHOTOS ON A NAS WITH DAILY SNAPSHOTS</p>
      </Section>

      <Section no={5} title="PRIVACY">
        <div className="docs-split">
          <div>
            <h3>&ldquo;VISITORS&rdquo;</h3>
            <ul>
              <li>Browse the wardrobe, outfits and stats</li>
              <li>See prices as a first digit only: $6,&bull;&bull;&bull;</li>
              <li>Get cutouts, never the raw camera photos</li>
            </ul>
          </div>
          <div>
            <h3>&ldquo;OWNER&rdquo;</h3>
            <ul>
              <li>Real values and the reasoning behind them</li>
              <li>Add, edit, delete, save outfits</li>
              <li>One password, signed session, nothing else</li>
            </ul>
          </div>
        </div>
      </Section>

      <Section no={6} title="STACK">
        <div className="docs-stack">
          {STACK.map((s) => <span key={s}>{s}</span>)}
        </div>
      </Section>

      <footer className="docs-footer">
        <div className="docs-stripes thin" />
        <p>&ldquo;D.R.I.P.&rdquo; &nbsp;&mdash;&nbsp; DESIGNED AND BUILT BY SKYLER WATSON &nbsp;&middot;&nbsp; 2026</p>
      </footer>
    </div>
  );
}
