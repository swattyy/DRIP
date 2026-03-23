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
            height: 220, background: 'var(--bg-secondary)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: '1.5rem', padding: '1.5rem',
          }}>
            <img src={`/${photoSrc}`} alt={form.name}
              style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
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
              <input className="input" value={form.brand || ''} onChange={(e) => set('brand', e.target.value)} />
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
          <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'SAVING...' : 'SAVE'}
          </button>
          <button className="btn btn-secondary" onClick={onClose}>CANCEL</button>
          <button className="btn btn-secondary" onClick={handleDelete}
            style={{ marginLeft: 'auto', color: 'var(--danger)', borderColor: 'var(--danger)' }}>DELETE</button>
        </div>
      </div>
    </div>
  );
}
