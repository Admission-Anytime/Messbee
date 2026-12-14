const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getCounts,
  createCount,
  updateCountItem,
  postCount,
  cancelCount
} = require('../controllers/stockCountController');

router.use(protect);
router.route('/').get(getCounts).post(createCount);
router.put('/:id/items/:itemId', updateCountItem);
router.post('/:id/post', postCount);
router.post('/:id/cancel', cancelCount);

module.exports = router;
