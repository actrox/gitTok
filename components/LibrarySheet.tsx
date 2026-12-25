"use client";

import { useState, useMemo, type ChangeEvent } from "react";
import { formatCompact } from "@/lib/client";
import type { LibraryState, Repo, RepoSnapshot } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { Avatar } from "./Avatar";
import { CloseIcon, StarIcon, TrashIcon } from "./icons";

interface LibrarySheetProps {
  library: LibraryState;
  visits: RepoSnapshot[];
  onRemoveVisit: (id?: string) => void;
  onRemoveBookmark: (repo: Repo) => void;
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
  visits,
  onRemoveVisit,
  onRemoveBookmark,
  onClose,
  onOpenRepo,
  onRemoveStar,
  onExportBackup,
  onImportBackup,
}: LibrarySheetProps) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  const stars = useMemo(() => Object.values(library.favorites).sort(byNewest), [library.favorites]);

  const bookmarks = useMemo(() => Object.values(library.bookmarks ?? {}).sort(byNewest), [library.bookmarks]);
  const sections = [
    { label: "本地收藏", items: bookmarks, hint: "双击卡片或点收藏，稍后再看。无需登录。", remove: onRemoveBookmark },
    { label: "浏览历史", items: visits, hint: "最近浏览过的 100 个项目会保存在本机。", remove: (repo: Repo) => onRemoveVisit(repo.id) },
    { label: "Star", items: stars, hint: "登录后，在卡片上点 Star 即可同步到 GitHub。", remove: onRemoveStar },
  ];
  const [tab, setTab] = useState(!bookmarks.length && stars.length ? 2 : 0);
  const section = sections[tab];
  const [confirmClear, setConfirmClear] = useState(false);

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
            <span className="eyebrow">LIBRARY</span>
            <h2 id="library-title">项目库</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭项目库"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        <div className="library-tabs">
          {sections.map(({ label, items }, index) => (
            <button key={label} type="button" aria-pressed={tab === index} className={tab === index ? "active" : ""}
              onClick={() => { setTab(index); setConfirmClear(false); }}>
              {label}<span className="tab-count">{items.length}</span>
            </button>
          ))}
        </div>
        <div className="library-body" key={tab}>
          {tab === 1 && visits.length > 0 && (
            <button type="button" className="btn-small" onClick={() => {
              if (confirmClear) onRemoveVisit();
              setConfirmClear(!confirmClear);
            }}>{confirmClear ? "确认清空历史" : "清空历史"}</button>
          )}
          {section.items.length === 0 ? (
            <div className="library-empty">
              <StarIcon size={34} />
              <h3>暂无{section.label}</h3>
              <p>{section.hint}</p>
            </div>
          ) : (
            <ul className="lib-list">
              {section.items.map(({ repo }) => (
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
                    onClick={() => section.remove(repo)}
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
          <p>移除本机记录不会取消 GitHub Star。备份含本地收藏，不含历史和 Token。</p>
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
