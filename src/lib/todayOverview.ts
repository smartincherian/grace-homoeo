import { useQuery } from "@tanstack/react-query";
import { getDocs, query, where, type DocumentData } from "firebase/firestore";
import { clinicCollection } from "./clinic";

// Read-only queries for the Patients page's "Today" overview. They live here
// (not in the consultations / inventory features) to keep feature boundaries:
// like Funds, the overview owns the small reads it needs.

export interface TodayVisits {
  count: number;
  cash: number;
  upi: number;
  /** Cash + UPI: money actually received (Debt / No Fees excluded). */
  collected: number;
}

export interface LowStockItem {
  id: string;
  name: string;
  quantity: number;
  unit: string;
}

/** Pure: today's consultations reduced to a visit count and money received. */
export function summarizeVisits(
  rows: { amount?: number; paymentMode?: string }[],
): TodayVisits {
  let cash = 0;
  let upi = 0;
  for (const r of rows) {
    const amount = typeof r.amount === "number" ? r.amount : 0;
    if (r.paymentMode === "Cash") cash += amount;
    else if (r.paymentMode === "UPI") upi += amount;
  }
  return { count: rows.length, cash, upi, collected: cash + upi };
}

/** Pure: items at or below their reorder level, lowest stock first. */
export function lowStockOf(
  rows: {
    id: string;
    name: string;
    quantity: number;
    unit: string;
    reorderLevel: number;
  }[],
): LowStockItem[] {
  return rows
    .filter((r) => r.quantity <= r.reorderLevel)
    .sort((a, b) => a.quantity - b.quantity)
    .map(({ id, name, quantity, unit }) => ({ id, name, quantity, unit }));
}

async function listTodayVisits(
  startMs: number,
  endMs: number,
): Promise<TodayVisits> {
  const snap = await getDocs(
    query(
      clinicCollection("consultations"),
      where("date", ">=", startMs),
      where("date", "<=", endMs),
    ),
  );
  return summarizeVisits(snap.docs.map((d) => d.data() as DocumentData));
}

async function listLowStock(): Promise<LowStockItem[]> {
  const snap = await getDocs(clinicCollection("inventory"));
  return lowStockOf(
    snap.docs.map((d) => {
      const x = d.data() as DocumentData;
      return {
        id: d.id,
        name: x.name ?? "",
        quantity: x.quantity ?? 0,
        unit: x.unit ?? "",
        reorderLevel: x.reorderLevel ?? 0,
      };
    }),
  );
}

export function useTodayVisits(
  clinicId: string,
  startMs: number,
  endMs: number,
) {
  return useQuery({
    queryKey: ["today", "visits", clinicId, startMs],
    queryFn: () => listTodayVisits(startMs, endMs),
    enabled: !!clinicId,
    // Visits and stock change on other pages; refresh whenever shown.
    staleTime: 0,
  });
}

export function useLowStock(clinicId: string) {
  return useQuery({
    queryKey: ["today", "lowStock", clinicId],
    queryFn: listLowStock,
    enabled: !!clinicId,
    staleTime: 0,
  });
}
