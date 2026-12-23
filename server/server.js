const express = require('express');
const dotenv = require('dotenv');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const path = require('path');
const fs = require('fs');
const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./config/swagger');
const connectDB = require('./config/database');
const { errorHandler } = require('./middleware/errorHandler');
const { globalLogMiddleware, setupAxiosInterceptors } = require('./utils/apiLogger');
const { createServer } = require('http');
const { initializeSocket } = require('./config/socket');

// Load env vars
dotenv.config({ path: path.join(__dirname, '.env') });

// Connect to database
connectDB().then(async () => {
  // One-time migration: ensure existing users have isApproved=true
  // (New users created after this will default to false and need admin approval)
  try {
    const mongoose = require('mongoose');
    const result = await mongoose.connection.db.collection('users').updateMany(
      { isApproved: { $exists: false } },
      { $set: { isApproved: true } }
    );
    if (result.modifiedCount > 0) {
      console.log(`✅ Migration: Set isApproved=true for ${result.modifiedCount} existing users`);
    }

    // Role Migration: Set missing tenantId users to ADMIN
    const roleResult = await mongoose.connection.db.collection('users').updateMany(
      { tenantId: { $exists: false } },
      { $set: { role: 'ADMIN' } }
    );
    if (roleResult.modifiedCount > 0) {
      console.log(`✅ Migration: Set role='ADMIN' for ${roleResult.modifiedCount} existing users`);
    }

    // Negative Credits Cleanup Migration: ensure no user remains with negative balance
    const negCreditsResult = await mongoose.connection.db.collection('users').updateMany(
      { credits: { $lt: 0 } },
      { $set: { credits: 0 } }
    );
    if (negCreditsResult.modifiedCount > 0) {
      console.log(`✅ Migration: Reset negative credits to 0 for ${negCreditsResult.modifiedCount} users`);
    }

    // Multi-tenant Chat Index Migration: ensure legacy global unique index 'phone_1' on chats is removed
    try {
      const chatIndexes = await mongoose.connection.db.collection('chats').indexes();
      const legacyPhoneIdx = chatIndexes.find(i => i.name === 'phone_1' && i.unique);
      if (legacyPhoneIdx) {
        await mongoose.connection.db.collection('chats').dropIndex('phone_1');
        console.log('✅ Migration: Dropped legacy global unique phone_1 index from chats collection');
      }
    } catch (idxErr) {
      // index already dropped or non-existent
    }

    // Auto-Sync Migration: Sync connected WhatsApp channels (verified name, phone, token) to User profiles
    try {
      const channels = await mongoose.connection.db.collection('channels').find({
        activeWhatsappPhoneNumberId: { $exists: true, $ne: null }
      }).toArray();

      for (const ch of channels) {
        if (!ch.tenantId) continue;
        const verifiedName = ch.name && ch.name !== 'WhatsApp Business' && ch.name !== 'Default WhatsApp Channel' && ch.name !== 'Test Channel' && ch.name !== 'Node Test Channel' ? ch.name : null;
        const updateObj = {};

        if (verifiedName) {
          updateObj.businessName = verifiedName;
        }
        if (ch.phoneNumber) {
          updateObj.phone = ch.phoneNumber;
        }
        if (ch.activeWhatsappPhoneNumberId) {
          updateObj['whatsappConfig.phoneNumberId'] = ch.activeWhatsappPhoneNumberId;
        }
        if (ch.metaAccessToken) {
          updateObj['whatsappConfig.accessToken'] = ch.metaAccessToken;
        }
        if (ch.metadata?.wabaId) {
          updateObj['whatsappConfig.wabaId'] = ch.metadata.wabaId;
        }

        // Always protect and guarantee connected state for verified Meta channels
        if (ch.activeWhatsappPhoneNumberId && (ch.metaAccessToken || ch.metadata?.wabaId)) {
          updateObj.whatsappChannelType = 'meta_pro';
          updateObj.tenantWhatsAppConnected = true;
          updateObj.wabaApprovalStatus = 'APPROVED';
          updateObj.approvalStatus = 'APPROVED';
          updateObj.isApproved = true;
        }

        if (Object.keys(updateObj).length > 0) {
          await mongoose.connection.db.collection('users').updateOne(
            { _id: ch.tenantId },
            { $set: updateObj }
          );
        }
      }
      console.log(`✅ Migration: Auto-synced WhatsApp channels to user profiles (${channels.length} channels checked)`);
    } catch (syncErr) {
      console.warn('Channel to User auto-sync warning:', syncErr.message);
    }
  } catch (err) {
    console.error('Migration warning (non-fatal):', err.message);
  }
});

// Initialize automation delay queue worker
const { startDelayQueueWorker } = require('./queues/delayQueue');
startDelayQueueWorker();

// Auto-restore Baileys QR WhatsApp sessions on boot
try {
  const { restoreActiveSessions } = require('./services/qrWhatsappService');
  restoreActiveSessions();
} catch (qrBootErr) {
  console.warn('QR sessions auto-restore warning:', qrBootErr.message);
}

// Auto-resume active Free QR campaigns on boot & start scheduled campaigns poller
setTimeout(async () => {
  try {
    const { autoResumeActiveCampaigns, checkAndTriggerScheduledCampaigns } = require('./services/freeQrCampaignService');
    if (autoResumeActiveCampaigns) {
      await autoResumeActiveCampaigns();
    }
    // Poll for due scheduled campaigns every 30 seconds
    if (checkAndTriggerScheduledCampaigns) {
      checkAndTriggerScheduledCampaigns();
      setInterval(() => {
        checkAndTriggerScheduledCampaigns().catch(() => {});
      }, 30000);
    }
  } catch (campBootErr) {
    console.warn('Free QR campaigns boot/scheduled worker warning:', campBootErr.message);
  }
}, 10000);

const app = express();

// Only create HTTP server and Socket.IO in non-serverless environment
//  uses AWS Lambda which sets AWS_LAMBDA_FUNCTION_NAME
const isServerless = process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.VERCEL;
let httpServer;
let io;

if (!isServerless) {
  httpServer = createServer(app);
  io = initializeSocket(httpServer);
} else {
  // In serverless, just use app directly
  httpServer = null;
  io = null;
}

// ================== MIDDLEWARE ==================

// CORS configuration for production and development
const corsOptions = {
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);

    const isLocalhost =
      origin.startsWith('http://localhost:') ||
      origin.startsWith('https://localhost:') ||
      origin.startsWith('http://127.0.0.1:');

    const isMessbee =
      origin === 'https://messbee.com' ||
      origin.endsWith('.messbee.com');

    const isVercel = origin.endsWith('.vercel.app');

    if (isLocalhost || isMessbee || isVercel) {
      callback(null, true);
    } else {
      callback(new Error(`Not allowed by CORS: ${origin}`));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Cookie']
};

app.use(cors(corsOptions));

app.use(cookieParser());
app.use(express.json({
  verify: (req, res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));
app.use(express.urlencoded({ extended: true }));

// Handle OPTIONS method for all routes (CORS preflight)
app.options('*', cors(corsOptions));

// No global rate limit as per user request

// Global request logger — logs every request to logs/api.log after response is sent
// Safe: uses res.on('finish'), never blocks or modifies req/res
if (typeof globalLogMiddleware === 'function') {
  app.use(globalLogMiddleware);
}

// Axios interceptor — logs all OUTGOING external API calls (Meta, Razorpay, etc.)
if (typeof setupAxiosInterceptors === 'function') {
  setupAxiosInterceptors();
}

// Middleware to handle trailing slashes - strip them from URLs
app.use((req, res, next) => {
  if (req.path !== '/' && req.path.endsWith('/')) {
    req.url = req.url.slice(0, -1);
  }
  next();
});

// Static file serving — mount both the effective upload directory and local uploads fallback.
// This guarantees that avatar and uploaded media are accessible via /uploads/ regardless of environment.
const effectiveUploadDir = process.env.UPLOAD_PATH && fs.existsSync(process.env.UPLOAD_PATH)
  ? process.env.UPLOAD_PATH
  : path.join(__dirname, 'uploads');
app.use('/uploads', express.static(effectiveUploadDir));
app.use('/api/uploads', express.static(effectiveUploadDir));
if (effectiveUploadDir !== path.join(__dirname, 'uploads')) {
  app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
  app.use('/api/uploads', express.static(path.join(__dirname, 'uploads')));
}

// ================== SWAGGER DOCS ==================

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Messbee API Documentation'
}));

// ================== ROUTES ==================

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Health check endpoint
 *     tags: [System]
 *     responses:
 *       200:
 *         description: Server is running
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: OK
 *                 message:
 *                   type: string
 *                   example: Server is running
 */

// Routes

app.use('/api/auth', require('./routes/authRoutes'));
app.post('/user/login/:login_type', require('./controllers/authController').socialLogin);
app.post('/api/user/login/:login_type', require('./controllers/authController').socialLogin); // Authentication routes
app.use('/api/users', require('./routes/userRoutes'));
app.use('/api/contacts', require('./routes/contactRoutes'));
app.use('/api/contact-groups', require('./routes/contactGroupRoutes'));
app.use('/api/campaigns', require('./routes/campaignRoutes'));
app.use('/api/chats', require('./routes/chatRoutes'));
app.use('/api/analytics', require('./routes/analyticsRoutes'));
app.use('/api/performance', require('./routes/performanceRoutes'));
app.use('/api/automation', require('./routes/automationRoutes'));
app.use('/api/whatsapp', require('./routes/whatsappRoutes')); // WhatsApp Business API routes
app.use('/api/quick-replies', require('./routes/quickReplyRoutes'));
app.use('/api/custom-fields', require('./routes/customFieldRoutes'));
app.use('/api/labels', require('./routes/labelRoutes'));
app.use('/api/statuses', require('./routes/statusRoutes'));
app.use('/api/media', require('./routes/mediaRoutes'));
app.use('/api/settings', require('./routes/settingsRoutes'));
app.use('/api/tenant-settings', require('./routes/tenantSettingsRoutes'));
app.use('/api/commerce', require('./routes/commerceRoutes'));
app.use('/api/dev', require('./routes/devApiRoutes'));
app.use('/api/billing', require('./routes/billingRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes')); // Notification routes
app.use('/api/webhook', require('./routes/webhookRoutes')); // Webhook routes (/api/webhook)
app.use('/webhook', require('./routes/webhookRoutes')); // Root webhook fallback (/webhook)
app.use('/api/qr-whatsapp', require('./routes/qrWhatsappRoutes')); // WhatsApp Web QR for Free Tier
app.use('/api/super-admin', require('./routes/superAdminRoutes')); // Super Admin Approval Service

// ================== INVENTORY & BILLING ROUTES ==================
app.use('/api/categories', require('./routes/categoryRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/suppliers', require('./routes/supplierRoutes'));
app.use('/api/customers', require('./routes/customerRoutes'));
app.use('/api/purchases', require('./routes/purchaseRoutes'));
app.use('/api/purchase-workflow', require('./routes/purchaseWorkflowRoutes'));
app.use('/api/sales', require('./routes/salesRoutes'));
app.use('/api/sales-workflow', require('./routes/salesWorkflowRoutes'));
app.use('/api/customer-finance', require('./routes/customerFinanceRoutes'));
app.use('/api/accounting', require('./routes/accountingRoutes'));
app.use('/api/inventory', require('./routes/inventoryRoutes'));
app.use('/api/warehouses', require('./routes/warehouseRoutes'));
app.use('/api/batches', require('./routes/batchRoutes'));
app.use('/api/stock-transfers', require('./routes/stockTransferRoutes'));
app.use('/api/stock-counts', require('./routes/stockCountRoutes'));
app.use('/api/reports', require('./routes/reportsRoutes'));

// ================== UNIVERSAL SLOT BOOKING ENGINE ==================
app.use('/api/entities', require('./routes/entityRoutes'));

// ================== BUSINESS OS & MESSBEE NETWORK ==================
app.use('/api/business-os', require('./routes/businessOsRoutes'));

// ================== TEMP DEV FIX (REMOVE AFTER USE) ==================
// Fixes isEmailVerified + password for a user — local dev only
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/dev/fix-user/:email', async (req, res) => {
    try {
      const bcrypt = require('bcryptjs');
      const mongoose = require('mongoose');
      const email = decodeURIComponent(req.params.email);
      const newPassword = req.query.pw || 'Rahul123@';

      const user = await mongoose.connection.db.collection('users').findOne({ email });
      if (!user) return res.json({ success: false, message: 'User not found: ' + email });

      const before = {
        isEmailVerified: user.isEmailVerified,
        isActive: user.isActive,
        isApproved: user.isApproved,
        role: user.role
      };

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(newPassword, salt);

      await mongoose.connection.db.collection('users').updateOne(
        { email },
        { $set: { isEmailVerified: true, isActive: true, isApproved: true, password: hashedPassword } }
      );

      res.json({
        success: true,
        message: `Fixed user: ${email}`,
        before,
        after: { isEmailVerified: true, isActive: true, isApproved: true },
        newPassword,
        note: 'REMOVE THIS ENDPOINT AFTER USE!'
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
}

// ================== HEALTH CHECK ==================



app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running' });
});

app.use(errorHandler);

const PORT = process.env.PORT || 5000;

// Only start server if not in serverless environment
if (!isServerless && httpServer) {

  let _retries = 3;

  const startServer = () => {
    httpServer.listen(PORT, () => {
      console.log('=====================================');
      console.log(`⚙️  Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`🌐 Server: http://localhost:${PORT}`);
      console.log(`📚 API Docs: http://localhost:${PORT}/api-docs`);
      console.log('=====================================\n');
    });
  };

  // ── Handle port already in use — auto-retry ───────────────────────────────
  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && _retries > 0) {
      _retries--;
      console.warn(`⚠️  Port ${PORT} in use. Retrying in 1s… (${_retries} attempt(s) left)`);
      httpServer.close();
      setTimeout(startServer, 1000);
    } else {
      console.error(`❌ Server error: ${err.message}`);
      process.exit(1);
    }
  });

  // ── Graceful shutdown so port is released cleanly on nodemon restart ──────
  const shutdown = (signal) => {
    console.log(`\n🛑 ${signal} — shutting down gracefully…`);
    httpServer.close(() => {
      console.log('✅ Port released. Bye!');
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (err) => {
    console.error('⚠️ Unhandled Rejection (non-fatal):', err?.stack || err?.message || err);
  });

  startServer();
}

// Export app for  serverless
module.exports = app;
