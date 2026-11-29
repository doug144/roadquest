# RoadQuest — Family Road Trip Companion

**Live App:** [roadquest.ai.studio](https://roadquest.ai.studio)

RoadQuest is an interactive family road trip Progressive Web App (PWA) designed for a tablet dashboard in the back seat and a PIN-protected Parent Control Panel on a smartphone. It pairs live Google Maps route tracking with kid-friendly themes, offline trip caching, per-device kid profiles, road trip games, and printable activity packs.

---

## Features

- **Live Route & ETA Tracking**: Real-time GPS progress along multi-stop and multi-day routes (with per-day dates and customizable stop dwell times that recalculate stop and trip ETAs), plus a Parent-only Route Preview simulator.
- **Kid Tablet & Parent Control Split**: Join any trip with a Trip Code + Kid Access PIN, or sign in with Google to manage trips and unlock the Parent Control Panel with a Parent PIN.
- **Per-Device Kid Profiles**: Each tablet or phone saves its own profile name, theme, Road Trip Bingo progress, U.S. License Plate Hunt (all 50 states + DC), and stop trivia answers—while parents can view connected profiles and reset individual or all profiles.
- **7 Visual Themes**: Classic Atlas, Dinosaurs, Space Exploration, Enchanted Forest, Ocean & Pirate Cove, Cozy Night Drive, and Royal Princess.
- **AI Waypoint Stories & Trivia**: Server-side Gemini integration generates kid-friendly destination stories, fun facts, and multiple-choice trivia for stops along the route.
- **Family Games & Rewards**: Road Trip Bingo (with custom & restaurant categories), License Plate Hunt (with copy-from-trip support), DJ Spin Wheel & turn timer, Mystery Snacks, and trip-wide or daily Progress Milestones.
- **Offline Ready & Installable PWA**: Built-in IndexedDB trip downloads, queued offline mutations, Workbox service worker, Web App Manifest, and Apple touch icon support for full-screen Home Screen launch on iOS and Android.
- **Printable PDF & Sharing**: Export printable illustrated Adventure Map & Activity Packs (PDF), export/import trips as JSON, and share trip links via native mobile share sheets or QR codes.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Motion
- **Backend**: Express (`server.ts`) serving Vite in development, static assets in production, and API proxies for Gemini and Google Maps Static
- **Maps & Location**: Google Maps Platform (`@vis.gl/react-google-maps`, Places New, Routes, Static Maps)
- **Auth & Real-Time Sync**: Firebase Authentication (Google Sign-In) & Cloud Firestore with capability-keyed security rules (`firestore.rules`)
- **AI**: Google Gemini API (`@google/genai`) invoked exclusively on the server
- **PWA & Offline**: `vite-plugin-pwa` (Workbox) + `idb-keyval`

---

## Self-Hosting & Local Development

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env` to Git):

```bash
cp .env.example .env
```

Fill in the variables:

| Variable | Where Used | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Server only (`server.ts`) | Google Gemini API key for generating waypoint stories, fun facts, and trivia. |
| `VITE_GOOGLE_MAPS_API_KEY` | Client & Server | Google Maps Platform key (enable Maps JavaScript API, Places API New, Routes API, Maps Static API). |
| `APP_URL` | Server / Host | Public URL where your instance is hosted. |

> **Security Tip:** In Google Cloud Console, restrict your browser Maps API key by **HTTP referrer** (your domain) and limit it to the specific Maps APIs above. Keep `GEMINI_API_KEY` strictly on the server.

### 3. Configure Firebase (If Using Your Own Backend)

`firebase-applet-config.json` contains public Firebase Web App client identifiers for the hosted RoadQuest project. If you are hosting your own independent instance:

1. Create a Firebase project with **Firestore** and **Firebase Authentication (Google provider)** enabled.
2. Replace `firebase-applet-config.json` with your own Firebase Web App config.
3. Deploy `firestore.rules` to your Firebase project.
4. Restrict **Authorized Domains** in Firebase Auth to only your hosting domains.

### 4. Run Locally or Build for Production

```bash
# Development server (port 3000)
npm run dev

# Production build & start
npm run build
npm start
```

---

## Notes on PWA Full-Screen Mode

RoadQuest ships with a generated Web App Manifest (`/manifest.webmanifest`), Apple touch icon (`/apple-touch-icon.png`), `apple-mobile-web-app-capable="yes"`, and a Workbox service worker (`registerSW` in `src/main.tsx`). When added to the Home Screen on iOS or installed on Android/desktop, it launches in standalone full-screen mode without the browser address bar.
