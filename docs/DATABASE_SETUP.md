# Explicit persistent database setup

The app defaults to deferred mode; the memory demonstration intentionally does not persist. No operational database was automatically provisioned.

## Dedicated local replica set

Use Node 22 LTS and a `mongod` executable. This prepared Windows workspace has verified Node 22.16.0 and MongoDB 8.0.10 under `%LOCALAPPDATA%/InventoryTools`. Elsewhere, set `MONGOD_PATH` to your executable.

```powershell
npm run db:start
```

The helper starts the **inventory** replica set on **127.0.0.1:27130** with private project storage under `.local-mongodb/`. `npm run db:stop` stops the recognized replica set and preserves its files.

Copy `backend/.env.example` to private `backend/.env` and set:

```dotenv
APP_MODE=mongo
PORT=4100
HOST=127.0.0.1
APP_ORIGIN=http://127.0.0.1:5174
MONGODB_URI=mongodb://127.0.0.1:27130/?replicaSet=inventory
MONGODB_DATABASE=inventory_management
AUTH_JWT_SECRET_KEY=your-generated-32-byte-base64url-key
```

Generate the key locally: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Keep it private and stable across restarts. Do not reuse source credentials.

```powershell
npm run db:init
```

This initializes collections, unique indexes, and business settings. Persistent mode creates no public sample accounts/stock.

## Administrator

Supply private provisioning environment variables. A masked PowerShell prompt avoids a password in command history:

```powershell
$env:INVENTORY_ADMIN_EMAIL = Read-Host 'Administrator email'
$env:INVENTORY_ADMIN_NAME = Read-Host 'Administrator name'
$inventoryPassword = Read-Host 'Administrator password (12+ characters)' -AsSecureString
$env:INVENTORY_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $inventoryPassword).Password
try { npm run provision:admin } finally { Remove-Item Env:INVENTORY_ADMIN_PASSWORD }
```

Run `npm run dev` or `start.ps1`; open http://127.0.0.1:5174 and sign in. Create staff in **Staff & access**, edit business identity, and use reviewed opening documents/imports for opening inventory. `start.ps1 -Demo` explicitly selects isolated temporary samples even if a private Mongo configuration exists.

For API-only operation, run `npm --prefix backend start` from the project root. Node starts the JavaScript source from the backend directory, where it loads the private `.env` file.

## Test isolation

`npm run test:database` starts a disposable replica set on **27129** with a directory under the OS temp folder and newly named acceptance databases. The runner stops its process and reclaims the directory. If a run fails, `artifacts/mongo-test-failure/` contains the latest summary and MongoDB log when available. The operational database uses its own separate directory and port.
