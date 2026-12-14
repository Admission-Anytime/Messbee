const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getTransfers,
  createTransfer,
  postTransfer,
  reverseTransfer,
  cancelTransfer
} = require('../controllers/stockTransferController');

router.use(protect);
router.route('/').get(getTransfers).post(createTransfer);
router.post('/:id/post', postTransfer);
router.post('/:id/reverse', reverseTransfer);
router.post('/:id/cancel', cancelTransfer);

module.exports = router;
