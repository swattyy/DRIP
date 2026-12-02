import { useState, useEffect, useCallback } from 'react';

const API = '/api';

// The session itself is an HttpOnly cookie set by the server. This flag only drives the UI.
const SESSION_FLAG = 'drip_logged_in';
localStorage.removeItem('drip_token'); // old base64-password token, no longer used

function hasSessionFlag() {
  return localStorage.getItem(SESSION_FLAG) === '1';
}

function authHeaders(extra = {}) {
  return { ...extra };
}

function authFailed() {
  localStorage.removeItem(SESSION_FLAG);
  return new Error('AUTH_REQUIRED');
}

// Re-sync the flag with the server once per page load (cookie may have expired).
fetch('/api/session').then((r) => r.json()).then(({ loggedIn }) => {
  if (loggedIn) localStorage.setItem(SESSION_FLAG, '1'); else localStorage.removeItem(SESSION_FLAG);
}).catch(() => {});

export function useWardrobe() {
  const [items, setItems] = useState([]);
  const [outfits, setOutfits] = useState([]);
  const [presets, setPresets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchWardrobe = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch(`${API}/wardrobe`);
      if (!res.ok) throw new Error('Failed to fetch wardrobe');
      const data = await res.json();
      setItems(data.items || []);
      setOutfits(data.outfits || []);
      setPresets(data.presets || []);
    } catch (err) {
      setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const silentRefresh = useCallback(() => fetchWardrobe(true), [fetchWardrobe]);

  useEffect(() => { fetchWardrobe(); }, [fetchWardrobe]);

  const addItem = async (formData) => {
    const res = await fetch(`${API}/items`, {
      method: 'POST', body: formData,
      headers: authHeaders(),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) throw new Error('Failed to add item');
    const item = await res.json();
    setItems((prev) => [...prev, item]);
    return item;
  };

  const updateItem = async (id, updates) => {
    const res = await fetch(`${API}/items/${id}`, {
      method: 'PUT',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(updates),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) throw new Error('Failed to update item');
    const updated = await res.json();
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    return updated;
  };

  const deleteItem = async (id) => {
    const res = await fetch(`${API}/items/${id}`, {
      method: 'DELETE', headers: authHeaders(),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) throw new Error('Failed to delete item');
    setItems((prev) => prev.filter((i) => i.id !== id));
  };

  const saveOutfit = async (outfit) => {
    const res = await fetch(`${API}/outfits`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(outfit),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) throw new Error('Failed to save outfit');
    const saved = await res.json();
    setOutfits((prev) => [...prev, saved]);
    return saved;
  };

  const deleteOutfit = async (id) => {
    const res = await fetch(`${API}/outfits/${id}`, {
      method: 'DELETE', headers: authHeaders(),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) throw new Error('Failed to delete outfit');
    setOutfits((prev) => prev.filter((o) => o.id !== id));
  };

  const getItem = async (id) => {
    const res = await fetch(`${API}/items/${id}`);
    if (!res.ok) return null;
    return res.json();
  };

  const analyzeItem = async (id) => {
    const res = await fetch(`${API}/analyze/${id}`, {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.status === 401) throw authFailed();
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Analysis failed');
    }
    const updated = await res.json();
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    return updated;
  };

  const estimateValue = async (id) => {
    const res = await fetch(`${API}/estimate-value/${id}`, {
      method: 'POST',
      headers: authHeaders(),
    });
    if (!res.ok) return null;
    const updated = await res.json();
    setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    return updated;
  };

  const randomizeOutfit = async (filters = {}) => {
    const res = await fetch(`${API}/randomize`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(filters),
    });
    if (!res.ok) throw new Error('Failed to randomize');
    return res.json();
  };

  const login = async (password) => {
    const res = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.status === 429) throw new Error('Too many attempts, try again later');
    if (!res.ok) throw new Error('Wrong password');
    localStorage.setItem(SESSION_FLAG, '1');
    return true;
  };

  const logout = async () => {
    await fetch(`${API}/logout`, { method: 'POST' }).catch(() => {});
    localStorage.removeItem(SESSION_FLAG);
    window.location.reload();
  };

  const isLoggedIn = hasSessionFlag();

  const categories = [...new Set(items.map((i) => i.category))].sort();
  const colors = [...new Set(items.map((i) => i.colors?.name).filter(Boolean))].sort();

  return {
    items, outfits, presets, categories, colors,
    loading, error,
    refresh: fetchWardrobe, silentRefresh,
    addItem, updateItem, deleteItem, getItem, analyzeItem, estimateValue,
    saveOutfit, deleteOutfit,
    randomizeOutfit,
    login, logout, isLoggedIn,
  };
}
