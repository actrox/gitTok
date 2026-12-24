const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Build a custom-scheme link that the GitTok Android app can open. */
export function repoDeepLink(fullName: string): string {
  const encoded = fullName.split("/").map(encodeURIComponent).join("/");
  return `gittok://repo/${encoded}`;
}

/** Parse a GitTok share link into "owner/name". */
export function parseRepoDeepLink(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "gittok:") return null;
    if (url.hostname === "repo" || url.hostname === "project") {
      const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
      if (parts.length >= 2) {
        const fullName = `${parts[0]}/${parts[1]}`;
        return REPO_PATTERN.test(fullName) && !fullName.includes("..") ? fullName : null;
      }
    }
    if (url.hostname === "open") {
      const fullName = url.searchParams.get("repo") ?? "";
      return REPO_PATTERN.test(fullName) && !fullName.includes("..") ? fullName : null;
    }
  } catch {
    // Ignore malformed links.
  }
  return null;
}
