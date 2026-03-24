import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';
import FlatLayViewer, { SLOT_CONFIG } from './FlatLayViewer';

const PICKER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'accessory', label: 'Hat', subcategories: ['hat', 'cap'] },
  { key: 'top', label: 'Top' },
  { key: 'outerwear', label: 'Outerwear' },
  { key: 'bottom', label: 'Bottom' },
  { key: 'shoes', label: 'Shoes' },
  { key: 'watch', label: 'Watch', subcategory: 'watch' },
];

function PickerPanel({ activeSlot, setActiveSlot, items, slots, onPick, getAvailable, onClear }) {
  const [tab, setTab] = useState(activeSlot || 'all');

  // Sync tab when activeSlot changes (e.g. clicking flat-lay slots)
  const slotToTab = { accessory: 'accessory', top: 'top', outerwear: 'outerwear', bottom: 'bottom', shoes: 'shoes', other: 'watch' };
  useEffect(() => {
    if (activeSlot && slotToTab[activeSlot]) {
      setTab(slotToTab[activeSlot]);
    }
  }, [activeSlot]);

  const effectiveTab = activeSlot ? (slotToTab[activeSlot] || activeSlot) : tab;

  const usedIds = Object.values(slots).filter(Boolean);

  const filtered = effectiveTab === 'all'
    ? items.filter((i) => !usedIds.includes(i.id))
    : items.filter((i) => {
        if (usedIds.includes(i.id)) return false;
        const tabCfg = PICKER_TABS.find((t) => t.key === effectiveTab);
        if (!tabCfg) return false;
        if (tabCfg.subcategories) return tabCfg.subcategories.includes(i.subcategory);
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
    if (item.subcategory === 'hat' || item.subcategory === 'cap') onPick('accessory', item.id);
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
  const handlePick = (slotKey, itemId) => { setSlots((p) => ({ ...p, [slotKey]: itemId })); };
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
      if (cfg.subcategories && !cfg.subcategories.includes(i.subcategory)) return false;
      if (cfg.subcategory && !cfg.subcategories && i.subcategory !== cfg.subcategory) return false;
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

          <div className="builder-slot-list">
            {Object.entries(SLOT_CONFIG).map(([key, cfg]) => {
              const item = getItemById(slots[key]);
              return (
                <button key={key}
                  className={`slot-list-item ${activeSlot === key ? 'active' : ''} ${item ? 'filled' : ''}`}
                  onClick={() => handleSlotClick(key)}>
                  <span className="slot-list-label">{cfg.label}</span>
                  <span className="slot-list-value">{item ? item.name : '—'}</span>
                  {item && (
                    <span className="slot-list-clear"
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
