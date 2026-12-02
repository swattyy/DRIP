import { photoUrl } from '../utils/photoUrl';

const SLOT_CONFIG = {
  accessory:  { label: 'Hat',        category: 'accessory', subcategories: ['hat', 'cap'] },
  top:        { label: 'Top',        category: 'top' },
  outerwear:  { label: 'Outerwear',  category: 'outerwear' },
  bottom:     { label: 'Bottom',     category: 'bottom' },
  shoes:      { label: 'Shoes',      category: 'shoes' },
  other:      { label: 'Watch',      category: 'accessory', subcategory: 'watch' },
};

function Slot({ slotKey, item, isActive, onClick, height, width, style = {} }) {
  const photoSrc = item?.photo?.thumb || item?.photo?.processed || item?.photo?.original;
  return (
    <div className={`flatlay-slot ${isActive ? 'active' : ''}`}
      onClick={() => onClick?.(slotKey)}
      style={{ height, width: width || 'auto', flexShrink: 0, ...style }}>
      {item && photoSrc ? (
        <img src={photoUrl(photoSrc)} alt={item.name}
          style={{ height: '100%', width: '100%', objectFit: 'contain',
            filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.08))' }}
          onError={(e) => { e.target.style.display = 'none'; }} />
      ) : (
        <span className="flatlay-slot-label">{SLOT_CONFIG[slotKey]?.label || slotKey}</span>
      )}
    </div>
  );
}

export default function FlatLayViewer({ slots, getItemById, onSlotClick, activeSlot }) {
  const hasTop = !!slots['top'];
  const hasOuterwear = !!slots['outerwear'];
  const bothTops = hasTop && hasOuterwear;

  return (
    <div className="flatlay-viewer">
      {/* Hat */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -70 }}>
        <Slot slotKey="accessory" item={getItemById(slots['accessory'])}
          isActive={activeSlot === 'accessory'} onClick={onSlotClick}
          height={170} width={155} />
      </div>

      {/* Top + Outerwear */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
        position: 'relative', zIndex: 2 }}>
        <Slot slotKey="top" item={getItemById(slots['top'])}
          isActive={activeSlot === 'top'} onClick={onSlotClick}
          height={280} width={240}
          style={bothTops ? { zIndex: 1 } : {}} />

        {(hasOuterwear || !hasTop) && (
          <Slot slotKey="outerwear" item={getItemById(slots['outerwear'])}
            isActive={activeSlot === 'outerwear'} onClick={onSlotClick}
            height={320} width={280}
            style={bothTops ? { marginLeft: '-42%', zIndex: 2 } : {}} />
        )}

        {/* Watch */}
        <div style={{ position: 'absolute', right: 30, top: '60%', transform: 'translateY(-50%)' }}>
          <Slot slotKey="other" item={getItemById(slots['other'])}
            isActive={activeSlot === 'other'} onClick={onSlotClick}
            height={120} width={80} />
        </div>
      </div>

      {/* Bottom — touching the shirt */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -170, position: 'relative', zIndex: 1 }}>
        <Slot slotKey="bottom" item={getItemById(slots['bottom'])}
          isActive={activeSlot === 'bottom'} onClick={onSlotClick}
          height={450} width={300} />
      </div>

      {/* Shoes — tight to pants */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -165 }}>
        <Slot slotKey="shoes" item={getItemById(slots['shoes'])}
          isActive={activeSlot === 'shoes'} onClick={onSlotClick}
          height={280} width={300} />
      </div>
    </div>
  );
}

export { SLOT_CONFIG };
