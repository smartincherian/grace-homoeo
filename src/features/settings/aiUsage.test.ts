import { vi } from "vitest";

const getDocs = vi.hoisted(() => vi.fn());
vi.mock("firebase/firestore", () => ({
  getDocs,
  query: (...a: unknown[]) => ({ query: a }),
  where: (...a: unknown[]) => ({ where: a }),
  orderBy: (...a: unknown[]) => ({ orderBy: a }),
}));
vi.mock("../../lib/clinic", () => ({
  clinicCollection: (name: string, id: string) => ({ path: `clinics/${id}/${name}` }),
}));

import { formatUsd, listAiRuns, totalsOf, type AiRun } from "./aiUsage";
import { monthRange } from "../../lib/zonedDates";

const run = (p: Partial<AiRun>): AiRun => ({
  id: "r",
  at: 1,
  ok: true,
  reason: "",
  patientId: "p1",
  patientName: "A",
  byEmail: "o@x.com",
  byName: "Dr O",
  model: "m",
  inputTokens: 0,
  outputTokens: 0,
  thinkingTokens: 0,
  costUsd: 0,
  ...p,
});

test("totals count failures apart and bill thinking as output", () => {
  expect(
    totalsOf([
      run({ inputTokens: 1000, outputTokens: 100, thinkingTokens: 50, costUsd: 0.0007 }),
      run({ inputTokens: 500, outputTokens: 10, costUsd: 0.0002 }),
      run({ ok: false, reason: "http-404" }),
    ]),
  ).toEqual({ runs: 2, failed: 1, inputTokens: 1500, outputTokens: 160, costUsd: 0.0009 });
});

test("formats USD with more decimals for tiny amounts", () => {
  expect(formatUsd(0)).toBe("$0");
  expect(formatUsd(0.000675)).toBe("$0.0007");
  expect(formatUsd(1.234)).toBe("$1.23");
});

test("lists one month's runs in the clinic zone, newest first, filling missing fields", async () => {
  getDocs.mockResolvedValue({ docs: [{ id: "1_p1", data: () => ({ at: 5, ok: true }) }] });
  const res = await listAiRuns("c1", "2026-10", "Asia/Kolkata");
  const { start, end } = monthRange("2026-10", "Asia/Kolkata");
  expect(getDocs).toHaveBeenCalledWith({
    query: [
      { path: "clinics/c1/aiRuns" },
      { where: ["at", ">=", start] },
      { where: ["at", "<=", end] },
      { orderBy: ["at", "desc"] },
    ],
  });
  expect(res).toEqual([run({ id: "1_p1", at: 5, patientId: "", patientName: "", byEmail: "", byName: "", model: "" })]);
});
