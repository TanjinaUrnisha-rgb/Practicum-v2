import { useEffect, useState } from "react";
import { useApp } from "../../app/workspace-provider";
import {
  Badge,
  date,
  Empty,
  Icon,
  money,
  Pager,
  Table,
} from "../../shared/ui/primitives";
import { kindLabels } from "./document-labels";
import { DocumentEditor } from "./document-editor";
import { DocumentDetail } from "./document-detail";
export function DocumentsPage({ kind, title, description }) {
  const { data } = useApp();
  const kinds = Array.isArray(kind) ? kind : [kind];
  const documentKindsKey = kinds.join(",");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [newKind, setNewKind] = useState(null);
  const [detail, setDetail] = useState("");
  const [edit, setEdit] = useState();
  const [source, setSource] = useState();
  useEffect(() => {
    setPage(1);
    setDetail("");
    setNewKind(null);
    setQuery("");
    setStatus("");
  }, [documentKindsKey]);
  useEffect(() => setPage(1), [query, status]);
  const searchText = query.toLowerCase();
  const documentsOfKind = data.documents.filter((document) =>
    kinds.includes(document.kind),
  );
  const rows = documentsOfKind
    .filter(
      (document) =>
        (!status || document.status === status) &&
        `${document.number} ${document.partyName} ${document.actorName}`
          .toLowerCase()
          .includes(searchText),
    )
    .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
  const states = [
    ...new Set(documentsOfKind.map((document) => document.status)),
  ];
  function openNew(nextKind, sourceDocument) {
    setDetail("");
    setSource(sourceDocument);
    setEdit(undefined);
    setNewKind(nextKind);
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">Clear records, confident decisions</div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <div className="heading-actions">
          {kinds.map((k) => (
            <button key={k} className="btn primary" onClick={() => openNew(k)}>
              <Icon name="plus" size={17} />
              {kindLabels[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="mini-summary">
        <span>
          <strong>{rows.length}</strong> matching records
        </span>
        <span>
          <strong>{rows.filter((d) => d.status === "draft").length}</strong>{" "}
          drafts
        </span>
        <span>
          <strong>
            {
              rows.filter((d) =>
                ["posted", "issued", "received"].includes(d.status),
              ).length
            }
          </strong>{" "}
          complete
        </span>
      </div>
      <section className="panel">
        <div className="panel-toolbar">
          <div className="search-input">
            <Icon name="search" size={18} />
            <input
              aria-label="Search documents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search number, counterparty or staff…"
            />
          </div>
          <select
            aria-label="Document status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {states.map((s) => (
              <option key={s} value={s}>
                {s.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          <span className="toolbar-note">Drafts affect no stock or money.</span>
        </div>
        <Table
          label={title}
          rows={rows.slice((page - 1) * 10, page * 10)}
          columns={[
            {
              title: "Document",
              render: (d) => (
                <button className="link mono" onClick={() => setDetail(d.id)}>
                  {d.number}
                </button>
              ),
            },
            {
              title: "Counterparty / type",
              render: (d) => (
                <>
                  <strong>{d.partyName}</strong>
                  <small className="block muted">
                    {kindLabels[d.kind]}
                    {d.adjustmentType ? " · " + d.adjustmentType : ""}
                  </small>
                </>
              ),
            },
            { title: "Date", render: (d) => date(d.createdAt) },
            { title: "Status", render: (d) => <Badge value={d.status} /> },
            {
              title: "Amount",
              className: "numeric",
              render: (d) =>
                ["stock-count", "adjustment"].includes(d.kind)
                  ? `${d.lines.length} SKU${d.lines.length !== 1 ? "s" : ""}`
                  : money(
                      d.kind === "settlement" ? d.amountMinor : d.totalMinor,
                    ),
            },
            { title: "Staff", render: (d) => d.actorName },
            {
              title: "",
              render: (d) => (
                <button className="btn small" onClick={() => setDetail(d.id)}>
                  View
                </button>
              ),
            },
          ]}
          empty={
            <Empty
              title={"No " + title.toLowerCase() + " yet"}
              description="Create a draft to begin. Review and post it when everything is correct."
            />
          }
        />
        <Pager page={page} total={rows.length} onPage={setPage} />
      </section>
      {newKind && (
        <DocumentEditor
          key={(edit?.id ?? "new") + newKind}
          kind={newKind}
          source={source}
          record={edit}
          onClose={() => {
            setNewKind(null);
            setEdit(undefined);
            setSource(undefined);
          }}
        />
      )}
      {detail && (
        <DocumentDetail
          id={detail}
          onClose={() => setDetail("")}
          onEdit={(d) => {
            setDetail("");
            setSource(undefined);
            setEdit(d);
            setNewKind(d.kind);
          }}
          onNew={openNew}
          onOpen={setDetail}
        />
      )}
    </>
  );
}
