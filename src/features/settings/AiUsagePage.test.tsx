import { vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AiRun } from "./aiUsage";

const runs = vi.hoisted(() => ({ data: [] as AiRun[], status: "success" }));
vi.mock("./aiUsage", async (orig) => ({
  ...(await orig<typeof import("./aiUsage")>()),
  useAiRuns: () => runs,
}));
vi.mock("../../lib/clinicQueries", () => ({
  useClinicTimeZone: () => "Asia/Kolkata",
}));

import AiUsagePage from "./AiUsagePage";
import { PageChromeProvider } from "../../components/PageChrome";

const base: AiRun = {
  id: "1_p1",
  at: Date.UTC(2026, 9, 23, 13, 46),
  ok: true,
  reason: "",
  patientId: "p1",
  patientName: "Jane Roe",
  byEmail: "o@x.com",
  byName: "Dr O",
  model: "gemini-3.5-flash-lite",
  inputTokens: 1000,
  outputTokens: 100,
  thinkingTokens: 50,
  costUsd: 0.000675,
};

const renderPage = () =>
  render(
    <PageChromeProvider>
      <MemoryRouter initialEntries={["/c1/settings/ai-usage"]}>
        <Routes>
          <Route path="/:clinicSlug/settings/ai-usage" element={<AiUsagePage />} />
          <Route path="/:clinicSlug/patients/:patientId" element={<p>patient page</p>} />
        </Routes>
      </MemoryRouter>
    </PageChromeProvider>,
  );

test("shows month totals and each run", () => {
  runs.data = [base, { ...base, id: "2_p2", ok: false, reason: "http-404", patientName: "Bob", costUsd: 0, inputTokens: 0, outputTokens: 0, thinkingTokens: 0 }];
  renderPage();
  expect(screen.getByText("Summaries").nextSibling).toHaveTextContent("1");
  expect(screen.getByText("Failed").nextSibling).toHaveTextContent("1");
  expect(screen.getByText("1,000 / 150")).toBeInTheDocument();
  expect(screen.getAllByText("$0.0007")).toHaveLength(2);
  expect(screen.getByText(/23 Oct 2026, 7:16 PM · by Dr O · 1,000 in \/ 150 out tokens/)).toBeInTheDocument();
  expect(screen.getByText("Failed · http-404")).toBeInTheDocument();
});

test("opens the patient from a run", async () => {
  runs.data = [base];
  renderPage();
  await userEvent.click(screen.getByText("Jane Roe"));
  expect(screen.getByText("patient page")).toBeInTheDocument();
});

test("shows an empty state", () => {
  runs.data = [];
  renderPage();
  expect(screen.getByText("No AI summaries this month")).toBeInTheDocument();
});
