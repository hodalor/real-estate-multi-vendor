import Category from '../models/Category.js';
import Product from '../models/Product.js';
import { ApiError, paginate } from '../utils/ApiError.js';

export async function listCategories(req, res) {
  const isAdmin = req.user?.role === 'admin';
  // Legacy categories may have no status — treat missing as approved.
  let filter = { isActive: true, $or: [{ status: 'approved' }, { status: { $exists: false } }] };
  if (isAdmin && req.query.all === 'true') filter = {};
  if (isAdmin && req.query.status) filter = { status: req.query.status };

  const categories = await Category.find(filter).sort({ sortOrder: 1, name: 1 }).lean();

  const counts = await Product.aggregate([
    { $match: { status: 'active' } },
    { $group: { _id: '$category', count: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));

  res.json({ categories: categories.map((c) => ({ ...c, productCount: countMap[String(c._id)] || 0 })) });
}

export async function getCategory(req, res) {
  const { idOrSlug } = req.params;
  const query = /^[a-f\d]{24}$/i.test(idOrSlug) ? { _id: idOrSlug } : { slug: idOrSlug };
  const category = await Category.findOne({
    ...query,
    $or: [{ status: 'approved' }, { status: { $exists: false } }, { status: null }],
  });
  if (!category) throw ApiError.notFound('Category not found');
  res.json({ category });
}

export async function createCategory(req, res) {
  const category = await Category.create({ ...req.body, status: 'approved', approvedAt: new Date(), approvedBy: req.user._id });
  res.status(201).json({ category });
}

export async function updateCategory(req, res) {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  Object.assign(category, req.body);
  await category.save();
  res.json({ category });
}

export async function deleteCategory(req, res) {
  const inUse = await Product.countDocuments({ category: req.params.id });
  if (inUse) throw ApiError.badRequest(`Category has ${inUse} product(s). Move or delete them first.`);
  const category = await Category.findByIdAndDelete(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  res.json({ message: 'Category deleted' });
}

/** Vendors / users propose a category that does not exist yet. */
export async function proposeCategory(req, res) {
  const name = req.body.name?.trim();
  if (!name || name.length < 2) throw ApiError.badRequest('Category name is required');

  const existing = await Category.findOne({
    name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    status: 'approved',
  });
  if (existing) {
    return res.json({ category: existing, message: 'Category already exists', existed: true });
  }

  const pending = await Category.findOne({
    name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    status: 'pending',
  });
  if (pending) {
    return res.json({ category: pending, message: 'This category is already awaiting approval', existed: true });
  }

  const category = await Category.create({
    name,
    description: req.body.description,
    parent: req.body.parent || null,
    status: 'pending',
    isActive: false,
    proposedBy: req.user._id,
  });
  res.status(201).json({ category, message: 'Category submitted for admin approval' });
}

export async function adminPendingCategories(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { status: 'pending' };
  const [categories, total] = await Promise.all([
    Category.find(filter).populate('proposedBy', 'name email').sort({ createdAt: 1 }).skip(skip).limit(limit),
    Category.countDocuments(filter),
  ]);
  res.json({ categories, total, page, pages: Math.ceil(total / limit) });
}

export async function adminReviewCategory(req, res) {
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  const { decision, rejectionReason } = req.body;
  if (decision === 'approve') {
    category.status = 'approved';
    category.isActive = true;
    category.approvedAt = new Date();
    category.approvedBy = req.user._id;
    category.rejectionReason = undefined;
  } else if (decision === 'reject') {
    category.status = 'rejected';
    category.isActive = false;
    category.rejectionReason = rejectionReason || 'Not suitable for the marketplace';
  } else {
    throw ApiError.badRequest('decision must be approve or reject');
  }
  await category.save();
  res.json({ category });
}
