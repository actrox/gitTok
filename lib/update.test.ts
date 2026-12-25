import { expect, it } from "vitest";
import { findUpgrade } from "./update";

it("仅提示有配套 APK 的更高正式版本", () => {
  const release = { tag_name: "v1.10.0", assets: [{ name: "GitTok-1.10.0.apk", state: "uploaded" }] };
  expect(findUpgrade("1.4.0", release)?.url).toBe("https://github.com/actrox/gitTok/releases/download/v1.10.0/GitTok-1.10.0.apk");
  expect(findUpgrade("1.10.0", release)).toBeNull();
  expect(findUpgrade("2.0.0", release)).toBeNull();
  expect(findUpgrade("1.4.0", { ...release, prerelease: true })).toBeNull();
  expect(findUpgrade("1.4.0", { ...release, assets: [] })).toBeNull();
  expect(findUpgrade("1.4.0", { ...release, tag_name: "v2.0.0-beta" })).toBeNull();
});
