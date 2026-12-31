/** Existing table styling, native button semantics, safe non-submit default. */
export function Button({
  variant = "secondary",
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      className={`ss-table-button ss-table-button-${variant} ${className}`.trim()}
      {...props}
    />
  );
}
