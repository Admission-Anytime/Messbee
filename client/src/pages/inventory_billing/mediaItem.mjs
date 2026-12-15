function parseNumericValue(raw) {
  const cleaned = String(raw ?? "").replace(/[^\d.-]/g, "");
  const num = parseFloat(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function buildProductPayloadFromMedia(asset, fieldsOverride = null) {
  const fields = Array.isArray(fieldsOverride) ? fieldsOverride : (asset?.fields || []);
  const findField = (ids, labelRegex) =>
    fields.find((f) => ids.includes(f?.id) && String(f?.value || "").trim()) ||
    fields.find((f) => labelRegex.test(String(f?.label || "")) && String(f?.value || "").trim());

  const nameField = findField(["name"], /name|title|^product$/i);
  const purchaseField = findField(["purchaseRate"], /purchase|cost|buy/i);
  const offerField = findField(["offerPrice"], /offer|sell/i);
  const mrpField = findField(["mrp"], /mrp|^price$/i);

  const fallbackName = String(asset?.name || "New Product").replace(/\.[^/.]+$/, "").trim() || "New Product";
  const name = String(nameField?.value || fallbackName).trim();
  const purchasePrice = parseNumericValue(purchaseField?.value);
  const sellingPrice = parseNumericValue(offerField?.value || mrpField?.value);

  const descriptionLines = fields
    .filter(f => f !== purchaseField && !/purchase|cost|buy/i.test(f?.label || ""))
    .filter((f) => String(f?.label || "").trim() && String(f?.value || "").trim())
    .map((f) => `${String(f.label).trim()}: ${String(f.value).trim()}`);

  return {
    name,
    ...(purchaseField && { purchasePrice }),
    ...((offerField || mrpField) && { sellingPrice }),
    ...(asset?.type === 'IMAGE' && asset.url && { productImage: new URL(asset.url, window.location.origin).href }),
    ...(descriptionLines.length > 0 && { description: descriptionLines.join("\n") }),
  };
}
