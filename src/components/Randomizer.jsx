import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import ItemCard from './ItemCard';

const SEASONS = ['spring', 'summer', 'fall', 'winter'];

export default function Randomizer() {
  const { items, presets, randomizeOutfit, saveOutfit } = useWardrobe();
  const [season, setSeason] = useState(null);
  const [preset, setPreset] = useState(null);
  const [result, setResult] = useState(null);
  const [spinning, setSpinning] = useState(false);

  const getItemById = (id) => items.find((i) => i.id === id);

  const handleRandomize = async () => {
    setSpinning(true);
    setResult(null);
    await new Promise((r) => setTimeout(r, 400));
    try {
      const data = await randomizeOutfit({
        season, preset,
        categories: ['top', 'bottom', 'shoes', 'outerwear', 'accessory'],
      });
      setResult(data.slots);
    } catch (err) { console.error(err); }
    finally { setSpinning(false); }
  };

  const handleSave = async () => {
    if (!result) return;
    await saveOutfit({
      name: `Random ${preset || 'fit'} — ${new Date().toLocaleDateString()}`,
      preset, slots: result,
    });
  };

  const resultItems = result
    ? Object.entries(result).map(([slot, id]) => ({ slot, item: getItemById(id) })).filter(({ item }) => item)
    : [];

  return (
    <div>
      <div className="page-header">
        <h1>Randomize</h1>
        <p className="text-muted">Let fate pick your fit</p>
      </div>

      <div style={{ marginBottom: '1.5rem' }}>
        <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Season</p>
        <div className="filter-bar">
          <button className={`filter-chip ${!season ? 'active' : ''}`} onClick={() => setSeason(null)}>Any</button>
          {SEASONS.map((s) => (
            <button key={s} className={`filter-chip ${season === s ? 'active' : ''}`}
              onClick={() => setSeason(s === season ? null : s)}>{s}</button>
          ))}
        </div>
      </div>

      <div style={{ marginBottom: '2rem' }}>
        <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>Style</p>
        <div className="filter-bar">
          <button className={`filter-chip ${!preset ? 'active' : ''}`} onClick={() => setPreset(null)}>Any</button>
          {presets.map((p) => (
            <button key={p} className={`filter-chip ${preset === p ? 'active' : ''}`}
              onClick={() => setPreset(p === preset ? null : p)}>{p}</button>
          ))}
        </div>
      </div>

      <button className="btn btn-primary" onClick={handleRandomize}
        disabled={spinning || items.length === 0}
        style={{ width: '100%', justifyContent: 'center', padding: '1rem', fontSize: '1rem', fontWeight: 600, marginBottom: '2rem' }}>
        {spinning ? 'ROLLING...' : 'RANDOMIZE'}
      </button>

      {resultItems.length > 0 && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3>Your Random Fit</h3>
            <button className="btn btn-secondary" onClick={handleSave}>Save This</button>
          </div>
          <div className="item-grid">
            {resultItems.map(({ slot, item }) => (
              <div key={slot}>
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginBottom: '0.375rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{slot}</div>
                <ItemCard item={item} compact />
              </div>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 && (
        <div className="empty-state">
          <h3>Nothing to randomize</h3>
          <p>Upload some clothing photos first.</p>
        </div>
      )}
    </div>
  );
}
