const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getDifferences,
  getInventoryLogs,
  getLowStockAlerts,
  getOutofStock,
  adjustStock,
  getInventorySummary
} = require('../controllers/inventoryController');

router.use(protect);
router.get('/differences', getDifferences);

router.get('/logs', getInventoryLogs);
router.get('/low-stock', getLowStockAlerts);
router.get('/out-of-stock', getOutofStock);
router.get('/summary', getInventorySummary);
router.post('/adjust', adjustStock);

module.exports = router;
