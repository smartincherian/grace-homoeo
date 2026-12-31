#!/usr/bin/env node
/**
 * One-off, BEFORE releasing the rules that need the `mailbox` claim: marks the
 * password accounts already in use as confirmed (functions/src/passwordAccess.ts),
 * so nobody is locked out. Only verified accounts on the allow list, plus the
 * superadmin. Check the printed list first: an account you don't recognise may
 * have been registered by someone else. Safe to re-run.
 *
 *   npm run backfill:claims -- --dry-run --project grace-homoeo
 *
 * Wait an hour after the real run (saved sign-ins refresh hourly), then release.
 */
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

const SUPERADMIN = "smartin.cherian@gmail.com";
const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const at = args.indexOf("--project");
const projectId = at >= 0 ? args[at + 1] : undefined;
if (!projectId) {
  console.error("Usage: backfill-mailbox-claims --project <id> [--dry-run]");
  process.exit(1);
}
initializeApp({ credential: applicationDefault(), projectId });
const auth = getAuth();
const entries = await getFirestore().collection("allowedEmails").get();
const emails = new Set([SUPERADMIN, ...entries.docs.map((d) => d.id)]);

let changed = 0;
for (const email of emails) {
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch (e) {
    if (e.code === "auth/user-not-found") continue;
    throw e;
  }
  const hasPassword = user.providerData.some(
    (p) => p.providerId === "password",
  );
  if (!hasPassword || !user.emailVerified) continue;
  if (user.customClaims?.mailbox === email) continue;
  changed++;
  console.log(
    `${dryRun ? "would confirm" : "confirming"} ${email}  created ${user.metadata.creationTime}  last sign-in ${user.metadata.lastSignInTime}`,
  );
  if (!dryRun)
    await auth.setCustomUserClaims(user.uid, {
      ...user.customClaims,
      mailbox: email,
    });
}
console.log(
  `${changed} password account(s) ${dryRun ? "to confirm" : "confirmed"}.`,
);
