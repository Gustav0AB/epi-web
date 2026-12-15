import { describe, expect, it } from "vitest";
import { resolveInitialLanguage } from "../lib/i18n";

describe("initial language", () => {
  it("honors a saved preference over the browser language", () => {
    expect(resolveInitialLanguage("es", ["en-US"])).toBe("es");
    expect(resolveInitialLanguage("en", ["es-MX"])).toBe("en");
  });
  it("uses the first supported browser language and defaults to Spanish", () => {
    expect(resolveInitialLanguage(null, ["en-US", "es-MX"])).toBe("en");
    expect(resolveInitialLanguage(null, ["es-MX", "en-US"])).toBe("es");
    expect(resolveInitialLanguage("unknown", ["fr-FR", "en-GB"])).toBe("en");
    expect(resolveInitialLanguage(null, ["fr-FR"])).toBe("es");
  });
});
