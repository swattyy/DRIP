import { Routes, Route, NavLink } from 'react-router-dom';
import Wardrobe from './components/Wardrobe';
import OutfitBuilder from './components/OutfitBuilder';
import SavedOutfits from './components/SavedOutfits';
import Randomizer from './components/Randomizer';
import PhotoUpload from './components/PhotoUpload';

export default function App() {
  return (
    <div className="app">
      <nav className="nav">
        <div className="nav-brand">
          <span className="nav-title">D.R.I.P.</span>
          <span className="nav-subtitle">Digital Registry of Items & Pairings</span>
        </div>
        <div className="nav-links">
          <NavLink to="/" end>Wardrobe</NavLink>
          <NavLink to="/upload">Upload</NavLink>
          <NavLink to="/builder">Builder</NavLink>
          <NavLink to="/outfits">Outfits</NavLink>
          <NavLink to="/randomize">Randomize</NavLink>
        </div>
      </nav>

      <main className="main">
        <Routes>
          <Route path="/" element={<Wardrobe />} />
          <Route path="/upload" element={<PhotoUpload />} />
          <Route path="/builder" element={<OutfitBuilder />} />
          <Route path="/outfits" element={<SavedOutfits />} />
          <Route path="/randomize" element={<Randomizer />} />
        </Routes>
      </main>
    </div>
  );
}
