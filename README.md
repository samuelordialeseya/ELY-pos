<p align="center">
  <strong style="font-size: 2.5rem;">ELY</strong>
</p>

<h1 align="center">ELY.pos</h1>

<p align="center">
  <em><strong>E</strong>ffortless <strong>L</strong>ocal <strong>Y</strong>ield Point of Sale</em>
</p>

<p align="center">
  A modern, tablet-first POS built for local grocery, fruit, and produce shops.<br/>
  Featuring <strong>Firebase Authentication</strong> and an <strong>Instant Sandbox Demo</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/Firebase-12-FFCA28?logo=firebase&logoColor=black" alt="Firebase 12" />
  <img src="https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white" alt="Vite 7" />
  <img src="https://img.shields.io/badge/Auth-Enabled-success" alt="Auth Enabled" />
  <img src="https://img.shields.io/badge/Demo-Interactive%20Sandbox-blue" alt="Sandbox Demo" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?logo=pwa&logoColor=white" alt="PWA Ready" />
</p>

---

## 🌟 Overview

**ELY.pos** (*Effortless Local Yield Point of Sale*) is an iPad-first point-of-sale and store operations system. It was built to replace pen-and-paper tallies at a family fruit and vegetable store, and it suits any neighbourhood shop, wet market stall, produce stand or small grocer that sells by weight (per kg) and by unit.

It runs live in the store on an iPad, with Firebase Authentication and Firestore behind it, and offers an **interactive demo sandbox** so anyone can try the register without touching real data.

---

## 🚀 Key Highlights

- **🔒 Secure store access**: Email/password and Google sign-in through Firebase Auth. The store owner's email must be verified before the register opens, and Firestore security rules enforce the same.
- **🎮 Demo sandbox**: "Try the demo" opens an isolated register with sample products and orders.
- **📱 iPad-first**: Large tap targets, a weigh-in keypad, no accidental pinch or double-tap zoom, and focus rings only when a hardware keyboard is used.
- **⚖️ Weighted and unit items**: Fractional quantities (e.g. 1.345 kg) alongside per-piece, per-pack and per-bundle items.
- **🧾 Safe checkout**: Sales are written atomically, survive going offline, can be undone, and a second checkout can't overwrite a completed sale. Each account keeps its own saved cart.
- **📅 Pre-orders and market list**: Take orders for later dates, build the buying list, and load a pre-order straight into the register.
- **🚚 Delivery manifests**: Courier-ready delivery sheets and live rider links that stop working when the trip ends.
- **🧭 Guided tours**: Section and full-site tours (`driver.js`) for training staff.

---

## 📸 Core Modules

| Module | Features |
| :--- | :--- |
| **Landing & Auth** | Product showcase, sign-in, Google OAuth and the demo launcher |
| **POS Register** | Category filters, product search, weigh-in keypad, cart and checkout with undo |
| **Dashboard** | Revenue metrics, transaction counts, top sellers and recent orders |
| **Pre-Orders** | Future orders, the market buying list, and loading orders into the register |
| **Inventory** | Product catalogue, prices, units and categories |
| **History** | Past orders, search and filters, receipts, daily closing and period reports |
| **Delivery** | Manifests for pending deliveries and live rider links |
| **Settings** | Store identity, receipt template, tours and sign-out |

---

## 🏗️ Project Structure

```
pos-ipad/
├── src/
│   ├── components/
│   │   ├── common/        # ButtonIcon (iPad-safe icons), PesoAmount
│   │   ├── dashboard/     # Analytics dashboard
│   │   ├── history/       # Order history and order editing
│   │   ├── inventory/     # Product catalogue
│   │   ├── landing/       # Public landing page
│   │   ├── manifest/      # Delivery manifests, rider view, delivery alerts
│   │   ├── modals/        # Receipts and closing summary
│   │   ├── navigation/    # Sidebar and header
│   │   ├── pos/           # Product grid, cart, weigh-in keypad
│   │   ├── preorders/     # Pre-orders and buying list
│   │   ├── shared/        # Confirm dialog, receipt card
│   │   └── AuthPage, SettingsPage, SetupWizard, ReceiptTemplateEditor
│   ├── context/           # AuthContext, StoreContext, CartContext
│   ├── services/          # Firestore reads and writes, delivery sessions, tours
│   ├── hooks/             # Register writes, sales reports, toasts, dialogs
│   ├── utils/             # Money, dates, themes, image export
│   ├── data/              # Demo seed data and receipt defaults
│   ├── App.jsx            # Register shell and tab routing
│   ├── App.css            # Register styling
│   ├── index.css          # Global styles and iPad Safari fixes
│   ├── main.jsx           # Entry point, zoom blocking, lite motion
│   └── firebaseClient.js  # Firebase setup (production or local emulators)
├── firestore.rules        # Firestore security rules
├── rules-tests/           # Rules tests (run on the emulator)
├── ui-tests/              # WebKit register UI test
├── public/                # Icons, manifest and static assets
├── firebase.json          # Firebase Hosting and rules configuration
└── vite.config.js         # Vite and PWA configuration
```

### Stack
- **Frontend**: [React 19](https://react.dev/)
- **Tooling**: [Vite 7](https://vitejs.dev/), [Vitest](https://vitest.dev/), ESLint
- **Auth and database**: [Firebase Auth](https://firebase.google.com/docs/auth) and [Cloud Firestore](https://firebase.google.com/docs/firestore) (real-time listeners, offline persistence)
- **Hosting**: [Firebase Hosting](https://firebase.google.com/docs/hosting)
- **Icons**: [Phosphor Icons](https://phosphoricons.com/)
- **Guided tours**: [driver.js](https://driverjs.com/)
- **Receipts and manifests**: [html2canvas](https://html2canvas.hertzen.com/)
- **PWA**: [vite-plugin-pwa](https://vite-pwa-org.netlify.app/)

---

## 🛠️ Quick Start

### 1. Prerequisites
- **Node.js** 22 (the version CI uses)
- A [Firebase project](https://console.firebase.google.com/) with **Firestore** and **Authentication** (Email/Password and Google providers enabled)
- For emulators and rules tests: the [Firebase CLI](https://firebase.google.com/docs/cli) and Java 21

### 2. Clone and Install

```bash
git clone https://github.com/samuelordialeseya/ely-pos.git
cd ely-pos
npm ci
```

### 3. Environment Variables

Create a `.env` file in the project root (never commit it):

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

> 💡 *Find these in the Firebase Console under **Project Settings → General → Your apps → SDK setup and configuration**.*

### 4. Run the Development Server

```bash
npm run dev
```

The app runs at `http://localhost:5180`. To test on an iPad on the same Wi-Fi, open `http://<your-computer's-LAN-IP>:5180`.

> ⚠️ With a `.env` file, `npm run dev` talks to the **real** Firebase project. For anything that writes data, use the local emulators instead:
>
> ```bash
> npm run delivery:emulators                       # terminal 1: Auth + Firestore emulators
> VITE_DELIVERY_LOCAL=true npx vite --port 5181 --host   # terminal 2 (PowerShell: $env:VITE_DELIVERY_LOCAL="true"; npx vite --port 5181 --host)
> ```

---

## 📦 Scripts

| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Development server on port 5180, reachable over the LAN |
| `npm run build` | Production bundle in `dist/` |
| `npm run preview` | Preview the production bundle |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit tests |
| `npm run test:rules` | Firestore rules tests on the emulator (needs Java and the Firebase CLI) |
| `npm run delivery:emulators` | Auth and Firestore emulators for local testing |
| `npm run delivery:sender` | Local delivery notification sender (see below) |

Before merging, run `npm run lint`, `npm test` and `npm run build`. CI (`.github/workflows/ci.yml`) runs these, plus the rules tests, on every push. Run `npm run test:rules` locally after any change to `firestore.rules`.

The WebKit register UI test (`ui-tests/register-webkit.mjs`) runs against an emulator-backed dev server on `http://127.0.0.1:5279` and needs Playwright (set `DELIVERY_PLAYWRIGHT_PATH` if it isn't installed in the project).

---

## 📱 iPad Notes

- **Lite motion**: iPads on iPadOS 16 and older skip decorative animations so taps and scrolling stay smooth. Add `?motion=lite` or `?motion=full` to the address to override this on any device; the choice is remembered.
- **Text colour bug on older iPad Safari**: some text can be drawn in the wrong colour (grey or red) next to inline SVG icons. The fixes in `src/index.css` and `src/App.css` are scoped to the cards that need them, and `ButtonIcon.jsx` explains the background. This bug doesn't show up in desktop WebKit, so check colour changes on a real iPad.
- **Tabs stay mounted**: register tabs are kept alive while hidden (React `<Activity>`), so switching is instant. Shared class names (for example on Pre-Orders and History) can match a hidden copy, so scope DOM lookups and test selectors to visible elements.

---

## 🚀 Deployment

> 🔒 **The live ELY.pos store is deployed only by its maintainer.** `npm run deploy` fails on purpose, so nothing reaches production by accident.

To deploy your own fork to your own Firebase project:

```bash
firebase login
npm ci
npm run build
firebase deploy --only firestore:rules,hosting --project your_project_id
```

Always deploy the **rules and the app together**, because each relies on the other. Before deploying a version that requires the owner's email to be verified, sign in once with the new build and verify the email, or the register will show the verification screen until you do. Deploy at a quiet time, with no open carts on the register.

To roll back, use **Hosting → Release history** and **Firestore → Rules** in the Firebase Console. Store data is not affected.

---

## 📄 License

This project is open source. Feel free to fork, customise and adapt it for your own shop or market stall.

## Local delivery notification testing

Use an isolated Firebase demo project for the POS and rider notification flow. The local preview uses the Auth and Firestore emulators, including when started with a copy of the app's ordinary environment file.

1. Run `npm run delivery:emulators` in one PowerShell terminal. This uses the Firebase CLI and Java.
2. In a second terminal, set a VAPID key pair and start the sender. Keep the same keys for subsequent runs if you want the browser's existing subscription to keep working. In-app alerts work without keys.

   ```powershell
   $deliveryKeys = node --input-type=module -e "import { generateVAPIDKeys } from 'web-push'; console.log(JSON.stringify(generateVAPIDKeys()))" | ConvertFrom-Json
   $env:DELIVERY_VAPID_PUBLIC_KEY = $deliveryKeys.publicKey
   $env:DELIVERY_VAPID_PRIVATE_KEY = $deliveryKeys.privateKey
   npm run delivery:sender
   ```

3. In a third terminal, build and preview against the emulators.

   ```powershell
   $env:VITE_DELIVERY_LOCAL = "true"
   npm run build
   npm run preview
   ```

4. At the preview URL, register a test owner using email and password. Create a delivery order, start a live rider link, and open it in a second browser profile. Enable device alerts from both manifests. Mark a stop delivered, change its details in the POS, then close the trip. Close each recipient's app before testing device delivery to that recipient. Tap the device alert to return to the trip.

For iPhone or iPad testing, set `DELIVERY_HTTPS_CERT` and `DELIVERY_HTTPS_KEY` to a certificate and key trusted by the device for the preview's LAN hostname. Open that HTTPS address, add the POS and the rider trip to the Home Screen, and enable device alerts from each installed app. The preview proxies emulator traffic over the same origin. Use synthetic customer names because the name appears in POS notification previews.
