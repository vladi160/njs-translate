import { describe, it, expect, vi, afterEach } from "vitest";
import { translate, translateTo, translateBatch } from "../src/translator.js";
import { TranslationError } from "../src/types.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Build a mock Google Translate API response for a given translated text. */
function mockGtResponse(translatedText: string): unknown {
  return [[[translatedText, null, null, null, null, null, null, 3]]];
}

/** Return a fetch mock that always resolves with the given translated text. */
function makeFetchMock(translatedText: string, ok = true) {
  return vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 500,
    json: () => Promise.resolve(ok ? mockGtResponse(translatedText) : null),
  });
}

/** Return a fetch mock that cycles through `responses` on successive calls. */
function makeCyclicFetchMock(responses: string[]) {
  let call = 0;
  return vi.fn().mockImplementation(() => {
    const text = responses[call++] ?? "";
    return Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockGtResponse(text)),
    });
  });
}

// ─── translate() ─────────────────────────────────────────────────────────────

describe("translate()", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("returns empty map for an empty string", async () => {
    const result = await translate("", { to: ["en", "de"] });
    expect(result).toEqual({ en: "", de: "" });
  });

  it("returns empty map for a whitespace-only string", async () => {
    const result = await translate("   ", { to: ["en", "fr"] });
    expect(result).toEqual({ en: "", fr: "" });
  });

  it("includes all requested language keys in the result", async () => {
    vi.stubGlobal("fetch", makeCyclicFetchMock(["Hello", "Hallo", "Bonjour"]));
    const result = await translate("Здравейте", {
      from: "bg",
      to: ["en", "de", "fr"],
      delay: 0,
    });
    expect(Object.keys(result)).toEqual(["en", "de", "fr"]);
  });

  it("translates to a single target language", async () => {
    vi.stubGlobal("fetch", makeFetchMock("Hello"));
    const result = await translate("Здравейте", {
      from: "bg",
      to: ["en"],
      delay: 0,
    });
    expect(result).toEqual({ en: "Hello" });
  });

  it("translates to multiple target languages in order", async () => {
    vi.stubGlobal("fetch", makeCyclicFetchMock(["Hello", "Hallo", "Bonjour"]));
    const result = await translate("Здравейте", {
      from: "bg",
      to: ["en", "de", "fr"],
      delay: 0,
    });
    expect(result).toEqual({ en: "Hello", de: "Hallo", fr: "Bonjour" });
  });

  it("uses 'auto' as the default source language (sl=auto in URL)", async () => {
    const fetchMock = makeFetchMock("Hello");
    vi.stubGlobal("fetch", fetchMock);
    await translate("Здравейте", { to: ["en"], delay: 0 });
    const calledUrl: string = (fetchMock.mock.calls[0] as [string])[0];
    expect(calledUrl).toContain("sl=auto");
  });

  it("respects an explicit source language (sl=bg in URL)", async () => {
    const fetchMock = makeFetchMock("Hello");
    vi.stubGlobal("fetch", fetchMock);
    await translate("Здравейте", { from: "bg", to: ["en"], delay: 0 });
    const calledUrl: string = (fetchMock.mock.calls[0] as [string])[0];
    expect(calledUrl).toContain("sl=bg");
  });

  it("calls translate.google.com with client=webapp and a tk token, not the old client=gtx/googleapis.com combination", async () => {
    // Regression test: translate.googleapis.com + client=gtx (no token) is the
    // well-known unofficial scraper signature Google started blocking with
    // HTTP 429s. translate.google.com + client=webapp + a signed `tk` token —
    // what the real website itself sends — is what actually works; see
    // token.ts for the full story.
    const fetchMock = makeFetchMock("Hello");
    vi.stubGlobal("fetch", fetchMock);
    await translate("Здравейте", { from: "bg", to: ["en"], delay: 0 });
    const calledUrl: string = (fetchMock.mock.calls[0] as [string])[0];
    expect(calledUrl).toContain("https://translate.google.com/translate_a/single");
    expect(calledUrl).toContain("client=webapp");
    expect(calledUrl).toMatch(/[?&]tk=\d/);
    expect(calledUrl).not.toContain("googleapis.com");
    expect(calledUrl).not.toContain("client=gtx");
  });

  it("falls back to source text on HTTP error when onError is 'fallback'", async () => {
    vi.stubGlobal("fetch", makeFetchMock("", false));
    const result = await translate("Здравейте", {
      to: ["en"],
      delay: 0,
      onError: "fallback",
    });
    expect(result).toEqual({ en: "Здравейте" });
  });

  it("uses 'fallback' as the default error strategy", async () => {
    vi.stubGlobal("fetch", makeFetchMock("", false));
    const result = await translate("Test", { to: ["de"], delay: 0 });
    expect(result).toEqual({ de: "Test" });
  });

  it("throws TranslationError on HTTP error when onError is 'throw'", async () => {
    vi.stubGlobal("fetch", makeFetchMock("", false));
    await expect(
      translate("Здравейте", { to: ["en"], delay: 0, onError: "throw" })
    ).rejects.toBeInstanceOf(TranslationError);
  });

  it("TranslationError exposes .lang and .sourceText", async () => {
    vi.stubGlobal("fetch", makeFetchMock("", false));
    try {
      await translate("TestInput", { to: ["de"], delay: 0, onError: "throw" });
      expect.fail("Expected TranslationError to be thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(TranslationError);
      const te = err as TranslationError;
      expect(te.lang).toBe("de");
      expect(te.sourceText).toBe("TestInput");
      expect(te.name).toBe("TranslationError");
    }
  });
});

// ─── translateTo() ────────────────────────────────────────────────────────────

describe("translateTo()", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("returns a plain string", async () => {
    vi.stubGlobal("fetch", makeFetchMock("Hallo"));
    const result = await translateTo("Hello", "de");
    expect(typeof result).toBe("string");
    expect(result).toBe("Hallo");
  });

  it("returns an empty string for empty input", async () => {
    const result = await translateTo("", "de");
    expect(result).toBe("");
  });

  it("returns an empty string for whitespace-only input", async () => {
    const result = await translateTo("   ", "de");
    expect(result).toBe("");
  });

  it("passes the from language to the request URL", async () => {
    const fetchMock = makeFetchMock("Guten Morgen");
    vi.stubGlobal("fetch", fetchMock);
    await translateTo("Good morning", "de", "en");
    const calledUrl: string = (fetchMock.mock.calls[0] as [string])[0];
    expect(calledUrl).toContain("sl=en");
    expect(calledUrl).toContain("tl=de");
  });
});

// ─── translateBatch() ─────────────────────────────────────────────────────────

describe("translateBatch()", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("returns an empty array for an empty input array", async () => {
    const results = await translateBatch([], { to: ["en"] });
    expect(results).toEqual([]);
  });

  it("returns an array of TranslationMaps in the same order as the input", async () => {
    vi.stubGlobal(
      "fetch",
      makeCyclicFetchMock(["Hello", "Hallo", "World", "Welt"])
    );
    const results = await translateBatch(["Здравейте", "Свят"], {
      from: "bg",
      to: ["en", "de"],
      delay: 0,
    });
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({ en: "Hello", de: "Hallo" });
    expect(results[1]).toEqual({ en: "World", de: "Welt" });
  });

  it("handles blank strings inside the array gracefully", async () => {
    const results = await translateBatch(["", "  "], { to: ["en", "de"] });
    expect(results).toEqual([
      { en: "", de: "" },
      { en: "", de: "" },
    ]);
  });
});
