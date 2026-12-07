# Roomly — Hourly Meeting Room Booking

Roomly is a web application that lets customers find meeting rooms, check availability, and book time slots. Staff manage providers, rooms, room blocks, and booking requests.

**Product focus:** find an available meeting room for a chosen time range, then see nearby locations on a map. Search is a live snapshot; the booking API checks again and PostgreSQL's exclusion constraint prevents overlapping active bookings.

## Project documentation

- [Roomly software specification (Word)](docs/roomly-dac-ta-phan-mem.docx): business rules, roles, data dictionary, algorithms, APIs, error codes, unit tests, and current scope.
- [Roomly interface on Figma](https://www.figma.com/design/c1n7osSBg7gyKUieVukdii/ROMLY---FIGMA?node-id=0-1&p=f&t=QZHKPN6s87f6cCoM-0).
- [Production website](https://roomly-ten-mu.vercel.app).

This README summarizes how to run the system and what it currently supports. The software specification provides detailed rules, business examples, and unit test cases.

**Current public demo:** the frontend is hosted on Vercel at <https://roomly-ten-mu.vercel.app>. The rewrite in [`frontend/vercel.json`](frontend/vercel.json) forwards `/api` requests to the backend on Render. This is separate from the single-server Docker Compose production example below; that example does not describe how the current public demo is hosted.

## Main features

| Role | Features |
| --- | --- |
| CUSTOMER | Register, log in, find and view rooms, create bookings, view their own booking history, preview cancellation fees, and cancel when permitted. |
| STAFF | View and process bookings; manage providers, rooms, and room blocks. |
| ADMIN | Access the same management features as STAFF. |

### Room discovery by time and location

On the room exploration page, choose a date, start time, duration, and minimum capacity. `GET /rooms/search` returns only active rooms from active providers that cover the full time range and have no overlapping `PENDING`/`CONFIRMED` booking or RoomBlock. Adjacent intervals are allowed. The map and room list use the same response. With permission, **Near me** filters to a 1, 3, or 5 km radius and sorts by straight-line distance; clicking the map can set a manual search point. STAFF/ADMIN can enter optional latitude and longitude together in the Provider form; locations without coordinates remain in time-only results but do not appear as map markers or nearby results. The map uses OpenStreetMap tiles with attribution; [its tile policy](https://operations.osmfoundation.org/policies/tiles/) applies. Demo coordinates are approximate and are not verified venue locations.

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

PostgreSQL prevents overlapping bookings through the `booking_no_overlap` constraint. The backend checks booking–RoomBlock conflicts within a transaction that locks the `Room` row; this is not a cross-table database constraint. The specification explains these rules and concurrent-request examples in detail.

## Technology and project structure

- Frontend: React, TypeScript, and Vite; Nginx serves the Docker build.
- Backend: NestJS and TypeORM; API and Swagger documentation.
- Database: PostgreSQL, with schema changes managed through migrations.
- Authentication: bcrypt password hashing; JWT in an HttpOnly cookie; single-use password-reset links sent by email. Logout and password reset revoke older sessions through `User.tokenVersion`.

```text
backend/             API, business logic, migrations, and demo-data script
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

When you run `docker compose up --build -d`, the `seed` service runs automatically after migration and before the backend. It adds 4 providers with approximate district-center coordinates in Hanoi, 20 rooms (19 active), and 2 shared RoomBlocks. New and existing users therefore see the same room list; **you do not need to create a CUSTOMER first or reseed on every login**. The script does not create accounts or change roles, and it refuses to run when `NODE_ENV=production`.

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
npm run lint
npm run build
```

A basic manual flow is: CUSTOMER creates a `PENDING` booking → STAFF confirms it → CUSTOMER sees `CONFIRMED`. You can also test room blocks, cancellation rules, password reset, and rejection of an old JWT after logout.

Backend unit tests use Jest and are located in `backend/src/**/*.spec.ts`. Run `npm test` from `backend/` to check authentication, authorization, providers, rooms, bookings, room blocks, and error codes. These tests mock dependencies where appropriate and do not require a running database. The specification has a separate section describing test groups, inputs, and expected results.

`npm run test:e2e` currently runs only a basic HTTP `GET /` smoke test, not a complete booking-flow test. It imports the backend application and therefore needs a reachable PostgreSQL instance plus `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. Run it separately after setting those prerequisites:

```bash
cd backend
npm run test:e2e
```

PostgreSQL integration tests for booking confirmation and RoomBlocks are separate from both unit tests and the smoke test. They require a dedicated database whose name ends in `_test`; see the [integration testing guide](backend/test/README.md). Do not run them against a database containing demo data. Their commands are `npm run test:booking:integration` and `npm run test:room-block:integration`.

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
- **Testing and operations:** the backend has unit and PostgreSQL integration tests, but the frontend has no automated tests. GitHub Actions, a health-check endpoint, and request-ID-based logging are not yet in place.
