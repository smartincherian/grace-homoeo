import { describe, expect, it, vi, beforeEach } from "vitest";
import { FirebaseError } from "firebase/app";

const getDoc = vi.fn();
const doc = vi.fn((...a: unknown[]) => ({ path: a.slice(1).join("/") }));
vi.mock("firebase/firestore", () => ({
  getDoc: (...a: unknown[]) => getDoc(...a),
  doc: (...a: unknown[]) => doc(...a),
}));
vi.mock("./firebase", () => ({ db: {} }));

import {
  canManageClinic,
  getAccess,
  getMembership,
  homePath,
  isSuperadmin,
  normalizeEmail,
} from "./access";

const user = (email: string | null) =>
  ({
    uid: "u1",
    email,
    getIdTokenResult: async () => ({
      signInProvider: "google.com",
      claims: {},
    }),
  }) as never;

beforeEach(() => {
  getDoc.mockReset();
  doc.mockClear();
});

describe("normalizeEmail / isSuperadmin", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Foo@Gmail.COM ")).toBe("foo@gmail.com");
  });
  it("recognises the superadmin case-insensitively", () => {
    expect(isSuperadmin("SMartin.Cherian@gmail.com")).toBe(true);
    expect(isSuperadmin("someone@gmail.com")).toBe(false);
    expect(isSuperadmin(null)).toBe(false);
  });
});

describe("getMembership", () => {
  it("treats the superadmin as superadmin without a lookup", async () => {
    expect(await getMembership(user("smartin.cherian@gmail.com"))).toEqual({
      superadmin: true,
      clinicId: null,
      owner: false,
    });
    expect(getDoc).not.toHaveBeenCalled();
  });

  it("returns the clinic from the allow-list entry", async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ clinicId: "grace-homoeo" }),
    });
    expect(await getMembership(user("Dr@Clinic.com"))).toEqual({
      superadmin: false,
      clinicId: "grace-homoeo",
      owner: false,
    });
    expect(doc).toHaveBeenCalledWith({}, "allowedEmails", "dr@clinic.com");
  });

  const allowed = { exists: () => true, data: () => ({ clinicId: "c1" }) };
  const clinicDoc = (ownerEmail?: string) => ({ data: () => ({ ownerEmail }) });

  it("flags a user the superadmin made inactive", async () => {
    getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ clinicId: "c1", active: false }),
      })
      .mockResolvedValueOnce(clinicDoc("dr@clinic.com"));
    expect(await getMembership(user("dr@clinic.com"))).toEqual({
      superadmin: false,
      clinicId: "c1",
      owner: true,
      inactive: "user",
    });
  });

  it("flags an inactive clinic, owner included", async () => {
    getDoc.mockResolvedValueOnce(allowed).mockResolvedValueOnce({
      data: () => ({ ownerEmail: "dr@clinic.com", active: false }),
    });
    expect(await getMembership(user("dr@clinic.com"))).toEqual({
      superadmin: false,
      clinicId: "c1",
      owner: true,
      inactive: "clinic",
    });
  });

  it("is owner when the clinic ownerEmail matches the normalized email", async () => {
    getDoc
      .mockResolvedValueOnce(allowed)
      .mockResolvedValueOnce(clinicDoc("dr@clinic.com"));
    expect(await getMembership(user(" Dr@Clinic.com "))).toEqual({
      superadmin: false,
      clinicId: "c1",
      owner: true,
    });
    expect(doc).toHaveBeenCalledWith({}, "clinics", "c1");
  });

  it("normalizes a mixed-case stored ownerEmail", async () => {
    getDoc
      .mockResolvedValueOnce(allowed)
      .mockResolvedValueOnce(clinicDoc(" Dr@CLINIC.com "));
    expect((await getMembership(user("dr@clinic.com")))?.owner).toBe(true);
  });

  it("is not owner when ownerEmail differs or is missing", async () => {
    getDoc
      .mockResolvedValueOnce(allowed)
      .mockResolvedValueOnce(clinicDoc("other@clinic.com"));
    expect((await getMembership(user("dr@clinic.com")))?.owner).toBe(false);
    getDoc.mockResolvedValueOnce(allowed).mockResolvedValueOnce(clinicDoc());
    expect((await getMembership(user("dr@clinic.com")))?.owner).toBe(false);
  });

  it("returns a non-owner membership when the clinic doc read throws", async () => {
    getDoc
      .mockResolvedValueOnce(allowed)
      .mockRejectedValueOnce(new FirebaseError("permission-denied", "denied"));
    expect(await getMembership(user("dr@clinic.com"))).toEqual({
      superadmin: false,
      clinicId: "c1",
      owner: false,
    });
  });

  it("returns null for an entry without clinicId", async () => {
    getDoc.mockResolvedValue({ exists: () => true, data: () => ({}) });
    expect(await getMembership(user("a@b.com"))).toBeNull();
  });

  it("returns null for a missing entry", async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => undefined });
    expect(await getMembership(user("stranger@gmail.com"))).toBeNull();
  });

  it("returns null when the lookup is permission-denied or there is no email", async () => {
    getDoc.mockRejectedValue(new FirebaseError("permission-denied", "no"));
    expect(await getMembership(user("x@y.com"))).toBeNull();
    expect(await getMembership(user(null))).toBeNull();
  });

  it("rethrows a network error from the allow-list lookup", async () => {
    getDoc.mockRejectedValue(new FirebaseError("unavailable", "offline"));
    await expect(getMembership(user("x@y.com"))).rejects.toMatchObject({
      code: "unavailable",
    });
  });

  it("rethrows a non-permission error from the clinic doc read", async () => {
    getDoc
      .mockResolvedValueOnce(allowed)
      .mockRejectedValueOnce(new FirebaseError("unavailable", "offline"));
    await expect(getMembership(user("dr@clinic.com"))).rejects.toMatchObject({
      code: "unavailable",
    });
  });
});

describe("getAccess", () => {
  it('resolves "signup" for a missing allow-list entry', async () => {
    getDoc.mockResolvedValue({ exists: () => false, data: () => undefined });
    expect(await getAccess(user("new@gmail.com"))).toBe("signup");
  });

  it("resolves null for an entry with an empty clinicId", async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ clinicId: "" }),
    });
    expect(await getAccess(user("a@b.com"))).toBeNull();
  });

  it("returns the membership, inactive flag included", async () => {
    getDoc
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ clinicId: "c1", active: false }),
      })
      .mockResolvedValueOnce({ data: () => ({ ownerEmail: "x@y.com" }) });
    expect(await getAccess(user("dr@clinic.com"))).toEqual({
      superadmin: false,
      clinicId: "c1",
      owner: false,
      inactive: "user",
    });
  });
});

describe("homePath", () => {
  it("routes superadmin to /admin and members to their clinic", () => {
    expect(homePath({ superadmin: true, clinicId: null, owner: false })).toBe(
      "/admin",
    );
    expect(homePath({ superadmin: false, clinicId: "c1", owner: false })).toBe(
      "/c1/patients",
    );
  });
});

describe("canManageClinic", () => {
  const sa = { superadmin: true, clinicId: null, owner: false };
  const owner = { superadmin: false, clinicId: "c1", owner: true };
  const member = { superadmin: false, clinicId: "c1", owner: false };
  it("allows superadmin anywhere and owner only in own clinic", () => {
    expect(canManageClinic(sa, "any")).toBe(true);
    expect(canManageClinic(owner, "c1")).toBe(true);
    expect(canManageClinic(owner, "c2")).toBe(false);
    expect(canManageClinic(member, "c1")).toBe(false);
    expect(canManageClinic(undefined, "c1")).toBe(false);
  });
});

describe("password sign-ins", () => {
  const withTokens = (email: string, ...mailbox: (string | undefined)[]) => {
    const getIdTokenResult = vi.fn();
    for (const m of mailbox)
      getIdTokenResult.mockResolvedValueOnce({
        signInProvider: "password",
        claims: { mailbox: m },
      });
    return {
      user: { uid: "u1", email, getIdTokenResult } as never,
      getIdTokenResult,
    };
  };
  beforeEach(() => getDoc.mockResolvedValue({ exists: () => false }));

  it("count once our function confirmed them for this very email", async () => {
    const t = withTokens("Dr@x.com", "dr@x.com");
    expect(await getAccess(t.user)).toBe("signup");
    expect(t.getIdTokenResult).toHaveBeenCalledTimes(1);
  });

  it("refresh an older saved token before giving up", async () => {
    const t = withTokens("dr@x.com", undefined, "dr@x.com");
    expect(await getAccess(t.user)).toBe("signup");
    expect(t.getIdTokenResult).toHaveBeenLastCalledWith(true);
  });

  it("are unconfirmed otherwise, the superadmin included", async () => {
    for (const email of ["dr@x.com", "smartin.cherian@gmail.com"]) {
      const t = withTokens(email, "other@x.com", "other@x.com");
      expect(await getAccess(t.user)).toBe("unconfirmed");
    }
    expect(getDoc).not.toHaveBeenCalled();
  });
});
