const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  tenantId: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  version: { type: Number, default: 0 },
  sections: { type: mongoose.Schema.Types.Mixed },
  fields: [mongoose.Schema.Types.Mixed],
  masters: [mongoose.Schema.Types.Mixed]
}, { timestamps: true });

module.exports = mongoose.model('InventoryMaster', schema);
