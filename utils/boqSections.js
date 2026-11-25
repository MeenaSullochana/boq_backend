/**
 * For PDF/Excel: if BOQ has no section headers, insert category banners
 * so work appears under its category like the sample sheet.
 */
export function withCategorySections(items = []) {
  if (!items.length) return items;
  if (items.some((i) => i.isSectionHeader)) return items;

  const out = [];
  let lastKey = null;
  items.forEach((item) => {
    const key = String(item.categoryId || item.categoryLabel || '_misc');
    const label = item.categoryLabel || 'Works';
    if (key !== lastKey) {
      out.push({
        isSectionHeader: true,
        specification: label,
        categoryLabel: label,
        categoryId: item.categoryId || '',
      });
      lastKey = key;
    }
    out.push(item);
  });
  return out;
}

/** Append deduction breakdown under the main specification for exports. */
export function specWithDeductions(item = {}) {
  const base = item.specification || '';
  const deductions = item.deductions || [];
  if (!deductions.length) return base;
  const lines = deductions.map((d) => {
    const dims = [
      d.width ? `W ${d.width}` : '',
      d.height ? `H ${d.height}` : '',
      d.depth ? `D ${d.depth}` : '',
    ].filter(Boolean).join(' x ');
    return `Less: ${d.label || 'Deduction'} — nos ${d.nos}${dims ? ` × ${dims}` : ''} = ${d.qty}`;
  });
  const net =
    item.grossQty != null
      ? `Gross ${item.grossQty} → Net ${item.qty}`
      : `Net ${item.qty}`;
  return `${base}\n${lines.join('\n')}\n${net}`;
}
