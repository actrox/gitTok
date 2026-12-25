"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Markdown, {
  defaultUrlTransform,
  type Components,
  type UrlTransform,
} from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import {
  formatCompact,
  markdownToPlain,
  markdownToPlainExcerpt,
  repoZipUrl,
  requestTranslation,
} from "@/lib/client";
import { getLinkedDocument, getReadme } from "@/lib/readme";
import { chineseDocument, documentPath } from "@/lib/readme-links";
import { MAX_TRANSLATE_LENGTH, TranslateError } from "@/lib/translate";
import type { ReadmeResponse, Repo } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { Avatar } from "./Avatar";
import {
  BookmarkIcon,
  CloseIcon,
  DownloadIcon,
  ExternalIcon,
  RefreshIcon,
  SparkleIcon,
  TranslateIcon,
} from "./icons";

interface DetailSheetProps {
  repo: Repo;
  token: string | null;
  onClose: () => void;
  onToast: (message: string) => void;
}

// Allow GitHub's README HTML, but drop raw <source srcset> values: relative
// srcset paths cannot be rewritten by react-markdown's urlTransform. The <img>
// fallback inside <picture> still renders (and its src is rewritten).
const sanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    source: [],
  },
};

// Keep a finished in-session translation so closing/reopening a README does not
// spend another round of MyMemory requests. Partial translations are not cached.
const readmeTranslationCache = new Map<string, string>();

const markdownComponents: Components = {
  a({ node: _node, href, children, ...props }) {
    if (href?.startsWith("#")) {
      return (
        <a
          {...props}
          href={href}
          onClick={(event) => {
            event.preventDefault();
            const rawId = decodeURIComponent(href.slice(1));
            const candidates = [
              rawId,
              `user-content-${rawId}`,
              rawId.replace(/^user-content-/, ""),
            ];
            const target = candidates
              .map((id) => document.getElementById(id))
              .find((element): element is HTMLElement => Boolean(element));
            target?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        >
          {children}
        </a>
      );
    }
    return (
      <a {...props} href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  img({ node: _node, ...props }) {
    return <img {...props} loading="lazy" referrerPolicy="no-referrer" alt={props.alt ?? ""} />;
  },
  table({ node: _node, children, ...props }) {
    return (
      <div className="readme-table-wrap">
        <table {...props}>{children}</table>
      </div>
    );
  },
};

export function DetailSheet(props: DetailSheetProps) {
  const [path, setPath] = useState("");
  // 分开每份文档的加载和翻译状态，避免上一个请求覆盖新打开的中文版本。
  return <DocumentSheet key={path} {...props} path={path} navigate={setPath} />;
}

function DocumentSheet({ repo, token, onClose, onToast, path, navigate }: DetailSheetProps & {
  path: string;
  navigate: (path: string) => void;
}) {
  const cacheKey = path ? `${repo.fullName}/${path}` : repo.fullName;
  const bodyRef = useRef<HTMLDivElement>(null);
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const [readme, setReadme] = useState<ReadmeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [showTranslated, setShowTranslated] = useState(false);
  const [translatedReadme, setTranslatedReadme] = useState<string | null>(
    () => readmeTranslationCache.get(cacheKey) ?? null,
  );
  const [translationNotice, setTranslationNotice] = useState<string | null>(null);
  const [translationTruncated, setTranslationTruncated] = useState(false);
  const [translationProgress, setTranslationProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [translating, setTranslating] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    (path ? getLinkedDocument(repo.fullName, path, token) : getReadme(repo.fullName, token))
      .then((data) => {
        if (!cancelled) setReadme(data);
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "读取 README 失败，请稍后再试");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [repo.fullName, reloadKey, token, path]);

  const rawBase = `https://raw.githubusercontent.com/${repo.fullName}/HEAD/${path}`;
  const linkBase = `${repo.url}/blob/HEAD/${path}`;
  const urlTransform = useCallback<UrlTransform>(
    (url, _key, node) => {
      const safe = defaultUrlTransform(url);
      if (!safe) return safe;
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(safe)) return safe;
      try {
        if (node.tagName === "img") {
          return new URL(safe, safe.startsWith("/") ? "https://raw.githubusercontent.com/" : rawBase).toString();
        }
        return new URL(safe, linkBase).toString();
      } catch {
        return safe;
      }
    },
    [rawBase, linkBase],
  );

  async function runReadmeTranslation() {
    if (!readme?.markdown) {
      onToast("这个项目没有可翻译的 README");
      return;
    }
    if (translating) return;

    const plain = markdownToPlain(readme.markdown);
    const input = markdownToPlainExcerpt(readme.markdown, MAX_TRANSLATE_LENGTH);
    if (!input) {
      onToast("README 里没有可翻译的正文");
      return;
    }

    const translationIsFull = plain.length <= input.length;
    setTranslationTruncated(!translationIsFull);
    setTranslationNotice(null);
    setTranslating(true);
    setTranslationProgress({ done: 0, total: 0 });
    try {
      const result = await requestTranslation(input, "zh-CN", (progress) => {
        if (mountedRef.current) setTranslationProgress(progress);
      });
      if (!mountedRef.current) return;
      if (!result.translated) {
        onToast("README 主要是中文，不需要翻译");
        return;
      }
      setTranslatedReadme(result.text);
      if (translationIsFull) readmeTranslationCache.set(cacheKey, result.text);
      setShowTranslated(true);
    } catch (caught) {
      if (!mountedRef.current) return;
      if (caught instanceof TranslateError && caught.partialText) {
        setTranslatedReadme(caught.partialText);
        setShowTranslated(true);
        setTranslationNotice(
          `${caught.message}，已翻译 ${caught.done ?? 0}/${caught.total ?? 0} 段；再点“继续翻译”会从已完成的部分接着往后翻。`,
        );
      } else {
        onToast(caught instanceof Error ? caught.message : "翻译失败，请稍后再试");
      }
    } finally {
      if (mountedRef.current) {
        setTranslating(false);
        setTranslationProgress(null);
      }
    }
  }

  async function handleTranslateReadme() {
    if (!readme?.markdown) {
      onToast("这个项目没有可翻译的 README");
      return;
    }
    if (translating) return;
    if (showTranslated) {
      setShowTranslated(false);
      return;
    }
    if (!path && bodyRef.current) {
      const chinese = chineseDocument(bodyRef.current, repo);
      if (chinese) {
        navigate(chinese);
        return;
      }
    }
    if (translatedReadme && !translationNotice) {
      setShowTranslated(true);
      return;
    }
    await runReadmeTranslation();
  }

  const canTranslate = Boolean(readme?.markdown);
  const shortDescription = useMemo(() => repo.description, [repo.description]);

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet detail-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="detail-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <header className="detail-head">
          <Avatar className="detail-avatar" src={repo.avatarUrl} name={repo.owner} />
          <div className="detail-head-text">
            <span className="detail-owner">@{repo.owner}</span>
            <h2 id="detail-title">{repo.name}</h2>
          </div>
          <div className="detail-head-actions">
            <a
              className="icon-btn"
              href={repoZipUrl(repo)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="下载项目 ZIP"
              title="下载项目 ZIP"
            >
              <DownloadIcon size={19} />
            </a>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="关闭 README 详情"
              ref={closeButtonRef}
            >
              <CloseIcon size={21} />
            </button>
          </div>
        </header>

        <div className="detail-body">
          <div className="detail-badges">
            <span className="detail-badge">
              <span className="rank-number">#{repo.rank}</span> {repo.listLabel}
            </span>
            <span className="detail-badge">
              ★ {formatCompact(repo.stars)} stars
            </span>
            <span className="detail-badge">⑂ {formatCompact(repo.forks)} forks</span>
            {repo.language && (
              <span className="detail-badge">
                <i style={{ backgroundColor: repo.languageColor }} aria-hidden="true" />
                {repo.language}
              </span>
            )}
            {repo.ruleLabel && <span className="detail-badge detail-badge-hot">{repo.ruleLabel}</span>}
          </div>

          {shortDescription && <p className="detail-desc">{shortDescription}</p>}

          {repo.topics.length > 0 && (
            <div className="topic-row">
              {repo.topics.map((topic) => (
                <span className="topic-chip" key={topic}>
                  #{topic}
                </span>
              ))}
            </div>
          )}

          <div className="readme-toolbar">
            {path ? (
              <button type="button" className="btn-small" onClick={() => navigate("")}>← 返回 README</button>
            ) : <span className="readme-heading">README</span>}
            <div className="readme-switch" role="group" aria-label="README 显示语言">
              <button
                type="button"
                className={!showTranslated ? "active" : ""}
                onClick={() => setShowTranslated(false)}
                aria-pressed={!showTranslated}
              >
                {path ? "文档原文" : "原文"}
              </button>
              <button
                type="button"
                className={showTranslated ? "active" : ""}
                onClick={handleTranslateReadme}
                aria-pressed={showTranslated}
                disabled={!canTranslate || translating}
              >
                {translating ? (
                  <>
                    <span className="spinner spinner-dark" aria-hidden="true" />{" "}
                    {translationProgress && translationProgress.total > 0
                      ? `翻译中 ${translationProgress.done}/${translationProgress.total}`
                      : "翻译中"}
                  </>
                ) : (
                  <>
                    <TranslateIcon size={14} /> {path ? "机翻" : "中文"}
                  </>
                )}
              </button>
            </div>
          </div>

          {showTranslated && translatedReadme && (
            <div
              className={`translation-meta readme-translation-meta${translationNotice ? " has-issue" : ""}`}
            >
              <span>
                <SparkleIcon size={12} />
                {translationNotice
                  ? translationNotice
                  : translationTruncated
                    ? "机器翻译正文（README 正文超过 10 万字，只翻译了前面部分；代码块已省略）"
                    : "机器翻译正文（全文；代码块已省略）"}
              </span>
              <div className="readme-translation-actions">
                {translationNotice && (
                  <button type="button" onClick={() => void runReadmeTranslation()} disabled={translating}>
                    继续翻译
                  </button>
                )}
                <button type="button" onClick={() => setShowTranslated(false)}>
                  看原文
                </button>
              </div>
            </div>
          )}

          <div className="readme-body" aria-live="polite">
            {loading && (
              <div className="readme-loading">
                <span className="spinner" aria-hidden="true" />
                正在读取 README…
              </div>
            )}

            {!loading && error && (
              <div className="readme-error">
                <p>{error}</p>
                <button type="button" className="btn-small" onClick={() => setReloadKey((key) => key + 1)}>
                  <RefreshIcon size={15} /> 重新读取
                </button>
              </div>
            )}

            {!loading && !error && readme && !readme.markdown && (
              <div className="readme-empty">
                <BookmarkIcon size={28} />
                <p>这个仓库没有 README，去 GitHub 上看看吧。</p>
              </div>
            )}

            {!loading && !error && readme?.markdown && !showTranslated && (
              <>
                {readme.truncated && (
                  <p className="readme-truncated">
                    README 超过应用内展示上限，已截断；在 GitHub 打开原页面可查看完整文件。
                  </p>
                )}
                <div className="markdown-body" ref={bodyRef}
                  onClick={(event) => {
                    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                    const link = event.target instanceof Element ? event.target.closest("a") : null;
                    if (!link) return;
                    const next = documentPath(link.href, repo);
                    if (!next) return;
                    event.preventDefault();
                    navigate(next);
                  }}
                >
                  <Markdown
                    remarkPlugins={[remarkGfm]}
                    rehypePlugins={[rehypeSlug, rehypeRaw, [rehypeSanitize, sanitizeSchema]]}
                    urlTransform={urlTransform}
                    components={markdownComponents}
                  >
                    {readme.markdown}
                  </Markdown>
                </div>
              </>
            )}

            {!loading && !error && showTranslated && translatedReadme && (
              <div className="readme-translated">{translatedReadme}</div>
            )}
          </div>

          {readme?.markdown && readme.truncated && (
            <a
              className="readme-source"
              href={readme.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              在 GitHub 打开原页面
              <ExternalIcon size={15} />
            </a>
          )}
        </div>
      </div>
    </>
  );
}
