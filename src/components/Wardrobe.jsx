import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';
import ItemDetail from './ItemDetail';

export default function Wardrobe() {
  const { items, categories, colors, loading, refresh } = useWardrobe();
  const [activeCategory, setActiveCategory] = useState(null);
  const [activeColor, setActiveColor] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const filtered = items.filter((item) => {
    if (activeCategory && item.category !== activeCategory) return false;
    if (activeColor && item.colors?.name !== activeColor) return false;
    return true;
  });

  if (loading) return <div className="empty-state"><p>Loading wardrobe...</p></div>;

  return (
    <div>
      <div className="page-header">
        <h1>Wardrobe</h1>
        <p className="text-muted">{items.length} pieces</p>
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
            <ItemCard key={item.id} item={item} onClick={setSelectedItem} />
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
