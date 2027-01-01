import { Box, ButtonBase, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import {
  useDayAppointments,
  type Appointment,
  type AppointmentStatus,
} from "../lib/appointments";
import { useClinicTimeZone } from "../lib/clinicQueries";
import { useNow } from "../lib/useNow";
import { dayStartInZone, formatZonedTime } from "../lib/zonedDates";
import { useClinicPath } from "../features/auth/useClinicPath";
import { CARD_SX, ROW_LINE, TOKENS } from "../theme/theme";

const STATUS_LABEL: Record<AppointmentStatus, string> = {
  booked: "Booked",
  arrived: "Arrived",
  done: "Done",
};

/** Status chip colours: booked grey, arrived accent, done green. */
const CHIP: Record<AppointmentStatus, { bg: string; fg: string }> = {
  booked: { bg: TOKENS.chip, fg: TOKENS.ink2 },
  arrived: { bg: TOKENS.blue100, fg: TOKENS.blue700 },
  done: { bg: TOKENS.okBg, fg: TOKENS.ok },
};

/** Strip card colours: the patient who is here stands out. */
const CARD: Record<
  AppointmentStatus,
  { bg: string; fg: string; border: string }
> = {
  arrived: { bg: TOKENS.blue, fg: TOKENS.white, border: TOKENS.blue },
  booked: { bg: TOKENS.white, fg: TOKENS.ink, border: TOKENS.line },
  done: { bg: TOKENS.okBg, fg: TOKENS.ok, border: TOKENS.okBg },
};

const metaOf = (a: Appointment) =>
  [
    a.serialNo ? `#${a.serialNo}` : a.phone,
    a.note || (a.patientId ? "" : "New"),
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Today's remaining appointments. `strip` (phone): a row of cards that
 * renders nothing when there are none. `list` (desktop dashboard): a card
 * that says so when the day is clear.
 */
export default function TodayAppointments({
  clinicId,
  variant = "strip",
}: {
  clinicId: string;
  variant?: "strip" | "list";
}) {
  const cp = useClinicPath();
  const tz = useClinicTimeZone(clinicId);
  // Minute tick so "today" rolls over at midnight without a remount.
  const now = useNow();
  const dayStart = dayStartInZone(now, tz);
  const { status, data } = useDayAppointments(clinicId, dayStart);
  const list = status === "success" ? (data ?? []) : [];
  const bookingsHref = cp("/bookings");
  const label = (a: Appointment) =>
    `${formatZonedTime(a.start, tz)} · ${a.patientName} · ${STATUS_LABEL[a.status]}`;

  if (variant === "list") {
    const arrived = list.filter((a) => a.status === "arrived").length;
    return (
      <Box
        component="section"
        aria-label="Today's appointments"
        sx={{ ...CARD_SX, px: 3, py: 2.75 }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
            pb: 1.25,
          }}
        >
          <Box>
            <Typography component="h2" sx={{ fontSize: 19, fontWeight: 800 }}>
              Today's appointments
            </Typography>
            <Typography sx={{ fontSize: 13, color: TOKENS.muted, mt: 0.5 }}>
              {status !== "success"
                ? "Loading…"
                : list.length
                  ? `${list.length} ahead · ${arrived} waiting`
                  : "No more appointments today"}
            </Typography>
          </Box>
          <Typography
            component={Link}
            to={bookingsHref}
            sx={{
              fontSize: 14,
              fontWeight: 700,
              color: TOKENS.blue700,
              textDecoration: "none",
              flex: "none",
              "&:hover": { textDecoration: "underline" },
            }}
          >
            Open bookings
          </Typography>
        </Box>
        {list.map((a) => (
          <ButtonBase
            key={a.id}
            component={Link}
            to={bookingsHref}
            aria-label={label(a)}
            sx={{
              display: "grid",
              gridTemplateColumns: "72px minmax(0, 1fr) auto",
              alignItems: "center",
              gap: 1.75,
              width: "100%",
              textAlign: "left",
              py: 1.5,
              borderTop: ROW_LINE,
              "&:hover .appt-name": { color: TOKENS.blue700 },
            }}
          >
            <Box
              component="span"
              sx={{
                fontSize: 15,
                fontWeight: 700,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {formatZonedTime(a.start, tz)}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography
                className="appt-name"
                noWrap
                sx={{ fontSize: 15, fontWeight: 600 }}
              >
                {a.patientName}
              </Typography>
              <Typography noWrap sx={{ fontSize: 13, color: TOKENS.muted }}>
                {metaOf(a) || " "}
              </Typography>
            </Box>
            <Box
              component="span"
              sx={{
                fontSize: 12,
                fontWeight: 700,
                px: 1.5,
                py: 0.75,
                borderRadius: "99px",
                bgcolor: CHIP[a.status].bg,
                color: CHIP[a.status].fg,
              }}
            >
              {STATUS_LABEL[a.status]}
            </Box>
          </ButtonBase>
        ))}
      </Box>
    );
  }

  if (list.length === 0) return null;
  return (
    <Box component="section" aria-label="Today's appointments" sx={{ mb: 2.5 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          mb: 1.25,
        }}
      >
        <Typography component="h2" sx={{ fontWeight: 800, fontSize: 16 }}>
          Today's appointments
        </Typography>
        <Typography
          component={Link}
          to={bookingsHref}
          sx={{
            fontSize: 13,
            fontWeight: 700,
            color: TOKENS.blue700,
            textDecoration: "none",
          }}
        >
          View all
        </Typography>
      </Box>
      <Box
        sx={{
          display: "flex",
          gap: 1.25,
          overflowX: "auto",
          mx: -2,
          px: 2,
          pb: 0.5,
          scrollSnapType: "x mandatory",
          scrollPaddingInline: "16px",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {list.map((a) => {
          const c = CARD[a.status];
          return (
            <ButtonBase
              key={a.id}
              component={Link}
              to={bookingsHref}
              aria-label={label(a)}
              sx={{
                flex: "none",
                width: 148,
                p: 1.75,
                borderRadius: "18px",
                bgcolor: c.bg,
                color: c.fg,
                border: `1px solid ${c.border}`,
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                gap: 0.75,
                textAlign: "left",
                scrollSnapAlign: "start",
              }}
            >
              <Box
                component="span"
                sx={{ fontSize: 13, fontWeight: 700, opacity: 0.85 }}
              >
                {formatZonedTime(a.start, tz)}
              </Box>
              <Box
                component="span"
                sx={{
                  fontSize: 15,
                  fontWeight: 700,
                  lineHeight: 1.25,
                  width: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {a.patientName}
              </Box>
              <Box component="span" sx={{ fontSize: 12, fontWeight: 700 }}>
                {STATUS_LABEL[a.status]}
              </Box>
            </ButtonBase>
          );
        })}
      </Box>
    </Box>
  );
}
