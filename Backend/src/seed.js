import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Category from './models/Category.js';
import Product from './models/Product.js';
import Settings, { DEFAULT_SETTINGS } from './models/Settings.js';
import { updateSettings } from './services/settings.js';

const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;

const categories = [
  { name: 'Apartments', icon: 'building', sortOrder: 1, image: img('photo-1502672260266-1c1ef2d93688') },
  { name: 'Houses', icon: 'home', sortOrder: 2, image: img('photo-1564013799919-ab600027ffc6') },
  { name: 'Land', icon: 'map', sortOrder: 3, image: img('photo-1500382017468-9049fed747ef') },
  { name: 'Commercial', icon: 'briefcase', sortOrder: 4, image: img('photo-1486406146926-c627a92ad1ab') },
];

const products = (c) => [
  {
    name: '2-Bedroom Apartment · East Legon',
    brand: 'Legon Residences',
    category: c.Apartments,
    price: 4500,
    pricePeriod: 'month',
    listingType: 'rent',
    bedrooms: 2,
    bathrooms: 2,
    toilets: 2,
    parkingSpaces: 1,
    areaSqm: 95,
    furnishing: 'semi_furnished',
    amenities: ['Wi-Fi ready', '24/7 security', 'Backup power', 'Water reservoir'],
    availability: 'available',
    address: 'East Legon, Accra',
    stock: 1,
    images: [img('photo-1502672260266-1c1ef2d93688')],
    isFeatured: true,
    rating: 4.7,
    reviewCount: 18,
    highlights: ['Gated community', 'Walking distance to shops', 'Spacious balcony'],
    location: { region: 'Greater Accra', city: 'Accra', suburb: 'East Legon' },
    description: 'Bright 2-bedroom apartment in East Legon with modern finishes and reliable utilities.',
  },
  {
    name: '3-Bedroom Family House · Tema Community 25',
    brand: 'Harbour Homes',
    category: c.Houses,
    price: 850000,
    pricePeriod: 'once',
    listingType: 'sale',
    bedrooms: 3,
    bathrooms: 3,
    toilets: 3,
    parkingSpaces: 2,
    areaSqm: 180,
    landSizeSqm: 320,
    yearBuilt: 2019,
    furnishing: 'unfurnished',
    amenities: ['Walled & gated', 'Boys quarters', 'Kitchen cabinets'],
    availability: 'available',
    address: 'Community 25, Tema',
    stock: 1,
    images: [img('photo-1564013799919-ab600027ffc6')],
    isFeatured: true,
    rating: 4.8,
    reviewCount: 9,
    highlights: ['Title ready', 'Quiet neighbourhood', 'Close to schools'],
    location: { region: 'Greater Accra', city: 'Tema', suburb: 'Community 25' },
    description: 'Well-built 3-bedroom house on a sizeable plot — ideal for a growing family.',
  },
  {
    name: 'Residential Plot · Kasoa',
    brand: 'Coastal Lands',
    category: c.Land,
    price: 185000,
    pricePeriod: 'once',
    listingType: 'sale',
    bedrooms: 0,
    bathrooms: 0,
    landSizeSqm: 1000,
    amenities: ['Road access', 'Survey plan available'],
    availability: 'available',
    address: 'Kasoa, Central Region',
    stock: 1,
    images: [img('photo-1500382017468-9049fed747ef')],
    rating: 4.5,
    reviewCount: 4,
    highlights: ['100×100 ft', 'Dry land', 'Near main road'],
    location: { region: 'Central', city: 'Kasoa' },
    description: 'Cleared residential plot with road access and documentation ready for transfer.',
  },
  {
    name: 'Ground-Floor Shop · Osu Oxford Street',
    brand: 'City Retail Spaces',
    category: c.Commercial,
    price: 12000,
    pricePeriod: 'month',
    listingType: 'rent',
    bedrooms: 0,
    bathrooms: 1,
    toilets: 1,
    areaSqm: 60,
    amenities: ['High foot traffic', 'Glass frontage', 'Storage room'],
    availability: 'available',
    address: 'Oxford Street, Osu, Accra',
    stock: 1,
    images: [img('photo-1486406146926-c627a92ad1ab')],
    isFeatured: true,
    rating: 4.6,
    reviewCount: 11,
    highlights: ['Prime retail strip', 'Ready to occupy', 'Parking nearby'],
    location: { region: 'Greater Accra', city: 'Accra', suburb: 'Osu' },
    description: 'Street-facing commercial unit on Oxford Street — suited to retail or services.',
  },
  {
    name: 'Studio Apartment · Airport Residential',
    brand: 'Skyline Living',
    category: c.Apartments,
    price: 2800,
    pricePeriod: 'month',
    listingType: 'rent',
    bedrooms: 1,
    bathrooms: 1,
    toilets: 1,
    parkingSpaces: 1,
    areaSqm: 42,
    furnishing: 'furnished',
    amenities: ['Furnished', 'Air conditioning', 'Security'],
    availability: 'available',
    address: 'Airport Residential, Accra',
    stock: 1,
    images: [img('photo-1522708323590-d24dbb6b0267')],
    rating: 4.4,
    reviewCount: 7,
    location: { region: 'Greater Accra', city: 'Accra', suburb: 'Airport Residential' },
    description: 'Compact furnished studio close to the airport corridor — ideal for professionals.',
  },
  {
    name: '4-Bedroom Executive House · Cantonments',
    brand: 'Prestige Estates',
    category: c.Houses,
    price: 2200000,
    pricePeriod: 'once',
    listingType: 'sale',
    bedrooms: 4,
    bathrooms: 4,
    toilets: 5,
    parkingSpaces: 3,
    areaSqm: 320,
    landSizeSqm: 600,
    yearBuilt: 2015,
    furnishing: 'semi_furnished',
    amenities: ['Pool', 'Generator', 'Staff quarters', 'CCTV'],
    availability: 'under_offer',
    address: 'Cantonments, Accra',
    stock: 1,
    images: [img('photo-1600596542815-ffad4c1539a9')],
    isFeatured: true,
    rating: 4.9,
    reviewCount: 6,
    highlights: ['Diplomatic area', 'Private compound', 'Title deed'],
    location: { region: 'Greater Accra', city: 'Accra', suburb: 'Cantonments' },
    description: 'Executive family home in Cantonments with pool, generator and private compound.',
  },
];

async function seed() {
  await connectDB();

  const email = (process.env.ADMIN_EMAIL || 'superadmin').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '0903';
  const name = process.env.ADMIN_NAME || 'Superadmin';

  let admin = await User.findOne({ email }).select('+password');
  if (!admin) {
    admin = await User.findOne({
      email: { $in: ['admin@ebk.com', 'superadmin@novabuy.com', 'admin@novabuy.com', 'superadmin@novahomes.com', 'admin@novahomes.com', 'superadmin@heephomes.com', 'admin@heephomes.com'] },
    }).select('+password');
  }
  if (!admin) {
    admin = await User.create({
      name,
      email,
      password,
      role: 'admin',
      staffRole: 'super_admin',
    });
    console.log(`Created super admin: ${email} / ${password}`);
  } else {
    admin.name = name;
    admin.email = email;
    admin.role = 'admin';
    admin.staffRole = 'super_admin';
    admin.password = password;
    admin.isActive = true;
    await admin.save();
    console.log(`Updated super admin: ${email} / ${password}`);
  }

  try {
    await updateSettings({
      branding: {
        siteName: 'HeepHomes',
        tagline: 'Dream · Live · Belong',
      },
      content: {
        hero: {
          eyebrow: 'HeepHomes',
          title: 'Homes for sale and rent.',
          highlight: 'Across Ghana.',
          subtitle:
            'Browse apartments, houses, land and commercial spaces from verified home owners and agencies — inquire directly and schedule viewings.',
        },
        heroCarousel: DEFAULT_SETTINGS.content.heroCarousel,
        footer: {
          about:
            'HeepHomes connects buyers and renters with home owners and agencies across Ghana. Browse listings, send inquiries, and arrange viewings directly.',
          email: 'hello@heephomes.com',
        },
      },
      store: {
        flashDeal: { enabled: false },
      },
      marketplace: {
        requireProductApproval: true,
        shareCustomerContactWithVendor: true,
        fulfillmentMode: 'direct_to_vendor',
        escrowEnabled: false,
      },
    });
    console.log('Branding set to HeepHomes');
    await Settings.findOneAndUpdate(
      { key: 'global' },
      { $set: { 'branding.siteName': 'HeepHomes', 'branding.tagline': 'Dream · Live · Belong' } }
    );
  } catch (e) {
    console.warn('Settings update skipped:', e.message);
    await Settings.findOneAndUpdate(
      { key: 'global' },
      { $set: { 'branding.siteName': 'HeepHomes', 'branding.tagline': 'Dream · Live · Belong' } },
      { upsert: true }
    );
  }

  if ((await Product.countDocuments()) > 0) {
    console.log('Listings already exist, skipping catalog seed.');
  } else {
    const catMap = {};
    for (const data of categories) {
      const cat = await Category.findOneAndUpdate({ name: data.name }, data, {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      });
      if (!cat.slug) await cat.save();
      catMap[data.name] = cat._id;
    }
    for (const p of products(catMap)) await Product.create(p);
    console.log(`Seeded ${categories.length} categories and ${products(catMap).length} listings.`);
  }

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
