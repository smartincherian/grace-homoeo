import { Button, Stack } from "@mui/material";
import type { Appointment } from "../../lib/appointments";

export interface RequestHandlers {
  onAccept: (a: Appointment) => void;
  onDecline: (a: Appointment) => void;
  busy: boolean;
}

export default function RequestActions({
  appointment: a,
  onAccept,
  onDecline,
  busy,
}: RequestHandlers & { appointment: Appointment }) {
  return (
    <Stack component="span" direction="row" gap={1} sx={{ pt: 0.75 }}>
      <Button
        size="small"
        variant="contained"
        disabled={busy}
        aria-label={`Accept ${a.patientName}`}
        onClick={() => onAccept(a)}
      >
        Accept
      </Button>
      <Button
        size="small"
        variant="outlined"
        disabled={busy}
        aria-label={`Decline ${a.patientName}`}
        onClick={() => onDecline(a)}
      >
        Decline
      </Button>
    </Stack>
  );
}
