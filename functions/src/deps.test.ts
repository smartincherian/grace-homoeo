import { describe, it, expect } from "vitest";
import { initializeApp, getApps } from "firebase-admin/app";
import { realDeps } from "./deps.js";

describe("realDeps", () => {
  it("creates the default app even when another named app already exists", () => {
    // firebase-functions creates its own named admin app while verifying callable auth.
    initializeApp({ projectId: "demo-test" }, "__other__");
    expect(() => realDeps()).not.toThrow();
    expect(getApps().some((a) => a.name === "[DEFAULT]")).toBe(true);
  });
});
