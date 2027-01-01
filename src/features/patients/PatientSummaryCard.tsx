import {
  Box,
  Button,
  CircularProgress,
  Link as MuiLink,
  List,
  ListItem,
  Typography,
} from "@mui/material";
import dayjs from "dayjs";
import { Link, useParams } from "react-router-dom";
import { useToast } from "../../components/useToast";
import { canManageClinic } from "../../lib/access";
import {
  aiErrorMessage,
  usePatientSummary,
  useAiStatus,
  useSummarizePatient,
} from "../../lib/aiSummary";
import { useClinic } from "../../lib/clinicQueries";
import { clinicStatus } from "../../lib/subscription";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesomeOutlined";
import { NAVY_CARD_SX, TOKENS } from "../../theme/theme";
import { useMembership } from "../auth/AuthGuard";

export default function PatientSummaryCard({
  patientId,
  latestVisitAt,
}: {
  patientId: string;
  latestVisitAt: number | null;
}) {
  const { clinicSlug } = useParams<{ clinicSlug: string }>();
  const { showToast } = useToast();
  const membership = useMembership();
  const isOwner = canManageClinic(membership, clinicSlug);
  const clinic = useClinic(clinicSlug).data;
  const expired =
    !!clinic &&
    !membership?.superadmin &&
    clinicStatus(clinic, Date.now()).kind === "expired";
  const aiStatus = useAiStatus(clinicSlug);
  const configured = !!aiStatus.data?.configured;
  const summaryQuery = usePatientSummary(clinicSlug, patientId);
  const summary = summaryQuery.data ?? null;
  const loading = aiStatus.isLoading || summaryQuery.isLoading;
  const summarize = useSummarizePatient(clinicSlug as string, patientId);

  const run = () =>
    summarize.mutate(undefined, {
      onError: (err) => showToast(aiErrorMessage(err), "error"),
    });
  const pending = summarize.isPending;
  const stale =
    !!summary &&
    latestVisitAt !== null &&
    latestVisitAt > (summary.lastConsultationAt ?? 0);

  const button = (label: string) => (
    <Button
      variant="outlined"
      size="small"
      onClick={run}
      disabled={pending || expired}
      startIcon={
        pending ? <CircularProgress size={14} color="inherit" /> : undefined
      }
      sx={{
        minHeight: 34,
        px: 1.5,
        borderRadius: "10px",
        fontSize: 13,
        bgcolor: "transparent",
        color: TOKENS.white,
        borderColor: "#3a4468",
        "&:hover": { bgcolor: TOKENS.navy2, borderColor: "#4a5580" },
        "&.Mui-disabled": { color: TOKENS.navyMuted, borderColor: "#2a3354" },
      }}
    >
      {pending ? `${label}…` : label}
    </Button>
  );

  return (
    <Box
      component="section"
      aria-label="Summary"
      sx={{ ...NAVY_CARD_SX, px: { xs: 2.25, sm: 3 }, py: 2.75 }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          mb: summary || !configured || aiStatus.isError ? 1.25 : 0,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
          <AutoAwesomeIcon aria-hidden sx={{ fontSize: 20 }} />
          <Typography component="h2" sx={{ fontSize: 17, fontWeight: 800 }}>
            Summary
          </Typography>
        </Box>
        {!loading && configured && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {expired && (
              <Typography sx={{ fontSize: 12, color: TOKENS.navyMuted }}>
                The clinic's trial has ended.
              </Typography>
            )}
            {summary ? button("Re-run") : button("Summarize")}
          </Box>
        )}
      </Box>

      {summary && (
        <>
          <List
            sx={{ listStyle: "disc", pl: 2.5, py: 0, color: "#d6dcee" }}
            aria-label="Summary points"
          >
            {summary.bullets.map((b, i) => (
              <ListItem
                key={i}
                sx={{
                  display: "list-item",
                  p: 0,
                  py: 0.375,
                  fontSize: 14,
                  lineHeight: 1.6,
                }}
              >
                {b}
              </ListItem>
            ))}
          </List>
          <Typography sx={{ fontSize: 12, color: TOKENS.navyMuted, mt: 1.5 }}>
            {`Generated ${dayjs(summary.generatedAt).format("D MMM YYYY, HH:mm")} by ${summary.generatedByName}`}
          </Typography>
          {stale && (
            <Typography
              sx={{ fontSize: 12, fontWeight: 600, mt: 0.5, color: "#ffd48a" }}
            >
              New visits since this summary. Re-run to include them.
            </Typography>
          )}
          <Typography sx={{ fontSize: 12, color: TOKENS.navyMuted, mt: 0.5 }}>
            AI-generated from the record. Check before relying on it.
          </Typography>
        </>
      )}

      {aiStatus.isError && (
        <Typography sx={{ fontSize: 14, color: TOKENS.navyText }}>
          Couldn't load AI summary settings.
        </Typography>
      )}

      {!loading && !configured && !aiStatus.isError && (
        <Typography
          sx={{ fontSize: 14, color: TOKENS.navyText, mt: summary ? 1.25 : 0 }}
        >
          AI summary is off. The clinic owner can add a Gemini key in{" "}
          {isOwner ? (
            <MuiLink
              component={Link}
              to={`/${clinicSlug}/settings`}
              sx={{ color: TOKENS.white, fontWeight: 700 }}
            >
              Settings
            </MuiLink>
          ) : (
            "Settings"
          )}
          .
        </Typography>
      )}
    </Box>
  );
}
