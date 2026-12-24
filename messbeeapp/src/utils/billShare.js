import { Alert, Linking, Share } from 'react-native';
import { businessOsService, chatService } from '../services/api';

const formatCurrency = (val) => {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatBillDate = (dateStr) => {
  if (!dateStr) return new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

/**
 * Formats an invoice or purchase bill object into a human-readable Tax Invoice summary.
 */
export const formatBillSummaryText = (bill, options = {}) => {
  if (!bill) return '';
  const isSale = options.isSale !== false;
  const docNumber = options.docNumber || bill.invoiceNumber || bill.billNumber || 'BILL';
  const partyName =
    options.partyName ||
    (isSale
      ? bill.customer?.customerName || bill.customerName || 'Walk-in Customer'
      : bill.supplier?.companyName || bill.supplierName || 'Supplier');
  const partyPhone =
    options.partyPhone ||
    (isSale ? bill.customer?.mobile || bill.customerPhone : bill.supplier?.mobile || bill.supplierPhone) ||
    '';

  const rawItems = Array.isArray(options.items)
    ? options.items
    : Array.isArray(bill.products)
    ? bill.products
    : Array.isArray(bill.items)
    ? bill.items
    : [];

  const itemLines = rawItems
    .map((it, idx) => {
      const name = it.productName || it.name || it.product?.name || it.productId?.name || `Item ${idx + 1}`;
      const qty = Number(it.quantity ?? it.qty ?? 1);
      const lineAmt = Number(it.total ?? it.lineTotal ?? qty * Number(it.sellingPrice ?? it.price ?? it.unitPrice ?? 0));
      return `${idx + 1}. ${name} x ${qty} = ${formatCurrency(lineAmt)}`;
    })
    .join('\n');

  const grandTotal = Number(options.grandTotal ?? bill.grandTotal ?? bill.totalAmount ?? 0);
  const paidAmount = Number(
    options.paidAmount ??
      bill.paidAmount ??
      (String(bill.paymentStatus || '').toLowerCase() === 'paid' ? grandTotal : 0)
  );
  const balanceAmount = Math.max(0, grandTotal - paidAmount);
  const statusLabel =
    options.statusLabel ||
    (balanceAmount === 0 ? 'Paid' : paidAmount > 0 ? 'Partially Paid' : 'Unpaid');

  return [
    `*${isSale ? 'SALES INVOICE' : 'PURCHASE BILL'}: ${docNumber}*`,
    `Date: ${formatBillDate(bill.salesDate || bill.invoiceDate || bill.purchaseDate || bill.createdAt)}`,
    `${isSale ? 'Customer' : 'Supplier'}: ${partyName}${partyPhone ? ` (${partyPhone})` : ''}`,
    itemLines ? `\n*Items:*\n${itemLines}` : '',
    options.subtotal != null ? `\nSubtotal: ${formatCurrency(options.subtotal)}` : '',
    options.tax != null ? `GST / Tax: ${formatCurrency(options.tax)}` : '',
    `\n*Grand Total: ${formatCurrency(grandTotal)}*`,
    `Paid (${bill.paymentMode || 'Cash'}): ${formatCurrency(paidAmount)}`,
    balanceAmount > 0 ? `Balance Due: ${formatCurrency(balanceAmount)}` : '',
    `Status: ${statusLabel}`,
    bill.notes ? `Notes: ${bill.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');
};

/**
 * Opens native OS Share sheet with formatted bill receipt.
 */
export const shareBillSummary = async (bill, options = {}) => {
  const message = formatBillSummaryText(bill, options);
  if (!message) return;
  try {
    await Share.share({
      title: `Invoice ${options.docNumber || bill?.invoiceNumber || ''}`.trim(),
      message,
    });
  } catch (err) {
    console.warn('shareBillSummary error:', err.message);
  }
};

/**
 * Opens WhatsApp directly with prefilled bill image & summary, falling back to system Share sheet.
 */
export const shareBillOnWhatsApp = async (bill, options = {}) => {
  const billId = options.billId || bill?._id || bill?.id;
  const billType = options.isSale === false ? 'purchase' : 'sales';
  const displayName = options.partyName || bill?.customerName || 'Customer';
  let imageShareUrl = '';
  if (billId) {
    try {
      const prepared = await businessOsService.prepareBillWhatsappImage(billId, {
        phone: options.partyPhone || bill?.customer?.mobile || '',
        customerName: displayName,
        billType,
      });
      imageShareUrl = prepared?.fileUrl || '';
    } catch (_) {}
  }

  const baseText = formatBillSummaryText(bill, options);
  const message = [baseText, imageShareUrl ? `\nInvoice Image: ${imageShareUrl}` : '']
    .filter(Boolean)
    .join('\n');
  if (!message) return;

  const rawPhone = String(
    options.partyPhone ||
      bill?.customer?.mobile ||
      bill?.supplier?.mobile ||
      ''
  ).replace(/\D/g, '');
  const phone = rawPhone.length === 10 && rawPhone !== '0000000000' ? `91${rawPhone}` : '';
  const waUrl = phone
    ? `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`
    : `whatsapp://send?text=${encodeURIComponent(message)}`;

  try {
    const canOpen = await Linking.canOpenURL(waUrl);
    if (canOpen) {
      await Linking.openURL(waUrl);
      return;
    }
  } catch (_) {}

  await Share.share({
    title: `Invoice ${options.docNumber || bill?.invoiceNumber || ''}`.trim(),
    message,
    ...(imageShareUrl ? { url: imageShareUrl } : {}),
  });
};

/**
 * Downloads the PDF invoice if the server endpoint is available; otherwise exports via Share sheet.
 */
export const downloadBillDocument = async (billId, bill, options = {}) => {
  const type = options.isSale === false ? 'purchase' : 'sales';
  if (billId) {
    const available = await businessOsService.checkBillPdfAvailable(billId, type);
    if (available) {
      const pdfUrl = await businessOsService.getBillPdfUrl(billId, type);
      try {
        await Linking.openURL(pdfUrl);
        return;
      } catch (err) {
        console.warn('Linking PDF open error:', err.message);
      }
    }
  }

  Alert.alert(
    'Save / Export Bill',
    'Direct PDF server download is unavailable on the current API host. You can save or share the complete Tax Invoice summary right now.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Save / Share Copy', onPress: () => shareBillSummary(bill, options) },
    ]
  );
};

/**
 * Generates an invoice PNG image, posts it into the customer's MessBee WhatsApp chat,
 * and opens the full ChatDetail screen so the image message appears live inside the chat.
 */
export const sendBillImageInFullChat = async (billId, bill, options = {}) => {
  const { navigation, partyPhone, partyName, chatObj } = options;
  const cleanDigits = String(
    chatObj?.phone || partyPhone || bill?.customer?.mobile || bill?.supplier?.mobile || ''
  ).replace(/\D/g, '');

  const displayName = chatObj?.name || partyName || bill?.customerName || 'Customer';
  const billType = options.isSale === false ? 'purchase' : 'sales';
  const docNumber = options.docNumber || bill?.invoiceNumber || bill?.billNumber || 'BILL';

  let resolvedDigits = cleanDigits && cleanDigits !== '0000000000' ? cleanDigits : '';
  let matchedChat = chatObj || null;

  // If no phone number was supplied (e.g. Walk-in bill), try matching by customer name in existing MessBee chats
  if (!resolvedDigits && !matchedChat) {
    try {
      const chats = await chatService.getChats(1, 100);
      const targetName = String(displayName || '').trim().toLowerCase();
      if (targetName && targetName !== 'walk-in customer') {
        matchedChat = chats.find((c) => String(c.name || '').trim().toLowerCase() === targetName) || null;
        if (matchedChat?.phone) {
          resolvedDigits = String(matchedChat.phone).replace(/\D/g, '');
        }
      }
    } catch (_) {}
  }

  // If still no phone/chat (counter Walk-in without mobile), open WhatsApp / Share sheet directly — never force 10-digit input
  if (!resolvedDigits && !matchedChat?._id) {
    let imageShareUrl = '';
    if (billId) {
      try {
        const prepared = await businessOsService.prepareBillWhatsappImage(billId, {
          customerName: displayName,
          billType,
        });
        imageShareUrl = prepared?.fileUrl || '';
      } catch (_) {}
    }
    const msg = [
      formatBillSummaryText(bill, options),
      imageShareUrl ? `\nInvoice Image: ${imageShareUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const waUrl = `whatsapp://send?text=${encodeURIComponent(msg)}`;
    try {
      const canOpen = await Linking.canOpenURL(waUrl);
      if (canOpen) {
        await Linking.openURL(waUrl);
        return true;
      }
    } catch (_) {}

    await Share.share({
      title: `Invoice ${docNumber}`,
      message: msg,
      ...(imageShareUrl ? { url: imageShareUrl } : {}),
    });
    return true;
  }

  const normalizedPhone = resolvedDigits.length === 10 ? `91${resolvedDigits}` : resolvedDigits;

  if (billId) {
    try {
      const prepared = await businessOsService.prepareBillWhatsappImage(billId, {
        phone: normalizedPhone,
        customerName: displayName,
        billType,
      });

      let targetChat = matchedChat || prepared?.chat || null;
      if (!targetChat) {
        const chats = await chatService.getChats(1, 100);
        targetChat =
          chats.find(
            (c) =>
              String(c.phone || '').replace(/\D/g, '') === normalizedPhone ||
              String(c.phone || '').replace(/\D/g, '') === resolvedDigits
          ) ||
          (await chatService.createChat({ name: displayName, phone: normalizedPhone }));
      }

      if (targetChat?._id && prepared?.fileUrl) {
        try {
          await chatService.sendMediaMessage({
            chatId: targetChat._id,
            text: prepared.caption || `Invoice ${docNumber}`,
            sender: 'me',
            media: {
              id: prepared.mediaId,
              whatsappMediaId: prepared.whatsappMediaId,
              url: prepared.fileUrl,
              name: `${docNumber}.png`,
              type: 'image',
            },
            mediaType: 'image',
          });
        } catch (sendErr) {
          const code = sendErr?.response?.data?.errorCode;
          if (code === 131047) {
            Alert.alert(
              '24h WhatsApp Window Closed',
              'Opening full chat screen — send an approved template first if outside 24-hour customer reply window.'
            );
          } else {
            console.warn('sendMediaMessage warning:', sendErr?.response?.data?.error || sendErr.message);
          }
        }
        if (navigation) {
          navigation.navigate('ChatDetail', { chat: targetChat });
          return true;
        }
      }
    } catch (_) {
      // Fallback below if remote server hasn't deployed /whatsapp-image yet
    }
  }

  // Graceful fallback: ensure MessBee chat exists, send invoice summary & open ChatDetail
  try {
    const chats = await chatService.getChats(1, 100);
    const targetChat =
      matchedChat ||
      chats.find(
        (c) =>
          String(c.phone || '').replace(/\D/g, '') === normalizedPhone ||
          String(c.phone || '').replace(/\D/g, '') === resolvedDigits
      ) ||
      (await chatService.createChat({ name: displayName, phone: normalizedPhone }));

    if (targetChat?._id && navigation) {
      const msg = formatBillSummaryText(bill, options);
      try {
        await chatService.sendMessage({ chatId: targetChat._id, text: msg, sender: 'me' });
      } catch (_) {}
      navigation.navigate('ChatDetail', { chat: targetChat });
      return true;
    }
  } catch (_) {}

  await shareBillOnWhatsApp(bill, options);
  return true;
};
