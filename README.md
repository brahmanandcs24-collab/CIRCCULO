# CIRCULO – Use more. Waste less.

Community rental + resale marketplace. Expo (React Native) app, Express/MongoDB API, React admin panel.

```
circulo/
  backend/   Express + Mongoose API (JWT, RBAC, Cloudinary, seed, tests)
  frontend/  Expo SDK 58 app (TypeScript, Expo Router, Zustand, Axios, RHF + Zod)
  admin/     Vite + React moderation dashboard
  docs/      API.md, ARCHITECTURE.md
```

## 1. Prerequisites
Node 18+ (22 recommended), npm, a MongoDB database, an Android phone with **Expo Go** (or Android Studio emulator).

**MongoDB** – either local `mongod`, or free MongoDB Atlas: create cluster → Database Access (user/password) → Network Access (allow your IP) → Connect → copy the `mongodb+srv://…` string.

**Cloudinary** (image uploads) – sign up at cloudinary.com → Dashboard → copy Cloud name, API Key, API Secret. Without these the app works, but adding photos fails with a clear "uploads not configured" message.

**Razorpay (optional, not active)** – online payments are intentionally NOT simulated. Bookings use "pay the owner at handover". To enable later: Razorpay merchant account → API keys → set `RAZORPAY_KEY_ID/SECRET` and implement `backend/src/services/payments.js` (order creation + signature verification + webhook).

## 2. Backend
```bash
cd backend
cp .env.example .env      # fill MONGODB_URI, JWT_SECRET, CLOUDINARY_*
npm install
npm run seed              # demo categories, users, 15 products, sample bookings (wipes data!)
npm run dev               # http://localhost:5000/api/health
```
Password-reset emails need SMTP (`SMTP_*`); without it the reset token is printed in the server log (development).

Demo logins (seed): `admin@circulo.app / Admin@12345` · owners `priya@`, `rahul@`, `anita@circulo.app` · customers `arjun@`, `sneha@circulo.app` — all `Password@123`.

## 3. Mobile app
```bash
cd frontend
cp .env.example .env      # set EXPO_PUBLIC_API_URL
npm install
npx expo start
```
- **Physical Android phone** (same Wi-Fi as your computer): set `EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:5000/api`, scan the QR with Expo Go. Allow port 5000 in your firewall.
- **Android emulator**: `EXPO_PUBLIC_API_URL=http://10.0.2.2:5000/api`, press `a`.
- Restart `expo start` after changing `.env`. Push notifications need a development build + EAS project id; in-app notifications work everywhere.

## 4. Admin panel
```bash
cd admin
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm install && npm run dev   # http://localhost:5173
```
Sign in with the seeded admin. For a browser on another origin, add it to `CLIENT_ORIGINS` in `backend/.env`.

## 5. Build an APK with EAS
```bash
npm i -g eas-cli
cd frontend
eas login
eas init                                  # creates the project id in app.json
# edit eas.json: set EXPO_PUBLIC_API_URL to your DEPLOYED api (a phone can't reach localhost)
eas build -p android --profile preview    # produces an installable .apk
```
Deploy the backend first (Render/Railway/Fly etc.) with the same env vars as `.env`, using Atlas as the database.

## 6. Tests
```bash
cd backend
npm test            # smoke tests (no DB) + full workflow test
```
`tests/workflow.test.js` covers: register/login, owner creates listing, search/filter, rental request, overlap prevention, owner accept, booking confirmation, handover → return → review, purchase request/accept/complete, wishlist, admin reports/suspension/disputes. It uses `mongodb-memory-server` (downloads a MongoDB binary on first run) or set `TEST_MONGODB_URI` to a throwaway database.

## 7. Feature map
Customer: onboarding, register/login/forgot/reset, home feeds, categories, search + filters (category, rent/buy, price, condition, city, availability dates, sort), product details with calendar/reviews, rent flow with live pricing, buy flow, activity (requests/active/history), wishlist, notifications, reviews, reports, profile/settings.
Owner: dashboard + earnings, add/edit listing with Cloudinary images and condition photos, pause/delete, blocked dates, request management (accept/reject/handover/confirm return/cancel), contact revealed only after acceptance.
Admin (web): stats, users (verify/suspend/reinstate), listings (approve/flag/remove/feature), reports, transactions + dispute resolution, categories.

## 8. Status – read this
Verified in this build environment: backend modules load and the no-database smoke tests pass; the mobile app passes `tsc --strict` and bundles for Android with Metro; the admin panel type-checks and builds.
**Not yet verified:** the database-backed workflow test (`workflow.test.js`) could not be run here (no MongoDB binary reachable), and the app has not been run on a device/emulator. Run `npm test` and walk through the flows on your phone before relying on it; expect small fixes.
