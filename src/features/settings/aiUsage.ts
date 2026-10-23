import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getDocs, orderBy, query, where } from "firebase/firestore";
import { z } from "zod";
import { clinicCollection } from "../../lib/clinic";
import { monthRange } from "../../lib/zonedDates";

// Written by the summarizePatient function (clinics/{id}/aiRuns); owner/superadmin read.
export const aiRunSchema = z.object({
  at: z.number(),
  ok: z.boolean().catch(false),
  reason: z.string().catch(""),
  patientId: z.string().catch(""),
  patientName: z.string().catch(""),
  byEmail: z.string().catch(""),
  byName: z.string().catch(""),
  model: z.string().catch(""),
  inputTokens: z.number().catch(0),
  outputTokens: z.number().catch(0),
  thinkingTokens: z.number().catch(0),
  costUsd: z.number().catch(0),
});
export type AiRun = z.infer<typeof aiRunSchema> & { id: string };

export interface AiUsageTotals {
  runs: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

/** Month totals; thinking tokens count as output, as Gemini bills them. */
export function totalsOf(runs: AiRun[]): AiUsageTotals {
  return runs.reduce<AiUsageTotals>(
    (t, r) => ({
      runs: t.runs + (r.ok ? 1 : 0),
      failed: t.failed + (r.ok ? 0 : 1),
      inputTokens: t.inputTokens + r.inputTokens,
      outputTokens: t.outputTokens + r.outputTokens + r.thinkingTokens,
      costUsd: t.costUsd + r.costUsd,
    }),
    { runs: 0, failed: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}

/** "$0", "$0.0007", "$1.23": tiny per-run costs keep 4 decimals. */
export function formatUsd(n: number): string {
  if (n <= 0) return "$0";
  return `$${n.toFixed(n < 0.01 ? 4 : 2)}`;
}

export async function listAiRuns(
  clinicId: string,
  month: string,
  tz: string,
): Promise<AiRun[]> {
  const { start, end } = monthRange(month, tz);
  const snap = await getDocs(
    query(
      clinicCollection("aiRuns", clinicId),
      where("at", ">=", start),
      where("at", "<=", end),
      orderBy("at", "desc"),
    ),
  );
  return snap.docs.map((d) => ({ id: d.id, ...aiRunSchema.parse(d.data()) }));
}

export function useAiRuns(
  clinicId: string | undefined,
  month: string,
  tz: string,
): UseQueryResult<AiRun[]> {
  return useQuery({
    queryKey: ["aiRuns", clinicId, month, tz],
    queryFn: () => listAiRuns(clinicId as string, month, tz),
    enabled: !!clinicId,
  });
}
