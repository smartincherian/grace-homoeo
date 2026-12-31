import { createHmac } from "node:crypto";
import { isIPv6 } from "node:net";
import { HttpsError } from "firebase-functions/v2/https";
import type { Deps } from "./deps.js";

/**
 * The caller's address. Google's front end appends the real one to
 * X-Forwarded-For; everything before it is whatever the caller sent.
 */
export function clientIp(req: { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }): string {
  const raw = req.headers["x-forwarded-for"];
  const last = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",").pop()?.trim();
  return last || req.socket?.remoteAddress || "";
}

/** One IPv6 customer owns a whole /64, so only that part identifies them. */
function network(ip: string): string {
  if (!isIPv6(ip) || ip.includes(".")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(8 - left.length - right.length).fill("0"), ...right];
  return full.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "")).join(":");
}

/** Keyed hash, so stored counters don't reveal addresses. */
export function ipKey(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(network(ip)).digest("hex").slice(0, 24);
}

/** At most `limit` calls an hour from one address, across all clinics. */
export async function countByIp(deps: Deps, ip: string, limit: number): Promise<void> {
  const path = `authUsage/${ipKey(ip, deps.captchaSecret())}`;
  const hourKey = Math.floor(deps.now() / 3_600_000);
  await deps.store.transaction(async (tx) => {
    const cur = (await tx.get(path)) ?? {};
    const count = cur.hourKey === hourKey ? Number(cur.count ?? 0) : 0;
    if (count >= limit) throw new HttpsError("resource-exhausted", "Too many tries. Please try again later.");
    await tx.set(path, { hourKey, count: count + 1 });
  });
}
