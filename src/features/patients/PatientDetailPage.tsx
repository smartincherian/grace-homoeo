// src/features/patients/PatientDetailPage.tsx
import {
  Box,
  Button,
  ButtonBase,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import dayjs from "dayjs";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useDeletePatient, usePatient } from "./usePatients";
import { useConsultations } from "../consultations/useConsultations";
import ConsultationHistory from "../consultations/ConsultationHistory";
import GeneralsLatest from "../consultations/GeneralsLatest";
import { hasShownGenerals } from "../consultations/generalsFields";
import { useClinicFeatures } from "../../lib/useClinicFeatures";
import {
  usePatientGenerals,
  usePatientLsmc,
} from "../consultations/useCaseRecord";
import PatientSummaryCard from "./PatientSummaryCard";
import { latestVisitAt } from "./latestVisitAt";
import QueryStates from "../../components/QueryStates";
import AvatarTile from "../../components/AvatarTile";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useToast } from "../../components/useToast";
import { useSetPageTitle } from "../../components/PageChrome";
import { ageLabel, daysAgoLabel, formatDate } from "../../lib/dates";
import {
  CAPTION_SX,
  CARD_SX,
  PILL_SX,
  ROW_LINE,
  TOKENS,
} from "../../theme/theme";
import { useClinicPath } from "../auth/useClinicPath";

export default function PatientDetailPage() {
  const cp = useClinicPath();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: patient } = usePatient(id);
  const { status, data: consultations } = useConsultations(id);
  useSetPageTitle(patient?.name ?? "Patient");
  // useConsultations returns newest first.
  const visits = consultations ?? [];
  const latest = visits[0];
  const { data: generalsList } = usePatientGenerals(id);
  const { data: lsmc } = usePatientLsmc(id);
  const features = useClinicFeatures();
  const showGenerals = (generalsList ?? []).some((g) =>
    hasShownGenerals(g, features.homoeoGenerals),
  );
  const openVisit = (cid: string) =>
    navigate(cp(`/patients/${id}/consultations/${cid}`));
  const course = visits.filter((v) => v.remedy);
  const deletePatient = useDeletePatient();
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("sm"));
  const { showToast } = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const removePatient = () => {
    if (!id) return;
    setConfirmDelete(false);
    deletePatient.mutate(id, {
      onSuccess: () => {
        showToast("Patient deleted", "success");
        navigate(cp("/patients"), { replace: true });
      },
      onError: () =>
        showToast("Could not delete patient. Please try again.", "error"),
    });
  };

  if (!patient) {
    return (
      <Typography color="text.secondary" sx={{ py: 6, textAlign: "center" }}>
        Loading patient…
      </Typography>
    );
  }

  const meta = [
    [ageLabel(patient.dob, " yrs"), patient.gender].filter(Boolean).join(" · "),
    patient.place,
    patient.phone,
  ].filter(Boolean);

  const lastVisit = (
    <Box sx={{ ...CARD_SX, px: { xs: 2.25, sm: 3 }, py: 2.5 }}>
      <Typography sx={CAPTION_SX}>Last consultation</Typography>
      <Box
        sx={{
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 1.5,
          mt: 0.5,
        }}
      >
        <Typography sx={{ fontSize: 24, fontWeight: 800 }}>
          {latest ? formatDate(latest.date) : "—"}
        </Typography>
        <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
          {latest ? daysAgoLabel(latest.date) : "No visits yet"}
        </Typography>
      </Box>
      {course.length > 0 && (
        <Box sx={{ mt: 2, display: { xs: "none", md: "block" } }}>
          <Typography sx={{ ...CAPTION_SX, mb: 0.5 }}>Remedy course</Typography>
          {course.map((v, i) => (
            <ButtonBase
              key={v.id}
              onClick={() => openVisit(v.id)}
              sx={{
                width: "100%",
                display: "flex",
                alignItems: "flex-start",
                gap: 1.5,
                py: 1,
                borderTop: i ? ROW_LINE : "none",
                textAlign: "left",
                fontSize: 14,
              }}
            >
              <Box
                sx={{
                  width: 8,
                  height: 8,
                  mt: 0.75,
                  flex: "none",
                  borderRadius: "50%",
                  bgcolor: i === 0 ? TOKENS.blue : "#c3c9d8",
                }}
              />
              <Typography
                sx={{
                  fontWeight: 600,
                  fontSize: 14,
                  whiteSpace: "pre-wrap",
                  flex: 1,
                }}
              >
                {v.remedy}
              </Typography>
              <Typography
                sx={{ fontSize: 12, color: "text.secondary", flex: "none" }}
              >
                {dayjs(v.date).format("D MMM")}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
      )}
    </Box>
  );

  const generals = showGenerals && (
    <Box
      component="section"
      aria-label={features.generalsTitle}
      sx={{ ...CARD_SX, px: { xs: 2.25, sm: 3 }, py: 2.5 }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          flexWrap: "wrap",
          mb: 0.5,
        }}
      >
        <Typography component="h2" sx={{ fontSize: 17, fontWeight: 800 }}>
          {features.generalsTitle}
        </Typography>
        <Button
          component={Link}
          to={cp(`/patients/${id}/generals`)}
          size="small"
          sx={{
            minHeight: 30,
            borderRadius: "99px",
            px: 1.5,
            fontSize: 12,
            color: TOKENS.blue700,
            bgcolor: TOKENS.blue50,
            "&:hover": { bgcolor: TOKENS.blue100 },
          }}
        >
          View past history
        </Button>
      </Box>
      <Typography sx={{ fontSize: 13, color: "text.secondary", mb: 1.75 }}>
        Last updated{" "}
        <Box component="span" sx={{ fontWeight: 700, color: "text.primary" }}>
          {formatDate((generalsList ?? [])[0].date)}
        </Box>
      </Typography>
      <GeneralsLatest list={generalsList ?? []} features={features} />
    </Box>
  );

  return (
    <Box>
      <Box
        component="header"
        sx={{
          ...CARD_SX,
          borderRadius: "24px",
          px: { xs: 2.25, sm: 3.5 },
          py: { xs: 2.25, sm: 3.25 },
          mb: 2.25,
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: { xs: 1.75, sm: 2.75 },
        }}
      >
        <AvatarTile
          name={patient.name}
          seed={patient.serialNo}
          size={wide ? 76 : 56}
        />
        <Box
          sx={{
            minWidth: 0,
            flex: { xs: "1 1 0", sm: "1 1 280px" },
            display: "flex",
            flexDirection: "column",
            gap: 1,
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 1.25,
            }}
          >
            <Typography variant="h1" sx={{ fontSize: { xs: 24, sm: 30 } }}>
              {patient.name}
            </Typography>
            <Box
              component="span"
              sx={{
                ...PILL_SX,
                fontSize: 13,
                fontWeight: 700,
                bgcolor: TOKENS.chip,
                color: TOKENS.ink2,
              }}
            >
              #{patient.serialNo}
            </Box>
          </Box>
          <Box
            sx={{
              display: "flex",
              flexWrap: "wrap",
              columnGap: 2.75,
              rowGap: 0.5,
              fontSize: 14,
              color: "text.secondary",
            }}
          >
            {meta.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </Box>
        </Box>
        <Box
          sx={{
            display: "flex",
            gap: 1.25,
            flexWrap: "wrap",
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <Button
            variant="outlined"
            component={Link}
            to={cp(`/patients/${id}/edit`)}
            sx={{ height: 46, flex: { xs: 1, sm: "none" } }}
          >
            Edit
          </Button>
          <Button
            variant="outlined"
            color="error"
            disabled={deletePatient.isPending}
            onClick={() => setConfirmDelete(true)}
            sx={{
              height: 46,
              color: TOKENS.danger,
              flex: { xs: 1, sm: "none" },
            }}
          >
            Delete
          </Button>
          <Button
            variant="contained"
            component={Link}
            to={cp(`/patients/${id}/consultations/new`)}
            startIcon={<AddIcon />}
            sx={{
              height: 46,
              fontSize: 15,
              whiteSpace: "nowrap",
              // Phone: the main action gets its own full-width row, first.
              flex: { xs: "1 1 100%", sm: "none" },
              order: { xs: -1, sm: 0 },
            }}
          >
            New consultation
          </Button>
        </Box>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            xs: "1fr",
            md: "minmax(0, 1fr) minmax(0, 1.6fr)",
          },
          gap: 2.25,
          alignItems: "start",
        }}
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2.25,
            minWidth: 0,
          }}
        >
          <PatientSummaryCard
            patientId={id ?? ""}
            latestVisitAt={latestVisitAt(visits)}
          />
          {lastVisit}
          {generals}
        </Box>

        <Box
          component="section"
          aria-label="Consultations"
          sx={{ minWidth: 0 }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 2,
              mb: 1.5,
            }}
          >
            <Typography component="h2" sx={{ fontSize: 19, fontWeight: 800 }}>
              Consultation history
            </Typography>
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
              {`${visits.length} visit${visits.length === 1 ? "" : "s"} · newest first`}
            </Typography>
          </Box>
          <QueryStates
            status={status}
            isEmpty={visits.length === 0}
            emptyMessage="No consultations yet"
          >
            <ConsultationHistory
              consultations={visits}
              patientId={id ?? ""}
              lsmc={lsmc ?? []}
              features={features}
              onSelect={openVisit}
            />
          </QueryStates>
        </Box>
      </Box>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete patient?"
        message={`Delete "${patient.name}" (#${patient.serialNo})${
          visits.length
            ? ` and all ${visits.length} consultation${visits.length === 1 ? "" : "s"}, including their fees in Funds`
            : ""
        }? This cannot be undone.`}
        onConfirm={removePatient}
        onClose={() => setConfirmDelete(false)}
      />
    </Box>
  );
}
