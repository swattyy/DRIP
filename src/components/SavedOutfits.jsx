import { useNavigate } from 'react-router-dom';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';

const SLOT_ORDER = ['accessory', 'top', 'outerwear', 'bottom', 'shoes', 'other'];
const SLOT_LABELS = { accessory: 'HAT', top: 'TOP', outerwear: 'OUTER', bottom: 'BOTTOM', shoes: 'SHOES', other: 'WATCH' };

function MiniFlat({ slots, getItemById }) {
  const hat = getItemById(slots?.accessory);
  const top = getItemById(slots?.top);
  const outer = getItemById(slots?.outerwear);
  const bottom = getItemById(slots?.bottom);
  const shoes = getItemById(slots?.shoes);
  const watch = getItemById(slots?.other);

  const img = (item, h, w, style = {}) => {
    if (!item) return null;
    const src = item.photo?.thumb || item.photo?.processed || item.photo?.original;
    if (!src) return null;
    return (
      <img src={photoUrl(src)} alt={item.name}
        style={{ height: h, width: w, objectFit: 'contain',
          filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.06))', ...style }}
        onError={(e) => { e.target.style.display = 'none'; }} />
    );
  };

  return (
    <div style={{ position: 'relative', width: 160, height: 240, flexShrink: 0 }}>
      {/* Hat */}
      <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)' }}>
        {img(hat, 40, 36)}
      </div>
      {/* Top */}
      <div style={{ position: 'absolute', top: 22, left: '50%', transform: 'translateX(-50%)', zIndex: 1 }}>
        {img(top, 72, 62)}
      </div>
      {/* Outerwear */}
      {outer && (
        <div style={{ position: 'absolute', top: 18, left: '50%', transform: 'translateX(-30%)', zIndex: 2 }}>
          {img(outer, 80, 70)}
        </div>
      )}
      {/* Watch */}
      {watch && (
        <div style={{ position: 'absolute', top: 48, right: 8, zIndex: 3 }}>
          {img(watch, 28, 20)}
        </div>
      )}
      {/* Bottom */}
      <div style={{ position: 'absolute', top: 68, left: '50%', transform: 'translateX(-50%)', zIndex: 0 }}>
        {img(bottom, 110, 76)}
      </div>
      {/* Shoes */}
      <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)' }}>
        {img(shoes, 56, 64)}
      </div>
    </div>
  );
}

function ItemPill({ item }) {
  if (!item) return null;
  const src = item.photo?.thumb || item.photo?.processed || item.photo?.original;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.25rem 0' }}>
      {src && (
        <img src={photoUrl(src)} alt={item.name}
          style={{ width: 28, height: 28, objectFit: 'contain', flexShrink: 0 }}
          onError={(e) => { e.target.style.display = 'none'; }} />
      )}
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5rem', fontWeight: 600,
        letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--text-secondary)',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 140 }}>
        {item.name}
      </span>
    </div>
  );
}

export default function SavedOutfits() {
  const { outfits, items, deleteOutfit } = useWardrobe();
  const navigate = useNavigate();

  const getItemById = (id) => items.find((i) => i.id === id);

  const handleOpen = (outfit) => {
    navigate('/builder', { state: { loadOutfit: outfit } });
  };

  const filledCount = (outfit) =>
    Object.values(outfit.slots || {}).filter(Boolean).length;

  return (
    <div>
      <div className="page-header">
        <h1>Saved Outfits</h1>
        <p className="text-muted">{outfits.length} saved looks</p>
      </div>

      {outfits.length > 0 ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(420px, 1fr))', gap: '1.25rem' }}>
          {outfits.map((outfit) => (
            <div key={outfit.id} style={{
              display: 'flex', border: '1px solid var(--border)', cursor: 'pointer',
              transition: 'border-color 0.15s ease', background: 'var(--bg-primary)',
            }}
            onClick={() => handleOpen(outfit)}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--text-primary)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; }}>
              {/* Mini flat-lay */}
              <div style={{ background: 'var(--bg-secondary)', padding: '1rem 0.75rem',
                display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <MiniFlat slots={outfit.slots} getItemById={getItemById} />
              </div>

              {/* Details */}
              <div style={{ flex: 1, padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column',
                justifyContent: 'space-between', minWidth: 0 }}>
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700,
                    fontSize: '0.75rem', letterSpacing: '0.12em', textTransform: 'uppercase',
                    marginBottom: '0.25rem' }}>
                    {outfit.name}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                    letterSpacing: '0.1em', color: 'var(--text-muted)', marginBottom: '1rem' }}>
                    {filledCount(outfit)} PIECES
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
                    {SLOT_ORDER.map((slot) => {
                      const item = getItemById(outfit.slots?.[slot]);
                      if (!item) return null;
                      return <ItemPill key={slot} item={item} />;
                    })}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  marginTop: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border)' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5rem',
                    letterSpacing: '0.12em', color: 'var(--text-muted)' }}>
                    OPEN IN BUILDER
                  </span>
                  <button onClick={(e) => { e.stopPropagation(); deleteOutfit(outfit.id); }}
                    style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                      letterSpacing: '0.08em', color: 'var(--danger)', padding: '0.25rem' }}>
                    DELETE
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h3>No saved outfits</h3>
          <p>Build an outfit and save it to see it here.</p>
        </div>
      )}
    </div>
  );
}
