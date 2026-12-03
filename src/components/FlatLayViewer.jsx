import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { photoUrl } from '../utils/photoUrl';

const SLOT_CONFIG = {
  accessory:  { label: 'Hat',        category: 'accessory', subcategories: ['hat', 'cap'] },
  top:        { label: 'Top',        category: 'top' },
  outerwear:  { label: 'Outerwear',  category: 'outerwear' },
  bottom:     { label: 'Bottom',     category: 'bottom' },
  shoes:      { label: 'Shoes',      category: 'shoes' },
  other:      { label: 'Watch',      category: 'accessory', subcategory: 'watch' },
};

const SLOTS = ['accessory', 'top', 'outerwear', 'bottom', 'shoes', 'other'];

// The canvas is 400 units wide and scaled to fit. Grid photos are trimmed to the item, so each piece
// fills its box by its own aspect ratio, and pieces are stacked from their real rendered sizes:
// hat over the collar, top over the waistband, shoes over the hem, watch beside the hand.
const W = 400;
const C = W / 2;
// Tops are capped by height as well as width, so a narrow (hung) shirt doesn't render longer and
// bigger than one laid flat: both come out at about the same body length.
const BOX = {
  accessory: { w: 150, h: 112 },
  top:       { w: 262, h: 228 },
  outerwear: { w: 278, h: 250 },
  bottom:    { w: 232, h: 350 },
  shoes:     { w: 220, h: 104 },
  other:     { w: 52,  h: 104 },
};
// Empty-slot placeholders (builder only).
const EMPTY = {
  accessory: { w: 120, h: 84 },
  top:       { w: 170, h: 190 },
  outerwear: { w: 170, h: 190 },
  bottom:    { w: 160, h: 250 },
  shoes:     { w: 170, h: 70 },
  other:     { w: 46,  h: 86 },
};
const Z = { bottom: 1, shoes: 2, top: 3, outerwear: 4, accessory: 5, other: 6 };

const aspectCache = new Map(); // image url -> width / height (0 if it failed to load)

function fit(box, aspect) {
  if (!aspect) return { w: box.w, h: box.h };
  return aspect > box.w / box.h ? { w: box.w, h: box.w / aspect } : { w: box.h * aspect, h: box.h };
}

function srcOf(item) {
  const s = item?.photo?.thumb || item?.photo?.processed || item?.photo?.original;
  return s ? photoUrl(s) : null;
}

function layout(filled, sizes, interactive) {
  const pos = {};
  const clampX = (x, w) => Math.max(0, Math.min(W - w, x));
  let y = 0;

  if (filled.accessory || interactive) {
    const s = sizes.accessory;
    pos.accessory = { x: C - s.w / 2, y };
    y += filled.accessory ? s.h * 0.8 : s.h + 12;
  }

  // Torso: overlap top and outerwear when both are worn; side-by-side placeholders when both are empty.
  const torsoY = y;
  let torsoH = 0;
  let torsoRight = C;
  if (filled.top && filled.outerwear) {
    const a = sizes.top, b = sizes.outerwear;
    const shift = Math.min(a.w, b.w) * 0.24;
    pos.top = { x: clampX(C - shift - a.w / 2, a.w), y };
    pos.outerwear = { x: clampX(C + shift - b.w / 2, b.w), y: y - 6 };
    torsoH = a.h * 0.86;
    torsoRight = pos.outerwear.x + b.w;
  } else if (filled.top || filled.outerwear) {
    const key = filled.top ? 'top' : 'outerwear';
    const s = sizes[key];
    pos[key] = { x: C - s.w / 2, y };
    torsoH = s.h * 0.86;
    torsoRight = C + s.w / 2;
  } else if (interactive) {
    const a = sizes.top, b = sizes.outerwear;
    pos.top = { x: C - 6 - a.w, y };
    pos.outerwear = { x: C + 6, y };
    torsoH = Math.max(a.h, b.h) + 12;
    torsoRight = C + 6 + b.w;
  }
  y += torsoH;

  if (filled.bottom || interactive) {
    const s = sizes.bottom;
    pos.bottom = { x: C - s.w / 2, y };
    y += filled.bottom ? s.h * 0.94 : s.h + 12;
  }

  if (filled.shoes || interactive) {
    const s = sizes.shoes;
    pos.shoes = { x: C - s.w / 2, y };
  }

  if (filled.other || interactive) {
    const s = sizes.other;
    if (pos.bottom) pos.other = { x: clampX(C + sizes.bottom.w / 2 + 12, s.w), y: pos.bottom.y + 12 };
    else if (torsoH) pos.other = { x: clampX(torsoRight + 8, s.w), y: torsoY + torsoH * 0.55 };
    else pos.other = { x: clampX(C + 70, s.w), y };
  }

  const height = Math.max(0, ...Object.entries(pos).map(([key, p]) => p.y + sizes[key].h));
  return { pos, height };
}

export default function FlatLayViewer({ slots = {}, getItemById, onSlotClick, activeSlot, scale, maxScale = 1 }) {
  const interactive = !!onSlotClick;
  const wrapRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [, setLoaded] = useState(0);

  const items = {};
  const srcs = {};
  for (const s of SLOTS) {
    const item = getItemById(slots?.[s]);
    const src = srcOf(item);
    if (item && src) { items[s] = item; srcs[s] = src; }
  }
  const srcKey = Object.values(srcs).join('|');

  // Measure each image's aspect ratio once (cached across outfits and pages).
  useEffect(() => {
    let alive = true;
    for (const src of Object.values(srcs)) {
      if (aspectCache.has(src)) continue;
      const im = new Image();
      im.onload = () => { aspectCache.set(src, im.naturalWidth / im.naturalHeight || 0); if (alive) setLoaded((n) => n + 1); };
      im.onerror = () => { aspectCache.set(src, 0); if (alive) setLoaded((n) => n + 1); };
      im.src = src;
    }
    return () => { alive = false; };
  }, [srcKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Without a fixed scale, fit the canvas to the available width.
  useLayoutEffect(() => {
    if (scale || !wrapRef.current) return undefined;
    const el = wrapRef.current;
    const update = () => setWidth(el.clientWidth);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [scale]);

  const ready = Object.values(srcs).every((src) => aspectCache.has(src));
  const filled = Object.fromEntries(SLOTS.map((s) => [s, !!items[s]]));
  const sizes = Object.fromEntries(SLOTS.map((s) => [s, filled[s] ? fit(BOX[s], aspectCache.get(srcs[s])) : EMPTY[s]]));
  const { pos, height } = layout(filled, sizes, interactive);
  const k = scale || (width ? Math.min(maxScale, width / W) : maxScale);

  return (
    <div ref={wrapRef} className="flatlay-wrap">
      <div className="flatlay-canvas" style={{ width: W * k, height: height * k, opacity: ready ? 1 : 0 }}>
        {SLOTS.filter((s) => pos[s]).map((s) => {
          const p = pos[s];
          const z = sizes[s];
          const box = { left: p.x * k, top: p.y * k, width: z.w * k, height: z.h * k, zIndex: Z[s] };
          const active = activeSlot === s ? ' active' : '';
          if (!filled[s]) {
            return (
              <button key={s} type="button" className={`flatlay-empty${active}`} style={box}
                onClick={() => onSlotClick(s)}>
                {SLOT_CONFIG[s].label}
              </button>
            );
          }
          const img = (
            <img src={srcs[s]} alt={items[s].name} draggable={false}
              onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
          );
          return interactive ? (
            <button key={s} type="button" className={`flatlay-piece${active}`} style={box}
              title={items[s].name} onClick={() => onSlotClick(s)}>
              {img}
            </button>
          ) : (
            <div key={s} className="flatlay-piece static" style={box}>{img}</div>
          );
        })}
      </div>
    </div>
  );
}

export { SLOT_CONFIG };
