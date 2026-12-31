# Stockroom — Inventory Management System

A standalone small-business application for purchasing, stock, sales, returns, counts, replenishment, payments, and reporting. Built with JavaScript, React/Vite, Express, and MongoDB/Mongoose.

## Open the demonstration

From this folder on the prepared Windows workspace:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1 -Demo
```

Open **http://127.0.0.1:5174**. API port: 4100. The launcher discovers the prepared Node 22 runtime and waits for the API before starting the frontend.

Use **Use admin demo**, **Use manager demo**, or **Use clerk demo**. Accounts: `admin@stockroom.demo`, `manager@stockroom.demo`, `clerk@stockroom.demo`. Sample password: `Stockroom2026!`.

**Demo records are temporary and reset when the API restarts.** The interface labels sample data; no real payments or emails are sent, and MongoDB is not contacted. Keep the terminal open; Ctrl+C stops the app.

## Included

- Product/category management, unique SKU/barcode, base units, images, suppliers, customers, staff roles, and archive/status controls.
- Physical/reserved/available balances, opening stock, damage/loss/corrections, movement/audit history, valuation, and reconciliation.
- Purchase orders, partial accepted deliveries, rejected quantities, supplier dues, closing outstanding commitments, and safe receipt reversal.
- Staff sales, holds/cancellation, direct issue, immutable printable invoices, partial payments, and customer balances.
- Customer/supplier returns, restock/discard, return limits, original-cost restoration, credits/refunds, and linked corrections.
- Protected stock counts, low-stock alerts, open-PO-aware reorder suggestions, and editable replenishment drafts.
- Stock/value, purchasing, sales/net margin, returns, dues, payments, audit and reconciliation reports; CSV export and product/opening imports with preview.
- Admin/manager/clerk authorization, Argon2id passwords, rotating sessions, durable posting retries, and transactional stock integrity.
- Responsive desktop/mobile navigation, accessible forms/dialogs, barcode scanner input, and printable business documents.

## Fresh installation

Use Node **22 LTS** (supported range `>=22.12 <25`) and npm 10. Install from the three lockfiles before starting the demo.

```powershell
npm ci
npm --prefix backend ci
npm --prefix frontend ci
npm run demo
```

`npm run dev` uses private backend configuration and starts in deferred mode when that configuration is absent. Node watches backend edits and Vite reloads frontend edits. A backend restart resets the temporary demo data.

`npm run build` writes the production frontend to `frontend/dist`. To run the API by itself, use `npm --prefix backend start` from the project root. It runs `backend/src/server.js` directly from the backend package.

## Persistence and verification

MongoDB persistence is implemented and separately tested. The operational database has not been provisioned automatically. Follow [database setup](docs/DATABASE_SETUP.md) to explicitly start a dedicated replica set and provision your administrator. Persistent mode never imports sample accounts/stock automatically.

```powershell
npm run verify
npm run test:browser
npm run test:database
```

Browser tests use sample servers on 4111 and 5175. Database tests use a disposable replica set on 27129 with storage in the OS temp directory. Each run stops its test process and reclaims the temporary database. [Verification results](docs/IMPLEMENTATION_STATUS.md)

## Where to find the code

- `backend/src/app/create-app.js` mounts the API. Draft and posting requests enter `backend/src/modules/documents/` and call the corresponding purchasing, sales, return or settlement service. Stock rules and posting are in `backend/src/modules/inventory/`.
- Login, refresh and logout enter `backend/src/modules/auth/auth.routes.js` and call `auth.service.js`. Password rules are in `password.service.js`. Staff account changes enter `backend/src/modules/users/users.routes.js` and call `users.service.js`.
- `frontend/src/app/routes.jsx` connects the menu to feature screens. Product screens, document screens, movement history and replenishment have named page files under `frontend/src/features/`.
- `frontend/src/features/documents/document-editor.jsx` selects the payment, return or stock/order editor. The frontend makes HTTP requests through `frontend/src/shared/http/client.js`. [API reference](docs/API.md)
- `scripts/` contains the development and test launchers. Core tests live with their backend or frontend package. Browser journeys live in `tests/browser/`.

Open the Inventory Management System folder directly in VS Code to apply the project settings that hide generated files from the Explorer.

## Scope and guides

One business/location, whole-unit SKUs, BDT, manual payments, and complete sales-order issue. Partial purchase receiving is included. Warehouses, batch/expiry/serial tracking, fractional units, live gateways, and deployment remain conditional.

- [Scope](docs/UNIVERSITY_PROJECT_SCOPE.md), [architecture](docs/ARCHITECTURE.md), and [API](docs/API.md)
- [Database setup](docs/DATABASE_SETUP.md), [backup/restore](docs/BACKUP_RESTORE.md), and [demo walkthrough](docs/DEMO_GUIDE.md)
- [Implementation status and project history](docs/IMPLEMENTATION_STATUS.md)

## Contributors

Nazmul Huda — [mdnazmul723048@gmail.com](mailto:mdnazmul723048@gmail.com)

[tanjilbintaanwar@gmail.com](mailto:tanjilbintaanwar@gmail.com)
