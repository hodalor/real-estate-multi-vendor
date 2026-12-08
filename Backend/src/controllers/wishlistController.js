import User from '../models/User.js';
import Product from '../models/Product.js';
import { ApiError } from '../utils/ApiError.js';

export async function listWishlist(req, res) {
  const user = await User.findById(req.user._id).populate({
    path: 'wishlist',
    match: { status: 'active' },
    select: '-costPrice',
    populate: [
      { path: 'category', select: 'name slug' },
      { path: 'vendor', select: 'shopName slug badge' },
    ],
  });
  res.json({ products: user.wishlist || [] });
}

export async function addWishlist(req, res) {
  const product = await Product.findOne({ _id: req.params.productId, status: 'active' });
  if (!product) throw ApiError.notFound('Product not found');
  await User.findByIdAndUpdate(req.user._id, { $addToSet: { wishlist: product._id } });
  res.status(201).json({ message: 'Added to wishlist', productId: product._id });
}

export async function removeWishlist(req, res) {
  await User.findByIdAndUpdate(req.user._id, { $pull: { wishlist: req.params.productId } });
  res.json({ message: 'Removed from wishlist' });
}
