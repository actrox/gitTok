export type CategoryGroup = "all" | "topic" | "language";

export interface Category {
  id: string;
  label: string;
  /** GitHub Search API qualifier; empty for "all". */
  query: string;
  group: CategoryGroup;
}

export const CATEGORIES: Category[] = [
  { id: "all", label: "全部", query: "", group: "all" },
  { id: "ai", label: "AI / 大模型", query: "topic:ai", group: "topic" },
  { id: "web", label: "Web 前端", query: "topic:web", group: "topic" },
  { id: "mobile", label: "移动端", query: "topic:mobile", group: "topic" },
  { id: "devtools", label: "开发工具", query: "topic:developer-tools", group: "topic" },
  { id: "security", label: "安全", query: "topic:security", group: "topic" },
  { id: "selfhosted", label: "自托管", query: "topic:self-hosted", group: "topic" },
  { id: "cli", label: "命令行", query: "topic:cli", group: "topic" },
  { id: "rust", label: "Rust", query: "language:Rust", group: "language" },
  { id: "python", label: "Python", query: "language:Python", group: "language" },
  { id: "typescript", label: "TypeScript", query: "language:TypeScript", group: "language" },
  { id: "go", label: "Go", query: "language:Go", group: "language" },
];

export const CATEGORY_GROUPS: { id: CategoryGroup; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "topic", label: "按领域" },
  { id: "language", label: "按语言" },
];

export function getCategory(id: string): Category {
  return CATEGORIES.find((category) => category.id === id) ?? CATEGORIES[0];
}
