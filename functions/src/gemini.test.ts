import { describe, it, expect } from "vitest";
import { HttpsError } from "firebase-functions/v2/https";
import { generateBullets as generate, validateGeminiKey, mapGeminiStatus, estimateCostUsd, GEMINI_MODEL } from "./gemini";

const generateBullets = async (...a: Parameters<typeof generate>) => (await generate(...a)).bullets;

const KEY = "AIzaSECRET123";
const GENERIC = "The summary couldn't be generated, try again.";

type Call = { url: string; init: RequestInit };
function fake(res: () => Response | Promise<Response>) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return res();
  }) as unknown as typeof fetch;
  return { f, calls };
}
const okBody = (text: string) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const bullets = (n: number, len = 10) => JSON.stringify({ bullets: Array.from({ length: n }, () => "x".repeat(len)) });
const status = (s: number) => new Response(`{"error":{"message":"leak ${KEY}"}}`, { status: s });

async function err(p: Promise<unknown>): Promise<HttpsError> {
  try {
    await p;
  } catch (e) {
    return e as HttpsError;
  }
  throw new Error("did not throw");
}

describe("gemini client", () => {
  it("uses key wording, not summary wording, when saving a key hits a server error", () => {
    expect(mapGeminiStatus(500, "save").message).toBe("The key couldn't be saved, try again.");
    expect(mapGeminiStatus(500, "summarize").message).toBe(GENERIC);
  });
  it("sends key in header, never in URL", async () => {
    const { f, calls } = fake(() => okBody(bullets(3)));
    await generateBullets(f, KEY, "sys", "rec");
    expect(calls[0].url).not.toContain(KEY);
    expect(calls[0].url).toContain(`${GEMINI_MODEL}:generateContent`);
    expect((calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    const body = JSON.parse(String(calls[0].init.body));
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "rec" }] }]);
    expect(body.systemInstruction.parts[0].text).toBe("sys");
    expect(body.generationConfig.temperature).toBe(0.2);
    expect(body.generationConfig.maxOutputTokens).toBe(2048);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("validate sends key in header on GET", async () => {
    const { f, calls } = fake(() => new Response("{}", { status: 200 }));
    await validateGeminiKey(f, KEY);
    expect(calls[0].url).not.toContain(KEY);
    expect((calls[0].init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    expect(calls[0].init.method).toBe("GET");
  });

  it("accepts a single bullet (thin record)", async () => {
    const { f } = fake(() => okBody(bullets(1)));
    expect(await generateBullets(f, KEY, "s", "r")).toHaveLength(1);
  });

  it("returns trimmed bullets", async () => {
    const { f } = fake(() => okBody(JSON.stringify({ bullets: ["  a ", "b", " c"] })));
    expect(await generateBullets(f, KEY, "s", "r")).toEqual(["a", "b", "c"]);
  });

  it("returns token usage from usageMetadata (missing counts are 0)", async () => {
    const res = () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: bullets(1) }] } }],
          usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 80 },
        }),
        { status: 200 },
      );
    expect((await generate(fake(res).f, KEY, "s", "r")).usage).toEqual({ inputTokens: 1200, outputTokens: 80, thinkingTokens: 0 });
  });

  it("estimates paid-tier cost, thinking billed as output", () => {
    expect(estimateCostUsd({ inputTokens: 1_000_000, outputTokens: 0, thinkingTokens: 0 })).toBeCloseTo(0.3);
    expect(estimateCostUsd({ inputTokens: 0, outputTokens: 500_000, thinkingTokens: 500_000 })).toBeCloseTo(2.5);
  });

  it("keeps the first 8 bullets when Gemini returns more", async () => {
    const { f } = fake(() => okBody(bullets(9)));
    expect(await generateBullets(f, KEY, "s", "r")).toHaveLength(8);
  });

  it("shortens a bullet over 300 chars instead of failing", async () => {
    const { f } = fake(() => okBody(bullets(1, 301)));
    const [b] = await generateBullets(f, KEY, "s", "r");
    expect(b).toHaveLength(300);
    expect(b.endsWith("…")).toBe(true);
  });

  it("joins text split across parts", async () => {
    const res = () =>
      new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"bullets":' }, { text: '["a"]}' }] } }] }), {
        status: 200,
      });
    expect(await generateBullets(fake(res).f, KEY, "s", "r")).toEqual(["a"]);
  });

  it("logs a safe reason for truncated output", async () => {
    const res = () =>
      new Response(
        JSON.stringify({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"bullets":["a' }] } }] }),
        { status: 200 },
      );
    const e = await err(generateBullets(fake(res).f, KEY, "s", "r"));
    expect(e.details).toEqual({ reason: "bad-json:MAX_TOKENS" });
  });

  it("maps statuses", async () => {
    let e = await err(generateBullets(fake(() => status(401)).f, KEY, "s", "r"));
    expect(e.code).toBe("failed-precondition");
    expect(e.message).toBe("The clinic's Gemini key was rejected. Ask the owner to replace it in Settings.");
    expect(e.details).toEqual({ reason: "key-rejected" });
    e = await err(validateGeminiKey(fake(() => status(403)).f, KEY));
    expect(e.message).toBe("That key was rejected by Gemini.");
    expect(e.details).toEqual({ reason: "key-rejected" });
    e = await err(generateBullets(fake(() => status(429)).f, KEY, "s", "r"));
    expect(e.code).toBe("resource-exhausted");
    expect(e.message).toBe("Gemini quota reached for this key, try again later.");
    e = await err(generateBullets(fake(() => status(500)).f, KEY, "s", "r"));
    expect(e.code).toBe("internal");
    e = await err(generateBullets(fake(() => status(404)).f, KEY, "s", "r"));
    expect(e.message).toBe("The AI model isn't available right now. Contact the administrator.");
    expect(e.details).toEqual({ reason: "http-404" });
    expect(mapGeminiStatus(400, "save").message).toBe("That key was rejected by Gemini.");
  });

  const bad: [string, () => Response][] = [
    ["empty candidates", () => new Response(JSON.stringify({ candidates: [] }), { status: 200 })],
    ["blockReason", () => new Response(JSON.stringify({ promptFeedback: { blockReason: "SAFETY" } }), { status: 200 })],
    ["non-JSON", () => okBody("not json")],
    ["0 bullets", () => okBody(bullets(0))],
    ["only blank bullets", () => okBody(JSON.stringify({ bullets: ["  ", ""] }))],
  ];
  for (const [name, res] of bad) {
    it(`${name} -> internal generic`, async () => {
      const e = await err(generateBullets(fake(res).f, KEY, "s", "r"));
      expect(e.code).toBe("internal");
      expect(e.message).toBe(GENERIC);
    });
  }

  it("fetch throws -> internal, no key leak", async () => {
    const f = (async () => {
      throw new Error(`timeout ${KEY}`);
    }) as unknown as typeof fetch;
    const e = await err(generateBullets(f, KEY, "s", "r"));
    expect(e.code).toBe("internal");
    const v = await err(validateGeminiKey(f, KEY));
    expect(v.code).toBe("internal");
    expect(v.message).toBe("Couldn't reach Gemini, try again.");
  });

  it("no error contains the key", async () => {
    const throwing = (async () => {
      throw new Error(KEY);
    }) as unknown as typeof fetch;
    const cases: (() => Promise<unknown>)[] = [
      ...[400, 401, 403, 429, 500].flatMap((s) => [
        () => generateBullets(fake(() => status(s)).f, KEY, "s", "r"),
        () => validateGeminiKey(fake(() => status(s)).f, KEY),
      ]),
      ...bad.map(([, r]) => () => generateBullets(fake(r).f, KEY, "s", "r")),
      () => generateBullets(throwing, KEY, "s", "r"),
      () => validateGeminiKey(throwing, KEY),
    ];
    for (const c of cases) {
      const e = await err(c());
      expect(e.message).not.toContain(KEY);
      expect(JSON.stringify(e)).not.toContain(KEY);
    }
  });
});
