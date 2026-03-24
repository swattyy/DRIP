import { useState, useRef, useEffect } from 'react';

const COMMON_BRANDS = [
  'Abercrombie & Fitch', 'Adidas', 'Apt. 9', 'Beams', 'Carhartt', 'Carhartt WIP',
  'Cartier', 'Casio', 'Champion', 'Deus Ex Machina', 'Dickies', 'Diesel',
  'Dior', 'Fear of God', 'Goodfellow & Co', 'Golf Wang', 'Gucci', 'H&M',
  'Kappa', 'Kith', 'Knickerbocker', "Levi's", 'New Era', 'Nike', 'Oliver Cabell',
  'Original Use', 'Patagonia', 'Prada', 'Ralph Lauren', 'Sandro', 'Stampd',
  'Stone Island', 'Stussy', 'Supreme', 'The North Face', 'Tommy Hilfiger',
  'Undercover', 'Uniqlo', 'UNTUCKit', 'Vans', 'Vince', 'Volcom',
  'Wrangler', 'Yeezy', 'Zara',
];

export default function BrandSelect({ value, onChange, style = {} }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(value || '');
  const ref = useRef();

  useEffect(() => { setSearch(value || ''); }, [value]);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = COMMON_BRANDS.filter((b) =>
    b.toLowerCase().includes(search.toLowerCase())
  );

  const handleSelect = (brand) => {
    setSearch(brand);
    onChange(brand);
    setOpen(false);
  };

  const handleChange = (e) => {
    setSearch(e.target.value);
    onChange(e.target.value);
    setOpen(true);
  };

  const dropdownStyle = {
    position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
    maxHeight: '160px', overflowY: 'auto',
    background: 'var(--bg-primary)', border: '1px solid var(--border)',
    borderTop: 'none',
  };

  const optionStyle = {
    padding: '0.25rem 0.5rem', cursor: 'pointer',
    fontFamily: 'var(--font-mono)', fontSize: '0.6875rem',
    letterSpacing: '0.04em',
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <input
        style={style}
        value={search}
        onChange={handleChange}
        onFocus={() => setOpen(true)}
        placeholder="Type or select brand"
      />
      {open && filtered.length > 0 && (
        <div style={dropdownStyle}>
          {filtered.map((b) => (
            <div key={b} style={optionStyle}
              onMouseDown={() => handleSelect(b)}
              onMouseEnter={(e) => e.target.style.background = 'var(--bg-secondary)'}
              onMouseLeave={(e) => e.target.style.background = 'transparent'}>
              {b}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
