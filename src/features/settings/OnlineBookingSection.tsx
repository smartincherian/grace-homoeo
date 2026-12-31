import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import { useToast } from "../../components/useToast";
import { normalizeEmail } from "../../lib/access";
import {
  bookingPageUrl,
  useOnlineBooking,
  useSaveOnlineBooking,
  whatsAppUrl,
  type ConfirmMode,
} from "../../lib/onlineBooking";
import { hasHours, useSchedule } from "../../lib/schedule";
import { TOKENS } from "../../theme/theme";
import { useAuth } from "../auth/useAuth";

const CHOICES: { value: ConfirmMode; title: string; detail: string }[] = [
  {
    value: "instant",
    title: "Confirm it straight away",
    detail: "The time is theirs at once. You don't need to do anything.",
  },
  {
    value: "approve",
    title: "Ask me first",
    detail: "You get a request. The time is held until you accept or decline.",
  },
];

/** Each change saves itself, so the page's Save button isn't needed here. */
export default function OnlineBookingSection({
  clinicId,
  clinicName,
}: {
  clinicId: string;
  clinicName: string;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const query = useOnlineBooking(clinicId);
  const schedule = useSchedule(clinicId).data;
  const save = useSaveOnlineBooking(clinicId);
  // Switched on but not answered yet: nothing is saved until an option is chosen.
  const [asking, setAsking] = useState(false);
  const s = query.data;

  if (!s) {
    return query.isError ? (
      <Typography>Couldn&apos;t load the online booking settings.</Typography>
    ) : (
      <CircularProgress size={22} aria-label="Loading" />
    );
  }

  const hours = !!schedule && hasHours(schedule);
  const on = s.enabled || asking;
  const url = bookingPageUrl(clinicId);
  const commit = (enabled: boolean, confirmMode: ConfirmMode, done: string) =>
    save.mutate(
      { enabled, confirmMode, by: normalizeEmail(user?.email ?? "") },
      {
        onSuccess: () => showToast(done, "success"),
        onError: () => showToast("Could not save. Please try again.", "error"),
      },
    );
  const toggle = (next: boolean) => {
    if (s.confirmMode && next !== s.enabled) {
      commit(
        next,
        s.confirmMode,
        next ? "Online booking is on" : "Online booking is off",
      );
    } else setAsking(next);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      showToast("Link copied", "success");
    } catch {
      showToast("Couldn't copy. Select the link and copy it.", "error");
    }
  };

  return (
    <Box>
      <Typography sx={{ fontSize: 14, color: TOKENS.muted, mb: 2 }}>
        Share a link and patients can book a free time themselves, without
        signing in.
      </Typography>
      <FormControlLabel
        control={
          <Switch
            checked={on}
            disabled={save.isPending || (!hours && !on)}
            onChange={(e) => toggle(e.target.checked)}
          />
        }
        label="Let patients book online"
      />
      {!hours && schedule && !on && (
        <Alert severity="info">
          Set your clinic hours first, so patients see your free times.
        </Alert>
      )}
      {on && (
        <FormControl disabled={save.isPending} sx={{ mt: 2, display: "flex" }}>
          <FormLabel
            id="online-confirm"
            sx={{ fontWeight: 700, color: TOKENS.ink, mb: 0.5 }}
          >
            When a patient books online, what should happen?
          </FormLabel>
          <RadioGroup
            aria-labelledby="online-confirm"
            value={s.confirmMode ?? ""}
            onChange={(_, v) =>
              commit(
                true,
                v as ConfirmMode,
                s.enabled ? "Online booking updated" : "Online booking is on",
              )
            }
          >
            {CHOICES.map((c) => (
              <FormControlLabel
                key={c.value}
                value={c.value}
                control={<Radio />}
                sx={{ alignItems: "flex-start", mt: 1, mr: 0 }}
                label={
                  <Box sx={{ pt: 1 }}>
                    <Typography sx={{ fontWeight: 600 }}>{c.title}</Typography>
                    <Typography sx={{ fontSize: 13, color: TOKENS.muted }}>
                      {c.detail}
                    </Typography>
                  </Box>
                }
              />
            ))}
          </RadioGroup>
        </FormControl>
      )}
      {on && !s.confirmMode && (
        <Typography sx={{ mt: 1, fontSize: 13, color: TOKENS.muted }}>
          Choose one to open online booking.
        </Typography>
      )}
      {s.enabled && (
        <Box sx={{ mt: 1.5 }}>
          <Typography
            sx={{
              p: 1.5,
              borderRadius: "12px",
              bgcolor: TOKENS.ground,
              fontWeight: 600,
              fontSize: 14,
              overflowWrap: "anywhere",
              userSelect: "all",
            }}
          >
            {url}
          </Typography>
          <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1.5 }}>
            <Button variant="contained" onClick={() => void copy()}>
              Copy link
            </Button>
            <Button
              variant="outlined"
              href={whatsAppUrl(
                `Book your appointment at ${clinicName} here: ${url}`,
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              Share on WhatsApp
            </Button>
            <Button href={url} target="_blank" rel="noopener noreferrer">
              See the page
            </Button>
          </Stack>
        </Box>
      )}
    </Box>
  );
}
