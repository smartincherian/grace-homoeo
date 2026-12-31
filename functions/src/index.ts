import { setGlobalOptions } from "firebase-functions/v2";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { onDocumentDeleted } from "firebase-functions/v2/firestore";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { realDeps, type Deps } from "./deps.js";
import * as h from "./handlers.js";
import * as online from "./onlineBooking.js";
import { confirmPassword as confirmOwnPassword, preparePassword as prepare } from "./passwordAccess.js";
import { clientIp } from "./ipLimit.js";
import { safeClinicId, safePatientId } from "./logIds.js";

setGlobalOptions({ region: "asia-south1", maxInstances: 5 });

let cached: Deps | undefined;
const deps = (): Deps => (cached ??= realDeps());

const GENERIC = "The summary couldn't be generated, try again.";

/** Runs a handler; HttpsError passes through, anything else becomes a generic internal error. Never logs messages. */
async function run<T>(
  name: string,
  data: { clinicId?: unknown; patientId?: unknown } | undefined,
  fn: () => Promise<T>,
  generic = GENERIC,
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
    logger.info(name, { ...ids, ok: false, code });
    if (e instanceof HttpsError) throw e;
    throw new HttpsError("internal", generic);
  }
}

export const saveAiKey = onCall({ enforceAppCheck: false }, (req) =>
  run("saveAiKey", req.data, () => h.saveAiKey(deps(), req.auth, req.data)),
);
export const removeAiKey = onCall({ enforceAppCheck: false }, (req) =>
  run("removeAiKey", req.data, () => h.removeAiKey(deps(), req.auth, req.data)),
);
export const summarizePatient = onCall({ enforceAppCheck: false }, (req) =>
  run("summarize", req.data, () => h.summarizePatient(deps(), req.auth, req.data)),
);

// Public (no sign-in): the patient booking link. Handlers do their own checks;
// logs carry the clinic id and outcome only, never the token or patient details.
const turnstileSecret = defineSecret("TURNSTILE_SECRET");
const BOOKING_GENERIC = "Something went wrong. Please try again.";
export const getBookingPage = onCall((req) =>
  run("getBookingPage", req.data, () => online.getBookingPage(deps(), req.data), BOOKING_GENERIC),
);
export const bookOnline = onCall({ secrets: [turnstileSecret] }, (req) =>
  run("bookOnline", req.data, () => online.bookOnline(deps(), clientIp(req.rawRequest), req.data), BOOKING_GENERIC),
);
export const getOnlineBooking = onCall((req) =>
  run("getOnlineBooking", undefined, () => online.getOnlineBooking(deps(), req.data), BOOKING_GENERIC),
);
export const cancelOnlineBooking = onCall((req) =>
  run("cancelOnlineBooking", undefined, () => online.cancelOnlineBooking(deps(), req.data), BOOKING_GENERIC),
);

// Public: the first step of "Create account" and "Forgot password".
export const preparePassword = onCall({ secrets: [turnstileSecret] }, (req) =>
  run("preparePassword", undefined, () => prepare(deps(), clientIp(req.rawRequest), req.data), BOOKING_GENERIC),
);
export const confirmPassword = onCall((req) =>
  run("confirmPassword", undefined, () => confirmOwnPassword(deps(), req.auth), BOOKING_GENERIC),
);

export const cleanupClinic = onDocumentDeleted("clinics/{clinicId}", (e) =>
  h.cleanupClinic(deps(), e.params.clinicId),
);
