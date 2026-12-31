import { changed, fail, get, revision } from "../../shared/values.js";
import { createOperations } from "../../shared/run-mutation.js";
import {
  transitionPurchase,
  postReceipt,
} from "../purchasing/purchasing.service.js";
import { transitionSale } from "../sales/sales.service.js";
import { postReturn } from "../returns/returns.service.js";
import { postAdjustment } from "../inventory/counts-and-adjustments.js";
import {
  postSettlement,
  reverseSettlement,
} from "../settlements/settlements.service.js";
import { buildDocumentDraft } from "./document-draft.js";
import { documentInput } from "./document-input.js";
import { reversePosting } from "./reverse-posting.js";
function permission(kind) {
  return ["sales-order", "settlement"].includes(kind) ? "staff" : "manager";
}
function assertOwner(actor, document) {
  if (actor.role === "clerk" && document.actorId !== actor.id)
    fail("Access to this sale is restricted.", "FORBIDDEN", 403);
}
export function createDocuments(store) {
  const mutate = createOperations(store);
  return {
    save(actor, requestId, input, id, expectedRevision = 0) {
      const data = documentInput.parse(input);
      return mutate(
        {
          actor,
          operation: "document.save",
          requestId,
          payload: { data, id, expectedRevision },
          permission: permission(data.kind),
        },
        async (tx, current) => {
          const before = id ? await get(tx, "documents", id) : undefined;
          if (before) {
            assertOwner(current, before);
            revision(before, expectedRevision);
            if (before.kind !== data.kind || before.status !== "draft")
              fail("Only draft documents can be edited.");
          }
          const record = await buildDocumentDraft(tx, current, data, before);
          await tx.put("documents", record);
          return record;
        },
      );
    },
    async action(actor, requestId, id, action, expectedRevision, reason = "") {
      // Check kind-specific access before the retry wrapper can return a saved result.
      const kind = await store.transaction(
        async (tx) => (await get(tx, "documents", id)).kind,
      );
      return mutate(
        {
          actor,
          operation: "document." + action,
          requestId,
          payload: { id, action, expectedRevision, reason },
          permission: permission(kind),
        },
        async (tx, current) => {
          const document = await get(tx, "documents", id);
          assertOwner(current, document);
          if (
            (action === "post" && document.status === "posted") ||
            (action === "issue" && document.status === "issued")
          )
            return document;
          revision(document, expectedRevision);
          if (action === "close" && reason.trim())
            document.reason = reason.trim();
          await applyDocumentAction(tx, current, document, action);
          const updated = changed(document);
          await tx.put("documents", updated);
          return updated;
        },
      );
    },
  };
}
async function applyDocumentAction(tx, actor, document, action) {
  const { kind, status } = document;
  if (kind === "purchase-order")
    return transitionPurchase(tx, document, action);
  if (kind === "sales-order")
    return transitionSale(tx, actor, document, action);
  const isDraft = status === "draft";
  const isStockCount = kind === "stock-count";
  if (action === "cancel" && isDraft) {
    document.status = "cancelled";
    return;
  }
  if (action === "submit" && isStockCount && isDraft) {
    document.status = "submitted";
    return;
  }
  if (
    action === "post" &&
    (isDraft || (isStockCount && status === "submitted"))
  ) {
    await postDocument(tx, actor, document);
    document.status = "posted";
    document.postedAt = new Date().toISOString();
    return;
  }
  if (action === "reverse") {
    const canReversePayment =
      kind === "settlement" &&
      status === "posted" &&
      !document.reversedBy &&
      !document.reversalOf;
    return canReversePayment
      ? reverseSettlement(tx, actor, document)
      : reversePosting(tx, actor, document);
  }
  fail("Document transition is not allowed.");
}
function postDocument(tx, actor, document) {
  switch (document.kind) {
    case "goods-receipt":
      return postReceipt(tx, actor, document);
    case "customer-return":
    case "supplier-return":
      return postReturn(tx, actor, document);
    case "adjustment":
    case "stock-count":
      return postAdjustment(tx, actor, document);
    case "settlement":
      return postSettlement(tx, actor, document);
    default:
      return fail("Unsupported document.");
  }
}
