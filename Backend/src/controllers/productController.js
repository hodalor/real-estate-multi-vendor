import Product, { LISTING_TYPES, AVAILABILITY, FURNISHING } from '../models/Product.js';
import Category from '../models/Category.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { getSettings } from '../services/settings.js';
import { expireBoosts } from './boostController.js';
import { parseListingSearch } from '../utils/parseListingSearch.js';
import { coordsForLocation } from '../data/ghanaLocations.js';

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  popular: { soldCount: -1 },
  rating: { rating: -1 },
  boosted: { isBoosted: -1, boostScore: -1, createdAt: -1 },
};

const PROPERTY_FIELDS = [
  'listingType', 'pricePeriod', 'pricePrefix', 'priceSuffix', 'priceUnit', 'priceOnCall', 'afterPriceLabel',
  'propertyLabel', 'bedrooms', 'bathrooms', 'toilets', 'rooms', 'garages', 'garageSizeSqm', 'parkingSpaces',
  'areaSqm', 'landSizeSqm', 'yearBuilt', 'floors', 'unitFloor', 'furnishing', 'amenities', 'availability',
  'address', 'zip', 'country', 'mapAddress', 'videoUrl', 'virtualTourUrl', 'floorPlans', 'documents',
  'nearbyPlaces', 'additionalFields', 'seo', 'content', 'privateNote', 'expiresAt', 'energyClass', 'energyIndex',
  'images', 'highlights', 'specs', 'brand', 'sku', 'tags',
];

const NUMBER_FIELDS = [
  'bedrooms', 'bathrooms', 'toilets', 'rooms', 'garages', 'garageSizeSqm', 'parkingSpaces',
  'areaSqm', 'landSizeSqm', 'yearBuilt', 'floors', 'unitFloor',
];

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Keep only filled label/value pairs for the PDP specs table */
function normalizeSpecs(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => ({
      key: String(s?.key || '').trim(),
      value: String(s?.value || '').trim(),
    }))
    .filter((s) => s.key && s.value)
    .slice(0, 50);
}

function normalizeAmenities(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((a) => String(a || '').trim()).filter(Boolean))].slice(0, 60);
}

function normalizeFloorPlans(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((f) => ({
      title: String(f?.title || '').trim(),
      description: String(f?.description || '').trim(),
      image: String(f?.image || '').trim(),
      sizeSqm: f?.sizeSqm === '' || f?.sizeSqm == null ? undefined : Number(f.sizeSqm),
      bedrooms: f?.bedrooms === '' || f?.bedrooms == null ? undefined : Number(f.bedrooms),
      bathrooms: f?.bathrooms === '' || f?.bathrooms == null ? undefined : Number(f.bathrooms),
      price: f?.price === '' || f?.price == null ? undefined : Number(f.price),
    }))
    .filter((f) => f.title || f.image)
    .slice(0, 20);
}

function normalizeNearby(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => ({
      name: String(p?.name || '').trim(),
      type: String(p?.type || 'other').trim(),
      distanceKm: p?.distanceKm === '' || p?.distanceKm == null ? undefined : Number(p.distanceKm),
      durationMin: p?.durationMin === '' || p?.durationMin == null ? undefined : Number(p.durationMin),
    }))
    .filter((p) => p.name)
    .slice(0, 30);
}

function normalizeAdditionalFields(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((f) => ({
      label: String(f?.label || '').trim(),
      value: String(f?.value || '').trim(),
    }))
    .filter((f) => f.label && f.value)
    .slice(0, 40);
}

function normalizeSeo(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  return {
    title: String(raw.title || '').trim().slice(0, 70),
    description: String(raw.description || '').trim().slice(0, 320),
    keywords: String(raw.keywords || '').trim().slice(0, 300),
    canonicalUrl: String(raw.canonicalUrl || '').trim().slice(0, 500),
    ogImage: String(raw.ogImage || '').trim().slice(0, 500),
  };
}

function normalizePropertyFields(payload) {
  if (payload.listingType !== undefined && !LISTING_TYPES.includes(payload.listingType)) {
    throw ApiError.badRequest('listingType must be sale or rent');
  }
  if (payload.availability !== undefined && !AVAILABILITY.includes(payload.availability)) {
    throw ApiError.badRequest('Invalid availability');
  }
  if (payload.furnishing !== undefined && !FURNISHING.includes(payload.furnishing)) {
    throw ApiError.badRequest('Invalid furnishing');
  }
  if (payload.amenities !== undefined) payload.amenities = normalizeAmenities(payload.amenities);
  if (payload.floorPlans !== undefined) payload.floorPlans = normalizeFloorPlans(payload.floorPlans);
  if (payload.nearbyPlaces !== undefined) payload.nearbyPlaces = normalizeNearby(payload.nearbyPlaces);
  if (payload.additionalFields !== undefined) payload.additionalFields = normalizeAdditionalFields(payload.additionalFields);
  if (payload.seo !== undefined) payload.seo = normalizeSeo(payload.seo);
  if (payload.priceOnCall !== undefined) payload.priceOnCall = Boolean(payload.priceOnCall);
  if (payload.images !== undefined) {
    payload.images = Array.isArray(payload.images)
      ? payload.images.map((u) => String(u || '').trim()).filter(Boolean).slice(0, 40)
      : [];
  }
  if (payload.documents !== undefined) {
    payload.documents = Array.isArray(payload.documents)
      ? payload.documents
        .map((d) => ({ label: String(d?.label || 'Document').trim(), url: String(d?.url || '').trim() }))
        .filter((d) => d.url)
        .slice(0, 20)
      : [];
  }

  for (const key of NUMBER_FIELDS) {
    if (payload[key] !== undefined && payload[key] !== null && payload[key] !== '') {
      payload[key] = Number(payload[key]);
      if (!Number.isFinite(payload[key])) throw ApiError.badRequest(`${key} must be a number`);
    } else if (payload[key] === '') {
      payload[key] = undefined;
    }
  }

  if (payload.location && typeof payload.location === 'object') {
    const loc = { ...payload.location };
    if (loc.lat !== undefined && loc.lat !== '') loc.lat = Number(loc.lat);
    if (loc.lng !== undefined && loc.lng !== '') loc.lng = Number(loc.lng);
    if (loc.lat !== undefined && !Number.isFinite(loc.lat)) delete loc.lat;
    if (loc.lng !== undefined && !Number.isFinite(loc.lng)) delete loc.lng;
    const region = String(loc.region || '').trim();
    const city = String(loc.city || '').trim();
    const suburb = String(loc.suburb || '').trim();
    const fallback = coordsForLocation({ region, city, suburb });
    payload.location = {
      region,
      city,
      suburb,
      lat: Number.isFinite(loc.lat) ? loc.lat : fallback.lat,
      lng: Number.isFinite(loc.lng) ? loc.lng : fallback.lng,
    };
  }

  for (const key of ['address', 'zip', 'country', 'mapAddress', 'videoUrl', 'virtualTourUrl', 'content', 'privateNote', 'pricePrefix', 'priceSuffix', 'afterPriceLabel', 'energyIndex']) {
    if (payload[key] !== undefined) payload[key] = String(payload[key] || '').trim();
  }
  if (payload.expiresAt !== undefined) {
    payload.expiresAt = payload.expiresAt ? new Date(payload.expiresAt) : null;
  }
  return payload;
}

export async function listProducts(req, res) {
  await expireBoosts().catch(() => {});
  const {
    q, category, brand, minPrice, maxPrice, featured, flash, condition, inStock, sort, status, vendor, boosted,
    listingType, region, city, suburb, bedrooms,
  } = req.query;
  const { page, limit, skip } = paginate(req.query);
  const isAdmin = req.user?.role === 'admin';

  const filter = {};
  if (isAdmin && status) filter.status = status;
  else if (!isAdmin) filter.status = 'active';

  const parsed = parseListingSearch(q);
  const type = listingType || parsed.listingType;
  const placeRegion = region || parsed.region;
  const placeCity = city || parsed.city;
  const placeSuburb = suburb || parsed.suburb;
  const beds = bedrooms || parsed.bedrooms;
  const term = parsed.term;

  if (term) {
    const rx = new RegExp(escapeRegex(term), 'i');
    filter.$or = [
      { name: rx },
      { brand: rx },
      { tags: rx },
      { sku: rx },
      { description: rx },
      { address: rx },
      { 'location.city': rx },
      { 'location.suburb': rx },
      { 'location.region': rx },
    ];
  }
  if (category) {
    const cat = /^[a-f\d]{24}$/i.test(category)
      ? await Category.findById(category)
      : await Category.findOne({ slug: category, status: 'approved' });
    if (!cat) return res.json({ products: [], total: 0, page, pages: 0 });
    const children = await Category.find({ parent: cat._id, status: 'approved' }).select('_id');
    filter.category = { $in: [cat._id, ...children.map((c) => c._id)] };
  }
  if (brand) filter.brand = { $in: String(brand).split(',') };
  if (condition) filter.condition = condition;
  if (type) filter.listingType = type;
  if (placeRegion) filter['location.region'] = new RegExp(`^${escapeRegex(String(placeRegion).trim())}$`, 'i');
  if (placeCity) {
    const cityRx = new RegExp(escapeRegex(String(placeCity).trim()), 'i');
    filter.$and = [...(filter.$and || []), {
      $or: [{ 'location.city': cityRx }, { 'location.suburb': cityRx }],
    }];
  }
  if (placeSuburb) filter['location.suburb'] = new RegExp(escapeRegex(String(placeSuburb).trim()), 'i');
  if (beds !== undefined && beds !== '') filter.bedrooms = { $gte: Number(beds) };
  if (req.query.bathrooms !== undefined && req.query.bathrooms !== '') {
    filter.bathrooms = { $gte: Number(req.query.bathrooms) };
  }
  if (!isAdmin) {
    const notExpired = { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }] };
    filter.$and = [...(filter.$and || []), notExpired];
  }
  if (featured === 'true') filter.isFeatured = true;
  if (flash === 'true') filter.isFlashDeal = true;
  if (boosted === 'true') filter.isBoosted = true;
  if (vendor) filter.vendor = vendor;
  if (inStock === 'true') filter.availability = { $in: ['available', 'under_offer'] };
  if (minPrice || maxPrice) {
    filter.price = {};
    if (minPrice) filter.price.$gte = Number(minPrice);
    if (maxPrice) filter.price.$lte = Number(maxPrice);
  }

  const projection = isAdmin ? '' : '-costPrice';
  const sortSpec = SORTS[sort] || SORTS.boosted;

  async function run(filterDoc, sortDoc) {
    const qy = Product.find(filterDoc).select(projection);
    const [products, total] = await Promise.all([
      qy
        .populate('category', 'name slug')
        .populate('vendor', 'shopName slug badge rating logo')
        .sort(sortDoc)
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filterDoc),
    ]);
    return { products, total };
  }

  const result = await run(filter, sortSpec);

  res.json({
    products: result.products,
    total: result.total,
    page,
    pages: Math.ceil(result.total / limit),
  });
}

export async function getProduct(req, res) {
  const { idOrSlug } = req.params;
  const query = /^[a-f\d]{24}$/i.test(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
  const isAdmin = req.user?.role === 'admin';
  const vendorId = req.user?.vendorProfile?._id || req.user?.vendorProfile;
  const isOwner =
    req.user?.role === 'vendor' &&
    vendorId &&
    (await Product.exists({ ...query, vendor: vendorId }));

  if (!isAdmin && !isOwner) query.status = 'active';

  const product = await Product.findOne(query)
    .select(isAdmin || isOwner ? '+privateNote -costPrice' : '-costPrice -privateNote')
    .populate('category', 'name slug')
    .populate('vendor', 'shopName slug badge rating logo coverImage city region about reviewCount soldCount phone email whatsapp');
  if (!product) throw ApiError.notFound('Product not found');
  if (!isAdmin && !isOwner && product.expiresAt && product.expiresAt.getTime() < Date.now()) {
    throw ApiError.notFound('Product not found');
  }

  const related = await Product.find({
    category: product.category?._id,
    _id: { $ne: product._id },
    status: 'active',
    $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }],
  })
    .select('-costPrice')
    .populate('vendor', 'shopName slug badge')
    .sort({ isBoosted: -1, boostScore: -1 })
    .limit(8);

  res.json({ product, related });
}

export async function listBrands(_req, res) {
  const brands = await Product.distinct('brand', { status: 'active', brand: { $nin: [null, ''] } });
  res.json({ brands: brands.sort() });
}

export async function listMapPins(req, res) {
  const { q, listingType, region, city, suburb } = req.query;
  const parsed = parseListingSearch(q);
  const type = listingType || parsed.listingType;
  const placeRegion = region || parsed.region;
  const placeCity = city || parsed.city;
  const placeSuburb = suburb || parsed.suburb;
  const filter = {
    status: 'active',
    $and: [{ $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }] }],
  };
  if (type) filter.listingType = type;
  if (placeRegion) filter['location.region'] = new RegExp(`^${escapeRegex(String(placeRegion).trim())}$`, 'i');
  if (placeCity) {
    const cityRx = new RegExp(escapeRegex(String(placeCity).trim()), 'i');
    filter.$and.push({ $or: [{ 'location.city': cityRx }, { 'location.suburb': cityRx }] });
  }
  if (placeSuburb) filter['location.suburb'] = new RegExp(escapeRegex(String(placeSuburb).trim()), 'i');
  if (parsed.term) {
    const rx = new RegExp(escapeRegex(parsed.term), 'i');
    filter.$or = [
      { name: rx }, { brand: rx }, { description: rx }, { address: rx },
      { 'location.city': rx }, { 'location.suburb': rx },
    ];
  }
  const docs = await Product.find(filter)
    .select('name slug price listingType bedrooms bathrooms images location priceOnCall pricePeriod')
    .limit(200)
    .sort({ isBoosted: -1, createdAt: -1 });
  const products = docs.map((doc) => {
    const p = doc.toObject();
    const lat = Number(p.location?.lat);
    const lng = Number(p.location?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      const c = coordsForLocation(p.location || {});
      p.location = { ...(p.location || {}), lat: c.lat, lng: c.lng };
    }
    return p;
  });
  res.json({ products, total: products.length });
}

export async function expireListings() {
  const r = await Product.updateMany(
    { status: 'active', expiresAt: { $lte: new Date() } },
    { $set: { status: 'archived' } }
  );
  return r.modifiedCount;
}

function applyDefaultExpiry(payload, settings) {
  const existing = payload.expiresAt ? new Date(payload.expiresAt) : null;
  if (existing && !Number.isNaN(existing.getTime())) {
    payload.expiresAt = existing;
    return;
  }
  const days = Number(settings.marketplace?.listingExpiryDays) || 90;
  payload.expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

export async function createProduct(req, res) {
  const settings = await getSettings();
  const payload = normalizePropertyFields({ ...req.body });
  applyDefaultExpiry(payload, settings);
  delete payload.slug;
  delete payload.soldCount;
  delete payload.isBoosted;
  delete payload.boostScore;
  delete payload.inquiryCount;
  if (payload.specs !== undefined) payload.specs = normalizeSpecs(payload.specs);
  if (payload.highlights !== undefined) {
    payload.highlights = Array.isArray(payload.highlights)
      ? payload.highlights.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 20)
      : [];
  }

  // Admin creating on behalf of a vendor — vendor assignment is required
  if (req.user.role === 'admin' && !req.vendor) {
    if (!payload.vendor) throw ApiError.badRequest('Assign this product to an approved vendor');
    const Vendor = (await import('../models/Vendor.js')).default;
    const assigned = await Vendor.findOne({ _id: payload.vendor, status: 'approved' });
    if (!assigned) throw ApiError.badRequest('Selected vendor is not approved or does not exist');
    payload.vendor = assigned._id;
    if (!payload.location) payload.location = { region: assigned.region, city: assigned.city };
    if (!payload.status) payload.status = 'active';
    if (payload.status === 'active') {
      payload.approvedAt = new Date();
      payload.approvedBy = req.user._id;
    }
    const product = await Product.create(payload);
    return res.status(201).json({ product });
  }

  // Vendor create
  if (!req.vendor || req.vendor.status !== 'approved') {
    throw ApiError.forbidden('Only approved listers can publish listings');
  }
  payload.vendor = req.vendor._id;
  if (!payload.location) {
    payload.location = { region: req.vendor.region, city: req.vendor.city };
  }
  payload.status = settings.marketplace.requireProductApproval ? 'pending_approval' : 'active';
  if (payload.status === 'active') {
    payload.approvedAt = new Date();
  }

  const product = await Product.create(payload);
  res.status(201).json({
    product,
    message: payload.status === 'pending_approval' ? 'Listing submitted for admin approval' : 'Listing published',
  });
}

export async function updateProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');

  const isAdmin = req.user.role === 'admin';
  if (!isAdmin) {
    if (!req.vendor || String(product.vendor) !== String(req.vendor._id)) {
      throw ApiError.forbidden('Not your product');
    }
  }

  const {
    slug: _ignored,
    soldCount: _sold,
    isBoosted: _b,
    boostScore: _bs,
    inquiryCount: _inq,
    status: _st,
    ...rawUpdates
  } = req.body;
  const updates = normalizePropertyFields(rawUpdates);

  if (isAdmin && req.body.status) updates.status = req.body.status;

  if (isAdmin && req.body.vendor) {
    const Vendor = (await import('../models/Vendor.js')).default;
    const assigned = await Vendor.findOne({ _id: req.body.vendor, status: 'approved' });
    if (!assigned) throw ApiError.badRequest('Selected vendor is not approved or does not exist');
    updates.vendor = assigned._id;
  } else if (isAdmin && !product.vendor && !req.body.vendor) {
    throw ApiError.badRequest('Assign this product to an approved vendor');
  }

  if (!isAdmin) delete updates.vendor;

  if (updates.specs !== undefined) updates.specs = normalizeSpecs(updates.specs);
  if (updates.highlights !== undefined) {
    updates.highlights = Array.isArray(updates.highlights)
      ? updates.highlights.map((h) => String(h || '').trim()).filter(Boolean).slice(0, 20)
      : [];
  }

  if (!isAdmin && req.vendor) {
    const settings = await getSettings();
    if (settings.marketplace.requireProductApproval && product.status === 'active') {
      const sensitive = ['name', 'description', 'content', 'images', 'price', 'category', 'specs', 'videoUrl', 'virtualTourUrl', 'floorPlans', 'seo', 'location', ...PROPERTY_FIELDS].some(
        (k) => updates[k] !== undefined
      );
      if (sensitive) updates.status = 'pending_approval';
    }
  }

  Object.assign(product, updates);
  if (updates.specs !== undefined) {
    product.specs = updates.specs;
    product.markModified('specs');
  }
  if (updates.highlights !== undefined) {
    product.highlights = updates.highlights;
    product.markModified('highlights');
  }
  if (updates.amenities !== undefined) {
    product.amenities = updates.amenities;
    product.markModified('amenities');
  }
  await product.save();
  res.json({ product });
}

export async function deleteProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  if (req.user.role !== 'admin' && String(product.vendor) !== String(req.vendor?._id)) {
    throw ApiError.forbidden('Not your product');
  }
  await product.deleteOne();
  res.json({ message: 'Product deleted' });
}

export async function adjustStock(req, res) {
  const delta = Number(req.body.delta);
  if (!Number.isFinite(delta) || delta === 0) throw ApiError.badRequest('delta must be a non-zero number');

  const owned = req.user.role === 'admin' ? {} : { vendor: req.vendor._id };
  const product = await Product.findOneAndUpdate(
    { _id: req.params.id, ...owned, ...(delta < 0 && { stock: { $gte: -delta } }) },
    { $inc: { stock: delta } },
    { returnDocument: 'after' }
  );
  if (!product) throw ApiError.badRequest('Product not found or insufficient stock');
  res.json({ product });
}

export async function vendorListProducts(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { vendor: req.vendor._id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(req.query.q), 'i');
    filter.$or = [{ name: rx }, { sku: rx }, { brand: rx }];
  }
  const [products, total] = await Promise.all([
    Product.find(filter)
      .select('+privateNote')
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, pages: Math.ceil(total / limit) });
}

/** Public checklist of property features (ERE-style). */
export async function listPropertyFeatures(_req, res) {
  const { DEFAULT_PROPERTY_FEATURES } = await import('../models/Product.js');
  res.json({ features: DEFAULT_PROPERTY_FEATURES });
}

export async function adminApproveProduct(req, res) {
  const product = await Product.findById(req.params.id);
  if (!product) throw ApiError.notFound('Product not found');
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  if (
    mustFilterAssigned(req.user, 'moderation.view_all') &&
    String(product.assignedTo || '') !== String(req.user._id)
  ) {
    throw ApiError.forbidden('This product is not assigned to you');
  }
  const { decision, rejectionReason } = req.body;
  if (decision === 'approve') {
    product.status = 'active';
    product.approvedAt = new Date();
    product.approvedBy = req.user._id;
    product.rejectionReason = undefined;
  } else if (decision === 'reject') {
    product.status = 'rejected';
    product.rejectionReason = rejectionReason || 'Does not meet marketplace guidelines';
  } else {
    throw ApiError.badRequest('decision must be approve or reject');
  }
  await product.save();
  res.json({ product });
}

export async function adminPendingProducts(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { status: 'pending_approval' };
  const { mustFilterAssigned } = await import('../constants/permissions.js');
  const assigned = req.query.assigned;
  if (mustFilterAssigned(req.user, 'moderation.view_all') || assigned === 'me') {
    filter.assignedTo = req.user._id;
  } else if (assigned === 'unassigned') {
    filter.$and = [{ $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] }];
  } else if (assigned && assigned !== 'all') {
    filter.assignedTo = assigned;
  }
  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name slug')
      .populate('vendor', 'shopName email phone badge')
      .populate('assignedTo', 'name email staffRole')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit),
    Product.countDocuments(filter),
  ]);
  res.json({ products, total, page, pages: Math.ceil(total / limit) });
}
