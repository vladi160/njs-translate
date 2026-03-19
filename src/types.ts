/**
 * A map of language code → translated text.
 * Keys are BCP 47 language tags (e.g. "en", "de", "zh-CN").
 */
export type TranslationMap = Record<string, string>;

/**
 * Error handling strategy when a single target language fails.
 * - `"fallback"` (default): return the original source text for that language.
 * - `"throw"`: throw a `TranslationError`.
 */
export type OnErrorStrategy = "fallback" | "throw";

/**
 * Options for `translate()` and `translateBatch()`.
 */
export interface TranslateOptions {
  /**
   * Source language code (BCP 47, e.g. `"en"`, `"bg"`, `"zh-CN"`).
   * Use `"auto"` to let Google detect the language automatically.
   * @default "auto"
   */
  from?: string;

  /**
   * Target language code(s) (BCP 47).
   * Accepts a single string `"de"` or an array `["en", "de", "fr"]`.
   * Required.
   */
  to: string | string[];

  /**
   * Delay in milliseconds between consecutive translation requests.
   * Increasing this reduces the risk of Google rate-limiting your requests.
   * @default 150
   */
  delay?: number;

  /**
   * What to do when a translation request fails for a specific target language.
   * - `"fallback"`: silently return the source text for that language.
   * - `"throw"`: throw a `TranslationError` immediately.
   * @default "fallback"
   */
  onError?: OnErrorStrategy;
}

/**
 * Thrown when `onError` is set to `"throw"` and a translation request fails.
 *
 * @example
 * ```ts
 * import { translate, TranslationError } from "njs-translate";
 *
 * try {
 *   await translate("Hello", { to: ["de"], onError: "throw" });
 * } catch (err) {
 *   if (err instanceof TranslationError) {
 *     console.log(err.lang);       // "de"
 *     console.log(err.sourceText); // "Hello"
 *   }
 * }
 * ```
 */
export class TranslationError extends Error {
  constructor(
    message: string,
    /** The target language code that caused the error. */
    public readonly lang: string,
    /** The original source text that was being translated. */
    public readonly sourceText: string
  ) {
    super(message);
    this.name = "TranslationError";
    // Maintain proper prototype chain when targeting < ES2015
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
