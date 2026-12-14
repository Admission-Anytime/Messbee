const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getCustomerOutstanding,
  getCustomerReceipts,
  createCustomerReceipt
} = require('../controllers/customerFinanceController');

router.use(protect);
router.get('/outstanding', getCustomerOutstanding);
router.route('/receipts').get(getCustomerReceipts).post(createCustomerReceipt);

module.exports = router;
