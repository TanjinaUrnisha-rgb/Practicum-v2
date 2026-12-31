import { describe, expect, it } from "vitest";
import { parseCSV } from "../src/shared/lib/csv";
import { priceToMinor } from "../src/shared/lib/price-display";
describe("business imports and exact price display", () => {
  it("reads quoted multiline CSV with escaped quotes and BOM", () => {
    expect(
      parseCSV('\uFEFFname,sku\r\n"Paper, \"\"linen\"\"\nbook",NB-1\r\n'),
    ).toEqual([{ name: 'Paper, "linen"\nbook', sku: "NB-1" }]);
  });
  it("rejects duplicate headers, unfinished quotes and malformed rows", () => {
    for (const input of ["sku,sku\na,b", "sku,name\na", 'sku,name\n"abc,def'])
      expect(() => parseCSV(input)).toThrow();
  });
  it("converts BDT input exactly and rejects extra precision", () => {
    expect(priceToMinor("100.01")).toBe(10001);
    expect(priceToMinor("1.001")).toBeNull();
    expect(priceToMinor("-1")).toBeNull();
  });
});
