import Order from '../models/Order.js';
import Product from '../models/Product.js';
import User from '../models/User.js';
import Vendor from '../models/Vendor.js';
import Dispute from '../models/Dispute.js';
import Expense, { EXPENSE_CATEGORIES } from '../models/Expense.js';
import { ApiError, paginate } from '../utils/ApiError.js';
import { hasPermission, mustFilterAssigned } from '../constants/permissions.js';

function rangeFromQuery(query) {
  const days = Math.min(365, Math.max(1, parseInt(query.days, 10) || 30));
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - days * 86400000);
  return { from, to };
}

const revenueMatch = (from, to) => ({
  createdAt: { $gte: from, $lte: to },
  status: { $nin: ['cancelled', 'awaiting_payment'] },
});

export async function dashboard(req, res) {
  const { from, to } = rangeFromQuery(req.query);

  const [summary] = await Order.aggregate([
    { $match: revenueMatch(from, to) },
    {
      $group: {
        _id: null,
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
        avgOrderValue: { $avg: '$total' },
      },
    },
  ]);

  const [daily, byStatus, topProducts, lowStock, customers, newCustomers, productCount, comboStats] =
    await Promise.all([
      Order.aggregate([
        { $match: revenueMatch(from, to) },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            revenue: { $sum: '$total' },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([
        { $match: revenueMatch(from, to) },
        { $unwind: '$items' },
        {
          $group: {
            _id: { $ifNull: ['$items.product', '$items.combo'] },
            kind: { $first: { $ifNull: ['$items.kind', 'product'] } },
            name: { $first: '$items.name' },
            image: { $first: '$items.image' },
            units: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          },
        },
        { $sort: { revenue: -1 } },
        { $limit: 5 },
      ]),
      Product.find({ status: 'active', $expr: { $lte: ['$stock', '$lowStockThreshold'] } })
        .select('name images stock lowStockThreshold sku')
        .sort({ stock: 1 })
        .limit(8),
      User.countDocuments({ role: 'customer' }),
      User.countDocuments({ role: 'customer', createdAt: { $gte: from, $lte: to } }),
      Product.countDocuments({ status: 'active' }),
      Order.aggregate([
        { $match: revenueMatch(from, to) },
        { $unwind: '$items' },
        { $match: { 'items.kind': 'combo' } },
        {
          $group: {
            _id: null,
            units: { $sum: '$items.quantity' },
            revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
            cost: { $sum: { $multiply: [{ $ifNull: ['$items.costPrice', 0] }, '$items.quantity'] } },
          },
        },
      ]),
    ]);

  const dailyMap = new Map(daily.map((d) => [d._id, d]));
  const series = [];
  for (let t = new Date(from); t <= to; t = new Date(t.getTime() + 86400000)) {
    const key = t.toISOString().slice(0, 10);
    series.push(dailyMap.get(key) || { _id: key, revenue: 0, orders: 0 });
  }

  const assignedOnlyOrders = mustFilterAssigned(req.user, 'orders.view_all');
  const assignedOnlyMods = mustFilterAssigned(req.user, 'moderation.view_all');
  const assignedOnlyVendors = mustFilterAssigned(req.user, 'vendors.view_all');
  const assignedOnlyDisputes = mustFilterAssigned(req.user, 'disputes.view_all');
  const me = req.user._id;

  const orderAssignFilter = assignedOnlyOrders ? { assignedTo: me } : {};
  const productAssignFilter = assignedOnlyMods ? { assignedTo: me } : {};
  const vendorAssignFilter = assignedOnlyVendors ? { assignedTo: me } : {};
  const disputeAssignFilter = assignedOnlyDisputes ? { assignedTo: me } : {};

  const [myOrders, pendingProducts, pendingVendors, openDisputes, hubQueue, unassignedOrders, unassignedProducts, unassignedVendors] =
    await Promise.all([
      hasPermission(req.user, 'orders.view')
        ? Order.countDocuments({ ...orderAssignFilter, status: { $nin: ['cancelled', 'receipt_confirmed'] } })
        : 0,
      hasPermission(req.user, 'moderation.products')
        ? Product.countDocuments({ status: 'pending_approval', ...productAssignFilter })
        : 0,
      hasPermission(req.user, 'vendors.view')
        ? Vendor.countDocuments({ status: 'pending', ...vendorAssignFilter })
        : 0,
      hasPermission(req.user, 'disputes.view')
        ? Dispute.countDocuments({ status: { $in: ['open', 'under_review'] }, ...disputeAssignFilter })
        : 0,
      hasPermission(req.user, 'orders.hub')
        ? Order.countDocuments({ status: { $in: ['ready_for_pickup', 'at_hub'] }, ...orderAssignFilter })
        : 0,
      hasPermission(req.user, 'orders.assign') || hasPermission(req.user, 'orders.view_all')
        ? Order.countDocuments({ $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }], status: { $nin: ['cancelled', 'receipt_confirmed'] } })
        : 0,
      hasPermission(req.user, 'moderation.assign') || hasPermission(req.user, 'moderation.view_all')
        ? Product.countDocuments({ status: 'pending_approval', $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] })
        : 0,
      hasPermission(req.user, 'vendors.assign') || hasPermission(req.user, 'vendors.view_all')
        ? Vendor.countDocuments({ status: 'pending', $or: [{ assignedTo: null }, { assignedTo: { $exists: false } }] })
        : 0,
    ]);

  const showAnalytics = hasPermission(req.user, 'dashboard.analytics');

  res.json({
    range: { from, to },
    staffRole: req.user.staffRole || 'super_admin',
    queues: {
      myOrders,
      pendingProducts,
      pendingVendors,
      openDisputes,
      hubQueue,
      unassignedOrders,
      unassignedProducts,
      unassignedVendors,
    },
    summary: {
      revenue: showAnalytics ? summary?.revenue || 0 : null,
      orders: summary?.orders || 0,
      avgOrderValue: showAnalytics ? summary?.avgOrderValue || 0 : null,
      customers: hasPermission(req.user, 'customers.view') ? customers : null,
      newCustomers: hasPermission(req.user, 'customers.view') ? newCustomers : null,
      products: productCount,
    },
    daily: showAnalytics ? series : [],
    combos: showAnalytics
      ? {
          units: comboStats[0]?.units || 0,
          revenue: comboStats[0]?.revenue || 0,
          profit: (comboStats[0]?.revenue || 0) - (comboStats[0]?.cost || 0),
        }
      : null,
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    topProducts: showAnalytics ? topProducts : [],
    lowStock: hasPermission(req.user, 'products.view') ? lowStock : [],
    recentOrders: hasPermission(req.user, 'orders.view')
      ? await Order.find(orderAssignFilter)
          .populate('customer', 'name email')
          .populate('assignedTo', 'name')
          .sort({ createdAt: -1 })
          .limit(6)
      : [],
  });
}

export async function finance(req, res) {
  const { from, to } = rangeFromQuery(req.query);
  const paidMatch = { paymentStatus: 'paid', paidAt: { $gte: from, $lte: to } };

  const [sales] = await Order.aggregate([
    { $match: paidMatch },
    { $unwind: '$items' },
    {
      $group: {
        _id: null,
        grossSales: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
        cogs: { $sum: { $multiply: [{ $ifNull: ['$items.costPrice', 0] }, '$items.quantity'] } },
      },
    },
  ]);

  const [delivery] = await Order.aggregate([
    { $match: paidMatch },
    { $group: { _id: null, deliveryIncome: { $sum: '$deliveryFee' }, paidOrders: { $sum: 1 } } },
  ]);

  const [outstanding] = await Order.aggregate([
    { $match: { paymentStatus: 'unpaid', status: { $nin: ['cancelled', 'awaiting_payment'] } } },
    { $group: { _id: null, amount: { $sum: '$total' }, count: { $sum: 1 } } },
  ]);

  const expensesByCategory = await Expense.aggregate([
    { $match: { date: { $gte: from, $lte: to } } },
    { $group: { _id: '$category', amount: { $sum: '$amount' } } },
    { $sort: { amount: -1 } },
  ]);
  const totalExpenses = expensesByCategory.reduce((s, e) => s + e.amount, 0);

  const monthly = await Order.aggregate([
    { $match: paidMatch },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$paidAt' } },
        revenue: { $sum: '$total' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const monthlyExpenses = await Expense.aggregate([
    { $match: { date: { $gte: from, $lte: to } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, expenses: { $sum: '$amount' } } },
  ]);
  const expMap = Object.fromEntries(monthlyExpenses.map((m) => [m._id, m.expenses]));
  const months = [...new Set([...monthly.map((m) => m._id), ...monthlyExpenses.map((m) => m._id)])].sort();

  const byPaymentMethod = await Order.aggregate([
    { $match: paidMatch },
    { $group: { _id: '$paymentMethod', amount: { $sum: '$total' }, count: { $sum: 1 } } },
  ]);

  const grossSales = sales?.grossSales || 0;
  const cogs = sales?.cogs || 0;
  const deliveryIncome = delivery?.deliveryIncome || 0;
  const grossProfit = grossSales - cogs;

  res.json({
    range: { from, to },
    grossSales,
    deliveryIncome,
    revenue: grossSales + deliveryIncome,
    cogs,
    grossProfit,
    grossMargin: grossSales ? grossProfit / grossSales : 0,
    totalExpenses,
    netProfit: grossProfit + deliveryIncome - totalExpenses,
    paidOrders: delivery?.paidOrders || 0,
    outstanding: { amount: outstanding?.amount || 0, count: outstanding?.count || 0 },
    expensesByCategory,
    byPaymentMethod,
    monthly: months.map((m) => {
      const revenue = monthly.find((x) => x._id === m)?.revenue || 0;
      const expenses = expMap[m] || 0;
      return { month: m, revenue, expenses, profit: revenue - expenses };
    }),
  });
}

export async function listExpenses(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = req.query.category ? { category: req.query.category } : {};
  const [expenses, total] = await Promise.all([
    Expense.find(filter).sort({ date: -1 }).skip(skip).limit(limit),
    Expense.countDocuments(filter),
  ]);
  res.json({ expenses, total, page, pages: Math.ceil(total / limit), categories: EXPENSE_CATEGORIES });
}

export async function createExpense(req, res) {
  const expense = await Expense.create({ ...req.body, createdBy: req.user._id });
  res.status(201).json({ expense });
}

export async function updateExpense(req, res) {
  const expense = await Expense.findByIdAndUpdate(req.params.id, req.body, {
    returnDocument: 'after',
    runValidators: true,
  });
  if (!expense) throw ApiError.notFound('Expense not found');
  res.json({ expense });
}

export async function deleteExpense(req, res) {
  const expense = await Expense.findByIdAndDelete(req.params.id);
  if (!expense) throw ApiError.notFound('Expense not found');
  res.json({ message: 'Expense deleted' });
}

export async function listCustomers(req, res) {
  const { page, limit, skip } = paginate(req.query);
  const filter = { role: 'customer' };
  if (req.query.q) {
    const rx = new RegExp(String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  const stats = await Order.aggregate([
    { $match: { customer: { $in: users.map((u) => u._id) }, status: { $nin: ['cancelled', 'awaiting_payment'] } } },
    { $group: { _id: '$customer', orders: { $sum: 1 }, spent: { $sum: '$total' }, lastOrderAt: { $max: '$createdAt' } } },
  ]);
  const statMap = Object.fromEntries(stats.map((s) => [String(s._id), s]));

  res.json({
    customers: users.map(({ password: _p, ...u }) => ({
      ...u,
      orders: statMap[String(u._id)]?.orders || 0,
      spent: statMap[String(u._id)]?.spent || 0,
      lastOrderAt: statMap[String(u._id)]?.lastOrderAt || null,
    })),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
}

export async function toggleCustomer(req, res) {
  const user = await User.findOne({ _id: req.params.id, role: 'customer' });
  if (!user) throw ApiError.notFound('Customer not found');
  user.isActive = !user.isActive;
  await user.save();
  res.json({ user });
}
