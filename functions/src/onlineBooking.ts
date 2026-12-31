import { HttpsError, type FunctionsErrorCode } from "firebase-functions/v2/https";
import type { Deps } from "./deps.js";
import { SLUG } from "./access.js";
import { freeSlots } from "./slots.js";
import { ipKey } from "./ipLimit.js";

/** createdBy / closedBy of anything a patient does through the public link. */
export const ONLINE = "online";
export const PHONE_LIMIT = 2;
export const HOUR_LIMIT = 30;
export const DAY_LIMIT = 100;
/** Per clinic from one address: several patients can share one (mobile networks, a clinic's Wi-Fi). */
export const IP_HOUR_LIMIT = 10;
export const IP_DAY_LIMIT = 20;
const DAYS_SHOWN = 30;
/** More than a clinic open all day in 5-minute slots can fill in the days shown. */
const MAX_TAKEN = 4000;
/** The longest slot the rules allow: an appointment still running started within this. */
const LONGEST_SLOT_MS = 120 * 60_000;
const TOKEN = /^[A-Za-z0-9_-]{20,64}$/;
/** Must match the `action` in src/features/publicBooking/Turnstile.tsx. */
const CAPTCHA_ACTION = "booking";
const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

type Doc = Record<string, unknown>;
type Data = Doc | undefined | null;
export type ConfirmMode = "instant" | "approve";
export type OnlineStatus =
  | "requested"
  | "booked"
  | "arrived"
  | "done"
  | "cancelled"
  | "declined"
  | "no-show"
  | "expired";

export type BookingPageData =
  | { open: false }
  | {
      open: true;
      name: string;
      logoDataUrl: string;
      primaryColor: string;
      phone: string;
      address: string;
      timeZone: string;
      confirmMode: ConfirmMode;
      days: { date: number; slots: number[] }[];
    };
export interface OnlineBookingView {
  clinicId: string;
  clinicName: string;
  clinicPhone: string;
  logoDataUrl: string;
  primaryColor: string;
  timeZone: string;
  start: number;
  end: number;
  status: OnlineStatus;
  canCancel: boolean;
}

const field = (data: Data, k: string): unknown => (data && typeof data === "object" ? data[k] : undefined);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const sub = (v: unknown): Doc => (v && typeof v === "object" ? (v as Doc) : {});
const refuse = (code: FunctionsErrorCode, message: string, reason: string) => new HttpsError(code, message, { reason });

/** 10 digits for Indian mobiles however they are typed; "+digits" for other countries; null if unusable. */
export function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 30 || !/^[+\d\s().-]+$/.test(raw.trim())) return null;
  const digits = raw.replace(/\D/g, "");
  const local = digits.replace(/^(?:91|0)(?=\d{10}$)/, "");
  if (/^[6-9]\d{9}$/.test(local)) return local;
  if (raw.trim().startsWith("+") && !digits.startsWith("91") && /^[1-9]\d{7,14}$/.test(digits)) return `+${digits}`;
  return null;
}

function publicClinic(clinic: Doc | null, branding: Doc | null) {
  const contact = sub(branding?.contact);
  const color = str(branding?.primaryColor);
  return {
    name: str(branding?.displayName).trim() || str(clinic?.name) || "Clinic",
    logoDataUrl: str(branding?.logoDataUrl),
    primaryColor: /^#[0-9a-f]{6}$/i.test(color) ? color : "",
    phone: str(contact.phone),
    address: str(contact.address),
    timeZone: str(clinic?.timeZone) || "Asia/Kolkata",
  };
}

/** The clinic if its public page is open, else null (never says why). */
async function openClinic(deps: Deps, clinicId: unknown) {
  if (typeof clinicId !== "string" || !SLUG.test(clinicId)) return null;
  const base = `clinics/${clinicId}`;
  const [clinic, setting, schedule] = await Promise.all([
    deps.store.get(base),
    deps.store.get(`${base}/settings/onlineBooking`),
    deps.store.get(`${base}/settings/schedule`),
  ]);
  if (!clinic || clinic.active === false) return null;
  const ends = clinic.trialEndsAt;
  if (clinic.authorized !== true && ends != null && deps.now() >= Number(ends)) return null;
  const mode = setting?.confirmMode;
  if (setting?.enabled !== true || (mode !== "instant" && mode !== "approve")) return null;
  if (!Object.values(sub(schedule?.weekly)).some((d) => Array.isArray(d) && d.length > 0)) return null;
  return { id: clinicId, base, clinic, schedule, mode: mode as ConfirmMode };
}

export async function getBookingPage(deps: Deps, data: Data): Promise<BookingPageData> {
  const c = await openClinic(deps, field(data, "clinicId"));
  if (!c) return { open: false };
  const now = deps.now();
  const [branding, upcoming] = await Promise.all([
    deps.store.get(`${c.base}/settings/branding`),
    deps.store.queryRange(`${c.base}/appointments`, "start", now, now + (DAYS_SHOWN + 1) * 86_400_000, MAX_TAKEN),
  ]);
  const pub = publicClinic(c.clinic, branding);
  const taken = new Set(upcoming.map((a) => Number(a.start)));
  return {
    open: true,
    ...pub,
    confirmMode: c.mode,
    days: freeSlots(c.schedule, pub.timeZone, now, taken, DAYS_SHOWN).map((d) => ({
      date: d.date,
      slots: d.slots.map((s) => s.start),
    })),
  };
}

async function checkCaptcha(deps: Deps, token: string): Promise<void> {
  const secret = deps.captchaSecret();
  if (!secret) throw new HttpsError("internal", "Online booking isn't available right now.");
  let passed = false;
  try {
    const res = await deps.fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const out = (res.ok ? await res.json() : {}) as Doc;
    const hosts = deps.captchaHosts();
    passed =
      out.success === true &&
      (hosts === null || (out.action === CAPTCHA_ACTION && hosts.includes(str(out.hostname))));
  } catch {
    // Unreachable or not JSON: stays refused.
  }
  if (!passed) {
    throw refuse("permission-denied", "The security check didn't pass. Please try again.", "captcha");
  }
}

export async function bookOnline(deps: Deps, ip: string, data: Data): Promise<{ token: string; status: "booked" | "requested" }> {
  const bad = (m: string) => new HttpsError("invalid-argument", m);
  const name = str(field(data, "name")).trim();
  const note = str(field(data, "note")).trim();
  const phone = normalizePhone(field(data, "phone"));
  const start = field(data, "start");
  const captcha = str(field(data, "captcha"));
  if (!name || name.length > 80) throw bad("Enter your name.");
  if (!phone) throw bad("Enter a valid phone number.");
  if (note.length > 200) throw bad("The note is too long.");
  if (typeof start !== "number" || !Number.isSafeInteger(start)) throw bad("Choose a time.");
  if (!captcha || captcha.length > 2048) throw bad("Please complete the security check.");
  await checkCaptcha(deps, captcha);

  const c = await openClinic(deps, field(data, "clinicId"));
  if (!c) throw refuse("failed-precondition", "This clinic isn't taking online bookings right now.", "closed");
  const now = deps.now();
  const tz = str(c.clinic.timeZone) || "Asia/Kolkata";
  const day = freeSlots(c.schedule, tz, now, new Set(), DAYS_SHOWN).find((d) => d.slots.some((s) => s.start === start));
  const slot = day?.slots.find((s) => s.start === start);
  if (!day || !slot) throw refuse("failed-precondition", "That time is no longer available. Choose another.", "slot-gone");

  const status = c.mode === "instant" ? "booked" : "requested";
  const token = deps.newToken();
  const apptPath = `${c.base}/appointments/${start}`;
  const usagePath = `onlineBookingUsage/${c.id}`;
  await deps.store.transaction(async (tx) => {
    // All reads before writes; the phone query is in here so parallel tries can't slip past the limit.
    const existing = await tx.get(apptPath);
    const usage = (await tx.get(usagePath)) ?? {};
    if (existing) throw refuse("already-exists", "Someone just took that time. Choose another.", "slot-taken");
    const hourKey = Math.floor(now / 3_600_000);
    const dayKey = Math.floor(now / 86_400_000);
    const hourCount = usage.hourKey === hourKey ? Number(usage.hourCount ?? 0) : 0;
    const dayCount = usage.dayKey === dayKey ? Number(usage.dayCount ?? 0) : 0;
    // Today's callers only, so at most DAY_LIMIT entries.
    const byIp = usage.dayKey === dayKey ? sub(usage.byIp) : {};
    const from = ipKey(ip, deps.captchaSecret());
    const caller = sub(byIp[from]);
    const ipHour = caller.hourKey === hourKey ? Number(caller.hour ?? 0) : 0;
    const ipDay = Number(caller.day ?? 0);
    if (hourCount >= HOUR_LIMIT || dayCount >= DAY_LIMIT || ipHour >= IP_HOUR_LIMIT || ipDay >= IP_DAY_LIMIT) {
      throw refuse("resource-exhausted", "Online booking is very busy. Please call the clinic.", "busy");
    }
    const mine = await tx.phoneAppointments(`${c.base}/appointments`, phone, now - LONGEST_SLOT_MS, 50);
    if (mine.filter((a) => Number(a.end) > now && a.status !== "done").length >= PHONE_LIMIT) {
      throw refuse(
        "resource-exhausted",
        `This phone number already has ${PHONE_LIMIT} upcoming bookings. Please call the clinic.`,
        "phone-limit",
      );
    }
    await tx.set(apptPath, {
      date: day.date,
      start: slot.start,
      end: slot.end,
      patientId: null,
      patientName: name,
      phone,
      serialNo: null,
      status,
      note,
      createdBy: ONLINE,
      createdAt: now,
      consultationId: null,
    });
    await tx.set(`onlineBookings/${token}`, { clinicId: c.id, start: slot.start, createdAt: now });
    await tx.set(usagePath, {
      hourKey,
      hourCount: hourCount + 1,
      dayKey,
      dayCount: dayCount + 1,
      byIp: { ...byIp, [from]: { hourKey, hour: ipHour + 1, day: ipDay + 1 } },
    });
  });
  return { token, status };
}

const NOT_FOUND = () => new HttpsError("not-found", "We couldn't find this booking.");

async function findBooking(deps: Deps, data: Data) {
  const token = field(data, "token");
  if (typeof token !== "string" || !TOKEN.test(token)) throw NOT_FOUND();
  const ref = await deps.store.get(`onlineBookings/${token}`);
  if (!ref) throw NOT_FOUND();
  const base = `clinics/${str(ref.clinicId)}`;
  return {
    clinicId: str(ref.clinicId),
    base,
    createdAt: Number(ref.createdAt),
    live: `${base}/appointments/${ref.start}`,
    closed: `${base}/appointmentHistory/${ref.start}_${ref.createdAt}`,
  };
}

/** The slot may have been re-booked since: only the same createdAt is this patient's appointment. */
const isMine = (a: Doc | null, createdAt: number): a is Doc =>
  !!a && a.createdAt === createdAt && a.createdBy === ONLINE;
const cancellable = (a: Doc, now: number) =>
  (a.status === "booked" || a.status === "requested") && Number(a.start) > now;

export async function getOnlineBooking(deps: Deps, data: Data): Promise<OnlineBookingView> {
  const b = await findBooking(deps, data);
  const [live, closed, clinic, branding] = await Promise.all([
    deps.store.get(b.live),
    deps.store.get(b.closed),
    deps.store.get(b.base),
    deps.store.get(`${b.base}/settings/branding`),
  ]);
  const a = isMine(live, b.createdAt) ? live : closed;
  if (!a) throw NOT_FOUND();
  const now = deps.now();
  const pub = publicClinic(clinic, branding);
  const expired = a.status === "requested" && Number(a.start) <= now;
  return {
    clinicId: b.clinicId,
    clinicName: pub.name,
    clinicPhone: pub.phone,
    logoDataUrl: pub.logoDataUrl,
    primaryColor: pub.primaryColor,
    timeZone: pub.timeZone,
    start: Number(a.start),
    end: Number(a.end),
    status: expired ? "expired" : (a.status as OnlineStatus),
    canCancel: cancellable(a, now),
  };
}

export async function cancelOnlineBooking(deps: Deps, data: Data): Promise<OnlineBookingView> {
  const b = await findBooking(deps, data);
  await deps.store.transaction(async (tx) => {
    const a = await tx.get(b.live);
    const now = deps.now();
    if (!isMine(a, b.createdAt) || !cancellable(a, now)) {
      throw refuse("failed-precondition", "This booking can't be cancelled online. Please call the clinic.", "cannot-cancel");
    }
    await tx.set(b.closed, { ...a, status: "cancelled", closedAt: now, closedBy: ONLINE });
    await tx.delete(b.live);
  });
  return getOnlineBooking(deps, data);
}
