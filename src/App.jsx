import { useState } from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import Wardrobe from './components/Wardrobe';
import OutfitBuilder from './components/OutfitBuilder';
import SavedOutfits from './components/SavedOutfits';
import Randomizer from './components/Randomizer';
import PhotoUpload from './components/PhotoUpload';
import Stats from './components/Stats';
import LoginModal from './components/LoginModal';
import Docs from './components/Docs';
import { useWardrobe } from './hooks/useWardrobe';

export default function App() {
  const { login, logout, isLoggedIn } = useWardrobe();
  const [showLogin, setShowLogin] = useState(false);

  return (
    <div className="app">
      <nav className="nav">
        <div className="nav-brand">
          <div className="nav-title-group">
            <span className="nav-title">D.R.I.P.</span>
            <span className="nav-author">Skyler Watson</span>
          </div>
          <NavLink to="/docs" className="nav-docs-btn">DOCS</NavLink>
          <NavLink to="/upload" className="nav-add-btn">+ ADD</NavLink>
          <span className="nav-subtitle">Digital Registry of Items & Pairings</span>
        </div>
        <div className="nav-links">
          <NavLink to="/" end>Wardrobe</NavLink>
          <NavLink to="/builder">Builder</NavLink>
          <NavLink to="/outfits">Outfits</NavLink>
          <NavLink to="/randomize">Randomize</NavLink>
          <NavLink to="/stats">Stats</NavLink>
          <NavLink to="/upload">Add</NavLink>
          <NavLink to="/docs" className="nav-docs-link">Docs</NavLink>
          {isLoggedIn ? (
            <button onClick={logout} style={{
              padding: '0.375rem 0.75rem', fontSize: '0.6875rem', fontWeight: 600,
              letterSpacing: '0.1em', fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)', textTransform: 'uppercase',
            }}>Logout</button>
          ) : (
            <button onClick={() => setShowLogin(true)} style={{
              padding: '0.375rem 0.75rem', fontSize: '0.6875rem', fontWeight: 600,
              letterSpacing: '0.1em', fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)', textTransform: 'uppercase',
            }}>Login</button>
          )}
        </div>
      </nav>

      <main className="main">
        <Routes>
          <Route path="/" element={<Wardrobe />} />
          <Route path="/builder" element={<OutfitBuilder />} />
          <Route path="/outfits" element={<SavedOutfits />} />
          <Route path="/randomize" element={<Randomizer />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/upload" element={<PhotoUpload />} />
          <Route path="/docs" element={<Docs />} />
        </Routes>
      </main>

      {showLogin && (
        <LoginModal onLogin={login} onClose={() => setShowLogin(false)} />
      )}
    </div>
  );
}
