import { randomBytes } from "node:crypto";
import { HttpsError } from "firebase-functions/v2/https";
import type { Deps } from "./deps.js";
import { countByIp } from "./ipLimit.js";

/**
 * Password sign-in counts only when the account carries this claim, equal to
 * its email (firestore.rules `verified`, access.ts). Anyone can register any
 * email with a password of their own and get the real owner to click the
 * verification link, so a verified email alone doesn't prove who chose the
 * password. The claim is set only after the old password is thrown away; the
 * new one can then be chosen only from a reset link sent to the mailbox.
 */
export const MAILBOX_CLAIM = "mailbox";
const EMAIL = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;
const HOUR_LIMIT = 20;

type Data = Record<string, unknown> | undefined | null;

/**
 * Public: gets an account ready for a "choose your password" email, which the
 * app then sends. Always answers the same, so it doesn't tell who has an account.
 */
export async function preparePassword(deps: Deps, ip: string, data: Data): Promise<{ ok: true }> {
  const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
  if (email.length > 254 || !EMAIL.test(email)) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }
  await countByIp(deps, ip, HOUR_LIMIT);

  const user = await deps.users.getByEmail(email);
  if (!user) {
    if (data?.create !== true) return { ok: true };
    const uid = await deps.users.create(email, randomPassword());
    if (uid) await deps.users.setClaims(uid, { [MAILBOX_CLAIM]: email });
    return { ok: true };
  }
  if (user.claims[MAILBOX_CLAIM] === email) return { ok: true };

  // Never confirmed: drop whatever someone else may have attached to it.
  const foreign = user.providers.filter((p) => p.id !== "password" && p.email !== email).map((p) => p.id);
  if (foreign.length || user.providers.some((p) => p.id === "password")) {
    await deps.users.secure(user.uid, randomPassword(), foreign);
  }
  await deps.users.setClaims(user.uid, { ...user.claims, [MAILBOX_CLAIM]: email });
  return { ok: true };
}

/** For someone signed in with Google who has just set a password on their own account. */
export async function confirmPassword(
  deps: Deps,
  auth: { uid: string; token: Record<string, unknown> } | undefined,
): Promise<{ ok: true }> {
  if (!auth) throw new HttpsError("unauthenticated", "Sign in to continue.");
  const provider = (auth.token.firebase as { sign_in_provider?: string } | undefined)?.sign_in_provider;
  const email = typeof auth.token.email === "string" ? auth.token.email.toLowerCase() : "";
  const user = email ? await deps.users.getByEmail(email) : null;
  const google = user?.providers.some((p) => p.id === "google.com" && p.email === email);
  if (provider !== "google.com" || auth.token.email_verified !== true || user?.uid !== auth.uid || !google) {
    throw new HttpsError("permission-denied", "Sign in with Google to set a password.");
  }
  await deps.users.setClaims(user.uid, { ...user.claims, [MAILBOX_CLAIM]: email });
  return { ok: true };
}

const randomPassword = () => randomBytes(32).toString("base64url");
