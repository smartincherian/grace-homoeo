import { setGlobalOptions } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { realDeps, type Deps } from "./deps.js";
import * as h from "./handlers.js";
import * as online from "./onlineBooking.js";
import { clientIp } from "./ipLimit.js";
import { safeClinicId, safePatientId } from "./logIds.js";

setGlobalOptions({ region: "asia-south1", maxInstances: 5 });

let cached: Deps | undefined;
const deps = (): Deps => (cached ??= realDeps());

const SUMMARY_FAILED = "The summary couldn't be generated, try again.";
const SAVE_FAILED = "The key couldn't be saved, try again.";
const REMOVE_FAILED = "The key couldn't be removed, try again.";

/** Runs a handler; HttpsError passes through, anything else becomes an internal error with `fallback` as its message. Never logs messages. */
async function run<T>(
  name: string,
  fallback: string,
  data: { clinicId?: unknown; patientId?: unknown } | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  const ids = {
    clinicId: safeClinicId(data?.clinicId),
    patientId: safePatientId(data?.patientId),
  };
  try {
    const res = await fn();
    logger.info(name, { ...ids, ok: true });
    return res;
  } catch (e) {
    const code = e instanceof HttpsError ? e.code : (e as { name?: string })?.name ?? "unknown";
    // gRPC/Node error code only (e.g. 7, "ERR_..."), never the message.
    const raw = (e as { code?: unknown })?.code;
    const cause = e instanceof HttpsError ? undefined : typeof raw === "number" || (typeof raw === "string" && /^[\w.-]{1,40}$/.test(raw)) ? raw : undefined;
    // Our own reason codes from HttpsError details (e.g. "bad-json:MAX_TOKENS"), never messages.
    const r = e instanceof HttpsError ? (e.details as { reason?: unknown } | undefined)?.reason : undefined;
    const reason = typeof r === "string" && /^[\w:.-]{1,60}$/.test(r) ? r : undefined;
    logger.info(name, { ...ids, ok: false, code, cause, reason });
    if (e instanceof HttpsError) throw e;
    throw new HttpsError("internal", fallback);
  }
}

export const saveAiKey = onCall({ enforceAppCheck: false }, (req) =>
  run("saveAiKey", SAVE_FAILED, req.data, () => h.saveAiKey(deps(), req.auth, req.data)),
);
export const removeAiKey = onCall({ enforceAppCheck: false }, (req) =>
  run("removeAiKey", REMOVE_FAILED, req.data, () => h.removeAiKey(deps(), req.auth, req.data)),
);
export const summarizePatient = onCall({ enforceAppCheck: false }, (req) =>
  run("summarize", SUMMARY_FAILED, req.data, () => h.summarizePatient(deps(), req.auth, req.data)),
);

// Public (no sign-in): the patient booking link. Handlers do their own checks;
// logs carry the clinic id and outcome only, never the token or patient details.
const turnstileSecret = defineSecret("TURNSTILE_SECRET");
const BOOKING_FAILED = "Something went wrong. Please try again.";
export const getBookingPage = onCall((req) =>
  run("getBookingPage", BOOKING_FAILED, req.data, () => online.getBookingPage(deps(), req.data)),
);
export const bookOnline = onCall({ secrets: [turnstileSecret] }, (req) =>
  run("bookOnline", BOOKING_FAILED, req.data, () => online.bookOnline(deps(), clientIp(req.rawRequest), req.data)),
);
export const getOnlineBooking = onCall((req) =>
  run("getOnlineBooking", BOOKING_FAILED, undefined, () => online.getOnlineBooking(deps(), req.data)),
);
export const cancelOnlineBooking = onCall((req) =>
  run("cancelOnlineBooking", BOOKING_FAILED, undefined, () => online.cancelOnlineBooking(deps(), req.data)),
);

export const cleanupClinic = onDocumentDeleted("clinics/{clinicId}", (e) =>
  h.cleanupClinic(deps(), e.params.clinicId),
);
