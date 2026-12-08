import mongoose from 'mongoose';
import slugify from 'slugify';

const specSchema = new mongoose.Schema({ key: String, value: String }, { _id: false });

const floorPlanSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true },
    description: { type: String, default: '' },
    image: String,
    sizeSqm: { type: Number, min: 0 },
    bedrooms: { type: Number, min: 0 },
    bathrooms: { type: Number, min: 0 },
    price: { type: Number, min: 0 },
  },
  { _id: true }
);

const nearbyPlaceSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    type: { type: String, trim: true }, // school, hospital, market, transit, restaurant, park, other
    distanceKm: { type: Number, min: 0 },
    durationMin: { type: Number, min: 0 },
  },
  { _id: false }
);

const additionalFieldSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true },
    value: { type: String, trim: true },
  },
  { _id: false }
);

export const PRODUCT_STATUSES = ['draft', 'pending_approval', 'active', 'rejected', 'archived'];
export const LISTING_TYPES = ['sale', 'rent'];
export const AVAILABILITY = ['available', 'under_offer', 'sold', 'rented'];
export const FURNISHING = ['furnished', 'semi_furnished', 'unfurnished', 'na'];
export const PRICE_UNITS = ['', 'thousand', 'million', 'billion'];
export const PROPERTY_LABELS = ['', 'hot', 'new', 'featured', 'sold', 'rented', 'open_house'];
export const ENERGY_CLASSES = ['', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];

/**
 * Property listing (mongoose collection "products").
 * Field set aligned with Essential Real Estate–style professional listings.
 */
const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, index: true },
    sku: { type: String, unique: true, sparse: true, trim: true }, // Property ID
    brand: { type: String, trim: true }, // developer / estate
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', index: true },

    description: { type: String, default: '' },
    content: { type: String, default: '' }, // long HTML/text body
    highlights: [String],
    specs: [specSchema],
    additionalFields: [additionalFieldSchema],

    // Media
    images: [String], // gallery (first = featured)
    videoUrl: { type: String, default: '' },
    virtualTourUrl: { type: String, default: '' }, // 360 / Matter
    floorPlans: [floorPlanSchema],
    documents: [{ label: String, url: String }],

    // Pricing
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    pricePeriod: { type: String, enum: ['once', 'month', 'week', 'year', 'day'], default: 'once' },
    pricePrefix: { type: String, default: '' },
    priceSuffix: { type: String, default: '' },
    priceUnit: { type: String, enum: PRICE_UNITS, default: '' },
    priceOnCall: { type: Boolean, default: false },
    afterPriceLabel: { type: String, default: '' }, // e.g. /mo, starting from

    listingType: { type: String, enum: LISTING_TYPES, default: 'sale', index: true },
    propertyLabel: { type: String, enum: PROPERTY_LABELS, default: '', index: true },

    // Details (ERE-style)
    bedrooms: { type: Number, min: 0, default: 0 },
    bathrooms: { type: Number, min: 0, default: 0 },
    toilets: { type: Number, min: 0, default: 0 },
    rooms: { type: Number, min: 0, default: 0 },
    garages: { type: Number, min: 0, default: 0 },
    garageSizeSqm: { type: Number, min: 0 },
    parkingSpaces: { type: Number, min: 0, default: 0 },
    areaSqm: { type: Number, min: 0 },
    landSizeSqm: { type: Number, min: 0 },
    yearBuilt: { type: Number, min: 1800 },
    floors: { type: Number, min: 0 },
    unitFloor: { type: Number }, // which floor the unit is on
    furnishing: { type: String, enum: FURNISHING, default: 'na' },
    amenities: [String], // property features
    energyClass: { type: String, enum: ENERGY_CLASSES, default: '' },
    energyIndex: { type: String, default: '' },

    availability: { type: String, enum: AVAILABILITY, default: 'available', index: true },
    address: { type: String, default: '' },
    zip: { type: String, default: '' },
    country: { type: String, default: 'Ghana' },
    mapAddress: { type: String, default: '' }, // full geocoded address string

    location: {
      region: String, // county / state / province
      city: String,
      suburb: String, // neighborhood
      lat: Number,
      lng: Number,
    },
    nearbyPlaces: [nearbyPlaceSchema],

    // SEO
    seo: {
      title: { type: String, default: '' },
      description: { type: String, default: '' },
      keywords: { type: String, default: '' },
      canonicalUrl: { type: String, default: '' },
      ogImage: { type: String, default: '' },
    },

    privateNote: { type: String, default: '', select: false }, // agent/admin only
    expiresAt: Date,

    // Legacy commerce fields (compat)
    stock: { type: Number, default: 1, min: 0 },
    lowStockThreshold: { type: Number, default: 0 },
    costPrice: { type: Number, min: 0, default: 0 },
    condition: { type: String, enum: ['new', 'refurbished', 'used'], default: 'used' },
    warranty: String,
    tags: [String],
    isFeatured: { type: Boolean, default: false },
    isFlashDeal: { type: Boolean, default: false },
    status: { type: String, enum: PRODUCT_STATUSES, default: 'active', index: true },
    rejectionReason: String,
    approvedAt: Date,
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    assignedAt: Date,
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    isBoosted: { type: Boolean, default: false, index: true },
    boostEndsAt: Date,
    boostScore: { type: Number, default: 0, index: true },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewCount: { type: Number, default: 0 },
    soldCount: { type: Number, default: 0 },
    inquiryCount: { type: Number, default: 0 },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

productSchema.index({
  name: 'text',
  brand: 'text',
  description: 'text',
  content: 'text',
  tags: 'text',
  address: 'text',
  'seo.title': 'text',
  'seo.keywords': 'text',
});
productSchema.index({ category: 1, status: 1, price: 1 });
productSchema.index({ vendor: 1, status: 1 });
productSchema.index({ listingType: 1, bedrooms: 1, price: 1 });
productSchema.index({ 'location.lat': 1, 'location.lng': 1 });
productSchema.index({ isBoosted: -1, boostScore: -1, createdAt: -1 });

productSchema.virtual('discountPercent').get(function () {
  if (!this.compareAtPrice || this.compareAtPrice <= this.price) return 0;
  return Math.round(((this.compareAtPrice - this.price) / this.compareAtPrice) * 100);
});

productSchema.virtual('inStock').get(function () {
  return this.availability === 'available' || this.availability === 'under_offer';
});

productSchema.virtual('featuredImage').get(function () {
  return this.images?.[0] || '';
});

productSchema.pre('validate', function () {
  if (this.isModified('name') || !this.slug) {
    const suffix = Math.random().toString(36).slice(2, 7);
    this.slug = `${slugify(this.name, { lower: true, strict: true })}-${suffix}`;
  }
  if (this.listingType === 'rent' && this.pricePeriod === 'once') {
    this.pricePeriod = 'month';
  }
  if (!this.seo) this.seo = {};
  if (!this.seo.title && this.name) {
    const loc = [this.location?.suburb, this.location?.city].filter(Boolean).join(', ');
    this.seo.title = loc ? `${this.name} | ${loc}` : this.name;
  }
  if (!this.seo.description && this.description) {
    this.seo.description = String(this.description).replace(/<[^>]+>/g, '').slice(0, 160);
  }
  if (!this.seo.ogImage && this.images?.[0]) this.seo.ogImage = this.images[0];
});

export default mongoose.model('Product', productSchema);

/** Default feature checklist (ERE-style amenities) */
export const DEFAULT_PROPERTY_FEATURES = [
  'Air Conditioning',
  'Swimming Pool',
  'Central Heating',
  'Laundry Room',
  'Gym',
  'Alarm',
  'Window Covering',
  'Refrigerator',
  'TV Cable',
  'Dryer',
  'Wifi',
  'Microwave',
  'Washer',
  'Outdoor Shower',
  'Barbeque',
  'Sauna',
  'Lawn',
  'Dryer',
  'Built-in Wardrobes',
  'Security System',
  'Generator',
  'Borehole / Water',
  'Servant Quarters',
  'Balcony',
  'Elevator',
  'Parking',
  'Furnished Kitchen',
  'Garden',
  'CCTV',
  'Gated Community',
];
