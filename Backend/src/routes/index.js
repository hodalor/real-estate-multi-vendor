import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { protect, optionalAuth, adminOnly, vendorOnly, loadVendor, requirePermission } from '../middleware/auth.js';
import * as auth from '../controllers/authController.js';
import * as categories from '../controllers/categoryController.js';
import * as products from '../controllers/productController.js';
import * as orders from '../controllers/orderController.js';
import * as admin from '../controllers/adminController.js';
import * as promotions from '../controllers/promotionController.js';
import * as settings from '../controllers/settingsController.js';
import * as payments from '../controllers/paymentController.js';
import * as vendors from '../controllers/vendorController.js';
import * as boosts from '../controllers/boostController.js';
import * as reviews from '../controllers/reviewController.js';
import * as messages from '../controllers/messageController.js';
import * as disputes from '../controllers/disputeController.js';
import * as staff from '../controllers/staffController.js';
import * as wishlist from '../controllers/wishlistController.js';
import * as returns from '../controllers/returnController.js';
import * as inquiries from '../controllers/inquiryController.js';
import * as reports from '../controllers/reportController.js';
import * as savedSearches from '../controllers/savedSearchController.js';
import * as chats from '../controllers/chatController.js';
import * as cron from '../controllers/cronController.js';
import { uploadImages, uploadMiddleware } from '../controllers/uploadController.js';
import { env } from '../config/env.js';
import { GHANA_REGIONS, GHANA_CITIES, GHANA_SUBURBS } from '../data/ghanaLocations.js';

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const otpLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false });

router.get('/health', (_req, res) =>
  res.json({
    status: 'ok',
    service: 'novahomes-api',
    time: new Date(),
    paystack: Boolean(env.paystack.secretKey),
    email: Boolean(env.email.resendApiKey),
    sms: Boolean(env.sms.hubtelClientId),
    gcs: Boolean(env.gcs.bucket),
    fcm: Boolean(env.fcmServerKey),
    firebase: Boolean(env.firebase.webApiKey),
    cron: Boolean(env.cronSecret),
    sentry: Boolean(env.sentryDsn),
    chat: true,
  })
);

// External cron (Cloud Scheduler) — keep instance warm sweeps reliable
router.get('/cron/run', cron.cronAuth, cron.runAll);
router.post('/cron/run', cron.cronAuth, cron.runAll);
router.post('/cron/payments', cron.cronAuth, cron.runPayments);
router.post('/cron/sla', cron.cronAuth, cron.runSla);
router.post('/cron/boosts', cron.cronAuth, cron.runBoosts);
router.post('/cron/listings', cron.cronAuth, cron.runListings);
router.post('/cron/alerts', cron.cronAuth, cron.runAlerts);

// Store configuration
router.get('/settings', settings.publicSettings);
router.get('/locations/ghana', (_req, res) => res.json({ regions: GHANA_REGIONS, cities: GHANA_CITIES, suburbs: GHANA_SUBURBS }));

// Auth
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/otp/send', otpLimiter, auth.sendOtp);
router.post('/auth/otp/verify', otpLimiter, auth.verifyOtp);
router.post('/auth/firebase', authLimiter, auth.firebaseAuth);
router.post('/auth/login', authLimiter, auth.login);
router.post('/auth/admin/login', authLimiter, auth.adminLogin);
router.post('/auth/forgot-password', authLimiter, auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, auth.resetPassword);
router.post('/auth/verify-email', authLimiter, auth.verifyEmail);
router.get('/auth/me', protect, auth.me);
router.patch('/auth/me', protect, auth.updateMe);
router.patch('/auth/me/password', protect, auth.changePassword);
router.post('/auth/resend-verification', protect, auth.resendVerification);
router.post('/auth/push-token', protect, auth.registerPushToken);

// Catalog (public)
router.get('/categories', optionalAuth, categories.listCategories);
router.get('/categories/:idOrSlug', categories.getCategory);
router.post('/categories/propose', protect, categories.proposeCategory);
router.get('/products', optionalAuth, products.listProducts);
router.get('/products/map', optionalAuth, products.listMapPins);
router.get('/products/brands', products.listBrands);
router.get('/products/features', products.listPropertyFeatures);
router.get('/products/:idOrSlug', optionalAuth, products.getProduct);
router.get('/products/:productId/reviews', reviews.listProductReviews);
router.post('/products/:productId/reviews', protect, reviews.createReview);
router.get('/promotions', promotions.listLivePromotions);
router.get('/combos/:id', promotions.getPublicCombo);

// Vendors (public + apply) — /me before :idOrSlug
router.get('/vendors', vendors.listPublicVendors);
router.post('/vendors/apply', protect, vendors.applyVendor);
router.get('/vendors/me/profile', protect, vendors.myVendor);
router.patch('/vendors/me/profile', protect, vendors.updateMyVendor);
router.get('/vendors/:vendorId/reviews', reviews.listVendorReviews);
router.post('/vendors/:vendorId/reviews', protect, reviews.createVendorReview);
router.get('/vendors/:idOrSlug', vendors.publicVendorProfile);

// Customer orders & payments
router.post('/orders/quote', orders.quote);
router.post('/orders', protect, orders.createOrder);
router.get('/orders/mine', protect, orders.myOrders);
router.get('/orders/:id', protect, orders.getOrder);
router.post('/orders/:id/cancel', protect, orders.cancelMyOrder);
router.post('/orders/:id/pay', protect, orders.payOrder);
router.post('/orders/:id/confirm-receipt', protect, vendors.confirmReceipt);
router.get('/orders/:orderId/messages', protect, messages.listMessages);
router.post('/orders/:orderId/messages', protect, messages.postMessage);
router.post('/orders/:orderId/disputes', protect, disputes.openDispute);
router.post('/orders/:orderId/returns', protect, returns.openReturn);
router.get('/returns/mine', protect, returns.myReturns);
router.post('/inquiries', protect, inquiries.createInquiry);
router.get('/inquiries/mine', protect, inquiries.myInquiries);
router.patch('/inquiries/:id', protect, inquiries.customerRespondInquiry);
router.post('/reports', protect, reports.createReport);
router.get('/saved-searches', protect, savedSearches.listSavedSearches);
router.post('/saved-searches', protect, savedSearches.createSavedSearch);
router.delete('/saved-searches/:id', protect, savedSearches.deleteSavedSearch);
router.post('/chats', protect, chats.createOrOpen);
router.get('/chats', protect, chats.myConversations);
router.get('/chats/unread', protect, chats.getUnread);
router.get('/chats/:id', protect, chats.getConversation);
router.get('/chats/:id/messages', protect, chats.listChatMessages);
router.post('/chats/:id/messages', protect, chats.sendChatMessage);
router.post('/chats/:id/read', protect, chats.readChat);
router.get('/wishlist', protect, wishlist.listWishlist);
router.post('/wishlist/:productId', protect, wishlist.addWishlist);
router.delete('/wishlist/:productId', protect, wishlist.removeWishlist);
router.get('/payments/verify/:reference', protect, orders.verifyPayment);
router.post('/payments/paystack/webhook', payments.paystackWebhook);

// Authenticated uploads (vendors + customers for KYC / POP)
router.post('/uploads', apiLimiter, protect, uploadMiddleware, uploadImages);

// ---------- Vendor portal ----------
const v = Router();
v.use(protect, vendorOnly, loadVendor);
v.get('/dashboard', vendors.vendorDashboard);
v.get('/orders', vendors.vendorOrders);
v.get('/orders/:id', vendors.vendorOrderDetail);
v.patch('/orders/:id', vendors.vendorUpdateOrder);
v.get('/products', products.vendorListProducts);
v.post('/products', products.createProduct);
v.patch('/products/:id', products.updateProduct);
v.delete('/products/:id', products.deleteProduct);
v.post('/products/:id/stock', products.adjustStock);
v.get('/finance', vendors.vendorFinance);
v.post('/payouts', vendors.requestPayout);
v.get('/reminders', vendors.vendorReminders);
v.get('/boosts/quote', boosts.quoteBoost);
v.post('/boosts/online', boosts.createOnlineBoost);
v.post('/boosts/manual', boosts.createManualBoost);
v.get('/boosts', boosts.myBoosts);
v.get('/boosts/verify/:reference', boosts.verifyBoostPayment);
v.get('/inquiries', inquiries.vendorListInquiries);
v.patch('/inquiries/:id', inquiries.vendorUpdateInquiry);
router.use('/vendor', v);

// ---------- Admin ----------
const a = Router();
a.use(protect, adminOnly);
a.post('/uploads', uploadMiddleware, uploadImages);

a.get('/permissions', requirePermission('users.view', 'users.manage', 'dashboard.view'), staff.permissionMeta);
a.get('/staff', requirePermission('users.view', 'users.manage'), staff.listStaff);
a.get('/staff/assignable', requirePermission('orders.assign', 'moderation.assign', 'vendors.assign', 'disputes.assign', 'users.view'), staff.listAssignableStaff);
a.get('/staff/:id', requirePermission('users.view', 'users.manage'), staff.getStaff);
a.post('/staff', requirePermission('users.manage'), staff.createStaff);
a.patch('/staff/:id', requirePermission('users.manage'), staff.updateStaff);

a.get('/settings', requirePermission('settings.view', 'settings.manage'), settings.adminSettings);
a.patch('/settings', requirePermission('settings.manage'), settings.saveSettings);
a.get('/categories/pending/list', requirePermission('moderation.categories', 'categories.view'), categories.adminPendingCategories);
a.post('/categories', requirePermission('categories.manage'), categories.createCategory);
a.patch('/categories/:id', requirePermission('categories.manage'), categories.updateCategory);
a.delete('/categories/:id', requirePermission('categories.manage'), categories.deleteCategory);
a.post('/categories/:id/review', requirePermission('moderation.categories'), categories.adminReviewCategory);
a.get('/products/pending/list', requirePermission('moderation.products'), products.adminPendingProducts);
a.post('/products', requirePermission('products.manage'), products.createProduct);
a.patch('/products/:id', requirePermission('products.manage', 'moderation.products'), products.updateProduct);
a.delete('/products/:id', requirePermission('products.manage'), products.deleteProduct);
a.post('/products/:id/stock', requirePermission('products.manage'), products.adjustStock);
a.post('/products/:id/review', requirePermission('moderation.products'), products.adminApproveProduct);
a.post('/products/:id/assign', requirePermission('moderation.assign', 'moderation.view_all'), staff.assignProduct);
a.get('/promotions', requirePermission('promotions.view', 'promotions.manage'), promotions.adminListPromotions);
a.post('/promotions', requirePermission('promotions.manage'), promotions.createPromotion);
a.get('/promotions/:id', requirePermission('promotions.view', 'promotions.manage'), promotions.adminGetPromotion);
a.patch('/promotions/:id', requirePermission('promotions.manage'), promotions.updatePromotion);
a.delete('/promotions/:id', requirePermission('promotions.manage'), promotions.deletePromotion);
a.post('/promotions/:id/combos', requirePermission('promotions.manage'), promotions.createCombo);
a.patch('/combos/:id', requirePermission('promotions.manage'), promotions.updateCombo);
a.post('/combos/:id/collage', requirePermission('promotions.manage'), promotions.regenerateCollage);
a.delete('/combos/:id', requirePermission('promotions.manage'), promotions.deleteCombo);
a.get('/orders', requirePermission('orders.view', 'orders.manage'), orders.listOrders);
a.patch('/orders/:id', requirePermission('orders.manage'), orders.updateOrderStatus);
a.post('/orders/:id/receive-hub', requirePermission('orders.hub', 'orders.manage'), orders.receiveAtHub);
a.post('/orders/:id/assign', requirePermission('orders.assign', 'orders.view_all'), staff.assignOrder);
a.post('/orders/:id/refund', requirePermission('orders.manage', 'finance.manage', 'payouts.manage'), payments.adminRefundOrder);
a.post('/orders/:orderId/remind', requirePermission('orders.manage'), vendors.adminRemindVendor);
a.get('/returns', requirePermission('orders.view', 'disputes.view'), returns.adminListReturns);
a.post('/returns/:id/resolve', requirePermission('orders.manage', 'disputes.resolve'), returns.adminResolveReturn);
a.get('/disputes', requirePermission('disputes.view', 'disputes.resolve'), disputes.adminListDisputes);
a.post('/disputes/:id/resolve', requirePermission('disputes.resolve'), disputes.adminResolveDispute);
a.post('/disputes/:id/assign', requirePermission('disputes.assign', 'disputes.view_all'), staff.assignDispute);
a.get('/dashboard', requirePermission('dashboard.view'), admin.dashboard);
a.get('/finance', requirePermission('finance.view', 'finance.manage'), admin.finance);
a.get('/expenses', requirePermission('finance.view', 'finance.manage'), admin.listExpenses);
a.post('/expenses', requirePermission('finance.manage'), admin.createExpense);
a.patch('/expenses/:id', requirePermission('finance.manage'), admin.updateExpense);
a.delete('/expenses/:id', requirePermission('finance.manage'), admin.deleteExpense);
a.get('/customers', requirePermission('customers.view', 'customers.manage'), admin.listCustomers);
a.post('/customers/:id/toggle', requirePermission('customers.manage'), admin.toggleCustomer);
a.get('/vendors', requirePermission('vendors.view', 'vendors.approve'), vendors.adminListVendors);
a.get('/vendors/:id', requirePermission('vendors.view', 'vendors.approve'), vendors.adminGetVendor);
a.patch('/vendors/:id', requirePermission('vendors.approve'), vendors.adminReviewVendor);
a.post('/vendors/:id/assign', requirePermission('vendors.assign', 'vendors.view_all'), staff.assignVendor);
a.get('/payouts', requirePermission('payouts.view', 'payouts.manage'), vendors.adminListPayouts);
a.patch('/payouts/:id', requirePermission('payouts.manage'), vendors.adminProcessPayout);
a.get('/boosts', requirePermission('boosts.view', 'boosts.manage'), boosts.adminListBoosts);
a.post('/boosts/:id/review', requirePermission('boosts.manage'), boosts.adminReviewBoost);
a.get('/inquiries', requirePermission('customers.view', 'vendors.view', 'orders.view'), inquiries.adminListInquiries);
a.get('/reports', requirePermission('moderation.products', 'products.manage', 'moderation.view_all'), reports.adminListReports);
a.patch('/reports/:id', requirePermission('moderation.products', 'products.manage'), reports.adminReviewReport);
router.use('/admin', a);

export default router;
