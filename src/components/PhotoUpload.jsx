import { useState, useRef, useEffect } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';
import BrandSelect from './BrandSelect';

function BrandLogo({ domain, size = 16 }) {
  const [failed, setFailed] = useState(false);
  if (!domain || failed) return null;
  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=128`}
      alt=""
      onError={() => setFailed(true)}
      style={{ width: size, height: size, objectFit: 'contain', borderRadius: 2 }}
    />
  );
}

function AnalysisCard({ item, onSave }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: item.name || '',
    category: item.category || '',
    subcategory: item.subcategory || '',
    brand: item.brand || '',
    brandDomain: item.brandDomain || '',
    colorName: item.colors?.name || '',
    colorPrimary: item.colors?.primary || '#888888',
    material: item.material || '',
    season: (item.season || []).join(', '),
    style: (item.style || []).join(', '),
  });

  const handleSave = async () => {
    const updates = {
      name: form.name,
      category: form.category,
      subcategory: form.subcategory || null,
      brand: form.brand || null,
      brandDomain: form.brandDomain || null,
      colors: { primary: form.colorPrimary, secondary: item.colors?.secondary || null, name: form.colorName },
      material: form.material || null,
      season: form.season.split(',').map((s) => s.trim()).filter(Boolean),
      style: form.style.split(',').map((s) => s.trim()).filter(Boolean),
    };
    await onSave(item.id, updates);
    setEditing(false);
  };

  const fieldStyle = {
    fontFamily: 'var(--font-mono)', fontSize: '0.6875rem',
    padding: '0.25rem 0.5rem', border: '1px solid var(--border)',
    background: 'var(--bg-primary)', color: 'var(--text-primary)',
    width: '100%', letterSpacing: '0.04em',
  };

  const labelStyle = {
    fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
    fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase',
    color: 'var(--text-muted)', marginBottom: '0.125rem',
  };

  if (editing) {
    return (
      <div style={{ display: 'flex', gap: '1rem', padding: '0.75rem', border: '1px solid var(--border)' }}>
        <img src={photoUrl(item.photo.processed || item.photo.original)} alt={item.name}
          style={{ width: '80px', height: '80px', objectFit: 'contain', flexShrink: 0 }} />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.375rem 0.75rem' }}>
          <div style={{ gridColumn: '1 / -1' }}>
            <div style={labelStyle}>Name</div>
            <input style={fieldStyle} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <div style={labelStyle}>Category</div>
            <select style={fieldStyle} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {['top','bottom','dress','outerwear','shoes','accessory','underwear','swimwear','activewear','other'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <div style={labelStyle}>Subcategory</div>
            <input style={fieldStyle} value={form.subcategory} onChange={(e) => setForm({ ...form, subcategory: e.target.value })} />
          </div>
          <div>
            <div style={labelStyle}>Brand</div>
            <BrandSelect value={form.brand} onChange={(val) => setForm({ ...form, brand: val })} style={fieldStyle} />
          </div>
          <div>
            <div style={labelStyle}>Brand Domain</div>
            <input style={fieldStyle} value={form.brandDomain} placeholder="e.g. nike.com"
              onChange={(e) => setForm({ ...form, brandDomain: e.target.value })} />
          </div>
          <div>
            <div style={labelStyle}>Color</div>
            <div style={{ display: 'flex', gap: '0.25rem' }}>
              <input type="color" value={form.colorPrimary} onChange={(e) => setForm({ ...form, colorPrimary: e.target.value })}
                style={{ width: '28px', height: '24px', border: '1px solid var(--border)', padding: 0, cursor: 'pointer' }} />
              <input style={{ ...fieldStyle, flex: 1 }} value={form.colorName} onChange={(e) => setForm({ ...form, colorName: e.target.value })} />
            </div>
          </div>
          <div>
            <div style={labelStyle}>Material</div>
            <input style={fieldStyle} value={form.material} onChange={(e) => setForm({ ...form, material: e.target.value })} />
          </div>
          <div>
            <div style={labelStyle}>Season</div>
            <input style={fieldStyle} value={form.season} placeholder="spring, summer, fall, winter"
              onChange={(e) => setForm({ ...form, season: e.target.value })} />
          </div>
          <div>
            <div style={labelStyle}>Style</div>
            <input style={fieldStyle} value={form.style} placeholder="casual, work, formal"
              onChange={(e) => setForm({ ...form, style: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
            <button onClick={handleSave} style={{
              fontFamily: 'var(--font-mono)', fontSize: '0.5625rem', fontWeight: 700,
              letterSpacing: '0.12em', textTransform: 'uppercase',
              padding: '0.375rem 1rem', border: '1.5px solid var(--text-primary)',
              background: 'var(--text-primary)', color: 'var(--bg-primary)', cursor: 'pointer',
            }}>SAVE</button>
            <button onClick={() => setEditing(false)} style={{
              fontFamily: 'var(--font-mono)', fontSize: '0.5625rem', fontWeight: 700,
              letterSpacing: '0.12em', textTransform: 'uppercase',
              padding: '0.375rem 1rem', border: '1.5px solid var(--border)',
              background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer',
            }}>CANCEL</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', gap: '1rem', padding: '0.75rem', border: '1px solid var(--border)' }}>
      <img src={photoUrl(item.photo.processed || item.photo.original)} alt={item.name}
        style={{ width: '64px', height: '64px', objectFit: 'contain', flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.375rem',
          marginBottom: '0.25rem',
        }}>
          <BrandLogo domain={item.brandDomain} size={14} />
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: '0.75rem',
            fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
          }}>
            {item.name}
          </span>
        </div>
        <div style={{
          display: 'flex', gap: '0.75rem', flexWrap: 'wrap',
          fontSize: '0.625rem', fontFamily: 'var(--font-mono)',
          letterSpacing: '0.06em', color: 'var(--text-muted)',
          textTransform: 'uppercase',
        }}>
          <span>{item.category}{item.subcategory ? ` / ${item.subcategory}` : ''}</span>
          {item.brand && <span>{item.brand}</span>}
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
            <span style={{
              display: 'inline-block', width: '8px', height: '8px',
              backgroundColor: item.colors?.primary || '#888',
              border: '1px solid var(--border)',
            }} />
            {item.colors?.name}
          </span>
          {item.material && <span>{item.material}</span>}
          <span>{item.season?.join(', ')}</span>
        </div>
      </div>
      <button onClick={() => setEditing(true)} style={{
        fontFamily: 'var(--font-mono)', fontSize: '0.5rem', fontWeight: 700,
        letterSpacing: '0.12em', textTransform: 'uppercase',
        padding: '0.25rem 0.5rem', border: '1px solid var(--border)',
        background: 'transparent', color: 'var(--text-muted)', cursor: 'pointer',
        alignSelf: 'flex-start', flexShrink: 0,
      }}>EDIT</button>
    </div>
  );
}

export default function PhotoUpload() {
  const { addItem, getItem, updateItem, isLoggedIn } = useWardrobe();
  const [dragover, setDragover] = useState(false);
  const [queue, setQueue] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
  const [results, setResults] = useState([]);
  const fileRef = useRef();
  const cameraRef = useRef();

  const handleFiles = async (files) => {
    const images = Array.from(files).filter((f) => {
      if (f.type.startsWith('image/')) return true;
      const ext = f.name.split('.').pop().toLowerCase();
      return ['heic', 'heif'].includes(ext);
    });
    if (images.length === 0) return;

    setQueue(images.map((f) => ({ name: f.name, status: 'pending' })));
    setProcessing(true);
    setDone(false);
    setResults([]);

    const uploaded = [];

    for (let i = 0; i < images.length; i++) {
      setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'uploading' } : q)));
      try {
        const formData = new FormData();
        formData.append('photo', images[i]);
        const item = await addItem(formData);
        uploaded.push({ item, index: i });
        setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'analyzing', itemId: item.id } : q)));
      } catch {
        setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'error' } : q)));
      }
    }

    // Poll for server-side analysis completion (server already analyzes after upload)
    for (const { item } of uploaded) {
      try {
        let analyzed = null;
        for (let attempt = 0; attempt < 30; attempt++) {
          await new Promise((r) => setTimeout(r, 2000));
          const fresh = await getItem(item.id);
          if (fresh && !fresh.processingStatus) {
            analyzed = fresh;
            break;
          }
        }
        if (analyzed) {
          setResults((prev) => [...prev, analyzed]);
          setQueue((prev) => prev.map((q) =>
            q.itemId === item.id ? { ...q, status: 'done', analysis: analyzed } : q
          ));
        } else {
          setQueue((prev) => prev.map((q) =>
            q.itemId === item.id ? { ...q, status: 'done', analysis: null } : q
          ));
        }
      } catch {
        setQueue((prev) => prev.map((q) =>
          q.itemId === item.id ? { ...q, status: 'done', analysis: null } : q
        ));
      }
    }

    setProcessing(false);
    setDone(true);
  };

  const handleEditSave = async (id, updates) => {
    const updated = await updateItem(id, updates);
    setResults((prev) => prev.map((r) => (r.id === id ? { ...r, ...updated } : r)));
  };

  const onDrop = (e) => { e.preventDefault(); setDragover(false); handleFiles(e.dataTransfer.files); };

  const statusLabel = (s) => ({
    pending: 'WAITING',
    uploading: 'UPLOADING',
    analyzing: 'AI ANALYZING',
    done: 'DONE',
    error: 'FAILED',
  }[s] || '');

  const statusColor = (s) => ({
    done: 'var(--text-primary)',
    error: 'var(--danger)',
    analyzing: 'var(--text-primary)',
    uploading: 'var(--text-muted)',
    pending: 'var(--text-muted)',
  }[s] || 'var(--text-muted)');

  if (!isLoggedIn) {
    return (
      <div>
        <div className="page-header">
          <h1>Upload</h1>
          <p className="text-muted">Add clothing photos -- AI auto-analyzes metadata on upload</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          padding: '4rem 2rem', border: '1.5px solid var(--border)' }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 700,
            letterSpacing: '0.15em', textTransform: 'uppercase', marginBottom: '0.75rem' }}>
            LOGIN REQUIRED
          </p>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.625rem',
            letterSpacing: '0.1em', color: 'var(--text-muted)', textAlign: 'center' }}>
            UPLOADING IS RESTRICTED TO THE OWNER
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>Upload</h1>
        <p className="text-muted">Add clothing photos -- AI auto-analyzes metadata on upload</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem', marginBottom: '2rem' }}>
        <div className={`upload-zone ${dragover ? 'dragover' : ''}`}
          onDrop={onDrop}
          onDragOver={(e) => { e.preventDefault(); setDragover(true); }}
          onDragLeave={() => setDragover(false)}
          onClick={() => fileRef.current?.click()}>
          <h3>{dragover ? 'DROP HERE' : 'BROWSE FILES'}</h3>
          <p>Drag & drop or click to browse</p>
          <p style={{ marginTop: '0.25rem', fontSize: '0.625rem', letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
            JPG, PNG, WEBP, HEIC
          </p>
          <input ref={fileRef} type="file" multiple accept="image/*,.heic,.heif" style={{ display: 'none' }}
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
        </div>

        <div className="upload-zone"
          onClick={() => cameraRef.current?.click()}>
          <h3>TAKE PHOTO</h3>
          <p>Open camera to snap a pic</p>
          <p style={{ marginTop: '0.25rem', fontSize: '0.625rem', letterSpacing: '0.1em', color: 'var(--text-muted)' }}>
            OPENS REAR CAMERA ON MOBILE
          </p>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" style={{ display: 'none' }}
            onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
        </div>
      </div>

      {queue.length > 0 && (
        <div style={{ marginTop: '1rem' }}>
          <h3 style={{
            marginBottom: '1rem', fontFamily: 'var(--font-mono)',
            fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase',
          }}>
            {processing ? 'Processing...' : 'Upload Complete'}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.375rem' }}>
            {queue.map((q, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: '0.75rem',
                padding: '0.5rem 0.75rem',
                border: '1px solid var(--border-subtle)',
              }}>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
                  fontWeight: 700, letterSpacing: '0.1em', minWidth: '80px',
                  color: statusColor(q.status),
                }}>
                  {statusLabel(q.status)}
                </span>
                <span style={{ fontSize: '0.75rem', flex: 1, fontFamily: 'var(--font-mono)' }}>
                  {q.analysis ? q.analysis.name : q.name}
                </span>
                {q.analysis && (
                  <span style={{
                    fontSize: '0.5625rem', fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.08em', color: 'var(--text-muted)',
                    textTransform: 'uppercase',
                  }}>
                    {q.analysis.category} / {q.analysis.colors?.name}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {results.length > 0 && done && (
        <div style={{ marginTop: '1.5rem' }}>
          <h3 style={{
            marginBottom: '1rem', fontFamily: 'var(--font-mono)',
            fontSize: '0.6875rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase',
          }}>
            AI Analysis Results
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {results.map((item) => (
              <AnalysisCard key={item.id} item={item} onSave={handleEditSave} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
