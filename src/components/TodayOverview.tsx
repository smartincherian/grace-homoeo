import { Box, ButtonBase, Typography } from "@mui/material";
import WarningIcon from "@mui/icons-material/WarningAmberRounded";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import { useDayAppointments } from "../lib/appointments";
import { useClinicTimeZone } from "../lib/clinicQueries";
import { daysAgoLabel, ageLabel } from "../lib/dates";
import { inr } from "../lib/money";
import { useLowStock, useTodayVisits } from "../lib/todayOverview";
import { useNow } from "../lib/useNow";
import { dayStartInZone } from "../lib/zonedDates";
import { useClinicPath } from "../features/auth/useClinicPath";
import { CARD_SX, ROW_LINE, TOKENS } from "../theme/theme";
import AvatarTile from "./AvatarTile";
import TodayAppointments from "./TodayAppointments";

/** The few patient fields the overview shows (the page already has the list). */
export interface OverviewPatient {
  id: string;
  name: string;
  serialNo: number;
  dob: number | null;
  gender: string;
  place: string;
  createdAt: number;
  lastVisitAt: number | null;
}

const WARN_CARD = {
  bg: "#fff8ec",
  border: "#f6e2bd",
  title: "#6b4000",
  text: "#5a3a00",
};

function StatTile({
  label,
  value,
  sub,
  subColor = TOKENS.muted,
}: {
  label: string;
  value: string;
  sub: string;
  subColor?: string;
}) {
  return (
    <Box
      sx={{
        ...CARD_SX,
        px: 2.75,
        py: 2.5,
        display: "flex",
        flexDirection: "column",
        gap: 1,
        minWidth: 0,
      }}
    >
      <Typography sx={{ fontSize: 13, fontWeight: 600, color: TOKENS.muted }}>
        {label}
      </Typography>
      <Typography
        sx={{
          fontSize: 32,
          lineHeight: 1.1,
          fontWeight: 800,
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </Typography>
      <Typography
        noWrap
        sx={{ fontSize: 13, fontWeight: 600, color: subColor }}
      >
        {sub}
      </Typography>
    </Box>
  );
}

/**
 * Desktop "Today" dashboard above the patient list: stat tiles, today's
 * appointments, recent patients and medicines below their reorder level.
 */
export default function TodayOverview({
  clinicId,
  patients,
}: {
  clinicId: string;
  patients: OverviewPatient[];
}) {
  const cp = useClinicPath();
  const tz = useClinicTimeZone(clinicId);
  const now = useNow();
  // Appointments use the clinic zone; visits use the device day like Funds.
  const appts =
    useDayAppointments(clinicId, dayStartInZone(now, tz)).data ?? [];
  const dayStart = dayjs(now).startOf("day").valueOf();
  const dayEnd = dayjs(now).endOf("day").valueOf();
  const visits = useTodayVisits(clinicId, dayStart, dayEnd).data;
  const lowStock = useLowStock(clinicId).data ?? [];

  const arrived = appts.filter((a) => a.status === "arrived").length;
  const booked = appts.filter((a) => a.status === "booked").length;
  const newToday = patients.filter((p) => p.createdAt >= dayStart).length;
  const recent = patients
    .filter((p) => p.lastVisitAt)
    .slice()
    .sort((a, b) => (b.lastVisitAt ?? 0) - (a.lastVisitAt ?? 0))
    .slice(0, 4);

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2.25, mb: 4 }}>
      <Box
        component="section"
        aria-label="Today at a glance"
        sx={{
          display: "grid",
          gridTemplateColumns: {
            md: "repeat(2, minmax(0, 1fr))",
            lg: "repeat(4, minmax(0, 1fr))",
          },
          gap: 2.25,
        }}
      >
        <StatTile
          label="Appointments ahead"
          value={String(appts.length)}
          sub={`${arrived} waiting · ${booked} booked`}
        />
        <StatTile
          label="Visits today"
          value={visits ? String(visits.count) : "–"}
          sub={`${newToday} new patient${newToday === 1 ? "" : "s"}`}
        />
        <StatTile
          label="Collected today"
          value={visits ? inr(visits.collected) : "–"}
          sub={
            visits
              ? `Cash ${inr(visits.cash)} · UPI ${inr(visits.upi)}`
              : "Cash · UPI"
          }
          subColor={TOKENS.ok}
        />
        <StatTile
          label="Low stock"
          value={String(lowStock.length)}
          sub={lowStock.length ? "Needs reorder" : "All stocked"}
          subColor={lowStock.length ? TOKENS.warn : TOKENS.ok}
        />
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: {
            md: "1fr",
            lg: "minmax(0, 1.55fr) minmax(0, 1fr)",
          },
          gap: 2.25,
          alignItems: "start",
        }}
      >
        <TodayAppointments clinicId={clinicId} variant="list" />

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
          {recent.length > 0 && (
            <Box
              component="section"
              aria-label="Recent patients"
              sx={{ ...CARD_SX, px: 3, py: 2.75 }}
            >
              <Typography
                component="h2"
                sx={{ fontSize: 19, fontWeight: 800, pb: 1 }}
              >
                Recent patients
              </Typography>
              {recent.map((p) => (
                <ButtonBase
                  key={p.id}
                  component={Link}
                  to={cp(`/patients/${p.id}`)}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.75,
                    width: "100%",
                    textAlign: "left",
                    py: 1.25,
                    borderTop: ROW_LINE,
                    "&:hover .recent-name": { color: TOKENS.blue700 },
                  }}
                >
                  <AvatarTile name={p.name} seed={p.serialNo} size={42} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      className="recent-name"
                      noWrap
                      sx={{ fontSize: 15, fontWeight: 600 }}
                    >
                      {p.name}
                    </Typography>
                    <Typography
                      noWrap
                      sx={{ fontSize: 13, color: TOKENS.muted }}
                    >
                      {[
                        `#${p.serialNo}`,
                        [ageLabel(p.dob), p.gender[0] ?? ""]
                          .filter(Boolean)
                          .join(" "),
                        p.place,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Typography>
                  </Box>
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: TOKENS.muted,
                      flex: "none",
                    }}
                  >
                    {p.lastVisitAt ? daysAgoLabel(p.lastVisitAt) : ""}
                  </Typography>
                </ButtonBase>
              ))}
            </Box>
          )}

          {lowStock.length > 0 && (
            <Box
              component="section"
              aria-label="Low stock"
              sx={{
                bgcolor: WARN_CARD.bg,
                border: `1px solid ${WARN_CARD.border}`,
                borderRadius: "20px",
                px: 3,
                py: 2.5,
                display: "flex",
                flexDirection: "column",
                gap: 1.5,
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                <WarningIcon sx={{ fontSize: 20, color: TOKENS.warn }} />
                <Typography
                  component="h2"
                  sx={{ fontSize: 17, fontWeight: 800, color: WARN_CARD.title }}
                >
                  {lowStock.length === 1
                    ? "1 medicine below reorder level"
                    : `${lowStock.length} medicines below reorder level`}
                </Typography>
              </Box>
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 1,
                  fontSize: 14,
                  color: WARN_CARD.text,
                }}
              >
                {lowStock.slice(0, 5).map((i) => (
                  <Box
                    key={i.id}
                    sx={{
                      display: "flex",
                      justifyContent: "space-between",
                      gap: 2,
                    }}
                  >
                    <Box
                      component="span"
                      sx={{
                        minWidth: 0,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {i.name}
                    </Box>
                    <Box
                      component="span"
                      sx={{ fontWeight: 700, flex: "none" }}
                    >
                      {[i.quantity, i.unit].filter((x) => x !== "").join(" ")}
                    </Box>
                  </Box>
                ))}
              </Box>
              <Typography
                component={Link}
                to={cp("/inventory")}
                sx={{
                  fontSize: 14,
                  fontWeight: 700,
                  color: TOKENS.warn,
                  textDecoration: "none",
                  "&:hover": { textDecoration: "underline" },
                }}
              >
                {lowStock.length > 5
                  ? `See all ${lowStock.length} in inventory`
                  : "Open inventory"}
              </Typography>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}
