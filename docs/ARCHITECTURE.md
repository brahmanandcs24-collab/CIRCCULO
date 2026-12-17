# CIRCULO – Architecture

**Use more. Waste less.** Community rental + resale marketplace.

## Components

| Part | Tech | Purpose |
|------|------|---------|
| `frontend/` | Expo (React Native), TypeScript, Expo Router, Zustand, Axios, RHF + Zod | Customer + Owner mobile app (Android first) |
| `backend/` | Node 22, Express 4, Mongoose 8, JWT, bcryptjs, Zod, Multer, Cloudinary | REST API, business rules, RBAC |
| `admin/` | Vite + React + TypeScript (responsive web) | Moderation, users, categories, transactions, stats |
| MongoDB | Atlas or local | Persistence |
| Cloudinary | Image CDN | Listing/avatar/condition photos |
| Razorpay | (not enabled) | Payment hooks stubbed, off until merchant keys exist |

## Roles
- `customer` – browse, rent, buy, wishlist, review, report
- `owner` – everything a customer can + list/manage products, handle requests
- `admin` – moderation only, created via seed script (never self-registered)

Any user can switch to `owner` via `POST /api/users/me/become-owner`.

## Backend layout
```
backend/
  package.json  .env.example
  src/
    server.js            # boot + DB connect
    app.js               # express app (testable, no listen)
    config/              # env, db, cloudinary
    models/              # User Category Product RentalBooking PurchaseRequest Review Wishlist Notification Report
    middleware/          # auth, rbac, validate, error, upload, rateLimit
    controllers/         # auth user category product rental purchase review wishlist notification report admin upload
    routes/              # one router per controller + index
    services/            # pricing, availability, notify, mailer, payments (gateway stub), reminders
    utils/               # ApiError, asyncHandler, pagination
    seed/seed.js         # categories, admin, owners, customers, products
  tests/                 # end-to-end workflow test
```

## Data model (ObjectId refs)
- **User**: name, email (unique), passwordHash, role, phone, city, avatar, isVerified, status (`active|suspended`), reset token hash/expiry, pushToken
- **Category**: name, slug, icon, isActive
- **Product**: owner→User, category→Category, title, description, images[], conditionPhotos[], condition, location{city,area}, listingType (`rent|buy|both`), rentPricePerDay, salePrice, deposit, minRentDays, maxRentDays, unavailableDates[], isAvailable, status (`active|sold|removed|under_review`), ratingAvg, ratingCount, text index
- **RentalBooking**: product, customer, owner, startDate, endDate, days, pricePerDay, rentTotal, deposit, grandTotal, status, statusHistory[], returnDueDate, payment{status,gateway,orderId} (`unpaid` only until gateway configured), cancellation, dispute
- **PurchaseRequest**: product, buyer, owner, offerPrice(=salePrice), status, statusHistory[], payment{}
- **Review**: product, reviewer, reviewee, booking/purchase ref, rating 1–5, comment (unique per transaction+reviewer)
- **Wishlist**: user, product (unique pair)
- **Notification**: user, type, title, body, data, isRead
- **Report**: reporter, targetType (`product|user`), target, reason, details, status (`open|resolved|dismissed`), adminNote

## State machines
**Rental**: `pending → accepted → active (handed over) → return_requested → completed`
side exits: `pending → rejected | cancelled`, `accepted → cancelled`, `active → overdue → completed`, `active|overdue|return_requested → disputed → completed|resolved`
**Purchase**: `pending → accepted → completed (handover confirmed)`; `pending → rejected | cancelled`; `accepted → cancelled`

Every transition appends to `statusHistory` with actor + timestamp, and only the allowed actor (owner / customer) may perform it.

## Key rules (enforced server-side)
- Owner cannot rent/buy own listing; removed/unavailable/non-active products reject requests
- Rent requests need `listingType ∈ {rent, both}`; buy needs `{buy, both}`
- Accepting a rental re-checks overlap against `accepted|active|overdue|return_requested|disputed` bookings and owner-blocked dates inside a Mongo transaction-safe check
- Accepting a purchase marks the product `sold` (hidden from listings) and auto-rejects other pending buy requests
- Cost = `days × rentPricePerDay` (inclusive of start & end day), deposit shown separately
- Payments: no simulated success. `services/payments.js` exposes `isConfigured()`; all booking payments stay `unpaid` ("pay on handover") until Razorpay keys are set

## API surface
Documented in `docs/API.md`.
