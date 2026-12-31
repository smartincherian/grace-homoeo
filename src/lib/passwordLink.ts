import { sendPasswordResetEmail } from "firebase/auth";
import { httpsCallable } from "firebase/functions";
import { auth, functions } from "./firebase";
import { normalizeEmail } from "./access";

/**
 * Emails a link to choose a password. The function first makes sure any
 * password someone else set for this address stops working; `create` also makes
 * the account when there is none. Never says whether the account existed.
 */
export async function sendPasswordLink(
  email: string,
  create = false,
): Promise<void> {
  const target = normalizeEmail(email);
  await httpsCallable(functions, "preparePassword")({ email: target, create });
  try {
    await sendPasswordResetEmail(auth, target);
  } catch (err) {
    if ((err as { code?: string }).code !== "auth/user-not-found") throw err;
  }
}

/** Lets a password that a Google user just set on their own account count. */
export async function confirmOwnPassword(): Promise<void> {
  await httpsCallable(functions, "confirmPassword")();
}

/** What to tell someone when the link couldn't be sent. */
export function passwordLinkError(err: unknown): string {
  switch ((err as { code?: string } | null)?.code) {
    case "functions/invalid-argument":
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "functions/resource-exhausted":
    case "auth/too-many-requests":
      return "Too many tries. Please try again later.";
    default:
      return "Could not send the email. Please try again.";
  }
}
