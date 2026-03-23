import { useState } from 'react';

function BrandLogo({ domain, size = 14 }) {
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

export default function ItemCard({ item, onClick, compact = false }) {
  const [imgError, setImgError] = useState(false);
  const photoSrc = item.photo?.processed || item.photo?.original;

  return (
    <div className="card item-card" onClick={() => onClick?.(item)}
      style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <div style={{
        aspectRatio: '1',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden', padding: '0.5rem',
        position: 'relative',
      }}>
        {photoSrc && !imgError ? (
          <img src={`/${photoSrc}`} alt={item.name}
            onError={() => setImgError(true)}
            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
        ) : (
          <span style={{ fontSize: '2rem', opacity: 0.15 }}>+</span>
        )}
        {item.brandDomain && (
          <div style={{
            position: 'absolute', top: '0.375rem', right: '0.375rem',
            background: 'var(--bg-primary)', padding: '2px',
            border: '1px solid var(--border-subtle)',
            lineHeight: 0,
          }}>
            <BrandLogo domain={item.brandDomain} size={14} />
          </div>
        )}
      </div>
      <div style={{ padding: '0.5rem 0 0 0', textAlign: 'center' }}>
        <div style={{
          fontFamily: 'var(--font-mono)', fontWeight: 700,
          fontSize: '0.6875rem', letterSpacing: '0.08em',
          textTransform: 'uppercase',
        }}>
          {item.name || 'UNANALYZED'}
        </div>
      </div>
    </div>
  );
}
