import { getDoc, type DocumentReference } from "firebase/firestore";
import { clinicDoc } from "./clinic";

const APPOINTMENTS = "appointments";

/**
 * Best-effort linking: the appointment ref to update alongside a patient or
 * consultation save, or null when it is gone (cancelled meanwhile), already
 * done, still an unanswered request, or unreadable (offline). A missing appointment must never block saving
 * the patient/consultation.
 */
export async function linkableAppointment(
  clinic: string,
  appointmentId: string,
): Promise<DocumentReference | null> {
  const ref = clinicDoc(APPOINTMENTS, appointmentId, clinic);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const status = snap.data()?.status;
    return status === "done" || status === "requested" ? null : ref;
  } catch {
    return null;
  }
}

/** Appointment fields clamped to what the Firestore rules accept. */
export function clampedLink(p: {
  patientName: string;
  phone?: string;
  serialNo: number;
}) {
  return {
    patientName: p.patientName.slice(0, 80),
    ...(p.phone === undefined ? {} : { phone: p.phone.slice(0, 20) }),
    serialNo: Number.isInteger(p.serialNo) ? p.serialNo : null,
  };
}
