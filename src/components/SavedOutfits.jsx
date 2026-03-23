import { useNavigate } from 'react-router-dom';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';

export default function SavedOutfits() {
  const { outfits, items, deleteOutfit } = useWardrobe();
  const navigate = useNavigate();

  const getItemById = (id) => items.find((i) => i.id === id);

  const getPreviews = (outfit) =>
    Object.values(outfit.slots || {}).filter(Boolean).map(getItemById).filter(Boolean).slice(0, 4);

  const handleOpen = (outfit) => {
    navigate('/builder', { state: { loadOutfit: outfit } });
  };

  return (
    <div>
      <div className="page-header">
        <h1>Saved Outfits</h1>
        <p className="text-muted">{outfits.length} saved looks</p>
      </div>

      {outfits.length > 0 ? (
        <div className="item-grid">
          {outfits.map((outfit) => {
            const previews = getPreviews(outfit);
            return (
              <div key={outfit.id} className="card" style={{ cursor: 'pointer' }}
                onClick={() => handleOpen(outfit)}>
                <div style={{
                  display: 'grid', gridTemplateColumns: '1fr 1fr',
                  aspectRatio: '1', background: 'var(--bg-secondary)', gap: 1,
                }}>
                  {[0, 1, 2, 3].map((idx) => {
                    const item = previews[idx];
                    return (
                      <div key={idx} style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        padding: '0.5rem', background: 'var(--bg-secondary)',
                      }}>
                        {item ? (
                          <img src={photoUrl(item.photo?.processed || item.photo?.original)} alt={item.name}
                            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                            onError={(e) => { e.target.style.display = 'none'; }} />
                        ) : (
                          <span style={{ opacity: 0.15, fontSize: '1.5rem' }}>+</span>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div style={{ padding: '0.75rem' }}>
                  <div style={{
                    fontFamily: 'var(--font-mono)', fontWeight: 700,
                    fontSize: '0.625rem', letterSpacing: '0.1em', textTransform: 'uppercase',
                  }}>{outfit.name}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.375rem' }}>
                    <span className="text-muted" style={{
                      fontSize: '0.5625rem', fontFamily: 'var(--font-mono)', letterSpacing: '0.08em',
                    }}>
                      {previews.length} PIECES
                    </span>
                    <button onClick={(e) => { e.stopPropagation(); deleteOutfit(outfit.id); }}
                      style={{
                        fontSize: '0.5625rem', color: 'var(--danger)', padding: '0.25rem',
                        fontFamily: 'var(--font-mono)', letterSpacing: '0.08em',
                      }}>DELETE</button>
                  </div>
                </div>
              </div>
            );
          })}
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
