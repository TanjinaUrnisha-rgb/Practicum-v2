export function priceToMinor(value) {
  const match = /^(?:0|[1-9]\d{0,10})(?:\.\d{1,2})?$/.exec(value.trim());
  if (!match) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}
