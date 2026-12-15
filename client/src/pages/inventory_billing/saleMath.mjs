const money = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function lineAmount({ sellingPrice, quantity, discount = 0, gst = 0 }) {
  const net = Number(sellingPrice) * Number(quantity) - Number(discount);
  return money(net + net * Number(gst) / 100);
}

export function billAmount(cart) {
  return money(cart.reduce((sum, item) => sum + lineAmount(item), 0));
}
