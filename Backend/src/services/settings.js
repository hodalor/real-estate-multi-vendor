import Settings, { DEFAULT_SETTINGS } from '../models/Settings.js';
import { ApiError } from '../utils/ApiError.js';

let cache = null;

function mergeChannels(saved = []) {
  return DEFAULT_SETTINGS.payments.channels.map((def) => {
    const s = saved.find((c) => c.key === def.key);
    return { ...def, enabled: s ? Boolean(s.enabled) && def.implemented : def.enabled };
  });
}

function mergePages(saved = [], defaults = []) {
  const bySlug = new Map((saved || []).filter((p) => p?.slug).map((p) => [p.slug, p]));
  const stub = /write your/i;
  for (const def of defaults) {
    const cur = bySlug.get(def.slug);
    if (!cur || !cur.body || stub.test(cur.body)) bySlug.set(def.slug, { ...def, ...cur, body: def.body, title: cur?.title || def.title });
  }
  return [...bySlug.values()];
}

function mergeMethods(saved = []) {
  return DEFAULT_SETTINGS.payments.methods.map((def) => {
    const s = saved.find((m) => m.key === def.key);
    return s ? { ...def, label: s.label || def.label, description: s.description ?? def.description, enabled: Boolean(s.enabled) } : def;
  });
}

function normalize(doc) {
  const s = doc.toObject();
  const d = DEFAULT_SETTINGS;
  return {
    branding: { ...d.branding, ...s.branding },
    content: {
      announcements: s.content?.announcements ?? d.content.announcements,
      hero: { ...d.content.hero, ...s.content?.hero },
      heroCarousel: {
        ...d.content.heroCarousel,
        ...s.content?.heroCarousel,
        banners: s.content?.heroCarousel?.banners?.length
          ? s.content.heroCarousel.banners
          : d.content.heroCarousel.banners,
      },
      footer: { ...d.content.footer, ...s.content?.footer },
      faqs: s.content?.faqs ?? d.content.faqs,
      pages: mergePages(s.content?.pages, d.content.pages),
    },
    store: {
      ...d.store,
      ...s.store,
      flashDeal: { ...d.store.flashDeal, ...s.store?.flashDeal },
      catalog: { ...d.store.catalog, ...s.store?.catalog },
    },
    apps: { ...d.apps, ...s.apps },
    payments: { methods: mergeMethods(s.payments?.methods), channels: mergeChannels(s.payments?.channels) },
    marketplace: { ...d.marketplace, ...s.marketplace, hubs: s.marketplace?.hubs ?? d.marketplace.hubs },
    updatedAt: s.updatedAt,
  };
}

function rebrandStoredCopy(doc) {
  const raw = JSON.stringify(doc.toObject());
  const needsCopy = raw.includes('NovaHomes') || raw.includes('novahomes.com');
  const needsMark = Boolean(doc.branding?.siteName && /nova/i.test(doc.branding.siteName));
  const oldTagline = !doc.branding?.tagline || /find your next home/i.test(doc.branding.tagline);
  const needsTagline = doc.branding?.siteName === 'HeepHomes' && oldTagline;
  if (!needsCopy && !needsMark && !needsTagline) return false;
  if (needsCopy) {
    const next = JSON.parse(raw.replaceAll('NovaHomes', 'HeepHomes').replaceAll('novahomes.com', 'heephomes.com'));
    doc.branding = next.branding;
    doc.content = next.content;
  }
  doc.branding = {
    ...doc.branding,
    siteName: 'HeepHomes',
    tagline: 'Dream · Live · Belong',
    logoUrl: '',
  };
  doc.markModified('branding');
  doc.markModified('content');
  return true;
}

export async function getSettings() {
  if (cache) return cache;
  let doc = await Settings.findOne({ key: 'global' });
  if (!doc) doc = await Settings.create({ key: 'global', ...DEFAULT_SETTINGS });
  let dirty = false;
  if (!doc.content?.heroCarousel?.banners?.length) {
    doc.content = doc.content || {};
    doc.content.heroCarousel = DEFAULT_SETTINGS.content.heroCarousel;
    dirty = true;
  }
  if (rebrandStoredCopy(doc)) dirty = true;
  if (dirty) await doc.save();
  cache = normalize(doc);
  return cache;
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const allowed = ['branding', 'content', 'store', 'apps', 'payments', 'marketplace'];
  const next = { ...current };
  for (const key of allowed) if (patch[key]) next[key] = { ...current[key], ...patch[key] };
  next.payments = { methods: mergeMethods(next.payments.methods), channels: mergeChannels(next.payments.channels) };
  validate(next);

  const doc = await Settings.findOneAndUpdate(
    { key: 'global' },
    { $set: Object.fromEntries(allowed.map((k) => [k, next[k]])) },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
  cache = normalize(doc);
  return cache;
}

const clampNumber = (v, min, max, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function validate(next) {
  if (!next.payments.methods.some((m) => m.enabled)) throw ApiError.badRequest('At least one payment method must stay switched on');
  const active = next.payments.channels.filter((c) => c.enabled);
  if (active.length > 1) {
    next.payments.channels = next.payments.channels.map((c) => ({ ...c, enabled: c.key === active[0].key }));
  }
  const d = DEFAULT_SETTINGS.store;
  const flash = { ...d.flashDeal, ...next.store.flashDeal };
  const catalog = { ...d.catalog, ...next.store.catalog };
  next.store = {
    deliveryFee: clampNumber(next.store.deliveryFee, 0, 100000, d.deliveryFee),
    freeDeliveryThreshold: clampNumber(next.store.freeDeliveryThreshold, 0, 10000000, d.freeDeliveryThreshold),
    paymentWindowMinutes: Math.round(clampNumber(next.store.paymentWindowMinutes, 5, 1440, d.paymentWindowMinutes)),
    flashDeal: {
      enabled: flash.enabled !== false,
      title: (flash.title || d.flashDeal.title).trim(),
      subtitle: (flash.subtitle || d.flashDeal.subtitle).trim(),
      mode: flash.mode === 'fixed' ? 'fixed' : 'end_of_day',
      endsAt: flash.mode === 'fixed' && flash.endsAt ? new Date(flash.endsAt) : null,
      showCountdown: flash.showCountdown !== false,
    },
    catalog: {
      gridColumnsDesktop: Math.round(clampNumber(catalog.gridColumnsDesktop, 3, 8, d.catalog.gridColumnsDesktop)),
      cardImageHeightPx: Math.round(clampNumber(catalog.cardImageHeightPx, 100, 320, d.catalog.cardImageHeightPx)),
      cardTitleSizePx: Math.round(clampNumber(catalog.cardTitleSizePx, 10, 18, d.catalog.cardTitleSizePx)),
    },
  };
  next.branding.siteName = next.branding.siteName?.trim() || DEFAULT_SETTINGS.branding.siteName;
  next.content.announcements = (next.content.announcements || []).filter((a) => a.text?.trim()).slice(0, 5);
  next.content.faqs = (next.content.faqs || []).filter((f) => f.question?.trim());
  const carousel = { ...DEFAULT_SETTINGS.content.heroCarousel, ...next.content.heroCarousel };
  next.content.heroCarousel = {
    heightPx: Math.round(clampNumber(carousel.heightPx, 220, 720, DEFAULT_SETTINGS.content.heroCarousel.heightPx)),
    intervalMs: Math.round(clampNumber(carousel.intervalMs, 2000, 20000, DEFAULT_SETTINGS.content.heroCarousel.intervalMs)),
    banners: (carousel.banners || [])
      .filter((b) => b?.image?.trim())
      .slice(0, 12)
      .map((b) => ({
        image: b.image.trim(),
        title: (b.title || '').trim(),
        subtitle: (b.subtitle || '').trim(),
        ctaLabel: (b.ctaLabel || 'Browse homes').trim(),
        link: (b.link || '/listings').trim(),
        enabled: b.enabled !== false,
        _id: b._id,
      })),
  };

  const m = { ...DEFAULT_SETTINGS.marketplace, ...next.marketplace };
  const share = m.shareCustomerContactWithVendor === true;
  next.marketplace = {
    commissionEnabled: m.commissionEnabled !== false,
    commissionPercent: clampNumber(m.commissionPercent, 0, 100, DEFAULT_SETTINGS.marketplace.commissionPercent),
    shareCustomerContactWithVendor: share,
    fulfillmentMode: share ? 'direct_to_vendor' : m.fulfillmentMode === 'direct_to_vendor' ? 'direct_to_vendor' : 'hub_delivery',
    requireProductApproval: m.requireProductApproval !== false,
    listingExpiryDays: Math.round(clampNumber(m.listingExpiryDays, 7, 365, DEFAULT_SETTINGS.marketplace.listingExpiryDays || 90)),
    autoVerifiedBadgeOnApproval: m.autoVerifiedBadgeOnApproval !== false,
    boostEnabled: m.boostEnabled !== false,
    boostDailyRate: clampNumber(m.boostDailyRate, 0, 10000, DEFAULT_SETTINGS.marketplace.boostDailyRate),
    boostMinDays: Math.round(clampNumber(m.boostMinDays, 1, 90, DEFAULT_SETTINGS.marketplace.boostMinDays)),
    boostMaxDays: Math.round(clampNumber(m.boostMaxDays, 1, 90, DEFAULT_SETTINGS.marketplace.boostMaxDays)),
    escrowEnabled: m.escrowEnabled !== false,
    vendorReminderHours: Math.round(clampNumber(m.vendorReminderHours, 1, 720, DEFAULT_SETTINGS.marketplace.vendorReminderHours)),
    minPayoutAmount: clampNumber(m.minPayoutAmount, 1, 100000, DEFAULT_SETTINGS.marketplace.minPayoutAmount),
    hubs: (m.hubs || [])
      .filter((h) => h?.name?.trim())
      .slice(0, 20)
      .map((h) => ({
        name: h.name.trim(),
        region: (h.region || '').trim(),
        city: (h.city || '').trim(),
        address: (h.address || '').trim(),
        phone: (h.phone || '').trim(),
      })),
  };
  if (next.marketplace.boostMinDays > next.marketplace.boostMaxDays) {
    next.marketplace.boostMaxDays = next.marketplace.boostMinDays;
  }
}

export function computeDeliveryFee(settings, subtotal) {
  if (subtotal <= 0) return 0;
  const { freeDeliveryThreshold, deliveryFee } = settings.store;
  return freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold ? 0 : deliveryFee;
}
