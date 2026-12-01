# RoomBlock PostgreSQL integration tests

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
