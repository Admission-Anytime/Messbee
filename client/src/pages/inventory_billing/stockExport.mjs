function cell(value) {
  const text = String(value ?? '');
  const safe = typeof value === 'string' && /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function inventoryCsv(products, columns) {
  const header = columns.map(column => column.label);
  const rows = products.map(product => columns.map(column => column.value(product)));
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
}

export function downloadCsv(products, columns) {
  const csv = inventoryCsv(products, columns);
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'inventory-' + new Date().toISOString().slice(0, 10) + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
