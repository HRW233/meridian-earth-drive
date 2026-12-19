# Meridian — Earth Drive

A mobile-first browser driving game set on Google's photorealistic 3D Earth. Pick a city, hold the throttle, and drive a 3D sports coupe down real streets.

**Play now:** <https://hrw233.github.io/meridian-earth-drive/> — bring your own Google Maps API key; the app asks for it the first time you press **Connect Google Maps**.

Live 3D imagery comes from the Google Maps JavaScript API (`maps3d` library: `Map3DElement` + `Model3DElement`). Meridian has no backend. Your Google Maps API key stays in your browser and is sent only to Google.

## Run it

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3003>. To play on a phone on the same Wi-Fi network, open `http://<your-computer-ip>:3003` (the dev server listens on all interfaces).

Production build:

```bash
npm run build
npm run preview   # serves dist/ on http://localhost:3003
```

Host the `dist/` folder on any HTTPS static host. Add that host's address to your API key's website restrictions.

The built site uses relative asset paths, so it works at a domain root or in a subfolder. Every push to `main` is built and published to GitHub Pages by [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). In the Google Cloud Console, add `https://hrw233.github.io/meridian-earth-drive/*` to your API key's website restrictions.

## Connect Google Maps

The first time you press **Connect Google Maps**, the app asks for an API key. Setup takes about two minutes:

1. Open [Google Cloud Console](https://console.cloud.google.com/google/maps-apis/credentials) and create or select a project.
2. Turn on **billing** for the project. Google requires it before it serves 3D map tiles.
3. Enable **Maps JavaScript API** in [APIs & Services → Library](https://console.cloud.google.com/apis/library/maps-backend.googleapis.com). The 3D map library is part of this API, so no other API is needed.
4. Go to **Credentials → Create credentials → API key**. Restrict the key:
   - **API restrictions:** allow **Maps JavaScript API**.
   - **Website restrictions (HTTP referrers):** add your site, for example `https://yourdomain.com/*` and `http://localhost:3003/*` for local testing.
5. Paste the key into Meridian. It is saved in this browser's `localStorage` under `meridian.apiKey` and sent only to Google Maps.

You can also supply the key at build time instead of pasting it in the app:

```bash
cp .env.example .env.local
# edit .env.local and set VITE_GOOGLE_MAPS_API_KEY=...
npm run dev   # restart after changing .env.local
```

When `VITE_GOOGLE_MAPS_API_KEY` is set, the app uses it for every visitor and skips the key setup screen. Because the key ships in the client bundle, always restrict it to Maps JavaScript API and your website addresses.

**Billing and free allowance:** billing must stay on. At the time of writing, Google's free monthly allowance for 3D map loads covers 5,000 loads per month, and each drive session loads one map. Google can change pricing and limits — check Google's current Maps Platform pricing before you publish or share the app widely.

### Key troubleshooting

| What you see | What to check |
| --- | --- |
| "Google Maps rejected the key" | Maps JavaScript API enabled, billing on, website restrictions match the exact origin (scheme + host + port). New keys can take a minute. |
| "The 3D map is taking too long" | Network blocks on `maps.googleapis.com`, or the key has no 3D coverage entitlement. Try again, or try another network. |
| "Can't reach Google Maps" | The Maps script failed to download. Check the connection and content blockers. |
| "3D graphics are not available" | WebGL 2 is off. Enable hardware acceleration in the browser, or use a newer Chrome, Edge, or Safari. |

## Controls

**Touch:** on-screen steering arrows on the left, **BRAKE** (also reverses once stopped) and **GAS** on the right, and **DRIFT** for the handbrake. Multi-touch works, so you can accelerate and steer at the same time.

**Keyboard:** `W` or `↑` accelerate · `S` or `↓` brake / reverse · `A` or `←` steer left · `D` or `→` steer right · `Space` handbrake.

Open the city chip (top left) to fly to another start point. Your trip resets for the new city; your total odometer keeps counting. Open the sliders button (top right) for settings:

- Speed and distance units (km/h or mph, chosen from your browser language on first run)
- Camera distance (Close / Chase / Wide)
- Road labels (Hybrid vs. satellite-only 3D map)
- Engine sound, performance mode, and a **Flip car 180°** switch in case the model faces the wrong way in your region
- Replace API key and End drive

Settings, the selected city, and your odometer are saved on the device.

## Start cities

Lisbon, London, Paris, Barcelona, Rome, Cape Town, Dubai, Singapore, Tokyo, Sydney, San Francisco, New York, and Rio de Janeiro. Each start point was picked on a real street; start elevations come from a 30 m terrain model so the chase camera sits at the right height.

## Limits and notes

- **Google's 3D mesh coverage varies by place.** The city list focuses on places with photorealistic 3D coverage. Roads beyond the coverage area fall back to Google's flat imagery.
- **Free-roam arcade driving.** There is no collision with buildings, walls, or terrain, no traffic, and no missions. Physics keeps the car on one driveable surface (roads and terrain visuals are supplied by Google Maps).
- **Fixed camera altitude.** The start elevation is sampled once per city; the camera does not re-sample terrain height while you drive. Long drives up or down steep hills can look slightly off.
- **Needs WebGL 2 and a network.** The game checks for WebGL 2 before loading Maps and shows a fix-it card when it is missing.
- **The car** is a procedural low-poly sports coupe (about 266 KB, core glTF PBR only, no extensions) built by `scripts/build-car-glb.mjs`. Rebuild it with `npm run build:car`.
- **The hero image** on the title screen is concept art generated for the app, not an in-game screenshot. The UI labels it as such.
- **The API key is local to each browser.** There is no account system and no server-side key storage.

## Project layout

```
src/
  game/          physics, controls, audio, cities, Google Maps loader, engine loop, storage
  components/    Home, GameScreen HUD, CitySheet, KeySheet, SettingsSheet, Sheet
  lib/           formatting helpers
  styles.css     full design system and responsive HUD
public/
  models/meridian-gt.glb      generated 3D car
  images/hero.webp            title-screen concept art
  icons/                      app icons
scripts/build-car-glb.mjs     procedural car generator
```

Scripts: `npm run dev`, `npm run build`, `npm run preview`, `npm run typecheck`, `npm run build:car`.
