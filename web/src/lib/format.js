const money = new Intl.NumberFormat('en-GH', { style: 'currency', currency: 'GHS', maximumFractionDigits: 2 });

const PERIOD_SUFFIX = {
  month: '/mo',
  week: '/wk',
  year: '/yr',
  day: '/day',
};

export const formatPrice = (n, product) => {
  if (product?.priceOnCall) {
    const prefix = product.pricePrefix ? `${product.pricePrefix} ` : '';
    return `${prefix}Price on call`.trim();
  }

  let amount = Number(n) || 0;
  const unit = product?.priceUnit;
  if (unit === 'thousand') amount *= 1000;
  else if (unit === 'million') amount *= 1_000_000;
  else if (unit === 'billion') amount *= 1_000_000_000;

  const base = money.format(amount).replace('GHS', 'GH₵');
  if (!product) return base;

  const parts = [];
  if (product.pricePrefix) parts.push(product.pricePrefix.trim());
  parts.push(base);
  if (product.priceSuffix) parts.push(product.priceSuffix.trim());

  let out = parts.filter(Boolean).join(' ');

  if (product.afterPriceLabel) {
    out = `${out} ${product.afterPriceLabel.trim()}`.trim();
  } else {
    const listingType = product.listingType || 'sale';
    const period = product.pricePeriod || (listingType === 'rent' ? 'month' : 'once');
    if (PERIOD_SUFFIX[period]) out = `${out}${PERIOD_SUFFIX[period]}`;
  }

  return out;
};

export const listingTypeLabel = (p) => {
  const type = typeof p === 'string' ? p : p?.listingType;
  return type === 'rent' ? 'For rent' : 'For sale';
};

export const formatDate = (d) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export const ORDER_STATUS_LABELS = {
  awaiting_payment: 'Awaiting payment',
  pending: 'Pending',
  confirmed: 'Confirmed',
  processing: 'Processing',
  ready_for_pickup: 'Ready for hub',
  at_hub: 'At hub',
  shipped: 'On the way',
  delivered: 'Delivered',
  receipt_confirmed: 'Receipt confirmed',
  disputed: 'Disputed',
  cancelled: 'Cancelled',
};

export const PAYMENT_LABELS = {
  cash_on_delivery: 'Pay on delivery',
  mobile_money: 'Mobile Money',
  card: 'Card',
};

export const GHANA_REGIONS = [
  'Greater Accra',
  'Ashanti',
  'Central',
  'Eastern',
  'Western',
  'Western North',
  'Volta',
  'Oti',
  'Northern',
  'Savannah',
  'North East',
  'Upper East',
  'Upper West',
  'Bono',
  'Bono East',
  'Ahafo',
];

export const FALLBACK_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#ECF8F6"/><circle cx="200" cy="200" r="56" fill="#0F766E"/><text x="200" y="212" font-family="Arial" font-weight="700" font-size="28" fill="#fff" text-anchor="middle">NH</text></svg>'
  );
