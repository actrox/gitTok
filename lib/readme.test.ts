import { afterEach, describe, expect, it, vi } from "vitest";
import { getReadme } from "./readme";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getReadme", () => {
  it("keeps a long README instead of truncating it at the old 16k limit", async () => {
    const longReadme = `# Long README\n\n${"Some documentation text. ".repeat(4000)}`;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/repos/vitest/long-readme/readme")) {
        return new Response(longReadme, {
          status: 200,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await getReadme("vitest/long-readme");
    expect(longReadme.length).toBeGreaterThan(16_000);
    expect(result.markdown).toBe(longReadme);
    expect(result.truncated).toBe(false);
    expect(result.filename).toBeTruthy();
  });
});
