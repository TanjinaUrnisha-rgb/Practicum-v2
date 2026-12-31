import { useEffect, useState } from "react";
import { useApp } from "../../app/workspace-provider";
import { date, Icon, money, Pager, Table } from "../../shared/ui/primitives";
import { kindLabels } from "../documents/document-labels";
import { DocumentEditor } from "../documents/document-editor";
import { DocumentDetail } from "../documents/document-detail";
import { download } from "../../shared/http/client";
export function MovementsPage() {
  const { data, manager, notify } = useApp();
  const [form, setForm] = useState(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [actor, setActor] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState("");
  useEffect(() => setPage(1), [query, type, actor, from, to]);
  const searchText = query.toLowerCase();
  const start = from ? new Date(from + "T00:00:00+06:00").toISOString() : null;
  const end = to ? new Date(to + "T23:59:59.999+06:00").toISOString() : null;
  const rows = data.movements.filter(
    (movement) =>
      `${movement.sku} ${movement.productName} ${movement.sourceNumber} ${movement.reason}`
        .toLowerCase()
        .includes(searchText) &&
      (!type || movement.type === type) &&
      (!actor || movement.actorId === actor) &&
      (!start || movement.postedAt >= start) &&
      (!end || movement.postedAt <= end),
  );
  const movementTypes = new Set(
    data.movements.map((movement) => movement.type),
  );
  const movementActors = new Map(
    data.movements.map((movement) => [movement.actorId, movement.actorName]),
  );
  async function exportDateRange() {
    const filters = new URLSearchParams({ format: "csv" });
    if (from) filters.set("from", from);
    if (to) filters.set("to", to);
    try {
      await download(`/reports/movements?${filters}`, "movements.csv");
    } catch (error) {
      notify(error.message);
    }
  }
  function openSource(documentId) {
    if (data.documents.some((document) => document.id === documentId)) {
      setDetail(documentId);
    } else {
      notify("This document requires manager access.");
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Nothing lost in the details</div>
          <h1>Movement history</h1>
          <p>The who, when, and why behind every physical stock change.</p>
        </div>
        {manager && (
          <button className="btn" onClick={exportDateRange}>
            <Icon name="download" size={17} />
            Export date range
          </button>
        )}
      </div>
      <section className="panel">
        <div className="panel-toolbar">
          <div className="search-input">
            <Icon name="search" size={18} />
            <input
              aria-label="Search movements"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Product, SKU, reference or reason…"
            />
          </div>
          <select
            aria-label="Movement type"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">All types</option>
            {[...movementTypes].map((movementType) => (
              <option key={movementType} value={movementType}>
                {kindLabels[movementType] ?? movementType}
              </option>
            ))}
          </select>
          <select
            aria-label="Movement actor"
            value={actor}
            onChange={(e) => setActor(e.target.value)}
          >
            <option value="">All staff</option>
            {[...movementActors].map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="From date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            type="date"
            aria-label="To date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        <Table
          label="Stock movement register"
          rows={rows.slice((page - 1) * 10, page * 10)}
          columns={[
            {
              title: "Date / actor",
              render: (m) => (
                <>
                  {date(m.postedAt)}
                  <small className="block muted">{m.actorName}</small>
                </>
              ),
            },
            {
              title: "Product",
              render: (m) => (
                <>
                  <strong>{m.productName}</strong>
                  <small className="block mono muted">{m.sku}</small>
                </>
              ),
            },
            {
              title: "Reference",
              render: (m) => (
                <button
                  className="link mono"
                  onClick={() => openSource(m.sourceId)}
                >
                  {m.sourceNumber}
                </button>
              ),
            },
            { title: "Reason", render: (m) => m.reason },
            {
              title: "Change",
              className: "numeric",
              render: (m) => (
                <strong
                  className={m.quantityDelta > 0 ? "positive" : "danger-text"}
                >
                  {m.quantityDelta > 0 ? "+" : ""}
                  {m.quantityDelta}
                </strong>
              ),
            },
            {
              title: "After",
              className: "numeric",
              render: (m) => m.quantityAfter,
            },
            ...(manager
              ? [
                  {
                    title: "Value change",
                    className: "numeric",
                    render: (m) => money(m.valueDeltaMinor),
                  },
                ]
              : []),
          ]}
        />
        <Pager page={page} total={rows.length} onPage={setPage} />
      </section>
      {detail && (
        <DocumentDetail
          id={detail}
          onClose={() => setDetail("")}
          onEdit={(record) => {
            setDetail("");
            setForm({ kind: record.kind, record });
          }}
          onNew={(kind, source) => {
            setDetail("");
            setForm({ kind, source });
          }}
          onOpen={setDetail}
        />
      )}
      {form && (
        <DocumentEditor
          kind={form.kind}
          source={form.source}
          record={form.record}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}
