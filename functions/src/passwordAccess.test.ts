import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirmPassword, preparePassword } from "./passwordAccess.js";
import type { AuthUser, Deps } from "./deps.js";

const usage = new Map<string, Record<string, unknown>>();
const users = {
  getByEmail: vi.fn<(e: string) => Promise<AuthUser | null>>(),
  create: vi.fn(async () => "new-uid" as string | null),
  setClaims: vi.fn(async () => undefined),
  secure: vi.fn(async () => undefined),
};
const deps = {
  users,
  now: () => 0,
  captchaSecret: () => "k",
  store: {
    transaction: (fn: (tx: unknown) => unknown) =>
      fn({ get: async (p: string) => usage.get(p) ?? null, set: async (p: string, d: Record<string, unknown>) => void usage.set(p, d) }),
  },
} as unknown as Deps;
const account = (over: Partial<AuthUser> = {}): AuthUser => ({
  uid: "u1",
  claims: {},
  providers: [{ id: "password", email: "a@x.com" }],
  ...over,
});
const go = (data: Record<string, unknown> = { email: " A@x.com " }) => preparePassword(deps, "1.1.1.1", data);

beforeEach(() => {
  vi.clearAllMocks();
  usage.clear();
  users.getByEmail.mockResolvedValue(null);
});

describe("preparePassword", () => {
  it("creates an account only when asked, with a password nobody knows", async () => {
    expect(await go()).toEqual({ ok: true });
    expect(users.create).not.toHaveBeenCalled();
    expect(await go({ email: "a@x.com", create: true })).toEqual({ ok: true });
    const [email, password] = users.create.mock.calls[0] as unknown as string[];
    expect(email).toBe("a@x.com");
    expect(password.length).toBeGreaterThan(40);
    expect(users.setClaims).toHaveBeenCalledWith("new-uid", { mailbox: "a@x.com" });
  });

  it("throws away a password someone else may have set before confirming", async () => {
    users.getByEmail.mockResolvedValue(
      account({ claims: { other: 1 }, providers: [{ id: "password", email: "a@x.com" }, { id: "google.com", email: "evil@x.com" }] }),
    );
    await go();
    expect(users.secure).toHaveBeenCalledWith("u1", expect.stringMatching(/.{40,}/), ["google.com"]);
    expect(users.setClaims).toHaveBeenCalledWith("u1", { other: 1, mailbox: "a@x.com" });
    expect(users.secure.mock.invocationCallOrder[0]).toBeLessThan(users.setClaims.mock.invocationCallOrder[0]);
  });

  it("does not confirm the account when the old password could not be replaced", async () => {
    users.getByEmail.mockResolvedValue(account());
    users.secure.mockRejectedValueOnce(new Error("down"));
    await expect(go()).rejects.toThrow("down");
    expect(users.setClaims).not.toHaveBeenCalled();
  });

  it("leaves a confirmed account alone, so nobody can sign its owner out", async () => {
    users.getByEmail.mockResolvedValue(account({ claims: { mailbox: "a@x.com" } }));
    await go();
    expect(users.secure).not.toHaveBeenCalled();
    expect(users.setClaims).not.toHaveBeenCalled();
  });

  it("does not sign out a Google-only user", async () => {
    users.getByEmail.mockResolvedValue(account({ providers: [{ id: "google.com", email: "a@x.com" }] }));
    await go();
    expect(users.secure).not.toHaveBeenCalled();
    expect(users.setClaims).toHaveBeenCalled();
  });

  it("refuses bad emails and more than 20 tries an hour from one address", async () => {
    await expect(go({ email: "a/b@x.com" })).rejects.toMatchObject({ code: "invalid-argument" });
    for (let i = 0; i < 20; i++) await go();
    await expect(go()).rejects.toMatchObject({ code: "resource-exhausted" });
    await preparePassword(deps, "2.2.2.2", { email: "a@x.com" });
  });
});

describe("confirmPassword", () => {
  const token = { email: "a@x.com", email_verified: true, firebase: { sign_in_provider: "google.com" } };
  const both = account({ providers: [{ id: "google.com", email: "a@x.com" }, { id: "password", email: "a@x.com" }] });

  it("confirms a Google user's own account", async () => {
    users.getByEmail.mockResolvedValue(both);
    await confirmPassword(deps, { uid: "u1", token });
    expect(users.setClaims).toHaveBeenCalledWith("u1", { mailbox: "a@x.com" });
  });

  it("refuses password sessions, other accounts and a Google account of another email", async () => {
    users.getByEmail.mockResolvedValue(both);
    await expect(confirmPassword(deps, undefined)).rejects.toMatchObject({ code: "unauthenticated" });
    for (const auth of [
      { uid: "u1", token: { ...token, firebase: { sign_in_provider: "password" } } },
      { uid: "u2", token },
      { uid: "u1", token: { ...token, email_verified: false } },
    ])
      await expect(confirmPassword(deps, auth)).rejects.toMatchObject({ code: "permission-denied" });
    users.getByEmail.mockResolvedValue(account({ providers: [{ id: "google.com", email: "evil@x.com" }] }));
    await expect(confirmPassword(deps, { uid: "u1", token })).rejects.toMatchObject({ code: "permission-denied" });
    expect(users.setClaims).not.toHaveBeenCalled();
  });
});
