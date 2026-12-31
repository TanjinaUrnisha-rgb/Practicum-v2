# Implemented inventory scope

Updated 20 December 2026. Stockroom supports small-business purchasing, stock, sales, and returns within the boundaries below.

- One business/location; whole-unit base units; each variant is its own SKU; base units become fixed after stock activity.
- BDT integer minor units, UTC storage, Asia/Dhaka reporting. Discounts are fixed line amounts; tax uses basis points with half-up per-line rounding.
- Moving weighted-average total carrying value. Full depletion consumes the remaining value. Restocked customer returns restore original issued cost; discarded returns restore no usable stock/value.
- Receipt inventory value is discounted net item cost; tax remains payable but is not capitalized. Freight allocation and statutory accounting are outside scope.
- Partial accepted purchase receipts and rejected quantities; no overreceiving; manager close of outstanding commitments with a reason.
- Staff sales can reserve stock or issue directly. One complete issue is supported per order. Payments are recorded separately. Unissued cancellation releases holds.
- Manual incoming/outgoing payments, partial payments, credits, refund obligations/refunds, and settlement reversals; no live gateway or email delivery.
- Document-line return eligibility; supplier credits use original commercial value while stock leaves at carrying value, with explicit variance. No physical batch provenance is claimed.
- Counts snapshot stock revision at draft creation; later stock/reservation activity requires recount. Opening/loss/correction documents are manager operations.

## Access

Admins manage settings, imports, staff and all manager operations. Managers handle products, suppliers, purchasing, posting, returns/refunds, costs and reports. Clerks handle ordinary own sales/incoming payments, customers and stock reads. API responses omit costs/value for clerks.

Preparatory receipt/count/return drafts are also manager/admin functions, narrowing the plan's optional clerk drafting convenience to keep cost access clear. There is no public signup; admins provision accounts/reset staff passwords. Roles/status/password changes revoke sessions, and the last active administrator is protected.

## Corrections

Draft edits require revisions. Posted snapshots/invoices cannot be overwritten. Corrections create linked compensating records. Direct stock reversal is conservative: no later stock/reservation activity or unresolved linked return/payment activity. Historic corrections require reviewed stock/credit workflows; history is never silently rewritten.

## Runtime decisions

Default database-deferred; explicit temporary labelled memory demo; separate explicit Mongo mode. No request seeds data or provisions indexes.

Validated bounded WebP image bytes live privately in the inventory database. This deliberate change from planned filesystem images makes backup/restore include images atomically. No large-media throughput guarantee is claimed.

Mongoose uses separate collections with a small strict persistence envelope around typed, service-validated business records. The workspace snapshot and memory copy adapter suit an academic/small dataset; paginated resource endpoints/UI exist, but enterprise scale has not been certified.

Warehouse transfers, batch and expiry tracking, serials, fractional quantities, partial sales dispatch, manufacturing, payroll, full accounting, and live payments remain outside the current inventory scope.
