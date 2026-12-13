const Media = require('../models/Media');
const path = require('path');
const fs = require('fs');

// Helper: format bytes to human readable
function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// @desc    Get all media for the logged-in user
// @route   GET /api/media
// @access  Private
exports.getMedia = async (req, res, next) => {
  try {
    const media = await Media.find({ user: req.user.id }).sort('-createdAt');

    res.status(200).json({
      success: true,
      count: media.length,
      data: media
    });
  } catch (error) {
    console.error('getMedia error:', error);
    next(error);
  }
};

// Helper: validate HTTP/HTTPS URL
function isValidHttpUrl(value) {
  if (!value) return true;
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Helper: parse and validate dynamic metadata fields
function sanitizeAndValidateFields(rawFields) {
  if (rawFields === undefined || rawFields === null || rawFields === '') {
    return { fields: [], error: null };
  }

  let parsed = rawFields;
  if (typeof rawFields === 'string') {
    try {
      parsed = JSON.parse(rawFields);
    } catch {
      return { fields: [], error: 'Invalid fields JSON format' };
    }
  }

  if (!Array.isArray(parsed)) {
    return { fields: [], error: 'Fields must be an array' };
  }

  const allowedTypes = ['text', 'number', 'date', 'url'];
  const sanitized = [];

  for (let i = 0; i < parsed.length; i += 1) {
    const item = parsed[i];
    if (!item || typeof item !== 'object') continue;

    const label = String(item.label || '').trim();
    const value = item.value !== undefined && item.value !== null ? String(item.value).trim() : '';
    const rawType = String(item.type || 'text').toLowerCase();
    const type = allowedTypes.includes(rawType) ? rawType : 'text';
    const isLink = Boolean(item.isLink) || type === 'url';

    if (!label) {
      return { fields: [], error: `Field label is required for row ${i + 1}` };
    }

    if (isLink && value && !isValidHttpUrl(value)) {
      return { fields: [], error: `Invalid URL for "${label}". Must start with http:// or https://` };
    }

    sanitized.push({
      id: String(item.id || `field_${i + 1}_${Date.now()}`).trim(),
      label,
      value,
      type: isLink ? 'url' : type,
      isLink,
    });
  }

  return { fields: sanitized, error: null };
}

// @desc    Upload a media file
// @route   POST /api/media
// @access  Private
exports.uploadMedia = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }

    const { filename, originalname, size, mimetype } = req.file;

    // Validate optional dynamic fields & product link
    const { fields, error: fieldsError } = sanitizeAndValidateFields(req.body?.fields);
    if (fieldsError) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
      }
      return res.status(400).json({ success: false, message: fieldsError });
    }

    const rawProductLink = req.body?.productLink ? String(req.body.productLink).trim() : '';
    if (rawProductLink && !isValidHttpUrl(rawProductLink)) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (e) { /* ignore */ }
      }
      return res.status(400).json({
        success: false,
        message: 'Invalid Product Link URL. Must start with http:// or https://'
      });
    }

    const derivedLink = rawProductLink || (fields.find((f) => f.isLink && f.value)?.value || '');

    const ext = path.extname(originalname).replace('.', '').toUpperCase() || 'BIN';

    // Map mimetype to asset type
    let type = 'ARCHIVE';
    if (mimetype.startsWith('image/')) type = 'IMAGE';
    else if (mimetype.startsWith('video/')) type = 'VIDEO';
    else if (mimetype.startsWith('audio/')) type = 'AUDIO';
    else if (mimetype === 'application/pdf') type = 'PDF';
    else if (mimetype === 'application/octet-stream' || !mimetype) {
      if (['JPG', 'JPEG', 'PNG', 'GIF', 'WEBP'].includes(ext)) type = 'IMAGE';
      else if (['MP4', 'MOV', 'AVI', '3GP', 'MKV'].includes(ext)) type = 'VIDEO';
      else if (['MP3', 'OGG', 'WAV', 'AAC'].includes(ext)) type = 'AUDIO';
      else if (ext === 'PDF') type = 'PDF';
    }

    // Build the public URL for this file
    const { getPublicUrl } = require('../middleware/upload');
    const url = getPublicUrl(filename);

    const media = await Media.create({
      name: originalname,
      filename: filename,
      url,
      size: formatBytes(size),
      ext,
      type,
      fields,
      productLink: derivedLink,
      user: req.user.id,
      thumb: type === 'IMAGE' ? url : null,
    });

    res.status(201).json({
      success: true,
      data: media
    });
  } catch (error) {
    console.error('uploadMedia error:', error);
    next(error);
  }
};

// @desc    Update media dynamic fields & product link
// @route   PUT /api/media/:id
// @access  Private
exports.updateMedia = async (req, res, next) => {
  try {
    const media = await Media.findById(req.params.id);

    if (!media) {
      return res.status(404).json({
        success: false,
        message: 'Media not found'
      });
    }

    if (media.user.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this media'
      });
    }

    const { fields, error: fieldsError } = sanitizeAndValidateFields(req.body?.fields);
    if (fieldsError) {
      return res.status(400).json({ success: false, message: fieldsError });
    }

    const hasProductLink = Object.prototype.hasOwnProperty.call(req.body || {}, 'productLink');
    const rawProductLink = hasProductLink ? String(req.body.productLink || '').trim() : undefined;
    if (rawProductLink && !isValidHttpUrl(rawProductLink)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid Product Link URL. Must start with http:// or https://'
      });
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'fields')) {
      media.fields = fields;
    }

    if (hasProductLink) {
      media.productLink = rawProductLink;
    } else if (Object.prototype.hasOwnProperty.call(req.body || {}, 'fields')) {
      media.productLink = fields.find((f) => f.isLink && f.value)?.value || '';
    }

    if (req.body?.name && String(req.body.name).trim()) {
      media.name = String(req.body.name).trim();
    }

    await media.save();

    res.status(200).json({
      success: true,
      data: media
    });
  } catch (error) {
    console.error('updateMedia error:', error);
    next(error);
  }
};

// @desc    Delete a media asset
// @route   DELETE /api/media/:id
// @access  Private
exports.deleteMedia = async (req, res, next) => {
  try {
    const media = await Media.findById(req.params.id);

    if (!media) {
      return res.status(404).json({
        success: false,
        message: 'Media not found'
      });
    }

    // Make sure this media belongs to the requesting user
    if (media.user.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this media'
      });
    }

    // Delete file from filesystem
    const uploadDir = process.env.UPLOAD_PATH || './uploads';
    const filePath = path.resolve(uploadDir, media.filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await media.deleteOne();

    res.status(200).json({
      success: true,
      data: {}
    });
  } catch (error) {
    console.error('deleteMedia error:', error);
    next(error);
  }
};

// @desc    Bulk delete media assets
// @route   POST /api/media/bulk-delete
// @access  Private
exports.bulkDeleteMedia = async (req, res, next) => {
  try {
    const { ids } = req.body;

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an array of IDs'
      });
    }

    // Find only media that belongs to this user
    const mediaList = await Media.find({
      _id: { $in: ids },
      user: req.user.id
    });

    if (mediaList.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No matching media found'
      });
    }

    const uploadDir = process.env.UPLOAD_PATH || './uploads';

    // Delete files from filesystem
    mediaList.forEach(media => {
      const filePath = path.resolve(uploadDir, media.filename);
      if (fs.existsSync(filePath)) {
        try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
      }
    });

    await Media.deleteMany({
      _id: { $in: ids },
      user: req.user.id
    });

    res.status(200).json({
      success: true,
      data: {}
    });
  } catch (error) {
    console.error('bulkDeleteMedia error:', error);
    next(error);
  }
};
