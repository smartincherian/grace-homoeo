import { describe, expect, it, vi } from "vitest";

vi.mock("./firebase", () => ({ db: {} }));

import { lowStockOf, summarizeVisits } from "./todayOverview";

describe("summarizeVisits", () => {
  it("counts every visit but only Cash and UPI as collected", () => {
    expect(
      summarizeVisits([
        { amount: 350, paymentMode: "Cash" },
        { amount: 500, paymentMode: "UPI" },
        { amount: 300, paymentMode: "Debt" },
        { amount: 0, paymentMode: "No Fees" },
        { paymentMode: "Cash" },
      ]),
    ).toEqual({ count: 5, cash: 350, upi: 500, collected: 850 });
  });

  it("is all zeros for no visits", () => {
    expect(summarizeVisits([])).toEqual({
      count: 0,
      cash: 0,
      upi: 0,
      collected: 0,
    });
  });
});

describe("lowStockOf", () => {
  it("keeps items at or below reorder level, lowest first", () => {
    const row = (id: string, quantity: number, reorderLevel: number) => ({
      id,
      name: id,
      quantity,
      unit: "bottles",
      reorderLevel,
    });
    expect(
      lowStockOf([row("a", 5, 2), row("b", 2, 2), row("c", 0, 3)]).map(
        (i) => i.id,
      ),
    ).toEqual(["c", "b"]);
  });
});
