import { getSettings, updateSettings } from '../services/settings.js';
import { storageDriver } from '../services/storage.js';
import { env } from '../config/env.js';

export async function publicSettings(_req, res) {
  const s = await getSettings();
  res.json({
    settings: {
      branding: s.branding,
      content: {
        ...s.content,
        heroCarousel: {
          ...s.content.heroCarousel,
          banners: (s.content.heroCarousel?.banners || []).filter((b) => b.enabled !== false && b.image),
        },
      },
      store: {
        deliveryFee: s.store.deliveryFee,
        freeDeliveryThreshold: s.store.freeDeliveryThreshold,
        flashDeal: s.store.flashDeal,
        catalog: s.store.catalog,
      },
      apps: s.apps,
      payments: {
        methods: s.payments.methods.filter((m) => m.enabled).map(({ key, label, description }) => ({ key, label, description })),
      },
      marketplace: {
        commissionEnabled: s.marketplace.commissionEnabled,
        commissionPercent: s.marketplace.commissionPercent,
        shareCustomerContactWithVendor: s.marketplace.shareCustomerContactWithVendor,
        fulfillmentMode: s.marketplace.fulfillmentMode,
        requireProductApproval: s.marketplace.requireProductApproval,
        boostEnabled: s.marketplace.boostEnabled,
        boostDailyRate: s.marketplace.boostDailyRate,
        boostMinDays: s.marketplace.boostMinDays,
        boostMaxDays: s.marketplace.boostMaxDays,
        escrowEnabled: s.marketplace.escrowEnabled,
        minPayoutAmount: s.marketplace.minPayoutAmount,
        hubs: s.marketplace.hubs,
      },
    },
  });
}

export async function adminSettings(_req, res) {
  res.json({
    settings: await getSettings(),
    integrations: {
      storage: storageDriver,
      paystackConfigured: Boolean(env.paystack.secretKey),
      paystackMode: env.paystack.secretKey.startsWith('sk_live') ? 'live' : env.paystack.secretKey ? 'test' : null,
      webhookUrl: `${env.publicApiUrl}/api/payments/paystack/webhook`,
    },
  });
}

export async function saveSettings(req, res) {
  res.json({ settings: await updateSettings(req.body) });
}
