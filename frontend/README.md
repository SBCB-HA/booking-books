# Roomly frontend

React + TypeScript + Vite interface for Roomly. See the [project README](../README.md) for the product overview, API, deployment and Docker setup.

## Run locally

```bash
npm ci
cp .env.example .env.local   # VITE_API_URL=http://localhost:3000 (embedded at build time)
npm run dev                  # http://localhost:5173
```

The backend must be running at `VITE_API_URL`. In production the app is hosted on Vercel and `/api` is rewritten to the backend (see [`vercel.json`](vercel.json)).

## Checks

```bash
npm test         # Vitest + Testing Library (jsdom)
npm run lint     # ESLint
npm run build    # TypeScript type check + production build
```

## Where things are

- `src/pages/ExplorePage` — room discovery by date, time range, capacity and location; owns the search state. Each availability search aborts the previous request and ignores stale responses; the map stays mounted once a search has run, and clicking the map sets a new origin and searches again.
- `src/components/RoomMap` — Leaflet (`react-leaflet`) map on OpenStreetMap tiles. Green provider markers group available rooms; popups show name, address, rooms and a Google Maps directions link. The customer's position from the Geolocation API is a blue dot with a white ring and soft halo (tooltip “Vị trí của bạn”) in its own pane above the venues; a manually picked search location has no marker. A “Vị trí của tôi” button centres the map on the customer without searching, and a two-item legend explains the colours. Marker/popup clicks never move the search origin, and the viewport is kept across result updates.
- `src/api` — typed API clients (`rooms.ts` maps search results, including numeric provider coordinates).
- `src/data/map-directions.ts` — Google Maps URLs directions link (no API key): destination is `"name, address"` when both are known, otherwise the coordinates.
- `src/data/demo-notice.ts` — the short “Dữ liệu demo – Không hỗ trợ đặt chỗ thực tế” notice shown on the explore page, in map popups, on the room page and on the bookings page (demo venues are real places; rooms, prices, availability and bookings are simulated).
