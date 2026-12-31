import { useState, type FormEvent } from "react";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  CircularProgress,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useNavigate, useParams } from "react-router-dom";
import { aiErrorMessage as errorMessage } from "../../lib/aiSummary";
import {
  dayStartInZone,
  formatZonedDate,
  formatZonedTime,
} from "../../lib/zonedDates";
import { TOKENS } from "../../theme/theme";
import { reasonOf, useBookingPage, useBookOnline, type OpenPage } from "./api";
import PublicShell from "./PublicShell";
import Turnstile from "./Turnstile";

const SITE_KEY: string = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? "";

const part = (ms: number, tz: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...o, timeZone: tz }).format(ms);
const hourOf = (ms: number, tz: string) =>
  Number(part(ms, tz, { hour: "2-digit", hourCycle: "h23" }));

const PERIODS = [
  { label: "Morning", from: 0, to: 12 },
  { label: "Afternoon", from: 12, to: 17 },
  { label: "Evening", from: 17, to: 24 },
];

const choiceSx = (on: boolean) => ({
  minHeight: 44,
  borderRadius: "12px",
  border: `1px solid ${on ? TOKENS.blue : TOKENS.line}`,
  bgcolor: on ? TOKENS.blue : TOKENS.white,
  color: on ? "#fff" : TOKENS.ink,
  fontWeight: 600,
  "&:focus-visible": { outline: `3px solid ${TOKENS.blue200}` },
});

function CallClinic({ phone }: { phone: string }) {
  return phone ? (
    <Button variant="outlined" href={`tel:${phone}`} sx={{ mt: 2 }}>
      {`Call ${phone}`}
    </Button>
  ) : null;
}

function Times({
  page,
  day,
  onDay,
  onPick,
}: {
  page: OpenPage;
  day: number;
  onDay: (d: number) => void;
  onPick: (start: number) => void;
}) {
  const tz = page.timeZone;
  const today = dayStartInZone(Date.now(), tz);
  const slots = page.days.find((d) => d.date === day)?.slots ?? [];
  return (
    <>
      <Typography sx={{ fontWeight: 700, mb: 1 }}>Choose a day</Typography>
      <Box
        role="group"
        aria-label="Day"
        sx={{
          display: "flex",
          gap: 1,
          overflowX: "auto",
          mx: { xs: -2, sm: -3 },
          px: { xs: 2, sm: 3 },
          py: 0.5,
          scrollbarWidth: "thin",
        }}
      >
        {page.days.map((d) => (
          <ButtonBase
            key={d.date}
            aria-pressed={d.date === day}
            aria-label={part(d.date, tz, {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
            onClick={() => onDay(d.date)}
            sx={{
              ...choiceSx(d.date === day),
              flex: "none",
              flexDirection: "column",
              width: 68,
              py: 1,
              fontSize: 12,
            }}
          >
            <span>
              {d.date === today
                ? "Today"
                : part(d.date, tz, { weekday: "short" })}
            </span>
            <Box component="span" sx={{ fontSize: 20, fontWeight: 800 }}>
              {part(d.date, tz, { day: "numeric" })}
            </Box>
            <span>{part(d.date, tz, { month: "short" })}</span>
          </ButtonBase>
        ))}
      </Box>
      <Typography sx={{ fontWeight: 700, mt: 2.5 }}>Choose a time</Typography>
      {PERIODS.map((p) => {
        const list = slots.filter((s) => {
          const h = hourOf(s, tz);
          return h >= p.from && h < p.to;
        });
        return list.length === 0 ? null : (
          <Box key={p.label} role="group" aria-label={p.label} sx={{ mt: 1.5 }}>
            <Typography sx={{ fontSize: 13, color: TOKENS.muted, mb: 0.75 }}>
              {p.label}
            </Typography>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))",
                gap: 1,
              }}
            >
              {list.map((s) => (
                <ButtonBase
                  key={s}
                  onClick={() => onPick(s)}
                  sx={{ ...choiceSx(false), fontSize: 14 }}
                >
                  {formatZonedTime(s, tz)}
                </ButtonBase>
              ))}
            </Box>
          </Box>
        );
      })}
    </>
  );
}

export default function BookPage() {
  const { clinicSlug = "" } = useParams();
  const navigate = useNavigate();
  const query = useBookingPage(clinicSlug);
  const book = useBookOnline();
  const [day, setDay] = useState<number | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", note: "" });
  const [captcha, setCaptcha] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");

  const page = query.data;
  if (!page) {
    return (
      <PublicShell>
        {query.isError ? (
          <Box sx={{ textAlign: "center", py: 4 }}>
            <Typography sx={{ mb: 2 }}>
              Couldn&apos;t load this page. Check your connection.
            </Typography>
            <Button variant="outlined" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </Box>
        ) : (
          <Box sx={{ display: "grid", placeItems: "center", py: 8 }}>
            <CircularProgress aria-label="Loading" />
          </Box>
        )}
      </PublicShell>
    );
  }
  if (!page.open || !SITE_KEY) {
    return (
      <PublicShell>
        <Typography component="h1" sx={{ fontWeight: 800, fontSize: 20 }}>
          Online booking isn&apos;t open
        </Typography>
        <Typography sx={{ mt: 1, color: TOKENS.muted }}>
          Please contact the clinic to book, and check that the link is right.
        </Typography>
      </PublicShell>
    );
  }

  const tz = page.timeZone;
  const askFirst = page.confirmMode === "approve";
  const shownDay =
    page.days.find((d) => d.date === day)?.date ?? page.days[0]?.date;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (start === null || !captcha || book.isPending) return;
    setError("");
    try {
      const { token } = await book.mutateAsync({
        clinicId: clinicSlug,
        start,
        ...form,
        captcha,
      });
      navigate(`/book/${clinicSlug}/b/${token}`, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
      // A check token works once, so any retry needs a fresh one.
      setCaptcha("");
      setAttempt((n) => n + 1);
      if (["slot-taken", "slot-gone", "closed"].includes(reasonOf(err))) {
        setStart(null);
        void query.refetch();
      }
    }
  };

  const alert = error && (
    <Alert severity="error" sx={{ mb: 2 }}>
      {error}
    </Alert>
  );

  return (
    <PublicShell clinic={page}>
      <Typography
        component="h1"
        sx={{ fontWeight: 800, fontSize: 22, letterSpacing: "-0.02em" }}
      >
        Book an appointment
      </Typography>
      <Typography sx={{ color: TOKENS.muted, fontSize: 14, mb: 2.5 }}>
        {askFirst
          ? "Choose a time and send a request. The clinic will confirm it."
          : "Choose a time and it's yours straight away."}
      </Typography>
      {alert}
      {start !== null ? (
        <Box component="form" onSubmit={(e) => void submit(e)}>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 1,
              p: 1.5,
              mb: 2.5,
              borderRadius: "12px",
              bgcolor: TOKENS.blue50,
              color: TOKENS.blue700,
            }}
          >
            <Typography sx={{ fontWeight: 700 }}>
              {`${part(start, tz, { weekday: "short" })}, ${formatZonedDate(start, tz)} at ${formatZonedTime(start, tz)}`}
            </Typography>
            <Button size="small" onClick={() => setStart(null)}>
              Change
            </Button>
          </Box>
          <Stack
            spacing={2}
            // 16px keeps iPhones from zooming in on focus.
            sx={{ "& input, & textarea": { fontSize: 16 } }}
          >
            <TextField
              label="Patient's name"
              required
              value={form.name}
              onChange={set("name")}
              autoComplete="name"
              inputProps={{ maxLength: 80 }}
            />
            <TextField
              label="Phone number"
              required
              type="tel"
              value={form.phone}
              onChange={set("phone")}
              autoComplete="tel"
              inputProps={{ maxLength: 20 }}
              helperText="The clinic uses this to reach you about your booking."
            />
            <TextField
              label="Note for the clinic (optional)"
              multiline
              minRows={2}
              value={form.note}
              onChange={set("note")}
              inputProps={{ maxLength: 200 }}
            />
            <Turnstile key={attempt} siteKey={SITE_KEY} onToken={setCaptcha} />
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={!captcha || book.isPending}
            >
              {book.isPending
                ? "Sending…"
                : askFirst
                  ? "Send request"
                  : "Book appointment"}
            </Button>
          </Stack>
        </Box>
      ) : shownDay === undefined ? (
        <Box>
          <Typography>
            There are no free times in the next 30 days. Please contact the
            clinic.
          </Typography>
          <CallClinic phone={page.phone} />
        </Box>
      ) : (
        <Times
          page={page}
          day={shownDay}
          onDay={setDay}
          onPick={(s) => {
            setError("");
            setCaptcha("");
            setDay(shownDay);
            setStart(s);
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </PublicShell>
  );
}
