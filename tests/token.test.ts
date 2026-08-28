import { describe, it, expect } from "vitest";
import { generateToken } from "../src/token.js";

// generateToken() reimplements Google Translate's own `tk` token algorithm
// (see token.ts for the full rationale). We don't hardcode Google's exact
// expected values here — that's already verified empirically (real HTTP
// requests using these tokens succeed against the live endpoint, see
// manual verification in the commit this test file was added in) — instead
// these lock in the *shape* and *determinism* of the algorithm, which is
// what would actually break if the port ever regressed.

describe("generateToken", () => {
  it("returns a 'number.number' shaped string", () => {
    const token = generateToken("Hello");
    expect(token).toMatch(/^-?\d+\.-?\d+$/);
  });

  it("is deterministic for the same input", () => {
    expect(generateToken("Hello, world!")).toBe(generateToken("Hello, world!"));
  });

  it("produces different tokens for different input", () => {
    expect(generateToken("Hello")).not.toBe(generateToken("Goodbye"));
  });

  it("handles an empty string without throwing", () => {
    expect(() => generateToken("")).not.toThrow();
    expect(generateToken("")).toMatch(/^-?\d+\.-?\d+$/);
  });

  it("handles Cyrillic (multi-byte UTF-8) input without throwing", () => {
    expect(() => generateToken("Здравей, свят!")).not.toThrow();
    expect(generateToken("Здравей, свят!")).toMatch(/^-?\d+\.-?\d+$/);
  });

  it("handles astral-plane characters (surrogate pairs) without throwing", () => {
    // 😀 (U+1F600) is outside the BMP and requires a UTF-16 surrogate pair —
    // the exact case the surrogate-combining branch of the algorithm exists for.
    expect(() => generateToken("Hello 😀")).not.toThrow();
    expect(generateToken("Hello 😀")).toMatch(/^-?\d+\.-?\d+$/);
  });

  it("changes output when a single character changes", () => {
    expect(generateToken("Hello")).not.toBe(generateToken("Hallo"));
  });
});
