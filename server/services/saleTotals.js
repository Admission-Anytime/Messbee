const money = value => Math.round((value + Number.EPSILON) * 100) / 100;

function numeric(value, field) {
  const number = Number(value);
  if (!['string', 'number'].includes(typeof value) || String(value).trim() === '' ||
      !Number.isFinite(number) || number < 0) throw new Error('Invalid ' + field);
  return number;
}

function calculateSale(body) {
  if (!Array.isArray(body.products) || !body.products.length) throw new Error('Add a sale item');
  const products = body.products.map(item => {
    const quantity = numeric(item.quantity, 'quantity');
    const sellingPrice = numeric(item.sellingPrice, 'selling price');
    const discount = numeric(item.discount ?? 0, 'discount');
    const gst = numeric(item.gst ?? 0, 'GST');
    const net = sellingPrice * quantity - discount;
    if (quantity < 1 || net < 0 || gst > 100) throw new Error('Check quantity, discount and GST');
    const total = money(net + net * gst / 100);
    return { product: item.product, quantity, sellingPrice, discount, gst, total };
  });
  const grandTotal = money(products.reduce((sum, item) => sum + item.total, 0));
  const paidAmount = money(numeric(body.paidAmount ?? 0, 'paid amount'));
  if (body.grandTotal != null && money(numeric(body.grandTotal, 'invoice total')) !== grandTotal) {
    throw new Error('Bill total differs from calculated lines. Review quantities, prices and discounts.');
  }
  return { products, grandTotal, paidAmount };
}

module.exports = { calculateSale };
