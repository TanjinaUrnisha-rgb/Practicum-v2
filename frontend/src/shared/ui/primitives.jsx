import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useState,
} from "react";
import { response } from "../http/client";
import { Icon } from "./icon";
export { Icon };
function badgeTone(value) {
  if (["active", "posted", "issued", "received", "paid"].includes(value)) {
    return "success";
  }
  if (
    ["confirmed", "partially_received", "submitted", "low stock"].includes(
      value,
    )
  ) {
    return "warning";
  }
  if (["cancelled", "suspended", "out of stock"].includes(value)) {
    return "danger";
  }
  return "neutral";
}
export function Badge({ value }) {
  return (
    <span className={"badge " + badgeTone(value)}>
      <span />
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function Field({ label, children, hint }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {isValidElement(children)
        ? cloneElement(children, {
            id,
            ...(hint ? { "aria-describedby": id + "-hint" } : {}),
          })
        : children}
      {hint && <small id={id + "-hint"}>{hint}</small>}
    </div>
  );
}
export function Empty({
  title = "Nothing here yet",
  description = "Create your first record to get started.",
  action,
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name="box" size={30} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function ProductArt({ sku, imageId }) {
  const [image, setImage] = useState("");
  useEffect(() => {
    setImage("");
    if (!imageId) return;
    let active = true;
    let objectUrl;
    async function loadImage() {
      try {
        const result = await response("/images/" + imageId);
        if (!result.ok || !active) return;
        const imageBlob = await result.blob();
        if (!active) return;
        objectUrl = URL.createObjectURL(imageBlob);
        setImage(objectUrl);
      } catch {
        // Keep the placeholder when the image is unavailable.
      }
    }
    void loadImage();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);
  return (
    <div className={"product-art art-" + (sku.charCodeAt(0) % 5)}>
      {image ? <img src={image} alt="" /> : <Icon name="box" size={25} />}
    </div>
  );
}
export function Table({ rows, columns, label, empty }) {
  return rows.length ? (
    <div className="table-scroll">
      <table>
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            {columns.map((column, columnIndex) => (
              <th key={columnIndex} className={column.className}>
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {columns.map((column, columnIndex) => (
                <td key={columnIndex} className={column.className}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    (empty ?? <Empty />)
  );
}
export function Pager({ page, total, pageSize = 10, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="pager">
      <span>
        {total
          ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total} records`
          : "0 records"}
      </span>
      <div>
        <button
          className="btn small"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Previous
        </button>
        <span>
          {page} / {pages}
        </span>
        <button
          className="btn small"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
export function date(value) {
  return new Intl.DateTimeFormat("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Dhaka",
  }).format(new Date(value));
}
export function money(value) {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat("en-BD", {
        style: "currency",
        currency: "BDT",
        minimumFractionDigits: 2,
      }).format(value / 100);
}
export const integer = (value) => new Intl.NumberFormat("en-BD").format(value);
