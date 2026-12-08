# PostgreSQL integration tests

Run `npm run test:room-block` for the mocked service and HTTP tests.
The real PostgreSQL tests run separately:

```bash
ROOM_BLOCK_TEST_DATABASE=roomly_test \
ROOM_BLOCK_TEST_HOST=127.0.0.1 \
ROOM_BLOCK_TEST_PORT=5432 \
ROOM_BLOCK_TEST_USER=postgres \
npm run test:room-block:integration
```

Create the dedicated test database first. Set `ROOM_BLOCK_TEST_PASSWORD` in your environment if authentication requires a password. The test does not read `.env` or `DATABASE_URL` and refuses database names that do not end in `_test`.

Each run creates a randomly named schema, synchronizes only that disposable schema, and drops it during cleanup. The database role needs permission to create schemas and install `btree_gist` (or install the extension in the test database beforehand). No application records are used.

Coverage includes pending/confirmed conflicts, cancelled/rejected history, adjacent ranges, other rooms, overlapping blocks, multi-day closures, expired/ongoing closures, inactive rooms, and both lock interleavings between the real booking and block services. The concurrency tests wait until PostgreSQL reports a competing lock before releasing the first transaction.

## Booking confirmation and availability

```bash
BOOKING_TEST_DATABASE=roomly_test \
BOOKING_TEST_HOST=127.0.0.1 \
BOOKING_TEST_PORT=5432 \
BOOKING_TEST_USER=postgres \
npm run test:booking:integration
```

Use a dedicated existing database ending in `_test`, and set `BOOKING_TEST_PASSWORD` in the environment if needed. As with the RoomBlock suite, this test ignores `.env` and `DATABASE_URL`, creates its own randomly named schema, and removes only that schema afterwards.

The suite covers unavailable rooms/providers, successful ADMIN confirmation, rejection and staff cancellation after deactivation, and both concurrency orders for confirmation versus Room/Provider deactivation. When confirmation wins, subsequent deactivation is still allowed but must wait until confirmation commits. It does not automatically cancel existing bookings.


## Login rate limiting

`POST /auth/login` allows five requests per client IP within 60 seconds.
Both successful requests and failures count, including invalid request bodies.
Exceeding the limit returns HTTP 429 with a Vietnamese error message and a
`Retry-After` header in seconds. The block lasts 60 seconds after the first
request that exceeds the limit. Registration, logout and other API routes are
not guarded by this limiter.

Run `npm run test:auth` to check the HTTP behavior. The tests use the real
AuthModule/ThrottlerGuard, mock authentication and database providers, and do
not require a running database. Time expiry is tested with a controlled clock.

The current store is in memory: restarting the backend resets the counters,
and multiple backend instances do not share them. Use shared storage before
running multiple instances. Express currently does not trust proxy headers;
when deploying behind a reverse proxy, configure `trust proxy` for the actual
trusted proxy addresses/hops so each visitor is tracked correctly. Do not
blindly trust arbitrary `X-Forwarded-For` values.


## Provider management and room pricing contract

STAFF and ADMIN manage providers at `/staff/providers`. Provider names are limited
to 150 characters, email to 254, phone to 20, address to 300 and description to
2000. Use `description`; the obsolete `descrption` field is rejected. Provider
contact information remains public by design. Deactivation keeps existing
bookings but prevents new bookings and confirmation while the provider is inactive.

Room requests and responses no longer expose `pricePerHour`. The old room price
query parameters (`minPrice`, `maxPrice`, `sortBy=pricePerHour`) now return 400.
All rooms use the shared duration pricing policy. The legacy database column and
its existing checks are retained for compatibility; newly created rooms store 0
in that column. No migration is required for this change.

Provider and room entity imports now use `entities/`, replacing the misspelled
`entites/` paths. Existing migration history is unchanged.

Run `npm test` to cover Provider input limits, public contact visibility,
STAFF/ADMIN permissions, legacy room-price rejection and the existing business rules.


Booking confirmation also checks overlapping RoomBlocks after taking Room and
Provider locks. The confirmation integration suite directly inserts legacy
overlapping fixtures into its disposable schema and verifies 409 ROOM_CLOSED,
unchanged PENDING status, adjacent boundaries and blocks in other rooms.


## Room edits and inactive-room block management

Changes to capacity/opening hours take a Room write lock and reject with
409 `ROOM_CHANGE_CONFLICTS_WITH_BOOKINGS` when any PENDING/CONFIRMED booking
whose end is still in the future would become invalid. Ongoing bookings are
included; ended, cancelled and rejected history does not prevent room edits.
The confirmation suite tests both lock orders between room edits and booking
creation, compatible changes, and legacy invalid bookings. Legacy bookings
return 409 `BOOKING_CAPACITY_EXCEEDED` or `OUTSIDE_OPENING_HOURS` on confirmation;
rejection/cancellation remain possible.

`GET /rooms/management` is restricted to STAFF/ADMIN and includes inactive rooms
and rooms belonging to inactive providers, with the same pagination/search
query as `/rooms`. The public route keeps its active-only behavior. The block
management screen labels inactive rooms and permits viewing/removing old blocks,
but disables block creation for them. Profile links route STAFF/ADMIN to
`/staff/bookings` and CUSTOMER to `/bookings`. No migration is needed.

## Hanoi demo-data update

```bash
npm run test:demo-data            # dataset and planner checks, no database

DEMO_TEST_DATABASE=roomly_test \
DEMO_TEST_HOST=127.0.0.1 \
DEMO_TEST_PORT=5432 \
DEMO_TEST_USER=postgres \
npm run test:demo-data:integration
```

The integration suite follows the same rules as the suites above (dedicated `_test` database,
random disposable schema, never reads `.env`). It loads the original Ho Chi Minh City demo dataset
plus a user-created provider, then checks that `scripts/update-demo-hanoi.mjs` writes nothing in
dry-run mode, moves the demo data in place on `--apply`, keeps bookings and non-demo rows
byte-identical, is idempotent, refuses unsafe cases (booking conflicts, demo rows turned into real
data, contact clashes), and that `/rooms/search` then returns numeric coordinates, returns the
same rooms with or without a location (no radius), sorts them nearest first with correct Haversine
distances from both Nguyễn Chí Thanh and a distant point, and still applies the capacity and
opening-hours filters. A second fixture starts from the fictional Hanoi
"(Demo)" providers and checks that the move keeps provider IDs, contacts, room links, images and
bookings unchanged. A third starts from the six-district venues (the hosted demo before the
Nguyễn Chí Thanh move) with a booking and a RoomBlock, and checks that only the six provider rows
change: rooms, bookings, RoomBlocks and users stay identical and no duplicate rows appear.
