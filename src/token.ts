/**
 * Generates the `tk` token Google Translate's classic `translate_a/single`
 * endpoint requires when called with `client=webapp` (the same client value
 * the real translate.google.com website uses). Without it, requests are
 * rejected/blocked — this is very likely why the old `client=gtx` +
 * `translate.googleapis.com` combination (no token needed) started getting
 * blocked: it's the well-known signature of unofficial scraper libraries.
 *
 * This is a straight port of the token algorithm Google's own translate
 * webpage JavaScript has used for years (the same one
 * stichoza/google-translate-php's GoogleTokenGenerator re-implements by hand
 * in PHP, compensating for PHP's lack of native 32-bit-wrapping bitwise
 * operators). JavaScript's `>>>`/`<<`/`^`/`&` operators already coerce their
 * operands to 32-bit integers per spec, so no manual masking is needed here
 * the way the PHP port requires — this is actually closer to the original
 * algorithm than translating PHP's compensations back into JS would be.
 *
 * The `TKK` pair below is a long-fixed constant Google stopped rotating;
 * it's the same one the PHP library hardcodes.
 */
const TKK: readonly [number, number] = [406398, 2087938574];

/** Single "shift-and-combine" step of the token algorithm. */
function rl(a: number, ops: string): number {
  let result = a;
  for (let i = 0; i < ops.length - 2; i += 3) {
    const opChar = ops.charAt(i + 2);
    const amount = opChar >= "a" ? opChar.charCodeAt(0) - 87 : Number(opChar);
    const shifted = ops.charAt(i + 1) === "+" ? result >>> amount : result << amount;
    result = ops.charAt(i) === "+" ? result + shifted : result ^ shifted;
  }
  return result;
}

/**
 * Generate the `tk` query parameter for a given text.
 * (Source/target language don't actually factor into the algorithm itself —
 * matching the PHP implementation's signature for familiarity, but only
 * `text` is used.)
 */
export function generateToken(text: string): string {
  const bytes = Buffer.from(text, "utf8");

  let a = TKK[0];
  for (const byte of bytes) {
    a = rl(a + byte, "+-a^+6");
  }
  a = rl(a, "+-3^+b+-f");
  a = a ^ TKK[1];
  if (a < 0) {
    a = (a & 2147483647) + 2147483648;
  }
  a = a % 1000000;

  return `${a}.${a ^ TKK[0]}`;
}
