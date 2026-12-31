# REST API

Prefix `/api/v1`. Success `{data:...}`; failure `{error:{code,message},requestId}`. Staff routes require `Authorization: Bearer <token>`. Mutations require UUID `Idempotency-Key`. Strict validation rejects unknown fields, bad transitions, stale revisions, unauthorized prices/costs and stock conflicts.

Master/document saves use `{data:<payload>,revision:<current revision>}`. Same-key/same-payload retries return the original result; changed payloads conflict. Stock cannot be edited through product inputs.

The workspace includes settings, products, categories, parties, documents, invoices, movements, reorder suggestions, balances, staff, audit, reconciliation, and summary statistics. The server applies permission-based filtering before sending the response. Clerk responses can omit stock value, line costs and movement value fields. The frontend treats those fields as optional.

| Method/path | Behavior |
|---|---|
| GET `/status`; GET `/health` outside prefix | Runtime/sample/readiness status |
| POST `/auth/login` | `{email,password}`; access token/user plus HttpOnly refresh cookie |
| POST `/auth/refresh`, `/auth/logout` | Refresh rotation/revocation |
| POST `/account/password` | Current/new password and session revocation |
| GET `/workspace` | Permission-redacted small-dataset staff projection |
| GET `/products`, `/categories`, `/parties`, `/documents`, `/movements`, `/invoices`, `/staff` | `page`, `pageSize` 1–100, optional `q/status/kind` |
| POST `/products`, `/categories`, `/parties`, `/staff`; PUT same `/:id` | Validated master/staff create/update; protected role/status/cost rules |
| PUT `/settings/business` | Admin identity/default tax settings |
| POST `/documents`; PUT `/documents/:id` | Draft create/edit with revision |
| POST `/documents/:id/:action` | `{revision,reason?}`; confirm/issue/cancel/close/submit/post/reverse |
| POST `/products/:id/images` | Raw JPEG/PNG/WebP, max input 5 MB, manager access |
| GET `/images/:id`; PATCH `/products/:id/images/:imageId` | Staff image bytes; `{action:remove/primary/alt,alt?}` |
| POST `/imports/products/preview`, `/commit` | Admin product array, max 500, no stock fields |
| POST `/imports/opening/preview`, `/commit` | Admin `{sku,quantity,unitCostMinor}` array, max 100; untouched SKU balances only |
| GET `/reports/:name` | Manager reports, applicable date/product/category/party filters, `format=csv` |

## Document inputs

Kinds: `purchase-order`, `goods-receipt`, `sales-order`, `customer-return`, `supplier-return`, `adjustment`, `stock-count`, `settlement`.

Common fields: `partyId`, `sourceId`, `notes`, `lines`. Lines accept `productId`, whole `quantity`, optional `unitPriceMinor`, `discountMinor`, `taxBps`; receipts allow `rejectedQuantity`. Server owns numbering, actor, total/cost/name/SKU snapshots and movements; duplicate SKU lines fail.

Each kind has a strict input schema. Fields belonging to another workflow are rejected, such as payment fields on a sales order. Settlement lines must be empty and may be omitted. Product preview and commit use the same validation rules; commit rechecks current stored data.

- PO: supplier and explicit costs; optional expectedDate. Confirmation changes no physical stock.
- Receipt: source PO, accepted/rejected quantities, actual costs; cumulative receiving cannot exceed commitment.
- Sale: customer/walk-in; clerk prices/tax constrained. Confirm reserves; issue consumes the whole order; unissued cancellation releases.
- Return: original source document/`sourceLineId`, one line, notes; customer disposition `restock`/`discard`; cumulative original quantity/value limits.
- Adjustment: `adjustmentType=opening/loss/correction`, reason/notes, explicit opening cost.
- Count: counted usable quantities plus server balance/revision snapshot.
- Settlement: issued sale/posted receipt source; positive amountMinor, incoming/outgoing direction, cash/bank/reference method, optional paymentReference. Allocation/refund caps apply.

## Reports and states

Reports: stock, valuation, movements, reorder, purchases, sales, returns, counts, balances, payments, reconciliation, audit. CSV export neutralizes spreadsheet formulas.

Inventory historical dates use Asia/Dhaka posting-day boundaries. Balances/reorder/reconciliation are current reports; unsupported UI filters are disabled. Sales margin includes returned revenue/restored original cost through end date. Payments are signed incoming minus outgoing, including offsetting reversals.

Posted and issued documents are immutable snapshots. Reversals create linked compensating documents. The API validates updates against the feature schemas and state transitions in `backend/src/modules/`.
