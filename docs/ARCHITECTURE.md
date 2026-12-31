# Architecture

Stockroom uses JavaScript ES modules, React/Vite, Express and MongoDB/Mongoose. Node runs `backend/src/server.js` directly. The frontend uses JSX for React components and Vite builds it into `frontend/dist`.

## Ownership

- `backend/src/app/create-app.js` assembles the app and mounts feature routes. `app/workspace.routes.js` serves the workspace snapshot and resource lists.
- `modules/documents` parses drafts, dispatches actions and coordinates linked reversals. `purchasing`, `sales`, `returns` and `settlements` own their business transitions. `inventory` owns quantity rules, balance and movement writes, counts and adjustments.
- `modules/auth` owns login, refresh, logout and bearer authentication. `modules/users` owns staff administration and password changes. Password policy, hashing and verification share `auth/password.service.js`. JOSE handles token signing and verification in `auth/access-token.js`.
- `modules/products` owns products, categories and product imports. `parties`, `settings`, `media` and `reports` own their respective records and operations. Opening imports have an explicit service and route registration beside documents.
- `shared/run-mutation.js` contains the transaction and idempotency wrapper. `shared/http` contains request and response helpers. `infrastructure/database` contains the memory and Mongo transaction adapters plus backup and restore.
- Frontend `app/routes.jsx` is the route index. The workspace provider owns the shared snapshot, JSON/binary mutations and notifications, and ignores superseded refresh responses. Feature folders own their screens, payloads and presentation. Payments and returns have focused editors. Report definitions declare visible columns and supported filters.
- The frontend communicates with the backend through HTTP. Backend response projections omit restricted cost information for clerks. The API reference documents the response envelopes and available fields. [REST API](API.md)
- `scripts/check-architecture.mjs` parses JavaScript and JSX and resolves local imports. It checks the dependency boundaries between the app, features, inventory, and shared modules before tests and the Vite build run.

## Persistence

Each named Mongoose collection contains `_id` and a `record` object. The envelope is strict and record payloads use Mixed. Feature schemas validate incoming requests, and `record-schemas.js` validates persisted records in both adapters and during restore. Legacy metadata remains readable. Restore also checks required links and stock reconciliation before writing. Collections include users, sessions, categories, products, parties, settings, documents, invoices, movements, audit, requests, images, and counters.

Unique indexes enforce staff email, SKU/optional barcode, category name, party kind/code, document/invoice numbering, session ID, request key, product movement sequence, and movement source/line.

Memory transactions serialize on cloned sample state and commit only after successful callbacks. Mongo transactions bind all sequential queries/writes to one session/snapshot; driver retries and unique indexes protect concurrent operations. Both adapters support equality filters and `findOne` for record lookups. Resource list endpoints read their own collections; the combined workspace remains available. Pagination within each resource is still performed in memory for the project's small dataset. Models/indexes initialize only through explicit setup, including the document source-link index.

## Posting

One transaction commits document state, balance/value, movements, invoice/credit effects, audit, and persistent request result. Errors roll back everything. Same-key retries return the original result; altered payloads conflict; a new key cannot post an already committed document again. Keyed request fingerprints never persist plaintext passwords or whole request bodies.

Physical changes have source-linked quantity/value movements and actor/product sequence. Holds instead have sales state/audit and update reserved quantity/revision. Available stock is derived. Reconciliation checks physical/value movement sums and confirmed-order holds against balances.

## Value, time, and sessions

Integer total inventory value uses checked BigInt intermediate arithmetic and half-up allocation. Restocked partial returns allocate remaining original cost exactly. Supplier commercial credits and carrying-value removal are separate.

Inventory uses server posting times; as-of reports sum ledger movements through Asia/Dhaka end-of-day. Current dues are explicitly current. Sales margin includes returned revenue/restocked cost through the selected end date. Cash export totals are signed incoming minus outgoing so reversals offset.

Argon2id hashes passwords with bounded concurrent work. JOSE signs and verifies access tokens, with application claims checked by a small wrapper. Access tokens remain in page memory; rotating refresh tokens use HttpOnly SameSite=Strict cookies and persisted hashes. Login attempts have a rate limit; valid refreshes do not consume that limit. Credential-version changes revoke access. Permissions and cost redaction are server-enforced.

The bearer/refresh API and durable retry records remain supported. No automatic session or request deletion is introduced without a retention policy. Document actions keep their preliminary kind lookup so authorization runs before a stored retry result can be returned.

Images normalize to bounded WebP and stay private in the database. This avoids separate filesystem recovery for the academic project. The full workspace snapshot targets small datasets; large-scale performance is not claimed.

See [scope](UNIVERSITY_PROJECT_SCOPE.md), [API](API.md), and [actual verification](IMPLEMENTATION_STATUS.md).
