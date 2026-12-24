const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true
  },
  authProvider: {
    type: String,
    default: 'local'
  },
  facebookId: {
    type: String
  },
  googleId: {
    type: String
  },
  linkedinId: {
    type: String
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    lowercase: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email'
    ]
  },
  password: {
    type: String,
    minlength: 6,
    select: false
  },
  role: {
    type: String,
    enum: ['ADMIN', 'MANAGER', 'AGENT', 'user', 'admin'],
    default: 'AGENT'
  },
  permissions: {
    type: [String],
    default: []
  },
  tenantId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  lastActive: {
    type: Date,
    default: Date.now
  },

  phone: {
    type: String
  },
  avatar: {
    type: String
  },
  company: {
    type: String
  },
  businessName: {
    type: String
  },
  businessCategory: {
    type: String
  },
  businessType: {
    type: String
  },
  city: {
    type: String
  },
  state: {
    type: String
  },
  country: {
    type: String
  },
  address: {
    type: String
  },
  zipcode: {
    type: String
  },
  currency: {
    type: String,
    default: 'INR'
  },
  businessDescription: {
    type: String
  },
  billingName: {
    type: String
  },
  billingAddress: {
    type: String
  },
  billingCountry: {
    type: String
  },
  billingState: {
    type: String
  },
  billingCity: {
    type: String
  },
  billingZipcode: {
    type: String
  },
  mobileNumber: {
    type: String
  },
  emailId: {
    type: String
  },
  taxType: {
    type: String
  },
  billingTaxId: {
    type: String
  },
  gst: {
    type: String
  },
  website: {
    type: String
  },
  referralCode: {
    type: String
  },
  clientId: {
    type: String
  },
  trialId: {
    type: String
  },
  isActive: {
    type: Boolean,
    default: true
  },
  isApproved: {
    type: Boolean,
    default: true
  },
  approvalStatus: {
    type: String,
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'APPROVED'
  },
  wabaApprovalStatus: {
    type: String,
    enum: ['NONE', 'PENDING', 'APPROVED', 'REJECTED'],
    default: 'NONE'
  },
  tenantWhatsAppConnected: {
    type: Boolean,
    default: false
  },
  isEmailVerified: {
    type: Boolean,
    default: false
  },
  isPhoneVerified: {
    type: Boolean,
    default: false
  },
  subscriptionPlan: {
    type: String,
    enum: ['free', 'basic', 'growth', 'professional', 'corporate', 'enterprise', 'premium', 'custom'],
    default: 'free'
  },
  planName: {
    type: String,
    default: 'Standard'
  },
  credits: {
    type: Number,
    default: 0,
    min: [0, 'Credits cannot be negative']
  },
  reservedCredits: {
    type: Number,
    default: 0,
    min: [0, 'Reserved credits cannot be negative']
  },
  // WhatsApp Meta messaging limit tier (e.g., '2,000', 'TIER_2K')
  messageLimitTier: {
    type: String
  },
  // Custom WhatsApp Template / Conversation Pricing (Overrides Default Meta Rates)
  customPricing: {
    enabled: {
      type: Boolean,
      default: false
    },
    rates: {
      marketing: { type: Number, default: null },
      utility: { type: Number, default: null },
      authentication: { type: Number, default: null },
      service: { type: Number, default: null }
    },
    updatedAt: {
      type: Date,
      default: Date.now
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  // Low balance alert tracking
  lowBalanceThreshold: {
    type: Number,
    default: 200
  },
  lowBalanceAlertSent: {
    type: Boolean,
    default: false
  },
  // Category-wise lifetime and current month counters
  messageUsage: {
    marketing: {
      sentCount: { type: Number, default: 0 },
      deliveredCount: { type: Number, default: 0 },
      costDeducted: { type: Number, default: 0 }
    },
    utility: {
      sentCount: { type: Number, default: 0 },
      deliveredCount: { type: Number, default: 0 },
      costDeducted: { type: Number, default: 0 }
    },
    authentication: {
      sentCount: { type: Number, default: 0 },
      deliveredCount: { type: Number, default: 0 },
      costDeducted: { type: Number, default: 0 }
    },
    service: {
      sentCount: { type: Number, default: 0 },
      deliveredCount: { type: Number, default: 0 },
      costDeducted: { type: Number, default: 0 },
      freeTierUsed: { type: Number, default: 0 }
    },
    totalMessages: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 }
  },
  subscriptionEndDate: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  },
  timezone: {
    type: String,
    default: '(GMT+05:30) India Standard Time'
  },
  language: {
    type: String,
    default: 'English (United States)'
  },
  // WhatsApp Channel Tier: 'free_qr' (Normal WhatsApp via QR) or 'meta_pro' (Meta Cloud API)
  whatsappChannelType: {
    type: String,
    enum: ['free_qr', 'meta_pro'],
    default: 'meta_pro'
  },
  // OTP fields for authentication
  otp: {
    type: String,
    select: false
  },
  otpExpiry: {
    type: Date,
    select: false
  },
  otpAttempts: {
    type: Number,
    default: 0,
    select: false
  },
  otpBlockedUntil: {
    type: Date,
    select: false
  },
  // Refresh token for JWT refresh mechanism
  refreshToken: {
    type: String,
    select: false
  },
  // Security: Track last login
  lastLogin: {
    type: Date
  },
  // WhatsApp Configuration tied to this specific user
  whatsappConfig: {
    wabaId: { type: String },
    phoneNumberId: { type: String },
    accessToken: { type: String }
  },
  // Password reset fields
  resetPasswordToken: {
    type: String,
    select: false
  },
  resetPasswordExpire: {
    type: Date,
    select: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Ensure credits and reservedCredits are never negative before validation and save
UserSchema.pre('validate', function(next) {
  if (typeof this.credits === 'number' && this.credits < 0) {
    this.credits = 0;
  }
  if (typeof this.reservedCredits === 'number' && this.reservedCredits < 0) {
    this.reservedCredits = 0;
  }
  next();
});

UserSchema.pre('save', function(next) {
  if (typeof this.credits === 'number' && this.credits < 0) {
    this.credits = 0;
  }
  if (typeof this.reservedCredits === 'number' && this.reservedCredits < 0) {
    this.reservedCredits = 0;
  }
  next();
});

// Query Middleware: ensure any update operation cannot set credits below 0
UserSchema.pre(['findOneAndUpdate', 'findByIdAndUpdate', 'updateOne', 'updateMany'], function(next) {
  const update = this.getUpdate();
  if (!update) return next();

  if (update.$set) {
    if (typeof update.$set.credits === 'number' && update.$set.credits < 0) {
      update.$set.credits = 0;
    }
    if (typeof update.$set.reservedCredits === 'number' && update.$set.reservedCredits < 0) {
      update.$set.reservedCredits = 0;
    }
  }

  if (typeof update.credits === 'number' && update.credits < 0) {
    update.credits = 0;
  }
  if (typeof update.reservedCredits === 'number' && update.reservedCredits < 0) {
    update.reservedCredits = 0;
  }

  next();
});

// Post-query Middleware: if updated document has negative credits, immediately clamp in DB
UserSchema.post(['findOneAndUpdate', 'findByIdAndUpdate', 'updateOne'], async function(res) {
  if (res && ((typeof res.credits === 'number' && res.credits < 0) || (typeof res.reservedCredits === 'number' && res.reservedCredits < 0))) {
    const fix = {};
    if (res.credits < 0) fix.credits = 0;
    if (res.reservedCredits < 0) fix.reservedCredits = 0;
    try {
      await this.model.findByIdAndUpdate(res._id, { $set: fix });
    } catch (_) {}
  }
});

// Encrypt password using bcrypt before saving
UserSchema.pre('save', async function(next) {
  // Only hash password if it's new or modified
  if (!this.isModified('password')) {
    return next(); // CRITICAL: Return here to prevent re-hashing
  }
  
  if (this.password) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
  
  next();
});

// Method to compare entered password with hashed password
UserSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Generate JWT Access Token
UserSchema.methods.getSignedJwtToken = function() {
  return jwt.sign(
    { id: this._id, email: this.email, role: this.role, tenantId: this.tenantId || this._id },
    process.env.JWT_SECRET || 'your-secret-key',
    {
      expiresIn: process.env.JWT_EXPIRE || '24h'
    }
  );
};

// Generate JWT Refresh Token
UserSchema.methods.getRefreshToken = function() {
  const refreshToken = jwt.sign(
    { id: this._id },
    process.env.JWT_REFRESH_SECRET || 'your-refresh-secret-key',
    {
      expiresIn: process.env.JWT_REFRESH_EXPIRE || '7d'
    }
  );
  
  return refreshToken;
};

// Generate and hash password reset token
UserSchema.methods.getResetPasswordToken = function() {
  // Generate token
  const resetToken = crypto.randomBytes(20).toString('hex');

  // Hash token and set to resetPasswordToken field
  this.resetPasswordToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  // Set expire (10 minutes)
  this.resetPasswordExpire = Date.now() + 10 * 60 * 1000;

  return resetToken;
};

module.exports = mongoose.model('User', UserSchema);
