# Backup and restore

Backups include all business records, users/password hashes, stock history, invoices, retry records, and image bytes. Treat them as private. Backups/configuration/runtime data are Git-excluded; authentication configuration is retained separately.

With explicit Mongo mode and its replica set running:

```powershell
npm --prefix backend run backup -- "../backups/inventory-backup.json"
```

The command creates a consistent transaction snapshot and refuses to overwrite an existing file. It prints the path, not private contents.

Restore to a **separate empty database ending in `_restore`**, keeping the original intact:

```powershell
$env:MONGODB_DATABASE = 'inventory_check_restore'
try { npm --prefix backend run restore -- "../backups/inventory-backup.json" } finally { Remove-Item Env:MONGODB_DATABASE }
```

Restore checks schema version, expected collections, identities, complete record fields, document/source/line and other required links, quantity/value bounds, and ledger reconciliation. It refuses a populated target, restores images, and revokes restored sessions/credential versions. Sign in again after selecting the restored database for inspection.

Compare per-SKU balances/value/reservations, master/document/invoice counts, source links, images, returns, dues, and reconciliation differences. Do not switch ongoing trading until validation passes. Automated acceptance covers empty-target restore with real MongoDB and image bytes, plus refusal of populated/inconsistent snapshots; it is not an operational scheduled backup/disaster-recovery service.

Restore accepts Stockroom schema-version-1 backups. Imports of opening balances are a separate workflow for setting initial stock.
