import { Box, Typography } from "@mui/material";
import type { Appointment } from "../../lib/appointments";
import { formatZonedDate, formatZonedTime } from "../../lib/zonedDates";
import { CARD_SX, LINE } from "../../theme/theme";
import RequestActions, { type RequestHandlers } from "./RequestActions";

/** Online requests on every day, so none is missed on a day nobody opens. */
export default function RequestList({
  requests,
  tz,
  ...handlers
}: RequestHandlers & { requests: Appointment[]; tz: string }) {
  if (requests.length === 0) return null;
  return (
    <Box
      component="section"
      aria-label="Online requests"
      sx={{ ...CARD_SX, p: 2, mb: 2.5 }}
    >
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: 15 }}>
        {requests.length === 1
          ? "1 online request waiting"
          : `${requests.length} online requests waiting`}
      </Typography>
      {requests.map((a) => (
        <Box
          key={a.id}
          sx={{ pt: 1.5, "& + &": { mt: 1.5, borderTop: LINE } }}
        >
          <Typography sx={{ fontWeight: 700, fontSize: 15 }}>
            {a.patientName}
          </Typography>
          <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
            {`${formatZonedDate(a.start, tz)}, ${formatZonedTime(a.start, tz)} · ${a.phone}`}
          </Typography>
          {a.note && (
            <Typography sx={{ fontSize: 13, color: "text.secondary" }}>
              {a.note}
            </Typography>
          )}
          <RequestActions appointment={a} {...handlers} />
        </Box>
      ))}
    </Box>
  );
}
