const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getAccounts,
  createAccount,
  updateAccount,
  getVouchers,
  createVoucher,
  postVoucher,
  cancelVoucher,
  getLedger,
  getTrialBalance,
  getProfitAndLoss,
  getBalanceSheet
} = require('../controllers/accountingController');

router.use(protect);
router.route('/accounts').get(getAccounts).post(createAccount);
router.put('/accounts/:id', updateAccount);
router.route('/vouchers').get(getVouchers).post(createVoucher);
router.post('/vouchers/:id/post', postVoucher);
router.post('/vouchers/:id/cancel', cancelVoucher);
router.get('/ledger', getLedger);
router.get('/reports/trial-balance', getTrialBalance);
router.get('/reports/profit-loss', getProfitAndLoss);
router.get('/reports/balance-sheet', getBalanceSheet);

module.exports = router;
