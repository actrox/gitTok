import { afterEach, describe, expect, it, vi } from "vitest";
import { TranslateError, translateText, type TranslationProgress } from "./translate";

function manySentences(prefix: string): string {
  return Array.from(
    { length: 40 },
    (_, index) => `${prefix} sentence ${index} talks about open source software.`,
  ).join(" ");
}

function successResponse(marker: string): Response {
  return new Response(
    JSON.stringify({
      responseData: { translatedText: `[zh] ${marker}` },
      responseStatus: 200,
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("translateText", () => {
  it("translates all chunks and reports progress", async () => {
    const source = manySentences("progress-test-unique");
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const q = url.searchParams.get("q") ?? "";
      calls.push(q);
      return successResponse(q);
    });

    const progress: TranslationProgress[] = [];
    const result = await translateText(source, "zh-CN", (update) => progress.push(update));
    expect(result.translated).toBe(true);
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.at(-1)).toEqual({ done: progress.at(-1)?.total, total: progress.at(-1)?.total });
    expect(progress.at(-1)?.done).toBe(progress.at(-1)?.total);
    expect(calls.length).toBeGreaterThan(1);
    expect(calls.length).toBeLessThanOrEqual(progress.at(-1)?.total ?? 0);
    expect(result.text).toContain("[zh]");
  });

  it("throws a partial result on quota failure and reuses finished chunks", async () => {
    const source = manySentences("partial-test-unique");
    let calls = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      calls += 1;
      const url = new URL(String(input));
      const q = url.searchParams.get("q") ?? "";
      if (calls === 2) {
        return new Response(
          JSON.stringify({ quotaFinished: true, responseData: { translatedText: "" } }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return successResponse(q);
    });

    let caught: unknown;
    try {
      await translateText(source, "zh-CN");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(TranslateError);
    const partial = caught as TranslateError;
    expect(partial.partialText).toBeTruthy();
    expect(partial.done).toBe(1);
    expect(partial.total).toBeGreaterThan(1);

    let retryCalls = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      retryCalls += 1;
      const url = new URL(String(input));
      return successResponse(url.searchParams.get("q") ?? "");
    });
    const retried = await translateText(source, "zh-CN");
    expect(retried.translated).toBe(true);
    // The first chunk came from the chunk cache, so only the remaining chunks hit the network.
    expect(retryCalls).toBe((partial.total ?? 1) - 1);
  });

  it("rejects over the per-request text limit", async () => {
    await expect(translateText("x".repeat(100_001), "zh-CN")).rejects.toBeInstanceOf(TranslateError);
  });
});

it("临时故障自动重试，限流时停止重试", async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response("", { status: 503 }))
    .mockResolvedValueOnce(successResponse("recovered"))
    .mockResolvedValueOnce(new Response("", { status: 429 }));
  vi.stubGlobal("fetch", fetchMock);
  expect((await translateText("recover after a temporary outage")).text).toContain("recovered");
  await expect(translateText("quota test")).rejects.toMatchObject({ status: 429 });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
