const mongoose = require('mongoose');

const mediaFieldSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    trim: true,
  },
  label: {
    type: String,
    required: true,
    trim: true,
  },
  value: {
    type: String,
    default: '',
    trim: true,
  },
  type: {
    type: String,
    enum: ['text', 'number', 'date', 'url'],
    default: 'text',
  },
  isLink: {
    type: Boolean,
    default: false,
  },
}, { _id: false });

const mediaSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
  },
  filename: {
    type: String,
    required: true,
  },
  url: {
    type: String,
    required: true,
  },
  size: {
    type: String,
    required: true,
  },
  ext: {
    type: String,
    required: true,
  },
  type: {
    type: String,
    enum: ['IMAGE', 'VIDEO', 'PDF', 'AUDIO', 'ARCHIVE'],
    required: true,
  },
  duration: {
    type: String,
    default: null,
  },
  thumb: {
    type: String,
    default: null,
  },
  whatsappMediaId: {
    type: String,
    default: null,
  },
  fields: {
    type: [mediaFieldSchema],
    default: [],
  },
  productLink: {
    type: String,
    default: '',
    trim: true,
  },
  user: {
    type: mongoose.Schema.ObjectId,
    ref: 'User',
    required: true,
  }
}, {
  timestamps: true,
});

module.exports = mongoose.model('Media', mediaSchema);
