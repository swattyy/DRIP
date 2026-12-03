import { useState } from 'react';
import { photoUrl } from '../utils/photoUrl';
import { formatMoney } from '../utils/money';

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

function ProcessingOverlay({ status }) {
  const label = status === 'removing-bg' ? 'REMOVING BG' : status === 'analyzing' ? 'AI ANALYZING' : 'PROCESSING';
  return (
    <div style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'rgba(242, 241, 236, 0.85)',
      zIndex: 5,
    }}>
      <div className="processing-spinner" />
      <span style={{
        fontFamily: 'var(--font-mono)', fontSize: '0.5rem',
        fontWeight: 700, letterSpacing: '0.15em',
        textTransform: 'uppercase', marginTop: '0.5rem',
        color: 'var(--text-muted)',
      }}>
        {label}
      </span>
    </div>
  );
}

export default function ItemCard({ item, onClick, showLogo = false, showPrice = false }) {
  const [imgError, setImgError] = useState(false);
  const photoSrc = item.photo?.thumb || item.photo?.processed || item.photo?.original;
  const isProcessing = !!item.processingStatus;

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
          <img src={photoUrl(photoSrc)} alt={item.name}
            onError={() => setImgError(true)}
            style={{
              maxHeight: '100%', maxWidth: '100%', objectFit: 'contain',
              opacity: isProcessing ? 0.3 : 1,
              transition: 'opacity 0.3s',
            }} />
        ) : (
          <span style={{ fontSize: '2rem', opacity: 0.15 }}>+</span>
        )}
        {isProcessing && <ProcessingOverlay status={item.processingStatus} />}
        {showLogo && item.brandDomain && !isProcessing && (
          <div style={{
            position: 'absolute', top: '0.375rem', right: '0.375rem',
            background: 'var(--bg-primary)', padding: '2px',
            border: '1px solid var(--border-subtle)',
            lineHeight: 0,
          }}>
            <BrandLogo domain={item.brandDomain} size={14} />
          </div>
        )}
        {showPrice && item.estimatedValue && !isProcessing && (
          <div style={{
            position: 'absolute', bottom: '0.375rem', right: '0.375rem',
            background: 'var(--bg-primary)', padding: '1px 4px',
            border: '1px solid var(--border-subtle)',
            fontFamily: 'var(--font-mono)', fontSize: '0.5625rem',
            fontWeight: 700, letterSpacing: '0.04em',
            color: 'var(--text-primary)',
          }}>
            {formatMoney(item.estimatedValue, item.valueMasked)}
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
