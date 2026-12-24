"use client";

import { CATEGORIES, CATEGORY_GROUPS, type CategoryGroup } from "@/lib/categories";
import { useDialog } from "@/lib/useDialog";
import { CloseIcon } from "./icons";

interface CategorySheetProps {
  activeId: string;
  disabled?: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
}

export function CategorySheet({ activeId, disabled = false, onClose, onSelect }: CategorySheetProps) {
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
            <h2 id="category-title">分类筛选</h2>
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

        <div className="category-body">
          <p className="category-intro">
            分类会和当前榜单规则叠加。切换分类后会重新从 GitHub 拉取项目。
          </p>
          {disabled && <p className="category-wait">当前榜单还在加载，稍等一下就能切换。</p>}
          {CATEGORY_GROUPS.map((group) => {
            const items = CATEGORIES.filter((category) => category.group === (group.id as CategoryGroup));
            if (items.length === 0) return null;
            return (
              <section className="category-group" key={group.id} aria-label={group.label}>
                <h3>{group.label}</h3>
                <div className="category-grid">
                  {items.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      className={`category-chip${activeId === category.id ? " is-active" : ""}`}
                      onClick={() => onSelect(category.id)}
                      disabled={disabled}
                      aria-pressed={activeId === category.id}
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
