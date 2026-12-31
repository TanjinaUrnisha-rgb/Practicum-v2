import { base, fail, get, nextNumber } from "../../shared/values.js";
import { documentBalance } from "./balances.js";
export async function postSettlement(tx, current, document) {
  const source = await get(tx, "documents", document.sourceId);
  if (
    !(
      (source.kind === "sales-order" && source.status === "issued") ||
      (source.kind === "goods-receipt" && source.status === "posted")
    )
  )
    fail("Settle only an issued sale or posted receipt.");
  const balance = await documentBalance(tx, source);
  const isPayment = document.direction === balance.normalDirection;
  if (current.role === "clerk" && (!isPayment || source.kind !== "sales-order"))
    fail("Refunds and supplier payments require a manager.", "FORBIDDEN", 403);
  const maximumAmountMinor = Math.max(
    0,
    isPayment ? balance.balanceMinor : -balance.balanceMinor,
  );
  if ((document.amountMinor ?? 0) > maximumAmountMinor)
    fail("Payment exceeds the outstanding amount or refund obligation.");
  document.totalMinor = document.amountMinor;
}
export async function reverseSettlement(tx, current, document) {
  if (current.role === "clerk")
    fail("Reversal requires a manager.", "FORBIDDEN", 403);
  const source = await get(tx, "documents", document.sourceId);
  const balance = await documentBalance(tx, source);
  const sign = document.direction === balance.normalDirection ? 1 : -1;
  const settledAfterReversal =
    balance.settledMinor - sign * document.amountMinor;
  if (settledAfterReversal < 0 || settledAfterReversal > source.totalMinor)
    fail("Reverse dependent refunds/payments first.");
  const reverse = {
    ...structuredClone(document),
    ...base(),
    number: await nextNumber(tx, "REV"),
    direction: document.direction === "incoming" ? "outgoing" : "incoming",
    actorId: current.id,
    actorName: current.name,
    reversalOf: document.id,
    postedAt: new Date().toISOString(),
  };
  delete reverse.reversedBy;
  await tx.put("documents", reverse);
  document.reversedBy = reverse.id;
}
