import { useState } from "react";
import { Box, Button, Chip, Link, TextField, Typography } from "@mui/material";
import { Link as RouterLink, useNavigate, useParams } from "react-router-dom";
import QueryStates from "../../components/QueryStates";
import ListCard from "../../components/ListCard";
import { useSetPageTitle } from "../../components/PageChrome";
import { PageHeader } from "../../components/PageLayout";
import { useClinicTimeZone } from "../../lib/clinicQueries";
import {
  formatMonth,
  formatZonedDate,
  formatZonedTime,
  monthKeyOf,
} from "../../lib/zonedDates";
import { CARD_SX, TOKENS } from "../../theme/theme";
import { formatUsd, totalsOf, useAiRuns } from "./aiUsage";

const num = (n: number) => n.toLocaleString("en-IN");

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Box sx={{ ...CARD_SX, p: 2 }}>
      <Typography sx={{ fontSize: 13, color: TOKENS.muted }}>{label}</Typography>
      <Typography sx={{ fontSize: 22, fontWeight: 700 }}>{value}</Typography>
    </Box>
  );
}

export default function AiUsagePage() {
  useSetPageTitle("AI usage");
  const { clinicSlug = "" } = useParams();
  const navigate = useNavigate();
  const tz = useClinicTimeZone(clinicSlug);
  const [month, setMonth] = useState(() => monthKeyOf(Date.now(), tz));
  const runs = useAiRuns(clinicSlug, month, tz);
  const list = runs.data ?? [];
  const t = totalsOf(list);

  return (
    <Box>
      <PageHeader
        title="AI usage"
        subtitle={formatMonth(month)}
        actions={
          <>
            <TextField
              type="month"
              size="small"
              label="Month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              InputLabelProps={{ shrink: true }}
            />
            <Button component={RouterLink} to={`/${clinicSlug}/settings`}>
              Back to Settings
            </Button>
          </>
        }
      />
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" },
          gap: 1.5,
          mb: 1.5,
        }}
      >
        <Stat label="Summaries" value={num(t.runs)} />
        <Stat label="Failed" value={num(t.failed)} />
        <Stat
          label="Tokens in / out"
          value={`${num(t.inputTokens)} / ${num(t.outputTokens)}`}
        />
        <Stat label="Estimated cost" value={formatUsd(t.costUsd)} />
      </Box>
      <Typography sx={{ fontSize: 13, color: TOKENS.muted, mb: 2 }}>
        Estimated at Gemini paid-tier prices ($0.30 per million input tokens,
        $2.50 per million output tokens). A free-tier key is not charged. Your
        actual bill, quota and balance are in{" "}
        <Link
          href="https://aistudio.google.com/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Google AI Studio
        </Link>
        .
      </Typography>
      <QueryStates
        status={runs.status}
        isEmpty={list.length === 0}
        emptyMessage="No AI summaries this month"
      >
        {list.map((r) => (
          <ListCard
            key={r.id}
            edgeColor={r.ok ? undefined : TOKENS.danger}
            primary={r.patientName || "Patient"}
            onClick={
              r.patientId
                ? () => navigate(`/${clinicSlug}/patients/${r.patientId}`)
                : undefined
            }
            secondary={
              <Typography component="span" sx={{ fontSize: 13 }}>
                {formatZonedDate(r.at, tz)}, {formatZonedTime(r.at, tz)} · by{" "}
                {r.byName || r.byEmail}
                {r.ok &&
                  ` · ${num(r.inputTokens)} in / ${num(r.outputTokens + r.thinkingTokens)} out tokens`}
              </Typography>
            }
            trailing={
              r.ok ? (
                <Typography sx={{ fontWeight: 700 }}>
                  {formatUsd(r.costUsd)}
                </Typography>
              ) : (
                <Chip
                  size="small"
                  color="error"
                  label={r.reason ? `Failed · ${r.reason}` : "Failed"}
                />
              )
            }
          />
        ))}
      </QueryStates>
    </Box>
  );
}
