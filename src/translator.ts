import type { TranslationMap, TranslateOptions, OnErrorStrategy } from "./types.js";
import { TranslationError } from "./types.js";
import { generateToken } from "./token.js";

// translate.google.com (the real website's own endpoint), not
// translate.googleapis.com — see token.ts for why: client=webapp on the real
// domain requires a signed `tk` token, which is what actually distinguishes
// legitimate-looking requests from the well-known "client=gtx" scraper
// signature that started getting blocked.
const GTRANS_URL = "https://translate.google.com/translate_a/single";

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Parse the nested-array response returned by the Google Translate endpoint.
 * The relevant structure is: `data[0]` → array of `[translatedChunk, ...]`.
 */
function parseGoogleResponse(data: unknown): string {
  if (!Array.isArray(data) || !Array.isArray(data[0])) return "";
  let result = "";
  for (const item of data[0]) {
    if (Array.isArray(item) && typeof item[0] === "string") {
      result += item[0];
    }
  }
  return result;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function handleError(
  err: unknown,
  lang: string,
  sourceText: string,
  strategy: OnErrorStrategy
): void {
  if (strategy === "throw") {
    const message =
      err instanceof Error
        ? err.message
        : `Translation failed for language "${lang}"`;
    throw new TranslationError(message, lang, sourceText);
  }
  // strategy === "fallback": swallow the error; caller assigns the fallback value
}

/**
 * Execute a single translation request: one text, one target language.
 * Throws on network error or non-OK HTTP status.
 */
async function translateOne(
  text: string,
  from: string,
  to: string
): Promise<string> {
  const url = new URL(GTRANS_URL);
  url.searchParams.set("client", "webapp");
  url.searchParams.set("sl", from);
  url.searchParams.set("tl", to);
  url.searchParams.set("hl", "en");
  url.searchParams.set("dt", "t");
  url.searchParams.set("ie", "UTF-8");
  url.searchParams.set("oe", "UTF-8");
  url.searchParams.set("otf", "1");
  url.searchParams.set("ssel", "0");
  url.searchParams.set("tsel", "0");
  url.searchParams.set("tk", generateToken(text));
  url.searchParams.set("q", text);

  const response = await fetch(url.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    },
  });

  if (!response.ok) {
    throw new Error(
      `Google Translate returned HTTP ${response.status} for target language "${to}"`
    );
  }

  const data: unknown = await response.json();
  return parseGoogleResponse(data);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Translate a string into one or more target languages.
 *
 * Returns a `TranslationMap` (`Record<string, string>`) keyed by target language code.
 * If `text` is blank, all target keys are returned with empty strings.
 *
 * @example
 * ```ts
 * import { translate } from "njs-translate";
 *
 * const result = await translate("Good morning", {
 *   from: "en",
 *   to: ["bg", "de", "fr"],
 * });
 * // { bg: "Добро утро", de: "Guten Morgen", fr: "Bonjour" }
 * ```
 */
export async function translate(
  text: string,
  options: TranslateOptions
): Promise<TranslationMap> {
  const { from = "auto", delay = 150, onError = "fallback" } = options;
  const targets = Array.isArray(options.to) ? options.to : [options.to];

  if (!text || !text.trim()) {
    return Object.fromEntries(targets.map((lang) => [lang, ""]));
  }

  const result: TranslationMap = {};

  for (let i = 0; i < targets.length; i++) {
    const lang = targets[i];
    try {
      const translated = await translateOne(text, from, lang);
      result[lang] = translated.trim() || text;
    } catch (err) {
      handleError(err, lang, text, onError); // may throw
      result[lang] = text; // only reached when onError === "fallback"
    }

    // Pause between requests; skip after the last one
    if (delay > 0 && i < targets.length - 1) {
      await sleep(delay);
    }
  }

  return result;
}

/**
 * Translate a string into a **single** target language.
 * Convenience wrapper around `translate()` that returns a plain `string`.
 *
 * @param text    The text to translate.
 * @param to      Target language code (BCP 47, e.g. `"de"`).
 * @param from    Source language code. Defaults to `"auto"`.
 *
 * @example
 * ```ts
 * import { translateTo } from "njs-translate";
 *
 * const german = await translateTo("Hello", "de");
 * // "Hallo"
 * ```
 */
export async function translateTo(
  text: string,
  to: string,
  from = "auto"
): Promise<string> {
  if (!text || !text.trim()) return "";
  const map = await translate(text, { from, to: [to], delay: 0 });
  return map[to] ?? text;
}

/**
 * Translate an **array** of strings into the same set of target languages.
 * Returns an array of `TranslationMap` objects in the same order as the input.
 *
 * @example
 * ```ts
 * import { translateBatch } from "njs-translate";
 *
 * const results = await translateBatch(["Hello", "Goodbye"], {
 *   to: ["bg", "de"],
 * });
 * // [
 * //   { bg: "Здравейте", de: "Hallo" },
 * //   { bg: "Довиждане", de: "Auf Wiedersehen" }
 * // ]
 * ```
 */
export async function translateBatch(
  texts: string[],
  options: TranslateOptions
): Promise<TranslationMap[]> {
  const results: TranslationMap[] = [];
  for (const text of texts) {
    results.push(await translate(text, options));
  }
  return results;
}
