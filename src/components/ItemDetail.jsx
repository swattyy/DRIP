import { useState } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'underwear', 'swimwear', 'activewear', 'other'];

export default function ItemDetail({ item, onClose }) {
  const { updateItem, deleteItem } = useWardrobe();
  const [form, setForm] = useState({ ...item });
  const [saving, setSaving] = useState(false);

  const set = (key, val) => setForm((f) => ({ ...f, [key]: val }));
  const setColor = (key, val) => setForm((f) => ({ ...f, colors: { ...f.colors, [key]: val } }));

  const handleSave = async () => {
    setSaving(true);
    try { await updateItem(item.id, form); onClose?.(); }
    catch (err) { console.error(err); }
    finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!confirm('Delete this item?')) return;
    await deleteItem(item.id);
    onClose?.();
  };

  const photoSrc = item.photo?.processed || item.photo?.original;

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 200, padding: '2rem',
    }} onClick={onClose}>
      <div style={{
        background: 'var(--bg-card)', borderRadius: 'var(--radius-lg)',
        maxWidth: 520, width: '100%', padding: '1.5rem',
        maxHeight: '85vh', overflow: 'auto',
      }} onClick={(e) => e.stopPropagation()}>

        {photoSrc && (
          <div style={{
            height: 200, background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: '1.25rem', padding: '1rem',
          }}>
            <img src={`/${photoSrc}`} alt={form.name}
              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
          </div>
        )}

        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <label>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Name</span>
            <input className="input" value={form.name || ''} onChange={(e) => set('name', e.target.value)} />
          </label>

          <label>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Category</span>
            <select className="input" value={form.category || 'other'} onChange={(e) => set('category', e.target.value)}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Brand</span>
              <input className="input" value={form.brand || ''} onChange={(e) => set('brand', e.target.value)} />
            </label>
            <label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Material</span>
              <input className="input" value={form.material || ''} onChange={(e) => set('material', e.target.value)} />
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Color Name</span>
              <input className="input" value={form.colors?.name || ''} onChange={(e) => setColor('name', e.target.value)} />
            </label>
            <label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Primary</span>
              <input type="color" value={form.colors?.primary || '#888888'} onChange={(e) => setColor('primary', e.target.value)}
                style={{ width: '100%', height: 36, border: 'none', cursor: 'pointer', background: 'none' }} />
            </label>
            <label>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Secondary</span>
              <input type="color" value={form.colors?.secondary || '#888888'} onChange={(e) => setColor('secondary', e.target.value)}
                style={{ width: '100%', height: 36, border: 'none', cursor: 'pointer', background: 'none' }} />
            </label>
          </div>

          <label>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Location (e.g. "Closet A, Shelf 2")</span>
            <input className="input" value={form.location || ''} onChange={(e) => set('location', e.target.value)} />
          </label>

          <label>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Notes</span>
            <input className="input" value={form.notes || ''} onChange={(e) => set('notes', e.target.value)} />
          </label>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1.25rem' }}>
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save'}
          </button>
          <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button className="btn btn-secondary" onClick={handleDelete}
            style={{ marginLeft: 'auto', color: 'var(--danger)' }}>Delete</button>
        </div>
      </div>
    </div>
  );
}
