const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const {
  getBusinessPulse,
  getNetworkWorkspace,
  upsertNetworkId,
  verifyPurchaseGrn,
  getDirectCatalog,
  dispatchOrder,
  toggleFollowUp,
  resolveSalePayment,
  getB2bOrders,
  createB2bOrder,
  fulfillB2bOrder,
  resolveSalesReturn,
  askAiPartner,
  searchWorkspace,
  downloadBillPdf,
  downloadBillImage,
  prepareBillWhatsappImage,
} = require('../controllers/businessOsController');

const router = express.Router();

const protectPdfDownload = async (req, res, next) => {
  if (req.query.token && !req.headers.authorization && !req.cookies?.accessToken) {
    try {
      const decoded = jwt.verify(String(req.query.token), process.env.JWT_SECRET || 'your-secret-key');
      req.user = await User.findById(decoded.id).select('-password');
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'User not found' });
      }
      return next();
    } catch (_) {
      return res.status(401).json({ success: false, message: 'Invalid download token' });
    }
  }
  return protect(req, res, next);
};

router.get('/pulse', protect, getBusinessPulse);
router.get('/search', protect, searchWorkspace);
router.get('/bills/:billId/pdf', protectPdfDownload, downloadBillPdf);
router.get('/bills/:billId/image', protectPdfDownload, downloadBillImage);
router.post('/bills/:billId/whatsapp-image', protect, prepareBillWhatsappImage);
router.get('/network', protect, getNetworkWorkspace);
router.put('/network/id', protect, upsertNetworkId);
router.post('/network/grn/:purchaseId/verify', protect, verifyPurchaseGrn);
router.get('/catalog/:networkId', protect, getDirectCatalog);
router.get('/catalog', protect, getDirectCatalog);
router.post('/logistics/dispatch', protect, dispatchOrder);
router.post('/followups/:customerId/toggle', protect, toggleFollowUp);
router.post('/sales/:saleId/resolve', protect, resolveSalePayment);
router.get('/b2b-orders', protect, getB2bOrders);
router.post('/b2b-orders', protect, createB2bOrder);
router.post('/b2b-orders/:id/fulfill', protect, fulfillB2bOrder);
router.post('/returns/:returnId/resolve', protect, resolveSalesReturn);
router.post('/ai/ask', protect, askAiPartner);

module.exports = router;
