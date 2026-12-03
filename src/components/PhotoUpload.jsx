import { useState, useRef, useEffect } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';
import { photoUrl } from '../utils/photoUrl';
import BrandSelect from './BrandSelect';
import GuidedCapture, { cameraAvailable } from './GuidedCapture';

const CATEGORIES = ['top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'underwear', 'swimwear', 'activewear', 'other'];
const UPLOAD_CONCURRENCY = 2;
const GIVE_UP_MS = 10 * 60 * 1000;

const newId = () => (window.crypto?.randomUUID ? window.crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const isImage = (f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name);

// Phone photos are big (4000px+, 3-8 MB). Shrink to 2400px JPEG before uploading so a batch goes up
// quickly on mobile data; the server's cutout works at 3000px max anyway. If the browser can't decode
// the file (e.g. HEIC outside Safari), upload it as is and let the server convert it.
async function prepareImage(file) {
  const heic = /\.(heic|heif)$/i.test(file.name) || /heic|heif/i.test(file.type);
  if (!heic && file.size < 2.5 * 1024 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'photo'}.jpg`, { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

function statusText(entry) {
  if (entry.status === 'queued') return 'Waiting';
  if (entry.status === 'uploading') return 'Uploading';
  if (entry.status === 'error') return entry.error || 'Failed';
  if (entry.status === 'processing') {
    const s = entry.item?.processingStatus;
    return s === 'removing-bg' ? 'Removing background' : s === 'analyzing' ? 'Identifying' : 'Processing';
  }
  return null;
}

function EditForm({ item, onSave, onCancel, onDelete }) {
  const [form, setForm] = useState({
    name: item.name || '',
    category: item.category || 'other',
    subcategory: item.subcategory || '',
    brand: item.brand || '',
    colorName: item.colors?.name || '',
    colorPrimary: item.colors?.primary || '#888888',
    material: item.material || '',
    estimatedValue: item.estimatedValue ?? '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target ? e.target.value : e });

  const save = async () => {
    setSaving(true);
    try {
      await onSave({
        name: form.name,
        category: form.category,
        subcategory: form.subcategory || null,
        brand: form.brand || null,
        colors: { primary: form.colorPrimary, secondary: item.colors?.secondary || null, name: form.colorName },
        material: form.material || null,
        estimatedValue: form.estimatedValue === '' ? null : Number(form.estimatedValue),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="upload-edit">
      <label className="upload-field upload-field-wide">
        <span>Name</span>
        <input value={form.name} onChange={set('name')} />
      </label>
      <label className="upload-field">
        <span>Category</span>
        <select value={form.category} onChange={set('category')}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label className="upload-field">
        <span>Type</span>
        <input value={form.subcategory} onChange={set('subcategory')} placeholder="t-shirt, jeans…" />
      </label>
      <label className="upload-field">
        <span>Brand</span>
        <BrandSelect value={form.brand} onChange={set('brand')} />
      </label>
      <label className="upload-field">
        <span>Value ($)</span>
        <input type="number" inputMode="decimal" value={form.estimatedValue} onChange={set('estimatedValue')} />
      </label>
      <label className="upload-field">
        <span>Color</span>
        <div className="upload-color">
          <input type="color" value={form.colorPrimary} onChange={set('colorPrimary')} />
          <input value={form.colorName} onChange={set('colorName')} />
        </div>
      </label>
      <label className="upload-field">
        <span>Material</span>
        <input value={form.material} onChange={set('material')} />
      </label>
      <div className="upload-edit-actions">
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'SAVING…' : 'SAVE'}</button>
        <button className="btn btn-secondary" onClick={onCancel}>CANCEL</button>
        <button className="upload-delete" onClick={onDelete}>DELETE</button>
      </div>
    </div>
  );
}

function EntryCard({ entry, onSave, onDelete }) {
  const [editing, setEditing] = useState(false);
  const item = entry.item;
  const thumb = item?.photo?.thumb || item?.photo?.processed;
  const src = entry.status === 'done' && thumb ? photoUrl(thumb) : entry.preview;
  const busy = entry.status !== 'done' && entry.status !== 'error';
  const status = statusText(entry);

  return (
    <div className={`upload-entry${entry.status === 'error' ? ' error' : ''}`}>
      <div className="upload-entry-row">
        <div className="upload-entry-img">
          {src && <img src={src} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
          {busy && <div className="processing-spinner upload-entry-spinner" />}
        </div>
        <div className="upload-entry-body">
          {status ? (
            <>
              <div className="upload-entry-status">{status}</div>
              <div className="upload-entry-meta">
                {[item?.name && item.name !== 'Unanalyzed Item' ? item.name : entry.typeLabel, entry.hasTag ? '+ tag photo' : null].filter(Boolean).join(' · ')}
              </div>
            </>
          ) : (
            <>
              <div className="upload-entry-name">{item?.name}</div>
              <div className="upload-entry-meta">
                {[item?.category, item?.brand, item?.estimatedValue ? `$${item.estimatedValue}` : null, entry.hasTag ? 'tag read' : null].filter(Boolean).join(' · ')}
              </div>
            </>
          )}
        </div>
        {entry.status === 'done' && item && !editing && (
          <button className="upload-entry-edit" onClick={() => setEditing(true)}>EDIT</button>
        )}
      </div>
      {editing && item && (
        <EditForm item={item}
          onSave={async (updates) => { await onSave(entry, updates); setEditing(false); }}
          onCancel={() => setEditing(false)}
          onDelete={() => onDelete(entry)} />
      )}
    </div>
  );
}

function InlineLogin({ login }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      await login(password);
      window.location.reload();
    } catch (err) {
      setError(err.message || 'Wrong password');
    }
  };
  return (
    <form className="upload-login" onSubmit={submit}>
      <p className="upload-login-title">LOG IN TO ADD CLOTHES</p>
      <input className="input" type="password" autoComplete="current-password" placeholder="Password"
        value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn btn-primary" type="submit">LOG IN</button>
      {error && <p className="form-note">{error}</p>}
    </form>
  );
}

export default function PhotoUpload() {
  const { addItem, getItem, updateItem, deleteItem, isLoggedIn, login } = useWardrobe();
  const [entries, setEntries] = useState([]); // newest first
  const [dragover, setDragover] = useState(false);
  const [showCapture, setShowCapture] = useState(false);
  const queue = useRef([]);
  const active = useRef(0);
  const fileRef = useRef();
  const cameraRef = useRef();

  const patch = (id, changes) => setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...changes } : e)));

  const pump = () => {
    while (active.current < UPLOAD_CONCURRENCY && queue.current.length) {
      const job = queue.current.shift();
      active.current++;
      (async () => {
        try {
          patch(job.id, { status: 'uploading' });
          const file = await prepareImage(job.file);
          const formData = new FormData();
          formData.append('photo', file, file.name);
          if (job.tag) {
            const tagFile = await prepareImage(job.tag);
            formData.append('tag', tagFile, tagFile.name);
          }
          if (job.type) {
            if (job.type.category) formData.append('category', job.type.category);
            if (job.type.subcategory) formData.append('subcategory', job.type.subcategory);
            formData.append('typeLabel', job.type.label);
          }
          const item = await addItem(formData);
          patch(job.id, { status: 'processing', item, since: Date.now() });
        } catch (err) {
          patch(job.id, { status: 'error', error: err.message === 'AUTH_REQUIRED' ? 'Log in again' : 'Upload failed' });
        } finally {
          active.current--;
          pump();
        }
      })();
    }
  };

  const handleFiles = (fileList) => {
    const images = Array.from(fileList || []).filter(isImage);
    if (!images.length) return;
    const jobs = images.map((file) => ({ id: newId(), file }));
    setEntries((prev) => [
      ...jobs.map((j) => ({ id: j.id, status: 'queued', preview: URL.createObjectURL(j.file) })).reverse(),
      ...prev,
    ]);
    queue.current.push(...jobs);
    pump();
  };

  const handleCaptured = ({ photo, tag, type }) => {
    const id = newId();
    const job = {
      id,
      file: new File([photo], 'photo.jpg', { type: 'image/jpeg' }),
      tag: tag ? new File([tag], 'tag.jpg', { type: 'image/jpeg' }) : null,
      type,
    };
    setEntries((prev) => [{ id, status: 'queued', preview: URL.createObjectURL(photo), typeLabel: type.label, hasTag: !!tag }, ...prev]);
    queue.current.push(job);
    pump();
  };

  // In-app guided camera where supported (https + camera API); otherwise the phone's own camera app.
  const openCamera = () => {
    if (cameraAvailable()) setShowCapture(true);
    else cameraRef.current?.click();
  };

  // Poll items still being processed on the server (cutout, then AI) until they finish.
  useEffect(() => {
    const pending = entries.filter((e) => e.status === 'processing');
    if (!pending.length) return undefined;
    const timer = setTimeout(async () => {
      for (const e of pending) {
        const fresh = await getItem(e.item.id).catch(() => null);
        if (fresh && !fresh.processingStatus) patch(e.id, { status: 'done', item: fresh });
        else if (fresh) patch(e.id, { item: fresh });
        else if (Date.now() - e.since > GIVE_UP_MS) patch(e.id, { status: 'done' });
      }
    }, 3000);
    return () => clearTimeout(timer);
  }, [entries]); // eslint-disable-line react-hooks/exhaustive-deps

  // Free the local previews when leaving the page.
  useEffect(() => () => entries.forEach((e) => e.preview && URL.revokeObjectURL(e.preview)), []); // eslint-disable-line

  const handleSave = async (entry, updates) => {
    const updated = await updateItem(entry.item.id, updates);
    patch(entry.id, { item: updated });
  };

  const handleDelete = async (entry) => {
    if (!window.confirm(`Delete "${entry.item?.name || 'this item'}"? This can't be undone.`)) return;
    await deleteItem(entry.item.id);
    setEntries((prev) => prev.filter((e) => e.id !== entry.id));
  };

  const working = entries.filter((e) => e.status !== 'done' && e.status !== 'error').length;
  const added = entries.filter((e) => e.status === 'done').length;

  const pickers = (
    <>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
      <input ref={fileRef} type="file" multiple accept="image/*,.heic,.heif" hidden
        onChange={(e) => { handleFiles(e.target.files); e.target.value = ''; }} />
    </>
  );

  return (
    <div className="upload-page">
      <div className="page-header">
        <h1>Add Clothes</h1>
        <p className="text-muted">Snap a piece, keep going: each photo uploads straight away, then gets its background removed and identified.</p>
      </div>

      {!isLoggedIn ? (
        <InlineLogin login={login} />
      ) : (
        <>
          {pickers}
          <div className="upload-actions">
            <button className="upload-camera" onClick={openCamera}>
              <span className="upload-camera-title">TAKE PHOTO</span>
              <span className="upload-camera-hint">Pick the type, line it up in the outline, then snap the tag</span>
            </button>
            <div className={`upload-zone upload-library ${dragover ? 'dragover' : ''}`}
              onClick={() => fileRef.current?.click()}
              onDrop={(e) => { e.preventDefault(); setDragover(false); handleFiles(e.dataTransfer.files); }}
              onDragOver={(e) => { e.preventDefault(); setDragover(true); }}
              onDragLeave={() => setDragover(false)}>
              <h3>{dragover ? 'DROP HERE' : 'CHOOSE PHOTOS'}</h3>
              <p>Pick several from your library (or drag them here)</p>
            </div>
          </div>

          {entries.length > 0 && (
            <>
              <div className="upload-summary">
                <span>{added} added</span>
                {working > 0 && <span>{working} in progress</span>}
              </div>
              <div className="upload-list">
                {entries.map((entry) => (
                  <EntryCard key={entry.id} entry={entry} onSave={handleSave} onDelete={handleDelete} />
                ))}
              </div>
              <button className="upload-fab" onClick={openCamera} aria-label="Take another photo">
                + PHOTO
              </button>
            </>
          )}
        </>
      )}

      {showCapture && (
        <GuidedCapture
          onCapture={handleCaptured}
          onClose={() => setShowCapture(false)}
          onUsePhoneCamera={() => { setShowCapture(false); cameraRef.current?.click(); }} />
      )}
    </div>
  );
}
