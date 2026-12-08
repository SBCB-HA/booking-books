# Roomly — Hourly Meeting Room Booking

Roomly is a web application that lets customers find meeting rooms, check availability, and book time slots. Staff manage providers, rooms, room blocks, and booking requests.

**Who it is for:** people who need a meeting room for a specific hour — freelancers, small teams, startups, and companies meeting clients — and the operations staff of the venues that rent those rooms.

**Product focus:** find an available meeting room for a chosen time range, then see nearby locations on a map. Search is a live snapshot; the booking API checks again and PostgreSQL's exclusion constraint prevents overlapping active bookings.

**Customer journey:**

1. Choose a date, start time, duration, and minimum capacity, then click **Show available rooms**.
2. Optionally use your current position, or click the map to choose another point; the same rooms are then listed from nearest to farthest.
3. Compare the available rooms on the map and in the result cards; open a provider marker for its address, its available rooms, and a Google Maps directions link.
4. Open a room, confirm the time slot and guest count, and submit a booking. It starts as `PENDING` and already holds the slot.
5. Staff confirm or reject the request; the customer follows the status and can cancel under the cancellation policy.

## Project documentation

- [Roomly software specification (Word)](docs/roomly-dac-ta-phan-mem.docx): business rules, roles, data dictionary, algorithms, APIs, error codes, unit tests, and current scope.
- [Roomly interface on Figma](https://www.figma.com/design/c1n7osSBg7gyKUieVukdii/ROMLY---FIGMA?node-id=0-1&p=f&t=QZHKPN6s87f6cCoM-0).
- [Production website](https://roomly-ten-mu.vercel.app).

This README summarizes how to run the system and what it currently supports. The software specification provides detailed rules, business examples, and unit test cases.

**Current public demo:** the frontend is hosted on Vercel at <https://roomly-ten-mu.vercel.app>. The rewrite in [`frontend/vercel.json`](frontend/vercel.json) forwards `/api` requests to the backend on Render (`https://booking-books.onrender.com`), which is built from [`backend/Dockerfile`](backend/Dockerfile) and uses a Neon PostgreSQL database. On every start, the backend container runs `typeorm migration:run` and only then starts the API, so pending migrations are applied automatically on deploy; a failed migration stops the start. This is separate from the single-server Docker Compose production example below; that example does not describe how the current public demo is hosted. The repository dataset now places all six demo providers around Nguyễn Chí Thanh street (see [Demo data](#demo-data)); the public demo database keeps the previous six-district Hanoi venues until the reviewed update below is applied. The Provider-coordinate migration adds nullable columns; it does not invent locations for existing providers, which is why demo providers created before it have no map markers. To bring an existing demo database to the current dataset in place, use `scripts/update-demo-hanoi.mjs` as described in [Updating existing demo data](#updating-existing-demo-data). For real venues, sign in as STAFF/ADMIN, open **Providers**, and enter the actual address and matching latitude/longitude.

## Main features

| Role | Features |
| --- | --- |
| CUSTOMER | Register, log in, find and view rooms, create bookings, view their own booking history, preview cancellation fees, and cancel when permitted. |
| STAFF | View and process bookings; manage providers, rooms, and room blocks. |
| ADMIN | Access the same management features as STAFF. |

### Room discovery by time and location

On the room exploration page, choose a date, start time, duration, and minimum capacity. `GET /rooms/search` returns only active rooms from active providers that cover the full time range and have no overlapping `PENDING`/`CONFIRMED` booking or RoomBlock. Adjacent intervals are allowed. The map and room list use the same response. With browser location permission (**Near me**) or a point clicked on the map, the backend computes the straight-line (Haversine, R = 6371 km) distance from that point to each provider and sorts the rooms from nearest to farthest. **There is no radius: distance never removes a room**, so a point far from the demo area still gets every available room, just with larger distances. STAFF/ADMIN can enter optional latitude and longitude together in the Provider form; rooms of providers without coordinates are still returned (last, with `distanceKm: null`) but do not appear as map markers. The map is drawn with [Leaflet](https://leafletjs.com/) (through `react-leaflet`) on OpenStreetMap tiles with attribution; [the OSM tile policy](https://operations.osmfoundation.org/policies/tiles/) applies. The six demo venues are real places within 1.5 km of Nguyễn Chí Thanh street whose name, address and coordinates were checked on 2026-12-08 (see [Demo data](#demo-data)); their rooms, prices, availability and bookings are simulated.

**Interactive map selection.** After the first search, the map stays on the page. Clicking an empty part of the map sets that point as the search origin, shows a marker there, switches the location mode to nearby search, and immediately searches again with the current date, time range and capacity — without reloading the page or resetting the map view. Clicks on provider markers, popups, and map controls, and a click that only closes an open popup, never move the search origin. The map frames the results once; later updates keep the user's zoom and position (an origin outside the visible area is panned into view).

**Stale results and request handling.** Each availability search cancels the previous one (`AbortController`) and carries a sequence number, so a slow older response or error can never overwrite a newer result. While a search is running, earlier rooms and markers are hidden and the map shows a loading status; if the user changes a filter by hand, the old results are hidden with a prompt to search again, so outdated availability is never shown as current. A failed search keeps the map, shows the error, and **Retry** repeats the same search.

The initial **Featured rooms** list does not show a map. Select a future time range and click **Show available rooms**; the map then appears above the search-result cards. A green map marker groups available rooms at one provider. When the browser shares its location, the customer appears as a blue dot (“Vị trí của bạn”) that stays at their real position even after they pick a different search point on the map; the picked search point itself has no marker. The **Vị trí của tôi** button centres the map on the customer without running a new search, and a small legend shows the two colours. If location permission is denied, the page explains it and the customer can still click the map to choose a search point. Its popup and each room's detail page offer **Directions in Google Maps** when that provider has both coordinates. This opens Google Maps in a new tab. When the provider has both a name and an address, the destination is `"<provider name>, <address>"`, so Google Maps opens that named place (each demo provider name is exactly its Google Maps place name). Otherwise the provider coordinates are used as a fallback. Routing and travel time stay in Google Maps. Roomly does not embed Google Maps or call its Directions API, so this link needs no Google Maps API key or Cloud Billing account. [Google Maps URLs documentation](https://developers.google.com/maps/documentation/urls/get-started).

Search does not reserve a room. Another customer can book before the searcher submits; the booking API will then return HTTP 409. The displayed price follows the shared duration tiers, not an hourly rate.

A new booking starts in `PENDING` status and reserves its time slot. STAFF or ADMIN can confirm it as `CONFIRMED`, reject it as `REJECTED` with a reason, or cancel it as `CANCELLED` according to the rules. Before confirmation, the backend checks the room and provider status, capacity, opening hours, and room blocks again. `REJECTED` and `CANCELLED` bookings no longer reserve a time slot. Each booking belongs to one room; a customer can have multiple bookings.

Customers select a future start time in 15-minute increments. Booking duration must be between 30 minutes and 12 hours, in 15-minute increments. A booking must stay within one calendar day in Vietnam time (`Asia/Ho_Chi_Minh`), fall within opening hours, respect room capacity, and avoid room blocks. Time intervals use the half-open form `[startAt, endAt)`: a booking from 09:00–10:00 does not overlap one from 10:00–11:00. The backend applies the same duration-based prices to all rooms:

| Duration | Total price |
| --- | ---: |
| 30 minutes to 2 hours | 100,000 VND |
| Over 2 hours to 4 hours | 250,000 VND |
| Over 4 hours to 12 hours | 400,000 VND |

A customer can cancel a `PENDING` booking before it starts at no charge. A `CONFIRMED` booking can be cancelled at no charge at least 24 hours before it starts. If less than 24 hours remain but the booking has not started, the cancellation fee is 50% of the total price. Customers cannot cancel after the start time. The system shows the estimated fee before the customer confirms cancellation. The fee is currently **recorded**; it is not collected or refunded through a payment gateway.

STAFF or ADMIN can create a `RoomBlock` to make a room unavailable. The system rejects a block that overlaps a `PENDING` or `CONFIRMED` booking; staff must handle the booking first. Creating a block does not automatically cancel a customer's booking. A block entirely in the past is rejected, while an ongoing block is allowed for urgent maintenance.

### Database design and concurrency

The main tables are `User`, `Providers` (with optional `latitude`/`longitude`), `Room` (each room belongs to one provider), `Booking` (one room, one customer), `RoomBlock`, and `PasswordResetToken`. The schema is managed only through TypeORM migrations in [`backend/src/database/migrations`](backend/src/database/migrations).

PostgreSQL itself prevents overlapping bookings with an exclusion constraint on the `Booking` table (from the `CreateBooking` migration, using the `btree_gist` extension):

```sql
CONSTRAINT "booking_no_overlap" EXCLUDE USING gist (
  "roomId" WITH =,
  tstzrange("startAt", "endAt", '[)') WITH &&
) WHERE ("status" IN ('PENDING', 'CONFIRMED'))
```

Two active bookings for the same room cannot have overlapping half-open ranges, even when two requests arrive at the same moment: the second insert fails and the API returns HTTP 409 `ROOM_NOT_AVAILABLE`. `REJECTED` and `CANCELLED` bookings are outside the constraint, and touching ranges (09:00–10:00 and 10:00–11:00) do not overlap. Booking–RoomBlock conflicts are not a cross-table database constraint; the backend checks them inside a transaction that locks the `Room` row, and RoomBlock creation locks the same row, so the two operations are serialized. The specification explains these rules and concurrent-request examples in detail.

## API overview

The backend serves JSON over HTTP; interactive documentation is at `/docs` (Swagger) while the backend runs. Authentication uses the HttpOnly JWT cookie set by `POST /auth/login`. **P** = public, **C** = CUSTOMER, **S/A** = STAFF or ADMIN, **U** = any signed-in user.

| Area | Endpoints |
| --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout` (U), `GET /auth/me` (U), `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Rooms (P) | `GET /rooms`, `GET /rooms/search`, `GET /rooms/:id`, `GET /rooms/:id/availability?date=YYYY-MM-DD` |
| Rooms (S/A) | `GET /rooms/management`, `POST /rooms`, `PATCH /rooms/:id`, `DELETE /rooms/:id` (deactivates) |
| Providers | `GET /providers`, `GET /providers/:id` (P); `POST`, `PATCH /providers/:id`, `DELETE /providers/:id` (S/A, deactivates) |
| Room blocks (S/A) | `GET`/`POST /rooms/:roomId/blocks`, `DELETE /rooms/:roomId/blocks/:blockId` |
| Bookings | `POST /bookings` (C), `GET /bookings/me` (C), `GET /bookings` (S/A), `GET /bookings/:id`, `GET /bookings/:id/cancellation-preview`, `PATCH /bookings/:id/cancel` (C/S/A), `PATCH /bookings/:id/confirm`, `PATCH /bookings/:id/reject` (S/A) |

**`GET /rooms/search`** — available rooms for a time range.

| Parameter | Required | Rules |
| --- | --- | --- |
| `startAt`, `endAt` | yes | ISO 8601 with a time-zone offset; future; same Vietnam calendar day; 30–720 minutes; 15-minute steps |
| `minCapacity` | no | integer ≥ 1 |
| `latitude`, `longitude` | no | send both or neither; −90…90 and −180…180 |

```http
GET /rooms/search?startAt=2026-12-10T09:00:00%2B07:00&endAt=2026-12-10T10:00:00%2B07:00&minCapacity=4&latitude=21.019873&longitude=105.808345
```

```json
{
  "items": [
    {
      "id": "77df4f59-…",
      "providerId": "610a6217-c5dd-5600-a2f5-e15e334485c4",
      "providerName": "Highlands Coffee VTV Inside",
      "address": "43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội",
      "latitude": 21.026134,
      "longitude": 105.812195,
      "distanceKm": 0.8,
      "name": "Phòng Atlas",
      "description": "Phòng họp cỡ vừa cho tối đa 8 người, bố trí một bàn họp chữ nhật đặt đối diện TV 65 inch. …",
      "capacity": 8,
      "openTime": "08:00:00",
      "closeTime": "21:00:00",
      "imageUrl": "https://images.unsplash.com/…",
      "isActive": true,
      "createdAt": "…",
      "updatedAt": "…"
    }
  ],
  "total": 1
}
```

`latitude`/`longitude` are numbers, or `null` when the provider has no coordinates. `distanceKm` is `null` for time-only searches; with a location, every matching room is returned, sorted by distance (nearest first; rooms without provider coordinates last). The `radius` parameter was removed: requests that still send it get 400 because unknown query parameters are rejected. Invalid time ranges or incomplete locations return 400. The response is a snapshot: `POST /bookings` checks availability again and may return 409.

## Technology and project structure

- Frontend: React, TypeScript, and Vite; Leaflet/`react-leaflet` with OpenStreetMap tiles for the map; Nginx serves the Docker build.
- Backend: NestJS and TypeORM; API and Swagger documentation.
- Database: PostgreSQL, with schema changes managed through migrations.
- Authentication: bcrypt password hashing; JWT in an HttpOnly cookie; single-use password-reset links sent by email. Logout and password reset revoke older sessions through `User.tokenVersion`.

```text
backend/             API, business logic, migrations, and demo-data scripts (scripts/)
frontend/            React interface
docs/                Word software specification
docker-compose.yml   PostgreSQL, migrate, seed, backend, and frontend services
.env.example         Docker Compose configuration template
docker-compose.production.yml  Production services without demo seed
.env.production.example        Production environment template
```

## Version 1: Local demo with Docker Compose

You need Docker Compose and two available host ports: `3000` for the API and `5173` for the interface.

1. From the project root, copy the configuration template and replace the sample `POSTGRES_PASSWORD` and `JWT_SECRET` values:

   ```bash
   cp .env.example .env
   openssl rand -hex 32
   ```

   Use the generated string as `JWT_SECRET`. Keep `.env` on your machine; do not commit it. `FRONTEND_URL` and `CORS_ORIGINS` default to `http://localhost:5173`, while `VITE_API_URL` defaults to `http://localhost:3000`. Changing `VITE_API_URL` requires rebuilding the frontend because its value is embedded at build time.

2. Check the configuration, build, and start the services:

   ```bash
   docker compose config --quiet
   docker compose up --build -d
   docker compose ps -a
   ```

   `db`, `backend`, and `frontend` should be running. `migrate` and `seed` are one-time services; both should exit with code `0`. Open the interface at <http://localhost:5173> and the API documentation at <http://localhost:3000/docs>.

3. View backend logs when needed:

   ```bash
   docker compose logs -f backend
   ```

The current Docker Compose configuration is intended for a **localhost demo**: the backend runs with `NODE_ENV=development`. Do not deploy this configuration publicly without adapting it.

### STAFF or ADMIN account for testing the management interface

Accounts registered through the website have the `CUSTOMER` role by default. After registering a test account, you can change its role in the Docker database:

```bash
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Inside `psql`, replace the example email with the account you registered:

```sql
UPDATE "User"
SET role = 'STAFF'
WHERE email = 'staff@example.com'
RETURNING email, role;
```

To grant ADMIN instead, use `SET role = 'ADMIN'` for the registered account. Enter `\q` to exit, then log out and log back in. Both roles use the management interface at <http://localhost:5173/staff>; there is no separate `/admin` page. The demo does not currently provide a role-management screen.

### Demo data

When you run `docker compose up --build -d`, the `seed` service runs automatically after migration and before the backend. It adds 6 demo providers around **Nguyễn Chí Thanh street, Hanoi**, 4 simulated rooms each (24 active rooms), and 2 shared RoomBlocks. The dataset lives in [`backend/scripts/demo-data.mjs`](backend/scripts/demo-data.mjs).

The providers are **real, publicly listed coworking spaces and coffee shops**, so map markers and directions point at places that exist. All six are within 0.5–1.5 km of the reference point, the Nguyễn Chí Thanh – Huỳnh Thúc Kháng junction (21.019873, 105.808345); the dataset check refuses any venue more than 3 km from it, so the demo stays focused on this area. Name, address and coordinates were verified on 2026-12-08:

| Street | Provider name | Address | Latitude, longitude | Distance from reference | Source |
| --- | --- | --- | --- | --- | --- |
| Chùa Láng | Since Tea Chùa Láng | 82 Chùa Láng, Láng, Hà Nội | 21.023625, 105.805775 | 0.50 km | Google Maps place |
| Huỳnh Thúc Kháng | Nâu Coffee Roasters | 7 Huỳnh Thúc Kháng, Láng, Hà Nội | 21.017184, 105.81336 | 0.60 km | Google Maps place |
| Nguyễn Chí Thanh | Highlands Coffee VTV Inside | 43 Nguyễn Chí Thanh, Giảng Võ, Hà Nội | 21.026134, 105.812195 | 0.80 km | Google Maps place (“Highlands Coffee HC VTV Inside - HN”) |
| Đường Láng | Highlands Coffee Lancaster Ha Noi | 1152–1154 Đường Láng, Láng, Hà Nội | 21.026247, 105.799238 | 1.18 km | Google Maps place |
| Liễu Giai | Starbucks Lotte Liễu Giai | Tầng 1 Lotte Center, 54 Liễu Giai, Giảng Võ, Hà Nội | 21.031984, 105.812335 | 1.41 km | [Starbucks VN store locator](https://www.starbucks.vn/store-locator) |
| Thái Hà | Dreamplex Thai Ha | 174 Thái Hà, Đống Đa, Hà Nội | 21.012966, 105.82036 | 1.46 km | [Dreamplex location page](https://dreamplex.co/en/locations/hanoi/dong-da-district/thai-ha/) + Google Maps place |

How they were checked: coordinates are the pin of each Google Maps place (Starbucks: the coordinates published in its own store locator, 12 m from Google's pin); addresses follow the Google Maps listing, which uses the ward names in force since Hanoi's 2025-07-01 administrative merger. Each RoomLy directions link (name + address) was opened in Google Maps on 2026-12-08 and resolved to the same place as the place page. Distances are straight-line Haversine distances (R = 6371 km), the same formula as the search API. No Google Maps data is stored beyond these six names, addresses and coordinates, and no paid Google API is used. Room names were kept for stable data, so a few still sound like their old locations (for example “Lake View”, “Phòng Phố Huế”).

**Current data coverage.** The dataset focuses on the Nguyễn Chí Thanh area, so search results always come from these six venues. From a point near Nguyễn Chí Thanh the nearest venue is 0.5 km away; from a distant point (for example Long Biên) the same rooms are still listed, about 8–10 km away, nearest first. Staff can cover more areas by adding a provider with latitude and longitude and then its rooms; the search code does not change.

**Everything bookable is simulated.** Rooms, amenities, opening hours, prices, availability and bookings are invented, and **none of these businesses partner with RoomLy**. Descriptions stay clean: each provider has a one-line factual description of the venue, and each of the 24 rooms has its own hand-written Vietnamese description (purpose, capacity, layout, suitable activities and every amenity from its data) that never names the real venue. Instead, the app shows one short disclosure in the global footer, **“Bản demo – đặt phòng chỉ là mô phỏng.”** Provider emails (`@roomly.example`) and phone numbers are placeholders, so nobody can contact the real business through RoomLy. Room amenities are listed in the room description (Room has no amenities column). New and existing users therefore see the same room list; **you do not need to create a CUSTOMER first or reseed on every login**. The script does not create accounts or change roles, and it refuses to run when `NODE_ENV=production`.

You can check or rerun it manually. Demo records have fixed IDs, so rerunning the script does not create duplicates:

```bash
docker compose exec backend node scripts/seed-demo.mjs --check
docker compose exec backend node scripts/seed-demo.mjs --apply
```

`--check` validates changes inside a transaction and then rolls them back. By default, the script **does not create user bookings**. If you need six sample bookings to test the booking-history screen, register a CUSTOMER account and run the following command separately, replacing the example email:

```bash
docker compose exec backend node scripts/seed-demo.mjs --apply --customer-email=customer@example.com
```

Sample bookings are assigned only to the selected account on the first run; the script does not attach bookings to every new account. STAFF/ADMIN roles are still assigned manually as described above.

### Updating existing demo data

`seed-demo.mjs` only inserts missing rows. A database that already holds an older demo dataset — the original Ho Chi Minh City data without coordinates, the fictional Hanoi providers whose names end in “(Demo)”, or the six-district Hanoi venues used until December 2026 — is updated in place by [`backend/scripts/update-demo-hanoi.mjs`](backend/scripts/update-demo-hanoi.mjs):

- It touches only rows with the fixed demo IDs, and stops if a demo provider no longer has a `@roomly.example` email, if a demo room belongs to a non-demo provider, if another provider already uses a demo email/phone, or if new capacity/opening hours would invalidate an active future booking.
- It updates rows instead of deleting them, so bookings, RoomBlocks, users and booking history stay attached. Four original rooms move to the two new demo providers (their bookings move with them); four rooms are added. Existing room images and the legacy price column are kept.
- It runs in one transaction, locks the demo Provider/Room rows (serializing with booking creation), verifies that bookings, users, RoomBlocks and non-demo rows are unchanged, and only then commits. Running it again changes nothing.
- Without `--apply` it is a dry run: it performs the same writes and rolls them back, printing every change plus each venue's source page and Google Maps link for manual review. `--apply` additionally requires `--confirm-host=<database host>` matching `DATABASE_URL`.
- Provider IDs, emails, phones, room IDs, room images, capacities, hours, the legacy price column and every booking stay the same. From the six-district dataset, only the six provider rows change (name, description, address, coordinates); the dry run lists every room as unchanged. From older datasets, room descriptions also change (plus one room name, “Lò Đúc Boardroom” → “Boardroom 12”).
- The dry run also prints each venue's distance from the Nguyễn Chí Thanh reference point; the dataset check refuses any venue farther than 3 km.

```bash
cd backend
node --env-file=.env scripts/update-demo-hanoi.mjs                                   # preview
node --env-file=.env scripts/update-demo-hanoi.mjs --apply --confirm-host=localhost  # apply
```

For the hosted demo database (Neon), keep the connection string in an ignored env file such as `backend/.env.neon` (never commit it), back the database up first (a Neon branch or `pg_dump -Fc`), run the preview, and then apply with `--confirm-host` set to the host the preview prints. A later preview should report that nothing needs to change. **Status (2026-12-08):** the hosted demo database holds the six-district Hanoi venues; the move to Nguyễn Chí Thanh has been prepared and tested on local PostgreSQL (real migrations, dry run: 6 provider changes, 0 room changes) but **not applied to Neon yet**, pending review of the dataset above.

No migration is needed: the coordinate columns already exist, and the script does not change the schema or the booking exclusion constraint.

### Password reset by email

The local Compose file runs the backend with `NODE_ENV=development`. To send real reset links locally, configure `SMTP_URL` and `MAIL_FROM` in the **root** `.env` file, then recreate the backend container:

```bash
docker compose up -d --no-deps --force-recreate backend
```

The committed code uses Gmail API only when `NODE_ENV=production`; setting `GMAIL_*` in the local `.env` alone does not enable it. For Gmail SMTP in development, use an App Password, not your normal Gmail password. Never commit credentials or reset links. A password-reset link is valid for 15 minutes and can be used only once. Start at <http://localhost:5173/forgot-password>. A link containing `localhost` works only on the machine running the application; for a public deployment, set `FRONTEND_URL` to the real URL.

When running the backend directly outside Docker without SMTP, test emails are written to `backend/var/mail/`; this directory contains password-reset tokens and is ignored by Git. The `backend/scripts/configure-gmail.py` script configures SMTP in `backend/.env`; it does not edit the root `.env` read by Docker Compose.

## Version 2: Production deployment on one server

For an alternative single-server deployment, use [docker-compose.production.yml](docker-compose.production.yml) **after updating its mail environment entries as described below**. It runs PostgreSQL, migrations, the backend, and the frontend with `NODE_ENV=production`. It **does not run the demo seed** or create accounts. PostgreSQL has no published host port; the backend and frontend bind only to `127.0.0.1` on the server. A separate HTTPS reverse proxy must expose the application. This is a single-server deployment example, not a managed high-availability setup.

Before exposing it to users, address the security and operations gaps listed under [Known limitations and future work](#known-limitations-and-future-work), particularly proxy-aware login rate limiting, CSRF protection, backups, and monitoring. The sample reverse proxy below blocks public Swagger access; the backend itself still enables `/docs`, so keep port `3000` private.

### 1. Prepare the server and domains

Install Docker Engine with the Compose plugin and an HTTPS reverse proxy such as [Caddy](https://caddyserver.com/docs/install). Point the DNS records for `roomly.example.com` and `api.roomly.example.com` to the server. Allow inbound ports `80` and `443` for HTTPS certificate issuance and web traffic. Do not publish `3000`, `5173`, or `5432` externally. Replace the example domains below with your own. If another service already uses host ports `3000` or `5173`, change the *host-side* loopback ports in `docker-compose.production.yml` and the proxy upstreams together.

### 2. Configure production secrets and URLs

On the server, clone the repository and create an ignored environment file:

```bash
git clone https://github.com/SBCB-HA/booking-books.git
cd booking-books
cp .env.production.example .env.production
chmod 600 .env.production
openssl rand -hex 32
```

Edit `.env.production`. Use a unique, URL-safe random value for `POSTGRES_PASSWORD` because Compose inserts it into `DATABASE_URL`; use a different long random value for `JWT_SECRET`. Set `FRONTEND_URL` and `CORS_ORIGINS` to the exact public frontend origin, and `VITE_API_URL` to the public HTTPS API origin. Enable the Gmail API in your Google Cloud project, obtain an OAuth refresh token with offline access and the `gmail.send` scope for the sender account, and set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `GMAIL_USER`. The production backend requires these credentials and `FRONTEND_URL`. A refresh token from an external OAuth app in Google's **Testing** state can expire after seven days, so confirm the app's publishing state before relying on email delivery. Never commit `.env.production`, OAuth credentials, or reset links. `VITE_API_URL` is public client configuration and is embedded in the frontend build; changing it requires rebuilding the frontend. See [Google's Gmail API setup](https://developers.google.com/workspace/gmail/api/quickstart/nodejs), [OAuth refresh-token expiration](https://developers.google.com/identity/protocols/oauth2), and [Vite's environment-variable documentation](https://vite.dev/guide/env-and-mode).

**Configuration gap in the current commit:** `docker-compose.production.yml` and `.env.production.example` still contain the old `SMTP_URL`/`MAIL_FROM` entries, while the backend now sends through Gmail API in production. Before running the production commands below, replace the two `backend.environment` entries in `docker-compose.production.yml` with:

```yaml
GMAIL_CLIENT_ID: ${GMAIL_CLIENT_ID:?Set GMAIL_CLIENT_ID}
GMAIL_CLIENT_SECRET: ${GMAIL_CLIENT_SECRET:?Set GMAIL_CLIENT_SECRET}
GMAIL_REFRESH_TOKEN: ${GMAIL_REFRESH_TOKEN:?Set GMAIL_REFRESH_TOKEN}
GMAIL_USER: ${GMAIL_USER:?Set GMAIL_USER}
```

Replace `SMTP_URL` and `MAIL_FROM` in `.env.production` with those four variables as well. Until this configuration is committed, the production Compose example is **not ready to start unchanged**. The Gmail API uses OAuth credentials and the `gmail.send` scope, not a Gmail App Password. See [Gmail API send authorization](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send) and [offline OAuth access](https://developers.google.com/identity/protocols/oauth2/web-server).

### 3. Set up HTTPS routing

For a host-installed Caddy, this example routes the public domains to the loopback ports above and prevents public access to Swagger. Replace the domains, save it as your Caddy configuration, and validate/reload Caddy using the instructions for your installation:

```caddyfile
roomly.example.com {
    reverse_proxy 127.0.0.1:5173
}

api.roomly.example.com {
    @docs path /docs /docs/* /docs-json /docs-json/*
    route {
        respond @docs 404
        reverse_proxy 127.0.0.1:3000
    }
}
```

Caddy can obtain and renew HTTPS certificates when the DNS records point to this server and ports `80`/`443` are reachable; see [Caddy's HTTPS requirements](https://caddyserver.com/docs/automatic-https). Both public origins must use HTTPS so the production `Secure` login cookie is sent correctly. With separate subdomains under the same site, the application's `SameSite=Lax` cookie can accompany requests to the API.

### 4. Build, migrate, and start

Run these commands from the repository root. A separate Compose project name keeps its database volume distinct from a local demo stack:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod config --quiet
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod up --build -d
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod ps -a
```

`db`, `backend`, and `frontend` should be running; `migrate` should exit with code `0`. Open the public frontend domain and register the first authorized account. It starts as `CUSTOMER`. To grant that account `ADMIN`, open PostgreSQL **on the production server** and replace the example email with the registered address:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod \
  exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

```sql
UPDATE "User" SET role = 'ADMIN' WHERE email = 'admin@example.com' RETURNING email, role;
```

If the query returns `(0 rows)`, register that email on the production website first. Enter `\q`, then log out and log back in. Open `https://your-frontend-domain/staff`; ADMIN and STAFF use the same management interface, and there is no separate `/admin` route. To grant a second account STAFF access, run the same query with `role = 'STAFF'` and that account's email. This SQL changes only the production database, not your local Docker database. Create providers and rooms through the management interface, and test login, booking, and password reset. New production databases have no providers or rooms because the demo seed is intentionally absent. Do not seed demo data into a real production database.

### 5. Back up and update

Back up the PostgreSQL database before updates. Keep the dump outside the repository and protect it as sensitive data:

```bash
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod exec -T db \
  sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > roomly-backup.dump
```

After verifying the backup, pull the release and start the updated images:

```bash
git pull --ff-only origin main
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod up --build -d
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod ps -a
docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod logs --tail=100 backend
```

Migrations run before a newly started backend. For schema changes on a live service, plan a maintenance window or use backward-compatible migrations. Test backup restoration separately before relying on the backup procedure. To stop this stack without deleting its database volume, run `docker compose --env-file .env.production -f docker-compose.production.yml -p roomly-prod down`; **do not add `-v`** unless you intend to delete production data.

## Testing and stopping the application

The Node.js version used to build and test the project is `26.13.0`.

```bash
cd backend
npm ci
npm test
npm run lint
npm run build

cd ../frontend
npm ci
npm test          # Vitest + Testing Library
npm run lint
npm run build     # includes the TypeScript type check
```

A basic manual flow is: CUSTOMER creates a `PENDING` booking → STAFF confirms it → CUSTOMER sees `CONFIRMED`. You can also test room blocks, cancellation rules, password reset, and rejection of an old JWT after logout.

Backend unit tests use Jest and are located in `backend/src/**/*.spec.ts`. Run `npm test` from `backend/` to check authentication, authorization, providers, rooms (including time-based search, coordinate output, Haversine distance sorting without a radius, and rejection of the removed `radius` parameter), bookings, room blocks, and error codes. These tests mock dependencies where appropriate and do not require a running database. The specification has a separate section describing test groups, inputs, and expected results. `npm run test:demo-data` checks the Hanoi demo dataset (exact verified names, addresses and coordinates; unique room descriptions that state capacity and every amenity and contain no notice text; directions links) and the update planner without a database.

Frontend tests use Vitest, Testing Library, and jsdom (`frontend/src/**/*.test.ts(x)`). They cover the room exploration page (the map stays mounted when a location is picked, automatic search with the current filters, stale-response and abort handling, error and retry, hidden outdated results), the map component (marker and popup clicks do not move the origin, viewport preservation, provider popups with address, rooms, and directions link), the search API mapping, and the Google Maps Directions URL. Leaflet itself is replaced by a test double in these tests.

`npm run test:e2e` currently runs only a basic HTTP `GET /` smoke test, not a complete booking-flow test. It imports the backend application and therefore needs a reachable PostgreSQL instance plus `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. Run it separately after setting those prerequisites:

```bash
cd backend
npm run test:e2e
```

PostgreSQL integration tests are separate from both unit tests and the smoke test. They require a dedicated database whose name ends in `_test`; see the [integration testing guide](backend/test/README.md). Do not run them against a database containing demo data. Their commands are `npm run test:booking:integration`, `npm run test:room-block:integration`, and `npm run test:demo-data:integration` (the last one runs the demo-data update script against disposable schemas and checks dry-run, idempotency, refusal cases, unchanged bookings, the move from the fictional “(Demo)” providers to the real venues, and 1/3/5 km search results).

```bash
docker compose down
```

This command keeps PostgreSQL data in its Docker volume. Use `docker compose down -v` only when you **intend to delete the entire Docker database**.

## Known limitations and future work

The following items describe current limitations or possible future work, not completed features:

1. **`PENDING` bookings do not expire automatically, and customers have no limit on pending bookings.** A pending booking reserves a room until it is processed or cancelled. A future version could add an expiry time, a per-customer limit, and a scheduled job to release expired reservations. Multiple backend instances would need coordinated locking to avoid duplicate processing.
2. **STAFF is a shared operations team.** Any STAFF member can process bookings from any provider. Provider-specific permissions would require a STAFF–Provider relationship and authorization checks on both lists and individual actions.
3. **There is no refresh token or per-device revocation.** Access tokens expire after 30 minutes. Logout currently increments `User.tokenVersion`, revoking *all* older JWTs for that account on their next protected request, even if the tokens have not expired. Longer-lived sessions or logging out only one device would require separate session management and refresh tokens.
4. **Existing bookings cannot be edited to change their time or guest count.** Adding this feature would require rechecking capacity, opening hours, RoomBlocks, and the no-overlap constraint within the same transaction.
5. **Customers are not notified when a booking is confirmed or rejected.** Email notifications could be sent after the booking transaction completes.
6. **Online payment is not integrated.** The total price and cancellation fee are calculated, displayed, and stored, but no payment or refund is processed. Payment integration would require transaction management and confirmation through a payment provider's webhook.
7. **Creating STAFF/ADMIN accounts is still a manual task.** The demo explains how to change a role with SQL. Shared room data is seeded automatically, while sample bookings are created manually for a selected CUSTOMER. An administration tool or test-account seeder could be added later.
8. **`Room.pricePerHour` remains in the database for compatibility with older migrations.** The API neither accepts nor returns this column, and booking prices follow shared duration-based tiers. The column can be removed in a future migration once the pricing policy is finalized.

Before public deployment or running multiple backend instances, the following also need attention:

- **Login rate limiting behind a reverse proxy:** `trust proxy` is not currently configured, and rate-limit counters are stored in each process's memory. Configure trusted proxies correctly and use shared storage when running multiple backend instances.
- **Swagger and request protection:** `/docs` is currently enabled even when `NODE_ENV=production`. State-changing requests do not check the `Origin` header or use a separate CSRF token; the cookie currently relies on `SameSite=Lax`.
- **Password-reset email:** the request currently waits for email delivery before responding, and no scheduled job removes expired tokens. A mail queue and token-cleanup job could address these points.
- **Testing and operations:** the backend has unit and PostgreSQL integration tests and the frontend has component tests, but there is no end-to-end browser test of the full booking flow. GitHub Actions, a health-check endpoint, and request-ID-based logging are not yet in place.
