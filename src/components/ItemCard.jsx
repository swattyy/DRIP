import { useState } from 'react';

export default function ItemCard({ item, onClick, compact = false }) {
  const [imgError, setImgError] = useState(false);
  const photoSrc = item.photo?.processed || item.photo?.original;

  return (
    <div className="card item-card" onClick={() => onClick?.(item)}
      style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <div style={{
        aspectRatio: compact ? '1' : '1',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden', padding: '0.5rem',
      }}>
        {photoSrc && !imgError ? (
          <img src={`/${photoSrc}`} alt={item.name}
            onError={() => setImgError(true)}
            style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }} />
        ) : (
          <span style={{ fontSize: '2rem', opacity: 0.15 }}>+</span>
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
