// src/features/consultations/ConsultationHistory.tsx
import { useState } from "react";
import {
  Box,
  Button,
  Chip,
  Drawer,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import EditIcon from "@mui/icons-material/Edit";
import { Link } from "react-router-dom";
import ConsultationFields from "./ConsultationFields";
import type { Consultation } from "./consultationSchema";
import { daysAgoLabel, formatDate } from "../../lib/dates";
import dayjs from "dayjs";
import type { LsmcRow } from "./caseRecordSchema";
import LsmcSummary from "./LsmcSummary";
import { clinicFeatures, type ClinicFeatures } from "../../lib/clinicType";
import { CAPTION_SX, CARD_SX, ROW_LINE, TOKENS } from "../../theme/theme";
import { useClinicPath } from "../auth/useClinicPath";

interface Props {
  consultations: Consultation[];
  patientId: string;
  /** When given, a row click calls this instead of opening the details drawer. */
  onSelect?: (id: string) => void;
  /** The patient's LSMC rows; each visit card shows its own. */
  lsmc?: LsmcRow[];
  features?: ClinicFeatures;
}

export default function ConsultationHistory({
  consultations,
  patientId,
  onSelect,
  lsmc,
  features = clinicFeatures("homoeo"),
}: Props) {
  const cp = useClinicPath();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = consultations.find((c) => c.id === openId);

  const lsmcByVisit = new Map<string, LsmcRow[]>();
  for (const r of features.lsmc ? (lsmc ?? []) : []) {
    lsmcByVisit.set(r.consultationId, [
      ...(lsmcByVisit.get(r.consultationId) ?? []),
      r,
    ]);
  }
  const select = (id: string) => (onSelect ? onSelect(id) : setOpenId(id));

  return (
    <>
      <Box
        component="ul"
        sx={{
          ...CARD_SX,
          listStyle: "none",
          m: 0,
          px: { xs: 1, sm: 1.5 },
          py: 0.5,
        }}
      >
        {consultations.map((c, i) => {
          const latest = i === 0;
          return (
            <Box
              component="li"
              key={c.id}
              sx={{ borderTop: i ? ROW_LINE : "none" }}
            >
              <Box
                role="button"
                tabIndex={0}
                onClick={() => select(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    select(c.id);
                  }
                }}
                sx={{
                  px: { xs: 1, sm: 1.5 },
                  py: 2.25,
                  my: 0.5,
                  borderRadius: "14px",
                  display: "grid",
                  gridTemplateColumns: { xs: "52px 1fr", sm: "76px 1fr" },
                  gap: { xs: 1.5, sm: 2.25 },
                  cursor: "pointer",
                  transition: "background-color .15s",
                  "&:hover": { bgcolor: TOKENS.ground },
                  "&:focus-visible": {
                    outline: `2px solid ${TOKENS.blue}`,
                    outlineOffset: 2,
                  },
                }}
              >
                <Box>
                  <Typography
                    sx={{
                      fontSize: { xs: 22, sm: 26 },
                      fontWeight: 800,
                      lineHeight: 1.1,
                      color: latest ? TOKENS.blue700 : TOKENS.ink,
                    }}
                  >
                    {dayjs(c.date).format("D")}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "text.secondary",
                    }}
                  >
                    {dayjs(c.date).format("MMM YYYY")}
                  </Typography>
                </Box>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 1.25,
                    minWidth: 0,
                  }}
                >
                  <Box
                    sx={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      gap: 1.25,
                      flexWrap: "wrap",
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: { xs: 15, sm: 16 },
                        lineHeight: 1.45,
                        fontWeight: 700,
                        whiteSpace: "pre-wrap",
                        minWidth: 0,
                        color: c.complaint ? "text.primary" : "text.disabled",
                      }}
                    >
                      {c.complaint || "No complaint recorded"}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "text.secondary",
                        flex: "none",
                      }}
                    >
                      {daysAgoLabel(c.date)}
                    </Typography>
                  </Box>
                  {c.diagnosis && (
                    <Box>
                      <Typography sx={CAPTION_SX}>Diagnosis</Typography>
                      <Typography sx={{ fontSize: 14 }}>
                        {c.diagnosis}
                      </Typography>
                    </Box>
                  )}
                  <LsmcSummary rows={lsmcByVisit.get(c.id) ?? []} />
                  {c.remedy && (
                    <Box
                      sx={{
                        alignSelf: "flex-start",
                        px: 1.5,
                        py: 1,
                        borderRadius: "12px",
                        bgcolor: TOKENS.blue50,
                      }}
                    >
                      <Typography
                        sx={{
                          fontWeight: 700,
                          fontSize: 14,
                          color: TOKENS.blue700,
                          whiteSpace: "pre-wrap",
                        }}
                      >
                        {c.remedy}
                      </Typography>
                    </Box>
                  )}
                </Box>
              </Box>
            </Box>
          );
        })}
      </Box>

      <Drawer
        anchor="right"
        open={!!open}
        onClose={() => setOpenId(null)}
        // Above the fixed AppBar (zIndex.drawer + 1), which otherwise hides the header.
        sx={{ zIndex: (t) => t.zIndex.modal }}
        PaperProps={{ sx: { width: { xs: "100%", sm: 440 } } }}
      >
        {open && (
          <Box role="dialog" aria-label="Consultation details">
            <Stack
              direction="row"
              justifyContent="space-between"
              alignItems="flex-start"
              sx={{
                position: "sticky",
                top: 0,
                zIndex: 1,
                bgcolor: "background.paper",
                borderBottom: 1,
                borderColor: "divider",
                p: 2,
              }}
            >
              <Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography variant="h6">{formatDate(open.date)}</Typography>
                  <Chip
                    label={daysAgoLabel(open.date)}
                    size="small"
                    sx={{ bgcolor: "primary.light", color: "primary.dark" }}
                  />
                </Stack>
              </Box>
              <IconButton aria-label="Close" onClick={() => setOpenId(null)}>
                <CloseIcon />
              </IconButton>
            </Stack>
            <Box sx={{ p: 2 }}>
              <ConsultationFields c={open} features={features} />
              <Stack direction="row" spacing={1} sx={{ mt: 3 }}>
                <Button
                  variant="contained"
                  component={Link}
                  to={cp(`/patients/${patientId}/consultations/${open.id}`)}
                >
                  Open
                </Button>
                <Button
                  startIcon={<EditIcon />}
                  variant="outlined"
                  component={Link}
                  to={cp(
                    `/patients/${patientId}/consultations/${open.id}/edit`,
                  )}
                >
                  Edit
                </Button>
              </Stack>
            </Box>
          </Box>
        )}
      </Drawer>
    </>
  );
}
