/**
 * Development seed: node src/seed/seed.js   (or: npm run seed)
 * Wipes users/products/transactions and recreates demo data.
 * Demo images use picsum.photos placeholders; real listings use Cloudinary uploads.
 */
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Product = require('../models/Product');
const RentalBooking = require('../models/RentalBooking');
const PurchaseRequest = require('../models/PurchaseRequest');
const Review = require('../models/Review');
const Wishlist = require('../models/Wishlist');
const Notification = require('../models/Notification');
const Report = require('../models/Report');
const { slugify } = require('../controllers/category.controller');

const CATEGORIES = [
  ['Clothing & Ethnic Wear', 'shirt-outline'],
  ['Jewellery & Accessories', 'diamond-outline'],
  ['Electronics', 'laptop-outline'],
  ['Cameras', 'camera-outline'],
  ['Household Items', 'home-outline'],
  ['Home Decor', 'flower-outline'],
  ['Luggage', 'briefcase-outline'],
  ['Books', 'book-outline'],
  ['Sports Equipment', 'football-outline'],
  ['Event Supplies', 'balloon-outline'],
];

const img = (seed, n = 3) => Array.from({ length: n }, (_, i) => `https://picsum.photos/seed/circulo-${seed}-${i}/800/600`);

// [title, category, type, rent/day, sale, deposit, condition, city, description]
const PRODUCTS = [
  ['Banarasi Silk Saree (Wedding Wear)', 'Clothing & Ethnic Wear', 'rent', 450, null, 1500, 'like_new', 'Bengaluru', 'Rich maroon Banarasi silk saree with gold zari border. Dry-cleaned after every rental. Blouse piece included.'],
  ['Men’s Sherwani Set – Ivory', 'Clothing & Ethnic Wear', 'both', 700, 6500, 2500, 'good', 'Bengaluru', 'Ivory sherwani with stole and churidar. Size 40. Worn twice at family weddings.'],
  ['Temple Jewellery Necklace Set', 'Jewellery & Accessories', 'rent', 300, null, 2000, 'like_new', 'Mysuru', 'Antique gold-finish temple necklace with matching earrings and maang tikka.'],
  ['Canon EOS 200D DSLR + 18-55mm', 'Cameras', 'rent', 600, null, 5000, 'good', 'Bengaluru', 'Great starter DSLR. Includes two batteries, 32GB card and a padded bag.'],
  ['Sony A6000 Mirrorless Camera', 'Cameras', 'both', 800, 28000, 6000, 'good', 'Hubballi', '24MP mirrorless with kit lens. Low shutter count, no scratches on sensor.'],
  ['GoPro Hero 9 Action Camera', 'Cameras', 'rent', 400, null, 3500, 'like_new', 'Bengaluru', 'Perfect for treks and trips. Comes with mounts, waterproof case and 2 batteries.'],
  ['Portable Projector 1080p', 'Electronics', 'rent', 350, null, 3000, 'good', 'Bengaluru', 'Bright LED projector with HDMI and USB. Ideal for movie nights and small events.'],
  ['PS4 Slim with 2 Controllers', 'Electronics', 'both', 250, 14500, 4000, 'fair', 'Mysuru', 'PlayStation 4 Slim 500GB with two controllers and FIFA, GTA V.'],
  ['Pressure Cooker 7L (Hawkins)', 'Household Items', 'rent', 40, null, 300, 'good', 'Bengaluru', 'Large cooker for functions and gatherings.'],
  ['Handcrafted Brass Urli Set', 'Home Decor', 'both', 120, 2200, 500, 'like_new', 'Mangaluru', 'Set of 3 brass urlis for floral arrangements. Great for housewarming decor.'],
  ['Samsonite Cabin Luggage 55cm', 'Luggage', 'rent', 150, null, 1000, 'good', 'Bengaluru', 'Hard-shell 4-wheel spinner, TSA lock. Light scuffs, fully functional.'],
  ['Atomic Habits & 4 Self-help Bestsellers', 'Books', 'buy', null, 650, 0, 'good', 'Bengaluru', 'Bundle of 5 popular self-help paperbacks in good condition.'],
  ['Yonex Badminton Racquet Pair', 'Sports Equipment', 'both', 80, 1800, 400, 'good', 'Bengaluru', 'Two Yonex Nanoray racquets with covers and 3 shuttles.'],
  ['Trekking Tent – 3 Person', 'Sports Equipment', 'rent', 350, null, 2500, 'good', 'Hubballi', 'Waterproof 3-person dome tent with rainfly. Perfect for weekend treks.'],
  ['Event Decor: LED Fairy Light Curtains (x6)', 'Event Supplies', 'rent', 200, null, 800, 'like_new', 'Bengaluru', 'Six 3x3m warm-white fairy light curtains. Ideal for weddings and birthdays.'],
  ['Folding Chairs & Tables Set (20 pcs)', 'Event Supplies', 'rent', 500, null, 2000, 'good', 'Mysuru', 'Sturdy folding furniture for small functions. Delivery can be arranged.'],
];

async function seed({ reset = true, quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  if (reset) {
    await Promise.all([User, Category, Product, RentalBooking, PurchaseRequest, Review, Wishlist, Notification, Report].map((m) => m.deleteMany({})));
  }
  // Make sure text/unique indexes exist before inserts (matters on a fresh database).
  await Promise.all([User, Category, Product, RentalBooking, PurchaseRequest, Review, Wishlist, Notification, Report].map((m) => m.syncIndexes()));

  const cats = await Category.insertMany(CATEGORIES.map(([name, icon]) => ({ name, icon, slug: slugify(name) })));
  const catId = Object.fromEntries(cats.map((c) => [c.name, c._id]));

  const hash = (p) => bcrypt.hash(p, 10);
  const [adminHash, userHash] = await Promise.all([hash(process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'), hash('Password@123')]);

  const admin = await User.create({
    name: 'Circulo Admin', email: process.env.SEED_ADMIN_EMAIL || 'admin@circulo.app',
    passwordHash: adminHash, role: 'admin', isVerified: true, city: 'Bengaluru',
  });
  const [owner1, owner2, owner3] = await User.insertMany([
    { name: 'Priya Sharma', email: 'priya@circulo.app', passwordHash: userHash, role: 'owner', phone: '9876500001', city: 'Bengaluru', isVerified: true, bio: 'Weddings, festivals and photography gear.' },
    { name: 'Rahul Gowda', email: 'rahul@circulo.app', passwordHash: userHash, role: 'owner', phone: '9876500002', city: 'Mysuru', isVerified: true },
    { name: 'Anita Rao', email: 'anita@circulo.app', passwordHash: userHash, role: 'owner', phone: '9876500003', city: 'Hubballi' },
  ]);
  const [cust1, cust2] = await User.insertMany([
    { name: 'Arjun Mehta', email: 'arjun@circulo.app', passwordHash: userHash, role: 'customer', phone: '9876500011', city: 'Bengaluru' },
    { name: 'Sneha Kulkarni', email: 'sneha@circulo.app', passwordHash: userHash, role: 'customer', phone: '9876500012', city: 'Bengaluru' },
  ]);

  const owners = [owner1, owner2, owner3];
  const products = [];
  for (const [i, [title, cat, type, rent, sale, deposit, condition, city, description]] of PRODUCTS.entries()) {
    const owner = city === 'Mysuru' ? owner2 : city === 'Hubballi' ? owner3 : owners[i % 2 === 0 ? 0 : 1];
    products.push(
      await Product.create({
        owner: owner._id, category: catId[cat], title, description, images: img(i), conditionPhotos: img(`c${i}`, 1),
        condition, location: { city, area: city === 'Bengaluru' ? ['Indiranagar', 'Jayanagar', 'Koramangala'][i % 3] : undefined },
        listingType: type, rentPricePerDay: rent || undefined, salePrice: sale || undefined, deposit,
        minRentDays: 1, maxRentDays: 14, isFeatured: i % 4 === 0,
      })
    );
  }

  // A few transactions in different states so dashboards aren't empty.
  const day = 86400000;
  const d = (n) => new Date(Date.UTC(...(() => { const x = new Date(Date.now() + n * day); return [x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()]; })()));
  const mkRental = async (product, customer, status, startOff, days) => {
    const start = d(startOff);
    const end = d(startOff + days - 1);
    const rentTotal = days * product.rentPricePerDay;
    return RentalBooking.create({
      product: product._id, customer: customer._id, owner: product.owner, startDate: start, endDate: end, days,
      pricePerDay: product.rentPricePerDay, rentTotal, deposit: product.deposit, grandTotal: rentTotal + product.deposit,
      status, returnDueDate: new Date(end.getTime() + day - 1),
      productSnapshot: { title: product.title, image: product.images[0] },
      statusHistory: [{ status: 'pending', by: customer._id, note: 'Request submitted' }, ...(status !== 'pending' ? [{ status, by: product.owner }] : [])],
    });
  };
  await mkRental(products[0], cust1, 'pending', 5, 2);
  await mkRental(products[3], cust1, 'accepted', 8, 3);
  const done = await mkRental(products[5], cust2, 'completed', -10, 3);
  await Review.create({ product: products[5]._id, reviewer: cust2._id, reviewee: products[5].owner, transactionType: 'rental', transaction: done._id, rating: 5, comment: 'Camera was in perfect shape and pickup was smooth!' });
  await Product.updateOne({ _id: products[5]._id }, { ratingAvg: 5, ratingCount: 1 });
  await User.updateOne({ _id: products[5].owner }, { ratingAvg: 5, ratingCount: 1 });

  await PurchaseRequest.create({
    product: products[4]._id, buyer: cust2._id, owner: products[4].owner, price: products[4].salePrice, status: 'pending',
    productSnapshot: { title: products[4].title, image: products[4].images[0] }, statusHistory: [{ status: 'pending', by: cust2._id }],
  });
  await Report.create({ reporter: cust1._id, targetType: 'product', targetProduct: products[7]._id, reason: 'misleading', details: 'Photos do not show the console condition clearly.' });
  await Wishlist.create({ user: cust1._id, product: products[1]._id });

  log(`Seeded ${cats.length} categories, ${products.length} products, 6 users.`);
  log(`Admin: ${admin.email} / ${process.env.SEED_ADMIN_PASSWORD || 'Admin@12345'}`);
  log('Owners: priya@ / rahul@ / anita@circulo.app   Customers: arjun@ / sneha@circulo.app   Password: Password@123');
  return { admin, owners, customers: [cust1, cust2], products, categories: cats };
}

module.exports = { seed };

if (require.main === module) {
  connectDB(env.mongoUri)
    .then(() => seed())
    .then(() => process.exit(0))
    .catch((e) => { console.error(e); process.exit(1); });
}
