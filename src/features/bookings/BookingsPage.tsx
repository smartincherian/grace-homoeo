import { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  IconButton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { dayRows, type DayRow } from "./dayRows";
import BookDialog from "./BookDialog";
import {
  useCloseAppointment,
  useDayHistory,
  useMarkArrived,
} from "./useBookings";
import {
  hasHours,
  holidayOn,
  slotsForDay,
  useSchedule,
  type Weekday,
} from "../../lib/schedule";
import {
  useDayAppointments,
  type Appointment,
  type AppointmentStatus,
} from "../../lib/appointments";
import { useClinicTimeZone } from "../../lib/clinicQueries";
import {
  addDaysInZone,
  dateInputToZonedMs,
  dayStartInZone,
  formatZonedDate,
  formatZonedTime,
  weekdayKeyOf,
  zonedMsToDateInput,
} from "../../lib/zonedDates";
import { canManageClinic, normalizeEmail } from "../../lib/access";
import { useMembership } from "../auth/AuthGuard";
import { useAuth } from "../auth/useAuth";
import { useClinicPath } from "../auth/useClinicPath";
import QueryStates from "../../components/QueryStates";
import RowMenu, { type RowAction } from "../../components/RowMenu";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useToast } from "../../components/useToast";
import { useSetPageTitle } from "../../components/PageChrome";
import { PageHeader } from "../../components/PageLayout";
import { TOKENS } from "../../theme/theme";
import { useNow } from "../../lib/useNow";

/** Slot card colours: booked white, arrived accent, done green. */
const STATUS_STYLE: Record<
  AppointmentStatus,
  { label: string; bg: string; border: string; fg: string }
> = {
  booked: {
    label: "Booked",
    bg: TOKENS.white,
    border: TOKENS.line,
    fg: TOKENS.ink2,
  },
  arrived: {
    label: "Arrived",
    bg: TOKENS.blue50,
    border: TOKENS.blue200,
    fg: TOKENS.blue700,
  },
  done: { label: "Done", bg: TOKENS.okBg, border: "#c8ecd9", fg: TOKENS.ok },
};
const WEEK: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const short = (ms: number, tz: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: tz }).format(ms);

type Closing = { appointment: Appointment; status: "cancelled" | "no-show" };

const weekdayName = (ms: number, tz: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: tz }).format(
    ms,
  );

export default function BookingsPage() {
  const { clinicSlug = "" } = useParams<{ clinicSlug: string }>();
  useSetPageTitle("Bookings");
  const cp = useClinicPath();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const owner = canManageClinic(useMembership(), clinicSlug);
  const tz = useClinicTimeZone(clinicSlug);
  // Re-renders every minute so slots that end drop off an open day view.
  const now = useNow();
  const today = dayStartInZone(now, tz);

  const [params, setParams] = useSearchParams();
  const dayParam = params.get("day") ?? "";
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(dayParam)
    ? dateInputToZonedMs(dayParam, tz)
    : NaN;
  const dayStart = Number.isFinite(parsed) ? parsed : today;
  const dayInput = zonedMsToDateInput(dayStart, tz);
  const goTo = (ms: number) => setParams({ day: zonedMsToDateInput(ms, tz) });

  const schedule = useSchedule(clinicSlug);
  const appts = useDayAppointments(clinicSlug, dayStart);
  const history = useDayHistory(clinicSlug, dayStart);
  const close = useCloseAppointment();
  const arrived = useMarkArrived();

  const [booking, setBooking] = useState<DayRow | null>(null);
  const [closing, setClosing] = useState<Closing | null>(null);

  const s = schedule.data;
  const holiday = s ? holidayOn(dayStart, s) : undefined;
  const rows = useMemo(
    () =>
      dayRows(
        s ? slotsForDay(dayStart, s, tz) : [],
        appts.data ?? [],
        history.data ?? [],
        now,
      ),
    [s, dayStart, tz, appts.data, history.data, now],
  );

  const statuses = [schedule.status, appts.status, history.status];
  const status = statuses.includes("error")
    ? "error"
    : statuses.includes("pending")
      ? "pending"
      : "success";

  const by = normalizeEmail(user?.email ?? "");
  const registerUrl = (a: Appointment) =>
    cp(
      `/patients/new?appointment=${a.id}&name=${encodeURIComponent(a.patientName)}&phone=${encodeURIComponent(a.phone)}&day=${zonedMsToDateInput(a.date, tz)}`,
    );

  const markArrived = async (a: Appointment) => {
    try {
      await arrived.mutateAsync(a.id);
    } catch {
      showToast("Could not update the appointment. Please try again.", "error");
    }
  };

  const confirmClose = async () => {
    const c = closing;
    setClosing(null);
    if (!c) return;
    try {
      await close.mutateAsync({ ...c, by });
      showToast(
        c.status === "cancelled" ? "Appointment cancelled" : "Marked no-show",
        "success",
      );
    } catch {
      showToast("Could not update the appointment. Please try again.", "error");
    }
  };

  const actionsFor = (a: Appointment): RowAction[] => {
    if (a.status === "done") {
      return a.patientId && a.consultationId
        ? [
            {
              label: "View consultation",
              onClick: () =>
                navigate(
                  cp(
                    `/patients/${a.patientId}/consultations/${a.consultationId}`,
                  ),
                ),
            },
          ]
        : [];
    }
    const list: RowAction[] = [];
    if (a.status === "booked") {
      list.push({ label: "Arrived", onClick: () => void markArrived(a) });
    }
    list.push({
      label: "Start consultation",
      onClick: () =>
        navigate(
          a.patientId
            ? cp(
                `/patients/${a.patientId}/consultations/new?appointment=${a.id}`,
              )
            : `${registerUrl(a)}&then=consultation`,
        ),
    });
    if (!a.patientId) {
      list.push({
        label: "Register patient",
        onClick: () => navigate(registerUrl(a)),
      });
    }
    list.push(
      {
        label: "Cancel",
        onClick: () => setClosing({ appointment: a, status: "cancelled" }),
      },
      {
        label: "No-show",
        onClick: () => setClosing({ appointment: a, status: "no-show" }),
      },
    );
    return list;
  };

  const banners = s && (
    <Stack spacing={1} sx={{ mb: 2 }}>
      {!hasHours(s) ? (
        <Alert
          severity="info"
          action={
            owner && (
              <Button
                component={Link}
                to={cp("/settings#clinic-hours")}
                color="inherit"
                size="small"
              >
                Set clinic hours
              </Button>
            )
          }
        >
          Clinic hours not set
        </Alert>
      ) : holiday ? (
        <>
          <Alert severity="info">
            {holiday.note
              ? `Holiday — ${holiday.note}. Clinic closed.`
              : "Holiday. Clinic closed."}
          </Alert>
          {(appts.data?.length ?? 0) > 0 && (
            <Alert severity="warning">
              {`${appts.data?.length} appointment(s) are still booked on this day. Cancel them or keep them.`}
            </Alert>
          )}
        </>
      ) : s.weekly[weekdayKeyOf(dayStart, tz)].length === 0 ? (
        <Alert severity="info">{`Closed on ${weekdayName(dayStart, tz)}s.`}</Alert>
      ) : null}
    </Stack>
  );

  const monday = addDaysInZone(
    dayStart,
    -WEEK.indexOf(weekdayKeyOf(dayStart, tz)),
    tz,
  );
  const week = WEEK.map((_, i) => addDaysInZone(monday, i, tz));
  const closedOn = (ms: number) =>
    !!s && (!!holidayOn(ms, s) || s.weekly[weekdayKeyOf(ms, tz)].length === 0);
  const weekStrip = (
    <Box
      role="group"
      aria-label="Pick a day this week"
      sx={{
        display: "grid",
        gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
        gap: { xs: 0.75, md: 1.25 },
        mb: 2.5,
        maxWidth: 760,
      }}
    >
      {week.map((ms) => {
        const on = ms === dayStart;
        const off = closedOn(ms);
        const tag = ms === today ? "Today" : off ? "Off" : "\u00a0";
        return (
          <ButtonBase
            key={ms}
            aria-pressed={on}
            aria-label={`${weekdayName(ms, tz)}, ${formatZonedDate(ms, tz)}`}
            onClick={() => goTo(ms)}
            sx={{
              height: { xs: 70, md: 76 },
              borderRadius: "16px",
              border: `1px solid ${on ? TOKENS.blue : TOKENS.line}`,
              bgcolor: on ? TOKENS.blue : off ? TOKENS.chip : TOKENS.white,
              color: on ? TOKENS.white : off ? TOKENS.muted : TOKENS.ink,
              display: "flex",
              flexDirection: "column",
              gap: 0.5,
              "&:hover": { borderColor: TOKENS.blue200 },
              "&:focus-visible": {
                outline: `2px solid ${TOKENS.blue}`,
                outlineOffset: 2,
              },
            }}
          >
            <Box
              component="span"
              sx={{ fontSize: 11, fontWeight: 700, opacity: 0.85 }}
            >
              {short(ms, tz, { weekday: "short" })}
            </Box>
            <Box
              component="span"
              sx={{ fontSize: 18, fontWeight: 800, lineHeight: 1 }}
            >
              {short(ms, tz, { day: "numeric" })}
            </Box>
            <Box component="span" sx={{ fontSize: 10, fontWeight: 700 }}>
              {tag}
            </Box>
          </ButtonBase>
        );
      })}
    </Box>
  );

  const timeCell = (r: DayRow) => (
    <Box
      sx={{
        fontWeight: 700,
        fontSize: 13,
        color: TOKENS.ink2,
        fontVariantNumeric: "tabular-nums",
        pt: 2,
      }}
    >
      {formatZonedTime(r.start, tz)}
    </Box>
  );

  return (
    <Box>
      <PageHeader
        title="Bookings"
        subtitle={`${weekdayName(dayStart, tz)}, ${formatZonedDate(dayStart, tz)}`}
        actions={
          <Stack direction="row" spacing={1} alignItems="center">
            <IconButton
              aria-label="Previous day"
              onClick={() => goTo(addDaysInZone(dayStart, -1, tz))}
            >
              <ChevronLeftIcon />
            </IconButton>
            <TextField
              type="date"
              size="small"
              label="Day"
              value={dayInput}
              onChange={(e) =>
                e.target.value && goTo(dateInputToZonedMs(e.target.value, tz))
              }
              InputLabelProps={{ shrink: true }}
            />
            <IconButton
              aria-label="Next day"
              onClick={() => goTo(addDaysInZone(dayStart, 1, tz))}
            >
              <ChevronRightIcon />
            </IconButton>
            <Button
              variant="outlined"
              size="small"
              disabled={dayStart === today}
              onClick={() => setParams({})}
            >
              Today
            </Button>
          </Stack>
        }
      />
      {weekStrip}
      {banners}
      <QueryStates
        status={status}
        isEmpty={rows.length === 0}
        emptyMessage="No open slots on this day"
      >
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 1,
            maxWidth: 760,
          }}
        >
          {rows.map((r) => {
            const a = r.appointment;
            const st = a ? STATUS_STYLE[a.status] : null;
            const actions = a ? actionsFor(a) : [];
            return (
              <Box
                key={r.start}
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "64px minmax(0, 1fr)",
                    md: "80px minmax(0, 1fr)",
                  },
                  columnGap: 1.25,
                }}
              >
                {timeCell(r)}
                {a && st ? (
                  <Box
                    sx={{
                      minHeight: 56,
                      borderRadius: "14px",
                      bgcolor: st.bg,
                      border: `1px solid ${st.border}`,
                      display: "flex",
                      alignItems: "center",
                      gap: 1,
                      pl: 1.75,
                      pr: 0.75,
                      py: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography noWrap sx={{ fontSize: 14, fontWeight: 700 }}>
                        {a.serialNo !== null
                          ? `${a.patientName} #${a.serialNo}`
                          : a.patientName}
                      </Typography>
                      <Stack
                        component="span"
                        spacing={0.25}
                        sx={{ fontSize: 12, color: "text.secondary" }}
                      >
                        {a.phone && <span>{a.phone}</span>}
                        {a.note && <span>{a.note}</span>}
                      </Stack>
                    </Box>
                    <Box
                      component="span"
                      sx={{
                        fontSize: 11,
                        fontWeight: 800,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        color: st.fg,
                        flex: "none",
                      }}
                    >
                      {st.label}
                    </Box>
                    {actions.length > 0 ? (
                      <RowMenu label={a.patientName} actions={actions} />
                    ) : (
                      <Box sx={{ width: 8 }} />
                    )}
                  </Box>
                ) : (
                  <Box
                    sx={{
                      minHeight: 56,
                      borderRadius: "14px",
                      border: `1.5px dashed ${TOKENS.line}`,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 1,
                      pl: 1.75,
                      pr: 0.75,
                    }}
                  >
                    <Typography
                      component="span"
                      sx={{
                        color: "text.secondary",
                        fontSize: 14,
                        fontWeight: 500,
                      }}
                    >
                      Free
                    </Typography>
                    {
                      // Holiday or off-grid rows kept for their history aren't bookable.
                      r.isSlot && r.end > now && (
                        <Button
                          size="small"
                          startIcon={<AddIcon />}
                          onClick={() => setBooking(r)}
                          sx={{
                            minHeight: 40,
                            color: TOKENS.blue700,
                            fontWeight: 700,
                            "&:hover": { bgcolor: TOKENS.blue50 },
                          }}
                        >
                          Book
                        </Button>
                      )
                    }
                  </Box>
                )}
                {r.history.map((h) => (
                  <Typography
                    key={`${h.start}_${h.createdAt}`}
                    sx={{
                      gridColumn: 2,
                      fontSize: 12,
                      color: "text.secondary",
                      pl: 1.75,
                      pt: 0.5,
                    }}
                  >
                    {`${h.status === "cancelled" ? "Cancelled" : "No-show"} · ${h.patientName}`}
                  </Typography>
                ))}
              </Box>
            );
          })}
        </Box>
      </QueryStates>
      {booking && (
        <BookDialog
          slot={{ start: booking.start, end: booking.end }}
          tz={tz}
          onClose={() => setBooking(null)}
        />
      )}
      <ConfirmDialog
        open={!!closing}
        title={
          closing?.status === "no-show"
            ? "Mark no-show?"
            : "Cancel appointment?"
        }
        message={
          closing
            ? `${closing.appointment.patientName} at ${formatZonedTime(closing.appointment.start, tz)}. The slot becomes free again.`
            : ""
        }
        confirmLabel={
          closing?.status === "no-show" ? "Mark no-show" : "Cancel appointment"
        }
        onConfirm={() => void confirmClose()}
        onClose={() => setClosing(null)}
      />
    </Box>
  );
}
