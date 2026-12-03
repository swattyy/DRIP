import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';
import { formatMoney } from '../utils/money';
import BrandSelect from './BrandSelect';

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'underwear', 'swimwear', 'activewear', 'other'];

export default function ItemDetail({ item, onClose }) {
  const { updateItem, deleteItem, estimateValue } = useWardrobe();
  const [form, setForm] = useState({ ...item });
  const [saving, setSaving] = useState(false);
  const [estimating, setEstimating] = useState(false);

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));
  const setColor = (key, val) => setForm((f) => ({ ...f, colors: { ...f.colors, [key]: val } }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateItem(item.id, form);
      // Auto re-estimate value based on updated metadata
      setEstimating(true);
      setSaving(false);
      const updated = await estimateValue(item.id);
      if (updated) {
        setForm((f) => ({ ...f, estimatedValue: updated.estimatedValue, valueReason: updated.valueReason }));
      }
    } catch (err) { console.error(err); }
    finally { setSaving(false); setEstimating(false); }
  };

  const handleDelete = async () => {
    if (!confirm('Delete this item?')) return;
    await deleteItem(item.id);
    onClose?.();
  };

  const photoSrc = item.photo?.thumb || item.photo?.processed || item.photo?.original;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)',
      backdropFilter: 'blur(8px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 200, padding: '2rem',
    }} onClick={onClose}>
      <div style={{
        background: 'var(--bg-primary)', border: '1px solid var(--border)',
        maxWidth: 520, width: '100%', padding: '2rem',
        maxHeight: '85vh', overflow: 'auto',
      }} onClick={(e) => e.stopPropagation()}>

        {photoSrc && (
          <div style={{
            height: 280, background: 'var(--bg-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: '1.5rem', padding: '1.5rem',
            position: 'relative',
          }}>
            <img src={photoUrl(photoSrc)} alt={form.name}
              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
            {item.estimatedValue && (
              <div style={{
                position: 'absolute', bottom: '0.5rem', right: '0.5rem',
                background: 'var(--bg-primary)', padding: '0.25rem 0.5rem',
                border: '1px solid var(--border)',
                fontFamily: 'var(--font-mono)', fontSize: '0.875rem',
                fontWeight: 700, letterSpacing: '0.04em',
              }}>
                {formatMoney(item.estimatedValue, item.valueMasked)}
              </div>
            )}
            {item.brandDomain && (
              <div style={{
                position: 'absolute', top: '0.5rem', left: '0.5rem',
                background: 'var(--bg-primary)', padding: '3px',
                border: '1px solid var(--border-subtle)',
                lineHeight: 0,
              }}>
                <img
                  src={`https://www.google.com/s2/favicons?domain=${item.brandDomain}&sz=128`}
                  alt="" style={{ width: 20, height: 20, objectFit: 'contain' }}
                  onError={(e) => e.target.style.display = 'none'} />
              </div>
            )}
          </div>
        )}

        {(form.estimatedValue || estimating) && (
          <div style={{
            padding: '0.625rem 0.75rem', marginBottom: '1rem',
            border: '1px solid var(--border)',
            background: 'var(--bg-secondary)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.25rem' }}>
              <span style={{
                fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                fontWeight: 700, letterSpacing: '0.12em',
                textTransform: 'uppercase', color: 'var(--text-muted)',
              }}>{estimating ? 'RE-ESTIMATING VALUE...' : 'ESTIMATED VALUE'}</span>
              {!estimating && (
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: '1rem',
                  fontWeight: 700,
                }}>{formatMoney(form.estimatedValue, item.valueMasked)}</span>
              )}
              {estimating && <div className="processing-spinner" style={{ width: 14, height: 14, borderWidth: 1.5 }} />}
            </div>
            {form.valueReason && !estimating && (
              <p style={{
                fontSize: '0.6875rem', color: 'var(--text-secondary)',
                margin: 0, lineHeight: 1.4,
              }}>{form.valueReason}</p>
            )}
            {form.estimatedYear && !estimating && (
              <div style={{
                marginTop: '0.375rem',
                fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                fontWeight: 700, letterSpacing: '0.1em',
                textTransform: 'uppercase', color: 'var(--text-muted)',
              }}>
                EST. {form.estimatedYear}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <label>
            <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Name</span>
            <input className="input" value={form.name || ''} onChange={(e) => set('name', e.target.value)} />
          </label>

          <label>
            <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Category</span>
            <select className="input" value={form.category || 'other'} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <label>
              <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Brand</span>
              <BrandSelect value={form.brand || ''} onChange={(val) => set('brand', val)} style={{
                fontFamily: 'var(--font-mono)', fontSize: '0.8125rem', padding: '0.5rem 0.75rem',
                border: '1px solid var(--border)', background: 'var(--bg-primary)',
                color: 'var(--text-primary)', width: '100%',
              }} />
            </label>
            <label>
              <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Material</span>
              <input className="input" value={form.material || ''} onChange={(e) => set('material', e.target.value)} />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <label>
              <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Color Name</span>
              <input className="input" value={form.colors?.name || ''} onChange={(e) => setColor('name', e.target.value)} />
            </label>
            <label>
              <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Primary</span>
              <input type="color" value={form.colors?.primary || '#888888'} onChange={(e) => setColor('primary', e.target.value)}
                style={{ width: '100%', height: 36, border: 'none', cursor: 'pointer', background: 'none' }} />
            </label>
            <label>
              <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Secondary</span>
              <input type="color" value={form.colors?.secondary || '#888888'} onChange={(e) => setColor('secondary', e.target.value)}
                style={{ width: '100%', height: 36, border: 'none', cursor: 'pointer', background: 'none' }} />
            </label>
          </div>

          <label>
            <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Location (e.g. "Closet A, Shelf 2")</span>
            <input className="input" value={form.location || ''} onChange={(e) => set('location', e.target.value)} />
          </label>

          <label>
            <span style={{ fontSize: '0.625rem', fontFamily: 'var(--font-mono)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Notes</span>
            <input className="input" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.5rem' }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving || estimating}>
            {saving ? 'SAVING...' : estimating ? 'RE-ESTIMATING...' : 'SAVE'}
          </button>
          <button className="btn btn-secondary" onClick={onClose}>CANCEL</button>
          <button className="btn btn-secondary" onClick={handleDelete}
            style={{ marginLeft: 'auto', color: 'var(--danger)', borderColor: 'var(--danger)' }}>DELETE</button>
        </div>
      </div>
    </div>
  );
}
