export const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: "#3178c6",
  JavaScript: "#f1e05a",
  Python: "#3572a5",
  Rust: "#dea584",
  Go: "#00add8",
  Java: "#b07219",
  "C++": "#f34b7d",
  C: "#555555",
  "C#": "#178600",
  Shell: "#89e051",
  Ruby: "#701516",
  PHP: "#4f5d95",
  Swift: "#f05138",
  Kotlin: "#a97bff",
  Dart: "#00b4ab",
  Vue: "#41b883",
  Svelte: "#ff3e00",
  HTML: "#e34c26",
  CSS: "#563d7c",
  "Jupyter Notebook": "#da5b0b",
  Lua: "#000080",
  Zig: "#ec915c",
  Elixir: "#6e4a7e",
  Haskell: "#5e5086",
  Scala: "#c22d40",
  R: "#198ce7",
  Julia: "#a270ba",
  OCaml: "#ef7a08",
  Nix: "#7e7eff",
  MDX: "#fcb32c",
  Solidity: "#aa6746",
  Astro: "#ff5a03",
  Clojure: "#db5855",
  "Objective-C": "#438eff",
  Perl: "#0298c3",
  PowerShell: "#012456",
  TeX: "#3d6117",
  Dockerfile: "#384d54",
  Makefile: "#427819",
  HCL: "#844fba",
  Groovy: "#4298b8",
  "Jupyter Notebooks": "#da5b0b",
  CoffeeScript: "#244776",
  Erlang: "#b83998",
  "F#": "#b845fc",
  Crystal: "#000100",
  Nim: "#ffc200",
  Vala: "#a56de2",
  WebAssembly: "#04133b",
};

export const FALLBACK_LANGUAGE_COLOR = "#8b949e";

export function languageColor(language: string | null | undefined): string {
  if (!language) return FALLBACK_LANGUAGE_COLOR;
  return LANGUAGE_COLORS[language] ?? FALLBACK_LANGUAGE_COLOR;
}

/** A deterministic second accent color so cards don't all look the same. */
export function accentFromId(id: string): string {
  const palette = ["#ff5d73", "#ff9f43", "#7c5cff", "#22d3ee", "#34d399", "#f472b6", "#facc15"];
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}
