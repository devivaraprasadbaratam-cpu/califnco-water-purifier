# AquaPure — E-Commerce Water Purifier App & AI Automation

Round 1 Technical Assignment for **Califnco (Software Developer)**.  
A zero-cost full-stack platform connecting a **Customer & Dealer Android App**, a **live Vercel Admin Panel**, **Firebase Auth + Firestore**, and a **daily AI Instagram automation pipeline**.

## Live Links
- **Admin Panel (Vercel):** `https://YOUR-ADMIN-PANEL.vercel.app`
- **Android APK (Google Drive):** `https://drive.google.com/YOUR-APK-LINK`
- **App Demo Recording (3-Way Live Sync):** `https://YOUR-APP-VIDEO-LINK`
- **AI Automation Recording:** `https://YOUR-AUTOMATION-VIDEO-LINK`

## Tech Stack (₹0 Free Tier)
| Layer | Tool |
|---|---|
| Mobile App (Android) | React + Vite + Tailwind CSS + Capacitor |
| Admin Panel | React + Vite + Tailwind CSS (deployed on Vercel) |
| Database & Auth | Firebase Auth + Cloud Firestore (Spark plan) |
| Media Hosting | Cloudinary (unsigned uploads) |
| Payments | Razorpay Test Mode (`rzp_test_`) |
| Maps / Address | OpenStreetMap + Leaflet |
| Notifications | EmailJS (Email) · TextBee (SMS) · Firebase FCM (Push) |
| AI Automation | n8n (Docker) · Google Sheets · Gemini API · Hugging Face · Meta Graph API |

## Repository Structure
```text
califnco-water-purifier/
├── mobile-app/        # Customer & Dealer Android app (Capacitor + React)
├── admin-panel/       # Real-time Admin Panel deployed on Vercel
├── scripts/           # Python Firestore seeder (52 products) + security rules
├── automation/        # Exported n8n daily Instagram workflow JSON
└── README.md
```

## Key Features
- **Customer Role:** Browse 52+ water purifiers, dispensers, pumps, filters & spares; image zoom, dark mode, cart, OpenStreetMap address picker, Razorpay test checkout, order history, and service booking.
- **Dealer Role:** Separate `role: "dealer"` login with admin approval workflow, discounted wholesale pricing, MOQ bulk ordering, and order history.
- **Admin Panel:** Real-time Firestore `onSnapshot` sync across Orders, Dealer Approvals (`pending` / `approved` / `rejected`), and Service Desk—updates appear instantly without refreshing.
- **AI Automation:** Scheduled daily n8n workflow pulling 1 product from Google Sheets, generating an AI product image + caption/hashtags, hosting publicly on Cloudinary, and posting to Instagram via Meta Graph API.

## Local Setup

### 1. Seed Firestore (52 Products + Sample Bookings)
```bash
cd scripts
python -m pip install firebase-admin requests google-auth
python seed_firestore_rest.py --key serviceAccountKey.json --seed-samples
```
*(Keep `serviceAccountKey.json` out of Git — it is listed in `.gitignore`.)*

### 2. Run the Admin Panel
```bash
cd admin-panel
npm install
npm run dev
```

### 3. Run the Mobile App & Build Android APK
```bash
cd mobile-app
npm install
npm run build
npx cap sync android
```

## Security Rules
Role-based Firestore rules (`scripts/firestore_rules.txt`) allow public read access on `products`, scoped read/write access for `customer` and `dealer` accounts on their own orders and profiles, and full management access for `admin` accounts.