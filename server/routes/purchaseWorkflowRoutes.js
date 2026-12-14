const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getPurchaseOrders,
  createPurchaseOrder,
  approvePurchaseOrder,
  cancelPurchaseOrder,
  getGoodsReceipts,
  createGoodsReceipt
} = require('../controllers/purchaseWorkflowController');
const {
  getSupplierOutstanding,
  getSupplierPayments,
  createSupplierPayment,
  getPurchaseReturns,
  createPurchaseReturn
} = require('../controllers/purchaseFinanceController');

router.use(protect);
router.route('/orders').get(getPurchaseOrders).post(createPurchaseOrder);
router.post('/orders/:id/approve', approvePurchaseOrder);
router.post('/orders/:id/cancel', cancelPurchaseOrder);
router.route('/receipts').get(getGoodsReceipts).post(createGoodsReceipt);
router.get('/suppliers/outstanding', getSupplierOutstanding);
router.route('/supplier-payments').get(getSupplierPayments).post(createSupplierPayment);
router.route('/returns').get(getPurchaseReturns).post(createPurchaseReturn);

module.exports = router;
