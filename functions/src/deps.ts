import { randomBytes } from "node:crypto";
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { KeyManagementServiceClient } from "@google-cloud/kms";
import { kmsCrypto, KMS_KEY } from "./crypto.js";

export const SUPER = "smartin.cherian@gmail.com";

/** Where the app is served; the Turnstile widget allows the same list. */
export const APP_HOSTS = ["gracemedica.web.app", "grace-homoeo.web.app"];

/** Thin wrapper over admin Firestore, easy to fake in tests. Paths are full document/collection paths. */
export interface Store {
  get(path: string): Promise<Record<string, unknown> | null>;
  set(path: string, data: Record<string, unknown>): Promise<void>;
  delete(path: string): Promise<void>;
  query(collection: string, field: string, value: string): Promise<Record<string, unknown>[]>;
  /** Up to `max` docs with `from` <= `field` < `to`, holding only `field`. */
  queryRange(collection: string, field: string, from: number, to: number, max: number): Promise<Record<string, unknown>[]>;
  deleteWhere(collection: string, field: string, value: string): Promise<void>;
  transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
export interface Tx extends Pick<Store, "get" | "set" | "delete"> {
  /** Up to `max` appointments of `phone` starting at or after `from`: only their end and status. */
  phoneAppointments(collection: string, phone: string, from: number, max: number): Promise<Record<string, unknown>[]>;
}

export interface AuthUser {
  uid: string;
  claims: Record<string, unknown>;
  providers: { id: string; email: string }[];
}
export interface Users {
  getByEmail(email: string): Promise<AuthUser | null>;
  /** Null when the email was registered in the meantime. */
  create(email: string, password: string): Promise<string | null>;
  setClaims(uid: string, claims: Record<string, unknown>): Promise<void>;
  /** Replaces the password, unlinks providers and ends every session. */
  secure(uid: string, password: string, unlink: string[]): Promise<void>;
}

export interface Deps {
  store: Store;
  users: Users;
  kms: {
    encrypt(plain: string, aad: string): Promise<string>;
    decrypt(cipher: string, aad: string): Promise<string>;
  };
  fetch: typeof fetch;
  now(): number;
  /** Unguessable id for a patient's booking link. */
  newToken(): string;
  /** Turnstile secret; "" when not configured (booking then fails closed). */
  captchaSecret(): string;
  /** Sites whose bot-check passes count; null skips the action/site check (emulator test keys). */
  captchaHosts(): string[] | null;
}

export function realDeps(): Deps {
  if (getApps().length === 0) initializeApp();
  const db = getFirestore();
  const store: Store = {
    async get(path) {
      const snap = await db.doc(path).get();
      return snap.exists ? (snap.data() as Record<string, unknown>) : null;
    },
    async set(path, data) {
      await db.doc(path).set(data);
    },
    async delete(path) {
      await db.doc(path).delete();
    },
    async query(collection, field, value) {
      const snap = await db.collection(collection).where(field, "==", value).get();
      return snap.docs.map((d) => d.data() as Record<string, unknown>);
    },
    async queryRange(collection, field, from, to, max) {
      const snap = await db
        .collection(collection)
        .where(field, ">=", from)
        .where(field, "<", to)
        .orderBy(field)
        .limit(max)
        .select(field)
        .get();
      return snap.docs.map((d) => d.data() as Record<string, unknown>);
    },
    async deleteWhere(collection, field, value) {
      for (;;) {
        const snap = await db.collection(collection).where(field, "==", value).limit(400).get();
        if (snap.empty) return;
        const batch = db.batch();
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    },
    transaction(fn) {
      return db.runTransaction((t) =>
        fn({
          async get(path) {
            const snap = await t.get(db.doc(path));
            return snap.exists ? (snap.data() as Record<string, unknown>) : null;
          },
          async set(path, data) {
            t.set(db.doc(path), data);
          },
          async delete(path) {
            t.delete(db.doc(path));
          },
          // Needs the phone + start index in firestore.indexes.json.
          async phoneAppointments(collection, phone, from, max) {
            const snap = await t.get(
              db
                .collection(collection)
                .where("phone", "==", phone)
                .where("start", ">=", from)
                .orderBy("start")
                .limit(max)
                .select("end", "status"),
            );
            return snap.docs.map((d) => d.data() as Record<string, unknown>);
          },
        }),
      );
    },
  };
  // Created lazily so importing this module needs no credentials.
  let client: KeyManagementServiceClient | undefined;
  const project = process.env.GCLOUD_PROJECT ?? process.env.GCP_PROJECT ?? "";
  const lazy = (): Deps["kms"] => kmsCrypto((client ??= new KeyManagementServiceClient()), KMS_KEY(project));
  const kms: Deps["kms"] = {
    encrypt: (plain, aad) => lazy().encrypt(plain, aad),
    decrypt: (cipher, aad) => lazy().decrypt(cipher, aad),
  };
  const auth = getAuth();
  const codeOf = (e: unknown) => (e as { code?: string }).code;
  const users: Users = {
    async getByEmail(email) {
      try {
        const u = await auth.getUserByEmail(email);
        return {
          uid: u.uid,
          claims: u.customClaims ?? {},
          providers: u.providerData.map((p) => ({ id: p.providerId, email: (p.email ?? "").toLowerCase() })),
        };
      } catch (e) {
        if (codeOf(e) === "auth/user-not-found") return null;
        throw e;
      }
    },
    async create(email, password) {
      try {
        return (await auth.createUser({ email, password })).uid;
      } catch (e) {
        if (codeOf(e) === "auth/email-already-exists") return null;
        throw e;
      }
    },
    async setClaims(uid, claims) {
      await auth.setCustomUserClaims(uid, claims);
    },
    async secure(uid, password, unlink) {
      await auth.updateUser(uid, { password, ...(unlink.length ? { providersToUnlink: unlink } : {}) });
      await auth.revokeRefreshTokens(uid);
    },
  };
  return {
    store,
    users,
    kms,
    fetch,
    now: Date.now,
    newToken: () => randomBytes(24).toString("base64url"),
    captchaSecret: () => process.env.TURNSTILE_SECRET ?? "",
    captchaHosts: () => (process.env.FUNCTIONS_EMULATOR === "true" ? null : APP_HOSTS),
  };
}
