import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';

const SLOT_CONFIG = {
  outerwear:  { label: 'Outerwear',  icon: '', category: 'outerwear' },
  top:        { label: 'Top',        icon: '', category: 'top' },
  bottom:     { label: 'Bottom',     icon: '', category: 'bottom' },
  shoes:      { label: 'Shoes',      icon: '', category: 'shoes' },
  accessory:  { label: 'Accessory',  icon: '', category: 'accessory' },
  other:      { label: 'Other',      icon: '', category: null },
};

// Where each item IMAGE renders on the mannequin (centered on body)
const SLOT_RENDER = {
  outerwear:  { top: '10%', left: '10%', width: '80%', height: '40%', zIndex: 30 },
  top:        { top: '12%', left: '15%', width: '70%', height: '35%', zIndex: 20 },
  bottom:     { top: '45%', left: '20%', width: '60%', height: '38%', zIndex: 15 },
  shoes:      { top: '82%', left: '25%', width: '50%', height: '15%', zIndex: 10 },
  accessory:  { top: '8%',  left: '65%', width: '25%', height: '15%', zIndex: 40 },
  other:      { top: '38%', left: '65%', width: '25%', height: '15%', zIndex: 40 },
};

// Where each CLICK ZONE sits (non-overlapping so they're independently clickable)
const SLOT_CLICKZONE = {
  outerwear:  { top: '10%', left: '2%',  width: '16%', height: '35%' },
  top:        { top: '10%', left: '18%', width: '44%', height: '20%' },
  bottom:     { top: '45%', left: '15%', width: '47%', height: '35%' },
  shoes:      { top: '80%', left: '15%', width: '47%', height: '18%' },
  accessory:  { top: '5%',  left: '62%', width: '36%', height: '18%' },
  other:      { top: '33%', left: '62%', width: '36%', height: '18%' },
};

function MannequinSilhouette() {
  return (
    <svg viewBox="0 0 200 440" fill="none" xmlns="http://www.w3.org/2000/svg"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.12 }}>
      {/* Head */}
      <ellipse cx="100" cy="35" rx="22" ry="28" stroke="currentColor" strokeWidth="1.5" />
      {/* Neck */}
      <line x1="100" y1="63" x2="100" y2="78" stroke="currentColor" strokeWidth="1.5" />
      {/* Shoulders */}
      <path d="M 100 78 Q 100 85 60 92" stroke="currentColor" strokeWidth="1.5" />
      <path d="M 100 78 Q 100 85 140 92" stroke="currentColor" strokeWidth="1.5" />
      {/* Torso */}
      <path d="M 60 92 L 65 200 Q 100 210 135 200 L 140 92" stroke="currentColor" strokeWidth="1.5" />
      {/* Arms */}
      <path d="M 60 92 Q 45 140 50 185" stroke="currentColor" strokeWidth="1.5" />
      <path d="M 140 92 Q 155 140 150 185" stroke="currentColor" strokeWidth="1.5" />
      {/* Legs */}
      <path d="M 75 200 L 70 360" stroke="currentColor" strokeWidth="1.5" />
      <path d="M 125 200 L 130 360" stroke="currentColor" strokeWidth="1.5" />
      {/* Feet */}
      <path d="M 70 360 Q 65 375 55 378" stroke="currentColor" strokeWidth="1.5" />
      <path d="M 130 360 Q 135 375 145 378" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

function MannequinViewer({ slots, getItemById, onSlotClick, activeSlot }) {
  const hasAnyItem = Object.values(slots).some(Boolean);

  return (
    <div className="mannequin-viewer">
      <MannequinSilhouette />

      {/* Render layer — images positioned and layered (not clickable) */}
      {Object.entries(SLOT_RENDER).map(([slotKey, pos]) => {
        const item = getItemById(slots[slotKey]);
        const photoSrc = item?.photo?.processed || item?.photo?.original;
        if (!item || !photoSrc) return null;

        return (
          <div
            key={`render-${slotKey}`}
            style={{
              position: 'absolute', pointerEvents: 'none',
              top: pos.top, left: pos.left,
              width: pos.width, height: pos.height,
              zIndex: pos.zIndex,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <img
              src={`/${photoSrc}`}
              alt={item.name}
              style={{
                width: '100%', height: '100%',
                objectFit: 'contain',
                filter: 'drop-shadow(0 4px 12px rgba(0,0,0,0.5))',
              }}
              onError={(e) => { e.target.style.display = 'none'; }}
            />
          </div>
        );
      })}

      {/* Click zones — non-overlapping, always on top */}
      {Object.entries(SLOT_CLICKZONE).map(([slotKey, zone]) => {
        const item = getItemById(slots[slotKey]);
        const isActive = activeSlot === slotKey;

        return (
          <div
            key={`click-${slotKey}`}
            className={`mannequin-slot ${isActive ? 'active' : ''}`}
            style={{
              position: 'absolute',
              top: zone.top, left: zone.left,
              width: zone.width, height: zone.height,
              zIndex: 50,
            }}
            onClick={() => onSlotClick(slotKey)}
          >
            {!item && (
              <div className="mannequin-slot-empty">
                <span className="mannequin-slot-icon">{SLOT_CONFIG[slotKey].icon}</span>
                <span className="mannequin-slot-label">{SLOT_CONFIG[slotKey].label}</span>
              </div>
            )}
          </div>
        );
      })}

      {!hasAnyItem && (
        <div style={{
          position: 'absolute', bottom: '4%', left: 0, right: 0,
          textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem',
          zIndex: 0,
        }}>
          Click a slot to start building
        </div>
      )}
    </div>
  );
}

export default function OutfitBuilder() {
  const { items, saveOutfit } = useWardrobe();
  const [slots, setSlots] = useState({ top: null, bottom: null, shoes: null, outerwear: null, accessory: null, other: null });
  const [activeSlot, setActiveSlot] = useState(null);
  const [outfitName, setOutfitName] = useState('');

  const filledCount = Object.values(slots).filter(Boolean).length;

  const handlePick = (slotKey, itemId) => {
    setSlots((prev) => ({ ...prev, [slotKey]: itemId }));
    setActiveSlot(null);
  };

  const handleClear = (slotKey) => {
    setSlots((prev) => ({ ...prev, [slotKey]: null }));
  };

  const handleSlotClick = (slotKey) => {
    setActiveSlot(activeSlot === slotKey ? null : slotKey);
  };

  const handleSave = async () => {
    if (filledCount === 0) return;
    await saveOutfit({ name: outfitName || 'Untitled Outfit', slots });
    setSlots({ top: null, bottom: null, shoes: null, outerwear: null, accessory: null, other: null });
    setOutfitName('');
  };

  const getItemById = (id) => items.find((i) => i.id === id);

  const getAvailable = (slotKey) => {
    const usedIds = Object.values(slots).filter(Boolean);
    const cat = SLOT_CONFIG[slotKey].category;
    return items.filter((i) => {
      if (usedIds.includes(i.id)) return false;
      if (cat && i.category !== cat) return false;
      return true;
    });
  };

  return (
    <div>
      <div className="page-header">
        <h1>Outfit Builder</h1>
        <p className="text-muted">Layer pieces on the mannequin to build your fit</p>
      </div>

      <div className="builder-layout">
        {/* Left: Mannequin viewer */}
        <div className="builder-mannequin-col">
          <MannequinViewer
            slots={slots}
            getItemById={getItemById}
            onSlotClick={handleSlotClick}
            activeSlot={activeSlot}
          />

          {/* Slot chips below mannequin */}
          <div className="builder-slot-chips">
            {Object.entries(SLOT_CONFIG).map(([key, cfg]) => {
              const item = getItemById(slots[key]);
              return (
                <button
                  key={key}
                  className={`slot-chip ${activeSlot === key ? 'active' : ''} ${item ? 'filled' : ''}`}
                  onClick={() => handleSlotClick(key)}
                >
                  <span>{cfg.icon}</span>
                  <span>{item ? item.name : cfg.label}</span>
                  {item && (
                    <span
                      className="slot-chip-clear"
                      onClick={(e) => { e.stopPropagation(); handleClear(key); }}
                    >
                      ✕
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Save bar */}
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', alignItems: 'center' }}>
            <input className="input" type="text" placeholder="Name this outfit..."
              value={outfitName} onChange={(e) => setOutfitName(e.target.value)}
              style={{ flex: 1 }} />
            <button className="btn btn-primary" onClick={handleSave} disabled={filledCount === 0}>
              Save Outfit
            </button>
          </div>
        </div>

        {/* Right: Item picker */}
        <div className="builder-picker-col">
          {activeSlot ? (
            <div>
              <div style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                marginBottom: '1rem',
              }}>
                <h3 style={{ fontSize: '0.9375rem' }}>
                  {SLOT_CONFIG[activeSlot].icon} Pick a {SLOT_CONFIG[activeSlot].label}
                </h3>
                <button
                  className="btn btn-secondary"
                  style={{ padding: '0.375rem 0.75rem', fontSize: '0.75rem' }}
                  onClick={() => setActiveSlot(null)}
                >
                  Close
                </button>
              </div>
              <div className="picker-grid">
                {getAvailable(activeSlot).map((item) => (
                  <div key={item.id} onClick={() => handlePick(activeSlot, item.id)}>
                    <ItemCard item={item} compact />
                  </div>
                ))}
                {getAvailable(activeSlot).length === 0 && (
                  <p className="text-muted" style={{ fontSize: '0.875rem', gridColumn: '1/-1', textAlign: 'center', padding: '2rem' }}>
                    No items match this slot.
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div style={{
              padding: '2rem', background: 'var(--bg-card)',
              borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)',
              textAlign: 'center',
            }}>
              <p style={{ fontSize: '0.9375rem', marginBottom: '0.75rem' }}>
                Click a slot on the mannequin or a chip below to pick items.
              </p>
              <p className="text-muted" style={{ fontSize: '0.8125rem' }}>
                Ask Claude Code for outfit suggestions — e.g.
                <em> "suggest a casual outfit for warm weather"</em>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
