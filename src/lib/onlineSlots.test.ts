import { freeSlots } from "../../functions/src/slots";
import { slotsForDay, type Schedule } from "./schedule";
import { addDaysInZone, dayStartInZone } from "./zonedDates";

// The public booking page computes slots on the server; they must be the
// clinic's own slots or bookings would land off the grid.
const schedule: Schedule = {
  slotMinutes: 20,
  weekly: {
    mon: [
      { start: "09:30", end: "13:00" },
      { start: "16:00", end: "18:10" },
    ],
    tue: [],
    wed: [{ start: "00:00", end: "02:00" }],
    thu: [{ start: "22:00", end: "23:59" }],
    fri: [{ start: "09:00", end: "10:00" }],
    sat: [{ start: "09:00", end: "09:10" }],
    sun: [{ start: "10:00", end: "11:00" }],
  },
  holidays: [],
};

test.each(["Asia/Kolkata", "UTC", "America/New_York"])(
  "server slots match the app's for 30 days (%s)",
  (tz) => {
    const today = dayStartInZone(Date.UTC(2026, 9, 20, 12), tz);
    const now = today - 1;
    const s = {
      ...schedule,
      holidays: [{ date: addDaysInZone(today, 6, tz), note: "" }],
    };
    const mine = Array.from({ length: 30 }, (_, i) => {
      const date = addDaysInZone(dayStartInZone(now, tz), i, tz);
      return {
        date,
        slots: slotsForDay(date, s, tz).filter((x) => x.start > now),
      };
    }).filter((d) => d.slots.length > 0);
    expect(mine.length).toBeGreaterThan(15);
    expect(freeSlots(s, tz, now, new Set())).toEqual(mine);
  },
);
