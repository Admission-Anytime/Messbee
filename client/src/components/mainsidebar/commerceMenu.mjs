// Keep individual routes searchable and permission-filtered before rendering the groups.
const groups = [
  ['Overview', 'pie-chart', [
    ['Inventory dashboard', 'inventory/logs', 'activity', 'stock logs adjustment low stock']
  ]],
  ['Inventory', 'package', [
    ['Inventory Master', 'inventory/products', 'box', 'products items stock summary commerce inventory'],
    ['Categories', 'inventory/categories', 'layers'],
    ['Warehouses', 'inventory/warehouses', 'map-pin'],
    ['Batches & Expiry', 'inventory/batches', 'calendar'],
    ['Stock Transfers', 'inventory/transfers', 'repeat'],
    ['Stock Count', 'inventory/counts', 'clipboard']
  ]],
  ['Purchases', 'shopping-bag', [
    ['Suppliers', 'purchase/suppliers', 'truck'],
    ['Purchase Workflow', 'purchase/workflow', 'clipboard', 'orders receipts returns'],
    ['Purchase Bills', 'purchase/bills', 'file-plus']
  ]],
  ['Sales', 'shopping-cart', [
    ['Customers', 'sales/customers', 'users'],
    ['Sales Workflow', 'sales/workflow', 'clipboard', 'orders delivery challan returns'],
    ['POS', 'sales/pos', 'shopping-cart', 'point of sale'],
    ['Sales Bills', 'sales/invoices', 'file-text', 'invoices']
  ]],
  ['E-Commerce', 'globe', [
    ['WhatsApp Catalog', 'commerce/products', 'message-circle', 'shop products meta'],
    ['Payment List', 'commerce/payments', 'dollar-sign']
  ]],
  ['Reports & Settings', 'bar-chart-2', [
    ['Sales Report', 'billing/reports/sales', 'trending-up'],
    ['Purchase Report', 'billing/reports/purchase', 'trending-down'],
    ['Inventory Report', 'billing/reports/inventory', 'bar-chart-2'],
    ['GST Report', 'billing/reports/gst', 'percent'],
    ['Billing Settings', 'billing/settings', 'credit-card'],
    ['Accounting', 'accounting', 'book-open']
  ]]
];

export const commerceLinks = groups.flatMap(([group, symbol, entries]) =>
  entries.map(([title, path, icon, keywords = '']) => ({
    title, path: '/admin/' + path, icon: 'feather:' + icon,
    group, groupIcon: 'feather:' + symbol, keywords
  }))
);

export function matchesMenuLink(link, query) {
  return [link.title, link.group, link.keywords].some(text => text?.toLowerCase().includes(query));
}

export function commercePath(path) {
  return path === '/admin/commerce/inventory' ? '/admin/inventory/products' : path;
}
