import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "../../lib/firebase";
import { CLINICS } from "../../lib/clinic";
import { ALLOWED_EMAILS, normalizeEmail } from "../../lib/access";
import { INVITES } from "../../lib/seats";

export interface Invite {
  id: string;
  clinicId: string;
  clinicName: string;
  seat: string;
  invitedBy: string;
}

/** Clinics that have invited this (signed-in) person. */
export async function listMyInvites(email: string): Promise<Invite[]> {
  const snap = await getDocs(
    query(collection(db, INVITES), where("email", "==", normalizeEmail(email))),
  );
  return snap.docs.map((d) => {
    const { clinicId, clinicName, seat, invitedBy } = d.data();
    return { id: d.id, clinicId, clinicName, seat, invitedBy };
  });
}

/** Joins the clinic: takes the held seat, writes the allow-list entry, clears the invite. */
export async function acceptInvite(i: Invite, email: string): Promise<void> {
  const me = normalizeEmail(email);
  const batch = writeBatch(db);
  batch.set(doc(db, CLINICS, i.clinicId, "seats", i.seat), { email: me });
  batch.set(doc(db, ALLOWED_EMAILS, me), {
    email: me,
    clinicId: i.clinicId,
    seat: i.seat,
    addedAt: Date.now(),
    addedBy: i.invitedBy,
  });
  batch.delete(doc(db, INVITES, i.id));
  await batch.commit();
}

/** Says no: the clinic gets its seat back. */
export async function declineInvite(i: Invite): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, CLINICS, i.clinicId, "seats", i.seat));
  batch.delete(doc(db, INVITES, i.id));
  await batch.commit();
}
