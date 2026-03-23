import { useState, useEffect } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';
import ItemDetail from './ItemDetail';

export default function Wardrobe() {
  const { items, categories, colors, loading, refresh, silentRefresh } = useWardrobe();
  const [showLogos, setShowLogos] = useState(false);
  const [showPrices, setShowPrices] = useState(false);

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

  // Sort newest first, then filter
  const sorted = [...items].sort((a, b) => new Date(b.dateAdded) - new Date(a.dateAdded));
  const filtered = sorted.filter((item) => {
    if (activeCategory && item.category !== activeCategory) return false;
    if (activeColor && item.colors?.name !== activeColor) return false;
    return true;
  });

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
                ${totalValue.toLocaleString()}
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

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
        <button style={toggleStyle(showLogos)} onClick={() => setShowLogos(!showLogos)}>
          {showLogos ? 'HIDE LOGOS' : 'SHOW LOGOS'}
        </button>
        <button style={toggleStyle(showPrices)} onClick={() => setShowPrices(!showPrices)}>
          {showPrices ? 'HIDE PRICES' : 'SHOW PRICES'}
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
        <div className="item-grid">
          {filtered.map((item) => (
            <ItemCard key={item.id} item={item} onClick={setSelectedItem}
              showLogo={showLogos} showPrice={showPrices} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h3>No items yet</h3>
          <p>Upload photos or ask Claude Code to analyze your clothing folder.</p>
        </div>
      )}

      {selectedItem && (
        <ItemDetail item={selectedItem} onClose={() => { setSelectedItem(null); refresh(); }} />
      )}
    </div>
  );
}
