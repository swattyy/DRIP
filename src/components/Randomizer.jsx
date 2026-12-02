import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import FlatLayViewer from './FlatLayViewer';

const SLOT_ORDER = ['accessory', 'top', 'outerwear', 'bottom', 'shoes', 'other'];
const SLOT_LABEL = { accessory: 'Hat', top: 'Top', outerwear: 'Outerwear', bottom: 'Bottom', shoes: 'Shoes', other: 'Watch' };

export default function Randomizer() {
  const { items, randomizeOutfit, saveOutfit } = useWardrobe();
  const [result, setResult] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [includeJacket, setIncludeJacket] = useState(true);
  const [includeHat, setIncludeHat] = useState(true);
  const [saveMsg, setSaveMsg] = useState('');

  const getItemById = (id) => items.find((i) => i.id === id);

  const handleRandomize = async () => {
    setSpinning(true);
    setResult(null);
    setSaveMsg('');
    await new Promise((r) => setTimeout(r, 400));
    try {
      const cats = ['top', 'bottom', 'shoes', 'other'];
      if (includeJacket) cats.push('outerwear');
      if (includeHat) cats.push('accessory');
      const data = await randomizeOutfit({ categories: cats });
      setResult(data.slots);
    } catch (err) { console.error(err); }
    finally { setSpinning(false); }
  };

  const handleSave = async () => {
    if (!result) return;
    try {
      await saveOutfit({
        name: `Random fit — ${new Date().toLocaleDateString()}`,
        slots: result,
      });
      setSaveMsg('Saved to Outfits.');
    } catch (err) {
      setSaveMsg(err.message === 'AUTH_REQUIRED' ? 'Log in (top right) to save outfits.' : 'Could not save the outfit.');
    }
  };

  const filledCount = result ? Object.values(result).filter(Boolean).length : 0;

  return (
    <div>
      <div className="page-header">
        <h1>Randomize</h1>
        <p className="text-muted">Let fate pick your fit</p>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        <button className={`filter-chip ${includeJacket ? 'active' : ''}`}
          onClick={() => setIncludeJacket(true)}>WITH JACKET</button>
        <button className={`filter-chip ${!includeJacket ? 'active' : ''}`}
          onClick={() => setIncludeJacket(false)}>NO JACKET</button>
        <button className={`filter-chip ${includeHat ? 'active' : ''}`}
          onClick={() => setIncludeHat(true)}>WITH HAT</button>
        <button className={`filter-chip ${!includeHat ? 'active' : ''}`}
          onClick={() => setIncludeHat(false)}>NO HAT</button>
      </div>

      <button className="btn btn-primary" onClick={handleRandomize}
        disabled={spinning || items.length === 0}
        style={{ width: '100%', justifyContent: 'center', padding: '1rem',
          fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.2em', marginBottom: '2.5rem' }}>
        {spinning ? 'ROLLING...' : 'RANDOMIZE'}
      </button>

      {result && filledCount > 0 && (
        <div className="build-result-layout">
          <div className="build-flatlay-col">
            <FlatLayViewer slots={result} getItemById={getItemById} maxScale={1} />
          </div>
          <div className="build-details-col">
            <div style={{ marginBottom: '1.5rem' }}>
              <h3 style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6875rem', fontWeight: 800,
                letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '0.375rem' }}>
                YOUR FIT
              </h3>
              <div style={{ width: 24, height: 2, background: 'var(--text-primary)' }} />
            </div>
            {SLOT_ORDER.filter((slot) => result[slot]).map((slot) => {
              const item = getItemById(result[slot]);
              if (!item) return null;
              return (
                <div key={slot} style={{ marginBottom: '1rem', paddingBottom: '1rem',
                  borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.5625rem', fontWeight: 700,
                    letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--text-muted)',
                    marginBottom: '0.25rem' }}>{SLOT_LABEL[slot]}</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 600,
                    letterSpacing: '0.08em', textTransform: 'uppercase' }}>{item.name}</div>
                  {item.brand && (
                    <div style={{ fontSize: '0.6875rem', color: 'var(--text-secondary)',
                      marginTop: '0.125rem' }}>{item.brand}</div>
                  )}
                </div>
              );
            })}
            <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1.5rem' }}>
              <button className="btn btn-primary" onClick={handleSave} style={{ flex: 1, justifyContent: 'center' }}>
                SAVE FIT
              </button>
              <button className="btn btn-secondary" onClick={handleRandomize} style={{ flex: 1, justifyContent: 'center' }}>
                RE-ROLL
              </button>
            </div>
            {saveMsg && <p className="form-note">{saveMsg}</p>}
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
