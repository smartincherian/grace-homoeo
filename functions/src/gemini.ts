import { HttpsError } from "firebase-functions/v2/https";
import { z } from "zod";

// 2.5 models now 404 for keys that never used them; Google recommends 3.5 Flash-Lite for new projects.
export const GEMINI_MODEL = "gemini-3.5-flash-lite";
const BASE = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}`;
const TIMEOUT_MS = 30_000;
const GENERIC = "The summary couldn't be generated, try again.";
const SAVE_FAILED = "The key couldn't be saved, try again.";

// Paid-tier USD per 1M tokens for GEMINI_MODEL (ai.google.dev/gemini-api/docs/pricing); output includes thinking.
export const PRICE_PER_M = { input: 0.3, output: 2.5 };

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  thinkingTokens: number;
}

/** Estimated paid-tier cost in USD; free-tier keys are not charged. */
export function estimateCostUsd(u: Usage): number {
  return (u.inputTokens * PRICE_PER_M.input + (u.outputTokens + u.thinkingTokens) * PRICE_PER_M.output) / 1e6;
}

const count = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

const MAX_BULLETS = 8;
const MAX_CHARS = 300;
const outputSchema = z.object({ bullets: z.array(z.unknown()) });

/** An internal error whose `reason` (no message text, no key) shows in the function log. */
const failed = (reason: string) => new HttpsError("internal", GENERIC, { reason });

export function mapGeminiStatus(status: number, context: "save" | "summarize"): HttpsError {
  if (status === 400 || status === 401 || status === 403) {
    const msg =
      context === "save"
        ? "That key was rejected by Gemini."
        : "The clinic's Gemini key was rejected. Ask the owner to replace it in Settings.";
    return new HttpsError("failed-precondition", msg, { reason: "key-rejected" });
  }
  if (status === 404) {
    return new HttpsError("internal", "The AI model isn't available right now. Contact the administrator.", {
      reason: "http-404",
    });
  }
  if (status === 429) {
    return new HttpsError("resource-exhausted", "Gemini quota reached for this key, try again later.");
  }
  return new HttpsError("internal", context === "save" ? SAVE_FAILED : GENERIC, { reason: `http-${status}` });
}

/** Checks the key with a cheap GET. Gemini response bodies are never read into errors. */
export async function validateGeminiKey(f: typeof fetch, key: string): Promise<void> {
  let res: Response;
  try {
    res = await f(BASE, {
      method: "GET",
      headers: { "x-goog-api-key": key },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new HttpsError("internal", "Couldn't reach Gemini, try again.");
  }
  if (!res.ok) throw mapGeminiStatus(res.status, "save");
}

export async function generateBullets(
  f: typeof fetch,
  key: string,
  system: string,
  record: string,
): Promise<{ bullets: string[]; usage: Usage }> {
  let res: Response;
  try {
    res = await f(`${BASE}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: record }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048,
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: { bullets: { type: "ARRAY", items: { type: "STRING" } } },
            required: ["bullets"],
          },
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw failed("fetch");
  }
  if (!res.ok) throw mapGeminiStatus(res.status, "summarize");
  type Reply = {
    candidates?: { finishReason?: unknown; content?: { parts?: { text?: unknown }[] } }[];
    promptFeedback?: { blockReason?: unknown };
    usageMetadata?: { promptTokenCount?: unknown; candidatesTokenCount?: unknown; thoughtsTokenCount?: unknown };
  };
  let json: Reply;
  try {
    json = (await res.json()) as Reply;
  } catch {
    throw failed("reply-not-json");
  }
  const cand = json.candidates?.[0];
  const text = cand?.content?.parts?.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
  if (!text) throw failed(`no-text:${tag(cand?.finishReason ?? json.promptFeedback?.blockReason)}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw failed(`bad-json:${tag(cand?.finishReason)}`);
  }
  const out = outputSchema.safeParse(parsed);
  if (!out.success) throw failed("bad-shape");
  // Over-long or extra bullets are trimmed rather than failing the whole summary.
  const bullets = out.data.bullets
    .filter((b): b is string => typeof b === "string")
    .map((b) => b.trim())
    .filter((b) => b.length > 0)
    .slice(0, MAX_BULLETS)
    .map((b) => (b.length > MAX_CHARS ? `${b.slice(0, MAX_CHARS - 1).trimEnd()}…` : b));
  if (bullets.length === 0) throw failed("no-bullets");
  const u = json.usageMetadata;
  const usage: Usage = {
    inputTokens: count(u?.promptTokenCount),
    outputTokens: count(u?.candidatesTokenCount),
    thinkingTokens: count(u?.thoughtsTokenCount),
  };
  return { bullets, usage };
}

/** A Gemini enum value (e.g. MAX_TOKENS, SAFETY) safe to log; anything else becomes "none". */
function tag(v: unknown): string {
  return typeof v === "string" && /^[A-Z_]{1,40}$/.test(v) ? v : "none";
}
