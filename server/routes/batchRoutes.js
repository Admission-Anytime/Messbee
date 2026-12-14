const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getBatches,
  createBatch,
  adjustBatch,
  getExpirySummary
} = require('../controllers/batchController');

router.use(protect);
router.get('/expiry-summary', getExpirySummary);
router.route('/').get(getBatches).post(createBatch);
router.put('/:id/adjust', adjustBatch);

module.exports = router;
