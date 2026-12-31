# Implementation and verification status

Updated after the JavaScript migration and workspace cleanup. [University project scope](UNIVERSITY_PROJECT_SCOPE.md)

The standalone inventory core is implemented. It includes staff access, product/category/image masters, suppliers/customers, purchase orders and partial receiving, stock movements/value, sales/holds/issue/invoices, returns/dispositions, counts, credits/payments/refunds, replenishment, reporting, CSV import/export, printing, and backup/restore.

## Verification

| Check | Actual result |
|---|---|
| Architecture boundaries | Passed for 95 JavaScript and JSX source files. Temporary fixture checks confirmed all four rules and missing import detection. |
| Backend unit/HTTP/business tests | 42 passed |
| Frontend client/CSV/price/chart tests | 9 passed |
| Backend native Node entry | Passed on Node 22.12.0 and 22.22.1 |
| Frontend Vite production build | Passed |
| Actual MongoDB replica-set acceptance | 8 passed, plus a separate CLI and populated backup compatibility check |
| Desktop/mobile browser acceptance | 18 passed: nine desktop and nine mobile journeys, including failure and response-ordering regressions |
| Development startup lifecycle | On Windows with Node 22.12.0, both root npm profiles, PowerShell demo startup, proxied sign-in, backend watch reload and Ctrl+C shutdown passed |
| Source-only copy | All three lockfile installs passed, followed by verification, browser tests and the MongoDB checks |

`npm run verify` passed with Node 22.22.1 and npm 10.9.4. It checks JavaScript and JSX imports, runs backend and frontend tests, and builds the frontend with Vite. The API runs directly from its JavaScript source.

The existing focused tests cover refresh/login budgets, password-service 503 responses, collection-specific resource reads, matching preview/commit validation, strict document fields, malformed/broken-link restore rejection, and signed whole-unit stock guards. Frontend tests cover logout success/failure, binary request keys and Dhaka day boundaries.

Backend tests also cover complete purchase/sale/return/count reconciliation; same-key and fresh-key duplicate posting; competing last-unit sales/receipts; multi-line rollback; stale counts; exact tax/cost/return allocation; net return-adjusted margin; payment/refund caps; protected staff/session behavior; immutable invoices; product/opening imports; valid staff image upload/read; and backup validation.

MongoDB acceptance used a disposable MongoDB 8.0.10 replica set on 27129. It verified durable request results after connection restart, last-unit concurrency, simultaneous request deduplication, late invoice-write rollback, competing receipts and returns, original-cost restoration, restoring records and image bytes, and persisted sessions and invoices after an API restart. This migration run used disposable storage on D: and reclaimed the temporary database. A separate check exercised database setup and admin provisioning through npm, backed up populated test data with the TypeScript build, then restored and re-read it using the JavaScript commands. Stock, invoices, image bytes and record links matched. The restored session was revoked and credential versions were renewed as expected.

Browser journeys cover product filtering and layout, sales and payments, invoice printing, receipts and reversals, staff access, CSV imports and exports, returns, and stock counts. Additional journeys cover changing import mode during a pending preview, failed logout, and two workspace responses finishing in reverse order. Set `STOCKROOM_CAPTURE_SCREENSHOTS=1` to request overview and product screenshots through Playwright's output directory.

Fresh verification used these commands with the prepared Node runtime on PATH.

- `npm run verify`
- `npm run test:browser`
- `npm run test:database` with `MONGOD_PATH` set to MongoDB 8.0.10 and `TEMP` and `TMP` on D:
- An isolated npm-command backup and restore probe and a baseline/current comparison of manager and clerk API responses, document validation and stock CSV
- Windows startup checks on Node 22.12.0 using `start.ps1 -Demo` and `npm --prefix backend start`

The original clean-install, busy-port and workspace-archive observations from 20 December remain historical evidence in the machine-readable record. They were not repeated or presented as fresh checks.

## JavaScript migration

The API and its command-line tools use native Node ES modules. React components use JSX, and Vite builds the production frontend. Vitest configures the automatic JSX runtime explicitly. Playwright and the MongoDB restart test start the backend from source. The architecture checker now uses a JavaScript parser to enforce local import rules.

See the [migration plan and implementation notes](history/JAVASCRIPT_MIGRATION_PLAN.md).

The workspace cleanup archived the old compiled backend and previous test output. The backend uses its source entry, and the frontend production build still goes to `frontend/dist`. The document routes own their action validation, and the document feature owns the display labels used by its screens.

## Earlier readability refactor

Authentication helpers are consolidated, staff management has an explicit service, and JOSE handles JWT signing/verification. Payments and returns have focused editors. Document kinds have strict input schemas. Product imports share creation/validation rules. Resource reads avoid rebuilding the workspace, balance reports accumulate totals once, and reports declare their own columns. JSON and image mutations share retry/error handling. The frontend consumes the documented API responses.

The full finding-by-finding status and compatibility boundaries are in the [historical complexity audit](history/CODEBASE_COMPLEXITY_AUDIT.md#refactor-applied-on-29-december-2026).

## Runnable profiles

- The labelled sample app is available through `start.ps1 -Demo` / `npm run demo` at 127.0.0.1:5174, API 4100. Data resets on API restart.
- Persistent MongoDB services, initialization, administrator provisioning, backup/restore and local replica-set helpers are implemented. Operational provisioning remains an explicit user setup step, documented in [DATABASE_SETUP.md](DATABASE_SETUP.md); it was not silently enabled.
- The local application database helper uses a different port/storage from acceptance tests. No Windows service or hosted application was configured or deployed.

## Earlier workspace cleanup

Routed draft and posting operations through Documents. Kept stock rules, balance writes, and movement writes in Inventory. Gave purchasing, sales, returns, payments, products, parties, staff and reports named homes. The frontend now has named route, layout, workspace and feature files.

Archived the three completed migration documents, the two retired database test runs, and the old screenshots outside the active workspace. The dated archive contains the source checkpoint and checksum manifest. The two MongoDB runs accounted for about 414 MiB. There are no project-local DB acceptance directories in the final layout.

The earlier move checklist and retention rules are in the [historical cleanup record](history/CLEANUP_PLAN.md).

## Deliberate implementation decisions

- One location, whole-unit SKUs, BDT, manual payments, complete sales issue; partial purchase receiving included.
- Manager/admin owns receipt/count/return drafts as well as posting, keeping cost access clear.
- Private WebP bytes are stored with inventory records so backups include images atomically.
- Runtime schemas validate both storage adapters and restore. Resource lists have direct collection reads; the combined workspace and in-memory resource pagination target small datasets. Large-enterprise throughput is not claimed.
- The bearer/refresh API, durable retry results, authorization before retry replay, and compatible stored record envelopes are retained. Automatic session/request deletion awaits a defined retention policy.
- Safe direct reversals are limited to isolated postings; later activity requires reviewed compensating business documents. Current party balances are explicitly current; historical stock valuation uses posting time.

Conditional features remain deferred: warehouse transfers, batch/expiry/serial tracking, fractional units/conversion, partial sales dispatch, landed cost, printer-specific barcode labels, approved legacy-data import, and deployment/live gateways. No conditional feature is presented as implemented.

See the [README](../README.md), [demo walkthrough](DEMO_GUIDE.md), [API](API.md), and [backup and restore guide](BACKUP_RESTORE.md).

Machine-readable results are in the [verification record](verification/VERIFICATION.json).
