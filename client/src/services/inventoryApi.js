import axios from '../context/axios';

async function fetchAll(path, params = {}) {
  const items = [];
  for (let page = 1; ; page++) {
    const { data } = await axios.get(path, { params: { ...params, page, limit: 500 }, withCredentials: true });
    items.push(...data.data);
    if (page >= (data.pagination?.pages || 1)) return items;
  }
}

export const loadProducts = (includeInactive = false) =>
  fetchAll('/products', includeInactive ? {} : { status: 'active' });
export const loadSuppliers = () => fetchAll('/suppliers');
export const loadCategories = () => fetchAll('/categories');

export function categoryId(categories, category) {
  const value = category?._id || category?.name || category || '';
  if (!value || categories.some(c => c._id === value)) return value;
  const matches = categories.filter(c => c.name.trim().toLowerCase() === value.trim().toLowerCase());
  return matches.length === 1 ? matches[0]._id : value;
}

export function isListed(product) {
  // Older catalog records can predate the explicit shop switch.
  return product.shop ?? Boolean(product.metaProductId || product.metaSyncStatus === 'synced');
}

export async function loadCatalogProducts() {
  const [products, categories] = await Promise.all([loadProducts(), loadCategories()]);
  const names = new Map(categories.map(c => [c._id, c.name]));
  return products.filter(isListed).map(product => ({
    ...product, category: names.get(product.category) || product.category?.name || product.category || ''
  }));
}
