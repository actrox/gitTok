"use client";

import type { Repo } from "@/lib/types";
import { useDialog } from "@/lib/useDialog";
import { CloseIcon } from "./icons";

interface Props {
  repo: Repo;
  onClose: () => void;
  onSimilar: (repo: Repo) => void;
  onLess: (repo: Repo) => void;
  onBlock: (topic: string) => void;
}

export function FeedbackSheet({ repo, onClose, onSimilar, onLess, onBlock }: Props) {
  const { panelRef, closeButtonRef, onKeyDown } = useDialog(onClose);
  return <>
    <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
    <div className="sheet category-sheet" role="dialog" aria-modal="true" aria-label="推荐反馈"
      ref={panelRef} onKeyDown={onKeyDown}>
      <header className="category-head">
        <div><span className="eyebrow">FOR YOU</span><h2>调整推荐</h2></div>
        <button type="button" className="icon-btn" ref={closeButtonRef} onClick={onClose} aria-label="关闭推荐反馈">
          <CloseIcon size={20} />
        </button>
      </header>
      <div className="category-body">
        <p className="category-intro">{repo.fullName} · 只影响推荐页</p>
        <div className="backup-actions">
          <button className="backup-button" onClick={() => { onClose(); onSimilar(repo); }}>＋ 多看类似</button>
          <button className="backup-button" onClick={() => { onClose(); onLess(repo); }}>− 少看类似</button>
        </div>
        {repo.topics.length > 0 && <section className="category-group">
          <h3>屏蔽主题 · 可在分类中恢复</h3>
          <div className="category-grid">{repo.topics.map(topic =>
            <button key={topic} className="category-chip" onClick={() => { onClose(); onBlock(topic); }}>− {topic}</button>
          )}</div>
        </section>}
      </div>
    </div>
  </>;
}
