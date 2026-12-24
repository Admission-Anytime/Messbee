const TenantSettings = require('../models/TenantSettings');

/**
 * GET /api/settings
 * Returns the tenant's global settings. Creates defaults if none exist.
 */
exports.getSettings = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    let settings = await TenantSettings.findOne({ tenantId });
    if (!settings) {
      settings = await TenantSettings.create({ tenantId });
    }
    res.json(settings);
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ message: 'Failed to fetch settings' });
  }
};

/**
 * PUT /api/settings
 * Updates the tenant's global settings (partial update supported).
 */
exports.updateSettings = async (req, res) => {
  try {
    const tenantId = req.user.tenantId || req.user._id;
    let settings = await TenantSettings.findOne({ tenantId });
    if (!settings) {
      settings = await TenantSettings.create({ tenantId });
    }

    const { defaultChannelId, deliveryRules, executionSpeed, crmSync, welcomeMessage, awayMessage, fallbackMessage, spamProtection, metaCommerce } = req.body;
    
    if (defaultChannelId !== undefined) {
      settings.defaultChannelId = defaultChannelId;
      settings.markModified('defaultChannelId');
    }
    if (deliveryRules !== undefined) {
      settings.deliveryRules = deliveryRules;
      settings.markModified('deliveryRules');
    }
    if (executionSpeed !== undefined) {
      settings.executionSpeed = executionSpeed;
      settings.markModified('executionSpeed');
    }
    if (crmSync !== undefined) {
      settings.crmSync = crmSync;
      settings.markModified('crmSync');
    }

    const Automation = require('../models/Automation');
    if (welcomeMessage !== undefined) {
      settings.welcomeMessage = welcomeMessage;
      settings.markModified('welcomeMessage');
      if (welcomeMessage.enabled && welcomeMessage.automationId) {
        await Automation.updateOne({ _id: welcomeMessage.automationId, tenantId }, { $set: { isActive: true, status: 'active' } }).catch(() => {});
      }
    }
    if (awayMessage !== undefined) {
      settings.awayMessage = awayMessage;
      settings.markModified('awayMessage');
      if (awayMessage.enabled && awayMessage.automationId) {
        await Automation.updateOne({ _id: awayMessage.automationId, tenantId }, { $set: { isActive: true, status: 'active' } }).catch(() => {});
      }
    }
    if (fallbackMessage !== undefined) {
      settings.fallbackMessage = fallbackMessage;
      settings.markModified('fallbackMessage');
      if (fallbackMessage.enabled && fallbackMessage.automationId) {
        await Automation.updateOne({ _id: fallbackMessage.automationId, tenantId }, { $set: { isActive: true, status: 'active' } }).catch(() => {});
      }
    }
    if (spamProtection !== undefined) {
      settings.spamProtection = spamProtection;
      settings.markModified('spamProtection');
    }
    if (req.body.billing !== undefined) {
      settings.billing = req.body.billing;
      settings.markModified('billing');
    }
    if (metaCommerce !== undefined) {
      settings.metaCommerce = metaCommerce;
      settings.markModified('metaCommerce');
    }
    if (req.body.businessName !== undefined) settings.businessName = String(req.body.businessName).trim();
    if (req.body.gstin !== undefined) settings.gstin = String(req.body.gstin).trim().toUpperCase();
    if (req.body.phone !== undefined) settings.phone = String(req.body.phone).trim();
    if (req.body.email !== undefined) settings.email = String(req.body.email).trim();
    if (req.body.address !== undefined) settings.address = String(req.body.address).trim();
    if (req.body.bankDetails !== undefined) {
      settings.bankDetails = { ...(settings.bankDetails || {}), ...req.body.bankDetails };
      settings.markModified('bankDetails');
    }
    if (req.body.businessNetwork !== undefined) {
      const nextNet = { ...(settings.businessNetwork || {}), ...req.body.businessNetwork };
      if (nextNet.networkId) {
        nextNet.networkId = String(nextNet.networkId).trim().replace(/^@/, '').toLowerCase();
        nextNet.handle = nextNet.networkId;
      }
      settings.businessNetwork = nextNet;
      settings.markModified('businessNetwork');
    }

    await settings.save();

    // Broadcast real-time update
    try {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) {
        io.emit('settings_updated', { tenantId, settings });
      }
    } catch (_) {}

    res.json(settings);
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ message: 'Failed to update settings', error: error.message });
  }
};
