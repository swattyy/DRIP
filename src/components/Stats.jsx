import { useMemo } from 'react';
import { useWardrobe } from '../hooks/useWardrobe';

function StatNumber({ label, value, sub }) {
  return (
    <div className="stat-number">
      <div className="stat-number-value">{value}</div>
      <div className="stat-number-label">{label}</div>
      {sub && <div className="stat-number-sub">{sub}</div>}
    </div>
  );
}

function HBar({ label, value, max, count, suffix = '' }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return (
    <div className="hbar-row">
      <div className="hbar-label">{label}</div>
      <div className="hbar-track">
        <div className="hbar-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="hbar-value">{count ?? value}{suffix}</div>
    </div>
  );
}

function RankList({ title, entries }) {
  if (!entries.length) return null;
  return (
    <div className="stat-card">
      <div className="stat-card-header">{title}</div>
      <div className="rank-list">
        {entries.map((e, i) => (
          <div key={e.label} className="rank-item">
            <span className="rank-pos">{String(i + 1).padStart(2, '0')}</span>
            <span className="rank-label">{e.label}</span>
            <span className="rank-bar-wrap">
              <span className="rank-bar" style={{ width: `${(e.value / entries[0].value) * 100}%` }} />
            </span>
            <span className="rank-value">{e.display || e.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Stats() {
  const { items, outfits } = useWardrobe();

  const stats = useMemo(() => {
    const totalValue = items.reduce((sum, i) => sum + (parseFloat(i.estimatedValue) || 0), 0);

    // Category counts
    const catMap = {};
    items.forEach((i) => {
      const cat = i.category || 'other';
      catMap[cat] = (catMap[cat] || 0) + 1;
    });
    const categories = Object.entries(catMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
    const maxCatCount = Math.max(...categories.map((c) => c.count), 1);

    // Value by category
    const valMap = {};
    items.forEach((i) => {
      const cat = i.category || 'other';
      valMap[cat] = (valMap[cat] || 0) + (parseFloat(i.estimatedValue) || 0);
    });
    const valueByCategory = Object.entries(valMap)
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);
    const maxCatValue = Math.max(...valueByCategory.map((c) => c.value), 1);

    // Color distribution
    const colorMap = {};
    items.forEach((i) => {
      const color = i.colors?.name || i.colors?.primary;
      if (color) colorMap[color] = (colorMap[color] || 0) + 1;
    });
    const colors = Object.entries(colorMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    const maxColorCount = Math.max(...colors.map((c) => c.count), 1);

    // Brand breakdown
    const brandMap = {};
    items.forEach((i) => {
      if (i.brand) brandMap[i.brand] = (brandMap[i.brand] || 0) + 1;
    });
    const brands = Object.entries(brandMap)
      .map(([name, count]) => ({ label: name, value: count }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    // Most used items in outfits
    const usageMap = {};
    outfits.forEach((o) => {
      if (!o.slots) return;
      Object.values(o.slots).forEach((id) => {
        if (id) usageMap[id] = (usageMap[id] || 0) + 1;
      });
    });
    const mostUsed = Object.entries(usageMap)
      .map(([id, count]) => {
        const item = items.find((i) => i.id === id);
        return item ? { label: item.name, value: count, display: `${count} fit${count > 1 ? 's' : ''}` } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);

    // Averages
    const avgValue = items.length > 0 ? totalValue / items.length : 0;
    const highestItem = items.reduce((best, i) => {
      const val = parseFloat(i.estimatedValue) || 0;
      return val > (parseFloat(best?.estimatedValue) || 0) ? i : best;
    }, items[0]);

    return {
      totalValue, categories, maxCatCount, colors, maxColorCount,
      brands, mostUsed, valueByCategory, maxCatValue,
      avgValue, highestItem,
    };
  }, [items, outfits]);

  return (
    <div>
      <div className="page-header">
        <h1>Stats</h1>
        <p className="text-muted">Wardrobe analytics</p>
      </div>

      {/* Hero numbers */}
      <div className="stat-hero-row">
        <StatNumber label="TOTAL PIECES" value={items.length} />
        <StatNumber label="CLOSET VALUE" value={`$${stats.totalValue.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`} />
        <StatNumber label="AVG / PIECE" value={`$${Math.round(stats.avgValue).toLocaleString()}`} />
        <StatNumber label="OUTFITS SAVED" value={outfits.length} />
        {stats.highestItem && (
          <StatNumber label="HIGHEST VALUE" value={`$${Math.round(parseFloat(stats.highestItem.estimatedValue) || 0).toLocaleString()}`}
            sub={stats.highestItem.name} />
        )}
      </div>

      <div className="stat-grid">
        {/* Category breakdown */}
        <div className="stat-card">
          <div className="stat-card-header">BY CATEGORY</div>
          <div className="hbar-list">
            {stats.categories.map((c) => (
              <HBar key={c.name} label={c.name} value={c.count} max={stats.maxCatCount} count={c.count} />
            ))}
          </div>
        </div>

        {/* Value by category */}
        <div className="stat-card">
          <div className="stat-card-header">VALUE BY CATEGORY</div>
          <div className="hbar-list">
            {stats.valueByCategory.map((c) => (
              <HBar key={c.name} label={c.name} value={c.value} max={stats.maxCatValue}
                count={`$${c.value.toLocaleString()}`} />
            ))}
          </div>
        </div>

        {/* Color distribution */}
        <div className="stat-card">
          <div className="stat-card-header">TOP COLORS</div>
          <div className="hbar-list">
            {stats.colors.map((c) => (
              <HBar key={c.name} label={c.name} value={c.count} max={stats.maxColorCount} count={c.count} />
            ))}
          </div>
        </div>

        {/* Most used in outfits */}
        <RankList title="MOST STYLED" entries={stats.mostUsed} />

        {/* Top brands */}
        <RankList title="TOP BRANDS" entries={stats.brands} />
      </div>
    </div>
  );
}
