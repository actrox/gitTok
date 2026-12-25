"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { formatCompact, hasChinese, repoZipUrl } from "@/lib/client";
import { accentFromId } from "@/lib/languages";
import type { Repo, TranslateResponse } from "@/lib/types";
import { Avatar } from "./Avatar";
import {
  BookmarkIcon,
  BookIcon,
  DownloadIcon,
  ExternalIcon,
  EyeIcon,
  ForkIcon,
  ShareIcon,
  SparkleIcon,
  StarIcon,
  TranslateIcon,
} from "./icons";

import { useCardGestures } from "@/lib/useCardGestures";
import { ProjectPreview } from "./ProjectPreview";

interface RepoCardProps {
  previewDistance: number;
  saved: boolean;
  onSave: (repo: Repo, add: boolean) => void;
  onFeedback: (repo: Repo) => void;
  onSwipe: (step: number) => void;
  repo: Repo;
  onSimilar?: (repo: Repo) => void;
  onLess?: (repo: Repo) => void;
  more?: { loading: boolean; error: string; finished: boolean; more: () => Promise<void> };
  starred: boolean;
  watching: boolean;
  forkUrl?: string | null;
  translatedText?: string;
  onToggleStar: (repo: Repo) => Promise<void>;
  onFork: (repo: Repo) => Promise<void>;
  onToggleWatch: (repo: Repo) => Promise<void>;
  onShare: (repo: Repo) => void;
  onOpenDetail: (repo: Repo) => void;
  onTranslate: (repo: Repo) => Promise<TranslateResponse>;
  onToast: (message: string) => void;
}

type BusyAction = "star" | "fork" | "watch" | null;

export function RepoCard({
  repo, previewDistance, saved, onSave, onFeedback, onSwipe,
  onSimilar,
  onLess,
  more,
  starred,
  watching,
  forkUrl,
  translatedText,
  onToggleStar,
  onFork,
  onToggleWatch,
  onShare,
  onOpenDetail,
  onTranslate,
  onToast,
}: RepoCardProps) {
  const [showTranslation, setShowTranslation] = useState(false);
  const [translated, setTranslated] = useState<string | null>(translatedText ?? null);
  const [translating, setTranslating] = useState(false);
  const [busy, setBusy] = useState<BusyAction>(null);

  useEffect(() => {
    if (translatedText) {
      setTranslated((current) => current ?? translatedText);
    }
  }, [translatedText]);

  const translatable = Boolean(repo.description) && !hasChinese(repo.description);
  const description = repo.description;
  const visibleDescription = showTranslation && translated ? translated : description;
  const isTranslatedView = Boolean(showTranslation && translated);

  const dailyAverage =
    repo.ageDays && repo.ageDays > 0 ? Math.round(repo.stars / repo.ageDays) : null;

  const statLabel = dailyAverage !== null ? "日均" : "排名";
  const statValue = dailyAverage !== null ? `+${formatCompact(dailyAverage)}` : `#${repo.rank}`;

  const cardStyle = {
    "--accent": repo.languageColor,
    "--accent-2": accentFromId(repo.id),
  } as CSSProperties;

  async function runAction(action: Exclude<BusyAction, null>, callback: () => Promise<void>) {
    if (busy) return;
    setBusy(action);
    try {
      await callback();
    } catch (error) {
      onToast(error instanceof Error ? error.message : "操作失败，请稍后再试");
    } finally {
      setBusy(null);
    }
  }

  async function handleTranslate() {
    if (!translatable) {
      onToast(description ? "简介已经是中文啦" : "这个项目还没有简介");
      return;
    }
    if (translating) return;

    if (showTranslation) {
      setShowTranslation(false);
      return;
    }
    if (translated) {
      setShowTranslation(true);
      return;
    }

    setTranslating(true);
    try {
      const result = await onTranslate(repo);
      if (!result.translated) {
        onToast("这段简介已经是中文啦");
        return;
      }
      setTranslated(result.text);
      setShowTranslation(true);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "翻译失败，请稍后再试");
    } finally {
      setTranslating(false);
    }
  }

  const gestures = useCardGestures(() => onSave(repo, true), () => onFeedback(repo), onSwipe);
  const zipUrl = repoZipUrl(repo);

  return (
    <article
      {...gestures}
      onContextMenu={event => {
        if (!(event.target as Element).closest("a, button")) event.preventDefault();
      }}
      className="slide"
      style={cardStyle}
      aria-label={`${repo.listLabel}第 ${repo.rank} 名：${repo.fullName}`}
    >
      <div className="slide-bg" aria-hidden="true">
        <div className="glow glow-a" />
        <div className="glow glow-b" />
        <div className="grid-lines" />
        <Avatar className="bg-avatar" src={repo.avatarUrl} name={repo.owner} />
        <span className="watermark">{repo.name.slice(0, 2).toUpperCase()}</span>
      </div>
      <div className="card-scrim" aria-hidden="true" />

      <div className="card-content">
        <ProjectPreview repo={repo} distance={previewDistance} />
        <div className="chip-row">
          <span className="rank-chip">
            <span className="rank-number">#{repo.rank}</span>
            {repo.listLabel}
          </span>
          {!onLess && repo.source === "new" && <span className="new-chip">NEW</span>}
          {onSimilar && (
            <button type="button" className="heat-chip" onClick={() => onSimilar(repo)}>
              ＋ 多看类似
            </button>
          )}
          {onLess && (
            <button type="button" className="heat-chip" onClick={() => onLess(repo)}>
              − 少看类似
            </button>
          )}
          {more && (
            <button type="button" className="heat-chip" disabled={more.finished || more.loading}
              onClick={() => void more.more()} title={more.error}>
              {more.finished ? "已刷完，试试换分类" : more.loading ? "加载中…" : more.error ? "再试一次" : "继续刷"}
            </button>
          )}
          {!onLess && repo.ruleLabel && (
            <span className="heat-chip" title="这一栏的筛选规则">
              <SparkleIcon size={12} />
              {repo.ruleLabel}
            </span>
          )}
        </div>

        <div className="repo-head">
          <div className="owner-row">
            <Avatar className="owner-avatar" src={repo.avatarUrl} name={repo.owner} />
            <span className="owner-name">@{repo.owner}</span>
            {repo.language && (
              <span className="language-label">
                <i style={{ backgroundColor: repo.languageColor }} aria-hidden="true" />
                {repo.language}
              </span>
            )}
          </div>
          <h1 className="repo-title">{repo.name}</h1>
        </div>

        <div className="description-wrap">
          <p className={`repo-desc${isTranslatedView ? " is-translated" : ""}${!description ? " is-empty" : ""}`}>
            {visibleDescription ?? "这个项目还没有写简介，点开 README 一探究竟。"}
          </p>
          {isTranslatedView && (
            <div className="translation-meta">
              <span>机器翻译 · 仅供参考</span>
              <button type="button" onClick={() => setShowTranslation(false)}>
                看原文
              </button>
            </div>
          )}
        </div>

        {repo.topics.length > 0 && (
          <div className="topic-row" aria-label="项目标签">
            {repo.topics.slice(0, 4).map((topic) => (
              <span className="topic-chip" key={topic}>
                #{topic}
              </span>
            ))}
          </div>
        )}

        <div className="metrics">
          <div className="metric">
            <span className="metric-label">STARS</span>
            <strong>{formatCompact(repo.stars)}</strong>
          </div>
          <div className="metric">
            <span className="metric-label">FORKS</span>
            <strong>{formatCompact(repo.forks)}</strong>
          </div>
          <div className="metric metric-right">
            <span className="metric-label">{statLabel}</span>
            <strong className={dailyAverage !== null ? "is-hot" : undefined}>{statValue}</strong>
          </div>
        </div>

        <div className="card-cta">
          <button type="button" className="btn-readme" onClick={() => onOpenDetail(repo)}>
            <BookIcon size={17} />
            读 README
          </button>
          <a
            className="btn-github"
            href={repo.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
            <ExternalIcon size={15} />
          </a>
          <a
            className="btn-download"
            href={zipUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`下载 ${repo.fullName} 的 ZIP`}
            title="下载项目 ZIP"
          >
            <DownloadIcon size={18} />
          </a>
        </div>
      </div>

      <aside className="action-rail" aria-label="项目操作">
        <button type="button" className={`rail-btn${saved ? " is-favorited" : ""}`} aria-pressed={saved}
          aria-label={saved ? "取消本地收藏" : "收藏到本机"} onClick={() => onSave(repo, !saved)}>
          <span className="rail-icon"><BookmarkIcon size={22} filled={saved} /></span>
          <span className="rail-label">{saved ? "已收藏" : "收藏"}</span>
        </button>
        <button
          type="button"
          className={`rail-btn${starred ? " is-starred" : ""}`}
          onClick={() => void runAction("star", () => onToggleStar(repo))}
          disabled={busy !== null}
          aria-pressed={starred}
          aria-label={starred ? "取消 Star" : "在 GitHub 上 Star 这个项目"}
        >
          <span className="rail-icon">
            {busy === "star" ? <span className="spinner" aria-hidden="true" /> : <StarIcon size={24} filled={starred} />}
          </span>
          <span className="rail-label">{busy === "star" ? "…" : starred ? "已 Star" : "Star"}</span>
        </button>

        {forkUrl ? (
          <a
            className="rail-btn is-forked"
            href={forkUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="打开你 Fork 的项目"
          >
            <span className="rail-icon">
              <ForkIcon size={23} />
            </span>
            <span className="rail-label">已 Fork</span>
          </a>
        ) : (
          <button
            type="button"
            className="rail-btn"
            onClick={() => void runAction("fork", () => onFork(repo))}
            disabled={busy !== null}
            aria-label="Fork 这个项目到你的 GitHub"
          >
            <span className="rail-icon">
              {busy === "fork" ? <span className="spinner" aria-hidden="true" /> : <ForkIcon size={23} />}
            </span>
            <span className="rail-label">{busy === "fork" ? "Fork 中" : "Fork"}</span>
          </button>
        )}

        <button
          type="button"
          className={`rail-btn${watching ? " is-watching" : ""}`}
          onClick={() => void runAction("watch", () => onToggleWatch(repo))}
          disabled={busy !== null}
          aria-pressed={watching}
          aria-label={watching ? "取消 Watch" : "在 GitHub 上 Watch 这个项目"}
        >
          <span className="rail-icon">
            {busy === "watch" ? <span className="spinner" aria-hidden="true" /> : <EyeIcon size={23} />}
          </span>
          <span className="rail-label">{busy === "watch" ? "…" : watching ? "已 Watch" : "Watch"}</span>
        </button>

        <button
          type="button"
          className="rail-btn"
          onClick={() => onShare(repo)}
          aria-label="分享这个项目"
        >
          <span className="rail-icon">
            <ShareIcon size={23} />
          </span>
          <span className="rail-label">分享</span>
        </button>

        <button
          type="button"
          className={`rail-btn${showTranslation ? " is-active-translate" : ""}${!translatable ? " is-muted" : ""}`}
          onClick={handleTranslate}
          aria-pressed={showTranslation}
          aria-label={
            translating
              ? "正在翻译"
              : showTranslation
                ? "显示原文"
                : translatable
                  ? "翻译简介为中文"
                  : description
                    ? "简介已是中文"
                    : "暂无简介可翻译"
          }
          disabled={!translatable || translating}
          title={!translatable ? (description ? "简介已经是中文" : "暂无简介") : undefined}
        >
          <span className="rail-icon">
            {translating ? <span className="spinner" aria-hidden="true" /> : <TranslateIcon size={23} />}
          </span>
          <span className="rail-label">
            {translating
              ? "翻译中"
              : showTranslation
                ? "看原文"
                : translatable
                  ? "翻译"
                  : description
                    ? "中文"
                    : "翻译"}
          </span>
        </button>
      </aside>
    </article>
  );
}
