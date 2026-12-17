# CIRCULO REST API

Base URL: `http://<host>:5000/api` · JSON in/out · Auth: `Authorization: Bearer <JWT>`

Errors: `{ "success": false, "message": "...", "details": [{ "field", "message" }] }` with status 400 (validation), 401 (no/invalid token), 403 (forbidden / suspended), 404, 409 (conflict, e.g. overlapping dates), 501 (payments), 503 (Cloudinary not configured).

Legend: 🔓 public · 🔐 any logged-in user · 🏪 owner · 🛡 admin

## Auth
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/register` 🔓 | `{name, email, password (8+, letter+number), role: customer\|owner, phone?, city?}` → `{token, user}`. Admin cannot self-register. |
| POST | `/auth/login` 🔓 | `{email, password}` → `{token, user}` |
| POST | `/auth/forgot-password` 🔓 | `{email}` – same response whether or not the email exists. Sends token by SMTP, or logs it in dev. |
| POST | `/auth/reset-password` 🔓 | `{token, password}` (token valid 30 min) |
| POST | `/auth/change-password` 🔐 | `{currentPassword, newPassword}` |
| GET | `/auth/me` 🔐 | current user |

## Users
| PATCH | `/users/me` 🔐 | `{name?, phone?, city?, bio?, avatar?}` |
|---|---|---|
| POST | `/users/me/become-owner` 🔐 | switch role to owner |
| POST | `/users/me/push-token` 🔐 | `{token}` Expo push token |
| GET | `/users/:id` 🔓 | public profile + active listings (no email/phone) |

## Categories
GET `/categories` 🔓 · POST `/categories` 🛡 `{name, icon?}` · PATCH `/categories/:id` 🛡 `{name?, icon?, isActive?}` · DELETE `/categories/:id` 🛡 (blocked if listings exist)

## Products
| Method | Path | Notes |
|---|---|---|
| GET | `/products` 🔓 | Query: `q, category (id or slug), type (rent\|buy), minPrice, maxPrice, condition (csv), city, availableFrom, availableTo, sort (newest\|price_asc\|price_desc\|rating), page, limit` → `{items, page, pages, total}` |
| GET | `/products/home` 🔓 | `{featured, recent, rent, buy, recommended}` |
| GET | `/products/:id` 🔓 | `{product, unavailableDates[], reviews[], isWishlisted, isOwner}` |
| POST | `/products` 🏪 | `{title, description, category, images[1-8 URLs], conditionPhotos?, condition (new\|like_new\|good\|fair), location{city,area?}, listingType (rent\|buy\|both), rentPricePerDay?, salePrice?, deposit?, minRentDays?, maxRentDays?, unavailableDates?, isAvailable?}` |
| PATCH | `/products/:id` 🏪 | partial update, owner only |
| PATCH | `/products/:id/availability` 🏪 | `{isAvailable}` pause/resume |
| DELETE | `/products/:id` 🏪 | soft delete; 409 while requests/bookings are live |
| GET | `/products/mine` 🏪 | my listings |
| GET | `/products/mine/stats` 🏪 | dashboard numbers + earnings |
| GET | `/products/:productId/reviews` 🔓 | reviews |

## Rentals (separate from purchases)
Statuses: `pending → accepted → active → return_requested → completed`; also `rejected, cancelled, overdue, disputed, resolved`. Each change is appended to `statusHistory`.

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/rentals/quote` | 🔐 | `{productId, startDate, endDate}` → price breakdown + availability |
| POST | `/rentals` | 🔐 | create request (not own listing; dates validated; no overlaps) |
| GET | `/rentals/mine?status=a,b` | 🔐 | renter's bookings |
| GET | `/rentals/incoming?status=` | 🏪 | owner's incoming |
| GET | `/rentals/:id` | participant/admin | phone numbers only after acceptance |
| POST | `/rentals/:id/accept` | owner | re-checks overlap; auto-rejects clashing pending requests |
| POST | `/rentals/:id/reject` | owner | `{reason?}` |
| POST | `/rentals/:id/cancel` | renter/owner | renter: free until 24h before start; owner: reason required |
| POST | `/rentals/:id/handover` | owner | accepted → active |
| POST | `/rentals/:id/return-request` | renter | active/overdue → return_requested |
| POST | `/rentals/:id/confirm-return` | owner | → completed |
| POST | `/rentals/:id/dispute` | participant | `{reason}` |

Cost: `days × rentPricePerDay` (start and end day inclusive) + refundable `deposit`.

## Purchases
Statuses: `pending → accepted → completed`, or `rejected / cancelled`.

POST `/purchases` `{productId, message?}` · GET `/purchases/mine` · GET `/purchases/incoming` 🏪 · GET `/purchases/:id` · POST `/purchases/:id/accept|reject|complete` 🏪 · POST `/purchases/:id/cancel`

Accept reserves the item and rejects competing offers; complete marks the product `sold`.

## Reviews, wishlist, notifications, reports
- POST `/reviews` `{transactionType: rental|purchase, transactionId, rating 1-5, comment?}` – renter/buyer of a completed transaction only, once each. GET `/reviews/mine`
- GET `/wishlist` · POST/DELETE `/wishlist/:productId`
- GET `/notifications` (`{items, unread}`) · POST `/notifications/:id/read` · POST `/notifications/read-all`
- POST `/reports` `{targetType: product|user, targetId, reason, details?}` · GET `/reports/mine`

## Uploads
POST `/uploads?kind=product|avatar` 🔐 – multipart, field `images` (≤8 files, JPG/PNG/WEBP, ≤5 MB) → `{urls[]}` hosted on Cloudinary. 503 until Cloudinary keys are set.

## Payments (not active)
GET `/payments/status` → `{enabled:false}` · POST `/payments/order` → 501. Requires Razorpay merchant keys and implementing `services/payments.js`.

## Admin 🛡
GET `/admin/stats` · GET `/admin/users?q&role&status` · POST `/admin/users/:id/suspend {reason}` | `/reinstate` | `/verify {isVerified}` · GET `/admin/products?q&status` · PATCH `/admin/products/:id/status {status: active|under_review|removed}` · PATCH `/admin/products/:id/featured {isFeatured}` · GET `/admin/reports?status=open|resolved|dismissed|all` · POST `/admin/reports/:id/resolve {action: dismiss|remove_listing|flag_listing|suspend_user|resolve, note?}` · GET `/admin/transactions?type=rental|purchase&status` · POST `/admin/rentals/:id/resolve-dispute {resolution}`
