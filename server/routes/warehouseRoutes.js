const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getWarehouses,
  getWarehouse,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getWarehouseStock
} = require('../controllers/warehouseController');

router.use(protect);

router.route('/')
  .get(getWarehouses)
  .post(createWarehouse);

router.route('/:id')
  .get(getWarehouse)
  .put(updateWarehouse)
  .delete(deleteWarehouse);

router.get('/:id/stock', getWarehouseStock);

module.exports = router;
