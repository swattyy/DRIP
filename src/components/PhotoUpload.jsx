import { useState, useRef } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';

export default function PhotoUpload() {
  const { addItem } = useWardrobe();
  const [dragover, setDragover] = useState(false);
  const [queue, setQueue] = useState([]);
  const [processing, setProcessing] = useState(false);
  const [done, setDone] = useState(false);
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

    for (let i = 0; i < images.length; i++) {
      setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'uploading' } : q)));

      try {
        const formData = new FormData();
        formData.append('photo', images[i]);
        await addItem(formData);
        setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'done' } : q)));
      } catch {
        setQueue((prev) => prev.map((q, idx) => (idx === i ? { ...q, status: 'error' } : q)));
      }
    }

    setProcessing(false);
    setDone(true);
  };

  const onDrop = (e) => { e.preventDefault(); setDragover(false); handleFiles(e.dataTransfer.files); };

  const statusLabel = (s) => ({ pending: 'WAITING', uploading: 'UPLOADING', done: 'DONE', error: 'FAILED' }[s] || '');

  return (
    <div>
      <div className="page-header">
        <h1>Upload</h1>
        <p className="text-muted">Add clothing photos — Claude Code will analyze them for metadata</p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem', marginBottom: '2rem' }}>
        {/* Browse / drag & drop zone */}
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

        {/* Camera capture zone */}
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
            {processing ? 'Uploading...' : 'Upload Complete'}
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
                  fontWeight: 700, letterSpacing: '0.1em',
                  color: q.status === 'done' ? 'var(--text-primary)' : q.status === 'error' ? 'var(--danger)' : 'var(--text-muted)',
                }}>
                  {statusLabel(q.status)}
                </span>
                <span style={{ fontSize: '0.75rem', flex: 1, fontFamily: 'var(--font-mono)' }}>{q.name}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {done && (
        <div style={{
          marginTop: '1.5rem', padding: '1rem',
          border: '1.5px solid var(--border)',
        }}>
          <p style={{
            fontFamily: 'var(--font-mono)', fontSize: '0.6875rem',
            fontWeight: 700, letterSpacing: '0.12em',
            textTransform: 'uppercase', marginBottom: '0.375rem',
          }}>
            Photos uploaded — saved as "Unanalyzed"
          </p>
          <p className="text-muted" style={{ fontSize: '0.75rem' }}>
            Ask Claude Code: "Analyze my wardrobe photos and fill in the metadata"
          </p>
        </div>
      )}
    </div>
  );
}
