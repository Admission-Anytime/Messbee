const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getSalesOrders,
  createSalesOrder,
  approveSalesOrder,
  cancelSalesOrder,
  getDeliveries,
  createDelivery,
  getSalesReturns,
  createSalesReturn
} = require('../controllers/salesWorkflowController');

router.use(protect);
router.route('/orders').get(getSalesOrders).post(createSalesOrder);
router.post('/orders/:id/approve', approveSalesOrder);
router.post('/orders/:id/cancel', cancelSalesOrder);
router.route('/deliveries').get(getDeliveries).post(createDelivery);
router.route('/returns').get(getSalesReturns).post(createSalesReturn);

module.exports = router;
