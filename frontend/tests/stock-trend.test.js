import { expect, it } from "vitest";
import { stockByDay } from "../src/features/dashboard/stock-trend";
it("assigns an early Dhaka movement to its business day across the UTC boundary", () => {
  const movements = [
    { postedAt: "2026-12-28T20:00:00.000Z", quantityDelta: 1 },
  ];
  const points = stockByDay(movements, new Date("2026-12-29T06:00:00.000Z"));
  expect(points.at(-2)).toEqual({ label: "Mon", units: 0 });
  expect(points.at(-1)).toEqual({ label: "Tue", units: 1 });
});
it("includes the final millisecond of a Dhaka day and excludes the next midnight", () => {
  const movements = [
    { postedAt: "2026-12-28T17:59:59.999Z", quantityDelta: 2 },
    { postedAt: "2026-12-28T18:00:00.000Z", quantityDelta: 3 },
  ];
  const points = stockByDay(movements, new Date("2026-12-29T06:00:00.000Z"));
  expect(points.at(-2)?.units).toBe(2);
  expect(points.at(-1)?.units).toBe(5);
});
