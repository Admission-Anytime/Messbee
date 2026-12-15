// Avoid rounding a full pack up again due to e.g. 0.1 + 0.2 in binary.
const precise = n => Number(n.toPrecision(14));
const filled = n => n != null && n !== '' && Number.isFinite(+n) && +n >= 0;

export function suggestedMinimum({ dailyUsage, leadTimeDays, safetyStock }) {
  if (!filled(dailyUsage) || !filled(leadTimeDays)) return null;
  const level = precise(+dailyUsage * +leadTimeDays + (+safetyStock || 0));
  return Number.isFinite(level) && level >= 0 ? level : null;
}

export function reorderQuantity(product) {
  const { currentStock, minimumStock, goal, minimumOrderQty, packSize } = product;
  const onHand = Number(currentStock) || 0;
  const min = Number(minimumStock) || 0;
  if (onHand > min) return 0;
  const target = Math.max(min, Number(goal) || 0);
  const needed = Math.max(target - onHand, Number(minimumOrderQty) || 0);
  // Without a shortfall or an ordering rule, let the buyer enter the quantity.
  if (!(packSize > 0)) return precise(needed);
  return precise(Math.max(1, Math.ceil(precise(needed / packSize))) * packSize);
}

export function reorderLine(product) {
  const quantity = reorderQuantity(product);
  const purchasePrice = product.purchasePrice || 0;
  const gst = product.gstPercentage ?? 0;
  return {
    product: product._id, name: product.name, quantity: quantity || '', purchasePrice, discount: 0, gst,
    total: purchasePrice * quantity * (1 + gst / 100)
  };
}

export function commonSupplier(items, suppliers) {
  const id = items[0]?.preferredSupplier;
  return id && items.every(p => p.preferredSupplier === id) && suppliers.some(s => s._id === id) ? id : '';
}
