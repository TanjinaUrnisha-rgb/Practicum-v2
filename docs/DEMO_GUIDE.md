# Business walkthrough

Start `start.ps1 -Demo`, open http://127.0.0.1:5174, and use the admin demo. Records are illustrative, temporary, and never real payments.

1. **Overview/products:** inspect available/reserved/physical/value totals and low stock. Search/filter products, open complete movement history, add categories/products and a validated image. Variant inventory is per SKU.
2. **Parties:** add supplier/customer contacts. Archive used records to preserve history; customers are not login accounts.
3. **Purchasing:** open the sample PO; **Receive delivery**, accept a partial quantity and record rejected units. Save then review/post in **Goods receipts**. Only accepted stock/value changes. Receive the remainder or close the commitment with a new reason.
4. **Sales:** create an order for a customer/walk-in; scan/select SKUs. Confirm to hold stock, cancel to release, or issue directly. Print its immutable invoice. Issue does not falsely mark it paid.
5. **Payments:** create/post partial payment records from the issued sale and settle the remainder separately. Supplier dues use posted receipts.
6. **Returns:** select the original sale line and remaining quantity. Restock restores usable stock/original cost; discard does not. Credits reduce dues first; excess becomes a refund obligation. Record cash/bank refund separately. Supplier returns reference original receipt lines and available stock.
7. **Counts/adjustments:** enter counted usable quantity, reason, submit/review/post. Any stock/reservation change after the snapshot rejects the stale count. Use explicit opening/loss/correction documents for their respective operations.
8. **Replenishment:** inspect targets, available stock and open PO quantities. Draft a suggested purchase for the preferred supplier, then review supplier cost. Nothing is purchased automatically.
9. **Reports/import:** export stock/value, receipts, return-adjusted margin, dues, signed cash movements, audit or reconciliation. In **Settings**, preview product/opening CSV errors before atomic commit.
10. **Access:** try the clerk demo; costs/manager routes are unavailable. Ordinary own sales/payments remain usable. Admin staff edits can suspend/reset/change roles and revoke old sessions.
11. **Corrections:** safe direct reversal creates a linked record only before later stock/financial activity. Issued sales are corrected through returns/credits; posted history/invoices are never overwritten.
12. **Persistence:** demo reset is intentional. See [database setup](DATABASE_SETUP.md) for persistent accounts/data and [status](IMPLEMENTATION_STATUS.md) for separate actual MongoDB concurrency/restart/restore acceptance.
