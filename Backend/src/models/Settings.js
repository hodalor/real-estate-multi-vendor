import mongoose from 'mongoose';

const { Schema } = mongoose;

const announcementSchema = new Schema({ icon: { type: String, default: 'truck' }, text: String }, { _id: false });
const faqSchema = new Schema({ question: String, answer: String }, { _id: false });
const pageSchema = new Schema({ slug: String, title: String, body: String }, { _id: false });
const bannerSchema = new Schema(
  {
    image: String,
    title: String,
    subtitle: String,
    ctaLabel: { type: String, default: 'Browse homes' },
    link: { type: String, default: '/listings' },
    enabled: { type: Boolean, default: true },
  },
  { _id: true }
);
const methodSchema = new Schema(
  { key: String, label: String, description: String, enabled: { type: Boolean, default: true } },
  { _id: false }
);
const channelSchema = new Schema(
  {
    key: String,
    label: String,
    description: String,
    enabled: { type: Boolean, default: false },
    implemented: { type: Boolean, default: false },
  },
  { _id: false }
);

export const DEFAULT_SETTINGS = {
  branding: { siteName: 'NovaHomes', tagline: 'Find your next home in Ghana', logoUrl: '' },
  content: {
    announcements: [
      { icon: 'home', text: 'Verified listings from home owners and agencies' },
      { icon: 'shield', text: 'Direct contact with listers — no middleman fees' },
      { icon: 'phone', text: 'Talk to us: 030 000 0000' },
    ],
    hero: {
      eyebrow: 'NovaHomes',
      title: 'Homes for sale and rent.',
      highlight: 'Across Ghana.',
      subtitle:
        'Browse apartments, houses, land and commercial spaces from verified home owners and agencies — inquire directly and schedule viewings.',
    },
    heroCarousel: {
      heightPx: 560,
      intervalMs: 5500,
      banners: [
        {
          image: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1920&h=720&q=80',
          title: 'Homes that feel like a statement',
          subtitle: 'Villas and gated estates across Greater Accra — sale and rent.',
          ctaLabel: 'Browse listings',
          link: '/listings?listingType=sale',
          enabled: true,
        },
        {
          image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1920&h=720&q=80',
          title: 'City apartments, ready to view',
          subtitle: 'East Legon, Airport, Cantonments and Kumasi — book a viewing today.',
          ctaLabel: 'For rent',
          link: '/listings?listingType=rent',
          enabled: true,
        },
        {
          image: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1920&h=720&q=80',
          title: 'List with NovaHomes',
          subtitle: 'Home owners and agencies go live after a short review.',
          ctaLabel: 'List a property',
          link: '/sell',
          enabled: true,
        },
      ],
    },
    footer: {
      about:
        'NovaHomes connects buyers and renters with home owners and agencies across Ghana. Browse listings, send inquiries, and arrange viewings directly.',
      phone: '030 000 0000',
      email: 'hello@novahomes.com',
      address: 'Accra, Ghana',
      hours: 'Mon – Sat · 8am – 8pm',
      whatsapp: '',
      facebook: '',
      instagram: '',
      tiktok: '',
      x: '',
    },
    faqs: [
      {
        question: 'How do I contact a lister?',
        answer:
          'Open any listing and send an inquiry. Your contact details are shared with the home owner or agency so they can reply about viewings or offers.',
      },
      {
        question: 'Are listings verified?',
        answer:
          'Listings from approved listers go through moderation before they appear publicly. Look for verified badges on agency and home-owner profiles.',
      },
      {
        question: 'Does NovaHomes handle payments or escrow?',
        answer:
          'No. Deals are arranged directly between you and the lister. We help you discover homes and connect — not process property payments.',
      },
    ],
    pages: [
      {
        slug: 'how-it-works',
        title: 'How it works',
        body: `Browse listings by region, city, price and beds. Open a property, call or WhatsApp the lister, or book a viewing. The owner or agency accepts or proposes another time. Deals are arranged directly between you and the lister — NovaHomes does not collect rent or sale proceeds.

Saved searches email you when a new home matches. Compare up to three listings. Report anything that looks fake so we can take it down.`,
      },
      {
        slug: 'list-your-property',
        title: 'Listing rules',
        body: `You must own the property or be authorised to market it. Photos must be of the actual home. Prices, beds, baths and location must be accurate. Listings stay live for 30, 60 or 90 days and then archive unless you renew them.

Do not post duplicate ads, bait prices, or another agent's listing without permission. We moderate new listings and can take down a listing after a report. Boosts are optional paid placement — they do not skip moderation.`,
      },
      {
        slug: 'privacy',
        title: 'Privacy policy',
        body: `NovaHomes collects the account details you give us (name, email, phone), listings you publish, viewing requests, saved searches, and reports. We use this to run the marketplace: show homes, connect buyers with listers, send email or SMS about viewings, and keep the site safe.

When you book a viewing we share your name, phone and email with that lister so they can confirm the appointment. We do not sell your data. Payment details for boosts are processed by Paystack — we store the payment reference, not your card number.

You can update your profile, delete saved searches, and ask us to close your account by emailing the address in the site footer. We keep records needed for disputes and legal requests.`,
      },
      {
        slug: 'terms',
        title: 'Terms & conditions',
        body: `NovaHomes is a classified listings platform for property in Ghana. We are not a party to sale or rental contracts. Verify ownership, title, and the condition of any property before you pay a deposit.

Listers must be truthful. Buyers must use the platform in good faith. We may suspend accounts that spam, scam, or repeatedly post listings we take down. Featured and boosted placement is paid advertising, not an endorsement.

Viewing appointments are agreements between buyer and lister. Email and SMS notices are a convenience, not a guarantee of delivery. Ghana law applies.`,
      },
    ],
  },
  store: {
    deliveryFee: 0,
    freeDeliveryThreshold: 0,
    paymentWindowMinutes: 30,
    flashDeal: {
      enabled: false,
      title: 'Featured homes',
      subtitle: 'Highlighted listings this week',
      mode: 'end_of_day', // end_of_day | fixed
      endsAt: null,
      showCountdown: false,
    },
    catalog: {
      gridColumnsDesktop: 4,
      cardImageHeightPx: 220,
      cardTitleSizePx: 13.5,
    },
  },
  apps: {
    maintenanceMode: false,
    maintenanceMessage: "We're making some improvements. Please check back shortly.",
    androidUrl: '',
    iosUrl: '',
    minAppVersion: '1.0.0',
  },
  payments: {
    methods: [
      { key: 'cash_on_delivery', label: 'Pay on delivery', description: 'Cash or MoMo when your order arrives', enabled: false },
      { key: 'mobile_money', label: 'Mobile Money', description: 'MTN, Telecel, AT — approve the prompt on your phone', enabled: true },
      { key: 'card', label: 'Debit / Credit card', description: 'Visa & Mastercard', enabled: true },
    ],
    channels: [
      { key: 'paystack', label: 'Paystack', description: 'Cards and Mobile Money via Paystack', enabled: true, implemented: true },
      { key: 'mtn_momo', label: 'MTN MoMo (direct)', description: 'MTN MoMo Collections API', enabled: false, implemented: false },
      { key: 'telecel_cash', label: 'Telecel Cash (direct)', description: 'Telecel Cash API', enabled: false, implemented: false },
      { key: 'hubtel', label: 'Hubtel', description: 'Hubtel payment gateway', enabled: false, implemented: false },
    ],
  },
  marketplace: {
    // Commission taken from vendor when escrow releases (0–100). Set enabled=false to take 0%.
    commissionEnabled: true,
    commissionPercent: 2,
    // Real estate: share customer contact so listers can arrange viewings directly.
    shareCustomerContactWithVendor: true,
    fulfillmentMode: 'direct_to_vendor', // hub_delivery | direct_to_vendor
    // Listing moderation before public publish
    requireProductApproval: true,
    // Default listing lifetime if the lister does not pick 30/60/90
    listingExpiryDays: 90,
    // Auto-grant verified (red) badge when vendor KYC is approved
    autoVerifiedBadgeOnApproval: true,
    // Boost pricing
    boostEnabled: true,
    boostDailyRate: 5, // GHS per listing per day
    boostMinDays: 1,
    boostMaxDays: 30,
    // Escrow off — property deals are direct between parties
    escrowEnabled: false,
    // Hours after which admin can remind a slow vendor
    vendorReminderHours: 24,
    // Min available balance before vendor can request payout
    minPayoutAmount: 50,
    // Office / hub locations (legacy; unused when fulfillment is direct_to_vendor)
    hubs: [
      { name: 'Accra Hub', region: 'Greater Accra', city: 'Accra', address: 'Ring Road Central', phone: '030 000 0000' },
      { name: 'Kumasi Hub', region: 'Ashanti', city: 'Kumasi', address: 'Adum', phone: '032 000 0000' },
    ],
  },
};

const settingsSchema = new Schema(
  {
    key: { type: String, default: 'global', unique: true },
    branding: { siteName: String, tagline: String, logoUrl: String },
    content: {
      announcements: [announcementSchema],
      hero: { eyebrow: String, title: String, highlight: String, subtitle: String },
      heroCarousel: {
        heightPx: Number,
        intervalMs: Number,
        banners: [bannerSchema],
      },
      footer: {
        about: String,
        phone: String,
        email: String,
        address: String,
        hours: String,
        whatsapp: String,
        facebook: String,
        instagram: String,
        tiktok: String,
        x: String,
      },
      faqs: [faqSchema],
      pages: [pageSchema],
    },
    store: {
      deliveryFee: Number,
      freeDeliveryThreshold: Number,
      paymentWindowMinutes: Number,
      flashDeal: {
        enabled: Boolean,
        title: String,
        subtitle: String,
        mode: { type: String, enum: ['end_of_day', 'fixed'], default: 'end_of_day' },
        endsAt: Date,
        showCountdown: Boolean,
      },
      catalog: {
        gridColumnsDesktop: Number,
        cardImageHeightPx: Number,
        cardTitleSizePx: Number,
      },
    },
    apps: {
      maintenanceMode: Boolean,
      maintenanceMessage: String,
      androidUrl: String,
      iosUrl: String,
      minAppVersion: String,
    },
    payments: { methods: [methodSchema], channels: [channelSchema] },
    marketplace: {
      commissionEnabled: Boolean,
      commissionPercent: Number,
      shareCustomerContactWithVendor: Boolean,
      fulfillmentMode: { type: String, enum: ['hub_delivery', 'direct_to_vendor'] },
      requireProductApproval: Boolean,
      listingExpiryDays: Number,
      autoVerifiedBadgeOnApproval: Boolean,
      boostEnabled: Boolean,
      boostDailyRate: Number,
      boostMinDays: Number,
      boostMaxDays: Number,
      escrowEnabled: Boolean,
      vendorReminderHours: Number,
      minPayoutAmount: Number,
      hubs: [
        {
          name: String,
          region: String,
          city: String,
          address: String,
          phone: String,
        },
      ],
    },
  },
  { timestamps: true, minimize: false }
);

export default mongoose.model('Settings', settingsSchema);
