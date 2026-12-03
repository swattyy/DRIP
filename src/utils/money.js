// Prices are only fully shown to the logged-in owner. Visitors get values rounded down to the leading
// digit from the server (valueMasked: true), and see just that first digit: $6,000 -> "$6,•••".
export function formatMoney(value, masked = false) {
  const s = Math.round(Number(value) || 0).toLocaleString('en-US');
  if (!masked) return `$${s}`;
  let first = true;
  const hidden = s.replace(/\d/g, (d) => {
    if (first) {
      first = false;
      return d;
    }
    return '•';
  });
  return `$${hidden}`;
}

export const anyMasked = (items) => items.some((i) => i.valueMasked);
