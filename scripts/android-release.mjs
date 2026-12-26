import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

// 可选的本机配置只存工具目录和签名配置文件路径，不在仓库中保存密码。
const env = { ...process.env };
const local = ".android-build/environment.json";
if (existsSync(local)) {
  const settings = JSON.parse(readFileSync(local, "utf8"));
  for (const name of ["JAVA_HOME", "ANDROID_HOME", "ANDROID_USER_HOME", "GRADLE_USER_HOME", "GITTOK_SIGNING_FILE"]) {
    if (settings[name]) env[name] = settings[name];
  }
  if (env.ANDROID_HOME) env.ANDROID_SDK_ROOT = env.ANDROID_HOME;
}

const tasks = {
  apk: [":app:assembleRelease"],
  aab: [":app:bundleRelease"],
  release: [":app:assembleRelease", ":app:bundleRelease"],
};
const mode = process.argv[2];
if (!Object.hasOwn(tasks, mode)) throw new Error("请选择 apk、aab 或 release");
if (env.GITTOK_SIGNING_FILE) env.GITTOK_SIGNING_FILE = resolve(env.GITTOK_SIGNING_FILE);
if (!existsSync(env.GITTOK_SIGNING_FILE || "android/keystore.properties")) {
  throw new Error("没有找到签名配置，请设置 GITTOK_SIGNING_FILE 或 android/keystore.properties。");
}

// 检查产物引用的资源路径，避免把 Pages 子路径带入原生包。
if (!readFileSync("out/index.html", "utf8").includes('src="/_next/')) {
  throw new Error("Android 构建需要根路径，请清空 NEXT_PUBLIC_BASE_PATH 后重试。");
}

// 仅调用仓库自带的 Wrapper，避免全局 Gradle 版本不同造成构建差异。
const windows = process.platform === "win32";
const args = windows ? ["/d", "/c", "gradlew.bat"] : ["gradlew"];
const build = spawnSync(windows ? "cmd.exe" : "sh", [...args, ...tasks[mode], "--max-workers=4"], {
  cwd: "android", env, stdio: "inherit",
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);
for (const type of mode === "release" ? ["apk", "aab"] : [mode]) {
  const dir = type === "apk" ? "apk" : "bundle";
  const path = join("android/app/build/outputs", dir, "release", "app-release." + type);
  if (!existsSync(path)) throw new Error("未生成签名产物 " + path);
  console.log(path);
}
