import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';
import { photoUrl } from '../utils/photoUrl';

const SLOT_CONFIG = {
  accessory:  { label: 'Hat',        category: 'accessory', subcategory: 'hat' },
  top:        { label: 'Top',        category: 'top' },
  outerwear:  { label: 'Outerwear',  category: 'outerwear' },
  bottom:     { label: 'Bottom',     category: 'bottom' },
  shoes:      { label: 'Shoes',      category: 'shoes' },
  other:      { label: 'Watch',      category: 'accessory', subcategory: 'watch' },
};

function Slot({ slotKey, item, isActive, onClick, height, style = {} }) {
  const photoSrc = item?.photo?.processed || item?.photo?.original;
  return (
    <div className={`flatlay-slot ${isActive ? 'active' : ''}`}
      onClick={() => onClick(slotKey)} style={{ height, ...style }}>
      {item && photoSrc ? (
        <img src={photoUrl(photoSrc)} alt={item.name}
          style={{ height: '100%', maxWidth: '100%', objectFit: 'contain',
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.08))' }}
          onError={(e) => { e.target.style.display = 'none'; }} />
      ) : (
        <span className="flatlay-slot-label">{SLOT_CONFIG[slotKey].label}</span>
      )}
    </div>
  );
}

function FlatLayViewer({ slots, getItemById, onSlotClick, activeSlot }) {
  const hasTop = !!slots['top'];
  const hasOuterwear = !!slots['outerwear'];
  const bothTops = hasTop && hasOuterwear;

  return (
    <div className="flatlay-viewer">
      {/* Accessory (hat) */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -80 }}>
        <Slot slotKey="accessory" item={getItemById(slots['accessory'])}
          isActive={activeSlot === 'accessory'} onClick={onSlotClick} height={200} />
      </div>

      {/* Top + Outerwear — with watch/other at wrist level */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
        position: 'relative', zIndex: 2 }}>
        <Slot slotKey="top" item={getItemById(slots['top'])}
          isActive={activeSlot === 'top'} onClick={onSlotClick} height={300}
          style={bothTops ? { zIndex: 2 } : {}} />

        {(hasOuterwear || !hasTop) && (
          <Slot slotKey="outerwear" item={getItemById(slots['outerwear'])}
            isActive={activeSlot === 'outerwear'} onClick={onSlotClick} height={300}
            style={bothTops ? { marginLeft: '-22%', zIndex: 1 } : {}} />
        )}

        {/* Watch/other — bracelet zone off the sleeve */}
        <div style={{ position: 'absolute', right: -60, top: '75%', transform: 'translateY(-50%)' }}>
          <Slot slotKey="other" item={getItemById(slots['other'])}
            isActive={activeSlot === 'other'} onClick={onSlotClick} height={160} />
        </div>
      </div>

      {/* Bottom — shirt overlaps on top visually */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -120, position: 'relative', zIndex: 1 }}>
        <Slot slotKey="bottom" item={getItemById(slots['bottom'])}
          isActive={activeSlot === 'bottom'} onClick={onSlotClick} height={400} />
      </div>

      {/* Shoes */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -30 }}>
        <Slot slotKey="shoes" item={getItemById(slots['shoes'])}
          isActive={activeSlot === 'shoes'} onClick={onSlotClick} height={240} />
      </div>
    </div>
  );
}

const PICKER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'accessory', label: 'Hat', subcategory: 'hat' },
  { key: 'top', label: 'Top' },
  { key: 'outerwear', label: 'Outerwear' },
  { key: 'bottom', label: 'Bottom' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'watch', label: 'Watch', subcategory: 'watch' },
];

function PickerPanel({ activeSlot, setActiveSlot, items, slots, onPick, getAvailable, onClear }) {
  const [tab, setTab] = useState(activeSlot || 'all');

  // Sync tab when a slot is clicked on the flatlay
  const effectiveTab = activeSlot || tab;

  const usedIds = Object.values(slots).filter(Boolean);

  const filtered = effectiveTab === 'all'
    ? items.filter((i) => !usedIds.includes(i.id))
    : items.filter((i) => {
        if (usedIds.includes(i.id)) return false;
        const tabCfg = PICKER_TABS.find((t) => t.key === effectiveTab);
        if (!tabCfg) return false;
        if (tabCfg.subcategory) return i.subcategory === tabCfg.subcategory;
        return i.category === effectiveTab;
      });

  const handleTabClick = (key) => {
    setTab(key);
    // Map tab to slot for picking
    const slotMap = { hat: 'accessory', top: 'top', outerwear: 'outerwear', bottom: 'bottom', shoes: 'shoes', watch: 'other' };
    const tabCfg = PICKER_TABS.find((t) => t.key === key);
    if (key !== 'all' && slotMap[key]) {
      setActiveSlot(slotMap[key]);
    } else if (tabCfg?.subcategory === 'hat') {
      setActiveSlot('accessory');
    } else if (tabCfg?.subcategory === 'watch') {
      setActiveSlot('other');
    } else {
      setActiveSlot(null);
    }
  };

  const handleItemClick = (item) => {
    // Determine which slot this item should go into
    if (activeSlot) {
      onPick(activeSlot, item.id);
      return;
    }
    // Auto-assign by category/subcategory
    if (item.subcategory === 'hat') onPick('accessory', item.id);
    else if (item.subcategory === 'watch') onPick('other', item.id);
    else if (item.category === 'top') onPick('top', item.id);
    else if (item.category === 'outerwear') onPick('outerwear', item.id);
    else if (item.category === 'bottom') onPick('bottom', item.id);
    else if (item.category === 'shoes') onPick('shoes', item.id);
    else if (item.category === 'accessory') onPick('accessory', item.id);
  };

  const tabToSlotMap = { accessory: 'accessory', top: 'top', outerwear: 'outerwear', bottom: 'bottom', shoes: 'shoes', watch: 'other' };
  const clearSlot = activeSlot || tabToSlotMap[effectiveTab];
  const showClear = clearSlot && slots[clearSlot];

  return (
    <div className="builder-picker-col">
      <div className="filter-bar" style={{ marginBottom: '1rem' }}>
        {PICKER_TABS.map((t) => (
          <button key={t.key}
            className={`filter-chip ${effectiveTab === t.key ? 'active' : ''}`}
            onClick={() => handleTabClick(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="picker-grid">
        {showClear && (
          <div onClick={() => onClear(clearSlot)} style={{
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            aspectRatio: '1', border: '1.5px dashed var(--border)', cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--danger)'; e.currentTarget.style.color = 'var(--danger)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.color = 'var(--text-muted)'; }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5625rem', fontWeight: 700,
              letterSpacing: '0.12em', color: 'inherit' }}>CLEAR</span>
          </div>
        )}
        {filtered.map((item) => (
          <div key={item.id} onClick={() => handleItemClick(item)}>
            <ItemCard item={item} compact />
          </div>
        ))}
        {filtered.length === 0 && !showClear && (
          <p className="text-muted" style={{ fontSize: '0.6875rem', gridColumn: '1/-1',
            textAlign: 'center', padding: '2rem', fontFamily: 'var(--font-mono)', letterSpacing: '0.1em' }}>
            NO ITEMS
          </p>
        )}
      </div>
    </div>
  );
}

export default function OutfitBuilder() {
  const { items, saveOutfit } = useWardrobe();
  const location = useLocation();
  const [slots, setSlots] = useState({ top: null, bottom: null, shoes: null, outerwear: null, accessory: null, other: null });
  const [activeSlot, setActiveSlot] = useState(null);
  const [outfitName, setOutfitName] = useState('');

  useEffect(() => {
    const loaded = location.state?.loadOutfit;
    if (loaded) {
      setSlots(loaded.slots || {});
      setOutfitName(loaded.name || '');
      window.history.replaceState({}, '');
    }
  }, [location.state]);

  const filledCount = Object.values(slots).filter(Boolean).length;
  const handlePick = (slotKey, itemId) => { setSlots((p) => ({ ...p, [slotKey]: itemId })); setActiveSlot(null); };
  const handleClear = (slotKey) => setSlots((p) => ({ ...p, [slotKey]: null }));
  const handleSlotClick = (slotKey) => setActiveSlot(activeSlot === slotKey ? null : slotKey);
  const handleSave = async () => {
    if (filledCount === 0) return;
    await saveOutfit({ name: outfitName || 'Untitled Outfit', slots });
    setSlots({ top: null, bottom: null, shoes: null, outerwear: null, accessory: null, other: null });
    setOutfitName('');
  };
  const getItemById = (id) => items.find((i) => i.id === id);
  const getAvailable = (slotKey) => {
    const usedIds = Object.values(slots).filter(Boolean);
    const cfg = SLOT_CONFIG[slotKey];
    return items.filter((i) => {
      if (usedIds.includes(i.id)) return false;
      if (cfg.category && i.category !== cfg.category) return false;
      if (cfg.subcategory && i.subcategory !== cfg.subcategory) return false;
      return true;
    });
  };

  return (
    <div>
      <div className="page-header">
        <h1>Outfit Builder</h1>
        <p className="text-muted">Build your fit — tap a slot to pick pieces</p>
      </div>

      <div className="builder-layout">
        <div className="builder-mannequin-col">
          <FlatLayViewer slots={slots} getItemById={getItemById}
            onSlotClick={handleSlotClick} activeSlot={activeSlot} />

          <div className="builder-slot-chips">
            {Object.entries(SLOT_CONFIG).map(([key, cfg]) => {
              const item = getItemById(slots[key]);
              return (
                <button key={key}
                  className={`slot-chip ${activeSlot === key ? 'active' : ''} ${item ? 'filled' : ''}`}
                  onClick={() => handleSlotClick(key)}>
                  <span>{item ? item.name : cfg.label}</span>
                  {item && (
                    <span className="slot-chip-clear"
                      onClick={(e) => { e.stopPropagation(); handleClear(key); }}>x</span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', alignItems: 'center' }}>
            <input className="input" type="text" placeholder="Name this outfit..."
              value={outfitName} onChange={(e) => setOutfitName(e.target.value)}
              style={{ flex: 1 }} />
            <button className="btn btn-primary" onClick={handleSave} disabled={filledCount === 0}>SAVE</button>
          </div>
        </div>

        <PickerPanel
          activeSlot={activeSlot}
          setActiveSlot={setActiveSlot}
          items={items}
          slots={slots}
          onPick={handlePick}
          onClear={handleClear}
          getAvailable={getAvailable}
        />
      </div>
    </div>
  );
}
