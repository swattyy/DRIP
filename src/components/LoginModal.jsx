import { useState } from 'react';

export default function LoginModal({ onLogin, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(false);
    try {
      await onLogin(password);
      onClose();
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.3)',
      backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 300,
    }} onClick={onClose}>
      <div style={{
        background: 'var(--bg-primary)', border: '1px solid var(--border)',
        padding: '2.5rem', width: '100%', maxWidth: 360,
      }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{
          fontFamily: 'var(--font-mono)', fontSize: '0.75rem', fontWeight: 800,
          letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '1.5rem',
        }}>
          LOGIN
        </h2>
        <form onSubmit={handleSubmit}>
          <input
            className="input"
            type="password"
            placeholder="PASSWORD"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoFocus
            style={{ marginBottom: '1rem' }}
          />
          {error && (
            <p style={{
              color: 'var(--danger)', fontSize: '0.625rem',
              fontFamily: 'var(--font-mono)', letterSpacing: '0.1em',
              marginBottom: '0.75rem',
            }}>
              WRONG PASSWORD
            </p>
          )}
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-primary" type="submit" disabled={loading || !password}>
              {loading ? 'CHECKING...' : 'LOGIN'}
            </button>
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              CANCEL
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
