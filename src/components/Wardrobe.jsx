import { useState, useEffect } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';
import ItemDetail from './ItemDetail';
import { formatMoney, anyMasked } from '../utils/money';

// The AI names colours very specifically ("charcoal grey", "blue and white hickory stripe"), so filters
// group them into basic colour families: the first family word that appears in the name wins.
const COLOR_FAMILIES = [
  ['black', ['black']],
  ['white', ['off-white', 'white', 'cream', 'ivory', 'ecru']],
  ['grey', ['grey', 'gray', 'charcoal', 'heather', 'silver', 'slate']],
  ['navy', ['navy']],
  ['blue', ['blue', 'denim', 'indigo', 'cyan', 'wash', 'teal']],
  ['green', ['green', 'olive', 'forest', 'sage', 'khaki green']],
  ['red', ['red', 'maroon', 'burgundy', 'crimson']],
  ['brown', ['brown', 'tan', 'beige', 'khaki', 'camel', 'chocolate', 'taupe', 'sand']],
  ['yellow', ['yellow', 'gold', 'mustard']],
  ['purple', ['purple', 'lavender', 'violet', 'lilac']],
  ['pink', ['pink', 'rose']],
  ['orange', ['orange', 'rust']],
];
function colorFamily(name) {
  const n = (name || '').toLowerCase();
  let best = null, at = Infinity;
  for (const [family, words] of COLOR_FAMILIES) {
    for (const w of words) {
      const i = n.indexOf(w);
      if (i >= 0 && i < at) { best = family; at = i; }
    }
  }
  return best || 'other';
}

export default function Wardrobe() {
  const { items, categories, loading, refresh, silentRefresh } = useWardrobe();
  const colors = COLOR_FAMILIES.map(([f]) => f).filter((f) => items.some((i) => colorFamily(i.colors?.name) === f));
  const [showLogos, setShowLogos] = useState(false);
  const [showPrices, setShowPrices] = useState(false);
  const [priceSort, setPriceSort] = useState(null); // null, 'high', 'low'

  // Auto-refresh while any items are still processing (silent — no scroll reset)
  useEffect(() => {
    const hasProcessing = items.some((i) => i.processingStatus);
    if (!hasProcessing) return;
    const interval = setInterval(silentRefresh, 3000);
    return () => clearInterval(interval);
  }, [items, silentRefresh]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [activeColor, setActiveColor] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  // Category display order: accessory (hats), top, bottom, outerwear, shoes, then rest
  const CATEGORY_ORDER = ['accessory', 'top', 'bottom', 'outerwear', 'shoes', 'dress', 'activewear', 'swimwear', 'underwear', 'other'];

  const categoryRank = (c) => { const i = CATEGORY_ORDER.indexOf(c); return i < 0 ? 99 : i; };
  const GROUP_LABELS = { accessory: 'Accessories', top: 'Tops', bottom: 'Bottoms', outerwear: 'Outerwear', shoes: 'Shoes', dress: 'Dresses', other: 'Other' };

  const sorted = [...items].sort((a, b) => {
    if (priceSort) {
      const va = Number(a.estimatedValue) || 0;
      const vb = Number(b.estimatedValue) || 0;
      return priceSort === 'high' ? vb - va : va - vb;
    }
    // Default: group by category order, then newest first within each group
    const catA = categoryRank(a.category);
    const catB = categoryRank(b.category);
    if (catA !== catB) return catA - catB;
    return new Date(b.dateAdded) - new Date(a.dateAdded);
  });

  const filtered = sorted.filter((item) => {
    if (activeCategory && item.category !== activeCategory) return false;
    if (activeColor && colorFamily(item.colors?.name) !== activeColor) return false;
    return true;
  });

  // Default view: one section per category. Price sort or a category filter shows one flat grid.
  const groups = priceSort || activeCategory
    ? [{ key: 'all', label: null, items: filtered }]
    : filtered.reduce((acc, item) => {
        const last = acc[acc.length - 1];
        if (last && last.key === item.category) last.items.push(item);
        else acc.push({ key: item.category, label: GROUP_LABELS[item.category] || item.category, items: [item] });
        return acc;
      }, []);

  const totalValue = items.reduce((sum, i) => sum + (Number(i.estimatedValue) || 0), 0);
  const processingCount = items.filter((i) => i.processingStatus).length;

  const toggleStyle = (active) => ({
    fontFamily: 'var(--font-mono)', fontSize: '0.5rem',
    fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
    padding: '0.25rem 0.625rem',
    border: '1px solid var(--border)',
    background: active ? 'var(--text-primary)' : 'transparent',
    color: active ? 'var(--bg-primary)' : 'var(--text-muted)',
    cursor: 'pointer', transition: 'all 0.15s',
  });

  if (loading) return <div className="empty-state"><p>Loading wardrobe...</p></div>;

  return (
    <div>
      <div className="page-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1>Wardrobe</h1>
            <p className="text-muted">{items.length} pieces</p>
          </div>
          {totalValue > 0 && (
            <div style={{ textAlign: 'right' }}>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                fontWeight: 700, letterSpacing: '0.15em',
                textTransform: 'uppercase', color: 'var(--text-muted)',
              }}>
                CLOSET VALUE
              </div>
              <div style={{
                fontFamily: 'var(--font-mono)', fontSize: '1.5rem',
                fontWeight: 700, letterSpacing: '0.02em',
                color: 'var(--text-primary)',
              }}>
                {formatMoney(totalValue, anyMasked(items))}
              </div>
            </div>
          )}
        </div>
        {processingCount > 0 && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            marginTop: '0.75rem', padding: '0.5rem 0.75rem',
            border: '1px solid var(--border)',
          }}>
            <div className="processing-spinner" style={{ width: 14, height: 14, borderWidth: 1.5 }} />
            <span style={{
              fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
              fontWeight: 700, letterSpacing: '0.12em',
              textTransform: 'uppercase', color: 'var(--text-muted)',
            }}>
              PROCESSING {processingCount} {processingCount === 1 ? 'ITEM' : 'ITEMS'}
            </span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
        <button style={toggleStyle(showLogos)} onClick={() => setShowLogos(!showLogos)}>
          {showLogos ? 'HIDE LOGOS' : 'SHOW LOGOS'}
        </button>
        <button style={toggleStyle(showPrices)} onClick={() => setShowPrices(!showPrices)}>
          {showPrices ? 'HIDE PRICES' : 'SHOW PRICES'}
        </button>
        <span style={{ width: '1px', background: 'var(--border)', margin: '0 0.25rem' }} />
        <button style={toggleStyle(priceSort === 'high')} onClick={() => setPriceSort(priceSort === 'high' ? null : 'high')}>
          PRICE HIGH-LOW
        </button>
        <button style={toggleStyle(priceSort === 'low')} onClick={() => setPriceSort(priceSort === 'low' ? null : 'low')}>
          PRICE LOW-HIGH
        </button>
      </div>

      <div className="filter-bar">
        <button className={`filter-chip ${!activeCategory ? 'active' : ''}`} onClick={() => setActiveCategory(null)}>All</button>
        {categories.map((cat) => (
          <button key={cat} className={`filter-chip ${activeCategory === cat ? 'active' : ''}`}
            onClick={() => setActiveCategory(cat === activeCategory ? null : cat)}>{cat}</button>
        ))}
      </div>

      {colors.length > 0 && (
        <div className="filter-bar">
          {colors.map((color) => (
            <button key={color} className={`filter-chip ${activeColor === color ? 'active' : ''}`}
              onClick={() => setActiveColor(color === activeColor ? null : color)}>{color}</button>
          ))}
        </div>
      )}

      {filtered.length > 0 ? (
        groups.map((group) => (
          <section key={group.key} className="item-group">
            {group.label && (
              <div className="item-group-header">
                <span>{group.label}</span>
                <span className="item-group-count">{group.items.length}</span>
              </div>
            )}
            <div className="item-grid">
              {group.items.map((item) => (
                <ItemCard key={item.id} item={item} onClick={setSelectedItem}
                  showLogo={showLogos} showPrice={showPrices} />
              ))}
            </div>
          </section>
        ))
      ) : (
        <div className="empty-state">
          {items.length ? (
            <>
              <h3>Nothing matches</h3>
              <p>No pieces match these filters.</p>
            </>
          ) : (
            <>
              <h3>No items yet</h3>
              <p>Upload photos to start your wardrobe.</p>
            </>
          )}
        </div>
      )}

      {selectedItem && (
        <ItemDetail item={selectedItem} onClose={() => { setSelectedItem(null); silentRefresh(); }} />
      )}
    </div>
  );
}
