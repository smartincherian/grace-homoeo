import {
  collection,
  doc,
  getDocs,
  updateDoc,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { db } from "./firebase";
import { ALLOWED_EMAILS, SUPERADMIN_EMAIL, normalizeEmail } from "./access";
import { CLINICS } from "./clinic";

export type SeatId = "1" | "2" | "3";
export const SEAT_IDS: readonly SeatId[] = ["1", "2", "3"];

export interface Seat {
  seat: SeatId;
  email: string;
  /** Invited, not accepted yet: holds the seat but has no access. */
  pending?: boolean;
}

export type SeatErrorCode =
  | "full"
  | "duplicate"
  | "superadmin"
  | "invalid"
  | "unavailable"
  | "owner"
  | "blocked";

export class SeatError extends Error {
  code: SeatErrorCode;
  constructor(code: SeatErrorCode) {
    super(code);
    this.name = "SeatError";
    this.code = code;
  }
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SEATS = "seats";
export const INVITES = "invites";

/** A clinic's occupied seats, sorted by seat id. */
export async function listSeats(clinicId: string): Promise<Seat[]> {
  const snap = await getDocs(collection(db, CLINICS, clinicId, SEATS));
  return snap.docs
    .map((d) => {
      const data = d.data() as DocumentData;
      return {
        seat: d.id as SeatId,
        email: (data.email as string) ?? "",
        ...(data.pending === true ? { pending: true } : {}),
      };
    })
    .sort((a, b) => a.seat.localeCompare(b.seat));
}

/** The normalized email and the lowest free seat for it, or a SeatError. */
function placeFor(email: string, seats: Seat[]): Seat {
  const id = normalizeEmail(email);
  if (!EMAIL_RE.test(id)) throw new SeatError("invalid");
  if (id === SUPERADMIN_EMAIL) throw new SeatError("superadmin");
  if (seats.some((s) => s.email === id)) throw new SeatError("duplicate");
  const free = SEAT_IDS.find((s) => !seats.some((t) => t.seat === s));
  if (!free) throw new SeatError("full");
  return { seat: free, email: id };
}

async function commitOr(
  code: SeatErrorCode,
  commit: () => Promise<void>,
): Promise<void> {
  try {
    await commit();
  } catch (e) {
    if ((e as { code?: string }).code === "permission-denied") {
      throw new SeatError(code);
    }
    throw e;
  }
}

/**
 * Gives `email` the lowest free seat at once: one batch writing the seat doc
 * and the allow-list entry (superadmin only; owners invite instead). `seats`
 * is the clinic's current occupied seats.
 */
export async function addUser(
  clinicId: string,
  email: string,
  addedBy: string,
  seats: Seat[],
): Promise<Seat> {
  const { seat: free, email: id } = placeFor(email, seats);

  const batch = writeBatch(db);
  batch.set(doc(db, CLINICS, clinicId, SEATS, free), { email: id });
  batch.set(doc(db, ALLOWED_EMAILS, id), {
    email: id,
    clinicId,
    seat: free,
    addedAt: Date.now(),
    addedBy,
  });
  // Rules reject the write when the clinic is full or the email is taken elsewhere.
  await commitOr("unavailable", () => batch.commit());
  return { seat: free, email: id };
}

/** Holds the lowest free seat for `email` until they accept or decline. */
export async function inviteUser(
  clinic: { id: string; name: string },
  email: string,
  invitedBy: string,
  seats: Seat[],
): Promise<Seat> {
  const place = placeFor(email, seats);
  const batch = writeBatch(db);
  batch.set(doc(db, CLINICS, clinic.id, SEATS, place.seat), {
    email: place.email,
    pending: true,
  });
  batch.set(doc(db, INVITES, `${clinic.id}_${place.seat}`), {
    email: place.email,
    clinicId: clinic.id,
    clinicName: clinic.name,
    seat: place.seat,
    invitedAt: Date.now(),
    invitedBy,
  });
  await commitOr("unavailable", () => batch.commit());
  return { ...place, pending: true };
}

/** Frees a seat: one batch deleting the seat doc with the allow-list entry or the invitation. */
export async function removeUser(
  clinicId: string,
  seat: Seat,
  ownerEmail: string | undefined,
): Promise<void> {
  if (ownerEmail && seat.email === normalizeEmail(ownerEmail)) {
    throw new SeatError("owner");
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, CLINICS, clinicId, SEATS, seat.seat));
  batch.delete(
    seat.pending
      ? doc(db, INVITES, `${clinicId}_${seat.seat}`)
      : doc(db, ALLOWED_EMAILS, seat.email),
  );
  // Refused for someone the superadmin turned off: only they can remove them.
  await commitOr("blocked", () => batch.commit());
}

export async function setOwner(clinicId: string, email: string): Promise<void> {
  await updateDoc(doc(db, CLINICS, clinicId), {
    ownerEmail: normalizeEmail(email),
  });
}
