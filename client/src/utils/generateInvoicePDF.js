import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function computeBreakdown(invoiceData) {
  const items = invoiceData?.items || [];
  let subtotal = 0;
  let totalDiscount = 0;
  let totalGst = 0;

  items.forEach((item) => {
    const qty = Number(item.quantity || 0);
    const rate = Number(item.sellingPrice ?? item.purchasePrice ?? 0);
    const disc = Number(item.discount || 0);
    const gstPct = Number(item.gst || 0);
    const taxable = Math.max(0, qty * rate - disc);
    const gstAmt = (taxable * gstPct) / 100;
    subtotal += taxable;
    totalDiscount += disc;
    totalGst += gstAmt;
  });

  return {
    subtotal: invoiceData?.subtotal ?? subtotal,
    discount: invoiceData?.discount ?? totalDiscount,
    gst: invoiceData?.gstAmount ?? totalGst,
  };
}

export const generateInvoicePDF = (invoiceData) => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.width;
  const pageHeight = doc.internal.pageSize.height;

  const business = invoiceData?.business || {};
  const companyName = business.companyName || 'MessBee Business';
  const rawGstin = business.gstin || business.gstNumber || '';
  const companyGstin = rawGstin ? `GSTIN: ${rawGstin}` : '';
  const companyAddress = [business.address, business.city, business.state, business.pincode].filter(Boolean).join(', ');
  const companyPhone = business.phone || '';

  // --- Top Accent Bar & Header ---
  doc.setFillColor(6, 95, 70); // Emerald 800
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setFillColor(16, 185, 129); // Emerald 500
  doc.rect(0, 42, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(invoiceData?.supplier ? 'PURCHASE BILL' : 'TAX INVOICE', 14, 22);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`#${invoiceData?.invoiceNumber || ''}`, 14, 30);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(companyName, pageWidth - 14, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  let headerY = 22;
  if (companyGstin) { doc.text(companyGstin, pageWidth - 14, headerY, { align: 'right' }); headerY += 5; }
  if (companyAddress) { doc.text(String(companyAddress).slice(0, 60), pageWidth - 14, headerY, { align: 'right' }); headerY += 5; }
  if (companyPhone) { doc.text(`Ph: ${companyPhone}`, pageWidth - 14, headerY, { align: 'right' }); }

  // --- Party & Invoice Info Box ---
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 50, pageWidth - 28, 36, 2, 2, 'FD');

  const entity = invoiceData?.customer || invoiceData?.supplier || {};
  const entityName = entity.customerName || entity.companyName || 'Walk-in Customer';

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(invoiceData?.supplier ? 'SUPPLIER' : 'BILLED TO', 18, 57);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.text(entityName, 18, 63);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  let leftY = 68;
  if (entity.mobile) { doc.text(`Ph: ${entity.mobile}`, 18, leftY); leftY += 4.5; }
  const entityGstin = entity.gstin || entity.gstNumber;
  if (entityGstin) { doc.text(`GSTIN: ${entityGstin}`, 18, leftY); leftY += 4.5; }
  if (entity.address) { doc.text(String(entity.address).slice(0, 55), 18, leftY); }

  // Right side Invoice Meta
  const metaX = pageWidth / 2 + 12;
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('INVOICE DETAILS', metaX, 57);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Invoice No:', metaX, 63);
  doc.setFont('helvetica', 'bold');
  doc.text(String(invoiceData?.invoiceNumber || ''), pageWidth - 18, 63, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.text('Invoice Date:', metaX, 68.5);
  doc.text(String(invoiceData?.date || ''), pageWidth - 18, 68.5, { align: 'right' });

  if (invoiceData?.dueDate) {
    doc.text('Due Date:', metaX, 74);
    doc.text(String(invoiceData.dueDate), pageWidth - 18, 74, { align: 'right' });
  }
  if (invoiceData?.placeOfSupply) {
    doc.text('Place of Supply:', metaX, 79.5);
    doc.text(String(invoiceData.placeOfSupply), pageWidth - 18, 79.5, { align: 'right' });
  }
  if (invoiceData?.paymentStatus) {
    doc.text('Status:', metaX, 84.5);
    doc.setFont('helvetica', 'bold');
    const modeSuffix = invoiceData?.paymentMode ? ` (${String(invoiceData.paymentMode).toUpperCase()})` : '';
    doc.text(`${String(invoiceData.paymentStatus).replace('_', ' ').toUpperCase()}${modeSuffix}`, pageWidth - 18, 84.5, { align: 'right' });
  }

  // --- Line Items Table ---
  const tableColumn = ['#', 'Item Description', 'Qty', 'Rate', 'Disc', 'GST %', 'Amount'];
  const tableRows = (invoiceData?.items || []).map((item, idx) => [
    idx + 1,
    item.name || 'Item',
    item.quantity || 0,
    `Rs ${Number(item.sellingPrice ?? item.purchasePrice ?? 0).toFixed(2)}`,
    `Rs ${Number(item.discount || 0).toFixed(2)}`,
    `${Number(item.gst || 0)}%`,
    `Rs ${Number(item.total || 0).toFixed(2)}`,
  ]);

  autoTable(doc, {
    startY: 92,
    head: [tableColumn],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    bodyStyles: {
      textColor: [30, 41, 59],
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 60 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 24, halign: 'right' },
      4: { cellWidth: 22, halign: 'right' },
      5: { cellWidth: 18, halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc.lastAutoTable?.finalY || 92) + 8;
  const breakdown = computeBreakdown(invoiceData);
  const grandTotal = Number(invoiceData?.grandTotal || 0);
  const taxMode = invoiceData?.taxMode || 'intra';

  // --- Left: Amount in Words & Notes ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  if (invoiceData?.amountInWords) {
    doc.text('AMOUNT IN WORDS', 14, finalY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(invoiceData.amountInWords, 95), 14, finalY + 5);
  }
  if (invoiceData?.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('NOTES & TERMS', 14, finalY + 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(doc.splitTextToSize(String(invoiceData.notes), 95), 14, finalY + 23);
  }
  if (invoiceData?.bankDetails) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(6, 95, 70);
    doc.text('BANK / UPI PAYMENT DETAILS', 14, finalY + 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(doc.splitTextToSize(String(invoiceData.bankDetails), 95), 14, finalY + 47);
  }

  // --- Right: Totals Box ---
  const boxX = pageWidth - 88;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, finalY - 3, 74, 42, 2, 2, 'FD');

  let ty = finalY + 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Taxable Subtotal:', boxX + 4, ty);
  doc.text(`Rs ${Number(breakdown.subtotal).toFixed(2)}`, pageWidth - 18, ty, { align: 'right' });
  ty += 5.5;

  if (breakdown.discount > 0) {
    doc.text('Discount:', boxX + 4, ty);
    doc.text(`-Rs ${Number(breakdown.discount).toFixed(2)}`, pageWidth - 18, ty, { align: 'right' });
    ty += 5.5;
  }

  if (taxMode === 'inter') {
    doc.text('IGST:', boxX + 4, ty);
    doc.text(`Rs ${Number(breakdown.gst).toFixed(2)}`, pageWidth - 18, ty, { align: 'right' });
    ty += 6;
  } else {
    doc.text('CGST + SGST:', boxX + 4, ty);
    doc.text(`Rs ${(breakdown.gst / 2).toFixed(2)} + ${(breakdown.gst / 2).toFixed(2)}`, pageWidth - 18, ty, { align: 'right' });
    ty += 6;
  }

  doc.setDrawColor(203, 213, 225);
  doc.line(boxX + 4, ty - 2, pageWidth - 18, ty - 2);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text('Grand Total:', boxX + 4, ty + 4);
  doc.text(`Rs ${grandTotal.toFixed(2)}`, pageWidth - 18, ty + 4, { align: 'right' });
  ty += 10;

  if (invoiceData?.balanceAmount !== undefined) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(`Paid: Rs ${Number(invoiceData.paidAmount || 0).toFixed(2)} | Balance: Rs ${Number(invoiceData.balanceAmount || 0).toFixed(2)}`, boxX + 4, ty);
  }

  // --- Footer / Signatory ---
  doc.setDrawColor(203, 213, 225);
  doc.line(pageWidth - 65, pageHeight - 28, pageWidth - 14, pageHeight - 28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text(`For ${companyName}`, pageWidth - 14, pageHeight - 23, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.text('Authorized Signatory', pageWidth - 14, pageHeight - 18, { align: 'right' });

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('Thank you for your business! Computer-generated GST invoice.', 14, pageHeight - 14);

  doc.save(`Invoice_${invoiceData?.invoiceNumber || 'Document'}.pdf`);
};
