import { useNavigate } from 'react-router-dom';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';
import FlatLayViewer from './FlatLayViewer';

const SLOT_ORDER = ['accessory', 'top', 'outerwear', 'bottom', 'shoes', 'other'];

function ItemPill({ item }) {
  if (!item) return null;
  const src = item.photo?.thumb || item.photo?.processed || item.photo?.original;
  return (
    <div className="outfit-pill">
      <span className="outfit-pill-img">
        {src && (
          <img src={photoUrl(src)} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        )}
      </span>
      <span className="outfit-pill-name">{item.name}</span>
    </div>
  );
}

export default function SavedOutfits() {
  const { outfits, items, deleteOutfit, isLoggedIn } = useWardrobe();
  const navigate = useNavigate();

  const getItemById = (id) => items.find((i) => i.id === id);

  const handleOpen = (outfit) => {
    navigate('/builder', { state: { loadOutfit: outfit } });
  };

  const handleDelete = async (outfit) => {
    if (!window.confirm(`Delete "${outfit.name}"? This can't be undone.`)) return;
    try {
      await deleteOutfit(outfit.id);
    } catch (err) {
      window.alert(err.message === 'AUTH_REQUIRED' ? 'Log in to delete outfits.' : 'Could not delete the outfit.');
    }
  };

  const filledCount = (outfit) => SLOT_ORDER.filter((s) => getItemById(outfit.slots?.[s])).length;

  return (
    <div>
      <div className="page-header">
        <h1>Saved Outfits</h1>
        <p className="text-muted">{outfits.length} saved looks</p>
      </div>

      {outfits.length > 0 ? (
        <div className="outfit-grid">
          {outfits.map((outfit) => (
            <div key={outfit.id} className="outfit-card" onClick={() => handleOpen(outfit)}>
              <div className="outfit-card-flat">
                <FlatLayViewer slots={outfit.slots} getItemById={getItemById} maxScale={0.46} />
              </div>

              <div className="outfit-card-body">
                <div>
                  <div className="outfit-card-name">{outfit.name}</div>
                  <div className="outfit-card-count">{filledCount(outfit)} PIECES</div>
                  <div>
                    {SLOT_ORDER.map((slot) => {
                      const item = getItemById(outfit.slots?.[slot]);
                      return item ? <ItemPill key={slot} item={item} /> : null;
                    })}
                  </div>
                </div>

                <div className="outfit-card-footer">
                  <span>OPEN IN BUILDER →</span>
                  {isLoggedIn && (
                    <button className="outfit-card-delete"
                      onClick={(e) => { e.stopPropagation(); handleDelete(outfit); }}>
                      DELETE
                    </button>
                  )}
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
