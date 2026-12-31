import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Typography,
} from "@mui/material";
import { Link, useParams } from "react-router-dom";
import ConfirmDialog from "../../components/ConfirmDialog";
import { aiErrorMessage as errorMessage } from "../../lib/aiSummary";
import { formatZonedDate, formatZonedTime } from "../../lib/zonedDates";
import { TOKENS } from "../../theme/theme";
import {
  isNotFound,
  useCancelOnline,
  useOnlineBookingView,
  type BookingView,
} from "./api";
import PublicShell from "./PublicShell";

const TEXT: Record<
  BookingView["status"],
  { title: string; detail: string; color: string }
> = {
  booked: {
    title: "You're booked",
    detail: "Your appointment is confirmed.",
    color: "success.main",
  },
  requested: {
    title: "Request sent",
    detail:
      "Your time is held. It isn't confirmed until the clinic accepts, so check back here.",
    color: "warning.main",
  },
  arrived: {
    title: "You've arrived",
    detail: "The clinic has marked you as arrived.",
    color: "success.main",
  },
  done: {
    title: "Visit complete",
    detail: "This appointment is over.",
    color: "text.secondary",
  },
  cancelled: {
    title: "Booking cancelled",
    detail: "This appointment was cancelled.",
    color: "text.secondary",
  },
  declined: {
    title: "Request declined",
    detail: "The clinic can't take you at this time. Please choose another.",
    color: "error.main",
  },
  "no-show": {
    title: "Missed appointment",
    detail: "The clinic marked this appointment as missed.",
    color: "text.secondary",
  },
  expired: {
    title: "Request not answered",
    detail:
      "The clinic didn't answer before this time. Please call or choose another.",
    color: "error.main",
  },
};

export default function BookingStatusPage() {
  const { clinicSlug = "", token = "" } = useParams();
  const query = useOnlineBookingView(token);
  const cancel = useCancelOnline(token);
  const [asking, setAsking] = useState(false);
  const [copied, setCopied] = useState(false);

  const b = query.data;
  if (!b) {
    return (
      <PublicShell>
        {query.isError ? (
          <Box sx={{ textAlign: "center", py: 4 }}>
            <Typography sx={{ mb: 2 }}>
              {isNotFound(query.error)
                ? "We couldn't find this booking. Check that the link is complete."
                : "Couldn't load your booking. Check your connection."}
            </Typography>
            {isNotFound(query.error) ? (
              <Button component={Link} to={`/book/${clinicSlug}`}>
                Book an appointment
              </Button>
            ) : (
              <Button variant="outlined" onClick={() => void query.refetch()}>
                Try again
              </Button>
            )}
          </Box>
        ) : (
          <Box sx={{ display: "grid", placeItems: "center", py: 8 }}>
            <CircularProgress aria-label="Loading" />
          </Box>
        )}
      </PublicShell>
    );
  }

  const t = TEXT[b.status];
  const live = b.status === "booked" || b.status === "requested";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <PublicShell
      clinic={{
        name: b.clinicName,
        logoDataUrl: b.logoDataUrl,
        primaryColor: b.primaryColor,
      }}
    >
      <Box role="status">
        <Typography
          component="h1"
          sx={{ fontWeight: 800, fontSize: 24, color: t.color }}
        >
          {t.title}
        </Typography>
        <Typography sx={{ mt: 0.5, color: TOKENS.muted }}>
          {t.detail}
        </Typography>
      </Box>
      <Box sx={{ my: 2.5, p: 2, borderRadius: "14px", bgcolor: TOKENS.ground }}>
        <Typography sx={{ fontWeight: 800, fontSize: 20 }}>
          {formatZonedTime(b.start, b.timeZone)}
        </Typography>
        <Typography>
          {`${new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: b.timeZone }).format(b.start)}, ${formatZonedDate(b.start, b.timeZone)}`}
        </Typography>
      </Box>
      {cancel.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage(cancel.error)}
        </Alert>
      )}
      {live && (
        <Typography sx={{ fontSize: 13, color: TOKENS.muted, mb: 1.5 }}>
          Keep this page&apos;s link: it&apos;s the only way to check or cancel
          online. Don&apos;t share it with others.
        </Typography>
      )}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {live ? (
          <Button variant="contained" onClick={() => void copy()}>
            {copied ? "Link copied" : "Copy this link"}
          </Button>
        ) : (
          <Button
            variant="contained"
            component={Link}
            to={`/book/${b.clinicId}`}
          >
            Book another time
          </Button>
        )}
        {b.clinicPhone && (
          <Button variant="outlined" href={`tel:${b.clinicPhone}`}>
            Call the clinic
          </Button>
        )}
        {b.canCancel && (
          <Button
            color="error"
            disabled={cancel.isPending}
            onClick={() => setAsking(true)}
          >
            Cancel booking
          </Button>
        )}
      </Stack>
      <ConfirmDialog
        open={asking}
        title="Cancel this booking?"
        message="Your time will be given to someone else."
        confirmLabel="Yes, cancel it"
        onConfirm={() => {
          setAsking(false);
          cancel.mutate();
        }}
        onClose={() => setAsking(false)}
      />
    </PublicShell>
  );
}
