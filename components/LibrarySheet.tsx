"use client";

import { useMemo, type ChangeEvent } from "react";
import { formatCompact } from "@/lib/client";
import type { LibraryState, Repo, RepoSnapshot } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { Avatar } from "./Avatar";
import { CloseIcon, StarIcon, TrashIcon } from "./icons";

interface LibrarySheetProps {
  library: LibraryState;
  onClose: () => void;
  onOpenRepo: (repo: Repo) => void;
  onRemoveStar: (repo: Repo) => void;
  onExportBackup: () => void | Promise<void>;
  onImportBackup: (file: File) => void | Promise<void>;
}

function byNewest(a: RepoSnapshot, b: RepoSnapshot): number {
  return b.at - a.at;
}

export function LibrarySheet({
  library,
  onClose,
  onOpenRepo,
  onRemoveStar,
  onExportBackup,
  onImportBackup,
}: LibrarySheetProps) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const stars = useMemo(() => Object.values(library.favorites).sort(byNewest), [library.favorites]);

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await onImportBackup(file);
  }

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet library-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <header className="library-head">
          <div>
            <span className="eyebrow">STARRED</span>
            <h2 id="library-title">我 Star 的项目</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭我 Star 的项目"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        <div className="library-body">
          {stars.length === 0 ? (
            <div className="library-empty">
              <StarIcon size={34} />
              <h3>还没有 Star 项目</h3>
              <p>在卡片右侧点 Star，这里会保留一份本地记录；登录后 Star 会同步到 GitHub。</p>
            </div>
          ) : (
            <ul className="lib-list">
              {stars.map(({ repo }) => (
                <li className="lib-item" key={repo.id}>
                  <button
                    type="button"
                    className="lib-main"
                    onClick={() => onOpenRepo(repo)}
                    aria-label={`打开 ${repo.fullName} 的 README`}
                  >
                    <Avatar className="lib-avatar" src={repo.avatarUrl} name={repo.owner} />
                    <span className="lib-text">
                      <span className="lib-owner">@{repo.owner}</span>
                      <span className="lib-name">{repo.name}</span>
                      <span className="lib-desc">
                        {repo.description ?? "这个项目还没有写简介。"}
                      </span>
                      <span className="lib-meta">
                        <span>
                          <i
                            style={{ backgroundColor: repo.languageColor }}
                            aria-hidden="true"
                          />
                          {repo.language ?? "Unknown"}
                        </span>
                        <span>★ {formatCompact(repo.stars)}</span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="lib-remove"
                    onClick={() => onRemoveStar(repo)}
                    aria-label={`从本机列表移除 ${repo.fullName}`}
                    title="从本机列表移除"
                  >
                    <TrashIcon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <footer className="library-foot">
          <p>Star 操作会同步到 GitHub；这里保留一份本地缓存。登录 Token 不会随备份导出。</p>
          <div className="backup-actions">
            <button type="button" className="backup-button" onClick={() => void onExportBackup()}>
              导出数据
            </button>
            <label className="backup-button">
              导入数据
              <input
                type="file"
                accept="application/json,.json"
                onChange={(event) => void handleImportFile(event)}
                hidden
              />
            </label>
          </div>
        </footer>
      </div>
    </>
  );
}
