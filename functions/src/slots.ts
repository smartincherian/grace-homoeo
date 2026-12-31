/**
 * Free slots for the public booking page. Mirrors slotsForDay in
 * src/lib/schedule.ts (src/lib/onlineSlots.test.ts checks they agree). No
 * dependencies, so the app's test run can import it without functions/node_modules.
 */
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface Slot {
  start: number;
  end: number;
}
export interface SlotDay {
  date: number;
  slots: Slot[];
}

/** Minutes-precise offset of `tz` from UTC at `ms`. */
function offset(ms: number, tz: string): number {
  const p: Record<string, number> = {};
  for (const x of new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(ms))
    if (x.type !== "literal") p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

/** Epoch ms of a wall-clock time, given as if it were UTC. */
function fromWall(wall: number, tz: string): number {
  const first = wall - offset(wall, tz);
  return wall - offset(first, tz);
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/** Bookable days from today on; days with nothing free are left out. */
export function freeSlots(schedule: unknown, tz: string, now: number, taken: Set<number>, days = 30): SlotDay[] {
  const s = obj(schedule);
  const weekly = obj(s.weekly);
  const mins = Number.isInteger(s.slotMinutes) ? Number(s.slotMinutes) : 0;
  if (mins < 5 || mins > 120) return [];
  const step = mins * 60_000;
  const holidays = new Set((Array.isArray(s.holidays) ? s.holidays : []).map((h) => obj(h).date));
  const local = new Date(now + offset(now, tz));
  const out: SlotDay[] = [];
  for (let i = 0; i < days; i++) {
    const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + i);
    const date = fromWall(wall, tz);
    if (holidays.has(date)) continue;
    const at = (hhmm: string) => {
      const [h, m] = hhmm.split(":").map(Number);
      return fromWall(wall + (h * 60 + m) * 60_000, tz);
    };
    const list = weekly[DAYS[new Date(wall).getUTCDay()]];
    const slots: Slot[] = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const { start, end } = obj(raw);
      if (typeof start !== "string" || typeof end !== "string" || !HHMM.test(start) || !HHMM.test(end)) continue;
      const last = at(end);
      for (let t = at(start); t + step <= last; t += step)
        if (t > now && !taken.has(t)) slots.push({ start: t, end: t + step });
    }
    slots.sort((a, b) => a.start - b.start);
    if (slots.length) out.push({ date, slots });
  }
  return out;
}
