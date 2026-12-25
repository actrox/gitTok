"use client";

import { useState } from "react";
import type { Interests } from "@/lib/interests";
import { CATEGORIES, CATEGORY_GROUPS, type CategoryGroup } from "@/lib/categories";
import { useDialog } from "@/lib/useDialog";
import { CloseIcon } from "./icons";

interface CategorySheetProps {
  interests: Interests;
  onInterest: (key: string, mode: keyof Interests) => void;
  activeId: string;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function CategorySheet({ interests, onInterest, activeId, disabled = false, onClose, onSelect }: CategorySheetProps) {
  const [mode, setMode] = useState<"filter" | keyof Interests>("filter");
  const [topic, setTopic] = useState("");
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);

  return (
    <>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div
        className="sheet category-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-title"
        ref={panelRef}
        onKeyDown={onKeyDown}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <header className="category-head">
          <div>
            <span className="eyebrow">EXPLORE</span>
            <h2 id="category-title">分类与兴趣</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="关闭分类筛选"
            ref={closeButtonRef}
          >
            <CloseIcon size={21} />
          </button>
        </header>

        <div className="library-tabs interest-tabs">
          {(["filter", "preferred", "blocked"] as const).map((key, i) => (
            <button key={key} className={mode === key ? "active" : ""} aria-pressed={mode === key}
              onClick={() => setMode(key)}>{["分类筛选", "感兴趣", "已屏蔽"][i]}</button>
          ))}
        </div>
        <div className="category-body" key={mode}>
          <p className="category-intro">
            {mode === "filter" ? "筛选当前榜单和搜索结果。" : mode === "preferred"
              ? "点选感兴趣的领域或语言，推荐页将优先展示。再次点击取消。"
              : "点选后不再推荐对应项目。再次点击解除屏蔽，其他榜单和搜索不受影响。"}
          </p>
          {mode !== "filter" && <>
            <form className="interest-form" onSubmit={event => {
              event.preventDefault();
              const key = "topic:" + topic.trim().toLowerCase();
              if (!interests[mode].includes(key)) onInterest(key, mode);
              setTopic("");
            }}>
              <input aria-label="自定义主题" placeholder="自定义主题，如 robotics" value={topic}
                onChange={e => setTopic(e.target.value)} required pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,49}" />
              <button type="submit" className="btn-small">添加</button>
            </form>
            <div className="category-grid">
              {interests[mode].filter(key => !CATEGORIES.some(c => c.query === key)).map(key => (
                <button key={key} className="category-chip is-active" onClick={() => onInterest(key, mode)}>
                  {key.slice(6)} ×
                </button>
              ))}
            </div>
          </>}
          {mode === "filter" && disabled && <p className="category-wait">当前榜单还在加载，稍等一下就能切换。</p>}
          {CATEGORY_GROUPS.map((group) => {
            const items = CATEGORIES.filter((category) => category.group === (group.id as CategoryGroup));
            if (mode !== "filter" && group.id === "all") return null;
            if (items.length === 0) return null;
            return (
              <section className="category-group" key={group.id} aria-label={group.label}>
                <h3>{group.label}</h3>
                <div className="category-grid">
                  {items.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      className={`category-chip${(mode === "filter" ? activeId === category.id : interests[mode].includes(category.query)) ? " is-active" : ""}`}
                      onClick={() => mode === "filter" ? onSelect(category.id) : onInterest(category.query, mode)}
                      disabled={mode === "filter" && disabled}
                      aria-pressed={mode === "filter" ? activeId === category.id : interests[mode].includes(category.query)}
                    >
                      {category.label}
                    </button>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
