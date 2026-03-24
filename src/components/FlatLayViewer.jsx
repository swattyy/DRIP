import { photoUrl } from '../utils/photoUrl';

const SLOT_CONFIG = {
  accessory:  { label: 'Hat',        category: 'accessory', subcategory: 'hat' },
  top:        { label: 'Top',        category: 'top' },
  outerwear:  { label: 'Outerwear',  category: 'outerwear' },
  bottom:     { label: 'Bottom',     category: 'bottom' },
  shoes:      { label: 'Shoes',      category: 'shoes' },
  other:      { label: 'Watch',      category: 'accessory', subcategory: 'watch' },
};

function Slot({ slotKey, item, isActive, onClick, height, width, style = {} }) {
  const photoSrc = item?.photo?.processed || item?.photo?.original;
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
      {/* Accessory (hat) */}
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: -80 }}>
        <Slot slotKey="accessory" item={getItemById(slots['accessory'])}
          isActive={activeSlot === 'accessory'} onClick={onSlotClick}
          height={200} width={180} />
      </div>

      {/* Top + Outerwear — jacket on top, shirt centered underneath */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start',
        position: 'relative', zIndex: 2 }}>
        <Slot slotKey="top" item={getItemById(slots['top'])}
          isActive={activeSlot === 'top'} onClick={onSlotClick}
          height={280} width={240}
          style={bothTops ? { zIndex: 1 } : {}} />

        {(hasOuterwear || !hasTop) && (
          <Slot slotKey="outerwear" item={getItemById(slots['outerwear'])}
            isActive={activeSlot === 'outerwear'} onClick={onSlotClick}
            height={300} width={260}
            style={bothTops ? { marginLeft: '-38%', zIndex: 2 } : {}} />
        )}

        {/* Watch/other — near the wrist */}
        <div style={{ position: 'absolute', right: 20, top: '65%', transform: 'translateY(-50%)' }}>
          <Slot slotKey="other" item={getItemById(slots['other'])}
            isActive={activeSlot === 'other'} onClick={onSlotClick}
            height={130} width={90} />
        </div>
      </div>

      {/* Bottom */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -100, position: 'relative', zIndex: 1 }}>
        <Slot slotKey="bottom" item={getItemById(slots['bottom'])}
          isActive={activeSlot === 'bottom'} onClick={onSlotClick}
          height={380} width={260} />
      </div>

      {/* Shoes */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: -20 }}>
        <Slot slotKey="shoes" item={getItemById(slots['shoes'])}
          isActive={activeSlot === 'shoes'} onClick={onSlotClick}
          height={200} width={220} />
      </div>
    </div>
  );
}

export { SLOT_CONFIG };
