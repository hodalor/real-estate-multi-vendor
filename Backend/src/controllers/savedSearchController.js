import SavedSearch from '../models/SavedSearch.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { notify } from '../services/notify.js';

async function matchFilter(query = {}) {
  const filter = { status: 'active' };
  const and = [{ $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: new Date() } }] }];
  if (query.listingType) filter.listingType = query.listingType;
  if (query.region) filter['location.region'] = new RegExp(`^${query.region}$`, 'i');
  if (query.city) filter['location.city'] = new RegExp(query.city, 'i');
  if (query.suburb) filter['location.suburb'] = new RegExp(query.suburb, 'i');
  if (query.category) {
    if (/^[a-f\d]{24}$/i.test(String(query.category))) filter.category = query.category;
    else {
      const cat = await Category.findOne({ slug: query.category, status: 'approved' });
      if (cat) filter.category = cat._id;
    }
  }
  if (query.bedrooms) filter.bedrooms = { $gte: Number(query.bedrooms) };
  if (query.minPrice || query.maxPrice) {
    filter.price = {};
    if (query.minPrice) filter.price.$gte = Number(query.minPrice);
    if (query.maxPrice) filter.price.$lte = Number(query.maxPrice);
  }
  if (query.q) {
    const rx = new RegExp(String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    and.push({ $or: [{ name: rx }, { description: rx }, { address: rx }, { tags: rx }] });
  }
  filter.$and = and;
  return filter;
}

export async function createSavedSearch(req, res) {
  const count = await SavedSearch.countDocuments({ user: req.user._id });
  if (count >= 20) throw ApiError.badRequest('You can save up to 20 searches');
  const search = await SavedSearch.create({
    user: req.user._id,
    name: String(req.body.name || 'Saved search').trim().slice(0, 80),
    query: req.body.query || {},
    emailAlerts: req.body.emailAlerts !== false,
  });
  res.status(201).json({ search });
}

export async function listSavedSearches(req, res) {
  const searches = await SavedSearch.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json({ searches });
}

export async function deleteSavedSearch(req, res) {
  const search = await SavedSearch.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!search) throw ApiError.notFound('Saved search not found');
  res.json({ ok: true });
}

export async function runSavedSearchAlerts() {
  const searches = await SavedSearch.find({ emailAlerts: true }).limit(500);
  let sent = 0;
  for (const s of searches) {
    const since = s.lastAlertedAt || s.createdAt;
    const filter = await matchFilter(s.query);
    filter.createdAt = { $gt: since };
    const matches = await Product.find(filter).select('name slug price listingType location images').limit(8);
    if (!matches.length) continue;
    const user = await User.findById(s.user).select('name email');
    if (user?.email) {
      await notify.savedSearchAlert(user, s, matches);
      sent += 1;
    }
    s.lastAlertedAt = new Date();
    s.lastMatchCount = matches.length;
    await s.save();
  }
  return sent;
}
