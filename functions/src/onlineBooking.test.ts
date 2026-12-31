import { describe, it, expect } from "vitest";
import {
  bookOnline as bookFrom,
  cancelOnlineBooking,
  getBookingPage,
  getOnlineBooking,
  normalizePhone,
} from "./onlineBooking.js";
import { cleanupClinic } from "./handlers.js";
import type { Deps, Store } from "./deps.js";
import { clientIp, ipKey } from "./ipLimit.js";

/** Each call from its own address unless a test says otherwise. */
let caller = 0;
const bookOnline = (deps: Deps, data: Parameters<typeof bookFrom>[2]) => bookFrom(deps, `10.0.0.${++caller}`, data);

type Docs = Record<string, Record<string, unknown>>;
// Monday 2026-11-02 08:00 Kolkata.
const NOW = Date.UTC(2026, 10, 2, 2, 30);
const DAY = Date.UTC(2026, 10, 1, 18, 30);
const AT_930 = Date.UTC(2026, 10, 2, 4, 0);
const AT_945 = AT_930 + 15 * 60_000;
const WEEK = 7 * 86_400_000;

const base = (mode = "instant"): Docs => ({
  "clinics/c1": { name: "One", ownerEmail: "o@x.com", timeZone: "Asia/Kolkata" },
  "clinics/c1/settings/schedule": {
    slotMinutes: 15,
    weekly: { mon: [{ start: "09:30", end: "10:00" }] },
    holidays: [],
  },
  "clinics/c1/settings/onlineBooking": { enabled: true, confirmMode: mode },
  "clinics/c1/settings/branding": {
    displayName: "Sunrise",
    logoDataUrl: "",
    primaryColor: "#112233",
    contact: { phone: "0481 1", address: "Kottayam", email: "secret@x.com" },
  },
});

function make(docs: Docs = base(), opts: { captcha?: boolean; secret?: string; verify?: object; httpStatus?: number; hosts?: string[] | null } = {}) {
  const m = new Map(Object.entries(docs));
  const clock = { now: NOW };
  let n = 0;
  const rows = (col: string) =>
    [...m.entries()]
      .filter(([p]) => p.startsWith(col + "/") && !p.slice(col.length + 1).includes("/"))
      .map(([, d]) => d);
  const query: Store["query"] = async (c, f, v) => rows(c).filter((d) => d[f] === v);
  const ranges: { from: number; to: number; max: number }[] = [];
  const phoneReads: { from: number; max: number }[] = [];
  const store: Store = {
    get: async (p) => m.get(p) ?? null,
    set: async (p, d) => void m.set(p, d),
    delete: async (p) => void m.delete(p),
    query,
    queryRange: async (c, f, from, to, max) => {
      ranges.push({ from, to, max });
      return rows(c).filter((d) => Number(d[f]) >= from && Number(d[f]) < to).slice(0, max);
    },
    deleteWhere: async (c, f, v) => {
      for (const [p, d] of [...m.entries()]) if (p.startsWith(c + "/") && d[f] === v) m.delete(p);
    },
    transaction: async (fn) =>
      fn({
        get: store.get,
        set: store.set,
        delete: store.delete,
        phoneAppointments: async (c, phone, from, max) => {
          phoneReads.push({ from, max });
          return rows(c).filter((d) => d.phone === phone && Number(d.start) >= from).slice(0, max);
        },
      }),
  };
  const calls: { url: string; body: string }[] = [];
  const deps: Deps = {
    store,
    users: {} as Deps["users"],
    kms: { encrypt: async (p) => p, decrypt: async (c) => c },
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: String(init?.body) });
      return new Response(
        JSON.stringify({ success: opts.captcha ?? true, action: "booking", hostname: "gracemedica.web.app", ...opts.verify }),
        { status: opts.httpStatus ?? 200 },
      );
    }) as unknown as typeof fetch,
    now: () => clock.now,
    newToken: () => `token-${String(++n).padStart(26, "0")}`,
    captchaSecret: () => opts.secret ?? "s3cret",
    captchaHosts: () => (opts.hosts === undefined ? ["gracemedica.web.app"] : opts.hosts),
  };
  return { deps, m, clock, calls, ranges, phoneReads };
}
const req = (over: Record<string, unknown> = {}) => ({
  clinicId: "c1",
  start: AT_930,
  name: " Asha ",
  phone: "98765 43210",
  note: "Fever",
  captcha: "ok",
  ...over,
});
const fail = (p: Promise<unknown>) =>
  p.then(() => ({ code: "none", reason: "" }), (e) => ({ code: e.code, reason: e.details?.reason ?? "" }));

describe("normalizePhone", () => {
  it.each(["+91 98765-43210", "098765 43210", "9876543210", "919876543210", "(98765) 43210"])(
    "%s is one number",
    (v) => expect(normalizePhone(v)).toBe("9876543210"),
  );
  it("keeps other countries with a plus", () => expect(normalizePhone("+971 50 123 4567")).toBe("+971501234567"));
  it.each(["", "12345", "1234567890", "abcdefghij", null, 9876543210])("%s is refused", (v) =>
    expect(normalizePhone(v)).toBeNull(),
  );
});

describe("getBookingPage", () => {
  it("returns public clinic details and free times only", async () => {
    const { deps } = make({
      ...base("approve"),
      [`clinics/c1/appointments/${AT_930}`]: { start: AT_930, end: AT_945, patientName: "Private Person", phone: "9" },
    });
    const p = await getBookingPage(deps, { clinicId: "c1" });
    if (!p.open) throw new Error("closed");
    expect(p).toMatchObject({ name: "Sunrise", primaryColor: "#112233", confirmMode: "approve", phone: "0481 1", address: "Kottayam" });
    expect(p.days[0]).toEqual({ date: DAY, slots: [AT_945] });
    expect(JSON.stringify(p)).not.toMatch(/Private|secret@|o@x/);
  });

  it("answers closed identically for every reason", async () => {
    const cases: Docs[] = [
      {},
      { ...base(), "clinics/c1": { name: "One", active: false } },
      { ...base(), "clinics/c1": { name: "One", trialEndsAt: NOW - 1, authorized: false } },
      { ...base(), "clinics/c1/settings/onlineBooking": { enabled: false, confirmMode: "instant" } },
      { ...base(), "clinics/c1/settings/onlineBooking": { enabled: true, confirmMode: "other" } },
      { ...base(), "clinics/c1/settings/schedule": { slotMinutes: 15, weekly: {}, holidays: [] } },
    ];
    for (const d of cases) expect(await getBookingPage(make(d).deps, { clinicId: "c1" })).toEqual({ open: false });
    expect(await getBookingPage(make().deps, { clinicId: "../x" })).toEqual({ open: false });
    expect(await getBookingPage(make().deps, null)).toEqual({ open: false });
  });
});

describe("bookOnline", () => {
  it("instant: writes a booked appointment in the usual shape", async () => {
    const { deps, m, calls } = make();
    const r = await bookOnline(deps, req());
    expect(r.status).toBe("booked");
    expect(m.get(`clinics/c1/appointments/${AT_930}`)).toEqual({
      date: DAY, start: AT_930, end: AT_945, patientId: null, patientName: "Asha", phone: "9876543210",
      serialNo: null, status: "booked", note: "Fever", createdBy: "online", createdAt: NOW, consultationId: null,
    });
    expect(m.get(`onlineBookings/${r.token}`)).toEqual({ clinicId: "c1", start: AT_930, createdAt: NOW });
    expect(calls[0].url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
  });

  it("approve: writes a request that holds the slot", async () => {
    const { deps, m } = make(base("approve"));
    expect((await bookOnline(deps, req())).status).toBe("requested");
    expect(m.get(`clinics/c1/appointments/${AT_930}`)!.status).toBe("requested");
    const p = await getBookingPage(deps, { clinicId: "c1" });
    expect(p.open && p.days[0].slots).toEqual([AT_945]);
    expect(await fail(bookOnline(deps, req({ phone: "9876500000" })))).toEqual({ code: "already-exists", reason: "slot-taken" });
  });

  it("refuses bad details", async () => {
    const { deps, m } = make();
    for (const over of [{ name: " " }, { name: "x".repeat(81) }, { phone: "12" }, { note: "x".repeat(201) }, { start: "1" }, { captcha: "" }])
      expect((await fail(bookOnline(deps, req(over)))).code).toBe("invalid-argument");
    expect(m.has(`clinics/c1/appointments/${AT_930}`)).toBe(false);
  });

  it("refuses times that are not free slots of the current hours", async () => {
    const { deps } = make();
    for (const start of [AT_930 + 60_000, AT_930 - WEEK, AT_930 + 5 * WEEK, AT_930 + 86_400_000])
      expect(await fail(bookOnline(deps, req({ start })))).toEqual({ code: "failed-precondition", reason: "slot-gone" });
  });

  it("refuses when booking was switched off meanwhile", async () => {
    const { deps } = make({ ...base(), "clinics/c1/settings/onlineBooking": { enabled: false, confirmMode: "instant" } });
    expect(await fail(bookOnline(deps, req()))).toEqual({ code: "failed-precondition", reason: "closed" });
  });

  it("fails closed without a passing bot check", async () => {
    expect((await fail(bookOnline(make(base(), { captcha: false }).deps, req()))).reason).toBe("captcha");
    const none = make(base(), { secret: "" });
    expect((await fail(bookOnline(none.deps, req()))).code).toBe("internal");
    expect(none.calls).toHaveLength(0);
  });

  it("refuses a pass from another form, another site, or a failed check", async () => {
    for (const o of [{ verify: { action: "login" } }, { verify: { hostname: "evil.example" } }, { verify: { hostname: undefined } }, { httpStatus: 500 }])
      expect((await fail(bookOnline(make(base(), o).deps, req()))).reason).toBe("captcha");
    const down = make();
    down.deps.fetch = (async () => { throw new Error("timeout"); }) as unknown as typeof fetch;
    expect((await fail(bookOnline(down.deps, req()))).reason).toBe("captcha");
    // Cloudflare's test keys (emulator only) report neither.
    const emu = make(base(), { hosts: null, verify: { action: undefined, hostname: "example.com" } });
    expect((await bookOnline(emu.deps, req())).status).toBe("booked");
  });

  it("allows two upcoming bookings per phone, however it is typed", async () => {
    const { deps, clock } = make();
    await bookOnline(deps, req());
    await bookOnline(deps, req({ start: AT_945, phone: "+91 98765-43210" }));
    expect(await fail(bookOnline(deps, req({ start: AT_930 + WEEK, phone: "098765 43210" })))).toEqual({
      code: "resource-exhausted", reason: "phone-limit",
    });
    await bookOnline(deps, req({ start: AT_930 + WEEK, phone: "9876500000" }));
    clock.now = AT_945 + 15 * 60_000; // both over
    await bookOnline(deps, req({ start: AT_945 + WEEK }));
  });

  it("caps a clinic at 30 an hour and 100 a day", async () => {
    const hour = Math.floor(NOW / 3_600_000);
    const day = Math.floor(NOW / 86_400_000);
    const at = (hourCount: number, dayCount: number) =>
      make({ ...base(), "onlineBookingUsage/c1": { hourKey: hour, hourCount, dayKey: day, dayCount } }).deps;
    expect((await fail(bookOnline(at(30, 30), req()))).reason).toBe("busy");
    expect((await fail(bookOnline(at(0, 100), req()))).reason).toBe("busy");
    expect((await bookOnline(at(29, 99), req())).status).toBe("booked");
  });
});

describe("one caller can't take over", () => {
  const hour = Math.floor(NOW / 3_600_000);
  const day = Math.floor(NOW / 86_400_000);
  const used = (byIp: object) =>
    make({ ...base(), "onlineBookingUsage/c1": { hourKey: hour, hourCount: 5, dayKey: day, dayCount: 5, byIp } });
  const me = ipKey("1.2.3.4", "s3cret");

  it("caps one address per hour and per day, and nobody else", async () => {
    for (const mine of [{ hourKey: hour, hour: 10, day: 10 }, { hourKey: hour - 1, hour: 9, day: 20 }]) {
      const { deps } = used({ [me]: mine });
      expect((await fail(bookFrom(deps, "1.2.3.4", req()))).reason).toBe("busy");
      expect((await bookFrom(deps, "1.2.3.5", req())).status).toBe("booked");
    }
    const { deps, m } = used({ [me]: { hourKey: hour - 1, hour: 10, day: 12 } });
    await bookFrom(deps, "1.2.3.4", req());
    expect(m.get("onlineBookingUsage/c1")!.byIp).toEqual({ [me]: { hourKey: hour, hour: 1, day: 13 } });
    expect(JSON.stringify([...m])).not.toContain("1.2.3.4");
  });

  it("bounds what it reads", async () => {
    const { deps, ranges, phoneReads } = make();
    await getBookingPage(deps, { clinicId: "c1" });
    expect(ranges).toEqual([{ from: NOW, to: NOW + 31 * 86_400_000, max: 4000 }]);
    await bookOnline(deps, req());
    expect(phoneReads).toEqual([{ from: NOW - 2 * 3_600_000, max: 50 }]);
  });

  it("doesn't look the phone up for a taken slot or a used-up quota", async () => {
    const taken = make({ ...base(), [`clinics/c1/appointments/${AT_930}`]: { start: AT_930, end: AT_945 } });
    expect((await fail(bookOnline(taken.deps, req()))).reason).toBe("slot-taken");
    const busy = make({ ...base(), "onlineBookingUsage/c1": { hourKey: hour, hourCount: 30, dayKey: day, dayCount: 30 } });
    expect((await fail(bookOnline(busy.deps, req()))).reason).toBe("busy");
    expect([...taken.phoneReads, ...busy.phoneReads]).toEqual([]);
  });

  it("reads the address Google added, not one the caller made up", () => {
    expect(clientIp({ headers: { "x-forwarded-for": "6.6.6.6, 1.2.3.4" } })).toBe("1.2.3.4");
    expect(clientIp({ headers: {}, socket: { remoteAddress: "::1" } })).toBe("::1");
    expect(ipKey("2001:db8:0:1::5", "k")).toBe(ipKey("2001:0db8:0:1:aaaa:bbbb:cccc:dddd", "k"));
    expect(ipKey("2001:db8:0:1::5", "k")).not.toBe(ipKey("2001:db8:0:2::5", "k"));
  });
});

describe("status and cancel", () => {
  it("follows booked, cancelled by the patient, and frees the slot", async () => {
    const { deps, m } = make();
    const { token } = await bookOnline(deps, req());
    expect(await getOnlineBooking(deps, { token })).toMatchObject({
      status: "booked", start: AT_930, clinicName: "Sunrise", clinicId: "c1", canCancel: true,
    });
    expect((await cancelOnlineBooking(deps, { token })).status).toBe("cancelled");
    expect(m.has(`clinics/c1/appointments/${AT_930}`)).toBe(false);
    expect(m.get(`clinics/c1/appointmentHistory/${AT_930}_${NOW}`)).toMatchObject({
      status: "cancelled", closedBy: "online", closedAt: NOW, patientName: "Asha",
    });
    expect(await getOnlineBooking(deps, { token })).toMatchObject({ status: "cancelled", canCancel: false });
  });

  it("an old link never shows or cancels the next patient's booking", async () => {
    const { deps, clock } = make();
    const first = await bookOnline(deps, req());
    await cancelOnlineBooking(deps, { token: first.token });
    clock.now += 1000;
    const second = await bookOnline(deps, req({ name: "Binu", phone: "9876500000" }));
    expect((await getOnlineBooking(deps, { token: first.token })).status).toBe("cancelled");
    expect((await fail(cancelOnlineBooking(deps, { token: first.token }))).reason).toBe("cannot-cancel");
    expect((await getOnlineBooking(deps, { token: second.token })).status).toBe("booked");
  });

  it("shows declined, expired requests, and works while the clinic is closed", async () => {
    const { deps, m, clock } = make(base("approve"));
    const { token } = await bookOnline(deps, req());
    m.set("clinics/c1/settings/onlineBooking", { enabled: false, confirmMode: "approve" });
    m.set("clinics/c1", { name: "One", active: false });
    expect((await getOnlineBooking(deps, { token })).status).toBe("requested");
    clock.now = AT_945;
    expect(await getOnlineBooking(deps, { token })).toMatchObject({ status: "expired", canCancel: false });
    const a = m.get(`clinics/c1/appointments/${AT_930}`)!;
    m.delete(`clinics/c1/appointments/${AT_930}`);
    m.set(`clinics/c1/appointmentHistory/${AT_930}_${NOW}`, { ...a, status: "declined" });
    expect((await getOnlineBooking(deps, { token })).status).toBe("declined");
  });

  it("cannot cancel once arrived or started", async () => {
    const { deps, m, clock } = make();
    const { token } = await bookOnline(deps, req());
    m.set(`clinics/c1/appointments/${AT_930}`, { ...m.get(`clinics/c1/appointments/${AT_930}`)!, status: "arrived" });
    expect((await fail(cancelOnlineBooking(deps, { token }))).reason).toBe("cannot-cancel");
    m.set(`clinics/c1/appointments/${AT_930}`, { ...m.get(`clinics/c1/appointments/${AT_930}`)!, status: "booked" });
    clock.now = AT_930;
    expect((await fail(cancelOnlineBooking(deps, { token }))).reason).toBe("cannot-cancel");
  });

  it("unknown or malformed tokens are not found", async () => {
    const { deps } = make();
    for (const token of ["", "a/b", "token-00000000000000000000000099", 5])
      expect((await fail(getOnlineBooking(deps, { token }))).code).toBe("not-found");
  });

  it("deleting a clinic removes its tokens and counters", async () => {
    const { deps, m } = make();
    await bookOnline(deps, req());
    await cleanupClinic(deps, "c1");
    expect([...m.keys()].filter((k) => k.startsWith("onlineBooking"))).toEqual([]);
  });
});
