import { useMemo, useState } from "react";
import { Box, ButtonBase, Stack, TextField, Typography } from "@mui/material";
import dayjs from "dayjs";
import { useNavigate, useParams } from "react-router-dom";
import {
  useIncome,
  useExpenses,
  useSalaries,
  useDeleteExpense,
} from "./useFunds";
import { summarizePeriod } from "./fundsSchema";
import type { Expense } from "./fundsSchema";
import { formatDate, msToDateInput, dateInputToMs } from "../../lib/dates";
import QueryStates from "../../components/QueryStates";
import AddButton from "../../components/AddButton";
import ListCard from "../../components/ListCard";
import RowMenu from "../../components/RowMenu";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useSetPageTitle } from "../../components/PageChrome";
import { PageHeader } from "../../components/PageLayout";
import { NAVY_CARD_SX, TOKENS } from "../../theme/theme";
import { useToast } from "../../components/useToast";
import { useClinicPath } from "../auth/useClinicPath";
import { useMembership } from "../auth/AuthGuard";
import { canManageClinic } from "../../lib/access";
import { inr } from "../../lib/money";

type Period = "today" | "week" | "month" | "custom";
const PERIODS: { key: Period; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "custom", label: "Custom" },
];

/** [start, end] of a preset period, in the device zone like the rest of Funds. */
function rangeOf(p: Exclude<Period, "custom">): [number, number] {
  const now = dayjs();
  const end = now.endOf("day").valueOf();
  if (p === "today") return [now.startOf("day").valueOf(), end];
  if (p === "week") {
    // Monday-based week.
    const back = (now.day() + 6) % 7;
    return [now.subtract(back, "day").startOf("day").valueOf(), end];
  }
  return [now.startOf("month").valueOf(), now.endOf("month").valueOf()];
}

function rangeLabel(start: number, end: number): string {
  const a = dayjs(start);
  const b = dayjs(end);
  if (a.isSame(b, "day")) return a.format("D MMM YYYY");
  if (a.isSame(b, "month")) return `${a.format("D")}–${b.format("D MMM YYYY")}`;
  return `${a.format("D MMM")} – ${b.format("D MMM YYYY")}`;
}

/** Colours for the income-by-payment bar, in display order. */
const MODE_COLORS: Record<string, string> = {
  Cash: "#ffffff",
  UPI: TOKENS.blue,
  Debt: "#f0a33a",
  "No Fees": "#7c86a6",
};

export default function FundsPage() {
  const cp = useClinicPath();
  useSetPageTitle("Funds");
  const navigate = useNavigate();
  const { clinicSlug } = useParams<{ clinicSlug: string }>();
  const isOwner = canManageClinic(useMembership(), clinicSlug);
  const { showToast } = useToast();
  const [period, setPeriod] = useState<Period>("month");
  const [startMs, setStartMs] = useState(() => rangeOf("month")[0]);
  const [endMs, setEndMs] = useState(() => rangeOf("month")[1]);
  const pickPeriod = (p: Period) => {
    setPeriod(p);
    if (p !== "custom") {
      const [s0, e0] = rangeOf(p);
      setStartMs(s0);
      setEndMs(e0);
    }
  };
  const [toDelete, setToDelete] = useState<Expense | null>(null);

  const income = useIncome(startMs, endMs);
  const expenses = useExpenses(startMs, endMs);
  const salaries = useSalaries(startMs, endMs, isOwner);
  const deleteExpense = useDeleteExpense();

  const summary = useMemo(
    () =>
      summarizePeriod(
        income.data ?? [],
        expenses.data ?? [],
        salaries.data?.total ?? 0,
      ),
    [income.data, expenses.data, salaries.data],
  );
  const summaryLoading =
    income.isPending || expenses.isPending || (isOwner && salaries.isPending);
  const summaryError =
    income.isError || expenses.isError || (isOwner && salaries.isError);
  const salaryCount = salaries.data?.count ?? 0;
  const stat = (value: number) =>
    summaryError
      ? "—"
      : summaryLoading
        ? "…"
        : value < 0
          ? `−${inr(-value)}`
          : inr(value);
  const modeTotal = summary.incomeByMode.reduce((n, m) => n + m.amount, 0);
  const periodName =
    period === "today"
      ? "today"
      : period === "week"
        ? "this week"
        : period === "month"
          ? "this month"
          : "for these dates";

  const confirmDelete = () => {
    if (!toDelete) return;
    const exp = toDelete;
    setToDelete(null);
    deleteExpense.mutate(exp.id, {
      onSuccess: () => showToast("Expense deleted", "success"),
      onError: () =>
        showToast("Could not delete expense. Please try again.", "error"),
    });
  };

  return (
    <Box sx={{ position: "relative", minHeight: "60vh" }}>
      <PageHeader title="Funds" subtitle={rangeLabel(startMs, endMs)} />
      <Box
        role="group"
        aria-label="Period"
        sx={{ display: "flex", gap: 0.75, flexWrap: "wrap", mb: 2 }}
      >
        {PERIODS.map((p) => {
          const on = period === p.key;
          return (
            <ButtonBase
              key={p.key}
              aria-pressed={on}
              onClick={() => pickPeriod(p.key)}
              sx={{
                height: 40,
                px: 1.75,
                borderRadius: "99px",
                fontSize: 13,
                fontWeight: 700,
                border: `1px solid ${on ? TOKENS.navy : TOKENS.line}`,
                bgcolor: on ? TOKENS.navy : TOKENS.white,
                color: on ? TOKENS.white : TOKENS.ink,
              }}
            >
              {p.label}
            </ButtonBase>
          );
        })}
      </Box>
      {period === "custom" && (
        <Stack
          direction="row"
          spacing={1.5}
          sx={{
            mb: 2,
            maxWidth: 520,
            "& .MuiOutlinedInput-root": { bgcolor: TOKENS.white },
          }}
        >
          <TextField
            label="From"
            type="date"
            size="small"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={msToDateInput(startMs)}
            onChange={(e) =>
              e.target.value && setStartMs(dateInputToMs(e.target.value))
            }
          />
          <TextField
            label="To"
            type="date"
            size="small"
            fullWidth
            InputLabelProps={{ shrink: true }}
            value={msToDateInput(endMs)}
            onChange={(e) =>
              e.target.value &&
              setEndMs(
                dayjs(dateInputToMs(e.target.value)).endOf("day").valueOf(),
              )
            }
          />
        </Stack>
      )}

      <Box
        component="section"
        aria-label="Balance"
        sx={{
          ...NAVY_CARD_SX,
          borderRadius: "24px",
          p: { xs: 2.5, sm: 3 },
          mb: 3,
          maxWidth: 760,
          display: "flex",
          flexDirection: "column",
          gap: 2,
        }}
      >
        <Box>
          <Typography sx={{ fontSize: 13, fontWeight: 600, color: "#b8c1dc" }}>
            Balance {periodName}
          </Typography>
          <Typography
            sx={{
              fontSize: { xs: 36, sm: 42 },
              lineHeight: 1.1,
              fontWeight: 800,
              letterSpacing: "-0.02em",
              color: summary.balance < 0 ? "#ffb4a8" : TOKENS.white,
            }}
          >
            {stat(summary.balance)}
          </Typography>
        </Box>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: 1.25,
          }}
        >
          {[
            { label: "Income", value: summary.totalIncome, color: "#7fe0b4" },
            {
              label: "Expenses",
              value: summary.totalExpenses,
              color: "#ffb4a8",
            },
          ].map((t) => (
            <Box
              key={t.label}
              sx={{
                borderRadius: "16px",
                bgcolor: TOKENS.navy2,
                px: 1.75,
                py: 1.5,
              }}
            >
              <Typography
                sx={{ fontSize: 12, fontWeight: 600, color: "#b8c1dc" }}
              >
                {t.label}
              </Typography>
              <Typography
                noWrap
                sx={{ fontSize: 18, fontWeight: 800, color: t.color }}
              >
                {stat(t.value)}
              </Typography>
            </Box>
          ))}
        </Box>
        {!summaryLoading && !summaryError && modeTotal > 0 && (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <Box
              role="img"
              aria-label={`Income by payment: ${summary.incomeByMode
                .map(
                  (m) =>
                    `${m.mode} ${Math.round((m.amount / modeTotal) * 100)} percent`,
                )
                .join(", ")}`}
              sx={{
                display: "flex",
                height: 10,
                borderRadius: "99px",
                overflow: "hidden",
                gap: "2px",
              }}
            >
              {summary.incomeByMode
                .filter((m) => m.amount > 0)
                .map((m) => (
                  <Box
                    key={m.mode}
                    sx={{
                      width: `${(m.amount / modeTotal) * 100}%`,
                      bgcolor: MODE_COLORS[m.mode] ?? TOKENS.navyMuted,
                    }}
                  />
                ))}
            </Box>
            <Box
              sx={{
                display: "flex",
                flexWrap: "wrap",
                columnGap: 1.75,
                rowGap: 0.5,
                fontSize: 12,
                fontWeight: 600,
                color: "#d6dcee",
              }}
            >
              {summary.incomeByMode.map((m) => (
                <Box
                  key={m.mode}
                  component="span"
                  sx={{ display: "flex", alignItems: "center", gap: 0.75 }}
                >
                  <Box
                    component="span"
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      bgcolor: MODE_COLORS[m.mode] ?? TOKENS.navyMuted,
                    }}
                  />
                  {m.mode} {inr(m.amount)}
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>

      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          maxWidth: 760,
          mb: 1.5,
        }}
      >
        <Typography component="h2" sx={{ fontSize: 18, fontWeight: 800 }}>
          Expenses
        </Typography>
        <Typography
          sx={{ fontSize: 12, fontWeight: 700, color: "text.secondary" }}
        >
          {(expenses.data ?? []).length + (isOwner && salaryCount > 0 ? 1 : 0)}{" "}
          entries
        </Typography>
      </Box>

      <Box sx={{ maxWidth: 760 }}>
        {isOwner && salaryCount > 0 && (
          <ListCard
            primary="Salaries"
            secondary={`${salaryCount} payment${salaryCount === 1 ? "" : "s"} · from Payroll`}
            trailing={
              <Typography sx={{ color: TOKENS.danger, fontWeight: 700 }}>
                {inr(salaries.data?.total ?? 0)}
              </Typography>
            }
          />
        )}

        <QueryStates
          status={expenses.status}
          isEmpty={(expenses.data ?? []).length === 0}
          emptyMessage="No expenses in this period"
        >
          {(expenses.data ?? []).map((e) => (
            <ListCard
              key={e.id}
              onClick={() => navigate(cp(`/funds/expenses/${e.id}/edit`))}
              primary={e.category}
              secondary={`${formatDate(e.date)}${e.note ? ` · ${e.note}` : ""}`}
              trailing={
                <Typography sx={{ color: TOKENS.danger, fontWeight: 700 }}>
                  {inr(e.amount)}
                </Typography>
              }
              menu={
                <RowMenu
                  label={e.category}
                  onEdit={() => navigate(cp(`/funds/expenses/${e.id}/edit`))}
                  onDelete={() => setToDelete(e)}
                />
              }
            />
          ))}
        </QueryStates>
      </Box>

      <AddButton label="Add expense" to={cp("/funds/expenses/new")} />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete expense?"
        message={
          toDelete
            ? `Delete "${toDelete.category}" (${inr(toDelete.amount)})? This cannot be undone.`
            : ""
        }
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </Box>
  );
}
