import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import type { Appointment } from "../../lib/appointments";
import { bookingPageUrl, whatsAppUrl } from "../../lib/onlineBooking";
import { formatZonedDate, formatZonedTime } from "../../lib/zonedDates";

export interface Answered {
  appointment: Appointment;
  accepted: boolean;
}

/** The app sends no messages itself; this opens WhatsApp with one written. */
export default function TellPatientDialog({
  answered: { appointment: a, accepted },
  clinicId,
  clinicName,
  tz,
  onClose,
}: {
  answered: Answered;
  clinicId: string;
  clinicName: string;
  tz: string;
  onClose: () => void;
}) {
  const when = `${formatZonedDate(a.start, tz)} at ${formatZonedTime(a.start, tz)}`;
  const text = accepted
    ? `Hello ${a.patientName}, your appointment at ${clinicName} on ${when} is confirmed.`
    : `Hello ${a.patientName}, sorry, ${clinicName} can't take your appointment on ${when}. Please choose another time: ${bookingPageUrl(clinicId)}`;
  return (
    <Dialog open onClose={onClose}>
      <DialogTitle>
        {accepted ? "Booking accepted" : "Request declined"}
      </DialogTitle>
      <DialogContent>
        <DialogContentText>
          {`${a.patientName} isn't told automatically. Send a WhatsApp message?`}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Not now</Button>
        <Button
          variant="contained"
          href={whatsAppUrl(text, a.phone)}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onClose}
        >
          Open WhatsApp
        </Button>
      </DialogActions>
    </Dialog>
  );
}
