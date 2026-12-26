const User = require('../models/User');
const CustomField = require('../models/CustomField');
const QuickReply = require('../models/QuickReply');
const Campaign = require('../models/Campaign');
const { PLAN_LIMITS } = require('../utils/planLimits');
const crypto = require('crypto');
const emailService = require('../services/emailService');

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
exports.getProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const Channel = require('../models/Channel');
    const tenantId = user.tenantId || user._id;
    const channel = await Channel.findOne({ 
      tenantId, 
      activeWhatsappPhoneNumberId: { $exists: true, $ne: null }, 
      status: { $ne: 'disconnected' } 
    });

    const userObj = user.toObject();
    if (user.whatsappChannelType === 'meta_pro' && (user.wabaApprovalStatus === 'PENDING' || user.wabaApprovalStatus === 'REJECTED')) {
      userObj.tenantWhatsAppConnected = false;
    } else {
      userObj.tenantWhatsAppConnected = !!channel;
    }

    res.status(200).json({
      success: true,
      data: userObj
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get account limits and usage
// @route   GET /api/users/account-limits
// @access  Private
exports.getAccountLimits = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const userPlan = (user.subscriptionPlan || 'free').toLowerCase();
    const limits = PLAN_LIMITS[userPlan] || PLAN_LIMITS.free;

    const customFieldsCount = await CustomField.countDocuments({ userId: req.user.id });
    const quickRepliesCount = await QuickReply.countDocuments({ user: req.user.id });
    
    const tenantId = req.user.tenantId || req.user.id;
    
    // Count team members scoped to this tenant (including the admin)
    const teamMembersCount = await User.countDocuments({
      $or: [{ tenantId: tenantId }, { _id: tenantId }]
    }); 
    
    let campaignsCount = 0;
    try {
      campaignsCount = await Campaign.countDocuments({ user: req.user.id });
    } catch(err) {
      console.error(err);
    }

    let chatbotsCount = 0;
    try {
      const Automation = require('../models/Automation');
      chatbotsCount = await Automation.countDocuments({ tenantId });
    } catch(err) {
      console.error(err);
    }

    res.status(200).json({
      success: true,
      data: {
        whatsappApiNumber: { 
          used: user.whatsappConnected !== false ? 1 : 0, 
          limit: limits.features?.multipleWhatsAppNumbers ? 5 : 1 // arbitrary limit for multiple
        },
        customFields: { used: customFieldsCount, limit: limits.customFields },
        quickReplies: { used: quickRepliesCount, limit: limits.quickReplies },
        teamMembers: { used: teamMembersCount, limit: limits.agents },
        storage: { used: 45, limit: 100, isPercent: true }, // mock percent for now
        activeFeatures: {
          campaigns: { used: campaignsCount, limit: limits.campaigns === -1 ? 'Unlimited' : limits.campaigns },
          chatbots: { used: chatbotsCount, limit: limits.chatbots === -1 ? 'Unlimited' : limits.chatbots },
        },
        developerTools: {
          apiAccess: { active: limits.features?.restApiCalls || false, version: 'v2.0' },
          webhooks: { active: limits.features?.webhook || false, count: limits.features?.webhook ? 2 : 0 },
        },
        commerceHub: {
          available: limits.features?.commerce || false
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all users (Team Members)
// @route   GET /api/users
// @access  Private
exports.getUsers = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId || req.user.id;
    
    // Only return users belonging to this tenant, and the admin themselves
    const users = await User.find({
      $or: [{ tenantId: tenantId }, { _id: tenantId }]
    });
    
    res.status(200).json({
      success: true,
      data: users
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new user (Team Member)
// @route   POST /api/users
// @access  Private (Admin/Manager only ideally)
exports.createUser = async (req, res, next) => {
  try {
    const { name, email, role } = req.body;

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ success: false, message: 'User already exists' });
    }

    // Generate a random secure password for the invited user
    const password = crypto.randomBytes(12).toString('hex');
    
    // Convert role to standard backend format
    let finalRole = role ? role.toUpperCase() : 'AGENT';
    if (!['ADMIN', 'MANAGER', 'AGENT', 'user', 'admin'].includes(finalRole)) {
      finalRole = 'AGENT';
    }

    const tenantId = req.user.tenantId || req.user.id;

    // Check plan limits for agents / team members
    const adminUser = await User.findById(tenantId);
    const userPlan = (adminUser?.subscriptionPlan || 'free').toLowerCase();
    const agentLimit = PLAN_LIMITS[userPlan]?.agents ?? PLAN_LIMITS.free.agents;
    const currentAgentCount = await User.countDocuments({
      $or: [{ tenantId: tenantId }, { _id: tenantId }]
    });
    if (agentLimit !== -1 && currentAgentCount >= agentLimit) {
      return res.status(403).json({
        success: false,
        message: `Your current plan (${userPlan}) allows up to ${agentLimit} team member${agentLimit === 1 ? '' : 's'}. Please upgrade your plan to add more team members.`
      });
    }

    const user = await User.create({
      name,
      email,
      role: finalRole,
      permissions: Array.isArray(req.body.permissions) ? req.body.permissions : [],
      password,
      tenantId: tenantId, // Link agent to the admin's workspace
      isActive: true,
      isApproved: true, // Admin-created users are pre-approved
      isEmailVerified: true // verify immediately so they can just login
    });

    // Send invitation email
    try {
      await emailService.sendTeamInviteEmail({
        email: user.email,
        name: user.name,
        password: password,
        role: finalRole
      });
    } catch (emailErr) {
      console.error('Failed to send invite email:', emailErr);
    }

    try {
      const { getIO } = require('../config/socket');
      const io = getIO();
      if (io) io.emit('user_created', { user });
    } catch (_) {}

    res.status(201).json({
      success: true,
      data: user,
      message: 'User created successfully and invitation sent'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user role or status (Team Member)
// @route   PUT /api/users/:id
// @access  Private (Admin only ideally)
exports.updateUser = async (req, res, next) => {
  try {
    const { role, status } = req.body;
    const updateData = {};
    
    if (role) {
      let finalRole = role.toUpperCase();
      if (['ADMIN', 'MANAGER', 'AGENT'].includes(finalRole)) {
        updateData.role = finalRole;
      }
    }
    
    if (status) {
      updateData.isActive = status === 'Active';
    }

    if (Array.isArray(req.body.permissions)) {
      updateData.permissions = req.body.permissions.map((p) => String(p));
    }

    const tenantId = req.user.tenantId || req.user.id;

    // Secure update: Must belong to this tenant
    const user = await User.findOneAndUpdate(
      { _id: req.params.id, $or: [{ tenantId: tenantId }, { _id: tenantId }] },
      updateData,
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found or you do not have permission' });
    }

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete user (Team Member)
// @route   DELETE /api/users/:id
// @access  Private (Admin only ideally)
exports.deleteUser = async (req, res, next) => {
  try {
    // Prevent self-deletion
    if (req.user && req.user.id === req.params.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account' });
    }

    const tenantId = req.user.tenantId || req.user.id;

    // Secure delete: Must belong to this tenant
    const user = await User.findOne({ 
      _id: req.params.id, 
      $or: [{ tenantId: tenantId }, { _id: tenantId }]
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found or you do not have permission' });
    }

    // Hard delete — removes the document entirely from MongoDB
    await user.deleteOne();

    res.status(200).json({
      success: true,
      message: 'User deleted successfully',
      data: {}
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Bulk delete users (Team Members)
// @route   POST /api/users/bulk-delete
// @access  Private (Admin only ideally)
exports.bulkDeleteUsers = async (req, res, next) => {
  try {
    const { ids } = req.body;
    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No IDs provided' });
    }
    const tenantId = req.user.tenantId || req.user.id;
    
    // Secure bulk delete: Only delete if they belong to this tenant
    await User.deleteMany({ 
      _id: { $in: ids },
      $or: [{ tenantId: tenantId }, { _id: tenantId }]
    });
    res.status(200).json({
      success: true,
      data: {}
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
exports.updateProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const fieldsToUpdate = {};
    const allowed = [
      'name', 'email', 'phone', 'businessName', 'businessCategory', 'businessType',
      'city', 'state', 'country', 'address', 'zipcode', 'currency', 'businessDescription',
      'billingName', 'billingAddress', 'billingCountry', 'billingState', 'billingCity',
      'billingZipcode', 'mobileNumber', 'emailId', 'taxType', 'billingTaxId', 'gst',
      'website', 'company', 'avatar', 'timezone', 'language', 'isPhoneVerified'
    ];
    
    allowed.forEach(key => {
      if (req.body[key] !== undefined) {
        // Protection: If email is verified, don't allow changing it
        if (key === 'email' && user.isEmailVerified && req.body[key] !== user.email) {
          return; 
        }
        // Protection: If phone is verified, don't allow changing it
        if (key === 'phone' && user.isPhoneVerified && req.body[key] !== user.phone) {
          return;
        }
        fieldsToUpdate[key] = req.body[key];
      }
    });

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id, 
      fieldsToUpdate, 
      {
        new: true,
        runValidators: true
      }
    );

    const Channel = require('../models/Channel');
    const tenantId = updatedUser.tenantId || updatedUser._id;
    const channel = await Channel.findOne({ 
      tenantId, 
      activeWhatsappPhoneNumberId: { $exists: true, $ne: null }, 
      status: { $ne: 'disconnected' } 
    });

    const userObj = updatedUser.toObject();
    userObj.tenantWhatsAppConnected = !!channel;

    res.status(200).json({
      success: true,
      data: userObj
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Upload avatar
// @route   POST /api/users/avatar
// @access  Private
exports.uploadAvatar = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a file'
      });
    }

    const { getPublicUrl } = require('../middleware/upload');
    const isLocal = process.platform === 'win32' || process.env.NODE_ENV !== 'production';
    const avatarUrl = (process.env.DOCUMENT_GET_URL && !isLocal)
      ? getPublicUrl(req.file.filename) 
      : `/uploads/${req.file.filename}`;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { avatar: avatarUrl },
      { new: true }
    );

    const Channel = require('../models/Channel');
    const tenantId = user.tenantId || user._id;
    const channel = await Channel.findOne({ 
      tenantId, 
      activeWhatsappPhoneNumberId: { $exists: true, $ne: null }, 
      status: { $ne: 'disconnected' } 
    });

    const userObj = user.toObject();
    if (user.whatsappChannelType === 'meta_pro' && (user.wabaApprovalStatus === 'PENDING' || user.wabaApprovalStatus === 'REJECTED')) {
      userObj.tenantWhatsAppConnected = false;
    } else {
      userObj.tenantWhatsAppConnected = !!channel;
    }

    res.status(200).json({
      success: true,
      data: {
        avatar: avatarUrl,
        user: userObj
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update subscription
// @route   PUT /api/users/subscription
// @access  Private
exports.updateSubscription = async (req, res, next) => {
  try {
    let { subscriptionPlan, subscriptionEndDate } = req.body;

    if (!subscriptionPlan) {
      return res.status(400).json({ success: false, message: 'subscriptionPlan is required' });
    }

    const normalizedPlan = subscriptionPlan.toLowerCase();

    // Paid plan upgrades must always go through the verified payment gateway (Razorpay).
    if (normalizedPlan !== 'free') {
      return res.status(403).json({
        success: false,
        message: 'Upgrades to paid plans must be completed through secure checkout'
      });
    }

    if (!subscriptionEndDate) {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 30);
      subscriptionEndDate = futureDate;
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: { subscriptionPlan: normalizedPlan, subscriptionEndDate } },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get users pending admin approval
// @route   GET /api/users/pending-approval
// @access  Private (Admin)
exports.getPendingUsers = async (req, res, next) => {
  try {
    const pendingUsers = await User.find({ 
      isApproved: false, 
      isEmailVerified: true 
    }).select('name email phone company role createdAt');

    res.status(200).json({
      success: true,
      count: pendingUsers.length,
      data: pendingUsers
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Approve a user's account
// @route   PUT /api/users/:id/approve
// @access  Private (Admin)
exports.approveUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (user.isApproved) {
      return res.status(400).json({ success: false, message: 'User is already approved' });
    }

    user.isApproved = true;
    await user.save();

    res.status(200).json({
      success: true,
      message: `User ${user.name} has been approved successfully.`,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Submit Contact Sales / Enterprise inquiry
// @route   POST /api/users/contact-sales
// @access  Private
exports.contactSales = async (req, res, next) => {
  try {
    const {
      fullName,
      email,
      phone,
      company,
      companySize,
      messageVolume,
      agentsNeeded,
      selectedFeatures,
      message,
      inquiryId
    } = req.body;

    if (!fullName || !email || !phone || !company) {
      return res.status(400).json({
        success: false,
        message: 'Full Name, Work Email, Phone/WhatsApp, and Company Name are required.'
      });
    }

    const SalesInquiry = require('../models/SalesInquiry');
    const Notification = require('../models/Notification');
    const User = require('../models/User');
    const { sendSalesInquiryEmail } = require('../services/emailService');

    const effectiveInquiryId = inquiryId || `INQ-${Math.floor(100000 + Math.random() * 900000)}`;

    // 1. Permanently save into dedicated SalesInquiry collection
    const savedInquiry = await SalesInquiry.create({
      inquiryId: effectiveInquiryId,
      user: req.user?._id || req.user?.id,
      fullName: String(fullName).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      company: String(company).trim(),
      companySize: companySize || '11-50',
      messageVolume: messageVolume || '50,000 - 250,000 / mo',
      agentsNeeded: agentsNeeded || '11-25 Agents',
      selectedFeatures: Array.isArray(selectedFeatures) ? selectedFeatures : [],
      message: (message || '').trim(),
      status: 'new'
    });

    console.log(`💼 Saved new Enterprise Sales Inquiry [${effectiveInquiryId}] for ${company} (${email})`);

    // 2. Create notification for the submitting user
    try {
      await Notification.create({
        userId: req.user.id,
        type: 'lead',
        title: `Enterprise Inquiry Registered: ${company}`,
        message: `Your enterprise sales consultation request (Ref: ${effectiveInquiryId}) has been registered. Our enterprise team will contact you shortly.`,
        meta: [
          { label: 'Inquiry ID', value: String(effectiveInquiryId) },
          { label: 'Company', value: String(company) },
          { label: 'Status', value: 'Submitted' }
        ],
        data: {
          inquiryId: effectiveInquiryId,
          company,
          fullName
        }
      });

      // 3. ALSO notify all Admin accounts in their notification bell!
      const adminUsers = await User.find({ role: { $in: ['ADMIN', 'admin'] } }).select('_id');
      for (const admin of adminUsers) {
        if (admin._id.toString() !== req.user.id.toString()) {
          await Notification.create({
            userId: admin._id,
            type: 'lead',
            title: `🚀 New Enterprise Lead: ${company || fullName}`,
            message: `${fullName} (${email}, ${phone}) requested Corporate & Enterprise plan consultation.`,
            meta: [
              { label: 'Inquiry ID', value: String(effectiveInquiryId) },
              { label: 'Company', value: String(company) },
              { label: 'Phone', value: String(phone) },
              { label: 'Volume', value: String(messageVolume || 'N/A') }
            ],
            data: savedInquiry
          });
        }
      }
    } catch (notifErr) {
      console.warn('Could not create notification for sales inquiry:', notifErr.message);
    }

    // 4. Send email notifications (both to support and confirmation to user)
    sendSalesInquiryEmail(savedInquiry).catch((e) =>
      console.warn('Sales inquiry email failed:', e.message)
    );

    res.status(201).json({
      success: true,
      message: 'Inquiry received successfully. Our sales team will reach out shortly.',
      data: {
        inquiryId: effectiveInquiryId,
        submittedAt: savedInquiry.createdAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all Sales Inquiries (Admin only)
// @route   GET /api/users/contact-sales
// @access  Private
exports.getSalesInquiries = async (req, res, next) => {
  try {
    const SalesInquiry = require('../models/SalesInquiry');
    const inquiries = await SalesInquiry.find({}).sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      count: inquiries.length,
      data: inquiries
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get client WhatsApp template/message pricing (Super Admin / Admin)
// @route   GET /api/users/:id/pricing (supports either userId or email)
// @access  Private (Admin only)
exports.getUserPricing = async (req, res, next) => {
  try {
    const mongoose = require('mongoose');
    const { getClientPricingSummary } = require('../config/pricingConfig');
    
    const isObjectId = mongoose.Types.ObjectId.isValid(req.params.id);
    const query = isObjectId ? { _id: req.params.id } : { email: String(req.params.id).trim().toLowerCase() };

    const user = await User.findOne(query)
      .select('name email businessName company subscriptionPlan customPricing')
      .lean();

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const pricingSummary = getClientPricingSummary(user.customPricing);

    res.status(200).json({
      success: true,
      data: {
        userId: user._id,
        name: user.name,
        email: user.email,
        businessName: user.businessName || user.company || '',
        subscriptionPlan: user.subscriptionPlan,
        pricing: pricingSummary,
        lastUpdated: user.customPricing?.updatedAt || null
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update client WhatsApp template/message custom pricing (Super Admin / Admin)
// @route   PUT /api/users/:id/pricing (supports either userId or email)
// @access  Private (Admin only)
exports.updateUserPricing = async (req, res, next) => {
  try {
    const mongoose = require('mongoose');
    const { getClientPricingSummary } = require('../config/pricingConfig');

    const isObjectId = mongoose.Types.ObjectId.isValid(req.params.id);
    const query = isObjectId ? { _id: req.params.id } : { email: String(req.params.id).trim().toLowerCase() };

    const user = await User.findOne(query);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const { enabled = true, rates = {} } = req.body;

    // Validate rates if provided
    const validCategories = ['marketing', 'utility', 'authentication', 'service'];
    const sanitizedRates = {
      marketing: user.customPricing?.rates?.marketing ?? null,
      utility: user.customPricing?.rates?.utility ?? null,
      authentication: user.customPricing?.rates?.authentication ?? null,
      service: user.customPricing?.rates?.service ?? null
    };

    for (const cat of validCategories) {
      if (rates[cat] !== undefined) {
        if (rates[cat] === null || rates[cat] === '') {
          sanitizedRates[cat] = null;
        } else {
          const num = Number(rates[cat]);
          if (isNaN(num) || num < 0) {
            return res.status(400).json({
              success: false,
              message: `Invalid rate for ${cat}: must be a non-negative number`
            });
          }
          sanitizedRates[cat] = parseFloat(num.toFixed(4));
        }
      }
    }

    user.customPricing = {
      enabled: Boolean(enabled),
      rates: sanitizedRates,
      updatedAt: new Date(),
      updatedBy: req.user?._id || req.user?.id
    };

    await user.save();

    const pricingSummary = getClientPricingSummary(user.customPricing);

    console.log(`💰 Updated Custom Pricing for ${user.email}:`, pricingSummary.effectiveRates);

    res.status(200).json({
      success: true,
      message: 'Custom pricing updated successfully',
      data: {
        userId: user._id,
        email: user.email,
        pricing: pricingSummary,
        lastUpdated: user.customPricing.updatedAt
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reset client pricing to default Meta rates (Super Admin / Admin)
// @route   DELETE /api/users/:id/pricing (supports either userId or email)
// @access  Private (Admin only)
exports.resetUserPricing = async (req, res, next) => {
  try {
    const mongoose = require('mongoose');
    const { getClientPricingSummary } = require('../config/pricingConfig');

    const isObjectId = mongoose.Types.ObjectId.isValid(req.params.id);
    const query = isObjectId ? { _id: req.params.id } : { email: String(req.params.id).trim().toLowerCase() };

    const user = await User.findOne(query);

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.customPricing = {
      enabled: false,
      rates: {
        marketing: null,
        utility: null,
        authentication: null,
        service: null
      },
      updatedAt: new Date(),
      updatedBy: req.user?._id || req.user?.id
    };

    await user.save();

    const pricingSummary = getClientPricingSummary(user.customPricing);

    console.log(`🔄 Reset Pricing to Default Meta Rates for ${user.email}`);

    res.status(200).json({
      success: true,
      message: 'Client pricing reset to default Meta rates',
      data: {
        userId: user._id,
        email: user.email,
        pricing: pricingSummary
      }
    });
  } catch (error) {
    next(error);
  }
};


