import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';

const KEY = 'heephomes_settings';

// Shown on first paint and when the API is unreachable; replaced by the admin-managed values.
const DEFAULTS = {
  branding: { siteName: 'HeepHomes', tagline: 'Dream · Live · Belong', logoUrl: '' },
  content: {
    announcements: [],
    hero: {
      eyebrow: 'HeepHomes',
      title: 'Find your next home.',
      highlight: 'Sale or rent.',
      subtitle: 'Browse verified listings from home owners and agencies across Ghana.',
    },
    heroCarousel: { heightPx: 560, intervalMs: 5500, banners: [] },
    footer: { about: '', phone: '', email: '', address: '', hours: '' },
    faqs: [],
    pages: [],
  },
  store: {
    deliveryFee: 30,
    freeDeliveryThreshold: 1500,
    flashDeal: { enabled: true, title: 'Flash deals', subtitle: 'Limited stock at these prices', mode: 'end_of_day', showCountdown: true },
    catalog: { gridColumnsDesktop: 5, cardImageHeightPx: 220, cardTitleSizePx: 13.5 },
  },
  apps: { maintenanceMode: false },
  payments: { methods: [{ key: 'cash_on_delivery', label: 'Pay on delivery', description: '' }] },
  marketplace: {
    commissionEnabled: true,
    commissionPercent: 2,
    shareCustomerContactWithVendor: false,
    fulfillmentMode: 'hub_delivery',
    requireProductApproval: true,
    boostEnabled: true,
    boostDailyRate: 5,
    boostMinDays: 1,
    boostMaxDays: 30,
    escrowEnabled: true,
    minPayoutAmount: 50,
    hubs: [],
  },
};

const SettingsContext = createContext({ settings: DEFAULTS, loaded: false });

const mergeSettings = (incoming) => {
  const s = incoming && typeof incoming === 'object' ? incoming : {};
  return {
    ...DEFAULTS,
    ...s,
    branding: { ...DEFAULTS.branding, ...(s.branding || {}) },
    content: {
      ...DEFAULTS.content,
      ...(s.content || {}),
      hero: { ...DEFAULTS.content.hero, ...(s.content?.hero || {}) },
      heroCarousel: { ...DEFAULTS.content.heroCarousel, ...(s.content?.heroCarousel || {}) },
      footer: { ...DEFAULTS.content.footer, ...(s.content?.footer || {}) },
    },
    store: {
      ...DEFAULTS.store,
      ...(s.store || {}),
      flashDeal: { ...DEFAULTS.store.flashDeal, ...(s.store?.flashDeal || {}) },
      catalog: { ...DEFAULTS.store.catalog, ...(s.store?.catalog || {}) },
    },
    apps: { ...DEFAULTS.apps, ...(s.apps || {}) },
    payments: {
      ...DEFAULTS.payments,
      ...(s.payments || {}),
      methods: s.payments?.methods?.length ? s.payments.methods : DEFAULTS.payments.methods,
    },
    marketplace: { ...DEFAULTS.marketplace, ...(s.marketplace || {}) },
  };
};

const cached = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    return raw ? mergeSettings(raw) : null;
  } catch {
    return null;
  }
};

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => cached() || DEFAULTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      api('/settings')
        .then((payload) => {
          if (cancelled) return;
          const next = mergeSettings(payload?.settings);
          setSettings(next);
          localStorage.setItem(KEY, JSON.stringify(next));
        })
        .catch(() => {})
        .finally(() => !cancelled && setLoaded(true));
    load();
    const onFocus = () => {
      load();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  useEffect(() => {
    document.title = `${settings.branding?.siteName || 'HeepHomes'} · ${settings.branding?.tagline || ''}`.trim();
  }, [settings.branding?.siteName, settings.branding?.tagline]);

  const value = useMemo(() => {
    const deliveryFee = settings.store?.deliveryFee ?? 30;
    const freeDeliveryThreshold = settings.store?.freeDeliveryThreshold ?? 1500;
    return {
      settings,
      loaded,
      logo: settings.branding?.logoUrl || '/logo.png',
      deliveryFeeFor: (subtotal) =>
        subtotal <= 0 || (freeDeliveryThreshold > 0 && subtotal >= freeDeliveryThreshold) ? 0 : deliveryFee,
    };
  }, [settings, loaded]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
